#!/usr/bin/env node
/**
 * orchard-241-sim.js — verger (#241) : délai avant la première graine et graines par semaine selon les blocs ordinaires finis à la main (vrai tirage
 * server/orchard.roll, garantie comprise, graine fixe), puis fruits et usages par jour pour une plante, face aux cultures (#171/#240).
 * Usage : node tools/balance/orchard-241-sim.js
 */
'use strict';
const { DEFAULTS, PLANTS, roll } = require('../../server/orchard');
const compost = require('../../server/compost').DEFAULTS, alchemy = require('../../server/alchemy').DEFAULTS;
let seed = 241; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const N = 4000, WEEKS = 26, fmt = x => (x === Infinity ? '—' : x.toFixed(1)), at = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];

console.log(`Graines : ${DEFAULTS.drop.chancePerMillion / 10_000} % par bloc ordinaire fini à la main dès ${DEFAULTS.drop.minDepth} m, première garantie au bloc ${DEFAULTS.drop.firstGuarantee}. ${N} joueurs, ${WEEKS} semaines.`);
console.log('blocs éligibles/semaine | 1re graine, semaines (médiane / 90 % / max) | graines après 4 / 12 / 26 semaines | les deux espèces à 12 / 26 semaines');
for (const week of [50, 100, 230, 400, 800]) {
  const first = [], n = { 4: 0, 12: 0, 26: 0 }, both = { 12: 0, 26: 0 };
  for (let p = 0; p < N; p++) {
    let any = false; const kinds = new Set(); let got = 0;
    for (let b = 1; b <= week * WEEKS; b++) {
      const hit = roll(DEFAULTS, rnd, !any && b >= DEFAULTS.drop.firstGuarantee); if (hit) { if (!any) first.push(b / week); any = true; got++; kinds.add(hit.id); }
      if (b % week === 0 && (b / week) in n) { n[b / week] += got; if (kinds.size === PLANTS.length && (b / week) in both) both[b / week]++; }
    }
  }
  first.sort((a, b) => a - b);
  console.log(`${String(week).padStart(5)} | ${fmt(at(first, 0.5))} / ${fmt(at(first, 0.9))} / ${fmt(first[first.length - 1])} | ${[4, 12, 26].map(k => (n[k] / N).toFixed(2)).join(' / ')} | ${[12, 26].map(k => `${Math.round(both[k] / N * 100)} %`).join(' / ')}`);
}
console.log('\nUne plante adulte, par jour (récoltes possibles selon le nombre de visites) :');
for (const p of PLANTS) {
  const c = DEFAULTS.plants[p.id], avg = (c.min + c.max) / 2, max = 1440 / c.fruitMinutes;
  for (const visits of [1, 2, 4]) { const h = Math.min(visits, max), q = h * avg; console.log(`${p.names.fr}, ${visits} visite(s) : ${h} récolte(s), ${q.toFixed(1)} fruit(s) → ${p.id === 'nebelis' ? `${(q / compost.recipes.nebelis.materials.nebelique * compost.recipes.nebelis.output).toFixed(1)} engrais` : `${(q / alchemy.recipes.catalyst_1.orchard.materials.fruit_eclat * 10).toFixed(0)} min de catalyseur`}`); }
}
