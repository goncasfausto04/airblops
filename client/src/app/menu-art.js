/**
 * Pictures of the game's own things, drawn while the page runs: the Armoury's swatches. (The mode tiles' and the
 * loading screen's are files: pictures.js, taken by photos.js.)
 *
 * API
 *   snap(scene, camera, w, h)   renders a scene -> { canvas, ctx }, up to the drawing buffer's size (larger is scaled up)
 *   skinSwatches()              -> { [skin]: a JPEG data URL }: a plate in each weapon skin, for the Armoury's list ({} when
 *                               the GPU can't read back); in a small scene of its own, so any map may be showing
 */
import * as THREE from 'three';
import { SKINS } from '@shared/skins.js';
import { S } from '../core/state.js';
import { coatMaterial, setRest } from '../weapons/skins.js';
import { World } from '../world/index.js';

const _size = new THREE.Vector2();

/** Render a scene into a w x h canvas (through the bottom-left corner of the drawing buffer). */
export function snap(scene, camera, W, H) {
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
