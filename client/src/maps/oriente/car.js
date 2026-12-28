/**
 * A car of the two trains to run through, but for its front: sides, roof, floor, lining, lamps and benches, in the car's
 * own axes (u along it, the cab at -8.5, the join with the other car at +8.5). layout.js has its sizes (CAR) and its
 * colliders. What it is made of comes from the train's `look`, so both trains share it: suburban.js, intercity.js.
 *
 * API: car(F, M, look, i) (a generator; i: which car of the train),
 *      carMats() -> { steel (ribbed), lino, cloth, plain, dirt(tile, from, to) }, both(put), flip(s, points),
 *      OVER, SHOULDER, FOOT, CAB, IN, BLACK (the car's profile and sizes, for the fronts)
 *
 * look: { side, band, lining, cove, ceiling, floor, wall, leaf, step, accent, roof, seam, end, skirt, bench, benchEnd: [material, tint]
 *         cases: tints of the three boxes on the roof;  fan, arm: of the fan's guards and the pantograph (they can be left out);  pantograph: the car that carries it;  text: the notices' tint;
 *         map: line maps over the doors;  handles: over the benches;  vents: over the doors;
 *         seat(u, s, i) -> tint;  lamp(k, s, i) -> how a strip light is lit (B.vis options), or null for a dead one }
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { BAYS, CAR, PLAT } from './layout.js';
import { board, textMat } from './texts.js';
import { frameGeo, mirrored, rounded, sheet, skin, solid } from './train-kit.js';

const { len, half: W, wall, cab, doors, door, sill, head, ceil, top, end: END, gangway: G } = CAR;
export const CAB = cab - len / 2, IN = W - wall, FOOT = 0.38, SHOULDER = 3, BLACK = 0x15171a;   // the cab's back wall; the lining; where the sides start and stop
const H = len / 2, COVE = 1.1;              // half its length; the flat part of the ceiling
const YELLOW = 0xe0b020;
const c0 = { cast: false }, c1 = { cast: false, ao: false };

/** The roof's curve from a side to the middle: [how far in, height, how far a sloping front leans back there]. */
export const OVER = [[0, SHOULDER, 0.22], [0.03, 3.15, 0.27], [0.13, 3.3, 0.36], [0.3, 3.4, 0.5], [0.7, 3.47, 0.8], [W, top, 1.3]];

