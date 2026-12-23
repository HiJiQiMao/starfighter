import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight } from './flight.js';
import { FlightTrace } from './replay.js';
import { Squad } from './squad.js';
import { defaults, checkPlan, teamLabels, packLesson, unpackLesson, estimate, fitLesson, blueprints, analyze, reviewProfile } from './lesson.js';
import { checkpoint, resumeCheckpoint } from './checkpoint.js';
import { validSeconds, answerLimit, timingDefaults, timingFor } from './timing.js';
import { restoreTimings, numberDraft } from './settings.js';
import { backgroundMusic } from './sound.js';
const bank = Array.from({length:12},(_,i)=>({name:'算术',row:[`${i} + 2`,`${i+2}`,`${i+1}`,`${i+3}`,'','加二']}));
const close = (a,b,epsilon=1e-8) => assert.ok(Math.abs(a-b)<epsilon,`${a} ≠ ${b}`);
function lesson(timing, options={}) {
  const plan=checkPlan({...defaults('race'), teams:2, rounds:2, timing, ...options});
  return new Squad({...plan,bank,names:teamLabels(plan.teams),lesson:plan});
}
function backup(s) {
  const profile={plan:s.lesson,groups:s.groups,names:s.members.map(p=>p.name),rows:bank.map(q=>q.row)};
  return JSON.parse(checkpoint(s,profile));
}
const restore=data=>resumeCheckpoint(data,[],p=>p.rows.map(row=>({name:'算术',row}))).s;
const step=(s,seconds)=>{for(let i=0;i<Math.round(seconds*100);i++) s.tick(.01)};
const flight=(timing,more={})=>new Flight([5,5,5,5],()=>{},{bank,timing,seed:21811,delay:27,difficulty:0,...more});

