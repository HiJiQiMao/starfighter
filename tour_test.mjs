import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, safeLane } from './flight.js';
import { codeKeys, migrateLog, ranks, settle, nextObjective } from './campaign.js';
const bank = Array.from({length:8},(_,i)=>({name:'语文',row:['题'+i,'甲','乙','丙','丁','示例解析']}));
const flight = (mission=0,tour=1,branch=1,pilot=0,levels=[5,5,5,5],difficulty=1) => new Flight(levels,()=>{},{mode:'expedition',mission,tour,branch,pilot,difficulty,bank});
function autopilot(g) {
  const seen=new Set();const trace=[];
  for(let tick=0;tick<90*180;tick++) {
    if(g.state==='loot'||g.state==='end')break;
    if(g.state==='question') { trace.push(g.gate.q.row[0]+'-'+g.gate.right);g.answer(g.gate.right); }
    if(g.state==='run') {
      for(const e of g.foes)if(e.role)seen.add(e.role);
      const safe=safeLane(g.hazards,g.x);
      if(safe!=null) g.steer(safe);
      else if(!g.hazards.some(h=>!h.done))g.steer(g.orbs.find(o=>o.z>-.01 && o.z<.48)?.x ?? g.boss?.x ?? 0);
      if(g.energy===100 && g.boss && g.boss.z<.78) g.pulse();
    }
    g.tick(1/90);
    if(tick%150===0)trace.push([g.hp,g.cash,g.points,g.kills,g.foes.length]);
  }
  return {seen,trace};
}
test('旧星级、称号、收集与存档迁移不丢失，首奖不可重复领取',()=>{
  const stars=[2,3,0,0,0,0];const legacy=migrateLog({version:1,clears:[[true,true]],title:999},stars);
  assert.deepEqual(legacy.stars[0],[2,1,1]);assert.equal(legacy.title,0);
  assert.deepEqual(migrateLog(legacy,stars),legacy);
  assert.equal(ranks(legacy)[1][2],true); assert.ok(nextObjective(legacy).includes('3'));
  const g=flight();Object.assign(g,{missionStars:3,kills:30,defeated:1,fused:new Set([0,1,2,3,4,5])});
  const a=settle(legacy,g,stars);const b=settle(a.next,g,stars);
  assert.equal(a.bonus,30);assert.equal(b.bonus,0);assert.equal(a.gained,6);assert.equal(b.gained,0);
  assert.equal(ranks(a.next)[4][2],true);assert.deepEqual(stars,[2,3,0,0,0,0]);
  assert.deepEqual(migrateLog('damaged',null).stars[1],[0,0,0]);
});
test('战役任务不进入普通玩法，三档与两条分支隔离',()=>{
  const normal=new Flight([0,0,0,0],()=>{},{mode:'survival',tour:2,branch:1});
  normal.spawn();assert.equal(normal.tour,0);assert.ok(normal.foes.every(e=>!e.role));
  assert.equal(flight(1,1,0).shield,1);assert.equal(flight(1,1,1).shield,0);
  const g=flight(1,0,1);g.spawn();assert.equal(g.branch,0);assert.ok(g.foes.every(e=>!e.role));
});
test('四类特种机均可识别，破盾、分裂、维修和追踪规则生效',()=>{
  const g=flight();for(let i=0;i<4;i++)g.spawn();
  assert.deepEqual(new Set(g.foes.map(e=>e.role).filter(Boolean)),new Set(codeKeys));
  const role=k=>g.foes.find(e=>e.role===k);
  const guard=role('guard'),hp=guard.hp;g.hit(guard,12);assert.equal(guard.hp,hp);g.hit(guard,guard.armor+3);assert.equal(guard.hp,hp-3);
  const fork=role('fork');g.hit(fork,1000);assert.equal(g.foes.filter(e=>e.fragment).length,2);g.hit(fork,10);assert.equal(g.eliteKills,1);
  const seeker=role('seeker'),medic=role('medic');g.foes=[seeker,medic];g.fire=999;g.wfire=999;g.waveAt=100;
  Object.assign(seeker,{x:-.45,z:.66,hp:1});Object.assign(medic,{x:-.45,z:.66,home:-.45,healAt:0});g.tick(.01);
  assert.ok(seeker.hp>1 && seeker.x>-.45);seeker.z=.36;g.tick(.01);const x=seeker.x;g.tick(.01);assert.equal(seeker.x,x);
});
test('三阶段特殊攻击，每种难度都有足够的预警和可达安全区',()=>{
  let count=0;
  for(let tour=1;tour<=2;tour++)for(let phase=0;phase<3;phase++)for(let d=0;d<3;d++) {
    const g=flight(2,tour,1,0,[0,0,0,0],d);g.boss={phase,attacks:0};
    for(let i=-91;i<=91;i++) for(let a=0;a<4;a++) {
      g.x=i*.01;g.hazards.length=0;g.warn();const dest=safeLane(g.hazards,g.x)??g.x;
      assert.ok(g.hazards.every(h=>Math.abs(h.x-dest)>h.r && h.life>=1.4));
      assert.ok(Math.abs(dest-g.x)/2.65+.2<g.hazards[0].life);assert.ok(g.dangerAt>=g.t+g.hazards[0].life+.34);count++;
    }
  }
  console.log('可达炮击安全区',count);
});
test('固定随机种子让挑战航线不受渲染和音效随机数影响',()=>{
  const g=flight(0,2), a=autopilot(g);for(let i=0;i<1500;i++)Math.random();const b=autopilot(flight(0,2));
  assert.deepEqual(a,b);assert.equal(g.answered,6);assert.equal(g.defeated,1);
});
test('六关 × 两档 × 两线 × 三位领航员实战，每项特殊目标都可以达成',()=>{
  const cleared=new Set();let n=0, complete=0;
  for(let m=0;m<6;m++)for(let t of [1,2])for(let r of [0,1])for(let p=0;p<3;p++) {
    const g=flight(m,t,r,p);const {seen}=autopilot(g);n++;
    assert.ok(seen.size>=3);assert.equal(g.state,'loot',JSON.stringify([m,t,r,p,g.hp,g.state]));assert.equal(g.correct,6);
    const prize=settle(migrateLog(null,[]),g,[]);
    if(prize.fulfilled){cleared.add(m+'-'+t);complete++;}
  }
  console.log('飞行完成',n,'目标完成',complete,'不同任务',cleared.size,[...cleared]);assert.equal(cleared.size,12);
});
import { FlightTrace } from './replay.js';
test('操作回放按原始步长重现键盘、拖动、答题和大招，不依赖播放速度',()=>{
  const levels=[5,5,5,5],options={pilot:2,mode:'expedition',mission:3,tour:2,branch:1,bank};
  const events=[];const g=new Flight(levels,k=>events.push(k),options);
  const trace=new FlightTrace(levels,options);
  const act=(key,value)=>{trace.input(key,value);g[key](value);};
  for(let i=0;i<18000 && g.state!=='loot' && g.state!=='end';i++) {
    if(g.state==='question')act('answer',g.gate.right);
    if(g.boss && g.energy>=100)act('pulse');
    if(i%9===0)act('steer',safeLane(g.hazards,g.x)??g.boss?.x??0);
    const dt=(i%3===0?1/140:1/94),dir=i%16===0?-1:i%23===0?1:0;
    trace.step(dt,dir);g.tick(dt,dir);
  }
  assert.equal(g.state,'loot');assert.ok(trace.pages.length>1);assert.ok(events.includes('pulse'));
  for(const step of [.013,.1,.4,129]){
    const signals=[];const play=trace.replay(k=>signals.push(k));
    for(let i=0;i<26000 && !play.done;i++)play.advance(step);
    assert.ok(play.done);assert.deepEqual(signals,events);assert.equal(play.elapsed,trace.duration);
    for(const key of ['cash','points','kills','hp','energy','x','tilt','t','correct','state','missionStars','dodges','supplies','eliteKills'])assert.equal(play.game[key],g[key],key);
  }
});
test('静止输入合并且内存设有上限，异常长局不影响实际飞行',()=>{
  const trace=new FlightTrace([0,0,0,0],{});for(let i=0;i<3600;i++)trace.step(.01,0);
  assert.equal(trace.size,1);assert.ok(trace.duration>35.99);
  for(let i=0;i<140000;i++)trace.input('steer',i%2);
  assert.ok(trace.full);assert.equal(trace.pages.length,0);assert.throws(()=>trace.replay());
});