let mats = null;
export function carMats() {
  if (mats) return mats;
  const TILE = 3.6, S = 1024;
  const steel = Assets.canvasTex(S, function* (ctx, w, h) {
    const m = h / TILE, y = (v) => h - v * m;
    ctx.fillStyle = '#b4b8ba'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {      // brushed: faint long lines
      ctx.fillStyle = `rgba(${Assets.hash(i, 1, 5) < 0.5 ? '255,255,255' : '70,76,82'},0.05)`;
      const x = Assets.hash(i, 2, 5) * w, q = Assets.hash(i, 3, 5) * h, l = 60 + Assets.hash(i, 4, 5) * 240;
      ctx.fillRect(x, q, l, 1.5); ctx.fillRect(x - w, q, l, 1.5);
    }
    yield;
    const pitch = 0.076;
    for (let v = 0.46; v < 1.26; v += pitch) {
      const g = ctx.createLinearGradient(0, y(v + pitch), 0, y(v));
      [[0, 'rgba(50,56,62,0.62)'], [0.14, 'rgba(90,96,102,0.25)'], [0.35, 'rgba(255,255,255,0.3)'], [0.62, 'rgba(255,255,255,0.12)'], [0.86, 'rgba(80,86,92,0.25)'], [1, 'rgba(50,56,62,0.62)']].forEach(([k, c]) => g.addColorStop(k, c));
      ctx.fillStyle = g; ctx.fillRect(0, y(v + pitch), w, pitch * m);
    }
    ctx.fillStyle = 'rgba(40,45,50,0.55)';
    [1.3, 2.6, 2.94].forEach((v) => ctx.fillRect(0, y(v), w, 2));                       // the bands' joints
    [0.02, 0.52].forEach((k) => ctx.fillRect(k * w, 0, 1.6, h));                          // and the panels'
    const dirt = ctx.createLinearGradient(0, y(1.15), 0, y(0.3));
    dirt.addColorStop(0, 'rgba(84,66,48,0)'); dirt.addColorStop(1, 'rgba(84,66,48,0.42)');
    ctx.fillStyle = dirt; ctx.fillRect(0, y(1.15), w, h);
    yield;
    for (let i = 0; i < 34; i++) {      // water marks down from the roof's edge
      const x = Assets.hash(i, 7, 5) * w, l = (0.2 + Assets.hash(i, 8, 5) * 0.5) * m, g = ctx.createLinearGradient(0, y(3), 0, y(3) + l);
      g.addColorStop(0, 'rgba(70,66,58,0.2)'); g.addColorStop(1, 'rgba(70,66,58,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y(3), 3 + Assets.hash(i, 9, 5) * 9, l);
    }
  });
  const lino = Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#5d6772'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = `hsla(${205 + Assets.hash(i, 1, 9) * 20} 9% ${26 + Assets.hash(i, 2, 9) * 44}% / 0.55)`;
      ctx.fillRect(Assets.hash(i, 3, 9) * w, Assets.hash(i, 4, 9) * h, 1 + Assets.hash(i, 5, 9) * 3, 1 + Assets.hash(i, 6, 9) * 3);
    }
    for (let i = 0; i < 16; i++) {      // scuffs
      const x = Assets.hash(i, 1, 13) * w, y = Assets.hash(i, 2, 13) * h, r = 30 + Assets.hash(i, 3, 13) * 70;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(30,30,30,0.16)'); g.addColorStop(1, 'rgba(30,30,30,0)');
        ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  });
  const cloth = Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#27355a'; ctx.fillRect(0, 0, w, h);
    const n = 16, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = Assets.hash(i, j, 17);
      ctx.fillStyle = k < 0.22 ? '#7a2b3c' : k < 0.4 ? '#3f5485' : k < 0.47 ? '#a9a48c' : 'rgba(0,0,0,0)';
      ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    }
  });
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  mats = {
    steel: std({ map: steel, ...Assets.relief(steel, 2.2, { rough: 0.4 }), roughness: 0.4, metalness: 0.6, envMapIntensity: 0.85 }),
    lino: std({ map: lino, roughness: 0.6, envMapIntensity: 0.5 }),
    cloth: std({ map: cloth, roughness: 0.95, envMapIntensity: 0.4 }),
    plain: std({ roughness: 0.62, envMapIntensity: 0.5 }),
  };
  mats.steel.userData.uv = TILE; mats.lino.userData.uv = 1.6; mats.cloth.userData.uv = 0.42;
  return mats;
}

export function* car(F, M, look, i) {
  sides(F, M, look); yield;
  under(F, M, look); roof(F, M, look, i); yield;
  inside(F, M, look, i); yield;
  seats(F, M, look, i); yield;
}

/** Something on both sides of the car: put(s, turn) with turn the way its front faces outwards. */
export const both = (put) => { put(1, 0); put(-1, Math.PI); };
/** A side's outline in the side's own axes: on the far side u runs the other way. */
export const flip = (s, pts) => pts.map(([u, y]) => [s * u, y]);

