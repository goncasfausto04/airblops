/**
 * Lisbon's landmarks and the life on the river (backdrop), each at its real
 * place (positions and local north from geo.js):
 *   - downtown: Praça do Comércio (yellow arcaded wings, the Arco da Rua
 *     Augusta, the king's statue) and the Baixa grid behind it; the Castelo de
 *     São Jorge on its hill; the Sé; São Vicente de Fora, the Panteão Nacional
 *     and the Graça church on the eastern hills;
 *   - west: the Basílica da Estrela, the Parliament (São Bento), the
 *     Amoreiras towers, the Monsanto mast, the Águas Livres aqueduct;
 *   - Belém, beyond the bridge: the Jerónimos monastery, the Padrão dos
 *     Descobrimentos, the Torre de Belém, MAAT and the old power station, the
 *     Ajuda palace; far up the river, the Vasco da Gama tower;
 *   - the river: container cranes at Alcântara, a cruise ship at Santa
 *     Apolónia, ferries between Cacilhas and Cais do Sodré, sailing boats;
 *     the Cacilhas ferry terminal and lighthouse; the red Lisnave gantry crane.
 * Sizes are exaggerated about twice over the projection's scale so they read
 * from the map. Each piece is authored facing north (-Z) and turned to the
 * projected north at its site.
 *
 * API: landmarks(B, M), keepOut(x, z) -> true where generated buildings must not stand
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { GEO, WATER_Y, groundAt } from './geo.js';
import { houseRoof, storeyHeight, townMaterials } from './city.js';

const c = { cast: false };
const WHITE = 0xf3efe6, YELLOW = 0xe6bc52;

/** Site of a landmark: its ground height and a local frame (local -Z = north, +X = east). */
function site(B, key, du = 0, dv = 0) {
  const [x0, z0, nx, nz] = GEO.marks[key];
  const x = x0 - nz * du + nx * dv, z = z0 + nx * du + nz * dv;   // offset du east, dv north
  return { x, z, y: groundAt(x, z), f: B.frame(x, z, Math.atan2(-nx, -nz)), n: [nx, nz] };
}

// Areas kept clear of generated buildings: circles [mark, radius] and the bridge's corridor
const CLEAR = [['castle', 30], ['se', 14], ['panteao', 15], ['saoVicente', 16], ['graca', 10], ['estrela', 16], ['saoBento', 22],
  ['amoreiras', 14], ['monsantoMast', 6], ['jeronimos', 34], ['padrao', 10], ['belem', 10], ['maat', 18], ['ajuda', 20], ['cruise', 20],
  ['cristoRei', 32], ['lisnave', 26], ['cacilhas', 14], ['marques', 8], ['vascoDaGama', 8]];
export function keepOut(x, z) {
  for (const [k, r] of CLEAR) { const m = GEO.marks[k]; if ((x - m[0]) ** 2 + (z - m[1]) ** 2 < r * r) return true; }
  // Praça do Comércio and the Baixa: a rectangle in the square's own frame
  const [px, pz, nx, nz] = GEO.marks.praca, dx = x - px, dz = z - pz;
  const u = -dx * nz + dz * nx, v = dx * nx + dz * nz;
  if (Math.abs(u) < 38 && v > -18 && v < 92) return true;
  // The bridge and its viaducts
  const b = GEO.bridge, ax = b.sEnd[0], az = b.sEnd[1], bx = b.nEnd[0] - ax, bz = b.nEnd[1] - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
  if (Math.hypot(x - ax - bx * t, z - az - bz * t) < 40) return true;
  // The aqueduct
  const [[qx, qz], [rx, rz]] = GEO.aqueduct, ex = rx - qx, ez = rz - qz;
  const s = Math.max(0, Math.min(1, ((x - qx) * ex + (z - qz) * ez) / (ex * ex + ez * ez)));
  return Math.hypot(x - qx - ex * s, z - qz - ez * s) < 8;
}

export function landmarks(B, M) {
  const mats = townMaterials();
  praca(B, M, mats);
  castle(B, M);
  churches(B, M, mats);
  west(B, M, mats);
  aqueduct(B, M);
  belem(B, M, mats);
  river(B, M);
  almada(B, M);
}

