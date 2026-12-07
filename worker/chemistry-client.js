const makeTutor=()=>({card:null,draft:'',history:[],provider:'',style:'guided',consent:false,busy:false,error:''});
const chemistryView={screen:'overview',subject:'chemistry',draft:null,session:null,message:'',
  tutors:Object.fromEntries(Object.keys(reviewSubjects).map(id=>[id,makeTutor()]))};
const chemP=(subject=chemistryView.subject)=>records.chemistryProfiles?.find(item=>item.id===reviewProfileId(subject));
const chemA=()=>records.chemistryAttempts||[];
const subjectName=()=>reviewSubjects[chemistryView.subject];
const currentTutor=()=>chemistryView.tutors[chemistryView.subject];
const subjectModes=()=>{
  const topic=chemistryView.subject;
  return Object.entries(chemistryModes).filter(([id])=>chemistryBank.some(card=>
    chemistryTopics.get(card.topic).subject===topic&&card.modes.includes(id)));
};
const modeLabel=(id,label)=>(chemistryView.subject!=='chemistry'
  ? ({principles:'原理与应用',structure:'结构与表示'})[id] : '')||label;
const modeDescription=(id,desc)=>chemistryView.subject!=='chemistry'
  ? ({principles:'围绕该科的关键原理与应用',structure:'练习结构分析和关系表达'})[id]||desc
  : desc;
const chemistryButton=(title,command,style='',value='')=>'<button type="button" class="'+style
  +'" data-chem="'+command+'" data-chem-value="'+esc(value)+'">'+esc(title)+'</button>';
const chemCheck=(label,id,checked,group)=>'<label class="chem-check"><input type="checkbox" class="check" data-chem-'+group
  +'="'+esc(id)+'" '+(checked?'checked':'')+'><span>'+esc(label)+'</span></label>';
const chemStatus=()=>chemistryView.message?'<p role="status" class="chem-message">'+esc(chemistryView.message)+'</p>':'';
const chemNav=screen=>{chemistryView.screen=screen;chemistryView.message='';render();window.scrollTo(0,0);};
const chemBack=()=>chemistryButton(chemistryView.session?.mixed?'学科复习总览':'复习概览',
  chemistryView.session?.mixed?'overview':'home');

function chemistryPage(){
  const {screen,draft,session}=chemistryView;
  if(screen==='overview')return reviewOverview();
  const profile=chemP();
  if(screen==='profile'&&draft)return chemistryProfilePage(draft);
  if(screen==='practice'&&session)return chemistryPracticePage(session);
  if(screen==='tutor')return chemistryTutorPage();
  if(screen==='types'&&profile)return chemistryTypesPage(profile);
  return chemistryHome(profile);
}
function reviewSubjectStats(){
  const today=chinaDate();
  return Object.entries(reviewSubjects).map(([id,label])=>{
    const profile=chemP(id);
    const cards=profile?activeChemistryCards(profile):[];
    const queue=profile?chemistryQueue(cards,profile,chemA(),today,shift):null;
    return {id,label,profile,queue,cards};
  });
}
function combinedReview(stats){
  const queues=stats.map(row=>row.queue?.list||[]);
  return Array.from({length:Math.max(...queues.map(queue=>queue.length))},(_,index)=>
    queues.flatMap(queue=>queue[index]?[queue[index]]:[])).flat();
}
function reviewOverview(){
  const subjectStats=reviewSubjectStats();
  const combined=combinedReview(subjectStats);
  const sum=key=>subjectStats.reduce((n,row)=>n+(row.queue?.[key]??0),0);
  return top('学科复习','设置各科已学范围，按自己的进度复习。')
    +panel('今日总览','<div class="chem-metrics"><div><strong>'+subjectStats.filter(row=>row.profile).length
      +' / 6</strong><span>已建学习档案</span></div><div><strong>'+sum('completed')+'</strong><span>今日已做</span></div>'
      +'<div><strong>'+subjectStats.reduce((n,row)=>n+(row.queue?.list.length||0),0)+'</strong><span>今日可做</span></div>'
      +'<div><strong>'+sum('learned')+'</strong><span>已练卡片</span></div></div>'
      +(combined.length?'<div class="chem-actions">'+chemistryButton('开始跨科复习 · '+combined.length+' 题','combined-review','primary')+'</div>':''))
    +panel('选择学科','<div class="chem-modes">'+subjectStats.map(({id,label,profile,queue,cards})=>
      '<button class="chem-mode" type="button" data-chem="subject" data-chem-value="'+id+'"><strong>'+label+'</strong>'
      +'<span>'+(queue?queue.list.length+' 题待做':'设置档案')+'</span><small>'
      +(profile?esc(profile.grade)+' · 范围内 '+cards.length+' 题':'选择学过的知识点，开始复习')+'</small></button>').join('')+'</div>');
}

