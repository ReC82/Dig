/**
 * miningCurve.js — résistance des blocs et matériaux par bloc selon la profondeur (#266). Module PUR, partagé par le jeu (blocks.js) et le serveur.
 *
 *   version 0 : PV = hpBase tiré × (1 + 0,12 × (profondeur − 1))
 *   version 1 : PV = moyenne du tirage × écart resserré × courbe adoucie après 250 m ; 2 matériaux de base par bloc dès 250 m
 * La version vaut pour toute une saison (server/miningRules.js) et suit la sauvegarde (seasonStats.curve). Sous 100 m, les deux sont identiques.
 * La résistance reste tirée SANS Chance et sans regarder le matériau (#32) : la Chance ne ralentit jamais la descente, et la moyenne du
 * tirage est conservée à chaque profondeur. Rien ne dépend de la puissance du joueur : une meilleure pioche garde tout son avantage.
 */
const MiningCurve = (() => {
'use strict';
const SLOPE = 0.12;

/** `gamma` : part de l'écart gardée (1 = aucune compression) ; de `from` à `full` m elle passe de 1 à gamma. `slope` : pente après `bend`. */
const PROPOSED = Object.freeze({ gamma: 0.4, from: 100, full: 250, bend: 250, slope: 0.08, yields: Object.freeze([[250, 2]]) });

const scaleNow = depth => 1 + (depth - 1) * SLOPE;
const scaleOf = (depth, c = PROPOSED) => scaleNow(Math.min(depth, c.bend)) + Math.max(0, depth - c.bend) * c.slope;
const gammaOf = (depth, c = PROPOSED) => (depth <= c.from ? 1 : 1 - (1 - c.gamma) * Math.min(1, (depth - c.from) / (c.full - c.from)));

/** Tirage neutre à cette profondeur : [{ hpBase, p }] → résistance de base resserrée, de même moyenne. */
function baseOf(pool, hpBase, depth, c = PROPOSED) {
  const g = gammaOf(depth, c);
  if (g === 1 || !pool.length) return hpBase;
  let mean = 0, norm = 0;
  for (const e of pool) { mean += e.p * e.hpBase; norm += e.p * Math.pow(e.hpBase, g); }
  return mean * Math.pow(hpBase, g) / norm;
}
const hpNow = (hpBase, depth, reduction = 0) => Math.ceil(hpBase * scaleNow(depth) * (1 - reduction));
const hpProposed = (pool, hpBase, depth, reduction = 0, c = PROPOSED) => Math.ceil(baseOf(pool, hpBase, depth, c) * scaleOf(depth, c) * (1 - reduction));

/** Matériaux de base concernés par le rendement : jamais les rares, gemmes, coffres ni blocs d'événement. */
const YIELD_IDS = Object.freeze(['pierre', 'gres', 'granite', 'charbon', 'minerai_fer']);
/** `yields` : barème par matériau d'une saison (#288, server/materialBalance.js) ; sans lui, celui de la courbe. */
const yieldOf = (id, depth, c = PROPOSED, yields = null) => (YIELD_IDS.includes(id) ? ((yields && yields[id]) || c.yields).reduce((q, [from, n]) => (depth >= from ? n : q), 1) : 1);

/** Courbe d'une version ; null = formule historique (0, absente ou inconnue). */
const CURRENT = 1;
const of = version => (version === CURRENT ? PROPOSED : null);

return { SLOPE, PROPOSED, CURRENT, YIELD_IDS, of, scaleNow, scaleOf, gammaOf, baseOf, hpNow, hpProposed, yieldOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MiningCurve;
