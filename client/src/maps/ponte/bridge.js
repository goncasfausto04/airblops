/**
 * Ponte 25 de Abril, the bridge the map stands on. The play area is a stretch
 * of the road deck in the middle of the main span; the rest of the bridge is
 * built here along the game's X axis (the bake lays the real bridge's axis
 * on it, geo.js): Lisbon (Alcântara) toward -X, Almada (Pragal) toward +X.
 *
 * Real layout, projected: the towers stand GEO.bridge.nTower / sTower along
 * the axis on concrete piers in the river, the main cables hang between their
 * tops and come down almost to the deck in the middle of the span (beside the
 * play area's railings), side spans run to the anchorages, and approach
 * viaducts on piers reach the hillsides. The deck is a red truss with the road
 * on top and a rail deck inside. Heights are scaled like the land (the deck is
 * DROP above the river, the towers TOWER above the deck).
 *
 * The deck has fallen just past the Bravo (Almada) end of the play area:
 * from GAP[0] to GAP[1] it is gone, sections hanging from each torn edge,
 * another lying in the river, and the hangers over the gap dangle.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { GEO, SEABED, WATER_Y, groundAt } from './geo.js';
import { HALF_X } from './layout.js';
import { ponteMats } from './materials.js';
import { DECK_EDGE } from './site.js';
import { bentFar, slabPiece } from './wreckage.js';

const RED = 0xa2402a, CONCRETE = 0x9a938a;
const DEPTH = 6.5;                         // truss depth below the road
const TOWER = 78;                          // tower tops above the deck (190 m above the river, 120 above the deck, x VS, a little taller)
const LEG_Z = DECK_EDGE + 2.6;             // tower legs either side of the deck
const SAG = 2.6;                           // the main cables' lowest point above the deck (mid-span, by the play area)
/** The fallen part of the deck (x range), just behind the Bravo barricade. */
export const GAP = [HALF_X + 2.8, HALF_X + 40];

