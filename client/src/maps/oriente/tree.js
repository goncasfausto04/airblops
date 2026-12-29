/**
 * One of the station's steel trees and its square of glass roof (TREES metres each way), looks only.
 *
 * The glass over a tree is four flat kites that meet over its trunk: lowest there (TREE.low), higher at the middle of
 * each side (TREE.mid), highest at the four corners (TREE.top). So a roof of them zigzags along every edge, as the real
 * one does. A spine runs up each kite to its corner, with the glazing bars in a V on both sides of it, parallel to the
 * edges. Below, a curved rib goes up from the trunk to the middle of each side, where it makes a pointed arch with the
 * next tree's, and thinner branches fan out from the trunk to the spines and bars between.
 *
 * API: tree(B, x, z, sides)      sides: which edge beams it brings ('+x', '-x', '+z', '-z'); trees side by side share one
 *      farTree(B, x, z, sides)   the same for scenery: a third of the triangles, its bars painted on the glass (thin
 *                                bars far away would shimmer), no shadow. For trees whose shadow misses the map.
 *      glassMood(name)           the glass's colour by day and at night
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { PLAT, TREE, TREES } from './layout.js';

const H = TREES / 2, SLOPE = (TREE.top - TREE.low) / TREES;
const roofAt = (x, z) => TREE.low + SLOPE * (Math.abs(x) + Math.abs(z));
const PAINT = 0xefece3;
/** Trunk: half its width, the height of its plain foot, and where its ribs begin to lean out. */
const FOOT = 0.6, FOOT_TOP = 2.6, BEND = 4.4;
const BAR = 0.85;          // between glazing bars
const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

/** Collects four-sided sticks into one geometry: flat across, smooth along, open at the ends (they end inside others). */
function kit() {
  const pos = [], nor = [], index = [];
  const T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), p = new THREE.Vector3();
  return {
    /** A stick through `pts`, w(i) across and d(i) deep; `up` is roughly the way its depth goes. */
    stick(pts, w, d, up = UP) {
      const at = (f, i) => (typeof f === 'function' ? f(i / (pts.length - 1)) : f), first = pos.length / 3;
      pts.forEach((q, i) => {
        T.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
        S.crossVectors(T, up).normalize(); N.crossVectors(S, T);
        const a = at(w, i) / 2, b = at(d, i) / 2;
        for (const [n, k, m] of [[S, 1, 0], [N, 0, 1], [S, -1, 0], [N, 0, -1]]) {
          const s = k + m;
          for (const e of [-1, 1]) {
            p.copy(q).addScaledVector(S, k ? k * a : e * a).addScaledVector(N, m ? m * b : e * b);
            pos.push(p.x, p.y, p.z); nor.push(n.x * s, n.y * s, n.z * s);
          }
        }
      });
      for (let i = 0; i < pts.length - 1; i++) for (let f = 0; f < 4; f++) {
        const a = first + i * 8 + f * 2, b = a + 1, c = a + 8, e = a + 9;
        // (the faces' two edges run opposite ways round on alternate sides)
        if (f === 0 || f === 3) index.push(a, c, b, b, c, e); else index.push(a, b, c, b, e, c);
      }
    },
    /** An upright with eight sides, square with its corners cut: rings of [y, half width, cut]. */
    post(rings) {
      const ring = ([y, r, c]) => [[r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c], [-r + c, -r], [r - c, -r]].map(([x, z]) => v(x, y, z));
      for (let i = 0; i < rings.length - 1; i++) {
        const lo = ring(rings[i]), hi = ring(rings[i + 1]);
        for (let j = 0; j < 8; j++) {
          const k = (j + 1) % 8, at = pos.length / 3, quad = [lo[j], hi[j], hi[k], lo[k]];
          N.crossVectors(S.subVectors(hi[j], lo[k]), T.subVectors(hi[k], lo[j])).normalize();
          if (N.lengthSq() < 0.5) continue;
          for (const q of quad) { pos.push(q.x, q.y, q.z); nor.push(N.x, N.y, N.z); }
          index.push(at, at + 1, at + 2, at, at + 2, at + 3);
        }
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      g.setIndex(index);
      return g;
    }
  };
}

/** Points up the trunk from (r, y0) and out along an arc to (far, y1), in the upright plane that faces (dx, dz). */
function branch(dx, dz, r, y0, far, y1, n, from = null) {
  const half = Math.atan((far - r) / (y1 - y0)), R = (y1 - y0) / Math.sin(2 * half), pts = from === null ? [] : [v(dx * r, from, dz * r)];
  for (let i = 0; i <= n; i++) {
    const a = (2 * half * i) / n, out = r + R * (1 - Math.cos(a));
    pts.push(v(dx * out, y0 + R * Math.sin(a), dz * out));
  }
  return pts;
}

