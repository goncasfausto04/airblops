/**
 * Ground slabs and the perimeter (blast fences, hangar walls, service alleys).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, HALF_Z } from './layout.js';

export function ground(B, M) {
  B.vis(Assets.boxGeo(HALF_X * 2 + 4, 0.2, HALF_Z * 2 + 4), M.concrete, 0, -0.1, 0, { cast: false });
  B.vis(B.plane(220, 40), M.concrete, 0, -0.012, -44, { cast: false });
  B.vis(B.plane(260, 46), M.asphalt, 0, -0.01, 62, { cast: false });
  for (let x = -120; x < 120; x += 12) B.line(x, 62, x + 6, 62, 0.9, M.whiteLine, 0.004);
  B.line(-130, 40.5, 130, 40.5, 0.5, M.whiteLine, 0.004);
  B.line(-130, 83.5, 130, 83.5, 0.5, M.whiteLine, 0.004);

  // Keep-out box around the cradle and walkways from each building
  [[-3, -11.2, 3, -11.2], [-3, 11.2, 3, 11.2], [-3, -11.2, -3, 11.2], [3, -11.2, 3, 11.2]].forEach(([a, b, c, d]) => B.line(a, b, c, d, 0.16, M.red));
  [-1, 1].forEach((s) => {
    B.line(s * 15.4, -9, s * 15.4, 9, 0.14, M.yellow);
    B.line(s * 15.4, -9, s * 4, -9, 0.14, M.yellow);
    B.line(s * 15.4, 9, s * 4, 9, 0.14, M.yellow);
  });
  const bayNumber = B.decalMat(B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(242,194,27,0.9)';
    ctx.font = 'bold 300px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('54', w / 2, h / 2 + 10);
  }));
  B.vis(B.plane(4.5, 4.5), bayNumber, 0, 0.013, 0, { cast: false, keepUV: true });
  // Team-coloured hatching in front of each building (white stripes, tinted per team)
  const stripes = B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = -w; i < w * 2; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0); ctx.lineTo(i + 24 - h, h); ctx.lineTo(i - h, h); ctx.closePath(); ctx.fill(); }
  }, 256, 256);
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.repeat.set(1, 2.5);
  const hatch = (tint) => new THREE.MeshStandardMaterial({ map: stripes, color: tint, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  B.vis(B.plane(2.4, 6), hatch(0x48a6ff), -14.2, 0.012, 0, { cast: false, keepUV: true });
  B.vis(B.plane(2.4, 6), hatch(0xf26464), 14.2, 0.012, 0, { cast: false, keepUV: true });
}

// ------------------------------------------------------------------
export function perimeter(B, M) {
  // North & south blast fences
  [-1, 1].forEach((sz) => {
    B.boxMM(-HALF_X - 0.5, 0, sz * (HALF_Z + 0.2), HALF_X + 0.5, 4.6, sz * (HALF_Z + 0.8), M.louver, { tint: 0xb3bcc6, surface: 'metal' });
    for (let x = -HALF_X; x <= HALF_X; x += 4) B.vis(Assets.boxGeo(0.2, 4.8, 0.7), M.steel, x, 2.4, sz * (HALF_Z + 1.1), { tint: 0x6b7280 });
  });
  for (let x = -24; x <= 24; x += 6.4) if (Math.abs(x) > 3) B.props.jersey(x, 19.9, 0, 3.0);
  // East & west hangar walls with a closed door and a sign each
  [-1, 1].forEach((s) => {
    B.boxMM(s * HALF_X, 0, -HALF_Z - 1, s * (HALF_X + 0.6), 11, HALF_Z + 1, M.corr, { tint: 0xd9dfe6, surface: 'metal' });
    B.vis(Assets.boxGeo(0.12, 8.5, 20), M.corr, s * (HALF_X - 0.06), 4.25, 0, { tint: 0xb9c3ce });
    B.vis(Assets.boxGeo(0.4, 1.0, HALF_Z * 2 + 2), M.paint, s * (HALF_X - 0.2), 10.4, 0, { tint: 0x1b2f5a });
    const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: s < 0 ? 'HANGAR 53' : 'HANGAR 55', y: 0.5, size: 0.62 }], { w: 1024, h: 220 }), roughness: 0.5 });
    B.vis(Assets.boxGeo(0.08, 1.6, 7.4), sign, s * (HALF_X - 0.12), 9.3, 0, { keepUV: true, cast: false, ry: s < 0 ? Math.PI : 0 });
  });
  // Invisible outer walls so nothing leaves the play area
  B.collider(0, 6, -HALF_Z - 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  B.collider(0, 6, HALF_Z + 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => B.props.floodlight(sx * (HALF_X - 1.5), sz * (HALF_Z - 1.5)));
}
