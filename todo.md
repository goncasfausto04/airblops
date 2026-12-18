# To do: feature ideas

Planned features, not built yet. Numbers are starting points, to be tuned after playing.
One step per chat: start a new one with "do step 1 of todo.md". Tick a step once its round is recorded in `docs/history.md`.

## Progression: levels, credits, skins, attachments

Play → XP and credits → levels unlock classes; kills with a gun open its attachments and its skins → credits buy skins.

### Steps
- [x] **1. Progress.** (round 76) XP, levels, credits and kills per gun: saved on the server, shown on the start screen and the results.
- [x] **2. Class unlocks.** (round 76) Classes open by level.
- [x] **3. Skins and the Armoury.** (round 77) The six shop skins, the shop, your skin on your own gun.
- [x] **4. Attachments.** (round 78) Opened by kills with each gun, chosen per gun in the Armoury and on the class card.
- [x] **5. Mastery and showing off.** (round 79) Gold and diamond; other players see your skin, attachments and level. Skins also moved from levels to kills with each gun, and the Armoury padlocks guns no open class carries.

### Decided
- Everyone starts at level 1 with no credits. Old records give nothing.
- Bots pay 25% of what real players pay.
- Singleplayer counts: it earns progress and follows the same unlocks as multiplayer.
- Skins are cosmetic only and bought per gun, once there are enough kills with that gun (round 79; first by account level).
- Gold and diamond are earned, never sold.
- Attachments open by kills with that gun (round 78, as Call of Duty does; first built by account level), never with credits.
- **Guests:** without an account you play the two level 1 classes (Striker and Recon) and earn nothing. A copy of the game without a server has every class open.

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
| Level | Class |
|---|---|
| 1 | Striker, Recon |
| 3 | Breacher |
| 5 | Ghost |
| 7 | Marksman |
| 10 | Heavy |

### Opened by kills with a gun
| Kills | Attachment | Skin on sale (credits per gun) |
|---|---|---|
| 5 | Flash hider | |
| 10 | Red dot | Woodland (250) |
| 15 | AWP iron sights | |
| 20 | | Desert (250) |
| 25 | Suppressor | |
| 40 | Extended magazine | Arctic (400) |
| 60 | Holographic sight | Ramp: airport orange, hazard stripes (600) |
| 80 | Compensator | |
| 90 | | Azulejo: blue Lisbon tiles (1,000) |
| 110 | ACOG | |
| 120 | | Heat-blued titanium (1,500) |
| 150 + 30 headshots | | Gold (earned) |

The knife needs a third of the kills for a skin. Ten zombies count as one kill.

### Skins
- For the 8 class guns and the knife. The Zephyr and the shuriken keep their own look.
- Gold: 150 kills and 30 headshots with that gun; the knife needs 50 kills.
- Diamond: gold on all 8 class guns.
- Ten zombie kills count as one kill towards gold, and ten zombie headshots as one headshot.
- Diamond goes on any skin gun once earned, the knife too. Other players see your skin, attachments and level (`state`, protocol 11).

### Attachments
- One sight, one muzzle and one magazine per gun.
- Each has a downside, so more kills give choice rather than a better gun (the flash hider's is the slot it takes). Suppressor: quieter, less range. Extended magazine: more rounds, slower reload. ACOG: more zoom, slower to aim.
- Free-for-all only at first. Arena gives both players the same gun, and zombies has its own upgrades (Mk II).
- Every gun's own sight is iron sights (round 78); the AWP's is its scope, with iron sights and the other optics as attachments. The M4A1-S and USP-S are already suppressed.
- Later: foregrips. Each one means refitting the support hand to that gun.

### Build notes
- **Server decides:** the client reports what happened in a match (kills and headshots per gun, bots and players apart, result, time); the server works out XP, credits and unlocks, and checks prices. Prices and levels live in `shared/`, so both sides use the same table.
- **Cheating:** gameplay is client-authoritative, so a faked report can't be fully stopped. Cap kills per minute and match length. A match with `P.cheated` pays nothing (today only zombies checks it).
- **Retries:** the free Render server sleeps. Keep unsent reports in the browser and send them later, each with an id so it is never paid twice.
- **Database:** new tables next to `airblops_stats`, in both `store/postgres.js` and `store/local.js`. A purchase is one atomic operation.
- **Kills per gun:** match kills carry the gun's name, not its id, and zombies kills carry no gun at all. Step 1 has to add that.
- **Skins are material swaps:** guns share the materials in `assets/gun-materials.js`. Patterns are projected onto the gun, since its texture coordinates don't suit camo. The hands use some of the same steel materials and must be left out.
- **Design step 3 for step 4:** built guns are cached by weapon id (`weapons/index.js`, `characters/held-gun.js`). Their key is the gun and its look (`{ skin }`, round 77): attachments go in the same look object.
- **Sights:** aiming lines up through `sightY` in `Config.WEAPONS`, one per gun today; a changeable sight needs its own.

## Iron sights: refine them

Round 78 gave every gun the same simple peep and post (`peepSight`, `frontPost` in `weapons/optics.js`). They work, but they look generic and some sight pictures are crude.

### Steps
- [ ] **1. Look first.** An aimed screenshot and a hip-fire one of every gun's iron sights (M4A1, M4A1-S, MP5K, M249, AWP's attachment irons, M870, Desert Eagle, USP-S). List what is wrong for each: size, thickness, how much of the target the post covers, the rear ring's opening, the gap to the front post, parts floating off the rail.
- [ ] **2. Sight pictures per family.** Rifle (an aperture and a protected post with ears), SMG (a drum or ring rear), pistols (three-dot or a notch and post, on the slide), shotgun (a bead or a ghost ring), M249 (its own rear leaf). Each shaped with `K.shape`/`K.section`, kept plain (`userData.plain`) and in the world model too.
- [ ] **3. Line them up.** `sightY` per gun again (`Config.WEAPONS`), checked through an aimed screenshot: the post's tip on the crosshair's point. Check that the skins still leave them plain, and that the scope and other sights still sit right.

## Classes: a more real line-up

Today two pairs differ only in a built-in suppressor (M4A1 and M4A1-S, USP-S), which round 78's suppressor attachment now covers.

### Ideas (to decide before building)
- The M4A1-S becomes a different rifle, e.g. an M4A4-style rifle (or another 5.56 rifle with its own look and numbers), and the M4A1 takes the suppressor as an attachment.
- The USP-S becomes a plain USP; its suppressor becomes an attachment (the pistol's muzzle slot opens).
- Look over the rest the same way: each class's two guns should be clearly different, and each gun a real one, simplified (no copied game art or names).
- What it touches: the gun models and their grips (`fit-hand` for each new or changed grip), `Config.WEAPONS` and `Config.CLASSES`, `shared/progress.js` `GUNS` and `shared/skins.js` `SKIN_GUNS` (an id change must keep players' kills, skins and gold: map old ids to new on the server), `FITS` in `shared/attachments.js`, the sounds (`shot:<kind>`), the bots' and the arena's gun lists.

### Still open
