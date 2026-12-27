/**
 * The perk machines' cabinets: each perk has its own shape and its own way of handing the perk over.
 * Looks only: where they stand, what they cost and their colliders are in stations.js, and a cabinet stays
 * inside its collider (0.95 wide, 2.05 high, 0.75 deep; the front faces -Z, the floor is y = 0).
 * Its still parts are merged by material, with the paint and steel tints as vertex colours.
 *
 *   armour   an armour press: a red-hot blank on the anvil, a ram that comes down on it three times
 *            (in time with the `perk` sound), and the finished chest plate slides out of the tray
 *
 *   hands    a magazine changer: a wheel of magazines behind a round window whips round, and one slides out
 *   twin     two belts of cartridges run up into two barrels, which fire in turn; two rounds slide out
 *   wind     a breathing machine: bellows between two air bottles pump three times, and an air canister slides out
 *
 * API: buildCabinet(id, perk) -> { group, dispense(), update(dt), reset() }
 *      kit, decal, metal, litMat and the metals' colours: what a machine is built with (also overhaul.js)
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

export const C = (hex) => new THREE.Color(hex);
export const IRON = C(0x2c3036), STEEL = C(0xa9b0b8), BOLT = C(0x7b828a), BLACK = C(0x0c0d0f), WHITE = C(0xffffff);
export const FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

/** Collects parts to merge into one mesh. */
export function kit() {
  const items = [], dummy = new THREE.Object3D();
  return {
    put(geo, color, x, y, z, { rx = 0, ry = 0, rz = 0, s = [1, 1, 1] } = {}) {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(...s); dummy.updateMatrix();
      items.push({ geo, matrix: dummy.matrix.clone(), color });
    },
    mesh(mat, cast = true) {
      const m = new THREE.Mesh(Assets.mergeGeometries(items, !!mat.vertexColors), mat);
      m.castShadow = cast; m.receiveShadow = true;
      return m;
    }
  };
}

/** A flat panel w × h showing the part [x, y, w, h] (pixels, from the top left) of a square atlas. */
export function decal(w, h, [px, py, pw, ph], size) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / size, 1 - (py + (1 - uv.getY(i)) * ph) / size);
  g.rotateY(Math.PI);   // facing -Z
  return g;
}

let paint = null;
/** Painted and bare metal, tinted per part. */
export const metal = () => (paint = paint || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }));

const BLOWS = [0, 0.22, 0.44];          // seconds, as the thumps of the `perk` sound
const OUT = 0.75, STAY = 3.2, BACK = 0.4;   // what was bought slides out, stays, goes back in
/** How far out of the tray it is (0 to 1), t seconds after buying; -1 once it is all over. */
function slid(t) {
  const u = t - OUT;
  if (u > STAY + BACK) return -1;
  const k = Math.max(0, Math.min(1, u / 0.25)) * (1 - Math.max(0, (u - STAY) / BACK));
  return k * (2 - k);
}
/** The foot all four stand on: a plinth, and a body with the tray's opening (its top at 0.62). */
function foot(k, color, deep) {
  const box = (w, h, d) => Assets.chamferBox(w, h, d, 0.018);
  k.put(Assets.boxGeo(0.94, 0.1, 0.74), IRON, 0, 0.05, 0);
  [-0.35, 0.35].forEach((x) => k.put(box(0.2, 0.54, 0.7), color, x, 0.36, 0));
  k.put(Assets.boxGeo(0.52, 0.27, 0.66), deep, 0, 0.475, 0);
  k.put(Assets.boxGeo(0.52, 0.24, 0.3), BLACK, 0, 0.22, 0.18);
  k.put(Assets.boxGeo(0.5, 0.02, 0.4), BLACK, 0, 0.112, -0.17);
  k.put(Assets.boxGeo(0.5, 0.035, 0.02), STEEL, 0, 0.119, -0.362);   // its lip
}

// ---------------------------------------------------------------------------
// Armour Plating: the press
// ---------------------------------------------------------------------------
/** The outline of a chest plate, about w wide and h high, centred. */
function plateShape(w, h) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x * 0.55, y); s.lineTo(x * 0.55, y); s.lineTo(x, y * 0.45); s.lineTo(x, -y * 0.55);
  s.lineTo(x * 0.6, -y); s.lineTo(-x * 0.6, -y); s.lineTo(-x, -y * 0.55); s.lineTo(-x, y * 0.45); s.closePath();
  return s;
}