test('旧存档、无节奏字段的课堂和老进度按原时间恢复',()=>{
  const legacy=restoreTimings(null,20);
  for(const key of ['solo','pair','team'])assert.deepEqual(legacy[key],{...timingDefaults[key],delay:20});
  assert.deepEqual(legacy.lesson,timingDefaults.lesson);
  const s=lesson();const old=backup(s);delete old.lesson.plan.timing;delete old.manual;
  const a=restore(old);assert.deepEqual(a.timing,timingDefaults.lesson);assert.equal(a.wait,3.6);
  assert.equal(estimate(defaults(),null).seconds,69);
  const g=flight();assert.equal(g.questionAt,3.25);assert.equal(g.stageDuration,34);
  step(g,3.24);assert.equal(g.state,'run');step(g,.02);assert.equal(g.state,'question');
  g.answer(0);assert.equal(g.questionAt,3.25+5.23);
  assert.equal(flight(null,{mode:'expedition',mission:4}).stageDuration,31);
});
test('时间边界、非整数、损坏偏好和异常配置分开校验',()=>{
  for(const k of ['first','gap']){assert.ok(validSeconds(k,0));assert.ok(validSeconds(k,60));assert.ok(validSeconds(k,3.25));}
  for(const v of [-1,0.001,60.01,Infinity,NaN,'2',null,false])assert.ok(!validSeconds('gap',v));
  for(const v of [5,7,20,120])assert.equal(answerLimit(v),v);
  for(const v of [4,12.2,121,NaN,true])assert.equal(answerLimit(v),12);
  const old=restoreTimings({solo:{first:2,gap:99,delay:1},lesson:{manual:'yes',useDefault:true,delay:37,names:['private']}},30);
  assert.deepEqual(old.solo,{first:2,gap:5.23,delay:30});assert.ok(!old.lesson.manual && !('names' in old.lesson));
  for(const bad of [null,{},[],{first:2},{...timingDefaults.lesson,gap:61},{...timingDefaults.lesson,reveal:0},{...timingDefaults.lesson,manual:'on'}])
    assert.throws(()=>checkPlan({...defaults(),timing:bad}),/出题设置/);
});
test('首题和相邻两题按飞行时间触发，红区不抢题，自定义间隔不被压缩',()=>{
  const g=flight({first:1,gap:1.5});step(g,.99);assert.equal(g.state,'run');g.hazards.push({x:1,r:.01,t:.21,done:false});
  step(g,.15);assert.equal(g.state,'run');step(g,.12);assert.equal(g.state,'question');
  const start=g.t;step(g,4);assert.equal(g.t,start);g.answer(g.gate.right);step(g,1.49);assert.equal(g.state,'run');
  step(g,.03);assert.equal(g.state,'question');assert.equal(g.turn,2);
  const asap=flight({first:0,gap:0});
  for(let n=1;n<=6;n++){asap.tick(.01);assert.equal(asap.turn,n);asap.answer(asap.gate.right)}
  step(asap,1);assert.equal(asap.turn,6);assert.equal(asap.state,'run');
});
test('长题间隔延长交战，母舰等满六题，纯战斗关卡时间不变',()=>{
  const timing={first:7,gap:8};const g=flight(timing);assert.equal(g.stageDuration,51.6);
  let count=0;
  for(let i=0;i<6000&&!g.boss;i++){
    g.safe=99;g.tick(.01);
    if(g.state==='question'){assert.equal(g.boss,null);count++;g.answer(g.gate.right);}
  }
  assert.ok(g.boss);assert.equal(count,6);assert.ok(g.t>=51.6);
  assert.equal(flight(timing,{bank:[]}).stageDuration,34);
  assert.equal(flight(timing,{mode:'survival',bank:[]}).stageDuration,22);
});
test('远征回放保留自选首题、题间间隔和实答时间',()=>{
  const opt={timing:{first:.4,gap:1.1},seed:4432,mode:'expedition',tour:1,mission:0,delay:17,bank};
  const g=flight(opt.timing,opt);const trace=new FlightTrace([5,5,5,5],{...opt,difficulty:0});
  for(let i=0;i<680;i++){
    trace.step(.01,0);g.tick(.01,0);
    if(g.state==='question'&&g.gate.left<16.9){trace.input('answer',g.gate.right);g.answer(g.gate.right);}
  }
  const replay=trace.replay();replay.advance(7);
  assert.ok(replay.done);assert.equal(replay.game.turn,6);
  for(const key of ['answered','correct','points','level','questionAt','t'])assert.equal(replay.game[key],g[key],key);
});
test('双人、分组隔离节奏，自动揭晓后依设置衔接下一题',()=>{
  for(const mode of ['coop','duel','relay','raid']){
    const t={first:.5,gap:.25,reveal:1.1,manual:true};
    const s=new Squad({mode,names:['甲','乙'],rounds:3,bank,timing:t,delay:33});
    assert.ok(!s.timing.manual);step(s,.49);assert.equal(s.state,'run');step(s,.02);assert.equal(s.state,'question');
    for(let i=0;i<s.people.length;i++)s.choose(i,s.q.right);
    assert.equal(s.wait,1.1);step(s,1.09);assert.equal(s.state,'reveal');step(s,.02);assert.equal(s.state,'run');
    step(s,.25);assert.equal(s.state,'question');assert.equal(s.turn,2);
  }
});
test('老师发题可提前出题，也可停表等待，不影响母舰、计分与击落',()=>{
  const s=lesson({first:2.3,gap:4.8,reveal:5.5,manual:true},{mode:'raid',lecture:true});
  step(s,3);assert.ok(s.waitingToAsk);close(s.lessonTime,2.3);assert.equal(s.turn,0);
  const a=backup(s);step(s,32);assert.deepEqual(backup(s),a);
  assert.ok(s.control('ask'));assert.ok(!s.control('ask'));assert.equal(s.turn,1);assert.equal(s.left,s.delay);
  step(s,1);s.choose(0,s.q.right);step(s,5);assert.equal(s.answered,0);assert.ok(s.awaiting);close(s.spent,1);
  s.control('reveal');const first=s.boss.hp;s.control('next');assert.equal(s.index,1);
  step(s,.37);s.control('ask');assert.equal(s.turn,2);assert.equal(s.boss.hp,first);close(s.lessonTime,3.67);
  s.control('skip','暂时缺席');assert.equal(s.index,0);step(s,5);assert.ok(s.waitingToAsk);
  s.control('manual');s.tick(.01);assert.equal(s.state,'question');assert.equal(s.turn,3);
});
test('立即连答和零秒手动等待都不会抢答、重发或提前消耗时间',()=>{
  const s=lesson({first:0,gap:0,reveal:1,manual:true},{lecture:false});
  s.tick(50);assert.ok(s.waitingToAsk);assert.equal(s.lessonTime,0);s.control('ask');s.choose(0,s.q.right);s.tick(2);
  assert.ok(s.waitingToAsk);assert.equal(s.turn,1);s.control('manual');s.tick(.01);assert.equal(s.turn,2);
  s.choose(0,s.q.right);s.tick(2);s.tick(.01);assert.equal(s.turn,3);assert.equal(s.records.length,2);
});
test('课堂导出、时长估算、错题课沿用节奏，续课支持长间隔和临时改发题方式',()=>{
  const timing={first:30,gap:28.75,reveal:8,manual:false};const s=lesson(timing);
  const base=Math.ceil(30+28.75*3+4*(12+8));
  assert.equal(estimate({...s.lesson,assist:false},null).seconds,base);
  assert.equal(estimate(s.lesson,null).seconds,base+5); // two teams, one trailing team in round two
  assert.deepEqual(unpackLesson(packLesson({plan:s.lesson}),4).plan.timing,timing);
  step(s,1);const first=backup(s);assert.equal(restore(first).wait,s.wait);
  first.current.wait=31;assert.throws(()=>restore(first));s.control('ask');step(s,2);s.choose(0,(s.q.right+1)%s.q.list.length);
  const r=restore(backup(s));assert.equal(r.wait,8);assert.equal(r.state,'reveal');assert.equal(r.answered,1);
  assert.deepEqual(reviewProfile(s,analyze(s)).plan.timing,timing);s.next();s.control('manual');step(s,1);
  const a=restore(backup(s));assert.ok(a.timing.manual);assert.equal(a.wait,s.wait);assert.equal(a.index,s.index);step(a,30);
  const b=restore(backup(a));assert.ok(b.waitingToAsk);assert.equal(b.turn,1);assert.ok(b.control('ask'));assert.equal(b.turn,2);
  const bad=backup(b);bad.manual=1;assert.throws(()=>restore(bad));
});
test('音乐切片算法与旧版 44.1 和 48 kHz 的每个采样值相同',()=>{
  for(const rate of [44100,48000]){
    const result=new Float32Array(16*rate);
    const node={connect(){return node},gain:{},start(){}};
    const ctx={sampleRate:rate,createBuffer:()=>({getChannelData:()=>result}),createGain:()=>node,createBufferSource:()=>node};
    backgroundMusic(ctx);
    const notes=[146.83,174.61,220,293.66,220,174.61,130.81,164.81];
    for(let i=0;i<result.length;i++){
      const t=i/rate,beat=t%2,note=notes[Math.floor(t/2)%notes.length];
      const env=Math.min(1,beat*2.8)*Math.min(1,(2-beat)*1.7);
      const pad=Math.sin(2*Math.PI*note*t)*.42+Math.sin(2*Math.PI*note*.5*t)*.18;
      const shimmer=Math.sin(2*Math.PI*note*2*t)*.06;
      assert.equal(result[i],Math.fround((pad+shimmer)*env));
    }
  }
});

