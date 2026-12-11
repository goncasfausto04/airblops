/**
 * Where zombies mode puts things on each map: placesFor(mapId) ->
 *   { brief: { bench, climb },                 the menu briefing's lines for this map
 *     intro,                                   the round 1 banner's line
 *     start: [{ x, z }],                       the players' start spots
 *     entries: [{ kind: 'climb', x0, z0, x1, z1, top } | { kind: 'walk', x0, z0, x1, z1 } | { kind: 'rise', x, z }],
 *     wallBuys: [{ id, price, x, z, nx, nz }], crateSpots: [{ x, z, ry }],
 *     perkSpots: [{ id, x, y, z, ry }], bench: { x, y, z, ry },
 *     doors: [{ id, name, price, piles: [{ box: [minX, maxX, minZ, maxZ], y0?, h?, use?, face? }], lids?: [{ box, y0, y1 }] }] }
 */
import { AEROPORTO } from './aeroporto.js';
import { PONTE } from './ponte.js';

const PLACES = { ponte: PONTE, aeroporto: AEROPORTO };

export const placesFor = (mapId) => PLACES[mapId] || PONTE;
/** Maps zombies can be played on. */
export const ZOMBIES_MAPS = Object.keys(PLACES);
