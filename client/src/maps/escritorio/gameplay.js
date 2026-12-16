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
      [-21.6, 13.0], [-26.6, 10.6], [-19.0, 15.4], [-15.6, 12.4], [-11.2, 9.6], [-6.4, 12.2], [-2.6, 11.8], [-25.0, 7.2], [-18.6, 8.0], [-15.6, 5.6], [-20.6, 1.6], [-24.4, -0.2],
      [-19.6, -3.0], [-19.0, -9.4], [-19.0, -16.0], [-24.6, -12.4], [-14.6, -15.2], [-13.2, -10.8], [-7.6, -11.8], [-10.6, -8.2], [-11.2, -3.8], [-6.2, -3.4], [-10.6, 2.6], [-6.8, 5.6], [-2.4, 6.2], [-2.2, -6.2], [-3.4, -1.6], [-2.4, -10.8]
    ].forEach(([x, z]) => poi(...P.at(x, z)));
    // up the one stair, along the gallery behind its parapet, down the other
    B.routes.push({ name: `GALERIA_${name}`, deadEnd: false, pts: flip([foot.end, top.end, [-18.6, LOFT, 4.8], top.side, foot.side]) });
    // the same stair, to the corner that looks over the hall and the windows
    B.routes.push({ name: `CANTO_${name}`, deadEnd: true, pts: flip([foot.end, top.end, [-17.8, LOFT, 5.1]]) });
    // the far end of the gallery
    B.routes.push({ name: `FUNDO_${name}`, deadEnd: true, pts: flip([foot.side, top.side, [-18.6, LOFT, -11.6], [-20.6, LOFT, -11.3], [-27.2, LOFT, -11.2], [-27.2, LOFT, -13.0]]) });
  });
  // over the bridge from one side's stairs to the other's
  const over = [foot.side, top.side, [GALLERY.x - 1.4, LOFT, 0.3], [0, LOFT, 0]];
  B.routes.push({ name: 'PONTE', deadEnd: false, pts: [...over, ...over.slice(0, 3).reverse().map(([x, y, z]) => [-x, y, -z])] });
  B.routes.push({ name: 'BANCADA', deadEnd: true, pts: [[0, 0, SEATS.z0 - 0.9], [0, SEATS.rise * SEATS.n, SEATS.z0 + SEATS.depth * (SEATS.n - 0.5)]] });
}
