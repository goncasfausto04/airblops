/**
 * Menu art: the pictures on the main menu's mode tiles, rendered from the
 * game's own scene once at boot (behind the loading screen), then graded on a
 * 2D canvas. No image files: the art is the map, the operators and the horde.
 *
 *   Multiplayer  three operators pushing up a lane of the deck, the main cable
 *                and the tower behind them, in warm daylight
 *   Zombies      the horde shambling at the camera in the dark, eyes glowing,
 *                graded green
 *
 *   Arena 1v1    two operators in the office's hall, the city behind them, rendered after the menu shows
 *                (the office isn't built at boot)
 *
 * API
 *   renderModeArt() -> { mp, zm }   JPEG data URLs (null when the GPU can't read back)
 *   renderArenaArt() -> url | null  with the office showing (backdrop.js onEmptyMap)
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { S } from '../core/state.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';

const W = 640, H = 800;   // picture size (the tiles are 4:5)

/** Camera and subjects of each picture. Positions are on the deck (y = 0 is the road). */
const SHOTS = {
  mp: {
    cam: [-8.4, 1.25, 22.6], look: [-7.9, 0.9, 12], fov: 52, exposure: 1.02,
    // [skin, gun, x, z, speed, phase, pitch, turn (radians off facing the camera)]
    operators: [
      ['A', 'm4a1', -8.9, 18.6, 3.0, 0.6, -0.24, 0.5],
      ['C', 'm249', -6.1, 16.0, 2.6, 2.4, -0.2, 0.35],
      ['D', 'awp', -10.6, 14.6, 2.4, 4.1, -0.18, 0.6]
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

/** Render the scene from `shot` into a W x H canvas (through the bottom-left corner of the drawing buffer). */
function capture(shot) {
  const { renderer, scene, camera } = S.three;
  const pr = renderer.getPixelRatio();
  renderer.getDrawingBufferSize(_size);
  const k = Math.min(1, _size.x / W, _size.y / H);
  const w = Math.floor(W * k), h = Math.floor(H * k);
  const saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, aspect: camera.aspect, exposure: renderer.toneMappingExposure };

  camera.position.set(...shot.cam);
  camera.fov = shot.fov; camera.aspect = W / H;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);
  renderer.toneMappingExposure = shot.exposure;
  World.update(0, camera);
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
  renderer.toneMappingExposure = saved.exposure;
  camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
  camera.fov = saved.fov; camera.aspect = saved.aspect;
  camera.updateProjectionMatrix();
  return { canvas, ctx };
}

/** Colour grade: a tint over the midtones, crushed shadows, a vignette and a little film grain. */
function grade({ canvas, ctx }, g) {
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = g.tint; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = g.shadow; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W * 0.5, H * 0.42, H * 0.2, W * 0.5, H * 0.5, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${g.vignette})`);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** A picture with operators posed on the map. */
function operatorsArt(shot) {
  const scene = S.three.scene;
  const ops = shot.operators.map(([skin, gun, x, z, speed, phase, pitch, turn = 0], i) => {
    const o = Characters.create(skin, gun, i);
    o.position.set(x, 0, z);
    o.rotation.y = yawTo(x, z, shot.cam, turn);
    o.userData.rig.phase = phase;
    Characters.animate(o.userData.rig, 0.001, { speed, pitch });
    scene.add(o);
    return o;
  });
  try { return grade(capture(shot), shot.grade); } finally { ops.forEach((o) => Characters.dispose(o)); }
}

function zombiesArt() {
  const shot = SHOTS.zm;
  Zombies.showcase(shot.zombies.map(([x, z, tier, speed, phase, attack]) => ({ x, z, tier, speed, phase, attack, yaw: yawTo(x, z, shot.cam, (Math.sin(x * 3.1) * 0.3)) })));
  try { return grade(capture(shot), shot.grade); } finally { Zombies.showcase(null); }
}

/** Both tile pictures; a failure (no read-back on this GPU) leaves that tile on its plain background. */
export function renderModeArt() {
  const safe = (fn) => { try { return fn(); } catch { return null; } };
  return { mp: safe(() => operatorsArt(SHOTS.mp)), zm: safe(zombiesArt) };
}

/** The arena tile's picture; the office has to be the map showing. */
export function renderArenaArt() {
  try { return operatorsArt(SHOTS.ar); } catch { return null; }
}

/** Testing aid (dev builds): tweak SHOTS from the console and re-render. */
if (import.meta.env.DEV) window.__menuArt = { SHOTS, renderModeArt, renderArenaArt };
