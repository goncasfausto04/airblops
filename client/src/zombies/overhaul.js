/**
 * The overhaul machine: a purple gunsmith's machine with a big lit sign. The gun slides in on a cradle, clamps
 * close on it, an engraver and a hammer work along it on the seven beats of the `overhaul` sound (a lamp lights
 * for each), the last one leaves it engraved (the Mk II look), then the clamps open and it rises out in front.
 * Looks only: where it stands, its collider, the times and the states are in stations.js. The body stays inside
 * SIZE (the front faces -Z, the floor is y = 0); only a finished gun hangs out in front of it.
 *
 * API: SIZE [w, h, d]; buildOverhaul(price) -> { group, load(gun, made), unload(), update(t) }
 *   load(gun, made)   a gun model (muzzle towards -Z) goes on the cradle; made: the same gun overhauled, which comes out
 *   update(t)   seconds since the gun went in: it works until ZM.upgradeTime, then holds the finished gun out
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Effects } from '../effects/effects.js';
import { BLACK, BOLT, C, FONT, IRON, STEEL, WHITE, decal, kit, litMat, metal } from './machines.js';
import { ZM } from './rules.js';

export const SIZE = [1.3, 1.78, 0.74];

const BEATS = Array.from({ length: 7 }, (_, i) => 0.3 + i * 0.38);   // seconds, as the blows of the `overhaul` sound
// Where along the gun each beat lands (0 to 1, from -X): the engraver has the even beats, the hammer the odd ones
const ALONG = [0.12, 0.88, 0.34, 0.7, 0.22, 0.58, 0.42];
const BORE = 1.1;                       // the height of the gun's bore in the clamps
const TRAY = -0.17, FRONT = -0.42;      // the cradle run out; a gun held out in front (z)
const PARK = 0.5, TIP = 1.325;          // a tool at rest: x, and the height of its tip
const VIOLET = 0xb48cff;
const SIGN = [0, 0, 1024, 280], PRICE = [0, 290, 700, 300], EMBLEM = [714, 290, 300, 300], BACK = [0, 600, 1024, 424];

const ease = (t, from, len) => { const k = Math.max(0, Math.min(1, (t - from) / len)); return k * k * (3 - 2 * k); };

function art(price) {
  return Assets.canvasTex(1024, (ctx, w) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, w);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // the sign
    ctx.fillStyle = '#21083f'; ctx.fillRect(0, 0, 1024, 280);
    ctx.strokeStyle = '#b06cff'; ctx.lineWidth = 14; ctx.strokeRect(16, 16, 992, 248);
    ctx.fillStyle = '#f6eeff'; ctx.font = `800 212px ${FONT}`; ctx.fillText('OVERHAUL', 512, 150, 930);
    // the price board
    ctx.fillStyle = '#0f0b16'; ctx.fillRect(0, 290, 700, 300);
    ctx.strokeStyle = '#8a4be0'; ctx.lineWidth = 10; ctx.strokeRect(10, 300, 680, 280);
    ctx.fillStyle = '#ffe9a0'; ctx.font = `800 150px ${FONT}`; ctx.fillText(String(price), 350, 385, 620);
    ctx.fillStyle = '#e3d6f7'; ctx.font = `700 58px ${FONT}`;
    ctx.fillText('DOUBLE DAMAGE', 350, 482, 620); ctx.fillText('BIGGER MAGAZINE', 350, 540, 620);
    // the emblem: a gear round a II
    ctx.fillStyle = '#21083f'; ctx.fillRect(714, 290, 300, 300);
    ctx.save(); ctx.translate(864, 440);
    ctx.fillStyle = '#b06cff';
    for (let k = 0; k < 10; k++) { ctx.save(); ctx.rotate(k * Math.PI / 5); ctx.fillRect(-20, -136, 40, 50); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, 0, 108, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#21083f'; ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6eeff'; [-24, 24].forEach((x) => ctx.fillRect(x - 11, -46, 22, 92)); [-46, 34].forEach((y) => ctx.fillRect(-52, y, 104, 12));
    ctx.restore();
    // behind the gun: a lit board with a gunsmith's tools hung on it
    const g = ctx.createRadialGradient(512, 812, 30, 512, 812, 560);
    g.addColorStop(0, '#a873f5'); g.addColorStop(0.5, '#5a2aa3'); g.addColorStop(1, '#1d0b3a');
    ctx.fillStyle = g; ctx.fillRect(0, 600, 1024, 424);
    ctx.fillStyle = 'rgba(15,5,32,0.45)';
    for (let x = 32; x < 1024; x += 48) for (let y = 632; y < 1024; y += 48) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = ctx.strokeStyle = 'rgba(16,5,34,0.85)'; ctx.lineWidth = 16;
    const tool = (x, draw) => { ctx.save(); ctx.translate(x, 660); draw(); ctx.restore(); };
    tool(110, () => { ctx.fillRect(-9, 30, 18, 170); ctx.fillRect(-46, 0, 92, 40); });                       // a mallet
    tool(240, () => { ctx.fillRect(-14, 0, 28, 80); ctx.fillRect(-5, 80, 10, 120); });                       // a screwdriver
    tool(350, () => { ctx.beginPath(); ctx.arc(0, 26, 24, 0.9, Math.PI * 2 + 0.3 - 1.3); ctx.stroke(); ctx.fillRect(-9, 48, 18, 150); });   // a spanner
    tool(674, () => { for (let k = 0; k < 4; k++) ctx.fillRect(-42 + k * 26, 0, 11, 90 + k * 26); });       // punches
    tool(800, () => { ctx.fillRect(-15, 0, 30, 60); ctx.beginPath(); ctx.moveTo(-15, 66); ctx.lineTo(15, 66); ctx.lineTo(5, 210); ctx.lineTo(-5, 210); ctx.fill(); });   // a file
    tool(920, () => { ctx.beginPath(); ctx.arc(0, 40, 40, 0, Math.PI * 2); ctx.stroke(); ctx.fillRect(-8, 84, 16, 110); });   // a gauge
  }, { clamp: true });
}

/** A soft round glow, for the sparks' flash and the finished gun. */
function glow(color, w, h) {
  const map = Assets.canvasTex(64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  }, { clamp: true });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.set(w, h, 1); s.visible = false;
  return s;
}

