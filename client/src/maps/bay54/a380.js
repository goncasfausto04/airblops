/**
 * Derelict Airbus A380 on the apron north of the map. Double-deck fuselage,
 * swept wings with wingtip fences, four engines, body and wing landing gear.
 * Its nose gear has collapsed, so it kneels nose-down on the concrete; the
 * escape slides hang from the doors on the side facing the map, and the
 * outboard engine on that side has torn off and lies under the wing.
 *
 * Built as a three.js group in aircraft coordinates (nose at x = 0, tail
 * toward +x, y up, port side +z), posed, then batched with B.group().
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** Fuselage stations: [x, half width, half height, centre height]. */
const STATIONS = [
  [0, 0.05, 0.05, 4.9], [0.5, 1.15, 1.35, 5.0], [1.5, 2.0, 2.35, 5.35], [3, 2.75, 3.15, 5.75], [5, 3.25, 3.75, 6.05],
  [8, 3.52, 4.12, 6.25], [11, 3.57, 4.2, 6.3], [48, 3.57, 4.2, 6.3], [53, 3.4, 4.0, 6.45], [58, 2.95, 3.4, 6.85],
  [63, 2.25, 2.55, 7.45], [68, 1.35, 1.5, 8.2], [71.5, 0.6, 0.62, 8.75], [72.7, 0.3, 0.3, 8.9]
];
const LENGTH = 72.7;
const GEAR_X = 39.9;                       // main-gear contact line: the pivot of the kneeling pose
const WHEEL_R = 0.7;

/** World placement: main-gear centre and heading (the nose points west-south-west). */
const POSE = { x: 16, z: -93, yaw: 0.42 };