// ---------------------------------------------------------------------------
// Downtown
// ---------------------------------------------------------------------------
/** Praça do Comércio (open to the river, south), the Arco da Rua Augusta and the Baixa's street grid. */
function praca(B, M, mats) {
  const { f, y } = site(B, 'praca');
  const H = storeyHeight(3), D = 7, half = 18;
  // Paving and the wings: west, east and north (split by the arch)
  f.vis(B.plane(2 * half, 30), M.concPlain, 0, y + 0.08, 0, { tint: 0xd9d1bf, ...c });
  const wing = (lx, lz, w, d) => {
    f.vis(Assets.boxGeo(w, H + 3, d), mats.facade, lx, y - 3 + (H + 3) / 2, lz, { tint: YELLOW, ...c });
    f.vis(houseRoof(), mats.roof, lx, y + H, lz, { sx: w + 0.4, sy: Math.min(w, d) * 0.3, sz: d + 0.4, tint: 0xb85c38, ...c });
    f.vis(Assets.boxGeo(w + 0.1, 2.6, d + 0.1), M.dark, lx, y + 1.3, lz, { tint: 0x5a4a32, ...c });   // the arcades' shade
  };
  [-1, 1].forEach((s) => {
    wing(s * (half + D / 2), 0, D, 30);
    wing(s * (half + D) / 2 + s * 2.2, -15 - D / 2, half + D - 4.4, D);
    // Corner towers on the river front
    f.vis(Assets.boxGeo(9, H + 5, 9), mats.facade, s * (half + D / 2), y - 3 + (H + 5) / 2, 13.5, { tint: YELLOW, ...c });
    f.vis(houseRoof(), M.dark, s * (half + D / 2), y + H + 2, 13.5, { sx: 9.6, sy: 3.4, sz: 9.6, tint: 0x4a4e52, ...c });
  });
  // Arco da Rua Augusta: two piers, the arch and the sculpture group on top
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(2.2, 9, 4), M.concPlain, s * 2.3, y + 4.5, -15 - D / 2, { tint: 0xece6d6, ...c }));
  f.vis(Assets.boxGeo(6.8, 4.5, 4.2), M.concPlain, 0, y + 11.2, -15 - D / 2, { tint: 0xece6d6, ...c });
  f.vis(Assets.boxGeo(3, 2.6, 2), M.concPlain, 0, y + 14.7, -15 - D / 2, { tint: 0xd8d0bf, ...c });
  // King José I on horseback
  f.vis(Assets.boxGeo(2.2, 2.6, 2.2), M.concPlain, 0, y + 1.3, 2, { tint: 0xe2dccc, ...c });
  f.vis(Assets.boxGeo(0.9, 1.8, 2.2), M.paint, 0, y + 3.5, 2, { tint: 0x3c5a48, ...c });
  // The Baixa: a regular grid of five-storey blocks running north from the arch
  const HB = storeyHeight(5);
  for (let row = 0; row < 7; row++) for (let col = -3; col <= 2; col++) {
    const u = col * 12 + 6, v = -26 - row * 10.5;
    const tint = [0xe9cf7a, 0xe6aaa2, 0xf1ede4, 0xe0a866, 0xf3e2c0][Assets.hash(row, col, 9) * 5 | 0];
    const g = groundAt(...pt(f, u, v)) || y;
    f.vis(Assets.boxGeo(9.5, HB + 3, 8), mats.facade, u, g - 3 + (HB + 3) / 2, v, { tint, ...c });
    f.vis(houseRoof(), mats.roof, u, g + HB, v, { sx: 9.9, sy: 2.4, sz: 8.4, tint: 0xbd6440, ...c });
  }
}
const pt = (f, u, v) => f.pt(u, v);

