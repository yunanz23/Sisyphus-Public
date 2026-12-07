let errataFilter='active';
let retestSnapshot=null;

function errataRecords(rows){
  const today=chinaDate();
  const withStatus=rows.map(item=>({item,review:errorReviewStatus(item.reviewHistory)}));
  const due=withStatus.filter(({review,item})=>!review.mastered&&((review.due||item.correctedReviewDue)?(review.due||item.correctedReviewDue)<=today:!item.fixed));
  const archived=withStatus.filter(({review})=>review.mastered);
  const active=withStatus.filter(({review})=>!review.mastered);
  const tabs=[['active','待巩固',active],['due','今日待复测',due],['archived','已掌握',archived]];
  const selected=tabs.find(([id])=>id===errataFilter);
  const controls='<div class="catalog-groups" role="group" aria-label="按复测状态筛选">'
    +tabs.map(([id,label,items])=>'<button type="button" class="filter-chip" data-errata-filter="'+id+'" aria-pressed="'
      +(id===errataFilter)+'">'+label+' <span>'+items.length+'</span></button>').join('')+'</div>';
  const ordered=[...selected[2]].sort((a,b)=>Number(a.item.fixed)-Number(b.item.fixed));
  return controls+panel('错题档案',ordered.map(errataCard).join('')||empty('此范围内还没有错题。'));
}
function errataCard({item,review}){
  const history=item.reviewHistory||[];
  const due=review.due||item.correctedReviewDue;
  const next=due&&!review.mastered?' · 下次 '+due:'';
  return '<article class="errata-record"><div class="row"><div class="content">'+badge(item.subject)+badge(review.label)
    +'<strong>'+esc(item.topic)+'</strong><small>'+esc(item.date)+' · '+esc(item.cause)+'</small><small>'
    +history.length+' 次复测'+next+' · '+(item.fixed?'已订正':'待订正')+'</small></div><div class="actions">'
    +'<button type="button" class="mini" data-errata-retest="'+esc(item.id)+'">复测</button>'+edit('errors',item.id)+'</div></div>'
    +'<details><summary>题目、错因与复测记录</summary>'+lines('题目或出处',item.source)+(item.capturePhotoId?captureAttachment(item.capturePhotoId):'')+lines('原答案',item.wrongAnswer)
    +lines('错在哪里',item.reason)+lines('正确答案与解析',item.solution)
    +history.slice().reverse().map(entry=>'<div class="row"><div class="content"><strong>'+esc(entry.result)+'</strong><small>'
      +esc(entry.date)+'</small>'+lines('本次作答',entry.answer)+'</div></div>').join('')
    +'<div class="actions">'+btn(item.fixed?'恢复待订正':'标记订正','fixed','errors',item.id,'mini')+'</div></details></article>';
}
const retestDialog=$('#errata-retest-dialog');
const retestForm=$('#errata-retest-form');
document.addEventListener('click',event=>{
  const filter=event.target.closest('[data-errata-filter]');
  if(filter){
    errataFilter=filter.dataset.errataFilter;
    render();$('[data-errata-filter="'+errataFilter+'"]')?.focus({preventScroll:true});
    return;
  }
  const action=event.target.closest('[data-errata-retest]');
  if(!action||pending)return;
  retestSnapshot=records.errors.find(item=>item.id===action.dataset.errataRetest);
  if(!retestSnapshot)return;
  retestForm.reset();
  $('#errata-retest-title').textContent='复测 · '+retestSnapshot.topic;
  $('#errata-question').textContent=retestSnapshot.source||retestSnapshot.topic;
  if(retestSnapshot.capturePhotoId)$('#errata-question').insertAdjacentHTML('beforeend',captureAttachment(retestSnapshot.capturePhotoId));
  $('#errata-answer-key').textContent=retestSnapshot.solution||'这道题还没有保存解析，可对照原卷核对。';
  $('#errata-reveal').open=false;
  $('#errata-retest-error').textContent='';
  retestDialog.showModal();
});
$('#errata-retest-close').addEventListener('click',()=>{if(!pending)retestDialog.close();});
retestDialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
retestForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending||!retestSnapshot)return;
  const data=new FormData(retestForm);
  const answer=String(data.get('answer')||'').trim();
  const result=String(data.get('result')||'');
  if(!answer||!errorReviewResults.includes(result)){
    $('#errata-retest-error').textContent='先填写本次作答，再核对并选择复测结果。';
    return;
  }
  const existing=retestSnapshot.reviewHistory||[];
  const day=chinaDate();
  const entry={date:day,at:Math.max(Date.now(),(existing.at(-1)?.at||0)+1),answer,result};
  if(existing.length>=150||existing.at(-1)?.date>day){
    $('#errata-retest-error').textContent='暂时无法添加复测记录，请核对记录数量和设备日期。';
    return;
  }
  const submitButton=retestForm.querySelector('button[type=submit]');
  submitButton.disabled=true;
  const saved=await save('errors',retestSnapshot.id,{...retestSnapshot,reviewHistory:[...existing,entry]},retestSnapshot);
  submitButton.disabled=false;
  if(saved)retestDialog.close();
  else $('#errata-retest-error').textContent='未能保存，作答仍在。若另一端修改过这道题，请复制当前作答，关闭后重新打开复测。';
});
