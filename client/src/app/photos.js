/**
 * Takes the menu's pictures in the game itself: the mode tiles' and the loading screen's (pictures.js shows the saved
 * files). Dev builds only: `window.__photos`, for tools/ui/pictures.mjs, on the menu.
 *
 *   await take(name, change?)   a picture of SHOTS as a WebP data URL (`change`: other values for its fields, to try some)
 *   SHOTS                       { [file]: { map, mood, size, cam, look, fov, exposure, operators | zombies, grade, foot? } }
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { S } from '../core/state.js';
import { PLAT } from '../maps/oriente/layout.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { onEmptyMap } from './backdrop.js';
import { breathe } from './loading.js';
import { snap } from './menu-art.js';

const TILE = [640, 800], BIG = [1104, 672], WIDE = [1600, 900];   // (a small tile shows a little less than 4:5: 4% off the top and the bottom)

/** Colours over a picture: more contrast, a tint on the midtones, a little darker all over, dark edges (0 to 1). */
const DAY = { contrast: 0.55, tint: 'rgba(255,170,80,0.14)', shadow: 'rgba(20,16,30,0.06)', edge: 0.4 };
const NIGHT = { contrast: 0.25, tint: 'rgba(120,255,90,0.12)', shadow: 'rgba(0,14,6,0.05)', edge: 0.45 };
const STATION = { contrast: 0.5, tint: 'rgba(255,110,150,0.13)', shadow: 'rgba(30,12,26,0.06)', edge: 0.4 };
const OFFICE = { contrast: 0.45, tint: 'rgba(80,150,255,0.10)', shadow: 'rgba(8,18,44,0.06)', edge: 0.4 };

/** Camera and subjects of each picture, on its own map. `foot`: a tile's (the share of it hidden under its box's edge), made ready for the words on it. */
const SHOTS = {
  'tile-ffa': { map: 'ponte', size: BIG, cam: [-30, 9, 22], look: [6, 2, -4], fov: 58, exposure: 1.2, grade: DAY, foot: 0 },
  'tile-ar': {
    map: 'escritorio', size: TILE, cam: [-11.2, 1.4, 2.8], look: [-12.2, 1.4, 12], fov: 58, exposure: 1.9, grade: OFFICE, foot: 0.043,
    operators: [['A', 'm4a1', -11.5, 6.0, 3, 0.6, -0.1, 0.4], ['C', 'mp5k', -12.9, 7.9, 2.6, 2.4, -0.12, -0.3]]
  },
  // (nothing that matters near the sides: in a small window the tiles are narrower than 4:5)
  'tile-gg': {
    map: 'oriente', size: TILE, cam: [0.4, 1.67, 19.9], look: [-6, 1.0, 19.0], fov: 55, exposure: 1.35, grade: STATION, foot: 0.043,
    operators: [
      ['B', 'm9', -3.15, 19.33, 3.2, 0.6, -0.1, 0.35, PLAT],
      ['C', 'm870', -4.7, 20.29, 2.8, 2.4, -0.16, 0.45, PLAT],
      ['D', 'm249', -4.7, 18.11, 2.6, 4.1, -0.16, -0.3, PLAT],
      ['A', 'awp', -7.65, 19.7, 2.4, 1.6, -0.12, 0.4, PLAT]
    ]
  },
  'tile-zm': {
    map: 'ponte', mood: 'night', size: TILE, cam: [8.4, 1.3, 20.6], look: [12.7, 1.6, 14.8], fov: 56, exposure: 1.5, grade: NIGHT, foot: 0.043,
    // [x, z, tier, speed, phase, attack, y]
    zombies: [
      [9.8, 18.2, 1, 0.9, 1.2, -1], [10.4, 16.0, 0, 0.6, 2.9, -1], [12.2, 18.4, 0, 0.5, 0.2, -1],
      [12.6, 15.2, 2, 1.4, 4.1, -1], [14.1, 17.6, 0, 0.6, 5.2, -1], [15.6, 14.4, 1, 0.9, 0.7, -1],
      [16.9, 16.9, 0, 0.5, 3.3, -1], [18.2, 15.1, 0, 0.4, 2.0, -1], [19.6, 13.4, 1, 0.8, 4.8, -1]
    ]
  },
  // the loading screen's: a map by its id, its night with `-night`
  ponte: { map: 'ponte', size: WIDE, cam: [-30, 9, 22], look: [6, 2, -4], fov: 58, exposure: 1.2, grade: DAY },
  aeroporto: { map: 'aeroporto', size: WIDE, cam: [36, 10, 26], look: [0, 2, -2], fov: 56, exposure: 1.2, grade: DAY },
  escritorio: { map: 'escritorio', size: WIDE, cam: [-6, 4.6, 10], look: [-14, 1.4, 2], fov: 68, exposure: 1.7, grade: OFFICE },
  oriente: { map: 'oriente', size: WIDE, cam: [-31, 6.5, -14], look: [10, 6, 2], fov: 62, exposure: 1.35, grade: DAY },
  'ponte-night': {
    map: 'ponte', mood: 'night', size: WIDE, cam: [8.4, 1.5, 20.6], look: [13.5, 2.3, 13.5], fov: 58, exposure: 1.6, grade: NIGHT,
    zombies: [
      [9.8, 18.2, 1, 0.9, 1.2, -1], [10.4, 16.0, 0, 0.6, 2.9, -1], [12.2, 18.4, 0, 0.5, 0.2, -1], [12.6, 15.2, 2, 1.4, 4.1, -1],
      [14.1, 17.6, 0, 0.6, 5.2, -1], [15.6, 14.4, 1, 0.9, 0.7, -1], [16.9, 16.9, 0, 0.5, 3.3, -1], [18.2, 15.1, 0, 0.4, 2.0, -1],
      [19.6, 13.4, 1, 0.8, 4.8, -1], [8.0, 15.6, 0, 0.6, 1.7, -1], [9.4, 12.6, 1, 0.9, 3.9, -1]
    ]
  },
  'aeroporto-night': {
    map: 'aeroporto', mood: 'night', size: WIDE, cam: [-0.5, 1.6, 23.5], look: [4.9, 2.6, 14.4], fov: 58, exposure: 1.6, grade: NIGHT,
    zombies: [
      [4.7, 19.3, 0, 0.6, 1.2, -1], [6.3, 18.8, 1, 0.9, 2.9, -1], [6.6, 16.5, 0, 0.5, 0.2, -1], [8.1, 17.9, 0, 0.6, 4.1, -1],
      [4.1, 17.1, 2, 1.4, 5.2, -1], [9.1, 16.1, 0, 0.5, 0.7, -1], [2.2, 18.6, 0, 0.6, 3.1, -1], [1.6, 15.6, 1, 0.9, 0.4, -1],
      [3.2, 14.0, 0, 0.5, 2.2, -1]
    ]
  },
  'oriente-night': {
    map: 'oriente', mood: 'night', size: WIDE, cam: [0.4, 1.9, 19.9], look: [-8, 3.0, 18.6], fov: 60, exposure: 1.8, grade: NIGHT,
    zombies: [
      [-4.2, 20.6, 0, 0.6, 1.2, -1, PLAT], [-5.2, 18.4, 1, 0.9, 2.9, -1, PLAT], [-6.6, 20.0, 0, 0.5, 0.2, -1, PLAT],
      [-7.6, 18.6, 2, 1.4, 4.1, -1, PLAT], [-8.8, 20.6, 0, 0.6, 5.2, -1, PLAT], [-10, 19, 1, 0.9, 0.7, -1, PLAT],
      [-11.8, 20.2, 0, 0.5, 3.3, -1, PLAT], [-13, 18.8, 0, 0.4, 2, -1, PLAT]
    ]
  }
};

