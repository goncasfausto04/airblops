/**
 * What is built into the platforms and round the map: the newspaper kiosk under the footbridge, the two lifts, the line
 * numbers on the trees' trunks, and the walls at the map's edges. Looks only: layout.js has their colliders.
 *
 * API: fittings(B) (a generator)
 */
import { Assets } from '../../assets/index.js';
import { kitMats } from '../../world/vehicle-kit.js';
import { boxes } from './layout.js';
import { wall } from './room.js';
import { sign, signMat } from './signs.js';

const c0 = { cast: false }, c1 = { cast: false, ao: false }, up = { keepUV: true }, H = Math.PI / 2, { hash } = Assets;
const dim = (v) => +v.toFixed(3);

export function* fittings(B) {
  kiosk(B, boxes.find((b) => b.kind === 'kiosk')); yield;
  for (const b of boxes) if (b.kind === 'lift') lift(B, b);
  yield;
  for (const b of boxes) if (b.kind === 'tree') lineSign(B, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
  yield;
  for (const b of boxes) if (b.kind === 'edge') { edgeWall(B, b); yield; }
}

/** Newspapers and magazines, shut: roller shutters over the counters, racks of old covers at the ends. */
function kiosk(B, b) {
  const F = B.frame(0, 0, 0), M = B.mats, { paint } = kitMats(), X = b.x1, Z = b.z1, y0 = b.y0, y1 = b.y1, text = signMat(), WINE = 0x6e2226, CREAM = 0xe9dfc8, BRASS = 0xb08a4a;
  F.vis(Assets.boxGeo(X * 2 - 0.1, y1 - y0 - 0.06, Z * 2 - 0.1), paint, 0, (y0 + y1) / 2 - 0.02, 0, { tint: CREAM });
  F.vis(Assets.boxGeo(X * 2 - 0.03, 0.12, Z * 2 - 0.03), M.concPlain, 0, y0 + 0.06, 0, { tint: 0x6f6b64 });
  F.vis(Assets.chamferBox(X * 2 + 0.24, 0.09, Z * 2 + 0.24, 0.02), paint, 0, y1 - 0.045, 0, { tint: WINE });
  for (const i of [-1, 1]) for (const j of [-1, 1]) F.vis(Assets.chamferBox(0.12, dim(y1 - y0 - 0.2), 0.12, 0.02), paint, i * (X - 0.06), (y0 + y1) / 2 + 0.02, j * (Z - 0.06), { tint: WINE });
  for (const [ry, dist, half] of [[0, Z, X], [Math.PI, Z, X], [H, X, Z], [-H, X, Z]]) {
    const put = wall(F, ry, dist - 0.05), front = half === X, w = half * 2 - 0.24;
    put(Assets.boxGeo(dim(half * 2 - 0.02), 0.34, 0.06), paint, 0, y1 - 0.27, 0.03, { tint: WINE });
    put(sign('JORNAIS', front ? 2.4 : 2.1), text, 0, y1 - 0.265, 0.063, up);
    // panels below, a shelf of brass and steel
    put(Assets.boxGeo(dim(w), 0.72, 0.03), paint, 0, y0 + 0.5, 0.012, { tint: WINE });
    for (let i = 0; i < 3; i++) put(Assets.boxGeo(dim(w / 3 - 0.12), 0.52, 0.02), paint, (i - 1) * w / 3, y0 + 0.5, 0.026, { tint: 0x84302f });
    put(Assets.boxGeo(dim(w + 0.02), 0.035, 0.2), M.steel, 0, y0 + 0.9, 0.06, { tint: 0xa9adb0 }); put(Assets.boxGeo(dim(w + 0.02), 0.02, 0.012), paint, 0, y0 + 0.88, 0.166, { tint: BRASS });
    if (front) {        // the shutter
      const lo = y0 + 0.94, hi = y1 - 0.46;
      put(Assets.boxGeo(dim(w), dim(hi - lo), 0.02), paint, 0, (lo + hi) / 2, 0.012, { tint: 0xa4a9ab });
      for (let y = hi - 0.05; y > lo + 0.06; y -= 0.085) put(Assets.boxGeo(dim(w - 0.02), 0.05, 0.02), paint, 0, y, 0.021, { tint: 0xa4a9ab });
      put(Assets.boxGeo(dim(w), 0.05, 0.04), paint, 0, lo + 0.03, 0.03, { tint: 0x5c6165 }); for (const s of [-1, 1]) put(Assets.boxGeo(0.06, dim(hi - lo), 0.04), paint, s * (w / 2 - 0.02), (lo + hi) / 2, 0.02, { tint: 0x5c6165 });
    } else {            // the covers, behind wires
      for (const s of [-1, 1]) { put(Assets.boxGeo(0.86, 1.22, 0.03), paint, s * 0.5, y0 + 1.6, 0.012, { tint: 0x3a2a26 }); put(sign('CAPAS', 0.74), text, s * 0.5, y0 + 1.6, 0.03, up); for (let k = 0; k < 4; k++) put(Assets.boxGeo(0.84, 0.008, 0.008), M.chrome, s * 0.5, y0 + 1.16 + k * 0.275, 0.045); }
    }
  }
  // on the counter's edge, a bundle nobody unpacked
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) F.vis(Assets.boxGeo(0.34, 0.05, 0.26), paint, s * 0.75, y0 + 0.025 + k * 0.052, s * (Z + 0.06), { ...c0, ry: (hash(k, s + 2, 141) - 0.5) * 0.2, tint: [0xd9d4c6, 0xc9c3b4, 0xe4dfd2][k] });
}

