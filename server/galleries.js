'use strict';
/**
 * galleries.js — « Les Galeries oubliées » (#251, GO du propriétaire du 29/12/2026) : parcours logique, mode `galleries` des Épreuves (challenges.js).
 * Règles : public/js/galleryRules.js. Solveur, indice, générateur : galleryLogic.js. Grilles et barème : galleryData.js. Progression, brouillons,
 * récompenses et panel : logicGame.js, comme Résonance des filons (#159). L'état d'une partie (`cells`) est le chemin, un caractère par case.
 */
const Logic = require('./galleryLogic');
const Game  = require('./logicGame');

const rules = {
  /** Un chemin impossible (saut, case fermée, ordre des balises…) n'est jamais gardé ni jugé. */
  cells: (t, grid) => (t.length <= grid.size ** 2 && /^[0-9a-z]+$/.test(t) && Logic.legal(grid, Logic.parse(t)) ? t : null),
  empty: grid => Logic.text([grid.start]),
  left: (grid, t) => { const s = Logic.state(grid, Logic.parse(t)); return s.solved ? 0 : (s.beaconsLeft > 0) + (s.stepsLeft > 0) + !s.atEnd; },
  hint: (grid, t) => Logic.hint(grid, Logic.parse(t)),
  generate: Logic.generate,
  fits: (grid, spec) => Logic.fits(grid, Logic.SPECS[spec]),
  panel: grid => ({ grid, solution: Logic.count(grid).solution }),
};

const game = Game.create({
  key: 'galleries', table: 'gallery', ticket: '#251', event: 'gallery_solved', dayLabel: 'Galerie du jour', data: require('./galleryData'), rules,
  opening: { id: 'issue251-galleries-beta-public-2026-12-29',
    note: 'GO écrit du propriétaire du 29/12/2026 (#251) : Les Galeries oubliées, V1 jouable en bêta réelle après contrôles, chiffres et règles ajustables, aucun nouveau GO nécessaire' },
});

module.exports = { ...game, rules };
