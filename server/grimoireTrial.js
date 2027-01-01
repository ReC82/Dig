'use strict';
/**
 * grimoireTrial.js — essai gratuit du Grimoire des voiles (#292, règle #219) : cinq morceaux prêtés, la page à assembler, l'incantation.
 * Tout l'état est dans `preview_sandbox_state` : aucun morceau, œuf, compteur ni récompense réels.
 */
const Quick = require('./quickTrial');
const grimoire = require('./grimoire');
const { VillageError } = require('./village');

const PAGE = grimoire.PAGES[0];
const trial = Quick.create({
  key: 'grimoire_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, state: 'complete' }),
  actions: {
    assemble(s) { if (s.state !== 'complete') throw Quick.stale(); s.state = 'assembled'; return {}; },
    ritual(s, now, body) {
      if (s.state !== 'assembled') throw Quick.stale();
      if (!grimoire.isPattern(PAGE, body.steps)) throw new VillageError(409, 'Les signes ne sont pas dans le bon ordre.', 'wrong_signs');
      s.state = 'done'; return { cast: true };
    },
  },
});
function view(userId) {
  const s = trial.read(userId);
  return { trial: true, mode: trial.mode(userId), now: trial.now(), job: null, page: { id: PAGE.id, names: PAGE.names, state: s.state, signs: PAGE.signs, formula: s.state === 'complete' ? null : PAGE.formula, spoken: s.state === 'assembled' ? grimoire.spoken(userId, PAGE) : null, found: PAGE.pieces.length, total: PAGE.pieces.length,
    pieces: PAGE.pieces.map(p => ({ id: p.id, source: p.source, found: true })), egg: null } };
}
const OPENING = { id: 'issue292-grimoire-free-test-2026-12-31', note: 'GO écrit du propriétaire du 31/12/2026 (#292) : essai accéléré isolé et facultatif du Grimoire des voiles, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/grimoire', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, OPENING, applyOpening, register };
