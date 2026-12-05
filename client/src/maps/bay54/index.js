/**
 * Bay 54 — compact symmetric arena (72 x 52 m) on an airbase after a nuclear
 * war. The layout diagram and design notes live in layout.js; each part of the
 * map has its own file in this folder.
 *
 * API: MapBay54.build(World.B), MapBay54.NAME, MapBay54.LABELS (menu preview labels)
 */
import { a380 } from './a380.js';
import { backdrop } from './backdrop.js';
import { bridge } from './bridge.js';
import { southBank } from './cristo-rei.js';
import { apron, backyards, cargoYard, tugLane } from './cover.js';
import { dressing } from './dressing.js';
import { fuselage } from './fuselage.js';
import { gameplayData } from './gameplay.js';
import { HALF_X, LABELS, NAME, HALF_Z } from './layout.js';
import { lisbon } from './lisbon.js';
import { opsBuilding } from './ops-building.js';
import { ground, perimeter } from './site.js';

function build(B) {
  const M = B.mats;
  B.setBounds(-HALF_X, HALF_X, -HALF_Z, HALF_Z);
  ground(B, M);
  perimeter(B, M);
  opsBuilding(B, M, -1);
  opsBuilding(B, M, +1);
  fuselage(B, M);
  apron(B, M);
  cargoYard(B, M);
  tugLane(B, M);
  backyards(B, M);
  dressing(B);
  backdrop(B, M);
  bridge(B, M);
  southBank(B, M);
  lisbon(B, M);
  a380(B, M);
  gameplayData(B);
}

export const MapBay54 = { NAME, build, LABELS };
