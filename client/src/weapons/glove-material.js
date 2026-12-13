/**
 * The gloves' material: panels, seams, stitches, weave, leather grain and creases, drawn per pixel.
 *
 *   gloveMaterial(skinning)    the one MeshStandardMaterial every glove and cuff shares (and its skinned twin)
 *
 * The meshes (weapons/hands.js) carry no colours. Each vertex stores smooth distances in metres, so a
 * panel's edge is a sharp line between the vertices instead of following the mesh's triangles:
 *   gA  x  distance inside the leather panel (negative: on the fabric)
 *       y  distance inside the moulded knuckle guard
 *       z  distance along the seam (the stitches' spacing)
 *       w  baked occlusion
 *   gB  x  distance from the nearest joint, along the finger (the creases run across it)
 *       y  how strongly it creases there (0-1)
 *       z  distance inside the cuff's strap
 *       w  1 on the cuff, 0 on the hand
 *
 * Relief (weave, pebbled leather, creases, the seam's groove, the stitches) is one height function; its
 * screen-space differences tilt the normal as three's bump maps do. The grain texture is projected along
 * the three axes of the mesh, so it never stretches. Stitches fade out before they get small enough to
 * shimmer. It replaces chunks of three r128's standard shader, so a three upgrade needs it checked.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

const TILE = 0.016;   // metres one grain tile covers

/** Red: a fine knit. Green: pebbled leather. Blue: soft, large undulation. Tiles. */
function grainTexture() {
  const N = 256, cells = 26, TAU = Math.PI * 2;
  return Assets.pixelTex(N, (u, v) => {
    // knit: short slanted loops in offset columns
    const cu = u * 22, col = Math.floor(cu), row = v * 30 + (col % 2) * 0.5;
    const loop = Math.pow(Math.abs(Math.sin(cu * Math.PI)), 0.7) * (0.62 + 0.38 * Math.sin((row + (cu - col) * 0.8) * TAU));
    // leather: rounded pebbles (cellular noise), a little fine noise
    const gx = u * cells, gy = v * cells, ix = Math.floor(gx), iy = Math.floor(gy);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = (ix + i + cells) % cells, cy = (iy + j + cells) % cells;
      const dx = ix + i + 0.15 + 0.7 * Assets.hash(cx, cy, 5) - gx, dy = iy + j + 0.15 + 0.7 * Assets.hash(cx, cy, 9) - gy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const pebble = Math.min(1, (f2 - f1) * 2.6);
    return [loop * 255, (pebble * 0.85 + 0.15 * Assets.fbm(u * 32, v * 32, 32, 3, 2)) * 255, Assets.fbm(u * 3, v * 3, 3, 29, 3) * 255];
  }, { srgb: false });
}

const PARS = /* glsl */`
uniform sampler2D gGrain;
uniform vec3 gFabric, gLeather, gGuard, gCuff, gStrap, gThread;
varying vec4 vGA; varying vec4 vGB; varying vec3 vGP; varying vec3 vGN;

vec3 gTri(vec3 p, vec3 w) {
  p /= ${TILE.toFixed(4)};
  return texture2D(gGrain, p.zy).rgb * w.x + texture2D(gGrain, p.xz).rgb * w.y + texture2D(gGrain, p.xy).rgb * w.z;
}
float gEdge(float d) { float w = max(fwidth(d) * 0.75, 0.00006); return smoothstep(-w, w, d); }
/** A stitch: a short raised dash, a little way inside the leather's edge. */
float gStitch(float edge, float along) {
  float across = 1.0 - smoothstep(0.00022, 0.00042, abs(edge - 0.0017));
  float dash = smoothstep(0.16, 0.3, abs(fract(along / 0.0028) - 0.5) * 2.0);
  return across * dash * (1.0 - smoothstep(0.0006, 0.0014, fwidth(along)));
}
/** The relief (metres) at a point of the surface. */
float gHeight(vec4 a, vec4 b, vec3 p, vec3 w) {
  vec3 g = gTri(p, w);
  float leather = smoothstep(-0.0003, 0.0003, a.x), guard = smoothstep(-0.0002, 0.0005, a.y), strap = smoothstep(-0.0002, 0.0003, b.z);
  float h = mix(g.r * 0.00010, g.g * 0.00007 + 0.00030, leather);
  // creases: folds across the joint, bent by the soft noise so no two are the same
  float fold = sin((b.x + (g.b - 0.5) * 0.0065) * 2100.0);
  h += b.y * (0.00017 * fold - 0.00008 * (1.0 - fold) * 0.5);
  h += (g.b - 0.5) * 0.00055;
  h -= 0.00045 * exp(-a.x * a.x / 2.0e-7);                 // the seam pulls the panels in
  h += 0.00022 * gStitch(a.x, a.z);
  h = mix(h, 0.00085 + g.g * 0.00001, guard);
  return mix(h, 0.0007 + g.r * 0.00006, strap);
}
vec3 gPerturb(vec3 pos, vec3 n, vec2 dH, float faceDirection) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDirection;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}
`;

