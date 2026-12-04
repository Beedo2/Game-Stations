/* GAME STATIONS - shared namespace and the single place where the campaign is defined.
 * Rename challenges, icons, districts or blurbs here; the world map, menu and campaign read from this file.
 *
 * START -> PAC-MAN INTRO -> ARCADE PLAZA -> LOGIC LAB -> LUCKY LANE -> MEMORY GARDEN
 *       -> REFLEX FACTORY -> FINAL STATION -> FINAL VICTORY
 * The 10 challenges below are unlocked strictly in this order. */
window.GS = window.GS || {};
GS.games = {};

GS.CONFIG = {
  title: 'GAME STATIONS',
  storageKey: 'gameStations.world.progress.v2',   // v2 = world campaign (10 challenges, stars, cores)
  legacyKey: 'gameStations.progress.v1',          // old 8-stage campaign: left untouched, never interpreted
  muteKey: 'gameStations.muted.v1',

  /* Districts of Arcade Plaza. Each one holds two challenges and pays one Power Core when both are won. */
  districts: [
    { id: 'logic',   name: 'LOGIC LAB',      icon: '🧠', color: '#19f9ff', tagline: 'Think it through.',
      core: { id: 'logic',  name: 'LOGIC CORE',  icon: '🧠', color: '#19f9ff' } },
    { id: 'lucky',   name: 'LUCKY LANE',     icon: '🎰', color: '#ff2e97', tagline: 'Out-play the machine.',
      core: { id: 'energy', name: 'ENERGY CORE', icon: '⚡', color: '#ff2e97' } },
    { id: 'garden',  name: 'MEMORY GARDEN',  icon: '🌿', color: '#3dff8a', tagline: 'Remember everything.',
      core: { id: 'memory', name: 'MEMORY CORE', icon: '🌿', color: '#3dff8a' } },
    { id: 'factory', name: 'REFLEX FACTORY', icon: '⚙️', color: '#ff9f1c', tagline: 'Faster than light.',
      core: { id: 'speed',  name: 'SPEED CORE',  icon: '🔥', color: '#ff9f1c' } },
    { id: 'final',   name: 'FINAL STATION',  icon: '🏁', color: '#ffd23f', tagline: 'Restore the Arcade Core.', core: null }
  ],

  /* The campaign, in exact play order. `district: null` = the introductory Pac-Man level before Arcade Plaza. */
  stages: [
    { id: 'pacman',    type: 'maze',       level: 0, district: null,      icon: '👾', name: 'Pac-Man Intro',    short: 'Maze Chase',
      blurb: 'Eat every dot, dodge the bots, win the Arcade Key.', reward: 'ARCADE KEY' },
    { id: 'tictactoe', type: 'tictactoe',  district: 'logic',   icon: '❌', name: 'Tic Tac Toe',      short: 'Tic Tac Toe',
      blurb: 'Beat the CPU. A loss or draw only restarts this board.' },
    { id: 'guess',     type: 'guess',      district: 'logic',   icon: '🔢', name: 'Guess the Number', short: 'Guess',
      blurb: 'Find the secret number in 7 guesses with hot/cold hints.' },
    { id: 'rps',       type: 'rps',        district: 'lucky',   icon: '✊', name: 'Rock Paper Scissors', short: 'RPS',
      blurb: 'First to three wins beats the machine.' },
    { id: 'pong',      type: 'pong',       district: 'lucky',   icon: '🏓', name: 'Pong',             short: 'Pong',
      blurb: 'First to five points. The ball keeps getting faster.' },
    { id: 'memory',    type: 'memory',     district: 'garden',  icon: '🃏', name: 'Memory Cards',     short: 'Memory',
      blurb: 'Match all 8 pairs. Fewer moves, more stars.' },
    { id: 'simon',     type: 'simon',      district: 'garden',  icon: '🎹', name: 'Simon Says',       short: 'Simon',
      blurb: 'Repeat the growing colour sequence for 5 rounds.' },
    { id: 'whack',     type: 'whackamole', district: 'factory', icon: '🔨', name: 'Whack-a-Mole',     short: 'Whack',
      blurb: 'Smash at least 15 bots in 30 seconds.' },
    { id: 'reaction',  type: 'reaction',   district: 'factory', icon: '⚡', name: 'Reaction Test',    short: 'Reaction',
      blurb: 'Five rounds. Average 500 ms or faster.' },
    { id: 'sky',       type: 'platformer', district: 'final',   icon: '🏃', name: 'Sky Runner',       short: 'Sky Runner',
      blurb: 'Run, jump and stomp to the finish flag to restore the Arcade Core.' }
  ],

  /* Optional extra content (never required): the other three Maze Chase mazes, played from the Maze Arcade. */
  bonus: [
    { id: 'maze-2', type: 'maze', level: 1, icon: '👾', name: 'Maze Chase - Pink Pipes',      short: 'Maze 2', blurb: '3 bots, faster, more walls.' },
    { id: 'maze-3', type: 'maze', level: 2, icon: '👾', name: 'Maze Chase - Toxic Tunnels',   short: 'Maze 3', blurb: '4 bots, narrow corridors.' },
    { id: 'maze-4', type: 'maze', level: 3, icon: '👾', name: 'Maze Chase - Inferno Grid',    short: 'Maze 4', blurb: 'The hardest maze. 4 bots, 4 lives.' }
  ]
};
