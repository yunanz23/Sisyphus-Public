const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const chinaDate = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'}).format(new Date());
const shift = (date, days) => {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const monday = date => shift(date, -(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7);
const fmt = date => date.slice(5).replace('-', '月') + '日';
const subjects = ['语文','数学','英语','物理','化学','生物'];
const subjectOptions = rows => [...new Set([...subjects,...rows.map(row=>row.subject).filter(Boolean)])];
const pages = {today:['今日计划','▤'],week:['每周复盘','◷'],errors:['错题本','◇'],words:['英语词汇','Aa'],scores:['成绩追踪','↗'],assistant:['AI 学习助手','✦'],queue:['ChatGPT 任务','⇄'],models:['模型与费用','◎'],archive:['学习档案','▣'],books:['课外作业','▤'],inbox:['待办收件箱','✓'],papers:['高考真题','▧'],saturday:['周六清单','◷']};
pages.sync=['资料同步','⇄'];
pages.library=['学习资料','▧'];
pages.chemistry=['学科复习','◇'];
pages.ascent=['攀登','↗'];
pages.weeklyQuestions=['每周解惑','◇'];
pages.qa=['运行验收','✓'];
pages.examArchive=['考试档案馆','▤'];
pages.chronicle=['复读纪年','◷'];
const names = {tasks:'任务',errors:'错题',words:'词汇组',scores:'成绩',reviews:'复盘',notes:'词汇资料',advice:'学习建议'};
names.weeklyQuestions='解惑';
const intervals = [1,3,7,14,30];
const causes = ['概念不清','方法不熟','审题失误','计算失误','时间不足','其他'];
let records, editing, view = 'today', day = chinaDate(), week = monday(day), subject = '全部', wordMode = '到期', pending = false;
let errorTab='records';
const btn = (label, action, kind = '', id = '', style = '') => '<button type="button" class="' + style + '" data-act="' + action + '" data-kind="' + kind + '" data-id="' + esc(id) + '">' + label + '</button>';
const empty = message => '<p class="empty">' + message + '</p>';
const panel = (title, body, action = '') => '<section class="panel"><div class="toolbar"><h2>' + title + '</h2>' + action + '</div>' + body + '</section>';
const top = (title, desc, action = '') => '<header class="top"><div><h1>' + title + '</h1>'
  +(desc?'<p>'+desc+'</p>':'')+'</div>' + action + '</header>';
const badge = value => '<span class="pill">' + esc(value) + '</span>';
const newest = (arr, key = 'date') => [...arr].sort((a,b) => (b[key] || '').localeCompare(a[key] || ''));
const dueWords = (date = chinaDate()) => records.words.filter(x => x.due <= date);
const countDone = tasks => tasks.filter(x => x.done).length;
const pct = (done,total) => total ? Math.round(done / total * 100) : 0;
const rate = score => Math.round(score.score / score.max * 100);
const progress = value => '<div class="progress" role="progressbar" aria-label="任务完成率" aria-valuenow="' + value + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + value + '%"></span></div>';
const edit = (k,id) => btn('编辑','edit',k,id,'mini');
const lines = (label,value) => value ? '<p class="pre"><small>' + label + '</small>' + esc(value) + '</p>' : '';
const readWeek = start => {
  const end = shift(start,6);
  const within = date => date >= start && date <= end;
  return {
    end,
    tasks: records.tasks.filter(x => within(x.date)),
    errors: records.errors.filter(x => within(x.date)),
    wordLog: records.words.flatMap(x => x.history || []).filter(x => within(x.date)),
    scores: records.scores.filter(x => within(x.date))
  };
};
function latestScores(before = '9999-12-31') {
  const map = new Map();
  for (const item of newest(records.scores)) if (item.date <= before && !map.has(item.subject)) map.set(item.subject,item);
  return [...map.values()];
}
function guidance(start, end, errors, tasks) {
  const items = [];
  const groups = new Map();
  for (const row of errors) {
    const topic = row.topic.trim();
    const label = row.subject + ' · ' + topic;
    groups.set(label,(groups.get(label) || 0) + 1);
  }
  const recurring = [...groups].sort((a,b) => b[1]-a[1])[0];
  if (recurring) items.push(esc(recurring[0]) + '有 ' + recurring[1] + ' 条待订正错题。先遮住答案重做，再用一道同类题检验。');
  const scores = latestScores(end).sort((a,b) => a.score/a.max - b.score/b.max);
  if (scores.length) items.push('近期记录中，' + esc(scores[0].subject) + '得分率最低（' + rate(scores[0]) + '%）。结合试卷失分点选一个专题练习。');
  const missed = tasks.filter(x => !x.done && x.date <= chinaDate()).length;
  if (missed) items.push('共有 ' + missed + ' 项任务待完成。先选最重要的一项，给它安排一个具体时段。');
  const vocab = records.words.flatMap(x => x.history || []).filter(x => x.date >= start && x.date <= end);
  const forgotten = vocab.filter(x => x.result === '忘记').length;
  if (forgotten) items.push('这段时间有 ' + forgotten + ' 次词汇复习标记为忘记。先复习卡住的词组，再继续加新词。');
  return items.length ? '<ul class="insights">' + items.map(x => '<li>' + x + '</li>').join('') + '</ul>' : empty('录入任务、错题或成绩后，这里会显示下一步建议。');
}
function captureLink(){return '<a class="capture-link" href="/capture">＋ 随手记</a>';}
function todayPage() {
  const tasks = records.tasks.filter(x => x.date === day);
  const n = countDone(tasks);
  const current = chinaDate();
  const words = dueWords();
  const errors = records.errors.filter(x => !x.fixed);
  const title = day === current ? '今日计划' : '每日计划';
  const stats = [[n + ' / ' + tasks.length,'所选日已完成'],[words.length,'今日待复习词汇组'],[errors.length,'待订正错题']];
  const rows=tasks.map(taskRow).join('');
  const dateNav='<div class="actions"><input type="date" id="day" aria-label="选择计划日期" value="'+day+'">'
    +(day!==current?btn('回到今天','today','','','mini'):'')+'</div>';
  return top(title,day+' · 星期'+'日一二三四五六'[new Date(day+'T00:00:00Z').getUTCDay()],captureLink())
    +dailyQuote()+'<section class="home-climb" aria-labelledby="home-climb-title"><div class="toolbar"><h2 id="home-climb-title">攀登山</h2>'+btn('看目标','page','ascent','','mini')+'</div>'+mountainOverview()+'</section>'
    +'<div class="grid"><div>'+panel('学习任务',tasks.length?progress(pct(n,tasks.length))+rows:empty('这一天还没有任务。'),'<div class="actions">'+dateNav+btn('＋ 添加任务','add','tasks','','mini')+'</div>')
    +panel('快速记录','<div class="actions">'+btn('＋ 错题','add','errors')+btn('＋ 词汇组','add','words')
      +btn('＋ 成绩','add','scores')+btn('写信箱','ascent-inbox')+'</div>')+'</div><div>'
    +'<div class="stats">'+stats.map(([val,label])=>'<div class="stat"><strong>'+val+'</strong><small>'+label+'</small></div>').join('')+'</div>'
    +panel('下一步建议',guidance(monday(day),day,errors,tasks))+'</div></div>'+dailyExtras();
}
function weekPage() {
  const {end,tasks,errors,wordLog,scores} = readWeek(week);
  const done = countDone(tasks);
  const entry = records.reviews.find(x => x.id === week);
  const days = Array.from({length:7},(_,i) => {
    const list = tasks.filter(x => x.date === shift(week,i));
    return '<div><small>周' + '一二三四五六日'[i] + '</small><strong>' + countDone(list) + '/' + list.length + '</strong></div>';
  }).join('');
  return top('每周复盘','周一至周日 · ' + week + ' 至 ' + end,
    '<div class="actions">' + btn('上一周','prev') + btn('本周','current') + btn('下一周','next') + '</div>')
    + '<div class="stats"><div class="stat"><strong>' + (tasks.length ? pct(done,tasks.length) + '%' : '—') + '</strong><small>任务完成率 · ' + done + '/' + tasks.length + '</small></div><div class="stat"><strong>' + errors.length + '</strong><small>新增错题 · ' + errors.filter(x => x.fixed).length + ' 已订正</small></div><div class="stat"><strong>' + wordLog.length + '</strong><small>词汇复习次数 · ' + wordLog.filter(x=>x.result==='记住').length + ' 次记住</small></div></div>'
    + '<div class="grid"><div>' + panel('每日任务完成情况','<div class="week-bars">' + days + '</div>')
    + panel('本周复盘',entry ? lines('做得好的事',entry.good) + lines('遇到的卡点',entry.problem) + lines('下周的一项调整',entry.next) : empty('用三句话记下做得好的事、遇到的卡点和下周的一项调整。'),btn(entry ? '编辑复盘' : '填写复盘','edit','reviews',week,'primary'))
    + '</div><div>' + panel('下周先做',weeklyActions(errors,tasks,end))
    + panel('本周成绩',scores.length ? newest(scores).map(x=>'<div class="row"><div class="content">' + badge(x.subject) + esc(x.title) + '</div><strong>' + x.score + '/' + x.max + '</strong></div>').join('') : empty('本周还没有成绩记录。')) + '</div></div>';
}
function subjectPicker(rows) {
  return '<label class="sort">筛选科目<select id="subject">' + ['全部',...subjectOptions(rows)]
    .map(x=>option(x,x,subject)).join('') + '</select></label>';
}
function errorsPage() {
  const list=newest(records.errors).filter(x=>subject==='全部'||x.subject===subject);
  const fileCount=libraryStates.errors.data?.counts.total;
  const tabs='<div class="catalog-groups error-view-toggle" role="group" aria-label="错题本视图">'
    +[['records','错题记录'],['files','导入资料'+(Number.isInteger(fileCount)?' '+fileCount:'')]].map(([tab,label])=>
      '<button type="button" class="filter-chip" data-act="error-tab" data-kind="'+tab+'" aria-pressed="'+(errorTab===tab)+'">'+label+'</button>').join('')
    +'</div>';
  return top('错题本','记下错因，重做一次，再标记订正。',btn('＋ 记录错题','add','errors','','primary'))
    +tabs+(errorTab==='files'?libraryPanels('errors'):subjectPicker(records.errors)+errataRecords(list));
}
function wordRow(x) {
  const last = x.history?.at(-1);
  return '<div class="row"><div class="content"><strong>' + esc(x.title) + '</strong><small>' + esc(x.due) + ' 到期 · 已复习 ' + (x.history?.length || 0) + ' 次' + (last?' · 上次'+esc(last.result):'') + '</small>' + lines('词汇或资料范围',x.content) + '</div><div class="actions">' + (x.due<=chinaDate()?btn('记录结果','recall','words',x.id,'mini'): '') + edit('words',x.id) + '</div></div>';
}
function wordsPage() {
  const list = (wordMode==='到期'?dueWords():records.words).slice().sort((a,b)=>a.due.localeCompare(b.due));
  return top('英语词汇','按词汇组循环复习，先回忆，再核对。',btn('＋ 添加词汇组','add','words','','primary'))
    + '<section class="hero"><div class="orbit"></div><div class="hero-content"><h2>今天有 ' + dueWords().length + ' 组待复习</h2><p>记住后按 1、3、7、14、30 天拉长间隔。模糊或忘记的词组明天再见。</p></div></section>'
    + '<div class="grid"><div>' + panel('复习队列',list.length ? list.map(wordRow).join('') : empty(wordMode==='到期'?'今天的复习已清空。可以查看未来安排，或添加新词汇组。':'还没有词汇组。'),
    '<label><select id="word-mode" aria-label="词汇队列范围"><option>到期</option><option ' + (wordMode==='全部'?'selected':'') + '>全部</option></select></label>') + '</div><div>'
    + panel('词汇笔记资料',records.notes.length ? records.notes.map(x=>'<div class="row"><div class="content"><strong>' + esc(x.title) + '</strong>' + lines('笔记、页码或链接',x.content) + (/^https?:\/\//i.test(x.link||'') ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener noreferrer">打开资料</a>':'') + '</div>' + edit('notes',x.id) + '</div>').join('') : empty('可记录现有英语词汇笔记 PDF 的名称、页码或链接，随时补充。'),btn('＋ 添加资料','add','notes','','mini'))
    + '</div></div>';
}
function scoresPage() {
  const list = newest(records.scores).filter(x=>subject==='全部'||x.subject===subject);
  const examsByDate=new Map();
  for(const entry of list){
    const key=JSON.stringify([entry.date,entry.title]);
    if(!examsByDate.has(key))examsByDate.set(key,[]);
    examsByDate.get(key).push(entry);
  }
  const history=[...examsByDate.values()].map(group=>{
    const {date,title}=group[0];
    return '<details class="score-history"><summary><span><strong>'+esc(title)+'</strong><time datetime="'+esc(date)+'">'
      +esc(date)+'</time></span><small>'+group.length+' 科</small></summary>'+group.map(x=>
        '<div class="score-subject-line"><strong>'+esc(x.subject)+'</strong><span>'+display(x.score)+' / '+display(x.max)
        +'<small>得分率 '+rate(x)+'%</small></span>'+edit('scores',x.id)+'</div>').join('')+'</details>';
  }).join('');
  const recent = latestScores().filter(x=>subject==='全部'||x.subject===subject);
  const trends = recent.map(x=>{
    const prev = list.filter(y=>y.subject===x.subject && y.date<x.date)[0];
    const delta = prev ? rate(x)-rate(prev) : 0;
    return '<div class="row"><div class="content"><strong>' + esc(x.subject) + '</strong><small>' + esc(x.title) + ' · ' + esc(x.date) + (prev?' · 较上一次 ' + (delta>0?'+':'') + delta + ' 个百分点':'') + '</small>' + progress(rate(x)).replace('任务完成率','得分率') + '</div><strong>' + rate(x) + '%</strong></div>';
  }).join('');
  return top('成绩','',btn('＋ 录入单科','add','scores','','primary')) + examPanels() + subjectPicker(records.scores)
    + panel('各科最新得分率',trends || empty('录入成绩后显示各科得分率。'))
    + panel('各科成绩记录',history||empty('此范围内还没有成绩。'));
}
const studyAreas=[
  {label:'今日',tabs:[['today','计划'],['week','每周复盘'],['chronicle','纪年']],extra:{weeklyQuestions:'week'}},
  {label:'练习资料',tabs:[['chemistry','学科复习'],['errors','错题'],['papers','真题'],['library','资料']],extra:{words:'chemistry',books:'library'}},
  {label:'成绩',tabs:[['scores','趋势'],['examArchive','考试档案'],['ascent','目标']]},
  {label:'待办',tabs:[['inbox','待办']],extra:{saturday:'inbox'}},
];
const toolPages=[['assistant','AI 学习助手'],['queue','ChatGPT 任务'],['models','模型与费用'],['sync','资料同步'],['archive','档案与备份'],['saturday','周六配置清单'],['qa','运行验收']];
function pageButton(key,withIcon,label=pages[key][0],active=key===view){
  const [,icon]=pages[key];
  return '<button type="button" data-act="page" data-kind="'+key+'"'
    +(active?' aria-current="page"':'')+'>'
    +(withIcon?'<span class="navicon" aria-hidden="true">'+icon+'</span>':'')+label+'</button>';
}
function openStudyMenu(){
  const menu=$('#study-menu');
  $('#study-menu-links').innerHTML='<div class="study-menu-links">'+toolPages.map(([key,label])=>pageButton(key,false,label)).join('')+'</div>'
    +'<label class="inline-check study-motion"><input type="checkbox" id="reduce-study-motion"'+(motionOff?' checked':'')+'>减少动效</label>'
    +'<label class="inline-check study-motion"><input type="checkbox" id="back-haptics"'+(backHaptics?' checked':'')+'>App 返回震动</label>';
  menu.showModal();
  $('.nav-more').setAttribute('aria-expanded','true');
}
$('#study-menu').addEventListener('close',()=>$('.nav-more')?.setAttribute('aria-expanded','false'));
$('#study-menu').addEventListener('click',event=>{
  if(event.target.id!=='study-menu')return;
  const rect=event.target.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.target.close();
});
matchMedia('(max-width:830px)').addEventListener('change',event=>{
  if(!event.matches)$('#study-menu').close();
});
function render() {
  const area=studyAreas.find(candidate=>candidate.tabs.some(([key])=>key===view)||Object.hasOwn(candidate.extra||{},view));
  const rootNav=studyAreas.map(item=>pageButton(item.tabs[0][0],true,item.label,item===area)).join('');
  $('.study-nav').innerHTML=rootNav;
  $('.mobile-dock').innerHTML=rootNav;
  const currentTab=area?.extra?.[view]||view;
  const tabs=area?.tabs.length>1?area.tabs.map(([key,label])=>pageButton(key,false,label,key===currentTab)).join(''):'';
  const contextualLinks={
    week:[['weeklyQuestions','每周解惑']],
    chemistry:[['words','英语词汇']],words:[['chemistry','学科复习']],
    library:[['books','教辅书架']],books:[['library','导入资料']]
  }[view]||[];
  $('#section-nav').innerHTML=tabs;
  $('#section-nav').hidden=!tabs;
  $('#section-links').innerHTML=contextualLinks.map(([key,label])=>pageButton(key,false,label)).join('');
  $('#section-links').hidden=!contextualLinks.length;
  document.body.dataset.view=view;
  const screen=$('#screen');
  screen.innerHTML=records?({ascent:ascentPage,today:todayPage,week:weekPage,errors:errorsPage,words:wordsPage,scores:scoresPage,assistant:assistantPage,queue:queuePage,models:modelsPage,archive:archivePage,books:booksPage,inbox:inboxPage,papers:papersPage,saturday:saturdayPage,sync:syncPage,chemistry:chemistryPage,library:libraryPage,examArchive:examArchivePage,chronicle:chroniclePage,weeklyQuestions:weeklyFolders,qa:qaPage})[view]():top(pages[view][0],'正在读取学习记录');
  mountStudyShelf();
  if(records&&(view==='ascent'||view==='today'))drawStudyMountain();
}
const field = (name,label,type='text',extra={}) => ({name,label,type,...extra});
const dateField = field('date','日期','date');
const subjectField = field('subject','科目','select',{options:[...subjects,'综合','其他']});
const schema = {
  tasks:[dateField,subjectField,field('title','任务内容','text',{placeholder:'例如：重做导数错题 3 道'}),field('minutes','预计分钟数（选填）','number',{optional:true,min:1}),field('done','已完成','checkbox'),field('outcome','完成情况（选填）','textarea',{optional:true,placeholder:'例如：独立做对 2 道，剩下一道明天重做'})],
  errors:[dateField,subjectField,field('topic','知识点'),field('source','题目或出处','textarea',{optional:true}),field('wrongAnswer','我的原答案','textarea',{optional:true}),field('cause','错因分类','select',{options:causes}),field('reason','错在哪里','textarea',{optional:true}),field('solution','正确答案、思路与解析','textarea',{optional:true}),field('fixed','已订正','checkbox')],
  words:[field('title','词汇组名称','text',{placeholder:'例如：词汇笔记 31，第 1–2 页'}),field('content','词汇或资料范围','textarea',{optional:true}),field('due','下次复习日期','date')],
  scores:[dateField,subjectField,field('title','考试名称','text',{placeholder:'例如：11 月月考'}),field('score','实得分','number',{min:0,step:'0.01'}),field('max','满分','number',{min:0.01,step:'0.01'})],
  reviews:[field('good','做得好的事','textarea',{optional:true}),field('problem','遇到的卡点','textarea',{optional:true}),field('next','下周的一项调整','textarea',{optional:true,placeholder:'例如：周二和周四各做一道函数错题'})],
  notes:[field('title','资料名称','text',{placeholder:'例如：英语词汇笔记 37.pdf'}),field('content','笔记或页码','textarea',{optional:true}),field('link','资料链接（选填）','url',{optional:true})],
  weeklyQuestions:[dateField,subjectField,field('title','题目标题'),field('question','题目','textarea'),field('answer','答复','textarea',{optional:true}),field('source','来源','text',{optional:true})],
  recall:[field('result','回忆结果','select',{options:['记住','模糊','忘记']}),field('note','卡住的词（选填）','textarea',{optional:true})]
};
function fieldHTML(f, value) {
  const base = 'name="' + f.name + '"' + (f.optional || f.type === 'checkbox'?'':' required') + (f.placeholder?' placeholder="' + esc(f.placeholder) + '"':'');
  if (f.type === 'select') {
    const choices=f===subjectField&&value&&!f.options.includes(value)?[...f.options,value]:f.options;
    return '<label>' + f.label + '<select ' + base + '>' + choices.map(x=>option(x,x,value)).join('') + '</select></label>';
  }
  if (f.type === 'textarea') return '<label>' + f.label + '<textarea maxlength="4000" ' + base + '>' + esc(value) + '</textarea></label>';
  if (f.type === 'checkbox') return '<label class="actions"><input type="checkbox" ' + base + (value?' checked':'') + '>' + f.label + '</label>';
  return '<label>' + f.label + '<input type="' + f.type + '" ' + base + ' value="' + esc(value) + '"' + (f.min!==undefined?' min="' + f.min + '"':'') + (f.step?' step="' + f.step + '"':'') + ' maxlength="500"></label>';
}
function openEditor(kind,id,recall=false,parent='') {
  const old = records[kind].find(x=>x.id===id);
  editing = {kind,id:id||crypto.randomUUID(),old,recall,parent};
  const defaults = {date:kind==='tasks'?day:kind==='weeklyQuestions'&&weeklyDetail?selectedWeek:chinaDate(),due:chinaDate(),max:150};
  const data = recall ? {} : old || defaults;
  $('#form-title').textContent = recall?'记录词汇复习结果':(old?'编辑':'填写') + names[kind];
  $('#fields').innerHTML = schema[recall?'recall':kind].map(f=>fieldHTML(f,data[f.name])).join('')
    + (recall && old?.content ? '<details><summary>核对词汇或资料范围</summary>' + lines('',old.content) + '</details>' : '')
    + (!recall && old ? btn('删除这条记录','delete','','','mini') : '');
  if(kind==='errors'&&records.exams.length){
    $('#fields').insertAdjacentHTML('beforeend','<label>所属考试（选填）<select name="examId">'+option('','不关联',old?.examId)+newest(records.exams).map(exam=>option(exam.id,exam.date+' · '+exam.title,old?.examId)).join('')+'</select></label>');
  }
  if(kind==='practice') {
    $('#fields').insertAdjacentHTML('beforeend','<label>关联错题（选填）<select name="errorId">'+option('','不关联',old?.errorId)+(records.errors||[]).map(x=>option(x.id,x.subject+' · '+x.topic,old?.errorId)).join('')+'</select></label>');
  }
  $('#form-error').textContent = '';
  $('#editor').showModal();
}
async function api(body) {
  const result = await fetch('/api/records',body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const value = await result.json();
  if (!result.ok) throw Object.assign(new Error(value.error || '请求失败，请重试'),{status:result.status});
  return value;
}
async function save(kind,id,value,previous) {
  if (pending) return false;
  pending = true;
  const inDialog = $('#editor').open;
  const submit = $('#form button[type=submit]');
  submit.disabled = true;
  $('#status').textContent = '正在保存…';
  try {
    const existing=previous??(inDialog?editing.old:records[kind].find(x=>x.id===id));
    const expectedRevision=existing?(existing._revision??''):null;
    const {revision}=await api({kind,id,value,expectedRevision,confirmDelete:value===null});
    const updated=value===null?null:{...value,id,_revision:revision};
    const index = records[kind].findIndex(x=>x.id===id);
    if (index >= 0) {
      if (value === null) records[kind].splice(index,1);
      else records[kind][index] = updated;
    } else if (value !== null) records[kind].push(updated);
    if (inDialog && $('#editor').open) $('#editor').close();
    $('#status').textContent = '已保存';
    rememberDesk();
    return true;
  } catch (error) {
    $('#status').textContent = error.status===409?'记录已在另一端更新，请刷新后重试。':'保存失败，请重试';
    if(error.status===409) {
      try {records=await api();}
      catch { /* The editor retains the unsaved input. */ }
    }
    if (inDialog) $('#form-error').textContent = error.message;
    return false;
  } finally {
    pending = false;
    submit.disabled = false;
    render();
  }
}
$('#form').addEventListener('submit', async event => {
  event.preventDefault();
  if (pending) return;
  const {kind,id,old,recall,parent} = editing;
  const form = new FormData(event.currentTarget);
  const value = {};
  for (const f of schema[recall?'recall':kind]) {
    const raw = form.get(f.name);
    value[f.name] = f.type==='checkbox' ? form.has(f.name) : f.type==='number' && raw!=='' ? Number(raw) : String(raw||'').trim();
    if (!f.optional && f.type!=='checkbox' && value[f.name]==='') {
      $('#form-error').textContent = '请填写' + f.label;
      return;
    }
  }
  if(kind==='errors'&&form.has('examId'))value.examId=String(form.get('examId')||'');
  if(kind==='practice')value.errorId=String(form.get('errorId')||'');
  try {prepareExtra(kind,value,old,parent);}
  catch(error){$('#form-error').textContent=error.message;return;}
  if (kind==='scores' && value.score>value.max) {
    $('#form-error').textContent = '实得分应小于或等于满分。';
    return;
  }
  if (kind==='notes' && value.link && !/^https?:\/\//i.test(value.link)) {
    $('#form-error').textContent = '请输入以 https:// 或 http:// 开头的资料链接。';
    return;
  }
  if (recall) {
    const date = chinaDate();
    const remembered = value.result==='记住';
    const stage = remembered ? Math.min(old.stage || 0, intervals.length-1) : 0;
    const history = [...(old.history||[]), {...value,date}];
    await save(kind,id,{...old,history,stage:remembered?Math.min(stage+1,intervals.length-1):0,due:shift(date, remembered?intervals[stage]:1)});
  } else {
    if(kind==='inbox'&&old?.done!==value.done)value.completedAt=value.done?new Date().toISOString():'';
    if(kind==='errors'&&old?.fixed!==value.fixed)value.correctedReviewDue=value.fixed?shift(chinaDate(),1):'';
    const ok = await save(kind,id,{...old,...value});
    if (ok && kind==='tasks' && day!==value.date) { day=value.date; render(); }
  }
});
const backViews=[];
let backHaptics=true;
try{backHaptics=localStorage.getItem('sisyphus-back-feedback')!=='off';}catch{}
document.addEventListener('change',event=>{
  if(event.target.id!=='back-haptics')return;
  backHaptics=event.target.checked;
  try{localStorage.setItem('sisyphus-back-feedback',backHaptics?'on':'off');}catch{}
});
window.sisyphusNavigateBack=()=>{
  const dialog=document.querySelector('dialog[open]');
  if(dialog){dialog.close();return true;}
  const previous=backViews.pop();
  if(!previous)return false;
  $('[data-act="page"][data-kind="'+previous+'"]')?.blur();
  const navigation=document.createElement('button');
  navigation.dataset.act='page';
  navigation.dataset.kind=previous;
  navigation.dataset.back='true';
  document.body.append(navigation);
  navigation.click();
  navigation.remove();
  return true;
};
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  const {act,kind,id} = button.dataset;
  if (act==='retry') { load(); return; }
  if (act==='nav-more') {openStudyMenu();return;}
  if (act==='nav-close') {$('#study-menu').close();return;}
  if (act==='page') {
    const fromMenu=$('#study-menu').open;
    if(fromMenu)$('#study-menu').close();
    if (kind==='week' && view==='today') week=monday(chinaDate());
    if(kind!==view&&!button.dataset.back){
      backViews.push(view);
      if(backViews.length>24)backViews.shift();
    }
    view=kind; subject='全部'; render(); window.scrollTo(0,0);
    if(kind==='inbox'){void refreshInboxQuietly();if(emailLogin)void refreshPersonalJobs();}
    if(fromMenu){
      const heading=$('#screen h1');
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
    }
    if (kind==='models'||kind==='assistant') refreshModels();
    if (kind==='chemistry'&&chemistryView.screen==='tutor') refreshModels();
    if (Object.hasOwn(libraryStates,kind)) void loadLibrary(kind);
    if (['ascent','archive','scores','examArchive'].includes(kind)) refreshProfile();
    if (kind==='queue'||kind==='assistant') refreshQueue();
    return;
  }
  if (!records || pending) return;
  if (act==='error-tab') {
    errorTab=kind;render();
    if(kind==='files'&&!libraryStates.errors.data&&!libraryStates.errors.busy)await loadLibrary('errors');
    if(view==='errors')$(`.error-view-toggle [aria-pressed=true]`)?.focus({preventScroll:true});
    return;
  }
  if (act==='library-refresh') {await loadLibrary(kind);return;}
  if (act==='library-page') {await loadLibrary(kind,Number(id));if(view===kind)window.scrollTo(0,0);return;}
  if (act==='library-preview') {
    const libraryState=libraryStates[kind];
    libraryState.preview=libraryState.preview===id?'':id;render();return;
  }
  if (act==='close') { $('#editor').close(); return; }
  if (act==='add'||act==='edit'||act==='recall') { openEditor(kind,id,act==='recall'); return; }
  if (act==='delete') {
    if (confirm('删除这条' + names[editing.kind] + '记录？')) await save(editing.kind,editing.id,null);
    return;
  }
  if (act==='fixed') {
    const item=records.errors.find(x=>x.id===id);
    await save(kind,id,{...item,fixed:!item.fixed,correctedReviewDue:item.fixed?'':shift(chinaDate(),1)}); return;
  }
  if (act==='today') day=chinaDate();
  if (act==='current') week=monday(chinaDate());
  if (act==='prev'||act==='next') week=shift(week,act==='prev'?-7:7);
  render();
});
document.addEventListener('change', async event => {
  const {id,value,dataset,checked} = event.target;
  if (id==='day' && value) day=value;
  if (id==='subject') subject=value;
  if (id==='word-mode') wordMode=value;
  if (dataset.task && !pending) {
    const task=records.tasks.find(x=>x.id===dataset.task);
    await save('tasks',task.id,{...task,done:checked});
    return;
  }
  if (id==='day'||id==='subject'||id==='word-mode'||dataset.task) render();
});
async function load() {
  $('#status').textContent = '';
  render();
  try { records=await api(); rememberDesk(); render(); }
  catch (error) {
    if(emailLogin&&error.status===401){lockStudyDesk();return;}
    if(emailLogin&&records){$('#status').textContent='本机缓存 · 同步失败，可联网重试';return;}
    $('#screen').innerHTML = top(pages[view][0],esc(error.message),btn('重试','retry'));
  }
}

function startStudyDesk() {
  const snapshot = $('#initial-records');
  if (snapshot) {
    try { records = JSON.parse(snapshot.textContent); }
    catch { records = null; }
    snapshot.remove();
  }
  startAppearance();
  if(emailLogin){startPrivateDesk();return;}
  if (records) render();
  else load();
  void refreshProfile();
}
