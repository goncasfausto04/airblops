/**
 * The two buildings down the tracks: the real Airbus office (the LUMNIA building) and AURA in front of it. Their places
 * and heights are in layout.js (AIRBUS, AURA), measured from OpenStreetMap's outlines and photos.
 *
 * Nobody comes nearer than 100 m and everybody looks from the same side, so the slats are painted as they show from the
 * station: each one's side, its front edge, then the glass that is left. Real ones would be a pixel wide and shimmer.
 * One picture holds every kind of wall (a row each, going round sideways), so both buildings are one material.
 * Only the walls the station can see exist. No colliders, no shadows. The office's sign is a picture of its own,
 * standing off the fins as the real letters do, and bigger than they are so that it can be read from the platforms.
 *
 * API: office(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { AIRBUS, AURA, STREET } from './layout.js';

const far = { cast: false, ao: false };
const BRONZE = 0xbda267, CREAM = 0xeedcb4, DARK = 0x2a2a22, RUST = 0x5f3218, STONE = 0xc9bda2;

/** The picture: SIDE metres across, PX pixels a metre up, PAD pixels between rows (they carry on into it, for the mipmaps). */
const SIZE = 1024, SIDE = 24, PX = 12, PAD = 8;

/**
 * The slats of a row, in metres: every `pitch`, a side `side` wide and a front `edge` wide, in those colours; floors are
 * `storey` high with a dark strip `slab` high where the floor is, `glass` its colours from dark to light.
 */
const OLIVE = ['#17190f', '#2a2e1c', '#474e33', '#6f7850', '#949c74'], GREEN = ['#14190f', '#20291a', '#333f2a', '#4b5a3e', '#667654'];
const ROWS = {
  bandN: { tall: 8.1, storey: 4.05, pitch: 0.75, side: 0.24, edge: 0.13, sides: '#90783f', front: '#e2cb8e', slab: 0.9, glass: OLIVE },
  bandE: { tall: 8.1, storey: 4.05, pitch: 0.75, side: 0.5, edge: 0.13, sides: '#9a8145', front: '#e6d097', slab: 0.9, glass: OLIVE },
  finsN: { tall: 12.3, storey: 4.1, pitch: 2, side: 0.6, edge: 0.16, sides: '#a0874d', front: '#e2cb8e', slab: 0.95, glass: OLIVE },
  finsE: { tall: 12.3, storey: 4.1, pitch: 2, side: 0.62, edge: 0.16, sides: '#9a8145', front: '#e6d097', slab: 0.95, glass: OLIVE },
  auraN: { tall: 8.6, storey: 4.3, pitch: 1.5, side: 0.3, edge: 0.3, sides: '#46240f', front: '#82481f', slab: 1.35, glass: GREEN, strip: '#4c5d3e' },
  auraE: { tall: 8.6, storey: 4.3, pitch: 1.5, side: 0.88, edge: 0.3, sides: '#502a12', front: '#82481f', slab: 1.35, glass: GREEN, strip: '#4c5d3e' },
  street: { tall: 5.9, storey: 5.9, pitch: 1.5, side: 0.05, edge: 0.07, sides: '#4f4425', front: '#a08850', slab: 0.5, glass: OLIVE },
  stairs: { tall: 4.1, storey: 4.1, pitch: 2, side: 0.62, edge: 0.16, sides: '#9a8145', front: '#e6d097', flights: true },
};
const PLAIN = 24;   // a white strip under the rows, for what has a plain colour

/** Where each row starts in the picture (pixels from the top), and the plain strip's middle. */
const PLACE = {};
function places() {
  let y = PAD;
  for (const [k, r] of Object.entries(ROWS)) { PLACE[k] = y; y += r.tall * PX + PAD * 2; }
  return y;
}

let shared = null;
function material() {
  if (shared) return shared;
  const end = places();
  const map = Assets.canvasTex(SIZE, function* (ctx) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, end - PAD, SIZE, SIZE);
    for (const [k, r] of Object.entries(ROWS)) { paint(ctx, r, PLACE[k], k.length * 7 + PLACE[k]); yield; }
  });
  shared = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62 });
  shared.envMapIntensity = 0.5;
  shared.userData.plain = 1 - (end - PAD + PLAIN / 2 + 4) / SIZE;
  return shared;
}

