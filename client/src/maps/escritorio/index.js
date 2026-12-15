/**
 * Escritório — an open-plan office on the fifth floor, for arena 1v1 only: a hall two storeys high with a
 * gallery at each end, a bridge over the glazed meeting room, the lifts, a kitchen, an archive, and Lisbon outside. The plan is in layout.js.
 *
 * API: MapEscritorio.build(World.B), .NAME, .LABELS, the menu copy (SHORT, DESC), and the look: LIGHT (indoor
 *      light, see world/environment.js setLight), SHADOW, ORBIT (the results camera stays under the ceiling),
 *      MINIMAP (pixels per metre: twice the big maps'), MENU_SPOT (the briefing's operator), VIEW; see maps/index.js
 */
import { building } from './building.js';
import { city } from './city.js';
import { furniture } from './furniture.js';
import { gameplayData } from './gameplay.js';
import { CEILING, HX, HZ, LABELS, NAME } from './layout.js';

function build(B) {
  B.setBounds(-HX, HX, -HZ, HZ);
  building(B, B.mats);
  furniture(B, B.mats);
  city(B, B.mats);
  gameplayData(B);
}

export const MapEscritorio = {
  ID: 'escritorio', NAME, SHORT: 'Escritório', build, LABELS,
  DESC: 'An open-plan office five floors over Lisbon: two galleries and a bridge over the desks, and plenty of places to hide.',
  VIEW: [-HX, HX, 0, CEILING, -HZ, HZ],
  LIGHT: { hemi: 1.05, hemiSky: 0xf2f6ff, hemiGround: 0xb9b4aa, sunI: 1.9, unshadowed: { sunI: 0.55, hemi: 1.25 } },
  SHADOW: [32, 25], MINIMAP: 3.2, ORBIT: { rx: 12.2, rz: 8.6, h: 4.9, sway: 0.3 },
  MENU_SPOT: { x: -8.9, z: 2.6, yaw: Math.PI - 0.62 }
};
