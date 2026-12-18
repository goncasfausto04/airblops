/**
 * Compares what a player sees with what blocks them, over the whole play area:
 *   walkThrough  a surface at body height with no collider there (you walk into it)
 *   invisible    a collider's side at body height with nothing to see there
 *   floating     a piece of scenery that touches nothing down to the ground (gaps over about 10 cm)
 * The map's meshes are cut at six heights between 0.595 and 1.72 m and set against the move colliders a body can
 * meet, on a 0.1 m grid; see-through meshes (nets, glass) count as seen but not as solid. Exits 1 on anything
 * not in ALLOW.
 *
 *   node world/slice.mjs [map]          default: aeroporto
 *   SELFTEST=1 node world/slice.mjs     plants one fault of each kind and checks that all three are found
 */
import { openGame } from '../lib/game.mjs';

/** Intended cases: { map, kind, x, z, r (metres round it), why }. */
const A = 'aeroporto';
const ALLOW = [
  ...[-10.2, 10.2].flatMap((z) => [
    { map: A, kind: 'invisible', x: 6.3, z, r: 0.4, why: "the A350's engine: the open mouth of the intake" },
    { map: A, kind: 'invisible', x: 1.2, z, r: 2.1, why: "the A350's engine: 20 cm past the round cowl where it narrows" }
  ]),
  { map: A, kind: 'walkThrough', x: -9.4, z: -10.5, r: 0.8, why: "the slide's soft side tubes, beside steps you climb" },
  { map: A, kind: 'walkThrough', x: -0.3, z: -16.1, r: 0.3, why: "the fuel truck's hose" },
  { map: A, kind: 'walkThrough', x: 15.7, z: 17.6, r: 0.3, why: "the helicopter's tail cone, 20 cm under the boom's collider" }
];

