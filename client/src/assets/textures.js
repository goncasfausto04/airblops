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
export function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, period, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, period * f, seed + o * 31); norm += amp; amp *= 0.5; f *= 2; }
  return s / norm;
}

export function canvasTex(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  const w = size, h = opts.height || size;
  const [rx, ry] = Array.isArray(opts.res) ? opts.res : [opts.res || 1, opts.res || 1];
  c.width = Math.max(1, Math.round(w * rx)); c.height = Math.max(1, Math.round(h * ry));
  const ctx = c.getContext('2d');
  if (rx !== 1 || ry !== 1) ctx.scale(c.width / w, c.height / h);
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  t.userData = { aniso: opts.aniso !== false };
  textures.push(t);
  return t;
}

/** Texture generated per pixel: fn(u, v, x, y) -> [r, g, b] in 0..255. */
export function pixelTex(size, fn, opts = {}) {
  let high = null;
  const t = canvasTex(size, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const rgb = fn(x / w, y / h, x, y);
        const i = (y * w + x) * 4;
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
        if (rgb.length > 4) (high ||= new Float32Array(w * h))[y * w + x] = rgb[4];
      }
    }
    ctx.putImageData(img, 0, 0);
    if (opts.post) opts.post(ctx, w, h);
  }, opts);
  t.userData.high = high;
  return t;
}

/**
 * A texture's relief: x and y are the slopes (0.5 is level), z how rough it is against the material's own roughness
 * (0.5: the same). Worked out from its heights, or from how light each spot is: joints, gaps and pits are dark in all of them.
 */
export function relief(tex, deep = 2, { rough = 0.5, soft = false } = {}) {
  const c = tex.image, w = c.width, h = c.height, out = new Uint8Array(w * h * 4), clamp = tex.wrapS === THREE.ClampToEdgeWrapping;
  let high = tex.userData.high;
  if (!high) {
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    high = new Float32Array(w * h);
    for (let i = 0; i < high.length; i++) high[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.6 + d[i * 4 + 2] * 0.1) / 255;
  }
  const at = clamp ? (v, n) => Math.min(n - 1, Math.max(0, v)) : (v, n) => (v + n) % n;
  if (soft) {
    const from = high; high = new Float32Array(from.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const up = at(y - 1, h) * w, on = y * w, down = at(y + 1, h) * w, l = at(x - 1, w), r = at(x + 1, w);
      high[on + x] = (4 * from[on + x] + 2 * (from[on + l] + from[on + r] + from[up + x] + from[down + x]) + from[up + l] + from[up + r] + from[down + l] + from[down + r]) / 16;
    }
  }
  let mean = 0; for (let i = 0; i < high.length; i++) mean += high[i] / high.length;
  const byte = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
  for (let y = 0; y < h; y++) {
    const up = at(y - 1, h) * w, on = y * w, down = at(y + 1, h) * w;
    for (let x = 0; x < w; x++) {
      const i = (on + x) * 4;
      out[i] = byte((high[on + at(x - 1, w)] - high[on + at(x + 1, w)]) * deep);
      out[i + 1] = byte((high[down + x] - high[up + x]) * deep);   // (the picture's rows go down, v goes up)
      out[i + 2] = byte((mean - high[on + x]) * rough * 2);
      out[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.flipY = true; t.generateMipmaps = true; t.unpackAlignment = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = tex.wrapS;
  t.userData = { aniso: true };
  textures.push(t);
  return { normalMap: t };
}

export function applyAnisotropy(renderer) {
  const max = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  textures.forEach(t => { if (t.userData && t.userData.aniso) { t.anisotropy = max; t.needsUpdate = true; } });
}
