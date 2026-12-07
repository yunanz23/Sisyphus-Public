const mountainTurn=2*Math.PI;
const mountainStart=-.35;
let mountainAngle=mountainStart,mountainGesture,mountainFrame,mountainHits=[];
const mountainReduce=matchMedia('(prefers-reduced-motion: reduce)');
const projectMountain=({x,y,z},angle)=>{
  const depth=z*Math.cos(angle)-x*Math.sin(angle);
  const tilt=.33;
  return {x:x*Math.cos(angle)+z*Math.sin(angle),y:y*Math.cos(tilt)-depth*Math.sin(tilt),
    depth:depth*Math.cos(tilt)+y*Math.sin(tilt)};
};
const mountainMesh=(()=>{
  // Each ring describes a full horizontal cross-section, starting on the trail ridge.
  const profile=[
    [1,1.08,.88,.95,1.15,.84,.83,1.09,.92,.78,1.06,1.13],
    [1,.75,.91,1.22,1.02,.76,1.13,.91,1.02,1.18,.79,1.05],
    [1,.84,1.16,.87,.96,1.20,.85,1.11,1.03,.82,1.15,.94],
    [1,.90,.76,1.13,1.12,.93,1.02,.86,1.24,.94,.79,1.09]
  ];
  const rings=[
    {radius:1.04,height:-.54,x:-.02,z:0,relief:0},
    {radius:.81,height:-.28,x:-.11,z:.01,relief:.19},
    {radius:.55,height:.01,x:.11,z:-.05,relief:.23},
    {radius:.31,height:.36,x:.17,z:-.10,relief:.12},
  ].map(({radius,height,x,z,relief},row)=>profile[row].map((factor,i)=>{
    const azimuth=(i-1)*mountainTurn/12+.05*(row%2);
    return {x:x+radius*factor*Math.sin(azimuth),y:height+relief*Math.sin(i*2.39+row*.7),
      z:z+radius*factor*Math.cos(azimuth)};
  }));
  const peak={x:.10,y:.79,z:-.13};
  const base={x:0,y:-.54,z:0};
  const faces=[];
  function face(a,b,c,band,index){
    const u={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},v={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
    const normal={x:u.y*v.z-u.z*v.y,y:u.z*v.x-u.x*v.z,z:u.x*v.y-u.y*v.x};
    const length=Math.hypot(normal.x,normal.y,normal.z);
    const light=Math.max(0,(-.45*normal.x+.75*normal.y+.47*normal.z)/length);
    const shade=-19+30*light+((index*31)%17-8)*.80+band*2;
    faces.push({points:[a,b,c],shade});
  }
  rings[0].forEach((_,i)=>{
    const next=(i+1)%12;
    face(base,rings[0][next],rings[0][i],-2,i);
    rings.slice(0,-1).forEach((ring,row)=>{
      const upper=rings[row+1];
      face(ring[i],ring[next],upper[i],row,i+5*row);
      face(ring[next],upper[next],upper[i],row,i+3*row+7);
    });
    face(rings[3][i],rings[3][next],peak,4,i);
  });
  const trail=[rings[0][0],rings[1][0],rings[2][0],rings[3][0],peak];
  const legs=trail.slice(1).map((b,i)=>{
    const a=trail[i];
    return {a,b,length:Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)};
  });
  const distance=legs.reduce((sum,leg)=>sum+leg.length,0);
  function trailAt(ratio){
    let remaining=ratio*distance;
    const leg=legs.find(({length},i)=>{
      if(remaining<=length||i===legs.length-1)return true;
      remaining-=length;
      return false;
    });
    const position=Math.min(1,remaining/leg.length);
    return Object.fromEntries(['x','y','z'].map(key=>[key,leg.a[key]+(leg.b[key]-leg.a[key])*position]));
  }
  return {faces,peak,trailAt};
})();

