/**
 * Lighting and atmosphere: a bright Lisbon sun with shadows, the light of the
 * sky and the ground (how much of it reaches a spot is worked out per map:
 * light-volume.js), a procedural sky dome (blue sky, drifting clouds, a few
 * smoke plumes on the horizon and a distant mushroom cloud), its picture for
 * reflections (PMREM), light haze and a little drifting dust.
 *
 * Zombies plays at night (setMood('night')): the same sky darkened under a
 * dim moon and stars, the mushroom cloud's core still glowing, a night PMREM
 * (built the first time), weak blue moonlight, dark fog that swallows the
 * city, and a flashlight on the camera (left out on the low preset, where the
 * night is a little lighter instead; adding or removing a light recompiles
 * every material, so it only changes with the preset).
 *
 * An indoor map has its own daylight (setLight, a map's LIGHT), and no dust.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { createAsh, setAsh, updateAsh } from './ash.js';
import { fadeVolume, setOpenAir } from './light-volume.js';
import { setMist } from './mist.js';
import { SUN_DIR } from './state.js';
import { setShadowMap, staleShadows } from './sun-shadows.js';

let sunLight = null, hemiLight = null, skyMesh = null, skyMat = null, envTex = null, rendererRef = null, sceneRef = null;
let nightEnv = null, mood = 'day', flash = null, flashOn = false;
const _size = new THREE.Vector2(), _fwd = new THREE.Vector3(), _right = new THREE.Vector3();

/**
 * Light, fog and sky for each mood (night: lowLit is the low preset's, with no flashlight). sky: the light the open sky
 * throws on a white surface facing up; ground: the light the ground round the map throws on one facing down (both linear,
 * a neutral grey: a brown one tinted every underside olive, the wings' above all). At night these two are all that a side
 * turned from the moon gets: less than this and it is a black shape, a bluer sky and wood looks like metal.
 * lamps: how much of the lamps' light (1).
 */
const MOODS = {
  day: { sky: [0.5, 0.63, 0.87], ground: [0.4, 0.385, 0.365], sun: 0xffefdb, sunI: 3.15, fog: 0xc3d1dc, fogD: 0.0009, night: 0 },
  night: { sky: [0.068, 0.074, 0.106], ground: [0.02, 0.02, 0.022], sun: 0xa7b8dc, sunI: 0.32, fog: 0x06070a, fogD: 0.0175, night: 1, lamps: 0.32, lowLit: { sky: [0.078, 0.086, 0.126], sunI: 0.48 } }
};

/** Horizontal direction of the mushroom cloud (south-west, beyond the river and the bridge). */
const BOMB_DIR = new THREE.Vector2(0.24, -0.97).normalize();   // far up the estuary, beyond Cacilhas (game north-north-east)

let puffTex = null;
/** The sky's one noise picture (clouds, smoke): looked up a few times a pixel in place of working noise out there. */
function puffs() {
  if (puffTex) return puffTex;
  const { fbm, vnoise } = Assets, N = 256, d = new Uint8Array(N * N * 4), stretch = (v, k) => Math.max(0, Math.min(255, 255 * (0.5 + (v - 0.5) * k)));
  // (heaps: noise folded over itself, so its tops are round and the gaps between them sharp)
  const heap = (u, v, f, seed) => { let s = 0, a = 0.5, n = 0; for (let o = 0; o < 5; o++) { s += a * (1 - Math.abs(vnoise(u * f, v * f, f, seed + o) * 2 - 1)); n += a; a *= 0.5; f *= 2; } return s / n; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    d[i] = stretch(fbm(u * 5, v * 5, 5, 201, 5) * 0.7 + heap(u, v, 8, 211) * 0.3, 1.9);
    d[i + 1] = stretch(heap(u, v, 6, 221), 1.7);
    d[i + 2] = stretch(fbm(u * 4, v * 24, 24, 231, 5), 2);
    d[i + 3] = stretch(fbm(u * 6, v * 6, 6, 241, 4), 2);
  }
  puffTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  puffTex.wrapS = puffTex.wrapT = THREE.RepeatWrapping; puffTex.magFilter = THREE.LinearFilter; puffTex.minFilter = THREE.LinearMipmapLinearFilter; puffTex.generateMipmaps = true;
  return puffTex;
}

function makeSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, time: { value: 0 }, sunBoost: { value: 1 }, bombDir: { value: BOMB_DIR.clone() }, night: { value: 0 }, dusk: { value: 0 }, puffs: { value: puffs() } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform float time; uniform float sunBoost; uniform vec2 bombDir; uniform float night; uniform float dusk;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      const float SQUARES = 34.0, STARS = 0.22;   // (the night's stars: how fine the sky is cut up, the share of it with one)
      /** Three numbers of its own for each square of a grid. */
      vec3 scatter(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      uniform sampler2D puffs;   // (r: billows, g: finer ones, b: streaks, a: wisps; seamless)
      float dense(vec2 p) { return texture2D(puffs, p * 0.11).r * 0.62 + texture2D(puffs, p * 0.37 + 0.3).g * 0.38; }
      /** Signed angle from direction a to b in the horizontal plane. */
      float angleTo(vec2 a, vec2 b) { return atan(a.x * b.y - a.y * b.x, dot(a, b)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 zenith = vec3(0.085, 0.235, 0.62), horizon = vec3(0.66, 0.76, 0.86), ground = vec3(0.40, 0.39, 0.36);
        vec3 col = mix(horizon, zenith, 1.0 - exp(-h * 3.4));
        if (d.y < 0.0) col = mix(horizon * 0.92, ground, clamp(-d.y * 5.0, 0.0, 1.0));
        float sd = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.85, 0.6) * pow(sd, 6.0) * 0.17;
        col += vec3(1.0, 0.92, 0.75) * pow(sd, 48.0) * 0.4 * sunBoost;
        col += vec3(1.0, 0.97, 0.9) * smoothstep(0.9991, 0.9995, sd) * 3.5 * sunBoost;
        float el = asin(clamp(d.y, -1.0, 1.0));
        vec2 flat2 = normalize(d.xz + vec2(1e-5));
        // A few smoke plumes beyond the horizon, leaning with the wind. They are thin and low, so
        // most sky pixels skip them before the costly noise (a plume tops out below el 0.26)
        #ifndef LITE
        for (int i = 0; i < 3; i++) {
          if (el < -0.005 || el > 0.27) break;
          float fi = float(i);
          float a = fi * 2.1 + 0.4 + hash(vec2(fi, 3.0)) * 0.5;
          float top = 0.10 + hash(vec2(fi, 7.0)) * 0.16;
          float dx = angleTo(vec2(sin(a), cos(a)), flat2) - el * 0.9;
          float w = 0.005 + el * 0.22;
          if (abs(dx) > 3.5 * w || el > top) continue;   // exp(-12) and beyond: invisible
          float n = texture2D(puffs, vec2(dx * 7.0, el * 3.6 - time * 0.018 + fi * 0.6)).r;
          float m = exp(-(dx / w) * (dx / w)) * smoothstep(top, top * 0.3, el) * smoothstep(-0.004, 0.006, el) * (0.45 + 0.75 * n);
          col = mix(col, mix(vec3(0.34, 0.33, 0.33), horizon, 0.3 + el), clamp(m, 0.0, 0.7));
        }
        #endif
        // Clouds on a level sheet: heaps lit from the sun's side, dark where the cloud towards the sun is thick, a bright rim
        // against the sun, and high streaks of ice above them (the lite sky, for the low graphics setting: heaps only)
        float cloudAmt = 0.0;
        vec2 uv = d.xz / (h + 0.11) + vec2(time * 0.012, time * 0.005);
        float thick = dense(uv), high = smoothstep(0.015, 0.2, d.y);
        #ifndef LITE
        float ice = texture2D(puffs, uv * vec2(0.05, 0.13) + 0.6).b * texture2D(puffs, uv * 0.6).a;
        col = mix(col, vec3(0.93, 0.96, 1.0), smoothstep(0.16, 0.62, ice) * high * 0.55);
        thick += (texture2D(puffs, uv * 1.7).g - 0.5) * 0.1;
        float before = dense(uv + sunDir.xz * 0.42);
        #else
        float before = thick;
        #endif
        float c = smoothstep(0.555, 0.69, thick);
        if (c > 0.0) {
          float lit = exp(-max(before - 0.48, 0.0) * 4.6) * (1.0 - 0.25 * smoothstep(0.6, 0.8, thick));
          vec3 cloud = mix(vec3(0.42, 0.49, 0.6), vec3(1.12, 1.08, 1.02), lit);
          cloud += vec3(1.0, 0.86, 0.62) * pow(sd, 10.0) * (0.25 + 0.7 * (1.0 - c));
          cloudAmt = c * high * 0.94;
          col = mix(col, mix(horizon, cloud, 0.35 + 0.65 * high), cloudAmt);
        }
        // Mushroom cloud: dark billowing stem and cap with a fiery core, lit on top
        float az = angleTo(bombDir, flat2);
        vec3 fire = vec3(0.0);
        float smoked = 0.0;
        if (abs(az) < 0.45 && el > -0.02 && el < 0.45) {
          float n = texture2D(puffs, vec2(az * 4.2, el * 4.2 - time * 0.004)).r, n2 = texture2D(puffs, vec2(az * 9.0 + 0.4, el * 9.0 + time * 0.005)).g;
          const float capY = 0.28, capW = 0.15, capH = 0.075;
          float dCap = length(vec2(az / capW, (el - capY) / (el < capY ? capH * 0.7 : capH)));
          float cap = smoothstep(1.05, 0.8, dCap + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.2);
          float ws = 0.026 + 0.035 * smoothstep(0.07, 0.0, el) + 0.03 * smoothstep(0.17, 0.25, el);
          float stem = smoothstep(1.0, 0.7, abs(az) / ws + (n - 0.5) * 0.7) * smoothstep(capY, capY - 0.02, el) * smoothstep(-0.01, 0.005, el);
          float skirt = smoothstep(1.0, 0.6, length(vec2(az / 0.15, el / 0.025)) + (n - 0.5) * 0.6);
          float m = max(cap, max(stem, skirt * 0.9));
          float lit = clamp((el - capY) / capH * 0.6 + 0.4, 0.0, 1.0) * cap * (0.5 + 0.7 * n2);
          vec3 smoke = mix(vec3(0.34, 0.30, 0.28), vec3(1.0, 0.86, 0.68), lit);
          float core = exp(-dCap * 2.4) * smoothstep(capY + capH, capY - capH, el) + stem * smoothstep(0.03, capY, el) * 0.5;
          fire = vec3(1.3, 0.5, 0.15) * core * (0.25 + n2 * 0.6);
          smoke += fire;
          smoke = mix(smoke, horizon, 0.22);
          col = mix(col, smoke, clamp(m, 0.0, 1.0));
          smoked = clamp(m, 0.0, 1.0);
          fire *= smoked;
        }
        // Night: the same sky, dark (clouds show as dim shapes), a reddish glow low on the horizon
        // from the fires, the moon where the sun was, stars between the clouds
        if (night > 0.0) {
          vec3 dark = col * vec3(0.022, 0.032, 0.075) + mix(vec3(0.045, 0.022, 0.018), vec3(0.002, 0.004, 0.012), pow(h, 0.3));
          if (d.y < 0.0) dark = vec3(0.012, 0.012, 0.016);
          dark += fire * 0.55;
          if (dusk > 0.0) dark += (vec3(0.85, 0.26, 0.05) * exp(-max(el, 0.0) * 9.0) + vec3(0.16, 0.07, 0.09) * exp(-max(el, 0.0) * 2.2)) * dusk * (1.0 - cloudAmt * 0.5);
          dark += vec3(0.75, 0.8, 0.95) * smoothstep(0.99955, 0.99975, sd) * (1.0 - cloudAmt * 0.8);
          dark += vec3(0.2, 0.24, 0.32) * pow(sd, 400.0) * 0.6;
          #ifndef LITE
          // Stars: the sky laid out flat (every square of it the same share of the sky), and in a few squares a star,
          // with a place, a size and a brightness of its own: most faint, a few bright. One smaller than a pixel is drawn
          // a pixel wide and that much fainter, or it would flicker as the player turns
          float pixel = 0.5 * (dot(dFdx(d), dFdx(d)) + dot(dFdy(d), dFdy(d)));
          vec2 square = floor(d.xz / sqrt(1.0 + h) * SQUARES);
          vec3 own = scatter(square);
          if (d.y > 0.05 && own.z < STARS) {
            vec2 at = (square + 0.12 + 0.76 * own.xy) / SQUARES;
            vec3 off = d - vec3(at * sqrt(2.0 - dot(at, at)), 1.0 - dot(at, at)).xzy;
            float haze = 1.0 - smoothstep(0.05, 0.5, d.y), k = own.z / STARS, bright = 0.14 + 0.32 * k + 1.1 * pow(k, 10.0);
            float size = 1.5e-6 * (0.5 + bright), wide = max(size, pixel), disc = max(1.0 - dot(off, off) / (4.0 * wide), 0.0);
            dark += mix(vec3(1.0, 0.86, 0.72), vec3(0.76, 0.87, 1.0), own.x) * (max(bright - 0.25 * haze, 0.0) * (1.0 - haze) * disc * disc * size / wide
              * (1.0 - cloudAmt) * (1.0 - smoked) * (1.0 - smoothstep(0.99, 0.999, sd)) * (1.0 - dusk * 0.75));
          }
          #endif
          col = mix(col, dark, night);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false, extensions: { derivatives: true }
  });
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  // Far depth (p.xyww) lets opaque scenery reject covered sky pixels before shading the clouds.
  // Stay in the opaque queue so glass and smoke still blend over the sky.
  skyMesh.renderOrder = 5; skyMesh.frustumCulled = false;
  return skyMesh;
}

