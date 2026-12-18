# To do: feature ideas

Planned features, not built yet. Numbers are starting points, to be tuned after playing.
One step per chat: start a new one with "do step 1 of the iron sights in todo.md". Tick a step once its round is recorded in `docs/history.md`.

Done: progression (levels, credits, class unlocks, skins, attachments, gold and diamond, rounds 76–79). Its rules are in `shared/progress.js`, `shared/skins.js` and `shared/attachments.js`; the story in `docs/history.md`.

## Iron sights: refine them

Round 78 gave every gun the same simple peep and post (`peepSight`, `frontPost` in `weapons/optics.js`). They work, but they look generic and some sight pictures are crude.

- [x] **1. Look first.** An aimed and a hip-fire screenshot of every gun's iron sights (M4A1, M4A1-S, MP5K, M249, the AWP's attachment irons, M870, Desert Eagle, USP-S). List what is wrong with each: size, thickness, how much of the target the post covers, the rear ring's opening, the gap to the front post, parts floating off the rail.
- [x] **2. Sight pictures per family.** Rifle (an aperture and a protected post with ears), SMG (a drum or ring rear), pistols (three dots, or a notch and post, on the slide), shotgun (a bead or a ghost ring), M249 (its own rear leaf). Each shaped with `K.shape`/`K.section`, kept plain (`userData.plain`), and in the world model too.
- [x] **3. Line them up.** `sightY` per gun again (`Config.WEAPONS`), checked through an aimed screenshot: the post's tip on the crosshair's point. Check that skins still leave them plain and that the scope and other sights still sit right.

## Classes: a more real line-up

Today two guns differ from others only by a built-in suppressor (the M4A1-S next to the M4A1, the USP-S), which round 78's suppressor attachment now covers. Each class's guns should be clearly different, each a real gun, simplified (no copied game art or names).

- [x] **1. Decide the line-up.** Decided with the user (the table below).
- [x] **2. Carry players' progress over.** `m4a1s` merges into `m4a1` (the M4A1-S is gone, not renamed): kills added together, a skin owned on either is owned, gold and diamond kept if earned on either, the equipped skin and attachment picks of the M4A1 win (the M4A1-S's only where the M4A1 had none). `usps` becomes `usp` (a plain rename). `aug` and `glock` start at zero. On the server (`server/src/progress.js`, both stores) and in the browser (`airblops.armoury`, `airblops.attachments`), in `shared/progress.js` `GUNS`, `shared/skins.js` `SKIN_GUNS`, `shared/attachments.js` `FITS`. Server tests for the merge and the rename.
- [x] **3. The AUG.** Its model (`weapons/models/`: a bullpup, the magazine behind the grip, a short rail on top carrying the irons, a vertical grip), skins table (`GUNS` in `weapons/skins.js`), mounts (`MOUNTS`), hands fitted (`fit-hand`), sound (`shot:<kind>`), world model and `Config.WEAPONS`; into `Config.CLASSES` (Beluga Ghost carries the M4A1 meanwhile), the bots' and the arena's gun lists, `GUNS`, `SKIN_GUNS` and `FITS`. Zombies: the two wall racks the M4A1-S had (1500, `zombies/places/`) and its crate weight (2) and reserve (7 mags) are free for it. Decide whether it joins `MASTERY_GUNS`: diamond earned before must stay (round 82 kept it through the merge only).
- [ ] **4. The USP and suppressors as attachments.** The USP without its can (its model, grip refit if it changes), the suppressor in its muzzle slot (`FITS`), `suppressed` gone from both guns' configs. Check `ui/attachments.mjs`, `ui/armoury.mjs`, `match/showoff.mjs`.
- [ ] **5. The Glock.** A Glock 17-style 9mm: model (polymer frame, squared slide, the pistol irons of round 80), skins, mounts, hands fitted, its own lighter `shot:` sound, world model, `Config.WEAPONS`; into the Rusher and Sniper classes, the bots' and the arena's lists.

### The line-up

| Class | Role | Primary | Secondary |
|---|---|---|---|
| A320 Striker | Rifleman | M4A1 | USP |
| A350 Marksman | Sniper | AWP | Glock 17 |
| A220 Recon | Rusher | MP5K | Glock 17 |
| A380 Heavy | Gunner | M249 | Desert Eagle |
| A330 Breacher | Entry | M870 | Desert Eagle |
| Beluga Ghost | Infiltrator | AUG | USP |

Any gun can take the suppressor (25 kills with it); no gun has one built in.

### The new and changed guns (starting numbers, tuned after playing)

| Gun (id) | Category | Role | Damage (min) | Range m | Rate s | Mag (ext.) | Reload s | Spread hip / ADS / move | Recoil kick / side | ADS s | Move | Bars dmg/rate/range/mob |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AUG (`aug`) | Bullpup rifle | Accurate, low recoil, slow reload | 31 (23) | 22–50 | 0.088 | 30 (42) | 2.3 / 2.8 | 0.032 / 0.0012 / 0.030 | 0.0085 / 0.0040 | 0.22 | 0.96 | 60 / 72 / 74 / 70 |
| USP (`usp`, was `usps`) | Pistol | All-round sidearm | 34 (26) | 17–42 | 0.14 | 12 (18) | 1.55 / 1.85 | 0.018 / 0.0022 / 0.014 | 0.018 / 0.006 | 0.13 | 1.06 | 54 / 56 / 58 / 92 |
| Glock 17 (`glock`) | Light pistol | Fast, many rounds, weak | 26 (18) | 12–30 | 0.11 | 17 (33) | 1.4 / 1.7 | 0.020 / 0.0028 / 0.012 | 0.014 / 0.006 | 0.12 | 1.08 | 44 / 70 / 40 / 96 |

The others keep today's numbers. The AUG's head multiplier is 1.8, the USP's 2.1 and the Glock's 2.0. The USP's range is the USP-S's without the suppressor's ×0.8 and ×0.9. The AUG takes iron, red dot, holo and ACOG plus the muzzle devices. The USP and the Glock take iron and red dot plus the muzzle devices.

## Admins: everything open, off the leaderboards

An admin account (the `admin` column, `Net.admin()`) gets every class, skin (gold and diamond too) and attachment, as the dev server already does with `Net.openAll()`, but its kills, deaths and zombies runs never show on the leaderboards.

- [x] **1. Everything open for admins.** The server says so (`admin` at login and on session checks, never from the browser), and `Progress.unlocked`, `Armoury.state`/`partState`/`kills` and `ownsSkin` treat an admin as owning all. Decide whether admins still earn XP and credits (probably yes, shown but unused). Check `ui/armoury.mjs`, `ui/attachments.mjs`, `ui/progress.mjs` with an admin account on a scratch server.
- [x] **2. Off the leaderboards.** The server leaves admin accounts out of the leaderboard queries (`server/src/stats.js`, both stores), and their own records still show to themselves. Other players' kills on an admin still count for them. Server tests for both; `match/admin.mjs` still passes.

## Later
- Foregrips as attachments. Each one means refitting the support hand to that gun.
