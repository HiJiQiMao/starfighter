import * as T from 'three';

// The outer service lanes use a slower parallax speed than the magnetic launch track.
export function orbitalTraffic(parent, object, glow) {
  const sat = object(({ box, tube, face }) => {
    const graphite = '#222e49',
      ceramic = '#dfedf4',
      copper = '#c58544',
      light = '#93fbff';
    tube(graphite, 0, -0.88, 0, 0.4, 0.4, 1.75, 10);
    for (const y of [-0.69, -0.12, 0.12, 0.68]) tube(y < 0 ? copper : ceramic, 0, y, 0, 0.475, 0.475, 0.13, 10);
    tube(ceramic, 0, 0.85, 0, 0.4, 0.19, 0.27, 9);
    tube(copper, 0, 1.12, 0, 0.089, 0.064, 0.46, 8);
    tube(graphite, 0, -1.01, 0, 0.3, 0.23, 0.23, 8);
    box(ceramic, 0, 0, 0, 2.82, 0.141, 0.155);
    box(copper, 0, 0, 0.405, 0.64, 0.54, 0.08);
    box(graphite, 0, 0, 0.453, 0.51, 0.4, 0.035);
    box(light, 0, 0, 0.48, 0.16, 0.09, 0.024, 1);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const cx = s * (1.48 + j * 1.01);
        box(copper, cx, 0, 0, 0.977, 1.66, 0.062);
        box('#2b3862', cx, 0, 0.049, 0.923, 1.612, 0.04);
        for (let k = 0; k < 6; k++)
          for (let q = 0; q < 3; q++) {
            const x = cx + (q - 1) * 0.3,
              y = k * 0.26 - 0.66;
            face(
              (k + q) % 4 === 0 ? '#486e9a' : '#314f86',
              [
                [x - 0.138, y - 0.119, 0.079],
                [x + 0.138, y - 0.119, 0.079],
                [x + 0.138, y + 0.119, 0.079],
                [x - 0.138, y + 0.119, 0.079],
              ],
              1,
            );
          }
        box('#bcbfb7', cx, 0.8, 0.074, 0.955, 0.016, 0.013, 1);
      }
      box(graphite, s * 0.436, 0.232, 0, 0.219, 0.4, 0.41);
      box(ceramic, s * 0.532, 0.33, 0, 0.123, 0.14, 0.42);
    }
    // A segmented parabolic receive dish and its small feed horn.
    for (let j = 0; j < 20; j++) {
      const q = (i, r, y) => [Math.cos((i * Math.PI) / 10) * r, y, Math.sin((i * Math.PI) / 10) * r];
      face('#a7c0d0', [q(j, 0.12, 1.22), q(j + 1, 0.12, 1.22), q(j + 1, 0.58, 1.49), q(j, 0.58, 1.49)]);
      face('#f6e5bf', [q(j, 0.58, 1.49), q(j + 1, 0.58, 1.49), q(j + 1, 0.617, 1.53), q(j, 0.617, 1.53)]);
    }
  });
  glow(sat, 0, 0, 0.56, '#83f7ff', 1.47, 0.79, 0.79);
  glow(sat, 0, 1.58, 0, '#ffb569', 0.62, 0.62, 0.8);
  const fleet = Array.from({ length: 5 }, (_, i) => {
    const item = sat.clone();
    item.scale.setScalar([0.63, 0.85, 0.72, 1, 0.59][i]);
    parent.add(item);
    return item;
  });
  const veil = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: `varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st; uniform float clock;void main(){float a=st.x*34.+clock; float ribbon=sin(a*1.95+sin(a*.46)*.8)*.106;float band=st.y-.41+ribbon;float y=exp(-band*band*10.);float r=.5+.5*sin(a*.62);float folds=.76+.19*sin(49.*st.x+clock)+.13*sin(328.*st.x+2.*sin(a));vec3 c=mix(vec3(.31,.34,1.),vec3(.13,1.,.83),r);gl_FragColor=vec4(c, .28*y*folds*smoothstep(0.,.34,st.y)*(1.-smoothstep(.64,1.,st.y)));}`,
  });
  const aurora = new T.Mesh(new T.PlaneGeometry(148, 36), veil);
  aurora.position.set(0, 1.7, -48);
  parent.add(aurora);
  const sparks = object(({ box }) => {
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) box('#8bfffc', s * 5.69, 0.433, j * 0.67, 0.038, 0.008, 0.43, 1);
  });
  parent.add(sparks);
  return (t, road, unit) => {
    if (!parent.visible) return;
    veil.uniforms.clock.value = t * 0.24;
    for (let i = 0; i < fleet.length; i++) {
      const o = fleet[i],
        side = i % 2 === 0 ? -1 : 1;
      const z = ((road * 0.38 + i * 15.6) % 78) - 71;
      o.position.set(
        (11.7 + 2.3 * Math.cos(i * 19 + t * 0.17)) * side * Math.max(0.55, unit),
        1.27 + Math.sin(1.13 * i + 0.41 * t) * 3,
        z,
      );
      o.rotation.set(
        0.26 + 0.2 * Math.sin(t * 0.43),
        side * 0.34 + 0.31 * Math.cos(t * 0.39 + i * 2),
        -side * (0.61 + Math.sin(0.32 * t + i) * 0.44),
      );
    }
    sparks.scale.x = unit;
    sparks.position.z = 8 - ((road * 2.1) % 62);
  };
}
