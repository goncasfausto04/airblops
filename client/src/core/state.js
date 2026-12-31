/* --------------------------------------------------------------------------
 * S — shared runtime state (single source of truth)
 *   S.three   renderer, world scene/camera, first-person scene/camera
 *   S.game    match state. phase: 'menu' | 'playing' | 'ending' | 'results'; clock: match time that pauses
 *             lobby: dead in free-for-all with the loadout screen open (app/menu.js setRespawnLobby); the respawn waits
 *   S.player  local player state (owned by Player, see Player.createState)
 *   S.admin   the admin panel's world switches (testing; reset when a match starts): freeze (the AI this
 *             client runs stands still), timeScale (singleplayer slow motion), stats (the stats line)
 * ------------------------------------------------------------------------ */

export const S = {
  three: { renderer: null, scene: null, camera: null, vmScene: null, vmCamera: null },
  game: {
    phase: 'menu', paused: false, lobby: false, mode: 'FFA', scoreLimit: 25, timeLeft: 0,
    clock: 0,                // seconds of match simulated (stops while singleplayer is paused): timers in a match use it
    botSkill: 1, players: 6
  },
  player: {},               // (here from the start: Player fills it in, and modules loaded before Player keep this object)
  admin: { freeze: false, timeScale: 1, stats: false }
};
/** True while the simulation should advance (a match is live and not paused). */
export const isLive = () => (S.game.phase === 'playing' || S.game.phase === 'ending') && !S.game.paused;
