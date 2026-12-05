/**
 * Renderer, scenes and cameras.
 *
 * Two scenes are drawn every frame: the world, then — after clearing the depth
 * buffer — the first-person viewmodel (hands and gun) with its own camera, so the
 * gun never clips into walls. Handles are stored in S.three for other modules.
 */
import * as THREE from 'three';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { World } from '../world/index.js';

/** Create the WebGL renderer on `canvas` plus the world and viewmodel scenes/cameras. */
export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(Config.settings.fov, innerWidth / innerHeight, 0.05, 2400);
  camera.rotation.order = 'YXZ';
  const vmScene = new THREE.Scene();
  const vmCamera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10);
  Object.assign(S.three, { renderer, scene, camera, vmScene, vmCamera });
  return S.three;
}

/** Apply the graphics setting: pixel ratio and shadows. */
export function applyQuality() {
  const high = Config.settings.quality === 'HIGH';
  S.three.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, high ? 1.5 : 1));
  S.three.renderer.setSize(innerWidth, innerHeight);
  World.setShadows(high);
}

export function onResize() {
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

/** Draw one frame: the world, then the viewmodel on top when `withViewmodel`. */
export function render(withViewmodel) {
  const { renderer, scene, camera, vmScene, vmCamera } = S.three;
  renderer.clear();
  renderer.render(scene, camera);
  if (withViewmodel) {
    renderer.clearDepth();
    renderer.render(vmScene, vmCamera);
  }
}
