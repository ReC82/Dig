#!/usr/bin/env node
/**
 * charcoal-296-sim.js — Four à charbon (#296) : temps et bois par lot, charbon par semaine selon le bois récolté, comparaison avec les sources réelles, revente.
 * Recettes lues dans les modules du jeu. Journal réel facultatif, lecture seule. Instantané.
 *   node tools/balance/charcoal-296-sim.js [--db /home/ubuntu/Dig/server/data/dig.sqlite]
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-charcoal-296-${process.pid}.sqlite`;
const path = require('path'), fs = require('fs'), root = (...p) => path.join(__dirname, '..', '..', ...p), { DigAltar } = require(root('public', 'js', 'altar'));
const C = require(root('server', 'charcoal')), A = require(root('server', 'altars')), x = C.DEFAULTS, f = (n, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
const table = (h, r) => console.log(`\n| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n${r.map(l => `| ${l.join(' | ')} |`).join('\n')}`);
console.log(`Recette : ${x.bois} bois → 1 charbon, ${x.minutes} min, lot de ${x.maxQty} au plus. Four allumé sans arrêt : ${f(1440 / x.minutes)} charbon par jour pour ${f(1440 / x.minutes * x.bois)} bois.`);
const fin = m => DigAltar.quote(A.DEFAULTS.autel_bois, m * 60_000, 'finish').price;
table(['Charbon', 'Bois', 'Durée', 'Finir à l\'autel'], [1, 5, 10, x.maxQty].map(n => [n, n * x.bois, `${n * x.minutes} min`, f(fin(n * x.minutes))]));
table(['Bois consacré par jour', 'Charbon par jour', 'Four occupé'], [6, 15, 30, 60, 120].map(b => [b, f(b / x.bois, 1), `${f(b / x.bois * x.minutes / 60, 1)} h`]));
const i = process.argv.indexOf('--db');
if (i > 0) {
  const d = new (require('better-sqlite3'))(process.argv[i + 1], { readonly: true }), since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
  const rows = d.prepare("SELECT item, kind, SUM(delta) n, COUNT(DISTINCT user_id) players FROM inventory_ledger WHERE item IN ('bois', 'charbon') AND created_at >= ? GROUP BY 1, 2 ORDER BY 1, 3 DESC").all(since);
  console.log('\nJournal réel, 7 derniers jours, tous joueurs confondus'); table(['Objet', 'Origine ou usage', 'Quantité', 'Joueurs'], rows.map(r => [r.item, r.kind, f(r.n), r.players]));
  const sum = (it, s) => rows.filter(r => r.item === it && Math.sign(r.n) === s).reduce((t, r) => t + r.n, 0), wood = sum('bois', 1) + sum('bois', -1);
  console.log(`\nBois restant de la semaine : ${f(wood)}, soit ${f(Math.max(0, wood) / x.bois)} charbon de plus, contre ${f(sum('charbon', 1))} trouvés et ${f(-sum('charbon', -1))} dépensés.`);
  d.close();
}
for (const e of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + e, { force: true });
