/**
 * Estação do Oriente — three platforms under the station's steel trees, with trains to run through and a footbridge
 * over them, and Lisbon outside. Not released yet, so only a dev build has it (DRAFTS in maps/index.js). The plan is in
 * layout.js, the steps still to come in todo.md (section 7).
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
import { HX, HZ, NAME } from './layout.js';
import { office } from './office.js';
import { post } from './post.js';
import { regional } from './regional.js';
import { suburban } from './suburban.js';
import { tracks } from './track.js';
import { wagons } from './wagons.js';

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
  gameplayData(B); yield;
}

export const MapOriente = {
  ID: 'oriente', NAME, SHORT: 'Oriente', build,
  LABELS: [
    { t: 'NORTH PLATFORM', x: -26, z: -17 }, { t: 'CENTRE PLATFORM', x: -26, z: 0 }, { t: 'SOUTH PLATFORM', x: 26, z: 17 },
    { t: 'CAFÉ', x: 18, z: -17.3 }, { t: 'COMMAND POST', x: -18, z: 17.3 }
  ],
  DESC: 'Three platforms under the station\'s steel trees: two trains to fight through, a footbridge over the tracks, and wagons for cover.',
  VIEW: [-HX - 8, HX + 8, 0, 27, -HZ - 8, HZ + 8],
  SHADOW: [44, 36], ORBIT: { rx: 31, rz: 8.5, h: 8, sway: 0.5 },   // (under the glass, between the rows of trees)
  MENU_SPOT: { x: -9, z: 10.6, yaw: Math.PI - 0.4 },
  CREDIT: 'Scenery from map data © OpenStreetMap contributors'
};
