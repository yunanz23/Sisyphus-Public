function openCaptureQueue(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('sisyphus-capture',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('captures',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function captureTransaction(db,mode,execute){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('captures',mode);
    const request=execute(tx.objectStore('captures'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||Error('无法读取本机记录'));
  });
}
async function syncCaptureQueue(db){
  async function sendPending(){
    const read=()=>captureTransaction(db,'readonly',store=>store.getAll());
    const rows=(await read()).filter(row=>!row.synced);
    for(const row of rows){
      if(!navigator.onLine)break;
      try{
        const response=await fetch('/api/capture',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({id:row.id,text:row.text,image:row.image,date:row.date}),signal:AbortSignal.timeout(10000)});
        if(!response.ok){
          const message=(await response.json().catch(()=>({}))).error;
          throw Error(message||(response.status===401?'请重新登录后重试':'服务器暂不可用'));
        }
        const {id,text,date,created}=row;
        await captureTransaction(db,'readwrite',store=>store.put({id,text,date,created,photo:Boolean(row.image),synced:true}));
      }catch(error){
        const failure=error.name==='TypeError'?'连接失败，会保留原稿':error.message;
        const latest=await captureTransaction(db,'readonly',store=>store.get(row.id));
        if(latest&&!latest.synced)await captureTransaction(db,'readwrite',store=>store.put({...row,failure}));
      }
    }
  }
  if(navigator.locks)await navigator.locks.request('sisyphus-capture-sync',sendPending);
  else await sendPending();
}
