/**
 * Ponte 25 de Abril across the river (south backdrop), scaled down so the whole
 * main span fits the view from the map: two red towers on concrete piers, main
 * cables with hangers, a deep truss deck, anchorages and approach viaducts.
 * Part of the main span has fallen: broken deck pieces hang from both edges and
 * one lies in the river.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE, SHORE } from './layout.js';

const RED = 0xa2402a;
const W = 14, DEPTH = 6;          // deck width and truss depth (metres)

export function bridge(B, M) {
  const { z: Z, cx, span, side, towerH, deckY } = BRIDGE;
  const c = { cast: false }, truss = trussMaterial(), base = SHORE.water - 4;
  const deckTop = deckY + DEPTH / 2, deckBot = deckY - DEPTH / 2, cableTop = towerH - 1;
  const towersX = [cx - span / 2, cx + span / 2], anchorX = [cx - span / 2 - side, cx + span / 2 + side];
  const gap = [cx + 30, cx + 85];
  const legZ = [Z - W / 2 - 2.5, Z + W / 2 + 2.5];

  /** Beam in the XY plane from (x0, y0) to (x1, y1) at depth z. */
  const beamXY = (x0, y0, x1, y1, z, t, mat = M.paint, tint = RED) =>
    B.vis(Assets.boxGeo(Math.hypot(x1 - x0, y1 - y0), t, t), mat, (x0 + x1) / 2, (y0 + y1) / 2, z, { rz: Math.atan2(y1 - y0, x1 - x0), tint, ...c });
  /** Beam in the YZ plane from (z0, y0) to (z1, y1) at x. */
  const beamYZ = (z0, y0, z1, y1, x, t) =>
    B.vis(Assets.boxGeo(t, t, Math.hypot(z1 - z0, y1 - y0)), M.paint, x, (y0 + y1) / 2, (z0 + z1) / 2, { rx: Math.atan2(-(y1 - y0), z1 - z0), tint: RED, ...c });
  const deck = (x0, x1) => B.vis(Assets.boxGeo(x1 - x0, DEPTH, W), truss, (x0 + x1) / 2, deckY, Z, { tint: RED, ...c });

  // Deck: approach viaducts, side spans and the main span, broken between gap[0] and gap[1]
  deck(anchorX[0] - 320, gap[0]);
  deck(gap[1], anchorX[1] + 320);
  const hang = (hx, len, a) => B.vis(Assets.boxGeo(len, DEPTH, W), truss, hx + (len / 2) * Math.cos(a), deckY + (len / 2) * Math.sin(a), Z, { rz: a, tint: RED, ...c });
  hang(gap[0], 26, -1.2);
  hang(gap[1], 18, Math.PI + 1.3);
  B.vis(Assets.boxGeo(30, DEPTH, W), truss, (gap[0] + gap[1]) / 2, SHORE.water - 0.6, Z + 4, { rz: 0.22, ry: 0.3, tint: 0x6f2f22, ...c });

  // Towers: concrete pier, two legs, portal beams above the deck, X-bracing below it
  towersX.forEach((tx) => {
    B.vis(Assets.boxGeo(18, 12, W + 20), M.concPlain, tx, base + 6, Z, { tint: 0x8d867c, ...c });
    legZ.forEach((lz) => {
      B.vis(Assets.boxGeo(6, 62 - (base + 12), 4.6), M.paint, tx, (62 + base + 12) / 2, lz, { tint: RED, ...c });
      B.vis(Assets.boxGeo(4.8, towerH - 60, 3.8), M.paint, tx, (towerH + 60) / 2, lz, { tint: RED, ...c });
    });
    const across = legZ[1] - legZ[0] + 4;
    [[towerH - 2.5, 5, 4.8], [74, 3.5, 4.2], [deckBot - 2, 4, 5]].forEach(([y, h, t]) => B.vis(Assets.boxGeo(t, h, across), M.paint, tx, y, Z, { tint: RED, ...c }));
    beamYZ(legZ[0], base + 12, legZ[1], deckBot - 4, tx, 1.6);
    beamYZ(legZ[1], base + 12, legZ[0], deckBot - 4, tx, 1.6);
  });

  // Anchorages and the approach-viaduct piers
  anchorX.forEach((ax, k) => {
    B.vis(Assets.boxGeo(26, deckBot - base, W + 16), M.concPlain, ax, (deckBot + base) / 2, Z, { tint: 0x8d867c, ...c });
    for (let i = 1; i <= 7; i++) {
      const px = ax + (k ? 1 : -1) * i * 45;
      B.vis(Assets.boxGeo(5, deckBot - base, 10), M.concPlain, px, (deckBot + base) / 2, Z, { tint: 0x8d867c, ...c });
    }
  });

  // Main cables (parabola over the main span, shallow sag over the side spans) and hangers
  const mainY = (x) => deckTop + 3 + (cableTop - deckTop - 3) * ((x - cx) / (span / 2)) ** 2;
  const sideY = (t) => cableTop + (deckTop + 1 - cableTop) * t - 16 * t * (1 - t);
  legZ.forEach((lz) => {
    for (let i = 0; i < 24; i++) {
      const x0 = towersX[0] + (span * i) / 24, x1 = towersX[0] + (span * (i + 1)) / 24;
      beamXY(x0, mainY(x0), x1, mainY(x1), lz, 1.4);
    }
    [0, 1].forEach((k) => {
      const tx = towersX[k], ax = anchorX[k];
      for (let i = 0; i < 8; i++) {
        const t0 = i / 8, t1 = (i + 1) / 8;
        beamXY(tx + (ax - tx) * t0, sideY(t0), tx + (ax - tx) * t1, sideY(t1), lz, 1.4);
      }
      for (let t = 1 / 12; t < 0.95; t += 1 / 12) {
        const hx = tx + (ax - tx) * t, top = sideY(t);
        B.vis(Assets.boxGeo(0.45, top - deckTop, 0.45), M.paint, hx, (top + deckTop) / 2, lz, { tint: RED, ...c });
      }
    });
    for (let x = towersX[0] + 12; x < towersX[1] - 6; x += 12) {
      const top = mainY(x);
      const inGap = x > gap[0] - 2 && x < gap[1] + 2;
      const bottom = inGap ? top - 4 - Assets.hash(Math.round(x), Math.round(lz), 3) * 14 : deckTop;
      B.vis(Assets.boxGeo(0.45, top - bottom, 0.45), M.paint, x, (top + bottom) / 2, lz, { tint: RED, ...c });
    }
  });
}

/** Truss lattice for the deck sides: one panel per 6 m (world UVs), tinted red per placement. */
function trussMaterial() {
  const tex = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#3a3634'; ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = '#e0d8d0'; ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, w, w);
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, w); ctx.lineTo(w, 0); ctx.stroke();
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.7, metalness: 0.3 });
  m.userData.uv = 6;
  m.envMapIntensity = 0.5;
  return m;
}
