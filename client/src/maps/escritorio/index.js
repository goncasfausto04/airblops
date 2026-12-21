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
function build(B) {
  B.setBounds(-HX, HX, -HZ, HZ);
  building(B, B.mats);
  furniture(B, B.mats);
  city(B);
  outside = [skyline(B), traffic(B)];
  gameplayData(B);
}

export const MapEscritorio = {
  ID: 'escritorio', NAME, SHORT: 'Escritório', build, bake, LABELS,
  update: (dt) => outside.forEach((f) => f(dt)),
  DESC: 'An open-plan office five floors over Lisbon: two galleries and a bridge over the hall, plenty of cover, and the old town and the river outside.',
  VIEW: [-HX, HX, 0, CEILING, -HZ, HZ],
  LIGHT: { ownSky: true, fog: 0xc3d9ec, fogD: 0.0007, hemi: 1.08, hemiSky: 0xf2f6ff, hemiGround: 0xb9b4aa, sunI: 1.65, unshadowed: { sunI: 0.55, hemi: 1.25 } },
  SHADOW: [37, 29], MINIMAP: 2.8, ORBIT: { rx: 14.4, rz: 10.2, h: 5.9, sway: 0.3 },
  MENU_SPOT: { x: 2.8, z: -10.4, yaw: Math.PI - 0.62 }
};