function pressArt(p) {
  return Assets.canvasTex(1024, (ctx, w) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, w);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // the name board, 1024 × 440: a plate, and the name in two lines
    ctx.fillStyle = '#2a0705'; ctx.fillRect(0, 0, 1024, 440);
    ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 14; ctx.strokeRect(16, 16, 992, 408);
    ctx.save(); ctx.translate(180, 220);
    const plate = (k) => { ctx.beginPath(); [[-0.55, -1], [0.55, -1], [1, -0.45], [1, 0.55], [0.6, 1], [-0.6, 1], [-1, 0.55], [-1, -0.45]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * 112 * k, y * 150 * k)); ctx.closePath(); };
    ctx.fillStyle = '#ffd9cf'; plate(1); ctx.fill();
    ctx.fillStyle = '#2a0705'; plate(0.82); ctx.fill();
    ctx.fillStyle = '#ff5a45'; plate(0.68); ctx.fill();
    ctx.fillStyle = '#ffd9cf'; ctx.fillRect(-17, -62, 34, 124); ctx.fillRect(-62, -17, 124, 34);   // more health
    ctx.restore();
    const [a, b] = p.name.toUpperCase().split(' ');
    ctx.fillStyle = '#fff1ea';
    ctx.font = `800 186px ${FONT}`; ctx.fillText(a, 655, 135, 640);
    ctx.fillText(b, 655, 315, 640);
    // the price board, 1024 × 256
    ctx.fillStyle = '#11100f'; ctx.fillRect(0, 440, 1024, 256);
    ctx.strokeStyle = '#d6453d'; ctx.lineWidth = 10; ctx.strokeRect(10, 450, 1004, 236);
    ctx.fillStyle = '#ffb3a6'; ctx.font = `700 92px ${FONT}`; ctx.fillText(p.desc.toUpperCase(), 270, 572, 450);
    ctx.fillStyle = '#ffe9a0'; ctx.font = `800 190px ${FONT}`; ctx.fillText(String(p.price), 755, 576, 440);
    // the furnace behind the anvil, 512 × 324
    const g = ctx.createRadialGradient(256, 1000, 20, 256, 960, 330);
    g.addColorStop(0, '#ffb060'); g.addColorStop(0.35, '#d9501c'); g.addColorStop(1, '#3a0d06');
    ctx.fillStyle = g; ctx.fillRect(0, 700, 512, 324);
    ctx.fillStyle = 'rgba(20,6,4,0.75)'; for (let x = 40; x < 512; x += 72) ctx.fillRect(x, 700, 16, 324);   // its grate
    // warning stripes, 512 × 64
    ctx.save(); ctx.beginPath(); ctx.rect(512, 700, 512, 64); ctx.clip();
    ctx.fillStyle = '#9c7413'; ctx.fillRect(512, 700, 512, 64);
    ctx.fillStyle = '#12100c'; for (let x = 460; x < 1040; x += 80) { ctx.beginPath(); ctx.moveTo(x, 764); ctx.lineTo(x + 40, 764); ctx.lineTo(x + 104, 700); ctx.lineTo(x + 64, 700); ctx.fill(); }
    ctx.restore();
    // the pressure gauge, 220 × 220
    ctx.save(); ctx.translate(640, 900);
    ctx.fillStyle = '#c9c2b0'; ctx.fillRect(-110, -110, 220, 220);
    ctx.lineWidth = 16; ctx.strokeStyle = '#b3261d'; ctx.beginPath(); ctx.arc(0, 0, 78, -0.6, 0.75); ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = '#1a1815';
    for (let k = 0; k <= 8; k++) { const t = Math.PI * 0.75 + k * Math.PI * 1.5 / 8; ctx.beginPath(); ctx.moveTo(Math.cos(t) * 66, Math.sin(t) * 66); ctx.lineTo(Math.cos(t) * 88, Math.sin(t) * 88); ctx.stroke(); }
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(56, -48); ctx.stroke();
    ctx.restore();
  }, { clamp: true });
}

const REST = 1.33, HIT = 0.81;          // the ram's die: its height at rest and on the blank

