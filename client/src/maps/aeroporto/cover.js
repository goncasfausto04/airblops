/**
 * Cover on the open parts of the apron, so nobody crosses more than about 8 m of bare concrete: stacked concrete
 * blocks, the army's gabion walls, shipping containers and loaded pallets. Few and solid on purpose: about half are
 * chest-high (shoot over them), half are taller than a player (break the long sightlines).
 *
 * Spawns, patrol points, the routes' ends, the zombies' entries, crate spots and perk machines, and the menus' camera
 * spots (x -1..10, z 15..24) stay clear: check a new piece against gameplay.js and zombies/places/aeroporto.js, then run
 * tools/world/routes.mjs and slice.mjs.
 *
 * API: cover(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { buildingMats } from './building-parts.js';
import { solidShade } from './ground-shadows.js';
import { container, hesco, militaryMats } from './military.js';

const LOW = 1.25, TALL = 2.1;   // gabion walls' heights
const BLOCK = { l: 1.2, h: 0.64, w: 0.8 };
const E = Math.PI / 2;

export function cover(B, M) {
  // Along the terminal
  container(B, M, -23, 0, -27.2, 0, 1);
  wall(B, -8, -27.6, -4, -27.6, LOW);
  blocks(B, -7.5, -21.2, 0, [3, 2, 3]);
  blocks(B, 16.5, -24.4, E, [2, 3, 3]);
  stack(B, 24, -28.2, 0.06);
  // East of the jet bridge
  container(B, M, 31.5, 0, -18.6, 0.04, 0);
  wall(B, 30.2, -13, 30.2, -9, TALL);
  wall(B, 13.2, -5.2, 16.6, -5.2, LOW);
  // Round the A350's nose and the helicopter
  container(B, M, 32, 0, 8.8, E, 2);
  blocks(B, 29.5, 15.5, 0, [2, 2, 3]);
  // Round its tail
  blocks(B, -21.5, -14.5, 0, [2, 2, 3]);
  B.props.pallet(-25, -4.2, 0.1, 1.15);
  wall(B, -27.8, 4.5, -24.4, 4.5, LOW);
  // Between the tail and the service road
  blocks(B, -27.6, 11.4, E, [3, 2, 2]);
  container(B, M, -14.5, 0, 14.8, -0.05, 0);
  wall(B, -6.8, 12.2, -6.8, 16, TALL);
  // Along the service road
  wall(B, -4, 26.2, 0, 26.2, LOW);
  stack(B, 16.5, 29.5, -0.05);
  blocks(B, 34.6, 28.2, E, [2, 3, 2]);
}

const wall = (B, x0, z0, x1, z1, h) => hesco(B, militaryMats(), x0, z0, x1, z1, h);

/** Two loaded pallets, one on the other (about 2 m). */
function stack(B, x, z, ry) {
  const f = B.frame(x, z, ry), { alu, fabric, net } = B.mats;
  solidShade(f, 0, 0, 3, 2.4);
  [0, 1].forEach((i) => {
    const y = i * 1.0, w = 2.8 - i * 0.16, d = 2.2 - i * 0.16;
    f.box(0, y + 0.06, 0, w + 0.2, 0.12, d + 0.2, alu, { surface: 'metal', noCol: true });
    f.box(0, y + 0.56, 0, w, 0.88, d, fabric, { tint: i ? 0x7d7a62 : 0x8d7b5e, surface: 'fabric', bevel: 0.08, noCol: true });
    f.vis(Assets.boxGeo(w + 0.06, 0.895, d + 0.06), net, 0, y + 0.5725, 0, { cast: false, uv: 0.6 });   // (5 mm over the pallet)
  });
  f.col(0, 1.0, 0, 2.9, 2.0, 2.3, { surface: 'fabric' });
}

/** A row of concrete block columns along local X, each `rows[i]` blocks high (2: chest-high, 3: over a player's head). */
function blocks(B, x, z, ry, rows) {
  const f = B.frame(x, z, ry), { l, h, w } = BLOCK;
  solidShade(f, 0, 0, rows.length * l, w);
  rows.forEach((n, i) => {
    const lx = (i - (rows.length - 1) / 2) * l;
    for (let k = 0; k < n; k++) {
      const s = Assets.hash(i + k * 7, Math.round(x), Math.round(z));
      f.vis(Assets.chamferBox(l - 0.012, h - 0.008, w, 0.03), buildingMats().plain, lx, (k + 0.5) * h, 0, { tint: new THREE.Color(0xa8a59c).multiplyScalar(0.86 + s * 0.2) });
    }
    f.col(lx, n * h / 2, 0, l, n * h, w, { surface: 'concrete' });
  });
}
