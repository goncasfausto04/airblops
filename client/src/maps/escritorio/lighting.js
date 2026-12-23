/**
 * bake(parent, colliders) paints contact shade into one shared floor atlas once,
 * after batching. Each storey uses half. UVs for the stone and pile still repeat.
 */
import * as THREE from 'three';
import { LOFT } from './layout.js';
import { officeMats } from './materials.js';

const SIZE = 1024, X = 16, Z = 13;  // pixels per metre, with a gutter around each floor
const u = (x) => SIZE / 2 + x * X;
const v = (z, floor) => (floor ? 0.75 : 0.25) * SIZE + z * Z;

// A desk top casts a wider, paler patch than a cabinet resting on the floor.
// Keep the deepest shade where several parts of one piece overlap. (The soft light, world/light-volume.js, knows no
// detail finer than its points, a hand or two apart: this is the last of it, right at the foot of things.)
function contact(pixels, c, floor) {
  const gap = Math.max(0, c.minY - floor), radius = 0.48 + gap * 0.5;
  const strength = 0.4 - gap * 0.38;
  const left = Math.floor(u(c.aabbMinX - radius)), right = u(c.aabbMaxX + radius);
  const top = Math.floor(v(c.aabbMinZ - radius, floor)), bottom = v(c.aabbMaxZ + radius, floor);
  for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
    const x = (i + 0.5 - u(c.cx)) / X, z = (j + 0.5 - v(c.cz, floor)) / Z;
    const dx = Math.max(0, Math.abs(x * c.cos - z * c.sin) - c.hx);
    const dz = Math.max(0, Math.abs(x * c.sin + z * c.cos) - c.hz);
    const falloff = Math.max(0, 1 - Math.sqrt(dx * dx + dz * dz) / radius);
    const k = j * SIZE + i;
    pixels[k] = Math.min(pixels[k], 255 * (1 - strength * falloff * falloff));
  }
}

export function bake(parent, colliders) {
  const { carpet, stone } = officeMats();
  const pixels = new Uint8Array(SIZE * SIZE).fill(255);
  for (const floor of [0, LOFT]) {
    for (const c of colliders) {
      if (c.move && c.maxY >= floor + 0.04 && c.minY <= floor + 0.8 && c.surface !== 'glass') contact(pixels, c, floor);
    }
  }
  const atlas = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.LuminanceFormat);
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;

  for (const mesh of parent.children) {
    if (mesh.material !== carpet && mesh.material !== stone) continue;
    const p = mesh.geometry.attributes.position, uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) uv.setXY(i, u(p.getX(i)) / SIZE, v(p.getZ(i), p.getY(i) > LOFT / 2) / SIZE);
    mesh.geometry.setAttribute('uv2', uv);
    mesh.material.aoMap = atlas;
  }
}