const map = process.argv[2] || 'aeroporto', selftest = !!process.env.SELFTEST;
const { browser, page, errors, threeUrl } = await openGame({ map, players: 1 });
const found = await page.evaluate(async ({ map, selftest, threeUrl }) => {
  const THREE = await import(threeUrl);
  const { World, S } = window.airblops, group = S.three.scene.getObjectByName(`map-${map}`), B = World.bounds;
  const colliders = [...World.colliders];
  if (selftest) {
    const add = (x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); m.position.set(x, y, z); group.add(m); };
    add(0, 1.2, 26.8); add(20, 9, 28);
    colliders.push({ cx: 24, cz: 29, hx: 0.5, hz: 0.5, cos: 1, sin: 0, minY: 0, maxY: 2, move: true });
  }
  const C = 0.1, x0 = B.minX - 1, z0 = B.minZ - 1, nx = Math.ceil((B.maxX - B.minX + 2) / C), nz = Math.ceil((B.maxZ - B.minZ + 2) / C);
  // Every triangle near the play area, below 14.5 m
  const tris = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  group.updateMatrixWorld(true);
  group.traverse((m) => {
    const below = !m.visible && !m.matrixAutoUpdate && m.parent === group;   // (what the map hides while the camera is low: World's DECK)
    if (!m.isMesh || (!m.visible && !below)) return;
    const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
    for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
      const at = m.isInstancedMesh ? m.matrixWorld.clone().multiply(new THREE.Matrix4().fromArray(m.instanceMatrix.array, c * 16)) : m.matrixWorld;
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(at);
        const lo = (a) => Math.min(v[0][a], v[1][a], v[2][a]), hi = (a) => Math.max(v[0][a], v[1][a], v[2][a]);
        if (hi('x') < x0 || lo('x') > x0 + nx * C || hi('z') < z0 || lo('z') > z0 + nz * C || lo('y') > 14.5) continue;
        tris.push([v[0].x, v[0].y, v[0].z, v[1].x, v[1].y, v[1].z, v[2].x, v[2].y, v[2].z, m.material.transparent ? 1 : 0]);
      }
    }
  });
  const cell = (x, z) => { const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  const inBounds = (x, z) => x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ;
  const patches = (grid, least, by = null) => {       // joined cells, as { x, z, size }
    const out = [];
    for (let s = 0; s < grid.length; s++) {
      if (!grid[s]) continue;
      const st = [s], own = new Set(); grid[s] = 0; let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      while (st.length) {
        const k = st.pop(), i = k % nx, j = (k - i) / nx;
        if (by) by[k].forEach((o) => own.add(`at ${o.cx.toFixed(1)}, ${o.cz.toFixed(1)} y ${o.minY.toFixed(2)}..${o.maxY.toFixed(2)}`));
        a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j);
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const q = (j + dj) * nx + i + di;
          if (i + di >= 0 && i + di < nx && j + dj >= 0 && j + dj < nz && grid[q]) { grid[q] = 0; st.push(q); }
        }
      }
      const w = (b - a + 1) * C, h = (d - c + 1) * C;
      if (Math.max(w, h) > least) out.push({ x: +(x0 + (a + b + 1) / 2 * C).toFixed(1), z: +(z0 + (c + d + 1) / 2 * C).toFixed(1), size: [+w.toFixed(1), +h.toFixed(1)], ...(by ? { by: [...own] } : {}) });
    }
    return out;
  };
  // A body fills 0.57 to 1.75 m (lower ledges are climbed): cut the meshes at several heights in it, and set
  // them against the colliders that start under the top cut (one at 1.7 m meets a mesh seen at 1.72)
  const CUTS = [0.595, 0.72, 0.77, 1.03, 1.27, 1.53, 1.72], body = colliders.filter((c) => c.move && c.minY < CUTS[CUTS.length - 1] && c.maxY > 0.57);
  const inside = (c, x, z, pad) => { const dx = x - c.cx, dz = z - c.cz; return Math.abs(dx * c.cos - dz * c.sin) < c.hx + pad && Math.abs(dx * c.sin + dz * c.cos) < c.hz + pad; };
  const solid = new Uint8Array(nx * nz), wt = new Uint8Array(nx * nz), inv = new Uint8Array(nx * nz);
  const by = {};   // cell -> the colliders whose side it is
  const seen = CUTS.map(() => new Uint8Array(nx * nz));
  for (const t of tris) CUTS.forEach((y, c) => {
    const pts = [];
    for (let e = 0; e < 3; e++) {
      const a = e * 3, b = ((e + 1) % 3) * 3, ya = t[a + 1] - y, yb = t[b + 1] - y;
      if ((ya > 0) !== (yb > 0)) { const k = ya / (ya - yb); pts.push([t[a] + (t[b] - t[a]) * k, t[a + 2] + (t[b + 2] - t[a + 2]) * k]); }
    }
    if (pts.length < 2) return;
    const [[ax, az], [bx, bz]] = pts, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (C / 2)));
    for (let i = 0; i <= n; i++) { const k = cell(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (k >= 0) { seen[c][k] = 1; if (!t[9]) solid[k] = 1; } }
  });
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C;
    if (solid[k] && inBounds(x, z) && !body.some((c) => inside(c, x, z, 0.25))) wt[k] = 1;
  }
  for (const c of body) {
    // (a collider's own heights, 15 cm more either way: a deck seen just under its top counts)
    const layers = seen.filter((_, i) => CUTS[i] > c.minY - 0.15 && CUTS[i] < c.maxY + 0.15);
    // (whole cells: stepping by 0.1 m in x skipped a column where the sum rounded)
    const near = (q) => {
      const i = q % nx, j = (q - i) / nx;
      for (let b = Math.max(0, j - 3); b <= Math.min(nz - 1, j + 3); b++) for (let a = Math.max(0, i - 3); a <= Math.min(nx - 1, i + 3); a++) if (layers.some((l) => l[b * nx + a])) return true;
      return false;
    };
    for (const [ux, uz, along] of [[0, 1, 'x'], [0, -1, 'x'], [1, 0, 'z'], [-1, 0, 'z']]) {
      const half = along === 'x' ? c.hx : c.hz;
      for (let s = -half; s <= half; s += C) {
        const lx = along === 'x' ? s : ux * c.hx, lz = along === 'z' ? s : uz * c.hz;
        const x = c.cx + lx * c.cos + lz * c.sin, z = c.cz - lx * c.sin + lz * c.cos, k = cell(x, z);
        // (5 cm out from the face: a face against another collider is inside the pair)
        const ox = x + (ux * c.cos + uz * c.sin) * 0.05, oz = z + (uz * c.cos - ux * c.sin) * 0.05;
        if (k < 0 || !inBounds(x, z) || near(k) || body.some((o) => o !== c && o.minY < c.maxY && o.maxY > c.minY && inside(o, ox, oz, 0))) continue;
        inv[k] = 1; (by[k] = by[k] || []).push(c);
      }
    }
  }
  const walkThrough = patches(wt, 0.3), invisible = patches(inv, 0.3, by);
  // Floating: the surfaces as 10 cm cubes, filled upward from the ground through touching cubes
  const ny = 145, vox = new Uint8Array(nx * nz * ny), idx = (i, j, k) => (k * nz + j) * nx + i;
  for (const t of tris) {
    const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...e1), Math.hypot(...e2), Math.hypot(e1[0] - e2[0], e1[1] - e2[1], e1[2] - e2[2])) / (C * 0.7)));
    if (Math.max(t[1], t[4], t[7]) < 0.1) continue;            // (the ground itself)
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
      const i = Math.floor((t[0] + (e1[0] * a + e2[0] * b) / n - x0) / C), k = Math.floor((t[1] + (e1[1] * a + e2[1] * b) / n) / C), j = Math.floor((t[2] + (e1[2] * a + e2[2] * b) / n - z0) / C);
      if (i >= 0 && i < nx && j >= 0 && j < nz && k >= 0 && k < ny) vox[idx(i, j, k)] = 1;
    }
  }
  const flood = (st) => {
    const box = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; let n = 0;
    while (st.length) {
      const q = st.pop(), i = q % nx, r = (q - i) / nx, j = r % nz, k = (r - j) / nz; n++;
      [i, j, k].forEach((p, a) => { box[a * 2] = Math.min(box[a * 2], p); box[a * 2 + 1] = Math.max(box[a * 2 + 1], p); });
      for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj, c = k + dk;
        if (a < 0 || b < 0 || c < 0 || a >= nx || b >= nz || c >= ny) continue;
        const w = idx(a, b, c); if (vox[w] === 1) { vox[w] = 2; st.push(w); }
      }
    }
    return { n, box };
  };
  const ground = []; for (let q = 0; q < nx * nz; q++) { vox[q] = 2; ground.push(q); }
  flood(ground);
  const floating = [];
  for (let q = 0; q < vox.length; q++) {
    if (vox[q] !== 1) continue;
    vox[q] = 2; const { n, box: b } = flood([q]);
    const x = x0 + (b[0] + b[1] + 1) / 2 * C, z = z0 + (b[2] + b[3] + 1) / 2 * C;
    if (n >= 4 && inBounds(x, z)) floating.push({ x: +x.toFixed(1), z: +z.toFixed(1), y: +(b[4] * C).toFixed(1), size: [b[1] - b[0] + 1, b[5] - b[4] + 1, b[3] - b[2] + 1].map((s) => +(s * C).toFixed(1)) });
  }
  return { walkThrough, invisible, floating };
}, { map, selftest, threeUrl });
await browser.close();
if (errors.length) console.log({ errors: errors.slice(0, 5) });
if (selftest) {
  const at = (l, x, z) => l.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8);
  const ok = [at(found.walkThrough, 0, 26.8), at(found.invisible, 24, 29), at(found.floating, 20, 28)];
  console.log('planted faults found (walkThrough, invisible, floating):', ok.join(', '));
  process.exit(ok.every(Boolean) ? 0 : 1);
}
let bad = errors.length;
for (const [kind, list] of Object.entries(found)) {
  const open = list.filter((p) => !ALLOW.some((a) => a.map === map && a.kind === kind && Math.hypot(p.x - a.x, p.z - a.z) <= a.r));
  bad += open.length;
  console.log(`${kind}: ${open.length} (${list.length - open.length} allowed)`);
  open.forEach((p) => console.log('  ', JSON.stringify(p)));
}
process.exit(bad ? 1 : 0);
