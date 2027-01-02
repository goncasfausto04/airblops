/**
 * Renderer, scenes, cameras and the graphics presets.
 *
 * Two scenes are drawn every frame: the world, then — after clearing the depth
 * buffer — the first-person viewmodel (hands and gun) with its own camera, so the
 * gun never clips into walls. Handles are stored in S.three for other modules.
 *
 * Graphics (Config.settings.quality): HIGH, MEDIUM, LOW, or AUTO (the default),
 * which picks one from the GPU at boot (detectQuality) and, in a match, lowers
 * the render resolution step by step while the frame rate stays low
 * (adaptResolution). Anti-aliasing is fixed when the WebGL context is made, so
 * a change of it applies at the next load; everything else applies at once.
 */
import * as THREE from 'three';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { World } from '../world/index.js';
import { installLighting } from '../world/light-shaders.js';

/**
 * ratio: the most device pixels drawn per CSS pixel (below 1, the browser scales the picture up);
 * shadows: the sun's shadow map size (0 = none), soft: how its edges are blended (0 to 2, see SOFT), people: they cast
 * shadows too, not only what stands still (that is drawn once: world/sun-shadows.js); air: the points a map's soft light
 * is worked out for, once (world/light-volume.js; it costs memory and a second after a map is built, not frame time);
 * sky: 'full' or 'lite' (no clouds or plumes); ash: falling dust; aa: multisampling (at boot);
 * flashlight: the spot light zombies' nights give the player (a light more in every lit material).
 */
export const PRESETS = {
  HIGH:   { ratio: 1.5,  shadows: 4096, soft: 2, people: true,  air: 2.4e6, sky: 'full', ash: true,  aa: true,  flashlight: true },
  MEDIUM: { ratio: 1,    shadows: 2048, soft: 1, people: true,  air: 1.2e6, sky: 'full', ash: true,  aa: false, flashlight: true },
  LOW:    { ratio: 0.75, shadows: 2048, soft: 0, people: false, air: 7e5,   sky: 'lite', ash: false, aa: false, flashlight: false }
};
/** The shadow filters (compiled into every lit material by three.js's names: world/light-shaders.js). */
const SOFT = [THREE.BasicShadowMap, THREE.PCFShadowMap, THREE.PCFSoftShadowMap];

let detected = 'HIGH';
/** The preset in use: the setting, or what AUTO detected. */
export const activeQuality = () => (Config.settings.quality === 'AUTO' ? detected : Config.settings.quality);

/**
 * A preset for this machine from the GPU's name (a throwaway context reads it): software renderers and
 * Intel HD/UHD graphics get LOW, other integrated GPUs MEDIUM, the rest HIGH. Few cores or little
 * memory also mean LOW.
 */
function detectQuality() {
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
  } catch { /* no WebGL here: the real renderer reports it */ }
  const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu) || cores <= 2 || memory <= 2) return 'LOW';
  if (/intel/i.test(gpu) && !/arc/i.test(gpu)) return /iris/i.test(gpu) ? 'MEDIUM' : 'LOW';
  if (/mali|adreno|powervr|videocore|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics/i.test(gpu)) return 'MEDIUM';
  return 'HIGH';
}

/** Create the WebGL renderer on `canvas` plus the world and viewmodel scenes/cameras. */
export function createRenderer(canvas) {
  detected = detectQuality();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: PRESETS[activeQuality()].aa, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.CustomToneMapping;   // (the game's own curve: world/light-shaders.js)
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;   // (three's own shadow pass never runs: world/sun-shadows.js draws them)
  renderer.shadowMap.type = SOFT[PRESETS[activeQuality()].soft];
  installLighting(renderer);
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  // (near 0.1, not 0.05: twice the depth precision, so far surfaces close together don't flicker;
  // the camera never comes nearer than 0.2 m to a wall)
  const camera = new THREE.PerspectiveCamera(Config.settings.fov, innerWidth / innerHeight, 0.1, 2400);
  camera.rotation.order = 'YXZ';
  const vmScene = new THREE.Scene();
  const vmCamera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10);
  Object.assign(S.three, { renderer, scene, camera, vmScene, vmCamera });
  addEventListener('resize', onResize);   // (from here on: the window may change size while the game loads)
  return S.three;
}

