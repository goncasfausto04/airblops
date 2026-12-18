# Player — rules for this area

Files: `player.js` (movement, weapons, firing, melee, classes, damage taken, admin switches such as god mode and `adminGive`), `viewmodel.js` (the first-person gun and hands: poses, sway, reloads, swings). Gun models, hands and poses are in `weapons/` (see `weapons/CLAUDE.md`).

- **Class changes wait for the next spawn:** no key or menu equips a class on the spot during a match; go through `Player.chooseClass`.
- **Auto fire carries the frame overshoot:** keep the `fire(carry)` path in `updateWeapon`, or fire rates drop at low frame rates again.
- **A slot carries its gun's numbers (round 78):** `armed()` gives each slot `{ id, mag, wep, look }`, with `wep` from `Weapons.stats(id, look)`; numbers that attachments change (spread, kick, aim, range, magazine) are read through `currentWeapon()` / `slotSize()` (`slot.wep`, falling back to `Config.WEAPONS[id]` for slots without one, as in zombies), or attachments stop counting. An AWP without its scope keeps its slow aim and wild hip fire (`sniperHip`).
- **Melee needs a clear line:** the knife (`resolveMelee`) hits only with nothing solid between it and the target's chest or head (`World.lineClear`): a thin wall or a closed debris pile is within reach from the other side. `tools/match/melee.mjs` checks it.
- **Viewmodel poses turn about the trigger:** the hands and forearms ride on the gun's origin, so a big pitch (muzzle down) swings the forearms up into the camera; `animate()` caps the dip at `MAX_DIP` (round 41: a draw on top of the pistol's sprint pose filled the view with a sleeve). Check a new pose with `tools/viewmodel/states.mjs`, which holds the real keys (`P.sprinting` set from a script is reset every frame).
- **Knife swings** (slash, backhand, stab) go in `SWING`: added after the base pose's smoothing (which blunts a 0.1 s cut) and turned about the camera's axes at the fist; Euler `rz` on the root only rolls the blade about its own axis. Judge them frozen with `tools/viewmodel/phases.mjs`.
- **Zombies:** the Zephyr's bolts hurt when they land (`boltLands`); see `zombies/CLAUDE.md`. Movement in zombies is scaled by `ZM.playerSpeed`.
