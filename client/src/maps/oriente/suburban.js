/**
 * The CP Lisboa suburban train between the north and centre platforms: two steel cars with a red face at each end, to run
 * through. A simple likeness of the real ones (red, bare ribbed steel, red door surrounds inside), with no logo. Looks
 * only: layout.js has its colliders, and the panes are broken by shots (greybox.js). car.js builds the cars; here are
 * their colours and their faces.
 *
 * API: suburban(B) (a generator), cabSide(F, M, tint) (a driver's door and window, on both sides)
 */
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { BLACK, CAB, OVER, SHOULDER, both, car, carMats, flip } from './car.js';
import { CAR, CARS, TRAIN_Z } from './layout.js';
import { area, textMat } from './texts.js';
import { noseOf, patch, rounded, sheet } from './train-kit.js';

const W = CAR.half, NOSE = -CAR.len / 2;
const RED = 0xb8241c, STEEL = 0xe9ecee, CREAM = 0xf1e8d6, ROOF = 0x6d747a, GREY = 0x4c4f52;
const c0 = { cast: false }, c1 = { cast: false, ao: false };
const RAKE = 1.35;         // the height above which the nose leans back
const lean = (y) => (Math.max(0, y - RAKE) / (SHOULDER - RAKE)) * 0.22;

const look = () => {
  const { steel, lino, cloth, plain } = carMats(), { paint, gloss } = kitMats();
  return {
    side: [steel, STEEL], band: [gloss, BLACK], lining: [plain, CREAM], cove: [plain, CREAM], ceiling: [plain, 0xf4efe4], floor: [lino, 0xffffff],
    wall: [plain, RED], leaf: [paint, 0xc9cdd0], step: [paint, 0xe0b020], accent: [gloss, RED], roof: [paint, ROOF], seam: [paint, 0x596067],
    end: [paint, 0x3a4046], skirt: [paint, GREY], seats: [cloth], bench: [paint, GREY], benchEnd: [gloss, 0xd8d2c4],
    cases: [0x8b9196, 0x767d83, 0x7f868b], cabDoor: [0x7d858c, 0xc3c7c9], lampCase: 0xd9dcdd, text: 0xffffff, pantograph: 0, map: true, handles: true, vents: true,
    seat: () => 0xffffff,
    // (some of the strip lights are out)
    lamp: (k, s, i) => Assets.hash(k, i * 2 + (s > 0 ? 1 : 0), 23) > 0.3 && { tint: 0xfff0d4, lampColor: 0xffe3b4, lamp: 0.75, lampDrop: 0.3, lampSize: 1.4 },
  };
};

export function* suburban(B) {
  const L = look();
  for (const [i, [x, way]] of CARS.entries()) {
    const F = B.frame(x, TRAIN_Z, way > 0 ? 0 : Math.PI);
    yield* car(F, B.mats, L, i);
    nose(F, B.mats, i ? 'AZAMBUJA' : 'SINTRA', i ? '2362' : '2361'); cabSide(F, B.mats, BLACK); yield;
  }
}

export function cabSide(F, M, tint) {
  const { gloss, glass } = kitMats(), [w0, w1] = [-7.85, -7.12];
  both((s, ry) => {
    [w0 - 0.07, w1 + 0.1].forEach((u) => F.vis(Assets.boxGeo(0.014, 2.3, 0.012), M.dark, u, 1.6, s * W, c0));
    F.vis(sheet(`cabframe${s}`, flip(s, rounded(w0, 1.5, w1, 2.5, 0.12))), gloss, 0, 0, s * (W + 0.006), { ...c1, ry, tint });
    F.vis(sheet(`cabglass${s}`, flip(s, rounded(w0 + 0.05, 1.55, w1 - 0.05, 2.45, 0.08))), glass, 0, 0, s * (W + 0.012), { ...c1, ry, tint: 0xffffff });
    F.vis(Assets.boxGeo(0.035, 0.6, 0.035), M.chrome, w1 + 0.19, 1.3, s * (W + 0.03), c0);
  });
}

