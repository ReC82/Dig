/**
 * #239 — Composteur et engrais : catalogue, recettes sans graine ni ferme, débit atomique, un lot à la fois, échéance serveur, récupération unique ;
 * engrais cumulables sur une culture arrosée qui pousse, −20 % du temps RESTANT exact à chaque application, pour toutes les cultures ; eau, récolte et graines inchangées.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-compost-239-'), 'unit.sqlite');
global.VillageGrid = require('../public/js/villageGrid.js');
const Grid      = global.VillageGrid;
const client    = require('../public/js/village.js')._test;
const Assets    = require('../public/js/villageAssets');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const crops     = require('../server/crops');
const compost   = require('../server/compost');
const forage    = require('../server/creatureForage');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), MIN = 60_000;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-30T10:00:00Z'), n = 0;

function player({ bin = true, stock = {} } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`cmp${n++}`, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 5000, coinsCents: 500000, coinSub: 0, walletV: 2, gems: 3, relicFragments: 2, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(id);
  if (bin) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'composteur', 16, 12, 2, 1)").run(id);
  for (const [k, q] of Object.entries({ herbes: 30, baies: 20, ble: 10, seau_eau: 9, ...stock })) if (q) monuments.adjustStock('real', id, k, q, { kind: 'admin', ref: `${id}${k}` });
  return id;
}
const v = u => village.playerView(u), own = (u, k) => monuments.stockOf('real', u)[k] ?? 0;
const op = (mod, fn, u, body = {}, opts) => mod[fn](u, { requestId: rid(), expectRev: v(u).rev, ...body }, opts);
const start = (u, recipe = 'herbes', body, opts) => op(compost, 'start', u, { recipe, ...body }, opts), collect = (u, body, opts) => op(compost, 'collect', u, body, opts);
/** Culture arrosée à fond, posée directement en base. */
function crop(u, plant = 'ble', { water, px = 2, py = 3 } = {}) {
  const p = crops.settings().plants[plant], w = water ?? p.water;
  return Number(c().prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, duration_ms, water_needed, yield_qty, planted_ms, water_given, grown_ms, since_ms) VALUES ('real', ?, ?, ?, ?, ?, ?, ?, ?, 4, ?, ?, 0, ?)")
    .run(u, px, py, plant, `graine_${plant}`, forage.resource(`graine_${plant}`).seed.harvest, p.minutes * MIN, p.water, clock, w, clock).lastInsertRowid);
}
const row = id => c().prepare('SELECT * FROM village_crops WHERE id = ?').get(id), plot = (u, id) => v(u).crops.plots.find(p => p.id === id), left = (u, id) => Grid.cropState(plot(u, id), clock).leftMs;
const fert = (u, cropId, body, opts) => op(crops, 'fertilize', u, { cropId, ...body }, opts);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); crops.init(); require('../server/iconStudio').init(); require('../server/creatures').init(); require('../server/creatureExplore').init(); compost.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #239' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ouverture : fermé par défaut, décision une seule fois pour tous, OFF du panel respecté', () => {
  const u = player(); assert.strictEqual(v(u).compost, null); err(() => start(u), 'compost_off');
  assert.strictEqual(compost.applyOwnerDecisions().length, 1); assert.strictEqual(v(u).compost.type, 'composteur'); assert.deepStrictEqual(compost.applyOwnerDecisions(), []);
  previews.updateSettings('compost', { mode: 'off' }); assert.deepStrictEqual(compost.applyOwnerDecisions(), []); assert.strictEqual(previews.settings('compost').mode, 'off'); err(() => start(u), 'compost_off');
  previews.updateSettings('compost', { mode: 'public', go: 'GO', note: 'test #239' });
});

test('catalogue : Cultures, 2×1, un seul, ressources ordinaires, visuels présents ; construit puis débité une fois', () => {
  const u = player({ bin: false, stock: { bois: 6, pierre: 10, terre_meuble: 5 } }), x = v(u).catalog.find(i => i.id === 'composteur');
  assert.deepStrictEqual([x.kind, x.w, x.h, x.maxCount, x.status, x.test, client.catTab(x), x.check.ok], ['compost', 2, 1, 1, 'active', false, 'crops', true]);
  for (const k of Object.keys(x.recipe.materials)) assert.ok(!/graine|eclat|dent|corne/.test(k), k);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(x.names[l] && x.descriptions[l]);
  err(() => start(u), 'compost_required');
  op(village, 'build', u, { type: 'composteur', x: 16, y: 12 }); assert.deepStrictEqual([own(u, 'bois'), own(u, 'pierre'), own(u, 'terre_meuble'), JSON.parse(db.getUserSave(u).data).coinsCents], [0, 0, 0, 500000 - x.recipe.coins * 100]);
  err(() => op(village, 'build', u, { type: 'composteur', x: 18, y: 12 }), 'max_count');
  for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(PUB, Assets.buildingUrl(Assets.buildingAsset({ type: 'composteur', kind: 'compost', level: 1 }).file, z).split('?')[0])));
  assert.ok(fs.existsSync(path.join(PUB, compost.FERTILIZER.image)));
});

