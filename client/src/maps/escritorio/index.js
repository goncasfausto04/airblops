/**
 * Escritório — an open-plan office on the fifth floor, for arena 1v1 only: a hall two storeys high with a
 * gallery at each end, a bridge over the glazed meeting room, the lifts, a kitchen, an archive, and Lisbon outside. The plan is in layout.js.
 *
 * API: MapEscritorio.build(World.B), .NAME, .LABELS, the menu copy (SHORT, DESC), and the look: LIGHT (indoor
 *      light, see world/environment.js setLight), SHADOW, ORBIT (the results camera stays under the ceiling),
 *      MINIMAP (pixels per metre: twice the big maps'), MENU_SPOT (the briefing's operator), VIEW; see maps/index.js
 */
import { bake } from './lighting.js';
import { building } from './building.js';
import { city } from './city.js';
import { furniture } from './furniture.js';
import { gameplayData } from './gameplay.js';
import { skyline } from './skyline.js';
import { traffic } from './traffic.js';
import { CEILING, HX, HZ, LABELS, NAME } from './layout.js';

let outside = [];
function* build(B) {
  B.setBounds(-HX, HX, -HZ, HZ);
  building(B, B.mats); yield;
  furniture(B, B.mats); yield;
  yield* city(B);
  outside = [skyline(B), traffic(B)]; yield;
  gameplayData(B); yield;
}

export const MapEscritorio = {
  ID: 'escritorio', NAME, SHORT: 'Escritório', build, bake, LABELS,
  update: (dt) => outside.forEach((f) => f(dt)),
  DESC: 'An open-plan office five floors over Lisbon: two galleries and a bridge over the hall, plenty of cover, and the old town and the river outside.',
  VIEW: [-HX, HX, 0, CEILING, -HZ, HZ],
  AIR: [-HX - 3, HX + 3, -1, CEILING + 3, -HZ - 3, HZ + 3],
  LIGHT: { ownSky: true, fog: 0xc3d9ec, fogD: 0.0007, sky: [1.5, 1.75, 2.1], ground: [0.7, 0.67, 0.62], sunI: 2.6, unshadowed: { sunI: 0.55 } },
  SHADOW: [37, 29], MINIMAP: 2.8, ORBIT: { rx: 14.4, rz: 10.2, h: 5.9, sway: 0.3 },
  MENU_SPOT: { x: 2.8, z: -10.4, yaw: Math.PI - 0.62 }
};
