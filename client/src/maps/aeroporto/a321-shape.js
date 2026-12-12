/**
 * The A321neo's numbers, measured on the drawings in Airbus's airport planning manual (AC A321,
 * figures 2-2-0 and 2-7-0). Lengths are given as `d`, metres aft of the nose's tip, as the manual
 * does; the model's x is X(d), its nose toward +X and its wheels on y = 0.
 *
 * API: X(d), NOSE, LEN, STATIONS, WING, SHARKLET, STAB, FIN, ENGINE, GEAR, DOORS, WINDOWS,
 *      section(d), angleAt(d, y)
 */
import { stationAt } from '../../world/aircraft.js';

export const LEN = 44.51, NOSE = 22.05;
export const X = (d) => NOSE - d;

/** Fuselage outline [d, crown, keel, half width]. */
const PROFILE = [
  [0, 3.26, 3.24, 0.01], [0.02, 3.37, 3.13, 0.11], [0.1, 3.57, 2.93, 0.29], [0.2, 3.69, 2.81, 0.41], [0.35, 3.82, 2.68, 0.54],
  [0.5, 3.92, 2.59, 0.65], [0.75, 4.06, 2.47, 0.79], [1, 4.18, 2.36, 0.92], [1.25, 4.3, 2.27, 1.03], [1.5, 4.48, 2.19, 1.14],
  [1.75, 4.71, 2.13, 1.24], [2, 4.93, 2.07, 1.33], [2.3, 5.14, 2.01, 1.43], [2.7, 5.35, 1.95, 1.55], [3.2, 5.53, 1.9, 1.68],
  [3.8, 5.67, 1.87, 1.78], [4.4, 5.78, 1.85, 1.86], [5.1, 5.87, 1.83, 1.92], [5.8, 5.93, 1.82, 1.955], [6.6, 5.96, 1.82, 1.975],
  [12, 5.96, 1.82, 1.975], [18, 5.96, 1.82, 1.975], [24, 5.96, 1.82, 1.975], [30.6, 5.96, 1.82, 1.975], [32, 5.96, 1.89, 1.97],
  [33, 5.96, 1.98, 1.96], [34, 5.95, 2.11, 1.93], [35, 5.94, 2.29, 1.87], [36, 5.92, 2.49, 1.78], [37, 5.9, 2.71, 1.64],
  [38, 5.88, 2.93, 1.46], [39, 5.86, 3.17, 1.22], [40, 5.84, 3.43, 1.0], [41, 5.78, 3.71, 0.86], [42, 5.68, 3.97, 0.72],
  [43, 5.53, 4.25, 0.5], [44, 5.36, 4.56, 0.3], [44.51, 5.24, 4.78, 0.2]
];
/** The loft's stations, tail to nose (x ascending: the other way round the skin faces inward). */
export const STATIONS = PROFILE.map(([d, top, keel, hw]) => [X(d), hw, (top - keel) / 2, (top + keel) / 2]).reverse();
export const section = (d) => stationAt(STATIONS, X(d));
/** The angle from the crown (0..π) of height y at d, held to the section. */
export function angleAt(d, y) {
  const [, hh, cy] = section(d);
  return Math.acos(Math.max(-1, Math.min(1, (y - cy) / hh)));
}

const sections = (rows) => rows.map(([z, y, le, te, h, cant = 0.095]) => ({ z, y, le: X(le), te: X(te), h, cant }));
/** Wing and sharklet sections [z, y, leading edge d, trailing edge d, thickness, cant]. */
export const WING = sections([[1.5, 2.86, 16.85, 23.23, 0.95], [2.4, 2.95, 17.31, 23.23, 0.86], [6.4, 3.36, 19.38, 23.25, 0.54], [11, 3.82, 21.77, 24.55, 0.34], [16.29, 4.33, 24.51, 26.08, 0.17]]);
export const SHARKLET = sections([[16.29, 4.33, 24.51, 26.08, 0.17], [16.85, 4.41, 24.8, 26.24, 0.16, 0.22], [17.25, 4.56, 25.07, 26.38, 0.15, 0.6], [17.5, 4.82, 25.38, 26.52, 0.14, 1.0],
  [17.62, 5.15, 25.72, 26.7, 0.12, 1.33], [17.75, 6.0, 26.5, 27.18, 0.09, 1.43], [17.86, 6.72, 27.12, 27.59, 0.06, 1.43], [17.9, 6.96, 27.42, 27.72, 0.03, 1.43]]);
export const STAB = sections([[0.5, 4.63, 38.9, 42.35, 0.42], [3.2, 4.95, 40.61, 42.98, 0.26], [5.8, 5.26, 42.25, 43.58, 0.13], [6.1, 5.3, 42.6, 43.65, 0.1], [6.22, 5.31, 43.0, 43.67, 0.04]]);
/** The fin [y, leading edge d, trailing edge d, thickness], its root running forward along the crown. */
export const FIN = [[5.4, 35.6, 42.2, 0.36], [5.98, 35.85, 42.36, 0.42], [6.12, 36.35, 42.39, 0.5], [6.35, 36.95, 42.44, 0.58], [6.75, 37.45, 42.53, 0.62], [7.2, 37.87, 42.63, 0.6],
  [9.3, 39.68, 43.1, 0.42], [11.3, 41.41, 43.54, 0.25], [11.65, 41.78, 43.62, 0.2], [11.78, 42.03, 43.65, 0.14], [11.83, 42.35, 43.66, 0.08]].map(([y, le, te, h]) => ({ y, le: X(le), te: X(te), h, z: 0 }));
export const ENGINE = { d: 15.4, z: 5.75, y: 1.86, len: 3.64 };
export const GEAR = { nose: 5.07, main: 21.97, z: 3.795 };

/**
 * Doors [d, width, sill, top]. classic: the first A321neos (doors 2 and 3 ahead of and behind the
 * wing); acf: the later "Airbus Cabin Flex" ones (two over-wing exits, door 3 behind the wing).
 */
const D1 = [5.04, 0.98, 3.45, 5.42], D4 = [36.47, 0.98, 3.6, 5.55];
export const DOORS = {
  classic: [D1, [13.83, 0.9, 3.5, 5.3], [24.8, 0.9, 3.5, 5.3], D4],
  acf: [D1, [18.7, 0.6, 3.7, 4.92], [19.54, 0.6, 3.7, 4.92], [26.97, 0.9, 3.52, 5.24], D4]
};
/** Cabin windows: their height, pitch and the rows [from, to] in d. */
export const WINDOWS = { y: 4.49, pitch: 0.535, classic: [[6.2, 12.9], [14.8, 23.9], [25.75, 34.65]], acf: [[6.2, 18.05], [20.2, 25.3], [28.15, 34.65]] };
