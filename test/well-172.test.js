/**
 * #172 — Puits manuel (recette isolée) : accès, construction sans débit, descente / attente / remontée au temps serveur, double envoi,
 * deux appareils, eau unique, boucle complète avec les cultures (#171), déplacement, saison, pause, OFF, réinitialisation, réglages.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-well-172-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const crops        = require('../server/crops');
const well         = require('../server/well');
const Grid         = require('../public/js/villageGrid');
const Assets       = require('../public/js/villageAssets');

const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-26T10:00:00Z');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const view = uid => village.playerView(uid);
const water = uid => crops.stockOf('sandbox', uid).seau_eau ?? 0;
const state = uid => Grid.wellState(view(uid).crops.well.buckets[0], clock).state;
const puits = uid => view(uid).buildings.find(b => b.type === 'puits');
/** Tout ce qui est RÉEL : inventaire, sauvegarde, bâtiments payés. */
const real = uid => JSON.stringify([c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid), db.getUserSave(uid)?.data,
  c().prepare('SELECT * FROM village_buildings WHERE user_id = ? AND state IS NULL ORDER BY id').all(uid)]);

let lody, other, before;
function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(id);
  db.upsertUserSave(id, JSON.stringify({ coinsCents: 100, gems: 0, relicFragments: 0, stats: {} }));   // trop pauvre pour payer le puits
  monuments.adjustStock('real', id, 'pierre', 5, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); crops.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #172' });
  lody = newUser('lody'); other = newUser('voisin');
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'] });
  crops.giveKit(lody);
  before = real(lody);
});
test.after(() => village._setNow(null));

test('hors recette : puits absent du catalogue, ni construction ni action', () => {
  assert.ok(!view(other).catalog.some(x => x.kind === 'well'));
  assert.strictEqual(view(other).crops, null);
  err(() => go(village.build, other, { type: 'puits', x: 16, y: 12 }), 'unavailable');
  for (const fn of [well.lower, well.raise]) err(() => go(fn, other, { buildingId: 1 }), 'crops_off');
  assert.deepStrictEqual(village.adminView().catalogEffective.puits, { gated: false, test: true, status: 'hidden' });
  assert.ok(!('seau_eau' in crops.KIT), 'le puits est la source d\'eau');
});

test('construction : emprise 2×2 contrôlée, un seul puits, coût affiché mais rien de réel débité', () => {
  const cat = view(lody).catalog.find(x => x.id === 'puits');
  assert.deepStrictEqual([cat.w, cat.h, cat.status, cat.test, cat.recipe.coins], [2, 2, 'active', true, 5000]);
  err(() => go(village.build, lody, { type: 'puits', x: 13, y: 13 }), 'collision');
  err(() => go(village.build, lody, { type: 'puits', x: 24, y: 12 }), 'not_owned');
  err(() => go(village.build, lody, { type: 'puits', x: 16, y: 12 }, { mayWrite: () => false }), 'not_controller');
  const requestId = rid();
  village.build(lody, { requestId, type: 'puits', x: 16, y: 12 });
  assert.strictEqual(village.build(lody, { requestId, type: 'puits', x: 16, y: 12 }).duplicate, true);
  err(() => go(village.build, lody, { type: 'puits', x: 18, y: 12 }), 'max_count');
  assert.strictEqual(real(lody), before);
  assert.strictEqual(puits(lody).test, true);
  assert.strictEqual(village.levels('puits').length, 0, 'niveau 1 uniquement');
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'ble' }), 'parcel_built');
});

test('cycle : rien de passif, durée serveur, seau prêt jamais perdu, eau créditée une seule fois', () => {
  const buildingId = puits(lody).id;
  clock += 30 * DAY;
  assert.deepStrictEqual([state(lody), water(lody)], ['empty', 0], 'aucune production passive');
  err(() => go(well.raise, lody, { buildingId }), 'well_empty');
  const r1 = rid();
  const first = well.lower(lody, { requestId: r1, buildingId });
  assert.strictEqual(first.result.readyMs - clock, 30 * SEC, '30 min ÷ 60');
  assert.strictEqual(well.lower(lody, { requestId: r1, buildingId }).duplicate, true, 'rejeu réseau');
  err(() => go(well.lower, lody, { buildingId }), 'well_busy');
  assert.throws(() => c().prepare("INSERT INTO village_wells (scope, user_id, building_id, qty, started_ms, ready_ms) VALUES ('real', ?, ?, 1, 0, 1)").run(lody, buildingId), /UNIQUE/, 'garde-fou en base');
  clock += 30 * SEC - 1;
  assert.strictEqual(state(lody), 'down');
  err(() => go(well.raise, lody, { buildingId }), 'well_wait');
  clock += 1;
  assert.strictEqual(state(lody), 'ready');
  clock += 200 * DAY;
  assert.deepStrictEqual([state(lody), water(lody)], ['ready', 0], 'attend sans se perdre ni se répéter');
  const rev = view(lody).rev, r2 = rid();
  assert.deepStrictEqual(well.raise(lody, { requestId: r2, buildingId, expectRev: rev }).result, { item: 'seau_eau', qty: 1 });
  assert.strictEqual(well.raise(lody, { requestId: r2, buildingId, expectRev: rev }).duplicate, true);
  err(() => go(well.raise, lody, { buildingId, expectRev: rev }), 'stale');
  err(() => go(well.raise, lody, { buildingId }), 'well_empty');
  assert.deepStrictEqual([state(lody), water(lody)], ['empty', 1]);
  assert.strictEqual(real(lody), before);
});

