/**
 * An Airbus A380 that ditched in the Tagus beside the bridge, up the river
 * from the deck (seen over the north railing, 150 m off and more). It broke
 * its back behind the wing: the front floats low, nose a little up, the wing
 * roots and inner engines awash; the tail lies twisted a few metres behind it,
 * the floors of both decks showing in the break. Slides and rafts by the doors
 * on the side facing the bridge, foam along the waterline.
 *
 * Built as a three.js group in aircraft coordinates (nose at x = 0, tail
 * toward +x, y up, port side +z), posed, then batched with B.group(). The
 * detail is in the textures: at this distance triangles would not show.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { stationAt, wingLoft } from '../../world/aircraft.js';
import { WATER_Y } from './geo.js';

const { hash, fbm } = Assets;
/** The fuselage: [x, half width, top, bottom] (the low nose, the tall forehead, the belly sweeping up to the tail cone). */
const SHAPE = [
  [0, 0.1, 4.75, 4.45], [0.15, 0.55, 5.2, 4.05], [0.45, 1.0, 5.65, 3.7], [1, 1.45, 6.25, 3.3], [1.8, 1.95, 6.95, 2.92], [2.6, 2.35, 7.5, 2.68], [3.4, 2.65, 8.0, 2.52], [4.4, 2.92, 8.55, 2.38],
  [5.6, 3.15, 9.1, 2.26], [7.2, 3.36, 9.7, 2.16], [9.2, 3.5, 10.18, 2.11], [11.5, 3.57, 10.45, 2.1], [14, 3.57, 10.5, 2.1], [32, 3.57, 10.5, 2.1], [48, 3.57, 10.5, 2.1], [53, 3.45, 10.5, 2.75],
  [58, 3.05, 10.35, 4.1], [63, 2.35, 10.15, 5.8], [68, 1.4, 9.9, 7.6], [71.5, 0.6, 9.55, 8.7], [72.7, 0.2, 9.4, 9.0]
];
const STATIONS = SHAPE.map(([x, w, t, b]) => [x, w, (t - b) / 2, (t + b) / 2]);
const LENGTH = 72.7, BREAK = 51;
/** Doors along the fuselage (x): the main deck's, the upper deck's. */
const DOORS = [10.5, 20.5, 31, 43.5, 56], UPPER = [16.5, 35, 48];
const SILL = 4.75, FLOOR2 = 7.35;

/** World placement (middle of the fuselage), heading (the nose points toward Lisbon), and how it floats. */
const POSE = { x: 95, z: -160, yaw: -0.3, sink: 4.4, pitch: 0.035, roll: -0.05 };
const BLUE = 0x24498c, both = (fn) => [1, -1].forEach(fn);

/** The angle from the crown at which the skin at x is at height y; and how far out it is there. */
const angleAt = (x, y) => { const [, hh, cy] = stationAt(STATIONS, x); return Math.acos(Math.max(-1, Math.min(1, (y - cy) / hh))); };
const surfaceZ = (x, y) => stationAt(STATIONS, x)[0] * Math.sin(angleAt(x, y));