function chemistryHome(profile){
  const title=subjectName()+'复习';
  const goBack=chemistryButton('全部学科','overview');
  if(!profile)return top(title,'定好已学范围，再开始刷题。',goBack)+panel('学习档案',
    '<div class="chem-start"><div><p>先确认年级和学过的章节，再按知识点出题。</p>'
    +'<p class="muted">诊断可跳过。完成练习后，到期的题会排在新题前。</p></div>'
    +chemistryButton('设置我的学习范围','profile','primary')+'</div>')
    +panel('学习导师','<p>可以直接提问，也可以让导师一次只给一个提示。</p>',chemistryButton('打开导师','tutor'));
  const active=activeChemistryCards(profile), queue=chemistryQueue(active,profile,chemA(),chinaDate(),shift);
  const weak=chemistryWeakTopics(active,chemA(),shift);
  const selected=profile.learned.filter(id=>chemistryTopics.get(id)?.band===profile.band);
  const diagnosis=({pending:'待诊断',skipped:'已跳过诊断',complete:'已完成诊断'})[profile.diagnosis];
  const study=queue.list.length?chemistryButton('开始今日复习 · '+queue.list.length+' 题','review','primary')
    :'<p class="muted">'+(selected.length?'当前题型下没有待做卡片，可切换题型或做专项。':'请先勾选已学知识点。')+'</p>';
  return top(title,esc(profile.grade)+' · '+selected.length+' 个已学知识点',
    '<div class="actions">'+goBack+chemistryButton('学习档案','profile')+'</div>')
    +'<div class="chem-layout"><div>'+panel('今日复习',
      '<div class="chem-metrics"><div><strong>'+queue.list.length+'</strong><span>本轮可做</span></div>'
      +'<div><strong>'+queue.due.length+'</strong><span>到期</span></div>'
      +'<div><strong>'+queue.fresh.length+'</strong><span>未练</span></div>'
      +'<div><strong>'+queue.completed+'</strong><span>今日已做</span></div></div>'
      +'<label class="chem-progress">已复习 '+queue.learned+' / '+active.length+' 张'
      +'<progress value="'+queue.learned+'" max="'+Math.max(1,active.length)+'"></progress></label>'
      +'<p class="small-print">今日最新自评「记得」 '+queue.remembered+' 题 · 每日目标 '+profile.daily+' 题</p>'
      +'<div class="chem-actions">'+study+chemistryButton('调整题型与题量','types')+'</div>')
    +panel('专项练习','<div class="chem-modes">'+subjectModes().map(([id,[label,desc]])=>{
      const count=active.filter(card=>card.modes.includes(id)).length;
      return '<button type="button" class="chem-mode" data-chem="category" data-chem-value="'+id+'" '+(count?'':'disabled')+'>'
        +'<strong>'+modeLabel(id,label)+'</strong><span>'+count+' 题</span><small>'
        +modeDescription(id,desc)+'</small></button>';
    }).join('')+'</div>')+'</div><div>'
    +panel('学情诊断','<p>'+diagnosis+'</p>'
      +'<p class="small-print">诊断只抽查已学知识。未测知识点保留待测状态。</p>'
      +'<div class="chem-actions">'+chemistryButton(profile.diagnosis==='complete'?'再做一次诊断':'开始诊断','diagnose','',String(active.length))+'</div>')
    +panel('优先复习的知识点',weak.length?'<div class="chem-weak">'+weak.map(([id,n])=>
      chemistryButton(chemistryTopics.get(id).name+' · '+n+' 题待巩固','topic','',id)).join('')+'</div>'
      :empty('有答错或自评模糊的题后，这里会显示对应知识点。'))
    +panel('学习导师','<p>问概念、追问解析或获取一步提示。</p>'
      +'<div class="chem-actions">'+chemistryButton('打开导师','tutor')+'</div>')+'</div></div>'+chemStatus();
}

