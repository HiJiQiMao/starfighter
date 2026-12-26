// Exhaust every score pattern in two-round duels and 2–4 group sprints.
// Every seat is a separate synthetic student. These exercises never touch a real class.
import assert from 'node:assert/strict';
import {createClasses} from './classes.js';
import {seatMap} from './fleet.js';
import {sortieCrew} from './fleet-session.js';
import {Squad} from './squad.js';
import {seedRandom} from './lesson.js';
const bank=[{row:['哪一项是偶数','2','3','','',''],name:'测试'}];
const random=seedRandom(49367);
let cases=0, partial=0;
for(const n of [3,4,2])for(const mode of n===2 ? ['relay','duel'] : ['relay']){
  const groups=Array.from({length:n},(_,i)=>['同学'+i]);
  const names=groups.map((_,i)=>'组'+i);
  for(const floor of [false,true])for(let mask=0;mask<2**(2*n);mask++){
    const shelf=createClasses('{}');
    const item=shelf.save(null,{title:'测验',names,groups,numbers:groups.map(([name],i)=>[name,String(i+1)])});
    const crew=sortieCrew(shelf,seatMap(item,groups),{mode:'finish',count:2,floor},random);
    const g=new Squad({mode,auto:true,rounds:2,names,groups:mode==='duel'?null:groups,bank});
    g.random=random;g.signal=(k,v)=>{if(k==='ask')crew.install(g);if(k==='reveal')crew.record(g,v);};
    const correct=Array(n).fill(0);
    for(let i=0;i<2*n;i++){
      if(!g.pair || i%2===0)g.question();
      const hit=!!(mask&(1<<i));
      if(hit)correct[i%n]++;
      assert(g.choose(g.pair?i%2:0,hit?g.q.right:1-g.q.right));
      if(!g.pair || i%2===1)g.next();
    }
    assert(g.finished);
    const max=Math.max(...correct),leaders=correct.filter(c=>c===max).length;
    const draw=leaders>1;
    if(draw && leaders<n)partial++;
    const result=crew.settle(g);assert.equal(result,crew.settle(g));
    const pilots=shelf.items[0].hangar.pilots;
    const awards=pilots.map(p=>p.owned.length+(p.pending?.limit||0));
    const expected=correct.map(c=>!c?0:c===max?(draw?1:c):Number(floor));
    assert.deepEqual(awards,expected,JSON.stringify({mode,floor,correct,awards,expected}));
    assert.equal(result.granted,expected.reduce((sum,n)=>sum+n,0));
    assert.deepEqual(pilots.map(p=>p.wins),correct.map(c=>Number(!draw&&c===max)));
    assert.equal(result.pending.length,draw?0:1);
    assert(!draw || !result.mvp);cases++;
  }
}
console.log(`PASS ${cases} reward outcomes, ${partial} partial ties, both floor policies, no extra wins or duplicate awards`);
