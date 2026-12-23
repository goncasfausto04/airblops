/**
 * The jet bridge at gate 21, docked at the A350's front left door: a fixed link
 * from the terminal, a rotunda on a column (service stairs down to the apron on
 * its east side), the telescopic tunnel on its wheeled drive column, and the cab
 * with its canopy round the door. Everything up there is at cabin floor height.
 *
 * The tunnel and the fixed link have glass sides (breakable panes): whoever walks
 * through is exposed to the apron, and shots go both ways.
 */
import { Assets } from '../../assets/index.js';
import { buildingMats } from './building-parts.js';
import { doorSeal } from './doors.js';
import { baseShade, tyreContact } from './ground-shadows.js';
import { AC, JET } from './layout.js';

const F = AC.floor, H = 2.55;         // floor height, interior height
const ROT = { half: 2.3 };            // rotunda: a square cab on a column

export function jetBridge(B, mats) {
  const { smooth } = buildingMats(), M = { ...mats, paint: smooth, steel: smooth };   // (clean painted panels, like the other stands')
  const x = JET.x, w = JET.halfW;
  const paint = { tint: 0xc9ccd0, surface: 'metal' };
  const cabFront = JET.cabZ, cabBack = JET.tunnelZ, rotS = JET.rotunda + ROT.half, rotN = JET.rotunda - ROT.half;

  // Tunnel (telescopic: the inner section by the cab, the wider outer one by the rotunda) and the fixed link
  corridor(B, M, x, w, cabBack, rotS, { outer: 1.48, split: -14.5 });
  corridor(B, M, x, w, rotN, JET.terminalZ, { outer: 1.48 });

  // Cab: wider than the tunnel, its front against the door, a canopy of black bellows round the opening
  const cw = w + 0.4, dw = AC.doorW / 2 + 0.05, cz = (cabFront + cabBack) / 2, cl = cabBack - cabFront;
  B.box(x, F - 0.15, cz, cw * 2, 0.3, Math.abs(cl), M.steel, paint);
  B.box(x, F + H + 0.12, cz, cw * 2 + 0.1, 0.24, Math.abs(cl) + 0.1, M.paint, { ...paint, ao: false });
  [-1, 1].forEach((s) => {
    B.box(x + s * (cw + 0.07), F + H / 2, cz, 0.14, H, Math.abs(cl), M.paint, paint);
    B.vis(Assets.boxGeo(0.02, 0.8, Math.abs(cl) - 0.6), buildingMats().glass, x + s * (cw + 0.15), F + 1.6, cz, { cast: false, tint: 0x2b3944 });
    // Front wall beside the door, and the step down from the cab's width to the tunnel's at its back
    B.box(x + s * (dw + cw) / 2, F + H / 2, cabFront + 0.07, cw - dw, H, 0.14, M.paint, paint);
    B.box(x + s * (w + cw + 0.14) / 2, F + H / 2, cabBack - 0.07, cw - w + 0.14, H, 0.14, M.paint, paint);
    B.vis(doorSeal('jetSeal', x, -1, -cabFront + 0.05, F - 0.15, F + H + 0.1), M.rubber, x + s * (dw + 0.2), 0, 0, { sx: 0.35, tint: 0x26282b });
  });
  B.box(x, F + 2.05 + (H - 2.05) / 2, cabFront + 0.07, dw * 2, H - 2.05, 0.14, M.paint, paint);
  B.vis(doorSeal('jetCanopy', x, -1, -cabFront + 0.05, F + H - 0.13, F + H + 0.22), M.rubber, x, 0, 0, { sx: dw * 2 + 0.7, tint: 0x26282b });
  // The sill plate over the gap: its top a little over both floors, so neither shows through it
  B.collider(x, F - 0.03, cabFront + 0.28, dw * 2, 0.06, 0.8, 0, { surface: 'metal', map: false });
  B.vis(Assets.boxGeo(dw * 2, 0.06, 0.8), M.grating, x, F - 0.008, cabFront + 0.28, { tint: 0x9aa0a6 });
  B.vis(Assets.boxGeo(cw * 2 - 0.1, 0.02, Math.abs(cl) - 0.1), M.fabric, x, F + 0.005, cz, { tint: 0x40454d, groundY: F, cast: false });
  B.vis(Assets.boxGeo(1.1, 0.42, 0.04), gateSign(B), x, F + H - 0.45, cabBack + 0.12, { keepUV: true, cast: false });
  [-0.45, 0.45].forEach((dx) => B.vis(Assets.boxGeo(0.03, 0.26, 0.03), M.steel, x + dx, F + H - 0.12, cabBack + 0.12, { tint: 0x55595e, cast: false }));   // (hung from the ceiling)

  // Drive column: two legs and the wheel bogie under the tunnel
  const dz = -8.2;
  baseShade(B, x, dz, 4.7, 2.9);
  [-1, 1].forEach((s) => {
    B.box(x + s * 0.95, (F - 0.3 + 1.0) / 2, dz, 0.3, F - 0.3 - 1.0, 0.3, M.steel, { tint: 0x8d939a, surface: 'metal' });
    [-0.5, 0.5].forEach((o) => {
      tyreContact(B, x + s * 1.55, dz + o, 0.48, 0.42, Math.PI / 2);
      B.vis(Assets.cylGeo(0.48, 0.48, 0.42, 16), M.rubber, x + s * 1.55, 0.48, dz + o, { rz: Math.PI / 2 });
    });
    B.collider(x + s * 1.55, 0.48, dz, 0.42, 0.96, 1.96, 0, { surface: 'metal', map: false });
  });
  B.box(x, 0.75, dz, 2.6, 0.6, 1.5, M.paint, { tint: 0x5b6168, surface: 'metal', bevel: 0.06 });
  B.vis(Assets.boxGeo(2.7, 0.06, 0.06), M.hazard, x, 1.08, dz - 0.76, { uv: 0.8, cast: false });

  // Rotunda: square cab on a round column; openings to the tunnel (+Z), the fixed link (-Z) and the stairs (+X)
  const r = ROT.half, rz = JET.rotunda;
  B.box(x, F - 0.15, rz, r * 2, 0.3, r * 2, M.steel, paint);
  B.box(x, F + H + 0.15, rz, r * 2 + 0.2, 0.3, r * 2 + 0.2, M.paint, { ...paint, bevel: 0.08, ao: false });
  B.vis(Assets.boxGeo(1.2, 0.02, 1.2), M.lightPanel, x, F + H - 0.01, rz, { cast: false, lamp: 1.6 });
  B.vis(Assets.boxGeo(r * 2 - 0.1, 0.02, r * 2 - 0.1), M.fabric, x, F + 0.005, rz, { tint: 0x40454d, groundY: F, cast: false });
  B.box(x, (F - 0.3) / 2, rz, 1.1, F - 0.3, 1.1, M.concPlain, { tint: 0xb6b3ac, surface: 'concrete' });
  const sideWall = (sz) => [-1, 1].forEach((s) => B.box(x + s * (r + w) / 2, F + H / 2, rz + sz * r, r - w, H, 0.16, M.paint, paint));
  sideWall(1); sideWall(-1);
  B.box(x - r, F + H / 2, rz, 0.16, H, r * 2, M.paint, paint);
  const sw = 0.65;   // half width of the stairs door
  [-1, 1].forEach((s) => B.box(x + r, F + H / 2, rz + s * (sw + r) / 2, 0.16, H, r - sw, M.paint, paint));
  B.box(x + r, F + 2.1 + (H - 2.1) / 2, rz, 0.16, H - 2.1, sw * 2, M.paint, paint);
  B.vis(Assets.boxGeo(0.02, 0.9, 2.6), buildingMats().glass, x - r - 0.09, F + 1.5, rz, { cast: false, tint: 0x2b3944 });

  // Service stairs from the rotunda's east door down to the apron
  const steps = 16, run = 0.3;
  B.stairs(x + r + steps * run, rz, -1, 0, sw * 2 - 0.1, F, steps, run, 0x8d939a, [1, 1]);
}

