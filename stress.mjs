// Reproducible randomized matches. No real roster or saved game is used.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { Flight, safeLane } from './flight.js';
import { Squad } from './squad.js';
const bank = JSON.parse(fs.readFileSync('art/questions.json', 'utf8')).flatMap(([name, rows]) =>
  rows.map((row) => ({ name, row })),
);
const int = (n) => Math.floor(Math.random() * n),
  one = (arr) => arr[int(arr.length)],
  runN = Number(process.argv[3] || 36),
  root = Number(process.argv[2] || 20261222);
let seed = root;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const report = {
  seed: root,
  count: 0,
  frames: 0,
  modes: {},
  answer: 0,
  maxShots: 0,
  maxEnemies: 0,
  boss: 0,
  stars: 0,
  tests: {},
};
const start = Date.now();
for (let run = 0; run < runN; run++) {
  const kind = ['quiz', 'free', 'expedition', 'survival', 'duel', 'coop', 'relay', 'raid'][run % 8],
    pilot = int(3),
    zone = int(3),
    mission = int(6),
    level = one([0, 0, 0, 2, 5]),
    rate = one([0.34, 0.6, 0.8, 1]),
    reactions = one([0.08, 0.24, 0.51, 0.93]),
    step = 1 / one([30, 48, 60, 90, 100]);
  const slow = int(4) === 0;
  const name = kind + '-' + (kind === 'expedition' ? mission : pilot);
  let done = false,
    reportCalls = 0,
    first = 0,
    prev = 0,
    answered = 0,
    elapsed = 0,
    next = 0,
    answerAt = 0;
  const sig = (k) => {
    if (k === 'report' || k === 'end') {
      reportCalls++;
      done = true;
    }
    if (k === 'ask' || k === 'question')
      answerAt = elapsed + (slow ? Math.random() * 12 : 0.15 + Math.random() * 0.65);
  };
  const pair = kind === 'duel' || kind === 'coop',
    squad = pair || ['relay', 'raid'].includes(kind);
  const g = squad
    ? new Squad({
        original: !!(run % 3),
        names: Array.from({ length: pair ? 2 : 2 + int(6) }, (_, i) => 'T' + i),
        rounds: pair ? 4 + int(5) : 1 + int(3),
        mode: kind,
        pilot,
        zone,
        signal: sig,
        delay: one([8, 12, 20]),
        bank,
      })
    : new Flight(Array(4).fill(level), sig, {
        pilot,
        zone,
        delay: one([8, 12, 20]),
        mission,
        mode: kind,
        bank: ['quiz', 'expedition'].includes(kind) ? bank : [],
      });
  if (!squad) g.difficulty = (root + Math.floor(run / 8)) % 3;
  const rounds = squad ? g.total : 6;
  const limit = squad ? rounds * 36 + 10 : kind === 'survival' ? 165 : 420;
  try {
    while (!done && elapsed < limit) {
      report.frames++;
      elapsed += step;
      if (g.state === 'question' && elapsed >= answerAt) {
        if (squad) {
          const key = g.q.right;
          g.choose(0, Math.random() <= rate ? key : (key + 1) % g.q.list.length);
          if (pair) {
            g.choose(0, key);
            g.choose(1, Math.random() <= rate ? key : (key + 1) % g.q.list.length);
          }
        } else {
          const key = g.gate.right;
          g.answer(Math.random() <= rate ? key : 1 - key);
          g.answer(key);
        }
      }
      if (g.state === 'loot') {
        if (!first) first = 1;
        assert.equal(new Set(g.loot).size, 3);
        if (kind === 'expedition' || g.stage >= 4) break;
        g.pick(int(3));
      }
      if (g.state === 'run' && elapsed >= next) {
        next = elapsed + reactions;
        if (squad && pair) {
          for (const p of g.members) {
            g.move(p.side, (p.side ? 1 : -1) * (0.2 + Math.random() * 0.7));
            if (p.energy >= 100) g.cast(p.side);
          }
        } else if (!squad) {
          const blockers = g.hazards.filter((h) => !h.done && h.t < 0.9);
          let aim = g.boss?.x ?? (int(2) ? 0.55 : -0.55);
          if (blockers.length && Math.random() < 0.92) aim = safeLane(blockers, aim) ?? aim;
          g.steer(aim);
          if (g.energy >= 100 && Math.random() < 0.7) g.pulse();
        }
      }
      g.tick(step);
      if (done) break;
      if (report.frames % 23 === 0) {
        assert(Number.isFinite(g.points + g.x + g.t + g.level + g.time));
        assert(g.points >= prev);
        prev = g.points;
        assert(g.answered >= answered);
        answered = g.answered;
        assert.equal(g.correct + g.errors.length, g.answered);
        assert(g.shots.length < 470 && g.foes.length < 115);
        assert(g.shots.every((q) => Number.isFinite(q.x + q.z + q.dx)));
        assert(g.level >= 1 && g.level <= 6);
        assert(!g.boss || (Number.isFinite(g.boss.hp) && g.boss.hp >= 0 && g.boss.hp <= g.boss.max));
        if (squad)
          assert(
            g.members.every(
              (p) =>
                p.hp >= 0 && p.hp <= 100 && p.energy >= 0 && p.energy <= 100 && Number.isFinite(p.score + p.x),
            ),
          );
        else {
          assert(g.hp >= 0 && g.hp <= g.max);
          assert(g.stats.wing <= 12 && g.stats.split <= 4);
          assert(g.energy >= 0 && g.energy <= 100);
        }
        report.maxShots = Math.max(report.maxShots, g.shots.length);
        report.maxEnemies = Math.max(report.maxEnemies, g.foes.length);
      }
    }
    assert(reportCalls <= 1);
    if (squad) {
      assert(g.finished);
      assert.equal(
        g.points,
        g.members.reduce((a, p) => a + p.score, 0),
      );
      if (g.team) assert(g.members.every((p) => p.attempts === rounds / g.members.length));
    } else if (kind === 'expedition') {
      assert(done || g.state === 'loot');
      if (g.defeated) {
        assert.equal(g.answered, 6);
        assert.equal(g.missionStars, 1 + Number(g.finishHull >= g.max / 2) + Number(g.correct === 6));
        report.stars += g.missionStars;
      } else assert.equal(g.missionStars, 0);
    } else if (kind !== 'survival')
      assert(done || g.state === 'loot' || g.stage >= 2, 'no first clear/defeat within time window');
    report.count++;
    report.modes[kind] = (report.modes[kind] || 0) + 1;
    report.answer += g.answered;
    report.boss += g.defeated;
    if (!squad) {
      const key = 'd' + g.difficulty + '-' + (kind === 'expedition' ? 'map' + mission : kind + '-pilot' + pilot);
      let a = (report.tests[key] ??= [0, 0, 0]);
      a[0]++;
      a[1] += Number(first > 0);
      a[2] += Math.round(g.time);
    }
  } catch (e) {
    console.error(
      JSON.stringify({
        root,
        run,
        kind,
        pilot,
        mission,
        zone,
        level,
        rate,
        step,
        state: g.state,
        stage: g.stage,
        elapsed,
        seed,
        error: e.message,
      }),
    );
    throw e;
  }
}
report.ms = Date.now() - start;
console.log(JSON.stringify(report));
