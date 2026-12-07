/**
 * TAP A321neos in the background: parked nose-in at the stands east of the play
 * area, one holding short of the runway, one taxiing along the taxiway, and one
 * taking off every minute and a half.
 *
 * The model is a three.js group (nose toward +X, wheels on y = 0, 44.5 m long
 * and 35.8 m across the sharklets): the A320 family's nose and upswept tail
 * cone, a swept wing with curved sharklets, LEAP-1A engines, the over-wing exit
 * layout. TAP's livery: white, the overlapping T-A-P logo (green T and A, red P)
 * with "AIR PORTUGAL" on the forward fuselage, and a white tail filled by a
 * giant cropped logo, mostly its red P. Its materials have no vertex colours,
 * so a copy can be batched with the scenery (B.group) or baked into its own
 * meshes to move (Assets.bakeGroup).
 *
 * API: parkedA321s(B), movingA321s(B), updateA321s(dt), tapLogo(ctx, x, y, h), TAP
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { airfoilLoft, fuselageLoft, latheX, stationAt } from '../../world/aircraft.js';

const NOSE = 22.05, TAIL = -22.5, LEN = NOSE - TAIL;
/** Fuselage profile [x, crown, belly, half width] (wheels on y = 0): the upswept tail cone, the A320-family nose. */
const PROFILE = [
  [-22.5, 4.55, 4.25, 0.12], [-21.6, 4.72, 3.9, 0.45], [-20, 4.95, 3.25, 0.95], [-18, 5.08, 2.45, 1.45], [-16, 5.13, 1.75, 1.8],
  [-14, 5.14, 1.25, 1.94], [-12, 5.14, 1.02, 1.975], [13.5, 5.14, 1.02, 1.975], [14.5, 5.13, 1.03, 1.97], [15.8, 5.05, 1.08, 1.9],
  [17.2, 4.88, 1.18, 1.75], [18.5, 4.6, 1.32, 1.5], [19.6, 4.25, 1.5, 1.2], [20.6, 3.85, 1.72, 0.85], [21.4, 3.45, 1.98, 0.48],
  [21.9, 3.1, 2.3, 0.15], [22.05, 2.85, 2.6, 0.02]
];
const STATIONS = PROFILE.map(([x, top, bot, hw]) => [x, hw, (top - bot) / 2, (top + bot) / 2]);
/** Wing (root at the fuselage, the kink, the tip), dihedral and sweep of an A321neo; LEAP-1A engines. */
const ROOT = { le: 3.6, te: -3.3, z: 1.9, y: 1.85, h: 0.85 }, KINK = { le: 1.0, te: -3.9, z: 6.4, y: 2.3, h: 0.55 }, TIP = { le: -5.4, te: -6.9, z: 16.95, y: 3.15, h: 0.18 };
const ENGINE = { z: 5.75, intake: 4.9, len: 4.6, y: 1.72, r: 1.18 };
/** TAP's colours: the logo's yellowish green and red, their overlaps; the titles' grey. */
export const TAP = { green: '#7ab929', lightGreen: '#c4e08a', red: '#e2231a', darkRed: '#9b1b1e', grey: '#6d7479' };
/** Doors: door 1, the two over-wing exits, door 4 (x of each). */
const DOORS = [15.2, -1.3, -2.25, -17.6];

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    skin: new THREE.MeshStandardMaterial({ map: liveryTex(), roughness: 0.32, metalness: 0.12 }),
    fin: new THREE.MeshStandardMaterial({ map: finTex(), roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
    wing: new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.42, metalness: 0.3, side: THREE.DoubleSide }),
    white: new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.3, metalness: 0.12, side: THREE.DoubleSide }),
    nacelle: new THREE.MeshStandardMaterial({ map: nacelleTex(), roughness: 0.3, metalness: 0.15 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8d939a, roughness: 0.35, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7, metalness: 0.3 })
  };
  return mats;
}

