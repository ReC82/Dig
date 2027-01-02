/**
 * playerLevel.js — formules du niveau du joueur et de ses compétences (#160), les mêmes à l'écran et sur le serveur (server/playerXp.js). Aucun accès au DOM ni à la partie.
 * `curve` : { base, step } — passer du niveau n au suivant demande base + step × (n − 1) XP.
 */
const PlayerLevel = (() => {
  'use strict';
  const need = (level, c) => c.base + c.step * (level - 1);
  /** XP totale pour atteindre ce niveau. */
  const total = (level, c) => { const k = level - 1; return c.base * k + c.step * k * (k - 1) / 2; };
  function levelFor(xp, c) {
    // Racine de la somme, puis ajustement exact sur les entiers
    let k = c.step > 0 ? Math.floor((-(c.base - c.step / 2) + Math.sqrt((c.base - c.step / 2) ** 2 + 2 * c.step * xp)) / c.step) : Math.floor(xp / c.base);
    k = Math.max(0, k);
    while (k > 0 && total(k + 1, c) > xp) k--;
    while (total(k + 2, c) <= xp) k++;
    return k + 1;
  }
  /** Barre du niveau en cours. Un niveau acquis avant un changement de courbe garde une barre à 0, jamais négative. */
  function progress(xp, level, c) { const n = need(level, c); return { into: Math.max(0, Math.min(n, xp - total(level, c))), need: n }; }
  const rankCost = rank => rank;
  /** Réserve de pioche : base déjà arrondie × (100 + pct) %, arrondi unique. */
  const capacity = (base, pct) => (pct > 0 ? Math.round(base * (100 + pct) / 100) : base);
  const MIN_CRAFT_MS = 60_000;
  const craftMs = (ms, pct) => (pct > 0 ? Math.max(Math.min(ms, MIN_CRAFT_MS), Math.round(ms * (100 - pct) / 100)) : ms);
  return { need, total, levelFor, progress, rankCost, capacity, craftMs };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { PlayerLevel };
