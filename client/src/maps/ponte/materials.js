/**
 * The bridge's own textures and materials (the shared ones are in world/materials.js): the road, the open
 * steel grating, the show houses' painted boards, roof tiles, azulejos, wallpaper and floor tiles, and the
 * stencilled army crates and cartons. World-space UVs (metres per repeat in userData.uv) unless the face
 * carries the whole picture (supply, ammo, cartons: queue those with keepUV).
 *
 * API: ponteMats() -> { road (with the wear map over it), line (worn road paint), steel (the bridge's riveted
 *                       plates), rope (its cables), burnt, conc, broken (concrete's inside), crack, grate,
 *                       boards, tiles, azulejo, paper, checker, plaster, trim, supply, ammo, cartons, cloth,
 *                       thin (cloth and paper the sun shines through) }
 *                       (made once, on the first call)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { thin } from '../../world/light-shaders.js';

let shared = null;

/** A picture and its relief. */
const raised = (map, deep, o) => ({ map, ...Assets.relief(map, deep, o) });

export function ponteMats() {
  if (shared) return shared;
  const mk = (o, uv = 0, env = 0.5) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.userData.uv = uv; m.envMapIntensity = env; return m; };
  shared = {
    road: Object.assign(roadMat(), { userData: { uv: 6 }, envMapIntensity: 0.5 }),
    line: mk({ map: paintTex(), transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 2.2),
    steel: mk({ ...raised(steelTex(), 1.4, { rough: 1 }), roughness: 0.6, metalness: 0.15 }, 5),
    rope: mk({ ...raised(ropeTex(), 3), roughness: 0.5, metalness: 0.1 }),
    burnt: mk({ ...raised(burntTex(), 1.6, { rough: 0.2 }), roughness: 0.85, metalness: 0.2 }, 2.6, 0.35),
    conc: mk({ ...raised(concTex(), 2.4), roughness: 0.93 }, 3),
    broken: mk({ ...raised(brokenTex(), 3.5), roughness: 0.97 }, 1.1),
    crack: new THREE.MeshStandardMaterial({ map: crackTex(), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    grate: mk({ ...raised(grateTex(), 3), roughness: 0.6, metalness: 0.35 }, 1.2),
    boards: mk({ ...raised(boardsTex(), 1.2), roughness: 0.75 }, 1.6),
    tiles: mk({ ...raised(tilesTex(), 2.2, { soft: true }), roughness: 0.85 }, 0, 0.4),   // (the roof brings its own UVs)
    azulejo: mk({ map: azulejoTex(), roughness: 0.28 }, 0.6, 0.8),
    paper: mk({ map: paperTex(), roughness: 0.95 }, 0.8),
    checker: mk({ map: checkerTex(), roughness: 0.45 }, 1.6, 0.7),
    plaster: mk({ color: 0xf4f0e6, roughness: 0.95 }),
    trim: mk({ roughness: 0.6 }),
    supply: mk({ ...raised(crateTex(256, 192, 'MUNIÇÕES', 'LOTE 25-04'), 1.6), roughness: 0.85 }),
    ammo: mk({ ...raised(crateTex(256, 64, '7,62 mm · 400', ''), 1.6), roughness: 0.85 }),
    cartons: mk({ map: cartonsTex(), roughness: 0.7 }),
    cloth: mk({ roughness: 0.95, side: THREE.DoubleSide }, 0, 0.4),
    thin: thin(mk({ roughness: 0.95, side: THREE.DoubleSide }, 0, 0.4), 0.35)
  };
  return shared;
}

/** Asphalt up close: fine stones in dark binder, even enough that its repeat never shows (the wear map does the rest). */
function roadTex() {
  const { hash, vnoise } = Assets;
  return Assets.pixelTex(1024, (u, v, x, y) => {
    const stone = vnoise(u * 400, v * 400, 400, 8), grit = hash(x, y, 2), soft = vnoise(u * 40, v * 40, 40, 5);
    let g = 79 + (soft - 0.5) * 13 + (grit - 0.5) * 23 + (stone > 0.74 ? (stone - 0.74) * 95 : 0);
    if (stone < 0.21) g -= (0.21 - stone) * 125;
    return [g * 1.015, g, g * 0.97];
  });
}

/** What the wear map covers: 75 m along the road (it repeats), the whole width across. */
const WEAR = [75, 60];
/**
 * The road's use, drawn once over its whole width and multiplied into the asphalt by its world position
 * (mid grey changes nothing): two darker wheel tracks and an oil stripe in every lane, paving joints, repaired
 * trenches, tyre marks, dust along the kerbs. Grey values, not colours: kept linear.
 */
function wearTex() {
  const { hash, fbm } = Assets, W = 1024, H = 1024, X = W / WEAR[0], Z = H / WEAR[1];
  return Assets.canvasTex(W, function* (ctx) {
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++, yield) for (let x = 0; x < W; x++) {
      const n = fbm((x / W) * 6, (y / H) * 22, 1e6, 61, 3), m = fbm((x / W) * 18, (y / H) * 14, 18, 62, 3), i = (y * W + x) * 4;
      // (the streaky layer isn't periodic: fade it out at the ends, where the map repeats)
      const g = 128 + (n - 0.5) * 62 * Math.min(1, Math.min(x, W - x) / 90) + (m - 0.5) * 45;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    yield;
    const z = (m) => (m + WEAR[1] / 2) * Z;
    const band = (at, wide, a, light) => {
      const g = ctx.createLinearGradient(0, z(at - wide / 2), 0, z(at + wide / 2)), c = light ? '235,230,220' : '20,19,18';
      g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(0.5, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, z(at - wide / 2), W, wide * Z);
    };
    const lanes = [5.65, 9.55, 13.45, 17.35, 21.2];
    [-1, 1].forEach((s) => lanes.forEach((c) => {
      [-0.85, 0.85].forEach((d) => band(s * c + d, 1.05, 0.32));
      band(s * c, 0.8, 0.18);
    }));
    [-1, 1].forEach((s) => { band(s * 23.9, 1.8, 0.2, true); [7.7, 15.5, 23.0].forEach((j) => { ctx.fillStyle = 'rgba(15,15,15,0.4)'; ctx.fillRect(0, z(s * j) - 1, W, 1.6); }); });
    // Oil drips down the middle of the lanes
    for (let i = 0; i < 170; i++) {
      const c = lanes[i % 5] * (hash(i, 1, 63) > 0.5 ? 1 : -1) + (hash(i, 2, 63) - 0.5) * 0.7, r = 1 + hash(i, 3, 63) * 4;
      ctx.fillStyle = `rgba(16,15,15,${0.1 + hash(i, 4, 63) * 0.25})`; ctx.beginPath(); ctx.ellipse(hash(i, 5, 63) * W, z(c), r * 1.3, r, 0, 0, 7); ctx.fill();
    }
    // Repaired trenches and squares, each sealed with tar
    [[6, 10, 9, 2.6], [22, -17, 5, 3.4], [45, 6.2, 12, 1.5], [60, -12.5, 4, 3], [17, 20, 7, 2.2], [52, 13, 3, 12], [14, -21, 11, 1.8], [40, -9, 2.2, 7]].forEach(([x, c, w, h], i) => {
      ctx.fillStyle = i % 3 ? 'rgba(30,30,31,0.42)' : 'rgba(205,202,196,0.2)'; ctx.fillRect(x * X, z(c - h / 2), w * X, h * Z);
      ctx.strokeStyle = 'rgba(8,8,8,0.6)'; ctx.lineWidth = 1.8; ctx.strokeRect(x * X, z(c - h / 2), w * X, h * Z);
    });
    // Aggregate breaking away along the tar seams and lighter, dusty shoulders.
    for (let i = 0; i < 2400; i++) {
      const seam = [7.7, 15.5, 23][i % 3] * (i % 2 ? 1 : -1);
      const offset = (hash(i, 0, 64) * 2 - 1) ** 3;
      ctx.fillStyle = i % 4 ? 'rgba(24,22,20,0.28)' : 'rgba(225,213,192,0.38)';
      ctx.fillRect(hash(i, 1, 64) * W, z(seam + offset * 0.36), 1 + hash(i, 2, 64) * 4, 1.4);
    }
    yield;
    // Tyre marks where drivers braked and swerved
    ctx.lineCap = 'round';
    [[8, 5, 22, 8.5], [30, -6, 46, -9.4], [48, 17, 63, 21.5], [12, -13, 27, -13.6], [55, -18, 68, -21], [26, 13, 40, 17.5]].forEach(([x0, z0, x1, z1]) => [-0.75, 0.75].forEach((d) => {
      ctx.strokeStyle = 'rgba(12,12,12,0.4)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0 * X, z(z0 + d)); ctx.quadraticCurveTo(((x0 + x1) / 2) * X, z(z0 + d), x1 * X, z(z1 + d)); ctx.stroke();
    }));
  }, { height: H, srgb: false });
}

/** The asphalt with the wear map multiplied in (the road is batched in world space, so a vertex's x and z place it). */
function roadMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...raised(roadTex(), 2.2, { rough: 0.3 }), roughness: 0.95 }), wear = { value: wearTex() };
  m.wearMap = wear.value;   // (where world/warm.js finds it)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.wearMap = wear;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWear;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWear = position.xz / vec2(${WEAR[0].toFixed(1)}, ${WEAR[1].toFixed(1)}) + 0.5;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWear;\nuniform sampler2D wearMap;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(wearMap, vec2(vWear.x, 1.0 - vWear.y)).r * 2.0;');
  };
  return m;
}

