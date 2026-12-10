/**
 * First-person glove poses: how far each joint is curled, by name (a weapon's hands spec names one).
 *
 * A pose: f, the curl of each finger's three joints (index to little, radians, positive toward the
 * palm); thumb, the curl of the thumb's two joints, and optional thumbSide, their out-of-plane bend;
 * then either thumbIn (how far the thumb swings
 * across the palm, the generic poses) or thumbDir (the thumb's root direction in the right hand's
 * frame: palm -X, fingers -Z, thumb side +Y) with thumbRoll (its turn about its own axis, which sets
 * the plane it curls in) and thumbRoot (where the thumb's first joint sits: hands.js then models the
 * thumb's metacarpal from the base of the palm to it, so the thumb can wrap round a grip's back);
 * and spread (how much the fingers fan) or fan (each finger's own angle, positive toward the thumb).
 *
 * The weapon poses (named after the weapon and the hand) were fitted to their guns offline: the
 * palm slid in until it touches, the fingers closed until they touch, the trigger finger's pad put on
 * the trigger and the thumb solved to lie clear of the gun, with the gun and the glove as distance
 * fields. A change to a gun's grip or handguard, or to where a hand sits, needs them fitted again.
 * Each pose is meshed once per side (about 175 ms); PREWARM lists the ones to mesh while the menu
 * idles, the default class's first.
 */
