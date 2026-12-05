/**
 * Post-war set dressing inside the play area: Portuguese radiation warnings,
 * fallout-shelter signs over each team's rear door, scorch marks and rubble
 * heaps. Everything sits against walls and fences, away from doorways and lanes.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, HALF_Z, OPS } from './layout.js';

export function dressing(B) {
  const radiation = signMat(radiationTex()), shelter = signMat(shelterTex()), zone = signMat(zoneTex());
  const fence = HALF_Z + 0.2 - 0.016, wall = HALF_X - 0.016, back = OPS.front + OPS.depth;
  // Blast fences (inner faces, on intact bays) and the hangar walls of the backyards
  [[-22, -1], [22, -1], [-18, 1], [22, 1]].forEach(([x, sz]) => B.props.sign(x, sz * fence, sz < 0 ? 0 : Math.PI, radiation, { w: 0.9, h: 1.08, y: 2.5 }));
  B.props.sign(-6, fence, Math.PI, zone, { w: 2.0, h: 1.0, y: 2.6 });
  B.props.sign(6, -fence, 0, zone, { w: 2.0, h: 1.0, y: 2.6 });
  [-1, 1].forEach((s) => B.props.sign(s * wall, -3.5, s < 0 ? Math.PI / 2 : -Math.PI / 2, radiation, { w: 0.9, h: 1.08, y: 2.3 }));
  // Fallout-shelter sign above each building's rear door (the team spawn exit)
  [-1, 1].forEach((s) => B.props.sign(s * (back + 0.016), 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, shelter, { w: 0.75, h: 0.9, y: 2.85 }));

  // Scorch marks on the aprons and lanes (clear of the painted markings)
  [[-10.2, 7.8, 5, 0.3], [10.8, -10.2, 4.5, 1.2], [-13.2, -15, 4, 2.0], [15, 14.4, 4.5, 2.6], [4.2, 21, 5, 0.9],
    [-4.8, -18.6, 4, 1.7], [-26.4, 19.2, 3.5, 0.5], [25.2, -19.8, 3.5, 2.2], [31.5, 11, 2.2, 1.0], [-31.5, -12.5, 2.2, 0.2]]
    .forEach(([x, z, size, rot]) => B.props.scorch(x, z, size, rot));

  // Rubble heaps against the fences (low cover), loose debris by the walls (walk-over)
  [[-31, -24.4, 1.3, 0.9], [31, -24.4, 1.3, 0.9], [-25.6, 24.2, 1.2, 0.8], [25.6, 24.2, 1.2, 0.8],
    [-10.5, -24.6, 1.0, 0.7], [10.5, -24.6, 1.0, 0.7], [-6.4, 24.4, 0.9, 0.6], [12.8, 24.4, 0.9, 0.6]]
    .forEach(([x, z, r, h], i) => B.props.rubble(x, z, r, h, i + 3, { col: true }));
  [[-17.6, 8.9], [17.6, -8.9], [-4.3, -25.2], [14.6, 25.1]].forEach(([x, z], i) => B.props.rubble(x, z, 0.6, 0.3, i + 20));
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
    ctx.fillText('PERIGO', cx, 360); ctx.font = 'bold 50px "Arial Narrow", Arial, sans-serif'; ctx.fillText('RADIAÇÃO', cx, 425);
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
    ctx.fillStyle = '#efe8dc'; ctx.font = 'bold 76px "Arial Narrow", Arial, sans-serif'; ctx.fillText('ZONA CONTAMINADA', w / 2, 82);
    ctx.fillStyle = '#1a1a1a'; ctx.font = 'bold 56px "Arial Narrow", Arial, sans-serif'; ctx.fillText('ACESSO PROIBIDO', w / 2, 190);
    ctx.font = '32px "Arial Narrow", Arial, sans-serif'; ctx.fillText('Proteção Civil · Base Aérea', w / 2, 255);
    weather(ctx, w, h, 9);
  }, { height: 300, clamp: true });
}