/** A new A321neo group (shared geometries and materials). */
export function a321() {
  const m = materials(), root = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, r = [0, 0, 0], s = null) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.rotation.set(r[0], r[1], r[2]);
    if (s) mesh.scale.set(s[0], s[1], s[2]);
    mesh.userData = { keepUV: true, cast: false };
    root.add(mesh);
  };
  add(Assets.getGeo('a321Body', () => fuselageLoft(STATIONS, { seg: 36, x0: TAIL, length: LEN })), m.skin);
  // Wing-to-body fairing
  add(Assets.getGeo('a321Belly', () => new THREE.SphereGeometry(1, 20, 10)), m.white, -0.3, 1.45, 0, [0, 0, 0], [5.6, 0.72, 1.85]);
  [-1, 1].forEach((s) => {
    const at = (p) => ({ ...p, z: p.z * s });
    add(Assets.getGeo(`a321WingIn${s}`, () => airfoilLoft(at(ROOT), at(KINK), 10)), m.wing);
    add(Assets.getGeo(`a321WingOut${s}`, () => airfoilLoft(at(KINK), at(TIP), 10)), m.wing);
    // Sharklet: a curved blend up into a tall, swept winglet
    const s1 = { le: TIP.le - 0.05, te: TIP.te, y: TIP.y, z: s * TIP.z, h: 0.17 };
    const s2 = { le: TIP.le - 0.55, te: TIP.te - 0.15, y: TIP.y + 0.45, z: s * (TIP.z + 0.28), h: 0.14 };
    const s3 = { le: TIP.te + 0.1, te: TIP.te - 0.55, y: TIP.y + 2.45, z: s * (TIP.z + 0.5), h: 0.08 };
    add(Assets.getGeo(`a321Blend${s}`, () => airfoilLoft(s1, s2, 6, true)), m.fin);
    add(Assets.getGeo(`a321Sharklet${s}`, () => airfoilLoft(s2, s3, 6, true)), m.fin);
    // Flap track fairings
    [3.6, 7.6, 11.2].forEach((z) => {
      const k = (z - KINK.z) / (TIP.z - KINK.z), te = z < KINK.z ? -3.7 : KINK.te + (TIP.te - KINK.te) * k, y = z < KINK.z ? 2.15 : KINK.y + (TIP.y - KINK.y) * k;
      add(Assets.getGeo('a321Fairing', () => new THREE.SphereGeometry(1, 10, 6)), m.wing, te + 0.4, y - 0.16, s * z, [0, 0, 0], [1.3, 0.2, 0.17]);
    });
    add(Assets.getGeo(`a321Stab${s}`, () => airfoilLoft({ le: -16.2, te: -20.4, z: s * 0.9, y: 4.05, h: 0.42 }, { le: -19.6, te: -21.5, z: s * 6.2, y: 4.45, h: 0.12 }, 8)), m.wing);
    // LEAP-1A: the nacelle (longer, rounder intake than the old engines), the fan, the core's exhaust, the pylon
    const z = s * ENGINE.z, E = ENGINE;
    add(Assets.getGeo('a321Nacelle', () => latheX([[1.02, 0], [1.14, 0.08], [1.18, 0.6], [1.16, 2.2], [1.02, 3.3], [0.82, 3.7], [0.62, 3.75], [0.55, 4.25], [0.3, E.len]], 24, -1)), m.nacelle, E.intake, E.y, z);
    add(Assets.getGeo('a321Fan', () => new THREE.CircleGeometry(1.0, 24).rotateY(Math.PI / 2)), m.dark, E.intake - 0.35, E.y, z);
    add(Assets.getGeo('a321Spinner', () => new THREE.ConeGeometry(0.3, 0.5, 14).rotateZ(-Math.PI / 2)), m.metal, E.intake - 0.32, E.y, z);
    add(Assets.getGeo('a321Lip', () => new THREE.TorusGeometry(1.06, 0.06, 6, 24).rotateY(Math.PI / 2)), m.metal, E.intake + 0.02, E.y, z);
    add(Assets.chamferBox(3.6, 0.55, 0.32, 0.1), m.white, E.intake - 2.6, E.y + 1.25, z);
    // Main gear: two wheels a side, the leg and its brace; nose gear
    [-0.44, 0.44].forEach((dz) => add(Assets.getGeo('a321Wheel', () => new THREE.CylinderGeometry(0.6, 0.6, 0.38, 16).rotateX(Math.PI / 2)), m.dark, -1.9, 0.6, s * 3.8 + dz));
    add(Assets.cylGeo(0.14, 0.14, 1.3, 10), m.metal, -1.9, 1.25, s * 3.8);
    add(Assets.boxGeo(0.08, 1.2, 0.08), m.metal, -1.4, 1.35, s * 3.55, [0.3, 0, 0.4]);
  });
  add(Assets.getGeo('a321Fin', () => airfoilLoft({ le: -13.0, te: -19.9, y: 4.95, z: 0, h: 0.66 }, { le: -18.7, te: -21.6, y: 11.75, z: 0, h: 0.2 }, 10, true)), m.fin);
  add(Assets.getGeo('a321Dorsal', () => airfoilLoft({ le: -11.2, te: -14.6, y: 4.98, z: 0, h: 0.4 }, { le: -13.4, te: -14.6, y: 5.9, z: 0, h: 0.3 }, 6, true)), m.white);
  [-0.2, 0.2].forEach((dz) => add(Assets.getGeo('a321NoseWheel', () => new THREE.CylinderGeometry(0.38, 0.38, 0.24, 12).rotateX(Math.PI / 2)), m.dark, 17.3, 0.38, dz));
  add(Assets.cylGeo(0.09, 0.09, 1.0, 8), m.metal, 17.3, 0.9, 0);
  add(Assets.boxGeo(0.4, 0.06, 0.06), m.dark, NOSE + 0.02, 2.7, 0);   // pitot / radome seam (reads as the nose tip)
  return root;
}

