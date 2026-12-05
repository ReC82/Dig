#!/usr/bin/env node
/**
 * tools/balance/weekly-s49-sim.js — collection de la semaine S49 « Chemin de Saint-Nicolas » (#39, 05/12),
 * publiée le samedi 05/12 pour la durée RESTANTE de la saison 49 (fin dimanche 06/12 23:59:59 UTC).
 * Même moteur et mêmes profils que collection-drop-sim.js / weekly-s50-sim.js ; seuls les blocs minés à
 * partir de --from (heures depuis lundi 00:00 UTC, défaut 5 j 14 h = samedi 14:00 UTC) peuvent donner un
 * objet S49 (rien d'antidaté). La partie de la semaine avant la publication sert seulement à la progression
 * (profondeur). Compare la chance croissante (publiée) aux chances fixes par défaut.
 * Usage : node tools/balance/weekly-s49-sim.js [--runs 2000] [--from 134] > rapport.md
 */
'use strict';
const sim = require('./collection-drop-sim');
const dec = require('../../server/collectionDecisions');

const arg = (k, d) => (process.argv.includes(k) ? Number(process.argv[process.argv.indexOf(k) + 1]) : d);
function scaleFrom(items, label, note) {
  return { label, note, items: items.map(i => ({ id: i.id, rarity: i.rarity, from: i.drop.from, minDepth: i.drop.minDepth, chance: i.drop.chance,
    ...(i.drop.pityStep ? { pityStep: i.drop.pityStep } : {}) })) };
}
const pack = dec.loadPack(dec.OWNER_DECISIONS.find(d => d.file.includes('w49')).file);
const SC = {
  S49_CROISSANT: scaleFrom(dec.packItems(pack, 'croissant'), 'S49 publiée — chance croissante (barème du 04/11)',
    'Communs 4 % (terre/pierre dès 5 m), peu communs 2 % (pierre/minerai dès 20 m), rare 2 % + 0,1 point par minerai raté (dès 40 m), légendaire 3 % + 0,3 point par gemme ratée (dès 100 m).'),
  S49_FIXE: scaleFrom(dec.packItems(pack, null), 'Comparaison — chances fixes par défaut (non retenues)',
    'Communs 3 %, peu communs 2 %, rare 1,5 %, légendaire 5 %, sans hausse.'),
};
const runs = arg('--runs', 2000), fromH = arg('--from', 5 * 24 + 14);
const res = sim.runAll(Object.keys(SC), { runs, scales: SC, windowStart: fromH * 3600 });
const rows = sim.summarize(res, SC);
const pct = v => (v == null ? '—' : v >= 0.995 && v < 1 ? '> 99 %' : v > 0 && v < 0.005 ? '< 1 %' : `${Math.round(v * 100)} %`);
const out = [`# S49 « Chemin de Saint-Nicolas » — chances de découverte sur la durée restante (#39, simulation du 05/12/2026)\n`,
  `${runs} joueurs simulés par profil (tools/balance/weekly-s49-sim.js). Objets trouvables à partir de ${Math.floor(fromH / 24)} j ${fromH % 24} h après le lundi 00:00 UTC (≈ ${168 - fromH} h restantes), jusqu'à la fin de la semaine. Même flux de blocs pour les deux barèmes. Collection honorifique : aucune gemme, monnaie ni bonus distribué.\n`];
for (const [k, sc] of Object.entries(SC)) {
  out.push(`## ${sc.label}\n\n${sc.note}\n`);
  out.push(`| Profil | Saison | ${sc.items.map(i => i.id.split('_')[0]).join(' | ')} | **Série complète** |`);
  out.push(`|---|---|${sc.items.map(() => '---').join('|')}|---|`);
  for (const r of rows) {
    const s = r.scales[k];
    out.push(`| ${r.label} | ${r.season} | ${sc.items.map(i => pct(s.found[i.id])).join(' | ')} | **${pct(s.all)}** |`);
  }
  out.push('');
}
console.log(out.join('\n'));
