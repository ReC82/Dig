#!/usr/bin/env node
/**
 * tools/balance/climate-279-sim.js — Fréquence des maladies, indisponibilité et remèdes (#279). Base temporaire vide, supprimée à la fin ; aucune donnée réelle, résultat
 * identique à chaque lancement.
 *   node tools/balance/climate-279-sim.js
 * Calendrier, résistances, chances et recettes lus dans server/climate.js et server/pharmacy.js. Un joueur ouvre le jeu à heures fixes ; à chaque visite il récupère, puis
 * renvoie tous ses Diglings disponibles (30 min, ⚡10, énergie +10/h, 100 au plus). Deux façons de jouer : sans jamais soigner, ou remède donné dès qu'un malade bloque un départ.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'dig-climate-279-')); process.env.DB_FILE = path.join(dir, 'sim.sqlite'); process.env.NODE_ENV = 'test';
const db = require('../../server/db'); db.initDb(); require('../../server/previews').init();
const climate = require('../../server/climate'), pharmacy = require('../../server/pharmacy');
const PROFILES = ['equilibre', 'robuste', 'offensif', 'agile'], S = climate.DEFAULTS, DAYS = 90, SLOT = 30, HEAL = S.healMinutes;
const VISITS = { 'occasionnel (3 visites)': [8, 13, 20].map(h => h * 60), 'actif (toutes les 30 min, 8 h-22 h)': Array.from({ length: 29 }, (_, i) => 480 + i * SLOT) };
let seed = 1; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, f1 = x => (Math.round(x * 10) / 10).toFixed(1), f2 = x => (Math.round(x * 100) / 100).toFixed(2);
const spread = n => Math.floor(rnd() * (n + 1));

function play(count, level, visits, cured, types = 9) {
  const D = Array.from({ length: count }, (_, i) => ({ type: climate.CLIMATES[i % types].type, res: Math.min(S.resist.max, S.resist.profile[PROFILES[i % 4]] + spread(S.resist.speciesSpread) + spread(2 * S.resist.ownSpread) - S.resist.ownSpread + (level - 1) * S.resist.perLevel), st: 100, at: 0, run: null, sick: 0, day: -1 }));
  let trips = 0, ill = 0, blocked = 0, lost = 0, used = 0, worst = 0, trialled = 0;
  for (let d = 0; d < DAYS; d++) {
    const c = climate.climateOn(d, { ...S }); let today = 0;
    for (const v of visits) {
      const now = d * 1440 + v;
      for (const x of D) {
        if (x.run) {
          if (x.run.end > now) continue;
          if (x.run.bp && x.day !== Math.floor(x.run.end / 1440)) { trialled++; if (rnd() * 10_000 < x.run.bp) { ill++; today++; x.sick = x.run.end + HEAL; x.day = Math.floor(x.run.end / 1440); } }
          x.run = null;
        }
        if (x.sick > now) { blocked++; if (cured) { used++; x.sick = 0; } else { lost++; continue; } }
        x.st = Math.min(100, x.st + (now - x.at) / 6); x.at = now; if (x.st < 10) continue;
        x.st -= 10; trips++; x.run = { end: now + SLOT, bp: c.type === x.type && trips > S.newcomerTrips ? climate.chanceBp(x.res, S) : 0 };
      }
    }
    worst = Math.max(worst, today);
  }
  return { trips: trips / DAYS, ill: ill / DAYS, per: ill / DAYS / count, rate: 100 * ill / Math.max(1, trips), lost: 100 * lost / Math.max(1, trips + lost), used: used / DAYS, worst };
}
console.log(`Risque de base ${S.basePct} %, guérison gratuite en ${HEAL} min, résistance ${Math.min(...Object.values(S.resist.profile)) - S.resist.ownSpread} à ${S.resist.max} ; ${DAYS} jours simulés, neuf types en parts égales.\n`);
console.log('Résistance → chance par sortie un jour défavorable'); for (const r of [6, 14, 20, 30, 40]) console.log(`  ${String(r).padStart(2)} → ${f2(climate.chanceBp(r, S) / 100)} %`);
for (const [name, visits] of Object.entries(VISITS)) for (const level of [1, 10]) {
  console.log(`\n${name}, niveau ${level}\n  Diglings | sorties/j | malades/j | par Digling, 1 tous les | sorties perdues sans soin | remèdes utiles/j | pire jour`);
  for (const n of [1, 5, 20, 200]) { seed = 7 + n; const a = play(n, level, visits, false, n < 9 ? n : 9), b = play(n, level, visits, true, n < 9 ? n : 9); console.log(`  ${String(n).padStart(8)} | ${f1(a.trips).padStart(9)} | ${f2(a.ill).padStart(9)} | ${(a.per ? `${Math.round(1 / a.per)} j` : 'aucun').padStart(23)} | ${`${f2(a.lost)} %`.padStart(25)} | ${f2(b.used).padStart(16)} | ${a.worst}`); }
}
console.log('\nPar type (20 Diglings du même type, actif, niveau 1) : malades par jour défavorable');
for (const x of climate.CLIMATES) { const days = Array.from({ length: DAYS }, (_, d) => climate.climateOn(d, { ...S }).id).filter(id => id === x.id).length; console.log(`  ${x.type.padEnd(8)} ${days} jours sur ${DAYS} (${f1(100 * days / DAYS)} %)`); }
console.log('\nRemèdes'); for (const r of pharmacy.REMEDIES) { const x = pharmacy.DEFAULTS.recipes[r.id]; console.log(`  ${r.names.fr.padEnd(18)} ${Object.entries(x.materials).map(([k, q]) => `${q} ${k}`).join(' + ')} · ${x.minutes} min · 0 pièce · ${r.treats.length} maladies`); }
db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true });
