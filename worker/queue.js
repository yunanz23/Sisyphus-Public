const queueKinds = ['答疑','错题分析','复习规划','成绩分析'];
const queuePublic = 'id,sandbox,kind,prompt,state,created,updated,attempts,result,error,priority,route';
const maxAttempts=3;

async function queueCreate(db,args,{sandbox=false}={}) {
  const id=args.id??crypto.randomUUID();
  const prompt=short(args.prompt,12000);
  assert(idValid(id)&&queueKinds.includes(args.kind)&&prompt,'请填写有效的任务类型和题目');
  let context=null;
  if(args.useProfile===true) {
    assert(!sandbox,'验收任务不可读取正式档案');
    assert(args.confirmContext===true,'请确认将档案摘要交给 ChatGPT 处理',403);
    context=JSON.stringify({goal:await setting(db,'goal',600),...summaryOf(await readRecords(db))});
  }
  const now=new Date().toISOString();
  const priority=[0,1,2].includes(args.priority)?args.priority:1;
  const route=args.route==='economy'&&!sandbox?'economy':'chatgpt';
  const inserted=await db.prepare("INSERT INTO study_queue(id,sandbox,kind,prompt,context,state,created,updated,priority,route) VALUES(?,?,?,?,?,'pending',?,?,?,?) ON CONFLICT(id) DO NOTHING")
    .bind(id,Number(sandbox),args.kind,prompt,context,now,now,priority,route).run();
  return {id,added:Boolean(inserted.meta.changes),route};
}

async function queueExpire(db,sandbox) {
  const now=new Date().toISOString();
  await db.prepare("UPDATE study_queue SET state='timed_out',error='处理超过 15 分钟，可手动重试',updated=?,lease=NULL,lease_until=NULL WHERE sandbox=? AND state='running' AND lease_until<=?")
    .bind(now,Number(sandbox),now).run();
}

async function queueList(db,sandbox) {
  await queueExpire(db,sandbox);
  const {results}=await db.prepare('SELECT '+queuePublic+' FROM study_queue WHERE sandbox=? ORDER BY created DESC LIMIT 100').bind(Number(sandbox)).all();
  return results;
}

async function queueClaim(db,args,route='chatgpt') {
  const sandbox=Number(args.sandbox===true);
  if(!sandbox&&route==='chatgpt'&&await setting(db,'chatgptPaused',false)) return {task:null,paused:true};
  const now=new Date().toISOString();
  const until=new Date(Date.now()+15*60000).toISOString();
  const lease=crypto.randomUUID();
  const id=args.id??null;
  assert(id===null||idValid(id),'任务编号无效');
  await queueExpire(db,sandbox);
  const row=await db.prepare("UPDATE study_queue SET state='running',updated=?,attempts=attempts+1,lease=?,lease_until=? WHERE id=(SELECT id FROM study_queue WHERE sandbox=? AND route=? AND (? IS NULL OR id=?) AND attempts<? AND state='pending' ORDER BY priority DESC,created LIMIT 1) RETURNING id,kind,prompt,context,lease,lease_until,attempts")
    .bind(now,lease,until,sandbox,route,id,id,maxAttempts).first();
  if(row?.context) row.context=JSON.parse(row.context);
  return {task:row??null};
}

async function queueFinish(db,args) {
  const {id,lease}=args;
  const result=short(args.result,24000);
  const error=short(args.error,800);
  assert(idValid(id)&&idValid(lease)&&Boolean(result)!==Boolean(error),'需要有效的领取凭证及一个结果或错误原因');
  const now=new Date().toISOString();
  const update=await db.prepare("UPDATE study_queue SET state=?,result=?,error=?,updated=?,lease_until=NULL WHERE id=? AND state='running' AND lease=? AND lease_until>?")
    .bind(result?'done':'failed',result||null,error||null,now,id,lease,now).run();
  if(!update.meta.changes) {
    const saved=await db.prepare("SELECT state,result,error FROM study_queue WHERE id=? AND lease=?").bind(id,lease).first();
    assert(saved&&((saved.state==='done'&&saved.result===result)||(saved.state==='failed'&&saved.error===error)),'任务领取已失效或任务已由另一个运行完成',409);
  }
  return {id,state:result?'done':'failed'};
}
async function queueRetry(db,id) {
  assert(idValid(id),'任务编号无效');
  const update=await db.prepare("UPDATE study_queue SET state='pending',error=NULL,result=NULL,lease=NULL,lease_until=NULL,updated=? WHERE id=? AND sandbox=0 AND state IN ('failed','timed_out') AND attempts<3").bind(new Date().toISOString(),id).run();
  assert(update.meta.changes,'只能重试失败或超时且领取次数少于三次的任务',409);
  const row=await db.prepare('SELECT route FROM study_queue WHERE id=?').bind(id).first();
  return {id,state:'pending',route:row.route};
}
async function queueCancel(db,id) {
  assert(idValid(id),'任务编号无效');
  await queueExpire(db,false);
  const update=await db.prepare("UPDATE study_queue SET state='cancelled',updated=?,lease=NULL,lease_until=NULL WHERE id=? AND sandbox=0 AND state IN ('pending','running')")
    .bind(new Date().toISOString(),id).run();
  assert(update.meta.changes,'只能取消等待中或处理中的任务',409);
  return {id,state:'cancelled'};
}
async function runEconomyTask(env,id) {
  const {task}=await queueClaim(env.DB,{id},'economy');
  if(!task)return;
  try {
    const result=await runAssistant(env,{operation:'auto',economyOnly:true,allowFallback:true,consent:true,message:task.prompt},{economyOnly:true,sharedContext:task.context});
    await queueFinish(env.DB,{id,lease:task.lease,result:result.answer});
  } catch(error) {
    await queueFinish(env.DB,{id,lease:task.lease,error:error instanceof StudyError?error.message:'模型暂时无法处理，请重试'}).catch(()=>{});
  }
}
function queueToolDefinitions() {
  const schema=(properties,required=[])=>({type:'object',properties,required});
  const id={type:'string'}, flag={type:'boolean'};
  return [
    {name:'submit_study_queue_test',description:'创建隔离验收任务。只使用虚构样例，不读取正式档案。',inputSchema:schema({id,kind:{type:'string',enum:queueKinds},prompt:{type:'string'}},['id','kind','prompt']),annotations:{destructiveHint:false,idempotentHint:true}},
    {name:'list_study_queue',description:'读取 Sisyphus 的 ChatGPT 任务和结果。sandbox 为 true 时只读取隔离验收任务。',inputSchema:schema({sandbox:flag}),annotations:{readOnlyHint:true}},
    {name:'claim_study_queue_task',description:'领取一个待处理任务。若提供任务编号则仅领取对应任务；默认只处理正式任务。对已取得的任务独立推理，引用档案中的实测数据，然后使用 finish_study_queue_task 回传。不要将任务内容交给其他服务。',inputSchema:schema({id,sandbox:flag}),annotations:{destructiveHint:false}},
    {name:'finish_study_queue_task',description:'使用领取凭证回传真实答案。若处理失败，填写错误原因。重复提交相同结果安全。',inputSchema:schema({id,lease:{type:'string'},result:{type:'string'},error:{type:'string'}},['id','lease']),annotations:{destructiveHint:false,idempotentHint:true}}
  ];
}
