/**
 * How the zombies' bodies (shape.js) are drawn: one material for all of them, colours and bones per zombie.
 *
 *   boneRows(max)            a float texture with one row a zombie: { texture, matrix(row, bone, Matrix4), look(row, …), done() }
 *   bodyMaterial(rows)       skin, torn cloth, blood, hi-vis vests, eyes and bile sacs, per pixel
 *   shadowMaterial(rows)     the same body for the sun's shadows (world/sun-shadows.js)
 *
 * A row is 17 bones of three texels (the rows of each matrix), then TEXELS of colours and the like. Each instance says
 * which row is its own (aRow), so the near and far bodies and their shadows share one texture, sent once a frame.
 * It replaces chunks of three r128's standard shader, so a three upgrade needs it checked.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { BONES } from './shape.js';

const WIDTH = 64, FIRST = BONES.length * 3;
/** After the bones: shirt + seed, trousers + variants (bits), skin + 1 with a hi-vis vest, eye + alight, hair + missing forearm (-1, 1), wounds (body, head) + sacs' glow, hat. */
const TEXELS = ['shirt', 'pants', 'skin', 'eye', 'hair', 'state', 'hat'];

export function boneRows(max) {
  const data = new Float32Array(WIDTH * max * 4), texture = new THREE.DataTexture(data, WIDTH, max, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return {
    texture, max,
    matrix(row, bone, m) {
      const e = m.elements, o = (row * WIDTH + bone * 3) * 4;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r];
    },
    /** One texel by name: a Color (or [x, y, z]) and a number. */
    look(row, name, c, w) {
      const o = (row * WIDTH + FIRST + TEXELS.indexOf(name)) * 4;
      if (c.isColor) { data[o] = c.r; data[o + 1] = c.g; data[o + 2] = c.b; } else { data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; }
      data[o + 3] = w;
    },
    done() { texture.needsUpdate = true; }
  };
}

const BONE_PARS = (max) => /* glsl */`
uniform highp sampler2D uRows;
attribute float aRow; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 zA; attribute vec4 zB;
vec4 zTexel(float i) { return texture2D(uRows, vec2((i + 0.5) / ${WIDTH}.0, (aRow + 0.5) / ${max}.0)); }
vec4 zRow(float r) {
  vec4 k = skinIndex * 3.0 + r;
  vec4 v = zTexel(k.x) * skinWeight.x;
  if (skinWeight.y > 0.0) v += zTexel(k.y) * skinWeight.y;
  if (skinWeight.z > 0.0) v += zTexel(k.z) * skinWeight.z;
  if (skinWeight.w > 0.0) v += zTexel(k.w) * skinWeight.w;
  return v;
}
// whether this zombie has the part (hair, hat): the variants' bits
float zShows() { return zB.x < 0.5 ? 1.0 : mod(floor(zTexel(${FIRST + 1}.0).w / exp2(zB.x - 1.0) + 0.01), 2.0); }
`;

/** Red: large blotches. Green: grain. Blue: veins and cracks (thin ridges). */
const noise = () => Assets.pixelTex(256, (u, v) => {
  const w = Assets.fbm(u * 5, v * 5, 5, 17, 2) - 0.5, ridge = (f, s) => 1 - Math.abs(Assets.vnoise(u * f + w * 2, v * f + w * 2, f, s) * 2 - 1);
  return [Assets.fbm(u * 6 + w, v * 6, 6, 41, 5) * 255, Assets.fbm(u * 40, v * 40, 40, 73, 3) * 255, Math.max(ridge(9, 23) ** 7, 0.8 * ridge(17, 29) ** 7) * 255];
}, { srgb: false });

