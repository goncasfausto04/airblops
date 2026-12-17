# To do: feature ideas

Planned features, not built yet. Numbers are starting points, to be tuned after playing.
One step per chat: start a new one with "do step 1 of todo.md". Tick a step once its round is recorded in `docs/history.md`.

## Progression: levels, credits, skins, attachments

Play → XP and credits → levels unlock classes, attachments and the right to buy skins → credits buy skins.

### Steps
- [ ] **1. Progress.** XP, levels, credits and kills per gun: saved on the server, shown on the start screen and the results.
- [ ] **2. Class unlocks.** Classes open by level.
- [ ] **3. Skins and the Armoury.** The six shop skins, the shop, your skin on your own gun.
- [ ] **4. Attachments.** Unlocked by level, chosen per gun in the Armoury, balanced by testing.
- [ ] **5. Mastery and showing off.** Gold and diamond; other players see your skin, attachments and level.

### Decided
- Everyone starts at level 1 with no credits. Old records give nothing.
- Bots pay 25% of what real players pay.
- Singleplayer counts: it earns progress and follows the same unlocks as multiplayer.
- Skins are cosmetic only and bought per gun.
- Gold and diamond are earned, never sold.
- Attachments unlock by account level, never with credits. Once unlocked, one is available on every gun it fits (unlock the ACOG once, have it everywhere).

### Earning
| | Real players | Bots |
|---|---|---|
| Free-for-all kill | 100 XP | 25 XP |
| Headshot, extra | 25 | 5 |
| Free-for-all match finished | 200 | 50 |
| Free-for-all match won, extra | 300 | 75 |
| Arena round won | 75 | 20 |
| Arena match won | 300 | 75 |

- The finish and win bonuses use the bots' column when no real player was in the match.
- Zombies: 10 XP a kill and 100 a round (about 2,500 for a run to round 10). Not cut to 25%.
- Credits: 1 for every 10 XP, plus 100 for each level gained.
- 50 levels. Going from level n to the next takes 800 + 100 × n XP: 11,700 in total to reach level 10, 161,700 to reach level 50.
- At about 15 kills a match, that is 6 to 7 matches to level 10 against real players, about 26 against bots.

### Unlocks by level
| Level | Class | Attachment | Skin on sale (credits per gun) |
|---|---|---|---|
| 1 | Striker, Recon | | |
| 2 | | | Woodland, Desert (250 each) |
| 3 | Breacher | | |
| 4 | | Red dot | |
| 5 | Ghost | | Arctic (400) |
| 7 | Marksman | | |
| 8 | | Suppressor | |
| 10 | Heavy | | Ramp: airport orange, hazard stripes (600) |
| 12 | | Extended magazine | |
| 16 | | Holographic sight | |
| 20 | | | Azulejo: blue Lisbon tiles (1,000) |
| 22 | | ACOG | |
| 30 | | | Heat-blued titanium (1,500) |

### Skins
- For the 8 class guns and the knife. The Zephyr and the shuriken keep their own look.
- Gold: 150 kills and 30 headshots with that gun; the knife needs 50 kills.
- Diamond: gold on all 8 class guns.
- Ten zombie kills count as one kill towards gold, and ten zombie headshots as one headshot.

### Attachments
- One sight, one muzzle and one magazine per gun.
- Each has a downside, so a high level gives choice rather than a better gun. Suppressor: quieter, less range. Extended magazine: more rounds, slower reload. ACOG: more zoom, slower to aim.
- Free-for-all only at first. Arena gives both players the same gun, and zombies has its own upgrades (Mk II).
- What the guns have now stays as their default: holo on the M4A1 and M249, red dot on the M4A1-S and MP5K, scope on the AWP, iron sights on the M870, Desert Eagle and USP-S. The M4A1-S and USP-S are already suppressed.
- Later: foregrips. Each one means refitting the support hand to that gun.

### Build notes
- **Server decides:** the client reports what happened in a match (kills and headshots per gun, bots and players apart, result, time); the server works out XP, credits and unlocks, and checks prices. Prices and levels live in `shared/`, so both sides use the same table.
- **Cheating:** gameplay is client-authoritative, so a faked report can't be fully stopped. Cap kills per minute and match length. A match with `P.cheated` pays nothing (today only zombies checks it).
- **Retries:** the free Render server sleeps. Keep unsent reports in the browser and send them later, each with an id so it is never paid twice.
- **Database:** new tables next to `airblops_stats`, in both `store/postgres.js` and `store/local.js`. A purchase is one atomic operation.
- **Kills per gun:** match kills carry the gun's name, not its id, and zombies kills carry no gun at all. Step 1 has to add that.
- **Skins are material swaps:** guns share the materials in `assets/gun-materials.js`. Patterns are projected onto the gun, since its texture coordinates don't suit camo. The hands use some of the same steel materials and must be left out.
- **Design step 3 for step 4:** built guns are cached by weapon id (`weapons/index.js`, `characters/held-gun.js`). Make that key cover skin and attachments from the start.
- **Sights:** aiming lines up through `sightY` in `Config.WEAPONS`, one per gun today; a changeable sight needs its own.
- **Step 5 changes the protocol:** `state` gains the skin and attachments, so `PROTOCOL_VERSION` goes up and Vercel and Render are both redeployed.

### Still open
- **Guests:** progress needs an account. Proposal: without one you play the two level 1 classes and earn nothing. That takes four classes away from anyone playing without an account today. The alternative is to keep guest progress in the browser only.
- **Which sights fit which guns:** proposal: rifles, MP5K, M249 and M870 take all three; the pistols take only the red dot; the AWP keeps its scope.
