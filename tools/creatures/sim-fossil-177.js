#!/usr/bin/env node
/**
 * tools/creatures/sim-fossil-177.js — simulation ISOLÉE de la collection fossile (#177) sur le catalogue de blocs réellement
 * servi (dernière version publiée de block_catalog_versions, base ouverte en LECTURE SEULE). Aucune écriture, aucun crédit.
 *
 * Règle simulée (identique à creatures.processSave) : par bloc légendaire (ou diamant) cassé à la main ≥ 250 m, UN jet de
 * `chance` pour tout le pool ; succès → type uniforme parmi les éditions encore accessibles au joueur (stock > 0, pas
 * encore détenue) ; 9 éditions × 20 œufs, 1 par joueur et par édition.
 *
 * Usage : node tools/creatures/sim-fossil-177.js --db /chemin/base.sqlite [--chance 0.1] [--runs 2000] [--luck 0]
 */
'use strict';

const path = require('path');
const Database = require('better-sqlite3');
const { odds } = require('../../server/blockCatalog');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dbPath = arg('db');
if (!dbPath || !path.isAbsolute(dbPath)) { console.error('--db /chemin/absolu/base.sqlite obligatoire (lecture seule)'); process.exit(2); }
const CHANCE = Number(arg('chance', 0.1));
const RUNS = Number(arg('runs', 2000));
const LUCK = Number(arg('luck', 0));
const TYPES = 9, CAP = 20;

const conn = new Database(dbPath, { readonly: true, fileMustExist: true });
const row = conn.prepare('SELECT version, types FROM block_catalog_versions ORDER BY version DESC LIMIT 1').get();
const types = JSON.parse(row.types).filter(t => t.active !== false);
const target = new Set(types.filter(t => t.rarity === 'legendaire').map(t => t.id).concat('diamant'));
conn.close();

// mulberry32 : reproductible
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pct = (x, d = 2) => `${(x * 100).toFixed(d)} %`;
const q = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

console.log(`Catalogue servi : version ${row.version} — matériaux ciblés : ${[...target].sort().join(', ')} — jet ${pct(CHANCE, 0)} par bloc éligible, Chance ${LUCK}\n`);
console.log('| Profondeur | Part de blocs ciblés | Œuf par bloc manuel | Par type (9 ouverts) | Blocs manuels / œuf (moy.) |');
console.log('|---|---|---|---|---|');
const legAt = {};
for (const d of [250, 500, 700, 900]) {
  const o = odds(types, d, LUCK);
  const L = o.filter(x => target.has(x.id)).reduce((a, x) => a + x.p, 0);
  legAt[d] = L;
  const per = L * CHANCE;
  console.log(`| ${d} m | ${pct(L)} (${o.filter(x => target.has(x.id)).map(x => `${x.id} ${pct(x.p)}`).join(', ')}) | ${pct(per, 3)} | ${pct(per / TYPES, 4)} | ${per > 0 ? Math.round(1 / per) : '∞'} |`);
}

/** Monte-Carlo : `players` mineurs (blocs manuels/jour au-delà de 250 m), profondeur fixe. */
function scenario(name, players, depth, days = 365) {
  const L = legAt[depth];
  const first = [], all9 = [], soldOut = [], issuedYear = [];
  for (let run = 0; run < RUNS; run++) {
    const r = rng(1000 + run);
    const stock = Array(TYPES).fill(CAP);
    const owned = players.map(() => new Set());
    let firstDay = null, soldDay = null;
    const done9 = [];
    let issued = 0;
    for (let day = 1; day <= days; day++) {
      players.forEach((bpd, i) => {
        // nombre de blocs ciblés du jour ~ binomiale (approximée par tirages)
        for (let b = 0; b < bpd; b++) {
          if (r() >= L) continue;
          const avail = stock.map((s, t) => (s > 0 && !owned[i].has(t) ? t : -1)).filter(t => t >= 0);
          if (!avail.length) continue;
          if (r() >= CHANCE) continue;
          const t = avail[Math.floor(r() * avail.length)];
          stock[t]--; owned[i].add(t); issued++;
          if (firstDay == null) firstDay = day;
          if (owned[i].size === TYPES && done9[i] == null) done9[i] = day;
        }
      });
      if (soldDay == null && stock.every(s => s === 0)) soldDay = day;
    }
    if (firstDay != null) first.push(firstDay);
    if (done9[0] != null) all9.push(done9[0]);
    if (soldDay != null) soldOut.push(soldDay);
    issuedYear.push(issued);
  }
  const fmt = (a, p) => { const v = q(a, p); return v == null ? '—' : `${v} j`; };
  console.log(`| ${name} | ${depth} m | ${fmt(first, 0.5)} / ${fmt(first, 0.9)} | ${all9.length >= RUNS / 2 ? fmt(all9, 0.5) : `> 1 an (${Math.round(100 * all9.length / RUNS)} %)`} | ${soldOut.length >= RUNS / 2 ? fmt(soldOut, 0.5) : `jamais en 1 an (${Math.round(100 * soldOut.length / RUNS)} %)`} | ${q(issuedYear, 0.5)} |`);
}
console.log(`\nMonte-Carlo (${RUNS} tirages par cas, 1 an) — blocs/jour = blocs cassés à la main au-delà de 250 m :\n`);
console.log('| Scénario | Profondeur | 1er œuf du groupe (médiane / 90 %) | 9 types pour le plus actif (médiane) | 180 œufs épuisés (médiane) | Œufs émis en 1 an (médiane) |');
console.log('|---|---|---|---|---|---|');
const calm = [40, 10], challenge = [120, 80, 60, 40, 40, 20], growth = Array(25).fill(40), large = Array(60).fill(60);
for (const d of [250, 500]) { scenario('Calme (2 mineurs)', calm, d); scenario('Challenge (6 mineurs)', challenge, d); }
scenario('Croissance (25 mineurs × 40)', growth, 250);
scenario('Croissance (25 mineurs × 40)', growth, 700);
scenario('Grand public (60 mineurs × 60)', large, 900);
