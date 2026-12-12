---
name: record-round
description: Use after finishing any piece of work on Airblops (a feature, fix or tweak the user asked for), before telling the user it's done: records the round in docs/history.md, updates the CLAUDE.md files it touched, and commits in the house style.
---

# Record a round

Each user request is a round. When the work is done and checked:

## 1. The history entry
- Open `docs/history.md` and find the last numbered entry before `## Verified, by round`. The new entry is the next list number, "**Round N.**" with N one more than the last round (the list number runs one ahead of the round: round 46 is item 47).
- Insert it just before `\n## Verified, by round\n`. Shape:
  - First line: what the user asked, in their terms (quote a phrase when it carries the intent: "horrid and stupidly loud").
  - `-` bullets: what changed and why, naming the files, functions and numbers a later reader needs (old → new values when tuning).
  - New or changed harnesses.
  - `Checked:` what was actually run and what it showed (harness results with numbers, screenshots looked at, `npm run check` counts, `build:single`). Say what was not checked, and any flaky run.
- Write for someone reworking the area in a year: why matters more than what.

## 2. The CLAUDE.md files
- Root `CLAUDE.md`: bump "rounds 1 to N" in "Where things are written down". Add a rule here only if it applies everywhere.
- Area files (`client/src/<area>/CLAUDE.md`, `server/`, `tools/`): add or change the rule a future change must follow (what to do and a short why). Keep stories and dates in the history; a rule may name its round.
- `tools/README.md`: a line for any new harness; update lines whose behaviour changed.
- If the user decided something durable about how to work, also save it to memory.

## 3. Commits
- One commit for the work (code, tools) and one for the record (`docs/history.md`, CLAUDE.md files), e.g. "Record round 46: …". Split the work only if it was really two pieces.
- Subject: imperative, under about 72 characters, saying what changed for the game ("Fix the pistol sprint pose", never "fix" or "update").
- Blank line, then a short body: why, and the main changes as `-` bullets when there are several.
- End with the `Co-Authored-By` line the session's attribution reminder gives.
- Never commit `tools/out/`, scratch files or secrets (the team password, `DATABASE_URL`). Check `git status --short` first, and that no debug code is left (`grep -n "__skip\|debugger" ` on the diff).
- Don't push: the user pushes.

## 4. Tell the user
- What changed for them, what was checked and how, and what wasn't (a sound you couldn't hear, a deploy you didn't make).
- Which services redeploy on push: Vercel for `client/`, `shared/`, `vercel.json`; Render for `server/`, `shared/`, `render.yaml`. A `PROTOCOL_VERSION` bump needs both before joins work again.
