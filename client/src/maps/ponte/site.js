/**
 * The road deck and its edges: asphalt with lane markings and the bridge's
 * open steel grating down the middle lanes, the railings (torn in places),
 * the maintenance walkways outside them, lamp posts, and the two ends of the
 * stretch: a wall of shipping containers at the Lisbon (Alpha, -X) end, and a
 * low barricade at the Almada (Bravo, +X) end, where the deck has fallen away
 * just behind it. The bridge's structure (truss, hangers, cables, towers) is
 * in bridge.js.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, HALF_Z, OPS, RAIL } from './layout.js';
import { ponteMats } from './materials.js';
import { LAWN } from './show-house.js';
import { sandWall, tornRail } from './wreckage.js';

/** Where the deck slab ends on each side (the walkway runs from the railing to here). */
export const DECK_EDGE = 30;

export function ground(B, M) {
  const P = ponteMats();
  // Road surface under the play area and a little beyond (bridge.js builds the deck past it)
  B.vis(B.plane(HALF_X * 2 + 3, DECK_EDGE * 2), P.road, 0, 0, 0, { cast: false });
  // The real bridge's middle lanes are open steel grating: here the two lanes either side of the centre line
  B.vis(B.plane(HALF_X * 2 + 3, 7.4), P.grate, 0, 0.006, 0, { cast: false });
  const joint = B.markMat(0x2a2c2f);
  // Lane markings: double centre line, dashed lanes, solid edge lines; a kerb and the walkway beyond the railing
  // (never under the houses and their lawns: those are 1 to 3 cm thick, and the lines' polygon offset showed
  // them through at a grazing angle)
  const stripe = (x0, x1, z, width) => B.vis(B.plane(+(x1 - x0).toFixed(3), width), P.line, (x0 + x1) / 2, 0.012, z, { cast: false });
  const paint = (x0, x1, z, width) => {
    if (Math.abs(z) >= LAWN.edge + 0.1) return stripe(x0, x1, z, width);
    const cuts = [[-OPS.front - OPS.depth, -OPS.front], [OPS.front, OPS.front + OPS.depth]];
    let a = x0;
    for (const [c0, c1] of cuts) {
      if (c1 <= a || c0 >= x1) continue;
      if (c0 > a) stripe(a, c0, z, width);
      a = Math.max(a, c1);
    }
    if (x1 > a) stripe(a, x1, z, width);
  };
  [-0.18, 0.18].forEach((z) => paint(-HALF_X - 1.5, HALF_X + 1.5, z, 0.12));
  [-3.7, 3.7, -7.6, 7.6, -11.5, 11.5, -15.4, 15.4, -19.3, 19.3].forEach((z) => {
    for (let x = -HALF_X - 1.5; x < HALF_X + 1.5; x += 9) paint(x, Math.min(x + 4, HALF_X + 1.5), z, 0.14);
  });
  [-23.2, 23.2].forEach((z) => stripe(-HALF_X - 1.5, HALF_X + 1.5, z, 0.18));
  [-1, 1].forEach((sz) => {
    B.vis(Assets.boxGeo(HALF_X * 2 + 3, 0.22, 0.35), P.conc, 0, 0.11, sz * (HALF_Z - 1.2), { tint: 0xc9c3b7, cast: false });   // kerb
    B.vis(Assets.boxGeo(HALF_X * 2 + 3, 0.12, DECK_EDGE - HALF_Z), P.grate, 0, 0.06, sz * (HALF_Z + DECK_EDGE) / 2, { cast: false });
  });
  // Sealed cracks, and the steel expansion joints across the road
  [[-12.5, -13.2, 7, 0.4], [9.5, -24, 5, 2.1], [13.6, 11.8, 7, 3.3], [-5.5, 13.2, 6, 1.2], [-31, 16.5, 7, 2.6], [26.5, -15.5, 6, 5.2], [-17, 22.4, 5, 4.1], [3.5, 8.9, 5, 0.1], [-26.5, -22, 6, 3.6], [21, 23.2, 5, 5.9]]
    .forEach(([x, z, size, ry]) => B.vis(B.plane(1, 1), P.crack, x, 0.013, z, { sx: size, sz: size, ry, cast: false, keepUV: true }));
  [-15, 15].forEach((x) => [-1, 1].forEach((sz) => B.line(x, sz * 3.7, x, sz * (HALF_Z - 1.4), 0.3, joint, 0.016)));
  // Team-coloured hatching painted in front of each house (white stripes, tinted per team)
  const stripes = B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = -w; i < w * 2; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0); ctx.lineTo(i + 24 - h, h); ctx.lineTo(i - h, h); ctx.closePath(); ctx.fill(); }
  }, 256, 256);
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.repeat.set(1, 2.5);
  const hatch = (tint) => new THREE.MeshStandardMaterial({ map: stripes, color: tint, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  B.vis(B.plane(2.4, 6), hatch(0x48a6ff), -(OPS.front - 1.8), 0.014, 0, { cast: false, keepUV: true });
  B.vis(B.plane(2.4, 6), hatch(0xf26464), OPS.front - 1.8, 0.014, 0, { cast: false, keepUV: true });
}

// ------------------------------------------------------------------
/** Railing height per 4 m bay (from x = -HALF_X): the low ones were torn by the blasts, and zombies climb in there. */
export const FENCE = {
  [-1]: [RAIL, RAIL, RAIL, RAIL, 0.5, RAIL, 0.4, 0.35, 0.55, 0.4, RAIL, 0.45, RAIL, 0.6, RAIL, RAIL, RAIL, RAIL],
  [1]: [RAIL, RAIL, RAIL, 0.55, RAIL, 0.45, 0.35, RAIL, 0.35, 0.5, 0.4, RAIL, 0.5, RAIL, RAIL, RAIL, RAIL, RAIL]
};
export const FULL = RAIL;
/** Steel plates welded over the railing (x, side): the zombies wall racks hang on two of them. */
export const PLATES = [[6, -1], [-20, -1], [-6.4, 1], [20, 1]];
const plated = (x0, sz) => PLATES.some(([x, s]) => s === sz && x > x0 - 1.4 && x < x0 + 5.4);

export function perimeter(B, M) {
  const P = ponteMats();
  const steel = { tint: 0x8d949a, surface: 'metal' };
  // Railings: posts, three rails and a guard rail on the road side; torn bays keep bent stubs
  [-1, 1].forEach((sz) => {
    const zr = sz * (HALF_Z + 0.3);
    FENCE[sz].forEach((h, i) => {
      const x0 = -HALF_X + i * 4, x1 = x0 + 4, xm = x0 + 2;
      B.vis(Assets.boxGeo(0.12, RAIL + 0.1, 0.12), M.steel, x0 + 0.06, (RAIL + 0.1) / 2, zr, steel);
      if (h >= RAIL) {
        [0.45, 0.85, RAIL].forEach((y) => B.vis(Assets.boxGeo(4, 0.07, 0.07), M.steel, xm, y, zr, steel));
        for (let x = x0 + 0.5; x < x1; x += 0.5) B.vis(Assets.boxGeo(0.03, RAIL - 0.45, 0.03), M.steel, x, (RAIL + 0.45) / 2, zr, { ...steel, cast: false });
      } else {
        tornRail(B, M, x0, x1, zr, sz, [0.45, 0.85, RAIL], i * 2 + (sz > 0 ? 1 : 0));
      }
      B.collider(xm, h / 2, zr, 4, h, 0.2, 0, { surface: 'metal', shot: false, map: false });
    });
    B.vis(Assets.boxGeo(0.12, RAIL + 0.1, 0.12), M.steel, HALF_X - 0.06, (RAIL + 0.1) / 2, zr, steel);
    // Kerb (a collider you step onto)
    B.collider(0, 0.11, sz * (HALF_Z - 1.2), HALF_X * 2, 0.22, 0.35, 0, { shot: false, map: false });
    PLATES.filter(([, s]) => s === sz).forEach(([x]) => {
      B.box(x, 1.25, sz * (HALF_Z + 0.25), 2.8, 2.5, 0.08, P.steel, { tint: 0x8c8378, surface: 'metal' });
      [-1.3, 1.3].forEach((dx) => B.vis(Assets.boxGeo(0.1, 2.6, 0.12), M.steel, x + dx, 1.3, sz * (HALF_Z + 0.3), { tint: 0x3f4347 }));
    });
    // Guard rail (W-beam) on short posts along the kerb, broken where the railing is torn, and missing
    // in front of the zombies perk machine on the north walkway (zombies/places/ponte.js perkSpots, x = -14)
    FENCE[sz].forEach((h, i) => {
      const x0 = -HALF_X + i * 4;
      if (h < RAIL || plated(x0, sz) || (sz < 0 && x0 < -14 && x0 + 4 > -14)) return;
      B.vis(Assets.boxGeo(4, 0.32, 0.08), M.steel, x0 + 2, 0.62, sz * (HALF_Z - 0.85), { tint: 0xb4b9bd });
      B.vis(Assets.boxGeo(0.1, 0.62, 0.1), M.steel, x0 + 2, 0.31, sz * (HALF_Z - 0.75), { tint: 0x6b7075 });
      B.collider(x0 + 2, 0.39, sz * (HALF_Z - 0.82), 4, 0.78, 0.16, 0, { surface: 'metal', map: false });
    });
  });
  // Lamp posts along both kerbs (all dead but three, LIT, at night); the north and south runs are offset
  [-1, 1].forEach((sz) => { for (let x = -32 + (sz > 0 ? 8 : 0); x <= 32; x += 16) lampPost(B, M, x, sz * (HALF_Z - 0.6), -sz, (x * 7 + sz * 3) % 5 === 0, LIT[sz < 0 ? 'north' : 'south'].includes(x)); });

  ends(B, M);
  // Invisible walls so nothing leaves the play area (the railings are low: nobody jumps off the bridge)
  B.collider(0, 6, -HALF_Z - 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  B.collider(0, 6, HALF_Z + 1.2, HALF_X * 2 + 4, 12, 1, 0, { map: false });
  [-1, 1].forEach((s) => B.collider(s * (HALF_X + 0.9), 6, 0, 1.2, 12, HALF_Z * 2 + 4, 0, { map: false }));
}

/** The lamps that still burn (their x along each kerb), spread so no two light the same stretch. */
const LIT = { north: [0], south: [-24, 24] };
/** A burning street lamp: sodium orange, shining down. */
const STREET = { lamp: 60, lampColor: 0xffb765, lampTo: [0, -1, 0], night: true, halo: 2.6 };
/** Street lamp: a tapered post with an arm reaching over the road; `tilt` leaves the head hanging askew, `lit`: it still burns at night. */
function lampPost(B, M, x, z, dir, tilt, lit) {
  const grey = { tint: 0x7d8288 };
  B.vis(Assets.cylGeo(0.07, 0.12, 8, 8), M.steel, x, 4, z, grey);
  B.vis(Assets.boxGeo(0.08, 0.08, 1.6), M.steel, x, 7.9, z + dir * 0.75, { ...grey, rx: dir * 0.12 });
  B.vis(Assets.boxGeo(0.28, 0.12, 0.6), lit ? M.nightLamp : M.deadLamp, x, 7.95, z + dir * 1.55, { rx: tilt ? 0.9 : 0, ...(lit ? STREET : {}) });
  B.collider(x, 4, z, 0.22, 8, 0.22, 0, { surface: 'metal', map: false });
}

/**
 * The ends of the stretch. Alpha (Lisbon, -X): two rows of shipping containers stacked across the road,
 * sandbags and a steel door panel at the foot. Bravo (Almada, +X): a single row of containers with
 * sandbags on top, and right behind it the deck's torn edge (the fallen section is in bridge.js).
 * Both inner faces are at |x| = HALF_X; the zombies wall racks hang on them at z = -5.
 */
function ends(B, M) {
  const colors = [0x2a5aa6, 0xb8452c, 0x3f7a34, 0xc49a2c, 0x5a5f66, 0x8a3a6a, 0xd8d4cc];
  [-1, 1].forEach((s) => {
    // 40- and 20-foot containers end to end across the deck (the upper row of the Alpha wall is staggered)
    const rows = s < 0 ? [[12.2, 12.2, 6.1, 12.2, 12.2], [6.1, 12.2, 12.2, 12.2, 12.2]] : [[12.2, 6.1, 12.2, 12.2, 12.2]];
    rows.forEach((lens, r) => {
      let z = -HALF_Z - 1.4;
      lens.forEach((len, k) => {
        container(B, M, s * (HALF_X + 1.22), r * 2.6, z + len / 2, len, colors[(k * 3 + r * 2 + (s > 0 ? 1 : 0)) % colors.length], s);
        z += len + 0.05;
      });
    });
    // Sandbags along the foot of the containers (clear of the rack, which hangs at z = -5)
    [-18, -11, 7, 15].forEach((z) => sandWall(B, M, s * (HALF_X - 0.5), z, Math.PI / 2, 3.2, 3, s));
    // Wire along the top of the low Bravo barricade
    if (s > 0) B.props.wire(HALF_X + 1.2, -HALF_Z - 1, HALF_X + 1.2, HALF_Z + 1, 2.95, 0.3);
    // Team colour band and a painted sign on the inner face
    B.vis(Assets.boxGeo(0.06, 0.5, 20), M.paint, s * (HALF_X - 0.02), 2.0, 0, { tint: s < 0 ? 0x2f7fe0 : 0xd24343 });
    const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: s < 0 ? 'LISBOA' : 'ALMADA', y: 0.5, size: 0.62 }], { w: 1024, h: 220, bg: '#1c2a44', fg: '#e9e4d8' }), roughness: 0.7 });
    B.vis(Assets.boxGeo(0.06, 0.9, 4.2), sign, s * (HALF_X - 0.05), 1.0, 9.5, { keepUV: true, cast: false, ry: s < 0 ? Math.PI : 0 });
  });
}

/** 40-foot shipping container lying along Z (corrugated sides, end doors), its inner face toward the map. */
function container(B, M, x, y, z, len, tint, s) {
  B.boxMM(x - 1.22, y, z - len / 2, x + 1.22, y + 2.59, z + len / 2, M.corr, { tint, surface: 'metal' });
  // (the end frames stand 1 cm proud of the box's ends: flush, the two faces flickered through each other)
  [-1, 1].forEach((e) => B.vis(Assets.boxGeo(2.5, 2.65, 0.1), M.steel, x, y + 1.3, z + e * (len / 2 - 0.04), { tint: 0x2b2e31 }));
  B.vis(Assets.boxGeo(2.5, 0.12, len), M.steel, x, y + 2.6, z, { tint: 0x3a3d40 });
  B.vis(Assets.boxGeo(0.04, 0.4, len * 0.6), M.paint, x - s * 1.23, y + 2.15, z, { tint: 0xe9e4d8, cast: false });
}
