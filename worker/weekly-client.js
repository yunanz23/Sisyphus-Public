let selectedWeek=null;
const quoteLines=[
  '今天解开一个结，明天就少一处停顿。',
  '把难题拆到纸上，每一小步都有方向。',
  '把今天能学会的这一点，留给明天的自己。',
  '做完这一题，给下一步留一句提醒。',
  '愿意重新试一次，也是在向前。'
];
let visibleQuote;
function pickQuote(){
  let last=-1;
  try{last=Number(sessionStorage.getItem('sisyphus:last-quote')??-1);}catch{}
  const indices=quoteLines.map((_,i)=>i).filter(i=>i!==last);
  const index=indices[Math.floor(Math.random()*indices.length)];
  try{sessionStorage.setItem('sisyphus:last-quote',String(index));}catch{}
  return quoteLines[index];
}
function weekId(date){return monday(date);}
function weekOfYear(date){
  const Thursday=new Date(shift(weekId(date),3)+'T00:00:00Z');
  return Math.ceil(((Thursday-Date.UTC(Thursday.getUTCFullYear(),0,1))/86400000+1)/7);
}
let weeklyListMode=false, weeklyDetail=false;
function weeklyFolders(){
  const entries=[...(records.weeklyQuestions||[])].sort((a,b)=>a.subject.localeCompare(b.subject,'zh-CN')
    ||(a.order??Number.MAX_SAFE_INTEGER)-(b.order??Number.MAX_SAFE_INTEGER)||a.title.localeCompare(b.title,'zh-CN'));
  const archives=records.weeklyArchives||[];
  const buckets=[...new Set([weekId(chinaDate()),...entries.map(x=>weekId(x.date)),...archives.map(x=>weekId(x.date)),...(selectedWeek?[selectedWeek]:[])])].sort().reverse();
  const root=selectedWeek||buckets.find(date=>archives.some(x=>x.date===date)||entries.some(x=>weekId(x.date)===date))||buckets[0];
  const title='第 '+weekOfYear(root)+' 周解惑';
  const headings=top('每周解惑','',weeklyDetail?'<button type="button" data-shelf-back="weekly">返回文件夹架</button>':
    btn('＋ 记解惑','add','weeklyQuestions','','primary'));
  if(!weeklyDetail)return headings+'<label>选择日期<input id="weekly-select" type="date" value="'+esc(root)+'"></label>'
    +'<div class="actions"><button type="button" class="mini" id="weekly-mode">'+(weeklyListMode?'文件夹模式':'列表模式')+'</button></div>'
    +renderShelf({kind:'weekly',label:'每周解惑文件夹',selected:root,list:weeklyListMode,
      items:buckets.map(key=>({id:key,title:'第 '+weekOfYear(key)+' 周解惑'}))});
  const current=entries.filter(x=>weekId(x.date)===root);
  const archive=archives.find(x=>x.date===root);
  const sections=[...new Set(current.map(x=>x.subject))].map(subject=>'<section><h3>'+esc(subject)+'</h3>'
    +current.filter(x=>x.subject===subject).map(x=>'<article class="row"><div class="content"><strong>'+esc(x.title)+'</strong>'
      +lines('题目',x.question)+lines('答复',x.answer)+lines('来源',x.source)+shelfFiles(x.files)+'</div>'+edit('weeklyQuestions',x.id)+'</article>').join('')+'</section>').join('');
  return headings+'<div class="weekly-print" data-shelf-detail>'+panel(title,'<p>'+esc(root)+' 至 '+esc(shift(root,6))+'</p>'
    +(archive?.files?.length?'<h3>原件和配图</h3>'+shelfFiles(archive.files):'')
    +(sections||empty(archive?'完整内容见原件。':'本周暂无解惑。')),
    '<div class="actions">'+btn('＋ 记本周解惑','add','weeklyQuestions','','mini')
    +(current.length?'<button type="button" class="mini" id="weekly-print">确认稿件并打开打印预览</button>':'')+'</div>')+'</div>';
}
document.addEventListener('change',event=>{
  if(event.target.id==='weekly-select'&&event.target.value){selectedWeek=weekId(event.target.value);render();}
});
document.addEventListener('click',event=>{
  if(event.target.closest('#weekly-mode')){weeklyListMode=!weeklyListMode;render();}
});
function studyCalendar(){
  const start=monday(day);
  const items=[
    ...records.tasks.map(x=>({date:x.date,title:x.title,done:x.done})),
    ...records.inbox.filter(x=>(x.deadline||x.planned)&&!x.mergedBack&&!x.splitChildren).map(x=>({date:x.deadline||x.planned,title:x.title,done:x.done})),
    ...records.sessions.filter(x=>x.reviewDue&&x.mastery!=='已掌握').map(x=>({
      date:x.reviewDue,title:'复看 '+(records.books.find(book=>book.id===x.book)?.title||'教辅')
    }))
  ];
  const weekdayNames=['周一','周二','周三','周四','周五','周六','周日'];
  const days=weekdayNames.map((name,i)=>{
    const date=shift(start,i);
    const count=items.filter(item=>item.date===date&&!item.done).length;
    return '<button class="mini" type="button" data-calendar-day="'+date+'" aria-pressed="'+(date===day)
      +'" aria-label="'+date+' '+name+'，'+count+' 项待处理"><small>'+name+'</small><strong>'+Number(date.slice(8))
      +'</strong><span aria-hidden="true">'+(count?count:'·')+'</span></button>';
  }).join('');
  const agenda=items.filter(item=>item.date===day).map(item=>'<li'+(item.done?' class="calendar-done"':'')+'>'+esc(item.title)+'</li>').join('');
  return '<div class="calendar-week"><button class="mini" type="button" data-calendar-day="'+shift(day,-7)
    +'" aria-label="上一周">‹</button><span>'+esc(fmt(start))+' 至 '+esc(fmt(shift(start,6)))
    +'</span><button class="mini" type="button" data-calendar-day="'+shift(day,7)+'" aria-label="下一周">›</button></div>'
    +'<div class="calendar-days">'+days+'</div>'
    +(agenda?'<ul class="calendar-agenda">'+agenda+'</ul>':empty('所选日期暂无日程。'));
}
document.addEventListener('click',event=>{
  const date=event.target.closest('[data-calendar-day]')?.dataset.calendarDay;
  if(date&&date!==day){day=date;render();$('[data-calendar-day="'+date+'"]')?.focus({preventScroll:true});}
});
function dailyQuote(){
  visibleQuote??=pickQuote();
  return '<p class="daily-quote"><strong>励志一句</strong> '+esc(visibleQuote)+'</p>';
}
function dailyExtras(){
  const mood=records.notes.find(x=>x.id==='mood-'+day);
  const choices=['🙂','😌','😐','😟','😴'];
  const moodButtons=choices.map(icon=>'<button class="mini" type="button" data-mood="'+icon+'" aria-pressed="'+(icon===mood?.content)+'">'+icon+'</button>').join('');
  const pendingBooks=records.books.filter(book=>records.sessions.some(x=>x.book===book.id&&x.reviewDue&&x.reviewDue<=day&&x.mastery!=='已掌握'));
  return '<div class="daily-extras">'+panel('日历与心情',studyCalendar()+'<div class="actions" role="group" aria-label="所选日心情">'+moodButtons+'</div>')+
    panel('复看与解惑','<p>'+pendingBooks.length+' 本教辅待复看</p><div class="actions">'+btn('每周解惑','page','weeklyQuestions')+
    btn('教辅书架','page','books')+'</div>')+'</div>';
}
document.addEventListener('click',async event=>{
  const mood=event.target.closest('[data-mood]');
  if(!mood||pending)return;
  await save('notes','mood-'+day,{title:'心情 · '+day,content:mood.dataset.mood});
});
let chartDragging=false;
document.addEventListener('pointerdown',event=>{
  if(event.target.closest('[data-chart-plot]'))chartDragging=true;
});
document.addEventListener('pointermove',event=>{
  if(!chartDragging||view!=='scores')return;
  const plot=$('[data-chart-plot]');
  if(!plot)return;
  const rect=plot.getBoundingClientRect();
  const ids=JSON.parse(plot.dataset.chartPlot);
  const fraction=(event.clientX-rect.left)/rect.width;
  const chosen=ids[Math.max(0,Math.min(ids.length-1,Math.round((fraction-.04)/.92*(ids.length-1))))];
  if(chosen&&chosen!==selectedExam){selectedExam=chosen;render();}
});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,()=>{chartDragging=false;});
document.querySelector('.brand')?.addEventListener('click',event=>{
  if(motionOff)return;
  const brand=event.currentTarget;
  brand.classList.remove('is-spinning');
  void brand.offsetWidth;
  brand.classList.add('is-spinning');
});
function qaPage(){
  return top('运行验收','仅用隔离样本')+
    panel('程序断言','<div class="actions"><button type="button" data-qa-case="email">登录、重启和去重</button><button type="button" data-qa-case="broken">故意失败</button></div><pre class="pre" id="qa-output" aria-live="polite"></pre>');
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-qa-case]');
  if(!button)return;
  button.disabled=true;
  const output=$('#qa-output');
  output.textContent='正在运行…';
  try{
    const res=await fetch('/api/qa/'+button.dataset.qaCase,{headers:{'X-Sisyphus-QA':'run'}});
    if(!res.ok)throw Error('当前实例未开放运行验收。');
    const data=await res.json();
    output.textContent=(data.status==='passed'?'通过':'失败')+' · '+data.milliseconds+' ms\n'+data.log;
  }catch(error){output.textContent=error.message;}
  finally{button.disabled=false;}
});
const searchKinds=['papers','exams'];
function lookupStudy(query){
  const cleaned=query.trim().replace(/^(找|查找|搜索|我哪次考了多少)\s*/,'');
  const tokens=cleaned.split(/[\s＋+]+/).filter(Boolean);
  return searchKinds.flatMap(kind=>records[kind].filter(item=>!tokens.length||tokens.every(token=>
    [item.title,item.date,item.year,item.subject,item.topic,item.type,item.source].some(value=>String(value??'').includes(token))))
    .map(item=>({kind,item}))).slice(0,12);
}
document.body.insertAdjacentHTML('beforeend','<button class="study-lookup-launch mini" type="button" id="study-lookup-launch">站内找资料</button>'+
  '<dialog id="study-lookup"><div class="toolbar"><h2>站内查询</h2><button class="mini" id="study-lookup-close">关闭</button></div>'+
  '<form id="study-lookup-form"><label>考试、年份、卷别或题目<input name="query" type="search" required maxlength="100"></label><button type="submit">查询</button></form><div id="study-lookup-results"></div></dialog>');
