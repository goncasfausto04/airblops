/**
 * How weapon skins look: patterns drawn per pixel over a gun's painted parts (names, levels and prices are in
 * shared/skins.js).
 *
 *   paintOf(gun, mesh)                        'hard' (metal) | 'soft' (polymer): this mesh takes the paint; null: it stays
 *                                             as it is (sights, bores, glass, rubber, fabric, small steel parts)
 *   coatMaterial(paint, look, gun, skinned)   the shared material of a look's skin, its Mk II engraving or both; its
 *                                             meshes need the rest attributes
 *   setRest(geo, matrix?)                     gives a geometry `skP` / `skN`: where each vertex sits in the gun's frame
 *                                             with nothing moving (matrix: from the geometry to that frame)
 *   hasCoat(gun, look)                        does this look ({ skin, mk2 }) paint anything on this gun?
 *   isMk2(gun, look)                          does it show the Mk II engraving (zombies' overhauled guns)?
 *   tickMk2(dt)                               moves the light along the engraving
 *   wakeMk2()                                 our Mk II gun is drawn: its engraving lights up from the back to the muzzle (not other people's)
 *
 * The pattern is projected in the gun's frame at rest, so it runs on across parts, and a slide or a magazine carries its
 * own piece of it along. A part is left out by putting it in a group with userData.plain (optics.js does).
 * It replaces chunks of three r128's standard shader, so a three upgrade needs it checked.
 */
import * as THREE from 'three';
import { SKINS } from '@shared/skins.js';
import { Assets } from '../assets/index.js';

const G = Assets.gun;
const HARD = [G.alloy, G.cerakote, G.stainless, G.brushed, G.stainDark, G.blade], SOFT = [G.polymer, G.polymerTan, G.odGreen, G.walnut];
/** Per gun: materials painted besides HARD and SOFT (or kept plain), and where it starts and ends along z (metres). */
const GUNS = {
  m4a1: { span: [-0.54, 0.27] },
  aug: { also: [G.steelDark], span: [-0.45, 0.375] },
  scar: { also: [G.steelDark], span: [-0.55, 0.33] },
  g3: { also: [G.steelDark], span: [-0.6, 0.34] },
  mp5k: { also: [G.steelDark], span: [-0.32, 0.2] },
  ump45: { span: [-0.32, 0.33] },
  bizon: { also: [G.steelDark], span: [-0.36, 0.34] },
  m249: { also: [G.steelDark, G.phosphate], span: [-0.66, 0.34] },
  negev: { also: [G.steelDark], span: [-0.68, 0.4] },
  awp: { also: [G.steelDark, G.phosphate], span: [-0.73, 0.36] },
  kar98k: { also: [G.steelDark], span: [-0.77, 0.35] },
  m870: { also: [G.steelDark, G.phosphate], span: [-0.61, 0.33] },
  spas12: { also: [G.steel, G.steelDark, G.phosphate], span: [-0.625, 0.34] },
  deagle: { span: [-0.18, 0.09] },
  usp: { also: [G.steel, G.steelDark], span: [-0.135, 0.09] },
  glock: { also: [G.steel, G.steelDark], span: [-0.13, 0.09] },
  fiveseven: { also: [G.steel, G.steelDark], span: [-0.14, 0.09] },
  m9: { not: [G.stainless], span: [-0.18, 0.02] },   // (the ground edge stays bright)
  zephyr: { also: [G.enamelRed], span: [-0.22, 0.09] }   // (Mk II only: it takes no skins, and its rings and bell stay chrome)
};

/**
 * Mk II, in metres: where the "II" is cut on both sides of a gun ([z, y, height]) and where the lines end ([back z, bottom
 * y]: short of the magazine, a checkered grip and slide serrations, which break them up). A gun missing here keeps its plain look.
 */
