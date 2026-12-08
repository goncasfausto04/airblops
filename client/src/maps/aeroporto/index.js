/**
 * Aeroporto de Lisboa — gate 21 on the apron, an A350 you can walk through,
 * A321s (TAP, Lufthansa, Iberia, easyJet, Azul) parked at the next stands, taxiing
 * and taking off beyond the perimeter. Free-for-all and zombies (its zombies
 * places are in zombies/places/aeroporto.js). The layout diagram and design notes
 * live in layout.js; each part of the map has its own file in this folder.
 *
 * API: MapAeroporto.build(World.B), .update(dt) (the moving aircraft, the cabin's
 *      flicker at night), .setMood(name) (the cabin lights), .NAME,
 *      .LABELS, the menu copy (SHORT, DESC), and the look: SHADOW (the shadow
 *      box's half size), ORBIT (the results screen's camera orbit) and MENU_SPOT
 *      (where the class screen's operator stands); see maps/index.js
 */
import { a350 } from './a350.js';
import { movingA321s, parkedA321s, updateA321s } from './a321.js';
import { apron } from './apron.js';
import { cabinNight, updateCabin } from './cabin.js';
import { gameplayData } from './gameplay.js';
import { groundEquipment } from './gse.js';
import { hangar } from './hangar.js';
import { jetBridge } from './jetbridge.js';
import { military } from './military.js';
import { BOUNDS, LABELS, NAME } from './layout.js';
import { scenery } from './scenery.js';

function build(B) {
  const M = B.mats;
  B.setBounds(BOUNDS.minX, BOUNDS.maxX, BOUNDS.minZ, BOUNDS.maxZ);
  apron(B, M);
  a350(B, M);
  jetBridge(B, M);
  groundEquipment(B, M);
  military(B, M);
  hangar(B, M);
  scenery(B, M);
  parkedA321s(B);
  movingA321s(B);
  gameplayData(B);
}

export const MapAeroporto = {
  ID: 'aeroporto', NAME, SHORT: 'Aeroporto', build, LABELS,
  DESC: 'Gate 21 at Lisbon airport: fight through an A350 left at the jet bridge, under its wings and in the TAP hangar.',
  SHADOW: [64, 60], ORBIT: { rx: 52, rz: 40, h: 24 },
  MENU_SPOT: { x: 4, z: 20, yaw: Math.PI - 0.62 },
  update(dt) { updateA321s(dt); updateCabin(dt); },
  setMood: (name) => cabinNight(name === 'night')
};
