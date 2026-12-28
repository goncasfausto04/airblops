/**
 * The Oriente map: every solid in layout.js drawn as a tinted block that blocks what it shows, the footbridge's stairs
 * and guards, the edges, and what is seen past them (the tracks, the rest of the station, the street, the Airbus office
 * and AURA). The blocks stand in for the art, which replaces them kind by kind (todo.md, section 7): the trees (tree.js),
 * the platforms (platform.js), the tracks (track.js), the trains (suburban.js, intercity.js, alfa.js, regional.js) and the
 * wagons (wagons.js) are done.
 *
 * Tints: orange = cover to crouch behind, blue = cover to stand behind, green = lifts.
 *
 * API: solids(B), edges(B), outside(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { AIRBUS, AURA, DECK, HX, HZ, PLAT, STATION, STREET, TREES, boxes } from './layout.js';
import { platform } from './platform.js';
import { farTree, tree } from './tree.js';

const LOOK = {
  low: { tint: 0xd08b45 }, board: { tint: 0x5b87b5 },
  trainfloor: { tint: 0x7f858a, map: false, surface: 'metal' }, trainwall: { tint: 0xe4e7ea, surface: 'metal' }, cab: { tint: 0xe4e7ea, surface: 'metal' },
  gear: { tint: 0x7d848a, surface: 'metal', map: false },
  seat: { tint: 0x6d7f98, surface: 'fabric' }, roof: { tint: 0xa3a9ae, map: false, surface: 'metal' }, evac: { surface: 'metal' },
  wagon: { surface: 'metal' }, wreck: { surface: 'metal' }, broken: {}, rubble: {}, room: { tint: 0xd6cfbf }, kiosk: { tint: 0xd6cfbf }, lift: { tint: 0x7fa596, surface: 'metal' },
  well: { tint: 0x59636c }, bridge: { tint: 0x8f969c, map: false, surface: 'metal' }, edge: { tint: 0x8b867d },
};
/** Solids drawn elsewhere, as are the two trains to run through: alfa.js, wagons.js, regional.js. */
const DRAWN = ['evac', 'wagon', 'wreck', 'broken', 'rubble'];
const RAIL = 1.15;        // the footbridge's guards
const MESH = 3.4;         // the top of the mesh over the low walls
const POST = 0x5c6268;

/** See-through wire mesh, 10 cm to a square: it stops people, not bullets. (An even film over the view greyed the office.) */
let wire = null;
function mesh() {
  if (wire) return wire;
  const map = Assets.canvasTex(256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(98,106,112,0.9)';
    for (let i = 0; i < 5; i++) { ctx.fillRect((i * w) / 5, 0, 2, h); ctx.fillRect(0, (i * h) / 5, w, 2); }
  });
  wire = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  wire.userData.uv = 0.5;
  return wire;
}

/** The roof's edge beams a tree brings: two of its own, and those along the roof's own edge. */
const beams = (x, z) => ['+x', '+z', ...(z === STATION.rows[0] ? ['-z'] : []), ...(x < TREES - STATION.x ? ['-x'] : [])];

const middle = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];

export function* solids(B) {
  const M = B.mats;
  let n = 0;
  for (const b of boxes) {
    if (b.kind === 'platform') platform(B, b);
    else if (b.kind === 'tree') {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      B.collider(x, (b.y0 + b.y1) / 2, z, b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, 0, { surface: 'metal' });
      tree(B, x, z, beams(x, z));
    } else if (b.kind === 'stair') {
      // up from the end nearer its own platform's lift side to the bridge, so each half's climbs towards x = 0
      const from = Math.abs(b.x0) > Math.abs(b.x1) ? b.x0 : b.x1, steps = 14;
      B.stairs(from, (b.z0 + b.z1) / 2, -Math.sign(from), 0, b.z1 - b.z0, b.y1 - b.y0, steps, (b.x1 - b.x0) / steps, POST, [1, 1], b.y0);
    } else if (b.kind === 'pane') B.pane(...middle(b));
    else if (b.train || DRAWN.includes(b.kind)) B.collider(...middle(b), 0, LOOK[b.kind]);
    else B.boxMM(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, M.concPlain, LOOK[b.kind]);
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
  B.vis(Assets.boxGeo(0.08, 0.08, HZ * 2 + 0.08), M.steel, HX + 0.2, MESH + 0.04, 0, steel);
  B.vis(Assets.boxGeo(HX * 2, 0.08, 0.08), M.steel, 0, MESH + 0.04, -HZ - 0.2, steel);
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
  // The station's viaduct (track.js lays the ballast on it), the street below
  B.vis(Assets.boxGeo(L * 2, -STREET - 0.1, 79.8), M.concPlain, 0, STREET / 2 - 0.05, 6, { ...far, tint: 0xa9a59c });
  B.vis(B.plane(900, 900), M.concrete, 0, STREET, 0, { ...far, tint: 0x9b9c9b });
  // The platforms and the roof go on past both ends, and there is a fourth platform behind the shut train. The sun
  // comes from +x and +z, so the first trees on those sides throw their shadow into the map and are whole ones
  for (const z of STATION.rows) {
    const on = (x0, x1) => platform(B, { x0, x1, y0: 0, y1: PLAT, z0: z - STATION.wide / 2, z1: z + STATION.wide / 2 }, true);
    if (z > HZ) on(-STATION.x, STATION.x); else { on(HX + 0.4, STATION.x); on(-STATION.x, -HX - 0.4); }
    for (let x = TREES / 2 - STATION.x; x < STATION.x; x += TREES) {
      if (z < HZ && Math.abs(x) < HX) continue;
      (x > -HX && x < HX + TREES ? tree : farTree)(B, x, z, beams(x, z));
    }
  }
  // The office and AURA, one block per storey in two greys so their height can be counted
  for (const [{ storey, parts }, a, b] of [[AIRBUS, 0xb08c62, 0x86a7a5], [AURA, 0x8c4a38, 0xa8604b]]) {
    for (const p of parts) for (let i = 0; i < p.storeys; i++) prism(B, p.outline, STREET + i * storey, storey, i % 2 ? b : a);
  }
}
