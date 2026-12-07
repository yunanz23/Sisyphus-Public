import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const root=await mkdtemp(join(tmpdir(),'sisyphus-email-'));
const port=18794;
const origin='http://127.0.0.1:'+port;
const email='owner@example.invalid';
const key=join(root,'session-key'),mail=join(root,'fixture.json');
await writeFile(key,'x'.repeat(48),{mode:0o600});
let server;
function launch(){
  server=spawn(process.execPath,['standalone/server.mjs'],{env:{...process.env,PORT:String(port),
    STUDY_ORIGIN:origin,STUDY_BIND:'127.0.0.1',STUDY_EMAIL:email,STUDY_MAIL_MODE:'fixture',
    STUDY_SESSION_KEY_FILE:key,STUDY_MAIL_FIXTURE_PATH:mail,STUDY_BACKGROUND_MODE:'fixture',STUDY_DATA:join(root,'db')},stdio:'inherit'});
}
async function stop(){
  if(!server||server.exitCode!==null)return;
  await new Promise(resolve=>{server.once('exit',resolve);server.kill();});
}
function call(path,body,cookie,host=origin){
  const headers={...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{Origin:host,'Content-Type':'application/json'})};
  return fetch(origin+path,{headers,...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)}),signal:AbortSignal.timeout(3000)});
}
async function awaitStart(){
  for(let i=0;i<80;i++){try{if((await call('/')).ok)return;}catch{}await delay(60);}
  throw Error('Cannot start isolated app');
}
const status=async(promise,wanted)=>{const response=await promise;assert.equal(response.status,wanted);return response;};
try{
 launch();await awaitStart();
 await status(call('/api/records'),401);
 await status(call('/api/login/request',{email},undefined,'https://different.invalid'),403);
 await status(call('/api/login/request',{email:'unlisted@example.invalid'}),202);
 await assert.rejects(readFile(mail));
 const challenge=(await (await status(call('/api/login/request',{email}),202)).json()).challenge;
 await status(call('/api/login/request',{email}),429);
 const message=JSON.parse(await readFile(mail,'utf8'));
 assert.equal(challenge,message.challenge);
 await status(call('/api/login/verify',{challenge,code:message.code==='123456'?'234567':'123456'}),401);
 const login=await status(call('/api/login/verify',{challenge,code:message.code}),200);
 const header=login.headers.get('set-cookie');
 assert.match(header,/HttpOnly; Secure; SameSite=Strict/);
 const token=header.split(';',1)[0];
 await status(call('/api/login/verify',{challenge,code:message.code}),401);
 const session=(await (await status(call('/api/session',undefined,token),200)).json());
 assert(session.expires>Date.now()&&session.scope.length===64);
 const item={id:'fixture-capture-1',text:'QA specimen text'};
 const responses=await Promise.all([call('/api/capture',item,token),call('/api/capture',item,token)]);
 for(const response of responses)assert.equal(response.status,200);
 const secondClient=await (await status(call('/api/records',undefined,token),200)).json();
 assert.equal(secondClient.inbox.filter(x=>x.id===item.id).length,1);
 const root=await (await status(call('/',undefined,token),200)).text();
 assert(root.includes('data-email-login="on"'));
 assert(!root.includes(item.text),'Cacheable HTML must never embed private records');
 const assignment=await (await status(call('/api/personal-jobs',{id:item.id,kind:'answer'},token),200)).json();
 await stop();launch();await awaitStart();
 for(let i=0;i<30;i++){
   const all=await (await status(call('/api/personal-jobs',undefined,token),200)).json();
   if(all.find(x=>x.id===assignment.id)?.state==='done')break;
   assert(i<29,'Durable fixture answer must finish after server restart');
   await delay(120);
 }
 const row=(await (await status(call('/api/records',undefined,token),200)).json()).inbox[0];
 await status(call('/api/personal-task',{id:item.id,done:true,expectedRevision:row._revision},token),200);
 const done=(await (await status(call('/api/records',undefined,token),200)).json()).inbox[0];
 assert(done.done&&Date.parse(done.completedAt)>0);
 const draft={id:'folder-qa',date:'2026-10-05',subject:'物理',title:'隔离题目',question:'说明受力'};
 await status(call('/api/records',{kind:'weeklyQuestions',id:draft.id,value:draft,expectedRevision:null},token),200);
 assert.equal((await (await status(call('/api/records',undefined,token),200)).json()).weeklyQuestions[0].title,draft.title);
 const getRecords=async()=>(await status(call('/api/records',undefined,token),200)).json();
 await status(call('/api/personal-split',{id:item.id,expectedRevision:done._revision,pieces:['QA','new text']},token),400);
 await status(call('/api/personal-split',{id:item.id,expectedRevision:done._revision,pieces:['QA','specimen text']},token),200);
 const split=(await getRecords()).inbox;
 const original=split.find(x=>x.id===item.id);
 assert.deepEqual(split.filter(x=>x.sourceId===item.id).map(x=>x.sourceFragment).sort(),['QA','specimen text']);
 await status(call('/api/personal-merge-back',{id:item.id,expectedRevision:original._revision},token),200);
 const merged=(await getRecords()).inbox;
 assert.equal(merged.find(x=>x.id===item.id).originalText,item.text);
 assert(merged.filter(x=>x.sourceId===item.id).every(x=>x.mergedBack));
 const book={id:'fixture-book-1',title:'隔离教辅',subject:'物理',unit:'页',total:3};
 await status(call('/api/records',{kind:'books',id:book.id,value:book,expectedRevision:null},token),200);
 const coverPath='/api/book-cover?id='+book.id;
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGN0AAAAASUVORK5CYII=';
 await status(call(coverPath,{media:'image/jpeg',data:png},token),400);
 await status(call(coverPath,{media:'image/png',data:png},token),200);
 assert((await getRecords()).books.find(x=>x.id===book.id).hasCover);
 const cover=await status(call(coverPath,undefined,token),200);
 assert.equal(cover.headers.get('content-type'),'image/png');
 assert.equal(Buffer.from(await cover.arrayBuffer()).toString('base64'),png);
 await status(call(coverPath,undefined),401);
 await status(call('/api/session',undefined,token),200);
 await status(call('/api/logout',{},token),200);
 await status(call('/api/session',undefined,token),401);
 await status(call('/api/records',undefined,token),401);
 console.log('PASS allowlist, origin, resend limit, invalid code, one-time code, cookies, capture retries, separate data response, restart, fixture background completion, task completion, weekly editor, split and merge, authenticated cover, logout');
}finally{await stop();await rm(root,{recursive:true,force:true});}