const PARS = /* glsl */`
uniform sampler2D uNoise;
varying vec4 vZA; varying vec4 vZB; varying vec3 vZC; varying vec3 vZP; varying vec3 vZN; varying vec4 vZS; varying vec4 vZE;
vec3 zTri(vec3 q, vec3 w) { return texture2D(uNoise, q.zy).rgb * w.x + texture2D(uNoise, q.xz).rgb * w.y + texture2D(uNoise, q.xy).rgb * w.z; }
vec3 zPerturb(vec3 pos, vec3 n, vec2 dH, float faceDirection) {
  vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDirection;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}
`;
const slot = (n) => `(1.0 - min(1.0, abs(vZA.x - ${n}.0)))`;
const COLOUR = /* glsl */`
vec3 zW = pow(abs(vZN), vec3(5.0)); zW /= zW.x + zW.y + zW.z;
vec3 zQ = vZP + vZS.x * 7.31;
vec3 zL = zTri(zQ * 1.9, zW), zF = zTri(zQ * 7.0, zW);
vec3 zC = vZC;
float zRough = vZA.y, zBump = 0.0, isSkin = 1.0 - min(1.0, abs(vZB.y - 1.0)), isCloth = 1.0 - min(1.0, vZB.y);
{
  // skin: livid blotches, dark veins, bruised where it is thin
  vec3 skin = zC * mix(vec3(0.62, 0.68, 0.66), vec3(1.18, 1.12, 1.02), smoothstep(0.34, 0.66, zL.r));
  skin = mix(skin, zC * vec3(0.52, 0.36, 0.42), 0.55 * smoothstep(0.5, 0.75, zF.r) * smoothstep(0.45, 0.62, zL.g + 0.15));
  skin = mix(skin, zC * vec3(0.3, 0.34, 0.42), 0.6 * smoothstep(0.35, 0.95, zL.b));
  skin *= 0.86 + 0.28 * zF.g;
  // cloth: faded, stained and muddy towards the ground
  vec3 cloth = zC * (0.72 + 0.5 * zL.r) * (0.84 + 0.3 * zF.g);
  if (vZS.y > 0.5) {
    // a hi-vis vest over a dark shirt: two bands round, two over the shoulders
    float vest = smoothstep(0.45, 0.55, vZB.w), y = vZP.y, across = abs(abs(vZP.x) - 0.09);
    float band = max(step(abs(y - 1.075), 0.024), step(abs(y - 1.215), 0.024));
    band = max(band, step(across, 0.02) * step(1.215, y));
    cloth = mix(vec3(0.02, 0.026, 0.045) * (0.7 + 0.6 * zL.r), cloth, vest);
    cloth = mix(cloth, vec3(0.62, 0.64, 0.62) * (0.7 + 0.4 * zF.g), band * vest * step(zF.r, 0.6));
    zRough = mix(zRough, 0.45, band * vest);
  }
  float mud = smoothstep(0.75, 0.1, vZP.y + (zL.r - 0.5) * 0.7);
  cloth = mix(cloth, vec3(0.05, 0.038, 0.026), 0.7 * mud * step(vZP.y, 1.2));
  cloth *= 1.0 - 0.45 * smoothstep(0.46, 0.72, zL.r * 0.6 + zF.r * 0.4);
  zC = zC * (0.8 + 0.4 * zF.g);
  zC = mix(mix(zC, cloth, isCloth), skin, isSkin);
  zBump = isSkin * (0.0005 * zF.g + 0.0007 * zF.b) + isCloth * 0.0009 * zF.g;
}
// raw flesh, and blood: dried brown at its edges, wet and dark in the middle
float zRaw = clamp(vZB.z, 0.0, 1.0);
zC = mix(zC, mix(vec3(0.05, 0.006, 0.006), vec3(0.2, 0.022, 0.016), zF.g), zRaw * (0.75 + 0.25 * zF.r)); zRough = mix(zRough, 0.32, zRaw);
float zWet = vZA.w + vZS.z * (0.35 + 0.3 * vZB.w), zMark = zWet - 0.92 + zL.r * 0.75 + (zF.r - 0.5) * 0.7;
float zBlood = smoothstep(0.0, 0.09, zMark) * step(0.01, vZA.w + vZS.z), zDeep = smoothstep(0.08, 0.3, zMark);
zC = mix(zC, mix(vec3(0.1, 0.012, 0.008), vec3(0.06, 0.003, 0.003), zDeep), zBlood * 0.92); zRough = mix(zRough, mix(0.7, 0.3, zDeep), zBlood);
diffuseColor.rgb *= zC * vZA.z;
`;
const NORMAL = 'normal = zPerturb(-vViewPosition, normal, vec2(dFdx(zBump), dFdy(zBump)), faceDirection);';
// (the eyes ignore the light and the fog: at night, far off, they are all you see; the sacs glow from inside)
const LAST = /* glsl */`
{
  float sac = ${slot(7)}, eye = ${slot(8)}, face = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  if (sac > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(vZE.rgb * vZS.w * (0.25 + 0.75 * face * face) * mix(0.3, 1.0, vZA.z) * (0.75 + 0.5 * zF.r), 1.0)).rgb, 0.88);
#include <fog_fragment>
  if (eye > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb * 0.5, linearToOutputTexel(vec4(vZE.rgb, 1.0)).rgb, vZE.a);
}`;

