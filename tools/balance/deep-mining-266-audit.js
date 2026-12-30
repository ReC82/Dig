#!/usr/bin/env node
/**
 * deep-mining-266-audit.js — audit en LECTURE SEULE de la fréquence réelle des légendaires (#266).
 *
 * Lit la base et ses sauvegardes quotidiennes / d'avant déploiement (ouvertes en lecture seule), prend dans chaque partie les compteurs de blocs
 * cassés par type, et compare chaque intervalle entre deux copies à ce que le catalogue publié prédit à ces profondeurs et avec cette Chance.
 * Sortie : agrégats seulement (« propriétaire » = compte n° --owner, « autres » = tous les autres réunis). Aucun nom, e-mail ni identifiant.
 *
 * Lancer : node tools/balance/deep-mining-266-audit.js --db <base> --backups <dossier> [--owner 1] [--json]
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const Database = require('better-sqlite3');
const ROOT = path.join(__dirname, '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };

const LEG = ['emeraude', 'diamant', 'fer_meteorique', 'cristal_ancien'];
const LENS = [0, 0.20, 0.40, 0.65, 0.95, 1.30];

function blocks(types, version) {
  const ctx = { GameState: { relicBonuses: {} }, console, localStorage: undefined };
  vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'public/js/blocks.js'), 'utf8')};this.B=Blocks;`, ctx);
  ctx.B.applyCatalog({ version, types });
  return { odds: (d, mult) => { const p = ctx.B._pool(d, mult), t = p.reduce((s, e) => s + e.w, 0); return p.filter(e => LEG.includes(ctx.B.idOf(e.type))).reduce((s, e) => s + e.w, 0) / t; } };
}
/** Intervalle exact de Poisson à 95 % (Garwood), par dichotomie. */
function poissonCI(k) {
  const cdf = (n, m) => { let t = Math.exp(-m), s = t; for (let i = 1; i <= n; i++) { t *= m / i; s += t; } return s; };
  const solve = f => { let a = 0, b = 4 * k + 20; for (let i = 0; i < 80; i++) { const c = (a + b) / 2; if (f(c)) a = c; else b = c; } return a; };
  return [k ? solve(m => 1 - cdf(k - 1, m) < 0.025) : 0, solve(m => cdf(k, m) > 0.025)];
}
function snapshots(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try { return db.prepare('SELECT user_id, saved_at, data FROM user_saves').all().map(r => ({ uid: r.user_id, at: r.saved_at, d: JSON.parse(r.data) })); }
  finally { db.close(); }
}
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const leg = o => LEG.reduce((a, k) => a + ((o || {})[k] || 0), 0);

function main() {
  const dbFile = arg('db'), dir = arg('backups'), owner = Number(arg('owner', 1));
  const live = new Database(dbFile, { readonly: true });
  const cat = live.prepare('SELECT version, types FROM block_catalog_versions ORDER BY version').all().map(v => ({ version: v.version, types: JSON.parse(v.types) }));
  live.close();
  const sig = v => JSON.stringify(v.types.filter(t => t.active !== false).map(t => [t.id, t.rarity, t.hpBase, t.weight, t.minDepth, t.fadeFrom ?? null, t.fadeWeight ?? null]));
  const same = cat.slice(2).every(v => sig(v) === sig(cat[2]));
  const B = blocks(cat[cat.length - 1].types, cat[cat.length - 1].version);

  const files = [...(dir ? fs.readdirSync(dir).filter(f => f.endsWith('.sqlite')).sort().map(f => path.join(dir, f)) : []), dbFile];
  const by = new Map(), unread = [];
  for (const f of files) {
    let s; try { s = snapshots(f); } catch (e) { unread.push(path.basename(f)); continue; }
    for (const x of s) { const l = by.get(x.uid) || by.set(x.uid, []).get(x.uid); if (!l.length || l[l.length - 1].at < x.at) l.push(x); }
  }
  const rows = [];
  for (const [uid, l] of by) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1].d, b = l[i].d, n = sum(b.stats?.minedByType) - sum(a.stats?.minedByType);
    if (!(n > 0)) continue;
    const reset = (b.seasonStats?.seasonId) !== (a.seasonStats?.seasonId);
    const from = reset ? 1 : a.depth, to = Math.max(b.depth, from + 1), lens = LENS[a.relics?.cracked_lens || 0], lens2 = LENS[b.relics?.cracked_lens || 0];
    const l0 = 1 + 0.1 * (reset ? 0 : a.upgrades?.luck || 0) + lens, l1 = 1 + 0.1 * (b.upgrades?.luck || 0) + lens2;
    let lo = 0, hi = 0; for (let d = from; d < to; d++) { lo += B.odds(d, Math.min(l0, l1)); hi += B.odds(d, Math.max(l0, l1)); }
    rows.push({ who: uid === owner ? 'propriétaire' : 'autres', season: b.seasonStats?.seasonId, at: l[i].at, from, to, luck: b.upgrades?.luck || 0, n, k: leg(b.stats.minedByType) - leg(a.stats?.minedByType), lo: lo / (to - from) * n, hi: hi / (to - from) * n });
  }
  if (process.argv.includes('--json')) { console.log(JSON.stringify(rows)); return; }
  console.log(`Copies lues : ${files.length - unread.length} (illisibles : ${unread.length}). Poids, PV, raretés, profondeurs identiques de la v3 à la v${cat[cat.length - 1].version} : ${same ? 'oui' : 'NON'}.`);
  const groups = {
    'par saison': r => `${r.who} S${r.season + 37}`,
    'avant / après #177 (26/12)': r => `${r.who} ${r.at < '2026-12-26' ? 'avant le 26/12' : 'depuis le 26/12'}`,
    'avant / après le reset du 28/12': r => `${r.who} ${r.at < '2026-12-28' ? 'avant le 28/12' : 'depuis le 28/12'}`,
    'par profondeur de départ': r => `${r.who} ${r.from < 250 ? '< 250 m' : r.from < 500 ? '250–499 m' : '≥ 500 m'}`,
  };
  for (const [title, key] of Object.entries(groups)) {
    const g = {}; for (const r of rows) { const x = g[key(r)] ||= { n: 0, k: 0, lo: 0, hi: 0 }; x.n += r.n; x.k += r.k; x.lo += r.lo; x.hi += r.hi; }
    console.log(`\n### ${title}\n\n| Groupe | Blocs cassés | Légendaires | Observé | IC 95 % | Attendu (catalogue) |\n|---|---|---|---|---|---|`);
    for (const [k, x] of Object.entries(g).sort()) { const ci = poissonCI(x.k).map(v => (100 * v / x.n).toFixed(1)); console.log(`| ${k} | ${x.n} | ${x.k} | ${(100 * x.k / x.n).toFixed(2)} % | ${ci[0]}–${ci[1]} % | ${(100 * x.lo / x.n).toFixed(2)}–${(100 * x.hi / x.n).toFixed(2)} % |`); }
  }
}
module.exports = { poissonCI, LEG };
if (require.main === module) main();
