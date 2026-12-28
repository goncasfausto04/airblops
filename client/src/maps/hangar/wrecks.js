/**
 * The wrecked A321neo in the hangar, in pieces: the nose with the flight deck (right), the tail with its fin (left,
 * its broken end toward the camera), an engine torn off with its pylon, a wing leaning on the wall, a main gear leg
 * and bits of skin on the floor. The shapes are the airport's A321neo (aeroporto/a321*.js) cut along a torn line:
 * the skin ends raggedly, the frames and stringers stick out past it, and inside are the green primer, the cabin's
 * floor and the last rows of seats. No airline's livery ('works'), with soot over it.
 *
 * API: wrecks(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, latheX, resampleStations, stationAt, wingLoft } from '../../world/aircraft.js';
import { finUV, materials } from '../aeroporto/a321-livery.js';
import { a321Part } from '../aeroporto/a321.js';
import { ENGINE, FIN, GEAR, LEN, NOSE, STAB, STATIONS, X } from '../aeroporto/a321-shape.js';

const SEG = 72, PRIMER = 0x8a9160;

export function wrecks(B, M) {
  const m = burntMaterials();
  const put = (g, [x, y, z], [rx, ry, rz], order = 'YXZ') => {
    g.traverse((o) => { if (o.isMesh) o.userData = { ...o.userData, cast: o.userData.cast !== false || !!o.userData.keepUV }; });
    const outer = new THREE.Group();
    outer.add(g); outer.position.set(x, y, z); outer.rotation.set(rx, ry, rz, order);
    B.group(outer);
  };
  // The nose: broken off ahead of the wing, down on its belly, rolled a little, pointing at the squad's right
  put(section(M, m, { from: 0.0, to: 12.2, seed: 5, holes: [[7.4, 0.95, 0.75], [3.9, 2.25, 0.5]] }), [6.2, 0, -16.2], [0.16, -2.2, 0.03]);
  // The tail: its broken end toward the camera, the fin up in the light
  put(section(M, m, { from: 30.2, to: LEN, seed: 11, holes: [[34.6, 1.25, 0.8]], tail: true }), [-6.4, 0, -12.2], [-0.1, -0.8, 0.045]);

  const engine = a321Part('engine', m);
  engine.children.forEach((c) => { c.position.x -= X(ENGINE.d) - 2.6; c.position.z -= ENGINE.z; c.position.y -= ENGINE.y; });
  put(engine, [2.6, 1.18, -8.2], [0.55, -1.05, -0.06]);
  const wing = a321Part('wing', m);
  wing.children.forEach((c) => { c.position.set(0, -4, -9); });
  put(wing, [17.2, 5.6, -9.5], [0.15, 0.15, 1.15], 'XYZ');
  const gear = a321Part('gear', m);
  gear.children.forEach((c) => { c.position.x -= X(GEAR.main); c.position.z -= GEAR.z; });
  put(gear, [-3.6, 0.45, -6.4], [0, 0.9, 1.32]);

  scraps(B, m);
}

// ---------------------------------------------------------------------------
// A piece of the fuselage
// ---------------------------------------------------------------------------
/** How far the skin tears past the cut at angle t (metres): big teeth, smaller ones on them. */
const tear = (t, seed) => {
  const at = (n, s) => { const u = (t / (Math.PI * 2)) * n, i = Math.floor(u), f = u - i, a = Assets.hash(i % n, s, seed), b = Assets.hash((i + 1) % n, s, seed); return a + (b - a) * f; };
  return (at(9, 1) - 0.5) * 1.7 + (at(31, 2) - 0.5) * 0.7;
};

/**
 * The fuselage from d = from to d = to, its one broken end torn (the nose's aft end or the tail's forward end),
 * with holes blown in the skin [d, angle from the crown, radius]. Standing on the floor: its keel is at y = 0.
 */
