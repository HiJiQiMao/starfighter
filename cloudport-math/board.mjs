// Four short, untimed problems for transfer after the scored lesson. None of
// the choice labels or board marks originate in uploaded class data.
export const examples=[
  {question:'装上 8 箱饮用水，每箱 9 瓶。一共运走多少瓶？',choices:['17 瓶','72 瓶','63 瓶','81 瓶'],answer:1,
    clue:'把每箱看作一组。图上有几组？每组有几瓶？',
    alt:'八个箱子排成两行，每行四箱。每箱有九瓶水。',
    result:'8 × 9 ＝ 72（瓶）',explain:'每箱装 9 瓶，装了 8 箱，就是把 8 个 9 加在一起。'},
  {question:'把 45 袋种子平均分给 5 个小岛，每个岛分到几袋？',choices:['8 袋','5 袋','40 袋','9 袋'],answer:3,
    clue:'先画出五个同样大的格子。每格放几袋，合起来才是 45 袋？',
    alt:'五个大小相同的格子合起来一共四十五袋。每格袋数相等。',
    result:'45 ÷ 5 ＝ 9（袋）',explain:'用乘法验算，5 个岛各收到 9 袋，5 × 9 ＝ 45（袋）。'},
  {question:'返程有 154 千米，已飞 78 千米。还要飞多远？',choices:['76 千米','86 千米','78 千米','232 千米'],answer:0,
    clue:'蓝色表示已飞的路程。全程减去哪一段，就得到黄色的路程？',
    alt:'线段全长一百五十四千米，左段已飞七十八千米，右段未知。',
    result:'154 − 78 ＝ 76（千米）',explain:'先减 80 得 74，多减了 2，再加回 2。也可以用 78 ＋ 76 ＝ 154 验算。'},
  {question:'13 时 46 分起飞，飞了 32 分钟。几点到达云港？',choices:['14 时 08 分','14 时 28 分','14 时 18 分','13 时 58 分'],answer:2,
    clue:'从 13 时 46 分到 14 时整要几分钟？32 分钟里还剩几分钟？',
    alt:'时间线从十三时四十六分开始，中途经过十四时整，总共三十二分钟。',
    result:'到达时间是 14 时 18 分',explain:'先飞 14 分钟到 14 时整，32 − 14 ＝ 18（分）。再飞 18 分钟就到了。'}
];
const aqua='#87e7ff',gold='#ffcf77',paper='#f6fcff';
const text=(x,y,str,c=paper,s=22)=>`<text x="${x}" y="${y}" font-size="${s}" fill="${c}" text-anchor="middle" font-weight="700">${str}</text>`;
const range=(n,make)=>Array.from({length:n},(_,i)=>make(i)).join('');
function braces(label){return `<path stroke="${paper}" stroke-width="2" d="M24 46v-9h512v9" fill="none"/>${text(280,28,label)}`;}
function pack(){
  return range(8,i=>`<g transform="translate(${23+i%4*116} ${11+Math.floor(i/4)*62})">
    <rect width="104" height="51" rx="6" fill="#1f445c" stroke="${aqua}" stroke-width="2"/>
    ${range(9,j=>`<path d="M${7+j*10.4} 39v-21l1.5-3v-4h4v4l1.5 3v21Z" fill="${aqua}"/>`)}
    <path fill="#f7ac4b" d="M0 29h104v19q0 4-4 4H4q-4 0-4-4Z"/><path stroke="#62421f" stroke-width="2" d="M34 39h35"/>
    </g>`)+text(508,51,'每箱',paper,21)+text(508,87,'9 瓶',gold,26);
}
function divide(shown){
  return braces('一共 45 袋')+range(5,i=>`<rect x="${24+i*104}" y="52" width="96" height="62" rx="6" fill="#134563" stroke="${aqua}" stroke-width="2"/>${text(72+i*104,91,shown?'9 袋':'？',gold,25)}`);
}
function distance(shown){
  return braces('全程 154 千米')+`<rect x="24" y="53" width="259.32" height="28" rx="4" fill="${aqua}"/><rect x="283.32" y="53" width="252.68" height="28" rx="4" fill="${gold}"/><path d="M283 46v43" stroke="#051625" stroke-width="4"/>`+text(154,115,'已飞 78 千米',aqua)+text(410,115,shown?'还要飞 76 千米':'还要飞 ？ 千米',gold);
}
function clock(shown){
  return `<path d="M36 73h213" fill="none" stroke="${aqua}" stroke-width="6"/><path d="M249 73h275" fill="none" stroke="${gold}" stroke-width="6"/><path d="M36 72Q142 -5 249 72Q387 -5 524 72" fill="none" stroke="${paper}" stroke-width="1.9" stroke-dasharray="6 5"/>`+
    [36,249,524].map(x=>`<circle cx="${x}" cy="73" r="8" fill="${paper}" stroke="#102642" stroke-width="2"/>`).join('')+
    text(142,25,shown?'14 分钟':'？ 分钟',aqua)+text(387,25,shown?'18 分钟':'？ 分钟',gold)+text(61,115,'13:46',aqua,25)+text(249,115,'14:00',paper,25)+text(493,115,shown?'14:18':'？',gold,25);
}
export function diagram(i,shown){
  return `<svg class="routeDrawing" role="img" aria-label="${examples[i].alt}" viewBox="0 0 560 136" xmlns="http://www.w3.org/2000/svg">${[pack,divide,distance,clock][i](shown)}</svg>`;
}
