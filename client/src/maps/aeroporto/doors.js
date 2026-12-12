/**
 * The A350's eight doors. Each is a panel cut from the hull's own loft (so it has the skin's curve and
 * paint), with a lining, its edges, a window, the handle and the slide's bustle inside. The open ones
 * (OPEN_DOORS) stand forward of their doorway and just off the skin, as Airbus doors swing, on their
 * hinge arm; the closed ones show only their inside, set in the cabin's lining (outside they are painted
 * on the skin, livery.js). Visual only: the hull's colliders leave the open doorways free (a350.js).
 *
 * API: doors(B, M), doorSeal(key, x, side, zOut, y0, y1) (a bellows' side, its inner edge on the skin)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, holeReveals, resampleStations } from '../../world/aircraft.js';
import { dimAtNight } from './cabin-materials.js';
import { F, HULL, INSET, TS, doorRect, halfAt, liningHalf } from './hull.js';
import { AC, OPEN_DOORS } from './layout.js';
import { airframeMaterials } from './livery.js';

const DW = AC.doorW, LENGTH = AC.nose - AC.tail, THICK = 0.13;
/** How far forward each open door stands: clear of the jet bridge's cab (1), the catering box (2), the stairs. */
const SWING = [2.62, 2.1, 1.6, 1.6];

let lining = null;
export function doors(B, M) {
  const m = airframeMaterials();
  // (lit by its own glow, as the cabin is)
  if (!lining) lining = dimAtNight(new THREE.MeshStandardMaterial({ color: 0xb4b3ae, emissive: 0x55544f, roughness: 0.6, side: THREE.BackSide }));
  AC.doors.forEach((xd, i) => [-1, 1].forEach((side) => {
    const open = OPEN_DOORS.some(([k, s]) => k === i && s === side);
    if (open) {
      // The sill: a metal threshold over the hole's bottom edge
      B.vis(Assets.boxGeo(DW, 0.03, INSET + 0.12), M.alu, xd, F - 0.01, side * (halfAt(xd, F) - INSET / 2 + 0.02), { cast: false });
      const xo = xd + SWING[i], dz = halfAt(xo, F + 1) - halfAt(xd, F + 1) + THICK + 0.12;
      panel(B, M, m, i, side, SWING[i], dz, true);
      // The hinge arm, from the skin to the panel's rear edge
      [0.75, 1.35].forEach((y) => B.vis(Assets.boxGeo(0.34, 0.07, 0.2), M.steel, xo - DW / 2 + 0.22, F + y, side * (halfAt(xo, F + y) + 0.05), { tint: 0x8a9097 }));
    } else panel(B, M, m, i, side, 0, 0, false);
  }));
}

function panel(B, M, m, i, side, dx, dz, open) {
  const r = doorRect(i), full = Math.PI * 2, gap = 0.012;
  const x0 = r.x0 + gap, x1 = r.x1 - gap, ta = r.t0 + gap / 3, tb = r.t1 - (open ? gap : 0.03) / 3;
  const st = resampleStations(HULL, [x0, x1]).filter(([x]) => x > x0 - 1e-3 && x < x1 + 1e-3);
  const inside = [ta, ...TS.filter((t) => t > ta + 1e-3 && t < tb - 1e-3), tb];
  const ts = side > 0 ? inside : inside.map((t) => full - t).reverse();
  const hole = [{ x0, x1, t0: ts[0], t1: ts[ts.length - 1] }], xs = st.map(([x]) => x);
  // Closed, the inner face stands 3 cm proud of the cabin's lining
  const inset = open ? THICK : INSET + 0.03, at = { cast: false, ao: false };
  if (open) {
    B.vis(fuselageLoft(st, { ts, x0: AC.tail, length: LENGTH }), m.skin, dx, 0, side * dz, { keepUV: true });
    B.vis(holeReveals(st, hole, THICK, xs, ts), m.reveal, dx, 0, side * dz, at);
  } else {
    B.vis(holeReveals(st.map(([x, w, h, c]) => [x, w - INSET + 0.02, h - INSET + 0.02, c]), hole, 0.05, xs, ts), m.reveal, 0, 0, 0, at);
  }
  B.vis(fuselageLoft(st, { ts, inset }), lining, dx, 0, side * dz, at);
  // Inside: the window, the handle in its recess with the lever across it, the slide's bustle, a placard
  const x = AC.doors[i] + dx, face = (y) => side * (halfAt(AC.doors[i], F + y) - inset + dz);
  const tilt = (y) => side * Math.atan2(halfAt(AC.doors[i], F + y + 0.1) - halfAt(AC.doors[i], F + y - 0.1), 0.2);
  const put = (g, mat, px, y, off, o = {}) => B.vis(g, mat, x + px, F + y, face(y) - side * off, { rx: tilt(y), ...at, ...o });
  put(Assets.chamferBox(0.3, 0.38, 0.03, 0.012), M.paint, 0, 1.5, 0.012, { tint: 0xd9d8d3 });
  put(Assets.chamferBox(0.19, 0.27, 0.03, 0.012), M.dark, 0, 1.5, 0.02, { tint: 0x2a3138 });
  put(Assets.chamferBox(0.62, 0.2, 0.03, 0.012), M.paint, 0, 1.1, 0.012, { tint: 0x9da1a5 });
  put(Assets.chamferBox(0.46, 0.06, 0.05, 0.015), M.paint, -0.02, 1.1, 0.05, { tint: 0xc23a2e });
  put(Assets.chamferBox(1.02, 0.62, 0.14, 0.05), M.paint, 0, 0.5, 0.05, { tint: 0xcfcdc6 });
  put(Assets.boxGeo(0.34, 0.09, 0.02), M.paint, 0, 0.62, 0.125, { tint: 0xc23a2e });
  put(Assets.boxGeo(0.07, 0.34, 0.05), M.steel, DW / 2 - 0.16, 1.25, 0.03, { tint: 0xb9bec4 });   // the assist handle
}

/**
 * One side of a bellows between a vehicle and the skin, as a slab 1 m thick along x (scale it with sx),
 * centred on 0: its outer edge at |z| zOut, its inner one following the skin 5 cm inside it (the wall is
 * 14 cm thick). Straight boxes came through the lining above and below the hull's widest height.
 */
export function doorSeal(key, x, side, zOut, y0, y1) {
  const pts = [], n = 10;
  for (let k = 0; k <= n; k++) { const y = y0 + ((y1 - y0) * k) / n; pts.push([side * Math.max(halfAt(x, y) - 0.05, liningHalf(x, y) + 0.02), y]); }
  pts.push([side * zOut, y1], [side * zOut, y0]);
  return Assets.profileGeo(key, pts, 1, 0);
}
