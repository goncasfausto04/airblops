/**
 * The Oriente map as plain shapes: every solid in layout.js drawn as a tinted block that blocks what it shows, the
 * footbridge's stairs and guards, the edges, and what is seen past them (the tracks, the street, the Airbus office and
 * AURA). It stands in for the art, which replaces it kind by kind (todo.md, section 7).
 *
 * Tints: orange = cover to crouch behind, blue = cover to stand behind, red = wagons, white = trains, green = lifts.
 *
 * API: solids(B), edges(B), outside(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { AIRBUS, AURA, DECK, HX, HZ, PLAT, ROOF, STREET, TREES, boxes } from './layout.js';

const LOOK = {
  platform: { tint: 0xc4c0b6, map: false }, low: { tint: 0xd08b45 }, board: { tint: 0x5b87b5 },
  trainfloor: { tint: 0x7f858a, map: false, surface: 'metal' }, trainwall: { tint: 0xe4e7ea, surface: 'metal' }, cab: { tint: 0xe4e7ea, surface: 'metal' },
  seat: { tint: 0x6d7f98, surface: 'fabric' }, roof: { tint: 0xa3a9ae, map: false, surface: 'metal' }, evac: { tint: 0xc3c9ce, surface: 'metal' },
  wagon: { tint: 0xa4584a, surface: 'metal' }, room: { tint: 0xd6cfbf }, kiosk: { tint: 0xd6cfbf }, lift: { tint: 0x7fa596, surface: 'metal' },
  well: { tint: 0x59636c }, tree: { tint: 0xf0f1f2, surface: 'metal' }, bridge: { tint: 0x8f969c, map: false, surface: 'metal' }, edge: { tint: 0x8b867d },
};
const RAIL = 1.15;        // the footbridge's guards
const MESH = 3.4;         // the top of the mesh over the low walls
const POST = 0x5c6268;

/** See-through wire mesh, for now a pale film: it stops people, not bullets. */
let film = null;
const mesh = () => (film ||= new THREE.MeshBasicMaterial({ color: 0xb9c4cc, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));

export function* solids(B) {
  const M = B.mats;
  let n = 0;
  for (const b of boxes) {
    if (b.kind === 'stair') {
      // up from the end nearer its own platform's lift side to the bridge, so each half's climbs towards x = 0
      const from = Math.abs(b.x0) > Math.abs(b.x1) ? b.x0 : b.x1, steps = 14;
      B.stairs(from, (b.z0 + b.z1) / 2, -Math.sign(from), 0, b.z1 - b.z0, b.y1 - b.y0, steps, (b.x1 - b.x0) / steps, POST, [1, 1], b.y0);
    } else B.boxMM(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, M.concPlain, LOOK[b.kind]);
    if (++n % 40 === 0) yield;
  }
  // The footbridge's guards, open where the two stairs land
  const { x1: bx, z1: bz } = boxes.find((b) => b.kind === 'bridge'), y = DECK + RAIL / 2;
  for (const s of [1, -1]) {
    const stair = boxes.find((b) => b.kind === 'stair' && Math.sign(b.x0 + b.x1) === s), open = [stair.z0, stair.z1];
    const runs = [[-bz, open[0]], [open[1], bz]].filter(([a, b]) => b - a > 0.05);
    for (const [a, b] of runs) guard(B, s * (bx - 0.04), y, (a + b) / 2, 0.06, b - a);
    guard(B, 0, y, s * (bz - 0.04), bx * 2 - 0.2, 0.06);
  }
}

/** A guard rail on the footbridge: mesh between a top rail and posts. */
function guard(B, x, y, z, sx, sz) {
  const M = B.mats, long = Math.max(sx, sz), alongZ = sz > sx, steel = { tint: POST };
  B.vis(Assets.boxGeo(alongZ ? 0.02 : sx, RAIL - 0.08, alongZ ? sz : 0.02), mesh(), x, y - 0.02, z);
  B.vis(Assets.boxGeo(alongZ ? 0.06 : sx, 0.06, alongZ ? sz : 0.06), M.steel, x, y + RAIL / 2 - 0.03, z, steel);
  const n = Math.max(1, Math.round(long / 2.2));
  for (let i = 0; i <= n; i++) {
    const d = (i / n - 0.5) * (long - 0.05);
    B.vis(Assets.boxGeo(0.05, RAIL - 0.06, 0.05), M.steel, x + (alongZ ? 0 : d), y - 0.03, z + (alongZ ? d : 0), steel);
  }
  B.collider(x, y, z, sx, RAIL, sz, 0, { shot: false, surface: 'metal', map: false });
}

export function edges(B) {
  const M = B.mats, steel = { tint: POST, cast: false }, h = MESH - 1.2, y = 1.2 + h / 2;
  // Mesh over the two low walls: the Airbus office is seen through the one at x = 34
  B.vis(Assets.boxGeo(0.02, h, HZ * 2), mesh(), HX + 0.2, y, 0);
  B.vis(Assets.boxGeo(HX * 2, h, 0.02), mesh(), 0, y, -HZ - 0.2);
  for (let z = -HZ; z <= HZ; z += HZ / 5) B.vis(Assets.boxGeo(0.08, h, 0.08), M.steel, HX + 0.2, y, z, steel);
  for (let x = -HX; x < HX; x += HX / 7) B.vis(Assets.boxGeo(0.08, h, 0.08), M.steel, x, y, -HZ - 0.2, steel);
  // Nobody leaves the play area, whatever they climb; bullets do. The south one fills the space behind the shut train
  const out = { map: false, shot: false }, evac = boxes.find((b) => b.kind === 'evac');
  B.collider(0, 6, -HZ - 0.5, HX * 2 + 4, 12, 1, 0, out);
  B.collider(0, 6, evac.z0 + 2.5, HX * 2 + 4, 12, 4.8, 0, out);
  for (const s of [-1, 1]) B.collider(s * (HX + 0.5), 6, 0, 1, 12, HZ * 2 + 4, 0, out);
}

/** A block with the given outline ([x, z] corners) from y0 up. */
function prism(B, outline, y0, h, tint) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  B.vis(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }), B.mats.concPlain, 0, y0, 0, { rx: -Math.PI / 2, tint, cast: false, ao: false });
}

