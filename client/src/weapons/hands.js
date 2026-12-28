/**
 * First-person hands and forearms (viewmodel only).
 *
 * Each gun's info.hands describes wrist position, palm and finger directions,
 * finger pose and elbow for both hands; addHands() builds and orients them.
 * poseArm(arm, hand, elbow) lays a forearm (cuff and sleeve) from a hand toward its elbow;
 * Viewmodel calls it every frame after moving the hands.
 *
 * The gloves and cuffs are signed-distance shapes (glove-shape.js), meshed once per side and pose by the workers
 * behind meshes.js; prewarmHands() orders the usual ones.
 *
 * The forearm (makeArm) carries the glove's gauntlet cuff with its hook-and-loop strap (another SDF
 * mesh, cached per side and watch; the left one has a watch) and the combat-shirt sleeve above it: an
 * oval tube (wider across the wrist than through it, swelling toward the elbow) with compression folds
 * over the cuff, a rolled hem, ripstop and a camouflage print. The cuff lives on the forearm, not the
 * hand, so a bent wrist never pushes it out of the sleeve. poseArm() puts the arm at the wrist, aims it
 * at the elbow and rolls it with the hand, so its oval follows the wrist.
 *
 * The poses themselves are in poses.js, each fitted to its gun with tools/fit/close-hand.mjs, which
 * also prints the hand's spec for the model file (its elbow placed from the wrist's bend).
 *
 * Local frame of a hand: wrist at the origin, palm faces -X, fingers extend
 * along -Z and curl toward the palm (positive rotation about Y). side = +1 for
 * the right hand, -1 for the left (the thumb is on the +Y side of the right hand).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M } from './kit.js';
import { POSES, PREWARM } from './poses.js';
import { gloveMaterial } from './glove-material.js';
import { meshFor, order } from './meshes.js';

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// ---- materials -------------------------------------------------------------------------------

/** Ripstop camouflage for the sleeves (an original four-colour blotch print; tiles round the arm). */
let sleeveMat = null;
function sleeve() {
  if (sleeveMat) return sleeveMat;
  const P = [lin(0x5c5a43), lin(0x7b6d50), lin(0x3f3e2e), lin(0x4d3d2d)];
  const camo = Assets.pixelTex(256, (u, v) => {
    const a = Assets.fbm(u * 5, v * 5, 5, 41, 4), b = Assets.fbm(u * 7 + 3, v * 7, 7, 77, 4), c = Assets.fbm(u * 9, v * 9 + 5, 9, 13, 3);
    let p = P[0];
    if (a > 0.56) p = P[1];
    if (b > 0.6) p = P[2];
    if (c > 0.63) p = P[3];
    const n = 0.9 + Assets.fbm(u * 64, v * 64, 64, 5, 2) * 0.2;
    // (linear colours back to sRGB bytes for the canvas)
    return p.map((l) => Math.round(255 * Math.pow(l * n, 1 / 2.2)));
  });
  camo.repeat.set(1, 0.5);   // (the bump map shares the colour map's repeat)
  const rip = Assets.pixelTex(256, (u, v, x, y) => {
    const grid = (x % 16 === 0 || y % 16 === 0) ? 200 : 0;
    const tw = ((x + y) % 3 === 0 ? 150 : 110) + Assets.hash(x, y, 3) * 40;
    const g = Math.max(grid, tw) * 0.8 + Assets.fbm(u * 8, v * 8, 8, 9, 3) * 50;
    return [g, g, g];
  }, { srgb: false });
  sleeveMat = new THREE.MeshStandardMaterial({ map: camo, bumpMap: rip, bumpScale: 0.0012, roughness: 0.94, metalness: 0 });
  sleeveMat.envMapIntensity = 0.4;
  return sleeveMat;
}

// ---- the glove -------------------------------------------------------------------------------

