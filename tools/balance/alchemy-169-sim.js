#!/usr/bin/env node
/**
 * alchemy-169-sim.js — coût / bénéfice des catalyseurs d'éclosion (#169). Lecture seule, sans base ni réseau, < 1 s.
 * Recettes lues dans server/alchemy.js (DEFAULTS) ; revenus de gemmes = hypothèses ci-dessous, par profil :
 *   - bonus quotidien : 1 gemme par jour de présence (7/semaine au maximum) ;
 *   - blocs-gemmes trouvés à la main (rubis ≥ 35 m, émeraude ≥ 70 m, diamant ≥ 120 m, 1 gemme chacun) : estimation ;
 *   - Auto-Dig (barème D #129) : usage concurrent des gemmes, jusqu'à 28 par semaine. Aucun achat réel n'existe.
 * Lancer : node tools/balance/alchemy-169-sim.js [--json]
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-alchemy-169-sim-${process.pid}.sqlite`;   // jamais ouverte
const { DEFAULTS } = require('../../server/alchemy');

const EGGS = [2, 48, 120, 168];
const PROFILES = [
  { id: 'occasionnel', label: 'Occasionnel (3 j/sem.)', gems: 3 + 1 },
  { id: 'regulier', label: 'Régulier (7 j/sem.)', gems: 7 + 3 },
  { id: 'intense', label: 'Intensif (7 j/sem., profond)', gems: 7 + 13 },
];
const GEMS_CAP = 100;

/** Combinaison de catalyseurs couvrant `minutes` sans dépassement (gloutonne : 60, 30, 10) et son coût. */
function plan(minutes, recipes = DEFAULTS.recipes) {
  const items = Object.entries(recipes).sort((a, b) => b[1].minutes - a[1].minutes);
  const out = { minutes: 0, gems: 0, charbon: 0, n: 0 };
  for (const [, r] of items) {
    const k = Math.floor((minutes - out.minutes) / r.minutes);
    out.minutes += k * r.minutes; out.gems += k * r.recipe.gems; out.charbon += k * (r.recipe.materials.charbon ?? 0); out.n += k;
  }
  return out;
}
function run() {
  const eggs = EGGS.map(h => ({ hours: h, ...Object.fromEntries([10, 25, 50, 100].map(p => [`p${p}`, plan(h * 60 * p / 100)])) }));
  // toutes les gemmes d'une semaine dans les catalyseurs : minutes gagnées et part de chaque durée
  const profiles = PROFILES.map(p => {
    const perGem = DEFAULTS.recipes.catalyst_1.minutes / DEFAULTS.recipes.catalyst_1.recipe.gems;
    const min = p.gems * perGem;
    return { ...p, minutesPerWeek: min, share: Object.fromEntries(EGGS.map(h => [h, Math.min(100, Math.round(1000 * min / (h * 60)) / 10)])) };
  });
  const cap = plan(GEMS_CAP * 10);
  return { eggs, profiles, cap };
}
module.exports = { plan, run, EGGS, PROFILES };

if (require.main === module) {
  const r = run();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log('| Œuf | −10 % | −25 % | −50 % | −100 % |\n|---|---|---|---|---|');
  for (const e of r.eggs) console.log(`| ${e.hours} h | ${[10, 25, 50, 100].map(p => { const x = e[`p${p}`]; return `${x.minutes} min : ${x.gems} 💎 + ${x.charbon} charbon`; }).join(' | ')} |`);
  console.log('\n| Profil | 💎/semaine (hyp.) | temps gagné si tout y passe | 2 h | 48 h | 120 h | 168 h |\n|---|---|---|---|---|---|---|');
  for (const p of r.profiles) console.log(`| ${p.label} | ${p.gems} | ${p.minutesPerWeek} min | ${Object.values(p.share).map(x => `${x} %`).join(' | ')} |`);
  console.log(`\nRéserve maximale de gemmes (${GEMS_CAP}) dépensée d'un coup : ${r.cap.minutes} min (${Math.round(r.cap.minutes / 6) / 10} h).`);
}