test('recettes : végétaux seulement, une au moins sans rien de cultivé ; panel : graine, matériau, monnaie et valeurs folles refusés', () => {
  for (const r of Object.values(compost.DEFAULTS.recipes)) for (const k of Object.keys(r.materials)) assert.ok(compost.isIngredient(k), k);
  const harvests = new Set(crops.PLANTS.map(p => forage.resource(p.seed).seed.harvest)); assert.ok(!harvests.has('herbes'));
  const bad = (materials, code) => err(() => compost.updateSettings({ recipes: { herbes: { materials } } }), code);
  for (const k of ['graine_ble', 'pierre', 'coins', 'engrais', 'bois']) bad({ [k]: 1 }, 'bad_material'); bad({}, 'bad_recipe'); bad({ herbes: 0 }, 'bad_setting');
  for (const x of [{ boostPct: 0 }, { boostPct: 51 }, { boostPct: true }, { maxOwned: 0 }, { recipes: { herbes: { minutes: 1.5 } } }, { recipes: { herbes: { enabled: 1 } } }]) err(() => compost.updateSettings(x), 'bad_setting');
  err(() => compost.updateSettings({ recipes: { or: {} } }), 'bad_recipe'); assert.strictEqual(compost.settings().version, 0);
});

test('un lot : débit exact, double envoi, second lot, autre appareil, échéance à la milliseconde, récupération unique', () => {
  const u = player(), requestId = rid(), rev = v(u).rev; err(() => start(u, 'herbes', {}, { mayWrite: () => false }), 'not_controller'); err(() => start(u, 'or'), 'bad_recipe'); err(() => start(u, 'herbes', { version: 99 }), 'recipe_changed');
  assert.deepStrictEqual([own(u, 'herbes'), v(u).compost.job], [30, null]);
  assert.strictEqual(start(u, 'herbes', { requestId, expectRev: rev }).duplicate, false); assert.strictEqual(start(u, 'herbes', { requestId, expectRev: rev }).duplicate, true);
  err(() => start(u, 'herbes', { expectRev: rev }), 'stale'); err(() => start(u, 'paille'), 'compost_busy'); assert.deepStrictEqual([own(u, 'herbes'), own(u, 'baies'), own(u, 'ble')], [27, 18, 10]);
  const job = v(u).compost.job; assert.strictEqual(job.endsAt - clock, 20 * MIN);
  compost.updateSettings({ recipes: { herbes: { minutes: 600, output: 3 } } }); assert.deepStrictEqual(v(u).compost.job, job, 'lot figé'); compost.updateSettings({ recipes: { herbes: { minutes: 20, output: 1 } } });
  clock = job.endsAt - 1; err(() => collect(u), 'compost_wait'); clock += 1; const k = rid(), r2 = v(u).rev;
  collect(u, { batchId: job.id, requestId: k, expectRev: r2 }); assert.strictEqual(collect(u, { batchId: job.id, requestId: k, expectRev: r2 }).duplicate, true);
  err(() => collect(u, { batchId: job.id }), 'compost_empty'); assert.deepStrictEqual([own(u, 'engrais'), v(u).compost.job, v(u).compost.owned], [1, null, 1]);
  start(u, 'paille'); assert.deepStrictEqual([own(u, 'ble'), own(u, 'herbes')], [8, 25]);
});

test('manque, maximum et recette en pause : refus sans débit', () => {
  const u = player({ stock: { baies: 1 } }), h = own(u, 'herbes'); assert.throws(() => start(u)); assert.deepStrictEqual([own(u, 'herbes'), own(u, 'baies'), v(u).compost.job], [h, 1, null]);
  const full = player({ stock: { engrais: 10 } }); err(() => start(full), 'compost_full'); assert.strictEqual(own(full, 'herbes'), 30);
  compost.updateSettings({ recipes: { paille: { enabled: false } } }); err(() => start(player(), 'paille'), 'recipe_off'); compost.updateSettings({ recipes: { paille: { enabled: true } } });
});