function chemistryProfilePage(profile){
  const select=(group,buttons)=>buttons.map(([id,label])=>
    '<button type="button" class="chem-select" data-chem="'+group+'" data-chem-value="'+esc(id)
    +'" aria-pressed="'+(profile[group]===id)+'">'+esc(label)+'</button>').join('');
  const visible=chemistryChapters.filter(chapter=>chapter.band===profile.band&&chapter.subject===chemistryView.subject);
  const count=profile.learned.filter(id=>chemistryTopics.get(id)?.band===profile.band).length;
  return top(subjectName()+'学习档案','按实际进度勾选学过的内容。',chemBack())
    +panel('学段与年级','<div class="chem-actions">'+select('band',[['junior','初中'],['senior','高中']])+'</div>'
      +'<div class="chem-actions">'+select('grade',chemistryGrades[profile.band].map(g=>[g,g]))+'</div>')
    +panel('已学知识点','<p class="muted">已学但不熟悉也可勾选。未勾选的内容不会进入诊断或复习。</p>'
      +'<p class="chem-count" id="chem-count">'+count+' 个已选</p>'
      +'<div class="chem-chapters">'+visible.map(chapter=>'<fieldset><legend>'+chapter.name+'</legend>'
        +'<div class="chem-checks">'+chapter.topics.map(([id,title])=>chemCheck(title,id,profile.learned.includes(id),'learned')).join('')
        +'</div></fieldset>').join('')+'</div>',chemistryButton('全选当前学段','all'))
    +'<div class="chem-actions chem-bottom">'+chemistryButton('保存并开始诊断','save-diagnose','primary')
    +chemistryButton(profile.diagnosis==='pending'?'保存并跳过诊断':'保存档案','save-profile')+'</div>'+chemStatus();
}

function chemistryTypesPage(profile){
  const draft=chemistryView.draft;
  const cards=activeChemistryCards(profile);
  return top('安排复习','题量用于每日队列，专项可单独做。',chemBack())+panel('每日题量与题型',
    '<label class="chem-limit">每日题量<select data-chem-size>'+[5,10,15,20,30].map(n=>option(String(n),n+' 题',String(draft.daily))).join('')
    +'</select></label><div class="chem-checks">'+subjectModes().map(([id,[title]])=>
      chemCheck(modeLabel(id,title)+' · '+cards.filter(c=>c.modes.includes(id)).length+' 题',id,draft.modes.includes(id),'mode')).join('')
    +'</div><div class="chem-actions">'+chemistryButton('保存复习设置','save-types','primary')+'</div>')+chemStatus();
}

