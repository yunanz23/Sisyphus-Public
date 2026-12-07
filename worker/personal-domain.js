const personalCategories=['待办','解惑','了解','月计划','年计划'];
function personalCategory(value){
  const legacy={'学习疑问':'解惑','兴趣探索':'了解'};
  return personalCategories.includes(value)?value:legacy[value]||'待办';
}
async function personalTask(db,body){
  const {id,done,expectedRevision}=body;
  assert(idValid(id)&&typeof done==='boolean'&&idValid(expectedRevision),'待办版本无效');
  const current=await db.prepare("SELECT value,revision FROM study_records WHERE kind='inbox' AND id=?").bind(id).first();
  assert(current,'待办不存在',404);
  const old=JSON.parse(current.value);
  if(old.done===done)return {...old,id,_revision:current.revision};
  const item={...old,done,completedAt:done?new Date().toISOString():''};
  const saved=await writeRecord(db,'inbox',id,item,{expectedRevision});
  return {...item,id,_revision:saved.revision};
}
async function splitPersonalTask(db,body){
  const {id,expectedRevision,pieces,jobId}=body;
  assert(idValid(id)&&idValid(expectedRevision),'拆分参数无效');
  let fragments=pieces;
  if(jobId!==undefined){
    assert(idValid(jobId),'后台拆分编号无效');
    const job=await db.prepare("SELECT detail FROM next_jobs WHERE id=? AND target=? AND kind='split' AND state='done'").bind(jobId,id).first();
    assert(job,'没有已完成的拆分建议',404);
    try{fragments=JSON.parse(job.detail.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));}
    catch{assert(false,'拆分建议格式无法确认，请手动拆分');}
  }
  assert(Array.isArray(fragments)&&fragments.length>=2&&fragments.length<=8,'至少需要两个有效片段');
  const row=await db.prepare("SELECT value,revision FROM study_records WHERE kind='inbox' AND id=?").bind(id).first();
  assert(row?.revision===expectedRevision,'待办已更新，请刷新',409);
  const parent=JSON.parse(row.value), original=parent.originalText??parent.title;
  assert(!parent.splitChildren,'已有拆分记录',409);
  const used=new Set();
  const children=fragments.map(piece=>{
    const proposal=jobId!==undefined&&piece&&typeof piece==='object'?piece:{fragment:piece};
    const text=short(proposal.fragment,500);
    assert(text&&original.includes(text)&&!used.has(text),'请使用互不重复的原文片段');
    used.add(text);
    const child=quickTodo(text);
    return [crypto.randomUUID(),{...child,title:short(proposal.summary,180)||text,
      category:personalCategory(proposal.type||child.category),
      originalText:original,sourceFragment:text,sourceId:id}];
  });
  const revision=crypto.randomUUID();
  const next={...parent,splitChildren:children.map(([key])=>key)};
  const update=db.prepare("UPDATE study_records SET value=?,revision=? WHERE kind='inbox' AND id=? AND revision=?").bind(JSON.stringify(next),revision,id,expectedRevision);
  const insert="INSERT INTO study_records(kind,id,value,revision) SELECT 'inbox',?,?,? FROM study_records WHERE kind='inbox' AND id=? AND revision=? ON CONFLICT(kind,id) DO NOTHING";
  const [result]=await db.batch([update,...children.map(([key,value])=>db.prepare(insert).bind(key,JSON.stringify(value),crypto.randomUUID(),id,revision))]);
  assert(result.meta.changes,'待办已更新，请刷新',409);
  return {ok:true};
}
async function submitPersonalJob(env,body){
  const {id,kind}=body;
  assert(idValid(id)&&['split','answer','ocr','deepseek'].includes(kind),'任务参数无效');
  const item=await env.DB.prepare("SELECT value FROM study_records WHERE kind='inbox' AND id=?").bind(id).first();
  assert(item,'待办不存在',404);
  const value=JSON.parse(item.value);
  const state=env.STUDY_BACKGROUND_MODE;
  assert(state==='fixture'||(state==='live'&&env.STUDY_AI_DISABLED!=='on'),'后台模型待验证额度和配置',503);
  if(state==='live'){
    assert(body.confirmExternal===true,'请确认向对应模型发送这一条事项',403);
  }
  if(kind==='ocr')assert(value.photo,'此事项没有题图');
  if(['answer','deepseek'].includes(kind)&&value.photo)assert(kind==='answer'&&value.ocrDraft?.confirmed,'请先校对题干、公式和图注');

  const now=new Date().toISOString(),jobId=kind+'-'+id;
  await env.DB.prepare("INSERT INTO next_jobs(id,target,kind,state,created,updated) VALUES(?,?,?,'pending',?,?) ON CONFLICT(target,kind) DO NOTHING")
    .bind(jobId,id,kind,now,now).run();
  if(kind==='split'&&typeof body.retryUpdated==='string'&&body.retryUpdated){
    await env.DB.prepare("UPDATE next_jobs SET state='pending',detail='',updated=? WHERE id=? AND updated=? AND state IN ('done','failed')")
      .bind(now,jobId,body.retryUpdated).run();
  }
  return await env.DB.prepare('SELECT id,state FROM next_jobs WHERE target=? AND kind=?').bind(id,kind).first();
}
async function undoPersonalSplit(db,body){
  const {id,expectedRevision}=body;
  assert(idValid(id)&&idValid(expectedRevision),'拆分编号无效');
  const get=db.prepare("SELECT value,revision FROM study_records WHERE kind='inbox' AND id=?");
  const row=await get.bind(id).first();
  assert(row?.revision===expectedRevision,'待办已更新，请刷新',409);
  const parent=JSON.parse(row.value);
  const children=parent.splitChildren;
  assert(Array.isArray(children)&&children.length>0&&children.every(idValid),'没有可以撤销的拆分',404);
  const targets=await Promise.all(children.map(child=>get.bind(child).first()));
  const revision=crypto.randomUUID(),restored={...parent};
  delete restored.splitChildren;
  const guard=targets.map((_,index)=>'EXISTS(SELECT 1 FROM study_records WHERE kind=\'inbox\' AND id=? AND revision=?)').join(' AND ');
  assert(targets.every(x=>x),'拆分内容已更新，请刷新',409);
  const update=db.prepare("UPDATE study_records SET value=?,revision=? WHERE kind='inbox' AND id=? AND revision=? AND "+guard)
    .bind(JSON.stringify(restored),revision,id,expectedRevision,...targets.flatMap((item,i)=>[children[i],item.revision]));
  const archive=db.prepare("UPDATE study_records SET value=?,revision=? WHERE kind='inbox' AND id=? AND EXISTS(SELECT 1 FROM study_records WHERE kind='inbox' AND id=? AND revision=?)");
  const [result]=await db.batch([update,...targets.map((row,i)=>archive.bind(
    JSON.stringify({...JSON.parse(row.value),mergedBack:true}),crypto.randomUUID(),children[i],id,revision))]);
  assert(result.meta.changes,'拆分内容已更新，请刷新',409);
  return {ok:true};
}
async function bookCover(request,url,db){
  assert(userVisible(request),'请登录站点',403);
  const id=url.searchParams.get('id');
  assert(idValid(id),'教辅编号无效');
  if(request.method==='GET'){
    const cover=await db.prepare("SELECT media,data FROM book_covers WHERE id=? AND EXISTS(SELECT 1 FROM study_records WHERE kind='books' AND id=?)").bind(id,id).first();
    assert(cover,'暂无封面',404);
    return new Response(Uint8Array.from(atob(cover.data),char=>char.charCodeAt(0)),{headers:{
      'Content-Type':cover.media,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
    }});
  }
  sameOrigin(request,url);
  const {media,data}=await bodyOf(request,1450000);
  assert(['image/jpeg','image/png','image/webp'].includes(media)&&typeof data==='string'&&data.length<=1400000&&/^[A-Za-z0-9+/]+={0,2}$/.test(data),'仅支持 1 MiB 以内的 JPEG、PNG 和 WebP');
  let head='';
  try{head=atob(data.slice(0,20));}catch{}
  assert(media==='image/jpeg'?head.startsWith('\xff\xd8\xff'):media==='image/png'?head.startsWith('\x89PNG\r\n\x1a\n'):head.startsWith('RIFF')&&head.slice(8,12)==='WEBP','图片格式不匹配');
  const current=await db.prepare("SELECT value,revision FROM study_records WHERE kind='books' AND id=?").bind(id).first();
  assert(current,'请先保存教辅',404);
  const row=JSON.parse(current.value),revision=crypto.randomUUID();
  delete row.coverCrop;
  delete row.coverSource;
  const update=db.prepare("UPDATE study_records SET value=?,revision=? WHERE kind='books' AND id=? AND revision=?")
    .bind(JSON.stringify({...row,hasCover:true}),revision,id,current.revision);
  const add=db.prepare("INSERT INTO book_covers(id,media,data) SELECT ?,?,? FROM study_records WHERE kind='books' AND id=? AND revision=? ON CONFLICT(id) DO UPDATE SET media=excluded.media,data=excluded.data")
    .bind(id,media,data,id,revision);
  const [stored]=await db.batch([update,add]);
  assert(stored.meta.changes,'教辅已更新，请刷新重试',409);
  return json({ok:true});
}
