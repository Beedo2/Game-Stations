/* GAME STATIONS - Memory Garden: Simon Says.
 * Four coloured pads. Watch the sequence, then repeat it. Clear 5 rounds (the sequence grows by one each round,
 * and plays a little faster) to win. One mistake restarts the challenge from round 1.
 * Input is ignored while the sequence plays back. */
(function () {
  'use strict';
  const GS = window.GS;
  const ROUNDS = 5;
  const PADS = [
    { id: 0, name: 'GREEN',  key: '1', cls: 'sm-green' },
    { id: 1, name: 'RED',    key: '2', cls: 'sm-red' },
    { id: 2, name: 'YELLOW', key: '3', cls: 'sm-yellow' },
    { id: 3, name: 'BLUE',   key: '4', cls: 'sm-blue' }
  ];

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station simon');
    wrap.innerHTML =
      '<div class="station-title">SIMON SAYS</div>' +
      '<div class="gs-hud"><div class="hud-item">ROUND <b data-round>1</b>/' + ROUNDS + '</div>' +
      '<div class="attempts" data-pips></div><div class="hud-item">MISTAKES <b data-miss>0</b></div></div>' +
      '<div class="ttt-status" data-status>Get ready...</div>' +
      '<div class="simon-board" data-board></div>';
    root.appendChild(wrap);

    const $ = (s) => wrap.querySelector(s);
    const roundEl = $('[data-round]'), pipsEl = $('[data-pips]'), missEl = $('[data-miss]'), statusEl = $('[data-status]'), boardEl = $('[data-board]');
    const setStatus = (t, c) => { statusEl.textContent = t; statusEl.className = 'ttt-status ' + (c || ''); };

    let seq = [], round = 1, pos = 0, accepting = false, busy = false, mistakes = 0, destroyed = false, finished = false, paused = false, hold = null;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); return id; };

    const pads = PADS.map((p) => {
      const b = GS.ui.el('button', 'simon-pad ' + p.cls, '<span class="sp-key">' + p.key + '</span>');
      b.type = 'button';
      b.setAttribute('aria-label', p.name + ' pad');
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(p.id); });
      boardEl.appendChild(b);
      return b;
    });
    const lock = (on) => pads.forEach((b) => b.classList.toggle('locked', on));

    function flash(id, ms) {
      pads[id].classList.add('lit');
      GS.audio.play('simon' + id);
      later(() => pads[id].classList.remove('lit'), ms);
    }

    function renderPips() {
      pipsEl.innerHTML = '';
      for (let i = 0; i < ROUNDS; i++) pipsEl.appendChild(GS.ui.el('span', 'pip' + (i < round - 1 ? '' : ' used')));
    }

    function start() {
      seq = []; round = 1; roundEl.textContent = 1; accepting = false; busy = false;
      renderPips();
      nextRound(true);
    }

    function nextRound(fresh) {
      // a round is as long as its number + 1 (2..6 steps); the new step is appended to the existing sequence
      while (seq.length < round + 1) seq.push(GS.rand(4));
      roundEl.textContent = round; renderPips();
      busy = true; accepting = false; lock(true);
      setStatus(fresh ? 'WATCH CAREFULLY...' : 'ROUND ' + round + ' - WATCH!');
      const gap = Math.max(300, 620 - (round - 1) * 55);
      let t = 750;
      seq.forEach((id) => { later(() => flash(id, gap * 0.65), t); t += gap; });
      later(() => { pos = 0; accepting = true; busy = false; lock(false); setStatus('YOUR TURN - repeat it! (' + 0 + '/' + seq.length + ')', 'good'); }, t + 100);
    }

    function press(id) {
      if (!accepting || busy || destroyed || paused) return;
      GS.audio.unlockContext();
      flash(id, 220);
      if (id !== seq[pos]) return wrong(id);
      pos++;
      setStatus('YOUR TURN - repeat it! (' + pos + '/' + seq.length + ')', 'good');
      if (pos < seq.length) return;
      accepting = false; lock(true);
      if (round >= ROUNDS) return win();
      GS.audio.play('match');
      setStatus('CORRECT! Next round...', 'good');
      round++;
      later(() => nextRound(false), 900);
    }

    function wrong(id) {
      accepting = false; lock(true); mistakes++; missEl.textContent = mistakes;
      GS.audio.play('lose');
      pads[id].classList.add('bad');
      later(() => pads[id].classList.remove('bad'), 500);
      setStatus('WRONG PAD! The sequence was ' + seq.map((s) => PADS[s].name[0]).join(' '), 'bad');
      later(() => GS.ui.overlay(wrap, {
        title: 'SEQUENCE BROKEN', tone: 'bad',
        text: 'You reached round <b>' + round + '</b> of ' + ROUNDS + '. The challenge restarts - your campaign progress is safe.',
        buttons: [{ label: '↺ TRY AGAIN', onClick: start }, { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      }), 1000);
    }

    function win() {
      GS.audio.play('win');
      setStatus('PERFECT MEMORY! ' + ROUNDS + ' ROUNDS CLEARED!', 'good');
      pads.forEach((b, i) => later(() => b.classList.add('lit'), i * 120));
      later(() => {
        if (finished) return; finished = true;
        ctx.onWin({
          stars: mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1,
          best: { label: 'MISTAKES', value: mistakes, low: true, text: mistakes + (mistakes === 1 ? ' mistake' : ' mistakes') },
          summary: ROUNDS + ' rounds cleared with ' + mistakes + (mistakes === 1 ? ' mistake' : ' mistakes')
        });
      }, 1800);
    }

    function onKey(e) {
      if (GS.isTyping(e) || e.repeat) return;
      const p = PADS.find((x) => e.code === 'Digit' + x.key || e.code === 'Numpad' + x.key);
      if (p) press(p.id);
    }
    window.addEventListener('keydown', onKey);

    renderPips(); lock(true);
    GS.ui.intro(wrap, {
      title: 'MEMORY GARDEN: SIMON SAYS',
      text: 'Watch the pads light up, then repeat the sequence. Clear <b>' + ROUNDS + ' rounds</b>. One wrong pad restarts the challenge.<br><small>★★★ no mistakes · ★★ one mistake · ★ more</small>',
      controls: [['Tap a coloured pad', 'Repeat the sequence'], ['1 - 4', 'Keyboard shortcuts']],
      button: '▶ START',
      onStart: () => { GS.audio.unlockContext(); start(); }
    });

    return {
      pause() { /* no countdown here: nothing to pause (input is blocked during playback anyway) */ },
      destroy() {
        destroyed = true;
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKey);
        wrap.remove();
      }
    };
  }

  GS.games.simon = { create };
})();
