/**
 * The hangar — the menu's own room, not a map anyone plays: a bombed maintenance hangar at dusk, where a squad
 * waits under a hole in the roof with a wrecked A321neo behind it, and the mushroom cloud in the open doorway
 * (the shared sky draws it to the north, which is why the door is there). Nothing has a collider that matters.
 *
 * The camera looks north (-Z) from HOME.cam; the menu's columns cover the left, so the squad stands right of the middle.
 * The sun comes over the camera's right shoulder (SUN_DIR), through the holes in the roof (shell.js HOLES).
 *
 * API: MapHangar.build(World.B), update(dt), setGraphics(preset) (no fire, shafts or embers on LOW), LIGHT, SHADOW,
 *      HOME { cam, look, fov, squad: [[skin, gun, x, z, yaw, pose]] } and MENU_SPOT, the loadout screen's operator while its
 *      own map isn't ready (app/backdrop.js)
 *   shell.js   the building, the ground outside and what stands about
 *   wrecks.js  the broken aircraft
 *   dressing.js the small things: floor, kit, luggage, sign, lamps, hoist
 *   air.js     light shafts, fires, smoke and embers
 */
import { air, setAir, updateAir } from './air.js';
import { dressing } from './dressing.js';
import { shell } from './shell.js';
import { wrecks } from './wrecks.js';

export const MapHangar = {
  ID: 'hangar', NAME: 'Hangar', SHORT: 'Hangar', DESC: '', LABELS: [],
  * build(B) {
    B.setBounds(-12, 12, -12, 12);
    shell(B, B.mats); yield;
    wrecks(B, B.mats); yield;
    dressing(B, B.mats); yield;
    air(B); yield;
  },
  update: updateAir,
  setGraphics: (q) => setAir(q.sky !== 'lite'),
  AIR: [-24, 24, -1, 15, -32, 18],   // (3 m past the walls and the roof, 6 out of the doorway)
  LIGHT: { night: 0.94, dusk: 0.8, fog: 0x4a2a18, fogD: 0.011, sky: [0.6, 0.55, 0.68], ground: [0.16, 0.12, 0.09], sun: 0xffd9a8, sunI: 2.6, unshadowed: { sunI: 0.9 } },
  SHADOW: [30, 30],
  MENU_SPOT: { x: 0.9, z: 1.6, yaw: Math.PI - 0.62 },   // (its camera ends up next to HOME's)
  HOME: {
    cam: [0.3, 1.35, 6.6], look: [-0.9, 1.95, 0], fov: 42,
    squad: [
      ['A', 'm4a1', 0.75, 1.0, Math.PI + 0.25, { low: 1 }],
      ['C', 'm249', 2.15, 0.1, Math.PI - 0.45, { low: 0.8 }],
      ['B', 'awp', -0.65, -0.6, Math.PI + 0.75, { low: 0.9 }],
      ['D', 'm870', 1.6, -1.9, Math.PI + 0.1, { low: 1 }]
    ]
  }
};
