const extraKinds=['exams','books','sessions','inbox','papers','practice','syncRuns','chemistryProfiles','chemistryAttempts','weeklyQuestions','weeklyArchives'];
const todoCategories=['学习疑问','学习任务','待办事务','兴趣探索','生活事务','网站维护及技术问题','其他事项'];
const units=['页','题','章','套'];
const attachmentKinds=['试卷','答案','解析'];
const mimeTypes={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const fileLimit=10*1024*1024;
const optionalNumber=(v,min,max)=>v===''||v===undefined||(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max);
function validateStudyExtra(kind,x) {
  const num=(key,min,max)=>optionalNumber(x[key],min,max);
  const optionalDate=key=>!x[key]||dateValid(x[key]);
  if(kind==='chemistryProfiles'||kind==='chemistryAttempts') {
    assert(validChemistryRecord(kind,x),'化学学习档案或答题记录无效');
  }
  if(kind==='exams') {
    assert(num('score',0,750)&&x.score!==''&&x.score!==undefined&&['undergrad','special','reference'].every(k=>num(k,0,750))&&num('rank',1,10000000),'总分、分数线或排名无效');
    assert(num('rawTotal',0,750),'原始总分无效');
    if(x.cutoffEvidence!==undefined)validateCutoffEvidence(x.cutoffEvidence);
  }
  if(kind==='scores') {
    assert(['rank','classRank'].every(key=>num(key,1,10000000)),'排名无效');
    assert(['rawScore','scaledScore'].every(key=>num(key,0,x.max)),'原始分或赋分不能超过满分');
  }
  if(kind==='syncRuns'){
    const metrics=['files','new','changed','moved','duplicates','unreadable','review','examsStaged','searches','searchFailures'];
    assert(['本地报告','部分目录不可用'].includes(x.status)
      &&objectOfCounts(x.counts,metrics),'同步报告格式无效');
  }
  if(kind==='books') {
    assert(units.includes(x.unit)&&num('total',1,100000)&&(x.total===''||x.total===undefined||Number.isInteger(x.total)),'教辅单位或总量无效');
  }
  if (['books','weeklyArchives','weeklyQuestions'].includes(kind)&&x.files!==undefined) {
    const valid=Array.isArray(x.files)&&x.files.length<=60&&x.files.every(file=>file&&typeof file==='object'
      &&/^[a-f0-9]{64}$/.test(file.id)&&short(file.name,240)
      &&['pdf','docx','png'].includes(file.extension)&&(file.label===undefined||short(file.label,100)));
    assert(valid,'资料关联无效');
  }
  if(kind==='sessions') {
    assert(idValid(x.book)&&optionalDate('reviewDue')&&(!x.mastery||['未掌握','巩固中','已掌握'].includes(x.mastery))&&Number.isInteger(x.amount)&&x.amount>=0&&x.amount<=100000,'教辅进度无效');
    assert(['attempted','correct','corrections'].every(k=>num(k,0,100000)&&(x[k]===''||x[k]===undefined||Number.isInteger(x[k])))&&Number(x.correct||0)<=Number(x.attempted||0),'答对题数不能超过作答题数');
  }
  if(kind==='inbox') assert([...todoCategories,...personalCategories].includes(x.category)&&['普通','紧急'].includes(x.priority)&&optionalDate('deadline')&&dateValid(x.planned)&&typeof x.done==='boolean'&&(x.priority!=='紧急'||dateValid(x.deadline)),'待办分类、日期或优先级无效');
  if(kind==='papers') {
    assert(Number.isInteger(x.year)&&x.year>=1950&&x.year<=2100,'试卷年份无效');
  }
  if(kind==='practice') {
    assert(idValid(x.paper)&&['未掌握','巩固中','已掌握'].includes(x.mastery),'训练记录无效');
    assert(!x.errorId||idValid(x.errorId),'错题编号无效');
  }
}
function objectOfCounts(counts,keys) {
  return counts&&typeof counts==='object'&&keys.every(key=>Number.isSafeInteger(counts[key])&&counts[key]>=0);
}
function validateCutoffEvidence(evidence) {
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const types=['official','school','forecast','calculated'];
  const metrics=['undergrad','special','reference','reference985'];
  const validSource=source=>{
    if(!object(source)||!types.includes(source.type)||!dateValid(source.published)||!dateValid(source.checked)
      ||typeof source.userConfirmed!=='boolean'||!short(source.publisher)||!short(source.scope))return false;
    try {
      const url=new URL(source.url);
      return url.protocol==='https:'&&!url.username&&!url.password;
    } catch {return false;}
  };
  assert(object(evidence)&&object(evidence.selected)&&Array.isArray(evidence.sources)&&Array.isArray(evidence.issues)
    &&evidence.sources.every(source=>validSource(source)&&(source.bands===undefined||Array.isArray(source.bands)))
    &&evidence.issues.every(issue=>typeof issue==='string')
    &&Object.entries(evidence.selected).every(([subject,lines])=>object(lines)&&Object.entries(lines).every(([key,row])=>
      metrics.includes(key)&&(row===null||(validSource(row)&&typeof row.value==='number'
        &&optionalNumber(row.value,0.01,subject==='total'?750:['语文','数学','英语'].includes(subject)?150:100))))),
    '分数线来源或取值格式无效');
}
function inboxQueue(items) {
  const today=chinaDate();
  const tomorrow=new Date(today+'T00:00:00Z');
  tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
  const next=tomorrow.toISOString().slice(0,10);
  return {
    today,
    urgent:items.filter(x=>!x.done&&x.priority==='紧急'&&x.deadline<=next).map(x=>({title:x.title,category:x.category,deadline:x.deadline})),
    saturday:new Date(today+'T00:00:00Z').getUTCDay()===6
      ? items.filter(x=>!x.done&&x.planned<=today).map(x=>({title:x.title,category:x.category,deadline:x.deadline})): []
  };
}
function quickTodo(text,today=chinaDate()) {
  const title=short(text,500);
  assert(title,'请填写待办内容');
  const tomorrow=new Date(today+'T00:00:00Z');
  tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
  const next=tomorrow.toISOString().slice(0,10);
  const explicit=title.match(/(?:截止|最迟|到期)[：:\s]*(\d{4}-\d{2}-\d{2})/)?.[1];
  const relative=title.match(/(?:截止|最迟|到期)[：:\s]*(今天|明天)|((?:今天|明天))(?:前|截止|到期)/);
  const deadline=dateValid(explicit)?explicit:relative?(relative[1]||relative[2])==='今天'?today:next:'';
  const priority=deadline&&deadline<=next?'紧急':'普通';
  const planned=new Date(today+'T00:00:00Z');
  planned.setUTCDate(planned.getUTCDate()+(6-planned.getUTCDay()+7)%7);
  const saturday=planned.toISOString().slice(0,10);
  const subject=title.match(/语文|数学|英语|物理|化学|生物|政治|历史|地理/)?.[0]||'';
  const categories=[
    ['网站维护及技术问题',/Sisyphus|西西弗斯|服务器|网站|接口|报错|部署/i],
    ['生活事务',/缴费|快递|买药|预约|就医|卫生|家务|交费|打电话/],
    ['学习疑问',/怎么|为什么|如何|不懂|疑问|不会|[?？]/],
    ['学习任务',/做题|刷题|背单词|复习|预习|作业|订正|写作文|练习|试卷/],
    ['兴趣探索',/好奇|想了解|感兴趣|游戏|电影|旅行|探索/],
    ['待办事务',/办理|提交|领取|记得|登记|交给|发给/],
  ];
  const category=categories.find(([name,pattern])=>pattern.test(title)&&
    (name!=='学习疑问'||subject||/题|公式|语法|单词|考试|导数/.test(title)))?.[0]||'其他事项';
  return {title,category,subject,priority,deadline,planned:deadline&&deadline<saturday?deadline:saturday,done:false};
}
async function studyFiles(request,url,env) {
  assert(userVisible(request),'请登录 Sisyphus',403);
  const db=env.DB;
  const paper=url.searchParams.get('paper');
  if(request.method==='GET'&&!url.searchParams.has('id')) {
    assert(idValid(paper),'试卷编号无效');
    const {results}=await db.prepare('SELECT id,label,name,size,type FROM paper_files WHERE paper=? ORDER BY created DESC').bind(paper).all();
    return json({files:results});
  }
  assert(env.BUCKET,'文件存储暂不可用',503);
  if(request.method==='GET') {
    const id=url.searchParams.get('id');
    assert(idValid(id),'附件编号无效');
    const row=await db.prepare('SELECT id,name,type FROM paper_files WHERE id=?').bind(id).first();
    assert(row,'附件不存在',404);
    const object=await env.BUCKET.get('papers/'+id);
    assert(object,'附件内容不存在',404);
    return new Response(object.body,{headers:{'Content-Type':row.type,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(row.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  assert(request.method==='POST'&&request.headers.get('origin')===url.origin,'请求来源无效',403);
  const label=url.searchParams.get('label');
  const name=short(url.searchParams.get('name'),240);
  const type=request.headers.get('content-type');
  assert(idValid(paper)&&attachmentKinds.includes(label)&&name&&Object.hasOwn(mimeTypes,type||''),'仅支持 PDF、JPG、PNG、WebP 附件');
  const original=await db.prepare("SELECT id FROM study_records WHERE kind='papers' AND id=?").bind(paper).first();
  assert(original,'请先保存试卷资料',404);
  const reader=request.body?.getReader();
  assert(reader,'请选择文件');
  const parts=[];
  let size=0;
  while(true) {
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>fileLimit) {await reader.cancel();throw new StudyError('单个文件最大 10 MiB',413);}
    parts.push(value);
  }
  assert(size>0,'文件为空');
  const data=new Uint8Array(size);
  let offset=0;
  for(const part of parts){data.set(part,offset);offset+=part.length;}
  const prefix=String.fromCharCode(...data.slice(0,12));
  assert(type==='application/pdf'?prefix.startsWith('%PDF-'):type==='image/jpeg'?data[0]===255&&data[1]===216&&data[2]===255:type==='image/png'?data[0]===137&&prefix.slice(1,4)==='PNG':prefix.startsWith('RIFF')&&prefix.slice(8,12)==='WEBP','文件内容与所选格式不符');
  const id=crypto.randomUUID();
  await env.BUCKET.put('papers/'+id,data,{httpMetadata:{contentType:type}});
  try {
    await db.prepare('INSERT INTO paper_files(id,paper,label,name,type,size,created) VALUES(?,?,?,?,?,?,?)').bind(id,paper,label,name,type,size,new Date().toISOString()).run();
  } catch(error) {
    await env.BUCKET.delete('papers/'+id).catch(()=>{});
    throw error;
  }
  return json({id},201);
}
