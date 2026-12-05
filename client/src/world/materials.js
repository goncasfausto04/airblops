/**
 * World materials. Most are vertex-coloured: each placed item carries a tint and
 * baked ground occlusion in its vertex colours, and textures use world-space UVs
 * (material.userData.uv = metres per texture repeat).
 *
 * `mats` is a live binding: it is null until initMaterials() runs in World.init.
 */
import * as THREE from 'three';
import { markMat } from './builders.js';
import { finTex, makeTextures } from './textures.js';

export let mats = null;

/** Generate the world textures and materials (call once, before building a map). */
export function initMaterials() {
  mats = makeMaterials(makeTextures());
}

function makeMaterials(T) {
  const S = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o));
  const withUV = (m, uv) => { m.userData.uv = uv; return m; };
  const m = {
    concrete:  withUV(S({ map: T.concrete, roughness: 0.92 }), 6),
    concPlain: withUV(S({ map: T.metal, color: 0xc9c6bd, roughness: 0.9 }), 2),
    asphalt:   withUV(S({ map: T.asphalt, roughness: 0.95 }), 6),
    grass:     withUV(S({ map: T.grass, roughness: 1.0 }), 5),
    corr:      withUV(S({ map: T.corrugated, bumpMap: T.corrBump, bumpScale: 0.02, roughness: 0.55, metalness: 0.35 }), 3),
    panel:     withUV(S({ map: T.panel, roughness: 0.6, metalness: 0.1 }), 3),
    steel:     withUV(S({ map: T.metal, roughness: 0.55, metalness: 0.45 }), 2),
    grating:   withUV(S({ map: T.grating, roughness: 0.6, metalness: 0.6 }), 0.6),
    paint:     withUV(S({ map: T.metal, roughness: 0.42, metalness: 0.25 }), 2),
    rubber:    withUV(S({ color: 0x1a1b1d, roughness: 0.92 }), 1),
    chrome:    withUV(S({ color: 0xdde2e8, roughness: 0.18, metalness: 1.0 }), 1),
    alu:       withUV(S({ map: T.ribbed, roughness: 0.38, metalness: 0.75 }), 1.6),
    fabric:    withUV(S({ map: T.fabric, roughness: 0.95 }), 0.8),
    wood:      withUV(S({ map: T.planks, roughness: 0.8 }), 1.2),
    louver:    withUV(S({ map: T.louver, roughness: 0.6, metalness: 0.4 }), 2),
    white:     withUV(S({ map: T.metal, color: 0xf2f4f6, roughness: 0.32, metalness: 0.15 }), 3),
    interior:  withUV(S({ map: T.panel, color: 0xe8e4dc, roughness: 0.8, emissive: 0x161512 }), 2),
    seat:      withUV(S({ map: T.fabric, color: 0x1f3a6b, roughness: 0.95, emissive: 0x03060c }), 0.5),
    dark:      withUV(S({ color: 0x0d0f12, roughness: 0.8 }), 1),
    hazard:    S({ map: T.hazard, roughness: 0.6 }),
    lightPanel: S({ color: 0xffffff, emissive: 0xffdcae, emissiveIntensity: 1.3, roughness: 1 }),
    glass:     new THREE.MeshStandardMaterial({ map: T.glass, roughness: 0.15, metalness: 0.4, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 }),
    water:     new THREE.MeshStandardMaterial({ color: 0x26291f, roughness: 0.3, metalness: 0.1, bumpMap: T.waves, bumpScale: 0.6 }),
    deadLamp:  S({ color: 0x2a2c2e, roughness: 0.3, metalness: 0.6 }),
    net:       new THREE.MeshStandardMaterial({ map: T.net, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }),
    wing:      new THREE.MeshStandardMaterial({ map: T.metal, color: 0xe6e9ee, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide }),
    fin:       new THREE.MeshStandardMaterial({ map: finTex(), roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide })
  };
  Object.values(m).forEach((x) => { if (x !== m.glass) x.envMapIntensity = x.metalness > 0.5 ? 0.75 : 0.5; });
  m.water.envMapIntensity = 0.75;
  m.water.userData.uv = 24;
  m.glass.userData.uv = 2.5;     // one crack pattern per 2.5 m of window
  m.yellow = markMat(0xb8963a); m.red = markMat(0x8f3a2c); m.whiteLine = markMat(0xa9a59d);
  return m;
}
