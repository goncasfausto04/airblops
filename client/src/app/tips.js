/**
 * The loading screen's tips: one true line about the mode about to be played. Numbers and keys come from the game's
 * own rules and the player's own bindings, so a tip never goes stale; add one only for something the game really does.
 *
 * API
 *   tipFor(mode)   mode 'ffa' | 'zm' | 'ar'; not the one shown last
 */
import { Config } from '../core/config.js';
import { Keybinds } from '../core/keybinds.js';
import { ARENA } from '../match/arena-rules.js';
import { PERKS, ZM } from '../zombies/rules.js';

const key = (action) => Keybinds.name(action);
const { regenDelay, streaks } = Config.MATCH;

const MOVES = [
  () => `Press ${key('crouch')} while sprinting to slide.`,
  () => `Lean round a corner with ${key('leanLeft')} and ${key('leanRight')}.`,
  () => `${key('lastWeapon')} takes out the weapon you had before.`
];
const TIPS = {
  ffa: [
    ...MOVES,
    () => `Stay out of trouble for ${regenDelay} seconds and your health comes back.`,
    () => `${streaks.uav} kills in a row bring AWACS: enemies show on the minimap.`,
    () => `${streaks.airstrike} kills in a row earn an airstrike. Press ${key('airstrike')} to call it in.`,
    () => 'With a suppressor, your shots don\'t show on the minimap.',
    () => `Looking through the AWP's scope, hold ${key('sprint')} to steady it.`,
    () => `Dead? Press ${key('loadout')} to change your class and attachments before you respawn.`
  ],
  zm: [
    ...MOVES,
    () => 'Heard a scream? That one\'s a sprinter.',
    () => `A knife kill pays ${ZM.killPoints.knife} points, a headshot ${ZM.killPoints.head}, a body shot ${ZM.killPoints.body}.`,
    () => 'The loot crate is the only place to find the Zephyr ion pistol.',
    () => `Alone, ${PERKS.wind.name} costs ${PERKS.wind.price} points and gets you back up once.`,
    () => 'If you can climb up there, so can they.'
  ],
  ar: [
    ...MOVES,
    () => 'Your health doesn\'t come back until the next round.',
    () => `After ${ARENA.time} seconds, whoever has more health takes the round.`,
    () => 'You both get the same gun, and swap ends after every round.'
  ]
};

let last = null;
export function tipFor(mode) {
  const left = TIPS[mode].filter((t) => t !== last);
  last = left[Math.floor(Math.random() * left.length)];
  return last();
}
