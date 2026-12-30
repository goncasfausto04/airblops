/**
 * Where zombies mode puts things on each of its maps (ZOMBIES_MAPS in shared/protocol.js): placesFor(mapId) ->
 *   { brief: { bench, climb },                 the menu briefing's lines for this map
 *     intro,                                   the round 1 banner's line
 *     start: [{ x, z }],                       the players' start spots
 *     zones?: { name: door id },               areas shut until that door is bought: an entry or a crate spot with a
 *                                              `zone` is used only once it is open (one without: from the start)
 *     entries: [{ kind: 'climb', x0, z0, x1, z1, top } | { kind: 'walk', x0, z0, x1, z1 } | { kind: 'rise', x, z }],
 *                                              y?: the floor's height where they land, y0?: where they set off (as y)
 *     wallBuys: [{ id, price, x, y?, z, nx, nz }], crateSpots: [{ x, y?, z, ry }],
 *     perkSpots: [{ id, x, y, z, ry }], bench: { x, y, z, ry },
 *     routes?: [{ name, deadEnd, pts: [[x, y, z]] }],  ways up only the horde takes, beside the map's own (World.routes)
 *     doors: [{ id, name, price, piles: [{ box: [minX, maxX, minZ, maxZ], y0?, h?, use?, face? }], lids?: [{ box, y0, y1 }],
 *              boards?: [{ box, y0, y1 }], fences?: [{ box, y0, y1, capped? }] }] }
 *                                              boards: planks over windows; fences: mesh on roofs, which stops
 *                                              people far above its top unless capped (all go with the door)
 */
import { AEROPORTO } from './aeroporto.js';
import { ORIENTE } from './oriente.js';
import { PONTE } from './ponte.js';

const PLACES = { ponte: PONTE, aeroporto: AEROPORTO, oriente: ORIENTE };

export const placesFor = (mapId) => PLACES[mapId] || PONTE;