function sides(F, M, look) {
  const { paint } = kitMats(), rect = (a, y0, b, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]];
  const groups = BAYS.map(({ windows: w }) => [w[0][0] - 0.09, w[w.length - 1][1] + 0.09]);
  const way = doors.map((d) => rect(d - door, PLAT, d + door, head));
  const panes = BAYS.flatMap((b) => b.windows), hole = ([a, b]) => rounded(a, sill, b, head, 0.13);
  both((s, ry) => {
    const at = (geo, [mat, tint], v) => F.vis(geo, mat, 0, 0, s * v, { ...c1, ry, tint });
    // steel outside with a dark band round each group of windows; the lining inside
    at(sheet(`side${s}`, flip(s, rect(CAB, FOOT, END, SHOULDER)), [...way, ...groups.map(([a, b]) => rounded(a, sill - 0.08, b, head + 0.08, 0.19))].map((h) => flip(s, h))), look.side, W);
    groups.forEach(([a, b], k) => at(sheet(`band${k}${s}`, flip(s, rect(a - 0.03, sill - 0.11, b + 0.03, head + 0.11)), BAYS[k].windows.map((w) => flip(s, hole(w)))), look.band, W - 0.012));
    F.vis(sheet(`lining${s}`, flip(-s, rect(CAB, PLAT, H - 0.1, head)), [...way, ...panes.map(hole)].map((h) => flip(-s, h))), look.lining[0], 0, 0, s * IN, { ...c1, ry: ry + Math.PI, tint: look.lining[1] });
    // (nothing else in the walls throws a shadow: a plain slab in them does)
    for (const { a, b, windows } of BAYS) {
      for (const [u0, u1, y0, y1] of [[a, b, FOOT + 0.02, sill], ...[a, ...windows.flat(), b].reduce((l, u, k, all) => (k % 2 ? [...l, [all[k - 1], u, sill, head]] : l), [])]) {
        if (u1 - u0 > 0.04) F.vis(Assets.boxGeo(+(u1 - u0 - 0.02).toFixed(3), +(y1 - y0).toFixed(3), 0.04), M.dark, (u0 + u1) / 2, (y0 + y1) / 2, s * (W - 0.06), {});
      }
      windows.forEach(([p, q]) => F.vis(frameGeo('window', q - p + 0.05, head - sill + 0.05, 0.05, wall + 0.02, 0.155), M.rubber, (p + q) / 2, (sill + head) / 2, s * (W - wall / 2), c0));
    }
    F.vis(Assets.boxGeo(+(END - CAB).toFixed(3), SHOULDER - head - 0.02, 0.04), M.dark, (END + CAB) / 2, (SHOULDER + head) / 2, s * (W - 0.06), {});
    for (const d of doors) {
      // the doors, slid into the walls: their rubber edges, the step, the mark and the vents above
      for (const e of [-1, 1]) {
        F.vis(Assets.boxGeo(0.05, head - PLAT, 0.108), M.rubber, d + e * door, (head + PLAT) / 2, s * (W - 0.06), c0);
        F.vis(Assets.boxGeo(0.03, head - PLAT - 0.02, 0.05), look.leaf[0], d + e * (door - 0.03), (head + PLAT) / 2 - 0.01, s * (W - 0.06), { ...c0, tint: look.leaf[1] });
      }
      F.vis(Assets.boxGeo(door * 2, 0.05, 0.108), M.rubber, d, head, s * (W - 0.06), c0);
      F.vis(Assets.boxGeo(door * 2 - 0.05, 0.05, wall + 0.05), look.step[0], d, PLAT - 0.018, s * (W - 0.045), { ...c0, tint: look.step[1] });
      F.vis(Assets.boxGeo(0.13, 0.13, 0.02), look.accent[0], d, 2.73, s * W, { ...c0, tint: look.accent[1] });
      if (look.vents) for (const e of [-1, 1]) {
        F.vis(Assets.boxGeo(0.62, 0.15, 0.012), M.dark, d + e * 1.25, 2.78, s * W, c0);
        for (let k = -2; k <= 2; k++) F.vis(Assets.boxGeo(0.6, 0.012, 0.03), paint, d + e * 1.25, 2.78 + k * 0.028, s * W, { ...c0, tint: 0x8d9398 });
      }
    }
  });
}

/** Under the floor: the skirts, the bogies and the lower half of the wheels (the rest would stand inside the car). */
function under(F, M, look) {
  const { paint } = kitMats(), [skirt, tint] = look.skirt;
  F.vis(Assets.boxGeo(len - 0.7, 0.26, 2.3), M.dark, 0.15, 0.27, 0, {});
  const wheel = Assets.getGeo('tr-wheel', () => { const g = new THREE.CylinderGeometry(0.35, 0.35, 0.12, 20, 1, false, Math.PI / 2, Math.PI); return g.rotateX(-Math.PI / 2); });
  both((s) => {
    F.vis(Assets.boxGeo(9.9, 0.24, 0.04), skirt, 0, 0.27, s * (W - 0.03), { tint });
    F.vis(Assets.boxGeo(1.05, 0.24, 0.04), skirt, H - 0.75, 0.27, s * (W - 0.03), { tint });
    for (const u of [-5.95, 5.95]) {
      F.vis(Assets.chamferBox(2.9, 0.13, 0.12, 0.02), paint, u, 0.31, s * 1.42, { tint: 0x30353a });
      F.vis(Assets.boxGeo(0.7, 0.2, 0.14), paint, u, 0.24, s * 1.42, { tint: 0x30353a });
      for (const d of [-0.95, 0.95]) {
        F.vis(wheel, M.steel, u + d, 0.41, s * 0.9, { tint: 0x6d5a4c, ao: false });
        F.vis(Assets.cylGeo(0.12, 0.12, 0.16, 10), paint, u + d, 0.29, s * 1.42, { ...c0, rx: Math.PI / 2, tint: 0x4a4038 });
      }
    }
  });
}

