/* ==========================================================================
 * UI — HUD, menus, scoreboard, results, minimap
 * --------------------------------------------------------------------------
 * The only module that touches the DOM. Per-frame HUD updates are dirty-
 * checked (text is only written when it changes).
 *
 * API
 *   init()
 *   setScreen(name)                    'loading' | 'login' | 'menu' | 'hud' | 'results'
 *   renderClasses(onPick)              menu list + in-match picker (+ detail card)
 *   hud(player, game, cls, wep, slot, arena, gg)  per-frame HUD values (arena: Arena.score(), gg: GunGame.info(), or null)
 *   minimap(player, game, bots, peers, uav, dots)   centred on `player` (or whatever has a pos and a yaw)
 *   drawMapPreview(mapId?)           the menu's map card plan (default: the active map); false, and an empty card, if it isn't built
 *   banner(title, sub), toast(msg), killfeed(killer, victim, weapon, head, mine)
 *   hitmarker(head, kill, popText), damage(relAngle, strength), flash(strength)
 *   progress(label | null, fraction), hint(text | null)
 *   crosshair(visible, gapPx), scope(visible, breathText)
 *   death(info | null), deathTimer(seconds, nextClassName | null)
 *   scoreboard(visible, data), results(data), resultsNote(text), overlay(name, visible), isOpen(name)
 *   pointerHint(visible), adminTag(labels)   (admin switches in use, testing)
 *   fps(ms, on, extra)                 the FPS counter (a setting; call every frame), extra() after it
 *   Zombies (ui/zombies.js): zombiesMode(on), zombies(data), zombiesPoints(n),
 *                              inventory({ rows, note } | null)   which weapon each number holds
 *                              spectate({ name, down, hp, keys } | null)   the card while watching a teammate
 *   Bomb car (ui/drive.js): drive({ left, hp, keys } | null)   the card while driving it
 *   Lobby: records(data | null)
 * ========================================================================== */
import { initDom } from './dom.js';
import { drive } from './drive.js';
import { banner, crosshair, damage, death, deathTimer, flash, fps, hint, hitmarker, hud, initHud, killfeed, progress, scope, toast } from './hud.js';
import { drawMapPreview, initMap, minimap } from './map.js';
import { renderClasses, results, resultsNote, scoreboard } from './menus.js';
import { matchProgress, progressCard } from './progress.js';
import { adminTag, isOpen, overlay, pointerHint, setScreen } from './screens.js';
import { inventory, records, spectate, zombies, zombiesMode, zombiesPoints } from './zombies.js';

/** Cache DOM elements and create the HUD and minimap resources. */
function init() {
  initDom();
  initHud();
  initMap();
}

export const UI = {
  init, setScreen, overlay, isOpen, renderClasses, hud, fps, banner, toast, killfeed, hitmarker, damage, flash,
  progress, hint, crosshair, scope, death, deathTimer, scoreboard, results, resultsNote, matchProgress, progressCard, pointerHint, minimap, drawMapPreview,
  zombiesMode, zombies, zombiesPoints, inventory, spectate, drive, records, adminTag
};
