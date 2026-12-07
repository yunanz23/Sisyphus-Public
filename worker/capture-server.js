const captureLimit=640000;
const capturesLookup="SELECT value,revision FROM study_records WHERE kind='inbox' AND id=?";
const captureRecordInsert='INSERT INTO study_records(kind,id,value,revision) VALUES(?,?,?,?) ON CONFLICT(kind,id) DO NOTHING';
const captureStatus={error:'已转错题',task:'已转待办',archive:'已归档'};
async function saveCapture(env,body) {
  assert(idValid(body.id),'记录编号无效');
  if(body.image!==undefined) {
    assert(typeof body.image==='string'&&body.image.length<=captureLimit&&
      /^[A-Za-z0-9+/]+={0,2}$/.test(body.image),'题图格式或大小无效');
    let bytes='';
    try {bytes=atob(body.image);} catch {}
    assert(bytes.startsWith('\xff\xd8\xff')&&bytes.endsWith('\xff\xd9'),'题图应为 JPEG');
  }
  const text=short(body.text);
  assert(text||body.image,'请写一句话或拍一张题图');
  const date=dateValid(body.date)&&body.date<=chinaDate()?body.date:chinaDate();
  const item={...quickTodo(text||'题图',date),date,originalText:text,photo:Boolean(body.image),capture:true};
  const db=env.DB;
  const revision=crypto.randomUUID();
  const ops=[db.prepare(captureRecordInsert).bind('inbox',body.id,JSON.stringify(item),revision)];
  if(body.image)ops.push(db.prepare("INSERT INTO capture_photos(id,jpeg) SELECT id,? FROM study_records WHERE kind='inbox' AND id=? AND revision=?").bind(body.image,body.id,revision));
  const [result]=await db.batch(ops);
  if(result.meta.changes)return {...item,id:body.id,_revision:revision};
  const old=await db.prepare(capturesLookup).bind(body.id).first();
  const saved=old&&JSON.parse(old.value);
  const oldImage=body.image&&await db.prepare('SELECT jpeg FROM capture_photos WHERE id=?').bind(body.id).first();
  assert(saved?.capture&&saved.originalText===text&&saved.photo===Boolean(body.image)&&(!body.image||oldImage?.jpeg===body.image),'编号冲突，原稿已保留在本机。',409);
  return {...saved,id:body.id,_revision:old.revision};
}
async function capturePhoto(db,id) {
  assert(idValid(id),'图片编号无效');
  const row=await db.prepare('SELECT jpeg FROM capture_photos WHERE id=?').bind(id).first();
  assert(row,'照片不存在',404);
  return new Response(Uint8Array.from(atob(row.jpeg),c=>c.charCodeAt(0)),{headers:{
    'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }});
}
async function fileInbox(db,body) {
  const {id,action,expectedRevision}=body;
  assert(idValid(id)&&Object.hasOwn(captureStatus,action)&&idValid(expectedRevision),'收件箱处理参数无效');
  const row=await db.prepare(capturesLookup).bind(id).first();
  assert(row,'信件不存在',404);
  const source=JSON.parse(row.value);
  if(source.disposition===action)return {ok:true};
  assert(!source.disposition&&row.revision===expectedRevision,'信件已更新，请刷新后查看。',409);
  const kind={error:'errors',task:'tasks'}[action];
  const subject=source.subject||'其他',date=chinaDate();
  const original=source.originalText??source.title;
  const draft=source.ocrDraft;
  const corrected=draft?.confirmed?[draft.question,draft.formulas,draft.figure].filter(Boolean).join('\n'):original;
  const target=action==='error'
    ?{date,subject,topic:source.title,cause:'其他',fixed:false,source:corrected,...(source.photo?{capturePhotoId:id}:{})}
    :{date,subject,title:source.title,done:false,outcome:'',inboxId:id};
  const next={...source,done:true,disposition:action,processed:date};
  validateRecord('inbox',next);
  const revision=crypto.randomUUID();
  const exclude=kind?' AND NOT EXISTS(SELECT 1 FROM study_records WHERE kind=? AND id=?)':'';
  const args=kind?[kind,id]:[];
  const ops=[db.prepare("UPDATE study_records SET value=?,revision=? WHERE kind='inbox' AND id=? AND revision=?"+exclude)
    .bind(JSON.stringify(next),revision,id,expectedRevision,...args)];
  if(kind) {
    validateRecord(kind,target);
    ops.push(db.prepare("INSERT INTO study_records(kind,id,value,revision) SELECT ?,id,?,? FROM study_records WHERE kind='inbox' AND id=? AND revision=?")
      .bind(kind,JSON.stringify(target),crypto.randomUUID(),id,revision));
  }
  const [updated]=await db.batch(ops);
  assert(updated.meta.changes,'信件或关联记录已更新，请刷新后查看。',409);
  return {ok:true};
}
