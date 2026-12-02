/* GAME STATIONS - app shell.
 * Owns screens, transitions, notifications, the touch pad and the glue between the games and the campaign.
 * Rules enforced here (never inside a game):
 *   - only the CURRENT stage (or an already-cleared one, as practice) can be entered; locked stages cannot
 *   - a game only ever reports onWin(); losing is handled inside the game and never touches campaign state
 *   - a stale callback from a destroyed game is ignored via a session token */
(function () {
  'use strict';
  const GS = window.GS;
  const C = GS.campaign;
  const stages = C.stages;
  const el = GS.ui.el;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const WIPE_MS = reduceMotion ? 20 : 400;

  const screens = { menu: $('#screen-menu'), game: $('#screen-game'), unlock: $('#screen-unlock'), victory: $('#screen-victory') };
  const gameRoot = $('#game-root');
  const wipeEl = $('#wipe');

  let current = null;     // { game, index, practice, token }
  let token = 0;          // increments for every game session
  let busy = false;       // true while a screen transition is running

  /* touch devices get the on-screen pad */
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

  /* ---------- tiny helpers ---------- */
  function show(name) {
    Object.keys(screens).forEach((k) => screens[k].classList.toggle('active', k === name));
    window.scrollTo(0, 0);
    if (name === 'menu') startBanner(); else stopBanner();
    if (name === 'victory') startFireworks(); else stopFireworks();
  }

  function toast(msg, kind) {
    const t = el('div', 'toast ' + (kind || ''), msg);
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3700);
  }

  /* Curtain wipe: cover the screen, swap content in the middle, reveal. Ignores calls while running. */
  function transition(swap) {
    if (busy) return;
    busy = true;
    wipeEl.className = 'wipe cover';
    setTimeout(() => {
      try { swap(); } catch (e) { console.error(e); }
      wipeEl.className = 'wipe reveal';
      setTimeout(() => { wipeEl.className = 'wipe'; busy = false; }, WIPE_MS);
    }, WIPE_MS);
  }

  function confirmBox(title, text, yesLabel, onYes) {
    GS.ui.overlay(document.body, {
      title, text, tone: 'global bad',
      buttons: [
        { label: 'CANCEL' },                                                  // first = focused = the safe choice
        { label: yesLabel, cls: 'danger', onClick: onYes }
      ]
    });
  }

  /* ---------- sound buttons ---------- */
  function refreshMute() {
    $$('[data-mute]').forEach((b) => {
      const m = GS.audio.isMuted();
      const icon = m ? '🔇' : '🔊';
      b.textContent = b.classList.contains('icon') ? icon : icon + ' SOUND ' + (m ? 'OFF' : 'ON');
      b.setAttribute('aria-pressed', String(m));
    });
  }
  $$('[data-mute]').forEach((b) => b.addEventListener('click', () => {
    GS.audio.setMuted(!GS.audio.isMuted());
    refreshMute();
    GS.audio.play('click');
  }));

  /* ---------- menu ---------- */
  function renderMenu() {
    const step = C.step, total = C.total;
    $('#menu-bar-fill').style.width = C.percent() + '%';
    $('#menu-bar').setAttribute('aria-valuenow', String(C.percent()));
    $('#menu-count').textContent = step + ' / ' + total + ' STAGES CLEARED';
    $('#menu-pct').textContent = C.percent() + '%';

    const next = C.current();
    $('#menu-next').innerHTML = next
      ? (step === 0 ? 'Your adventure starts with ' : 'Next up: ') + '<b>' + next.icon + ' ' + next.name + ' - ' + next.sub + '</b>'
      : '<b>🏆 Adventure complete! You cleared every Game Station.</b>';

    const cont = $('#btn-continue');
    if (step === 0) { cont.disabled = true; cont.textContent = 'CONTINUE'; }
    else if (C.isComplete()) { cont.disabled = false; cont.textContent = '🏆 VIEW FINALE'; }
    else { cont.disabled = false; cont.innerHTML = 'CONTINUE<span class="sub">' + next.name + ' - ' + next.sub + '</span>'; }
    $('#btn-start').classList.toggle('primary', step === 0);
    cont.classList.toggle('primary', step > 0);

    const grid = $('#stage-grid');
    grid.innerHTML = '';
    stages.forEach((st, i) => {
      const state = C.isDone(i) ? 'done' : C.isCurrent(i) ? 'current' : 'locked';
      const b = el('button', 'stage-card ' + state + ' ' + st.kind);
      b.type = 'button';
      b.setAttribute('aria-disabled', state === 'locked' ? 'true' : 'false');
      b.innerHTML =
        '<span class="sc-num">' + (i + 1) + '</span>' +
        '<span class="sc-icon">' + (state === 'locked' ? '🔒' : st.icon) + '</span>' +
        '<span class="sc-body"><span class="sc-sub">' + st.sub.toUpperCase() + '</span><span class="sc-name">' + st.name + '</span>' +
        '<span class="sc-blurb">' + st.blurb + '</span></span>' +
        '<span class="sc-badge">' + (state === 'done' ? '✔ CLEARED' : state === 'current' ? '▶ PLAY NOW' : 'LOCKED') + '</span>';
      b.addEventListener('click', () => onStageCard(i, b));
      grid.appendChild(b);
    });
    refreshMute();
  }

  function onStageCard(i, card) {
    if (busy) return;
    GS.audio.unlockContext();
    if (C.isLocked(i)) {
      GS.audio.play('wrong');
      card.classList.remove('deny'); void card.offsetWidth; card.classList.add('deny');
      const need = stages[C.step];
      toast('🔒 LOCKED<br>Clear <b>' + need.name + ' - ' + need.sub + '</b> first', 'warn');
      return;
    }
    GS.audio.play('click');
    const practice = C.isDone(i);
    if (practice) toast('PRACTICE RUN<br>Replaying a cleared stage. Your progress is unchanged.');
    transition(() => enterStage(i, practice));
  }

  $('#btn-continue').addEventListener('click', () => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    if (C.isComplete()) { transition(() => { showVictory(); }); return; }
    if (C.step === 0) return;
    transition(() => enterStage(C.step, false));
  });

  $('#btn-start').addEventListener('click', () => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    if (C.step === 0) { transition(() => enterStage(0, false)); return; }
    confirmBox('START A NEW GAME?', 'You already have saved progress (' + C.step + ' / ' + C.total + ' stages). Starting a new game <b>erases it</b> and begins again from Maze Chase Level 1.<br><br>Use <b>CONTINUE</b> to keep your progress.',
      'YES, START OVER', () => { C.reset(); renderMenu(); transition(() => enterStage(0, false)); });
  });

  $('#btn-restart').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    confirmBox('RESTART ADVENTURE?', 'This permanently erases all <b>' + C.step + ' / ' + C.total + '</b> cleared stages and locks every station again. This cannot be undone.',
      'YES, RESTART', () => { C.reset(); renderMenu(); toast('ADVENTURE RESET<br>Start again whenever you are ready.'); });
  });

  /* ---------- how to play ---------- */
  const HOWTO = [
    ['👾 Maze Chase (4 levels)', ['<b>Arrow keys / WASD</b> - move', '<b>Swipe</b> on the maze or use the on-screen pad on phones', '<b>P / Esc</b> - pause', 'Eat every dot. Glowing orbs let you zap the bots for a few seconds.']],
    ['❌ Tic Tac Toe', ['<b>Click / tap</b> a cell, or press <b>1-9</b> (top-left = 1)', 'Get three X in a row before the CPU does.']],
    ['🔢 Guess the Number', ['Type a number from 1 to 100 and press <b>Enter</b>', 'You get 7 guesses and hot/cold hints.']],
    ['🃏 Memory Cards', ['<b>Click / tap</b> cards to flip them (or Tab + Enter)', 'Match all 8 pairs. Moves and time are counted.']],
    ['🏃 Sky Runner (final)', ['<b>← → / A D</b> - run', '<b>Space / ↑ / W</b> - jump (hold = higher)', '<b>P / Esc</b> - pause', 'Stomp crawlers from above. Reach the pink flag.']]
  ];
  $('#btn-howto').addEventListener('click', () => {
    GS.audio.play('click');
    const html = HOWTO.map((h) => '<div><h3>' + h[0] + '</h3>' + h[1].map((r) => '<div class="row">' + r + '</div>').join('') + '</div>').join('');
    const o = GS.ui.overlay(document.body, {
      title: 'HOW TO PLAY', tone: 'global',
      text: 'Clear each stage <b>in order</b>. Winning a station unlocks the next Maze Chase level. Losing only restarts that game.',
      buttons: [{ label: 'GOT IT' }]
    });
    const box = el('div', 'howto', html);
    o.el.querySelector('.panel-text').after(box);
  });

  /* ---------- game screen ---------- */
  function padFor(type) { return type === 'maze' ? 'maze' : type === 'platformer' ? 'platformer' : 'none'; }

  function updateHeader(i, practice) {
    const st = stages[i];
    $('#gt-stage').textContent = 'STAGE ' + (i + 1) + ' / ' + C.total;
    $('#gt-practice').hidden = !practice;
    $('#gt-name').textContent = st.icon + ' ' + st.name + ' - ' + st.sub;
    const bar = $('#seg-bar');
    bar.innerHTML = '';
    stages.forEach((s, k) => bar.appendChild(el('span', 'seg' + (C.isDone(k) ? ' done' : C.isCurrent(k) ? ' current' : ''))));
  }

  function stopGame() {
    releasePad();
    if (current) {
      try { current.game.destroy(); } catch (e) { console.error(e); }
      current = null;
    }
    token++;                // invalidates any callback still held by the old game
    gameRoot.innerHTML = '';
  }

  function enterStage(i, practice) {
    const st = stages[i];
    // Hard guard: locked stages can never start, whatever called us.
    if (!st || C.isLocked(i) || !GS.games[st.type]) { goMenuNow(); return; }
    stopGame();
    const my = token;
    $('#screen-game').dataset.pad = padFor(st.type);
    updateHeader(i, practice);
    show('game');
    const ctx = {
      stage: st,
      index: i,
      exit() { if (my === token) transition(goMenuNow); },
      onWin() { if (my === token) handleWin(i, practice); }
    };
    const game = GS.games[st.type].create(gameRoot, ctx);
    current = { game, index: i, practice, token: my };
  }

  function goMenuNow() {
    stopGame();
    renderMenu();
    show('menu');
  }

  $('#btn-back').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    if (current && current.game.pause) current.game.pause();   // freeze first, so nothing runs during the wipe
    transition(goMenuNow);
  });

  /* ---------- winning a stage ---------- */
  function handleWin(i, practice) {
    if (busy) { setTimeout(() => { if (current && current.index === i) handleWin(i, practice); }, 300); return; }
    if (practice || !C.isCurrent(i)) {
      toast('✔ PRACTICE CLEARED<br>Nothing changes - you already cleared this stage.');
      transition(goMenuNow);
      return;
    }
    const advanced = C.complete(i);
    if (!advanced) { transition(goMenuNow); return; }
    GS.audio.play('unlock');
    if (C.isComplete()) { transition(showVictory); return; }
    const next = C.current();
    toast(next.kind === 'station' ? '🔓 NEW STATION UNLOCKED!<br>' + next.name : '🔓 NEXT LEVEL UNLOCKED!<br>' + next.name + ' - ' + next.sub, 'unlock');
    transition(() => showUnlock());
  }

  function showUnlock() {
    stopGame();
    const next = C.current();
    const toStation = next.kind === 'station';
    $('#ul-kicker').textContent = toStation ? 'LEVEL CLEARED!' : 'STATION CLEARED!';
    $('#ul-title').textContent = toStation ? 'NEW STATION UNLOCKED!' : 'NEXT LEVEL UNLOCKED!';
    $('#ul-icon').textContent = next.icon;
    $('#ul-sub').textContent = next.sub.toUpperCase();
    $('#ul-name').textContent = next.name;
    $('#ul-blurb').textContent = next.blurb;
    $('#ul-count').textContent = C.step + ' / ' + C.total + ' STAGES CLEARED';
    $('#ul-go').textContent = toStation ? 'ENTER STATION ▶' : 'START LEVEL ▶';
    $('#ul-bar').style.width = '0%';
    show('unlock');
    setTimeout(() => { $('#ul-bar').style.width = C.percent() + '%'; }, 60);
    setTimeout(() => { try { $('#ul-go').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 80);
  }
  $('#ul-go').addEventListener('click', () => {
    if (busy || C.isComplete()) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    transition(() => enterStage(C.step, false));
  });
  $('#ul-menu').addEventListener('click', () => { if (busy) return; GS.audio.play('click'); transition(goMenuNow); });

  /* ---------- victory ---------- */
  function showVictory() {
    stopGame();
    $('#v-list').innerHTML = stages.map((s) => '<li>' + s.name + ' - ' + s.sub + '</li>').join('');
    show('victory');
    GS.audio.play('win');
    setTimeout(() => GS.audio.play('unlock'), 700);
  }
  $('#v-menu').addEventListener('click', () => { if (busy) return; GS.audio.play('click'); transition(goMenuNow); });
  $('#v-again').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    confirmBox('PLAY AGAIN?', 'This erases your completed adventure and starts again from Maze Chase Level 1.', 'YES, PLAY AGAIN',
      () => { C.reset(); transition(() => enterStage(0, false)); });
  });

  /* ---------- on-screen touch pad: re-uses the keyboard handlers of the games ---------- */
  const PAD_CODES = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'Space' };
  const held = new Set();
  function padKey(type, act) {
    window.dispatchEvent(new KeyboardEvent(type, { code: PAD_CODES[act], key: PAD_CODES[act], bubbles: true, cancelable: true }));
  }
  function releasePad() {
    held.forEach((btn) => { btn.classList.remove('on'); padKey('keyup', btn.dataset.act); });
    held.clear();
  }
  $$('#touchpad button').forEach((btn) => {
    const down = (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (held.has(btn)) return;
      held.add(btn); btn.classList.add('on'); padKey('keydown', btn.dataset.act);
    };
    const up = (e) => {
      e.preventDefault();
      if (!held.has(btn)) return;
      held.delete(btn); btn.classList.remove('on'); padKey('keyup', btn.dataset.act);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  /* auto-pause when the tab is hidden or the window loses focus on action games */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && current && current.game.pause) current.game.pause();
  });

  /* keep tabs in sync: if another tab changes progress, reload it */
  window.addEventListener('storage', (e) => {
    if (e.key === GS.CONFIG.storageKey && !current) { C.reload(); if (screens.menu.classList.contains('active')) renderMenu(); }
  });

  /* ---------- menu banner: Zip chases dots with the bots on his tail ---------- */
  const banner = $('#banner');
  const bg = banner.getContext('2d');
  let bannerRaf = 0, bannerT = 0, bannerLast = 0;
  const BOTS = ['#ff3b6b', '#ff9f1c', '#c77dff', '#3dff8a'];
  function drawBanner(ts) {
    bannerRaf = requestAnimationFrame(drawBanner);
    const dt = Math.min(0.05, (ts - bannerLast) / 1000 || 0); bannerLast = ts;
    bannerT += dt;
    const W = banner.width, H = banner.height;
    bg.clearRect(0, 0, W, H);
    const span = W + 160;
    const hx = ((bannerT * 70) % span) - 30;
    // dots (eaten once Zip passes)
    bg.fillStyle = '#ffe9a8';
    for (let x = 12; x < W; x += 24) if (x > hx + 6) bg.fillRect(x, H / 2 - 2, 4, 4);
    // power orb
    if (hx < W - 40) { bg.fillStyle = '#ffd23f'; bg.fillRect(W - 40, H / 2 - 5, 10, 10); }
    // Zip
    const y = H / 2 - 9;
    bg.fillStyle = '#19f9ff'; bg.fillRect(hx + 2, y, 14, 18); bg.fillRect(hx, y + 2, 18, 14);
    bg.fillStyle = '#fff'; bg.fillRect(hx + 7, y + 4, 4, 5); bg.fillRect(hx + 13, y + 4, 4, 5);
    bg.fillStyle = '#0b0a1f'; bg.fillRect(hx + 9, y + 5, 2, 4); bg.fillRect(hx + 15, y + 5, 2, 4);
    bg.fillRect(hx + 5, y + 12, 10, 2 + Math.floor(Math.abs(Math.sin(bannerT * 14)) * 3));
    bg.fillStyle = '#ffd23f'; bg.fillRect(hx + 8, y - 4, 3, 4);
    // bots
    BOTS.forEach((c, k) => {
      const bx = hx - 34 - k * 26;
      const flap = Math.floor(bannerT * 8 + k) % 2;
      bg.fillStyle = c; bg.fillRect(bx + 1, y + 1, 16, 14); bg.fillRect(bx, y + 4, 18, 12);
      bg.fillRect(bx, y + 16, 5, 3 - flap); bg.fillRect(bx + 7, y + 16, 4, 2 + flap); bg.fillRect(bx + 13, y + 16, 5, 3 - flap);
      bg.fillStyle = '#fff'; bg.fillRect(bx + 4, y + 5, 4, 5); bg.fillRect(bx + 11, y + 5, 4, 5);
      bg.fillStyle = '#0b0a1f'; bg.fillRect(bx + 6, y + 7, 2, 3); bg.fillRect(bx + 13, y + 7, 2, 3);
    });
  }
  function startBanner() { if (!bannerRaf) { bannerLast = 0; bannerRaf = requestAnimationFrame(drawBanner); } }
  function stopBanner() { cancelAnimationFrame(bannerRaf); bannerRaf = 0; }

  /* ---------- victory fireworks ---------- */
  const fwCanvas = $('#fireworks');
  const fw = fwCanvas.getContext('2d');
  let fwRaf = 0, fwLast = 0, sparks = [], fwTimer = 0;
  const FW_COLORS = ['#ff2e97', '#ffd23f', '#3dff8a', '#19f9ff', '#ff9f1c', '#c77dff'];
  function burst() {
    const x = 60 + Math.random() * (fwCanvas.width - 120), y = 40 + Math.random() * (fwCanvas.height * 0.5);
    const col = FW_COLORS[GS.rand(FW_COLORS.length)];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, s = 60 + Math.random() * 140;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, col });
    }
    GS.audio.play('coin');
  }
  function fwFrame(ts) {
    fwRaf = requestAnimationFrame(fwFrame);
    const dt = Math.min(0.05, (ts - fwLast) / 1000 || 0); fwLast = ts;
    fw.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
    sparks.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 140 * dt; p.life -= dt * 0.7; });
    sparks = sparks.filter((p) => p.life > 0);
    sparks.forEach((p) => { fw.globalAlpha = Math.max(0, p.life); fw.fillStyle = p.col; fw.fillRect(Math.round(p.x), Math.round(p.y), 4, 4); });
    fw.globalAlpha = 1;
  }
  function startFireworks() {
    stopFireworks();
    const r = screens.victory.getBoundingClientRect();
    fwCanvas.width = Math.max(320, Math.round(window.innerWidth));
    fwCanvas.height = Math.max(320, Math.round(Math.max(window.innerHeight, r.height)));
    if (reduceMotion) return;
    fwLast = 0; fwRaf = requestAnimationFrame(fwFrame);
    burst();
    fwTimer = setInterval(burst, 900);
  }
  function stopFireworks() { cancelAnimationFrame(fwRaf); fwRaf = 0; clearInterval(fwTimer); sparks = []; }

  /* ---------- go ---------- */
  GS.app = { renderMenu, toast };   // small public surface (handy for debugging)
  renderMenu();
  show('menu');
})();
