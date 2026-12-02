/* Maze Chase - the four level definitions.
 * Each maze is written as its LEFT HALF (11 columns, incl. the centre column) and mirrored to 21x15.
 *   #  wall      .  dot      o  power orb
 * Difficulty ramps through: maze layout, number of bots, bot speed, how often bots chase
 * (chaseBias), how long power orbs last, and how short the scatter breaks are. */
GS.MAZE_LEVELS = [
  { /* Level 1 - wide open, 2 slow bots */
    name: 'NEON ALLEY',
    tip: '2 bots, slow, wide open streets',
    half: [
      '###########',
      '#o.........',
      '#.###.###.#',
      '#..........',
      '###.#.#.###',
      '#...#...#..',
      '#.#.#.#.#.#',
      '#..........',
      '#.#.#.#.#.#',
      '#...#...#..',
      '###.#.#.###',
      '#..........',
      '#.###.###.#',
      '#o.........',
      '###########'
    ],
    player: [10, 7],
    ghosts: [[3, 3], [17, 3]],
    playerSpeed: 4.8, ghostSpeed: 3.2, fright: 7, scatter: 7, chase: 8, chaseBias: 0.5, releaseGap: 2.5, lives: 3,
    palette: { bg: '#070720', wall: '#0e1250', edge: '#19f9ff', dot: '#ffe9a8' }
  },
  { /* Level 2 - more walls, 3 faster bots */
    name: 'PINK PIPES',
    tip: '3 bots, faster, more walls',
    half: [
      '###########',
      '#o.........',
      '#.##.#.#.#.',
      '#.#......#.',
      '#.#.####.#.',
      '#...#....#.',
      '#.#.#.##.#.',
      '#..........',
      '#.#.#.##.#.',
      '#...#....#.',
      '#.#.####.#.',
      '#.#......#.',
      '#.##.#.#.#.',
      '#o.........',
      '###########'
    ],
    player: [10, 7],
    ghosts: [[3, 3], [17, 3], [3, 11]],
    playerSpeed: 4.8, ghostSpeed: 3.8, fright: 6, scatter: 5, chase: 12, chaseBias: 0.7, releaseGap: 2, lives: 3,
    palette: { bg: '#12041f', wall: '#2a0a45', edge: '#ff2e97', dot: '#ffd6ec' }
  },
  { /* Level 3 - narrow corridors, 4 bots */
    name: 'TOXIC TUNNELS',
    tip: '4 bots, narrow corridors, short power-ups',
    half: [
      '###########',
      '#o...#.....',
      '#.##.#.###.',
      '#....#...#.',
      '#.####.#.#.',
      '#......#...',
      '#.####.#.##',
      '#..........',
      '#.####.#.##',
      '#......#...',
      '#.####.#.#.',
      '#....#...#.',
      '#.##.#.###.',
      '#o...#.....',
      '###########'
    ],
    player: [10, 7],
    ghosts: [[3, 3], [17, 3], [3, 11], [17, 11]],
    playerSpeed: 4.8, ghostSpeed: 4.3, fright: 5, scatter: 4, chase: 15, chaseBias: 0.85, releaseGap: 1.6, lives: 3,
    palette: { bg: '#03140d', wall: '#06301f', edge: '#3dff8a', dot: '#dfffe9' }
  },
  { /* Level 4 - the hardest: 4 near-player-speed bots, almost no scatter, tiny power-ups */
    name: 'INFERNO GRID',
    tip: '4 relentless bots, brutal maze, tiny power-ups',
    half: [
      '###########',
      '#o.........',
      '#.#.##.#.##',
      '#......#...',
      '###.##.#.#.',
      '#...#......',
      '#.#.#.####.',
      '#.#........',
      '#.#.#.####.',
      '#...#......',
      '###.##.#.#.',
      '#......#...',
      '#.#.##.#.##',
      '#o.........',
      '###########'
    ],
    player: [10, 7],
    ghosts: [[3, 3], [17, 3], [3, 11], [17, 11]],
    playerSpeed: 5.0, ghostSpeed: 4.6, fright: 4, scatter: 2, chase: 20, chaseBias: 0.95, releaseGap: 1.2, lives: 4,
    palette: { bg: '#1a0503', wall: '#3a0f08', edge: '#ff6a3d', dot: '#ffe0cf' }
  }
];
