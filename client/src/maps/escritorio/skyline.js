/**
 * What never gets any closer: the sky, the river, the red bridge on the right and the far bank. The sky is one
 * gradient and a small cloud picture read twice (a couple of texture reads per pixel, against some dozens of noise
 * calls for the war's sky), drawn after everything else so only the pixels that show it are worked out.
 *
 * API: skyline(B) -> update(dt)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { QUAY } from './city.js';
import { cityPaint, PLAIN } from './facades.js';
import { STREET } from './layout.js';
import { soup, still } from './soup.js';

export const WATER = STREET - 20;
const BAND = { r: 1250, y0: WATER - 14, y1: 122 };

export function skyline(B) {
  const sky = dome(); B.mesh(sky);
  const river = water(); B.mesh(river);
  B.mesh(farBank());
  const S = soup(); bridge(S); quay(S);
  S.meshes(cityPaint().atlas, 4).forEach(B.mesh);
  return (dt) => {
    sky.material.uniforms.time.value += dt;
    const m = river.material.map.offset; m.x = (m.x + dt * 0.004) % 1; m.y = (m.y + dt * 0.006) % 1;
  };
}

function dome() {
  const clouds = Assets.pixelTex(256, (u, v) => {
    const n = Assets.fbm(u * 4, v * 4, 4, 401, 6), m = Assets.fbm(u * 4 + 0.12, v * 4 + 0.16, 4, 401, 5);   // (the second, a step toward the sun: its shade)
    return [n * 255, m * 255, 0];
  }, { srgb: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { clouds: { value: clouds }, time: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform sampler2D clouds; uniform float time; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 col = mix(vec3(0.44, 0.72, 1.0), vec3(0.03, 0.20, 0.78), pow(h, 0.5));
        col = mix(col, vec3(0.98, 0.95, 0.88), 0.42 * exp(-h * 20.0));
        vec2 uv = d.xz / (h + 0.16) * 0.16 + vec2(time * 0.0007, time * 0.0003);
        vec4 a = texture2D(clouds, uv), b = texture2D(clouds, uv * 3.1 + 0.37);
        float n = a.r * 0.78 + b.r * 0.22, c = smoothstep(0.535, 0.67, n) * smoothstep(0.015, 0.14, h);
        float shade = clamp(0.5 + (n - (a.g * 0.78 + b.g * 0.22)) * 9.0, 0.0, 1.0);
        col = mix(col, mix(vec3(0.70, 0.77, 0.87), vec3(1.16, 1.13, 1.08), shade), c * 0.94);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false
  });
  const mesh = still(new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat));
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}

/** The river: blue-green near the quay, silver toward the far bank, with a glitter that drifts. */
function water() {
  const map = Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = '#d4d4d4'; ctx.fillRect(0, 0, w, w);
    for (let k = 0; k < 2600; k++) {
      const x = Assets.hash(k, 1, 402) * w, y = Assets.hash(k, 2, 402) * w, l = 8 + Assets.hash(k, 3, 402) * 34, v = Assets.hash(k, 4, 402);
      ctx.fillStyle = v > 0.9 ? 'rgba(255,255,255,0.95)' : v > 0.45 ? 'rgba(255,255,255,0.22)' : 'rgba(60,80,95,0.2)';
      for (const dx of [0, -w]) { ctx.beginPath(); ctx.ellipse(x + dx, y, l, 1.2 + v * 1.4, 0, 0, 7); ctx.fill(); }
    }
  });
  const xs = [-1400, -700, -350, 0, 350, 700, 1400], zs = [QUAY, 330, 460, 700, 1300], pos = [], uv = [], col = [], idx = [];
  const near = [0.10, 0.36, 0.44], far = [0.42, 0.66, 0.80];
  zs.forEach((z, j) => xs.forEach((x) => { const t = Math.sqrt(j / (zs.length - 1)); pos.push(x, WATER, z); uv.push(x / 90, z / 55); col.push(...near.map((n, i) => n + (far[i] - n) * t)); }));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i; idx.push(a, a + xs.length, a + 1, a + 1, a + xs.length, a + xs.length + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return still(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true })));
}

