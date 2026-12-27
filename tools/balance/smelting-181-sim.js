#!/usr/bin/env node
/**
 * smelting-181-sim.js — barème de la fonte (#181) : temps de minage, attente et part des stocks. Lecture seule, sans base ni réseau.
 * Taux d'obtention : profils et probabilités exactes de forge-180-sim.js (1 bloc manuel validé = 1 unité, Auto-Dig non compté).
 * Recette et taille des lots lues dans server/smelting.js (DEFAULTS).
 * Lancer : node tools/balance/smelting-181-sim.js [--runs 3] [--json]   (--runs : heures simulées par profil, lu par forge-180-sim.js)
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-smelting-181-sim-${process.pid}.sqlite`;   // jamais ouverte
const { DEFAULTS } = require('../../server/smelting');
const { profiles, unitsPerHour } = require('./forge-180-sim');

/** Variantes comparées : le ticket cite « 2–3 minerais + 1 charbon » à titre indicatif. */
const VARIANTS = [{ fer: 2, charbon: 1 }, { fer: 3, charbon: 1 }, { fer: 3, charbon: 2 }, { fer: 5, charbon: 2 }];
/** Usages concurrents du minerai de fer (barèmes actuels ou proposés). */
const USES = [['Construire la Forge', 30], ['Maison niveau 2', 20], ['Pioche +1 (barème actif)', 10], ['Pioche +1 (v2 proposée, #180)', 5]];

function run() {
  const profs = profiles().map(p => ({ label: p.label.split(' — ')[0], depth: p.depth, fer: unitsPerHour('minerai_fer', p), charbon: unitsPerHour('charbon', p) }));
  // Les deux matériaux tombent pendant la même heure : le plus lent des deux fixe le rythme
  const variants = VARIANTS.map(v => ({ ...v, perHour: profs.map(p => Math.min(p.fer / v.fer, p.charbon / v.charbon)) }));
  const r = DEFAULTS.recipes.lingot_fer;
  const lots = [1, 5, DEFAULTS.maxQty].map(n => ({ n, fer: n * r.materials.minerai_fer, charbon: n * r.materials.charbon, minutes: n * r.minutes }));
  return { profs, variants, lots, chosen: r, uses: USES.map(([label, fer]) => ({ label, fer, ingots: fer / r.materials.minerai_fer })) };
}
module.exports = { run, VARIANTS };

if (require.main === module) {
  const r = run(), f = (n, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`| Profil | Fer / h | Charbon / h | ${r.variants.map(v => `${v.fer} fer + ${v.charbon} ch.`).join(' | ')} |\n|---|---|---|${r.variants.map(() => '---').join('|')}|`);
  r.profs.forEach((p, k) => console.log(`| ${p.label} (${p.depth} m) | ${f(p.fer)} | ${f(p.charbon)} | ${r.variants.map(v => `${f(v.perHour[k])} lingots/h (${f(60 / v.perHour[k], 0)} min)`).join(' | ')} |`));
  console.log('\n| Lot | Minerai de fer | Charbon | Attente |\n|---|---|---|---|');
  for (const l of r.lots) console.log(`| ${l.n} | ${l.fer} | ${l.charbon} | ${f(l.minutes / 60, 2)} h |`);
  console.log('\n| Usage concurrent | Minerai de fer | Équivalent en lingots |\n|---|---|---|');
  for (const u of r.uses) console.log(`| ${u.label} | ${u.fer} | ${f(u.ingots)} |`);
}
