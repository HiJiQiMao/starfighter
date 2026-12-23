import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Flight, safeLane, slots, mods, price } from './flight.js';
const bank = JSON.parse(fs.readFileSync('art/questions.json', 'utf8')).flatMap(([name, rows]) =>
  rows.map((row) => ({ name, row })),
);
let seed = 14507;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
assert.equal(bank.length, 96);
for (const q of bank) assert(q.row[1] && q.row.slice(2, 5).some((b) => b && b !== q.row[1]));
const make = (o = {}, levels = [0, 0, 0, 0]) => new Flight(levels, () => {}, o);
for (let x of [-0.9, 0.9]) {
  let g = make();
  g.steer(x);
  for (let i = 0; i < 300; i++) g.tick(1 / 60);
  assert.equal(x < 0 ? g.stats.wing : g.stats.split, x < 0 ? 2 : 1);
}
let g = make({ bank });
for (let i = 0; i < 220; i++) g.tick(1 / 60);
assert.equal(g.state, 'question');
const t = g.t;
for (let i = 0; i < 101; i++) g.tick(1 / 60);
assert.equal(g.t, t);
g.answer(1 - g.gate.right);
assert.equal(g.errors.length, 1);
g.answer(1);
assert.equal(g.answered, 1);
g.question();
for (let i = 0; i < 730; i++) g.tick(1 / 60);
assert.equal(g.errors[1].choice, '未作答');
g = make();
g.safe = 0;
g.equip('shield');
g.hurt(50);
assert.equal(g.shield, 1);
assert.equal(g.hp, 100);
g.safe = 0;
g.hurt(50);
g.safe = 0;
g.hurt(50);
assert.equal(g.hp, 50);
g.equip('heal');
assert.equal(g.hp, 85);
assert.equal(price(1, 2), 90);
for (let key of Object.keys(mods)) g.equip(key);
for (let i = 0; i < 50; i++) {
  let loot = g.roll(3, true);
  assert.equal(new Set(loot).size, 3);
  loot.forEach((k) => g.equip(k));
}
assert.equal(g.stats.wing, 12);
assert.equal(g.stats.split, 4);
for (let x of [-0.91, 0, 0.91]) assert(slots(12, x).every(([a, b]) => Math.abs(a) <= 1 && b < 0.55));
for (let pilot = 0; pilot < 3; pilot++)
  for (let mode of ['quiz', 'free', 'idle']) {
    let f = make({ pilot, bank: mode === 'quiz' ? bank : [], zone: pilot }),
      casts = 0,
      seen = new Set();
    for (let i = 0; i < 60 * 330; i++) {
      if (f.state === 'end' || f.stage === 4) break;
      if (f.state === 'question') {
        let a = f.gate;
        assert.equal(a.choices[a.right], a.q.row[1]);
        assert(!seen.has(a.q.row[0]));
        seen.add(a.q.row[0]);
        f.answer(a.right);
      }
      if (f.state === 'loot') {
        assert.equal(new Set(f.loot).size, 3);
        if (f.quiz) assert.equal(f.correct, 6 * f.stage);
        const k = f.loot.indexOf('power');
        f.pick(k < 0 ? 0 : k);
        continue;
      }
      if (mode !== 'idle') {
        if (f.energy >= 100 && f.pulse()) {
          casts++;
          assert(!f.hazards.length);
          if (pilot === 1) assert(f.prism);
          if (pilot === 2) assert(f.freeze);
        }
        let hs = f.hazards.filter((h) => h.t < 0.76 && !h.done);
        let x = f.boss?.x ?? (f.next % 2 ? -0.57 : 0.57);
        if (hs.length)
          x =
            [-0.86, -0.56, -0.33, 0, 0.33, 0.56, 0.86]
              .filter((a) => hs.every((h) => Math.abs(a - h.x) > h.r + 0.032))
              .sort((a, b) => Math.abs(x - a) - Math.abs(x - b))[0] ?? 0;
        f.steer(x);
      }
      f.tick(1 / 60);
      assert(f.shots.length < 300 && f.foes.length < 64 && Number.isFinite(f.hp + f.points + f.x));
    }
    console.log(
      pilot,
      mode,
      'stage',
      f.stage,
      'defeated',
      f.defeated,
      'time',
      Math.round(f.time),
      'hp',
      f.hp,
      'cash',
      f.cash,
      'correct',
      f.correct,
      'skills',
      casts,
    );
    if (mode === 'idle') assert.equal(f.state, 'end');
    else {
      assert.equal(f.stage, 4);
      assert(casts > 0);
    }
  }

for (let zone = 0; zone < 3; zone++)
  for (let i = 0; i < 4; i++)
    for (let j = -9; j <= 9; j++) {
      const f = make({ zone });
      f.x = j / 10;
      f.boss = { attacks: i };
      f.warn();
      const x = safeLane(f.hazards, f.x) ?? f.x;
      assert(f.hazards.every((h) => Math.abs(x - h.x) > h.r));
    }
