#!/usr/bin/env node
/**
 * tools/balance/yield-204-sim.js — Rendement de la Forge (#204) : coût, remboursement et inflation du barème proposé. LECTURE SEULE, aucun nom affiché.
 *   node tools/balance/yield-204-sim.js [--db <chemin.sqlite>] [--json]
 * Probabilités exactes du catalogue publié (blockCatalog.odds) ; blocs manuels par jour : trois profils (15 / 40 / 110) situés sur les saisons réelles.
 * Avec --db : stocks, sources et dépenses réels de l'inventaire (inventory_stock, inventory_ledger).
 */
'use strict';
const path = require('path');
const BC = require('../../server/blockCatalog');
const FR = require('../../server/forgeRecipes');
const Y = require('../../server/yield');
const T = require('../../server/forgeYield');
const Smelt = { minerai_fer: 3, charbon: 1 };

const args = process.argv.slice(2), dbArg = args.indexOf('--db');
const TYPES = [...BC.originTypes(), ...BC.STEP_B_TYPES].filter(t => t.active !== false);
const DEPTHS = [10, 50, 250, 800], PROFILES = { occasionnel: 15, regulier: 40, assidu: 110 };
const p = (id, depth) => BC.odds(TYPES, depth, 0).find(o => o.id === id)?.p ?? 0;
const r1 = x => Math.round(x * 10) / 10;

/** Coût d'un niveau ramené aux matériaux BRUTS (pierre d'affinité et lingot décomposés). */
function raw(id, level) {
  const out = {}, add = (k, q) => { out[k] = (out[k] ?? 0) + q; };
  for (const [k, q] of Object.entries(T.recipeOf(id, level).materials)) {
    if (k === FR.affinityId(id)) for (const [m, n] of Object.entries(T.stoneOf(id).materials)) add(m, n * q);
    else if (k === 'lingot_fer') for (const [m, n] of Object.entries(Smelt)) add(m, n * q);
    else add(k, q);
  }
  return out;
}
const report = { version: T.VERSION, materiaux: {} };
for (const { id } of T.MATERIALS) {
  const lv = T.LEVELS.map(l => ({ niveau: l.level, pieces: l.coins, heures: l.durationSec / 3600, brut: raw(id, l.level), bonus: Y.FORGE_BONUS[l.level] / 100 }));
  const total = lv.reduce((a, l) => { for (const [k, q] of Object.entries(l.brut)) a[k] = (a[k] ?? 0) + q; return a; }, {});
  report.materiaux[id] = { niveaux: lv, totalBrut: total, pieces: lv.reduce((a, l) => a + l.pieces, 0), heures: lv.reduce((a, l) => a + l.heures, 0),
    // Blocs de CE matériau pour que +0,5 rende la quantité de CE matériau dépensée
    blocsPourRembourserNiv5: Math.ceil((total[id] ?? 0) / 0.5),
    profils: Object.fromEntries(Object.entries(PROFILES).map(([k, n]) => [k, Object.fromEntries(DEPTHS.map(d => { const day = n * p(id, d); return [`${d} m`, { blocsParJour: r1(day), gain30jNiv1: r1(day * 3), gain30jNiv5: r1(day * 15), gain90jNiv5: r1(day * 45), joursRemboursement: day ? Math.ceil((total[id] ?? 0) / 0.5 / day) : null }]; }))])) };
}
if (dbArg >= 0) {
  const db = new (require('better-sqlite3'))(path.resolve(args[dbArg + 1]), { readonly: true, fileMustExist: true });
  const ids = T.MATERIALS.map(m => m.id), marks = ids.map(() => '?').join();
  report.reel = { du: db.prepare('SELECT date(MIN(created_at)) d FROM inventory_ledger').get().d, au: db.prepare('SELECT date(MAX(created_at)) d FROM inventory_ledger').get().d,
    mouvements: db.prepare(`SELECT item, kind, SUM(delta) unites, COUNT(DISTINCT user_id) joueurs FROM inventory_ledger WHERE item IN (${marks}) GROUP BY 1, 2 ORDER BY 1, 3 DESC`).all(...ids),
    stocks: db.prepare(`SELECT item, SUM(qty) unites, MAX(qty) max, COUNT(*) joueurs FROM inventory_stock WHERE qty > 0 AND item IN (${marks}) GROUP BY 1`).all(...ids),
    // Borne haute : TOUS les blocs minés comptés manuels et tous les joueurs au niveau 5
    bonusMaxSiNiv5: db.prepare(`SELECT item, SUM(delta) * ${Y.FORGE_BONUS[5]} / 100.0 unites FROM inventory_ledger WHERE kind = 'mined' AND item IN (${marks}) GROUP BY 1`).all(...ids) };
  const coins = db.prepare("SELECT json_extract(data, '$.coinsCents') / 100 c FROM user_saves WHERE json_extract(data, '$.coinsCents') > 0 ORDER BY c").all().map(x => x.c);
  report.reel.pieces = { comptes: coins.length, mediane: coins[coins.length >> 1], max: coins[coins.length - 1], peutPayer: Object.fromEntries(T.LEVELS.map(l => [`niv${l.level}`, coins.filter(c => c >= l.coins).length])) };
}
console.log(args.includes('--json') ? JSON.stringify(report) : require('util').inspect(report, { depth: 7, breakLength: 150, compact: 4 }));
