/**
 * #235 — Champ conservé après la récolte : affectation au premier semis, champ vide réservé, autre plante, stock nul, terrain rendu sur demande,
 * aucune double récompense, deux appareils, OFF, conflits avec les bâtiments, reprise unique de l'historique.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-fields-235-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const crops = require('../server/crops');
const Grid = require('../public/js/villageGrid');

const H = 3_600_000, GO = { go: 'GO', note: 'test #235' };
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const go = (fn, u, body = {}, opts) => fn(u, { requestId: rid(), ...body }, opts);
const inv = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const view = u => village.playerView(u);
const fields = u => view(u).crops.fields.map(f => `${f.px},${f.py}`);
const goods = u => JSON.stringify([c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(u), db.getUserSave(u).data, view(u).parcels]);
let clock = Date.parse('2026-12-30T10:00:00Z'), seq = 0;

/** Maison en (3,3) ; terrains libres (4,3) et (2,3). */
function player(seeds = { graine_ble: 3, graine_roncier: 1 }) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t235_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coinsCents: 5_000_000, coins: 50_000, coinSub: 0, walletV: 2, gems: 500, relicFragments: 500, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u);
  for (const [i, q] of Object.entries({ ...seeds, seau_eau: 9, pierre: 500, quartz: 50, argile: 50 })) monuments.adjustStock('real', u, i, q, { kind: 'admin', ref: rid() });
  return u;
}
function ripen(u, plant = 'ble', px = 4) {
  go(crops.plant, u, { px, py: 3, plant });
  const p = view(u).crops.plots.find(x => x.px === px);
  for (let i = 0; i < p.waterNeeded; i++) go(crops.water, u, { cropId: p.id });
  clock += p.durationMs;
  return p.id;
}
function reap(u, cropId, roll = 99, requestId = rid(), extra = {}) {
  crops._setRand(() => roll);
  try { return crops.harvest(u, { requestId, cropId, ...extra }); } finally { crops._setRand(null); }
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); crops.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', ...GO });
});
test.after(() => village._setNow(null));

test('récolte, avec ou sans graine rendue : le champ reste, vide ; une seule récompense', () => {
  for (const roll of [0, 99]) {
    const u = player();
    assert.deepStrictEqual(fields(u), [], 'un terrain jamais cultivé n\'est pas un champ');
    const id = ripen(u);
    assert.deepStrictEqual(fields(u), [], 'culture en cours : pas un champ vide');
    const req = rid(), rev = view(u).rev, seeds = inv(u, 'graine_ble'), r = reap(u, id, roll, req, { expectRev: rev });
    assert.deepStrictEqual([r.result.seedQty, inv(u, 'graine_ble')], [roll ? 0 : 1, seeds + (roll ? 0 : 1)]);
    const v = view(u);
    assert.deepStrictEqual([v.crops.plots, fields(u), v.parcels.length], [[], ['4,3'], 3]);
    const before = goods(u);
    assert.strictEqual(reap(u, id, 0, req, { expectRev: rev }).duplicate, true, 'renvoi réseau');
    err(() => reap(u, id, 0, rid(), { expectRev: rev }), 'stale');   // second appareil
    for (const fn of [crops.harvest, crops.water, crops.uproot]) err(() => go(fn, u, { cropId: id }), 'crop_gone');
    clock += 40 * 24 * H; crops.init();   // absence, redémarrage
    assert.deepStrictEqual([goods(u), fields(u)], [before, ['4,3']]);
  }
});

test('champ vide : n\'importe quelle graine, stock nul refusé sans effet, déterrer garde le champ', () => {
  const u = player({ graine_ble: 1, graine_roncier: 1 });
  reap(u, ripen(u));
  err(() => go(crops.plant, u, { px: 4, py: 3, plant: 'ble' }), 'no_seed');
  assert.deepStrictEqual(fields(u), ['4,3']);
  go(crops.plant, u, { px: 4, py: 3, plant: 'roncier' });
  assert.deepStrictEqual([view(u).crops.plots.map(p => p.plant), fields(u)], [['roncier'], []]);
  go(crops.uproot, u, { cropId: view(u).crops.plots[0].id });
  assert.deepStrictEqual([inv(u, 'graine_roncier'), fields(u)], [1, ['4,3']]);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM village_fields WHERE user_id = ?').get(u).n, 1, 'un seul champ par terrain');
});

