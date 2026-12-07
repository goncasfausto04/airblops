/**
 * Procedural noise and canvas-backed textures.
 *
 * hash / vnoise / fbm   deterministic value noise (tileable with `period`)
 * canvasTex(size, draw, o) texture drawn with the 2D canvas API; o: height, srgb, clamp, repeat,
 *                        aniso, res (a factor, or [x, y], for a smaller canvas: draw keeps its own
 *                        coordinates and is scaled down, for art that is only ever seen from far away)
 * pixelTex(size, fn)    texture computed per pixel: fn(u, v, x, y) -> [r, g, b(, a)]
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
  return canvasTex(size, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const rgb = fn(x / w, y / h, x, y);
        const i = (y * w + x) * 4;
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (opts.post) opts.post(ctx, w, h);
  }, opts);
}

export function applyAnisotropy(renderer) {
  const max = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  textures.forEach(t => { if (t.userData && t.userData.aniso) { t.anisotropy = max; t.needsUpdate = true; } });
}
