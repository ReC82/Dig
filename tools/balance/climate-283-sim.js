#!/usr/bin/env node
/**
 * tools/balance/climate-283-sim.js — Effet des bienfaits du climat (#283) sur le nombre de récoltes, de découvertes, de cultures et de seaux, face au même jeu sans
 * climat. Base temporaire vide, supprimée à la fin ; aucune donnée réelle, résultat identique à chaque lancement.
 *   node tools/balance/climate-283-sim.js
 * Durées, vitesses et effets lus dans le vrai moteur. Le joueur vient à heures fixes ; à chaque visite il récupère ce qui est prêt et relance tout. Énergie : ⚡10 par récolte, +20/h, 100 au plus (règles réelles).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'dig-climate-283-')); process.env.DB_FILE = path.join(dir, 'sim.sqlite'); process.env.NODE_ENV = 'test';
const log = console.log; console.log = () => {}; const db = require('../../server/db'); db.initDb(); require('../../server/previews').init(); console.log = log;
const climate = require('../../server/climate'), fx = require('../../server/climateEffects'), Stats = require('../../server/diglingStats'), crops = require('../../server/crops');
const S = climate.DEFAULTS, DAYS = 90, TYPES = climate.CLIMATES.map(c => c.type), W = crops.settings(), BASE = 30, OFF = { ...S, boons: false, banes: false };
const every = (a, b, n) => Array.from({ length: Math.floor((b - a) / n) + 1 }, (_, i) => a + i * n);
const VISITS = { 'nouveau, 3 visites par jour': [480, 780, 1200], 'actif, toutes les 30 min de 8 h à 22 h': every(480, 1320, 30), 'très actif, toutes les 5 min de 8 h à 22 h': every(480, 1320, 5) };
const day = d => climate.climateOn(d, S).id, f1 = x => (Math.round(x * 10) / 10).toFixed(1), pc = (a, b) => `${a >= b ? '+' : '−'}${f1(Math.abs(100 * (a / b - 1)))} %`;

function trips(visits, count, level, s) {
  const D = Array.from({ length: count }, (_, i) => ({ type: TYPES[i % 9], end: 0, st: 100, at: 0 })); let n = 0;
  for (let d = 0; d < DAYS; d++) { const c = day(d); for (const v of visits) { const now = d * 1440 + v; for (const x of D) { if (x.end > now) continue; const st = Math.min(100, x.st + (now - x.at) / 3); if (st < 10) continue; x.st = st - 10; x.at = now;
    const ms = Stats.tripMs(BASE * 60_000, Stats.speedAt({ id: '-', typeId: x.type }, level), 0); x.end = now + fx.scale(ms, fx.pctOf(c, 'harvest', x.type, s), BASE * 60_000 * fx.TRIP_FLOOR) / 60_000; n++; } } }
  return n / DAYS;
}
/** Une activité relancée à chaque visite où elle est prête. `len(jour)` en minutes. */
function loop(visits, len) { let n = 0, end = 0; for (let d = 0; d < DAYS; d++) for (const v of visits) { const now = d * 1440 + v; if (end > now) continue; end = now + len(day(d)); n++; } return n / DAYS; }
const famOf = id => fx.FAMILIES.find(f => f.plants.includes(id)).id;
log(`Climats : ${DAYS} jours, dix fois chacun. Part des jours avec un bienfait de récolte pour un type donné : ${f1(100 / 9)} %.\n`);
for (const [name, v] of Object.entries(VISITS)) {
  log(name);
  for (const [n, l] of [[1, 1], [9, 1], [45, 1], [45, 10]]) { const a = trips(v, n, l, OFF), b = trips(v, n, l, S); log(`  récoltes, ${String(n).padStart(2)} Digling(s) niveau ${String(l).padStart(2)} : ${f1(a)} → ${f1(b)} par jour (${pc(b, a)})`); }
  const adv = s => loop(v, c => 120 * (100 + fx.pctOf(c, 'discovery', 'feu', s)) / 100), w = s => loop(v, c => W.well.minutes * (100 + fx.pctOf(c, 'well', null, s)) / 100);
  log(`  découvertes d'un Digling Feu : ${f1(adv(OFF))} → ${f1(adv(S))} (${pc(adv(S), adv(OFF))}) · cycles de puits : ${f1(w(OFF))} → ${f1(w(S))} (${pc(w(S), w(OFF))})`);
  for (const id of ['ble', 'champignon', 'saxifrage']) { const g = s => loop(v, c => W.plants[id].minutes * (100 + fx.pctOf(c, 'plants', famOf(id), s)) / 100), a = g(OFF), b = g(S); log(`  ${id.padEnd(10)} par parcelle : ${a.toFixed(2)} → ${b.toFixed(2)} récoltes par jour (${pc(b, a)})`); }
}
log('\nCumuls (récolte de 30 min)'); for (const [sp, load] of [[0, 0], [5, 0], [20, 0], [20, 12], [0, 12]]) { const ms = Stats.tripMs(BASE * 60_000, sp, load); log(`  vitesse +${sp} %, charge +${load} % : ${f1(ms / 60_000)} min → ${f1(fx.scale(ms, -15, BASE * 60_000 * fx.TRIP_FLOOR) / 60_000)} min un jour favorable, ${f1(fx.scale(ms, -20, BASE * 60_000 * fx.TRIP_FLOOR) / 60_000)} min au réglage maximal`); }
db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true });
