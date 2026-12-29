#!/usr/bin/env node
'use strict';
/**
 * rage-potions-228-sim.js — potions de Rage fabriquées (#228) : sorties par potion, potions et blocs gagnés par jour, stock, effet du nouveau butin.
 *   node tools/balance/rage-potions-228-sim.js [--days 40] [--runs 60]
 * Aucune base lue : vraies tables et vrais tirages de creatureForage, barème de départ de ragePotionCraft ; réglages de production des sorties
 * (1 à 2 trouvailles, graine 6,25 %, 30 min, ⚡10 rendus en 30 min). Tirage reproductible.
 * Hypothèses : le joueur garde tout pour les potions et fabrique la plus forte possible ; chaque Digling part à chaque passage, au lieu utile.
 */
const forage = require('../../server/creatureForage'), craft = require('../../server/ragePotionCraft'), rage = require('../../server/rage'), crops = require('../../server/crops');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const DAYS = arg('days', 40), RUNS = arg('runs', 60);
const cfg = { ...forage.publicCfg(forage.normalize({})), finds: 2, findsMin: 1, seedChancePct: 6.25 };
let r = 228; const rand = n => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return Math.floor(r / 2 ** 32 * n); };
const f = (n, d = 1) => n.toFixed(d), D = craft.DEFAULTS, R = D.recipes, S = rage.DEFAULTS, ble = crops.DEFAULTS.plants.ble;
const secs = { rage_1: S.potion1Secs, rage_2: S.potion2Secs, rage_3: S.potion3Secs }, ids = Object.keys(R);
const blocks = id => Math.floor(secs[id] * 1000 / S.holdMs);   // plafond absolu : aucun temps mort entre deux maintiens
const add = (bag, o) => { for (const [k, q] of Object.entries(o)) bag[k] = (bag[k] ?? 0) + q; };
const paid = (bag, m) => Object.entries(m).every(([k, q]) => (bag[k] ?? 0) >= q);

/** Moyenne par sortie. */
function yields(zone, diet, n = 60_000, c = cfg) { const b = {}; for (let i = 0; i < n; i++) add(b, forage.roll(c, zone, diet, rand)); return Object.fromEntries(Object.entries(b).map(([k, q]) => [k, q / n])); }

/** Sorties nécessaires pour UNE potion : chaque sortie va au régime dont il manque quelque chose. Le blé vient des cultures (compté à part). */
function trips(id, wild, meat) {
  let sum = 0; const all = [];
  for (let k = 0; k < 4000; k++) {
    const need = { ...R[id].materials }; delete need.ble;
    const bag = {}; let n = 0;
    for (; !paid(bag, need); n++) {
      const plants = ['baies', 'herbes'].some(m => (bag[m] ?? 0) < (need[m] ?? 0));
      add(bag, plants ? forage.roll(cfg, ...wild, rand) : forage.roll(cfg, ...meat, rand));
    }
    sum += n; all.push(n);
  }
  all.sort((a, b) => a - b);
  return { avg: sum / 4000, p90: all[3600] };
}

/** Une vie de joueur : `plants` / `meat` Diglings par régime, `visits` passages par jour, `plots` parcelles de blé. */
function live({ plants, meat, visits, plots }) {
  const made = Object.fromEntries(ids.map(i => [i, 0])); let maxDay = 0, extra = 0;
  for (let k = 0; k < RUNS; k++) {
    const bag = {};
    for (let d = 0; d < DAYS; d++) {
      let today = 0;
      for (let v = 0; v < visits; v++) {
        for (let i = 0; i < plants; i++) add(bag, forage.roll(cfg, 'lisiere', 'herbivore', rand));
        for (let i = 0; i < meat; i++) add(bag, forage.roll(cfg, 'lisiere', 'carnivore', rand));
        if (v < Math.min(visits, 4)) for (let i = 0; i < plots; i++) add(bag, { ble: ble.min + rand(ble.max - ble.min + 1) });
        const id = [...ids].reverse().find(i => paid(bag, R[i].materials));   // un lot à la fois : un par passage
        if (!id) continue;
        let q = 0;
        while (q < D.maxQty && today + q < D.dailyMax && paid(bag, R[id].materials)) { for (const [m, n] of Object.entries(R[id].materials)) bag[m] -= n; q++; }
        today += q; made[id] += q; extra += q * blocks(id);
      }
      maxDay = Math.max(maxDay, today);
    }
  }
  const n = RUNS * DAYS;
  return { made: Object.fromEntries(ids.map(i => [i, made[i] / n])), blocks: extra / n, maxDay };
}
const PROFILES = [
  ['Débutant : 1 herbivore, 3 passages/j', { plants: 1, meat: 0, visits: 3, plots: 0 }],
  ['Régulier : 2 herbivores + 1 carnivore, 4 passages/j, 1 blé', { plants: 2, meat: 1, visits: 4, plots: 1 }],
  ['Assidu : 4 + 4 Diglings, 8 passages/j, 3 blés', { plants: 4, meat: 4, visits: 8, plots: 3 }],
  ['Extrême : 8 + 8 Diglings, 24 passages/j, 6 blés', { plants: 8, meat: 8, visits: 24, plots: 6 }],
];
if (require.main === module) {
  const old = { ...cfg, tables: { ...cfg.tables, lisiere: cfg.tables.lisiere.filter(e => !['croc', 'corne'].includes(e.item)) } };
  const a = yields('lisiere', 'carnivore', 60_000, old), b = yields('lisiere', 'carnivore');
  console.log('Carnivore à la Lisière, moyenne par sortie (même nombre de trouvailles) :\n\n| Ressource | Avant | Après |\n|---|---|---|');
  for (const k of Object.keys(b).sort()) console.log(`| ${k} | ${f(a[k] ?? 0, 2)} | ${f(b[k], 2)} |`);
  console.log('\n| Potion | Recette | Durée d\'effet | Blocs au plus | Préparation | Sorties (moyenne / 9 joueurs sur 10) |\n|---|---|---|---|---|---|');
  for (const id of ids) { const t = trips(id, ['lisiere', 'herbivore'], ['lisiere', 'carnivore']); console.log(`| ${id} | ${Object.entries(R[id].materials).map(([k, q]) => `${q} ${k}`).join(', ')} | ${secs[id]} s | ${blocks(id)} | ${R[id].minutes} min | ${f(t.avg)} / ${t.p90}${R[id].materials.ble ? ' + blé' : ''} |`); }
  console.log(`\nLimites : ${D.maxQty} par lot, ${D.maxOwned} possédées par sorte, ${D.dailyMax} lancées par jour. ${DAYS} jours, ${RUNS} parties.\n\n| Profil | I / jour | II / jour | III / jour | Blocs par potion, au plus, par jour | Potions le plus gros jour |\n|---|---|---|---|---|---|`);
  for (const [name, p] of PROFILES) { const o = live(p); console.log(`| ${name} | ${f(o.made.rage_1, 2)} | ${f(o.made.rage_2, 2)} | ${f(o.made.rage_3, 2)} | ${f(o.blocks, 0)} | ${o.maxDay} |`); }
  console.log(`\nPlafonds absolus : ${D.dailyMax * blocks('rage_3')} blocs par jour (${D.dailyMax} potions III) ; réserve pleine = ${D.maxOwned * ids.reduce((s, i) => s + blocks(i), 0)} blocs, ${D.maxOwned * ids.reduce((s, i) => s + secs[i], 0) / 60} min de Rage.`);
}
module.exports = { yields, trips, live, blocks };
