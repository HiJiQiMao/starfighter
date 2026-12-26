// Hangar geometry is shared across squadrons. A ship owns the transforms, not the
// geometry or the paint of its partner. World.dispose visits every cached mount.
import {part} from './fleet.js';
const pale='#e6f1ff',edge='#95abc5',base='#243956',ink='#0d172a',sides=[-1,1];
function hardware(object,component){
  const {tier:t,color:light,slot}=component;
  return object(({face,plate,box,hull})=>{
    const alloys=[pale,edge,base,ink,ink,base,edge,pale];
    for(const s of sides){
      if(slot===0){ // Swept, split winglets, with a thin luminous leading edge.
        const x=(2.76+t*.18)*s;
        plate(pale,[[s*1.62,.12,.07],[x,.29+.07*t,.45],[x,.32+.09*t,1.1],[s*2.04,.11,.99]],.095,base);
        face(light,[[s*1.79,.154,.12],[x,.30+.07*t,.45],[x,.315+.08*t,.58],[s*2.04,.172,.29]],1);
        for(let j=0;j<t;j++){
          const z=.39+.34*j,a=.17+j*.04;
          plate(base,[[s*2.28,a,z],[s*3.04,.28,z+.07],[x+s*(.61-.083*j),.48+.08*t,z+.45],[s*2.48,a,z+.31]],.08,ink);
          face(light,[[s*2.45,a+.045,z],[s*3.06,.31,z+.08],[x+s*(.61-.083*j),.5+.08*t,z+.45]],1);
        }
      }else if(slot===1){
        const x=s*.704;
        hull(x,[[1.69,.251,.036,.235],[1.92,.257,.036,.238],[2.18,.199,.036,.19]],alloys);
        hull(x,[[1.97,.253,.04,.235],[2.025,.242,.04,.222]],[light],1);
        hull(x,[[2.185,.188,.04,.184],[2.21,.18,.04,.173]],[light],1);
        hull(x,[[2.22,.096,.04,.092],[2.48+.13*t,.008,.04,.01]],['#ffffff'],1);
      }else if(slot===2){
        const x=s*.87;
        hull(x,[[-1.35,.083,.16,.073],[-.91,.172,.166,.143],[.02,.168,.17,.176],[.45,.094,.15,.076]],alloys);
        for(let j=0;j<t;j++){
          const a=x+s*(j-(t-1)/2)*.153, z=-1.96-t*.17+j*.11;
          hull(a,[[z,.051,.213,.049],[z+.19,.073,.213,.061],[-.58,.075,.213,.074]],alloys);
          hull(a,[[z-.06,.043,.213,.043],[z+.029,.057,.213,.053]],[light],1);
          box(light,a,.296,-1.31,.042,.027,.51,1);
        }
      }else if(slot===4){
        for(let j=0;j<(t===3?2:1);j++){
          const x=(3.18+t*.38-j*.93)*s,z=1.38+t*.33+j*1.05,y=.41+t*.18-j*.23;
          hull(x,[[z-.86,.018,y,.014],[z-.15,.205,y,.17],[z+.32,.168,y,.126],[z+.65,.104,y,.09]],alloys);
          hull(x,[[z+.65,.102,y,.091],[z+1.15,.004,y,.003]],[light],1);
          for(const d of sides){
            plate(edge,[[x,y,z-.44],[x+d*.79,y+.14,z+.41],[x+d*.59,y+.08,z+.62],[x,y,z+.22]],.062,base);
            face(light,[[x+d*.18,y+.075,z-.33],[x+d*.83,y+.17,z+.44],[x+d*.6,y+.153,z+.38]],1);
          }
          box(light,x,y+.159,z-.083,.095,.041,.45,1);
        }
      }
    }
  });
}
export function makeFittings(object){
  const geometry=[];
  return function fitShip(ship,gear,time){
    // Loadouts are immutable snapshots. A seat change is the only live swap.
    if(ship.loadout!==gear){
      const models=ship.fittings??=[];
      for(let i=0;i<models.length;i++)if(models[i])models[i].visible=false;
      const skin=ship.skin.uniforms.dye.value;
      if(gear?.[3])skin.set(part(gear[3]).color).convertLinearToSRGB();else skin.setRGB(0,0,0);
      const tint=part(gear?.[1])?.color||ship.stockJet;
      for(const light of ship.jetLights)light.material.color.set(tint);
      for(const plume of ship.exhaust.children){
        if(plume.isSprite)plume.material.color.set(tint);
        else plume.material.uniforms.tone.value.set(tint).convertLinearToSRGB();
      }
      if(gear)for(const id of gear){
        if(!id || id===gear[3])continue;
        if(!models[id]){
          if(!geometry[id])geometry[id]=hardware(object,part(id));
          const group=geometry[id].clone();ship.add(group);models[id]=group;
        }
        models[id].visible=true;
      }
      ship.loadout=gear;
    }
    if(gear?.[4]){
      const drones=ship.fittings[gear[4]];
      drones.position.set(0,Math.sin(time*2.96)*.19,Math.sin(time*1.94)*.32);
      drones.rotation.z=.04*Math.sin(time*2.53);
    }
  };
}
// The flight sprite has a 512 × 432 viewbox. Attach all parts in the same
// local space as the fighter so that a bank or barrel roll moves the whole kit.
export function flatFittings(c,draw,gear,level,size,t,front){
  if(!gear)return;
  const wing=part(gear[0]),jet=part(gear[1]),gun=part(gear[2]),coat=part(gear[3]),drone=part(gear[4]);
  if(front?!(gun||coat):!(wing||drone||jet))return;
  c.save();
  const unit=size/512,scale=level>=6?.628:level>=3?.77:1;
  c.scale(unit,unit);
  for(const side of sides){
    c.save();c.scale(side,1);
    if(front){
      c.scale(scale,scale);
      if(coat){
        // Overlay the intake cheeks and spine, away from the national flags.
        const shade=c.createLinearGradient(46,0,92,0);shade.addColorStop(0,'#f5f9ff');shade.addColorStop(.38,coat.color);shade.addColorStop(1,'#132345');
        c.fillStyle=shade;c.beginPath();c.moveTo(40,-61);c.bezierCurveTo(67,-83,83,-16,76,37);c.lineTo(46,29);c.closePath();c.fill();
        c.fillStyle=coat.color;c.beginPath();c.moveTo(0,-55);c.lineTo(10,-55);c.lineTo(0,25);c.fill();
      }
      if(gun)for(let j=0;j<gun.tier;j++){
        const x=81+j*13, y=-84-gun.tier*8+j*11;
        c.fillStyle=ink;c.fillRect(x-6,y,12,75);
        c.fillStyle=edge;c.fillRect(x-4,y+2,6,68);
        c.fillStyle=gun.color;c.fillRect(x-4,y-6,8,23);c.fillRect(x-6,y+35,12,5);
      }
    }else{
      if(wing)for(let i=0;i<wing.tier;i++){
        const z=21*i-10;
        c.beginPath();c.moveTo(130,z-12);c.lineTo(228,z+8);c.lineTo(254-i*9,z+31);c.lineTo(175,z+11);c.closePath();
        c.fillStyle=base;c.fill();c.strokeStyle=wing.color;c.lineWidth=5;c.stroke();
      }
      if(drone)for(let j=0;j<(drone.tier===3?2:1);j++)draw('drone30',207-j*61,91+j*27+Math.sin(t*2.64)*9,76+j*3,.095);
      if(jet){
        const x=63*scale,y=91*scale,tail=y+76+jet.tier*21;
        const ramp=c.createLinearGradient(0,y,0,tail);ramp.addColorStop(0,'#fbffff');ramp.addColorStop(.3,jet.color);ramp.addColorStop(1,jet.color+'00');
        c.fillStyle=ramp;c.beginPath();c.moveTo(x-17*scale,y);c.lineTo(x,tail);c.lineTo(x+17*scale,y);c.fill();
      }
    }
    c.restore();
  }
  c.restore();
}
