// Transparent offline renders for Canvas fallback and mission illustrations.
import * as T from 'three';
import { interceptor, dreadnought, strikeDrone, evolveWings } from './interceptor.js';
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0, 0);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(38, 1, 0.05, 100);
const jets = [0, 1, 2].map((i) => {
  let a = interceptor(i);
  evolveWings(a, i);
  return a;
});
const bosses = [0, 1, 2].map(dreadnought);
const foes = [0, 1, 2, 3].map((i) => strikeDrone(i, jets[0].skin));
window.renderVehicle = ([mode, i, level]) => {
  const large = mode === 'hero',
    side = mode === 'angle' || mode === 'reverse',
    boss = mode === 'boss',
    enemy = mode === 'drone',
    view = large || side;
  const model = boss ? bosses[i] : enemy ? foes[i] : jets[i];
  const w = large ? 1680 : enemy ? 224 : boss ? 960 : side ? 692 : 512,
    h = large ? 960 : enemy ? 180 : boss ? 520 : side ? 484 : 432;
  const d = large ? 16.7 : boss ? 9.3 : enemy ? 3.55 : side ? 6.87 : 7.72;
  camera.aspect = w / h;
  camera.position.set(0, 0, d);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  scene.clear();
  scene.add(model);
  model.position.set(0, boss ? -0.29 : view ? 0.045 : 0.028, 0);
  model.scale.setScalar(1);
  if (!boss && !enemy) {
    model.parts.forEach((v, j) => (v.visible = j + 2 <= level));
    model.rotation.set(
      view ? -0.38 : 0.65,
      view ? (mode === 'reverse' ? -2.112 : 2.112) : 0,
      view ? (mode === 'reverse' ? -0.32 : 0.32) : 0,
      'YXZ',
    );
    model.skin.uniforms.sun.value.set(0.5, 0.62, -0.61).normalize();
    model.scale.setScalar((level === 6 ? 0.522 : level >= 3 ? 0.73 : 0.935) * (large ? 3.02 : 1));
  } else if (boss) {
    model.rotation.set(0.14, -0.075, 0.034, 'YXZ');
    model.plating.forEach((part, k) => (part.visible = k >= level));
  } else {
    model.rotation.x = 0.29;
    model.rotation.z = 0.047;
    model.scale.setScalar(0.94);
  }
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
