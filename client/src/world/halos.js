/**
 * Halos: the soft glow round a lit lamp at night. All the still ones of a map are one mesh (one draw call): a square per
 * halo that the vertex shader turns to the camera. They add light to the picture only; what a lamp gives its surroundings
 * is the soft light's work (light-volume.js), and there is no full-screen pass.
 *
 * A halo is tested against the depth like anything else, so walls hide it. It is drawn a little nearer the eye than its
 * lamp (PULL), or the lamp's own body would cut it in half. It shrinks close up (nearer than NEAR metres it never looks
 * larger) and past FAR it stops looking smaller, fades with the night's haze, and one with a direction fades as you leave
 * its beam. The same on every preset. Moving ones (zombies' eyes) are one instanced mesh; they never grow with distance,
 * so they stay within what shows of the body.
 *
 * haloQueue(), setHaloQueue(q): what is queued so far, put aside while a half-built map waits (world/index.js).
 *
 * API: addHalo(at, color, size, to, always) queue one: its middle, a hex colour, its radius in metres, the way its lamp
 *      faces (null, or straight down: all round), always: by day too; buildHalos(parent) the queued ones as a mesh, once per
 *      map; haloMood(name) 'day' puts them out; movingHalos(scene, max) -> { begin(), add(at, color, size, to), end() },
 *      filled again every frame (color a THREE.Color, to a unit vector), out by day like the rest
 */
import * as THREE from 'three';

let queued = [];
const haze = { value: 0 };

/** near, far and pull in metres (see above); far 0: a halo gets smaller with distance like anything else. */
const material = ({ near, far, pull }) => new THREE.ShaderMaterial({
  uniforms: { haze },
  vertexShader: `
    attribute vec2 corner; attribute vec3 tone; attribute vec4 beam; attribute float size;
    uniform float haze;
    varying vec2 vAt; varying vec3 vTone;
    void main() {
      vec4 c = modelViewMatrix * vec4(position, 1.0);
      float d = max(length(c.xyz), 0.01);
      vec3 out3 = (cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz) / d;
      float seen = mix(1.0, smoothstep(-0.05, 0.75, dot(out3, beam.xyz)), beam.w);
      vAt = corner;
      vTone = tone * seen * exp(-0.5 * haze * haze * d * d);
      // (nearer and smaller by the same share: it looks the same, but stands in front of its lamp)
      float k = 1.0 - min(${pull.toFixed(2)}, 0.5 * d) / d;
      c.xyz *= k;
      c.xy += corner * size * max(min(1.0, d / ${near.toFixed(1)}), ${far ? `d / ${far.toFixed(1)}` : '0.0'}) * k * step(0.004, seen);
      gl_Position = projectionMatrix * c;
    }`,
  fragmentShader: `
    varying vec2 vAt; varying vec3 vTone;
    void main() {
      float r = length(vAt);
      if (r >= 1.0) discard;
      float edge = 1.0 - r, glow = 0.55 * exp(-22.0 * r * r) + 0.42 * edge * edge * (0.35 + 0.65 * edge);
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;   // (hides the steps of a dark, slow fade)
      gl_FragColor = vec4(max(vTone * glow + grain / 255.0, 0.0), 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const LAMP = { near: 6, far: 26, pull: 0.35 };
const mat = material(LAMP), alwaysMat = material(LAMP), movingMat = material({ near: 2.5, far: 0, pull: 0.12 });
mat.visible = movingMat.visible = false;   // (day, until haloMood says otherwise)
const readHaze = (renderer, scene) => { haze.value = scene.fog?.density || 0; };

export const haloQueue = () => queued;
export function setHaloQueue(q) { queued = q || []; }

export function addHalo(at, color, size, to = null, always = false) {
  const c = new THREE.Color(color).convertLinearToSRGB();   // (added to the finished picture, so in its own colours)
  queued.push({ always, at: at.clone(), tone: c.toArray(), size, beam: to && to.y > -0.9 ? [to.x, to.y, to.z, 1] : [0, 0, 0, 0] });
}

export function buildHalos(parent) {
  const list = queued.splice(0);
  still(parent, list.filter((h) => !h.always), mat);
  still(parent, list.filter((h) => h.always), alwaysMat);
}
function still(parent, list, material) {
  if (!list.length) return;
  const place = [], corner = [], tone = [], beam = [], size = [], index = [], box = new THREE.Box3();
  list.forEach((h, i) => {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((q) => { place.push(...h.at.toArray()); corner.push(...q); tone.push(...h.tone); beam.push(...h.beam); size.push(h.size); });
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k));
    box.expandByPoint(h.at);
  });
  const geo = new THREE.BufferGeometry();
  Object.entries({ position: [place, 3], corner: [corner, 2], tone: [tone, 3], beam: [beam, 4], size: [size, 1] })
    .forEach(([name, [data, n]]) => geo.setAttribute(name, new THREE.Float32BufferAttribute(data, n)));
  geo.setIndex(index);
  geo.boundingBox = box.expandByScalar(Math.max(...size) * 1.5);
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(geo, material);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  mesh.renderOrder = 2;   // (after the window panes)
  mesh.userData.noLight = true;
  mesh.onBeforeRender = readHaze;
  parent.add(mesh);
}

/** Halos that move: one instanced mesh for up to `max` of them. */
export function movingHalos(scene, max) {
  const geo = new THREE.InstancedBufferGeometry(), at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
  const a = { position: at(3), tone: at(3), beam: at(4), size: at(1) }, tone = new THREE.Color();
  geo.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  Object.entries(a).forEach(([name, attribute]) => geo.setAttribute(name, attribute));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(geo, movingMat);
  mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
  mesh.onBeforeRender = readHaze;
  scene.add(mesh);
  let n = 0;
  return {
    begin() { n = 0; },
    add(p, color, size, to) {
      if (n >= max) return;
      tone.copy(color).convertLinearToSRGB();
      a.position.setXYZ(n, p.x, p.y, p.z); a.tone.setXYZ(n, tone.r, tone.g, tone.b);
      a.beam.setXYZW(n, to.x, to.y, to.z, 1); a.size.setX(n, size);
      n++;
    },
    end() {
      geo.instanceCount = n; mesh.visible = n > 0;
      if (n) Object.values(a).forEach((attribute) => { attribute.needsUpdate = true; });
    }
  };
}

export function haloMood(name) { mat.visible = movingMat.visible = name === 'night'; }
