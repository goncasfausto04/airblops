/**
 * The airlift's transport aircraft: a grey military freighter of our own design (high wing, four eight-bladed
 * turboprops, a T-tail, the cargo ramp down), seen from behind the edge walls. Looks only: no shadow, no collider.
 *
 * A three.js group: nose toward +X, wheels on y = 0, 40 m long, 38 m across, the fin's tip at 13.4 m. Only its
 * skin has a texture of its own (drawn in metres on the hull's loft); the rest is the vehicle kit's paint.
 *
 * API: transport(number) (the number on its nose), TRANSPORT (its half length, half span)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, latheX, wingLoft } from '../../world/aircraft.js';
import { kitMats } from '../../world/vehicle-kit.js';

export const TRANSPORT = { half: 20.2, span: 19 };
const GREY = 0x7f868c, LIGHT = 0x8f969b, DARK = 0x3a3f44, BLACK = 0x16181b, STEEL = 0x9aa0a5;
const geo = (key, make) => Assets.getGeo(`mil${key}`, make);

/** [x, half width, crown, keel], tail to nose: level under the hold, swept up behind the ramp's hinge. */
const HULL = [
  [-20, 0.2, 6.05, 5.65], [-19.2, 0.6, 6.3, 5.1], [-17, 1.2, 6.5, 4.25], [-14.5, 1.85, 6.6, 3.2], [-12, 2.35, 6.65, 2.1],
  [-9.8, 2.62, 6.65, 1.3], [-8, 2.7, 6.65, 1.02], [0, 2.7, 6.65, 1], [9.5, 2.7, 6.65, 1], [12, 2.66, 6.56, 1], [14, 2.52, 6.28, 1.06],
  [15.4, 2.3, 5.86, 1.16], [16.6, 2.0, 5.26, 1.34], [17.8, 1.62, 4.62, 1.62], [18.8, 1.2, 4.12, 1.94], [19.5, 0.76, 3.72, 2.3], [19.9, 0.36, 3.4, 2.62], [20, 0.06, 3.1, 2.98]
];
const STATIONS = HULL.map(([x, w, top, keel]) => [x, w, (top - keel) / 2, (top + keel) / 2]);

// ---------------------------------------------------------------------------
// The flight deck's windows: a level band round the nose, between two heights, parted by upright pillars
// ---------------------------------------------------------------------------
const SILL = 4.62, HEAD = 5.4, EYE = 13.9;
/** Each pane from one bearing to the next: degrees from straight ahead, seen from the pilots' place (x EYE). */
const PANES = [[1.6, 25], [28, 50], [53, 72], [75, 91]];
/** The hull's [x, degrees from the crown] at a height and a bearing. */
function onHull(y, bearing) {
  let lo = 12, hi = 20, t = 0;
  for (let k = 0; k < 40; k++) {
    const x = (lo + hi) / 2, i = STATIONS.findIndex((q) => q[0] >= x), a = STATIONS[i - 1], b = STATIONS[i], u = (x - a[0]) / (b[0] - a[0]);
    const [w, h, cy] = [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * u), up = (y - cy) / h;
    if (up >= 1) { hi = x; t = 0; continue; }                // (ahead of where the crown falls through this height)
    t = Math.acos(up);
    if (Math.atan2(w * Math.sin(t), x - EYE) * 180 / Math.PI > bearing) lo = x; else hi = x;
  }
  return [(lo + hi) / 2, t * 180 / Math.PI];
}
/** A pane's outline on the hull, in small steps so that its edges follow the curve. */
function paneEdge([a, b]) {
  const n = 10, steps = Array.from({ length: n + 1 }, (_, i) => i / n), mix = (p, q, k) => p + (q - p) * k;
  return [...steps.map((k) => onHull(SILL, mix(a, b, k))), ...steps.map((k) => onHull(mix(SILL, HEAD, k), b)),
    ...steps.map((k) => onHull(HEAD, mix(b, a, k))), ...steps.map((k) => onHull(mix(HEAD, SILL, k), a))];
}

