/**
 * An Airbus A380 that ditched in the Tagus beside the bridge, up the river
 * from the deck (seen over the north railing): double-deck fuselage, swept
 * wings with wingtip fences, four engines, the fin. It floats low, nose a
 * little up, the wing roots awash and the engines under water; the escape
 * slides float as rafts by the doors on the side facing the bridge, and a
 * ring of foam spreads round it.
 *
 * Built as a three.js group in aircraft coordinates (nose at x = 0, tail
 * toward +x, y up, port side +z), posed, then batched with B.group().
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { WATER_Y } from './geo.js';

/** Fuselage stations: [x, half width, half height, centre height]. */
const STATIONS = [
  [0, 0.05, 0.05, 4.9], [0.5, 1.15, 1.35, 5.0], [1.5, 2.0, 2.35, 5.35], [3, 2.75, 3.15, 5.75], [5, 3.25, 3.75, 6.05],
  [8, 3.52, 4.12, 6.25], [11, 3.57, 4.2, 6.3], [48, 3.57, 4.2, 6.3], [53, 3.4, 4.0, 6.45], [58, 2.95, 3.4, 6.85],
  [63, 2.25, 2.55, 7.45], [68, 1.35, 1.5, 8.2], [71.5, 0.6, 0.62, 8.75], [72.7, 0.3, 0.3, 8.9]
];
const LENGTH = 72.7;

/** World placement (middle of the fuselage), heading (the nose points toward Lisbon), and how it floats. */
const POSE = { x: 95, z: -160, yaw: -0.3, sink: 4.4, pitch: 0.035, roll: -0.05 };

export function a380(B, M) {
  const root = new THREE.Group();
  root.position.set(POSE.x, WATER_Y - POSE.sink, POSE.z); root.rotation.y = POSE.yaw;
  const tilt = new THREE.Group(); tilt.rotation.set(POSE.roll, 0, -POSE.pitch); root.add(tilt);
  const ac = new THREE.Group(); ac.position.x = -LENGTH / 2; tilt.add(ac);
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

  // Engines: nacelle, intake, pylon (mostly under water)
  const nacelle = B.aircraft.latheX([[1.45, 0], [1.72, 0.25], [1.82, 1.2], [1.78, 3.2], [1.5, 5.0], [1.05, 6.3], [0.7, 7.0], [0.01, 7.6]], 20, 1);
  [[29, 2.85, 14.6], [36, 4.05, 25.8]].forEach(([x, y, z]) => [1, -1].forEach((side) => {
    add(ac, nacelle, M.paint, x, y, z * side, { tint: 0xb3afa8 });
    add(ac, Assets.cylGeo(1.45, 1.45, 0.1, 20), M.dark, x + 0.35, y, z * side, { rz: Math.PI / 2 });
    add(ac, Assets.boxGeo(6.5, 1.6, 0.5), M.paint, x + 4.8, y + 2.0, z * side, { tint: 0xc9c6c0 });
  }));

  // Escape slides, cut loose and floating as rafts by the port doors (on the water, not pitched)
  [[11, 6], [20, 7], [55.5, 6.5], [30, 9]].forEach(([x, off], k) => {
    const raft = new THREE.Group();
    raft.position.set(x - LENGTH / 2, POSE.sink + 0.25, surfaceZ(x, 4.75) + off);
    raft.rotation.y = (Assets.hash(k, 1, 9) - 0.5) * 0.8;
    add(raft, Assets.chamferBox(2.6, 0.5, 6.5, 0.2), M.fabric, 0, 0, 0, { tint: 0xc8a83c });
    add(raft, Assets.boxGeo(2.2, 0.06, 6.0), M.fabric, 0, 0.26, 0, { tint: 0x8d7a34 });
    root.add(raft);
  });

  B.group(root, { cast: false });

  // A ring of foam on the water round the hull
  const foam = new THREE.Mesh(Assets.getGeo('a380Foam', () => new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2)), foamMaterial());
  foam.position.set(POSE.x, WATER_Y + 0.05, POSE.z); foam.rotation.y = POSE.yaw;
  foam.updateMatrix(); foam.matrixAutoUpdate = false;
  B.mesh(foam);
}

/** Soft white foam: an elongated ring with streaks, transparent at the edges. */
function foamMaterial() {
  const S = 512;
  const tex = Assets.canvasTex(S, (ctx) => {
    ctx.clearRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const a = Assets.hash(i, 1, 77) * Math.PI * 2, r = 0.22 + Assets.hash(i, 2, 77) * 0.24;
      const x = S / 2 + Math.cos(a) * r * S * 0.95, y = S / 2 + Math.sin(a) * r * S * 0.45, rr = 6 + Assets.hash(i, 3, 77) * 22;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(240,244,246,0.5)'); g.addColorStop(1, 'rgba(240,244,246,0)');
      ctx.fillStyle = g; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }, { clamp: true });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 });
}

/** Half width of the fuselage at station x and height y (where a door sill meets the skin). */
function surfaceZ(x, y) {
  const i = Math.max(0, STATIONS.findIndex(([sx]) => sx > x) - 1), a = STATIONS[i], b = STATIONS[i + 1], t = (x - a[0]) / (b[0] - a[0]);
  const hw = a[1] + (b[1] - a[1]) * t, hh = a[2] + (b[2] - a[2]) * t, cy = a[3] + (b[3] - a[3]) * t;
  return hw * Math.sqrt(Math.max(0, 1 - ((y - cy) / hh) ** 2));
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
    for (let i = 0; i < 9; i++) {
      const x = (0.35 + Assets.hash(i, 4, 2) * 0.6) * W, y = (Assets.hash(i, 5, 2) < 0.7 ? 0.15 + Assets.hash(i, 6, 2) * 0.25 : 0.55 + Assets.hash(i, 6, 2) * 0.3) * H;
      const r = 30 + Assets.hash(i, 7, 2) * 110, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(14,12,10,0.55)'); g.addColorStop(0.5, 'rgba(30,24,18,0.25)'); g.addColorStop(1, 'rgba(30,24,18,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { height: H });
}

/** Fin: dark blue with a lighter band and the type number, faded and sooty. */
function finMaterial() {
  const tex = Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = '#1d3f80'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#5b8fd0'; ctx.fillRect(0, w * 0.7, w, w * 0.06);
    ctx.fillStyle = '#d8d4cc'; ctx.font = 'bold 64px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('A380', w * 0.22, w * 0.45); ctx.fillText('A380', w * 0.78, w * 0.45);
    for (let i = 0; i < 10; i++) {
      const x = Assets.hash(i, 1, 9) * w, y = Assets.hash(i, 2, 9) * w, r = 20 + Assets.hash(i, 3, 9) * 60, g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(10,10,10,0.3)'); g.addColorStop(1, 'rgba(10,10,10,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
}
