const shelfMotion = matchMedia('(prefers-reduced-motion: reduce)');
const shelfReduced = () => motionOff || shelfMotion.matches;
const shelfWrap = (index, count) => ((index % count) + count) % count;

function shelfFiles(files = []) {
  if (!files.length) return '';
  return '<ul class="shelf-files">'+files.map(file=>{
    const url=libraryUrl(file.id);
    const link=file.extension==='pdf'?pdfLink('library',file.id,url,file.name):
      '<a href="'+url+(file.extension==='docx'?'&amp;download=1':'')+'">'+esc(file.name)+'</a>';
    return '<li>'+link+(file.label?' <small>'+esc(file.label)+'</small>':'')+'</li>';
  }).join('')+'</ul>';
}

function renderShelf({kind, items, selected, list, label}) {
  const size=items.length;
  if (!size) return '';
  const active=Math.max(0,items.findIndex(item=>item.id===selected));
  const shown=list?items:Array.from({length:Math.ceil(Math.max(items.length,11)/items.length)*items.length},(_,i)=>items[i%items.length]);
  const buttons=shown.map((item,index)=>{
    const current=index===active;
    const crop=/^(?:[0-9]{1,2}% ){3}[0-9]{1,2}%$/.test(item.coverCrop||'')?item.coverCrop:'';
    const cover=item.cover?'<img loading="lazy" decoding="async" src="'+esc(item.cover)+'" alt=""'
      +(crop?' style="object-view-box:inset('+crop+')"':'')+'>':
      (item.subtitle?'<small>'+esc(item.subtitle)+'</small>':'')+'<strong>'+esc(item.title)+'</strong>';
    return '<button type="button" class="shelf-volume" data-shelf-slot="'+index+'" data-shelf-id="'+esc(item.id)
      +'" aria-pressed="'+current+'" aria-label="'+esc(item.title)+'"'+(!list && !current?' tabindex="-1"':'')+'>'
      +'<span class="shelf-top" aria-hidden="true"></span>'
      +'<span class="shelf-spine" aria-hidden="true"><span>'+esc(item.title)+'</span></span>'
      +'<span class="shelf-front" aria-hidden="true">'+cover+'</span>'
      +(list?'<span class="shelf-list-label">'+esc(item.title)+(item.subtitle?' <small>'+esc(item.subtitle)+'</small>':'')+'</span>':'')+'</button>';
  }).join('');
  return '<section class="study-shelf'+(list?' study-shelf-list':'')+'" data-study-shelf="'+kind+'" data-shelf-selected="'+active
    +'" aria-label="'+esc(label)+'"><div class="shelf-rail">'+buttons+'</div>'
    +(list?'':'<div class="shelf-controls"><button type="button" data-shelf-step="-1" aria-label="上一项"'+(size===1?' disabled':'')+'>‹</button>'
    +'<button type="button" data-shelf-open><strong>'+esc(items[active].title)+'</strong></button>'
    +'<button type="button" data-shelf-step="1" aria-label="下一项"'+(size===1?' disabled':'')+'>›</button>'
    +'<output class="shelf-count" aria-live="polite">'+(active+1)+' / '+size+'</output></div>')+'</section>';
}

function shelfChoose(kind, id, open) {
  if (kind==='books') {
    bookFocus=id;
    if (open) bookDetail=true;
  } else {
    selectedWeek=id;
    if (open) weeklyDetail=true;
  }
  if (!open) return;
  render();
  const heading=$('[data-shelf-detail] h2');
  if (heading) {
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'start'});
  }
}

