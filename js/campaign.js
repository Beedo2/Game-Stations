/* GAME STATIONS - campaign progression. The ONLY module that reads or writes saved progress.
 * Games never touch this: they report ctx.onWin(result) and the app calls campaign.record().
 *
 * Model
 *   stages[0..9] are completed strictly in order. Stage i is
 *     DONE     when it has a saved result,
 *     CURRENT  when every earlier stage is done and it is not (the only one that can be completed first time),
 *     LOCKED   otherwise.
 *   Stars (1-3) and the best metric are kept per stage and can only ever improve (replays never lower them).
 *   Cores, unlocked districts, the Arcade Key and completion are all derived from `done`, so they can never
 *   disagree with it.
 *
 * Save format (localStorage key GS.CONFIG.storageKey, "v2"):
 *   { v: 2, done: { id: { stars, best } }, bonus: { id: { stars, best } },
 *     cores: [coreId], districts: [districtId], complete: bool }
 *   `cores`, `districts`, `complete` are written for readability; on load they are recomputed and checked. */
(function () {
  'use strict';
  const GS = window.GS;
  const CFG = GS.CONFIG;
  const stages = CFG.stages;
  const districts = CFG.districts;
  const total = stages.length;
  const KEY = CFG.storageKey;

  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const cleanEntry = (e) => {
    if (!isObj(e) || !Number.isInteger(e.stars) || e.stars < 1 || e.stars > 3) return null;
    let best = null;
    if (isObj(e.best) && typeof e.best.value === 'number' && isFinite(e.best.value)) {
      best = { label: String(e.best.label || '').slice(0, 24), value: e.best.value, low: !!e.best.low, text: String(e.best.text || '').slice(0, 40) };
    }
    return { stars: e.stars, best };
  };

  /* Validate stored data before trusting any of it. Anything odd is dropped; nothing can crash or unlock extra. */
  function load() {
    const raw = GS.storage.get(KEY, null);
    const out = { done: {}, bonus: {} };
    if (!isObj(raw) || raw.v !== 2) return out;
    if (isObj(raw.done)) {
      for (let i = 0; i < total; i++) {              // only an unbroken prefix counts, so nothing can be skipped
        const e = cleanEntry(raw.done[stages[i].id]);
        if (!e) break;
        out.done[stages[i].id] = e;
      }
    }
    if (isObj(raw.bonus)) {
      CFG.bonus.forEach((b) => { const e = cleanEntry(raw.bonus[b.id]); if (e) out.bonus[b.id] = e; });
    }
    return out;
  }

  let data = load();

  const idx = (ref) => (typeof ref === 'number' ? ref : stages.findIndex((s) => s.id === ref));
  const doneCount = () => { let n = 0; while (n < total && data.done[stages[n].id]) n++; return n; };
  const stageIdsOf = (districtId) => stages.filter((s) => s.district === districtId);
  const betterBest = (a, b) => !a || (b && (b.low ? b.value < a.value : b.value > a.value));

  function save() {
    GS.storage.set(KEY, {
      v: 2, done: data.done, bonus: data.bonus,
      cores: C.cores().map((c) => c.id),
      districts: C.unlockedDistricts().map((d) => d.id),
      complete: C.isComplete()
    });
  }

  const C = {
    stages, districts, total, bonus: CFG.bonus,
    get step() { return doneCount(); },
    stage: (ref) => stages[idx(ref)] || null,
    indexOf: idx,
    reload() { data = load(); },

    isComplete() { return doneCount() >= total; },
    isDone(ref) { const i = idx(ref); return i >= 0 && !!data.done[stages[i].id]; },
    isCurrent(ref) { const i = idx(ref); return i >= 0 && i === doneCount() && i < total; },
    isLocked(ref) { const i = idx(ref); return i < 0 || i > doneCount(); },
    current() { const n = doneCount(); return n < total ? stages[n] : null; },
    percent() { return Math.round((doneCount() / total) * 100); },

    /* ----- world state, all derived from `done` ----- */
    hasKey() { return this.isDone('pacman'); },                // Arcade Key -> Arcade Plaza is open
    districtOf: (id) => districts.find((d) => d.id === id) || null,
    districtStages: stageIdsOf,
    districtDone(id) { return stageIdsOf(id).every((s) => this.isDone(s.id)); },
    districtUnlocked(id) {                                      // a district opens when its first challenge can be played
      const first = stageIdsOf(id)[0];
      return !!first && !this.isLocked(first.id);
    },
    unlockedDistricts() { return districts.filter((d) => this.districtUnlocked(d.id)); },
    cores() { return districts.filter((d) => d.core && this.districtDone(d.id)).map((d) => d.core); },
    hasCore(coreId) { return this.cores().some((c) => c.id === coreId); },
    finalUnlocked() { return this.cores().length >= 4; },

    /* ----- stars / bests ----- */
    stars(ref) { const i = idx(ref); const e = i >= 0 && data.done[stages[i].id]; return e ? e.stars : 0; },
    best(ref) { const i = idx(ref); const e = i >= 0 && data.done[stages[i].id]; return e ? e.best : null; },
    totalStars() { return stages.reduce((n, s) => n + (data.done[s.id] ? data.done[s.id].stars : 0), 0); },
    maxStars: total * 3,
    bonusStars(id) { return data.bonus[id] ? data.bonus[id].stars : 0; },
    bonusBest(id) { return data.bonus[id] ? data.bonus[id].best : null; },

    /* Record the result of a challenge. `result` = { stars (1-3), best?: {label, value, low, text} }.
     *  - first clear of the CURRENT stage  -> progress advances
     *  - replay of a done stage (practice)  -> only improves stars / best, nothing else changes
     *  - a locked stage, or a stage that is not next, is ignored (returns { ok:false })
     * Returns what happened so the UI can celebrate it (new core, new district, new best...). */
    record(ref, result) {
      const i = idx(ref);
      if (i < 0 || i >= total) return { ok: false };
      const id = stages[i].id;
      const stars = Math.max(1, Math.min(3, Math.round((result && result.stars) || 1)));
      const best = result && result.best && typeof result.best.value === 'number' ? result.best : null;
      const first = !data.done[id];
      if (first && i !== doneCount()) return { ok: false };           // cannot skip ahead
      const before = { cores: this.cores().map((c) => c.id), districts: this.unlockedDistricts().map((d) => d.id), key: this.hasKey() };
      const prev = data.done[id] || null;
      const entry = prev ? { stars: prev.stars, best: prev.best } : { stars: 0, best: null };
      const prevStars = entry.stars;
      if (stars > entry.stars) entry.stars = stars;
      if (best && betterBest(entry.best, best)) entry.best = cleanEntry({ stars: 1, best }).best;
      data.done[id] = entry;
      save();
      const after = { cores: this.cores(), districts: this.unlockedDistricts() };
      return {
        ok: true, first, advanced: first, practice: !first,
        stars: entry.stars, earned: stars, prevStars, improved: stars > prevStars,
        newBest: !!best && betterBest(prev && prev.best, best),
        newCore: after.cores.find((c) => !before.cores.includes(c.id)) || null,
        newDistrict: after.districts.find((d) => !before.districts.includes(d.id)) || null,
        newKey: !before.key && this.hasKey(),
        complete: this.isComplete()
      };
    },

    /* Optional Maze Arcade levels: stars are kept, but they never affect the campaign. */
    recordBonus(id, result) {
      if (!CFG.bonus.some((b) => b.id === id)) return { ok: false };
      const stars = Math.max(1, Math.min(3, Math.round((result && result.stars) || 1)));
      const prev = data.bonus[id];
      const entry = prev ? { stars: Math.max(prev.stars, stars), best: prev.best } : { stars, best: null };
      const best = result && result.best && typeof result.best.value === 'number' ? result.best : null;
      if (best && betterBest(entry.best, best)) entry.best = cleanEntry({ stars: 1, best }).best;
      data.bonus[id] = entry;
      save();
      return { ok: true, stars: entry.stars, earned: stars, improved: !prev || stars > prev.stars };
    },

    /* Intentional restart of the whole adventure (the UI asks for confirmation first). */
    reset() { data = { done: {}, bonus: {} }; save(); }
  };

  GS.campaign = C;
})();
