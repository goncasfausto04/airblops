/* ==========================================================================
 * Main — boot sequence and the frame loop
 * --------------------------------------------------------------------------
 * Boot order: start waking the server -> renderer & scenes, the squad's shapes in
 * the workers -> World, the hangar -> Effects/Viewmodel/UI -> Net -> menus -> the
 * squad, everything on screen drawn once unseen -> input -> loop -> the menu
 * (app/menu.js startMenu: a saved login counts at once and is checked in the
 * background). It stops for breath between the parts, so the loading screen moves.
 * On the menu, in small turns: the mode tiles' maps and pictures, the other maps, the
 * textures nothing has needed yet, the nights' light. Choosing a map that isn't
 * ready brings the loading screen back for the rest of it (loading.js mapReady).
 * Singleplayer never waits for the server; the wake-up request goes out first
 * so a sleeping server is usually up by the time someone opens multiplayer.
 *
 * Each frame: advance the match (or orbit the menu camera), update the sky,
 * then render the world and, in a match, the first-person viewmodel on top.
 * On a multiplayer server a paused match still advances (see sharedPause), and so
 * does a match in a hidden tab (a timer steps it without drawing).
 * The menu music plays whenever the player is not in a match (loading, login,
 * lobby and results screens), unless switched off in the lobby. Audio starts at
 * boot when the browser allows it; otherwise the first click, tap or key press
 * anywhere on the page unlocks it.
 *
 * API (used by Match): onMatchStart(), onMatchEnd()
 * ========================================================================== */
import { ZOMBIES_MAPS } from '@shared/protocol.js';
import { Assets } from '../assets/index.js';
import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { BotSync } from '../bots/sync.js';
import { Config } from '../core/config.js';
import { S, isLive } from '../core/state.js';
import { Effects } from '../effects/effects.js';
import { MAPS, MENU_MAP } from '../maps/index.js';
import { Arena } from '../match/arena.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { Characters } from '../characters/characters.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { bindInput, inMatch, releaseLock, requestLock } from './controls.js';
import { menuCamera, placeMenuOperators, squadGuns, syncBackdrop } from './backdrop.js';
import { breathe, drawn } from './loading.js';
import { nextTileMap, paintNextTile, afterMatch, onSessionExpired, showRoom, startMenu, wireMenus } from './menu.js';
import { adaptResolution, applyQuality, createRenderer, frameInfo, render, warmUp } from './renderer.js';

function onMatchStart() {
  syncBackdrop();
  Object.assign(S.admin, { freeze: false, timeScale: 1, stats: false });
  UI.adminTag([]);   // Player.reset turned the player's admin switches off
  World.finishLight();
  warmUp();
  requestLock();
}

function onMatchEnd() {
  syncBackdrop();
  releaseLock();
  if (S.game.phase === 'menu') afterMatch();
}

/**
 * Paused on a multiplayer server: the match never stops there, even alone (the
 * bots and the horde may be running here for everyone, and others can join at
 * any time), so it goes on behind the menu; Input reads no keys and the player
 * can't shoot. Only singleplayer really pauses.
 */
const sharedPause = () => inMatch() && S.game.paused && Net.inServer();

/** A real player's death was announced; if we were the killer, count it. */
function onKillfeed(killer, victim, weaponName, head, killerId) {
  UI.killfeed(killer, victim, weaponName, head, !!killerId && killerId === Net.selfId());
  if (killerId && killerId === Net.selfId()) Match.onPeerKill(victim, weaponName, head);
}

/** Start or fade out the menu theme: it plays outside matches while the setting is on. */
function syncMusic() {
  const want = Config.settings.music && (S.game.phase === 'menu' || S.game.phase === 'results');
  if (want !== Music.playing()) want ? Music.play() : Music.stop();
}

/** The admin panel's stats line (after the FPS): draw calls, triangles, where the player stands. */
function adminStats() {
  const f = frameInfo(), p = S.player.pos;
  return `${f.calls} calls · ${(f.triangles / 1000).toFixed(0)}k tris · ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`;
}

function frame(ms, last) {
  const dt = Math.min(0.05, Math.max(0.0001, (ms - last) / 1000));
  // (the admin panel's slow motion is for singleplayer: on a server the others' time doesn't slow)
  if (isLive() || sharedPause()) Match.update(Net.inServer() ? dt : dt * S.admin.timeScale);
  else if (S.game.phase === 'menu' || S.game.phase === 'results') { menuCamera(ms); Effects.update(dt, () => {}, null); }
  // The class screen over a match, while dead: its camera after the match's own, and the respawn counts down in a pause too
  if (S.game.lobby) { menuCamera(ms); if (!sharedPause()) S.player.respawnTimer -= dt; }
  World.update(dt, S.three.camera);
  syncMusic();
  adaptResolution(ms - last, isLive());
  render(inMatch() && Viewmodel.visible() && !S.player.dead);
  UI.fps(ms, Config.settings.showFps, S.admin.stats && inMatch() ? adminStats : null);
}

