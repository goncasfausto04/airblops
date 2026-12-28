/**
 * Centre piece: a double-decker city bus that skidded across the lanes and
 * burnt out. Both decks are walkable. The lower deck is a crossing between
 * the two halves of the map (a door on the +X side, a blast hole on the -X
 * side, both at z = 0), and two staircases lead to the upper deck, whose
 * empty window frames overlook both lanes of cover.
 *
 * Axis along Z, front toward -Z. The layout is point-symmetric (turned 180°
 * it is the same), so neither team has the better side: the front door
 * (+X) mirrors a blown-out panel at the rear (-X), and the front staircase
 * (along -X, climbing toward the middle) mirrors the rear one.
 *
 * Colliders: the solid panels block bullets; the empty window bands block
 * movement only, so you can shoot through the windows but not climb out.
 * Bullets stop where something is seen: window posts, torn flaps and each
 * seat have shapes of their own for them (SHOT), apart from the plain boxes
 * that stop movement.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { baseShade, tyreContact } from '../ground-shadows.js';
import { BUS } from './layout.js';
import { scorch } from './wreckage.js';

const L = BUS.halfLen, W = BUS.halfW, I = BUS.inner;
const BANDS = { skirt: 1.25, lowWin: 2.32, upWin: 2.95, roofBand: 3.95 };
/** Front and rear axles (z). */
const ARCHES = [-3.4, 2.9];
const CREAM = 0xd9d3c3, STRIPE = 0xc4532c, TEAL = 0x1f5c66, SOOT = 0x3a3632;
/**
 * How far out each layer of the body reaches past W on the sides and past L on the ends. Every layer has a plane
 * of its own, 4 mm from the next: two of them in one plane flicker (round 107). The end walls wrap the sides'
 * ends, and posts, seals and door frames stand further out in that order, on the inside too.
 */
const OUT = { stripe: 0.004, end: 0.008, endStripe: 0.012, post: 0.016, seal: 0.02, frame: 0.024 };
/** A collider for bullets only. */
const SHOT = { move: false, map: false };
/** Half a wheel arch's width (z), and the top of its opening. */
const ARCH = { half: 0.62, top: 1.05 };
/** A layer of a side wall: [thickness, x of its middle], from `inn` inside the panel's inner face to `out` past W. */
const layer = (s, out, inn = out) => [0.08 + out + inn, s * (W - 0.04 + (out - inn) / 2)];

