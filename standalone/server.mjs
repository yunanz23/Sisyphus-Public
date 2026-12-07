import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import app from '../dist/server/index.js';
import { storage } from './storage.mjs';
import { serveLibrary } from './library.mjs';
import { serveQa } from './qa-registry.mjs';
import { startStudyJobWorker } from './background.mjs';
import { makeEmailLogin } from './email-login.mjs';
import { servePdfViewer } from './pdf-viewer.mjs';

process.umask(0o077);
const origin=new URL(process.env.STUDY_ORIGIN).origin;
const login=process.env.STUDY_USER||'owner';
const password=(process.env.STUDY_PASSWORD_FILE?readFileSync(process.env.STUDY_PASSWORD_FILE,'utf8'):process.env.STUDY_PASSWORD||'').trim();
if(!process.env.STUDY_EMAIL&&password.length<24)throw new Error('A random password of at least 24 characters is required');
const hash=value=>createHash('sha256').update(value).digest();
const expected=hash('Basic '+Buffer.from(login+':'+password).toString('base64'));
const dataRoot=process.env.STUDY_DATA||'/data';
const store=storage(dataRoot);
const loginFlow=await makeEmailLogin(store.sql,origin);
const env={...process.env,...store,STUDY_PDF_PREVIEW:true,STUDY_EMAIL_LOGIN:Boolean(loginFlow)};
const stopJobs=startStudyJobWorker(store.sql,env,app);
const limit=13*1024*1024;
const work=new Set();

const server=createServer(async (req,res)=>{
  try {
    const url=new URL(req.url,origin);
    if(url.origin!==origin){res.writeHead(400).end();return;}
    if(loginFlow&&['/api/login/request','/api/login/verify','/api/session','/api/logout'].includes(url.pathname)){
      return await loginFlow.route(req,res,url.pathname);
    }
    const allowed=loginFlow?loginFlow.authorized(req):timingSafeEqual(hash(req.headers.authorization||''),expected);
    const shell=loginFlow&&req.method==='GET'&&(/^\/(?:capture|manifest\.webmanifest|sw\.js|(?:stone|pill)-icon-(?:192|512)\.png)?$/.test(url.pathname));
    if(!allowed&&!shell){
      const challenge=loginFlow?{}:{'WWW-Authenticate':'Basic realm="Sisyphus", charset="UTF-8"'};
      res.writeHead(401,{...challenge,'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({error:'请先登录'}));return;
    }
    if(process.env.STUDY_RUN_QA==='on'&&url.pathname.startsWith('/api/qa/')){
      if(!allowed||req.headers['x-sisyphus-qa']!=='run')return res.writeHead(403).end();
      return await serveQa(req,res,url.pathname.slice('/api/qa/'.length));
    }
    if(url.pathname==='/pdf' || url.pathname.startsWith('/pdf/')){
      await servePdfViewer(req,res,url);
      return;
    }
    if(url.pathname==='/api/library'||url.pathname==='/api/library-file'){
      await serveLibrary(req,res,url,store.sql,dataRoot);
      return;
    }
    if(url.pathname==='/mcp'){
      res.writeHead(404).end();return;
    }
    const headers=new Headers();
    for(const [key,value] of Object.entries(req.headers)){
      if(!['authorization','oai-authenticated-user-id','oai-authenticated-user-email'].includes(key)&&value!==undefined)headers.set(key,String(value));
    }
    if(allowed&&!loginFlow)headers.set('oai-authenticated-user-id','local-owner');
    if(allowed&&loginFlow&&url.pathname!=='/')headers.set('oai-authenticated-user-id','local-owner');
    let body;
    if(!['GET','HEAD'].includes(req.method)){
      if(Number(headers.get('content-length'))>limit){res.writeHead(413).end();return;}
      const chunks=[];let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>limit){res.writeHead(413).end();return;}
        chunks.push(chunk);
      }
      body=Buffer.concat(chunks);
    }
    if(url.pathname==='/api/manual-chatgpt') {
      const id=url.searchParams.get('id')||'';
      const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
      if(!/^[\w-]{1,64}$/.test(id)){reply(400,{error:'任务编号无效'});return;}
      const scope="id=? AND sandbox=0 AND route='chatgpt' AND state='pending'";
      if(req.method==='GET'){
        const task=store.sql.prepare('SELECT prompt,context FROM study_queue WHERE '+scope).get(id);
        if(!task){reply(409,{error:'任务已不在等待中'});return;}
        reply(200,{prompt:task.prompt+(task.context?'\n\n学习档案摘要（确认后再分享）：\n'+task.context:'')});return;
      }
      if(req.method!=='POST'||headers.get('origin')!==origin||headers.get('content-type')!=='application/json'){
        reply(403,{error:'请求来源无效'});return;
      }
      let result;
      try {result=JSON.parse(body).result?.trim();}catch {}
      if(!result||result.length>24000){reply(400,{error:'请输入 1 至 24000 字的回答'});return;}
      const op=store.sql.prepare("UPDATE study_queue SET state='done',result=?,updated=?,attempts=attempts+1 WHERE "+scope);
      if(op.run(result,new Date().toISOString(),id).changes!==1){reply(409,{error:'任务已不在等待中'});return;}
      reply(200,{ok:true});return;
    }
    const response=await app.fetch(new Request(url,{method:req.method,headers,body}),env,{waitUntil(promise){
      const task=Promise.resolve(promise).catch(()=>console.error('Background task failed')).finally(()=>work.delete(task));
      work.add(task);
    }});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body)await pipeline(Readable.fromWeb(response.body),res);
    else res.end();
  } catch {
    if(!res.headersSent)res.writeHead(500);
    res.end('暂时无法访问，请重试');
  }
});
server.listen(Number(process.env.PORT||8080),process.env.STUDY_BIND||'0.0.0.0');
process.on('SIGTERM',()=>{
  stopJobs();
  server.close(async()=>{await Promise.allSettled([...work]);store.sql.close();process.exit(0);});
});
