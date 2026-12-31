/* ==========================================================================
 * AIRBLOPS — client entry point
 * ==========================================================================
 * Folder map (each folder holds one component; every file starts with a
 * comment describing what it owns and its API):
 *
 *   core/        utils (U), config (settings, weapons), shared
 *                state (S), keyboard state (Input), colour-management patch
 *   audio/       Web Audio and bundled gun recordings, footsteps, UI, zombies, the menu music,
 *                the zombies night's ambience, the zombies announcer (speech synthesis)
 *   assets/      geometry kit, procedural textures, gun materials, effect sprites
 *   weapons/     gun models (one file per gun in models/), optics, hands, flash, skins
 *   characters/  the soldiers: body, gear, held gun and procedural animation
 *   world/       batching, colliders & builders, materials, sky, falling ash,
 *                breakable glass, props, aircraft lofts, physics queries, navigation, and
 *                one slot per built map — facade in world/index.js
 *   maps/        the list of maps (maps/index.js) and one folder per map, one file per area:
 *                ponte/ (the bridge), aeroporto/ (the airport); both play free-for-all and zombies;
 *                escritorio/ (the office) is for arena 1v1 only
 *   effects/     pooled tracers, impacts, decals, explosions, grenades, glass shards, shurikens
 *   bots/        bot AI (perception, navigation, combat); sync.js shares them on a server
 *   net/         multiplayer game servers (through the Airblops server), accounts, records
 *   ui/          DOM: HUD, menus, scoreboard, minimap; fonts.js registers the display face
 *   player/      local player (movement, camera, gunplay) and first-person viewmodel
 *   match/       match flow, scoring, spawns, killstreaks, explosions; arena 1v1's rounds (arena.js);
 *                XP, levels and credits (progress.js), your guns' skins (armoury.js)
 *   zombies/     co-op zombies mode: rules, horde (host simulation and mirror; climbs to
 *                campers), instanced zombie models, stations (racks, crate, perks, bench,
 *                debris), power-ups, and places/ (where all that goes on each map)
 *                — facade in zombies/index.js
 *   app/         renderer, input & pointer lock, loading screen and server wake-up (loading.js), login, menu
 *                screens (menu.js; servers.js is the server browser), their 3D backdrop
 *                (backdrop.js), the saved pictures of the tiles and the loading screen
 *                (pictures.js; photos.js takes them), the Armoury (armoury.js), boot & frame loop
 *
 * Conventions
 *   - Units are metres and seconds. +Y is up. Characters face -Z when yaw = 0;
 *     forward = (-sin(yaw), 0, -cos(yaw)), right = (cos(yaw), 0, -sin(yaw)).
 *   - Gun models: origin at the trigger, bore along -Z at y = 0.
 *   - Colours written as hex are sRGB (see core/color.js).
 *   - Modules expose one namespace object (World, Player, UI, ...) and talk to
 *     each other only through those and the shared state object S.
 *
 * Extending
 *   - New weapon: add an entry to Config.WEAPONS and a builder in weapons/models/.
 *   - New perk or body type: add it to PERKS or BODIES (core/loadouts.js); the loadout screen shows it.
 *   - New map:    add a folder under maps/ that calls World.B helpers and fills
 *                 spawns / pois / routes (see maps/aeroporto/), list it in maps/index.js
 *                 and in SERVER_MAPS (shared/protocol.js; a protocol version bump); for
 *                 zombies also in ZOMBIES_MAPS there, with its places in zombies/places/.
 * ========================================================================== */

// Must stay the first import: it patches THREE.Color before any colour is created.
import './core/color.js';
import './styles/main.css';
import './ui/fonts.js';
import { Main } from './app/main.js';
import { Announcer } from './audio/announcer.js';
import { Sfx } from './audio/sfx.js';
import { Bots } from './bots/bots.js';
import { BotSync } from './bots/sync.js';
import { Config } from './core/config.js';
import { S } from './core/state.js';
import { Effects } from './effects/effects.js';
import { BombCar } from './match/bomb-car.js';
import { Match } from './match/match.js';
import { Loadouts } from './match/my-loadouts.js';
import { Progress } from './match/progress.js';
import { Net } from './net/net.js';
import { Player } from './player/player.js';
import { World } from './world/index.js';
import { Horde } from './zombies/horde.js';
import { Zombies } from './zombies/index.js';

Main.boot().then(() => {
  // Debug handle for the browser console and automated tests, there once the menu is: open the page with ?debug
  if (new URLSearchParams(location.search).has('debug')) {
    window.airblops = { S, Config, World, Bots, BotSync, BombCar, Effects, Net, Match, Loadouts, Player, Progress, Zombies, Horde, Sfx, Announcer };
  }
});
