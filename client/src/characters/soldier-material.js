/**
 * The soldiers' material: camouflage, weave, cloth folds and the balaclava's edge, drawn per pixel.
 *
 *   soldierMaterial(skinKey, tone)   the MeshStandardMaterial (skinned) of a colour scheme and skin tone
 *   lensMaterial(skinKey)            its goggles' lens
 *   PAL                              palette slots: which colour a part takes
 *   WEAVE                            surface kinds
 *
 * Every soldier shares the same meshes (body.js, gear.js): the colours live here, as a small palette, so a
 * colour scheme is a material and not another mesh. Each vertex carries:
 *   sA  x palette slot   y roughness   z how much camouflage (0-1)   w surface kind (WEAVE)
 *   sB  x occlusion      y cloth folds (0-1)   z distance inside the balaclava's eye opening (metres)   w glow
 *
 * Patterns are projected along the three axes of the bind pose, so they follow the body as it moves.
 * It replaces chunks of three r128's standard shader, so a three upgrade needs it checked.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

export const PAL = { uniform: 0, vest: 1, gear: 2, helmet: 3, strap: 4, boot: 5, rubber: 6, bala: 7, accent: 8, steel: 9 };
export const WEAVE = { cloth: 0, cordura: 1, smooth: 2, leather: 3 };

const SKINS = {
  A: { uniform: 0x3c4759, vest: 0x232a35, gear: 0x2f3947, helmet: 0x354052, accent: 0x28608a, visor: 0x6fb4d8 },
  B: { uniform: 0x716651, vest: 0x4f4634, gear: 0x5f5440, helmet: 0x6a5d44, accent: 0xa8443c, visor: 0xd8952a },
  C: { uniform: 0x4a5142, vest: 0x2d332b, gear: 0x3a4034, helmet: 0x434a3b, accent: 0x9a5220, visor: 0xd8a032 },
  D: { uniform: 0x555a63, vest: 0x26292e, gear: 0x363a41, helmet: 0x3b3f46, accent: 0x7a4da8, visor: 0x9f7fd0 },
  E: { uniform: 0x5f5142, vest: 0x352e27, gear: 0x463c31, helmet: 0x504437, accent: 0x318a52, visor: 0x78c89a }
};
const COMMON = { strap: 0x202226, boot: 0x3a3028, rubber: 0x191a1c, bala: 0x23252a, steel: 0x4a4d52 };
const TONES = [0xd0a080, 0xa06c4a, 0x62402a];

const TILE = 0.012, PRINT = 0.62;   // metres one tile of weave / of camouflage and folds covers

/** Red: ripstop cloth. Green: coarse cordura. Blue: leather grain. */
const weaveTexture = () => Assets.pixelTex(128, (u, v, x, y) => {
  const twill = 0.5 + 0.5 * Math.sin((x + y) * Math.PI / 4), rip = (x % 64 < 4 || y % 64 < 4) ? 1 : 0;
  const a = Math.floor(x / 8), b = Math.floor(y / 8), over = (a + b) % 2 ? Math.sin((x % 8 + 0.5) / 8 * Math.PI) : Math.sin((y % 8 + 0.5) / 8 * Math.PI);
  return [(0.35 + 0.35 * twill + 0.3 * rip) * 255, over * 255, Assets.fbm(u * 16, v * 16, 16, 7, 3) * 255];
}, { srgb: false });

/** Red, green: the camouflage's two noise fields. Blue: cloth folds (ridges). */
const printTexture = () => Assets.pixelTex(256, (u, v) => {
  const w = Assets.fbm(u * 4, v * 4, 4, 51, 2) - 0.5;
  const ridge = (f, s, k) => 1 - Math.abs(Assets.vnoise(u * f + w * k, v * f + w * k, f, s) * 2 - 1);
  const f1 = ridge(8, 61, 1.6), f2 = ridge(16, 67, 2);
  return [
    Assets.fbm(u * 10 + w * 2, v * 10, 10, 11, 4) * 255,
    Assets.fbm(u * 14, v * 14 + w * 2, 14, 29, 4) * 255,
    (0.65 * f1 * f1 + 0.35 * f2 * f2) * 255
  ];
}, { srgb: false });