function chemistryPracticePage(session){
  const card=session.cards[session.index];
  const diagnosis=session.mode==='diagnosis';
  if(!card){
    const marked=session.results.filter(result=>result==='remembered').length;
    return top(diagnosis?'学情诊断结果':'练习完成',marked+' / '+session.results.length+' 题记得或答对',chemBack())
      +panel('本轮结果','<p class="chem-result">'+session.results.length+' 题已保存。</p>'
        +'<p class="small-print">'+(diagnosis?'结果用于发现要复习的知识点。':'到期时间已按每张卡的结果更新。')+'</p>'
        +'<div class="chem-actions">'+(diagnosis?(chemP().diagnosis==='complete'?chemBack():chemistryButton('保存诊断结果','finish','primary')):chemBack())
        +'</div>')+chemStatus();
  }
  const topic=chemistryTopics.get(card.topic);
  const reveal=session.revealed, choice=card.options.length>0;
  const line=diagnosis?'范围内抽测':session.mixed?session.title:session.mode==='review'?'每日队列':session.title;
  return top(line,'第 '+(session.index+1)+' / '+session.cards.length+' 题',chemBack())
    +'<div class="chem-work">'+panel(esc((session.mixed?reviewSubjects[topic.subject]+' · ':'')+topic.name),
      '<progress value="'+session.index+'" max="'+session.cards.length+'" aria-label="本轮练习进度"></progress>'
      +'<p class="small-print">'+(card.source?esc(card.source):'<em lang="en" class="brand-name">Sisyphus</em> 原创练习')+'</p>'
      +(card.context?'<div class="chem-context"><strong>原题情境</strong><p>'+esc(card.context)+'</p></div>':'')
      +'<p class="chem-question">'+esc(card.question)+'</p>'
      +(choice?'<fieldset class="chem-options"><legend>选择一个答案</legend>'+card.options.map((text,index)=>{
        const letter='ABCD'[index];
        return '<label class="chem-answer"><input type="radio" name="chem-choice" value="'+letter+'" '
          +(session.response===letter?'checked ':'')+(reveal?'disabled':'')+'><span><b>'+letter+'</b> '+esc(text)+'</span></label>';
      }).join('')+'</fieldset>':'<label>你的作答（可选）<textarea maxlength="1200" data-chem-response '
        +(reveal?'readonly':'')+' placeholder="也可以先在纸上做">'+esc(session.response)+'</textarea></label>')
      +(reveal?'<div class="chem-explanation"><strong>'+esc(choice?'正确答案 '+card.answer:'参考答案')+'</strong>'
        +(choice?'':'<p>'+esc(card.answer)+'</p>')+'<p>'+esc(card.explanation)+'</p></div>':'')
      +'<div class="chem-actions">'
      +(reveal?(choice?chemistryButton('下一题','record-answer','primary',session.response===card.answer?'remembered':'retry')
        :[['记得','remembered'],['有点模糊','uncertain'],['再练一次','retry']].map(([label,id])=>chemistryButton(label,'record-answer',id==='remembered'?'primary':'',id)).join(''))
        :chemistryButton(choice?'提交选项':'查看答案','reveal','primary'))
      +chemistryButton('用这题问导师','tutor','',card.id)+'</div>'+chemStatus())+'</div>';
}

function chemistryTutorPage(){
  const tutor=currentTutor();
  const card=chemistryCards.get(tutor.card);
  const available=['deepseek','qwen'].filter(id=>{
    const model=modelData?.models?.[id];
    return model?.enabled&&model.hasKey&&model.verified;
  });
  const status=!modelData?'正在读取模型连接状态。':!available.length?'请先在「模型与费用」连接 DeepSeek 或通义千问。'
    :modelData.budget?.api===0?'API 预算为 0 元。已连接模型仍需可用预算才能发送。':'可以发送文字问题和选中的题卡。';
  const topic=card?chemistryTopics.get(card.topic)?.name:null;
  const topicName=topic||[...chemistryTopics.values()].find(x=>x.subject===chemistryView.subject&&x.band==='senior')?.name;
  const prompts=[
    ['解释概念','请用一个简单例子解释'+topicName+'。'],
    ['给我第一步提示',card?'我还没想清楚这道题从哪里入手，请给第一步提示。':'请给我一道'+topicName+'的练习，然后只提示第一步。'],
    ['抽查知识点','请先问我一道关于'+topicName+'的题，等我答完。']
  ];
  return top(subjectName()+'导师','支持自由追问和按步提示。',chemistryButton(chemistryView.session?'回到练习':'复习概览',chemistryView.session?'back-practice':'home'))
    +panel('在线状态','<p>'+esc(status)+'</p><div class="chem-actions">'
      +chemistryButton('刷新状态','refresh-models')+btn('模型与费用','page','models')+'</div>')
    +panel('提问与追问',(card?'<div class="chem-context"><strong>已选题卡</strong><p>'+esc(card.question)+'</p>'
      +chemistryButton('取消携带题卡','detach')+'</div>':'')
      +'<div class="chem-actions">'+prompts.map(([label,question])=>chemistryButton(label,'prompt','',question)).join('')+'</div>'
      +tutor.history.map(turn=>'<div class="bubble '+turn.role+'"><strong>'+ (turn.role==='user'?'我':'学习导师')+'</strong>'+esc(turn.text)
        +(turn.model?'<div class="ai-meta">'+esc(turn.model)+'</div>':'')+'</div>').join('')
      +'<form data-chem-tutor><div class="chem-tutor-settings"><label>答疑方式<select data-chem-tutor-style>'
      +option('guided','一步一步提示',tutor.style)+option('direct','直接解释',tutor.style)+'</select></label>'
      +(available.length?'<label>模型<select data-chem-provider>'
        +available.map(id=>option(id,modelData.models[id].label,tutor.provider||available[0])).join('')+'</select></label>':'')+'</div>'
      +'<label>这次想弄懂什么？<textarea data-chem-question maxlength="4000" required>'+esc(tutor.draft)+'</textarea></label>'
      +'<label class="chem-check"><input type="checkbox" class="check" data-chem-consent '+(tutor.consent?'checked':'')
      +'><span>同意将问题、当前对话和所选题卡发给所选模型</span></label>'
      +'<div class="chem-actions"><button type="submit" class="primary" '+(!available.length||tutor.busy||modelData.budget?.api===0?'disabled':'')+'>'
      +(tutor.busy?'回答中…':'发送问题')+'</button></div>'
      +'<p role="status" class="chem-message">'+esc(tutor.error)+'</p></form>');
}

