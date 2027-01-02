/**
 * Pictures of the player's guns, with the skin and the attachments on them, for the loadout screen's rows and cards:
 * side on, the muzzle to the right, on nothing (transparent).
 *
 * They are taken while the screen shows, a turn a frame (build the gun, draw it, read it back), and kept for as long as
 * the page is open; the screen works without them until then. The guns stand in a small scene of their own. Its lights are as
 * many and of the same kinds as the world's, all but one of them dark: three.js builds a shader per number of
 * lights, so any other set would build every gun material's shader again, which takes far longer than the picture.
 *
 * API
 *   gunPicture(gun)    the <img> of that gun as it is now, its picture in it if it has been taken (else the one before, with
 *                      what was on it then, or none)
 *   takePictures()     take those the page shows and has none for (after drawing the rows and cards)
 *   takingPictures()   busy with them: Main builds no map meanwhile (a gun and a piece of a map in one frame is a long frame)
 */
import * as THREE from 'three';
import { Armoury } from '../match/armoury.js';
import { S } from '../core/state.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';

const W = 1024, H = 512;
const FOV = 16, FILL = 0.94;      // the lens, and how much of the picture the gun fills
const AROUND = [0.5, 0.52, 0.55];   // the light from all sides

const pictures = new Map();   // gun and look -> its picture's address ('' if it could not be taken)
const latest = new Map();     // gun -> its picture taken or shown last
let target = null, camera = null, running = false;

const keyOf = (gun, look) => `${gun}|${Weapons.lookKey(look)}`;

export function gunPicture(gun) {
  const key = keyOf(gun, Armoury.look(gun, true)), taken = pictures.get(key), url = taken || latest.get(gun);
  if (taken) latest.set(gun, taken);
  return `<img class="gun-pic" alt="" draggable="false" data-gun="${gun}" data-pic="${key}"${url ? ` src="${url}"` : ''}${taken ? '' : ' data-wanted'}>`;
}

const missing = () => [...document.querySelectorAll('img.gun-pic[data-wanted]')].find((i) => i.offsetParent && !pictures.has(i.dataset.pic));
const frame = () => new Promise((done) => { requestAnimationFrame(done); });

export const takingPictures = () => running;

export async function takePictures() {
  if (running) return;
  running = true;
  try {
    await frame();   // (the pause menu's picker is drawn just before it opens)
    for (let img; (img = missing());) {
      const { gun, pic } = img.dataset, look = Armoury.look(gun, true);
      let url = '';
      // (the look may have changed since the row was drawn: then another row is on its way)
      if (keyOf(gun, look) !== pic) { pictures.set(pic, ''); continue; }
      try { url = await take(gun, look); } catch { /* the row does without */ }
      pictures.set(pic, url);
      if (!url) continue;
      latest.set(gun, url);
      document.querySelectorAll('img.gun-pic[data-wanted]').forEach((i) => { if (i.dataset.pic === pic) { i.src = url; delete i.dataset.wanted; } });
    }
  } finally { running = false; }
}

/** One picture, over a few frames. */
async function take(gun, look) {
  await frame();
  const scene = stage();
  const model = Weapons.display(gun, look), box = new THREE.Box3();
  model.rotation.set(0.05, -Math.PI / 2 + 0.1, 0);   // (a little from the front and above, or it looks cut out of card)
  model.updateMatrixWorld(true);
  model.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  box.setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  model.position.sub(mid);
  scene.add(model);
  const high = Math.max(size.y, size.x * H / W) / FILL;
  camera.position.z = high / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) + size.z / 2;
  await frame();
  draw(scene);
  scene.remove(model);
  // (read two frames later, when the graphics card is done with it: asking at once would wait for it)
  await frame(); await frame();
  const pixels = new Uint8Array(W * H * 4);
  S.three.renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
  await frame();
  return cut(pixels);
}

/** A new scene with the world's kinds of lights. */
function stage() {
  target ||= Object.assign(new THREE.WebGLMultisampleRenderTarget(W, H), { samples: 4 });
  target.texture.encoding = S.three.renderer.outputEncoding;
  camera ||= new THREE.PerspectiveCamera(FOV, W / H, 0.05, 30);
  const scene = new THREE.Scene(), world = S.three.scene;
  scene.environment = world.environment;
  scene.fog = world.fog;
  let sun = null;
  world.traverseVisible((o) => {
    if (!o.isLight) return;
    const twin = o.isDirectionalLight ? new THREE.DirectionalLight() : o.isSpotLight ? new THREE.SpotLight() : o.isPointLight ? new THREE.PointLight() : o.isHemisphereLight ? new THREE.HemisphereLight() : null;
    if (!twin) return;
    twin.castShadow = o.castShadow;   // (no shadow is drawn: that is the world scene's own doing)
    twin.intensity = 0;
    if (o.isDirectionalLight && !sun) sun = twin;
    scene.add(twin);
  });
  if (sun) { sun.color.set(0xfff1dc); sun.intensity = 2.6; sun.position.set(-1, 2.2, 1.8); }
  scene.onBeforeRender = () => World.lightFrom(camera, 1, { sky: AROUND, ground: AROUND });
  return scene;
}

const _clear = new THREE.Color();
function draw(scene) {
  const { renderer } = S.three, exposure = renderer.toneMappingExposure, alpha = renderer.getClearAlpha();
  renderer.getClearColor(_clear);
  renderer.toneMappingExposure = 1;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.setClearColor(_clear, alpha);
  renderer.toneMappingExposure = exposure;
}

/** The pixels (bottom row first, their colours multiplied by their alpha) as a PNG's address, cut to the gun. */
async function cut(px) {
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0, i = 3; y < H; y++) {
    for (let x = 0; x < W; x++, i += 4) {
      const a = px[i];
      if (!a) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (a < 255) { const k = 255 / a; px[i - 3] = Math.min(255, px[i - 3] * k); px[i - 2] = Math.min(255, px[i - 2] * k); px[i - 1] = Math.min(255, px[i - 1] * k); }
    }
  }
  if (x1 < 0) return '';
  const w = x1 - x0 + 1, h = y1 - y0 + 1, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) { const at = ((y1 - y) * W + x0) * 4; image.data.set(px.subarray(at, at + w * 4), y * w * 4); }
  ctx.putImageData(image, 0, 0);
  const blob = await new Promise((done) => { canvas.toBlob(done); });
  return blob ? URL.createObjectURL(blob) : '';
}
