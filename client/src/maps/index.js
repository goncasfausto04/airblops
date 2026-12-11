/**
 * The maps. Free-for-all and zombies can be played on either (zombies' places
 * on each map are in zombies/places/). The menu shows the bridge behind it,
 * except the class screen and the zombies briefing, which show the chosen map
 * (a map's MENU_SPOT places the operator there, its ZM_MENU the zombies;
 * app/backdrop.js).
 *
 * API
 *   MAPS            id -> map module ({ ID, NAME, SHORT, DESC, CREDIT?, LABELS, build, ... };
 *                   optional: update(dt) while active, setMood('day' | 'night') on a mood change)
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