test('réaffecter : champ vide seulement, une fois, sans débit ; puis constructible', () => {
  const u = player(), id = ripen(u);
  err(() => go(crops.clear, u, { px: 4, py: 3 }), 'crop_here');
  reap(u, id);
  const spot = { type: 'fontaine', x: 17, y: 13 };
  let before = goods(u);
  err(() => go(village.build, u, spot), 'field');
  err(() => go(crops.clear, u, { px: 2, py: 3 }), 'field_gone');
  err(() => go(crops.clear, u, { px: 'x', py: 3 }), 'bad_parcel');
  err(() => go(crops.clear, u, { px: 4, py: 3 }, { mayWrite: () => false }), 'not_controller');
  const req = rid(), r = crops.clear(u, { requestId: req, px: 4, py: 3 });
  assert.deepStrictEqual([r.result, r.cost, fields(u), goods(u)], [{ px: 4, py: 3 }, null, [], before]);
  assert.strictEqual(crops.clear(u, { requestId: req, px: 4, py: 3 }).duplicate, true);
  err(() => go(crops.clear, u, { px: 4, py: 3 }), 'field_gone');
  go(village.build, u, spot);
  before = goods(u);
  err(() => go(crops.plant, u, { px: 4, py: 3, plant: 'ble' }), 'parcel_built');
  assert.strictEqual(goods(u), before);
  // Déplacer vers un autre champ vide est refusé aussi
  reap(u, ripen(u, 'ble', 2));
  const b = view(u).buildings.find(x => x.type === 'fontaine');
  err(() => go(village.move, u, { buildingId: b.id, x: 9, y: 13 }), 'field');
});

test('placement : un champ vide et une culture donnent deux raisons différentes', () => {
  const st = { parcelSize: 4, gridParcels: 7 }, state = { parcels: [{ px: 3, py: 3 }, { px: 4, py: 3 }], buildings: [] };
  const crop = Grid.parcelRect({ px: 3, py: 3 }, 4), field = { ...Grid.parcelRect({ px: 4, py: 3 }, 4), empty: true };
  const at = (x, rects) => Grid.checkBuild(st, state, { x, y: 13, w: 2, h: 2, kind: 'decoration' }, rects).reason;
  assert.deepStrictEqual([at(13, [crop, field]), at(17, [crop, field]), at(15, [crop, field]), at(17, [crop])], ['crop', 'field', 'crop', null]);
});

test('OFF : le terrain redevient constructible sans perdre le champ ; un bâtiment posé dessus le recouvre', () => {
  const u = player();
  reap(u, ripen(u));
  previews.updateSettings('crops', { mode: 'off' });
  err(() => go(crops.clear, u, { px: 4, py: 3 }), 'crops_off');
  go(village.build, u, { type: 'fontaine', x: 17, y: 13 });
  previews.updateSettings('crops', { mode: 'public', ...GO });
  assert.deepStrictEqual(fields(u), []);
  const b = view(u).buildings.find(x => x.type === 'fontaine');
  go(village.move, u, { buildingId: b.id, x: 18, y: 14 });   // il reste déplaçable là où il est
  assert.strictEqual(view(u).buildings.length, 2);
});

test('historique : seul un champ prouvé et encore libre est repris, une seule fois, sans rien créditer', () => {
  const kept = player(), dug = player(), built = player(), live = player(), never = player(), lost = player();
  const old = (u, ended, px = 4) => c().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms, ended_ms, ended)
    VALUES ('real', ?, ?, 3, 'ble', 'graine_ble', 'ble', 3, 1000, 0, 0, 1, ?, ?)`).run(u, px, ended ? 2 : null, ended);
  old(kept, 'uproot'); old(kept, 'harvest'); old(kept, 'harvest', 2);
  old(dug, 'harvest'); old(dug, 'uproot');
  old(built, 'harvest'); c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'fontaine', 15, 15, 2, 2)").run(built);   // à cheval
  old(live, null); old(lost, 'harvest', 6);
  const all = [kept, dug, built, live, never, lost], before = all.map(goods), rows = () => JSON.stringify(c().prepare('SELECT * FROM village_crops').all()), was = rows();
  c().exec('DROP TABLE village_fields');   // base d'avant #235
  crops.init();
  assert.deepStrictEqual(all.map(fields), [['2,3', '4,3'], [], [], [], [], []]);
  assert.deepStrictEqual([all.map(goods), rows()], [before, was]);
  go(crops.clear, kept, { px: 4, py: 3 });
  crops.init();
  assert.deepStrictEqual(fields(kept), ['2,3'], 'terrain rendu : jamais repris au redémarrage');
  // Culture d'avant #235, sans ligne de champ : la récolte affecte le terrain
  c().prepare('DELETE FROM village_fields WHERE user_id = ?').run(live);
  reap(live, view(live).crops.plots[0].id);
  assert.deepStrictEqual(fields(live), ['4,3']);
});
