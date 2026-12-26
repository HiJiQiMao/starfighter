// A match owns a single board. Keep the 3D field for the active ship, and use
// small cached illustrations for the other seats. Never rebuild it on a clock tick.
import { aircraftBadge, paintBadges } from './fleet-controls.js';
import { refFor } from './fleet.js';
const hues=['#ff987c','#7cdbff','#a2edba','#ffe292','#d1afff','#ffb3de'];
const basic=[0,0,0,0,0];
const number=x=>x.toLocaleString('zh-CN');
const label=(el,x)=>{if(el.textContent!==x)el.textContent=x;};
export const sideName=(s,p)=>s.concealed?`第${p.side+1}组`:p.name;
export function projectedResult(s){
  if(!s.concealed||s.shared||s.aborted||s.pair)return s.result;
  const best=s.members.filter(p=>p.score===Math.max(...s.members.map(m=>m.score)));
  if(best.length===s.members.length)return '势均力敌 · 平局';
  return best.length===1?sideName(s,best[0])+' 获胜':'并列第一 · '+best.map(p=>sideName(s,p)).join('、');
}
// Champions keep their side, including a blue-side win. The next seat is selected
// within the challenger's class. An unrelated class must never be chosen implicitly.
export function nextChallenger(shelf,champion,outgoing){
  const uid=outgoing?.uid || champion?.uid;
  const entry=shelf.items.find(item=>item.hangar?.uid && item.hangar.uid===uid);
  if(!entry)return null;
  const roster=entry.hangar.pilots;
  const previous=roster.findIndex(p=>p.no===outgoing?.no);
  for(let i=1;i<=roster.length;i++){
    const seat=(previous+i)%roster.length, p=roster[seat];
    if((champion?.uid===uid && champion.no===p.no)||p.no===outgoing?.no)continue;
    return {seat,ref:refFor(entry,p)};
  }
  return null;
}
// Largest remainders keep the visible damage shares at exactly 100%. Use actual
// damage, so a finishing shot worth less than 130 is not over-rewarded.
export function shares(members){
  const sum=members.reduce((n,p)=>n+p.damage,0);
  if(!sum)return members.map(()=>0);
  const parts=members.map(p=>p.damage*100/sum),result=parts.map(Math.floor);
  const order=Array.from(parts.keys()).sort((a,b)=>(parts[b]-result[b])-(parts[a]-result[a])||a-b);
  const left=100-result.reduce((n,i)=>n+i,0);
  for(let i=0;i<left;i++)result[order[i]]++;
  return result;
}
export function mountFormation(s){
  const field=document.getElementById('battle'),strip=document.getElementById('formationStrip');
  strip.replaceChildren();strip.hidden=true;strip.className='';
  delete field.dataset.chart;delete field.dataset.crowd;
  if(!s?.auto || !s.team || (s.lesson && s.mode==='relay' && s.lesson.type!=='race'))return null;
  const count=s.members.length,raid=s.mode==='raid',cards=!raid&&count<=4;
  strip.className=cards?'racing':'seats';field.dataset.chart=cards?'race':raid?'damage':'points';
  field.dataset.crowd=count>6?'many':'few';
  strip.style.setProperty('--slots',count);strip.style.setProperty('--row',count>6?Math.ceil(count/2):count);
  strip.setAttribute('aria-label',raid?'各组实际伤害占比':cards?'编队竞速航程':'各组累计得分');
  const rows=s.members.map((p,i)=>{
    const entry=document.createElement('div');entry.className='formationSeat';
    entry.style.setProperty('--seat',hues[i%hues.length]);
    entry.innerHTML='<b></b>'+(cards?'<div class="seatFrame"></div>':'')+'<strong></strong><i></i>';
    strip.append(entry);
    return {entry,name:entry.firstElementChild,badge:entry.querySelector('.seatFrame'),value:entry.querySelector('strong'),fill:entry.lastElementChild};
  });
  strip.hidden=false;
  let lastTurn=-1,lastState='',hiddenNames,points=-1,actor=-1,kit,attack;
  function update(){
    const move=s.attack?.type==='rush'?s.attack.turn:0,parts=s.lead.kit;
    if(s.turn===lastTurn&&lastState===s.state&&s.concealed===hiddenNames&&points===s.points&&actor===s.index&&parts===kit&&move===attack)return;
    lastTurn=s.turn;lastState=s.state;hiddenNames=s.concealed;points=s.points;actor=s.index;kit=parts;attack=move;
    const share=raid?shares(s.members):null;
    let repaint=false;
    const round=Math.floor(Math.max(0,s.turn-Number(s.state!=='run'))/count);
    const maximum=s.total/count;
    for(let i=0;i<count;i++){
      const p=s.members[i],row=rows[i];
      label(row.name,sideName(s,p));
      row.entry.classList.toggle('inFront',i===s.index);
      row.entry.classList.toggle('surging',!!move&&i===s.index);
      const progress=raid?share[i]:100*p.correct/maximum;
      row.fill.style.transform='scaleX('+Math.min(1,progress/100)+')';
      label(row.value,raid?share[i]+'%':number(p.score)+(cards?' 分':''));
      if(!cards)continue;
      const team=s.crew?.grid[i];
      const flight=team?.[round%team.length]?.ship;
      const rank=Math.max(p.flightRank,flight?.rank||1),craft=flight?.craft??p.defaultHero;
      const gear=flight?.gear||basic;
      if(row.craft!==craft||row.rank!==rank||row.gear!==gear){
        row.craft=craft;row.rank=rank;row.gear=gear;
        row.badge.innerHTML=aircraftBadge({craft,rank,gear});repaint=true;
      }
      const range=`航程 ${p.correct} / ${maximum}`;
      if(row.entry.dataset.distance!==range)row.entry.dataset.distance=range;
    }
    if(repaint)paintBadges(strip);
  }
  update();return update;
}