// ---------------------------------------------------------------------------
// Skin
// ---------------------------------------------------------------------------
const W = 2048, H = 1024;
const skins = new Map();
/** The hull's paint: u along it (tail to nose), v round it from the crown, the +Z side in the upper half. */
function skin(number) {
  if (skins.has(number)) return skins.get(number);
  const map = Assets.canvasTex(W, (ctx) => {
    const X = (x) => (x + 20) / 40 * W, R = (t) => t / 360 * H;   // x in metres, t in degrees from the crown
    ctx.fillStyle = '#7f868c'; ctx.fillRect(0, 0, W, H);
    const belly = ctx.createLinearGradient(0, R(95), 0, R(265));
    belly.addColorStop(0, 'rgba(160,167,172,0)'); belly.addColorStop(0.25, 'rgba(160,167,172,0.5)'); belly.addColorStop(0.75, 'rgba(160,167,172,0.5)'); belly.addColorStop(1, 'rgba(160,167,172,0)');
    ctx.fillStyle = belly; ctx.fillRect(0, R(95), W, R(170));
    // Weathering, then the frames and stringers
    for (let i = 0; i < 260; i++) {
      const h = (k) => Assets.hash(i, k, 21);
      ctx.fillStyle = `rgba(${h(1) > 0.5 ? '40,44,48' : '190,196,200'},${0.02 + h(2) * 0.045})`;
      ctx.fillRect(h(3) * W, h(4) * H, 30 + h(5) * 190, 4 + h(6) * 26);
    }
    ctx.strokeStyle = 'rgba(44,49,54,0.5)'; ctx.lineWidth = 2;
    for (let x = -18; x < 19; x += 2.2) { ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); ctx.stroke(); }
    [28, 62, 92, 122, 150].forEach((t) => [t, 360 - t].forEach((a) => { ctx.beginPath(); ctx.moveTo(X(-19), R(a)); ctx.lineTo(X(17), R(a)); ctx.stroke(); }));
    // The hold, open under the tail: the ramp hangs from its front edge
    ctx.fillStyle = '#101214'; ctx.fillRect(X(-15.4), R(146), X(-9.2) - X(-15.4), R(68));
    ctx.fillStyle = '#c9a05a'; [156, 204].forEach((t) => ctx.fillRect(X(-15), R(t) - 2, X(-9.6) - X(-15), 4));   // (its lights, along the floor)
    // The flight deck's windows, both sides
    [1, -1].forEach((s) => PANES.forEach((pane) => {
      ctx.beginPath();
      paneEdge(pane).forEach(([x, t]) => ctx.lineTo(X(x), R(s > 0 ? t : 360 - t)));
      ctx.closePath(); ctx.lineJoin = 'round';
      ctx.strokeStyle = '#5d646a'; ctx.lineWidth = 9; ctx.stroke();
      ctx.fillStyle = '#11161b'; ctx.strokeStyle = '#11161b'; ctx.lineWidth = 3; ctx.fill(); ctx.stroke();
    }));
    // Each side drawn upright: the far one (-Z) turned half round, so that nothing is mirrored
    [1, -1].forEach((s) => {
      const at = (x, t, draw) => { ctx.save(); ctx.translate(X(x), R(s > 0 ? t : 360 - t)); if (s < 0) ctx.rotate(Math.PI); draw(); ctx.restore(); };
      const rect = (x, t, w, h, style) => at(x, t, () => { ctx.fillStyle = style; ctx.fillRect(-w / 2, -h / 2, w, h); });
      const outline = (x, t, w, h) => at(x, t, () => { ctx.strokeStyle = 'rgba(28,31,35,0.85)'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h); });
      // Crew door, paratroop door, round windows
      outline(13, 100, 52, 150); outline(-7.6, 96, 58, 160); rect(-7.6, 84, 16, 24, '#14181c');
      [9, 5.5, -3.5].forEach((x) => at(x, 80, () => { ctx.fillStyle = '#14181c'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill(); ctx.strokeStyle = '#a5abb0'; ctx.lineWidth = 3; ctx.stroke(); }));
      // Lettering: the air force's name, the number, the roundel in low-visibility grey, the propellers' warning line
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      at(3.2, 62, () => { ctx.fillStyle = '#3d4348'; ctx.font = '700 58px Arial, sans-serif'; ctx.fillText('FORÇA AÉREA', 0, 0, 470); });
      at(11.3, 64, () => { ctx.fillStyle = '#3d4348'; ctx.font = '700 46px Arial, sans-serif'; ctx.fillText(number, 0, 0, 120); });
      at(-11.6, 78, () => {
        ctx.strokeStyle = '#4a5056'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.stroke();
        ctx.fillStyle = '#4a5056'; ctx.fillRect(-9, -34, 18, 68); ctx.fillRect(-34, -9, 68, 18);
      });
      rect(6.6, 88, 7, 250, 'rgba(150,48,38,0.75)');
      // Soot behind the engines
      at(-5, 40, () => { const g = ctx.createLinearGradient(-150, 0, 150, 0); g.addColorStop(0, 'rgba(30,30,32,0)'); g.addColorStop(0.5, 'rgba(30,30,32,0.2)'); g.addColorStop(1, 'rgba(30,30,32,0)'); ctx.fillStyle = g; ctx.fillRect(-150, -50, 300, 90); });
    });
  }, { height: H, clamp: true });
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.08 });
  m.envMapIntensity = 0.5;
  skins.set(number, m);
  return m;
}