const frame = (far) => Assets.getGeo(`oriente-tree${far ? '-far' : ''}`, () => {
  const k = kit(), q = Math.SQRT1_2, under = 0.1;      // (under: from the glass to the middle of the bars)
  k.post([[PLAT, FOOT, 0.2], [FOOT_TOP, FOOT, 0.2], [FOOT_TOP + 0.05, 0.5, 0.17], [FOOT_TOP + 0.2, 0.5, 0.17], [FOOT_TOP + 0.2, 0.36, 0.14], [7, 0.33, 0.13], [9.6, 0.13, 0.05], [TREE.low - 0.1, 0.09, 0.035]]);
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    // the arch rib, the beam over it along the fold between two kites, and the struts that tie them together
    const rib = branch(dx, dz, 0.34, BEND, H, TREE.mid - 0.34, far ? 5 : 12, FOOT_TOP + 0.2);
    k.stick(rib, (t) => 0.34 - 0.14 * t, (t) => 0.46 - 0.2 * t, v(dx, 0, dz));
    k.stick([v(0, TREE.low - 0.12, 0), v(dx * H, TREE.mid - 0.12, dz * H)], 0.16, 0.24);
    for (let i = 5; i < 12 && !far; i++) {
      const a = rib[i], out = Math.min(H - 0.3, Math.hypot(a.x, a.z) * 1.12 + 1.1);
      k.stick([a, v(dx * out, roofAt(out, 0) - 0.16, dz * out)], 0.07, 0.09, v(dx, 0, dz));
    }
  }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const face = v(-SLOPE * sx, 1, -SLOPE * sz).normalize(), at = (x, z, d) => v(sx * x, roofAt(x, z), sz * z).addScaledVector(face, -d);
    k.stick([at(0, 0, 0.15), at(H, H, 0.15)], 0.13, 0.28, face);
    for (let t = BAR; t < H - 0.2 && !far; t += BAR) {
      k.stick([at(t, 0, under), at(t, t, under)], 0.1, 0.16, face);
      k.stick([at(0, t, under), at(t, t, under)], 0.1, 0.16, face);
    }
    // three branches to the spine, and six thinner ones to the bars on either side of it
    for (const [t, y0, w] of [[2.4, 8.2, 0.13], [4.6, 7.2, 0.17], [6.9, 6.2, 0.2]].slice(far ? 1 : 0)) {
      k.stick(branch(sx * q, sz * q, 0.27, y0, t * Math.SQRT2, roofAt(t, t) - 0.3, far ? 3 : 6, 5), (s) => w * (1 - 0.35 * s), (s) => w * (1.3 - 0.4 * s), v(sx, 0, sz));
    }
    for (const turn of [0.36, Math.PI / 2 - 0.36]) for (const [out, y0] of far ? [[6.2, 7.4]] : [[2.9, 8.8], [5, 8], [7.4, 7]]) {
      const dx = sx * Math.cos(turn), dz = sz * Math.sin(turn);
      k.stick(branch(dx, dz, 0.24, y0, out, roofAt(dx * out, dz * out) - 0.18, far ? 3 : 5, 6), 0.11, 0.14, v(dx, 0, dz));
    }
  }
  return k.geometry();
});

/** The beam along the +x edge, up from its middle to both corners. */
const edge = () => Assets.getGeo('oriente-tree-edge', () => {
  const k = kit(), y = 0.13;
  k.stick([v(H, TREE.top - y, -H), v(H, TREE.mid - y, 0)], 0.18, 0.26);
  k.stick([v(H, TREE.mid - y, 0), v(H, TREE.top - y, H)], 0.18, 0.26);
  return k.geometry();
});

/** Two triangles a kite, split along its spine: a pane runs along the bars on either side of it. */
const panes = () => Assets.getGeo('oriente-tree-glass', () => {
  const pos = [], uv = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) for (const swap of [false, true]) {
    for (const [a, b] of [[0, 0], [H, H], [0, H]]) {
      const [x, z] = swap ? [b, a] : [a, b];
      pos.push(sx * x, roofAt(x, z), sz * z); uv.push(a / (BAR * 2), b / BAR);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(pos.map((_, i) => i).slice(0, pos.length / 3));
  g.computeVertexNormals();
  return g;
});

let glass = null, barred = null;
/** Milky roof glass, a pane to a tile, with a joint across it and dust along its lower edge. Unlit: it fills the sky. */
const milky = (bars) => {
  const map = Assets.canvasTex(128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(222,236,232,0.5)'; ctx.fillRect(0, 0, w, h);
    const dust = ctx.createLinearGradient(0, h, 0, 0);
    dust.addColorStop(0, 'rgba(196,190,170,0.3)'); dust.addColorStop(0.35, 'rgba(196,190,170,0)');
    ctx.fillStyle = dust; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(150,164,160,0.75)'; ctx.fillRect(0, 0, 3, h);
    if (bars) { const b = (h * 0.1) / BAR / 2; ctx.fillStyle = '#a5a7a4'; ctx.fillRect(0, 0, w, b); ctx.fillRect(0, h - b, w, b); }
  }, { height: 64 });
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
};
const glassMat = () => (glass ||= milky(false)), barredMat = () => (barred ||= milky(true));
/** The glass has no light on it, so its colour is the sky's: white by day, a dark blue at night. */
export function glassMood(name) { for (const m of [glassMat(), barredMat()]) m.color.setHex(name === 'night' ? 0x2b3646 : 0xffffff); }

const TURN = { '+x': 0, '-z': Math.PI / 2, '-x': Math.PI, '+z': -Math.PI / 2 };
function place(B, x, z, sides, far) {
  const steel = far ? { tint: PAINT, cast: false, ao: false } : { tint: PAINT, groundY: PLAT };
  B.vis(frame(far), B.mats.white, x, 0, z, steel);
  for (const s of sides) B.vis(edge(), B.mats.white, x, 0, z, { ...steel, ry: TURN[s] });
  B.vis(panes(), far ? barredMat() : glassMat(), x, 0, z);
}
export const tree = (B, x, z, sides) => place(B, x, z, sides, false);
export const farTree = (B, x, z, sides) => place(B, x, z, sides, true);
