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
 *
 * API (used by Match): onMatchStart(), onMatchEnd()
 * ========================================================================== */
import { Assets } from '../assets/index.js';
import { Config } from '../core/config.js';
import { S, isLive } from '../core/state.js';
import { Effects } from '../effects/effects.js';
import { MapBay54 } from '../maps/bay54/index.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { bindInput, inMatch, releaseLock, requestLock } from './controls.js';
import { showLogin, startAccess } from './login.js';
import { menuCamera, placeMenuOperators, setOperatorsVisible, showRoom, wireMenus } from './menu.js';
import { applyQuality, createRenderer, render, warmUp } from './renderer.js';

function onMatchStart() {
  setOperatorsVisible(false);
  warmUp();
  requestLock();
}

function onMatchEnd() {
  setOperatorsVisible(S.game.phase === 'menu');
  releaseLock();
}

function frame(ms, last) {
  const dt = Math.min(0.05, Math.max(0.0001, (ms - last) / 1000));
  if (isLive()) Match.update(dt);
  else if (S.game.phase === 'menu' || S.game.phase === 'results') { menuCamera(ms); Effects.update(dt, () => {}, null); }
  World.update(dt, S.three.camera.position);
  render(inMatch() && Viewmodel.visible() && !S.player.dead);
}

function boot() {
  if (Net.mode() === 'online') Net.wake();
  const canvas = document.getElementById('view');
  const { renderer, scene, vmScene, vmCamera } = createRenderer(canvas);
  World.init(scene, renderer);
  MapBay54.build(World.B);
  World.finish(scene);
  applyQuality();
  Assets.applyAnisotropy(renderer);
  Effects.init(scene);
  Viewmodel.init(vmScene, vmCamera);
  UI.init();
  UI.drawMapPreview();
  placeMenuOperators(scene);
  Net.init(scene, {
    onRoomChange: showRoom,
    onHit: (dmg, peer, weaponName, head) => Match.damagePlayer(dmg, peer, weaponName, peer.pos, head),
    onKillfeed: (killer, victim, weaponName, head) => UI.killfeed(killer, victim, weaponName, head),
    onSessionExpired: () => { if (S.game.phase === 'menu') showLogin('Your login has expired. Log in again.'); }
  });
  wireMenus();
  Player.loadout(Config.profile.classId);
  bindInput(canvas);

  let last = performance.now();
  const loop = (ms) => { requestAnimationFrame(loop); frame(ms, last); last = ms; };
  requestAnimationFrame(loop);
  startAccess();
}

export const Main = { boot, onMatchStart, onMatchEnd };
