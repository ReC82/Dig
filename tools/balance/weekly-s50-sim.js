#!/usr/bin/env node
/**
 * tools/balance/weekly-s50-sim.js — simulation de la collection de la semaine S50 « Grottes et dés » (#39, 04/12).
 * Même moteur et mêmes profils que collection-drop-sim.js (débutant/occasionnel, nouvel entrant,
 * régulier, assidu, Auto-Dig ; saison 1 = compte neuf, saison 4 = joueur installé).
 * Compare le barème publié (chance croissante du 04/11, 7 objets) aux chances fixes par défaut.
 * Usage : node tools/balance/weekly-s50-sim.js [--runs 2000] > rapport.md
 */
'use strict';
const sim = require('./collection-drop-sim');
const dec = require('../../server/collectionDecisions');

function scaleFrom(items, label, note) {
  return { label, note, items: items.map(i => ({ id: i.id, rarity: i.rarity, from: i.drop.from, minDepth: i.drop.minDepth, chance: i.drop.chance,
    ...(i.drop.pityStep ? { pityStep: i.drop.pityStep } : {}) })) };
}

const pack = dec.loadPack(dec.OWNER_DECISIONS[0].file);
const SC = {
  S50_CROISSANT: scaleFrom(dec.packItems(pack, 'croissant'), 'S50 publiée — chance croissante (barème du 04/11)',
    'Communs 4 % (terre/pierre dès 5 m), peu communs 2 % (pierre/minerai dès 20 m), rare 2 % + 0,1 point par minerai raté (dès 40 m), légendaire 3 % + 0,3 point par gemme ratée (dès 100 m).'),
  S50_FIXE: scaleFrom(dec.packItems(pack, null), 'Comparaison — chances fixes par défaut (non retenues)',
    'Communs 3 %, peu communs 2 %, rare 1,5 %, légendaire 5 %, sans hausse.'),
};
const runs = Number(process.argv[process.argv.indexOf('--runs') + 1]) || 2000;
const res = sim.runAll(Object.keys(SC), { runs, scales: SC });
const rows = sim.summarize(res, SC);
const pct = v => (v == null ? '—' : v >= 0.995 && v < 1 ? '> 99 %' : v > 0 && v < 0.005 ? '< 1 %' : `${Math.round(v * 100)} %`);
const out = [`# S50 « Grottes et dés » — chances de découverte en 7 jours (#39, simulation du 04/12/2026)\n`,
  `${runs} joueurs simulés par profil (tools/balance/weekly-s50-sim.js). Même flux de blocs pour les deux barèmes. Les objets n'ont aucun effet économique (collection honorifique) : aucune gemme, monnaie ni bonus n'est distribué.\n`];
for (const [k, sc] of Object.entries(SC)) {
  out.push(`## ${sc.label}\n\n${sc.note}\n`);
  out.push(`| Profil | Saison | ${sc.items.map(i => i.id.split('_')[0]).join(' | ')} | **Série complète (7 j)** | fin J3 · J5 | Légendaire fin J1 |`);
  out.push(`|---|---|${sc.items.map(() => '---').join('|')}|---|---|---|`);
  for (const r of rows) {
    const s = r.scales[k];
    out.push(`| ${r.label} | ${r.season} | ${sc.items.map(i => pct(s.found[i.id])).join(' | ')} | **${pct(s.all)}** | ${pct(s.allJ3)} · ${pct(s.allJ5)} | ${pct(s.legendaryJ1)} |`);
  }
  out.push('');
}
console.log(out.join('\n'));
