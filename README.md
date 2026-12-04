# GAME STATIONS - The Lost Arcade Power

A retro arcade adventure that runs entirely in the browser (HTML + CSS + vanilla JavaScript, no build step, no libraries, no external assets except one optional Google font).

**Story:** the Arcade World has lost its power. Win a Pac-Man trial for the Arcade Key, explore **Arcade Plaza**, clear ten challenges across four districts to collect four **Power Cores**, then run the **Final Station** to restore the Arcade Core.

```
START -> PAC-MAN INTRO -> ARCADE PLAZA -> LOGIC LAB -> LUCKY LANE -> MEMORY GARDEN
      -> REFLEX FACTORY -> FINAL STATION (Sky Runner) -> FINAL VICTORY
```

| # | Challenge | District / reward |
|---|---|---|
| 1 | Pac-Man Intro (Maze Chase) | Arcade Key -> opens Arcade Plaza |
| 2-3 | Tic Tac Toe, Guess the Number | LOGIC LAB -> Logic Core |
| 4-5 | Rock Paper Scissors, Pong | LUCKY LANE -> Energy Core |
| 6-7 | Memory Cards, Simon Says | MEMORY GARDEN -> Memory Core |
| 8-9 | Whack-a-Mole, Reaction Test | REFLEX FACTORY -> Speed Core |
| 10 | Sky Runner (platformer) | FINAL STATION -> restores the Arcade Core |

The other three Maze Chase mazes are optional bonus content (the Maze Arcade building in the plaza). They never affect the campaign.

## Play

Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Deploy on GitHub Pages

1. Create a repository and push **the contents of this folder** (`index.html` at the repo root).
2. Settings -> Pages -> *Deploy from a branch* -> `main` / `(root)` -> Save.
3. The game goes live at `https://<user>.github.io/<repo>/`. All paths are relative, so sub-folder URLs work.

## Controls

| Where | Desktop | Touch |
|---|---|---|
| Arcade Plaza | Arrows / WASD to walk, Enter or Space to enter a portal | D-pad, ENTER button, or tap a portal directly |
| Pac-Man | Arrows / WASD, P / Esc = pause | D-pad (hold to keep moving) or swipe |
| Tic Tac Toe | Click, or keys 1-9 | Tap a cell |
| Guess the Number | Type + Enter | Numeric keyboard + GUESS button |
| Rock Paper Scissors | Click, or keys 1-3 | Tap a big hand |
| Pong (vertical board: you at the bottom, CPU at the top) | A/D or left/right arrows, or mouse | Drag a finger left/right |
| Memory Cards | Click cards | Tap cards |
| Simon Says | Click, or keys 1-4 | Tap the four pads |
| Whack-a-Mole | Click | Tap |
| Reaction Test | Click / Space | Tap anywhere on the panel |
| Sky Runner | Arrows/A D = run, Space/W/Up = jump, P = pause | Left / Right / JUMP buttons (can be held together) |

A sound button and an optional fullscreen button (where the browser supports it) are in every header.

## Progression, stars and saving

* `js/campaign.js` is the **only** code that reads or writes progress. Games never touch it: they call `ctx.onWin(result)` once, with `result = { stars: 1-3, best: {...} }`, and `js/app.js` hands that to the campaign.
* Challenges unlock strictly in order. A locked portal cannot be entered; a result for a locked challenge is ignored.
* Winning is all that is needed to progress. **Stars are optional** (1 star is a win) and are only ever *improved*: a worse replay never lowers stars or best scores.
* Losing only restarts that game. Completed games can be replayed in **practice mode** from the plaza.
* Save key: `gameStations.world.progress.v2` (completed challenges with stars and best score; cores, unlocked districts and completion are re-derived and checked on load). Sound preference: `gameStations.muted.v1`.
* Stored data is validated on load (wrong version, garbage, out-of-range stars, skipped stages are all rejected or trimmed to the unbroken prefix).
* The old v1 key (`gameStations.progress.v1`) is **never interpreted as new progress and is left untouched**.
* **Restart adventure** (menu / victory screen) erases v2 progress after a confirmation dialog.

### Star rules

| Challenge | 3 stars | 2 stars | 1 star (win) |
|---|---|---|---|
| Pac-Man | no life lost + under par time | one of the two | cleared |
| Tic Tac Toe | no mistakes | 1 mistake | more |
| Guess the Number | 4 guesses or fewer | 5-6 | 7 |
| Rock Paper Scissors | won in 3 rounds | 4-5 rounds | more |
| Pong | win by 4+ | win by 2-3 | win by 1 |
| Memory Cards | <=14 moves and <=60 s | <=20 moves | more |
| Simon Says | no mistakes | 1 mistake | more |
| Whack-a-Mole | 25+ hits | 20+ | 15+ |
| Reaction Test | average <=280 ms | <=380 ms | <=500 ms |
| Sky Runner | 80%+ coins and fast finish | 50%+ coins | finished |

## Project structure

```
index.html            all screens (menu, story, game/plaza, result, victory)
css/style.css         one design system; mobile portrait/landscape rules at the end
js/config.js          the campaign + districts + cores + bonus mazes (edit names/blurbs here)
js/core.js            storage, WebAudio sound, key mapping, UI toolkit
js/campaign.js        progression, stars, bests, v2 save
js/world.js           Arcade Plaza (canvas top-down world, portals, ambient animation)
js/app.js             screens, transitions, touch pads, results, victory, restart
js/games/*.js         one self-contained module per game: GS.games.<type>.create(root, ctx) -> { destroy(), pause?() }
```

Every game cleans up its listeners, timers and animation frames in `destroy()`, and reports its win exactly once.

## What was verified (and how)

Automated browser tests (headless Chromium via Playwright), all passing at delivery:

* **Desktop suite:** save validation (garbage, wrong version, skipped stages, bad stars, v1 save untouched), keyboard + mouse play of every game, sky runner finish -> final victory, bonus mazes, practice mode, a worse replay keeping stars, no console errors.
* **Phone suite (touch only, no keyboard/mouse):** the whole campaign from a fresh save to the final victory using only taps, d-pad, ENTER, finger drags and held run+jump buttons; locked portals refusing entry; losses never resetting progress; all four cores; save v2 written; refresh keeps progress; restart cancel/confirm.
* **Panels on phones:** intro / pause / retry panels are full-screen sheets on phones with a sticky button row, and the layout matrix checks that every panel button is fully visible (not cut off) at every size.
* **Layout matrix:** menu, plaza and all nine challenges at 360x640, 375x812, 390x844, 430x932, 768x1024, 1366x768 and five landscape phone/tablet sizes (640x360 to 1024x768): no horizontal overflow, no clipped or overlapping controls, touch targets >= 44 px, no text overflow. Rotating mid-game (Memory Cards, Pac-Man) keeps the game running.

## Not verified / honest limits

* **No real-device testing.** Everything above ran in emulated phone viewports in desktop Chromium. Real touch latency, iOS Safari quirks (audio unlock, address-bar resizing, the virtual keyboard pushing the Guess the Number field) and low-end performance are untested.
* **Audio** was not listened to (headless browser); the sound code runs without errors and respects the mute setting.
* **Pac-Man and Sky Runner** were beaten by automated bots; how hard they feel to a human is a judgement call. Tune `js/games/maze-levels.js` and the course in `js/games/platformer.js`.
* **Firefox, desktop Safari and real Android Chrome** were not tested. Fullscreen is optional and depends on browser support.
* The Press Start 2P font loads from Google Fonts; offline it falls back to a monospace font.
