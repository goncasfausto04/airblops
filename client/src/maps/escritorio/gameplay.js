/**
 * Spawns (the same places at each end, team A west and B east; the arena draws one and swaps the ends), the bot's patrol points on the floor, and the ways over the upper
 * level (routes: straight lines a bot walks, clear of the furniture up there).
 */
import * as THREE from 'three';
import { GALLERY, LOFT, SEATS, SPAWNS, STAIRS } from './layout.js';
import { placed } from './placed.js';

export function gameplayData(B) {
  SPAWNS.forEach(([x, z]) => B.spawns.push({ x, z, team: 'A' }, { x: -x, z: -z, team: 'B' }));
  const { side, end } = STAIRS, poi = (x, z) => B.pois.push(new THREE.Vector3(x, 0, z));
  const foot = { side: [side.x + 0.9, 0, side.z], end: [end.x, 0, end.z + 0.9] }, top = { side: [GALLERY.x - 1.4, LOFT, side.z], end: [end.x, LOFT, GALLERY.z - 0.9] };
  [false, true].forEach((turn) => {
    const P = placed(B, { turn }), flip = (list) => list.map(([x, y, z]) => { const [a, b] = P.at(x, z); return [a, y, b]; }), name = turn ? 'LESTE' : 'OESTE';
    [
      [-22, 13.4], [-17.2, 13.4], [-13.4, 10.6], [-9.0, 9.4], [-4.6, 10.0], [-21.2, 7.4], [-14.8, 7.4], [-17.6, 3.4], [-20.4, -0.2], [-16.2, -3.2], [-16.0, -8.2],
      [-15.8, -11.6], [-19.2, -10.6], [-12.6, -10.6], [-7.6, -11.2], [-8.0, -7.4], [-7.2, -1.8], [-11.4, 1.6], [-12.4, 7.2], [-2.0, -5.4], [-3.4, -1.6], [-2.2, -9.4]
    ].forEach(([x, z]) => poi(...P.at(x, z)));
    // up the one stair, along the gallery behind its parapet, down the other
    B.routes.push({ name: `GALERIA_${name}`, deadEnd: false, pts: flip([foot.end, top.end, [-15.5, LOFT, 4.2], top.side, foot.side]) });
    // the same stair, to the corner that looks over the hall and the windows
    B.routes.push({ name: `CANTO_${name}`, deadEnd: true, pts: flip([foot.end, top.end, [-14.8, LOFT, 5.1]]) });
    // the far end of the gallery
    B.routes.push({ name: `FUNDO_${name}`, deadEnd: true, pts: flip([foot.side, top.side, [-18.6, LOFT, -5.0], [-18.6, LOFT, -9.4], [-23.2, LOFT, -9.6], [-23.2, LOFT, -11.6]]) });
  });
  // over the bridge from one side's stairs to the other's
  const over = [foot.side, top.side, [GALLERY.x - 1.4, LOFT, 0.3], [0, LOFT, 0]];
  B.routes.push({ name: 'PONTE', deadEnd: false, pts: [...over, ...over.slice(0, 3).reverse().map(([x, y, z]) => [-x, y, -z])] });
  B.routes.push({ name: 'BANCADA', deadEnd: true, pts: [[0, 0, SEATS.z0 - 0.9], [0, SEATS.rise * SEATS.n, SEATS.z0 + SEATS.depth * (SEATS.n - 0.5)]] });
}
