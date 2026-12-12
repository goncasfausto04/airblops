/**
 * The A350's hull in numbers, shared by the skin (a350.js), the cabin (cabin.js)
 * and the flight deck (cockpit.js): the stations re-sampled so every hole starts
 * and ends on one, the angles round each section (uniform, plus every hole's
 * edges), and the holes themselves in loft coordinates (x, angle t from the
 * crown, the +Z side for t < π): the open doors, the cabin windows (one per
 * frame, both sides) and the patch round the flight deck's six windows, whose
 * rounded outlines (COCKPIT_OUTLINES) are cut into a finer rebuild of that patch.
 *
 * The skin and the linings are lofted on the same stations and angles, so a
 * hole goes through both and holeReveals() can join their edges.
 *
 * API: F, CEIL, INSET, sec(x), halfAt(x, y), cabinHalf(xa, xb), HULL (stations), HULL_XS (their x),
 *      TS (angles), XS (hole edges along x), HOLES, WINDOW_XS, inHole(x, t),
 *      inWindowHole(x, t), cabinSegments(), COCKPIT_OUTLINES, COCKPIT_MASK_OUTLINE,
 *      doorRect(i) (a door's x0, x1, t0, t1)
 */
import { angleAtArc, arcAt, halfWidthAt, mergeSorted, resampleStations, roundedOutline, stationAt, uniformAngles } from '../../world/aircraft.js';
import { AC, COCKPIT_MASK, COCKPIT_PATCH, COCKPIT_WINDOWS, OPEN_DOORS, STATIONS, WINDOWS } from './layout.js';

export const F = AC.floor, CEIL = AC.ceil;
/** The linings' inset from the skin (the wall's thickness). */
export const INSET = 0.14;
export const sec = (x) => stationAt(STATIONS, x);
export const halfAt = (x, y) => halfWidthAt(sec(x), y);

// Angles for heights in the constant section (radius 3 about y = 5.2)
const tOf = (y) => Math.acos((y - 5.2) / 3);
const TWO_PI = Math.PI * 2;
const mirror = (h) => ({ ...h, t0: TWO_PI - h.t1, t1: TWO_PI - h.t0 });

/** Window centres along the cabin: one per frame, none within WINDOWS.doorGap of a door. */
export const WINDOW_XS = (() => {
  const xs = [];
  for (let x = WINDOWS.from; x <= WINDOWS.to; x += WINDOWS.pitch) {
    if (!AC.doors.some((d) => Math.abs(x - d) < WINDOWS.doorGap)) xs.push(Math.round(x * 1000) / 1000);
  }
  return xs;
})();

const windowHoles = WINDOW_XS.map((x) => ({ x0: x - WINDOWS.w / 2, x1: x + WINDOWS.w / 2, t0: tOf(F + WINDOWS.y1), t1: tOf(F + WINDOWS.y0), kind: 'window' }));
/**
 * Door i's rectangle on the +Z side, from just under the floor to the header, measured on the hull where
 * the door is: the rear fuselage rises, and angles taken from the constant section left door 4's sill
 * 30 cm over the floor.
 */
export const doorRect = (i) => {
  const x0 = AC.doors[i] - AC.doorW / 2, x1 = AC.doors[i] + AC.doorW / 2;
  const at = (y) => [x0, x1].map((x) => { const [, hh, cy] = sec(x); return Math.acos((y - cy) / hh); });
  return { x0, x1, t0: Math.min(...at(F + AC.doorH)), t1: Math.max(...at(F - 0.05)), kind: 'door' };
};
const doorHoles = OPEN_DOORS.map(([i, side]) => {
  const h = doorRect(i);
  return side > 0 ? h : mirror(h);
});
// The flight deck's windows are shaped (rounded), so the skin loses a rectangle round all three
// (the patch) and it rebuilds it with the windows cut in (a350.js)
const cockpitHoles = [{ x0: COCKPIT_PATCH.x0, x1: COCKPIT_PATCH.x1, t0: 0, t1: COCKPIT_PATCH.t1, kind: 'cockpit' }];

/** Every hole through the skin (and the linings). */
export const HOLES = [
  ...doorHoles,
  ...windowHoles, ...windowHoles.map(mirror),
  ...cockpitHoles, ...cockpitHoles.map(mirror)
];