test('engrais : −20 % du temps restant sur TOUTES les cultures, au début comme en cours ; blé 4 h → 3 h 12 ; mûre à la milliseconde ; rendement inchangé', () => {
  for (const p of crops.PLANTS) for (const part of [0, 0.37]) {
    const u = player({ stock: { engrais: 2 } }), id = crop(u, p.id), t0 = clock; clock += Math.round(row(id).duration_ms * part); const before = left(u, id), r = fert(u, id).result;
    assert.deepStrictEqual([r.beforeMs, r.boostPct], [before, 20]); assert.ok(Math.abs(r.afterMs - before * 0.8) <= 2, `${p.id} ${r.afterMs}`); assert.strictEqual(left(u, id), r.afterMs);
    if (p.id === 'ble' && !part) assert.strictEqual(r.afterMs, 192 * MIN);
    const at = clock; clock = at + r.afterMs - 2; err(() => op(crops, 'harvest', u, { cropId: id }), 'not_ripe'); clock = at + r.afterMs; const q = own(u, forage.resource(p.seed).seed.harvest);
    op(crops, 'harvest', u, { cropId: id }); assert.strictEqual(own(u, forage.resource(p.seed).seed.harvest) - q, 4); assert.strictEqual(own(u, 'engrais'), 1); assert.ok(clock > t0);
  }
});

test('cumul : blé 4 h → 3 h 12 → 2 h 33 min 36 s → 2 h 02 min 52,8 s ; un engrais par application, double envoi, deux appareils, rechargement', () => {
  const u = player({ stock: { engrais: 5 } }), id = crop(u), requestId = rid(), rev = v(u).rev; err(() => fert(u, id, {}, { mayWrite: () => false }), 'not_controller'); err(() => fert(u, id, { version: 99 }), 'compost_changed');
  assert.strictEqual(fert(u, id, { requestId, expectRev: rev }).duplicate, false); assert.strictEqual(fert(u, id, { requestId, expectRev: rev }).duplicate, true); err(() => fert(u, id, { expectRev: rev }), 'stale');
  assert.deepStrictEqual([own(u, 'engrais'), left(u, id)], [4, 11_520_000], 'renvoi et second appareil : rien de plus');
  for (const [ms, count, pct] of [[9_216_000, 2, 36], [7_372_800, 3, 48.8]]) { const r = fert(u, id).result; assert.deepStrictEqual([r.afterMs, left(u, id), r.count, r.totalPct, plot(u, id).boostCount, plot(u, id).boostPct], [ms, ms, count, pct, count, pct]); }
  assert.strictEqual(own(u, 'engrais'), 2);
  clock += 7_372_800 - 1; err(() => op(crops, 'harvest', u, { cropId: id }), 'not_ripe'); clock += 1; const q = own(u, 'ble'); op(crops, 'harvest', u, { cropId: id }); assert.deepStrictEqual([own(u, 'ble') - q, own(u, 'engrais')], [4, 2], 'récolte inchangée, engrais non rendu');
  const next = crop(u); assert.strictEqual(plot(u, next).boostCount, 0); fert(u, next); assert.strictEqual(left(u, next), 192 * MIN);
});

test('cumul avec du temps entre deux : 20 % du temps qu\'il reste ALORS ; réglage du panel appliqué au suivant seulement', () => {
  const u = player({ stock: { engrais: 3 } }), id = crop(u); fert(u, id); clock += 92 * MIN; assert.strictEqual(left(u, id), 100 * MIN);
  compost.updateSettings({ boostPct: 40 }); assert.strictEqual(left(u, id), 100 * MIN, 'engrais posé : figé'); assert.strictEqual(fert(u, id).result.afterMs, 60 * MIN); compost.updateSettings({ boostPct: 20 }); assert.strictEqual(left(u, id), 60 * MIN);
  clock += 60 * MIN; err(() => fert(u, id), 'crop_ripe'); assert.strictEqual(own(u, 'engrais'), 1);
});

test('presque mûre : jamais prolongée, refus sans débit sous une seconde gagnée ; stock épuisé refusé', () => {
  const u = player({ stock: { engrais: 60 } }), id = crop(u); let k = 0, prev = left(u, id);
  for (;; k++) { clock += 777; const before = left(u, id); if (!Grid.fertilized(plot(u, id), 20, clock).useful) break; const r = fert(u, id).result; assert.ok(r.afterMs <= before - 1000 && Math.abs(r.afterMs - before * 0.8) <= 2 && before < prev, `${k} : ${before} → ${r.afterMs}`); prev = before; }
  assert.ok(k > 20 && left(u, id) > 0, `${k}`); const n0 = own(u, 'engrais'); assert.strictEqual(n0, 60 - k); err(() => fert(u, id), 'crop_soon'); assert.strictEqual(own(u, 'engrais'), n0);
  clock += left(u, id); op(crops, 'harvest', u, { cropId: id });
  const w = player({ stock: { engrais: 1 } }), one = crop(w); fert(w, one); const l = left(w, one); err(() => fert(w, one), 'no_fertilizer'); assert.deepStrictEqual([left(w, one), plot(w, one).boostCount], [l, 1]);
});