/** Image-based lighting from the sky (and a ground disc); at night from the night sky. */
function makeEnvironment(renderer, night = false) {
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat.clone());
    s.material.uniforms.sunBoost.value = 0.25;
    s.material.uniforms.puffs.value = puffs();   // (the copy would upload its own)
    s.material.uniforms.night.value = night ? 1 : 0;
    envScene.add(s);
    // ground bounce
    const g = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: night ? 0x111216 : 0x77756f }));
    g.rotation.x = -Math.PI / 2; g.position.y = -2; envScene.add(g);
    const tex = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
    s.material.dispose();
    return tex;
  } catch (e) { return null; }
}

/** Add lights, sky, environment map and fog to the scene. */
export function initEnvironment(scene, renderer) {
  rendererRef = renderer; sceneRef = scene;
  // (WebGL 1 has no soft light: the same everywhere)
  if (!renderer.capabilities.isWebGL2) { hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemiLight); }
  sunLight = new THREE.DirectionalLight(0xfff0dc, 2.3);
  sunLight.position.copy(SUN_DIR).multiplyScalar(90);
  sunLight.castShadow = false;   // (the graphics preset switches them on: setGraphics)
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 20, far: 190, left: -48, right: 48, top: 44, bottom: -44 });
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);
  scene.add(makeSky());
  envTex = makeEnvironment(renderer);
  scene.environment = envTex;
  scene.fog = new THREE.FogExp2(0xc2c8c8, 0.0009);
  createAsh(scene);
  // The flashlight (zombies at night): a soft-edged beam from just right of the eyes
  flash = new THREE.SpotLight(0xfff0d8, 0, 38, 0.46, 0.6, 1.3);
  flash.castShadow = false;
}