// ---------------------------------------------------------------------------
// The aircraft
// ---------------------------------------------------------------------------
const WING = [{ le: 3.4, te: -2.1, y: 6.75, z: 0, h: 0.95 }, { le: 3.2, te: -2.0, y: 6.72, z: 6.2, h: 0.8 }, { le: 1.5, te: -1.5, y: 6.5, z: 18.4, h: 0.42 }, { le: 0.9, te: -1.3, y: 6.5, z: 19, h: 0.16 }];
const FIN = [{ le: -12.2, te: -18.9, y: 6.2, z: 0, h: 0.75 }, { le: -13.6, te: -19.1, y: 7.4, z: 0, h: 0.62 }, { le: -16.1, te: -20.1, y: 13.2, z: 0, h: 0.5 }];
const STAB = [{ le: -16.0, te: -19.9, y: 13.25, z: 0, h: 0.42 }, { le: -17.9, te: -20.2, y: 13.3, z: 7, h: 0.22 }];
const ENGINES = [[6.2, 3.2], [12.2, 2.35]];   // [|z|, the wing's leading edge there]

export function transport(number = '16805') {
  const root = new THREE.Group(), P = kitMats().paint;
  const add = (g, mat, x = 0, y = 0, z = 0, o = {}) => {
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    if (o.s) m.scale.set(...o.s);
    m.userData = { tint: o.tint, keepUV: true, ao: false };
    root.add(m);
  };
  add(geo('Hull', () => fuselageLoft(STATIONS, { seg: 32, x0: -20, length: 40 })), skin(number));
  add(geo('Fin', () => wingLoft(FIN, { n: 7, vertical: true })), P, 0, 0, 0, { tint: GREY });
  add(geo('Bullet', () => new THREE.SphereGeometry(1, 10, 8)), P, -18, 13.25, 0, { s: [2.6, 0.42, 0.42], tint: GREY });
  // The wing's fairing over the crown, and the pods of the main gear
  const blob = geo('Blob', () => new THREE.SphereGeometry(1, 16, 10));
  add(blob, P, 0.5, 6.45, 0, { s: [5.2, 0.78, 2.1], tint: GREY });
  [-1, 1].forEach((s) => {
    add(geo(`Wing${s}`, () => wingLoft(WING, { n: 8, side: s })), P, 0, 0, 0, { tint: LIGHT });
    add(geo(`Stab${s}`, () => wingLoft(STAB, { n: 6, side: s })), P, 0, 0, 0, { tint: LIGHT });
    add(blob, P, -1, 1.75, s * 2.55, { s: [5.6, 0.95, 0.85], tint: GREY });
    // Flap track fairings, the aileron's and flaps' gaps
    [3.9, 9.2, 15].forEach((z) => add(geo('Track', () => new THREE.SphereGeometry(1, 8, 6)), P, -1.7, 6.35, s * z, { s: [1.2, 0.2, 0.14], tint: GREY }));
    ENGINES.forEach(([z, le], i) => engine(add, le, s * z, (s > 0 ? 0 : 0.4) + i * 0.3));
    [-2.6, -1, 0.6].forEach((x) => wheel(add, x, 0.62, s * 2.6, 0.62, 0.5));
    wheel(add, 14.6, 0.45, s * 0.34, 0.45, 0.3);
  });
  add(Assets.boxGeo(0.2, 1.2, 0.2), P, 14.6, 0.95, 0, { tint: STEEL });
  // The gear's open doors, aerials, the flaps' and ailerons' gaps, the fuselage's strake, lamps at the tips
  [-1, 1].forEach((s) => {
    add(Assets.boxGeo(4.6, 0.62, 0.05), P, -1, 0.98, s * 3.16, { rx: -s * 0.25, tint: GREY });
    add(Assets.boxGeo(1.5, 0.6, 0.04), P, 14.6, 0.92, s * 0.62, { tint: GREY });
    [[3.1, 5.2, -1.02], [9.2, 5.6, -0.82], [15.2, 5.6, -0.62]].forEach(([z, w, x]) => add(Assets.boxGeo(0.07, 0.03, w), P, x, 7.0 - z * 0.022, s * z, { tint: DARK }));
    [6.1, 12.1].forEach((z) => add(Assets.boxGeo(1.3, 0.03, 0.05), P, -1.35, 6.98 - z * 0.02, s * z, { tint: DARK }));
    add(Assets.boxGeo(0.34, 0.1, 0.1), P, 0.7, 6.5, s * 19, { tint: s > 0 ? 0x2f9e4f : 0xc4241c });
    add(Assets.boxGeo(0.9, 0.05, 0.05), P, 18.1, 3.4, s * 1.5, { tint: STEEL });
    add(Assets.boxGeo(2.6, 0.5, 0.06), P, -13.6, 4.4, s * 2.0, { rx: s * 0.5, tint: GREY });
  });
  [[10.6, 0.5], [8.4, 0.34], [-7, 0.5], [-9.4, 0.34]].forEach(([x, h]) => add(Assets.boxGeo(0.4, h, 0.05), P, x, 6.6 + h / 2, 0, { rz: 0.2, tint: DARK }));
  add(blob, P, 6.6, 6.62, 0, { s: [1.1, 0.34, 0.5], tint: LIGHT });   // (the satellite aerial's dome)
  [-6.2, -14].forEach((x) => add(Assets.boxGeo(0.3, 0.16, 0.2), P, x, x < -10 ? 6.66 : 6.72, 0, { tint: 0xc4241c }));
  // The ramp, down to the concrete from its hinge, between its two toes
  const dx = 4.6, dy = 1.05, L = Math.hypot(dx, dy);
  add(Assets.boxGeo(+L.toFixed(2), 0.14, 3.2), P, -9.3 - dx / 2, 0.08 + dy / 2, 0, { rz: Math.atan2(dy, dx), tint: 0x5f656a });
  [-1.45, 1.45].forEach((z) => add(Assets.boxGeo(0.07, 2.5, 0.07), P, -12.2, 1.65, z, { rz: -0.35, tint: STEEL }));
  return root;
}

