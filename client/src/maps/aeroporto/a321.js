/**
 * A321neos in the background: parked nose-in at the stands east of the play
 * area, one holding short of the runway, one taxiing along the taxiway, and one
 * taking off every minute and a half. Each wears an airline's livery (LIVERIES:
 * TAP, Lufthansa, Iberia, easyJet, Azul).
 *
 * The model is a three.js group (nose toward +X, wheels on y = 0, 44.5 m long
 * and 35.8 m across the sharklets): the A320 family's nose and upswept tail
 * cone, a swept wing with curved sharklets, LEAP-1A engines, the over-wing exit
 * layout. A livery is drawn on three canvases: the body (titles over the
 * window line), the fin and the nacelles; the sharklets take one colour. The
 * liveries are approximations from memory and descriptions (TAP: white, the
 * overlapping T-A-P logo with "AIR PORTUGAL", a white tail filled by a giant
 * cropped logo, mostly its red P), not traced artwork. The materials have no
 * vertex colours, so a copy can be batched with the scenery (B.group) or baked
 * into its own meshes to move (Assets.bakeGroup).
 *
 * The fin's UVs are a side elevation (finElevation): each half of its canvas is
 * one side, drawn in metres through P(x, y), with forward to the right on the
 * +Z half and to the left on the -Z half (text reads right on both).
 *
 * API: a321(livery), parkedA321s(B), movingA321s(B), updateA321s(dt), tapLogo(ctx, x, y, h), TAP, LIVERIES
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { airfoilLoft, fuselageLoft, latheX, stationAt } from '../../world/aircraft.js';

const NOSE = 22.05, TAIL = -22.5, LEN = NOSE - TAIL;
/** Fuselage profile [x, crown, belly, half width] (wheels on y = 0): the upswept tail cone, the A320-family nose. */
const PROFILE = [
  [-22.5, 4.55, 4.25, 0.12], [-21.6, 4.72, 3.9, 0.45], [-20, 4.95, 3.25, 0.95], [-18, 5.08, 2.45, 1.45], [-16, 5.13, 1.75, 1.8],
  [-14, 5.14, 1.25, 1.94], [-12, 5.14, 1.02, 1.975], [16.0, 5.14, 1.02, 1.975],
  // The nose after photographs: the crown falls from about 6 m behind the tip, steepest at the
  // windscreen; the keel stays flat to 3 m from the tip; the blunt radome's tip at about 30% height
  [17.0, 5.11, 1.02, 1.965], [18.0, 5.0, 1.02, 1.93], [19.0, 4.78, 1.03, 1.81], [19.6, 4.56, 1.05, 1.69], [20.1, 4.32, 1.09, 1.54],
  [20.6, 3.94, 1.16, 1.36], [21.05, 3.5, 1.3, 1.1], [21.4, 3.14, 1.45, 0.86], [21.65, 2.88, 1.6, 0.66], [21.85, 2.66, 1.76, 0.46],
  [21.97, 2.48, 1.9, 0.28], [22.05, 2.25, 2.2, 0.03]
];
const STATIONS = PROFILE.map(([x, top, bot, hw]) => [x, hw, (top - bot) / 2, (top + bot) / 2]);
/** Wing (root at the fuselage, the kink, the tip), dihedral and sweep of an A321neo; LEAP-1A engines. */
const ROOT = { le: 3.6, te: -3.3, z: 1.9, y: 1.85, h: 0.85 }, KINK = { le: 1.0, te: -3.9, z: 6.4, y: 2.3, h: 0.55 }, TIP = { le: -5.4, te: -6.9, z: 16.95, y: 3.15, h: 0.18 };
const ENGINE = { z: 5.75, intake: 4.9, len: 4.6, y: 1.72, r: 1.18 };
/** TAP's colours: the logo's yellowish green and red, their overlaps; the titles' grey. */
export const TAP = { green: '#7ab929', lightGreen: '#c4e08a', red: '#e2231a', darkRed: '#9b1b1e', grey: '#6d7479' };
/** Doors: door 1, the two over-wing exits, door 4 (x of each). */
const DOORS = [16.5, -1.3, -2.25, -17.6];

