/**
 * Aeroporto de Lisboa — gate 21 on the apron, an A350 you can walk through,
 * A321s (TAP, Lufthansa, Iberia, easyJet, Azul) parked at the next stands, taxiing
 * and taking off beyond the perimeter. Free-for-all and zombies (its zombies
 * places are in zombies/places/aeroporto.js). The layout diagram and design notes
 * live in layout.js; each part of the map has its own file in this folder.
 *
 * API: MapAeroporto.build(World.B), .update(dt) (the moving aircraft, the cabin's
 *      flicker at night), .setMood(name) (the cabin lights), .NAME,
 *      .LABELS, the menu copy (SHORT, DESC, CREDIT), and the look: SHADOW (the shadow
 *      box's half size), ORBIT (the results screen's camera orbit) and MENU_SPOT
 *      (where the loadout screen's operator stands), ZM_MENU (the zombies briefing's
 *      camera and zombies, see app/backdrop.js); see maps/index.js
 */
import { a350 } from './a350.js';
import { movingA321s, parkedA321s, updateA321s } from './a321.js';
import { airlift } from './airlift.js';
import { apron } from './apron.js';
import { cabinNight, updateCabin } from './cabin.js';
import { cover } from './cover.js';
import { details } from './details.js';
import { gameplayData } from './gameplay.js';
import { apronProps } from './ground-shadows.js';
import { groundEquipment } from './gse.js';
import { hangar } from './hangar.js';
import { jetBridge } from './jetbridge.js';
import { military } from './military.js';
import { BOUNDS, LABELS, NAME } from './layout.js';
import { remote } from './remote.js';
import { scenery } from './scenery.js';
import { terminal } from './terminal.js';

function* build(builder) {
  const B = { ...builder, props: apronProps(builder) };
  const M = B.mats;
  B.setBounds(BOUNDS.minX, BOUNDS.maxX, BOUNDS.minZ, BOUNDS.maxZ);
  apron(B, M); yield;
  terminal(B, M); yield;
  yield* a350(B, M);
  jetBridge(B, M); yield;
  yield* groundEquipment(B, M);
  military(B, M); yield;
  cover(B, M); yield;
  hangar(B, M); yield;
  yield* scenery(B, M);
  remote(B, M); yield;
  airlift(B, M); yield;
  details(B); yield;
  parkedA321s(B); yield;
  movingA321s(B); yield;
  gameplayData(B); yield;
}

export const MapAeroporto = {
  ID: 'aeroporto', NAME, SHORT: 'Aeroporto', build, LABELS,
  DESC: 'Gate 21 at Lisbon airport: fight through an A350 left at the jet bridge, under its wings and in the TAP hangar.',
  CREDIT: 'Scenery from map data © OpenStreetMap contributors',
  // (the results screen's orbit is the widest and highest the camera goes)
  VIEW: [-58, 58, 0, 27, -46, 46], DECK: 3.6,
  SHADOW: [64, 60], ORBIT: { rx: 52, rz: 40, h: 24 },
  // By day a thin haze over the far runway, next to nothing across the apron; at night knee-high on the concrete.
  // It gets indoors at ground level (the hangar), but the cabin and the jet bridge stand above it
  MIST: {
    day: { color: 0xd6dfe4, thick: 0.0018, base: 0, high: 6, most: 0.95 },
    night: { color: 0x4a5666, thick: 0.12, base: 0, high: 0.6, most: 0.6 }
  },
  MENU_SPOT: { x: 4, z: 20, yaw: Math.PI - 0.62 },
  ZM_MENU: { cam: [-0.5, 1.5, 23.5], look: [4.4, 1.25, 16.4], poses: [[4.7, 19.3, 0], [6.3, 18.8, 1], [6.6, 16.5, 0], [8.1, 17.9, 0], [4.1, 17.1, 2], [9.1, 16.1, 0]] },
  update(dt) { updateA321s(dt); updateCabin(dt); },
  setMood: (name) => cabinNight(name === 'night')
};
