const kindNames=['待办','解惑','了解','月计划','年计划'];
const kindColors=['#356584','#8051a4','#276b53','#a45521','#a34363'];
const kindOf=x=>kindNames.includes(x.category)?x.category:({'学习疑问':'解惑','兴趣探索':'了解'}[x.category]||'待办');
let personalJobs=[];
let selectingInbox=false, batchSubmitting=false, batchFeedback='';
const inboxSelection=new Set();
const taskText=x=>x.sourceFragment||x.originalText||x.title;
function splitSuggestion(job,itemId){
  if(!job)return '';
  const retry=job.updated&&['done','failed'].includes(job.state)?btn('重新拆分','retry-split','inbox',itemId,'mini'):'';
  if(job.state!=='done'){
    const status={pending:'等待 AI 处理',sending:'AI 正在拆分',uncertain:'处理结果待核对',failed:'AI 拆分失败'};
    return '<p>'+esc(job.detail||status[job.state]||'AI 拆分状态待确认')+'</p>'+retry;
  }
  let pieces;
  try{
    pieces=JSON.parse(job.detail.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
  }catch{}
  const invalid=!Array.isArray(pieces)||pieces.length<2||pieces.length>8||pieces.some(piece=>
    typeof piece!=='string'&&typeof piece?.fragment!=='string');
  if(invalid)return '<p>AI 没有给出可采纳的拆分建议。你可以点「手动拆分」整理。</p>'+retry;
  const items=pieces.map(piece=>{
    const title=typeof piece==='string'?piece:piece.summary||piece.fragment;
    const category=kindOf({category:piece.type});
    return '<li><strong>'+esc(category)+'</strong> · '+esc(title)+'</li>';
  }).join('');
  return '<p><strong>AI 建议拆成 '+pieces.length+' 项</strong></p><ol>'+items+'</ol>'
    +btn('采纳拆分','apply-split','inbox',itemId,'mini')+retry;
}
function personalTaskRow(x){
  const tone=kindColors[kindNames.indexOf(kindOf(x))];
  const answer=personalJobs.find(job=>job.target===x.id&&['answer','deepseek'].includes(job.kind));
  const parts=personalJobs.find(job=>job.target===x.id&&job.kind==='split');
  return '<article class="row personal-row" style="--task-tone:'+tone+'" data-personal-row="'+esc(x.id)+'">'
    +(selectingInbox&&!x.done?'<input type="checkbox" data-inbox-select value="'+esc(x.id)+'" aria-label="选择 '+esc(x.title)+'" '+(inboxSelection.has(x.id)?'checked':'')+(batchSubmitting?' disabled':'')+'>':'')
    +'<button class="task-circle" type="button" aria-label="'+esc((x.done?'撤销完成 ':'完成 ')+x.title)
    +'" aria-pressed="'+Boolean(x.done)+'" data-personal-toggle="'+esc(x.id)+'">'+(x.done?'✓':'')+'</button><div class="content">'
    +'<strong class="personal-title">'+esc(x.title)+'</strong><small>'+esc(kindOf(x))+(x.deadline?' · 截止 '+esc(x.deadline):' · 日期待确认')
    +(x.done&&x.completedAt?' · '+esc(x.completedAt.slice(0,10)):'')+'</small>'
    +'<details><summary>原文与处理</summary><p class="pre">'+esc(taskText(x))+'</p>'
    +(x.photo?captureAttachment(x.id,true):'')
    +'<div class="actions">'+edit('inbox',x.id)+(!x.done?btn('手动拆分','split-task','inbox',x.id,'mini'):'')
    +(!x.done?btn('后台拆分','split-job','inbox',x.id,'mini'):'')
    +(!x.done?btn('转错题','file-inbox','error',x.id,'mini')+btn('转待办','file-inbox','task',x.id,'mini')+btn('归档','file-inbox','archive',x.id,'mini'):'')
    +(kindOf(x)==='解惑'?btn(answer?.state==='done'?'查看答复':'提交解惑','answer-job','inbox',x.id,'mini')+(!x.photo?btn('DeepSeek 文字推理','deepseek-job','inbox',x.id,'mini'):''):'')+'</div>'
    +(answer?'<p>'+esc(({done:answer.detail,pending:'已提交',sending:'已提交',uncertain:'待核对发送状态',failed:'失败可重试'})[answer.state]||answer.state)+'</p>':'')
    +'<div data-split-suggestion>'+splitSuggestion(parts,x.id)+'</div>'
    +'<div data-manual-split hidden><label>每行填一个原文片段，至少两行。拆完可以逐条编辑。'
    +'<textarea rows="4" data-split-pieces>'+esc(taskText(x).replace(/[。；]/g,'\n'))+'</textarea></label>'
    +btn('保存手动拆分','save-manual-split','inbox',x.id,'mini')+'</div>'
    +'<p data-split-status role="status" hidden></p>'
    +'</details></div></article>';
}
function personalInbox(){
  const q=(inboxSearch||'').trim();
  const all=records.inbox.filter(x=>!x.splitChildren?.length&&!x.mergedBack&&(!q||taskText(x).includes(q)||x.title.includes(q)));
  const active=all.filter(x=>!x.done).sort((a,b)=>kindNames.indexOf(kindOf(a))-kindNames.indexOf(kindOf(b))||
    Number(b.priority==='紧急')-Number(a.priority==='紧急')||(a.planned||'').localeCompare(b.planned||''));
  const finished=all.filter(x=>x.done).sort((a,b)=>(b.completedAt||'').localeCompare(a.completedAt||''));
  return top('待办','周六集中处理',captureLink())
    +'<div class="actions"><button type="button" data-inbox-batch="toggle" '+(batchSubmitting?'disabled':'')+'>'+(selectingInbox?'退出多选':'多选')+'</button>'
    +(selectingInbox?'<button type="button" data-inbox-batch="send" '+(batchSubmitting?'disabled':'')+'>交给 AI（'+inboxSelection.size+'）</button>':'')
    +'</div><p role="status" data-inbox-batch-feedback>'+esc(batchFeedback)+'</p>'
    +'<label class="sort">搜索待办<input id="inbox-search" type="search" value="'+esc(q)+'"></label>'
    +panel('未完成',active.map(personalTaskRow).join('')||empty('暂无待处理事项'))
    +panel('已完成',finished.map(personalTaskRow).join('')||empty('暂无已完成事项'))
    +'<details><summary>拆分记录</summary>'+records.inbox.filter(x=>x.splitChildren?.length).map(x=>'<div class="row"><span>'+esc(x.title)+'</span>'+btn('撤销拆分并合回原文','merge-back','inbox',x.id,'mini')+'</div>').join('')+'</details>';
}
document.addEventListener('change',event=>{
  const checkbox=event.target.closest('[data-inbox-select]');
  if(!checkbox||batchSubmitting)return;
  if(checkbox.checked)inboxSelection.add(checkbox.value);
  else inboxSelection.delete(checkbox.value);
  const submit=$('[data-inbox-batch="send"]');
  if(submit)submit.textContent='交给 AI（'+inboxSelection.size+'）';
});
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-inbox-batch]');
  if(!button||batchSubmitting)return;
  if(button.dataset.inboxBatch==='toggle'){
    selectingInbox=!selectingInbox;
    inboxSelection.clear();
    batchFeedback='';
    render();
    return;
  }
  const ids=records.inbox.filter(item=>inboxSelection.has(item.id)&&!item.done&&!item.mergedBack&&!item.splitChildren?.length).map(item=>item.id);
  if(!ids.length){
    batchFeedback='请先勾选待办。';
    $('[data-inbox-batch-feedback]').textContent=batchFeedback;
    return;
  }
  if(!confirm('将选中的 '+ids.length+' 条待办分别交给千问拆分？每条按现有 API 预算计费。'))return;
  batchSubmitting=true;
  batchFeedback='正在提交 '+ids.length+' 条待办…';
  render();
  let submitted=0,existing=0;
  const failures=[];
  try{
    await refreshPersonalJobs();
    for(const id of ids){
      const previous=personalJobs.find(job=>job.target===id&&job.kind==='split');
      if(previous&&['done','pending','sending','uncertain'].includes(previous.state)){
        existing++;
        inboxSelection.delete(id);
        continue;
      }
      try{
        const result=await endpoint('personal-jobs',{id,kind:'split',confirmExternal:true,retryUpdated:previous?.updated});
        if(result.state==='pending')submitted++;
        else existing++;
        inboxSelection.delete(id);
      }catch(error){failures.push(error.message);}
    }
    await refreshPersonalJobs();
  }finally{
    batchSubmitting=false;
    batchFeedback='本批提交 '+submitted+' 条，已有任务 '+existing+' 条'+(failures.length?'，失败 '+failures.length+' 条。'+failures[0]:'。');
    if(view==='inbox')render();
  }
});

