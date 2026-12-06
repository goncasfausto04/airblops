/**
 * Zombies mode — the numbers: rounds, zombie health and speed, points,
 * prices, perks, power-ups, ammo, and where things stand on the bridge.
 *
 * Round scaling follows the usual shape of the genre: a handful of slow
 * walkers in round 1, more and tougher zombies every round (health grows
 * linearly to round 9, then by 10% a round), runners from round 3 and
 * sprinters from round 6. More players means more zombies per round.
 */
import { FENCE, FULL, RISE_HOLES } from '../maps/ponte/site.js';
import { BUS, HALF_X, HALF_Z, OPS } from '../maps/ponte/layout.js';

export const ZM = {
  startPoints: 500,
  maxAlive: 24,                 // zombies on the map at once
  firstBreak: 4, breakTime: 10, // seconds before round 1 / between rounds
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
  hostTimeout: 2.5,             // seconds without a horde snapshot before another player takes over
  syncInterval: 0.1
};

/** Zombies in a round for `players` players. */
export function zombiesInRound(round, players = 1) {
  const base = Math.round(4 + 1.6 * round + 0.12 * round * round);
  return Math.round(base * (1 + 0.5 * Math.max(0, players - 1)));
}

/** Zombie health in a round. */
export const zombieHealth = (round) => (round < 10 ? 100 + 60 * (round - 1) : Math.round(580 * Math.pow(1.1, round - 9)));

/** Seconds between spawns. */
export const spawnDelay = (round) => Math.max(0.35, 2.1 - round * 0.12);

/** Walk speeds by tier (m/s): walker, runner, sprinter. */
export const SPEEDS = [1.45, 3.4, 5.3];
/** Speed tier of a new zombie in this round. */
export function speedTier(round, r = Math.random()) {
  const sprint = Math.min(0.75, Math.max(0, (round - 5) * 0.12));
  const run = Math.min(0.9, Math.max(0, (round - 2) * 0.16));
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

// ---------------------------------------------------------------------------
// Places on the bridge (north = -Z). Command post depth d -> world x = s * (OPS.front + d).
// ---------------------------------------------------------------------------
const X = (s, d) => s * (OPS.front + d);

/** Where the players start (co-op players spread around it). */
export const PLAYER_START = [{ x: 0, z: 14 }, { x: -2.2, z: 14.6 }, { x: 2.2, z: 14.6 }, { x: 0, z: 16 }, { x: -3.5, z: 13 }, { x: 3.5, z: 13 }, { x: -1.2, z: 12.5 }, { x: 1.2, z: 12.5 }];

/**
 * Zombie entries: over the torn bays of the north and south railings (they
 * climb up the girders and come along the walkway outside), and up through
 * the blast holes in the road of each yard (from the rail deck below).
 */
export const CLIMB_POINTS = [-1, 1].flatMap((sz) => FENCE[sz]
  .map((h, i) => ({ x: -HALF_X + i * 4 + 2, h, sz }))
  .filter((b) => b.h < FULL && Math.abs(b.x) < HALF_X - 3));
export const RISE_POINTS = RISE_HOLES.map(([x, z]) => ({ x, z }));

/** Weapons on wall racks: on a wall face at (x, y, z) facing direction (nx, nz). */
export const WALL_BUYS = [
  { id: 'm870', price: 500, x: -25, z: -OPS.halfZ - 0.04, nx: 0, nz: -1 },     // Alpha post, north wall (convoy lane side)
  { id: 'mp5k', price: 1000, x: 25, z: -OPS.halfZ - 0.04, nx: 0, nz: -1 },     // Bravo post, north wall
  { id: 'm4a1', price: 1200, x: 6, z: -HALF_Z - 0.17, nx: 0, nz: 1 },          // north railing (steel plate)
  { id: 'deagle', price: 750, x: -6.4, z: HALF_Z + 0.17, nx: 0, nz: -1 },      // south railing (steel plate)
  { id: 'm4a1s', price: 1400, x: -HALF_X + 0.15, z: -5, nx: 1, nz: 0 },        // Lisbon end, container wall
  { id: 'awp', price: 1500, x: HALF_X - 0.15, z: -5, nx: -1, nz: 0 }           // Almada end, container barricade
];

/** Loot crate spots (one is used at a time; the crate moves after a few rolls). */
export const CRATE_SPOTS = [
  { x: -9, z: 15, ry: 0 },
  { x: 0, z: -15.6, ry: 0 },
  { x: -31.5, z: 2.5, ry: Math.PI / 2 },
  { x: 31.5, z: -2.5, ry: Math.PI / 2 }
];

/** Perk machines: position on the floor (y) and facing (ry = 0 faces -Z, ry = PI/2 faces -X). */
export const PERK_SPOTS = [
  { id: 'armour', x: X(-1, 10.3), y: OPS.floor, z: -2.7, ry: -Math.PI / 2 },  // Alpha upper floor, back wall, facing the room
  { id: 'hands', x: X(1, 10.3), y: OPS.floor, z: -2.7, ry: Math.PI / 2 },     // Bravo upper floor, back wall
  { id: 'twin', x: -14, y: 0, z: -HALF_Z + 0.55, ry: Math.PI },              // north railing, convoy lane
  { id: 'wind', x: 12.8, y: 0, z: HALF_Z - 0.6, ry: 0 }                      // south railing, wreck lane
];

/** The overhaul bench, on the bus's upper deck at the front (+X side), facing the aisle. */
export const BENCH_SPOT = { x: 0.62, y: BUS.upper, z: -BUS.halfLen + 0.85, ry: Math.PI / 2 };

/**
 * Debris that keeps players off the upper floors and the bus's upper deck until
 * someone pays. Each door is one purchase; a door may have several piles.
 * Piles are boxes [minX, maxX, minZ, maxZ] at the foot of the stairs.
 */
const busFoot = BUS.stair.foot, busStair = [BUS.inner - BUS.stair.width + 0.02, BUS.inner - 0.02];
export const DOORS = [
  { id: 'alpha', name: 'Alpha upper floor', price: 750, piles: [[X(-1, 3.02), X(-1, 2.62), -OPS.halfZ + 0.28, -OPS.halfZ + 1.72]] },
  { id: 'bravo', name: 'Bravo upper floor', price: 750, piles: [[X(1, 2.62), X(1, 3.02), -OPS.halfZ + 0.28, -OPS.halfZ + 1.72]] },
  { id: 'bus', name: 'the upper deck', price: 1000, piles: [[-busStair[1], -busStair[0], -busFoot - 0.44, -busFoot - 0.02], [busStair[0], busStair[1], busFoot + 0.02, busFoot + 0.44]] }
];
