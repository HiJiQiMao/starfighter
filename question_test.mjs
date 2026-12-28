// Rule and save compatibility for all seven classroom exercises, without a DOM.
import assert from 'node:assert/strict';
import schema from './desktop/question-schema.cjs';
import { normalizeRows, questionSheet } from './bank.js';
import { makeQuestion, canonical, selectedValue, answerText, questionTable, kindOf, canFly, rawQuestionRows } from './questions.js';
import { analyze, reviewCards, packLesson, unpackLesson, reviewProfile, defaults, teamLabels, seedRandom } from './lesson.js';
import { checkpoint, resumeCheckpoint } from './checkpoint.js';
import { Flight } from './flight.js';
import { FlightTrace } from './replay.js';
import { StarFlight } from './star-flight.js';
import { Squad } from './squad.js';
import { gateX, gateHalfSpan, gateOpacity, pilotScale, cruiseRate, laneState, approachQuestion, swipeLane, aimLane, advanceLane } from './lanes.js';
import { laneAt, laneCenter } from './tactics.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBgGp6vAAAAABJRU5ErkJggg==';
const input=[['乘积','12','14','15','11','三四十二'],['太阳是恒星','对','','','','','判断'],['利润','-0.50','','','','','数字填空'],['质数','3|2','6','8','1','只有两个因数','多选'],['四季','春|夏|秋|冬','','','','','排序'],['冰淇淋','Ice Cream','','','','英文','拼写'],['图块','白','黑','红','','','配图',png]];
const {rows,warnings}=normalizeRows(input);assert.deepEqual(warnings,[]);assert.equal(rows.length,7);
const kinds=['single','judge','number','multi','order','spell','image'];
const bank=rows.map(row=>({row,name:'测试'}));
assert.deepEqual(rows.map(kindOf),kinds);assert.equal(rows[1][2],'错');
assert.deepEqual(rows.map(canFly),[true,true,false,false,false,false,false]);
for(const opts of [false,true])assert.deepEqual(normalizeRows(questionTable(rows,opts)).rows,rows);
assert.deepEqual(rawQuestionRows({questions:[{prompt:'选',answer:['1','2'],options:['2','3','1'],type:'multi'}]})[0].slice(0,3),['选','1|2','3']);
assert.deepEqual(normalizeRows(await questionSheet({size:125,name:'题库.json',text:async()=>JSON.stringify({format:'starfighter.banks',version:1,banks:[{rows}]})})).rows,rows);
for(const invalid of [ ['A','1.2.3','','','','','number'],['A','强|强','','','','','order'],['A','3|4','4','','','','multi'],['A','A','B','','','','image'],['A','A','B','','','','image','https://invalid.invalid/1.png'],['A','B','C','','','','unknown'],['A','A','B','','','','image','SFIMG1:2',png]]){
  assert.equal(normalizeRows([invalid]).warnings.length,1);
}
assert.equal(schema.decimal('-.5'),'-0.5');assert.equal(schema.decimal('－００．５００'),'-0.5');assert.equal(schema.decimal('-0.00'),'0');
assert.equal(schema.decimal('1'.repeat(48)),'1'.repeat(48));assert.equal(schema.decimal('.'+'1'.repeat(47)),null);
assert.equal(schema.word('ＩＣｅ   Cream'),'ice cream');assert.equal(schema.word(null),null);
const rand=seedRandom(3712);
for(let i=0;i<55;i++)for(const item of bank){
  const q=makeQuestion(item,i%2,rand);assert.equal(canonical(q,q.right),q.right);assert.equal(selectedValue(q,q.right),item.row[1]);
  for(const bad of [null,undefined,true,{},-1,NaN])assert.equal(canonical(q,bad),null);
  if(q.kind==='order'||q.kind==='multi'){
    const indices=q.right.split('|').map(v=>q.list.indexOf(v));assert.equal(canonical(q,indices),q.right);
    assert.equal(canonical(q,[0,0]),null);assert.equal(canonical(q,[0,37]),null);
    if(q.kind==='multi')assert.equal(canonical(q,indices.reverse()),q.right);
    else {assert.notEqual(canonical(q,indices.reverse()),q.right);assert.equal(canonical(q,indices.slice(1)),null);assert.notEqual(q.list.join('|'),q.right);}
  }
}
const wrong=q=>!q.typed?(q.right+1)%q.list.length:q.kind==='number'?'0':q.kind==='spell'?'no':q.kind==='order'?q.list.join('|'):q.list[0];
for(const mode of ['relay','raid']){
  const plan={...defaults('warm'),teams:2,rounds:7,mode,lecture:true};
  const profile={plan,names:teamLabels(2),groups:[['小甲'],['小乙']],rows};
  assert.deepEqual(unpackLesson(packLesson(profile,true,true),6).rows,rows);
  const g=new Squad({...plan,lesson:plan,names:profile.names,groups:profile.groups,bank});
  const collect=p=>p.rows.map(row=>({row,name:'测试'}));
  for(let i=0;i<14;i++){
    g.question();g.tick(.25);const ok=i>=7;
    const a=ok?g.q.right:wrong(g.q);assert(g.choose(0,a));assert(g.awaiting);assert(!g.choose(0,g.q.right));
    const copy=named=>{const raw=checkpoint(g,profile,named);if(!named)assert(!raw.includes('小甲'));return resumeCheckpoint(JSON.parse(raw),[],collect).s;};
    assert.equal(copy(false).lead.answer,a);assert(g.control('reveal'));assert.equal(g.records.at(-1).status,ok?'right':'wrong');
    const restored=copy(true);assert.deepEqual(restored.records,g.records);assert.equal(restored.points,g.points);g.next();
  }
  assert(g.finished);const stats=analyze(g);assert.equal(stats.correct,7);assert.equal(stats.missed.length,7);
  const cards=reviewCards(g.records,stats);assert.equal(cards.filter(c=>c.exercise).length,4);assert.equal(cards.filter(c=>c.image).length,1);
  const again=reviewProfile(g,stats);assert.deepEqual(unpackLesson(packLesson(again,true),6).previous,again.previous);
}
for(const mode of ['duel','coop'])for(const q of bank){
  const g=new Squad({mode,bank:[q],names:['左','右'],rounds:2});g.question();assert(g.choose(1,g.q.right));assert(!g.choose(1,g.q.right));assert(g.choose(0,wrong(g.q)));
  assert.equal(g.correct,1);assert.equal(g.errors.length,1);assert.equal(g.state,'reveal');g.next();g.question();g.tick(13);assert.equal(g.errors.length,3);
}
for(const q of bank){
  const options={mode:'expedition',mission:0,tour:1,pilot:0,bank:[q],delay:6,timing:{first:0,gap:1},seed:145};
  const levels=[0,0,0,0];const g=new Flight(levels,()=>{},options),trace=new FlightTrace(levels,options);
  for(let n=0;n<150 && !g.correct;n++){
    trace.step(.01,0);g.tick(.01);
    if(g.state==='question'){trace.input('answer',g.gate.right);g.answer(g.gate.right);}
  }
  assert.equal(g.correct,1);const replay=trace.replay();replay.advance(100);assert(replay.done);assert.equal(replay.game.correct,1);assert.equal(replay.game.points,g.points);
}
const fly=(subset,extra={})=>new StarFlight([0,0,0,0],()=>{},{id:1,pilot:1,answerMode:'fly',bank:subset,delay:5,difficulty:0,timing:{first:0,gap:0},...extra});
const until=(g,condition,count=14000)=>{for(let i=0;i<count && !condition();i++)g.tick(.01);assert(condition(),JSON.stringify([g.state,g.t,g.turn,g.results?.length,g.boss?.hp]));};
for(let count=2;count<=4;count++)for(let i=0;i<count;i++)assert.equal(laneAt(laneCenter(i,count),count),i);
assert.equal(laneAt(0,2),-1);
for(const q of bank){
  for(const path of ['correct','wrong','timeout']){
    const g=fly([q]);until(g,()=>g.challenge);const h=g.challenge,card=h.card;
    const start=g.t,hp=g.hp;for(let i=0;i<70;i++)g.tick(.01);assert.equal(g.t,start);assert.equal(g.hp,hp);assert.equal(g.state,'run');assert(Math.abs(h.left-4.3)<1e-6);
    assert.equal(h.kind,canFly(q.row)?'lane':'shield');
    if(h.kind==='lane'){
      if(path==='correct')g.steer(laneCenter(card.right,card.list.length));
      if(path==='wrong'){assert(!g.takeLane(7));assert(g.takeLane(wrong(card)));}
      if(path==='timeout')assert.equal(h.selected,-1);
      until(g,()=>!g.challenge);assert(!g.takeLane(0));
    }else{
      assert(h.target.shield);const old=h.target.hp;g.hit(h.target,1e6);assert.equal(h.target.hp,old);
      assert(!g.charge(null));if(path!=='timeout')assert(g.charge(path==='correct'?card.right:wrong(card)));else until(g,()=>!g.challenge);
      assert(!h.target.shield);assert(!g.charge(card.right));if(path==='correct'){assert(h.target.hp<old);assert.equal(g.nova.pattern,'quantum');}
    }
    assert.equal(g.correct,Number(path==='correct'),q.row[0]+path);assert.equal(g.answered,1);assert.equal(g.results[0].timeout,path==='timeout');
    assert.equal(g.errors.length,1-g.correct);
  }
}
const lastDash=fly([bank[0]]);until(lastDash,()=>lastDash.challenge?.left<.018);
const finalGate=lastDash.challenge.card;lastDash.x=finalGate.right>1?-.88:.88;
assert(lastDash.takeLane(finalGate.right));until(lastDash,()=>!lastDash.challenge);assert.equal(lastDash.correct,1);
// A 440 ms tap-to-dash must still commit at the requested gate if the very
// next rendered frame is late, even with the answer clock nowhere near zero.
for(const stall of [.66,.83,2.9]){
  const g=fly([bank[0]]);until(g,()=>g.challenge);
  const {right,list}=g.challenge.card;assert.equal(list.length,4);
  g.x=g.goal=right>1?-.9:.9;assert(g.takeLane(right));
  for(let step=0;step<9;step++)g.tick(.1/9,0,stall/9);
  assert.equal(g.correct,1,`a ${stall}s frame must not redirect a dash`);
  assert.equal(g.results[0].choice,bank[0].row[1]);
}
const turnBack=fly([bank[0]]);until(turnBack,()=>turnBack.challenge);
const committed=turnBack.challenge.card.list[0];assert(turnBack.takeLane(0));turnBack.steer(.75);
assert(!turnBack.takeLane(3));until(turnBack,()=>!turnBack.challenge);assert.equal(turnBack.results[0].choice,committed);
const adjust=fly([bank[0]]);until(adjust,()=>adjust.lane);adjust.steer(-.75);
until(adjust,()=>adjust.lane.left<.11);assert.equal(adjust.lane.locked,-1);assert.equal(adjust.lane.z,.22);
const changed=adjust.lane.card.list[3];assert(adjust.takeLane(3));until(adjust,()=>!adjust.lane);assert.equal(adjust.results[0].choice,changed);
for(const mode of ['choice','fly']){
  const g=fly([bank[0]],{answerMode:mode});until(g,()=>g.challenge);const h=g.challenge;
  assert.equal(h.kind,mode==='fly'?'lane':'choice');const x=g.x,t=g.t,z=h.z;
  for(let i=0;i<250;i++)g.tick(.01,1);assert.deepEqual([g.x,g.t,h.z],[x,t,z]);assert(!g.pulse());
  if(mode==='choice'){assert(!g.takeLane(0));assert(g.charge(h.card.right));assert(!g.charge(1));}
  else {assert(!g.charge(1));assert(g.takeLane(h.card.right));until(g,()=>!g.lane);}
  assert.equal(g.points>=600,true);assert.equal(g.correct,1);assert.equal(g.answered,1);
}
const mixed=fly(bank);const expected=mixed.questionTotal;assert.equal(expected,4);
for(let i=0;i<expected;i++){
  until(mixed,()=>mixed.challenge);const a=mixed.challenge;
  if(a.kind==='lane')assert(mixed.takeLane(a.card.right));else assert(mixed.charge(a.card.right));
  until(mixed,()=>mixed.challenge!==a);
}
assert.equal(mixed.correct,expected);assert.equal(mixed.results.filter(r=>r.kind==='shield').length,2);
const free=fly([]);for(let n=0;n<2300;n++){free.tick(.01);assert(!free.challenge);}
assert(free.boss);assert.equal(free.answered,0);
console.log('PASS seven exercises, exact answers, JSON, review, replay, classes, checkpoints and 21 gate/shield paths');
// Idle visual flight never costs hit points or creates flight score while pupils think.
for(const mode of ['duel','coop','relay','raid']){
  const hits=[];const g=new Squad({mode,auto:true,readPause:false,delay:120,rounds:8,names:['甲','乙'],bank,signal:(k,v)=>{if(k==='strike')hits.push(v);}});
  g.question();const x=g.x,clock=g.t,hp=g.boss?.hp;
  for(let n=0;n<1800;n++)g.tick(.01);
  assert.notEqual(g.x,x);assert.equal(g.t,clock);assert.equal(g.boss?.hp,hp);assert.equal(g.points,0);assert.equal(g.lead.hp,100);
  const total=g.pair?2:4;
  for(let turn=0;turn<total;turn++){
    if(turn){g.next();g.question();}
    for(let i=0;i<g.people.length;i++)assert(g.choose(i,g.q.right));
    assert.equal(g.state,'reveal');assert.equal(hits.at(-1).turn,turn+1);
    g.tick(.19);assert(g.lead.dive>0);assert(g.lead.roll!==0);
  }
  assert(hits.at(-1).cut);assert.equal(hits[0].cut,false);
  assert.equal(g.kills,0);assert.equal(g.hazards.length,0);
}
const hold=defaults('teach');const teacher=new Squad({...hold,auto:true,lesson:hold,names:teamLabels(4),bank});teacher.question();
for(const action of ['discuss','await','reveal']){
  if(action==='discuss')teacher.control('discuss');
  if(action==='await'){teacher.control('discuss');teacher.choose(0,teacher.q.right);}
  if(action==='reveal')teacher.control('reveal');
  const x=[teacher.sceneTime,teacher.left,teacher.lessonTime,teacher.points,teacher.x];teacher.tick(1);assert.deepEqual(x,[teacher.sceneTime,teacher.left,teacher.lessonTime,teacher.points,teacher.x]);
}
console.log('PASS answer-led flight, four patrols, streaks and held clocks');
// Both pilots must see the whole deck, with no simultaneous copy of the same prompt.
const duel=(subset,opts={})=>new Squad({bank:subset,mode:'duel',different:true,names:['红方','蓝方'],rounds:100,original:true,...opts});
for(let n=2;n<=17;n++){
  const pool=Array.from({length:n},(_,i)=>({row:[`题 ${i}`,`正确 ${i}`,'错误','另一个'],name:'自选'}));
  const s=duel(pool);s.random=seedRandom(n);
  let last=[];
  for(let cycle=0;cycle<4;cycle++){
    const seen=[new Set(),new Set()];
    for(let t=0;t<n;t++){
      s.question();const cards=[s.questionFor(0),s.questionFor(1)];
      assert.notEqual(cards[0].q.row[0],cards[1].q.row[0]);
      for(const [i,card] of cards.entries()){
        assert.notEqual(card.q,last[i]);assert(!seen[i].has(card.q));
        if(!cycle && 2*t+1<n)assert(!seen[1-i].has(card.q));
        seen[i].add(card.q);last[i]=card.q;
      }
      assert(s.choose(1,cards[1].right));assert.equal(s.state,'question');assert(!s.choose(1,0));
      assert(s.choose(0,cards[0].right));assert.equal(s.state,'reveal');s.next();
      assert(!s.rivalShot);assert.equal(s.correct,s.turn*2);
    }
    assert.deepEqual(seen.map(a=>a.size),[n,n]);
  }
}
for(const subset of [[bank[0]],[bank[0],{row:['  乘积  ','5','6'],name:'同题'}]]){
  const s=duel(subset);s.question();assert(!s.different);assert.equal(s.questionFor(0),s.questionFor(1));
}
for(const opts of [{mode:'coop'},{mode:'relay'},{mode:'raid'},{different:false}]){
  const s=duel(bank,opts);s.question();assert(!s.different);assert.equal(s.questionFor(0),s.questionFor(1));
}
for(const a of bank)for(const b of bank){
  if(a===b)continue;
  const s=duel([a,b]);s.question();const [red,blue]=[s.q,s.questionFor(1)];
  assert(s.choose(1,wrong(blue)));assert.equal(s.errors.length,0);
  assert(s.choose(0,red.right));assert.deepEqual(s.members.map(p=>p.correct),[1,0]);
  assert.equal(s.errors[0].row,blue.q.row);assert.equal(s.errors[0].choice,selectedValue(blue,wrong(blue)));
  assert.equal(s.errors[0].who,'蓝方');assert.equal(s.members[1].hp,81);s.next();assert.equal(s.rivalShot.side,0);
  s.question();s.tick(13);assert.deepEqual(s.errors.slice(-2).map(e=>e.row),[s.q.q.row,s.partnerQuestion.q.row]);
  assert.deepEqual(s.errors.slice(-2).map(e=>e.choice),['未作答','未作答']);
}
// The same number can be correct on one side and incorrect on the other.
const sameSlot=duel([bank[0],{row:['另一题','一','二','三','四'],name:'自选'}]);sameSlot.question();
if(sameSlot.q.right===sameSlot.partnerQuestion.right){
  const q=sameSlot.partnerQuestion;q.list.push(q.list.shift());q.right=q.list.indexOf(q.q.row[1]);
}
assert(sameSlot.choose(0,sameSlot.q.right));assert(sameSlot.choose(1,sameSlot.q.right));
sameSlot.next();assert.equal(sameSlot.rivalShot.side,0);assert.equal(sameSlot.members[1].hp,81);
// A real classic route, including a dash, must play back with identical results.
for(const answerMode of ['fly','choice']){
  const options={mode:'expedition',pilot:0,mission:0,tour:1,seed:223,answerMode,bank:[bank[0]],timing:{first:0,gap:4}};
  const levels=[0,0,0,0],g=new Flight(levels,()=>{},options),trace=new FlightTrace(levels,options);
  const tick=()=>{g.tick(.01);trace.step(.01,0);};
  for(let i=0;i<500 && !g.gate;i++)tick();assert(g.gate);
  const pos=g.x,clock=g.t;
  for(let i=0;i<100;i++)tick();assert.equal(g.x,pos);assert.equal(g.t,clock);
  const key=answerMode==='fly'?'takeLane':'answer', value=g.gate.right;
  trace.input(key,value);g[key](value);
  for(let i=0;i<100;i++)tick();assert.equal(g.correct,1);assert.equal(g.answered,1);
  const copy=trace.replay();copy.advance(100);assert(copy.done);
  assert.deepEqual([copy.game.points,copy.game.correct,copy.game.x],[g.points,g.correct,g.x]);
}
console.log('PASS split duels, distinct prompts, both pilots, mixed formats, errors, manual attacks and solo replay');