/**
 * A covered walkway along Z between z0 and z1 at x: floor, roof, and sides of a solid band, glass
 * panes and a top band. o.outer: half width of the outer shell (visual); o.split: z where a
 * telescopic section steps out (a collar).
 */
function corridor(B, M, x, w, z0, z1, o) {
  const a = Math.min(z0, z1), b = Math.max(z0, z1), len = b - a, cz = (a + b) / 2;
  const shell = { tint: 0xc4c7cc, surface: 'metal' };
  B.box(x, F - 0.15, cz, w * 2 + 0.3, 0.3, len, M.steel, shell);
  B.box(x, F + H + 0.14, cz, w * 2 + 0.36, 0.28, len, M.paint, { ...shell, ao: false });
  B.vis(Assets.boxGeo(w * 2 - 0.05, 0.02, len), M.fabric, x, F + 0.005, cz, { tint: 0x40454d, groundY: F, cast: false });
  B.vis(Assets.boxGeo(0.5, 0.02, len - 0.4), M.lightPanel, x, F + H - 0.01, cz, { cast: false, lamp: 0.9 * len });
  [-1, 1].forEach((s) => {
    const wx = x + s * (w + 0.08);
    B.box(wx, F + 0.45, cz, 0.16, 0.9, len, M.paint, shell);
    B.box(wx, F + 2.38, cz, 0.16, 0.34, len, M.paint, shell);
    // Panes between mullions (each pane breaks on its own)
    const n = Math.max(1, Math.round(len / 1.6)), pl = len / n;
    for (let i = 0; i < n; i++) {
      const pz = a + pl * (i + 0.5);
      B.pane(wx, F + 1.55, pz, 0.04, 1.3, pl - 0.1);
      B.vis(Assets.boxGeo(0.2, 1.36, 0.1), M.steel, wx, F + 1.55, a + pl * i + 0.05, { tint: 0x3a3e44 });
    }
    // Underside ribs of the outer shell
    B.vis(Assets.boxGeo(0.12, 0.25, len), M.steel, x + s * (o.outer - 0.06), F - 0.35, cz, { tint: 0x6b7178 });
  });
  if (o.split !== undefined) {
    // Collar round the outside where the inner tunnel slides into the outer one
    const collar = { tint: 0xa9adb3 };
    B.vis(Assets.boxGeo(w * 2 + 0.8, 0.3, 0.3), M.paint, x, F + H + 0.4, o.split, collar);
    B.vis(Assets.boxGeo(w * 2 + 0.8, 0.3, 0.3), M.paint, x, F - 0.45, o.split, collar);
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.24, H + 0.9, 0.3), M.paint, x + s * (w + 0.28), F + H / 2, o.split, collar));
  }
}

let signMat = null;
/** Gate number over the cab's inner door. */
function gateSign(B) {
  if (!signMat) signMat = B.decalMat(B.signTex([{ text: 'PORTA 21', y: 0.34, size: 0.4 }, { text: 'GATE 21', y: 0.74, size: 0.3 }], { bg: '#ffd400', fg: '#111', w: 512, h: 192 }));
  signMat.transparent = false; signMat.depthWrite = true;
  return signMat;
}