$('#study-lookup-launch').addEventListener('click',()=>{if(records)$('#study-lookup').showModal();});
$('#study-lookup-close').addEventListener('click',()=>$('#study-lookup').close());
$('#study-lookup-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const query=String(new FormData(event.currentTarget).get('query')||'');
  const matches=lookupStudy(query);
  const local=matches.map(({kind,item})=>'<p><button class="mini" type="button" data-lookup-item="'+esc(item.id)+'" data-lookup-kind="'+kind+'">'
    +esc(item.title)+' · '+esc(item.date||item.year)+(kind==='exams'?' · '+esc(item.score)+' 分':'')+'</button></p>').join('');
  let catalog='',failed=false;
  try{
    const found=await endpoint('library?scope=papers&q='+encodeURIComponent(query.replace(/^(找|查找|搜索)\s*/,'').trim()));
    catalog=found.rows.filter(row=>row.ready).slice(0,8).map(row=>'<p><a href="'+libraryUrl(row.id)+'">'+esc(row.name)+'</a></p>').join('');
  }catch{failed=true;}
  $('#study-lookup-results').innerHTML=local+catalog+(!local&&!catalog?empty(failed?'资料搜索失败，可重试。':'未找到匹配记录。'):'');
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-lookup-item]');
  if(!button)return;
  $('#study-lookup').close();
  if(button.dataset.lookupKind==='exams'){selectedExam=button.dataset.lookupItem;view='examArchive';}
  else {paperFocus=button.dataset.lookupItem;view='papers';void refreshPaper(paperFocus);}
  render();window.scrollTo(0,0);
});

document.addEventListener('click',event=>{
  if(!event.target.closest('#weekly-print'))return;
  if(!confirm('稿件已核对？确定后可以在打印预览中另存为 PDF。'))return;
  document.body.dataset.printWeekly='yes';
  window.print();
});
window.addEventListener('afterprint',()=>delete document.body.dataset.printWeekly);
document.addEventListener('submit',async event=>{
  const id=event.target.dataset.coverUpload;
  if(!id)return;
  event.preventDefault();
  const file=event.target.elements.cover.files[0];
  if(!file||file.size>1024*1024){tell('请选择 1 MiB 以内的封面图。');return;}
  const button=event.target.querySelector('button');
  button.disabled=true;
  try{
    const reader=new FileReader();
    const data=await new Promise((resolve,reject)=>{
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);
    });
    await endpoint('book-cover?id='+encodeURIComponent(id),{media:file.type,data});
    records=await api();rememberDesk();render();tell('教辅封面已保存。');
  }catch(error){tell(error.message||'封面保存失败。');}
  finally{button.disabled=false;}
});
