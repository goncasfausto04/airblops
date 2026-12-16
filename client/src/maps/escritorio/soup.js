/**
 * The city's own mesh builder. Everything outside the office is far away and never changes, so its light is worked out
 * here, once, into the vertex colours, and it is drawn unlit (MeshBasicMaterial): no lights, no shadow map, no
 * environment for any of those pixels. What faces away from the office is never kept.
 *
 * API: soup() -> { tri, quad, box, blob, count(), meshes(material, wedges), geometry() }, lit(nx, ny, nz) -> [r, g, b]
 *      A point is [x, y, z]; a quad's corners go anticlockwise seen from its front, starting at the bottom left.
 *      rect: [u0, v0, u1, v1] in the texture; tint: [r, g, b] (linear, 1 = the texture as painted); o.foot: how much
 *      darker the bottom edge is; o.keep: keep faces that look away from the office (things that move about).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { CEILING, HX, HZ } from './layout.js';

/** The city's sun. Not the room's: it stands behind whoever looks out, so what they see is the sunny side. */
const SUN = new THREE.Vector3(0.30, 0.75, -0.55).normalize();
const SKY = [0.50, 0.57, 0.70], LIGHT = [0.84, 0.74, 0.55];
export function lit(nx, ny, nz) {
  const d = Math.max(0, nx * SUN.x + ny * SUN.y + nz * SUN.z), up = 0.82 + 0.18 * ny;
  return SKY.map((s, i) => s * up + LIGHT[i] * d);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();

export function soup() {
  const pos = [], uv = [], col = [];
  const put = (p, u, v, c, k) => { pos.push(p[0], p[1], p[2]); uv.push(u, v); col.push(c[0] * k, c[1] * k, c[2] * k); };
  /** The face's light times its tint, or null when the office only sees its back. */
  const face = (a, b, c, tint, o) => {
    _n.crossVectors(_a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
    if (_n.lengthSq() < 1e-9) return null;
    _n.normalize();
    if (!o.keep) {
      const x = _n.x > 0 ? HX : -HX, y = _n.y > 0 ? CEILING : 0, z = _n.z > 0 ? HZ : -HZ;
      if (_n.x * (x - a[0]) + _n.y * (y - a[1]) + _n.z * (z - a[2]) <= 0) return null;
    }
    const l = o.flat ? [1, 1, 1] : lit(_n.x, _n.y, _n.z);
    return [l[0] * tint[0], l[1] * tint[1], l[2] * tint[2]];
  };
  const S = {
    /** uvs: one [u, v] per corner. */
    tri(a, b, c, uvs, tint, o = {}) {
      const f = face(a, b, c, tint, o); if (!f) return;
      const k = o.k || [1, 1, 1];
      put(a, ...uvs[0], f, k[0]); put(b, ...uvs[1], f, k[1]); put(c, ...uvs[2], f, k[2]);
    },
    quad(a, b, c, d, rect, tint, o = {}) {
      const f = face(a, b, c, tint, o) || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] ? face(a, c, d, tint, o) : null); if (!f) return;
      const [u0, v0, u1, v1] = rect, low = 1 - (o.foot || 0);
      put(a, u0, v0, f, low); put(b, u1, v0, f, low); put(c, u1, v1, f, 1);
      put(a, u0, v0, f, low); put(c, u1, v1, f, 1); put(d, u0, v1, f, 1);
    },
    /** A box from corner to corner; top: its own tint for the top face. */
    box(x0, y0, z0, x1, y1, z1, rect, tint, o = {}) {
      S.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], rect, tint, o);
      S.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], rect, tint, o);
      S.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], rect, tint, o);
      S.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], rect, tint, o);
      S.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o.topRect || rect, o.top || tint, { ...o, foot: 0 });
    },
    /** A lump of leaves: an uneven ball, lighter on top, darker underneath. detail 0: 20 triangles, 1: 80. */
    blob(x, y, z, r, rect, tint, seed, detail = 1, squash = 0.85) {
      const g = Assets.getGeo(`cityBlob${detail}`, () => new THREE.IcosahedronGeometry(1, detail)), p = g.attributes.position;
      const at = (i) => {
        const a = p.getX(i), b = p.getY(i), c = p.getZ(i), w = 0.88 + 0.24 * Assets.hash(Math.round(a * 50) + 99, Math.round(b * 50) + Math.round(c * 50) * 7, seed);
        return [x + a * r * w, y + b * r * w * squash, z + c * r * w];
      };
      const [u0, v0, u1, v1] = rect;
      for (let i = 0; i < p.count; i += 3) {
        const k = [0, 1, 2].map((j) => 0.5 + 0.62 * (p.getY(i + j) * 0.5 + 0.5));
        // (the picture laid on from above and the front, so it runs on from face to face)
        const map = [0, 1, 2].map((j) => { const a = (p.getX(i + j) - p.getZ(i + j) * 0.6) * 0.42 + 0.5, b = (p.getY(i + j) + p.getZ(i + j)) * 0.35 + 0.5; return [u0 + (u1 - u0) * a, v0 + (v1 - v0) * b]; });
        S.tri(at(i), at(i + 1), at(i + 2), map, tint, { k });
      }
    },
    count: () => pos.length / 9,
    geometry() { return geometry(pos, uv, col); },
    /** One mesh per slice of the horizon (what is behind the camera isn't drawn). */
    meshes(mat, wedges = 8) {
      const part = Array.from({ length: wedges }, () => [[], [], []]);
      for (let i = 0; i < pos.length / 9; i++) {
        const x = pos[i * 9], z = pos[i * 9 + 2], w = part[Math.min(wedges - 1, Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * wedges))];
        for (let k = 0; k < 9; k++) { w[0].push(pos[i * 9 + k]); w[2].push(col[i * 9 + k]); }
        for (let k = 0; k < 6; k++) w[1].push(uv[i * 6 + k]);
      }
      return part.filter((w) => w[0].length).map((w) => still(new THREE.Mesh(geometry(...w), mat)));
    }
  };
  return S;
}

function geometry(pos, uv, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** A mesh that never moves. */
export function still(mesh) { mesh.matrixAutoUpdate = false; mesh.updateMatrix(); return mesh; }
