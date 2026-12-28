import { makeQuestion, requiresInput, canonical, selectedValue, canFly, kindOf, promptKey } from './questions.js';
import { cruiseReading } from './patrol.js';
import { aimLane, restoreAim, takeLane, laneState, advanceLane, approachQuestion, beginReading, endReading, readingSpeed } from './lanes.js';
import { answerLimit, timingFor, timingDefaults } from './timing.js';
'use strict';
import { seedRandom } from './lesson.js';
import { codeKeys } from './campaign.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const zones = ['晴湾列岛', '落日航线', '星穹天路'],
  carriers = ['铁甲蝠鲼', '赤潮蜂后', '星核守卫'];
const mods = {
  wing: ['增援', '僚机', '+2', '#04caca', '加入两架僚机，跟随主机攻击。满编后改为强化火力。'],
  power: ['穿甲弹', '威力', '+30%', '#ff9436', '主炮与僚机的基础伤害提高 30%。'],
  speed: ['涡轮', '射速', '+25%', '#547aff', '主炮基础射速提高 25%。'],
  split: ['散射炮', '弹道', '+1', '#ae6afa', '主机每轮多发射一枚炮弹，最多五枚。'],
  shield: ['偏转盾', '护盾', '+2', '#1395e8', '获得两层护盾，每层可以完全抵挡一次伤害。'],
  heal: ['修理包', '机体', '+35', '#0cad71', '恢复 35 点耐久，溢出的修复量可转为一层护盾。'],
  charge: ['蓄能', '能量', '+65%', '#b967ef', '立刻补充 65% 的脉冲能量。'],
  arc: ['电弧链', '连锁', '+1', '#02b4ce', '主炮命中后，电弧会跳向额外的敌机。'],
  rocket: ['追星弹', '飞弹', '+1', '#ea6651', '每隔 1.6 秒发射一轮自动追踪的飞弹。'],
  life: ['装甲改造', '耐久', '+25', '#0ca880', '耐久上限提高 25 并修复 50 点。'],
  pulse: ['日冕核心', '大招', '+1', '#9463d8', '大招强化一级，充能速度提高 25%。'],
  crit: ['灼热弹芯', '暴击', '+15%', '#ff9330', '每发子弹有额外 15% 的机会造成三倍伤害。'],
};
const workshop = [
  ['power', '主炮校准', '开局威力每级提高 10%'],
  ['life', '机身加固', '开局耐久每级增加 15 点'],
  ['charge', '储能电池', '开局能量每级增加 15%'],
  ['wing', '护航编队', '起飞时每级多一架僚机'],
];
function price(i, l) {
  return [35, 30, 25, 80][i] * (l + 1);
}
// Use one formation for both rendering and projectile origins, including at the lane edges.
export function slots(n, x = 0, out = []) {
  // The renderer and the simulation each own a formation. Never expose stale slots.
  const lead = (out[0] ??= [0, 0]);
  lead[0] = x;
  for (let j = 0; j < n; j++) {
    const r = Math.floor(j / 2),
      side = j % 2 ? 1 : -1,
      d = 0.37 + (r % 3) * 0.23,
      point = (out[j + 1] ??= [0, 0]);
    point[0] = x * (0.99 - d) + side * d;
    point[1] = 0.086 + (r % 3) * 0.069 + 0.206 * Math.floor(r / 3);
  }
  out.length = n + 1;
  return out;
}
// Stable order matters for hit priority, signal order and seeded replays.
export function compact(items, keep) {
  let write = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!keep(item)) continue;
    if (write !== i) items[write] = item;
    write++;
  }
  if (write !== items.length) items.length = write;
}
const liveShot = (q) => !q.dead && q.z < 1.13,
  alive = (e) => e.hp > 0,
  inRange = (e) => e.z > -0.14 && e.hp > 0,
  liveOrb = (o) => !o.collected && o.z > -0.16,
  liveHazard = (h) => h.t > -0.3;
