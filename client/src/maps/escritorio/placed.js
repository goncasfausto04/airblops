/**
 * The builder (World.B) seen from somewhere else: turned half a circle round the middle of the floor (the east half is
 * the west half turned), raised to another floor, or both. What is raised isn't drawn on the minimap.
 *
 * API: placed(B, { turn, y }) -> { mats, plane, box, boxMM, vis, collider, pane, stairs, frame, at(x, z) }
 */
export function placed(B, { turn = false, y = 0 } = {}) {
  const s = turn ? -1 : 1, a = turn ? Math.PI : 0;
  const up = (o = {}) => (y ? { groundY: y, map: false, ...o } : o);
  const P = {
    mats: B.mats, plane: B.plane,
    /** A point of this half, on the real floor. */
    at: (x, z) => [s * x, s * z],
    // (a box turned half a circle is the same box)
    box: (x, cy, z, sx, sy, sz, mat, o) => B.box(s * x, cy + y, s * z, sx, sy, sz, mat, up(o)),
    boxMM: (x0, y0, z0, x1, y1, z1, mat, o) => P.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), mat, o),
    collider: (x, cy, z, sx, sy, sz, rotY = 0, o = {}) => B.collider(s * x, cy + y, s * z, sx, sy, sz, rotY, up(o)),
    // (turned first, a tilt about X goes the other way, unless the turn comes first in the order anyway)
    vis: (geo, mat, x, cy, z, o = {}) => B.vis(geo, mat, s * x, cy + y, s * z, up({ ...o, ry: (o.ry || 0) + a, rx: turn && o.order !== 'YXZ' ? -(o.rx || 0) : o.rx })),
    pane: (x, cy, z, sx, sy, sz) => B.pane(s * x, cy + y, s * z, sx, sy, sz),
    stairs: (x, z, dx, dz, ...rest) => B.stairs(s * x, s * z, s * dx, s * dz, ...rest),
    frame: (ox, oz, rotY) => {
      const f = B.frame(s * ox, s * oz, rotY + a);
      return {
        box: (lx, ly, lz, sx, sy, sz, mat, o) => f.box(lx, ly + y, lz, sx, sy, sz, mat, up(o)),
        vis: (geo, mat, lx, ly, lz, o) => f.vis(geo, mat, lx, ly + y, lz, up(o)),
        col: (lx, ly, lz, sx, sy, sz, o) => f.col(lx, ly + y, lz, sx, sy, sz, up(o)),
        pt: (lx, lz) => { const [x, z] = f.pt(lx, lz); return [s * x, s * z]; }
      };
    }
  };
  return P;
}
