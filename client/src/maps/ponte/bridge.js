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
 * from GAP[0] to GAP[1] it is gone, a section hanging from each torn edge,
 * another lying in the river, and the hangers over the gap dangle.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { GEO, SEABED, WATER_Y, groundAt } from './geo.js';
import { HALF_X } from './layout.js';
import { DECK_EDGE } from './site.js';

const RED = 0xa2402a, CONCRETE = 0x9a938a;
const DEPTH = 6.5;                         // truss depth below the road
const TOWER = 78;                          // tower tops above the deck (190 m above the river, 120 above the deck, x VS, a little taller)
const LEG_Z = DECK_EDGE + 2.6;             // tower legs either side of the deck
const SAG = 2.6;                           // the main cables' lowest point above the deck (mid-span, by the play area)
/** The fallen part of the deck (x range), just behind the Bravo barricade. */
export const GAP = [HALF_X + 2.8, HALF_X + 40];

export function bridge(B, M) {
  const b = GEO.bridge, truss = trussMaterial();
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
    B.vis(Assets.boxGeo(len, 0.3, DECK_EDGE * 2), M.asphalt, cx, cy - 0.15, 0, c);
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len, DEPTH, 0.5), truss, cx, cy - 0.3 - DEPTH / 2, s * DECK_EDGE, o(cx, c)));
    B.vis(Assets.boxGeo(len, 0.4, DECK_EDGE * 2 - 0.5), M.paint, cx, cy - DEPTH + 0.2, 0, { ...c, tint: 0x5a3229 });
    B.vis(Assets.boxGeo(len, 0.04, 0.3), M.whiteLine, cx, cy + 0.01, 0, c);
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len, 0.04, 0.2), M.whiteLine, cx, cy + 0.01, s * 23.2, c));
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
  tornEdge(B, M, GAP[0], 1);
  tornEdge(B, M, GAP[1], -1);

  // ---- The fallen section: a piece hanging from each edge, another in the river
  const hang = (x, len, a) => {
    const cx = x + (len / 2) * Math.cos(a), cy = (len / 2) * Math.sin(a), c = { rz: a, cast: false };
    B.vis(Assets.boxGeo(len, 0.3, DECK_EDGE * 2), M.asphalt, cx, cy, 0, c);
    // (a little inboard: turned about Z, its sides stay in the deck truss's planes and flickered where they cross)
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len, DEPTH, 0.5), truss, cx + Math.sin(a) * (DEPTH / 2), cy - Math.cos(a) * (DEPTH / 2), s * (DECK_EDGE - 0.06), { ...c, tint: RED }));
  };
  hang(GAP[0], 16, -1.18);
  hang(GAP[1], 12, Math.PI + 1.28);
  B.vis(Assets.boxGeo(24, DEPTH, DECK_EDGE * 2 - 4), truss, (GAP[0] + GAP[1]) / 2 + 3, WATER_Y - 1.2, 6, { rz: 0.16, ry: 0.35, tint: 0x6f2f22, cast: false });

  // ---- Towers: concrete pier in the river, two legs, portal beams above the deck, X-bracing below it
  towers.forEach((tx) => {
    const base = SEABED, pierTop = WATER_Y + 3;
    B.vis(Assets.boxGeo(14, pierTop - base, LEG_Z * 2 + 10), M.concPlain, tx, (pierTop + base) / 2, 0, { tint: CONCRETE, cast: false });
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(4, TOWER - pierTop, 3.4), M.paint, tx, (TOWER + pierTop) / 2, s * LEG_Z, o(tx)));
    [[TOWER - 1.8, 3.6, 4.4], [TOWER * 0.55, 2.8, 3.2], [-DEPTH - 2, 3, 3.6]].forEach(([y, h, t]) => B.vis(Assets.boxGeo(t, h, LEG_Z * 2 + 3.4), M.paint, tx, y, 0, o(tx)));
    [[-1, 1], [1, -1]].forEach(([a, c]) => {
      const z0 = a * LEG_Z, z1 = c * LEG_Z, y0 = pierTop, y1 = -DEPTH - 3.5;
      B.vis(Assets.boxGeo(1.4, 1.4, Math.hypot(z1 - z0, y1 - y0)), M.paint, tx, (y0 + y1) / 2, (z0 + z1) / 2, o(tx, { rx: Math.atan2(-(y1 - y0), z1 - z0) }));
    });
  });

  // ---- Anchorages and viaduct piers, standing on the ground (or the river bed) under the deck
  const pier = (x, w, d) => {
    const g = Math.max(SEABED, groundAt(x, 0)) - 1, top = roadY(x) - DEPTH;
    if (g < top - 0.5) B.vis(Assets.boxGeo(w, top - g, d), M.concPlain, x, (top + g) / 2, 0, { tint: CONCRETE, cast: false });
  };
  anchors.forEach((ax) => {
    pier(ax, 18, DECK_EDGE * 2 + 12);
    const bottom = Math.min(0, groundAt(ax, 0)) - 6, top = 8;
    B.vis(Assets.boxGeo(26, top - bottom, DECK_EDGE * 2 + 14), M.concPlain, ax + Math.sign(ax) * 6, (top + bottom) / 2, 0, { tint: CONCRETE, cast: false });
  });
  [0, 1].forEach((k) => {
    const s = k ? 1 : -1;
    for (let x = anchors[k] + s * 26; s > 0 ? x < ends[1] : x > ends[0]; x += s * 26) pier(x, 4, DECK_EDGE * 2 - 6);
  });

  // ---- Main cables: a parabola over the main span, a shallow sag over the side spans; hangers to the deck
  const top = TOWER - 0.5, half = (towers[1] - towers[0]) / 2;
  const mainY = (x) => SAG + (top - SAG) * (x / half) ** 2;
  const sideY = (t, ay) => top + (ay - top) * t - 18 * t * (1 - t);
  const cable = (x0, y0, x1, y1, z) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    B.vis(Assets.cylGeo(0.36, 0.36, len, 10), M.paint, (x0 + x1) / 2, (y0 + y1) / 2, z, o((x0 + x1) / 2, { rz: Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2, tint: 0x9c3d28 }));
  };
  [-1, 1].forEach((s) => {
    const z = s * (DECK_EDGE + 0.3);
    // Fine segments near the map (the cable runs right past it), coarse further out
    const xs = [];
    for (let x = towers[0]; x < towers[1]; x += Math.abs(x) < 80 ? 4 : 16) xs.push(x);
    xs.push(towers[1]);
    for (let i = 0; i < xs.length - 1; i++) cable(xs[i], mainY(xs[i]), xs[i + 1], mainY(xs[i + 1]), z);
    [0, 1].forEach((k) => {
      const tx = towers[k], ax = anchors[k], ay = roadY(ax) + 4;
      for (let i = 0; i < 10; i++) cable(tx + (ax - tx) * i / 10, sideY(i / 10, ay), tx + (ax - tx) * (i + 1) / 10, sideY((i + 1) / 10, ay), z);
      for (let t = 1 / 14; t < 0.97; t += 1 / 14) {
        const hx = tx + (ax - tx) * t, y = sideY(t, ay);
        B.vis(Assets.boxGeo(0.12, y - roadY(hx), 0.12), M.paint, hx, (y + roadY(hx)) / 2, z, { tint: 0x8f3a27, cast: false });
      }
    });
    // Hangers every 9 m along the main span (broken over the gap)
    for (let x = towers[0] + 4.5; x < towers[1] - 2; x += 9) {
      const yTop = mainY(x), inGap = x > GAP[0] - 1 && x < GAP[1] + 1;
      const yBot = inGap ? yTop - 4 - Assets.hash(Math.round(x), s, 3) * 9 : 0.1;
      if (yTop - yBot > 0.3) B.vis(Assets.boxGeo(0.12, yTop - yBot, 0.12), M.paint, x, (yTop + yBot) / 2, z, { tint: 0x8f3a27, cast: near(x) });
      if (!inGap) B.vis(Assets.boxGeo(0.4, 0.5, 0.4), M.paint, x, 0.25, z, { tint: 0x6e2c1f, cast: false });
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

/** The deck's torn edge at x (the void is toward dir): ragged slab ends and bent rebar. */
function tornEdge(B, M, x, dir) {
  for (let z = -DECK_EDGE + 1.5; z < DECK_EDGE; z += 2.8) {
    const k = Math.round(z * 3), len = 0.6 + Assets.hash(k, 1, 23) * 1.6, droop = Assets.hash(k, 2, 23) * 0.5;
    B.vis(Assets.boxGeo(len, 0.3, 2.6), M.concPlain, x + dir * len / 2, -0.2 - droop * 0.4, z, { rz: -dir * droop, tint: 0x6d6862, cast: false });
    for (let r = 0; r < 3; r++) B.vis(Assets.cylGeo(0.02, 0.02, 1.4, 4), M.steel, x + dir * (len + 0.5), -0.3 - r * 0.15, z - 0.8 + r * 0.8, { rz: dir * (1.0 + Assets.hash(k, r + 3, 23) * 0.6), tint: 0x6b3d24, cast: false });
  }
}

/** Truss lattice for the deck sides: one panel per 4 m (world UVs), tinted per placement. */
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
