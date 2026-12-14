# Gun sounds: more realistic, punchier (short design)

**Why:** the user finds the gun sounds too arcadey and wants them "more realistic, not too much, but somewhat more punchy".

**Goals:** every shot has a sharp crack, a short chest thump, a gritty blast, a hint of the action and an outdoor tail; each gun keeps a character of its own (M4A1 tight, MP5K light and dry, M249 heavy, AWP huge crack and long roll, M870 deep boom, Desert Eagle hard bark); suppressed guns are a muted thump with the action clacking; far shots are a dull boom with more echo; reload, bolt and pump sounds are lower, heavier metal.

**Non-goals:** the Zephyr, audio files, a simulator. **Anti-goals:** an audible falling "pew", harshness at 2-5 kHz, more overall loudness (the punch comes from contrast), hitches on firing.

**Approaches**
1. Synthesised layers prerendered into a few buffers per gun (picked by the user): no downloads or licences, easy to tune, one voice per shot, varied.
2. Free recordings: most realistic, but licences, download size, hard to match and tune.
3. Retune today's live noise and sine recipe: quick, but the same kind of sound.

**Constraints:** singleplayer works offline; same `Sfx.play('shot', …)` API; no protocol change. Claude can't listen: measure against the old sounds, and give the user a local old/new comparison page. Nothing is committed before the user approves by ear.

**Left to the builder:** the synthesis itself, variation count, levels.
