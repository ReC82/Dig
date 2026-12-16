/**
 * GO public du propriétaire du 16/12/2026 (#126) : décision appliquée UNE fois au démarrage —
 * pvp_mode → on (note + GO consignés), annonce 🔜 Bientôt « Duels PvP » archivée, jamais rejouée
 * (un OFF d'urgence fait ensuite dans le panel n'est jamais écrasé). Règles validées inchangées.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert = require('node:assert');
const path   = require('path');

const dir = makeTmpDir('dig-pvp-public-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db   = require('../server/db');
const news = require('../server/news');
const pvp  = require('../server/pvpDuels');

db.initDb();
news.init();
pvp.init();
const conn = () => db.getDb();

test('#126 : GO public — on une fois, Bientôt archivée, règles inchangées, OFF du panel respecté', () => {
  news.applySoonDecisions();
  const soonId = JSON.parse(conn().prepare("SELECT new_value FROM admin_config_decisions WHERE id = 'issue126-soon-duels-pvp-2026-12-08'").get().new_value).newsId;
  assert.strictEqual(pvp.settings().mode, 'off', 'OFF par défaut');
  assert.strictEqual(pvp.accessFor(7).allowed, false);

  const r = pvp.applyOwnerDecisions();
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].id, 'issue126-public-pvp-2026-12-16');
  assert.strictEqual(r[0].done.mode, 'off → on');
  assert.match(r[0].done.soon, /archivée/);

  const s = pvp.settings();
  assert.strictEqual(s.mode, 'on');
  assert.deepStrictEqual(s.durations, [60, 120, 180]);
  assert.deepStrictEqual(s.rewards, [1, 2, 3]);
  assert.strictEqual(s.maxFragmentsPerDay, 6);
  assert.strictEqual(pvp.accessFor(7).allowed, true, 'tout joueur inscrit');
  assert.strictEqual(pvp.accessFor(null).allowed, false, 'invité exclu');

  assert.strictEqual(conn().prepare('SELECT status FROM news_items WHERE id = ?').get(soonId).status, 'archived');
  const log = conn().prepare("SELECT details, actor FROM pvp_log WHERE action = 'settings' ORDER BY id DESC").get();
  assert.match(log.actor, /issue126-public-pvp-2026-12-16/);
  assert.match(JSON.parse(log.details).note, /GO public du propriétaire du 16\/12\/2026/);

  // OFF d'urgence depuis le panel : jamais écrasé par un redémarrage
  pvp.updateSettings({ mode: 'off', note: 'anomalie' }, { actor: 'admin' });
  assert.deepStrictEqual(pvp.applyOwnerDecisions(), [], 'jamais rejouée');
  assert.strictEqual(pvp.settings().mode, 'off');
  assert.strictEqual(conn().prepare("SELECT COUNT(*) n FROM admin_config_decisions WHERE id = 'issue126-public-pvp-2026-12-16'").get().n, 1);
});
