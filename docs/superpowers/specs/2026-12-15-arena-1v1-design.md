# Arena 1v1: a duel in an office on the 5th floor

Design agreed with the user on 2026-12-15 (their change to the proposal: both players always get the same, random gun).

**Why:** quick duels with friends; singleplayer is the practice for them.

**What the user decided:** a small map; rounds, first to 10; singleplayer and multiplayer; a bot only in singleplayer, never
online; an open-plan office in Airbus colours, on the 5th floor (ground floor = 0); both players get the same gun, at random.

**Approaches**
1. *A round module of its own (`match/arena.js`) beside free-for-all and zombies (chosen).* Online, one of the two clients runs
   the rounds, as one client already runs the bots and the horde. The server still only relays.
2. Rounds inside the free-for-all code: less new code, but every free-for-all rule (respawn, streaks, shared bots) would need
   exceptions, in the mode people play most.
3. Rounds run by the server: the fairest referee, but it would be the first game logic there, and hits are decided by the clients anyway.

**Rules**
- A 3 s countdown (look around, no moving or shooting), then one life each, 90 s at most, then 3 s with the score.
- The gun is drawn from M4A1, M4A1-S, MP5K, M249, AWP, M870, Desert Eagle and USP-S; none comes back until all eight were played.
- No classes: 100 health, the same speed, the gun, the bayonet and one frag. No healing in a round, no streak rewards.
- Time up: whoever has more health takes the round. The same health, or both dead: nobody scores.
- Opposite ends, swapped every round. Broken glass is whole again every round.
- First to 10 rounds wins the match.
- Online: exactly two on a server ("Full" for a third). You wait in the office until someone comes. If the opponent is gone for
  5 s you win; if it was your own connection, the match ends without a winner. Kills count in the records, as in free-for-all.

**Map:** "Escritório", about 30 x 20 m, only for this mode. Glazed meeting room in the middle (its panes break), desk pods, lockers,
kitchen, print corner, the lifts with a big 5. Navy, white and light blue, aircraft models, plain lettering (no traced logo). The
outer windows don't break. Lisbon's roofs and streets 20 m below.

**Changed after trying it (round 68):** the map is now 48 x 32 m on two levels (galleries, a bridge, four stairs), with much more cover;
the bot goes upstairs after you.

**Limits:** no new lights, no existing game's map copied, free-for-all and zombies unchanged. Not in this round: leaderboards for duels,
spectators, choosing the number of rounds.
