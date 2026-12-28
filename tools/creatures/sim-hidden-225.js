#!/usr/bin/env node
/**
 * sim-hidden-225.js — volume d'œufs cachés (#225) avec le VRAI tirage (hiddenEggs225.roll) : blocs manuels ordinaires éligibles par semaine → œufs trouvés
 * par rareté. Lecture seule, aucune base. Usage : node tools/creatures/sim-hidden-225.js [joueurs=2000] [--full]
 *   sans --full : catalogue actuel ; --full : cible du ticket (9 peu communs, 9 rares, 6 épiques).
 */
'use strict';
const H = require('../../server/hiddenEggs225');
const args = process.argv.slice(2), full = args.includes('--full'), N = Number(args.find(a => /^\d+$/.test(a))) || 2000;
const count = { 'peu-commun': H.SPECIES_225.filter(s => s.rarity === 'peu-commun').length, rare: H.SPECIES_225.filter(s => s.rarity === 'rare').length + 1, epique: H.SPECIES_225.filter(s => s.rarity === 'epique').length };
const size = full ? { 'peu-commun': 9, rare: 9, epique: 6 } : count;
const mean = (a, k) => a.reduce((x, y) => x + y[k], 0) / a.length;
console.log(`Catalogue ${full ? 'cible' : 'actuel'} : ${JSON.stringify(size)} — ${N} joueurs par profil`);
for (const perWeek of [50, 150, 300, 1000]) for (const weeks of [1, 4, 12, 26]) {
  const res = [];
  for (let p = 0; p < N; p++) {
    const left = Object.fromEntries(H.TIERS.map(t => [t, Array.from({ length: size[t] }, (_, i) => i)])), got = { 'peu-commun': 0, rare: 0, epique: 0 };
    let pity = {}, blocks = perWeek * weeks;
    while (blocks > 0) {   // sauvegardes de 5 blocs au plus : un œuf au plus par sauvegarde
      const n = Math.min(5, blocks); blocks -= n;
      const r = H.roll(H.DEFAULT_HIDDEN, left, pity, n); pity = r.pity;
      if (r.tier) { got[r.tier]++; left[r.tier] = left[r.tier].filter(x => x !== r.edition); }
    }
    res.push(got);
  }
  console.log(`${String(perWeek).padStart(5)} blocs/sem · ${String(weeks).padStart(2)} sem → ${H.TIERS.map(t => `${t} ${mean(res, t).toFixed(1)}/${size[t]}`).join(' · ')}`);
}
