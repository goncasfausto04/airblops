/**
 * Zombies: how a round grows and what a kill pays. Shared so that the game plays by the same numbers the server uses to judge whether
 * a reported run was possible (server/src/runs.js). The rest of the mode's numbers are in client/src/zombies/rules.js.
 *
 *   FIRST_BREAK BREAK_TIME       seconds before round 1 / between rounds
 *   SPAWN_START SPAWN_JITTER     seconds from a round's start to its first zombie; the range spawnDelay is multiplied by
 *   KILL_POINTS BLOATER_BONUS KABOOM_POINTS MAX_DROPS   what a kill pays by where it hit, a bloater on top, a Kaboom
 *                                each player, and the most power-ups in a round
 *   killPoints(zone, bloater)    what one kill pays, whatever the gun and the round (hits pay nothing)
 *   zombiesInRound(round, players) zombieHealth(round) spawnDelay(round)
 */
export const FIRST_BREAK = 6, BREAK_TIME = 15;
export const SPAWN_START = 1.2;
export const SPAWN_JITTER = Object.freeze([0.6, 1.3]);

export const KILL_POINTS = Object.freeze({ body: 60, limb: 60, head: 100, knife: 130, blast: 50 });
export const BLOATER_BONUS = 40, KABOOM_POINTS = 400, MAX_DROPS = 4;
export const killPoints = (zone, bloater = false) => (KILL_POINTS[zone] ?? KILL_POINTS.body) + (bloater ? BLOATER_BONUS : 0);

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
