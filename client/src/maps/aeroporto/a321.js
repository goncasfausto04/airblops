/**
 * TAP A321neos in the background: parked nose-in at the stands east of the play
 * area, one holding short of the runway, one taxiing along the taxiway, and one
 * taking off every minute and a half.
 *
 * The model is a three.js group (nose toward +X, wheels on y = 0, about 44.5 m
 * long and 35.8 m across the sharklets) in the airline's colours: white with
 * green titles, a green tail with a red sweep. Its materials have no vertex
 * colours, so a copy can be batched with the scenery (B.group) or baked into
 * its own meshes to move (Assets.bakeGroup).
 *
 * API: parkedA321s(B), movingA321s(B), updateA321s(dt)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { airfoilLoft, fuselageLoft, latheX } from '../../world/aircraft.js';

const NOSE = 22, TAIL = -22.5, LEN = NOSE - TAIL;
const STATIONS = [
  [-22.5, 0.15, 0.2, 4.6], [-21.5, 0.5, 0.6, 4.4], [-19.5, 1.05, 1.15, 4.1], [-17, 1.55, 1.65, 3.75], [-14, 1.9, 1.98, 3.4],
  [-11, 1.98, 2.05, 3.3], [14, 1.98, 2.05, 3.3], [16, 1.9, 1.95, 3.25], [18, 1.68, 1.7, 3.15], [19.5, 1.38, 1.38, 3.05],
  [20.6, 1.0, 0.98, 2.95], [21.5, 0.55, 0.52, 2.85], [22, 0.06, 0.06, 2.8]
];
const ROOT = { le: 3.2, te: -3.0, z: 1.9, y: 1.95, h: 0.75 }, TIP = { le: -4.6, te: -6.0, z: 16.9, y: 3.0, h: 0.18 };
const ENGINE = { z: 5.75, intake: 4.1, len: 4.3, y: 1.62 };
const GREEN = '#1f9a52', RED = '#d4152a';

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    skin: new THREE.MeshStandardMaterial({ map: liveryTex(), roughness: 0.35, metalness: 0.15 }),
    fin: new THREE.MeshStandardMaterial({ map: finTex(), roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide }),
    wing: new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide }),
    nacelle: new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.3, metalness: 0.2 }),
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
  add(Assets.getGeo('a321Body', () => fuselageLoft(STATIONS, { seg: 28, x0: TAIL, length: LEN })), m.skin);
  [-1, 1].forEach((s) => {
    const at = (p) => ({ ...p, z: p.z * s });
    add(Assets.getGeo(`a321Wing${s}`, () => airfoilLoft(at(ROOT), at(TIP), 10)), m.wing);
    add(Assets.getGeo(`a321Sharklet${s}`, () => airfoilLoft({ le: TIP.le - 0.1, te: TIP.te, y: TIP.y, z: s * TIP.z, h: 0.2 }, { le: TIP.te + 0.1, te: TIP.te - 0.6, y: TIP.y + 2.4, z: s * (TIP.z + 0.5), h: 0.1 }, 6, true)), m.wing);
    add(Assets.getGeo(`a321Stab${s}`, () => airfoilLoft({ le: -17, te: -21.2, z: s * 1.0, y: 4.25, h: 0.4 }, { le: -20.2, te: -21.9, z: s * 6.2, y: 4.65, h: 0.12 }, 8)), m.wing);
    // Engine: nacelle, intake disc, pylon
    const z = s * ENGINE.z;
    add(Assets.getGeo('a321Nacelle', () => latheX([[0.98, 0], [1.1, 0.15], [1.12, 1.4], [1.0, 3.0], [0.68, 3.8], [0.4, ENGINE.len]], 20, -1)), m.nacelle, ENGINE.intake, ENGINE.y, z);
    add(Assets.getGeo('a321Fan', () => new THREE.CircleGeometry(0.98, 20).rotateY(Math.PI / 2)), m.dark, ENGINE.intake - 0.25, ENGINE.y, z);
    add(Assets.boxGeo(3.4, 0.6, 0.3), m.nacelle, ENGINE.intake - 2.4, ENGINE.y + 1.1, z);
    // Main gear
    [-0.42, 0.42].forEach((dz) => add(Assets.getGeo('a321Wheel', () => new THREE.CylinderGeometry(0.58, 0.58, 0.36, 14).rotateX(Math.PI / 2)), m.dark, -1.6, 0.58, s * 3.8 + dz));
    add(Assets.cylGeo(0.13, 0.13, 1.4, 8), m.wing, -1.6, 1.3, s * 3.8);
  });
  add(Assets.getGeo('a321Fin', () => airfoilLoft({ le: -14.5, te: -21.6, y: 4.9, z: 0, h: 0.6 }, { le: -19.9, te: -22.4, y: 11.7, z: 0, h: 0.2 }, 10, true)), m.fin);
  add(Assets.getGeo('a321Belly', () => new THREE.SphereGeometry(1, 16, 8)), m.skin, 0.1, 1.55, 0, [0, 0, 0], [6.2, 0.75, 1.75]);
  [-0.18, 0.18].forEach((dz) => add(Assets.getGeo('a321NoseWheel', () => new THREE.CylinderGeometry(0.4, 0.4, 0.24, 12).rotateX(Math.PI / 2)), m.dark, 16.6, 0.4, dz));
  add(Assets.cylGeo(0.1, 0.1, 1.1, 8), m.wing, 16.6, 0.95, 0);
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
/** White with windows, door outlines, the cockpit windows and the green and red titles on both sides. */
function liveryTex() {
  const W = 2048, H = 512, px = (x) => ((x - TAIL) / LEN) * W, py = (t) => (t / (Math.PI * 2)) * H;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#f1f2f4'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#d9dcdf'; ctx.fillRect(0, py(Math.PI - 0.5), W, py(1.0));
    [1, -1].forEach((side) => {
      const ty = (t) => py(side > 0 ? t : Math.PI * 2 - t);
      ctx.fillStyle = '#20252c';
      for (let x = -15.6; x < 16.4; x += 0.82) {
        if ([-12.3, 5.6, 16.6].some((d) => Math.abs(x - d) < 0.9)) continue;
        ctx.fillRect(px(x) - 4, ty(1.42) - 6, 7, 11);
      }
      ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = 2;
      [-19.2, -12.3, 5.6, 16.6].forEach((x) => ctx.strokeRect(px(x) - 18, ty(1.75) - 2, 36, py(0.62)));
      ctx.fillStyle = '#16191d';
      ctx.beginPath();
      [[19.6, 1.0], [20.1, 0.72], [20.9, 0.66], [21.3, 0.88], [20.7, 1.08]].forEach(([x, t], k) => (k ? ctx.lineTo(px(x), ty(t)) : ctx.moveTo(px(x), ty(t))));
      ctx.closePath(); ctx.fill();
      // Titles: "TAP" in green, "AIR PORTUGAL" in red, above the window line ahead of the wing
      const title = (text, x, size, color) => {
        ctx.save(); ctx.translate(px(x), ty(0.95)); if (side < 0) ctx.scale(-1, -1);
        ctx.fillStyle = color; ctx.font = `bold ${size}px "Arial Black", "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 0);
        ctx.restore();
      };
      title('TAP', 7.6, 64, GREEN);
      title('AIR PORTUGAL', 12.4, 34, RED);
    });
  }, { height: H });
}

/** Tail: green, a red sweep along the bottom, "TAP" in white on both sides. */
function finTex() {
  return Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = GREEN; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.moveTo(0, w * 0.74); ctx.quadraticCurveTo(w * 0.5, w * 0.96, w, w * 0.72); ctx.lineTo(w, w); ctx.lineTo(0, w); ctx.fill();
    // u runs from the leading edge aft on one side and forward on the other: both read mirrored, so mirror the text
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 84px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [0.25, 0.75].forEach((u) => { ctx.save(); ctx.translate(w * u, w * 0.45); ctx.scale(-1, 1); ctx.fillText('TAP', 0, 0); ctx.restore(); });
  });
}
