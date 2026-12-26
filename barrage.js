// Each shot travels to the very interval that Flight tests for collision. No decorative damage.
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function launchBarrage(g, type, volley) {
  const level=g.sortie.sector.index, b=g.boss;
  const life=(1.84-level*.046+(b ? .04-.08*b.phase : 0))*[1.23,1,.89][g.difficulty];
  const size= .33 - level*.008 - (b?.phase||0)*.021 + [0.05,0,-.02][g.difficulty];
  const side=volley%2 ? -1 : 1;
  const damage=(g.sortie.flagship && b ? 21 : 13)+Math.floor(level*.75);
  const from=b?.x ?? 0;
  const group={remaining:0,hit:false,close:false};
  function add(x,r,origin=from,delay=0) {
    const t=life+delay;
    group.remaining++;
    g.hazards.push({type,x,r,t,life:t,origin,side,damage,volley,group});
  }
  // Aimed shots stop tracking before arrival. Wide attacks telegraph a reachable gap.
  if (type==='m') add(clamp(g.x,-.68,.68),.27+level*.006,clamp(g.x-.42*side,-1,1));
  else if(type==='h') {
    const sender=g.foes.find(e=>e.role==='seeker' && e.z>.24);
    add(clamp(g.x,-.72,.72),.21,sender?.x ?? from);
    g.hazards.at(-1).track=Math.min(.49,life-.9);
  } else if (type==='b') {
    // The marker traces a scan, then stops on the target. More than a second remains to move.
    const x=clamp(g.x*.58+side*.17,-.58,.58);
    add(x,.39,side*.97);
    const h=g.hazards.at(-1);
    h.scan=x;
    h.x=h.origin;
  } else if(type==='f' || type==='s' || type==='p' || type==='r') {
    const count = type==='f' ? 3 : type==='s' ? 4 : 5;
    const offset=type==='s' ? side*.073 : type==='p' ? Math.sin(volley*1.74)*.054 : 0;
    const safeIndex=Math.round(clamp(((g.x*.26+side*.33)+1)*.5*count-.5,0,count-1));
    for(let i=0;i<count;i++) {
      if(type==='r' && i===safeIndex) continue;
      const x=(i+.5)*2/count-1+offset;
      const r=type==='r' ? .193 : type==='f' ? .146 : type==='s' ? .105 : .081;
      add(x,r,type==='r' ? x-.22 : type==='p' ? -x*.67 : from,type==='r' ? (i%3)*.115 : 0);
    }
  } else {
    const gap=clamp(type==='c' ? from : type==='x' ? -.47*g.x : side*.46, Math.max(-.61,g.x-.88),Math.min(.61,g.x+.88));
    const end=gap-size, start=gap+size;
    add((-1+end)/2,(1+end)/2,type==='x' ? .77 : -.7);
    add((start+1)/2,(1-start)/2,type==='x' ? -.77 : .7);
    if(type==='c' && b) b.exposed=life+.7;
  }
  g.dangerAt=g.t+life+(type==='r'?.38:0)+(b?.phase===2?.6:b?1.0:Math.max(1.14,2.32-level*.104));
  g.signal('warn');
}
export function guideBarrage(g,dt) {
  for(const h of g.hazards) {
    if(h.done)continue;
    if(h.track>0){h.x=clamp(g.x,-.72,.72);h.track-=dt;}
    else if(h.scan!=null) {
      const f=clamp((h.life-h.t)/Math.min(.64,h.life-.92),0,1);
      h.x=h.scan+(h.origin-h.scan)*(1-f)*(1-f);
      if(f===1)h.scan=null;
    }
  }
}
// Project the same approach in either renderer. Endpoints are exact at the damage frame.
export function approachX(h,f) {
  const x=h.origin+(h.x-h.origin)*f;
  if(h.type==='s') return x+Math.sin(3*Math.PI*f)*.53*h.side*(1-f);
  if(h.type==='p') return x+Math.sin(2*Math.PI*f)*.37*h.side;
  if(h.type==='h') return x+Math.sin(Math.PI*f)*.23*h.side;
  return x;
}
