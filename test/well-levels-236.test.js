/**
 * #236 — Puits évolutif : 1 à 5 seaux par cycle manuel. Barème, débit unique, quantité figée au lancement, collecte pendant les travaux, hors ligne,
 * deux appareils, une seule récolte, plusieurs champs arrosés, réglages du panel bornés, base d'avant le ticket reprise sans perte.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-well-236-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), crops = require('../server/crops'), well = require('../server/well');

const MIN = 60_000, c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-30T10:00:00Z'), n = 0;
const go = (fn, u, body = {}, opts) => fn(u, { requestId: rid(), ...body }, opts);
const view = u => village.playerView(u), puits = u => view(u).buildings.find(b => b.kind === 'well'), stock = u => monuments.stockOf('real', u, 'village');
const water = u => stock(u).seau_eau ?? 0, coins = u => JSON.parse(db.getUserSave(u).data).coinsCents;
function player(level = 1, mats = { pierre: 300, argile: 10, planche_bois: 18, lingot_fer: 6 }) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`j${++n}`, 'x').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'puits', 16, 12, 2, 2, ?)").run(u, level);
  db.upsertUserSave(u, JSON.stringify({ coins: 178_000, coinsCents: 17_800_000, coinSub: 0, walletV: 2, gems: 3, relicFragments: 2, stats: {} }));
  for (const [k, q] of Object.entries(mats)) monuments.adjustStock('real', u, k, q, { kind: 'admin', ref: 'seed' });
  return u;
}
const cycle = u => { const buildingId = puits(u).id; go(well.lower, u, { buildingId }); clock += 30 * MIN; return go(well.raise, u, { buildingId }).result.qty; };

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); crops.init(); require('../server/smelting').init(); require('../server/chestKeys').init(); village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'crops', 'smelting', 'chest_keys']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #236' });
});
test.after(() => village._setNow(null));

test('niveaux 1 à 5 : autant de seaux par cycle de 30 min, eau créditée une fois', () => {
  for (let lv = 1; lv <= 5; lv++) {
    const u = player(lv), buildingId = puits(u).id; assert.strictEqual(view(u).crops.well.qty, lv);
    const r = go(well.lower, u, { buildingId }); assert.deepStrictEqual([r.result.qty, r.result.readyMs - clock], [lv, 30 * MIN]);
    err(() => go(well.lower, u, { buildingId }), 'well_busy');
    clock += 30 * MIN - 1; err(() => go(well.raise, u, { buildingId }), 'well_wait'); clock += 1;
    const requestId = rid(), expectRev = view(u).rev;
    assert.strictEqual(well.raise(u, { requestId, buildingId, expectRev }).result.qty, lv); assert.strictEqual(well.raise(u, { requestId, buildingId, expectRev }).duplicate, true);
    err(() => go(well.raise, u, { buildingId, expectRev }), 'stale'); err(() => go(well.raise, u, { buildingId }), 'well_empty'); assert.strictEqual(water(u), lv);
  }
});

test('progression payée 1 → 5 : coût exact débité une fois, durée réelle, niveau à l\'échéance même hors ligne, rien au-delà', () => {
  const u = player(), buildingId = puits(u).id;
  for (const row of village.levels('puits').slice(1)) {
    const had = stock(u), money = coins(u), requestId = rid(), nx = puits(u).next;
    assert.deepStrictEqual([nx.level, nx.effects.buckets, nx.durationSec, nx.free], [row.level, row.level, row.durationSec, undefined]);
    village.upgrade(u, { requestId, buildingId }); assert.strictEqual(village.upgrade(u, { requestId, buildingId }).duplicate, true); err(() => go(village.upgrade, u, { buildingId }), 'busy');
    assert.strictEqual(money - coins(u), row.recipe.coins * 100); for (const [k, q] of Object.entries(row.recipe.materials)) assert.strictEqual(had[k] - (stock(u)[k] ?? 0), q, k);
    clock += row.durationSec * 1000 - 1; assert.strictEqual(puits(u).level, row.level - 1); clock += 1; assert.strictEqual(puits(u).level, row.level);
  }
  err(() => go(village.upgrade, u, { buildingId }), 'max_level'); assert.strictEqual(water(u), 0, 'une amélioration ne donne pas d\'eau');
  const s = JSON.parse(db.getUserSave(u).data); assert.deepStrictEqual([s.coinsCents, s.gems, s.relicFragments], [0, 3, 2]); assert.strictEqual(cycle(u), 5);
});

test('ressources insuffisantes ou autre appareil : refus sans débit', () => {
  const u = player(1, { pierre: 39, argile: 10 }), buildingId = puits(u).id, before = [stock(u), coins(u)];
  err(() => go(village.upgrade, u, { buildingId }), 'missing'); for (const fn of [village.upgrade, well.lower]) err(() => go(fn, u, { buildingId }, { mayWrite: () => false }), 'not_controller');
  assert.deepStrictEqual([stock(u), coins(u), puits(u).level], [...before, 1]);
});

test('cycle lancé avant la fin des travaux : quantité et échéance figées ; récupérable et relançable pendant le chantier', () => {
  const u = player(), buildingId = puits(u).id;
  go(well.lower, u, { buildingId }); go(village.upgrade, u, { buildingId }); const kept = view(u).crops.well.buckets[0];
  clock += 90 * MIN; assert.strictEqual(puits(u).level, 2); assert.deepStrictEqual(view(u).crops.well.buckets[0], kept); assert.strictEqual(view(u).crops.well.qty, 2);
  assert.strictEqual(go(well.raise, u, { buildingId }).result.qty, 1); assert.strictEqual(cycle(u), 2);
  go(village.upgrade, u, { buildingId }); assert.strictEqual(cycle(u), 2, 'niveau acquis pendant les travaux'); assert.ok(puits(u).work); clock += 30 * MIN; assert.strictEqual(cycle(u), 3);
});

test('aucune production passive ; cinq seaux arrosent plusieurs champs, un seau à la fois', () => {
  const u = player(5, { graine_ble: 1, graine_roncier: 1 }); clock += 30 * 24 * 60 * MIN; assert.deepStrictEqual([water(u), view(u).crops.well.buckets], [0, []]);
  assert.strictEqual(cycle(u), 5); go(crops.plant, u, { px: 2, py: 3, plant: 'ble' }); go(crops.plant, u, { px: 3, py: 4, plant: 'roncier' });
  for (const p of view(u).crops.plots) go(crops.water, u, { cropId: p.id });
  assert.strictEqual(water(u), 3); assert.ok(view(u).crops.plots.every(p => p.waterGiven === 1));
});

test('panel : seaux de 1 à 5, croissants, sans autre effet ; niveaux fermés = niveau acquis gardé ; ancienne quantité globale ignorée', () => {
  const u = player(4), rows = () => village.levels('puits').map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects: { ...effects } })), kept = rows();
  for (const [i, q, code] of [[4, 6, 'bad_effect'], [4, 0, 'bad_effect'], [4, 3, 'bad_levels']]) { const r = rows(); r[i].effects.buckets = q; err(() => village.saveLevels('puits', { levels: r }), code); }
  assert.deepStrictEqual(rows(), kept);
  village.saveLevels('puits', { mode: 'off' }); assert.strictEqual(cycle(u), 4); err(() => go(village.upgrade, u, { buildingId: puits(u).id }), 'levels_off'); village.saveLevels('puits', { mode: 'on' });
  crops.updateSettings({ well: { qty: 20 } }); assert.strictEqual(cycle(u), 4);
});

test('base d\'avant le ticket : puits de niveau 1, cycle en cours et eau intacts ; niveaux ouverts une fois, un OFF du panel est respecté', () => {
  const u = player(1, { seau_eau: 7 }), buildingId = puits(u).id; go(well.lower, u, { buildingId });
  c().prepare("DELETE FROM village_levels WHERE type = 'puits'").run(); c().prepare("UPDATE village_catalog SET levels_mode = 'off' WHERE id = 'puits'").run();
  const dump = () => ['village_wells', 'village_buildings', 'inventory_stock', 'user_saves', 'village_ops'].map(t => JSON.stringify(c().prepare(`SELECT * FROM ${t}`).all())), before = dump();
  village.init(); assert.deepStrictEqual(dump(), before); assert.deepStrictEqual([village.levels('puits').length, puits(u).levelsOn, puits(u).maxLevel], [5, true, 5]);
  village.saveLevels('puits', { mode: 'off' }); village.init(); assert.strictEqual(puits(u).levelsOn, false); village.saveLevels('puits', { mode: 'on' });
  clock += 30 * MIN; assert.strictEqual(go(well.raise, u, { buildingId }).result.qty, 1); assert.strictEqual(water(u), 8);
});
