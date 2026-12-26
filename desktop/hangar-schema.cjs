'use strict';
// One validator for browser saves, private backups and Electron's portable store.
const slotCount=5, partCount=15;
const part=n=>Number.isInteger(n)&&n>=1&&n<=partCount;
const slot=n=>(n-1)%slotCount;
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const identity=s=>typeof s==='string'&&/^[A-Za-z0-9._\u3400-\u9fff-]{1,24}$/u.test(s);
const uid=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const keys=(item,n)=>!!item&&typeof item==='object'&&!Array.isArray(item)&&Object.keys(item).length===n;
const ready=(p,craft)=>Number.isInteger(craft)&&craft>=0&&craft<=2&&p.owned.length>=[0,1,3][craft];
const validParts=list=>Array.isArray(list)&&list.length<=partCount&&list.every(part)&&list.length===new Set(list).size;
const validKit=(p,gear)=>Array.isArray(gear)&&gear.length===slotCount&&gear.every((n,i)=>n===0||part(n)&&slot(n)===i&&p.owned.includes(n));
function validPending(p,q){
  return q===null||keys(q,3)&&uid(q.id)&&validParts(q.pool)&&q.pool.length>0&&q.pool.every(n=>!p.owned.includes(n))&&
    Number.isInteger(q.limit)&&q.limit>=1&&q.limit<=Math.min(3,q.pool.length);
}
function validPilot(p){
  return keys(p,10)&&identity(p.no)&&typeof p.name==='string'&&validParts(p.owned)&&ready(p,p.craft)&&validKit(p,p.gear)&&
    count(p.total)&&count(p.correct)&&count(p.wins)&&count(p.played)&&p.total>=p.correct&&p.wins<=p.played&&validPending(p,p.pending);
}
function validHangar(hangar,groups){
  if(!keys(hangar,3)||hangar.version!==1||!uid(hangar.uid)||!Array.isArray(hangar.pilots)||!hangar.pilots.length||hangar.pilots.length>240)return false;
  const seats=new Set(groups.flat()),numbers=new Set();
  for(const p of hangar.pilots){
    if(!validPilot(p)||!seats.delete(p.name)||numbers.has(p.no))return false;
    numbers.add(p.no);
  }
  return true;
}
module.exports={slotCount,partCount,identity,slot,part,validParts,validKit,ready,validPilot,validHangar};
