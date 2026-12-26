// The six original contracts keep their own save and rules. This chart is one-based.
// A leg defines a formation, an ordered hazard score and an enemy roster, not an HP multiplier.
export const patterns = {
  m: '陨石落点', f: '扇形炮', l: '交替封锁', s: '螺旋炮', b: '激光横扫',
  h: '追踪导弹', x: '交叉激光', r: '碎星雨', p: '磁轨偏移', c: '核心窗口',
};
export const roles = { d:'diver', g:'guard', f:'fork', h:'seeker', t:'medic', j:'warp', a:'aegis' };
export const formations = ['楔形','斜列','交错','反斜列','双钳','鱼骨','纵列','盘旋','脉冲','环翼'];
export const objectives = [
  ['击落 24 架',g=>g.kills>=24], ['躲开 2 轮预警',g=>g.dodges>=2], ['达成 12 连击',g=>g.peak>=12],
  ['接到 1 枚星币',g=>g.supplies>=1], ['击落 3 架特种机',g=>g.eliteKills>=3], ['释放 1 次大招',g=>g.casts>=1],
  ['升至 4 阶',g=>g.level>=4], ['躲开 3 轮预警',g=>g.dodges>=3], ['达成 20 连击',g=>g.peak>=20],
  ['击破时保留 80% 耐久',g=>g.finishHull*5>=g.max*4],
];
// name, terrain, sky, horizon, beacon, flagship, tactical hint, three phase attacks,
// ten hand-authored encounters. A line contains title / formation / armaments / roster / objective.
const charts = [
  ['近地晴湾',0,'#1067b0','#96edff','#66ffe1','潮汐之翼','红色航道会落下陨石。看清绿标，沿缺口穿过扇形炮。','mfl',[
    '破晓试航 0 m - 0','云海流星 1 mm - 1','低空突袭 2 m d 2','迎风拾光 3 mf d 3','巡空猎手 4 fm d 4',
    '浪尖点火 1 f d 5','双礁分流 6 ml d 6','堤岸防线 0 lfm d 7','破浪先遣 4 mfl d 8','海天一线 9 mlf d 9']],
  ['落日峡谷',1,'#76395e','#ffb56a','#ffb956','赤沙堡垒','先敲掉蓝盾，封锁炮会左右换边。提前离开峡谷内侧。','lfm',[
    '盾墙初见 6 l g 4','铜雀山口 1 lm gd 1','逆风山脊 3 fl g 0','赤沙驿站 5 mlf gd 3','双盾卫队 4 llf gg 5',
    '穿云栈道 6 mfl dg 2','日落回廊 2 flm ggd 6','峭壁两侧 4 lml gdd 7','赤霞突围 8 fllm dgg 8','断崖要塞 9 lfm gdg 9']],
  ['极光冰海',2,'#092858','#3bbcae','#62ffdc','极夜水母','分裂机在远处爆开会留下两架小机。穿过螺旋炮的旋转间隙。','sfl',[
    '冰原分叉 0 m f 4','冰川裂谷 2 fm fd 0','光涡起点 7 s f 1','冰镜补给 6 sm fg 3','霜牙双子 4 sfl gf 5',
    '极光走廊 5 lsf ffd 2','寒流追猎 1 fs fdg 6','飞雪回旋 7 ssm gff 7','冰锋交错 3 lmsf fgf 8','冰下巨影 9 sfl fgd 9']],
  ['雷云空域',0,'#151638','#778ac6','#c3abff','雷鸣巨鲸','追踪弹会先跟踪，再锁定落点。锁定后变向，别急着横穿激光。','bhs',[
    '云墙扫描 3 b gd 1','雷达盲区 2 bm df 2','红隼来袭 5 h h 4','云洞穿针 6 bh hg 3','电幕尖兵 4 hbf dh 5',
    '雷池回声 7 sbh hf 0','风眼加速 8 hbl hdf 6','闪击阵线 1 bhhm hgg 7','积雨拦截 9 hsfbl hfd 8','霹雳天顶 0 bhs ghf 9']],
  ['轨道废墟',2,'#171933','#c07666','#ffac75','铸星工厂','绿十字会修复受损友机。沿着修复光束寻找支援舰，先拆支援。','hls',[
    '回收作业 6 mlf tg 4','残骸巡弋 4 hfm td 1','轨道驳船 5 lb gtg 3','破拆小队 1 shf tf 2','双塔联防 4 bhl tg 5',
    '修复阵地 0 lsm ftg 0','锻造环线 9 hbs thg 6','雷达哨所 3 lbs thd 7','回声编队 8 mhbf tfg 8','熔铸船坞 7 hls tgh 9']],
  ['深空虫洞',2,'#19094d','#9659de','#cb90ff','折跃先知','紫色菱形会跨线跃迁。交叉光束以红色投影为准，守住缺口。','xhs',[
    '折跃先锋 1 sf j 4','镜面时差 3 bh jd 2','十字裂隙 4 x jg 1','紫晶星桥 6 xm jf 3','幻影猎群 7 xsb jh 5',
    '引力回折 2 lxh jgt 0','逆向灯塔 5 hxl tj 6','黑潮缝隙 8 xxb fjg 7','双重投影 9 shxb jdh 8','时空虹桥 0 xhs jht 9']],
  ['星环矿带',2,'#183348','#bc997b','#ffda79','环带巨钳','碎星雨每次留下不同的安全通道。护航机和分裂机在缺口两侧交替出现。','rxf',[
    '矿区入口 6 r gd 1','岩屑风暴 5 rm fg 0','金属走廊 1 rf tg 3','星尘护送 3 br gj 4','矿带钳击 4 rhl gth 5',
    '碎石长河 0 rfr dfg 2','行星阴影 9 sxr fjg 6','倾斜轨道 7 rbrx dht 7','群星落潮 8 rhsf jfg 8','星环采掘场 2 rxf tgf 9']],
  ['磁暴星云',2,'#351145','#bc418d','#ff83dc','磁暴歌者','磁轨会让炮弹弯向标记的落点。横移避开旋转的带电弹群。','psx',[
    '磁轨试探 1 p hj 1','磁极翻转 3 pm ghd 2','绯红云柱 6 ps tf 3','光电掠影 4 bp jhd 4','双极磁场 9 phs tjf 5',
    '星云脉动 8 prf dfg 0','磁力缠斗 7 sxp jtf 6','电流屏障 0 ppbr ghf 7','磁暴前夕 5 hpxs tgj 8','绯色风眼 2 psx jfh 9']],
  ['白矮星港',2,'#192b51','#9abfe0','#bcf6ff','白夜巡礼者','金色盾机被击破后会给邻机传递装甲。核心开合时把握金环窗口。','clx',[
    '港门接力 6 lf a 4','反射护盾 2 hf ag 1','星港脉冲 8 cm at 3','白金塔台 1 bc adf 2','双翼骑士 4 clh atg 5',
    '寒星装甲 0 rhc ahf 0','极昼回廊 3 bcx jat 6','星轨合围 7 psc gfa 7','长明烽火 9 chlb aht 8','永昼之门 5 clx agj 9']],
  ['恒星日冕',2,'#3c132c','#f07532','#ffb343','日冕主宰','先闪避，再对准核心。终局会切换落星、磁轨、交叉光束和核心窗口。','rpc',[
    '向阳升空 0 mfb dgf 0','火幕流星 1 rhs hft 1','恒星耀斑 8 bxm atg 2','焰心航标 6 phl jhd 3','日冕双卫 4 xrs ath 4',
    '烈焰追兵 5 cbhp ajf 5','暮色裂隙 3 xhfr tjg 6','千星回旋 7 rspx fhj 7','破晓前夜 9 cbmlx agth 8','逐日终章 8 rpxc athjf 9']],
];
export const sectors = charts.map(([name,zone,sky,horizon,tone,boss,hint,phases,lines],index) => {
  const sector = Object.freeze({name,zone,sky,horizon,tone,boss,hint,phases,index});
  const levels = lines.map((line,i) => {
    const [title,path,order,enemy,goal] = line.split(' '), id = index*10+i+1;
    const roster = enemy==='-' ? [] : [...enemy].map(code=>roles[code]);
    return Object.freeze({ id, title, sector, path:+path, order, roster, goal:+goal, elite:i===4, flagship:i===9,
      seconds: 21 + (i%5)*1.3 + index*0.68 + (i===9 ? 4 : 0),
      label: i===9 ? boss : i===4 ? '精英编队' : '航道领舰' });
  });
  return {...sector, levels};
});
export const starChart = sectors.flatMap(s=>s.levels);
export function starStage(id) {
  if(!Number.isInteger(id) || id<1 || id>100) throw Error('请选择第 1 至 100 关');
  return starChart[id-1];
}
export function readVoyage(data, original = []) {
  // Old stars open an equivalent starting point, while the new 300 stars must be earned here.
  let veteran = 0;
  while (veteran<6 && Number.isInteger(original?.[veteran]) && original[veteran]>0 && original[veteran]<=3) veteran++;
  const stars = starChart.map((_,i)=>{
    const value = data?.version===1 && data.stars?.[i];
    return Number.isInteger(value) && value>=0 && value<=3 ? value : 0;
  });
  // Preserve an earned start even after the original six-contract save is exported separately.
  if(data?.version===1 && Number.isInteger(data.veteran) && data.veteran>veteran && data.veteran<=6) veteran=data.veteran;
  let unlocked=veteran+1;
  while (unlocked<100 && stars[unlocked-1]) unlocked++;
  return {version:1,stars,unlocked,veteran};
}
export function finishVoyage(data,g) {
  if(!g?.sortie || !g.defeated || g.sortie.id>data.unlocked || g.finishHull<=0) return 0;
  const {id,goal}=g.sortie;
  const merit=g.quiz ? g.answered>0 && g.answered===g.correct : objectives[goal][1](g);
  const stars=1+Number(g.finishHull*2>=g.max)+Number(merit);
  data.stars[id-1]=Math.max(data.stars[id-1],stars);
  data.unlocked=Math.min(100,Math.max(data.unlocked,id+1));
  return stars;
}
export const doctrine = [
  ['穿甲火弹','双轨焰弹','三联熔岩','火星爆裂','熔岩火柱','烈焰凤凰'],
  ['离子快射','双束追踪','跃迁电弧','连锁闪电','极光切线','极光网格'],
  ['扩散冰棱','霜羽散射','冰晶僚机','双翼齐射','寒潮棱镜','绝对零度'],
];
export const trails = ['#ff6635','#bd6aff','#4beaff'];