/**
 * The horizon all round, one picture on a cylinder: across the river the south bank's cliffs, white houses, the
 * shipyard's gantry and the statue on its tall plinth; to the sides the rest of the town going off into the haze.
 */
function farBank() {
  const W = 4096, H = 256, per = W / (Math.PI * 2), m = H / (BAND.y1 - BAND.y0), Y = (y) => H - (y - BAND.y0) * m;
  const X = (deg) => (((deg * Math.PI) / 180 + Math.PI * 2) % (Math.PI * 2)) * per;       // 0: straight out of the windows; east is +
  const h = (i, k) => Assets.hash(i, k, 403);
  const map = Assets.canvasTex(W, (ctx) => {
    const ridge = (f, top, bottom, x0 = 0, x1 = W) => { const g = ctx.createLinearGradient(0, Y(90), 0, Y(WATER)); g.addColorStop(0, top); g.addColorStop(1, bottom); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, H); for (let x = x0; x <= x1; x += 4) ctx.lineTo(x, Y(f(x))); ctx.lineTo(x1, H); ctx.fill(); };
    const wave = (x, p, s) => Assets.fbm((x / W) * p, 0.5, p, s, 4);                      // (repeats after a turn, so there is no seam)
    ridge((x) => 2 + wave(x, 14, 404) * 74, '#a9c3da', '#bfd3e0');
    ridge((x) => -14 + wave(x, 22, 405) * 66, '#86a9b4', '#a9c2c2');
    const bank = (x) => -26 + wave(x, 34, 406) * 46; ridge(bank, '#5f8a5c', '#8ba37c');
    for (let k = 0; k < 1500; k++) { const x = h(k, 1) * W, y = WATER + 2 + h(k, 2) * Math.max(4, bank(x) - WATER - 4), s = 1.6 + h(k, 3) * 4; ctx.fillStyle = ['rgba(40,80,44,0.5)', 'rgba(120,150,90,0.4)', 'rgba(205,190,150,0.35)'][k % 3]; ctx.beginPath(); ctx.ellipse(x, Y(y), s * 1.8, s, 0, 0, 7); ctx.fill(); }
    // houses: along the water across the river, all over the hills at the sides
    for (let k = 0; k < 5200; k++) {
      const x = h(k, 4) * W, deg = ((x / per) * 180) / Math.PI, south = deg < 74 || deg > 286, t = south ? h(k, 5) ** 2.2 : h(k, 5);
      if (south && k % 3) continue;
      const y = WATER + 5 + t * (bank(x) - WATER + (south ? -4 : 12)), w = 3 + h(k, 6) * 6, e = 3 + h(k, 7) * (south ? 5 : 7);
      ctx.fillStyle = ['#f6f1e6', '#f2e2c0', '#e9c7b4', '#dfe6ea', '#f7f4ec', '#f0d48a'][k % 6]; ctx.fillRect(x, Y(y + e), w, e * m);
      ctx.fillStyle = '#c97a56'; ctx.fillRect(x - 0.5, Y(y + e) - 2, w + 1, 2.4); ctx.fillStyle = 'rgba(60,80,100,0.5)'; ctx.fillRect(x + 1, Y(y + e * 0.6), w - 2, 1.3);
    }
    // a low quay
    ctx.fillStyle = '#d8cfbd'; ctx.fillRect(0, Y(WATER + 3), W, 4);
    // the shipyard's gantry
    const gx = X(17); ctx.fillStyle = '#c8453a'; ctx.fillRect(gx - 34, Y(34), 68, 6); [-30, -24, 24, 30].forEach((d) => ctx.fillRect(gx + d - 1.5, Y(34), 3, (34 - WATER) * m)); ctx.fillStyle = '#f3efe6'; ctx.fillRect(gx - 20, Y(31), 40, 3);
    // the statue, arms open, on four tall legs joined at the top
    const sx = X(-33), base = 16, s = 1.5; ctx.fillStyle = '#e9e4d8';
    [-7.5, 4.5].forEach((d) => ctx.fillRect(sx + d, Y(base + 46), 3, 46 * m)); ctx.fillRect(sx - 9, Y(base + 52), 18, 7 * m);
    ctx.fillStyle = '#f6f2e8'; ctx.beginPath(); ctx.moveTo(sx - 2.6 * s, Y(base + 52)); ctx.lineTo(sx - 1.6 * s, Y(base + 74)); ctx.lineTo(sx + 1.6 * s, Y(base + 74)); ctx.lineTo(sx + 2.6 * s, Y(base + 52)); ctx.fill();
    ctx.fillRect(sx - 9 * s, Y(base + 72.5), 18 * s, 3.6); ctx.beginPath(); ctx.arc(sx, Y(base + 77), 2.5, 0, 7); ctx.fill();
    // haze, thicker low down
    ctx.globalCompositeOperation = 'source-atop'; const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(180,210,236,0.16)'); g.addColorStop(1, 'rgba(200,224,240,0.30)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }, { height: H });
  map.wrapT = THREE.ClampToEdgeWrapping;
  const geo = new THREE.CylinderGeometry(BAND.r, BAND.r, BAND.y1 - BAND.y0, 64, 1, true);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false }));
  mesh.position.y = (BAND.y0 + BAND.y1) / 2; mesh.renderOrder = -9;
  return still(mesh);
}

