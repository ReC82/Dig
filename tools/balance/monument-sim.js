#!/usr/bin/env node
/**
 * monument-sim.js — Calibrage des recettes de monuments sur l'activité RÉELLE (#132).
 *
 * Lit (lecture seule) une COPIE de la base : blocs validés par type des N joueurs les plus actifs
 * (`badge_player_stats` « blocks:<id> », crédités par le serveur, bornés par la profondeur retenue) et
 * estime le débit du groupe par jour = total ÷ jours d'activité du joueur le plus assidu (hypothèse prudente :
 * tout le monde joue les mêmes jours). Puis propose, pour chaque monument, une quantité par matériau =
 * débit × jours cibles × part (matériau principal 100 %, accents 10–30 %), arrondie à la dizaine.
 *
 * Usage : node tools/balance/monument-sim.js <copie.sqlite> [N=5]
 * Ne jamais viser server/data/dig.sqlite : faire d'abord `sqlite3 … ".backup /tmp/copie.sqlite"`.
 */
'use strict';

const path = require('path');
const Database = require('better-sqlite3');

const file = process.argv[2];
const N = Number(process.argv[3] || 5);
if (!file || path.resolve(file).includes(path.join('server', 'data'))) {
  console.error('Usage : node tools/balance/monument-sim.js <copie.sqlite> [N] (copie hors server/data)');
  process.exit(1);
}

/** Monuments de Noël 2026 : difficulté croissante (jours du groupe) ; parts = fraction du débit du matériau. */
const PLAN = [
  { slug: 'noel-2026-pere-noel-pierre', days: 3, parts: { pierre: 1, gres: 0.3, charbon: 0.2 } },
  { slug: 'noel-2026-pere-noel-fer', days: 6, parts: { minerai_fer: 1, granite: 0.25, charbon: 0.3 } },
  { slug: 'noel-2026-pere-noel-or', days: 10, parts: { minerai_or: 1, rubis: 0.2, pierre: 0.12 } },
];

function run() {
  const d = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const top = d.prepare("SELECT user_id FROM badge_player_stats WHERE stat = 'blocks_total' ORDER BY value DESC LIMIT ?").all(N).map(r => r.user_id);
    if (!top.length) throw new Error('aucun joueur avec des blocs validés');
    const q = `IN (${top.map(() => '?').join(',')})`;
    const days = d.prepare(`SELECT MAX(value) m FROM badge_player_stats WHERE stat = 'play_days' AND user_id ${q}`).get(...top).m || 1;
    const per = {};
    for (const r of d.prepare(`SELECT substr(stat, 8) id, SUM(value) n FROM badge_player_stats WHERE stat LIKE 'blocks:%' AND user_id ${q} GROUP BY stat`).all(...top)) per[r.id] = r.n;
    const total = Object.values(per).reduce((a, b) => a + b, 0);
    const rate = id => (per[id] ?? 0) / days;
    const round10 = x => Math.max(10, Math.round(x / 10) * 10);
    const plan = PLAN.map(p => ({ slug: p.slug, days: p.days,
      recipe: Object.entries(p.parts).map(([item, share]) => ({ item, qty: round10(rate(item) * p.days * share), ratePerDay: Number(rate(item).toFixed(1)) })) }));
    return { players: top.length, blocks: total, activeDays: days, groupBlocksPerDay: Number((total / days).toFixed(1)), plan };
  } finally { d.close(); }
}

if (require.main === module) console.log(JSON.stringify(run(), null, 2));
module.exports = { PLAN, run };
