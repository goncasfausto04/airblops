/**
 * Zombies mode — the numbers: rounds, zombie health and speed, points,
 * prices, perks, power-ups and ammo. Where things stand is per map, in
 * places/ (placesFor(mapId)).
 *
 * Round scaling follows the usual shape of the genre, at an unhurried pace
 * (round 40): a handful of shambling walkers for the first three rounds, then
 * a few more and tougher zombies every round (health grows a little faster
 * each round to round 10, then by 6.5% a round), the first runners in round 4
 * and the first sprinters in round 8 (never more than 30% of the horde), and
 * from round 6 bloaters: tall, fat and slow, with two and a half times the
 * health, which burst when killed (round 44). The
 * horde grows gently enough that round 20 is about twice round 10 rather than
 * three times. More players means more zombies per round.
 *
 * Guns hit zombies harder than players in a few places (ZOMBIE_DAMAGE): the
 * starting pistol's headshot kills in the first two rounds, the Desert
 * Eagle's to round 4, the AWP kills with a body shot to round 4 and a
 * headshot to round 10, the shotgun's close blast to round 6. The loot crate is a gamble: mostly pistols and
 * mid-range guns, the big guns rarer, the Zephyr (an ion pistol whose bolts
 * burst round what they hit) rarest of all.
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
  buyBack: 2000,                // to bring back a teammate who bled out, before the next round does
  playerHp: 100, armourHp: 250,
  // bloaters: health against the round's, and the burst when one dies (falling off with distance; zombies
  // caught in it die for whoever killed the bloater, the players only hurt themselves: each client its own)
  bloat: { hp: 2.5, radius: 3.6, playerDamage: 65, zombieDamage: 1800 },
  playerSpeed: 0.8,             // of free-for-all's speed: walk 4.8 m/s (6 there), sprint 6.8 (8.5); a sprinter zombie runs 4.6
  grenades: 2, maxGrenades: 4,
  knifeDamage: 150,
  boxPrice: 950, boxRoll: 4.2, boxOffer: 12, boxMoveAfter: [3, 6],
  upgradePrice: 5000, upgradeTime: 3.2, upgradeOffer: 14,
  climbMax: 8.5,                // highest ledge zombies climb up to (m above the ground)
  hostTimeout: 2.5,             // seconds without a horde snapshot before another player takes over
  syncInterval: 0.1
};

/** Zombies in a round for `players` players (6, 7, 8, 9, 11 … 19 in round 10, 30 in round 15, 43 in round 20). */
export function zombiesInRound(round, players = 1) {
  const base = Math.round(5 + 0.9 * round + 0.05 * round * round);
  return Math.round(base * (1 + 0.5 * Math.max(0, players - 1)));
}

/**
 * Zombie health in a round: 100, 130, 165, 205, 250, 300 … 550 in round 10 (each round adds
 * 5 more than the last), then 6.5% a round (750 in round 15, 1030 in round 20, 1940 in round 30).
 */
export const zombieHealth = (round) => (round <= 10
  ? 100 + 30 * (round - 1) + 2.5 * (round - 1) * (round - 2)
  : Math.round(550 * Math.pow(1.065, round - 10)));

/** Seconds between spawns (2.4 s in round 1, 1.65 s in round 10, never under 0.8 s). */
export const spawnDelay = (round) => Math.max(0.8, 2.5 - round * 0.085);

/** The kinds of zombie (z.tier): 0 walker, 1 runner, 2 sprinter, 3 bloater. */
export const TIERS = ['walker', 'runner', 'sprinter', 'bloater'];
/** Walk speeds by tier (m/s): walker (a shamble), runner, sprinter (still slower than a sprinting player), bloater (a heavy plod). */
export const SPEEDS = [1.3, 3.0, 4.6, 0.95];
/** Climbing speeds by tier (m/s up a wall, a wing or a truck). */
export const CLIMB_SPEEDS = [0.9, 1.4, 2.0, 0.7];
/** Share of bloaters in a round: none before round 6, then 4%, one more a round to 12% from round 14. */
export const bloatShare = (round) => (round < 6 ? 0 : Math.min(0.12, 0.04 + (round - 6) * 0.01));
/**
 * Tier of a new zombie in this round: walkers only to round 3, then runners (10% in round 4,
 * 70% by round 10), sprinters from round 8 (4%, then 4% more a round to 30% from round 14),
 * bloaters from round 6 (bloatShare); at least 15% walkers.
 */
export function speedTier(round, r = Math.random()) {
  const sprint = Math.min(0.3, Math.max(0, (round - 7) * 0.04)), bloat = bloatShare(round);
  const run = Math.min(0.85 - sprint - bloat, Math.max(0, (round - 3) * 0.1));
  return r < sprint ? 2 : r < sprint + run ? 1 : r < sprint + run + bloat ? 3 : 0;
}

/** Reserve magazines per gun (the reserve doubles once overhauled). */
const RESERVE_MAGS = { usp: 4, deagle: 5, mp5k: 6, m4a1: 6, aug: 7, m249: 3, awp: 6, m870: 6, zephyr: 8 };
export const maxReserve = (wep, up = false) => Math.round(wep.magSize * (up ? 1.5 : 1) * (RESERVE_MAGS[wep.id] ?? 5) * (up ? 1.4 : 1));
export const OVERHAUL = { damage: 2, mag: 1.5, suffix: ' Mk II' };

/**
 * Damage against zombies, as multipliers of a gun's damage at that range: `body` (limbs take 80%
 * of it) and `head`. Guns not listed hit the body for their damage and the head for their own
 * head multiplier, at least 2.5 (a headshot should be worth aiming for).
 */
export const ZOMBIE_DAMAGE = {
  usp: { head: 4 },                    // 136: a headshot kills in rounds 1 and 2
  deagle: { body: 1.15, head: 4 },    // 224: to round 4
  awp: { body: 2, head: 5 },          // 230 / 575: a body shot kills to round 4, a headshot to round 10
  m870: { body: 2.2, head: 2.9 },     // per pellet (337 / 444 for all nine): a close blast kills to round 6, to the head round 8
  zephyr: { head: 1.5 }               // 800 / 1200, and the burst round the hit: to round 15 / 22
};
export function zombieDamage(wep, zone) {
  const d = ZOMBIE_DAMAGE[wep.id], body = d?.body ?? 1;
  if (zone === 'head') return d?.head ?? Math.max(wep.headMult || 1, 2.5);
  return zone === 'limb' ? body * 0.8 : body;
}

/**
 * What the loot crate can give (weights). Mostly pistols, the SMG and the shotgun; rifles less
 * often, the M249 and the AWP rarely, and the Zephyr (the crate's own, never on a wall) about one
 * roll in thirty.
 */
export const CRATE_POOL = [['usp', 3], ['deagle', 3], ['mp5k', 3], ['m870', 3], ['m4a1', 2], ['aug', 2], ['m249', 1.5], ['awp', 1.5], ['zephyr', 0.6]];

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
