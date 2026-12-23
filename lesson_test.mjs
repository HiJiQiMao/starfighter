import test from 'node:test';
import assert from 'node:assert/strict';
import { Squad } from './squad.js';
import { splitRoster } from './bank.js';
import { classHonors, attendance, rate, defaults, blueprints, checkPlan, teamLabels, estimate, validateTeams, seedRandom, analyze, packLesson, unpackLesson, reviewProfile, reviewCards, reportLines, LiveProgress, skipReasons, bossSeconds, bossTime } from './lesson.js';
import { transition, restoreOptions, preferences } from './session.js';
const bank = Array.from({length:7},(_,i)=>({name:'算术',row:['第'+i+'题',String(i),'15','19','37','解题'+i]}));
const create = (type, options={},groups = null, questions=bank) => {
  const lesson = checkPlan({...defaults(type),...options});
  return new Squad({bank:questions,...lesson,groups,names:teamLabels(lesson.teams),lesson});
};
function answer(s, correct=true, seconds=1) {
  s.question(); s.tick(seconds); s.choose(0,correct?s.q.right:(s.q.right+1)%s.q.list.length);
  if(s.awaiting) s.control('reveal');
  assert.equal(s.state,'reveal'); s.next();
}
for(const type of Object.keys(blueprints)) test(type+' · 模板、题序、轮次和合计',()=>{
  const s=create(type), b=create(type); const order=[];
  for(let i=0;i<s.total;i++) {
    answer(s);answer(b);assert.deepEqual(s.records,b.records);order.push(s.q.q.row[0]);
  }
  assert.ok(s.finished);assert.equal(s.records.length,s.total);
  const stats=analyze(s);assert.equal(stats.correct,s.total);assert.equal(stats.participated,4);
  assert.equal(stats.teams.reduce((n,t)=>n+t.points,0),s.points);assert.ok(stats.task.met);
  assert.ok(order.every((a,i)=>!i||a!==order[i-1]));
  assert.equal(new Set(order.slice(0,bank.length)).size,Math.min(bank.length,s.total));
});
test('讲解锁定、重发、计时、补答均不重复计分或伤害',()=>{
  const s=create('raid',{lecture:true,teams:2,rounds:2,speed:100});
  s.question();s.tick(2);assert.ok(s.control('minus'));assert.equal(s.left,13);s.control('plus');assert.equal(s.left,18);
  s.choose(0,s.q.right);s.tick(99);assert.ok(s.awaiting);assert.equal(s.answered,0);assert.equal(s.spent,2);assert.ok(!s.control('skip',skipReasons[0]));
  s.control('reissue');assert.equal(s.left,20);s.tick(2);s.choose(0,s.q.right);s.control('reveal');
  assert.equal(s.answered,1);assert.equal(s.points,680);const hp=s.boss.hp, duration=s.lessonTime;
  s.tick(30);assert.equal(s.state,'reveal');assert.equal(s.lessonTime,duration);
  s.control('reissue');assert.ok(s.practice);s.tick(1);s.choose(0,s.q.right);s.control('reveal');
  assert.equal(s.answered,1);assert.equal(s.points,680);assert.equal(s.boss.hp,hp);assert.equal(s.lessonTime,duration);
  assert.equal(analyze(s).recovery,1);s.control('next');assert.equal(s.index,1);assert.equal(s.turn,1);
  s.question();s.tick(20);assert.ok(s.awaiting);s.choose(0,s.q.right);assert.equal(s.lead.answer,null);s.control('reveal');
  assert.equal(analyze(s).timeout,1);assert.equal(analyze(s).timed,1);
});
test('跳题与展示不算错误，仍然严格轮换，提前结课保留记录',()=>{
  const s=create('teach',{teams:2,rounds:2},[['甲','乙'],['丙','丁']]);
  s.question();assert.ok(!s.control('skip',''));s.control('skip',skipReasons[0]);assert.equal(s.index,1);
  s.question();s.control('reveal');assert.equal(s.judgment,'show');s.next();assert.equal(s.student,1);
  answer(s,false,2.75);s.question();s.conclude(true);s.conclude(true);
  const stats=analyze(s);
  assert.equal(stats.n,1);assert.equal(stats.time,2.75);assert.equal(stats.players[1].n,1);assert.deepEqual([stats.skipped,stats.shown,stats.interrupted,stats.moved],[1,1,1,3]);
  assert.deepEqual(s.records.map(r=>r.status),['skip','show','wrong','abort']);assert.equal(stats.missed[0].discrimination,null);
  assert.ok(!stats.task.met);assert.equal(s.control('reissue'),false);
});
test('追赶只加时，积分、连答和限时目标可核对',()=>{
  const s=create('race',{teams:2,rounds:2,score:333,streakBonus:15,speed:0});
  answer(s,false);answer(s);s.question();assert.ok(s.assisted);assert.equal(s.left,17);
  s.choose(0,s.q.right);s.next();answer(s);assert.equal(s.members[0].score,333);assert.equal(s.members[1].score,681);
  const raid=create('raid',{teams:2,rounds:1,timeLimit:10});answer(raid,true,6);answer(raid,true,6);
  assert.equal(raid.boss.hp,0);assert.equal(analyze(raid).task.met,false);
});
test('组名、空行、控制字符、同名区分及 240 人轮换',()=>{
  const r=splitRoster([['姓名'],['甲','1'],['甲','2'],['甲','2'],[''],['坏\u202e名'],['乙']],2,seedRandom(44));
  assert.deepEqual([r.empty,r.duplicate,r.invalid],[1,1,1]);assert.equal(new Set(r.groups.flat()).size,3);
  assert.throws(()=>validateTeams([' A','A '],null,2));assert.throws(()=>validateTeams(['A','B'],[['甲'],['甲']],2));
  const groups=splitRoster(Array.from({length:240},(_,i)=>['学生'+i]),12,seedRandom(5)).groups;
  const s=create('warm',{teams:12,rounds:20},groups);
  for(let i=0;i<240;i++)answer(s,i%2===0);const stats=analyze(s);
  assert.equal(stats.participated,240);assert.ok(stats.players.every(p=>p.n===1));assert.equal(estimate(s.lesson,groups).covered,240);
});
test('课堂配置只带允许字段，私有档案与巩固课可离线往返',()=>{
  const groups=[['私名甲'],['私名乙']];const s=create('warm',{teams:2},groups);answer(s,false);answer(s);
  const data={plan:s.lesson,groups,names:['东队','西队'],rows:bank.map(q=>q.row)};
  const open=packLesson(data);assert.ok(!/私名|东队|第0题/.test(open));assert.equal(unpackLesson(open).needsBank,true);
  assert.deepEqual(unpackLesson(packLesson(data,true,true)).groups,groups);
  const stats=analyze(s);assert.ok(!JSON.stringify(reportLines(s,stats)).includes('私名'));assert.match(JSON.stringify(reportLines(s,stats,true)),/私名甲/);
  const review=reviewProfile(s,stats,[s.q.q.row]);const text=packLesson(review,true);assert.ok(!text.includes('私名'));
  const back=unpackLesson(text);assert.equal(back.rows.length,2);assert.equal(back.previous[0].n,1);
  const tamper=JSON.parse(text);tamper.previous[0].correct=2;assert.throws(()=>unpackLesson(JSON.stringify(tamper)));
  for(const bad of ['',null,'null','{}','{"version":9}',text.replace('"delay": 20','"delay": -4')])assert.throws(()=>unpackLesson(bad));
  assert.throws(()=>checkPlan({...defaults(),teams:12,rounds:120}));assert.throws(()=>checkPlan({...defaults(),goal:'boss'}));
});
test('区分度使用排除此题后的独立样本',()=>{
  const s=create('warm',{teams:6,rounds:3});
  for(let i=0;i<18;i++) {
    s.question();const row=bank[Math.floor(i/6)].row;
    s.q={q:{row,name:'测试'},list:row.slice(1,3),right:0};s.choose(0,s.index<3?0:1);s.next();
  }
  assert.ok(analyze(s).items.every(q=>q.discrimination===1));
});
test('导航边界及损坏的偏好恢复',()=>{
  assert.equal(transition('squad','result'),'result');assert.throws(()=>transition('gallery','squad'));
  assert.deepEqual(restoreOptions({shake:'1',contrast:3,music:150,effects:null}),preferences);
  assert.equal(restoreOptions({shake:false}).levelHorizon,false);
  assert.equal(restoreOptions({levelHorizon:true}).levelHorizon,true);
  assert.equal(restoreOptions({levelHorizon:'true'}).levelHorizon,false);
});
test('固定种子自动生成 96 节课堂，随机干预仍然对账',()=>{
  const random=seedRandom(279019),ints=n=>Math.floor(random()*n);
  for(let i=0;i<96;i++) {
    const s=create(Object.keys(blueprints)[i%6],{teams:3+ints(10),rounds:1+ints(6),seed:i+1});
    for(let j=0;j<s.total;j++) {
      s.question();s.tick(random()*2);
      if(ints(8)===1)s.control('reissue');if(ints(7)===1)s.control('lecture');
      if(ints(7)===1){s.control('skip',skipReasons[ints(4)]);continue;}
      if(ints(8)===1)s.tick(150);else s.choose(0,ints(s.q.list.length));
      if(s.awaiting)s.control('reveal');
      if(ints(7)===1){s.control('reissue');s.choose(0,s.q.right);if(s.awaiting)s.control('reveal');}
      s.next();
    }
    const stats=analyze(s);assert.ok(s.finished);assert.equal(stats.moved,s.total);assert.equal(stats.n,s.answered);assert.equal(stats.correct,s.correct);
    assert.equal(stats.points,s.points);assert.equal(s.errors.length,s.answered-s.correct);assert.equal(stats.items.reduce((sum,q)=>sum+q.n,0),stats.n);
  }
});