const PARS = /* glsl */`
uniform sampler2D uWeave, uPrint;
uniform vec3 uSkin;
varying vec4 vSA; varying vec4 vSB; varying vec3 vSC; varying vec3 vSP; varying vec3 vSN;
vec3 sTri(sampler2D t, vec3 p, vec3 w) {
  return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}
float sKind(float k) { return 1.0 - min(1.0, abs(vSA.w - k)); }
float sHeight(vec3 p, vec3 w) {
  vec3 g = sTri(uWeave, p / ${TILE.toFixed(4)}, w);
  float h = g.r * sKind(0.0) * 0.00012 + g.g * sKind(1.0) * 0.0002 + g.b * sKind(3.0) * 0.00025;
  return h + vSB.y * 0.0065 * sTri(uPrint, p / ${(PRINT * 0.8).toFixed(4)}, w).b;
}
vec3 sPerturb(vec3 pos, vec3 n, vec2 dH, float faceDirection) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDirection;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}
`;

const COLOUR = /* glsl */`
vec3 sW = pow(abs(vSN), vec3(6.0)); sW /= sW.x + sW.y + sW.z;
vec3 sG = sTri(uWeave, vSP / ${TILE.toFixed(4)}, sW), sF = sTri(uPrint, vSP / ${PRINT.toFixed(4)}, sW);
vec3 sC = vSC;
{
  // an original four-colour print: the base, a lighter drift, a darker one over both and thin near-black flecks
  vec3 light = vSC * 1.42 + vec3(0.012, 0.010, 0.004), dark = vSC * vec3(0.50, 0.53, 0.50), black = vSC * 0.24;
  vec3 camo = mix(vSC, light, smoothstep(0.535, 0.55, sF.r));
  camo = mix(camo, dark, smoothstep(0.525, 0.54, sF.g));
  camo = mix(camo, black, smoothstep(0.60, 0.615, sF.g * 0.6 + (1.0 - sF.r) * 0.45));
  sC = mix(sC, camo, vSA.z);
}
sC *= mix(1.0, 0.72 + 0.5 * sG.r, sKind(0.0)) * mix(1.0, 0.62 + 0.6 * sG.g, sKind(1.0)) * mix(1.0, 0.75 + 0.5 * sG.b, sKind(3.0));
sC *= 1.0 - 0.3 * vSB.y * (1.0 - sF.b);          // dust and shade settle between the folds
sC *= 0.88 + 0.24 * sF.r;                        // wear: nothing is one flat colour
float sRough = vSA.y;
float sEye = smoothstep(-0.0006, 0.0006, vSB.z);
sC = mix(sC, uSkin * (0.9 + 0.2 * sG.b), sEye); sRough = mix(sRough, 0.55, sEye);
diffuseColor.rgb *= sC * vSB.x;
`;

const NORMAL = /* glsl */`
{
  vec3 px = dFdx(vSP), py = dFdy(vSP);
  float h0 = sHeight(vSP, sW);
  normal = sPerturb(-vViewPosition, normal, vec2(sHeight(vSP + px, sW) - h0, sHeight(vSP + py, sW) - h0), faceDirection);
}
`;

let textures = null;
const cache = new Map();
/** A colour scheme's material ('A'-'E'; an unknown one is B), with one of three skin tones. */
export function soldierMaterial(skinKey, tone = 0) {
  const skin = SKINS[skinKey] ? skinKey : 'B', key = `${skin}${tone % 3}`;
  if (cache.has(key)) return cache.get(key);
  textures = textures || { weave: weaveTexture(), print: printTexture() };
  const s = { ...SKINS[skin], ...COMMON };
  const pal = Object.keys(PAL).map((k) => new THREE.Color(s[k]));
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, skinning: true });
  mat.envMapIntensity = 0.4;
  mat.extensions = { derivatives: true };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWeave: { value: textures.weave }, uPrint: { value: textures.print }, uPal: { value: pal }, uSkin: { value: new THREE.Color(TONES[tone % 3]) } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uPal[${pal.length}];\nattribute vec4 sA; attribute vec4 sB;\nvarying vec4 vSA; varying vec4 vSB; varying vec3 vSC; varying vec3 vSP; varying vec3 vSN;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSA = sA; vSB = sB; vSC = uPal[int(sA.x + 0.5)]; vSP = position; vSN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sRough;')
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vSC * vSB.w;');
  };
  mat.customProgramCacheKey = () => 'soldier';
  cache.set(key, mat);
  return mat;
}

const lenses = new Map();
export function lensMaterial(skinKey) {
  const s = SKINS[skinKey] || SKINS.B;
  if (!lenses.has(s)) {
    const m = new THREE.MeshStandardMaterial({ color: s.visor, roughness: 0.1, metalness: 0.9, skinning: true });
    m.envMapIntensity = 1.1;
    lenses.set(s, m);
  }
  return lenses.get(s);
}
