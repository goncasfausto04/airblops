/**
 * The information boards on the platforms: a steel case to hide behind, standing up, with the departures lit up on one
 * side and the printed timetables on the other. Looks only, over the thin 'board' boxes of layout.js.
 *
 * API: infoBoard(B, box, flip) (flip: the departures face -X instead of +X)
 */
import { Assets } from '../../assets/index.js';
import { kitMats } from '../../world/vehicle-kit.js';
import { screenMat, sign, signMat } from './signs.js';

const c1 = { cast: false, ao: false }, CASE = 0x4d565c, POST = 0x9ba1a5, BLUE = 0x1d5f8f;

export function infoBoard(B, b, flip) {
  const M = B.mats, { paint } = kitMats(), L = +(b.z1 - b.z0).toFixed(2), F = B.frame((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, flip ? -Math.PI / 2 : Math.PI / 2);
  const y0 = b.y0, y1 = b.y1, D = b.x1 - b.x0, body = 0.13, W = 1.9, top = 2.44;      // body: half the case's thickness
  const box = (w, h, d, x, y, z, mat, o) => F.vis(Assets.boxGeo(+w.toFixed(3), +h.toFixed(3), +d.toFixed(3)), mat, x, y, z, { ao: false, ...o });
  box(L - 0.04, 0.14, D - 0.02, 0, y0 + 0.07, 0, M.concPlain, { tint: 0x8d8a83 });
  box(L - 0.2, y1 - y0 - 0.2, body * 2, 0, (y0 + y1) / 2 + 0.04, 0, paint, { tint: CASE });
  for (const s of [-1, 1]) F.vis(Assets.chamferBox(0.12, +(y1 - y0 - 0.17).toFixed(3), D - 0.02, 0.02), M.steel, s * (L / 2 - 0.06), (y0 + y1) / 2 + 0.045, 0, { ao: false, tint: POST });
  F.vis(Assets.chamferBox(L + 0.06, 0.08, D + 0.06, 0.02), paint, 0, y1 - 0.03, 0, { ao: false, tint: POST });
  for (const s of [1, -1]) {
    const o = { ...c1, ry: s > 0 ? 0 : Math.PI }, h = W / 2, y = top - h / 2, at = (z) => s * (body + z);
    // the picture in its frame; under it a steel panel with its screws; over it a blue strip and a lamp behind the hood's edge
    F.vis(sign(s > 0 ? 'PARTIDAS' : 'HORARIOS', W), s > 0 ? screenMat() : signMat(), 0, y, at(0.012), { ...o, keepUV: true });
    for (const e of [-1, 1]) { box(0.05, h + 0.1, 0.05, e * (W / 2 + 0.02), y, at(0.02), paint, { ...c1, tint: 0x23282c }); box(W, 0.05, 0.05, 0, y + e * (h / 2 + 0.025), at(0.02), paint, { ...c1, tint: 0x23282c }); }
    box(L - 0.24, 0.2, 0.03, 0, top + 0.18, at(0.008), paint, { ...c1, tint: BLUE });
    box(L - 0.4, 0.02, 0.07, 0, y1 - 0.08, at(0.07), M.nightLamp, { ...c1, tint: 0xf2f4f4, lamp: 0.5, night: true });
    const low = [y0 + 0.18, y - h / 2 - 0.09], n = 3, w = (L - 0.26) / n;
    for (let i = 0; i < n; i++) {
      const x = (i - 1) * w; box(w - 0.02, low[1] - low[0], 0.02, x, (low[0] + low[1]) / 2, at(0.006), M.steel, { ...c1, tint: 0x7b8388 });
      for (const [p, q] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) box(0.018, 0.018, 0.006, x + p * (w / 2 - 0.05), low[q] + (q ? -0.05 : 0.05), at(0.018), M.dark, c1);
    }
  }
}