/** The skin from x0 to x1, torn crooked at the end named by `torn` (0: whole, -1: at x0, 1: at x1). */
function hull(x0, x1, torn) {
  const SEG = 40, xs = [x0, ...SHAPE.map((p) => p[0]).filter((x) => x > x0 + 0.6 && x < x1 - 0.6), x1], pos = [], uv = [], idx = [];
  xs.forEach((x, i) => {
    const ragged = (torn < 0 && i === 0) || (torn > 0 && i === xs.length - 1);
    for (let j = 0; j <= SEG; j++) {
      const t = (j / SEG) * Math.PI * 2, at = ragged ? x + tear(j % SEG) : x, [hw, hh, cy] = stationAt(STATIONS, at), c = Math.cos(t);
      pos.push(at, cy + hh * c, hw * Math.sin(t) * (1 - 0.07 * Math.max(0, c) ** 1.5)); uv.push(at / LENGTH, 1 - j / SEG);
      if (i && j < SEG) { const b = i * (SEG + 1) + j, a = b - SEG - 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const tear = (j) => (hash(j, 5, 61) - 0.5) * 2.1 + Math.sin(j * 0.9) * 0.5;

export function a380(B, M) {
  const root = new THREE.Group();
  root.position.set(POSE.x, WATER_Y - POSE.sink, POSE.z); root.rotation.y = POSE.yaw;
  const tilt = new THREE.Group(); tilt.rotation.set(POSE.roll, 0, -POSE.pitch); root.add(tilt);
  const ac = new THREE.Group(); ac.position.x = -LENGTH / 2; tilt.add(ac);
  // The tail: hinged at the break, drifted back, twisted round and rolled the other way
  const tail = new THREE.Group(), tailIn = new THREE.Group();
  tail.position.set(BREAK + 3.4, 5.2, 1.4); tail.rotation.set(0.15, -0.2, 0.075, 'YZX'); tailIn.position.set(-BREAK, -6.1, 0);
  tail.add(tailIn); ac.add(tail);
  const add = (parent, geo, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    if (o.s) m.scale.set(...o.s);
    m.userData = { tint: o.tint, keepUV: o.keepUV };
    parent.add(m);
    return m;
  };
  const P = M.paint;

  // Fuselage in two, what shows in the break: the dark inside, both floors, hoops and hanging cables
  const body = new THREE.MeshStandardMaterial({ map: fuselageTex(), roughness: 0.42, metalness: 0.12, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  add(ac, hull(0, BREAK, 1), body, 0, 0, 0, { keepUV: true });
  add(tailIn, hull(BREAK, LENGTH, -1), body, 0, 0, 0, { keepUV: true });
  [[ac, -1], [tailIn, 1]].forEach(([part, dir]) => {
    const x = BREAK + dir * 1.9, [hw, hh, cy] = stationAt(STATIONS, x);
    add(part, Assets.cylGeo(1, 1, 0.1, 28), M.dark, x, cy, 0, { rz: Math.PI / 2, s: [hh * 0.985, 1, hw * 0.975] });
    [[SILL, 3.25], [FLOOR2, 3.0]].forEach(([y, w], k) => {
      add(part, Assets.boxGeo(3.2, 0.2, w * 2), P, BREAK + dir * (0.5 + k * 0.3), y - 0.1, 0, { tint: 0x9c988f });
      for (let i = 0; i < 4; i++) add(part, Assets.boxGeo(0.5, 1.0, 1.1), P, BREAK + dir * (0.9 + k * 0.3), y + 0.5, -2.1 + i * 1.4, { tint: [0x2d4f86, 0x35588f][i % 2] });
    });
    for (let i = 0; i < 9; i++) { const t = 0.3 + i * 0.68; add(part, Assets.boxGeo(0.9 + hash(i, dir + 2, 8) * 1.4, 0.07, 0.4), M.steel, BREAK - dir * 0.5, cy + hh * 0.97 * Math.cos(t), hw * 0.96 * Math.sin(t), { rx: t, rz: (hash(i, 3, 8) - 0.5) * 0.7, tint: 0xb9bcbd }); }
  });

  // Belly fairing: the bulge between the wing roots
  add(ac, Assets.sphGeo(1, 20, 12), P, 35.5, 3.5, 0, { s: [13.5, 2.3, 4.5], tint: 0xb9bcbe });

  // Wings: gulled, thick at the root, kinked at the inner engine
  const skin = wingMaterial(), SPAN = [
    { z: 2.8, le: 25.2, te: 46.8, y: 4.0, h: 3.2 }, { z: 8, le: 28.8, te: 46.2, y: 4.7, h: 2.6 }, { z: 14.5, le: 34.3, te: 46, y: 5.4, h: 1.9 },
    { z: 25, le: 41.2, te: 50.2, y: 6.6, h: 1.15 }, { z: 34, le: 47.2, te: 53.6, y: 7.4, h: 0.7 }, { z: 39.9, le: 51.2, te: 55.2, y: 7.8, h: 0.35 }
  ];
  const onWing = (z) => { let i = 0; while (i < SPAN.length - 2 && SPAN[i + 1].z < z) i++; const a = SPAN[i], b = SPAN[i + 1], t = (z - a.z) / (b.z - a.z), at = (k) => a[k] + (b[k] - a[k]) * t; return { le: at('le'), te: at('te'), y: at('y'), h: at('h') }; };
  const canoe = Assets.getGeo('a380Canoe', () => new THREE.SphereGeometry(1, 10, 7));
  both((side) => {
    add(ac, wingLoft(SPAN, { n: 10, side, uv: (x, y, z) => [(x - 24) / 34, z / 41] }), skin, 0, 0, 0, { keepUV: true });
    add(ac, Assets.getGeo('a380Fence', () => Assets.profileGeo('a380FenceP', [[-1.5, -0.2], [0.2, 1.3], [1.1, 1.35], [0.7, 0], [1.1, -1.35], [0.2, -1.1]], 0.12, 0.02)), P, 53.4, 7.85, side * 39.95, { ry: Math.PI / 2, tint: BLUE });
    [5.5, 9.5, 18, 24, 30.5].forEach((z, i) => { const w = onWing(z); add(ac, canoe, P, w.te - 0.7, w.y - 0.5, z * side, { s: [3.3 - i * 0.35, 0.5, 0.42], rz: -0.06, tint: 0xc6c9ca }); });
    // Spoilers left standing, flaps half out
    [[10.5, 0], [13.6, 1], [17, 0], [20, 1], [23, 0]].forEach(([z, k]) => { const w = onWing(z); add(ac, Assets.boxGeo(1.5, 0.08, 2.7), P, w.te - 3.2, w.y + w.h * 0.22 + 0.5, z * side, { rz: 0.75 - k * 0.2, ry: -side * 0.2, order: 'YXZ', tint: 0xd5d8da }); });
    [[7.8, 9.2, 0], [20, 9.6, 0.38], [29.2, 7.6, 0.4]].forEach(([z, len, sweep]) => { const w = onWing(z); add(ac, Assets.boxGeo(2.1, 0.16, len), P, w.te + 0.55, w.y - 0.5, z * side, { rz: -0.42, ry: -side * -sweep, order: 'YXZ', tint: 0xb3b8bb }); });
  });
  // Tailplane and fin, on the tail
  const FIN = [{ y: 9.6, le: 53.4, te: 71.0, z: 0, h: 0.9 }, { y: 11, le: 57.4, te: 71.2, z: 0, h: 1.25 }, { y: 17, le: 62, te: 71.9, z: 0, h: 0.95 }, { y: 23.4, le: 66.4, te: 72.7, z: 0, h: 0.5 }, { y: 24.2, le: 67.8, te: 72.7, z: 0, h: 0.2 }];
  add(tailIn, wingLoft(FIN, { n: 8, vertical: true, uv: (x, y) => [(x - 53) / 20, (y - 9.5) / 15] }), finMaterial(), 0, 0, 0, { keepUV: true });
  both((side) => add(tailIn, wingLoft([{ z: 0.9, le: 60.6, te: 70.2, y: 8.9, h: 1.2 }, { z: 14.6, le: 68.4, te: 72.6, y: 10.2, h: 0.4 }, { z: 15.2, le: 69.6, te: 72.7, y: 10.25, h: 0.15 }], { n: 7, side, uv: (x, y, z) => [0.3 + (x - 60) / 44, z / 41 + 0.5] }), skin, 0, 0, 0, { keepUV: true }));

  // Engines on their pylons, ahead of and under the wings: the inner ones awash, the outer ones clear to half their height
  const nacelle = B.aircraft.latheX([[1.5, 0.1], [1.7, 0.5], [1.79, 1.3], [1.76, 2.6], [1.5, 4.0], [1.28, 4.6], [1.0, 4.6], [0.86, 5.4], [0.5, 6.0], [0.42, 6.0], [0.01, 7.0]], 24, 1);
  const lip = B.aircraft.latheX([[1.36, 0.45], [1.4, 0.1], [1.5, 0], [1.62, 0.06], [1.73, 0.5]], 24, 1), spinner = B.aircraft.latheX([[0.01, -0.35], [0.28, -0.05], [0.45, 0.3]], 12, 1);
  const fan = fanMaterial(), disc = Assets.getGeo('a380Fan', () => new THREE.CircleGeometry(1.42, 24).rotateY(-Math.PI / 2));
  const pylon = Assets.getGeo('a380Pylon', () => Assets.profileGeo('a380PylonP', [[-1, 1.55], [1.4, 2.4], [4.0, 2.75], [8.2, 2.5], [6.6, 1.2], [3.6, 0.9], [0.4, 1.2]], 0.42, 0.08));
  [14.9, 25.7].forEach((z) => both((side) => {
    const w = onWing(z), x = w.le - 4.1, y = w.y - 2.25;
    add(ac, nacelle, P, x, y, z * side, { tint: BLUE }); add(ac, lip, M.steel, x - 0.02, y, z * side, { tint: 0xe9ecee });
    add(ac, disc, fan, x + 0.62, y, z * side, { keepUV: true }); add(ac, spinner, P, x + 0.5, y, z * side, { tint: 0xd8d4cc });
    add(ac, pylon, P, x + 1.2, y, z * side, { ry: Math.PI / 2, tint: 0xd2d5d7 });
  }));

  // Slides: two still at their doors down to the water, the others cut loose as rafts with their canopies up
  const slideTube = Assets.getGeo('a380Tube', () => new THREE.CylinderGeometry(0.3, 0.3, 1, 8).rotateX(Math.PI / 2)), yellow = { tint: 0xd9b23c };
  [DOORS[0], DOORS[3]].forEach((x) => {
    const z = surfaceZ(x, SILL), drop = 1.5, run = 5.4, len = Math.hypot(run, drop), rx = Math.atan2(drop, run);
    both((e) => add(ac, slideTube, M.fabric, x + e * 0.95, SILL + 0.05 - drop / 2, z + run / 2 - 0.1, { rx, s: [1, 1, len], ...yellow }));
    add(ac, Assets.boxGeo(1.8, 0.1, len), M.fabric, x, SILL - 0.05 - drop / 2, z + run / 2 - 0.1, { rx, tint: 0xa98a3a });
  });
  [[12, 11, 0.4], [21, 9, -0.2], [34, 25, 0.9], [58, 10, -0.5]].forEach(([x, off, ry]) => {
    const raft = new THREE.Group(); raft.position.set(x - LENGTH / 2, POSE.sink + 0.2, surfaceZ(Math.min(x, 48), 5) + off); raft.rotation.y = ry;
    both((e) => { add(raft, slideTube, M.fabric, e * 1.15, 0, 0, { s: [1.1, 1.1, 6], ...yellow }); add(raft, slideTube, M.fabric, 0, 0, e * 2.8, { ry: Math.PI / 2, s: [1.1, 1.1, 2.4], ...yellow }); });
    add(raft, Assets.boxGeo(2.1, 0.08, 5.6), M.fabric, 0, -0.05, 0, { tint: 0x8d7a34 });
    add(raft, Assets.getGeo('a380Canopy', () => new THREE.CylinderGeometry(1.15, 1.15, 3, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)), M.fabric, 0, 0.1, 0.6, { tint: 0xd8642c });
    root.add(raft);
  });

  B.group(root, { cast: false });

  // Foam on the water round it
  const foam = new THREE.Mesh(Assets.getGeo('a380Foam', () => new THREE.PlaneGeometry(FOAM, FOAM).rotateX(-Math.PI / 2)), foamMaterial());
  foam.position.set(POSE.x, WATER_Y + 0.05, POSE.z); foam.rotation.y = POSE.yaw;
  foam.updateMatrix(); foam.matrixAutoUpdate = false;
  B.mesh(foam);
}

const FOAM = 110;
/** Foam clinging to the waterline and trailing off in torn patches, in the aircraft's own plan (x along the hull). */
function foamMaterial() {
  const S = 512, box = (x, z, x0, x1, w) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, Math.abs(z) - w));
  const tex = Assets.canvasTex(S, function* (ctx) {
    const img = ctx.createImageData(S, S);
    for (let j = 0; j < S; j++, yield) for (let i = 0; i < S; i++) {
      const x = (i / S - 0.5) * FOAM, z = (j / S - 0.5) * FOAM, u = i / S, v = j / S;
      const lead = -11 + Math.abs(z) * 0.72;
      const d = Math.min(box(x, z, -33, 15, 3.3), box(x, z, 19, 33, 2.6), Math.abs(z) < 21 ? Math.max(0, lead - x, x - 10.5) : 99);
      const n = fbm(u * 18, v * 18, 18, 77, 5), wide = fbm(u * 5, v * 5, 5, 78, 4);
      const line = Math.max(0, 1 - d / 1.5), patch = Math.max(0, 1 - d / (6 + wide * 18)) * Math.min(1, Math.max(0, (n - 0.5) * 7)), o = (j * S + i) * 4;
      img.data[o] = 236; img.data[o + 1] = 242; img.data[o + 2] = 244; img.data[o + 3] = Math.min(1, line * (0.6 + n * 0.8) + patch) * 235;
    }
    ctx.putImageData(img, 0, 0);
  }, { clamp: true });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85, color: 0xdfe6ea });
}

/** White fuselage placed by height: window rows on both decks, doors, cockpit, lettering, the blue tail, soot by the break. */
function fuselageTex() {
  const W = 2048, H = 1024, px = (x) => (x / LENGTH) * W, ppm = W / LENGTH;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#e3e1dc'; ctx.fillRect(0, 0, W, H);
    both((side) => {
      const ty = (x, y) => { const t = angleAt(x, y); return ((side > 0 ? t : Math.PI * 2 - t) / (Math.PI * 2)) * H; };
      const poly = (pts) => { ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(px(x), ty(x, y))); ctx.closePath(); };
      const along = (x0, x1, y) => Array.from({ length: 25 }, (_, i) => [x0 + ((x1 - x0) * i) / 24, y]);
      // Grey belly with a thin line above it, the water's dirt over it
      ctx.fillStyle = '#9b9c9b'; poly([...along(1.2, 70, 3.9), [70, 2], [1.2, 2]]); ctx.fill();
      ctx.fillStyle = '#2c5596'; poly([...along(1.5, 58, 4.12), ...along(1.5, 58, 3.92).reverse()]); ctx.fill();
      ctx.fillStyle = 'rgba(86,80,66,0.35)'; poly([...along(1.2, 60, 4.7), ...along(1.2, 60, 3.4).reverse()]); ctx.fill();
      // The blue tail: two bands sweeping up and back
      ctx.fillStyle = '#6d9bd6'; poly([[53.5, 10.6], [55.5, 10.6], [63.2, 5.2], [61, 5.2]]); ctx.fill();
      ctx.fillStyle = '#24498c'; poly([[55.5, 10.6], [72.7, 10.6], [72.7, 8.6], [66, 6.2], [63.2, 5.2]]); ctx.fill();
      // Windows
      const pane = (x, y, w, h) => { const a = ty(x, y + h / 2), b = ty(x, y - h / 2); ctx.fillRect(px(x) - (w * ppm) / 2, Math.min(a, b), w * ppm, Math.abs(b - a)); };
      const rows = [[7.4, 59, 5.72, DOORS], [12.5, 52.5, 8.3, UPPER]];
      rows.forEach(([x0, x1, y, doors]) => { for (let x = x0; x < x1; x += 0.53) if (doors.every((d) => Math.abs(d - x) > 0.95)) { ctx.fillStyle = '#aeb0b0'; pane(x, y, 0.36, 0.56); ctx.fillStyle = hash(x * 10, y, 3) > 0.9 ? '#e8e4da' : '#1a1f26'; pane(x, y, 0.25, 0.4); } });
      // Doors: the ones facing the bridge open
      const door = (x, sill, open) => {
        const a = ty(x, sill + 1.95), b = ty(x, sill), w = 1.15 * ppm;
        ctx.lineWidth = 2; ctx.strokeStyle = '#5d6064'; ctx.strokeRect(px(x) - w / 2, Math.min(a, b), w, Math.abs(b - a));
        if (open) { ctx.fillStyle = '#0c0f12'; ctx.fillRect(px(x) - w / 2, Math.min(a, b), w, Math.abs(b - a)); } else { ctx.fillStyle = '#1a1f26'; pane(x, sill + 1.3, 0.25, 0.3); }
      };
      DOORS.forEach((x) => door(x, SILL, side > 0)); UPPER.forEach((x, i) => door(x, FLOOR2, side > 0 && i === 0));
      // Cockpit: six panes in a dark band, low between the decks
      ctx.fillStyle = '#39404a'; poly([[2.05, 6.42], [2.6, 7.42], [3.2, 7.62], [4.75, 7.5], [5.05, 6.85], [4.3, 6.5]]); ctx.fill();
      ctx.fillStyle = '#0d1116'; [[[2.2, 6.5], [2.66, 7.3], [3.15, 7.45], [3.0, 6.58]], [[3.1, 6.6], [3.27, 7.46], [3.95, 7.42], [3.88, 6.62]], [[4.0, 6.64], [4.08, 7.4], [4.62, 7.36], [4.85, 6.9], [4.3, 6.64]]].forEach((p) => { poly(p); ctx.fill(); });
      // Lettering over the forward windows, between the decks and the crown
      ctx.save(); ctx.translate(px(25), (ty(25, 9.35) + ty(25, 9.4)) / 2); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#22417c'; ctx.font = 'bold 50px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('AIRBUS  A380', 0, 0, 420); ctx.restore();
      ctx.save(); ctx.translate(px(52.3), ty(52.3, 7.1)); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#39404a'; ctx.font = 'bold 20px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CS-A25', 0, 0, 90); ctx.restore();
      // Skin joints and stringer lines
      ctx.strokeStyle = 'rgba(80,82,84,0.35)'; ctx.lineWidth = 1.5;
      for (let x = 4; x < 70; x += 3.1) { ctx.beginPath(); ctx.moveTo(px(x), ty(x, 10.4)); ctx.lineTo(px(x), ty(x, 2.6)); ctx.stroke(); }
      [6.75, 9.1].forEach((y) => { ctx.beginPath(); along(6, 60, y).forEach(([x, h]) => ctx.lineTo(px(x), ty(x, h))); ctx.stroke(); });
      for (let i = 0; i < 70; i++) { const x = 6 + hash(i, 1, side + 5) * 54, y = hash(i, 2, side + 5) > 0.5 ? 5.4 : 8; ctx.fillStyle = 'rgba(84,76,62,0.16)'; const a = ty(x, y), b = ty(x, y - 0.6 - hash(i, 3, 5) * 1.2); ctx.fillRect(px(x), Math.min(a, b), 3, Math.abs(b - a)); }
    });
    // Soot: thick round the break, thinner licks forward over the wing
    for (let i = 0; i < 60; i++) {
      const near = i < 38, x = px(near ? BREAK + (hash(i, 4, 2) - 0.5) * 9 : 24 + hash(i, 4, 2) * 26), y = hash(i, 5, 2) * H, r = (near ? 40 : 26) + hash(i, 7, 2) * 70;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r), k = near ? 0.4 : 0.2;
      g.addColorStop(0, `rgba(20,17,14,${k})`); g.addColorStop(1, 'rgba(26,22,18,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1.5, 0.8); ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
    }
  }, { height: H });
}

