import { canonical } from './questions.js';
// A checkpoint is a deliberate file download. No storage access, no DOM, no rendering state.
// Rebuild scores, teams, boss damage and the random deck from actions, never from file totals.
import { Squad } from './squad.js';
import { packLesson, unpackLesson, skipReasons } from './lesson.js';
export const checkpointFormat = 'nova.class-progress';
const limit = 4096;
const reject = () => { throw Error('课堂进度不完整或与题库不一致，请重新选择备份。'); };
function check(condition) { if (!condition) reject(); }
function bounded(n, max, min = 0) { return Number.isFinite(n) && n >= min && n <= max; }
const whole = (n, max) => Number.isInteger(n) && bounded(n,max);
const validTime = t => bounded(t,86400*7);
export function checkpoint(s, profile, named = false) {
  if (!s.lesson || s.finished || s.records.length>limit || !validTime(s.lessonTime)) throw Error('当前进度无法备份，请先结课导出成绩。');
  const current = s.state==='question' ? {
    left:s.left, limit:s.limit, spent:s.spent, choice:s.lead.answer, practice:s.practice,
    reissued:s.reissued, awaiting:s.awaiting,
  } : { wait:s.wait };
  const data = {
    format:checkpointFormat,version:1, named:!!named,
    lesson:JSON.parse(packLesson(profile,true,named)),
    sizes:s.groups?.map(g=>g.length) ?? null,
    state:s.state, turn:s.turn, current, lecture:s.lecture, concealed:s.concealed,
    manual:s.timing.manual, discussing:s.discussing,
    clock:s.lessonTime, auto:!!s.auto, pilot:s.pilot, kills:s.members.map(v=>v.kills), ranks:s.members.map(v=>v.rank),
    actions:s.records.map(r=>({turn:r.turn,practice:r.practice,result:r.status,seconds:r.seconds,
      limit:r.limit,at:r.at,reason:r.reason,option:r.choice==null?null:r.response??r.choices.indexOf(r.choice)})),
  };
  return JSON.stringify(data);
}
function choice(s, option) {
  check(option === null || canonical(s.q,option)===option);
  return option;
}
function enter(s, practice) {
  check(typeof practice==='boolean' && !s.finished);
  if (practice) check(s.state==='reveal' && s.control('reissue'));
  else {
    if (s.state==='reveal') s.next();
    check(s.state==='run' && s.turn<s.total);
    s.question();
  }
}
function apply(s, a) {
  check(a && typeof a==='object' && validTime(a.at) && a.at>=s.lessonTime && validTime(a.seconds));
  check(validTime(a.limit) && bounded(a.limit-a.seconds,120.000001,-.000001));
  check(a.practice || a.seconds<=a.at-s.lessonTime+.0001);
  enter(s,a.practice);
  check(a.turn===s.turn);
  s.lessonTime=a.at; s.spent=a.seconds; s.limit=a.limit; s.left=Math.max(0,a.limit-a.seconds);
  s.lead.answer=choice(s,a.option);
  s.reissued=a.reason==='已重发';
  check(a.reason==='' || s.reissued || a.result==='skip' && skipReasons.includes(a.reason));
  if(a.result==='show' || a.result==='skip') {
    check(a.option===null && s.control(a.result==='show'?'reveal':'skip',a.reason));
  } else {
    check(a.result===(a.option===null?'timeout':a.option===s.q.right?'right':'wrong'));
    if (a.option===null) check(s.left<.0001);
    s.resolve();
  }
}
export function resumeCheckpoint(data, banks, collect) {
  check(data?.format===checkpointFormat && data.version===1 && typeof data.named==='boolean');
  check(Array.isArray(data.actions) && data.actions.length<=limit && whole(data.pilot,2));
  check(data.named || data.lesson && !data.lesson.groups && !data.lesson.names);
  const profile = unpackLesson(JSON.stringify(data.lesson),banks.length);
  const plan = profile.plan;
  check(data.manual === undefined || typeof data.manual === 'boolean');
  check(!profile.needsBank && typeof data.lecture==='boolean' && typeof data.concealed==='boolean');
  if (data.sizes!==null) {
    check(Array.isArray(data.sizes) && data.sizes.length===plan.teams && data.sizes.every(n=>whole(n,240) && n>0));
    check(data.sizes.reduce((a,b)=>a+b,0)<=240);
    if (data.named) check(profile.groups && profile.groups.every((g,i)=>g.length===data.sizes[i]));
    else profile.groups=data.sizes.map((n,i)=>Array.from({length:n},(_,j)=>`${i+1}组-${j+1}号`));
  } else check(profile.groups===null);
  if (!data.named) plan.concealed=true;
  const bank=collect(profile);
  check(data.auto === undefined || typeof data.auto==='boolean');
  const s=new Squad({...plan,auto:data.auto===true,names:profile.names,groups:profile.groups,lesson:plan,bank,pilot:data.pilot});
  s.lecture=true;
  for (const a of data.actions)apply(s,a);
  const c=data.current;
  check(c && validTime(data.clock) && data.clock>=s.lessonTime);
  if (data.state==='question') {
    enter(s,c.practice);
    check(validTime(c.spent) && validTime(c.limit) && bounded(c.left,120) && Math.abs(c.limit-c.spent-c.left)<.0001);
    check(typeof c.awaiting==='boolean' && typeof c.reissued==='boolean');
    check(c.awaiting===!!(data.lecture && (c.choice!==null || !c.left)));
    check(c.awaiting || c.choice===null && c.left>0);
    check(c.practice || c.spent<=data.clock-s.lessonTime+.0001);
    s.lead.answer=choice(s,c.choice);s.left=c.left;s.spent=c.spent;s.limit=c.limit;
    s.awaiting=c.awaiting;s.reissued=c.reissued;
  } else {
    if (data.state==='run' && s.state==='reveal')s.next();
    const maxWait = data.state === 'reveal' ? s.timing.reveal : s.turn ? s.timing.gap : s.timing.first;
    check(['run','reveal'].includes(data.state) && bounded(c.wait, maxWait + 1e-7));
    s.wait=c.wait;
  }
  check(!s.finished && s.state===data.state && s.turn===data.turn);
  check(Array.isArray(data.kills) && data.kills.length===plan.teams && data.kills.every(k=>whole(k,5000)));
  check(Array.isArray(data.ranks) && data.ranks.length===plan.teams && data.ranks.every(k=>whole(k,6) && k>=1));
  for (const [i,m] of s.members.entries()) {m.kills=data.kills[i];s.kills+=m.kills;m.rank=data.ranks[i];}
  s.timing.manual = data.manual ?? s.timing.manual;
  s.lessonTime=data.clock;s.lecture=data.lecture;s.concealed=data.named?data.concealed:true;
  check(data.discussing === undefined || typeof data.discussing === 'boolean');
  if (data.discussing) check(s.control('discuss'));
  return {profile,s,named:data.named};
}
