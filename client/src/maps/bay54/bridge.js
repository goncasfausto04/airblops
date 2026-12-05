/**
 * Ponte 25 de Abril, on its real axis (from the OSM deck way, geo.js): from
 * Pragal on the Almada plateau, past Cristo Rei, across the Tagus to Alcântara.
 * Two red towers on concrete piers in the river, main cables with hangers, a
 * deep truss deck, anchorages, and approach viaducts on piers that end where
 * they meet the hillsides. Part of the main span has fallen: broken deck
 * pieces hang from both edges and one lies in the river.
 *
 * Built in its own frame (deck along local +X from south to north, origin at
 * the middle of the main span), then posed on the axis and batched.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { GEO, SEABED, WATER_Y, groundAt } from './geo.js';

const RED = 0xa2402a;
const W = 11, DEPTH = 4.6;        // deck width and truss depth (metres)

export function bridge(B, M) {
  const b = GEO.bridge;
  const cx = (b.sTower[0] + b.nTower[0]) / 2, cz = (b.sTower[1] + b.nTower[1]) / 2;
  const span = Math.hypot(b.nTower[0] - b.sTower[0], b.nTower[1] - b.sTower[1]);
  const dx = (b.nTower[0] - b.sTower[0]) / span, dz = (b.nTower[1] - b.sTower[1]) / span;
  const along = (p) => (p[0] - cx) * dx + (p[1] - cz) * dz;
  /** World position of local (u along the axis, v across). */
  const world = (u, v) => [cx + u * dx - v * dz, cz + u * dz + v * dx];
  const groundU = (u) => groundAt(...world(u, 0));

  // Real proportions (towers 190 m above the water, the deck 70 m, over a 1013 m main span), heights
  // stretched by TALL so the towers and the deck clear the map's north fence
  const TALL = 1.35;
  const towerH = span * 0.21 * TALL, deckY = span * 0.075 * TALL, side = span * 0.477;
  const deckTop = deckY + DEPTH / 2, deckBot = deckY - DEPTH / 2, cableTop = towerH - 1;
  const towersU = [-span / 2, span / 2], anchorU = [-span / 2 - side, span / 2 + side];
  const ends = [Math.min(anchorU[0] - 20, along(b.sEnd) - 30), Math.max(anchorU[1] + 20, along(b.nEnd) + 40)];
  const gap = [span * 0.1, span * 0.24];
  const legZ = [-W / 2 - 2, W / 2 + 2];

  const root = new THREE.Group(), truss = trussMaterial();
  const add = (geo, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    m.userData = { tint: o.tint ?? RED, cast: false };
    root.add(m);
  };
  const beamXY = (x0, y0, x1, y1, z, t) => add(Assets.boxGeo(Math.hypot(x1 - x0, y1 - y0), t, t), M.paint, (x0 + x1) / 2, (y0 + y1) / 2, z, { rz: Math.atan2(y1 - y0, x1 - x0) });
  const beamYZ = (z0, y0, z1, y1, x, t) => add(Assets.boxGeo(t, t, Math.hypot(z1 - z0, y1 - y0)), M.paint, x, (y0 + y1) / 2, (z0 + z1) / 2, { rx: Math.atan2(-(y1 - y0), z1 - z0) });
  const deck = (u0, u1) => add(Assets.boxGeo(u1 - u0, DEPTH, W), truss, (u0 + u1) / 2, deckY, 0);
  const concrete = 0x9a938a;

  // Deck: approach viaducts, side spans and the main span, broken between gap[0] and gap[1]
  deck(ends[0], gap[0]);
  deck(gap[1], ends[1]);
  const hang = (hu, len, a) => add(Assets.boxGeo(len, DEPTH, W), truss, hu + (len / 2) * Math.cos(a), deckY + (len / 2) * Math.sin(a), 0, { rz: a });
  hang(gap[0], span * 0.07, -1.2);
  hang(gap[1], span * 0.05, Math.PI + 1.3);
  add(Assets.boxGeo(span * 0.08, DEPTH, W), truss, (gap[0] + gap[1]) / 2, WATER_Y - 0.4, 3, { rz: 0.22, ry: 0.3, tint: 0x6f2f22 });

  // Towers: concrete pier, two legs, portal beams above the deck, X-bracing below it
  const base = SEABED;
  towersU.forEach((tu) => {
    add(Assets.boxGeo(12, WATER_Y + 3 - base, W + 14), M.concPlain, tu, (WATER_Y + 3 + base) / 2, 0, { tint: concrete });
    legZ.forEach((lz) => add(Assets.boxGeo(3.6, towerH - WATER_Y - 3, 3), M.paint, tu, (towerH + WATER_Y + 3) / 2, lz));
    const across = legZ[1] - legZ[0] + 3;
    [[towerH - 1.6, 3.2, 3.2], [deckTop + (towerH - deckTop) * 0.55, 2.4, 2.8], [deckBot - 1.4, 2.6, 3.2]].forEach(([y, h, t]) => add(Assets.boxGeo(t, h, across), M.paint, tu, y, 0));
    beamYZ(legZ[0], WATER_Y + 3, legZ[1], deckBot - 3, tu, 1.1);
    beamYZ(legZ[1], WATER_Y + 3, legZ[0], deckBot - 3, tu, 1.1);
  });

  // Anchorages and the viaduct piers, standing on the ground (or the river bed) below the deck
  const pier = (u, w, d) => {
    const g = Math.max(base, groundU(u)) - 1;
    if (g < deckBot - 0.5) add(Assets.boxGeo(w, deckBot - g, d), M.concPlain, u, (deckBot + g) / 2, 0, { tint: concrete });
  };
  anchorU.forEach((au) => pier(au, 16, W + 10));
  [-1, 1].forEach((s) => {
    for (let u = anchorU[s > 0 ? 1 : 0] + s * 28; s > 0 ? u < ends[1] : u > ends[0]; u += s * 28) pier(u, 3.4, 7);
  });

  // Main cables (parabola over the main span, shallow sag over the side spans) and hangers
  const mainY = (u) => deckTop + 2 + (cableTop - deckTop - 2) * (u / (span / 2)) ** 2;
  const sideY = (t) => cableTop + (deckTop + 1 - cableTop) * t - span * 0.04 * t * (1 - t);
  legZ.forEach((lz) => {
    for (let i = 0; i < 24; i++) {
      const u0 = towersU[0] + (span * i) / 24, u1 = towersU[0] + (span * (i + 1)) / 24;
      beamXY(u0, mainY(u0), u1, mainY(u1), lz, 0.9);
    }
    [0, 1].forEach((k) => {
      const tu = towersU[k], au = anchorU[k];
      for (let i = 0; i < 8; i++) {
        const t0 = i / 8, t1 = (i + 1) / 8;
        beamXY(tu + (au - tu) * t0, sideY(t0), tu + (au - tu) * t1, sideY(t1), lz, 0.9);
      }
      for (let t = 1 / 12; t < 0.95; t += 1 / 12) {
        const hu = tu + (au - tu) * t, top = sideY(t);
        add(Assets.boxGeo(0.3, top - deckTop, 0.3), M.paint, hu, (top + deckTop) / 2, lz);
      }
    });
    for (let u = towersU[0] + span / 32; u < towersU[1] - 2; u += span / 32) {
      const top = mainY(u), inGap = u > gap[0] - 2 && u < gap[1] + 2;
      const bottom = inGap ? top - 3 - Assets.hash(Math.round(u), Math.round(lz), 3) * 10 : deckTop;
      add(Assets.boxGeo(0.3, top - bottom, 0.3), M.paint, u, (top + bottom) / 2, lz);
    }
  });

  root.position.set(cx, 0, cz);
  root.rotation.y = Math.atan2(-dz, dx);
  B.group(root, { cast: false });
}

/** Truss lattice for the deck sides: one panel per 4 m (world UVs), tinted red per placement. */
function trussMaterial() {
  const tex = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#3a3634'; ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = '#e0d8d0'; ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, w, w);
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, w); ctx.lineTo(w, 0); ctx.stroke();
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.7, metalness: 0.3 });
  m.userData.uv = 4;
  m.envMapIntensity = 0.5;
  return m;
}
