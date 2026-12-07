const backupLimit=12000000;
async function bodyOf(request,limit=120000) {
  const reader=request.body?.getReader();
  assert(reader,'请求内容为空');
  const decoder=new TextDecoder();
  let size=0,raw='';
  while(true) {
    const {value,done}=await reader.read();
    if(done) break;
    size+=value.byteLength;
    if(size>limit) { await reader.cancel(); throw new StudyError('请求内容超过大小限制',413); }
    raw+=decoder.decode(value,{stream:true});
  }
  try { return JSON.parse(raw+decoder.decode()); }
  catch { throw new StudyError('请求内容不是有效的 JSON'); }
}
function sameOrigin(request,url) {
  assert(request.headers.get('origin')===url.origin && request.headers.get('content-type')?.startsWith('application/json'),'请求来源无效',403);
}
async function writeRecord(db,kind,id,value,{addOnly=false,confirmDelete=false,expectedRevision}={}) {
  assert(kinds.includes(kind)&&idValid(id),'记录格式无效');
  const checksRevision=expectedRevision!==undefined;
  assert(!checksRevision||expectedRevision===null||expectedRevision===''||idValid(expectedRevision),'记录版本无效');
  const stale='这条记录已在另一端修改或删除。请保留当前输入，关闭后刷新并重新打开记录。';
  if(value===null) {
    assert(confirmDelete&&!addOnly,'删除记录需要明确确认',403);
    const statement='DELETE FROM study_records WHERE kind=? AND id=?';
    const result=checksRevision
      ? await db.prepare(statement+' AND revision=?').bind(kind,id,expectedRevision).run()
      : await db.prepare(statement).bind(kind,id).run();
    if(checksRevision)assert(result.meta.changes,stale,409);
    return {ok:true};
  }
  validateRecord(kind,value);
  if(kind==='chemistryProfiles')assert(validReviewProfileKey(id,value),'学习范围与学科不匹配');
  const {_revision, ...record}=value;
  const encoded=JSON.stringify(record), revision=crypto.randomUUID();
  const insert='INSERT INTO study_records (kind,id,value,revision) VALUES (?,?,?,?) ON CONFLICT(kind,id) ';
  const result=checksRevision&&expectedRevision!==null
    ? await db.prepare('UPDATE study_records SET value=?, revision=? WHERE kind=? AND id=? AND revision=?')
      .bind(encoded,revision,kind,id,expectedRevision).run()
    : await db.prepare(insert+(addOnly||checksRevision?'DO NOTHING':'DO UPDATE SET value=excluded.value, revision=excluded.revision'))
      .bind(kind,id,encoded,revision).run();
  if(checksRevision&&!result.meta.changes) {
    const current=await db.prepare('SELECT value,revision FROM study_records WHERE kind=? AND id=?').bind(kind,id).first();
    assert(current?.value===encoded,stale,409);
    return {ok:true,changed:false,id,revision:current.revision};
  }
  return {ok:true,changed:Boolean(result.meta.changes),id,revision};
}
function summaryOf(records,days=28) {
  const sorted=(items,key='date')=>[...items].sort((a,b)=>String(b[key]||'').localeCompare(String(a[key]||'')));
  const compact=(rows,keys)=>rows.map(x=>Object.fromEntries(keys.filter(k=>k in x).map(k=>[k,typeof x[k]==='string'?x[k].slice(0,450):x[k]])));
  const date=new Date(chinaDate()+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-(days-1));
  const cutoff=date.toISOString().slice(0,10);
  const tasks=records.tasks.filter(x=>x.date>=cutoff&&x.date<=chinaDate());
  const scores=sorted(records.scores);
  const bySubject=Object.create(null);
  for(const score of scores) {
    const list=bySubject[score.subject]??=[];
    if(list.length<3) list.push({date:score.date,title:score.title,score:score.score,max:score.max,rate:Math.round(100*score.score/score.max)});
  }
  const wordHistory=records.words.flatMap(x=>(x.history||[]).filter(h=>h.date>=cutoff));
  return {
    asOf:chinaDate(), days,
    taskCounts:{total:tasks.length,done:tasks.filter(x=>x.done).length},
    recentTasks:compact(sorted(tasks).slice(0,24),['date','subject','title','done','outcome']),
    scoresBySubject:bySubject,
    recentErrors:compact(sorted(records.errors).slice(0,18),['date','subject','topic','cause','reason','solution','fixed']),
    dueVocabulary:compact(records.words.filter(x=>x.due<=chinaDate()).slice(0,12),['title','due']),
    vocabularyResults:{reviews:wordHistory.length,remembered:wordHistory.filter(x=>x.result==='记住').length},
    weeklyReviews:compact(sorted(records.reviews,'id').slice(0,5),['id','good','problem','next']),
    previousAdvice:compact(sorted(records.advice).slice(0,4),['date','title','text'])
  };
}
async function profile(db) {
  return {goal:await setting(db,'goal',600),budget:await setting(db,'budget',defaultBudget)};
}
async function restore(db,backup) {
  assert(backup?.format==='study-desk-1'&&backup.records,'请选择本网站导出的备份文件');
  const sql=db.prepare('INSERT INTO study_records (kind,id,value,revision) VALUES (?,?,?,?) ON CONFLICT(kind,id) DO NOTHING');
  const statements=[];
  for(const kind of kinds) {
    if(extraKinds.includes(kind)&&!(kind in backup.records))continue;
    assert(Array.isArray(backup.records[kind]),'备份缺少学习记录类别');
    for(const entry of backup.records[kind]) {
      assert(entry&&idValid(entry.id),'备份中的记录编号无效');
      validateRecord(kind,entry);
      if(kind==='chemistryProfiles')assert(validReviewProfileKey(entry.id,entry),'备份中的学习范围与学科不匹配');
      const {_revision,...record}=entry;
      statements.push(sql.bind(kind,entry.id,JSON.stringify(record),crypto.randomUUID()));
    }
  }
  let inserted=0;
  for(let offset=0;offset<statements.length;offset+=50) {
    const results=await db.batch(statements.slice(offset,offset+50));
    inserted+=results.reduce((sum,r)=>sum+(r.meta.changes||0),0);
  }
  return {inserted,skipped:statements.length-inserted};
}
const mcpProperties = {
 tasks:{date:{type:'string'},subject:{type:'string'},title:{type:'string'},minutes:{type:'number'},done:{type:'boolean'},outcome:{type:'string'}},
 errors:{date:{type:'string'},subject:{type:'string'},topic:{type:'string'},cause:{type:'string'},source:{type:'string'},reason:{type:'string'},solution:{type:'string'},fixed:{type:'boolean'}},
 scores:{date:{type:'string'},subject:{type:'string'},title:{type:'string'},score:{type:'number'},max:{type:'number'}},
 words:{title:{type:'string'},due:{type:'string'},content:{type:'string'}},
 reviews:{good:{type:'string'},problem:{type:'string'},next:{type:'string'}},
 notes:{title:{type:'string'},content:{type:'string'},link:{type:'string'}},
 advice:{date:{type:'string'},title:{type:'string'},text:{type:'string'}}
};
const recordSchema={type:'object',properties:{sandbox:{type:'boolean',description:'为 true 时仅写入隔离验收档案。'},kind:{type:'string',enum:Object.keys(mcpProperties)},id:{type:'string',description:'稳定的唯一请求编号。周复盘使用该周周一的 YYYY-MM-DD。'},value:{type:'object',properties:Object.assign({},...Object.values(mcpProperties))}},required:['kind','id','value']};
const mcpTools=[
 {name:'read_study_profile',description:'读取复读目标、成绩趋势、任务完成、错题、词汇和复盘概况。',inputSchema:{type:'object',properties:{}},annotations:{readOnlyHint:true}},
 {name:'list_study_records',description:'按类别读取真实学习档案，支持日期区间和分页。',inputSchema:{type:'object',properties:{sandbox:{type:'boolean'},kind:{type:'string',enum:Object.keys(mcpProperties)},from:{type:'string'},to:{type:'string'},limit:{type:'integer'},offset:{type:'integer'}},required:['kind']},annotations:{readOnlyHint:true}},
 {name:'add_study_record',description:'新增一条学习记录。同一编号已存在时跳过，禁止覆盖和删除。新增词汇组可给出下次复习日期。',inputSchema:recordSchema,annotations:{destructiveHint:false,idempotentHint:true,openWorldHint:false}},
 {name:'read_inbox_reminders',description:'读取今天需要提醒的紧急待办和周六分类清单。只读。',inputSchema:{type:'object',properties:{}},annotations:{readOnlyHint:true}},
 ...queueToolDefinitions()
];
async function mcp(request,db) {
  const packet=await bodyOf(request);
  const reply=result=>json({jsonrpc:'2.0',id:packet.id??null,result});
  if(packet.method==='server/discover') return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(packet.method==='initialize') return reply({protocolVersion:packet.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'Sisyphus',version:'2.0'}});
  if(packet.method==='notifications/initialized') return new Response(null,{status:202});
  if(packet.method==='tools/list') return reply({tools:mcpTools});
  if(packet.method!=='tools/call') return json({jsonrpc:'2.0',id:packet.id??null,error:{code:-32601,message:'Method not found'}});
  const result=(data,isError=false)=>reply({content:[{type:'text',text:JSON.stringify(data)}],isError});
  const args=packet.params?.arguments??{};
  try {
    assert(userVisible(request),'需要站点所有者的 ChatGPT 身份',403);
    if(packet.params.name==='read_inbox_reminders') {
      const {results}=await db.prepare("SELECT value FROM study_records WHERE kind='inbox'").all();
      return result(inboxQueue(results.map(x=>JSON.parse(x.value))));
    }
    if(packet.params.name==='read_study_profile') return result({goal:await setting(db,'goal',600),...summaryOf(await readRecords(db))});
    if(packet.params.name==='list_study_records') {
      assert(Object.hasOwn(mcpProperties,args.kind),'学习类别无效');
      for(const date of [args.from,args.to]) if(date!==undefined) assert(dateValid(date),'日期格式无效');
      const entries=args.sandbox===true ? (await db.prepare('SELECT id,value FROM study_qa_records WHERE kind=?').bind(args.kind).all()).results.map(x=>({...JSON.parse(x.value),id:x.id})) : (await readRecords(db))[args.kind];
      const rows=entries.filter(x=>{
        const date=x.date||x.due||(args.kind==='reviews'?x.id:'');
        return (!args.from||date>=args.from)&&(!args.to||date<=args.to);
      }).sort((a,b)=>String(b.date||b.due||b.id).localeCompare(String(a.date||a.due||a.id)));
      const offset=Math.max(0,Math.floor(Number(args.offset)||0));
      return result({total:rows.length,offset,records:rows.slice(offset,offset+Math.max(1,Math.min(20,Math.floor(Number(args.limit)||10))))});
    }
    if(packet.params.name==='add_study_record') {
      assert(Object.hasOwn(mcpProperties,args.kind),'学习类别无效');
      assert(args.value&&typeof args.value==='object'&&!Array.isArray(args.value),'学习记录格式无效');
      if(args.kind==='reviews') assert(dateValid(args.id)&&new Date(args.id).getUTCDay()===1,'周复盘编号必须是该周周一');
      const value=Object.fromEntries(Object.entries(mcpProperties[args.kind]).filter(([key])=>Object.hasOwn(args.value,key)).map(([key,spec])=>{
        const entry=args.value[key];
        assert(typeof entry===spec.type,'学习记录字段格式无效');
        return [key,entry];
      }));
      if(args.sandbox===true) {
        assert(idValid(args.id),'记录编号无效');
        validateRecord(args.kind,value);
        const inserted=await db.prepare('INSERT INTO study_qa_records(kind,id,value) VALUES(?,?,?) ON CONFLICT(kind,id) DO NOTHING').bind(args.kind,args.id,JSON.stringify(value)).run();
        return result({id:args.id,changed:Boolean(inserted.meta.changes),sandbox:true});
      }
      return result(await writeRecord(db,args.kind,args.id,value,{addOnly:true}));
    }
    if(packet.params.name==='submit_study_queue_test') return result(await queueCreate(db,args,{sandbox:true}));
    if(packet.params.name==='list_study_queue') return result({tasks:await queueList(db,args.sandbox===true)});
    if(packet.params.name==='claim_study_queue_task') return result(await queueClaim(db,args));
    if(packet.params.name==='finish_study_queue_task') return result(await queueFinish(db,args));
    throw new StudyError('工具不存在');
  } catch(error) {
    return result({error:error instanceof StudyError?error.message:'学习档案操作失败'},true);
  }
}
