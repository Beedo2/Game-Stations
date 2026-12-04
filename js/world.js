/* GAME STATIONS - Arcade Plaza: the explorable top-down world map.
 * Four themed districts around the Arcade Core, a Final Station gate at the top and the Maze Arcade at the bottom.
 * This module only DISPLAYS campaign state (it reads GS.campaign) and reports which portal the player entered
 * through opts.onEnter(id). It never changes progress.
 *
 *   const world = GS.world.create(root, { spawn: 'guess', highlight: 'rps', onEnter(id) {...} });
 *   world.refresh()  re-read campaign state      world.say(text, icon, ms)  show a short dialogue
 *   world.destroy()  remove DOM, listeners, animation frame
 * Controls: arrows / WASD to walk, Enter / Space to enter a portal, click or tap a portal to go straight in.
 * On touch devices the app's on-screen pad sends the same key events. */
(function () {
  'use strict';
  const GS = window.GS;
  const C = GS.campaign;
  const CFG = GS.CONFIG;
  const W = 448, H = 352;
  const SPEED = 82;
  const CX = 224, CY = 176;                                   // the Arcade Core monument

  const DIST_COLOR = { logic: '#19f9ff', lucky: '#ff2e97', garden: '#3dff8a', factory: '#ff9f1c', final: '#ffd23f', plaza: '#8a5cff' };

  /* Building body [x, y, w, h] and the door spot the player stands on. North buildings face down, south face up. */
  const PORTALS = [
    { id: 'tictactoe', dist: 'logic',   b: [28, 28, 64, 44],   door: [60, 90] },
    { id: 'guess',     dist: 'logic',   b: [112, 28, 64, 44],  door: [144, 90] },
    { id: 'rps',       dist: 'lucky',   b: [272, 28, 64, 44],  door: [304, 90] },
    { id: 'pong',      dist: 'lucky',   b: [356, 28, 64, 44],  door: [388, 90] },
    { id: 'memory',    dist: 'garden',  b: [272, 282, 64, 44], door: [304, 264] },
    { id: 'simon',     dist: 'garden',  b: [356, 282, 64, 44], door: [388, 264] },
    { id: 'whack',     dist: 'factory', b: [28, 282, 64, 44],  door: [60, 264] },
    { id: 'reaction',  dist: 'factory', b: [112, 282, 64, 44], door: [144, 264] },
    { id: 'sky',       dist: 'final',   b: [192, 8, 64, 44],   door: [224, 72] },
    { id: 'maze-arcade', dist: 'plaza', b: [192, 298, 64, 44], door: [224, 280], bonus: true, label: 'MAZE ARCADE', icon: '👾' }
  ];
  const ZONES = [
    { dist: 'logic',   name: 'LOGIC LAB',      x: 6,   y: 118, align: 'left' },
    { dist: 'lucky',   name: 'LUCKY LANE',     x: 442, y: 118, align: 'right' },
    { dist: 'garden',  name: 'MEMORY GARDEN',  x: 442, y: 240, align: 'right' },
    { dist: 'factory', name: 'REFLEX FACTORY', x: 6,   y: 240, align: 'left' }
  ];

  /* deterministic pseudo random so the decoration never changes between visits */
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- solid obstacles (buildings, monument, trees, crates, cabinets, terminals) ---------- */
  const DECOR_SOLIDS = [
    [CX - 17, CY - 17, 34, 34],                                   // Arcade Core monument
    [246, 206, 14, 14], [424, 214, 14, 14], [250, 306, 14, 14], [430, 318, 14, 14], [348, 214, 14, 14],  // trees
    [14, 214, 14, 14], [30, 214, 14, 14], [14, 230, 14, 14], [180, 212, 14, 14],                       // crates
    [240, 106, 14, 20], [424, 110, 14, 20],                                                               // arcade cabinets
    [12, 110, 14, 14], [194, 118, 14, 14]                                                                 // terminals
  ];
  const SOLIDS = PORTALS.map((p) => p.b).concat(DECOR_SOLIDS);

  /* ---------- static background (drawn once) ---------- */
  function buildStatic() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const r = rng(7);
    const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

    /* zone floors */
    R(0, 0, 224, 176, '#08143a');                                    // lab
    for (let x = 0; x < 224; x += 16) R(x, 0, 1, 176, 'rgba(25,249,255,0.10)');
    for (let y = 0; y < 176; y += 16) R(0, y, 224, 1, 'rgba(25,249,255,0.10)');
    for (let i = 0; i < 26; i++) R(Math.floor(r() * 14) * 16 + 4, Math.floor(r() * 11) * 16 + 4, 8, 2, 'rgba(25,249,255,0.22)');
    R(224, 0, 224, 176, '#1a0a36');                                  // lane
    for (let y = 0; y < 176; y += 16) for (let x = 224; x < 448; x += 16) if (((x / 16 + y / 16) | 0) % 2 === 0) R(x, y, 16, 16, 'rgba(255,46,151,0.07)');
    R(224, 176, 224, 176, '#062820');                                // garden
    for (let i = 0; i < 90; i++) { const x = 224 + Math.floor(r() * 224), y = 176 + Math.floor(r() * 176); R(x, y, 2, 3, 'rgba(61,255,138,0.28)'); R(x + 3, y + 1, 1, 2, 'rgba(25,249,255,0.2)'); }
    R(0, 176, 224, 176, '#2a1208');                                  // factory
    for (let x = 0; x < 224; x += 32) for (let y = 176; y < 352; y += 32) { R(x + 2, y + 2, 2, 2, 'rgba(255,159,28,0.35)'); R(x + 28, y + 28, 2, 2, 'rgba(255,159,28,0.35)'); }

    /* district edge bands */
    for (let x = 100; x < 214; x += 22) { R(x, 4, 18, 12, '#0b2a5a'); R(x + 2, 6, 14, 8, '#19f9ff'); R(x + 2, 6, 14, 2, '#9dfcff'); }      // lab monitors
    for (let x = 232; x < 440; x += 10) { R(x, 4, 4, 4, ((x / 10) | 0) % 2 ? '#ffd23f' : '#ff2e97'); }                                     // lane marquee
    for (let x = 232; x < 440; x += 14) { R(x, 336, 12, 14, '#0e5a32'); R(x + 1, 334, 10, 4, '#1c8a4c'); }                                  // garden hedge
    for (let x = 4; x < 214; x += 26) { R(x, 338, 22, 8, '#5a3a22'); R(x, 338, 22, 2, '#ff9f1c'); R(x + 4, 342, 3, 3, '#2a1208'); }          // factory pipes

    /* paths */
    const path = (x, y, w, h) => { R(x, y, w, h, '#2d2a72'); R(x, y, w, 2, '#4b47a8'); R(x, y + h - 2, w, 2, '#1c1a52'); for (let i = x + 4; i < x + w; i += 12) for (let j = y + 6; j < y + h - 4; j += 10) R(i, j, 2, 2, 'rgba(255,255,255,0.10)'); };
    path(14, 164, 420, 24);                                            // main east-west road
    path(212, 52, 24, 252);                                            // main north-south road
    PORTALS.forEach((p) => {
      const [dx, dy] = p.door;
      if (dy < CY) path(dx - 8, dy - 12, 16, CY - dy + 12);
      else path(dx - 8, CY, 16, dy - CY + 12);
    });
    /* plaza circle */
    g.fillStyle = '#3a37a0'; g.beginPath(); g.arc(CX, CY, 46, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#26237a'; g.beginPath(); g.arc(CX, CY, 38, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(25,249,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(CX, CY, 46, 0, Math.PI * 2); g.stroke();

    /* decorations */
    const tree = (x, y) => { R(x + 5, y + 8, 4, 6, '#5a3a22'); g.fillStyle = '#1c8a4c'; g.beginPath(); g.arc(x + 7, y + 5, 8, 0, 7); g.fill(); g.fillStyle = '#3dff8a'; g.beginPath(); g.arc(x + 5, y + 3, 4, 0, 7); g.fill(); };
    [[246, 206], [424, 214], [250, 306], [430, 318], [348, 214]].forEach((t) => tree(t[0], t[1]));
    const crate = (x, y) => { R(x, y, 14, 14, '#8a5a2c'); R(x, y, 14, 2, '#c58a4a'); R(x + 2, y + 2, 10, 10, '#6e4520'); R(x + 3, y + 3, 8, 1, '#c58a4a'); R(x + 6, y + 2, 2, 10, '#c58a4a'); };
    [[14, 214], [30, 214], [14, 230], [180, 212]].forEach((t) => crate(t[0], t[1]));
    const cabinet = (x, y) => { R(x, y, 14, 20, '#3a1370'); R(x + 1, y + 2, 12, 8, '#ff2e97'); R(x + 3, y + 4, 8, 4, '#ffd23f'); R(x + 3, y + 13, 3, 3, '#19f9ff'); R(x + 9, y + 13, 3, 3, '#3dff8a'); };
    cabinet(240, 106); cabinet(424, 110);
    const term = (x, y) => { R(x, y, 14, 14, '#0b2a5a'); R(x + 1, y + 1, 12, 8, '#19f9ff'); R(x + 3, y + 3, 6, 1, '#08143a'); R(x + 3, y + 5, 4, 1, '#08143a'); R(x + 5, y + 10, 4, 4, '#2d4a8a'); };
    term(12, 110); term(194, 118);
    /* lamps along the roads */
    [[200, 150], [248, 150], [200, 202], [248, 202], [200, 100], [248, 100]].forEach((l) => { R(l[0], l[1], 2, 10, '#555a9e'); R(l[0] - 2, l[1] - 3, 6, 4, '#ffd23f'); });
    return c;
  }

  /* ---------- the world ---------- */
  function create(root, opts) {
    opts = opts || {};
    const el = GS.ui.el;
    const wrap = el('div', 'game-wrap plaza');
    wrap.innerHTML =
      '<div class="plaza-hud">' +
        '<div class="ph-top">' +
          '<div class="ph-obj"><span class="ph-tag">OBJECTIVE</span><span class="ph-text" data-obj></span></div>' +
          '<div class="ph-items"><span class="ph-key" data-key title="Arcade Key">🔑</span><span class="ph-cores" data-cores></span><span class="ph-stars" title="Total stars">★ <b data-stars>0</b>/' + C.maxStars + '</span></div>' +
        '</div>' +
        '<div class="ph-prog"><div class="bar small-bar"><div class="bar-fill" data-fill></div></div><span class="ph-pct" data-pct>0%</span></div>' +
      '</div>' +
      '<div class="canvas-box plaza-box" style="--ratio:' + (W / H).toFixed(4) + '">' +
        '<canvas width="' + W + '" height="' + H + '" aria-label="Arcade Plaza world map"></canvas>' +
        '<div class="dialog" data-dialog hidden><span class="dlg-icon" data-dlg-icon>🤖</span><span class="dlg-text" data-dlg-text></span></div>' +
      '</div>';
    root.appendChild(wrap);
    const $ = (s) => wrap.querySelector(s);
    const canvas = $('canvas'), g = canvas.getContext('2d');
    const dialogEl = $('[data-dialog]'), dlgText = $('[data-dlg-text]'), dlgIcon = $('[data-dlg-icon]');
    const bg = buildStatic();

    /* ---------- state ---------- */
    let t = 0, last = 0, raf = 0, destroyed = false, entering = null, dlgTimer = 0;
    let highlight = opts.highlight || null, hlUntil = 6;
    const held = { left: false, right: false, up: false, down: false };
    const start = (() => { const p = PORTALS.find((q) => q.id === opts.spawn); return p ? { x: p.door[0], y: p.door[1] + (p.door[1] < CY ? 12 : -12) } : { x: CX, y: CY + 56 }; })();
    const me = { x: start.x, y: start.y, face: 0, moving: false };
    const shake = {};
    const parts = [];
    const rr = rng(99);
    for (let i = 0; i < 34; i++) parts.push({ x: rr() * W, y: rr() * H, vx: (rr() - 0.5) * 8, vy: (rr() - 0.5) * 8, ph: rr() * 6, s: 1 + (rr() > 0.7 ? 1 : 0) });
    const smoke = [];

    /* ---------- state from the campaign ---------- */
    const stateOf = (p) => {
      if (p.bonus) return 'open';
      const s = C.stage(p.id);
      return C.isDone(s.id) ? 'done' : C.isLocked(s.id) ? 'locked' : 'current';
    };
    const nameOf = (p) => (p.bonus ? p.label : C.stage(p.id).short.toUpperCase());

    function refresh() {
      const cur = C.current();
      const d = cur && cur.district ? C.districtOf(cur.district) : null;
      $('[data-obj]').textContent = C.isComplete()
        ? 'Arcade World restored! Replay any game to earn more stars.'
        : cur ? (d ? d.name + ' › ' + cur.name : cur.name) + (cur.district === 'final' ? ' - restore the Arcade Core!' : '') : '';
      $('[data-fill]').style.width = C.percent() + '%';
      $('[data-pct]').textContent = C.percent() + '%';
      $('[data-stars]').textContent = C.totalStars();
      $('[data-key]').classList.toggle('on', C.hasKey());
      const cores = wrap.querySelector('[data-cores]');
      cores.innerHTML = CFG.districts.filter((x) => x.core).map((x) => {
        const have = C.hasCore(x.core.id);
        return '<span class="ph-core' + (have ? ' on' : '') + '" style="--c:' + x.core.color + '" title="' + x.core.name + (have ? '' : ' (not collected)') + '">' + (have ? x.core.icon : '?') + '</span>';
      }).join('');
    }

    function say(text, icon, ms) {
      dlgText.textContent = text; dlgIcon.textContent = icon || '🤖';
      dialogEl.classList.toggle('top', me.y > CY);                // sit on the opposite half from the player
      dialogEl.hidden = false; dialogEl.classList.remove('pop'); void dialogEl.offsetWidth; dialogEl.classList.add('pop');
      clearTimeout(dlgTimer);
      dlgTimer = setTimeout(() => { dialogEl.hidden = true; }, ms || 4200);
    }

    /* ---------- movement + collision ---------- */
    const HB = 5;                                                    // half size of the player's hitbox
    const blocked = (x, y) => {
      if (x < HB + 4 || x > W - HB - 4 || y < HB + 4 || y > H - HB - 4) return true;
      for (let i = 0; i < SOLIDS.length; i++) {
        const s = SOLIDS[i];
        if (x + HB > s[0] && x - HB < s[0] + s[2] && y + HB > s[1] && y - HB < s[1] + s[3]) return true;
      }
      return false;
    };

    function nearPortal() {
      let best = null, bd = 24;
      PORTALS.forEach((p) => {
        const d = Math.hypot(me.x - p.door[0], me.y - p.door[1]);
        if (d < bd) { bd = d; best = p; }
      });
      return best;
    }

    function tryEnter(p) {
      if (entering || destroyed) return;
      const st = stateOf(p);
      if (st === 'locked') {
        shake[p.id] = 0.45; GS.audio.play('wrong');
        const need = C.current();
        say(p.dist === 'final' ? 'The gate needs all FOUR Power Cores. ' + C.cores().length + '/4 collected.' : 'Locked! Finish ' + (need ? need.name : 'the earlier challenge') + ' first.', '🔒');
        return;
      }
      GS.audio.unlockContext(); GS.audio.play('door');
      highlight = null;
      entering = { p, k: 0, fx: me.x, fy: me.y };
    }

    function interact() { const p = nearPortal(); if (p) tryEnter(p); else if (Math.hypot(me.x - CX, me.y - CY) < 40) monumentTalk(); }

    function monumentTalk() {
      const n = C.cores().length;
      if (C.isComplete()) say('The Arcade Core is shining again. Thank you, hero!', '🏆');
      else if (n >= 4) say('All four Power Cores found! Hurry to the FINAL STATION at the top!', '🏁');
      else say('The Arcade Core is asleep. Bring it ' + (4 - n) + ' more Power Core' + (4 - n === 1 ? '' : 's') + '.', '🤖');
    }

    /* ---------- input ---------- */
    const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
    function onKeyDown(e) {
      if (GS.isTyping(e)) return;
      const k = KEYMAP[e.code];
      if (k) { held[k] = true; e.preventDefault(); return; }
      if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && !(e.target && e.target.tagName === 'BUTTON')) {
        e.preventDefault();
        if (!e.repeat) interact();
      }
    }
    function onKeyUp(e) { const k = KEYMAP[e.code]; if (k) held[k] = false; }
    function onBlur() { held.left = held.right = held.up = held.down = false; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    /* tap / click a portal (or the monument) to go straight there */
    function onClick(e) {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
      const pad = Math.max(8, 20 / (r.width / W));                  // always at least ~20 screen px of slack
      let hit = null;
      PORTALS.forEach((p) => {
        const b = p.b, dx = p.door[0], dy = p.door[1];
        const inBody = x > b[0] - 4 && x < b[0] + b[2] + 4 && y > b[1] - 4 && y < b[1] + b[3] + 4;
        const inDoor = Math.hypot(x - dx, y - dy) < pad + 8;
        if (inBody || inDoor) hit = p;
      });
      if (hit) {
        const near = Math.hypot(me.x - hit.door[0], me.y - hit.door[1]) < 24;
        if (near) tryEnter(hit);
        else {
          const st = stateOf(hit);
          if (st === 'locked') tryEnter(hit);
          else { me.x = me.x; entering = null; entering = { p: hit, k: 0, fx: me.x, fy: me.y, dash: true }; GS.audio.play('door'); highlight = null; }
        }
      } else if (Math.hypot(x - CX, y - CY) < 34) monumentTalk();
    }
    canvas.addEventListener('click', onClick);

    /* ---------- update ---------- */
    function update(dt) {
      if (entering) {
        entering.k += dt / (entering.dash ? 0.34 : 0.25);
        const p = entering.p, k = Math.min(1, entering.k), e = k * k * (3 - 2 * k);
        me.x = entering.fx + (p.door[0] - entering.fx) * e; me.y = entering.fy + (p.door[1] - entering.fy) * e;
        if (entering.k >= 1 && !entering.done) { entering.done = true; const id = p.id; setTimeout(() => { if (!destroyed && opts.onEnter) opts.onEnter(id); }, 120); setTimeout(() => { entering = null; }, 700); }
        return;
      }
      let dx = (held.right ? 1 : 0) - (held.left ? 1 : 0), dy = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      me.moving = !!(dx || dy);
      if (me.moving) {
        const len = Math.hypot(dx, dy); dx /= len; dy /= len;
        me.face = Math.atan2(dy, dx);
        const nx = me.x + dx * SPEED * dt, ny = me.y + dy * SPEED * dt;
        if (!blocked(nx, me.y)) me.x = nx;
        if (!blocked(me.x, ny)) me.y = ny;
      }
      if (hlUntil > 0) { hlUntil -= dt; if (hlUntil <= 0) highlight = null; }
      for (const k in shake) { shake[k] -= dt; if (shake[k] <= 0) delete shake[k]; }
      parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0; });
      if (Math.random() < dt * 3) smoke.push({ x: 40 + Math.random() * 130, y: 280, t: 0 });
      for (let i = smoke.length - 1; i >= 0; i--) { smoke[i].t += dt; smoke[i].y -= 10 * dt; if (smoke[i].t > 2) smoke.splice(i, 1); }
    }

    /* ---------- drawing ---------- */
    const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
    const text = (s, x, y, col, size, align) => { g.font = (size || 7) + 'px "Press Start 2P", monospace'; g.textAlign = align || 'center'; g.fillStyle = '#000'; g.fillText(s, x + 1, y + 1); g.fillStyle = col; g.fillText(s, x, y); };
    const star = (x, y, on, s) => { g.fillStyle = on ? '#ffd23f' : '#3a3d78'; const h = s || 3; R(x - h, y - 1, h * 2 + 1, 3, g.fillStyle); R(x - 1, y - h, 3, h * 2 + 1, g.fillStyle); };
    const gem = (x, y, col, filled) => { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 4, y); g.lineTo(x, y + 5); g.lineTo(x - 4, y); g.closePath(); if (filled) { g.fillStyle = col; g.fill(); } g.strokeStyle = filled ? '#fff' : '#555a9e'; g.lineWidth = 1; g.stroke(); };

    function drawPortal(p) {
      const st = stateOf(p), col = DIST_COLOR[p.dist], b = p.b;
      const sx = shake[p.id] ? Math.sin(t * 60) * 2 : 0;
      const locked = st === 'locked', current = st === 'current';
      const x = b[0] + sx, y = b[1], w = b[2], h = b[3];
      const north = p.door[1] < CY;
      // building body
      g.save();
      if (locked) g.globalAlpha = 0.55;
      R(x, y, w, h, locked ? '#2a2c52' : '#16124a');
      R(x, y, w, 12, locked ? '#454a7a' : col);                                  // roof band
      R(x, y + 10, w, 2, 'rgba(0,0,0,0.35)');
      for (let i = 0; i < 4; i++) { const on = !locked && (((t * 2 + i * 1.3 + b[0]) | 0) % 5 !== 0); R(x + 6 + i * 14, y + 18, 8, 7, on ? '#ffe9a8' : '#2b2f60'); }
      R(x, north ? y + h - 4 : y, w, 4, locked ? '#34386a' : 'rgba(255,255,255,0.14)');
      // sign: emoji icon on the roof
      g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff';
      g.fillText(p.icon || C.stage(p.id).icon, x + w / 2, y + 36 + (north ? 0 : 0));
      g.restore();
      // door pad
      const [dx, dy] = p.door;
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      if (current || st === 'open') {
        g.globalAlpha = 0.25 + 0.35 * pulse; R(dx - 17, dy - 12, 34, 24, col); g.globalAlpha = 1;
        R(dx - 13, dy - 8, 26, 16, '#0b0a1f'); R(dx - 13, dy - 8, 26, 2, col); R(dx - 13, dy + 6, 26, 2, col); R(dx - 13, dy - 8, 2, 16, col); R(dx + 11, dy - 8, 2, 16, col);
        g.globalAlpha = 0.5 + 0.5 * pulse; R(dx - 9, dy - 4, 18, 8, col); g.globalAlpha = 1;
        // bobbing arrow towards the door
        const ay = (north ? dy - 22 : dy + 22) + Math.sin(t * 6) * 2;
        g.fillStyle = col; g.beginPath(); if (north) { g.moveTo(dx - 5, ay - 4); g.lineTo(dx + 5, ay - 4); g.lineTo(dx, ay + 3); } else { g.moveTo(dx - 5, ay + 4); g.lineTo(dx + 5, ay + 4); g.lineTo(dx, ay - 3); } g.fill();
      } else if (st === 'done') {
        R(dx - 13, dy - 8, 26, 16, '#0b2a1a'); R(dx - 13, dy - 8, 26, 2, '#3dff8a'); R(dx - 13, dy + 6, 26, 2, '#3dff8a'); R(dx - 13, dy - 8, 2, 16, '#3dff8a'); R(dx + 11, dy - 8, 2, 16, '#3dff8a');
        R(dx - 5, dy, 3, 3, '#3dff8a'); R(dx - 3, dy + 2, 3, 3, '#3dff8a'); R(dx, dy, 3, 3, '#3dff8a'); R(dx + 2, dy - 2, 3, 3, '#3dff8a'); R(dx + 4, dy - 4, 3, 3, '#3dff8a');
      } else {
        R(dx - 13, dy - 8, 26, 16, '#1a1c3a'); R(dx - 13, dy - 8, 26, 2, '#454a7a'); R(dx - 13, dy + 6, 26, 2, '#454a7a'); R(dx - 13, dy - 8, 2, 16, '#454a7a'); R(dx + 11, dy - 8, 2, 16, '#454a7a');
        R(dx - 4, dy - 1, 8, 6, '#8087c0'); g.strokeStyle = '#8087c0'; g.lineWidth = 2; g.beginPath(); g.arc(dx, dy - 2, 3, Math.PI, 0); g.stroke();   // padlock
      }
      // label + stars
      const ly = north ? dy + 22 : dy - 18;
      text(nameOf(p), dx, ly, locked ? '#6a6fa6' : (st === 'done' ? '#c9ffe0' : '#fff'), 6);
      if (!p.bonus) {
        const n = C.stars(p.id);
        for (let i = 0; i < 3; i++) star(dx - 9 + i * 9, ly + (north ? 9 : -9), i < n, 3);
      }
      if (highlight === p.id && current) { if (((t * 3) | 0) % 2 === 0) text('NEW!', dx, north ? dy - 30 : dy + 34, '#ffd23f', 7); }
    }

    function drawMonument() {
      const n = C.cores().length, done = C.isComplete();
      R(CX - 14, CY - 8, 28, 22, '#2b2780'); R(CX - 14, CY - 8, 28, 3, '#6b66d6'); R(CX - 14, CY + 11, 28, 3, '#17135a');
      const sock = [[CX - 9, CY + 3], [CX - 3, CY + 3], [CX + 3, CY + 3], [CX + 9, CY + 3]];
      CFG.districts.filter((d) => d.core).forEach((d, i) => { const have = C.hasCore(d.core.id); R(sock[i][0] - 2, sock[i][1] - 2, 5, 5, have ? d.core.color : '#0b0a1f'); if (have) { g.globalAlpha = 0.4 + 0.3 * Math.sin(t * 4 + i); R(sock[i][0] - 3, sock[i][1] - 3, 7, 7, d.core.color); g.globalAlpha = 1; } });
      // the big orb on top
      const oy = CY - 16 + Math.sin(t * 2) * 1.5;
      const hue = done ? (t * 90) % 360 : 0;
      g.beginPath(); g.arc(CX, oy, 9, 0, Math.PI * 2);
      g.fillStyle = done ? 'hsl(' + hue + ',100%,60%)' : (n >= 4 ? '#ffd23f' : '#3a3d78'); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke();
      if (done || n >= 4) { g.globalAlpha = 0.18 + 0.12 * Math.sin(t * 4); g.beginPath(); g.arc(CX, oy, 20 + Math.sin(t * 3) * 3, 0, 7); g.fillStyle = done ? 'hsl(' + hue + ',100%,60%)' : '#ffd23f'; g.fill(); g.globalAlpha = 1; }
      if (n < 4 && !done) { text('Z', CX + 12, oy - 6 - ((t * 6) % 6), '#8a8fd0', 6); }
    }

    function drawPlayer() {
      const x = Math.round(me.x), y = Math.round(me.y);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x, y + 6, 6, 2.5, 0, 0, 7); g.fill();
      const mouth = me.moving ? 0.12 + 0.3 * Math.abs(Math.sin(t * 14)) : 0.1;
      const scale = entering ? Math.max(0.2, 1 - entering.k * 0.8) : 1;
      g.save(); g.translate(x, y); g.scale(scale, scale);
      g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 7, me.face + mouth * Math.PI, me.face + (2 - mouth) * Math.PI); g.closePath(); g.fill();
      g.fillStyle = '#0b0a1f'; g.beginPath(); g.arc(Math.cos(me.face - 1.1) * 3.6, Math.sin(me.face - 1.1) * 3.6 - 1, 1.1, 0, 7); g.fill();
      g.restore();
      if (!entering) {
        const p = nearPortal();
        if (p) {
          const st = stateOf(p);
          const touch = document.body.classList.contains('touch');
          text(st === 'locked' ? '🔒 LOCKED' : (touch ? 'TAP ENTER' : 'PRESS ENTER'), x, y - 14, st === 'locked' ? '#ff8aa6' : '#ffd23f', 6);
        }
      }
    }

    function draw() {
      g.drawImage(bg, 0, 0);
      // ambient sparkle + smoke
      parts.forEach((p) => {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.6 + p.ph));
        const zone = p.x < 224 ? (p.y < 176 ? '#19f9ff' : '#ffb347') : (p.y < 176 ? '#ff7ac6' : '#8dffb8');
        g.globalAlpha = tw * 0.7; R(p.x, p.y, p.s, p.s, zone);
      });
      g.globalAlpha = 1;
      smoke.forEach((s) => { g.globalAlpha = 0.35 * (1 - s.t / 2); R(s.x + Math.sin(s.t * 3) * 3, s.y, 5, 5, '#c9b9a8'); });
      g.globalAlpha = 1;
      // zone captions with the district core socket
      ZONES.forEach((z) => {
        const d = C.districtOf(z.dist), done = C.districtDone(z.dist), unlocked = C.districtUnlocked(z.dist);
        const n = C.districtStages(z.dist).filter((s) => C.isDone(s.id)).length;
        const col = unlocked ? DIST_COLOR[z.dist] : '#6a6fa6';
        const label = z.name + ' ' + n + '/2';
        text(label, z.x, z.y, col, 6, z.align);
        const gx = z.align === 'left' ? z.x + label.length * 6 + 8 : z.x - label.length * 6 - 8;
        gem(gx, z.y - 3, d.core.color, done);
      });
      drawMonument();
      PORTALS.forEach(drawPortal);
      drawPlayer();
      // plaza title
      text('ARCADE PLAZA', CX, 205, 'rgba(255,255,255,0.55)', 6);
    }

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
      t += dt;
      update(dt);
      draw();
    }

    refresh();
    raf = requestAnimationFrame(frame);
    if (opts.say) say(opts.say.text, opts.say.icon, opts.say.ms);

    return {
      refresh, say,
      pause() { onBlur(); },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        clearTimeout(dlgTimer);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        canvas.removeEventListener('click', onClick);
        wrap.remove();
      }
    };
  }

  GS.world = { create, PORTALS, W, H };
})();
