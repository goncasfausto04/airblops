/**
 * The A350 at gate 21: an enterable airliner, nose toward +X, cabin floor at
 * AC.floor (4.15 m). The fuselage is a loft through elliptical stations (see
 * hull.js) with real holes: the open doors, a window at every frame along the
 * cabin and the flight deck's six windows, glazed, so you can see in and out.
 * The cabin (cabin.js) and the flight deck (cockpit.js) sit inside it.
 *
 * Colliders follow the hull per segment along the cabin (floor and lower lobe,
 * side walls with the open doors left out, ceiling and upper lobe), so you can
 * walk under the nose and the rear fuselage (the belly is 2.2 m up there).
 *
 * The wings, engines, gear and tail are in airframe.js, the paint in livery.js,
 * the doors in doors.js.
 * The slide at the left door over the wing is a stepped ramp you can walk up.
 */
import { Assets } from '../../assets/index.js';
import { fuselageLoft, holeReveals, holeRings, loftPatch, offsetOutline, outlineReveal } from '../../world/aircraft.js';
import { airframe } from './airframe.js';
import { cabin } from './cabin.js';
import { flightDeck } from './cockpit.js';
import { doors } from './doors.js';
import { CEIL, COCKPIT_MASK_OUTLINE, COCKPIT_OUTLINES, F, HOLES, HULL, HULL_XS, INSET, TS, cabinHalf, cabinSegments, halfAt, inHole, inWindowHole, liningHalf, minHalf, sec } from './hull.js';
import { AC, COCKPIT_PATCH, OPEN_DOORS } from './layout.js';
import { airframeMaterials } from './livery.js';

export { cabinHalf };
const DW = AC.doorW, DH = AC.doorH;
const LENGTH = AC.nose - AC.tail;
const metal = { surface: 'metal' };

export function* a350(B, M) {
  const m = airframeMaterials();
  // Skin with every hole cut, the glass in the windows, and the reveals joining the skin to the linings
  B.vis(fuselageLoft(HULL, { ts: TS, x0: AC.tail, length: LENGTH, skip: inHole }), m.skin, 0, 0, 0, { keepUV: true }); yield;
  B.vis(fuselageLoft(HULL.filter(([x]) => x >= AC.cabin.aft - 1 && x <= AC.cabin.cockpit), { ts: TS, inset: 0.03, skip: (x, t) => !inWindowHole(x, t) }), m.glass, 0, 0, 0, { cast: false }); yield;
  B.vis(fuselageLoft(HULL.filter(([x]) => x >= AC.cabin.aft - 1 && x <= AC.cabin.cockpit), { ts: TS, inset: 0.02, skip: (x, t) => !inWindowHole(x, t) }), m.tint, 0, 0, 0, { cast: false }); yield;
  B.vis(holeReveals(HULL, HOLES.filter((h) => h.kind !== 'cockpit'), INSET, HULL_XS, TS), m.reveal, 0, 0, 0, { cast: false }); yield;
  // The cabin windows are cut square on the loft's stations: a ring round each rounds its corners
  // (the last few stand in the rear fuselage's blue)
  const windows = HOLES.filter((h) => h.kind === 'window'), blue = (h) => h.x0 < -22.1;
  B.vis(holeRings(HULL, windows.filter((h) => !blue(h))), m.windowRing, 0, 0, 0, { cast: false }); yield;
  B.vis(holeRings(HULL, windows.filter(blue)), m.windowRingBlue, 0, 0, 0, { cast: false }); yield;
  yield* flightDeckWindows(B, m);
  hullColliders(B); yield;
  yield* cabin(B, M);
  yield* flightDeck(B, M);
  doors(B, M); yield;
  airframe(B, M); yield;
  slide(B, M); yield;
}

// ---------------------------------------------------------------------------
// The flight deck's windows
// ---------------------------------------------------------------------------
/**
 * The skin round the flight deck's windows is a patch cut out of the loft (hull.js), rebuilt finer
 * with the windows' rounded outlines as real openings: the patch itself (the livery's black mask is
 * painted on it), dark glass, a reveal to the flight deck's lining, and a thin dark frame round
 * each pane, as on the real one.
 */
function cockpitPatchOutline(side) {
  const { x0, x1, t1 } = COCKPIT_PATCH, out = [];
  // The rectangle's edges on the loft's own stations and angles, so it meets the skin without cracks
  const xs = HULL_XS.filter((x) => x > x0 + 1e-4 && x < x1 - 1e-4), ts = TS.filter((t) => t > 1e-4 && t < t1 - 1e-4);
  const edge = [[x0, 0], ...xs.map((x) => [x, 0]), [x1, 0], ...ts.map((t) => [x1, t]), [x1, t1], ...xs.reverse().map((x) => [x, t1]), [x0, t1], ...ts.reverse().map((t) => [x0, t])];
  edge.forEach(([x, t]) => out.push([x, side > 0 ? t : Math.PI * 2 - t]));
  return out;
}