export function bus(B, M) {
  const ST = BUS.stair, len = ST.steps * ST.run;
  // Stairwells run 0.75 m past the stair foot: headroom for someone coming down (the slab edge would hit their head)
  const holes = { front: [-I, -I + ST.width, -ST.foot - 0.75, -ST.foot + len], rear: [I - ST.width, I, ST.foot - len, ST.foot + 0.75] };
  const body = (tint, k) => ({ tint: Assets.hash(k, 3, 7) < 0.3 ? new THREE.Color(tint).lerp(new THREE.Color(SOOT), 0.55) : tint, surface: 'metal' });

  // ---- Sides: openings at floor level are [z0, z1] (door +X front and middle; blast holes -X middle and rear)
  sideWall(B, M, 1, [[-5.25, -4.1], [-0.8, 0.8]], body);
  sideWall(B, M, -1, [[-0.8, 0.8], [4.1, 5.25]], body);
  // Torn panel flaps around the blast holes: [side, edge z, the hole's way from the edge, peel angle, length].
  // Peeled back over the wall beside the hole and held close to it (under 0.25 m out, where no body reaches),
  // never swung into the opening: there they would be a surface you walk through.
  [[-1, -0.8, 1, 0.3, 0.5], [-1, 0.8, -1, 0.22, 0.5], [-1, 4.1, 1, 0.28, 0.5], [-1, 5.25, -1, 0.2, 0.3]].forEach(([s, z, d, a, len], k) => {
    const out = s * (W + 0.03 + (len / 2) * Math.sin(a)), along = z - d * (len / 2) * Math.cos(a);
    B.vis(Assets.boxGeo(0.04, 0.9, len), M.paint, out, 0.9 + k * 0.15, along, { ry: -s * d * a, rz: 0.08, tint: k % 2 ? CREAM : SOOT });
    B.collider(out, 0.9 + k * 0.15, along, 0.04, 0.9, len, -s * d * a, { ...SHOT, surface: 'metal' });
  });

  // ---- Ends: front (windscreen and the upper front window broken out), rear (engine panel, small upper window)
  endWall(B, M, -1, [[0, 1.1, true], [1.1, 2.15, false], [2.15, 2.75, true], [2.75, BANDS.roofBand, false], [BANDS.roofBand, BUS.top, true]]);
  endWall(B, M, 1, [[0, 2.15, true], [2.15, 3.05, true], [3.05, 3.85, false], [3.85, BUS.top, true]]);
  // Front details: bumper, dead headlights, grille, destination boards front and back
  B.vis(Assets.boxGeo(2.6, 0.35, 0.16), M.rubber, 0, 0.45, -L - 0.04, {});
  [-0.9, 0.9].forEach((x) => B.vis(Assets.boxGeo(0.32, 0.2, 0.05), M.deadLamp, x, 0.85, -L - 0.03, { cast: false }));
  B.vis(Assets.boxGeo(1.2, 0.3, 0.04), M.dark, 0, 0.82, -L - 0.03, { cast: false });
  const dest = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: '753  ALMADA', y: 0.55, size: 0.62 }], { w: 1024, h: 160, bg: '#121416', fg: '#e8a23a' }), roughness: 0.6, emissive: 0x2a1a05 });
  B.vis(Assets.boxGeo(1.9, 0.34, 0.03), dest, 0, 2.45, -L - 0.03, { keepUV: true, cast: false, ry: Math.PI });
  B.vis(Assets.boxGeo(1.2, 0.26, 0.03), dest, 0, 2.6, L + 0.03, { keepUV: true, cast: false });

  // ---- Running gear: wheels in the arches, the front +X tyre flat. Only a tyre's outer 10 cm is built: the rest
  // would stand in the lower deck. A dark lining closes each arch behind it, where the side's collider stops bullets.
  baseShade(B, 0, 0, 2 * W + 1, 2 * L + 1.8);
  [[ARCHES[0], 0], [ARCHES[1], 1]].forEach(([z, rear]) => [-1, 1].forEach((s) => {
    const flat = !rear && s > 0;
    tyreContact(B, s * (W - (rear ? 0.27 : 0.18)), z, 0.5, rear ? 0.5 : 0.32, Math.PI / 2);
    B.vis(Assets.cylGeo(0.5, 0.5, 0.1, 16), M.rubber, s * (W - 0.07), flat ? 0.42 : 0.5, z, { rz: Math.PI / 2, sy: 1, sx: flat ? 0.84 : 1 });
    B.vis(Assets.boxGeo(0.064, ARCH.top - 0.28, ARCH.half * 2 + 0.02), M.dark, s * (I - 0.028), (ARCH.top + 0.32) / 2, z, { cast: false });
    B.vis(Assets.cylGeo(0.26, 0.26, 0.04, 12), M.steel, s * (W - 0.01), flat ? 0.42 : 0.5, z, { rz: Math.PI / 2, tint: 0x8a8f94 });
  }));
  B.vis(Assets.boxGeo(2.3, 0.3, L * 2 - 0.4), M.dark, 0, 0.22, 0, { cast: false });

  // ---- Floors: the lower floor (a step up from the road), and the slab between the decks with the two stairwells
  B.collider(0, BUS.floor / 2, 0, I * 2, BUS.floor, L * 2 - 0.16, 0, { surface: 'metal', map: false });
  B.vis(Assets.boxGeo(I * 2, 0.02, L * 2 - 0.16), M.rubber, 0, BUS.floor - 0.01, 0, { tint: 0x3c4046, cast: false });
  const slabRects = [
    [-I, I, -L + 0.08, holes.front[2]], [holes.front[1], I, holes.front[2], holes.front[3]], [-I, I, holes.front[3], holes.rear[2]],
    [-I, holes.rear[0], holes.rear[2], holes.rear[3]], [-I, I, holes.rear[3], L - 0.08]
  ];
  slabRects.forEach(([x0, x1, z0, z1]) => {
    B.collider((x0 + x1) / 2, (BUS.slab + BUS.upper) / 2, (z0 + z1) / 2, x1 - x0, BUS.upper - BUS.slab, z1 - z0, 0, { surface: 'metal', map: false });
    B.vis(Assets.boxGeo(x1 - x0, 0.12, z1 - z0), M.interior, (x0 + x1) / 2, BUS.slab + 0.06, (z0 + z1) / 2, { cast: false });
    B.vis(Assets.boxGeo(x1 - x0, 0.02, z1 - z0), M.rubber, (x0 + x1) / 2, BUS.upper - 0.01, (z0 + z1) / 2, { tint: 0x3c4046, cast: false });
  });
  // Ceiling of the upper deck and the roof
  B.vis(Assets.boxGeo(I * 2, 0.04, L * 2 - 0.16), M.interior, 0, BUS.roof + 0.02, 0, { cast: false });
  B.box(0, (BUS.roof + BUS.top) / 2 + 0.02, 0, W * 2, BUS.top - BUS.roof - 0.04, L * 2, M.paint, { tint: CREAM, surface: 'metal', bevel: 0.08 });
  for (let z = -4; z <= 4; z += 2.6) [BUS.slab - 0.01, BUS.roof - 0.005].forEach((y) => B.vis(Assets.boxGeo(0.12, 0.02, 0.7), M.deadLamp, 0, y, z, { cast: false }));
  // Pale lining inside the solid bands (the outer panels are in the bus's livery)
  [-1, 1].forEach((s) => [[BUS.upper, BANDS.upWin], [BANDS.roofBand, BUS.roof]].forEach(([y0, y1]) => {
    B.vis(Assets.boxGeo(0.02, y1 - y0, L * 2 - 0.2), M.interior, s * (I - 0.01), (y0 + y1) / 2, 0, { cast: false });
  }));

  // ---- Staircases (point-symmetric), with rails around the stairwells upstairs
  busStairs(B, M, -I + ST.width / 2, -ST.foot, 1);
  busStairs(B, M, I - ST.width / 2, ST.foot, -1);
  [[holes.front, 1], [holes.rear, -1]].forEach(([[x0, x1, z0, z1], dir]) => {
    const railX = dir > 0 ? x1 + 0.03 : x0 - 0.03, endZ = dir > 0 ? z0 - 0.03 : z1 + 0.03, half = (z1 - z0) * 0.55;
    const rz = dir > 0 ? z0 + half / 2 : z1 - half / 2;
    B.collider(railX, BUS.upper + 0.5, rz, 0.06, 1.0, half, 0, { shot: false, surface: 'metal', map: false });
    B.collider((x0 + x1) / 2, BUS.upper + 0.5, endZ, x1 - x0, 1.0, 0.06, 0, { shot: false, surface: 'metal', map: false });
    B.vis(Assets.boxGeo(0.05, 0.05, half), M.steel, railX, BUS.upper + 0.98, rz, { tint: 0xe2b52c });
    B.vis(Assets.boxGeo(x1 - x0, 0.05, 0.05), M.steel, (x0 + x1) / 2, BUS.upper + 0.98, endZ, { tint: 0xe2b52c });
    [rz - half / 2, rz + half / 2].forEach((z) => B.vis(Assets.boxGeo(0.05, 1.0, 0.05), M.steel, railX, BUS.upper + 0.5, z, { tint: 0xe2b52c }));
  });

  // ---- Lower deck: the driver's cab at the front (-X), a bench at the rear (+X), single seats along the sides
  const F0 = BUS.floor;
  B.box(-(I + 0.35) / 2, F0 + 0.5, -L + 0.08 + (L - 0.08 - 4.85) / 2, I - 0.35, 1.0, L - 0.08 - 4.85, M.paint, { tint: 0x2c3036, surface: 'metal' });
  B.vis(Assets.getGeo('busWheel', () => new THREE.TorusGeometry(0.22, 0.03, 6, 16)), M.rubber, -0.78, F0 + 1.15, -4.95, { rx: 1.1 });
  B.box((I + 0.35) / 2, F0 + 0.45, L - 0.08 - (L - 0.08 - 4.85) / 2, I - 0.35, 0.9, L - 0.08 - 4.85, M.seat, { surface: 'fabric', bevel: 0.04 });
  seatRow(B, M, 1, -3.6, -1.3, 0.5, F0);
  seatRow(B, M, -1, 1.3, 3.6, 0.5, F0);
  // Grab poles (yellow), clear of the aisle
  [[1.12, -0.95], [-1.12, 0.95], [0.3, 3.0], [-0.3, -3.0]].forEach(([x, z]) => B.vis(Assets.cylGeo(0.025, 0.025, BUS.slab - F0, 6), M.steel, x, (F0 + BUS.slab) / 2, z, { tint: 0xe2b52c, cast: false }));

  // ---- Upper deck: pairs of seats either side of the aisle (crouch cover), clear of the stair landings
  const U = BUS.upper;
  [[-1, -5.35, -4.78], [-1, -0.5, 3.85], [1, -3.85, 0.5], [1, 4.78, 5.35]].forEach(([s, z0, z1]) => seatRow(B, M, s, z0, z1, 0.55, U));

  // ---- Soot and scorch around the bus on the road
  scorch(B, -2.4, 2.6, 4.2, 0.5);
  scorch(B, 2.0, -3.4, 3.2, 1.9);
}