let shelfLifecycle;
function mountStudyShelf() {
  shelfLifecycle?.abort();
  shelfLifecycle=new AbortController();
  const root=$('#screen [data-study-shelf]');
  if (!root || root.classList.contains('study-shelf-list')) return;
  const rail=root.querySelector('.shelf-rail');
  const buttons=[...rail.querySelectorAll('[data-shelf-slot]')];
  const count=buttons.length;
  const uniqueCount=new Set(buttons.map(button=>button.dataset.shelfId)).size;
  const kind=root.dataset.studyShelf;
  let position=Number(root.dataset.shelfSelected), active=-1, frame=0, gesture, skipClick=false;
  const pitch=()=>Math.min(45,Math.max(28,rail.clientWidth/10));
  function paint() {
    const next=shelfWrap(Math.round(position),count);
    if (next!==active) {
      active=next;
      root.querySelector('[data-shelf-open] strong').textContent=buttons[active].getAttribute('aria-label');
      root.querySelector('.shelf-count').textContent=buttons[active].getAttribute('aria-label')+' · '+uniqueCount+(kind==='weekly'?' 周':' 本');
      shelfChoose(kind,buttons[active].dataset.shelfId,false);
    }
    const step=pitch();
    buttons.forEach((button,index)=>{
      let distance=shelfWrap(index-position+count/2,count)-count/2;
      if (count===2 && index!==active && Math.abs(distance+1)<.001) distance=1;
      const gap=Math.min(70,rail.clientWidth*.19);
      const distanceFromCenter=Math.abs(distance);
      const lift=Math.max(0,1-distanceFromCenter);
      const open=lift*lift*(3-2*lift);
      const slot=Math.sign(distance)*gap*Math.min(1,distanceFromCenter);
      const x=distance*step+slot-47*open;
      const y=distanceFromCenter*3-78*open;
      button.hidden=distanceFromCenter>5.5;
      button.tabIndex=index===active?0:-1;
      button.setAttribute('aria-pressed',String(index===active));
      button.style.setProperty('--shelf-x',x+'px');
      button.style.setProperty('--shelf-y',y+'px');
      button.style.setProperty('--shelf-face',(20+76*open)+'px');
      button.style.setProperty('--shelf-rise',(8+16*open)+'px');
      button.style.zIndex=String(index===active?35:18+Math.round(distance));
    });
  }
  function snap(target, duration=220, focus=false) {
    cancelAnimationFrame(frame);
    const initial=position;
    const start=performance.now();
    function tick(now) {
      if (!root.isConnected) return;
      const fraction=shelfReduced()?1:Math.min(1,(now-start)/duration);
      position=initial+(target-initial)*(1-(1-fraction)**3);
      if (fraction===1) position=shelfWrap(target,count);
      paint();
      if (fraction<1) frame=requestAnimationFrame(tick);
      else if(focus)buttons[active].focus({preventScroll:true});
    }
    if (shelfReduced()) tick(start);
    else frame=requestAnimationFrame(tick);
  }
  function nearest(index) {
    return Math.round(position+shelfWrap(index-position+count/2,count)-count/2);
  }
  window.addEventListener('resize',paint,{signal:shelfLifecycle.signal});
  rail.addEventListener('pointerdown',event=>{
    if (count<2||!event.isPrimary||event.button!==0) return;
    cancelAnimationFrame(frame);
    skipClick=false;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastT:event.timeStamp,start:position,velocity:0,dragging:false};
  });
  window.addEventListener('pointermove',event=>{
    if (gesture?.id!==event.pointerId) return;
    const delta=event.clientX-gesture.x;
    const vertical=event.clientY-gesture.y;
    if (!gesture.dragging) {
      if (Math.abs(vertical)>9&&Math.abs(vertical)>Math.abs(delta)) {gesture=null;return;}
      if (Math.abs(delta)<8) return;
      gesture.dragging=true;
      skipClick=true;
      rail.classList.add('shelf-dragging');
      if(event.pointerType!=='mouse')rail.setPointerCapture(event.pointerId);
    }
    const dt=Math.max(1,event.timeStamp-gesture.lastT);
    gesture.velocity=.35*gesture.velocity+.65*(gesture.lastX-event.clientX)/dt/pitch();
    gesture.lastX=event.clientX;
    gesture.lastT=event.timeStamp;
    position=gesture.start-delta/pitch();
    paint();
  },{signal:shelfLifecycle.signal});
  function release(event) {
    if (gesture?.id!==event.pointerId) return;
    const {velocity,lastT,dragging}=gesture;
    gesture=null;
    if (!dragging) return;
    rail.classList.remove('shelf-dragging');
    const glide=event.type==='pointerup'&&event.timeStamp-lastT<90&&!shelfReduced()
      ?Math.max(-5,Math.min(5,velocity*190)):0;
    snap(Math.round(position+glide),Math.min(530,210+Math.abs(glide)*54));
    setTimeout(()=>{skipClick=false;},0);
  }
  window.addEventListener('pointerup',release,{signal:shelfLifecycle.signal});
  window.addEventListener('pointercancel',release,{signal:shelfLifecycle.signal});
  rail.addEventListener('lostpointercapture',event=>{
    if(event.target===rail)release(event);
  });
  rail.addEventListener('pointerleave',event=>{
    if(event.target===rail&&gesture?.id===event.pointerId&&!gesture.dragging)gesture=null;
  });
  root.addEventListener('click',event=>{
    const step=event.target.closest('[data-shelf-step]');
    if (step) {snap(Math.round(position)+Number(step.dataset.shelfStep));return;}
    const slot=event.target.closest('[data-shelf-slot]');
    if (skipClick||(!slot&&!event.target.closest('[data-shelf-open]'))) return;
    if (slot&&Number(slot.dataset.shelfSlot)!==active) {snap(nearest(Number(slot.dataset.shelfSlot)));return;}
    shelfChoose(kind,buttons[active].dataset.shelfId,true);
  });
  root.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const target=Math.round(position)+(event.key==='ArrowLeft'?-1:1);
    snap(target,220,true);
  });
  paint();
}

document.addEventListener('click',event=>{
  const listItem=event.target.closest('.study-shelf-list [data-shelf-id]');
  if (listItem) shelfChoose(listItem.closest('[data-study-shelf]').dataset.studyShelf,listItem.dataset.shelfId,true);
  const close=event.target.closest('[data-shelf-back]');
  if (!close) return;
  if (close.dataset.shelfBack==='books') bookDetail=false;
  else weeklyDetail=false;
  render();
  const button=$('[data-study-shelf] [aria-pressed=true]');
  button?.focus({preventScroll:true});
  $('[data-study-shelf]')?.scrollIntoView({block:'nearest'});
});
