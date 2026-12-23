import assert from 'node:assert/strict';
import { Flight } from './flight.js';
import { Squad } from './squad.js';
import { normalizeRows, sample, downloadCsv } from './bank.js';

// Small, deterministic counterexamples for bugs that whole-match simulations can miss.
const bank = ['甲', '乙'].map((q) => ({ name: '练习', row: [q, '正确', '错误'] }));
const make = (options = {}, levels = [0, 0, 0, 0]) => new Flight(levels, () => {}, options);
const match = (mode = 'coop', signal) => new Squad({ mode, names: ['红', '蓝'], bank, signal });
let passed = 0, failed = 0;
async function check(label, run) {
  try {
    await run();
    passed++;
    console.log('OK', label);
  } catch (err) {
    failed++;
    console.error('FAIL', label, err.message, err.stack.split('\n').find((s) => s.includes('regression.mjs'))?.trim());
  }
}
await check('满级大招三机型保持至少 4.5 秒，已有更长超频不缩水', () => {
  for (let pilot = 0; pilot < 3; pilot++) {
    for (const over of [0, 9]) {
      const g = make({ pilot });
      g.level = 6;
      g.over = over;
      g.energy = 100;
      assert(g.pulse());
      assert.equal(g.over, Math.max(over, pilot === 1 ? 5 : 4.5));
      assert.equal(g.energy, 12);
    }
  }
});
await check('六个前哨的出场时钟与进度分母一致', () => {
  for (let mission = 0; mission < 6; mission++) {
    const g = make({ mode: 'expedition', mission, bank });
    const end = mission === 4 ? 31 : 34;
    g.t = end - 0.02;
    g.turn = 6;
    g.tick(0.01);
    assert(!g.boss);
    g.tick(0.011);
    assert(g.boss);
  }
});
await check('远征在击破时判半血，维修不倒算星级，血量不出现负数', () => {
  for (let hp of [30, 49, 50, 51]) {
    for (let correct of [5, 6]) {
      const g = make({ mode: 'expedition', mission: 0, bank });
      g.hp = hp;
      g.correct = correct;
      g.answered = 6;
      g.boss = { kind: 'boss', hp: 2, max: 10 };
      g.hit(g.boss, 25);
      assert.equal(g.missionStars, 1 + Number(hp >= 50) + Number(correct === 6));
      assert.equal(g.hp, hp + 20);
      assert.equal(g.boss.hp, 0);
      g.hit(g.boss, 100);
      assert.equal(g.defeated, 1);
    }
  }
});
await check('坠机后保留课堂答题记录，不能自行复活、伤害母舰或触发合击', () => {
  for (let side of [0, 1]) {
    const s = match(), down = s.people[side], live = s.people[1 - side];
    s.hit(down, 120);
    s.question();
    s.choose(0, s.q.right);
    s.choose(1, s.q.right);
    assert.equal(down.hp, 0);
    assert.equal(down.correct, 1);
    assert.equal(down.score, 600);
    assert.equal(down.damage, 0);
    assert.equal(live.damage, 84);
    assert.equal(s.sync, 0);
    s.next();
    live.energy = 100;
    assert(s.cast(1 - side));
    assert.equal(down.hp, 45);
    assert.equal(down.safe, 2.5);
  }
});
await check('坠机后冻结移动与充能，不保留坠机前的连携技能', () => {
  const s = match(), down = s.second;
  down.skill = s.t;
  s.hit(down, 100);
  const { energy, x } = down;
  s.move(1, 0.85);
  s.tick(1 / 60, [0, 1]);
  assert.equal(down.x, x);
  assert.equal(down.energy, energy);
  assert(down.skill < -1.65);
});
await check('合作合击窗口两端和共同答对的伤害', () => {
  for (const t of [1.649, 1.65, 1.651]) {
    const s = match();
    s.question();
    for (const p of s.people) s.choose(p.side, s.q.right);
    assert.equal(s.boss.max - s.boss.hp, 234);
    s.next();
    for (const p of s.people) p.energy = 100;
    s.cast(0);
    s.t += t;
    s.cast(1);
    assert.equal(s.sync, t <= 1.65 ? 2 : 1);
  }
});
await check('终结技击破目标后同帧不得再扣能量或重复结算', () => {
  for (const mode of ['duel', 'coop']) {
    const calls = [], s = match(mode, (kind) => calls.push(kind));
    for (const p of s.people) p.energy = 100;
    if (s.boss) s.boss.hp = 1;
    else s.second.hp = 1;
    assert(s.cast(0));
    assert(!s.cast(1));
    s.tick(1 / 60);
    assert.equal(s.second.energy, 100);
    assert(s.finished);
    assert.equal(calls.filter((v) => v === 'report').length, 1);
  }
});
await check('单人小题库换轮不连出同一道，单题库仍可循环', () => {
  const old = Math.random;
  try {
    for (const len of [2, 1]) {
      const g = make({ bank: bank.slice(0, len) });
      let last;
      for (let i = 0; i < 6; i++) {
        Math.random = () => i < 2 ? 0.9 : 0.1;
        g.question();
        if (len > 1) assert.notEqual(g.gate.q, last);
        last = g.gate.q;
        g.answer(g.gate.right);
      }
    }
  } finally { Math.random = old; }
});
await check('双翼进化与散射炮互相叠加，普通主炮最多五发，折光额外两发', () => {
  const g = make();
  const volley = () => {
    g.shots = [];
    g.fire = 0;
    g.tick(1 / 120);
    return g.shots.filter((shot) => shot.type === 0).length;
  };
  assert.equal(volley(), 1);
  g.equip('power');
  g.equip('speed');
  assert.equal(volley(), 2);
  for (let i = 3; i <= 5; i++) {
    g.equip('split');
    assert.equal(volley(), i);
  }
  assert(!g.pool(true).includes('split'));
  g.prism = 1;
  assert.equal(volley(), 7);
});
await check('预装僚机、追星弹、散射炮参与对应融合，不送进化值', () => {
  for (const [mission, wing, add, combo] of [[0, 1, 'arc', 1], [3, 0, 'split', 0], [5, 0, 'rocket', 0]]) {
    const g = make({ mode: 'expedition', mission, bank }, [0, 0, 0, wing]);
    assert.equal(g.xp, 0);
    g.equip(add);
    assert(g.fused.has(combo));
    assert.equal(g.xp, 1);
  }
});
await check('题目和答案包含表头词也不能静默丢题', () => {
  const values = [sample[0], ['这个问题的答案是？', '答案甲', '答案乙'], ['问题一', '正解是甲', '乙']];
  const parsed = normalizeRows(values);
  assert.deepEqual(parsed.rows.map((v) => v[0]), values.slice(1).map((v) => v[0]));
  assert.deepEqual(parsed.warnings, []);
});
await check('表格判断题保留大小写，能自动补常见布尔值和对错符号', () => {
  for (const [a, b] of [['TRUE', 'FALSE'], ['false', 'true'], ['True', 'False'], ['✔', '✘'], ['√', '×'], ['是', '否']]) {
    const parsed = normalizeRows([['对不对', a, '', '', '', '', '判断题']]);
    assert.deepEqual(parsed.rows[0]?.slice(1, 3), [a, b]);
  }
});
await check('错题导出的负数原样回读，公式样式字符串仍转义', async () => {
  const previous = globalThis.document;
  let file;
  globalThis.document = { createElement() { return { click() { file = this.href; } }; } };
  const old = globalThis.setTimeout;
  try {
    globalThis.setTimeout = () => 0;
    downloadCsv('test.csv', [['-3', '+4.5', '-12+3', '=1+1', '   @abc', 'a"b']]);
    const csv = await (await fetch(file)).text();
    assert.equal(csv, `"-3","+4.5","'-12+3","'=1+1","'   @abc","a""b"`);
  } finally {
    URL.revokeObjectURL(file);
    globalThis.document = previous;
    globalThis.setTimeout = old;
  }
});
console.log(`regressions ${passed}/${passed + failed}`);
if (failed) process.exitCode = 1;