function section(M, m, { from, to, seed, holes = [], tail = false }) {
  const root = new THREE.Group(), cut = tail ? from : to, dir = tail ? -1 : 1;   // (dir: which way d goes out of the break)
  const add = (geo, mat, o = {}, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...p); mesh.rotation.set(...r); mesh.scale.set(...s); mesh.userData = { ao: false, ...o };
    root.add(mesh);
  };
  const ends = [from - 1.5, to + 1.5], fine = [];
  for (let d = cut - 1.4; d <= cut + 1.4; d += 0.11) fine.push(X(d));
  holes.forEach(([d, , r]) => { for (let k = -r * 1.3; k <= r * 1.3; k += 0.11) fine.push(X(d + k)); });
  const stations = resampleStations(STATIONS, fine).filter(([x]) => x <= X(ends[0]) && x >= X(ends[1]));
  const skip = (x, t) => {
    const d = NOSE - x;
    if ((d - cut) * dir > tear(t, seed)) return true;
    return holes.some(([hd, ht, r]) => {
      const a = Math.atan2(d - hd, (t - ht) * 2);
      return Math.hypot(d - hd, (t - ht) * 2) < r * (0.65 + 0.6 * Assets.hash(Math.round(a * 2.2), 4, seed));
    });
  };
  const loft = { seg: SEG, x0: X(LEN), length: LEN, skip };
  add(fuselageLoft(stations, loft), m.skin, { keepUV: true });
  add(fuselageLoft(stations, { ...loft, inset: 0.05 }), m.lining, { keepUV: true, cast: false });

  // Frames and stringers: near the break and behind the holes, some left standing outside the skin
  const hoop = Assets.getGeo('hangarHoop', () => latheX([[1, 0], [0.945, 0], [0.945, 0.07], [1, 0.07], [1, 0]], 40, 1));
  const frame = (d) => { const [hw, hh, cy] = stationAt(STATIONS, X(d)); add(hoop, m.primer, {}, [X(d), cy, 0], [0, 0, 0], [1, hh - 0.055, hw - 0.055]); };
  for (let k = 0.11; k < 5; k += 0.53) frame(cut - dir * k);
  // (past the skin: only lengths of them, bent out of line)
  const arc = Assets.getGeo('hangarArc', () => new THREE.TorusGeometry(0.97, 0.022, 5, 22, 2.1).rotateY(Math.PI / 2));
  for (let i = 0; i < 5; i++) {
    const h = (k) => Assets.hash(i, k, seed + 5), d = cut + dir * (0.15 + h(1) * 0.8), [hw, hh, cy] = stationAt(STATIONS, X(cut));
    add(arc, m.primer, {}, [X(d), cy, 0], [(i + h(2)) * 1.26, (h(3) - 0.5) * 0.3, (h(4) - 0.5) * 0.3], [1, hh - 0.055, hw - 0.055]);
  }
  holes.forEach(([d]) => { if (Math.abs(d - cut) > 5) [-0.8, -0.27, 0.27, 0.8].forEach((k) => frame(d + k)); });
  for (let i = 0; i < 26; i++) {
    const t = ((i + 0.5) / 26) * Math.PI * 2, out = Math.max(0, tear(t, seed)) * 0.7 + Assets.hash(i, 8, seed) * 0.7, len = 4.6 + out;
    const d = cut + dir * (out - len / 2), [hw, hh, cy] = stationAt(STATIONS, X(cut));
    add(Assets.boxGeo(1, 0.05, 0.035), m.primer, {}, [X(d), cy + (hh - 0.09) * Math.cos(t), (hw - 0.09) * Math.sin(t)], [t, (Assets.hash(i, 9, seed) - 0.5) * 0.07, 0], [len, 1, 1]);
  }
  // The cabin's floor, its beams' ends, and the last rows of seats
  const depth = 4.4, mid = cut - dir * (depth / 2 + 0.1), floor = 3.4;
  add(Assets.boxGeo(depth, 0.09, 3.5), m.cabin, {}, [X(mid), floor, 0]);
  for (let k = 0; k < 5; k++) add(Assets.boxGeo(0.07, 0.22, 3.6), m.primer, {}, [X(cut - dir * (0.35 + k * 0.53)), floor - 0.16, 0]);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    if (Assets.hash(row, i, seed) < 0.16) continue;
    const x = X(cut - dir * (0.75 + row * 0.8)), z = (i < 3 ? -1.35 : 0.45) + (i % 3) * 0.45, lean = (Assets.hash(i, row, seed + 2) - 0.3) * 0.35;
    add(Assets.chamferBox(0.44, 0.12, 0.42, 0.03), M.seat, { uv: 0.5 }, [x, floor + 0.42, z]);
    add(Assets.chamferBox(0.1, 0.72, 0.42, 0.03), M.seat, { uv: 0.5 }, [x - 0.22, floor + 0.8, z], [0, 0, lean]);
  }
  // The overhead bins (some doors hanging open), the masks that dropped from them, and ragged insulation
  for (let k = 0; k < 4; k++) [-1, 1].forEach((s) => {
    const x = X(cut - dir * (0.7 + k * 0.96)), h = (n) => Assets.hash(k * 2 + (s > 0 ? 1 : 0), n, seed + 9), sag = k ? 0 : 0.16;
    add(Assets.chamferBox(0.92, 0.36, 0.46, 0.06), M.paint, { tint: 0xb4b1a8 }, [x, floor + 1.66 - sag, s * 1.12], [0, 0, sag * dir]);
    if (h(1) < 0.6) add(Assets.boxGeo(0.86, 0.32, 0.025), M.paint, { tint: 0xb4b1a8 }, [x, floor + 1.82 - sag, s * 0.78], [s * 1.1, 0, 0]);
    [-0.25, 0.1, 0.35].forEach((o, i) => {
      const l = 0.35 + h(i + 2) * 0.3, z = s * (0.82 + 0.1 * i), y = floor + 1.5 - sag;
      add(Assets.cylGeo(0.005, 0.005, 1, 4), M.rubber, { cast: false, tint: 0xb9b9ae }, [x + o, y - l / 2, z], [0, 0, 0], [1, l, 1]);
      add(Assets.cylGeo(0.045, 0.03, 0.075, 8), M.paint, { cast: false, tint: 0xe0b21c }, [x + o, y - l, z], [0.2, 0, 0.2]);
    });
  });
  for (let i = 0; i < 13; i++) {
    const h = (n) => Assets.hash(i, n, seed + 13), t = -1.7 + ((i + h(6) * 0.9) / 13) * 3.4, [hw, hh, cy] = stationAt(STATIONS, X(cut)), l = 0.2 + h(1) ** 2 * 0.8;
    add(Assets.boxGeo(0.1 + (i % 3) * 0.07, 1, 0.015), M.fabric, { tint: i % 2 ? 0x6b6248 : 0x85826f }, [X(cut - dir * (0.1 + h(2) * 0.5)), cy + (hh - 0.2) * Math.cos(t) - l / 2, (hw - 0.2) * Math.sin(t)], [(h(3) - 0.5) * 0.9, h(4) * 2, (h(5) - 0.5) * 0.9], [1, l, 1]);
  }
  // Wires and a duct hanging out of the break
  for (let i = 0; i < 7; i++) {
    const t = 0.5 + Assets.hash(i, 21, seed) * 5.2, [hw, hh, cy] = stationAt(STATIONS, X(cut)), l = 0.5 + Assets.hash(i, 22, seed) * 1.1;
    add(Assets.cylGeo(0.013, 0.013, 1, 4), M.rubber, {}, [X(cut + dir * 0.25), cy + hh * 0.85 * Math.cos(t) - l / 2, hw * 0.85 * Math.sin(t)], [0.1, 0, dir * 0.2], [1, l, 1]);
  }

  if (tail) {
    add(Assets.getGeo('hangarFin', () => wingLoft(FIN, { n: 12, vertical: true, uv: finUV })), m.fin, { keepUV: true });
    [-1, 1].forEach((s) => add(Assets.getGeo(`hangarStab${s}`, () => wingLoft(STAB, { n: 8, side: s })), m.grey, { keepUV: true }));
  }
  root.position.y = -1.82;
  const group = new THREE.Group();
  // (turned about the middle of the piece, not the aircraft's)
  root.position.x = -X((from + to) / 2);
  group.add(root);
  return group;
}

