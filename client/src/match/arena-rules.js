/**
 * Arena 1v1: the numbers and the pure rules (no game state, so tools/match/arena.test.mjs can run them alone).
 *
 * API
 *   ARENA                 rounds to win, times (seconds), health, the guns a round can draw
 *   makeBag(random) -> draw()   the next round's gun: none comes back until every gun was played,
 *                         and the last of one bag is never the first of the next
 *   roundWinner({ meDown, foeDown, meHp, foeHp, timeUp }) -> 'me' | 'foe' | 'draw' | null (still fighting)
 */
export const ARENA = Object.freeze({
  wins: 10,
  countdown: 3, time: 90, pause: 3.2,
  trade: 0.4,        // after a death, this long for the other one's to arrive: both dead is a draw
  gone: 5,           // an opponent missing this long has left
  hp: 100, grenades: 1, flashes: 1,
  guns: Object.freeze(['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven'])
});

export function makeBag(random = Math.random) {
  let bag = [], last = null;
  return () => {
    if (!bag.length) {
      bag = [...ARENA.guns];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag[bag.length - 1] === last) bag.reverse();   // (drawn from the end)
    }
    last = bag.pop();
    return last;
  };
}

export function roundWinner({ meDown, foeDown, meHp, foeHp, timeUp }) {
  if (meDown && foeDown) return 'draw';
  if (meDown) return 'foe';
  if (foeDown) return 'me';
  if (!timeUp) return null;
  const a = Math.ceil(meHp), b = Math.ceil(foeHp);   // (as the HUD shows it)
  return a === b ? 'draw' : a > b ? 'me' : 'foe';
}
