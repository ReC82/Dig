'use strict';
/**
 * galleryTrial.js — essai gratuit des Galeries oubliées (#251, règle #219) : les deux premières grilles, jugées par les mêmes règles que le vrai jeu, avec une
 * récompense simulée. Tout l'état est dans `preview_sandbox_state` ; le chemin en cours reste à l'écran.
 */
const Quick = require('./quickTrial');
const { rules } = require('./galleries');
const { itemsView } = require('./logicGame');
const { LEVELS, DEFAULTS } = require('./galleryData');
const { VillageError } = require('./village');

const STAGES = LEVELS.slice(0, 2).map((l, i) => ({ grid: l.grid, reward: DEFAULTS.levels[i] }));
const unlocked = (s, i) => !i || s.solved.includes(`n${i}`);
/** Grille demandée et chemin joué ; refus sinon. */
function play(s, body) {
  const i = STAGES.findIndex((_, k) => body.slot === `n${k + 1}`);
  if (i < 0) throw new VillageError(404, 'Grille inconnue.', 'bad_slot');
  if (!unlocked(s, i)) throw new VillageError(409, 'Termine d\'abord le niveau précédent.', 'locked');
  const cells = rules.cells(String(body.cells ?? ''), STAGES[i].grid);
  if (cells == null) throw new VillageError(400, 'Grille invalide.', 'bad_cells');
  return { ...STAGES[i], slot: `n${i + 1}`, cells };
}

const trial = Quick.create({
  key: 'galleries_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, solved: [] }),
  actions: {
    hint(s, now, body) { const p = play(s, body); return { hint: rules.hint(p.grid, p.cells) }; },
    solve(s, now, body) {
      const p = play(s, body); if (rules.left(p.grid, p.cells)) throw new VillageError(409, 'La grille n\'est pas encore résolue.', 'not_solved');
      const first = !s.solved.includes(p.slot); if (first) s.solved.push(p.slot);
      return { slot: p.slot, first, reward: first ? Object.entries(p.reward).map(([item, qty]) => ({ item, qty })) : [] };
    },
  },
});

function view(userId) {
  const s = trial.read(userId);
  const levels = STAGES.map((p, i) => { const slot = `n${i + 1}`, on = unlocked(s, i); return { slot, n: i + 1, size: p.grid.size, unlocked: on, solved: s.solved.includes(slot), reward: p.reward, ...(on ? { grid: p.grid, cells: rules.empty(p.grid), rev: 0, started: false } : {}) }; });
  return { trial: true, mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, levels, daily: null, done: s.solved.length, total: STAGES.length, items: itemsView(STAGES.map(x => x.reward)) };
}

const OPENING = { id: 'issue251-galleries-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#251) : essai accéléré isolé des Galeries oubliées en 1 à 3 minutes, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/galleries', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, STAGES, OPENING, applyOpening, register };