/** Castelo de São Jorge: curtain walls with battlements and square towers on the hilltop, among pines. */
function castle(B, M) {
  const { f, y: y0 } = site(B, 'castle'), stone = { tint: 0xc4b699, ...c }, W = 40, D = 26, wallH = 8, t = 2.4;
  const y = y0 - 2;
  const merlons = (ax, az, bx, bz, top) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 2.2), ry = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k < n; k++) { const s = (k + 0.5) / n; f.vis(Assets.boxGeo(t, 1.1, 1.1), M.concPlain, ax + (bx - ax) * s, top + 0.55, az + (bz - az) * s, { ry, ...stone }); }
  };
  const corners = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
  corners.forEach(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % 4], len = Math.hypot(bx - ax, bz - az);
    f.vis(Assets.boxGeo(t, wallH + 2, len), M.concPlain, (ax + bx) / 2, y + (wallH + 2) / 2, (az + bz) / 2, { ry: Math.atan2(bx - ax, bz - az), ...stone });
    merlons(ax, az, bx, bz, y + wallH + 2);
  });
  [...corners, [0, -D / 2], [0, D / 2], [-W / 2, 0], [W / 2, 0]].forEach(([tx, tz], k) => {
    const s = k < 4 ? 6 : 5, th = wallH + 6 + (k % 3) * 1.5;
    f.vis(Assets.boxGeo(s, th, s), M.concPlain, tx, y + th / 2, tz, stone);
    merlons(tx - s / 2, tz - s / 2, tx + s / 2, tz - s / 2, y + th);
    merlons(tx - s / 2, tz + s / 2, tx + s / 2, tz + s / 2, y + th);
  });
  f.vis(Assets.boxGeo(10, 16, 9), M.concPlain, -6, y + 8, 2, stone);
  merlons(-11, -2.5, -1, -2.5, y + 16); merlons(-11, 6.5, -1, 6.5, y + 16);
  f.vis(Assets.cylGeo(0.2, 0.2, 6, 6), M.steel, -6, y + 19, 2, { tint: 0x55595d, ...c });
  f.vis(Assets.boxGeo(0.15, 1.8, 3), M.paint, -6, y + 21, 3.5, { tint: 0x1f7a3a, ...c });
  // Pines around the walls
  for (let k = 0; k < 22; k++) {
    const a = Assets.hash(k, 1, 33) * Math.PI * 2, r = 26 + Assets.hash(k, 2, 33) * 14;
    const [x, z] = f.pt(Math.cos(a) * r, Math.sin(a) * r * 0.75), g = groundAt(x, z), s = 2.4 + Assets.hash(k, 3, 33) * 1.6;
    B.vis(Assets.sphGeo(1, 7, 5), M.grass, x, g + s * 1.1, z, { sx: s * 1.4, sy: s * 0.7, sz: s * 1.4, tint: 0x3f6536, ...c });
  }
}

