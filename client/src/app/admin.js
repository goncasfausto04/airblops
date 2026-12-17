/**
 * The admin panel (testing tools), for accounts the server marks as admin: the `admin` flag set by
 * hand on the account in the database (Net.admin(); no code in the game unlocks it). On the dev
 * server everyone is one, logged in or not (?admin=0 to test as a normal player). It opens from
 * the pause menu's Admin button or the ` key (controls.js setAdmin, which pauses input like the
 * pause menu).
 *
 *   You:    god mode, noclip, infinite ammo (Player)
 *   World:  freeze AI (the bots or zombies this client runs stand still: in a shared game only the
 *           host's), speed (slow motion, singleplayer only), stats (draw calls, triangles, position
 *           after the FPS counter) — S.admin, reset when a match starts
 *   Guns:   any gun in hand at once, the Zephyr too (Player.adminGive; Mk II in zombies)
 *   Free-for-all: kill every bot
 *   Zombies: points, kill every zombie, every perk, open every door, go down, start a round (host),
 *           drop a power-up (Zombies.admin)
 * Each one marks the match as cheated: a zombies run isn't saved to the records, and no match pays XP.
 *
 * API
 *   wireAdmin()        once, after the menus are wired
 *   syncAdmin()        show the switches and the mode's sections as they are (when the panel opens)
 *   adminAvailable()   may this player open it (a logged-in admin account, or anyone on the dev server)
 */
import * as THREE from 'three';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Bots } from '../bots/bots.js';
import { BotSync } from '../bots/sync.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { Zombies } from '../zombies/index.js';
import { POWERUPS } from '../zombies/rules.js';
import { setAdmin } from './controls.js';

const SPEEDS = [1, 0.5, 0.25];
const PLAYER_SWITCHES = { god: (on) => Player.setGod(on), noclip: (on) => Player.setNoclip(on), infAmmo: (on) => Player.setInfiniteAmmo(on) };

export const adminAvailable = () => Net.admin();

/** The HUD line naming what's switched on. */
function tag() {
  const P = S.player, A = S.admin;
  UI.adminTag([
    P.god && 'GOD MODE', P.noclip && 'NOCLIP', P.infAmmo && 'INFINITE AMMO', A.freeze && 'AI FROZEN',
    A.timeScale !== 1 && !Net.inServer() && `SPEED ${A.timeScale}×`
  ].filter(Boolean));
}

function setToggle(b, on) {
  b.classList.toggle('on', on);
  b.textContent = `${b.dataset.label}: ${on ? 'on' : 'off'}`;
}

export function syncAdmin() {
  const zm = Zombies.active(), online = Net.inServer();
  U.$('admin').querySelector('.adm-panel').dataset.mode = zm ? 'zm' : 'ffa';
  document.querySelectorAll('#admin [data-adm]').forEach((b) => setToggle(b, !!S.player[b.dataset.adm]));
  document.querySelectorAll('#admin [data-world]').forEach((b) => setToggle(b, !!S.admin[b.dataset.world]));
  const speed = U.$('adm-speed');
  speed.disabled = online;
  speed.textContent = `Speed: ${online ? 1 : S.admin.timeScale}×`;
  const host = zm ? Zombies.isHost() : BotSync.role() !== 'mirror';
  U.$('adm-world-note').textContent = [
    !host && `Freeze works only for the game's host (another player runs the ${zm ? 'zombies' : 'bots'}).`,
    online && 'Speed is singleplayer only: on a server the others\' time goes on.'
  ].filter(Boolean).join(' ') || 'Freeze: the AI stands still (zombies stop coming). Speed slows the whole match.';
  tag();
}

/** Run one action and say how it went. */
function act(note) {
  Sfx.play('ui');
  if (note) UI.toast(note);
  syncAdmin();
}

const ACTIONS = {
  killBots() {
    S.player.cheated = true;   // in the arena it wins the round
    const live = Bots.list.filter((b) => !b.dead);
    live.forEach((b) => BotSync.hit(b, 9999, new THREE.Vector3(0, 0, -1), 'body', 'Admin', S.player.pos));
    return `${live.length} bot${live.length === 1 ? '' : 's'} killed`;
  },
  points: () => Zombies.admin.points(5000),
  killAll: () => Zombies.admin.killAll(),
  perks: () => Zombies.admin.perks(),
  doors: () => Zombies.admin.doors(),
  down: () => { setAdmin(false); return Zombies.admin.down(); },
  round: () => Zombies.admin.round(Number(U.$('adm-round').value))
};

export function wireAdmin() {
  U.$('btn-admin').onclick = () => setAdmin(true);
  U.$('btn-admin-close').onclick = () => setAdmin(false);
  document.querySelectorAll('#admin [data-adm]').forEach((b) => {
    b.onclick = () => { PLAYER_SWITCHES[b.dataset.adm](!S.player[b.dataset.adm]); act(); };
  });
  document.querySelectorAll('#admin [data-world]').forEach((b) => {
    b.onclick = () => {
      S.admin[b.dataset.world] = !S.admin[b.dataset.world];
      if (b.dataset.world === 'freeze') S.player.cheated = true;
      act();
    };
  });
  U.$('adm-speed').onclick = () => {
    S.admin.timeScale = SPEEDS[(SPEEDS.indexOf(S.admin.timeScale) + 1) % SPEEDS.length];
    if (S.admin.timeScale !== 1) S.player.cheated = true;
    act();
  };
  document.querySelectorAll('#admin [data-act]').forEach((b) => {
    b.onclick = () => act(ACTIONS[b.dataset.act]());
  });
  // the gun spawner: every gun (the Zephyr too, in either mode), into your hands, back to the game
  const guns = U.$('adm-guns'), mk2 = U.$('adm-mk2');
  Object.values(Config.WEAPONS).filter((w) => !w.isMelee && !w.thrown).forEach((w) => {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = w.name; b.title = w.category;
    b.onclick = () => { Player.adminGive(w.id, mk2.classList.contains('on')); setAdmin(false); };
    guns.appendChild(b);
  });
  mk2.onclick = () => { setToggle(mk2, !mk2.classList.contains('on')); Sfx.play('ui'); };
  // power-ups, two metres ahead
  const drops = U.$('adm-drops');
  Object.entries(POWERUPS).forEach(([kind, p]) => {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = p.label; b.title = 'Drop it two metres ahead';
    b.onclick = () => act(Zombies.admin.drop(kind));
    drops.appendChild(b);
  });
}