function roof(F, M, look, car) {
  const { paint } = kitMats(), curve = mirrored(OVER.map(([i, y]) => [W - i, y])), [skinMat, tint] = look.roof;
  F.vis(skin('tr-roof', curve.length, 2, (i, j) => [j ? END : CAB, curve[i][1], curve[i][0]]), skinMat, 0, 0, 0, { tint, ao: false });
  for (let u = CAB + 0.7; u < END; u += 1.52) F.vis(skin('tr-seam', curve.length - 2, 2, (i, j) => [j ? 0.03 : -0.03, curve[i + 1][1] + 0.008, curve[i + 1][0]]), look.seam[0], u, 0, 0, { ...c1, tint: look.seam[1] });
  // the join: the body's end, and the bellows between the two cars
  const shell = [[W, FOOT], ...curve, [-W, FOOT]], inner = shell.map(([v, y]) => [v * 0.9, y === FOOT ? y + 0.01 : y - 0.16]);
  F.vis(sheet('tr-end', shell, [inner]), look.end[0], END, 0, 0, { ...c1, ry: Math.PI / 2, tint: look.end[1] });
  F.vis(skin('tr-bellows', shell.length, 5, (i, j) => { const k = j % 2 ? 0.94 : 0.975; return [END + (j * (H - END)) / 4, shell[i][1] - (j % 2 ? 0.14 : 0.07), shell[i][0] * k]; }, null, 20), M.rubber, 0, 0, 0, { ao: false, tint: 0xffffff });

  // air conditioning, the electrics' case, and a folded pantograph on one car
  const [[a0, a1, aw, ah], [e0, e1, ew, eh], [p0, p1, pw]] = CAR.gear;
  const [t0, t1, t2] = look.cases;
  const box = (u0, u1, w, h, tint) => F.vis(Assets.chamferBox(+(u1 - u0).toFixed(3), h + 0.1, w * 2, 0.06), skinMat, (u0 + u1) / 2, top + h / 2 - 0.05, 0, { tint, ao: false });
  box(a0, a1, aw, ah, t0); box(e0, e1, ew, eh, t1);
  for (const d of [-0.68, 0.68]) {
    F.vis(Assets.cylGeo(0.42, 0.42, 0.05, 18), M.dark, (a0 + a1) / 2 + d, top + ah, 0, c0);
    F.vis(Assets.cylGeo(0.12, 0.12, 0.07, 10), paint, (a0 + a1) / 2 + d, top + ah, 0, { ...c0, tint: t0 });
    for (const r of [0, Math.PI / 2]) F.vis(Assets.boxGeo(0.84, 0.012, 0.03), paint, (a0 + a1) / 2 + d, top + ah + 0.03, 0, { ...c0, ry: r, tint: look.fan ?? 0x9aa0a5 });
  }
  if (car !== look.pantograph) { box(p0, p1, pw, 0.4, t2); return; }
  const steel = { ...c0, tint: look.arm ?? 0x6a4038 }, mid = (p0 + p1) / 2;
  for (const u of [p0 + 0.15, p1 - 0.15]) for (const v of [-0.6, 0.6]) F.vis(Assets.cylGeo(0.05, 0.07, 0.16, 8), paint, u, top + 0.04, v, { ...c0, tint: 0x7c3a2a });
  for (const v of [-0.6, 0.6]) {
    bar(F, [p0 + 0.05, top + 0.14, v], [p1 - 0.05, top + 0.14, v], 0.05, paint, steel);
    bar(F, [p1 - 0.2, top + 0.17, v * 0.9], [p0 + 0.35, top + 0.27, v * 0.55], 0.045, paint, steel);
    bar(F, [p0 + 0.35, top + 0.29, v * 0.55], [mid + 0.3, top + 0.36, v * 0.8], 0.035, paint, steel);
  }
  for (const u of [p0 + 0.15, p1 - 0.15]) bar(F, [u, top + 0.14, -0.6], [u, top + 0.14, 0.6], 0.05, paint, steel);
  for (const u of [mid + 0.18, mid + 0.42]) bar(F, [u, top + 0.385, -0.74], [u, top + 0.385, 0.74], 0.035, M.dark, c0);
}

