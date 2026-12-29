/**
 * Estação do Oriente — three platforms under the station's steel trees, with trains to run through and a footbridge
 * over them, and Lisbon outside. For free-for-all and zombies (their places: zombies/places/oriente.js). The plan is in
 * layout.js.
 *
 * API: MapOriente.build(World.B), .NAME, .LABELS, the menu copy (SHORT, DESC) and the look: VIEW, SHADOW, ORBIT,
 *      MENU_SPOT, ZM_MENU; .setMood(name) at night the roof's glass goes dark and the city's lights come on (night.js); see
 *      maps/index.js
 */
import { alfa } from './alfa.js';
import { bridge } from './bridge.js';
import { cafe } from './cafe.js';
import { city } from './city.js';
import { cover } from './cover.js';
import { escalators } from './escalators.js';
import { fittings } from './fittings.js';
import { gameplayData } from './gameplay.js';
import { edges, outside, solids } from './greybox.js';
import { intercity } from './intercity.js';
import { HX, HZ, NAME, PLAT } from './layout.js';
import { night } from './night.js';
import { office } from './office.js';
import { post } from './post.js';
import { regional } from './regional.js';
import { suburban } from './suburban.js';
import { tracks } from './track.js';
import { traffic } from './traffic.js';
import { glassMood } from './tree.js';
import { wagons } from './wagons.js';

let moving = () => {}, dark = null;
function* build(B) {
  B.setBounds(-HX, HX, -HZ, HZ);
  yield* solids(B); yield;
  yield* suburban(B); yield;
  yield* intercity(B); yield;
  yield* alfa(B); yield;
  yield* regional(B); yield;
  yield* wagons(B); yield;
  yield* cafe(B); yield;
  yield* post(B); yield;
  bridge(B); yield;
  yield* escalators(B); yield;
  yield* cover(B); yield;
  yield* fittings(B); yield;
  tracks(B); yield;
  edges(B); yield;
  outside(B); yield;
  yield* office(B); yield;
  yield* city(B); yield;
  moving = traffic(B); yield;
  dark = night(B); yield;
  gameplayData(B); yield;
}

export const MapOriente = {
  ID: 'oriente', NAME, SHORT: 'Oriente', build,
  update(dt) { moving(dt); dark?.update(dt); },   // (what moves in the city outside)
  setMood(name) { glassMood(name); dark?.mood(name); },
  LABELS: [
    { text: 'Café', x: 18, z: -17.3 }, { text: 'Trains', x: -13, z: -5.9 }, { text: 'Escalators', x: 17, z: -2.9 },
    { text: 'Command post', x: -18, z: 13.6 }
  ],
  DESC: 'Three platforms under the station\'s steel trees: two trains to fight through, a footbridge over the tracks, and wagons for cover.',
  VIEW: [-HX - 8, HX + 8, 0, 27, -HZ - 8, HZ + 8],
  SHADOW: [44, 36], ORBIT: { rx: 31, rz: 8.5, h: 8, sway: 0.5 },   // (under the glass, between the rows of trees)
  MENU_SPOT: { x: -5, y: PLAT, z: 19.3, yaw: 2.6, turn: 1.6 },   // (between the evacuation train and the command post, looking down the platform)
  ZM_MENU: { cam: [-3.2, 1.75, 20.2], look: [2.6, 1.55, 14.2], poses: [[1.6, 17.2, 0, PLAT], [3.4, 17.6, 1, PLAT], [4.4, 15.4, 0, PLAT], [6.2, 16.4, 0, PLAT], [1.2, 14.6, 2, PLAT], [7.4, 14.6, 0, PLAT]] },   // (on the south platform, the burnt train behind them)
  CREDIT: 'Scenery from map data © OpenStreetMap contributors'
};
