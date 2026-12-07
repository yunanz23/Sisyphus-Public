const get=id=>document.getElementById(id);
const form=get('capture-form'),text=get('text'),photo=get('photo'),save=get('save-capture'),retry=get('capture-retry');
const status=get('capture-status'), network=get('network-status'),list=get('capture-queue'),preview=get('photo-preview');
let db,syncing=false,busy=false,image,preparing=false,selection=0;
const transact=(mode,execute)=>captureTransaction(db,mode,execute);
async function showQueue() {
  const rows=(await transact('readonly',store=>store.getAll())).sort((a,b)=>b.created-a.created);
  const local=rows.filter(row=>!row.synced);
  list.replaceChildren(...[...local,...rows.filter(row=>row.synced).slice(0,8)].map(row=>{
    const item=document.createElement('div'), label=document.createElement('strong');
    const state=document.createElement('small');
    item.className='queue-row';
    label.textContent=row.text||((row.image||row.photo)?'题图':'随手记');
    state.className='capture-state';
    state.textContent=row.synced?'已同步':'已存本机 · 待同步'+(row.failure?' · '+row.failure:'');
    item.append(label,state);
    return item;
  }));
  retry.disabled=!local.length||syncing;
  network.textContent=navigator.onLine?(syncing?'正在同步…':local.length?'有 '+local.length+' 条待同步':'待同步 0 条'):'离线，已保存的内容仍在这台设备。';
  return local;
}
async function sync() {
  if(!db||syncing||!navigator.onLine)return;
  syncing=true;
  try {
    await showQueue();
    await syncCaptureQueue(db);
  } catch {status.textContent='暂时无法访问本机同步队列。';}
  finally {syncing=false;await showQueue().catch(()=>{});}
}
photo.addEventListener('change',async()=>{
  const selected=++selection;
  image=undefined;
  preview.hidden=true;
  preview.removeAttribute('src');
  status.textContent='';
  const file=photo.files[0];
  if(!file){preparing=false;save.disabled=!db||busy;return;}
  preparing=true;
  save.disabled=true;
  try {
    if(file.size>35*1024*1024)throw Error('请选择 35 MiB 以内的图片。');
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext('2d',{alpha:false});
    context.fillStyle='#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    let data;
    for(const quality of [.84,.7,.52,.33]) {
      data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<620000)break;
    }
    if(!data.startsWith('data:image/jpeg;base64,')||data.length>=620000)throw Error('这张图细节较多，请裁掉题目周围再选。');
    if(selected===selection){image=data.split(',')[1];preview.src=data;preview.hidden=false;}
  } catch(error) {
    if(selected===selection){photo.value='';status.textContent=error.message||'这张照片无法读取。';}
  } finally {if(selected===selection){preparing=false;save.disabled=!db||busy;}}
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!db||busy||preparing)return;
  const input=text.value.trim();
  if(!input&&!image){status.textContent='请写一句话或拍一张题图。';return;}
  busy=true;
  save.disabled=text.disabled=photo.disabled=true;
  try {
    const row={id:crypto.randomUUID(),date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),
      created:Date.now(),text:input,image,synced:false};
    await transact('readwrite',store=>store.add(row));
    form.reset();image=undefined;preview.hidden=true;preview.removeAttribute('src');
    status.textContent='已存本机';
    await showQueue();
    void sync();
  } catch {status.textContent='本机存储失败，输入仍在，请释放空间后重试。';}
  finally {busy=false;save.disabled=text.disabled=photo.disabled=false;}
});
retry.addEventListener('click',()=>void sync());
window.addEventListener('online',()=>void sync());
window.addEventListener('offline',()=>void showQueue().catch(()=>{}));
async function canReadLocalCaptures(){
  if(document.documentElement.dataset.captureEmail!=='on')return true;
  try{
    if(localStorage.getItem('sisyphus:explicit-logout'))return false;
    const cached=JSON.parse(localStorage.getItem('sisyphus:trusted-snapshot:v1')||'null');
    if(cached?.scope&&cached.expires>Date.now())return true;
  }catch{}
  return fetch('/api/session',{signal:AbortSignal.timeout(2500)}).then(r=>r.ok).catch(()=>false);
}
canReadLocalCaptures().then(async allowed=>{
  if(!allowed){
    form.hidden=true;retry.hidden=true;
    network.textContent='请返回首页验证邮箱后打开随手记。';
    return;
  }
  const local=await openCaptureQueue();
  db=local;save.disabled=preparing;
  await showQueue().catch(()=>{});
  void sync();
}).catch(()=>{status.textContent='无法启用本机存储，请检查浏览器存储权限。';});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
