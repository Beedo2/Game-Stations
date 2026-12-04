/* GAME STATIONS - Reflex Factory: Reaction Test.
 * Five rounds. Wait for the signal to turn GREEN after a random delay, then tap as fast as you can.
 * Tapping early is a false start (the round is replayed). Average of 500 ms or less passes the test.
 * The whole panel is the button (pointerdown), so a single quick tap anywhere in it reacts. */
(function () {
  'use strict';
  const GS = window.GS;
  const ROUNDS = 5, PASS_MS = 500;

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station reaction');
    wrap.innerHTML =
      '<div class="station-title">REACTION TEST</div>' +
      '<div class="gs-hud">' +
        '<div class="hud-item">ROUND <b data-round>1</b>/' + ROUNDS + '</div>' +
        '<div class="hud-item">BEST <b data-best>--</b></div>' +
        '<div class="hud-item">AVG <b data-avg>--</b></div>' +
        '<div class="hud-item">FALSE <b data-false>0</b></div>' +
      '</div>' +
      '<div class="rx-panel rx-idle" data-panel tabindex="0" role="button" aria-label="Reaction panel: tap when it turns green">' +
        '<div class="rx-big" data-big>TAP TO START</div><div class="rx-small" data-small>Then wait for green</div>' +
      '</div>' +
      '<ol class="rx-list" data-list></ol>';
    root.appendChild(wrap);

    const $ = (s) => wrap.querySelector(s);
    const panel = $('[data-panel]'), bigEl = $('[data-big]'), smallEl = $('[data-small]'), listEl = $('[data-list]');
    const roundEl = $('[data-round]'), bestEl = $('[data-best]'), avgEl = $('[data-avg]'), falseEl = $('[data-false]');

    let state = 'idle';           // idle | wait | go | result | done
    let results = [], falseStarts = 0, goAt = 0, waitTimer = null, lockUntil = 0, destroyed = false, finished = false;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); return id; };
    const avg = () => results.reduce((a, b) => a + b, 0) / (results.length || 1);

    function show(cls, big, small) {
      panel.className = 'rx-panel ' + cls;
      bigEl.textContent = big; smallEl.textContent = small || '';
    }
    function renderStats() {
      roundEl.textContent = Math.min(results.length + 1, ROUNDS);
      bestEl.textContent = results.length ? Math.min.apply(null, results) + ' ms' : '--';
      avgEl.textContent = results.length ? Math.round(avg()) + ' ms' : '--';
      falseEl.textContent = falseStarts;
      listEl.innerHTML = results.map((r, i) => '<li><span>ROUND ' + (i + 1) + '</span><b>' + r + ' ms</b></li>').join('');
    }

    function startWait() {
      state = 'wait';
      show('rx-wait', 'WAIT...', 'Do NOT tap yet');
      GS.audio.play('tick');
      waitTimer = later(() => {
        state = 'go';
        show('rx-go', 'TAP NOW!', '');
        GS.audio.play('go');
        requestAnimationFrame(() => { goAt = performance.now(); });   // timer starts when the green frame is on screen
        goAt = performance.now();
      }, 1200 + Math.random() * 2400);
    }

    function react() {
      if (destroyed || finished) return;
      GS.audio.unlockContext();
      const now = performance.now();
      if (now < lockUntil) return;
      if (state === 'idle' || state === 'result') {
        if (state === 'idle') { results = []; falseStarts = 0; renderStats(); }
        return startWait();
      }
      if (state === 'wait') {                               // false start
        clearTimeout(waitTimer);
        falseStarts++; falseEl.textContent = falseStarts;
        state = 'result'; lockUntil = now + 500;
        show('rx-early', 'TOO EARLY!', 'False start - tap to retry this round');
        GS.audio.play('wrong');
        return;
      }
      if (state === 'go') {
        const ms = Math.max(1, Math.round(now - goAt));
        results.push(ms);
        renderStats();
        lockUntil = now + 450;
        GS.audio.play('star');
        if (results.length >= ROUNDS) return finish();
        state = 'result';
        show('rx-result', ms + ' ms', 'Tap for round ' + (results.length + 1));
      }
    }

    function finish() {
      state = 'done';
      const a = Math.round(avg()), best = Math.min.apply(null, results);
      if (a <= PASS_MS) {
        show('rx-pass', a + ' ms', 'AVERAGE - TEST PASSED!');
        GS.audio.play('win');
        later(() => {
          if (finished) return; finished = true;
          ctx.onWin({
            stars: a <= 280 ? 3 : a <= 380 ? 2 : 1,
            best: { label: 'AVERAGE', value: a, low: true, text: a + ' ms avg' },
            summary: 'Average ' + a + ' ms, best ' + best + ' ms'
          });
        }, 1800);
      } else {
        show('rx-early', a + ' ms', 'AVERAGE - too slow (need ' + PASS_MS + ' or less)');
        GS.audio.play('lose');
        later(() => GS.ui.overlay(wrap, {
          title: 'TOO SLOW', tone: 'bad',
          text: 'Your average was <b>' + a + ' ms</b>. You need <b>' + PASS_MS + ' ms</b> or less. Progress is safe - try again!',
          buttons: [{ label: '↺ TRY AGAIN', onClick: () => { results = []; falseStarts = 0; renderStats(); state = 'idle'; show('rx-idle', 'TAP TO START', 'Then wait for green'); } },
                    { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
        }), 1100);
      }
    }

    const onPD = (e) => { e.preventDefault(); react(); };
    const onKey = (e) => { if (!GS.isTyping(e) && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); react(); } };
    panel.addEventListener('pointerdown', onPD);
    window.addEventListener('keydown', onKey);

    renderStats();
    GS.ui.intro(wrap, {
      title: 'REFLEX FACTORY: REACTION TEST',
      text: 'Tap the panel the instant it turns <b>green</b>. Five rounds, average <b>' + PASS_MS + ' ms or faster</b> to pass. Tapping early is a false start.<br><small>★★★ avg ≤280 ms · ★★ ≤380 ms · ★ ≤500 ms</small>',
      controls: [['Tap the panel', 'React (anywhere inside it)'], ['Space / Enter', 'Keyboard']],
      button: '▶ START',
      onStart: () => { GS.audio.unlockContext(); lockUntil = performance.now() + 300; }
    });

    return {
      pause() {                                   // tab hidden mid-round: cancel the pending signal so nothing is unfair
        if (state === 'wait' || state === 'go') {
          clearTimeout(waitTimer);
          state = 'result'; lockUntil = performance.now() + 400;
          show('rx-result', 'PAUSED', 'Tap to restart this round');
        }
      },
      destroy() {
        destroyed = true;
        clearTimeout(waitTimer);
        timers.forEach(clearTimeout);
        panel.removeEventListener('pointerdown', onPD);
        window.removeEventListener('keydown', onKey);
        wrap.remove();
      }
    };
  }

  GS.games.reaction = { create };
})();