const mats = new Map();
function materials(id) {
  if (mats.has(id)) return mats.get(id);
  const L = LIVERIES[id];
  const m = {
    skin: new THREE.MeshStandardMaterial({ map: liveryTex(L), roughness: 0.32, metalness: 0.12 }),
    fin: new THREE.MeshStandardMaterial({ map: finTex(L), roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
    winglet: new THREE.MeshStandardMaterial({ color: L.winglet, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
    wing: new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.42, metalness: 0.3, side: THREE.DoubleSide }),
    white: new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.3, metalness: 0.12, side: THREE.DoubleSide }),
    nacelle: new THREE.MeshStandardMaterial({ map: nacelleTex(L), roughness: 0.3, metalness: 0.15 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8d939a, roughness: 0.35, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7, metalness: 0.3 })
  };
  // (the plain materials are shared by every livery, so they batch together)
  const first = mats.values().next().value;
  if (first) ['wing', 'white', 'metal', 'dark'].forEach((k) => { m[k] = first[k]; });
  mats.set(id, m);
  return m;
}

/** The fin's root and tip sections, and the box its elevation UVs map onto (metres). */
const FIN_ROOT = { le: -13.0, te: -19.9, y: 4.95, z: 0, h: 0.66 }, FIN_TIP = { le: -18.7, te: -21.6, y: 11.75, z: 0, h: 0.2 };
const FIN_BOX = { x0: -21.8, x1: -12.8, y0: 4.9, y1: 13.9 };

/** The fin's loft with side-elevation UVs: u = x on each side's half of the canvas, v = height. */
function finElevation() {
  const g = airfoilLoft(FIN_ROOT, FIN_TIP, 10, true), p = g.attributes.position, uv = g.attributes.uv;
  const { x0, x1, y0, y1 } = FIN_BOX;
  for (let i = 0; i < p.count; i += 3) {
    const side = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) >= 0 ? 1 : -1;   // per triangle, so no strip spans both halves
    for (let k = i; k < i + 3; k++) {
      const fx = (p.getX(k) - x0) / (x1 - x0);
      uv.setXY(k, side > 0 ? fx / 2 : 1 - fx / 2, (p.getY(k) - y0) / (y1 - y0));
    }
  }
  return g;
}

/** A new A321neo group in a livery (a key of LIVERIES; shared geometries and materials). */
export function a321(livery = 'tap') {
  const m = materials(livery), root = new THREE.Group();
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
    add(Assets.getGeo(`a321Blend${s}`, () => airfoilLoft(s1, s2, 6, true)), m.winglet);
    add(Assets.getGeo(`a321Sharklet${s}`, () => airfoilLoft(s2, s3, 6, true)), m.winglet);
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
  add(Assets.getGeo('a321Fin', finElevation), m.fin);
  add(Assets.getGeo('a321Dorsal', () => airfoilLoft({ le: -11.2, te: -14.6, y: 4.98, z: 0, h: 0.4 }, { le: -13.4, te: -14.6, y: 5.9, z: 0, h: 0.3 }, 6, true)), m.white);
  [-0.2, 0.2].forEach((dz) => add(Assets.getGeo('a321NoseWheel', () => new THREE.CylinderGeometry(0.38, 0.38, 0.24, 12).rotateX(Math.PI / 2)), m.dark, 17.3, 0.38, dz));
  add(Assets.cylGeo(0.09, 0.09, 1.0, 8), m.metal, 17.3, 0.9, 0);
  return root;
}

// ---------------------------------------------------------------------------
// Placement and motion
// ---------------------------------------------------------------------------
/** Static aircraft, batched with the scenery: [x, z, heading (rotation about Y), livery]. */
const PARKED = [
  [78, -5.5, Math.PI / 2, 'tap'], [118, -5.5, Math.PI / 2, 'lufthansa'], [158, -5.5, Math.PI / 2, 'easyjet'], [198, -5.5, Math.PI / 2, 'azul'],
  [-150, 118, -Math.PI / 2 + 0.25, 'iberia']
];
/** The stands' x (scenery.js puts a jet bridge at each). */
export const STANDS_X = PARKED.filter(([, z]) => z < 0).map(([x]) => x);