function buildPress(p) {
  const group = new THREE.Group();
  const red = C(0xb5322b), deep = C(0x6e1d19), iron = IRON, steel = STEEL, bolt = BOLT;
  const box = (w, h, d) => Assets.chamferBox(w, h, d, 0.018), k = kit();
  foot(k, red, deep);
  // Two pillars and the back between the foot and the head, with steel guide rods in front
  [-1, 1].forEach((s) => {
    k.put(box(0.15, 0.9, 0.62), red, s * 0.35, 1.07, 0.03);
    k.put(Assets.cylGeo(0.024, 0.024, 0.9, 10), steel, s * 0.445, 1.07, -0.3);
    [0.66, 1.48].forEach((y) => k.put(Assets.cylGeo(0.038, 0.038, 0.06, 6), bolt, s * 0.43, y, -0.3));
  });
  k.put(Assets.boxGeo(0.56, 0.9, 0.24), iron, 0, 1.07, 0.22);
  k.put(box(0.5, 0.1, 0.4), iron, 0, 0.67, -0.12);                               // the anvil
  k.put(Assets.boxGeo(0.44, 0.03, 0.34), steel, 0, 0.735, -0.12);
  // The head: heavy, wider than the pillars, with the cylinder's collar under it
  k.put(box(0.95, 0.53, 0.74), red, 0, 1.775, 0);
  k.put(Assets.cylGeo(0.115, 0.13, 0.05, 16), bolt, 0, 1.49, -0.12);
  // Rivets
  const rivet = (x, y, z, o) => k.put(Assets.cylGeo(0.011, 0.016, 0.012, 6), bolt, x, y, z, o);
  [-1, 1].forEach((s) => {
    [0.68, 0.9, 1.24, 1.46].forEach((y) => rivet(s * 0.35, y, -0.285, { rx: -Math.PI / 2 }));
    [-0.28, -0.09, 0.09, 0.28].forEach((z) => [1.57, 1.98].forEach((y) => rivet(s * 0.479, y, z, { rz: -s * Math.PI / 2 })));
  });
  // Hydraulic pipes down the sides, inside the collider
  [-1, 1].forEach((s) => k.put(Assets.cylGeo(0.02, 0.02, 0.92, 8), bolt, s * 0.448, 1.07, 0.2));
  k.put(Assets.cylGeo(0.062, 0.062, 0.03, 18), steel, -0.35, 1.07, -0.29, { rx: Math.PI / 2 });   // the gauge's case
  group.add(k.mesh(metal()));

  // Signs, the furnace and the gauge: one lit atlas
  const art = pressArt(p), signs = kit(), white = C(0xffffff);
  const lit = new THREE.MeshStandardMaterial({ map: art, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.75, roughness: 0.6 });
  signs.put(decal(0.9, 0.387, [0, 0, 1024, 440], 1024), white, 0, 1.8, -0.374);
  signs.put(decal(0.9, 0.05, [512, 700, 512, 64], 1024), white, 0, 1.56, -0.374);
  signs.put(decal(0.8, 0.2, [0, 440, 1024, 256], 1024), white, 0, 0.485, -0.354);
  signs.put(decal(0.55, 0.72, [0, 700, 512, 324], 1024), white, 0, 1.12, 0.096);
  signs.put(decal(0.075, 0.075, [530, 790, 220, 220], 1024), white, -0.35, 1.07, -0.309);
  // (its shield on both sides of the head: in the A350 it is first seen from along the aisle)
  [-1, 1].forEach((k) => signs.put(decal(0.36, 0.437, [40, 50, 280, 340], 1024), white, k * 0.478, 1.775, 0, { ry: -k * Math.PI / 2 }));
  group.add(signs.mesh(lit, false));

  // The ram: a polished piston and its die
  const r = kit();
  r.put(Assets.cylGeo(0.06, 0.06, 0.62, 16), steel, 0, 0.36, 0);
  r.put(box(0.42, 0.1, 0.32), iron, 0, 0.05, 0);
  r.put(Assets.boxGeo(0.38, 0.03, 0.28), steel, 0, -0.012, 0);
  const ram = r.mesh(metal(), false);
  group.add(ram);

  // The chest plate: hot on the anvil, cooling as it comes out
  const geo = Assets.getGeo('perk_plate', () => {
    const g = new THREE.ExtrudeGeometry(plateShape(0.27, 0.33), { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const hot = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.45, roughness: 0.38, emissive: 0xff4a08 });
  const cold = C(0x8d949c), ember = C(0x3a0d04);
  /** 1 = straight from the furnace, 0 = cold steel. */
  const heat = (k) => { hot.emissiveIntensity = 1.1 * k; hot.color.copy(cold).lerp(ember, Math.min(1, k * 1.6)); };
  const plate = new THREE.Mesh(geo, hot);
  plate.receiveShadow = true;
  group.add(plate);

  let t = -1;
  const onAnvil = () => { plate.position.set(0, 0.758, -0.12); plate.rotation.x = 0; heat(1); };
  const reset = () => { t = -1; ram.position.set(0, REST, -0.12); onAnvil(); };
  reset();
  return {
    group, reset,
    dispense() { reset(); t = 0; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      // the ram: down hard on each beat, up slower
      let down = 0;
      BLOWS.forEach((b) => { const u = t - b; if (u >= 0 && u < 0.2) down = Math.max(down, u < 0.05 ? u / 0.05 : 1 - (u - 0.05) / 0.15); });
      ram.position.y = REST - (REST - HIT) * down;
      if (t < OUT) return;
      const out = slid(t);
      if (out < 0) { reset(); return; }
      plate.position.set(0, 0.17, 0.04 - 0.42 * out);
      plate.rotation.x = 0.12 * out;
      heat(Math.exp((OUT - t) * 1.3));
    }
  };
}

// ---------------------------------------------------------------------------
// The other three: their lit signs, and what they share
// ---------------------------------------------------------------------------
const NAME = [0, 0, 1024, 440], PRICE = [0, 440, 1024, 256], BACKLIGHT = [0, 700, 512, 324], EMBLEM = [530, 710, 300, 300];

/**
 * One atlas per machine. o: bg, line, ink (the name board), lines (the name's), info (what the price board says on
 * its left), prices ([[price, label]]), glow ([inner, outer] of the light behind the mechanism), emblem(ctx): drawn
 * round (0, 0), within 130 px.
 */
function signArt(o) {
  return Assets.canvasTex(1024, (ctx, w) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, w);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = o.bg; ctx.fillRect(0, 0, 1024, 440);
    ctx.strokeStyle = o.line; ctx.lineWidth = 14; ctx.strokeRect(16, 16, 992, 408);
    ctx.fillStyle = o.ink; ctx.font = `800 196px ${FONT}`;
    o.lines.forEach((t, i) => ctx.fillText(t, 512, 135 + i * 180, 900));
    ctx.fillStyle = '#0e1012'; ctx.fillRect(0, 440, 1024, 256);
    ctx.strokeStyle = o.line; ctx.lineWidth = 10; ctx.strokeRect(10, 450, 1004, 236);
    ctx.fillStyle = '#e6edf0'; ctx.font = `700 78px ${FONT}`;
    o.info.forEach((t, i) => ctx.fillText(t, 250, 572 + (i - (o.info.length - 1) / 2) * 86, 420));
    o.prices.forEach(([n, label], i) => {
      const x = o.prices.length > 1 ? 610 + i * 255 : 745;
      ctx.fillStyle = '#ffe9a0'; ctx.font = `800 ${label ? 120 : 190}px ${FONT}`; ctx.fillText(String(n), x, label ? 602 : 576, label ? 230 : 460);
      if (label) { ctx.fillStyle = '#e6edf0'; ctx.font = `700 54px ${FONT}`; ctx.fillText(label, x, 506, 230); }
    });
    const g = ctx.createRadialGradient(256, 862, 10, 256, 862, 280);
    g.addColorStop(0, o.glow[0]); g.addColorStop(1, o.glow[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 700, 512, 324);
    ctx.fillStyle = o.bg; ctx.fillRect(530, 710, 300, 300);
    ctx.save(); ctx.translate(680, 860); ctx.fillStyle = ctx.strokeStyle = o.ink; o.emblem(ctx); ctx.restore();
  }, { clamp: true });
}

export const litMat = (art) => new THREE.MeshStandardMaterial({ map: art, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.75, roughness: 0.6 });

/** A round panel of radius r, showing the circle inside part [x, y, w, h] of the atlas. */
function disc(r, [px, py, pw, ph]) {
  const g = new THREE.CircleGeometry(r, 32), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / 1024, 1 - (py + (1 - uv.getY(i)) * ph) / 1024);
  g.rotateY(Math.PI);
  return g;
}

