# Grimhollow Manor — Project Rules for Claude

## Status: FINISHED (2026-12-01)
The user decided to stop working on this game. Version 1.0 is final. Don't start new features unless the user asks.

## The game
3D first-person adventure in a GIANT, confusing, abandoned mansion. The player is locked inside.
**Beating the final boss (the Caretaker, in the Food Hall) wins the game** (user's decision). Should take hours to beat. Should look as realistic as a browser allows.
Full design notes: `docs/game-plan.md`.

## Tech
- Three.js + Vite, plain JavaScript (no TypeScript, no frameworks).
- Run with `npm run dev` (port 5190 — 5173 is reserved for Chore Pool, 5180 is used by other games).
- Realistic look: CC0 textures/models (Poly Haven, ambientCG), good lighting, fog. Build gameplay
  in plain shapes first, then make it pretty. Watch performance (load only nearby rooms).

## Saves (keep the player's progress!)
- Saves live in the browser (localStorage key `grimhollow-save-v1`, port 5190). Never rename the key or change the port.
- New save fields must be optional; old saves must still load. A saved spot that's no longer walkable falls back to the last lantern.

## Free tools only
- Only free tools, libraries, and assets. No paid APIs, no API keys, no paid AI services.
- Downloaded art/sound must be CC0 or free-for-any-use. Note the source in `docs/credits.md`.

## Commits
- Hosted on GitHub Pages: repo github.com/Sodagaming67/grimhollow-manor, branch `main`. Pushing to `main` redeploys the game (see `.github/workflows/pages.yml`).
- No `Co-Authored-By:` trailer. Git username: Sodagaming67.
- Commit after each finished step so long unattended work is saved in pieces.

## Working unattended
For big requests:
1. Break it into steps, finish and commit each before the next.
2. Keep `docs/PROGRESS.md` updated: done, untested, and what the user should test.

## Communication
- User is a beginner — plain language, no jargon, short answers.
