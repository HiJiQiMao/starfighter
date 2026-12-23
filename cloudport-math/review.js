import {stages} from './questions.mjs';
import {rate as formatRate} from '../lesson.js';
import {examples,diagram} from './board.mjs';
const get=id=>document.getElementById(id);
const routes=new Map(stages.flatMap((s,i)=>s.rows.map(r=>[r[0],[r[1],i]])));
function indexOf(row){
  const match=routes.get(row[0]);return match && match[0]===row[1] ? match[1] : -1;
}
export function stageLabel(row){const i=indexOf(row);return i<0?'自选题库':`第${i+1}站 · ${stages[i].name}`;}
export const isCargo=rows=>!!rows?.length && rows.every(r=>indexOf(r)>=0);
const rate=(r,lesson)=>formatRate(r.correct,r.n,lesson);
export function groupResults(stats){
  const info=stages.map(({name,action},i)=>({name,action,i,n:0,correct:0,timeout:0,missed:[],misses:0}));
  // Use only the graded item aggregates from the classroom scoring engine.
  for (const q of stats.items){
    const row=info[indexOf(q.row)];if(!row)return null;
    row.n+=q.n;row.correct+=q.correct;row.timeout+=q.timeout;row.misses+=q.misses;
    if(q.misses)row.missed.push(q);
  }
  const focus=info.filter(r=>r.misses).sort((a,b)=>b.misses-a.misses||a.correct/a.n-b.correct/b.n||a.i-b.i)[0];
  return {info,focus};
}
function adjustLessonBoard(){
  const pane=get('body'),steps=get('routeSteps');
  if(!steps?.querySelector('svg'))return;
  const shift=steps.getBoundingClientRect().bottom-pane.getBoundingClientRect().bottom;
  if(shift>0)pane.scrollTop+=shift+5;
}
window.addEventListener('resize',()=>{if(get('routeSteps'))requestAnimationFrame(adjustLessonBoard);});
function rowMarkup(t,first){
  return `<section class="routeRow${first?' firstStop':''}">
    <div class="routeStation"><span>0${t.i+1}</span><div><small>${t.action}</small><b>${t.name}</b></div></div>
    <div class="routeGrade"><strong>${t.n?`${t.correct} / ${t.n}`:'—'}</strong><div>
      <div class="routeTrack" aria-hidden="true"><i style="width:${t.n?100*t.correct/t.n:0}%"></i></div>
      <small>${!t.n?'暂无计分题':`${rate(t)} 正确　·　${t.timeout} 次超时`}</small></div></div>
    <div class="routeReview"><button class="plainKey" data-review="${t.i}" aria-label="${t.name}，讲评 ${t.missed.length} 道错题" ${t.missed.length?'':'disabled'}>${t.missed.length?`讲评 ${t.missed.length} 题`:'无错题'}</button><button class="plainKey" data-extra-task="${t.i}" aria-label="${t.name}，再试一题">再试一题 ›</button></div>
  </section>`;
}
export function addSummary(data,anchor,back,{screen,projection,downloadCsv}){
  if(!isCargo(data.snapshot.rows))return;
  const route=groupResults(data.stats);if(!route)return;
  const {info,focus}=route;
  const openButton=document.createElement('button');openButton.id='airReport';openButton.className='plainKey';
  openButton.textContent='四站小结';openButton.onclick=()=>summary();anchor.before(openButton);
  const close=()=>{back();get('airReport')?.focus();};
  function summary(target){
    const tip=focus?`可以先讲「${focus.name}」`:(data.stats.n?'计分题全部答对':'这节课还没有计分题');
    const reason=focus?`这站有 ${focus.misses} 次未答对${focus.timeout?'，其中 '+focus.timeout+' 次超时':''}。`:'选一站再试一道新题，口头说出理由。';
    screen('ROUTE','四站小结',`<div id="routeSummary"><div class="routeAdvice"><b>${tip}</b><span>${reason}</span></div>
      <div class="routeLegend">${data.s.aborted?'提前结课　·　':''}全班答对 ${data.stats.correct} / ${data.stats.n} 次　·　超时计入，跳过、展示、中断和补答均不计分</div>
      ${info.map(t=>rowMarkup(t,focus===t)).join('')}
      <small>讲评只看这一站的错题。再试一题用新题，可逐步看图、揭晓，不记名、不计分。</small></div>`,
      [['返回',close],['下载四站统计',download],['开始加练',()=>practice(focus?.i??0),true]],close);
    for(const b of document.querySelectorAll('#routeSummary [data-review]:enabled'))b.onclick=()=>{
      const i=Number(b.dataset.review);
      projection({...data,stats:{...data.stats,missed:info[i].missed}},()=>summary(`[data-review="${i}"]`));
    };
    for(const b of document.querySelectorAll('#routeSummary [data-extra-task]'))b.onclick=()=>practice(+b.dataset.extraTask);
    if(target)document.querySelector(target)?.focus();
  }
  function download(){
    const rows=[['站次','任务','练习内容','计分次数','答对次数','正确率','未答对次数（含超时）','超时次数','错题数'],
      ...info.map(t=>[t.i+1,t.name,t.action,t.n,t.correct,rate(t),t.misses,t.timeout,t.missed.length]),
      ['全班','云港补给行动','仅统计计分题',data.stats.n,data.stats.correct,rate(data.stats,data.s.lesson),data.stats.n-data.stats.correct,data.stats.timeout,data.stats.missed.length]];
    downloadCsv('云港补给行动-四站统计.csv',rows);
  }
  function practice(i){
    const q=examples[i];let step=0,vote=-1;
    const goBack=()=>summary(`[data-extra-task="${i}"]`);
    const shift=n=>practice((i+n+examples.length)%examples.length);
    screen('COACH','看图再练',`<div id="routeLab">
      <nav aria-label="切换练习">${stages.map((t,n)=>`<button class="plainKey" data-lab="${n}" aria-pressed="${n===i}">${t.name}</button>`).join('')}</nav>
      <section id="routeExercise" tabindex="-1" aria-label="${stages[i].name}，不计分练习">
        <h3>${q.question}</h3><div class="labChoices">${q.choices.map((t,n)=>`<button data-pick="${n}" aria-pressed="false"><kbd>${n+1}</kbd><span>${t}</span></button>`).join('')}</div>
        <div id="routeSteps" aria-live="polite" aria-atomic="true"></div>
      </section></div>`,[['返回小结',goBack],['下一站 ›',()=>shift(1)],['看图提示',toggle,true]],goBack);
    const stage=get('routeExercise'),next=get('modalActions').lastElementChild;
    for(const b of document.querySelectorAll('#routeLab [data-lab]'))b.onclick=()=>{if(i!==+b.dataset.lab)practice(+b.dataset.lab);};
    const picks=Array.from(stage.querySelectorAll('[data-pick]'));
    for(const [j,b] of picks.entries())b.onclick=()=>choose(j);
    function choose(j){if(step===2)return;vote=j===vote?-1:j;draw();}
    function toggle(){step=(step+1)%3;if(!step)vote=-1;draw(true);}
    function draw(moved=false){
      const final=step===2;
      next.textContent=['看图提示','揭晓解法','重新试答'][step];
      for(const [j,b] of picks.entries()){
        b.disabled=final;b.setAttribute('aria-pressed',String(j===vote));
        b.classList.toggle('labRight',final&&j===q.answer);
        b.setAttribute('aria-label',`${j+1}，${q.choices[j]}${final&&j===q.answer?'，正确答案':''}`);
      }
      const note=vote===-1?'':final?(vote===q.answer?'选对了。':'再想一想。'):`已选 ${vote+1}，揭晓前可以改选。`;
      const panel=get('routeSteps');
      panel.innerHTML=(step?diagram(i,final):'')+(final?`<div class="labExplain"><b>${q.result}</b><p>${note}${q.explain}</p></div>`:
        `<div class="labHint"><b>${step?q.clue:'先独立想一想，再说说你的算法。'}</b><p>${note}点选或按 1 至 4 试答，空格${step?'揭晓':'看图'}。本题不计分。</p></div>`);
      stage.focus({preventScroll:true});
      if(moved){
        if(!step)get('body').scrollTop=0;
        else adjustLessonBoard();
      }
    }
    stage.onkeydown=e=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
      const k=e.code;
      if(!/^(Digit|Numpad)[1-4]$/.test(k)&&!['ArrowLeft','ArrowRight','Enter','Space','NumpadEnter'].includes(k))return;
      if(e.target.closest('[data-pick]')&&['Enter','Space','NumpadEnter'].includes(k)){if(e.repeat)e.preventDefault();return;}
      e.preventDefault();if(e.repeat)return;
      if(k.startsWith('Arrow'))shift(k==='ArrowRight'?1:-1);
      else if(/[1-4]$/.test(k))choose(+k.at(-1)-1);
      else toggle();
    };
    draw();
  }
}