/** Its emblem on both flanks, x out from the middle. */
function flanks(signs, size, x, y) {
  [-1, 1].forEach((k) => signs.put(decal(size, size, EMBLEM, 1024), WHITE, k * x, y, 0, { ry: -k * Math.PI / 2 }));
}

/**
 * The life of a machine: work(t) moves the mechanism, t seconds after buying (null = at rest); `item` slides out of
 * the tray and is hidden otherwise. idle(dt), if any, moves it while nobody buys.
 */
function life(group, item, work, idle = null) {
  let t = -1;
  const reset = () => { t = -1; item.visible = false; work(null); };
  item.position.set(0, 0.175, 0.04);
  group.add(item);
  reset();
  return {
    group, reset,
    dispense() { reset(); t = 0; },
    update(dt) {
      if (t < 0) { idle?.(dt); return; }
      t += dt;
      const out = slid(t);
      if (out < 0) { reset(); return; }
      work(t);
      item.visible = t >= OUT;
      item.position.z = 0.04 - 0.4 * out;
    }
  };
}

// ---------------------------------------------------------------------------
// Fast Hands: the magazine wheel
// ---------------------------------------------------------------------------
/** A curved magazine, its feed lips along +Y, 0.2 long; turned by rz round (x, y). */
function magazine(k, x, y, z, turn, body = C(0x2f363b)) {
  const at = (dx, dy, geo, color, lean) => k.put(geo, color, x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn), z, { rz: turn + lean });
  at(0.012, -0.055, Assets.boxGeo(0.07, 0.1, 0.045), body.clone().multiplyScalar(0.75), 0.2);
  at(0, 0.03, Assets.boxGeo(0.068, 0.1, 0.043), body, 0);
  at(0.022, -0.105, Assets.boxGeo(0.084, 0.02, 0.055), BOLT, 0.2);
  at(0, 0.088, Assets.cylGeo(0.012, 0.012, 0.062, 8), C(0xd09a3c), Math.PI / 2);
}

