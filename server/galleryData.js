'use strict';
/**
 * galleryData.js — « Les Galeries oubliées » (#251) : six grilles permanentes, grilles de secours du jour, récompenses. Données seulement.
 *
 * Grilles originales, tirées par le générateur (galleryLogic.js) puis choisies à la main ; test/galleries-251.test.js prouve pour chacune un seul chemin
 * gagnant. Les chemins ne sont écrits nulle part : le serveur les recalcule (panel → Épreuves).
 * Changer une grille : augmenter sa `version` (les brouillons de l'ancienne sont ignorés, la réussite et la récompense restent acquises).
 */
const LEVELS = [
  { spec: 'initiation', version: 1, grid: { size: 3, start: 5, end: 3, rocks: [1, 6], beacons: [4], bridges: [], steps: 4 } },
  { spec: 'initiation', version: 1, grid: { size: 3, start: 7, end: 2, rocks: [3], beacons: [4], bridges: [], steps: 5 } },
  { spec: 'facile', version: 1, grid: { size: 4, start: 12, end: 0, rocks: [11, 13], beacons: [9, 4], bridges: [], steps: 9 } },
  { spec: 'moyen', version: 1, grid: { size: 4, start: 12, end: 15, rocks: [2, 11], beacons: [5, 10, 13], bridges: [], steps: 11 } },
  { spec: 'avance', version: 1, grid: { size: 5, start: 2, end: 5, rocks: [1, 8, 11, 21], beacons: [9, 24, 22], bridges: [14], steps: 15 } },
  { spec: 'expert', version: 1, grid: { size: 5, start: 4, end: 5, rocks: [9, 10, 20], beacons: [19, 21, 7], bridges: [1, 13], steps: 19 } },
];
/** Grille du jour par jour de la semaine (0 = dimanche) : plus courte en semaine, plus longue le week-end. */
const WEEK = ['expert', 'facile', 'facile', 'moyen', 'moyen', 'avance', 'expert'];
/** Secours si le générateur ne rendait rien (jamais vu sur un an de dates, test/galleries-251.test.js) : choisies selon la date. */
const FALLBACK = {
  facile: [
    { size: 4, start: 11, end: 12, rocks: [2, 7, 13, 15], beacons: [6, 8], bridges: [], steps: 8 },
    { size: 4, start: 15, end: 8, rocks: [0, 11, 13], beacons: [10, 4], bridges: [], steps: 8 },
    { size: 4, start: 11, end: 0, rocks: [1, 6, 15], beacons: [8, 4], bridges: [], steps: 9 },
  ],
  moyen: [
    { size: 4, start: 1, end: 8, rocks: [4, 11, 12], beacons: [6, 9], bridges: [], steps: 9 },
    { size: 4, start: 0, end: 15, rocks: [6, 11], beacons: [5, 9], bridges: [], steps: 10 },
    { size: 4, start: 11, end: 14, rocks: [9, 10], beacons: [3, 4, 12], bridges: [], steps: 12 },
  ],
  expert: [
    { size: 5, start: 9, end: 0, rocks: [3, 10, 16], beacons: [13, 24, 18], bridges: [1, 19], steps: 15 },
    { size: 5, start: 9, end: 3, rocks: [11, 19, 22], beacons: [18, 20, 10], bridges: [13, 17], steps: 16 },
    { size: 5, start: 22, end: 24, rocks: [4, 7, 18], beacons: [20, 3, 19], bridges: [1, 14], steps: 14 },
  ],
};
/**
 * Barème (raisonnable, réversible, réglable au panel), au niveau de Résonance des filons : le parcours entier vaut une douzaine d'expéditions de 30 min, une
 * seule fois ; la grille du jour, environ une. `rune` : 1 rune commune déjà existante.
 */
const DEFAULTS = {
  levels: [
    { bois: 2, pierre: 5 }, { bois: 3, herbes: 2 }, { bois: 4, charbon: 3, herbes: 1 },
    { bois: 5, pierre: 10, roseau: 1 }, { bois: 6, charbon: 5, herbes: 2 }, { bois: 8, roseau: 2, rune: 1 },
  ],
  daily: { enabled: true, reward: { bois: 2, herbes: 1 } },
};
const REWARD_ITEMS = ['bois', 'pierre', 'charbon', 'herbes', 'roseau', 'rune'];
const MAX_QTY = { bois: 50, pierre: 100, charbon: 50, herbes: 30, roseau: 20, rune: 3 };

module.exports = { LEVELS, WEEK, FALLBACK, DEFAULTS, REWARD_ITEMS, MAX_QTY };