/**
 * One side of the bus at x = s * (W - 0.04). doors: [z0, z1] ranges open from the road to the top of the
 * lower windows. Panels below the windows, between the decks and above the upper windows are solid; the
 * window bands are empty frames (movement-only colliders) with pillars.
 */
function sideWall(B, M, s, doors, body) {
  const x = s * (W - 0.04), t = 0.08;
  const cuts = [...new Set([-L, L, ...doors.flat()])].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const z0 = cuts[i], z1 = cuts[i + 1], zm = (z0 + z1) / 2, len = z1 - z0;
    if (doors.some(([a, b]) => zm > a && zm < b)) continue;
    // Lower panel (skipping the wheel arches), and its colliders
    const segs = [[z0, z1]];
    ARCHES.forEach((a) => {
      const k = segs.findIndex(([p, q]) => a - ARCH.half > p && a + ARCH.half < q);
      if (k >= 0) { const [p, q] = segs[k]; segs.splice(k, 1, [p, a - ARCH.half], [a + ARCH.half, q]); }
    });
    segs.forEach(([p, q], k) => B.vis(Assets.boxGeo(t, 0.75, q - p), M.paint, x, 0.675, (p + q) / 2, body(CREAM, i * 5 + k + (s > 0 ? 0 : 50))));
    // Above it, over the arches too: the strip under the windows, with the stripe on its outside
    B.vis(Assets.boxGeo(t, 0.2, len), M.paint, x, 1.15, zm, body(CREAM, i + 9));
    B.vis(Assets.boxGeo(0.03, 0.12, len), M.paint, s * (W + OUT.stripe - 0.015), 1.12, zm, { tint: STRIPE });
    B.collider(x, BANDS.skirt / 2, zm, t, BANDS.skirt, len, 0, { surface: 'metal' });
    windowBand(B, M, s, z0, z1, BANDS.skirt, BANDS.lowWin);
  }
  // Doors and holes: a frame at each edge
  const [ft, fx] = layer(s, OUT.frame);
  doors.forEach(([a, b]) => [a, b].forEach((z) => B.vis(Assets.boxGeo(ft, BANDS.lowWin, 0.07), M.rubber, fx, BANDS.lowWin / 2, z, {})));
  // Above: the band between the decks (route board and livery), the upper windows, the roof band
  B.box(x, (BANDS.lowWin + BANDS.upWin) / 2, 0, t, BANDS.upWin - BANDS.lowWin, L * 2, M.paint, { tint: TEAL, surface: 'metal' });
  const ad = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'CRUZE O TEJO', y: 0.55, size: 0.5 }], { w: 1024, h: 150, bg: '#1f5c66', fg: '#efe9dc' }), roughness: 0.6 });
  B.vis(Assets.boxGeo(0.02, 0.5, 4.8), ad, x + s * 0.045, 2.55, s * 1.2, { keepUV: true, cast: false, ry: s > 0 ? 0 : Math.PI });
  windowBand(B, M, s, -L, L, BANDS.upWin, BANDS.roofBand);
  B.box(x, (BANDS.roofBand + BUS.roof) / 2, 0, t, BUS.roof - BANDS.roofBand, L * 2, M.paint, { tint: CREAM, surface: 'metal' });
}

