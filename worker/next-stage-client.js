function captureAttachment(id,withDraft=false){
  const href='/api/capture-photo?id='+encodeURIComponent(id);
  return '<a class="capture-attachment" href="'+href+'"><img loading="lazy" src="'+href+'" alt="打开原始题图"></a>'+(withDraft?'<details class="ocr-draft"><summary>校对题干、公式和图注</summary>'+ocrFields(id)+'</details>':'');
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-act=file-inbox]');
  if(!button||pending)return;
  const item=records.inbox.find(row=>row.id===button.dataset.id);
  if(!item?._revision)return;
  pending=true;
  button.disabled=true;
  try {
    await endpoint('file-inbox',{id:item.id,action:button.dataset.kind,expectedRevision:item._revision});
    records=await api();
    tell('已处理，原始记录仍可在信箱中查看。');
    render();
  } catch(error){tell(error.message);}
  finally {pending=false;button.disabled=false;}
});
async function refreshInboxQuietly(){
  if(!records||view!=='inbox'||pending||$('#editor').open||document.visibilityState==='hidden')return;
  try{
    const updated=await api();
    if(view!=='inbox'||pending||$('#editor').open)return;
    const revisions=rows=>rows.map(row=>row.id+':'+row._revision).sort().join('|');
    if(!document.querySelector('.ocr-draft[open]')&&revisions(updated.inbox)!==revisions(records.inbox)){records=updated;render();}
  }catch{}
}
document.addEventListener('visibilitychange',refreshInboxQuietly);
window.addEventListener('online',refreshInboxQuietly);
setInterval(refreshInboxQuietly,20000);
function weeklyActions(errors,tasks,end){
  const rows=[];
  const topics=new Map();
  for(const item of errors.filter(x=>!errorReviewStatus(x.reviewHistory).mastered)){
    const label=item.subject+' · '+item.topic;
    const entry=topics.get(label)||{total:0,independentMiss:0};
    entry.total++;
    if(item.reviewHistory?.at(-1)?.result==='答错')entry.independentMiss++;
    topics.set(label,entry);
  }
  for(const [label,{total,independentMiss}] of [...topics].sort((a,b)=>b[1].independentMiss-a[1].independentMiss||b[1].total-a[1].total).slice(0,2)){
    rows.push([label,'本周错题 '+total+' 道'+(independentMiss?'，其中 '+independentMiss+' 道最近复测仍有错':''),'遮住解析，独立做一道同类题并记录结果',15]);
  }
  const task=tasks.find(x=>!x.done);
  if(task)rows.push([task.title,'本周任务尚未完成','在下周找一个完整时段继续',task.minutes||20]);
  if(!rows.length&&records.exams.some(x=>x.date<=end))return empty('现有记录未关联具体题目和作答。补录一道错题及原作答，再判断哪类失分值得先补。');
  return rows.length?'<ol class="next-actions">'+rows.slice(0,3).map(([label,evidence,action,minutes])=>
    '<li><strong>'+esc(label)+'</strong><small>'+esc(evidence)+'</small><p>'+esc(action)+' · 约 '+minutes+' 分钟</p></li>').join('')+'</ol>'
    :empty('有了本周的错题、复测或未完任务后，这里会推荐优先事项。');
}
const previewBookTitles=[
  ['physics1','物理','必修第一册'],['physics2','物理','必修第二册'],
  ['chemistry1','化学','必修第一册'],['chemistry2','化学','必修第二册'],
  ['biology1','生物','分子与细胞'],['biology2','生物','遗传与进化']
];
let previewShelfMode='covers';
try {previewShelfMode=localStorage.getItem('preview-shelf-mode')==='list'?'list':'covers';}catch{}
function previewShelf(){
  if(document.body.dataset.previewAssets!=='on')return '';
  const listMode=previewShelfMode==='list';
  const shelves='<ul class="preview-volumes'+(listMode?' list-mode':'')+'">'+previewBookTitles.map(([key,subject,title])=>
    '<li><img width="380" height="528" loading="lazy" src="/preview-cover/'+key+'.jpg" alt="'+subject+' '+title+'教材封面"><div><strong>'+esc(title)+'</strong><small>'+esc(subject)+' · 人教版</small></div></li>').join('')+'</ul>';
  const switcher='<button type="button" class="mini" id="preview-shelf-mode">'+(listMode?'切到书架':'切到列表')+'</button>';
  return panel('教材书架预览',shelves,switcher);
}
document.addEventListener('click',event=>{
  if(!event.target.closest('#preview-shelf-mode'))return;
  previewShelfMode=previewShelfMode==='list'?'covers':'list';
  try {localStorage.setItem('preview-shelf-mode',previewShelfMode);}catch{}
  render();
  $('#preview-shelf-mode')?.focus({preventScroll:true});
});
const photoOcrModel='qwen4-max';
const photoOcrFields=[['question','题干'],['formulas','公式'],['figure','图注与标记']];
function ocrFields(id){
  const item=records.inbox.find(row=>row.id===id);
  const draft=item?.ocrDraft||{};
  const job=personalJobs.find(x=>x.target===id&&x.kind==='ocr');
  return '<form data-ocr-draft="'+esc(id)+'"><p class="small-print">拍照识别预留 '+photoOcrModel+'。当前可手动校对；在线识别待核实免费余量和用完即停。</p>'
    +photoOcrFields.map(([key,label])=>'<label>'+label+'<textarea name="'+key+'" maxlength="2500">'+esc(draft[key])+'</textarea></label>').join('')
    +'<div class="actions"><button type="button" class="mini" data-ocr-submit="'+esc(id)+'">'+(job?.state==='done'?'载入识别结果':'识别题图')+'</button><button type="submit" class="mini">确认校对并保存</button></div><p role="status">'+(draft.confirmed?'已校对':'待校对')+'</p></form>';
}
document.addEventListener('submit',async event=>{
  const form=event.target;
  const id=form.dataset.ocrDraft;
  if(!id)return;
  event.preventDefault();
  if(pending)return;
  const data=new FormData(form);
  const draft=Object.fromEntries(photoOcrFields.map(([key])=>[key,String(data.get(key)||'').trim()]));
  if(!draft.question){form.querySelector('[role=status]').textContent='先填写或校对题干。';return;}
  const existing=records.inbox.find(x=>x.id===id);
  if(!existing)return;
  await save('inbox',id,{...existing,ocrDraft:{...draft,confirmed:true}},existing);
  const savedForm=document.querySelector('[data-ocr-draft="'+CSS.escape(id)+'"]');
  if(savedForm)savedForm.closest('details').open=true;
});
let foregroundCaptureSync=false;
async function syncForegroundCaptures(){
  if((emailLogin&&sessionLocked)||!navigator.onLine||foregroundCaptureSync||document.visibilityState==='hidden')return;
  foregroundCaptureSync=true;
  let local;
  try{
    local=await openCaptureQueue();
    await syncCaptureQueue(local);
    await refreshInboxQuietly();
  }catch{}
  finally{local?.close();foregroundCaptureSync=false;}
}
window.addEventListener('pageshow',syncForegroundCaptures);
window.addEventListener('online',syncForegroundCaptures);
document.addEventListener('visibilitychange',syncForegroundCaptures);

document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-ocr-submit]');
  if(!button)return;
  const form=button.form,notice=form.querySelector('[role=status]'),id=button.dataset.ocrSubmit;
  button.disabled=true;
  try{
    await refreshPersonalJobs();
    const ready=personalJobs.find(x=>x.target===id&&x.kind==='ocr');
    if(ready?.state==='done'){
      const json=JSON.parse(ready.detail.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));
      for(const [key] of photoOcrFields)form.elements[key].value=String(json[key]??'').slice(0,2500);
      notice.textContent='请核对识别结果后保存';
      return;
    }
    if(!confirm('允许把这一张题图发给千问识别吗？'))return;
    const job=await endpoint('personal-jobs',{id,kind:'ocr',confirmExternal:true});
    notice.textContent=job.state==='uncertain'?'待核对发送状态':'已提交，稍后可载入结果';
  }catch(error){notice.textContent=error.message;}
  finally{button.disabled=false;}
});