/** One row, its top at pixel y0. */
function paint(ctx, r, y0, seed) {
  const m = SIZE / SIDE, rnd = (i, j) => Assets.hash(i, j, seed & 255), floors = Math.round(r.tall / r.storey);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y0 - PAD, SIZE, r.tall * PX + PAD * 2); ctx.clip();
  ctx.translate(0, y0); ctx.scale(m, PX);
  for (let f = -1; f <= floors; f++) {
    const top = f * r.storey, h = r.storey - r.slab;
    if (r.flights) { flights(ctx, top); continue; }
    // Panes of about a metre and a half: most show a dim room, some the bright sky, some a blind part of the way down
    for (let i = 0; i < 16; i++) {
      const k = rnd(i, f + 9), tone = k > 0.86 ? 3 : k > 0.5 ? 2 : 1, x = i * 1.5;
      const g = ctx.createLinearGradient(0, top, 0, top + h);
      g.addColorStop(0, r.glass[tone + 1]); g.addColorStop(0.45, r.glass[tone]); g.addColorStop(1, r.glass[tone - 1]);
      ctx.fillStyle = g; ctx.fillRect(x, top, 1.51, h);
      if (rnd(i, f + 40) > 0.66) { ctx.fillStyle = 'rgba(190,186,140,0.42)'; ctx.fillRect(x, top, 1.51, h * (0.25 + rnd(i, f + 70) * 0.5)); }
      ctx.fillStyle = 'rgba(12,16,14,0.55)'; ctx.fillRect(x, top, 0.05, h);
    }
    ctx.fillStyle = r.strip || '#2a2f28'; ctx.fillRect(0, top + h, SIDE, r.slab);
    ctx.fillStyle = 'rgba(8,10,8,0.5)'; ctx.fillRect(0, top + h, SIDE, 0.14);
    ctx.fillStyle = r.strip ? 'rgba(10,20,14,0.5)' : '#8d7b56'; ctx.fillRect(0, top + r.storey - 0.16, SIDE, 0.16);
  }
  // The slats, each a little different, with a thin joint at every floor; the glass beside one is in its shade
  for (let i = 0; i * r.pitch < SIDE - 0.01; i++) {
    const x = i * r.pitch, k = rnd(i, 3);
    const g = ctx.createLinearGradient(x, 0, x + r.side, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(0.4, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = r.sides; ctx.fillRect(x, -2, r.side + 0.01, r.tall + 4);
    ctx.fillStyle = g; ctx.fillRect(x, -2, r.side + 0.01, r.tall + 4);
    ctx.fillStyle = r.front; ctx.fillRect(x + r.side, -2, r.edge, r.tall + 4);
    ctx.fillStyle = k > 0.5 ? `rgba(255,240,210,${(k - 0.5) * 0.16})` : `rgba(20,10,0,${(0.5 - k) * 0.24})`; ctx.fillRect(x, -2, r.side + r.edge, r.tall + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + r.side + r.edge, -2, Math.min(0.16, r.pitch * 0.12), r.tall + 4);
    for (let f = 0; f <= floors; f++) ctx.fillRect(x, f * r.storey - 0.07, r.side + r.edge, 0.08);
  }
  ctx.restore();
}

/** A storey of the open stairs, 12 m wide: a pale landing at each end, the back flight in the shade, the front one over it. */
function flights(ctx, top) {
  for (let x = 0; x < SIDE; x += 12) {
    ctx.fillStyle = '#5d4e30'; ctx.fillRect(x, top, 12.01, 4.11);
    const slope = (xa, ya, xb, yb, tall, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(x + xa, top + ya); ctx.lineTo(x + xb, top + yb); ctx.lineTo(x + xb, top + yb + tall); ctx.lineTo(x + xa, top + ya + tall); ctx.fill(); };
    slope(2, 2.3, 10, 4.3, 0.5, '#3a3120'); slope(2, -1.8, 10, 0.2, 0.5, '#3a3120');
    for (const lx of [0, 10.2]) { ctx.fillStyle = '#c2ab78'; ctx.fillRect(x + lx, top + 1.1, 1.8, 1.7); ctx.fillStyle = '#2e2719'; ctx.fillRect(x + lx, top + 2.8, 1.8, 0.35); }
    slope(1.5, -0.1, 10.5, 4, 1.75, '#d0b985'); slope(1.5, 1.65, 10.5, 5.75, 0.3, '#33291a');
    slope(1.5, -4.2, 10.5, -0.1, 1.75, '#d0b985'); slope(1.5, -2.45, 10.5, 1.65, 0.3, '#33291a');
  }
}

/**
 * A wall of one kind from a to b ([x, z]; a is the end nearest the station), h0 to h1 above the street, facing the
 * station. Its slats are counted from a, its floors from h0.
 */
function wall(B, kind, a, b, h0, h1, o = {}) {
  const mat = material(), r = ROWS[kind], L = Math.hypot(b[0] - a[0], b[1] - a[1]), pos = [], nor = [], uv = [], index = [];
  // Out of the wall: the side the station (the map's middle) is on
  let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
  const front = n[0] * a[0] + n[1] * a[1] < 0;
  if (!front) n = [-n[0], -n[1]];
  const V = (h) => 1 - (PLACE[kind] + (r.tall - h) * PX) / SIZE;
  for (let y = h0; y < h1 - 0.01; y += r.tall) {
    const top = Math.min(y + r.tall, h1), i = pos.length / 3;
    for (const [p, u, h] of [[a, 0, y], [b, L, y], [b, L, top], [a, 0, top]]) {
      pos.push(p[0], STREET + h, p[1]); nor.push(n[0], 0, n[1]); uv.push(u / SIDE, V(h - y));
    }
    if (front) index.push(i, i + 2, i + 1, i, i + 3, i + 2); else index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  B.vis(g, mat, 0, 0, 0, { ...far, tint: o.tint || 0xffffff });
}

/** A geometry in one plain colour. */
function plain(B, geo, tint, x = 0, y = 0, z = 0, o = {}) {
  const mat = material(), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, mat.userData.plain);
  B.vis(geo, mat, x, y, z, { ...far, ...o, tint });
}
/** A solid with the given outline ([x, z] corners, rounded by `round`), h0 to h1 above the street. */
function solid(B, outline, h0, h1, tint, round = 0) {
  const s = new THREE.Shape(), n = outline.length;
  outline.forEach((p, i) => {
    if (!round) { if (i) s.lineTo(p[0], -p[1]); else s.moveTo(p[0], -p[1]); return; }
    const to = (q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * round) / d, -(p[1] + ((q[1] - p[1]) * round) / d)]; };
    const a = to(outline[(i + n - 1) % n]), b = to(outline[(i + 1) % n]);
    if (i) s.lineTo(...a); else s.moveTo(...a);
    s.quadraticCurveTo(p[0], -p[1], ...b);
  });
  plain(B, new THREE.ExtrudeGeometry(s, { depth: h1 - h0, bevelEnabled: false, curveSegments: 6 }), tint, 0, STREET + h0, 0, { rx: -Math.PI / 2 });
}
/** The same, `d` metres bigger all round (for outlines that are nearly square to the axes). */
function grown(outline, d) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  return outline.map(([x, z]) => [x + Math.sign(x - cx) * d, z + Math.sign(z - cz) * d]);
}

