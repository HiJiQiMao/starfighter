import { flightHalfWidth, gateX, gateColors, gateDepth, gateHalfSpan, gateOpacity, gateHeightScale, pilotScale } from './lanes.js';
import { patrolFrame, sceneClock, carrierDepth } from './patrol.js';
import { flatFittings } from './fleet-rig.js';
import { part as fitting } from './fleet.js';
import { starEffects } from './star-fx.js';
import { transitProfile } from './sector-geometry.js';
import { emblem } from './campaign.js';
import { flashGain } from './session.js';
// Canvas 2D fallback adapted from the supplied SUNCHASE drawing code.
import { slots } from './flight.js';
const clamp = (n, a, b) => Math.max(a, Math.min(n, b)),
  rand = (a, b) => a + Math.random() * (b - a);
export function createFlat(canvas, requestDraw = () => {}) {
  const c = canvas.getContext('2d', { alpha: true });
  let W, H, D, U, half, py, topY;
  const fx = [], formation = [];
  // Preserve the original order and double precision of the projected highlights.
  const flecks = Array.from({ length: 115 }, (_, n) => ({
    x: Math.sin(n * 73.4) * 3.15, phase: n * 0.543 + 20, flicker: 46 * n,
  }));
  const streaks = Array.from({ length: 67 }, (_, n) => {
    const i = n + 1;
    return { x: (1.1 + ((i * 12.27) % 3.1)) * (i % 2 ? 1 : -1), phase: i * 0.717 + 2.8, weight: 1 + (i % 3) };
  });
  let frozenQuestion = null, lastX, lastTilt, lastMotion, lastPulse, lastRim, lastFlash;
  let rimAge = 0;
  function invalidateFrame() {
    frozenQuestion = null;
  }
  function fit(event) {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const d = Math.min(2, devicePixelRatio, Math.max(1, 2000 / w));
    // Restoration also resets the 2D context's transform at an unchanged size.
    if (event?.type !== 'contextrestored' && w === W && h === H && d === D) return false;
    invalidateFrame();
    W = w;
    H = h;
    D = d;
    canvas.width = W * D;
    canvas.height = H * D;
    c.setTransform(D, 0, 0, D, 0, 0);
    py = H * 0.774;
    topY = Math.max(W <= 640 ? 146 : 82, H * 0.237);
    half = flightHalfWidth(W, H);
    U = clamp(Math.min(W, H) / 690, 0.68, 1.7);
    requestDraw();
    return true;
  }
  fit();
  canvas.addEventListener('contextrestored', fit);
  const tau = Math.PI * 2;
  function pos(x, z) {
    const f = 1 / (1 + z * 1.13);
    return [W / 2 + x * half * f, topY + (py - topY) * (1 - z) * f, f];
  }
  function poly(fill, pts, stroke, lw = 1) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  function line(col, x, y, a, b, w = 1) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function oval(col, x, y, a, b = a, stroke, lw = 1) {
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, tau);
    c.fillStyle = col;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  function grad(y, h, ...cols) {
    let f = c.createLinearGradient(0, y, 0, y + h);
    cols.forEach((a, i) => f.addColorStop(i / (cols.length - 1), a));
    return f;
  }
  function label(txt, x, y, size, fill = 'white', stroke = '#052953', lw = 3) {
    c.font = '1000 ' + size + 'px Arial, Microsoft YaHei,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (stroke) {
      c.lineWidth = lw;
      c.strokeStyle = stroke;
      c.strokeText(txt, x, y);
    }
    c.fillStyle = fill;
    c.fillText(txt, x, y);
  }
  function light(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function local(x, y, s, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(s, s);
  }
  function strip(x0, x1, z0, z1, col) {
    const a = pos(x0, z0),
      b = pos(x1, z0),
      d = pos(x0, z1),
      e = pos(x1, z1);
    poly(col, [a[0], a[1], b[0], b[1], e[0], e[1], d[0], d[1]]);
  }
  // An inexpensive, depth-sorted set of coastal beacons for machines without WebGL.
  function rangeMark(x, y, f, dark) {
    local(x, y, f);
    const beam = dark ? '#ffbe71' : '#8ffeff';
    oval('#01132852', 0, 3, 51, 8);
    oval(dark ? '#db855831' : '#8bd8ed30', 0, 16, 15, 48);
    const tower = c.createLinearGradient(-23, 0, 23, 0);
    for (const [k, col] of [
      [0, '#101d35'],
      [0.36, '#485975'],
      [0.75, '#2c3c5a'],
      [1, '#93b0ba'],
    ])
      tower.addColorStop(k, col);
    poly(tower, [-28, 0, -21, -15, -12, -82, 12, -82, 21, -15, 28, 0]);
    for (const z of [-7, -15, -74, -83, -90]) {
      const r = z > -19 ? 26 : 21;
      oval('#19283f', 0, z, r, 5);
      oval(z === -83 || z === -15 ? beam : '#7995ad', 0, z - 3, r, 3.6);
    }
    line('#30425b', 0, -92, 0, -119, 4);
    line('#ffffff', 0, -116, 0, -119, 1.7);
    light(0, -120, 31, beam + 'c5');
    oval(beam, 0, -120, 4.3);
    for (let j = 0; j < 7; j++)
      line('#eafaff66', -9 + Math.sin(2.3 * j) * 10, j * 9 + 9, 8 + Math.sin(2.3 * j) * 10, j * 9 + 9, 1.2);
    c.restore();
  }
  function portal(g) {
    const travel = (g.road % 1.34) / 1.34;
    const k = 0.37 + 0.82 * travel * travel;
    const y = H * (0.459 + 0.52 * travel * travel),
      w = half * k * 1.46;
    c.save();
    c.globalAlpha = Math.min(1, travel * 4, (1 - travel) * 5) * 0.9;
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(W * 0.5, y);
      c.scale(sign, 1);
      if(g.region && g.zone===2){
        for(const band of transitProfile(g.region)){
          c.beginPath();
          for(const point of band.points) c.lineTo(point[0]*w,-point[1]*w);
          c.closePath();
          c.fillStyle=band.shade;
          c.fill();
        }
        c.restore();
        continue;
      }
      for (const [r, width, color] of [
        [1, 0.12, '#162c46'],
        [0.94, 0.015, '#6fe9fc'],
        [1.061, 0.027, '#96a8b9'],
        [1.069, 0.005, '#ffb04c'],
      ]) {
        c.beginPath();
        c.arc(0, 0, r * w, g.zone === 2 ? -Math.PI / 2 : -1.075, 0);
        c.strokeStyle = color;
        c.lineWidth = Math.max(1, width * w);
        c.stroke();
      }
      for (let i = 0; i < (g.zone === 2 ? 25 : 17); i++) {
        c.beginPath();
        c.arc(0, 0, w, -i * 0.062 - 0.058, -i * 0.062 - 0.004);
        c.strokeStyle = i % 3 === 1 ? '#f6af49' : '#435574';
        c.lineWidth = 0.038 * w;
        c.stroke();
      }
      c.fillStyle = '#213a58';
      c.fillRect(w * 0.897, -0.034 * w, 0.2 * w, 0.09 * w);
      c.fillStyle = '#7cf5ff';
      c.fillRect(w * 0.91, -0.017 * w, 0.18 * w, 0.016 * w);
      c.restore();
    }
    c.restore();
  }
  function ocean(g) {
    if (g.zone === 2) {
      strip(-1.075, 1.075, 1.36, -0.24, grad(topY, H * 0.78, '#7994b533', '#263857e8', '#041625ec'));
      for (const x of [-1, -0.5, 0.5, 1]) strip(x - 0.008, x + 0.008, 1.18, -0.24, '#7a9ee37a');
      for (let i = 0; i < 11; i++) {
        const z = i * 0.14 - (g.road % 0.14) - 0.15;
        strip(-1, 1, z, z + 0.003, '#082244b8');
        for (const side of [-1, 1]) strip(side * 0.91, side * 0.95, z, z + 0.018, '#ffaf4fd9');
      }
    } else {
      const dusk = g.zone === 1;
      c.strokeStyle = dusk ? '#ffca8147' : '#a4f9ff54';
      for (let j = 0; j < 60; j++) {
        const f = (j * 0.677 + 1 - (g.road % 1)) % 1,
          y = H * (0.4 + f * f * 0.66),
          x = W * (dusk ? 0.68 : 0.51) + Math.sin(j * 1.48 + sceneClock(g) * 0.42) * W * (0.086 + f * 0.12),
          w = 3 + Math.abs(Math.cos(j * 46 + sceneClock(g) * 1.18)) * (5 + f * 14);
        if (y > H + 4) continue;
        c.lineWidth = 0.4 + f * 1.9;
        c.beginPath();
        c.moveTo(x - w, y);
        c.lineTo(x + w, y);
        c.stroke();
      }
      for (let j = 5; j >= 0; j--) {
        let f = 1 - ((j * 0.28 + 0.37 - (g.road % 1.68) + 1.68) % 1.68) / 1.68;
        const x = W / 2 + (j % 2 ? 1 : -1) * half * (0.66 + f * f * 1.75),
          y = H * (0.392 + f * f * 0.56);
        const scale = (0.3 + f * f * 1.7) * U;
        if (x < -52 * scale - 2 || x > W + 52 * scale + 2) continue;
        c.globalAlpha = clamp(f * 4, 0, 0.94);
        rangeMark(x, y, scale, dusk);
      }
      c.globalAlpha = 1;
    }
    portal(g);
    const scroll = g.road % 1.4, flicker = sceneClock(g) * 3;
    // A single path changes edge coverage and loses translucent overlaps in Canvas 2D.
    c.strokeStyle = '#ffffffbd';
    c.lineWidth = 1;
    c.fillStyle = '#c3faffad';
    for (let n = 0; n < flecks.length; n++) {
      const p = flecks[n], z = ((p.phase - scroll + 1.4) % 1.4) - 0.18,
        f = 1 / (1 + z * 1.13), x = W / 2 + p.x * half * f;
      if (x < -18 || x > W + 18) continue;
      const size = (1.7 + Math.sin(p.flicker + flicker)) * f * U;
      if (size <= 1.2) continue;
      const y = topY + (py - topY) * (1 - z) * f;
      c.beginPath();
      c.ellipse(x, y, size * 2.2, 0.65 * size, 0, 0, tau);
      c.fill();
      if (n % 6 === 0) {
        c.beginPath();
        c.moveTo(x, y - 2 * size);
        c.lineTo(x, y + 2 * size);
        c.stroke();
      }
    }
    for (let d of [-1, 1]) {
      if (g.zone === 2) strip(0.993 * d, 1.006 * d, -0.21, 1.13, '#8ff7ffc2');

      for (let j = 0; j < 13; j++) {
        let z = j * 0.11 + 0.11 - (g.road % 0.11) - 0.2;
        if (z < 0.55) strip(0.992 * d, 1.003 * d, z, z + 0.044, '#b5ffffc8');

        if (z < 0.62 && j % 3 === Math.floor(g.road / 0.11) % 3) {
          const [x, y, f] = pos(1.06 * d, z);
          local(x, y, f * U);
          poly('#15355e', [-8, 6, -6, -12, 5, -12, 9, 6, 0, 18]);
          poly('#ffd432', [-6, -12, 5, -12, 6, 0, -7, 0]);
          oval('#afffff', 0, -13, 7, 4);
          light(0, -14, 20, '#52ffffbb');
          c.restore();
        }
      }
    }
    // The projected line widths are continuous. A single Canvas stroke would flatten depth.
    const phase = (g.road * 1.5) % 1.4;
    c.strokeStyle = '#eafcff44';
    for (let i = 0; i < streaks.length; i++) {
      const s = streaks[i], z = ((s.phase - phase) % 1.4) - 0.18,
        f = 1 / (1 + z * 1.13), end = 1 / (1 + (z + 0.056) * 1.13),
        xx = W / 2 + s.x * half * end, width = f * U * s.weight;
      // The far endpoint is closest to the screen centre. Keep the entire rounded cap.
      if (xx < -width - 2 || xx > W + width + 2) continue;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(W / 2 + s.x * half * f, topY + (py - topY) * (1 - z) * f);
      c.lineTo(xx, topY + (py - topY) * (1 - (z + 0.056)) * end);
      c.stroke();
    }
  }
  // Project the fighter's parts in its rolling local frame. Nose points to +Z.
  const images = new Map();
  const sprite = (id) => {
    if (!images.has(id)) {
      const img = new Image();
      // Also repaint a stationary scene if a sprite finishes decoding during a teacher hold.
      img.onload = () => { invalidateFrame(); requestDraw(); };
      img.src = vehicleAssets[id];
      images.set(id, img);
    }
    const im = images.get(id);
    return im.complete && im.naturalWidth ? im : null;
  };
  for (const id of [
    'hero01',
    'hero11',
    'hero21',
    'flight01',
    'flight11',
    'flight21',
    'drone00',
    'drone10',
    'drone20',
    'drone30',
  ])
    sprite(id);
  // Keep the last decoded airframe for the frame in which the rank changes.
  // A new WebP may not be ready until the next event loop, especially offline
  // on a cold launch. Never show a plume without its aircraft while it loads.
  const decoded = Array(6).fill(null);
  function drawModel(id, x, y, size, angle = 0, family = -1) {
    let image = sprite(id);
    if (family >= 0) {
      if (image) decoded[family] = image;
      else image = decoded[family] || (family < 3 ? sprite('flight' + family + '1') : null);
    }
    if (!image) return;
    const h = (size * image.height) / image.width;
    local(x, y, 1, angle);
    c.drawImage(image, -size * 0.5, -h * 0.5, size, h);
    c.restore();
  }
  const badges = new Map();
  function drone(e, g) {
    const boss = e.kind === 'boss',
      [x, y, f] = pos(e.x, boss ? carrierDepth(g) : e.z),
      elite = e.kind === 'tank',
      dart = e.kind === 'dart';
    const fit = boss && g.auto && g.pair && g.answerMode==='fly' ? 1-.38*g.readFocus : 1;
    const w = Math.min(half * 0.435, 145 * U) * fit * (e.captain ? 1.82 : elite ? 1.45 : boss ? (e.frigate ? 3.14 : g.auto && e.z<.3 ? 3.29 : 4.8) : 1) * f;
    const id = boss ? 'boss' + g.zone + (e.phase || 0) : 'drone' + (elite ? 1 : dart ? 2 : 0) + '0';
    drawModel(id, x, y, e.fragment ? w * 0.68 : w, Math.sin((e.seed || 1) + sceneClock(g) * 2) * 0.09, boss ? 3 + g.zone : -1);
    light(x, y + w * 0.055, w * (e.flash ? 0.45 : 0.14), boss ? '#ffa231b8' : '#ff423da8');
    if (e.role && (e.role!=='guard' || e.armor>0)) {
      if (!badges.has(e.role)) badges.set(e.role,emblem(e.role));
      const size = Math.max(18*U,Math.min(34*U,w*0.48));
      c.drawImage(badges.get(e.role), x-size/2, y-w*0.33-size*0.68, size,size);
    }
  }
  function burst(e, n, col) {
    const [x, y, k] = pos(e.x, e.z);
    for (let i = 0; i < n; i++) {
      const a = rand(0, tau),
        v = rand(28, n > 25 ? 340 : 153) * k * U,
        life = rand(0.15, n > 25 ? 1 : 0.48);
      fx.push({
        x,
        y,
        dx: v * Math.cos(a),
        dy: v * Math.sin(a),
        r: rand(2, n > 25 ? 22 : 9) * k * U,
        life,
        t: life,
        col: i % 3 ? col : '#fff4c7',
      });
    }
  }
  function plane(x, y, r, tilt, pilot, lvl, boost, clock, flying = true, actor=null) {
    const gear=actor?.kit||actor?.classKit,jet=fitting(gear?.[1])?.color;
    const dive=motion.matches?0:actor?.dive || 0;
    if(dive){y-=dive*H*.086;r*=1+.26*dive;}
    const size = r * (lvl >= 6 ? 216 : lvl >= 3 ? 171 : 148);
    local(x, y, 1, tilt * 0.25);
    if(dive){
      // A top-down roll still has a visible fuselage when the wings are edge-on.
      const bank=Math.cos(actor.roll);
      c.rotate(.22*Math.sin(actor.roll));
      c.scale(.33+.67*Math.abs(bank),1);
    }
    if (!flying) c.globalAlpha = 0.54;
    for (const side of flying ? [-1, 1] : []) {
      const a = side * 17 * r,
        b = 19 * r;
      if (!motion.matches) {
        const tailWidth = (lvl >= 5 ? 61 : 48) * r * side,
          bend = 12 * tilt * r;
        const tint = pilot === 1 ? '#ce96ff' : '#94eaff';
        const trace = grad(15 * r, 88 * r, tint + '88', tint + '3a', tint + '00');
        poly(trace, [
          tailWidth - 1.65 * r,
          11 * r,
          tailWidth + 1.65 * r,
          11 * r,
          tailWidth + 5 * r - bend,
          102 * r,
          tailWidth - 5 * r - bend,
          102 * r,
        ]);
      }
      const tail = grad(
        b,
        r * (boost ? 96 : 74),
        '#f8ffff',
        jet ? jet+'cb' : pilot === 1 ? '#ea9affcb' : '#70faffbf',
        jet ? jet+'00' : '#13bcff00',
      );
      c.globalCompositeOperation = 'lighter';
      light(a, b, 13 * r, '#67eaffe1');
      poly(tail, [a - 5 * r, b, a + 5 * r, b, a, r * (boost ? 119 : 91)]);
      c.globalCompositeOperation = 'source-over';
    }
    if(gear)flatFittings(c,drawModel,gear,lvl,size,clock,false);
    drawModel('flight' + pilot + lvl, 0, 0, size, 0, pilot);
    if(gear)flatFittings(c,drawModel,gear,lvl,size,clock,true);
    c.restore();
  }
  // Project transient segments directly. No temporary arrays per laser or feather.
  function segment(x0, z0, x1, z1, thickness, tint, height) {
    const a = 1 / (1 + z0 * 1.13), b = 1 / (1 + z1 * 1.13);
    const dy = (height - 1.18) * 23 * U;
    line(tint, W / 2 + x0 * half * a, topY + ((py - topY) * (1 - z0) - dy) * a,
      W / 2 + x1 * half * b, topY + ((py - topY) * (1 - z1) - dy) * b,
      Math.max(1, 26 * thickness * U * (a + b)));
  }
  function rock(x, z, radius, travel) {
    const [a, b, f] = pos(x, z), r = radius * 88 * U * f;
    local(a, b - (1 - travel) * 48 * U, r, travel * 7);
    poly('#5d2e39', [-1, -.53, -.2, -.91, .5, -.85, 1, -.23, .87, .48, .43, .93, -.52, .72, -.96, .28], '#ffab55', .14);
    poly('#a95234', [-1, -.53, -.2, -.91, .5, -.85, .13, -.27, -.41, -.12]);
    poly('#301c32', [-.96, .28, -.21, .03, .17, .57, .43, .93, -.52, .72]);
    line('#ff843c', -.41, -.12, .13, -.27, .07);
    c.restore();
  }
  const gateHeight=()=>Math.min(156*U,H*(H<=510 ? .111 : W<=510 && H<710 ? .095 : .171));
  function projectLane(h, state) {
    const [center,y,f]=pos(0,gateDepth(h,W,H)), dy=(patrolFrame(state,W,H)?.y || 0)*H;
    return { center,half:half*f,top:y+dy-gateHeight()*f,bottom:y+dy,pilotY:py+dy,pilotHalf:half };
  }
  function laneGates(h){
    const n=h.card.list.length;
    for(let i=0;i<n;i++){
      const x=gateX(h,i);
      const [u,v,f]=pos(x,gateDepth(h,W,H));
      const span=gateHalfSpan(h,i);
      if (span<.01) continue;
      const r=.93*half*span*f, y=gateHeight()*gateHeightScale(h,i,span)*f, ink=gateColors[i];
      local(u,v,1);
      c.globalAlpha=gateOpacity(h,i);
      poly(ink+'16',[-r,0,-r,-y,r,-y,r,0],ink,2.4*U*f);
      for(let j=-1;j<=1;j+=2){
        const t=r*j;
        line('#0a2246',t,0,t,-y,8.3*f*U);
        line(ink,t,0,t,-y,4.26*f*U);
        line(ink,t,-y,t*.64,-y,7.5*f*U);
        line('#f0faff',t,-y,t,-y*.75,2.75*f*U);
        line(ink,t,0,t*.78,0,9*f*U);
      }
      c.restore();
    }
  }
  function render(g, dt, rim) {
    c.clearRect(0, 0, W, H);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    ocean(g);
    const view=patrolFrame(g,W,H);
    if(view){c.save();c.translate(W*view.x,H*view.y);}
    for (const h of g.hazards) {
      const l = clamp(h.x - h.r, -1, 1),
        r = clamp(h.x + h.r, -1, 1);
      strip(l, r, -0.14, 0.85, h.done ? '#ffbd9afd' : grad(topY, H * 0.7, '#ff385135', '#f02352a6', '#e50b30b0'));
      for (let a of [l, r]) strip(a - 0.006, a + 0.006, -0.14, 0.85, h.done ? 'white' : '#ff6759');
      strip(l, r, -0.14, 0.85 - (0.99 * h.t) / h.life, '#ff4b5266');
      const [x, y] = pos((l + r) / 2, 0.12);
      if (h.t > 0) label('! ' + h.t.toFixed(1), x, y, 25 * U, '#fff', '#aa0322', 5);
    }
    const reading=g.state==='question' || !!g.challenge;
    if (!reading && g.rivalShot?.place) {
      const q = g.rivalShot.place;
      const [u, v] = pos(q.x, q.z);
      light(u, v, 43 * U, '#ff8236e0');
      line('#ffc040', u - 16 * U, v, u + 16 * U, v, 7 * U);
    }
    if (!reading) for (const q of g.shots) {
      const [x, y, f] = pos(q.x, q.z),
        [a, b] = pos(q.x - q.dx * 0.039, q.z - 0.039);
      let r = U * f * (q.type === 1 ? 2.2 : q.type === 2 ? 5 : q.hero === 0 ? 5.2 : q.hero === 1 ? 2.9 : 3.8),
        col = q.crit ? '#ff61bb' : q.type === 2 ? '#ff6821' : q.tint || (q.type === 1 ? '#3cffff' : '#ffca25');
      if (q.hero === 2 && !q.type) poly('#bafcff', [x,y-r*1.73,x+r*1.36,y,a,b+r,x-r*1.36,y]);
      line(col + '5a', x, y, a, b, r * 3);
      line(col, x, y, a, b, r * 1.75);
      line('#fffde4', x, y, (x + a) / 2, (y + b) / 2, r * 0.84);
    }
    if (g.boss?.hp > 0) {
      drone(g.boss, g);
      const [u, v] = pos(g.boss.x, g.boss.z);
      if (!g.shared && Math.abs(g.x - g.boss.x) < 0.23) {
        const r = Math.min(half * 0.435, 145 * U) * 0.36 * (1 + 0.034 * Math.cos(sceneClock(g) * 8));
        oval('transparent', u, v, r, r, '#ffed8b', 2);
        light(u, v, r * 1.43, '#ffe3736e');
      }
    }
    for (const e of g.foes) if (e.z < 1.15) drone(e, g);
    for (const e of g.orbs) {
      const [x, y, f] = pos(e.x, e.z);
      local(x, y, f * U);
      light(0, 0, 44, '#ffff50ee');
      oval('#ff9b1d', 0, 0, 18, 18, '#fff799', 3);
      poly('#ffffb8', [0, -13, 4, -4, 13, 0, 4, 4, 0, 13, -4, 4, -13, 0, -4, -4]);
      c.restore();
    }

    const size = Math.min(half * 0.0047, 1.47 * U)*pilotScale(g);
    slots(g.stats.wing, g.x, formation);
    for (let i = 1; i < formation.length; i++) {
      const [x, y] = pos(formation[i][0], formation[i][1]);
      drawModel('drone30', x, y, size * 47, g.tilt * 0.18);
    }
    starEffects(g, segment, rock);
    if(g.lane)laneGates(g.lane);
    if(g.pair)for(const p of g.people)if(p.lane)laneGates(p.lane);
    const [x, y] = pos(g.x, 0);
    const flying = !g.second || g.lead.hp > 0;
    if (flying && (g.shield > 0 || g.safe > 0.04)) oval('#9defff2a', x, y, size * 57, size * 47, '#a8ffffdc', 2);
    if (!reading && g.beam) {
      let l = pos(g.beamX, 0),
        r = pos(g.beamX, 1);
      line('#00f5ffd9', l[0], l[1], r[0], r[1], 16 * U);
      line('white', l[0], l[1], r[0], r[1], 6 * U);
    }
    plane(x, y, size * (g.second ? (flying ? 0.75 : 0.48) : 1), g.tilt, g.pilot, g.level, g.over, sceneClock(g), flying, g.lead || g);
    if (g.second) {
      const mate = g.second,
        [u, v] = pos(mate.x, 0);
      if (mate.hp && mate.safe > 0.04) oval('#9defff2a', u, v, size * 57, size * 47, '#a8ffffdc', 2);
      plane(
        u,
        v,
        size * (mate.hp ? 0.75 : 0.48),
        mate.tilt,
        g.partner ?? (g.pilot + 1) % 3,
        mate.rank,
        g.over,
        sceneClock(g),
        mate.hp > 0, mate,
      );
    }

    if (reading) fx.length=0;
    for (let i = fx.length - 1; i >= 0; i--) {
      let a = fx[i];
      a.t -= dt;
      if (a.t <= 0) {
        fx.splice(i, 1);
        continue;
      }
      if (a.arc) {
        const l = pos(a.arc[0].x, a.arc[0].z), r = pos(a.arc[1].x, a.arc[1].z);
        line('#41ffff', l[0], l[1], r[0], r[1], 4);
        line('white', l[0], l[1], r[0], r[1], 1.4);
      } else {
        a.x += a.dx * dt;
        a.y += a.dy * dt;
        a.dy += dt * 123;
        c.globalAlpha = a.t / a.life;
        oval(a.col, a.x, a.y, a.r * (a.t / a.life));
        c.globalAlpha = 1;
      }
    }
    if (g.pulseFlash > 0) {
      c.globalAlpha = (g.pulseFlash / 0.66) * (0.2 + flashGain() * 0.8);
      const r = (0.67 - g.pulseFlash) * Math.hypot(W, H) * 2;
      const [origin] = pos(g.burstX ?? g.x, 0);
      oval('#7defff42', origin, y, r, r, '#afffff', 12 * U);
      oval('transparent', origin, y, r * 0.86, r * 0.86, '#ffffff', 3 * U);
      c.globalAlpha = 1;
    }
    if(view)c.restore();
    if (rim) {
      let p = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, Math.max(W, H) * 0.6);
      p.addColorStop(0, '#ff002200');
      p.addColorStop(1, '#ff224479');
      c.fillStyle = p;
      c.globalAlpha = flashGain();
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
  }

  let time = 0,
    wasHome = true,
    departure = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(dt, g, pilot, area) {
    time += dt;
    if (!g) {
      invalidateFrame();
      wasHome = true;
      c.clearRect(0, 0, W, H);
      const port = W / H <= 1.2,
        preview = +canvas.dataset.preview || 0;
      if(canvas.dataset.refit){
        const narrow=W<810 || W/H<1.16;
        const scale=(+canvas.dataset.zoom||1)*Math.min(narrow?W*.89:W*.53,narrow?H*.51:H*.78);
        const x=W*(narrow?.5:.66),y=H*(narrow?.286:.46);
        local(x,y,1,Number(canvas.dataset.orbit||0)+.027*Math.sin(time*.72));
        flatFittings(c,drawModel,canvas.previewGear,preview,scale,time,false);
        drawModel('flight'+pilot+preview,0,0,scale);
        flatFittings(c,drawModel,canvas.previewGear,preview,scale,time,true);
        c.restore();return;
      }
      const part = Number(canvas.dataset.part);
      const workshop = Number.isInteger(part) && W >= 960 && !port;
      const size = preview
        ? Number(canvas.dataset.zoom || 1) * Math.min(W * (port ? 1.02 : 0.65), H * 0.97)
        : Math.min(W * (port ? 1.04 : 0.67), H * 1.21) * (workshop ? 0.85 : 1);
      const id = preview ? 'angle' + pilot + preview : 'hero' + pilot + '1';
      const cx = W * (port ? 0.5 : workshop ? 0.687 : 0.662),
        cy = H * (port ? (preview ? 0.263 : 0.357) : 0.46) + 4 * Math.sin(time * 1.4);
      if (workshop) {
        const mark = document.getElementById('aimPart');
        const [dx, dy] = [
          [0.121, 0.088],
          [-0.11, 0.003],
          [0.094, -0.096],
          [0.308, 0.024],
        ][part];
        if (mark) mark.style.transform = `translate3d(${cx + dx * size}px,${cy + dy * size}px,0)`;
      }
      if (!preview) {
        local(cx, cy, 1, -0.27);
        c.globalCompositeOperation = 'lighter';
        for (const s of [-1, 1]) {
          const x = size * (s === 1 ? 0.244 : 0.17),
            y = size * s * 0.04;
          const jet = c.createLinearGradient(x, y, x + size * 0.243, y);
          jet.addColorStop(0, '#dbfdff');
          jet.addColorStop(0.28, '#67eeffb3');
          jet.addColorStop(1, '#78eaff00');
          poly(jet, [
            x,
            y - size * 0.019,
            x + size * 0.34,
            y - size * 0.003,
            x + size * 0.34,
            y + size * 0.003,
            x,
            y + size * 0.019,
          ]);
        }
        c.restore();
      }
      drawModel(id, cx, cy, size, 0.02 * Math.sin(time * 0.77));
      return;
    }
    if (wasHome) {
      departure = motion.matches ? 0 : 0.76;
      wasHome = false;
    }
    departure = g.state === 'question' || g.challenge ? 0 : Math.max(0, departure - dt);
    // The flight clock is held, but short flashes may still be completing.
    // Age the rim independently of the remaining invulnerability time.
    const asking = g.readPause && (g.state === 'question' || !!g.challenge);
    const question = asking && !g.pair ? (g.challenge || g.lane || g.gate || g.q) : null;
    const warning = !g.second && g.safe > 0.75 && g.safe <= 1.05 && g.t > 1.5 && !g.pulseFlash;
    if (!warning) rimAge = 0;
    else if (asking || g.state === 'reveal') rimAge += dt;
    const rim = warning && g.safe - rimAge > 0.75;
    if (question && !(g.lane?.locked >= 0) && question === frozenQuestion && lastX === g.x && lastTilt === g.tilt && lastMotion === motion.matches &&
        lastPulse === g.pulseFlash && lastRim === rim && lastFlash === flashGain()) return;
    frozenQuestion = departure === 0 ? question : null;
    lastX = g.x;
    lastTilt = g.tilt;
    lastMotion = motion.matches;
    lastPulse = g.pulseFlash;
    lastRim = rim;
    lastFlash = flashGain();
    render(g, asking ? 0 : dt*(g.motionScale ?? 1), rim);
    if (departure > 0) {
      const u = departure / 0.76;
      for (const sign of [-1, 1]) {
        const turn = (1 - u) * Math.PI * 0.55;
        if(g.auto){
          // The escort pair banks out high and wide, clear of the starting seats.
          drawModel('flight' + ((pilot + (sign < 0 ? 1 : 2)) % 3) + '1',
            W * (.5 + sign * (.39 + (1-u) * .19)), H * (.66 - (1-u) * .48),
            Math.min(W*.115,H*.195)*u, sign * (.54 + turn));
          continue;
        }
        drawModel(
          'flight' + ((pilot + (sign < 0 ? 1 : 2)) % 3) + '1',
          W / 2 + sign * half * (0.38 + (1 - u) * 1.54),
          H * (0.93 - (1 - u) * 0.79),
          Math.min(W * 0.3, H * 0.43) * u,
          sign * turn,
        );
      }
    }
  }
  function effect(k, v) {
    invalidateFrame();
    if (k === 'reset') { fx.length = 0; rimAge = 0; }
    if (k === 'boom') burst(v, v.kind === 'boss' ? 113 : v.kind === 'tank' ? 22 : 16, '#ff8320');
    if (k === 'orb') burst(v, 20, '#fff389');
    if (k === 'equip') burst(v || { x: 0, z: 0 }, 16, '#63f2ff');
    if (k === 'spark') burst(v, 5, v?.crit ? '#ff69d4' : v?.tint || '#ffe35c');
    if (k === 'arc') fx.push({ arc: v, t: 0.15 });
  }
  return {
    draw,
    effect,
    resize: fit,
    projectLane,
    dispose() {
      canvas.removeEventListener('contextrestored', fit);
      for (const img of images.values()) img.onload = null;
      images.clear();
      badges.clear();
      fx.length = 0;
      canvas.width = canvas.height = 1;
    },
  };
}