test('整轮排题以实际节奏估时，不能漏人、截断一轮或超额排题',()=>{
  const p=defaults(), five=fitLesson(p,null,5);
  assert.deepEqual([five.rounds,five.total,five.seconds],[4,16,271]);
  assert.equal(p.rounds,1);
  const groups=[Array(4),Array(5),Array(5),Array(5)];
  assert.throws(()=>fitLesson(p,groups,5),/全员参与/);
  assert.equal(fitLesson(p,groups,10).covered,19);
  assert.throws(()=>fitLesson({...defaults('quest'),chain:50},null,3),/连答/);
  for(const n of [0,1.2,-1,Number.NaN,1441])assert.throws(()=>fitLesson(p,null,n));
  assert.equal(fitLesson({...p,teams:12},null,1440).total,480);
  assert.equal(fitLesson({...p,teams:2},null,1440).rounds,120);
  assert.throws(()=>fitLesson(p,[Array(121),Array(1),Array(1),Array(1)],1440),/均分/);
  assert.throws(()=>fitLesson({...p,teams:12},[Array(41),...Array(11).fill(Array(1))],1440),/均分/);
  const race=defaults('race');
  assert.equal(estimate(race,null).seconds,233); // 12 turns, two cycles with three potential 5s bonuses
  assert.equal(fitLesson(race,null,5).rounds,3);
  assert.equal(fitLesson({...race,assist:false},null,5).rounds,4);
  assert.equal(estimate({...race,delay:119},null).seconds-estimate({...race,delay:119,assist:false},null).seconds,6);
  assert.equal(estimate({...race,delay:120},null).seconds,estimate({...race,delay:120,assist:false},null).seconds);
  const exact={...p,delay:12,timing:{first:1.8,gap:1.8,reveal:1.2,manual:true}};
  assert.equal(fitLesson(exact,null,1).seconds,60);
  assert.throws(()=>fitLesson({...exact,timing:{...exact.timing,first:1.81}},null,1),/每组一题/);
  let compared=0;
  for (const type of Object.keys(blueprints)) for(let teams=2;teams<=12;teams++) {
    for (const timing of [timingDefaults.lesson, {first:0,gap:0,reveal:1,manual:false},
       {first:59.98,gap:.07,reveal:9.06,manual:true},{first:0,gap:60,reveal:60,manual:false}]) {
      const roster=Array.from({length:teams},(_,i)=>Array(1+i%4));
      const plan={...defaults(type),teams,timing};
      for(const minutes of [1,3,5,10,15,30,120,1440]) {
        // Independent enumeration of every legal whole round, no inverse formula here.
        let best=0;
        for(let rounds=1;rounds<=120&&rounds*teams<=480;rounds++) {
          const e=estimate({...plan,rounds},roster);
          if(e.seconds<=minutes*60 && !(plan.goal==='coverage'&&e.covered<e.roster) && !(plan.goal==='streak'&&e.total<plan.chain))best=rounds;
        }
        if(best)assert.equal(fitLesson(plan,roster,minutes).rounds,best);
        else assert.throws(()=>fitLesson(plan,roster,minutes));
        compared++;
      }
    }
  }
  assert.equal(compared,2112);
});
test('时间草稿支持中文输入法并拒绝截断、科学计数和隐式转换',()=>{
  for(const [source,expected] of [['１．２５',1.25],['３。５',3.5],['0,91',.91],[' .05 ',.05],['03.',3],['３０，６７',30.67]])assert.equal(numberDraft(source,true),expected);
  for(const source of ['',' ','1e2','0x5','-0','+5','1.111','1,2.3','４..','5\n5','5秒','∞','NaN'])assert.ok(Number.isNaN(numberDraft(source,true)),source);
  assert.equal(numberDraft('０５'),5);assert.ok(Number.isNaN(numberDraft('5.0')));
});
test('停表讨论和讲解跨备份恢复，误选不交卷，不额外计时、计分或伤害母舰',()=>{
  let s=lesson(undefined,{mode:'raid',lecture:false});
  assert.ok(!s.control('discuss'));s.control('ask');step(s,.75);assert.ok(s.control('discuss'));
  const clock=s.lessonTime, left=s.left, hp=s.boss.hp;
  s.tick(120);s.choose(0,s.q.right);assert.equal(s.lead.answer,null);close(s.spent,.75);
  assert.equal(s.left,left);assert.equal(s.lessonTime,clock);assert.equal(s.records.length,0);assert.equal(s.boss.hp,hp);
  s=restore(backup(s));assert.ok(s.discussing);s.tick(6);assert.equal(s.left,left);
  assert.ok(s.control('discuss'));s.choose(0,s.q.right);const earned=s.points;assert.ok(earned>0);
  assert.equal(s.boss.hp,hp-130);assert.ok(s.control('discuss'));s.tick(100);assert.equal(s.wait,s.timing.reveal);
  s=restore(backup(s));assert.ok(s.discussing);s.tick(4);assert.equal(s.turn,1);assert.equal(s.points,earned);assert.equal(s.answered,1);
  s.control('lecture');assert.ok(s.lecture&&!s.discussing&&!s.canDiscuss);s.control('next');assert.ok(!s.discussing);
  const bad=backup(s);bad.discussing=true;assert.throws(()=>restore(bad));bad.discussing=1;assert.throws(()=>restore(bad));
  s.control('ask');s.choose(0,0);assert.ok(s.awaiting&&!s.control('discuss'));const locked=backup(s);locked.discussing=true;assert.throws(()=>restore(locked));
  const old=backup(s);delete old.discussing;assert.ok(!restore(old).discussing);
});
test('跳过、展示、补答与不等长小组的下一棒保持一致，编号投屏只读编号',()=>{
  const s=lesson(undefined,{rounds:3});s.groups=[['甲同学','乙同学','丙同学'],['丁同学','戊同学']];
  const order=['第1组 · 1号','第2组 · 1号','第1组 · 2号','第2组 · 2号','第1组 · 3号','第2组 · 1号',''];
  for(let i=0;i<6;i++) {
    assert.equal(s.activeName,order[i]);assert.equal(s.nextName,order[i+1]);
    s.control('ask');assert.equal(s.activeName,order[i]);assert.equal(s.nextName,order[i+1]);
    if(i===0){s.control('discuss');s.control('skip','暂时缺席');assert.ok(!s.discussing);continue;}
    if(i===2){s.control('discuss');s.control('reveal');assert.ok(!s.discussing);}
    else s.choose(0,(s.q.right+1)%s.q.list.length);
    if(i===3){s.control('reissue');assert.equal(s.nextName,order[i+1]);s.choose(0,s.q.right);}
    s.control('conceal');assert.ok(s.activeName.includes('同学'));if(i===4)assert.ok(s.nextName.includes('丁同学'));
    s.control('conceal');assert.equal(s.nextName,order[i+1]);s.next();
  }
  assert.ok(s.finished);
});