export function bridge(B, M) {
  const b = GEO.bridge, truss = trussMaterial(), P = ponteMats();
  const towers = [b.nTower[0], b.sTower[0]], anchors = [b.nAnchor[0], b.sAnchor[0]];
  const ends = [Math.min(anchors[0] - 20, b.nEnd[0] - 10), Math.max(anchors[1] + 20, b.sEnd[0] + 10)];
  const near = (x) => Math.abs(x) < 70;                    // pieces near the map cast shadows on it
  const o = (x, extra) => Object.assign({ tint: RED, cast: near(x) }, extra);
  /** Road height along the deck: level between the anchorages, then down the viaducts to the ground. */
  const endY = ends.map((x) => Math.min(0, groundAt(x, 0) + 1.5));
  const roadY = (x) => x < anchors[0] ? endY[0] * (anchors[0] - x) / (anchors[0] - ends[0]) : x > anchors[1] ? endY[1] * (x - anchors[1]) / (ends[1] - anchors[1]) : 0;

  // ---- Deck: road slab, truss sides, rail deck; level spans and sloping approach pieces
  const deckPiece = (x0, x1) => {
    const y0 = roadY(x0), y1 = roadY(x1), len = Math.hypot(x1 - x0, y1 - y0), rz = Math.atan2(y1 - y0, x1 - x0);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, c = { rz, cast: false };
    B.vis(Assets.boxGeo(len, 0.3, DECK_EDGE * 2), P.road, cx, cy - 0.15, 0, c);
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len, DEPTH, 0.5), truss, cx, cy - 0.3 - DEPTH / 2, s * DECK_EDGE, o(cx, c)));
    B.vis(Assets.boxGeo(len, 0.4, DECK_EDGE * 2 - 0.5), M.paint, cx, cy - DEPTH + 0.2, 0, { ...c, tint: 0x5a3229 });
    // Lane lines like the play area's, the kerbs and a plain railing
    const lift = (d) => [cx - Math.sin(rz) * d, cy + Math.cos(rz) * d], line = (w, at, z, l) => B.vis(B.plane(+l.toFixed(3), w), P.line, ...at, z, c);
    [-0.18, 0.18, -23.2, 23.2].forEach((z) => line(Math.abs(z) < 1 ? 0.12 : 0.18, lift(0.012), z, len));
    for (let d = 2; d < len; d += 9) {
      const t = d / len - 0.5, [lx, ly] = lift(0.012);
      [-15.6, -7.8, 7.8, 15.6].forEach((z) => line(0.14, [lx + (x1 - x0) * t, ly + (y1 - y0) * t], z, 4));
    }
    [-1, 1].forEach((s) => {
      B.vis(Assets.boxGeo(len, 0.22, 0.35), P.conc, ...lift(0.11), s * 26.4, { ...c, tint: 0xc9c3b7 });
      [0.55, 1.05].forEach((h) => B.vis(Assets.boxGeo(len, 0.08, 0.08), M.steel, ...lift(h), s * (DECK_EDGE - 0.3), { ...c, tint: 0x8d949a }));
      for (let d = 1; d < len; d += near(cx) ? 4 : 8) { const t = d / len - 0.5, [lx, ly] = lift(0.52); B.vis(Assets.boxGeo(0.12, 1.06, 0.12), M.steel, lx + (x1 - x0) * t, ly + (y1 - y0) * t, s * (DECK_EDGE - 0.3), { ...c, tint: 0x7d848a }); }
    });
  };
  const span = (x0, x1, step) => { for (let x = x0; x < x1 - 0.1; x += step) deckPiece(x, Math.min(x1, x + step)); };
  span(ends[0], anchors[0], 26);
  span(anchors[0], -HALF_X - 1.5, (-HALF_X - 1.5 - anchors[0]) / 4);
  // Under the play area only the truss and the rail deck (site.js lays the road), and the stub up to the torn edge
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(HALF_X * 2 + 3, DEPTH, 0.5), truss, 0, -0.3 - DEPTH / 2, s * DECK_EDGE, { tint: RED, cast: false }));
  B.vis(Assets.boxGeo(HALF_X * 2 + 3, 0.4, DECK_EDGE * 2 - 0.5), M.paint, 0, -DEPTH + 0.2, 0, { tint: 0x5a3229, cast: false });
  deckPiece(HALF_X + 1.5, GAP[0]);
  span(GAP[1], anchors[1], (anchors[1] - GAP[1]) / 6);
  span(anchors[1], ends[1], 26);
  tornEdge(B, M, GAP[0], 0, 1);
  tornEdge(B, M, GAP[1], 0, -1);

  // ---- The fallen section: pieces still hinged on each edge, the road on their faces toward the gap, another in the river
  const hang = (x, dir, len, a, z0, z1) => {
    const dx = dir * Math.cos(a), dy = -Math.sin(a), rz = -dir * a, w = z1 - z0, zc = (z0 + z1) / 2, nx = dir * Math.sin(a), ny = Math.cos(a);
    const at = (d, n) => [x + dx * d + nx * n, dy * d + ny * n], c = { rz, cast: false };
    B.vis(Assets.boxGeo(len, 0.3, w), P.road, ...at(len / 2, -0.17), zc, c);
    [-0.18, 0.18, -23.2, 23.2].filter((z) => z > z0 && z < z1).forEach((z) => B.vis(B.plane(len, 0.16), P.line, ...at(len / 2, 0), z, c));
    [-15.6, -7.8, 7.8, 15.6].filter((z) => z > z0 && z < z1).forEach((z) => B.vis(B.plane(4, 0.16), P.line, ...at(len * 0.45, 0), z, c));
    // (a little inboard: turned about Z, its sides stay in the deck truss's planes and flickered where they cross)
    [z0 + 0.3, z1 - 0.3].forEach((z) => B.vis(Assets.boxGeo(len, DEPTH, 0.5), truss, ...at(len / 2, -0.35 - DEPTH / 2), z, { ...c, tint: RED }));
    for (let d = 1; d < len; d += 4) B.vis(Assets.boxGeo(0.4, 1.2, w - 1), P.steel, ...at(d, -1), zc, { ...c, tint: 0x6f2f22 });
    tornEdge(B, M, x + dx * len, dy * len, dir, rz, z0, z1);
  };
  hang(GAP[0], 1, 16, 1.18, -DECK_EDGE + 0.1, DECK_EDGE - 0.1);
  hang(GAP[1], -1, 15, 1.22, -DECK_EDGE + 0.1, 5);
  hang(GAP[1], -1, 8, 0.62, 6.2, DECK_EDGE - 0.1);
  B.vis(Assets.boxGeo(0.4, DEPTH - 1, DECK_EDGE * 2 - 1.2), truss, GAP[1] + 0.6, -0.5 - DEPTH / 2, 0, { tint: 0x7a3022, cast: false });
  B.vis(Assets.boxGeo(24, DEPTH, DECK_EDGE * 2 - 4), truss, (GAP[0] + GAP[1]) / 2 + 3, WATER_Y - 1.2, 6, { rz: 0.16, ry: 0.35, tint: 0x6f2f22, cast: false });

  // ---- Towers: concrete pier in the river, two riveted legs with stiffened edges, beams and X-bracing between them
  towers.forEach((tx) => {
    const base = SEABED, pierTop = WATER_Y + 3, plateUv = { uv: 7 };
    B.vis(Assets.boxGeo(14, pierTop - base, LEG_Z * 2 + 10), P.conc, tx, (pierTop + base) / 2, 0, { tint: CONCRETE, cast: false, uv: 9 });
    B.vis(Assets.boxGeo(16, 1.6, LEG_Z * 2 + 12), P.conc, tx, pierTop + 0.4, 0, { tint: 0xb5ada2, cast: false, uv: 9 });
    [-1, 1].forEach((s) => {
      const h = TOWER - pierTop, y = (TOWER + pierTop) / 2;
      B.vis(Assets.boxGeo(3.6, h, 3.0), P.steel, tx, y, s * LEG_Z, o(tx, { ...plateUv, tint: 0x8a3422 }));
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, c]) => B.vis(Assets.boxGeo(0.9, h, 0.9), P.steel, tx + a * 1.6, y, s * LEG_Z + c * 1.3, o(tx, plateUv)));
      for (let k = pierTop + 6; k < TOWER - 4; k += 9) B.vis(Assets.boxGeo(4.16, 0.7, 3.56), P.steel, tx, k, s * LEG_Z, { ...plateUv, tint: RED, cast: false });
      B.vis(Assets.boxGeo(5.4, 1.2, 4.6), P.steel, tx, TOWER + 0.5, s * LEG_Z, o(tx, plateUv));
    });
    const beam = (y, h, t) => {
      B.vis(Assets.boxGeo(t * 0.8, h, LEG_Z * 2 - 2.6), P.steel, tx, y, 0, o(tx, { ...plateUv, tint: 0x8a3422 }));
      [-1, 1].forEach((e) => B.vis(Assets.boxGeo(t, 0.6, LEG_Z * 2 - 2.6), P.steel, tx, y + e * (h / 2 - 0.2), 0, o(tx, plateUv)));
    };
    const brace = (y0, y1, t) => [1, -1].forEach((a) => B.vis(Assets.boxGeo(t + (a > 0 ? 0 : 0.1), t, Math.hypot(LEG_Z * 2 - 3, y1 - y0)), P.steel, tx, (y0 + y1) / 2, 0, o(tx, { ...plateUv, rx: a * Math.atan2(y1 - y0, LEG_Z * 2 - 3) })));
    const levels = [TOWER - 1.8, 51, 25];
    levels.forEach((y) => beam(y, 3.2, 3.2));
    beam(-DEPTH - 2, 3, 3.6);
    for (let k = 0; k < 2; k++) brace(levels[k + 1] + 1.6, levels[k] - 1.6, 1.3);
    [64, 38].forEach((y) => B.vis(Assets.boxGeo(1.7, 4, 4), P.steel, tx, y, 0, o(tx, plateUv)));
    brace(pierTop + 1.5, -DEPTH - 3.5, 1.5);
  });

  // ---- Anchorages and viaduct piers, standing on the ground (or the river bed) under the deck
  const pier = (x, w, d) => {
    const g = Math.max(SEABED, groundAt(x, 0)) - 1, top = roadY(x) - DEPTH;
    if (g < top - 0.5) B.vis(Assets.boxGeo(w, top - g, d), P.conc, x, (top + g) / 2, 0, { tint: CONCRETE, cast: false, uv: 8 });
  };
  anchors.forEach((ax) => {
    pier(ax, 18, DECK_EDGE * 2 + 12);
    const bottom = Math.min(0, groundAt(ax, 0)) - 6, top = 8;
    B.vis(Assets.boxGeo(26, top - bottom, DECK_EDGE * 2 + 14), P.conc, ax + Math.sign(ax) * 6, (top + bottom) / 2, 0, { tint: CONCRETE, cast: false, uv: 8 });
  });
  [0, 1].forEach((k) => {
    const s = k ? 1 : -1;
    for (let x = anchors[k] + s * 26; s > 0 ? x < ends[1] : x > ends[0]; x += s * 26) pier(x, 4, DECK_EDGE * 2 - 6);
  });

  // ---- Main cables: a parabola over the main span, a shallow sag over the side spans; hangers to the deck
  const top = TOWER - 0.5, half = (towers[1] - towers[0]) / 2;
  const mainY = (x) => SAG + (top - SAG) * (x / half) ** 2;
  const sideY = (t, ay) => top + (ay - top) * t - 18 * t * (1 - t);
  /** One smooth cable through pts [[x, y], ...] at depth z. */
  const cable = (pts, z, cast) => B.vis(cableGeo(pts, 0.36, cast ? 16 : 8), P.rope, 0, 0, z, { tint: 0xa8442e, cast, keepUV: true });
  /** A clamp round the cable at x with the hanger's two ropes under it, down to yBot. */
  const hanger = (x, y, slope, yBot, z) => {
    const fine = near(x), shade = { tint: 0x8f3a27, cast: fine };
    if (!fine) { B.vis(Assets.boxGeo(0.12, y - yBot, 0.12), M.paint, x, (y + yBot) / 2, z, shade); return; }
    B.vis(Assets.cylGeo(0.42, 0.42, 0.7, 16), P.steel, x, y, z, { rz: Math.atan(slope) - Math.PI / 2, tint: 0x8a3422, cast: false });
    [-0.22, 0.22].forEach((d) => B.vis(Assets.boxGeo(0.06, 0.9, 0.5), P.steel, x + d, y - 0.12, z, { tint: 0x7d2f20, cast: false }));
    [-0.15, 0.15].forEach((d) => B.vis(Assets.cylGeo(0.035, 0.035, +(y - yBot).toFixed(2), 6), P.rope, x + d, (y + yBot) / 2, z, shade));
  };
  [-1, 1].forEach((s) => {
    const z = s * (DECK_EDGE + 0.3);
    // Fine near the map (the cable runs right past it), coarse further out
    const run = (x0, x1, step) => { const p = []; for (let x = x0; x < x1 - 0.1; x += step) p.push([x, mainY(x)]); p.push([x1, mainY(x1)]); return p; };
    cable(run(towers[0], -72, 12), z, false); cable(run(-72, 72, 3), z, true); cable(run(72, towers[1], 12), z, false);
    [0, 1].forEach((k) => {
      const tx = towers[k], ax = anchors[k], ay = roadY(ax) + 4;
      cable(Array.from({ length: 13 }, (_, i) => [tx + (ax - tx) * i / 12, sideY(i / 12, ay)]).sort((p, q) => p[0] - q[0]), z, false);
      for (let t = 1 / 14; t < 0.97; t += 1 / 14) { const hx = tx + (ax - tx) * t; hanger(hx, sideY(t, ay), 0, roadY(hx), z); }
    });
    // Hangers every 9 m along the main span (broken over the gap)
    for (let x = towers[0] + 4.5; x < towers[1] - 2; x += 9) {
      const yTop = mainY(x), inGap = x > GAP[0] - 1 && x < GAP[1] + 1;
      const yBot = inGap ? yTop - 4 - Assets.hash(Math.round(x), s, 3) * 9 : 0.1;
      if (yTop - yBot > 0.3) hanger(x, yTop, (2 * (top - SAG) * x) / half ** 2, yBot, z);
      if (!inGap) B.vis(Assets.boxGeo(0.5, 0.5, 0.4), P.steel, x, 0.25, z, { tint: 0x6e2c1f, cast: false });
    }
    // Saddles on the tower tops and the cable bands where the cable meets the anchorages
    towers.forEach((tx) => B.vis(Assets.boxGeo(5, 1.6, 2.2), M.paint, tx, top + 0.3, s * (LEG_Z - 1.3), { tint: RED, cast: false }));
  });

  // ---- Along the deck beyond the play area: lamp posts, and the cars that never made it across
  for (let x = ends[0] + 10; x < ends[1] - 10; x += 30) {
    if ((x > -HALF_X - 4 && x < GAP[1] + 2)) continue;
    [-1, 1].forEach((s) => {
      const y = roadY(x);
      B.vis(Assets.cylGeo(0.1, 0.14, 8, 6), M.steel, x, y + 4, s * (DECK_EDGE - 4.6), { tint: 0x7d8288, cast: false });
      B.vis(Assets.boxGeo(0.3, 0.14, 1.4), M.deadLamp, x, y + 7.95, s * (DECK_EDGE - 5.3), { cast: false });
    });
  }
  const cars = [[-46, -8, 0.1], [-52, 5, -0.4], [-63, -15, 0.05], [-78, 11, 1.2], [-96, -3, 0.2], [-120, 17, -0.15], [96, -9, 0.3], [118, 6, -0.1], [150, -14, 0.05]];
  const carTints = [0x9a2f2a, 0xd8d4c8, 0x2f5a8a, 0x3a3f46, 0xc49a2c, 0x5a6b7a];
  cars.forEach(([x, z, ry], i) => {
    const y = roadY(x), tint = carTints[i % carTints.length], c = { ry: ry + Math.PI / 2, cast: false };
    B.vis(Assets.chamferBox(1.75, 0.65, 4.1, 0.12), M.paint, x, y + 0.62, z, { ...c, tint });
    B.vis(Assets.chamferBox(1.6, 0.5, 2.3, 0.1), M.dark, x + Math.sin(ry + Math.PI / 2) * 0.2, y + 1.18, z + Math.cos(ry + Math.PI / 2) * 0.2, c);
  });
}