export function bodyMaterial(rows) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.envMapIntensity = 0.45;
  mat.noiseMap = noise(); mat.rowsMap = rows.texture;   // (where world/warm.js finds them)
  mat.extensions = { derivatives: true };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRows: { value: rows.texture }, uNoise: { value: mat.noiseMap } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${BONE_PARS(rows.max)}
varying vec4 vZA; varying vec4 vZB; varying vec3 vZC; varying vec3 vZP; varying vec3 vZN; varying vec4 vZS; varying vec4 vZE;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
vec4 zR0 = zRow(0.0), zR1 = zRow(1.0), zR2 = zRow(2.0);
vec3 objectNormal = vec3(dot(zR0.xyz, normal), dot(zR1.xyz, normal), dot(zR2.xyz, normal));`)
      .replace('#include <begin_vertex>', /* glsl */`
vec4 zAt = vec4(position, 1.0);
vec3 transformed = vec3(dot(zR0, zAt), dot(zR1, zAt), dot(zR2, zAt)) * zShows();
vec4 tShirt = zTexel(${FIRST}.0), tPants = zTexel(${FIRST + 1}.0), tSkin = zTexel(${FIRST + 2}.0), tHair = zTexel(${FIRST + 4}.0), tState = zTexel(${FIRST + 5}.0);
vZE = zTexel(${FIRST + 3}.0);
vZA = zA; vZB = zB; vZP = position; vZN = normal;
float part = zA.x;
vZC = part < 0.5 ? tShirt.rgb : part < 1.5 ? tPants.rgb : part < 2.5 ? tSkin.rgb : part < 3.5 ? vec3(0.018, 0.015, 0.013) : part < 4.5 ? tHair.rgb
  : part < 5.5 ? vec3(0.4, 0.33, 0.18) : part < 6.5 ? vec3(0.03, 0.004, 0.004) : part < 7.5 ? vZE.rgb * 0.35 : part < 8.5 ? vec3(0.3, 0.29, 0.25) : zTexel(${FIRST + 6}.0).rgb;
float head = smoothstep(1.52, 1.58, position.y);
vZS = vec4(tShirt.a, tSkin.a, mix(tState.x, tState.y, head), tState.z);
// the stump of a missing forearm
if (abs(tHair.a) > 0.5) {
  float el = tHair.a < 0.0 ? 6.0 : 9.0, cut = dot(vec4(equal(skinIndex, vec4(el))) + vec4(equal(skinIndex, vec4(el + 1.0))), skinWeight);
  vZA.w = max(vZA.w, smoothstep(0.02, 0.4, cut)); vZB.z = max(vZB.z, smoothstep(0.4, 0.8, cut));
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * zRough;')
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <fog_fragment>', LAST);
  };
  mat.customProgramCacheKey = () => 'zombie';
  return mat;
}

export function shadowMaterial(rows) {
  const mat = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
  mat.rowsMap = rows.texture;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRows = { value: rows.texture };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${BONE_PARS(rows.max)}`)
      .replace('#include <begin_vertex>', 'vec4 zAt = vec4(position, 1.0);\nvec3 transformed = vec3(dot(zRow(0.0), zAt), dot(zRow(1.0), zAt), dot(zRow(2.0), zAt)) * zShows();');
  };
  mat.customProgramCacheKey = () => 'zombie-shadow';
  return mat;
}
