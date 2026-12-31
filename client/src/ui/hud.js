/**
 * In-match HUD: health, ammo, score, banners, toasts, kill feed, hit markers,
 * damage indicators, screen flashes, progress bar, crosshair, scope and death card.
 * The killstreak column is in streaks.js, gun game's part in gungame.js.
 */
import { Keybinds } from '../core/keybinds.js';
import { GRENADES, PERKS } from '../core/loadouts.js';
import { U } from '../core/utils.js';
import { el, html, show, shown, text } from './dom.js';
import { gunGame } from './gungame.js';
import { streaks } from './streaks.js';

const arcs = [];
let arcIdx = 0;
let bannerTimer = 0, toastTimer = 0;

/** Create the pool of damage-direction arcs. */
export function initHud() {
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('div'); d.className = 'dmg-arc';
    el['dmg-arcs'].appendChild(d); arcs.push(d);
  }
}

/** arena: { round, wins, foeWins, note } in arena 1v1 (Arena.score), else left out. gg: GunGame.info() in gun game, else null. */
export function hud(player, game, wep, slot, arena = null, gg = null) {
  text('hud-hp', String(Math.max(0, Math.ceil(player.hp))));
  const pct = `${Math.max(0, player.hp / player.maxHp * 100).toFixed(1)}%`;
  if (shown.hpPct !== pct) {
    shown.hpPct = pct;
    el['hud-hp-bar'].style.width = pct;
    el['hud-hp-bar'].style.background = player.hp < player.maxHp * 0.35 ? 'var(--danger)' : '#fff';
  }
  const lowHp = !player.dead && player.hp < player.maxHp * 0.35;
  if (shown.lowHp !== lowHp) { shown.lowHp = lowHp; el['fx-lowhp'].style.opacity = lowHp ? '1' : '0'; }
  const zm = game.mode === 'ZM', own = player.loadout;
  document.body.classList.toggle('mode-ar', !!arena);   // (shades behind the text: the office is bright)
  text('hud-class', zm || gg ? '' : arena ? (arena.round ? `Round ${arena.round} · first to ${game.scoreLimit}` : 'Arena 1v1') : own ? `${own.name} · ${PERKS[own.perk].name}` : '');

  // Magazine / magazine size in multiplayer (endless reserve), magazine / reserve in zombies
  const size = slot.size || wep.magSize;
  if (wep.isMelee) { text('hud-mag', '—'); text('hud-mag-size', ''); }
  else if (wep.thrown) { text('hud-mag', '∞'); text('hud-mag-size', ''); }
  else { text('hud-mag', String(slot.mag)); text('hud-mag-size', `/ ${slot.reserve ?? size}`); }
  const low = !wep.isMelee && !wep.thrown && slot.mag <= Math.ceil(size * 0.25);
  if (shown.ammoLow !== low) { shown.ammoLow = low; el['hud-ammo'].classList.toggle('low', low); }
  text('hud-weapon', slot.up ? `${wep.name} Mk II` : wep.name);
  html('hud-slots', (gg && !gg.next ? [3] : arena || gg ? [1, 3] : player.slots[4] ? [1, 2, 3, 4] : [1, 2, 3]).map((n) => `<b class="${player.activeSlot === player.order[n - 1] ? 'on' : ''}">${n}</b>`).join(''));
  text('hud-nades', gg ? '' : `${GRENADES[player.lethal].short} ×${player.grenades}${player.maxTacticals ? ` · ${GRENADES[player.tactical].short} ×${player.tacticals}` : ''}`);

  if (zm) { text('hud-score', ''); text('hud-time', ''); }
  else if (arena) text('hud-score', `${arena.wins} – ${arena.foeWins}`);
  else if (!gg) text('hud-score', `${player.kills} / ${game.scoreLimit}`);
  if (!zm) text('hud-time', arena?.note ? '' : U.fmtTime(game.timeLeft));

  if (!gg) html('hud-tags', arena?.note ? `<span>${U.esc(arena.note)}</span>` : '');
  gunGame(gg);
  streaks(player, game);
}

let fpsFrames = 0, fpsSince = 0;
/**
 * The FPS counter under the minimap (a setting): call every frame; it counts frames and shows twice a
 * second. `extra` (the admin panel's stats) is a function giving more to show after it.
 */
export function fps(ms, on, extra = null) {
  on = on || !!extra;
  show('hud-fps', on);
  if (!on || ms - fpsSince > 2000) { fpsFrames = 0; fpsSince = ms; return; }
  fpsFrames++;
  if (ms - fpsSince >= 500) {
    const f = `${Math.round((fpsFrames * 1000) / (ms - fpsSince))} FPS`;
    text('hud-fps', extra ? `${f} · ${extra()}` : f);
    fpsFrames = 0; fpsSince = ms;
  }
}