/** Yaw that faces from (x, z) toward the camera, turned by `off` radians. */
const yawTo = (x, z, cam, off = 0) => Math.atan2(-(cam[0] - x), -(cam[2] - z)) + off;

/** Put a shot's people on its map; returns what takes them away again. */
function put({ operators, zombies, cam }) {
  if (zombies) {
    Zombies.showcase(zombies.map(([x, z, tier, speed, phase, attack, y]) => ({ x, z, y, tier, speed, phase, attack, yaw: yawTo(x, z, cam, Math.sin(x * 3.1) * 0.3) })));
    return () => Zombies.showcase(null);
  }
  const group = new THREE.Group();
  (operators || []).forEach(([skin, gun, x, z, speed, phase, pitch, turn, y = 0], i) => {
    const o = Characters.create(skin, gun, i);
    o.position.set(x, y, z);
    o.rotation.y = yawTo(x, z, cam, turn);
    o.userData.rig.phase = phase;
    Characters.animate(o.userData.rig, 0.001, { speed, pitch });
    group.add(o);
  });
  S.three.scene.add(group);
  return () => { S.three.scene.remove(group); [...group.children].forEach((o) => Characters.dispose(o)); };
}

function capture({ cam, look, fov, exposure, size: [w, h] }) {
  const { renderer, scene, camera } = S.three, was = { fov: camera.fov, aspect: camera.aspect };
  camera.position.set(...cam);
  camera.lookAt(...look);
  Object.assign(camera, { fov, aspect: w / h }).updateProjectionMatrix();
  renderer.toneMappingExposure = exposure;
  World.update(0, camera);
  const picture = snap(scene, camera, w, h);
  Object.assign(camera, was).updateProjectionMatrix();
  return picture;
}

function paint({ canvas, ctx }, { contrast = 0, tint, shadow, edge }, foot) {
  const { width: w, height: h } = canvas, all = (how, style) => { ctx.globalCompositeOperation = how; ctx.fillStyle = style; ctx.fillRect(0, 0, w, h); };
  Object.assign(ctx, { globalCompositeOperation: 'soft-light', globalAlpha: contrast });
  ctx.drawImage(canvas, 0, 0);
  ctx.globalAlpha = 1;
  all('soft-light', tint);
  all('multiply', shadow);
  const v = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.2, w * 0.5, h * 0.5, Math.max(h * 0.75, w * 0.62));
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${edge})`);
  all('source-over', v);
  if (foot !== undefined) {
    // a grey layer, so the four tiles read as one set, and a dark foot for the words (as layers in the page they made the menu's first frames 30 ms longer)
    all('source-over', 'rgba(26,32,36,0.32)');
    const g = ctx.createLinearGradient(0, h * (1 - foot), 0, h * foot);
    g.addColorStop(0, 'rgba(6,8,9,0.94)');
    g.addColorStop(0.34, 'rgba(6,8,9,0.55)');
    g.addColorStop(0.68, 'rgba(6,8,9,0.05)');
    all('source-over', g);
  }
  return canvas.toDataURL('image/webp', 0.8);
}

async function take(name, change = {}) {
  const shot = { mood: 'day', ...SHOTS[name], ...change };
  while (!World.prepare(shot.map, shot.mood, 40)) await breathe();
  World.setMood(shot.mood);
  const picture = onEmptyMap(shot.map, () => { const away = put(shot); try { return capture(shot); } finally { away(); } });
  World.setMood('day');
  return paint(picture, shot.grade, shot.foot);
}

window.__photos = { SHOTS, take };
