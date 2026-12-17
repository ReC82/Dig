/**
 * #93 — GO du propriétaire du 17/12/2026 12:50 (issuecomment-7806489621) : conditions bêta des échanges assouplies
 * temporairement à compte ≥ 24 h et ≥ 200 blocs validés, appliquées UNE fois au démarrage après l'ouverture publique.
 * Toutes les autres protections restent (attente, plafond quotidien, expiration, doubles, invités exclus).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert = require('node:assert');
const path   = require('path');

const dir = makeTmpDir('dig-trades-beta-93-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db     = require('../server/db');
const inv    = require('../server/souvenirInventory');
const badges = require('../server/badges');

db.initDb();
inv.init();
const conn = () => db.getDb();
const ID = 'issue93-trades-beta-conditions-2026-12-17';
const HOUR = 3_600_000;

const blocksOf = new Map();
badges.validatedStats = uid => ({ 'blocks:pierre': blocksOf.get(uid) ?? 0 });   // stats validées simulées
function newUser(name, hours, blocks) {
  const created = new Date(Date.now() - hours * HOUR).toISOString().replace('T', ' ').slice(0, 19);
  const id = conn().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', created).lastInsertRowid;
  blocksOf.set(id, blocks);
  return id;
}

test.after(() => { conn().close(); });

test('#93 : décisions appliquées dans l\'ordre — échanges ouverts puis conditions bêta 24 h / 200 blocs', () => {
  assert.strictEqual(inv.OWNER_DECISIONS.filter(d => d.id === ID).length, 1);
  const out = inv.applyOwnerDecisions();
  assert.deepStrictEqual(out.map(o => o.outcome), ['applied', 'applied', 'applied'], JSON.stringify(out));
  assert.strictEqual(out[2].id, ID, 'après l\'ouverture publique');
  const s = inv.settings();
  assert.strictEqual(s.trades_enabled, 1);
  assert.strictEqual(s.trades_stop, 0);
  assert.strictEqual(s.trade_min_account_days, 1);
  assert.strictEqual(s.trade_min_blocks, 200);
  // Autres protections inchangées
  assert.strictEqual(s.trade_max_pending, 5);
  assert.strictEqual(s.trade_daily_max, 10);
  assert.strictEqual(s.trade_ttl_hours, 48);
  assert.strictEqual(s.duplicates_enabled, 1);
  assert.strictEqual(s.dup_default_factor_pm, 50);
  assert.strictEqual(s.dup_default_max_copies, 3);
  assert.strictEqual(conn().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(ID).outcome, 'applied');
  // Éligibilité : 24 h et 200 blocs validés exactement
  assert.deepStrictEqual(inv.eligibility(newUser('b_ok', 25, 200)).reasons, []);
  assert.deepStrictEqual(inv.eligibility(newUser('b_young', 23, 5000)).reasons, ['account_too_new']);
  assert.deepStrictEqual(inv.eligibility(newUser('b_few', 72, 199)).reasons, ['not_enough_blocks']);
  assert.strictEqual(inv.tradeAccess(0).allowed, false, 'invité exclu');
  // Jamais rejouée
  assert.deepStrictEqual(inv.applyOwnerDecisions(), []);
});

test('#93 : seuils déjà changés depuis le panel ou arrêt d\'urgence → décision ignorée, rien n\'est forcé', () => {
  const only = inv.OWNER_DECISIONS.filter(d => d.id === ID);
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);
  inv.updateSettings({ trade_min_account_days: 7, trade_min_blocks: 300 });          // durcissement : sans confirmation
  assert.deepStrictEqual(inv.applyOwnerDecisions(only), [{ id: ID, outcome: 'skipped' }]);
  assert.strictEqual(inv.settings().trade_min_blocks, 300);
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);
  inv.updateSettings({ trade_min_blocks: 500, trades_stop: 1 });
  assert.deepStrictEqual(inv.applyOwnerDecisions(only), [{ id: ID, outcome: 'skipped' }]);
  assert.strictEqual(inv.settings().trade_min_account_days, 7);
  assert.strictEqual(inv.settings().trade_min_blocks, 500);
});
