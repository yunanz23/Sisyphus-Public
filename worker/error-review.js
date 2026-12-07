const errorReviewResults=['答对','部分答对','答错'];
const errorReviewIntervals=[1,3,7,14,30];

function errorReviewStatus(history=[]) {
  const latest=history.at(-1);
  if(!latest)return {label:'待复测',due:'',mastered:false};
  let successfulDays=0,lastDay='';
  for(let index=history.length-1;index>=0;index--){
    const event=history[index];
    if(event.result!=='答对')break;
    if(event.date!==lastDay){successfulDays++;lastDay=event.date;}
  }
  const mastered=successfulDays>=3;
  const delay=latest.result==='答对'?errorReviewIntervals[Math.min(successfulDays-1,errorReviewIntervals.length-1)]:1;
  const date=new Date(latest.date+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+delay);
  return {label:mastered?'已掌握':successfulDays?'巩固中':'待再次复测',due:date.toISOString().slice(0,10),mastered};
}

function validErrorReview(history) {
  return Array.isArray(history)&&history.length<=150&&history.every((event,index)=>
    event&&dateValid(event.date)&&Number.isSafeInteger(event.at)&&event.at>0
    &&(index===0||event.at>history[index-1].at&&event.date>=history[index-1].date)
    &&errorReviewResults.includes(event.result)&&typeof event.answer==='string'
    &&event.answer.trim().length>0&&event.answer.length<=450);
}
