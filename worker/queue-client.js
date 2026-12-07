let queueRecords=null,queueBusy=false,queueError='',queueDraft='',queueKind='答疑',queueContext=false,queueRequestId='',queueRoute='economy',queuePriority=1,queueExternal=false,chatgptPaused=false;
const queueTypes=['答疑','错题分析','复习规划','成绩分析'];
const queueStates={pending:'等待处理',running:'处理中',done:'已完成',failed:'失败',timed_out:'已超时',cancelled:'已取消'};
const inQueueView=()=>view==='assistant'||view==='queue';
function queueResults() {
  const tasks=queueRecords?.map(x=>{

    const control=['pending','running'].includes(x.state)?'<button type="button" class="mini" data-queue-cancel="'+esc(x.id)+'">取消</button>':
      ['failed','timed_out'].includes(x.state)&&x.attempts<3?'<button type="button" class="mini" data-queue-retry="'+esc(x.id)+'">重试</button>':'';
    return '<article class="row"><div class="content">'+badge(x.kind)+badge(queueStates[x.state]||x.state)
      +badge(x.route==='economy'?'低成本 API':'ChatGPT')+badge(['低优先','普通','高优先'][x.priority]||'普通')+'<small>'+esc(new Date(x.created).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))+' · 已领取 '+esc(x.attempts)+' 次</small>'
      +lines('任务',x.prompt)+lines('ChatGPT 回答',x.result)+lines('失败原因',x.error)
      +(x.state==='pending'&&x.route==='chatgpt'?'<details data-manual-id="'+esc(x.id)+'"><summary>在 ChatGPT 中处理并回传</summary><button type="button" class="mini" data-manual-copy="'+esc(x.id)+'">复制问题</button> <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">打开 ChatGPT</a><form data-manual-answer="'+esc(x.id)+'"><label>粘贴回答<textarea name="result" required maxlength="24000"></textarea></label><div class="actions">'+submit('保存回答')+'</div></form></details>':'')
      +'</div>'+control+'</article>';
  }).join('');
  return (queueError?'<p class="error" role="alert">'+esc(queueError)+'</p>':'')+(tasks||empty(queueRecords?'还没有任务。':'正在读取任务…'));
}
function queuePanel() {
  return panel('ChatGPT 任务','<form id="queue-form"><label>任务类型<select name="kind">'+queueTypes.map(x=>option(x,x,queueKind)).join('')+'</select></label>'
    +'<div class="form-grid"><label>处理方式<select name="route">'+option('economy','普通任务 · 低成本 API',queueRoute)+option('chatgpt','复杂任务 · ChatGPT',queueRoute)+'</select></label><label>优先级<select name="priority">'+option('0','低',String(queuePriority))+option('1','普通',String(queuePriority))+option('2','高',String(queuePriority))+'</select></label></div>'
    +'<label>题目或要求<textarea name="prompt" maxlength="12000" required placeholder="例如：解释这道导数题，指出我的错误。">'+esc(queueDraft)+'</textarea></label>'
    +'<label class="inline-check"><input type="checkbox" name="context" '+(queueContext?'checked':'')+'>允许所选模型使用提交时的学习档案摘要</label>'
    +(queueRoute==='economy'?'<label class="inline-check"><input type="checkbox" name="external" '+(queueExternal?'checked':'')+'>确认允许 DeepSeek 或通义千问接收本题及已选档案</label>':'')
    +'<div class="actions">'+submit('提交任务')+'</div><p id="queue-error" class="error" role="alert"></p></form>'
    +'<p class="small-print">复杂题可提交到队列，复制到 ChatGPT 并粘贴回答。普通任务可用低成本 API。Plus 剩余额度未知。</p>'

    +'<div class="section-space" id="queue-results" aria-live="polite">'+queueResults()+'</div>',
    '<button type="button" class="mini" id="queue-refresh">刷新状态</button>');
}
function queuePage() {return top('ChatGPT 任务','查看学习任务进度和回答')+queuePanel();}
let queueRefreshing=false;
async function refreshQueue() {
  if(queueRefreshing)return;
  queueRefreshing=true;
  try {
    const data=await endpoint('queue');
    queueRecords=data.tasks;chatgptPaused=data.chatgptPaused;queueError='';
    const pause=$('#queue-pause');
    if(pause)pause.textContent=chatgptPaused?'恢复 ChatGPT 领取':'遇到限额，暂停 ChatGPT 领取';
  }
  catch(error) {queueError=error.message;}
  finally {queueRefreshing=false;if(inQueueView()&&$('#queue-results')&&!$('#queue-results details[open]'))$('#queue-results').innerHTML=queueResults();}
}
document.addEventListener('input',event=>{
  if(!event.target.closest('#queue-form'))return;
  const field=event.target;
  if(field.name==='prompt') {queueDraft=field.value;queueRequestId='';}
  if(field.name==='kind') {queueKind=field.value;queueRequestId='';}
  if(field.name==='context') {queueContext=field.checked;queueRequestId='';}
  if(field.name==='priority') {queuePriority=Number(field.value);queueRequestId='';}
  if(field.name==='external') {queueExternal=field.checked;queueRequestId='';}
  if(field.name==='route') {queueRoute=field.value;queueExternal=false;queueRequestId='';render();}
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id!=='queue-form')return;
  event.preventDefault();
  if(queueBusy)return;
  const data=new FormData(form),prompt=String(data.get('prompt')||'').trim();
  if(!prompt){$('#queue-error').textContent='请输入题目或任务要求。';return;}
  queueBusy=true;
  const button=form.querySelector('button[type=submit]');
  const controls=[...form.elements];
  controls.forEach(control=>{control.disabled=true;});
  try {
    const context=data.has('context');
    queueRequestId ||= crypto.randomUUID();
    await endpoint('queue',{id:queueRequestId,kind:data.get('kind'),prompt,priority:Number(data.get('priority')),route:data.get('route'),confirmExternal:data.has('external'),useProfile:context,confirmContext:context});
    queueDraft='';queueRequestId='';queueContext=false;queueExternal=false;
    if(inQueueView())render();
    await refreshQueue();
    tell('已提交，等待处理');
  } catch(error) {if(inQueueView()&&$('#queue-error'))$('#queue-error').textContent=error.message;}
  finally {queueBusy=false;controls.forEach(control=>{control.disabled=false;});button.disabled=false;}
});
document.addEventListener('click',async event=>{
  const refresh=event.target.closest('#queue-refresh');
  const retry=event.target.closest('[data-queue-retry]');
  const cancel=event.target.closest('[data-queue-cancel]');
  const copy=event.target.closest('[data-queue-copy]');
  const pause=event.target.closest('#queue-pause');
  if(!refresh&&!retry&&!cancel&&!copy&&!pause||queueBusy)return;
  queueBusy=true;
  try {
    if(copy) {
      await navigator.clipboard.writeText(copy.dataset.queueCopy);
      tell('已复制，可粘贴到 ChatGPT');
      return;
    }
    if(pause)await endpoint('queue',{action:'pause',paused:!chatgptPaused});
    if(cancel) {
      if(!confirm('取消此任务？取消后将停止接收这次的回答。'))return;
      await endpoint('queue',{action:'cancel',id:cancel.dataset.queueCancel});
    }
    if(retry)await endpoint('queue',{action:'retry',id:retry.dataset.queueRetry});
    await refreshQueue();
  } catch(error) {tell(error.message);}
  finally {queueBusy=false;}
});
setInterval(()=>{if(inQueueView()&&!document.hidden)refreshQueue();},15000);
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-manual-copy]');
  if(!button)return;
  try {
    const data=await endpoint('manual-chatgpt?id='+encodeURIComponent(button.dataset.manualCopy));
    if(!confirm('将问题及已选档案复制到剪贴板，以便手动发送给 ChatGPT？'))return;
    await navigator.clipboard.writeText(data.prompt);
    tell('已复制');
  }catch(error){tell(error.message);}
});
document.addEventListener('submit',async event=>{
  const form=event.target.closest('[data-manual-answer]');
  if(!form)return;
  event.preventDefault();
  const button=form.querySelector('button[type=submit]');
  if(button.disabled)return;
  button.disabled=true;
  try {
    await endpoint('manual-chatgpt?id='+encodeURIComponent(form.dataset.manualAnswer),{result:new FormData(form).get('result')});
    form.closest('details').open=false;
    await refreshQueue();
    tell('回答已保存');
  }catch(error){tell(error.message);}
  finally{button.disabled=false;}
});
startStudyDesk();