export function banner(title, sub = '') {
  el.banner.querySelector('strong').textContent = title;
  el.banner.querySelector('span').textContent = sub;
  el.banner.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.banner.hidden = true; }, 2600);
}

export function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

export function killfeed(killer, victim, weapon, head = false, mine = false) {
  const li = document.createElement('li');
  if (mine) li.className = 'mine';
  li.innerHTML = `${U.esc(killer)}<span class="w">${U.esc(weapon)}</span>${head ? '<span class="hs">HS</span>' : ''}${U.esc(victim)}`;
  el.killfeed.prepend(li);
  while (el.killfeed.children.length > 5) el.killfeed.lastChild.remove();
  setTimeout(() => li.remove(), 5000);
}

export function hitmarker(head = false, kill = false, popText = '') {
  const h = el.hitmarker;
  h.classList.remove('show', 'kill');
  h.style.color = kill ? '' : (head ? 'var(--accent)' : '#fff');
  void h.offsetWidth;   // restart the CSS animation
  h.classList.add(kill ? 'kill' : 'show');
  if (kill && popText) {
    const p = el['kill-pop'];
    p.textContent = popText;
    p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
  }
}

/** Red arc pointing toward the damage source; relAngle 0 = in front, + = to the right. */
export function damage(relAngle, strength = 1) {
  const a = arcs[arcIdx++ % arcs.length];
  a.style.transition = 'none';
  a.style.transform = `rotate(${relAngle}rad)`;
  a.style.opacity = String(Math.min(1, 0.45 + strength));
  void a.offsetWidth;
  a.style.transition = 'opacity 1.1s ease-out';
  a.style.opacity = '0';
  const v = el['fx-damage'];
  v.style.opacity = String(Math.min(0.9, 0.3 + strength * 0.6));
  clearTimeout(v._t);
  v._t = setTimeout(() => { v.style.opacity = '0'; }, 160);
}

export function flash(strength) {
  const f = el['fx-flash'];
  f.style.transition = 'none'; f.style.opacity = String(strength);
  void f.offsetWidth;
  f.style.transition = 'opacity 0.5s ease-out'; f.style.opacity = '0';
}

/** Blinded by a flash grenade: 1 is all white, 0 clear. Called every frame while it lasts. */
export function blind(amount) { el['fx-blind'].style.opacity = amount.toFixed(3); }

/** Dazed by a stun grenade: 1 is fully, 0 clear. The edges close in; the middle stays readable. */
export function stun(amount) { el['fx-stun'].style.opacity = amount.toFixed(3); }

export function progress(label, fraction = 0) {
  show('progress', label !== null);
  if (label === null) return;
  text('progress-label', label);
  el['progress-bar'].style.width = `${Math.round(U.clamp(fraction, 0, 1) * 100)}%`;
}
export function hint(t) { show('hint', !!t); if (t) text('hint', t); }

export function crosshair(visible, gap = 8) {
  show('crosshair', visible);
  if (!visible) return;
  const g = Math.round(gap);
  if (shown.chGap === g) return;
  shown.chGap = g;
  const c = el.crosshair;
  c.querySelector('.t').style.top = `${-g - 9}px`;
  c.querySelector('.b').style.top = `${g}px`;
  c.querySelector('.l').style.left = `${-g - 9}px`;
  c.querySelector('.r').style.left = `${g}px`;
}

/** The sniper scope's view when fully aimed: crosshairs and the breath note. */
export function scope(visible, breathText = '') {
  show('scope', visible);
  if (!visible) return;
  text('scope-breath', breathText);
}

export function death(info) {
  show('death', !!info);
  el['fx-death'].style.opacity = info ? '1' : '0';
  if (!info) return;
  el['death-killer'].textContent = info.killer;
  el['death-detail'].textContent = info.detail;
}
/** Death card footer: the respawn countdown, next loadout and the amber bar with the loadout key, or (zombies) a note instead. */
export function deathTimer(t, nextClass, note = null) {
  show('death-loadout', !note);
  if (note) { text('death-timer', note); text('death-next', ''); return; }
  text('death-timer', `Respawning in ${Math.max(0, t).toFixed(1)} s`);
  text('death-next', nextClass ? `Next spawn: ${nextClass}` : '');
  text('death-key', Keybinds.name('loadout'));
}
