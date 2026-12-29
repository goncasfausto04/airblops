# Zombies — rules for this area

Files: `rules.js` (every number: speeds, kinds, perks, damage, `ZM`; health, horde sizes, spawn gaps and breaks come from `shared/zombies.js`, which the server checks runs with), `places/` (where everything goes on each map), `horde.js` (AI, climbing, host and mirror lists), `model.js` (instanced bodies, hit spheres), `stations.js` (doors, racks, perks, crate), `machines.js` (the perk machines' cabinets and how they dispense), `overhaul.js` (the overhaul machine), `bodies.js` (marks over dead teammates), `spectate.js` (watching the living while out), `powerups.js`, `index.js` (`Zombies`: rounds, points, network, sounds, admin tools). History: rounds 10 and 24 (the mode), 40 (balance, Zephyr), 41–46 (screams, kinds, bloaters), 111 (buying back, perk machines).

## Network
- **One host simulates the horde** (`Z.host === 'self'`); the others mirror `zstate` snapshots and send hits as `zevent` `hit` + `to`. The host decides kills (`die` with the killer's id). Lower peer id wins a host clash; the lowest remaining id takes over after `ZM.hostTimeout`. Points, perks and weapons are each player's own.
- Keep new shared state (doors, crate) as events, and sync it to newcomers in `syncNewcomers`.
- **Buying back a dead teammate (round 111):** the dead player's client decides (`buyback`: `pay`, then `ok` or `late`). The payer is charged at once, so every way it can fail must give the points back (`refund`, `settlePaid`). Check with `tools/match/buyback.mjs`.
- **Watching teammates while out:** only the camera moves (`Spectate`). `S.player.pos` stays where the player fell: a teammate pays there and the others see the body there. It runs after `Net.update`, which places the avatars and sets their visibility again each frame. Check with `tools/match/spectate.mjs`.
- **Dropped guns (`guns.js`):** the host says who gets one (`guntake`, then `guntaken`), so two players can't both take it; a client never takes a gun by itself. A gun keeps its rounds, reserve, Mk II and skin. The inventory only changes `P.order` (number key to storage slot); `P.slots` keeps its meaning (1 and 2 guns, 3 knife, 4 shuriken). A frozen host must keep sending its state, or the others take the horde over. Check with `tools/match/guns.mjs`.
- The state flags carry a zombie's kind in two bits (tier 0–3): a fifth kind needs a protocol change.

## Kinds (round 44)
- Walker, runner, sprinter, bloater (`TIERS` in `rules.js`; `speedTier` and `bloatShare` set the mix by round). Each has its build, skins and eye colour in `model.js` (`BUILDS`, `SKINS`, `EYES`).
- **The eyes' glow (round 114)** must not give away a zombie out of sight: keep `EYE_GLOW` inside the shoulders, its pull small and no minimum size far off (`movingHalos` in `world/halos.js`).
- A build's width goes on each instance's matrix (`bulk` parts), never on the shared rig (turned limbs would shear); the hit spheres follow it (`hb.w`, `hb.limb`). A part only one kind has is its own instanced mesh with `only: tier`.
- **Instanced meshes:** the colour buffer is sized by the instance count when first written, so `setColorAt` must come before `mesh.count = 0` (the other order made the bodies invisible); every coloured part gets its buffer at init. Empty parts are hidden (no draw call).
- Only the first `MAX` (32) zombies are drawn and get hit spheres (`ZM.maxAlive` is 24): a harness that spawns extras must take them off `Horde.list`.

## Bloaters
- A dead bloater bursts on every client (the host's `zombieDied`, the others' `die`; a mirror bursts even if a snapshot said dead first). Each client hurts only itself (`ZM.bloat`); only the host hurts zombies, crediting the bloater's killer, and a bloater killed that way bursts in turn. A burst bloater leaves no body.
- Kills that shouldn't burst (Kaboom, the admin round change) use `Horde.kill`. Balance harnesses skip bloaters (2.5× health). `tools/match/kinds.mjs` checks the burst.

## Cries (rounds 41–46)
- Runners and sprinters cry out while they run, now and then: each wails 1.2–2.4 s, then is quiet 4–9 s; the nearest ready runner or sprinter within 45 m gets one whole cry, with a 2–4 s gap for the horde (`updateScreams`). A cry is a held voice (`Sfx.scream({ shrill })`; see `audio/CLAUDE.md`), stopped on leave.
- Keep it quiet, low and soft, and occasional: the user rejected a constant, loud, high, rough scream twice (rounds 45 and 46). They want it creepy and a warning that fast ones are coming. Check a change with the `check-sound` skill.

## Balance and movement
- Guns hit zombies through `zombieDamage` (`ZOMBIE_DAMAGE`: per-gun body and head multipliers; unlisted guns' headshots at least 2.5×), not their PvP numbers. The one-shot rounds the user asked for (the USP's headshot in rounds 1–2, the AWP's body shot to round 4, down from 6 after a playtest; the M870's close blast to round 6) depend on it and on `zombieHealth`: after changing either, run `tools/match/zbalance.mjs`.
- The player is slower in zombies (`ZM.playerSpeed`, 0.8 of free-for-all's walk and sprint); a sprinter (4.6 m/s) nearly keeps up with a walk.
- **The Zephyr is zombies-only:** the crate's wonder weapon, never on a wall rack, in a class or with bots (only the admin gun spawner hands it out in free-for-all, where it hits like a gun). Its bolts are slow (`boltSpeed`) and hurt when they land (`boltLands` in `player.js`, from `Effects.ionBolt`'s `onLand`): the zombie hit, then the burst, which is the shooter's (`Zombies.blast` with the hit zombie skipped) and hurts the shooter close by (`splash.selfDamage`). Its model rules are in `weapons/CLAUDE.md`.

## Map and stations
- **Paid areas must be sealed:** a door's piles and lids close every way into its area, jumps and squeezes included, and its buy point is reachable from outside. A map change near one needs the flood fill again, in zombies mode with the doors closed (a harness mirroring `resolveMovement`: walk, crouch, jump; crouched-only states can't stand up).
- **Zones:** a map with `zones` in its places file (the Oriente) opens one area per door. Entries, racks, crate spots, perks and the bench carry `zone`; zombies come in only through open zones' entries and the crate only moves to open ones (`zoneOpen` in `stations.js`). A door may also have `boards` (planks over train windows) and `fences` (mesh whose solid goes up to 12 m, since roofs beside it can be climbed); bullets pass both. After any change to them, or to cover near them, run `tools/match/zones.mjs <map>`.
- **Floors off the ground:** a place on a platform needs `y` (racks, crate, perks, bench, and an entry's end); without it things sink to 0.
- **Zombies climb:** anywhere players can stand up to 8.5 m, zombies follow by a route (`World.routes`), a climb or a step up. A raised area reached by stairs or a ramp needs a route. Keep paid areas behind debris, not just out of reach.
- **Perk machines** (`machines.js`): a cabinet stays inside its collider (0.95 × 2.05 × 0.75) with a silhouette of its own; its mechanism moves on `BLOWS`, the thumps of the `perk` sound (change them together). Merge still parts, and add no lights. Check with `tools/match/perks.mjs` on every map.
- **Overhaul machine** (`overhaul.js`, round 113): `SIZE` is also its collider and just fits the longest gun and the bus's headroom. Its tools strike on `BEATS`, the blows of the `overhaul` sound (change them together). Add no lights. `load(gun, made)` takes the gun with the player's skin and the same gun overhauled, and the last blow's flash hides the change from one to the other. A gun's glow is a second, additive mesh, never a change to its shared materials. Check with `tools/match/overhaul.mjs` on every map.
- **Doors are baked:** `buildDoor` merges a door's debris per material (`bakeDoor`), since a door only shows or hides whole (it was 40-odd draw calls a door). A door that moves in pieces would need its own meshes again.
- **Melee needs a clear line:** a zombie's swipe (`inReach`) and the knife (`Zombies.meleeTarget`) hit only with nothing solid between them and the chest or head (`World.lineClear`); `tools/match/melee.mjs` checks both ways.
- **A new zombies map:** a places file in `places/` (with `brief` for the briefing's lines), every place on free ground (check `navFree` and a path from the start), paid areas sealed, and the map in `ZOMBIES_MAPS` (`shared/protocol.js`: bump `PROTOCOL_VERSION`). A map's stations are built when a zombies game first starts there, so their colliders and nav blockers live in that map's slot.

## Admin tools
Zombies' admin tools live in `Zombies.admin` (points, perks, kill all, round, power-ups, doors, going down); each marks the run cheated (no record). Things that change a shared game (a round, freeze) work only for the host. The panel is in `app/CLAUDE.md`.