test('refus : autre appareil, bâtiment qui n\'est pas un puits, puits d\'un autre joueur', () => {
  const buildingId = puits(lody).id, maison = view(lody).buildings.find(b => b.kind === 'house').id;
  err(() => go(well.lower, lody, { buildingId }, { mayWrite: () => false }), 'not_controller');
  err(() => go(well.lower, lody, { buildingId: maison }), 'well_gone');
  err(() => go(well.lower, lody, { buildingId: 'x' }), 'bad_building');
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody', 'voisin'] });
  err(() => go(well.lower, other, { buildingId }), 'well_gone');
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'] });
  assert.strictEqual(state(lody), 'empty');
});

test('boucle complète : puits → arrosage → pousse → récolte ; sans eau, pause sans perte', () => {
  const buildingId = puits(lody).id;
  go(crops.plant, lody, { px: 2, py: 3, plant: 'roncier' });   // 2 seaux, 12 min en recette
  const crop = () => view(lody).crops.plots[0], id = crop().id;
  go(crops.water, lody, { cropId: id });
  assert.strictEqual(water(lody), 0, 'un seau consommé une fois');
  err(() => go(crops.water, lody, { cropId: id }), 'no_water');
  clock += 60 * MIN;
  assert.strictEqual(Grid.cropState(crop(), clock).state, 'thirsty');
  go(well.lower, lody, { buildingId });
  clock += 30 * SEC;
  go(well.raise, lody, { buildingId });
  go(crops.water, lody, { cropId: id });
  assert.strictEqual(water(lody), 0);
  clock += 6 * MIN;
  const r = go(crops.harvest, lody, { cropId: id });
  assert.strictEqual(r.result.item, 'baies');
  assert.strictEqual(real(lody), before);
});

test('réglages : durée et quantité figées à la descente ; puits en pause, le seau descendu se remonte', () => {
  const buildingId = puits(lody).id, n = water(lody);
  go(well.lower, lody, { buildingId });
  crops.updateSettings({ speed: 1, well: { minutes: 60, qty: 3, enabled: false } });
  for (const bad of [{ minutes: 0 }, { qty: 21 }, { qty: 1.5 }, { enabled: 'oui' }]) err(() => crops.updateSettings({ well: bad }), 'bad_setting');
  clock += 30 * SEC;
  go(well.raise, lody, { buildingId });
  assert.strictEqual(water(lody), n + 1);
  err(() => go(well.lower, lody, { buildingId }), 'well_paused');
  crops.updateSettings({ well: { enabled: true } });
  assert.strictEqual(go(well.lower, lody, { buildingId }).result.readyMs - clock, 60 * MIN);
  assert.strictEqual(view(lody).crops.well.buckets[0].qty, 3);
});

test('déplacement et changement de saison : seau en cours conservé', () => {
  const b = puits(lody), buckets = JSON.stringify(view(lody).crops.well.buckets);
  go(village.move, lody, { buildingId: b.id, x: 18, y: 14 });
  const save = db.getUserSave(lody).data;
  db.upsertUserSave(lody, JSON.stringify({ coinsCents: 0, gems: 0, relicFragments: 0, stats: {}, seasonId: 99 }));
  assert.strictEqual(JSON.stringify(view(lody).crops.well.buckets), buckets);
  assert.deepStrictEqual([puits(lody).x, puits(lody).y], [18, 14]);
  db.upsertUserSave(lody, save);
});

test('OFF d\'urgence : actions fermées, puits et seau conservés ; réinitialisation limitée à la recette', () => {
  const b = puits(lody);
  previews.updateSettings('crops', { mode: 'off' });
  assert.strictEqual(view(lody).crops, null);
  assert.strictEqual(view(lody).catalog.find(x => x.id === 'puits').status, 'soon', 'nom et visuel gardés, plus constructible');
  err(() => go(well.raise, lody, { buildingId: b.id }), 'crops_off');
  go(village.move, lody, { buildingId: b.id, x: 16, y: 12 });
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'] });
  assert.strictEqual(view(lody).crops.well.buckets.length, 1);
  assert.ok(previews.sandboxCounts('crops', lody).extra >= 2);
  previews.resetSandbox('crops', lody, { confirm: 'crops' });
  assert.deepStrictEqual([puits(lody), view(lody).crops.well.buckets, crops.stockOf('sandbox', lody)], [undefined, [], {}]);
  assert.strictEqual(real(lody), before, 'vrais bâtiments, inventaire et sauvegarde intacts');
  go(village.build, lody, { type: 'puits', x: 16, y: 12 });
});

test('panel et visuels', () => {
  const v = crops.adminView();
  assert.deepStrictEqual(v.settings.well, { enabled: true, minutes: 60, qty: 3 });
  go(well.lower, lody, { buildingId: puits(lody).id });
  assert.strictEqual(crops.adminView().recentWells[0].username, 'lody');
  for (const f of ['well-1', ...Assets.WELL_FILES]) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', Assets.BASE, `${f}-${z}.webp`)), f);
  assert.strictEqual(Assets.buildingAsset({ type: 'puits', kind: 'well', level: 1 }).file, 'well-1');
});