function* flightDeckWindows(B, m) {
  for (const side of [1, -1]) {
    const outlines = COCKPIT_OUTLINES.slice(side > 0 ? 0 : 3, side > 0 ? 3 : 6);
    B.vis(yield* loftPatch(HULL, cockpitPatchOutline(side), outlines, { x0: AC.tail, length: LENGTH, max: 0.1 }), m.skin, 0, 0, 0, { keepUV: true }); yield;
    // The black mask: one shape round the three windows, meeting the other side's on the centre line,
    // 6 mm proud of the skin. Built on the +Z side's outlines and mirrored, so both sides match.
    const flip = (poly) => (side > 0 ? poly : poly.map(([x, t]) => [x, Math.PI * 2 - t]).reverse());
    B.vis(yield* loftPatch(HULL, flip(COCKPIT_MASK_OUTLINE), COCKPIT_OUTLINES.slice(0, 3).map(flip), { inset: -0.006, max: 0.1 }), m.mask, 0, 0, 0, { cast: false }); yield;
    for (const o of outlines) {
      B.vis(yield* loftPatch(HULL, o, [], { inset: 0.025, max: 0.12 }), m.windscreen, 0, 0, 0, { cast: false }); yield;
      B.vis(outlineReveal(HULL, o, 0, INSET), m.deckReveal, 0, 0, 0, { cast: false }); yield;
      B.vis(yield* loftPatch(HULL, offsetOutline(HULL, o, 0.016), [o], { inset: -0.01, max: 0.1 }), m.frame, 0, 0, 0, { cast: false }); yield;
    }
  }
}

// ---------------------------------------------------------------------------
// Hull colliders
// ---------------------------------------------------------------------------
function hullColliders(B) {
  // Every box is collected per cabin segment, then runs of identical boxes along the constant
  // section are merged into one (the hull has few holes above the windows, so few boxes remain)
  const specs = [];
  const put = (xa, xb, y0, y1, z0, z1, o = metal) => specs.push({ xa, xb, y0, y1, z0, z1, o });
  cabinSegments().forEach(([xa, xb]) => {
    const cx = (xa + xb) / 2, [, hh, cy] = sec(cx);
    // Floor and the lower lobe (two slabs, each as wide as the hull at its lower edge)
    const half = (y) => minHalf(xa, xb, y);
    put(xa, xb, F - 0.35, F, -half(F - 0.35), half(F - 0.35), { ...metal, topSurface: 'fabric' });
    const yb = cy - hh * 0.9, ym = (yb + F - 0.35) / 2;
    put(xa, xb, ym, F - 0.35, -half(ym), half(ym));
    put(xa, xb, yb, ym, -half(yb), half(yb));
    // Side walls: one flush box each side from the floor to the ceiling (an open door leaves only
    // the header above it), out to the skin where the skin is narrowest below the ceiling's edge.
    // No steps on the outside: the physics climbs any ledge within 0.56 m of the feet, so a stack
    // of slices following the round skin was a staircase up the hull. The top edge stands up to
    // 10 cm proud of the skin at 6.5 m, out of anyone's reach.
    const doorHere = (side) => OPEN_DOORS.some(([i, s]) => s === side && cx > AC.doors[i] - DW / 2 && cx < AC.doors[i] + DW / 2);
    const wall = Math.min(...[xa, xb].flatMap((x) => [F + 0.5, F + 1.2, F + 1.6].map((y) => liningHalf(x, y))));
    const outer = Math.min(half(F), half(CEIL - 0.25)) - 0.01, inner = Math.min(wall, outer - 0.12);
    [-1, 1].forEach((side) => {
      const y0 = doorHere(side) ? F + DH : F;
      put(xa, xb, y0, CEIL, side > 0 ? inner : -outer, side > 0 ? outer : -inner);
    });
    // Ceiling and the upper lobe, in slices as wide as the skin at their tops; the first one runs
    // out over the side walls, so there is no gap above the bins to climb into
    const top = cy + hh * 0.92, lobe = [CEIL, CEIL + (top - CEIL) * 0.45, CEIL + (top - CEIL) * 0.8, top];
    for (let k = 0; k < 3; k++) {
      const w = k === 0 ? Math.max(outer, half(lobe[1]) - 0.01) : half(lobe[k + 1]) - 0.01;
      put(xa, xb, lobe[k], lobe[k + 1], -w, w, { ...metal, map: false });
    }
  });
  // The flight deck from the pilots' seat backs forward: solid to bodies from wall to wall, floor to
  // ceiling. Among the seats, the pedals and the tapering nose a player squeezed out through the
  // walls and the floor or climbed onto the crown. You stand behind the seats; shots pass. (One
  // deep box, as wide as the cabin at the seats: a body pushed into thin slices came out ahead of
  // them. Its front corners stand outside the nose's skin, out of reach.)
  const { seats, fwd } = AC.cabin;
  B.collider((seats + fwd) / 2, (F + CEIL) / 2, 0, fwd - seats, CEIL - F, 2 * (Math.min(halfAt(seats, F), halfAt(seats, CEIL - 0.25)) - 0.02), 0, { ...metal, map: false, shot: false });
  // Merge each box with the same box on the next segment
  const key = (b) => [b.y0, b.y1, b.z0, b.z1].map((v) => v.toFixed(4)).join() + (b.o.map === false ? 'n' : 'm');
  const runs = new Map();
  specs.sort((a, b) => a.xa - b.xa).forEach((b) => {
    const k = key(b), r = runs.get(k);
    const last = r && r[r.length - 1];
    if (last && Math.abs(last.xb - b.xa) < 1e-6) last.xb = b.xb;
    else if (r) r.push({ ...b }); else runs.set(k, [{ ...b }]);
  });
  runs.forEach((r) => r.forEach((b) => B.collider((b.xa + b.xb) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, b.xb - b.xa, b.y1 - b.y0, b.z1 - b.z0, 0, b.o)));
  // Nose ahead of the instrument panel and the tail cone behind the aft bulkhead: solid (over the
  // glareshield the nose's blocks only keep you off the windscreen: shots go through the glass)
  // (each section is a cross of two boxes inscribed in the ellipse: no corner pokes out of the skin)
  // Over the glareshield the nose is one box per slice, from the cut out to the skin (its top
  // corners stand outside the skin, out of reach): the cross left pockets under the windscreen
  // that a jump over the panel reached, and from them the crown.
  const solid = (xa, xb) => {
    const [hwa, hha, cya] = sec(xa), [hwb, hhb, cyb] = sec(xb);
    const hwMin = Math.min(hwa, hwb), hhMin = Math.min(hha, hhb), cy = (cya + cyb) / 2, cut = F + 0.98;
    const nose = xa >= AC.cabin.fwd - 1e-3, top = Math.max(cya + hha, cyb + hhb) + 0.02;
    [[0.88, 0.45], [0.45, 0.88]].forEach(([kw, kh]) => {
      const y0 = cy - hhMin * kh, y1 = nose ? Math.min(cut, cy + hhMin * kh) : cy + hhMin * kh, w = hwMin * kw * 2;
      if (y1 > y0) B.collider((xa + xb) / 2, (y0 + y1) / 2, 0, xb - xa, y1 - y0, w, 0, { ...metal, map: false });
    });
    if (nose && top > cut) {
      const hw = Math.max(hwa, hwb), hh = Math.max(hha, hhb), cyMax = Math.max(cya, cyb), u = Math.max(0, cut - cyMax) / hh;
      const w = 2 * hw * Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2)) + 0.04;
      B.collider((xa + xb) / 2, (cut + top) / 2, 0, xb - xa, top - cut, w, 0, { ...metal, map: false, shot: false, view: true });
    }
  };
  for (let x = AC.cabin.fwd; x < AC.nose - 0.3; x += 0.5) solid(x, Math.min(AC.nose, x + 0.5));
  for (let x = AC.tail; x < AC.cabin.aft; x += 1.2) solid(x, Math.min(AC.cabin.aft, x + 1.2));
}

