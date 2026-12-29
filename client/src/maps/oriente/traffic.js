/**
 * What moves outside the station: cars, taxis and buses on the avenue before the mall and on the two that pass under the
 * viaduct, flags before the mall, gulls, and an airliner on its way in to land. Each kind is one instanced mesh (one draw
 * call), lit like the rest of the city; their places come from a clock, so nothing is kept per thing. Nobody walks out
 * there: from the platforms a distant figure would be taken for a player. Not synchronised between players: scenery.
 *
 * API: traffic(B) -> update(dt)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { far, landAt, materials, plain } from './city-kit.js';
import { STREET } from './layout.js';

const H = Assets.hash, ROAD = STREET + 0.08, FRONT = -112.6;   // (FRONT: the line of flags before the mall)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

/** The lanes, driven on the right: points [x, z ...], how many go along it and how fast (metres a second). */
const LANES = [
  { at: [-460, -90, -121, -93.4, 330, -97, 460, -97.5], n: 15, v: 11 }, { at: [460, -106, 122, -103.2, -76, -101.4, -460, -98.6], n: 15, v: 12 },
  { at: [75, 60, 67, 202, 61, 318], n: 3, v: 9 }, { at: [73, 318, 80, 202, 88, 60], n: 3, v: 10 },
  { at: [-91, 60, -85, 202, -72, 318], n: 3, v: 10 }, { at: [-60, 318, -70, 202, -77, 60], n: 3, v: 9 }
];
/** Those that stand still: [kind, x, z, heading]. Buses wait between the canopies, taxis and cars along the square. */
const PARKED = [
  ...[[-20, 100], [-38, 100], [30, 100], [18, 123], [44, 123], [-28, 123], [-44, 146], [24, 146], [40, 169]].map(([x, z]) => ['bus', x, z, x < 0 ? 0 : Math.PI]),
  ...Array.from({ length: 7 }, (_, i) => ['taxi', 18 + i * 5.6, -86, 0]),
  ...Array.from({ length: 11 }, (_, i) => ['car', -70 + i * 5.5, -86.4, i % 3 ? 0 : Math.PI]).filter((_, i) => i !== 4 && i !== 7)
];
const PAINTS = [0xe8e8e4, 0xc22f26, 0x2a62a8, 0x2b2f34, 0xb9bec3, 0xe6b52c, 0x1f6a52, 0xe8e8e4, 0xd8703a, 0x7c8b96], FLAGS = [0xd3392c, 0xf0b92e, 0x2a7fb0, 0x2f8a55, 0xe8e6de, 0xd9652c];

/** A shape of boxes [x0, y0, z0, x1, y1, z1, colour] and any other pieces, with its colours in its vertices. */
function shape(boxes, more = []) {
  const items = boxes.map(([x0, y0, z0, x1, y1, z1, c = 0xffffff]) => ({ geo: new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), matrix: new THREE.Matrix4().setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color: new THREE.Color(c) }));
  return Assets.mergeGeometries([...items, ...more.map(([corners, c = 0xffffff]) => ({ geo: sheet(corners), matrix: new THREE.Matrix4(), color: new THREE.Color(c) }))], true);
}
/** A flat piece of three or four corners, seen from both sides. */
function sheet(c) {
  const g = new THREE.BufferGeometry(), n = c.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute([...c, ...c].flat(), 3));
  g.setIndex([0, 1, 2, n, n + 2, n + 1, ...(n > 3 ? [0, 2, 3, n, n + 3, n + 2] : [])]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 2)); g.computeVertexNormals();
  return g;
}