export function a380(B, M) {
  const pitch = kneelAngle();
  const lift = (x) => -(x - GEAR_X) * Math.tan(pitch);   // body-space height of the ground at station x
  const root = new THREE.Group();
  root.position.set(POSE.x, 0, POSE.z); root.rotation.y = POSE.yaw;
  const pivot = new THREE.Group(); pivot.rotation.z = pitch; root.add(pivot);
  const ac = new THREE.Group(); ac.position.x = -GEAR_X; pivot.add(ac);
  const add = (parent, geo, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    if (o.s) m.scale.set(...o.s);
    m.userData = { tint: o.tint, keepUV: o.keepUV };
    parent.add(m);
    return m;
  };

  // Fuselage
  add(ac, loft(STATIONS, 40), new THREE.MeshStandardMaterial({ map: fuselageTex(), roughness: 0.5, metalness: 0.15 }), 0, 0, 0, { keepUV: true });

  // Wings (port and starboard), tailplane and fin
  const wing = [
    [{ le: 26, te: 46, z: 3.3, y: 4.4, h: 4.2 }, { le: 35.5, te: 45, z: 14.5, y: 5.5, h: 2.4 }],
    [{ le: 35.5, te: 45, z: 14.5, y: 5.5, h: 2.4 }, { le: 50.5, te: 54.5, z: 39.8, y: 7.9, h: 0.7 }],
    [{ le: 61, te: 70, z: 0.8, y: 8.9, h: 1.4 }, { le: 68.5, te: 72.3, z: 15.2, y: 10.0, h: 0.35 }]
  ];
  [1, -1].forEach((side) => wing.forEach(([r, t]) => add(ac, B.aircraft.airfoilLoft({ ...r, z: r.z * side }, { ...t, z: t.z * side }, 12), M.wing, 0, 0, 0)));
  add(ac, B.aircraft.airfoilLoft({ le: 56, te: 71.8, y: 9.1, z: 0, h: 1.5 }, { le: 67.5, te: 73.6, y: 24.0, z: 0, h: 0.45 }, 12, true), finMaterial(), 0, 0, 0);
  [1, -1].forEach((side) => add(ac, Assets.boxGeo(2.6, 3.4, 0.15), M.wing, 52.2, 8.6, 39.75 * side, { rz: -0.35 }));

  // Engines: nacelle, intake, pylon. The port outboard one is gone; only its pylon stub is left.
  const nacelle = B.aircraft.latheX([[1.45, 0], [1.72, 0.25], [1.82, 1.2], [1.78, 3.2], [1.5, 5.0], [1.05, 6.3], [0.7, 7.0], [0.01, 7.6]], 20, 1);
  const engines = [[29, 2.85, 14.6], [36, 4.05, 25.8]];
  [1, -1].forEach((side) => engines.forEach(([x, y, z], k) => {
    const pylonTop = k ? 6.2 : 5.0;
    if (side === 1 && k === 1) {
      add(ac, Assets.boxGeo(3.5, 0.9, 0.5), M.paint, x + 5.5, pylonTop - 0.3, z, { tint: 0x3a3632 });
      return;
    }
    add(ac, nacelle, M.paint, x, y, z * side, { tint: 0xb3afa8 });
    add(ac, Assets.cylGeo(1.45, 1.45, 0.1, 20), M.dark, x + 0.35, y, z * side, { rz: Math.PI / 2 });
    add(ac, Assets.boxGeo(6.5, pylonTop - y - 1.6, 0.5), M.paint, x + 4.8, (pylonTop + y + 1.6) / 2, z * side, { tint: 0xc9c6c0 });
  }));

  // Main landing gear: wing gear (4 wheels) and body gear (6 wheels), wheels resting on the ground
  const gear = (x, z, axles) => {
    const top = Math.abs(z) > 4 ? 4.6 : 3.2;
    add(ac, Assets.cylGeo(0.32, 0.32, top - lift(x) - WHEEL_R, 10), M.steel, x, (top + lift(x) + WHEEL_R) / 2, z, { tint: 0x6b6f73 });
    add(ac, Assets.boxGeo(axles * 1.3, 0.3, 0.3), M.steel, x, lift(x) + WHEEL_R, z, { tint: 0x55595d });
    for (let a = 0; a < axles; a++) {
      const ax = x + (a - (axles - 1) / 2) * 1.3;
      [-0.62, 0.62].forEach((dz) => add(ac, Assets.cylGeo(WHEEL_R, WHEEL_R, 0.5, 14), M.rubber, ax, lift(ax) + WHEEL_R, z + dz, { rx: Math.PI / 2 }));
    }
  };
  [1, -1].forEach((side) => { gear(38.3, 6.0 * side, 2); gear(41.6, 2.1 * side, 3); });

  // Escape slides hanging from the port doors to the ground
  [[11, 4.75, 8], [20, 4.75, 8], [55.5, 4.95, 8], [18, 7.75, 12.5]].forEach(([x, sill, run]) => {
    const z0 = surfaceZ(x, sill) + 0.05, z1 = z0 + run, y1 = lift(x) + 0.2, len = Math.hypot(run, sill - y1), rx = Math.atan2(sill - y1, run);
    add(ac, Assets.boxGeo(1.7, 0.18, len), M.fabric, x, (sill + y1) / 2, (z0 + z1) / 2, { rx, tint: 0xa8913c });
    [-0.85, 0.85].forEach((dx) => add(ac, Assets.boxGeo(0.32, 0.42, len), M.fabric, x + dx, (sill + y1) / 2 + 0.12, (z0 + z1) / 2, { rx, tint: 0xb59c42 }));
  });

  // On the ground (not pitched): the torn-off engine and a few pieces of debris
  add(root, nacelle, M.paint, -6, 1.82, 25, { ry: 0.7, tint: 0x6d6862 });
  add(root, Assets.cylGeo(1.45, 1.45, 0.1, 20), M.dark, -6 + Math.cos(0.7) * 0.35, 1.82, 25 - Math.sin(0.7) * 0.35, { ry: 0.7, rz: Math.PI / 2, order: 'YXZ' });
  add(root, Assets.boxGeo(3.4, 0.4, 2.2), M.wing, -1, 0.2, 19, { ry: 0.4 });
  add(root, Assets.boxGeo(1.6, 0.3, 1.1), M.paint, 3, 0.15, 28, { ry: 1.1, tint: 0x3a3632 });

  // Soft ground shadow (it stands outside the sun's shadow map), offset away from the sun
  const shadow = new THREE.Mesh(Assets.getGeo('a380Shadow', () => new THREE.PlaneGeometry(80, 84).rotateX(-Math.PI / 2)), shadowMaterial());
  shadow.position.set(38 - GEAR_X - 1.0, 0.02, -2.8);
  root.add(shadow);

  B.group(root, { cast: false });
  const toWorld = (lx, lz) => [POSE.x + lx * Math.cos(POSE.yaw) + lz * Math.sin(POSE.yaw), POSE.z - lx * Math.sin(POSE.yaw) + lz * Math.cos(POSE.yaw)];
  [[-8, 14, 16], [12, 6, 12], [-30, 4, 10]].forEach(([lx, lz, size], i) => { const [x, z] = toWorld(lx, lz); B.props.scorch(x, z, size, i); });
}

