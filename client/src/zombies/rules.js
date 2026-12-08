/**
 * Zombies mode — the numbers: rounds, zombie health and speed, points,
 * prices, perks, power-ups and ammo. Where things stand is per map, in
 * places/ (placesFor(mapId)).
 *
 * Round scaling follows the usual shape of the genre, at an unhurried pace:
 * a handful of shambling walkers for the first three rounds, then more and
 * tougher zombies every round (health grows linearly to round 10, then by 8%
 * a round), the first runners in round 4 and the first sprinters in round 9
 * (never more than half the horde). More players means more zombies per round.
 */
export const ZM = {
  startPoints: 500,
  maxAlive: 24,                 // zombies on the map at once
  firstBreak: 6, breakTime: 15, // seconds before round 1 / between rounds
  hitPoints: 10,                // per bullet that hits
  killPoints: { body: 60, limb: 60, head: 100, knife: 130, blast: 50 },
  kaboomBonus: 400,
  dropChance: 0.035, maxDrops: 4, dropLife: 26, powerTime: 30,
  attackRange: 1.15, attackReach: 1.7, attackDamage: 50, attackWindup: 0.42, attackTime: 0.95,
  bleedOut: 30, reviveTime: 3, reviveTimeFast: 1.5, reviveRange: 1.9, selfRevive: 4,
  playerHp: 100, armourHp: 250,
  grenades: 2, maxGrenades: 4,
  knifeDamage: 150,
  boxPrice: 950, boxRoll: 4.2, boxOffer: 12, boxMoveAfter: [4, 8],
  upgradePrice: 5000, upgradeTime: 3.2, upgradeOffer: 14,
  climbMax: 8.5,                // highest ledge zombies climb up to (m above the ground)
  hostTimeout: 2.5,             // seconds without a horde snapshot before another player takes over
  syncInterval: 0.1
};

/** Zombies in a round for `players` players (6, 8, 9, 11, 13 … 25 in round 10, 41 in round 15). */
export function zombiesInRound(round, players = 1) {
  const base = Math.round(5 + 1.2 * round + 0.08 * round * round);
  return Math.round(base * (1 + 0.5 * Math.max(0, players - 1)));
}

/** Zombie health in a round (100, then +45 a round to 505 in round 10, then 8% a round). */
export const zombieHealth = (round) => (round <= 10 ? 100 + 45 * (round - 1) : Math.round(505 * Math.pow(1.08, round - 10)));

/** Seconds between spawns (2.5 s in round 1, 1.6 s in round 10, never under 0.6 s). */
export const spawnDelay = (round) => Math.max(0.6, 2.6 - round * 0.1);

/** Walk speeds by tier (m/s): walker (a shamble), runner, sprinter (still slower than a sprinting player). */
export const SPEEDS = [1.3, 3.0, 4.6];
/** Climbing speeds by tier (m/s up a wall, a wing or a truck). */
export const CLIMB_SPEEDS = [0.9, 1.4, 2.0];
/** Speed tier of a new zombie in this round: walkers only to round 3, runners from 4, sprinters from 9. */
export function speedTier(round, r = Math.random()) {
  const sprint = Math.min(0.5, Math.max(0, (round - 8) * 0.08));
  const run = Math.min(0.85 - sprint, Math.max(0, (round - 3) * 0.12));
  return r < sprint ? 2 : r < sprint + run ? 1 : 0;
}

/** Reserve magazines per gun (the reserve doubles once overhauled). */
const RESERVE_MAGS = { usps: 4, deagle: 5, mp5k: 6, m4a1: 6, m4a1s: 7, m249: 3, awp: 6, m870: 6 };
export const maxReserve = (wep, up = false) => Math.round(wep.magSize * (up ? 1.5 : 1) * (RESERVE_MAGS[wep.id] ?? 5) * (up ? 1.4 : 1));
export const OVERHAUL = { damage: 2, mag: 1.5, suffix: ' Mk II' };

/** What the loot crate can give (weights: rarer for the big guns). */
export const CRATE_POOL = [['m4a1', 3], ['m4a1s', 3], ['mp5k', 3], ['m870', 3], ['deagle', 2], ['usps', 1], ['m249', 2], ['awp', 2]];

export const PERKS = {
  armour: { name: 'Armour Plating', price: 2500, color: '#d6453d', desc: 'Health 250' },
  hands: { name: 'Fast Hands', price: 3000, color: '#3fb27f', desc: 'Reload twice as fast' },
  twin: { name: 'Twin Feed', price: 2000, color: '#e8b923', desc: 'Fire a third faster' },
  wind: { name: 'Second Wind', price: 500, coopPrice: 1500, color: '#3b8bd9', desc: 'Solo: get back up once · co-op: revive twice as fast' }
};

export const POWERUPS = {
  maxammo: { label: 'Max Ammo', say: 'Max ammo!' },
  instakill: { label: 'Insta-Kill', say: 'Insta-kill!' },
  kaboom: { label: 'Kaboom', say: 'Kaboom!' },
  double: { label: 'Double Points', say: 'Double points!' }
};
export const POWERUP_KINDS = Object.keys(POWERUPS);
