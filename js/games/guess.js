/* GAME STATIONS - Station 2: Guess the Number.
 * Secret number 1-100, 7 attempts (always enough with a smart strategy). Hot/cold feedback after every guess.
 * Failing only starts a fresh round of this station. */
(function () {
  'use strict';
  const GS = window.GS;
  const MIN = 1, MAX = 100, MAX_TRIES = 7;

  function feedback(diff) {
    if (diff <= 2)  return { text: 'SCORCHING! Almost there!', cls: 'hot3', heat: 100 };
    if (diff <= 5)  return { text: 'Very close!', cls: 'hot2', heat: 85 };
    if (diff <= 12) return { text: 'Close', cls: 'hot1', heat: 65 };
    if (diff <= 25) return { text: 'Warm', cls: 'warm', heat: 45 };
    if (diff <= 45) return { text: 'Cold', cls: 'cold', heat: 25 };
    return { text: 'Freezing - far away!', cls: 'frozen', heat: 8 };
  }

  function create(root, ctx) {
    const wrap = GS.ui.el('div', 'game-wrap station guess');
    wrap.innerHTML =
      '<div class="station-title">GUESS THE NUMBER</div>' +
      '<div class="guess-range">I picked a number from <b>' + MIN + '</b> to <b>' + MAX + '</b></div>' +
      '<div class="gs-hud"><div class="hud-item">ROUND <b data-round>1</b></div><div class="attempts" data-pips></div></div>' +
      '<div class="meter" title="Hot / cold meter"><div class="meter-fill" data-meter></div></div>' +
      '<div class="guess-msg" data-msg>Make your first guess!</div>' +
      '<form class="guess-form" data-form autocomplete="off">' +
        '<input class="guess-input" data-input type="number" inputmode="numeric" enterkeyhint="go" pattern="[0-9]*" min="' + MIN + '" max="' + MAX + '" placeholder="1-100" aria-label="Your guess">' +
        '<button class="btn primary" type="submit">GUESS</button>' +
      '</form>' +
      '<div class="range-hint" data-hint></div>' +
      '<ul class="history" data-history></ul>';
    root.appendChild(wrap);

    const $ = (s) => wrap.querySelector(s);
    const pipsEl = $('[data-pips]'), meterEl = $('[data-meter]'), msgEl = $('[data-msg]');
    const inputEl = $('[data-input]'), hintEl = $('[data-hint]'), histEl = $('[data-history]'), roundEl = $('[data-round]');

    let secret, tries, lo, hi, round = 1, over = false, destroyed = false, finished = false;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function renderPips() {
      pipsEl.innerHTML = '';
      for (let i = 0; i < MAX_TRIES; i++) pipsEl.appendChild(GS.ui.el('span', 'pip' + (i < tries ? ' used' : '')));
    }
    function setMsg(text, cls) { msgEl.textContent = text; msgEl.className = 'guess-msg ' + (cls || ''); }
    function newRound() {
      secret = MIN + GS.rand(MAX - MIN + 1);
      tries = 0; lo = MIN; hi = MAX; over = false;
      histEl.innerHTML = '';
      meterEl.style.width = '0%'; meterEl.className = 'meter-fill';
      roundEl.textContent = round;
      setMsg('Make your first guess!', '');
      hintEl.textContent = 'Range: ' + lo + ' - ' + hi;
      inputEl.value = ''; inputEl.disabled = false;
      renderPips();
      try { inputEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }

    function submit(ev) {
      ev.preventDefault();
      if (over) return;
      GS.audio.unlockContext();
      const raw = inputEl.value.trim();
      const n = Number(raw);
      if (raw === '' || !Number.isInteger(n) || n < MIN || n > MAX) {
        setMsg('Enter a whole number from ' + MIN + ' to ' + MAX + '.', 'warn');
        GS.audio.play('wrong');
        inputEl.classList.remove('shake'); void inputEl.offsetWidth; inputEl.classList.add('shake');
        return;
      }
      tries++;
      renderPips();
      const li = GS.ui.el('li', '');
      if (n === secret) {
        over = true;
        li.className = 'ok'; li.innerHTML = '<b>' + n + '</b> ✔ correct';
        histEl.prepend(li);
        meterEl.style.width = '100%'; meterEl.className = 'meter-fill hot3';
        setMsg('YES! ' + secret + ' is the number! STATION CLEARED!', 'good');
        inputEl.disabled = true;
        GS.audio.play('win');
        later(() => {
          if (finished) return; finished = true;
          ctx.onWin({
            stars: tries <= 4 ? 3 : tries <= 6 ? 2 : 1,
            best: { label: 'GUESSES', value: tries, low: true, text: tries + (tries === 1 ? ' guess' : ' guesses') },
            summary: 'Found ' + secret + ' in ' + tries + (tries === 1 ? ' guess' : ' guesses')
          });
        }, 1700);
        return;
      }
      const diff = Math.abs(n - secret);
      const fb = feedback(diff);
      const high = n > secret;
      if (high) hi = Math.min(hi, n - 1); else lo = Math.max(lo, n + 1);
      li.className = fb.cls;
      li.innerHTML = '<b>' + n + '</b> ' + (high ? '▼ too high' : '▲ too low') + ' - ' + fb.text;
      histEl.prepend(li);
      meterEl.style.width = fb.heat + '%'; meterEl.className = 'meter-fill ' + fb.cls;
      setMsg((high ? 'TOO HIGH - ' : 'TOO LOW - ') + fb.text, fb.cls);
      hintEl.textContent = 'Range: ' + lo + ' - ' + hi;
      GS.audio.play(diff <= 12 ? 'hot' : 'cold');
      inputEl.value = '';

      if (tries >= MAX_TRIES) {
        over = true; inputEl.disabled = true;
        setMsg('Out of attempts! The number was ' + secret + '.', 'bad');
        GS.audio.play('lose');
        later(() => {
          GS.ui.overlay(wrap, {
            title: 'OUT OF GUESSES',
            text: 'The number was <b>' + secret + '</b>. A new number is waiting - your progress is safe.',
            tone: 'bad',
            buttons: [{ label: '↺ NEW ROUND', onClick: () => { round++; newRound(); } },
                      { label: 'PLAZA', cls: '', onClick: () => ctx.exit() }]
          });
        }, 900);
      } else {
        try { inputEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
    }
    $('[data-form]').addEventListener('submit', submit);
    // keep the input and the GUESS button visible when the phone keyboard opens
    const onFocus = () => later(() => { try { $('[data-form]').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 280);
    inputEl.addEventListener('focus', onFocus);

    newRound();
    GS.ui.intro(wrap, {
      title: 'LOGIC LAB: GUESS THE NUMBER',
      text: 'Find the secret number in <b>' + MAX_TRIES + '</b> guesses.<br>After each guess you learn if it is too high or too low, and how hot or cold you are.<br><small>★★★ 4 guesses or fewer · ★★ 5-6 · ★ 7</small>',
      controls: [['Type + Enter', 'Submit a guess'], ['Tip', 'Always guess the middle of the range']],
      button: '▶ START',
      onStart: () => { try { inputEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    });

    return {
      destroy() {
        destroyed = true;
        timers.forEach(clearTimeout);
        inputEl.removeEventListener('focus', onFocus);
        wrap.remove();
      }
    };
  }

  GS.games.guess = { create };
})();
