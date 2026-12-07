const kinds = ['tasks','errors','words','scores','reviews','notes','advice',...extraKinds];
const providers = {
  gemini:{label:'Gemini',base:'https://generativelanguage.googleapis.com/v1beta',model:'',host:'generativelanguage.googleapis.com',files:'pdf'},
  deepseek:{label:'DeepSeek',base:'https://api.deepseek.com',model:'deepseek-flash',host:'api.deepseek.com',files:'text'},
  gpt:{label:'GPT',base:'https://api.openai.com/v1',model:'',host:'api.openai.com',files:'image'},
  qwen:{label:'通义千问',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'',host:'dashscope.aliyuncs.com',files:'image'}
};
const chinaDate = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
class StudyError extends Error { constructor(message,status=400) {super(message);this.status=status;} }
const idValid = id => typeof id==='string' && /^[\w-]{1,64}$/.test(id);
const short = (value,limit=500) => typeof value==='string' ? value.trim().slice(0,limit) : '';
const dateValid = d => typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
const userVisible = request => Boolean(request.headers.get('oai-authenticated-user-id'));
const assert = (condition,message,status) => {if(!condition) throw new StudyError(message,status);};
async function readRecords(db,{withRevision=false}={}) {
  const {results}=await db.prepare('SELECT kind, id, value, revision FROM study_records').all();
  const data=Object.fromEntries(kinds.map(kind=>[kind,[]]));
  for (const row of results) if (data[row.kind]) {
    const record={...JSON.parse(row.value),id:row.id};
    if(withRevision)record._revision=row.revision;
    data[row.kind].push(record);
  }
  return data;
}
async function setting(db,name,fallback) {
  const row=await db.prepare('SELECT value FROM study_settings WHERE name=?').bind(name).first();
  return row ? JSON.parse(row.value) : fallback;
}
const defaultBudget = {total:300,subscription:150,api:0};
const settingsWrite = (db,name,value) => db.prepare('INSERT INTO study_settings (name,value) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value').bind(name,JSON.stringify(value)).run();
function validateRecord(kind,value) {
  const data=value && typeof value==='object' && !Array.isArray(value);
  assert(data,'记录格式无效');
  const required={tasks:['date','subject','title'],errors:['date','subject','topic','cause'],words:['title','due'],scores:['date','subject','title'],reviews:[],notes:['title'],advice:['date','title','text'],exams:['date','title'],books:['title','subject'],sessions:['date','book'],inbox:['title'],papers:['title','subject','type','topic','format','difficulty','source'],practice:['date','paper'],syncRuns:['date','status','title'],chemistryProfiles:[],chemistryAttempts:['date','card'],weeklyQuestions:['date','subject','title','question'],weeklyArchives:['date','title']};
  assert(Object.hasOwn(required,kind) && required[kind].every(k=>short(value[k])),'学习记录缺少必要字段');
  for(const key of ['date','due']) if(key in value) assert(dateValid(value[key]),'学习记录日期无效');
  if(kind==='scores') assert(Number.isFinite(value.score)&&Number.isFinite(value.max)&&value.score>=0&&value.max>0&&value.score<=value.max,'成绩分数无效');
  if(kind==='words' && 'history' in value) assert(Array.isArray(value.history)&&value.history.every(x=>x&&dateValid(x.date)&&['记住','模糊','忘记'].includes(x.result)),'词汇复习历史格式无效');
  if(kind==='errors'&&value.examId)assert(idValid(value.examId),'考试编号无效');
  if(kind==='errors'&&'reviewHistory' in value)
    assert(validErrorReview(value.reviewHistory),'错题复测记录无效');
  validateStudyExtra(kind,value);
  assert(JSON.stringify(value).length<=100000,'单条记录过长');
}