let indoor = null, mists = null, ashOn = true;
/**
 * The active map's own daylight, or null: { sky, ground, sun, sunI, unshadowed: { ... } } over the day's (unshadowed:
 * without sun shadows, on WebGL 1, where the sun comes through the ceiling). A haze of its own: fog, fogD.
 * ownSky: the map brings its own sky, and the war's isn't drawn. night (0..1): the war's sky that dark; dusk (0..1): its
 * horizon still burning orange. mist: the map's low mist by day and at night (mist.js).
 */
export function setLight(light, mist = null) {
  if (light === indoor && mist === mists) return;
  indoor = light; mists = mist;
  if (skyMesh) skyMesh.visible = !light?.ownSky;
  setAsh(ashOn && !indoor);
  setMood(mood);
}

const sunColor = new THREE.Color();
/** The light at a time of day: by day a map's own, if it has one (`own`). */
function moodOn(own, name) {
  if (own && name === 'day') return { ...MOODS.day, ...own, ...(rendererRef.capabilities.isWebGL2 ? {} : own.unshadowed) };
  return { ...MOODS[name], ...(flashOn ? {} : MOODS[name].lowLit) };
}
/** What a map's soft light is worked out from (light-volume.js) at a time of day. */
export function lightOf(map, name = 'day') {
  const m = moodOn(map.LIGHT, name);
  return { name, sun: sunColor.setHex(m.sun).multiplyScalar(m.sunI).toArray(), sky: m.sky, ground: m.ground, lamps: m.lamps ?? 1 };
}

