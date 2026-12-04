/* GAME STATIONS - Lucky Lane: Rock Paper Scissors.
 * Best of five: first to 3 round wins beats the machine. The CPU picks uniformly at random.
 * A draw replays the round. Losing (CPU reaches 3) only restarts this game. */
(function () {
  'use strict';
  const GS = window.GS;
  const MOVES = [
    { id: 'rock',     icon: '✊', label: 'ROCK',     key: '1', beats: 'scissors' },
    { id: 'paper',    icon: '✋', label: 'PAPER',    key: '2', beats: 'rock' },
    { id: 'scissors', icon: '✌️', label: 'SCISSORS', key: '3', beats: 'paper' }
  ];
  const WIN_AT = 3;

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station rps');
    wrap.innerHTML =
      '<div class="station-title">ROCK PAPER SCISSORS</div>' +
      '<div class="gs-hud">' +
        '<div class="hud-item">ROUND <b data-round>1</b></div>' +
        '<div class="hud-item">YOU <b class="x-col" data-you>0</b></div>' +
        '<div class="hud-item">CPU <b class="o-col" data-cpu>0</b></div>' +
        '<div class="hud-item">FIRST TO <b>' + WIN_AT + '</b></div>' +
      '</div>' +
      '<div class="rps-arena" data-arena>' +
        '<div class="rps-side"><div class="rps-name x-col">YOU</div><div class="rps-hand" data-hand-you>✊</div></div>' +
        '<div class="rps-vs">VS</div>' +
        '<div class="rps-side"><div class="rps-name o-col">CPU</div><div class="rps-hand" data-hand-cpu>✊</div></div>' +
      '</div>' +
      '<div class="ttt-status" data-status>Choose your move!</div>' +
      '<div class="rps-choices" data-choices></div>';
    root.appendChild(wrap);

    const $ = (s) => wrap.querySelector(s);
    const roundEl = $('[data-round]'), youEl = $('[data-you]'), cpuEl = $('[data-cpu]');
    const handYou = $('[data-hand-you]'), handCpu = $('[data-hand-cpu]'), statusEl = $('[data-status]'), arena = $('[data-arena]');
    const choicesEl = $('[data-choices]');

    let you, cpu, round, busy, over, destroyed = false, finished = false;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };
    const setStatus = (t, c) => { statusEl.textContent = t; statusEl.className = 'ttt-status ' + (c || ''); };

    const buttons = MOVES.map((m) => {
      const b = GS.ui.el('button', 'rps-btn', '<span class="rps-ico">' + m.icon + '</span><span class="rps-lbl">' + m.label + '</span>');
      b.type = 'button';
      b.setAttribute('aria-label', m.label);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); play(m); });
      b.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); play(m); } });
      choicesEl.appendChild(b);
      return b;
    });
    const setEnabled = (on) => buttons.forEach((b) => { b.disabled = !on; });

    function reset() {
      you = 0; cpu = 0; round = 1; busy = false; over = false;
      youEl.textContent = '0'; cpuEl.textContent = '0'; roundEl.textContent = '1';
      handYou.textContent = '✊'; handCpu.textContent = '✊';
      arena.className = 'rps-arena';
      buttons.forEach((b) => b.classList.remove('picked'));
      setEnabled(true);
      setStatus('Choose your move!');
    }

    function play(move) {
      if (busy || over || destroyed) return;
      GS.audio.unlockContext();
      busy = true; setEnabled(false);
      buttons[MOVES.indexOf(move)].classList.add('picked');
      GS.audio.play('select');
      const cpuMove = MOVES[GS.rand(3)];
      // shake both fists, then reveal
      handYou.textContent = '✊'; handCpu.textContent = '✊';
      arena.className = 'rps-arena shaking';
      setStatus('ROCK... PAPER... SCISSORS...');
      later(() => GS.audio.play('tick'), 150);
      later(() => GS.audio.play('tick'), 450);
      later(() => {
        arena.className = 'rps-arena reveal';
        handYou.textContent = move.icon; handCpu.textContent = cpuMove.icon;
        let res;
        if (move.id === cpuMove.id) res = 'draw';
        else if (move.beats === cpuMove.id) res = 'win';
        else res = 'lose';
        if (res === 'win') { you++; youEl.textContent = you; arena.classList.add('win-you'); setStatus('YOU WIN THE ROUND! ' + move.label + ' beats ' + cpuMove.label, 'good'); GS.audio.play('match'); }
        else if (res === 'lose') { cpu++; cpuEl.textContent = cpu; arena.classList.add('win-cpu'); setStatus('CPU WINS THE ROUND. ' + cpuMove.label + ' beats ' + move.label, 'bad'); GS.audio.play('wrong'); }
        else { arena.classList.add('draw'); setStatus("IT'S A DRAW! Same move - go again.", ''); GS.audio.play('place'); }
        later(() => afterRound(), 1300);
      }, 900);
    }

    function afterRound() {
      if (you >= WIN_AT) { return win(); }
      if (cpu >= WIN_AT) { return lose(); }
      round++; roundEl.textContent = round;
      buttons.forEach((b) => b.classList.remove('picked'));
      arena.className = 'rps-arena';
      handYou.textContent = '✊'; handCpu.textContent = '✊';
      busy = false; setEnabled(true);
      setStatus('Round ' + round + ' - choose your move!');
    }

    function win() {
      over = true;
      setStatus('YOU BEAT THE MACHINE ' + you + ' - ' + cpu + '!', 'good');
      GS.audio.play('win');
      const played = round;                               // rounds played, draws included
      later(() => {
        if (finished) return; finished = true;
        ctx.onWin({
          stars: played <= 3 ? 3 : played <= 5 ? 2 : 1,
          best: { label: 'ROUNDS', value: played, low: true, text: played + ' rounds' },
          summary: 'Won ' + you + '-' + cpu + ' in ' + played + ' rounds'
        });
      }, 1600);
    }
    function lose() {
      over = true;
      setStatus('THE MACHINE WINS ' + cpu + ' - ' + you, 'bad');
      GS.audio.play('lose');
      later(() => GS.ui.overlay(wrap, {
        title: 'TRY AGAIN', tone: 'bad',
        text: 'The machine took this match ' + cpu + '-' + you + '. Your progress is safe - rematch!',
        buttons: [{ label: '↺ REMATCH', onClick: reset }, { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
      }), 900);
    }

    function onKey(e) {
      if (GS.isTyping(e) || e.repeat) return;
      const m = MOVES.find((x) => e.code === 'Digit' + x.key || e.code === 'Numpad' + x.key);
      if (m) play(m);
    }
    window.addEventListener('keydown', onKey);

    reset();
    GS.ui.intro(wrap, {
      title: 'LUCKY LANE: ROCK PAPER SCISSORS',
      text: 'Beat the machine in a best-of-five: <b>first to ' + WIN_AT + ' round wins</b>. Draws replay the round.<br><small>★★★ win in 3 rounds · ★★ in 5 · ★ more</small>',
      controls: [['Tap a big button', 'Choose Rock, Paper or Scissors'], ['1 / 2 / 3', 'Keyboard shortcuts']],
      button: '▶ START'
    });

    return {
      destroy() {
        destroyed = true;
        timers.forEach(clearTimeout);
        window.removeEventListener('keydown', onKey);
        wrap.remove();
      }
    };
  }

  GS.games.rps = { create };
})();
