import { labels, answerText, promptText } from './questions.js';
import { laneCenter, gateX, gateColors } from './lanes.js';
import { createAnswerPad, setFigure } from './answer-pad.js';
const $=id=>document.getElementById(id);
export function createTacticalHud({bind,send,active}){
  const root=$('tactics'), ports=$('energyGates'), bank=$('shieldAnswer'), figure=$('tacticImage');
  const label=$('tacticLabel'),question=$('tacticPrompt'), clock=$('tacticClock'), help=$('tacticHelp');
  const flash=$('tacticFeedback'), span=$('tacticTime');
  let current=null, pad=null, previousSecond=-1, previousSide=-2, lastBanner=null;

  const buttons=[];
  function clear(){
    if(current){
      root.hidden=ports.hidden=bank.hidden=true;current=pad=null;
      ports.replaceChildren();bank.replaceChildren();buttons.length=0;
      $('flight').removeAttribute('data-tactic');
      question.textContent=help.textContent='';setFigure(figure,null);
    }
    if(lastBanner){lastBanner=null;flash.hidden=true;flash.replaceChildren();}
  }
  function laneHelp(g,h){
    if (g.readPause) return '点答案或门即可穿过，也可拖动后松手';
    return h.selected<0 ? '左右滑动选道，门靠近后自动穿过' : '滑动可改道，点答案可提前穿过';
  }
  function open(g,h,card,kind,playback){
    clear();current=h;previousSecond=-1;previousSide=-2;
    const row=card.q.row;
    $('flight').dataset.tactic=kind;
    root.hidden=false;
    const lane=kind==='lane';
    root.dataset.type=card.kind;
    root.dataset.picture=row[7]?'yes':'no';
    const mode=lane?'战机穿门':kind==='choice'?'直接点选':kind==='classic'?'强化补给':h.target?.kind==='boss'?'母舰破盾':'精英拦截';
    label.textContent=`${mode}　${g.turn}/${g.questionTotal || 6}　·　${labels[card.kind]}`;
    question.textContent=promptText(row[0]);setFigure(figure,row[7]);
    help.textContent=lane?laneHelp(g,h)
      :kind==='choice'?'点选答案，或按对应数字键':kind==='classic'?'答对领取强化':'答对发射星穹重炮';
    if(lane){
      ports.hidden=false;delete ports.dataset.locked;
      ports.style.setProperty('--count',card.list.length);
      ports.dataset.size=card.list.some(v=>v.length>7)?'long':'short';
      for(const [i,text] of card.list.entries()){
        const b=document.createElement('button');b.type='button';b.dataset.lane=i;
        const key=document.createElement('kbd');key.textContent=String(i+1);
        const content=document.createElement('span');content.textContent=text;
        b.append(key,content);b.setAttribute('aria-label',`第 ${i+1} 道门，${text}`);
        bind(b,()=>{if(active() && g.lane===h)send('takeLane',i);});
        ports.append(b);buttons.push(b);
      }
    }else{
      bank.hidden=false;
      const action=kind==='classic'?'answer':'charge';
      pad=createAnswerPad(bank,card,{bind,numbered:true,readOnly:playback,submit:value=>{
        if(!active() || (kind==='classic'?g.gate:g.challenge)!==h)return;
        send(action,value);
        pad?.lock(true,value);
      }});
    }
    root.scrollTop=0;
  }
  function render(g,playback){
    const h=g.challenge||g.lane||(g.state==='question' && g.gate?.detail ? g.gate : null);
    if(!h){
      if(current)clear();
      if(g.banner!==lastBanner){
        lastBanner=g.banner;flash.hidden=!lastBanner;flash.replaceChildren();
        if(lastBanner){
          const {ok,kind,timeout,row}=lastBanner;
          flash.classList.toggle('miss',!ok);
          const title=document.createElement('strong');
          title.textContent=ok?(kind==='shield'?'护盾击碎　·　重炮命中':kind==='choice'?'答对了　·　超频强化':'穿门成功　·　超频强化'):
            `${timeout?kind==='lane'?'错过能量门':'时间到':'再试一次'}　·　正解 ${answerText(row)}`;
          flash.append(title);
          if(!ok && row[5]){
            const info=document.createElement('span');info.textContent=row[5];flash.append(info);
          }
        }
      }
      return;
    }
    const kind=h.kind||'classic', card=h.card||h.detail;
    if(h!==current)open(g,h,card,kind,playback);
    const seconds=Math.ceil(h.left);
    if(previousSecond!==seconds){clock.textContent=seconds+' 秒';clock.classList.toggle('urgent',seconds<4);previousSecond=seconds;}
    const fraction=h.left/(h.limit||g.delay);
    span.style.transform=`scaleX(${fraction.toFixed(4)})`;
    if(kind!=='lane')return;
    if(h.locked<0 && (previousSide!==h.selected || root.dataset.paused!==String(g.readPause))){
      root.dataset.paused=String(g.readPause);
      help.textContent=laneHelp(g,h);
    }
    if(previousSide!==h.selected){
      previousSide=h.selected;
      for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',String(i===h.selected));
    }
    if(h.locked>=0 && ports.dataset.locked!=='true'){
      ports.dataset.locked='true';
      for(const b of buttons)b.disabled=true;
      help.textContent=`正在穿过第 ${h.locked+1} 道门`;
    }
  }
  function key(e){
    if(!current || !active() || e.code==='Escape')return false;
    if(current.kind==='lane'){
      if(e.code==='KeyP' || e.code==='Tab')return false;
      const count=current.card.list.length;
      const m=/^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      const dir=['ArrowLeft','KeyA'].includes(e.code)?-1:['ArrowRight','KeyD'].includes(e.code)?1:0;
      const confirm=['Enter','Space','NumpadEnter'].includes(e.code);
      if(!dir && !m && !confirm)return false;
      e.preventDefault();
      if(e.repeat || current.locked>=0)return true;
      if(m)send('takeLane',Number(m[1])-1);
      else if(confirm)send('takeLane',current.selected);
      else {
        const initial=dir<0?Math.floor((count-1)/2):Math.ceil((count-1)/2);
        const next=current.selected<0?initial:Math.min(count-1,Math.max(0,current.selected+dir));
        send('steer',laneCenter(next,count));
        help.textContent=root.dataset.paused==='true' ? '左右键切换航道，按回车或空格穿门' : '左右键改道，按回车可提前穿门';
      }
      return true;
    }
    if(e.code==='KeyP' && current?.card?.kind!=='spell' && current?.detail?.kind!=='spell')return false;
    if(e.target?.matches?.('button') && ['Enter','Space','NumpadEnter'].includes(e.code))return false;
    pad?.key(e);
    return true;
  }
  return {render,key,clear};
}

