#!/usr/bin/env node
'use strict';
/**
 * materials-288-watch.js — flux réels des matériaux, en LECTURE SEULE (#288) : entrées par source, dépenses, solde et stock par matériau, boutique et ruptures.
 * Agrégats seulement, sans nom ni identifiant. Compte de recette (#270) exclu. À lancer le 06/01 et le 11/01/2027, puis une semaine après la bascule du 11/01.
 *
 *   node tools/balance/materials-288-watch.js --db <base> [--from AAAA-MM-JJ] [--to AAAA-MM-JJ]      (défaut : saison en cours)
 */
const Database = require('better-sqlite3');
const arg = n => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; };
const db = new Database(arg('db'), { readonly: true, fileMustExist: true });
const season = db.prepare("SELECT start_at FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get();
const from = arg('from') ?? String(season?.start_at ?? '0000').slice(0, 10), to = arg('to') ?? '9999-12-31', w = [from, `${to} 23:59:59`];
const NOT_QA = 'AND user_id NOT IN (SELECT user_id FROM qa_accounts)';
const f = x => (x == null ? '—' : Math.round(x).toLocaleString('fr-FR')), table = (h, r) => console.log(`\n| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n${r.map(x => `| ${x.join(' | ')} |`).join('\n')}`);
const MATS = ['pierre', 'charbon', 'gres', 'granite', 'minerai_fer', 'argile', 'bois', 'minerai_or', 'quartz', 'obsidienne', 'minerai_argent'];
const GROUPS = { Mine: ['mined', 'rune'], 'Bloc profond': ['mined_deep'], 'Forge et monuments': ['mined_bonus'], 'Auto-Dig absent': ['autodig_offline'], Coffres: ['mined_chest'], Diglings: ['exploration'], Achats: ['buy'] };
const rows = db.prepare(`SELECT item, kind, SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) i, -SUM(CASE WHEN delta < 0 THEN delta ELSE 0 END) o FROM inventory_ledger WHERE created_at BETWEEN ? AND ? ${NOT_QA} GROUP BY item, kind`).all(...w);
const sum = (item, key, kinds) => rows.filter(r => r.item === item && (!kinds || kinds.includes(r.kind))).reduce((a, r) => a + r[key], 0);
const known = Object.values(GROUPS).flat(), players = db.prepare(`SELECT COUNT(DISTINCT user_id) n FROM inventory_ledger WHERE created_at BETWEEN ? AND ? ${NOT_QA}`).get(...w).n;
console.log(`# Matériaux du ${from} au ${to === '9999-12-31' ? 'maintenant' : to} : ${players} joueur(s)${players < 3 ? ' (trop peu pour conclure)' : ''}`);
table(['Matériau', ...Object.keys(GROUPS), 'Autres', 'Total gagné', 'Dépensé', 'Dépensé / gagné', 'En stock'], MATS.map(m => {
  const got = sum(m, 'i'), out = sum(m, 'o'), other = rows.filter(r => r.item === m && !known.includes(r.kind)).reduce((a, r) => a + r.i, 0);
  return [m, ...Object.values(GROUPS).map(k => f(sum(m, 'i', k))), f(other), f(got), f(out), got ? `${Math.round(100 * out / got)} %` : '—', f(db.prepare(`SELECT SUM(qty) q FROM inventory_stock WHERE item = ? ${NOT_QA}`).get(m).q ?? 0)];
}));
const deal = t => new Map(db.prepare(`SELECT item, SUM(qty) q, COUNT(DISTINCT user_id) u, SUM(total_cents) / 100.0 c FROM ${t} WHERE scope = 'real' AND created_at BETWEEN ? AND ? ${NOT_QA} GROUP BY item`).all(...w).map(r => [r.item, r]));
const sold = deal('material_sales'), bought = deal('material_buys'), end = Math.min(Date.now(), Date.parse(`${to}T23:59:59Z`)), start = Math.max(Date.parse(`${from}T00:00:00Z`), 0);
/** Part du temps où le stock commun de ce matériau était vide. */
function empty(item) {
  let t = start, stock = 0, ms = 0;
  for (const r of db.prepare("SELECT qty_after q, created_at a FROM material_pool_ledger WHERE scope = 'real' AND item = ? ORDER BY id").all(item)) {
    const at = Date.parse(`${r.a.replace(' ', 'T')}Z`); if (at > end) break;
    if (at > t) { if (!stock) ms += at - t; t = at; } stock = r.q;
  }
  if (!stock) ms += Math.max(0, end - t);
  return Math.round(100 * ms / Math.max(1, end - start));
}
table(['Boutique', 'Vendu', 'Vendeurs', 'Acheté', 'Acheteurs', 'Pièces versées', 'Pièces encaissées', 'Stock commun', 'Temps en rupture'], MATS.filter(m => m !== 'bois').map(m => [m, f(sold.get(m)?.q ?? 0), sold.get(m)?.u ?? 0, f(bought.get(m)?.q ?? 0), bought.get(m)?.u ?? 0, f(sold.get(m)?.c ?? 0), f(bought.get(m)?.c ?? 0),
  f(db.prepare("SELECT qty FROM material_pool WHERE scope = 'real' AND item = ?").get(m)?.qty ?? 0), `${empty(m)} %`]));
db.close();
