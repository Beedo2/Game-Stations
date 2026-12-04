/* GAME STATIONS - shared helpers: storage, sound, tiny UI toolkit, key mapping. */
(function () {
  'use strict';
  const GS = window.GS;

  /* ---------- storage (never throws; works even if localStorage is blocked) ---------- */
  GS.storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
  };

  /* ---------- small utilities ---------- */
  GS.rand = (n) => Math.floor(Math.random() * n);
  GS.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = GS.rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  /* ---------- sound (WebAudio chiptune beeps, no audio files needed) ---------- */
  GS.audio = (function () {
    let ctx = null;
    let muted = GS.storage.get(GS.CONFIG.muteKey, false) === true;
    let dotToggle = false;

    function ensure() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function tone(freq, dur, type, vol, delay, slideTo) {
      if (muted) return;
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol || 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.03);
    }
    function seq(freqs, step, dur, type, vol) {
      freqs.forEach((f, i) => tone(f, dur || step, type, vol, i * step));
    }
    const sfx = {
      click:  () => tone(620, 0.05, 'square', 0.04),
      dot:    () => { dotToggle = !dotToggle; tone(dotToggle ? 330 : 392, 0.05, 'square', 0.03); },
      power:  () => tone(220, 0.25, 'sawtooth', 0.06, 0, 880),
      eat:    () => seq([523, 784, 1047], 0.06, 0.08, 'square', 0.05),
      die:    () => tone(520, 0.9, 'sawtooth', 0.07, 0, 60),
      lose:   () => seq([392, 330, 262, 196], 0.14, 0.18, 'triangle', 0.08),
      win:    () => seq([523, 659, 784, 1047, 1319], 0.09, 0.14, 'square', 0.05),
      unlock: () => seq([392, 523, 659, 784, 1047, 784, 1047], 0.1, 0.16, 'square', 0.05),
      jump:   () => tone(300, 0.18, 'square', 0.05, 0, 720),
      coin:   () => seq([988, 1319], 0.06, 0.12, 'square', 0.04),
      stomp:  () => tone(180, 0.12, 'square', 0.06, 0, 90),
      place:  () => tone(440, 0.07, 'square', 0.05),
      cpu:    () => tone(330, 0.07, 'triangle', 0.06),
      flip:   () => tone(500, 0.06, 'triangle', 0.05),
      match:  () => seq([659, 880], 0.08, 0.12, 'square', 0.05),
      wrong:  () => tone(160, 0.2, 'sawtooth', 0.05),
      hot:    () => seq([784, 988], 0.07, 0.1, 'square', 0.04),
      cold:   () => tone(200, 0.15, 'triangle', 0.05),
      select: () => tone(740, 0.05, 'square', 0.035),
      start:  () => seq([392, 523, 659], 0.07, 0.1, 'square', 0.045),
      door:   () => seq([330, 440, 587], 0.06, 0.09, 'triangle', 0.06),
      star:   () => seq([880, 1175], 0.07, 0.14, 'square', 0.045),
      core:   () => seq([262, 392, 523, 659, 784, 1047, 1319], 0.08, 0.2, 'triangle', 0.07),
      cheer:  () => seq([523, 659, 784, 659, 784, 1047, 1319, 1568], 0.09, 0.15, 'square', 0.045),
      tick:   () => tone(900, 0.03, 'square', 0.03),
      go:     () => tone(1200, 0.18, 'square', 0.06),
      whack:  () => { tone(140, 0.1, 'square', 0.07, 0, 70); tone(900, 0.05, 'square', 0.03); },
      miss:   () => tone(120, 0.12, 'sawtooth', 0.03),
      bounce: () => tone(420, 0.05, 'square', 0.04),
      point:  () => seq([523, 392], 0.08, 0.12, 'square', 0.05),
      simon0: () => tone(262, 0.32, 'square', 0.05),
      simon1: () => tone(330, 0.32, 'square', 0.05),
      simon2: () => tone(392, 0.32, 'square', 0.05),
      simon3: () => tone(523, 0.32, 'square', 0.05)
    };
    return {
      play(name) { try { if (sfx[name]) sfx[name](); } catch (e) { /* audio must never break a game */ } },
      unlockContext: ensure,
      isMuted: () => muted,
      setMuted(m) { muted = !!m; GS.storage.set(GS.CONFIG.muteKey, muted); }
    };
  })();

  /* ---------- key mapping (also used by the on-screen touch pad) ---------- */
  GS.keyAction = function (e) {
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': return 'left';
      case 'ArrowRight': case 'KeyD': return 'right';
      case 'ArrowUp': case 'KeyW': return 'up';
      case 'ArrowDown': case 'KeyS': return 'down';
      case 'Space': return 'jump';
      case 'KeyP': case 'Escape': return 'pause';
      default: return null;
    }
  };
  GS.isTyping = (e) => !!(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));

  /* ---------- formatting / stars / fullscreen ---------- */
  GS.fmtTime = (sec) => String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
  GS.starText = (n, max) => '★'.repeat(n) + '☆'.repeat((max || 3) - n);
  GS.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  GS.fullscreen = {
    supported: () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen),
    active: () => !!(document.fullscreenElement || document.webkitFullscreenElement),
    toggle() {
      const d = document, r = d.documentElement;
      try {
        if (GS.fullscreen.active()) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
        else (r.requestFullscreen || r.webkitRequestFullscreen).call(r);
      } catch (e) { /* optional feature: ignore failures */ }
    }
  };

  /* ---------- tiny UI toolkit ---------- */
  GS.ui = {
    el(tag, cls, html) {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (html != null) e.innerHTML = html;
      return e;
    },

    /* Overlay panel inside `parent` (parent must be position:relative).
     * opts: title, text (html), controls [[keys, description]], buttons [{label, cls, onClick}], tone */
    overlay(parent, opts) {
      const el = GS.ui.el;
      const wrap = el('div', 'overlay ' + (opts.tone || ''));
      const panel = el('div', 'panel');
      if (opts.title) panel.appendChild(el('h2', 'panel-title', opts.title));
      if (opts.text) panel.appendChild(el('p', 'panel-text', opts.text));
      if (opts.controls) {
        const ul = el('ul', 'controls');
        opts.controls.forEach(([k, d]) => ul.appendChild(el('li', '', '<span class="keys">' + k + '</span><span class="desc">' + d + '</span>')));
        panel.appendChild(ul);
      }
      const row = el('div', 'panel-buttons');
      (opts.buttons || []).forEach((b, i) => {
        const btn = el('button', 'btn ' + (b.cls !== undefined ? b.cls : (i === 0 ? 'primary' : '')), b.label);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          GS.audio.play('click');
          wrap.remove();
          if (b.onClick) b.onClick();
        });
        row.appendChild(btn);
      });
      panel.appendChild(row);
      wrap.appendChild(panel);
      parent.appendChild(wrap);
      const first = row.querySelector('button');
      if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
      return { el: wrap, close() { wrap.remove(); } };
    },

    /* "How to play" panel shown before every game. */
    intro(parent, opts) {
      return GS.ui.overlay(parent, {
        title: opts.title,
        text: opts.text,
        controls: opts.controls,
        buttons: [{ label: opts.button || '▶ START', onClick: opts.onStart }]
          .concat(GS.ui.back ? [{ label: '◀ BACK', cls: '', onClick: GS.ui.back }] : [])
      });
    }
  };
})();