// Reuse the labels while the gates approach. Only measure the fixed question
// panel on a new question, layout change, or renderer switch.
export function createLaneSigns(root) {
  const seats=[{},{}];
  function render(world,state,seat,h) {
    const cache=seats[seat];
    if(!h || h.locked>=0) {
      if (cache.lane) { cache.node.remove(); cache.lane=null; }
      return;
    }
    if (cache.lane!==h || cache.width!==innerWidth || cache.height!==innerHeight || cache.world!==world) {
      const keys=document.querySelectorAll(state.pair?`.u${seat} .laneList kbd`:'#energyGates kbd');
      if (keys.length!==h.card.list.length) return;
      cache.node?.remove();
      const node=document.createElement('div');
      const tags=Array.from(keys,(key,i)=>{
        const tag=document.createElement('i');
        tag.style.setProperty('--gate',gateColors[i]);
        tag.textContent=key.textContent;
        node.append(tag);
        return tag;
      });
      const edge=$(state.pair?'challenge':'tactics').getBoundingClientRect().bottom;
      root.append(node);
      Object.assign(cache,{node,tags,edge,lane:h,world,width:innerWidth,height:innerHeight,selected:-2,z:null});
    }
    if (cache.z!==h.z) {
      const {node,tags,edge}=cache;
      const view=world.projectLane(h,state);
      const gap=view.half*h.half*2/tags.length;
      const size=Math.min(gap*.72,Math.max(16,Math.min(34,innerHeight*.035)));
      const y=Math.max(edge+size*.5+3,view.top+(view.bottom-view.top)*.49);
      node.hidden=y+size*.5>=view.bottom || size<12;
      node.style.transform=`translateY(${y.toFixed(2)}px)`;
      node.style.fontSize=size.toFixed(2)+'px';
      for (const [i,tag] of tags.entries()) {
        const x=view.center+gateX(h,i)*view.half;
        tag.style.transform=`translate(${x.toFixed(2)}px,-50%) translateX(-50%)`;
      }
      cache.z=h.z;
    }
    if (cache.selected!==h.selected) {
      cache.selected=h.selected;
      for(const [i,tag] of cache.tags.entries())tag.classList.toggle('aimed',i===h.selected);
    }
  }
  return (world,state)=>{
    render(world,state,0,state?.pair?state.lead.lane:state?.lane);
    render(world,state,1,state?.second?.lane);
  };
}
