/**
 * What is written and painted round the station itself, on one picture: the departures screen, the printed timetables,
 * the café's name, menu and poster, its panel of painted tiles, the command post's map and papers, the station's own signs
 * (its name, line numbers, ways out). (The trains' words are in texts.js.) The café and the times are made up and nothing
 * carries a railway's logo.
 *
 * API: sign(name, w) (a flat board w wide with that piece, facing +Z), signMat(), screenMat() (the same picture, lit from
 *      behind). Draw them with keepUV: true.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { cut } from './texts.js';

const W = 2048, H = 2048;
/** Where each piece is on the picture: [x, y, w, h] in pixels. */
const PIECE = {
  PARTIDAS: [0, 0, 1024, 512], HORARIOS: [0, 512, 1024, 512],
  MURAL: [1024, 0, 1024, 512], CAFE: [1024, 512, 1024, 128],
  MENU: [1024, 640, 512, 384], NATA: [1536, 640, 256, 384], AVISO: [1792, 640, 256, 384],
  MAPA: [0, 1024, 1024, 640], POSTO: [1024, 1024, 1024, 128], NOME: [1024, 1152, 1024, 128],
  LINHA87: [1024, 1280, 512, 128], LINHA65: [1536, 1280, 512, 128], LINHA43: [1024, 1408, 512, 128], ATRIO: [1536, 1408, 512, 128],
  ELEVADOR: [1024, 1536, 512, 128], PASSAGEM: [1536, 1536, 512, 128],
  ORDENS: [0, 1664, 256, 384], ESTADO: [256, 1664, 512, 384], CAPAS: [768, 1664, 256, 384], JORNAIS: [1024, 1664, 1024, 128],
  RADIO: [1024, 1792, 512, 256], FECHADO: [1536, 1792, 256, 256], TENSAO: [1792, 1792, 256, 256],
};
const TRAINS = [
  ['18:52', 'SINTRA', '8', 'SUPRIMIDO'], ['18:58', 'AZAMBUJA', '5', 'SUPRIMIDO'], ['19:09', 'PORTO CAMPANHÃ', '4', 'SUPRIMIDO'],
  ['19:15', 'EVACUAÇÃO', '3', 'LOTADO'], ['19:20', 'FARO', '6', 'SUPRIMIDO'], ['19:34', 'TOMAR', '7', 'ATRASADO'],
];
const MENU = [['Café', '0,90'], ['Meia de leite', '1,40'], ['Galão', '1,60'], ['Pastel de nata', '1,30'], ['Tosta mista', '3,20'], ['Sopa do dia', '2,50']];
const rnd = Assets.hash;

let map = null, plain = null, lit = null;
const picture = () => (map ||= Assets.canvasTex(W, paint, { height: H, clamp: true }));
export function signMat() {
  return (plain ||= new THREE.MeshStandardMaterial({ vertexColors: true, map: picture(), roughness: 0.45, envMapIntensity: 0.5 }));
}
export function screenMat() {
  if (lit) return lit;
  lit = new THREE.MeshStandardMaterial({ vertexColors: true, map: picture(), emissive: 0xffffff, emissiveMap: picture(), emissiveIntensity: 0.7, roughness: 0.25, envMapIntensity: 0.5 });
  lit.userData.glow = 0;      // (light-volume.js: too dim to light the platform)
  return lit;
}
export const sign = (name, w) => cut(`sign-${name}`, PIECE[name], w, W, H);