export function parkedA321s(B) {
  PARKED.forEach(([x, z, ry, livery]) => {
    const g = a321(livery);
    g.position.set(x, 0, z); g.rotation.y = ry;
    B.group(g, { cast: false });
  });
}

/** The taxiway and the runway (centre lines, z) the moving aircraft use. */
export const TAXIWAY_Z = 75, RUNWAY_Z = 165;
let taxiing = null, departing = null, clock = 0;

export function movingA321s(B) {
  taxiing = Assets.bakeGroup(a321('iberia'), false);
  departing = Assets.bakeGroup(a321('tap'), false);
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

// ---------------------------------------------------------------------------
// Liveries
// ---------------------------------------------------------------------------
const LH = { blue: '#0a1d4a', yellow: '#f9b000' }, EZY = '#ff6600', IB = { red: '#d7192d', yellow: '#fcbf10' }, AZUL = { blue: '#16307a', light: '#3d8fdc', pale: '#a8d0f2' };

/** Draws text centred at (0, 0), squeezed to fit maxW (fonts differ between machines). */
function label(ctx, text, font, color, maxW) {
  ctx.fillStyle = color; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0, maxW);
}

/** A stylised crane in flight inside a ring (Lufthansa's emblem, simplified), r the ring's radius, facing dir (+1 right). */
function craneRing(ctx, cx, cy, r, color, dir = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(dir, 1);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = r * 0.11;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.stroke();
  const P = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r))); ctx.closePath(); ctx.fill(); };
  P([[-0.42, 0.28], [0.12, -0.02], [0.5, -0.36], [0.58, -0.3], [0.2, 0.06], [-0.3, 0.38]]);   // neck and body, rising forward
  P([[-0.1, 0.12], [-0.38, -0.55], [-0.2, -0.6], [0.08, 0.02]]);                               // the raised wing
  P([[-0.05, 0.18], [0.28, -0.36], [0.4, -0.3], [0.12, 0.2]]);                                 // the far wing
  P([[-0.3, 0.36], [-0.62, 0.52], [-0.6, 0.58], [-0.24, 0.44]]);                               // legs trailing
  P([[0.5, -0.36], [0.72, -0.32], [0.56, -0.28]]);                                             // beak
  ctx.restore();
}

/**
 * Each livery: the sharklets' colour, the registration, the body's titles (title(x, y, fn) draws
 * fn at that point of the fuselage, upright and reading forward on both sides), the fin (fin(ctx,
 * P, fwd, S): P maps metres to the canvas, fwd is +1 or -1 for the canvas x that points forward,
 * S pixels per metre) and the nacelles (bg colour, art(ctx, w, h)).
 */
