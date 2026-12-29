'use strict';
/**
 * towerTrial.js — essai gratuit de la Tour des mineurs (#246, règle #219) : deux étages de 10 s, pour voir en une minute une réussite, un échec, une nouvelle
 * tentative, la récompense unique et l'étage suivant. Même jugement que le vrai mode (towerCore.js). Tout l'état est dans `preview_sandbox_state`.
 */
const Quick  = require('./quickTrial');
const Core   = require('./towerCore');
const filons = require('./filons');
const { DEFAULTS } = require('./tower');
const { VillageError } = require('./village');

const STAGES = [{ target: 15, seconds: 10 }, { target: 25, seconds: 10 }].map((s, i) => ({ ...s, reward: DEFAULTS.rewards[i] }));
const unlocked = (s, i) => !i || s.cleared.includes(`e${i}`);

const trial = Quick.create({
  key: 'tower_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, n: 0, run: null, cleared: [], records: {} }),
  actions: {
    /** Un départ remplace l'essai resté en plan : rien n'est à perdre ici. */
    start(s, now, body) {
      const i = STAGES.findIndex((_, k) => body.slot === `e${k + 1}`);
      if (i < 0) throw new VillageError(404, 'Étage inconnu.', 'bad_slot');
      if (!unlocked(s, i)) throw new VillageError(409, 'Réussis d\'abord l\'étage précédent.', 'locked');
      const { target, seconds } = STAGES[i];
      s.n += 1; s.run = { id: `essai-${s.n}`, slot: `e${i + 1}`, target, seconds, startedMs: now, countdownMs: Core.COUNTDOWN_MS, minIntervalMs: Core.MIN_INTERVAL_MS };
      return { started: s.run };
    },
    submit(s, now, body) {
      const a = s.run; if (!a || body.id !== a.id) throw Quick.stale();
      const r = Core.judge(body.taps, { ...a, ...Core.guard() }, a.startedMs, now);
      if (r.early) throw new VillageError(425, 'L\'essai n\'est pas terminé.', 'too_early');
      const out = { id: a.id, slot: a.slot, target: a.target, seconds: a.seconds, status: r.status, score: r.score, reachedMs: r.reachedMs, record: null, isRecord: false, first: false, reward: [] };
      if (r.status !== 'invalid') {
        const was = s.records[a.slot], mine = { score: r.score, ms: r.reachedMs };
        out.isRecord = r.score > 0 && Core.better(mine, was); out.record = out.isRecord || !was ? mine : { score: was.score, ms: was.ms };
        s.records[a.slot] = { ...out.record, last: r.score };
      }
      if (r.status === 'won' && !s.cleared.includes(a.slot)) { s.cleared.push(a.slot); out.first = true; out.reward = Object.entries(STAGES[a.slot.slice(1) - 1].reward).map(([item, qty]) => ({ item, qty })); }
      s.run = null;
      return { ended: out };
    },
    quit(s) { s.run = null; return { left: true }; },
  },
});

function view(userId) {
  const s = trial.read(userId);
  const stages = STAGES.map((p, i) => ({ slot: `e${i + 1}`, n: i + 1, ...p, unlocked: unlocked(s, i), cleared: s.cleared.includes(`e${i + 1}`), record: s.records[`e${i + 1}`] ?? null }));
  return { trial: true, mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, stages, daily: null, done: s.cleared.length, total: STAGES.length, active: null, items: filons.itemsView(STAGES.map(x => x.reward)) };
}

const OPENING = { id: 'issue246-tower-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#246) : essai accéléré isolé de la Tour des mineurs en 1 à 3 minutes, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/tower', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, STAGES, OPENING, applyOpening, register };
