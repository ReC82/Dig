#!/usr/bin/env node
'use strict';
/**
 * farm-227-sim.js — boucle quotidienne des graines (#227) : ancien barème (graine perdue), chance de base et chaque niveau de Ferme.
 *   node tools/balance/farm-227-sim.js [--days 60] [--runs 400]
 * Aucune base lue : barèmes par défaut du code. Tirage reproductible. Hypothèses : le joueur passe `visits` fois par jour (au plus une récolte par
 * parcelle et par passage, une sortie par Digling et par passage) ; il replante dès qu'il a une graine ; départ avec une graine par parcelle.
 */
const crops = require('../../server/crops');
const training = require('../../server/training');
const village = require('../../server/village');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const DAYS = arg('days', 60), RUNS = arg('runs', 400), TRIP = 6.25;   // % par sortie : réglage de production (#205)
const wheat = crops.DEFAULTS.plants.ble, levels = village.DEFAULT_LEVELS.ferme;
const rates = [['avant #227', 0], ['sans Ferme', wheat.seedPct], ...levels.map(l => [`Ferme ${l.level}`, crops.seedChance(wheat, l.effects.seedBonus)])];
let r = 227; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 2 ** 32; };

function run(pct, { plots, pets, level, visits }) {
  const trip = TRIP + training.seedAt(level);
  let harvests = 0, dry = 0;
  for (let k = 0; k < RUNS; k++) {
    let seeds = plots, growing = 0;
    for (let v = 0; v < DAYS * visits; v++) {
      for (let i = 0; i < growing; i++) { harvests++; if (rnd() * 100 < pct) seeds++; }
      for (let i = 0; i < pets; i++) if (rnd() * 100 < trip) seeds++;
      growing = Math.min(plots, seeds); seeds -= growing;
      if (!growing) dry++;
    }
  }
  return { perDay: harvests / RUNS / DAYS, dryPct: 100 * dry / RUNS / DAYS / visits, full: plots * visits };
}
const PROFILES = [
  ['1 parcelle, 1 Digling niv. 1, 3 passages/j', { plots: 1, pets: 1, level: 1, visits: 3 }],
  ['3 parcelles, 1 Digling niv. 1, 3 passages/j', { plots: 3, pets: 1, level: 1, visits: 3 }],
  ['3 parcelles, 4 Diglings niv. 5, 3 passages/j', { plots: 3, pets: 4, level: 5, visits: 3 }],
  ['6 parcelles, 8 Diglings niv. 10, 3 passages/j', { plots: 6, pets: 8, level: 10, visits: 3 }],
];
const rows = PROFILES.map(([name, p]) => ({ name, p, out: rates.map(([l, pct]) => ({ label: l, pct, ...run(pct, p) })) }));
if (require.main === module) {
  const avg = (wheat.min + wheat.max) / 2, f = (n, d = 1) => n.toFixed(d);
  console.log(`Blé : ${wheat.minutes} min de pousse, ${wheat.water} seau(x), ${wheat.min}–${wheat.max} récoltés. ${DAYS} jours, ${RUNS} tirages par ligne.\n`);
  console.log('| Profil | Barème | Chance | Récoltes par graine | Récoltes/jour | Blé/jour | Passages sans rien à planter |\n|---|---|---|---|---|---|---|');
  for (const x of rows) for (const o of x.out) console.log(`| ${x.name} | ${o.label} | ${o.pct} % | ${f(1 / (1 - o.pct / 100))} | ${f(o.perDay, 2)} / ${o.full} | ${f(o.perDay * avg)} | ${f(o.dryPct, 0)} % |`);
}
module.exports = { rates, rows };
