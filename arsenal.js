import { compact, slots } from './flight.js';
import { trails } from './sectors.js';
const cap=(v,min,max)=>Math.max(min,Math.min(v,max));
const alive=e=>e.hp>0;
const flying=q=>!q.dead && q.z<1.13 && Math.abs(q.x)<1.48;
const barrels=[[1,2,3,3,3,3],[1,2,2,3,3,4],[3,4,4,4,5,5]];
const cadence=[4.5,9.75,5.6];
const strength=[2.12,1.04,.76];
export function salvoSize(g) {
  return Math.min(7,barrels[g.pilot][g.level-1]+Math.max(0,g.stats.split-Number(g.level>=2)))+(g.prism>0?2:0);
}
export function cadenceOf(g) {
  return cadence[g.pilot]*(1+.06*(g.level-1)+g.stats.speed*.19);
}
export function powerOf(g) {
  return 10*strength[g.pilot]*(g.base+g.stats.power*.24+.065*(g.level-1));
}
export function upgradeEffects(g) {
  if(g.pilot===2 && g.level>=3)g.stats.wing=Math.max(g.stats.wing, g.level>=6?4:g.level>=4?2:1);
  if(g.pilot===1 && g.level>=3)g.stats.arc=Math.max(g.stats.arc, g.level>=5?3:g.level>=4?2:1);
}
function launch(g,x,z,type,offset=0) {
  const hero=g.pilot,level=g.level;
  const crit=g.random()<Math.min(.85,g.stats.crit*.13);
  const salvo = type===0, ice = hero===2 && salvo;
  const q={x,z,type,crit,hero,level,tint:trails[hero],dx:offset*(ice?.54:.24),
    d:g.dmg*(type===2?3.2:type===1?.66:1)*(crit?3:1),
    pierce:hero===0 && salvo ? (level>=4?2:1) : 0,
    lockAfter:ice ? .21 : hero===1 && level>=2 ? .055 : .105,
    target:g.aim(x+offset*(ice?.26:.18),z,type),last:null};
  g.shots.push(q);
}
function splash(g,impact,q) {
  const frozen = q.type===2 && g.fused.has(3);
  const burst = q.hero===0 && q.type===0 && q.level>=4;
  if (!burst && !frozen && !(q.crit && g.fused.has(5))) return;
  const radius = burst ? .245 : .31;
  for(const e of g.foes){
    if(e===impact || !e.hp)continue;
    if((e.x-impact.x)**2+(e.z-impact.z)**2>radius*radius)continue;
    if(frozen)e.slow=.85;
    g.hit(e,q.d*(burst?.38:.60));
    if(frozen)g.signal('arc',[impact,e]);
  }
}
function chain(g,impact,q) {
  const count=g.stats.arc;
  if (!count || q.type!==0 && !(q.type===1 && g.fused.has(1)))return;
  // Per-bolt sequence tags remove the need for an array of visited enemies per hit.
  const stamp=++g.chainIndex;
  let from=impact;
  from.arcStamp=stamp;
  for(let i=0;i<count;i++) {
    let nearest=null,d2=.57**2;
    for(const e of g.foes) {
      if(e.arcStamp===stamp || e.hp<=0 || e.z>.98)continue;
      const n=(from.x-e.x)**2+(from.z-e.z)**2;
      if(n<d2){nearest=e;d2=n;}
    }
    if(!nearest)break;
    nearest.arcStamp=stamp;
    g.signal('arc',[from,nearest]);
    g.hit(nearest,q.d*(.79-.07*i));
    from=nearest;
  }
}
function physics(g,dt){
  for(const q of g.shots){
    let e=q.target;
    if (!e || !e.hp || e.z<q.z-.05 || e===q.last) {
      q.target=e=g.aim(q.x,q.z,q.type);
      if(e===q.last) q.target=e=null;
    }
    const step=dt*(q.type===2?1.73:q.hero===1?2.87:q.hero===2?2.04:2.24);
    if(e && q.z>=q.lockAfter){
      const turn=q.hero===1 && q.level>=2?3.44:2.06;
      q.dx=cap((e.x-q.x)/Math.max(.035,e.z-q.z),-turn,turn);
    }
    q.x+=step*q.dx;
    q.z+=step;
    if(!e || q.z<e.z-.032 || Math.abs(q.x-e.x)>(e.kind==='boss'? (e.frigate?.235:.41):e.captain?.168:.115))continue;
    const boss=e.kind==='boss';
    q.dead=true;
    const lock=boss && Math.abs(g.x-e.x)<.23;
    if(q.hero===2 && !boss)e.slow=.2+.07*q.level;
    g.hit(e,q.d*(lock?1.8:1));
    if(g.state!=='run')return;
    g.signal('spark',q);
    splash(g,e,q);
    chain(g,e,q);
    if(!boss && q.pierce>0){
      q.dead=false;
      q.pierce--;
      q.d*=.78;
      q.last=e;
      q.z=Math.max(q.z,e.z+.048);
      q.target=null;
    }
  }
  compact(g.shots,flying);
  compact(g.foes,alive);
}
export function beamVolley(g,ultimate=false) {
  // The active lines are also used for drawing and for target tests.
  const pattern = ultimate ? ['phoenix','grid','zero'][g.pilot] : ['lava','cross','prism'][g.pilot];
  const duration=ultimate?1.04:.375;
  const lanes=g.pilot===0?[g.x-.24,g.x,g.x+.24]:g.pilot===1?[-.72,-.36,0,.36,.72]:[g.x-.35,g.x+.35];
  const scale=1+g.stats.pulse*.33;
  g.nova={pattern,lanes,x:g.x,life:duration,duration,ultimate,pilot:g.pilot};
  if(!ultimate)g.signal('laser');
  for(const e of g.foes){
    if(!e.hp || e.z<0 || e.z>1.15)continue;
    if(!ultimate && !lanes.some(x=>Math.abs(e.x-x)<.16))continue;
    if(g.pilot===2)e.slow=ultimate?3:1.45;
    g.hit(e,ultimate?(g.pilot===0?1200:360)*scale:g.dmg*(g.pilot===0?3.2:2.3));
  }
  compact(g.foes,alive);
  const b=g.boss;
  if(!b || !b.hp || b.z>.86)return;
  if(ultimate) g.hit(b,[880,530,650][g.pilot]*scale);
  else if(lanes.some(x=>Math.abs(b.x-x)<.33)) g.hit(b,g.dmg*(g.pilot===0?6:8));
}
export function fireArsenal(g,dt){
  if((g.level>=5 || g.fused.has(2)) && (g.laserTime-=dt)<=0 && !g.nova){
    g.laserTime=g.level===6?1.72:2.54;
    beamVolley(g);
    if(g.state!=='run')return;
  }
  if((g.fire-=dt)<=0){
    g.fire+=1/(g.rate*g.boost);
    const n=g.projectiles;
    for(let i=0;i<n;i++) {
      const offset=i-(n-1)*.5;
      launch(g,g.x+offset*(g.pilot===0?.104:.057),.037,0,offset);
    }
    g.signal('fire');
  }
  if((g.wfire-=dt)<=0){
    g.wfire+=(g.pilot===2 && g.level>=4?.201:.32)/g.boost;
    const form=slots(g.stats.wing,g.x,g.formation);
    for(let i=1;i<form.length;i++)launch(g,form[i][0],form[i][1],1);
  }
  if((g.stats.rocket || g.level>=4) && (g.salvo-=dt)<=0){
    g.salvo+=1.6;
    const n=g.stats.rocket+(g.fused.has(0)?2:0)+Number(g.level>=4);
    for(let j=0;j<n;j++)launch(g,cap(g.x+(j%2?1:-1)*(.12+.035*j),-.98,.98),.008,2,j%2?1:-1);
  }
  physics(g,dt);
}