/** A cream plant room with round corners, standing on a dark gap. */
function plant(B, outline, h0, h1, round) {
  solid(B, grown(outline, -0.8), h0, h0 + 0.8, DARK);
  solid(B, outline, h0 + 0.8, h1, CREAM, round);
}

/**
 * The sign's letters, 1 high and standing at y = 1: the width and the drawing of each, in plain strokes (no font, which
 * may be missing). `T` is a stroke's thickness.
 */
const T = 0.21, LETTERS = {
  A: [1.06, (c) => { c.moveTo(0.02, 1.02); c.lineTo(0.53, 0.02); c.lineTo(1.04, 1.02); c.moveTo(0.24, 0.72); c.lineTo(0.82, 0.72); }],
  I: [T, (c) => { c.moveTo(T / 2, 0); c.lineTo(T / 2, 1); }],
  R: [0.78, (c) => { c.moveTo(T / 2, 1); c.lineTo(T / 2, T / 2); c.lineTo(0.42, T / 2); c.arc(0.42, 0.335, 0.23, -Math.PI / 2, Math.PI / 2); c.lineTo(T / 2, 0.565); c.moveTo(0.38, 0.565); c.lineTo(0.68, 1.02); }],
  B: [0.76, (c) => { c.moveTo(0.4, T / 2); c.arc(0.4, 0.295, 0.19, -Math.PI / 2, Math.PI / 2); c.lineTo(T / 2, 0.485); c.moveTo(0.4, 0.485); c.arc(0.445, 0.69, 0.205, -Math.PI / 2, Math.PI / 2); c.lineTo(T / 2, 0.895); c.lineTo(T / 2, T / 2); c.lineTo(0.42, T / 2); }],
  U: [0.82, (c) => { c.moveTo(T / 2, 0); c.lineTo(T / 2, 0.59); c.arc(0.41, 0.59, 0.305, Math.PI, 0, true); c.lineTo(0.82 - T / 2, 0); }],
  S: [0.72, (c) => { c.moveTo(0.64, 0.2); c.bezierCurveTo(0.5, 0.07, 0.13, 0.05, 0.13, 0.29); c.bezierCurveTo(0.13, 0.54, 0.61, 0.44, 0.61, 0.71); c.bezierCurveTo(0.61, 0.96, 0.2, 0.94, 0.05, 0.77); }]
};
/** A word in white letters `h` high on the wall facing the station at x, from z on, its foot at y. */
function sign(B, word, x, y, z, h) {
  const W = 1024, H = 256, gap = 0.2, m = 0.14, wide = [...word].reduce((s, c) => s + LETTERS[c][0] + gap, -gap), k = Math.min(W / (wide + m * 2), H / (1 + m * 2));
  const map = Assets.canvasTex(W, (ctx) => {
    // (the clear part is white too, or the letters' edges would turn dark in the small sizes)
    ctx.fillStyle = 'rgba(255,255,255,0.004)'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(k, 0, 0, k, k * m, k * m); ctx.lineWidth = T; ctx.lineJoin = 'miter';
    for (const [side, fill] of [[0.045, '#5f5a4c'], [0, '#ffffff']]) {   // (the letters' depth, then their faces)
      let at = 0;
      for (const c of word) {
        ctx.save(); ctx.translate(at + side, side); ctx.beginPath(); ctx.rect(-0.05, 0, LETTERS[c][0] + 0.1, 1); ctx.clip();
        ctx.beginPath(); LETTERS[c][1](ctx); ctx.strokeStyle = fill; ctx.stroke(); ctx.restore();
        at += LETTERS[c][0] + gap;
      }
    }
  }, { height: H, clamp: true });
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.32 }), w = W / k * h, t = H / k * h;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, t), mat);
  face.position.set(x, y + h + m * h - t / 2, z - m * h + w / 2); face.rotation.y = -Math.PI / 2;
  face.userData.noLight = true;
  B.mesh(face);
}

