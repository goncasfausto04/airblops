/**
 * Ponte 25 de Abril — compact symmetric arena (72 x 52 m) on the deck of the
 * bridge over the Tagus, after a nuclear war. The layout diagram and design
 * notes live in layout.js; each part of the map has its own file in this
 * folder, and the real-Lisbon scenery around it is built from geo.js.
 *
 * API: MapPonte.build(World.B), MapPonte.NAME, MapPonte.LABELS (menu preview labels) and the
 *      menu copy (SHORT, DESC, CREDIT); see maps/index.js
 */
import { a380 } from './a380.js';
import { bridge } from './bridge.js';
import { bus } from './bus.js';
import { city } from './city.js';
import { commandPost } from './command-post.js';
import { convoyLane, midLanes, wreckLane, yards } from './cover.js';
import { cristoRei } from './cristo-rei.js';
import { dressing } from './dressing.js';
import { gameplayData } from './gameplay.js';
import { HALF_X, LABELS, NAME, HALF_Z } from './layout.js';
import { landmarks } from './landmarks.js';
import { ground, perimeter } from './site.js';
import { terrain } from './terrain.js';

function build(B) {
  const M = B.mats;
  B.setBounds(-HALF_X, HALF_X, -HALF_Z, HALF_Z);
  ground(B, M);
  perimeter(B, M);
  commandPost(B, M, -1);
  commandPost(B, M, +1);
  bus(B, M);
  midLanes(B, M);
  convoyLane(B, M);
  wreckLane(B, M);
  yards(B, M);
  dressing(B);
  bridge(B, M);
  terrain(B, M);
  city(B, M);
  landmarks(B, M);
  cristoRei(B, M);
  a380(B, M);
  gameplayData(B);
}

export const MapPonte = {
  ID: 'ponte', NAME, SHORT: 'Ponte', build, LABELS,
  DESC: 'War on the bridge, 35 m over the Tagus: two command posts face off across a burnt-out double-decker bus.',
  CREDIT: 'Scenery from map data © OpenStreetMap contributors'
};
