/**
 * World materials. Most are vertex-coloured: each placed item carries a tint and
 * baked ground occlusion in its vertex colours, and textures use world-space UVs
 * (material.userData.uv = metres per texture repeat).
 *
 * `mats` is a live binding: it is null until initMaterials() runs in World.init.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { markMat } from './builders.js';
import { makeTextures } from './textures.js';

export let mats = null;

/** Generate the world textures and materials (call once, before building a map). */
export function initMaterials() {
  mats = makeMaterials(makeTextures());
}

/** Switch the lamps that only burn at night. */
export function lampMood(name) { mats.nightLamp.emissiveIntensity = name === 'night' ? 1.6 : 0; }

function makeMaterials(T) {
  const S = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o));
  const withUV = (m, uv) => { m.userData.uv = uv; return m; };
  const m = {
    concrete:  withUV(S({ map: T.concrete, ...Assets.relief(T.concrete, 2.2, { soft: true }), roughness: 0.92 }), 6),
    concPlain: withUV(S({ map: T.metal, ...Assets.relief(T.metal, 1.6, { soft: true }), color: 0xc9c6bd, roughness: 0.9 }), 2),
    asphalt:   withUV(S({ map: T.asphalt, ...Assets.relief(T.asphalt, 2.4), roughness: 0.95 }), 6),
    grass:     withUV(S({ map: T.grass, ...Assets.relief(T.grass, 3), roughness: 1.0 }), 5),
    corr:      withUV(S({ map: T.corrugated, ...Assets.relief(T.corrBump, 1.6, { rough: 0 }), roughness: 0.55, metalness: 0.35 }), 3),
    panel:     withUV(S({ map: T.panel, ...Assets.relief(T.panel, 1.2, { soft: true }), roughness: 0.6, metalness: 0.1 }), 3),
    steel:     withUV(S({ map: T.metal, ...Assets.relief(T.metal, 1, { rough: 1.2, soft: true }), roughness: 0.55, metalness: 0.45 }), 2),
    grating:   withUV(S({ map: T.grating, ...Assets.relief(T.grating, 1.2), roughness: 0.6, metalness: 0.6 }), 0.6),
    paint:     withUV(S({ map: T.metal, ...Assets.relief(T.metal, 0.7, { rough: 1.6, soft: true }), roughness: 0.42, metalness: 0.25 }), 2),
    rubber:    withUV(S({ color: 0x1a1b1d, roughness: 0.92 }), 1),
    chrome:    withUV(S({ color: 0xdde2e8, roughness: 0.18, metalness: 1.0 }), 1),
    alu:       withUV(S({ map: T.ribbed, ...Assets.relief(T.ribbed, 1.4, { soft: true }), roughness: 0.38, metalness: 0.75 }), 1.6),
    fabric:    withUV(S({ map: T.fabric, ...Assets.relief(T.fabric, 3), roughness: 0.95 }), 0.8),
    wood:      withUV(S({ map: T.planks, ...Assets.relief(T.planks, 3), roughness: 0.8 }), 1.2),
    white:     withUV(S({ map: T.metal, ...Assets.relief(T.metal, 0.5, { rough: 1.4, soft: true }), color: 0xf2f4f6, roughness: 0.32, metalness: 0.15 }), 3),
    interior:  withUV(S({ map: T.panel, color: 0xe8e4dc, roughness: 0.8 }), 2),
    seat:      withUV(S({ map: T.fabric, color: 0x1f3a6b, roughness: 0.95 }), 0.5),
    dark:      withUV(S({ color: 0x0d0f12, roughness: 0.8 }), 1),
    hazard:    S({ map: T.hazard, roughness: 0.6 }),
    crate:     S({ map: T.crate, ...Assets.relief(T.crate, 4), roughness: 0.82 }),
    lightPanel: S({ color: 0xffffff, emissive: 0xfff2e2, emissiveIntensity: 1.3, roughness: 1 }),
    // Clear glass, no texture: a light blue tint and the sky's reflection. One face only, so a pane tints once
    glass:     new THREE.MeshStandardMaterial({ color: 0x5d9ab5, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.2 }),
    water:     new THREE.MeshStandardMaterial({ color: 0x1f5468, roughness: 0.3, metalness: 0.1, ...Assets.relief(T.waves, 2.4, { rough: 0 }) }),
    nightLamp: S({ color: 0xb4bac0, emissive: 0xffe6bd, emissiveIntensity: 0, roughness: 0.25, metalness: 0.4 }),   // (lit at night: lampMood)
    deadLamp:  S({ color: 0x2a2c2e, roughness: 0.3, metalness: 0.6 }),
    net:       new THREE.MeshStandardMaterial({ map: T.net, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }),
    wing:      new THREE.MeshStandardMaterial({ map: T.metal, color: 0xe6e9ee, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide })
  };
  Object.values(m).forEach((x) => { if (x !== m.glass) x.envMapIntensity = x.metalness > 0.5 ? 0.75 : 0.5; });
  m.nightLamp.userData.lamp = true;
  m.lightPanel.userData.lamp = true;   // (light-volume.js: a part made of it gives light if it says how much, `lamp`)
  m.water.envMapIntensity = 0.75;
  m.water.userData.uv = 24;
  m.water.userData.noShadow = true;   // far below the deck: only the play area would cast on it
  m.yellow = markMat(0xe2b52c); m.red = markMat(0xc23b2c); m.whiteLine = markMat(0xe2e0da);
  return m;
}