/** The Sé, São Vicente de Fora, the Panteão Nacional and the Graça church. */
function churches(B, M, mats) {
  // Sé: Romanesque nave with two crenellated towers on its west front
  {
    const { f, y } = site(B, 'se'), s = { tint: 0xd2c6ab, ...c };
    f.vis(Assets.boxGeo(20, 11, 9), M.concPlain, 2, y + 3.5, 0, s);
    f.vis(houseRoof(), mats.roof, 2, y + 9, 0, { sx: 20.4, sy: 2.4, sz: 9.4, tint: 0xa8492c, ...c });
    [-1, 1].forEach((k) => {
      f.vis(Assets.boxGeo(5, 18, 5), M.concPlain, -9, y + 7, k * 3.4, s);
      for (let m = 0; m < 2; m++) f.vis(Assets.boxGeo(5, 1.2, 1.2), M.concPlain, -9, y + 16.6, k * 3.4 - 1.8 + m * 3.6, s);
    });
    f.vis(Assets.cylGeo(1.6, 1.6, 0.4, 14), M.dark, -11.6, y + 10, 0, { rz: Math.PI / 2, ...c });
  }
  // São Vicente de Fora: white facade between two towers, a dome behind
  {
    const { f, y } = site(B, 'saoVicente'), w = { tint: 0xefe8d8, ...c };
    f.vis(Assets.boxGeo(18, 12, 12), M.concPlain, 0, y + 4, 0, w);
    [-1, 1].forEach((k) => {
      f.vis(Assets.boxGeo(4.2, 17, 4.2), M.concPlain, k * 9, y + 6.5, 5, w);
      f.vis(houseRoof(), M.concPlain, k * 9, y + 15, 5, { sx: 4.6, sy: 3, sz: 4.6, tint: 0xbab3a6, ...c });
    });
    f.vis(Assets.cylGeo(3, 3, 3, 14), M.concPlain, 0, y + 11.5, -2, w);
    f.vis(Assets.sphGeo(3.2, 14, 8), M.concPlain, 0, y + 13, -2, { sy: 0.9, ...w });
  }
  // Panteão Nacional (Santa Engrácia): Greek-cross church, drum and white dome, corner towers
  {
    const { f, y } = site(B, 'panteao'), w = { tint: WHITE, ...c };
    f.vis(Assets.boxGeo(15, 12, 7), M.concPlain, 0, y + 4, 0, w);
    f.vis(Assets.boxGeo(7, 12, 15), M.concPlain, 0, y + 4, 0, w);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => f.vis(Assets.boxGeo(3.4, 14, 3.4), M.concPlain, a * 5.5, y + 5, b * 5.5, w));
    f.vis(Assets.cylGeo(4.4, 4.4, 4.5, 18), M.concPlain, 0, y + 12.2, 0, w);
    f.vis(Assets.sphGeo(4.6, 18, 9), M.concPlain, 0, y + 14.4, 0, { sy: 1.05, ...w });
    f.vis(Assets.cylGeo(0.9, 0.9, 2.4, 8), M.concPlain, 0, y + 20, 0, w);
  }
  // Graça: church, bell tower and convent on the hill north of the castle
  {
    const { f, y } = site(B, 'graca'), w = { tint: 0xeee4cf, ...c };
    f.vis(Assets.boxGeo(14, 9, 7), M.concPlain, 0, y + 2.5, 0, w);
    f.vis(houseRoof(), mats.roof, 0, y + 7, 0, { sx: 14.4, sy: 2, sz: 7.4, tint: 0xb3532f, ...c });
    f.vis(Assets.boxGeo(3, 15, 3), M.concPlain, 6, y + 5.5, 3, w);
    f.vis(houseRoof(), M.concPlain, 6, y + 13, 3, { sx: 3.4, sy: 2.4, sz: 3.4, tint: 0xa9a194, ...c });
  }
}

