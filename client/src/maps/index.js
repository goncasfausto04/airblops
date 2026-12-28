/**
 * The maps. Free-for-all and zombies can be played on the bridge and the airport
 * (zombies' places on each are in zombies/places/); arena 1v1 only in the office. Nobody plays in the hangar: it is the
 * menu's own room, behind the start, mode and server screens. The class screen and the briefings show the chosen map
 * (a map's MENU_SPOT places the operator there, its ZM_MENU the zombies;
 * app/backdrop.js).
 *
 * API
 *   MAPS            id -> map module ({ ID, NAME, SHORT, DESC, CREDIT?, LABELS, build, ... };
 *                   optional: update(dt) while active, setGraphics(preset), setMood('day' | 'night') on a mood change)
 *                   LIGHT: an indoor map's own light (world/environment.js setLight)
 *   MAP_IDS         ids in menu order (the same list as the protocol's SERVER_MAPS; not the arena's)
 *   DRAFTS          ids of the maps still being made: only a dev build has them, for singleplayer free-for-all
 *   mapFor(id)      the map module (unknown ids: the bridge)
 *   MENU_MAP        the menu's own room (in MAPS so World can build it; never offered to play)
 */
import { SERVER_MAPS } from '@shared/protocol.js';
import { MapAeroporto } from './aeroporto/index.js';
import { MapEscritorio } from './escritorio/index.js';
import { MapHangar } from './hangar/index.js';
import { MapOriente } from './oriente/index.js';
import { MapPonte } from './ponte/index.js';

// (a production build leaves the drafts' code out altogether)
const drafts = import.meta.env.DEV ? { oriente: MapOriente } : {};
export const DRAFTS = Object.keys(drafts);
export const MAPS = { ponte: MapPonte, aeroporto: MapAeroporto, escritorio: MapEscritorio, hangar: MapHangar, ...drafts };
export const MAP_IDS = SERVER_MAPS.filter((id) => MAPS[id]);
export const MENU_MAP = 'hangar';
export const mapFor = (id) => MAPS[id] || MapPonte;