const MK2 = {
  m4a1: { mark: [-0.063, -0.0385, 0.016], ends: [0.31, -0.06] },
  usp: { mark: [0.026, 0.005, 0.011], ends: [0.034, -0.026] },
  aug: { mark: [0.236, -0.008, 0.024], ends: [0.262, -0.03] },
  scar: { mark: [-0.071, -0.0345, 0.016], ends: [0.31, -0.052] },
  g3: { mark: [-0.008, -0.0148, 0.011], ends: [0.11, -0.022] },
  mp5k: { mark: [-0.008, -0.0148, 0.011], ends: [0.11, -0.022] },
  ump45: { mark: [0.07, 0.0135, 0.0085], ends: [0.1, -0.022] },
  bizon: { mark: [0.086, -0.0065, 0.013], ends: [0.12, -0.022] },
  m249: { mark: [0.045, 0.008, 0.026], ends: [0.1, -0.042] },
  negev: { mark: [0.045, 0.002, 0.024], ends: [0.1, -0.042] },
  awp: { mark: [-0.045, -0.0245, 0.014], ends: [0.2, -0.054] },
  kar98k: { mark: [-0.075, -0.026, 0.016], ends: [0.3, -0.036] },
  m870: { mark: [0.028, -0.001, 0.02], ends: [0.225, -0.034] },
  spas12: { mark: [0.045, 0.004, 0.016], ends: [0.08, -0.03] },
  deagle: { mark: [0.022, 0.019, 0.012], ends: [0.04, -0.026] },
  glock: { mark: [0.02, 0.007, 0.014], ends: [0.038, -0.022] },
  fiveseven: { mark: [0.028, 0.0036, 0.011], ends: [0.04, -0.022] },
  zephyr: { mark: [0.044, 0.042, 0.013], ends: [0.074, -0.022] }
};

const hasSkin = (look) => !!look?.skin && Object.hasOwn(SKINS, look.skin);
export const isMk2 = (gun, look) => !!look?.mk2 && Object.hasOwn(MK2, gun);
export const hasCoat = (gun, look) => hasSkin(look) || isMk2(gun, look);

export function paintOf(gun, mesh) {
  const m = mesh.material, g = GUNS[gun];
  if (!g || g.not?.includes(m)) return null;
  const soft = SOFT.includes(m);
  if (!soft && !HARD.includes(m) && !g.also?.includes(m)) return null;
  for (let p = mesh.parent; p; p = p.parent) if (p.userData.plain) return null;
  return soft ? 'soft' : 'hard';
}

export function setRest(geo, matrix = null) {
  const { position, normal } = geo.attributes;
  geo.setAttribute('skP', matrix ? position.clone().applyMatrix4(matrix) : position);
  geo.setAttribute('skN', matrix ? normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix)) : normal);
  return geo;
}

// ---------------------------------------------------------------- the patterns
const TILE = 0.4;   // metres one tile of noise covers

/** Red, green: two fields of soft blotches. Blue: fine grain. */
const noiseTexture = () => Assets.pixelTex(256, (u, v) => {
  const w = Assets.fbm(u * 5, v * 5, 5, 83, 2) - 0.5;
  return [
    Assets.fbm(u * 9 + w * 2.4, v * 9, 9, 17, 4) * 255,
    Assets.fbm(u * 11, v * 11 + w * 2.4, 11, 41, 4) * 255,
    Assets.fbm(u * 64, v * 64, 64, 5, 2) * 255
  ];
}, { srgb: false });

const PARS = /* glsl */`
uniform sampler2D uSkNoise;
uniform vec3 uSkC[5];
uniform vec2 uSkSpan;
varying vec3 vSkP; varying vec3 vSkN;
vec3 skTri(vec3 p, vec3 w) {
  p /= ${TILE.toFixed(2)};
  return texture2D(uSkNoise, p.zy).rgb * w.x + texture2D(uSkNoise, p.xz).rgb * w.y + texture2D(uSkNoise, p.xy).rgb * w.z;
}
/** 1 where v is over the edge, one pixel soft. */
float skOver(float edge, float v) { float w = max(fwidth(v), 1e-5); return smoothstep(edge - w, edge + w, v); }
vec2 skHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
`;