/** Road paint: white, worn through to the asphalt in specks and where the tyres cross it. */
function paintTex() {
  const c = Assets.canvasTex(256, function* (ctx, w) {
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++, yield) for (let x = 0; x < w; x++) {
      const n = Assets.fbm((x / w) * 14, (y / w) * 14, 14, 71, 4), b = Assets.vnoise((x / w) * 4, (y / w) * 4, 4, 72), i = (y * w + x) * 4;
      // Coarse missing flakes with pinholes and dark grit at the exposed edges.
      const grit = Assets.hash(x, y, 73), wear = n + (b - 0.5) * 0.29 + (grit - 0.5) * 0.22;
      const g = 209 + (n - 0.5) * 54 - Math.max(0, wear - 0.52) * 205;
      img.data[i] = g; img.data[i + 1] = g * 0.99; img.data[i + 2] = g * 0.95;
      img.data[i + 3] = Math.max(0, Math.min(1, (0.68 - wear) * 12)) * 212;
    }
    ctx.putImageData(img, 0, 0);
  });
  return c;
}

/**
 * The bridge's painted steel (neutral, tinted red where it is used): plates riveted over each other every 2.5 m,
 * a double row of rivets along each joint, the paint chalky, with rust running down from the joints.
 */
function steelTex() {
  const { hash, fbm } = Assets;
  return Assets.canvasTex(512, function* (ctx, w) {
    const img = ctx.createImageData(w, w), half = w / 2;
    for (let y = 0; y < w; y++, yield) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, run = fbm((x / w) * 40, (y / w) * 3, 1e6, 81, 3), n = fbm((x / w) * 7, (y / w) * 7, 7, 82, 3);
      // Chips cluster at plate laps. Use the same noise for streaks below the exposed steel.
      const edge = Math.min(x % half, y % half, half - x % half, half - y % half);
      const chip = n + (hash(x, y, 84) - 0.5) * 0.24 + 0.26 * Math.max(0, 1 - edge / 24);
      const rust = Math.min(1, Math.max(0, (chip - 0.71) * 7));
      const g = 208 + (n - 0.5) * 52 + (run - 0.5) * 48 * Math.min(1, Math.min(x, w - x, y, w - y) / 40);
      img.data[i] = g - 57 * rust; img.data[i + 1] = g * 0.985 - 119 * rust; img.data[i + 2] = g * 0.97 - 148 * rust; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    [0, half].forEach((k) => {
      ctx.fillStyle = 'rgba(40,24,18,0.55)'; ctx.fillRect(0, k, w, 3); ctx.fillRect(k, 0, 3, w);
      ctx.fillStyle = 'rgba(255,250,244,0.4)'; ctx.fillRect(0, k + 3, w, 2); ctx.fillRect(k + 3, 0, 2, w);
      for (let i = 0; i < 26; i++) [12, 24].forEach((d) => {
        const a = (i + 0.5) * (w / 26);
        [[a, k + d], [k + d, a]].forEach(([x, y]) => {
          ctx.fillStyle = 'rgba(38,22,16,0.5)'; ctx.beginPath(); ctx.arc(x + 0.8, y + 1.2, 3.2, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,248,240,0.75)'; ctx.beginPath(); ctx.arc(x - 0.4, y - 0.4, 2.4, 0, 7); ctx.fill();
        });
      });
    });
    for (let i = 0; i < 34; i++) {
      const x = hash(i, 1, 83) * (w - 12), y = (hash(i, 2, 83) > 0.5 ? 0 : half) + 4, len = 30 + hash(i, 3, 83) * 170, g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(92,44,22,0.5)'); g.addColorStop(1, 'rgba(92,44,22,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, 2 + hash(i, 4, 83) * 8, Math.min(len, w - y));
    }
  });
}

