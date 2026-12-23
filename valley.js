// Continuous shoreline. Each tile is lit geometry, the moving ocean reflects the low sun.
import * as T from 'three';
const PI = Math.PI;
function ocean() {
  let seed = 94441;
  const pixels = new Uint8Array(256 * 256);
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const texture = new T.DataTexture(pixels, 256, 256, T.RedFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipMapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms: {
      noiseMap: { value: texture },
      time: { value: 0 },
      nearColor: { value: new T.Color() },
      farColor: { value: new T.Color() },
      shine: { value: new T.Color() },
      sx: { value: 0 },
    },
    vertexShader: `
 varying vec3 point;void main(){vec4 w=modelMatrix*vec4(position,1.);point=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `
 varying vec3 point;uniform sampler2D noiseMap;uniform float time,sx;uniform vec3 nearColor,farColor,shine;
 float wave(vec2 p){return texture2D(noiseMap,p).r;}
 void main(){
  vec2 at=point.xz;float z=max(0.,-at.y);
  vec2 base=vec2(at.x,(at.y-time)*3.4)*.006;
  float big=wave(base*.26+time*.0015);
  float swell=wave(base*.72+big*.014)+wave(base*1.8+big*.009)*.42;
  float whitecap=wave(base*vec2(5.88,6.5)+swell*.032)+wave(base*vec2(17.,13.8)+swell*.042)*.48;
  float chop=(whitecap*.63+swell*.54+big*.39)-.969;
  vec3 v=normalize(cameraPosition-point);
  float dist=1.-v.y;float lightBand=exp(-abs(v.x+sx+chop*.116)*(20.-12.*dist));
  float rim=pow(1.-v.y,4.);
  vec3 c=mix(nearColor,farColor,clamp(pow(dist,1.95)*(.62+big*.33)+chop*.33,0.,1.));
  c+=vec3(.015,.07,.086)*chop;
  float glitter=smoothstep(.11,.45,chop-.043)*pow(lightBand,.49)*(.83+rim);
  c+=shine*(glitter+lightBand*dist*.42);
  c+=smoothstep(.32,.54,chop)*vec3(.20,.32,.33);
  float alpha=(1.-smoothstep(11.,30.,z))*.935;
  gl_FragColor=vec4(c,alpha);
 }`,
  });
  const surface = new T.Mesh(new T.PlaneGeometry(108, 46).rotateX(-PI / 2), mat);
  surface.position.set(0, -0.051, -11.5);
  surface.renderOrder = -10;
  return surface;
}
function geography(seed) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const p = [],
    c = [],
    ix = [];
  // Build layered sandstone shelves, with a separate ledge, a weathered crest and small offshore stacks.
  function mountain(x, z, w, h, shade, cliff = false) {
    const n = w > 2.4 ? 35 : 21,
      m = w > 2.4 ? 13 : 8,
      offset = p.length / 3;
    const drift = (random() - 0.5) * 0.66,
      aspect = 0.89 + random() * 0.98,
      turn = random() * PI * 2;
    const columns = Array.from({ length: n }, () => 0.85 + random() * 0.19);
    const shoulder = 0.39 + random() * 0.39,
      cap = 0.66 + random() * 0.19;
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < n; i++) {
        const a = (2 * PI * i) / n,
          u = j / m,
          l = a + turn,
          ridge =
            0.088 * Math.cos(7 * l + u) + 0.052 * Math.cos(13 * l - 2 * u) + 0.18 * Math.sin(3 * l + 0.74 * u);
        const profile = cliff
          ? 1 - 0.41 * Math.pow(u, 0.41) - 0.59 * Math.pow(u, 9)
          : 1 - 0.59 * Math.pow(u, shoulder) - 0.41 * Math.pow(u, 3.65);
        const radius = w * columns[i] * profile * (1 + ridge + 0.067 * random() + 0.032 * Math.cos(37 * u));
        const edge =
          (0.13 * Math.sin(3 * l + 1.3) + 0.09 * Math.sin(6 * l) + 0.105 * Math.cos(2 * l)) * Math.sin(u * PI);
        const top = u + edge + 0.08 * (random() - 0.5) * (1 - u);
        const moss = u > cap + 0.13 * Math.sin(4 * l) || (u < 0.38 && u > 0.15 && Math.cos(l * 7 + u * 2) > 0.22);
        const k =
          (0.57 + random() * 0.61) * shade * (0.76 + 0.25 * Math.cos(2 * l)) * (0.85 + 0.15 * Math.sin(54 * u));
        p.push(
          x + radius * Math.cos(a) + u * drift * w,
          top * h - 0.22,
          z + radius * Math.sin(a) * aspect + 0.29 * u * w,
        );
        if (moss) c.push(0.058 * k, 0.178 * k, 0.092 * k);
        else c.push(0.088 * k, 0.112 * k, 0.139 * k);
        if (j) {
          const t = offset + j * n + i,
            r = offset + j * n + ((i + 1) % n);
          ix.push(t - n, t, r, r, r - n, t - n);
        }
      }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 14; j++) {
      const x = 11.9 + random() * 5.1,
        z = -j * 7.57 + random() * 3.21;
      const tall = (j + (side > 0 ? 1 : 0)) % 4 < 2;
      mountain(
        side * (x + 1.4),
        z,
        4.2 + random() * 3.51,
        (tall ? 5.4 : 1.4) + random() * 4.4,
        0.86 + random() * 0.38,
        tall,
      );
      if (tall) mountain(side * (x - 0.77), z + 1.67, 3.8, 4.2 + random() * 1.9, 0.87, true);
    }
    for (let j = 0; j < 12; j++) {
      const cluster = -j * 8.83 + random() * 2.6,
        dh = j % 3 === 0 ? 1.63 : 0.54;
      mountain(
        side * (9.86 + random() * 1.36),
        cluster,
        3.63 + random() * 0.86,
        dh + random() * 1.99,
        0.92,
        j % 3 === 0,
      );
      for (let k = 0; k < 3; k++)
        mountain(
          side * (7.1 + random() * 1.38),
          cluster + random() * 3.94,
          1.27 + random() * 0.42,
          0.6 + random() * dh,
          0.79 + random() * 0.32,
          k === 0,
        );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  // Both sides contribute to the translucent horizon. Dropping back faces changes the ridgelines.
  return new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, side: T.DoubleSide }));
}
function stations(object) {
  return object(({ box, tube, plate }) => {
    const lead = '#25354a',
      paint = '#a6bbce',
      glass = '#0c233b',
      beam = '#6bfcff',
      warn = '#ffac5b';
    for (let q = 0; q < 4; q++)
      for (const sign of [-1, 1]) {
        const x = sign * (q % 2 ? 7.88 : 6.86),
          z = -q * 26.5 - 6;
        tube(lead, x, -0.4, z, 1.3, 1.1, 0.9, 12);
        tube(paint, x, 0.5, z, 0.98, 0.84, 0.21, 12);
        tube(lead, x, 0.71, z, 0.8, 0.44, 1.7, 12);
        for (let k = 0; k < 4; k++) {
          tube(k % 2 ? glass : paint, x, 2.41 + k * 0.19, z, 0.9 - 0.04 * k, 0.88 - 0.04 * k, 0.165, 12);
          tube(beam, x, 2.575 + k * 0.19, z, 0.88 - 0.04 * k, 0.88 - 0.04 * k, 0.025, 12, 1);
        }
        if ((q === 1 && sign === -1) || (q === 3 && sign === 1)) {
          tube(glass, x, 3.1, z, 0.61, 0.41, 3.6, 12);
          for (let k = 0; k < 3; k++) tube(paint, x, 4.6 + k * 0.68, z, 0.75, 0.73, 0.165, 10);
          tube(paint, x, 6.6, z, 0.58, 0.19, 1.4);
          tube(lead, x, 8, z, 0.1, 0.039, 1.8);
          tube(warn, x, 9.8, z, 0.086, 0.06, 0.139, 8, 1);
          for (let k = 0; k < 4; k++) {
            let xx = x + (k % 2 ? -0.51 : 0.51),
              zz = z + (k < 2 ? -0.53 : 0.53);
            box(paint, xx, 4.85, zz, 0.16, 3.61, 0.16);
            box(beam, xx, 5.27, zz + 0.09, 0.04, 2.1, 0.04, 1);
          }
        } else {
          tube(lead, x, 3.1, z, 0.48, 0.21, 0.52, 10);
          tube(beam, x, 3.62, z, 0.138, 0.088, 0.266, 12, 1);
        }
        for (let i = 0; i < 2; i++) {
          let u = x + sign * (0.83 + i * 0.107);
          box(glass, u, 1.15, z, 0.16, 2.4, 0.35);
          box(warn, u, 1.25, z + 0.193, 0.074, 1.5, 0.034, 1);
        }
        for (let i = 0; i < 7; i++) {
          const u = sign * 5.41,
            v = z + 3.7 * i;
          tube(lead, u, -0.08, v, 0.108, 0.064, 0.27, 8);
          tube(beam, u, 0.19, v, 0.078, 0.047, 0.11, 8, 1);
          box(beam, u, 0.1, v, 0.02, 0.02, 1.05, 1);
        }
      }
  });
}

// Ocean observatories are built in a single static batch. Their lights come on at sunset.
function observatories(object) {
  return object(({ box, tube }) => {
    let seed = 96942;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 7; i++) {
      const side = i % 2 === 0 ? 1 : -1,
        z = -i * 15.14 - 2;
      const base = side * (8.4 + random() * 1.9);
      for (let j = 0; j < 8; j++) {
        const x = base + side * (random() - 0.37) * 3.6,
          t = z + random() * 5.83;
        const high = j === 1 ? 7.12 : 1.65 + random() * 3.1,
          r = 0.21 + random() * 0.39;
        box('#253046', x, high / 2, t, r * 1.72, high, r * 1.58);
        box('#846776', x, high - 0.04, t, r * 1.83, 0.12, r * 1.71);
        for (let y = 0.93; y < high - 0.06; y += 0.26 + random() * 0.28) {
          box(
            random() > 0.52 ? '#ffca7b' : '#ff825e',
            x,
            y,
            t + r * 0.814,
            r * (random() + 0.57),
            0.057,
            0.026,
            1,
          );
          if (random() > 0.44) box('#ff9565', x - side * r * 0.873, y, t, 0.028, 0.045, r * 1.53, 1);
        }
        if (j === 1) {
          tube('#434660', x, high, t, 0.11, 0.027, 0.83, 7);
          tube('#ffc589', x, high + 0.84, t, 0.051, 0.051, 0.089, 6, 1);
          for (const u of [-1, 1])
            box('#b56a57', x + u * r * 0.68, high * 0.5, t + r * 0.83, 0.057, high * 0.93, 0.043);
        }
      }
    }
  });
}
function arcway(object) {
  return object(({ face, box }) => {
    const pt = (theta, r, d) => [r * Math.cos(theta), r * Math.sin(theta) - 0.11, d];
    function strip(a, b, r, R, z1, z2, col, emit = 0) {
      face(col, [pt(a, r, z1), pt(b, r, z1), pt(b, R, z2), pt(a, R, z2)], emit);
    }
    for (let i = 0; i < 54; i++) {
      if (i > 18 && i < 35) continue;
      let a = (PI * i) / 54,
        b = (PI * (i + 0.97)) / 54;
      strip(a, b, 6.97, 7.61, 0, 0, '#b4c6cf');
      strip(a, b, 6.97, 6.97, 0, -1.5, '#132944');
      strip(a, b, 7.61, 7.61, 0, -1.5, '#52667c');
      strip(a, b, 7.07, 7.46, 0.02, 0.02, '#1c2b40');
      strip(a, b, 7.09, 7.14, 0.04, 0.04, '#42f9ff', 1);
      strip(a, b, 6.93, 6.93, -1.13, -1.02, '#96ffff', 1);
      if (i % 3 === 0) {
        strip(a, b, 7.21, 7.35, 0.06, 0.06, '#ffad52', 1);
        strip(a, b, 6.91, 6.91, -0.19, -0.11, '#ffbf4a', 1);
      }
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        let x = s * (3.73 + j * 0.26),
          y = 5.99 - j * 0.19;
        box('#2e445b', x, y, 0, 0.16, 0.33, 1.85);
        box('#8bfeff', x, y, 0.94, 0.095, 0.24, 0.03, 1);
      }
  });
}
// Build ordered front/back index ranges once. Keep the original triangles, vertex
// normals, MSAA and transparent back-then-front order. The second copy uses the
// same buffers, selecting its own range just before each draw.
function depthWindows(geo) {
  const pos = geo.attributes.position, p = pos.array, src = geo.index?.array;
  const size = src ? src.length : pos.count;
  const step = 6, origin = -144, windows = 44;
  const start = new Uint8Array(size / 3 * 2).fill(windows), stop = new Uint8Array(start.length);
  const counts = new Uint32Array(windows * 2), offsets = new Uint32Array(windows * 2);
  for (let i = 0, j = 0; i < size; i += 3, j += 2) {
    const a = (src ? src[i] : i) * 3, b = (src ? src[i+1] : i+1) * 3, c = (src ? src[i+2] : i+2) * 3;
    const x = p[a], y = p[a+1], z = p[a+2];
    const lo = Math.min(z, p[b+2], p[c+2]), hi = Math.max(z, p[b+2], p[c+2]);
    // x is in the valley's unscaled coordinates. Even at 2.5:1 with bank, the
    // horizontal half-frustum spans < 1.21 times the projected depth here.
    const minX = Math.max(0, Math.min(x, p[b], p[c]), -Math.max(x, p[b], p[c]));
    const lowY = Math.min(y, p[b+1], p[c+1]);
    const edge = Math.min(14.1, 11.65 + Math.max(0, 7 - lowY) * .34 - minX * .81);
    const end = Math.min(windows, 1 + Math.floor((edge - lo - origin) / step));
    const u = p[b]-x, v = p[b+1]-y, w = p[b+2]-z;
    const r = p[c]-x, s = p[c+1]-y, t = p[c+2]-z;
    const nx = v*t-w*s, ny = w*r-u*t, nz = u*s-v*r;
    const n = Math.sqrt(16*nx*nx + ny*ny + nz*nz);
    const span = .45*Math.abs(nx) + .56*Math.abs(ny) + .5*step*Math.abs(nz);
    const d = nx*x + ny*(y-6.4) + nz*(z-10.5 + origin + step/2);
    // Pixel centre and covered sample may lie on different rays at a grazing
    // angle. Keep those faces at the z cutoff, and never trim the waterline.
    let k = 0;
    for (; k < end; k++) {
      const back = origin + k*step;
      const gap = -44.5 - (hi + back + step);
      if (gap < 0) break;
      const dist = Math.abs(d + nz*k*step) - span;
      const margin = (15.5 - lo - back) * (1.3 / 320);
      if (dist <= n*margin || (gap - margin) * dist <= 55 * margin * n) break;
    }
    // Distance to the plane is linear in scroll. Each side can therefore be
    // visible in one continuous range. Keep BOTH if the camera can cross it.
    const slop = span + n*.1;
    for (; k < end; k++) {
      const dot = d + nz*k*step;
      if (dot >= -slop) {
        if (k < start[j]) start[j] = k;
        stop[j] = k + 1;
        counts[2*k] += 3;
      }
      if (dot <= slop) {
        if (k < start[j+1]) start[j+1] = k;
        stop[j+1] = k + 1;
        counts[2*k+1] += 3;
      }
    }
  }
  let total = size;
  for (let k = 0; k < counts.length; k++) { offsets[k] = total; total += counts[k]; }
  const indices = pos.count < 65535 ? new Uint16Array(total) : new Uint32Array(total);
  const at = offsets.slice();
  for (let i = 0, j = 0; i < size; i += 3, j += 2) {
    const a = indices[i] = src ? src[i] : i;
    const b = indices[i+1] = src ? src[i+1] : i+1;
    const c = indices[i+2] = src ? src[i+2] : i+2;
    for (let side = 0; side < 2; side++) for (let k = start[j+side]; k < stop[j+side]; k++) {
      const range = 2*k + side, offset = at[range];
      indices[offset] = a;
      indices[offset+1] = b;
      indices[offset+2] = c;
      at[range] += 3;
    }
  }
  geo.setIndex(new T.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  geo.addGroup(0, size, 0);
  geo.addGroup(0, size, 1);
  return function selectWindow(renderer, scene, camera, geometry, material, group) {
    const matrix = this.matrixWorld.elements;
    const k = Math.floor((matrix[14] - origin) / step);
    // The full stream remains available for tiny viewports or camera changes.
    if (renderer.domElement.height < 320 || camera.aspect > 2.5 || Math.abs(camera.rotation.z) > .08 ||
        camera.fov > (camera.aspect <= 1 ? 59 : 49) || Math.abs(camera.rotation.y) > .0001 ||
        camera.rotation.x < -.34 || camera.rotation.x > -.31 || matrix[0] < .25 ||
        Math.abs(camera.position.x) > .1 || Math.abs(camera.position.y - 6.4) > .55 ||
        Math.abs(camera.position.z - 10.5) > .01 || k < 0 || k >= windows) {
      group.start = 0;
      group.count = size;
    } else {
      const i = 2*k + group.materialIndex;
      group.start = offsets[i];
      group.count = counts[i];
    }
  };
}
// Three's automatic two-pass material mutates side and invalidates shader state
// twice per mesh, per frame. Two stable materials can reuse both linked programs.
function prepareRanges(chunks) {
  const ranges = new Map(), pairs = new Map();
  for (const chunk of chunks) chunk.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry, back = mesh.material;
    // At grazing angles MSAA can still sample a subpixel lamp far down the
    // runway. Keep those thin illuminated strips in their original draw order.
    if (back.isMeshBasicMaterial) return;
    if (!ranges.has(geometry)) ranges.set(geometry,depthWindows(geometry));
    mesh.onBeforeRender = ranges.get(geometry);
    if (!pairs.has(back)) {
      const front = back.clone();
      front.onBeforeCompile = back.onBeforeCompile;
      front.customProgramCacheKey = back.customProgramCacheKey;
      front.color = back.color;
      back.side = T.BackSide;
      front.side = T.FrontSide;
      pairs.set(back,[back,front]);
    }
    mesh.material = pairs.get(back);
  });
}
export function createValley(scene, object, glow) {
  const surface = ocean();
  scene.add(surface);
  const proto = new T.Group(),
    rock = geography(915),
    deck = stations(object),
    portal = arcway(object),
    city = observatories(object);
  proto.add(rock, deck, portal, city);
  portal.position.z = -42;
  for (const s of [-1, 1]) for (const z of [-6, -59]) glow(proto, s * 6.86, 3.8, z, '#70faff', 1.94, 1.94, 0.84);
  // Horizon fading is local to scenery. Foreground enemies and warnings stay readable.
  const fade = (o, isRock) => {
    o.material = o.material.clone();
    o.material.transparent = true;
    o.renderOrder = -5;
    o.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 positionAlong,terrainUV;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n terrainUV=position;positionAlong=(modelMatrix*vec4(position,1.)).xyz;',
        );
      shader.fragmentShader =
        'varying vec3 positionAlong,terrainUV;uniform sampler2D strata;\n' +
        shader.fragmentShader.replace(
          'void main() {',
          'void main() {\n if(positionAlong.y<-.045||positionAlong.z< -44.)discard;',
        ).replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
     gl_FragColor.a*=1.-smoothstep(11.,39.,-positionAlong.z);
     ${
       isRock
         ? `vec2 coord=vec2(terrainUV.x*.67+terrainUV.z,terrainUV.y*.93+terrainUV.x*.11)*.009;
     float a=texture2D(strata,coord).r+.51*texture2D(strata,coord*4.16).r+.22*texture2D(strata,coord*13.3).r;
     float ridge=texture2D(strata,vec2(coord.x*3.7,coord.y*14.+a*.003)).r;
     float wet=smoothstep(-.05,.34+.1*a,positionAlong.y);
     gl_FragColor.rgb*=mix(.51,.78+.48*(a-.7)+.29*(ridge-.5),wet);
     float spray=1.-smoothstep(.0,.052+.051*ridge,abs(positionAlong.y+.029));
     gl_FragColor.rgb+=vec3(.37,.56,.6)*spray*smoothstep(.41,1.18,a);
     gl_FragColor.rgb+=smoothstep(.82,1.22,a+.12*ridge)*vec3(.013,.074,.022)*wet;`
         : ''
     }
   `,
        );
      shader.uniforms.strata = surface.material.uniforms.noiseMap;
    };
    o.material.customProgramCacheKey = () => (isRock ? 'mountain' : 'steel');
  };
  fade(rock, true);
  for (const structure of [deck, portal, city])
    structure.traverse((o) => {
      if (o.isMesh) fade(o, false);
    });
  const chunks = [proto, proto.clone()];
  let ready = false;
  scene.add(...chunks);
  let t = 0,
    last = -1;
  return (dt, home, area, scroll, unit, low) => {
    if (!ready) { prepareRanges(chunks); ready = true; }
    const sea = area !== 2;
    surface.visible = !home && sea;
    for (let i = 0; i < chunks.length; i++) {
      const section = chunks[i];
      section.visible = !home;
      section.position.z = (scroll % 106) - 106 * i + 12;
      section.scale.x = unit;
      section.children[3].visible = area === 1;
      section.children[2].visible = sea;
      for (let j = 4; j < section.children.length; j++)
        section.children[j].visible = sea && section.position.z + section.children[j].position.z > -26;
      section.children[0].visible = sea;
      section.children[1].visible = sea;
    }
    if (home) return;
    t += dt * 0.57;
    const us = surface.material.uniforms;
    us.time.value = scroll + t;
    if (last !== area) {
      last = area;
      const day = area === 0;
      us.nearColor.value.set(day ? '#063e53' : '#281c41').convertLinearToSRGB();
      us.farColor.value.set(day ? '#87c7d4' : '#c98383').convertLinearToSRGB();
      us.shine.value.set(day ? '#ffedc2' : '#ff8840').convertLinearToSRGB();
      us.sx.value = day ? 0.09 : 0.29;
      rock.material[0].color.set(day ? '#a5c9bd' : '#cd99ac');
    }
  };
}
