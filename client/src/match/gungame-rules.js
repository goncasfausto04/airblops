/**
 * Gun game: the numbers and the pure rules (no game state, so tools/match/gungame.test.mjs can run them alone).
 * Each match draws nine of the guns at random. Everyone climbs that same list: kills with the gun you are on bring the next one, and a kill
 * with the last one (the knife) wins. Being knifed sends you back a gun.
 *
 * Where someone is on the list: { place, kills }, place 0 to count - 1 (from 0 everywhere in the code; only the
 * screen counts from 1) and the kills made on that gun. The winner is on the knife with its one kill.
 *
 * API
 *   GUNGAME                 time (seconds), health, the guns a list is drawn from, the knife, the places on a list, kills each takes
 *   makeOrder(random)       the match's list: nine of the guns in a random order, then the knife
 *   validOrder(order)       is this such a list? (one that came from outside)
 *   packOrder(order), unpackOrder(text)   the list as it goes in a message: a base-36 digit per gun, the knife left out
 *   gunAt(order, place)     the gun of a place; null past the end
 *   killsFor(place)         kills that place takes
 *   START, advance(gg), demote(gg)   the first place; a kill that counts; being knifed (new objects, the old one is left alone)
 *   hasWon(gg)
 *   compareStandings(a, b)  sorts { gg, kills, deaths } leader first; 0 is a real tie
 */
const GUNS = Object.freeze(['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven']);

const DRAWN = 9;   // guns in one match, before the knife

export const GUNGAME = Object.freeze({
  time: 480, hp: 100,
  guns: GUNS, knife: 'm9', count: DRAWN + 1,
  killsPerGun: 2, knifeKills: 1,
  killsToWin: DRAWN * 2 + 1
});
const LAST = GUNGAME.count - 1;

export const START = Object.freeze({ place: 0, kills: 0 });

export function makeOrder(random = Math.random) {
  const order = [...GUNS];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return [...order.slice(0, DRAWN), GUNGAME.knife];
}

export const validOrder = (order) => Array.isArray(order) && order.length === GUNGAME.count && order[LAST] === GUNGAME.knife
  && new Set(order).size === order.length && order.slice(0, LAST).every((gun) => GUNS.includes(gun));

export const packOrder = (order) => order.slice(0, LAST).map((gun) => GUNS.indexOf(gun).toString(36)).join('');
export const unpackOrder = (text) => [...text].map((c) => GUNS[parseInt(c, 36)]).concat(GUNGAME.knife);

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