function buildWheel(p) {
  const group = new THREE.Group(), k = kit(), green = C(0x2a8a62), deep = C(0x154735), Y = 1.57;
  foot(k, green, deep);
  k.put(Assets.chamferBox(0.9, 0.56, 0.68, 0.018), green, 0, 0.88, 0);
  k.put(Assets.cylGeo(0.47, 0.47, 0.5, 40), green, 0, Y, 0.05, { rx: Math.PI / 2 });
  const ring = new THREE.Shape(); ring.absarc(0, 0, 0.47, 0, Math.PI * 2);
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.375, 0, Math.PI * 2, true); ring.holes.push(hole);
  k.put(new THREE.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: false, curveSegments: 24 }), deep, 0, Y, -0.355);
  const rim = new THREE.TorusGeometry(0.378, 0.016, 6, 40);
  k.put(rim, STEEL, 0, Y, -0.355);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) * Math.PI / 6; k.put(Assets.cylGeo(0.012, 0.016, 0.014, 6), BOLT, Math.cos(a) * 0.427, Y + Math.sin(a) * 0.427, -0.36, { rx: -Math.PI / 2 }); }
  k.put(Assets.chamferBox(0.08, 0.09, 0.05, 0.01), STEEL, 0, Y + 0.375, -0.335);   // the pointer the wheel stops at
  group.add(k.mesh(metal()));

  const lit = litMat(signArt({
    bg: '#06281c', line: '#4fe0a0', ink: '#dcfff0', lines: p.name.toUpperCase().split(' '), info: ['RELOAD', 'TWICE AS FAST'], prices: [[p.price]], glow: ['#8df5c8', '#0d5a3c'],
    emblem(ctx) { [-70, 0, 70].forEach((x) => { ctx.beginPath(); ctx.moveTo(x - 45, -95); ctx.lineTo(x - 5, -95); ctx.lineTo(x + 50, 0); ctx.lineTo(x - 5, 95); ctx.lineTo(x - 45, 95); ctx.lineTo(x + 10, 0); ctx.fill(); }); }
  }));
  const signs = kit();
  signs.put(decal(0.86, 0.37, NAME, 1024), WHITE, 0, 0.89, -0.344);
  signs.put(decal(0.8, 0.2, PRICE, 1024), WHITE, 0, 0.485, -0.354);
  signs.put(disc(0.374, [94, 700, 324, 324]), WHITE, 0, Y, -0.204);
  flanks(signs, 0.34, 0.453, 0.89);
  group.add(signs.mesh(lit, false));

  const w = kit();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; magazine(w, -Math.sin(a) * 0.235, Math.cos(a) * 0.235, 0, a); }
  w.put(Assets.cylGeo(0.095, 0.095, 0.05, 16), STEEL, 0, 0, 0, { rx: Math.PI / 2 });
  w.put(Assets.cylGeo(0.04, 0.05, 0.03, 6), IRON, 0, 0, -0.038, { rx: -Math.PI / 2 });
  const wheel = w.mesh(metal(), false);
  wheel.position.set(0, Y, -0.265);
  group.add(wheel);

  const m = kit(); magazine(m, 0, 0, 0, 0, C(0x8fb5a5));   // (lighter: it lies in a dark tray)
  const item = m.mesh(metal(), false);
  item.rotation.set(-Math.PI / 2, 0, 0); item.scale.setScalar(1.35);
  // each beat whips it on by three magazines, and it stops dead
  return life(group, item, (t) => {
    let turns = 0;
    if (t !== null) BLOWS.forEach((b) => { const u = Math.max(0, Math.min(1, (t - b) / 0.17)); turns += 1 - (1 - u) ** 3; });
    wheel.rotation.z = turns * 3 * Math.PI / 4;
  });
}

