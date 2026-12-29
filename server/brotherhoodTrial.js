'use strict';
/**
 * brotherhoodTrial.js — essai gratuit du chantier hebdomadaire (#248, règle #219) : une semaine complète en une minute, seul, à 2 ou à 4.
 * Mêmes règles que le vrai jeu (brotherhoodCore.js, barème du panel) ; un jour réel = un appui sur « Jour suivant ». Membres simulés, étiquetés comme tels :
 * aucun vrai joueur, groupe, point, stock ni journal n'est lu ou modifié. Tout l'état est dans `preview_sandbox_state`.
 */
const Quick = require('./quickTrial');
const Core  = require('./brotherhoodCore');
const { settings } = require('./brotherhoods');
const { itemsView } = require('./filons');
const { VillageError } = require('./village');

/** Points voulus par jour (lundi → dimanche) : très présent, régulier, presque absent. */
const MATES = [{ name: 'Lumi', pace: [2, 2, 2, 2, 2, 2, 2] }, { name: 'Kobi', pace: [2, 2, 1, 2, 1, 2, 0] }, { name: 'Tessa', pace: [1, 0, 0, 1, 0, 0, 0] }];
const SIZES = [1, 2, 4], DAYS = 7;
const refuse = (code, message) => { throw new VillageError(409, message, code); };
const mates = s => MATES.slice(0, s.size - 1).map(m => ({ name: m.name, points: Math.min(s.rules.perWeek, m.pace.slice(0, s.day).reduce((a, n) => a + Math.min(n, s.rules.perDay), 0)) }));
const team = s => (s.size > 1 ? { n: s.size, points: s.points + mates(s).reduce((a, m) => a + m.points, 0) } : null);
const tiersOf = s => Core.tiers({ points: s.points, given: s.points, team: team(s) }, s.rules);

const trial = Quick.create({
  key: 'brotherhoods_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, size: 0, day: 1, points: 0, done: [], claims: {}, rules: null }),
  actions: {
    start(s, now, body) { if (s.size) throw Quick.stale(); if (!SIZES.includes(body.size)) refuse('bad_size', 'Choix invalide.'); s.size = body.size; s.rules = Core.rulesOf(settings()); return {}; },
    act(s, now, body) {
      if (!s.size) throw Quick.stale();
      const why = Core.refuse(String(body.action), { done: s.done.includes(body.action), day: s.done.length, week: s.points }, s.rules);
      if (why) refuse(why, 'Cette action ne donne plus de point aujourd\'hui.');
      s.done.push(body.action); s.points++; return { action: body.action };
    },
    next(s) { if (!s.size || s.day >= DAYS) throw Quick.stale(); s.day++; s.done = []; return {}; },
    claim(s, now, body) {
      if (!s.size || s.claims[body.tier]) throw Quick.stale();
      if (!tiersOf(s).find(t => t.tier === body.tier)?.due) refuse('not_due', 'Ce palier n\'est pas encore atteint.');
      const lot = s.rules.lots.find(l => l.item === body.item); if (!lot) refuse('bad_lot', 'Choisis un des lots proposés.');
      Quick.add(s, { [lot.item]: lot.qty }); s.claims[body.tier] = { ...lot }; return { item: lot.item, qty: lot.qty };
    },
  },
});

function view(userId) {
  const s = trial.read(userId), base = { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, size: s.size, sizes: SIZES, days: DAYS };
  if (!s.size) return base;
  const t = team(s), goals = Core.goals(t ? t.n : 0, s.rules), sum = t ? t.points : s.points;
  return { ...base, day: s.day, points: s.points, team: t, goals, stage: Core.stage(sum, goals), mates: mates(s), rules: s.rules, tiers: tiersOf(s).map(x => ({ ...x, claimed: s.claims[x.tier] ?? null })),
    today: { done: s.done, left: Math.max(0, Math.min(s.rules.perDay - s.done.length, s.rules.perWeek - s.points)), actions: Core.ACTIONS.filter(a => Core.enabled(a, s.rules)) },
    items: itemsView(s.rules.lots.map(l => ({ [l.item]: 1 }))), over: s.day >= DAYS };
}

const OPENING = { id: 'issue248-brotherhoods-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#248) : essai public isolé et accéléré du chantier des confréries, membres simulés, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/brotherhood', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, MATES, SIZES, DAYS, OPENING, applyOpening, register };