function mountainDepthAt(face,point){
  const [a,b,c]=face;
  const determinant=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
  if(Math.abs(determinant)<1e-8)return -Infinity;
  const u=((b.y-c.y)*(point.x-c.x)+(c.x-b.x)*(point.y-c.y))/determinant;
  const v=((c.y-a.y)*(point.x-c.x)+(a.x-c.x)*(point.y-c.y))/determinant;
  const w=1-u-v;
  return Math.min(u,v,w)<-1e-5?-Infinity:u*a.depth+v*b.depth+w*c.depth;
}

function drawStudyMountain(){
  const canvas=$('#study-mountain');
  if(!canvas)return;
  const {width,height}=canvas.getBoundingClientRect();
  if(!width||!height)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const dpr=Math.min(devicePixelRatio||1,2),pixelWidth=Math.round(width*dpr),pixelHeight=Math.round(height*dpr);
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){
    canvas.width=pixelWidth;
    canvas.height=pixelHeight;
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.textAlign='left';
  ctx.clearRect(0,0,width,height);
  const scale=Math.min(width/2.61,height/1.82),centerX=width/2,centerY=height*.53;
  const sx=x=>centerX+scale*x,sy=y=>centerY-scale*y;
  const project=point=>projectMountain(point,mountainAngle);
  const faces=mountainMesh.faces.map(({points,shade})=>{
    const projected=points.map(project);
    return {points:projected,shade,depth:projected.reduce((sum,point)=>sum+point.depth,0)};
  }).sort((a,b)=>a.depth-b.depth);
  const dark=document.documentElement.dataset.theme==='dark';
  const shadow=project({x:0,y:-.56,z:0});
  ctx.beginPath();
  ctx.ellipse(sx(shadow.x),sy(shadow.y),scale*1.14,scale*.33,0,0,mountainTurn);
  ctx.fillStyle=dark?'#030a13a6':'#2f455b24';
  ctx.fill();
  for(const {points,shade} of faces){
    const color='hsl('+(215-shade*.3)+' 22% '+(dark?38+shade:47+shade)+'%)';
    ctx.beginPath();
    points.forEach(({x,y},i)=>i?ctx.lineTo(sx(x),sy(y)):ctx.moveTo(sx(x),sy(y)));
    ctx.closePath();
    ctx.fillStyle=color;
    ctx.fill();
    ctx.strokeStyle=color;
    ctx.lineWidth=.65;
    ctx.stroke();
  }
  // A point on the far face disappears behind any nearer triangle at its screen position.
  const visible=point=>!faces.some(face=>mountainDepthAt(face.points,point)>point.depth+.018);
  const dots=width<230?38:55;
  ctx.fillStyle='#ffedb5';
  for(let i=0;i<dots;i++){
    const dot=project(mountainMesh.trailAt(i/(dots-1)));
    if(!visible(dot))continue;
    ctx.beginPath();
    ctx.arc(sx(dot.x),sy(dot.y),width<230?1:1.45,0,mountainTurn);
    ctx.fill();
  }
  const peak=project(mountainMesh.peak);
  const ink=dark?'#e7ebf1':'#182839';
  ctx.font='600 12px system-ui, sans-serif';
  ctx.fillStyle=ink;
  if(Number(canvas.dataset.goal)>0)ctx.fillText(canvas.dataset.goal,sx(peak.x)+8,sy(peak.y)-5);
  mountainHits=[];
  let exams=[];
  try{exams=JSON.parse(canvas.dataset.exams||'[]');}catch{}
  for(const exam of exams){
    const point=project(mountainMesh.trailAt(Math.max(0,Math.min(1,exam.score/Number(canvas.dataset.goal)))));
    if(!visible(point))continue;
    const x=sx(point.x),y=sy(point.y);
    mountainHits.push({id:exam.id,x,y});
    ctx.beginPath();
    ctx.arc(x,y,exam.id===canvas.dataset.selected?6:4,0,mountainTurn);
    ctx.fillStyle=exam.id===canvas.dataset.selected?'#ffcb71':'#6dc5f2';
    ctx.fill();
    ctx.strokeStyle=dark?'#101b27':'#fff';ctx.lineWidth=1.5;ctx.stroke();
  }
  if(canvas.dataset.ratio==='')return;
  const marker=project(mountainMesh.trailAt(Math.max(0,Math.min(1,Number(canvas.dataset.ratio)))));
  if(!visible(marker))return;
  const px=sx(marker.x),py=sy(marker.y);
  ctx.save();
  ctx.translate(px,py);
  ctx.beginPath();
  ctx.moveTo(-8,-1);
  ctx.lineTo(-7,-8);
  ctx.lineTo(-1,-13);
  ctx.lineTo(7,-9);
  ctx.lineTo(9,-3);
  ctx.lineTo(3,0);
  ctx.closePath();
  ctx.fillStyle='#d5a854';
  ctx.fill();
  ctx.strokeStyle='#4b3b29';
  ctx.lineWidth=1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7,-8);
  ctx.lineTo(-1,-13);
  ctx.lineTo(7,-9);
  ctx.lineTo(0,-6);
  ctx.closePath();
  ctx.fillStyle='#ffe0a2';
  ctx.fill();
  ctx.restore();
  ctx.fillStyle=ink;
  ctx.textAlign='right';
  ctx.fillText(canvas.dataset.score,px-12,py+4);
}