/** The long red bridge to the right, as the town sees it: two towers, the deck, cables and hangers. */
function bridge(S) {
  const x = -660, red = [0.82, 0.2, 0.13], deck = 26, top = 104, T = [430, 800], box = (a, b, c, d, e, f, k = 1) => S.box(x + a, b, c, x + d, e, f, PLAIN, red.map((v) => v * k));
  for (let z = 180; z < 1160; z += 70) box(-7, deck - 7, z, 7, deck, z + 70);
  T.forEach((z) => { [-7, 7].forEach((d) => box(d - 2.2, WATER, z - 3, d + 2.2, top, z + 3)); [deck + 22, deck + 48, top - 4].forEach((y) => box(-7, y, z - 2, 7, y + 4, z + 2)); S.box(x - 14, WATER, z - 9, x + 14, WATER + 7, z + 9, PLAIN, [0.9, 0.88, 0.82]); });
  const cable = (a, b, ya, yb, low) => {
    const n = 18, y = (t) => ya + (yb - ya) * t - (low === null ? 0 : 4 * t * (1 - t) * ((ya + yb) / 2 - low));
    for (let k = 0; k < n; k++) {
      const z0 = a + ((b - a) * k) / n, z1 = a + ((b - a) * (k + 1)) / n, y0 = y(k / n), y1 = y((k + 1) / n), X = x + 7.5;
      S.quad([X, y1 - 1, z1], [X, y0 - 1, z0], [X, y0 + 1, z0], [X, y1 + 1, z1], PLAIN, red);
      if (y0 > deck + 3) S.quad([X, deck, z0 + 0.5], [X, deck, z0 - 0.5], [X, y0, z0 - 0.5], [X, y0, z0 + 0.5], PLAIN, red.map((v) => v * 0.8 + 0.15));
    }
  };
  cable(T[0], T[1], top, top, deck + 5); cable(200, T[0], deck + 1, top, deck + 34); cable(T[1], 1130, top, deck + 1, deck + 34);
  [230, 290, 350].forEach((z) => box(-5, WATER - 10, z - 3, 5, deck - 7, z + 3, 0.9)); [930, 1010, 1090].forEach((z) => box(-5, WATER, z - 3, 5, deck - 7, z + 3, 0.9));
}

/** The river wall, a landing stage with its shed. */
function quay(S) {
  S.box(-1300, WATER - 4, QUAY - 1, 1300, STREET - 17.6, QUAY + 2, PLAIN, [0.86, 0.82, 0.74]);
  S.box(84, WATER, QUAY + 2, 132, WATER + 2, QUAY + 12, PLAIN, [0.7, 0.68, 0.64]); S.box(90, WATER + 2, QUAY - 8, 126, WATER + 8, QUAY + 2, PLAIN, [1, 0.98, 0.92], { top: [0.5, 0.62, 0.66] });
}
