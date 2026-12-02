# GAME STATIONS

A retro arcade adventure that runs entirely in the browser (HTML + CSS + vanilla JavaScript, no build step, no dependencies).

Clear Maze Chase levels to unlock mini-game stations. Win every station to finish the adventure.

```
Start → Maze Chase 1 → Tic Tac Toe → Maze Chase 2 → Guess the Number
      → Maze Chase 3 → Memory Cards → Maze Chase 4 → Sky Runner (platformer) → VICTORY
```

## Play locally

Just open `index.html` in a browser. (Or run `python3 -m http.server` in this folder and visit http://localhost:8000.)

## Publish on GitHub Pages

1. Create a repository and push **the contents of this folder** (so `index.html` is at the repo root).
2. In the repo go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. After a minute the game is live at `https://<your-user>.github.io/<repo>/`.

All paths are relative, so it works from a sub-folder URL. The only external request is the *Press Start 2P* Google font; if it is blocked the game falls back to a monospace font and still works.

## Controls

| Game | Controls |
|---|---|
| Maze Chase | Arrow keys / WASD to move, **P** or **Esc** to pause. Phones: swipe on the maze or use the on-screen pad. |
| Tic Tac Toe | Click / tap a cell, or press **1-9** (top-left = 1). |
| Guess the Number | Type a number (1-100) and press **Enter**. 7 guesses per round, hot/cold hints. |
| Memory Cards | Click / tap cards (or Tab + Enter). Moves and timer are tracked. |
| Sky Runner | **← →** / A D to run, **Space / ↑ / W** to jump (hold for higher), **P** / **Esc** to pause. Phones: on-screen pad. |

## How progression works

* `js/campaign.js` is the only module that knows about saved progress. It stores one number, `step` (how many stages are cleared, 0-8), in `localStorage` under `gameStations.progress.v1`.
* Stage `i` is **done** if `i < step`, **current** if `i === step`, **locked** if `i > step`. Only the current stage can be completed, so skipping is impossible. Corrupted or out-of-range saves are clamped safely.
* Games never touch progress. They only call `ctx.onWin()`; `js/app.js` then advances the campaign and shows the unlock screen.
* Losing a game (game over, CPU wins, out of guesses, out of lives) only restarts that game. Progress is never reduced.
* Cleared stages can be replayed from the menu as **practice**; this never changes progress.
* **Restart Adventure** (menu) erases progress after a confirmation dialog.

## Difficulty ramp (Maze Chase)

| Level | Maze | Bots | Bot speed | Chase aggression | Power-up time | Lives |
|---|---|---|---|---|---|---|
| 1 Neon Alley | open | 2 | 3.2 | 50% | 7 s | 3 |
| 2 Pink Pipes | more walls | 3 | 3.8 | 70% | 6 s | 3 |
| 3 Toxic Tunnels | narrow corridors | 4 | 4.3 | 85% | 5 s | 3 |
| 4 Inferno Grid | brutal | 4 | 4.6 (player 5.0) | 95% | 4 s | 4 |

## Project structure

```
index.html            page + screens
css/style.css         all styling (one retro palette, shared buttons/panels)
js/config.js          the campaign definition (order, names, icons) - edit here to rename/reorder text
js/core.js            storage, chiptune sound (WebAudio), UI toolkit
js/campaign.js        progression + localStorage (the only code that reads/writes progress)
js/app.js             screens, transitions, unlock notices, touch pad, victory
js/games/             one self-contained module per game (maze, tictactoe, guess, memory, platformer)
```

Every game module exposes `GS.games.<type>.create(root, ctx)` and returns `{ destroy(), pause?() }`, so adding a new station is one new file plus one entry in `config.js`.