const COLOUR = /* glsl */`
vec3 gW = pow(abs(vGN), vec3(6.0)); gW /= gW.x + gW.y + gW.z;
vec3 gG = gTri(vGP, gW);
float gL = gEdge(vGA.x), gK = gEdge(vGA.y), gS = gEdge(vGB.z), gT = gStitch(vGA.x, vGA.z) * (1.0 - gK);
vec3 gC = mix(gFabric, gCuff, vGB.w) * (0.74 + 0.36 * gG.r) * (0.86 + 0.28 * gG.b);
float gRough = 0.94;
gC = mix(gC, gLeather * (0.7 + 0.42 * gG.g) * (0.8 + 0.4 * gG.b), gL);
gRough = mix(gRough, 0.68 - 0.1 * gG.g, gL);
gC *= 1.0 - 0.5 * exp(-vGA.x * vGA.x / 1.6e-7) * (1.0 - gK);
gC *= 1.0 - 0.16 * vGB.y * (0.5 - 0.5 * sin((vGB.x + (gG.b - 0.5) * 0.0065) * 2100.0));
gC = mix(gC, gThread, gT * 0.85);
gC = mix(gC, gGuard, gK); gRough = mix(gRough, 0.62, gK);
gC *= 1.0 - 0.45 * exp(-vGA.y * vGA.y / 1.6e-7);
gC = mix(gC, gStrap * (0.8 + 0.4 * gG.r), gS); gRough = mix(gRough, 0.86, gS);
diffuseColor.rgb *= gC * vGA.w;
`;

const NORMAL = /* glsl */`
{
  vec4 ax = dFdx(vGA), ay = dFdy(vGA), bx = dFdx(vGB), by = dFdy(vGB);
  vec3 px = dFdx(vGP), py = dFdy(vGP);
  float h0 = gHeight(vGA, vGB, vGP, gW);
  vec2 dH = vec2(gHeight(vGA + ax, vGB + bx, vGP + px, gW) - h0, gHeight(vGA + ay, vGB + by, vGP + py, gW) - h0);
  normal = gPerturb(-vViewPosition, normal, dH, faceDirection);
}
`;

const mats = {};
let grain = null;
/** skinning: the twin for the soldiers' hands (characters/). */
export function gloveMaterial(skinning = false) {
  if (mats[skinning]) return mats[skinning];
  const mat = mats[skinning] = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, skinning });
  mat.envMapIntensity = 0.45;
  mat.extensions = { derivatives: true };
  const colour = (hex) => ({ value: new THREE.Color(hex) });
  const uniforms = {
    gGrain: { value: (grain = grain || grainTexture()) },
    gFabric: colour(0x7d705b), gLeather: colour(0x493f36), gGuard: colour(0x37322b), gCuff: colour(0x5d523f), gStrap: colour(0x2a2a2b), gThread: colour(0x85775d)
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 gA; attribute vec4 gB;\nvarying vec4 vGA; varying vec4 vGB; varying vec3 vGP; varying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGA = gA; vGB = gB; vGP = position; vGN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gRough;')
      .replace('#include <normal_fragment_maps>', NORMAL);
  };
  mat.customProgramCacheKey = () => 'glove';
  return mat;
}
