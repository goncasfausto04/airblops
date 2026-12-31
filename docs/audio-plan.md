# Airblops sound review and plan

## Listening test

On 29 December 2026 the user chose **C in all four rows**. A used the current sounds, B used new synthesis and C blended CC0 recordings with synthesis. These lossless mono references preserve what the user heard. The three versions in each row were matched by their loudest 400 ms. Set gameplay levels separately in the full mix.

| Selected reference | What to keep | CC0 recordings used in the test |
|---|---|---|
| [Zombie groan](audio/voice-c.flac) | A soft start, a low voice and a broken exhale. Keep the runner and sprinter cries low and occasional. | [Breviceps](https://freesound.org/people/Breviceps/sounds/445994/) and [PaulMorek](https://freesound.org/people/PaulMorek/sounds/196719/) |
| [M4A1 single](audio/rifle-c.flac) and [eight shots](audio/burst-c.flac) | A recorded crack over a fixed-pitch thump, the mechanical action and short reflections. The burst spaces shots 82 ms apart. | [_Linus_Sebastian’s M16A1](https://freesound.org/people/_Linus_Sebastian/sounds/492731/) varied over the burst |
| [Concrete footsteps](audio/walk-c.flac) | Recorded shoe contact with a separate heel, sole and scuff. Trigger each step with movement. | [FOSSarts](https://freesound.org/people/FOSSarts/sounds/740419/) |

The game uses individual takes. The four reference files above stay outside the client bundle.

## Gun sound sources

The following CC0 recordings were edited for the game on 29 December 2026. Each link goes to the uploader and licence on Freesound. Only the short edited layers in [clips](../client/src/audio/clips) ship with the game.

| Bundled WAVs | Source | Use |
|---|---|---|
| rifle1–4 | [_Linus_Sebastian, M16A1](https://freesound.org/people/_Linus_Sebastian/sounds/492731/) | Four variations from the C listening test. Each combines the same recorded shot with a different pressure wave, action, crack and short reflections. The AUG and M249 vary the speed, weight and action. |
| pistol | [vabadus, M9](https://freesound.org/people/vabadus/sounds/151065/) | A short, filtered shot under the USP, Glock 17 and MP5K. |
| sniper | [LeMudCrab, rifle](https://freesound.org/people/LeMudCrab/sounds/163460/) | The AWP and a shorter, faster Desert Eagle. |
| shotgun | [Kobrakon47, Saiga](https://freesound.org/people/Kobrakon47/sounds/569309/) | The M870 report. Its pump and hull ejection follow the animation separately. |
| dry, latch | [TampaJoey, trigger](https://freesound.org/people/TampaJoey/sounds/588733/) and [magazine](https://freesound.org/people/TampaJoey/sounds/588734/) | Short contacts mixed with the moving parts, empty trigger, feed cover and cell latch. |

The nine 32 kHz mono PCM files total 161,622 bytes and add about 131 kB to the gzipped production script. Vite embeds them so singleplayer can play the first shot offline. The Zephyr discharge, turbine and landing crackle are synthesised. Suppressed shots still use their own synthesis.

For review, run `audio/compare.mjs` from `tools/` against the previous version and try the M4A1 and MP5K bursts on headphones and laptop speakers. Compare a single AWP shot outside and in the cabin, then the M249 cover and Zephyr cell swap. The listening page matches each pair by its loudest 400 ms except the full-volume Mix rows. Check the printed levels for the actual gameplay balance.

## Movement and impact sounds

The four `step1` to `step4` WAVs in [clips](../client/src/audio/clips) come from [walk C](audio/walk-c.flac), which blends [FOSSarts’ CC0 footsteps](https://freesound.org/people/FOSSarts/sounds/740419/) with synthesis. Each holds one 320 ms shoe contact at 24 kHz. The four files total 61,616 bytes and add about 55 kB to the gzipped client. Vite embeds all four for offline play.

The player’s stride controls the timing. A landing pairs two contacts. Slides and crawls use the scuff at the end of each recording. The same surface shapes footsteps, bullet strikes and grenade bounces. The pin and throw reuse the dry and latch recordings above. Broken glass, blast pressure, debris and the other new layers are synthesised.

Dead Silence keeps its local volume multiplier and its effect on bot detection. Remote footsteps still follow the step counter and stance. The network sends no perk or sprint flag.

To compare with the sounds before round 154, run `ONLY='Steps|Movement|Impacts|Melee|Frag|Mix' node audio/compare.mjs 234edf6` from `tools/`. Try the other player crossing from left to right, then listen for the same movement during gunfire. The Mix rows keep gameplay levels. The other pairs match the loudest 400 ms.

## Next listening test

Follow [the Sound section of the to-do list](../todo.md#sound) for the order. Start with the mix on the apron and inside the A350. The wind dulls as you step inside. A hand scrapes the stairs outside, then stops. A short breath and two uneven footfalls tell you something made it into the cabin. The swing should be audible even if you dodge. Every nearby sound in this sequence belongs to an actual zombie.

## Original review · 22 December 2026

The measurements below predate round 102, which balanced blasts, grouped kill tones, spaced out cries and groans and added climb and rise cues. See [the round history](history.md) for the changes.

I traced the sound triggers and reviewed the procedural effects, spatial mix, music, night ambience and browser speech. Firefox offline renders provide measurements. I couldn't listen. Music, the changing night soundscape and speech were reviewed in code only. These are isolated samples of randomized sounds, so the numbers describe individual takes.

- **Peaks.** At full volume Kaboom alone reached 1.13 before WAV conversion. An M249 burst with two explosions reached 1.02. Full scale is 1. Audible distortion in a live match remains unconfirmed. Firefox's offline compressor starts quiet, so compare like renders and use a warm compressor for mix decisions.
- **Duration.** At 6 m both fast zombie cries peaked near 0.10 against a groan at 0.17. The first 100 ms of each cry measured about −85 dBFS RMS. Their loudest 100 ms reached −26 dBFS against −28.5 for the groan. A lower peak can still leave a voice prominent for longer.
- **Crowds.** Each runner cries for 1.2–2.4 seconds and rests for 4–9. With ten independently cycling runners in range, roughly 91% of the time at least one would be in its cry phase. This estimate uses the average durations and ignores distance and fades. Two voices can play together, groans can start 350 ms apart, and the night adds a random event every 5–14 seconds.
- **Repetition.** In the rendered kill cue, about 76% of signal energy fell between 2 and 5 kHz. A bloater chain can play that same cue once per credited kill at the same instant. This is a stronger candidate for fatigue than a rare bright pin pull.
- **Space.** One shared 1.9-second reverb serves all maps. Shots already have indoor reflections and muffling. Most other sounds use distance and stereo pan alone. A sound directly ahead and one directly behind can have identical pan.

## Design notes by family

### 1. Make room for warnings

In `audio/sfx.js` and `zombies/index.js`, trim Kaboom's overlapping bass and blast layers first. Reduce the second blast's low tail during overlapping explosions. Preserve the initial gun crack and the compressor's 10 ms attack. Group kill confirmations within a trial 100 ms window and keep every point and hitmarker. Give nearby attacks, grenade bounces and hurt feedback priority over distant deaths, debris and crate ticks when the current 90-source limit is busy.

Extend `tools/audio/compare.mjs` with Kaboom, bloater chains and a burst over glass and impacts. Run 20 randomized takes each with a warm compressor at maximum volume. Target sample peaks below 0.95 and keep single guns within 2 LUFS of the original. Check the quietest warning during the loudest sequence.

### 2. Make zombies scarier through timing

Prototype two scenes before changing the whole horde. Compare the current scene with a timing-only version and one adding physical movement at matched loudness.

- **One runner at the A350.** Trigger the unused climb and rise effects once on state entry, first replacing the six regular climb clicks with a scrape and a weight shift. Add a short inhalation before a nearby swing and play the swipe even on a miss. Keep damage feedback tied to contact. Use the existing mirrored attack, rise and climb flags for co-op guests. Guard against duplicate sounds on snapshots and joining mid-action.
- **A crowd at the bridge bus.** Try one prominent cry followed by 2–4 seconds free of background cries. Allow an immediate short warning for a new close threat. Limit footfalls to the nearest one or two moving threats. Stagger groans and suppress distant random screams and gunfire during attacks. Keep real attacks audible throughout.
- **Identify by movement.** Give walkers a dragging sole, runners an uneven double step, sprinters a quick breath catch and bloaters a wet intake before their existing gurgle. Vary death timing and let the nearest body fall dominate a chain. Keep the distinctive wet burst. Retain the current low cry pitches, soft onset and 3 kHz cutoff. Avoid rapid flutter and sudden full-volume starts.

Test solo, host and guest on both maps. Check that the player can locate the approach, recognize a fast threat and hear a missed attack. Compare ten-minute late rounds for fatigue. Check pause, resume, death and leaving for stuck voices.

### 3. Give each place a sound

Start with the apron-to-cabin transition. Reuse the shot space checks for a few nearby important sources, cache room changes and fade between spaces. Keep one shared reverb and vary early reflections, treble and send level. Measure frame cost before expanding.

| Place | Quiet background | Physical cue |
|---|---|---|
| Bridge | Wind across cables, occasional stressed steel | Short metallic reflections under vehicles and in the bus |
| Airport | Distant ground equipment outside, soft ventilation inside | Tight cabin reflections and softened exterior events |
| Office | Faint HVAC with quiet gaps | Duller carpet steps, sharper stairs and softened sounds through floors |

Keep daytime backgrounds low enough for competitive footsteps. At night, let the drone and wind recede occasionally. Reserve distant bells for the bridge and use cooling metal at the airport. Keep the low-health heartbeat distinct from the downed pulse. Avoid fake nearby threats.

### 4. Polish combat and movement

| Family | First change to test |
|---|---|
| Guns and Zephyr | Start with the selected M4A1 sound. Keep approved suppressors, near/far takes and Zephyr's electrical identity. Compare sustained SMG and M249 bursts for repeated tails. Check sniper, shotgun, rifles and pistols indoors and outside. |
| Handling | Give pistol, rifle and belt-fed reloads different mass and latch sounds at existing animation events. Retain bolt, slide release, pump and shell timing. Soften repeated dry clicks and vary switch cloth and casing bounce by surface. |
| Movement | Build on concrete, wood, glass, metal and fabric. Vary heel/toe spacing with pace. Carry material into slides and keep jump, crawl and landing proportional to effort. Verify the intended quiet-class advantage for remote listeners before changing balance. |
| Impacts and projectiles | Keep the first strike clear. Thin repeated metal rings, ricochets and glass showers. Check near-miss whiz consistency for bot and human fire. Give grenade throws their own cloth release in place of the knife slash. Vary bounces by surface. Keep knife inspection, strikes and shuriken distinct. |
| Player feedback | Shorten the brightest headshot and kill tails if grouping alone is insufficient. Preserve separate hit, headshot, kill and hurt meanings. Check streaks and jet passes over combat. |

### 5. Reduce repeated prompts

- Give round start, end and game over different short endings. Keep revive clear during the heartbeat. Let the crate mechanism carry the spin, thinning early 60 ms ticks. Keep ready and departure distinct. Use physical latches for doors, purchases, perks and upgrades. Keep denial short.
- Give pickup spawn, Max Ammo, Insta-Kill, Double Points and Kaboom one recognizable accent each. Leave room for speech. Cancel delayed announcements on exit and check mute again before speaking. Keep banners when browser speech is unavailable.
- Keep the menu theme and music toggle. Try a sparser repeat after the first cycle. Check results transitions, UI clicks and arena countdown separately. Offer ambience and announcer controls under master volume. Check that reverb follows fades and mute too.

## Listening decision

Use the same camera path, enemies and timing for each comparison. Test headphones and laptop speakers at a fixed comfortable level. Keep the version that makes the first approach easier to place and the tenth wave less tiring. If a cue still grates, adjust its gap and level first. Keep synthesis offline and benchmark busy scenes before adding more voices.
