/**
 * Menu art: the pictures on the main menu's mode tiles, one from each map, rendered
 * from the game's own scene a moment after the menu shows (Main builds the maps then),
 * and graded on a 2D canvas. No image files: the art is the map, the operators and the horde.
 *
 *   Free-for-all three operators on the airport's apron, the A350 behind them, in warm daylight
 *   Zombies      the horde shambling at the camera in the dark, eyes glowing,
 *                graded green, on the bridge
 *   Arena 1v1    two operators in the office's hall, the city behind them
 *
 * API
 *   MODE_ART              [{ mode, map }]: the pictures to take, in order
 *   modeArt(mode, onMap)  a generator, a small piece of work per step, that returns a JPEG data URL (null when the GPU
 *                         can't read back); onMap(fn) runs fn with the picture's map showing (backdrop.js onEmptyMap)
 *   renderModeArt(mode)   the same all at once, on the map that is showing (dev builds)
 *   skinSwatches()        -> { [skin]: a JPEG data URL }: a plate in each weapon skin, for the Armoury's list ({} when
 *                         the GPU can't read back); in a small scene of its own, so any map may be showing
 */
import * as THREE from 'three';
import { SKINS } from '@shared/skins.js';
import { Characters } from '../characters/characters.js';
import { S } from '../core/state.js';
import { coatMaterial, setRest } from '../weapons/skins.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { render } from './renderer.js';

const W = 640, H = 800;   // picture size (the tiles are 4:5)

/** Camera and subjects of each picture, on the ground of its own map. */
const SHOTS = {
  mp: {
    cam: [30, 1.25, 14], look: [14, -0.6, 4], fov: 55, exposure: 1.35,
    // [skin, gun, x, z, speed, phase, pitch, turn (radians off facing the camera)]
    operators: [
      ['A', 'm4a1', 26.4, 12.1, 3.0, 0.6, -0.24, 0.5],
      ['C', 'm249', 25.2, 9.2, 2.6, 2.4, -0.2, 0.35],
      ['D', 'awp', 22.2, 11.4, 2.4, 4.1, -0.18, 0.6]
    ],
    grade: { tint: 'rgba(255,170,80,0.10)', shadow: 'rgba(20,16,30,0.35)', vignette: 0.6 }
  },
  ar: {
    cam: [-11.2, 1.4, 2.8], look: [-12.2, 1.4, 12], fov: 58, exposure: 1.9,
    operators: [['A', 'm4a1', -11.5, 6.0, 3, 0.6, -0.1, 0.4], ['C', 'mp5k', -12.9, 7.9, 2.6, 2.4, -0.12, -0.3]],
    grade: { tint: 'rgba(80,150,255,0.14)', shadow: 'rgba(8,18,44,0.35)', vignette: 0.6 }
  },
  zm: {
    cam: [6.4, 1.25, 21.6], look: [12.5, 1.05, 15.5], fov: 50, exposure: 0.42,
    // [x, z, tier, speed, phase, attack]
    zombies: [
      [9.8, 18.2, 1, 0.9, 1.2, -1], [10.4, 16.0, 0, 0.6, 2.9, -1], [12.2, 18.4, 0, 0.5, 0.2, -1],
      [12.6, 15.2, 2, 1.4, 4.1, -1], [14.1, 17.6, 0, 0.6, 5.2, -1], [15.6, 14.4, 1, 0.9, 0.7, -1],
      [16.9, 16.9, 0, 0.5, 3.3, -1], [18.2, 15.1, 0, 0.4, 2.0, -1], [19.6, 13.4, 1, 0.8, 4.8, -1]
    ],
    grade: { tint: 'rgba(120,255,90,0.16)', shadow: 'rgba(0,14,6,0.45)', vignette: 0.85 }
  }
};

const _size = new THREE.Vector2();

/** Yaw that faces from (x, z) toward the camera, turned by `off` radians. */
const yawTo = (x, z, cam, off = 0) => Math.atan2(-(cam[0] - x), -(cam[2] - z)) + off;

/** Render a scene into a w x h canvas (through the bottom-left corner of the drawing buffer). */
function snap(scene, camera, W, H) {
  const { renderer } = S.three;
  const pr = renderer.getPixelRatio();
  renderer.getDrawingBufferSize(_size);
  const k = Math.min(1, _size.x / W, _size.y / H);
  const w = Math.floor(W * k), h = Math.floor(H * k);
  renderer.setViewport(0, 0, w / pr, h / pr);
  renderer.setScissor(0, 0, w / pr, h / pr);
  renderer.setScissorTest(true);
  renderer.clear();
  renderer.render(scene, camera);

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  // The drawing buffer is still intact within this task, so it can be copied without preserveDrawingBuffer
  ctx.drawImage(renderer.domElement, 0, _size.y - h, w, h, 0, 0, W, H);

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, _size.x / pr, _size.y / pr);
  return { canvas, ctx };
}