function inside(F, M, look, car) {
  const { paint, gloss, glass } = kitMats(), text = textMat(), said = look.text, [plain, cream] = look.lining, [red, RED] = look.accent, M0 = (CAB + H) / 2, L = H - CAB;
  F.vis(Assets.getGeo('tr-floor', () => new THREE.PlaneGeometry(L, IN * 2).rotateX(-Math.PI / 2)), look.floor[0], M0, PLAT, 0, { ...c1, tint: look.floor[1] });
  F.vis(Assets.getGeo('tr-ceiling', () => new THREE.PlaneGeometry(L, COVE * 2).rotateX(Math.PI / 2)), look.ceiling[0], M0, ceil, 0, { ...c1, tint: look.ceiling[1] });
  // the back wall of the cab, with the driver's door, and the wall with the way through at the other end
  const section = [[-IN, PLAT], [IN, PLAT], [IN, head], [COVE, ceil], [-COVE, ceil], [-IN, head]];
  F.vis(sheet('tr-bulkhead', section), plain, CAB, 0, 0, { ...c1, ry: Math.PI / 2, tint: cream });
  const through = [[-IN, PLAT], [-G, PLAT], ...rounded(-G, PLAT - 1, G, head, 0.16).filter(([, y]) => y > PLAT).sort((a, b) => a[0] - b[0] || (a[0] < 0 ? a[1] - b[1] : b[1] - a[1])), [G, PLAT], [IN, PLAT], [IN, head], [COVE, ceil], [-COVE, ceil], [-IN, head]];
  F.vis(solid('tr-through', through, 0.096), look.wall[0], H - 0.1, 0, 0, { ry: Math.PI / 2, ao: false, tint: look.wall[1] });
  F.vis(Assets.boxGeo(0.36, 0.012, G * 2 - 0.02), M.steel, H - 0.1, PLAT + 0.003, 0, { ...c1, tint: 0xa9aeb2 });
  F.vis(Assets.boxGeo(0.03, 1.98, 0.86), paint, CAB + 0.005, PLAT + 0.99, 0, { ...c1, tint: look.cabDoor[0] });
  F.vis(Assets.boxGeo(0.03, 1.92, 0.78), paint, CAB + 0.012, PLAT + 0.97, 0, { ...c1, tint: look.cabDoor[1] });
  F.vis(Assets.boxGeo(0.03, 0.62, 0.42), glass, CAB + 0.018, PLAT + 1.42, 0, c1);
  F.vis(Assets.boxGeo(0.06, 0.03, 0.14), M.chrome, CAB + 0.04, PLAT + 0.98, 0.3, c0);
  F.vis(board('CABINA', 0.6), text, CAB + 0.012, head + 0.06, 0, { ...c1, ry: Math.PI / 2, keepUV: true, tint: said });
  F.vis(board('NORMAS', 0.36), text, CAB + 0.012, 1.75, -0.95, { ...c1, ry: Math.PI / 2, keepUV: true, tint: said });
  F.vis(Assets.cylGeo(0.075, 0.075, 0.44, 12), gloss, CAB + 0.1, 0.86, 1.2, { ...c0, tint: 0xc4241c });
  F.vis(Assets.cylGeo(0.03, 0.03, 0.07, 8), M.dark, CAB + 0.1, 1.11, 1.2, c0);

  const slope = Math.hypot(IN - COVE, ceil - head), tilt = Math.atan2(ceil - head, IN - COVE);
  both((s, ry) => {
    /** On the slope between wall and ceiling: `out` metres off it, facing the aisle. */
    const cove = (geo, mat, u, out, o) => F.vis(geo, mat, u, (head + ceil) / 2 - Math.cos(tilt) * out, s * ((IN + COVE) / 2 - Math.sin(tilt) * out), { ...c1, ry: ry + Math.PI, rx: Math.PI / 2 - tilt, ...o });
    cove(Assets.getGeo('tr-cove', () => new THREE.PlaneGeometry(L, slope)), look.cove[0], M0, 0, { tint: look.cove[1] });
    for (const d of doors) {
      for (const e of [-1, 1]) F.vis(Assets.boxGeo(0.18, head - PLAT, 0.03), red, d + e * (door + 0.09), (head + PLAT) / 2, s * (IN - 0.004), { ...c1, tint: RED });
      cove(Assets.boxGeo(door * 2 + 0.36, 0.36, 0.03), red, d, 0, { tint: RED });
      if (look.map) cove(board('LINHA', 1.7), text, d, 0.019, { keepUV: true });
      F.vis(Assets.boxGeo(0.09, 0.16, 0.05), gloss, d + s * (door + 0.09), PLAT + 1.15, s * (IN - 0.03), { ...c1, tint: YELLOW });     // the door button
    }
    cove(board('SAIDA', 0.62), text, 0, 0.004, { keepUV: true, tint: said });
    // two rows of strip lights, some of them out
    for (let k = 0; k < 8; k++) {
      const u = CAB + 1.05 + k * 1.86, lit = look.lamp(k, s, car);
      F.vis(Assets.boxGeo(1.5, 0.03, 0.2), paint, u, ceil - 0.008, s * 0.72, { ...c1, tint: look.lampCase });
      F.vis(Assets.boxGeo(1.42, 0.03, 0.13), lit ? M.lightPanel : M.deadLamp, u, ceil - 0.014, s * 0.72, { ...c1, ...(lit || { tint: 0xb9bcbd }) });
    }
  });
}

