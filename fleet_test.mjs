import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createClasses,parseClasses} from './classes.js';
import {assemblePilot,addParts,bindHangar,seatMap,rank,validPilot,ready,policyFor,loadout,ace,power,leaderboard,bound,drawParts} from './fleet.js';
import {sortieCrew,finishCrate,previewCrate} from './fleet-session.js';
import {splitRoster} from './bank.js';
import {seedRandom,defaults,packLesson,checkPlan} from './lesson.js';
import {Squad} from './squad.js';
import portable from './desktop/portable.cjs';
const store=new Map(),key='nova.sunchase4.savedClasses.v1',get=()=>store.get(key);
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const raw={format:'starfighter.classes',version:1,classes:[{title:'旧班级',names:['甲组','乙组'],groups:[['甲','丙'],['乙','丁']]}]};
const old=JSON.stringify(raw);store.set(key,old);
const shelf=createClasses();assert.deepEqual(shelf.items,raw.classes);assert.equal(get(),old);assert.equal(shelf.serialize(),old);
const {groups,numbers}=splitRoster([['姓名','学号'],['小明','001'],['小明','002'],['小明·2','003'],['乙','004']],2,null);
assert.deepEqual(groups,[['小明','小明·2'],['小明·3','乙']]);
assert.throws(()=>bindHangar(null,groups,[['小明','123'],['乙','１２３']]),/重复/);
assert.throws(()=>bindHangar(null,groups,[['小明',{}]]),/学号/);
const record=shelf.save(shelf.items[0],{...raw.classes[0],groups,numbers}),uid=record.hangar.uid;
const refs=seatMap(record,groups),first=refs[0][0],second=refs[1][0],p=ref=>bound(shelf,ref);
assert.equal(first.no,'001');assert.equal(second.no,'002');assert.equal(rank(p(first).gear),1);
assert.equal(ready(p(first),1),false);assert.equal(power(p(first)),1000);assert.equal(ace(p(first)),0);
const before=get();
assert.throws(()=>shelf.update([first,second],([a,b])=>{a.owned.push(5);assemblePilot(b,0,[0,0,0,0,5]);}),/解锁/);
assert.equal(get(),before);assert.deepEqual(p(first).owned,[]);
assert.throws(()=>shelf.update([first],([a])=>{a.wins=5;}),/未保存/);
assert.throws(()=>shelf.update([first],([a])=>assemblePilot(a,2,a.gear)),/解锁/);
assert.throws(()=>shelf.update([{uid:'not-here',no:'001'}],()=>{}),/班级/);
assert.throws(()=>sortieCrew(shelf,[[first],[first]]),/同一名/);assert.equal(sortieCrew(shelf,[[null],[null]]),null);
shelf.update([first],([a])=>{addParts(a,[1,7,13,4,10],true);assemblePilot(a,2,a.gear);});
assert.equal(rank(p(first).gear),6);assert.equal(power(p(first)),2670);
assert.equal(shelf.items[0].hangar.uid,uid);assert.throws(()=>shelf.save(record,record),/变化/);
const adjusted=shelf.save(shelf.items[0],{...shelf.items[0],groups:[['乙','小明·2'],['小明·3','新名字']],numbers:[['新名字','001'],...numbers.slice(1)]});
assert.equal(p(first).name,'新名字');assert.equal(p(first).craft,2);assert.equal(p(second).craft,0);
assert.equal(seatMap(adjusted,adjusted.groups)[1][1].no,'001');
assert(!shelf.serialize().includes('hangar')&&!shelf.serialize().includes('001'));
const clone=shelf.restore(JSON.parse(shelf.backup()))[0];assert.notEqual(clone.hangar.uid,uid);assert.deepEqual(clone.hangar.pilots,adjusted.hangar.pilots);
assert.notEqual(clone.title,adjusted.title);const copy=createClasses(shelf.serialize());assert.equal(copy.privateItems.length,0);
const spoof=JSON.parse(shelf.backup());spoof.classes[1].hangar.pilots[1].gear[0]=11;
assert.throws(()=>shelf.restore(spoof),/机库/);assert.equal(shelf.items.length,2);
const other=createClasses(),saved=get();store.set(key,old);assert.throws(()=>other.update([first],([a])=>a.played++),/另一窗口/);assert.equal(bound(other,first).played,0);
store.set(key,'{x');const damaged=createClasses();assert.throws(()=>damaged.save(null,raw.classes[0]),/暂停写入/);assert.equal(get(),'{x');store.set(key,saved);
const plan=defaults();delete plan.rewards;assert.deepEqual(checkPlan(plan).rewards,policyFor());
plan.rewards={mode:'choose',count:3,floor:true};assert.deepEqual(JSON.parse(packLesson({plan,classUid:uid})).plan.rewards,plan.rewards);
assert(!packLesson({plan,classUid:uid}).includes(uid));assert.throws(()=>checkPlan({...plan,rewards:{...plan.rewards,count:4}}));
console.log('PASS old classes unchanged, same names, student ID, edits, private backup, damaged/concurrent storage, config and locked parts');
const random=seedRandom(771);
const pair=[[first],[second]];
const bank=[{row:['1+1','2','1','3','4','解析'],name:'测试'}];
function match(mode,policy,rounds=2,grouped=false){
  const item=shelf.items[0];
  const g=new Squad({mode,names:item.names,bank,auto:true,rounds,groups:grouped?item.groups:null});
  g.crew=sortieCrew(shelf,grouped?seatMap(item,item.groups):pair,policy,random);g.crew.install(g);
  g.signal=(key,ok)=>{if(key==='reveal')g.lastOffers=g.crew.record(g,ok);if(key==='resume'||key==='ask')g.crew.install(g);};
  return g;
}
function answer(g,...answers){
  g.question();answers.forEach((v,i)=>g.choose(i,v?g.q.right:(g.q.right+1)%g.q.list.length));
  assert.equal(g.state,'reveal');assert.deepEqual(g.crew.record(g,answers),[]);
  g.next();
}
const duel=match('duel');assert.equal(duel.lead.rank,6);assert.equal(duel.pilot,2);assert.equal(duel.partner,0);
answer(duel,true,true);answer(duel,true,false);assert(duel.finished);
const r=duel.crew.settle(duel);assert.equal(r,duel.crew.settle(duel));assert.equal(r.pending.length,1);
assert.equal(p(first).wins,1);assert.equal(p(first).correct,2);assert.equal(ace(p(first)),50);assert.equal(p(second).owned.length,0);
const pending=p(first).pending;assert.equal(pending.limit,2);assert.equal(pending.pool.length,4);
assert.throws(()=>finishCrate(shelf,first,pending.id,[1,7],true));assert.throws(()=>finishCrate(shelf,second,pending.id,pending.pool.slice(0,2),true));
const ids=pending.pool.slice(-2),preview=previewCrate(p(first),ids);finishCrate(shelf,first,pending.id,ids,true);assert.deepEqual(loadout(p(first)),preview);
assert.throws(()=>finishCrate(shelf,first,pending.id,ids,true));
const floor=match('duel',{...policyFor(),floor:true});answer(floor,true,true);answer(floor,true,false);floor.crew.settle(floor);assert.equal(p(second).owned.length,1);
const flat=match('duel',undefined,1);answer(flat,true,true);assert.equal(flat.crew.settle(flat).pending.length,0);assert.equal(p(second).owned.length,2);
const abort=match('duel');answer(abort,true,true);abort.conclude(true);const baseline=get();abort.crew.settle(abort);assert.equal(get(),baseline);
const coop=match('coop',undefined,3);answer(coop,true,true);assert(coop.sync);coop.second.hp=0;answer(coop,true,false);assert.equal(coop.rescue,1);assert.equal(coop.second.hp,45);answer(coop,true,true);assert.equal(coop.boss.hp,0);
const both=coop.crew.settle(coop);assert.equal(both.pending.length,2);assert.equal(p(second).wins,1);
for(const mode of ['instant','choose']){
  const now=match('duel',{...policyFor(),mode},1);answer(now,true,true);
  const choices=now.lastOffers;assert.equal(choices.length,2);assert.equal(choices[1].pool.length,mode==='instant'?1:3);
  const take=choices.map(ch=>ch.pool.at(-1));assert.throws(()=>now.crew.claim(choices,[-1,...take.slice(1)]));
  now.crew.claim(choices,take);now.crew.install(now);
  assert.throws(()=>now.crew.claim(choices,take));assert(p(second).gear.includes(take[1]));assert.equal(now.crew.settle(now).pending.length,0);
}
console.log('PASS reward A, limit, ownership, atomic settlement, tie, floor, abort, co-op, rescue, B instant and pick, skip and pending recovery');
const raid=match('raid',undefined,1,true),books=shelf.items[0].hangar.pilots.map(v=>v.owned.length);
answer(raid,true);answer(raid,true);const result=raid.crew.settle(raid);
assert.equal(result.played,4);assert.equal(result.pending.length,1);assert.equal(result.mvp.damage,130);
shelf.items[0].hangar.pilots.forEach((v,i)=>assert.equal(v.owned.length,books[i]+1));
const relay=match('relay',undefined,2,true);answer(relay,true);answer(relay,false);answer(relay,false);answer(relay,true);relay.crew.settle(relay);
const practice=match('raid');practice.practice=true;assert.deepEqual(practice.crew.record(practice,[true]),[]);
const solo=sortieCrew(shelf,[[second]],policyFor(),random),sim={sortie:{},turn:1,defeated:1};
const soloResult=solo.settle(sim);assert.equal(soloResult.pending.length,1);assert.equal(p(second).pending.limit,1);
const lineup=leaderboard(shelf.items[0],'power');assert(lineup.every((row,i)=>!i||row.power<=lineup[i-1].power));
assert(shelf.items[0].hangar.pilots.every(validPilot));assert.equal(new Set(drawParts(p(second),[],30,random)).size,15-p(second).owned.length);
const large=createClasses(old),mass=splitRoster(Array.from({length:240},(_,i)=>['测试'+i,''+(1000+i)]),12,null);
const crowd=large.save(null,{...mass,names:mass.groups.map((_,i)=>'组'+i),title:'大班'}),all=seatMap(crowd,crowd.groups);
const c=sortieCrew(large,all,policyFor(),random);const big=new Squad({mode:'raid',names:crowd.names,bank,auto:true,rounds:40,groups:crowd.groups});
for(let i=0;i<480;i++){c.install(big);big.question();big.choose(0,big.q.right);c.record(big,[true]);big.next();}
const final=c.settle(big);assert.equal(final.granted,242);assert.equal(final.pending.length,1);assert(large.privateItems[0].hangar.pilots.every(v=>v.correct===2&&v.owned.length===1&&v.wins===1));
console.log('PASS class raid, rotating seats, whole roster, single MVP, practice, solo, dual rankings and 240 students 480 turns');
const dir=mkdtempSync(join(tmpdir(),'star-fleet-'));
try{
  const io=portable.createStore(dir,true);assert.equal(io.read(),'');assert(io.save(old));const im=portable.createStore(dir,true);assert.equal(im.read(),old);
  assert(io.save(get()));assert(!im.save(old));assert.equal(readFileSync(join(dir,'随身班级.备份.json'),'utf8'),old);
  const restart=portable.createStore(dir,true);assert.deepEqual(parseClasses(JSON.parse(restart.read()),true),shelf.items);
  const tampered=JSON.parse(get());tampered.classes[0].hangar.pilots[0].gear[0]=12;assert.throws(()=>restart.save(JSON.stringify(tampered)),/机库/);
}finally{for(const name of ['随身班级.备份.json','随身班级.json'])try{unlinkSync(join(dir,name));}catch(e){if(e.code!=='ENOENT')throw e;}rmdirSync(dir);}
console.log('PASS desktop portable class migration, backup, file conflict, rejection of invalid gear');
// The supplied CSV and the download button label the optional ID differently.
for(const header of ['学号（选填）','学号（可选）','学号','学生编号']) {
  const data=splitRoster([['名单'],['班级',header,'学生姓名'],['一','001','甲'],['一','008','乙']],2,null);
  assert.deepEqual(data.numbers,[['甲','001'],['乙','008']]);
}
assert.deepEqual(splitRoster([['姓名','联系电话'],['甲','138'],['乙','139']],2,null).numbers,[]);
assert.deepEqual(splitRoster([['序号','姓名','班级'],['1','甲','一'],['2','乙','一']],2,null).groups,[['甲'],['乙']]);
assert.throws(()=>splitRoster([['题目','正确答案','干扰项1'],['问题甲','对','错'],['问题乙','对','错']],2),/题库/);
console.log('PASS optional IDs, extra columns, name column detection and wrong-template rejection');
