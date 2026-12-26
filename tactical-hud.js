import { labels, answerText } from './questions.js';
import { createAnswerPad, setFigure } from './answer-pad.js';
const $=id=>document.getElementById(id);
export function createTacticalHud({bind,send,active}){
  const root=$('tactics'), ports=$('energyGates'), bank=$('shieldAnswer'), figure=$('tacticImage');
  const label=$('tacticLabel'),question=$('tacticPrompt'), clock=$('tacticClock'), help=$('tacticHelp');
  const flash=$('tacticFeedback'), span=$('tacticTime');
  let current=null, pad=null, previousSecond=-1, previousSide=-2, lastBanner=null;
  let oldScale=0,oldY=0,oldWidth=0;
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
  function open(g,h,card,kind,playback){
    clear();current=h;previousSecond=-1;previousSide=-2;
    oldY=oldScale=oldWidth=0;
    const row=card.q.row;
    $('flight').dataset.tactic=kind;
    root.hidden=false;
    const lane=kind==='lane';
    root.dataset.type=card.kind;
    root.dataset.picture=row[7]?'yes':'no';
    const mode=lane?'能量门':kind==='classic'?'强化补给':h.target?.kind==='boss'?'母舰破盾':'精英拦截';
    label.textContent=`${mode}　${g.turn}/${g.questionTotal || 6}　·　${labels[card.kind]}`;
    question.textContent=row[0];setFigure(figure,row[7]);
    help.textContent=lane?'左右移动穿门　·　点选或数字键可冲刺':kind==='classic'?'答对领取强化':'慢动作　·　答对发射星穹重炮';
    if(lane){
      ports.hidden=false;
      ports.style.setProperty('--count',card.list.length);
      ports.dataset.size=card.list.some(v=>v.length>7)?'long':'short';
      for(const [i,text] of card.list.entries()){
        const b=document.createElement('button');b.type='button';b.dataset.lane=i;
        const key=document.createElement('kbd');key.textContent=String(i+1);
        const content=document.createElement('span');content.textContent=text;
        b.append(key,content);b.setAttribute('aria-label',`第 ${i+1} 道门，${text}`);
        bind(b,()=>{if(active() && g.challenge===h)send('takeLane',i);});
        ports.append(b);buttons.push(b);
      }
    }else{
      bank.hidden=false;
      const action=kind==='shield'?'charge':'answer';
      pad=createAnswerPad(bank,card,{bind,readOnly:playback,submit:value=>{
        if(!active() || (kind==='shield'?g.challenge:g.gate)!==h)return;
        send(action,value);
        pad?.lock(true,value);
      }});
    }
    root.scrollTop=0;
  }
  function render(g,playback){
    const h=g.challenge||(g.state==='question' && g.gate?.detail ? g.gate : null);
    if(!h){
      if(current)clear();
      if(g.banner!==lastBanner){
        lastBanner=g.banner;flash.hidden=!lastBanner;flash.replaceChildren();
        if(lastBanner){
          const {ok,kind,timeout,row}=lastBanner;
          flash.classList.toggle('miss',!ok);
          const title=document.createElement('strong');
          title.textContent=ok?(kind==='shield'?'护盾击碎　·　重炮命中':'穿门成功　·　超频强化'):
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
    if(previousSide!==h.selected){
      previousSide=h.selected;
      for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',String(i===h.selected));
    }
    // Keep text legible even at the horizon. The feet of each arch follow the
    // actual perspective projection in both renderers. Only composite transforms animate.
    const w=innerWidth,vh=innerHeight, half=Math.min(w*.351,vh*.464);
    const width=Math.floor(Math.min(.968*w,Math.max(half*2.04,card.list.length*Math.min(189,w*.22))));
    const scale=1-Math.min(.18,Math.max(0,(width-card.list.length*111)/width))*h.z;
    const y=Math.round(vh*(.339+.304*(1-h.z)/(1+.85*h.z)));
    if(width!==oldWidth){ports.style.width=width+'px';oldWidth=width;}
    if(y!==oldY || scale!==oldScale){ports.style.transform=`translate3d(-50%,${y}px,0) scale(${scale.toFixed(4)})`;oldY=y;oldScale=scale;}
  }
  function key(e){
    if(!current || !active() || e.code==='Escape')return false;
    if(current.kind==='lane'){
      const m=/^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if(!m)return false;
      e.preventDefault();if(!e.repeat)send('takeLane',Number(m[1])-1);return true;
    }
    if(e.code==='KeyP' && current?.card?.kind!=='spell' && current?.detail?.kind!=='spell')return false;
    if(e.target?.matches?.('button') && ['Enter','Space','NumpadEnter'].includes(e.code))return false;
    pad?.key(e);
    return true;
  }
  return {render,key,clear};
}
