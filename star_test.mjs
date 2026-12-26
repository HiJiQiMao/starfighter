import assert from 'node:assert/strict';
import { starChart, starStage, readVoyage, finishVoyage, sectors, patterns, doctrine, roles, objectives } from './sectors.js';
import { starCodes } from './campaign.js';
import { StarFlight } from './star-flight.js';
import { safeLane } from './flight.js';
import { launchBarrage, guideBarrage, approachX } from './barrage.js';
import { starEffects } from './star-fx.js';
import { transitProfile } from './sector-geometry.js';
const blank=[0,0,0,0];
const flight=(id, opts={}, signal=()=>{})=>new StarFlight(blank,signal,{id,...opts});
const finite=(...values)=>values.every(Number.isFinite);
assert.equal(starChart.length,100);
assert.equal(new Set(starChart.map(l=>l.title)).size,100);
assert.equal(new Set(sectors.map(s=>s.boss)).size,10);
assert.equal(starChart.filter(l=>l.elite).length,10);
assert.equal(starChart.filter(l=>l.flagship).length,10);
assert.equal(new Set(starChart.map(l=>[l.path,l.order,l.roster.join('/'),l.goal].join(':'))).size,100);
for(const i of [0,101,1000,undefined,null,NaN,'1',1.1])assert.throws(()=>starStage(i));
for(const [i,s] of sectors.entries()){
  assert.equal(s.levels.length,10);
  assert.ok(s.levels[4].elite && s.levels[9].flagship);
  assert.equal(s.phases.length,3);
  assert.equal(new Set(s.phases).size,3);
  assert.ok([...s.phases].every(k=>patterns[k]));
  if(s.zone===2)for(const band of transitProfile(s)){
    assert.ok(band.points.length>=3 && band.points.every(([x,y])=>finite(x,y)));
    assert.match(band.shade,/^#[0-9a-f]{6}$/i);
  }
  for(const [j, l] of s.levels.entries()){
    assert.equal(l.id,i*10+j+1);
    assert.equal(starStage(l.id),l);
    assert.ok(l.roster.every(role=>starCodes[role]));
    assert.ok(l.order && [...l.order].every(k=>patterns[k]));
    assert.ok(objectives[l.goal]);
  }
}
const old=[3,1,2,0,3,0], fresh=readVoyage(null,old);
assert.equal(fresh.unlocked,4);
assert.equal(readVoyage(JSON.parse(JSON.stringify(fresh))).unlocked,4);
assert.equal(readVoyage({version:1,stars:[9,2,2],unlocked:100,veteran:15}).unlocked,1);
assert.equal(readVoyage({version:3,stars:[3,3,3]}).unlocked,1);
assert.deepEqual(old,[3,1,2,0,3,0]);
assert.equal(fresh.stars.reduce((a,b)=>a+b),0);
const score={sortie:starStage(4),defeated:1,quiz:true,correct:3,answered:3,finishHull:50,max:100};
assert.equal(finishVoyage(fresh,{...score,sortie:starStage(5)}),0);
assert.equal(finishVoyage(fresh,{...score,defeated:0}),0);
assert.equal(finishVoyage(fresh,score),3);
assert.equal(finishVoyage(fresh,{...score,finishHull:1,correct:2}),1);
assert.equal(fresh.unlocked,5);
assert.equal(fresh.stars[3],3);
assert.equal(readVoyage(fresh).unlocked,5);
let segments=0;
function segment(x,z,u,v,r,tint,y){
  assert.ok(finite(x,z,u,v,r,y) && r>=0,`bad effect ${[x,z,u,v,r,y]}`);
  assert.match(tint,/^#[0-9a-f]{6}$/i);
  segments++;
}
const rock=(x,y,r,f)=>assert.ok(finite(x,y,r,f) && r>0);
for(let pilot=0;pilot<3;pilot++){
  const signatures=new Set();
  for(let rank=1;rank<=6;rank++){
    const g=flight(1,{rank,pilot});
    assert.equal(g.level,rank);
    assert.ok(doctrine[pilot][rank-1]);
    g.tick(.01);
    signatures.add([g.dmg,g.rate,g.stats.wing,g.stats.arc,g.projectiles].join(':'));
    assert.ok(g.shots.every(p=>p.hero===pilot && p.level===rank));
    if(pilot===0)assert.ok(g.shots[0].pierce>=1);
    if(pilot===1 && rank>=3)assert.ok(g.stats.arc>=1);
    if(pilot===2 && rank>=3)assert.ok(g.stats.wing>=1);
    if(rank>=5){g.laserTime=0;g.tick(.01);assert.equal(g.nova.pattern,['lava','cross','prism'][pilot]);}
    g.energy=100;
    assert.equal(g.pulse(),true);
    if(rank===6){
      assert.equal(g.nova.pattern,['phoenix','grid','zero'][pilot]);
      assert.ok(g.over>=4.5);
    }
    for(let frame=0;frame<65;frame++) {
      segments=0;starEffects(g,segment,rock);assert.ok(segments>0 && segments<1024);
      g.tick(1/60);
    }
  }
  assert.equal(signatures.size,6);
}
let lanes=0;
for(const difficulty of [0,1,2])for(const sector of sectors){
  const g=flight((sector.index+1)*10,{difficulty});g.encounter();
  for(const phase of [0,1,2])for(const type of Object.keys(patterns))for(let ix=-9;ix<=9;ix++){
    g.boss.x=Math.sin(ix)*.41;g.boss.phase=phase;g.hazards.length=0;
    g.x=ix/10;
    launchBarrage(g,type,ix+9);
    assert.ok(g.hazards.length>0 && g.hazards.length<=5);
    for(const h of g.hazards){
      assert.ok(h.r>0 && h.life>=1 && finite(h.x,h.t,h.r,h.origin));
      if(type==='b' || type==='h')h.t=.72;
    }
    guideBarrage(g,.72);
    const lane=safeLane(g.hazards,g.x)??g.x;
    assert.ok(Math.abs(lane)<=.91);
    for(const h of g.hazards){
      assert.ok(Math.abs(lane-h.x)>h.r,`no gap ${type} ${lane} ${h.x} ${h.r} at stage ${g.sortie.id}`);
      assert.ok(Math.abs(approachX(h,1)-h.x)<1e-10);
      assert.ok(Math.abs(lane-g.x)<=2.65*h.t,'reachable using only arrow keys');
    }
    if(ix===0) {segments=0;starEffects(g,segment,rock);assert.ok(segments<1024);}
    lanes++;
  }
}
for(const hit of [true,false]){
  const g=flight(61);g.safe=0;
  launchBarrage(g,'r',0);
  const x=hit?g.hazards.at(-1).x:safeLane(g.hazards,g.x)??g.x;
  g.x=g.goal=x;
  for(let n=0;n<141;n++)g.tick(1/60);
  assert.equal(g.dodges,Number(!hit),'one reward for the complete shower');
}
const observedRoles=new Set(),observedPatterns=new Set();
let phases=0, cleared=0, finalHP=0, specials=0;
const tripleStars=new Set();
function navigate(id,pilot){
  const transformed=[],salvos=new Set();
  const g=flight(id,{pilot},(kind,v)=>{
    if(kind==='fracture')transformed.push(v.phase);
    if(kind==='warn'){
      const h=g.hazards.find(h=>!h.done);observedPatterns.add(h.type);
      if(g.boss && g.sortie.flagship)salvos.add(g.boss.phase);
    }
  });
  for(let i=0;i<90*60 && g.state==='run';i++){
    if(i%9===0){
      let x=g.boss?.x??(g.orbs[0]?.z<.35?g.orbs[0].x:Math.sin(g.t*1.42)*.59);
      if(g.hazards.some(h=>!h.done && h.t<.97))x=safeLane(g.hazards,g.x)??g.x;
      g.steer(x);
      if(g.energy===100 && (!g.boss || g.boss.z<.76))g.pulse();
      for(const e of g.foes)if(e.role)observedRoles.add(e.role);
      assert.ok(g.shots.length<245 && g.foes.length<=40 && g.hazards.length<=5, `stage ${id} ${g.t}: Q=${g.shots.length} E=${g.foes.length} H=${g.hazards.map(h=>[h.type,h.done,h.t])}`);
    }
    g.tick(1/60);
  }
  assert.ok(finite(g.t,g.hp,g.level,g.energy,g.points,g.kills));
  assert.equal(g.state,'clear',`stage ${id}, craft ${pilot} ended in ${g.state} at ${g.t}`);
  if(g.sortie.flagship){
    assert.deepEqual(transformed,[1,2]);
    assert.deepEqual([...salvos],[0,1,2],`missing flagship phase in ${id}`);
    phases+=salvos.size;
  }
  if(g.sortie.elite){assert.equal(g.boss.captainsDown,2);specials++;}
  assert.equal(g.defeated,1);
  cleared++;finalHP+=g.finishHull;
  // Run the real scoring rule. A route with impossible medals could still be clearable.
  if(finishVoyage({stars:Array(100).fill(0),unlocked:id},g)===3)tripleStars.add(id);
  return [g.points,g.kills,g.finishHull,g.t,g.dodges,g.perfect,g.casts];
}
for(let pilot=0;pilot<3;pilot++)for(let id=1;id<=100;id++)navigate(id,pilot);
assert.equal(phases,90);
assert.equal(specials,30);
assert.equal(tripleStars.size,100,'Unreachable three-star objectives: '+starChart.filter(s=>!tripleStars.has(s.id)).map(s=>s.id));
assert.deepEqual([...observedRoles].sort(),Object.values(roles).sort());
assert.deepEqual([...observedPatterns].sort(),Object.keys(patterns).sort());
console.log(`Star chart: ${cleared} / 300 clears, ${tripleStars.size} stages with 3 stars, ${phases} flagship phases, ${specials} double escorts, ${lanes} safe lanes, ${observedRoles.size} roles, ${observedPatterns.size} patterns, avg final hull ${Math.round(finalHP/cleared)}`);
assert.deepEqual(navigate(100,1),navigate(100,1),'repeatable seeded route');
