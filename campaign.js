// Expedition contracts are optional. Their medals and titles never modify classroom statistics.
export const tours = ['普通','困难','挑战'];
export const branches = [
  ['护航航道','出发带 1 层护盾，优先确保生存。'],
  ['突袭航道','增加特种编队，击破母舰多得 20 星币。'],
];
export const missions = [
  ['编队猎手','击落至少 28 架敌机',g => g.kills >= 28],
  ['火力编织','完成一次武器融合',g => g.fused.size >= 1],
  ['天际穿行','成功躲开至少两轮炮击',g => g.dodges >= 2],
  ['破阵先锋','击落 5 架特种敌机',g => g.eliteKills >= 5],
  ['补给专家','接到两枚能量球',g => g.supplies >= 2],
  ['恒星守望','六题全对，击破时至少半血',g => g.missionStars === 3],
];
export const codes = {
  guard:['护盾机','#62eaff','先打破护盾才能伤到机身'],
  fork:['分裂机','#ffca64','远处击破会分成两架小型机'],
  seeker:['追踪机','#ff8877','接近前锁定航向，横移脱离'],
  medic:['修复机','#61ffc6','周期修复附近一架受损敌机'],
};
// Keep the legacy random pool at four roles so that old seeded contracts still replay.
export const codeKeys=Object.keys(codes);
export const starCodes={...codes,
  diver:['冲撞机','#ff8069','瞄准后加速突袭，锁定后横移'],
  warp:['跃迁机','#de95ff','短距跃迁到航道另一侧'],
  aegis:['接力盾机','#ffe583','被击破时向邻机传递一次装甲'],
};
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i));
const capped = (n,max) => Number.isInteger(n) && n>=0 ? Math.min(max,n) : 0;
export function migrateLog(input, stars) {
  // v1 tracked two extra ranks as booleans. v2 keeps best stars on each of the three routes.
  const old=input?.version===1, src=input?.version===2 || old ? input : {};
  return {
    version:2,
    stars:repeat(6,i=>[capped(stars?.[i],3),...repeat(2,j=>old ? Number(src.clears?.[i]?.[j]===true) : capped(src.stars?.[i]?.[j+1],3))]),
    tasks:repeat(6,i=>repeat(3,j=>src.tasks?.[i]?.[j]===true)),
    combos:repeat(6,i=>src.combos?.[i]===true),
    routes:repeat(2,i=>src.routes?.[i]===true),
    title:Number.isInteger(src.title) && src.title >= 0 && src.title <= 6 ? src.title : 0,
  };
}
export function ranks(log) {
  const total=log.stars.reduce((n,row)=>n+row[0],0);
  return [
    ['见习飞行员', '开始第一次飞行',true],
    ['晴湾领航员','收集 3 枚远征勋星',total>=3],
    ['星海守卫','解放六座前哨',log.stars.every(r=>r[0])],
    ['日冕王牌','收集全部 18 枚勋星',total===18],
    ['融合大师','集齐 6 种融合图鉴',log.combos.every(Boolean)],
    ['双线先锋','分别完成护航与突袭',log.routes.every(Boolean)],
    ['天穹传奇','在挑战难度完成六项特殊任务',log.tasks.every(t=>t[2])],
  ];
}
export function contractText(mission,tier) {
  if (!tier) return '击破母舰，获得通关勋星';
  const detail=missions[mission][1];
  return tier===1 ? detail : detail+'，且至少答对 5 题';
}
export function settle(log,g,stars) {
  const before=ranks(log), next=migrateLog(log,stars);
  let bonus=0, gained=0, fulfilled=false, first=false;
  for (const i of g.fused) if (i>=0 && i<6 && !next.combos[i]) {next.combos[i]=true;gained++;}
  if (g.mission>=0 && g.defeated>0) {
    const i=g.mission, tier=g.tour;
    next.stars[i][0]=Math.max(next.stars[i][0],g.missionStars);
    next.stars[i][tier]=Math.max(next.stars[i][tier],g.missionStars);
    fulfilled=!tier || missions[i][2](g) && (tier!==2 || g.correct>=5);
    first=fulfilled && !next.tasks[i][tier];
    if (fulfilled) next.tasks[i][tier]=true;
    if (tier) {
      next.routes[g.branch]=true;
      if (first) bonus=tier===2 ? 60 : 30;
    }
  }
  const unlocked=ranks(next).filter((x,i)=>x[2] && !before[i][2]).map(v=>v[0]);
  return { next, bonus, gained, fulfilled, first, unlocked };
}
export function nextObjective(log) {
  const closed=log.stars.findIndex(row=>!row[0]);
  if(closed>=0)return `下一步 · 解放第 ${closed+1} 座前哨`;
  const lacking=log.stars.findIndex(row=>row[0]<3);
  if(lacking>=0)return `下一步 · 第 ${lacking+1} 关争取三星`;
  for(const tier of [1,2]) {
    const index=log.tasks.findIndex(row=>!row[tier]);
    if(index>=0)return `下一步 · ${tours[tier]} ${index+1} 关「${missions[index][0]}」`;
  }
  return log.combos.every(Boolean)?'六座前哨全任务达成 · 挑战更高分':'下一步 · 到进化图鉴查看未完成的融合';
}
// Distinct silhouettes stay legible even without color. Share the artwork across both rendering paths.
export function emblem(role) {
  const el=document.createElement('canvas');el.width=el.height=96;
  const c=el.getContext('2d');c.translate(48,48);
  c.lineCap='round';c.lineJoin='round';c.strokeStyle=starCodes[role][1];c.fillStyle='#06182ff2';c.lineWidth=5;
  c.beginPath();for(let i=0;i<6;i++){const a=i*Math.PI/3;c.lineTo(41*Math.cos(a),41*Math.sin(a));}c.closePath();c.fill();c.stroke();
  c.beginPath();c.lineWidth=7;
  if(role==='guard'){c.moveTo(-16,-14);c.lineTo(0,-19);c.lineTo(16,-14);c.quadraticCurveTo(16,10,0,19);c.quadraticCurveTo(-16,10,-16,-14);}
  if(role==='fork'){c.moveTo(0,-16);c.lineTo(0,-2);c.lineTo(-15,15);c.moveTo(0,-2);c.lineTo(15,15);}
  if(role==='seeker'){c.arc(0,0,14,0,Math.PI*2);for(const d of [-1,1]){c.moveTo(0,d*12);c.lineTo(0,d*22);c.moveTo(d*12,0);c.lineTo(d*22,0);}}
  if(role==='medic'){c.moveTo(0,-17);c.lineTo(0,17);c.moveTo(-17,0);c.lineTo(17,0);}
  if(role==='diver'){for(const z of [-8,6]){c.moveTo(-14,z-5);c.lineTo(0,z+6);c.lineTo(14,z-5);}}
  if(role==='warp'){c.moveTo(0,-20);c.lineTo(14,0);c.lineTo(0,20);c.lineTo(-14,0);c.closePath();}
  if(role==='aegis'){for(const d of [-1,1]){c.moveTo(5*d,-16);c.lineTo(17*d,0);c.lineTo(5*d,16);}}
  c.stroke();return el;
}
