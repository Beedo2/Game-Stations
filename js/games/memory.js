/* GAME STATIONS - Station 3: Memory Cards.
 * 4x4 board, 8 pairs, move counter + timer (starts on the first flip). Match every pair to win. */
(function () {
  'use strict';
  const GS = window.GS;
  const ICONS = ['🍒', '⭐', '🚀', '💎', '🎮', '👾', '🔔', '🌙'];

  const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station memory');
    wrap.innerHTML =
      '<div class="station-title">MEMORY CARDS</div>' +
      '<div class="gs-hud">' +
        '<div class="hud-item">MOVES <b data-moves>0</b></div>' +
        '<div class="hud-item">TIME <b data-time>00:00</b></div>' +
        '<div class="hud-item">PAIRS <b data-pairs>0</b>/' + ICONS.length + '</div>' +
      '</div>' +
      '<div class="mem-grid" data-grid></div>' +
      '<div class="ttt-status" data-status>Flip two cards to find a pair</div>' +
      '<div class="panel-buttons"><button class="btn" type="button" data-reset>↺ SHUFFLE &amp; RESTART</button></div>';
    root.appendChild(wrap);

    const gridEl = wrap.querySelector('[data-grid]');
    const movesEl = wrap.querySelector('[data-moves]');
    const timeEl = wrap.querySelector('[data-time]');
    const pairsEl = wrap.querySelector('[data-pairs]');
    const statusEl = wrap.querySelector('[data-status]');

    let cards, open, moves, pairs, seconds, tick, busy, destroyed = false, finished = false;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function stopTimer() { if (tick) { clearInterval(tick); tick = null; } }
    function startTimer() {
      if (tick) return;
      tick = setInterval(() => { seconds++; timeEl.textContent = fmt(seconds); }, 1000);
    }

    function build() {
      stopTimer();
      cards = GS.shuffle(ICONS.concat(ICONS)).map((icon, i) => ({ i, icon, matched: false, flipped: false, el: null }));
      open = []; moves = 0; pairs = 0; seconds = 0; busy = false;
      movesEl.textContent = '0'; timeEl.textContent = '00:00'; pairsEl.textContent = '0';
      statusEl.textContent = 'Flip two cards to find a pair'; statusEl.className = 'ttt-status';
      gridEl.innerHTML = ''; gridEl.classList.remove('cleared');
      cards.forEach((c) => {
        const el = GS.ui.el('button', 'mem-card',
          '<span class="mem-inner"><span class="mem-face mem-back">?</span><span class="mem-face mem-front">' + c.icon + '</span></span>');
        el.type = 'button';
        el.setAttribute('aria-label', 'Card ' + (c.i + 1));
        el.addEventListener('click', () => flip(c));
        c.el = el;
        gridEl.appendChild(el);
      });
    }

    function flip(c) {
      if (busy || c.flipped || c.matched) return;
      GS.audio.unlockContext();
      startTimer();
      c.flipped = true; c.el.classList.add('flipped');
      GS.audio.play('flip');
      open.push(c);
      if (open.length < 2) return;

      moves++; movesEl.textContent = moves;
      const [a, b] = open;
      open = [];
      if (a.icon === b.icon) {
        a.matched = b.matched = true;
        later(() => { a.el.classList.add('matched'); b.el.classList.add('matched'); }, 250);
        pairs++; pairsEl.textContent = pairs;
        GS.audio.play('match');
        if (pairs === ICONS.length) win();
      } else {
        busy = true;
        GS.audio.play('wrong');
        later(() => {
          a.flipped = b.flipped = false;
          a.el.classList.remove('flipped'); b.el.classList.remove('flipped');
          busy = false;
        }, 850);
      }
    }

    function win() {
      busy = true;
      stopTimer();
      const stars = moves <= 14 && seconds <= 60 ? 3 : moves <= 20 ? 2 : 1;
      gridEl.classList.add('cleared');
      statusEl.className = 'ttt-status good';
      statusEl.textContent = 'ALL PAIRS FOUND! ' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ' + moves + ' moves in ' + fmt(seconds);
      later(() => GS.audio.play('win'), 300);
      later(() => {
        if (finished) return; finished = true;
        ctx.onWin({
          stars,
          best: { label: 'MOVES', value: moves, low: true, text: moves + ' moves / ' + fmt(seconds) },
          summary: moves + ' moves in ' + fmt(seconds)
        });
      }, 2600);
    }

    wrap.querySelector('[data-reset]').addEventListener('click', () => { if (!finished && pairs < ICONS.length) build(); });

    build();
    GS.ui.intro(wrap, {
      title: 'MEMORY GARDEN: MEMORY CARDS',
      text: 'Match all <b>' + ICONS.length + ' pairs</b>.<br><small>★★★ 14 moves and under 1:00 · ★★ 20 moves or fewer · ★ any</small>',
      controls: [['Click / tap', 'Flip a card'], ['Tab + Enter', 'Keyboard play']],
      button: '▶ START'
    });

    return {
      pause() {
        if (destroyed || finished || !tick) return;
        stopTimer();
        GS.ui.overlay(wrap, { title: 'PAUSED', text: 'The timer is stopped.', buttons: [{ label: '▶ RESUME', onClick: () => { if (pairs < ICONS.length && seconds > 0) startTimer(); } }, { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }] });
      },
      destroy() {
        destroyed = true;
        stopTimer();
        timers.forEach(clearTimeout);
        wrap.remove();
      }
    };
  }

  GS.games.memory = { create };
})();