// ---- The kinds: nose toward +X, standing on y = 0. White parts take the paint of each ----
const GLASS = 0x2c3a44, TYRE = 0x17181a, wheels = (at, w) => at.map((x) => [x - 0.33, 0, -w, x + 0.33, 0.64, w, TYRE]);
const KINDS = {
  car: () => shape([[-2.1, 0.32, -0.86, 2.1, 0.9, 0.86], [-1.6, 0.9, -0.75, 0.9, 1.34, 0.75, GLASS], [-1.4, 1.34, -0.7, 0.6, 1.44, 0.7], [2.1, 0.58, -0.76, 2.14, 0.74, 0.76, 0xf4f1da], [-2.14, 0.6, -0.76, -2.1, 0.76, 0.76, 0x9c1712], ...wheels([-1.3, 1.3], 0.9)]),
  // (Lisbon's old taxis: black, with a green roof)
  taxi: () => shape([[-2.2, 0.32, -0.88, 2.2, 0.92, 0.88, 0x1c1e20], [-1.7, 0.92, -0.77, 1, 1.36, 0.77, GLASS], [-1.5, 1.36, -0.73, 0.75, 1.48, 0.73, 0x2f9a72], [-0.5, 1.48, -0.25, -0.2, 1.62, 0.25, 0xf2efe2], [2.2, 0.58, -0.78, 2.24, 0.74, 0.78, 0xf4f1da], [-2.24, 0.6, -0.78, -2.2, 0.76, 0.78, 0x9c1712], ...wheels([-1.35, 1.35], 0.92)]),
  bus: () => shape([[-6, 0.35, -1.25, 6, 1.35, 1.25, 0xe9b21e], [-6.02, 1.35, -1.22, 6.02, 2.5, 1.22, GLASS], [-6, 2.5, -1.25, 6, 3.05, 1.25, 0xf2efe6], [-4.5, 3.05, -0.9, 1, 3.3, 0.9, 0xd9d6cc], ...[-6, -3.6, -1.2, 1.2, 3.6, 5.8].map((x) => [x, 1.35, -1.25, x + 0.2, 2.5, 1.25, 0xe9b21e]), ...wheels([-3.6, 3.9], 1.27)]),
  flag: () => shape([], [[[[0.08, 0, 0], [1.5, 0, 0], [1.5, 4.6, 0], [0.08, 4.6, 0]]], [[[0.09, 1.7, 0.02], [1.49, 1.7, 0.02], [1.49, 2.9, 0.02], [0.09, 2.9, 0.02]], 0xf2efe6], [[[0.09, 1.7, -0.02], [1.49, 1.7, -0.02], [1.49, 2.9, -0.02], [0.09, 2.9, -0.02]], 0xf2efe6]]),
  // (two wings raised in a V: squashing the height flaps them)
  gull: () => shape([[-0.35, -0.06, -0.07, 0.3, 0.07, 0.07]], [1, -1].map((s) => [[[-0.16, 0, 0], [0.2, 0, 0], [-0.1, 0.3, s * 0.75]]])),
  airliner: () => {
    const items = [1, -1].flatMap((s) => [[[[-3, -0.8, s * 1.5], [5, -0.8, s * 1.5], [-4, 0.6, s * 17], [-6, 0.6, s * 17]], 0xb9c0c8], [[[-18, 0.8, 0], [-14, 0.8, 0], [-17.5, 1, s * 6.5], [-19, 1, s * 6.5]], 0xb9c0c8]]);
    const body = [[-19, 0.2, 2.6], [-12, 1.9, 0], [13, 1.9, 0], [17, 1.2, -0.3], [19, 0.1, -0.6]], ring = ([x, r, y], i) => [x, y + Math.sin(i * Math.PI / 4) * r, Math.cos(i * Math.PI / 4) * r];
    for (let k = 0; k + 1 < body.length; k++) for (let i = 0; i < 8; i++) items.push([[ring(body[k], i), ring(body[k + 1], i), ring(body[k + 1], i + 1), ring(body[k], i + 1)]]);
    items.push([[[-18.5, 1, 0], [-12, 1.6, 0], [-17.5, 8.4, 0], [-20, 8.4, 0]], 0x1f8a6a]);
    return shape([1, -1].map((s) => [-0.5, -2.8, s * 5.6 - 0.9, 4, -1, s * 5.6 + 0.9, 0x1f8a6a]), items);
  }
};

