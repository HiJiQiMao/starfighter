// A sortie uses its own clock. Once a prompt has appeared, the teacher's time
// allowance is always measured in active real seconds, even in bullet time.
import { makeQuestion, canFly, canonical, selectedValue, promptKey } from './questions.js';
import { seedRandom } from './lesson.js';
import { cruiseReading } from './patrol.js';
import { compact } from './flight.js';
import { advanceLane, laneState, approachQuestion, beginReading, endReading } from './lanes.js';
export { laneCenter, laneAt } from './lanes.js';
const live = e => e.hp > 0;
function sample(items,random,limit){
  for(let i=0;i<Math.min(limit,items.length);i++){
    const j=i+Math.floor(random()*(items.length-i));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items.slice(0,limit).map(q=>makeQuestion(q,true,random));
}
export function planTactics(g,questionSeed=g.seed){
  g.motionScale=1;
  g.extension=0;
  g.sortieClock=0;
  g.results=[];
  g.banner=null;
  g.challenge=null;
  g.routePlan=[];
  if(!g.quiz)return;
  const gates=[], shields=[], pick=seedRandom(questionSeed ^ 0x41a604b9);
  for(const q of g.bank)(canFly(q.row)?gates:shields).push(q);
  g.questionRandom=pick;
  const transit=sample(gates,pick,shields.length?3:4);
  const attacks=sample(shields,pick,2);
  g.guardCard=attacks.length>1?attacks.shift():null;
  g.coreCard=attacks.pop()||null;
  const count=transit.length+Number(!!g.guardCard);
  const base=g.sortie.seconds, end=Math.max(base,g.timing.first+Math.max(0,count-1+Number(!!g.coreCard))*g.timing.gap+1.8);
  g.extension=end-base;
  for(let i=0;i<count;i++){
    const isEscort=g.guardCard && i===Math.floor(count/2);
    const at=g.timing.first+i*g.timing.gap;
    g.routePlan.push({at,kind:isEscort?'escort':'lane',card:isEscort?g.guardCard:transit.shift()});
  }
  // A deck with only one long question goes to the carrier. For an all-complex
  // deck the first pair of questions is tied to the escort and its flagship.
  if(count===1 && g.guardCard)g.routePlan[0].at=Math.max(g.timing.first,end*.43);
  g.questionAt=g.routePlan[0]?.at??end;
  g.questionTotal=count+Number(!!g.coreCard);
}
// The route owns a fixed number of encounters. Prefer an unused question,
// otherwise swap two planned cards without changing the boss or its shield.
function replacement(g) {
  const h=g.challenge;
  if (!h || g.state!=='run' || h.locked>=0 || h.left<=0) return null;
  const current=promptKey(h.card.q);
  const reserved=g.routePlan.map(step=>step.card);
  if(g.coreCard)reserved.push(g.coreCard);
  const excluded=new Set([current,...reserved.map(c=>promptKey(c.q)),...g.results.map(r=>promptKey(r))]);
  const pool=g.bank.filter(q=>!excluded.has(promptKey(q)));
  const sameKind=q=>canFly(q.row)===canFly(h.card.q.row);
  const similar=pool.filter(sameKind);
  if (pool.length) return {pool:similar.length?similar:pool};
  const choices=reserved.filter(c=>promptKey(c.q)!==current);
  const swap=choices.find(c=>sameKind(c.q)) || choices[0];
  return swap ? {swap} : null;
}
export function canChangeTactic(g){return !!replacement(g);}
export function changeTactic(g){
  const next=replacement(g);
  if(!next)return false;
  const h=g.challenge, {pool,swap}=next;
  if (swap) {
    if(swap===g.coreCard)g.coreCard=h.card;
    else g.routePlan.find(step=>step.card===swap).card=h.card;
    if(swap===g.guardCard)g.guardCard=h.card;
  }
  const card=swap || makeQuestion(pool[Math.floor(g.questionRandom()*pool.length)],true,g.questionRandom);
  open(g,card,h.target?'shield':'lane',h.target,true);
  return true;
}
function open(g,card,kind,target=null,replacing=false){
  if(target)target.shield=true;
  if(!replacing)g.turn++;
  g.goal=g.x;
  g.tilt=0;
  beginReading(g);
  g.challenge=kind==='lane' && g.answerMode==='fly' && canFly(card.q.row) ? laneState(card,g.delay,undefined,g.readPause)
    : {card,kind:kind==='lane'?'choice':kind,target,limit:g.delay,left:g.delay,elapsed:0};
  g.safe=Math.max(g.safe,.75);
  g.signal('tacticalOpen',g.challenge);
}
function clearSpace(g,charged,target){
  g.hazards.length=0;
  g.safe=Math.max(g.safe,charged?1.94:1.25);
  g.over=Math.max(g.over,charged?4.7:3.1);
  g.fill(charged?55:28,true);
  g.points+=charged?950:600;
  g.cash+=4;
  const kit=['split','wing','power','shield','rocket','arc'];
  g.equip(kit[(g.turn-1)%kit.length]);
  g.xp+=charged?2:1;
  g.evolve();
  g.dangerAt=Math.max(g.dangerAt,g.t+1.95);
  if(charged){
    g.nova={pattern:'quantum',lanes:[target.x],x:g.x,life:1.1,duration:1.1,pilot:g.pilot};
    target.exposed=3.6;
    if(target.kind==='boss'){
      // The quiz cannon destroys the outer shield and one battery. It cannot skip two phases.
      for(const e of target.escorts)if(e.hp>0)g.hit(e,e.hp+e.armor+2);
      g.hit(target,target.max*(g.sortie.flagship?.56:.58));
    } else g.hit(target,target.hp+(target.armor||0)+1);
  }
  if(g.state!=='run')return;
  const targets=g.foes.length;
  for(let i=0;i<targets;i++){
    const e=g.foes[i];
    if(e.z>1 || e.captain || e.shield)continue;
    g.hit(e,charged?850:300);
  }
  compact(g.foes,live);
}
function finish(g,value,timeout=false){
  const h=g.challenge, card=h.card, row=card.q.row, ok=value===card.right;
  g.answered++;
  endReading(g);
  g.challenge=null;
  if(h.target)h.target.shield=false;
  const event={row,choice:selectedValue(card,value),ok,timeout,kind:h.kind,seconds:h.elapsed};
  g.results.push(event);
  g.banner={...event,left:ok?1.78:3.45};
  if(ok){
    g.correct++;
    clearSpace(g,h.kind==='shield',h.target);
  }else{
    g.errors.push({row,choice:event.choice??'未作答'});
    g.safe=Math.max(g.safe,1.37);
    g.dangerAt=Math.max(g.dangerAt,g.t+1.72);
  }
  g.questionAt=g.routePlan[0]?.at??g.stageDuration;
  g.signal('tacticalAnswer',event);
  return true;
}
export function chargeShield(g,value){
  if(g.state!=='run' || !g.challenge || g.challenge.kind==='lane')return false;
  const answer=canonical(g.challenge.card,value);
  return answer===null?false:finish(g,answer);
}
export function advanceTactics(g,dt,answerTime=dt){
  const h=g.challenge;
  if(!h){
    if(g.banner && (g.banner.left-=dt)<=0)g.banner=null;
    g.sortieClock+=dt;
    let remaining=g.routePlan.length ? g.routePlan[0].at-g.sortieClock : Infinity;
    if (g.boss && g.coreCard) remaining=(g.boss.z-.78)/.29;
    if (g.banner) remaining=Math.max(g.banner.left,remaining);
    for (const hazard of g.hazards) remaining=Math.max(remaining,hazard.t);
    approachQuestion(g,dt,remaining);
    return;
  }
  // No shooting, damage, or power-up consumption while the pupil reads.
  if(answerTime<=0)return;
  if(!g.readPause)cruiseReading(g,dt);
  if(h.kind==='lane')return advanceLane(g,answerTime,value=>finish(g,value,value===null));
  h.elapsed=Math.min(h.limit,h.elapsed+answerTime);
  h.left=Math.max(0,h.limit-h.elapsed);
  if(h.left<=1e-7)finish(g,null,true);
}
export function openNextTactic(g){
  if(g.challenge || g.banner || g.hazards.length || g.state!=='run')return;
  if(g.boss && g.coreCard && g.boss.z<=.78){
    const card=g.coreCard;
    g.coreCard=null;
    open(g,card,'shield',g.boss);
    return;
  }
  const step=g.routePlan[0];
  // Even with a zero gap, leave the feedback readable and let a touch lift
  // before another set of gates can enter the same hit area.
  if(!step || g.sortieClock+1e-8<step.at)return;
  g.routePlan.shift();
  if(step.kind==='lane')open(g,step.card,'lane');
  else{
    const e=g.spawnUnit(-.3*(g.x>0?1:-1),.61,0,'guard');
    e.max=e.hp=Math.max(195,e.max*1.71);
    e.chargeEscort=true;
    open(g,step.card,'shield',e);
  }
}
