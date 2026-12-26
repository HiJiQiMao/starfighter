import schema from './desktop/hangar-schema.cjs';
export const {slot,validKit,ready,validHangar,validPilot,identity}=schema;
export const slots=['机翼','尾焰','主炮','涂装','僚机'];
const tiers=[
  ['掠海翼','蓝焰喷口','双联炮','海盐蓝','侦察蜂'],
  ['折光翼','紫电喷口','脉冲炮','暮光紫','护航隼'],
  ['日冕翼','赤金喷口','轨道炮','熔金红','焰星阵'],
];
const dyes=['#40d9f3','#b495ff','#ffb44e'];
export const catalog=tiers.flatMap((items,tier)=>items.map((name,slot)=>({
  id:tier*slots.length+slot+1,name,slot,tier:tier+1,color:dyes[tier],
})));
export const part=id=>catalog[id-1];
export const idFor=(slot,tier)=>tier*5+slot+1;
export const rank=gear=>1+gear.reduce((n,v)=>n+Number(v!==0),0);
export const power=p=>1000+200*(rank(p.gear)-1)+80*p.owned.length+p.gear.reduce((sum,id)=>sum+30*(part(id)?.tier||0),0);
export const ace=p=>p.correct*10+p.wins*30;
export function leaderboard(item,by='ace'){
  const score=by==='power'?power:ace;
  const rows=(item?.hangar?.pilots||[]).map(p=>({pilot:p,ace:ace(p),power:power(p),value:score(p)}));
  rows.sort((a,b)=>b.value-a.value||b.pilot.correct-a.pilot.correct||a.pilot.no.localeCompare(b.pilot.no,'zh-CN',{numeric:true}));
  for(let i=0;i<rows.length;i++)rows[i].place=i&&rows[i].value===rows[i-1].value?rows[i-1].place:i+1;
  return rows;
}
export function newId(){
  const bytes=new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export function recruit(name,no){return {name,no,owned:[],gear:[0,0,0,0,0],craft:0,total:0,correct:0,wins:0,played:0,pending:null};}
export function copyPilot(p){
  return {...p,owned:[...p.owned],gear:[...p.gear],pending:p.pending?{...p.pending,pool:[...p.pending.pool]}:null};
}
export function bindHangar(current,groups,numbers){
  const members=new Set(groups.flat());
  const existing=new Map(current?.pilots.map(p=>[p.no,p]));
  const pilots=[],seen=new Set();
  if(!Array.isArray(numbers))throw Error('学号表有误，请重新导入。');
  for(const row of numbers){
    if(!Array.isArray(row)||row.length!==2||typeof row[1]!=='string')throw Error('请为每名学生填写有效学号，或留空。');
    const [name,number]=row;
    const no=number.trim().normalize('NFKC');
    if(!no)continue;
    if(!members.delete(name))throw Error('学号对应的姓名不在分组中，或已重复绑定。');
    if(!identity(no))throw Error('学号可用 1 至 24 个汉字、字母、数字或 . _ -');
    if(seen.has(no))throw Error(`学号 ${no} 重复。每名学生需要不同的学号。`);
    seen.add(no);
    const before=existing.get(no);
    pilots.push(before?{...copyPilot(before),name}:recruit(name,no));
  }
  if(!pilots.length)return null;
  const hangar={version:1,uid:current?.uid||newId(),pilots};
  if(!validHangar(hangar,groups))throw Error('学生绑定数据不完整，请检查学号。');
  return hangar;
}
export const bindings=item=>(item?.hangar?.pilots||[]).map(p=>[p.name,p.no]);
export const loadout=p=>({craft:p.craft,gear:[...p.gear],rank:rank(p.gear)});
export function assemblePilot(p,craft,gear){
  if(!ready(p,craft)||!validKit(p,gear))throw Error('只能保存这名学生已解锁的机体和配件。');
  p.craft=craft;p.gear=[...gear];
}
export function addParts(p,ids,equip=false){
  if(!schema.validParts(ids))throw Error('配件编号有误。');
  for(const id of ids){
    if(!p.owned.includes(id))p.owned.push(id);
    if(equip)p.gear[slot(id)]=id;
  }
}
export function deposit(p,id,ids,wear){
  const order=p.pending;
  if(!order||order.id!==id||!schema.validParts(ids)||ids.length!==order.limit||ids.some(n=>!order.pool.includes(n)))throw Error('改装箱已入库，或所选配件不属于本局。');
  addParts(p,ids,wear);p.pending=null;
}
export function bankPending(p){const k=p.pending;if(k)deposit(p,k.id,k.pool.slice(0,k.limit),false);}
export const bound=(shelf,ref)=>shelf.items.find(c=>ref?.uid && c.hangar?.uid===ref.uid)?.hangar.pilots.find(p=>p.no===ref.no);
export const refFor=(item,p)=>item?.hangar&&p?{uid:item.hangar.uid,no:p.no}:null;
export function seatMap(item,groups){
  if(!item?.hangar || !groups)return null;
  const people=new Map(item.hangar.pilots.map(p=>[p.name,refFor(item,p)]));
  return groups.map(team=>team.map(name=>people.get(name)||null));
}
export const policyDefaults=Object.freeze({mode:'finish',count:2,floor:false});
export function policyFor(value,strict=false){
  if(value===undefined)return {...policyDefaults};
  if(['finish','instant','choose'].includes(value?.mode) && Number.isInteger(value.count) && value.count>=1 && value.count<=3 && typeof value.floor==='boolean'){
    return {mode:value.mode,count:value.count,floor:value.floor};
  }
  if(strict)throw Error('改装奖励设置无效，请检查领取方式、件数和保底。');
  return {...policyDefaults};
}
// Offer an unfilled mount first. Variants already owned or drawn this match cannot roll twice.
export function drawParts(p,exclude,amount,random=Math.random){
  const available=catalog.filter(c=>!exclude.includes(c.id)&&!p.owned.includes(c.id));
  const used=p.gear.map(Boolean),result=[];
  for(const n of exclude)used[slot(n)]=true;
  while(available.length&&result.length<amount){
    const empty=available.filter(c=>!used[c.slot]);
    const pool=empty.length?empty:available;
    const pick=pool[Math.floor(random()*pool.length)];
    used[pick.slot]=true;result.push(pick.id);
    available.splice(available.indexOf(pick),1);
  }
  return result;
}