/** Burnt steel: paint gone to grey ash, orange rust where it blistered off, soot over the rest. */
function burntTex() {
  const { fbm, hash } = Assets;
  return Assets.pixelTex(512, (u, v, x, y) => {
    const big = fbm(u * 3, v * 3, 3, 91, 6), fine = fbm(u * 16, v * 16, 16, 92, 4), run = fbm(u * 34, v * 4, 34, 93, 3), sp = (hash(x, y, 94) - 0.5) * 14;
    const k = (t, e, f) => Math.min(1, Math.max(0, (t - e) / (f - e)));
    // Scorched steel: brown rust all over, ash in streaks, soot in clouds, flecks of bare rust (no hard patches: they read as camouflage)
    const ash = k(run * 0.6 + fine * 0.4, 0.46, 0.72) * 0.55, soot = k(big, 0.38, 0.72) * 0.55, fleck = k(fine, 0.6, 0.72) * 0.6;
    let p = [118 + (fine - 0.5) * 34, 98 + (fine - 0.5) * 26, 82 + (fine - 0.5) * 18];
    p = p.map((q, i) => q + ([158, 149, 138][i] - q) * ash);
    p = p.map((q, i) => q + ([142, 84, 50][i] - q) * fleck);
    return p.map((q, i) => q + ([52, 48, 45][i] - q) * soot + sp);
  });
}

