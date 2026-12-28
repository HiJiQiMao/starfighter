import { planTactics, advanceTactics, openNextTactic, chargeShield, canChangeTactic, changeTactic } from './tactics.js';
import { Flight, compact } from './flight.js';
import { starStage } from './sectors.js';
import { launchBarrage, guideBarrage } from './barrage.js';
import { fireArsenal, beamVolley, powerOf, cadenceOf, salvoSize, upgradeEffects } from './arsenal.js';

const cap=(n,l,h)=>Math.max(l,Math.min(h,n));
const living=e=>e.hp>0;
const tierFloor=[0,2,4,7,10,14];
export class StarFlight extends Flight {
  constructor(levels, signal, opts={}) {
    const route=starStage(opts.id);
    super(levels,signal,{...opts,mode:'voyage',zone:route.sector.zone,seed:opts.seed||512231+route.id*1789});
    this.sortie=route;
    this.region=route.sector;
    this.pilot=cap(this.pilot|0,0,2);
    this.classKit=opts.classKit || null;
    this.killsPerUpgrade=9;
    this.casts=this.volley=this.chainIndex=0;
    this.bossAttack=0;
    this.dangerAt=route.id===1?5.5:3.85;
    this.nextOrb=5;
    this.gateAt=1.1;
    this.nova=null;
    this.xp=tierFloor[cap(opts.rank|0,1,6)-1];
    this.level=cap(opts.rank|0,1,6);
    if(this.level>=2)this.stats.split++;
    upgradeEffects(this);
    this.energy=Math.min(100,this.energy+17);
    planTactics(this,opts.questionSeed);
  }
  installRank(rank){
    if(rank<=this.level)return;
    this.xp=Math.max(this.xp,tierFloor[cap(rank|0,1,6)-1]);
    this.evolve();
  }
  get routeClock(){return this.quiz?this.sortieClock:this.t;}
  charge(value){return chargeShield(this,value);}
  get canChangeQuestion(){return canChangeTactic(this);}
  changeQuestion(){return changeTactic(this);}
  tick(dt,dir=0,answerTime=dt){
    if(this.state!=='run' || !this.quiz)return super.tick(dt,dir);
    const reading=!!this.challenge;
    advanceTactics(this,dt,answerTime);
    if(reading || this.state!=='run')return;
    super.tick(dt,dir);
  }
  hurt(amount){
    // Reading or typing never costs a hull, even with a slow projector.
    if(!this.challenge)super.hurt(amount);
  }
  get stageDuration(){return this.sortie.seconds+(this.extension||0);}
  get baseScale(){return 1+this.region.index*.131+(this.sortie.id%10)*.013;}
  get dmg(){return powerOf(this);}
  get rate(){return cadenceOf(this);}
  get projectiles(){return salvoSize(this);}
  evolve(){
    const prev=this.level;
    super.evolve();
    if(prev!==this.level)upgradeEffects(this);
  }
  fireWeapons(dt){fireArsenal(this,dt);}
  get coreStatus(){
    const b=this.boss;
    if(!b)return '';
    if(b.shield)return '量子护盾';
    if(b.escorts.some(e=>e.hp>0))return '先击破护航机';
    if(b.transition>0)return '装甲分离';
    if(!b.frigate && !b.opened && b.fired)return '闪避或大招拦截';
    if(b.exposed>0)return '弱点暴露';
    return Math.abs(this.x-b.x)<.23?'核心锁定 ×1.8':'对准核心';
  }
  fill(n,fixed=false) {
    const salvage=n===2.3 || n===6;
    const scale=salvage ? .62-Math.min(.31,(this.region?.index||0)*.029) : 1;
    super.fill(n*scale,fixed);
  }
  aim(x,z,type){
    // Rockets steer freely. The other weapons have distinct forward acquisition cones.
    let closest=null,best=Infinity;
    const span=type===2?2:type===1?.32:this.pilot===1?.37:this.pilot===2?.25:.23;
    for(const e of this.foes){
      if(!e.hp || e.z<z-.035 || e.z>.81) continue;
      const dx=Math.abs(x-e.x), rank=e.z+.68*dx;
      if(dx>span+.21*(e.z-z) || rank>=best) continue;
      best=rank;closest=e;
    }
    if(closest)return closest;
    const b=this.boss;
    return b?.hp && b.z<.81 && b.z>z-.05 ? b : null;
  }
  canWarn(){
    // Let the last impact fade before reusing the five warning slots for a new phase.
    if(this.quiz && !this.boss && this.questionAt-this.routeClock<2.3)return false;
    return !this.challenge && !this.hazards.length && (!this.boss || (this.boss.z<.83 && !this.boss.transition));
  }
  warn(){
    const s=this.sortie,b=this.boss;
    const moves=b && s.flagship ? this.region.phases : s.order;
    let type=moves[this.volley%moves.length];
    if(b && s.flagship) {
      // Each transformation first demonstrates its new weapon before alternating previous ones.
      type=(this.bossAttack++%2===0)?moves[b.phase]:s.order[(b.phase+this.volley)%s.order.length];
    }
    if(!b && this.volley%3===2 && this.region.index>0 && !['m','b','h'].includes(type)){
      type=s.roster.includes('seeker')?'h':this.region.index%2?'b':'m';
    }
    launchBarrage(this,type,this.volley++);
    if(b){
      b.fired=true;
      if (!b.opened) b.firstSalvo=this.hazards[0].group;
    }
  }
  spawnUnit(x,z,index,role,captain=false){
    const armored=role==='aegis' || role==='guard';
    const tank=captain || armored || role==='medic' || !role && index===2 && this.wave%3===2;
    const dart=role==='diver' || role==='seeker' || !tank && this.wave%4===3;
    const max=Math.round((captain?405:role?44:tank?72:dart?16:21)*this.scale);
    const e={ x,home:x,z,id:++this.id,kind:tank?'tank':dart?'dart':'fly',hp:max,max,flash:0,
      role,armor:armored?(captain?110:24+this.region.index*2):0,seed:this.random()*Math.PI*2,
      speed:captain?.191:(dart?.294:tank?.149:.208)*(1+this.region.index*.031),
      healAt:.31,committed:false,captain,pattern:this.sortie.path };
    this.foes.push(e);
    return e;
  }
  spawn(){
    const s=this.sortie, pack=s.roster, path=(s.path+Math.floor(this.wave/3)*3)%10;
    const n=this.boss?3:Math.min(8,4+this.wave%3+Math.floor(this.region.index/4));
    const reverse=this.wave%2===1?-1:1;
    for(let i=0;i<n;i++){
      const k=i/(n-1)-.5, side=i%2?1:-1;
      let x=k*1.58, trail=0;
      switch(path){
        case 0:trail=Math.abs(k)*.5;break;
        case 1:trail=(.5+k)*.43;break;
        case 2:trail=(i%2)*.25;break;
        case 3:trail=(.5-k)*.43;break;
        case 4:x=side*(.34+.155*Math.floor(i/2));trail=.16*Math.floor(i/2);break;
        case 5:x=side*(.19+.15*Math.floor(i/2));trail=i*.076;break;
        case 6:x=side*.28;trail=Math.floor(i/2)*.169;break;
        case 7:x=.72*Math.cos(i*Math.PI*2/n);trail=.27+.25*Math.sin(i*Math.PI*2/n);break;
        case 8:trail=Math.abs(Math.cos(i*.92))*.36;break;
        case 9:x=k*1.45;trail=.3-.5*Math.abs(k);break;
      }
      const rare=i===Math.floor((n-1)*.5) || ((s.elite || this.region.index>=4) && i===n-1);
      const role=rare && pack.length ? pack[(this.wave+Number(i===n-1))%pack.length] : null;
      const e=this.spawnUnit(reverse*x+(this.random()-.5)*.047,1.02+trail,i,role);
      e.pattern=path;
    }
    this.wave++;
    this.waveAt=this.t+(this.boss?3.24:Math.max(1.46,2.17-this.region.index*.051-(s.path===8 && this.wave%2?.38:0)));
  }
  flyEnemy(e,dt){
    if(e.shield){e.z=.61;return;}
    if(e.captain){
      e.z=Math.max(.4,e.z);
      e.x=e.home+Math.sin(this.bossClock*1.61+e.seed)*.118;
      if(e.role==='medic')this.repair(e,dt);
      return;
    }
    if(e.role==='diver') {
      if(e.z>.58)e.x+=cap(this.x-e.x,-dt*.52,dt*.52);
      else if(!e.committed){e.committed=true;e.speed=.58;this.signal('pursuit',e);}
    } else if(e.role==='warp') {
      if(e.z<.75 && !e.committed){e.committed=true;e.home=e.x>0?-.62:.62;this.signal('spark',e);}
      e.x+=cap(e.home-e.x,-dt*3.6,dt*3.6);
    } else if(e.role==='medic') {
      e.x=e.home+.096*Math.sin(e.seed+this.time*2);
      if(e.z<.98)this.repair(e,dt);
    } else if(e.pattern===7 && !e.role)e.x=cap(e.home+.26*Math.sin(this.time*2.35+e.seed),-.89,.89);
    else if(e.pattern===4 && !e.role)e.x=e.home*(.46+.57*Math.min(1,e.z*1.38));
    else super.flyEnemy(e,dt);
  }
  repair(e,dt){
    if((e.healAt-=dt)>0)return;
    e.healAt=1.15;
    const ally=this.foes.find(a=>a!==e && a.hp>0 && a.hp<a.max && Math.abs(a.x-e.x)<.66) || this.boss;
    if(!ally || !ally.hp || ally.hp>=ally.max)return;
    ally.hp=Math.min(ally.max,ally.hp+(ally===this.boss?42:23));
    this.signal('arc',[e,ally]);
  }
  encounter(){
    const s=this.sortie;
    const max=Math.round((s.flagship?8400:s.elite?2870:1770)*(1+this.region.index*.064)*[.84,1,1.29][this.difficulty]);
    const b=this.boss={id:-1,kind:'boss',hp:max,max,x:0,z:1.02,phase:0,attacks:0,flash:0,
      frigate:!s.flagship,shield:!!this.coreCard,transition:0,fired:false,opened:false,firstSalvo:null,exposed:0,escorts:[],captainsDown:0};
    if(s.elite || s.flagship && this.region.index>=4){
      const pair=s.elite || this.region.index===4 || this.region.index===9;
      const roster=s.roster;
      for(const side of [-1,1]){
        if(!pair && side>0)break;
        const role=roster[(side>0?1:0)%roster.length]||'diver';
        b.escorts.push(this.spawnUnit(.57*side,.86,0,role,true));
      }
    }
    this.waveAt=this.t+3.65;
    this.dangerAt=this.t+.92;
    this.signal('boss');
  }
  hit(e,d){
    if(!e?.hp || e.shield || this.state!=='run')return;
    const b=this.boss;
    if(e===b){
      if(b.shield || b.transition>0 || b.z>.84)return;
      // The two detachable shields are actual targets. The centre shares hits with them.
      for(const escort of b.escorts){
        if(!escort.hp)continue;
        this.hit(escort,d*.91);
        return;
      }
      if(this.sortie.order.includes('c') || this.region.index===8)d*=b.exposed>0?1.55:.79;
      if(this.sortie.flagship){
        // Let the first attack land or be intercepted before tearing off the next wing.
        // The visual locks and electronic countermeasure use this same opening.
        if(!b.opened || Math.abs(this.x-b.x)>.23)d*=.43;
        if(!b.opened){
          const hold=Math.floor(b.max*[.64,.30,.01][b.phase]);
          d=Math.min(d,Math.max(0,b.hp-hold));
        }
      }
      if(this.sortie.flagship && b.phase<2){
        const minimum=Math.floor(b.max*(b.phase===0?.62:.28));
        d=Math.min(d,Math.max(0,b.hp-minimum));
      }
    }
    const phase=e.phase || 0;
    super.hit(e,d);
    if(e===b && b.hp>0 && b.phase!==phase){
      this.bossAttack=0;
      if(this.sortie.flagship){
        b.transition=.59;
        b.fired=b.opened=false;
        b.firstSalvo=null;
        this.dangerAt=Math.max(this.t+.62,Math.min(this.t+1.03,this.dangerAt));
        this.waveAt=this.t+.5;
        if(this.region.index===4)this.spawnUnit(b.phase===1?.58:-.58,.84,0,'medic');
      }
    }
    if(!e.hp && e.captain && b)b.captainsDown++;
    if(!e.hp && e.role==='aegis'){
      const ally=this.foes.find(other=>other!==e && other.hp>0 && !other.armor && other.z>.11);
      if(ally){ally.armor=38;this.signal('arc',[e,ally]);}
    }
  }
  pulse(){
    if(this.state!=='run' || this.energy<100 || this.challenge)return false;
    this.casts++;
    this.energy=0;
    this.safe=Math.max(this.safe,1.55);
    this.pulseFlash=.66;
    if(this.boss?.firstSalvo && !this.boss.opened)this.boss.opened=true;
    this.hazards.length=0;
    this.dangerAt=Math.max(this.dangerAt,this.t+1.91);
    this.signal('pulse');
    if(this.fused.has(4))this.shield=Math.min(6,this.shield+2);
    if(this.level===6)this.fill(12,true);
    if(this.pilot===1)this.prism=4.4+this.stats.pulse;
    if(this.pilot===2){this.freeze=3.05+.61*this.stats.pulse;this.hp=Math.min(this.max,this.hp+18+this.stats.pulse*5);}
    this.over=Math.max(this.over,this.level===6?4.5:0,this.prism,this.pilot===2?2.6:3);
    if(this.level===6)beamVolley(this,true);
    else if(this.pilot===0){
      for(const e of this.foes)this.hit(e,530);
      compact(this.foes,living);
      this.hit(this.boss,445+this.level*50);
    }else this.hit(this.boss,(this.pilot===1?122:240)+this.level*21);
    return true;
  }
  advanceRoute(dt){
    if(this.nova && (this.nova.life-=dt)<=0)this.nova=null;
    guideBarrage(this,dt);
    if(!this.halfEscort && this.routeClock>=this.stageDuration*.45){
      this.halfEscort=true;
      const role=this.sortie.roster.at(-1) || 'diver';
      const guard=this.spawnUnit(this.x<0?-.38:.38,.91,0,role);
      guard.max=guard.hp=Math.round(guard.max*1.4);
    }
    if(!this.freeze && this.challenge?.kind!=='shield' && this.t>=this.waveAt && (this.routeClock<this.stageDuration-2.85 || this.boss))this.spawn();
    if(!this.boss && this.routeClock>=this.stageDuration && !this.challenge && !this.routePlan.length)this.encounter();
    const b=this.boss;
    if(b){
      if(b.firstSalvo?.remaining===0)b.opened=true;
      b.exposed=Math.max(0,b.exposed-dt);
      b.transition=Math.max(0,b.transition-dt);
      b.flash=Math.max(0,b.flash-dt);
      // Approach continues even if the battlefield was frozen before the carrier arrived.
      b.z=Math.max(b.frigate?.51:.595,b.z-dt*.29);
      if(!this.freeze && !b.shield){
        this.bossClock+=dt;
        const drift=this.bossClock*(.89+.044*this.region.index+.156*b.phase);
        b.x=Math.sin(drift)*(b.frigate?.52:.369);
        if(this.region.index===5)b.x=.41*Math.tanh(Math.sin(drift)*2.65);
        if(this.region.index===7)b.x+=Math.sin(.47*drift)*.14;
        if(b.exposed)b.x*=.92;
      }
    }
    if(this.quiz)openNextTactic(this);
    else if(!b){
      if(!this.gate && this.t>=this.gateAt && this.t<this.stageDuration-3.25){
        const route=this.next<2?this.routes[this.next].slice():this.roll(2);
        if(this.random()<.5)route.reverse();
        this.gate={z:1,route};
        this.next++;
        this.gateAt=this.t+4.13;
      }
      if(this.gate && (this.gate.z-=dt*.35)<=0){
        if(Math.abs(this.x)>.095){
          this.equip(this.gate.route[Number(this.x>=0)]);
          this.points+=100;
        } else this.signal('bypass');
        this.gate=null;
      }
    }
  }
}