test('culture d\'avant le cumul (un engrais, sans compteur) : durée inchangée, de nouveau éligible, tout rendu en déterrant', () => {
  const u = player({ stock: { engrais: 2 } }), id = crop(u); c().prepare('UPDATE village_crops SET boost_pct = 20 WHERE id = ?').run(id);
  assert.deepStrictEqual([left(u, id), plot(u, id).boostCount, row(id).boost_count], [192 * MIN, 1, null]); crops.init(); assert.strictEqual(row(id).boost_count, null);
  fert(u, id); assert.deepStrictEqual([left(u, id), row(id).boost_count, own(u, 'engrais')], [9_216_000, 2, 1]); assert.strictEqual(op(crops, 'uproot', u, { cropId: id }).result.fertilizer, 2); assert.strictEqual(own(u, 'engrais'), 3);
});

test('textes : plus de limite « une fois par culture », cinq langues', () => {
  for (const f of ['public/js/village.js', 'public/js/activityTrials.js', 'public/admin/index.html']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /une (seule )?fois par culture|once per crop|één keer per gewas|una (sola )?vez por cultivo|una sola volta per coltura|crop_fertilized/, f);
  const src = fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8'); for (const k of ['cf_next', 'cf_at', 'cf_on', 'e_crop_soon']) assert.strictEqual(src.split(`${k}: '`).length - 1, 5, k);
});

test('sans effet possible : sec, assoiffé, mûr, disparu, sans engrais → refus sans débit', () => {
  const u = player({ stock: { engrais: 2 } }), dry = crop(u, 'ble', { water: 0 }); err(() => fert(u, dry), 'crop_dry'); err(() => fert(u, 999999), 'crop_gone');
  const thirsty = crop(u, 'roncier', { water: 1, px: 3, py: 4 }); clock += 7 * 60 * MIN; err(() => fert(u, thirsty), 'crop_dry');
  const other = player({ stock: { engrais: 0 } }), id = crop(other); err(() => fert(other, id), 'no_fertilizer'); err(() => fert(u, id), 'crop_gone'); clock += 240 * MIN; err(() => fert(other, id), 'crop_ripe');
  assert.strictEqual(own(u, 'engrais'), 2); assert.strictEqual(row(id).boost_pct, null);
});

test('engrais et eau : les seuils de soif ne bougent pas ; arroser après un engrais garde l\'accélération', () => {
  const u = player({ stock: { engrais: 1 } }), id = crop(u, 'roncier', { water: 1 }); fert(u, id); clock += 288 * MIN - 1; assert.strictEqual(Grid.cropState(plot(u, id), clock).state, 'growing'); clock += 2;
  assert.strictEqual(Grid.cropState(plot(u, id), clock).state, 'thirsty', '6 h de pousse en 4 h 48'); const w = own(u, 'seau_eau'); clock += 600 * MIN; op(crops, 'water', u, { cropId: id }); assert.strictEqual(own(u, 'seau_eau'), w - 1);
  assert.ok(Math.abs(left(u, id) - 288 * MIN) <= 2);
});

test('déterrer rend l\'engrais ; OFF : lot, stock et accélération conservés ; culture d\'avant #239 inchangée', () => {
  const u = player({ stock: { engrais: 1 } }), id = crop(u); fert(u, id); assert.strictEqual(own(u, 'engrais'), 0); op(crops, 'uproot', u, { cropId: id }); assert.strictEqual(own(u, 'engrais'), 1);
  const b = crop(u, 'ble'), plain = crop(u, 'ble', { px: 3, py: 4 }); fert(u, b); start(u); previews.updateSettings('compost', { mode: 'off' });
  err(() => collect(u), 'compost_off'); err(() => fert(u, plain), 'compost_off'); assert.strictEqual(plot(u, b).boostPct, 20); assert.strictEqual(left(u, plain), 240 * MIN);
  clock += 192 * MIN; op(crops, 'harvest', u, { cropId: b }); previews.updateSettings('compost', { mode: 'public', go: 'GO', note: 'test #239' }); collect(u); assert.strictEqual(own(u, 'engrais'), 1);
  const a = compost.adminView(); assert.ok(a.stats.made >= 1 && a.stats.used >= 1 && a.recent.length); assert.ok(!a.ingredients.some(i => /graine/.test(i.id)));
});

test('simulation : coup de pouce borné, jamais une production sans fin', () => {
  const { rows } = require('../tools/balance/compost-239-sim'); assert.ok(rows.every(r => r.avec >= r.sans && r.gainPct <= (r.mode === 'cumul' ? 110 : 50) && r.engrais <= 15), JSON.stringify(rows.filter(r => r.gainPct > 50 || r.avec < r.sans)));
});
