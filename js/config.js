/* GAME STATIONS - shared namespace and the single place where the campaign is defined.
 * Rename stages, icons or blurbs here; nothing else needs to change. */
window.GS = window.GS || {};
GS.games = {};

GS.CONFIG = {
  title: 'GAME STATIONS',
  storageKey: 'gameStations.progress.v1',
  muteKey: 'gameStations.muted.v1',

  /* The adventure, in exact play order. `type` selects the module in GS.games.
   * kind 'level'   = a maze-chase level (unlocks the next station)
   * kind 'station' = a mini-game (must be won to unlock the next maze level) */
  stages: [
    { id: 'maze-1',    type: 'maze',      level: 0, kind: 'level',   icon: '👾', name: 'Maze Chase',      sub: 'Level 1',       blurb: 'Eat every dot and dodge the glitch bots.' },
    { id: 'tictactoe', type: 'tictactoe',           kind: 'station', icon: '❌', name: 'Tic Tac Toe',     sub: 'Station 1',     blurb: 'Beat the CPU. A loss or draw only restarts this station.' },
    { id: 'maze-2',    type: 'maze',      level: 1, kind: 'level',   icon: '👾', name: 'Maze Chase',      sub: 'Level 2',       blurb: 'A tighter maze, three bots and faster chasers.' },
    { id: 'guess',     type: 'guess',               kind: 'station', icon: '🔢', name: 'Guess the Number', sub: 'Station 2',    blurb: 'Crack the secret number using the hot/cold hints.' },
    { id: 'maze-3',    type: 'maze',      level: 2, kind: 'level',   icon: '👾', name: 'Maze Chase',      sub: 'Level 3',       blurb: 'Four bots, narrow corridors and shorter power-ups.' },
    { id: 'memory',    type: 'memory',              kind: 'station', icon: '🃏', name: 'Memory Cards',    sub: 'Station 3',     blurb: 'Match every pair. Watch your moves and your time.' },
    { id: 'maze-4',    type: 'maze',      level: 3, kind: 'level',   icon: '👾', name: 'Maze Chase',      sub: 'Level 4 - HARDEST', blurb: 'Relentless bots, brutal maze, barely any power-up time.' },
    { id: 'platformer', type: 'platformer',         kind: 'station', icon: '🏃', name: 'Sky Runner',      sub: 'Final Station', blurb: 'Run, jump and stomp your way to the finish flag.' }
  ]
};