/** Blurred top-down silhouette (fuselage, wings, tailplane) used as a contact shadow. */
function shadowMaterial() {
  const S = 512, px = (x) => ((x + 2) / 80) * S, pz = (z) => ((z + 42) / 84) * S;
  const tex = Assets.canvasTex(S, (ctx) => {
    ctx.clearRect(0, 0, S, S);
    ctx.filter = 'blur(7px)';
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.beginPath(); ctx.ellipse(px(36), pz(0), px(36) - px(0), pz(4.2) - pz(0), 0, 0, Math.PI * 2); ctx.fill();
    [1, -1].forEach((s) => {
      ctx.beginPath();
      [[26, 3], [35.5, 14.5], [50.5, 39.8], [54.5, 39.8], [45, 14.5], [46, 3]].forEach(([x, z]) => ctx.lineTo(px(x), pz(z * s)));
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      [[61, 1], [68.5, 15.2], [72.3, 15.2], [70, 1]].forEach(([x, z]) => ctx.lineTo(px(x), pz(z * s)));
      ctx.closePath(); ctx.fill();
    });
  }, { clamp: true });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/** Half width of the fuselage at station x and height y (where a door sill meets the skin). */
function surfaceZ(x, y) {
  const i = Math.max(0, STATIONS.findIndex(([sx]) => sx > x) - 1), a = STATIONS[i], b = STATIONS[i + 1], t = (x - a[0]) / (b[0] - a[0]);
  const hw = a[1] + (b[1] - a[1]) * t, hh = a[2] + (b[2] - a[2]) * t, cy = a[3] + (b[3] - a[3]) * t;
  return hw * Math.sqrt(Math.max(0, 1 - ((y - cy) / hh) ** 2));
}

/** Nose-down angle that puts the lowest point of the forward fuselage just into the ground. */
function kneelAngle() {
  const bottom = (a) => Math.min(...STATIONS.filter(([x]) => x < 12).map(([x, , hh, cy]) => (x - GEAR_X) * Math.sin(a) + (cy - hh) * Math.cos(a)));
  let lo = 0, hi = 0.2;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (bottom(mid) > -0.15) lo = mid; else hi = mid; }
  return lo;
}