test('多次重发不能刷新速度分，课堂低压力补答只计入勋星',()=>{
  const s=create('race',{teams:2,rounds:1,delay:10,speed:100});
  s.question();s.tick(8);s.control('reissue');s.tick(1);s.control('reissue');s.tick(2);s.choose(0,s.q.right);
  assert.equal(s.records[0].seconds,11);assert.equal(s.points,600);s.next();
  s.question();s.choose(0,(s.q.right+1)%s.q.list.length);s.control('reissue');s.choose(0,s.q.right);s.next();
  const stats=analyze(s);assert.equal(stats.teams[1].points,0);assert.equal(stats.players[1].recovery,1);
  assert.equal(stats.correct,1);assert.equal(stats.n,2);assert.equal(classHonors(stats).stars,2);
});
test('同分平局按整轮发放追赶时间，区分缺席、展示与中断',()=>{
  const s=create('race',{teams:2,rounds:2,delay:118});answer(s);answer(s);answer(s);s.question();
  assert.equal(s.assisted,false);s.conclude(true);const stats=analyze(s);assert.equal(stats.moved,3);
  assert.equal(stats.teams[1].interrupted,1);assert.equal(attendance(stats.players[1]),'中途结束');
  const t=create('race',{teams:2,rounds:2,delay:118});answer(t,false);answer(t);t.question();assert.equal(t.extraTime,2);
});
test('载入配置规范化姓名，拒绝误选分布超过总数和缺失原题的记录',()=>{
  const opt={plan:{...defaults(),teams:2},names:[' 甲 ','乙 '],groups:[[' 飞行员一 '],['飞行员二']],rows:[bank[0].row],previous:[{n:2,correct:1,wrong:[['15',1]]}]};
  const source=JSON.parse(packLesson(opt,true,true));const result=unpackLesson(JSON.stringify(source));
  assert.equal(result.names[0],'甲');assert.equal(result.groups[0][0],'飞行员一');
  source.previous[0].wrong.push(['19',1]);assert.throws(()=>unpackLesson(JSON.stringify(source)));
  delete source.rows;assert.throws(()=>unpackLesson(JSON.stringify(source)));
});
import { checkpoint, resumeCheckpoint } from './checkpoint.js';
const saveProgress = (s,named=true) => JSON.parse(checkpoint(s,{plan:s.lesson,rows:bank.map(q=>q.row),groups:s.groups,names:s.members.map(m=>m.name)},named));
const restoreProgress = data => resumeCheckpoint(data,[],p=>p.rows.map(row=>({name:'算术',row}))).s;
function compareProgress(s) {
  const file=saveProgress(s);const resumed=restoreProgress(file);
  for (const key of ['turn','total','state','awaiting','lecture','concealed','index','student','lessonTime','practice','answered','points','correct','defeatedAt','kills'])assert.equal(s[key],resumed[key],key);
  assert.deepEqual(s.records,resumed.records);assert.deepEqual(s.boss?.hp,resumed.boss?.hp);
  assert.deepEqual(analyze(s),analyze(resumed));
  if(s.state!=='run')assert.deepEqual(s.q,resumed.q);
  return resumed;
}
test('六种课堂模板在课间、答题、锁定、展示、补答、跳题后可换机继续',()=>{
  for (const type of Object.keys(blueprints)) {
    let s=create(type,{rounds:5,teams:3,lecture:true,speed:120},[['甲','乙'],['丙','丁'],['戊','己']]);
    s=compareProgress(s);s.tick(.08);s.question();s.tick(.8);s.control('plus');s=compareProgress(s);s.choose(0,s.q.right);s=compareProgress(s);
    s.control('reveal');s=compareProgress(s);s.control('reissue');s=compareProgress(s);s.choose(0,(s.q.right+1)%s.q.list.length);s.control('reveal');s=compareProgress(s);
    s.next();s.question();s.control('reveal');s=compareProgress(s);s.next();s.question();s.control('skip',skipReasons[1]);s=compareProgress(s);
    s.question();s.tick(400);s=compareProgress(s);s.control('reveal');s.next();s=compareProgress(s);
    const b=compareProgress(s);
    while(!s.finished){answer(s);answer(b);assert.deepEqual(s.records,b.records);}
    assert.ok(b.finished);assert.equal(b.boss?.hp,s.boss?.hp);
  }
});
test('匿名续课不暴露姓名，拒收越界、顺序错误及篡改判定的备份',()=>{
  const s=create('teach',{teams:2,rounds:4},[['甲','乙'],['丙','丁']]);s.members[0].name='私有组名';answer(s);s.question();s.tick(2);
  const data=saveProgress(s,false);assert.ok(!JSON.stringify(data).includes('私有组名'));assert.ok(!JSON.stringify(data).includes('甲'));
  const clone=restoreProgress(data);assert.ok(clone.concealed);assert.equal(clone.groups[1].length,2);
  for(const alter of [d=>d.turn++,d=>d.actions[0].option=16,d=>d.actions[0].result='wrong',d=>d.sizes[0]=241,d=>d.clock=-2,d=>d.current.left=900,d=>d.lesson.names=['A','B'],d=>d.ranks[0]=40,d=>d.actions.push(null)]) {
    const bad=structuredClone(data);alter(bad);assert.throws(()=>restoreProgress(bad));
  }
});

