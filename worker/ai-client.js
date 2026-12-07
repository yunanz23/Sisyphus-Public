let modelData, goal=600, turns=[], aiBusy=false, customProvider='', focusMode='routine', runMode='auto', draft='', attachFile, includeProfile=false, shareConsent=false, allowFallback=false;
const profileLabel='加入学习档案与目标';
const modelLabels={gemini:'Gemini · 主 Agent',deepseek:'DeepSeek · 日常答疑',gpt:'GPT · 深度推理',qwen:'通义千问 · 多模态备用'};
const modelOrder=['gemini','deepseek','gpt','qwen'];
const currency=value=>'¥'+Number(value||0).toFixed(4).replace(/(\.\d\d)00$/,'$1');
const option=(value,label,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>';
const checkbox=(id,text,checked=false)=>'<label class="inline-check"><input id="'+id+'" type="checkbox" '+(checked?'checked':'')+'><span>'+text+'</span></label>';
const action=(label,id,style='')=>'<button type="button" class="'+style+'" data-ui="'+id+'">'+label+'</button>';
const submit=label=>'<button type="submit" class="primary">'+label+'</button>';
const Mbyte=1024*1024;
async function endpoint(path,body) {
  const response=await fetch('/api/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'操作失败，请重试');
  return data;
}
function tell(message) { $('#status').textContent=message; }
async function refreshModels() {
  try { modelData=await endpoint('models');goal=modelData.goal;if(view==='models'||view==='assistant'||(view==='chemistry'&&chemistryView.screen==='tutor')) render(); }
  catch(error) { tell(error.message); }
}
async function refreshProfile() {
  try { goal=(await endpoint('profile')).goal;if(['ascent','archive','scores','examArchive'].includes(view))render(); }
  catch(error) { tell(error.message); }
}
function assistantPage() {
  const available=Object.entries(modelData?.models||{}).filter(([,m])=>m.enabled&&m.hasKey&&m.verified);
  const enabled=available.length>0;
  const history=turns.map((turn,index)=>'<article class="bubble '+turn.role+'"><strong>'+ (turn.role==='user'?'我':'学习助手')+'</strong>'+esc(turn.text)
    +(turn.steps?.length?'<div class="ai-meta">'+turn.steps.map(x=>esc(x.stage+' · '+x.provider+' / '+x.model)).join(' → ')+'</div>':'')
    +(turn.notice?'<div class="ai-meta">'+esc(turn.notice)+'</div>':'')
    +(turn.role==='assistant'?'<div class="section-space">'+action('保存为学习建议','advice:'+index,'mini')+'</div>':'')+'</article>').join('');
  return top('AI 学习助手','文字答疑、试卷分析与复读规划',turns.length?action('清空本页对话','clear'): '') + queuePanel()
    +'<div class="ai-grid"><div>'+panel('外部模型实时答疑',history+(enabled?'':empty('请设置 API 预算，配置并通过模型连接测试后再开始对话。'))
    +(aiBusy?'<p class="pending-msg" role="status">正在分析，协作模式最多执行三步…</p>':'')
    +'<form id="chat-form" class="chat-form"><label>这次想解决什么？<textarea id="question" maxlength="16000" required placeholder="例如：根据我的近四周记录，帮我安排本周最重要的三件事。">'+esc(draft)+'</textarea></label>'
    +'<label>图片、PDF 或纯文本附件（最大 4 MiB）<input type="file" id="attachment" accept="image/jpeg,image/png,image/webp,application/pdf,.txt,.md,.csv"></label>'
    +(attachFile?'<div class="actions"><span class="small-print">'+esc(attachFile.name)+'</span>'+action('移除附件','remove-file','mini')+'</div>':'')
    +checkbox('include-profile',profileLabel,includeProfile)
    +checkbox('share-consent','我确认将本次输入、对话上下文以及选中的附件和档案摘要发送给所选模型服务商。',shareConsent)
    +'<div class="actions">'+(enabled&&!aiBusy?submit('发送') : '<button type="submit" disabled>发送</button>')+(!enabled?btn('配置模型','page','models'):'')+'</div><p id="ai-error" class="error" role="alert"></p></form>')
    +'</div><div>'+panel('运行方式','<label>模型调度<select id="run-mode">'+option('auto','自动 · 单次调用',runMode)+option('team','多 Agent 协作 · 最多三次',runMode)+option('single','手动选择模型',runMode)+'</select></label>'
    +'<label class="section-space">任务难度<select id="focus-mode">'+option('routine','日常答疑与规划',focusMode)+option('complex','复杂推理或作文分析',focusMode)+'</select></label>'
    +(runMode==='single'?'<label class="section-space">使用模型<select id="custom-provider">'+option('','请选择',customProvider)+available.map(([id,m])=>option(id,m.label,customProvider)).join('')+'</select></label>':'')
    +(runMode==='team'?checkbox('allow-fallback','主模型失败时允许备用服务商接收同一资料',allowFallback):'')
    +'<p class="small-print section-space">自动模式按任务能力与配置价格选已启用模型。复杂任务优先选推理模型。PDF 由 Gemini 分析。协作模式由 Gemini 拆解和汇总，子 Agent 负责分析。</p>'
    +'<p class="small-print section-space">对话保留在本页。重要回答可保存为学习建议，后续可作为档案上下文。</p>')+'</div></div>';
}
function modelForm(name,x) {
  return '<details class="model-row"><summary>'+modelLabels[name]+' · '+(x.hasKey?(x.verified?(x.enabled?'已连接并启用':'已连接，未启用'):'已保存密钥，待连接测试'):'未配置')+'</summary>'
    +'<form data-model="'+name+'" class="form-grid">'
    +'<label class="wide">官方 API 地址<input name="base" required value="'+esc(x.base)+'"></label>'
    +'<label class="wide">模型名称<input name="model" required maxlength="150" placeholder="填写服务商控制台中的模型 ID" value="'+esc(x.model)+'"></label>'
    +(name==='gpt'?'<p class="small-print wide">GPT 密钥通过 Sites 的服务器环境变量 OPENAI_API_KEY 配置。</p>':'<label class="wide">API Key（留空沿用）<input name="key" type="password" maxlength="1000" autocomplete="new-password"></label>')
    +'<label>输入价 / 百万 Token（元）<input name="inputPrice" type="number" step="any" min="0" required value="'+x.inputPrice+'"></label>'
    +'<label>输出价 / 百万 Token（元）<input name="outputPrice" type="number" step="any" min="0" required value="'+x.outputPrice+'"></label>'
    +'<label class="inline-check wide"><input name="enabled" type="checkbox" '+(x.enabled?'checked':'')+'>启用此模型</label>'
    +'<div class="actions wide">'+submit('保存配置')+action('连接测试','test:'+name)+'</div></form></details>';
}
function modelsPage() {
  if(!modelData)return top('模型与费用','正在读取配置');
  const {budget,spent,calls,month,models,usage,encryptedStorage,byProvider,chatgpt}=modelData;
  const log=usage.length?'<div class="table-wrap"><table><thead><tr><th>时间</th><th>模型与操作</th><th>输入 / 输出</th><th>费用估计</th><th>状态</th></tr></thead><tbody>'+usage.map(x=>'<tr><td>'+esc(new Date(x.created).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))+'</td><td>'+esc(modelLabels[x.provider]?.split(' · ')[0]||x.provider)+' · '+esc(x.model)+'<br><small>'+esc(x.operation)+'</small></td><td>'+esc(x.input??'—')+' / '+esc(x.output??'—')+'</td><td>'+currency(x.cost??x.reserved)+'</td><td>'+esc(({ok:'成功',pending:'处理中',rejected:'服务商拒绝',uncertain:'待核对',empty:'无正文'})[x.status]||x.status)+'</td></tr>').join('')+'</tbody></table></div>':empty('暂无模型调用。');
  return top('模型与费用',month+' · 人民币预算')
    +'<div class="stats"><div class="stat"><strong>'+currency(budget.api)+'</strong><small>站点 API 月预算</small></div><div class="stat"><strong>'+currency(spent)+'</strong><small>本月估计用量与预留</small></div><div class="stat"><strong>'+calls+'</strong><small>本月调用次数</small></div></div>'
    +'<div class="grid"><div>'+panel('模型配置','<p class="small-print">'+(encryptedStorage?'服务器密钥加密已启用。':'服务器密钥加密暂不可用。')+'填服务商标价，美元标价先折算成人民币。免费额度才填 0。</p>'+modelOrder.map(name=>modelForm(name,models[name])).join(''),action('检查网络','probe','mini'))+'</div><div>'
    +panel('预算设置','<form class="form-grid" id="budget-form"><label>每月总预算（元）<input name="total" type="number" required min="0" max="300" step="0.01" value="'+budget.total+'"></label><label>Plus 等订阅（元）<input name="subscription" type="number" required min="0" step="0.01" value="'+budget.subscription+'"></label><label>网站 API 上限（元）<input name="api" type="number" required min="0" step="0.01" value="'+budget.api+'"></label><div class="actions wide">'+submit('保存预算')+'</div></form><p class="small-print section-space">每次调用前按配置单价预留额度。估算会受套餐、附件和服务商实际计费影响，请以账单为准。网站只统计从这里发出的请求。</p>')+'</div></div>'
    +panel('本月模型用量','<p>ChatGPT 已回传 '+chatgpt+' 个网站任务 · Plus 剩余额度未知</p>'+((byProvider||[]).map(x=>'<div class="row"><span class="content">'+esc(modelLabels[x.provider])+'</span><span>'+x.calls+' 次</span><strong>'+currency(x.estimated)+'</strong></div>').join('')||empty('暂无外部 API 用量。')))
    +panel('最近 30 次调用',log);
}
function archivePage() {
  const advice=[...(records.advice||[])].sort((a,b)=>b.date.localeCompare(a.date));
  const list=advice.map(x=>'<article class="row"><div class="content"><strong>'+esc(x.title)+'</strong><small>'+esc(x.date)+'</small>'+lines('',x.text)+'</div>'+action('删除','delete-advice:'+x.id,'mini')+'</article>').join('');
  return top('学习档案','复读目标、历史学习建议与备份')
    +'<div class="grid"><div>'+panel('高考目标','<form id="goal-form"><label>目标总分<input type="number" name="goal" min="0" max="750" required value="'+esc(goal)+'"></label><div class="actions">'+submit('保存目标')+'</div></form>')
    +panel('历史学习建议',list||empty('在 AI 学习助手里保存回答，或通过 ChatGPT 的站点工具新增建议。'))+'</div><div>'
    +panel('备份与恢复','<p class="small-print">备份包含成绩、教辅、待办、真题目录及原有学习记录。恢复仅加入缺失记录，保留当前数据与目标。真题原文件请在真题库逐份下载，密钥与用量不在备份中。</p><div class="file-export section-space">'+action('下载 JSON 备份','export')+'</div><form class="section-space" id="restore-form"><label>选择 JSON 备份<input name="backup" type="file" required accept="application/json,.json"></label><div class="actions">'+submit('恢复缺失记录')+'</div></form>')+'</div></div>';
}
function asDataURL(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(new Error('读取附件失败'));
    reader.readAsDataURL(file);
  });
}
async function askAssistant() {
  if(aiBusy)return;
  const message=draft.trim();
  const article=$('#ai-error');
  if(!message||!shareConsent){article.textContent='请输入问题，并确认本次资料的发送范围。';return;}
  if(runMode==='single'&&!customProvider){article.textContent='请选择模型。';return;}
  const file=attachFile;
  const consent=shareConsent;
  aiBusy=true;render();
  try {
    let text=message,attachment=null;
    if(file) {
      if(file.size>4*Mbyte)throw new Error('附件超过 4 MiB');
      if(/\.(txt|md|csv)$/i.test(file.name)) {
        if(file.size>32000)throw new Error('纯文本附件请缩小到 32 KB 内');
        const contents=await file.text();
        if(contents.length+message.length>17500)throw new Error('问题和文本资料合计过长，请缩小到 17,500 字以内');
        text+='\n附件 '+file.name+'：\n'+contents;
      } else {
        const mime=file.type||(file.name.toLowerCase().endsWith('.pdf')?'application/pdf':'');
        if(!['application/pdf','image/png','image/jpeg','image/webp'].includes(mime))throw new Error('附件格式不支持');
        attachment={mime,data:await asDataURL(file)};
      }
    }
    const answer=await endpoint('assistant',{message:text,attachment,consent,useProfile:includeProfile,focus:focusMode,provider:customProvider,operation:runMode,allowFallback,history:turns.slice(-6).map(({role,text})=>({role,text}))});
    turns.push({role:'user',text:message+(file?'\n附件：'+file.name:'')},{role:'assistant',text:answer.answer,steps:answer.steps,notice:answer.notice});
    draft='';attachFile=null;shareConsent=false;
    tell('分析完成');
  } catch(error) { tell(error.message); }
  finally { aiBusy=false;render(); }
}
document.addEventListener('input',event=>{
  if(event.target.id==='question')draft=event.target.value;
});
document.addEventListener('change',event=>{
  const field=event.target;
  if(field.id==='include-profile') {includeProfile=field.checked;shareConsent=false;render();}
  if(field.id==='share-consent')shareConsent=field.checked;
  if(field.id==='allow-fallback') {allowFallback=field.checked;shareConsent=false;render();}
  if(field.id==='focus-mode') {focusMode=field.value;shareConsent=false;render();}
  if(field.id==='custom-provider') {customProvider=field.value;shareConsent=false;render();}
  if(field.id==='run-mode'){runMode=field.value;shareConsent=false;render();}
  if(field.id==='attachment'&&field.files.length) {attachFile=field.files[0];shareConsent=false;render();}
});
let uiSaving=false;
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='chat-form'){event.preventDefault();await askAssistant();return;}
  if(!['goal-form','budget-form','restore-form'].includes(form.id)&&!form.dataset.model)return;
  event.preventDefault();
  if(uiSaving)return;
  uiSaving=true;
  const formData=new FormData(form);
  try {
    if(form.id==='goal-form') {
      await endpoint('profile',{goal:Number(formData.get('goal'))});await refreshProfile();tell('目标已保存');
    } else if(form.id==='budget-form') {
      const budget=Object.fromEntries(['total','api','subscription'].map(key=>[key,Number(formData.get(key))]));
      if(budget.total<budget.api+budget.subscription-1e-8)throw new Error('订阅和 API 预算之和须在总预算内');
      const increase=budget.total>modelData.budget.total||budget.api>modelData.budget.api;
      if(increase&&!confirm('确认将总预算设为 '+budget.total+' 元，网站 API 上限设为 '+budget.api+' 元？'))return;
      await endpoint('profile',{...budget,confirmIncrease:increase});await refreshModels();tell('预算已保存');
    } else if(form.id==='restore-form') {
      const file=formData.get('backup');
      if(!file||!file.size||file.size>11000000)throw new Error('请选择小于 11 MB 的备份文件');
      const result=await endpoint('restore',JSON.parse(await file.text()));
      await load();
      tell('已恢复 '+result.inserted+' 条记录，跳过 '+result.skipped+' 条同号记录');
    } else {
      const name=form.dataset.model;
      const payload={name,base:formData.get('base'),model:formData.get('model'),key:formData.get('key')||'',enabled:formData.has('enabled'),inputPrice:Number(formData.get('inputPrice')),outputPrice:Number(formData.get('outputPrice'))};
      await endpoint('models',payload);await refreshModels();
      const updated=document.querySelector('form[data-model="'+name+'"]');
      if(updated)updated.parentElement.open=true;
      tell('模型配置已保存');
    }
  } catch(error) { tell(error.message); }
  finally { uiSaving=false; }
});
document.addEventListener('click',async event=>{
  const control=event.target.closest('[data-ui]');
  if(!control)return;
  const [op,arg]=control.dataset.ui.split(':');
  if(uiSaving)return;
  uiSaving=true;
  try {
    if(op==='remove-file'){attachFile=null;shareConsent=false;render();}
    if(op==='clear'&&!aiBusy&&confirm('清空本页对话？已保存的学习建议会保留。')){turns=[];shareConsent=false;render();}
    if(op==='test') {
      if(!confirm('向 '+modelLabels[arg]+' 发送一条短测试请求？会计入站点 API 用量。'))return;
      tell('正在测试真实模型调用…');
      await endpoint('assistant',{operation:'test',provider:arg,consent:true});await refreshModels();tell('连接成功，模型已返回有效文本');
    }
    if(op==='probe') {
      tell('正在从站点服务器检查外部连接…');
      const result=await endpoint('probe');
      tell(Object.entries(result).filter(([name])=>modelLabels[name]).map(([name,v])=>modelLabels[name].split(' · ')[0]+' '+(v.http?'HTTP '+v.http:'请求失败')).join(' · ')+'。此检查不使用 API Key。');
    }
    if(op==='advice') {
      const value=turns[Number(arg)];
      if(value?.role==='assistant') {
        await endpoint('records',{kind:'advice',id:crypto.randomUUID(),value:{date:chinaDate(),title:'AI 学习建议',text:value.text}});
        records=await api();tell('已保存到学习档案');control.disabled=true;
      }
    }
    if(op==='delete-advice'&&confirm('确认删除这条学习建议？'))await save('advice',arg,null);
    if(op==='export') {
      const data=await endpoint('backup');
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='study-desk-'+chinaDate()+'.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
      tell('已生成备份文件');
    }
  } catch(error) { tell(error.message); }
  finally {uiSaving=false;}
});
