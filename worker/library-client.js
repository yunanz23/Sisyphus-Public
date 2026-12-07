const newLibraryState=()=>({filters:{},data:null,error:'',busy:false,preview:'',request:0});
const catalogViews={
  library:{scope:'materials',searchTitle:'找资料',placeholder:'教材、课程或文档',title:'资料列表',section:'category'},
  papers:{scope:'papers',searchTitle:'查找试卷',placeholder:'试卷、答案或解析',title:'已导入的试卷、答案与解析',section:'year'},
  errors:{scope:'errors',searchTitle:'查找错题资料',placeholder:'按错题集或解析名称搜索',title:'已导入的错题资料',section:'subject'}
};
const libraryStates=Object.fromEntries(Object.keys(catalogViews).map(key=>[key,newLibraryState()]));
const libraryUrl=id=>'/api/library-file?id='+encodeURIComponent(id);
function pdfLink(source,id,direct,label){
  if(document.body.dataset.pdfPreview==='on')return '<a href="/pdf?source='+source+'&amp;id='+encodeURIComponent(id)+'" data-pdf-link>'+esc(label)+'</a>';
  return '<a href="'+direct+'" target="_blank" rel="noopener">'+esc(label)+'</a>';
}
window.addEventListener('pageshow',event=>{
  const raw=sessionStorage.getItem('sisyphus-pdf-return');
  if(!raw)return;
  sessionStorage.removeItem('sisyphus-pdf-return');
  if(event.persisted)return;
  const saved=JSON.parse(raw);
  if(view==='today'&&['books','weeklyQuestions'].includes(saved.view)){
    view=saved.view;
    if(view==='books'){bookFocus=saved.selected;bookShelf.mode=saved.list?'list':'shelf';bookDetail=true;}
    else {selectedWeek=saved.selected;weeklyListMode=Boolean(saved.list);weeklyDetail=true;}
    render();
    window.scrollTo(0,saved.scroll);
    return;
  }
  if(!Object.hasOwn(libraryStates,saved.view)||view!=='today')return;
  view=saved.view;
  if(view==='errors')errorTab='files';
  libraryStates[view].filters=saved.filters;
  void loadLibrary(view,saved.page).then(async()=>{
    if(view!==saved.view)return;
    if(view==='papers'&&saved.paper){
      paperFocus=saved.paper;
      await refreshPaper(paperFocus);
    }
    if(view===saved.view)window.scrollTo(0,saved.scroll);
  });
});
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-pdf-link]');
  if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(['books','weeklyQuestions'].includes(view)){
    sessionStorage.setItem('sisyphus-pdf-return',JSON.stringify({view,selected:view==='books'?bookFocus:selectedWeek,
      list:view==='books'?bookShelf.mode==='list':weeklyListMode,scroll:window.scrollY}));
    return;
  }
  const state=libraryStates[view];
  if(!state)return;
  sessionStorage.setItem('sisyphus-pdf-return',JSON.stringify({view,paper:view==='papers'?paperFocus:'',
    filters:state.filters,page:state.data?.page||1,scroll:window.scrollY}));
});
const paperTypeLabels={paper:'试卷与原卷',answers:'答案',analysis:'解析',practice:'模拟与练习',extra:'补充资料',other:'待细分'};
const materialGroupOrder=['教材','课程','学科资料','周疑惑总结','学习法','计划与打卡','诗词与素材'];
function libraryPage(){
  return top('学习资料','从电脑导入的教材、课程和学习文档。',btn('刷新','library-refresh','library'))
    +libraryPanels('library');
}
function libraryPanels(kind){
  const config=catalogViews[kind];
  const isPapers=kind==='papers';
  const libraryButton=(label,action,id='')=>btn(label,action,kind,id);
  const {data,filters,error,busy,preview}=libraryStates[kind];
  const groups=new Map((data?.groups||[]).map(group=>[group.key,group.total]));
  const groupKey=isPapers?'paperType':'category';
  const groupOrder=isPapers?Object.keys(paperTypeLabels):[...new Set([...materialGroupOrder,...groups.keys()])];
  const groupName=key=>isPapers?paperTypeLabels[key]:key;
  const groupButton=(key,label,count)=>'<button type="button" class="filter-chip" data-library-group="'+esc(key)
    +'" aria-pressed="'+(key===(filters[groupKey]||''))+'">'+esc(label)
    +(isNumber(count)?' <span>'+count+'</span>':'')+'</button>';
  const categories=kind==='errors'?'':groupOrder.filter(key=>groups.has(key)).map(key=>groupButton(key,groupName(key),groups.get(key))).join('');
  const lists=[['subject','学科'],['year','年份']];
  const search='<form class="catalog-search" data-library-search="'+kind+'"><div class="catalog-search-grid">'
    +'<label class="catalog-query">按名称搜索<input type="search" name="q" value="'
    +esc(filters.q)+'" enterkeyhint="search" placeholder="'+config.placeholder+'"></label>'
    +lists.map(([key,label])=>'<label>'+label+'<select name="'+key+'">'+option('','全部',filters[key])
      +(data?.choices[key]||[]).map(value=>option(String(value),value==='unclassified'?'未标注学科':String(value),filters[key])).join('')+'</select></label>').join('')
    +'</div><div class="actions">'+submit('筛选')+'</div></form>';
  let section='';
  const rows=data?.rows.map(item=>{
    const heading=isPapers?(item.year>0?item.year+' 年':'年份待确认')
      :item[config.section]||'未标注学科';
    const sectionTitle=heading!==section?'<h3 class="catalog-section">'+esc(heading)+'</h3>':'';
    section=heading;
    const url=libraryUrl(item.id);
    const media=/^(mp4|webm|mkv|mp3|m4a)$/.test(item.extension);
    const size=item.size>=1048576?(item.size/1048576).toFixed(1)+' MiB':Math.ceil(item.size/1024)+' KiB';
    const actions=!item.ready?'':media?libraryButton(preview===item.id?'收起':'播放','library-preview',item.id)
      :item.extension==='pdf'?pdfLink('library',item.id,url,'打开 PDF'):'';
    const download=item.ready?'<a href="'+url+'&amp;download" download>下载</a>':'<small>文件待传</small>';
    const player=/^(mp3|m4a)$/.test(item.extension)?'audio':'video';
    const listening=isPapers&&item.subject==='英语'&&!media?(item.listeningId?'<details><summary>同卷听力</summary><audio controls preload="none" src="'+libraryUrl(item.listeningId)+'"></audio></details>':'<small>同年同卷听力未关联</small>'):'';
    return sectionTitle+'<div class="library-entry"><div class="row"><div class="content"><strong>'+esc(item.name)+'</strong><small>'
      +esc([isPapers?paperTypeLabels[item.paperType]:null,kind==='errors'?null:item.subject,isPapers?null:item.year,size].filter(Boolean).join(' · '))+'</small></div><div class="actions">'
      +actions+download+'</div></div>'+listening+(item.ready&&media&&preview===item.id
        ?'<'+player+' controls preload="metadata" playsinline src="'+url+'"></'+player+'>':'')+'</div>';
  }).join('');
  const pagination=data&&data.total>data.pageSize?'<div class="actions">'
    +(data.page>1?libraryButton('上一页','library-page',String(data.page-1)):'')
    +'<small>第 '+data.page+' / '+Math.ceil(data.total/data.pageSize)+' 页</small>'
    +(data.page*data.pageSize<data.total?libraryButton('下一页','library-page',String(data.page+1)):'')+'</div>':'';
  return panel(config.searchTitle,search+(categories?'<div class="catalog-groups" role="group" aria-label="按分类浏览">'
      +groupButton('','全部',data.counts.total)+categories+'</div>':''))
    +panel(config.title,error?'<p role="alert">'+esc(error)+'</p>':busy?empty('正在读取…')
      :data?'<p class="small-print library-count">当前 '+data.total+' 项 · 全库 '+data.counts.ready+' / '+data.counts.total+' 份可打开</p>'
        +(rows||empty(isPapers?'没有匹配的试卷或解析。':'没有匹配的资料。'))+pagination:empty('正在读取…'));
}

