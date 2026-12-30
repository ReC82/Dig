/**
 * #271 — premier terrain et maison de niveau 1 moins chers : décision appliquée une fois et réversible au panel, coût affiché = coût débité, refus sans
 * débit, terrain déjà payé et maison absente repris au nouveau prix, acquis et tous les autres barèmes inchangés.
 * Lancer : npm test
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-start-271-'), 'unit.sqlite');
const db = require('../server/db'), blockCatalog = require('../server/blockCatalog'), previews = require('../server/previews');
const monuments = require('../server/monuments'), village = require('../server/village');

const ID = 'issue271-first-land-house-2026-12-30', OLD_LAND = village.DEFAULT_SETTINGS.landRecipe;
const { land: LAND, house: HOUSE } = village.START_271, c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`));
const house = () => village.catalog().find(t => t.id === 'maison'), build = (u, requestId = rid()) => village.build(u, { type: 'maison', x: 12, y: 12, requestId });
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(u).map(r => [r.item, r.qty]));
const coins = u => JSON.parse(db.getUserSave(u).data).coinsCents / 100;
let seq = 0, oldHouse;
function player(n, mats) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`v271_${++seq}`, 'x').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: n, coinsCents: n * 100, coinSub: 0, walletV: 2, gems: 0, relicFragments: 0 }));
  for (const [k, q] of Object.entries(mats)) monuments.adjustStock('real', u, k, q, { kind: 'mined' });
  return u;
}
/** Tout ce que la décision ne doit pas toucher. */
const others = () => JSON.stringify([{ ...village.settings(), landRecipe: 0, updatedAt: 0, updatedBy: 0 }, village.catalog().map(t => (t.id === 'maison' ? { ...t, recipe: 0, updatedAt: 0, updatedBy: 0 } : t)),
  c().prepare('SELECT * FROM village_levels ORDER BY type, level').all()]);
const decision = () => { c().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID); return village.applyOwnerDecisions().find(r => r.id === ID); };

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #271' });
  oldHouse = house().recipe;
});

test('décision : deux coûts seulement, une seule fois, acquis et terrain déjà payé intacts', () => {
  const waiting = player(5000, OLD_LAND.materials), done = player(13_000, { pierre: 100, gres: 25, charbon: 10, granite: 30, minerai_fer: 15 });
  village.buyLand(waiting, { requestId: rid() }); village.buyLand(done, { requestId: rid() }); build(done);
  c().prepare('INSERT OR IGNORE INTO admin_config_decisions (id, config_key, new_value, outcome) VALUES (?, ?, ?, ?)').run(ID, 'x', '{}', 'applied');
  village.applyOwnerDecisions();   // les décisions antérieures d'abord : seule celle de #271 est mesurée ensuite
  const rows = () => JSON.stringify(['village_plots', 'village_parcels', 'village_buildings', 'village_ops', 'inventory_stock', 'user_saves'].map(t => c().prepare(`SELECT * FROM ${t}`).all())), was = [rows(), others()];
  const r = decision();
  assert.deepStrictEqual([r.done.land.to, r.done.maison.to], [LAND, HOUSE]);
  assert.deepStrictEqual([village.settings().landRecipe, house().recipe], [LAND, HOUSE]);
  assert.deepStrictEqual([rows(), others()], was, 'ni remboursement, ni autre barème');
  assert.deepStrictEqual(village.applyOwnerDecisions(), [], 'jamais rejouée');
  // Terrain payé à l'ancien prix, maison à faire : nouveau prix
  assert.strictEqual(village.playerView(waiting).stage, 'house_required');
  const w = JSON.parse(db.getUserSave(waiting).data); db.upsertUserSave(waiting, JSON.stringify({ ...w, coins: 2000, coinsCents: 200_000 }));
  for (const [k, q] of Object.entries(HOUSE.materials)) monuments.adjustStock('real', waiting, k, q, { kind: 'mined' });
  build(waiting); assert.deepStrictEqual([coins(waiting), stock(waiting), village.playerView(waiting).stage], [0, {}, 'developing']);
});

test('compte neuf : coût affiché = coût débité, il manque une unité → aucun débit, demande rejouée → un seul débit', () => {
  const all = { ...LAND.materials }; for (const [k, q] of Object.entries(HOUSE.materials)) all[k] = (all[k] || 0) + q;
  const u = player(LAND.coins + HOUSE.coins, all), v = village.playerView(u);
  assert.deepStrictEqual([v.stage, v.land.recipe, v.catalog.find(t => t.id === 'maison').recipe], ['none', LAND, HOUSE]);
  for (const lack of ['coins', ...Object.keys(LAND.materials)]) {
    const p = player(LAND.coins - (lack === 'coins' ? 1 : 0), Object.fromEntries(Object.entries(LAND.materials).map(([k, q]) => [k, q - (k === lack ? 1 : 0)]))), before = [coins(p), stock(p)];
    err(() => village.buyLand(p, { requestId: rid() }), 'missing'); assert.deepStrictEqual([coins(p), stock(p), village.playerView(p).stage], [...before, 'none'], lack);
  }
  const a = rid(), b = rid();
  village.buyLand(u, { requestId: a }); assert.strictEqual(village.buyLand(u, { requestId: a }).duplicate, true); err(() => village.buyLand(u, { requestId: rid() }), 'already_owned');
  assert.strictEqual(coins(u), HOUSE.coins); assert.deepStrictEqual(stock(u), HOUSE.materials);
  build(u, b); assert.strictEqual(build(u, b).duplicate, true); err(() => build(u), 'house_exists');
  assert.deepStrictEqual([coins(u), stock(u), village.playerView(u).stage], [0, {}, 'developing']);
});

test('coûts atteignables par la mine seule, avant 26 m, sans gemme ni fragment', () => {
  const types = new Map(blockCatalog.getPublished().types.map(t => [t.id, t]));
  for (const r of [LAND, HOUSE]) { assert.deepStrictEqual([r.gems, r.fragments], [0, 0]); for (const k of Object.keys(r.materials)) assert.ok(types.get(k).minDepth <= 25, k); }
});

test('panel : ancien coût ressaisi = retour arrière, et la décision respecte un coût déjà réglé', () => {
  village.updateSettings({ landRecipe: OLD_LAND }, { actor: 'test' }); village.saveCatalogItem('maison', { recipe: oldHouse }, { actor: 'test' });
  assert.deepStrictEqual(village.applyOwnerDecisions(), []);
  assert.deepStrictEqual([village.settings().landRecipe, house().recipe], [OLD_LAND, oldHouse]);
  const mine = { coins: 9, gems: 0, fragments: 0, materials: { pierre: 1 } };
  village.updateSettings({ landRecipe: mine }, { actor: 'test' });
  assert.strictEqual(decision().done.land, 'inchangé (réglé au panel)');
  assert.deepStrictEqual([village.settings().landRecipe, house().recipe], [mine, HOUSE], 'chaque coût est jugé à part');
});
