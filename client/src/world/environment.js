/**
 * Lighting and atmosphere: sun with shadows, hemisphere fill, procedural sky
 * dome, image-based lighting (PMREM) and fog.
 */
import * as THREE from 'three';
import { Config } from '../core/config.js';
import { SUN_DIR } from './state.js';

let sunLight = null, skyMesh = null, skyMat = null, envTex = null;

function makeSky() {
  skyMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, time: { value: 0 }, sunBoost: { value: 1 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform float time; uniform float sunBoost;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 zenith = vec3(0.05, 0.19, 0.55), horizon = vec3(0.58, 0.72, 0.88), ground = vec3(0.42, 0.41, 0.38);
        vec3 col = mix(horizon, zenith, pow(h, 0.5));
        if (d.y < 0.0) col = mix(horizon * 0.95, ground, clamp(-d.y * 5.0, 0.0, 1.0));
        float sd = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(sd, 6.0) * 0.28;
        col += vec3(1.0, 0.92, 0.78) * pow(sd, 64.0) * 0.6 * sunBoost;
        col += vec3(1.0, 0.97, 0.9) * smoothstep(0.9993, 0.9997, sd) * 18.0 * sunBoost;
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.15) * 1.3 + vec2(time * 0.006, time * 0.0025);
          float c = fbm(uv);
          c = smoothstep(0.5, 0.82, c) * smoothstep(0.0, 0.22, d.y);
          vec3 cloud = mix(vec3(0.78, 0.82, 0.88), vec3(1.05, 1.02, 0.98), clamp(fbm(uv + sunDir.xz * 0.3) * 1.4, 0.0, 1.0));
          cloud += vec3(1.0, 0.9, 0.75) * pow(sd, 12.0) * 0.4;
          col = mix(col, cloud, c * 0.9);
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
    // warm ground bounce + light concrete
    const g = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: 0x8c8678 }));
    g.rotation.x = -Math.PI / 2; g.position.y = -2; envScene.add(g);
    envTex = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
  } catch (e) { envTex = null; }
  return envTex;
}

/** Add lights, sky, environment map and fog to the scene. */
export function initEnvironment(scene, renderer) {
  scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x6b6253, 0.26));
  sunLight = new THREE.DirectionalLight(0xfff0d8, 2.05);
  sunLight.position.copy(SUN_DIR).multiplyScalar(90);
  sunLight.castShadow = Config.settings.quality === 'HIGH';
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 20, far: 190, left: -42, right: 42, top: 38, bottom: -38 });
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);
  scene.add(makeSky());
  scene.environment = makeEnvironment(renderer);
  scene.fog = new THREE.FogExp2(0xbfd2e4, 0.0042);
}

export function setShadows(on) { if (sunLight) sunLight.castShadow = on; }
export function update(dt, camPos) {
  if (skyMat) skyMat.uniforms.time.value += dt;
  if (skyMesh && camPos) skyMesh.position.copy(camPos);
}

/** The PMREM environment texture (null if the GPU could not build it). */
export const getEnv = () => envTex;