function beginChemistry(mode,cards,title,mixed=false){
  if(!cards.length){
    chemistryView.message='当前没有可练题目。请先调整已学内容或题型。';
    render();return;
  }
  chemistryView.session={mode,cards,index:0,title,mixed,response:'',revealed:false,results:[],submission:null};
  chemNav('practice');
}

async function saveChemistryProfile(next){
  return save('chemistryProfiles',reviewProfileId(chemistryView.subject),next);
}

function chemistryDiagnosis(profile){
  const cards=activeChemistryCards(profile).filter(card=>card.options.length&&card.level===2);
  const history=chemistryHistory(chemA(),shift).latest;
  cards.sort((left,right)=>Number(history.has(left.id))-Number(history.has(right.id)));
  beginChemistry('diagnosis',cards.slice(0,8),'学情诊断');
}

document.addEventListener('change',event=>{
  if(view!=='chemistry')return;
  const field=event.target;
  const draft=chemistryView.draft, tutor=currentTutor();
  if(field.dataset.chemLearned){
    const id=field.dataset.chemLearned;
    draft.learned=field.checked?[...new Set([...draft.learned,id])]:draft.learned.filter(topic=>topic!==id);
    $('#chem-count').textContent=draft.learned.filter(topic=>chemistryTopics.get(topic)?.band===draft.band).length+' 个已选';
  }
  if(field.dataset.chemMode){
    const mode=field.dataset.chemMode;
    draft.modes=field.checked?[...new Set([...draft.modes,mode])]:draft.modes.filter(id=>id!==mode);
  }
  if(Object.hasOwn(field.dataset,'chemSize'))draft.daily=Number(field.value);
  if(field.name==='chem-choice')chemistryView.session.response=field.value;
  if(Object.hasOwn(field.dataset,'chemTutorStyle'))tutor.style=field.value;
  if(Object.hasOwn(field.dataset,'chemProvider')){tutor.provider=field.value;tutor.consent=false;render();}
  if(Object.hasOwn(field.dataset,'chemConsent'))tutor.consent=field.checked;
});

document.addEventListener('input',event=>{
  if(view!=='chemistry')return;
  const field=event.target;
  if(Object.hasOwn(field.dataset,'chemResponse'))chemistryView.session.response=field.value;
  if(Object.hasOwn(field.dataset,'chemQuestion'))currentTutor().draft=field.value;
});

document.addEventListener('submit',async event=>{
  if(!event.target.matches('[data-chem-tutor]'))return;
  event.preventDefault();
  const tutor=currentTutor(), message=tutor.draft.trim();
  if(tutor.busy||!message)return;
  if(!tutor.consent){tutor.error='请确认本次发送的范围。';render();return;}
  const provider=event.target.querySelector('[data-chem-provider]')?.value;
  tutor.busy=true;tutor.error='';render();
  try{
    const answer=await endpoint('study-tutor',{subject:chemistryView.subject,provider,card:tutor.card,message,style:tutor.style,
      consent:true,history:tutor.history.slice(-6).map(({role,text})=>({role,text}))});
    tutor.history.push({role:'user',text:message},{role:'assistant',text:answer.answer,model:answer.steps?.[0]?.provider});
    if(tutor.draft.trim()===message)tutor.draft='';
  }catch(error){tutor.error=error.message;}
  finally{tutor.busy=false;tutor.consent=false;render();}
});

