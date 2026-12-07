import {spawn} from 'node:child_process';
const options=Object.freeze({
  email:'scripts/verify-email.mjs',
  broken:'scripts/qa-deliberate-failure.mjs'
});
let running=false;
export async function serveQa(req,res,path){
  const json=(status,body)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(body));
  if(req.method!=='GET')return json(405,{error:'请求方式无效'});
  if(!path)return json(200,{items:['email','broken']});
  if(!Object.hasOwn(options,path))return json(404,{error:'验收项不存在'});
  if(running)return json(409,{error:'有验收正在运行'});
  running=true;
  const start=Date.now();
  try{
    const child=spawn(process.execPath,[options[path]],{env:{PATH:process.env.PATH},stdio:['ignore','pipe','pipe']});
    const chunks=[];
    const append=chunk=>{if(chunks.length<40)chunks.push(chunk.toString().slice(0,2000));};
    child.stdout.on('data',append);child.stderr.on('data',append);
    const timer=setTimeout(()=>child.kill('SIGKILL'),30000);timer.unref();
    const status=await new Promise(resolve=>{child.once('error',()=>resolve(null));child.once('exit',resolve);});
    clearTimeout(timer);
    return json(200,{status:status===0?'passed':'failed',milliseconds:Date.now()-start,log:chunks.join('').slice(0,2500)});
  }finally{running=false;}
}