// ---------------------------------------------------------------------------
// Placement and motion
// ---------------------------------------------------------------------------
/** Static aircraft, batched with the scenery: [x, z, heading (rotation about Y)]. */
const PARKED = [[78, -5.5, Math.PI / 2], [118, -5.5, Math.PI / 2], [158, -5.5, Math.PI / 2], [-150, 118, -Math.PI / 2 + 0.25]];

export function parkedA321s(B) {
  PARKED.forEach(([x, z, ry]) => {
    const g = a321();
    g.position.set(x, 0, z); g.rotation.y = ry;
    B.group(g, { cast: false });
  });
}

/** The taxiway and the runway (centre lines, z) the moving aircraft use. */
export const TAXIWAY_Z = 75, RUNWAY_Z = 165;
let taxiing = null, departing = null, clock = 0;

export function movingA321s(B) {
  taxiing = Assets.bakeGroup(a321(), false);
  departing = Assets.bakeGroup(a321(), false);
  [taxiing, departing].forEach((g) => { g.matrixAutoUpdate = true; B.mesh(g); });
  clock = 20;
  updateA321s(0);
}

/** Taxi speed (m/s), the taxi loop's length; the departure's cycle (s), its acceleration and rotation speed. */
const TAXI = { v: 9, from: -1500, to: 1500, phase: 1100 }, DEP = { cycle: 90, from: -1300, a: 2.1, vr: 72, climb: 0.12 };

