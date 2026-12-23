import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Flight, safeLane, formLevel, combos, mods, stages } from './flight.js';
import { Squad, teamNames, choices } from './squad.js';
import { normalizeRows, splitRoster, sample } from './bank.js';
const bank = JSON.parse(fs.readFileSync('art/questions.json', 'utf8')).flatMap(([name, rows]) =>
  rows.map((row) => ({ name, row })),
);
let seed = 34501;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
assert.deepEqual([0, 2, 4, 7, 10, 14, 100].map(formLevel), [1, 2, 3, 4, 5, 6, 6]);
assert.equal(normalizeRows(sample).rows.length, 3);
assert.deepEqual(teamNames(' 甲， 乙  ,乙\n 丙、丁'), ['甲', '乙', '丙', '丁']);
for (const q of bank) {
  const x = choices(q);
  assert.equal(x.list[x.right], q.row[1]);
  assert.notEqual(x.list[0], x.list[1]);
}
for (const [i, c] of combos.entries()) {
  const g = new Flight([0, 0, 0, 0], () => {});
  g.equip(c[1]);
  assert.ok(!g.fused.has(i));
  g.equip(c[2]);
  assert.ok(g.fused.has(i));
}
let g = new Flight([5, 5, 5, 5], () => {});
for (let k of Object.keys(mods)) for (let i = 0; i < 10; i++) g.equip(k);
assert.equal(g.level, 6);
assert.equal(g.fused.size, 6);
g.shield = 6;
g.energy = 100;
g.hp = g.max;
for (let i = 0; i < 80; i++) {
  assert.equal(g.roll(2).length, 2);
  assert.equal(new Set(g.roll(3, true)).size, 3);
}
for (let mode of ['duel', 'coop', 'relay', 'raid'])
  for (let timed of [false, true]) {
    const count = mode === 'relay' || mode === 'raid' ? 5 : 2;
    const names = Array.from({ length: count }, (_, i) => String(i));
    let reports = 0;
    const s = new Squad({
      mode,
      bank,
      names,
      rounds: 4,
      signal: (k) => {
        if (k === 'report') reports++;
      },
    });
    for (let i = 0; i < 60 * 480 && !s.finished; i++) {
      s.tick(1 / 60);
      if (!timed && s.state === 'question') {
        const right = s.q.right;
        s.choose(0, right);
        if (s.pair) {
          assert.equal(s.state, 'question');
          s.choose(0, 1 - right);
          assert.equal(s.lead.answer, right);
          s.choose(1, right);
        }
        assert.equal(s.state, 'reveal');
        let answered = s.answered;
        s.resolve();
        assert.equal(s.answered, answered);
      }
      if (!timed && s.pair && s.state === 'run') {
        s.people.forEach((p, j) => {
          const h = s.hazards[j];
          if (h && Math.abs(h.x - p.x) < h.r) s.move(j, h.x < (j ? 0.5 : -0.5) ? h.x + 0.4 : h.x - 0.4);
          if (p.energy >= 100) s.cast(j);
        });
      }
    }
    assert.ok(s.finished);
    s.conclude();
    assert.equal(reports, 1);
    assert.equal(s.answered, s.correct + s.errors.length);
    assert.equal(
      s.points,
      s.members.reduce((n, p) => n + p.score, 0),
    );
    if (!timed) assert.equal(s.errors.length, 0);
    else assert.equal(s.correct, 0);
    if (s.team) assert.ok(s.members.every((p) => p.attempts === 4));
    if (s.shared && !timed) assert.equal(s.boss.hp, 0);
    console.log(mode, timed ? 'timeout' : 'correct', s.result, s.answered);
  }
const coop = new Squad({ mode: 'coop', bank, names: ['a', 'b'] });
coop.second.hp = 0;
coop.lead.energy = 100;
assert(coop.cast(0));
assert.equal(coop.second.hp, 45);
for (let i = 0; i <= 6; i++) {
  let survival = i === 6,
    mode = survival ? 'survival' : 'expedition';
  let f = new Flight([0, 0, 0, 0], () => {}, {
    mode,
    mission: i,
    bank: survival ? [] : bank,
    pilot: i % 3,
    delay: 8,
  });
  for (let j = 0; j < 60 * 250; j++) {
    if (f.state === 'end' || f.stage >= 5) break;
    if (f.state === 'loot') {
      if (!survival) break;
      f.pick(0);
    }
    if (f.state === 'question') f.answer(f.gate.right);
    if (f.state === 'run') {
      let target = f.boss?.x ?? (f.next % 2 ? 0.52 : -0.52);
      const live = f.hazards.filter((h) => h.t < 0.95 && !h.done);
      f.steer(safeLane(live, target) ?? target);
      if (f.energy >= 100) f.pulse();
    }
    f.tick(1 / 60);
  }
  console.log(mode, i, f.state, f.stage, f.hp, f.correct, f.level);
  if (survival) assert.equal(f.stage, 5);
  else {
    assert.equal(f.state, 'loot');
    assert.equal(f.correct, 6);
    assert.equal(f.defeated, 1);
  }
}

