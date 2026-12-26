// Only public answers cross from the simulation to the class inventory. A round
// never edits the saved loadout in place. Ownership changes in one class transaction.
import { policyFor, loadout, bound, copyPilot, slot, drawParts, deposit, bankPending, newId, addParts } from './fleet.js';
const same=(a,b)=>a?.uid===b?.uid&&a?.no===b?.no;
export function sortieCrew(shelf,refs,rewards,random=Math.random){
  if(!refs?.some(group=>group?.some(Boolean)))return null;
  const entries=[];
  const grid=refs.map((group,side)=>group.map((ref,seat)=>{
    if(!ref)return null;
    const p=bound(shelf,ref);
    if(!p)throw Error('学生档案已变化，请重新选择飞行员。');
    if(entries.some(e=>same(e.ref,ref)))throw Error('不能重复选择同一名学生。');
    const actor={ref,side,seat,ship:loadout(p),pilot:copyPilot(p),attempts:0,correct:0,points:0,damage:0,pool:[],received:[]};
    // Unclaimed gear is banked at the next award, even after an interrupted countdown.
    bankPending(actor.pilot);
    entries.push(actor);
    return actor;
  }));
  return new Crew(shelf,entries,grid,policyFor(rewards),random);
}
export class Crew {
  constructor(shelf,entries,grid,policy,random){
    this.shelf=shelf;this.entries=entries;this.grid=grid;this.policy=policy;this.random=random;
    this.seen=new Set();this.done=false;this.results=null;
    this.totals=grid.map(()=>({points:0,damage:0}));this.offers=new Set();
  }
  current(g,side=0){
    if(g.sortie)return this.grid[0][0];
    return g.pair?this.grid[side]?.[0]:this.grid[g.index]?.[g.student];
  }
  install(g){
    if(g.sortie){
      const ship=this.current(g)?.ship;
      if(ship){g.classKit=ship.gear;g.pilot=ship.craft;g.installRank?.(ship.rank);}
      return;
    }
    for(let i=0;i<g.people.length;i++){
      const member=g.people[i], who=this.current(g,i), ship=who?.ship;
      member.kit=ship?.gear||null;
      member.hero=ship?.craft??member.defaultHero;
      member.baseRank=ship?.rank||1;
      member.rank=Math.max(member.baseRank,member.flightRank||1);
    }
    g.pilot=g.lead.hero;if(g.second)g.partner=g.second.hero;
  }
  // Lock, discuss and reissue do not represent new attempts. All the bookkeeping
  // for a real answer happens at the reveal, never at the first student's tap.
  record(g,ok){
    if(this.done||this.seen.has(g.turn)||g.practice||g.judgment==='show'||g.judgment==='skip')return [];
    this.seen.add(g.turn);
    const choices=[];
    for(let i=0;i<ok.length;i++){
      const e=this.current(g,i),m=g.people?.[i];
      if(m){
        const past=this.totals[m.side];
        if(e){e.points+=m.score-past.points;e.damage+=m.damage-past.damage;}
        past.points=m.score;past.damage=m.damage;
      }
      if(!e)continue;
      e.attempts++;
      if(!ok[i])continue;
      e.correct++;
      if(this.policy.mode==='finish'){
        const loot=drawParts(e.pilot,e.pool,e.correct===1?3:1,this.random);
        if(loot.length){e.pool.push(...loot);e.lootTurn=g.turn;}
      }else{
        const pool=drawParts(e.pilot,[],this.policy.mode==='choose'?3:1,this.random);
        if(pool.length)choices.push({actor:e,pool});
      }
    }
    for(const offer of choices)this.offers.add(offer);
    return choices;
  }
  claim(choices,ids){
    if(this.done||!choices.length||ids.length!==choices.length||new Set(choices).size!==choices.length||choices.some((ch,i)=>!this.offers.has(ch)||!ch.pool.includes(ids[i])))throw Error('所选配件不属于本轮。');
    this.shelf.update(choices.map(ch=>ch.actor.ref),pilots=>{
      for(let i=0;i<pilots.length;i++){
        const p=pilots[i];bankPending(p);
        if(p.owned.includes(ids[i]))throw Error('该配件已入库。');
        addParts(p,[ids[i]],true);
      }
    });
    choices.forEach((c,i)=>{
      this.offers.delete(c);const e=c.actor;
      addParts(e.pilot,[ids[i]],true);e.received.push(ids[i]);
      e.ship=loadout(e.pilot);
    });
  }
  settle(g,abort=false){
    if(this.done)return this.results;
    if(abort || g.aborted){this.done=true;return this.results={pending:[],granted:0,played:0,abort:true};}
    const solo=!!g.sortie, team=g.team, shared=!!g.shared, raid=g.mode==='raid';
    const clear=solo?!!g.defeated:shared&&g.boss.hp===0;
    const win=e=>solo||shared?clear:!!g.winner&&g.members[e.side]?.name===g.winner;
    // In a sprint, a tie at the top does not make the lower groups co-leaders.
    // A tied team gets the draw award, without a win or an exclusive workbench.
    const tiedScore=!solo&&!shared&&!g.winner?Math.max(...g.members.map(p=>p.score)):null;
    const tied=e=>tiedScore!==null&&g.members[e.side].score===tiedScore;
    // A raid awards every bound student on the participating roster. Only actual
    // responders count toward win statistics and compete for the MVP workbench.
    const eligible=this.entries.filter(e=>e.attempts || solo&&clear || raid&&clear);
    const mvp=team&&(!raid||clear)?eligible.filter(e=>e.correct&&win(e)).sort((a,b)=>b.damage-a.damage||b.points-a.points||b.correct-a.correct||a.side-b.side||a.seat-b.seat)[0]:null;
    const results={pending:[],granted:0,played:eligible.length,mvp};
    this.shelf.update(eligible.map(e=>e.ref),pilots=>{
      for(let i=0;i<pilots.length;i++){
        const p=pilots[i],e=eligible[i],won=win(e),leader=team?e===mvp:won;
        bankPending(p);
        p.total+=e.attempts;p.correct+=e.correct;
        if(e.attempts||solo){p.played++;if(won)p.wins++;}
        const auto=(ids)=>{addParts(p,ids);results.granted+=ids.length;};
        if(raid&&clear){
          const blind=drawParts(p,e===mvp?e.pool:[],1,this.random);
          if(blind.length)auto(blind);
          else if(e!==mvp || e.pool.length>this.policy.count)auto(drawParts(p,[],1,this.random));
        }
        const finish=this.policy.mode==='finish';
        if(leader&&(finish||raid)&&(!team||e.correct||solo)){
          const pool=e.pool.filter(id=>!p.owned.includes(id));
          if(solo&&clear || !pool.length&&raid)pool.push(...drawParts(p,pool,3,this.random));
          const limit=Math.min(pool.length,this.policy.count,e.correct+Number(solo&&clear));
          if(limit>0){
            p.pending={id:newId(),pool,limit};
            results.pending.push({ref:e.ref,id:p.pending.id,side:e.side,seat:e.seat});
            results.granted+=limit;
          }
        }else if(!finish && solo&&clear){
          auto(drawParts(p,[],1,this.random));
        }else if(finish&&e.correct&&(!raid||!clear)&&(won||solo||tied(e)||this.policy.floor)){
          auto(e.pool.slice(0,1));
        }
        results.granted+=e.received.length;
      }
    });
    this.done=true;this.results=results;
    return results;
  }
}
export function finishCrate(shelf,ref,id,selected,wear){
  shelf.update([ref],([p])=>deposit(p,id,selected,wear));
}
// Replace a duplicate mount in the preview without changing the original aircraft.
export function previewCrate(p,ids){
  const draft=copyPilot(p);for(const id of ids)draft.gear[slot(id)]=id;
  return loadout(draft);
}