function* paint(ctx) {
  const put = (t, x, y, font, fill, max, align = 'center') => { ctx.fillStyle = fill; ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y, max); };
  const sans = (size, weight = 700) => `${weight} ${size}px Arial, sans-serif`, serif = (size, style = 'italic 700') => `${style} ${size}px Georgia, 'Times New Roman', serif`;
  const on = (name, bg, draw) => {
    const [x, y, w, h] = PIECE[name];
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); draw(w, h); ctx.restore();
  };
  on('PARTIDAS', '#07090b', (w, h) => {
    ctx.fillStyle = '#1d5f8f'; ctx.fillRect(0, 0, w, 72);
    put('PARTIDAS', 26, 38, sans(46), '#f4f6f7', 330, 'left'); put('Departures', 330, 41, sans(30, 400), '#c4dbea', 220, 'left'); put('18:47', w - 26, 38, sans(48), '#f4f6f7', 180, 'right');
    ['Hora', 'Destino', 'Linha', 'Observações'].forEach((t, i) => put(t, [26, 180, 610, 716][i], 94, sans(23, 400), '#8fa1ad', 260, 'left'));
    TRAINS.forEach(([time, to, track, note], i) => {
      const y = 142 + i * 54, bad = note === 'SUPRIMIDO';
      if (i % 2 === 0) { ctx.fillStyle = '#10161b'; ctx.fillRect(0, y - 27, w, 54); }
      put(time, 26, y + 2, sans(38), '#ffb734', 130, 'left'); put(to, 180, y + 2, sans(38), '#ffb734', 400, 'left');
      put(track, 640, y + 2, sans(38), '#ffb734', 50); put(note, 716, y + 2, sans(36), bad ? '#ff5a45' : '#ffe08a', 290, 'left');
    });
    ctx.fillStyle = '#a3201a'; ctx.fillRect(0, h - 66, w, 66);
    put('ESTAÇÃO ENCERRADA  ·  SIGA AS INDICAÇÕES DOS MILITARES', w / 2, h - 31, sans(33), '#fff1e6', w - 40);
  });
  on('HORARIOS', '#3b4349', (w) => {
    // three printed sheets behind glass, a notice taped over the last
    ['Linha de Sintra', 'Linha da Azambuja', 'Longo curso'].forEach((title, i) => {
      const x = 22 + i * 332, sw = 316;
      ctx.fillStyle = '#ece9df'; ctx.fillRect(x, 20, sw, 472); ctx.fillStyle = ['#b8241c', '#2b7a4b', '#1d5f8f'][i]; ctx.fillRect(x, 20, sw, 50);
      put(title, x + 14, 47, sans(29), '#f7f5ee', sw - 28, 'left');
      for (let r = 0; r < 19; r++) {
        if (r % 2) { ctx.fillStyle = 'rgba(40,60,80,0.10)'; ctx.fillRect(x + 8, 82 + r * 21, sw - 16, 21); }
        ctx.fillStyle = '#3a4046'; ctx.fillRect(x + 14, 90 + r * 21, 50 + rnd(r, i, 3) * 40, 6);
        for (let c = 0; c < 6; c++) if (rnd(r, c, 9 + i) > 0.12) ctx.fillRect(x + 122 + c * 31, 90 + r * 21, 20, 6);
      }
    });
    ctx.save(); ctx.translate(w - 178, 300); ctx.rotate(-0.05);
    ctx.fillStyle = '#f3d54a'; ctx.fillRect(-128, -84, 256, 168); put('SERVIÇO', 0, -36, sans(46), '#1b1d1f', 230); put('SUSPENSO', 0, 14, sans(46), '#1b1d1f', 230); put('até novo aviso', 0, 56, sans(28, 400), '#1b1d1f', 230);
    ctx.restore();
  });
  yield;
  on('MURAL', '#eef0ec', (w, h) => mural(ctx, w, h));
  yield;
  on('CAFE', '#1f4a3a', (w, h) => {
    ctx.strokeStyle = '#d9b566'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, w - 20, h - 20);
    put('Café do Cais', w / 2, h / 2 + 4, serif(88), '#f6edd6', w - 330);
    for (const s of [-1, 1]) {      // a cup at each end
      const x = w / 2 + s * 400, y = 72;
      ctx.fillStyle = '#f6edd6'; ctx.beginPath(); ctx.moveTo(x - 30, y - 18); ctx.lineTo(x + 30, y - 18); ctx.quadraticCurveTo(x + 28, y + 20, x, y + 20); ctx.quadraticCurveTo(x - 28, y + 20, x - 30, y - 18); ctx.fill();
      ctx.fillRect(x - 38, y + 24, 76, 5); ctx.strokeStyle = '#f6edd6'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x + 32, y - 4, 11, -1.4, 1.6); ctx.stroke();
      ctx.lineWidth = 4; for (const d of [-12, 4]) { ctx.beginPath(); ctx.moveTo(x + d, y - 26); ctx.quadraticCurveTo(x + d + 10, y - 34, x + d + 2, y - 44); ctx.stroke(); }
    }
  });
  on('MENU', '#23282a', (w, h) => {
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(230,235,230,${0.012 + rnd(i, 4, 8) * 0.02})`; ctx.fillRect(rnd(i, 1, 8) * w - 60, rnd(i, 2, 8) * h, 60 + rnd(i, 3, 8) * 160, 8 + rnd(i, 5, 8) * 22); }
    put('Hoje', w / 2, 40, serif(46), '#f2d58a', 200); ctx.fillStyle = '#f2d58a'; ctx.fillRect(w / 2 - 70, 68, 140, 3);
    MENU.forEach(([t, price], i) => {
      const y = 104 + i * 48; put(t, 34, y, serif(35, '400'), '#eef0ea', 310, 'left'); put(price, w - 34, y, serif(35, '400'), '#eef0ea', 90, 'right');
      ctx.fillStyle = 'rgba(238,240,234,0.4)'; for (let x = 300; x < w - 118; x += 12) ctx.fillRect(x, y + 10, 4, 3);
    });
  });
  on('NATA', '#d9912c', (w, h) => {      // a custard tart seen from above
    const x = w / 2, y = 196, disc = (r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    ctx.fillStyle = '#e9a63c'; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 330, i * 0.5236, i * 0.5236 + 0.26); ctx.fill(); }
    disc(98, '#f8efd9'); disc(82, '#b06a24'); for (let i = 0; i < 26; i++) { ctx.strokeStyle = '#e0a552'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 79 - (i % 3) * 4, i * 0.2417, i * 0.2417 + 0.16); ctx.stroke(); }
    disc(66, '#f4c542'); for (let i = 0; i < 16; i++) { const a = rnd(i, 1, 5) * 6.28, d = Math.sqrt(rnd(i, 2, 5)) * 50; ctx.fillStyle = `rgba(84,38,12,${0.5 + rnd(i, 3, 5) * 0.4})`; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, 6 + rnd(i, 4, 5) * 10, 4 + rnd(i, 5, 5) * 5, a, 0, 7); ctx.fill(); }
    put('Pastéis', x, 48, serif(54), '#fff6e2', w - 24); put('acabados de fazer', x, 332, serif(28), '#fff6e2', w - 24);
  });
  on('AVISO', '#efece2', (w) => {
    ctx.fillStyle = '#b8241c'; ctx.fillRect(0, 0, w, 74); put('AVISO', w / 2, 40, sans(52), '#fff4ea', w - 30);
    put('ZONA DE', w / 2, 122, sans(38), '#1f2326', w - 30); put('EVACUAÇÃO', w / 2, 164, sans(38), '#1f2326', w - 30);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = '#6d6c66'; ctx.fillRect(24, 206 + i * 17, (0.55 + rnd(i, 3, 7) * 0.28) * w, 6); }
    ctx.fillStyle = '#1d5f8f'; ctx.fillRect(24, 322, w - 48, 44); put('LINHA 3  →', w / 2, 345, sans(29), '#f4f6f7', w - 70);
  });
  yield;
  on('MAPA', '#dfe0c8', (w, h) => plan(ctx, w, h, put, sans));
  yield;
  // the station's own signs: white on blue, a yellow square for what is up or down
  const arrow = (x, y, turn, r = 26, fill = '#17324a') => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.strokeStyle = fill; ctx.lineWidth = r * 0.36; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, -r * 0.7); ctx.moveTo(-r * 0.72, -r * 0.1); ctx.lineTo(0, -r * 0.86); ctx.lineTo(r * 0.72, -r * 0.1); ctx.stroke(); ctx.restore();
  };
  const blue = '#1d5f8f', white = '#f4f6f7', yellow = '#f0b429';
  on('NOME', blue, (w, h) => { ctx.fillStyle = yellow; ctx.fillRect(0, h - 12, w, 12); put('Oriente', w / 2, h / 2 - 2, sans(92), white, w - 60); });
  for (const [a, b] of [[8, 7], [6, 5], [4, 3]]) on(`LINHA${a}${b}`, blue, (w, h) => {
    put('Linha', 28, h / 2 + 3, sans(54), white, 160, 'left');
    [a, b].forEach((n, i) => { const x = 268 + i * 156; ctx.fillStyle = white; ctx.fillRect(x - 50, 14, 100, 100); put(String(n), x, h / 2 + 5, sans(88), '#17324a', 90); });
  });
  for (const [name, text, small, turn] of [['ATRIO', 'Átrio · Metro', 'Concourse · Underground', Math.PI], ['ELEVADOR', 'Elevador', 'Lift', Math.PI], ['PASSAGEM', 'Passagem superior', 'Footbridge', 0]]) on(name, blue, (w, h) => {
    ctx.fillStyle = yellow; ctx.fillRect(14, 14, 100, 100); arrow(64, 66, turn);
    put(text, 136, 48, sans(46), white, w - 156, 'left'); put(small, 136, 94, sans(30, 400), '#c4dbea', w - 156, 'left');
  });
  on('JORNAIS', '#7d1f1b', (w, h) => {
    ctx.strokeStyle = '#e8c579'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, w - 20, h - 20);
    put('Quiosque', w / 2 - 210, h / 2 + 2, serif(78), '#f6edd6', 380); put('Jornais · Revistas', w / 2 + 215, h / 2 + 4, sans(42, 400), '#f6edd6', 400);
  });
  on('CAPAS', '#2a2422', (w) => {      // rows of magazines and papers, only colours and bars
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const x = 6 + c * 62, y = 8 + r * 94, t = rnd(r, c, 31), paper = r === 3;
      ctx.fillStyle = paper ? '#e6e2d4' : `hsl(${t * 360} ${35 + rnd(c, r, 32) * 30}% ${38 + rnd(r, c, 33) * 26}%)`; ctx.fillRect(x, y, 58, 84);
      ctx.fillStyle = paper ? '#26282a' : '#f4f1e6'; ctx.fillRect(x + 5, y + 6, 34 + rnd(c, r, 34) * 14, 10);
      ctx.fillStyle = paper ? '#8c8c86' : 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(x + 29, y + 48, 17, 21, 0, 0, 7); ctx.fill();
      for (let k = 0; k < 2; k++) ctx.fillRect(x + 6, y + 72 + k * 6, 24 + rnd(r + k, c, 35) * 22, 3);
      ctx.fillStyle = '#5a4a3c'; ctx.fillRect(x - 6, y + 84, 70, 5);
    }
    ctx.fillStyle = '#5a4a3c'; ctx.fillRect(0, 0, w, 5);
  });
  yield;
  // the army's: stencilled, typed and written by hand
  on('POSTO', '#4d5440', (w, h) => {
    for (const x of [0, w - 118]) for (let i = -2; i < 5; i++) { ctx.fillStyle = '#d8c58a'; ctx.beginPath(); ctx.moveTo(x + i * 34, h); ctx.lineTo(x + i * 34 + 17, h); ctx.lineTo(x + i * 34 + 65, 0); ctx.lineTo(x + i * 34 + 48, 0); ctx.fill(); }
    ctx.fillStyle = '#4d5440'; ctx.fillRect(118, 0, w - 236, h);
    put('POSTO DE COMANDO', w / 2, h / 2 + 4, `700 84px 'Courier New', Courier, monospace`, '#e2d6ac', w - 280);
    ctx.fillStyle = '#4d5440'; for (let x = 150; x < w - 140; x += 47) ctx.fillRect(x, 0, 4, h);      // the stencil's bridges
  });
  on('ORDENS', '#ece8da', (w, h) => {
    const type = (size) => `700 ${size}px 'Courier New', Courier, monospace`;
    put('ORDEM N.º 14', w / 2, 34, type(29), '#24272a', w - 30); ctx.fillStyle = '#24272a'; ctx.fillRect(22, 54, w - 44, 3);
    ['1. Manter a linha 3', '2. Fechar o átrio', '3. Água para todos', '4. Ninguém sozinho', '5. Rádio: canal 7'].forEach((t, i) => put(t, 22, 84 + i * 34, type(20), '#33373a', w - 40, 'left'));
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#8c897e'; ctx.fillRect(22, 262 + i * 15, (0.5 + rnd(i, 6, 7) * 0.32) * w, 5); }
    ctx.strokeStyle = 'rgba(150,30,26,0.75)'; ctx.lineWidth = 5; ctx.save(); ctx.translate(178, 336); ctx.rotate(-0.25); ctx.strokeRect(-62, -20, 124, 40); put('URGENTE', 0, 2, type(26), 'rgba(150,30,26,0.8)', 112); ctx.restore();
  });
  on('ESTADO', '#eef1f0', (w, h) => {      // a whiteboard
    const hand = (size) => `italic 700 ${size}px 'Segoe Print', 'Comic Sans MS', cursive, sans-serif`, ink = '#23406e', red = '#b3281f', green = '#1f6b45';
    for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(90,110,130,${0.03 + rnd(i, 1, 14) * 0.04})`; ctx.fillRect(rnd(i, 2, 14) * w - 40, rnd(i, 3, 14) * h, 90 + rnd(i, 4, 14) * 150, 12 + rnd(i, 5, 14) * 20); }
    put('EVACUAÇÃO', 26, 38, hand(38), red, 280, 'left'); put('18:47', w - 26, 38, hand(34), ink, 110, 'right'); ctx.fillStyle = red; ctx.fillRect(26, 62, 250, 4);
    [['Linha 3', 'LOTADO', red], ['Linha 4', 'às 19:20?', ink], ['Átrio', 'fechado', green], ['Ponte norte', '2 homens', ink], ['Feridos', '14', red], ['Água', '2 dias', green]].forEach(([a, b, fill], i) => {
      put(a, 30, 98 + i * 46, hand(31), ink, 240, 'left'); put(b, 300, 98 + i * 46, hand(31), fill, 190, 'left');
    });
  });
  on('RADIO', '#3e4536', (w, h) => {      // the front of a field radio: a lit window, knobs, keys, a loudspeaker
    ctx.strokeStyle = '#262b21'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#12170f'; ctx.fillRect(36, 34, 210, 78); ctx.fillStyle = '#b9e07a'; ctx.fillRect(44, 42, 194, 62); put('CANAL 7', 141, 62, sans(30), '#1a2411', 180); put('46.750', 141, 90, sans(24), '#1a2411', 180);
    for (let i = 0; i < 12; i++) { ctx.fillStyle = '#1d211a'; ctx.fillRect(36 + (i % 4) * 54, 130 + Math.floor(i / 4) * 34, 46, 27); ctx.fillStyle = '#c9cfb8'; ctx.fillRect(53 + (i % 4) * 54, 141 + Math.floor(i / 4) * 34, 12, 5); }
    for (const [x, y, r] of [[300, 72, 34], [300, 180, 34], [386, 206, 20]]) { ctx.fillStyle = '#1d211a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = '#5b6350'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#d9dcc8'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.6, y - r * 0.6); ctx.stroke(); }
    ctx.fillStyle = '#23281e'; for (let i = 0; i < 9; i++) ctx.fillRect(360, 36 + i * 15, 118, 7);
    ctx.fillStyle = '#d8402c'; ctx.beginPath(); ctx.arc(450, 206, 9, 0, 7); ctx.fill();
  });
  on('FECHADO', '#f1efe8', (w, h) => {
    ctx.fillStyle = '#b8241c'; ctx.beginPath(); ctx.arc(w / 2, 96, 74, 0, 7); ctx.fill(); ctx.fillStyle = '#f7f4ee'; ctx.fillRect(w / 2 - 50, 82, 100, 28);
    put('FORA DE', w / 2, 198, sans(33), '#1f2326', w - 24); put('SERVIÇO', w / 2, 232, sans(33), '#1f2326', w - 24);
  });
  on('TENSAO', '#f0b429', (w, h) => {
    ctx.strokeStyle = '#17181a'; ctx.lineWidth = 13; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(w / 2, 24); ctx.lineTo(w - 38, 178); ctx.lineTo(38, 178); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#17181a'; ctx.beginPath(); [[138, 58], [100, 122], [126, 122], [112, 164], [158, 104], [130, 104]].forEach(([x, y]) => ctx.lineTo(x, y)); ctx.fill();
    put('ALTA TENSÃO', w / 2, 220, sans(32), '#17181a', w - 24);
  });
}