function nose(F, M, to, number) {
  const { steel } = carMats(), text = textMat(), { gloss, paint, glass, lens } = kitMats();
  const rows = [[0.05, 0.3, 0.04], [0, 0.4, 0], [0, 0.95, 0], [0, RAKE, 0], ...[1.8, 2.4].map((y) => [0, y, lean(y)]), ...OVER], up = rows.length - OVER.length;
  const { cells, face } = noseOf('sub', { tip: NOSE, back: CAB, half: W, round: 0.35, bow: 0.05, rows });
  const part = (columns, r0, r1, mat, tint) => F.vis(cells(columns, r0, r1), mat, 0, 0, 0, { tint, ao: false });
  for (const side of ['left', 'right']) { part(side, 0, up, steel, STEEL); part(side, up, up + 1, steel, STEEL); }
  part('front', 0, 2, paint, 0x39424c); part('front', 2, up + 1, gloss, RED);
  part('all', up + 1, rows.length - 1, paint, ROOF);

  // the windscreen in its black surround, the lit destination over it, the wipers
  const on = (key, o, mat, tint, more = {}) => F.vis(patch(`sub-${key}`, face, o), mat, 0, 0, 0, { ...c1, tint, ...more });
  on('surround', { w: 2.42, y0: 1.5, y1: 2.97, r: 0.24, out: 0.006 }, gloss, BLACK);
  on('screen', { w: 2.24, y0: 1.58, y1: 2.6, r: 0.13, out: 0.013 }, glass, 0xffffff);
  on(`to-${to}`, { w: 1.24, y0: 2.68, y1: 2.9, out: 0.013, area: area(to) }, text, 0xffffff, { keepUV: true });
  for (const s of [-1, 1]) {
    // a wiper parked at a slant: its arm from the foot of the screen, and the blade across its end
    const at = (v, y, off) => [face(v, y) - off, y, v], w = s > 0 ? 0.86 : -0.1;
    bar(F, at(w, 1.56, 0.03), at(w - 0.42, 1.86, 0.045), 0.024, M.dark, c0);
    bar(F, at(w - 0.72, 1.74, 0.03), at(w - 0.14, 1.97, 0.03), 0.018, M.rubber, c0);
    F.vis(Assets.cylGeo(0.03, 0.03, 0.05, 10), M.dark, face(w, 1.56) - 0.02, 1.56, w, { ...c0, rz: Math.PI / 2 });
    // three lamps in a dark cluster: two white, one red
    on(`lamps${s}`, { v: s * 0.92, w: 0.62, y0: 1.02, y1: 1.27, r: 0.11, out: 0.006, n: 4 }, gloss, BLACK);
    [[0.72, 0xf4f6f2], [0.92, 0xf4f6f2], [1.12, 0xc4241c]].forEach(([v, tint]) => {
      F.vis(Assets.cylGeo(0.082, 0.082, 0.03, 14), M.chrome, face(v, 1.15), 1.145, s * v, { ...c0, rz: Math.PI / 2 });
      F.vis(Assets.cylGeo(0.066, 0.066, 0.03, 14), lens, face(v, 1.15) - 0.006, 1.145, s * v, { ...c0, rz: Math.PI / 2, tint });
    });
  }
  on(`no-${number}`, { w: 0.42, y0: 1.07, y1: 1.2275, out: 0.006, n: 4, area: area(number) }, text, 0xffffff, { keepUV: true });
  // the coupler, the step under it and the plough
  F.vis(Assets.chamferBox(0.2, 0.26, 0.34, 0.03), M.steel, NOSE - 0.01, 0.62, 0, { tint: 0x2c3035 });
  F.vis(Assets.cylGeo(0.09, 0.09, 0.12, 12), M.steel, NOSE - 0.1, 0.62, 0, { rz: Math.PI / 2, tint: 0x5d646b });
  F.vis(Assets.boxGeo(0.05, 0.26, 2.2), paint, NOSE + 0.16, 0.2, 0, { rz: -0.22, tint: 0x2b3138 });
}
