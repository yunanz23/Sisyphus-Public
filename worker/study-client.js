const numberField=(name,label,min=0,optional=false,step='1')=>field(name,label,'number',{min,optional,step});
const pick=(name,label,options)=>field(name,label,'select',{options});
const detailsField=(name,label)=>field(name,label,'textarea',{optional:true});
const categories=['学习疑问','学习任务','待办事务','兴趣探索','生活事务','网站维护及技术问题','其他事项'];
const reminderHint='紧急事项提前一天在待办页显示。';
const sb=()=>{const d=chinaDate();return shift(d,(6-new Date(d+'T00:00:00Z').getUTCDay()+7)%7);};
Object.assign(names,{exams:'考试总分与分数线',books:'教辅',sessions:'每日进度',inbox:'待办',papers:'试卷资料',practice:'专项训练'});
schema.scores.push(numberField('rawScore','原始成绩（选填）',0,true,'0.01'),
  numberField('scaledScore','赋分成绩（选填）',0,true,'0.01'),
  numberField('classRank','班级排名（选填）',1,true),numberField('rank','年级或已录排名（选填）',1,true),
  detailsField('loss','失分原因'));
Object.assign(schema,{
 exams:[dateField,field('title','考试名称（与各科成绩同名）'),numberField('score','我的总分',0,false,'0.01'),numberField('undergrad','本科线',0,true,'0.01'),numberField('special','特控线',0,true,'0.01'),numberField('reference','211 参考线（自行录入）',0,true,'0.01'),numberField('rank','总排名',1,true),detailsField('loss','失分原因'),detailsField('notes','分析与调整')],
 books:[field('title','教辅名称'),field('edition','版本（选填）','text',{optional:true}),subjectField,pick('unit','完成度单位',['页','题','章','套']),numberField('total','总量（选填）',1,true)],
 inbox:[field('title','问题或待办事项','textarea'),pick('category','分类',['自动分类','待办','解惑','了解','月计划','年计划',...categories]),pick('priority','优先级',['普通','紧急']),field('subject','学科（选填）','text',{optional:true}),field('deadline','截止日期（紧急必填）','date',{optional:true}),field('planned','处理日期（留空自动安排）','date',{optional:true}),field('done','已完成','checkbox')],
 papers:[field('title','试卷名称或题号'),numberField('year','年份',1950),subjectField,field('type','试卷类型'),field('topic','知识点'),field('format','题型'),pick('difficulty','难度',['未标注','基础','中等','较难']),field('source','出处或原卷链接')],
 sessions:[dateField,numberField('amount','本次新增完成量'),numberField('attempted','作答题数',0,true),numberField('correct','答对题数',0,true),numberField('corrections','已订正题数',0,true),field('reviewDue','复看日期（选填）','date',{optional:true}),pick('mastery','掌握程度',['未掌握','巩固中','已掌握']),detailsField('note','页码、章节或备注')],
 practice:[dateField,pick('mastery','掌握程度',['未掌握','巩固中','已掌握']),detailsField('note','训练结果')]
});
const classifyTodo=text=>{
  if(/缴费|快递|买药|预约|就医|卫生|家务|交费|打电话/.test(text))return '生活事务';
  if(/怎么|为什么|如何|不懂|看不懂|疑问|不会|有疑惑|[?？]/.test(text)&&/数学|物理|化学|语文|英语|生物|地理|历史|政治|题|公式|语法|单词|考试|解|导数/.test(text))return '学习疑问';
  if(/做题|刷题|背单词|复习|预习|作业|订正|写作文|练习|学习|试卷/.test(text))return '学习任务';
  if(/好奇|想了解|感兴趣|游戏|电影|旅行|探索/.test(text))return '兴趣探索';
  return '其他事项';
};
function prepareExtra(kind,value,old,parent) {
  if(kind==='inbox') {
    if(value.category==='自动分类')value.category=classifyTodo(value.title);
    if(value.priority==='紧急'&&!value.deadline)throw new Error('紧急事项请填写截止日期');
    value.planned=value.planned|| (value.priority==='紧急'?value.deadline:sb());
    if(value.deadline&&value.planned>value.deadline)value.planned=value.deadline;
  }
  if(kind==='books'&&old) {
    for(const key of ['files','format','sourceNote','completedOn','coverCrop','coverSource'])if(old[key]!==undefined)value[key]=old[key];
  }
  if(kind==='weeklyQuestions'&&old) {
    for(const key of ['files','order','sourceEdition'])if(old[key]!==undefined)value[key]=old[key];
  }
  if(kind==='sessions')value.book=old?.book||parent;
  if(kind==='practice')value.paper=old?.paper||parent;
}
const isNumber=v=>typeof v==='number'&&Number.isFinite(v);
const signed=v=>(v>0?'+':'')+Math.round(v*100)/100;
const display=v=>isNumber(v)?esc(v):'—';
const goalValue=()=>Number(goal)||0;
let selectedExam='',bookFocus='',paperFocus='',paperFilters={},paperFiles=[];
const examChart={from:'',to:'',visible:new Set(['score','target']),controlsOpen:false};
const cutoffLabels={undergrad:'本科线',special:'特控线',reference:'211 参考线',reference985:'985 参考线'};
const cutoffTypes={official:'正式划线',school:'学校内部划线',forecast:'第三方预测线',calculated:'据公开数据计算'};
const series=[['score','我的总分','#2759cf'],['target','目标线','#63718a'],
  ...Object.entries(cutoffLabels).map(([key,label],i)=>[key,label,['#197962','#89519b','#a15a16','#9d3f57'][i]])];
