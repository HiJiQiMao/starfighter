// One overlay, one active clock and the same renderer used to fly. No second
// WebGL context, idle animation loop or saved reference to the preview aircraft.
import {airframes} from './interceptor.js';
import {catalog,part,slots,slot,power,rank,ready,copyPilot,bound,addParts,assemblePilot,recruit} from './fleet.js';
import {finishCrate} from './fleet-session.js';
const $=id=>document.getElementById(id);
const art=[
  'M3 6 16 11 29 6 22 18 16 23 10 18Z M7 11 16 15 25 11M16 11V23',
  'M19 2Q8 13 9 19C10 16 13 15 14 13Q11 24 16 29Q26 23 22 13Q20 17 19 17Q16 11 19 2Z',
  'M9 25 5 18 11 12 14 15 24 5 27 8 17 18 20 21 14 27ZM12 22 17 17M6 27 9 24',
  'M16 3Q7 14 7 19A9 9 0 1 0 25 19Q25 14 16 3ZM11 19Q11 23 15 24',
  'M2 11 11 15 16 5 21 15 30 11 24 22 18 19 16 25 14 19 8 22ZM16 12V16',
];
export const glyph=i=>`<svg aria-hidden="true" viewBox="0 0 32 32" stroke-width="1.7"><path d="${art[i]}"/></svg>`;
const grade=['原装','精制','稀有','典藏'];
const tile=(id,i,locked=false)=>{
  const a=part(id);
  return `<button data-component="${id}" style="--component:${a?.color||'#b7c8de'}" ${locked?'disabled':''}>${glyph(i)}<span>${a?.name||'原装'+slots[i]}<small>${locked?'未获得':a?`${slots[i]} · ${grade[a.tier]}`:'基础配备'}</small></span><i>✓</i></button>`;
};
// For duplicate mounts favour a different free mount first, then the best quality.
function recommendations(p,list,selected=[]){
  const out=selected.slice(),used=new Set(p.gear.flatMap((v,i)=>v?[i]:[]));
  for(const id of out)used.add(slot(id));
  const rest=list.filter(id=>!out.includes(id));
  while(rest.length){
    const value=n=>part(n).tier+(used.has(slot(n))?0:4);
    rest.sort((a,b)=>value(b)-value(a));
    const next=rest.shift();out.push(next);used.add(slot(next));
  }
  return out;
}
function overlay({seconds,headline,title,body,quick,finish,onSound,muted,onTimeout,onBack}){
  const app=$('app'),root=document.createElement('section');
  root.id='refit';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','refitTitle');
  root.className=quick?'fieldKit':'hangarKit';
  const focus=document.activeElement;
  const beneath=['home','flight','tools','battle','teacherStrip','modal','replayStrip','skipCut'].map(id=>[$(id),$(id).inert]);
  for(const [e] of beneath)e.inert=true;
  app.classList.add(quick?'fieldPause':'inRefit');app.append(root);
  root.innerHTML=`<header><div><small>${headline}</small><h2 id="refitTitle" tabindex="-1"></h2></div>
    <nav>${seconds?`<strong id="refitTimer" role="timer">${seconds} s</strong><button id="refitPause">暂停</button>`:''}<button id="refitMute"></button>${onBack?'<button id="refitClose">返回</button>':''}</nav></header>
    ${body}<div id="refitAlert" role="alert" hidden></div>`;
  $('refitTitle').textContent=title;
  const mute=()=>{$('refitMute').textContent=muted()?'开启声音':'静音';};
  $('refitMute').onclick=()=>{onSound();mute();};mute();
  let closed=false,held=false,remaining=seconds,clock=seconds;
  const setHold=v=>{
    if(!seconds || closed || held===v)return;
    held=v;root.classList.toggle('held',held);
    $('refitPause').textContent=held?'继续':'暂停';$('refitPause').setAttribute('aria-pressed',String(held));
  };
  if(seconds)$('refitPause').onclick=()=>setHold(!held);
  const done=handler=>{
    if(closed)return;
    closed=true;root.remove();app.classList.remove('inRefit','fieldPause');
    for(const [e,inert] of beneath)e.inert=inert;
    if(focus?.isConnected)focus.focus?.({preventScroll:true});
    finish();handler?.();
  };
  if(onBack)$('refitClose').onclick=()=>done(onBack);
  $('refitTitle').focus({preventScroll:true});
  return {root,quick,done,pause:()=>setHold(true),get paused(){return held;},
    keyboard(e){
      if(e.key==='Escape'||e.code==='Escape'){
        if(onBack)done(onBack);else setHold(!held);e.preventDefault();
      }else if(e.code==='KeyP'&&!e.repeat)setHold(!held);
    },
    error(message){if(!closed){setHold(true);$('refitAlert').hidden=false;$('refitAlert').textContent=message;}},
    advance(dt){
      if(closed || held || !seconds || dt<0)return;
      if(dt>3){setHold(true);return;}
      remaining=Math.max(0,remaining-dt);
      const sec=Math.ceil(remaining-1e-7);
      if(sec!==clock){clock=sec;$('refitTimer').textContent=sec+' s';root.classList.toggle('lastFive',sec<=5);}
      if(sec<=0)onTimeout();
    },
  };
}
export function openHangar({shelf,ref,inspect=false,award,back,after,another,league,onSound,muted,finish,click,flat}){
  const saved=bound(shelf,ref),trial=!saved;
  if(ref&&!saved)throw Error('学生名册已变更，请重新选择。');
  const p=saved?copyPilot(saved):recruit('系统试飞','DEMO');
  if(trial)addParts(p,catalog.map(c=>c.id));
  const order=award?p.pending:null;
  if(award&&(!order||order.id!==award.id))throw Error('这个改装箱已经入库。');
  let preview=copyPilot(p),current=0;
  const options=order?recommendations(p,order.pool):[],limit=order?.limit;
  let selection=order?options.slice(0,limit):[];
  const title=order?award.title:trial?'系统试飞':inspect?'领奖台战机':'我的机库';
  const heading=order?'VICTORY　/　30 秒改装':trial?'TEST FLIGHT　/　全配件体验':'FLEET　/　飞行员档案';
  const tabs=slots.map((slot,i)=>`<button data-mount="${i}">${glyph(i)}${slot}</button>`).join('');
  const crafts=airframes.map((a,i)=>`<button data-airframe="${i}" ${inspect||!ready(p,i)?'disabled':''}>${a[0]}<small>${ready(p,i)?a[1]:'收藏 '+[0,1,3][i]+' 件'}</small></button>`).join('');
  const instructions=order?`从本局改装箱中带走 ${limit} 件。倒计时结束自动补选并装机。同槽只装最后选的一件。`:
    trial?'可试装全部机体和配件，离开即还原。选定学生后才能保存战机。':inspect?'展示这名飞行员已保存的战机。':'装满 5 个槽位可升至 6 阶。收藏 1 件解锁流萤，3 件解锁白隼。';
  const body=`<section class="refitBench"><div id="refitPilot"></div>
    <div class="refitSpec"><strong id="refitShip"></strong><span id="refitLevel"></span></div>
    <div class="refitGauges">${slots.map((name,i)=>`<span data-current="${i}">${name}</span>`).join('')}</div>
    ${order?'<b id="refitQuota"></b>':`<div class="refitCraft">${crafts}</div><div class="refitTabs">${tabs}</div>`}
    <div id="refitList"></div><p id="refitInfo">${instructions}</p>
    </section>
    <div class="refitView"><span id="refitHint"></span><button id="refitSmaller" aria-label="缩小">−</button><button id="refitReset">复位</button><button id="refitLarger" aria-label="放大">＋</button></div>
    <footer>${order?'<button id="bankCrate">跳过 DIY · 直接入库</button><button class="gold" id="wearCrate">装上并带走</button>':
      inspect?'<button id="refitReturn">返回榜单</button>':`<button id="refitLeague">双榜</button><button id="refitPick" ${trial?'class="gold"':''}>${trial?'选择学生':'换飞行员'}</button>${trial?'':'<button class="gold" id="saveAircraft">保存出战战机</button>'}`}</footer>`;
  const view=overlay({seconds:order?30:0,title,headline:heading,body,finish,onSound,muted,onTimeout:()=>collect(true),onBack:order?null:back});
  const root=view.root;
  root.dataset.load=order?'crate':trial?'trial':inspect?'inspect':'personal';
  $('refitPilot').textContent=order?'本局奖励　/　已关联机库':trial?'试飞专用　/　不写入存档':`${p.name}　/　已收藏 ${p.owned.length} 件`;
  const canvas=$('world');
  canvas.dataset.refit='true';canvas.dataset.orbit='0';canvas.dataset.elevation='0';canvas.dataset.zoom='1';
  view.display=light=>{
    $('refitHint').textContent=light?'轻量 2D　·　拖动旋转':'3D 机库　·　拖动环视';
    $('world').previewGear=preview.gear;
  };
  const paint=()=>{
    if(order){
      preview=copyPilot(p);addParts(preview,selection,true);
      $('refitQuota').textContent=`本局限定   ${selection.length} / ${limit} 件`;
      $('wearCrate').disabled=selection.length!==limit;
    }
    view.craft=preview.craft;
    const g=preview.gear,lvl=rank(g);
    $('world').dataset.preview=String(lvl);$('world').previewGear=g;
    $('refitShip').textContent=airframes[preview.craft][0]+'　Lv.'+lvl;
    $('refitLevel').textContent=`战力 ${power(preview)}`;
    for(const e of root.querySelectorAll('[data-current]')){
      const c=part(g[+e.dataset.current]);e.style.setProperty('--component',c?.color||'#56718d');
      e.textContent=c?.name||slots[e.dataset.current];
    }
    for(const el of root.querySelectorAll('[data-airframe]'))el.setAttribute('aria-pressed',String(preview.craft===+el.dataset.airframe));
    for(const el of root.querySelectorAll('[data-mount]'))el.setAttribute('aria-pressed',String(current===+el.dataset.mount));
    for(const el of root.querySelectorAll('[data-component]')){
      const id=+el.dataset.component;
      el.setAttribute('aria-pressed',String(order?selection.includes(id):g[current]===id));
    }
  };
  const list=$('refitList');
  function build(){
    list.innerHTML=order?options.map(id=>tile(id,slot(id))).join(''):
      [0,...catalog.filter(i=>i.slot===current).map(i=>i.id)].map(id=>tile(id,current,!!id&&!p.owned.includes(id))).join('');
    list.scrollTop=0;
    for(const el of list.children){
      if(inspect){el.disabled=true;continue;}
      el.onclick=()=>{
        const id=+el.dataset.component;
        if(order){
          if(selection.includes(id))selection=selection.filter(v=>v!==id);
          else{
            const same=selection.findIndex(v=>slot(v)===slot(id));
            if(selection.length===limit)selection.splice(same<0?0:same,1);
            selection.push(id);
          }
        }else{
          const gear=[...preview.gear];gear[current]=id;
          assemblePilot(preview,preview.craft,gear);
        }
        click();paint();
      };
    }
    paint();
  }
  function collect(equip){
    const ids=recommendations(p,options,selection).slice(0,limit);
    try{finishCrate(shelf,ref,order.id,ids,equip);}
    catch(e){
      view.error(`${e.message} 奖励仍待领取。`);
      if(!$('leaveCrate')){
        const btn=document.createElement('button');btn.id='leaveCrate';btn.textContent='稍后领取';btn.onclick=()=>view.done(after);$('refitAlert').append(btn);
      }
      return;
    }
    view.done(after);
  }
  for(const el of root.querySelectorAll('[data-airframe]'))el.onclick=()=>{preview.craft=+el.dataset.airframe;click();paint();};
  for(const el of root.querySelectorAll('[data-mount]'))el.onclick=()=>{current=+el.dataset.mount;build();};
  function zoom(amount){const d=$('world').dataset;d.zoom=String(Math.min(1.54,Math.max(.54,(+d.zoom||1)+amount)));}
  $('refitLarger').onclick=()=>zoom(.1);$('refitSmaller').onclick=()=>zoom(-.1);
  $('refitReset').onclick=()=>{const d=$('world').dataset;d.orbit=d.elevation='0';d.zoom='1';};
  if(order){$('bankCrate').onclick=()=>collect(false);$('wearCrate').onclick=()=>collect(true);}
  else if(inspect)$('refitReturn').onclick=()=>view.done(back);
  else{
    $('refitPick').onclick=()=>view.done(another);$('refitLeague').onclick=()=>view.done(league);
    if(!trial)$('saveAircraft').onclick=()=>{
      try{shelf.update([ref],([pilot])=>assemblePilot(pilot,preview.craft,preview.gear));}
      catch(e){view.error(e.message);return;}
      click();view.done(after);
    };
  }
  build();view.display(flat);return view;
}
export function openFieldKit({choices,pair,claim,finish,onSound,muted,bind}){
  const picked=choices.map(()=>0);
  const sections=choices.map(({actor,pool},i)=>`<section class="fieldChoice" data-hand="${i}" style="grid-column:${pair?actor.side+1:1}">
    <h3>${pair?(actor.side?'蓝方':'红方')+' · ':''}挑选一件，立即安装</h3>${pool.map(id=>tile(id,slot(id))).join('')}</section>`).join('');
  const body=`<div class="fieldChoices ${pair?'two':''}">${sections}</div><footer><button id="skipField">使用推荐配件</button></footer>`;
  const view=overlay({quick:true,seconds:8,headline:'FIELD KIT　/　答对奖励',title:'空中补给',body,finish,onSound,muted,onTimeout:complete});
  function complete(){view.done(()=>claim(picked.map((id,i)=>id||choices[i].pool[0])));}
  $('skipField').onclick=complete;
  for(const el of view.root.querySelectorAll('[data-component]')){
    const section=el.closest('[data-hand]'),i=+section.dataset.hand;
    bind(el,()=>{
      if(picked[i])return;
      picked[i]=+el.dataset.component;el.setAttribute('aria-pressed','true');
      for(const other of section.querySelectorAll('button'))other.disabled=true;
      section.querySelector('h3').textContent='已选 '+part(picked[i]).name;
      if(picked.every(Boolean))complete();
    });
  }
  return view;
}
