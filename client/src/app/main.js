/* ==========================================================================
 * Main — boot sequence and the frame loop
 * --------------------------------------------------------------------------
 * Boot order: start waking the server -> renderer & scenes -> World + map ->
 * Effects/Viewmodel/UI -> Net -> menus -> input -> loop -> accounts
 * (app/login.js: loading screen, log in, then the menu). The wake-up request
 * goes out first so a sleeping server starts while the world is being built,
 * and the loop runs right away, so the map orbits behind those screens.
 *
 * Each frame: advance the match (or orbit the menu camera), update the sky,
 * then render the world and, in a match, the first-person viewmodel on top.
 * A paused match still advances while others share it (see sharedPause).
 * The menu music plays whenever the player is not in a match (loading, login,
 * lobby and results screens), unless switched off in the lobby. Audio starts at
 * boot when the browser allows it; otherwise the first click, tap or key press
 * anywhere on the page unlocks it.
 *
 * API (used by Match): onMatchStart(), onMatchEnd()
 * ========================================================================== */
import { Assets } from '../assets/index.js';
import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { BotSync } from '../bots/sync.js';
import { Config } from '../core/config.js';
import { S, isLive } from '../core/state.js';
import { Effects } from '../effects/effects.js';
import { MapPonte } from '../maps/ponte/index.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { bindInput, inMatch, releaseLock, requestLock } from './controls.js';
import { showLogin, startAccess } from './login.js';
import { menuCamera, placeMenuOperators, refreshRecords, showRoom, syncBackdrop, wireMenus } from './menu.js';
import { applyQuality, createRenderer, render, warmUp } from './renderer.js';

function onMatchStart() {
  syncBackdrop();
  UI.adminTag(false, false);   // Player.reset turned the admin switches off
  warmUp();
  requestLock();
}

function onMatchEnd() {
  syncBackdrop();
  releaseLock();
  if (S.game.phase === 'menu') refreshRecords();
}

/**
 * Paused in a room with others in the same match: the world can't stop for one
 * player (the bots and the horde may be running here for everyone), so the match
 * goes on behind the menu; Input reads no keys and the player can't shoot.
 */
const sharedPause = () => inMatch() && S.game.paused && Net.matchPeers().length > 0;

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

function frame(ms, last) {
  const dt = Math.min(0.05, Math.max(0.0001, (ms - last) / 1000));
  if (isLive() || sharedPause()) Match.update(dt);
  else if (S.game.phase === 'menu' || S.game.phase === 'results') { menuCamera(ms); Effects.update(dt, () => {}, null); }
  World.update(dt, S.three.camera);
  syncMusic();
  render(inMatch() && Viewmodel.visible() && !S.player.dead);
}

function boot() {
  if (Net.mode() === 'online') Net.wake();
  const canvas = document.getElementById('view');
  const { renderer, scene, vmScene, vmCamera } = createRenderer(canvas);
  World.init(scene, renderer);
  MapPonte.build(World.B);
  World.finish(scene);
  applyQuality();
  Assets.applyAnisotropy(renderer);
  Effects.init(scene);
  Zombies.init(scene);
  Viewmodel.init(vmScene, vmCamera);
  UI.init();
  UI.drawMapPreview();
  Net.init(scene, {
    onRoomChange: showRoom,
    onHit: Match.peerHit,
    onKillfeed,
    onZombies: (from, msg) => Zombies.onNet(from, msg),
    onBots: (from, msg) => BotSync.onNet(from, msg),
    onNade: Match.onNade,
    onPeerShot: (peer, from, suppressed) => BotSync.peerShot(peer, suppressed),
    onSessionExpired: () => { if (S.game.phase === 'menu') showLogin('Your login has expired. Log in again.'); }
  });
  wireMenus();                // renders the mode tiles' pictures, so before the menu's own operators appear
  placeMenuOperators(scene);
  Player.loadout(Config.profile.classId);
  bindInput(canvas);
  // Audio: try right away (allowed if the browser trusts the site), else on the first gesture
  Sfx.unlock();
  const unlockAudio = () => { Sfx.unlock(); syncMusic(); };
  ['pointerdown', 'pointerup', 'mousedown', 'keydown', 'touchend', 'click'].forEach((type) => addEventListener(type, unlockAudio, true));

  let last = performance.now();
  const loop = (ms) => { requestAnimationFrame(loop); frame(ms, last); last = ms; };
  requestAnimationFrame(loop);
  startAccess();
}

export const Main = { boot, onMatchStart, onMatchEnd };
