#!/usr/bin/env node
/**
 * chest-keys-182-sim.js — barème des clés de coffre (#182) : temps gagné, cadence possible, boucle pièces → clés → coffres.
 * Lecture seule, sans base ni réseau. Profils : resource-sim.js (#49/#52) ; natures et PV tirés à part (#32) ; tables des
 * coffres de production ; prix des matériaux : barème ancré actif (#134). Recettes lues dans server/chestKeys.js.
 * Lancer : node tools/balance/chest-keys-182-sim.js [--runs 5]
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-chest-keys-182-sim-${process.pid}.sqlite`;   // jamais ouverte
const { DEFAULTS, ITEMS } = require('../../server/chestKeys');
const smelt = require('../../server/smelting').DEFAULTS.recipes.lingot_fer;
const blockCatalog = require('../../server/blockCatalog');
const { profiles, unitsPerHour } = require('./forge-180-sim');
const rs = require('./resource-sim');
const { ANCHORED_2026_12_19: PRICES } = require('../../server/materialSale');   // [revente, achat] en pièces, barème actif

/** Tables des coffres de la mine publiées en production (lecture du 26/12/2026, version « GO du 19/12 »). */
const MINED = {
  commun: [{ weight: 50, type: 'coins', min: 80, max: 180 }, { weight: 30, type: 'coins', min: 200, max: 400 }, { weight: 1, type: 'relics', amount: 1 }],
  rare: [{ weight: 40, type: 'coins', min: 300, max: 600 }, { weight: 20, type: 'boost', mult: 2, minutes: 3 }, { weight: 2, type: 'relics', amount: 1 }],
  epique: [{ weight: 30, type: 'coins', min: 600, max: 1200 }, { weight: 25, type: 'boost', mult: 3, minutes: 5 }, { weight: 4, type: 'relics', amount: 2 }],
};

const TYPES = [...blockCatalog.originTypes(), ...blockCatalog.STEP_B_TYPES].filter(t => t.active !== false);
const BREAK_S = 0.35;
const f = (n, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });

/** Contenu moyen d'un coffre : pièces, fragments, part de bonus ×. */
function reward(table) {
  const w = table.reduce((s, r) => s + r.weight, 0), avg = fn => table.reduce((s, r) => s + r.weight / w * fn(r), 0);
  return { coins: avg(r => r.type === 'coins' ? (r.min + r.max) / 2 : 0), frags: avg(r => r.type === 'relics' ? r.amount : 0), boost: avg(r => r.type === 'boost' ? 1 : 0) };
}
/** Distribution du temps pour casser un bloc (PV indépendants de la nature) : [{ p, s }] triée, pioche pleine ou émoussée. */
function breakTimes(e, dmg) {
  return blockCatalog.odds(TYPES, e.depth, 0).map(o => {
    const hp = Math.ceil(TYPES.find(t => t.id === o.id).hpBase * (1 + (e.depth - 1) * 0.12));
    return { p: o.p, s: Math.ceil(hp / (dmg + (e.auto || 0) / e.cps)) / e.cps };
  }).sort((a, b) => a.s - b.s);
}
const mean = d => d.reduce((s, x) => s + x.p * x.s, 0);
const quant = (d, q) => { let c = 0; for (const x of d) { c += x.p; if (c >= q) return x.s; } return d[d.length - 1].s; };