/** A turboprop under the wing: cowl, oil cooler, exhaust, spinner, and eight swept blades at rest (turned by `turn`). */
function engine(add, le, z, turn) {
  const P = kitMats().paint, x = le + 2.6, y = 6.2;
  add(geo('Cowl', () => latheX([[0.42, 0], [0.62, 0.35], [0.7, 1.2], [0.7, 3.2], [0.5, 4.8], [0.16, 6.2]], 14, -1)), P, x, y, z, { tint: GREY });
  add(Assets.boxGeo(1.7, 0.5, 0.7), P, x - 1.4, y - 0.62, z, { tint: GREY });
  add(Assets.boxGeo(0.04, 0.36, 0.56), P, x - 0.54, y - 0.64, z, { tint: BLACK });
  add(Assets.boxGeo(1.1, 0.3, 0.12), P, x - 3.1, y - 0.1, z + (z > 0 ? 0.66 : -0.66), { tint: BLACK });
  add(geo('Spinner', () => latheX([[0.45, 0], [0.42, 0.3], [0.25, 0.7], [0.01, 0.95]], 12, 1)), P, x - 0.02, y, z, { tint: DARK });
  const blade = geo('Blade', () => {
    const s = new THREE.Shape([[-0.1, 0.35], [0.1, 0.35], [0.19, 1.2], [0.12, 2.1], [-0.12, 2.55], [-0.2, 2.5], [-0.14, 1.4]].map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025).rotateY(Math.PI / 2 - 0.7);
  });
  for (let k = 0; k < 8; k++) add(blade, P, x + 0.2, y, z, { rx: turn + k * Math.PI / 4, tint: BLACK });
  for (let k = 0; k < 8; k++) { const a = turn + k * Math.PI / 4; add(Assets.boxGeo(0.07, 0.2, 0.26), P, x + 0.2, y + Math.cos(a) * 2.44, z + Math.sin(a) * 2.44, { rx: a, tint: 0xd9a520 }); }
}

function wheel(add, x, y, z, r, w) {
  add(Assets.cylGeo(r, r, w, 12), kitMats().paint, x, y, z, { rx: Math.PI / 2, tint: BLACK });
  add(Assets.cylGeo(+(r * 0.5).toFixed(3), +(r * 0.5).toFixed(3), w + 0.03, 8), kitMats().paint, x, y, z, { rx: Math.PI / 2, tint: STEEL });
}