/** Each writes skC (linear colour), skR (roughness) and skM (metalness) from skP, skN and the projection's weights skW. */
const BLOTCHES = (stretch) => /* glsl */`
vec3 q = skP * vec3(1.0, 1.0, ${stretch.toFixed(2)});
vec3 f = skTri(q, skW), g = skTri(q * 1.15 + vec3(0.13, 0.21, 0.17), skW);
skC = mix(uSkC[0], uSkC[1], skOver(0.515, f.r));
skC = mix(skC, uSkC[2], skOver(0.565, f.g));
skC = mix(skC, uSkC[3], skOver(0.575, g.r));
skR = 0.7;
`;
const PATTERNS = {
  woodland: { colors: [0x4c5a34, 0x5a4630, 0x8a8256, 0x1c1e1a], env: 0.6, glsl: BLOTCHES(1) },
  desert: { colors: [0xb89f72, 0x94794f, 0xd6c6a0, 0x6f5a3c], env: 0.6, glsl: BLOTCHES(0.45) },
  arctic: {
    // splinters: flat shards, each one colour (the nearest of a jittered grid's points owns the pixel)
    colors: [0xe2e6e8, 0x828e99, 0xa3bccd, 0x414c57], env: 0.6, glsl: /* glsl */`
vec2 q = vec2(skP.z * 0.62 + skP.y * 0.5 + skP.x * 0.9, skP.y * 1.1 - skP.z * 0.35 + skP.x * 0.6) / 0.021;
vec2 cell = floor(q), id1 = cell, id2 = cell; float d1 = 9.0, d2 = 9.0;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
  vec2 c = cell + vec2(float(i), float(j)), o = c + 0.5 + 0.48 * (skHash(c) * 2.0 - 1.0) - q;
  float d = dot(o, o);
  if (d < d1) { d2 = d1; id2 = id1; d1 = d; id1 = c; } else if (d < d2) { d2 = d; id2 = c; }
}
float h1 = skHash(id1 + 7.0).x, h2 = skHash(id2 + 7.0).x;
#define SK_SHARD(h) (h < 0.46 ? uSkC[0] : h < 0.7 ? uSkC[2] : h < 0.88 ? uSkC[1] : uSkC[3])
float e = sqrt(d2) - sqrt(d1), w = max(length(fwidth(q)), 1e-4);
skC = mix(SK_SHARD(h2), SK_SHARD(h1), 0.5 + 0.5 * smoothstep(0.0, w, e));
skR = 0.62;
` },
  ramp: {
    // safety orange; every so often a black and yellow hazard band with white edges
    colors: [0xe8641b, 0x17181a, 0xf2b81c, 0xe9e7e0], env: 0.7, glsl: /* glsl */`
float b = abs(mod(skP.z + 0.16 + 0.13, 0.26) - 0.13);
float s = (skP.z + skP.y + skP.x * 0.8) / 0.02, t = abs(fract(s) - 0.5) * 2.0, w = max(fwidth(s) * 2.0, 1e-4);
vec3 band = mix(uSkC[1], uSkC[2], smoothstep(0.5 - w, 0.5 + w, t));
band = mix(band, uSkC[3], skOver(0.0185, b));
skC = mix(band, uSkC[0], skOver(0.0215, b));
skC *= 0.93 + 0.14 * skTri(skP, skW).r;
skR = 0.42;
` },
  azulejo: {
    // glazed tiles: a rosette and a lattice tile in turn, both with quarter rings that join at the corners
    colors: [0xf1efe6, 0x1f4c9a, 0x5c8fd0, 0xa9a79c], env: 1, glsl: /* glsl */`
vec3 a = abs(skN);
vec2 q = (a.x >= a.y && a.x >= a.z ? skP.zy : a.y >= a.z ? skP.zx : skP.xy) / 0.03 + 0.5;
vec2 id = floor(q), p = (fract(q) - 0.5) * 2.0;
float px = max(max(length(dFdx(vSkP)), length(dFdy(vSkP))) / 0.015, 1e-4);   // (one pixel in p; no seam where the axis changes)
#define SK_IN(d) (1.0 - smoothstep(-px, px, d))
float r = length(p), an = atan(p.y, p.x), rc = length(1.0 - abs(p));
float flower = r - (0.5 + 0.24 * cos(an * 4.0)), leaf = r - (0.38 + 0.26 * cos(an * 4.0 + 3.1416));
float odd = mod(id.x + id.y, 2.0);
skC = uSkC[0] * (0.94 + 0.08 * skHash(id).x);
float ring = abs(rc - 0.48) - 0.085, ring2 = rc - 0.24;
vec3 A = skC; A = mix(A, uSkC[2], SK_IN(leaf)); A = mix(A, uSkC[1], SK_IN(flower)); A = mix(A, uSkC[0], SK_IN(r - 0.2)); A = mix(A, uSkC[1], SK_IN(r - 0.1));
float dia = abs(p.x) + abs(p.y);
vec3 B = skC; B = mix(B, uSkC[1], SK_IN(abs(dia - 0.7) - 0.11)); B = mix(B, uSkC[2], SK_IN(dia - 0.4)); B = mix(B, uSkC[0], SK_IN(min(abs(p.x), abs(p.y)) - 0.05) * SK_IN(dia - 0.4));
skC = mix(A, B, odd);
skC = mix(skC, uSkC[1], SK_IN(ring)); skC = mix(skC, uSkC[2], SK_IN(ring2));
float grout = SK_IN(min(1.0 - abs(p.x), 1.0 - abs(p.y)) - 0.045);
skC = mix(skC, uSkC[3] * 0.7, grout);
skR = mix(0.13, 0.8, grout);
` },
  titanium: {
    // bare metal, hottest at the muzzle: teal, blue, violet, straw, then plain metal toward the back
    colors: [0x4aa3b8, 0x2a4fb8, 0x7a3f8c, 0xc9a15a, 0xa9aeb5], env: 1, glsl: /* glsl */`
vec3 f = skTri(skP * 0.8, skW), g = skTri(skP * vec3(6.0, 6.0, 0.35), skW);
float t = clamp((skP.z - uSkSpan.x) / (uSkSpan.y - uSkSpan.x) + (f.r - 0.5) * 0.35, 0.0, 1.0) * 5.2;
skC = mix(uSkC[0], uSkC[1], smoothstep(0.0, 0.9, t));
skC = mix(skC, uSkC[2], smoothstep(1.0, 2.0, t));
skC = mix(skC, uSkC[3], smoothstep(2.0, 2.9, t));
skC = mix(skC, uSkC[4], smoothstep(3.0, 4.2, t));
skC *= 0.86 + 0.28 * g.b;
skR = 0.2 + 0.2 * g.b; skM = 1.0;
` },
  gold: {
    // polished gold, a little warmer in the hollows, with small patches of engraved scrollwork (thin cut lines along a
    // warped field); partly diffuse, so it stays yellow in a dark room instead of mirroring the dark
    colors: [0xffd66e, 0xe8ab3e, 0x9c6a1e, 0xfff4cc], env: 1.3, glsl: /* glsl */`
vec3 f = skTri(skP * 1.4, skW), g = skTri(skP * 0.5 + vec3(0.31, 0.17, 0.53), skW);
skC = mix(uSkC[1], uSkC[0], 0.55 + 0.45 * smoothstep(0.35, 0.65, g.r));
float v = (f.r + 0.6 * f.g) * 11.0, w = max(fwidth(v), 1e-4), line = abs(fract(v) - 0.5);
float cut = (1.0 - smoothstep(0.05 - w, 0.05 + w, line)) * skOver(0.6, g.g);
skC = mix(skC, uSkC[2], cut * 0.7);
skC = mix(skC, uSkC[3], 0.3 * smoothstep(0.6, 0.9, f.b));
skR = mix(0.24, 0.45, cut); skM = 0.8;
` },
  diamond: {
    // cut crystal: small facets in ice white and pale blue, each tipped to catch the light differently, a few with a
    // violet or cyan fire, and bright edges between them
    colors: [0xf6fbff, 0xb8ddf7, 0x5f97cf, 0xc9b4ff, 0x8de8ea], env: 1.6, glsl: /* glsl */`
vec3 a = abs(skN);
vec2 q = (a.x >= a.y && a.x >= a.z ? skP.zy : a.y >= a.z ? skP.zx : skP.xy) / 0.016;
vec2 cell = floor(q), id1 = cell; float d1 = 9.0, d2 = 9.0;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
  vec2 c = cell + vec2(float(i), float(j)), o = c + 0.5 + 0.45 * (skHash(c) * 2.0 - 1.0) - q;
  float d = dot(o, o);
  if (d < d1) { d2 = d1; d1 = d; id1 = c; } else if (d < d2) d2 = d;
}
vec2 h = skHash(id1 + 3.0);
float tilt = 0.5 + 0.5 * sin(h.x * 6.2832 + dot(skN, vec3(1.7, 2.3, 0.9)) * 2.0);
skC = mix(uSkC[2], uSkC[1], smoothstep(0.0, 0.45, tilt));
skC = mix(skC, uSkC[0], smoothstep(0.5, 0.85, tilt));
skC = mix(skC, h.y > 0.92 ? uSkC[3] : uSkC[4], 0.7 * step(0.84, h.y));
skC *= 0.9 + 0.2 * skHash(id1 + 11.0).x;
float e = sqrt(d2) - sqrt(d1), w = max(length(fwidth(q)), 1e-4);
skC = mix(vec3(1.0), skC, smoothstep(0.0, w * 1.2, e - 0.035));
skR = 0.1; skM = 0.35;
` }
};

