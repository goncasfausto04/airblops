# Airblops to do

Start at the top unless told otherwise. Bugs go in [problems.txt](problems.txt), finished work in [the round history](docs/history.md). Keep the section numbers, since the code's comments name them.

Who asked: *(playtest)* friends, on 2026-12-22; *(friends)* friends, later, added on 2026-12-26; *(Discord)* sent with `/pedido`.

| | Section | What it is |
|---|---|---|
| 1 | [Graphics](#1-graphics) | Vehicles, characters, maps and light effects. **Next up** |
| 2 | [Guns](#2-guns) | Models, handling and wallbangs |
| 3 | [Zombies](#3-zombies) | Slower money, barricades, new layouts, difficulty and looks |
| 4 | [Bots and multiplayer](#4-bots-and-multiplayer) | Smarter bots, smoother players |
| 5 | [Sound](#5-sound) | Every sound redone, one family at a time |
| 6 | [Performance ideas](#6-performance-ideas) | Only when a measurement shows the need |
| 8 | [Classes and killstreaks](#8-classes-and-killstreaks) | Your own loadouts, and better kill rewards |
| 9 | [Gun game](#9-gun-game) | A new mode: every kill gives you the next gun |

## 1. Graphics

More realistic, no flickering, and as fast as before or faster. Keep LOW playable and enemies easy to see. Show one or two examples before rolling a look out. Compare every step with the version before: `tools/match/gpu.mjs` (time), `tools/match/profile.mjs` and `tools/match/cost.mjs` (slow frames and draw calls), `tools/world/flicker.mjs`.

### Models and maps

- [ ] **1. The rest of the vehicles and cover.** The bus, trucks and army truck are still boxy.
- [ ] **2. Soldiers and zombies.** The zombies look blocky.
- [ ] **3. Airport and office detail pass.**

Not planned: full-screen bloom, screen-space ambient occlusion, mirrored reflections, water caustics and rim light. They cost too much or wouldn't show here. The tone curve stays our own, not ACES, to keep shaded places readable.

## 2. Guns

### Looks

- [ ] **Last pass on the M4A1, M249 and M9**, one per session, to the level of round 101. Compare them with the rebuilt guns and fix only what looks plain beside them. Start from `tools/viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.

### How they play

- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [ ] **Wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

## 3. Zombies

### Slower money: kills pay, hits don't

Asked for on 2026-12-29: money still comes too fast, and a weak gun earns much more than a strong one. Every bullet that hits pays 10 (`hitPoints` in `zombies/rules.js`) on top of the kill, so the more bullets a zombie takes, the more it pays, and it gets worse every round as their health grows. Worked out from the rules, with body shots only:

| | One zombie, round 1 | Round 10 | Round 20 | Alone, earned by the end of round 10 |
|---|---|---|---|---|
| MP5K | 100 | 280 | 480 | 24,400 |
| M4A1 | 100 | 250 | 410 | 21,600 |
| AWP | 70 | 90 | 110 | 10,000 |

Buying everything that matters in the station (both doors, the four perks, two overhauls, an M4A1) costs about 21,500. This needs no new layouts, so it can be done at any time, before the barricades if possible.

- [ ] **1. Only kills pay.** Take out the points per hit. A kill pays the same with every gun and in every round: first try today's 60 for the body, 100 for the head, 130 for the knife and 50 for a blast. That gives about 7,600 by the end of round 10 with body shots and 12,300 with headshots, so aiming well is what earns more, not a weak gun. Damage without a kill shows the hit marker but no points.
- [ ] **2. Co-op.** With only kills paying, whoever lands the last bullet takes it all. Decide with the user: nothing for the others (simplest), or a small assist, for example 20 for anyone who did at least a third of the damage. The host already knows who hit what, but an assist would need a message (bump `PROTOCOL_VERSION`).
- [ ] **3. Make the prices make sense.** Set them by the round in which they should be affordable, not one by one. First idea: a first gun in rounds 1 to 2, the first door by round 4, the first perk by round 6 or 7, the first overhaul around round 10 to 12, and everything not before round 18 to 20. Check the starting 500, doors, wall guns, crate (950), perks, overhaul (5,000), buying back a teammate (2,000), Kaboom (400 for everyone) and Double Points against that. Bloaters have 2.5 times the health: they should pay a bit more than a walker.
- [ ] **4. Check it.** Add a harness that prints points per zombie and per round for every gun, and fails if a weaker gun earns more. Lower the server's limit on a run's points to match (`pointsPerZombie` in `server/src/runs.js`, which still counts 10 a bullet) and its tests. Change the briefing's "Hits and kills pay" and the patch notes. Then play it alone and with friends. Old records keep their points: the table goes by round first.

### Start small and win ground

Like the zombies in Call of Duty: start shut in a small place, hold and repair its barricades, and pay to open more of the map as the rounds go on. The Oriente already works this way (round 142), except for the barricades. The airport will start inside the A350 and the bridge inside one of the houses. Use our own layouts, names and barricades, never a copy of an existing map.

On those two maps players still start in the open with most of the map free, and the A350, the houses' upper floors and the bus's upper deck are the paid areas. The places are in `zombies/places/`; debris doors already exist in `zombies/stations.js`.

Do the steps in order, and leave the final balance ("Difficulty" below) until the new layouts can be played.

- [ ] **1. Agree the zones.** Sketch both maps: start, zones, what opens what, prices, barricades, and where the guns, perks, crate and overhaul bench go. Decide whether this replaces the current zombies mode (suggested, so there is only one to balance) or sits beside it. First idea to discuss:
  - **Aeroporto:** A350 cabin → jet bridge → apron → hangar. The cabin's four open doors (jet bridge, slide, stairs truck, catering truck) become the first barricades. The bench and Armour Plating move out of the cabin, to somewhere players must earn.
  - **Ponte:** Casa Alfa's ground floor → its upper floor and the nearby deck → the middle of the bridge and the bus → Casa Bravo. The first house's windows and doors become the first barricades.
- [ ] **2. Zones.** Give each map zones in its places file, opened by paid doors. Zombies come in only through entries that lead to open zones. Closed zones must be sealed: no jumping, squeezing or climbing round them, for players or zombies. Sync open zones to players who join late. *The code is ready, made for the Oriente: `zones` in a places file, and `tools/match/zones.mjs` checks that they are sealed. What is left is the zones of these two maps.*
- [ ] **3. Barricades you can rebuild.** Asked for again on 2026-12-29, "like in COD zombies": boarded windows that some of the zombies come through. On all three maps, with our own look and names. Before building, agree which windows on each map. In steps:
  - **a. One window that works, in the Oriente,** since its zones exist. Look first at the command post on the south platform, and at the burnt intercity's boarded windows. A window has six planks. A zombie walks up to it outside, tears off a plank every second or two, and climbs in once they are all gone. A few can work at one window; the rest wait behind. Someone standing right against it can be hit through the gaps, and players can shoot out through them.
  - **b. Only some come that way.** Give entries a new kind, `window`, beside `climb`, `walk` and `rise`, with `zone` like the others. Set their share (first try: about half the round), so the other ways in still matter and nobody can hold the map by watching windows. An open window lets zombies in without stopping.
  - **c. Rebuilding.** Hold the use key near a window to put the planks back one at a time (about a second each), as long as no zombie is climbing through. Each plank pays 10, up to a limit per round (first try: 50, more in later rounds), so it helps when you are broke but can't be farmed. Do this after "Only kills pay", so the numbers are set once.
  - **d. Online.** The host decides when a plank goes or comes back. Send each change as an event, give newcomers the state of every window (`syncNewcomers`), keep it when the host leaves, and bump `PROTOCOL_VERSION`. Two people repairing one window must not both be paid for the same plank.
  - **e. Feel.** Planks that crack, fall and are nailed back, each with its sound, and a warning when a window behind you is being torn open. Perhaps a power-up that rebuilds every window. No new lights, and one draw call per map for the planks if possible.
  - **f. The rest.** Windows for the Oriente's other platforms; the airport's and the bridge's come with their layouts (steps 4 and 5).
  - **Check:** players never get out through a window, even with no planks (`match/zones.mjs`); a zombie never gets stuck outside; and a round always ends.
- [ ] **4. Aeroporto.** Build the agreed layout, starting in the A350. Check that four players and a horde fit in the aisles.
- [ ] **5. Ponte.** Build the agreed layout, starting in the house. Keep the houses' free-for-all cover and routes unchanged.
- [ ] **6. Pacing and balance.** Tune prices, repair points, spawn rate and early rounds so the first door opens after a few rounds and the whole map isn't open too soon. Play it solo and with friends. Update the briefing and round 1 texts.

### Difficulty, once the new layouts can be played

- [ ] **Check the AWP and M870 again.** Round 109 weakened the AWP and strengthened the shotgun (`ZOMBIE_DAMAGE`); see how they feel on the new layouts.
- [ ] **Scale the difficulty with the number of players.** *(playtest)* It doesn't feel harder with more people in the lobby. Today only the number of zombies grows (+50% per extra player, `zombiesInRound`); health, spawn delay and the limit of 24 alive stay the same.
- [ ] **Spawn zombies in hordes.** *(playtest)* They should mostly arrive in groups instead of one at a time.

### Looks

- [ ] **Teammates see the Mk II look.** The last step of the overhaul work (rounds 113, 117 and 118). Put the look on the soldiers' guns too: one row per gun in `MK2` in `weapons/skins.js`. First confirm what is sent today; a new player-state field means bumping `PROTOCOL_VERSION`.
- [ ] **Zombie movement.** Vary gait, timing, hit reactions, staggering and falls.

## 4. Bots and multiplayer

- [ ] **Bots.** Use cover during reloads, investigate last known positions, reposition and fire in bursts. Make missed shots visibly miss.
- [ ] **Multiplayer.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check whether bots react equally to hosts and guests.

## 5. Sound

Asked for on 2026-12-23: redo all the game's sound, one family per step. The [audio review and plan](docs/audio-plan.md) has the measurements and details; where they differ, this list wins.

For every step, render two or three versions at matched loudness and let the user pick on headphones and laptop speakers (`check-sound`). Sound must work offline, and busy matches must run as fast as before. Keep what the user already chose unless they reopen it: the suppressed shots, no falling tone in gunshots, and low, soft zombie cries.

Done before the revamp: blast peaks balanced and rapid kill tones grouped (round 102).

- [x] **1. Agree the direction.** The user chose [C in all four comparisons](docs/audio-plan.md#listening-test) on 2026-12-29. Blend CC0 recordings with synthesis for the zombie groan, M4A1 single shot and burst, and concrete footsteps. Bundle recordings for offline play and measure the extra download. The other sounds are still open for keep, improve or replace decisions.
- [x] **2. Mix and space.** Do this before the sounds themselves, since it changes how they all sound. Keep nearby threats audible over debris, distant deaths and crate ticks when the mix is busy. Tell front from behind. Give the airport, bridge and office their own reflections and muffling, trying the apron to the A350 cabin first. Add separate ambience and announcer volumes.
- [x] **3. Guns.** Shots near, far and indoors, then reloads by weapon, dry clicks, casings by surface and a new Zephyr sound, to fit its new look (rounds 119 and 120). Check sustained fire for repetition.
- [ ] **4. Movement, impacts and explosions.** Footsteps, slides and landings by surface; bullet hits, near misses, glass, melee and grenades, with a throw sound of their own. Keep enemy footsteps clear.
- [ ] **5. Zombies.** Make them scarier through timing: directional breathing, distinct footsteps for each kind and swings you hear even when they miss. Try one runner at the A350 and a crowd by the bridge bus, in solo and co-op.
- [ ] **6. Ambience.** A quiet background for each map, day and night, that varies and never sounds like a false threat.
- [ ] **7. Music, prompts and announcer.** Menu theme, round cues, crate, purchases, power-ups, hit and kill feedback and interface clicks. Reduce repetition and leave room for speech. Check transitions and mute.
- [ ] **8. Final mix.** Play whole matches in every mode and ten minutes of late zombies rounds. Fix anything tiring, masked or too loud, check for stuck sounds after pausing, dying and leaving, and measure performance against the version before the revamp.

## 6. Performance ideas

Test these when profiling shows a bottleneck.

- **Rendering.** Try simpler shadow casters, skip unseen zombie geometry and hide idle effects. Preserve off-screen shadows and hit detection.
- **Simulation.** Index nearby colliders and skip redundant bot sight checks.
- **Automatic quality.** Test weaker GPUs, starting with the airport (never tried on one), and late waves. Check whether lowering resolution actually improves frame pacing.

## 8. Classes and killstreaks

For free-for-all, asked for on 2026-12-29. Today there are six fixed classes and three rewards for kills in a row: AWACS at 3, Afterburner at 5 and the airstrike at 7 (`CLASSES` and `MATCH.streaks` in `core/config.js`).

- [x] **Killstreak display.** Done in round 139. *(Discord)* Today it is a line of small text (`hud-tags` in `ui/hud.js`). Put the rewards in a column at the side of the screen, each with its icon, how many kills are left, and its key once it is ready, in our own design. Show one example first. This also fixes the airstrike's key in `problems.txt`.
- [x] **Change attachments during a match.** Done in round 141. *(Discord)* When you die, M opens the class screen over the same match, with the attachments. Alive, the pause menu still changes only the class, from the next spawn.
- [ ] **Bomb car.** *(Discord)* A new killstreak reward: a small remote-controlled car that you drive up to enemies and blow up. Decide how many kills it takes, how long it lasts, and whether it can be shot. Everyone on the server must see it, so it needs new messages (`PROTOCOL_VERSION`), and the server's hit limits must know it (`server/src/hit-limits.js`).
- [ ] **Your own loadouts.** *(Discord)* Choose the primary, secondary, frags, perk and killstreak rewards instead of a fixed class. Do it after the bomb car, so there are rewards to choose from. One step per session.
  - [ ] **1. Agree the rules.** Whether loadouts replace the classes or sit beside them, how many each player can save, what each level opens (today a level opens a whole class, `CLASS_LEVELS` in `shared/progress.js`), and what happens to each class's health and speed. Agreed on 2026-12-30: loadouts replace the classes, and the six classes become editable starting templates; each loadout picks a body type that sets health and speed together, using today's pairs; every part is open to everyone, whatever their level (attachments still open by kills and skins are still bought); 5 saved loadouts per player, each with 3 killstreak rewards.
  - [ ] **2. Split up the classes.** Perks, health and speed are tied to the class in the code (`P.classId`). Make each one a choice of its own, with today's classes as ready-made loadouts that play the same as before.
  - [ ] **3. The loadout screen.** In the menu and in the pause menu, with the attachments, saved per account. Then balance it with friends.

## 9. Gun game

Asked for on 2026-12-29: a new mode where everyone starts with the same gun, every kill gives the next one, and the first to get a kill with the last one wins. For players and bots, on the free-for-all maps, one step per session. Everyone must see which gun you have; free-for-all already shows it (`net/net.js`).

- [x] **1. Agree the rules.** The order of the guns (first idea: all the class guns, then the pistols, with the knife last), how many kills each one takes, whether a knife kill sends the victim back a gun, the time limit, and what a match pays. No classes, attachments or killstreaks, so everyone is equal.
  Agreed on 2026-12-30: the 9 class guns and pistols (no Zephyr) shuffled once per match, the same order for everyone, then the knife. 2 kills per gun, 1 with the knife: 19 to win. Everyone can always use the knife: a knife kill sends the victim back one gun and doesn't move the killer up, except on the last step, where it wins. 8 minutes; if time runs out, whoever is furthest up the list wins. Pays the same XP as free-for-all.
- [x] **2. Against bots.** Done in round 146. The mode in `match/`, with its rules in a file of their own that can be tested, like `arena-rules.js`. The new gun comes right after the kill. Bots climb the list too: today a bot keeps one gun all match, and has never used a knife. Show your gun, the next one and who is in the lead.
- [x] **3. Online.** Done in round 146. Its own kind of server (`SERVER_MODES`, `mapsFor` and `PROTOCOL_VERSION` in `shared/protocol.js`), with everyone's place in the list kept the same for all, players who join late included. The server's checks and the pay must know the mode (`server/src/referee.js`, `shared/progress.js`). Vercel and Render go out together.
- [ ] **4. Menu and balance.** The menu is done (round 146). Left: play it with friends, then tune the kills per gun and the bots with knives.