/** Where each beat lands on a gun held at the bore's height: [x, y], on top of whatever is there. */
function strikes(gun) {
  gun.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gun), v = new THREE.Vector3(), w = box.max.x - box.min.x;
  const at = ALONG.map((k, i) => [i % 2 ? Math.max(0.05, box.min.x + k * w) : Math.min(-0.05, box.min.x + k * w), -Infinity]);
  gun.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      for (const s of at) if (Math.abs(v.x - s[0]) < 0.035 && v.y > s[1]) s[1] = v.y;
    }
  });
  at.forEach((s) => { s[1] = BORE + (s[1] > -1 ? s[1] : 0.03); });
  return { at, w, half: Math.max(-box.min.z, box.max.z) };
}

function body(price) {
  const group = new THREE.Group(), k = kit(), signs = kit();
  const [W, H, D] = SIZE, purple = C(0x6a35b0), deep = C(0x2c1650);
  const box = (w, h, d) => Assets.chamferBox(w, h, d, 0.018);
  // The cabinet: drawers either side of the price board, a grille under it
  k.put(Assets.boxGeo(W - 0.04, 0.1, 0.66), IRON, 0, 0.05, 0);
  k.put(box(W, 0.66, 0.7), purple, 0, 0.43, 0);
  [-1, 1].forEach((s) => [0.22, 0.43, 0.64].forEach((y) => {
    k.put(Assets.boxGeo(0.3, 0.185, 0.02), deep, s * 0.465, y, -0.35);
    k.put(Assets.cylGeo(0.007, 0.007, 0.17, 6), STEEL, s * 0.465, y + 0.035, -0.363, { rz: Math.PI / 2 });
  }));
  k.put(Assets.boxGeo(0.56, 0.2, 0.012), BLACK, 0, 0.24, -0.348);
  [0.17, 0.21, 0.25, 0.29].forEach((y) => k.put(Assets.boxGeo(0.54, 0.014, 0.014), BOLT, 0, y, -0.355, { rx: 0.5 }));
  // The worktop, with the cradle's rails
  k.put(Assets.boxGeo(W, 0.04, D), IRON, 0, 0.78, 0);
  [-0.16, 0.16].forEach((x) => k.put(Assets.boxGeo(0.028, 0.02, 0.68), STEEL, x, 0.808, 0));
  // Four posts (open at the sides, so the gun shows from there too), the back, the head
  [-1, 1].forEach((s) => [-0.29, 0.29].forEach((z) => {
    k.put(box(0.06, 0.6, 0.12), purple, s * 0.614, 1.1, z);
    k.put(Assets.cylGeo(0.014, 0.018, 0.012, 6), BOLT, s * 0.614, 0.86, z + Math.sign(z) * 0.064, { rx: Math.sign(z) * Math.PI / 2 });
  }));
  k.put(Assets.boxGeo(W - 0.12, 0.58, 0.04), IRON, 0, 1.09, 0.32);
  k.put(box(W, 0.4, 0.72), purple, 0, H - 0.2, 0);
  k.put(Assets.boxGeo(1.12, 0.012, 0.085), BLACK, 0, 1.378, 0);           // the slot the tools run in
  [-1, 1].forEach((s) => k.put(Assets.boxGeo(1.12, 0.03, 0.02), STEEL, 0, 1.368, s * 0.055));
  BEATS.forEach((_, i) => k.put(Assets.boxGeo(0.1, 0.03, 0.012), BLACK, 0.45 - i * 0.15, 1.407, -0.358));   // the lamps' sockets
  group.add(k.mesh(metal()));

  signs.put(decal(1.2, 0.328, SIGN, 1024), WHITE, 0, 1.597, -0.365);
  signs.put(decal(0.52, 0.223, PRICE, 1024), WHITE, 0, 0.53, -0.355);
  signs.put(decal(1.17, 0.55, BACK, 1024), WHITE, 0, 1.09, 0.295);
  // (on both flanks: in the A350 it is first seen from along the aisle)
  [-1, 1].forEach((s) => {
    const x = s * (W / 2 + 0.004), ry = -s * Math.PI / 2;
    signs.put(decal(0.67, 0.183, SIGN, 1024), WHITE, x, H - 0.115, 0, { ry });
    signs.put(decal(0.17, 0.17, EMBLEM, 1024), WHITE, x, H - 0.3, 0, { ry });
  });
  const lit = litMat(art(price));
  group.add(signs.mesh(lit, false));
  return { group, lit };
}

