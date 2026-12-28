/**
 * Procedural noise and canvas-backed textures.
 *
 * hash / vnoise / fbm   deterministic value noise (tileable with `period`)
 * canvasTex(size, draw, o) texture drawn with the 2D canvas API; o: height, srgb, clamp, repeat,
 *                        aniso, res (a factor, or [x, y], for a smaller canvas: draw keeps its own
 *                        coordinates and is scaled down, for art that is only ever seen from far away)
 * pixelTex(size, fn)    texture computed per pixel: fn(u, v, x, y) -> [r, g, b(, a)]
 *                        (a fifth value is the surface's height there, 0 to 1: what relief() goes by)
 * relief(tex, deep, o)  { normalMap } for a material with that texture: its surface in relief, for the game's own shader
 *                        (world/light-shaders.js). Light spots stand out by `deep`; o.rough: how much duller the low, dark
 *                        spots are (0.5), o.soft: smooth the heights first (true for a grainy picture)
 * paint(until, tex)     textures are handed out blank and painted later: this paints what waits (or just `tex`) until that
 *                        time, true once nothing is left. Reading a texture's `image` paints it at once. A long draw can be
 *                        a generator (`function* (ctx, w, h)`) that yields between its rows, to be painted in turns
 * sizeOf(tex)           [width, height] of a texture made here, without having it painted
 * applyAnisotropy(r)    raise anisotropic filtering on textures flagged `aniso`
 */
import * as THREE from 'three';

const textures = [];

export function hash(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
/** Value noise straight from the hash, for a lattice too big to keep. */
function wide(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/**
 * A lattice up to KEEP cells a side is hashed once and kept: a texture reads each of its corners thousands of times.
 * `near` finds the ones in use without a Map (a pixel asks for a dozen in turn).
 */
const KEEP = 256, lattices = new Map(), near = new Array(1024).fill(null);
function lattice(period, seed) {
  const key = seed * 512 + period, slot = (seed * 37 + period) & 1023, last = near[slot];
  if (last !== null && last.key === key) return last.at;
  let l = lattices.get(key);
  if (!l) {
    // (one row and one column more than the period, equal to the first: the far corners need no wrapping)
    const n = period + 1, at = new Float64Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) at[y * n + x] = hash(x % period, y % period, seed);
    lattices.set(key, (l = { key, at }));
  }
  near[slot] = l;
  return l.at;
}
/** Let go of the kept lattices (once a batch of textures is painted; the next ones make their own). */
export function dropLattices() { lattices.clear(); near.fill(null); }

export function vnoise(x, y, period, seed) {
  if (!(period <= KEEP)) return wide(x, y, period, seed);
  const at = lattice(period, seed), xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  let x0 = xi, y0 = yi;
  if (x0 < 0 || x0 >= period) x0 = ((x0 % period) + period) % period;
  if (y0 < 0 || y0 >= period) y0 = ((y0 % period) + period) % period;
  const i = y0 * (period + 1) + x0, j = i + period + 1, a = at[i], b = at[i + 1], c = at[j], d = at[j + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, period, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, period * f, seed + o * 31); norm += amp; amp *= 0.5; f *= 2; }
  return s / norm;
}

/**
 * Textures not painted yet. A texture is handed out at once and painted later: in small turns (paint), or all at once by
 * whoever reads its `image` first (three.js to upload it, relief(), a map drawing with it), so nobody ever sees it blank.
 */
