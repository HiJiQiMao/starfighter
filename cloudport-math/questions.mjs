// Four comparable attempts per skill. No names or student records are bundled.
const load = [
  ['饮用水',6,8, [14,42,56]], ['果汁',7,9,[16,56,72]], ['牛奶',6,7,[13,48,35]], ['豆浆',8,7,[15,49,64]],
].map(([name,boxes,per,wrong]) => {
  const total=boxes*per;
  return [`有 ${boxes} 箱${name}，每箱 ${per} 瓶。一共多少瓶？`,...[total,...wrong].map(n=>n+' 瓶'),`每箱有 ${per} 瓶，${boxes} 箱就有 ${boxes} 个 ${per}。${boxes} × ${per} ＝ ${total}（瓶）。`];
});
const share = [
  ['面包','个',54,6,[8,7,6]], ['苹果','个',56,8,[6,8,9]], ['饼干','包',48,8,[5,7,8]], ['橙子','个',72,9,[6,7,9]],
].map(([name,unit,total,teams,wrong])=>{
  const each = total/teams;
  return [`${total} ${unit}${name}平均分给 ${teams} 个站，每站分到多少${unit}？`,...[each,...wrong].map(n=>n+' '+unit),`把总数平均分成 ${teams} 份。${total} ÷ ${teams} ＝ ${each}（${unit}）。用 ${each} × ${teams} ＝ ${total} 验算。`];
});
const route = [
  ['灯塔',145,68,[87,67,83]], ['海岛',153,67,[96,76,94]], ['山谷',162,89,[83,93,87]], ['农场',134,58,[86,66,84]],
].map(([place,total,flown,wrong])=>{
  const rest=total-flown;
  return [`到${place}的航程是 ${total} 千米，已飞 ${flown} 千米。还要飞多远？`,...[rest,...wrong].map(n=>n+' 千米'),`用全程减去已飞的距离。${total} − ${flown} ＝ ${rest}（千米）。验算时，${flown} ＋ ${rest} 应该等于 ${total}。`];
});
const time = [
  [8,45,28,[[8,53],[9,23],[9,17]]], [9,37,35,[[9,52],[10,22],[10,2]]],
  [10,48,26,[[10,54],[11,4],[11,24]]], [11,39,32,[[11,51],[12,21],[12,1]]],
].map(([h,m,flight,wrong])=>{
  const next=h+1,rem=flight-(60-m);const fmt=(hour,minute)=>hour+' 时 '+String(minute).padStart(2,'0')+' 分';
  return [`${fmt(h,m)} 起飞，返航用时 ${flight} 分钟。几点到达？`,fmt(next,rem),...wrong.map(t=>fmt(...t)),`先飞 ${60-m} 分钟到 ${next} 时整，再飞 ${flight} − ${60-m} ＝ ${rem} 分钟，所以到达时间是 ${fmt(next,rem)}。`];
});
export const stages=[
  {name:'云港装货',action:'算总数',focus:'一共有多少瓶饮料？',hint:'每箱的数量相同。先说清有几箱，每箱有多少。',rows:load},
  {name:'海岛分送',action:'平均分',focus:'每个站能分到多少？',hint:'分完以后，用每站的数量乘站数，看看能否还原总数。',rows:share},
  {name:'穿越山谷',action:'算余程',focus:'离目的地还有多远？',hint:'先画全程，标出已飞的部分，再找剩下的一段。',rows:route},
  {name:'准点返航',action:'推时刻',focus:'战机会在几点到达？',hint:'先飞到下一个整点，再把剩下的分钟加上去。',rows:time},
];
export const rows=stages.flatMap(s=>s.rows);