// Each pilot owns a lane, even when the other card needs a different kind of input.
for (const mode of ['duel','coop']) for (const auto of [false,true]) for (const readPause of [false,true]) {
  const s=duel(bank.slice(0,2),{mode,auto,readPause,answerMode:'fly'});
  s.question();
  const [a,b]=s.people, clocks=[s.t,s.time,s.road], stats=[s.points,a.hp,b.hp,s.boss?.hp];
  const first=s.q.right, second=s.questionFor(1).right;
  assert(a.lane && b.lane);
  for (let k=0;k<50;k++)s.tick(.01);
  assert.equal(s.t,clocks[0]);assert.equal(s.time===clocks[1],readPause);assert.equal(s.road===clocks[2],readPause);
  assert.deepEqual([s.points,a.hp,b.hp,s.boss?.hp],stats);
  const ax=gateX(a.lane,first),bx=gateX(b.lane,second);assert(ax<0 && bx>0);
  s.aimGate(0,ax);assert.equal(a.lane.selected,first);assert.equal(b.lane.selected,-1);
  s.cancelGate(0,-1);assert.equal(a.lane.selected,-1);
  assert(s.choose(0,first));assert(!s.choose(0,(first+1)%a.lane.card.list.length));
  const depths=[a.lane.z,b.lane.z];
  s.tick(.2);assert.equal(s.state,'question');assert.equal(a.answer,null);
  assert(a.lane.z<depths[0]);
  if(readPause)assert.equal(b.lane.z,.22);
  else assert(b.lane.z<depths[1] && b.lane.z>a.lane.z);
  s.tick(.25);assert.equal(a.answer,first);assert.equal(a.lane,null);assert.equal(b.answer,null);assert.equal(a.x,ax);
  assert.equal(s.answered,0);assert.equal(s.correct,0);assert(!s.choose(0,first));
  s.tick(s.left-.01);assert(s.choose(1,second));s.tick(1.7);
  assert.equal(s.state,'reveal');assert.equal(b.x,bx);assert.equal(s.answered,2);assert.equal(s.correct,2);
  assert.equal(s.answerSync,mode==='coop');assert(!a.lane && !b.lane);
  s.next();s.question();s.tick(15);assert.equal(s.state,'reveal');assert.equal(s.errors.length,2);
  assert(s.errors.every(e=>e.choice==='未作答'));
}
for (const q of bank.slice(2)) {
  const s=duel([q,bank[0]],{answerMode:'fly',auto:true});s.question();
  const pilot=s.people.findIndex(p=>p.lane);
  assert.equal(s.people.filter(p=>p.lane).length,1);
  assert(s.choose(pilot,s.questionFor(pilot).right));
  assert(s.choose(1-pilot,s.questionFor(1-pilot).right));assert.equal(s.state,'question');
  s.tick(.5);assert.equal(s.correct,2);assert.equal(s.state,'reveal');
}
for (const answerMode of ['fly','choice']) for (const Class of [Flight,StarFlight]) {
  const opt={id:1,bank:[bank[0]],answerMode,readPause:false,timing:{first:0,gap:3},seed:231};
  const g=new Class([0,0,0,0],()=>{},opt);until(g,()=>g.gate||g.challenge);
  const h=g.gate||g.challenge, info=()=>[g.t,g.time,g.over,g.safe,g.points,g.hp,g.foes.length,g.answered,g.turn];
  const before=info(),initial=g.road;
  for(let i=0;i<100;i++)g.tick(.01);
  assert(g.road>initial);assert.deepEqual(info(),before);assert(Math.abs(h.left-g.delay+1)<1e-6);
  g.setReadPause(1);const road=g.road;g.tick(.2);assert.equal(g.road,road);
  g.setReadPause(0);g.tick(.1);assert(g.road>road);assert.deepEqual(info(),before);
}
console.log('PASS independent gates, staggered submissions, timeout, mixed input and read pause across solo and pair');

