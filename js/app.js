/* GAME STATIONS - app shell.
 * Owns screens, transitions, the story, results (stars / cores / unlocks), the touch pad and the glue between
 * the world map, the games and the campaign.
 *
 * Rules enforced here (never inside a game):
 *   - a locked challenge can never start (campaign.isLocked is checked again right before every start)
 *   - games only ever report ctx.onWin(result); the app records it through campaign.record()
 *   - a stale callback from a destroyed game is ignored via a session token
 *   - every challenge ends back in Arcade Plaza (or the menu before the Arcade Key is won) */
(function () {
  'use strict';
  const GS = window.GS;
  const C = GS.campaign;
  const CFG = GS.CONFIG;
  const el = GS.ui.el;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const WIPE_MS = reduceMotion ? 20 : 400;

  const screens = { menu: $('#screen-menu'), story: $('#screen-story'), game: $('#screen-game'), result: $('#screen-result'), victory: $('#screen-victory') };
  const gameRoot = $('#game-root');
  const gameScreen = screens.game;
  const wipeEl = $('#wipe');

  let current = null;       // { game, kind: 'plaza' | 'challenge', stage, mode, token }
  let token = 0;            // bumped for every session so callbacks from destroyed games are ignored
  let busy = false;         // true while a transition runs
  let lastPortal = null;    // where to put the player when they come back to the plaza
  let welcomed = false;
  let tipDismissed = false;
  let pendingResult = null; // data for the result screen's "play again" button

  /* touch devices get the on-screen pad */
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)');
  if (coarse && coarse.matches) document.body.classList.add('touch');
  window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

  /* ---------- helpers ---------- */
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
  /* Curtain wipe: cover, swap content in the middle, reveal. Calls while running are ignored. */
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
      buttons: [{ label: 'CANCEL' }, { label: yesLabel, cls: 'danger', onClick: onYes }]   // first = focused = the safe choice
    });
  }
  const starsHtml = (n) => '<span class="st on">' + '★'.repeat(n) + '</span><span class="st">' + '★'.repeat(3 - n) + '</span>';

  /* ---------- sound / fullscreen buttons ---------- */
  function refreshMute() {
    const m = GS.audio.isMuted();
    $$('[data-mute]').forEach((b) => {
      const icon = m ? '🔇' : '🔊';
      b.textContent = b.classList.contains('icon') ? icon : icon + ' SOUND ' + (m ? 'OFF' : 'ON');
      b.setAttribute('aria-pressed', String(m));
    });
  }
  $$('[data-mute]').forEach((b) => b.addEventListener('click', () => {
    GS.audio.setMuted(!GS.audio.isMuted());
    refreshMute(); GS.audio.play('click'); b.blur();
  }));
  const fsOk = GS.fullscreen.supported() && !/iPhone|iPod/.test(navigator.userAgent);
  $$('[data-fs]').forEach((b) => { b.hidden = !fsOk; b.addEventListener('click', () => { GS.fullscreen.toggle(); b.blur(); }); });

  /* ---------- main menu ---------- */
  function coreChips() {
    return CFG.districts.filter((d) => d.core).map((d) => {
      const have = C.hasCore(d.core.id);
      return '<span class="ph-core' + (have ? ' on' : '') + '" style="--c:' + d.core.color + '" title="' + d.core.name + '">' + (have ? d.core.icon : '?') + '</span>';
    }).join('');
  }

  function renderMenu() {
    const done = C.step, total = C.total;
    $('#menu-bar-fill').style.width = C.percent() + '%';
    $('#menu-bar').setAttribute('aria-valuenow', String(C.percent()));
    $('#menu-count').textContent = done + ' / ' + total + ' CHALLENGES';
    $('#menu-pct').textContent = C.percent() + '%';
    $('#menu-chips').innerHTML =
      '<span class="ph-key' + (C.hasKey() ? ' on' : '') + '" title="Arcade Key">🔑</span>' +
      '<span class="ph-cores">' + coreChips() + '</span>' +
      '<span class="ph-stars">★ <b>' + C.totalStars() + '</b>/' + C.maxStars + '</span>';

    const next = C.current();
    $('#menu-next').innerHTML = next
      ? (done === 0 ? 'Your adventure begins with ' : 'Next up: ') + '<b>' + next.icon + ' ' + next.name + '</b>'
      : '<b>🏆 The Arcade World is restored! Replay games to earn more stars.</b>';

    const cont = $('#btn-continue');
    const started = done > 0;
    cont.disabled = !started;
    cont.innerHTML = started ? 'CONTINUE<span class="sub">' + (C.isComplete() ? 'Arcade Plaza' : next.name) + '</span>' : 'CONTINUE';
    cont.classList.toggle('primary', started);
    $('#btn-start').classList.toggle('primary', !started);
    $('#btn-finale').hidden = !C.isComplete();

    // journey: the 10 challenges grouped by district (informational: you play them from Arcade Plaza)
    const groups = [{ id: null, name: 'PAC-MAN INTRO', icon: '👾', color: '#ffd23f' }].concat(CFG.districts);
    $('#journey').innerHTML = groups.map((d) => {
      const list = C.stages.filter((s) => (d.id === null ? s.district === null : s.district === d.id));
      const open = list.length && !C.isLocked(list[0].id);
      const core = d.core;
      return '<div class="jr-group' + (open ? '' : ' locked') + '" style="--c:' + d.color + '">' +
        '<div class="jr-head"><span>' + d.icon + ' ' + d.name + '</span><span class="jr-core">' +
          (core ? (C.hasCore(core.id) ? core.icon + ' ' + core.name : '? ' + core.name) : (d.id === null ? (C.hasKey() ? '🔑 ARCADE KEY' : '? ARCADE KEY') : '')) + '</span></div>' +
        list.map((s) => {
          const st = C.isDone(s.id) ? 'done' : C.isLocked(s.id) ? 'locked' : 'current';
          return '<div class="jr-row ' + st + '"><span class="jr-ico">' + (st === 'locked' ? '🔒' : s.icon) + '</span><span class="jr-name">' + s.name + '</span>' +
            '<span class="jr-stars">' + (st === 'done' ? starsHtml(C.stars(s.id)) : st === 'current' ? '<b>▶ NEXT</b>' : '') + '</span></div>';
        }).join('') + '</div>';
    }).join('');
    refreshMute();
  }

  $('#btn-continue').addEventListener('click', () => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    if (C.step === 0) return;
    transition(() => (C.hasKey() ? enterPlaza({ highlight: C.current() && C.current().id }) : enterChallenge(C.stage('pacman'), 'campaign')));
  });
  $('#btn-start').addEventListener('click', () => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    const begin = () => transition(() => showStory());
    if (C.step === 0) return begin();
    confirmBox('START A NEW ADVENTURE?', 'You have saved progress (' + C.step + ' / ' + C.total + ' challenges, ' + C.totalStars() + ' stars). A new adventure <b>erases it</b>.<br><br>Use <b>CONTINUE</b> to keep your progress.',
      'YES, START OVER', () => { C.reset(); lastPortal = null; renderMenu(); begin(); });
  });
  $('#btn-finale').addEventListener('click', () => { if (!busy) { GS.audio.play('click'); transition(() => showVictory(false)); } });
  $('#btn-restart').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    confirmBox('RESTART ADVENTURE?', 'This permanently erases all <b>' + C.step + ' / ' + C.total + '</b> completed challenges, your Power Cores and <b>' + C.totalStars() + '</b> stars. This cannot be undone.',
      'YES, RESTART', () => { C.reset(); lastPortal = null; renderMenu(); toast('ADVENTURE RESET<br>The Arcade World is waiting.'); });
  });

  /* ---------- how to play ---------- */
  const HOWTO = [
    ['🏙️ Arcade Plaza', ['<b>Arrows / WASD</b> walk, <b>Enter / Space</b> enter a portal', '<b>Phone:</b> on-screen pad + ENTER button, or tap a glowing portal']],
    ['👾 Pac-Man Intro', ['<b>Arrows / WASD</b> or <b>swipe / pad</b>, <b>P</b> pause', 'Eat every dot. Glowing orbs zap the bots.']],
    ['❌🔢 Logic Lab', ['Tic Tac Toe: tap a cell (or keys 1-9)', 'Guess the Number: type 1-100, press Go']],
    ['✊🏓 Lucky Lane', ['Rock Paper Scissors: first to 3', 'Pong: <b>W/S</b>, mouse, or <b>drag a finger</b>; first to 5']],
    ['🃏🎹 Memory Garden', ['Memory Cards: match 8 pairs', 'Simon Says: repeat the sequence for 5 rounds']],
    ['🔨⚡ Reflex Factory', ['Whack-a-Mole: 15 hits in 30 seconds', 'Reaction Test: average 500 ms or faster']],
    ['🏃 Final Station', ['<b>← →</b> run, <b>Space</b> jump (hold = higher), <b>P</b> pause', 'Phone: run buttons + JUMP (use both thumbs)']]
  ];
  $('#btn-howto').addEventListener('click', () => {
    GS.audio.play('click');
    const o = GS.ui.overlay(document.body, {
      title: 'HOW TO PLAY', tone: 'global',
      text: 'Win the Pac-Man level for the <b>Arcade Key</b>, then walk Arcade Plaza: finish both games in a district to earn its <b>Power Core</b>. Stars (max 3) are optional bragging rights.',
      buttons: [{ label: 'GOT IT' }]
    });
    const box = el('div', 'howto', HOWTO.map((h) => '<div><h3>' + h[0] + '</h3>' + h[1].map((r) => '<div class="row">' + r + '</div>').join('') + '</div>').join(''));
    o.el.querySelector('.panel-text').after(box);
  });

  /* ---------- story intro ---------- */
  const STORY = [
    { art: '🌑', text: 'The ARCADE WORLD has lost its energy. The Arcade Core has gone dark!' },
    { art: '💎', text: 'Four POWER CORES are hidden in the districts. Win the games to find them.' },
    { art: '🔑', text: 'First, win the ARCADE KEY in the Pac-Man maze. Ready, hero?' }
  ];
  let storyPage = 0;
  function renderStory() {
    const p = STORY[storyPage];
    $('#story-art').textContent = p.art;
    $('#story-art').className = 'story-art pg' + storyPage;
    $('#story-text').textContent = p.text;
    $('#story-dots').innerHTML = STORY.map((_, i) => '<span class="' + (i === storyPage ? 'on' : '') + '"></span>').join('');
    $('#story-next').textContent = storyPage === STORY.length - 1 ? "LET'S GO ▶" : 'NEXT ▶';
  }
  function showStory() {
    stopCurrent();
    storyPage = 0; renderStory(); show('story');
    setTimeout(() => { try { $('#story-next').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
  }
  const storyDone = () => { if (!busy) transition(() => enterChallenge(C.stage('pacman'), 'campaign')); };
  $('#story-next').addEventListener('click', () => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('select');
    if (storyPage < STORY.length - 1) { storyPage++; renderStory(); } else storyDone();
  });
  $('#story-skip').addEventListener('click', () => { GS.audio.unlockContext(); GS.audio.play('click'); storyDone(); });

  /* ---------- game screen header ---------- */
  function header(title, name, practiceTag, backLabel) {
    $('#gt-stage').textContent = title;
    $('#gt-name').textContent = name;
    $('#gt-practice').hidden = !practiceTag;
    $('#gt-practice').textContent = practiceTag || 'PRACTICE';
    $('#btn-back').textContent = '◀ ' + backLabel;
    const bar = $('#seg-bar');
    bar.innerHTML = '';
    C.stages.forEach((s) => bar.appendChild(el('span', 'seg' + (C.isDone(s.id) ? ' done' : C.isCurrent(s.id) ? ' current' : ''))));
  }
  const padFor = (type) => (type === 'maze' ? 'maze' : type === 'platformer' ? 'platformer' : 'none');

  function updateTip() {
    const type = current && current.kind === 'challenge' ? current.stage.type : '';
    const portrait = window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
    $('#rotate-tip').hidden = !(document.body.classList.contains('touch') && portrait && !tipDismissed && ['platformer', 'maze'].includes(type));
  }
  $('#rotate-x').addEventListener('click', () => { tipDismissed = true; updateTip(); });
  if (window.matchMedia) { const mq = window.matchMedia('(orientation: portrait)'); (mq.addEventListener ? mq.addEventListener('change', updateTip) : mq.addListener(updateTip)); }

  function stopCurrent() {
    releasePad();
    if (current) {
      try { current.game.destroy(); } catch (e) { console.error(e); }
      current = null;
    }
    token++;                // invalidates any callback still held by the old game
    gameRoot.innerHTML = '';
  }

  /* ---------- Arcade Plaza ---------- */
  function enterPlaza(o) {
    o = o || {};
    if (!C.hasKey()) { showMenu(); return; }          // the plaza opens with the Arcade Key
    stopCurrent();
    const my = token;
    gameScreen.dataset.pad = 'plaza'; gameScreen.dataset.kind = 'plaza';
    header('ARCADE PLAZA', '🏙️ Walk to a glowing portal', null, 'MENU');
    show('game');
    const world = GS.world.create(gameRoot, {
      spawn: lastPortal, highlight: o.highlight || null, say: o.say || null,
      onEnter: (id) => { if (my === token) onPortal(id); }
    });
    current = { game: world, kind: 'plaza', token: my };
    if (!welcomed && !o.say) { welcomed = true; world.say('Welcome to ARCADE PLAZA! Enter the glowing portal. Collect all 4 Power Cores!', '🤖', 5200); }
    updateTip();
  }

  function onPortal(id) {
    lastPortal = id;
    if (id === 'maze-arcade') return openMazeArcade();
    const stage = C.stage(id);
    if (!stage || C.isLocked(stage.id)) return;       // the world already blocks locked portals; this is the safety net
    transition(() => enterChallenge(stage, C.isDone(stage.id) ? 'practice' : 'campaign'));
  }

  function openMazeArcade() {
    const levels = [{ stage: C.stage('pacman'), mode: 'practice', stars: C.stars('pacman'), name: 'Neon Alley' }].concat(
      C.bonus.map((b, i) => ({ stage: b, mode: 'bonus', stars: C.bonusStars(b.id), name: GS.MAZE_LEVELS[b.level].name })));
    GS.ui.overlay(document.body, {
      title: 'MAZE ARCADE', tone: 'global',
      text: 'Optional maze levels, just for fun and stars. They never change your campaign progress.',
      buttons: levels.map((l, i) => ({ label: (i + 1) + '. ' + l.name + ' ' + (l.stars ? '★'.repeat(l.stars) + '☆'.repeat(3 - l.stars) : '☆☆☆'), cls: i === 0 ? 'primary' : '', onClick: () => transition(() => enterChallenge(l.stage, l.mode)) }))
        .concat([{ label: 'BACK', cls: '' }])
    });
  }

  /* ---------- challenges ---------- */
  function enterChallenge(stage, mode) {
    if (!stage || !GS.games[stage.type]) { goBack(); return; }
    if (mode !== 'bonus') {
      if (C.isLocked(stage.id)) { goBack(); return; }   // hard guard: locked challenges never start
      if (C.isDone(stage.id)) mode = 'practice';
    }
    stopCurrent();
    const my = token;
    gameScreen.dataset.pad = padFor(stage.type); gameScreen.dataset.kind = 'challenge';
    const d = stage.district ? C.districtOf(stage.district) : null;
    header(mode === 'bonus' ? 'MAZE ARCADE' : 'CHALLENGE ' + (C.indexOf(stage.id) + 1) + ' / ' + C.total,
      stage.icon + ' ' + stage.name + (d ? ' - ' + d.name : ''), mode === 'practice' ? 'PRACTICE' : mode === 'bonus' ? 'BONUS' : null, C.hasKey() ? 'PLAZA' : 'MENU');
    show('game');
    const ctx = {
      stage, mode,
      exit() { if (my === token && !busy) transition(goBack); },
      onWin(result) { if (my === token) handleWin(stage, mode, result || {}); }
    };
    const game = GS.games[stage.type].create(gameRoot, ctx);
    current = { game, kind: 'challenge', stage, mode, token: my };
    updateTip();
  }

  function goBack() { if (C.hasKey()) enterPlaza({ highlight: null }); else showMenu(); }
  function showMenu() { stopCurrent(); renderMenu(); show('menu'); }

  $('#btn-back').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    if (current && current.game.pause && current.kind === 'challenge') current.game.pause();   // freeze first
    transition(() => { if (current && current.kind === 'plaza') showMenu(); else goBack(); });
  });

  /* ---------- winning a challenge ---------- */
  function handleWin(stage, mode, result) {
    if (busy) { const my = token; setTimeout(() => { if (my === token) handleWin(stage, mode, result); }, 300); return; }
    const rec = mode === 'bonus' ? C.recordBonus(stage.id, result) : C.record(stage.id, result);
    if (!rec || !rec.ok) { transition(goBack); return; }
    lastPortal = mode === 'bonus' || stage.id === 'pacman' ? (mode === 'bonus' ? 'maze-arcade' : null) : stage.id;
    transition(() => showResult(stage, mode, result, rec));
  }

  function showResult(stage, mode, result, rec) {
    stopCurrent();
    pendingResult = { stage, mode };
    const earned = GS.clamp(Math.round(result.stars || 1), 1, 3);
    const first = mode === 'campaign' && rec.first;
    $('#rs-kicker').textContent = mode === 'bonus' ? 'BONUS CLEARED!' : first ? 'CHALLENGE CLEARED!' : 'PRACTICE CLEARED!';
    $('#rs-icon').textContent = stage.icon;
    $('#rs-name').textContent = stage.name;
    $('#rs-summary').textContent = result.summary || '';
    $('#rs-label').textContent = '';
    const starEls = $$('#rs-stars .rs-star');
    starEls.forEach((s) => s.classList.remove('on'));
    const best = mode === 'bonus' ? C.bonusStars(stage.id) : rec.stars;
    const improved = !!rec.improved;

    let reward = '';
    if (first && rec.newKey) reward += '<div class="rw rw-key"><span class="rw-ico">🔑</span><div><b>ARCADE KEY EARNED!</b><br>Arcade Plaza is now open.</div></div>';
    if (rec.newCore) reward += '<div class="rw rw-core" style="--c:' + rec.newCore.color + '"><span class="rw-gem">' + rec.newCore.icon + '</span><div><b>' + rec.newCore.name + ' COLLECTED!</b><br>Both ' + C.districtOf(stage.district).name + ' games cleared.</div></div>';
    if (first && rec.newDistrict) reward += '<div class="rw rw-unlock"><span class="rw-ico">🔓</span><div><b>' + rec.newDistrict.name + ' UNLOCKED!</b><br>' + rec.newDistrict.tagline + '</div></div>';
    if (first && rec.complete) reward += '<div class="rw rw-unlock"><span class="rw-ico">🌟</span><div><b>ALL FOUR CORES READY!</b><br>Time to activate the Arcade Core.</div></div>';
    if (first && !rec.complete && !rec.newDistrict && !rec.newCore) { const nx = C.current(); if (nx) reward += '<div class="rw"><span class="rw-ico">▶</span><div><b>NEXT: ' + nx.name + '</b><br>' + nx.blurb + '</div></div>'; }
    else if (first && rec.newCore && !rec.newDistrict && !rec.complete) { const nx = C.current(); if (nx) reward += '<div class="rw"><span class="rw-ico">▶</span><div><b>NEXT: ' + nx.name + '</b></div></div>'; }
    if (!first) reward += '<div class="rw"><span class="rw-ico">ℹ️</span><div>' + (mode === 'bonus' ? 'Bonus level: your campaign progress is unchanged.' : 'Practice run: your campaign progress is unchanged.') + '</div></div>';
    $('#rs-reward').innerHTML = reward;
    $('#rs-bar').style.width = '0%';
    $('#rs-count').textContent = C.step + ' / ' + C.total + ' CHALLENGES - ★ ' + C.totalStars() + '/' + C.maxStars;

    const go = $('#rs-go'), again = $('#rs-again');
    if (first && rec.complete) go.textContent = 'ACTIVATE THE ARCADE CORE ▶';
    else if (first && rec.newKey) go.textContent = 'ENTER ARCADE PLAZA ▶';
    else go.textContent = '🗺 BACK TO ARCADE PLAZA ▶';
    again.hidden = best >= 3;
    again.textContent = '↺ TRY FOR ' + (best >= 2 ? '★★★' : '★★★');
    go.dataset.final = first && rec.complete ? '1' : '';
    show('result');

    // stars pop in one after another, then the rewards
    let t = 450;
    starEls.forEach((s, i) => {
      if (i < earned) setTimeout(() => { s.classList.add('on'); GS.audio.play('star'); }, t + i * 420);
    });
    const after = t + earned * 420 + 150;
    setTimeout(() => {
      $('#rs-label').textContent = earned + (earned === 1 ? ' STAR' : ' STARS') + (improved ? ' - NEW BEST!' : (best > earned ? ' (best: ' + best + ')' : '')) + (rec.newBest && !improved ? ' - NEW BEST SCORE!' : '');
      $('#rs-bar').style.width = C.percent() + '%';
      $('#rs-reward').classList.add('show');
      if (rec.newCore) GS.audio.play('core'); else if (first) GS.audio.play('unlock');
    }, after);
    setTimeout(() => { try { go.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 100);
  }

  $('#rs-go').addEventListener('click', (e) => {
    if (busy) return;
    GS.audio.unlockContext(); GS.audio.play('click');
    if (e.currentTarget.dataset.final) { transition(() => showVictory(true)); return; }
    const hl = C.current() && C.current().id;
    const cur = C.current();
    let say = null;
    if (cur && cur.district) { const d = C.districtOf(cur.district); say = { text: d.name + ': ' + d.tagline + ' Go to the glowing portal!', icon: d.icon, ms: 4800 }; }
    transition(() => { if (C.hasKey()) enterPlaza({ highlight: hl, say }); else showMenu(); });
  });
  $('#rs-again').addEventListener('click', () => {
    if (busy || !pendingResult) return;
    GS.audio.play('click');
    const { stage, mode } = pendingResult;
    transition(() => enterChallenge(stage, mode === 'bonus' ? 'bonus' : 'practice'));
  });

  /* ---------- final victory ---------- */
  function showVictory(animate) {
    stopCurrent();
    const stars = C.totalStars();
    const pct = C.percent();
    $('#v-text').textContent = stars >= 27 ? 'A near-perfect run! The Arcade World shines brighter than ever.'
      : stars >= 18 ? 'The four Power Cores power the Arcade Core once more. The whole world is cheering for you!'
      : 'You brought the lights back on! Replay games for more stars and a legendary rank.';
    $('#v-rank').textContent = stars >= 27 ? '★ LEGENDARY ARCADE CHAMPION ★' : 'ARCADE CHAMPION';
    $('#v-stats').innerHTML =
      '<div class="vs"><b>' + pct + '%</b><span>COMPLETE</span></div>' +
      '<div class="vs"><b>' + stars + '/' + C.maxStars + '</b><span>★ STARS</span></div>' +
      '<div class="vs"><b>' + C.cores().length + '/4</b><span>CORES</span></div>';
    $('#v-list').innerHTML = C.stages.map((s) => '<li><span>' + s.icon + ' ' + s.name + '</span><span class="vs-st">' + starsHtml(C.stars(s.id)) + '</span></li>').join('');
    const ring = $('#core-ring');
    ring.className = 'core-ring' + (animate ? ' play' : ' done');
    ring.innerHTML = CFG.districts.filter((d) => d.core).map((d, i) => '<span class="rg-core" style="--c:' + d.core.color + ';--i:' + i + '">' + d.core.icon + '</span>').join('') + '<span class="rg-big">⚡</span>';
    show('victory');
    if (animate) { GS.audio.play('core'); setTimeout(() => GS.audio.play('cheer'), 1500); } else GS.audio.play('cheer');
  }
  $('#v-map').addEventListener('click', () => { if (!busy) { GS.audio.play('click'); lastPortal = 'sky'; transition(() => enterPlaza({ say: { text: 'The Arcade Core is shining! Replay any game for more stars.', icon: '🏆', ms: 5200 } })); } });
  $('#v-menu').addEventListener('click', () => { if (!busy) { GS.audio.play('click'); transition(showMenu); } });
  $('#v-again').addEventListener('click', () => {
    if (busy) return;
    GS.audio.play('click');
    confirmBox('START A NEW ADVENTURE?', 'This erases your completed adventure, Power Cores and stars, and starts again from the Pac-Man intro.', 'YES, NEW ADVENTURE',
      () => { C.reset(); lastPortal = null; transition(() => { renderMenu(); showStory(); }); });
  });

  /* ---------- on-screen touch pad: re-uses the keyboard handlers of the games ---------- */
  const PAD_CODES = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'Space', interact: 'Enter' };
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
      if (btn.dataset.act === 'interact') { GS.audio.unlockContext(); }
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
    btn.addEventListener('mousedown', (e) => e.preventDefault());       // never steal focus from the game
  });

  /* pause countdown / action games when the tab is hidden; resume is up to the player */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && current && current.game.pause) current.game.pause();
    if (document.hidden) releasePad();
  });
  /* keep tabs in sync if another tab changes progress */
  window.addEventListener('storage', (e) => {
    if (e.key === CFG.storageKey && !current) { C.reload(); if (screens.menu.classList.contains('active')) renderMenu(); }
  });

  /* ---------- menu banner: Pac-Man chases dots with the ghosts on his tail, eats the power pellet, then chases them back ----------
   * It always animates (it is tiny, slow and decorative), so it is never empty - even with "reduce motion" switched on. */
  const banner = $('#banner');
  const bg = banner.getContext('2d');
  let bannerRaf = 0, bannerT = 0, bannerLast = 0;
  const GHOSTS = ['#ff3b3b', '#ffb8ff', '#19f9ff', '#ffb852'];
  const BR = 13, GAP = 32;                                  // sprite radius, spacing between ghosts
  function drawPac(x, y, dir, mouth) {
    bg.save(); bg.translate(x, y); bg.scale(dir, 1);
    bg.fillStyle = '#ffd23f'; bg.beginPath(); bg.moveTo(0, 0); bg.arc(0, 0, BR, mouth, Math.PI * 2 - mouth); bg.closePath(); bg.fill();
    bg.restore();
  }
  function drawGhost(x, y, color, dir, scared, flash, t) {
    bg.save(); bg.translate(x, y);
    bg.fillStyle = scared ? (flash ? '#ffffff' : '#2a35ff') : color;
    bg.beginPath(); bg.arc(0, -1, BR, Math.PI, 0);                 // round head
    const bottom = BR, h = 5, odd = Math.floor(t * 8) % 2;
    bg.lineTo(BR, bottom);
    for (let i = 0; i < 6; i++) bg.lineTo(BR - (i + 1) * (BR * 2 / 6), ((i + odd) % 2 === 0) ? bottom - h : bottom);   // wavy feet
    bg.closePath(); bg.fill();
    if (scared) {
      bg.fillStyle = flash ? '#ff2a2a' : '#ffd9c0';
      bg.fillRect(-6, -5, 3, 3); bg.fillRect(3, -5, 3, 3);                                   // frightened eyes
      for (let i = 0; i < 5; i++) bg.fillRect(-8 + i * 4, 4 + (i % 2) * -2, 3, 2);           // wavy mouth
    } else {
      bg.fillStyle = '#fff'; bg.fillRect(-9, -8, 7, 9); bg.fillRect(2, -8, 7, 9);            // eyes
      bg.fillStyle = '#1a2cff'; bg.fillRect(-7 + dir * 2, -4, 3, 5); bg.fillRect(4 + dir * 2, -4, 3, 5);
    }
    bg.restore();
  }
  function drawBanner(ts) {
    bannerRaf = requestAnimationFrame(drawBanner);
    const dt = Math.min(0.05, (ts - bannerLast) / 1000 || 0); bannerLast = ts;
    bannerT += dt;
    const W = banner.width, H = banner.height, cy = H / 2;
    const VA = 95, VG = 70, VP = 100, pellet = W - 50;
    const TA = (W + 190) / VA, TB = (W + 200) / VP;              // phase A: ghosts chase Pac-Man. phase B: Pac-Man chases the blue ghosts
    const t = bannerT % (TA + TB);
    bg.clearRect(0, 0, W, H);
    bg.font = '9px "Press Start 2P", monospace'; bg.textAlign = 'center';
    const mouth = 0.08 + 0.32 * Math.abs(Math.sin(bannerT * 12));
    if (t < TA) {
      const px = -30 + VA * t;
      bg.fillStyle = '#ffe9a8';
      for (let x = 14; x < W - 20; x += 22) if (x > px + 8 && Math.abs(x - pellet) > 12) bg.fillRect(x, cy - 2, 4, 4);   // dots not yet eaten
      if (px < pellet && Math.floor(bannerT * 4) % 2 === 0) { bg.fillStyle = '#ffd23f'; bg.beginPath(); bg.arc(pellet, cy, 6, 0, Math.PI * 2); bg.fill(); }
      GHOSTS.forEach((c, k) => drawGhost(px - 40 - k * GAP, cy, c, 1, false, false, bannerT + k));
      drawPac(px, cy, 1, mouth);
    } else {
      const tb = t - TA;
      const px = W + 30 + 3 * GAP + 40 - VP * tb;
      let popup = null;
      GHOSTS.forEach((c, k) => {
        const gx = W + 30 + k * GAP - VG * tb;
        const eaten = px <= gx + 8;
        if (!eaten) drawGhost(gx, cy, c, -1, true, tb > 3 && Math.floor(tb * 6) % 2 === 0, bannerT + k);
        else if (px - gx > -40) popup = { x: gx, txt: String(200 << (3 - k)) };
      });
      if (popup) { bg.fillStyle = '#19f9ff'; bg.fillText(popup.txt, popup.x, cy - BR - 4); }
      drawPac(px, cy, -1, mouth);
    }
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
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2, s = 60 + Math.random() * 130;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, col });
    }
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
    fwCanvas.width = Math.max(320, Math.round(window.innerWidth));
    fwCanvas.height = Math.max(320, Math.round(window.innerHeight));
    if (reduceMotion) return;
    fwLast = 0; fwRaf = requestAnimationFrame(fwFrame);
    burst();
    fwTimer = setInterval(burst, 900);
  }
  function stopFireworks() { cancelAnimationFrame(fwRaf); fwRaf = 0; clearInterval(fwTimer); sparks = []; }
  window.addEventListener('resize', () => { if (screens.victory.classList.contains('active')) { fwCanvas.width = window.innerWidth; fwCanvas.height = window.innerHeight; } });

  /* ---------- go ---------- */
  GS.ui.back = () => { if (!busy) $('#btn-back').click(); };     // intro panels offer a way out without needing the header
  GS.app = { renderMenu, toast };
  renderMenu();
  show('menu');
})();