/** A Mk II without a skin: near-black gunmetal with a breath of violet, only partly metal so it stays visible at night. */
const DARK = {
  colors: [0x37333f, 0x24212b], env: 1.1, glsl: /* glsl */`
vec3 f = skTri(skP * 0.9, skW), g = skTri(skP * vec3(5.0, 5.0, 0.4), skW);
skC = mix(uSkC[1], uSkC[0], 0.35 + 0.65 * smoothstep(0.35, 0.65, f.r)) * (0.86 + 0.28 * g.b);
skR = 0.3 + 0.16 * g.b; skM = 0.7;
` };

/**
 * The Mk II engraving, over the dark finish or a skin: wave lines like the paving of Lisbon's Rossio, cut along the
 * gun's sides, violet light running through them towards the muzzle, and a "II". Nothing on top, where the eye aims.
 */
const ENGRAVE_PARS = /* glsl */`
uniform float uMkT;
uniform vec3 uMkAt;
uniform vec2 uMkEnd;
uniform float uMkWake;
vec3 mkE = vec3(0.0);
`;
const ENGRAVE = /* glsl */`
{
  float px = max(length(dFdx(vSkP)), length(dFdy(vSkP))), z = skP.z;
  float side = smoothstep(0.6, 0.85, abs(skN.x));
  float slope = 0.37 * cos(z * 88.0) + 0.06 * cos(z * 37.0 + 1.3);
  float row = (skP.y + 0.0042 * sin(z * 88.0) + 0.0016 * sin(z * 37.0 + 1.3)) / 0.0125, id = floor(row);
  float d = abs(fract(row) - 0.5) * 0.0125 / sqrt(1.0 + slope * slope);
  float h = skHash(vec2(id, 4.0)).x * 6.2832;
  float on = side * smoothstep(-0.35, -0.2, sin(z * 23.0 + h) + 0.5 * sin(z * 51.0 + h * 2.0));   // each line starts and stops
  on *= smoothstep(0.0, 0.004, uMkEnd.x - z) * smoothstep(0.0, 0.004, skP.y - uMkEnd.y);
  // the mark: two bars and their feet, on a clear patch
  vec2 q = abs((skP.zy - uMkAt.xy) / uMkAt.z);
  on *= smoothstep(0.62, 0.72, max(q.x * 0.85, q.y));
  float bars = max(abs(q.x - 0.24) - 0.085, q.y - 0.5), feet = max(q.x - 0.5, abs(q.y - 0.46) - 0.05);
  float m = min(bars, feet) * uMkAt.z, w = 0.6 * px;
  float mark = side * (1.0 - smoothstep(-w, w, m)), rim = side * (1.0 - smoothstep(0.0004, 0.0008 + w, m));
  float core = on * (1.0 - smoothstep(0.00045 - w, 0.00045 + w, d)) * min(1.0, 0.0009 / px);
  float cut = max(on * (1.0 - smoothstep(0.0009, 0.0014 + w, d)), rim);
  float run = pow(0.5 + 0.5 * sin(z * 24.0 + uMkT * 1.7 + id * 1.9), 3.0);
  skC *= 1.0 - 0.85 * cut; skR = mix(skR, 0.6, cut);
  mkE = vec3(0.30, 0.055, 1.0) * (core * (0.55 + 1.5 * run) + on * exp(-d / 0.0016) * (0.05 + 0.22 * run) + mark * 1.3)
      + vec3(0.5, 0.36, 0.5) * (core * run * 0.9 + mark * 0.35);
  mkE *= 1.0 + 1.6 * smoothstep(0.0012, 0.0026, px);   // seen from further off (the machine), the thin lines would fade
  // just drawn: dark ahead of a bright front that runs from the back to the muzzle
  float front = z - mix(uSkSpan.y + 0.06, uSkSpan.x - 0.12, uMkWake);
  mkE *= mix(0.06, 1.0, smoothstep(-0.012, 0.012, front)) + 3.0 * exp(-front * front / 0.002);
}
`;
const mkTime = { value: 0 };
const WAKE = 0.5, WAKE_WAIT = 0.26;   // seconds the light takes along the gun, and before it sets off (the gun is nearly up)
const mkWake = { value: 2 };           // 0 at the back, 1 past the muzzle; 2: awake
const awake = { value: 2 };            // a gun in someone else's hands (skinned): drawing ours must not dim it
export function wakeMk2() { mkWake.value = -WAKE_WAIT / WAKE; }
export function tickMk2(dt) {
  mkTime.value = (mkTime.value + dt) % (Math.PI * 2000 / 1.7);
  mkWake.value = Math.min(2, mkWake.value + dt / WAKE);
}

