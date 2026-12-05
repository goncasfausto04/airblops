/**
 * The land and the river around the map, from the baked real geography
 * (geo.js): one terrain mesh coloured by land use (parks, woods, streets,
 * docks, dry hills), flat under the airbase platform; the Tagus as one water
 * plane; concrete quay walls where the platform meets the river.
 *
 * API: terrain(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { CLS, GEO, WATER_Y, grid, groundAt, vertexHeight } from './geo.js';

/** Ground colour per land-use class (urban ground is streets and squares between the buildings). */
const COLOR = {
  [CLS.water]: 0x6a6552, [CLS.bare]: 0x9b9866, [CLS.park]: 0x6e9a4c, [CLS.forest]: 0x45703a,
  [CLS.sand]: 0xd9caa0, [CLS.urban]: 0xb8ae9c, [CLS.industrial]: 0xa3a19b, [CLS.platform]: 0x737c4e
};

export function terrain(B, M) {
  const { coords, n, c } = grid();
  const P = GEO.platform;
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
  const tint = new THREE.Color(), shore = new THREE.Color(0xb3ab98), dry = new THREE.Color(0x8c8a5e);
  const isWater = (k) => (c[k] >> 5) === CLS.water;
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
    const k = iz * n + ix, x = coords[ix], z = coords[iz], cls = c[k] >> 5;
    const y = cls === CLS.platform ? -0.06 : vertexHeight(k);
    pos.set([x, y, z], k * 3);
    uv.set([x / 9, z / 9], k * 2);
    tint.setHex(COLOR[cls]);
    if (cls === CLS.urban) tint.lerp(new THREE.Color(0x9e9686), Math.min(1, (c[k] & 31) / 40));
    if (cls === CLS.bare) tint.lerp(dry, Math.min(1, y / 60));
    // Low land on the water's edge: stone quays and embankments
    if (cls !== CLS.water && cls !== CLS.platform && y < 2.5) {
      const near = [k - 1, k + 1, k - n, k + n].some((j) => j >= 0 && j < n * n && isWater(j));
      if (near) tint.lerp(shore, 0.75);
    }
    tint.multiplyScalar(0.93 + Assets.hash(ix, iz, 17) * 0.14);
    col.set([tint.r, tint.g, tint.b], k * 3);
  }
  // Two triangles per quad, skipping quads that lie entirely under water
  const index = [];
  for (let iz = 0; iz < n - 1; iz++) for (let ix = 0; ix < n - 1; ix++) {
    const a = iz * n + ix, b = a + 1, d = a + n, e = d + 1;
    if (isWater(a) && isWater(b) && isWater(d) && isWater(e)) continue;
    index.push(a, d, b, b, d, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMaterial());
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  B.mesh(mesh);

  // The river (one plane under everything)
  B.vis(B.plane(5200, 5200), M.water, 0, WATER_Y, 0, { cast: false });

  // Quay walls along the platform's edges where the river is outside
  const wall = { cast: false, tint: 0x9d978b };
  const run = (len, step, at) => { for (let t = 0; t < len - 0.1; t += step) at(t, Math.min(step, len - t)); };
  run(P.x1 - P.x0, 10, (t, w) => { if (groundAt(P.x0 + t + w / 2, P.z0 - 14) < WATER_Y) B.vis(Assets.boxGeo(w, 4.4, 3.2), M.concPlain, P.x0 + t + w / 2, -1.95, P.z0 - 1.6, wall); });
  [[P.x0, -1], [P.x1, 1]].forEach(([x, s]) => run(P.z1 - P.z0, 10, (t, w) => {
    if (groundAt(x + s * 14, P.z0 + t + w / 2) < WATER_Y) B.vis(Assets.boxGeo(3.2, 4.4, w), M.concPlain, x + s * 1.6, -1.95, P.z0 + t + w / 2, wall);
  }));
  // Bollards along the north quay
  for (let x = P.x0 + 6; x < P.x1; x += 18) B.vis(Assets.cylGeo(0.25, 0.3, 0.6, 8), M.steel, x, 0.3, P.z0 - 0.6, { tint: 0x2f3236, cast: false });
}

/** Neutral speckled detail texture: the vertex colours carry the hue. */
function terrainMaterial() {
  const tex = Assets.canvasTex(256, (ctx, w) => {
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const v = 205 + Assets.fbm(x / w * 8, y / w * 8, 4, 31, 8) * 40 + (Assets.hash(x, y, 5) - 0.5) * 22;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v)); img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95 });
  m.envMapIntensity = 0.35;
  return m;
}