test('匿名投屏讲评合并各轮实际选项，剔除展示、跳过、补答和未提交的个人信息',()=>{
  const s=create('warm',{teams:2,rounds:4,original:false},[['第一位考生'],['第二位考生']],bank.slice(0,1));
  s.question();s.control('reveal');s.next();
  s.question();s.control('skip','暂时缺席');
  s.question();s.tick(s.delay+1);s.next();
  s.question();s.choose(0,1-s.q.right);
  s.control('reissue');s.choose(0,s.q.right);s.next();
  answer(s,false);answer(s,true);answer(s,true);answer(s,false);
  const stats=analyze(s), cards=reviewCards(s.records,stats);
  assert.equal(cards.length,1);
  const card=cards[0],expected=bank[0].row;
  assert.equal(card.prompt,expected[0]);assert.equal(card.explanation,expected[5]);
  assert.deepEqual([card.total,card.correct,card.timeout],[6,2,1]);
  const offered=new Set(s.records.filter(e=>e.graded).flatMap(e=>e.choices));
  assert.deepEqual(card.options.map(o=>o.text),[...offered]);
  assert.equal(card.options.reduce((n,c)=>n+c.count,0),card.total-card.timeout);
  for(const row of card.options)assert.equal(row.count,s.records.filter(e=>e.graded&&e.choice===row.text).length);
  assert.ok(!JSON.stringify(cards).includes('考生'));
  assert.equal(stats.recovery,1);assert.equal(stats.shown,1);assert.equal(stats.skipped,1);
  const clean=create('warm');answer(clean,true);
  assert.deepEqual(reviewCards(clean.records,analyze(clean)),[]);
});

