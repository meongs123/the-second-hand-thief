# THE SECOND HAND THIEF — Freeze 7.2s or 2 Differences Melt at 8.0s: 108 Differences · 36 Phase-Only · 12 Scenes

**Some differences exist only at one second.**

A spot-the-difference game played against time itself. Two near-identical
pictures run on a 12-second phase loop. In every scene the thief — the hooded
figure climbing the hero machine, glove on the red second hand — has made
**9 edits** to the right-hand picture, and **3 of them are phase-only**: they
exist only inside a short window of the loop, ghost-outlined in the left
picture so you can see what the other second holds. Scrub the phase, freeze
the second before it melts, and mark all 9 before the clock runs out.

## The numbers (all verifiable in the generator)

- **12 scenes × 9 differences = 108 differences** per campaign
- **36 phase-only** (3 per scene), **18 orbit**, **18 colour**,
  **12 missing**, **12 added**, **12 swapped** — 6 mutation kinds
- **144 phase-states** = 12 scenes × 12 seconds of phase
- Phase windows live at least 2.5s of every 12s loop; scrubbing is always
  allowed — freeze is a luxury, scrub is a right

Run `node tools/verify.mjs` to check every number above against the code.

## How to play

- **Click either picture** to mark a difference. Gold rings appear on both.
  A phase-only difference can only be marked while it exists — watch the
  existence windows painted on the scrubber and the `MELTS AT` readout.
- **Drag the phase scrubber** (or `◀ ▶` / `A` `D`, Shift for 1s steps) to
  travel through the 12-second loop. Ghost outlines show what another
  second holds; opposing ghost-trail arrows betray orbit differences.
- **`F` freeze** — stops the phase while energy lasts (it drains, then
  refills). **`H` hint** — lights the quadrant hiding a difference, −150.
  **`L` twin loupe** — corner insets magnify both pictures at the same spot, in sync.
- Wrong clicks cost **−3s**. Chained finds build a combo up to **x5**;
  catching a phase difference in its last second pays **+100**.
- `C` codex (all 12 scenes + mutation catalogue) · `1`–`9`, `0`, `-`, `=`
  jump scenes · `P` pause · `R` restart · `Enter` next scene / retry.
- Clear all 12 scenes for the campaign audit: final score, grade, and the
  per-mutation ledger that sums to 108.

Scenes: The Orrery Observatory, The Puppet Theatre, The Sunken Submarine,
The Clockwork Kitchen, The Comet Garden, The Gear Library, The Floating
Market, The Balloon Workshop, The Tide Station, The Glass Greenhouse,
The Bell Tower, The Cloud Dock.

## Architecture

Static files, no build step, no network, no external assets — open
`game/index.html` in desktop Chrome, or `node serve.ts` and visit
<http://localhost:8080>. Everything is procedural Canvas2D: one shared
painter library (multi-part objects, three-value shading, rim light, contact
shadows, procedural texture on every large surface) driven by twelve palette
themes. Panels render to 2× offscreen canvases and blit down for supersampled
edges; the twin loupe re-blits a magnified region of each panel.

- `game/src/config.js` — layout, mutation kinds, the 12 scene themes
- `game/src/world.js` — seeded generator (mulberry32; never `Math.random`),
  phase windows, run state, scoring
- `game/src/render.js` — backdrop/painter library, panels, HUD, codex, audit
- `game/src/shots.js` — deterministic `?shot=1..4&seed=N` staging frames
- `game/src/main.js` — loop, pointer/keyboard input, WebAudio bleeps
- `main.ts` — hands the entry in (copies `game/` + `screenshots/` to
  `/output`, writes `dossier.json` via the vendored make.fun library)
- `tools/verify.mjs` — headless check that the campaign numbers close

Screenshots are real renders of the game staged with `?shot=1..4&seed=20`
(see `shots.json`): 1 decision (orrery, 3/9, frozen at 07.2s), 2 consequence
(puppet theatre, hint quadrant lit), 3 scale (codex grid of all 12 scenes),
4 payoff (slim campaign audit card, final score and per-mutation ledger).

## License

MIT — see `LICENSE`. All art, names and code are original and procedural.

[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/meongs123/the-second-hand-thief/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/meongs123/the-second-hand-thief/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