const COLOUR = (glsl) => /* glsl */`
vec3 skC = vec3(1.0), skP = vSkP, skN = normalize(vSkN); float skR = 0.6, skM = 0.0;
vec3 skW = pow(abs(skN), vec3(6.0)); skW /= skW.x + skW.y + skW.z;
{
${glsl}
}
diffuseColor.rgb *= skC;
`;

let noise = null;
const cache = new Map();
export function coatMaterial(paint, look, gun, skinned = false) {
  const skin = hasSkin(look) ? look.skin : null, mk2 = isMk2(gun, look);
  const key = `${paint}|${skin}|${mk2}|${gun}|${skinned}`;
  let mat = cache.get(key);
  if (mat) return mat;
  noise = noise || noiseTexture();
  const { colors, env, glsl } = skin ? PATTERNS[skin] : DARK, { span } = GUNS[gun], soft = paint === 'soft';
  const pal = [0, 1, 2, 3, 4].map((i) => new THREE.Color(colors[i] ?? 0));
  // polymer takes the paint a little darker and duller than metal, so the gun's parts still read apart
  mat = new THREE.MeshStandardMaterial({ color: soft ? 0xe4e4e4 : 0xffffff, roughness: 1, metalness: 1, skinning: skinned });
  mat.envMapIntensity = env;
  mat.extensions = { derivatives: true };
  mat.userData.skin = { paint, skin, mk2, gun };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSkNoise: { value: noise }, uSkC: { value: pal }, uSkSpan: { value: new THREE.Vector2(...span) } });
    if (mk2) Object.assign(sh.uniforms, { uMkT: mkTime, uMkWake: skinned ? awake : mkWake, uMkAt: { value: new THREE.Vector3(...MK2[gun].mark) }, uMkEnd: { value: new THREE.Vector2(...MK2[gun].ends) } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 skP; attribute vec3 skN;\nvarying vec3 vSkP; varying vec3 vSkN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkP = skP; vSkN = skN;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}${mk2 ? ENGRAVE_PARS : ''}`)
      .replace('#include <color_fragment>', COLOUR(mk2 ? `{${glsl}}${ENGRAVE}` : glsl))
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * min(1.0, skR${soft ? ' * 1.15' : ''});`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * skM;');
    if (mk2) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mkE;');
  };
  mat.customProgramCacheKey = () => `skin-${skin}-${paint}-${mk2}`;
  cache.set(key, mat);
  return mat;
}