// ---------------------------------------------------------------------------
// Twin Feed: two belts into two barrels
// ---------------------------------------------------------------------------
function buildBelts(p) {
  const group = new THREE.Group(), k = kit(), yellow = C(0xc4930f), deep = C(0x4a3a10), brass = C(0xd09a3c), copper = C(0xb0623a);
  const X = 0.2, PITCH = 0.06, TOP = 1.72;
  foot(k, yellow, deep);
  [-0.4, 0.4].forEach((x) => k.put(Assets.chamferBox(0.13, 0.78, 0.6, 0.018), yellow, x, 0.98, 0.03));
  k.put(Assets.chamferBox(0.11, 0.78, 0.36, 0.014), yellow, 0, 0.98, -0.09);
  k.put(Assets.boxGeo(0.7, 0.78, 0.22), IRON, 0, 0.98, 0.21);
  k.put(Assets.chamferBox(0.95, 0.4, 0.74, 0.018), yellow, 0, TOP - 0.2, 0);
  [-X, X].forEach((x) => {
    [0.635, 1.305].forEach((y) => k.put(Assets.boxGeo(0.275, 0.04, 0.2), STEEL, x, y, -0.1));   // the feed's mouths
    k.put(Assets.cylGeo(0.12, 0.14, 0.05, 16), IRON, x, TOP + 0.02, -0.1);                        // the barrels' collars
  });
  [-0.4, 0.4].forEach((x) => [0.7, 1.25].forEach((y) => k.put(Assets.cylGeo(0.011, 0.016, 0.012, 6), BOLT, x, y, -0.275, { rx: -Math.PI / 2 })));
  group.add(k.mesh(metal()));

  const lit = litMat(signArt({
    bg: '#e8b51c', line: '#1b1608', ink: '#1b1608', lines: p.name.toUpperCase().split(' '), info: ['FIRE A THIRD', 'FASTER'], prices: [[p.price]], glow: ['#ffcf60', '#5a3a08'],
    emblem(ctx) { [-55, 55].forEach((x) => { ctx.fillRect(x - 32, -20, 64, 110); ctx.fillRect(x - 38, 98, 76, 16); ctx.beginPath(); ctx.moveTo(x - 32, -30); ctx.quadraticCurveTo(x - 26, -95, x, -115); ctx.quadraticCurveTo(x + 26, -95, x + 32, -30); ctx.fill(); }); }
  }));
  const signs = kit();
  signs.put(decal(0.9, 0.37, NAME, 1024), WHITE, 0, TOP - 0.2, -0.374);
  signs.put(decal(0.8, 0.2, PRICE, 1024), WHITE, 0, 0.485, -0.354);
  signs.put(decal(0.66, 0.7, BACKLIGHT, 1024), WHITE, 0, 0.97, 0.096);
  flanks(signs, 0.34, 0.478, TOP - 0.2);
  group.add(signs.mesh(lit, false));

  // One pitch longer than the bay, its ends inside the foot and the head: it runs by jumping back a pitch
  const b = kit();
  [-X, X].forEach((x) => {
    for (let y = 0.57; y < 1.37; y += PITCH) {
      b.put(Assets.cylGeo(0.021, 0.021, 0.16, 8), brass, x - 0.03, y, 0, { rz: Math.PI / 2 });
      b.put(Assets.cylGeo(0.005, 0.017, 0.06, 8), copper, x + 0.08, y, 0, { rz: -Math.PI / 2 });
      b.put(Assets.boxGeo(0.035, 0.05, 0.05), IRON, x - 0.02, y, 0.004);
    }
  });
  const belt = b.mesh(metal(), false);
  belt.position.z = -0.1;
  group.add(belt);

  const barrels = [-X, X].map((x) => {
    const g = kit();
    g.put(Assets.cylGeo(0.062, 0.062, 0.3, 14), IRON, 0, 0.12, 0);
    [0.07, 0.13, 0.19].forEach((y) => g.put(Assets.cylGeo(0.073, 0.073, 0.022, 14), BOLT, 0, y, 0));
    g.put(Assets.cylGeo(0.082, 0.07, 0.05, 14), STEEL, 0, 0.275, 0);
    g.put(Assets.cylGeo(0.05, 0.05, 0.01, 14), BLACK, 0, 0.299, 0);
    const m = g.mesh(metal(), false);
    m.position.set(x, TOP, -0.1);
    group.add(m);
    return m;
  });
  const flash = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 7), new THREE.MeshBasicMaterial({ color: 0xffc558, toneMapped: false }));
  group.add(flash);

  const two = kit();
  [-0.06, 0.06].forEach((x) => {
    two.put(Assets.cylGeo(0.034, 0.034, 0.17, 12), brass, x, 0, 0.03, { rx: -Math.PI / 2 });
    two.put(Assets.cylGeo(0.008, 0.029, 0.09, 12), copper, x, 0, -0.1, { rx: -Math.PI / 2 });
  });
  const item = two.mesh(metal(), false);
  return life(group, item, (t) => {
    const run = t === null ? 0 : Math.min(t, OUT) * 1.1;
    belt.position.y = run % PITCH;
    barrels.forEach((m) => { m.position.y = TOP; });
    flash.visible = false;
    if (t === null) return;
    BLOWS.forEach((at, i) => {   // left, right, left
      const u = t - at, m = barrels[i % 2];
      if (u < 0 || u > 0.18) return;
      m.position.y = TOP - 0.09 * (u < 0.03 ? u / 0.03 : 1 - (u - 0.03) / 0.15);
      if (u < 0.06) { flash.visible = true; flash.position.set(m.position.x, m.position.y + 0.38, -0.1); }
    });
  });
}

