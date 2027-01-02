#!/usr/bin/env node
'use strict';
/** Contrôle de la base après le test de charge (#140) : intégrité, stocks = journaux, achats et ventes = stock commun, saison. Lecture seule. */
const Database = require('better-sqlite3');
const d = new Database(process.argv[2], { readonly: true, fileMustExist: true }), one = q => d.prepare(q).get().c, bad = [];
const must = (label, c) => { if (c) bad.push(`${label} : ${c}`); };
if (d.pragma('integrity_check', { simple: true }) !== 'ok') bad.push('integrity_check');
must('clés étrangères', d.pragma('foreign_key_check').length);
must('stocks différents du journal', one(`SELECT COUNT(*) c FROM inventory_stock s WHERE s.qty <> (SELECT COALESCE(SUM(delta),0) FROM inventory_ledger l WHERE l.user_id = s.user_id AND l.item = s.item)`));
must('stock négatif', one('SELECT COUNT(*) c FROM inventory_stock WHERE qty < 0'));
must('plus d\'achats que de ventes', one(`SELECT COUNT(*) c FROM (SELECT item, SUM(qty) q FROM material_buys WHERE scope='real' GROUP BY item) b WHERE b.q > (SELECT COALESCE(SUM(qty),0) FROM material_sales s WHERE s.scope='real' AND s.item=b.item)`));
must('ventes sans sortie de stock', one(`SELECT ABS((SELECT COALESCE(SUM(qty),0) FROM material_sales WHERE scope='real') + (SELECT COALESCE(SUM(delta),0) FROM inventory_ledger WHERE kind='sell')) c`));
must('terrain en double', one('SELECT COUNT(*) c FROM (SELECT 1 FROM village_plots GROUP BY scope, user_id HAVING COUNT(*) > 1)'));
const act = one("SELECT COUNT(*) c FROM seasons WHERE status='active'"); if (act !== 1) bad.push(`saisons actives : ${act}`);
must('classement en double', one('SELECT COUNT(*) c FROM (SELECT 1 FROM season_rankings GROUP BY season_id, user_id HAVING COUNT(*) > 1)'));
console.log(JSON.stringify({ ok: !bad.length, problems: bad, saves: one('SELECT COALESCE(SUM(version),0) c FROM user_saves'), sales: one('SELECT COUNT(*) c FROM material_sales'), buys: one('SELECT COUNT(*) c FROM material_buys'), plots: one('SELECT COUNT(*) c FROM village_plots'),
  chests: one("SELECT COUNT(*) c FROM user_events WHERE event_type='chest_shop_open'"), closedSeasons: one("SELECT COUNT(*) c FROM seasons WHERE status='closed'") }));
process.exitCode = bad.length ? 1 : 0;
