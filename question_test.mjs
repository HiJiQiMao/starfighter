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
const fly=(subset,extra={})=>new StarFlight([0,0,0,0],()=>{},{id:1,pilot:1,bank:subset,delay:5,difficulty:0,timing:{first:0,gap:0},...extra});
const until=(g,condition,count=14000)=>{for(let i=0;i<count && !condition();i++)g.tick(.01);assert(condition(),JSON.stringify([g.state,g.t,g.turn,g.results.length,g.boss?.hp]));};
for(let count=2;count<=4;count++)for(let i=0;i<count;i++)assert.equal(laneAt(laneCenter(i,count),count),i);
assert.equal(laneAt(0,2),-1);
for(const q of bank){
  for(const path of ['correct','wrong','timeout']){
    const g=fly([q]);until(g,()=>g.challenge);const h=g.challenge,card=h.card;
    const start=g.t,hp=g.hp;for(let i=0;i<70;i++)g.tick(.01);assert(g.t>start);assert.equal(g.hp,hp);assert.equal(g.state,'run');assert(Math.abs(h.left-4.3)<1e-6);
    assert.equal(h.kind,canFly(q.row)?'lane':'shield');
    if(h.kind==='lane'){
      if(path==='correct')g.steer(laneCenter(card.right,card.list.length));
      if(path==='wrong'){assert(!g.takeLane(7));assert(g.takeLane(wrong(card)));}
      if(path==='timeout')g.steer(0);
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
// A 660 ms tap-to-dash must still commit at the requested gate if the very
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
const redirected=turnBack.challenge.card.list[3];assert(turnBack.takeLane(0));turnBack.steer(.75);until(turnBack,()=>!turnBack.challenge);
assert.equal(turnBack.results[0].choice,redirected);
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
  const hits=[];const g=new Squad({mode,auto:true,delay:120,rounds:8,names:['甲','乙'],bank,signal:(k,v)=>{if(k==='strike')hits.push(v);}});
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