/** Render the map from `shot` into a W x H canvas. */
function capture(shot) {
  const { renderer, scene, camera } = S.three;
  const saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, aspect: camera.aspect, exposure: renderer.toneMappingExposure };
  camera.position.set(...shot.cam);
  camera.fov = shot.fov; camera.aspect = W / H;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);
  renderer.toneMappingExposure = shot.exposure;
  World.update(0, camera);
  const picture = snap(scene, camera, W, H);
  renderer.toneMappingExposure = saved.exposure;
  camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
  camera.fov = saved.fov; camera.aspect = saved.aspect;
  camera.updateProjectionMatrix();
  return picture;
}

/** Colour grade: a tint over the midtones, crushed shadows, a vignette and a little film grain. In turns. */
function* grade({ canvas, ctx }, g) {
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = g.tint; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = g.shadow; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W * 0.5, H * 0.42, H * 0.2, W * 0.5, H * 0.5, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${g.vignette})`);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  yield;
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  yield;
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** How long one step of getting the subjects ready may take, in milliseconds. */
const STEP = 6;
/** Take the picture on its map; the page's own view is drawn again at once, so nothing flickers. */
const take = (shot, onMap, put, away) => {
  const picture = onMap(() => { put(); try { return capture(shot); } finally { away(); } });
  render(false);
  return picture;
};

/** A picture with operators posed on the map. */
function* operatorsArt(shot, onMap) {
  const ops = new THREE.Group();
  try {
    for (const [i, [skin, gun, x, z, speed, phase, pitch, turn = 0]] of shot.operators.entries()) {
      const o = Characters.create(skin, gun, i);
      o.position.set(x, 0, z);
      o.rotation.y = yawTo(x, z, shot.cam, turn);
      o.userData.rig.phase = phase;
      Characters.animate(o.userData.rig, 0.001, { speed, pitch });
      ops.add(o);
      yield;
      while (!World.warm(o, performance.now() + STEP)) yield;
    }
    return take(shot, onMap, () => S.three.scene.add(ops), () => S.three.scene.remove(ops));
  } finally { [...ops.children].forEach((o) => Characters.dispose(o)); }
}

function* zombiesArt(shot, onMap) {
  const poses = shot.zombies.map(([x, z, tier, speed, phase, attack]) => ({ x, z, tier, speed, phase, attack, yaw: yawTo(x, z, shot.cam, (Math.sin(x * 3.1) * 0.3)) }));
  while (!Zombies.warm(performance.now() + STEP)) yield;
  return take(shot, onMap, () => Zombies.showcase(poses), () => Zombies.showcase(null));
}

/** One tile's picture; a failure (no read-back on this GPU) leaves the tile on its plain background. */
export function* modeArt(mode, onMap = (fn) => fn()) {
  const shot = SHOTS[mode];
  try {
    const picture = yield* (shot.zombies ? zombiesArt : operatorsArt)(shot, onMap);
    yield;
    return yield* grade(picture, shot.grade);
  } catch { return null; }
}
/** All of it now, on the map that is showing. */
function renderModeArt(mode) {
  const steps = modeArt(mode);
  for (;;) { const { done, value } = steps.next(); if (done) return value; }
}

/** The tiles' pictures, in the order they are taken (the first two modes first), each on its own map. */
export const MODE_ART = [{ mode: 'mp', map: 'aeroporto' }, { mode: 'zm', map: 'ponte' }, { mode: 'ar', map: 'escritorio' }];

const SWATCH = { w: 144, h: 80 };
/** How much of the gun a swatch shows (metres along it) and around where (z): most skins a hand's width. */
const PLATE = { titanium: [0.7, -0.14], ramp: [0.2, -0.16], azulejo: [0.11, 0] };

export function skinSwatches() {
  const out = {}, scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-0.9, 0.9, 0.5, -0.5, 0, 4);
  scene.environment = S.three.scene.environment;
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(-1, 1.4, 1.6);
  scene.add(sun);
  scene.onBeforeRender = () => World.lightFrom(camera, 1, { sky: [0.35, 0.35, 0.35], ground: [0.35, 0.35, 0.35] });
  camera.position.z = 2;
  const exposure = S.three.renderer.toneMappingExposure;
  S.three.renderer.toneMappingExposure = 1;
  try {
    for (const skin of Object.keys(SKINS)) {
      const [wide, z] = PLATE[skin] || [0.2, -0.1], k = wide / 1.8;
      // (the plate's face is the gun's right side: across it runs the gun's z, the muzzle to the right)
      const rest = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -k), new THREE.Vector3(0, k, 0), new THREE.Vector3(k, 0, 0)).setPosition(0.02, 0, z);
      const plate = new THREE.Mesh(setRest(new THREE.PlaneGeometry(1.8, 1), rest), coatMaterial('hard', { skin }, 'm4a1'));
      scene.add(plate);
      out[skin] = snap(scene, camera, SWATCH.w, SWATCH.h).canvas.toDataURL('image/jpeg', 0.88);
      scene.remove(plate); plate.geometry.dispose();
    }
  } catch { /* no pictures: the list works without */ }
  S.three.renderer.toneMappingExposure = exposure;
  return out;
}

/** Testing aid (dev builds): tweak SHOTS from the console and re-render. */
if (import.meta.env.DEV) window.__menuArt = { SHOTS, renderModeArt };
