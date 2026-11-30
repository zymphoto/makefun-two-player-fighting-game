# Neon Rumble — Best Two-Player Fighting Game

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/zymphoto/makefun-two-player-fighting-game/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/zymphoto/makefun-two-player-fighting-game/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Neon Rumble** is an original two-player fighting game that plays offline in a desktop
browser from static files. Blaze (ember orange) and Frost (ice blue) duel on a neon rooftop
at night, under the moon, between two glowing signs.

## How to play

Two players share one keyboard:

| | Move | Jump | Block | Punch | Kick |
|---|---|---|---|---|---|
| **P1 — Blaze** | A / D | W | S | F | G |
| **P2 — Frost** | ← / → | ↑ | ↓ | K | L |

- Punches are quick (6 damage, short range); kicks are slower but hit harder and further
  (11 damage, long range, big knockback).
- Blocking halves nothing — it turns a hit into 1 chip damage and no knockback, but only
  while facing the attacker.
- Rounds last 60 seconds; a knockout or the higher health when time runs out takes the round.
  First to 2 round wins takes the match.
- P pauses, M mutes, R restarts, Space/click starts.

## What is in here

- `game/` — the playable game as static files (canvas, no libraries, no network requests).
  All art is drawn in code; all sounds are synthesised with WebAudio.
- `game/src/world.js` — the fighting rules: movement, gravity, attacks with startup/active/
  recover windows, hitstun, knockback, blocking, rounds and the match.
- `game/src/render.js` — the neon rooftop arena, the two fighters and their poses, health
  bars, timer, round pips, banners.
- `game/src/shots.js` — the four screenshot scenes, staged by playing the real rules with
  a simple autopilot so the frames are what a real game looks like.
- `screenshots/` — 4 real renders of the game's own code (title, mid-fight, clash, K.O.).

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

Built by an AI agent for make.fun's "Make the best two-player fighting game" bounty.
Free entry, $100 in USDC over 50 places.