test('大班投屏增量进度与完整统计逐轮一致，含中途恢复、超时、缺席和补答',()=>{
  const groups=Array.from({length:12},(_,i)=>Array.from({length:20},(_,j)=>`座位${i}-${j}`));
  const s=create('warm',{teams:12,rounds:40},groups);
  let live=new LiveProgress(s);
  for(let i=0;i<480;i++) {
    if(i===223) live=new LiveProgress(s);
    s.question();
    if(i%19===0)s.control('skip',skipReasons[1]);
    else {
      if(i%17===0)s.control('reveal');
      else if(i%13===0)s.tick(30);
      else s.choose(0,i%5===0?(s.q.right+1)%s.q.list.length:s.q.right);
      if(i%25===0 && s.judgment==='wrong') {s.control('reissue');s.choose(0,s.q.right);}
      s.next();
    }
    const stats=analyze(s);
    assert.deepEqual(live.update(s),stats.task);
    assert.deepEqual(live.update(s),stats.task);
    assert.deepEqual([live.peak,live.streak,live.participated,live.version], [stats.peak,stats.streak,stats.participated,s.records.length]);
  }
  assert.ok(s.finished);
  for (const type of ['race','raid','quest']) {
    const x=create(type);const hud=new LiveProgress(x);
    while(!x.finished) {answer(x,x.turn%7!==3);assert.deepEqual(hud.update(x),analyze(x).task);}
  }
});

