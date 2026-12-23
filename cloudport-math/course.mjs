import {writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {strict as assert} from 'node:assert';
import {rows,stages} from './questions.mjs';
import {Squad,shuffle} from '../squad.js';
import {defaults,seedRandom,packLesson,unpackLesson,estimate} from '../lesson.js';
const here=path.dirname(fileURLToPath(import.meta.url));
export const destination=path.join(here,'课例');
export const title='云港补给行动';
export const files=['01-云港补给行动-五分钟热身.json','02-云港补给行动-老师带练.json'];
export const page='云港补给行动-数学课堂.html';
const seed=41625;
const permutation=shuffle([...rows.keys()],seedRandom(seed)).reverse();
const bank=[];
rows.forEach((r,i)=>{bank[permutation[i]]=r;});
export const names=Object.fromEntries(stages.flatMap((s,i)=>s.rows.map(r=>[r[0],`第${i+1}站 · ${s.name}`])));
export const docs=[false,true].map(manual=>{
  const plan={...defaults(manual?'teach':'warm'),seed,teams:4,rounds:4,delay:manual?30:14,lecture:manual,
    timing:manual?{first:0,gap:0,reveal:2.5,manual:true}:{first:3.25,gap:1.25,reveal:2.5,manual:false}};
  const cfg=packLesson({plan,rows:bank},true,false);
  const restored=unpackLesson(cfg,4);
  assert.deepEqual(restored.rows,bank);assert.deepEqual(restored.plan,plan);
  assert.equal(estimate(plan).seconds,manual?672:286);
  const s=new Squad({mode:plan.mode,bank:restored.rows.map(row=>({name:names[row[0]],row})),lesson:plan,names:restored.names,original:plan.original,rounds:plan.rounds,delay:plan.delay});
  const positions=[[],[],[],[]];
  rows.forEach((row,i)=>{
    assert(!s.finished);assert(s.control('ask'));assert.deepEqual(s.q.q.row,row);
    assert.equal(s.q.list[s.q.right],row[1]);assert.equal(s.q.list.length,4);assert.equal(new Set(s.q.list).size,4);
    assert.equal(s.index,i%4);positions[s.index].push(s.q.right);s.choose(0,s.q.right);
    if(manual){assert(s.awaiting);s.control('reveal');}s.next();
  });
  assert(s.finished);assert.equal(s.correct,16);assert.equal(s.points,9600);assert(positions.every(set=>new Set(set).size===4));
  return cfg+'\n';
});
export function buildData(){
  mkdirSync(destination,{recursive:true});
  docs.forEach((doc,i)=>writeFileSync(path.join(destination,files[i]),doc));
  const cells=v=>'"'+String(v).replaceAll('"','""')+'"';
  const csv=[['题目','正确答案','干扰项1','干扰项2','干扰项3','解析','题型'],...rows.map(r=>[...r,'单选题'])];
  writeFileSync(path.join(destination,'教师用-题库与解析.csv'),'\ufeff'+csv.map(line=>line.map(cells).join(',')).join('\r\n')+'\r\n');
  console.log('16 unique questions in four matched rounds, balanced choices, 4 groups, 9600 points, both plans verified');
}
