#!/usr/bin/env node
'use strict';
/**
 * mine-loot-147-sim.js — bombes et runes des coffres de la mine (#147 phase 2). Calcul exact, lecture seule, aucune base ouverte.
 * Valeur = prix en Boutique relevés le 28/12/2026 (#134) : borne haute, ces objets ne se revendent pas.
 * Lancer : node tools/balance/mine-loot-147-sim.js
 */
const os = require('os');
const path = require('path');
process.env.DB_FILE = process.env.DB_FILE || path.join(os.tmpdir(), `dig-mine-loot-147-${process.pid}.sqlite`);
const { perBlock } = require('./chest-treasure-147-sim');
const G = require('./economy-sim').G;
const { V3_MINED, V4_MINED } = require('../../server/rewardTables');

const BOMBS = { petard_terre: 3500, bombe_roche: 18_000, charge_minerai: 120_000, charge_gemmes: 500_000 };
const RUNES = { terre_meuble: 4000, argile: 8000, pierre: 12_000, gres: 18_000, granite: 30_000, charbon: 40_000, obsidienne: 55_000, minerai_fer: 70_000, quartz: 90_000, minerai_or: 250_000, minerai_argent: 400_000, minerai_platine: 600_000 };
const tier = t => { const l = G.Blocks.TYPES.filter(b => b.rarityKey === t && RUNES[G.Blocks.idOf(b)]).map(b => RUNES[G.Blocks.idOf(b)]); return l.reduce((s, v) => s + v, 0) / l.length; };
const value = r => (r.type === 'bomb' ? BOMBS[r.item] : r.type === 'rune' ? tier(r.tier) : 0);
const mean = (t, f) => t.reduce((s, r) => s + r.weight * f(r), 0) / t.reduce((s, r) => s + r.weight, 0);
const loot = r => (value(r) ? 1 : 0), coins = r => (r.type === 'coins' ? (r.min + r.max) / 2 : 0);
const n = (v, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });

console.log('| Coffre | Chance d\'une bombe ou rune | Pièces moyennes avant → après | Valeur moyenne ajoutée |\n|---|---|---|---|');
for (const k of Object.keys(V4_MINED)) console.log(`| ${k} | ${n(100 * mean(V4_MINED[k], loot), 2)} % | ${n(mean(V3_MINED[k], coins))} → ${n(mean(V4_MINED[k], coins))} | ${n(mean(V4_MINED[k], value))} |`);
console.log('\n| Saison menée à | Coffres | Bombes et runes attendues | Leur valeur | Part des pièces des blocs |\n|---|---|---|---|---|');
let items = 0, val = 0, chests = 0, blocks = 0;
for (let d = 1; d <= 1000; d++) {
  const lv = Math.min(12, Math.round(d / 16));
  G.GameState.relicBonuses = { luckPct: 0 };
  for (const { type, p } of G.Blocks.blockOdds(d, lv)) if (type.isChest) { const t = V4_MINED[type.rarityKey]; chests += p; items += p * mean(t, loot); val += p * mean(t, value); }
  blocks += perBlock(d, { luck: lv, bag: lv }).blocks;
  if ([50, 100, 200, 400, 600, 1000].includes(d)) console.log(`| ${d} m | ${n(chests, 1)} | ${n(items, 2)} | ${n(val)} | ${n(100 * val / blocks, 2)} % |`);
}
