#!/usr/bin/env node
/**
 * tools/balance/bags-256-sim.js — deux sacoches par Digling (#256) : ressources par heure avant / après, coût en sorties. Aucune base lue, tirage reproductible.
 *   node tools/balance/bags-256-sim.js
 * Mêmes fonctions que le jeu : creatureForage.roll (butin), leather.resolve (bonus après tirage), diglingStats.tripMs (durée). Rythme de fond : ⚡10 par sortie,
 * +20/h au repos → un cycle = durée de la sortie + 30 min de repos ; « à fond » = sorties enchaînées (énergie nourrie).
 */
'use strict';
const F = require('../../server/creatureForage'), X = require('../../server/creatureExplore'), L = require('../../server/leather'), { tripMs } = require('../../server/diglingStats');
let seed = 256;
const rand = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
const cfg = { ...F.publicCfg(F.DEFAULT_FORAGE), findsMin: 1, finds: 2, seedChancePct: 6.25 }, wood = X.DEFAULT_HARVEST.wood, N = 20_000, r2 = x => Math.round(x * 100) / 100;
/** Butin naturel d'une sortie ; à la carrière, un matériau de construction garanti tient lieu de pierre (#205). */
const trip = (zone, diet) => { const o = F.roll(cfg, zone, diet, rand); o.bois = (o.bois ?? 0) + wood.min + rand(wood.max - wood.min + 1); o[rand(2) ? 'pierre' : 'granite'] = 1; return o; };
const src = ids => ids.flatMap(id => L.sourceOf(id, id, L.DEFAULTS));
const SEEDS = L.ITEMS.find(i => i.id === 'poche_graines').items, groupOf = id => (SEEDS.includes(id) ? 'graines' : id === 'bois' ? 'bois' : ['pierre', 'granite', 'gres'].includes(id) ? 'pierre' : ['cuir', 'viande'].includes(id) ? id : ['insectes', 'luciole'].includes(id) ? 'insectes' : id === 'soie' ? 'soie' : ['poisson', 'algues', 'roseau'].includes(id) ? 'eau' : 'plantes');
function run(zone, diet, ids, speed = 5, rest = 30) {
  const bags = src(ids), min = tripMs(1_800_000, speed, L.loadOf(bags, L.DEFAULTS)) / 60_000, sum = {}; let hit = 0;
  for (let i = 0; i < N; i++) { const loot = trip(zone, diet), got = L.resolve(bags, loot, rand); for (const s of got) for (const [k, q] of Object.entries(s.flat ?? {})) { loot[k] += q; hit++; } for (const [k, q] of Object.entries(loot)) { const g = groupOf(k); sum[g] = (sum[g] ?? 0) + q; } }
  const perH = 60 / (min + rest); return { min, perH, hits: hit / N, g: Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / N * perH])), total: Object.values(sum).reduce((a, b) => a + b, 0) / N * perH };
}
const show = o => Object.entries(o).sort().map(([k, v]) => `${k} ${r2(v)}`).join(' · ');
const COMBOS = [[], ['sacoche_recolte'], ['filet_insectes'], ['sacoche_cueilleur'], ['sacoche_peche'], ['poche_graines'], ['sacoche_tisserand'], ['sac_trappeur'], ['sacoche_carrier'], ['grande_besace'], ['grand_recolte'], ['grand_trappeur'], ['grand_carrier'],
  ['sacoche_recolte', 'sacoche_cueilleur'], ['sacoche_recolte', 'grande_besace'], ['grande_besace', 'grand_recolte'], ['grande_besace', 'grand_trappeur'], ['grand_recolte', 'poche_graines']];
for (const [zone, diet] of [['lisiere', 'omnivore'], ['rives_lac', 'herbivore'], ['foret_brumes', 'carnivore']]) {
  const base = run(zone, diet, []); console.log(`\n${zone} · ${diet} — par heure et par Digling, repos compris (vitesse +5 %)\n  sans sacoche : ${r2(base.min)} min · total ${r2(base.total)} · ${show(base.g)}`);
  for (const c of COMBOS.slice(1)) { const r = run(zone, diet, c), up = r2((r.total / base.total - 1) * 100), diff = Object.fromEntries(Object.keys(r.g).map(k => [k, r.g[k] - base.g[k]]).filter(([, v]) => Math.abs(v) >= 0.02));
    console.log(`  ${c.join(' + ')} : ${r2(r.min)} min · total ${r2(r.total)} (${up > 0 ? '+' : ''}${up} %) · effet ${r2(r.hits)}/sortie · écarts ${show(diff)}`); }
}
console.log('\nParc de Diglings (lisière, omnivore, deux grandes sacoches bois + plantes, 8 sorties par jour et par Digling) : unités de plus par jour');
{ const a = run('lisiere', 'omnivore', []), b = run('lisiere', 'omnivore', ['grande_besace', 'grand_recolte']), per = b.total / b.perH - a.total / a.perH; for (const n of [1, 5, 20, 200]) console.log(`  ${n} : ${Math.round(per * 8 * n)} (base ${Math.round(a.total / a.perH * 8 * n)}) · bois à immobiliser pour équiper : ${22 * n}, cuir ${5 * n}`); }
console.log('\nVitesse et charge : durée (min) pour 0 / 2 / 6 / 12 %'); for (const v of [0, 5, 12, 20]) console.log(`  vitesse +${v} % : ${[0, 2, 6, 12].map(l => r2(tripMs(1_800_000, v, l) / 60_000)).join(' / ')}`);
const quant = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(q * a.length)];
console.log('\nSorties pour réunir une recette (meilleure destination par ressource, un seul Digling compatible) : médiane / 90 %');
const BEST = { bois: ['lisiere', 'omnivore'], roseau: ['rives_lac', 'herbivore'], soie: ['foret_brumes', 'carnivore/insectivore'], cuir: ['foret_brumes', 'carnivore'] };
for (const it of L.ITEMS) { const m = L.DEFAULTS.recipes[it.id].materials, runs = Array.from({ length: 400 }, () => { const have = {}; let n = 0; for (const k of ['cuir', 'soie', 'roseau', 'bois']) while (m[k] && (have[k] ?? 0) < m[k] && n < 2000) { for (const [x, q] of Object.entries(trip(...BEST[k]))) have[x] = (have[x] ?? 0) + q; n++; } return n; });
  console.log(`  ${it.id} : ${quant(runs, 0.5)} / ${quant(runs, 0.9)} · ${JSON.stringify(m)}`); }