async function boot() {
  if (Net.mode() === 'online') Net.wake();
  const canvas = document.getElementById('view');
  const { renderer, scene, vmScene, vmCamera } = createRenderer(canvas);
  const squad = Characters.ready(squadGuns());   // (shaped by the workers while the hangar is built here)
  await breathe();
  World.init(scene, renderer);
  // Every map is built once, each into its own group: the menu's own room now, the others a moment after
  // the menu shows (or as soon as a screen or a match needs one)
  Object.entries(MAPS).forEach(([id, map]) => World.register(id, map));
  applyQuality();
  Effects.init(scene);   // (its lights too: the shaders are compiled for how many there are)
  do await breathe(); while (!World.prepare(MENU_MAP, 'day', 30));
  World.useMap(MENU_MAP);
  await breathe();
  Viewmodel.init(vmScene, vmCamera);
  UI.init();
  Net.init(scene, {
    onRoomChange: showRoom,
    onHit: Match.peerHit,
    onKillfeed,
    onZombies: (from, msg) => Zombies.onNet(from, msg),
    onBots: (from, msg) => BotSync.onNet(from, msg),
    onNade: Match.onNade,
    onArena: (from, msg) => Arena.onNet(from, msg),
    onPeerShot: (peer, from, suppressed) => BotSync.peerShot(peer, suppressed),
    onSessionExpired
  });
  wireMenus();
  await squad;
  placeMenuOperators(scene);
  do await breathe(); while (!World.warm(scene, performance.now() + 30));
  Zombies.init(scene);
  // (the menu's first frame costs more than those after it, the page's part too: behind the loading screen)
  UI.overlay('lobby', true);
  menuCamera(performance.now());
  render(false);
  await drawn();
  bindInput(canvas);
  // Audio: try right away (allowed if the browser trusts the site), else on the first gesture
  Sfx.unlock();
  const unlockAudio = () => { Sfx.unlock(); syncMusic(); };
  ['pointerdown', 'pointerup', 'mousedown', 'keydown', 'touchend', 'click'].forEach((type) => addEventListener(type, unlockAudio, true));

  let last = performance.now();
  const loop = (ms) => { requestAnimationFrame(loop); frame(ms, last); last = ms; };
  requestAnimationFrame(loop);
  // A hidden tab gets no animation frames, but a match on a server must go on (the bots or the
  // horde may run here for everyone): simulate the time that passed, without drawing
  setInterval(() => {
    if (!document.hidden || !inMatch() || !Net.inServer()) return;
    const now = performance.now();
    for (let left = Math.min(1, (now - last) / 1000); left > 0.0001; left -= 0.05) {
      if (isLive() || sharedPause()) Match.update(Math.min(0.05, left));
    }
    last = now;
  }, 250);
  startMenu();
  // One map at a time, in small turns and never in the middle of a match: first the mode tiles' maps, with each tile's
  // picture taken on its own. Then the maps no tile shows, the textures left to paint, and last the nights' light, for zombies.
  let tiles = true;
  const days = Object.keys(MAPS), nights = [...ZOMBIES_MAPS];
  const buildNext = () => {
    if (S.game.phase !== 'menu') { setTimeout(buildNext, 1200); return; }
    if (tiles) {
      if (World.prepare(nextTileMap(), 'day', undefined, nextTileMap(1))) tiles = paintNextTile();
    } else if (days.length) {
      if (World.prepare(days[0], 'day')) days.shift();
    } else if (Assets.paint(performance.now() + 6)) {
      if (!nights.length) return;
      if (World.prepare(nights[0], 'night')) nights.shift();
    }
    // (one turn a frame, right after it is drawn; a hidden tab has no frames)
    if (document.hidden) setTimeout(buildNext, 15); else requestAnimationFrame(buildNext);
  };
  setTimeout(buildNext, 600);
  Weapons.prewarm();          // the first-person gloves, in idle slices
  Characters.prewarm();       // the soldiers' distant meshes and every gun's gloves, one piece per idle moment
}

export const Main = { boot, onMatchStart, onMatchEnd };
