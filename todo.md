# Airblops to do

Start at the top unless told otherwise. Bugs go in [problems.txt](problems.txt), finished work in [the round history](docs/history.md). Keep the section numbers, since the code's comments name them.

Who asked: *(playtest)* friends, on 2026-12-22; *(friends)* friends, later, added on 2026-12-26; *(Discord)* sent with `/pedido`.

| | Section | What it is |
|---|---|---|
| 1 | [Graphics](#1-graphics) | Vehicles, characters, maps and light effects. **Next up** |
| 2 | [Guns](#2-guns) | Models, handling and wallbangs |
| 3 | [Zombies](#3-zombies) | Co-op, new layouts, difficulty and looks |
| 4 | [Bots and multiplayer](#4-bots-and-multiplayer) | Smarter bots, smoother players |
| 5 | [Sound](#5-sound) | Every sound redone, one family at a time |
| 6 | [Performance ideas](#6-performance-ideas) | Only when a measurement shows the need |
| 7 | [Estação do Oriente](#7-estação-do-oriente) | Zombies on the new map |
| 8 | [Classes and killstreaks](#8-classes-and-killstreaks) | Your own loadouts, and better kill rewards |
| 9 | [Gun game](#9-gun-game) | A new mode: every kill gives you the next gun |

## 1. Graphics

More realistic, no flickering, and as fast as before or faster. Keep LOW playable and enemies easy to see. Show one or two examples before rolling a look out. Compare every step with the version before: `tools/match/gpu.mjs` (time), `tools/match/profile.mjs` and `tools/match/cost.mjs` (slow frames and draw calls), `tools/world/flicker.mjs`.

### Models and maps

- [ ] **1. The rest of the vehicles and cover.** The bus, trucks and army truck are still boxy. First fix the A350's dark smudges and the dark crates at night (`problems.txt`).
- [ ] **2. Soldiers and zombies.** The zombies look blocky.
- [ ] **3. Airport and office detail pass.**

Not planned: full-screen bloom, screen-space ambient occlusion, mirrored reflections, water caustics and rim light. They cost too much or wouldn't show here. The tone curve stays our own, not ACES, to keep shaded places readable.

## 2. Guns

### Looks

- [ ] **Last pass on the M4A1, M249 and M9**, one per session, to the level of round 101. Compare them with the rebuilt guns and fix only what looks plain beside them. Start from `tools/viewmodel/bench.mjs` pictures, keep every surface a glove touches (or refit with `fit-hand`), and keep the soldiers' copies under about 1,900 triangles with no gaps at the joins.
- [ ] **Two gun bugs from `problems.txt`:** the fold in the pistols' grip and the MP5K's charging handle.

### How they play

- [ ] **Weapon handling.** Tune weight, breathing, wall clearance and sprint recovery while preserving aim and fire rates.
- [ ] **Wallbangs through selected walls.** Explicitly mark penetrable panels. Start with a thin wooden partition and test reduced damage behind it. Keep solid cover bulletproof by default. Check shots from both sides, a second solid wall behind the first, existing glass behaviour and multiplayer hits. Keep movement, vision and melee blocking unchanged.

## 3. Zombies

### Start small and win ground

Like the zombies in Call of Duty: start shut in a small place, hold and repair its barricades, and pay to open more of the map as the rounds go on. The airport starts inside the A350 and the bridge inside one of the houses. Use our own layouts, names and barricades, never a copy of an existing map.

Today players start in the open with most of the map free, and the A350, the houses' upper floors and the bus's upper deck are the paid areas. The places are in `zombies/places/`; debris doors already exist in `zombies/stations.js`.

Do the steps in order, and leave the final balance ("Difficulty" below) until the new layouts can be played.

- [ ] **1. Agree the zones.** Sketch both maps: start, zones, what opens what, prices, barricades, and where the guns, perks, crate and overhaul bench go. Decide whether this replaces the current zombies mode (suggested, so there is only one to balance) or sits beside it. First idea to discuss:
  - **Aeroporto:** A350 cabin → jet bridge → apron → hangar. The cabin's four open doors (jet bridge, slide, stairs truck, catering truck) become the first barricades. The bench and Armour Plating move out of the cabin, to somewhere players must earn.
  - **Ponte:** Casa Alfa's ground floor → its upper floor and the nearby deck → the middle of the bridge and the bus → Casa Bravo. The first house's windows and doors become the first barricades.
- [ ] **2. Zones.** Give each map zones in its places file, opened by paid doors. Zombies come in only through entries that lead to open zones. Closed zones must be sealed: no jumping, squeezing or climbing round them, for players or zombies. Sync open zones to players who join late.
- [ ] **3. Barricades.** Zombies stop at a barricade, tear it off piece by piece, then climb through. Players hold the use key to repair it for points, with a limit per round. The host decides the state; send it as events, sync newcomers and bump `PROTOCOL_VERSION`. Try it on one A350 door first.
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

- [ ] **1. Agree the direction.** List every sound and have the user mark each one keep, improve or replace, with reference clips where they have them. Decide whether everything stays synthesised or free-licence (CC0) recordings are allowed too. Recordings could sound more real, but add download size and must be bundled for offline play. Compare one gunshot, one footstep and one zombie groan made both ways before deciding.
- [ ] **2. Mix and space.** Do this before the sounds themselves, since it changes how they all sound. Keep nearby threats audible over debris, distant deaths and crate ticks when the mix is busy. Tell front from behind. Give the airport, bridge and office their own reflections and muffling, trying the apron to the A350 cabin first. Add separate ambience and announcer volumes.
- [ ] **3. Guns.** Shots near, far and indoors, then reloads by weapon, dry clicks, casings by surface and a new Zephyr sound, to fit its new look (rounds 119 and 120). Check sustained fire for repetition.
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

## 7. Estação do Oriente

*(friends)* The map is out for free-for-all (rounds 131 to 138). The numbers are in `client/src/maps/oriente/layout.js`.

- [ ] **Zombies.** After the zones and barricades in section 3, so it isn't built twice. South platform (start) → burnt intercity → centre platform → suburban train or footbridge → north platform, with the overhaul machine in the café. The roof's glass is unlit (`oriente/tree.js`), so give it a night colour. The city outside is a black outline at night: a few lit windows or fires would help (`oriente/city-kit.js`). Add the map to `ZOMBIES_MAPS` only once it has its places file: without one it silently becomes `ponte`.

## 8. Classes and killstreaks

For free-for-all, asked for on 2026-12-29. Today there are six fixed classes and three rewards for kills in a row: AWACS at 3, Afterburner at 5 and the airstrike at 7 (`CLASSES` and `MATCH.streaks` in `core/config.js`).

- [x] **Killstreak display.** Done in round 139. *(Discord)* Today it is a line of small text (`hud-tags` in `ui/hud.js`). Put the rewards in a column at the side of the screen, each with its icon, how many kills are left, and its key once it is ready, in our own design. Show one example first. This also fixes the airstrike's key in `problems.txt`.
- [ ] **Change attachments during a match.** *(Discord)* The pause menu already changes the class for the next spawn, but attachments can only be changed in the Armoury, outside the match. Add them to that screen, also from the next spawn.
- [ ] **Bomb car.** *(Discord)* A new killstreak reward: a small remote-controlled car that you drive up to enemies and blow up. Decide how many kills it takes, how long it lasts, and whether it can be shot. Everyone on the server must see it, so it needs new messages (`PROTOCOL_VERSION`), and the server's hit limits must know it (`server/src/hit-limits.js`).
- [ ] **Your own loadouts.** *(Discord)* Choose the primary, secondary, frags, perk and killstreak rewards instead of a fixed class. Do it after the bomb car, so there are rewards to choose from. One step per session.
  - [ ] **1. Agree the rules.** Whether loadouts replace the classes or sit beside them, how many each player can save, what each level opens (today a level opens a whole class, `CLASS_LEVELS` in `shared/progress.js`), and what happens to each class's health and speed.
  - [ ] **2. Split up the classes.** Perks, health and speed are tied to the class in the code (`P.classId`). Make each one a choice of its own, with today's classes as ready-made loadouts that play the same as before.
  - [ ] **3. The loadout screen.** In the menu and in the pause menu, with the attachments, saved per account. Then balance it with friends.

## 9. Gun game

Asked for on 2026-12-29: a new mode where everyone starts with the same gun, every kill gives the next one, and the first to get a kill with the last one wins. For players and bots, on the free-for-all maps, one step per session. First fix the enemies' guns in `problems.txt`: here everyone must see which gun you have.

- [ ] **1. Agree the rules.** The order of the guns (first idea: all the class guns, then the pistols, with the knife last), how many kills each one takes, whether a knife kill sends the victim back a gun, the time limit, and what a match pays. No classes, attachments or killstreaks, so everyone is equal.
- [ ] **2. Against bots.** The mode in `match/`, with its rules in a file of their own that can be tested, like `arena-rules.js`. The new gun comes right after the kill. Bots climb the list too: today a bot keeps one gun all match, and has never used a knife. Show your gun, the next one and who is in the lead.
- [ ] **3. Online.** Its own kind of server (`SERVER_MODES`, `mapsFor` and `PROTOCOL_VERSION` in `shared/protocol.js`), with everyone's place in the list kept the same for all, players who join late included. The server's checks and the pay must know the mode (`server/src/referee.js`, `shared/progress.js`). Vercel and Render go out together.
- [ ] **4. Menu and balance.** Its button, picture and briefing on the mode screen. Then play it with friends and tune the order of the guns.
