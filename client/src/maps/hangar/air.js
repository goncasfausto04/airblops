/**
 * The hangar's air: shafts of light under the holes in the roof, small fires with their glow on the floor, smoke
 * and embers. The fires' light on the room is part of its soft light (B.light): no real lights, whose number may not
 * change; its haze of glow is a halo (world/halos.js). The LOW preset has the flames only.
 *
 * API: air(B), updateAir(dt), setAir(on)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { SUN_DIR } from '../../world/state.js';
import { HOLES, PANEL, ROOF } from './shell.js';

/** Fires [x, y, z, width, height]. */
const FIRES = [[-3.9, 0.1, -9.6, 1.5, 1.9], [4.9, 0.1, -10.2, 1.3, 1.6], [-11.5, 0.2, -8.0, 1.4, 1.7], [-4, 0, -44, 5, 6]];
/** Smoke [x, y, z, width, height]. */
const SMOKE = [[-3.6, 1.2, -10.4, 4.5, 9], [5.4, 1, -11.6, 4, 9], [-3, 3, -46, 14, 30]];
const EMBERS = 70;

let group = null, flames = null, time = null, glowMat = null, embers = null, clock = 0;

export function air(B) {
  group = new THREE.Group();
  time = { value: 0 };
  shafts(); fires(); sparks();
  B.mesh(group); B.mesh(flames);
  FIRES.forEach(([x, y, z, w, h]) => B.light(x, y + h * 0.35, z, w * 2.2, 0xff7a2a, w, { halo: h * 1.1, haloDay: true }));
}

export function setAir(on) { if (group) group.visible = on; }

export function updateAir(dt) {
  if (!group) return;
  clock += dt; time.value = clock;
  if (!group.visible) return;
  glowMat.opacity = 0.5 + 0.1 * Math.sin(clock * 9.1) + 0.08 * Math.sin(clock * 15.7 + 1);
  const p = embers.geometry.attributes.position, a = p.array;
  for (let i = 0; i < EMBERS; i++) {
    const s = embers.userData.seeds[i], k = (clock * s.speed + s.phase) % 1;
    a[i * 3] = s.x + Math.sin(clock * s.sway + s.phase * 9) * 0.35 + k * 1.3;
    a[i * 3 + 1] = s.y + k * 5.5;
    a[i * 3 + 2] = s.z + Math.cos(clock * s.sway * 0.8 + s.phase * 5) * 0.35 + k * 0.8;
  }
  p.needsUpdate = true;
}

/** Soft sheets of light along the sun's direction, three deep under each hole: bright in the middle, nothing at the edges. */
function shafts() {
  const pos = [], col = [], half = PANEL * 0.62, dx = -SUN_DIR.x / SUN_DIR.y * ROOF, dz = -SUN_DIR.z / SUN_DIR.y * ROOF;
  const rows = [[0, 0.0], [0.12, 1], [0.6, 0.5], [1, 0.0]], cols = [[-1, 0], [-0.4, 0.8], [0, 1], [0.4, 0.8], [1, 0]];
  HOLES.forEach(([x, z]) => [-1, 0, 1].forEach((k) => {
    const at = (r, c) => {
      const [u, a] = rows[r], [v, b] = cols[c], l = a * b;
      return { p: [x + v * half + dx * u, ROOF * (1 - u), z + k + dz * u], c: [l, l * 0.78, l * 0.5] };
    };
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length - 1; c++) {
      const q = [at(r, c), at(r + 1, c), at(r, c + 1), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
      q.forEach((v) => { pos.push(...v.p); col.push(...v.c); });
    }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
}

/** Upright cards facing the camera's side (south): flames and smoke drawn by noise. */
function card(list, smoke) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float seed; varying vec2 vUv; varying float vSeed; void main() { vUv = uv; vSeed = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time; varying vec2 vUv; varying float vSeed;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.0) * 0.3 + noise(p * 4.3 + 7.0) * 0.15; }
      void main() {
        float x = vUv.x * 2.0 - 1.0, y = vUv.y;
        ${smoke ? `
        x -= y * y * 0.35;
        float n = fbm(vec2(x * 2.2 + vSeed, y * 4.0 - time * 0.22));
        float body = smoothstep(0.35 + y * 0.45, 0.0, abs(x + (n - 0.5) * 0.5));
        float a = body * smoothstep(0.25, 0.75, n) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.45, y) * 0.7;
        gl_FragColor = vec4(vec3(0.028, 0.024, 0.022) + n * 0.03, a);` : `
        float n = fbm(vec2(x * 2.6 + vSeed, y * 2.6 - time * 1.7));
        float w = (1.0 - y) * 0.75;
        float f = smoothstep(w, w * 0.15, abs(x + (n - 0.5) * 0.9 * y)) * smoothstep(0.0, 0.06, y);
        f *= smoothstep(y * 1.05 - 0.1, y * 1.05 + 0.25, n + 0.12);
        vec3 c = mix(vec3(0.9, 0.12, 0.01), vec3(1.6, 0.75, 0.2), f * (1.0 - y));
        gl_FragColor = vec4(c, f);`}
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  });
  const pos = [], uv = [], seed = [], idx = [];
  list.forEach(([x, y, z, w, h], i) => {
    const b = i * 4;
    pos.push(x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1); seed.push(...Array(4).fill(i * 7.3 + 1)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = smoke ? 2 : 3;
  return mesh;
}

const glowTex = () => Assets.canvasTex(128, (ctx, w) => {
  const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,150,60,1)'); g.addColorStop(0.35, 'rgba(220,80,20,0.45)'); g.addColorStop(1, 'rgba(120,30,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
}, { clamp: true });

function fires() {
  group.add(card(SMOKE, true));
  flames = card(FIRES, false);
  glowMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  FIRES.forEach(([x, , z, w]) => {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * 4, w * 4).rotateX(-Math.PI / 2), glowMat);
    floor.position.set(x, 0.03, z);
    group.add(floor);
  });
}

function sparks() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3));
  embers = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff8a3a, size: 0.045, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false;
  embers.userData.seeds = Array.from({ length: EMBERS }, (_, i) => {
    const h = (k) => Assets.hash(i, k, 61), [x, , z] = FIRES[i % 3];
    // (a third of them drift about the squad, the rest rise from the fires)
    return i % 3 === 2 ? { x: -3 + h(1) * 6, y: 0.2, z: -4 + h(2) * 8, speed: 0.05 + h(3) * 0.05, phase: h(4), sway: 0.6 + h(5) }
      : { x: x + (h(1) - 0.5), y: 0.4, z: z + (h(2) - 0.5), speed: 0.1 + h(3) * 0.12, phase: h(4), sway: 0.8 + h(5) * 1.4 };
  });
  group.add(embers);
}
