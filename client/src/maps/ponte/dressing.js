/**
 * Post-war set dressing on the deck: Portuguese radiation warnings, fallout-
 * shelter signs over each team's rear door, scorch marks, and where the broken
 * deck, barriers and blast holes go (built in wreckage.js).
 * The street party's bunting hangs over the lanes (bunting).
 * Everything else sits against walls and railings, away from doorways and lanes.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, HALF_Z, OPS } from './layout.js';
import { ponteMats } from './materials.js';
import { barriers, crater, heap, HOLES, scorch } from './wreckage.js';

export function dressing(B, M) {
  const radiation = signMat(radiationTex()), shelter = signMat(shelterTex()), zone = signMat(zoneTex());
  const plate = HALF_Z + 0.21 - 0.016, wall = HALF_X - 0.016, back = OPS.front + OPS.depth;
  // On posts by the railings, on two of the steel plates, and on the container walls at the ends
  [[-26, -1], [24, -1], [-12, 1], [28, 1]].forEach(([x, sz]) => B.props.sign(x, sz * (HALF_Z - 0.35), sz < 0 ? 0 : Math.PI, radiation, { w: 0.9, h: 1.08, y: 2.2, post: true }));
  B.props.sign(20, plate, Math.PI, zone, { w: 2.0, h: 1.0, y: 1.6 });
  B.props.sign(-20, -plate, 0, zone, { w: 2.0, h: 1.0, y: 1.6 });
  [-1, 1].forEach((s) => B.props.sign(s * wall, -3.5, s < 0 ? Math.PI / 2 : -Math.PI / 2, radiation, { w: 0.9, h: 1.08, y: 2.3 }));
  // Fallout-shelter sign above each building's rear door (the team spawn exit)
  [-1, 1].forEach((s) => B.props.sign(s * (back + 0.016), 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, shelter, { w: 0.75, h: 0.9, y: 2.85 }));

  // Scorch marks on the lanes
  [[-10.2, 7.8, 5, 0.3], [10.8, -10.2, 4.5, 1.2], [-13.2, -15, 4, 2.0], [15, 14.4, 4.5, 2.6], [4.2, 21, 5, 0.9],
    [-4.8, -18.6, 4, 1.7], [-26.4, 19.2, 3.5, 0.5], [25.2, -19.8, 3.5, 2.2]]
    .forEach(([x, z, size, rot]) => scorch(B, x, z, size, rot));

  // Broken deck against the railings and concrete barriers knocked over (low cover), loose debris by the walls
  [[-31, -24.4, 1.3, 0.9], [31, -24.4, 1.3, 0.9], [-25.6, 24.2, 1.2, 0.8], [25.6, 24.2, 1.2, 0.8]].forEach(([x, z, r, h], i) => heap(B, M, x, z, r, h, i + 3, { col: true }));
  [[-10.5, -24.1, 0.05], [10.5, -24.1, -0.08], [-9.8, 23.9, 3.2], [9.2, 23.9, 3.08]].forEach(([x, z, ry], i) => barriers(B, M, x, z, ry, i));
  [[-17.6, 8.9], [17.6, -8.9], [-4.3, -25.2], [14.6, 25.1]].forEach(([x, z], i) => heap(B, M, x, z, 0.6, 0.2, i + 20));
  // Blast holes through the road in the yards
  HOLES.forEach((_, i) => crater(B, M, i));
}

/**
 * Street-party bunting, as Lisbon hangs in June: strings of paper flags from the houses to the lamp posts and
 * across the lanes over the bus, all well above anyone's head.
 */
export function bunting(B, M) {
  const cloth = ponteMats().cloth, colours = [0xe2483d, 0xf2c53d, 0x3f9a5a, 0x3b7fd0, 0xf0ece0, 0xe87fb0];
  const string = (a, b, sag) => {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length(), n = Math.round(len / 0.55);
    const at = (t) => A.clone().addScaledVector(D, t).setY(A.y + D.y * t - sag * 4 * t * (1 - t));
    const along = D.clone().setY(0).normalize().multiplyScalar(0.15), pos = colours.map(() => []), rope = [];
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n), k = i % colours.length, lean = (Assets.hash(i, n, 3) - 0.5) * 0.16;
      pos[k].push(p.x - along.x, p.y, p.z - along.z, p.x - along.z * lean * 4, p.y - 0.36, p.z + along.x * lean * 4, p.x + along.x, p.y, p.z + along.z);
    }
    for (let i = 0; i < 12; i++) {
      const p = at(i / 12), q = at((i + 1) / 12);
      rope.push(p.x, p.y + 0.012, p.z, p.x, p.y - 0.012, p.z, q.x, q.y + 0.012, q.z, q.x, q.y + 0.012, q.z, p.x, p.y - 0.012, p.z, q.x, q.y - 0.012, q.z);
    }
    const lay = (list, tint) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((list.length / 3) * 2).fill(0.5), 2));
      g.computeVertexNormals();
      B.vis(g, cloth, 0, 0, 0, { tint, keepUV: true, cast: false, ao: false });
    };
    pos.forEach((list, k) => { if (list.length) lay(list, colours[k]); });
    lay(rope, 0x4a4640);
  };
  const x = OPS.front - 0.4, z = OPS.halfZ + 0.3, y = OPS.height + 0.05, lamp = HALF_Z - 0.7;
  [-1, 1].forEach((s) => {
    string([s * x, y, -z], [s * 16, 7.4, -lamp], 1.0);                       // to a lamp post on the north kerb
    string([s * x, y, z], [s < 0 ? -8 : 8, 7.4, lamp], 1.1);                 // and one on the south kerb
  });
  [-1, 1].forEach((sz) => string([-x, y, sz * z], [x, y, sz * z * (sz > 0 ? 0.5 : 1)], 1.1));   // house to house, over the lanes
}

const signMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });

/** Grime and rust over a sign canvas. */
function weather(ctx, w, h, seed) {
  for (let i = 0; i < 14; i++) {
    const x = Assets.hash(i, 1, seed) * w, y = Assets.hash(i, 2, seed) * h, r = 10 + Assets.hash(i, 3, seed) * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 3 ? 'rgba(60,45,30,0.35)' : 'rgba(110,55,25,0.45)'); g.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Yellow trefoil warning: PERIGO · RADIAÇÃO. */
function radiationTex() {
  return Assets.canvasTex(400, (ctx, w, h) => {
    ctx.fillStyle = '#d2b02c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 14; ctx.strokeRect(10, 10, w - 20, h - 20);
    const cx = w / 2, cy = 175, r0 = 26;
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(cx, cy, r0, 0, Math.PI * 2); ctx.fill();
    [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].forEach((a) => {
      ctx.beginPath(); ctx.arc(cx, cy, r0 * 4.6, a - Math.PI / 6, a + Math.PI / 6); ctx.arc(cx, cy, r0 * 1.5, a + Math.PI / 6, a - Math.PI / 6, true); ctx.closePath(); ctx.fill();
    });
    ctx.textAlign = 'center'; ctx.font = 'bold 64px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('PERIGO', cx, 360); ctx.font = 'bold 50px "Arial Narrow", Arial, sans-serif'; ctx.fillText('RADIAÇÃO', cx, 425, w - 60);
    weather(ctx, w, h, 4);
  }, { height: 480, clamp: true });
}

/** Fallout-shelter sign (three yellow triangles in a black disc): ABRIGO NUCLEAR. */
function shelterTex() {
  return Assets.canvasTex(400, (ctx, w, h) => {
    ctx.fillStyle = '#d2b02c'; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = 170, R = 140;
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d2b02c';
    [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].forEach((a) => {
      const px = cx + Math.cos(a) * R * 0.55, py = cy + Math.sin(a) * R * 0.55, s = R * 0.42;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) { const b = a + Math.PI + (k * 2 * Math.PI) / 3; ctx.lineTo(px + Math.cos(b) * s, py + Math.sin(b) * s); }
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = '#111'; ctx.fillRect(0, 330, w, h - 330);
    ctx.fillStyle = '#d2b02c'; ctx.textAlign = 'center'; ctx.font = 'bold 62px "Arial Narrow", Arial, sans-serif';
    ctx.fillText('ABRIGO', cx, 395); ctx.font = 'bold 40px "Arial Narrow", Arial, sans-serif'; ctx.fillText('NUCLEAR', cx, 445);
    weather(ctx, w, h, 7);
  }, { height: 480, clamp: true });
}

/** Red-and-white notice: ZONA CONTAMINADA · ACESSO PROIBIDO. */
function zoneTex() {
  return Assets.canvasTex(600, (ctx, w, h) => {
    ctx.fillStyle = '#e4ddd0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9b2a22'; ctx.fillRect(0, 0, w, 110);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#efe8dc'; ctx.font = 'bold 76px "Arial Narrow", Arial, sans-serif'; ctx.fillText('ZONA CONTAMINADA', w / 2, 82, w - 40);
    ctx.fillStyle = '#1a1a1a'; ctx.font = 'bold 56px "Arial Narrow", Arial, sans-serif'; ctx.fillText('ACESSO PROIBIDO', w / 2, 190, w - 40);
    ctx.font = '32px "Arial Narrow", Arial, sans-serif'; ctx.fillText('Proteção Civil · Ponte 25 de Abril', w / 2, 255, w - 40);
    weather(ctx, w, h, 9);
  }, { height: 300, clamp: true });
}
