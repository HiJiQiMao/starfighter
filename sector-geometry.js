// Normalized profiles for both the orbital transit arches and the flagship silhouettes.
// Gaps in broken arches are deliberate. Gameplay markers always sit inside the flight deck.
const pi = Math.PI;
const cache = new Map();
export function transitProfile(sector) {
  const key = sector.index;
  if (cache.has(key)) return cache.get(key);
  const bands = [], {tone} = sector;
  function span(a,b,r1,r2,shade,depth,light=false,slope=0) {
    const p=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r];
    const points=[p(a,r1),p(a,r2),p(b,r2+slope),p(b,r1+slope)];
    bands.push({points,shade,depth,light});
  }
  function beam(x,y,tx,ty,r,shade,depth,light=false) {
    const l=Math.hypot(tx-x,ty-y), nx=r*(ty-y)/l, ny=r*(x-tx)/l;
    bands.push({points:[[x-nx,y-ny],[x+nx,y+ny],[tx+nx,ty+ny],[tx-nx,ty-ny]],shade,depth,light});
  }
  const step=pi/40;
  for(let j=0;j<20;j++) {
    const a=j*step,b=a+step;
    if(key===2 || key===6){
      // Glacial needles / ore derricks. The centre of the arch stays open to the sky.
      if(j>5)continue;
      const long=j%3===1;
      span(a,b,.949,1.18,j%2?'#346699':'#244664',.104);
      span(a,b,.932,.951,tone,.11,true);
      if(key===2){
        const x=1.08+j*.048,y=.05+j*.07,dx=.92+j*.154,dy=.43+j*.046+(long?.47:0);
        bands.push({points:[[x-.12,y],[x+.14,y],[dx,dy]],shade:j%2?'#639ab7':'#87bed5',depth:.042,light:false});
        bands.push({points:[[x+.04,y+.1],[x+.14,y],[dx,dy]],shade:j%2?tone:'#bdfbff',depth:.032,light:true});
      }else if(long){
        const x=j===1?1.14:1.56,h=j===1?.62:1.05;
        beam(x,.09,x,h,.08,'#2c3f4c',.082);
        beam(x,h,x-.32,h+.06,.052,'#7a838a',.073);
        beam(x,h+.023,x-.26,h+.069,.014,tone,.086,true);
        for(let k=0;k<5;k++)beam(x-.07,h*.12+k*h*.15,x+.07,h*.24+k*h*.15,.013,'#ccb377',.089,true);
      }
      continue;
    }
    if(key===4 && (j===4 || j===5 || j===11 || j>14))continue;
    if(key===5 || key===7){
      if(j%5!==4)span(a,b,.99,1.035,j%2?'#6c6192':'#423674',.047);
      span(a,b,.946,.962,tone,.051,true);
      const k=j%5;
      if(key===5){
        if(k<4)span(a,b,1.07+k*.028,1.156+k*.028,k===0?'#9f6cfa':'#463088',.04,true,.028);
        if(k<3)span(a,b,1.288-k*.034,1.298-k*.034,'#bafaff',.02,true,-.034);
      } else {
        const wave=Math.sin(j*pi/5)*.089;
        const dy=Math.sin((j+1)*pi/5)*.089-wave;
        span(a,b,1.163+wave,1.198+wave,'#fc68aa',.026,true,dy);
        span(a,b,1.163-wave,1.181-wave,'#81c9ff',.041,true,-dy);
      }
      continue;
    }
    const panel=key===8?'#9cbbd0':key===4?'#6a5362':key===9?'#762d24':'#324973';
    const radius=key===4 && j>5?1.066:1;
    span(a,b,radius,radius+.09,panel,.089);
    span(a,b,radius-.024,radius-.006,tone,.08,true);
    if(j%3===1)span(a+.01,b-.01,radius+.04,radius+.069,'#e1f6ff',.091,true);
    if(key===8){
      span(a,b,1.21,1.285,'#596d94',.032);
      if(j%4===0)span(a,b,1.09,1.24,'#cadde3',.037);
      else span(a,b,1.25,1.267,tone,.08,true);
    }
    if(key===9){
      const r=1.102+(j%4===0?.21:0);
      span(a,b,1.089,r,'#fd7327',.106,true,.065);
      if(j%2===1)span(a,b,1.08,1.17,'#f7c354',.114,true,.08);
    }
  }
  cache.set(key,bands);
  return bands;
}
export function transitMesh(sector,make) {
  const profile=transitProfile(sector);
  return make(({face,side})=>{
    for (const d of [-1,1])for (const {points,shade,depth,light} of profile) {
      const front=points.map(([x,y])=>[x*d*7.79,y*7.79-.26,depth*7.79]);
      face(shade,front,light);
      if (!light) {
        const back=points.map(([x,y])=>[x*d*7.79,y*7.79-.26,-.48]);
        side(front,back,'#182543');face('#274568',back);
      }
    }
  });
}
// A bespoke array of fins, antennae and outboard weapons per carrier, batched in two meshes.
export function flagshipRig(region, make) {
  const i=region.index, t=region.tone;
  return make(({plate,box,face,tube})=>{
    for(const s of [-1,1]){
      function fin(x,y,z,dx,dy,dz,width){
        const a=[s*x,y,z],b=[s*(x+dx),y+dy,z+dz],c=[s*(x+width),y,z-.72];
        plate(i%2?'#34405d':'#657790',[a,b,c],.124,'#1e2e47');
        face(t,[[s*x,y+.035,z],[s*(x+dx),y+dy+.04,z+dz],[s*(x+.12),y+.05,z-.22]],1);
      }
      if(i===0) for(let n=0;n<4;n++)fin(2.1+n*.52,.33,-.68,1.84,.28+n*.24,-.78,.83);
      if(i===1) for(let n=0;n<3;n++){
        const x=s*(2.89+n*.54);
        box('#765047',x,.38,-.27,.46,1.03-n*.18,1.62);
        box(t,x,.45,.55,.32,.17,.024,1);
      }
      if(i===2) for(let n=0;n<4;n++)fin(.92+n*.78,-.13,.8,.93,-1-.72*Math.sin(n),.79,.84);
      if(i===3){fin(1.23,.24,-1.31,3,1.96,-.52,1.14);fin(2.71,.18,-.35,2.2,1.1,.36,1.12);}
      if(i===4) for(let n=0;n<3;n++){
        const x=s*(1.12+n*.97), y=1.46-.29*n;
        tube('#616475',x,.26,-.64,.42,.3,y);tube(t,x,y+.26,-.64,.33,.28,.15,8,1);
      }
      if(i===5 || i===8){
        const count=i===8?24:6;
        for(let n=0;n<count;n++){
          const a=pi*n/count,b=pi*(n+.91)/count;
          const p=(a,r,z)=>[s*Math.cos(a)*r*1.12,.61+r*Math.sin(a)*.44,z];
          face(n%3?'#526586':t,[p(a,3.25,-.87),p(a,3.66,-.64),p(b,3.66,-.64),p(b,3.25,-.87)],n%3===0);
          face(t,[p(a,3.78,-.51),p(a,3.84,-.51),p(b,3.84,-.51),p(b,3.78,-.51)],1);
        }
      }
      if(i===6){fin(2.95,.09,.18,1.74,.41,1.69,.96);fin(4.4,.3,1.4,-.97,-.4,1.36,.5);}
      if(i===7)for(let n=0;n<5;n++)fin(1.38+n*.67,.36,.18,1.64,1.77-n*.66,-.81,.58);
      if(i===9)for(let n=0;n<8;n++)fin(.2+n*.51,.52,-.5,.46+n*.138,2.12-.15*n+.42*Math.sin(n*3.87),-.44,.58);
    }
  });
}