export function outside(B) {
  const M = B.mats, far = { cast: false, ao: false }, L = 130;
  // The tracks: one sheet of ballast on the station's viaduct, the street below
  B.vis(B.plane(L * 2, 80), M.concrete, 0, 0, 6, { tint: 0x85807a, cast: false });
  B.vis(Assets.boxGeo(L * 2, -STREET - 0.1, 79.8), M.concPlain, 0, STREET / 2 - 0.05, 6, { ...far, tint: 0xa9a59c });
  B.vis(B.plane(900, 900), M.concrete, 0, STREET, 0, { ...far, tint: 0x9b9c9b });
  // The platforms and their trees go on past both ends, and there is a fourth platform behind the shut train
  const on = (x0, x1, z0, z1) => B.vis(Assets.boxGeo(x1 - x0, PLAT, z1 - z0), M.concPlain, (x0 + x1) / 2, PLAT / 2, (z0 + z1) / 2, { ...far, tint: LOOK.platform.tint });
  for (const [z0, z1] of [[-21.25, -12.75], [-4.25, 4.25], [12.75, 21.25]]) { on(HX + 0.4, 100, z0, z1); on(-100, -HX - 0.4, z0, z1); }
  on(-100, 100, 26.2, 34);
  for (const z of [-TREES, 0, TREES, TREES * 2 - 4]) for (const k of [-3.5, -2.5, 2.5, 3.5]) {
    B.vis(Assets.boxGeo(1.2, 16 - PLAT, 1.2), M.concPlain, k * TREES, (16 + PLAT) / 2, z, { ...far, tint: LOOK.tree.tint });
  }
  B.vis(Assets.boxGeo(HX * 2, ROOF - 0.2, 0.3), M.concPlain, 0, ROOF / 2, 25.3, { ...far, tint: LOOK.evac.tint });
  // The office and AURA, one block per storey in two greys so their height can be counted
  for (const [{ storey, parts }, a, b] of [[AIRBUS, 0xb08c62, 0x86a7a5], [AURA, 0x8c4a38, 0xa8604b]]) {
    for (const p of parts) for (let i = 0; i < p.storeys; i++) prism(B, p.outline, STREET + i * storey, storey, i % 2 ? b : a);
  }
}
