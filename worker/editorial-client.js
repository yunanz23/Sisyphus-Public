const appearanceKey='sisyphus-appearance';
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let savedTheme='';
try {savedTheme=localStorage.getItem(appearanceKey)||'';} catch {}
let motionOff=false;
try {motionOff=localStorage.getItem(appearanceKey+'-motion')==='off';} catch {}
let chronicleMonth=chinaDate().slice(0,7);

function startAppearance(){
  const dark=savedTheme==='dark'||(savedTheme!=='light'&&systemTheme.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.documentElement.dataset.motion=motionOff?'off':'auto';
  $('meta[name=theme-color]').content=dark?'#141c25':'#edf0f3';
  $('#theme-switch').setAttribute('aria-pressed',String(dark));
  $('#theme-switch').setAttribute('title',dark?'切换浅色':'切换深色');
}
$('#theme-switch').addEventListener('click',()=>{
  savedTheme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  try {localStorage.setItem(appearanceKey,savedTheme);} catch {}
  startAppearance();
  drawStudyMountain();
});
systemTheme.addEventListener('change',()=>{startAppearance();drawStudyMountain();});

function taskRow(x){
  return '<div class="row"><input class="check" type="checkbox" data-task="'+esc(x.id)+'" aria-label="'+esc(x.title)
    +'"'+(x.done?' checked':'')+'><div class="content"><strong>'+esc(x.title)+'</strong><small>'
    +badge(x.subject)+(x.minutes?esc(x.minutes)+' 分钟':'')+'</small>'+lines('完成情况',x.outcome)+'</div>'+edit('tasks',x.id)+'</div>';
}
let mountainExamId='';
function mountainOverview(){
  const target=goalValue(),exams=newest(records.exams),[latest,previous]=exams;
  const recent=view==='ascent'?(exams.find(x=>x.id===mountainExamId)||latest):latest;
  const ratio=isNumber(recent?.score)&&target>0?recent.score/target:null;
  const delta=latest&&previous&&[latest,previous].every(item=>item.comparisonBasis!=='unverified')
    ?signed(latest.score-previous.score)+' 分':'—';
  const facts=[['目标分数',target?target+' 分':'—'],['距目标',ratio===null?'—':Math.max(0,Math.round((target-recent.score)*100)/100)+' 分'],
    ['较上一次',delta],['2027 安徽高考','考期以官方日程为准']];
  return '<section class="ascent-hero"><figure class="ascent-figure"><canvas id="study-mountain" tabindex="0" role="img" aria-describedby="study-mountain-caption" aria-label="'+(ratio===null?'山体等待成绩定位':'山体进度 '+Math.round(ratio*100)+'%')
    +'" data-exams="'+esc(JSON.stringify(view==='ascent'?exams.filter(x=>isNumber(x.score)).map(x=>({id:x.id,score:x.score})):[]))+'" data-selected="'+esc(recent?.id)+'" data-ratio="'+(ratio??'')+'" data-score="'+esc(recent?.score)+'" data-goal="'+target+'"></canvas><figcaption id="study-mountain-caption">'
    +(ratio===null?'录入总分和目标分后定位':'岩石位置按最近总分 ÷ 目标分计算 · '+Math.round(ratio*100)+'%')+'<span class="mountain-hint">左右拖动旋转</span></figcaption></figure>'
    +'<div class="ascent-readout"><small>'+(view==='ascent'?'所选考试':'最近总分')+(recent?' · '+esc(recent.date.slice(5)):'')+'</small><div class="ascent-score"><strong>'
    +display(recent?.score)+'</strong> 分</div>'+(recent?'<p>'+esc(recent.title)+'</p>':'')
    +'<dl>'+facts.map(([name,value])=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></div></section>';
}
function ascentPage(){
  const exams=newest(records.exams).filter(x=>isNumber(x.score));
  const options=exams.map(x=>'<button type="button" class="filter-chip" data-mountain-exam="'+esc(x.id)+'" aria-pressed="'+(x.id===(mountainExamId||exams[0]?.id))+'">'+esc(x.date)+' · '+esc(x.title)+' · '+esc(x.score)+' 分</button>').join('');
  return top('攀登山','查看历次考试与目标差距',captureLink())+mountainOverview()+panel('历次考试',options||empty('暂无考试成绩。'))+panel('目标院校历史录取 · 2025 安徽物理类','<p>物理＋不限 631 分 · 物理＋化学 637 分 · 苏州医学院物理＋化学 642 分</p><p><a href="https://zsb.suda.edu.cn/view.aspx?id=2810" rel="noreferrer" target="_blank">目标院校本科招生网 · 各专业组最低分</a></p>');
}
function chroniclePage(){
  const inMonth=date=>typeof date==='string'&&date.startsWith(chronicleMonth);
  const tasks=records.tasks.filter(x=>inMonth(x.date));
  const logs=records.sessions.filter(x=>inMonth(x.date));
  const exams=records.exams.filter(x=>inMonth(x.date));
  const reflections=records.reviews.filter(x=>inMonth(x.id));
  const words=records.words.flatMap(x=>x.history||[]).filter(x=>inMonth(x.date));
  const events=[
    ...exams.map(x=>[x.date,x.title,'考试总分 '+x.score+' 分']),
    ...logs.map(x=>[x.date,records.books.find(b=>b.id===x.book)?.title||'教辅记录','新增 '+x.amount+(records.books.find(b=>b.id===x.book)?.unit||'')]),
    ...reflections.map(x=>[x.id,'每周复盘',x.next||x.good||'']),
    ...tasks.filter(x=>x.done).map(x=>[x.date,x.title,'已完成 · '+x.subject]),
  ].sort((a,b)=>b[0].localeCompare(a[0]));
  const timeline=events.map(([date,title,detail])=>'<div class="row chronicle-row"><time datetime="'+esc(date)+'">'+esc(date.slice(5))
    +'</time><div class="content"><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></div></div>').join('');
  return top('复读纪年','', '<label>月份<input type="month" id="chronicle-month" value="'+esc(chronicleMonth)+'"></label>')
    +'<div class="stats">'+[[countDone(tasks)+' / '+tasks.length,'完成任务'],[logs.length,'教辅进度记录'],[words.length,'词汇复习次数']].map(([value,label])=>
      '<div class="stat"><strong>'+value+'</strong><small>'+label+'</small></div>').join('')+'</div>'
    +panel(esc(chronicleMonth.replace('-',' 年 ')+' 月'),timeline||empty('这个月暂无进度记录。'));
}
document.addEventListener('change',event=>{
  if(event.target.id==='chronicle-month'&&event.target.value){chronicleMonth=event.target.value;render();$('#chronicle-month')?.focus();}
  if(event.target.id==='reduce-study-motion'){
    motionOff=event.target.checked;
    try {localStorage.setItem(appearanceKey+'-motion',motionOff?'off':'auto');} catch {}
    startAppearance();
  }
});
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-act=ascent-inbox]'))return;
  $('.study-nav [data-kind=inbox]').click();
  $('[data-quick-todo] textarea')?.focus();
});

document.addEventListener('click',event=>{
  const id=event.target.closest('[data-mountain-exam]')?.dataset.mountainExam;
  if(!id)return;
  mountainExamId=id;
  render();
  document.querySelector('[data-mountain-exam="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
});
