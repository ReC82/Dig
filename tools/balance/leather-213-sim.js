#!/usr/bin/env node
/**
 * tools/balance/leather-213-sim.js — Maroquinerie (#213) : accessibilité et effet du barème proposé. Aucune base lue, tirage reproductible.
 *   node tools/balance/leather-213-sim.js
 * Expéditions ordinaires de 30 min (#205 : ⚡10, +20/h), tirages réels de creatureForage.roll et des bornes de bois de creatureExplore.
 */
'use strict';
const F = require('../../server/creatureForage'), X = require('../../server/creatureExplore'), L = require('../../server/leather'), V = require('../../server/village');
let seed = 213;
const rand = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
const cfg = { ...F.publicCfg(F.DEFAULT_FORAGE), findsMin: 1, finds: 2, seedChancePct: 6.25 };
const wood = X.DEFAULT_HARVEST.wood, R = L.DEFAULTS.recipes.sacoche_recolte, B = V.DEFAULT_CATALOG.find(c => c.id === L.TYPE).recipe;
const trip = (zone, diet) => { const o = F.roll(cfg, zone, diet, rand); o.bois = (o.bois ?? 0) + wood.min + rand(wood.max - wood.min + 1); return o; };
const N = 20_000, r2 = x => Math.round(x * 100) / 100;
const diets = [...F.DIET_KEYS].filter(k => F.compatible(cfg, 'rives_lac', k).finds.some(i => i.item === 'roseau'));
const mean = f => { let s = 0; for (let i = 0; i < N; i++) s += f(); return s / N; };
const quant = (f, q) => { const a = Array.from({ length: 5000 }, f).sort((x, y) => x - y); return a[Math.floor(q * a.length)]; };
/** Sorties au lac jusqu'à pouvoir payer `need` (roseaux tirés, bois compté). */
const tripsFor = (need, diet) => { const have = {}; let n = 0; while (Object.entries(need).some(([k, q]) => (have[k] ?? 0) < q)) { for (const [k, q] of Object.entries(trip('rives_lac', diet))) have[k] = (have[k] ?? 0) + q; n++; } return n; };

console.log(`Bâtiment : ${B.coins} pièces, ${JSON.stringify(B.materials)} · Sacoche : ${JSON.stringify(R.materials)}, ${R.minutes} min, +${R.bonus.bois} bois`);
console.log(`Régimes qui trouvent des roseaux : ${diets.join(', ')}`);
const all = { bois: B.materials.bois + R.materials.bois, roseau: R.materials.roseau };
for (const d of diets) {
  const w = mean(() => trip('rives_lac', d).bois), reed = mean(() => trip('rives_lac', d).roseau ?? 0);
  console.log(`${d} — par sortie au lac : ${r2(w)} bois, ${r2(reed)} roseau · sorties pour la sacoche seule : médiane ${quant(() => tripsFor(R.materials, d), 0.5)}, 90 % ${quant(() => tripsFor(R.materials, d), 0.9)}`
    + ` · bâtiment + sacoche : médiane ${quant(() => tripsFor(all, d), 0.5)}, 90 % ${quant(() => tripsFor(all, d), 0.9)}`);
}
const base = (wood.min + wood.max) / 2, up = R.bonus.bois / base;
console.log(`Effet : ${base} → ${base + R.bonus.bois} bois par sortie (+${Math.round(up * 100)} %), rien d'autre · rentabilisée (bois) en ${Math.ceil(R.materials.bois / R.bonus.bois)} sorties`);
// Rythme de fond : 20 stamina/h hors sortie, ⚡10 → 30 min dehors + 30 min de repos = 1 sortie / h ; jamais plus de 24 / jour et par Digling
for (const [p, n] of [['occasionnel', 3], ['régulier', 8], ['assidu', 16], ['plafond physique', 24]]) console.log(`${p} : ${n} sorties/jour/Digling → +${n * R.bonus.bois} bois/jour (base ${n * base})`);