const waiting = new Map();   // texture -> { it (the steps left), make (its finished image) }
/** One step of a texture's painting; true once it is done. */
function step(tex) {
  const w = waiting.get(tex);
  if (!w) return true;
  if (!w.it.next().done) return false;
  waiting.delete(tex);
  Object.defineProperty(tex, 'image', { value: w.make(), writable: true, enumerable: true, configurable: true });
  return true;
}
function paintLater(tex, it, make) {
  waiting.set(tex, { it, make });
  const settled = () => { while (!step(tex)); return tex.image; };
  Object.defineProperty(tex, 'image', { get: settled, set: (v) => { waiting.delete(tex); Object.defineProperty(tex, 'image', { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
}
/** Paint what is waiting (or only `tex`) until performance.now() reaches `until`; true once nothing of it is left. */
export function paint(until = Infinity, tex = null) {
  for (;;) {
    const next = tex || waiting.keys().next().value;
    if (!next) { dropLattices(); return true; }
    while (!step(next)) if (performance.now() >= until) return false;
    if (tex) return true;
    if (performance.now() >= until) return waiting.size === 0;
  }
}

const canvases = new WeakMap(), heights = new WeakMap();   // texture -> its canvas (sized, maybe not painted yet); its heights, if it has any
let anisotropy = 1;
export const sizeOf = (tex) => { const c = canvases.get(tex); return [c.width, c.height]; };

export function canvasTex(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  const w = size, h = opts.height || size;
  const [rx, ry] = Array.isArray(opts.res) ? opts.res : [opts.res || 1, opts.res || 1];
  c.width = Math.max(1, Math.round(w * rx)); c.height = Math.max(1, Math.round(h * ry));
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  keep(t, opts.aniso !== false);
  canvases.set(t, c);
  paintLater(t, (function* () {
    const ctx = c.getContext('2d');
    if (rx !== 1 || ry !== 1) ctx.scale(c.width / w, c.height / h);
    const steps = draw(ctx, w, h);
    if (steps?.next) yield* steps;
  })(), () => c);
  return t;
}
function keep(t, aniso) {
  t.userData = { aniso };
  if (aniso) t.anisotropy = anisotropy;
  textures.push(t);
}

/** Texture generated per pixel: fn(u, v, x, y) -> [r, g, b] in 0..255. */
export function pixelTex(size, fn, opts = {}) {
  const t = canvasTex(size, function* (ctx, w, h) {
    const img = ctx.createImageData(w, h), d = img.data;
    let high = null;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const rgb = fn(x / w, y / h, x, y);
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
        if (rgb.length > 4) (high ||= new Float32Array(w * h))[i >> 2] = rgb[4];
      }
      yield;
    }
    ctx.putImageData(img, 0, 0);
    if (opts.post) opts.post(ctx, w, h);
    if (high) heights.set(t, high);
  }, opts);
  return t;
}

/**
 * A texture's relief: x and y are the slopes (0.5 is level), z how rough it is against the material's own roughness
 * (0.5: the same). Worked out from its heights, or from how light each spot is: joints, gaps and pits are dark in all of them.
 */
export function relief(tex, deep = 2, { rough = 0.5, soft = false } = {}) {
  const c = canvases.get(tex), w = c.width, h = c.height, out = new Uint8Array(w * h * 4), clamp = tex.wrapS === THREE.ClampToEdgeWrapping;
  const t = new THREE.DataTexture(null, w, h, THREE.RGBAFormat);
  t.flipY = true; t.generateMipmaps = true; t.unpackAlignment = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = tex.wrapS;
  t.needsUpdate = true;
  keep(t, true);
  paintLater(t, reliefSteps(tex, c, out, deep, rough, soft, clamp), () => ({ data: out, width: w, height: h }));
  return { normalMap: t };
}
function* reliefSteps(tex, c, out, deep, rough, soft, clamp) {
  while (!step(tex)) yield;
  const w = c.width, h = c.height, n = w * h;
  let high = heights.get(tex);
  if (!high) {
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    high = new Float32Array(n);
    for (let i = 0; i < n; i++) high[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.6 + d[i * 4 + 2] * 0.1) / 255;
    yield;
  }
  // (the row or column before and after each: round to the other side, or the edge's own)
  const before = (m) => Int32Array.from({ length: m }, (_, i) => (i ? i - 1 : clamp ? 0 : m - 1)), after = (m) => Int32Array.from({ length: m }, (_, i) => (i < m - 1 ? i + 1 : clamp ? m - 1 : 0));
  const L = before(w), R = after(w), U = before(h), D = after(h);
  if (soft) {
    const from = high; high = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      const up = U[y] * w, on = y * w, down = D[y] * w;
      for (let x = 0; x < w; x++) {
        const l = L[x], r = R[x];
        high[on + x] = (4 * from[on + x] + 2 * (from[on + l] + from[on + r] + from[up + x] + from[down + x]) + from[up + l] + from[up + r] + from[down + l] + from[down + r]) / 16;
      }
      if (y % 32 === 31) yield;
    }
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += high[i] / n;
  for (let y = 0; y < h; y++) {
    const up = U[y] * w, on = y * w, down = D[y] * w;
    for (let x = 0; x < w; x++) {
      const i = (on + x) * 4;
      out[i] = byte((high[on + L[x]] - high[on + R[x]]) * deep);
      out[i + 1] = byte((high[down + x] - high[up + x]) * deep);   // (the picture's rows go down, v goes up)
      out[i + 2] = byte((mean - high[on + x]) * rough * 2);
      out[i + 3] = 255;
    }
    if (y % 32 === 31) yield;
  }
}
/** -1 to 1 as a byte. */
function byte(v) { const b = 128 + v * 127; return b <= 0 ? 0 : b >= 255 ? 255 : Math.floor(b + 0.5); }

/** The card's sharpest filtering for the textures that ask for it, now and from here on. */
export function applyAnisotropy(renderer) {
  anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  textures.forEach((t) => { if (t.userData.aniso && t.anisotropy !== anisotropy) { t.anisotropy = anisotropy; t.needsUpdate = true; } });
  textures.length = 0;
}
