/**
 * Ponte 25 de Abril — compact symmetric arena (72 x 52 m) on the deck of the
 * bridge over the Tagus, after a nuclear war. The layout diagram and design
 * notes live in layout.js; each part of the map has its own file in this
 * folder, and the real-Lisbon scenery around it is built from geo.js.
 *
 * API: MapPonte.build(World.B), MapPonte.NAME, MapPonte.LABELS (menu preview labels), VIEW (the space the cameras
 *      stay in) and the menu copy (SHORT, DESC, CREDIT); see maps/index.js
 */
import { a380 } from './a380.js';
import { bridge } from './bridge.js';
import { bus } from './bus.js';
import { city } from './city.js';
import { convoyLane, midLanes, wreckLane, yards } from './cover.js';
import { cristoRei } from './cristo-rei.js';
import { bunting, dressing } from './dressing.js';
import { gameplayData } from './gameplay.js';
import { WATER_Y } from './geo.js';
import { HALF_X, LABELS, NAME, HALF_Z } from './layout.js';
import { landmarks } from './landmarks.js';
import { ground, perimeter } from './site.js';
import { showHouse } from './show-house.js';
import { terrain } from './terrain.js';

function* build(B) {
  const M = B.mats;
  B.setBounds(-HALF_X, HALF_X, -HALF_Z, HALF_Z);
  ground(B, M); yield;
  perimeter(B, M); yield;
  showHouse(B, M, -1); yield;
  showHouse(B, M, +1); yield;
  bunting(B, M); yield;
  bus(B, M); yield;
  midLanes(B, M); yield;
  convoyLane(B, M); yield;
  wreckLane(B, M); yield;
  yards(B, M); yield;
  dressing(B, M); yield;
  bridge(B, M); yield;
  terrain(B, M); yield;
  yield* city(B, M);
  landmarks(B, M); yield;
  cristoRei(B, M); yield;
  a380(B, M); yield;
  gameplayData(B); yield;
}

export const MapPonte = {
  ID: 'ponte', NAME, SHORT: 'Ponte', build, LABELS,
  VIEW: [-42, 42, 0, 24, -34, 34],   // (the box every camera stays in: what faces away from all of it isn't built)
  // By day it lies on the river, far below the players; at night knee-high along the deck
  MIST: {
    day: { color: 0xd6dfe4, thick: 0.011, base: WATER_Y, high: 9, most: 0.92 },
    night: { color: 0x4a5666, thick: 0.12, base: 0, high: 0.6, most: 0.6 }
  },
  DESC: 'War on the bridge, 35 m over the Tagus: two show houses turned strongholds face off across a burnt-out double-decker bus.',
  CREDIT: 'Scenery from map data © OpenStreetMap contributors'
};
