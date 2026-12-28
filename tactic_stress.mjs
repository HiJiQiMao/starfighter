// Stress the full exercise path, including last-frame taps, long quizzes and replays.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { StarFlight } from './star-flight.js';
import { safeLane } from './flight.js';
import { laneCenter } from './tactics.js';
import { normalizeRows } from './bank.js';
import { starEffects } from './star-fx.js';
const rows=normalizeRows(JSON.parse(fs.readFileSync('art/seven.json','utf8'))).rows;
const bank=rows.map(row=>({row,name:'测验'}));
let games=0,topics=0,shields=0,choices=0,doors=0,segments=0,peak=0,foes=0,shots=0,peakTime=0;
const line=(a,b,c,d,e,col,h)=>{segments++;assert(Number.isFinite(a+b+c+d+e+h) && e>=0 && col)};
const rock=(x,z,size,phase)=>assert(Number.isFinite(x+z+size+phase));
for(let pilot=0;pilot<3;pilot++)for(let id=1;id<=100;id++){
  const long=id%29===0,delay=long?120:5+(id%3)*7,gap=long?0:((id-1)%5)*1.86;
  const g=new StarFlight([0,0,0,0],()=>{},{pilot,bank,delay,id,answerMode:pilot===0?'choice':'fly',timing:{first:long?60:1,gap},difficulty:id%3===0?1:0});
  let n=0;
  for(;n<800*60 && g.state==='run';n++){
    const h=g.challenge;
    if(h){
      if(h.kind!=='lane'){
        if(h.left<.08 || !long && h.elapsed>1.74){assert(g.charge(h.card.right));if(h.kind==='shield')shields++;else choices++;}
      }else if(pilot===1)g.steer(laneCenter(h.card.right,h.card.list.length));
      else if(h.locked<0 && (long?h.left<.025:h.elapsed>.89))assert(g.takeLane(h.card.right));
    }else if(n%9===0){
      let x=g.boss?.x??(g.orbs[0]?.z<.35?g.orbs[0].x:Math.sin(g.t*1.42)*.59);
      if(g.hazards.some(h=>!h.done && h.t<.97))x=safeLane(g.hazards,g.x)??g.x;
      // After a deliberately delayed first gate, fly around physical ramming
      // craft as well as the marked bombardment lanes. Do not bypass collision checks.
      if(g.foes.some(e=>e.z<.14 && Math.abs(e.x-x)<.35) && g.safe<.2){
        let best=Infinity,goal=x;
        for(let k=-9;k<=9;k++){
          const test=k*.098;let cost=Math.abs(test-x)+.81*Math.abs(test-g.x);
          for(const e of g.foes)if(e.z<.15 && Math.abs(e.x-test)<(e.kind==='tank'?.25:.18))cost+=3;
          for(const h of g.hazards)if(!h.done && h.t<.7 && Math.abs(h.x-test)<h.r+.08)cost+=10;
          if(cost<best){best=cost;goal=test;}
        }
        x=goal;
      }
      g.steer(x);if(g.energy===100 && (!g.boss || g.boss.z<.76))g.pulse();
    }
    g.tick(1/60);
    if(n%51===0){segments=0;starEffects(g,line,rock);peak=Math.max(peak,segments);assert(segments<=1024);}
    if(n%10===0){foes=Math.max(g.foes.length,foes);shots=Math.max(g.shots.length,shots);}
  }
  const tag=`关 ${id} 机 ${pilot}, ${g.state} ${g.hp}, 答题 ${g.correct}/${g.answered}, t=${n/60}`;
  assert.equal(g.state,'clear',tag);assert.equal(g.correct,g.questionTotal,tag);assert.equal(g.answered,4);assert.equal(g.results.length,4);
  doors+=g.results.filter(r=>r.kind==='lane').length;topics+=g.answered;games++;peakTime=Math.max(peakTime,n/60);
}
assert.equal(doors,400);assert.equal(choices,200);assert.equal(shields,600);assert.equal(topics,1200);
console.log('PASS mixed quizzes',JSON.stringify({games,topics,shields,choices,doors,peak,foes,shots,peakTime}));
