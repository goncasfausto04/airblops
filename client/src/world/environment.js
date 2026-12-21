/**
 * Lighting and atmosphere: a bright Lisbon sun with shadows, a sky-blue
 * hemisphere fill, a procedural sky dome (blue sky, drifting clouds, a few
 * smoke plumes on the horizon and a distant mushroom cloud), image-based
 * lighting (PMREM) built from that sky, light haze and a little drifting dust.
 *
 * Zombies plays at night (setMood('night')): the same sky darkened under a
 * dim moon and stars, the mushroom cloud's core still glowing, a night PMREM
 * (built the first time), weak blue moonlight, dark fog that swallows the
 * city, and a flashlight on the camera (left out on the low preset, where the
 * night is a little lighter instead; adding or removing a light recompiles
 * every material, so it only changes with the preset).
 *
 * An indoor map has its own daylight (setLight, a map's LIGHT): more fill, as no lamp is a real light, and no dust.
 */
import * as THREE from 'three';
import { createAsh, setAsh, updateAsh } from './ash.js';
import { SUN_DIR } from './state.js';

let sunLight = null, hemiLight = null, skyMesh = null, skyMat = null, envTex = null, rendererRef = null, sceneRef = null;
let nightEnv = null, mood = 'day', flash = null, flashOn = false;
const _size = new THREE.Vector2(), _fwd = new THREE.Vector3(), _right = new THREE.Vector3();

/** Light, fog and sky for each mood (night: lowLit is the low preset's, with no flashlight). */
const MOODS = {
  day: { hemiSky: 0xd4e4ff, hemiGround: 0x6b6964, hemi: 0.69, sun: 0xfff0dc, sunI: 2.12, fog: 0xc2cbd1, fogD: 0.00108, night: 0 },
  night: { hemiSky: 0x5a6a92, hemiGround: 0x23242a, hemi: 0.245, sun: 0xa7b8dc, sunI: 0.34, fog: 0x0b0c11, fogD: 0.0175, night: 1, lowLit: { hemi: 0.42, sunI: 0.5 } }
};

/** Horizontal direction of the mushroom cloud (south-west, beyond the river and the bridge). */
const BOMB_DIR = new THREE.Vector2(0.24, -0.97).normalize();   // far up the estuary, beyond Cacilhas (game north-north-east)

function makeSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, time: { value: 0 }, sunBoost: { value: 1 }, bombDir: { value: BOMB_DIR.clone() }, night: { value: 0 }, dusk: { value: 0 } },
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
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
      /** Signed angle from direction a to b in the horizontal plane. */
      float angleTo(vec2 a, vec2 b) { return atan(a.x * b.y - a.y * b.x, dot(a, b)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 zenith = vec3(0.20, 0.42, 0.78), horizon = vec3(0.78, 0.80, 0.80), ground = vec3(0.40, 0.39, 0.36);
        vec3 col = mix(horizon, zenith, pow(h, 0.42));
        if (d.y < 0.0) col = mix(horizon * 0.92, ground, clamp(-d.y * 5.0, 0.0, 1.0));
        float sd = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.85, 0.6) * pow(sd, 5.0) * 0.16;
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
          float n = fbm(vec2(dx * 60.0, el * 30.0 - time * 0.15 + fi * 5.0));
          float m = exp(-(dx / w) * (dx / w)) * smoothstep(top, top * 0.3, el) * smoothstep(-0.004, 0.006, el) * (0.45 + 0.75 * n);
          col = mix(col, mix(vec3(0.34, 0.33, 0.33), horizon, 0.3 + el), clamp(m, 0.0, 0.7));
        }
        #endif
        // Clouds (the lite sky, for the low graphics setting, has none: they are its costliest part)
        float cloudAmt = 0.0;
        #ifndef LITE
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.1 + vec2(time * 0.01, time * 0.004);
          float c = fbm(uv);
          c = smoothstep(0.46, 0.82, c) * smoothstep(0.0, 0.25, d.y);
          if (c > 0.0) {   // the shading noise only where there is a cloud
            vec3 cloud = mix(vec3(0.62, 0.66, 0.72), vec3(1.0, 0.99, 0.96), clamp(fbm(uv + sunDir.xz * 0.35) * 1.3, 0.0, 1.0));
            cloud += vec3(1.0, 0.8, 0.5) * pow(sd, 10.0) * 0.25;
            col = mix(col, cloud, c * 0.85);
            cloudAmt = c;
          }
        }
        #endif
        // Mushroom cloud: dark billowing stem and cap with a fiery core, lit on top
        float az = angleTo(bombDir, flat2);
        vec3 fire = vec3(0.0);
        if (abs(az) < 0.45 && el > -0.02 && el < 0.45) {
          #ifdef LITE
          float n = 0.5 + 0.25 * sin(az * 60.0 + el * 40.0), n2 = 0.5;
          #else
          float n = fbm(vec2(az * 34.0, el * 34.0 - time * 0.03));
          float n2 = fbm(vec2(az * 85.0 + 4.0, el * 85.0 + time * 0.05));
          #endif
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
          fire *= clamp(m, 0.0, 1.0);
        }
        // Night: the same sky, dark (clouds show as dim shapes), a reddish glow low on the horizon
        // from the fires, the moon where the sun was, stars between the clouds
        if (night > 0.0) {
          vec3 dark = col * vec3(0.045, 0.05, 0.085) + mix(vec3(0.055, 0.03, 0.026), vec3(0.004, 0.006, 0.014), pow(h, 0.3));
          if (d.y < 0.0) dark = vec3(0.012, 0.012, 0.016);
          dark += fire * 0.55;
          if (dusk > 0.0) dark += (vec3(0.85, 0.26, 0.05) * exp(-max(el, 0.0) * 9.0) + vec3(0.16, 0.07, 0.09) * exp(-max(el, 0.0) * 2.2)) * dusk * (1.0 - cloudAmt * 0.5);
          dark += vec3(0.75, 0.8, 0.95) * smoothstep(0.99955, 0.99975, sd) * (1.0 - cloudAmt * 0.8);
          dark += vec3(0.2, 0.24, 0.32) * pow(sd, 400.0) * 0.6;
          #ifndef LITE
          vec2 sp = d.xz / (d.y + 0.35) * 220.0;
          float star = step(0.9965, hash(floor(sp))) * smoothstep(0.05, 0.35, d.y) * (1.0 - cloudAmt);
          dark += vec3(0.55, 0.58, 0.65) * star * (1.0 - dusk * 0.75) * (0.5 + 0.5 * hash(floor(sp) + 7.0));
          #endif
          col = mix(col, dark, night);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false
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
  // (the ground colours are a neutral grey: both maps stand on concrete or asphalt, and the old brown
  // tinted every underside olive, the wings' above all)
  hemiLight = new THREE.HemisphereLight(0xd4e4ff, 0x6b6964, 0.55);
  scene.add(hemiLight);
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

let indoor = null, ashOn = true;
/**
 * The active map's own daylight, or null: { hemi, hemiSky, hemiGround, sunI, unshadowed: { ... } } over the day's
 * (unshadowed: without sun shadows, where the sun comes through the ceiling). A haze of its own: fog, fogD.
 * ownSky: the map brings its own sky, and the war's isn't drawn. night (0..1): the war's sky that dark; dusk (0..1): its
 * horizon still burning orange.
 */
export function setLight(light) {
  if (light === indoor) return;
  indoor = light;
  if (skyMesh) skyMesh.visible = !light?.ownSky;
  setAsh(ashOn && !indoor);
  setMood(mood);
}

/** Day or night ('day' | 'night'): sky, lights, fog, image-based lighting and the flashlight. */
export function setMood(name) {
  mood = MOODS[name] ? name : 'day';
  if (!hemiLight) return;
  const m = indoor && mood === 'day' ? { ...MOODS.day, ...indoor, ...(sunLight.castShadow ? {} : indoor.unshadowed) } : MOODS[mood];
  const lit = m.lowLit && !flashOn ? m.lowLit : {};
  hemiLight.color.setHex(m.hemiSky); hemiLight.groundColor.setHex(m.hemiGround); hemiLight.intensity = lit.hemi ?? m.hemi;
  sunLight.color.setHex(m.sun); sunLight.intensity = lit.sunI ?? m.sunI;
  sceneRef.fog.color.setHex(m.fog); sceneRef.fog.density = m.fogD;
  skyMat.uniforms.night.value = m.night; skyMat.uniforms.dusk.value = m.dusk || 0;
  if (m.night && !nightEnv && rendererRef) nightEnv = makeEnvironment(rendererRef, true);
  sceneRef.environment = m.night ? nightEnv || envTex : envTex;
  if (flash) flash.intensity = mood === 'night' && flashOn ? 2.6 : 0;
}
export const getMood = () => mood;

/**
 * Apply a graphics preset's world side: shadows (map size, 0 = off), the sky (lite: no clouds or
 * smoke plumes, a smooth mushroom cloud) and the falling dust.
 */
export function setGraphics({ shadows, sky, ash, flashlight = true }) {
  if (sunLight) {
    sunLight.castShadow = shadows > 0;
    if (shadows > 0 && sunLight.shadow.mapSize.x !== shadows) {
      sunLight.shadow.mapSize.set(shadows, shadows);
      sunLight.shadow.normalBias = 0.03 * (2048 / shadows);   // (bigger texels need more: acne otherwise)
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
  }
  if (skyMat && ('LITE' in skyMat.defines) !== (sky === 'lite')) {
    if (sky === 'lite') skyMat.defines.LITE = ''; else delete skyMat.defines.LITE;
    skyMat.needsUpdate = true;
  }
  ashOn = ash;
  setAsh(ashOn && !indoor);
  if (indoor) setMood(mood);   // (its light depends on the shadows)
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
}
/** Per frame: animate the sky and the ash, keep both centred on the camera. */
export function update(dt, camera) {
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
