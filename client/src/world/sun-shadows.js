/**
 * The sun's shadows, drawn our own way (three.js r128 redraws every caster of the map every frame; WebGL 2 only, the
 * old path stays for WebGL 1).
 *
 * What never moves (flush() marks it `userData.still`) is drawn once into a depth map and kept until staleShadows():
 * a map switch, a change of preset, a door gone. Each frame, only the tiles that people moved over are copied back
 * from it, and the people whose shadow the camera can see are drawn on top. So a big, sharp map costs next to nothing
 * per frame. The lookup is in light-shaders.js: the graphics card compares and blends the taps itself.
 *
 *   setShadowMap({ size, moving })   map size in pixels (0 = none); moving: people cast shadows too (off on LOW)
 *   staleShadows()                   something that stands still changed: draw the still map again
 *   drawSunShadows(renderer, scene, camera, light)   before the world is drawn (its onBeforeRender)
 *   readyShadowMap(renderer)         make the texture now, for a draw before the first frame (warm.js)
 *   warmCaster(renderer, o, camera)   draw a caster's shadow into the target that is set (warm.js); once per shader
 *   sunShadowMap, sunShadowSize      the texture the shaders look up, and its size
 */
import * as THREE from 'three';

/** A texture three.js only passes on: the depth maps are made here, straight on the GL context. */
export const sunShadowMap = new THREE.Texture();
/** x: the map's size in pixels, y: 1 / size. */
export const sunShadowSize = new THREE.Vector2(1, 1);

/** The map is split into TILES x TILES squares: the ones under a moving shadow are the ones copied back. */
const TILES = 32;
const want = { size: 0, moving: true };
let made = null, stale = true;
let moved = new Uint8Array(TILES * TILES), touched = new Uint8Array(TILES * TILES);

export function setShadowMap({ size, moving = true }) {
  if (want.size === size && want.moving === moving) return;
  Object.assign(want, { size, moving });
  stale = true;
}
export const staleShadows = () => { stale = true; };

// ---- The two depth maps ----
function depthMap(renderer, gl, size) {
  const { state } = renderer, texture = gl.createTexture(), framebuffer = gl.createFramebuffer();
  state.activeTexture();
  state.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size, size);   // (3 mm steps over the 200 m the sun's camera sees)
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  state.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  return { texture, framebuffer };
}
function drop(gl, map) { if (map) { gl.deleteFramebuffer(map.framebuffer); gl.deleteTexture(map.texture); } }

/** The maps of the wanted size, made again after a change (and after a lost context: `gl` objects don't survive it). */
function prepare(renderer, gl) {
  const size = Math.max(1, Math.min(want.size, renderer.capabilities.maxTextureSize)), epoch = renderer.properties;
  if (made && made.size === size && made.moving === want.moving && made.epoch === epoch) return;
  if (made && made.epoch === epoch) { drop(gl, made.still); drop(gl, made.live); }
  const still = depthMap(renderer, gl, size), live = want.moving && want.size ? depthMap(renderer, gl, size) : null;
  made = { size, moving: want.moving, still, live, epoch };
  const props = renderer.properties.get(sunShadowMap);
  props.__webglInit = true; props.__webglTexture = (live || still).texture;
  sunShadowSize.set(size, 1 / size);
  stale = true;
}

/** Make the maps if they aren't there: a surface that shadows fall on can't be drawn without them. */
export function readyShadowMap(renderer) { if (want.size) prepare(renderer, renderer.getContext()); }

// ---- Casters ----
// Drawn with the side that three's own shadow pass uses: the back faces of closed shapes (no acne on the lit ones)
const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const variants = new Map();
function depthMaterial(o) {
  if (o.customDepthMaterial) return o.customDepthMaterial;   // (it moves its own vertices: the zombies)
  const side = SIDE[o.material.side], key = (o.isSkinnedMesh ? 's' : o.isInstancedMesh ? 'i' : 'm') + side;
  if (!variants.has(key)) variants.set(key, new THREE.MeshDepthMaterial({ side, skinning: !!o.isSkinnedMesh }));
  return variants.get(key);
}
/** A scene that only lists meshes for one pass: they stay where they are in the real one. */
const pass = new THREE.Scene(), none = [], kept = [];
pass.autoUpdate = false;
function draw(renderer, meshes, camera) {
  meshes.forEach((m, i) => {
    kept[i] = kept[i] || {};
    kept[i].material = m.material; kept[i].visible = m.visible; kept[i].children = m.children;
    m.material = depthMaterial(m); m.visible = true; m.children = none;   // (its children are listed too, if they cast)
  });
  pass.children = meshes;
  try { renderer.render(pass, camera); } finally {
    meshes.forEach((m, i) => { m.material = kept[i].material; m.visible = kept[i].visible; m.children = kept[i].children; });
    pass.children = none;
  }
}