function airbus(B) {
  const { glass, terrace, corner, west, tower } = AIRBUS, [x0, z0] = corner.outline[0], x1 = corner.outline[1][0], x2 = AIRBUS.outline[1][0], back = corner.outline[2][1];
  // The street floor: glass set back under the slats, and the open way through to the courtyard with its one column
  wall(B, 'street', [x0 + 0.8, z0 + 0.7], [x1, z0 + 0.7], 0, glass);
  wall(B, 'street', [x0 + 0.8, z0 + 0.7], [x0 + 0.8, 115], 0, glass);
  wall(B, 'street', [x0 + 0.8, 123.5], [x0 + 0.8, 150], 0, glass);
  solid(B, [[x0 + 0.6, 150], [x0 + 1.6, 150], [x0 + 1.6, 172], [x0 + 0.6, 172]], 0, glass, STONE);
  wall(B, 'street', [258, z0 + 0.7], [x2 - 0.8, z0 + 0.7], 0, glass);
  solid(B, [[x1, 112], [258, 112], [258, 112.5], [x1, 112.5]], 0, glass, DARK);
  plain(B, new THREE.BoxGeometry(1.2, glass, 1.2), BRONZE, 241, STREET + glass / 2, z0 + 1.4);
  // Two floors of close slats round both sides, with the gap over the lane on the north
  wall(B, 'bandE', [x0, z0], [x2, z0], glass, terrace);
  wall(B, 'bandN', [x0, z0], [x0, 115], glass, terrace);
  wall(B, 'bandN', [x0, 123.5], [x0, 148], glass, terrace);
  solid(B, [[x0 + 0.02, 123.52], [x0 + 6, 123.52], [x0 + 6, 124], [x0 + 0.02, 124]], glass, terrace, 0x9c8250);
  solid(B, [[x0 + 6, 114], [x0 + 6.4, 114], [x0 + 6.4, 124], [x0 + 6, 124]], glass, terrace, DARK);
  solid(B, [[x0 - 0.12, z0 - 0.12], [x2, z0 - 0.12], [x2, z0 + 0.7], [x0 - 0.12, z0 + 0.7]], glass - 0.3, glass, BRONZE);
  solid(B, [[x0 - 0.12, z0 + 0.7], [x0 + 0.8, z0 + 0.7], [x0 + 0.8, back], [x0 - 0.12, back]], glass - 0.3, glass, BRONZE);
  // The corner block: three floors of wide fins, its corner post and its roof's edge
  wall(B, 'finsE', [x0, z0], [x1, z0], terrace, corner.top);
  wall(B, 'finsN', [x0, z0], [x0, back], terrace, corner.top);
  solid(B, grown(corner.outline, 0.22), corner.top, corner.top + 0.45, BRONZE);
  plain(B, new THREE.BoxGeometry(0.6, corner.top - glass, 0.6), BRONZE, x0 + 0.12, STREET + (corner.top + glass) / 2, z0 + 0.12);
  plant(B, [[210.5, 104], [227, 104], [227, 134], [210.5, 134]], corner.top + 0.45, 30.9, 5);
  sign(B, 'AIRBUS', x0 - 0.35, STREET + AIRBUS.sign.foot, z0 + AIRBUS.sign.from, AIRBUS.sign.high);
  // The terrace: a pale edge, its planting
  solid(B, [[x1, z0 - 0.15], [x2 + 0.1, z0 - 0.15], [x2 + 3, tower.outline[0][1]], [x1, tower.outline[0][1]]], terrace, terrace + 0.35, 0x8f8870);
  for (let i = 0; i < 16; i++) {
    const k = (j) => Assets.hash(i, j, 17), s = 0.9 + k(1) * 0.8;
    plain(B, new THREE.IcosahedronGeometry(1, 1), [0x5d6b34, 0x6f7a3c, 0x4c5c30][i % 3], x1 + 3 + i * 3.1 + k(2) * 1.6, STREET + terrace + 0.35 + s * 0.3, z0 + 2 + k(3) * 5, { sx: 1.7 * s, sy: s * 0.95, sz: 1.3 * s });
  }
  // The west block, behind the corner one, with a glass recess between them over the slats
  wall(B, 'street', [x0 + 2.8, back], [x0 + 2.8, 148], terrace, west.top);
  wall(B, 'street', [x0, 148], [x0 + 2.8, 148], terrace, west.top);
  wall(B, 'bandN', [x0, 148], [x0, 173], glass, west.top);
  wall(B, 'bandE', [x0, 148], [x1, 148], corner.top, west.top);
  wall(B, 'bandE', [x1, 144.2], [263.8, 138.6], terrace, west.top);
  solid(B, grown(west.outline, 0.22), west.top, west.top + 0.45, BRONZE);
  plant(B, [[212, 152], [262, 148], [263, 160], [212, 168]], west.top + 0.45, 35.3, 6);
  // The tower at the far end, with the stairs that show on the side facing the tracks
  const [a, b, , e, f] = tower.outline;
  const s0 = a[0] + 2, s1 = s0 + 12, z = a[1];
  wall(B, 'finsE', a, [s0, z], terrace, tower.top);
  wall(B, 'stairs', [s0, z], [s1, z], terrace, tower.top - 1.2);
  wall(B, 'finsE', [s0, z], [s1, z], tower.top - 1.2, tower.top);
  wall(B, 'finsE', [s1, z], b, terrace, tower.top);
  wall(B, 'finsN', a, f, terrace, tower.top);
  wall(B, 'finsN', f, e, west.top, tower.top);
  solid(B, grown(tower.outline, 0.22), tower.top, tower.top + 0.45, BRONZE);
  plain(B, new THREE.BoxGeometry(0.6, tower.top - terrace, 0.6), BRONZE, a[0] + 0.12, STREET + (tower.top + terrace) / 2, a[1] + 0.12);
  plant(B, [[262.5, 117], [277, 117], [283.5, 155], [268, 155]], tower.top + 0.45, 44.2, 5);
}

function aura(B) {
  const { foot, wing, main, top, outline } = AURA, [a, b, d, e, f] = outline, S = AURA.setback;
  solid(B, grown(outline, -0.8), 0, foot, DARK);
  // The low wing by the tracks, then the tower
  wall(B, 'auraN', a, f, foot, wing);
  wall(B, 'auraE', a, b, foot, wing);
  solid(B, [a, b, [b[0], 128.7], f], wing - 0.05, wing + 0.3, RUST);
  wall(B, 'auraN', f, e, foot, top);
  wall(B, 'auraE', f, [b[0], 128.7], wing, main);
  wall(B, 'auraE', f, [b[0] - S, 128.1], main, top);
  solid(B, [f, [b[0], 128.7], d, e], main - 0.05, main + 0.3, RUST);
  solid(B, [f, [b[0] - S, 128.1], [d[0] - S, d[1] - S], [e[0], e[1] - S]], top - 0.05, top + 0.3, RUST);
  solid(B, [[134.5, 131], [147, 133], [148, 174], [141, 176]], top + 0.3, top + 3.2, 0x5b3423);
}

export function* office(B) {
  aura(B); yield;
  airbus(B); yield;
}
