// A sortie uses its own clock. Once a prompt has appeared, the teacher's time
// allowance is always measured in active real seconds, even in bullet time.
import { makeQuestion, canFly, canonical, selectedValue } from './questions.js';
import { seedRandom } from './lesson.js';
import { compact } from './flight.js';
const live = e => e.hp > 0;
const clamp = n => Math.min(1,Math.max(0,n));
export const laneCenter = (index,count) => (index+.5)*2/count - 1;
export function laneAt(x,count){
  const k=(x+1)*.5*count, i=Math.min(count-1,Math.max(0,Math.floor(k)));
  // The centre posts are physical gaps. Crossing a post is a miss, not a coin toss.
  return Math.abs(k-i-.5)>.466 ? -1 : i;
}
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
function open(g,card,kind,target=null){
  if(target)target.shield=true;
  g.turn++;
  g.challenge={card,kind,target,limit:g.delay,left:g.delay,elapsed:0,z:1,selected:-1,locked:-1};
  g.safe=Math.max(g.safe,.75);
  g.signal('tacticalOpen',g.challenge);
}
export function takeLane(g,index){
  const h=g.challenge;
  if(g.state!=='run' || h?.kind!=='lane' || !Number.isInteger(index) || index<0 || index>=h.card.list.length)return false;
  g.steer(laneCenter(index,h.card.list.length));
  h.locked=index;
  // Direct touch orders a short dash. Steering can still change the final lane.
  if(h.dash==null){h.dash=.66;h.approach=h.z;}
  return true;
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
  if(g.state!=='run' || g.challenge?.kind!=='shield')return false;
  const answer=canonical(g.challenge.card,value);
  return answer===null?false:finish(g,answer);
}
export function advanceTactics(g,dt,answerTime=dt){
  const h=g.challenge;
  const target=h?.kind==='shield'?.105:h?.kind==='lane'?.67:1;
  g.motionScale+=(target-g.motionScale)*(1-Math.exp(-dt*9.5));
  if(Math.abs(target-g.motionScale)<.0001)g.motionScale=target;
  if(g.banner && (g.banner.left-=dt)<=0)g.banner=null;
  if(!h){g.sortieClock+=dt;return;}
  // Steering and particles use the bounded flight step. The deadline uses
  // the share of real frame time billed to this visible question only.
  if(answerTime<=0)return;
  h.elapsed=Math.min(h.limit,h.elapsed+answerTime);
  h.left=Math.max(0,h.limit-h.elapsed);
  if(h.kind==='lane'){
    h.z=clamp(h.left/h.limit);
    if(h.dash!=null){h.dash=Math.max(0,h.dash-answerTime);h.z=Math.min(h.z,h.approach*h.dash/.66);}
    // A touch arriving on the final visible frame is still a valid dash order.
    // Re-aiming with a stick, arrow key or pointer cancels its target naturally.
    if(h.locked>=0){
      const target=laneCenter(h.locked,h.card.list.length);
      if(Math.abs(g.goal-target)>.001)h.locked=-1;
      else {
        // The touch dash may finish before the question timer. If a slow frame
        // is longer than the whole dash, the bounded physics step alone cannot
        // carry a plane across four lanes. Interpolate to the earlier deadline.
        const remaining=Math.min(h.left,h.dash);
        if(remaining<.42)g.x+=(target-g.x)*(answerTime/(remaining+answerTime));
      }
    }
    h.selected=laneAt(g.x,h.card.list.length);
    if(h.z<=1e-7)finish(g,h.selected<0?null:h.selected,h.selected<0);
  }else if(h.left<=1e-7)finish(g,null,true);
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
