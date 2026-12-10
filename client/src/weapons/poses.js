/**
 * First-person glove poses: how far each joint is curled, by name (a weapon's hands spec names one).
 *
 * A pose: f, the curl of each finger's three joints (index to little, radians, positive toward the
 * palm); thumb, the curl of the thumb's two joints; then either thumbIn (how far the thumb swings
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
  // generic: support (underGrip's default) and wrap (the fallback for an unknown name)
  support: { f: [[0.95, 0.95, 0.6], [1.0, 1.0, 0.6], [1.05, 1.0, 0.6], [1.1, 1.0, 0.6]], thumb: [0.15, 0.1], thumbIn: 0.2, spread: 0.04 },
  wrap: { f: [[1.15, 1.2, 0.75], [1.2, 1.25, 0.75], [1.25, 1.25, 0.75], [1.3, 1.25, 0.75]], thumb: [0.55, 0.4], thumbIn: 0.7, spread: 0.0 },
  // fitted
  uspR: { f: [[0.544, 1.211, 0], [1, 1.2, 1.16], [1.04, 1.246, 0.83], [0.98, 1.177, 0.785]], thumb: [0.3803, 0.1434], fan: [0.46, 0.015, -0.015, -0.045], thumbDir: [-0.873, 0.1808, -0.453], thumbRoll: -2.9548, thumbRoot: [-0.0493, 0.0291, -0.0081] },
  uspL: { f: [[0.81, 0.981, 0.657], [0.85, 1.027, 0.687], [0.86, 1.039, 0.695], [0.8, 0.97, 0.65]], thumb: [0.1014, -0.1036], thumbDir: [-0.2939, 0.4666, -0.8342], thumbRoll: 0.3853, thumbRoot: [-0.0297, 0.0474, -0.035], spread: 0.02 },
  m4R: { f: [[0.223, 1.229, 0.482], [0.75, 1.548, 0.987], [0.76, 1.559, 0.995], [0.73, 1.525, 0.972]], thumb: [0.3961, 0.1726], fan: [0.55, 0.015, -0.015, -0.045], thumbDir: [-0.8845, 0.2333, -0.4039], thumbRoll: -2.7581, thumbRoot: [-0.052, 0.0219, -0.016] },
  mp5R: { f: [[0.58, 1.104, 0.166], [1.07, 1.28, 0.852], [1.05, 1.257, 0.837], [1, 1.2, 0.8]], thumb: [0.3164, 0.0464], fan: [0.494, 0.015, -0.015, -0.045], thumbDir: [-0.8202, 0.2641, -0.5074], thumbRoll: 3.3106, thumbRoot: [-0.0491, 0.0118, -0.0036] },
  m249R: { f: [[0.51, 1.14, 0.249], [0.79, 1.534, 1.017], [0.78, 1.552, 1.06], [0.71, 1.502, 0.957]], thumb: [0.4279, 0.1868], fan: [0.19, 0.015, -0.015, -0.045], thumbDir: [-0.797, 0.264, -0.5432], thumbRoll: 3.3922, thumbRoot: [-0.052, 0.0251, -0.0175] },
  awpR: { f: [[0.762, 0.696, 0.134], [0.66, 1.444, 0.92], [0.67, 1.456, 0.927], [0.65, 1.433, 0.912]], thumb: [1.1, 1.025], fan: [0.288, 0.015, -0.015, -0.045], thumbDir: [-0.0046, 0.764, -0.6451], thumbRoll: 2.333, thumbRoot: [-0.0439, 0.0182, -0.0108] },
  m870R: { f: [[0.69, 0.66, 0.276], [0.75, 1.548, 0.987], [0.77, 1.571, 1.002], [1.6, 1.9, 1.3]], thumb: [0.39, 0.635], fan: [0.15, 0.015, -0.015, -0.045], thumbDir: [0, -0.0899, -0.996], thumbRoll: -0.341, thumbRoot: [-0.0194, 0.0388, -0.0397] },
  deagleR: { f: [[0.592, 0.843, 0.11], [0.84, 1.016, 1.3], [1, 1.2, 0.8], [0.94, 1.131, 0.755]], thumb: [0.4486, 0.1932], fan: [0.421, 0.015, -0.015, -0.045], thumbDir: [-0.9731, 0.0812, -0.2156], thumbRoll: -2.8976, thumbRoot: [-0.0489, 0.0296, -0.0092] },
  deagleL: { f: [[0.74, 0.901, 0.605], [0.79, 0.958, 0.642], [0.84, 1.016, 0.68], [0.78, 0.947, 0.635]], thumb: [0.1763, -0.1062], thumbDir: [-0.7621, 0.3512, -0.5439], thumbRoll: 0.5714, thumbRoot: [-0.0252, 0.046, -0.0416], spread: 0.02 },
  m4L: { f: [[0.54, 1.306, 0.83], [0.7, 1.49, 0.95], [0.82, 1.628, 1.04], [1.6, 1.9, 1.3]], thumb: [-0.107, 0.0006], thumbDir: [-0.9867, 0.1285, -0.0992], thumbRoll: 2.2568, thumbRoot: [-0.0449, 0.0017, -0.0048], spread: 0.02 },
  m249L: { f: [[0.53, 1.295, 0.822], [0.67, 1.456, 0.927], [0.81, 1.617, 1.032], [1.6, 1.9, 1.3]], thumb: [-0.1318, -0.0354], thumbDir: [-0.929, 0.2863, -0.2347], thumbRoll: -4.0063, thumbRoot: [-0.0444, 0.0041, -0.0012], spread: 0.02 },
  awpL: { f: [[0.52, 1.283, 0.815], [0.67, 1.456, 0.927], [0.77, 1.571, 1.002], [1.6, 1.9, 1.3]], thumb: [-0.112, 0.0202], thumbDir: [-0.9333, 0.2894, -0.2127], thumbRoll: -4.0995, thumbRoot: [-0.0452, 0.003, -0.0027], spread: 0.02 },
  m870L: { f: [[0.61, 1.387, 0.882], [0.76, 1.559, 0.995], [1.23, 1.9, 1.3], [1.6, 1.9, 1.3]], thumb: [-0.1223, 0.0304], thumbDir: [-0.9366, 0.2851, -0.2037], thumbRoll: 2.3027, thumbRoot: [-0.0436, -0.0002, -0.0075], spread: 0.02 },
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