/** A way through points [x, z ...]: at(metres) -> x, z and heading. */
function route(p) {
  const at = [0];
  for (let i = 2; i < p.length; i += 2) at.push(at[at.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  return {
    length: at[at.length - 1],
    at(d) {
      let i = 1; while (i < at.length - 1 && at[i] < d) i++;
      const t = (d - at[i - 1]) / (at[i] - at[i - 1]), [ax, az, bx, bz] = p.slice(i * 2 - 2, i * 2 + 2);
      return [ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(az - bz, bx - ax)];
    }
  };
}

export function traffic(B) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), white = new THREE.Color(0xffffff);
  // (every one has a colour, white or not: three r128 mixes up the shaders of meshes with and without, on one material)
  const many = (kind, n, colour) => {
    const m = new THREE.InstancedMesh(KINDS[kind](), mat, n);
    for (let i = 0; i < n; i++) m.setColorAt(i, colour ? new THREE.Color(colour(i)) : white);
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.noLight = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    B.mesh(m); return m;
  };
  const put = (mesh, i, x, y, z, ry, sy = 1) => mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_y, ry), _s.set(1, sy, 1)));

  // Who drives where: every sixth on the avenue a bus, some taxis
  const drivers = LANES.flatMap(({ at, n, v }, l) => { const r = route(at); return Array.from({ length: n }, (_, i) => ({ r, v, from: (i + H(i, l, 71) * 0.55) * r.length / n, kind: i % 6 === 2 ? 'bus' : H(i, l, 72) < 0.2 ? 'taxi' : 'car' })); });
  const fleet = {};
  for (const kind of ['car', 'taxi', 'bus']) {
    const still = PARKED.filter((p) => p[0] === kind), going = drivers.filter((d) => d.kind === kind), mesh = many(kind, still.length + going.length, kind === 'car' && ((i) => PAINTS[Math.floor(H(i, 3, 73) * PAINTS.length)]));
    still.forEach(([, x, z, ry], i) => put(mesh, going.length + i, x, ROAD, z, ry));
    fleet[kind] = { mesh, going };
  }

  const POLES = [-64, -53, -42, -31, 28, 39, 50, 61], flags = many('flag', POLES.length, (i) => FLAGS[i % FLAGS.length]);
  const pole = plain(new THREE.BoxGeometry(0.16, 10, 0.16));
  POLES.forEach((x) => B.vis(pole, materials().walls, x, STREET + 5, FRONT, { ...far, tint: 0xd8dadb }));
  const gulls = many('gull', 9), plane = many('airliner', 1);
  let t = 40;
  const update = (dt) => {
    t += dt;
    for (const { mesh, going } of Object.values(fleet)) {
      going.forEach(({ r, v, from }, i) => { const [x, z, ry] = r.at((from + t * v) % r.length); put(mesh, i, x, ROAD + landAt(x, z), z, ry); });
      mesh.instanceMatrix.needsUpdate = true;
    }
    POLES.forEach((x, i) => put(flags, i, x, STREET + 5.2, FRONT, 0.5 + Math.sin(t * 1.4 + i * 0.6) * 0.28 + Math.sin(t * 3.1 + i) * 0.1));
    for (let i = 0; i < gulls.count; i++) {
      const a = t * (0.16 + i * 0.012) + i * 2.1, r = 24 + (i % 3) * 12, side = i % 2 ? 130 : -92, flap = Math.sin(t * 7 + i * 1.7) * (Math.sin(t * 0.5 + i) > 0 ? 1 : 0.12);
      put(gulls, i, (i % 3 - 1) * 45 + Math.cos(a) * r, 9 + (i % 4) * 5 + Math.sin(t * 0.3 + i) * 3, side + Math.sin(a) * r, -a - Math.PI / 2, 0.35 + flap);
    }
    const way = (t * 62) % 4600;   // (most of the time it is out of sight)
    put(plane, 0, 1500 - way, 210 - way * 0.045, 620, Math.PI);
    [flags, gulls, plane].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  };
  update(0);
  return update;
}
