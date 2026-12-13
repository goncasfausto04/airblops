/**
 * Lettering on the airport's vehicles: every text on one sheet, so they cost one draw call.
 * API: label(B, f, text, x, y, z, w, o) (a plane w wide facing the frame's +Z, or turned by o.ry; texts in LABELS only)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** text: [colour]. The sheet has two columns of eight; a label is 8 times as wide as high. */
const LABELS = {
  BOMBEIROS: '#f4f4ef', 'JET A-1': '#1a1d21', 'LIS 07': '#25303a', 'LIS 12': '#25303a', 'LIS 19': '#f4f4ef', 'LIS 24': '#25303a',
  'ÁGUA POTÁVEL': '#f4f4ef', '400 Hz · 90 kVA': '#25303a', 'NÃO FUMAR': '#c4241c', 'MAX 7 000 kg': '#1a1d21', 'PLACA 21': '#25303a', 'AEROPORTO DE LISBOA': '#1d4f91',
  'LISU 158 704 2': '#e8e6dc', 'LISU 402 118 9': '#e8e6dc', 'MEDEVAC 04': '#d8d6c2'
};
const NAMES = Object.keys(LABELS);
let mat = null;
function sheet(B) {
  if (mat) return mat;
  mat = B.decalMat(Assets.canvasTex(1024, (ctx) => {
    ctx.clearRect(0, 0, 1024, 512);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 52px Arial, sans-serif';
    NAMES.forEach((t, i) => { ctx.fillStyle = LABELS[t]; ctx.fillText(t, (i % 2) * 512 + 256, Math.floor(i / 2) * 64 + 34, 490); });
  }, { height: 512, clamp: true }));
  return mat;
}
export function label(B, f, text, x, y, z, w, o = {}) {
  const i = NAMES.indexOf(text);
  if (i < 0) return;
  const geo = Assets.getGeo(`label_${i}`, () => {
    const g = new THREE.PlaneGeometry(1, 0.125), uv = g.attributes.uv, col = i % 2, row = Math.floor(i / 2);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 2, 1 - (row + 1 - uv.getY(k)) / 8);
    return g;
  });
  f.vis(geo, sheet(B), x, y, z, { cast: false, keepUV: true, sx: w, sy: w, ry: o.ry || 0 });
}