/** Day or night ('day' | 'night'): sky, lights, fog, image-based lighting and the flashlight. */
export function setMood(name) {
  mood = MOODS[name] ? name : 'day';
  if (!sunLight) return;
  const m = moodOn(indoor, mood);
  setOpenAir(m.sky, m.ground);
  if (hemiLight) { hemiLight.color.fromArray(m.sky); hemiLight.groundColor.fromArray(m.ground); }
  sunLight.color.setHex(m.sun); sunLight.intensity = m.sunI;
  sceneRef.fog.color.setHex(m.fog); sceneRef.fog.density = m.fogD;
  setMist(mists?.[mood]);
  skyMat.uniforms.night.value = m.night; skyMat.uniforms.dusk.value = m.dusk || 0;
  if (m.night && !nightEnv && rendererRef) nightEnv = makeEnvironment(rendererRef, true);
  sceneRef.environment = m.night ? nightEnv || envTex : envTex;
  if (flash) flash.intensity = mood === 'night' && flashOn ? 2.6 : 0;
}
export const getMood = () => mood;

/**
 * Apply a graphics preset's world side: the sun's shadows (map size, 0 = off, and whether people cast them too; none on
 * WebGL 1, see sun-shadows.js), the sky (lite: no clouds or smoke plumes, a smooth mushroom cloud) and the falling dust.
 */
export function setGraphics({ shadows, people = true, sky, ash, flashlight = true }) {
  if (sunLight) {
    const size = rendererRef.capabilities.isWebGL2 ? shadows : 0;
    sunLight.castShadow = size > 0;
    if (size > 0) sunLight.shadow.mapSize.set(size, size);
    setShadowMap({ size, moving: people });
    fitShadow();
  }
  if (skyMat && ('LITE' in skyMat.defines) !== (sky === 'lite')) {
    if (sky === 'lite') skyMat.defines.LITE = ''; else delete skyMat.defines.LITE;
    skyMat.needsUpdate = true;
  }
  ashOn = ash;
  setAsh(ashOn && !indoor);
  if (flash && sceneRef && flashlight !== flashOn) {
    flashOn = flashlight;
    if (flashOn) sceneRef.add(flash, flash.target); else sceneRef.remove(flash, flash.target);
    setMood(mood);
  }
}

/** Size the sun's shadow camera to a map: half its width and depth in light space (metres). */
export function setShadowBox(halfW = 48, halfH = 44) {
  if (!sunLight) return;
  Object.assign(sunLight.shadow.camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH, far: 150 + Math.max(halfW, halfH) });
  sunLight.shadow.camera.updateProjectionMatrix();
  fitShadow();
}
/** The offsets that keep a lit surface out of its own shadow: 3 cm towards the sun, two thirds of a pixel off the surface. */
function fitShadow() {
  const { shadow } = sunLight, { near, far, right } = shadow.camera;
  shadow.bias = -0.03 / (far - near);
  shadow.normalBias = (0.65 * 2 * right) / shadow.mapSize.x;
  staleShadows();
}
/** The sun (or moon), for drawSunShadows. */
export const getSun = () => sunLight;
/** Per frame: animate the sky and the ash, keep both centred on the camera. */
export function update(dt, camera) {
  if (rendererRef?.capabilities.isWebGL2) fadeVolume(rendererRef, dt);
  if (skyMat) skyMat.uniforms.time.value += dt;
  if (skyMesh && camera) skyMesh.position.copy(camera.position);
  if (flashOn && camera && flash.intensity > 0) {
    camera.getWorldDirection(_fwd);
    _right.set(-_fwd.z, 0, _fwd.x).normalize();
    flash.position.copy(camera.position).addScaledVector(_right, 0.22).y -= 0.18;
    flash.target.position.copy(camera.position).addScaledVector(_fwd, 12);
  }
  if (rendererRef) updateAsh(dt, camera, rendererRef.getDrawingBufferSize(_size).y);
}

/** The PMREM environment texture of the current mood (null if the GPU could not build it). */
export const getEnv = () => (sceneRef && sceneRef.environment) || envTex;