/** Empty window frames on side s, between y0 and y1 along z0..z1: posts (which stop bullets), rubber seals, a movement-only collider. */
function windowBand(B, M, s, z0, z1, y0, y1) {
  const len = z1 - z0, n = Math.max(1, Math.round(len / 1.15)), h = y1 - y0;
  const [pt, px] = layer(s, OUT.post), [st, sx] = layer(s, OUT.seal, OUT.seal + 0.004);   // (+4 mm: clear of the lining inside)
  // (the first and last post stand inside the band's ends: at the bus's corners they would stick out past the end walls)
  for (let k = 0; k <= n; k++) {
    const z = z0 + (len * k) / n + (k ? k === n ? -0.046 : 0 : 0.046);
    B.vis(Assets.boxGeo(pt, h, 0.1), M.paint, px, (y0 + y1) / 2, z, { tint: 0x2a2d31 });
    B.collider(px, (y0 + y1) / 2, z, pt, h, 0.1, 0, { ...SHOT, surface: 'metal' });
  }
  [y0, y1].forEach((y) => B.vis(Assets.boxGeo(st, 0.05, len), M.rubber, sx, y, (z0 + z1) / 2, {}));
  B.collider(s * (W - 0.04), (y0 + y1) / 2, (z0 + z1) / 2, 0.08, h, len, 0, { shot: false, surface: 'metal', map: false });
}

