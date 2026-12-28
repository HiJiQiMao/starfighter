// The scene clock of a touch-led class never advances the flight simulation.
// These visual patrols cannot score, absorb damage, spend cooldowns or draw a question.
const pi=Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const trail=['#ff9e42','#48efff','#99c9ff'];
// Reading flight has its own scenery clock. The next encounter, score, hull,
// buffs and answer deadline stay independent of time spent looking at a card.
export const sceneClock = g => g.time+(g.readingTime || 0);
// Make room above the doors for the co-op carrier. Its hull, laser endpoint
// and hit effect follow the same depth throughout the return to combat.
export function carrierDepth(g) {
  const b=g.boss;
  if (!g.auto || g.mode!=='coop' || g.answerMode!=='fly') return b.z;
  return b.z+.32*g.readFocus*g.readFocus;
}
export function cruiseReading(g,dt) {
  const step=Math.min(.1,Math.max(0,dt))*(g.motionScale ?? 1);
  g.road+=step*.38;
  // Enemy paths use time in solo. Keep the cosmetic clock independent.
  if (g.pair) g.time+=step;
  else g.readingTime=(g.readingTime || 0)+step;
}
export function advancePatrol(g,dt){
  if(!(dt>0))return;
  const forward=Math.min(dt,.1)*(g.motionScale ?? 1);
  const scene=g.sceneTime+=forward;
  g.road+=forward*.31;
  g.time=scene;
  const b=g.boss,attack=g.attack;
  if(b?.hp){
    b.x=(g.pair?.118:.27)*Math.sin(scene*.72);
    b.flash=Math.max(0,b.flash-dt);
  }
  if(attack){
    attack.age+=dt;
    if(!attack.impacted && attack.age>=.43){
      attack.impacted=true;
      if(g.mode==='duel'){
        for(let i=0;i<2;i++)if(attack.hit[i])g.signal('boom',{x:g.members[1-i].x,z:0,kind:'fly'});
      }else if(b?.hp)g.signal('boom',{x:b.x,z:carrierDepth(g),kind:'tank'});
    }
    if(attack.age>=1.16)g.attack=null;
  }
  const active=g.people;
  for(let i=0;i<active.length;i++){
    const p=active[i], side=i?1:-1, triggered=attack?.hit[i];
    if (p.lane || (g.state==='question' && p.answer!==null)) continue;
    const t=triggered?clamp(attack.age/.92):0;
    const leap=Math.sin(pi*t);
    const drift=scene*1.23+i*2.41;
    const seek=g.pair?side*(.61+.089*Math.sin(drift)-leap*.119):(g.mode==='raid'?.212:.298)*Math.sin(scene*.94);
    p.tilt=p.hp?.29*Math.cos(drift)*side*(1-g.readFocus):0;
    if(p.hp)p.x+=(seek-p.x)*(1-Math.exp(-Math.min(dt,.1)*6));
    // The classroom control strip and the lower cards leave less vertical
    // space during a race. Keep the roll and use a shorter forward lunge.
    p.dive=leap*(g.mode==='relay' ? (g.lesson?.type==='race'?.26:.73) : 1);
    p.roll=t>0 && t<1 ? side*pi*2*t*t*(3-2*t) : 0;
  }
}
export function launchStrike(g,ok){
  if(!g.auto || g.practice)return;
  const hit=ok.map((v,i)=>v && i!==g.rescue && !!g.people[i].hp);
  if(!hit.some(Boolean))return;
  const cut=hit.findIndex((v,i)=>v && g.people[i].streak%3===2);
  const side=cut>=0?cut:hit.indexOf(true), leader=g.people[side];
  const sync=g.answerSync;
  const type=sync?'sync':g.rescue!=null?'rescue':g.mode==='duel'?'duel':g.mode==='relay'?'rush':'raid';
  g.attack={hit,side,type,cut:cut>=0,age:0,impacted:false,turn:g.turn,hero:leader.hero,streak:leader.streak};
  g.signal('strike',g.attack);
}
function beam(segment,x,z,tx,tz,thickness,color){
  segment(x,z,tx,tz,thickness*1.7,color,1.36);
  segment(x,z,tx,tz,thickness*.61,'#ffffed',1.48);
}
// Both renderers project identical world coordinates. A direct hit follows a
// curved approach, two simultaneous answers converge on one central heavy beam.
export function cruiseEffects(g,segment){
  const n=g.pair?2:1;
  for(let i=0;i<n;i++){
    const actor=g.pair?g.people[i]:g;
    if (!actor.hp) continue;
    const tip=g.boss?.x ?? actor.x*.52;
    for (let j=0;j<3;j++) {
      const t=(sceneClock(g)*1.3+j/3)%1, end=t+.06;
      segment(actor.x+(tip-actor.x)*t,t,actor.x+(tip-actor.x)*end,end,.05,i?'#63defa':'#ffd078',1.24);
    }
  }
}
export function patrolEffects(g,segment){
  if (g.state==='question' && (g.readPause || g.answerMode==='fly')) return;
  const b=g.boss,a=g.attack,ps=g.people,core=b?carrierDepth(g):1;
  for(let i=0;i<ps.length;i++){
    const p=ps[i];if(!p.hp)continue;
    const tint=g.pair?i?'#4ddfff':'#ff6657':trail[p.hero],side=i?1:-1;
    const z=(p.dive||0)*.081,tx=b?.hp?b.x:g.pair?side*.25:0,tz=b?.hp?core:1;
    for(let j=0;j<3;j++){
      const t=(g.sceneTime*1.15+j/3)%1;
      const x=p.x+(tx-p.x)*t;
      segment(x,z+t*tz,x+(tx-p.x)*.082,z+(t+.082)*tz,.058,tint,1.22);
    }
    if(!a?.hit[i])continue;
    const f=clamp(a.age/1.12), width=.054+.11*Math.sin(pi*f);
    if(a.type==='sync'){
      beam(segment,p.x,z,0,.14,width,tint);
      if(!i)beam(segment,0,.14,b.x,core+.12,width*2.2,'#61eefe');
      continue;
    }
    const target=b?.hp||b?.downTurn===a.turn;
    const endX=a.type==='duel'?ps[1-i].x:target?b.x:0;
    const endZ=a.type==='duel'?.012:target?core:.96;
    if(a.type==='rescue'){
      beam(segment,p.x,z,ps[1-i].x,.015,width*.8,'#5afaba');
    }
    for(let j=0;j<(a.cut?7:4);j++){
      const head=(a.age-j*.056)*1.97;
      if(head<0 || head>1.26)continue;
      const arc=a.type==='duel'?.16+.035*j:.072;
      const spread=(j%2?1:-1)*(.13+.04*j);
      let prevX,prevZ;
      for(let l=0;l<=5;l++){
        const k=clamp(head-l*.05),h=Math.sin(pi*k);
        const x=p.x+(endX-p.x)*k+h*spread,depth=z+(endZ-z)*k+h*arc;
        if(l)segment(prevX,prevZ,x,depth,l===1?.157:.11*(1-l*.16),l===1?'#fff9e1':tint,1.36);
        prevX=x;prevZ=depth;
      }
    }
    if(a.cut && f>.17 && f<.88)beam(segment,p.x,z,endX,endZ,width,tint);
  }
}

// Frame the active lane away from the question. These are projection offsets,
// never changes to resolution or to the hit coordinates of a running game.
const rightLane={x:.246,y:-.043},highLane={x:0,y:-.121},lowerLane={x:0,y:.078};
const wideRaid=(w,h)=>w>=840 && h>=480 && w/h>=1.24;
// A portrait layout puts the question at the top. Reposition the cosmetic
// target on entry / resize, so fire, hits and the wreck all follow its core.
export function frameRaid(s,w,h){
  if(s?.auto && s.mode==='raid' && s.boss)s.boss.z=wideRaid(w,h)?.66:.246;
}
export function patrolFrame(s,w,h){
  if(!s?.auto)return null;
  if(s.mode==='raid' && wideRaid(w,h))return rightLane;
  if(s.mode==='coop')return lowerLane;
  if(s.mode==='relay' && (!s.lesson||s.lesson.type==='race')&&s.members.length<=4 && h>=480)return highLane;
  return null;
}