function cutoff(row,key,forecast=false) {
  const saved=row.cutoffEvidence?.selected?.total?.[key];
  if(forecast)return saved?.type==='forecast'&&isNumber(saved.value)?saved.value:undefined;
  if(isNumber(row[key]))return row[key];
  return saved?.type!=='forecast'&&isNumber(saved?.value)?saved.value:undefined;
}
function sourceLink(url,label) {
  try {
    const parsed=new URL(url);
    if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password)
      return '<a href="'+esc(parsed.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  } catch {}
  return esc(label);
}
function examEvidence(exam) {
  const evidence=exam.cutoffEvidence;
  if(!evidence)return '';
  const labels=Object.entries(cutoffLabels);
  const selected=evidence.selected||{};
  const forecast=labels.map(([key,label])=>[label,cutoff(exam,key,true)]).filter(([,v])=>isNumber(v));
  const sources=(evidence.sources||[]).map(source=>'<li>'+sourceLink(source.url,source.publisher)
    +' · '+esc(cutoffTypes[source.type]||'资料来源')+' · '+esc(source.published)
    +' · 核查 '+esc(source.checked)+' · 可信度 '+esc(source.confidence)
    +(source.userConfirmed?' · 用户已确认':'')+'<br>'+esc(source.scope)
    +(source.original?' · '+sourceLink(source.original,'原始材料'):'')
    +(source.document?' · '+sourceLink(source.document,'原始文件'+(source.documentPage?'第 '+source.documentPage+' 页':'')):'')
    +(source.participants?' · '+(source.participantsApproximate?'约 ':'')+esc(source.participants)+' 人':'')
    +(source.bands||[]).map(band=>' · '+esc(band.score)+' 分段 '+esc(band.from)+'–'+esc(band.to)+' 名（'+esc(band.count)+' 人）').join('')
    +'<br>'+labels.filter(([key])=>isNumber(source.values?.total?.[key]))
      .map(([key,label])=>esc(label)+' '+esc(source.values.total[key])).join(' · ')+'</li>').join('');
  const subjects=Object.keys(selected).filter(key=>key!=='total');
  const subjectLines=subjects.length?'<div class="table-wrap"><table><thead><tr><th>科目</th>'
    +labels.map(([,label])=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>'
    +subjects.map(subject=>'<tr><td>'+esc(subject)+'</td>'+labels.map(([key])=>{
      const item=selected[subject][key];
      return '<td>'+display(item?.value)+(item?' <small>'+esc(cutoffTypes[item.type]||'')+'</small>':'')+'</td>';
    }).join('')+'</tr>').join('')+'</tbody></table></div>':'';
  return (forecast.length?'<p><strong>第三方预测线</strong> · '+forecast.map(([label,value])=>
    esc(label)+' '+esc(value)+(exam.comparisonBasis==='unverified'?'':'（分差 '+signed(exam.score-value)+' 分）')).join(' · ')+'</p>':'')
    +(exam.comparisonBasis==='unverified'?'<p class="small-print">成绩单总分为混合口径。待确认参统和赋分口径后计算划线分差。</p>':'')
    +'<details><summary>分数线来源与待补充</summary>'
    +(sources?'<ul>'+sources+'</ul>':empty('待补充同场划线与来源。'))
    +subjectLines +(evidence.issues||[]).map(issue=>'<p class="small-print">'+esc(issue)+'</p>').join('')
    +'</details>';
}
function scoreChart(exams) {
  if(!exams.length)return empty('录入考试总分后即可查看趋势。');
  const allowed=series;
  const forecastSeries=series.filter(([key])=>key in cutoffLabels&&exams.some(row=>isNumber(cutoff(row,key,true))))
    .map(([key,label,color])=>[key+'Forecast',label+'（预测）',color,key]);
  const chartSeries=[...allowed,...forecastSeries];
  const chip=([key,label,color,forecast])=>'<button class="filter-chip" type="button" data-exam-series="'+key+'" aria-pressed="'
    +examChart.visible.has(key)+'"><i class="series-dot'+(forecast?' forecast':'')+'" style="--series:'+color+'"></i>'
    +label+(key==='target'?' '+goalValue():'')+'</button>';
  const filters='<details class="score-chart-controls"'+(examChart.controlsOpen?' open':'')+'><summary>日期与参考线</summary>'
    +'<div class="score-date-grid"><label>起始日期<input type="date" data-exam-date="from" value="'+esc(examChart.from)+'"></label>'
    +'<label>结束日期<input type="date" data-exam-date="to" value="'+esc(examChart.to)+'"></label></div>'
    +'<div class="catalog-groups" role="group" aria-label="参考线">'+chartSeries.filter(([key])=>key!=='score'&&key!=='target').map(chip).join('')
    +'</div></details>';
  const data=exams.filter(x=>(!examChart.from||x.date>=examChart.from)&&(!examChart.to||x.date<=examChart.to))
    .map(row=>({...row, ...Object.fromEntries(Object.keys(cutoffLabels).map(key=>[key,cutoff(row,key)])),
      ...Object.fromEntries(forecastSeries.map(([key,,,source])=>[key,cutoff(row,source,true)])),target:goalValue()}));
  if(!data.length)return filters+empty('所选日期内没有考试记录。');
  const shown=chartSeries.filter(([key])=>examChart.visible.has(key));
  const values=data.flatMap(row=>shown.map(([key])=>row[key]).filter(isNumber));
  const [minimum,maximum]=values.reduce(([min,max],value)=>[Math.min(value,min),Math.max(value,max)],[Infinity,-Infinity]);
  const start=mark=>values.length?Math.max(0,Math.floor((minimum-6)/mark)*mark):0;
  const step=[25,50,100,150,200,250,500].find(mark=>start(mark)+4*mark>=maximum+6)
    ||Math.ceil((maximum-minimum+40)/300)*100;
  const low=start(step);
  const marks=Array.from({length:5},(_,i)=>low+i*step);
  const x=i=>data.length===1?50:4+92*i/(data.length-1);
  const y=value=>94-88*(value-low)/(4*step);
  const index=data.findIndex(row=>row.id===selectedExam);
  const active=index<0?data.length-1:index;
  const row=data[active];
  const grid=marks.map(mark=>'<path d="M0 '+y(mark)+' H100" vector-effect="non-scaling-stroke" stroke="var(--line)"/>').join('');
  const focus='<path d="M'+x(active)+' 6 V94" vector-effect="non-scaling-stroke" stroke="#bcc9de" stroke-dasharray="3 4"/>';
  const coord=(horizontal,vertical)=>'style="--x:'+horizontal+'%;--y:'+vertical+'%"';
  let dots='';
  const traces=[...shown].reverse().map(([key,label,color,forecast])=>{
    const path=data.map((item,i)=>{
      if(!isNumber(item[key]))return '';
      if(key!=='target'||data.length===1)dots+='<span class="score-dot'+(forecast?' forecast':'')
        +(i===active?' active':'')+'" style="--x:'+x(i)+'%;--y:'+y(item[key])+'%;--series:'+color+'"></span>';
      return (isNumber(data[i-1]?.[key])?'L':'M')+x(i)+' '+y(item[key]);
    }).join(' ');
    return '<g data-score-trace="'+key+'"><title>'+esc(label)+'</title><path d="'+path+'" fill="none" stroke="'+color
      +'" stroke-width="'+(key==='score'?2.8:1.55)+'" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"'
      +(key==='target'||forecast?' stroke-dasharray="5 5"':'')+'/></g>';
  }).join('');
  const labelIndices=[...new Set(Array.from({length:Math.min(data.length,5)},(_,i)=>data.length===1?0:Math.round(i*(data.length-1)/(Math.min(data.length,5)-1))))];
  const summary='<div class="score-readout"><div><strong>'+esc(row.score)+' <small>分</small></strong><p>'
    +esc(row.title)+' · <time datetime="'+esc(row.date)+'">'+esc(row.date)+'</time></p></div>'
    +'<div class="score-stepper"><button type="button" aria-label="上一次考试" data-chart-exam="'+esc(data[active-1]?.id)+'"'+(active===0?' disabled':'')+'>‹</button>'
    +'<button type="button" aria-label="下一次考试" data-chart-exam="'+esc(data[active+1]?.id)+'"'+(active===data.length-1?' disabled':'')+'>›</button></div></div>';
  const ticks=labelIndices.map((i,position)=>'<span class="'+(labelIndices.length===5&&position%2?'score-tick-extra':'')
    +'" '+coord(x(i),0)+'>'+esc(data[i].date.slice(5))+'</span>').join('');
  const readout=shown.filter(([key])=>key!=='score'&&key!=='target').map(([key,label])=>
    '<span>'+esc(label)+' <b>'+display(row[key])+'</b></span>').join('');
  return summary+'<div class="score-figure"><div class="score-axis" aria-hidden="true">'
    +marks.map(mark=>'<span '+coord(0,y(mark))+'>'+mark+'</span>').join('')+'</div>'
    +'<div class="score-plot" data-chart-plot="'+esc(JSON.stringify(data.map(item=>item.id)))+'">'
    +'<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="历次考试总分与参考分数线折线图">'
    +'<title>历次考试总分</title>'+grid+focus+traces+'</svg><div class="score-dots" aria-hidden="true">'+dots+'</div>'
    +'<div class="score-dates" aria-hidden="true">'+ticks+'</div></div></div>'
    +(readout?'<div class="score-values">'+readout+'</div>':'')
    +'<div class="catalog-groups" role="group" aria-label="主要曲线">'+chartSeries.slice(0,2).map(chip).join('')+'</div>'+filters;
}
function syncPage() {
  const runs=[...(records.syncRuns||[])].sort((a,b)=>b.title.localeCompare(a.title));
  const labels={files:'索引文件',new:'新增',changed:'修改',moved:'移动',duplicates:'同哈希副本',unreadable:'读取失败',
    review:'待复查考试',examsStaged:'成绩草稿',searches:'联网查询',searchFailures:'查询失败'};
  const current=runs[0];
  const items=records.inbox.filter(item=>item.id.startsWith('cutoffs-')&&!item.done);
  return top('资料同步','查看电脑端扫描结果和待核对场次')
    +panel('最近一次同步',current?'<p>'+esc(current.title)+' · '+badge(current.status)+'</p>'
      +'<div class="actions">'+Object.entries(labels).map(([key,label])=>badge(label+' '+current.counts[key])).join('')+'</div>'
      :empty('暂无电脑端报告。Windows 同步工具会生成可导入的同步报告。'))
    +panel('周六复查',items.length?items.map(item=>'<p>'+esc(item.planned)+' · '+esc(item.title)+'</p>').join('')
      :empty('暂无待复查场次。'))
    +(runs.length>1?panel('历史记录',runs.slice(1).map(run=>'<p>'+esc(run.title)+' · '+esc(run.status)
      +' · 新增 '+run.counts.new+' · 修改 '+run.counts.changed+' · 读取失败 '+run.counts.unreadable+'</p>').join('')):'');
}
document.addEventListener('change',event=>{
  const {examDate}=event.target.dataset;
  if(!examDate)return;
  examChart[examDate]=event.target.value;
  examChart.controlsOpen=event.target.closest('details').open;
  render();
  document.querySelector('[data-exam-date="'+examDate+'"]')?.focus({preventScroll:true});
});
document.addEventListener('toggle',event=>{
  if(event.target.isConnected&&event.target.matches('.score-chart-controls'))examChart.controlsOpen=event.target.open;
},true);
let examArchiveMode='folders';
function examArchivePage(){
  return top('考试档案馆','按场次查看总分、单科和划线来源。',btn('＋ 录入总分','add','exams','','primary'))+examPanels(true);
}
function examPanels(archive=false) {
  const exams=[...records.exams].sort((a,b)=>a.date.localeCompare(b.date));
  const selected=exams.find(x=>x.id===selectedExam)||exams.at(-1);
  let rows='',analysis='';
  if(selected) {
    const index=exams.indexOf(selected);
    const prev=exams[index-1];
    const current=records.scores.filter(x=>x.date===selected.date&&x.title===selected.title);
    const linked=records.errors.filter(row=>row.examId===selected.id&&row.source&&row.wrongAnswer);
    const gaps=[...Object.entries(cutoffLabels),['target','目标线']].map(([key,label])=>
      [label,key==='target'?goalValue():selected.comparisonBasis==='unverified'?undefined:cutoff(selected,key)]).filter(([,v])=>isNumber(v));
    const total=selected.score;
    const rank=isNumber(selected.rank)?' · 排名 '+selected.rank+(isNumber(prev?.rank)?'（较上次 '+signed(prev.rank-selected.rank)+' 位，正数为上升）':''):'';
    const comparable=prev&&[selected,prev].every(exam=>exam.comparisonBasis!=='unverified');
    analysis='<p><strong>'+esc(selected.title)+' · '+total+' 分</strong>'+esc((comparable?'（较上次 '+signed(total-prev.score)+' 分）':'')+rank)+'</p>'
      +(isNumber(selected.rawTotal)?'<p>原始总分 '+display(selected.rawTotal)+' 分</p>':'')
      +'<div class="actions section-space">'+gaps.map(([label,v])=>badge(label+' '+signed(total-v)+' 分')).join('')+'</div>'
      +examEvidence(selected)
      +lines('总分失分原因',selected.loss)+lines('分析与调整',selected.notes)
      +(linked.length?weeklyActions(linked,[],chinaDate()):empty('判断优先补什么，需要这场考试的题目和原作答。可以先关联一道已知失分题。'))
      +(current.length?'<div class="exam-subject-details">'+current.map(c=>{
        const old=newest(records.scores.filter(x=>x.subject===c.subject&&x.date<c.date))[0];
        const stats=[['原始分',display(c.rawScore)],['赋分',display(c.scaledScore)],['班排名',display(c.classRank)],['年级或已录排名',display(c.rank)],
          ['较上次',old?(old.max===c.max?signed(c.score-old.score)+' 分':signed(rate(c)-rate(old))+' 个百分点'):'—'],
          ['排名变化',isNumber(c.rank)&&isNumber(old?.rank)?signed(old.rank-c.rank)+' 位':'—']];
        const metrics=stats.filter(([,value])=>value!=='—').map(([label,value])=>'<span>'+label+' <b>'+value+'</b></span>').join('');
        return '<div class="exam-subject"><div><strong>'+esc(c.subject)+'</strong><b>'+display(c.score)+' / '+display(c.max)
          +'</b></div>'+(metrics?'<div class="score-values">'+metrics+'</div>':'')+lines('失分原因',c.loss)+'</div>';
      }).join('')+'</div>':'');
    rows=[...exams].reverse().map(e=>{
      const meta=[...Object.entries(cutoffLabels).map(([key,label])=>[label,cutoff(e,key)]),['排名',e.rank]]
        .filter(([,value])=>isNumber(value));
      return '<div class="exam-list-row"><button type="button" data-study-exam="'+esc(e.id)+'" aria-pressed="'+(e===selected)
        +'"><span><strong>'+esc(e.title)+'</strong><time datetime="'+esc(e.date)+'">'+esc(e.date)+'</time></span><b>'+display(e.score)
        +' <small>分</small></b></button>'+edit('exams',e.id)
        +(meta.length?'<div class="score-values">'+meta.map(([label,value])=>'<span>'+esc(label)+' <b>'+display(value)+'</b></span>').join('')+'</div>':'')+'</div>';
    }).join('');
  }
  const analysisPanel=selected?'<div id="exam-analysis" tabindex="-1">'+panel('单次考试分析',analysis)+'</div>':'';
  if(archive){
    const folders=[...exams].reverse().map(e=>'<button class="exam-folder" type="button" data-study-exam="'+esc(e.id)
      +'" aria-pressed="'+(e===selected)+'"><small class="page-index">'+esc(e.date)+'</small><strong>'+esc(e.title)
      +'</strong><b>'+display(e.score)+' 分</b></button>').join('');
    return panel('历次考试',selected?(examArchiveMode==='folders'?'<div class="editorial-shelf exam-folders">'+folders+'</div>':rows):empty('还没有考试记录。'),
      '<button type="button" data-archive-mode>'+(examArchiveMode==='folders'?'列表模式':'档案架')+'</button>')+analysisPanel;
  }
  return panel('成绩趋势',scoreChart(exams),btn('＋ 录入总分','add','exams','','primary'))
    +(rows?panel('历次考试',rows):'')
    +analysisPanel;
}
const bookShelf={mode:'shelf',subject:'',status:''};
let bookDetail=false;
function bookMetrics(book,logs) {
  const sum=key=>logs.reduce((acc,x)=>acc+Number(x[key]||0),0);
  const completed=sum('amount'),today=chinaDate();
  const recent=logs.filter(x=>x.date>=shift(today,-6)&&x.date<=today).reduce((acc,x)=>acc+x.amount,0);
  const total=isNumber(book.total)?book.total:null;
  const done=Boolean(book.completedOn)||(total!==null&&completed>=total);
  const days=done?0:total!==null&&recent?Math.ceil((total-completed)/(recent/7)):null;
  return {completed,total,done,days,recent,accuracy:sum('attempted')?pct(sum('correct'),sum('attempted'))+'%':'—',corrected:sum('corrections'),today:logs.filter(x=>x.date===today).reduce((acc,x)=>acc+x.amount,0)};
}
function bookProgress(b,m,logs) {
  if(b.completedOn)return '已完成（'+esc(b.completedOn)+'）';
  if(!logs.length)return m.total===null?'暂无进度':'暂无进度 · 共 '+m.total+' '+esc(b.unit);
  return m.completed+(m.total===null?'':' / '+m.total)+' '+esc(b.unit);
}
function booksPage() {
  const headings=top('个人图书馆','',bookDetail?'<button type="button" data-shelf-back="books">返回书架</button>':btn('＋ 添加教辅','add','books','','primary'));
  const logsByBook=new Map();
  for(const entry of records.sessions){
    if(!logsByBook.has(entry.book))logsByBook.set(entry.book,[]);
    logsByBook.get(entry.book).push(entry);
  }
  const books=newest(records.books,'title').map(b=>{
    const logs=newest(logsByBook.get(b.id)||[]);
    return {b,logs,m:bookMetrics(b,logs)};
  });
  const shown=books.filter(({b,m})=>(!bookShelf.subject||b.subject===bookShelf.subject)
    &&(!bookShelf.status||(bookShelf.status==='done')===m.done));
  const picked=shown.find(({b})=>b.id===bookFocus)||shown[0];
  if(!books.length)return headings+previewShelf()+panel('我的教辅',empty('添加教辅后，可以按页、题、章或套记录。'));
  const options=[...new Set(books.map(({b})=>b.subject))].map(s=>option(s,s,bookShelf.subject)).join('');
  const controls='<div class="catalog-search-grid bookshelf-filters"><label>科目<select data-book-filter="subject">'
    +option('','全部',bookShelf.subject)+options+'</select></label><label>完成度<select data-book-filter="status">'
    +option('','全部',bookShelf.status)+option('active','未完成',bookShelf.status)+option('done','已完成',bookShelf.status)+'</select></label></div>'
    +'<div class="actions"><button type="button" data-shelf-mode>'+(bookShelf.mode==='shelf'?'列表模式':'书架模式')+'</button></div>';
  if(!picked)return headings+controls+panel('我的教辅',empty('没有符合筛选条件的教辅。'));
  if(!bookDetail)return headings+controls+renderShelf({kind:'books',label:'教辅和课外作业书架',selected:picked.b.id,
    list:bookShelf.mode==='list',items:shown.map(({b})=>({
      id:b.id,title:b.title,subtitle:b.format==='assignment'?'课外作业 · '+b.subject:b.subject,
      cover:b.hasCover?'/api/book-cover?id='+encodeURIComponent(b.id):'',coverCrop:b.coverCrop
    }))});
  const {b,logs,m}=picked;
  const remaining=m.total===null?null:Math.max(0,m.total-m.completed);
  const daily=remaining&&m.recent?Math.min(remaining,Math.ceil(m.recent/7))+' '+esc(b.unit):'—';
  const detail='<p>'+badge(b.subject)+bookProgress(b,m,logs)+'</p>'
    +(b.edition?'<p>'+esc(b.edition)+'</p>':'')
    +lines('',b.sourceNote)
    +shelfFiles(b.files)
    +(logs.length?'<p class="small-print">今日 '+m.today+' '+esc(b.unit)+' · 正确率 '+m.accuracy+' · 已订正 '+m.corrected+' 题</p>':'')
    +(m.total!==null&&logs.length&&!b.completedOn?'<progress value="'+Math.min(m.completed,m.total)+'" max="'+m.total
      +'" aria-label="教辅完成度"></progress><p class="small-print">剩余 '+remaining+' '+esc(b.unit)+' · 日均建议 '+daily+' · '
      +(m.days===0?'已完成':m.days===null?'暂无预计日期':'预计 '+shift(chinaDate(),m.days)+' 完成（近 7 天速度）')+'</p>':'')
    +'<details><summary>每日记录（'+logs.length+'）</summary>'+logs.map(x=>'<div class="row"><div class="content">'+esc(x.date)+' · '+x.amount+' '+esc(b.unit)
      +'<small>答对 '+display(x.correct)+' / '+display(x.attempted)+' · 订正 '+display(x.corrections)+'</small>'+lines('备注',x.note)+'</div>'
      +edit('sessions',x.id)+'</div>').join('')+'</details>';
  return headings+'<div data-shelf-detail>'+panel(esc(b.title),detail+'<form data-cover-upload="'+esc(b.id)+'"><label>上传这一版本的正面封面<input type="file" name="cover" accept="image/jpeg,image/png,image/webp" required></label><div class="actions"><button class="mini">保存封面</button></div></form>','<div class="actions">'+edit('books',b.id)+'<button type="button" data-study-log="'+esc(b.id)+'">＋ 记进度</button></div>')+'</div>';
}
let inboxSearch='',inboxTab='pending';
function inboxPage() {
  if(emailLogin)return personalInbox();
  const today=chinaDate(),saturday=sb();
  const all=[...records.inbox].sort((a,b)=>Number(a.done)-Number(b.done)||Number(b.priority==='紧急')-Number(a.priority==='紧急')||a.planned.localeCompare(b.planned));
  const urgent=all.filter(x=>!x.done&&x.priority==='紧急'&&x.deadline<=shift(today,1));
  const list=x=>'<article class="capture-letter row"><div class="content"><strong>'+esc(x.title)+'</strong><small>'+esc(x.planned)+(x.deadline?' · 截止 '+esc(x.deadline):'')+'</small>'+badge(x.priority)+(x.subject?badge(x.subject):'')+(x.disposition?badge(({error:'已转错题',task:'已转待办',archive:'已归档'})[x.disposition]):'')+(x.photo?captureAttachment(x.id,true):'')+(x.originalText&&x.originalText!==x.title?lines('原始记录',x.originalText):'')+'</div><div class="actions">'+edit('inbox',x.id)+(!x.done?['error','task','archive'].map((action,i)=>btn(['转错题','转待办','归档'][i],'file-inbox',action,x.id,'mini')).join(''):'')+'</div></article>';
  const grouped=(items)=>categories.map(c=>{
    const rows=items.filter(x=>x.category===c);
    return rows.length?'<h3>'+c+' · '+rows.length+'</h3>'+rows.map(list).join(''):'';
  }).join('');
  const filtered=all.filter(x=>x.done===(inboxTab==='history')&&(!inboxSearch||x.title.includes(inboxSearch)));
  return top('周六信箱','工作日先记，周六集中处理',captureLink())
    +panel('紧急提醒',urgent.length?urgent.map(list).join(''):empty(reminderHint))
    +panel('周六处理清单 · '+saturday,grouped(all.filter(x=>!x.done&&x.planned<=saturday))||empty('本周六暂无待处理事项。'))
    +panel('信件索引','<label>搜索信件<input id="inbox-search" type="search" value="'+esc(inboxSearch)
      +'"></label><div class="catalog-groups"><button type="button" class="filter-chip" data-inbox-tab="pending" aria-pressed="'+(inboxTab==='pending')
      +'">待处理</button><button type="button" class="filter-chip" data-inbox-tab="history" aria-pressed="'+(inboxTab==='history')
      +'">已处理</button></div>'+(grouped(filtered)||empty('暂无匹配的信件。')));
}
let quickTodoDraft='',quickTodoRequest=null;
document.addEventListener('input',event=>{
  if(event.target.form?.matches('[data-quick-todo]'))quickTodoDraft=event.target.value;
});
document.addEventListener('submit',async event=>{
  if(!event.target.matches('[data-quick-todo]'))return;
  event.preventDefault();
  if(pending)return;
  const text=quickTodoDraft.trim();
  if(!text)return;
  if(quickTodoRequest?.text!==text)quickTodoRequest={text,id:crypto.randomUUID()};
  pending=true;
  const submitButton=event.submitter||event.target.querySelector('button[type=submit]');
  submitButton.disabled=true;
  $('#status').textContent='正在保存…';
  try {
    const saved=await endpoint('quick-todo',quickTodoRequest);
    const index=records.inbox.findIndex(x=>x.id===saved.id);
    if(index===-1)records.inbox.push(saved);
    else records.inbox[index]=saved;
    if(quickTodoDraft.trim()===text)quickTodoDraft='';
    quickTodoRequest=null;
    $('#status').textContent='已保存 · '+saved.category;
  } catch(error) {
    $('#status').textContent='保存失败，输入还在。'+error.message;
  } finally {pending=false;render();}
});
const paperKeys=[['year','年份'],['subject','学科'],['type','试卷类型'],['topic','知识点'],['format','题型'],['difficulty','难度']];
function papersPage() {
  const values=records.papers;
  const list=values.filter(x=>paperKeys.every(([key])=>!paperFilters[key]||String(x[key])===paperFilters[key])).sort((a,b)=>b.year-a.year);
  const filters=paperKeys.map(([key,label])=>'<label>'+label+'<select data-paper-filter="'+key+'">'+option('','全部',paperFilters[key])+[...new Set(values.map(x=>String(x[key])))].sort().map(v=>option(v,v,paperFilters[key])).join('')+'</select></label>').join('');
  const mastered=new Set(newest(records.practice).filter((x,i,entries)=>entries.findIndex(y=>y.paper===x.paper)===i&&x.mastery==='已掌握').map(x=>x.paper));
  const stats='<p>'+list.length+' 份资料 · '+list.filter(x=>mastered.has(x.id)).length+' 份最新训练标为已掌握</p>';
  return top('真题研究所','查找已导入的试卷、答案与解析，或记录专项训练。',
    btn('刷新','library-refresh','papers'))
    +libraryPanels('papers')
    +panel('手动登记与专项训练','<div class="paper-filters">'+filters+'</div>'+stats,
      btn('＋ 登记试卷','add','papers','','primary'))
    +(list.length?list.map(p=>{
      const active=paperFocus===p.id;
      const training=newest(records.practice.filter(x=>x.paper===p.id));
      const body='<p>'+paperKeys.map(([k])=>badge(p[k])).join('')+'</p>'+lines('出处',p.source)
        +'<p class="small-print">训练 '+training.length+' 次 · '+esc(training[0]?.mastery||'未训练')+'</p>'
        +(active?'<div class="section-space">'+(paperFiles.length?paperFiles.map(f=>{
          const href='/api/paper-files?id='+encodeURIComponent(f.id),label=f.label+' · '+f.name;
          return '<p>'+(f.type==='application/pdf'&&document.body.dataset.pdfPreview==='on'
            ?pdfLink('paper',f.id,href,label):'<a href="'+href+'">'+esc(label)+'</a>')+'</p>';
        }).join(''):empty('暂无附件。'))
          +'<form id="paper-upload"><div class="form-grid"><label>附件类型<select name="label"><option>试卷</option><option>答案</option><option>解析</option></select></label><label>文件<input type="file" name="file" required accept="application/pdf,image/jpeg,image/png,image/webp"></label></div><p class="small-print">PDF、JPG、PNG 或 WebP，单个最多 10 MiB。上传新版本会保留原件。</p><div class="actions">'+submit('上传附件')+'</div><p id="paper-status" role="status"></p></form>'
          +'<p class="section-space">'+btn('＋ 记录专项训练','study-practice','practice',p.id)+'</p>'
          +training.map(x=>'<div class="row"><div class="content">'+badge(x.mastery)+esc(x.date)+lines('训练结果',x.note)+lines('关联错题',records.errors.find(e=>e.id===x.errorId)?.topic)+'</div>'+edit('practice',x.id)+'</div>').join('')+'</div>':'');
      return panel(esc(p.title),body,'<div class="actions">'+edit('papers',p.id)+'<button type="button" class="mini" data-study-paper="'+esc(p.id)+'">'+(active?'收起':'资料与训练')+'</button></div>');
    }).join(''):panel('试卷资料',empty('当前筛选没有资料。你可以登记自己持有的真题，并上传对应答案或解析。')));
}
function saturdayPage() {
  return top('周六配置清单','需要你提供的资料和可选操作')
    +panel('用手机就能做','<ol><li>录入最近一次考试的总分、各科分数、排名及学校给的分数线。</li><li>添加一本正在做的教辅，选择单位后记录当天进度。</li><li>在 Chrome 打开站点，用菜单里的「安装应用」或「添加到主屏幕」。</li></ol>')
    +panel('周六方便时再做','<ol><li>从电脑整理有出处的试卷、官方答案及解析，按卷上传。也可在手机直接选择现有文件。</li><li>准备以前考试的成绩单和同场考试的参考线，按日期录入。</li><li>需要外部 AI 实时答疑时，再准备已有的 API Key，在「模型与费用」连接测试。</li></ol>');
}
async function refreshPaper(id) {
  paperFiles=[];
  render();
  try {
    const data=await endpoint('paper-files?paper='+encodeURIComponent(id));
    if(paperFocus===id){paperFiles=data.files;render();}
  }catch(error){tell(error.message);}
}
document.addEventListener('click',async event=>{
  const mode=event.target.closest('[data-shelf-mode],[data-archive-mode],[data-inbox-tab]');
  if(mode&&!pending){
    if(mode.hasAttribute('data-shelf-mode'))bookShelf.mode=bookShelf.mode==='shelf'?'list':'shelf';
    if(mode.hasAttribute('data-archive-mode'))examArchiveMode=examArchiveMode==='folders'?'list':'folders';
    if(mode.dataset.inboxTab)inboxTab=mode.dataset.inboxTab;
    const shelf=$('.editorial-shelf')?.scrollLeft;
    render();
    if(Number.isFinite(shelf)&&$('.editorial-shelf'))$('.editorial-shelf').scrollLeft=shelf;
    return;
  }
  const c=event.target.closest('[data-exam-series],[data-chart-exam],[data-chart-plot],[data-study-exam],[data-study-log],[data-study-paper],[data-act=study-practice]');
  if(!c||pending)return;
  if(c.dataset.examSeries){
    const key=c.dataset.examSeries;
    if(examChart.visible.has(key))examChart.visible.delete(key);else examChart.visible.add(key);
    examChart.controlsOpen=document.querySelector('.score-chart-controls').open;
    render();document.querySelector('[data-exam-series="'+key+'"]')?.focus({preventScroll:true});return;
  }
  if(c.dataset.chartPlot){
    const ids=JSON.parse(c.dataset.chartPlot),box=c.getBoundingClientRect();
    const position=((event.clientX-box.left)/box.width-.04)/.92;
    selectedExam=ids[Math.max(0,Math.min(ids.length-1,Math.round(position*(ids.length-1))))];
    render();return;
  }
  if(c.dataset.chartExam){
    const direction=c.getAttribute('aria-label');
    selectedExam=c.dataset.chartExam;render();
    const next=document.querySelector('[data-chart-exam][aria-label="'+direction+'"]');
    (next?.disabled?document.querySelector('[data-chart-exam]:not(:disabled)'):next)?.focus({preventScroll:true});return;
  }
  if(c.dataset.studyExam){
    selectedExam=c.dataset.studyExam;render();
    const analysis=document.querySelector('#exam-analysis');
    analysis?.scrollIntoView({block:'start'});analysis?.focus({preventScroll:true});return;
  }
  if(c.dataset.studyLog){bookFocus=c.dataset.studyLog;openEditor('sessions','','',bookFocus);return;}
  if(c.dataset.act==='study-practice'){openEditor('practice','','',c.dataset.id);return;}
  const id=c.dataset.studyPaper;
  if(paperFocus===id){paperFocus='';render();return;}
  paperFocus=id;await refreshPaper(id);
});
document.addEventListener('change',async event=>{
  const d=event.target.dataset;
  if(d.bookFilter){bookShelf[d.bookFilter]=event.target.value;render();$('[data-book-filter="'+d.bookFilter+'"]')?.focus();}
  if(event.target.id==='inbox-search'){
    inboxSearch=event.target.value.trim();render();$('#inbox-search')?.focus({preventScroll:true});
  }
  if(d.paperFilter){paperFilters[d.paperFilter]=event.target.value;render();}
  if(d.studyTodo){const item=records.inbox.find(x=>x.id===d.studyTodo);if(item)await save('inbox',item.id,{...item,done:event.target.checked});}
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id!=='paper-upload')return;
  event.preventDefault();
  const data=new FormData(form),file=data.get('file'),id=paperFocus;
  const note=$('#paper-status'),button=form.querySelector('button[type=submit]');
  if(!file?.size||file.size>10*1024*1024){note.textContent='请选择小于或等于 10 MiB 的文件';return;}
  const mime=file.type||({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'})[file.name.split('.').at(-1).toLowerCase()];
  if(!mime){note.textContent='附件格式不受支持';return;}
  button.disabled=true;note.textContent='正在上传…';
  try {
    const params=new URLSearchParams({paper:id,label:data.get('label'),name:file.name});
    const response=await fetch('/api/paper-files?'+params,{method:'POST',headers:{'Content-Type':mime},body:file});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'上传失败');
    if(paperFocus===id)await refreshPaper(id);
    tell('附件已上传');
  }catch(error){note.textContent=error.message;}
  finally{button.disabled=false;}
});

if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