// ---------------------------------------------------------------------------
// West of downtown
// ---------------------------------------------------------------------------
function west(B, M, mats) {
  // Basílica da Estrela: white basilica, drum and dome, two bell towers on the front (south)
  {
    const { f, y } = site(B, 'estrela'), w = { tint: 0xf1ede4, ...c };
    f.vis(Assets.boxGeo(13, 12, 22), M.concPlain, 0, y + 4, 0, w);
    [-1, 1].forEach((k) => {
      f.vis(Assets.boxGeo(3.6, 18, 3.6), M.concPlain, k * 6.2, y + 7, 9.5, w);
      f.vis(Assets.sphGeo(1.9, 10, 6), M.concPlain, k * 6.2, y + 16.4, 9.5, { sy: 1.3, tint: 0xd8d4cc, ...c });
    });
    f.vis(Assets.cylGeo(3.8, 3.8, 4, 16), M.concPlain, 0, y + 12, -2, w);
    f.vis(Assets.sphGeo(4, 16, 8), M.concPlain, 0, y + 14, -2, { sy: 1.15, ...w });
    f.vis(Assets.cylGeo(0.8, 0.8, 2.6, 8), M.concPlain, 0, y + 20, -2, w);
  }
  // Parliament (Palácio de São Bento): long white neoclassical front with a portico, facing the river
  {
    const { f, y } = site(B, 'saoBento'), w = { tint: 0xf2eee6, ...c };
    f.vis(Assets.boxGeo(36, 12, 15), M.concPlain, 0, y + 3, 0, w);
    f.vis(Assets.boxGeo(13, 13.5, 5), M.concPlain, 0, y + 3.75, 9, w);
    f.vis(houseRoof(), M.concPlain, 0, y + 10.5, 9, { sx: 13.6, sy: 3, sz: 5.4, tint: 0xe6e1d6, ...c });
    for (let k = -2.5; k <= 2.5; k++) f.vis(Assets.cylGeo(0.45, 0.45, 7, 8), M.concPlain, k * 2.3, y + 3.5, 11.8, w);
    f.vis(Assets.boxGeo(14, 1.2, 4), M.concPlain, 0, y + 0.4, 13.5, { tint: 0xd8d2c4, ...c });
  }
  // Amoreiras: three postmodern towers, pink with black tops
  {
    const { f, y } = site(B, 'amoreiras');
    [[0, 0, 6.5, 26], [-8, 5, 6, 22], [6, 7, 5.5, 20]].forEach(([lx, lz, s, h]) => {
      f.vis(Assets.boxGeo(s, h - 3, s), mats.modern, lx, y + (h - 3) / 2 - 1, lz, { tint: 0xd9a296, ...c });
      f.vis(Assets.boxGeo(s * 0.9, 4, s * 0.9), M.dark, lx, y + h - 2.5, lz, { tint: 0x23262e, ...c });
      f.vis(houseRoof(), M.dark, lx, y + h - 0.5, lz, { sx: s * 0.7, sy: 2.5, sz: s * 0.7, tint: 0x30333a, ...c });
    });
  }
  // Monsanto's transmitter mast, red and white
  {
    const { f, y } = site(B, 'monsantoMast');
    for (let k = 0; k < 8; k++) f.vis(Assets.boxGeo(1.4 - k * 0.1, 4, 1.4 - k * 0.1), M.paint, 0, y + 2 + k * 4, 0, { tint: k % 2 ? 0xf2f2ee : 0xc23b2c, ...c });
    f.vis(Assets.cylGeo(0.15, 0.15, 6, 6), M.steel, 0, y + 36, 0, { tint: 0xcccccc, ...c });
  }
  // Marquês de Pombal: the column at the top of the Avenida
  {
    const { f, y } = site(B, 'marques');
    f.vis(Assets.boxGeo(3, 3, 3), M.concPlain, 0, y + 1.5, 0, { tint: 0xe2dccc, ...c });
    f.vis(Assets.cylGeo(0.7, 0.8, 11, 10), M.concPlain, 0, y + 8.5, 0, { tint: 0xe8e2d4, ...c });
    f.vis(Assets.boxGeo(0.8, 1.6, 1.4), M.paint, 0, y + 14.8, 0, { tint: 0x3c5a48, ...c });
  }
}

/** Águas Livres aqueduct: a row of tall stone arches across the Alcântara valley. */
function aqueduct(B, M) {
  const [[ax, az], [bx, bz]] = GEO.aqueduct, len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
  const top = Math.max(groundAt(ax, az), groundAt(bx, bz)) + 2, n = Math.max(6, Math.round(len / 6)), stone = { tint: 0xcfc3a9, ...c };
  B.vis(Assets.boxGeo(2.4, 2.4, len + 4), M.concPlain, (ax + bx) / 2, top + 1.2, (az + bz) / 2, { ry, ...stone });
  for (let i = 0; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, g = groundAt(x, z) - 1;
    if (g < top - 1) B.vis(Assets.boxGeo(2.4, top - g, 2.2), M.concPlain, x, (top + g) / 2, z, { ry, ...stone });
    if (i < n) {   // arch head between this pier and the next
      const mx = ax + (bx - ax) * (i + 0.5) / n, mz = az + (bz - az) * (i + 0.5) / n;
      B.vis(Assets.boxGeo(2.2, 2.2, len / n), M.concPlain, mx, top - 1.1, mz, { ry, ...stone });
    }
  }
}

