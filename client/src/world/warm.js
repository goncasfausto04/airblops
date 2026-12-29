/**
 * Getting something ready to be drawn for the first time. The first draw of a mesh paints its textures, sends them
 * and its triangles to the graphics card and compiles its shaders: for a whole map at once, that is a freeze of half
 * a second. Here each mesh is drawn on its own beforehand, into a picture of a few pixels that nobody sees.
 *
 *   warm(renderer, scene, root, tell)   a generator, one small piece of work per step: everything under `root`, which may
 *                                 be hidden or not in the scene yet; what is hidden below it is left out, unless its
 *                                 userData.warm is set. tell(part) says how much is done, 0 to 1
 *
 * A texture that a material hands to its shader itself (onBeforeCompile) must also be a property of the material (any
 * name), or it is painted all at once at the first draw.
 *
 * Before a shader that is probably new it yields 'long', for that to get a turn of its own.
 *
 * It is drawn in the real scene, with its lights and fog and nothing else: they are part of what a shader is compiled for.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { readyShadowMap, warmCaster } from './sun-shadows.js';

const nothing = () => {}, none = [];
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
let target = null;

const kinds = new Set();
/** Whether this looks like the first mesh of its kind, whose shader is still to be compiled (up to 40 ms, in one piece). */
function newKind(o, m) {
  const maps = Object.keys(m).filter((k) => m[k]?.isTexture);
  const kind = [m.type, m.side, m.fog, m.vertexColors, m.alphaTest, m.transparent, o.isInstancedMesh, o.isSkinnedMesh, o.receiveShadow, m.customProgramCacheKey(), ...maps].join();
  return kinds.size < kinds.add(kind).size;
}

/** What shows under `o`, in `out`: everything that is drawn, or only the lights. */
function gather(o, want, out, top = true) {
  if (!top && !o.visible && !o.userData.warm) return out;
  if (want(o)) out.push(o);
  o.children.forEach((c) => gather(c, want, out, false));
  return out;
}

/** Draw one object, in the light of the scene. */
function drawOne(renderer, scene, o) {
  const was = { children: scene.children, background: scene.background, before: scene.onBeforeRender, after: scene.onAfterRender };
  const own = { children: o.children, visible: o.visible, frustumCulled: o.frustumCulled }, to = renderer.getRenderTarget();
  scene.children = [...gather(scene, (x) => x.isLight, []), o];
  scene.background = null;
  scene.onBeforeRender = scene.onAfterRender = nothing;   // (the shadows, the mist and the culling are for real frames)
  Object.assign(o, { children: none, visible: true, frustumCulled: false });
  try {
    readyShadowMap(renderer);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    if (o.castShadow && o.isMesh) warmCaster(renderer, o, camera);
  } finally {
    renderer.setRenderTarget(to);
    Object.assign(o, own);
    Object.assign(scene, { children: was.children, background: was.background, onBeforeRender: was.before, onAfterRender: was.after });
  }
}

export function* warm(renderer, scene, root, tell = nothing) {
  // (sRGB, as the canvas is: that is compiled in as well)
  target ||= new THREE.WebGLRenderTarget(4, 4, { encoding: THREE.sRGBEncoding });
  root.updateWorldMatrix(true, true);
  const seen = new Set(), all = gather(root, (x) => (x.isMesh || x.isPoints || x.isLine || x.isSprite) && x.material, []);
  for (const [i, o] of all.entries()) {
    tell(i / all.length);
    for (const m of [].concat(o.material)) {
      for (const tex of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value)]) {
        if (!tex?.isTexture || seen.has(tex)) continue;
        seen.add(tex);
        while (!Assets.paint(performance.now() + 4, tex)) yield;
        if (!tex.isRenderTargetTexture && tex.image?.width) { renderer.initTexture(tex); yield; }
      }
    }
    if ([].concat(o.material).filter((m) => newKind(o, m)).length) yield 'long';
    drawOne(renderer, scene, o);
    yield;
  }
}
