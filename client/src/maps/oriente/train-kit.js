/**
 * Shapes for the station's trains, in a car's own axes: x along it (u), y up from the rails, z across (v).
 *
 * API: rounded(x0, y0, x1, y1, r) -> outline points;  sheet(key, outline, holes) (flat, faces +Z)
 *      frameGeo(key, w, h, border, depth, r) (a window's rubber: a rounded ring, centred)
 *      solid(key, outline, depth, holes) (the same outline with a thickness, z from 0 to depth)
 *      skin(key, cols, rows, at) (a curved skin through at(i, j) -> [u, y, v]. It faces outwards when the columns run from
 *        +v to -v and the rows run upwards on a nose at -u, or towards +u on a roof)
 *      hull(key, section, i0, i1, u0, u1, out) (a closed car's skin: points i0 to i1 of its section)
 *      noseOf(key, o) -> { cells(columns, r0, r1), face(v, y) } (a cab's front: bands of its skin, and where it is)
 *      patch(key, face, o) (a panel with rounded corners that follows a curved nose, `out` metres proud of it)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** A rectangle with round corners as points, anticlockwise. */
export function rounded(x0, y0, x1, y1, r, n = 4) {
  const out = [];
  [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]].forEach(([cx, cy, from]) => {
    for (let i = 0; i <= n; i++) { const a = (from + (90 * i) / n) * Math.PI / 180; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  });
  return out;
}
const outline = (pts, S = THREE.Shape) => new S(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const holed = (pts, holes) => { const s = outline(pts); s.holes = holes.map((h) => outline(h, THREE.Path)); return s; };

export const sheet = (key, pts, holes = []) => Assets.getGeo(`tr-sheet-${key}`, () => new THREE.ShapeGeometry(holed(pts, holes)));

/** An outline pulled `depth` thick, from z = 0 to depth. */
export const solid = (key, pts, depth, holes = [], crease = 40) => Assets.getGeo(`tr-solid-${key}`, () =>
  Assets.creaseNormals(new THREE.ExtrudeGeometry(holed(pts, holes), { depth, bevelEnabled: false }), crease));

export const frameGeo = (key, w, h, border, depth, r) => Assets.getGeo(`tr-frame-${key}`, () => {
  const g = new THREE.ExtrudeGeometry(holed(rounded(-w / 2, -h / 2, w / 2, h / 2, r, 7), [rounded(border - w / 2, border - h / 2, w / 2 - border, h / 2 - border, r - border, 7)]), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return Assets.creaseNormals(g, 40);
});

/** cols x rows points joined into one skin. uv(i, j) -> [s, t], if it carries a drawing. */
export const skin = (key, cols, rows, at, uv = null, crease = 38) => Assets.getGeo(`tr-skin-${key}`, () => {
  const pos = [], tex = [], P = Array.from({ length: cols }, (_, i) => Array.from({ length: rows }, (_, j) => at(i, j)));
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 0; i + 1 < cols; i++) for (let j = 0; j + 1 < rows; j++) {
    for (const t of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) {
      const [a, b, c] = t.map(([m, n]) => P[m][n]);
      if (q.set(...b).sub(p.set(...a)).cross(r.set(...c).sub(p)).lengthSq() < 1e-12) continue;
      pos.push(...a, ...b, ...c);
      t.forEach(([m, n]) => tex.push(...(uv ? uv(m, n) : [0, 0])));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  return Assets.creaseNormals(g, crease);
});

/** A section's other half: [v, y] points from the +v side's foot up to the roof's middle, carried on down the -v side. */
export const mirrored = (half) => [...half, ...half.slice(0, -1).reverse().map(([v, y]) => [-v, y])];
/** The skin between points i0 and i1 of a section ([v, y], from +v over the roof to -v), u0 to u1 along, `out` proud. */
export const hull = (key, section, i0, i1, u0, u1, out = 0) => skin(`hull-${key}`, i1 - i0 + 1, 2, (i, j) => {
  const k = i0 + i, [a, b] = section[Math.max(0, k - 1)], [c, d] = section[Math.min(section.length - 1, k + 1)], l = Math.hypot(c - a, d - b);
  return [j ? u1 : u0, section[k][1] - ((c - a) / l) * out, section[k][0] + ((d - b) / l) * out];
});

/**
 * A cab's front, its tip towards -u. o: tip (where it is furthest forward), back (where the car's sides take over), half
 * (its width), round (its corners' radius, seen from above), bow (how much the front bulges), rows [[inset, y, lean]] from
 * the bottom up: how much narrower it is at that height and how far it leans back.
 * cells(columns, r0, r1): the skin between two rows, 'left' (+v), 'front', 'right' or 'all'. face(v, y): the front's u.
 */
export function noseOf(key, { tip, back, half, round, bow, rows }) {
  const one = [...[0, 0.5, 1].map((side) => ({ side })), ...[18, 36, 54, 72].map((deg) => ({ deg })), ...[1, 0.8, 0.6, 0.4, 0.2, 0].map((k) => ({ k }))];
  const cols = [...one.map((c) => ({ ...c, s: 1 })), ...one.slice(0, -1).reverse().map((c) => ({ ...c, s: -1 }))];
  const last = cols.length - 1, turn = 4, spans = { left: [0, turn], front: [turn, last - turn], right: [last - turn, last], all: [0, last] };
  const point = (c, [inset, y, lean]) => {
    const w = half - inset, r = Math.min(round, w), u = tip + lean + bow;
    if (c.side !== undefined) return [back + (Math.min(back, u + r) - back) * c.side, y, c.s * w];
    if (c.deg !== undefined) { const a = (c.deg * Math.PI) / 180; return [Math.min(back, u + r * (1 - Math.sin(a))), y, c.s * (w - r + r * Math.cos(a))]; }
    return [Math.min(back, u - bow * (1 - c.k ** 2)), y, c.s * c.k * (w - r)];
  };
  return {
    cells(columns, r0, r1) {
      const [a, b] = spans[columns];
      return skin(`nose-${key}-${columns}-${r0}-${r1}`, b - a + 1, r1 - r0 + 1, (i, j) => point(cols[a + i], rows[r0 + j]));
    },
    face(v, y) {
      const j = Math.max(1, rows.findIndex((r) => r[1] >= y)), a = rows[j - 1], b = rows[j], t = Math.max(0, (y - a[1]) / (b[1] - a[1]));
      const w = half - a[0] - (b[0] - a[0]) * t, r = Math.min(round, w), flat = w - r, over = Math.max(0, Math.abs(v) - flat) / r;
      return tip + a[2] + (b[2] - a[2]) * t + (over ? bow + r * (1 - Math.sqrt(Math.max(0, 1 - over * over))) : bow * (v / (flat || 1)) ** 2);
    },
  };
}

/**
 * A panel laid over a nose: face(v, y) -> u of the nose's front. o: v (its middle, 0), w and y0, y1 (its size), r (corners),
 * out (how far proud), n (columns), area [x0, y0, x1, y1] of its drawing (0 to 1, y up).
 */
export function patch(key, face, o) {
  const { v = 0, w, y0, y1, r = 0, out, n = 8, area = [0, 0, 1, 1] } = o, ys = [];
  for (let i = 0; i <= 5; i++) ys.push(y0 + r * (1 - Math.cos((i / 5) * Math.PI / 2)));
  const mid = Math.max(1, Math.round((y1 - y0 - 2 * r) / 0.35));
  for (let i = 1; i < mid; i++) ys.push(y0 + r + ((y1 - y0 - 2 * r) * i) / mid);
  for (let i = 0; i <= 5; i++) ys.push(y1 - r * (1 - Math.sin((i / 5) * Math.PI / 2)));
  const half = (y) => { const d = Math.max(0, r - (y - y0), r - (y1 - y)); return w / 2 - r + Math.sqrt(Math.max(0, r * r - d * d)); };
  const spot = (i, j) => { const y = ys[j]; return [v + half(y) * (1 - (2 * i) / n), y]; };
  return skin(`patch-${key}`, n + 1, ys.length, (i, j) => { const [z, y] = spot(i, j); return [face(z, y) - out, y, z]; }, (i, j) => {
    const [z, y] = spot(i, j);
    return [area[0] + (area[2] - area[0]) * ((z - v) / w + 0.5), area[1] + (area[3] - area[1]) * ((y - y0) / (y1 - y0))];
  });
}
