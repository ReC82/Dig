#!/usr/bin/env node
/**
 * tools/balance/compost-239-sim.js — Rythme et bilan du composteur (#239). LECTURE SEULE, aucune base ouverte, résultat identique à chaque lancement.
 *   node tools/balance/compost-239-sim.js [--json]
 * Barèmes lus dans server/compost.js et server/crops.js, pousse calculée par le vrai VillageGrid.cropState. Un joueur ouvre le village à heures fixes ; à
 * chaque visite il récolte, resème et arrose tous ses champs, range l'engrais, le pose puis relance un lot. Deux façons de poser : « un par culture », ou « cumul » (tout le stock, le
 * champ le plus long d'abord ; engrais cumulables depuis le 30/12/2026). Eau et graines supposées
 * suffisantes : c'est la borne HAUTE du gain (dans le vrai jeu, un seau toutes les 30 min limite aussi).
 */
'use strict';
const Grid = require('../../public/js/villageGrid');
const { DEFAULTS: C } = require('../../server/compost');
const { DEFAULTS: K } = require('../../server/crops');
const MIN = 60_000, DAY = 1440, DAYS = 28;
const VISITS = { 'occasionnel (3 visites)': [8, 13, 20], 'régulier (6 visites)': [8, 11, 13, 16, 19, 22], 'assidu (toutes les heures, 8 h-22 h)': Array.from({ length: 15 }, (_, i) => 8 + i) };
const avg = p => (p.min + p.max) / 2, r1 = x => Math.round(x * 10) / 10;

function play(plant, fields, hours, mode) {
  const p = K.plants[plant], F = Array.from({ length: fields }, () => null), r = C.recipes.herbes;
  let stock = 0, job = null, harvests = 0, used = 0;
  for (let d = 0; d < DAYS; d++) for (const h of hours) {
    const now = (d * DAY + h * 60) * MIN;
    if (job && job <= now) { stock += r.output; job = null; }
    for (let i = 0; i < fields; i++) {
      if (F[i] && Grid.cropState(F[i], now).state === 'ripe') { harvests++; F[i] = null; }
      F[i] ??= { durationMs: p.minutes * MIN, waterNeeded: p.water, waterGiven: p.water, grownMs: 0, sinceMs: now };
    }
    while (mode && stock) {
      const best = F.map((f, i) => ({ i, ...Grid.fertilized(f, C.boostPct, now) })).filter(x => x.useful && (mode === 'cumul' || !F[x.i].boostPct)).sort((a, b) => b.beforeMs - a.beforeMs)[0];
      if (!best) break;
      stock--; used++; F[best.i] = { ...F[best.i], ...best.next };
    }
    if (mode && !job && stock + r.output <= C.maxOwned) job = now + r.minutes * MIN;
  }
  return { harvests: harvests / DAYS, used: used / DAYS };
}

const rows = [];
for (const [profile, hours] of Object.entries(VISITS)) for (const plant of ['ble', 'roncier', 'lampiole']) for (const fields of [1, 3, 6]) for (const mode of ['un par culture', 'cumul']) {
  const a = play(plant, fields, hours, null), b = play(plant, fields, hours, mode), q = avg(K.plants[plant]);
  rows.push({ profile, plant, fields, mode, sans: r1(a.harvests * q), avec: r1(b.harvests * q), gainPct: a.harvests ? Math.round((b.harvests / a.harvests - 1) * 100) : 0, engrais: r1(b.used), herbes: r1(b.used * C.recipes.herbes.materials.herbes), baies: r1(b.used * C.recipes.herbes.materials.baies) });
}
module.exports = { play, rows };
if (require.main === module) {
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    console.log('Unités récoltées par jour (moyenne sur 28 jours), engrais posés et végétaux compostés par jour (recette « herbes »)'); console.table(rows);
    const w = K.plants.ble; let c = { durationMs: w.minutes * MIN, waterNeeded: w.water, waterGiven: w.water, grownMs: 0, sinceMs: 0 };
    console.log(`Blé, engrais posés d'affilée juste après l'arrosage (un engrais = ${C.recipes.herbes.minutes} min de fabrication) :`);
    console.table(Array.from({ length: C.maxOwned }, (_, i) => { const f = Grid.fertilized(c, C.boostPct, 0); c = { ...c, ...f.next }; return { engrais: i + 1, resteMin: r1(f.afterMs / MIN), gainMin: r1((f.beforeMs - f.afterMs) / MIN), fabricationMin: (i + 1) * C.recipes.herbes.minutes }; }));
  }
}
