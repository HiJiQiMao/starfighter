import { flatFittings } from './fleet-rig.js';
import { part, rank, policyFor, ready, power, leaderboard, refFor, loadout, bindHangar } from './fleet.js';
import { airframes } from './interceptor.js';
import { downloadCsv } from './bank.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fillOptions=(select,items,active)=>{
  const f=document.createDocumentFragment();
  for(const [value,label] of items)f.append(new Option(label,value,false,String(value)===String(active)));
  select.replaceChildren(f);
};
// Small previews use the same fitting renderer as the light cockpit. Each sprite
// is decoded once per page, never copied as a long data URL into each score card.
const decals=new Map();
function sprite(id){
  if(!decals.has(id)){
    const img=new Image();img.src=vehicleAssets[id];
    const decoded=img.decode().then(()=>img).catch(()=>null);
    decals.set(id,decoded);
  }
  return decals.get(id);
}
export function aircraftBadge({craft,gear,rank:level}){
  const components=gear.filter(Boolean).map(id=>part(id).name).join('、');
  return `<span class="miniShip" role="img" aria-label="${airframes[craft][0]} ${level} 阶，${components||'基础型'}"><canvas width="512" height="282" data-decal="${craft},${level},${gear.join(',')}"></canvas></span>`;
}
export function paintBadges(root){
  for(const node of root.querySelectorAll('canvas[data-decal]')){
    const [craft,level,...gear]=node.dataset.decal.split(',').map(Number);
    delete node.dataset.decal;
    const id='flight'+craft+level;
    Promise.all([sprite(id),gear[4]?sprite('drone30'):null]).then(([ship,drone])=>{
      if(!node.isConnected || !ship)return;
      const c=node.getContext('2d');if(!c)return;
      const draw=(name,x,y,w)=>{
        const img=name===id?ship:drone;if(!img)return;
        const h=w*img.height/img.width;
        c.drawImage(img,x-w/2,y-h/2,w,h);
      };
      c.translate(256,gear[1]||gear[4]?117:133);
      flatFittings(c,draw,gear,level,480,0,false);
      draw(id,0,0,480);
      flatFittings(c,draw,gear,level,480,0,true);
    });
  }
}
export function rewardEditor(show,rewards,back,apply){
  const p=policyFor(rewards);
  show('CLASS  /  REWARDS','改装奖励',`<div class="rewardOptions">
    <label>领取方式<select id="rewardMode"><option value="finish">A　结算开箱 · 适合 PK</option><option value="instant">B　答对自动装上</option><option value="choose">B　答对现场选择</option></select></label>
    <p id="rewardExplain" aria-live="polite"></p>
    <label id="rewardLimit">最多带走<select id="rewardCount">${[1,2,3].map(n=>`<option value="${n}">${n} 件</option>`).join('')}</select></label>
    <label id="rewardProtect" class="switch"><input type="checkbox" id="rewardFloor"> 败方答对过至少 1 题，保底领 1 件</label>
    <small>只为已保存班级中绑定学号的学生发放。平局或并列第一，答对过的并列者各领 1 件。补答、展示、续课不发奖。课堂 PK 的火力和分数保持公平。</small>
    </div>`,[['取消',back],['应用设置',()=>apply(policyFor({mode:$('rewardMode').value,count:Number($('rewardCount').value),floor:$('rewardFloor').checked},true)),true]],back);
  $('panel').className='academy compactDesk fleetDesk';
  $('rewardMode').value=p.mode;$('rewardCount').value=p.count;$('rewardFloor').checked=p.floor;
  const explain=()=>{
    const v=$('rewardMode').value;
    $('rewardProtect').hidden=v!=='finish';
    $('rewardLimit').hidden=v!=='finish';
    $('rewardExplain').textContent=({finish:'答对先收进本局奖励池。结算后胜方有 30 秒选件装机，按答对题数领取，可跳过直接入库。',instant:'每次答对立即入库并安装一件新配件，全程不中断。',choose:'每次答对可从本轮奖励中选择一件。8 秒后自动安装推荐配件。两人都答对时可同时选择。'})[v];
  };
  $('rewardMode').onchange=explain;explain();
}
export function editNumbers({groups,numbers,apply,error}){
  const editor=$('classEditor'),form=$('classForm'),go=$('modalActions').lastElementChild;
  const ids=new Map(numbers);
  const students=groups.flat();
  const restore=()=>{editor.replaceChildren();editor.hidden=true;form.hidden=false;go.disabled=false;error('');};
  editor.hidden=false;form.hidden=true;go.disabled=true;
  editor.innerHTML=`<p>学号只在本班生效。已有学号对应的成长跟随学号，换组或改名时请保留原号。留空的同学只参加本次课堂。</p><div class="deskRow"><button class="plainKey" id="fillNumbers">为空缺自动编号</button><button class="plainKey" id="cancelNumbers">取消</button><button class="plainKey" id="acceptNumbers">应用学号</button></div><div class="numberList"></div>`;
  const list=editor.lastElementChild;
  const fields=students.map((s,i)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=s;input.value=ids.get(s)||'';input.maxLength=24;input.autocomplete='off';input.spellcheck=false;input.dataset.studentNo=i;input.placeholder='未绑定';
    label.append(input);list.append(label);return input;
  });
  $('cancelNumbers').onclick=restore;
  $('fillNumbers').onclick=()=>{
    const used=new Set(fields.map(e=>e.value.trim()));let n=1;
    for(const el of fields)if(!el.value.trim()){
      let id;do{id='S'+String(n++).padStart(3,'0');}while(used.has(id));el.value=id;used.add(id);
    }
  };
  $('acceptNumbers').onclick=()=>{
    try{
      const values=fields.map((el,i)=>[students[i],el.value.trim().normalize('NFKC')]).filter(pair=>pair[1]);
      bindHangar(null,groups,values);restore();apply(values);
    }catch(e){error(e.message);}
  };
  $('body').scrollTop=0;
}
export function chooseStudent({show,shelf,ref,back,onPick,manage,free='使用系统战机',title='选择飞行员',exclude=null,classUid}){
  const items=shelf.privateItems;
  show('ACADEMY  /  PILOTS',title,`<div class="pilotPicker">
    ${items.length?`<label>班级<select id="studentClass"></select></label><label>按姓名或学号查找<input id="studentFind" type="search" autocomplete="off" maxlength="32" placeholder="输入姓名或学号"></label><label>学生<select id="studentPilot" size="5"></select></label><div id="pickedCraft"></div>`:
      '<p>还没有绑定学号的飞行员。在班级管理里导入姓名和学号，或先分组再用「绑定学号」自动编号。点「保存班级」就能开始积累改装件。</p>'}
    <div class="deskRow"><button id="studentFree" class="plainKey">${free}</button><button id="studentManage" class="plainKey">班级管理　›</button></div>
    <small>在投屏前由老师选好学生。学号用于关联本机进度，不能用作登录凭证。</small>
  </div>`,[['返回',back],['确认选择',()=>choose(),true]],back);
  $('panel').className='academy compactDesk fleetDesk';
  const confirm=$('modalActions').lastElementChild;confirm.disabled=true;
  $('studentFree').onclick=()=>onPick(null);$('studentManage').hidden=!manage;$('studentManage').onclick=manage;
  let selected=null;
  function choose(){if(selected)onPick(selected);}
  if(!items.length)return;
  const group=$('studentClass'),pilot=$('studentPilot'),query=$('studentFind');
  fillOptions(group,items.map((c,i)=>[i,c.title]),Math.max(0,items.findIndex(c=>c.hangar.uid===(classUid || ref?.uid))));
  function showPilot(){
    const item=items[+group.value],p=item.hangar.pilots.find(s=>s.no===pilot.value);
    selected=refFor(item,p);confirm.disabled=!selected;
    $('pickedCraft').innerHTML=p?`${aircraftBadge(loadout(p))}<div><b>${esc(p.name)} · ${airframes[p.craft][0]}　Lv.${rank(p.gear)}</b><small>${p.owned.length} 件配件　·　战力 ${power(p)}</small></div>`:'没有匹配的飞行员';
    paintBadges($('pickedCraft'));
  }
  function filter(){
    const item=items[+group.value],q=query.value.trim().toLowerCase();
    const data=item.hangar.pilots.filter(p=>!(exclude?.uid===item.hangar.uid&&exclude.no===p.no)&&(p.name+' '+p.no).toLowerCase().includes(q));
    fillOptions(pilot,data.map(p=>[p.no,`${p.no}　${p.name}`]),ref?.uid===item.hangar.uid?ref.no:'');
    if(pilot.selectedIndex<0&&data.length)pilot.selectedIndex=0;
    showPilot();
  }
  group.onchange=()=>{query.value='';filter();};query.oninput=filter;pilot.onchange=showPilot;pilot.ondblclick=choose;filter();
}
export function rankings({show,shelf,back,manage,uid,view='ace',inspect}){
  const items=shelf.privateItems;
  const item=items.find(c=>c.hangar.uid===uid)||items[0];
  const rows=leaderboard(item,view),byPower=view==='power';
  const open=(key=view,id=item?.hangar.uid)=>rankings({show,shelf,back,manage,uid:id,view:key,inspect});
  const name=byPower?'战机战力榜':'王牌飞行员榜';
  const podium=rows.slice(0,3).map(({pilot:p,place,value},i)=>`<button type="button" data-podium="${i}"><span>${place}</span>${aircraftBadge(loadout(p))}<b>${esc(p.name)}</b><small>${airframes[p.craft][0]}　Lv.${rank(p.gear)}　·　${value} ${byPower?'战力':'分'}</small></button>`).join('');
  show('ACADEMY  /  LEAGUE','班级荣誉榜',`<section class="pilotTable">
    ${item?`<header><select id="leagueClass" aria-label="选择班级"></select><div><button data-league="ace" aria-pressed="${!byPower}">王牌飞行员榜</button><button data-league="power" aria-pressed="${byPower}">最强战机战力榜</button></div></header>
    <div class="podium">${podium}</div><p>${byPower?'战力 = 1000 + 每个已装槽位 200 + 每件藏品 80 + 已装配件品质合计 × 30':'飞行积分 = 答对题数 × 10 + 胜场 × 30。相同分数并列。'}　点前三名可查看战机。</p>
    <div class="classTable" tabindex="0"><table><thead><tr>${['排名','飞行员','答对 / 总题','胜场','配件','阶级','飞行积分','战力'].map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(({pilot:p,place,ace,power})=>`<tr>${[place,p.name,`${p.correct} / ${p.total}`,p.wins,p.owned.length,rank(p.gear),ace,power].map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>请先保存班级并绑定学号。只有已绑定的学生参与排名。</p>'}</section>`,
    [['返回',back],['班级管理',manage],...(item?[['导出榜单 · 含姓名',()=>downloadCsv(`星穹战机-${name}.csv`,[
      ['排名','姓名','战机','阶级','答对','总题','胜场','藏品数','飞行积分','战力'],...rows.map(({pilot:p,place,ace,power})=>[place,p.name,airframes[p.craft][0],rank(p.gear),p.correct,p.total,p.wins,p.owned.length,ace,power]),
    ]),true]]:[])],back);
  $('panel').className='academy leaguePanel';
  paintBadges($('body'));
  if(!item)return;
  const group=$('leagueClass');fillOptions(group,items.map((c,i)=>[i,c.title]),items.indexOf(item));group.onchange=()=>open(view,items[+group.value].hangar.uid);
  for(const el of document.querySelectorAll('[data-league]'))el.onclick=()=>open(el.dataset.league);
  for(const el of document.querySelectorAll('[data-podium]'))el.onclick=()=>inspect(refFor(item,rows[+el.dataset.podium].pilot),()=>open());
}
