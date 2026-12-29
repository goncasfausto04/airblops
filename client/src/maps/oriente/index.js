/**
 * Estação do Oriente — three platforms under the station's steel trees, with trains to run through and a footbridge
 * over them, and Lisbon outside. For free-for-all; zombies are still to come (todo.md, section 7). The plan is in
 * layout.js.
 *
 * API: MapOriente.build(World.B), .NAME, .LABELS, the menu copy (SHORT, DESC) and the look: VIEW, SHADOW, ORBIT,
 *      MENU_SPOT; see maps/index.js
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
import { office } from './office.js';
import { post } from './post.js';
import { regional } from './regional.js';
import { suburban } from './suburban.js';
import { tracks } from './track.js';
import { traffic } from './traffic.js';
import { wagons } from './wagons.js';

let moving = () => {};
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
  gameplayData(B); yield;
}

export const MapOriente = {
  ID: 'oriente', NAME, SHORT: 'Oriente', build,
  update: (dt) => moving(dt),   // (what moves in the city outside)
  LABELS: [
    { text: 'Café', x: 18, z: -17.3 }, { text: 'Trains', x: -13, z: -5.9 }, { text: 'Escalators', x: 17, z: -2.9 },
    { text: 'Command post', x: -18, z: 13.6 }
  ],
  DESC: 'Three platforms under the station\'s steel trees: two trains to fight through, a footbridge over the tracks, and wagons for cover.',
  VIEW: [-HX - 8, HX + 8, 0, 27, -HZ - 8, HZ + 8],
  SHADOW: [44, 36], ORBIT: { rx: 31, rz: 8.5, h: 8, sway: 0.5 },   // (under the glass, between the rows of trees)
  MENU_SPOT: { x: -5, y: PLAT, z: 19.3, yaw: 2.6, turn: 1.6 },   // (between the evacuation train and the command post, looking down the platform)
  CREDIT: 'Scenery from map data © OpenStreetMap contributors'
};
