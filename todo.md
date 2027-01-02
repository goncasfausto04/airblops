# Airblops to do

Start at the top unless told otherwise, one step per session. Bugs go in [problems.txt](problems.txt), finished work in [the round history](docs/history.md). Try and keep this file tidy and easy to read.

1. [Loadouts](#loadouts): in progress
2. [Zombies](#zombies): barricades, new layouts, then new guns on the walls
3. [Sound](#sound): from step 5 of 8
4. [Graphics and guns](#graphics-and-guns)
5. [Bots and multiplayer](#bots-and-multiplayer)
6. [Maybe later](#maybe-later)

*(friends)* marks what friends asked for.

## Loadouts

*(friends)* For free-for-all. Steps 1 to 3 are done (rounds 148 and 149).

- [x] **4. The Edit screen** (round 152).
- [ ] **5. Attachments per loadout.** Each loadout keeps its own for its two guns; skins stay on the gun. Copy today's attachments into the saved loadouts. Decide what the Armoury's Attachments tab becomes.
- [ ] **6. A stim**, a tactical that heals at once. The slots, the sticky charge and the stun are done (round 155). Bumps `PROTOCOL_VERSION`.
- [ ] **7. Smoke.** The flash is done (round 155). Smoke blocks the bots' sight and is as thick on LOW as on HIGH. Bumps `PROTOCOL_VERSION`.
- [ ] **8. Save loadouts in the account**, so they follow a player to another computer. Needs a new column in `airblops_accounts`, which the server adds when it starts, so pushing it changes Supabase: tell the user first. The server cleans what it is sent (move `cleanLoadout` to `shared/`), and the ones in the browser are uploaded once.
- [ ] **9. Balance with friends.** Body types, and whether everyone picks the same perk, consumables or rewards.

## Zombies

### Barricades

*(friends)* Boarded windows that some zombies break through, on all three maps, with our own look and names. Agree which windows on each map first.

- [ ] **1. One window in the Oriente** (look at the command post and the burnt intercity). Six planks; a zombie tears one off every second or two and climbs in when none are left. A few work at once and the rest wait. Players can shoot out, and be hit if they stand right against it.
- [ ] **2. Rebuilding, and online.** Hold the use key to put planks back, about one a second, 10 each, up to a limit per round (first try 50). About half the round comes through windows, so nobody can hold the map by watching them. The host decides each plank, newcomers get the state, it survives the host leaving, and one plank never pays twice. Bumps `PROTOCOL_VERSION`.
- [ ] **3. Look, sound and the Oriente's other windows.** Planks crack, fall and are nailed back, with a warning when a window behind you is being torn open. No new lights.

Check every time: players never get out through a window (`tools/match/zones.mjs`), no zombie gets stuck outside, and every round ends.

### Start small and win ground

Start shut in a small place and pay to open the rest. The Oriente already works this way, so the code for zones exists (`zones` in `zombies/places/`). Our own layouts, never a copy of an existing map.

- [ ] **1. Agree both layouts:** start, zones, doors, prices, windows, and where guns, perks, crate and bench go. Suggested: they replace today's layouts, so there is only one to balance. First ideas:
  - **Aeroporto:** A350 cabin → jet bridge → apron → hangar. The bench and Armour Plating move out of the cabin.
  - **Ponte:** Casa Alfa's ground floor → its upper floor and the deck beside it → the middle of the bridge and the bus → Casa Bravo.
- [ ] **2. Build the Aeroporto.** Check that four players and a horde fit in the aisles.
- [ ] **3. Build the Ponte.** Leave the houses unchanged in free-for-all.
- [ ] **4. Difficulty and balance**, played alone and with friends:
  - *(friends)* Harder with more players. Today only the number of zombies grows; health, spawn delay and the limit of 24 alive don't.
  - *(friends)* Zombies arrive in groups, not one at a time.
  - Prices, early rounds, and how the AWP and M870 feel.

### New guns on the maps

- [ ] *(friends)* **A different mix on each map's walls.** All three maps sell the same seven guns, and of the eight new ones only the UMP45 is among them. The G3, SCAR-H, PP-Bizon, Negev, Kar98k and SPAS-12 come only from the loot crate, and the Five-seveN from nowhere. Keep the wall spots there are (the racks in `zombies/places/`) and swap guns, so each map has its own; agree the mix and the prices first. Put the Five-seveN in the crate (`CRATE_POOL` in `zombies/rules.js`). It doesn't have to wait for the new layouts, which can keep the mix. Check with `tools/match/money.mjs` and `zones.mjs`.

## Sound

Redo every sound, one family per step. Steps 1 to 3 (direction, mix, guns) are done; details and measurements are in the [audio plan](docs/audio-plan.md), and this list wins where they differ.

For every step, give the user two or three versions at matched loudness (`check-sound`). It must work offline and cost no speed. Keep what they already chose: the suppressed shots, no falling tone in gunshots, and low, soft zombie cries.

- [x] **4. Movement, impacts and explosions.** Footsteps, slides and landings by surface, bullet hits, near misses, glass, melee and grenades (round 154).
- [ ] **5. Zombies.** Scarier through timing: breathing you can place, footsteps for each kind, swings you hear even when they miss.
- [ ] **6. Ambience.** A quiet, varied background for each map, day and night, that never sounds like a threat.
- [ ] **7. Music, prompts and announcer.** Menu theme, rounds, crate, purchases, power-ups, kill feedback and clicks. Less repetition, and room for speech.
- [ ] **8. Final mix.** Whole matches in every mode and ten minutes of late zombies. Fix what is tiring, masked, too loud or stuck, and compare speed with before the revamp.

## Graphics and guns

More realistic, no flickering, and no slower. Keep LOW playable and enemies easy to see. Show one or two examples first, and compare speed and flicker with the version before (`tools/match/gpu.mjs`, `profile.mjs`, `cost.mjs`; `tools/world/flicker.mjs`).

- [ ] **Vehicles and cover.** The bus, trucks and army truck are still boxy.
- [ ] **Soldiers.**
- [ ] **Airport and office details.**
- [ ] *(friends)* **The 1v1 HUD without its dark patches.** They are shades at the top and in the bottom corners (`.mode-ar #hud::before` in `hud.css`), there because the text can't be read on the office's white walls. Find another way to keep it readable, such as an outline on the text or small boxes like the kill feed's, and show one example first.
- [ ] **Last pass on the M4A1, M249 and M9**, one per session. Fix only what looks plain beside the rebuilt guns (round 101). Keep the surfaces a glove touches, or refit with `fit-hand`. Soldiers' copies stay under about 1,900 triangles.

Decided against, for cost or because it wouldn't show: full-screen bloom, ambient occlusion, mirrored reflections, water caustics, rim light, and the ACES tone curve.

## Bots and multiplayer

- [ ] **Smarter bots.** Take cover to reload, check where they last saw someone, reposition, fire in bursts, and visibly miss.
- [ ] **Smoother players.** Show recoil on remote players and smooth their movement without shifting hitboxes. Check that bots react the same to hosts and guests.

## Maybe later

Not planned; only if the user asks or, for speed, when a measurement shows the need.

- **Wallbangs** through a few marked thin panels, with less damage behind them. Solid cover stays bulletproof.
- **Weapon handling:** weight, breathing, wall clearance and sprint recovery, without changing aim or fire rates.
- **Speed:** simpler shadow casters, skipping unseen zombies and idle effects, indexing nearby colliders, fewer bot sight checks. Try the airport on a weak GPU.