// Forward motion eases independently from active question time and steering.
const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<=tol,`${a} vs ${b}`);
for (const C of [Flight,StarFlight,Squad]) for (const readPause of [true,false]) {
  for(const answerMode of ['choice','fly']) {
    const opts={id:1,bank:[bank[0]],answerMode,readPause,timing:{first:2,gap:3},delay:9,seed:340};
    const paired=C===Squad, g=paired?duel(opts.bank,{...opts,auto:true}):new C([0,0,0,0],()=>{},opts);
    const plane=paired?g.lead:g, opening=()=>paired?g.state==='question':g.gate||g.challenge;
    const full=readPause?0:cruiseRate, scale=answerMode==='choice'?.88:paired?.7:.76;
    const frames=n=>{for(let i=0;i<n;i++)g.tick(.01)};
    frames(110);near(g.motionScale,1);near(pilotScale(g),1);
    let last=1;
    for(let i=0;i<89;i++){
      g.tick(.01);assert(!opening());assert(g.motionScale<=last);last=g.motionScale;
      if(i===44){near(last,(1+full)/2);near(pilotScale(g),(1+scale)/2);}
    }
    until(g,opening,2);near(g.t,2,0.011);near(g.motionScale,full);near(pilotScale(g),scale);
    const h=paired?g:g.gate||g.challenge;
    near(h.left,9);const road=g.road,x=plane.x;
    frames(125);near(h.left,7.75);near(g.road-road,1.25*full*(paired?.31:.38));
    if(readPause || answerMode==='fly')near(plane.x,x);
    if(paired)for(const side of [0,1])assert(g.choose(side,g.questionFor(side).right));
    else if(answerMode==='fly')assert(g.takeLane(h.card.right));
    else if(g.gate)g.answer(h.right);
    else assert(g.charge(h.card.right));
    if(answerMode==='fly'){
      frames(43);assert(opening());near(h.left,7.75);frames(1);
      if(C===StarFlight)near(g.results[0].seconds,1.25);
    }
    assert(!opening());near(g.motionScale,full);frames(32);near(g.motionScale,(1+full)/2);
    frames(32);near(g.motionScale,1);near(pilotScale(g),1);
  }
}
// A quick hand-off never flashes back to full speed or full size between cards.
for(const gap of [0,.04,.15]) {
  const g=new Flight([0,0,0,0],()=>{},{bank:[bank[0]],answerMode:'fly',timing:{first:0,gap}});
  g.tick(.01);assert(g.lane);near(g.motionScale,0);near(pilotScale(g),.76);
  assert(g.takeLane(g.lane.card.right));until(g,()=>!g.lane);
  for(let i=0;!g.lane && i<30;i++){g.tick(.01);assert(g.motionScale<.01);}
  assert(g.lane);assert.equal(g.turn,2);near(g.lane.left,g.delay);
}
// Independent approach and recovery remain monotone across high and low FPS.
for(const fps of [15,30,60,120,144]){
  const g={readPause:true};let prev=1;
  for(let i=0;i<=fps;i++){
    approachQuestion(g,1/fps,1-i/fps);assert(g.motionScale<=prev);prev=g.motionScale;
  }
  near(prev,0);
}
for(const side of [undefined,0,1])for(const n of [2,3,4])for(let i=0;i<n;i++){
  const h=laneState({list:Array(n)},10,side);h.locked=i;h.travel=.78;
  assert(gateHalfSpan(h,i)>=(side==null?.37:.22));near(gateOpacity(h),1);
  if(side!=null)assert(gateHalfSpan(h,i)<Math.abs(gateX(h,i)));
  for(let j=0;j<n;j++)if(i!==j)near(gateHalfSpan(h,j),0);
  h.travel=1;near(gateOpacity(h),0);
}
// A timed-out player cannot use a partner's crossing frames to submit late.
for(const auto of [false,true]){
  const s=duel([bank[0]],{auto,answerMode:'fly'});s.question();s.tick(s.left-.02);
  assert(s.choose(0,s.q.right));s.tick(.05);assert.equal(s.state,'question');near(s.left,0);
  assert.equal(s.second.lane,null);assert(!s.choose(1,s.q.right));s.tick(.38);assert.equal(s.state,'question');
  s.tick(.02);assert.equal(s.state,'reveal');assert.equal(s.correct,1);assert.equal(s.errors.length,1);
}
// Automatic gates move on the answer clock at every frame rate. A pilot can
// aim late, reverse direction and let go without prematurely committing.
for (const fps of [12, 30, 60, 120]) {
  for (const side of [undefined, 0, 1]) {
    for (const count of [2, 3, 4]) {
      const lane = laneState({list:Array(count)}, 8, side, false);
      const pilot = { lane, x:lane.centre, goal:lane.centre, tilt:0, readPause:false };
      const choices = [];
      const step = () => advanceLane(pilot, 1/fps, choice => choices.push(choice));
      const far = lane.z;
      const view = {center:640, bottom:505, half:290, pilotHalf:360, pilotY:595};
      const drag = {lane, start:200, startY:620, below:true, previous:-1};
      aimLane(pilot, swipeLane(drag,view,45,615));
      assert.equal(lane.selected,0);
      for (let i=0; i<3*fps; i++) step();
      assert(lane.z<far && lane.z>0);
      const stopped = lane.z;
      pilot.readPause = true;
      for (let i=0; i<fps; i++) step();
      near(lane.z,stopped);
      near(lane.left,4);
      pilot.readPause = false;
      for (let i=0; i<4*fps-1; i++) step();
      assert(lane.z<stopped && lane.z>0);
      assert.equal(lane.locked,-1);
      aimLane(pilot,gateX(lane,count-1));
      step();
      near(lane.left,0);
      assert.equal(lane.locked,count-1);
      assert(!choices.length);
      aimLane(pilot,gateX(lane,0));
      for (let i=0; i<Math.ceil(.44*fps); i++) step();
      assert.deepEqual(choices,[count-1]);
      near(pilot.x,gateX(lane,count-1));
      near(pilot.tilt,0);
    }
  }
}
for (const mode of ['duel','coop']) {
  const s=duel(bank.slice(0,2),{mode,auto:true,readPause:false,answerMode:'fly',delay:8});
  s.question();
  const [left,right]=s.people;
  const answer=s.questionFor(1).right;
  assert(s.choose(0,s.q.right));
  s.tick(.5);
  assert.equal(s.state,'question');
  assert.equal(left.answer,s.q.right);
  assert.equal(right.answer,null);
  s.aimGate(1,gateX(right.lane,answer));
  s.tick(s.left);
  assert.equal(s.state,'question');
  assert.equal(right.lane.locked,answer);
  assert(!s.choose(1,0));
  s.tick(.44);
  assert.equal(s.state,'reveal');
  assert.equal(right.answer,answer);
  near(s.spent,8);
}
const noAim=fly([bank[0]],{readPause:false});
until(noAim,()=>noAim.lane);
until(noAim,()=>!noAim.lane);
assert(noAim.results[0].timeout);
assert.equal(noAim.results[0].choice,null);
console.log('PASS slow approach, paused/resumed flight, late lane changes, automatic split crossing and untouched timeout');

