/**
 * #227, lot 2 — Ferme : ouverture unique, construction et niveaux par le moteur commun, chance 60 → 85 % figée à la plantation, plafonds par plante,
 * OFF du panel, ancien `champ` toujours retiré, rendement et durée inchangés, boucle jamais autonome.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-farm-227-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const crops     = require('../server/crops');
const farm      = require('../server/farm');
const discovery = require('../server/discovery');
const audit     = require('../scripts/beta-flags-audit');
const Assets    = require('../public/js/villageAssets');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T10:00:00Z'), n = 0;

function player({ coins = 1e6 } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`farm${n++}`, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 0, relicFragments: 0, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(id);
  for (const [k, q] of [['pierre', 200], ['argile', 200], ['gres', 200], ['granite', 200], ['minerai_fer', 200], ['minerai_or', 50], ['graine_ble', 20], ['graine_lampiole', 5]]) monuments.adjustStock('real', id, k, q, { kind: 'admin', ref: 'seed' });
  return id;
}
const v = u => village.playerView(u), rev = u => v(u).rev, own = (u, k) => v(u).have.materials[k] ?? 0;
const theFarm = u => v(u).buildings.find(b => b.type === 'ferme');
const pct = (u, id = 'ble') => v(u).crops.plants.find(p => p.id === id).chancePct;
const build = (u, body = {}) => village.build(u, { requestId: rid(), expectRev: rev(u), type: 'ferme', x: 16, y: 12, ...body });
const upgrade = (u, requestId = rid(), expectRev = rev(u)) => village.upgrade(u, { requestId, expectRev, buildingId: theFarm(u).id });
const plant = (u, id = 'ble') => { crops.plant(u, { requestId: rid(), expectRev: rev(u), px: 3, py: 4, plant: id }); return c().prepare('SELECT * FROM village_crops WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(u); };
const LV = village.DEFAULT_LEVELS.ferme;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); crops.init(); farm.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #227' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ouverture : fermée d\'abord, publique une seule fois, OFF du panel jamais rejoué', () => {
  const u = player(), card = () => v(u).catalog.find(x => x.id === 'ferme');
  assert.strictEqual(card().status, 'soon'); assert.throws(() => build(u));
  assert.deepStrictEqual(farm.applyOwnerDecisions()[0].done, { farm: 'public' }); assert.deepStrictEqual(farm.applyOwnerDecisions(), []);
  assert.strictEqual(card().status, 'active'); assert.strictEqual(v(u).modes.farm, previews.playerMode('farm', u));
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:farm').status, 'EN LIGNE — BÊTA RÉELLE (tous)');
  previews.updateSettings('farm', { mode: 'off' }); assert.deepStrictEqual(farm.applyOwnerDecisions(), []); assert.strictEqual(card().status, 'soon');
  previews.updateSettings('farm', { mode: 'public', go: 'GO', note: 'test #227' });
  assert.ok(discovery.FEATURES ? discovery.FEATURES.farm || discovery.FEATURES.some?.(f => f.key === 'farm') : true);
});

test('accessible : ni graine, ni récolte, ni gemme, ni fragment ; une seule Ferme ; l\'ancien champ reste retiré', () => {
  for (const r of [village.DEFAULT_CATALOG.find(x => x.id === 'ferme').recipe, ...LV.map(l => l.recipe)]) {
    assert.deepStrictEqual([r.gems, r.fragments], [0, 0]);
    for (const k of Object.keys(r.materials)) assert.ok(!/^graine_/.test(k) && !crops.ITEM_IDS.includes(k) && k !== 'bois', k);
  }
  const u = player(), before = [v(u).have.coins, own(u, 'pierre'), own(u, 'argile')];
  build(u); assert.deepStrictEqual([v(u).have.coins, own(u, 'pierre'), own(u, 'argile')], [before[0] - 4000, before[1] - 25, before[2] - 10]);
  err(() => build(u, { x: 18 }), 'max_count');
  assert.ok(!v(u).catalog.some(x => x.id === 'champ')); assert.ok(village.RETIRED.has('champ')); assert.ok(!v(u).crops.plots.length, 'aucune parcelle créée');
  assert.strictEqual(Assets.buildingAsset({ type: 'ferme', kind: 'farm', level: 5 }).file, 'farm-1'); assert.strictEqual(Assets.buildingAsset({ type: 'champ', kind: 'farm', level: 1 }), null);
});

test('niveaux : 60 → 65 → … → 85 %, plante rare jusqu\'à son plafond, gain à la fin exacte du chantier seulement', () => {
  const u = player(); assert.deepStrictEqual([pct(u), pct(u, 'lampiole'), v(u).crops.farmBonus], [60, 45, 0]);
  build(u); assert.deepStrictEqual([pct(u), pct(u, 'lampiole')], [65, 50]);
  for (const l of LV.slice(1)) {
    const was = pct(u), req = rid(), at = rev(u); upgrade(u, req, at);
    assert.strictEqual(upgrade(u, req, at).duplicate, true, 'renvoi : un seul chantier');
    assert.throws(() => upgrade(u), 'déjà en travaux');
    clock += l.durationSec * 1000 - 1; assert.strictEqual(pct(u), was, 'le niveau acquis compte pendant les travaux');
    clock += 1; assert.strictEqual(theFarm(u).level, l.level); assert.strictEqual(pct(u), 60 + 5 * l.level);
  }
  assert.deepStrictEqual([pct(u), pct(u, 'lampiole'), theFarm(u).next], [85, 70, null]);
  assert.throws(() => upgrade(u));
  for (const p of crops.PLANTS) { const s = crops.settings().plants[p.id]; assert.ok(crops.seedChance(s, 35) <= s.seedCap && s.seedCap <= 85, p.id); }
});

test('chance figée à la plantation : la Ferme construite ensuite ne change ni la culture en cours, ni la récolte, ni la durée', () => {
  const u = player(); crops._setRand(() => 0);
  const a = plant(u); assert.strictEqual(a.seed_pct, 60);
  build(u); assert.strictEqual(v(u).crops.plots[0].seedPct, 60);
  crops.uproot(u, { requestId: rid(), expectRev: rev(u), cropId: a.id });
  const b = plant(u); assert.deepStrictEqual([b.seed_pct, b.yield_qty, b.duration_ms, b.water_needed], [65, a.yield_qty, a.duration_ms, a.water_needed]);
  const end = r => c().prepare('UPDATE village_crops SET grown_ms = duration_ms, water_given = water_needed WHERE id = ?').run(r.id);
  const harvest = (r, x) => { end(r); crops._setRand(() => x); return crops.harvest(u, { requestId: rid(), expectRev: rev(u), cropId: r.id }).result; };
  assert.strictEqual(harvest(b, 64).seedQty, 1); const d = plant(u); assert.strictEqual(harvest(d, 65).seedQty, 0);
  // Drapeau fermé : nouvelles plantations sans bonus, ferme et culture en cours gardées
  const e = plant(u); previews.updateSettings('farm', { mode: 'off' });
  assert.deepStrictEqual([pct(u), theFarm(u).level, v(u).crops.plots[0].seedPct], [60, 1, 65]); assert.strictEqual(harvest(e, 64).seedQty, 1); assert.strictEqual(plant(u).seed_pct, 60);
  previews.updateSettings('farm', { mode: 'public', go: 'GO', note: 'test #227' }); crops._setRand(null);
});

test('réglage au panel : bonus croissant et borné ; plafond de la plante respecté', () => {
  const save = seedBonus => village.saveLevels('ferme', { levels: LV.map(l => ({ ...l, effects: { seedBonus: seedBonus(l.level) } })) }, { actor: 'test' });
  assert.throws(() => save(l => 30 - l)); assert.throws(() => save(() => 36));
  save(l => 7 * l); const u = player(); build(u); c().prepare("UPDATE village_buildings SET level = 5 WHERE user_id = ? AND type = 'ferme'").run(u);
  assert.deepStrictEqual([pct(u), pct(u, 'lampiole')], [85, 70]); save(l => 5 * l);
});

test('simulation : plus de récoltes qu\'avant à chaque niveau, sans jamais devenir autonome', () => {
  const { rows, rates } = require('../tools/balance/farm-227-sim'); assert.deepStrictEqual(rates.map(x => x[1]), [0, 60, 65, 70, 75, 80, 85]);
  for (const x of rows.slice(0, 2)) { assert.ok(x.out[1].perDay > 1.8 * x.out[0].perDay); assert.ok(x.out[6].perDay > x.out[1].perDay && x.out[6].dryPct > 0, 'graine parfois perdue : retour en expédition'); }
});