export function buildOverhaul(price) {
  const { group, lit } = body(price);
  const part = (fill, parent = group) => { const k = kit(); fill(k); const m = k.mesh(metal(), false); parent.add(m); return m; };
  const bright = new THREE.MeshBasicMaterial({ color: 0xdcc4ff, toneMapped: false });

  // The lamps, one more lit at each beat (six vertices each, drawn as far as the count)
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(BEATS.flatMap((_, i) => {
    const l = 0.492 - i * 0.15, r = l - 0.084, y0 = 1.397, y1 = 1.417, z = -0.369;
    return [l, y0, z, r, y1, z, l, y1, z, l, y0, z, r, y0, z, r, y1, z];
  }), 3));
  const lamps = new THREE.Mesh(lampGeo, bright);
  group.add(lamps);

  // The tools, their tips at the origin
  const shaft = (k) => { k.put(Assets.cylGeo(0.016, 0.016, 0.42, 10), STEEL, 0, 0.33, 0); k.put(Assets.boxGeo(0.066, 0.07, 0.066), IRON, 0, 0.1, 0); };
  const tools = [
    part((k) => { shaft(k); k.put(Assets.cylGeo(0.018, 0.003, 0.068, 8), C(0xe8c26a), 0, 0.034, 0); }),
    part((k) => { shaft(k); k.put(Assets.cylGeo(0.018, 0.018, 0.04, 8), BOLT, 0, 0.05, 0); k.put(Assets.cylGeo(0.03, 0.026, 0.035, 12), STEEL, 0, 0.0175, 0); })
  ];

  // The cradle, and its jaws: [x side, z side]
  const cradle = new THREE.Group();
  group.add(cradle);
  part((k) => {
    k.put(Assets.boxGeo(0.52, 0.02, 0.34), IRON, 0, 0.83, 0);
    [-0.16, 0.16].forEach((x) => k.put(Assets.boxGeo(0.05, 0.012, 0.3), BOLT, x, 0.845, 0));
  }, cradle);
  const jaws = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({
    sx, sz, mesh: part((k) => {
      k.put(Assets.boxGeo(0.03, 0.25, 0.016), BOLT, 0, 0.965, sz * 0.022);
      k.put(Assets.boxGeo(0.055, 0.04, 0.028), C(0x9a63e8), 0, BORE - 0.015, sz * 0.014);
    }, cradle)
  }));

  const hold = new THREE.Group(), flash = glow(0xe9d6ff, 0.42, 0.42), halo = glow(VIOLET, 1, 0.6);
  group.add(hold, flash, halo);
  // The gun's own shape again in violet light, over it
  const charge = new THREE.MeshBasicMaterial({ color: 0x5a1cff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false });

  let hits = null, done = 0, guns = [];
  const _p = new THREE.Vector3(), _n = new THREE.Vector3();

  function rest() {
    hits = null; done = 0; guns = [];
    cradle.position.z = TRAY;
    tools.forEach((m, j) => m.position.set(j ? PARK : -PARK, TIP, 0));
    jaws.forEach((w) => w.mesh.position.set(w.sx * 0.12, 0, w.sz * 0.13));
    lampGeo.setDrawRange(0, 0);
    flash.visible = halo.visible = false;
    lit.emissiveIntensity = 0.85;
  }

  function unload() {
    while (hold.children.length) hold.remove(hold.children[0]);
    rest();
  }

  function load(gun, made) {
    unload();
    guns = [gun, made];
    guns.forEach((g) => { g.rotation.y = -Math.PI / 2; g.position.set(0, 0, 0); });
    const box = new THREE.Box3().setFromObject(gun);
    guns.forEach((g) => { g.position.x = -(box.min.x + box.max.x) / 2; });
    hits = strikes(gun);                                       // (before it hangs in the machine: in its own space)
    const meshes = [];
    guns.forEach((g) => g.traverse((o) => { if (o.isMesh) meshes.push(o); }));
    meshes.forEach((o) => { const m = new THREE.Mesh(o.geometry, charge); m.renderOrder = 1; o.add(m); });
    hold.add(gun, made);
    halo.scale.set(hits.w + 0.35, 0.55, 1);
    update(0);
  }

  /** A blow lands: sparks out of the front, orange off the steel and violet. */
  function strike(i) {
    group.updateWorldMatrix(true, false);
    _p.set(hits.at[i][0], hits.at[i][1], 0);
    flash.position.copy(_p).setZ(-0.05);
    group.localToWorld(_p);
    _n.set(0, 0.5, -0.8).transformDirection(group.matrixWorld);
    Effects.sparks(_p, _n, 0xffc060, 7);
    Effects.sparks(_p, _n, VIOLET, 5);
  }

  function update(t) {
    if (!hits) return;
    const end = ZM.upgradeTime;
    // In on the cradle, out again, then up and forward
    const inn = ease(t, 0, 0.24), out = ease(t, end - 0.4, 0.36), up = ease(t, end - 0.2, 0.7), set = ease(t, 0, 0.14);
    cradle.position.z = TRAY * (1 - inn + out);
    hold.position.set(0, BORE + 0.08 * (1 - set) + 0.07 * up, 0);
    hold.position.z = (cradle.position.z + (FRONT - TRAY) * (1 - set)) * (1 - up) + FRONT * up;
    const after = Math.max(0, t - end - 0.5);
    hold.position.y += Math.sin(after * 2) * 0.012;
    hold.rotation.y = Math.sin(after * 1.3) * 0.12;
    // The clamps
    const shut = ease(t, 0.17, 0.12) * (1 - ease(t, end - 0.5, 0.14)), spread = Math.min(0.2, hits.w * 0.2);
    jaws.forEach((w) => w.mesh.position.set(w.sx * spread, 0, w.sz * (0.13 + (hits.half - 0.004 - 0.13) * shut)));
    // The tools: each goes to its next place, down fast onto the beat, up slower
    tools.forEach((m, j) => {
      let x = j ? PARK : -PARK, y = TIP;
      for (let i = j; i < BEATS.length; i += 2) {
        const b = BEATS[i], [hx, hy] = hits.at[i];
        x += (hx - x) * ease(t, i < 2 ? b - 0.3 : b - 0.5, i < 2 ? 0.2 : 0.38);
        y -= (TIP - hy) * ease(t, b - 0.09, 0.09) * (1 - ease(t, b + 0.05, 0.17));
      }
      x += ((j ? PARK : -PARK) - x) * ease(t, BEATS[6] + 0.22, 0.35);
      m.position.set(x, y, 0);
      m.rotation.y = j ? 0 : t * 30;
    });
    // The beats
    const n = BEATS.filter((b) => t >= b).length;
    if (n > done) strike(n - 1);
    done = n;
    const since = n ? t - BEATS[n - 1] : 9, pulse = Math.exp(-since * 11);
    flash.visible = pulse > 0.03; flash.material.opacity = pulse;
    lampGeo.setDrawRange(0, n * 6);
    lit.emissiveIntensity = 0.85 + 0.35 * pulse;
    // It charges up beat by beat. The last blow's flash hides the change to the engraved gun, whose own lines glow from then on
    const breathe = up * Math.sin(after * 3) * 0.06, finished = n === BEATS.length;
    guns[0].visible = !finished; guns[1].visible = finished;
    charge.opacity = finished ? 0.03 + 0.5 * pulse : 0.03 * n + 0.35 * pulse;
    halo.visible = up > 0; halo.material.opacity = 0.4 * up + breathe;
    halo.position.set(0, hold.position.y - 0.03, hold.position.z + 0.12);
  }

  rest();
  return { group, load, unload, update };
}
