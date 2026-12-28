/**
 * Everything written on the station's trains and wagons, on one picture: destinations, numbers, notices, plates. The
 * numbers are made up and nothing carries a railway's logo.
 *
 * API: textMat(), board(name, w) (a flat board w wide with that text, facing +Z), area(name) (its corner of the picture,
 *      for train-kit.js patch()), cut(key, piece, w, W, H) (a board from another picture: signs.js). Draw them with
 *      keepUV: true.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const S = 1024;
/** Where each text is on the picture: [x, y, w, h] in pixels. */
const TEXT = {
  SINTRA: [0, 0, 512, 96], AZAMBUJA: [512, 0, 512, 96],
  2361: [0, 96, 256, 96], 2362: [256, 96, 256, 96], CABINA: [512, 96, 512, 96],
  LINHA: [0, 192, 1024, 176],
  SAIDA: [0, 368, 512, 104], NORMAS: [512, 368, 256, 144], 5631: [768, 368, 256, 96],
  'EVACUAÇÃO': [0, 512, 512, 96], REGIONAL: [512, 512, 512, 96],
  2299: [0, 608, 256, 96], 4011: [256, 608, 256, 96], LOTADO: [512, 608, 256, 176], CARRUAGEM: [768, 608, 256, 96],
  PLACA1: [0, 784, 512, 80], PLACA2: [512, 784, 512, 80], OBRAS: [0, 864, 512, 96], TARA: [512, 864, 512, 96],
};
const LINE = ['Sintra', 'Cacém', 'Amadora', 'Benfica', 'Sete Rios', 'Entrecampos', 'Oriente', 'Alverca', 'Azambuja'];

let mat = null;
export function textMat() {
  if (mat) return mat;
  const map = Assets.canvasTex(S, (ctx) => {
    const cell = (name, bg) => { const [x, y, w, h] = TEXT[name]; ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); return [x, y, w, h]; };
    const put = (t, x, y, size, fill, max) => { ctx.fillStyle = fill; ctx.font = `700 ${size}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y, max); };
    /** One line in the middle of its place. */
    const line = (name, size, bg, fg, t = name) => { const [x, y, w, h] = cell(name, bg); put(t, x + w / 2, y + h / 2 + 4, size, fg, w - 28); };
    for (const name of ['SINTRA', 'AZAMBUJA', 'EVACUAÇÃO', 'REGIONAL']) line(name, 74, '#0c0d0e', '#ffb02e');
    for (const name of ['2361', '2362']) line(name, 80, '#b8241c', '#f3f1ea');
    line('5631', 80, '#a92a20', '#f3f1ea'); line('2299', 84, '#e2a01c', '#17181a'); line('4011', 76, '#15171a', '#d9dcde');
    line('CARRUAGEM', 56, '#dfe2e2', '#23272b', '21 · 2.ª'); line('CABINA', 50, '#e7dfcd', '#2b2f34', 'ACESSO RESERVADO');
    line('SAIDA', 48, '#0f7a45', '#f4f6f2', 'SAÍDA DE EMERGÊNCIA'); line('OBRAS', 60, '#e9b51e', '#17181a', 'OBRAS NA VIA');
    line('PLACA1', 50, '#e8e6df', '#1d2023', 'LXTU 482 913 7'); line('PLACA2', 50, '#e8e6df', '#1d2023', 'TJOU 207 441 0');
    {
      const [x, y, w] = cell('TARA', '#e8e6df');
      put('TARA 21 400 kg', x + w / 2, y + 30, 38, '#1d2023', w - 30); put('CARGA MÁX. 58 t', x + w / 2, y + 70, 38, '#1d2023', w - 30);
    }
    {   // the suburban line and its stops, named above and below it in turn
      const [x, y, w, h] = cell('LINHA', '#b8241c'), a = x + 64, d = (w - 128) / (LINE.length - 1), mid = y + h / 2;
      ctx.fillStyle = '#f3f1ea'; ctx.fillRect(a, mid - 5, w - 128, 10);
      LINE.forEach((t, i) => {
        const here = t === 'Oriente';
        ctx.fillStyle = '#f3f1ea'; ctx.beginPath(); ctx.arc(a + i * d, mid, here ? 20 : 14, 0, 7); ctx.fill();
        ctx.fillStyle = here ? '#ffc63a' : '#b8241c'; ctx.beginPath(); ctx.arc(a + i * d, mid, here ? 13 : 8, 0, 7); ctx.fill();
        put(t, a + i * d, mid + (i % 2 ? 50 : -48), 42, here ? '#ffd25e' : '#f3f1ea', i % (LINE.length - 1) ? 2 * d - 30 : 122);
      });
    }
    {
      const [x, y, w] = cell('NORMAS', '#ece6d8');
      ctx.fillStyle = '#b8241c'; ctx.fillRect(x, y, w, 44); put('NÃO FUMAR', x + w / 2, y + 24, 32, '#f4f1ea', w - 20);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = '#8b867a'; ctx.fillRect(x + 22, y + 62 + i * 20, (0.55 + Assets.hash(i, 3, 3) * 0.32) * w, 7); }
    }
    {   // a sheet of paper taped to the evacuation train's doors
      const [x, y, w, h] = cell('LOTADO', '#efece2');
      put('LOTADO', x + w / 2, y + 62, 58, '#b8241c', w - 24); put('NÃO ABRIR', x + w / 2, y + 124, 36, '#24272a', w - 30);
      ctx.fillStyle = 'rgba(190,176,130,0.8)'; ctx.fillRect(x, y, 44, 16); ctx.fillRect(x + w - 44, y, 44, 16); ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(x, y + h / 2, w, 3);
    }
  }, { clamp: true });
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.5, envMapIntensity: 0.5 });
  return mat;
}
/** A flat board w wide showing the piece [x, y, w, h] (pixels) of a picture W by H, facing +Z. */
export const cut = (key, [x, y, sw, sh], w, W, H) => Assets.getGeo(`or-cut-${key}-${w}`, () => {
  const g = new THREE.PlaneGeometry(w, (w * sh) / sw), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * sw) / W, 1 - (y + (1 - uv.getY(i)) * sh) / H);
  return g;
});
export const board = (name, w) => cut(`train-${name}`, TEXT[name], w, S, S);
export const area = (name) => { const [x, y, w, h] = TEXT[name]; return [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S]; };
