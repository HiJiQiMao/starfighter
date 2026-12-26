import * as T from 'three';
// A lofted airframe with variable-section intakes, an airfoil profile and a separate canopy.
export const airframes = [
  ['赤霄', 'JX-01', '朱红', '突击型', '#c52119', '#e5e3dc', '#ffbc44', '#7aefff'],
  ['流萤', 'JX-07', '紫晶', '截击型', '#6543c0', '#d9e3f6', '#f0acff', '#f898ff'],
  ['白隼', 'JX-12', '冰川', '护卫型', '#1364a1', '#e8eff2', '#4defef', '#48eeff'],
];
const PI = Math.PI,
  ink = '#101927',
  coal = '#272f3c',
  steel = '#677787',
  silver = '#a5b1be',
  white = '#fff4de';
export function flag(ctx, x, y, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 30, w / 30);
  ctx.fillStyle = '#ed151d';
  ctx.fillRect(0, 0, 30, 20);
  ctx.fillStyle = '#ffde00';
  for (const [a, b, r] of [
    [5, 5, 3],
    [10, 2, 1],
    [12, 4, 1],
    [12, 7, 1],
    [10, 9, 1],
  ]) {
    const start = r === 3 ? -PI / 2 : Math.atan2(5 - b, 5 - a);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const f = start + (PI * i) / 5,
        k = i % 2 ? r * 0.381966 : r;
      ctx.lineTo(a + Math.cos(f) * k, b + Math.sin(f) * k);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
function livery(kind) {
  const [name, code, , , paint, pearl, gold, lamp] = airframes[kind];
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 1024;
  const c = cv.getContext('2d');
  c.scale(2, 2);
  function p(color, pts, line = 0) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    if (line) {
      c.lineWidth = line;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  c.fillStyle = pearl;
  c.fillRect(0, 0, 1024, 512);
  for (let k = 0; k < 2; k++) {
    c.save();
    c.translate(k * 512, 0);
    if (k === 0) {
      p(paint, [0, 0, 512, 0, 512, 262, 380, 92, 0, 32]);
      p(paint, [0, 98, 179, 136, 451, 327, 292, 258, 57, 172, 0, 166]);
      p(coal, [0, 469, 198, 397, 410, 381, 512, 332, 512, 512, 0, 512]);
      p(gold, [0, 68, 260, 108, 385, 189, 238, 120, 0, 76]);
      p(ink, [0, 22, 512, 33, 512, 45, 0, 28]);
      p(paint, [343, 0, 387, 0, 512, 209, 512, 341]);
      p(paint, [443, 0, 512, 0, 512, 512, 458, 512]);
      p(gold, [433, 0, 441, 0, 452, 512, 444, 512]);
      p(silver, [0, 362, 187, 333, 265, 376, 0, 436]);
      c.save();
      c.translate(257, 230);
      c.rotate(0.33);
      c.fillStyle = ink;
      c.font = 'italic 900 76px Bahnschrift,Arial';
      c.fillText(code.slice(-2), -40, 69);
      c.font = 'bold 13px Arial';
      c.fillText('N O V A', -29, 87);
      c.restore();
      for (let i = 0; i < 8; i++) p(coal, [78 + i * 9, 244, 85 + i * 9, 249, 76 + i * 9, 275, 69 + i * 9, 272]);
      for (const j of [56, 112, 440]) p('#ffffff90', [8, j, 363, j + 9, 500, j - 18], 1);
      for (const j of [81, 164, 326, 418]) p('#121e3190', [j, 5, j + 16, 167, j - 12, 304, j + 5, 495], 1.35);
      for (const y of [41, 351, 391, 447]) {
        p('#202938a0', [5, y, 251, y - 11, 505, y + 7], 1.1);
        for (let j = 15; j < 500; j += 8) c.fillRect(j, y + 5 - Math.min(j, 500 - j) * 0.042, 1.3, 1.3);
      }
      for (let j = 0; j < 4; j++)
        p(gold, [305 + j * 18, 412, 315 + j * 18, 411, 324 + j * 18, 460, 314 + j * 18, 461]);
    } else {
      c.fillStyle = paint;
      c.fillRect(0, 0, 512, 512);
      p(coal, [0, 367, 512, 255, 512, 512, 0, 512]);
      p(pearl, [0, 278, 512, 135, 512, 256, 0, 331]);
      p(gold, [0, 340, 512, 259, 512, 270, 0, 356]);
      c.fillStyle = white;
      c.fillRect(108, 34, 282, 158);
      flag(c, 116, 40, 266);
      c.fillStyle = white;
      c.font = 'italic 900 88px Bahnschrift,Arial';
      c.fillText(code.slice(-2), 196, 435);
      for (let j = 56; j < 510; j += 141) p('#0d162857', [j, 4, j - 12, 504], 1.8);
    }
    c.restore();
  }
  const texture = new T.CanvasTexture(cv);
  texture.flipY = false;
  texture.anisotropy = 8;
  return texture;
}
function paintShader(kind) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { dye:{value:new T.Color(0)}, markings: { value: livery(kind) }, sun: { value: new T.Vector3(0.4, 0.65, -0.6).normalize() } },
    vertexShader: `
 attribute vec3 color;attribute float finish;
 varying vec3 n,p,localPos,base;varying vec2 st;varying float gloss;
 void main(){vec4 pt=modelMatrix*vec4(position,1.0);p=pt.xyz;localPos=position;n=mat3(modelMatrix)*normal;st=uv;base=color;gloss=finish;gl_Position=projectionMatrix*viewMatrix*pt;}`,
    fragmentShader: `
 uniform sampler2D markings;uniform vec3 sun,dye;varying vec3 n,p,localPos,base;varying vec2 st;varying float gloss;
 float grain(vec2 pos){return fract(sin(dot(pos,vec2(12.991,78.431)))*43758.54);}
 void main(){
 vec3 V=normalize(cameraPosition-p),N=normalize(n);if(dot(V,N)<0.)N=-N;
 vec3 R=reflect(-V,N),k=normalize(sun);float edge=pow(1.-clamp(dot(N,V),0.,1.),3.2);
 vec3 paint=base;if(st.x>=0.)paint*=texture2D(markings,st).rgb;
 // Engraved service panels, anti-glare paint, flush fasteners, and contact darkening.
 if(gloss<.85 && !(st.x>.612 && st.x<.88 && st.y>.066 && st.y<.35)){
  if(dot(dye,dye)>0.){
   float high=max(paint.r,max(paint.g,paint.b));
   float chroma=high-min(paint.r,min(paint.g,paint.b));
   paint=mix(paint,dye*high,smoothstep(.07,.28,chroma)*.94);
  }
  vec3 L=localPos;L.x=abs(L.x);float z=L.z;
  vec2 panel=vec2((L.x+.28*L.y)*5.,(z-.21*L.x+.28*L.y)*2.08);
  vec2 wall=abs(fract(panel)-.5);
  float rivet=length(vec2(abs(wall.y-.028)*2.,fract(panel.x*4.)-.5));
  float seam=1.-smoothstep(.001,.008+min(.02,fwidth(panel.y)*.55),wall.y);
  float details=seam*.33+(1.-smoothstep(.003,.014,wall.x))*.14+(1.-smoothstep(.022,.06,rivet))*.49;
  paint*=1.-details*(1.-smoothstep(.025,.08,fwidth(panel.x)));
  paint*=1.-.38*exp(-abs(L.x-.37)*14.)*smoothstep(-1.26,-.98,z)*(1.-smoothstep(.22,.86,z));
  paint*=1.-.29*exp(-abs(L.x-.99)*14.)*smoothstep(-.62,-.34,z)*(1.-smoothstep(.79,1.5,z));
  paint*=1.-.24*exp(-abs(L.x-.218)*16.)*smoothstep(-1.81,-1.44,z)*(1.-smoothstep(-.45,-.27,z));
  if(L.x<.34&&z< -1.67 && L.y>.084)paint*=.84;
 }
 float sky=smoothstep(-.16,.26,R.y);float band=exp(-abs(R.y-.12)*10.);
 vec3 env=mix(vec3(.035,.07,.14),mix(vec3(.99,.79,.58),vec3(.12,.34,.61),smoothstep(.0,.69,R.y)),sky);
 env+=vec3(1.,.72,.44)*band*.46;
 float sunlit=max(dot(R,k),0.);float key=max(dot(N,k),0.);float wrap=.5+.5*N.y;
 float metal=clamp(gloss,0.,1.);
 vec3 fill=vec3(.29,.37,.50)+vec3(.44,.45,.48)*wrap+vec3(.39,.28,.16)*key;
 vec3 rgb=paint*fill*(1.-.27*metal)+env*(.40*metal+.37*edge);
 rgb+=vec3(1.,.68,.36)*(pow(sunlit,36.)*.46+pow(sunlit,160.)*2.4+pow(sunlit,5.)*.105);
 rgb+=pow(max(0.,dot(R,normalize(vec3(-.91,.47,.44)))),32.)*vec3(.42,.71,1.)*(.4+metal);
 rgb+=vec3(.68,.89,1.)*edge*.27;
 if(gloss>.94){
  rgb=vec3(.017,.055,.096)+env*(.71+.35*edge)+vec3(.14,.52,.76)*pow(max(0.,N.y),3.)*.31;
  rgb+=vec3(1.,.92,.72)*(pow(sunlit,130.)*3.8+.34*band);
  rgb+=vec3(.81,.93,1.)*pow(max(0.,1.-abs(R.x+.34)*4.),24.)*.67;
  rgb+=vec3(.13,.31,.52)*edge;
  float reflected=smoothstep(-.3,.22,R.y);rgb+=.038*sin(R.x*33.+R.z*7.)*reflected;
  rgb+=vec3(.97,.77,.37)*.28*exp(-abs(R.y+.076)*40.);
 }
 if(gloss>1.5||(st.x>.612 && st.x<.88 && st.y>.066 && st.y<.35))rgb=paint;else rgb+=(grain(floor(localPos.xz*1349.))-.5)*.025;
 gl_FragColor=vec4(rgb,1.);}`,
  });
}
const colors = new Map();
function rgb(hex) {
  if (!colors.has(hex)) colors.set(hex, new T.Color(hex).convertLinearToSRGB().toArray());
  return colors.get(hex);
}
function meshBuilder(mat) {
  const pos = [],
    uv = [],
    colors = [],
    finish = [],
    indices = [];
  function patch(slices, rings, xyz, color, gloss = 0.19, tex = null) {
    const start = pos.length / 3;
    for (let j = 0; j <= slices; j++)
      for (let i = 0; i <= rings; i++) {
        const a = i / rings,
          b = j / slices;
        pos.push(...xyz(a, b, i, j));
        colors.push(...rgb(color));
        finish.push(gloss);
        uv.push(...(tex ? tex(a, b) : [-1, -1]));
        if (i && j) {
          let t = start + j * (rings + 1) + i;
          indices.push(t - rings - 2, t - rings - 1, t, t - rings - 2, t, t - 1);
        }
      }
  }
  function quad(t, a, b, c, d, g = 0.19, tex = null) {
    patch(1, 1, (u, v) => (v ? (u ? c : d) : u ? b : a), t, g, tex);
  }
  function loft(t, x, rows, gloss = 0.2, k = 0.84, N = 32) {
    patch(
      rows.length - 1,
      N,
      (a, b, i, j) => {
        const [z, w, y, h, dx = 0] = rows[j],
          q = a * 2 * PI,
          sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), k);
        return [x + dx + w * sp(Math.cos(q)), y + h * sp(Math.sin(q)), z];
      },
      t,
      gloss,
    );
  }
  function band(t, x, z, z1, cy, r, r1, g = 0.45, n = 32) {
    loft(
      t,
      x,
      [
        [z, r, cy, r],
        [z1, r1, cy, r1],
      ],
      g,
      1,
      n,
    );
  }
  function wing(s, rows, mode = 0, t = '#ffffff', g = 0.12) {
    for (let layer of [1, -1]) {
      patch(
        rows.length - 1,
        13,
        (a, b, i, j) => {
          const [x, z0, z1, y, thick] = rows[j];
          return [
            s * x,
            y + thick * layer * Math.pow(Math.max(0, Math.sin(PI * a)), 0.52) * (1.34 - 0.7 * a),
            z0 + a * (z1 - z0),
          ];
        },
        t,
        g,
        mode > 0 && layer > 0 ? (u, v) => [0.004 + (mode === 1 ? 0 : 0.5) + v * 0.492, 0.006 + 0.988 * u] : null,
      );
    }
  }
  function tail(s, rows) {
    for (let layer of [1, -1])
      patch(
        rows.length - 1,
        9,
        (a, b, i, j) => {
          const [x, z0, z1, y, h] = rows[j];
          return [s * (x + layer * h * Math.sin(a * PI)), y, z0 + (z1 - z0) * a];
        },
        '#ffffff',
        0.12,
        (u, v) => [
          0.504 + 0.492 * (layer * s < 0 ? u : 1 - u),
          0.006 +
            (1 - (rows[Math.round(v * (rows.length - 1))][3] - rows[0][3]) / (rows.at(-1)[3] - rows[0][3])) *
              0.988,
        ],
      );
  }
  function mesh() {
    let geo = new T.BufferGeometry();
    for (const [k, arr, n] of [
      ['position', pos, 3],
      ['color', colors, 3],
      ['finish', finish, 1],
      ['uv', uv, 2],
    ])
      geo.setAttribute(k, new T.Float32BufferAttribute(arr, n));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return new T.Mesh(geo, mat);
  }
  return { loft, patch, band, wing, tail, quad, mesh };
}
export function interceptor(kind) {
  const root = new T.Group(),
    mat = paintShader(kind),
    { loft, patch, band, wing, tail, quad, mesh } = meshBuilder(mat);
  const [name, code, , , red, pearl, gold, lamp] = airframes[kind],
    light = kind !== 1 ? pearl : '#c0c9df';
  // Blended lifting body, radome, spine, dorsal hatch and smoked panoramic glass.
  const body = [
    [-2.84, 0.03, -0.092, 0.033],
    [-2.55, 0.113, -0.061, 0.084],
    [-2.28, 0.195, -0.01, 0.135],
    [-2.1, 0.235, 0.01, 0.155],
    [-1.8, 0.279, 0.051, 0.192],
    [-1.55, 0.32, 0.08, 0.224],
    [-1.29, 0.394, 0.082, 0.257],
    [-0.78, 0.51, 0.068, 0.304],
    [-0.48, 0.568, 0.056, 0.307],
    [-0.08, 0.673, 0.052, 0.291],
    [0.42, 0.73, 0.043, 0.247],
    [0.93, 0.71, 0.032, 0.195],
    [1.32, 0.581, 0.008, 0.177],
    [1.67, 0.3, 0.04, 0.115],
    [1.82, 0.133, 0.05, 0.061],
    [1.85, 0.003, 0.055, 0.001],
  ];
  loft(light, 0, body, 0.19, 0.82, 44);
  loft(
    ink,
    0,
    [
      [-2.98, 0.001, -0.104, 0.001],
      [-2.84, 0.039, -0.09, 0.039],
      [-2.61, 0.105, -0.07, 0.082],
      [-2.43, 0.158, -0.036, 0.116],
    ],
    0.69,
  );
  loft(
    red,
    0,
    [
      [-2.44, 0.16, -0.037, 0.117],
      [-2.398, 0.172, -0.028, 0.119],
    ],
    0.21,
  );
  loft(
    coal,
    0,
    [
      [-1.94, 0.008, 0.211, 0.01],
      [-1.68, 0.143, 0.256, 0.1],
      [-1.4, 0.211, 0.289, 0.158],
      [-1.15, 0.238, 0.303, 0.183],
      [-0.79, 0.249, 0.315, 0.183],
      [-0.43, 0.243, 0.32, 0.173],
      [-0.19, 0.163, 0.308, 0.14],
      [0.12, 0.045, 0.315, 0.05],
    ],
    0.55,
  );
  const canopy = [
    [-1.843, 0.032, 0.255, 0.037],
    [-1.71, 0.103, 0.299, 0.075],
    [-1.56, 0.17, 0.348, 0.128],
    [-1.38, 0.203, 0.375, 0.17],
    [-1.13, 0.221, 0.392, 0.207],
    [-0.84, 0.224, 0.403, 0.211],
    [-0.63, 0.209, 0.402, 0.188],
    [-0.414, 0.181, 0.385, 0.156],
    [-0.31, 0.103, 0.373, 0.086],
  ];
  loft('#055589', 0, canopy, 0.989, 1, 56);
  loft(
    ink,
    0,
    [
      [-1.41, 0.205, 0.374, 0.172],
      [-1.386, 0.21, 0.375, 0.178],
    ],
    0.63,
    1,
    48,
  );
  loft(
    silver,
    0,
    [
      [-1.414, 0.206, 0.374, 0.173],
      [-1.406, 0.206, 0.375, 0.173],
    ],
    0.48,
    1,
    48,
  );
  loft(
    red,
    0,
    [
      [-0.469, 0.21, 0.354, 0.21],
      [-0.348, 0.23, 0.35, 0.207],
      [-0.206, 0.22, 0.34, 0.198],
      [0.24, 0.201, 0.314, 0.137],
      [0.81, 0.136, 0.258, 0.083],
      [1.43, 0.04, 0.165, 0.028],
    ],
    0.22,
  );
  loft(
    ink,
    0,
    [
      [0.06, 0.08, 0.453, 0.007],
      [0.36, 0.09, 0.426, 0.013],
      [0.94, 0.028, 0.319, 0.01],
    ],
    0.5,
  );
  for (const s of [-1, 1]) {
    const row = (points) => points.map(([z, w, y, h, x]) => [z, w, y, h, x * s]);
    // Painted chine and leading-edge extensions flow from the cockpit into the air intakes.
    loft(
      red,
      0,
      row([
        [-2.345, 0.012, 0.017, 0.016, 0.158],
        [-1.95, 0.043, 0.087, 0.055, 0.223],
        [-1.48, 0.062, 0.192, 0.049, 0.27],
        [-1.05, 0.155, 0.199, 0.065, 0.384],
        [-0.4, 0.199, 0.177, 0.089, 0.431],
        [0.26, 0.115, 0.164, 0.061, 0.468],
      ]),
      0.28,
    );
    loft(
      gold,
      0,
      row([
        [-1.97, 0.004, 0.142, 0.006, 0.17],
        [-1.47, 0.018, 0.234, 0.012, 0.24],
        [-0.64, 0.018, 0.288, 0.01, 0.311],
        [0.11, 0.006, 0.279, 0.006, 0.362],
      ]),
      0.48,
    );
    const wingShape = [
      [
        [0.29, -1.22, 1.24, 0.024, 0.128],
        [0.78, -0.862, 1.329, 0.034, 0.125],
        [1.14, -0.42, 1.375, 0.073, 0.098],
        [2.19, 0.64, 1.379, 0.105, 0.043],
        [2.5, 0.977, 1.333, 0.129, 0.024],
        [2.52, 1.026, 1.308, 0.135, 0.003],
      ],
      [
        [0.29, -0.92, 1.35, 0.018, 0.098],
        [0.75, -0.845, 1.269, 0.081, 0.108],
        [1.28, -0.42, 1.212, 0.156, 0.087],
        [1.926, -0.079, 0.704, 0.176, 0.045],
        [2.36, -0.59, 0.33, 0.249, 0.034],
        [2.467, -0.68, 0.126, 0.298, 0.006],
      ],
      [
        [0.29, -1.112, 1.516, 0.029, 0.133],
        [0.89, -0.85, 1.327, 0.042, 0.122],
        [1.21, -0.43, 1.32, 0.045, 0.104],
        [1.64, 0.191, 1.445, 0.036, 0.076],
        [2.255, 0.935, 1.764, 0.146, 0.052],
        [2.325, 1.074, 1.804, 0.214, 0.013],
      ],
    ][kind];
    wing(s, wingShape, 1);
    wing(
      s,
      [
        [0.35, 0.78, 1.99, 0.024, 0.057],
        [0.79, 1.05, 2.116, 0.125, 0.049],
        [1.456, 1.679, 2.04, 0.233, 0.019],
        [1.54, 1.793, 1.93, 0.251, 0.002],
      ],
      0,
      red,
    );
    wing(
      s,
      [
        [0.47, 0.976, 1.67, 0.052, 0.04],
        [1.035, 1.39, 1.841, 0.242, 0.023],
        [1.483, 1.763, 1.92, 0.274, 0.008],
      ],
      0,
      pearl,
    );
    // Canards, missile rails and position lights.
    wing(
      s,
      [
        [0.214, -1.465, -0.86, 0.083, 0.047],
        [0.375, -1.312, -0.706, 0.103, 0.033],
        [kind === 2 ? 1.19 : 0.93, -1.041, -0.942, 0.164, 0.009],
      ],
      0,
      red,
    );
    wing(
      s,
      [
        [0.412, -1.239, -0.841, 0.139, 0.009],
        [0.8, -1.074, -0.982, 0.164, 0.006],
      ],
      0,
      light,
    );
    let [tip, lead, back, high] = wingShape.at(-1);
    tip *= s;
    loft(
      coal,
      tip,
      [
        [lead - 0.206, 0.002, high, 0.002],
        [lead - 0.055, 0.039, high, 0.039],
        [back, 0.045, high, 0.04],
        [back + 0.132, 0.012, high, 0.016],
      ],
      0.62,
      1,
      14,
    );
    band(s < 0 ? '#ff4023' : '#5fffe6', tip, back - 0.06, back + 0.03, high, 0.05, 0.044, 2);
    const axis = s * 0.704,
      cy = 0.043;
    // Intake duct, diffuser cone and turbine fan blades.
    const dir = kind === 1 ? -0.88 : -0.724;
    loft(
      pearl,
      axis,
      [
        [dir, 0.269, cy, 0.225],
        [dir + 0.071, 0.314, cy, 0.246],
        [dir + 0.279, 0.333, cy, 0.273],
        [0.45, 0.354, cy, 0.292],
        [1.175, 0.313, cy, 0.277],
        [1.492, 0.281, cy, 0.244],
      ],
      0.33,
      0.91,
    );
    loft(
      ink,
      axis,
      [
        [dir - 0.009, 0.272, cy, 0.227],
        [dir + 0.041, 0.243, cy, 0.207],
        [dir + 0.081, 0.001, cy, 0.001],
      ],
      0.24,
      0.94,
    );
    loft(
      steel,
      axis,
      [
        [dir - 0.011, 0.277, cy, 0.233],
        [dir - 0.021, 0.255, cy, 0.21],
        [dir + 0.024, 0.234, cy, 0.19],
      ],
      0.7,
      0.93,
    );
    for (let j = 0; j < 22; j++) {
      function blade(a, r, z) {
        return [axis + Math.cos(a) * r, cy + Math.sin(a) * r * 0.83, dir + z];
      }
      let a = (j * 2 * PI) / 22;
      quad(
        j % 2 ? silver : steel,
        blade(a, 0.047, 0.001),
        blade(a + 0.2, 0.047, 0.001),
        blade(a + 0.66, 0.223, 0.04),
        blade(a + 0.5, 0.222, 0.032),
        0.71,
      );
    }
    band(silver, axis, dir - 0.061, dir + 0.041, cy, 0.002, 0.061, 0.77);
    loft(
      red,
      axis,
      [
        [dir - 0.038, 0.044, 0.269, 0.026],
        [dir + 0.094, 0.121, 0.286, 0.053],
        [dir + 0.402, 0.18, 0.296, 0.098],
        [0.438, 0.18, 0.31, 0.114],
        [0.918, 0.149, 0.308, 0.084],
        [1.25, 0.078, 0.271, 0.062],
      ],
      0.19,
    );
    // Variable-area exhaust with alternating ceramic petals.
    for (const [a, b, r, r1, color, g] of [
      [1.3, 1.39, 0.306, 0.315, ink, 0.5],
      [1.39, 1.5, 0.316, 0.293, steel, 0.78],
      [1.5, 1.66, 0.286, 0.264, coal, 0.6],
      [1.649, 1.69, 0.269, 0.28, gold, 0.59],
      [1.681, 1.94, 0.272, 0.225, ink, 0.4],
      [1.94, 1.943, 0.23, 0.164, lamp, 2],
      [1.93, 1.939, 0.17, 0.001, '#ffffff', 2],
    ])
      band(color, axis, a, b, cy, r, r1, g);
    for (let j = 0; j < 24; j++) {
      const pt = (u, z, r) => [axis + r * Math.cos((PI * 2 * u) / 24), cy + r * Math.sin((PI * 2 * u) / 24), z];
      quad(
        j % 2 ? steel : silver,
        pt(j, 1.692, 0.279),
        pt(j + 0.93, 1.692, 0.279),
        pt(j + 0.82, 1.943, 0.234),
        pt(j + 0.11, 1.943, 0.234),
        0.75,
      );
    }
    for (let j = 0; j < 7; j++) {
      let z = 0.03 + j * 0.055;
      quad(
        coal,
        [0.602 * s, 0.412, z],
        [0.812 * s, 0.417, z + 0.048],
        [0.822 * s, 0.412, z + 0.076],
        [0.599 * s, 0.412, z + 0.027],
        0.49,
      );
    }
    const h = kind === 2 ? 0.985 : kind === 1 ? 0.73 : 0.86;
    tail(s, [
      [0.813, 0.4, 1.546, 0.194, 0.061],
      [0.96, 0.731, 1.669, 0.446, 0.045],
      [1.092, 1.205, 1.861, h + 0.102, 0.021],
      [1.102, 1.247, 1.833, h + 0.129, 0.002],
    ]);
    for (let i = 0; i < 2; i++) {
      const x = (1.29 + 0.294 * i) * s,
        z = kind === 1 ? -0.87 : -0.39 + 0.31 * i;
      loft(
        steel,
        x,
        [
          [z, 0.001, -0.107, 0.001],
          [z + 0.116, 0.048, -0.107, 0.048],
          [z + 0.91, 0.055, -0.107, 0.054],
          [z + 1.09, 0.021, -0.107, 0.02],
        ],
        0.6,
        1,
        14,
      );
      band(red, x, z + 0.193, z + 0.245, -0.107, 0.055, 0.055, 0.23);
    }
  }
  root.add(mesh());
  root.skin = mat;
  return root;
}
// Mechanical enemies share the airframe lighting, with independent articulated reactor parts.
const alloys = ['#41546b', '#914234', '#484080'];
const lamps = ['#ff742b', '#ff3344', '#62f1ff'];
export function dreadnought(i) {
  const vehicle = new T.Group(),
    skin = paintShader(i),
    color = alloys[i],
    neon = lamps[i],
    armour = ['#acb9c8', '#e8924a', '#a29cce'][i];
  const kit = () => meshBuilder(skin),
    { loft, quad, wing, band, mesh } = kit();
  function ring(m, x, y, z, r, thick, t, g = 0.45, n = 36) {
    m.patch(
      8,
      n,
      (u, v) => {
        let a = 2 * PI * u,
          b = 2 * PI * v;
        return [
          x + Math.cos(a) * (r + Math.cos(b) * thick),
          y + Math.sin(a) * (r + Math.cos(b) * thick),
          z + Math.sin(b) * thick,
        ];
      },
      t,
      g,
    );
  }
  function rotor(m, x, y, z, r, t) {
    m.band(ink, x, z - 0.22, z, y, r, r, 0.62);
    m.band(coal, x, z, z + 0.02, y, r, 0.01, 0.53);
    ring(m, x, y, z + 0.025, r * 0.925, 0.064, t, 2);
    ring(m, x, y, z + 0.046, r * 0.72, 0.068, steel, 0.65);
    for (let j = 0; j < 18; j++) {
      function q(k, v) {
        const a = (2 * PI * (j + k)) / 18;
        return [x + Math.cos(a) * r * v, y + Math.sin(a) * r * v, z + 0.08];
      }
      m.quad(j % 2 ? armour : steel, q(0, 0.35), q(0.6, 0.35), q(1.1, 0.69), q(0.7, 0.69), 0.65);
    }
    m.band(t, x, z + 0.1, z + 0.12, y, r * 0.24, 0.001, 2);
    ring(m, x, y, z + 0.135, r * 0.31, 0.034, ink, 0.41);
  }
  loft(
    color,
    0,
    [
      [-2.48, 0.17, 0.31, 0.07],
      [-1.52, 1.42, 0.23, 0.75],
      [-0.63, 1.68, 0.137, 0.989],
      [0.75, 1.48, 0.1, 0.91],
      [1.27, 1.03, 0.083, 0.82],
      [1.5, 0.71, 0.08, 0.65],
    ],
    0.47,
    0.74,
  );
  loft(
    steel,
    0,
    [
      [-1.67, 0.07, 0.92, 0.035],
      [-0.53, 0.65, 1.03, 0.25],
      [0.23, 0.52, 1.02, 0.24],
      [1.28, 0.32, 0.93, 0.072],
    ],
    0.43,
  );
  const radius = i === 1 ? 1.01 : 0.94;
  for (const [z, z1, r, r1, col, g] of [
    [0.79, 1.21, 1.08, 1.01, coal, 0.56],
    [1.21, 1.32, 1.04, 1.04, armour, 0.49],
    [1.32, 1.54, 1.04, 0.928, ink, 0.47],
    [1.54, 1.61, 0.93, 0.82, silver, 0.65],
    [1.61, 1.65, 0.82, 0.65, coal, 0.49],
    [1.65, 1.68, 0.65, 0.42, ink, 0.5],
    [1.68, 1.82, 0.425, 0.28, neon, 2],
    [1.82, 1.88, 0.28, 0.005, white, 2],
  ])
    band(col, 0, z, z1, 0.1, r * radius, r1 * radius, g, 52);
  vehicle.plating = [];
  for (const s of [-1, 1]) {
    let back = i === 0 ? -1.2 : i === 1 ? -0.27 : -1.6,
      high = i === 2 ? 1.87 : i === 1 ? 0.21 : 0.91;
    wing(
      s,
      [
        [0.64, -1.7, 1.046, 0.09, 0.53],
        [2.15, -1.95, 1.26, 0.21, 0.37],
        [3.53, -1.46, 0.67, 0.37, 0.19],
        [4.73, back - 0.42, back + 0.35, high, 0.055],
        [4.97, back - 0.36, back - 0.28, high + 0.09, 0.025],
      ],
      0,
      color,
      0.29,
    );
    wing(
      s,
      [
        [1.36, -0.54, 0.97, 0.63, 0.084],
        [2.31, -0.9, 0.93, 0.69, 0.091],
        [3.57, -0.83, 0.47, 0.62, 0.076],
        [4.82, back - 0.35, back - 0.18, high + 0.07, 0.035],
      ],
      0,
      armour,
      0.31,
    );
    wing(
      s,
      [
        [1.45, 0.324, 0.42, 0.81, 0.041],
        [2.44, 0.369, 0.49, 0.8, 0.058],
        [3.59, 0.128, 0.29, 0.735, 0.047],
        [4.74, back - 0.32, back - 0.23, high + 0.17, 0.024],
      ],
      0,
      neon,
      2,
    );
    for (let a = 0; a < 3; a++) {
      let f = i === 2 ? 1.27 : 0.86;
      const e = a * 0.44;
      wing(
        s,
        [
          [0.71 + e, -1.93, -0.36, 0.71, 0.24],
          [1.426 + e, -2.47, -0.85, 1.29 * f + 0.08 * e, 0.152],
          [1.697 + e, -2.78, -1.59, 1.74 * f, 0.079],
          [1.74 + e, -2.74, -1.83, 1.8 * f, 0.012],
        ],
        0,
        a === 0 ? armour : color,
        0.36,
      );
      wing(
        s,
        [
          [0.763 + e, -0.69, -0.522, 0.925, 0.04],
          [1.412 + e, -1.56, -1.016, 1.54 * f, 0.046],
          [1.68 + e, -1.966, -1.74, 1.82 * f, 0.021],
        ],
        0,
        neon,
        2,
      );
    }
    // Paired heavy gun barrels, nacelle and detachable armour plate.
    const shield = kit();
    for (let j = 0; j < 2; j++) {
      const x = s * (1.28 + j * 0.4);
      band(ink, x, -0.17, 1.27, -0.24, 0.27, 0.237, 0.51);
      band(steel, x, 1.27, 1.59, -0.24, 0.251, 0.198, 0.67);
      band(neon, x, 1.59, 1.64, -0.24, 0.19, 0.15, 2);
      band(coal, x, 1.64, 1.78, -0.24, 0.17, 0.17, 0.57);
      band(ink, x, 1.78, 1.785, -0.24, 0.17, 0.001, 0.55);
    }
    const x = s * (i === 0 ? 2.83 : i === 1 ? 2.38 : 3.053),
      cy = i === 1 ? 0.32 : 0.04;
    loft(
      coal,
      x,
      [
        [-1.65, 0.38, cy, 0.28],
        [-1.29, 0.77, cy, 0.59],
        [0.41, 0.856, cy, 0.744],
        [0.89, 0.68, cy, 0.633],
      ],
      0.55,
    );
    rotor(shield, x, cy, 1.05, 0.61, neon);
    for (let j = 0; j < 8; j++) {
      let a = (j * PI) / 4;
      const v = (q, r, z) => [x + Math.cos(a + q) * r, cy + Math.sin(a + q) * r, z];
      shield.quad(
        j % 2 ? color : armour,
        v(0, 0.735, 0.59),
        v(0.756, 0.735, 0.59),
        v(0.756, 0.643, 1.19),
        v(0, 0.643, 1.19),
        0.38,
      );
    }
    for (let j = 0; j < 3; j++) {
      const a = 3.56 + j * 0.22;
      quad(
        armour,
        [s * a, 0.09, 0.63],
        [s * (a + 0.168), 0.11, 0.52],
        [s * (a + 0.52), -0.55, 0.43],
        [s * (a + 0.374), -0.59, 0.529],
        0.28,
      );
      quad(
        neon,
        [s * a, 0.118, 0.64],
        [s * (a + 0.17), 0.138, 0.53],
        [s * (a + 0.27), -0.053, 0.51],
        [s * (a + 0.109), -0.094, 0.62],
        2,
      );
    }
    const pod = shield.mesh();
    vehicle.add(pod);
    vehicle.plating.push(pod);
  }
  const wheel = kit();
  ring(wheel, 0, 0, 0, 0.55 * radius, 0.036, neon, 2);
  ring(wheel, 0, 0, -0.08, 0.984, 0.026, steel);
  for (let j = 0; j < 24; j++) {
    function pt(k, r, z = 0) {
      let a = ((j + k) * PI) / 12;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    }
    wheel.quad(
      j % 3 ? armour : neon,
      pt(0.12, 0.67),
      pt(0.65, 0.67),
      pt(0.95, 0.823),
      pt(0.53, 0.823),
      j % 3 ? 0.56 : 2,
    );
  }
  vehicle.ring = wheel.mesh();
  vehicle.ring.position.set(0, 0.1, 1.72);
  vehicle.add(vehicle.ring, mesh());
  return vehicle;
}
export function strikeDrone(i, material) {
  const o = new T.Group(),
    { loft, band, wing, mesh } = meshBuilder(material || paintShader(0));
  const color = ['#bd2743', '#ef8129', '#a958c5', '#c8e5fc'][i],
    lamp = ['#ff2529', '#ffbc34', '#ff72e3', '#57ffff'][i];
  const alt = i === 2,
    elite = i === 1;
  loft(
    ink,
    0,
    [
      [-0.93, 0.02, 0.07, 0.02],
      [-0.44, 0.37, 0.05, 0.249],
      [0.07, 0.388, 0.035, 0.25],
      [0.51, 0.226, 0.03, 0.128],
      [0.77, 0.006, 0.02, 0.003],
    ],
    0.48,
    0.85,
    16,
  );
  loft(
    color,
    0,
    [
      [-0.57, 0.136, 0.21, 0.056],
      [-0.21, 0.226, 0.23, 0.155],
      [0.051, 0.183, 0.24, 0.115],
      [0.47, 0.045, 0.173, 0.014],
    ],
    0.21,
    0.74,
    14,
  );
  for (let s of [-1, 1]) {
    let m = alt ? 0.37 : -0.63;
    wing(
      s,
      [
        [0.14, -0.51, 0.42, 0.061, 0.13],
        [0.54, -0.617, 0.24, 0.156, 0.078],
        [0.89, m - 0.18, m + 0.25, 0.23, 0.051],
        [1.16, m - 0.25, m - 0.17, elite ? 0.45 : 0.286, 0.005],
      ],
      0,
      color,
      0.22,
    );
    wing(
      s,
      [
        [0.28, -0.16, 0.18, 0.21, 0.074],
        [0.54, -0.21, 0.128, 0.251, 0.042],
        [1.05, m - 0.128, m - 0.08, 0.304, 0.003],
      ],
      0,
      steel,
      0.51,
    );
    band(coal, s * 0.443, -0.5, 0.316, 0.075, elite ? 0.231 : 0.132, elite ? 0.183 : 0.086, 0.56, 12);
    band(lamp, s * 0.443, 0.316, 0.361, 0.075, elite ? 0.156 : 0.085, 0.001, 2, 12);
    wing(
      s,
      [
        [0.083, 0.49, 0.58, 0.108, 0.052],
        [0.31, 0.22, 0.34, 0.164, 0.075],
        [0.41, 0.21, 0.23, 0.193, 0.01],
      ],
      0,
      lamp,
      2,
    );
  }
  band(lamp, 0, 0.42, 0.63, 0.051, 0.162, 0.084, 2, 16);
  band(white, 0, 0.63, 0.67, 0.051, 0.085, 0.003, 2, 16);
  o.add(mesh());
  if (i === 3) o.rotation.y = PI;
  return o;
}
export function evolveWings(ship, i) {
  const [, , , , paint, pearl, gold, lamp] = airframes[i];
  ship.parts = [];
  for (let stage = 2; stage <= 6; stage++) {
    const { wing, loft, quad, mesh, band } = meshBuilder(ship.skin);
    for (let s of [-1, 1]) {
      if (stage === 2) {
        loft(
          coal,
          1.31 * s,
          [
            [-1.43, 0.013, 0.144, 0.013],
            [-1.24, 0.078, 0.15, 0.073],
            [-0.444, 0.081, 0.177, 0.084],
            [0.122, 0.162, 0.217, 0.162],
            [0.61, 0.157, 0.185, 0.167],
            [1.02, 0.032, 0.164, 0.029],
          ],
          0.62,
        );
        band(lamp, 1.31 * s, -1.53, -1.24, 0.146, 0.009, 0.061, 2);
        band(gold, 1.31 * s, -0.621, -0.562, 0.172, 0.093, 0.092, 0.44);
        loft(
          paint,
          1.31 * s,
          [
            [-0.27, 0.012, 0.27, 0.018],
            [0.12, 0.107, 0.362, 0.051],
            [0.54, 0.097, 0.341, 0.048],
            [0.856, 0.017, 0.259, 0.02],
          ],
          0.26,
        );
      } else if (stage === 3) {
        wing(
          s,
          [
            [1.12, 0.13, 1.17, 0.081, 0.126],
            [2.02, 0.56, 1.55, 0.18, 0.101],
            [2.91, 1.124, 1.984, 0.339, 0.065],
            [3.27, 1.23, 1.58, 0.568, 0.022],
          ],
          1,
        );
        band(coal, 2.78 * s, 0.534, 1.908, 0.319, 0.019, 0.137, 0.55);
        band(lamp, 2.78 * s, 1.917, 2.37, 0.314, 0.131, 0.003, 2);
      } else if (stage === 4) {
        for (let j = 0; j < 3; j++) {
          const x = s * (0.531 + j * 0.224),
            y = 0.428 - 0.033 * j;
          band(coal, x, -0.588, 0.649, y, 0.101, 0.125, 0.58);
          band(silver, x, -0.661, -0.464, y, 0.097, 0.113, 0.68);
          band(gold, x, -0.65, -0.664, y, 0.09, 0.043, 2);
          band(ink, x, -0.668, -0.671, y, 0.045, 0.001, 0.1);
        }
        wing(
          s,
          [
            [0.39, -0.231, 0.87, 0.512, 0.058],
            [0.706, 0.074, 0.914, 0.654, 0.065],
            [1.207, 0.51, 1.13, 0.736, 0.012],
          ],
          0,
          paint,
          0.27,
        );
      } else if (stage === 5) {
        wing(
          s,
          [
            [1.4, -0.29, 1.399, 0.193, 0.124],
            [1.96, -1.46, 1.37, 0.422, 0.124],
            [2.33, -0.91, 1.59, 0.478, 0.093],
            [2.72, 0.53, 1.49, 0.438, 0.041],
          ],
          1,
        );
        for (let k of [-1, 1]) band(ink, s * 2.035 + k * 0.106, -1.754, 1.133, 0.534, 0.057, 0.096, 0.53);
        band(lamp, s * 2.035, -2.4, 1.355, 0.547, 0.005, 0.092, 2);
      } else {
        for (let j = 0; j < 4; j++) {
          const x = 1 + j * 0.54,
            y = 0.52 + 0.085 * j,
            z = 1.4 - 0.13 * j;
          wing(
            s,
            [
              [x, z, z + 0.12, y, 0.025],
              [x + 0.44, z - 0.097, z + 0.712, y + 0.21, 0.07],
              [x + 1.065, z + 0.18, z + 1.32, y + 0.41, 0.054],
              [x + 1.73, z + 1.7, z + 1.784, y + 0.65, 0.003],
            ],
            0,
            j % 2 ? gold : pearl,
            0.61,
          );
          wing(
            s,
            [
              [x, z + 0.21, z + 0.341, y, 0.05],
              [x + 0.586, z + 0.3, z + 1.067, y + 0.121, 0.051],
              [x + 1.6, z + 1.823, z + 2.12, y + 0.54, 0.005],
            ],
            0,
            j % 2 ? lamp : '#ffb233',
            2,
          );
        }
      }
    }
    const part = mesh();
    ship.add(part);
    ship.parts.push(part);
    part.visible = false;
  }
}