export const LIVERIES = {
  tap: {
    winglet: 0xf2f3f5, reg: 'CS-TJE',
    body(title) {
      title(9.6, 4.55, (ctx) => tapLogo(ctx, -62, -26, 52));
      title(5.0, 4.47, (ctx) => label(ctx, 'AIR PORTUGAL', 'bold 30px Arial, sans-serif', TAP.grey, 200));
      title(16.6, 4.5, (ctx) => { ctx.fillStyle = '#046a38'; ctx.fillRect(-10, -6, 8, 13); ctx.fillStyle = '#da291c'; ctx.fillRect(-2, -6, 12, 13); ctx.fillStyle = '#ffe900'; ctx.beginPath(); ctx.arc(-2, 0.5, 3, 0, Math.PI * 2); ctx.fill(); });
    },
    // White, filled by a giant logo cropped by the fin's edges so mostly the red P (over the green A) shows
    fin(ctx, P, fwd, S) {
      ctx.fillStyle = '#f3f4f5'; ctx.fillRect(0, 0, 1024, 512);
      const [cx, cy] = P(-18.6, 8.6), h = 5.4 * S;
      tapLogo(ctx, cx - 1.95 * h, cy - 0.5 * h, h);
    },
    nacelle: { bg: '#f2f3f5', art: (ctx) => tapLogo(ctx, -50, -20, 40) }
  },
  lufthansa: {
    winglet: 0x0a1d4a, reg: 'D-AIEF',
    body(title) {
      title(4.6, 4.5, (ctx) => label(ctx, 'Lufthansa', 'bold 50px Georgia, "Times New Roman", serif', LH.blue, 420));
      title(10.4, 4.45, (ctx) => craneRing(ctx, 0, 0, 24, LH.blue));
    },
    // Dark blue, the ring and crane in white, facing forward
    fin(ctx, P, fwd, S) {
      ctx.fillStyle = LH.blue; ctx.fillRect(0, 0, 1024, 512);
      const [cx, cy] = P(-18.0, 8.2);
      craneRing(ctx, cx, cy, 1.95 * S, '#ffffff', fwd);
    },
    nacelle: { bg: LH.blue, art: (ctx) => craneRing(ctx, 0, 0, 26, '#ffffff') }
  },
  easyjet: {
    winglet: 0xff6600, reg: 'G-UZHA',
    body(title) {
      title(3.2, 4.38, (ctx) => label(ctx, 'easyJet', 'bold 76px "Arial Black", Arial, sans-serif', EZY, 900));
    },
    // Orange, the name in white along the fin's sweep: reading up it on the left side, down it on
    // the right (so the letters stand the right way up on both)
    fin(ctx, P, fwd, S) {
      ctx.fillStyle = EZY; ctx.fillRect(0, 0, 1024, 512);
      const [cx, cy] = P(-18.1, 8.0);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(fwd * (Math.PI / 2 - 0.62));
      label(ctx, 'easyJet', `bold ${Math.round(1.25 * S)}px "Arial Black", Arial, sans-serif`, '#ffffff', 6.2 * S);
      ctx.restore();
    },
    nacelle: { bg: EZY, art: (ctx) => label(ctx, 'easyJet', 'bold 30px Arial, sans-serif', '#ffffff', 150) }
  },
  iberia: {
    winglet: 0xd7192d, reg: 'EC-NIB',
    body(title) {
      title(4.4, 4.5, (ctx) => label(ctx, 'IBERIA', 'bold 52px Arial, sans-serif', IB.red, 300));
      title(9.0, 4.5, (ctx) => ibSymbol(ctx, 0, 0, 22, 1));
    },
    // White, a big red and yellow symbol sweeping up the fin
    fin(ctx, P, fwd, S) {
      ctx.fillStyle = '#f3f4f5'; ctx.fillRect(0, 0, 1024, 512);
      const [cx, cy] = P(-18.4, 8.1);
      ibSymbol(ctx, cx, cy, 3.6 * S, fwd);
    },
    nacelle: { bg: '#f2f3f5', art: (ctx) => ibSymbol(ctx, 0, 0, 22, 1) }
  },
  azul: {
    winglet: 0x16307a, reg: 'PR-YSA',
    body(title) {
      title(4.0, 4.42, (ctx) => label(ctx, 'azul', 'italic bold 84px Arial, sans-serif', AZUL.blue, 360));
    },
    // Dark blue with a scatter of small squares, thicker toward the top
    fin(ctx, P, fwd, S) {
      ctx.fillStyle = AZUL.blue; ctx.fillRect(0, 0, 1024, 512);
      const q = 0.3 * S;
      for (let gx = 0; gx < 1024; gx += q * 1.25) {
        for (let gy = 0; gy < 512; gy += q * 1.25) {
          const h = Assets.hash(Math.floor(gx), Math.floor(gy), 41), up = 1 - gy / 512;
          if (h > 0.25 + up * 0.55) continue;
          ctx.fillStyle = h < 0.12 ? '#ffffff' : h < 0.3 ? AZUL.pale : AZUL.light;
          ctx.fillRect(gx, gy, q, q);
        }
      }
    },
    nacelle: { bg: AZUL.blue, art: (ctx) => label(ctx, 'azul', 'italic bold 34px Arial, sans-serif', '#ffffff', 120) }
  }
};

