/**
 * #171 — Cultures du village (recette isolée) : accès, occupation du sol, cycle semis → eau → pousse → récolte, hors ligne,
 * deux appareils, rejeu, échec sans perte, saisons, isolement de l'inventaire réel, réglages et décision unique.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-crops-171-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const forage       = require('../server/creatureForage');
const crops        = require('../server/crops');
const Grid         = require('../public/js/villageGrid');
const Assets       = require('../public/js/villageAssets');

const MIN = 60_000, H = 60 * MIN;
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-26T10:00:00Z');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const plots = uid => village.playerView(uid).crops.plots;
const stock = (uid, it) => crops.stockOf(uid)[it] ?? 0;
const put = (uid, it, n) => previews.adjustStock('crops', uid, it, n, { kind: 'test' });
const real = uid => JSON.stringify([c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid), db.getUserSave(uid)?.data]);

let lody, other;
function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  // Village réel : maison (3,3), parcelles libres (4,3) et (2,3), fontaine à cheval sur (3,2) et (3,1)
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [2, 3], [3, 2], [3, 1]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)");
  b.run(id, 'maison', 12, 12, 4, 4); b.run(id, 'fontaine', 12, 7, 2, 2);
  db.upsertUserSave(id, JSON.stringify({ coinsCents: 5_000_000, gems: 10, relicFragments: 5, stats: {} }));
  monuments.adjustStock('real', id, 'pierre', 500, { kind: 'admin', ref: 'seed' });
  monuments.adjustStock('real', id, 'quartz', 50, { kind: 'admin', ref: 'seed2' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); crops.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #171' });
  lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => village._setNow(null));

test('décision : recette privée ouverte une seule fois avec un kit de test, jamais rejouée après un OFF', () => {
  assert.strictEqual(village.playerView(lody).crops, null, 'fermé avant la décision');
  const r = crops.applyOwnerDecisions();
  assert.deepStrictEqual(r[0].done, { crops: 'private', accounts: ['lody'], kit: crops.KIT });
  assert.deepStrictEqual(crops.stockOf(lody), Object.fromEntries(Object.entries(crops.KIT).sort()));
  put(lody, 'seau_eau', 15);   // #172 : l'eau vient du puits, plus du kit
  previews.updateSettings('crops', { mode: 'off' });
  assert.deepStrictEqual(crops.applyOwnerDecisions(), []);
  assert.strictEqual(previews.settings('crops').mode, 'off');
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'] });
});

test('accès : aucun indice ni action hors recette ; ouverture publique refusée', () => {
  assert.strictEqual(village.playerView(other).crops, null);
  for (const fn of [crops.plant, crops.water, crops.harvest, crops.uproot]) err(() => go(fn, other, { px: 4, py: 3, plant: 'ble', cropId: 1 }), 'crops_off');
  err(() => crops.giveKit(other), 'not_listed');
  err(() => previews.updateSettings('crops', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  err(() => previews.adjustStock('crops', lody, 'pierre', 1), 'unknown_item');
});

test('catalogue : ids du contrat commun, textes, visuels présents, rien dans le catalogue réel', () => {
  for (const p of crops.PLANTS) {
    const s = forage.resource(p.seed);
    assert.strictEqual(s.seed.plantId, p.id);
    for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(p.names[l], `${p.id}.${l}`);
    assert.ok(Assets.CROPS.includes(p.id));
  }
  const v = village.playerView(lody).crops;
  for (const it of Object.values(v.items)) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', it.image)), it.image);
    assert.ok(!monuments.resources().has(it.id), `${it.id} hors inventaire réel`);
  }
  for (const f of Assets.CROP_FILES) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', Assets.BASE, `${f}-${z}.webp`)), f);
});

test('parcelle : possédée, sans bâtiment même à cheval, une seule culture ; refus sans débit', () => {
  const n = stock(lody, 'graine_ble');
  err(() => go(crops.plant, lody, { px: 3, py: 3, plant: 'ble' }), 'parcel_built');
  for (const py of [1, 2]) assert.strictEqual(Grid.parcelFree({ parcelSize: 4 }, [{ x: 12, y: 7, w: 2, h: 2 }], { px: 3, py }), false);
  err(() => go(crops.plant, lody, { px: 3, py: 2, plant: 'ble' }), 'parcel_built');
  err(() => go(crops.plant, lody, { px: 5, py: 3, plant: 'ble' }), 'not_owned');
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'cactus' }), 'bad_plant');
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'ble', version: 99 }), 'crop_changed');
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'ble' }, { mayWrite: () => false }), 'not_controller');
  assert.strictEqual(stock(lody, 'graine_ble'), n);
  go(crops.plant, lody, { px: 4, py: 3, plant: 'ble' });
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'roncier' }), 'crop_here');
  assert.strictEqual(stock(lody, 'graine_ble'), n - 1);
  assert.throws(() => c().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms)
    VALUES ('real', ?, 4, 3, 'ble', 'graine_ble', 'ble', 1, 1, 0, 0, 0)`).run(lody), /UNIQUE/, 'garde-fou en base');
});

test('bâtiments : ni construction ni déplacement sur une culture, sans débit ; possible ailleurs', () => {
  const before = real(lody);
  err(() => go(village.build, lody, { type: 'fontaine', x: 17, y: 13 }), 'crop');
  const f = village.playerView(lody).buildings.find(b => b.type === 'fontaine');
  err(() => go(village.move, lody, { buildingId: f.id, x: 16, y: 12 }), 'crop');
  assert.strictEqual(real(lody), before);
  go(village.move, lody, { buildingId: f.id, x: 8, y: 12 });
  go(village.move, lody, { buildingId: f.id, x: 12, y: 7 });
});

test('cycle : rien sans eau, pousse au temps serveur, mûre sans expiration, une seule récolte', () => {
  const [p] = plots(lody);
  assert.strictEqual(p.durationMs, 4 * MIN, '4 h ÷ 60');
  clock += 30 * 24 * H;
  assert.strictEqual(Grid.cropState(plots(lody)[0], clock).state, 'sown', 'absence sans eau : en attente, jamais perdue');
  err(() => go(crops.harvest, lody, { cropId: p.id }), 'not_ripe');
  const w = stock(lody, 'seau_eau');
  go(crops.water, lody, { cropId: p.id });
  err(() => go(crops.water, lody, { cropId: p.id }), 'crop_full');
  assert.strictEqual(stock(lody, 'seau_eau'), w - 1);
  clock += 4 * MIN - 1;
  assert.strictEqual(Grid.cropState(plots(lody)[0], clock).state, 'growing');
  err(() => go(crops.harvest, lody, { cropId: p.id }), 'not_ripe');
  clock += 1;
  assert.strictEqual(Grid.cropState(plots(lody)[0], clock).state, 'ripe');
  clock += 200 * 24 * H;
  err(() => go(crops.uproot, lody, { cropId: p.id }), 'crop_ripe');
  const before = real(lody), rev = village.playerView(lody).rev, requestId = rid();
  const r = crops.harvest(lody, { requestId, cropId: p.id, expectRev: rev });
  assert.ok(r.result.qty >= 3 && r.result.qty <= 5);
  assert.strictEqual(crops.harvest(lody, { requestId, cropId: p.id, expectRev: rev }).duplicate, true, 'rejeu réseau');
  err(() => go(crops.harvest, lody, { cropId: p.id, expectRev: rev }), 'stale');
  err(() => go(crops.harvest, lody, { cropId: p.id }), 'crop_gone');
  assert.strictEqual(stock(lody, 'ble'), r.result.qty);
  assert.strictEqual(real(lody), before, 'inventaire réel et sauvegarde intacts');
  go(crops.plant, lody, { px: 4, py: 3, plant: 'ble' });   // parcelle redevenue libre
});

test('soif : chaque seau couvre sa part, pause sans perte, arrosage d\'avance possible', () => {
  go(crops.plant, lody, { px: 2, py: 3, plant: 'lampiole' });
  const get = () => plots(lody).find(p => p.plant === 'lampiole'), D = 24 * MIN;
  const id = get().id;
  go(crops.water, lody, { cropId: id });
  clock += D;
  let s = Grid.cropState(get(), clock);
  assert.deepStrictEqual([s.state, s.grownMs, s.stage], ['thirsty', D / 3, 'grow']);
  go(crops.water, lody, { cropId: id });
  s = Grid.cropState(get(), clock);
  assert.deepStrictEqual([s.state, s.grownMs, s.nextMs], ['growing', D / 3, D / 3], 'temps de soif non rattrapé, acquis gardé');
  go(crops.water, lody, { cropId: id });
  clock += 2 * D / 3;
  assert.strictEqual(Grid.cropState(get(), clock).state, 'ripe');
});

test('durée figée à la plantation ; un réglage ne vaut que pour les suivantes', () => {
  const ble = () => plots(lody).find(p => p.plant === 'ble');
  crops.updateSettings({ speed: 1, plants: { ble: { minutes: 10, water: 0, min: 2, max: 2 } } });
  assert.deepStrictEqual([ble().durationMs, ble().waterNeeded], [4 * MIN, 1]);
  err(() => crops.updateSettings({ plants: { ble: { min: 9, max: 2 } } }), 'bad_setting');
  err(() => crops.updateSettings({ speed: 0 }), 'bad_setting');
  err(() => crops.updateSettings({ plants: { constructor: {} } }), 'bad_plant');
  // déterrer : graine et eau rendues, une seule fois
  go(crops.water, lody, { cropId: ble().id });
  const [g, w, id] = [stock(lody, 'graine_ble'), stock(lody, 'seau_eau'), ble().id];
  go(crops.uproot, lody, { cropId: id });
  err(() => go(crops.uproot, lody, { cropId: id }), 'crop_gone');
  assert.deepStrictEqual([stock(lody, 'graine_ble'), stock(lody, 'seau_eau')], [g + 1, w + 1]);
  go(crops.plant, lody, { px: 4, py: 3, plant: 'ble' });
  assert.strictEqual(Grid.cropState(ble(), clock + 10 * MIN).state, 'ripe', 'sans besoin d\'eau : pousse seule');
  crops.updateSettings({ plants: { roncier: { enabled: false } } });
  err(() => go(crops.plant, lody, { px: 4, py: 3, plant: 'roncier' }), 'crop_here');
});

test('stock vide : refus clair, aucune culture créée ni eau versée', () => {
  const lamp = plots(lody).find(p => p.plant === 'lampiole');
  go(crops.harvest, lody, { cropId: lamp.id });
  put(lody, 'graine_ble', -stock(lody, 'graine_ble'));
  err(() => go(crops.plant, lody, { px: 2, py: 3, plant: 'ble' }), 'no_seed');
  go(crops.plant, lody, { px: 2, py: 3, plant: 'lampiole' });
  put(lody, 'seau_eau', -stock(lody, 'seau_eau'));
  const id = plots(lody).find(p => p.plant === 'lampiole').id;
  err(() => go(crops.water, lody, { cropId: id }), 'no_water');
  assert.strictEqual(plots(lody).find(p => p.id === id).waterGiven, 0);
});

test('graines d\'expédition de recette (#170) : ajoutées une fois, seulement pour un compte en recette', () => {
  const ref = crypto.randomUUID(), loot = { graine_roncier: 1, bois: 5, insectes: 2 }, n = stock(lody, 'graine_roncier');
  assert.strictEqual(crops.onTestLoot(lody, loot, ref), 1);
  assert.strictEqual(crops.onTestLoot(lody, loot, ref), 0);
  assert.strictEqual(stock(lody, 'graine_roncier'), n + 1);
  assert.strictEqual(crops.onTestLoot(other, loot, ref), 0);
});

test('changement de saison : cultures, stock et bâtiments conservés', () => {
  const snap = () => JSON.stringify([plots(lody), crops.stockOf(lody), village.playerView(lody).buildings.map(b => [b.id, b.type, b.x, b.y])]);
  const before = snap();
  db.upsertUserSave(lody, JSON.stringify({ coinsCents: 0, gems: 10, relicFragments: 5, stats: {}, seasonId: 99 }));   // effet d'une remise à zéro de saison sur la sauvegarde
  assert.strictEqual(snap(), before);
});

test('OFF d\'urgence : tout est caché, rien n\'est perdu, la parcelle reste constructible ; reset limité à la recette', () => {
  const kept = plots(lody);
  previews.updateSettings('crops', { mode: 'off' });
  assert.strictEqual(village.playerView(lody).crops, null);
  err(() => go(crops.harvest, lody, { cropId: kept[0].id }), 'crops_off');
  const f = village.playerView(lody).buildings.find(b => b.type === 'fontaine');
  go(village.move, lody, { buildingId: f.id, x: 16, y: 12 });
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'] });
  assert.deepStrictEqual(plots(lody), kept);
  clock += 24 * H;
  go(crops.harvest, lody, { cropId: kept.find(p => p.px === 4).id });   // récoltable même sous un bâtiment
  const blds = c().prepare('SELECT COUNT(*) n FROM village_buildings').get().n, before = real(lody);
  previews.resetSandbox('crops', lody, { confirm: 'crops' });
  assert.deepStrictEqual([plots(lody), crops.stockOf(lody)], [[], {}]);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM village_buildings').get().n, blds);
  assert.strictEqual(real(lody), before);
});

test('panel : vue, kit, journal', () => {
  crops.giveKit(lody);
  const v = crops.adminView();
  assert.deepStrictEqual(v.accounts.map(a => [a.username, a.open, a.stock.graine_ble]), [['lody', true, 3]]);
  assert.ok(c().prepare("SELECT 1 FROM village_audit WHERE action = 'crops_settings'").get());
});