const warmed = new Set();
/** The shader that draws this caster's shadow, compiled ahead: a draw nobody sees, for the first of each kind. */
export function warmCaster(renderer, o, camera) {
  const key = `${depthMaterial(o).uuid}${!!o.instanceColor}`;
  if (warmed.has(key)) return;
  warmed.add(key);
  draw(renderer, [o], camera);
}

/** The casters under `o`: the still ones (hidden decks too: only their parent has to show), or the others. */
function casters(o, still, out) {
  if (o.isMesh && o.castShadow && !!o.userData.still === still && (still || o.visible)) out.push(o);
  if (!o.visible) return out;
  for (const c of o.children) if (still || !c.userData.stillGroup) casters(c, still, out);
  return out;
}

const frustum = new THREE.Frustum(), projection = new THREE.Matrix4(), ball = new THREE.Sphere(), swept = new THREE.Sphere(), toSun = new THREE.Vector3(), at = new THREE.Matrix4();
/** Whether the camera could see the shadow of what is inside `ball`: the ball drawn out along the sun's rays to y = -1. */
function shows() {
  if (ball.center.y > 15) return true;   // (the airstrike's plane: its shadow crosses the whole map)
  const run = Math.max(0, ball.center.y + ball.radius + 1) / Math.max(0.2, toSun.y);
  swept.center.copy(ball.center).addScaledVector(toSun, -run / 2);
  swept.radius = ball.radius + run / 2;
  return frustum.intersectsSphere(swept);
}
/** Mark the tiles under `ball` as drawn over. */
function mark(m) {
  const { x, y, z } = ball.center, r = ball.radius * Math.hypot(m[0], m[4], m[8]) + 0.002, s = ball.radius * Math.hypot(m[1], m[5], m[9]) + 0.002;
  const u = m[0] * x + m[4] * y + m[8] * z + m[12], v = m[1] * x + m[5] * y + m[9] * z + m[13];
  const x0 = Math.max(0, Math.floor((u - r) * TILES)), x1 = Math.min(TILES - 1, Math.floor((u + r) * TILES));
  const y0 = Math.max(0, Math.floor((v - s) * TILES)), y1 = Math.min(TILES - 1, Math.floor((v + s) * TILES));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) touched[j * TILES + i] = 1;
  return x0 <= x1 && y0 <= y1;
}
/** Whether to draw a moving caster this frame (its tiles are marked then). An instanced mesh counts as its instances. */
function wanted(o, m) {
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  if (!o.isInstancedMesh) { ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); return shows() && mark(m); }
  let any = false;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, at);
    ball.copy(o.geometry.boundingSphere).applyMatrix4(at);
    if (mark(m) && shows()) any = true;   // (all its instances are drawn, so all their tiles count)
  }
  return any;
}

/** Copy the tiles drawn over in the last frame back from the still map (all of them after a redraw). */
function restore(state, gl, all) {
  const k = made.size / TILES;
  // (the read side is bound on the context itself: r128 forgets that binding FRAMEBUFFER changes it as well)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, made.still.framebuffer);
  state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, made.live.framebuffer);
  for (let j = 0; j < TILES; j++) {
    for (let i = 0; i < TILES; i++) {
      if (!all && !moved[j * TILES + i]) continue;
      let end = i + 1;
      while (end < TILES && (all || moved[j * TILES + end])) end++;
      const top = all ? made.size : (j + 1) * k;
      gl.blitFramebuffer(i * k, j * k, end * k, top, i * k, j * k, end * k, top, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      if (all) return;
      i = end;
    }
  }
}

const view = new THREE.Vector4(), list = [];
/** Bring the sun's shadow map up to date for this frame. */
export function drawSunShadows(renderer, scene, camera, light) {
  if (!light?.castShadow || !want.size) return;
  const gl = renderer.getContext(), { state } = renderer, { shadow } = light;
  prepare(renderer, gl);
  const redraw = stale;
  if (redraw) { shadow.updateMatrices(light); stale = false; }
  toSun.copy(light.position).sub(light.target.position).normalize();

  touched.fill(0);
  list.length = 0;
  if (made.live) {
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const m = shadow.matrix.elements;
    casters(scene, false, list);
    let n = 0;
    for (const o of list) if (wanted(o, m)) list[n++] = o;
    list.length = n;
  }
  if (!redraw && !list.length && !moved.includes(1)) return;

  view.set(0, 0, made.size, made.size);
  state.setScissorTest(false);
  if (redraw) {
    state.bindFramebuffer(gl.FRAMEBUFFER, made.still.framebuffer);
    state.viewport(view);
    state.buffers.depth.setMask(true);
    state.buffers.depth.setClear(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    draw(renderer, casters(scene, true, []), shadow.camera);
  }
  if (made.live) {
    restore(state, gl, redraw);
    if (list.length) {
      state.bindFramebuffer(gl.FRAMEBUFFER, made.live.framebuffer);
      state.viewport(view);
      draw(renderer, list, shadow.camera);
    }
    [moved, touched] = [touched, moved];
  }
  renderer.setRenderTarget(renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel());
}