// ---------------------------------------------------------------------------
// Second Wind: the breathing machine
// ---------------------------------------------------------------------------
function buildBellows(p) {
  const group = new THREE.Group(), k = kit(), blue = C(0x2a6cb0), deep = C(0x173a63), white = C(0xd5dde3), rubber = C(0x35404a);
  // A narrow foot between two tall air bottles
  k.put(Assets.boxGeo(0.94, 0.1, 0.74), IRON, 0, 0.05, 0);
  [-0.18, 0.18].forEach((x) => k.put(Assets.chamferBox(0.06, 0.54, 0.66, 0.012), blue, x, 0.36, 0));
  k.put(Assets.boxGeo(0.32, 0.27, 0.62), deep, 0, 0.475, 0);
  k.put(Assets.boxGeo(0.32, 0.24, 0.3), BLACK, 0, 0.22, 0.16);
  k.put(Assets.boxGeo(0.3, 0.02, 0.38), BLACK, 0, 0.112, -0.15);
  k.put(Assets.boxGeo(0.3, 0.035, 0.02), STEEL, 0, 0.119, -0.342);
  k.put(Assets.chamferBox(0.92, 0.24, 0.03, 0.01), deep, 0, 0.485, -0.343);         // the price board's plate
  const bottle = Assets.latheGeo('perk_bottle', [[0, 0], [0.12, 0], [0.13, 0.02], [0.13, 1.12], [0.115, 1.2], [0.07, 1.26], [0.035, 1.28], [0.035, 1.34], [0, 1.34]], 20);
  [-1, 1].forEach((s) => {
    k.put(bottle, white, s * 0.335, 0.1, -0.12, { rx: Math.PI / 2 });   // (latheGeo turns round Z)
    [0.75, 1.13].forEach((y) => k.put(Assets.cylGeo(0.134, 0.134, 0.05, 20), blue, s * 0.335, y, -0.12));   // bands
    k.put(Assets.cylGeo(0.02, 0.02, 0.2, 8), BOLT, s * 0.335, 1.44, -0.12);
  });
  k.put(Assets.boxGeo(0.5, 0.9, 0.2), IRON, 0, 1.06, 0.25);
  k.put(Assets.cylGeo(0.185, 0.2, 0.05, 20), STEEL, 0, 0.645, -0.12);
  k.put(Assets.cylGeo(0.028, 0.028, 0.6, 10), STEEL, 0, 1.2, -0.12);                // the rod the bellows ride on
  k.put(Assets.cylGeo(0.09, 0.11, 0.05, 16), STEEL, 0, 1.47, -0.12);
  // The arched head
  const arch = new THREE.Shape();
  arch.moveTo(-0.47, 1.49); arch.lineTo(0.47, 1.49); arch.lineTo(0.47, 1.76); arch.absellipse(0, 1.76, 0.47, 0.285, 0, Math.PI, false); arch.closePath();
  k.put(new THREE.ExtrudeGeometry(arch, { depth: 0.7, bevelEnabled: false, curveSegments: 20 }), blue, 0, 0, -0.35);
  group.add(k.mesh(metal()));

  const lit = litMat(signArt({
    bg: '#0a2c55', line: '#6fc3ff', ink: '#eef8ff', lines: p.name.toUpperCase().split(' '), info: ['BACK UP', 'FASTER REVIVE'], prices: [[p.price, 'SOLO'], [p.coopPrice, 'CO-OP']], glow: ['#b8ecff', '#124a80'],
    emblem(ctx) {   // three gusts, each curling at its end
      ctx.lineWidth = 20; ctx.lineCap = 'round';
      [[-45, 25, 34, -1], [5, 60, 38, -1], [50, 5, 30, 1]].forEach(([y, x, c, up]) => { ctx.beginPath(); ctx.moveTo(-105, y); ctx.lineTo(x, y); ctx.arc(x, y + up * c, c, up > 0 ? -Math.PI / 2 : Math.PI / 2, up > 0 ? Math.PI * 0.75 : -Math.PI * 0.75, up < 0); ctx.stroke(); });
    }
  }));
  const signs = kit();
  signs.put(decal(0.88, 0.378, NAME, 1024), WHITE, 0, 1.69, -0.354);
  signs.put(decal(0.88, 0.22, PRICE, 1024), WHITE, 0, 0.485, -0.362);
  signs.put(decal(0.44, 0.8, BACKLIGHT, 1024), WHITE, 0, 1.06, 0.146);
  flanks(signs, 0.26, 0.474, 1.63);
  group.add(signs.mesh(lit, false));

  const folds = [[0, 0], [0.12, 0]];
  for (let i = 0; i < 7; i++) folds.push([0.17, 0.035 + i * 0.07], [0.12, 0.07 + i * 0.07]);
  folds.push([0, 0.49]);
  const b = kit();
  b.put(Assets.latheGeo('perk_bellows', folds, 20), rubber, 0, 0, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 7; i++) b.put(Assets.cylGeo(0.172, 0.172, 0.008, 20), C(0x6fc3ff), 0, 0.035 + i * 0.07, 0);
  b.put(Assets.cylGeo(0.175, 0.175, 0.04, 20), white, 0, 0.51, 0);
  const bellows = b.mesh(metal(), false);
  bellows.position.set(0, 0.67, -0.12);
  group.add(bellows);

  const c = kit();
  c.put(Assets.cylGeo(0.055, 0.055, 0.2, 14), blue, 0, 0, 0.02, { rx: -Math.PI / 2 });
  c.put(Assets.cylGeo(0.057, 0.057, 0.04, 14), white, 0, 0, 0.02, { rx: -Math.PI / 2 });
  c.put(Assets.cylGeo(0.025, 0.05, 0.03, 14), white, 0, 0, -0.095, { rx: -Math.PI / 2 });
  c.put(Assets.cylGeo(0.018, 0.018, 0.04, 8), STEEL, 0, 0, -0.125, { rx: -Math.PI / 2 });
  const item = c.mesh(metal(), false);
  let breath = 0;
  return life(group, item, (t) => {
    let down = 0;
    if (t !== null) BLOWS.forEach((at) => { const u = t - at; if (u >= 0 && u < 0.21) down = Math.max(down, u < 0.07 ? u / 0.07 : 1 - (u - 0.07) / 0.14); });
    bellows.scale.y = 1.2 - 0.65 * down;
    breath = 0;
  }, (dt) => { breath += dt; bellows.scale.y = 1.2 - 0.12 * (1 - Math.cos(breath * 1.6)); });   // it breathes while it waits
}

const BUILD = { armour: buildPress, hands: buildWheel, twin: buildBelts, wind: buildBellows };

export function buildCabinet(id, perk) { return BUILD[id](perk); }