/** Elliptical fuselage loft through the stations (u along the length, v around from the crown). */
function loft(stations, seg) {
  const pos = [], uv = [], idx = [], row = seg + 1;
  stations.forEach(([x, hw, hh, cy]) => {
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      pos.push(x, cy + hh * Math.cos(t), hw * Math.sin(t));
      uv.push(x / LENGTH, 1 - j / seg);
    }
  });
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < seg; j++) { const a = i * row + j, b = a + row; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Weathered white fuselage: window rows on both decks, doors, cockpit, lettering, soot. */
function fuselageTex() {
  const W = 2048, H = 512, px = (x) => (x / LENGTH) * W, py = (t) => (t / (Math.PI * 2)) * H;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#cfcbc3'; ctx.fillRect(0, 0, W, H);
    const belly = ctx.createLinearGradient(0, py(Math.PI - 1.0), 0, py(Math.PI + 1.0));
    belly.addColorStop(0, 'rgba(120,116,108,0)'); belly.addColorStop(0.3, '#7e7a72'); belly.addColorStop(0.7, '#7e7a72'); belly.addColorStop(1, 'rgba(120,116,108,0)');
    ctx.fillStyle = belly; ctx.fillRect(0, py(Math.PI - 1.0), W, py(2.0));
    // Both sides: t is the angle from the crown, mirrored for the starboard side
    [1, -1].forEach((side) => {
      const ty = (t) => py(side > 0 ? t : Math.PI * 2 - t);
      ctx.fillStyle = '#1d2228';
      for (let x = 8; x < 57; x += 0.53) {
        ctx.fillRect(px(x), ty(1.70) - 4, 5, 8);
        if (x > 9.5 && x < 54) ctx.fillRect(px(x), ty(1.0) - 4, 5, 8);
      }
      ctx.strokeStyle = '#5d5a55'; ctx.lineWidth = 3;
      [11, 20, 31, 44, 55.5].forEach((x) => ctx.strokeRect(px(x) - 16, ty(1.95) - 20, 32, 40));
      [18, 37, 53].forEach((x) => ctx.strokeRect(px(x) - 16, ty(1.2) - 18, 32, 36));
      ctx.fillStyle = '#15191e';
      ctx.beginPath(); ctx.moveTo(px(2.4), ty(1.05)); ctx.lineTo(px(4.6), ty(0.95)); ctx.lineTo(px(4.6), ty(1.3)); ctx.lineTo(px(2.6), ty(1.35)); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(px(24), ty(0.55)); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#1e2f55'; ctx.font = 'bold 34px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AIRBUS  A380', 0, 0); ctx.restore();
    });
    // Grime runs under the windows, soot and burns (heaviest on the aft port side)
    for (let i = 0; i < 300; i++) {
      const x = Assets.hash(i, 1, 2) * W, y = Assets.hash(i, 2, 2) * H;
      ctx.fillStyle = 'rgba(70,62,52,0.10)'; ctx.fillRect(x, y, 3, 20 + Assets.hash(i, 3, 2) * 40);
    }
    for (let i = 0; i < 18; i++) {
      const x = (0.35 + Assets.hash(i, 4, 2) * 0.6) * W, y = (Assets.hash(i, 5, 2) < 0.7 ? 0.15 + Assets.hash(i, 6, 2) * 0.25 : 0.55 + Assets.hash(i, 6, 2) * 0.3) * H;
      const r = 30 + Assets.hash(i, 7, 2) * 110, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(14,12,10,0.85)'); g.addColorStop(0.5, 'rgba(30,24,18,0.45)'); g.addColorStop(1, 'rgba(30,24,18,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { height: H });
}

/** Fin: dark blue with a lighter band and the type number, faded and sooty. */
function finMaterial() {
  const tex = Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = '#1b2a4a'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#4b6c9a'; ctx.fillRect(0, w * 0.7, w, w * 0.06);
    ctx.fillStyle = '#d8d4cc'; ctx.font = 'bold 64px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('A380', w * 0.22, w * 0.45); ctx.fillText('A380', w * 0.78, w * 0.45);
    for (let i = 0; i < 10; i++) {
      const x = Assets.hash(i, 1, 9) * w, y = Assets.hash(i, 2, 9) * w, r = 20 + Assets.hash(i, 3, 9) * 60, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(10,10,10,0.6)'); g.addColorStop(1, 'rgba(10,10,10,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
}
