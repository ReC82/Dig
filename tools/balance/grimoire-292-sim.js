#!/usr/bin/env node
/**
 * tools/balance/grimoire-292-sim.js — durée de la quête du Grimoire (#292), avec le barème et le tirage réels de server/grimoire.js (aucune base lue).
 * Usage : node tools/balance/grimoire-292-sim.js [comptes par profil]
 */
'use strict';
const G = require('../../server/grimoire');
const S = G.DEFAULTS, ORDER = G.SOURCES;
/** Actions par jour : blocs ordinaires finis à la main à 40 m ou plus, puis réussites d'Épreuves, Récoltes, Découvertes et cultures récupérées. */
const PROFILES = {
  'nouveau, mine seule': { mine: 150 },
  'nouveau, premières Épreuves': { mine: 150, challenge: 1 },
  'occasionnel, 60 blocs par jour': { mine: 60, challenge: 0.5 },
  'régulier': { mine: 250, challenge: 1, trip: 2, discovery: 1, harvest: 2 },
  'avancé': { mine: 600, challenge: 1, trip: 6, discovery: 3, harvest: 5 },
};
function account(p) {
  const have = new Set(), n = {}; let alt = 0;
  for (let day = 1; day < 1000; day++) {
    let today = 0;
    const acts = []; for (const k of ORDER) { const q = p[k] || 0, c = Math.floor(q) + (Math.random() < q % 1 ? 1 : 0); for (let i = 0; i < c; i++) acts.push([Math.random(), k]); }
    for (const [, k] of acts.sort((a, b) => a[0] - b[0])) {
      const free = today < S.dailyMax; let got = null;
      if (k === 'mine' && have.has('mine')) { alt = Math.min(S.altBlocks, alt + 1); if (free && alt >= S.altBlocks) { alt = 0; got = ORDER.find(x => !have.has(x)); } }
      else if (!have.has(k)) { n[k] = Math.min(S.sources[k].max, (n[k] || 0) + 1); if (free && G.draw(S.sources[k], n[k])) got = k; }
      if (got) { have.add(got); today++; if (have.size === ORDER.length) return day; }
    }
  }
  return Infinity;
}
const runs = Math.max(100, Number(process.argv[2]) || 4000), q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
console.log(`Barème : ${JSON.stringify(S)}\n${runs} comptes par profil — jours jusqu'à la page complète`);
for (const [name, p] of Object.entries(PROFILES)) { const d = Array.from({ length: runs }, () => account(p)).sort((a, b) => a - b); console.log(`${name.padEnd(34)} rapide ${q(d, 0.05)} · médiane ${q(d, 0.5)} · lent ${q(d, 0.95)} · pire ${d[d.length - 1]}`); }
