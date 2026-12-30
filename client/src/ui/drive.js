/**
 * The card shown while driving the bomb car (match/bomb-car.js): seconds left, its health, the keys.
 *
 * drive({ left, hp, keys } | null)   every frame while driving, then null
 */
import { el, show, text } from './dom.js';

export function drive(d) {
  show('drive', !!d);
  el.hud.classList.toggle('driving', !!d);
  if (!d) return;
  text('drive-left', `${Math.max(0, Math.ceil(d.left))} s`);
  text('drive-hp', `${Math.max(0, d.hp)} health`);
  text('drive-keys', d.keys);
}