document.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-chem]');
  if(!button||view!=='chemistry'||pending)return;
  const command=button.dataset.chem, value=button.dataset.chemValue;
  if(command==='overview'){chemistryView.session=null;chemNav('overview');return;}
  if(command==='subject'){chemistryView.subject=value;chemistryView.session=null;chemNav('home');return;}
  if(command==='combined-review'){beginChemistry('review',combinedReview(reviewSubjectStats()),'跨科复习',true);return;}
  const profile=chemP(), draft=chemistryView.draft, session=chemistryView.session, tutor=currentTutor();
  if(command==='home'){chemistryView.session=null;chemNav('home');}
  if(command==='profile'){chemistryView.draft=structuredClone(profile||defaultChemistryProfile());chemNav('profile');}
  if(command==='types'){chemistryView.draft=structuredClone(profile);chemNav('types');}
  if(command==='band'){
    draft.band=value;
    if(!chemistryGrades[value].includes(draft.grade))draft.grade=chemistryGrades[value].at(-1);
    render();
  }
  if(command==='grade'){draft.grade=value;render();}
  if(command==='all'){
    draft.learned=[...new Set([...draft.learned,...chemistryChapters.filter(chapter=>
      chapter.band===draft.band&&chapter.subject===chemistryView.subject).flatMap(chapter=>chapter.topics.map(([id])=>id))])];
    render();
  }
  if(['save-diagnose','save-profile','save-types'].includes(command)){
    if(!draft.modes.length){chemistryView.message='请至少选择一种题型。';render();return;}
    const changedBand=profile&&profile.band!==draft.band;
    const diagnosis=command==='save-diagnose'?'pending'
      : command==='save-profile'&&(draft.diagnosis==='pending'||changedBand)?'skipped':draft.diagnosis;
    if(await saveChemistryProfile({...draft,diagnosis})){
      chemNav('home');
      if(command==='save-diagnose')chemistryDiagnosis(chemP());
    }
  }
  if(command==='review'){
    beginChemistry('review',chemistryQueue(activeChemistryCards(profile),profile,chemA(),chinaDate(),shift).list,'今日复习');
  }
  if(command==='diagnose')chemistryDiagnosis(profile);
  if(command==='category'||command==='topic'){
    const cards=activeChemistryCards(profile).filter(card=>command==='topic'?card.topic===value:card.modes.includes(value));
    const title=command==='topic'?chemistryTopics.get(value).name:modeLabel(value,chemistryModes[value][0]);
    beginChemistry('practice',chemistryPracticeOrder(cards,value==='steps'||command==='topic').slice(0,profile.daily),title);
  }
  if(command==='reveal'){
    const card=session.cards[session.index];
    if(card.options.length&&!session.response){chemistryView.message='请选择一个答案后提交。';render();return;}
    session.revealed=true;chemistryView.message='';render();
  }
  if(command==='record-answer'){
    if(!session.revealed)return;
    if(!session.submission||session.submission.record.result!==value){
      session.submission={id:crypto.randomUUID(),record:{card:session.cards[session.index].id,mode:session.mode,
        result:value,date:chinaDate(),at:Date.now(),response:session.response.trim()}};
    }
    const {id,record}=session.submission;
    if(await save('chemistryAttempts',id,record)){
      session.results.push(value);session.index++;session.response='';session.revealed=false;session.submission=null;
      chemNav('practice');
    }
  }
  if(command==='finish'&&await saveChemistryProfile({...profile,diagnosis:'complete'}))chemNav('practice');
  if(command==='tutor'){
    if(value)chemistryView.subject=chemistryTopics.get(chemistryCards.get(value).topic).subject;
    const activeTutor=currentTutor();
    if(!activeTutor.busy){activeTutor.card=value||null;activeTutor.error='';activeTutor.consent=false;}
    chemNav('tutor');refreshModels();
  }
  if(command==='back-practice')chemNav('practice');
  if(command==='refresh-models')refreshModels();
  if(command==='prompt'&&!tutor.busy){tutor.draft=value;tutor.error='';render();$('[data-chem-question]')?.focus();}
  if(command==='detach'&&!tutor.busy){tutor.card=null;tutor.consent=false;render();}
});
