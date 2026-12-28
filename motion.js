import * as T from 'three';
const cap = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const tipX = [2.465, 2.412, 2.29], tipZ = [1.22, 0.11, 1.616];
function trailRibbon(scene, tint) {
  const N = 28,
    path = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, age: 0 })),
    buf = new Float32Array(N * 6),
    uv = [],
    indices = [];
  for (let i = 0; i < N; i++) {
    uv.push(0, i / (N - 1), 1, i / (N - 1));
    if (i) {
      let k = 2 * i;
      indices.push(k - 2, k - 1, k, k - 1, k, k + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new T.BufferAttribute(buf, 3).setUsage(T.DynamicDrawUsage));
  const coords = new T.Float32BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage);
  g.setAttribute('uv', coords);
  const m = new T.ShaderMaterial({
    depthWrite: false,
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(tint).convertLinearToSRGB() }, alpha: { value: 1 } },
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;uniform float alpha;uniform vec3 tint;void main(){float x=st.x-.5;float t=1.-st.y;float k=exp(-x*x*35.);gl_FragColor=vec4(mix(tint,vec3(1.),k*.53),k*t*t*alpha);}`,
  });
  const ribbon = new T.Mesh(g, m);
  ribbon.frustumCulled = false;
  ribbon.visible = false;
  g.setDrawRange(0, 0);
  scene.add(ribbon);
  // Newest point first. Reuse the same N records even during sustained boosts.
  let head = 0, count = 0;
  function update(dt, anchor, amount, rate) {
    if (!anchor) {
      count = 0;
      ribbon.visible = false;
      return;
    }
    m.uniforms.alpha.value = amount;
    if (dt <= 0) return;
    head = (head + N - 1) % N;
    const tip = path[head];
    tip.x = anchor.x;
    tip.y = anchor.y;
    tip.z = anchor.z;
    tip.age = 0;
    if (count < N) count++;
    for (let i = 0; i < count; i++) {
      const p = path[(head + i) % N];
      if (i) {
        p.z += dt * rate;
        p.age += dt;
        if (p.age > 0.43) {
          count = i;
          break;
        }
      }
      const w = 0.081 + p.age * 0.21,
        v = cap(p.age / 0.43),
        o = 6 * i;
      buf[o] = p.x - w;
      buf[o + 1] = buf[o + 4] = p.y;
      buf[o + 2] = buf[o + 5] = p.z;
      buf[o + 3] = p.x + w;
      coords.array[4*i + 1] = coords.array[4*i + 3] = v;
    }
    ribbon.visible = count >= 2;
    g.setDrawRange(0, Math.max(0, count - 1) * 6);
    g.attributes.position.needsUpdate = true;
    coords.needsUpdate = true;
  }
  update.reset = () => {
    head = 0;
    count = 0;
    ribbon.visible = false;
    g.setDrawRange(0, 0);
    buf.fill(0);
    g.attributes.position.needsUpdate = true;
    g.attributes.uv.needsUpdate = true;
  };
  return update;
}
export function flightMotion(scene, canvas, ships, glow) {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)'),
    sky = document.getElementById('sky');
  let lastSX, lastSY;
  let px = 0,
    py = 0,
    dx = 0,
    dy = 0,
    lastPilot = -1,
    lastHome = true,
    swap = 0,
    departure = 1;
  const startPosition = new T.Vector3(),
    startQuat = new T.Quaternion(),
    startSize = new T.Vector3(),
    target = new T.Vector3(),
    offset = new T.Vector3();
  const drifts = [0, 1, 2, 3].map((i) => trailRibbon(scene, i < 2 ? '#7fe7fe' : '#c199ff'));
  const glints = ships.map((s, i) => {
    const g = new T.Group();
    s.add(g);
    g.position.set(-0.11, 0.583, -1.047);
    const a = glow(g, 0, 0, 0, '#fff9de', 1.08, 0.09),
      b = glow(g, 0, 0, 0, '#ffda98', 0.126, 0.71),
      c = glow(g, 0, 0, 0, '#effaff', 0.31, 0.31);
    return { g, a, b, c };
  });
  const look = (e) => {
    if (e.pointerType === 'touch') return;
    px = (2 * e.clientX) / innerWidth - 1;
    py = (2 * e.clientY) / innerHeight - 1;
  };
  addEventListener('pointermove', look, { passive: true });
  const wings = [];
  for (let i = 0; i < 2; i++) {
    const escort = new T.Group();
    const core = ships[(i + 1) % 3].children[0].clone();
    escort.add(core);
    scene.add(escort);
    for (const side of [-1, 1]) {
      glow(escort, side * 0.704, 0.03, 2.5, '#b7faff', 1.73, 0.82, 0.91);
      let trail = glow(escort, side * 0.704, 0.03, 5.2, '#b9deff', 10.7, 0.46, 0.62);
      trail.material.rotation = 0.246;
    }
    wings.push(escort);
  }
  const params = Array.from({ length: 104 }, () => {
    const theta = Math.random() * 2 * Math.PI,
      r = 4.7 + Math.random() * 5.9;
    return { x: r * Math.cos(theta), y: r * Math.sin(theta) + 3, shift: Math.random() * 27 };
  });
  const speed = new T.BufferGeometry(),
    b = new Float32Array(params.length * 6);
  speed.setAttribute('position', new T.BufferAttribute(b, 3));
  const lines = new T.LineSegments(
    speed,
    new T.LineBasicMaterial({
      color: 0xb9edff,
      transparent: true,
      opacity: 0.24,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lines.frustumCulled = false;
  scene.add(lines);
  let dive = 0;
  function apply({ dt, pace, t, ship, pilot, partner, state, home, ratio, camera, width, unit, ship2 }) {
    const preview = !!canvas.dataset.preview,
      quiet = motionPreference.matches;
    const port = ratio <= 1.2;
    dx += (px - dx) * (1 - Math.exp(-dt * 4.5));
    dy += (py - dy) * (1 - Math.exp(-dt * 4.5));
    if (home) {
      if (!preview && !quiet) {
        if (lastPilot !== -1 && lastPilot !== pilot && lastHome) swap = 1;
        swap = Math.max(0, swap - dt * 2.39);
        const glide = smooth(swap);
        ship.rotation.y += dx * 0.137 + glide * 0.53;
        ship.rotation.x += dy * 0.051;
        ship.rotation.z += glide * 0.39 - dx * 0.052;
        ship.position.x += glide * 2.7 - dx * 0.099;
        ship.position.y += glide * 0.6 + dy * 0.095;
        ship.scale.multiplyScalar(1 - 0.37 * glide);
        const sx = (dx * -0.55).toFixed(2) + '%', sy = (dy * -0.5).toFixed(2) + '%';
        if (sx !== lastSX) sky.style.setProperty('--sx', (lastSX = sx));
        if (sy !== lastSY) sky.style.setProperty('--sy', (lastSY = sy));
      }
      startPosition.copy(ship.position);
      startQuat.copy(ship.quaternion);
      startSize.copy(ship.scale);
    } else {
      if (lastHome) departure = quiet || !startSize.x ? 1 : 0;
      // An immediate first question must never freeze the camera mid-launch.
      departure = state.state === 'question' || state.challenge ? 1 : cap(departure + dt * 1.02);
      if (departure < 1) {
        const f = smooth(departure),
          turn = 1 - Math.pow(1 - departure, 2.21);
        if (state.auto) {
          // The first classroom question may be on screen immediately. Bank
          // into the live lanes without flying through the prompt or the bezel.
          const u = 1 - f, arc = Math.sin(f * Math.PI);
          const bank = state.mode === 'coop' ? .31 : .59;
          ship.rotation.z += (partner ? bank : -.47) * u;
          ship.rotation.y += .21 * u;
          ship.position.z += (partner ? .12 : .32) * u;
          ship.position.y += .11 * arc;
          ship.scale.multiplyScalar(1 - .13 * u);
          if (partner) {
            ship2.rotation.z -= bank * u;
            ship2.rotation.y -= .21 * u;
            ship2.position.z += .12 * u;
            ship2.position.y += .11 * arc;
            ship2.scale.multiplyScalar(1 - .13 * u);
          }
        } else if (!partner) {
          ship.position.lerp(startPosition, 1 - f);
          ship.position.y += 0.53 * Math.sin(f * Math.PI);
          ship.quaternion.slerp(startQuat, 1 - turn);
          ship.scale.lerp(startSize, 1 - f);
          ship.rotateZ(0.35 * Math.sin(f * Math.PI));
        } else {
          ship.position.x -= (1 - f) * width;
          ship2.position.x += (1 - f) * width;
          ship.rotation.z += 0.67 * (1 - f);
          ship2.rotation.z -= 0.67 * (1 - f);
          ship.position.z += 1.46 * (1 - f);
          ship2.position.z += 1.46 * (1 - f);
        }
      }
    }
    const blink = quiet || !home || preview ? 0 : Math.pow(Math.max(0, Math.cos(t * 1.46 + 0.27)), 39);
    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      g.g.visible = home && i === pilot && !preview && blink > 0.02;
      if (g.g.visible) {
        g.a.material.rotation = 0.412;
        g.b.material.rotation = 0.402;
        g.a.material.opacity = blink;
        g.b.material.opacity = blink * 0.88;
        g.c.material.opacity = blink;
      }
    }
    for (let i = 0; i < wings.length; i++) {
      const s = wings[i];
      s.visible = home && !port && !preview && !quiet;
      if (!s.visible) continue;
      const phase = t * 0.33 + i * 0.82;
      target.set(
        (0.057 + i * 0.235 + 0.034 * Math.sin(phase)) * ratio * 0.456 * 17,
        (0.696 - i * 0.072 + 0.023 * Math.cos(phase)) * 0.456 * 17,
        -17,
      );
      target.applyMatrix4(camera.matrixWorld);
      s.position.copy(target);
      s.scale.setScalar(0.288 + i * 0.099);
      s.rotation.set(-0.035, 1.89 + 0.11 * Math.sin(phase), 0.35 + 0.107 * Math.sin(t * 0.89 + i), 'YXZ');
    }
    const fast = !!(state?.over || state?.prism || state?.pulseFlash);
    for (let i = 0; i < 4; i++) {
      const active = i < 2 ? ship : partner ? ship2 : null;
      const enabled = !home && active && departure === 1 && !quiet && state.readFocus!==1;
      if (enabled) {
        const sign = i % 2 ? -1 : 1;
        const id = i < 2 ? pilot : state.partner;
        offset.set(sign * tipX[id], 0.144, tipZ[id]);
        if (!(i & 1)) active.updateWorldMatrix(true, false);
        offset.applyMatrix4(active.matrixWorld);
      }
      drifts[i](
        pace,
        enabled ? offset : null,
        (fast ? 0.92 : 0.31 + Math.min(0.42, Math.abs(state?.tilt || 0) * 0.6))*(1-(state?.readFocus || 0)),
        fast ? 18 : 11,
      );
    }
    lines.visible = !home && !quiet && state.readFocus!==1 && (fast || departure < 1 || state.state === 'run');
    if (lines.visible) {
      dive += pace * (fast ? 42 : 24);
      lines.material.opacity = (fast ? 0.52 : 0.083 + 0.31 * (1 - departure))*(1-(state.readFocus || 0));
      for (let i = 0; i < params.length; i++) {
        const { x, y, shift } = params[i],
          z = ((dive + shift) % 27) - 18,
          o = 6 * i;
        b[o] = b[o + 3] = x;
        b[o + 1] = b[o + 4] = y;
        b[o + 2] = z;
        b[o + 5] = z + 0.83 + (fast ? 3 : 0) + 2 * (1 - departure);
      }
      speed.attributes.position.needsUpdate = true;
    }
    lastPilot = pilot;
    lastHome = home;
  }
  return {
    apply,
    reset() {
      for (const trail of drifts) trail.reset?.();
      lastHome = true;
      departure = 1;
    },
    dispose() {
      removeEventListener('pointermove', look);
    },
  };
}
// Reuse a bounded pool of light blooms and expanding impact rings.
export function impactPool(scene, glow) {
  const ringGeometry = new T.RingGeometry(0.947, 1, 56);
  const nodes = Array.from({ length: 16 }, () => {
    const root = new T.Group();
    scene.add(root);
    root.visible = false;
    const bloom = glow(root, 0, 0, 0, '#ff681a', 2.1, 2.1, 0.99),
      core = glow(root, 0, 0, 0.03, '#ffefab', 0.69, 0.69, 1),
      streak = glow(root, 0, 0, 0.06, '#ff922a', 3.9, 0.134, 0.96);
    const ring = new T.Mesh(
      ringGeometry,
      new T.MeshBasicMaterial({
        color: '#ffe199',
        forceSinglePass: true,
        transparent: true,
        opacity: 0.68,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    root.add(ring);
    return { root, ring, bloom, core, streak, left: 0 };
  });
  let index = 0;
  return {
    hit(x, z, kind) {
      const e = nodes[index++ % nodes.length],
        large = kind === 'boss',
        s = large ? 6.5 : kind === 'tank' ? 2.6 : 1.46;
      e.root.position.set(x, large ? 1.73 : 1.142, z);
      e.root.scale.setScalar(s);
      e.root.visible = true;
      e.left = e.life = large ? 0.99 : 0.35;
      e.ring.material.color.set(large ? '#fff6ac' : '#ffaf63');
      e.streak.material.rotation = (Math.random() - 0.5) * 0.36;
    },
    update(dt) {
      for (const e of nodes) {
        if (!e.root.visible) continue;
        e.left = Math.max(0, e.left - dt);
        const x = e.left / e.life;
        e.root.visible = e.left > 0;
        e.bloom.material.opacity = 0.98 * x * x;
        e.core.material.opacity = Math.min(1, x * 2.7);
        e.ring.scale.setScalar(0.14 + 1.05 * (1 - x * x));
        e.ring.material.opacity = 0.87 * x * x;
        e.streak.material.opacity = Math.pow(x, 4);
        e.core.scale.setScalar(0.22 + 1.05 * x * x);
      }
    },
    reset() {
      for (const e of nodes) e.root.visible = false;
    },
  };
}
// Pooled crisp X hit-markers and ship pickup flash rings (zero per-frame allocations).
export function hitMarkerPool(scene) {
  const barGeometry = new T.PlaneGeometry(0.54, 0.082);
  const ringGeometry = new T.RingGeometry(0.84, 1, 40);
  const marks = Array.from({ length: 12 }, () => {
    const root = new T.Group();
    const mat = new T.MeshBasicMaterial({
      color: '#ffe55c',
      transparent: true,
      opacity: 0.95,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      depthTest: false,
    });
    const a = new T.Mesh(barGeometry, mat);
    const b = new T.Mesh(barGeometry, mat);
    a.rotation.z = Math.PI / 4;
    b.rotation.z = -Math.PI / 4;
    a.renderOrder = b.renderOrder = 6;
    root.add(a, b);
    root.visible = false;
    scene.add(root);
    return { root, mat, left: 0, life: 0.16 };
  });
  const pickupMat = new T.MeshBasicMaterial({
    color: '#63f2ff',
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const pickupRing = new T.Mesh(ringGeometry, pickupMat);
  pickupRing.rotation.x = -Math.PI / 2;
  pickupRing.visible = false;
  scene.add(pickupRing);
  let index = 0, pickLeft = 0, pickLife = 0.34;
  return {
    mark(x, y, z, crit = false) {
      const m = marks[index++ % marks.length];
      m.root.position.set(x, y, z);
      m.root.scale.setScalar(crit ? 0.92 : 0.62);
      m.root.visible = true;
      m.left = m.life = crit ? 0.2 : 0.14;
      m.mat.color.set(crit ? '#ff69d4' : '#ffe55c');
      m.mat.opacity = 1;
    },
    pickup(x, y, z, tint = '#63f2ff') {
      pickupRing.position.set(x, y, z);
      pickupRing.scale.setScalar(0.95);
      pickupRing.visible = true;
      pickupMat.color.set(tint);
      pickupMat.opacity = 0.9;
      pickLeft = pickLife = 0.34;
    },
    update(dt) {
      if (dt <= 0) return;
      for (const m of marks) {
        if (!m.root.visible) continue;
        m.left = Math.max(0, m.left - dt);
        if (!m.left) {
          m.root.visible = false;
          continue;
        }
        const k = m.left / m.life;
        m.root.scale.setScalar(0.52 + 0.68 * (1 - k * k));
        m.mat.opacity = Math.min(1, k * 1.45);
      }
      if (pickupRing.visible) {
        pickLeft = Math.max(0, pickLeft - dt);
        if (!pickLeft) pickupRing.visible = false;
        else {
          const k = pickLeft / pickLife;
          pickupRing.scale.setScalar(0.95 + 2.35 * (1 - k * k));
          pickupMat.opacity = 0.85 * k * k;
        }
      }
    },
    reset() {
      for (const m of marks) m.root.visible = false;
      pickupRing.visible = false;
      pickLeft = 0;
    },
  };
}
