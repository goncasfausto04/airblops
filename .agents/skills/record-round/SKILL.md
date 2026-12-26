---
name: record-round
description: Use when the user has approved a finished piece of work on Airblops (a feature, fix or tweak): records the round in docs/history.md, updates the CLAUDE.md files it touched, and commits in the house style. Not before their yes.
---

# Record a round

Each user request is a round. The order is: do the work, check it (`verify`), show the user what changed and what was checked, and wait. **Only after their yes** do the steps below. If they ask for changes instead, make them first: the round is recorded once, as it ended up.

## 1. The history entry
- Don't read `docs/history.md` whole (over 240 KB). Find the end with `grep -n "Round [0-9]*\.\|^## Verified" docs/history.md | tail -3` and read only the last entry, for its shape. The new entry is the next list number, "**Round N.**" with N one more than the last round (the list number runs one ahead of the round: round 46 is item 47).
- Insert it just before `\n## Verified, by round\n`. Shape:
  - First line: what the user asked, in their terms (quote a phrase when it carries the intent: "horrid and stupidly loud").
  - `-` bullets: what changed and why, naming the files, functions and numbers a later reader needs (old → new values when tuning).
  - New or changed harnesses.
  - `Checked:` what was actually run and what it showed (harness results with numbers, screenshots looked at, `npm run check` counts). Say what was not checked, and any flaky run.
- Write for someone reworking the area in a year: why matters more than what.

## 2. The shared guides
Edit and stage the real `CLAUDE.md` files. Each `AGENTS.md` links to its sibling `CLAUDE.md`.
- Root `CLAUDE.md`: bump "rounds 1 to N" in "Where things are written down". Add a rule here only if it applies everywhere.
- Area files (`client/src/<area>/CLAUDE.md`, `server/`, `tools/`): add or change the rule a future change must follow (what to do and a short why). Keep stories and dates in the history; a rule may name its round.
- `tools/README.md`: a line for any new harness; update lines whose behaviour changed.
- `todo.md`: tick the step the round did (drop the section once all its steps are done). `problems.txt`: delete what the round fixed, add what it found but didn't fix.
- Patch notes: if players would notice the change, add it to `client/src/app/patch-notes-data.js` (rules in `client/src/app/CLAUDE.md`), in the commit for the work. Plain words, what changed for them, no file names.
- If the user decided something durable about how to work, also save it to memory.

## 3. Commits
- One commit for the work (code, tools) and one for the record (`docs/history.md`, CLAUDE.md files), e.g. "Record round 46: …". Split the work only if it was really two pieces.
- Subject: imperative, under about 72 characters, saying what changed for the game ("Fix the pistol sprint pose", never "fix" or "update").
- Blank line, then a short body: why, and the main changes as `-` bullets when there are several.
- End with the `Co-Authored-By` line the session's attribution reminder gives.
- Never commit `tools/out/`, scratch files or secrets (`DATABASE_URL`). Check `git status --short` first, and that no debug code is left (`grep -n "__skip\|debugger" ` on the diff).
- Don't push: the user pushes.

## 4. Tell the user
- That it is committed and ready to push, and anything still unchecked (a sound you couldn't hear, a deploy you didn't make). Don't repeat the summary they already approved.
- Which services redeploy on push: Vercel for `client/`, `shared/`, `vercel.json`; Render for `server/`, `shared/`, `render.yaml`. A `PROTOCOL_VERSION` bump needs both before joins work again.
- If the next request is a different piece of work, suggest `/clear` first: the history and the area files hold what it needs, and a long conversation is read again at every step.
