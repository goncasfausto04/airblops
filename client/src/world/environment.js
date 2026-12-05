/**
 * Lighting and atmosphere after the war: a dim amber sun with shadows, a warm
 * hemisphere fill, a procedural sky dome (ash cloud deck, smoke columns on the
 * horizon and a distant mushroom cloud), image-based lighting (PMREM) built
 * from that sky, dusty fog and falling ash.
 */
import * as THREE from 'three';
import { Config } from '../core/config.js';
import { createAsh, updateAsh } from './ash.js';
import { SUN_DIR } from './state.js';

let sunLight = null, skyMesh = null, skyMat = null, envTex = null, rendererRef = null;
const _size = new THREE.Vector2();

/** Horizontal direction of the mushroom cloud (south-west, beyond the river and the bridge). */
const BOMB_DIR = new THREE.Vector2(-0.87, 0.5).normalize();

function makeSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, time: { value: 0 }, sunBoost: { value: 1 }, bombDir: { value: BOMB_DIR.clone() } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform float time; uniform float sunBoost; uniform vec2 bombDir;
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
        vec3 zenith = vec3(0.36, 0.29, 0.24), horizon = vec3(0.78, 0.56, 0.38), ground = vec3(0.30, 0.25, 0.21);
        vec3 col = mix(horizon, zenith, pow(h, 0.42));
        if (d.y < 0.0) col = mix(horizon * 0.92, ground, clamp(-d.y * 5.0, 0.0, 1.0));
        float sd = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.55, 0.25) * pow(sd, 5.0) * 0.32;
        col += vec3(1.0, 0.72, 0.45) * pow(sd, 48.0) * 0.45 * sunBoost;
        col += vec3(1.0, 0.82, 0.62) * smoothstep(0.9991, 0.9995, sd) * 3.0 * sunBoost;
        float el = asin(clamp(d.y, -1.0, 1.0));
        vec2 flat2 = normalize(d.xz + vec2(1e-5));
        // Smoke columns rising from fires beyond the horizon, leaning with the wind
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float a = fi * 1.13 + 0.4 + hash(vec2(fi, 3.0)) * 0.5;
          float top = 0.10 + hash(vec2(fi, 7.0)) * 0.16;
          float dx = angleTo(vec2(sin(a), cos(a)), flat2) - el * 0.9;
          float w = 0.005 + el * 0.22;
          float n = fbm(vec2(dx * 60.0, el * 30.0 - time * 0.15 + fi * 5.0));
          float m = exp(-(dx / w) * (dx / w)) * smoothstep(top, top * 0.3, el) * smoothstep(-0.004, 0.006, el) * (0.45 + 0.75 * n);
          col = mix(col, mix(vec3(0.10, 0.085, 0.075), horizon, 0.25 + el), clamp(m, 0.0, 0.9));
        }
        // Ash cloud deck
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.1 + vec2(time * 0.01, time * 0.004);
          float c = fbm(uv);
          c = smoothstep(0.3, 0.78, c) * smoothstep(0.0, 0.25, d.y);
          vec3 cloud = mix(vec3(0.30, 0.245, 0.21), vec3(0.66, 0.50, 0.37), clamp(fbm(uv + sunDir.xz * 0.35) * 1.3, 0.0, 1.0));
          cloud += vec3(1.0, 0.5, 0.2) * pow(sd, 10.0) * 0.45;
          col = mix(col, cloud, c * 0.9);
        }
        // Mushroom cloud: dark billowing stem and cap with a fiery core, lit on top
        float az = angleTo(bombDir, flat2);
        if (abs(az) < 0.45 && el > -0.02 && el < 0.45) {
          float n = fbm(vec2(az * 34.0, el * 34.0 - time * 0.03));
          float n2 = fbm(vec2(az * 85.0 + 4.0, el * 85.0 + time * 0.05));
          const float capY = 0.28, capW = 0.15, capH = 0.075;
          float dCap = length(vec2(az / capW, (el - capY) / (el < capY ? capH * 0.7 : capH)));
          float cap = smoothstep(1.05, 0.8, dCap + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.2);
          float ws = 0.026 + 0.035 * smoothstep(0.07, 0.0, el) + 0.03 * smoothstep(0.17, 0.25, el);
          float stem = smoothstep(1.0, 0.7, abs(az) / ws + (n - 0.5) * 0.7) * smoothstep(capY, capY - 0.02, el) * smoothstep(-0.01, 0.005, el);
          float skirt = smoothstep(1.0, 0.6, length(vec2(az / 0.15, el / 0.025)) + (n - 0.5) * 0.6);
          float m = max(cap, max(stem, skirt * 0.9));
          float lit = clamp((el - capY) / capH * 0.6 + 0.4, 0.0, 1.0) * cap * (0.5 + 0.7 * n2);
          vec3 smoke = mix(vec3(0.16, 0.12, 0.10), vec3(0.95, 0.72, 0.50), lit);
          float core = exp(-dCap * 2.4) * smoothstep(capY + capH, capY - capH, el) + stem * smoothstep(0.03, capY, el) * 0.5;
          smoke += vec3(1.3, 0.45, 0.12) * core * (0.4 + n2 * 0.9);
          smoke = mix(smoke, horizon, 0.12);
          col = mix(col, smoke, clamp(m, 0.0, 1.0));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false
  });
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  skyMesh.renderOrder = -10; skyMesh.frustumCulled = false;
  return skyMesh;
}

function makeEnvironment(renderer) {
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat.clone());
    s.material.uniforms.sunBoost.value = 0.25;
    envScene.add(s);
    // dusty ground bounce
    const g = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: 0x6b5a4a }));
    g.rotation.x = -Math.PI / 2; g.position.y = -2; envScene.add(g);
    envTex = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
  } catch (e) { envTex = null; }
  return envTex;
}

/** Add lights, sky, environment map and fog to the scene. */
export function initEnvironment(scene, renderer) {
  rendererRef = renderer;
  scene.add(new THREE.HemisphereLight(0xd8c6b0, 0x4a4038, 0.46));
  sunLight = new THREE.DirectionalLight(0xffdcbc, 1.9);
  sunLight.position.copy(SUN_DIR).multiplyScalar(90);
  sunLight.castShadow = Config.settings.quality === 'HIGH';
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 20, far: 190, left: -42, right: 42, top: 38, bottom: -38 });
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);
  scene.add(makeSky());
  scene.environment = makeEnvironment(renderer);
  scene.fog = new THREE.FogExp2(0xa8927c, 0.0024);
  createAsh(scene);
}

export function setShadows(on) { if (sunLight) sunLight.castShadow = on; }
/** Per frame: animate the sky and the ash, keep both centred on the camera. */
export function update(dt, camera) {
  if (skyMat) skyMat.uniforms.time.value += dt;
  if (skyMesh && camera) skyMesh.position.copy(camera.position);
  if (rendererRef) updateAsh(dt, camera, rendererRef.getDrawingBufferSize(_size).y);
}

/** The PMREM environment texture (null if the GPU could not build it). */
export const getEnv = () => envTex;
