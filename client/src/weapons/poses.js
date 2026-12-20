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
  // generic: wrap (the fallback for an unknown name)
  wrap: { f: [[1.15, 1.2, 0.75], [1.2, 1.25, 0.75], [1.25, 1.25, 0.75], [1.3, 1.25, 0.75]], thumb: [0.55, 0.4], thumbIn: 0.7, spread: 0.0 },
  // fitted
  uspR: { f: [[0.112, 1.034, 0.618], [0.61, 1.441, 0.932], [0.33, 1.133, 1.45], [0.45, 1.265, 0.812]], thumb: [0.6972, 0.7616], spread: 0, fan: [0.198, 0, 0, 0], thumbRoot: [-0.0406, 0.0195, -0.0335], thumbDir: [-0.7225, 0.5512, -0.4173], thumbRoll: -3.2 },
  uspL: { f: [[0.6, 0.66, 0.45], [0.62, 0.682, 0.84], [0.58, 0.638, 0.435], [0.53, 0.583, 0.398]], thumb: [0.3249, 0.0916], spread: 0, thumbRoot: [-0.0394, 0.0254, -0.0386], thumbDir: [-0.6207, 0.3445, -0.7043], thumbRoll: 0.5056 },
  m4R: { f: [[-0.065, 1.038, 0.836], [0.54, 1.464, 0.98], [0.5, 1.42, 0.95], [0.36, 1.266, 0.845]], thumb: [0.5785, 0.6088], spread: 0, fan: [0.27, 0, 0, 0], thumbRoot: [-0.0412, 0.0206, -0.0341], thumbDir: [-0.7738, 0.1789, -0.6076], thumbRoll: 3.5493 },
  mp5R: { f: [[-0.009, 0.905, 1.225], [0.56, 1.486, 0.995], [0.51, 1.431, 0.957], [0.38, 1.288, 0.86]], thumb: [0.6575, 0.7089], spread: 0, fan: [0.3, 0, 0, 0], thumbRoot: [-0.0404, 0.0264, -0.034], thumbDir: [-0.9834, 0.0651, -0.1691], thumbRoll: 3.3201 },
  m249R: { f: [[-0.119, 1.41, 0.242], [0.55, 1.475, 0.987], [0.52, 1.442, 0.965], [0.38, 1.288, 0.86]], thumb: [0.5957, 0.6351], spread: 0, fan: [0.294, 0, 0, 0], thumbRoot: [-0.041, 0.02, -0.0341], thumbDir: [-0.732, 0.1732, -0.6589], thumbRoll: 3.2989 },
  awpR: { f: [[0.009, 0.522, 0.592], [0.32, 1.273, 0.822], [0.29, 1.196, 0.77], [0.18, 1.031, 0.657]], thumb: [1.0005, 0.8296], spread: 0, fan: [0.183, 0, 0, 0], thumbRoot: [-0.0422, 0.0217, -0.0347], thumbDir: [-0.1914, 0.2395, -0.9519], thumbRoll: 3.183 },
  m870R: { f: [[0.069, 1.385, 0.096], [0.5, 1.42, 0.95], [0.49, 1.409, 0.942], [0.32, 1.222, 0.815]], thumb: [0.0573, 0.0566], spread: 0, fan: [0.276, 0, 0, 0], thumbRoot: [-0.0135, 0.0345, -0.0478], thumbDir: [-0.5092, 0.3879, -0.7683], thumbRoll: 0.1779 },
  deagleR: { f: [[0.38, 0.141, 1.067], [0.6, 1.34, 0.9], [0.54, 1.274, 0.855], [0.41, 1.131, 0.757]], thumb: [0.7266, 0.6244], spread: 0, fan: [0.327, 0, 0, 0], thumbRoot: [-0.0407, 0.0269, -0.0338], thumbDir: [-0.8655, 0.309, -0.3942], thumbRoll: -3.0322 },
  deagleL: { f: [[0.58, 0.638, 0.435], [0.75, 0.825, 0.563], [0.72, 0.792, 0.54], [0.62, 0.682, 0.465]], thumb: [0.4429, 0.0871], spread: 0, thumbRoot: [-0.0396, 0.0264, -0.0397], thumbDir: [-0.3868, 0.3228, -0.8638], thumbRoll: 0.3778 },
  m4L: { f: [[0.42, 1.331, 0.907], [1.03, 1.133, 0.772], [1.12, 1.232, 0.84], [1.12, 1.232, 0.84]], thumb: [0.7405, 0.6567], spread: 0, thumbRoot: [-0.0142, 0.0452, -0.0405], thumbDir: [-0.4453, 0.8791, -0.1699], thumbRoll: 1.5273 },
  augR: { f: [[0.003, 0.789, 1.231], [0.54, 1.464, 0.98], [0.5, 1.42, 0.95], [0.36, 1.266, 0.845]], thumb: [0.6273, 0.6807], spread: 0, fan: [0.215, 0, 0, 0], thumbRoot: [-0.0403, 0.0186, -0.0347], thumbDir: [-0.8787, 0.1112, -0.4642], thumbRoll: 3.2938 },
  augL: { f: [[1.16, 1.276, 0.87], [1.19, 1.309, 0.892], [1.17, 1.287, 0.877], [1.08, 1.188, 0.81]], thumb: [0.1968, 0.1033], spread: 0, thumbRoot: [-0.0052, 0.0456, -0.0384], thumbDir: [0.1637, -0.0552, -0.985], thumbRoll: 1.5481 },
  m249GripL: { f: [[1.15, 1.265, 0.862], [1.18, 1.298, 0.885], [1.15, 1.265, 0.862], [1.05, 1.155, 0.787]], thumb: [0.0706, 0.601], spread: 0, thumbRoot: [-0.0053, 0.0409, -0.0428], thumbDir: [-0.3547, 0.0286, -0.9345], thumbRoll: 0.1861 },
  m4GripL: { f: [[1.15, 1.265, 0.862], [1.18, 1.298, 0.885], [1.15, 1.265, 0.862], [1.05, 1.155, 0.787]], thumb: [0.0706, 0.601], spread: 0, thumbRoot: [-0.0053, 0.0409, -0.0428], thumbDir: [-0.3547, 0.0286, -0.9345], thumbRoll: 0.1861 },
  m249L: { f: [[0.39, 1.298, 0.885], [1.01, 1.111, 0.757], [1.08, 1.188, 0.81], [1.08, 1.188, 0.81]], thumb: [0.7884, 0.5383], spread: 0, thumbRoot: [-0.006, 0.0436, -0.0418], thumbDir: [0.021, 0.9927, -0.1184], thumbRoll: 1.0924 },
  awpL: { f: [[0.52, 1.166, 0.795], [0.98, 1.078, 0.735], [1.06, 1.166, 0.795], [1.06, 1.166, 0.795]], thumb: [0.771, 0.7088], spread: 0, thumbRoot: [-0.0121, 0.0438, -0.0417], thumbDir: [0.1711, 0.9748, -0.1433], thumbRoll: 0.9607 },
  m870L: { f: [[0.5, 1.353, 0.922], [1.08, 1.188, 0.81], [1.13, 1.243, 0.847], [1.13, 1.243, 0.847]], thumb: [0.7983, 0.6999], spread: 0, thumbRoot: [-0.008, 0.04, -0.0444], thumbDir: [0.1398, 0.9626, -0.2322], thumbRoll: 1.0821 },
  mp5L: { f: [[1.14, 1.254, 0.855], [1.17, 1.287, 0.877], [1.15, 1.265, 0.862], [1.06, 1.166, 0.795]], thumb: [0.0579, 0.7874], spread: 0, thumbRoot: [-0.0054, 0.0203, -0.0496], thumbDir: [0.1505, 0.7062, -0.6918], thumbRoll: 0.9687 },
  // Reload grips
  augAction: { f: [[0.1, 0.11, 0.075], [0.09, 0.099, 0.068], [0.1, 0.11, 0.075], [0.11, 0.121, 0.083]], thumb: [0.2186, 0.0635], spread: 0, thumbRoot: [-0.0056, 0.0456, -0.0387], thumbDir: [0.2762, -0.3856, -0.8804], thumbRoll: 1.2234 },
  augLoad: { f: [[0.68, 0.748, 0.51], [0.94, 1.034, 0.705], [0.94, 1.034, 0.705], [0.94, 1.034, 0.705]], thumb: [0.498, 0.0572], spread: 0, thumbRoot: [-0.0307, 0.0419, -0.0328], thumbDir: [-0.8383, -0.1424, -0.5263], thumbRoll: 1.5969 },
  awpAction: { f: [[0.11, 0.121, 0.083], [0.11, 0.121, 0.083], [0.11, 0.121, 0.083], [0.12, 0.132, 0.09]], thumb: [0.2423, 0.2134], spread: 0, thumbRoot: [-0.0056, 0.0426, -0.041], thumbDir: [0.1682, -0.2209, -0.9607], thumbRoll: 1.3756 },
  awpLoad: { f: [[0.57, 0.627, 0.428], [0.5, 0.55, 0.375], [0.52, 0.957, 0.652], [0.96, 1.056, 0.72]], thumb: [0.3528, 0.0548], spread: 0, thumbRoot: [-0.0342, 0.038, -0.033], thumbDir: [-0.5561, -0.2319, -0.7981], thumbRoll: 1.7305 },
  deagleLoad: { f: [[0.61, 0.671, 0.458], [0.57, 0.627, 0.428], [0.59, 0.649, 0.443], [0.71, 0.781, 0.533]], thumb: [0.4262, 0.0895], spread: 0, thumbRoot: [-0.0277, 0.045, -0.0333], thumbDir: [-0.7099, -0.0726, -0.7005], thumbRoll: 1.6574 },
  m249Action: { f: [[0.1, 0.11, 0.075], [0.1, 0.11, 0.075], [0.1, 0.11, 0.075], [0.11, 0.121, 0.083]], thumb: [0.2215, 0.0811], spread: 0, thumbRoot: [-0.0058, 0.0452, -0.039], thumbDir: [0.1461, -0.3576, -0.9224], thumbRoll: 1.2442 },
  m249Cover: { f: [[0.09, 0.099, 0.068], [0.03, 0.033, 0.022], [0.03, 0.033, 0.022], [0.04, 0.044, 0.03]], thumb: [0.3854, 0.0568], spread: 0, thumbRoot: [-0.0061, 0.0395, -0.044], thumbDir: [0.0843, -0.2133, -0.9733], thumbRoll: 1.2426 },
  m249Load: { f: [[0.56, 0.704, 0.66], [0.54, 0.737, 0.652], [0.4, 0.44, 1.32], [0.58, 0.638, 0.652]], thumb: [0.8306, 0.8003], spread: 0, thumbRoot: [-0.0194, 0.0501, -0.0335], thumbDir: [-0.3614, 0.7776, -0.5146], thumbRoll: 1.4183 },
  m4a1Action: { f: [[0.08, 0.088, 0.06], [0.09, 0.099, 0.068], [0.24, 0.264, 1.05], [0.15, 0.165, 0.113]], thumb: [0.2585, 0.0587], spread: 0, thumbRoot: [-0.0057, 0.0401, -0.0428], thumbDir: [0.1716, -0.3368, -0.9258], thumbRoll: 0.6543 },
  m4a1Load: { f: [[1.1, 1.21, 0.825], [1.14, 1.254, 0.855], [0.86, 0.979, 1.343], [0.82, 0.924, 0.63]], thumb: [0.2499, 0.0755], spread: 0, thumbRoot: [-0.0056, 0.0505, -0.0333], thumbDir: [0.1962, -0.055, -0.979], thumbRoll: 0.4506 },
  m870Load: { f: [[0.36, 0.396, 0.27], [0.59, 0.649, 0.6], [0.77, 0.847, 0.577], [0.94, 1.034, 0.705]], thumb: [0.0422, 0.8731], spread: 0, thumbRoot: [-0.0224, 0.0404, -0.0398], thumbDir: [-1, -0.009, 0.0031], thumbRoll: 2.4297 },
  mp5kAction: { f: [[0.09, 0.099, 0.068], [0.09, 0.099, 0.068], [0.09, 0.099, 0.068], [0.1, 0.11, 0.075]], thumb: [0.1878, 0.0575], spread: 0, thumbRoot: [-0.0055, 0.0469, -0.0374], thumbDir: [0.3839, -0.4228, -0.8209], thumbRoll: 1.1662 },
  mp5kLoad: { f: [[1.17, 1.287, 0.877], [1.19, 1.309, 0.892], [1.16, 1.276, 0.87], [0.92, 1.133, 0.772]], thumb: [0.2056, 0.2337], spread: 0, thumbRoot: [-0.0057, 0.0504, -0.0331], thumbDir: [0.1698, 0.0365, -0.9848], thumbRoll: 0.7179 },
  uspLoad: { f: [[0.48, 0.528, 0.36], [0.51, 0.561, 0.383], [0.49, 0.539, 0.368], [0.67, 0.737, 0.503]], thumb: [0.7784, 0.2165], spread: 0, thumbRoot: [-0.0056, 0.045, -0.0391], thumbDir: [0.1517, -0.066, -0.9862], thumbRoll: 1.5602 },
  // a pinch: the star lies flat on the curled index finger with the thumb's pad pressed on it
  starR: { f: [[1, 1.25, 0.7], [1.42, 1.55, 0.95], [1.48, 1.55, 0.95], [1.5, 1.5, 0.95]], spread: 0, thumbRoot: [-0.0217, 0.032, -0.0538], thumbDir: [-0.0213, 0.4281, -0.9035], thumbRoll: 1.5032, thumb: [0.2589, 0.0324] },
  knifeR: { f: [[1.13, 1.364, 0.93], [1.24, 1.364, 0.93], [1.21, 1.331, 0.907], [1.13, 1.243, 0.847]], thumb: [0.778, 0.4819], spread: 0, thumbRoot: [-0.0344, 0.0341, -0.0376], thumbDir: [-0.8973, 0.1083, -0.4278], thumbRoll: 3.068 },
};

/** [side, pose] to mesh ahead of use, most likely first: the default class (M4, USP, knife), then the rest. */
export const PREWARM = [
  [1, 'm4R'], [-1, 'm4L'], [1, 'uspR'], [-1, 'uspL'], [1, 'knifeR'],
  [-1, 'm249Cover'], [-1, 'm4a1Load'], [-1, 'm4a1Action'], [-1, 'uspLoad'],
  [1, 'awpR'], [-1, 'awpL'], [1, 'deagleR'], [-1, 'deagleL'], [1, 'mp5R'], [-1, 'mp5L'],
  [1, 'm249R'], [-1, 'm249L'], [1, 'm870R'], [-1, 'm870L'], [1, 'augR'], [-1, 'augL'], [-1, 'm4GripL'], [-1, 'm249GripL'], [1, 'starR'],
  // Reload grips
  [-1, 'augAction'], [-1, 'augLoad'], [1, 'awpAction'], [-1, 'awpLoad'],
  [-1, 'deagleLoad'], [1, 'm249Action'], [-1, 'm249Load'],
  [-1, 'm870Load'], [-1, 'mp5kAction'], [-1, 'mp5kLoad']
];