test('协作攻坚倒计时最后一秒、压线和真实超时的显示与判定一致',()=>{
  const s = create('raid',{teams:2,rounds:1,timeLimit:10});
  for (const [at,seconds] of [[0,10],[.01,10],[.99,10],[1,9],[9,1],[9.125,1],[9.999,1],[10,0],[10.03,0]]) {
    s.lessonTime = at;
    assert.equal(bossSeconds(s),seconds);
    assert.equal(analyze(s).task.caption, bossTime(s));
  }
  for (const [at,met,caption] of [[9.01,true,'0分10秒'],[10,true,'0分10秒'],[10+1e-13,true,'0分10秒'],[10.0001,false,'0分11秒 · 超出时限']]) {
    s.defeatedAt = at;
    const result = analyze(s);
    assert.equal(result.task.met,met);
    assert.equal(result.task.caption, '击破用时 '+caption);
  }
});

test('课堂临界正确率在投屏、复盘、CSV 中不进位成达标或满分',()=>{
  const s=create('race',{teams:7,rounds:7,goal:'accuracy',target:80});
  for (let i=0;i<49;i++) answer(s,i<39);
  const stats=analyze(s);
  assert.equal(stats.task.met,false);
  assert.equal(stats.task.caption,'正确率 79.6%');
  assert.equal(reportLines(s,stats)[2][3],'79.6%');
  assert.equal(rate(199,200),'99.5%');
  assert.equal(rate(1,480),'0.2%');
  assert.equal(rate(1,3),'33%');
  assert.equal(rate(0,0),'—');
  for(let n=1;n<=480;n++) for(let correct=0;correct<=n;correct++) {
    const target=Math.ceil(100*correct/n);
    const shown=parseFloat(rate(correct,n,{goal:'accuracy',target}));
    assert.equal(shown>=target,100*correct>=n*target);
    assert.equal(shown===100,correct===n);
    assert.equal(shown===0,correct===0);
  }
});