export const POSES = {
  // generic: wrap (the fallback for an unknown name)
  wrap: { f: [[1.15, 1.2, 0.75], [1.2, 1.25, 0.75], [1.25, 1.25, 0.75], [1.3, 1.25, 0.75]], thumb: [0.55, 0.4], thumbIn: 0.7, spread: 0.0 },
  // fitted
  uspR: { f: [[-0.029, 0.827, 1.459], [0.54, 1.507, 1.027], [0.9, 1.342, 0.915], [0.93, 1.023, 0.697]], thumb: [0.2377, 0.3848], spread: 0, fan: [0.177, 0, 0, 0], thumbRoot: [-0.0531, 0.0273, -0.0318], thumbDir: [-0.9665, 0.106, -0.2338], thumbRoll: -2.6465 },
  uspL: { f: [[0.6, 0.66, 0.45], [0.77, 0.847, 0.577], [0.79, 0.869, 0.592], [0.76, 0.836, 0.57]], thumb: [0.4736, -0.1485], spread: 0, thumbRoot: [-0.0411, 0.0356, -0.0445], thumbDir: [-0.3627, 0.4263, -0.8287], thumbRoll: 0.6263 },
  m4R: { f: [[0.223, 1.229, 0.482], [0.75, 1.548, 0.987], [0.76, 1.559, 0.995], [0.73, 1.525, 0.972]], thumb: [0.3961, 0.1726], fan: [0.55, 0.015, -0.015, -0.045], thumbDir: [-0.8845, 0.2333, -0.4039], thumbRoll: -2.7581, thumbRoot: [-0.052, 0.0219, -0.016] },
  mp5R: { f: [[0.58, 1.104, 0.166], [1.07, 1.28, 0.852], [1.05, 1.257, 0.837], [1, 1.2, 0.8]], thumb: [0.3164, 0.0464], fan: [0.494, 0.015, -0.015, -0.045], thumbDir: [-0.8202, 0.2641, -0.5074], thumbRoll: 3.3106, thumbRoot: [-0.0491, 0.0118, -0.0036] },
  m249R: { f: [[0.51, 1.14, 0.249], [0.79, 1.534, 1.017], [0.78, 1.552, 1.06], [0.71, 1.502, 0.957]], thumb: [0.4279, 0.1868], fan: [0.19, 0.015, -0.015, -0.045], thumbDir: [-0.797, 0.264, -0.5432], thumbRoll: 3.3922, thumbRoot: [-0.052, 0.0251, -0.0175] },
  awpR: { f: [[0.676, 0.517, 0.011], [0.66, 1.444, 0.92], [0.67, 1.456, 0.927], [0.65, 1.433, 0.912]], thumb: [1.1, 1.025], fan: [0.206, 0.015, -0.015, -0.045], thumbDir: [-0.0046, 0.764, -0.6451], thumbRoll: 2.333, thumbRoot: [-0.0439, 0.0182, -0.0108] },
  m870R: { f: [[0.69, 0.66, 0.276], [0.75, 1.548, 0.987], [0.77, 1.571, 1.002], [1.6, 1.9, 1.3]], thumb: [0.39, 0.635], fan: [0.15, 0.015, -0.015, -0.045], thumbDir: [0, -0.0899, -0.996], thumbRoll: -0.341, thumbRoot: [-0.0194, 0.0388, -0.0397] },
  deagleR: { f: [[-0.015, 0.76, 1.448], [1, 1.309, 0.892], [1.05, 1.21, 0.825], [0.88, 0.968, 0.66]], thumb: [0.2817, 0.4567], spread: 0, fan: [0.363, 0, 0, 0], thumbRoot: [-0.0555, 0.0316, -0.0298], thumbDir: [-0.9039, 0.1896, -0.3833], thumbRoll: -2.8095 },
  deagleL: { f: [[0.64, 0.704, 0.48], [0.86, 0.946, 0.645], [0.84, 0.924, 0.63], [0.75, 0.825, 0.563]], thumb: [0.4881, -0.1556], spread: 0, thumbRoot: [-0.0436, 0.0373, -0.0424], thumbDir: [-0.5309, 0.4241, -0.7337], thumbRoll: 0.7176 },
  m4L: { f: [[0.63, 0.693, 0.473], [0.84, 0.924, 0.63], [0.91, 1.001, 0.682], [0.98, 1.078, 0.735]], thumb: [-0.1717, 0.1148], spread: 0, thumbRoot: [-0.0303, 0.0039, -0.0204], thumbDir: [-0.8972, -0.1404, -0.4188], thumbRoll: 2.3887, thumbSide: [-0.6732, -0.1119] },
  m249L: { f: [[0.65, 0.715, 0.488], [0.83, 0.913, 0.622], [0.9, 0.99, 0.675], [1.01, 1.111, 0.757]], thumb: [-0.1407, 0.1361], spread: 0, thumbRoot: [-0.0235, 0.0405, -0.0084], thumbDir: [-0.9483, 0.2519, 0.1931], thumbRoll: -3.7631, thumbSide: [0.1424, -0.6759] },
  awpL: { f: [[0.65, 0.715, 0.488], [0.85, 0.935, 0.637], [0.92, 1.012, 0.69], [1.01, 1.111, 0.757]], thumb: [-0.1338, 0.1734], spread: 0, thumbRoot: [-0.0236, 0.0395, -0.0068], thumbDir: [-0.5148, 0.6292, 0.5824], thumbRoll: 0.5554, thumbSide: [0.0854, -0.6689] },
  m870L: { f: [[0.7, 0.77, 0.525], [0.88, 0.968, 0.66], [0.94, 1.034, 0.705], [1.06, 1.166, 0.795]], thumb: [-0.1438, 0.136], spread: 0, thumbRoot: [-0.025, 0.039, -0.0092], thumbDir: [-0.8663, 0.4955, 0.063], thumbRoll: -3.9399, thumbSide: [0.1765, -0.6634] },
  mp5L: { f: [[0.85, 1.663, 1.062], [0.88, 1.697, 1.085], [0.88, 1.697, 1.085], [0.9, 1.72, 1.1]], thumb: [0.6138, -0.1222], thumbDir: [-1, -0.0001, -0.0033], thumbRoll: -0.0263, thumbRoot: [-0.0328, 0.0235, 0.0296], spread: 0.02 },
  // a pinch: the star lies flat on the curled index finger with the thumb's pad pressed on it
  starR: { f: [[1, 1.25, 0.7], [1.42, 1.55, 0.95], [1.48, 1.55, 0.95], [1.5, 1.5, 0.95]], thumb: [0.3025, 0.0984], thumbDir: [-0.1252, 0.3298, -0.9357], thumbRoll: 1.5235, thumbRoot: [-0.0214, 0.0356, -0.0526], spread: 0 },
  knifeR: { f: [[1.18, 1.331, 0.907], [1.26, 1.386, 0.945], [1.23, 1.353, 0.922], [1.12, 1.232, 0.84]], thumb: [0.3782, 0.3701], spread: 0, thumbRoot: [-0.0461, 0.0319, -0.0222], thumbDir: [-0.6254, 0.1294, -0.7695], thumbRoll: 3.1479 },
};

/** [side, pose] to mesh ahead of use, most likely first: the default class (M4, USP, knife), then the rest. */
export const PREWARM = [
  [1, 'm4R'], [-1, 'm4L'], [1, 'uspR'], [-1, 'uspL'], [1, 'knifeR'],
  [1, 'awpR'], [-1, 'awpL'], [1, 'deagleR'], [-1, 'deagleL'], [1, 'mp5R'], [-1, 'mp5L'],
  [1, 'm249R'], [-1, 'm249L'], [1, 'm870R'], [-1, 'm870L'], [1, 'starR']
];
