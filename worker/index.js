const page = /* PAGE */ null;
export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    const path=url.pathname;
    if(request.method==='GET') {
      const asset=pwaResponse(path,env);
      if(asset)return asset;
    }
    if(path==='/'&&request.method==='GET') {
      let initial = 'null';
      if (userVisible(request)) {
        try {
          const snapshot = JSON.stringify(await readRecords(env.DB,{withRevision:true}));
          initial = snapshot.replaceAll('<', '\\u003c');
        } catch {
          // The client can retry through the records endpoint.
        }
      }
      const html = page.replace('data-email-login="off"','data-email-login="'+(env.STUDY_EMAIL_LOGIN?'on':'off')+'"').replace('/* INITIAL_RECORDS */', () => initial)
        .replace('data-preview-assets="off"','data-preview-assets="'+(env.STUDY_PREVIEW_ASSETS==='on'?'on':'off')+'"')
        .replace('data-pdf-preview="off"', 'data-pdf-preview="'+(env.STUDY_PDF_PREVIEW===true?'on':'off')+'"');
      return new Response(html,{headers:{
        'Content-Type':'text/html; charset=utf-8',
        'Cache-Control':'no-store',
        'Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; worker-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
      }});
    }
    try {
      const db=env.DB;
      const method=request.method;
      if(env.STUDY_AI_DISABLED==='on'&&['/api/assistant','/api/study-tutor','/api/probe'].includes(path))return json({error:'隔离环境已停用真实模型'},503);
      if(path==='/api/capture-photo'&&method==='GET') {
        assert(userVisible(request),'请登录站点后查看题图',403);
        return await capturePhoto(db,url.searchParams.get('id'));
      }
      if(path==='/api/book-cover')return await bookCover(request,url,db);
      if(path==='/api/paper-files') return await studyFiles(request,url,env);
      if(path==='/mcp'&&method==='POST') return await mcp(request,db);
      // This diagnostic reaches public provider endpoints without keys or learning data.
      if(path==='/api/probe'&&method==='GET') return json(await connectionProbe(env));
      if(path==='/api/records'&&method==='GET') return json(await readRecords(db,{withRevision:true}));
      if(path==='/api/profile'&&method==='GET') return json({goal:await setting(db,'goal',600)});
      if(path==='/api/queue'&&method==='GET') {
        assert(userVisible(request),'请登录站点后查看队列',403);
        return json({tasks:await queueList(db,false),chatgptPaused:await setting(db,'chatgptPaused',false),remaining:null});
      }
      if(path==='/api/models'&&method==='GET') {
        assert(userVisible(request),'请登录站点后管理模型',403);
        return json(await modelStatus(env));
      }
      if(path==='/api/backup'&&method==='GET') {
        assert(userVisible(request),'请登录站点后下载备份',403);
        return json({format:'study-desk-1',created:new Date().toISOString(),goal:await setting(db,'goal',600),records:await readRecords(db)});
      }
      if(path==='/api/personal-jobs'&&method==='GET'){
        assert(userVisible(request),'请登录站点',403);
        return json((await db.prepare('SELECT id,target,kind,state,detail,updated FROM next_jobs ORDER BY updated DESC LIMIT 100').all()).results);
      }
      if(!path.startsWith('/api/')) return json({error:'页面不存在'},404);
      assert(method==='POST','请求方式无效',405);
      sameOrigin(request,url);
      assert(userVisible(request),'请登录站点后保存',403);
      const body=await bodyOf(request,path==='/api/restore'?backupLimit:path==='/api/assistant'?5900000:path==='/api/capture'?captureLimit+6000:120000);
      assert(body&&typeof body==='object'&&!Array.isArray(body),'请求格式无效');
      if(path==='/api/records') return json(await writeRecord(db,body.kind,body.id,body.value,{confirmDelete:body.confirmDelete===true,expectedRevision:body.expectedRevision}));
      if(path==='/api/personal-task')return json(await personalTask(db,body));
      if(path==='/api/personal-merge-back')return json(await undoPersonalSplit(db,body));
      if(path==='/api/personal-split')return json(await splitPersonalTask(db,body));
      if(path==='/api/personal-jobs')return json(await submitPersonalJob(env,body));
      if(path==='/api/capture') return json(await saveCapture(env,body));
      if(path==='/api/file-inbox') return json(await fileInbox(db,body));
      if(path==='/api/quick-todo') {
        assert(idValid(body.id),'记录编号无效');
        const value=quickTodo(body.text);
        const result=await writeRecord(db,'inbox',body.id,value,{addOnly:true});
        if(result.changed)return json({...value,id:body.id,_revision:result.revision});
        const current=await db.prepare("SELECT value,revision FROM study_records WHERE kind='inbox' AND id=?").bind(body.id).first();
        assert(current,'记录已被另一端移除，请重新录入。',409);
        const saved=JSON.parse(current.value);
        assert(saved.title===value.title,'草稿已改动，请重新提交。',409);
        return json({...saved,id:body.id,_revision:current.revision});
      }
      if(path==='/api/profile') return json(await updateProfile(db,body));
      if(path==='/api/queue') {
        if(env.STUDY_AI_DISABLED==='on'&&(body.route==='economy'||body.action==='retry'))return json({error:'隔离环境已停用真实模型'},503);
        if(body.action==='cancel') return json(await queueCancel(db,body.id));
        if(body.action==='pause') {
          await settingsWrite(db,'chatgptPaused',body.paused===true);
          return json({ok:true});
        }
        if(body.action!=='retry'&&body.route==='economy') assert(body.confirmExternal===true,'请确认将题目和已选档案发送给 DeepSeek 或通义千问',403);
        const result=body.action==='retry'?await queueRetry(db,body.id):await queueCreate(db,body);
        if(result.route==='economy') {
          const work=runEconomyTask(env,result.id);
          if(ctx?.waitUntil)ctx.waitUntil(work);
          else await work;
        }
        return json(result);
      }
      if(path==='/api/models'){
        if(env.STUDY_AI_DISABLED==='on')return json({error:'隔离环境已停用真实模型配置'},503);
        return json(await configure(env,body));
      }
      if(path==='/api/assistant') return json(await runAssistant(env,body));
      if(path==='/api/study-tutor') {
        assert(Object.hasOwn(reviewSubjects,body.subject)&&['deepseek','qwen'].includes(body.provider)
          &&['guided','direct'].includes(body.style),'请选择学科、已配置的导师及答疑方式');
        const question=short(body.message,4000);
        assert(question,'请填写化学问题');
        const card=body.card?chemistryCards.get(body.card):null;
        assert(!body.card||(card&&chemistryTopics.get(card.topic).subject===body.subject),'题卡与当前学科不匹配');
        const guidance=body.style==='guided'
          ? '先判断学生卡在哪一步。每次只给一个可以继续尝试的提示，不要直接给完整答案，除非学生明确要求。'
          : '用该学科的常用术语回答，给出关键依据和必要推导。有歧义就先确认条件。';
        const context=card?'\n当前练习：'+chemistryTopics.get(card.topic).name+'\n'+[card.context,card.question,card.options.join(' / ')].filter(Boolean).join('\n'):'';
        return json(await runAssistant(env,{consent:body.consent,operation:'single',provider:body.provider,focus:'routine',
          message:'你是'+reviewSubjects[body.subject]+'学习导师。'+guidance+context+'\n学生的问题：'+question,history:body.history},{economyOnly:true}));
      }
      if(path==='/api/restore') return json(await restore(db,body));
      return json({error:'页面不存在'},404);
    } catch(error) {
      if(error instanceof StudyError) return json({error:error.message},error.status);
      console.error(error?.name||'Site runtime error');
      return json({error:'暂时无法完成操作，请重试'},503);
    }
  }
};