// ---------------------------------------------------------------------------
// Scraps
// ---------------------------------------------------------------------------
/** Torn panels of skin and lengths of frame about the floor. */
function scraps(B, m) {
  for (let i = 0; i < 26; i++) {
    const h = (k) => Assets.hash(i, k, 77), x = -9 + h(1) * 19, z = -14 + h(2) * 12.5, s = 0.25 + h(3) * 0.7;
    if (Math.hypot(x - 1, z) < 3) continue;
    const geo = Assets.getGeo(`hangarScrap${i % 6}`, () => {
      const pts = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2, r = 0.45 + Assets.hash(i, k, 78) * 0.75; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.7); });
      return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.02, bevelEnabled: false }).rotateX(-Math.PI / 2);
    });
    B.vis(geo, i % 3 ? m.grey : m.white, x, 0.03 + h(4) * 0.1, z, { keepUV: true, sx: s, sz: s, ry: h(5) * 6, rx: (h(6) - 0.5) * 0.35, rz: (h(7) - 0.5) * 0.35 });
  }
  for (let i = 0; i < 9; i++) {
    const h = (k) => Assets.hash(i, k, 91);
    B.vis(Assets.boxGeo(1, 0.06, 0.06), m.primer, -8 + h(1) * 17, 0.06, -12.5 + h(2) * 8, { sx: 0.6 + h(3) * 1.5, ry: h(4) * 6, rz: h(5) * 0.12, ao: false });
  }
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
/** A texture with soot over it: blotches from noise, then streaks. amount: 0..1; burn: [x, half width] (0..1 across) blackest there; fx, fy: blotches across and down. */
function sooty(tex, amount, seed, burn = [], fx = 12, fy = 6) {
  const [w, h] = Assets.sizeOf(tex);
  return Assets.canvasTex(w, function* (ctx) {
    const soot = document.createElement('canvas'); soot.width = 256; soot.height = 128;
    const c = soot.getContext('2d'), img = c.createImageData(256, 128);
    for (let y = 0; y < 128; y++, yield) for (let x = 0; x < 256; x++) {
      const u = x / 256, v = y / 128, n = Assets.fbm(u * fx, v * fy, fx, seed, 5), fine = Assets.fbm(u * fx * 4, v * fy * 4, fx * 4, seed + 3, 3);
      const hot = burn.reduce((k, [b, r]) => Math.max(k, 1 - Math.abs(u - b) / r), 0);
      const a = Math.min(0.94, Math.max(0, (n - 0.5) * 3.2 + amount * 0.55 + hot * 1.0 + (fine - 0.5) * 0.7)), i = (y * 256 + x) * 4, rust = fine * 18;
      img.data.set([20 + rust, 17 + rust * 0.6, 15 + rust * 0.3, a * 255], i);
    }
    c.putImageData(img, 0, 0);
    ctx.drawImage(tex.image, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(soot, 0, 0, w, h);
  }, { height: h, clamp: true });
}

function burntMaterials() {
  const m = materials('works'), std = (o) => new THREE.MeshStandardMaterial(o), at = (d) => 1 - d / LEN;
  return {
    ...m,
    skin: std({ map: sooty(m.skin.map, 0.12, 41, [[at(12.4), 0.07], [at(30), 0.07]]), roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
    fin: std({ map: sooty(m.fin.map, 0.1, 43), roughness: 0.5, metalness: 0.1 }),
    nacelle: std({ map: sooty(m.nacelle.map, 0.2, 47, [[0.95, 0.35]], 3, 9), roughness: 0.5, metalness: 0.15 }),
    wing: std({ map: sooty(m.wing.map, 0.35, 53), roughness: 0.55, metalness: 0.3 }),
    grey: std({ color: 0x6d7073, roughness: 0.6, metalness: 0.35 }),
    white: std({ color: 0xa9a9a6, roughness: 0.55, metalness: 0.15 }),
    primer: std({ color: PRIMER, roughness: 0.7, metalness: 0.25 }),
    lining: std({ color: 0x5c6142, roughness: 0.85, metalness: 0.1, side: THREE.BackSide }),
    cabin: std({ color: 0x4a4c50, roughness: 0.9 })
  };
}
