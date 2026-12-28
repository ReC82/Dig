/**
 * Simulation du barème des missions de la semaine (#217) : objectifs par profil, effort en séances de 30 min (60 blocs) et valeur
 * approximative des récompenses aux prix de la Boutique. Base jetable, aucune donnée de joueur.
 *   node tools/balance/weekly-missions-217-sim.js
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-weekly-217-'));
process.env.DB_FILE = path.join(dir, 'sim.sqlite');
const log = console.log; console.log = () => {};
const db = require('../../server/db');
db.initDb();
for (const mod of ['blockCatalog', 'missionCatalog', 'previews', 'monuments', 'materialSale', 'runes', 'bombs']) require(`../../server/${mod}`).init();
console.log = log;
const mc = require('../../server/missionCatalog'), wc = require('../../server/weeklyCatalog');
const sale = require('../../server/materialSale').priceTable(), runes = require('../../server/runes').priceTable(), bombs = require('../../server/bombs').catalog();
const value = r => ({ material: () => (sale[r.item]?.unitCents ?? 0) / 100 * r.qty, bomb: () => bombs.find(b => b.item === r.item).priceCents / 100 * r.qty,
  rune: () => runes[r.item].priceCents / 100 * r.qty, coins: () => r.qty })[r.kind]?.() ?? null;
const txt = r => `${r.qty} ${r.item ?? r.kind}`;
for (const p of wc.simulate(wc.PROPOSAL, { weeks: 6 }).profiles) {
  const prof = wc.PROFILES.find(x => x.id === p.id), day = mc.expectedPerDay({ depth: 1, ...prof }, 60);
  log(`\n${p.label} (référence ${p.level} m) — séance de 60 blocs dès 1 m : ${day.chests.toFixed(1)} coffres, ${day.ores.toFixed(1)} minerais, ${day.coins} pièces`);
  const seen = new Map(), freq = {};
  for (const w of p.plans) for (const m of w.missions) { seen.set(m.id, m); freq[m.id] = (freq[m.id] ?? 0) + 1; }
  for (const m of seen.values()) log(`  ${m.id.padEnd(13)} ${String(m.target).padStart(4)}  → ${m.reward.map(r => `${txt(r)}${value(r) ? ` (≈ ${Math.round(value(r))} pièces)` : ''}`).join(' + ')} · ${freq[m.id]}/6 semaines`);
  log(`  missions par semaine : ${p.plans.map(w => w.missions.length).join(', ')} · final : ${wc.PROPOSAL.completion.map(txt).join(' + ')}`);
}
fs.rmSync(dir, { recursive: true, force: true });