/** A round cable swept through pts [[x, y], ...] (x rising), its texture running along it at a steady scale. */
function cableGeo(pts, r, sides) {
  const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], idx = [];
  let d = 0;
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
    if (i) d += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(x + nx * c * r, y + ny * c * r, s * r); nor.push(nx * c, ny * c, s); uv.push(j / sides, d / 1.6);
      if (i && j < sides) { const p = i * (sides + 1) + j, q = p - sides - 1; idx.push(q, q + 1, p, p, q + 1, p + 1); }
    }
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** The deck's torn edge at (x, y), the void toward dir, the road tilted by rz: snapped slabs of every length with their bars. */
function tornEdge(B, M, x, y, dir, rz = 0, z0 = -DECK_EDGE + 0.1, z1 = DECK_EDGE - 0.1) {
  const P = ponteMats(), { hash } = Assets, c = Math.cos(rz) * dir, s = Math.sin(rz) * dir;
  const at = (d, n) => [x + c * d - Math.sin(rz) * n, y + s * d + Math.cos(rz) * n];
  let z = z0, k = Math.round(x + y * 3);
  while (z < z1 - 0.3) {
    const w = Math.min(z1 - z, 0.9 + hash(k, 1, 23) * 1.7), len = 0.3 + hash(k, 2, 23) ** 2 * 2.2, droop = hash(k, 3, 23) * 0.3, zc = z + w / 2;
    B.vis(Assets.boxGeo(+len.toFixed(2), 0.28, +(w - 0.05).toFixed(2)), k % 3 ? P.road : P.broken, ...at(len / 2 - 0.05, -0.19 - (droop * len) / 2), zc, { rz: rz - dir * droop, cast: false });
    B.vis(slabPiece(k), P.broken, ...at(len, -0.24 - droop * len), zc, { rz: rz - dir * droop, ry: hash(k, 4, 23) * 0.8, sx: 0.5, sy: 0.75, sz: w * 0.55, tint: 0xa39a8c, cast: false, order: 'ZYX' });
    for (let j = 0; j < 3; j++) B.vis(bentFar(k + j), M.steel, ...at(len + 0.2, -0.2 - droop * len), z + ((j + 0.5) / 3) * w, { rz, ry: dir > 0 ? 0 : Math.PI, sx: 1.6, sy: 1.6, sz: 1.6, tint: 0x6b3d24, cast: false, order: 'ZYX' });
    z += w; k += 7;
  }
}

/** Truss lattice for the deck sides: one panel per 4 m (world UVs): chords, a post, a diagonal, riveted gussets. */
function trussMaterial() {
  const tex = Assets.canvasTex(256, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, '#191615'); g.addColorStop(0.5, '#332d2a'); g.addColorStop(1, '#231f1d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    const bar = (x0, y0, x1, y1, t) => [['#8d857e', t], ['#e6ddd4', t - 5], ['#c9c0b7', t * 0.35]].forEach(([c, l]) => { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); });
    bar(0, w, w, 0, 18);
    [0, w].forEach((k) => { bar(k, 0, k, w, 26); bar(0, k, w, k, 34); });
    ctx.fillStyle = '#ddd4cb'; ctx.strokeStyle = '#847b74'; ctx.lineWidth = 2;
    [[0, w], [w, 0], [0, 0], [w, w]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 38, 0, 7); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 30, y + Math.sin(a) * 30, 2, 0, 7); ctx.stroke(); }
    });
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.7, metalness: 0.3 });
  m.userData.uv = 4;
  m.envMapIntensity = 0.5;
  return m;
}
