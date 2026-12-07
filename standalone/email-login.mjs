import {createHmac,randomBytes,randomInt,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {connect} from 'node:tls';
import {createInterface} from 'node:readline';

const cookie='sisyphus_session';
const sessionAge=30*24*60*60;
const fixed=(str)=>Buffer.from(str,'hex');
function equivalent(a,b){return a.length===b.length&&timingSafeEqual(a,b);}

export async function makeEmailLogin(db,origin){
  const email=process.env.STUDY_EMAIL?.trim().toLowerCase();
  if(!email)return null;
  if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))throw Error('Invalid allowlisted email');
  const mode=process.env.STUDY_MAIL_MODE||'off';
  if(!['off','fixture','smtp'].includes(mode))throw Error('Invalid mail mode');
  const key=await readFile(process.env.STUDY_SESSION_KEY_FILE);
  if(key.length<32)throw Error('Session key must be at least 32 bytes');
  const h=(input)=>createHmac('sha256',key).update(input).digest('hex');
  const execute=(sql,...args)=>db.prepare(sql).run(...args);
  const get=(sql,...args)=>db.prepare(sql).get(...args);
  const digestFrom=req=>{
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    return /^[A-Za-z0-9_-]{43}$/.test(token||'')?h('session:'+token):'';
  };
  const authorized=req=>Boolean(get('SELECT 1 FROM login_sessions WHERE digest=? AND expires>?',digestFrom(req),Date.now()));
  const reply=(res,code,data,extra={})=>res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...extra}).end(JSON.stringify(data));
  const setCookie=(value,age)=>cookie+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
  async function send(challenge,code){
    if(mode==='fixture'){
      await writeFile(process.env.STUDY_MAIL_FIXTURE_PATH,JSON.stringify({challenge,code}),{mode:0o600});
      return;
    }
    const smtpUser=process.env.STUDY_SMTP_USER||email;
    const pass=(await readFile(process.env.STUDY_SMTP_PASSWORD_FILE,'utf8')).trim();
    if(!pass||!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(smtpUser))throw Error('Invalid SMTP settings');
    await sendSmtp(smtpUser,pass,email,code);
  }
  async function route(req,res,path){
    const now=Date.now();
    if(path==='/api/session'&&req.method==='GET'){
      const session=get('SELECT expires FROM login_sessions WHERE digest=? AND expires>?',digestFrom(req),now);
      return reply(res,session?200:401,session?{expires:session.expires,scope:h('owner-cache-namespace')}:{error:'请验证邮箱后登录'});
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')
      return reply(res,403,{error:'请求来源无效'});
    let payload;
    try{
      const data=[];let size=0;
      for await(const part of req){size+=part.length;if(size>4096)return reply(res,413,{error:'请求过大'});data.push(part);}
      payload=JSON.parse(Buffer.concat(data));
      if(!payload||typeof payload!=='object')throw Error();
    }catch{return reply(res,400,{error:'请求格式无效'});}
    if(path==='/api/logout'){
      execute('DELETE FROM login_sessions WHERE digest=?',digestFrom(req));
      return reply(res,200,{ok:true},{'Set-Cookie':setCookie('',0)});
    }
    if(mode==='off')return reply(res,503,{error:'邮件发送尚未配置'});
    if(path==='/api/login/request'){
      const identity=String(payload.email||'').trim().toLowerCase();
      const challenge=randomBytes(24).toString('base64url');
      if(identity!==email)return reply(res,202,{challenge});
      const limit=get('SELECT window_start,sent FROM login_limits WHERE key=?','owner');
      if(limit&&((now-limit.window_start<60000)||(limit.sent>=4&&now-limit.window_start<900000)))
        return reply(res,429,{error:'请稍后再发送验证码'});
      const reset=!limit||now-limit.window_start>=900000;
      execute('INSERT INTO login_limits VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start,sent=excluded.sent',
        'owner',reset?now:limit.window_start,reset?1:limit.sent+1);
      const code=String(randomInt(100000,1000000));
      execute('DELETE FROM login_challenges WHERE expires<=? OR used=1',now);
      execute('UPDATE login_challenges SET used=1 WHERE used=0');
      execute('INSERT INTO login_challenges(id,digest,expires) VALUES (?,?,?)',challenge,h('otp:'+challenge+':'+code),now+600000);
      try {await send(challenge,code);}
      catch{execute('DELETE FROM login_challenges WHERE id=?',challenge);return reply(res,503,{error:'邮件发送失败，请稍后重试'});}
      return reply(res,202,{challenge});
    }
    if(path==='/api/login/verify'){
      const {challenge,code}=payload;
      if(typeof challenge!=='string'||typeof code!=='string'||!/^\d{6}$/.test(code))
        return reply(res,401,{error:'验证码错误或已失效'});
      const row=get('SELECT digest FROM login_challenges WHERE id=? AND expires>? AND attempts<5 AND used=0',challenge,now);
      if(!row)return reply(res,401,{error:'验证码错误或已失效'});
      execute('UPDATE login_challenges SET attempts=attempts+1 WHERE id=?',challenge);
      if(!equivalent(fixed(row.digest),fixed(h('otp:'+challenge+':'+code))))
        return reply(res,401,{error:'验证码错误或已失效'});
      execute('UPDATE login_challenges SET used=1 WHERE id=?',challenge);
      execute('DELETE FROM login_sessions WHERE expires<=?',now);
      const token=randomBytes(32).toString('base64url');
      const expires=now+sessionAge*1000;
      execute('INSERT INTO login_sessions VALUES (?,?)',h('session:'+token),expires);
      return reply(res,200,{ok:true,expires,scope:h('owner-cache-namespace')},{'Set-Cookie':setCookie(token,sessionAge)});
    }
    return reply(res,404,{error:'页面不存在'});
  }
  return {authorized,route};
}

async function sendSmtp(sender,password,recipient,code){
  const host=process.env.STUDY_SMTP_HOST||'smtp.qq.com';
  const port=Number(process.env.STUDY_SMTP_PORT||465);
  const socket=connect({host,port,servername:host,rejectUnauthorized:true});
  socket.setTimeout(8000,()=>socket.destroy(Error('SMTP timeout')));
  const reader=createInterface({input:socket,crlfDelay:Infinity});
  const iterator=reader[Symbol.asyncIterator]();
  try{
    async function read(expected){
      while(true){
        const {value,done}=await iterator.next();
        if(done||!/^\d{3}[- ]/.test(value))throw Error('Invalid SMTP response');
        if(value[3]===' '){
          if(!expected.includes(Number(value.slice(0,3))))throw Error('SMTP command rejected');
          return;
        }
      }
    }
    const command=async (line,...expected)=>{socket.write(line+'\r\n');await read(expected);};
    await read([220]);
    await command('EHLO localhost',250);
    await command('AUTH LOGIN',334);
    await command(Buffer.from(sender).toString('base64'),334);
    await command(Buffer.from(password).toString('base64'),235);
    await command('MAIL FROM:<'+sender+'>',250);
    await command('RCPT TO:<'+recipient+'>',250,251);
    await command('DATA',354);
    await command('From: '+sender+'\r\nTo: '+recipient+'\r\nSubject: Sisyphus sign-in code\r\nDate: '+new Date().toUTCString()+'\r\nMessage-ID: <'+randomBytes(12).toString('hex')+'@sisyphus.local>\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nYour Sisyphus code is: '+code+'\r\nExpires in 10 minutes.\r\n.',250);
    socket.write('QUIT\r\n');
  } finally {reader.close();socket.end();}
}
