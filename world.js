import { gateX, gateColors, gateDepth, gateHalfSpan, gateOpacity, gateHeightScale, pilotScale } from './lanes.js';
import { patrolFrame, carrierDepth } from './patrol.js';
import { makeFittings } from './fleet-rig.js';
import { writeTransform } from './rendering.js';
import { emblem } from './campaign.js';
import { comfort, flashGain } from './session.js';
import { orbitalTraffic } from './orbit.js';
import { flightMotion, impactPool, hitMarkerPool } from './motion.js';
import { createValley } from './valley.js';
import { interceptor, dreadnought, strikeDrone, evolveWings } from './interceptor.js';
import { slots } from './flight.js';
import { starEffects } from './star-fx.js';
import { transitMesh, flagshipRig } from './sector-geometry.js';
import * as T from 'three';
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos,
  clamp = (a, l, h) => Math.min(h, Math.max(l, a));
let seed = 1341;
function rand(lo = 0, hi = 1) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return lo + ((hi - lo) * seed) / 4294967296;
}
// Combine the solid panels into a single, flat shaded mesh for each vehicle or scenery block.
const lit = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.52,
  metalness: 0.22,
  side: T.DoubleSide,
  flatShading: true,
});
const lamp = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
const cache = new Map();
function color(c) {
  if (!cache.has(c)) cache.set(c, new T.Color(c));
  return cache.get(c);
}
const group = (parent) => {
  const g = new T.Group();
  parent?.add(g);
  return g;
};
function object(build) {
  const v = [[], []],
    c = [[], []];
  function face(t, pts, light = 0) {
    const m = +!!light,
      col = color(t);
    for (let i = 2; i < pts.length; i++)
      for (const p of [pts[0], pts[i - 1], pts[i]]) {
        v[m].push(...p);
        c[m].push(col.r, col.g, col.b);
      }
  }
  function side(a, b, t, l) {
    for (let j = 0; j < a.length; j++) {
      let k = (j + 1) % a.length;
      face(Array.isArray(t) ? t[j % t.length] : t, [a[j], a[k], b[k], b[j]], l);
    }
  }
  function plate(t, pts, d = 0.08, s = '#203350', l = 0) {
    const b = pts.map(([x, y, z]) => [x, y - d, z]);
    face(t, pts, l);
    if (d) {
      face(s, b);
      side(pts, b, s, l);
    }
  }
  function box(t, x, y, z, w, h, d, l = 0) {
    plate(
      t,
      [
        [x - w / 2, y + h / 2, z - d / 2],
        [x - w / 2, y + h / 2, z + d / 2],
        [x + w / 2, y + h / 2, z + d / 2],
        [x + w / 2, y + h / 2, z - d / 2],
      ],
      h,
      t,
      l,
    );
  }
  function tube(t, x, y, z, r1, r2, h, n = 8, l = 0) {
    const ring = (r, yy) =>
      Array.from({ length: n }, (_, i) => [x + r * cos((i * 2 * pi) / n), yy, z + r * sin((i * 2 * pi) / n)]);
    const a = ring(r1, y),
      b = ring(r2, y + h);
    side(a, b, t, l);
    face(Array.isArray(t) ? t[0] : t, b, l);
  }
  function hull(x, rows, palette, l = 0) {
    let last;
    for (const [z, w, y, h, dx = 0] of rows) {
      let p = [
        [-0.52, 1],
        [0.52, 1],
        [1, 0.29],
        [0.85, -0.56],
        [0.44, -1],
        [-0.44, -1],
        [-0.85, -0.56],
        [-1, 0.29],
      ].map(([a, b]) => [x + a * w + dx, y + b * h, z]);
      if (last) side(last, p, palette, l);
      else face(palette[0], p, l);
      last = p;
    }
    face(palette[0], last, l);
  }
  build({ face, box, plate, tube, hull, side });
  let g = group();
  for (let i = 0; i < 2; i++) {
    if (!v[i].length) continue;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v[i], 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(c[i], 3));
    geo.computeVertexNormals();
    g.add(new T.Mesh(geo, i ? lamp : lit));
  }
  return g;
}
const white = '#f6fbff',
  gray = '#93a8c5',
  black = '#12203a',
  dark = '#293756',
  pearl = '#dfeaff',
  sun = '#ffb734',
  cyan = '#6efaff';
