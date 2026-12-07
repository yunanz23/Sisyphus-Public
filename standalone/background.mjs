export function startStudyJobWorker(db,env,app){
  const mode=env.STUDY_BACKGROUND_MODE;
  if(mode!=='fixture'&&(mode!=='live'||env.STUDY_AI_DISABLED==='on'))return ()=>{};
  const update=db.prepare('UPDATE next_jobs SET state=?,detail=?,updated=? WHERE id=? AND state=?');
  const now=()=>new Date().toISOString();
  if(mode==='live')db.prepare("UPDATE next_jobs SET state='uncertain',detail=?,updated=? WHERE state='sending'").run('需核对供应商是否已收到，暂不重发',now());
  const get=db.prepare("SELECT value FROM study_records WHERE kind='inbox' AND id=?");
  let active=false;
  async function tick(){
    if(active)return;
    const row=db.prepare("SELECT id,target,kind FROM next_jobs WHERE state='pending' ORDER BY created,id LIMIT 1").get();
    if(!row)return;
    active=true;
    try{
      const source=get.get(row.target);
      if(!source){update.run('failed','原事项已不可用',now(),row.id,'pending');return;}
      const item=JSON.parse(source.value),text=item.originalText||item.title;
      if(mode==='fixture'){
        const detail=row.kind==='answer'||row.kind==='deepseek'?'隔离测试答复 · 已完成持久化链路验证'
          :row.kind==='ocr'?JSON.stringify({question:'隔离题目',formulas:'',figure:''})
          :JSON.stringify(text.split(/[。；;\n]+/).map(x=>x.trim()).filter(Boolean));
        update.run('done',detail,now(),row.id,'pending');
        return;
      }
      const provider=row.kind==='deepseek'?'deepseek':'qwen';
      const options=db.prepare("SELECT config FROM study_ai_models WHERE name=?").get(provider);
      if(!options){update.run('failed','模型配置缺失',now(),row.id,'pending');return;}
      const config=JSON.parse(options.config);
      if(provider==='qwen'&&config.model!=='qwen4-max'){
        update.run('failed','请配置 qwen4-max',now(),row.id,'pending');return;
      }
      if(!update.run('sending','',now(),row.id,'pending').changes)return;
      const origin=env.STUDY_ORIGIN;
      const request={operation:'single',provider,consent:true,message:text};
      if(row.kind==='split')request.message='仅按原文拆分事项，返回 JSON 数组。每项含 type、summary、fragment、date。type 限待办、解惑、了解、月计划、年计划。fragment 必须原样引自内容。date 只有明示年月日才写，否则留空。\n'+text;
      if(row.kind==='ocr'){
        request.message='仅识别图片中的题干、公式和图注。返回 JSON，对应键为 question、formulas、figure。拿不准请标出。';
        request.attachment={mime:'image/jpeg',data:db.prepare('SELECT jpeg FROM capture_photos WHERE id=?').get(row.target)?.jpeg};
      }
      if(row.kind==='answer'&&item.photo)request.message=[item.ocrDraft.question,item.ocrDraft.formulas,item.ocrDraft.figure].filter(Boolean).join('\n');
      const response=await app.fetch(new Request(origin+'/api/assistant',{method:'POST',
        headers:{origin,'Content-Type':'application/json','oai-authenticated-user-id':'isolated-job-worker'},
        body:JSON.stringify(request)}),env);
      if(!response.ok){
        const {error}=await response.json();
        update.run(response.status>=500?'uncertain':'failed',String(error||'模型请求暂不可用').slice(0,200),now(),row.id,'sending');
        return;
      }
      const data=await response.json();
      update.run('done',String(data.answer||'').slice(0,24000),now(),row.id,'sending');
    }catch{
      if(mode==='live')update.run('uncertain','请求结果待核对，暂不重发',now(),row.id,'sending');
      else update.run('failed','隔离处理失败',now(),row.id,'pending');
    }finally{active=false;}
  }
  const timer=setInterval(()=>void tick().catch(()=>{}),750);
  timer.unref();
  return ()=>clearInterval(timer);
}