/** A lift's shaft: steel below, dark glass in a steel frame above, its doors on the side nearer the map's middle. */
function lift(B, b) {
  const s = Math.sign(-b.z0), F = B.frame((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, s > 0 ? 0 : Math.PI), M = B.mats, { paint, glass } = kitMats();
  const X = (b.x1 - b.x0) / 2, y0 = b.y0, y1 = b.y1, sill = y0 + 0.86, steel = { tint: 0x8f979c }, frame = { tint: 0x4d565c }, text = signMat();
  F.vis(Assets.boxGeo(X * 2 - 0.16, y1 - y0 - 0.2, X * 2 - 0.16), glass, 0, (y0 + y1) / 2, 0);
  F.vis(Assets.boxGeo(X * 2, 0.16, X * 2), M.concPlain, 0, y0 + 0.08, 0, { tint: 0x8d8a83 });
  F.vis(Assets.chamferBox(X * 2 + 0.1, 0.16, X * 2 + 0.1, 0.03), paint, 0, y1 - 0.08, 0, frame);
  for (const i of [-1, 1]) for (const j of [-1, 1]) F.vis(Assets.chamferBox(0.15, dim(y1 - y0 - 0.3), 0.15, 0.02), M.steel, i * (X - 0.08), (y0 + y1) / 2, j * (X - 0.08), frame);
  for (const [ry, doors] of [[H, true], [-H], [0], [Math.PI]]) {
    const put = wall(F, ry, X), w = X * 2 - 0.3;
    if (!doors) {
      put(Assets.boxGeo(dim(w), dim(sill - y0 - 0.18), 0.05), M.steel, 0, (sill + y0 + 0.16) / 2, -0.03, steel);
      for (const u of [-w / 6, w / 6]) put(Assets.boxGeo(0.014, dim(sill - y0 - 0.2), 0.01), M.dark, u, (sill + y0 + 0.16) / 2, -0.003);
      for (const y of [sill + 0.02, (sill + y1) / 2]) put(Assets.boxGeo(dim(w), 0.07, 0.07), M.steel, 0, y, -0.035, frame);
      put(Assets.boxGeo(0.05, dim(y1 - sill - 0.2), 0.06), M.steel, 0, (y1 + sill) / 2, -0.035, frame);
      continue;
    }
    // the doors in their portal, shut; the call button, the notice that it doesn't work
    const top = y0 + 2.16, half = 0.56;
    put(Assets.boxGeo(dim(w), dim(y1 - y0 - 0.34), 0.05), M.steel, 0, (y0 + y1) / 2, -0.045, steel);
    for (const q of [-1, 1]) {
      put(Assets.boxGeo(dim(half - 0.004), dim(top - y0 - 0.17), 0.03), M.alu, q * half / 2, (top + y0 + 0.17) / 2, -0.015, { tint: 0xc8ccce });
      put(Assets.boxGeo(0.09, dim(top - y0 - 0.06), 0.07), paint, q * (half + 0.04), (top + y0 + 0.16) / 2, 0, frame);
    }
    put(Assets.boxGeo(0.012, dim(top - y0 - 0.2), 0.01), M.dark, 0, (top + y0 + 0.17) / 2, 0.001); put(Assets.boxGeo(dim(half * 2 + 0.17), 0.09, 0.074), paint, 0, top + 0.04, 0, frame);
    put(Assets.boxGeo(dim(half * 2), 0.02, 0.1), M.alu, 0, y0 + 0.165, 0.0);
    put(Assets.boxGeo(1.56, 0.44, 0.04), paint, 0, top + 0.42, 0.0, { tint: 0x23282c }); put(sign('ELEVADOR', 1.5), text, 0, top + 0.42, 0.023, up);
    put(sign('FECHADO', 0.34), text, -0.27, y0 + 1.42, 0.003, { ...up, rz: 0.04 });
    put(Assets.boxGeo(0.13, 0.3, 0.03), M.steel, half + 0.24, y0 + 1.1, 0, { tint: 0x35393c }); put(Assets.cylGeo(0.03, 0.03, 0.02, 14), M.lightPanel, half + 0.24, y0 + 1.14, 0.02, { rx: H, tint: 0xff5a3c });
    put(Assets.boxGeo(1.3, 0.03, 0.1), M.nightLamp, 0, top + 0.72, 0.05, { tint: 0xf2f4f4, lamp: 0.7, night: true, halo: 0.5 });
  }
}

/** The number of the lines beside it, on both faces of a trunk that look along the platform. */
function lineSign(B, x, z) {
  const name = z < -1 ? 'LINHA87' : z > 1 ? 'LINHA43' : 'LINHA65', { paint } = kitMats(), y = 2.24;
  for (const s of [-1, 1]) {
    B.vis(Assets.boxGeo(0.03, 0.24, 0.8), paint, x + s * 0.6, y, z, { ...c0, tint: 0x23282c });
    B.vis(sign(name, 0.78), signMat(), x + s * 0.618, y, z, { ...c1, ...up, ry: s * H });
  }
}

/** The concrete walls round the map: panels with an open joint between them, a coping along the top, a foot. */
function edgeWall(B, b) {
  const M = B.mats, alongX = b.x1 - b.x0 > b.z1 - b.z0, F = B.frame((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, alongX ? 0 : H), L = Math.max(b.x1 - b.x0, b.z1 - b.z0), T = Math.min(b.x1 - b.x0, b.z1 - b.z0);
  const tall = b.y1 > 2, n = Math.round(L / 2.4), w = L / n, cope = tall ? 0.14 : 0.1, h = b.y1 - cope;
  F.vis(Assets.boxGeo(dim(L), dim(h - 0.02), T - 0.06), M.concPlain, 0, h / 2, 0, { tint: 0x55524c });
  for (let i = 0; i < n; i++) {
    const tint = [0x8b867d, 0x948f85, 0x837e75, 0x8f8a80][Math.floor(hash(i, Math.round(b.x0 + b.z0), 142) * 4)], x = (i - (n - 1) / 2) * w;
    F.vis(Assets.chamferBox(dim(w - 0.025), dim(h), T, 0.012), M.concPlain, x, h / 2, 0, { tint });
    F.vis(Assets.boxGeo(dim(w - 0.012), cope, T + 0.08), M.concPlain, x, b.y1 - cope / 2, 0, { tint: 0xa39e93 });
    if (tall) for (const s of [-1, 1]) for (const u of [-0.7, 0.7]) for (const y of [0.9, 2.9]) F.vis(Assets.cylGeo(0.035, 0.035, 0.012, 10), M.dark, x + u, y, s * (T / 2 - 0.002), { ...c1, rx: H });      // where the forms were tied
  }
  F.vis(Assets.boxGeo(dim(L), 0.3, T + 0.24), M.concPlain, 0, 0.15, 0, { ...c0, tint: 0x7b766d });
}