/** The command post's map of the area: the river, the tracks through the station, streets, and what the army drew on it. */
function plan(ctx, w, h, put, sans) {
  const path = (pts, stroke, width, dash = []) => { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.setLineDash(dash); ctx.beginPath(); pts.forEach((p) => ctx.lineTo(...p)); ctx.stroke(); ctx.setLineDash([]); };
  const area = (pts, fill) => { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p) => ctx.lineTo(...p)); ctx.fill(); };
  for (let i = 0; i < 16; i++) for (let j = 0; j < 11; j++) {      // blocks of houses, parks
    if (rnd(i, j, 61) < 0.16) continue;
    const x = 14 + i * 54 + rnd(i, j, 62) * 8, y = 14 + j * 58 + rnd(j, i, 63) * 8;
    if (x > 780 || Math.abs(x + 20 - 440) < 74) continue;
    ctx.fillStyle = rnd(i, j, 64) > 0.84 ? '#b9cc9a' : '#c9b9a2'; ctx.fillRect(x, y, 34 + rnd(i, j, 65) * 10, 36 + rnd(j, i, 66) * 12);
  }
  area([[800, 0], [786, 150], [812, 300], [796, 470], [830, 640], [w, 640], [w, 0]], '#9dbfd0');
  for (let i = 0; i < 26; i++) path([[850 + rnd(i, 1, 67) * 150, rnd(i, 2, 67) * h], [880 + rnd(i, 1, 67) * 150, rnd(i, 2, 67) * h]], 'rgba(255,255,255,0.35)', 2);
  path([[250, 0], [262, 640]], '#f3efdf', 13); path([[0, 214], [800, 236]], '#f3efdf', 11); path([[0, 470], [800, 452]], '#f3efdf', 11); path([[690, 0], [700, 640]], '#f3efdf', 10);
  for (const x of [424, 436, 448, 460]) path([[x, 0], [x + 6, 640]], '#4a4a46', 3);
  ctx.fillStyle = '#8b3f32'; ctx.fillRect(404, 238, 78, 176); ctx.strokeStyle = '#2c2c2a'; ctx.lineWidth = 3; ctx.strokeRect(404, 238, 78, 176);
  for (let x = 0; x <= w; x += 128) path([[x, 0], [x, h]], 'rgba(60,80,110,0.35)', 1.5); for (let y = 0; y <= h; y += 128) path([[0, y], [w, y]], 'rgba(60,80,110,0.35)', 1.5);
  put('TEJO', 920, 330, sans(54), '#3f6d86', 150); put('ORIENTE', 443, 440, sans(30), '#2c2c2a', 150); put('PARQUE DAS NAÇÕES', 636, 560, sans(24), '#5b4c3a', 230);
  // drawn over it: the line held, where they come from, the way out
  ctx.lineCap = 'round'; path([[330, 150], [368, 128], [470, 118], [560, 150], [596, 250], [590, 400], [540, 500], [430, 524], [336, 490]], '#1d4f9c', 8, [22, 14]);
  const at = (pts, tint, text) => { path(pts, tint, 11); const [[a, b], [x, y]] = pts.slice(-2), t = Math.atan2(y - b, x - a); for (const d of [2.6, -2.6]) path([[x, y], [x + Math.cos(t + d) * 34, y + Math.sin(t + d) * 34]], tint, 11); if (text) put(text, pts[0][0], pts[0][1] - 24, sans(30), tint, 190); };
  at([[110, 96], [210, 120], [320, 190]], '#b3281f', '18:20'); at([[120, 580], [220, 540], [322, 440]], '#b3281f', '18:35'); at([[690, 80], [640, 120], [600, 178]], '#b3281f', '?');
  at([[443, 226], [440, 130], [434, 34]], '#1f7a45'); put('EVACUAÇÃO', 556, 46, sans(30), '#1f7a45', 210);
  for (const [x, y] of [[350, 320], [530, 320], [443, 494]]) { ctx.fillStyle = '#1d4f9c'; ctx.fillRect(x - 24, y - 16, 48, 32); path([[x - 24, y - 16], [x + 24, y + 16]], '#e6ecf4', 3); path([[x - 24, y + 16], [x + 24, y - 16]], '#e6ecf4', 3); }
  ctx.fillStyle = 'rgba(80,70,50,0.12)'; for (const x of [w / 3, (2 * w) / 3]) ctx.fillRect(x - 2, 0, 4, h); ctx.fillRect(0, h / 2 - 2, w, 4);
  ctx.strokeStyle = '#f4f1e4'; ctx.lineWidth = 18; ctx.strokeRect(0, 0, w, h);
}

