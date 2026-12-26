/**
 * #166 (GO du propriétaire du 26/12/2026) — ouverture publique de la Rage NATURELLE seulement : décision appliquée une fois, comptes de
 * recette conservés pour les potions, OFF du panel respecté ; potions et paliers fermés aux autres comptes ; textes et changelog.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-rage-open-166-'), 'unit.sqlite');
const db       = require('../server/db');
const previews = require('../server/previews');
const rage     = require('../server/rage');

const c = () => db.getDb();
const T = 1_800_000_000_000;
let n = 0;
const newUser = (name = `ro166_${++n}`) => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const resetFlags = () => c().prepare("DELETE FROM preview_features WHERE feature_key IN ('rage', 'rage_potions')").run();
let lody, other;

test.before(() => {
  db.initDb(); previews.init(); require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init();
  require('../server/seasons').checkAndRotateSeason();
  lody = newUser('lody'); other = newUser();
  for (const u of [lody, other]) c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 600)').run(db.getActiveSeason().id, u);
});

test('OFF fait au panel : la Rage reste fermée, la liste de recette des potions est conservée', () => {
  previews.updateSettings('rage', { mode: 'private', privateAccounts: ['lody'] });
  previews.updateSettings('rage', { mode: 'off' });
  const r = rage.applyOpening({ ...rage.OPENING, id: 'essai-off' });
  assert.strictEqual(r.done.rage, 'inchangé (off)');
  assert.strictEqual(rage.access(other), null); assert.strictEqual(rage.potionAccess(lody), false, 'rage OFF ferme aussi les potions');
  assert.deepStrictEqual(previews.settings('rage_potions').privateIds, [lody]);
  resetFlags();
});

test('GO du 26/12 : Rage publique, potions toujours réservées aux comptes de recette, stock et jauge intacts, une seule fois', () => {
  previews.updateSettings('rage', { mode: 'private', privateAccounts: ['lody'] });
  previews.updateSettings('rage_potions', { mode: 'public', go: 'GO', note: 'potions de recette' });
  assert.strictEqual(rage.grantMilestones(lody).length, 3);
  c().prepare("DELETE FROM preview_features WHERE feature_key = 'rage_potions'").run();
  rage.adminGrant({ username: 'lody', fillGauge: true });
  rage.updateSettings({ potionsRanked: false });
  const r = rage.applyOpening();
  assert.deepStrictEqual(r.done, { rage: 'public', rage_potions: 'private', potionsRanked: true });
  assert.strictEqual(rage.settings().potionsRanked, true);
  const s = rage.settings();
  assert.deepStrictEqual([s.threshold, s.naturalSecs, s.holdMs, s.vipEnabled], [500, 30, 3000, false]);
  const v = rage.playerView(lody);
  assert.strictEqual(v.gauge, 500); assert.deepStrictEqual(v.potions.map(p => p.owned), [1, 1, 1]);
  assert.strictEqual(rage.applyOpening(), null, 'jamais rejouée');
  previews.updateSettings('rage', { mode: 'off' });
  assert.strictEqual(rage.applyOpening(), null); assert.strictEqual(previews.settings('rage').mode, 'off');
  previews.updateSettings('rage', { mode: 'public', go: 'GO', note: 'test' });
  assert.strictEqual(c().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(rage.OPENING.id).outcome, 'applied');
});

test('compte inscrit ordinaire : Rage naturelle complète ; ni potion, ni palier, même avec un stock donné par l\'outil admin', () => {
  const name = db.getUserById(other).username;
  const g = rage.onSave(other, { stats: { rageHits: 0 } }, { nowMs: T });
  assert.deepStrictEqual(g.grants, [], 'aucun palier à 600 m');
  rage.adminGrant({ username: name, item: 'rage_1', qty: 1, fillGauge: true });
  const v = rage.playerView(other);
  assert.deepStrictEqual([v.gauge, v.potionsOpen, v.potions, v.milestones], [500, false, [], []]);
  err(() => rage.activate(other, { source: 'potion', item: 'rage_1', requestId: 'potion166' }, { nowMs: T }), 'potions_off');
  assert.strictEqual(rage.stockOf(other).rage_1, 1, 'rien consommé');
  assert.ok(rage.activate(other, { source: 'gauge', requestId: 'gauge1666' }, { nowMs: T }).active.ranked);
  assert.strictEqual(rage.access(0), null, 'invité : jamais');
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM rage_milestones WHERE user_id = ?').get(other).n, 0);
});

test('client : textes dans les 4 langues, potions masquées sans accès ; changelog et Bientôt', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/rage.js'), 'utf8');
  for (const k of ['ranked', 'ranked_potion', 'unranked', 'info', 'info_potions']) assert.strictEqual(src.match(new RegExp(`\\b${k}: '`, 'g')).length, 4, k);
  assert.match(src, /if \(potionsOpen\) \{\s*const pb = btn\('potions'/);   // comportement réel vérifié dans mine-compact-195
  const e = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-26-mode-rage.json'), 'utf8'));
  assert.strictEqual(e.replacesSoon, 'mode-rage'); assert.strictEqual(e.audience, 'registered');
  assert.doesNotMatch(JSON.stringify([e.titles, e.summaries]), /potion|drank|poci/i, 'les potions ne sont pas annoncées');
});
