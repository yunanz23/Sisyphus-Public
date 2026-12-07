const emailLogin=document.body.dataset.emailLogin==='on';
const offlineKey='sisyphus:trusted-snapshot:v1';
const offlineLock='sisyphus:explicit-logout';
let offlineState=null;
let sessionLocked=false;
let sessionRequest;
const storedKinds=['tasks','inbox','exams','books','sessions','words','errors','notes','scores','reviews','advice','papers','practice','syncRuns','chemistryProfiles','chemistryAttempts','weeklyQuestions','weeklyArchives'];
function cachedDesk(){
  try{
    if(localStorage.getItem(offlineLock))return null;
    const value=JSON.parse(localStorage.getItem(offlineKey)||'null');
    return value?.scope&&value.expires>Date.now()?value:null;
  }catch{return null;}
}
function rememberDesk(){
  if(!emailLogin||!offlineState||!records||offlineState.expires<=Date.now())return;
  try {
    const privateSections=['tasks','inbox','exams','books','sessions','words','errors','notes','weeklyArchives','weeklyQuestions'];
    const cache=Object.fromEntries(storedKinds.map(key=>[key,privateSections.includes(key)?(records[key]||[]).slice(key==='weeklyQuestions'?-400:-200):[]]));
    localStorage.setItem(offlineKey,JSON.stringify({...offlineState,records:cache}));
  }catch{}
}
function lockStudyDesk(){
  sessionLocked=true;
  offlineState=null;
  records=null;
  try{localStorage.removeItem(offlineKey);}catch{}
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  document.body.dataset.signedOut='yes';
  $('#screen').innerHTML=top('登录 <em lang="en" class="brand-name">Sisyphus</em>','', '')+
    panel('验证邮箱','<form id="request-email"><label>私人邮箱<input name="email" type="email" autocomplete="email" required></label><div class="actions"><button type="submit" class="primary">发送验证码</button></div></form>'+
    '<form id="verify-email" hidden><label>验证码<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><div class="actions"><button class="primary" type="submit">登录</button></div></form>');
}
async function authRequest(path,input){
  const init=input===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)};
  const response=await fetch('/api/'+path,{...init,cache:'no-store',signal:AbortSignal.timeout(6000)});
  const body=await response.json();
  if(!response.ok)throw Object.assign(Error(body.error||'请求失败'),{status:response.status});
  return body;
}
async function updateStudySession(){
  if(!emailLogin)return;
  if(sessionRequest)return sessionRequest;
  sessionRequest=(async()=>{
    try {
      offlineState=await authRequest('session');
      sessionLocked=false;
      delete document.body.dataset.signedOut;
      await load();
      performance.mark('sisyphus-first-sync');
      void syncForegroundCaptures();
      void refreshProfile();
    }catch(error){
      if(error.status===401||!offlineState)lockStudyDesk();
      if(error.status!==401)$('#status').textContent=offlineState?'连接未恢复 · 当前显示本机缓存':'暂时无法连接，请联网后重试。';
    }finally{sessionRequest=null;}
  })();
  return sessionRequest;
}
window.addEventListener('storage',event=>{if(emailLogin&&event.key===offlineLock&&event.newValue)lockStudyDesk();});
function startPrivateDesk(){
  const initial=cachedDesk();
  if(initial){
    offlineState={expires:initial.expires,scope:initial.scope};
    records=initial.records;
    render();
    $('#status').textContent='本机缓存 · 等待同步';
    performance.mark('sisyphus-first-screen');
  }else lockStudyDesk();
  void updateStudySession();
}
document.addEventListener('submit',async event=>{
  const id=event.target.id;
  if(!['request-email','verify-email'].includes(id))return;
  event.preventDefault();
  const button=event.target.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  try{
    const form=new FormData(event.target);
    if(id==='request-email'){
      const {challenge}=await authRequest('login/request',{email:form.get('email')});
      const verify=$('#verify-email');
      verify.dataset.challenge=challenge;
      verify.hidden=false;
      verify.querySelector('input').focus();
      $('#status').textContent='如果该邮箱已获准，请查收验证码。';
    }else{
      await authRequest('login/verify',{challenge:event.target.dataset.challenge,code:form.get('code')});
      try{localStorage.removeItem(offlineLock);}catch{}
      await updateStudySession();
    }
  }catch(error){$('#status').textContent=error.message||'连接失败，请重试。';}
  finally{button.disabled=false;}
});
document.addEventListener('click',async event=>{
  if(!event.target.closest('#private-logout'))return;
  try{await authRequest('logout',{});localStorage.setItem(offlineLock,'1');lockStudyDesk();$('#status').textContent='已退出';}
  catch{$('#status').textContent='未能退出服务器会话，请联网后重试。';}
});
window.addEventListener('online',()=>void updateStudySession());
document.addEventListener('visibilitychange',()=>{
  if(!emailLogin||document.visibilityState!=='visible')return;
  if(offlineState?.expires<=Date.now())lockStudyDesk();
  if(!sessionLocked)void updateStudySession();
});
