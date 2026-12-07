/**
 * The maps. Free-for-all can be played on any of them; zombies only on the
 * bridge (its stations, climb points and rise holes are placed there). The menu
 * shows the bridge behind it, except the class screen, which shows the chosen
 * map (a map's MENU_SPOT places the operator there; app/backdrop.js).
 *
 * API
 *   MAPS            id -> map module ({ ID, NAME, SHORT, DESC, CREDIT?, LABELS, build, ... })
 *   MAP_IDS         ids in menu order (the same list as the protocol's SERVER_MAPS)
 *   mapFor(id)      the map module (unknown ids: the bridge)
 *   MENU_MAP        the map behind the menu
 */
import { SERVER_MAPS } from '@shared/protocol.js';
import { MapAeroporto } from './aeroporto/index.js';
import { MapPonte } from './ponte/index.js';

export const MAPS = { ponte: MapPonte, aeroporto: MapAeroporto };
export const MAP_IDS = SERVER_MAPS.filter((id) => MAPS[id]);
export const MENU_MAP = 'ponte';
export const mapFor = (id) => MAPS[id] || MapPonte;
