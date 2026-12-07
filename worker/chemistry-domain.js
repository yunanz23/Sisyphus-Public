function defaultChemistryProfile(){
  return {band:'senior',grade:'高三 / 高考复习',learned:[],modes:['steps'],daily:20,diagnosis:'pending'};
}

function validChemistryRecord(kind,value){
  if(kind==='chemistryProfiles'){
    const grades=Object.hasOwn(chemistryGrades,value.band)?chemistryGrades[value.band]:[];
    const distinct=(list,valid)=>Array.isArray(list)&&new Set(list).size===list.length&&list.every(valid);
    return grades.includes(value.grade)
      && distinct(value.learned,id=>chemistryTopics.has(id))
      && distinct(value.modes,id=>Object.hasOwn(chemistryModes,id)) && value.modes.length>0
      && [5,10,15,20,30].includes(value.daily) && ['pending','skipped','complete'].includes(value.diagnosis);
  }
  const card=chemistryCards.get(value.card);
  return Boolean(card && ['review','practice','diagnosis'].includes(value.mode)
    && ['remembered','uncertain','retry'].includes(value.result)
    && typeof value.date==='string' && Number.isSafeInteger(value.at) && value.at>0
    && value.at<=8640000000000000
    && typeof value.response==='string' && value.response.length<=1200
    && (card.options.length
      ? /^[A-D]$/.test(value.response) && value.result===(value.response===card.answer?'remembered':'retry')
      : true));
}

function activeChemistryCards(profile){
  const learned=new Set(profile.learned);
  return chemistryBank.filter(card=>learned.has(card.topic)&&chemistryTopics.get(card.topic).band===profile.band);
}
function chemistryPracticeOrder(cards,ladder){
  if(!ladder)return [...cards].sort((a,b)=>a.level-b.level);
  const grouped=new Map();
  for(const card of cards){
    if(!grouped.has(card.topic))grouped.set(card.topic,[]);
    grouped.get(card.topic).push(card);
  }
  return [...grouped.values()].flatMap(topic=>topic.sort((a,b)=>a.level-b.level));
}
function reviewProfileId(subject){
  return subject==='chemistry'?'chemistry-profile':'review-profile-'+subject;
}

function reviewProfileSubject(id){
  return Object.keys(reviewSubjects).find(subject=>reviewProfileId(subject)===id);
}

function validReviewProfileKey(id,value){
  const subject=reviewProfileSubject(id);
  return Boolean(subject&&value.learned.every(topic=>chemistryTopics.get(topic).subject===subject));
}

function chemistryHistory(attempts,addDays){
  const sorted=[...attempts].sort((a,b)=>a.at-b.at||(a.id||'').localeCompare(b.id||''));
  const review=new Map(), latest=new Map();
  for(const entry of sorted){
    latest.set(entry.card,entry);
    if(entry.mode==='diagnosis')continue;
    const old=review.get(entry.card);
    const stage=entry.result==='remembered'?(old?.stage??0):0;
    const intervals=[1,3,7,14,30];
    review.set(entry.card,{date:entry.date,
      due:addDays(entry.date,entry.result==='remembered'?intervals[stage]:1),
      stage:entry.result==='remembered'?Math.min(stage+1,intervals.length-1):0});
  }
  return {review,latest};
}

function chemistryQueue(cards,profile,attempts,today,addDays){
  const {review,latest}=chemistryHistory(attempts,addDays);
  const available=cards.filter(card=>card.modes.some(mode=>profile.modes.includes(mode)));
  const due=available.filter(card=>review.has(card.id)&&review.get(card.id).due<=today)
    .sort((a,b)=>review.get(a.id).due.localeCompare(review.get(b.id).due));
  const fresh=chemistryPracticeOrder(available.filter(card=>!review.has(card.id)),profile.modes.includes('steps'));
  const allIds=new Set(cards.map(card=>card.id));
  const completed=new Set(attempts.filter(x=>x.mode!=='diagnosis'&&x.date===today&&allIds.has(x.card)).map(x=>x.card));
  const remaining=Math.max(0,profile.daily-completed.size);
  return {due,fresh,completed:completed.size,list:[...due,...fresh].filter(card=>!completed.has(card.id)).slice(0,remaining),
    learned:cards.filter(card=>review.has(card.id)).length,
    remembered:[...completed].filter(id=>latest.get(id)?.result==='remembered').length};
}

function chemistryWeakTopics(cards,attempts,addDays){
  const {latest}=chemistryHistory(attempts,addDays);
  const counts=new Map();
  for(const card of cards){
    const entry=latest.get(card.id);
    if(entry&&entry.result!=='remembered') counts.set(card.topic,(counts.get(card.topic)||0)+1);
  }
  return [...counts].sort(([,a],[,b])=>b-a);
}