async function refreshPersonalJobs(){
  try{
    const next=await endpoint('personal-jobs');
    if(JSON.stringify(next)===JSON.stringify(personalJobs))return;
    personalJobs=next;
    if(view!=='inbox'||pending||$('#editor').open)return;
    if(!document.querySelector('.personal-row details[open]')){
      render();
      return;
    }
    for(const row of document.querySelectorAll('[data-personal-row]')){
      const itemId=row.dataset.personalRow;
      const slot=row.querySelector('[data-split-suggestion]');
      const job=personalJobs.find(job=>job.target===itemId&&job.kind==='split');
      const html=splitSuggestion(job,itemId);
      if(slot.splitSuggestionMarkup===html)continue;
      slot.innerHTML=html;
      slot.splitSuggestionMarkup=html;
    }
  }catch{}
}
document.addEventListener('click',async event=>{
  const toggle=event.target.closest('[data-personal-toggle]');
  const command=event.target.closest('[data-act=split-task],[data-act=save-manual-split],[data-act=split-job],[data-act=retry-split],[data-act=apply-split],[data-act=answer-job],[data-act=deepseek-job],[data-act=merge-back]');
  if((!toggle&&!command)||pending)return;
  const item=records.inbox.find(x=>x.id===(toggle?.dataset.personalToggle||command?.dataset.id));
  if(!item)return;
  const row=command?.closest('[data-personal-row]');
  const localStatus=row?.querySelector('[data-split-status]');
  const feedback=message=>{
    if(localStatus){
      localStatus.textContent=message;
      localStatus.hidden=false;
    }
    tell(message);
  };
  if(command)command.disabled=true;
  try {
    if(toggle){
      toggle.disabled=true;
      const updated=await endpoint('personal-task',{id:item.id,done:!item.done,expectedRevision:item._revision});
      if(updated.done&&!motionOff&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        toggle.textContent='✓';
        toggle.setAttribute('aria-pressed','true');
        toggle.closest('article').classList.add('task-finishing');
        await new Promise(resolve=>setTimeout(resolve,240));
      }
      records.inbox=records.inbox.map(x=>x.id===item.id?updated:x);
      rememberDesk();render();
    }else if(command.dataset.act==='merge-back'){
      await endpoint('personal-merge-back',{id:item.id,expectedRevision:item._revision});
      records=await api();rememberDesk();render();
    }else if(command.dataset.act==='apply-split'){
      const job=personalJobs.find(x=>x.target===item.id&&x.kind==='split'&&x.state==='done');
      if(!job){feedback('这条拆分建议还不可用，请稍后刷新。');return;}
      feedback('正在采纳拆分…');
      await endpoint('personal-split',{id:item.id,expectedRevision:item._revision,jobId:job.id});
      records=await api();rememberDesk();render();tell('已采纳拆分');
    }else if(command.dataset.act==='split-task'){
      const editor=row.querySelector('[data-manual-split]');
      editor.hidden=!editor.hidden;
      if(!editor.hidden)editor.querySelector('textarea').focus();
    }else if(command.dataset.act==='save-manual-split'){
      const pieces=row.querySelector('[data-split-pieces]').value.split('\n').map(x=>x.trim()).filter(Boolean);
      if(pieces.length<2){feedback('请至少填写两行。');return;}
      feedback('正在保存拆分…');
      await endpoint('personal-split',{id:item.id,expectedRevision:item._revision,pieces});
      records=await api();rememberDesk();render();tell('已保存手动拆分');
    }else{
      const answer=personalJobs.find(job=>job.target===item.id&&job.kind==='answer'&&job.state==='done');
      if(answer&&command.dataset.act==='answer-job'){tell(answer.detail);return;}
      const kind=({'answer-job':'answer','deepseek-job':'deepseek'})[command.dataset.act]||'split';
      const split=kind==='split'?personalJobs.find(job=>job.target===item.id&&job.kind==='split'):null;
      if(split&&['pending','sending'].includes(split.state)){feedback('AI 正在拆分，请稍候。');return;}
      if(split?.state==='uncertain'){feedback('上一轮发送状态待核对，请先手动拆分。');return;}
      const retryUpdated=split?.updated;
      const question=retryUpdated?'重新让千问拆分这条事项？这会发起一次新调用。':'允许将这条事项必要内容发给配置的模型吗？';
      if(!confirm(question))return;
      const job=await endpoint('personal-jobs',{id:item.id,kind,confirmExternal:true,retryUpdated});
      feedback(job.state==='done'?'已有拆分或答复，可在下方查看。':'已提交');
      await refreshPersonalJobs();
    }
  }catch(error){feedback(error.message);}
  finally{if(toggle)toggle.disabled=false;if(command)command.disabled=false;}
});
setInterval(()=>{if(view==='inbox'&&document.visibilityState==='visible')void refreshPersonalJobs();},5000);
