#!/usr/bin/env node
/**
 * tools/balance/training-214-sim.js — Niveaux et camp d'entraînement (#214) : rythme de progression et récolte. Aucune base lue, calcul exact.
 *   node tools/balance/training-214-sim.js
 * Un Digling, expéditions de 30 min (#205 : ⚡10 sur 100, +20/h hors sortie), séances du camp pendant lesquelles la stamina remonte.
 */
'use strict';
const T = require('../../server/training'), X = require('../../server/creatureExplore'), L = require('../../server/leather');
const S = T.DEFAULTS, W = X.DEFAULT_HARVEST.wood, base = (W.min + W.max) / 2, bag = L.DEFAULTS.recipes.sacoche_recolte.bonus.bois;
const COST = 10, REGEN = 20, MAX = 100, r1 = x => Math.round(x * 10) / 10;
console.log('Niveau | XP cumulée | expéditions seules | bois/sortie | avec sacoche');
for (let l = 1; l <= S.curve.maxLevel; l++) {
  const xp = T.xpFor(l, S.curve), w = T.woodAt(l, S.harvest);
  console.log(`${String(l).padStart(6)} | ${String(xp).padStart(10)} | ${String(Math.ceil(xp / S.xp.expedition)).padStart(18)} | ${String(base + w).padStart(11)} | ${base + w + bag}`);
}
/** Joue des journées : `plan(h)` = action voulue à chaque demi-heure ('x' expédition, 'court', 'long', null). Renvoie la chronologie. */
function play(plan, days = 60) {
  let xp = 0, level = 1, st = MAX, free = 0, coins = 0, trips = 0; const at = {}, goal = T.xpFor(S.curve.maxLevel, S.curve);
  for (let t = 0; t < days * 48; t++) {
    if (t >= free) {
      const a = plan(t % 48);
      if (a === 'x' && st >= COST) { st -= COST; trips++; xp += S.xp.expedition; free = t + 1; st -= REGEN / 2; }
      else if (a && a !== 'x' && xp < goal) { const p = S.programs[a]; coins += p.coins; xp += p.xp; free = t + p.minutes / 30; }
    }
    st = Math.min(MAX, st + REGEN / 2);
    const n = T.levelAt(xp, S.curve); while (level < n) at[++level] = r1((Math.max(free, t + 1)) / 48);
    if (level >= S.curve.maxLevel) break;
  }
  return { at, coins, trips };
}
const P = {
  'occasionnel (3 expéditions/jour, sans camp)': h => (h >= 40 && h < 43 ? 'x' : null),
  'occasionnel + 1 longue séance la nuit': h => (h >= 40 && h < 43 ? 'x' : h === 44 ? 'long' : null),
  'régulier (8 expéditions, 1 courte, 1 longue)': h => (h >= 24 && h < 28 || h >= 36 && h < 40 ? 'x' : h === 30 ? 'court' : h === 44 ? 'long' : null),
  'plafond physique (expédition dès que possible, sinon séance courte)': h => (h % 3 === 0 ? 'x' : 'court'),
};
console.log('\nProfil → jours pour atteindre les niveaux 2 / 4 / 7 / 10 · pièces dépensées');
for (const [n, f] of Object.entries(P)) { const r = play(f); console.log(`${n} : ${[2, 4, 7, 10].map(l => r.at[l] ?? '> 60').join(' / ')} · ${r.coins} pièces`); }