/** Watch head on the back of the left wrist (on the forearm's cuff): steel case, bezel, crown, a dark dial with lume. */
let dialMat = null;
function addWatch(arm) {
  if (!dialMat) {
    const dial = Assets.canvasTex(128, (ctx, w) => {
      ctx.fillStyle = '#0d1115'; ctx.fillRect(0, 0, w, w);
      ctx.translate(w / 2, w / 2);
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.rotate((i / 12) * Math.PI * 2);
        ctx.fillStyle = i % 3 ? '#c9d2c4' : '#e8f2d8';
        ctx.fillRect(-(i % 3 ? 2 : 4), -56, i % 3 ? 4 : 8, i % 3 ? 10 : 16);
        ctx.restore();
      }
      ctx.strokeStyle = '#dfe8d6'; ctx.lineCap = 'round';
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -24); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-12, -44); ctx.stroke();
      ctx.strokeStyle = '#e0533b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(30, 40); ctx.stroke();
      ctx.fillStyle = '#9aa39a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    }, { clamp: true });
    dialMat = new THREE.MeshStandardMaterial({ map: dial, roughness: 0.25, metalness: 0.1, emissive: 0x152015, emissiveIntensity: 0.6 });
  }
  const g = new THREE.Group();
  g.position.set(0.0262, 0.02, 0);
  g.rotation.z = -Math.PI / 2;   // the case's axis along +X, out of the back of the wrist (its +X toward the hand)
  const steel = M.steel;
  const mk = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  mk(Assets.latheGeo('watch_case', [[0, 0], [0.0118, 0], [0.0128, 0.0015], [0.0128, 0.0042], [0.0118, 0.0056], [0, 0.0056]], 32), steel).rotation.x = Math.PI / 2;
  mk(Assets.getGeo('watch_bezel', () => new THREE.TorusGeometry(0.0112, 0.0014, 8, 36)), M.steelDark, 0.006).rotation.x = Math.PI / 2;
  const face = mk(Assets.getGeo('watch_dial', () => new THREE.CircleGeometry(0.0098, 32)), dialMat, 0.0058);
  face.rotation.x = -Math.PI / 2;
  const crown = mk(Assets.cylGeo(0.0018, 0.0018, 0.003, 10), steel, 0.003);
  crown.rotation.z = Math.PI / 2; crown.position.x = 0.0135;
  arm.add(g);
}

/**
 * A gloved hand in pose poseName (POSES); side +1 right, -1 left. The fingers never move once posed,
 * so each hand is meshed once per pose and shared.
 */
export function makeHand(side, poseName) {
  const hand = new THREE.Group();
  hand.add(new THREE.Mesh(meshFor(`hand|${side}|${POSES[poseName] ? poseName : 'wrap'}`), gloveMaterial()));
  return hand;
}

/** Have the workers mesh the usual gloves (meshes.js); one that isn't ready when a weapon is equipped is finished at once. */
export function prewarmHands() { order(['cuff|1|false', 'cuff|-1|true', ...PREWARM.map(([side, pose]) => `hand|${side}|${pose}`)]); }

const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
/** Orient a hand from world-space palm-normal and finger directions. */
export function orientHand(hand, palm, fingers) {
  _bx.set(-palm[0], -palm[1], -palm[2]).normalize();
  _bz.set(-fingers[0], -fingers[1], -fingers[2]);
  _bz.addScaledVector(_bx, -_bz.dot(_bx)).normalize();
  _by.crossVectors(_bz, _bx);
  _bm.makeBasis(_bx, _by, _bz);
  hand.quaternion.setFromRotationMatrix(_bm);
}

// ---- the sleeve ------------------------------------------------------------------------------

const SLEEVE_LEN = 0.3;
/**
 * The sleeve along +Y from its hem (y 0) to a closed end past the elbow; its oval is thinner along X
 * (through the wrist) than along Z (across it).
 */
