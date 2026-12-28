import { advancePatrol, launchStrike, cruiseReading } from './patrol.js';
import { laneState, advanceLane, takeLane, aimLane, restoreAim, beginReading, endReading, approachQuestion } from './lanes.js';
import { makeQuestion, canonical, selectedValue, kindOf, canFly, promptKey } from './questions.js';
import { timingFor } from './timing.js';
// Shared-screen sorties. Both pilots lock answers before either side sees the result.
import { seedRandom, scoreAnswer, skipReasons } from './lesson.js';
import { compact, formLevel } from './flight.js';
const liveShot = (s) => !s.dead && s.z < 1,
  liveFoe = (e) => e.z > 0 && e.hp > 0,
  liveHazard = (h) => h.t > -0.16;
const cap = (x, a, b) => Math.min(b, Math.max(a, x));
export const modes = {
  duel: ['双人空战', '两人同屏，答题发射导弹，击落对手或比拼总分。', 'VS'],
  coop: ['双人合作', '合力击沉母舰，连携大招可以救援队友。', 'CO-OP'],
  relay: ['班级争霸', '各队轮流答题，等量题目，按总分排位。', 'TEAM'],
  raid: ['世界母舰', '全班接力破盾，共享战果，轮流打击核心。', 'RAID'],
  expedition: ['星际远征', '六座前哨逐关解锁，收集十八枚勋星。', 'MAP'],
  survival: ['极限生存', '每 22 秒三选一，敌人逐波增强。', 'ENDLESS'],
};
export function shuffle(a, random = Math.random) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; --i) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function canSplitDuel(bank) {
  const first = bank.length && promptKey(bank[0]);
  return bank.some(q => promptKey(q) !== first);
}
function duelRounds(bank, original, random) {
  const groups = new Map(), seen = new Set();
  const type = q => kindOf(q.row) + (original ? q.row.slice(1,5).filter(Boolean).length : '');
  for (const q of shuffle(bank, random)) {
    const key = promptKey(q);
    if (seen.has(key)) continue;
    seen.add(key);
    const group = type(q);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(q);
  }
  // Prefer pairs of the same type and option count. Draw every prompt once
  // across the two seats before reusing any, then give both seats a full turn.
  const pairs = [], singles = [];
  for (const items of groups.values()) {
    if (items.length % 2) singles.push(items.pop());
    while (items.length) pairs.push([items.pop(), items.pop()]);
  }
  while (singles.length > 1) pairs.push([singles.pop(), singles.pop()]);
  const first = shuffle(pairs,random), second = first.map(([a,b])=>[b,a]);
  if (!singles.length) return first.concat(second);
  // With an odd deck, rotate a single trio instead of breaking every pair
  // on the return leg. Each pilot still sees each prompt exactly once.
  const extra = singles[0];
  let index = first.findIndex(([a])=>type(a)===type(extra));
  if (index<0) index=Math.max(0,first.findIndex(([a,b])=>type(a)!==type(b)));
  const [a,b]=first[index];
  second[index]=[b,extra];
  return first.concat([[extra,a]],second);
}
export function teamNames(text) {
  return Array.from(
    new Set(
      text
        .split(/[\n,，、]/)
        .map((x) => x.trim().slice(0, 12))
        .filter(Boolean),
    ),
  ).slice(0, 12);
}
export function choices(q, original = false, random = Math.random) {
  return makeQuestion(q,original,random);
}
const member = (name, x, i) => ({
  name,
  x,
  goal: x,
  hp: 100,
  score: 0,
  energy: 35,
  answer: null,
  correct: 0,
  streak: 0,
  kills: 0,
  tilt: 0,
  dive: 0,
  roll: 0,
  fire: 0.1,
  safe: 0,
  boost: 0,
  shots: 0,
  wing: 0,
  side: i,
  skill: -10,
  damage: 0,
  attempts: 0,
  rank: 1,
});
export class Squad {
  constructor({
    mode,
    auto = false,
    bank,
    names,
    groups = null,
    lesson = null,
    original = false,
    different = false,
    answerMode = 'choice',
    readPause,
    zone = 0,
    pilot = 0,
    partner = (pilot + 1) % 3,
    delay = 12,
    timing,
    rounds = 6,
    signal = () => {},
  }) {
    if (!bank?.length) throw Error('此模式需要题库');
    this.mode = mode;
    this.auto = auto === true;
    this.sceneTime = 0;
    this.motionScale=1;
    this.recovery=this.readFocus=0;
    this.attack = null;
    this.rescue = null;
    this.signal = signal;
    this.groups = groups;
    this.original = original;
    this.log = [];
    this.bank = bank;
    this.deck = [];
    this.different = mode === 'duel' && different === true && canSplitDuel(bank);
    this.partnerQuestion = null;
    this.delay = delay;
    this.pair = mode === 'duel' || mode === 'coop';
    this.team = !this.pair;
    this.answerMode = this.pair && answerMode === 'fly' ? 'fly' : 'choice';
    this.readPause = this.pair ? readPause !== false : !this.auto;
    this.lesson = this.team ? lesson : null;
    this.timing = this.lesson ? timingFor('lesson', lesson.timing) : timingFor(this.pair ? 'pair' : 'team', timing);
    this.random = this.lesson ? seedRandom(lesson.seed) : Math.random;
    this.records = [];
    this.lessonTime = 0;
    this.lecture = !!this.lesson?.lecture;
    this.concealed = !!this.lesson?.concealed;
    this.awaiting = this.practice = this.discussing = false;
    this.defeatedAt = null;
    this.shared = mode === 'coop' || mode === 'raid';
    this.members = names.map((name, i) => member(name, this.pair ? (i ? 0.48 : -0.48) : 0, i));
    // Relay has only one active pilot per team. Keep each view stable across ticks.
    this.rotations = this.team ? this.members.map((p) => [p]) : null;
    this.index = 0;
    this.pilot = pilot;
    this.partner = partner === pilot ? (pilot + 1) % 3 : partner;
    for (const p of this.members) {
      p.defaultHero = p.hero = this.team ? this.pilot : p.side ? this.partner : this.pilot;
      p.baseRank=p.flightRank=1;
      p.split = 0;
    }
    this.zone = zone;
    this.turn = 0;
    this.total = this.team ? rounds * names.length : rounds;
    this.stats = { wing: 0 };
    this.errors = [];
    this.time =
      this.t =
      this.road =
      this.points =
      this.kills =
      this.cash =
      this.correct =
      this.answered =
      this.pulseFlash =
      this.streak =
      this.over =
      this.defeated =
      this.freeze =
      this.gap =
      this.sync =
        0;
    this.state = 'run';
    this.wait = this.timing.first;
    this.shots = [];
    this.orbs = [];
    this.hazards = [];
    this.foes = [];
    this.nextWave = 0.05;
    this.warn = 1.3;
    this.id = 0;
    this.stage = 1;
    this.beam = 0;
    this.finished = false;
    this.result = '';
    this.winner = '';
    this.toast = '';
    this.noteTime = 0;
    this.boss = null;
    if (this.shared) {
      const armor = ({ gentle: 72, standard: 95, expert: 116 })[this.lesson?.level] || 95;
      const max = mode === 'raid' ? Math.round(this.total * armor) : Math.round(this.total * (this.auto ? 155 : 235));
      this.boss = { x: 0, z: this.auto && this.pair ? .24 : .66, hp: max, max, flash: 0, phase: 0, kind: 'boss', id: -1, attacks: 0 };
    }
  }
  get waitingToAsk() {
    return this.state === 'run' && !!this.timing.manual && this.wait <= 0;
  }
  get student() {
    if (!this.groups) return 0;
    const turn = this.state === 'run' ? this.turn : Math.max(0, this.turn - 1);
    return Math.floor(turn / this.members.length) % this.groups[this.index].length;
  }
  // A turn slot is zero based. Both the live call and the preview must follow the
  // sizes of their own groups, including a shorter group returning to seat one.
  labelAt(slot) {
    const index = slot % this.members.length;
    const label = this.concealed ? `第${index+1}组` : this.members[index].name;
    if (!this.groups) return label;
    const student = Math.floor(slot / this.members.length) % this.groups[index].length;
    return label + ' · ' + (this.concealed ? `${student+1}号` : this.groups[index][student]);
  }
  get activeName() {
    if (this.pair) return this.lead.name;
    return this.labelAt(this.state === 'run' ? this.turn : Math.max(0, this.turn - 1));
  }
  get nextName() {
    const slot = this.turn + Number(this.state === 'run');
    return slot < this.total ? this.labelAt(slot) : '';
  }
  get canDiscuss() {
    return !!this.lesson && !this.finished && (this.state === 'question' && !this.awaiting || this.state === 'reveal' && !this.lecture);
  }
  get lead() {
    return this.members[this.index];
  }
  get second() {
    return this.pair ? this.members[1] : null;
  }
  get people() {
    return this.pair ? this.members : this.rotations[this.index];
  }
  get x() {
    return this.lead.x;
  }
  get tilt() {
    return this.lead.tilt;
  }
  get safe() {
    return this.lead.safe;
  }
  get level() {
    return this.lead.rank;
  }
  note(msg) {
    this.toast = msg;
    this.noteTime = 1.45;
  }
  move(i, x) {
    if (this.auto || this.state !== 'run' || this.team) return;
    let p = this.members[i];
    if (p?.hp) p.goal = cap(x, i ? 0.14 : -0.91, i ? 0.91 : -0.14);
  }
  award(p, d) {
    p.score += d;
    this.points += d;
  }
  hit(p, n) {
    if (!p.hp || p.safe > 0) return;
    p.hp = Math.max(0, p.hp - n);
    p.safe = p.hp ? 1.15 : 0;
    if (!p.hp) {
      p.goal = p.x;
      p.tilt = p.boost = p.split = 0;
      p.skill = -10;
    }
    this.signal('impact', p);
  }
  strike(p, damage) {
    let b = this.boss;
    if (!b || b.hp <= 0) return;
    const actual = Math.min(b.hp, damage);
    b.hp -= actual;
    b.flash = 0.07;
    p.damage += actual;
    const phase = b.hp / b.max < 0.3 ? 2 : b.hp / b.max < 0.64 ? 1 : 0;
    if (phase > b.phase) {
      b.phase = phase;
      this.signal('boom', { x: b.x + 0.25, z: b.z, kind: 'tank' });
    }
    if (!b.hp) {
      this.signal('boom', b);
      if(this.auto){b.downTurn=this.turn;b.downAt=this.sceneTime;}
      this.defeated = 1;
      this.defeatedAt = this.lessonTime;
      this.cash += 35;
      this.hazards = [];
    }
  }
  cast(i) {
    if (this.auto || !this.pair || this.state !== 'run') return false;
    const p = this.members[i],
      other = this.members[1 - i];
    if (!p || p.energy < 100 || !p.hp) return false;
    p.energy = 0;
    p.skill = this.t;
    p.safe = 1.5;
    p.boost = 3;
    if (p.hero === 1) p.split = 4;
    if (p.hero === 2) {
      p.hp = Math.min(100, p.hp + 8);
      p.safe = 2.1;
    }
    this.pulseFlash = 0.66;
    this.burstX = p.x;
    this.signal('pulse', i);
    if (this.mode === 'duel') {
      this.hit(other, [14, 10, 6][p.hero]);
      this.note(p.name + ' · ' + ['烈焰轰击', '棱镜双发', '冰晶修复'][p.hero]);
      this.award(p, 120);
    } else if (other.hp === 0) {
      other.hp = 45;
      other.goal = other.x;
      other.skill = p.skill = -10;
      other.safe = 2.5;
      this.note('战场救援 · 队友重新起飞');
    } else if (this.t - other.skill <= 1.65 + 1e-9) {
      // Include the exact 1.65 second boundary despite floating point rounding.
      this.sync++;
      this.strike(p, 135);
      this.note('双星共鸣 · 合击 135');
      other.skill = p.skill = -10;
      for (const a of this.members) a.hp = Math.min(100, a.hp + 18);
    } else {
      this.strike(p, [78, 52, 46][p.hero]);
      this.note('队友在 1.65 秒内开大，可触发合击');
    }
    if (this.mode === 'duel' ? !other.hp : !this.boss.hp) this.conclude();
    return true;
  }
  questionFor(side) {
    return side === 1 && this.different ? this.partnerQuestion : this.q;
  }
  get canChangeQuestion() {
    return !this.lesson && !this.finished && this.state==='question' && this.left>0 &&
      this.people.every(p=>p.answer===null && !(p.lane?.locked>=0)) && canSplitDuel(this.bank);
  }
  changeQuestion() {
    if (!this.canChangeQuestion) return false;
    this.question(true);
    return true;
  }
  question(replacing=false) {
    if (this.different) {
      if (!this.deck.length) {
        const rounds = duelRounds(this.bank, this.original, this.random);
        // At a reshuffle, avoid a repeat on either seat, even with two cards.
        const left = this.last && promptKey(this.last), right = this.partnerQuestion && promptKey(this.partnerQuestion.q);
        const at = rounds.findIndex(([a,b])=>promptKey(a)!==left && promptKey(b)!==right);
        this.deck = rounds.slice(at).concat(rounds.slice(0,at)).reverse();
      }
      const [red,blue] = this.deck.pop();
      this.last = red;
      this.partnerQuestion = choices(blue, this.original, this.random);
    } else {
      if (replacing) {
        const old=promptKey(this.last);
        this.deck=this.deck.filter(q=>promptKey(q)!==old);
        if (!this.deck.length) this.deck=shuffle(this.bank.filter(q=>promptKey(q)!==old),this.random);
      } else if (!this.deck.length) this.deck = shuffle(this.bank, this.random);
      if (this.deck.length > 1 && this.deck.at(-1) === this.last) this.deck.unshift(this.deck.pop());
      this.last = this.deck.pop();
    }
    this.attack = null;
    this.rescue = null;
    this.answerSync = false;
    this.q = choices(this.last, this.original, this.random);
    this.discussing = this.practice = this.awaiting = this.reissued = false;
    this.judgment = '';
    // Compare the last completed cycle. Later groups should never receive help just for going last.
    if (this.lesson?.assist && !this.index) this.roundScores = this.members.map(p => p.score);
    this.assisted = !!(this.lesson?.assist && this.delay < 120 && this.turn >= this.members.length &&
      this.roundScores[this.index] < Math.max(...this.roundScores));
    this.extraTime = this.assisted ? Math.min(5, 120 - this.delay) : 0;
    this.limit = this.left = this.delay + this.extraTime;
    this.spent = 0;
    this.state = 'question';
    if(this.pair)beginReading(this);
    if (!replacing) this.turn++;
    this.hazards = [];
    for (const [i,p] of this.people.entries()) {
      p.answer = null;
      if (!this.pair) continue;
      const card = this.questionFor(i);
      p.goal = p.x;
      p.tilt = p.dive = p.roll = 0;
      p.lane = this.answerMode === 'fly' && p.hp > 0 && canFly(card.q.row)
        ? laneState(card, this.limit, i, this.readPause) : null;
    }
    this.signal('ask');
  }
  record(status, points = 0, reason = '') {
    if (!this.team) return;
    const graded = !this.practice && ['right', 'wrong', 'timeout'].includes(status);
    this.judgment = status;
    this.records.push({ turn: this.turn, team: this.index, student: this.student,
      topic: this.q.q.name, row: this.q.q.row, choices: this.q.list, choice: selectedValue(this.q,this.lead.answer),
      ...(this.q.typed ? {response:this.lead.answer} : {}),
      seconds: this.spent, limit: this.limit, status, points, reason: reason || (this.reissued ? '已重发' : ''),
      practice: this.practice, graded, at: this.lessonTime, hp: this.boss?.hp });
  }
  // No refunds after a reveal. A second attempt is instructional and cannot affect standings.
  control(action, reason = '') {
    if (!this.lesson || this.finished) return false;
    if (action === 'discuss') {
      if (!this.canDiscuss) return false;
      this.discussing = !this.discussing;
      return true;
    }
    if (action === 'ask' && this.state === 'run') { this.question(); return true; }
    if (action === 'manual') { this.timing.manual = !this.timing.manual; return true; }
    if (action === 'lecture') {
      this.lecture = !this.lecture;
      if (this.state === 'reveal' && this.lecture) this.discussing = false;
      if (!this.lecture && this.awaiting) this.resolve();
      return true;
    }
    if (action === 'conceal') { this.concealed = !this.concealed; return true; }
    if (action === 'next' && this.state === 'reveal') { this.next(); return true; }
    if (action === 'reissue' && (this.state === 'question' || this.state === 'reveal')) {
      if (this.state === 'reveal') this.practice = true;
      this.reissued = true;
      this.discussing = false;
      // Reissuing a locked question grants reading time, never another speed bonus.
      if (this.practice) this.spent = 0;
      this.lead.answer = null;
      this.awaiting = false;
      this.state = 'question';
      this.judgment = '';
      this.left = this.delay + this.extraTime;
      this.limit = this.spent + this.left;
      this.signal('ask');
      return true;
    }
    if (this.state !== 'question') return false;
    if (action === 'plus' || action === 'minus') {
      if (this.awaiting) return false;
      const next = cap(this.left + (action === 'plus' ? 5 : -5), Math.min(this.left, 1), 120);
      if (next === this.left) return false;
      this.left = next;
      this.limit = this.spent + next;
      return true;
    }
    if (action === 'reveal' && (this.awaiting || this.lead.answer !== null)) { this.resolve(); return true; }
    if (action === 'skip' && (!skipReasons.includes(reason) || this.awaiting)) return false;
    if (action !== 'reveal' && action !== 'skip') return false;
    this.discussing = this.awaiting = false;
    this.state = 'reveal';
    this.wait = this.timing.reveal;
    this.record(action === 'skip' ? 'skip' : 'show', 0, reason);
    if (action === 'skip') this.next();
    else this.signal('reveal', [false]);
    return true;
  }
  aimGate(i, x) {
    const p = this.people[i];
    if (this.state === 'question' && p?.lane) aimLane(p, x);
  }
  cancelGate(i, previous) {
    const p = this.people[i];
    if (this.state === 'question' && p?.lane) restoreAim(p, previous);
  }
  choose(i, value) {
    if (this.state !== 'question' || this.discussing || this.awaiting ||
      !Number.isInteger(i) || (!this.pair && i !== 0)) return false;
    const p = this.people[i];
    if (!p || p.answer !== null || (this.pair && !this.left)) return false;
    const answer = canonical(this.questionFor(i),value);
    if (answer===null) return false;
    if (p.lane) return takeLane(p,answer);
    p.answer=answer;
    if (this.lesson && this.lecture) { this.awaiting = true; return true; }
    if (this.people.every((p) => p.answer !== null)) this.resolve();
    return true;
  }
  resolve() {
    if (this.state !== 'question' || this.discussing) return;
    this.state = 'reveal';
    if (this.pair) {
      endReading(this);
      for (const p of this.people) p.lane = null;
    }
    this.wait = this.timing.reveal;
    this.awaiting = false;
    if (this.practice) {
      const correct = this.lead.answer === this.q.right;
      this.record(correct ? 'right' : this.lead.answer === null ? 'timeout' : 'wrong');
      this.signal('reveal', [correct]);
      return;
    }
    this.answered += this.people.length;
    const live = this.people;
    const ok = live.map((p,i) => p.answer === this.questionFor(i).right);
    for (const [i, p] of live.entries()) {
      const before = p.score;
      p.attempts++;
      if (this.groups)
        this.log.push([this.turn, this.activeName, ok[i] ? '答对' : p.answer === null ? '超时' : '答错']);
      if (ok[i]) {
        p.streak++;
        p.correct++;
        this.correct++;
        this.cash += 4;
        p.flightRank=formLevel(2 * p.correct + Math.floor(p.kills / 5));
        p.rank=Math.max(p.baseRank,p.flightRank);
        this.award(p, this.lesson ? scoreAnswer(this.lesson, this.spent, this.delay, p.streak)
          : 600 + (this.team ? 0 : Math.min(3, p.streak - 1) * 60));
        // Grounded pilots still answer and earn credit. A rescue is required for combat rewards.
        if (p.hp) {
          p.energy = Math.min(100, p.energy + 29);
          p.boost = 2.5;
          if (this.shared) this.strike(p, this.team ? 130 : 84);
          if (this.mode === 'coop') p.hp = Math.min(100, p.hp + 16);
        }
      } else {
        p.streak = 0;
        this.errors.push({
          row: this.questionFor(i).q.row,
          who: this.groups ? this.activeName : p.name,
          choice: selectedValue(this.questionFor(i),p.answer) ?? '未作答',
        });
      }
      this.record(ok[i] ? 'right' : p.answer === null ? 'timeout' : 'wrong', p.score - before);
    }
    if (this.mode === 'duel')
      for (let i = 0; i < 2; i++) if (ok[i] && !ok[1 - i]) live[1 - i].hp = Math.max(0, live[1 - i].hp - 19);
    this.answerSync = this.mode === 'coop' && ok.every(Boolean) && live.every((p) => p.hp > 0);
    if (this.answerSync) {
      this.strike(live[0], 33);
      this.strike(live[1], 33);
      this.sync++;
    }
    if(this.auto && this.mode==='coop'){
      // A pilot still on the runway may answer for credit. Only a living ally
      // can launch a rescue. A simultaneous miss cannot revive either pilot.
      for(let i=0;i<2;i++)if(!ok[i] && live[i].hp)live[i].hp=Math.max(0,live[i].hp-34);
      for(let i=0;i<2;i++)if(!live[i].hp && live[1-i].hp && ok[1-i]){
        live[i].hp=45;
        this.rescue=i;
      }
    }
    launchStrike(this,ok);
    this.signal('reveal', ok);
  }
  conclude(aborted = false) {
    if (this.finished) return;
    if (aborted && this.team && this.state === 'question') this.record('abort', 0, '提前返航');
    this.discussing = false;
    this.finished = true;
    this.state = 'end';
    this.aborted = aborted;
    if (aborted) this.result = '提前返航';
    else if (this.shared) this.result = this.boss.hp === 0 ? '母舰击破 · 全队胜利' : '母舰撤离 · 再接再厉';
    else {
      const value = (p) => (this.pair ? (p.hp > 0 ? 1e6 : 0) + p.score : p.score);
      const max = Math.max(...this.members.map(value)),
        best = this.members.filter((p) => value(p) === max);
      this.winner = best.length === 1 ? best[0].name : '';
      this.result =
        best.length === this.members.length
          ? '势均力敌 · 平局'
          : best.length > 1
            ? '并列第一 · ' + best.map((p) => p.name).join('、')
            : this.winner + ' 获胜';
    }
    this.signal('report');
  }
  next() {
    if (this.state !== 'reveal') return;
    if (
      this.turn >= this.total ||
      (this.mode === 'duel' && this.people.some((p) => !p.hp)) ||
      (this.mode === 'coop' && (!this.boss.hp || this.auto && this.people.every(p=>!p.hp)))
    )
      return this.conclude();
    if (this.team) {
      this.index = (this.index + 1) % this.members.length;
      this.foes = [];
      this.shots = [];
      this.nextWave = this.t;
    }
    this.state = 'run';
    if(this.team)this.attack=null;
    this.wait = this.timing.gap;
    this.practice = this.awaiting = this.discussing = false;
    if (!this.auto && this.mode === 'duel') {
      const winners = this.members.filter((p,i) => p.answer === this.questionFor(i).right);
      if (winners.length === 1) {
        const attacker = winners[0];
        this.rivalShot = { x: attacker.x, z: 0.02, side: attacker.side, life: 0.52 };
        this.note(attacker.name + ' · 追击命中  −19');
      }
    }
    this.warn = this.t + 0.5;
    for (const p of this.people) {
      if (p.hp) p.safe = Math.max(p.safe, 0.45);
      p.goal = p.x;
    }
    this.signal('resume');
  }
  // Step only the physical part of a classroom frame. Once a question opens,
  // let the browser display it before any of the answer clock can be used.
  advanceLessonFrame(dt, dirs) {
    if (this.state === 'question') { this.tick(dt, dirs); return; }
    const n = Math.max(1, Math.ceil(dt * 75));
    for (let i = 0; i < n; i++) {
      this.tick(dt / n, dirs);
      if (this.state === 'question' || this.finished || this.waitingToAsk) break;
    }
  }
  tick(dt, dirs = [0, 0]) {
    if (this.finished) return;
    if (this.discussing || this.waitingToAsk) return;
    this.noteTime = Math.max(0, this.noteTime - dt);
    if (this.state !== 'run' && this.pulseFlash > 0) this.pulseFlash = Math.max(0, this.pulseFlash - dt);
    if (this.state === 'question') {
      if (this.awaiting) return;
      const committed = this.pair && this.people.every(p=>p.answer!==null || p.lane?.locked>=0);
      const step = committed ? 0 : this.left - dt < 1e-9 ? this.left : Math.min(dt, this.left);
      if (!this.readPause) {
        if (this.auto) advancePatrol(this,this.pair ? dt : step);
        else cruiseReading(this,dt);
      }
      // Both crossings share the question clock. Finishing one cannot reveal
      // the solution, consume the other pilot's time or move their plane.
      if (this.pair) for (const p of this.people) {
        if (p.lane) advanceLane(p,p.lane.locked>=0 ? dt : step,answer=>{
          p.answer = answer;
          p.lane = null;
        },this.readPause);
      }
      this.spent += step;
      if (!this.practice) this.lessonTime += step;
      this.left = Math.max(0, this.left - step);
      // A locked gate can finish after the deadline. Unanswered seats cannot
      // borrow that time, and the solution stays hidden until the crossing ends.
      const crossing = this.pair && this.people.some(p=>p.lane?.locked>=0);
      if ((!this.left && !crossing) || (this.pair && this.people.every(p=>p.answer!==null))) {
        if (this.lesson && this.lecture) this.awaiting = true;
        else this.resolve();
      }
      return;
    }
    if (this.state === 'reveal') {
      if (this.lecture) return;
      if(this.pair)approachQuestion(this,dt, this.turn<this.total ? this.wait+this.timing.gap : Infinity);
      if(this.auto)advancePatrol(this,dt);
      this.wait -= dt;
      if (this.wait <= 0) this.next();
      return;
    }
    // Clamp the last flight substep to the exact configured time. Do not bill
    // a classroom for rounding at the frame boundary or a manual hold.
    if (this.wait <= 0) { this.question(); return; }
    if ((this.lesson || this.auto) && this.wait - dt < 1e-9) dt = this.wait;
    this.t += dt;
    this.lessonTime += dt;
    this.wait -= dt;
    if(this.pair)approachQuestion(this,dt,this.wait);
    if(this.auto){
      advancePatrol(this,dt);
      if(this.wait<=0 && !this.timing.manual)this.question();
      return;
    }
    const forward=dt*this.motionScale;
    this.time += forward;
    this.road += forward * 0.38;
    this.pulseFlash = Math.max(0, this.pulseFlash - dt);
    const ps = this.people;
    if (this.rivalShot) {
      const e = this.rivalShot;
      e.life -= dt;
      const f = 1 - Math.max(0, e.life / 0.52);
      const rival = ps[1 - e.side];
      const x = e.x * (1 - f) + rival.x * f,
        z = 0.02 + Math.sin(Math.PI * f) * 0.16;
      if (e.life <= 0) {
        this.signal('boom', { x: rival.x, z: 0, kind: 'tank' });
        this.rivalShot = null;
      } else {
        e.place = { x, z, dx: (rival.x - e.x) * 0.9, type: 2 };
      }
    }
    if (this.boss) {
      const b = this.boss;
      b.x = Math.sin(this.time * 1.41) * 0.21;
      b.flash = Math.max(0, b.flash - dt);
    }
    if (this.pair && this.t >= this.warn && this.wait > 1.65) {
      this.warn = this.t + 3.2;
      this.hazards = ps.map((p) => ({
        x: cap(p.x, p.side ? 0.31 : -0.77, p.side ? 0.77 : -0.31),
        r: 0.18,
        t: 1.52,
        life: 1.52,
      }));
      this.signal('warning');
    }
    if (this.t >= this.nextWave) {
      this.nextWave = this.t + 1.85;
      const offset = Math.sin(this.id * 3.95) * 0.15;
      for (const p of ps) {
        let x = this.pair ? (p.side ? 1 : -1) * (0.5 + offset) : offset;
        this.foes.push({ x, home: x, z: 0.95, id: ++this.id, hp: 2, kind: 'fly', seed: this.id, flash: 0 });
      }
    }
    for (let [i, p] of ps.entries()) {
      if (!p.hp) continue;
      p.safe = Math.max(0, p.safe - dt);
      p.boost = Math.max(0, p.boost - dt);
      p.split = Math.max(0, p.split - dt);
      p.energy = Math.min(100, p.energy + dt * 3.1);
      if (dirs[i]) this.move(i, p.goal + dirs[i] * dt * 2.4);
      if (this.team) p.goal = Math.sin(this.t * 1.37) * 0.27;
      let vx = (p.goal - p.x) * 12;
      p.x += vx * dt;
      p.tilt += (cap(vx * 0.45, -1, 1)*(1-this.readFocus) - p.tilt) * dt * 9;
      if ((p.fire -= forward) <= 0) {
        p.fire = p.boost ? 0.135 : 0.248;
        let target = this.foes.find((e) => e.hp > 0 && e.z > 0.08 && Math.abs(e.x - p.x) < 0.34);
        if (!target && this.boss?.hp > 0) target = this.boss;
        this.shots.push({
          x: p.x,
          z: 0.04,
          dx: target ? (target.x - p.x) / Math.max(0.1, target.z) : 0,
          type: i ? 1 : 0,
          tag: target,
          owner: p,
        });
        if (p.split) {
          const round = this.shots.at(-1);
          round.x -= 0.048;
          this.shots.push({ ...round, x: round.x + 0.096, crit: true });
        }
        p.shots++;
        if (!i) this.signal('fire');
      }
    }
    for (const s of this.shots) {
      // A pilot that has crashed cannot keep firing a projectile already in flight.
      if (!s.owner?.hp) {
        s.dead = true;
        continue;
      }
      const e = s.tag;
      const d = forward * 2.7;
      s.z += d;
      s.x += s.dx * d;
      if (!e || e.hp <= 0 || s.z < e.z - 0.035) continue;
      s.dead = true;
      if (e.kind === 'boss') {
        if (this.mode === 'coop') this.strike(s.owner, 1);
        continue;
      }
      e.flash = 0.06;
      e.hp--;
      if (e.hp <= 0) {
        this.signal('boom', e);
        s.owner.kills++;
        this.kills++;
        if (this.pair) this.award(s.owner, 40);
      }
    }
    compact(this.shots, liveShot);
    for (const e of this.foes) {
      e.flash = Math.max(0, e.flash - dt);
      e.z -= forward * 0.285;
    }
    compact(this.foes, liveFoe);
    for (const h of this.hazards) {
      h.t -= dt;
      if (h.t <= 0 && !h.done) {
        h.done = true;
        for (const p of ps) if (Math.abs(h.x - p.x) <= h.r) this.hit(p, this.mode === 'coop' ? 22 : 9);
      }
    }
    compact(this.hazards, liveHazard);
    if (
      (this.mode === 'duel' && ps.some((p) => !p.hp)) ||
      (this.mode === 'coop' && (!this.boss.hp || ps.every((p) => !p.hp)))
    )
      return this.conclude();
    if (this.wait <= 0 && !this.timing.manual) this.question();
  }
}