// ---------------------------------------------------------------------------
// The evacuation slide at door 3 left: a stepped ramp from the apron up to the sill
// ---------------------------------------------------------------------------
export const SLIDE = { steps: 16, run: 0.49, width: 1.5 };

function slide(B, M) {
  const x = AC.doors[2], side = -1, top = halfAt(x, F) + 0.25, { steps, run, width } = SLIDE;
  const rise = F / steps, len = steps * run, footZ = side * (top + len);
  const f = B.frame(x, footZ, side < 0 ? 0 : Math.PI);   // local +Z climbs toward the door
  for (let i = 0; i < steps; i++) f.col(0, rise * (i + 0.5), (i + 0.5) * run, width, rise, run, { surface: 'fabric', map: i > steps / 2 });
  const pitch = Math.atan2(F, len), slope = Math.hypot(F, len), yellow = 0xe2b636;
  // Bed and the two inflated side tubes (the bed rides along the steps' front corners)
  // (the bed's top runs halfway between the steps' front and back corners: feet neither sink into it
  // nor float over it by more than half a riser)
  const bedY = F / 2 + rise / 2 - 0.06 / Math.cos(pitch);
  f.vis(Assets.boxGeo(width - 0.3, 0.12, slope), M.fabric, 0, bedY, len / 2, { rx: -pitch, tint: 0xc9a43a });
  const tube = Assets.cylGeo(0.24, 0.24, slope + 0.4, 12);
  [-1, 1].forEach((sx) => f.vis(tube, M.fabric, sx * (width / 2 - 0.1), bedY + 0.2, len / 2, { rx: Math.PI / 2 - pitch, tint: yellow }));
  f.vis(Assets.cylGeo(0.26, 0.26, width + 0.2, 12), M.fabric, 0, F + 0.15, len - 0.1, { rz: Math.PI / 2, tint: yellow });       // the girt at the sill
  f.vis(Assets.cylGeo(0.3, 0.3, width + 0.3, 12), M.fabric, 0, 0.17, -0.05, { rz: Math.PI / 2, sx: 0.55, tint: yellow });   // toe end on the apron (squashed flat: you walk over it)
}
