#!/usr/bin/env node
/**
 * deep-mining-266-watch.js — suivi en LECTURE SEULE de la bascule du minage profond (#266) : dernières saisons côte à côte. Agrégats seulement, sans nom
 * ni identifiant ; une valeur issue de moins de 3 joueurs est marquée « * » (trop peu pour conclure).
 *
 * Lancer : node tools/balance/deep-mining-266-watch.js --db <base> [--seasons 3]
 */
'use strict';
const Database = require('better-sqlite3');
const C = require('../../server/miningCurve');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const med = l => { const s = l.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const f = x => (x == null ? '—' : Math.round(x).toLocaleString('fr-FR'));
const db = new Database(arg('db'), { readonly: true, fileMustExist: true });
const cfg = Object.fromEntries(db.prepare("SELECT key, value FROM admin_config WHERE key LIKE 'mining_curve_%'").all().map(r => [r.key, r.value]));
const day = s => String(s).slice(0, 10), curved = s => /^\d/.test(cfg.mining_curve_from ?? '') && day(s.start_at) >= cfg.mining_curve_from && !(/^\d/.test(cfg.mining_curve_until ?? '') && day(s.start_at) >= cfg.mining_curve_until);
const cols = db.prepare('SELECT * FROM seasons ORDER BY id DESC LIMIT ?').all(Number(arg('seasons', 3))).reverse().map(s => {
  const w = [s.start_at, s.end_at], rk = db.prepare('SELECT user_id, max_depth, manual_blocks FROM season_rankings WHERE season_id = ? AND is_active = 1').all(s.id);
  // Vitesse à plus de 250 m, à la main : échantillons successifs d'un joueur séparés de 2 min au plus
  let blocks = 0, ms = 0, prev = null; const who = new Set();
  for (const r of db.prepare('SELECT user_id u, at_ms t, accepted_depth d, manual_clicks k FROM antibot_save_samples WHERE season_id = ? ORDER BY user_id, at_ms').all(s.id)) {
    if (prev && prev.u === r.u && prev.d >= 250 && r.t - prev.t <= 120_000 && r.k > prev.k && r.d >= prev.d) { blocks += r.d - prev.d; ms += r.t - prev.t; who.add(r.u); }
    prev = r;
  }
  const led = db.prepare("SELECT kind, item, SUM(delta) q FROM inventory_ledger WHERE delta > 0 AND kind IN ('mined', 'mined_deep', 'mined_bonus', 'mined_chest', 'autodig_offline') AND created_at BETWEEN ? AND ? GROUP BY kind, item").all(...w);
  const q = (kind, ids = C.YIELD_IDS) => led.filter(r => r.kind === kind && ids.includes(r.item)).reduce((a, r) => a + r.q, 0);
  const sig = t => db.prepare('SELECT COUNT(*) n FROM security_events WHERE type = ? AND created_at BETWEEN ? AND ?').get(t, ...w).n;
  return { Saison: s.name + (s.status === 'active' ? ' (en cours)' : ''), Règle: curved(s) ? 'adoucie' : 'ancienne', 'Joueurs actifs': f(rk.length), 'Profondeur médiane': f(med(rk.map(r => r.max_depth))), 'Profondeur max': f(Math.max(0, ...rk.map(r => r.max_depth))),
    'Blocs/h à la main dès 250 m': ms ? `${f(blocks / ms * 3_600_000)}${who.size < 3 ? ' *' : ''}` : '—', 'Matériaux de base minés': f(q('mined')), '… deuxième unité dès 250 m': f(q('mined_deep')), '… bonus Forge et monuments': f(q('mined_bonus')), '… lots de coffres': f(q('mined_chest')),
    'Pierre · charbon (total)': ['pierre', 'charbon'].map(i => f(['mined', 'mined_deep', 'mined_bonus', 'mined_chest', 'autodig_offline'].reduce((a, k) => a + q(k, [i]), 0))).join(' · '),
    'Signaux PV (bloc · budget · profondeur)': ['block_hp_mismatch', 'exact_hp_budget', 'damage_budget'].map(sig).join(' · ') };
});
const saves = db.prepare('SELECT data FROM user_saves').all().map(r => JSON.parse(r.data)).filter(d => (d.depth ?? 0) > 1), coins = saves.map(d => (Number.isFinite(d.coinsCents) ? d.coinsCents / 100 : d.coins ?? 0));
db.close();
console.log(`| | ${cols.map(c => c.Saison).join(' | ')} |\n|---|${cols.map(() => '---').join('|')}|`);
for (const k of Object.keys(cols[0]).slice(1)) console.log(`| ${k} | ${cols.map(c => c[k]).join(' | ')} |`);
console.log(`\nPièces en main maintenant (${coins.length} parties commencées) : médiane ${f(med(coins))}, maximum ${f(Math.max(0, ...coins))}.`);