/** Front (e = -1) or rear (e = +1) wall: bands [y0, y1, solid]. The open ones are broken-out windows. */
function endWall(B, M, e, bands) {
  const z = e * (L - 0.04);
  /** A layer of this wall: W + out to either side, L + out outward and `inn` past its inner face. */
  const part = (sy, y, out, inn, mat, o) => B.vis(Assets.boxGeo((W + out) * 2, sy, 0.08 + out + inn), mat, 0, y, z + e * (out - inn) / 2, o);
  bands.forEach(([y0, y1, solid], k) => {
    const y = (y0 + y1) / 2, h = y1 - y0;
    B.collider(0, y, z, W * 2, h, 0.08, 0, solid ? { surface: 'metal' } : { shot: false, surface: 'metal', map: false });
    if (solid) part(h, y, OUT.end, 0, M.paint, { tint: k === 0 && e > 0 ? 0xbfb8a8 : CREAM });
    else {
      [-1, 1, 0].forEach((sx) => {
        if (!sx && h <= 1.1) return;
        const px = sx * (W + OUT.post - 0.056), pd = 0.08 + 2 * OUT.post;
        B.vis(Assets.boxGeo(0.112, h, pd), M.paint, px, y, z, { tint: 0x2a2d31 });
        B.collider(px, y, z, 0.112, h, pd, 0, { ...SHOT, surface: 'metal' });
      });
      [y0, y1].forEach((yy) => part(0.05, yy, OUT.seal, OUT.seal, M.rubber, {}));
    }
  });
  part(0.12, 1.12, OUT.endStripe, -0.04, M.paint, { tint: STRIPE });
}

/**
 * Staircase from the lower floor to the upper deck: foot at (x, zFoot), climbing toward dir (+1 = +Z).
 * Riser-deep slabs (nothing solid underneath them), dark treads with yellow nosings, a handrail and
 * shot-through guards on the aisle side only (the other side is the bus wall).
 */
