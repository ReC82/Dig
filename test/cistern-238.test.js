/**
 * #238 — Citerne : bâtiment constructible sans effet. Catalogue, gratuité, une seule par village, déplacement, refus, base existante, coût éventuel du
 * panel débité une fois, et surtout : l'eau, le puits et les cultures ne changent jamais.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-cistern-238-'), 'unit.sqlite');
global.VillageGrid = require('../public/js/villageGrid.js');
const client    = require('../public/js/village.js')._test;
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const crops     = require('../server/crops');
const well      = require('../server/well');
const discovery = require('../server/discovery');
const Assets    = require('../public/js/villageAssets');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-30T10:00:00Z'), n = 0;

function player({ coins = 5000 } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`cit${n++}`, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 3, relicFragments: 2, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, w] of [['maison', 12, 4], ['puits', 16, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)").run(id, t, x, w, w);
  for (const [k, q] of [['seau_eau', 7], ['pierre', 50]]) monuments.adjustStock('real', id, k, q, { kind: 'admin', ref: `${id}${k}` });
  return id;
}
const v = u => village.playerView(u), card = u => v(u).catalog.find(x => x.id === 'citerne'), mine = u => v(u).buildings.filter(b => b.type === 'citerne');
const build = (u, body = {}, opts) => village.build(u, { requestId: rid(), expectRev: v(u).rev, type: 'citerne', x: 16, y: 14, ...body }, opts);
/** Tout ce que la citerne n'a pas le droit de toucher : sauvegarde, inventaire, seaux du puits, cultures, réglages. */
const untouched = u => JSON.stringify([db.getUserSave(u).data, c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(u), v(u).crops.well, c().prepare('SELECT * FROM village_crops WHERE user_id = ?').all(u), crops.settings()]);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); crops.init();
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #238' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('catalogue : Cultures, 2×2, une seule, gratuite, sans niveau, « fonction à venir » dans chaque langue, visuel présent', () => {
  const x = card(player());
  assert.deepStrictEqual([x.kind, x.w, x.h, x.maxCount, x.status, x.test, x.room, client.catTab(x)], ['cistern', 2, 2, 1, 'active', false, true, 'crops']);
  assert.deepStrictEqual([x.recipe, x.check.ok, x.check.lines], [{ coins: 0, gems: 0, fragments: 0, materials: {} }, true, []]);
  for (const [l, re] of [['fr', /à venir.*aucun effet/], ['en', /to come.*no effect/], ['nl', /later.*geen effect/], ['es', /por venir.*sin efecto/]]) { assert.ok(x.names[l]); assert.match(x.descriptions[l], re); assert.ok(!/\d/.test(x.descriptions[l]), 'ni date ni capacité'); }
  assert.deepStrictEqual([village.levels('citerne'), village.LEVEL_EFFECTS.cistern], [[], undefined]);
  const art = Assets.buildingAsset({ type: 'citerne', kind: 'cistern', level: 1 });
  for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', Assets.buildingUrl(art.file, z).split('?')[0])));
});

test('construction : une fois, rien de débité, double envoi, seconde citerne, autre appareil, places refusées', () => {
  const u = player(), before = untouched(u), requestId = rid(), rev = v(u).rev;
  err(() => build(u, { x: 16, y: 12 }), 'collision'); err(() => build(u, { x: 20, y: 12 }), 'not_owned'); err(() => build(u, { x: 1.5 }), 'bad_coords');
  err(() => build(u, {}, { mayWrite: () => false }), 'not_controller'); assert.strictEqual(mine(u).length, 0);
  assert.strictEqual(build(u, { requestId, expectRev: rev }).duplicate, false);
  assert.strictEqual(build(u, { requestId, expectRev: rev }).duplicate, true);
  err(() => build(u, { x: 18, y: 14, expectRev: rev }), 'stale'); err(() => build(u, { x: 18, y: 14 }), 'max_count');
  assert.deepStrictEqual([mine(u).length, untouched(u)], [1, before], 'aucune pièce, aucun matériau, aucune eau');
  const b = mine(u)[0]; assert.deepStrictEqual([b.level, b.next ?? null, b.upcoming ?? null, b.effects ?? null], [1, null, null, null]);
  err(() => village.upgrade(u, { requestId: rid(), expectRev: v(u).rev, buildingId: b.id }), 'levels_off');
});

