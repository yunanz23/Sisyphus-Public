import { AnnotationMode, GlobalWorkerOptions, getDocument } from '/pdf/vendor/pdf.min.mjs';

const assets='/pdf/vendor/';
GlobalWorkerOptions.workerSrc=assets+'pdf.worker.min.mjs';
const node=id=>document.getElementById(id);
const canvas=node('sheet'),scrollArea=node('document'),status=node('status'),pageInput=node('page');
const previous=node('previous'),next=node('next'),zoomOut=node('zoom-out'),zoomIn=node('zoom-in');
let doc, loadingTask, renderTask, generation=0, pageNumber=1, zoom=1;

node('back').addEventListener('click',event=>{
  if(!sessionStorage.getItem('sisyphus-pdf-return'))return;
  event.preventDefault();
  history.back();
});
window.addEventListener('pagehide',()=>{
  generation++;
  renderTask?.cancel();
  void loadingTask?.destroy().catch(()=>{});
});

function updateControls() {
  pageInput.value=pageNumber;
  previous.disabled=pageNumber<=1;
  next.disabled=pageNumber>=doc.numPages;
  zoomOut.disabled=zoom<=1;
  zoomIn.disabled=zoom>=3;
}

async function renderPage() {
  const current=++generation;
  const old=renderTask;
  old?.cancel();
  status.hidden=false;
  status.textContent='正在读取第 '+pageNumber+' 页…';
  updateControls();
  try {
    if(old)await old.promise.catch(()=>{});
    const page=await doc.getPage(pageNumber);
    if(current!==generation)return;
    const original=page.getViewport({scale:1});
    const width=Math.min(Math.max(250,scrollArea.clientWidth-20),1000)*zoom;
    const viewport=page.getViewport({scale:width/original.width});
    const ratio=Math.min(devicePixelRatio||1,2.5,Math.sqrt(10000000/(viewport.width*viewport.height)));
    canvas.width=Math.max(1,Math.floor(viewport.width*ratio));
    canvas.height=Math.max(1,Math.floor(viewport.height*ratio));
    canvas.style.width=viewport.width+'px';
    canvas.style.height=viewport.height+'px';
    const task=page.render({canvas,viewport,transform:[ratio,0,0,ratio,0,0],annotationMode:AnnotationMode.DISABLE});
    renderTask=task;
    await task.promise;
    if(current!==generation)return;
    canvas.hidden=false;
    canvas.dataset.page=pageNumber;
    canvas.setAttribute('aria-label','PDF 第 '+pageNumber+' 页');
    status.hidden=true;
    renderTask=null;
  } catch {
    if(current===generation){canvas.hidden=true;status.textContent='这一页无法预览，可下载原件查看。';renderTask=null;}
  }
}

function changePage(value) {
  if(!doc)return;
  const requested=Math.trunc(value);
  pageNumber=Number.isFinite(requested)?Math.min(doc.numPages,Math.max(1,requested)):pageNumber;
  window.scrollTo(0,0);
  void renderPage();
}
function changeZoom(delta) {
  if(!doc)return;
  zoom=Math.min(3,Math.max(1,zoom+delta));
  void renderPage();
}
previous.addEventListener('click',()=>changePage(pageNumber-1));
next.addEventListener('click',()=>changePage(pageNumber+1));
pageInput.addEventListener('change',()=>changePage(pageInput.valueAsNumber));
zoomOut.addEventListener('click',()=>changeZoom(-0.5));
zoomIn.addEventListener('click',()=>changeZoom(0.5));
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(doc)void renderPage();},120);});

async function openPdf() {
  const params=new URLSearchParams(location.search);
  const source=params.get('source'),id=params.get('id')||'';
  const library=source==='library'&&/^[a-f0-9]{64}$/.test(id);
  if(!library&&!(source==='paper'&&/^[\w-]{1,64}$/.test(id))){
    status.textContent='PDF 链接无效。';
    return;
  }
  const url=(library?'/api/library-file':'/api/paper-files')+'?id='+encodeURIComponent(id);
  const download=node('download');
  download.href=url+(library?'&download':'');
  download.hidden=false;
  try {
    if(library) {
      const head=await fetch(url,{method:'HEAD'});
      const name=head.headers.get('Content-Disposition')?.match(/filename\*=UTF-8''(.+)/i)?.[1];
      if(name)node('file-name').textContent=decodeURIComponent(name);
    }
    loadingTask=getDocument({url,cMapUrl:assets+'cmaps/',standardFontDataUrl:assets+'standard_fonts/',
      iccUrl:assets+'iccs/',wasmUrl:assets+'wasm/',isEvalSupported:false,enableXfa:false});
    doc=await loadingTask.promise;
    if(!library) {
      const {contentDispositionFilename}=await doc.getMetadata().catch(()=>({}));
      if(contentDispositionFilename)node('file-name').textContent=contentDispositionFilename;
    }
    document.title=node('file-name').textContent+' · Sisyphus';
    node('total').textContent=doc.numPages;
    pageInput.max=doc.numPages;
    pageInput.disabled=false;
    await renderPage();
  } catch(error) {
    status.textContent=error?.name==='PasswordException'?'这份 PDF 有密码，请下载原件后解锁。':'无法预览这份 PDF，可下载原件查看。';
  }
}
void openPdf();