// ---------------------------------------------------------------------------
// Belém and the far east
// ---------------------------------------------------------------------------
function belem(B, M, mats) {
  // Jerónimos: the long white monastery front with its church at the east end
  {
    const { f, y } = site(B, 'jeronimos'), s = { tint: 0xe9dfc6, ...c };
    f.vis(Assets.boxGeo(52, 11, 9), M.concPlain, -6, y + 3.5, 0, s);
    f.vis(houseRoof(), mats.roof, -6, y + 9, 0, { sx: 52.4, sy: 2, sz: 9.4, tint: 0x9f5a3e, ...c });
    f.vis(Assets.boxGeo(14, 14, 14), M.concPlain, 22, y + 5, -2, s);
    f.vis(Assets.boxGeo(4, 19, 4), M.concPlain, 26, y + 7.5, 4, s);
    f.vis(Assets.sphGeo(2, 10, 6), M.concPlain, 26, y + 17.5, 4, { sy: 1.2, tint: 0xd0c6b0, ...c });
    f.vis(B.plane(48, 22), M.grass, -4, y + 0.1, 20, { tint: 0x6f9a4c, ...c });   // Praça do Império gardens
  }
  // Padrão dos Descobrimentos: the tall white prow on the waterfront
  {
    const { f, y } = site(B, 'padrao'), w = { tint: 0xefeadf, ...c };
    f.vis(Assets.boxGeo(2.6, 15, 3.6), M.concPlain, 0, y + 7.5, 0, w);
    f.vis(Assets.boxGeo(1.4, 14, 2), M.concPlain, 0, y + 7, 1.8, w);
    f.vis(Assets.boxGeo(3, 2.2, 10), M.concPlain, 0, y + 4, 6, { rx: -0.45, ...w });
    f.vis(Assets.boxGeo(0.5, 5, 6), M.concPlain, 0, y + 11, -0.2, { tint: 0xe2dccd, ...c });
  }
  // Torre de Belém: bastion on the water and the tower, with corner turrets
  {
    const { f, y } = site(B, 'belem'), s = { tint: 0xe6dcc4, ...c };
    const g = Math.max(WATER_Y, y);
    f.vis(Assets.boxGeo(9, 5, 7), M.concPlain, 0, g + 0.5, 3, s);
    f.vis(Assets.boxGeo(4.6, 12, 4.6), M.concPlain, 0, g + 5, -1, s);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => f.vis(Assets.cylGeo(0.5, 0.5, 1.6, 8), M.concPlain, a * 2.1, g + 11.6, -1 + b * 2.1, s));
  }
  // MAAT (low and curved, white) and the old red-brick power station beside it
  {
    const { f, y } = site(B, 'maat');
    f.vis(Assets.cylGeo(4, 4, 24, 16, true), M.concPlain, -6, y - 1.5, 0, { rz: Math.PI / 2, sy: 1, sz: 0.6, tint: 0xf2f1ec, ...c });
    f.vis(Assets.boxGeo(16, 9, 10), M.concPlain, 14, y + 3.5, -4, { tint: 0xa5543c, ...c });
    [0, 1, 2].forEach((k) => f.vis(Assets.cylGeo(0.8, 1, 9, 8), M.concPlain, 9 + k * 5, y + 11, -4, { tint: 0x9a4c36, ...c }));
  }
  // Palácio da Ajuda on the hill
  {
    const { f, y } = site(B, 'ajuda');
    f.vis(Assets.boxGeo(34, 12, 16), M.concPlain, 0, y + 3, 0, { tint: 0xe8e0d4, ...c });
    f.vis(Assets.boxGeo(36, 0.8, 18), M.concPlain, 0, y + 9.4, 0, { tint: 0xcfc8bb, ...c });
  }
  // Vasco da Gama tower, far up the river: a shaft with its sail-like top
  {
    const { f, y } = site(B, 'vascoDaGama'), w = { tint: 0xe4e6e8, ...c };
    f.vis(Assets.boxGeo(3, 40, 5), M.concPlain, 0, y + 18, 0, w);
    f.vis(Assets.boxGeo(9, 7, 6), M.concPlain, 3, y + 36, 0, { tint: 0x9aa7b4, ...c });
    f.vis(Assets.boxGeo(1, 14, 7), M.concPlain, 1, y + 43, 0, { rz: -0.35, ...w });
  }
}

