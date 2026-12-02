/* GAME STATIONS - campaign progression. The ONLY module that knows about saved progress.
 *
 * Model: `step` = how many stages have been completed (0 .. total).
 *   stage i is DONE     when i <  step
 *   stage i is CURRENT  when i === step  (the only one that can be played)
 *   stage i is LOCKED   when i >  step
 *   step === total      -> adventure complete
 * Games never touch this; they just call onWin() and the app calls complete(i). */
(function () {
  'use strict';
  const GS = window.GS;
  const stages = GS.CONFIG.stages;
  const total = stages.length;
  const KEY = GS.CONFIG.storageKey;

  function readSaved() {
    const raw = GS.storage.get(KEY, null);
    // Defensive: corrupted / hand-edited / old data can never unlock or crash anything.
    if (raw && typeof raw === 'object' && Number.isInteger(raw.step)) {
      return Math.min(Math.max(raw.step, 0), total);
    }
    return 0;
  }

  let step = readSaved();

  GS.campaign = {
    stages,
    total,
    get step() { return step; },
    reload() { step = readSaved(); },
    isComplete() { return step >= total; },
    isDone(i) { return i < step; },
    isCurrent(i) { return i === step && step < total; },
    isLocked(i) { return i > step; },
    current() { return step < total ? stages[step] : null; },
    percent() { return Math.round((step / total) * 100); },

    /* Mark stage i complete. Only the current stage can be completed, so skipping is impossible
     * and a duplicate win callback (double fire) is harmless. Returns true if progress advanced. */
    complete(i) {
      if (i !== step || step >= total) return false;
      step += 1;
      GS.storage.set(KEY, { v: 1, step });
      return true;
    },

    /* Intentional restart of the whole adventure (the UI asks for confirmation first). */
    reset() {
      step = 0;
      GS.storage.set(KEY, { v: 1, step });
    }
  };
})();
