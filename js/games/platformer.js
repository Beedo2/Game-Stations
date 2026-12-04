/* GAME STATIONS - Final Station: Sky Runner (2D platformer).
 * Run, jump, stomp crawlers, dodge spikes and pits, reach the finish flag.
 * 3 lives with two checkpoints. Losing all lives only restarts this station. */
(function () {
  'use strict';
  const GS = window.GS;

  const TS = 32, VW = 640, VH = 352, COLS = 150, ROWS = 11, GR = 9;   // GR = row of the ground surface
  const GRAV = 1800, MAXFALL = 900, RUN = 210, ACC = 1700, AIR_ACC = 1100, JUMP = 640;
  const PW = 22, PH = 30;

  /* ---------- level data (built from readable lists; jumps are <= 3 tiles wide / <= 3 tiles high) ---------- */
  function buildLevel() {
    const grid = [];
    for (let r = 0; r < ROWS; r++) grid.push(new Array(COLS).fill(0));

    // ground spans [from, to) - everything between is a pit
    [[0, 24], [27, 46], [49, 63], [73, 101], [104, 131], [134, 150]].forEach(([a, b]) => {
      for (let c = a; c < b; c++) { grid[9][c] = 1; grid[10][c] = 1; }
    });
    // floating brick platforms [col, row, length]
    [[36, 5, 4], [64, 7, 2], [67, 6, 2], [70, 7, 2], [112, 5, 4]].forEach(([c, r, n]) => {
      for (let i = 0; i < n; i++) grid[r][c + i] = 3;
    });
    // brick pillars / stairs [col, height]
    [[33, 2], [78, 1], [79, 2], [80, 3], [81, 3], [82, 3], [83, 2], [84, 1], [118, 2],
     [135, 1], [136, 2], [137, 3], [138, 4], [139, 4]].forEach(([c, h]) => {
      for (let i = 1; i <= h; i++) grid[GR - i][c] = 3;
    });
    for (let r = 0; r < ROWS; r++) grid[r][COLS - 1] = 1;   // end wall

    const hazards = [];   // spikes
    [54, 55, 95, 96, 125, 126].forEach((c) => hazards.push({ x: c * TS + 3, y: 8 * TS + 14, w: TS - 6, h: 18, col: c }));

    const enemies = [18, 38, 42, 58, 88, 92, 110, 115, 120].map((c) => ({
      sx: c * TS + 3, x: c * TS + 3, y: GR * TS - 22, w: 26, h: 22, dir: -1, alive: true, squash: 0
    }));

    const coins = [];
    [[10, 7], [11, 6], [12, 7], [24, 7], [25, 6], [26, 7], [36, 4], [37, 4], [38, 4], [39, 4],
     [46, 7], [47, 6], [48, 7], [64, 6], [65, 6], [67, 5], [68, 5], [70, 6], [71, 6],
     [80, 5], [81, 5], [82, 5], [101, 7], [102, 6], [103, 7], [112, 4], [113, 4], [114, 4], [115, 4],
     [131, 7], [132, 6], [133, 7]].forEach(([c, r]) => coins.push({ x: c * TS + 16, y: r * TS + 16, got: false }));

    return { grid, hazards, enemies, coins, checkpoints: [73, 104], flag: { x: 144 * TS, y: 4 * TS, w: 24, h: 5 * TS } };
  }

  function create(root, ctx) {
    const L = buildLevel();
    const grid = L.grid;
    const solidAt = (c, r) => {
      if (c < 0 || c >= COLS) return true;
      if (r < 0 || r >= ROWS) return false;
      return grid[r][c] === 1 || grid[r][c] === 3;
    };

    /* ---------- DOM ---------- */
    const wrap = GS.ui.el('div', 'game-wrap');
    wrap.innerHTML =
      '<div class="gs-hud">' +
        '<div class="hud-item">SKY RUNNER</div>' +
        '<div class="hud-item">LIVES <b data-lives class="hearts"></b></div>' +
        '<div class="hud-item">COINS <b data-coins>0</b>/' + L.coins.length + '</div>' +
        '<button class="btn small" type="button" data-pause>⏸ PAUSE</button>' +
      '</div>' +
      '<div class="canvas-box" style="--ratio:' + (VW / VH).toFixed(4) + '">' +
        '<canvas width="' + VW + '" height="' + VH + '"></canvas>' +
      '</div>';
    root.appendChild(wrap);
    const box = wrap.querySelector('.canvas-box');
    const canvas = wrap.querySelector('canvas');
    const g = canvas.getContext('2d');
    const hudLives = wrap.querySelector('[data-lives]');
    const hudCoins = wrap.querySelector('[data-coins]');
    const pauseBtn = wrap.querySelector('[data-pause]');

    /* ---------- state ---------- */
    let playT = 0, p, cam, lives, coinCount, checkpoint, state = 'idle';   // idle | play | dying | won | over
    let paused = false, destroyed = false, finished = false, t = 0, dieT = 0;
    const keys = { left: false, right: false, jump: false };
    let jumpBuf = 0, coyote = 0, jumpCut = false, invuln = 0, pops = [];
    let pauseOverlay = null;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function spawn() {
      p = { x: checkpoint.x, y: checkpoint.y, w: PW, h: PH, vx: 0, vy: 0, onGround: false, face: 1 };
      cam = Math.max(0, Math.min(COLS * TS - VW, p.x - VW / 2));
      jumpBuf = 0; coyote = 0; invuln = 1.2;
    }
    function resetAll() {
      L.enemies.forEach((e) => { e.alive = true; e.squash = 0; e.dir = -1; e.x = e.sx; });
      L.coins.forEach((c) => { c.got = false; });
      lives = 3; coinCount = 0; pops = []; playT = 0;
      checkpoint = { x: 2 * TS, y: GR * TS - PH, col: 0 };
      spawn();
    }

    /* ---------- physics ---------- */
    function overlapsSolid() {
      const c0 = Math.floor(p.x / TS), c1 = Math.floor((p.x + p.w - 0.001) / TS);
      const r0 = Math.floor(p.y / TS), r1 = Math.floor((p.y + p.h - 0.001) / TS);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solidAt(c, r)) return { c, r };
      return null;
    }

    function updatePlayer(dt) {
      const dirIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dirIn) p.face = dirIn;
      const acc = p.onGround ? ACC : AIR_ACC;
      const target = dirIn * RUN;
      if (p.vx < target) p.vx = Math.min(target, p.vx + acc * dt);
      else if (p.vx > target) p.vx = Math.max(target, p.vx - acc * dt);

      // jumping: buffer + coyote time + variable height
      jumpBuf = Math.max(0, jumpBuf - dt);
      coyote = p.onGround ? 0.1 : Math.max(0, coyote - dt);
      if (jumpBuf > 0 && coyote > 0) {
        p.vy = -JUMP; jumpBuf = 0; coyote = 0; p.onGround = false; jumpCut = false;
        GS.audio.play('jump');
      }
      if (!keys.jump && p.vy < -220 && !jumpCut) { p.vy *= 0.5; jumpCut = true; }

      p.vy = Math.min(MAXFALL, p.vy + GRAV * dt);

      // X axis
      p.x += p.vx * dt;
      let hit = overlapsSolid();
      if (hit) {
        if (p.vx > 0) p.x = hit.c * TS - p.w; else if (p.vx < 0) p.x = (hit.c + 1) * TS;
        p.vx = 0;
      }
      if (p.x < 0) { p.x = 0; p.vx = 0; }

      // Y axis
      p.y += p.vy * dt;
      p.onGround = false;
      hit = overlapsSolid();
      if (hit) {
        if (p.vy > 0) { p.y = hit.r * TS - p.h; p.onGround = true; }
        else if (p.vy < 0) { p.y = (hit.r + 1) * TS; }
        p.vy = 0;
      }
    }

    function hurt() {
      if (state !== 'play' || invuln > 0) return;
      state = 'dying'; dieT = 0.9;
      p.vy = -420; p.vx = 0;
      GS.audio.play('die');
    }

    function updateEnemies(dt) {
      L.enemies.forEach((e) => {
        if (!e.alive) { e.squash += dt; return; }
        e.x += e.dir * 55 * dt;
        const frontX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
        const midR = Math.floor((e.y + e.h / 2) / TS);
        const footR = Math.floor((e.y + e.h + 2) / TS);
        const col = Math.floor(frontX / TS);
        if (solidAt(col, midR) || !solidAt(col, footR)) {
          e.dir = -e.dir;
          e.x += e.dir * 55 * dt * 2;
        }
      });
    }

    function checkInteractions() {
      // coins
      L.coins.forEach((c) => {
        if (!c.got && Math.abs(p.x + p.w / 2 - c.x) < 18 && Math.abs(p.y + p.h / 2 - c.y) < 20) {
          c.got = true; coinCount++; GS.audio.play('coin');
          pops.push({ x: c.x, y: c.y, text: '+1', t: 0 });
        }
      });
      // spikes
      for (const h of L.hazards) {
        if (p.x + p.w > h.x && p.x < h.x + h.w && p.y + p.h > h.y && p.y < h.y + h.h) { hurt(); return; }
      }
      // enemies: stomp from above, otherwise hurt
      for (const e of L.enemies) {
        if (!e.alive) continue;
        if (p.x + p.w > e.x && p.x < e.x + e.w && p.y + p.h > e.y && p.y < e.y + e.h) {
          if (p.vy > 60 && (p.y + p.h) - e.y < 18) {
            e.alive = false; e.squash = 0;
            p.vy = -430; jumpCut = true;
            GS.audio.play('stomp');
            pops.push({ x: e.x + e.w / 2, y: e.y, text: 'STOMP', t: 0 });
          } else { hurt(); return; }
        }
      }
      // checkpoints
      L.checkpoints.forEach((col) => {
        if (checkpoint.col < col && p.x > col * TS) {
          checkpoint = { x: (col + 1) * TS, y: GR * TS - PH, col };
          pops.push({ x: p.x + 10, y: p.y - 10, text: 'CHECKPOINT', t: 0 });
          GS.audio.play('hot');
        }
      });
      // fell into a pit
      if (p.y > VH + 70) { invuln = 0; hurt(); return; }
      // finish flag
      const f = L.flag;
      if (p.x + p.w > f.x && p.x < f.x + f.w && p.y + p.h > f.y) win();
    }

    function win() {
      if (state === 'won') return;
      state = 'won';
      p.vx = 0;
      GS.audio.play('win');
      const n = L.coins.length, frac = coinCount / n;
      const stars = 1 + (frac >= 0.5 ? 1 : 0) + (frac >= 0.8 && playT <= 150 ? 1 : 0);
      later(() => {
        if (finished) return; finished = true;
        ctx.onWin({
          stars,
          best: { label: 'COINS', value: coinCount, text: coinCount + '/' + n + ' coins' },
          summary: coinCount + '/' + n + ' coins - ' + GS.fmtTime(playT) + ' - ' + (3 - lives) + ' ' + (3 - lives === 1 ? 'life' : 'lives') + ' lost'
        });
      }, 1900);
    }

    function gameOver() {
      state = 'over';
      GS.audio.play('lose');
      GS.ui.overlay(box, {
        title: 'OUT OF LIVES',
        text: 'Sky Runner restarts from the beginning. Everything you already unlocked stays unlocked.',
        tone: 'bad',
        buttons: [{ label: '↺ TRY AGAIN', onClick: () => { resetAll(); state = 'play'; paused = false; } },
                  { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      });
    }

    function update(dt) {
      if (state === 'dying') {
        dieT -= dt;
        p.vy = Math.min(MAXFALL, p.vy + GRAV * dt); p.y += p.vy * dt;
        if (dieT <= 0) {
          lives--;
          if (lives <= 0) gameOver(); else { spawn(); state = 'play'; }
        }
        return;
      }
      if (state === 'over' || state === 'idle') return;
      if (state === 'play') {
        updatePlayer(dt);
        updateEnemies(dt);
        if (invuln > 0) invuln -= dt;
        checkInteractions();
      } else if (state === 'won') {
        // victory hop
        p.vy = Math.min(MAXFALL, p.vy + GRAV * dt);
        if (p.onGround) { p.vy = -320; }
        p.y += p.vy * dt;
        p.onGround = false;
        const hit = overlapsSolid();
        if (hit && p.vy > 0) { p.y = hit.r * TS - p.h; p.vy = 0; p.onGround = true; }
      }
      const want = Math.max(0, Math.min(COLS * TS - VW, p.x + p.w / 2 - VW / 2 + p.face * 30));
      cam += (want - cam) * Math.min(1, dt * 7);
      pops.forEach((o) => { o.t += dt; });
      pops = pops.filter((o) => o.t < 1);
    }

    /* ---------- pause ---------- */
    function pause() {
      if (paused || destroyed || state !== 'play') return;
      paused = true;
      keys.left = keys.right = keys.jump = false;
      pauseOverlay = GS.ui.overlay(box, {
        title: 'PAUSED',
        controls: [['← → / A D', 'Run'], ['Space / ↑ / W', 'Jump'], ['P / Esc', 'Pause / Resume']],
        buttons: [{ label: '▶ RESUME', onClick: () => { pauseOverlay = null; paused = false; } },
                  { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      });
    }
    function togglePause() {
      if (paused) { if (pauseOverlay) pauseOverlay.close(); pauseOverlay = null; paused = false; }
      else pause();
    }

    /* ---------- input ---------- */
    function onKeyDown(e) {
      if (GS.isTyping(e)) return;
      const a = GS.keyAction(e);
      if (!a) return;
      if (a === 'jump' && e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (a === 'pause') { if (state === 'play' || paused) togglePause(); return; }
      if (a === 'left') keys.left = true;
      else if (a === 'right') keys.right = true;
      else if (a === 'up' || a === 'jump') {
        if (!e.repeat && state === 'play' && !paused) jumpBuf = 0.12;
        keys.jump = true;
      }
    }
    function onKeyUp(e) {
      const a = GS.keyAction(e);
      if (a === 'left') keys.left = false;
      else if (a === 'right') keys.right = false;
      else if (a === 'up' || a === 'jump') keys.jump = false;
    }
    function onBlur() { keys.left = keys.right = keys.jump = false; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    pauseBtn.addEventListener('click', () => { pauseBtn.blur(); togglePause(); });

    /* ---------- rendering ---------- */
    function makeLayer(w, h, drawFn) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      drawFn(c.getContext('2d'), w, h);
      return c;
    }
    const mountains = makeLayer(800, 160, (x, w, h) => {
      x.fillStyle = '#2b1760';
      x.beginPath(); x.moveTo(0, h);
      for (let i = 0; i <= 8; i++) { x.lineTo(i * 100, h - 50 - ((i * 37) % 5) * 18 - (i % 2) * 24); x.lineTo(i * 100 + 50, h - 20 - ((i * 53) % 3) * 12); }
      x.lineTo(w, h); x.fill();
    });
    const hills = makeLayer(640, 110, (x, w, h) => {
      x.fillStyle = '#3d2386';
      x.beginPath(); x.moveTo(0, h);
      for (let i = 0; i <= 640; i += 8) x.lineTo(i, h - 30 - Math.sin(i / 70) * 18 - Math.sin(i / 23) * 6);
      x.lineTo(w, h); x.fill();
    });
    const stars = [];
    for (let i = 0; i < 50; i++) stars.push({ x: (i * 97) % 640, y: (i * 53) % 190, s: 1 + (i % 3 === 0 ? 1 : 0) });

    function drawBackground() {
      const sky = g.createLinearGradient(0, 0, 0, VH);
      sky.addColorStop(0, '#0f0a38'); sky.addColorStop(0.55, '#5a2a8a'); sky.addColorStop(1, '#ff7ab6');
      g.fillStyle = sky; g.fillRect(0, 0, VW, VH);
      g.fillStyle = '#fff';
      stars.forEach((s, i) => {
        g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i);
        g.fillRect(((s.x - cam * 0.05) % 640 + 640) % 640, s.y, s.s, s.s);
      });
      g.globalAlpha = 1;
      // sun
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(470 - cam * 0.04, 215, 46, 0, 7); g.fill();
      g.fillStyle = '#ff9f1c'; g.fillRect(420 - cam * 0.04, 232, 100, 4); g.fillRect(420 - cam * 0.04, 244, 100, 6);
      const mo = -((cam * 0.2) % 800);
      g.drawImage(mountains, mo, VH - 160 - 40); g.drawImage(mountains, mo + 800, VH - 160 - 40);
      const ho = -((cam * 0.45) % 640);
      g.drawImage(hills, ho, VH - 110 - 10); g.drawImage(hills, ho + 640, VH - 110 - 10);
      g.drawImage(hills, ho + 1280, VH - 110 - 10);
    }

    function drawTile(c, r, v) {
      const x = c * TS - cam, y = r * TS;
      if (v === 1) {
        g.fillStyle = r === GR ? '#8b5a2b' : '#6e4421'; g.fillRect(x, y, TS, TS);
        g.fillStyle = r === GR ? '#a8703a' : '#82502a';
        g.fillRect(x + 4, y + 12, 6, 4); g.fillRect(x + 18, y + 20, 8, 4); g.fillRect(x + 8, y + 24, 5, 3);
        if (r === GR) {
          g.fillStyle = '#3dd16f'; g.fillRect(x, y, TS, 9);
          g.fillStyle = '#2aa653'; for (let i = 0; i < TS; i += 8) g.fillRect(x + i + 2, y + 9, 4, 3);
          g.fillStyle = '#7dffa8'; g.fillRect(x, y, TS, 2);
        }
      } else if (v === 3) {
        g.fillStyle = '#d9822b'; g.fillRect(x, y, TS, TS);
        g.fillStyle = '#8a4a12';
        g.fillRect(x, y + 15, TS, 2); g.fillRect(x + 15, y, 2, 15); g.fillRect(x + 7, y + 17, 2, 15); g.fillRect(x + 23, y + 17, 2, 15);
        g.fillStyle = '#ffb35c'; g.fillRect(x, y, TS, 2); g.fillRect(x, y, 2, 15);
        g.fillStyle = '#5c3008'; g.fillRect(x, y + TS - 2, TS, 2);
      }
    }

    function drawPlayer() {
      if (invuln > 0 && state === 'play' && Math.floor(t * 14) % 2 === 0) return;
      const x = Math.round(p.x - cam), y = Math.round(p.y);
      g.save();
      g.translate(x + p.w / 2, y); g.scale(p.face, 1); g.translate(-p.w / 2, 0);
      const run = Math.abs(p.vx) > 20 && p.onGround;
      const f = run ? Math.floor(t * 12) % 2 : 0;
      // antenna
      g.fillStyle = '#e8f6ff'; g.fillRect(10, 0, 2, 5);
      g.fillStyle = '#ff3b6b'; g.fillRect(9, -3, 4, 4);
      // head
      g.fillStyle = '#c9d7ff'; g.fillRect(3, 5, 16, 11);
      g.fillStyle = '#19f9ff'; g.fillRect(8, 8, 10, 5);
      g.fillStyle = '#0b0a1f'; g.fillRect(14, 9, 2, 3);
      // body
      g.fillStyle = '#3d7bff'; g.fillRect(4, 16, 14, 9);
      g.fillStyle = '#ffd23f'; g.fillRect(9, 19, 4, 3);
      // arms
      g.fillStyle = '#c9d7ff'; g.fillRect(p.onGround ? 1 : 0, p.onGround ? 17 : 14, 3, 6); g.fillRect(18, p.onGround ? 17 : 14, 3, 6);
      // legs
      g.fillStyle = '#1d3f9e';
      if (!p.onGround) { g.fillRect(4, 25, 5, 5); g.fillRect(13, 24, 5, 5); }
      else if (run) { g.fillRect(f ? 3 : 6, 25, 5, 5); g.fillRect(f ? 14 : 11, 25, 5, 5); }
      else { g.fillRect(5, 25, 5, 5); g.fillRect(12, 25, 5, 5); }
      g.restore();
    }

    function drawEnemy(e) {
      const x = Math.round(e.x - cam), y = Math.round(e.y);
      if (x < -40 || x > VW + 40) return;
      if (!e.alive) {
        if (e.squash > 0.35) return;
        g.fillStyle = '#8f3fd1'; g.fillRect(x, y + e.h - 6, e.w, 6);
        return;
      }
      const f = Math.floor(t * 6) % 2;
      g.fillStyle = '#a24cf0';
      g.fillRect(x + 2, y + 2, e.w - 4, e.h - 8);
      g.fillRect(x + 5, y, e.w - 10, 3);
      g.fillStyle = '#7b2fc0'; g.fillRect(x + 2, y + e.h - 8, e.w - 4, 3);
      g.fillStyle = '#4a1a78';
      g.fillRect(x + (f ? 0 : 3), y + e.h - 5, 7, 5); g.fillRect(x + e.w - 7 - (f ? 0 : 3), y + e.h - 5, 7, 5);
      g.fillStyle = '#fff'; g.fillRect(x + 5, y + 6, 6, 6); g.fillRect(x + e.w - 11, y + 6, 6, 6);
      g.fillStyle = '#0b0a1f'; g.fillRect(x + 7 + (e.dir > 0 ? 2 : 0), y + 8, 3, 4); g.fillRect(x + e.w - 9 + (e.dir > 0 ? 2 : 0), y + 8, 3, 4);
      g.fillRect(x + 4, y + 4, 8, 2); g.fillRect(x + e.w - 12, y + 4, 8, 2);
    }

    function draw() {
      drawBackground();
      const c0 = Math.max(0, Math.floor(cam / TS)), c1 = Math.min(COLS - 1, c0 + Math.ceil(VW / TS) + 1);
      for (let r = 0; r < ROWS; r++) for (let c = c0; c <= c1; c++) if (grid[r][c]) drawTile(c, r, grid[r][c]);
      // spikes
      g.fillStyle = '#e6ecff';
      L.hazards.forEach((h) => {
        const x = h.x - 3 - cam;
        if (x < -TS || x > VW) return;
        g.beginPath(); g.moveTo(x + 1, 9 * TS); g.lineTo(x + TS / 2, 8 * TS + 8); g.lineTo(x + TS - 1, 9 * TS); g.closePath(); g.fill();
        g.fillStyle = '#8c96c8'; g.beginPath(); g.moveTo(x + TS / 2, 8 * TS + 8); g.lineTo(x + TS - 1, 9 * TS); g.lineTo(x + TS / 2, 9 * TS); g.closePath(); g.fill();
        g.fillStyle = '#e6ecff';
      });
      // checkpoints (small flags on the ground)
      L.checkpoints.forEach((col) => {
        const x = col * TS + 8 - cam;
        if (x < -20 || x > VW + 20) return;
        const on = checkpoint.col >= col;
        g.fillStyle = '#ccd'; g.fillRect(x, 6 * TS + 8, 3, 3 * TS - 8);
        g.fillStyle = on ? '#3dff8a' : '#7b7fa8'; g.fillRect(x + 3, 6 * TS + 8, 16, 11);
      });
      // coins
      L.coins.forEach((c) => {
        if (c.got) return;
        const x = c.x - cam;
        if (x < -20 || x > VW + 20) return;
        const w = Math.abs(Math.cos(t * 4 + c.x * 0.1)) * 7 + 2;
        g.fillStyle = '#ffd23f'; g.fillRect(x - w, c.y - 8, w * 2, 16);
        g.fillStyle = '#fff2a8'; g.fillRect(x - w + 1, c.y - 6, Math.max(1, w / 2), 8);
      });
      // finish flag
      const fx = L.flag.x - cam;
      g.fillStyle = '#e6ecff'; g.fillRect(fx + 10, L.flag.y, 4, L.flag.h);
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(fx + 12, L.flag.y - 3, 5, 0, 7); g.fill();
      g.fillStyle = '#ff2e97';
      const wave = Math.sin(t * 5) * 3;
      g.beginPath(); g.moveTo(fx + 14, L.flag.y + 4); g.lineTo(fx + 44, L.flag.y + 14 + wave); g.lineTo(fx + 14, L.flag.y + 26); g.closePath(); g.fill();
      // enemies, player
      L.enemies.forEach(drawEnemy);
      drawPlayer();
      // pop-up texts
      g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.fillStyle = '#fff';
      pops.forEach((o) => { g.globalAlpha = 1 - o.t; g.fillText(o.text, o.x - cam, o.y - o.t * 30); });
      g.globalAlpha = 1;
      if (state === 'won') {
        g.font = 'bold 22px "Press Start 2P", monospace';
        g.fillStyle = '#ffd23f'; g.shadowColor = '#000'; g.shadowBlur = 6;
        g.fillText('COURSE CLEAR!', VW / 2, 90);
        g.shadowBlur = 0;
      }
      // HUD
      const hearts = '♥'.repeat(Math.max(lives, 0));
      if (hudLives.textContent !== hearts) hudLives.textContent = hearts;
      hudCoins.textContent = coinCount;
    }

    /* ---------- loop ---------- */
    let raf = 0, last = 0;
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, (ts - last) / 1000 || 0);
      last = ts;
      if (!paused) { t += dt; if (state === 'play') playT += dt; update(dt); }
      draw();
    }
    resetAll();
    raf = requestAnimationFrame(frame);

    GS.ui.intro(box, {
      title: 'FINAL STATION: SKY RUNNER',
      text: 'Reach the <b>pink finish flag</b> to carry the four Power Cores into the Arcade Core and restore the Arcade World!<br>Stomp crawlers from above, avoid spikes and pits. 3 lives and checkpoints.<br><small>★ finish · ★ 50% coins · ★ 80% coins in under 2:30</small>',
      controls: [
        ['← → / A D', 'Run'],
        ['Space / ↑ / W', 'Jump (hold for higher)'],
        ['Touch buttons', 'Run and jump at the same time on phones'],
        ['P / Esc', 'Pause']
      ],
      button: '▶ START',
      onStart: () => { GS.audio.unlockContext(); state = 'play'; invuln = 0.6; }
    });

    return {
      pause,
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        wrap.remove();
      }
    };
  }

  GS.games.platformer = { create };
})();
