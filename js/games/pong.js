/* GAME STATIONS - Lucky Lane: Pong (vertical board).
 * You are the bottom paddle, the CPU is the top one. First to 5 points wins. The ball speeds up with every
 * paddle hit. Controls: A/D or left/right arrows, mouse, or drag a finger left and right anywhere on the field.
 * Losing only restarts this match. */
(function () {
  'use strict';
  const GS = window.GS;
  const W = 300, H = 420;
  const PW = 60, PH = 8, PY = 18, BALL = 5;      // paddle length, thickness, distance from its edge
  const WIN_AT = 5;
  const SPEED0 = 190, SPEED_MAX = 500, SPEEDUP = 1.07;
  const CPU_SPEED = 175;

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap');
    wrap.innerHTML =
      '<div class="gs-hud">' +
        '<div class="hud-item">PONG</div>' +
        '<div class="hud-item">YOU <b class="x-col" data-you>0</b></div>' +
        '<div class="hud-item">CPU <b class="o-col" data-cpu>0</b></div>' +
        '<div class="hud-item">SPEED <b data-speed>1.0x</b></div>' +
        '<button class="btn small" type="button" data-restart aria-label="Restart match">↺</button>' +
        '<button class="btn small" type="button" data-pause>⏸ PAUSE</button>' +
      '</div>' +
      '<div class="canvas-box pong-box" style="--ratio:' + (W / H).toFixed(4) + '"><canvas width="' + W + '" height="' + H + '"></canvas></div>';
    root.appendChild(wrap);
    const box = wrap.querySelector('.canvas-box');
    const canvas = wrap.querySelector('canvas');
    const g = canvas.getContext('2d');
    const youEl = wrap.querySelector('[data-you]'), cpuEl = wrap.querySelector('[data-cpu]'), speedEl = wrap.querySelector('[data-speed]');
    const pauseBtn = wrap.querySelector('[data-pause]'), restartBtn = wrap.querySelector('[data-restart]');

    let me, cpu, ball, you, them, state = 'idle', countdown = 0, targetX = null;
    let paused = false, destroyed = false, finished = false, raf = 0, last = 0, flash = 0, trail = [];
    const keys = { left: false, right: false };
    let pauseOverlay = null;
    const timers = [];

    function newMatch() {
      you = 0; them = 0; youEl.textContent = '0'; cpuEl.textContent = '0';
      me = { x: W / 2 - PW / 2 }; cpu = { x: W / 2 - PW / 2 };
      serve(Math.random() < 0.5 ? 1 : -1);
    }
    function serve(dir) {
      const a = (Math.random() * 0.6 - 0.3);
      ball = { x: W / 2, y: H / 2, vx: Math.sin(a) * SPEED0, vy: -Math.cos(a) * SPEED0 * dir, sp: SPEED0 };
      trail = [];
      state = 'count'; countdown = 1.1;
      speedEl.textContent = '1.0x';
    }

    function movePaddles(dt) {
      const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dx) { me.x += dx * 330 * dt; targetX = null; }
      else if (targetX !== null) {                        // finger / mouse: follow quickly
        const d = targetX - PW / 2 - me.x;
        me.x += Math.max(-900 * dt, Math.min(900 * dt, d));
      }
      me.x = GS.clamp(me.x, 0, W - PW);
      // CPU: only reacts when the ball comes its way, slightly late and slightly off-centre
      const aim = ball.vy < 0 && ball.y < H * 0.65 ? ball.x - PW / 2 + Math.sin(performance.now() / 700) * 10 : W / 2 - PW / 2;
      const d = aim - cpu.x;
      const sp = CPU_SPEED + (them < you ? 15 : 0);
      cpu.x += Math.abs(d) < 5 ? 0 : Math.sign(d) * Math.min(Math.abs(d), sp * dt);
      cpu.x = GS.clamp(cpu.x, 0, W - PW);
    }

    /* dir: -1 = the ball leaves upwards (player hit), +1 = downwards (CPU hit) */
    function hitPaddle(p, y, dir) {
      const rel = GS.clamp((ball.x - (p.x + PW / 2)) / (PW / 2), -1, 1);
      ball.sp = Math.min(SPEED_MAX, ball.sp * SPEEDUP);
      const ang = rel * 0.95;                               // up to ~54 degrees
      ball.vy = Math.cos(ang) * ball.sp * dir;
      ball.vx = Math.sin(ang) * ball.sp;
      ball.y = y;
      speedEl.textContent = (ball.sp / SPEED0).toFixed(1) + 'x';
      GS.audio.play('bounce');
      flash = 0.12;
    }

    function stepBall(dt) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < BALL) { ball.x = BALL; ball.vx = Math.abs(ball.vx); GS.audio.play('bounce'); }
      if (ball.x > W - BALL) { ball.x = W - BALL; ball.vx = -Math.abs(ball.vx); GS.audio.play('bounce'); }
      const myTop = H - PY - PH, cpuBottom = PY + PH;
      if (ball.vy > 0 && ball.y + BALL >= myTop && ball.y + BALL < myTop + PH + 8 && ball.x > me.x - BALL && ball.x < me.x + PW + BALL) hitPaddle(me, myTop - BALL, -1);
      else if (ball.vy < 0 && ball.y - BALL <= cpuBottom && ball.y - BALL > PY - 8 && ball.x > cpu.x - BALL && ball.x < cpu.x + PW + BALL) hitPaddle(cpu, cpuBottom + BALL, 1);
      if (ball.y > H + 10) point('cpu');
      else if (ball.y < -10) point('you');
    }

    function point(who) {
      if (who === 'you') { you++; youEl.textContent = you; GS.audio.play('match'); }
      else { them++; cpuEl.textContent = them; GS.audio.play('point'); }
      if (you >= WIN_AT || them >= WIN_AT) return end();
      serve(who === 'you' ? 1 : -1);                         // the ball is served towards the player who just lost the point (1 = up to the CPU)
    }

    function end() {
      if (you >= WIN_AT) {
        state = 'won'; GS.audio.play('win');
        const diff = you - them;
        timers.push(setTimeout(() => {
          if (destroyed || finished) return; finished = true;
          ctx.onWin({
            stars: diff >= 4 ? 3 : diff >= 2 ? 2 : 1,
            best: { label: 'MARGIN', value: diff, text: 'won ' + you + '-' + them },
            summary: 'Won ' + you + ' - ' + them
          });
        }, 1500));
      } else {
        state = 'over'; GS.audio.play('lose');
        timers.push(setTimeout(() => {
          if (destroyed) return;
          GS.ui.overlay(box, {
            title: 'YOU LOST ' + you + ' - ' + them, tone: 'bad',
            text: 'The CPU wins this match. Your progress is safe - rematch!',
            buttons: [{ label: '↺ REMATCH', onClick: () => { newMatch(); } }, { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
          });
        }, 800));
      }
    }

    /* ---------- pause ---------- */
    function pause() {
      if (paused || destroyed || state === 'idle' || state === 'won' || state === 'over') return;
      paused = true; keys.left = keys.right = false;
      pauseOverlay = GS.ui.overlay(box, {
        title: 'PAUSED',
        controls: [['A / D / ← / →', 'Move paddle'], ['Drag finger / mouse', 'Move paddle'], ['P / Esc', 'Pause / Resume']],
        buttons: [{ label: '▶ RESUME', onClick: () => { pauseOverlay = null; paused = false; } },
                  { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      });
    }
    function togglePause() {
      if (paused) { if (pauseOverlay) pauseOverlay.close(); pauseOverlay = null; paused = false; } else pause();
    }
    pauseBtn.addEventListener('click', () => { pauseBtn.blur(); togglePause(); });
    restartBtn.addEventListener('click', () => {
      restartBtn.blur();
      if (state === 'idle' || state === 'won') return;
      if (pauseOverlay) { pauseOverlay.close(); pauseOverlay = null; }
      paused = false; newMatch();
    });

    /* ---------- input: keyboard + pointer (mouse and touch) ---------- */
    function onKeyDown(e) {
      if (GS.isTyping(e)) return;
      const a = GS.keyAction(e);
      if (a === 'left') { keys.left = true; e.preventDefault(); }
      else if (a === 'right') { keys.right = true; e.preventDefault(); }
      else if (a === 'pause') { e.preventDefault(); if (state !== 'idle' || paused) togglePause(); }
    }
    function onKeyUp(e) { const a = GS.keyAction(e); if (a === 'left') keys.left = false; else if (a === 'right') keys.right = false; }
    const fieldX = (e) => { const r = canvas.getBoundingClientRect(); return GS.clamp((e.clientX - r.left) / r.width, 0, 1) * W; };
    let dragging = false;
    const onPD = (e) => { dragging = true; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } targetX = fieldX(e); e.preventDefault(); };
    const onPM = (e) => { if (dragging || e.pointerType === 'mouse') targetX = fieldX(e); };
    const onPU = () => { dragging = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPD);
    canvas.addEventListener('pointermove', onPM);
    canvas.addEventListener('pointerup', onPU);
    canvas.addEventListener('pointercancel', onPU);

    /* ---------- loop ---------- */
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, (ts - last) / 1000 || 0); last = ts;
      if (!paused && (state === 'count' || state === 'play')) {
        if (state === 'count') { countdown -= dt; movePaddles(dt); if (countdown <= 0) state = 'play'; }
        else {
          movePaddles(dt);
          stepBall(dt / 2); if (state === 'play') stepBall(dt / 2);       // two sub-steps: no tunnelling at top speed
          trail.push({ x: ball.x, y: ball.y }); if (trail.length > 8) trail.shift();
        }
      }
      if (flash > 0) flash -= dt;
      draw();
    }

    function draw() {
      g.fillStyle = '#12062e'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,46,151,0.08)';
      for (let x = 0; x < W; x += 20) g.fillRect(x, 0, 10, H);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let x = 6; x < W; x += 20) g.fillRect(x, H / 2 - 1, 10, 2);
      g.font = '26px "Press Start 2P", monospace'; g.textAlign = 'right';
      g.fillStyle = 'rgba(255,46,151,0.55)'; g.fillText(them, W - 14, H / 2 - 16);
      g.fillStyle = 'rgba(25,249,255,0.5)'; g.fillText(you, W - 14, H / 2 + 38);
      g.textAlign = 'center';
      // paddles
      g.shadowColor = '#19f9ff'; g.shadowBlur = 8; g.fillStyle = '#19f9ff'; g.fillRect(me.x, H - PY - PH, PW, PH);
      g.shadowColor = '#ff2e97'; g.fillStyle = '#ff2e97'; g.fillRect(cpu.x, PY, PW, PH);
      g.shadowBlur = 0;
      // ball + trail
      trail.forEach((t, i) => { g.globalAlpha = i / 12; g.fillStyle = '#ffd23f'; g.fillRect(t.x - 3, t.y - 3, 6, 6); });
      g.globalAlpha = 1;
      g.shadowColor = '#ffd23f'; g.shadowBlur = flash > 0 ? 18 : 8; g.fillStyle = flash > 0 ? '#fff' : '#ffd23f';
      g.fillRect(ball.x - BALL, ball.y - BALL, BALL * 2, BALL * 2); g.shadowBlur = 0;
      if (state === 'count') {
        g.font = '20px "Press Start 2P", monospace'; g.fillStyle = '#fff';
        g.fillText(countdown > 0.7 ? 'READY' : 'GO!', W / 2, H / 2 - 50);
      }
    }

    newMatch();
    state = 'idle';
    raf = requestAnimationFrame(frame);
    GS.ui.intro(box, {
      title: 'LUCKY LANE: PONG',
      text: 'First to <b>' + WIN_AT + ' points</b> wins. The ball speeds up on every hit!<br><small>★★★ win by 4+ · ★★ win by 2-3 · ★ win by 1</small>',
      controls: [['A / D / ← / →', 'Move your paddle (bottom)'], ['Mouse', 'Move your paddle'], ['Drag a finger', 'Slide left and right on the field']],
      button: '▶ SERVE',
      onStart: () => { GS.audio.unlockContext(); newMatch(); }
    });

    return {
      pause,
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointerdown', onPD);
        canvas.removeEventListener('pointermove', onPM);
        canvas.removeEventListener('pointerup', onPU);
        canvas.removeEventListener('pointercancel', onPU);
        wrap.remove();
      }
    };
  }

  GS.games.pong = { create };
})();