/** Extra stations along x, merged into the layout's (HULL): every hole's edges, the aft bulkhead (the
 * cabin lining starts there: without it a ring of open skin showed round the bulkhead), the cockpit door. */
export const XS = mergeSorted([AC.cabin.aft, AC.cabin.cockpit, 28.2], HOLES.flatMap((h) => [h.x0, h.x1]), 0.004);
export const HULL = resampleStations(STATIONS, XS);
/**
 * Every station of the hull (the layout's and XS): the edges of anything that meets the skin or a
 * lining (a patch's outline, a reveal) take these, so they share the skin's vertices. (With XS alone,
 * the flight deck patch's edges ran straight from end to end, 28 cm under the nose's crown.)
 */
export const HULL_XS = HULL.map(([x]) => x);
/** Angles round every section: 72 even steps plus every hole's edges. */
export const TS = mergeSorted(uniformAngles(72), HOLES.flatMap((h) => [h.t0, h.t1]), 0.004);

/** Arc length from the crown down to height y at x (the +Z side). */
const arcToY = (x, y) => { const [, hh, cy] = sec(x); return arcAt(STATIONS, x, Math.acos(Math.max(-1, Math.min(1, (y - cy) / hh)))); };
/** x where the point s metres off the centre line (along the skin) stands at height y (the windscreen's centre post). */
const xAtCentre = (y, s) => {
  let lo = 24, hi = AC.nose - 0.05;
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2, [, hh, cy] = sec(m), t = angleAtArc(STATIONS, m, s);
    if (cy + hh * Math.cos(t) > y) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
};
/** The flight deck's window outlines as loft coordinates [x, t], the +Z side's then the -Z side's. */
const outlineOf = (w) => roundedOutline(STATIONS, w.map(([x, h, r]) => (typeof x === 'number'
  ? [x, arcToY(x, F + h), r] : [xAtCentre(F + x.centre, h), h, r])));
/** The black mask's outline round them, the +Z side's. */
export const COCKPIT_MASK_OUTLINE = outlineOf(COCKPIT_MASK);
export const COCKPIT_OUTLINES = (() => {
  const plus = COCKPIT_WINDOWS.map(outlineOf);
  return [...plus, ...plus.map((o) => o.map(([x, t]) => [x, TWO_PI - t]).reverse())];
})();

const inside = (h, x, t) => x > h.x0 && x < h.x1 && t > h.t0 && t < h.t1;
export const inHole = (x, t) => HOLES.some((h) => inside(h, x, t));
/** Glass goes in the windows and the flight deck's windows, not the doors. */
export const inWindowHole = (x, t) => HOLES.some((h) => h.kind === 'window' && inside(h, x, t));

/** The cabin cut into segments: every metre where the hull tapers, at the open doors' edges. */
export function cabinSegments() {
  const cuts = new Set([AC.cabin.aft, AC.cabin.fwd, AC.cabin.cockpit]);
  for (let x = Math.ceil(AC.cabin.aft); x < AC.cabin.fwd; x += 1) if (x < -14 || x > 21.5) cuts.add(x);
  cuts.add(-14); cuts.add(21.5);
  OPEN_DOORS.forEach(([i]) => { cuts.add(AC.doors[i] - AC.doorW / 2); cuts.add(AC.doors[i] + AC.doorW / 2); });
  const xs = [...cuts].filter((x) => x >= AC.cabin.aft && x <= AC.cabin.fwd).sort((a, b) => a - b);
  return xs.slice(0, -1).map((x, k) => [x, xs[k + 1]]);
}

/** Narrowest half width of the hull over a segment at height y. */
export const minHalf = (xa, xb, y) => Math.min(halfAt(xa, y), halfAt(xb, y), halfAt((xa + xb) / 2, y));

/** Inner half width of the cabin over a segment (between the floor and the ceiling). */
export const cabinHalf = (xa, xb) => Math.min(minHalf(xa, xb, F), minHalf(xa, xb, CEIL)) - INSET;

/** Inner half width of the lining at x and height y. */
export const liningHalf = (x, y) => {
  const [hw, hh, cy] = sec(x), k = (y - cy) / (hh - INSET);
  return Math.abs(k) >= 1 ? 0 : (hw - INSET) * Math.sqrt(1 - k * k);
};
