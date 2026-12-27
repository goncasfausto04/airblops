/**
 * Marks where teammates who bled out lie, so the others can find them and pay to bring them back
 * (index.js): a pair of dog tags floating over the body, seen through walls.
 *
 * API: initBodies(scene), markBodies(players, eye) (every frame: the ones to mark, { pos }), hideBodies()
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

let scene = null, mat = null;
const marks = [];

export function initBodies(s) { scene = s; }

function tagsTex() {
  return Assets.canvasTex(128, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(8,18,30,0.8)'; ctx.strokeStyle = '#6fc3ff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(44, 50); ctx.quadraticCurveTo(64, 4, 84, 50); ctx.stroke();   // the chain
    [[-0.22, 48], [0.22, 80]].forEach(([turn, x]) => {
      ctx.save(); ctx.translate(x, 72); ctx.rotate(turn);
      ctx.fillStyle = '#d9efff'; ctx.strokeStyle = '#12324a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -14, 13, Math.PI, 0); ctx.arc(0, 14, 13, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#12324a';
      ctx.beginPath(); ctx.arc(0, -19, 3, 0, Math.PI * 2); ctx.fill();
      [-6, 2, 10].forEach((y) => ctx.fillRect(-7, y, 14, 3));
      ctx.restore();
    });
  }, { clamp: true });
}

export function markBodies(players, eye) {
  while (marks.length < players.length) {
    mat = mat || new THREE.SpriteMaterial({ map: tagsTex(), transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 5;
    scene.add(s); marks.push(s);
  }
  marks.forEach((s, i) => {
    const p = players[i];
    s.visible = !!p;
    if (!p) return;
    s.position.set(p.pos.x, p.pos.y + 1.05 + Math.sin(performance.now() / 450) * 0.05, p.pos.z);
    s.scale.setScalar(Math.max(0.35, eye.distanceTo(s.position) * 0.035));   // far away it keeps its size on screen
  });
}

export function hideBodies() { marks.forEach((s) => { s.visible = false; }); }