test('village plein, sans maison ou sans terrain : refusée', () => {
  const full = player(); for (const [x, y] of [[18, 12], [16, 14], [18, 14]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'fontaine', ?, ?, 2, 2)").run(full, x, y);
  assert.strictEqual(card(full).room, false); err(() => build(full), 'collision');
  const bare = player(); c().prepare('DELETE FROM village_buildings WHERE user_id = ?').run(bare); err(() => build(bare), 'house_required');
  c().prepare('DELETE FROM village_parcels WHERE user_id = ?').run(bare); c().prepare('DELETE FROM village_plots WHERE user_id = ?').run(bare); err(() => build(bare), 'no_land');
});

test('déplacement gratuit, propriété et place conservées après redémarrage, jamais celle d\'un autre', () => {
  const u = player(), other = player(); build(u); const before = untouched(u), id = mine(u)[0].id;
  village.move(u, { requestId: rid(), expectRev: v(u).rev, buildingId: id, x: 18, y: 13 });
  err(() => village.move(other, { requestId: rid(), buildingId: id, x: 18, y: 12 }), 'not_found');
  village.init(); assert.deepStrictEqual(mine(u).map(b => [b.id, b.x, b.y]), [[id, 18, 13]]); assert.strictEqual(untouched(u), before);
});

test('l\'eau ne change pas : puits et stock identiques avec et sans citerne, même longtemps après', () => {
  const a = player(), b = player(); build(a);
  const cycle = u => {
    const buildingId = v(u).buildings.find(x => x.type === 'puits').id, req = () => ({ requestId: rid(), expectRev: v(u).rev, buildingId });
    well.lower(u, req()); clock += 30 * 60_000; well.raise(u, req()); clock += 30 * 86_400_000;
    return [v(u).have.materials.seau_eau, v(u).crops.well.buckets.length];
  };
  assert.deepStrictEqual([cycle(a), cycle(b)], [[8, 0], [8, 0]]);
});

test('coût fixé au panel : annoncé puis débité une seule fois ; une citerne posée ne paie rien', () => {
  const had = player(); build(had); const kept = untouched(had);
  village.saveCatalogItem('citerne', { recipe: { coins: 100, materials: { pierre: 5 } } });
  try {
    const u = player(), requestId = rid(), rev = v(u).rev; assert.strictEqual(card(u).recipe.coins, 100);
    build(u, { requestId, expectRev: rev }); build(u, { requestId, expectRev: rev });
    assert.deepStrictEqual([JSON.parse(db.getUserSave(u).data).coinsCents, v(u).have.materials.pierre], [490_000, 45]);
    village.init(); assert.strictEqual(card(u).recipe.coins, 100, 'le panel fait foi au redémarrage'); assert.strictEqual(untouched(had), kept);
  } finally { village.saveCatalogItem('citerne', { recipe: { coins: 0, materials: {} } }); }
});

test('base d\'avant le ticket : citerne ajoutée au catalogue, rien d\'autre ne bouge ; ancienne parcelle décorative toujours retirée', () => {
  c().prepare("DELETE FROM village_buildings WHERE type = 'citerne'").run(); c().prepare("DELETE FROM village_catalog WHERE id = 'citerne'").run();
  const rest = () => JSON.stringify(c().prepare("SELECT * FROM village_catalog WHERE id != 'citerne' ORDER BY id").all()), before = rest();
  village.init(); assert.strictEqual(rest(), before); const u = player(); assert.strictEqual(card(u).status, 'active');
  assert.ok(!v(u).catalog.some(x => x.id === 'champ')); err(() => build(u, { type: 'champ' }), 'unavailable');
});

test('point « nouveau » : pour qui peut la construire, éteint une fois construite', () => {
  const f = discovery.FEATURES.find(x => x.key === 'cistern'), u = player(), seen = () => c().prepare(f.evidence).get(u);
  assert.ok(f.gate(u)); assert.ok(!seen()); build(u); assert.ok(seen());
});