// Drag to a gate, then release mid-turn. Continuous motion cannot overshoot.
for(const fps of [15,30,60,120]){
  const g=fly([bank[0]]);until(g,()=>g.lane);g.steer(.75);g.tick(1/fps);
  assert(g.x>0 && g.x<.75 && g.tilt>0);const prev=g.x;assert(g.takeLane(3));g.tick(1/fps);
  assert(g.x>prev && g.x<=.75);let x=g.x;
  while(g.lane){g.tick(1/fps);assert(g.x+1e-12>=x && g.x<=.75+1e-12);x=g.x;}
  near(g.x,.75);near(g.tilt,0);
}
for(const n of [3,5,7]){
  const pool=Array.from({length:n+4},(_,i)=>({row:[`题 ${i}`,'正确','错误',...(i<n?[]:['另一个','第三个'])],name:'混合题型'}));
  const s=duel(pool);s.random=seedRandom(n);
  for(let i=0;i<pool.length;i++){
    s.question();assert.equal(s.q.list.length,s.partnerQuestion.list.length);
    for(const side of [0,1])s.choose(side,s.questionFor(side).right);
    s.next();
  }
}
console.log('PASS approach, scale, cruise, recovery, last taps, smooth release, separate gates and odd decks');

// A redraw changes only the pending prompt. It cannot undo an answer, alter
// the reward, give credit, change the current seat, or import another bank.
const swapBank=Array.from({length:9},(_,i)=>({row:[`替换 ${i}`,'甲','乙','丙','丁'],name:'替换'}));
for (const answerMode of ['fly','choice']) {
  const options={mode:'expedition',pilot:0,mission:1,tour:1,seed:465,answerMode,bank:swapBank,timing:{first:0,gap:4}};
  const levels=[0,0,0,0],g=new Flight(levels,()=>{},options),trace=new FlightTrace(levels,options);
  const step=()=>{trace.step(.01,0);g.tick(.01);};
  assert(!g.canChangeQuestion);for(let n=0;n<500 && !g.gate;n++)step();
  const reward=g.gate.k,t=g.t,seen=new Set();
  for (let n=0;n<25;n++) {
    const prev=g.gate.q;step();trace.input('changeQuestion');assert(g.changeQuestion());
    assert.notEqual(prev,g.gate.q);assert.equal(g.gate.left,g.delay);
    assert.deepEqual([g.turn,g.t,g.answered,g.gate.k,g.errors.length],[1,t,0,reward,0]);
    if(n<9)seen.add(prev);
  }
  assert.equal(seen.size,9);
  const op=g.lane?'takeLane':'answer';trace.input(op,g.gate.right);g[op](g.gate.right);
  assert(!g.changeQuestion());for(let i=0;i<70;i++)step();
  const copy=trace.replay();copy.advance(80);assert(copy.done);
  assert.deepEqual([copy.game.points,copy.game.turn,copy.game.correct,copy.game.lastQuestion],[g.points,1,1,g.lastQuestion]);
  for (const mode of ['duel','coop','relay','raid']) for(const n of [1,2,3,6,9]) {
    const s=duel(swapBank.slice(0,n),{answerMode,mode});s.random=seedRandom(163+n);s.question();
    if(n===1){assert(!s.canChangeQuestion);assert(!s.changeQuestion());continue;}
    for(let i=0;i<14;i++) {
      const before=s.people.map((_,j)=>s.questionFor(j).q);
      s.tick(.15);assert(s.changeQuestion());assert.equal(s.left,s.delay);
      assert.deepEqual([s.turn,s.answered,s.correct,s.index,s.errors.length,s.cash],[1,0,0,0,0,0]);
      for (const [j,q] of before.entries()) assert.notEqual(q,s.questionFor(j).q);
      if(s.different)assert.notEqual(s.q.q,s.partnerQuestion.q);
    }
    for(const [j] of s.people.entries()) {assert(s.choose(j,s.questionFor(j).right));assert(!s.changeQuestion());}
    s.tick(.46);assert.equal(s.state,'reveal');assert.equal(s.correct,s.people.length);assert(!s.canChangeQuestion);
  }
  for(const subset of [swapBank,swapBank.slice(0,3),bank.slice(1,3),bank.slice(3),bank]) {
    const v=fly(subset,{answerMode});until(v,()=>v.challenge);
    const total=v.questionTotal;
    for(let j=0;j<total;j++) {
      until(v,()=>v.challenge);const h=v.challenge;
      const targets=[v.turn,h.target??null,v.results.length,v.answered,v.errors.length,v.t];
      if(v.canChangeQuestion){
        assert(v.changeQuestion());assert.notEqual(h.card.q,v.challenge.card.q);
        assert.deepEqual([v.turn,v.challenge.target??null,v.results.length,v.answered,v.errors.length,v.t],targets);
        assert.equal(v.challenge.left,v.delay);
        if(v.lane)assert(canFly(v.challenge.card.q.row));
      }
      const card=v.challenge.card;
      assert(v.lane ? v.takeLane(card.right) : v.charge(card.right));assert(!v.changeQuestion());until(v,()=>!v.challenge);
    }
    assert.equal(v.correct,total);assert.equal(new Set(v.results.map(r=>r.row[0])).size,total);
  }
}
const guarded=new Squad({mode:'relay',names:['红','蓝'],lesson:defaults(),bank:swapBank});
guarded.question();assert(!guarded.canChangeQuestion && !guarded.changeQuestion());
console.log('PASS redraw while pending, no scoring or seat changes, replay, mixed voyage, no classroom or post-lock redraw');