test('投影低帧率和连续出题时，首帧不扣答题时间，母舰用时只含实际飞行和已显示的作答',()=>{
  for (const hz of [10,12,24,30,60,75,90,119,144]) for(const gap of [0,.01,.37,2.35,3.6]) {
    const s=lesson({first:gap,gap,reveal:1,manual:false},{mode:'raid',goal:'boss',teams:4,rounds:2,assist:false});
    for(let i=1;i<=8;i++) {
      for(let j=0;s.state==='run'&&j<=600;j++)s.advanceLessonFrame(1/hz);
      assert.equal(s.state,'question');assert.equal(s.turn,i);
      assert.equal(s.left,s.delay);assert.equal(s.spent,0);
      close(s.t,gap*i);close(s.lessonTime,gap*i+(i-1)*.375);
      s.advanceLessonFrame(.375);s.choose(0,s.q.right);s.next();
    }
    close(s.lessonTime,8*(gap+.375));assert.ok(s.finished);
  }
  const s=lesson({first:0,gap:0,reveal:1,manual:false},{delay:5});
  s.advanceLessonFrame(.1);for(let i=0;i<300;i++)s.advanceLessonFrame(1/60);
  assert.equal(s.judgment,'timeout');assert.equal(s.left,0);close(s.lessonTime,5);
  for(let i=0;i<11&&s.state==='reveal';i++)s.advanceLessonFrame(.1);
  if (s.state==='run') s.advanceLessonFrame(.1);
  assert.equal(s.state,'question');assert.equal(s.left,5);assert.equal(s.spent,0);
});