/** Cast concrete: pale, pocked, with board marks and water stains. */
function concTex() {
  const { fbm, hash, vnoise } = Assets;
  return Assets.pixelTex(512, (u, v, x, y) => {
    const pit = vnoise(u * 120, v * 120, 120, 97);
    let g = 186 + (fbm(u * 6, v * 6, 6, 95, 5) - 0.5) * 52 + (hash(x, y, 96) - 0.5) * 12 - (pit > 0.88 ? (pit - 0.88) * 420 : 0);
    if (y % 128 < 2) g -= 22;
    return [g, g * 0.975, g * 0.93];
  });
}

/** Broken concrete: the stones of the mix showing in their grey paste. */
function brokenTex() {
  const { fbm, hash, vnoise } = Assets;
  return Assets.pixelTex(256, (u, v, x, y) => {
    const s = vnoise(u * 34, v * 34, 34, 98), h = hash(Math.floor(u * 34), Math.floor(v * 34), 99);
    const g = 138 + (fbm(u * 5, v * 5, 5, 100, 4) - 0.5) * 60 + (hash(x, y, 101) - 0.5) * 22 + (s > 0.62 ? 20 + h * 34 : 0);
    return [g, g * 0.965, g * 0.91];
  });
}

/** A wire rope seen from its side: strands turning round it under thick red paint (u round it, v along). */
function ropeTex() {
  return Assets.pixelTex(128, (u, v) => {
    const g = 214 + Math.sin((u * 3 + v * 6) * Math.PI * 2) * 5 + (Assets.fbm(u * 5, v * 5, 5, 103, 3) - 0.5) * 30;
    return [g, g * 0.98, g * 0.96];
  });
}

