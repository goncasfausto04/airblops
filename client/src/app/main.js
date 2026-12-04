/* ==========================================================================
 * Main — boot sequence and the frame loop
 * --------------------------------------------------------------------------
 * Boot order: renderer & scenes -> World + map -> Effects/Viewmodel/UI -> Net
 * -> menus -> input -> password gate (app/gate.js; it opens the menu) -> loop.
 * The loop starts right away, so the map orbits behind the password screen.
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
import { showGate } from './gate.js';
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
    onKillfeed: (killer, victim, weaponName, head) => UI.killfeed(killer, victim, weaponName, head)
  });
  wireMenus();
  Player.loadout(Config.profile.classId);
  bindInput(canvas);
  showGate();

  let last = performance.now();
  const loop = (ms) => { requestAnimationFrame(loop); frame(ms, last); last = ms; };
  requestAnimationFrame(loop);
}

export const Main = { boot, onMatchStart, onMatchEnd };