function run() {
  const rewards = Object.fromEntries(ITEMS.map(i => [i.id, reward(MINED[i.rarity])]));
  const rows = profiles().map(p => {
    const e = rs.HOUR_PROFILES.find(x => x.key === p.key);
    const full = breakTimes(e, e.pick), blunt = breakTimes(e, 1);
    const chests = ITEMS.map(i => unitsPerHour(i.blockId, p));
    // Clés fabricables par heure si TOUT le fer va à ce type (lingot : fer et charbon, puis autres ingrédients)
    const ingots = Math.min(unitsPerHour('minerai_fer', p) / smelt.materials.minerai_fer, unitsPerHour('charbon', p) / smelt.materials.charbon);
    const keys = ITEMS.map(i => Math.min(...Object.entries(DEFAULTS.recipes[i.id].materials).map(([m, q]) => (m === 'lingot_fer' ? ingots : unitsPerHour(m, p)) / q)));
    return { label: p.label.split(' — ')[0], depth: p.depth, blocksPerHour: p.blocksPerHour, chests, ingots, keys,
      full: { mean: mean(full), p90: quant(full, 0.9) }, blunt: { mean: mean(blunt), p90: quant(blunt, 0.9) } };
  });
  return { rewards, rows };
}
/** Valeur en pièces des ingrédients d'une clé : k = 0 revente, 1 achat (fer et charbon du lingot compris). */
const value = (id, k) => Object.entries(DEFAULTS.recipes[id].materials).reduce((s, [m, q]) => s + q * (m === 'lingot_fer'
  ? Object.entries(smelt.materials).reduce((t, [x, n]) => t + n * PRICES[x][k], 0) : PRICES[m][k]), 0);
module.exports = { run, reward, value };

if (require.main === module) {
  const { rewards, rows } = run();
  console.log('| Clé | Recette | Durée | Ingrédients : revente / achat | Contenu moyen du coffre (inchangé) |\n|---|---|---|---|---|');
  for (const i of ITEMS) { const r = DEFAULTS.recipes[i.id], w = rewards[i.id]; console.log(`| ${i.names.fr} | ${Object.entries(r.materials).map(([m, q]) => `${q} ${m}`).join(' + ')} | ${r.minutes} min | ${f(value(i.id, 0), 0)} / ${f(value(i.id, 1), 0)} pièces | ${f(w.coins, 0)} pièces, ${f(w.frags, 2)} fragment, bonus ${f(w.boost * 100, 0)} % |`); }
  console.log('\n| Profil | Coffres/h (caisse / bois / fer) | Temps par coffre, pioche pleine (moyen / 1 sur 10) | Pioche émoussée (moyen / 1 sur 10) | Lingots/h |\n|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.label} (${r.depth} m) | ${r.chests.map(x => f(x)).join(' / ')} | ${f(r.full.mean, 0)} s / ${f(r.full.p90, 0)} s | ${f(r.blunt.mean / 60)} min / ${f(r.blunt.p90 / 60)} min | ${f(r.ingots)} |`);
  console.log('\n| Profil | Clés/h si tout le fer y va (caisse / bois / fer) | Temps gagné par heure, coffre moyen | Coffres en plus par heure | Pièces en plus par heure |\n|---|---|---|---|---|');
  for (const r of rows) {
    // Meilleur cas : le type de clé qui fait gagner le plus de blocs ; une clé ne sert que si le coffre apparaît
    const used = r.keys.map((k, i) => Math.min(k, r.chests[i]));
    const saved = Math.max(...used) * r.full.mean, extraBlocks = saved / (3600 / r.blocksPerHour);
    const extra = r.chests.map(c => c / r.blocksPerHour * extraBlocks);
    const coins = ITEMS.reduce((s, i, k) => s + extra[k] * rewards[i.id].coins, 0);
    console.log(`| ${r.label} | ${r.keys.map(x => f(x)).join(' / ')} | ${f(saved, 0)} s | ${f(extra.reduce((a, b) => a + b, 0), 2)} | ${f(coins, 0)} |`);
  }
  const day = 24 * 60 / smelt.minutes;
  console.log(`\nPlafond absolu par la fonte (${smelt.minutes} min par lingot, sans arrêt) : ${day} lingots/jour, soit ${ITEMS.map(i => `${f(day / DEFAULTS.recipes[i.id].materials.lingot_fer, 0)} ${i.names.fr}`).join(' ou ')}. Réserve : ${DEFAULTS.maxOwned} clés par type.`);
}