/** A panel of blue and white tiles: the Tagus with the bridge, a sailing barge and the hills of the far side. */
function mural(ctx, w, h) {
  const T = w / 24, blue = (a) => `rgba(28,68,136,${a})`;
  const wash = ctx.createLinearGradient(0, 0, 0, h); wash.addColorStop(0, blue(0.34)); wash.addColorStop(0.5, blue(0.04)); wash.addColorStop(0.62, blue(0.16)); wash.addColorStop(1, blue(0.42));
  ctx.fillStyle = wash; ctx.fillRect(0, 0, w, h);
  const line = (width, a, pts) => { ctx.strokeStyle = blue(a); ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  const fill = (a, pts) => { ctx.fillStyle = blue(a); ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill(); };
  for (let c = 0; c < 5; c++) for (let i = 0; i < 6; i++) {      // clouds: white puffs with a blue edge
    const x = 130 + c * 200 + (i - 3) * 26 + rnd(c, i, 2) * 20, y = 92 + (c % 2) * 40 - rnd(i, c, 3) * 22, r = 16 + rnd(c, i, 4) * 18;
    ctx.fillStyle = 'rgba(246,247,243,0.75)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = blue(0.28); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 3.4, 5.6); ctx.stroke();
  }
  const shore = 306, hill = Array.from({ length: 40 }, (_, i) => [(i / 39) * w, shore - 26 - Math.sin(i * 0.31) * 14 - rnd(i, 1, 6) * 9 - (i > 26 ? (i - 26) * 2.4 : 0)]);
  fill(0.4, [[0, shore], ...hill, [w, shore]]); line(3, 0.75, hill);
  // the bridge: deck, two towers, the main cable and its hangers
  const deck = 262, tall = 118, [a, b] = [330, 700], cable = (x) => (x < a ? deck - 12 - (deck - tall - 12) * Math.pow(x / a, 1.7) : x > b ? deck - 12 - (deck - tall - 12) * Math.pow((w - x) / (w - b), 1.7) : tall + (deck - tall - 16) * (1 - Math.pow((2 * (x - a)) / (b - a) - 1, 2)));
  for (let x = 12; x < w; x += 18) line(1.6, 0.55, [[x, cable(x)], [x, deck]]);
  line(5, 0.9, Array.from({ length: 129 }, (_, i) => [i * 8, cable(i * 8)])); line(9, 0.85, [[0, deck], [w, deck]]); line(3, 0.8, [[0, deck + 13], [w, deck + 13]]);
  for (let x = 0; x < w; x += 16) line(1.5, 0.6, [[x, deck + 13], [x + 8, deck + 3], [x + 16, deck + 13]]);
  for (const x of [a, b]) { for (const d of [-11, 11]) line(8, 0.95, [[x + d, tall - 6], [x + d * 1.25, shore + 34]]); for (let y = tall + 6; y < shore; y += 34) line(3.5, 0.9, [[x - 12, y], [x + 12, y + 28], [x - 12, y + 28], [x + 12, y]]); }
  // a barge with two sails, a smaller one far off, and the water
  const boat = (x, y, k) => {
    fill(0.9, [[x - 92 * k, y - 8 * k], [x + 100 * k, y - 20 * k], [x + 78 * k, y + 18 * k], [x - 70 * k, y + 18 * k]]); line(5 * k, 0.95, [[x, y - 10 * k], [x + 8 * k, y - 172 * k]]);
    ctx.fillStyle = 'rgba(248,248,243,0.95)'; for (const s of [[[x + 12 * k, y - 160 * k], [x + 88 * k, y - 44 * k], [x + 6 * k, y - 28 * k]], [[x - 4 * k, y - 150 * k], [x - 4 * k, y - 26 * k], [x - 84 * k, y - 34 * k]]]) { ctx.beginPath(); s.forEach(([p, q], i) => (i ? ctx.lineTo(p, q) : ctx.moveTo(p, q))); ctx.fill(); line(3 * k, 0.85, [...s, s[0]]); }
    for (let i = 1; i < 5; i++) line(1.6 * k, 0.4, [[x + (12 + i * 13) * k, y - (152 - i * 20) * k], [x + (8 + i * 13) * k, y - 36 * k]]);
  };
  boat(860, 372, 0.42); boat(500, 420, 0.86);
  for (let i = 0; i < 90; i++) { const x = rnd(i, 1, 12) * w, y = shore + 26 + rnd(i, 2, 12) * 150, l = 18 + rnd(i, 3, 12) * 44; line(2 + (y - shore) / 90, 0.25 + rnd(i, 4, 12) * 0.35, [[x, y], [x + l / 2, y - 5], [x + l, y]]); }
  // the border, one tile wide, then the tiles: each its own shade, joints, and some shot off the wall
  for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) {
    const x = i * T, y = j * T;
    if (!i || !j || i === 23 || j === 11) {
      ctx.fillStyle = '#e9ecea'; ctx.fillRect(x, y, T, T); ctx.fillStyle = blue(0.85); ctx.fillRect(x, y, T, 5); ctx.fillRect(x, y + T - 5, T, 5);
      ctx.beginPath(); for (let k = 0; k < 4; k++) { const q = k * 1.571; ctx.ellipse(x + T / 2 + Math.cos(q) * 8, y + T / 2 + Math.sin(q) * 8, 8, 4, q, 0, 7); ctx.closePath(); } ctx.fill();
      ctx.fillStyle = '#d9a63a'; ctx.beginPath(); ctx.arc(x + T / 2, y + T / 2, 4, 0, 7); ctx.fill();
    }
    ctx.fillStyle = rnd(i, j, 1) > 0.5 ? `rgba(255,255,255,${rnd(j, i, 2) * 0.16})` : `rgba(60,70,90,${rnd(j, i, 2) * 0.1})`; ctx.fillRect(x, y, T, T);
    ctx.fillStyle = 'rgba(120,122,118,0.75)'; ctx.fillRect(x, y, T, 1.6); ctx.fillRect(x, y, 1.6, T);
    const off = Math.hypot(i - 17.6, j - 3.4) < 1.5 || Math.hypot(i - 6, j - 8.3) < 0.9 || rnd(i, j, 77) > 0.985;
    if (off) { ctx.fillStyle = '#8e877a'; ctx.fillRect(x + 1, y + 1, T - 1, T - 1); ctx.fillStyle = 'rgba(60,54,46,0.35)'; for (let k = 0; k < 7; k++) ctx.fillRect(x + 3, y + 4 + k * 5.6, T - 6, 2); }
  }
}
