#!/usr/bin/env node
/**
 * tools/balance/compost-239-sim.js — Rythme et bilan du composteur (#239). LECTURE SEULE, aucune base ouverte, résultat identique à chaque lancement.
 *   node tools/balance/compost-239-sim.js [--json]
 * Barèmes lus dans server/compost.js et server/crops.js, pousse calculée par le vrai VillageGrid.cropState. Un joueur ouvre le village à heures fixes ; à
 * chaque visite il récolte, resème et arrose tous ses champs, range l'engrais, en pose un par champ puis relance un lot. Eau et graines supposées
 * suffisantes : c'est la borne HAUTE du gain (dans le vrai jeu, un seau toutes les 30 min limite aussi).
 */
'use strict';
const Grid = require('../../public/js/villageGrid');
const { DEFAULTS: C } = require('../../server/compost');
const { DEFAULTS: K } = require('../../server/crops');
const MIN = 60_000, DAY = 1440, DAYS = 28;
const VISITS = { 'occasionnel (3 visites)': [8, 13, 20], 'régulier (6 visites)': [8, 11, 13, 16, 19, 22], 'assidu (toutes les heures, 8 h-22 h)': Array.from({ length: 15 }, (_, i) => 8 + i) };
const avg = p => (p.min + p.max) / 2, r1 = x => Math.round(x * 10) / 10;

function play(plant, fields, hours, useCompost) {
  const p = K.plants[plant], F = Array.from({ length: fields }, () => null), r = C.recipes.herbes;
  let stock = 0, job = null, harvests = 0, used = 0;
  for (let d = 0; d < DAYS; d++) for (const h of hours) {
    const now = (d * DAY + h * 60) * MIN;
    if (job && job <= now) { stock += r.output; job = null; }
    for (let i = 0; i < fields; i++) {
      if (F[i] && Grid.cropState(F[i], now).state === 'ripe') { harvests++; F[i] = null; }
      F[i] ??= { durationMs: p.minutes * MIN, waterNeeded: p.water, waterGiven: p.water, grownMs: 0, sinceMs: now };
      const st = Grid.cropState(F[i], now);
      if (useCompost && stock && !F[i].boostPct) { stock--; used++; F[i] = { ...F[i], grownMs: st.grownMs, sinceMs: now, boostPct: C.boostPct }; }
    }
    if (useCompost && !job && stock + r.output <= C.maxOwned) job = now + r.minutes * MIN;
  }
  return { harvests: harvests / DAYS, used: used / DAYS };
}

const rows = [];
for (const [profile, hours] of Object.entries(VISITS)) for (const plant of ['ble', 'roncier', 'lampiole']) for (const fields of [1, 3, 6]) {
  const a = play(plant, fields, hours, false), b = play(plant, fields, hours, true), q = avg(K.plants[plant]);
  rows.push({ profile, plant, fields, sans: r1(a.harvests * q), avec: r1(b.harvests * q), gainPct: a.harvests ? Math.round((b.harvests / a.harvests - 1) * 100) : 0, engrais: r1(b.used), herbes: r1(b.used * C.recipes.herbes.materials.herbes), baies: r1(b.used * C.recipes.herbes.materials.baies) });
}
module.exports = { play, rows };
if (require.main === module) {
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    console.log('Unités récoltées par jour (moyenne sur 28 jours), engrais posés et végétaux compostés par jour (recette « herbes »)'); console.table(rows);
    const w = K.plants.ble; console.log(`Blé posé juste après l'arrosage : ${w.minutes} min → ${w.minutes * (100 - C.boostPct) / 100} min. Recette « paille » : ${C.recipes.paille.materials.ble} blés sur ${avg(w)} récoltés en moyenne.`);
  }
}
