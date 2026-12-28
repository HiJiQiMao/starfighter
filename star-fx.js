// A normalized flight path is shared by the GPU instance batch and the Canvas projection.
// x is the lane coordinate, z is forward distance. The last argument is altitude in metres.
import { patrolEffects, cruiseEffects } from './patrol.js';
import { approachX } from './barrage.js';
import { trails } from './sectors.js';
const pi=Math.PI, tau=pi*2;
const cap=v=>Math.max(0,Math.min(1,v));
function hazard(h,segment,rock) {
  const f=cap(1-h.t/h.life), u=approachX(h,f), z=(1-f)*.88;
  const code=h.type;
  if(code==='r' || code==='m'){
    const radius=code==='m'?.44:.29;
    segment(u,z,u-.06,z+.21,.19,'#fe5c21',1.26);
    segment(u,z,u-.035,z+.131,.11,'#ffd287',1.36);
    rock(u,z,radius,f);
  } else if(code==='b' || code==='x' || code==='l' || code==='c'){
    const w=h.done?.25:h.t<.38?.11:.045;
    segment(h.origin,.86,h.x,-.065,w*1.44,'#ff1949',.48);
    segment(h.origin,.86,h.x,-.065,w*.54,'#fff0cc',.53);
    if(h.done)for(let j=-1;j<=1;j+=2)segment(h.origin,.86,h.x+j*h.r*.68,-.065,.086,'#ff6e3c',.45);
  } else if(code==='h') {
    const prev=approachX(h,Math.max(f-.09,0));
    segment(u,z,prev,z+.13,.177,'#ec2b48',1.28);
    segment(u,z,prev,z+.11,.084,'#fff5dc',1.34);
    for(let i=1;i<=4;i++){
      const t=Math.max(0,f-i*.036);
      segment(approachX(h,t),.88*(1-t),approachX(h,Math.max(0,t-.02)),.88*(1.02-t),.1/i,'#ff9a36',1.24);
    }
  } else {
    let a=u,b=z;
    for(let i=1;i<=5;i++) {
      const t=Math.max(0,f-i*.029),x=approachX(h,t),y=.88*(1-t);
      segment(a,b,x,y,.112-.016*i,code==='p'?'#ff4099':'#ff552c',1.22);
      a=x;b=y;
    }
    segment(u,z,u,z+.025,.215,'#ff1a39',1.25);
    segment(u,z,u,z+.019,.129,'#fff9a6',1.33);
  }
}
function solarWings(n,segment,f){
  const z=.03+.95*f, x=n.x*(1-f), width=Math.sin(pi*Math.pow(f,.65))*.878+.17;
  // Sweeping leading edge, twelve articulated feathers, blazing breast and paired streamers.
  for(const side of [-1,1]){
    for(let k=0;k<12;k++){
      const a=k/12,b=(k+1)/12;
      const y=z+.093*Math.sin(a*3.64)+a*a*.059;
      const r=z+.093*Math.sin(b*3.64)+b*b*.059;
      const edge=x+side*a*width;
      segment(edge,y,x+side*b*width,r,.118,'#ffe290',1.54);
      const drop=.215-.08*a+.046*Math.sin(2.7*a+f*4);
      segment(edge,y,edge+side*width*(.178+.14*a),y-drop,.132,k%2?'#ff7c13':'#ff4016',1.32);
      segment(edge,y,edge+side*width*.14,y-drop*.74,.058,'#fff270',1.44);
    }
    segment(x,z+.04,x+side*.08,z-.08,.18,'#ff4016',1.42);
    segment(x+side*.06,z-.064,x+side*.24,z-.34,.079,'#ff9e22',1.29);
  }
  segment(x,z+.17,x,z-.18,.23,'#ff9134',1.38);
  segment(x,z+.141,x,z-.14,.13,'#fffce0',1.49);
}
function freezeRing(n,segment,f) {
  const rad=.1+Math.sqrt(f)*1.11, x=n.x*(1-f), z=.15+f*.44;
  for(let i=0;i<12;i++){
    const a=i*tau/12+.16*f, b=a+tau/12;
    const dx=Math.cos(a)*rad, dy=Math.sin(a)*rad*.36;
    const sx=x+dx,sy=z+dy;
    segment(sx,sy,x+Math.cos(b)*rad,z+Math.sin(b)*rad*.36,.085,'#82ffff',1.46);
    if(i%2)continue;
    segment(x,z,sx,sy,.125,'#52b5ff',1.32);
    segment(x,z,sx,sy,.062,'#eaffff',1.4);
    for(let j=1;j<4;j++)for(const d of [-1,1]){
      const tx=x+dx*(j*.17+.17),ty=z+dy*(j*.17+.17);
      segment(tx,ty,tx+.219*Math.cos(a+d*.87),ty+.087*Math.sin(a+d*.87),.055,'#bdf3ff',1.45);
    }
  }
}
function weapon(n,segment) {
  const f=cap(1-n.life/n.duration),k=.072+.196*Math.sin(f*pi);
  if(n.pattern==='quantum'){
    const x=n.lanes[0];
    const y=Math.min(1.04,.05+f*6),w=k*(1-f*.57);
    segment(n.x,0,x,y,w*2.43,'#2963ff',1.39);
    segment(n.x,0,x,y,w*1.4,'#1dfbff',1.52);
    segment(n.x,0,x,y,w*.67,'#fffed9',1.64);
    for(let i=0;i<12;i++){
      const a=i/12,b=(i+1)/12;
      for(let s=-1;s<=1;s+=2){
        const offset=.19*Math.sin(pi*f);
        segment(n.x*(1-a)+x*a+s*offset*Math.sin(pi*(a*6+f*4)),a*y,
          n.x*(1-b)+x*b+s*offset*Math.sin(pi*(b*6+f*4)),b*y,w*.29,'#d1ffff',1.68);
      }
    }
    ring(segment,x,.6,.085+Math.sqrt(f)*.82,'#61eaff',f*5,.15*(1-f),1.93);
    return;
  }
  if(n.pattern==='phoenix')return solarWings(n,segment,f);
  if(n.pattern==='zero')return freezeRing(n,segment,f);
  if(n.pattern==='grid' || n.pattern==='cross'){
    const number=n.ultimate?8:4;
    for(let i=0;i<=number;i++) {
      const z=.065+i*.86/number;
      segment(-1,z-.04,1,z+.04,k*.42,i%2?'#b271ff':'#41eaff',1.49);
    }
    for(const x of n.lanes){
      const shift=(f-.5)*.24;
      segment(x+shift,0,x-shift,1,k,'#aa62ff',1.43);
      segment(x+shift,0,x-shift,1,k*.43,'#c9ffff',1.55);
    }
  }else for(const x of n.lanes) {
    const flame=n.pattern==='lava';
    segment(x,0,x,1,k*1.73,flame?'#ff3f18':'#1f85ff',1.26);
    segment(x,.04,x,.99,k*.88,flame?'#ffb429':'#20f8ff',1.45);
    segment(x,.07,x,.97,k*.37,'#fffde6',1.55);
    for(let i=0;i<9;i++){
      const sx=x+.072*Math.sin(i*9+f*14),sy=i*.103+f*.087;
      segment(sx,sy,sx+.028,sy+.045,.036,flame?'#ffa529':'#b3ffff',1.47);
    }
  }
}
// Precomputed vertices keep the rotating armour and thruster paths allocation-free.
const arms=Array.from({length:24},(_,i)=>[Math.sin(i*tau/24),Math.cos(i*tau/24)]);
function ring(segment,x,z,r,tint,time,weight,altitude) {
  const c=Math.cos(time),s=Math.sin(time);
  for(let i=0;i<24;i++){
    if(i%6===5)continue;
    const a=arms[i],b=arms[i+1];
    segment(x+r*(a[0]*c+a[1]*s),z+r*.29*(a[1]*c-a[0]*s),
      x+r*(b[0]*c+b[1]*s),z+r*.29*(b[1]*c-b[0]*s),weight,i%6===0?'#fff8cc':tint,altitude);
  }
}
function boosters(g,segment){
  const r=g.level, x=g.x, flame=trails[g.pilot], t=g.time;
  for(let side=-1;side<=1;side+=2){
    const dx=side*(g.pilot===2?.103:.081),a=x+dx,dy=.122+.007*r+(g.over?.074:0)+.008*Math.cos(t*21);
    segment(a,-.04,a+dx*.11,-dy,.122,flame,1.13);
    segment(a,-.04,a,-dy*.85,.06,'#fff6b1',1.15);
    for(let k=0;k<r-1;k++) {
      const v=(t*2.8+k*.38)%1, y=-dy*.62-v*.11;
      const b=a+.039*Math.sin(k+v*5)*v;
      segment(b,y,b+.01*side,y-.021,.041*(1-.7*v),k%2?'#fff9ce':flame,1.14);
    }
    if(r>=3){
      const b=x+side*.237;
      segment(b,.032,b+.02*side,-.075,.051,flame,1.27);
      if(r>=5)segment(b,.01,b+.036*side,-.12,.033,'#ffffff',1.31);
    }
  }
}
function carrier(g,segment){
  const b=g.boss;
  if(!b?.hp){
    if(b?.downAt!=null && g.sceneTime-b.downAt<1.25){
      const f=cap((g.sceneTime-b.downAt)/1.25), fall=f*f;
      const spread=.25+1.05*f;
      ring(segment,b.x,b.z,.04+Math.sqrt(f)*.87,'#ffcd64',f*3,.24*(1-f),2.21);
      for(let j=0;j<arms.length;j++){
        const a=arms[j],x=b.x+a[0]*spread,z=b.z+a[1]*.21*f;
        const y=2.18+(j%4)*f-2.62*fall;
        segment(x,z,x+a[1]*.104*(1-f),z+a[0]*.05*(1-f),.18*(1-f),j%2?'#fc8939':'#f7edbd',y);
      }
    }
    return;
  }
  const t=g.time, size=b.frigate?.34:.63, tone=g.region?.tone||'#fa8646';
  if(b.exposed || b.shield || b.transition>0){
    const r=size*(1+(b.transition||0)*.46);
    ring(segment,b.x,b.z,r,b.shield?'#4decff':'#ffc24c',t*2,.126,2.25);
    if(b.shield)ring(segment,b.x,b.z,r*.82,'#6397ff',-t*1.24,.069,2.43);
  }
  for(let i=0;i<b.escorts?.length;i++){
    const e=b.escorts[i];
    if(!e.hp)continue;
    segment(b.x,b.z,e.x,e.z,.097,'#55dbff',1.75);
    segment(b.x,b.z,e.x,e.z,.048,'#f0ffff',1.79);
  }
  if(!b.frigate){
    // Extra batteries unfold as the two slabs of carrier armour fall away.
    for(let side=-1;side<=1;side+=2){
      const a=b.x+side*size*.64,tip=b.x+side*size*(.9+.115*b.phase);
      segment(a,b.z,tip,b.z+.068,.16,tone,2.12);
      for(let n=0;n<=b.phase;n++){
        const u=tip+side*n*.038, z=b.z+.068+.032*n;
        segment(u,z,u+side*.084,z-.117,.119,tone,2.14);
        segment(u,z,u+side*.084,z-.111,.052,'#fff5d2',2.18);
      }
      if(b.phase){
        for(let j=0;j<b.phase*3;j++){
          const f=(t*2.16+j*.479)%1, v=a+.092*Math.sin(17*f+j);
          segment(v,b.z+.13*f,v+side*.03,b.z+.185*f,.196*(1-f),j%2?'#ff4f17':'#ffb224',2.19+.73*f);
        }
      }
    }
  }
}
export function starEffects(g,segment,rock){
  if(!g)return;
  // Keep the letters and door openings clear even during safe cruising.
  if(g.lane || g.pair && g.state==='question' && g.answerMode==='fly')return;
  if(g.sortie){
    for(const h of g.hazards)hazard(h,segment,rock);
    for(const e of g.foes){
      if(e.z>1.06 || !e.hp)continue;
      if(e.shield)ring(segment,e.x,e.z,.36,'#61eaff',g.time*4,.125,1.74);
      if(e.captain || e.armor>0)ring(segment,e.x,e.z,e.captain?.204:.148,e.role==='aegis'?'#ffc341':'#43cbff',g.time,.063,1.38);
      if(e.role==='diver' && e.committed)segment(e.x,e.z,e.x,e.z+.163,.129,'#ff3729',1.23);
      if(e.slow>0){
        segment(e.x-.084,e.z-.021,e.x+.084,e.z+.021,.092,'#71e9ff',1.48);
        segment(e.x+.084,e.z-.021,e.x-.084,e.z+.021,.081,'#d2fcff',1.53);
      }
    }
    boosters(g,segment);
  }
  if(g.auto)patrolEffects(g,segment);
  else if(g.readPause===false && (g.state==='question' || g.challenge))cruiseEffects(g,segment);
  if(g.sortie || g.auto)carrier(g,segment);
  if(g.nova)weapon(g.nova,segment);
}
