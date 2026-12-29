'use strict';
/**
 * filons.js — « Résonance des filons » (#159, GO du propriétaire du 29/12/2026) : épreuve de logique, mode `filons` des Épreuves (challenges.js).
 * Règles et solveur : filonLogic.js. Grilles et barème : filonData.js. Progression, brouillons, récompenses, panel : logicGame.js (commun à #251).
 */
const Logic = require('./filonLogic');
const Game  = require('./logicGame');

/** État : une lettre par case, « . » = jamais touchée (vaut 0). Les cristaux figés gardent leur valeur. */
function cells(t, grid) {
  if (t.length !== grid.size ** 2 || !/^[.012]+$/.test(t)) return null;
  const given = new Map(grid.givens);
  return [...t].map((ch, i) => (given.has(i) ? String(given.get(i)) : ch)).join('');
}
const values = t => [...t].map(ch => (ch === '.' ? 0 : Number(ch)));
/**
 * La prochaine déduction que le joueur n'a pas encore (bien) posée, et la contrainte à regarder. Jamais la valeur.
 * Rend { kind: 'row' | 'col' | 'link', index, cell, wrong } ou { kind: 'none' }.
 */
function hint(grid, t) {
  const s = Logic.deduce(grid).steps.find(x => t[x.cell] !== String(x.value));
  return s ? { kind: s.kind, index: s.index, cell: s.cell, wrong: t[s.cell] !== '.' } : { kind: 'none' };
}

const game = Game.create({
  key: 'filons', table: 'filon', ticket: '#159', event: 'filon_solved', dayLabel: 'Filon du jour', data: require('./filonData'),
  opening: { id: 'issue159-filons-beta-public-2026-12-29',
    note: 'GO écrit du propriétaire du 29/12/2026 (#159) : Résonance des filons développée et livrée directement en bêta réelle après contrôles, sans autre validation' },
  rules: { cells, empty: grid => cells('.'.repeat(grid.size ** 2), grid), left: (grid, t) => Logic.errors(grid, values(t)).length, hint, generate: Logic.generate,
    fits: (grid, spec) => Logic.fits(grid, Logic.SPECS[spec]), panel: grid => ({ rows: grid.rows, cols: grid.cols, solution: Logic.count(grid).solution }) },
});

module.exports = { ...game, FilonError: Game.LogicError, dayOf: Game.dayOf, dayEnd: Game.dayEnd,
  rewardFor: Game.rewardFor, pay: Game.pay, itemsView: Game.itemsView };   // partagés avec la Tour (#246), les confréries (#248), la Survie (#245)…