/** Dynamic resolution (AUTO only): a factor on the preset's pixel ratio, lowered while a match runs slow. */
const dyn = { scale: 1, ceiling: 1, time: 0, frames: 0, good: 0, raisedAt: -1e9 };
const MIN_SCALE = 0.6;

/** Apply the graphics setting: pixel ratio, shadows, sky and dust. */
export function applyQuality() {
  const q = PRESETS[activeQuality()], { renderer, scene, vmScene } = S.three;
  if (Config.settings.quality !== 'AUTO') Object.assign(dyn, { scale: 1, ceiling: 1, good: 0 });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.ratio) * dyn.scale);
  renderer.setSize(innerWidth, innerHeight);
  const type = SOFT[q.soft];
  if (renderer.shadowMap.type !== type) {
    // (the shadow filter is compiled into every lit material)
    renderer.shadowMap.type = type;
    [scene, vmScene].forEach((s) => s.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }));
  }
  World.setGraphics(q);
}

/**
 * Per frame (AUTO only): count frames over 2 s windows of a running match. Under 45 fps the resolution
 * drops a step (down to MIN_SCALE); after 8 s at 57+ fps it comes back up a step, but a step that
 * brought the frame rate down again within 15 s isn't tried again. `ms` is the real time since the
 * last frame: a long stall (a map build, a shader compile) doesn't count.
 */
export function adaptResolution(ms, running) {
  if (!running || Config.settings.quality !== 'AUTO' || ms > 250) { if (!running) dyn.time = dyn.frames = 0; return; }
  dyn.time += ms; dyn.frames++;
  if (dyn.time < 2000) return;
  const fps = (dyn.frames * 1000) / dyn.time, now = performance.now();
  dyn.time = dyn.frames = 0;
  let scale = dyn.scale;
  if (fps < 45 && scale > MIN_SCALE) {
    scale = Math.max(MIN_SCALE, scale * 0.85);
    if (now - dyn.raisedAt < 15000) dyn.ceiling = scale;   // the last step up was too much
    dyn.good = 0;
  } else if (fps >= 57 && scale < dyn.ceiling) {
    if (++dyn.good >= 4) { scale = Math.min(dyn.ceiling, scale / 0.85); dyn.raisedAt = now; dyn.good = 0; }
  } else dyn.good = 0;
  if (scale !== dyn.scale) { dyn.scale = scale; applyQuality(); }
}

function onResize() {
  const { renderer, camera, vmCamera } = S.three;
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCamera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  vmCamera.updateProjectionMatrix();
}

/** Compile every shader up front so the first seconds of a match do not stutter. */
export function warmUp() {
  const { renderer, scene, camera, vmScene, vmCamera } = S.three;
  try { renderer.compile(scene, camera); renderer.compile(vmScene, vmCamera); } catch { /* optional */ }
}

/** The last frame's totals including shadows and the first-person view. */
export const frameInfo = () => S.three.renderer.info.render;

/** Draw the world, then the viewmodel on top when `withViewmodel`. */
export function render(withViewmodel) {
  const { renderer, scene, camera, vmScene, vmCamera } = S.three;
  // r128 normally resets after shadows and again for the gun. Count the whole frame together.
  const info = renderer.info, autoReset = info.autoReset;
  info.autoReset = false;
  info.reset();
  renderer.clear();
  renderer.render(scene, camera);
  if (withViewmodel) {
    renderer.clearDepth();
    renderer.render(vmScene, vmCamera);
  }
  info.autoReset = autoReset;
}
