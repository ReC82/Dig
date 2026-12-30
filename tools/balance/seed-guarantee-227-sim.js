#!/usr/bin/env node
'use strict';
/**
 * seed-guarantee-227-sim.js — graines d'expédition : ancien taux, 12,5 % et garantie au dixième retour (#227).
 *   node tools/balance/seed-guarantee-227-sim.js
 * Aucune base lue. Règle réelle (`creatureForage.pityStep`), chances réelles du lieu ; tirage reproductible. Boucle agricole : mêmes hypothèses que farm-227-sim.js.
 */
const forage = require('../../server/creatureForage'), crops = require('../../server/crops'), training = require('../../server/training');
let r = 227; const rnd = () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const FOUND = { graine_ble: 1 }, NONE = {}, f = (n, d = 1) => n.toFixed(d);
const rule = (pct, max) => { const x = { seedChancePct: pct, seeds: [{ item: 'graine_ble' }], pity: max ? { max, item: 'graine_ble' } : null }; let k = 0; return () => { const hit = rnd() * 100 < pct, s = forage.pityStep(k, x, hit ? FOUND : NONE); k = s.streak; return { got: hit || !!s.gift, sure: !!s.gift, k }; }; };
const base = forage.SEED_ZONES.lisiere, RULES = [['6,25 % (avant)', 6.25, 0], ['12,5 %', base, 0], ['12,5 % + garantie', base, 10], ['14,75 % + garantie (niv. 10)', base + training.seedAt(10), 10]];

console.log('| Retours | ' + RULES.map(x => x[0]).join(' | ') + ' |\n|---|' + RULES.map(() => '---|').join(''));
for (const n of [1, 5, 9, 10, 20, 200]) console.log(`| ${n} | ` + RULES.map(([, p, m]) => { const T = n > 50 ? 4000 : 40_000; let any = 0, sum = 0; for (let i = 0; i < T; i++) { const go = rule(p, m); let q = 0; for (let j = 0; j < n; j++) q += go().got; any += q > 0; sum += q; } return `${f(100 * any / T)} % · ${f(sum / T, 2)}`; }).join(' | ') + ' |');
console.log('(chance d\'au moins une graine · graines en moyenne, série de départ à zéro)\n');
for (const [name, p, m] of RULES) { const go = rule(p, m), N = 1e6; let got = 0, sure = 0, worst = 0; for (let i = 0; i < N; i++) { const x = go(); got += x.got; sure += x.sure; worst = Math.max(worst, x.k); } console.log(`${name} : ${f(100 * got / N, 2)} graines pour 100 retours, dont ${f(100 * sure / N, 2)} garanties ; plus longue série ${worst}`); }

const wheat = crops.DEFAULTS.plants.ble, DAYS = 60, RUNS = 400;
console.log('\n| Boucle du blé (récoltes par jour) | Ferme | ' + RULES.slice(0, 3).map(x => x[0]).join(' | ') + ' |\n|---|---|---|---|---|');
for (const [name, plots, pets, level] of [['1 parcelle, 1 Digling niv. 1', 1, 1, 1], ['3 parcelles, 4 Diglings niv. 5', 3, 4, 5], ['6 parcelles, 8 Diglings niv. 10', 6, 8, 10]]) for (const [farm, back] of [['sans', wheat.seedPct], ['niv. 5', wheat.seedCap]]) {
  console.log(`| ${name} (max ${plots * 3}) | ${farm} | ` + RULES.slice(0, 3).map(([, p, m]) => { let h = 0; for (let k = 0; k < RUNS; k++) { const go = rule(p + training.seedAt(level), m); let seeds = plots, grow = 0; for (let v = 0; v < DAYS * 3; v++) { for (let i = 0; i < grow; i++) { h++; seeds += rnd() * 100 < back; } for (let i = 0; i < pets; i++) seeds += go().got; grow = Math.min(plots, seeds); seeds -= grow; } } return f(h / RUNS / DAYS, 2); }).join(' | ') + ' |');
}
