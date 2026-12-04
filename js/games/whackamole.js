/* GAME STATIONS - Reflex Factory: Whack-a-Mole.
 * 3x3 grid of holes, 30 seconds, hit at least 15 mole-bots to win. Bots pop up faster and stay up for less time
 * as the clock runs down. Mouse and touch work the same way (pointerdown on a hole).
 * Time and spawns run on a fixed-step timer so that pausing really freezes everything. */
(function () {
  'use strict';
  const GS = window.GS;
  const TIME = 30, GOAL = 15, HOLES = 9;

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station whack');
    wrap.innerHTML =
      '<div class="station-title">WHACK-A-MOLE</div>' +
      '<div class="gs-hud">' +
        '<div class="hud-item">TIME <b data-time>' + TIME + '</b></div>' +
        '<div class="hud-item">HITS <b data-hits>0</b>/' + GOAL + '</div>' +
        '<div class="hud-item">SCORE <b data-score>0</b></div>' +
        '<button class="btn small" type="button" data-pause>⏸ PAUSE</button>' +
      '</div>' +
      '<div class="ttt-status" data-status>Smash the mole-bots!</div>' +
      '<div class="wm-grid" data-grid></div>' +
      '<div class="bar small-bar wm-bar"><div class="bar-fill" data-bar></div></div>';
    root.appendChild(wrap);

    const $ = (s) => wrap.querySelector(s);
    const timeEl = $('[data-time]'), hitsEl = $('[data-hits]'), scoreEl = $('[data-score]'), statusEl = $('[data-status]'), gridEl = $('[data-grid]');
    const barEl = $('[data-bar]'), pauseBtn = $('[data-pause]');
    const setStatus = (t, c) => { statusEl.textContent = t; statusEl.className = 'ttt-status ' + (c || ''); };

    let moles, elapsed, hits, score, spawnIn, running = false, paused = false, destroyed = false, finished = false, combo = 0;
    let tickId = null, lastT = 0, pauseOverlay = null;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    const holes = [];
    for (let i = 0; i < HOLES; i++) {
      const h = GS.ui.el('button', 'wm-hole', '<span class="wm-dirt"></span><span class="wm-mole">🤖</span><span class="wm-hit">💥</span>');
      h.type = 'button';
      h.setAttribute('aria-label', 'Hole ' + (i + 1));
      h.addEventListener('pointerdown', (e) => { e.preventDefault(); whack(i); });
      gridEl.appendChild(h);
      holes.push(h);
    }

    function reset() {
      moles = new Array(HOLES).fill(0);                 // seconds each mole stays up (0 = hidden)
      elapsed = 0; hits = 0; score = 0; spawnIn = 0.5; combo = 0;
      holes.forEach((h) => h.classList.remove('up', 'hit'));
      timeEl.textContent = TIME; hitsEl.textContent = '0'; scoreEl.textContent = '0'; barEl.style.width = '0%';
      hitsEl.parentNode.classList.remove('reached');
      setStatus('Smash the mole-bots!');
    }

    function begin() {
      reset();
      running = true; paused = false; lastT = performance.now();
      if (tickId) clearInterval(tickId);
      tickId = setInterval(tick, 40);
      GS.audio.play('go');
    }

    function tick() {
      if (!running || paused || destroyed) { lastT = performance.now(); return; }
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
      elapsed += dt;
      const left = Math.max(0, TIME - elapsed);
      const sec = Math.ceil(left);
      if (String(sec) !== timeEl.textContent) timeEl.textContent = sec;
      barEl.style.width = (elapsed / TIME * 100) + '%';
      // moles go back down when their time is up
      for (let i = 0; i < HOLES; i++) {
        if (moles[i] > 0) { moles[i] -= dt; if (moles[i] <= 0) { moles[i] = 0; holes[i].classList.remove('up'); combo = 0; } }
      }
      // spawn
      spawnIn -= dt;
      if (spawnIn <= 0) {
        const k = elapsed / TIME;                         // 0 -> 1: the game gets harder
        spawnIn = 0.78 - 0.4 * k + Math.random() * 0.2;
        const free = []; for (let i = 0; i < HOLES; i++) if (!moles[i]) free.push(i);
        if (free.length) {
          const i = free[GS.rand(free.length)];
          moles[i] = 1.15 - 0.5 * k;
          holes[i].classList.remove('hit'); holes[i].classList.add('up');
        }
      }
      if (left <= 0) finish();
    }

    function whack(i) {
      if (!running || paused || destroyed) return;
      GS.audio.unlockContext();
      if (moles[i] > 0) {
        moles[i] = 0;
        holes[i].classList.remove('up'); holes[i].classList.add('hit');
        later(() => holes[i].classList.remove('hit'), 280);
        hits++; combo++; score += 10 + Math.min(combo, 5) * 2;
        hitsEl.textContent = hits; scoreEl.textContent = score;
        if (hits === GOAL) { hitsEl.parentNode.classList.add('reached'); setStatus('GOAL REACHED! Keep smashing for more stars!', 'good'); GS.audio.play('star'); }
        else GS.audio.play('whack');
      } else { combo = 0; GS.audio.play('miss'); }
    }

    function finish() {
      running = false; clearInterval(tickId); tickId = null;
      holes.forEach((h) => h.classList.remove('up'));
      timeEl.textContent = '0';
      if (hits >= GOAL) {
        GS.audio.play('win');
        setStatus('TIME! ' + hits + ' HITS - FACTORY CLEARED!', 'good');
        later(() => {
          if (finished) return; finished = true;
          ctx.onWin({
            stars: hits >= 25 ? 3 : hits >= 20 ? 2 : 1,
            best: { label: 'HITS', value: hits, text: hits + ' hits' },
            summary: hits + ' hits - ' + score + ' points'
          });
        }, 1600);
      } else {
        GS.audio.play('lose');
        setStatus('TIME! Only ' + hits + ' of ' + GOAL + ' hits.', 'bad');
        later(() => GS.ui.overlay(wrap, {
          title: 'TIME UP', tone: 'bad',
          text: 'You hit <b>' + hits + '</b> - you need <b>' + GOAL + '</b>. Your progress is safe, try again!',
          buttons: [{ label: '↺ TRY AGAIN', onClick: begin }, { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
        }), 900);
      }
    }

    function pause() {
      if (!running || paused || destroyed) return;
      paused = true;
      pauseOverlay = GS.ui.overlay(wrap, {
        title: 'PAUSED', text: 'The clock is stopped.',
        buttons: [{ label: '▶ RESUME', onClick: () => { pauseOverlay = null; paused = false; lastT = performance.now(); } },
                  { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      });
    }
    pauseBtn.addEventListener('click', () => { pauseBtn.blur(); if (paused) { if (pauseOverlay) pauseOverlay.close(); pauseOverlay = null; paused = false; lastT = performance.now(); } else pause(); });
    const onKey = (e) => { if (GS.keyAction(e) === 'pause' && (running || paused)) { e.preventDefault(); pauseBtn.click(); } };
    window.addEventListener('keydown', onKey);

    reset();
    GS.ui.intro(wrap, {
      title: 'REFLEX FACTORY: WHACK-A-MOLE',
      text: 'Smash the mole-bots as they pop up! Hit at least <b>' + GOAL + '</b> in <b>' + TIME + ' seconds</b>. They get faster as time runs out.<br><small>★★★ 25+ hits · ★★ 20+ · ★ 15+</small>',
      controls: [['Tap / click a hole', 'Whack the bot'], ['No penalty', 'Missing just breaks your combo']],
      button: '▶ START',
      onStart: () => { GS.audio.unlockContext(); begin(); }
    });

    return {
      pause,
      destroy() {
        destroyed = true; running = false;
        if (tickId) clearInterval(tickId);
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKey);
        wrap.remove();
      }
    };
  }

  GS.games.whackamole = { create };
})();