// Collectible events must retain a valid projection depth after removal from play.
const positions = [];
const coinFlight = new Flight([0, 0, 0, 0], (event, obj) => {
  if (event === 'orb') positions.push(obj);
});
coinFlight.orbs.push({ x: 0, z: 0.021 });
coinFlight.tick(1 / 60);
coinFlight.tick(1 / 60);
assert.equal(positions.length, 1);
assert(positions[0].z > 0 && positions[0].z < 0.03);
assert.equal(coinFlight.orbs.length, 0);
assert.equal(coinFlight.cash, 5);

const split = splitRoster([['姓名', '学号'], ['蓝', '1'], ['蓝', '2'], ['蓝', '1'], ['青'], ['黄'], ['橙']], 2);
assert.equal(split.duplicate, 1);
assert.deepEqual(
  split.groups.map((g) => g.length),
  [3, 2],
);
const relay = new Squad({
  mode: 'relay',
  bank,
  names: ['甲', '乙'],
  groups: [
    ['A', 'B'],
    ['X', 'Y'],
  ],
  rounds: 2,
});
for (const n of ['甲 · A', '乙 · X', '甲 · B', '乙 · Y']) {
  assert.equal(relay.activeName, n);
  relay.question();
  relay.choose(0, 1 - relay.q.right);
  assert.equal(relay.errors.at(-1).who, n);
  relay.next();
}
assert.equal(relay.log.length, 4);
assert(relay.finished);

for (const difficulty of [0, 1, 2]) {
  for (const zone of [0, 1, 2])
    for (let phase of [0, 1, 2])
      for (let i = -18; i <= 18; i++)
        for (let k = 0; k < 4; k++) {
          const f = new Flight([0, 0, 0, 0], () => {}, { zone, difficulty });
          f.stage = 1 + 3 * (Math.abs(i) % 5);
          f.boss = { attacks: k, phase };
          f.x = i / 20;
          f.warn();
          const x = safeLane(f.hazards, f.x) ?? f.x;
          assert(f.hazards.every((h) => Math.abs(x - h.x) > h.r));
        }
  const f = new Flight([0, 0, 0, 0], () => {}, { difficulty });
  f.safe = 0;
  f.hurt(20);
  assert.equal(f.hp, [87, 80, 75][difficulty]);
}
const pDodge = new Flight([0, 0, 0, 0], () => {});
pDodge.safe = 0;
pDodge.hazards = [{ x: 0.25, r: 0.2, t: 0.001, life: 1 }];
pDodge.tick(0.01);
assert.equal(pDodge.perfect, 1);
assert.equal(pDodge.points, 350);
console.log('1.0 rules PASS · 3996 hazard samples');

for (const n of [2, 3, 4]) {
  const q = { name: '课堂', row: ['答案是？', 'A', 'B', 'C', 'D'].slice(0, n + 1) };
  for (const mode of ['duel', 'coop', 'relay', 'raid']) {
    const s = new Squad({ mode, names: ['甲', '乙'], bank: [q], original: true });
    s.question();
    assert.equal(s.q.list.length, n);
    s.choose(0, n);
    assert.equal(s.lead.answer, null);
    s.choose(0, s.q.right);
    if (s.pair) s.choose(1, s.q.right);
    assert.equal(s.correct, s.pair ? 2 : 1);
    assert.equal(s.state, 'reveal');
  }
}

for (const pilot of [0, 1, 2])
  for (const partner of [0, 1, 2])
    if (pilot !== partner) {
      const s = new Squad({ mode: 'duel', pilot, partner, names: ['a', 'b'], bank });
      assert.equal(s.second.hero, partner);
      s.lead.hp = 59;
      s.lead.energy = 100;
      s.cast(0);
      assert.equal(s.second.hp, 100 - [14, 10, 6][pilot]);
      assert.equal(s.lead.hp, pilot === 2 ? 67 : 59);
      assert.equal(!!s.lead.split, pilot === 1);
    }
