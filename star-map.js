import { sectors, starStage, patterns, objectives, formations, doctrine } from './sectors.js';
import { airframes } from './interceptor.js';
import { starCodes } from './campaign.js';
import { answerSelector, bindAnswerSelector } from './settings.js';
const two = n => String(n).padStart(2, '0');
const height = [54, 40, 43, 59, 51, 36, 40, 58, 50, 32];
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const title = id => id === 100 ? '100' : two(id);
const weapons = ['穿甲重炮', '追踪电弧', '冰晶僚机'];
const countStars = data => data.stars.reduce((sum,n)=>sum+n,0);
const $ = id => document.getElementById(id);
export function showStarMap({show, exit, data, selected, pilot, quiz, launch, pickBank, subject, bindStudent, student, reading, setReading}) {
  let active = selected || data.unlocked, craft = pilot;
  const select = (id, focus) => {
    const route = starStage(id), area = sectors[route.sector.index];
    active = id;
    const sectorOptions = sectors.map(s => `<option value="${s.index}" ${s.index===area.index?'selected':''}>${two(s.index+1)}　${s.name}　${s.index*10+1}–${s.index*10+10} 关</option>`).join('');
    const lines = area.levels.map((l,i)=>`${5+10*i},${height[i]}`).join(' ');
    const nodes = area.levels.map((l,i)=>{
      const score=data.stars[l.id-1], locked=l.id>data.unlocked;
      const type=l.flagship?'母舰':l.elite?'精英':'';
      return `<button class="starNode ${l.flagship?'flagship':l.elite?'elite':''}" style="--lift:${height[i]}%" data-stage="${l.id}" data-locked="${locked}" aria-pressed="${id===l.id}" aria-label="第 ${l.id} 关 ${l.title} ${type} ${locked?'待解锁':score+' 星'}"><span>${title(l.id)}</span><small>${locked?(type||'◇'):score?stars(score):(type||'出击')}</small></button>`;
    }).join('');
    const enemy=Array.from(new Set(route.roster)).map(role=>starCodes[role][0]).join('、') || '侦察编队';
    const target=quiz?'本关全部答对':objectives[route.goal][0];
    const ready=id<=data.unlocked;
    const map=`<section id="starMap" style="--glow:${area.tone};--backdrop:var(--sector${area.index})">
      <div class="starNav">
        <button data-move="-1" aria-label="上一星域" ${area.index===0?'disabled':''}>‹</button>
        <select id="starSector" aria-label="选择星域">${sectorOptions}</select>
        <button data-move="1" aria-label="下一星域" ${area.index===9?'disabled':''}>›</button>
        <button id="starFocus">进度　${data.unlocked} / 100</button><span class="starTotal">★ ${countStars(data)} / 300</span>
      </div>
      <div class="starVista">
        <header><strong>${area.name}</strong><span>${area.hint}</span></header>
        <div class="starPath"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${lines}"/></svg>${nodes}</div>
      </div>
      <section class="starDossier" aria-live="polite">
        <div class="starBrief"><h3>${title(id)}　${route.title}<span>${route.label}</span></h3>
          <div>${formations[route.path]} · ${enemy}　 /　${Array.from(new Set(route.order)).map(x=>patterns[x]).join('、')}</div>
          <div class="starMerit">★ 通关　★ 耐久 ≥ 50%　★ ${target}</div>
        </div>
        <div class="starCraft">${airframes.map(([name],i)=>`<button data-craft="${i}" aria-pressed="${craft===i}" ${student?'disabled':''} title="${doctrine[i].join(' → ')}"><img alt="" src="${vehicleAssets['angle'+i+'1']}"><strong>${name}</strong><small>${weapons[i]}</small></button>`).join('')}</div>
      </section>
      <div class="starPlan">${bindStudent?'<button id="starStudent"></button>':''}${pickBank?`<div class="starSwitch"><button data-voyage="quiz" aria-pressed="${quiz}">答题空战</button><button data-voyage="rush" aria-pressed="${!quiz}">纯空战</button></div>${quiz?'<button id="starBank"></button>'+answerSelector(reading):''}`:''}<span>${ready?quiz?'长题和复杂题使用固定题板':'左右移动穿过强化门，蓄满能量释放大招':'预览中，请先通过第 '+(id-1)+' 关'}</span></div>
    </section>`;
    show('NOVA  /  STAR CHART','星域远征',map,[
      ['返回',exit],
      [ready?`出击　第 ${id} 关`:'尚未解锁',()=>{ if(ready)launch(id,craft,quiz); },true],
    ],exit);
    $('panel').className='academy starPanel';
    const enter=$('modalActions').lastElementChild;
    enter.id='starLaunch';enter.disabled=!ready;
    const root=$('starMap');
    const refresh=i=>select(i*10+1,'#starSector');
    $('starSector').onchange=e=>refresh(Number(e.target.value));
    $('starFocus').onclick=()=>select(data.unlocked,'#starFocus');
    root.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>refresh(area.index+Number(b.dataset.move)));
    root.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>select(Number(b.dataset.stage),`[data-stage="${b.dataset.stage}"]`));
    root.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>{
      if(student)return;
      craft=Number(b.dataset.craft);
      select(active,`[data-craft="${craft}"]`);
    });
    root.querySelectorAll('[data-voyage]').forEach(b=>b.onclick=()=>{
      quiz=b.dataset.voyage==='quiz';
      select(active,`[data-voyage="${b.dataset.voyage}"]`);
    });
    if($('starBank')){
      bindAnswerSelector(setReading);
      $('starBank').textContent=`题库 · ${subject}　›`;
      $('starBank').onclick=()=>pickBank(active,craft,quiz);
    }
    if($('starStudent')){
      $('starStudent').textContent=student ? `飞行员 · ${student}　›` : '选择学生　›';
      $('starStudent').onclick=()=>bindStudent(active,craft,quiz);
    }
    if(focus)root.querySelector(focus)?.focus({preventScroll:true});
  };
  select(active);
}