export function updateA321s(dt) {
  if (!taxiing) return;
  clock += dt;
  // Taxiing west to east, wrapping round far out (in the haze)
  const span = TAXI.to - TAXI.from, tx = TAXI.from + ((clock * TAXI.v + TAXI.phase) % span);
  taxiing.position.set(tx, 0, TAXIWAY_Z);
  // Take-off roll, rotation and the climb-out; out of sight for the rest of the cycle
  const t = clock % DEP.cycle, tr = DEP.vr / DEP.a, dr = 0.5 * DEP.a * tr * tr;
  let x, y = 0, pitch = 0;
  if (t < tr) x = DEP.from + 0.5 * DEP.a * t * t;
  else {
    const s = t - tr, rot = Math.min(1, s / 3);
    pitch = rot * DEP.climb * 1.4;
    x = DEP.from + dr + DEP.vr * s;
    y = Math.max(0, DEP.vr * Math.sin(DEP.climb) * (s - 1.5));
  }
  departing.position.set(x, y, RUNWAY_Z);
  departing.rotation.set(0, 0, pitch);
  departing.visible = x < 4200;
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
/**
 * TAP's logo: blocky capitals T, A, P overlapping as if transparent. T and A in yellowish
 * green, their overlap light green; P in red, its overlap with A dark red. Drawn at (x, y),
 * h tall (about 2.4 h wide).
 */
export function tapLogo(ctx, x, y, h) {
  const poly = (path, pts) => { pts.forEach(([u, v], i) => (i ? path.lineTo(x + u * h, y + v * h) : path.moveTo(x + u * h, y + v * h))); path.closePath(); };
  const T = new Path2D(); poly(T, [[0, 0], [1.12, 0], [1.12, 0.3], [0.66, 0.3], [0.66, 1], [0.3, 1], [0.3, 0.3], [0, 0.3]]);
  const A = new Path2D(); poly(A, [[0.72, 1], [1.0, 0], [1.44, 0], [1.72, 1]]);
  poly(A, [[1.14, 0.32], [1.3, 0.32], [1.36, 0.55], [1.08, 0.55]]);
  poly(A, [[1.04, 1], [1.1, 0.76], [1.34, 0.76], [1.4, 1]]);
  const Pp = new Path2D(); poly(Pp, [[1.55, 0], [2.08, 0], [2.3, 0.08], [2.38, 0.31], [2.3, 0.54], [2.08, 0.62], [1.9, 0.62], [1.9, 1], [1.55, 1]]);
  poly(Pp, [[1.9, 0.2], [2.04, 0.2], [2.1, 0.31], [2.04, 0.42], [1.9, 0.42]]);
  ctx.fillStyle = TAP.green; ctx.fill(T); ctx.fill(A, 'evenodd');
  ctx.fillStyle = TAP.red; ctx.fill(Pp, 'evenodd');
  ctx.save(); ctx.clip(A, 'evenodd'); ctx.fillStyle = TAP.lightGreen; ctx.fill(T); ctx.fillStyle = TAP.darkRed; ctx.fill(Pp, 'evenodd'); ctx.restore();
}

/** White, the window line, doors, the cockpit windows, the TAP logo and "AIR PORTUGAL" on both sides, the registration. */
function liveryTex() {
  const W = 2048, H = 512, px = (x) => ((x - TAIL) / LEN) * W, py = (t) => (t / (Math.PI * 2)) * H;
  const at = (x) => stationAt(STATIONS, x);
  /** Angle from the crown for height y at x (clamped into the section). */
  const tAt = (x, y) => { const [, hh, cy] = at(x); return Math.acos(Math.max(-1, Math.min(1, (y - cy) / hh))); };
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#f3f4f5'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(200,205,210,0.5)'; ctx.fillRect(0, py(Math.PI - 0.45), W, py(0.9));   // the belly's panels
    [1, -1].forEach((side) => {
      const ty = (t) => py(side > 0 ? t : Math.PI * 2 - t);
      const shape = (pts) => { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(px(x), ty(tAt(x, y))) : ctx.moveTo(px(x), ty(tAt(x, y))))); ctx.closePath(); ctx.fill(); };
      // Windows: one per 0.53 m from behind door 1 to door 4, none at the exits
      ctx.fillStyle = '#20262d';
      for (let x = -16.4; x < 14.2; x += 0.533) {
        if (DOORS.some((d) => Math.abs(x - d) < 0.55)) continue;
        const y = ty(tAt(x, 3.55));
        ctx.fillRect(px(x) - 4, y - 7, 8, 13);
      }
      // Doors and the over-wing exits
      ctx.strokeStyle = '#a3a9af'; ctx.lineWidth = 2;
      DOORS.forEach((x, i) => {
        const w = i === 1 || i === 2 ? 0.55 : 0.85, y0 = ty(tAt(x, i === 1 || i === 2 ? 3.95 : 4.45)), y1 = ty(tAt(x, i === 1 || i === 2 ? 3.0 : 2.4));
        ctx.strokeRect(px(x - w / 2), Math.min(y0, y1), px(x + w / 2) - px(x - w / 2), Math.abs(y1 - y0));
      });
      // Cockpit windows: the windscreen and two side windows, their bottom edges one rising line
      ctx.fillStyle = '#15191e';
      shape([[20.2, 3.62], [20.62, 3.55], [20.66, 3.8], [20.25, 4.05]]);
      shape([[20.6, 3.56], [21.0, 3.48], [20.98, 3.58], [20.66, 3.78]]);
      shape([[19.55, 3.66], [20.12, 3.62], [20.16, 4.08], [19.6, 4.22]]);
      shape([[18.9, 3.7], [19.45, 3.67], [19.5, 4.22], [19.0, 4.3]]);
      // The logo and "AIR PORTUGAL" above the windows ahead of the wing, reading forward on both sides
      const title = (x, y, draw) => { ctx.save(); ctx.translate(px(x), ty(tAt(x, y))); if (side < 0) ctx.scale(-1, -1); draw(); ctx.restore(); };
      title(9.6, 4.55, () => tapLogo(ctx, -62, -26, 52));
      title(5.0, 4.47, () => {
        ctx.fillStyle = TAP.grey; ctx.font = 'bold 30px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('AIR PORTUGAL', 0, 0);
      });
      // A small flag by door 1, the registration on the tail cone
      title(16.6, 4.5, () => { ctx.fillStyle = '#046a38'; ctx.fillRect(-10, -6, 8, 13); ctx.fillStyle = '#da291c'; ctx.fillRect(-2, -6, 12, 13); ctx.fillStyle = '#ffe900'; ctx.beginPath(); ctx.arc(-2, 0.5, 3, 0, Math.PI * 2); ctx.fill(); });
      title(-17.2, 3.9, () => { ctx.fillStyle = '#4a5157'; ctx.font = 'bold 16px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('CS-TJE', 0, 0); });
    });
  }, { height: H });
}