const schemes = [
  ['#ff2c18', '#9c1b19', '#62faff'],
  ['#a34bff', '#472090', '#ff8deb'],
  ['#0b81f6', '#123b97', '#6fffff'],
];
function softMap() {
  const can = document.createElement('canvas');
  can.width = can.height = 128;
  const c = can.getContext('2d'),
    grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [t, a] of [
    [0, 1],
    [0.1, 0.83],
    [0.32, 0.29],
    [0.63, 0.084],
    [1, 0],
  ])
    grad.addColorStop(t, `rgba(255,255,255,${a})`);
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(can);
}
const soft = softMap();
function glow(g, x, y, z, t, w, h = w, opacity = 0.85) {
  let s = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color: t,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity,
    }),
  );
  g.add(s);
  s.scale.set(w, h, 1);
  s.position.set(x, y, z);
  return s;
}
// Planet and rings drawn locally. The original NOVA sky remains visible through the atmosphere.
function runway() {
  return object(({ box, plate, face }) => {
    box('#071833', 0, -0.29, 0, 11.4, 0.42, 24);
    for (let i = -2; i < 2; i++)
      for (let z = -9; z < 12; z += 6) {
        const x = i * 2.7 + 1.35;
        box((z + i) % 3 ? '#152a4d' : '#142745', x, -0.072, z, 2.65, 0.124, 5.93);
        box('#3c5685', x + 1.26, -0.004, z, 0.038, 0.01, 5.72);
        box('#3c5685', x, 0.001, z + 2.83, 2.36, 0.009, 0.037);
        for (const d of [-1, 1]) {
          box('#142743', x + d * 1.08, 0.002, z - 2.62, 0.11, 0.012, 0.22);
          box('#6582a7', x + d * 0.92, 0.003, z - 2.67, 0.028, 0.01, 0.14);
        }
      }
    for (let z = -10; z < 12; z += 4)
      for (let s of [-1, 1]) {
        box('#394876', s * 5.66, 0.12, z, 0.56, 0.44, 3.92);
        box('#141b42', s * 5.66, 0.369, z, 0.35, 0.076, 3.95);
        box('#41d7fa', s * 5.63, 0.41, z, 0.115, 0.026, 3.79, 1);
        box('#9af4ff', s * 5.278, 0.046, z, 0.067, 0.047, 3.85, 1);
        box('#285283', s * 2.7, 0.022, z, 0.062, 0.044, 2.9, 1);
        box('#ffb34c', s * 4.99, 0.027, z - 0.55, 0.16, 0.029, 0.41, 1);
        box('#ffb34c', s * 4.99, 0.027, z - 1.15, 0.16, 0.029, 0.41, 1);
        for (let j = 0; j < 5; j++) {
          const x = s * (3.6 + j * 0.175);
          plate(
            j < 1 ? '#8be9ff' : '#3d6083',
            [
              [x, 0.022, z],
              [x + 0.084 * s, 0.022, z - 0.132],
              [x + 0.084 * s, 0.022, z + 0.38],
              [x, 0.022, z + 0.512],
            ],
            0.004,
            '#132237',
            1,
          );
        }
        box('#03142e', s * 1.31, 0.024, z, 0.28, 0.007, 3.85);
        box('#224667', s * 1.31, 0.032, z, 0.23, 0.01, 3.78);
        for (let j = 0; j < 8; j++) box('#122236', s * 1.31, 0.044, z - 1.75 + j * 0.49, 0.23, 0.014, 0.043);
        if (z === -6 || z === 6) {
          plate(
            '#5989bf',
            [
              [0, 0.022, z - 0.4],
              [s * 0.51, 0.022, z + 0.014],
              [s * 0.51, 0.022, z + 0.23],
              [0, 0.022, z - 0.19],
            ],
            0,
            0,
            1,
          );
        }
      }
    for (let s of [-1, 1]) {
      box(dark, 6.62 * s, -0.12, 0, 3, 0.68, 1.8);
      box(gray, 7.75 * s, 0.42, 0, 1.04, 0.9, 1.77);
      box(sun, 7.75 * s, 0.86, 0, 1.06, 0.1, 1.82, 1);
    }
  });
}
function runwayArc() {
  return object(({ face }) => {
    for (let s of [-1, 1])
      for (let j = 0; j < 17; j++) {
        let a = (pi * j) / 34,
          b = (pi * (j + 1)) / 34;
        const point = (r, a, z = 0) => [s * r * cos(a), r * sin(a) - 0.3, z];
        for (let [r, q, t, l] of [
          [7.55, 8.26, j % 3 ? dark : '#546e94', 0],
          [7.46, 7.55, j % 3 ? '#48dcff' : white, 1],
          [8.35, 8.39, sun, 1],
        ]) {
          face(t, [point(r, a), point(q, a), point(q, b), point(r, b)], l);
        }
        face('#182c50', [point(7.55, a), point(7.55, b), point(7.55, b, -0.85), point(7.55, a, -0.85)]);
        if (j % 4 === 1)
          face(sun, [point(7.86, a, 0.03), point(8.15, a, 0.03), point(8.15, b, 0.03), point(7.86, b, 0.03)], 1);
      }
  });
}
function assemble(ship, level, clock) {
  for (let i = 0; i < ship.parts.length; i++) {
    const m = ship.parts[i];
    m.visible = level >= i + 2;
    if (m.visible && i === 4) m.scale.setScalar(1 + 0.058 * Math.sin(6.8 * clock));
  }
}
export function createWorld(canvas, quality = 'auto', onBufferChange) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(49, 1, 0.12, 180);
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  scene.fog = new T.FogExp2('#7277be', 0.021);
  scene.add(new T.HemisphereLight(0xfffdff, 0xb7caff, 1.69));
  const key = new T.DirectionalLight(0xffe0ba, 2.9);
  key.position.set(-7, 12, 5);
  scene.add(key);
  const rim = new T.DirectionalLight(0x77dfff, 3.5);
  rim.position.set(3, 4, -6);
  scene.add(rim);
  const valley = createValley(scene, object, glow);
  const run = group(scene),
    segment = runway();
  const orbit = orbitalTraffic(run, object, glow);
  let fpsSeconds = 0,
    fpsFrames = 0,
    autoScale = 1,
    lastQuality = 0;
  const paths = [], transit = new Map(), carrierParts = new Map();
  let archGroup, archIndex, bossRig;
  function selectArches(region) {
    const key = region?.index ?? -1;
    if (key === archIndex) return;
    if (archGroup) archGroup.visible = false;
    archIndex = key;
    if (!transit.has(key)) {
      const array = group(run);
      const arch = region ? transitMesh(region, object) : runwayArc();
      array.add(arch);
      for (let i = 1; i < 5; i++) array.add(arch.clone());
      transit.set(key, array);
    }
    archGroup = transit.get(key);
    archGroup.visible = true;
  }
  selectArches(null);
  for (let i = 0; i < 5; i++) {
    let s = segment.clone();
    run.add(s);
    paths.push(s);
  }
  const portal = glow(run, 0, 1, -71, '#c9f6ff', 32, 14, 1);
  const stars = new T.BufferGeometry(),
    positions = [],
    tints = [];
  for (let i = 0; i < 780; i++) {
    positions.push((rand() - 0.5) * 76, rand() * 30 - 10, rand() * 90 - 70);
    tints.push(1, 0.72 + rand() * 0.28, 0.3 + rand() * 0.7);
  }
  stars.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  stars.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  const dust = new T.Points(
    stars,
    new T.PointsMaterial({
      size: 0.045,
      vertexColors: true,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  const mist = new T.BufferGeometry();
  const vapor = [];
  for (let i = 0; i < 360; i++) vapor.push((rand() - 0.5) * 25, rand() * 14 - 2, rand() * 34 - 24);
  mist.setAttribute('position', new T.Float32BufferAttribute(vapor, 3));
  const snowfall = new T.Points(
    mist,
    new T.PointsMaterial({
      size: 0.115,
      map: soft,
      opacity: 0.85,
      color: 0xcaefff,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(snowfall);
  const outfit=makeFittings(object);
  function independentSkin(m){
    return new T.ShaderMaterial({side:m.side,vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,
      uniforms:{markings:m.uniforms.markings,sun:m.uniforms.sun,dye:{value:new T.Color(0)}}});
  }
  function makeShip(a,i,master=null){
    // Identical airframes may fly together. Keep geometry and markings shared,
    // but give the second pilot independent paint, exhaust, wings and position.
    const o=master?new T.Group():interceptor(i);
    if(master){
      o.skin=independentSkin(master.skin);
      o.add(new T.Mesh(master.children[0].geometry,o.skin));
      o.parts=master.parts.map(p=>new T.Mesh(p.geometry,o.skin));
      o.add(...o.parts);
    }
    o.jetLights=[];o.stockJet=a[2];
    scene.add(o);
    let thrusters = group(o);
    for (let s of [-1, 1]) {
      const x = 0.704 * s;
      o.jetLights.push(glow(o, x, 0.04, 1.98, a[2], 1.36, 1.36, 0.74));
      glow(o, x, 0.04, 1.99, '#ffffff', 0.58, 0.55, 0.94);
      const plume = new T.Mesh(
        new T.PlaneGeometry(0.74, 6.2),
        new T.ShaderMaterial({
          uniforms: { tone: { value: new T.Color(a[2]).convertLinearToSRGB() } },
          transparent: true,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          depthWrite: false,
          vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `varying vec2 st;uniform vec3 tone;void main(){float x=(st.x-.5)*2.,y=1.-st.y;
        float core=exp(-x*x*(14.+20.*y))*pow(1.-y,4.5);
        float aura=exp(-x*x*3.8)*(1.-y)*(1.-y);
        gl_FragColor=vec4(mix(tone,vec3(1.),core),core*1.6+aura*.64);}`,
        }),
      );
      plume.rotation.x = -Math.PI / 2;
      plume.position.set(x, 0.046, 5.038);
      thrusters.add(plume);
      const vertical = plume.clone();
      vertical.rotation.z = 0;
      vertical.rotateY(Math.PI / 2);
      thrusters.add(vertical);
      for (let j = 0; j < 4; j++)
        glow(thrusters, x, 0.043, 2.14 + 0.38 * j, a[2], 1.14 - 0.14 * j, 1.07 - 0.12 * j, 0.27);
    }
    o.exhaust = thrusters;
    if(!master)evolveWings(o, i);
    return o;
  }
  const ships=schemes.map((a,i)=>makeShip(a,i)),twins=[];
  const neutral=independentSkin(ships[0].skin);
  const motion = flightMotion(scene, canvas, ships, glow);
  const clonePool = (proto, n) =>
    Array.from({ length: n }, () => {
      const o = proto.clone();
      scene.add(o);
      o.visible = false;
      return o;
    });
  const foe = strikeDrone(0, neutral),
    escort = strikeDrone(3, neutral);
  glow(foe, 0, 0.16, 0.55, '#ff3333', 1.15);
  glow(escort, 0, 0.13, 0.5, cyan, 0.86);
  const mobs = [foe, strikeDrone(1, neutral), strikeDrone(2, neutral)].map((obj, i) =>
      clonePool(obj, i ? 18 : 44),
    ),
    wings = clonePool(escort, 12);
  // Allocate insignia only when the advanced expedition first encounters a special unit.
  const specialMarks = [], badgeMaterials = new Map();
  function badge(role, index, obj, unit, armored) {
    let material = badgeMaterials.get(role);
    if (!material) {
      const map = new T.CanvasTexture(emblem(role));
      map.colorSpace = T.SRGBColorSpace;
      material = new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
      badgeMaterials.set(role,material);
    }
    let sp = specialMarks[index];
    if (!sp) {
      sp = specialMarks[index] = new T.Sprite(material);
      scene.add(sp);
    }
    sp.material = material;
    sp.visible = true;
    sp.position.copy(obj.position);
    sp.position.y += 0.86 * unit;
    sp.position.z -= 0.56 * unit;
    sp.scale.setScalar(unit * (armored ? 0.82 : 0.69));
  }
  const bosses = [0, 1, 2].map((i) => {
    let b = dreadnought(i);
    for (let d of [-1, 1]) glow(b, d * 1.519, 0.18, 0.79, '#ff8433', 1.58, 0.37, 0.39);
    b.core = glow(b, 0, 0.15, 1.85, '#ffac36', 2.5);
    scene.add(b);
    return b;
  });
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(2, 2).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      color: 0x020923,
      map: soft,
      transparent: true,
      depthWrite: false,
      opacity: 0.87,
    }),
    100,
  );
  scene.add(shadows);
  shadows.frustumCulled = false;
  const shots = new T.InstancedMesh(new T.SphereGeometry(0.58, 8, 5), new T.MeshBasicMaterial(), 700),
    bits = new T.InstancedMesh(new T.IcosahedronGeometry(0.92, 0), new T.MeshBasicMaterial(), 520);
  const ribbons = new T.InstancedMesh(shots.geometry, shots.material, 1024),
    meteors = new T.InstancedMesh(bits.geometry, bits.material, 24);
  scene.add(shots, bits, ribbons, meteors);
  for (const mesh of [ribbons, meteors]) {
    mesh.frustumCulled = false;
    mesh.setColorAt(0, color(white));
  }
  // Prime the coloured instance variant even when the first frame has no particles.
  shots.setColorAt(0, color(white));
  bits.setColorAt(0, color(white));
  bits.frustumCulled = shots.frustumCulled = false;
  for (const mesh of [shadows, shots, bits, ribbons, meteors]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.shades = new Array(mesh.instanceColor.count);
      mesh.changedColors = 0;
    }
  }
  const warning = object(({ box }) => {
    for (let i = 0; i < 9; i++) {
      for (let j of [-1, 1]) box('#ff524a', j * 0.49, 0.02, 3.7 - i * 1.55, 0.014, 0.015, 0.96, 1);
    }
  });
  scene.add(warning);
  const zone = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      color: 0xff204b,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
      side: T.DoubleSide,
    }),
  );
  scene.add(zone);
  const flash = glow(scene, 0, 1.2, 0, cyan, 5);
  const risks = [[warning, zone]];
  for (let i = 1; i < 5; i++) {
    const copy = zone.clone();
    copy.material = zone.material.clone();
    const risk = [warning.clone(), copy];
    risks.push(risk);
    scene.add(...risk);
  }
  // Each side can pass a gate independently. Keep the gate opacity separate
  // from the opaque materials shared by aircraft and scenery.
  const gateMaterials = [0,1].map(()=>[lit,lamp].map(source=>{
    const m=source.clone();
    m.transparent=true;
    m.forceSinglePass=true;
    return m;
  }));
  const gates = [...gateColors,...gateColors].map((tint,k)=>{
    const hoop=object(({box,plate})=>{
      for(const d of [-1,1]){
        box('#103454',d*.95,1.12,0,.071,2.26,.11);
        box(tint,d*.926,1.14,.074,.033,2.21,.058,1);
        box('#e1fdff',d*.898,1.98,.079,.021,.42,.062,1);
        box(tint,d*.79,.11,.02,.31,.19,.17,1);
        plate('#395579',[[d*.96,2.25,-.1],[d*.62,2.25,-.08],[d*.44,2.25,.1],[d*.96,2.25,.13]],.21);
        box(tint,d*.75,2.26,.11,.38,.08,.08,1);
      }
      box(tint,0,.09,.03,1.87,.05,.07,1);
      box(tint,0,2.28,0,1.89,.05,.07,1);
    });
    hoop.children.forEach((mesh,i)=>{mesh.material=gateMaterials[k>>2][i]});
    scene.add(hoop);return hoop;
  });
  const fences = [-1, 1].map((s) => {
    let a = object(({ box }) => {
      for (let k of [-1, 1]) {
        box(dark, k * 2.42, 1.2, 0, 0.14, 2.4, 0.21);
        box(s < 0 ? cyan : '#d996ff', k * 2.42, 1.19, 0.11, 0.082, 2.39, 0.05, 1);
      }
      box(s < 0 ? cyan : '#ebaeff', 0, 0.065, 0, 4.9, 0.06, 0.12, 1);
    });
    scene.add(a);
    return a;
  });
  let fieldOffset, W,
    H,
    ratio,
    port,
    width = 4,
    t = 0,
    scroll = 0;
  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const cap = quality === 'high' ? 4000000 : quality === 'medium' ? 1450000 : 2500000 * autoScale;
    const pixels = Math.min(quality === 'high' ? 2 : 1.8, devicePixelRatio, Math.sqrt(cap / (w * h)));
    // Reassigning even the same canvas size reallocates its drawing buffer.
    if (w === W && h === H && pixels === renderer.getPixelRatio()) return false;
    W = w;
    H = h;
    ratio = W / H;
    port = ratio <= 1;
    width = clamp(ratio * 3.32, 1.03, 4);
    fieldOffset=undefined;
    camera.aspect = ratio;
    camera.fov = port ? 59 : 49;
    camera.updateProjectionMatrix();
    // setPixelRatio also resizes the drawing buffer. Commit both dimensions just once.
    const oldWidth = canvas.width, oldHeight = canvas.height;
    renderer.setDrawingBufferSize(W, H, pixels);
    if (canvas.width !== oldWidth || canvas.height !== oldHeight) onBufferChange?.();
    return true;
  }
  resize();
  const coin = object(({ face, side }) => {
    const ring = (z) =>
      Array.from({ length: 24 }, (_, i) => [0.31 * sin((i * pi) / 12), 0.31 * cos((i * pi) / 12), z]);
    side(ring(0.035), ring(-0.035), '#ed6e00', 1);
    for (let s of [-1, 1]) {
      face('#fff293', ring(0.035 * s), 1);
      face(
        '#ff9811',
        ring(0.04 * s).map(([x, y, z]) => [x * 0.84, y * 0.84, z]),
        1,
      );
      for (let j = 0; j < 4; j++) {
        const a = (j * pi) / 2;
        face(
          '#fffada',
          [
            [0, 0, 0.05 * s],
            [0.07 * cos(a) - 0.07 * sin(a), 0.07 * sin(a) + 0.07 * cos(a), 0.05 * s],
            [0.23 * cos(a), 0.23 * sin(a), 0.05 * s],
            [0.07 * cos(a) + 0.07 * sin(a), 0.07 * sin(a) - 0.07 * cos(a), 0.05 * s],
          ],
          1,
        );
      }
    }
  });
  glow(coin, 0, 0, 0.08, '#ffe121', 1.3);
  const gems = clonePool(coin, 4);
  const shield = new T.Mesh(
    new T.SphereGeometry(1, 28, 16),
    new T.MeshBasicMaterial({ color: 0x8befff, transparent: true, opacity: 0.17, depthWrite: false }),
  );
  scene.add(shield);
  const shieldRim = new T.Mesh(
    new T.TorusGeometry(1, 0.013, 5, 48),
    new T.MeshBasicMaterial({ color: 0xafffff, transparent: true, opacity: 0.86 }),
  );
  const mateShield = shield.clone(), mateRim = shieldRim.clone();
  mateShield.material = shield.material.clone();
  mateShield.material.opacity = 0.12;
  scene.add(shieldRim, mateShield, mateRim);
  const ring = new T.Mesh(
    new T.TorusGeometry(1, 0.025, 6, 72),
    new T.MeshBasicMaterial({ color: 0xaaffff, transparent: true }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  const lock = new T.Mesh(new T.TorusGeometry(0.79, 0.038, 6, 28), new T.MeshBasicMaterial({ color: 0xffdc3c }));
  scene.add(lock);
  const depth = (z) => 2.8 - 18.5 * z;
  const V = new T.Vector3();
  const impacts = impactPool(scene, glow);
  const markers = hitMarkerPool(scene);
  const circuits = [], particles = [], sparks = [], formation = [], counts = [0, 0, 0], empty = [];
  const dustTint = dust.material.color.clone();
  let shake = 0, lastArea, lastHome, flashColor, ns = 0;
  function at(mesh, i, x, y, z, sx, sy, sz, shade, rot = 0) {
    writeTransform(mesh.instanceMatrix.array, i, x, y, z, sx, sy, sz, rot);
    if (shade && mesh.shades[i] !== shade) {
      mesh.shades[i] = shade;
      mesh.setColorAt(i, color(shade));
      mesh.changedColors = i + 1;
    }
  }
  let ribbonCount = 0, meteorCount = 0;
  function trailSegment(x0, z0, x1, z1, thickness, tint, altitude) {
    if (ribbonCount >= ribbons.instanceMatrix.count) return;
    const dx = (x1 - x0) * width, dz = (z0 - z1) * 18.5;
    at(ribbons, ribbonCount++, (x0 + x1) * width * .5, altitude, depth((z0 + z1) * .5),
      thickness, thickness, Math.hypot(dx, dz) + thickness * .57, tint, Math.atan2(dx, dz));
  }
  function rock(x, z, radius, travel) {
    if (meteorCount + 3 > meteors.instanceMatrix.count) return;
    const r = radius * (0.82 + 0.37 * travel), sx = x * width, sy = 1.12 + (1 - travel) * 2, sz = depth(z);
    at(meteors, meteorCount++, sx, sy, sz, r, r * .91, r * 1.19, '#ff7134', travel * 6);
    at(meteors, meteorCount++, sx + r * .13, sy + r * .19, sz, r, r, r, '#733f41', travel * 7);
    at(meteors, meteorCount++, sx - r * .42, sy - r * .19, sz, r * .78, r * .71, r, '#30192a', travel * 5);
  }
  function shadow(x, z, size) {
    if (ns < shadows.instanceMatrix.count) at(shadows, ns++, x, 0.045, z, size, 1, size);
  }
  // Three.js ranges are in attribute components, not instances or bytes.
  function markActive(attr, count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
  function commitInstances(mesh, count) {
    mesh.count = count;
    if (!count) return;
    markActive(mesh.instanceMatrix, count);
    if (mesh.changedColors) {
      markActive(mesh.instanceColor, mesh.changedColors);
      mesh.changedColors = 0;
    }
  }
  function effect(type, e) {
    if (type === 'reset') {
      impacts.reset();
      markers.reset();
      motion.reset?.();
      for (const p of particles) sparks.push(p);
      circuits.length = particles.length = 0;
      shake = 0;
      return;
    }
    if (type === 'arc') {
      circuits.push({ a: e[0], b: e[1], life: 0.16 });
      return;
    }
    if (type === 'hurt') {
      // Keep impact feedback while avoiding a high-frequency camera jump.
      shake = motionPreference.matches || !comfort.shake ? 0 : 0.22;
      return;
    }
    if (type === 'pulse') {
      shake = motionPreference.matches || !comfort.shake ? 0 : 0.11;
      return;
    }
    if (type === 'equip') {
      const ex = (e?.x ?? 0) * width, ez = depth(e?.z ?? 0);
      markers.pickup(ex, 1.12, ez, '#63f2ff');
      for (let i = 0; i < 16 && particles.length < 510; i++) {
        const a = rand(0, 2 * pi);
        const p = sparks.pop() || {};
        p.x = e?.x ?? 0;
        p.z = ez;
        p.y = 1.15;
        p.dy = rand(1.4, 4.4);
        p.dx = cos(a) * rand(0.14, 0.52);
        p.dz = sin(a) * rand(0.8, 3.6);
        p.life = rand(0.32, 0.72);
        p.color = i % 2 === 0 ? '#63f2ff' : white;
        p.r = rand(0.06, 0.15);
        particles.push(p);
      }
      return;
    }
    if (type === 'spark') markers.mark(e.x * width, 1.18, depth(e.z), !!e.crit);
    if (type === 'orb') markers.pickup(e.x * width, 1.12, depth(e.z), '#ffe46b');
    if (type === 'boom') {
      impacts.hit(e.x * width, depth(e.z), e.kind);
      if (comfort.shake && !motionPreference.matches) {
        shake = Math.max(shake, e.kind === 'boss' ? 0.16 : e.kind === 'tank' ? 0.055 : 0.024);
      }
    }
    let size = type === 'boom' ? (e.kind === 'boss' ? 94 : e.kind === 'tank' ? 24 : 16) : type === 'orb' ? 22 : 4;
    for (let i = 0; i < size && particles.length < 510; i++) {
      const a = rand(0, 2 * pi),
        power = size > 50 ? 2.6 : type === 'boom' && e.kind === 'tank' ? 1.35 : 1;
      const p = sparks.pop() || {};
      p.x = e.x;
      p.z = depth(e.z);
      p.y = 1.18;
      p.dy = rand(0, 5) * power;
      p.dx = cos(a) * rand(0.09, 0.56) * power;
      p.dz = sin(a) * rand(1, 5) * power;
      p.life = rand(0.4, 1.05);
      p.color =
        i % 3 === 0
          ? white
          : type === 'orb'
            ? sun
            : type === 'spark'
              ? e.crit
                ? '#ff69d4'
                : e.tint || '#ffe362'
              : i % 2 === 0
                ? '#ff9d3b'
                : '#ff6726';
      p.r = rand(0.06, 0.19) * power;
      particles.push(p);
    }
  }
  const servicePoints = [
    [-1.38, -0.045, -0.08],
    [0.01, 0.37, -0.29],
    [-0.71, 0.24, 1.57],
    [-2.38, 0.05, 0.91],
  ];
  // Queue shader links once, after the first visible frame. No render target, readback,
  // or hidden advance of the physics clock. Queued work is cancelled on display swaps.
  let warmup = null, primed = false;
  function primeFlight() {
    warmup = null;
    if (renderer.getContext().isContextLost()) return;
    renderer.compile(scene, camera);
    // Some ANGLE backends defer shader linking until a program is queried. Request
    // completion without blocking, then fetch the cached uniforms one program per task.
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
    const pending = renderer.info.programs.slice();
    let attempts = 0;
    function poll() {
      warmup = null;
      if (renderer.getContext().isContextLost() || ++attempts > 360) return;
      for (let i = 0; i < pending.length; i++) {
        const program = pending[i];
        if (!program.isReady()) continue;
        program.getUniforms();
        pending.splice(i, 1);
        break;
      }
      if (pending.length) warmup = setTimeout(poll, 9);
    }
    poll();
  }
  // Only the visible roots need a world transform. Descendants of a hidden pool entry
  // are updated normally on the very first frame in which it becomes visible again.
  scene.matrixWorldAutoUpdate = false;
  scene.matrixAutoUpdate = false;
  function draw(dt, state, pilot, zoneIndex = 0) {
    if (quality === 'auto' && state?.state === 'run' && dt > 0) {
      fpsSeconds += dt;
      fpsFrames++;
      lastQuality += dt;
      if (fpsSeconds > 2.8) {
        const fps = fpsFrames / fpsSeconds;
        let want = autoScale;
        if (fps < 29) want = Math.max(0.38, autoScale * 0.68);
        else if (fps > 53 && lastQuality > 14) want = Math.min(1, autoScale + 0.17);
        if (want !== autoScale) {
          autoScale = want;
          lastQuality = 0;
          resize();
        }
        fpsSeconds = fpsFrames = 0;
      }
    }
    const home = !state,
      area = state?.zone ?? zoneIndex,
      stellar = area === 2;
    const reading = state?.state === 'question' || !!state?.challenge;
    dt *= reading && state.readPause ? 0 : (state?.motionScale ?? 1);
    const pace = !state?.auto && state?.state === 'reveal' ? 0 : state?.state === 'clear' ? dt * 0.31 : dt;
    t += dt;
    scroll += pace * (home ? 2.8 : state?.over ? 14 : 9.4);
    dust.visible = stellar;
    valley(pace, home, area, scroll, width / 4, quality === 'medium' || autoScale < 0.55);
    const region = state?.region, environment = region || area;
    if (environment !== lastArea) {
      scene.fog.density = stellar ? 0.018 : 0.024;
      scene.fog.color.set(region?.horizon || (stellar ? '#7277be' : area === 1 ? '#ffb680' : '#b4e5ff'));
      dust.material.color.set(region?.tone || dustTint);
      lastArea = environment;
    }
    snowfall.visible = !!state && (!!state.freeze || region?.index === 2 || state.mission === 2 || state.mission === 3);
    if (snowfall.visible) {
      snowfall.position.y = 1 - ((scroll * 0.12) % 4);
      snowfall.position.x = sin(t) * 0.42;
      snowfall.rotation.z = sin(t * 0.5) * 0.08;
      snowfall.material.size = state.mission === 3 ? 0.068 : 0.145;
    }
    const unit = Math.min(1, ratio * 1.08);
    const ship = ships[pilot];
    if (home !== lastHome) {
      for (const o of ships) o.skin.uniforms.sun.value.set(home ? 0.65 : -0.43, home ? 0.43 : 0.77, -0.71).normalize();
      lastHome = home;
    }
    const partner = state?.second;
    const wingIndex = state?.partner ?? (pilot + 1) % 3;
    const same=partner && wingIndex===pilot;
    const mate=same?(twins[pilot]??=makeShip(schemes[pilot],pilot,ship)):ships[wingIndex];
    for (let i=0;i<ships.length;i++){
      ships[i].visible=i===pilot || (!!partner && i===wingIndex);
      if(twins[i])twins[i].visible=!!same && i===pilot;
    }
    outfit(ship,home ? canvas.previewGear : state.lead?.kit || state.classKit,t);
    assemble(ship, state?.level || Number(canvas.dataset.preview) || 1, t);
    if (partner) {
      outfit(mate,partner.kit,t);
      assemble(mate, partner.rank, t);
      mate.position.set(partner.x * width, partner.hp ? 1.1 + sin(t * 4) * 0.05 : 0.25, 2.8);
      mate.rotation.set(-0.045, partner.tilt * -0.14, -partner.tilt * 0.55, 'YXZ');
      mate.scale.setScalar((partner.hp ? 0.364 : 0.205) * unit);
      mate.exhaust.visible = !!partner.hp;
    }
    ship.exhaust.visible = !state?.pair || !!state.lead.hp;
    run.visible = !home && stellar;
    if (run.visible) selectArches(region);
    orbit(t, scroll, width / 4);
    let pitch = home ? 0.26 : port ? 0.32 : 0.338;
    const bank = state && !partner && !state.team && !comfort.levelHorizon ? state.tilt*(1-state.readFocus) : 0;
    const view=patrolFrame(state,W,H);
    if(fieldOffset!==view){
      if(view)camera.setViewOffset(W,H,-view.x*W,-view.y*H,W,H);
      else if(camera.view?.enabled)camera.clearViewOffset();
      fieldOffset=view;
    }
    camera.rotation.set(-pitch, 0, bank * 0.038, 'YXZ');
    camera.position.set(0, home ? 6.5 : port ? 6.8 : 6, 10.5);
    // A frozen simulation must never keep sampling random camera offsets, or
    // carry an impact across a question, a reveal, or a pause into the next run.
    if (shake) shake = pace > 0 && !reading && comfort.shake && !motionPreference.matches ? Math.max(0, shake - 2.8 * pace) : 0;
    if (shake) {
      const amplitude=shake*(1-(state?.readFocus || 0));
      camera.position.x += (rand() - 0.5) * amplitude;
      camera.position.y += (rand() - 0.5) * amplitude;
    }
    camera.updateMatrixWorld();
    if (home) {
      const port = ratio <= 1.2;
      const d = 10.5,
        tan = Math.tan((camera.fov * pi) / 360);
      V.set((port ? 0 : 0.322) * ratio * d * tan, (port ? 0.272 : 0.085) * d * tan, -d);
      V.applyMatrix4(camera.matrixWorld);
      ship.position.copy(V);
      ship.position.y += sin(t * 1.53) * 0.075;
      ship.rotation.set(
        -0.135 + sin(t * 0.8) * 0.042,
        2.048 + sin(t * 0.37) * 0.056,
        0.293 + sin(t * 0.91) * 0.05,
        'YXZ',
      );
      ship.scale.setScalar(Math.min(port ? 1.1 : 1.76, 2 * d * tan * ratio * (port ? 0.153 : 0.091)));
      if (canvas.dataset.preview) {
        const lvl = +canvas.dataset.preview;
        const factor = lvl >= 5 ? 0.76 : lvl >= 3 ? 0.86 : 1;
        ship.rotation.set(
          -0.36 + Number(canvas.dataset.elevation || 0) + sin(t * 0.45) * 0.08,
          2.53 + Number(canvas.dataset.orbit || 0) + sin(t * 0.39) * 0.21,
          0.29 + 0.06 * sin(t),
          'YXZ',
        );
        ship.scale.setScalar(
          Number(canvas.dataset.zoom || 1) *
            factor *
            Math.min(port ? 1.06 : 1.42, 2 * d * tan * ratio * (port ? 0.129 : 0.071)),
        );
        if(canvas.dataset.refit){
          const narrow=W<810 || ratio<1.16;
          V.set((narrow?-.07:.294)*ratio*d*tan,(narrow?.438:.075)*d*tan,-d);
          if(narrow)ship.scale.multiplyScalar(Math.min(.844,.52/ratio));
        }else V.set((port ? 0 : 0.3) * ratio * d * tan, (port ? 0.414 : 0.073) * d * tan, -d);
        V.applyMatrix4(camera.matrixWorld);
        ship.position.copy(V);
      }
    } else {
      ship.position.set(state.x * width, 1.1 + sin(t * 4) * 0.05, 2.8);
      ship.rotation.set(-0.103, state.tilt * -0.14, -state.tilt * 0.59, 'YXZ');
      ship.scale.setScalar((partner ? (state.lead.hp ? 0.364 : 0.205) : 0.482) * unit);
      if (partner && !state.lead.hp) ship.position.y = 0.25;
    }
    if(state?.readFocus){
      const scale=pilotScale(state);
      ship.scale.multiplyScalar(scale);
      if (partner)mate.scale.multiplyScalar(scale);
    }
    if(state?.auto){
      for(let i=0;i<state.people.length;i++){
        const p=state.people[i], model=i?mate:ship;
        // Leave a margin for the side pods of a full loadout on square boards.
        const extended=p.rank>=5 || p.kit?.[4];
        if(extended){
          const fit=state.pair ? Math.min(state.mode==='coop'?.91:1,.78*ratio/unit) :
            state.mode==='raid' && view ? Math.min(.84,.55*ratio) : .8;
          model.scale.multiplyScalar(fit);
        }
        if(!motionPreference.matches && p.dive && p.hp){
          model.rotation.z+=p.roll;
          model.position.z-=1.5*p.dive;
          model.rotation.x+=.18*p.dive;
          // Keep the full span in frame at the two vertical banks of a roll.
          // The fuselage and every attachment retain the same proportions.
          const bank=extended ? Math.abs(sin(p.roll)) : 0;
          model.scale.multiplyScalar(1+.26*p.dive-bank*(state.pair?.26:.45));
        }
      }
    }
    const part = Number(canvas.dataset.part);
    const workshop = home && Number.isInteger(part) && W >= 960 && ratio > 1.2;
    if (workshop) {
      ship.position.x += 0.43;
      ship.scale.multiplyScalar(0.87);
      ship.rotation.z += 0.115;
    }
    motion.apply({
      dt,
      pace,
      t,
      ship,
      pilot,
      partner,
      state,
      home,
      ratio,
      camera,
      width,
      unit,
      ship2: mate,
    });
    ship.exhaust.scale.z = 0.94 + sin(t * 41) * 0.04;
    ship.exhaust.position.z = (1 - ship.exhaust.scale.z) * 1.77;
    for (let i = 0; i < 5; i++) {
      paths[i].position.z = (scroll % 24) - 2 - i * 24;
      paths[i].scale.x = width / 4;
      archGroup.children[i].position.z = paths[i].position.z;
      archGroup.children[i].scale.x = width / 4;
    }
    dust.position.z = (scroll * 0.85) % 23;
    dust.rotation.z = sin(t * 0.25) * 0.038;
    ns = 0;
    if (!home) shadow(state.x * width, 2.8, (partner ? 1.83 : 2.5) * unit);
    if (partner) shadow(partner.x * width, 2.8, 1.83 * unit);
    counts.fill(0);
    let specialCount = 0;
    for (const e of state?.foes || empty) {
      const k = e.kind === 'tank' ? 1 : e.kind === 'dart' ? 2 : 0;
      let o = mobs[k][counts[k]++];
      if (!o) continue;
      o.visible = true;
      let z = depth(e.z) - (e.flash ? 0.14 : 0);
      o.position.set(e.x * width, 1.08 + sin(t * 3.6 + e.seed) * 0.12, z);
      o.rotation.z = sin(t * 3 + e.seed) * 0.18;
      o.scale.setScalar(unit * (k === 1 ? 1.49 : k === 2 ? 0.85 : 0.99) * (e.flash ? 1.16 : 1));
      shadow(o.position.x, z, 1.42 * unit);
      if (e.fragment) o.scale.multiplyScalar(0.68);
      if (e.captain) o.scale.multiplyScalar(1.3);
      if (e.role && (e.role !== 'guard' || e.armor>0)) badge(e.role,specialCount++,o,unit,e.armor>0);
    }
    for (let k = specialCount; k < specialMarks.length; k++) specialMarks[k].visible = false;
    for (let k = 0; k < 3; k++) for (let i = counts[k]; i < mobs[k].length; i++) mobs[k][i].visible = false;
    const squad = home ? empty : slots(state.stats.wing, state.x, formation);
    for (let i = 0; i < wings.length; i++) {
      const slot = squad[i + 1], o = wings[i];
      o.visible = !!slot;
      if (!slot) continue;
      const x = slot[0] * width,
        z = depth(slot[1]);
      o.position.set(x, 1.22 + sin(t * 2 + i) * 0.07, z);
      o.rotation.z = -state.tilt * 0.4;
      o.scale.setScalar(0.43 * unit * pilotScale(state));
      shadow(x, z, 0.78 * unit);
    }
    const b = state?.boss;
    if (bossRig) bossRig.visible = false;
    if (region && state.sortie.flagship && b?.hp) {
      if (!carrierParts.has(region.index)) {
        const rig = flagshipRig(region, object);
        bosses[area].add(rig);
        carrierParts.set(region.index, rig);
      }
      bossRig = carrierParts.get(region.index);
      bossRig.visible = true;
      bossRig.rotation.x = -.046 + .21*b.phase + .035*sin(t*2.27);
      bossRig.scale.x = .98 + .068*b.phase;
    }
    for (let i = 0; i < bosses.length; i++) {
      const boss = bosses[i];
      boss.visible = !!b && b.hp > 0 && i === area;
      if (!boss.visible) continue;
      const x = b.x * width,
        z = depth(carrierDepth(state));
      const closeTarget=state.auto && b.z<.3;
      boss.position.set(x, closeTarget ? 1.33 + sin(t*2)*.10 : 1.78 + sin(t * 2) * 0.19, z);
      boss.scale.setScalar(unit * (b.frigate ? .724 : closeTarget ? .77 : 1.11) * (1 + (b.transition || 0) * .124));
      if (closeTarget && state.pair && state.answerMode==='fly') boss.scale.multiplyScalar(1-.45*state.readFocus);
      for (let j = 0; j < boss.plating.length; j++) {
        const p = boss.plating[j];
        p.visible = j >= (b.phase || 0);
        p.rotation.z = (j === 0 ? 1 : -1) * 0.055 * sin(t * 4);
      }
      boss.rotation.z = sin(t * 1.6) * 0.1;
      boss.ring.rotation.z = t * (0.45 + (b.phase || 0) * 0.67);
      boss.rotation.y = sin(t * 1.8) * 0.12 + (b.transition ? sin(b.transition / .59 * pi) * .36 : 0);
      const on = Math.abs(state.x - b.x) < 0.23;
      if (boss.coreLocked !== on) {
        boss.core.material.color.set(on ? '#ffed59' : '#ff3348');
        boss.core.scale.setScalar(on ? 3.3 : 2.05);
        boss.coreLocked = on;
      }
      shadow(x, z, (b.frigate ? 2.64 : 4.1) * unit);
    }
    lock.visible = !!state?.boss && !state.shared && state.boss.hp > 0 && Math.abs(state.boss.x - state.x) < 0.23;
    if (lock.visible) {
      lock.position.copy(bosses[area].position);
      lock.position.z += (b.frigate ? 1.37 : 2.1) * unit;
      lock.position.y += 0.12;
      lock.scale.setScalar(unit * (0.98 + 0.08 * sin(t * 10)));
    }
    for (let i = 0; i < gems.length; i++) {
      const o = gems[i];
      const e = state?.orbs[i];
      o.visible = !!e;
      if (e) {
        o.position.set(e.x * width, 1.06, depth(e.z));
        o.rotation.y = 0.69 * sin(t * 5);
        o.scale.setScalar(0.87 + 0.17 * unit);
      }
    }
    const lane=state?.lane;
    for(let k=0;k<gates.length;k++){
      const h=partner ? (k<4 ? state.lead : partner).lane : k<4 ? lane : null;
      const hoop=gates[k], i=k%4;
      hoop.visible=!!h && i<h.card.list.length;
      if(!hoop.visible)continue;
      const span=gateHalfSpan(h,i);
      if (span<.01) { hoop.visible=false;continue; }
      const alpha=gateOpacity(h);
      for (const m of gateMaterials[k>>2]) m.opacity=alpha;
      hoop.position.set(gateX(h,i)*width,.02,depth(gateDepth(h,W,H)));
      hoop.scale.set(width*span,unit*gateHeightScale(h,i,span),1);
    }
    const gate = reading ? null : state?.gate;
    for (let i = 0; i < fences.length; i++) {
      const o = fences[i];
      o.visible = !!gate;
      if (gate) {
        o.position.set((i ? 1 : -1) * width * 0.59, 0, depth(gate.z));
        o.scale.set(width / 4.16, unit, 1);
      }
    }
    for (let i = 0; i < risks.length; i++) {
      const w = risks[i][0], z = risks[i][1];
      const h = state?.hazards[i];
      w.visible = z.visible = !!h;
      if (!h) continue;
      const a = clamp(h.x - h.r, -1.18, 1.18),
        b = clamp(h.x + h.r, -1.18, 1.18);
      z.position.set(((a + b) * width) / 2, 0.092, -4);
      z.scale.set((b - a) * width, 1, 17);
      w.scale.x = z.scale.x;
      w.position.set(z.position.x, 0.105, 0);
      z.material.opacity = h.done ? 0.8 : 0.47 + 0.19 * sin(22 * t);
    }
    mateShield.visible = mateRim.visible = !!partner?.hp && partner.safe > 0.75;
    if (mateShield.visible) {
      mateShield.position.copy(mate.position);
      mateShield.scale.set(1.37 * unit, 0.76 * unit, 1.37 * unit);
      mateRim.position.copy(mateShield.position);
      mateRim.rotation.x = -1.26;
      mateRim.scale.setScalar(1.42 * unit);
    }
    shield.visible = shieldRim.visible = !!state && (!partner || !!state.lead.hp) && (state.shield > 0 || state.safe > 0.75);
    if (shield.visible) {
      shield.position.copy(ship.position);
      shield.scale.set(1.37 * unit, 0.76 * unit, 1.37 * unit);
      shieldRim.position.copy(ship.position);
      shieldRim.rotation.x = -1.26;
      shieldRim.scale.setScalar(1.42 * unit);
      shield.material.opacity = state.shield ? 0.21 : 0.12;
    }
    ring.visible = flash.visible = !!state?.pulseFlash;
    if (flash.visible) {
      const f = state.pulseFlash / 0.66;
      flash.position.set((state.burstX ?? state.x) * width, 1.5, 1.9);
      flash.scale.setScalar(4 + 22 * (1 - f));
      flash.material.opacity = f * 0.82 * flashGain();
      const tint = schemes[partner && state.burstX > 0 ? wingIndex : pilot][2];
      if (flashColor !== tint) flash.material.color.set((flashColor = tint));
      ring.position.copy(flash.position);
      ring.scale.setScalar(1 + 18 * (1 - f));
      ring.material.opacity = f * (0.4 + flashGain() * 0.6);
    }
    let count = 0;
    if (!reading && state?.beam) {
      const r = state.beam / 0.24;
      at(shots, count++, state.beamX * width, 1.19, -6, 0.63 * r, 0.46 * r, 17, cyan);
      at(shots, count++, state.beamX * width, 1.26, -6, 0.21 * r, 0.27 * r, 17, white);
    }
    if (!reading && state?.rivalShot?.place) {
      const q = state.rivalShot.place;
      at(shots, count++, q.x * width, 1.24, depth(q.z), 0.22, 0.22, 1.23, sun, pi / 2);
      at(shots, count++, q.x * width, 1.26, depth(q.z), 0.11, 0.12, 0.96, white, pi / 2);
    }
    for (const p of reading ? empty : state?.shots || empty) {
      if (count >= 644) break;
      const x = p.x * width,
        z = depth(p.z),
        a = -Math.atan2(p.dx * width, 18.5),
        r = (p.type === 1 ? 0.076 : p.type === 2 ? 0.196 : p.hero === 0 ? 0.185 : p.hero === 1 ? 0.086 : 0.118) * unit;
      at(
        shots,
        count++,
        x,
        1.15,
        z,
        r,
        r,
        p.hero === 1 ? 1.45 : p.hero === 2 ? .76 : 0.98,
        p.crit ? '#ff2fa4' : p.type === 2 ? '#ff7416' : p.tint || (p.type === 1 ? '#48ffff' : '#ffad0d'),
        a,
      );
      at(shots, count++, x, 1.15, z - 0.07, r * 0.55, r * 1.12, 0.58, white, a);
      if (p.type === 2 && count < 637) {
        for (let i = 1; i <= 5; i++)
          at(
            shots,
            count++,
            x - i * 0.026 * p.dx * width,
            1.15,
            z + i * 0.414,
            r * (1 - i * 0.145),
            r * 0.55,
            0.45,
            i < 3 ? sun : '#ff6935',
            a,
          );
      }
    }
    let live = 0;
    for (let i = 0; i < circuits.length; i++) {
      const c = circuits[i];
      c.life -= pace;
      if (reading || c.life <= 0) continue;
      circuits[live++] = c;
      let x0 = c.a.x * width,
        z0 = depth(c.a.z),
        x1 = c.b.x * width,
        z1 = depth(c.b.z);
      for (let j = 1; j <= 4 && count < 699; j++) {
        const x = c.a.x * width + ((x1 - c.a.x * width) * j) / 4 + (j === 4 ? 0 : rand(-0.19, 0.19)),
          z = depth(c.a.z) + ((z1 - depth(c.a.z)) * j) / 4;
        at(
          shots,
          count++,
          (x + x0) / 2,
          1.25,
          (z + z0) / 2,
          0.06,
          0.06,
          Math.hypot(x - x0, z - z0) + 0.05,
          cyan,
          Math.atan2(x - x0, z - z0),
        );
        x0 = x;
        z0 = z;
      }
    }
    circuits.length = live;
    let n = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life -= pace * 1.64;
      p.x += p.dx * pace;
      p.z += p.dz * pace;
      p.y += p.dy * pace;
      p.dy -= 12 * pace;
      if (reading || p.life <= 0 || p.y < 0) { sparks.push(p); continue; }
      particles[n] = p;
      const size = p.r * p.life;
      at(bits, n++, p.x * width, p.y, p.z, size, size, size * 1.8, p.color, p.life * 9);
    }
    particles.length = n;
    ribbonCount = meteorCount = 0;
    starEffects(state, trailSegment, rock);
    commitInstances(ribbons, ribbonCount);
    commitInstances(meteors, meteorCount);
    commitInstances(shots, count);
    commitInstances(bits, n);
    commitInstances(shadows, ns);
    impacts.update(pace);
    markers.update(pace);
    for (const root of scene.children) if (root.visible) root.updateMatrixWorld();
    renderer.render(scene, camera);
    if (!primed) {
      primed = true;
      warmup = setTimeout(primeFlight, 0);
    }
    if (workshop) {
      const mark = document.getElementById('aimPart');
      V.set(...servicePoints[part]);
      ship.localToWorld(V);
      V.project(camera);
      if (mark)
        mark.style.transform = `translate3d(${((1 + V.x) * 0.5 * W).toFixed(1)}px,${((1 - V.y) * 0.5 * H).toFixed(1)}px,0)`;
    }
  }
  // Use the active camera (including the cooperative viewport shift) for
  // both labels and picking. The player and the doors are at different depths.
  function projectLane(h) {
    const z=depth(gateDepth(h,W,H)), unit=Math.min(1,ratio*1.08);
    V.set(0,.02,z).project(camera);
    const center=(1+V.x)*W*.5, bottom=(1-V.y)*H*.5;
    V.set(0,2.28*unit,z).project(camera);
    const top=(1-V.y)*H*.5;
    V.set(width,1.12*unit,z).project(camera);
    const half=(1+V.x)*W*.5-center;
    V.set(width,1.1,depth(0)).project(camera);
    return {center,half,top,bottom,pilotY:(1-V.y)*H*.5,pilotHalf:(1+V.x)*W*.5-center};
  }
  return {
    draw,
    effect,
    resize,
    projectLane,
    setQuality(q) {
      quality = q;
      resize();
    },
    dispose(releaseContext = false) {
      if (warmup !== null) clearTimeout(warmup);
      motion.dispose();
      // Three registers renderer-specific disposal callbacks on the shared
      // mesh materials, sprite geometry and glow texture. Release them before
      // the renderer, including hidden pool entries and inactive badges.
      const resources = new Set(badgeMaterials.values());
      scene.traverse(node => {
        if (node.isInstancedMesh) node.dispose();
        if (node.geometry) resources.add(node.geometry);
        if (Array.isArray(node.material)) {
          for (const material of node.material) resources.add(material);
        } else if (node.material) resources.add(node.material);
      });
      badgeMaterials.clear();
      const textures = new Set();
      for (const resource of resources) {
        if (resource.map?.isTexture) textures.add(resource.map);
        if (resource.uniforms) for (const uniform of Object.values(resource.uniforms)) {
          if (uniform.value?.isTexture) textures.add(uniform.value);
        }
        resource.dispose();
      }
      for (const texture of textures) texture.dispose();
      renderer.dispose();
      if (releaseContext) renderer.forceContextLoss();
    },
  };
}
