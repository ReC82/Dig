#!/usr/bin/env node
/**
 * material-sale-sim.js — Barème provisoire de la revente des matériaux (#134) : valeur de revente du stock réel.
 *
 * Lit une COPIE de la base (jamais server/data/dig.sqlite) : mélange réel des matériaux validés (`badge_player_stats`
 * « blocks:<id> », hors coffres et festifs) et catalogue publié. Calcule, au barème `pct` % de la récompense de BASE :
 *   - le prix unitaire de chaque matériau et la valeur moyenne d'un matériau du mélange réel ;
 *   - ce que rapporterait la vente de TOUT le stock collecté par chaque joueur (anonymisé par rang) ;
 *   - par profil de saison (#129 : blocs validés par saison), la revente d'une saison de stock comparée aux pièces
 *     gagnées dans la saison et aux premiers niveaux d'amélioration (risque de liquidation en début de saison).
 *
 * Usage : node tools/balance/material-sale-sim.js <copie.sqlite> [--pct=2] [--weeks=1,4]
 */
'use strict';
const Database = require('better-sqlite3');

const file = process.argv[2];
if (!file || /server\/data\/dig\.sqlite$/.test(file)) { console.error('Usage : node tools/balance/material-sale-sim.js <copie.sqlite> [--pct=2]'); process.exit(1); }
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const pct = Number(arg('pct', '2'));
const weeks = arg('weeks', '1,4').split(',').map(Number);
const d = new Database(file, { readonly: true });
const types = JSON.parse(d.prepare('SELECT types FROM block_catalog_versions ORDER BY version DESC LIMIT 1').get().types);
const mats = new Map(types.filter(t => t.category !== 'coffre' && !t.festive && !String(t.id).startsWith('festif_')).map(t => [t.id, t]));
const cents = id => Math.max(1, Math.round((mats.get(id)?.reward ?? 0) * pct));
const fmt = c => (c / 100).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rows = d.prepare("SELECT user_id, substr(stat, 8) item, value FROM badge_player_stats WHERE stat LIKE 'blocks:%' AND value > 0").all().filter(r => mats.has(r.item));

console.log(`## Barème ${pct} % de la récompense de base\n\n| Matériau | Rareté | Récompense de base | Prix unitaire |\n|---|---|---|---|`);
for (const t of [...mats.values()].sort((a, b) => a.reward - b.reward)) console.log(`| ${t.id} | ${t.rarity} | ${t.reward} | ${fmt(cents(t.id))} |`);

const mix = new Map();
for (const r of rows) mix.set(r.item, (mix.get(r.item) ?? 0) + r.value);
const units = [...mix.values()].reduce((a, b) => a + b, 0);
const value = [...mix.entries()].reduce((a, [id, n]) => a + n * cents(id), 0);
const avg = units ? value / units : 0;
console.log(`\n## Mélange réel (tous joueurs, depuis le début des compteurs par type)\n\n${units} matériaux validés, valeur de revente totale ${fmt(value)} pièces, **moyenne ${fmt(Math.round(avg))} pièce par matériau**.`);
const top = [...mix.entries()].map(([id, n]) => [id, n, n * cents(id)]).sort((a, b) => b[2] - a[2]).slice(0, 6);
console.log(`Principales sources de valeur : ${top.map(([id, n, c]) => `${id} ${n} u. → ${fmt(c)} (${Math.round(c / value * 100)} %)`).join(' · ')}.`);

const by = new Map();
for (const r of rows) { const e = by.get(r.user_id) ?? { units: 0, cents: 0 }; e.units += r.value; e.cents += r.value * cents(r.item); by.set(r.user_id, e); }
console.log('\n## Par joueur (anonyme) : vente de TOUT le stock collecté\n\n| Rang | Matériaux | Revente totale (pièces) |\n|---|---|---|');
[...by.values()].sort((a, b) => b.cents - a.cents).forEach((e, i) => console.log(`| ${i + 1} | ${e.units} | ${fmt(e.cents)} |`));

// Profils #129 (annexe, section 2) : blocs validés et pièces gagnées sur une saison de 7 jours
const PROFILES = [
  ['Occasionnel', 285, 1_665_409], ['Casual quotidien', 623, 14_316_228], ['Régulier', 682, 15_755_074],
  ['Assidu', 1_727, 134_236_686], ['Bot nocturne', 2_668, 251_723_343],
];
const firstLevels = 100 + 250 + 600 + 1_500;   // Pioche 1 → 5
console.log(`\n## Par profil (#129) : stock gardé puis vendu d'un coup en début de saison\n\nValeur moyenne d'un matériau : ${fmt(Math.round(avg))} pièce (mélange réel ; plus élevée pour un joueur profond).\n`);
console.log(`| Profil | Matériaux / saison | Revente d'1 saison | Part des pièces gagnées dans la saison | ${weeks.map(w => `Stock de ${w} sem. vendu au début de saison`).join(' | ')} | vs Pioche 1→5 (${firstLevels} pièces) |`);
console.log(`|---|---|---|---|${weeks.map(() => '---|').join('')}---|`);
for (const [name, blocks, earned] of PROFILES) {
  const one = blocks * avg;
  console.log(`| ${name} | ${blocks} | ${fmt(Math.round(one))} | ${(one / 100 / earned * 100).toFixed(3)} % | ${weeks.map(w => fmt(Math.round(one * w))).join(' | ')} | ×${(one * Math.max(...weeks) / 100 / firstLevels).toFixed(1)} |`);
}
d.close();
