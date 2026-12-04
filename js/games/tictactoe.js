/* GAME STATIONS - Station 1: Tic Tac Toe.
 * You are X and move first. The CPU is good but not perfect (it sometimes misses a win or a block),
 * so the station is always winnable. A loss or a draw only restarts this board. */
(function () {
  'use strict';
  const GS = window.GS;
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station ttt');
    wrap.innerHTML =
      '<div class="station-title">TIC TAC TOE</div>' +
      '<div class="gs-hud"><div class="hud-item">ATTEMPT <b data-try>1</b></div>' +
      '<div class="hud-item">YOU <b class="x-col">X</b> vs CPU <b class="o-col">O</b></div></div>' +
      '<div class="ttt-status" data-status></div>' +
      '<div class="ttt-board" data-board></div>' +
      '<div class="panel-buttons"><button class="btn" type="button" data-reset>↺ RESTART BOARD</button></div>';
    root.appendChild(wrap);

    const boardEl = wrap.querySelector('[data-board]');
    const statusEl = wrap.querySelector('[data-status]');
    const tryEl = wrap.querySelector('[data-try]');
    const cells = [];
    for (let i = 0; i < 9; i++) {
      const b = GS.ui.el('button', 'ttt-cell');
      b.type = 'button';
      b.setAttribute('aria-label', 'Cell ' + (i + 1));
      b.addEventListener('click', () => playerMove(i));
      boardEl.appendChild(b);
      cells.push(b);
    }

    let board, locked, over, attempt = 1, destroyed = false, finished = false;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function winner(b) {
      for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { who: b[l[0]], line: l };
      return null;
    }
    function findWin(b, who) {
      for (const l of LINES) {
        const v = l.map((i) => b[i]);
        if (v.filter((x) => x === who).length === 2 && v.includes(null)) return l[v.indexOf(null)];
      }
      return -1;
    }
    function cpuPick() {
      const empty = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      let m;
      if (Math.random() < 0.75 && (m = findWin(board, 'O')) !== -1) return m;   // usually takes a win
      if (Math.random() < 0.55 && (m = findWin(board, 'X')) !== -1) return m;   // sometimes blocks
      if (!board[4] && Math.random() < 0.3) return 4;
      return empty[GS.rand(empty.length)];
    }

    function render() {
      cells.forEach((c, i) => {
        c.textContent = board[i] || '';
        c.className = 'ttt-cell' + (board[i] ? ' ' + board[i].toLowerCase() : '');
        c.disabled = !!board[i] || locked || over;
      });
    }
    function setStatus(text, cls) { statusEl.textContent = text; statusEl.className = 'ttt-status ' + (cls || ''); }

    function reset() {
      board = new Array(9).fill(null);
      locked = false; over = false;
      tryEl.textContent = attempt;
      setStatus('YOUR TURN - place an X', '');
      render();
    }

    function endCheck() {
      const w = winner(board);
      if (w) {
        over = true;
        render();
        w.line.forEach((i) => cells[i].classList.add('win'));
        if (w.who === 'X') {
          setStatus('YOU WIN! STATION CLEARED!', 'good');
          GS.audio.play('win');
          later(() => {
            if (finished) return; finished = true;
            const mistakes = attempt - 1;
            ctx.onWin({
              stars: mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1,
              best: { label: 'GAMES', value: attempt, low: true, text: attempt + (attempt === 1 ? ' game' : ' games') },
              summary: mistakes === 0 ? 'Flawless: won the first game!' : 'Won after ' + mistakes + (mistakes === 1 ? ' loss/draw' : ' losses/draws')
            });
          }, 1500);
        } else {
          setStatus('CPU WINS... try again!', 'bad');
          GS.audio.play('lose');
          offerRetry();
        }
        return true;
      }
      if (board.every(Boolean)) {
        over = true; render();
        setStatus("IT'S A DRAW... try again!", 'bad');
        GS.audio.play('wrong');
        offerRetry();
        return true;
      }
      return false;
    }
    function offerRetry() {
      later(() => {
        GS.ui.overlay(wrap, {
          title: 'TRY AGAIN',
          text: 'You must win to clear this challenge. Your progress is safe.',
          tone: 'bad',
          buttons: [{ label: '↺ PLAY AGAIN', onClick: () => { attempt++; reset(); } },
                    { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
        });
      }, 900);
    }

    function playerMove(i) {
      if (locked || over || board[i]) return;
      GS.audio.unlockContext();
      board[i] = 'X';
      GS.audio.play('place');
      render();
      if (endCheck()) return;
      locked = true; render();
      setStatus('CPU is thinking...', '');
      later(() => {
        board[cpuPick()] = 'O';
        GS.audio.play('cpu');
        locked = false;
        render();
        if (!endCheck()) setStatus('YOUR TURN - place an X', '');
      }, 550);
    }

    function onKey(e) {
      if (GS.isTyping(e)) return;
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (m) playerMove(Number(m[1]) - 1);
    }
    window.addEventListener('keydown', onKey);
    wrap.querySelector('[data-reset]').addEventListener('click', () => { if (!over && !locked) { attempt++; reset(); } else if (over && !finished) { /* overlay handles it */ } });

    reset();
    GS.ui.intro(wrap, {
      title: 'LOGIC LAB: TIC TAC TOE',
      text: 'Beat the CPU. Get three X in a row.<br>Tip: take the centre, then build two threats at once.<br><small>★★★ win first try · ★★ one loss/draw · ★ more</small>',
      controls: [['Click / tap', 'Place your X'], ['1 - 9', 'Place on a numbered cell (top-left = 1)']],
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

  GS.games.tictactoe = { create };
})();
