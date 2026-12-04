/* GAME STATIONS - Maze Chase (the main game, 4 levels).
 * Hero "Zip" eats every dot while four kinds of glitch bots hunt him. Power orbs let Zip zap bots.
 * This module knows nothing about campaign progress: it calls ctx.onWin() when the maze is cleared. */
(function () {
  'use strict';
  const GS = window.GS;

  const TS = 32, COLS = 21, ROWS = 15, W = COLS * TS, H = ROWS * TS;
  const ZERO = { x: 0, y: 0 };
  const DIRS = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };
  const DLIST = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
  const CORNERS = [[1, 1], [19, 1], [1, 13], [19, 13]];
  const BOT_COLORS = ['#ff3b6b', '#ff9f1c', '#c77dff', '#3dff8a'];

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function create(root, ctx) {
    const lv = GS.MAZE_LEVELS[ctx.stage.level];
    const grid = lv.half.map((h) => (h + h.slice(0, 10).split('').reverse().join('')).split(''));
    const isWall = (c, r) => r < 0 || r >= ROWS || c < 0 || c >= COLS || grid[r][c] === '#';

    /* ---------- DOM ---------- */
    const wrap = GS.ui.el('div', 'game-wrap');
    wrap.innerHTML =
      '<div class="gs-hud">' +
        '<div class="hud-item">' + lv.name + '</div>' +
        '<div class="hud-item">SCORE <b data-score>0</b></div>' +
        '<div class="hud-item">LIVES <b data-lives class="hearts"></b></div>' +
        '<div class="hud-item">DOTS <b data-dots>0</b></div>' +
        '<button class="btn small" type="button" data-pause>⏸ PAUSE</button>' +
      '</div>' +
      '<div class="canvas-box" style="--ratio:' + (W / H).toFixed(4) + '">' +
        '<canvas width="' + W + '" height="' + H + '"></canvas>' +
      '</div>';
    root.appendChild(wrap);
    const box = wrap.querySelector('.canvas-box');
    const canvas = wrap.querySelector('canvas');
    const g = canvas.getContext('2d');
    const hud = {
      score: wrap.querySelector('[data-score]'),
      lives: wrap.querySelector('[data-lives]'),
      dots: wrap.querySelector('[data-dots]'),
      pause: wrap.querySelector('[data-pause]')
    };

    /* ---------- state ---------- */
    let food, dotsLeft, score, lives, playT = 0, livesLost = 0;
    const PAR = [100, 110, 125, 150][ctx.stage.level] || 120;   // seconds for the 3rd star
    let state = 'idle';          // idle | ready | play | dying | won | over
    let paused = false, destroyed = false, finished = false;
    let readyT = 0, dieT = 0, frightT = 0, modeT = 0, mode = 'scatter', chain = 0, t = 0;
    let player, bots;
    let pops = [];
    let pauseOverlay = null, endOverlay = null;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function newPlayer() {
      return { x: lv.player[0], y: lv.player[1], dir: ZERO, want: null, moving: false };
    }
    function newBots() {
      return lv.ghosts.map((p, i) => ({
        i, sx: p[0], sy: p[1], x: p[0], y: p[1], dir: ZERO,
        state: 'wait', release: (i + 1) * lv.releaseGap * 0.6, fright: false
      }));
    }
    function resetPositions() {
      player = newPlayer();
      bots = newBots();
      frightT = 0; chain = 0;
      mode = 'scatter'; modeT = lv.scatter;
    }
    function resetLevel() {
      food = grid.map((row) => row.map((ch) => (ch === '.' ? 1 : ch === 'o' ? 2 : 0)));
      food[lv.player[1]][lv.player[0]] = 0;
      lv.ghosts.forEach((p) => { food[p[1]][p[0]] = 0; });
      dotsLeft = 0;
      food.forEach((row) => row.forEach((v) => { if (v) dotsLeft++; }));
      score = 0; lives = lv.lives; pops = []; playT = 0; livesLost = 0;
      resetPositions();
    }

    /* ---------- movement (tile-based, smooth) ---------- */
    function stepEntity(e, dist, choose) {
      let guard = 0;
      while (dist > 1e-9 && guard++ < 8) {
        const cx = Math.round(e.x), cy = Math.round(e.y);
        const aligned = Math.abs(e.x - cx) < 1e-6 && Math.abs(e.y - cy) < 1e-6;
        if (aligned) {
          e.x = cx; e.y = cy;
          choose(e, cx, cy);
          if (e.dir.x === 0 && e.dir.y === 0) return;
          if (isWall(cx + e.dir.x, cy + e.dir.y)) { e.dir = ZERO; return; }
        }
        let dTo;
        if (aligned) dTo = 1;
        else if (e.dir.x !== 0) dTo = Math.abs((e.dir.x > 0 ? Math.ceil(e.x) : Math.floor(e.x)) - e.x);
        else dTo = Math.abs((e.dir.y > 0 ? Math.ceil(e.y) : Math.floor(e.y)) - e.y);
        const s = Math.min(dist, dTo);
        e.x += e.dir.x * s; e.y += e.dir.y * s;
        dist -= s;
        const rx = Math.round(e.x), ry = Math.round(e.y);
        if (Math.abs(e.x - rx) < 1e-6) e.x = rx;
        if (Math.abs(e.y - ry) < 1e-6) e.y = ry;
      }
    }

    function playerChoose(p, cx, cy) {
      if (p.want && !isWall(cx + p.want.x, cy + p.want.y)) p.dir = p.want;
    }

    function botTarget(b) {
      const pc = Math.round(player.x), pr = Math.round(player.y);
      if (mode === 'scatter') return CORNERS[b.i % 4];
      switch (b.i % 4) {
        case 1: { // ambusher: aims ahead of the player
          const d = player.dir.x || player.dir.y ? player.dir : (player.want || ZERO);
          return [pc + d.x * 3, pr + d.y * 3];
        }
        case 2: { // shy: chases from afar, retreats when close
          const far = Math.hypot(b.x - player.x, b.y - player.y) > 6;
          return far ? [pc, pr] : CORNERS[2];
        }
        case 3: { // flanker: aims at the opposite side of the player
          return [COLS - 1 - pc, ROWS - 1 - pr];
        }
        default: return [pc, pr]; // hunter
      }
    }

    function botChoose(b, cx, cy) {
      const rev = { x: -b.dir.x, y: -b.dir.y };
      let opts = DLIST.filter((d) => !isWall(cx + d.x, cy + d.y) && !(d.x === rev.x && d.y === rev.y && (b.dir.x || b.dir.y)));
      if (!opts.length) opts = DLIST.filter((d) => !isWall(cx + d.x, cy + d.y));
      if (!opts.length) { b.dir = ZERO; return; }
      if (b.fright || Math.random() > lv.chaseBias) { b.dir = opts[GS.rand(opts.length)]; return; }
      const tg = botTarget(b);
      let best = null, bestD = Infinity;
      opts.forEach((d) => {
        const dd = Math.pow(cx + d.x - tg[0], 2) + Math.pow(cy + d.y - tg[1], 2) + Math.random() * 0.01;
        if (dd < bestD) { bestD = dd; best = d; }
      });
      b.dir = best;
    }

    /* ---------- update ---------- */
    function popup(x, y, text, color) { pops.push({ x, y, text, color, t: 0 }); }

    function eatAt() {
      const pc = Math.round(player.x), pr = Math.round(player.y);
      if (Math.abs(player.x - pc) > 0.4 || Math.abs(player.y - pr) > 0.4) return;
      const v = food[pr][pc];
      if (!v) return;
      food[pr][pc] = 0; dotsLeft--;
      if (v === 1) { score += 10; GS.audio.play('dot'); }
      else {
        score += 50; GS.audio.play('power');
        frightT = lv.fright; chain = 0;
        bots.forEach((b) => {
          if (b.state === 'active') { b.fright = true; b.dir = { x: -b.dir.x, y: -b.dir.y }; }
        });
      }
      if (dotsLeft <= 0) win();
    }

    function update(dt) {
      if (state === 'ready') {
        readyT -= dt;
        if (readyT <= 0) state = 'play';
        return;
      }
      if (state === 'dying') {
        dieT -= dt;
        if (dieT <= 0) {
          lives--; livesLost++;
          if (lives <= 0) gameOver();
          else { resetPositions(); state = 'ready'; readyT = 1.4; }
        }
        return;
      }
      if (state !== 'play') return;

      // scatter <-> chase cycle (only ticks while no power orb is active)
      if (frightT > 0) {
        frightT -= dt;
        if (frightT <= 0) { frightT = 0; chain = 0; bots.forEach((b) => { b.fright = false; }); }
      } else {
        modeT -= dt;
        if (modeT <= 0) {
          mode = mode === 'scatter' ? 'chase' : 'scatter';
          modeT = mode === 'scatter' ? lv.scatter : lv.chase;
        }
      }

      // player
      const before = { x: player.x, y: player.y };
      stepEntity(player, lv.playerSpeed * dt, playerChoose);
      player.moving = before.x !== player.x || before.y !== player.y;
      eatAt();
      if (state !== 'play') return;

      // bots
      bots.forEach((b) => {
        if (b.state === 'wait') {
          b.release -= dt;
          if (b.release <= 0) { b.state = 'active'; b.fright = frightT > 0; }
          return;
        }
        const sp = lv.ghostSpeed * (b.fright ? 0.55 : 1);
        stepEntity(b, sp * dt, botChoose);
      });

      // collisions
      for (const b of bots) {
        if (b.state !== 'active') continue;
        if (Math.hypot(b.x - player.x, b.y - player.y) < 0.62) {
          if (b.fright) {
            const pts = 200 * Math.pow(2, chain++);
            score += pts;
            popup(b.x, b.y, String(pts), '#7df9ff');
            GS.audio.play('eat');
            b.state = 'wait'; b.release = 2.5; b.fright = false;
            b.x = b.sx; b.y = b.sy; b.dir = ZERO;
          } else {
            state = 'dying'; dieT = 1.1;
            GS.audio.play('die');
            return;
          }
        }
      }
    }

    function updateFx(dt) {
      pops.forEach((p) => { p.t += dt; });
      pops = pops.filter((p) => p.t < 0.9);
    }

    /* ---------- win / lose ---------- */
    function win() {
      if (state === 'won') return;
      state = 'won';
      GS.audio.play('win');
      later(() => {
        if (finished) return;
        finished = true;
        const stars = 1 + (livesLost === 0 ? 1 : 0) + (playT <= PAR ? 1 : 0);
        ctx.onWin({
          stars,
          best: { label: 'SCORE', value: score, text: score + ' pts' },
          summary: 'Score ' + score + ' - ' + livesLost + ' ' + (livesLost === 1 ? 'life' : 'lives') + ' lost - ' + GS.fmtTime(playT)
        });
      }, 1500);
    }
    function gameOver() {
      state = 'over';
      GS.audio.play('lose');
      endOverlay = GS.ui.overlay(box, {
        title: 'GAME OVER',
        text: 'The bots got you. Your campaign progress is safe - only this level restarts.',
        tone: 'bad',
        buttons: [
          { label: '↺ RETRY LEVEL', onClick: () => { endOverlay = null; restart(); } },
          { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }
        ]
      });
    }
    function restart() {
      resetLevel();
      state = 'ready'; readyT = 1.4; paused = false;
    }

    /* ---------- pause ---------- */
    function pause() {
      if (paused || destroyed || (state !== 'play' && state !== 'ready')) return;
      paused = true;
      pauseOverlay = GS.ui.overlay(box, {
        title: 'PAUSED',
        controls: [['← ↑ ↓ → / WASD', 'Move'], ['P / Esc', 'Pause / Resume']],
        buttons: [
          { label: '▶ RESUME', onClick: () => { pauseOverlay = null; paused = false; } },
          { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }
        ]
      });
    }
    function togglePause() {
      if (paused) { if (pauseOverlay) pauseOverlay.close(); pauseOverlay = null; paused = false; }
      else pause();
    }

    /* ---------- input ---------- */
    function setWant(name) {
      const d = DIRS[name];
      if (!d) return;
      player.want = d;
      // reversing mid-corridor is instant, like the classics
      if ((player.dir.x || player.dir.y) && d.x === -player.dir.x && d.y === -player.dir.y) player.dir = d;
    }
    function onKey(e) {
      if (GS.isTyping(e)) return;
      const a = GS.keyAction(e);
      if (!a) return;
      if (a === 'pause') { e.preventDefault(); if (state === 'play' || state === 'ready' || paused) togglePause(); return; }
      if (a === 'left' || a === 'right' || a === 'up' || a === 'down') {
        e.preventDefault();
        if (state === 'play' || state === 'ready') setWant(a);
      }
    }
    window.addEventListener('keydown', onKey);
    hud.pause.addEventListener('click', () => { hud.pause.blur(); togglePause(); });

    // swipe support for phones
    let sw = null;
    const onPD = (e) => { sw = { x: e.clientX, y: e.clientY }; };
    const onPU = (e) => {
      if (!sw) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      sw = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (state !== 'play' && state !== 'ready') return;
      if (Math.abs(dx) > Math.abs(dy)) setWant(dx > 0 ? 'right' : 'left');
      else setWant(dy > 0 ? 'down' : 'up');
    };
    canvas.addEventListener('pointerdown', onPD);
    canvas.addEventListener('pointerup', onPU);

    /* ---------- rendering ---------- */
    const bg = (function () {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const b = c.getContext('2d');
      const pal = lv.palette;
      b.fillStyle = pal.bg; b.fillRect(0, 0, W, H);
      b.fillStyle = pal.wall;
      for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) if (grid[r][cc] === '#') b.fillRect(cc * TS, r * TS, TS, TS);
      b.strokeStyle = pal.edge; b.lineWidth = 3; b.lineCap = 'round';
      b.shadowColor = pal.edge; b.shadowBlur = 8;
      b.beginPath();
      for (let r = 0; r < ROWS; r++) {
        for (let cc = 0; cc < COLS; cc++) {
          if (grid[r][cc] !== '#') continue;
          const x = cc * TS, y = r * TS;
          if (r > 0 && grid[r - 1][cc] !== '#') { b.moveTo(x + 2, y + 2); b.lineTo(x + TS - 2, y + 2); }
          if (r < ROWS - 1 && grid[r + 1][cc] !== '#') { b.moveTo(x + 2, y + TS - 2); b.lineTo(x + TS - 2, y + TS - 2); }
          if (cc > 0 && grid[r][cc - 1] !== '#') { b.moveTo(x + 2, y + 2); b.lineTo(x + 2, y + TS - 2); }
          if (cc < COLS - 1 && grid[r][cc + 1] !== '#') { b.moveTo(x + TS - 2, y + 2); b.lineTo(x + TS - 2, y + TS - 2); }
        }
      }
      b.stroke();
      return c;
    })();

    function drawHero(px, py, scale) {
      g.save();
      g.translate(px, py); g.scale(scale, scale);
      g.strokeStyle = '#e8f6ff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -11); g.lineTo(0, -16); g.stroke();
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, -17, 3, 0, 7); g.fill();
      g.fillStyle = '#19f9ff'; g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(-5, -5, 5, 0, 7); g.fill();
      const ex = player.dir.x * 2, ey = player.dir.y * 2;
      g.fillStyle = '#fff'; g.fillRect(-8, -6, 6, 7); g.fillRect(2, -6, 6, 7);
      g.fillStyle = '#0b0a1f'; g.fillRect(-6 + ex, -4 + ey, 3, 4); g.fillRect(4 + ex, -4 + ey, 3, 4);
      const open = player.moving ? (Math.sin(t * 18) * 0.5 + 0.5) : 0.25;
      g.fillRect(-5, 6, 10, 2 + open * 5);
      g.restore();
    }

    function drawBot(b, px, py) {
      const fright = b.fright;
      const flash = fright && frightT < 1.6 && Math.floor(t * 6) % 2 === 0;
      g.save();
      g.translate(px, py);
      if (b.state === 'wait') g.globalAlpha = 0.55 + Math.sin(t * 8) * 0.15;
      g.fillStyle = fright ? (flash ? '#fff' : '#2a3cff') : BOT_COLORS[b.i % 4];
      roundRect(g, -12, -12, 24, 22, 6); g.fill();
      const o = Math.floor(t * 7) % 2;
      g.fillRect(-12, 9, 6, 5 - o); g.fillRect(-3, 9, 6, 4 + o); g.fillRect(6, 9, 6, 5 - o);
      g.strokeStyle = fright ? '#aab4ff' : BOT_COLORS[b.i % 4]; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(0, -17); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -18, 2.5, 0, 7); g.fill();
      if (fright) {
        g.strokeStyle = flash ? '#2a3cff' : '#fff'; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-8, -7); g.lineTo(-3, -2); g.moveTo(-3, -7); g.lineTo(-8, -2);
        g.moveTo(3, -7); g.lineTo(8, -2); g.moveTo(8, -7); g.lineTo(3, -2);
        g.stroke();
        g.beginPath(); g.moveTo(-7, 5); g.lineTo(-3.5, 2); g.lineTo(0, 5); g.lineTo(3.5, 2); g.lineTo(7, 5); g.stroke();
      } else {
        g.fillStyle = '#fff'; g.fillRect(-8, -6, 6, 7); g.fillRect(2, -6, 6, 7);
        g.fillStyle = '#0b0a1f';
        g.fillRect(-6 + b.dir.x * 2, -4 + b.dir.y * 2, 3, 4); g.fillRect(4 + b.dir.x * 2, -4 + b.dir.y * 2, 3, 4);
        g.strokeStyle = '#0b0a1f'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-9, -9); g.lineTo(-2, -6); g.moveTo(9, -9); g.lineTo(2, -6); g.stroke();
      }
      g.restore();
    }

    function draw() {
      g.drawImage(bg, 0, 0);
      // food
      g.fillStyle = lv.palette.dot;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = food[r][c];
          if (v === 1) g.fillRect(c * TS + TS / 2 - 2, r * TS + TS / 2 - 2, 4, 4);
          else if (v === 2) {
            const rad = 7 + Math.sin(t * 6) * 1.8;
            g.save();
            g.shadowColor = '#ffd23f'; g.shadowBlur = 10; g.fillStyle = '#ffd23f';
            g.beginPath(); g.arc(c * TS + TS / 2, r * TS + TS / 2, rad, 0, 7); g.fill();
            g.restore();
          }
        }
      }
      // player
      if (state === 'dying') {
        const k = Math.max(0, dieT / 1.1);
        drawHero(player.x * TS + TS / 2, player.y * TS + TS / 2, k);
      } else {
        drawHero(player.x * TS + TS / 2, player.y * TS + TS / 2, 1);
      }
      // bots (hidden while the player's death animation plays)
      if (state !== 'dying') bots.forEach((b) => drawBot(b, b.x * TS + TS / 2, b.y * TS + TS / 2));
      // score pop-ups
      g.font = 'bold 14px monospace'; g.textAlign = 'center';
      pops.forEach((p) => {
        g.globalAlpha = 1 - p.t / 0.9; g.fillStyle = p.color;
        g.fillText(p.text, p.x * TS + TS / 2, p.y * TS + TS / 2 - 14 - p.t * 28);
      });
      g.globalAlpha = 1;
      // banners
      if (state === 'ready' || state === 'won') {
        g.font = 'bold 26px "Press Start 2P", monospace';
        g.fillStyle = state === 'won' ? '#3dff8a' : '#ffd23f';
        g.shadowColor = '#000'; g.shadowBlur = 6;
        g.fillText(state === 'won' ? 'LEVEL CLEAR!' : 'READY!', W / 2, 7 * TS + 8 + (state === 'won' ? -TS * 2 : 3 * TS / 1));
        g.shadowBlur = 0;
      }
      // HUD
      hud.score.textContent = score;
      hud.dots.textContent = Math.max(dotsLeft, 0);
      const hearts = '♥'.repeat(Math.max(lives, 0));
      if (hud.lives.textContent !== hearts) hud.lives.textContent = hearts;
    }

    /* ---------- loop ---------- */
    let raf = 0, last = 0;
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ts - last) / 1000 || 0);
      last = ts;
      if (!paused) { t += dt; if (state === 'play') playT += dt; update(dt); updateFx(dt); }
      draw();
    }

    resetLevel();
    raf = requestAnimationFrame(frame);

    GS.ui.intro(box, {
      title: (ctx.stage.id === 'pacman' ? 'PAC-MAN INTRO: ' : 'MAZE ' + (ctx.stage.level + 1) + ': ') + lv.name,
      text: lv.tip + '.<br>Eat <b>every dot</b> to clear the level. Grab a glowing orb to zap the bots!' +
        (ctx.stage.id === 'pacman' ? '<br>Win to earn the <b>🔑 Arcade Key</b> and open Arcade Plaza.' : '<br>Bonus level: stars only, no effect on the campaign.') +
        '<br><small>★ clear · ★ no life lost · ★ under ' + GS.fmtTime(PAR) + '</small>',
      controls: [
        ['← ↑ ↓ → / WASD', 'Move'],
        ['Touch pad / swipe', 'Move on phones (hold = keep turning)'],
        ['P / Esc', 'Pause']
      ],
      button: '▶ START',
      onStart: () => { GS.audio.unlockContext(); state = 'ready'; readyT = 1.5; }
    });

    return {
      pause,
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKey);
        canvas.removeEventListener('pointerdown', onPD);
        canvas.removeEventListener('pointerup', onPU);
        wrap.remove();
      }
    };
  }

  GS.games.maze = { create };
})();