/**
 * The fin: white, filled by a giant TAP logo cropped by its edges so mostly the red P (over the
 * green A) shows, as on the real tails. u runs from the leading edge aft on one side and forward
 * on the other: both halves read mirrored, so the logo is drawn mirrored in each.
 */
function finTex() {
  return Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = '#f3f4f5'; ctx.fillRect(0, 0, w, w);
    [0, 0.5].forEach((u0) => {
      ctx.save(); ctx.beginPath(); ctx.rect(w * u0, 0, w / 2, w); ctx.clip();
      ctx.translate(w * (u0 + 0.25), 0); ctx.scale(-1, 1);
      const h = 300; tapLogo(ctx, -110 - 1.55 * h, 170, h);
      ctx.restore();
    });
  });
}

/** The nacelles: white with the logo on both sides. */
function nacelleTex() {
  return Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#f2f3f5'; ctx.fillRect(0, 0, w, h);
    // (a lathe's u runs round the axis, v along it from the intake)
    [0.25, 0.75].forEach((u) => { ctx.save(); ctx.translate(w * u, h * 0.55); ctx.rotate(Math.PI / 2); tapLogo(ctx, -50, -20, 40); ctx.restore(); });
    ctx.fillStyle = '#9aa0a6'; ctx.fillRect(0, h * 0.93, w, h * 0.07);
  }, { height: 256 });
}
