/**
 * Ground (dead land, aprons, the river and its sea wall) and the perimeter
 * (a blast fence torn in places, hangar walls, service alleys).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, HALF_Z, OPS, SHORE } from './layout.js';

export function ground(B, M) {
  // Dead land north of the shore; the river south of it behind a sea wall
  B.vis(B.plane(1400, 700 + SHORE.z), M.grass, 0, -0.03, (SHORE.z - 700) / 2, { cast: false, uv: 16 });
  B.vis(B.plane(1400, 900), M.water, 0, SHORE.water, SHORE.z + 450, { cast: false });
  B.vis(Assets.boxGeo(1400, 4, 1.6), M.concPlain, 0, -1.8, SHORE.z + 0.8, { cast: false, tint: 0x8d867c });

  B.vis(Assets.boxGeo(HALF_X * 2 + 4, 0.2, HALF_Z * 2 + 4), M.concrete, 0, -0.1, 0, { cast: false });
  B.vis(B.plane(300, 130), M.concrete, 0, -0.012, -89, { cast: false });
  B.vis(B.plane(260, 46), M.asphalt, 0, -0.01, 62, { cast: false });
  for (let x = -120; x < 120; x += 12) B.line(x, 62, x + 6, 62, 0.9, M.whiteLine, 0.004);
  B.line(-130, 40.5, 130, 40.5, 0.5, M.whiteLine, 0.004);
  B.line(-130, 83.5, 130, 83.5, 0.5, M.whiteLine, 0.004);

  // Keep-out box around the cradle and walkways from each building
  [[-3, -11.2, 3, -11.2], [-3, 11.2, 3, 11.2], [-3, -11.2, -3, 11.2], [3, -11.2, 3, 11.2]].forEach(([a, b, c, d]) => B.line(a, b, c, d, 0.16, M.red));
  const walk = OPS.front - 0.6;
  [-1, 1].forEach((s) => {
    B.line(s * walk, -9, s * walk, 9, 0.14, M.yellow);
    B.line(s * walk, -9, s * 4, -9, 0.14, M.yellow);
    B.line(s * walk, 9, s * 4, 9, 0.14, M.yellow);
  });
  const bayNumber = B.decalMat(B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(200,160,40,0.75)';
    ctx.font = 'bold 300px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('54', w / 2, h / 2 + 10);
  }));
  B.vis(B.plane(4.5, 4.5), bayNumber, 0, 0.013, 0, { cast: false, keepUV: true });
  // Team-coloured hatching in front of each building (white stripes, tinted per team)
  const stripes = B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = -w; i < w * 2; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0); ctx.lineTo(i + 24 - h, h); ctx.lineTo(i - h, h); ctx.closePath(); ctx.fill(); }
  }, 256, 256);
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.repeat.set(1, 2.5);
  const hatch = (tint) => new THREE.MeshStandardMaterial({ map: stripes, color: tint, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  B.vis(B.plane(2.4, 6), hatch(0x48a6ff), -(OPS.front - 1.8), 0.012, 0, { cast: false, keepUV: true });
  B.vis(B.plane(2.4, 6), hatch(0xf26464), OPS.front - 1.8, 0.012, 0, { cast: false, keepUV: true });
}

// ------------------------------------------------------------------
/** Blast-fence bay heights (4 m bays from x = -HALF_X): the low ones were torn by the blasts. */
const FENCE = {
  [-1]: [4.6, 4.6, 4.6, 4.6, 3.1, 4.6, 2.5, 2.2, 3.0, 2.4, 4.6, 2.6, 4.6, 3.4, 4.6, 4.6, 4.6, 4.6],
  [1]: [4.6, 4.6, 4.6, 3.2, 4.6, 2.6, 2.3, 4.6, 2.2, 2.8, 2.4, 4.6, 3.0, 4.6, 4.6, 4.6, 4.6, 4.6]
};
const FULL = 4.6;

export function perimeter(B, M) {
  // North & south blast fences: louvred bays, torn ones with the top bent outward, wire on the intact ones
  [-1, 1].forEach((sz) => {
    const z0 = sz * (HALF_Z + 0.2), z1 = sz * (HALF_Z + 0.8), face = sz * (HALF_Z + 0.5);
    FENCE[sz].forEach((h, i) => {
      const x0 = -HALF_X + i * 4 - (i === 0 ? 0.5 : 0), x1 = -HALF_X + (i + 1) * 4 + (i === FENCE[sz].length - 1 ? 0.5 : 0);
      B.boxMM(x0, 0, z0, x1, h, z1, M.louver, { tint: 0xbab4ab, surface: 'metal' });
      if (h < FULL) {
        const L = Math.min(1.6, FULL - h), a = sz * 0.85;
        B.vis(Assets.boxGeo(x1 - x0 - 0.3, L, 0.1), M.louver, (x0 + x1) / 2, h + (L / 2) * Math.cos(a), face + (L / 2) * Math.sin(a) + sz * 0.25, { rx: a, tint: 0x8a837a });
      } else {
        B.props.wire(x0 + 0.1, face, x1 - 0.1, face, FULL + 0.28);
      }
    });
    for (let x = -HALF_X; x <= HALF_X; x += 4) B.vis(Assets.boxGeo(0.2, 4.8, 0.7), M.steel, x, 2.4, sz * (HALF_Z + 1.1), { tint: 0x55595d });
  });
  for (let x = -28.8; x <= 28.8; x += 6.4) if (Math.abs(x) > 3) B.props.jersey(x, HALF_Z - 1.1, 0, 3.0);
  // East & west hangar walls with a closed door and a sign each
  [-1, 1].forEach((s) => {
    B.boxMM(s * HALF_X, 0, -HALF_Z - 1, s * (HALF_X + 0.6), 11, HALF_Z + 1, M.corr, { tint: 0xcdc7bc, surface: 'metal' });
    B.vis(Assets.boxGeo(0.12, 8.5, 20), M.corr, s * (HALF_X - 0.06), 4.25, 0, { tint: s < 0 ? 0x5d86b8 : 0xb86a5d });
    B.vis(Assets.boxGeo(0.4, 1.0, HALF_Z * 2 + 2), M.paint, s * (HALF_X - 0.2), 10.4, 0, { tint: 0x1b2433 });
    const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: s < 0 ? 'HANGAR 53' : 'HANGAR 55', y: 0.5, size: 0.62 }], { w: 1024, h: 220, bg: '#1c2a44', fg: '#c9c4ba' }), roughness: 0.7 });
    B.vis(Assets.boxGeo(0.08, 1.6, 7.4), sign, s * (HALF_X - 0.12), 9.3, 0, { keepUV: true, cast: false, ry: s < 0 ? Math.PI : 0 });
  });
  // Invisible outer walls so nothing leaves the play area
  B.collider(0, 6, -HALF_Z - 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  B.collider(0, 6, HALF_Z + 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  [[-1, -1, 0], [1, -1, 0.35], [-1, 1, -0.4], [1, 1, 0]].forEach(([sx, sz, tilt]) => B.props.floodlight(sx * (HALF_X - 1.5), sz * (HALF_Z - 1.5), tilt));
}
