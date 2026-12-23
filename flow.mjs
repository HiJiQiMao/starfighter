// Verify stage boundaries and classroom transitions with a deterministic clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { Squad } from './squad.js';
import { flightMotion } from './motion.js';
import { splitRoster } from './bank.js';

const bank = Array.from({ length: 7 }, (_, i) => ({ name: '示例', row: ['问题' + i, '甲', '乙', '丙', '丁'] }));
const make = (opts = {}) => new Squad({ mode: 'coop', bank, names: ['红', '蓝'], ...opts });

test('已经坠机的飞机不会通过残留炮弹击破母舰或获取击落分', () => {
  for (const side of [0, 1]) {
    const s = make(), down = s.members[side], live = s.members[1-side];
    const foe = { kind: 'fly', z: 0.54, x: 0.27, hp: 1, flash: 0 };
    s.foes.push(foe);
    s.boss.hp = 1;
    const round = (tag) => ({ tag, owner: down, dx: 0, z: tag.z - 0.05, x: tag.x });
    s.shots.push(round(foe), round(s.boss));
    s.hit(down, 120);
    s.tick(1 / 90);
    assert.deepEqual([s.finished, down.damage, down.kills, down.score, s.boss.hp], [false, 0, 0, 0, 1]);
    live.energy = 100;
    assert.ok(s.cast(live.side));
    assert.equal(down.hp, 45);
    s.shots.push(round(s.boss));
    s.tick(1 / 90);
    assert.deepEqual([s.finished, down.damage, s.boss.hp], [true,1,0]);
  }
});

test('两人合击在非零计时起点也包含 1.65 秒边界', () => {
  for (const start of [0, 4.1, 11.1, 23.45, 47.99])
    for (const delay of [1.6499, 1.65, 1.6501]) {
      const s = make();
      s.t = start;
      for (const p of s.members) p.energy = 100;
      assert.ok(s.cast(0));
      s.t += delay;
      assert.ok(s.cast(1));
      assert.equal(s.sync, Number(delay <= 1.65), [start, delay].join(' + '));
    }
});

test('立即重开清理上局四条尾迹，下两帧正常重新成形', () => {
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = { getElementById: () => ({ style: { setProperty() {} } }) };
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  const scene = new T.Scene(), ships = Array.from({length:3}, () => new T.Group().add(new T.Group()));
  const glow = (g) => {const sprite = new T.Sprite(new T.SpriteMaterial());g.add(sprite);return sprite};
  const motion = flightMotion(scene, { dataset: {} }, ships, glow);
  const frame = { ship: ships[0], pilot: 0, ship2: ships[1], partner: {}, state: { state: 'run', partner: 1 },
    camera: new T.PerspectiveCamera(), ratio: 1.5, width: 4, home: false, dt: 1/60, pace: 1/60, t: 2 };
  const trails = scene.children.filter((o) => o.isMesh);
  assert.equal(trails.length, 4);
  frame.ship.position.x = -3;
  for (let i=0;i<20;i++) motion.apply(frame);
  assert.ok(trails.every(t => t.visible));
  motion.reset();
  frame.ship.position.x = 0;
  motion.apply(frame);
  assert.ok(trails.every(t => !t.visible && t.geometry.drawRange.count === 0));
  motion.apply(frame);
  assert.ok(trails.every(t => t.visible && t.geometry.drawRange.count === 6));
  motion.dispose();
});

test('240 人、12 组轮换，答对答错超时逐人记账，击破后不漏人', () => {
  const names = Array.from({ length: 240 }, (_, i) => ['学员' + i, 'id-' + i]);
  const { groups } = splitRoster(names, 12, () => 0.63);
  for (const mode of ['relay','raid']) {
    const s = make({ mode, names: groups.map((_, i) => '队' + i), groups, rounds:20, original:true });
    const appeared = new Set();
    for (let i=0;i<240;i++) {
      const label = s.activeName;
      assert.ok(!appeared.has(label));
      appeared.add(label);
      s.question();
      const right = s.q.right;
      if (i % 10 === 1) s.tick(s.delay);
      else s.choose(0, i % 10 === 0 ? (right+1)%4 : right);
      assert.equal(s.state, 'reveal');
      assert.equal(s.activeName, label);
      assert.deepEqual(s.log[i],[i+1,label, i%10===1?'超时':i%10===0?'答错':'答对']);
      s.next();
    }
    assert.ok(s.finished);
    assert.equal(s.errors.length,48);
    assert.equal(s.points,192*600);
    assert.equal(s.answered,240);
    assert.ok(s.members.every(p=>p.attempts===20));
    if (mode === 'raid') {
      assert.equal(s.defeated,1);
      assert.equal(s.members.reduce((n,p)=>n+p.damage,0),s.boss.max);
    }
  }
});

test('双人三状态暂停、超时、连续提交，战报只结算一次', () => {
  for (const mode of ['duel','coop']) {
    let reports=0;
    const s=make({mode,rounds:4,signal:e=>{if(e==='report')reports++}});
    for(let i=0;i<4;i++) {
      s.question();
      s.choose(0,s.q.right);
      s.choose(0,1-s.q.right);
      assert.equal(s.lead.answer,s.q.right);
      s.tick(0);
      assert.equal(s.left,s.delay);
      s.tick(s.left);
      s.choose(1,s.q.right);
      assert.equal(s.errors.at(-1).choice,'未作答');
      assert.equal(s.state,'reveal');
      s.next();
    }
    const totals=[s.points,s.answered,s.cash];
    s.conclude(true);
    s.next();
    s.tick(1/60);
    assert.equal(reports,1);
    assert.deepEqual([s.points,s.answered,s.cash],totals);
    assert.equal(s.aborted,false);
    assert.equal(s.correct,4);
    assert.equal(s.answered,8);
  }
});
