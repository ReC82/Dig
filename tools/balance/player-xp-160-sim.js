#!/usr/bin/env node
/**
 * player-xp-160-sim.js — Niveau du joueur et compétences (#160) : XP par semaine et niveaux atteints, coût des rangs, effet sur le minage, la fabrication et le mana.
 * Barème lu dans server/playerXp.js. Base réelle facultative, lecture seule, sans aucun nom de joueur. Instantané.
 *   node tools/balance/player-xp-160-sim.js [--db /home/ubuntu/Dig/server/data/dig.sqlite]
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-player-xp-160-${process.pid}.sqlite`;
const path = require('path'), fs = require('fs'), root = (...p) => path.join(__dirname, '..', '..', ...p);
const X = require(root('server', 'playerXp')), { PlayerLevel: L } = require(root('public', 'js', 'playerLevel')), D = X.DEFAULTS, f = (n, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
const table = (h, r) => console.log(`\n| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n${r.map(l => `| ${l.join(' | ')} |`).join('\n')}`);
const lv = xp => L.levelFor(xp, D), max = D.skills.endurance.maxRank, full = max * (max + 1) / 2;
table(['Niveau', 'XP totale', 'Points gagnés'], [2, 3, 5, 10, 16, 20, 30, 46].map(n => [n, f(L.total(n, D)), n - 1]));
console.log(`\nUne compétence complète : ${full} points, soit niveau ${full + 1} (${f(L.total(full + 1, D))} XP). Les trois : ${3 * full} points, niveau ${3 * full + 1} (${f(L.total(3 * full + 1, D))} XP).`);
// Premières fois estimées : 4 la première semaine, 2 ensuite, à 8 XP en moyenne
const at = (b, w) => b * w * D.xp.blocks + (4 + 2 * (w - 1)) * 8;
table(['Blocs à la main par saison', 'Niveau après 1 saison', '4 saisons', '12 saisons', '26 saisons'], [50, 150, 350, 750, 1500].map(b => [b, ...[1, 4, 12, 26].map(w => lv(at(b, w)))]));
table(['Blocs à la main par heure', 'XP par heure', 'Minutes du niveau 1 au 2', 'Heures jusqu\'à une compétence complète'], [60, 120, 240].map(b => [b, b * D.xp.blocks, f(50 / b * 60), f(L.total(full + 1, D) / b, 1)]));
const i = process.argv.indexOf('--db');
if (i > 0) {
  const d = new (require('better-sqlite3'))(process.argv[i + 1], { readonly: true }), users = d.prepare('SELECT id FROM users').all().map(u => u.id), cur = d.prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id;
  const rows = users.map(u => { const b = d.prepare('SELECT COALESCE(SUM(MIN(r.effective_manual_blocks, r.manual_blocks)), 0) n FROM season_rankings r JOIN seasons s ON s.id = r.season_id WHERE r.user_id = ? AND s.start_at >= ?').get(u, X.SINCE).n; let x = b * D.xp.blocks;
    for (const [k, l] of Object.entries(X.FACTS)) { const seen = new Set(); for (const q of l) for (const r of d.prepare(q).all(u)) if (r.k) seen.add(r.k); x += seen.size * D.xp[k]; } return [b, x, lv(x), lv(x) - 1]; }).sort((a, b) => b[1] - a[1]);
  console.log('\nCrédit du passé, compte par compte (anonyme)'); table(['Blocs repris', 'XP', 'Niveau', 'Points'], rows.map(r => r.map(v => f(v))));
  const old = d.prepare('SELECT COALESCE(SUM(MIN(r.effective_manual_blocks, r.manual_blocks)), 0) n FROM season_rankings r JOIN seasons s ON s.id = r.season_id WHERE s.start_at < ?').get(X.SINCE).n; console.log(`Blocs d'avant la validation par le serveur, non repris : ${f(old)}.`);
  const p = JSON.parse(d.prepare("SELECT value FROM pickaxe_charge_settings WHERE key = 'config'").get()?.value ?? '{}'), cap = p.capacity ?? 5000, regen = p.regenSeconds ?? 10;
  const day = 86400 / regen; console.log(`\nPioche réelle : réserve ${f(cap)} coups, un coup toutes les ${f(regen)} s (${f(day)} par jour, plein en ${f(cap * regen / 3600, 1)} h).`);
  table(['Rang', 'Réserve', 'Coups de plus par réserve vidée puis remplie', 'Gain maximal par jour (une seule visite)', 'Gain si le joueur revient avant le plein'], [1, 2, 5].map(r => { const c = L.capacity(cap, r), a = Math.min(day, c) - Math.min(day, cap); return [r, f(c), `+${c - cap}`, `+${f(a)}`, '0']; }));
  const s = cur && d.prepare('SELECT SUM(manual_blocks) b, SUM(manual_clicks) k FROM season_rankings WHERE season_id = ?').get(cur); if (s?.b) console.log(`Saison en cours : ${f(s.k / s.b, 1)} clics par bloc à la main en moyenne.`);
  d.close();
}
const plank = 10, lots = [1, 5, 10];
table(['Planches (10 min pièce)', 'Sans', 'Rang 1', 'Rang 2', 'Rang 5'], lots.map(n => [n, ...[0, 1, 2, 5].map(r => `${f(L.craftMs(n * plank * 60_000, r * D.skills.main_experte.perRank) / 60_000, 1)} min`)]));
console.log(`Atelier occupé sans arrêt au rang 5 : ${f((1 / 0.9 - 1) * 100, 1)} % de production en plus, à recette et matériaux par planche inchangés.`);
for (const e of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + e, { force: true });