/** Iberia's symbol, simplified: a red sweep over a yellow one, r across, its point toward dir. */
function ibSymbol(ctx, cx, cy, r, dir) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(dir * r, r);
  ctx.fillStyle = IB.red;
  ctx.beginPath(); ctx.moveTo(-0.5, 0.05); ctx.quadraticCurveTo(-0.1, -0.6, 0.55, -0.5); ctx.quadraticCurveTo(0.05, -0.3, -0.2, 0.15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = IB.yellow;
  ctx.beginPath(); ctx.moveTo(-0.45, 0.25); ctx.quadraticCurveTo(0.0, -0.15, 0.5, -0.1); ctx.quadraticCurveTo(0.1, 0.05, -0.1, 0.5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** White, the window line, doors, the cockpit windows, the livery's titles on both sides, the registration. */
function liveryTex(L) {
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
      for (let x = -16.4; x < DOORS[0] - 0.9; x += 0.533) {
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
      // Cockpit windows: the windscreen (its front edge raked back along the centre post), the
      // sliding window and the smaller aft one, bottoms on one line, each in a thin dark frame
      ctx.fillStyle = '#1a2129'; ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      const pane = (pts) => { shape(pts); ctx.stroke(); };
      pane([[19.74, 3.37], [20.7, 3.36], [20.5, 3.84], [19.78, 3.86]]);
      pane([[19.1, 3.37], [19.62, 3.37], [19.66, 3.87], [19.12, 3.87]]);
      pane([[18.47, 3.4], [18.98, 3.38], [18.98, 3.85], [18.52, 3.83]]);
      // Titles above the windows, reading forward on both sides (the canvas has about 46 px a metre
      // along the body and 40 round it: squeezed so letters keep their shape), the registration
      const title = (x, y, draw) => { ctx.save(); ctx.translate(px(x), ty(tAt(x, y))); if (side < 0) ctx.scale(-1, -1); ctx.scale(1, 0.86); draw(ctx); ctx.restore(); };
      L.body(title);
      title(-17.2, 3.9, (c) => label(c, L.reg, 'bold 16px Arial, sans-serif', '#4a5157', 70));
    });
  }, { height: H, res: [0.5, 1] });   // drawn at 2048 x 512, kept at 1024 x 512: these planes stand 30 m and more away
}

/** The fin's canvas: each half is one side in elevation (FIN_BOX), painted by the livery. */
function finTex(L) {
  const { x0, x1, y0 } = FIN_BOX, S = 512 / (x1 - x0);
  return Assets.canvasTex(1024, (ctx) => {
    [1, -1].forEach((side) => {
      ctx.save(); ctx.beginPath(); ctx.rect(side > 0 ? 0 : 512, 0, 512, 512); ctx.clip();
      const P = (x, y) => [side > 0 ? (x - x0) * S : 512 + (x1 - x) * S, 512 - (y - y0) * S];
      L.fin(ctx, P, side, S);
      ctx.restore();
    });
  }, { height: 512, res: 0.5 });
}

/** The nacelles: the livery's colour, its art on both sides, the exhaust's grey band. */
function nacelleTex(L) {
  return Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = L.nacelle.bg; ctx.fillRect(0, 0, w, h);
    // (a lathe's u runs round the axis, v along it from the intake)
    [0.25, 0.75].forEach((u) => { ctx.save(); ctx.translate(w * u, h * 0.55); ctx.rotate(Math.PI / 2); L.nacelle.art(ctx); ctx.restore(); });
    ctx.fillStyle = '#9aa0a6'; ctx.fillRect(0, h * 0.93, w, h * 0.07);
  }, { height: 256 });
}