// ---------------------------------------------------------------------------
// The river
// ---------------------------------------------------------------------------
function river(B, M) {
  // Alcântara container terminal: ship-to-shore cranes on the quay, booms over the water, containers behind
  const boxes = [0x2a5aa6, 0xb83a2c, 0xe8e4dc, 0x3f7a34, 0xd08a2c, 0x5a5f66];
  GEO.cranes.forEach(([x, z, wx, wz], i) => {
    const ry = Math.atan2(wx - x, wz - z), f = B.frame(x, z, ry), y = Math.max(0.5, groundAt(x, z)), red = { tint: 0xb73b2b, ...c };
    [[-3, -4], [3, -4], [-3, 4], [3, 4]].forEach(([lx, lz]) => f.vis(Assets.boxGeo(0.9, 15, 0.9), M.paint, lx, y + 7.5, lz, red));
    [-3, 3].forEach((lx) => f.vis(Assets.boxGeo(0.8, 0.8, 9), M.paint, lx, y + 14.6, 0, red));
    f.vis(Assets.boxGeo(2.4, 1.6, 34), M.paint, 0, y + 16, 7, { tint: 0xf0eeea, ...c });
    f.vis(Assets.boxGeo(3, 3, 4), M.paint, 0, y + 14.4, -3, { tint: 0xf0eeea, ...c });
    f.vis(Assets.boxGeo(0.6, 6, 0.6), M.paint, 0, y + 19.5, -2, red);
    for (let k = 0; k < 6; k++) {   // container stacks inland
      const h = 1 + Math.floor(Assets.hash(i, k, 5) * 3);
      for (let s = 0; s < h; s++) f.vis(Assets.boxGeo(2.4, 2.4, 5.6), M.paint, -6 + (k % 3) * 2.8, y + 1.2 + s * 2.4, -12 - Math.floor(k / 3) * 6.4, { tint: boxes[(i + k + s) % boxes.length], ...c });
    }
  });
  // Cruise ship moored at the Santa Apolónia terminal (along the quay, in the water)
  {
    const { f } = site(B, 'cruise', 0, -14), w = { tint: 0xf4f4f2, ...c }, y = WATER_Y;
    f.vis(Assets.boxGeo(56, 6, 7.5), M.white, 0, y + 2, 0, { tint: 0xf2f2f0, ...c });
    f.vis(Assets.boxGeo(56.2, 1.2, 7.7), M.paint, 0, y - 0.2, 0, { tint: 0x22355a, ...c });
    f.vis(Assets.boxGeo(44, 6, 6.6), M.white, -2, y + 8, 0, w);
    for (let k = 0; k < 4; k++) f.vis(Assets.boxGeo(44.2, 0.5, 6.8), M.dark, -2, y + 6 + k * 1.5, 0, { tint: 0x2e3a48, ...c });
    f.vis(Assets.boxGeo(30, 2.2, 5.6), M.white, -4, y + 12, 0, w);
    f.vis(Assets.boxGeo(4, 4, 3.4), M.paint, -16, y + 14.5, 0, { tint: 0x1d2c4a, ...c });
    f.vis(Assets.sphGeo(3.8, 10, 6), M.white, 28, y + 2, 0, { sx: 1.4, sz: 0.95, tint: 0xf2f2f0, ...c });
  }
  // Ferries crossing between Cacilhas and Cais do Sodré, and a few sailing boats
  const [cx, cz] = GEO.marks.cacilhas, [sx, sz] = GEO.marks.caisSodre;
  const ry = Math.atan2(sx - cx, sz - cz);
  const len = Math.hypot(sx - cx, sz - cz), px = (cz - sz) / len, pz = (sx - cx) / len;
  const wet = (x, z) => groundAt(x, z) < WATER_Y - 1;
  [[0.2, 0, 12], [0.5, Math.PI, -20], [0.78, 0, 8]].forEach(([t, flip, off]) => {
    const x = cx + (sx - cx) * t + px * off, z = cz + (sz - cz) * t + pz * off;
    if (wet(x, z)) ferry(B, M, x, z, ry + flip);
  });
  // Sailing boats on the reach between the airbase and the bridge, and beyond it
  [[-120, -250, 0.4], [40, -225, -0.3], [170, -250, 1.2], [-60, -300, 0.9], [120, -420, 2.1], [-150, -470, 2.6], [250, -330, 1.7]]
    .forEach(([x, z, r]) => { if (wet(x, z)) sailboat(B, M, x, z, r); });
}