async function loadLibrary(kind,page=1){
  const libraryState=libraryStates[kind];
  const request=++libraryState.request;
  Object.assign(libraryState,{error:'',busy:true,preview:''});
  if(view===kind)render();
  try{
    const data=await endpoint('library?'+new URLSearchParams({...libraryState.filters,scope:catalogViews[kind].scope,page}));
    if(request===libraryState.request)libraryState.data=data;
  }catch(error){if(request===libraryState.request)libraryState.error=error.message;}
  finally{
    if(request===libraryState.request){libraryState.busy=false;if(view===kind)render();}
  }
}
document.addEventListener('submit',async event=>{
  const kind=event.target.dataset.librarySearch;
  if(!Object.hasOwn(libraryStates,kind))return;
  event.preventDefault();
  Object.assign(libraryStates[kind].filters,Object.fromEntries(new FormData(event.target)));
  await loadLibrary(kind);
});
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-library-group]');
  if(!button||!Object.hasOwn(libraryStates,view))return;
  const kind=view;
  const form=document.querySelector('[data-library-search="'+kind+'"]');
  Object.assign(libraryStates[kind].filters,Object.fromEntries(new FormData(form)),{
    [kind==='papers'?'paperType':'category']:button.dataset.libraryGroup
  });
  await loadLibrary(kind);
  if(view===kind)document.querySelector('.catalog-groups [aria-pressed=true]')?.focus({preventScroll:true});
});
