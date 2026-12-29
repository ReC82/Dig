'use strict';
/**
 * filonData.js — « Résonance des filons » (#159) : six grilles permanentes, grilles de secours du filon du jour, récompenses. Données seulement.
 *
 * Grilles originales, tirées par le générateur (filonLogic.js) puis choisies à la main ; test/filons-159.test.js prouve pour chacune une solution
 * unique, atteinte sans deviner. Les solutions ne sont écrites nulle part : le serveur les recalcule (panel → Épreuves).
 * Changer une grille : augmenter sa `version` (les brouillons de l'ancienne sont ignorés, la réussite et la récompense restent acquises).
 */
const LEVELS = [
  { spec: 'initiation', version: 1, grid: { size: 3, givens: [], rows: [2,6,4], cols: [4,3,5], links: [[3,6,'same'],[6,7,'two']] } },
  { spec: 'initiation', version: 1, grid: { size: 3, givens: [[5,1]], rows: [4,2,2], cols: [1,3,4], links: [[3,6,'same'],[4,5,'two'],[6,7,'same']] } },
  { spec: 'facile', version: 1, grid: { size: 4, givens: [[10,1],[15,1]], rows: [6,1,6,2], cols: [5,5,3,2], links: [[0,1,'same'],[1,5,'two'],[2,3,'two']] } },
  { spec: 'moyen', version: 1, grid: { size: 4, givens: [[6,1]], rows: [6,4,5,4], cols: [5,5,5,4], links: [[0,1,'same'],[1,5,'same'],[3,7,'same'],[8,12,'two'],[13,14,'same'],[14,15,'two']] } },
  { spec: 'avance', version: 1, grid: { size: 5, givens: [[18,1],[20,0]], rows: [0,4,7,6,2], cols: [3,6,2,4,4], links: [[6,7,'same'],[9,14,'same'],[15,20,'two'],[19,24,'two'],[20,21,'two']] } },
  { spec: 'expert', version: 1, grid: { size: 5, givens: [[6,1]], rows: [7,4,5,2,4], cols: [4,5,4,4,5], links: [[0,1,'same'],[0,5,'two'],[2,7,'same'],[7,8,'two'],[12,13,'same'],[15,16,'same'],[16,17,'two'],[16,21,'two'],[19,24,'same']] } },
];
/** Filon du jour par jour de la semaine (0 = dimanche) : plus court en semaine, plus long le week-end. */
const WEEK = ['expert', 'facile', 'facile', 'moyen', 'moyen', 'avance', 'expert'];
/** Secours si le générateur ne rendait rien (jamais vu sur un an de dates, test/filons-159.test.js) : choisies selon la date. */
const FALLBACK = {
  facile: [
    { size: 4, givens: [[10,0]], rows: [5,2,5,6], cols: [5,5,2,6], links: [[1,5,'same'],[4,8,'same'],[10,14,'two']] },
    { size: 4, givens: [[10,0]], rows: [2,5,3,5], cols: [4,6,3,2], links: [[0,4,'two'],[9,10,'same'],[10,11,'two']] },
    { size: 4, givens: [[0,1],[7,1]], rows: [4,3,5,6], cols: [6,5,5,2], links: [[0,1,'same'],[2,6,'two'],[5,9,'same'],[6,10,'two']] },
  ],
  moyen: [
    { size: 4, givens: [], rows: [5,3,5,4], cols: [3,4,6,4], links: [[0,4,'two'],[2,3,'same'],[2,6,'two'],[4,5,'two'],[4,8,'two'],[5,9,'two'],[9,10,'same']] },
    { size: 4, givens: [[7,1]], rows: [4,4,4,3], cols: [5,2,5,3], links: [[1,5,'same'],[2,6,'same'],[5,9,'two'],[9,10,'two'],[10,11,'same'],[14,15,'two']] },
    { size: 4, givens: [], rows: [5,7,4,4], cols: [4,7,6,3], links: [[2,6,'two'],[3,7,'two'],[5,6,'same'],[8,9,'two']] },
  ],
  expert: [
    { size: 5, givens: [[0,2]], rows: [6,5,2,5,7], cols: [5,4,4,5,7], links: [[0,1,'two'],[3,4,'two'],[5,6,'same'],[6,11,'same'],[9,14,'two'],[15,16,'two'],[18,19,'two'],[20,21,'same'],[22,23,'two']] },
    { size: 5, givens: [[9,1],[15,2],[18,1]], rows: [5,6,4,4,3], cols: [5,4,4,2,7], links: [[2,7,'same'],[6,7,'same'],[7,8,'two'],[11,16,'two'],[19,24,'same'],[22,23,'same']] },
    { size: 5, givens: [], rows: [7,5,4,4,4], cols: [5,2,5,5,7], links: [[2,7,'same'],[5,6,'two'],[11,12,'same'],[11,16,'two'],[13,18,'two'],[15,16,'same'],[16,17,'two'],[17,18,'two']] },
  ],
};
/**
 * Barème (raisonnable, réversible, réglable au panel). Repère : une expédition de 30 min rapporte environ 2 bois et 1 à 2 trouvailles.
 * Le parcours entier vaut une douzaine d'expéditions, une seule fois ; le filon du jour, environ une. `rune` : 1 rune commune déjà existante.
 */
const DEFAULTS = {
  levels: [
    { bois: 2, pierre: 5 }, { bois: 3, herbes: 2 }, { bois: 4, pierre: 10, herbes: 2 },
    { bois: 5, herbes: 3 }, { bois: 6, herbes: 3, baies: 2 }, { bois: 8, herbes: 4, rune: 1 },
  ],
  daily: { enabled: true, reward: { bois: 2, herbes: 1 } },
};
const REWARD_ITEMS = ['bois', 'pierre', 'herbes', 'baies', 'rune'];
const MAX_QTY = { bois: 50, pierre: 100, herbes: 30, baies: 30, rune: 3 };

module.exports = { LEVELS, WEEK, FALLBACK, DEFAULTS, REWARD_ITEMS, MAX_QTY };