function sleeveGeometry() {
  return Assets.getGeo('vm_sleeve2', () => {
    const NU = 40, rows = [];
    const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    // hem: the inside lip, the rolled edge, then the sleeve
    rows.push({ y: 0.012, k: 0.86, inner: true }, { y: 0.0015, k: 0.9, inner: true }, { y: 0, k: 0.97 }, { y: 0.002, k: 1.02 });
    for (let i = 0; i <= 34; i++) rows.push({ y: 0.006 + (SLEEVE_LEN - 0.006) * Math.pow(i / 34, 1.25), k: 1 });
    // closed end
    for (let i = 1; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; rows.push({ y: SLEEVE_LEN + 0.03 * Math.sin(a), k: Math.cos(a) * 0.98 + 0.02 }); }
    const pos = [], uv = [];
    rows.forEach((r) => {
      const y = r.y, v = Math.min(1, y / SLEEVE_LEN);
      const a0 = 0.0298 + 0.012 * ss(0.05, 1, v) + 0.003 * Math.sin(Math.PI * Math.min(1, v * 1.3));
      const b0 = 0.0355 + 0.012 * ss(0.05, 1, v) + 0.003 * Math.sin(Math.PI * Math.min(1, v * 1.3));
      for (let j = 0; j <= NU; j++) {
        const th = (j / NU) * Math.PI * 2;
        let d = 0;
        if (!r.inner) {
          // compression folds above the cuff, leaning round the arm, fading toward the elbow
          const bunch = 1 - ss(0.03, 0.16, y);
          d += 0.0021 * bunch * Math.sin(y / 0.017 * Math.PI * 2 + 1.7 * Math.sin(th + 0.6) + 0.9 * Math.sin(2 * th + 1.3));
          d += 0.0009 * Math.sin(3 * th + y * 9) + 0.0007 * Math.sin(5 * th - y * 14);
          d += y < 0.016 ? 0.0012 * (1 - y / 0.016) : 0;   // the hem's roll
          d -= 0.0012 * Math.pow(Math.max(0, Math.cos(th - Math.PI)), 24);   // seam along the underside
        }
        const k = r.k;
        pos.push(Math.cos(th) * (a0 + d) * k, y, Math.sin(th) * (b0 + d) * k);
        uv.push(j / NU, y / 0.1);
      }
    });
    const idx = [];
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < NU; j++) {
      const a = r * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // the seam column shares its normals
    const n = g.attributes.normal;
    for (let r = 0; r < rows.length; r++) {
      const a = r * (NU + 1), b = a + NU;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  });
}

const SLEEVE_GAP = 0.042;   // the sleeve's hem sits this far up the forearm, so the glove's cuff shows

/** The forearm from the wrist up: the glove's cuff (and the watch on the left), then the sleeve. */
function makeArm(side, watch) {
  const arm = new THREE.Group();
  arm.add(new THREE.Mesh(meshFor(`cuff|${side}|${!!watch}`), gloveMaterial()));
  const sl = new THREE.Mesh(sleeveGeometry(), sleeve());
  sl.position.y = SLEEVE_GAP;
  arm.add(sl);
  if (watch) addWatch(arm);
  return arm;
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
/** Lay a forearm from a hand's wrist toward its elbow, rolled so the cuff's and sleeve's oval follows the wrist. */
export function poseArm(arm, hand, elbow) {
  _d.subVectors(elbow, hand.position).normalize();
  _a.copy(hand.position);
  _x.set(1, 0, 0).applyQuaternion(hand.quaternion);
  _x.addScaledVector(_d, -_x.dot(_d));
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0).addScaledVector(_d, -_d.x);
  _x.normalize();
  _z.crossVectors(_x, _d);
  _m.makeBasis(_x, _d, _z);
  arm.quaternion.setFromRotationMatrix(_m);
  arm.position.copy(_a);
}

export function addHands(root, parts, spec) {
  if (!spec) return;
  const mk = (key, side, watch) => {
    const s = spec[key];
    if (!s) return;
    const hand = makeHand(side, s.pose);
    hand.position.fromArray(s.pos);
    orientHand(hand, s.palm, s.fingers);
    root.add(hand);
    const arm = makeArm(side, watch);
    root.add(arm);
    const elbow = new THREE.Vector3().fromArray(s.elbow);
    parts[key + 'Hand'] = hand; parts[key + 'Arm'] = arm;
    parts[key + 'Base'] = { pos: hand.position.clone(), quat: hand.quaternion.clone(), elbow };
    poseArm(arm, hand, elbow);
  };
  mk('right', 1, false);
  mk('left', -1, true);
}