/** Sealed cracks: black tar lines that branch, on nothing. One decal, laid at several sizes and turns. */
function crackTex() {
  return Assets.canvasTex(512, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.lineCap = ctx.lineJoin = 'round';
    const walk = (x, y, a, len, width, seed, depth) => {
      ctx.strokeStyle = 'rgba(24,23,23,0.8)'; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(x, y);
      const forks = [];
      for (let k = 0; k < len; k++) {
        a += (Assets.hash(k, seed, 31) - 0.5) * 0.9;
        x += Math.cos(a) * 13; y += Math.sin(a) * 13;
        if (x < 12 || y < 12 || x > w - 12 || y > w - 12) break;
        ctx.lineTo(x, y);
        if (depth && Assets.hash(k, seed, 32) > 0.82) forks.push([x, y, a + (Assets.hash(k, seed, 33) > 0.5 ? 1 : -1)]);
      }
      ctx.stroke();
      forks.forEach(([fx, fy, fa], k) => walk(fx, fy, fa, 12, width * 0.6, seed * 7 + k + 1, depth - 1));
    };
    walk(20, w * 0.45, 0.1, 40, 6, 1, 2);
    walk(w * 0.5, 20, 1.4, 22, 4, 5, 1);
  }, { clamp: true });
}

/** Open steel grating seen from above: bearing bars one way, thinner cross bars, a frame round each panel. */
function grateTex() {
  return Assets.pixelTex(256, (u, v, x, y) => {
    const bar = y % 16 < 6, cross = x % 32 < 4, edge = x < 5 || y < 5;
    const g = (edge ? 88 : bar ? 84 : cross ? 78 : 58) + (Assets.fbm(u * 6, v * 6, 6, 19, 3) - 0.5) * 22;
    return [g * 1.02, g, g * 0.97];
  });
}

/** Painted timber boards laid level: a shadow under each lap, faint grain, paint gone in a few places. */
function boardsTex() {
  const { fbm, hash } = Assets;
  return Assets.pixelTex(256, (u, v, x, y) => {
    const row = Math.floor(y / 32), k = y % 32;
    let g = 226 + (hash(row, 1, 6) - 0.5) * 12 + (fbm(u * 4 + row * 3, v * 48, 48, 14, 3) - 0.5) * 18;
    g += k < 2 ? 18 : k > 28 ? -78 : k > 26 ? -34 : -k * 0.5;
    const chip = Math.min(1, Math.max(0, fbm(u * 9, v * 9, 9, 27, 4) - 0.74) * 4);
    return [g + (150 - g) * chip, g + (138 - g) * chip, g + (120 - g) * chip];
  });
}

/** Clay roof tiles: rounded columns, each course casting a shadow on the one below (u along the eaves). */
function tilesTex() {
  return Assets.pixelTex(256, (u, v, x, y) => {
    const col = Math.floor(x / 32), row = Math.floor(y / 64), k = y % 64, h = Assets.hash(col, row, 44);
    let g = 168 + Math.sin(((x % 32) / 32) * Math.PI) * 70 + (h - 0.5) * 44;
    if (k > 56) g *= 0.6;
    g += (Assets.fbm(u * 10, v * 10, 10, 45, 3) - 0.5) * 40;
    return [g, g * 0.96, g * 0.92];
  });
}

/** Blue-and-white azulejos, four to the repeat: a star in a ring with quarter flowers at the corners. */
function azulejoTex() {
  return Assets.canvasTex(256, (ctx, w) => {
    const t = w / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      ctx.save(); ctx.translate(i * t, j * t); ctx.beginPath(); ctx.rect(0, 0, t, t); ctx.clip();
      ctx.fillStyle = (i + j) % 2 ? '#f1f0ea' : '#eae9e2'; ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = '#2c5aa8';
      [[0, 0], [t, 0], [0, t], [t, t]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, t * 0.26, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#f1f0ea';
      [[0, 0], [t, 0], [0, t], [t, t]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, t * 0.15, 0, Math.PI * 2); ctx.fill(); });
      ctx.strokeStyle = '#2c5aa8'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(t / 2, t / 2, t * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#4c7fc6'; ctx.beginPath();
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, r = t * (k % 2 ? 0.1 : 0.27); ctx.lineTo(t / 2 + Math.cos(a) * r, t / 2 + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,86,78,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, t, t);
      ctx.restore();
    }
  });
}

