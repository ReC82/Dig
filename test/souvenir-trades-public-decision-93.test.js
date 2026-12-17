/**
 * #93 — décision du propriétaire du 17/12/2026 (issuecomment-7804764296) : échanges de souvenirs ouverts à tous
 * les joueurs inscrits, appliquée UNE fois au démarrage. Conditions anti-abus inchangées, invités exclus,
 * jamais rejouée après un arrêt du panel, ignorée si l'arrêt d'urgence est actif.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert = require('node:assert');
const path   = require('path');

const dir = makeTmpDir('dig-trades-public-93-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db  = require('../server/db');
const inv = require('../server/souvenirInventory');

db.initDb();
inv.init();
const conn = () => db.getDb();
const ID = 'issue93-trades-public-2026-12-17';
const ONLY = inv.OWNER_DECISIONS.filter(d => d.id === ID);
const reset = () => conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);

test.after(() => { conn().close(); });

test('#93 : échanges ouverts une fois pour les inscrits, conditions inchangées, arrêts respectés', () => {
  assert.strictEqual(ONLY.length, 1);
  const before = inv.settings();
  assert.strictEqual(before.trades_enabled, 0, 'fermé sur une base neuve');
  assert.deepStrictEqual(inv.applyOwnerDecisions(ONLY), [{ id: ID, outcome: 'applied' }]);
  const s = inv.settings();
  assert.strictEqual(s.trades_enabled, 1);
  assert.strictEqual(s.trades_stop, 0);
  for (const k of ['trade_min_account_days', 'trade_min_blocks', 'trade_max_pending', 'trade_daily_max', 'trade_ttl_hours',
    'duplicates_enabled', 'dup_default_factor_pm', 'dup_default_max_copies']) assert.strictEqual(s[k], before[k], `${k} inchangé`);
  assert.strictEqual(s.trade_min_account_days, 7);
  assert.strictEqual(s.trade_min_blocks, 500);
  assert.deepStrictEqual(inv.tradeAccess(42), { allowed: true, reason: 'public', public: true });
  assert.strictEqual(inv.tradeAccess(0).allowed, false, 'invité exclu');
  assert.strictEqual(conn().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(ID).outcome, 'applied');
  // Fermeture depuis le panel, redémarrage : jamais rejouée
  inv.updateSettings({ trades_enabled: 0 });
  assert.deepStrictEqual(inv.applyOwnerDecisions(ONLY), []);
  assert.strictEqual(inv.settings().trades_enabled, 0);
  // Arrêt d'urgence actif avant la décision : ignorée, rien n'est forcé
  reset();
  inv.updateSettings({ trades_stop: 1 });
  assert.deepStrictEqual(inv.applyOwnerDecisions(ONLY), [{ id: ID, outcome: 'skipped' }]);
  assert.strictEqual(inv.settings().trades_enabled, 0);
  assert.strictEqual(inv.tradeAccess(42).reason, 'stopped');
});
