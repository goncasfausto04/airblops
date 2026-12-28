/**
 * Was a zombies run possible? Pure functions on the numbers the game itself plays by (shared/zombies.js).
 *
 *   minRunSeconds(round)             the least time from the start of a game to the start of `round`: every zombie
 *                                    spawned at the shortest delay and killed at once, and the breaks
 *   judgeRun(run, { seconds, players })   the run with its kills and score cut to what the horde allows, or null when
 *                                    `round` can't be reached in the `seconds` that are known to have passed
 *
 * It is a limit, not a proof: a run that took its time looks the same whoever played it.
 */
import { BREAK_TIME, FIRST_BREAK, SPAWN_JITTER, SPAWN_START, spawnDelay, zombieHealth, zombiesInRound } from '../../shared/zombies.js';

/** Kept back for the honest: a server that was asleep hears of the start late. */
const GRACE_SECONDS = 90;
/** Points for one zombie: the best kill, and 10 per bullet at 10 damage each (some have more health), all doubled. */
const pointsPerZombie = (round) => 2 * (130 + zombieHealth(round) * 1.2);
/** A round's Kabooms, doubled. */
const BONUS_PER_ROUND = 4 * 2 * 400;

export function minRunSeconds(round) {
  let t = FIRST_BREAK;
  for (let r = 1; r < round; r++) t += SPAWN_START + (zombiesInRound(r) - 1) * spawnDelay(r) * SPAWN_JITTER[0] + BREAK_TIME;
  return t;
}

export function judgeRun(run, { seconds, players = 1 }) {
  if (minRunSeconds(run.round) > seconds + GRACE_SECONDS) return null;
  let zombies = 0, points = 0;
  for (let r = 1; r <= run.round; r++) {
    const n = zombiesInRound(r, players);
    zombies += n;
    points += n * pointsPerZombie(r) + BONUS_PER_ROUND;
  }
  return { round: run.round, score: Math.min(run.score, Math.round(points)), kills: Math.min(run.kills, Math.ceil(zombies * 1.1) + 10) };
}