test('题目出现后大招光环会自然结束，战机、护盾与加成不消耗战斗时间',()=>{
  for (const pilot of [0,1,2]) {
    const g=flight({first:.1,gap:2},{pilot});
    g.energy=100;assert.ok(g.pulse());step(g,.12);
    assert.equal(g.state,'question');const original=[g.t,g.safe,g.over,g.prism,g.freeze,g.points,g.energy];
    const old=g.pulseFlash;step(g,.3);assert.ok(0<g.pulseFlash && g.pulseFlash<old);
    step(g,.6);assert.equal(g.pulseFlash,0);
    assert.deepEqual([g.t,g.safe,g.over,g.prism,g.freeze,g.points,g.energy],original);
    g.answer(g.gate.right);step(g,.1);assert.equal(g.pulseFlash,0);
  }
  for (const mode of ['duel','coop']) {
    const s=new Squad({mode,names:['甲','乙'],rounds:2,bank,timing:{first:.1,gap:3,reveal:2},delay:12});
    const p=s.members[0];p.energy=100;assert.ok(s.cast(0));step(s,.13);
    assert.equal(s.state,'question');const frozen=[s.t,p.safe,p.boost,p.hp,p.score];
    const old=s.pulseFlash;step(s,.1);assert.ok(0<s.pulseFlash && s.pulseFlash<old);
    s.choose(0,s.q.right);s.choose(1,s.q.right);assert.equal(s.state,'reveal');
    const hold=[s.t,p.safe,p.boost,p.hp,p.score];assert.equal(frozen[0],hold[0]);
    step(s,.75);assert.equal(s.pulseFlash,0);assert.deepEqual([s.t,p.safe,p.boost,p.hp,p.score],hold);
  }
});