function ferry(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), y = WATER_Y;
  f.vis(Assets.boxGeo(4.4, 2, 13), M.white, 0, y + 0.6, 0, { tint: 0xf2f2ee, ...c });
  f.vis(Assets.boxGeo(4.5, 0.6, 13.1), M.paint, 0, y + 1.2, 0, { tint: 0xe2701f, ...c });
  f.vis(Assets.boxGeo(3.6, 2, 8), M.white, 0, y + 2.6, 0.5, { tint: 0xf4f4f0, ...c });
  f.vis(Assets.boxGeo(3.7, 0.6, 8.1), M.dark, 0, y + 2.8, 0.5, { tint: 0x2a3440, ...c });
  f.vis(Assets.boxGeo(2.6, 1.3, 2.4), M.white, 0, y + 4.2, -1.6, { tint: 0xf4f4f0, ...c });
}

function sailboat(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), y = WATER_Y;
  f.vis(Assets.boxGeo(1.6, 0.9, 5.5), M.white, 0, y + 0.3, 0, { tint: 0xf2f2ee, ...c });
  f.vis(Assets.cylGeo(0.07, 0.07, 7, 5), M.steel, 0, y + 4.2, -0.4, { tint: 0xd0d0d0, ...c });
  f.vis(Assets.boxGeo(0.05, 5.8, 2.6), M.white, 0, y + 3.8, 0.9, { rx: -0.12, tint: 0xfaf8f2, ...c });
}

// ---------------------------------------------------------------------------
// Almada's waterfront
// ---------------------------------------------------------------------------
function almada(B, M) {
  // Cacilhas: the ferry terminal on the quay and the little lighthouse
  {
    const { f, y } = site(B, 'cacilhas');
    const g = Math.max(0.4, y);
    f.vis(Assets.boxGeo(16, 5, 8), M.panel, 0, g + 1.5, 0, { tint: 0xe6e2da, ...c });
    f.vis(Assets.boxGeo(17, 0.6, 9), M.paint, 0, g + 4.3, 0, { tint: 0x2f6f9a, ...c });
    f.vis(Assets.cylGeo(0.6, 0.8, 7, 10), M.paint, 11, g + 3.5, -2, { tint: 0xf2f0ea, ...c });
    f.vis(Assets.cylGeo(0.85, 0.85, 1.2, 10), M.paint, 11, g + 7.3, -2, { tint: 0xc23b2c, ...c });
  }
  // The red Lisnave gantry crane over the old dry dock, its name on the girder
  {
    const { f, y } = site(B, 'lisnave'), red = { tint: 0xb3392a, ...c };
    [-15, 15].forEach((lx) => [-3, 3].forEach((lz) => f.vis(Assets.boxGeo(1.8, 22, 1.8), M.paint, lx, y + 11, lz, red)));
    [-15, 15].forEach((lx) => f.vis(Assets.boxGeo(1.6, 1.6, 8), M.paint, lx, y + 1, 0, red));
    f.vis(Assets.boxGeo(36, 3.6, 4), M.paint, 0, y + 23.2, 0, red);
    const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'LISNAVE', y: 0.55, size: 0.62 }], { w: 1024, h: 128, bg: '#b3392a', fg: '#f4efe6' }), roughness: 0.7 });
    [-1, 1].forEach((s) => f.vis(Assets.boxGeo(20, 2.4, 0.1), sign, 0, y + 23.2, s * 2.06, { keepUV: true, ry: s > 0 ? 0 : Math.PI, ...c }));
    f.vis(Assets.boxGeo(5, 3, 4), M.paint, 6, y + 20, 0, { tint: 0xd8d4cc, ...c });
  }
}
