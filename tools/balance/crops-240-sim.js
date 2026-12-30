#!/usr/bin/env node
/**
 * tools/balance/crops-240-sim.js — Six nouvelles plantes (#240) : chances de graine avant et après, valeur d'un champ. LECTURE SEULE, calcul exact, aucune base.
 *   node tools/balance/crops-240-sim.js
 * Chances : vraie fonction forage.preview, sans bonus puis avec les 2,25 points d'un Digling de niveau 10. Champ : récolte moyenne sans engrais, par 24 h de pousse.
 */
'use strict';
const F = require('../../server/creatureForage'), K = require('../../server/crops').DEFAULTS.plants, C = require('../../server/compost').DEFAULTS.recipes, A = require('../../server/alchemy').DEFAULTS.recipes;
const r2 = x => Math.round(x * 100) / 100, base = { ...F.DEFAULT_PUBLIC, seedZones: F.SEED_ZONES, rarityWeights: F.DEFAULT_FORAGE.rarityWeights }, w = F.withSeeds(base, F.SEEDS_240);
const next = { ...base, tables: { ...base.tables, ...w.tables }, seedZones: { ...base.seedZones, ...w.seedZones } };
const pct = (cfg, zone, item, bonus) => F.preview({ ...cfg, seedBonus: bonus }, zone, null).seeds.find(s => s.item === item)?.pct ?? 0;
const seeds = Object.keys(w.tables).flatMap(zone => w.tables[zone].filter(e => F.isSeed(e.item)).map(({ item }) => ({ zone, item, avant: pct(base, zone, item, 0), apres: pct(next, zone, item, 0), avantNiv10: pct(base, zone, item, 2.25), apresNiv10: pct(next, zone, item, 2.25) })));
const avg = p => (K[p].min + K[p].max) / 2, perDay = p => avg(p) * 1440 / K[p].minutes;
const fields = [
  ...Object.values(C).flatMap(r => Object.keys(r.materials).filter(k => K[k]).map(k => ({ plante: k, usage: 'engrais', parRecolte: r2(avg(k) * r.output / r.materials[k]), parJour: r2(perDay(k) * r.output / r.materials[k]), seauxParJour: r2(K[k].water * 1440 / K[k].minutes) }))),
  ...Object.values(A).flatMap(r => Object.keys(r.grown.materials).filter(k => K[k]).map(k => ({ plante: k, usage: 'minutes de catalyseur', parRecolte: r2(avg(k) * r.minutes / r.grown.materials[k]), parJour: r2(perDay(k) * r.minutes / r.grown.materials[k]), seauxParJour: r2(K[k].water * 1440 / K[k].minutes) }))),
];
module.exports = { seeds, fields };
if (require.main === module) { console.log('Chance de rapporter chaque graine (%)'); console.table(seeds); console.log('Ce que donne un champ, sans engrais posé'); console.table(fields); }
