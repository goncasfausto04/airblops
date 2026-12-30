/**
 * Gun game: the numbers and the pure rules (no game state, so tools/match/gungame.test.mjs can run them alone).
 * Everyone climbs the same list of guns: kills with the gun you are on bring the next one, and a kill
 * with the last one (the knife) wins. Being knifed sends you back a gun.
 *
 * Where someone is on the list: { place, kills }, place 0 to 9 (from 0 everywhere in the code; only the
 * screen counts from 1) and the kills made on that gun. The winner is on the knife with its one kill.
 *
 * API
 *   GUNGAME                 time (seconds), health, the guns, the knife, kills each takes
 *   makeOrder(random)       the match's list: the guns shuffled, then the knife
 *   validOrder(order)       is this such a list? (one that came from outside)
 *   gunAt(order, place)     the gun of a place; null past the end
 *   killsFor(place)         kills that place takes
 *   START, advance(gg), demote(gg)   the first place; a kill that counts; being knifed (new objects, the old one is left alone)
 *   hasWon(gg)
 *   compareStandings(a, b)  sorts { gg, kills, deaths } leader first; 0 is a real tie
 */
const GUNS = Object.freeze(['m4a1', 'aug', 'mp5k', 'm249', 'awp', 'm870', 'deagle', 'usp', 'glock']);

export const GUNGAME = Object.freeze({
  time: 480, hp: 100,
  guns: GUNS, knife: 'm9', count: GUNS.length + 1,
  killsPerGun: 2, knifeKills: 1,
  killsToWin: GUNS.length * 2 + 1
});
const LAST = GUNGAME.count - 1;

export const START = Object.freeze({ place: 0, kills: 0 });

export function makeOrder(random = Math.random) {
  const order = [...GUNS];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return [...order, GUNGAME.knife];
}

export const validOrder = (order) => Array.isArray(order) && order.length === GUNGAME.count && order[LAST] === GUNGAME.knife
  && GUNS.every((gun) => order.includes(gun));

export const gunAt = (order, place) => order[place] ?? null;
export const killsFor = (place) => (place >= LAST ? GUNGAME.knifeKills : GUNGAME.killsPerGun);
export const hasWon = (gg) => gg.place === LAST && gg.kills >= GUNGAME.knifeKills;

export function advance(gg) {
  if (hasWon(gg)) return gg;
  const kills = gg.kills + 1;
  return gg.place < LAST && kills >= killsFor(gg.place) ? { place: gg.place + 1, kills: 0 } : { place: gg.place, kills };
}

/** (a match that is won stays won) */
export const demote = (gg) => (hasWon(gg) ? gg : { place: Math.max(0, gg.place - 1), kills: 0 });

export const compareStandings = (a, b) => b.gg.place - a.gg.place || b.gg.kills - a.gg.kills || b.kills - a.kills || a.deaths - b.deaths;