/** Wallpaper in greys (tinted per house): soft stripes with a small diamond down every other one. */
function paperTex() {
  return Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#dcdcdc'; ctx.fillRect(0, 0, w / 2, w);
    ctx.fillStyle = '#b4b4b4';
    [[w * 0.75, w * 0.25], [w * 0.75, w * 0.75], [w * 0.25, 0], [w * 0.25, w / 2], [w * 0.25, w]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 11); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.fill();
    });
  });
}

/** Kitchen floor: cream and grey tiles, 40 cm each, scuffed. */
function checkerTex() {
  return Assets.pixelTex(256, (u, v, x, y) => {
    const dark = (Math.floor(x / 64) + Math.floor(y / 64)) % 2, n = (Assets.fbm(u * 6, v * 6, 6, 52, 4) - 0.5) * 40;
    const g = (dark ? 118 : 216) + n - (x % 64 < 2 || y % 64 < 2 ? 40 : 0);
    return [g, g * 0.97, g * (dark ? 0.94 : 0.88)];
  });
}

/** One side of an army crate (tinted olive): boards, steel corners, a rope handle and a stencil. */
function crateTex(w0, h0, text, small) {
  return Assets.canvasTex(w0, (ctx, w, h) => {
    const n = Math.round(h / 32);
    for (let k = 0; k < n; k++) {
      const g = 196 + Assets.hash(k, h0, 71) * 34, y = (k * h) / n;
      ctx.fillStyle = `rgb(${g},${g},${g * 0.95})`; ctx.fillRect(0, y, w, h / n);
      for (let j = 0; j < 5; j++) { ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(Assets.hash(k, j, 72) * w * 0.5, y + Assets.hash(k, j, 73) * h / n, w * 0.5, 1.5); }
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, y, w, 2);
    }
    ctx.fillStyle = '#7d7f7a';
    [[0, 0], [w - 22, 0], [0, h - 22], [w - 22, h - 22]].forEach(([x, y]) => ctx.fillRect(x, y, 22, 22));
    if (h0 > 100) { ctx.fillRect(0, 0, 10, h); ctx.fillRect(w - 10, 0, 10, h); ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8); }
    ctx.fillStyle = 'rgba(250,244,190,0.95)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold ${h0 > 100 ? 38 : 26}px "Arial Narrow", Arial, sans-serif`; ctx.fillText(text, w / 2, h * (small ? 0.42 : 0.52), w - 60);
    if (small) { ctx.font = 'bold 22px "Arial Narrow", Arial, sans-serif'; ctx.fillText(small, w / 2, h * 0.62, w - 80); }
  }, { height: h0, clamp: true });
}

/** A stack of cardboard cartons, taped and labelled (relief food for the city). */
function cartonsTex() {
  return Assets.canvasTex(512, (ctx, w, h) => {
    const words = ['SARDINHAS', 'ÁGUA 6 × 1,5 L', 'BACALHAU', 'CONSERVAS', 'ARROZ 12 kg', 'LEITE'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const x = (c * w) / 4, y = (r * h) / 2, cw = w / 4, ch = h / 2, k = Assets.hash(c, r, 81);
      ctx.fillStyle = `rgb(${182 + k * 28},${142 + k * 24},${96 + k * 18})`; ctx.fillRect(x, y, cw, ch);
      ctx.fillStyle = 'rgba(226,206,160,0.8)'; ctx.fillRect(x + cw / 2 - 9, y, 18, ch);
      ctx.strokeStyle = 'rgba(50,32,16,0.75)'; ctx.lineWidth = 4; ctx.strokeRect(x, y, cw, ch);
      ctx.fillStyle = '#efe9dc'; ctx.fillRect(x + 14, y + ch * 0.42, cw - 28, 34);
      ctx.fillStyle = ['#8f2a22', '#1f4d86', '#2d5f39'][Math.floor(k * 3)]; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 20px "Arial Narrow", Arial, sans-serif'; ctx.fillText(words[(r * 4 + c * 5) % words.length], x + cw / 2, y + ch * 0.42 + 18, cw - 36);
    }
  }, { height: 256, clamp: true });
}
