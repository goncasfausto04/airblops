/**
 * Drifting dust and ash: a box of slowly falling flecks that follows the camera. The
 * motion is computed in the vertex shader, so it costs one draw call and no
 * per-frame CPU work.
 *
 * API: createAsh(scene), updateAsh(dt, camera, viewportHeight), setAsh(on)
 */
import * as THREE from 'three';

const COUNT = 500, BOX = 50;   // flakes, edge of the box around the camera (metres)
let mat = null, points = null;

export function createAsh(scene) {
  const pos = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = Math.random() * BOX; pos[i * 3 + 1] = Math.random() * BOX; pos[i * 3 + 2] = Math.random() * BOX;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, scale: { value: 400 } },
    vertexShader: `
      uniform float time; uniform vec3 center; uniform float scale;
      attribute float seed;
      const float BOX = ${BOX.toFixed(1)};
      varying float vAlpha;
      void main() {
        vec3 p = position + vec3(time * (0.4 + seed * 0.3) + sin(time * 0.7 + seed * 40.0) * 0.5,
                                 -time * (0.3 + seed * 0.35),
                                 time * 0.15 + cos(time * 0.5 + seed * 25.0) * 0.5);
        p = mod(p - center + BOX * 0.5, BOX) - BOX * 0.5 + center;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.2);
        gl_PointSize = scale * (0.03 + seed * 0.035) / dist;
        vAlpha = smoothstep(BOX * 0.5, BOX * 0.25, length(p - center)) * smoothstep(0.4, 1.6, dist);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = dot(c, c) * 4.0;
        if (r > 1.0) discard;
        gl_FragColor = vec4(0.86, 0.84, 0.80, (1.0 - r) * 0.55 * vAlpha);
      }`,
    transparent: true, depthWrite: false
  });
  points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData.warm = true;
  scene.add(points);
}

/** Show or hide the flakes (the low graphics setting leaves them out). */
export function setAsh(on) { if (points) points.visible = on; }

/** Advance the flakes and keep the box centred on the camera. */
export function updateAsh(dt, camera, viewportHeight) {
  if (!mat || !camera) return;
  mat.uniforms.time.value += dt;
  mat.uniforms.center.value.copy(camera.position);
  mat.uniforms.scale.value = viewportHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
}