let mountainResize;
addEventListener('resize',()=>{clearTimeout(mountainResize);mountainResize=setTimeout(drawStudyMountain,100);});

function rotateMountain(delta){
  mountainAngle=(mountainAngle+delta)%mountainTurn;
  drawStudyMountain();
}
document.addEventListener('pointerdown',event=>{
  if(event.target.id!=='study-mountain'||!event.isPrimary||event.button!==0||mountainGesture)return;
  cancelAnimationFrame(mountainFrame);
  event.target.setPointerCapture(event.pointerId);
  mountainGesture={canvas:event.target,id:event.pointerId,x:event.clientX,startX:event.clientX,startY:event.clientY,t:event.timeStamp,velocity:0};
});
document.addEventListener('pointermove',event=>{
  const gesture=mountainGesture;
  if(event.pointerId!==gesture?.id||!gesture.canvas.isConnected)return;
  const width=gesture.canvas.getBoundingClientRect().width;
  if(!width)return;
  const delta=(event.clientX-gesture.x)*mountainTurn/(width*.79);
  gesture.velocity=delta/Math.max(8,event.timeStamp-gesture.t);
  gesture.t=event.timeStamp;
  gesture.x=event.clientX;
  rotateMountain(delta);
});
function endMountain(event){
  const gesture=mountainGesture;
  if(event.pointerId!==gesture?.id)return;
  mountainGesture=null;
  if(event.type==='pointerup'&&view==='ascent'&&Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)<8){
    const rect=gesture.canvas.getBoundingClientRect();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    const closest=mountainHits.map(hit=>({...hit,d:Math.hypot(hit.x-x,hit.y-y)})).sort((a,b)=>a.d-b.d)[0];
    if(closest?.d<20){mountainExamId=closest.id;render();return;}
  }
  if(event.type!=='pointerup'||event.timeStamp-gesture.t>90||motionOff||mountainReduce.matches)return;
  let velocity=Math.max(-.046,Math.min(.046,gesture.velocity)),last=performance.now();
  function glide(now){
    if(motionOff||mountainReduce.matches||!gesture.canvas.isConnected||Math.abs(velocity)<.00014)return;
    const elapsed=Math.max(0,Math.min(32,now-last));
    last=now;
    const damping=Math.exp(-elapsed/130);
    rotateMountain(130*velocity*(1-damping));
    velocity*=damping;
    mountainFrame=requestAnimationFrame(glide);
  }
  mountainFrame=requestAnimationFrame(glide);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,endMountain);
document.addEventListener('keydown',event=>{
  if(event.target.id!=='study-mountain'||!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;
  event.preventDefault();
  cancelAnimationFrame(mountainFrame);
  rotateMountain(event.key==='Home'?mountainStart-mountainAngle:event.key==='ArrowLeft'?-.18:.18);
});