function shuffled(items, random) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export { Flight, zones, carriers, mods, workshop, price };
// Find a safe point inside an actual gap, even when two batteries fire together.
export function safeLane(hazards, x) {
  let threatened = false;
  for (const h of hazards) {
    if (!h.done && Math.abs(x - h.x) <= h.r + 0.015) {
      threatened = true;
      break;
    }
  }
  if (!threatened) return null;
  // Scan gaps from left to right. Overlapping blasts advance the left edge without
  // creating a spurious gap. Resolve equal scores in favour of the leftmost lane.
  let start = -0.91, best = 0, score = -Infinity;
  while (start < 0.91) {
    let end = 0.91, after = 0.91;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.done || h.x + h.r <= start || h.x - h.r >= end) continue;
      end = h.x - h.r;
      after = h.x + h.r;
    }
    if (end - start > 0.05) {
      const mid = (start + end) / 2,
        value = end - start - Math.abs(mid - x) * 0.35;
      if (value > score) {
        best = mid;
        score = value;
      }
    }
    start = after;
  }
  return best;
}
export const difficulties = [
  ['新兵', '预警时间延长，受到伤害降低 35%，适合第一次上手。'],
  ['标准', '正常敌机编队、炮击速度和伤害。'],
  ['王牌', '敌人装甲更厚，预警更短。母舰破甲后会封锁航道，击破可额外获得 20 星币。'],
];
export const forms = ['逐日先锋', '双翼截击', '重装猎鹰', '雷暴战机', '星舰破晓', '日冕觉醒'];
export const stages = [
  ['晴湾试飞', '首次出击，学会跟随绿色的航道提示。', 0, '迎战铁甲蝠鲼'],
  ['夕照封锁', '敌方侦察机提速，优先选择散射与僚机。', 1, '敌机提速 24%'],
  ['碎星防线', '穿过密集炮火，开局附带两层护盾。', 2, '高频炮击'],
  ['风暴群岛', '追踪弹满天飞，敌群和母舰装甲更厚。', 0, '重型编队'],
  ['赤潮长夜', '母舰提前进场，能量补给更频繁。', 1, '双倍补给'],
  ['恒星之心', '母舰有三层防御阵列，击碎最后的核心。', 2, '终焉核心'],
];
export const combos = [
  ['蜂群弹幕', 'rocket', 'split', '追星弹 + 散射炮', '每轮追加两枚追踪弹'],
  ['电磁风暴', 'arc', 'wing', '电弧链 + 增援', '僚机可引发连锁电弧'],
  ['日冕光束', 'power', 'speed', '穿甲弹 + 涡轮', '周期发射贯穿激光'],
  ['低温爆破', 'arc', 'rocket', '电弧链 + 追星弹', '追星弹命中时范围爆破并减速'],
  ['极光护航', 'pulse', 'wing', '日冕核心 + 增援', '释放大招时恢复两层护盾'],
  ['炽星连爆', 'crit', 'split', '灼热弹芯 + 散射炮', '暴击会引爆附近敌人'],
];
export function formLevel(x) {
  return [0, 2, 4, 7, 10, 14].filter((v) => x >= v).length;
}
class Flight {
  unlock(k) {
    if (this.owned.has(k)) return;
    this.owned.add(k);
    for (let [i, c] of combos.entries())
      if (!this.fused.has(i) && this.owned.has(c[1]) && this.owned.has(c[2])) {
        this.fused.add(i);
        this.signal('fusion', i);
      }
  }
  evolve() {
    const lvl = formLevel(this.xp);
    if (lvl > this.level) {
      // The second barrel is permanent and stacks with Scatter up to the five-shot limit.
      if (this.level < 2 && lvl >= 2) this.stats.split = Math.min(4, this.stats.split + 1);
      this.level = lvl;
      this.safe = Math.max(this.safe, 1.2);
      this.fill(8);
      this.signal('evolution', lvl);
    }
  }
  laser() {
    this.beam = 0.24;
    this.beamX = this.x;
    this.signal('laser');
    for (const e of this.foes) if (Math.abs(e.x - this.x) < 0.19 && e.z > 0.02) this.hit(e, this.dmg * 4.5);
    if (this.boss && this.boss.z < 0.78 && Math.abs(this.boss.x - this.x) < 0.38)
      this.hit(this.boss, this.dmg * 7);
  }
  nextWave(i) {
    if (this.mode !== 'survival' || this.state !== 'loot' || !this.loot[i]) return;
    this.equip(this.loot[i]);
    this.stage++;
    this.state = 'run';
    this.loot = [];
    this.safe = 1.65;
    this.t = 0;
    this.waveAt = 0.35;
    this.nextOrb = 5;
    this.dangerAt = 3.9;
    this.hazards = [];
    this.gateAt = 1.25;
    this.next = 0;
    this.gate = null;
    this.routes = [];
    this.signal('stage');
  }
  spawn() {
    const n = this.boss ? 3 : Math.min(8, 4 + (this.wave % 3) + Math.floor(this.stage / 2));
    const pattern = this.wave % 4;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1) - 0.5,
        tank = (this.mission === 3 || this.wave % 3 === 2) && i === Math.floor(n / 2),
        fast = pattern === 3 && !tank;
      const x = f * 1.56 + (-0.065 + this.random() * 0.13);
      const max = Math.ceil((tank ? 94 : fast ? 12 : 16) * this.scale);
      this.foes.push({
        x,
        home: x,
        z: 1.08 + [Math.abs(f) * 0.46, 0.5 * f + 0.25, 0.16 * (i % 2), 0.25 - f * 0.5][pattern],
        kind: tank ? 'tank' : fast ? 'dart' : 'fly',
        hp: max,
        max,
        seed: this.random() * 6.28,
        flash: 0,
        id: ++this.id,
        speed:
          (this.mission === 1 ? 1.24 : 1) *
          (fast ? 0.31 : tank ? 0.18 : 0.225) *
          Math.min(1.55, 1 + 0.04 * this.stage),
      });
      if (this.tour && (i === Math.floor(n / 2) || (this.branch && i === 0 && this.wave % 2 === 0))) {
        const e = this.foes.at(-1);
        e.role = codeKeys[(this.wave + this.mission + (i === 0 ? 2 : 0)) % 4];
        e.armor = e.role === 'guard' ? 20 + 14 * this.tour : 0;
        e.healAt = 0.5;
        e.max = e.hp = Math.max(e.hp, 48 * this.tour);
      }
    }
    this.wave++;
    this.waveAt = this.t + (this.boss ? 5.1 : Math.max(1.18, 2.2 - this.stage * 0.11));
  }
  warn() {
    const b = this.boss,
      type = b ? b.attacks++ % 4 : 0,
      baseTime = (b ? Math.max(0.98, 1.72 - 0.07 * this.stage) : 1.65) * [1.32, 1, 0.8][this.difficulty],
      t = this.tour ? Math.max(1.4,baseTime) : baseTime;
    const add = (x, r) => this.hazards.push({ x, r, t, life: t });
    if (b && this.tour) {
      // Always advertise a traversable opening. No simultaneous second volley in contract battles.
      if (!b.phase) add(clamp(this.x,-0.68,0.68),0.34+this.tour*0.035);
      else {
        const aim = b.phase === 1 ? (type % 2 ? 0.41 : -0.41) : clamp(-this.x*0.68 + (type % 2 ? 0.19 : -0.19),-0.60,0.60);
        const gap = clamp(aim,this.x-0.92,this.x+0.92);
        const half = (b.phase===1?0.34:0.28) - this.tour * 0.032;
        add((-1 + gap - half)/2,(1 + gap - half)/2);
        add((1 + gap + half)/2,(1 - gap - half)/2);
      }
    } else if (b && b.phase > 0 && this.difficulty === 2 && type % 2 === 0) {
      const gap = clamp(-this.x * 0.8 + (type === 2 ? 0.15 : -0.15), -0.66, 0.66);
      const half = b.phase === 2 ? 0.18 : 0.25;
      const l = gap - half,
        r = gap + half;
      add((-1 + l) / 2, (l + 1) / 2);
      add((1 + r) / 2, (1 - r) / 2);
    } else if (b && this.zone === 1 && type % 2 === 0) {
      const side = type ? 1 : -1;
      add(-side * 0.68, 0.4);
      add(side * 0.65, 0.25);
    } else if (b && this.zone === 2 && type !== 1) {
      const gap = [-0.57, 0, 0.57, 0][type];
      add((gap - 1.24) * 0.5, (gap + 0.76) * 0.5);
      add((gap + 1.24) * 0.5, (0.76 - gap) * 0.5);
    } else if (type === 1) {
      add(-0.71, 0.38);
      add(0.71, 0.38);
    } else if (type === 2) add(0, 0.56);
    else if (type === 3) add(this.x < 0 ? -0.38 : 0.38, 0.65);
    else add(clamp(this.x, -0.66, 0.66), b ? 0.41 : 0.32);
    this.dangerAt =
      this.t +
      (this.difficulty === 2 ? 0.88 : 1) *
        (this.mission === 2 ? 0.78 : 1) *
        (b
          ? Math.max(1.92, 3.1 - this.stage * 0.12 - (b.phase || 0) * 0.29)
          : Math.max(3.4, 5.2 - this.stage * 0.19));
    if (this.tour) this.dangerAt = Math.max(this.dangerAt,this.t+t+0.35);
    this.signal('warn');
  }
  shoot(x, z, type, k = 0) {
    const s = this.stats,
      crit = this.random() < s.crit * 0.15;
    const target = this.aim(x + k * 0.23, z, type);
    this.shots.push({
      x,
      z,
      dx: k * 0.22,
      type,
      crit,
      tag: target?.id,
      d: this.dmg * (type === 2 ? 4 : type === 1 ? 0.55 : 1) * (crit ? 3 : 1),
    });
  }
  aim(x, z, type) {
    let best = Infinity,
      found = null;
    for (const e of this.foes) {
      if (e.z < z - 0.04 || e.z > 0.79 || e.hp <= 0) continue;
      const a = Math.abs(e.x - x),
        v = a * 0.53 + e.z;
      if (v < best && (type === 2 || a < 0.45 + e.z * 0.86)) {
        best = v;
        found = e;
      }
    }
    return found || (this.boss?.hp > 0 && this.boss.z < 0.81 ? this.boss : null);
  }
  tickShots(dt) {
    for (const q of this.shots) {
      let e;
      if (q.tag === -1) e = this.boss;
      else if (q.tag != null) {
        for (let i = 0; i < this.foes.length; i++) {
          if (this.foes[i].id !== q.tag) continue;
          e = this.foes[i];
          break;
        }
      }
      if (!e || e.hp <= 0 || e.z < q.z - 0.06) {
        e = this.aim(q.x, q.z, q.type);
        q.tag = e?.id;
      }
      let step = (q.type === 2 ? 1.55 : 2.32) * dt;
      if (e) q.dx = clamp((e.x - q.x) / Math.max(0.05, e.z - q.z), -1.85, 1.85);
      q.x += q.dx * step;
      q.z += step;
      if (!e || q.z < e.z - 0.032 || Math.abs(q.x - e.x) > (e.kind === 'boss' ? 0.41 : 0.115)) continue;
      q.dead = true;
      const weak = e.kind === 'boss' && Math.abs(this.x - e.x) < 0.23;
      this.hit(e, q.d * (weak ? 1.8 : 1));
      if (this.state !== 'run') return;
      this.signal('spark', q);
      if ((q.type === 2 && this.fused.has(3)) || (q.crit && this.fused.has(5))) {
        if (q.type === 2) e.slow = 0.85;
        for (const a of this.foes)
          if (a !== e && a.hp > 0 && Math.hypot(e.x - a.x, e.z - a.z) < 0.31) {
            a.slow = 0.85;
            this.hit(a, q.d * 0.6);
            this.signal('arc', [e, a]);
          }
      }
      if ((q.type === 0 || (q.type === 1 && this.fused.has(1))) && this.stats.arc) {
        let h = e,
          seen = [h];
        for (let i = 0; i < this.stats.arc; i++) {
          const dst = this.foes.find(
            (a) => a.hp > 0 && !seen.includes(a) && Math.hypot(a.x - h.x, a.z - h.z) < 0.65,
          );
          if (!dst) break;
          this.signal('arc', [h, dst]);
          this.hit(dst, q.d * 0.7);
          seen.push(dst);
          h = dst;
        }
      }
    }
    compact(this.shots, liveShot);
  }
  constructor(levels, signal, options = {}) {
    this.difficulty = Number.isInteger(options.difficulty) ? clamp(options.difficulty, 0, 2) : 1;
    this.perfect = 0;
    this.mode = options.mode || 'normal';
    this.mission = this.mode === 'expedition' ? clamp(options.mission | 0, 0, 5) : -1;
    this.tour = this.mission >= 0 ? clamp(options.tour | 0, 0, 2) : 0;
    this.branch = this.tour && options.branch === 1 ? 1 : 0;
    this.seed = (options.seed >>> 0) || (this.tour ? 251211 + 37 * this.mission + this.tour * 773 + this.branch * 7 : 0);
    this.random = this.seed ? seedRandom(this.seed) : Math.random;
    this.eliteKills = this.dodges = this.supplies = 0;
    this.startZone = this.mission < 0 ? options.zone || 0 : stages[this.mission][2];
    this.delay = answerLimit(options.delay);
    this.timing = timingFor('solo', options.timing);
    this.customTiming = this.timing.first !== timingDefaults.solo.first || this.timing.gap !== timingDefaults.solo.gap;
    this.xp = 0;
    this.level = 1;
    this.fused = new Set();
    this.owned = new Set();
    this.formation = [];
    this.beam = 0;
    this.laserTime = 1.7;
    this.pilot = options.pilot || 0;
    this.bank = options.bank || [];
    this.answerMode = options.answerMode === 'fly' ? 'fly' : 'choice';
    this.readPause = options.readPause !== false;
    this.deck = [];
    this.quiz = this.bank.length > 0;
    this.correct = 0;
    this.answered = 0;
    this.errors = [];
    this.turn = 0;
    this.freeze = 0;
    this.prism = 0;
    this.bossClock = 0;

    this.signal = signal;
    this.stage = 1;
    this.time = this.road = this.t = this.distance = this.kills = this.points = this.cash = 0;
    this.hp = this.max = 100 + levels[1] * 15;
    this.shield = 0;
    this.energy = 15 + levels[2] * 15;
    this.x = this.goal = this.tilt = 0;
    this.over = this.safe = this.streak = this.chainTime = this.peak = 0;
    this.stats = { wing: levels[3], power: 0, speed: 0, split: 0, arc: 0, rocket: 0, pulse: 0, crit: 0 };
    this.base = 1 + levels[0] * 0.1;
    this.id = 0;
    this.defeated = 0;
    this.missionStars = 0;
    if (this.mission === 2) this.shield = 2;
    if (this.tour && !this.branch) this.shield++;
    if (this.mission === 3) this.stats.rocket = 1;
    if (this.mission === 5) this.stats.split = 1;
    for (const k of ['wing', 'rocket', 'split']) if (this.stats[k]) this.unlock(k);
    this.launch();
  }
  launch() {
    this.t = 0;
    this.state = 'run';
    this.wave = 0;
    this.waveAt = 0.1;
    this.next = 0;
    this.fire = this.wfire = this.salvo = 0;
    this.gate = null;
    this.foes = [];
    this.shots = [];
    this.hazards = [];
    this.orbs = [];
    this.boss = null;
    this.loot = [];
    this.freeze = this.prism = this.bossClock = this.over = this.beam = 0;
    this.turn = 0;
    this.alertHold = 0;
    this.questionAt = this.timing.first;
    this.motionScale=1;
    this.recovery=this.readFocus=0;
    // Keep the old 31/34 s encounter and its final approach unless the six prompts
    // need more flight time. Long intervals must not leave an empty battlefield.
    const baseDuration = this.mission === 4 ? 31 : 34;
    const tail = this.mission === 4 ? 1.6 : 4.6;
    const planned = Math.round((this.timing.first + 5 * this.timing.gap + tail) * 100) / 100;
    this.extension = this.quiz && this.customTiming ? Math.max(0, planned - baseDuration) : 0;
    this.x = this.goal = this.tilt = 0;
    this.dangerAt = this.stage === 1 ? 10 : 5.7;
    this.nextOrb = 7;
    this.gateAt = 1.25;
    this.chainTime = this.streak = 0;
    this.safe = 1;
    this.pulseFlash = 0;
    this.routes =
      this.stage === 1
        ? [
            ['wing', 'split'],
            ['speed', 'power'],
            ['split', 'wing'],
            ['shield', 'power'],
            ['rocket', 'arc'],
            ['speed', 'wing'],
            ['heal', 'split'],
          ]
        : [];
    this.signal('stage');
  }
  get zone() {
    return (this.stage - 1 + this.startZone) % 3;
  }
  get stageDuration() {
    return this.mode === 'survival' ? 22 : (this.mission === 4 ? 31 : 34) + this.extension;
  }
  get projectiles() {
    return 1 + this.stats.split + (this.prism > 0 ? 2 : 0);
  }
  get dmg() {
    return 10 * (this.base + this.stats.power * 0.3 + (this.level >= 3 ? 0.14 : 0));
  }
  get rate() {
    return 5.2 * (1 + this.stats.speed * 0.25);
  }
  get mult() {
    return 1 + Math.min(4, Math.floor(this.streak / 10)) * 0.5;
  }
  get boost() {
    return this.over > 0 ? 1.55 : 1;
  }
  get scale() {
    return this.baseScale * [0.86, 1, 1.49][this.difficulty] * [1, 1.12, 1.28][this.tour];
  }
  get baseScale() {
    if (this.mode === 'survival') return 1 + (this.stage - 1) * 0.78;
    if (this.mission >= 0) return 1 + this.mission * 0.115 + (this.mission === 3 ? 0.1 : 0);
    return Math.pow(this.stage, 1.14) * (1 + Math.max(0, this.stage - 5) * 0.1);
  }
  pool(cards = false) {
    const s = this.stats,
      all = ['wing', 'split', 'speed', 'power', 'shield', 'rocket', 'arc', 'heal', 'charge'];
    if (cards) all.push('life', 'pulse', 'crit');
    const caps = { wing: 12, split: 4, speed: 8, shield: 5, arc: 4, rocket: 8, crit: 6 };
    return all.filter(
      (k) =>
        (caps[k] == null || (k === 'shield' ? this.shield : s[k]) < caps[k]) &&
        (k !== 'heal' || this.hp < this.max - 10) &&
        (k !== 'charge' || this.energy < 55) &&
        (!cards || !['heal', 'shield', 'charge'].includes(k)),
    );
  }
  roll(n, cards = false) {
    const p = this.pool(cards),
      out = [];
    if (p.length < n) for (const k of ['life', 'pulse', 'power']) if (!p.includes(k)) p.push(k);
    if (cards) {
      const rare = p.filter((k) => ['life', 'crit', 'pulse', 'rocket', 'arc'].includes(k));
      out.push(rare[Math.floor(this.random() * rare.length)]);
      p.splice(p.indexOf(out[0]), 1);
    }
    while (out.length < n) out.push(p.splice(Math.floor(this.random() * p.length), 1)[0]);
    return out;
  }
  equip(k) {
    const s = this.stats;
    if (!this.pool().includes(k) && ['wing', 'speed', 'split', 'rocket', 'arc', 'shield'].includes(k))
      k = 'power';
    if (k === 'heal') {
      if (this.hp + 35 > this.max) this.shield = Math.min(6, this.shield + 1);
      this.hp = Math.min(this.max, this.hp + 35);
    } else if (k === 'life') {
      this.max += 25;
      this.hp = Math.min(this.max, this.hp + 50);
    } else if (k === 'charge') this.fill(65, true);
    else if (k === 'shield') this.shield = Math.min(6, this.shield + 2);
    else if (k === 'wing') s.wing = Math.min(12, s.wing + 2);
    else s[k]++;
    this.signal('equip', k);
    this.xp++;
    this.unlock(k);
    this.evolve();
  }
  pick(i) {
    if (this.state !== 'loot' || !this.loot[i]) return;
    if (this.mode === 'survival') return this.nextWave(i);
    this.equip(this.loot[i]);
    this.stage++;
    this.launch();
  }
  fill(n, fixed = false) {
    const old = this.energy;
    this.energy = Math.min(100, this.energy + n * (fixed ? 1 : 1 + this.stats.pulse * 0.25));
    if (old < 100 && this.energy === 100) this.signal('ready');
  }
  hurt(d) {
    if (this.safe > 0 || this.state !== 'run') return;
    d = Math.round(d * [0.65, 1, 1.23][this.difficulty]);
    const blocked = this.shield > 0;
    if (blocked) this.shield--;
    else this.hp = Math.max(0, this.hp - d);
    this.safe = 1.05;
    this.streak = this.chainTime = 0;
    this.signal('ouch', blocked ? 0 : d);
    if (this.hp === 0) {
      this.state = 'end';
      this.signal('end');
    }
  }
  hit(e, d) {
    if (!e || e.hp <= 0) return;
    if (e.armor > 0) {
      const blocked = Math.min(d,e.armor);
      d -= blocked;
      e.armor -= blocked;
      if (e.armor <= 0) this.signal('spark',e);
    }
    e.hp = Math.max(0, e.hp - d);
    e.flash = 0.08;
    if (e.kind === 'boss' && e.hp > 0) {
      const next = e.hp / e.max < 0.29 ? 2 : e.hp / e.max < 0.63 ? 1 : 0;
      if (next > (e.phase || 0)) {
        e.phase = next;
        e.attacks = next;
        this.signal('fracture', e);
        this.signal('boom', { x: e.x + (next === 1 ? 0.25 : -0.25), z: e.z, kind: 'tank' });
      }
    }
    if (e.hp > 0) return;
    this.signal('boom', e);
    if (e.kind === 'boss') {
      this.defeated++;
      this.points += this.stage * 2000;
      this.cash += this.difficulty === 2 ? 55 : 35;
      if (this.branch) this.cash += 20;
      // Score the actual finishing hull before the post-battle repair.
      this.finishHull = this.hp;
      if (this.mission >= 0)
        this.missionStars = 1 + Number(this.hp * 2 >= this.max) + Number(this.answered === 6 && this.correct === 6);
      this.hp = Math.min(this.max, this.hp + 20);
      this.fill(25);
      this.state = 'clear';
      this.clearTime = 1.45;
      this.foes = [];
      this.hazards = [];
      this.shots = [];
      this.orbs = [];
      this.signal('clear');
      return;
    }
    this.kills++;
    if (e.role) this.eliteKills++;
    if (e.role === 'fork' && e.z > 0.43 && this.foes.length < 36) {
      for (const side of [-1,1]) {
        const home = clamp(e.x + side*0.14,-0.84,0.84);
        this.foes.push({x:home,home,kind:'dart',seed:e.seed+side,z:e.z+0.09,hp:12,max:12,
          speed:0.265,id:++this.id,flash:0,fragment:true});
      }
    }
    if (this.kills % (this.killsPerUpgrade || 24) === 0) {
      this.xp++;
      this.evolve();
    }
    this.streak++;
    this.chainTime = 2.7;
    this.peak = Math.max(this.peak, this.streak);
    this.points += Math.round(this.mult * (e.kind === 'tank' ? 150 : 50));
    this.fill(e.kind === 'tank' ? 6 : 2.3);
    if (this.kills % 3 === 0) this.cash++;
    if (this.streak % 20 === 0) {
      this.over = Math.max(this.over, 2.6);
      this.signal('chain', this.streak);
    }
  }
  pulse() {
    if (this.state !== 'run' || this.energy < 100) return false;
    this.energy = 0;
    this.pulseFlash = 0.66;
    this.safe = 1.5;
    this.hazards = [];
    this.dangerAt = Math.max(this.dangerAt, this.t + 2);
    this.signal('pulse');
    if (this.fused.has(4)) this.shield = Math.min(6, this.shield + 2);
    if (this.level === 6) {
      this.fill(12, true);
      this.over = Math.max(this.over, 4.5);
    }
    const level = this.stats.pulse;
    if (this.pilot === 0) {
      this.over = Math.max(this.over, 3);
      for (const e of this.foes) this.hit(e, 800 * (1 + level * 0.5) * this.stage);
      compact(this.foes, alive);
      this.hit(this.boss, (600 + this.dmg * 15) * (1 + level * 0.5) * Math.sqrt(this.stage));
    } else if (this.pilot === 1) {
      this.prism = 5 + level;
      this.over = Math.max(this.over, this.prism);
    } else {
      this.freeze = 4 + 0.65 * level;
      this.hp = Math.min(this.max, this.hp + 20 + 5 * level);
      this.over = Math.max(this.over, 2.6);
    }
    return true;
  }
  get canChangeQuestion() {
    if (this.state!=='question' || !this.gate?.q || this.lane?.locked>=0 || this.gate.left<=0) return false;
    const old=promptKey(this.gate.q);
    return this.bank.some(q=>promptKey(q)!==old);
  }
  changeQuestion() {
    if (!this.canChangeQuestion) return false;
    this.question(true);
    return true;
  }
  question(replacing=false) {
    if (replacing) {
      const old=promptKey(this.gate.q);
      this.deck=this.deck.filter(q=>promptKey(q)!==old);
      if (!this.deck.length) this.deck=shuffled(this.bank.filter(q=>promptKey(q)!==old),this.random);
    } else if (!this.deck.length) {
      this.deck = shuffled(this.bank, this.random);
      if (this.deck.length > 1 && this.deck.at(-1) === this.lastQuestion) this.deck.unshift(this.deck.pop());
    }
    const q = this.deck.pop();
    this.lastQuestion = q;
    const detail = requiresInput(q.row) || q.row[7] ? makeQuestion(q,true,this.random) : null;
    let right, choices;
    if (detail) {
      right=detail.right; choices=detail.list;
    } else {
      const wrong = shuffled(q.row.slice(2, 5).filter((v) => v && v !== q.row[1]), this.random)[0];
      right = Number(this.random() > 0.5);
      choices = [wrong, wrong];
      choices[right] = q.row[1];
    }
    let k = this.gate?.k;
    if (!replacing) {
      k = ['wing', 'split', 'shield', 'rocket', 'arc', 'power'][this.turn];
      if (this.stage > 1 && this.turn !== 0) k = this.roll(2)[0];
      if (!this.pool().includes(k)) k = 'power';
      this.turn++;
    }
    this.state = 'question';
    beginReading(this);
    this.goal = this.x;
    this.tilt = 0;
    this.gate = { q, right, choices, ...(detail?{detail}:{}), k, left: this.delay, selected: -1, z: 0.31 };
    if (this.answerMode === 'fly' && canFly(q.row)) {
      const card = {q, kind:kindOf(q.row), list:choices, right, typed:false};
      Object.assign(this.gate, laneState(card, this.delay, undefined, this.readPause));
    }
    this.signal('question', this.gate);
  }
  answer(i) {
    if (this.state !== 'question') return;
    const a = this.gate;
    if (a.detail && i!==-1) {
      i=canonical(a.detail,i);
      if(i===null)return;
    }
    const ok = a.right === i;
    this.answered++;
    this.state = 'run';
    endReading(this);
    // A danger zone may delay a prompt. Custom gaps start at the actual answer.
    this.questionAt = this.customTiming ? this.t + this.timing.gap : this.timing.first + this.turn * this.timing.gap;
    this.gate = null;
    this.goal = this.x;
    this.safe = Math.max(this.safe, 0.75);
    this.dangerAt = Math.max(this.dangerAt, this.t + 1.1);
    if (ok) {
      this.correct++;
      this.points += 600;
      this.cash += 4;
      this.fill(12, true);
      this.equip(a.k);
    } else this.errors.push({ row: a.q.row, choice: i === -1 ? '未作答' : a.detail ? selectedValue(a.detail,i) : a.choices[i] });
    this.signal('answer', { ok, gate: a, i });
  }
  setReadPause(value) {
    this.readPause=!!value;
    readingSpeed(this);
  }
  get lane() {
    if (this.state === 'question' && this.gate?.kind === 'lane') return this.gate;
    return this.state === 'run' && this.challenge?.kind === 'lane' ? this.challenge : null;
  }
  restoreAim(index) { restoreAim(this, index); }
  takeLane(index) { return takeLane(this, index); }
  steer(x) {
    if (this.lane) return aimLane(this, x);
    if (this.challenge || this.state === 'question') return;
    this.goal = clamp(x, -0.91, 0.91);
  }
  tickQuestion(dt) {
    if (!this.readPause) cruiseReading(this,dt);
    // Let the shockwave finish while the game clock and power-up timers are held.
    if (this.pulseFlash > 0) this.pulseFlash = Math.max(0, this.pulseFlash - dt);
    if (this.lane) return advanceLane(this, dt, value => this.answer(value ?? -1));
    const a = this.gate;
    a.left = Math.max(0, a.left - dt);
    if (a.left <= 1e-7) this.answer(-1);
  }
  tick(dt, dir = 0) {
    if (this.state === 'question') {
      this.tickQuestion(dt);
      return;
    }
    if (this.state === 'clear') {
      this.clearTime -= dt;
      if (this.clearTime <= 0) {
        this.state = 'loot';
        this.loot = this.roll(3, true);
        this.signal('loot');
      }
      return;
    }
    if (this.state !== 'run') return;
    this.t += dt;
    if (this.quiz && !this.sortie) {
      let remaining=this.turn<6 ? this.questionAt-this.t : Infinity;
      for (const h of this.hazards) if(!h.done) remaining=Math.max(remaining,h.t);
      approachQuestion(this,dt,remaining);
    }
    const forward=dt*this.motionScale;
    this.time += forward;
    this.distance += forward * 82;
    this.road += forward * 0.38;
    for (const k of ['safe', 'over', 'chainTime', 'pulseFlash', 'prism', 'freeze', 'beam'])
      this[k] = Math.max(0, this[k] - dt);
    if (!this.chainTime) this.streak = 0;
    if (dir) this.goal = clamp(this.goal + dir * dt * 2.65, -0.9, 0.9);
    const vx = clamp((this.goal - this.x) * 16, -4.25, 4.25);
    this.x += vx * dt;
    this.tilt += (vx / 4.25 * (1-this.readFocus) - this.tilt) * (1 - Math.exp(-dt * 10));
    this.fill(dt * 1.9);
    this.advanceRoute(dt);
    if (this.state !== 'run' || this.challenge) return;
    const b = this.boss;
    if (this.t >= this.nextOrb) {
      this.orbs.push({ x: this.random() < 0.5 ? -0.61 : 0.61, z: 1 });
      this.nextOrb += this.mission === 4 ? 4.55 : 9.1;
    }
    for (let o of this.orbs) {
      o.z -= forward * 0.43;
      if (Math.abs(o.z) < 0.065 && Math.abs(o.x - this.x) < 0.26) {
        this.cash += 5;
        this.points += 300;
        this.supplies++;
        this.fill(14);
        this.signal('orb', { x: o.x, z: o.z });
        o.collected = true;
      }
    }
    compact(this.orbs, liveOrb);
    if (!this.freeze && this.t >= this.dangerAt && this.canWarn()) this.warn();
    let dodge = false,
      closeCall = false;
    for (const h of this.hazards) {
      h.t -= dt;
      if (!h.done && h.t <= 0) {
        h.done = true;
        const gap = Math.abs(this.x - h.x) - h.r;
        if (gap <= 0) this.hurt(h.damage ?? ((b ? 27 : 18) + Math.min(16, this.stage - 1)));
        if (h.group) {
          // A staggered meteor shower can pay at most once, after the final impact.
          const group = h.group;
          group.hit ||= gap <= 0;
          group.close ||= gap < 0.093;
          if (--group.remaining === 0 && !group.hit) {
            dodge = true;
            closeCall ||= group.close;
          }
        } else if (gap > 0) {
          dodge = true;
          closeCall ||= gap < 0.093;
        }
      }
    }
    if (this.state !== 'run') return;
    if (dodge && this.safe === 0) {
      this.dodges++;
      if (closeCall) {
        this.perfect++;
        this.fill(18);
        this.points += 350;
        this.over = Math.max(this.over, 1.2);
        this.signal('perfect');
      } else {
        this.fill(9);
        this.points += 175;
        this.signal('dodge');
      }
    }
    compact(this.hazards, liveHazard);
    for (const e of this.foes) {
      e.flash = Math.max(0, e.flash - dt);
      e.slow = Math.max(0, (e.slow || 0) - dt);
      e.z -= e.speed * forward * (this.freeze ? 0 : e.slow ? 0.32 : 1);
      if (!this.freeze) this.flyEnemy(e, forward);
      if (e.z < 0.045 && e.z > -0.05 && Math.abs(this.x - e.x) < (e.kind === 'tank' ? 0.19 : 0.12)) {
        this.hurt(e.kind === 'tank' ? 22 : 12);
        e.hp = 0;
        this.signal('boom', e);
        if (this.state !== 'run') return;
      }
    }
    compact(this.foes, inRange);
    this.fireWeapons(forward);
  }
  canWarn() { return this.boss || this.t < 30 + this.extension; }
  advanceRoute(dt) {
    if (!this.freeze && this.t >= this.waveAt && (this.t < 29 + this.extension || this.boss)) this.spawn();
    if (this.mode === 'survival' && this.t >= this.stageDuration) {
      this.state = 'loot';
      this.loot = this.roll(3, true);
      this.cash += 12;
      this.points += 800;
      this.signal('loot');
      return;
    }
    if (!this.boss && this.t >= this.stageDuration && (!this.quiz || this.turn === 6) && !this.gate) {
      let max = Math.round((this.quiz ? 5120 : 5950) * this.scale * (this.mission === 5 ? 1.23 : 1));
      this.boss = { x: 0, z: 1.1, kind: 'boss', id: -1, hp: max, max, flash: 0, attacks: 0 };
      this.dangerAt = this.t + 2;
      this.waveAt = this.t + 4;
      this.signal('boss');
    }
    const b = this.boss;
    if (b) {
      if (!this.freeze) {
        this.bossClock += dt;
        b.z = Math.max(0.585, b.z - dt * 0.32);
        b.x = Math.sin(this.bossClock * (0.85 + this.zone * 0.18 + (b.phase || 0) * 0.13)) * 0.44;
      }
      b.flash = Math.max(0, b.flash - dt);
    }
    if (this.quiz && this.turn < 6 && this.t >= this.questionAt && !this.hazards.some((h) => !h.done)) {
      this.question();
      return;
    }
    if (!this.quiz && this.t >= this.gateAt && this.next < 7) {
      const route = this.routes[this.next]?.slice() || this.roll(2);
      if (this.next > 1 && this.random() < 0.5) route.reverse();
      this.gate = { z: 1, route };
      this.next++;
      this.gateAt += 4.55;
    }
    if (this.gate && (this.gate.z -= dt * 0.314) <= 0) {
      this.equip(this.gate.route[this.x < 0 ? 0 : 1]);
      this.gate = null;
      this.points += 100;
      this.cash += 2;
    }
  }
  flyEnemy(e, dt) {
    if (e.role === 'seeker') {
      if (e.z > 0.39) e.x += clamp(this.x-e.x,-dt*0.33,dt*0.33);
      else if (!e.committed) {
        e.committed = true;
        if (Math.abs(this.x-e.x)<0.24) this.signal('pursuit',e);
      }
    } else e.x = e.home + Math.sin(e.seed + this.time * 2) * (e.kind === 'dart' ? 0.21 : 0.085);
    if (e.role === 'medic' && e.z < 0.89 && (e.healAt -= dt) <= 0) {
      e.healAt = 1.3;
      const ally = this.foes.find(a=>a!==e && a.hp>0 && a.hp<a.max && Math.hypot(a.x-e.x,a.z-e.z)<0.64);
      if (ally) { ally.hp = Math.min(ally.max, ally.hp + 18); this.signal('arc',[e,ally]); }
    }
  }
  fireWeapons(dt) {
    const s = this.stats;
    if ((this.fused.has(2) || this.level >= 5) && (this.laserTime -= dt) <= 0) {
      this.laserTime = this.level === 6 ? 1.55 : 2.7;
      this.laser();
      if (this.state !== 'run') return;
    }
    if ((this.fire -= dt) <= 0) {
      this.fire += 1 / (this.rate * this.boost);
      const split = this.projectiles - 1;
      for (let i = 0; i <= split; i++) this.shoot(this.x + (i - split / 2) * 0.05, 0.035, 0, i - split / 2);
      this.signal('fire');
    }
    if ((this.wfire -= dt) <= 0) {
      this.wfire += 0.32 / this.boost;
      const formation = slots(s.wing, this.x, this.formation);
      for (let i = 1; i < formation.length; i++) this.shoot(formation[i][0], formation[i][1], 1);
    }
    if ((s.rocket || this.level >= 4) && (this.salvo -= dt) <= 0) {
      this.salvo += 1.6;
      for (let j = 0; j < s.rocket + (this.fused.has(0) ? 2 : 0) + (this.level >= 4 ? 1 : 0); j++)
        this.shoot(clamp(this.x + (j % 2 ? 1 : -1) * (0.12 + 0.035 * j), -0.98, 0.98), 0, 2, j % 2 ? 1 : -1);
    }
    this.tickShots(dt);
    compact(this.foes, alive);
  }
}
