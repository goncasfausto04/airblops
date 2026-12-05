/**
 * The two mirrored two-storey ops buildings (team bases).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { OPS } from './layout.js';

/**
 * Two-storey line-ops building. s = -1 (Alpha, west) or +1 (Bravo, east).
 * Local depth d runs from the front facade (d = 0, facing mid) to the back (d = OPS.depth = 11):
 * world x = s * (OPS.front + d). The layout is identical for both teams (mirrored).
 */
export function opsBuilding(B, M, s) {
  const X = (d) => s * (OPS.front + d);
  const xRange = (d0, d1) => [Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1))];
  const F = OPS.floor, H = OPS.height, Z = OPS.halfZ, T = 0.3;
  const team = s < 0 ? 0x2f7fe0 : 0xd24343;
  const wallStyle = { height: H, thickness: T, mat: M.corr, tint: 0xe6e1d7, surface: 'metal' };
  /** Axis-aligned block from depth & z ranges. */
  const blk = (d0, d1, y0, y1, z0, z1, mat, o) => { const [x0, x1] = xRange(d0, d1); B.boxMM(x0, y0, z0, x1, y1, z1, mat, o); };
  /** Opening on a side wall given in depth units. */
  const sideOpening = (d0, d1, y0, y1, glass = false) => { const [a, b] = xRange(d0, d1); return { a, b, y0, y1, glass }; };

  // Front facade: two windows + roll-up door below, long observation window above
  B.wall(Object.assign({ axis: 'z', at: X(T / 2), from: -Z, to: Z, openings: [
    { a: -5.6, b: -3.4, y0: 1.0, y1: 2.3, glass: true },
    { a: -2.2, b: 2.2, y0: 0, y1: 2.9 },
    { a: 3.4, b: 5.6, y0: 1.0, y1: 2.3, glass: true },
    { a: -4.5, b: 4.5, y0: F + 1.0, y1: F + 2.4, glass: true }
  ] }, wallStyle));
  // Back facade: door below (spawn exit), window above
  B.wall(Object.assign({ axis: 'z', at: X(11 - T / 2), from: -Z, to: Z, openings: [
    { a: -0.9, b: 0.9, y0: 0, y1: 2.3 },
    { a: -2.0, b: 2.0, y0: F + 1.0, y1: F + 2.2, glass: true }
  ] }, wallStyle));
  // North side: door near the front (the stairs run along this wall inside), window above the stairs
  const [x0, x1] = xRange(0, 11);
  B.wall(Object.assign({ axis: 'x', at: -Z + T / 2, from: x0, to: x1, openings: [
    sideOpening(1.0, 2.6, 0, 2.3), sideOpening(3.5, 8.0, F + 1.0, F + 2.2, true)
  ] }, wallStyle));
  // South side: window + rear door below, window above
  B.wall(Object.assign({ axis: 'x', at: Z - T / 2, from: x0, to: x1, openings: [
    sideOpening(2.0, 6.5, 1.0, 2.3, true), sideOpening(8.5, 10.1, 0, 2.3), sideOpening(3.0, 8.0, F + 1.0, F + 2.2, true)
  ] }, wallStyle));

  // Floors and roof. The upper floor leaves a stairwell gap along the north wall (depth 3..9).
  const slab = { tint: 0x8a929c, surface: 'concrete' };
  blk(0, 11, 0.005, 0.03, -Z, Z, M.concPlain, { noCol: true, cast: false, tint: 0x9aa3ad });
  blk(0, 11, F - 0.2, F, -Z + 1.8, Z, M.panel, slab);
  blk(0, 3, F - 0.2, F, -Z, -Z + 1.8, M.panel, slab);
  blk(9, 11, F - 0.2, F, -Z, -Z + 1.8, M.panel, slab);
  blk(-0.2, 11.2, H, H + 0.3, -Z - 0.2, Z + 0.2, M.concPlain, { surface: 'concrete' });
  // Team-coloured parapet so each side is recognisable from across the map
  blk(-0.2, 11.2, H + 0.3, H + 0.9, -Z - 0.2, -Z + 0.1, M.panel, { tint: team });
  blk(-0.2, 11.2, H + 0.3, H + 0.9, Z - 0.1, Z + 0.2, M.panel, { tint: team });
  blk(-0.2, 0.1, H + 0.3, H + 0.9, -Z, Z, M.panel, { tint: team });
  B.vis(Assets.boxGeo(0.06, 0.5, Z * 2 + 0.4), M.paint, X(-0.05), F - 0.1, 0, { tint: team });

  // Signage and the rolled-up door drum
  const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: s < 0 ? 'LINE OPS · ALPHA' : 'LINE OPS · BRAVO', y: 0.52, size: 0.5 }], { w: 1024, h: 180, bg: s < 0 ? '#163e74' : '#7a1f24', fg: '#d6d0c4' }), roughness: 0.7 });
  B.vis(Assets.boxGeo(0.06, 1.0, 5.6), sign, X(-0.23), H + 0.6, 0, { keepUV: true, cast: false, ry: s < 0 ? 0 : Math.PI });
  B.vis(Assets.boxGeo(0.5, 0.45, 4.8), M.steel, X(0.5), 3.05, 0, { tint: 0x9aa3ad });

  // Internal stairs along the north wall, climbing toward the back; guard rails upstairs
  B.stairs(X(3), -Z + 0.95, s, 0, 1.4, F, 12, 0.5, 0xf2c21b, s > 0 ? [1, 0] : [0, 1]);
  const rail = { tint: 0xf2c21b, shot: false, surface: 'metal' };
  blk(3, 9, F, F + 1.05, -Z + 1.75, -Z + 1.85, M.steel, rail);
  blk(2.95, 3.05, F, F + 1.05, -Z + 0.3, -Z + 1.8, M.steel, rail);

  // Ground floor cover: workbench under the south window (clear of the rear door), crates beside
  // the roll-up door's lane, shelving
  blk(2.6, 6.2, 0, 0.95, Z - 1.2, Z - 0.35, M.paint, { tint: 0x4b5563, surface: 'metal', bevel: 0.03 });
  B.props.toolChest(X(2.2), 3.8, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  B.props.crate(X(4.6), 1.7);
  B.props.crate(X(4.7), 1.5, 1.0, 1.2, 0.3);
  B.props.crate(X(7.8), -1.6, 1.2);
  blk(10.1, 10.7, 0, 2.4, -4.2, -1.8, M.steel, { tint: 0x1d4ed8, surface: 'metal' });
  // Upper floor cover: console desk facing the window, lockers, a crate
  blk(1.4, 2.2, F, F + 0.95, -3.4, 3.4, M.paint, { tint: 0x374151, surface: 'metal', bevel: 0.03 });
  blk(10.1, 10.7, F, F + 2.0, 0.5, 5.5, M.paint, { tint: 0x64748b, surface: 'metal' });
  B.props.crate(X(6.5), 4.2, 1.0, F);
  // Ceiling lights on both floors
  [2.5, 6.5, 9.5].forEach((d) => {
    B.vis(Assets.boxGeo(1.0, 0.04, 0.5), M.lightPanel, X(d), F - 0.22, 1.5, { cast: false });
    B.vis(Assets.boxGeo(1.0, 0.04, 0.5), M.lightPanel, X(d), H - 0.02, 1.5, { cast: false });
  });
}
