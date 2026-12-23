// Deterministic contracts for storage reuse, trail lifetime and shared Three.js resources.
import assert from 'node:assert/strict';
import * as T from 'three';
import { compact, slots, Flight, mods, workshop } from './flight.js';
import { flightMotion, impactPool } from './motion.js';
import { svg } from './icons.js';

for (const kind of [...Object.keys(mods), ...workshop.map(row => row[0])]) {
  assert.match(svg(kind), /<path d="M[0-9. ,A-Za-z-]+"/, `missing equipment icon ${kind}`);
}
console.log('PASS all supply gates, gear choices and workshop icons');

for (let mask = 0; mask < 256; mask++) {
  const list = Array.from({ length: 8 }, (_, i) => ({ i, keep: !!(mask & (1 << i)) }));
  const reference = list.filter((q) => q.keep);
  compact(list, (q) => q.keep);
  assert.equal(list.length, reference.length);
  list.forEach((v, i) => assert.equal(v, reference[i]));
}
const formation = slots(12, 0), points = formation.slice();
for (const x of [-0.91, 0, 0.91, 0.35]) {
  assert.equal(slots(12, x, formation), formation);
  assert.deepEqual(formation, slots(12, x));
  points.forEach((point, i) => assert.equal(point, formation[i]));
}
for (const n of [0, 2, 5, 12, 1]) assert.deepEqual(slots(n, 0.6, formation), slots(n, 0.6));
const game = new Flight([0, 5, 0, 5], () => {});
const { foes, shots, orbs, hazards } = game;
for (let i = 0; i < 720; i++) game.tick(1 / 90);
for (const [id, value] of Object.entries({ foes, shots, orbs, hazards })) assert.equal(game[id], value, id);
console.log('PASS stable compaction, reusable formations and in-place flight arrays');

const scene = new T.Scene();
const glow = (parent) => {
  const sprite = new T.Sprite(new T.SpriteMaterial());
  parent.add(sprite);
  return sprite;
};
const pool = impactPool(scene, glow);
const rings = scene.children.map((root) => root.children.find((m) => m.isMesh));
assert.equal(rings.length, 16);
assert.equal(new Set(rings.map((r) => r.geometry)).size, 1);
assert.equal(new Set(rings.map((r) => r.material)).size, 16);
for (let i = 0; i < 16; i++) pool.hit(i, 0, i === 0 ? 'boss' : 'fly');
pool.update(0.36);
assert.equal(scene.children.filter((o) => o.visible).length, 1);
pool.reset();
assert.ok(scene.children.every((o) => !o.visible));
scene.clear();
console.log('PASS 16 independent impact materials sharing one ring geometry');

let queries = 0, writes = 0;
const pref = { matches: false };
globalThis.window = { matchMedia: () => (queries++, pref) };
globalThis.document = { getElementById: () => ({ style: { setProperty() { writes++; } } }) };
globalThis.addEventListener = globalThis.removeEventListener = () => {};
const ships = Array.from({ length: 3 }, () => new T.Group().add(new T.Group()));
const motion = flightMotion(scene, { dataset: {} }, ships, glow);
const ribbons = scene.children.filter((o) => o.isMesh);
const lines = scene.children.find((o) => o.isLineSegments);
assert.equal(ribbons.length, 4);
assert.equal(lines.geometry.attributes.position.count, 208);
const frame = {
  ship: ships[0], pilot: 0, ship2: ships[1], partner: {}, state: { state: 'run', partner: 1 },
  camera: new T.PerspectiveCamera(), ratio: 1.5, width: 4, home: false,
};
const expected = [];
for (let i = 0; i < 320; i++) {
  const dt = i % 7 === 0 ? 0 : i < 150 ? 1 / 120 : i < 270 ? 1 / 60 : 1 / 15;
  frame.ship.position.set(i / 95, 1, i / 160);
  frame.t = i / 60;
  frame.dt = frame.pace = dt;
  frame.state.over = i % 80 < 20;
  motion.apply(frame);
  if (dt > 0) {
    for (const p of expected) { p.z += dt * (frame.state.over ? 18 : 11); p.age += dt; }
    while (expected.length && expected.at(-1).age > 0.43) expected.pop();
    expected.unshift({ x: i / 95 + 2.465, y: 1.144, z: i / 160 + 1.22, age: 0 });
    if (expected.length > 28) expected.pop();
  }
  for (const ribbon of ribbons) {
    assert.equal(ribbon.visible, expected.length >= 2);
    assert.equal(ribbon.geometry.drawRange.count, Math.max(0, expected.length - 1) * 6);
  }
  const attr = ribbons[0].geometry.attributes;
  expected.forEach(({ x, y, z, age }, j) => {
    const w = 0.081 + age * 0.21;
    const data = new Float32Array([x - w, y, z, x + w, y, z]);
    assert.deepEqual(attr.position.array.subarray(6 * j, 6 * j + 6), data);
    assert.equal(attr.uv.getY(2 * j), Math.fround(age / 0.43));
  });
}
assert.ok(lines.visible);
pref.matches = true;
motion.apply(frame);
assert.ok(!lines.visible && ribbons.every((o) => !o.visible));
pref.matches = false;
motion.apply(frame);
assert.ok(lines.visible && ribbons.every((o) => !o.visible));
motion.apply(frame);
assert.ok(ribbons.every((o) => o.visible));
frame.home = true;
for (let i = 0; i < 60; i++) motion.apply(frame);
assert.equal(queries, 1);
assert.equal(writes, 2);
motion.dispose();
console.log('PASS 104 speed lines, 4 trails across 320 frames, motion preferences and sky updates');

import { writeTransform, FrameWindow } from './rendering.js';
const instanced = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 8);
const model = new T.Object3D();
const reference = new Float32Array(16);
for (let i = 0; i < 30000; i++) {
  const angle = i % 7 === 0 ? 0 : 15 * Math.sin(i * .011);
  const x = i * .125, y = i * .1, z = 3 - i * .2, sx = (i%11) * .37, sy = 1 + i * .001, sz = .5 * i;
  model.position.set(x,y,z);
  model.scale.set(sx,sy,sz);
  model.rotation.set(0,angle,0);
  model.updateMatrix();
  model.matrix.toArray(reference);
  const slot = i%8, attr = instanced.instanceMatrix.array;
  writeTransform(attr, slot, x, y, z, sx, sy, sz, angle);
  for (let j=0;j<16;j++) assert.ok(reference[j] === attr[slot*16+j], `transform ${i}, component ${j}`);
}
console.log('PASS 30,000 particle matrices against full Three.js transforms');
const cadence = new FrameWindow();
assert.equal(cadence.read(),null);
let clock = 0;
for (let i=0;i<601;i++) cadence.frame(clock+=1000/60);
assert.ok(Math.abs(cadence.read().fps - 60) < .0001);
assert.ok(cadence.read().seconds <= 10.00001 && cadence.read().seconds > 9.98);
const beforePause = cadence.read();
cadence.stop();cadence.frame(clock+=50000);
assert.deepEqual(cadence.read(),beforePause);
cadence.frame(clock+=70);
assert.equal(cadence.read().slow,1);
for(let i=0;i<3400;i++)cadence.frame(clock+=1000/120);
assert.equal(cadence.read().slow,0);
assert.ok(Math.abs(cadence.read().fps-120)<.001);
cadence.reset();assert.equal(cadence.read(),null);
console.log('PASS rolling frame statistics, hidden intervals, hitches and display changes');