/** Benches along the walls between the doors: moulded seats side by side, a pole at each end and handles over them. */
function seats(F, M, look, car) {
  const { gloss } = kitMats(), [cloth] = look.seats, [ends, END_TINT] = look.benchEnd, P = 0.48, y0 = PLAT + 0.46, depth = CAR.seat, tall = CAR.seatTop;
  const shape = [[0.05, y0 - 0.1], [0.44, y0 - 0.1], [0.53, y0 - 0.05], [0.54, y0 - 0.02], [0.51, y0], [0.26, y0 - 0.02], [0.2, y0 + 0.02], [0.13, tall - 0.04], [0.1, tall - 0.012], [0.05, tall - 0.012]];
  const seat = Assets.getGeo('tr-seat', () => {
    const w = P - 0.03, b = 0.01, g = new THREE.ExtrudeGeometry(new THREE.Shape(shape.map(([d, y]) => new THREE.Vector2(d, y))), { depth: w - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 1 });
    g.translate(0, 0, b - w / 2);
    return Assets.creaseNormals(g.rotateY(-Math.PI / 2), 40);      // (d along +Z, away from the wall)
  });
  const handle = Assets.getGeo('tr-handle', () => new THREE.TorusGeometry(0.062, 0.011, 6, 18));
  both((s) => {
    const back = s > 0 ? Math.PI : 0, off = (d) => s * (IN - d);
    for (const [u0, u1] of CAR.seats) {
      const L = u1 - u0, mid = (u0 + u1) / 2, n = Math.floor((L - 0.1) / P), first = mid - ((n - 1) * P) / 2;
      for (let i = 0; i < n; i++) F.vis(seat, cloth, first + i * P, 0, off(0), { ry: back, tint: look.seat(first + i * P, s, car) });
      F.vis(Assets.boxGeo(+(L - 0.1).toFixed(3), y0 - 0.1 - PLAT, 0.38), look.bench[0], mid, (PLAT + y0 - 0.1) / 2, off(0.19), { tint: look.bench[1] });
      for (const e of [-1, 1]) {
        const u = mid + e * (L / 2 - 0.02);
        F.vis(Assets.chamferBox(0.03, tall - PLAT - 0.01, depth - 0.02, 0.008), ends, u, (tall + PLAT) / 2, off(depth / 2), { tint: END_TINT });
        F.vis(Assets.cylGeo(0.019, 0.019, ceil - tall, 8), M.chrome, u, (ceil + tall) / 2, off(depth - 0.05), c0);
      }
      F.vis(Assets.cylGeo(0.016, 0.016, +(L - 0.04).toFixed(3), 8), M.chrome, mid, 2.32, off(depth - 0.05), { ...c0, rz: Math.PI / 2 });
      if (look.handles) for (let i = 0; i < n; i++) {
        F.vis(Assets.boxGeo(0.02, 0.1, 0.006), gloss, first + i * P, 2.26, off(depth - 0.05), { ...c0, tint: look.accent[1] });
        F.vis(handle, gloss, first + i * P, 2.15, off(depth - 0.05), { ...c0, tint: look.accent[1] });
      }
    }
  });
}
