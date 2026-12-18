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

- [ ] **1. Decide the line-up.** Go through every class and its two guns with the user. Starting point: the M4A1-S becomes another rifle (an M4A4-style one, or another 5.56 rifle with its own look and numbers), the M4A1 and the pistol take the suppressor as an attachment, the USP-S becomes a plain USP. Write the decided table here, with each gun's role and numbers.
- [ ] **2. Carry players' progress over.** An id change must keep kills, skins, gold and attachments: map old ids to new on the server (`server/src/progress.js`, both stores) and in the browser (`airblops.armoury`, `airblops.attachments`), in `shared/progress.js` `GUNS`, `shared/skins.js` `SKIN_GUNS`, `shared/attachments.js` `FITS`. Server tests for the mapping.
- [ ] **3. The new rifle.** Its model (`weapons/models/`), skins table (`GUNS` in `weapons/skins.js`), mounts (`MOUNTS`), hands fitted (`fit-hand`), sound (`shot:<kind>`), world model and `Config.WEAPONS`; into `Config.CLASSES`, the bots' and the arena's gun lists.
- [ ] **4. The pistol and suppressors as attachments.** The USP without its can (its model, grip refit if it changes), the suppressor in its muzzle slot (`FITS`), and any class gun that lost a built-in suppressor balanced with it. Check `ui/attachments.mjs`, `ui/armoury.mjs`, `match/showoff.mjs`.

## Admins: everything open, off the leaderboards

An admin account (the `admin` column, `Net.admin()`) gets every class, skin (gold and diamond too) and attachment, as the dev server already does with `Net.openAll()`, but its kills, deaths and zombies runs never show on the leaderboards.

- [x] **1. Everything open for admins.** The server says so (`admin` at login and on session checks, never from the browser), and `Progress.unlocked`, `Armoury.state`/`partState`/`kills` and `ownsSkin` treat an admin as owning all. Decide whether admins still earn XP and credits (probably yes, shown but unused). Check `ui/armoury.mjs`, `ui/attachments.mjs`, `ui/progress.mjs` with an admin account on a scratch server.
- [x] **2. Off the leaderboards.** The server leaves admin accounts out of the leaderboard queries (`server/src/stats.js`, both stores), and their own records still show to themselves. Other players' kills on an admin still count for them. Server tests for both; `match/admin.mjs` still passes.

## Later
- Foregrips as attachments. Each one means refitting the support hand to that gun.