/** Wing skin in plan (u along the chord from x = 24 to 58, v along the span): slats, the box, flaps, ailerons, walkway lines, soot. */
function wingMaterial() {
  const tex = Assets.canvasTex(512, (ctx, w) => {
    const X = (x) => ((x - 24) / 34) * w, Y = (z) => w - (z / 41) * w;
    const LE = [[2.8, 25.2], [8, 28.8], [14.5, 34.3], [25, 41.2], [34, 47.2], [41, 52]], TE = [[2.8, 46.8], [8, 46.2], [14.5, 46], [25, 50.2], [34, 53.6], [41, 55.8]];
    const path = (line, d) => { ctx.beginPath(); line.forEach(([z, x]) => ctx.lineTo(X(x + d), Y(z))); };
    ctx.fillStyle = '#c3c7ca'; ctx.fillRect(0, 0, w, w);
    ctx.lineJoin = 'round';
    path(LE, 0); ctx.strokeStyle = '#eef1f3'; ctx.lineWidth = X(26.4) * 1.4; ctx.stroke();
    path(LE, 1.75); ctx.strokeStyle = '#565b60'; ctx.lineWidth = 2; ctx.stroke();
    path(TE, -1.5); ctx.strokeStyle = '#a3a9ad'; ctx.lineWidth = X(27); ctx.stroke();
    path(TE, -3.1); ctx.strokeStyle = '#4a4f54'; ctx.lineWidth = 2.5; ctx.stroke();
    path(TE, -5.2); ctx.strokeStyle = 'rgba(70,74,78,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(62,66,70,0.45)';
    for (let z = 4; z < 40; z += 2.6) ctx.fillRect(0, Y(z), w, 1.2);
    [12.4, 25, 32].forEach((z) => ctx.fillRect(0, Y(z), w, 3));
    for (let i = 0; i < 34; i++) {
      const x = X(34 + hash(i, 1, 15) * 18), y = Y(2 + hash(i, 2, 15) * 26), r = 14 + hash(i, 3, 15) * 46, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(32,28,24,0.26)'); g.addColorStop(1, 'rgba(32,28,24,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { clamp: true });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide, envMapIntensity: 0.6 });
}

/** Fin in plan: blue with two lighter sweeps, the rudder's gap and joints, soot low down. */
function finMaterial() {
  const tex = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#24498c'; ctx.fillRect(0, 0, w, w);
    [['#6d9bd6', 0.5, 0.1], ['#dfe6ee', 0.64, 0.035]].forEach(([c, at, t]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, w * (at + 0.36)); ctx.quadraticCurveTo(w * 0.55, w * (at + 0.2), w, w * (at - 0.25)); ctx.lineTo(w, w * (at - 0.25 + t)); ctx.quadraticCurveTo(w * 0.55, w * (at + 0.2 + t), 0, w * (at + 0.36 + t)); ctx.fill(); });
    ctx.strokeStyle = 'rgba(8,16,36,0.75)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(w * 0.7, w); ctx.lineTo(w * 0.87, 0); ctx.stroke();
    ctx.lineWidth = 1; [0.2, 0.42, 0.62, 0.82].forEach((v) => { ctx.beginPath(); ctx.moveTo(0, w * v); ctx.lineTo(w, w * v); ctx.stroke(); });
    const g = ctx.createLinearGradient(0, w, 0, w * 0.7); g.addColorStop(0, 'rgba(14,12,10,0.6)'); g.addColorStop(1, 'rgba(14,12,10,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { clamp: true });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide, envMapIntensity: 0.6 });
}

/** The fan seen down the intake: dark blades. */
function fanMaterial() {
  const tex = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#15181b'; ctx.fillRect(0, 0, w, w); ctx.translate(w / 2, w / 2);
    for (let i = 0; i < 24; i++) { ctx.rotate(Math.PI / 12); ctx.fillStyle = '#565c62'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.quadraticCurveTo(w * 0.28, -3, w * 0.5, 5); ctx.lineTo(w * 0.5, 9); ctx.quadraticCurveTo(w * 0.28, 2, 8, 2); ctx.fill(); }
  }, { clamp: true });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.3 });
}