function busStairs(B, M, x, zFoot, dir) {
  const ST = BUS.stair, h = BUS.upper / ST.steps, side = Math.sign(x) * -1;   // the aisle is toward the middle
  for (let i = 0; i < ST.steps; i++) {
    const top = h * (i + 1), z = zFoot + dir * (i + 0.5) * ST.run;
    B.collider(x, top - h / 2, z, ST.width, h, ST.run, 0, { surface: 'metal', map: false });
    // (the nosing wraps the tread's front and ends, the riser ends inside the tread: no two in one plane)
    B.vis(Assets.boxGeo(ST.width, 0.04, ST.run + 0.01), M.rubber, x, top - 0.02, z, { tint: 0x3c4046 });
    B.vis(Assets.boxGeo(ST.width + 0.012, 0.03, 0.04), M.paint, x, top - 0.01, z - dir * (ST.run / 2 - 0.011), { tint: 0xe2b52c, cast: false });
    B.vis(Assets.boxGeo(ST.width - 0.01, h - 0.03, 0.02), M.paint, x, top - 0.03 - (h - 0.03) / 2, z - dir * (ST.run / 2 - 0.006), { tint: 0x8f8a80 });
    B.collider(x + side * (ST.width / 2 + 0.03), top - h + (h + 1.2) / 2, z, 0.06, h + 1.2, ST.run, 0, { shot: false, surface: 'metal', map: false });
  }
  const run = ST.steps * ST.run, slope = Math.hypot(run, BUS.upper), pitch = Math.atan2(BUS.upper, run);
  const rx = dir > 0 ? -pitch : pitch, zc = zFoot + dir * run / 2;
  B.vis(Assets.boxGeo(0.05, 0.05, slope), M.steel, x + side * (ST.width / 2 + 0.03), BUS.upper / 2 + 0.95, zc, { rx, tint: 0xe2b52c });
  B.vis(Assets.boxGeo(0.08, 0.28, slope), M.paint, x + side * (ST.width / 2 + 0.03), BUS.upper / 2 - 0.1, zc, { rx, tint: 0x5b6068 });
  // Perforated panel between stringer and handrail (the guard colliders there are solid)
  B.vis(Assets.boxGeo(0.02, 0.9, slope - 0.1), M.grating, x + side * (ST.width / 2 + 0.03), BUS.upper / 2 + 0.45, zc, { rx, tint: 0x8d939a, uv: 0.25 });
  // Underside: a sloping panel through the middle of the steps' colliders, from under the floor to the slab, so a
  // shot from behind stops at something seen. (u is measured along the run from the foot)
  const k = h / ST.run, u0 = (0.3 + h / 2) / k, u1 = run - 0.01, um = (u0 + u1) / 2;
  B.vis(Assets.boxGeo(ST.width - 0.02, 0.02, (u1 - u0) * slope / run), M.paint, x, um * k - h / 2, zFoot + dir * um, { rx, tint: 0x5b6068, cast: false });
}

/**
 * Seats along one side (s) filling z0 to z1, `depth` from the wall inward, on the floor at y. Movement meets one
 * box for the whole row (nobody fits between two seats); bullets meet each seat, and pass between them.
 */
function seatRow(B, M, s, z0, z1, depth, y) {
  const x = s * (I - depth / 2 - 0.02), w = depth - 0.04;
  // A seat reaches 0.26 m in front of its middle and 0.31 m behind it
  const first = z0 + 0.26, last = z1 - 0.31, n = Math.round((last - first) / 0.8);
  for (let i = 0; i <= n; i++) {
    const z = n ? first + (last - first) * i / n : first;
    B.vis(Assets.chamferBox(w, 0.14, 0.48, 0.04), M.fabric, x, y + 0.46, z, { tint: 0xa8423a });
    B.vis(Assets.chamferBox(w, 0.62, 0.1, 0.04), M.fabric, x, y + 0.82, z + 0.22, { rx: 0.1, tint: 0xa8423a });
    B.vis(Assets.boxGeo(w - 0.1, 0.38, 0.36), M.paint, x, y + 0.2, z, { tint: 0x3f4652 });
    B.collider(x, y + 0.265, z, w, 0.53, 0.46, 0, { ...SHOT, surface: 'fabric' });
    B.collider(x, y + 0.82, z + 0.22, w, 0.62, 0.13, 0, { ...SHOT, surface: 'fabric' });
  }
  B.collider(x, y + 0.5, (z0 + z1) / 2, depth, 1.0, z1 - z0, 0, { shot: false, surface: 'fabric' });
}
