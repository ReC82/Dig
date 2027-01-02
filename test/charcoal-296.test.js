/**
 * #296 — Four à charbon : départ sans charbon, bois débité une fois, sortie unité par unité à l'heure exacte, récupération unique (deux appareils, hors ligne), charbon ordinaire
 * (fonte et construction), file à part des planches, autel, aucun effet de minage, réglages, arrêt qui ne perd rien.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-charcoal-296-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const origins = require('../server/resourceOrigins');
const village = require('../server/village');
const sawmill = require('../server/sawmill');
const smelting = require('../server/smelting');
const A = require('../server/altars');
const C = require('../server/charcoal');
const { DigAltar } = require('../public/js/altar');
const { DigCharcoal } = require('../public/js/charcoal');

const MIN = 60_000, UNIT = 8 * MIN, PUB = path.join(__dirname, '..', 'public'), ALTAR = 'autel_bois';
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
let clock = Date.parse('2027-01-02T12:00:00Z'), seq = 0;
const SIZE = { maison: [4, 4], scierie: [2, 1], [ALTAR]: [1, 1], fonderie: [2, 2], forge: [2, 2] };
function player({ mats = { bois: 90 }, coins = 5_000_000, types = ['scierie'] } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`c296_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  ['maison', ...types].reduce((x, t) => { b.run(u, t, x, ...SIZE[t]); return x + SIZE[t][0]; }, 12);
  return u;
}
const coins = u => JSON.parse(db.getUserSave(u).data).coins;
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const view = u => village.playerView(u);
const start = (u, qty, extra = {}) => C.start(u, { qty, requestId: rid(), ...extra }).result;
const collect = (u, extra = {}) => C.collect(u, { requestId: rid(), ...extra }).result;
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['inventory_stock', 'charcoal_batches', 'sawmill_crafts', 'village_ops'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]), b = pic();
  err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const pub = k => previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #296' });

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/chestKeys').init(); smelting.init(); sawmill.init(); C.init(); C.init(); A.init();
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys', 'sawmill', 'altars']) pub(k);
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ouverture : fermé avant la décision, ouvert une fois ; un OFF du panel est respecté et un lot payé se récupère', () => {
  const u = player(); assert.strictEqual(view(u).charcoal, null); refused(u, () => start(u, 1), 'charcoal_off'); assert.deepStrictEqual(origins.all(monuments.resources()).get('charbon'), ['mining']);
  const r = C.applyOwnerDecisions(); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r)); assert.deepStrictEqual(C.applyOwnerDecisions(), []); assert.ok(C.isPublic()); assert.match(village.catalog().find(x => x.id === 'scierie').descriptions.fr, /charbon/); assert.deepStrictEqual(origins.all(monuments.resources()).get('charbon'), ['mining', 'crafting']);
  start(u, 2); previews.updateSettings(C.KEY, { mode: 'off' }); assert.deepStrictEqual(C.applyOwnerDecisions(), []); assert.ok(!C.isPublic()); assert.strictEqual(view(u).charcoal.open, false);
  clock += 2 * UNIT; assert.strictEqual(collect(u).qty, 2); assert.strictEqual(view(u).charcoal, null); refused(u, () => start(u, 1), 'charcoal_off'); pub(C.KEY);
});

test('recette : bois seul, débité une fois, sans charbon ni lingot au départ ; Scierie demandée', () => {
  const u = player({ mats: { bois: 30 }, coins: 0 }), body = { qty: 10, version: view(u).charcoal.version, requestId: rid() }; assert.strictEqual(stock(u, 'charbon'), 0);
  const r = C.start(u, body); assert.ok(!r.duplicate); assert.ok(C.start(u, body).duplicate); assert.deepStrictEqual([stock(u, 'bois'), stock(u, 'charbon'), coins(u), r.result.readyMs - clock], [0, 0, 0, 80 * MIN]);
  refused(u, () => start(u, 1), 'charcoal_busy'); refused(u, () => collect(u), 'charcoal_wait');
  const v = player({ mats: { bois: 5 } }); refused(v, () => start(v, 2), 'missing'); for (const q of [0, 21, 1.5, '3', -1]) refused(v, () => start(v, q), 'bad_qty'); refused(v, () => start(v, 1, { version: 99 }), 'recipe_changed');
  refused(v, () => C.start(v, { qty: 1, requestId: rid() }, { mayWrite: () => false }), 'not_controller'); const w = player({ types: [] }); refused(w, () => start(w, 1), 'sawmill_required');
});

test('sortie une par une à l\'heure exacte, récupération partielle puis totale, hors ligne', () => {
  const u = player(), t0 = clock; start(u, 3); clock = t0 + UNIT - 1; refused(u, () => collect(u), 'charcoal_wait'); clock = t0 + UNIT; assert.deepStrictEqual([collect(u).qty, stock(u, 'charbon')], [1, 1]); refused(u, () => collect(u), 'charcoal_wait');
  clock = t0 + 2 * UNIT - 1; refused(u, () => collect(u), 'charcoal_wait'); assert.strictEqual(view(u).charcoal.job.taken, 1); clock += 3 * 86_400_000; const r = collect(u); assert.deepStrictEqual([r.qty, r.left, r.owned], [2, 0, 3]); refused(u, () => collect(u), 'charcoal_empty');
  assert.deepStrictEqual(view(u).charcoal.past.map(p => [p.qty, p.bois]), [[3, 9]]); assert.strictEqual(view(u).charcoal.job, null);
  const rows = c().prepare("SELECT kind, delta, ref FROM inventory_ledger WHERE user_id = ? AND item = 'charbon' ORDER BY id").all(u); assert.deepStrictEqual(rows.map(x => [x.kind, x.delta]), [['crafted', 1], ['crafted', 2]]); assert.strictEqual(new Set(rows.map(x => x.ref)).size, 2);
});

test('une seule fois : même requête rejouée, deux appareils, lot d\'un autre', () => {
  const u = player(); start(u, 4); clock += 2 * UNIT; const j = view(u).charcoal.job, body = { batchId: j.id, taken: j.taken, requestId: rid() };
  C.collect(u, body); assert.ok(C.collect(u, body).duplicate); clock += UNIT; refused(u, () => C.collect(u, { ...body, requestId: rid() }), 'charcoal_empty'); assert.strictEqual(stock(u, 'charbon'), 2);
  const o = player(); start(o, 1); clock += UNIT; refused(o, () => collect(o, { batchId: j.id }), 'charcoal_empty'); assert.strictEqual(collect(u).qty, 2); assert.strictEqual(stock(u, 'charbon'), 4, 'jamais plus que le lot');
  assert.throws(() => c().prepare('DELETE FROM charcoal_batches WHERE user_id = ?').run(u), /conservées/);
});

test('même charbon : sert à une fonte et à une construction', () => {
  const ingot = smelting.settings().recipes.lingot_fer, need = ingot.materials.charbon, inc = village.catalog().filter(x => x.recipe?.materials?.charbon && x.status === 'active' && x.w * x.h <= 4)[0];
  const extra = { ...ingot.materials }; delete extra.charbon; const u = player({ mats: { bois: 90, ...extra }, types: ['scierie', 'fonderie', 'forge'] }); start(u, need); clock += need * UNIT; collect(u);
  smelting.start(u, { item: 'lingot_fer', recipe: 'lingot_fer', qty: 1, requestId: rid() }); assert.strictEqual(stock(u, 'charbon'), 0, 'charbon du four fondu');
  assert.ok(inc, 'un bâtiment demande du charbon'); const m = { ...inc.recipe.materials }, n = m.charbon; delete m.charbon; const v = player({ mats: { ...m, bois: (m.bois ?? 0) + 3 * n } });
  for (let left = n; left > 0; left -= 20) { const q = Math.min(20, left); start(v, q); clock += q * UNIT; collect(v); }
  assert.strictEqual(stock(v, 'charbon'), n); village.build(v, { type: inc.id, x: 13, y: 17, requestId: rid(), expectRev: view(v).rev }); assert.strictEqual(stock(v, 'charbon'), 0, `${inc.id} payé`);
});

test('file à part : planches, carriole et four en même temps, chacun récupéré à part', () => {
  const u = player({ mats: { bois: 90, planche_bois: 4, lingot_fer: 2 } }); start(u, 5); sawmill.start(u, { item: 'planche_bois', qty: 5, requestId: rid() }); assert.strictEqual(stock(u, 'bois'), 90 - 15 - 10); clock += 50 * MIN;
  sawmill.collect(u, { requestId: rid() }); assert.deepStrictEqual([stock(u, 'planche_bois'), stock(u, 'charbon')], [9, 0]); sawmill.start(u, { item: 'carriole', qty: 1, requestId: rid() }); assert.strictEqual(collect(u).qty, 5); assert.strictEqual(view(u).sawmill.job.item, 'carriole');
});

test('autel : avance la fin, jamais la quantité ; la file de la Scierie n\'est pas touchée', () => {
  const u = player({ types: ['scierie', ALTAR] }); start(u, 10); sawmill.start(u, { item: 'planche_bois', qty: 5, requestId: rid() }); const saw = JSON.stringify(view(u).sawmill.job);
  const ask = (mode, extra = {}) => { const v = view(u), j = v.charcoal.job; return { altar: ALTAR, trade: 'charcoal', craftId: j.id, endsAt: j.endsAt, version: v.altars.version, mode, max: DigAltar.quote(v.altars.items[0], j.endsAt - clock, mode)?.price ?? 1e9, requestId: rid(), ...extra }; };
  assert.deepStrictEqual(view(u).altars.items[0].trades, ['sawmill', 'charcoal']); clock += UNIT; collect(u); const w = coins(u), h = A.boost(u, ask('half')).result; assert.deepStrictEqual([h.savedMs, h.price, w - coins(u)], [36 * MIN, 280_000, 280_000]);
  assert.strictEqual(collect(u).qty, 4, 'moitié du temps : 4 unités de plus sorties'); const twin = ask('finish'); A.boost(u, ask('finish')); refused(u, () => A.boost(u, twin), 'altar_done'); assert.strictEqual(collect(u).qty, 5); assert.strictEqual(stock(u, 'charbon'), 10); assert.strictEqual(JSON.stringify(view(u).sawmill.job), saw);
  start(u, 5); A.updateSettings({ altars: { [ALTAR]: { items: { charbon: false } } } }); refused(u, () => A.boost(u, ask('finish')), 'altar_item'); A.updateSettings({ altars: A.DEFAULTS }); refused(u, () => A.boost(u, ask('finish', { trade: 'sawmill', craftId: 999_999 })), 'altar_done');
});

test('rien de minier : seules les tables de la fabrication bougent ; un lot accéléré n\'avance pas la quête', () => {
  const u = player({ types: ['scierie', ALTAR] }), tables = c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(t => t.name), pic = () => Object.fromEntries(tables.map(t => [t, JSON.stringify(c().prepare(`SELECT * FROM "${t}"`).all())]));
  const b = pic(); start(u, 2); clock += 2 * UNIT; collect(u); const a = pic(); assert.deepStrictEqual(tables.filter(t => a[t] !== b[t]).filter(t => !['charcoal_batches', 'inventory_stock', 'inventory_ledger', 'village_ops', 'village_plots', 'user_saves', 'user_events', 'user_event_log'].includes(t)), []);
  const before = JSON.parse(JSON.parse(b.user_saves ?? '[]').find(x => x.user_id === u).data), after = JSON.parse(db.getUserSave(u).data); for (const k of ['coins', 'gems', 'relicFragments']) assert.strictEqual(after[k], before[k], k);
  const sql = fs.readFileSync(require.resolve('../server/weeklyMissions'), 'utf8').match(/'(SELECT COUNT\(\*\) n FROM charcoal_batches[^']+)'/)[1], crafts = () => c().prepare(sql).get(u).n; assert.strictEqual(crafts(), 1); start(u, 1); clock += 1; const v = view(u), j = v.charcoal.job;
  A.boost(u, { altar: ALTAR, trade: 'charcoal', craftId: j.id, endsAt: j.endsAt, version: v.altars.version, mode: 'finish', max: 1e9, requestId: rid() }); collect(u); assert.strictEqual(crafts(), 1);
});

test('calcul, réglages et panel : bornes, version, lot en cours figé, recette en pause', () => {
  const j = { qty: 10, unitMs: 100, endsAt: 1000 }; assert.deepStrictEqual([-50, 0, 99, 100, 101, 999, 1000, 9e9].map(t => DigCharcoal.done(j, t)), [0, 0, 0, 1, 1, 9, 10, 10]);
  assert.deepStrictEqual([[20, 200, 3], [20, 20, 3], [20, 2, 3], [20, 0, 3], [3, 99, 3]].map(a => DigCharcoal.picks(...a)), [[1, 5, 10, 20], [1, 5, 6], [1], [1], [1, 3]]);
  for (const bad of [[], { bois: 0 }, { minutes: '8' }, { maxQty: 101 }, { enabled: 1 }, { eau: 2 }, { bois: null }]) err(() => C.updateSettings(bad), 'bad_setting'); assert.strictEqual(C.updateSettings({ bois: 3 }).changed, false);
  const u = player(); start(u, 2); const end = view(u).charcoal.job.endsAt, v0 = C.settings().version; assert.ok(C.updateSettings({ bois: 2, minutes: 5 }).changed); assert.strictEqual(C.settings().version, v0 + 1); assert.strictEqual(view(u).charcoal.job.endsAt, end); clock = end; assert.strictEqual(collect(u).qty, 2);
  C.updateSettings({ enabled: false }); refused(u, () => start(u, 1), 'recipe_off'); C.updateSettings(C.DEFAULTS); const s = C.adminView().stats; assert.ok(s.made >= 2 && s.players >= 1 && s.boosted >= 1);
});

test('textes et image : cinq langues, mêmes clés ; fichiers présents', () => {
  const keys = Object.keys(DigCharcoal.TXT.fr).sort(); for (const [l, t] of Object.entries(DigCharcoal.TXT)) { assert.deepStrictEqual(Object.keys(t).sort(), keys, l); assert.ok(Object.values(t).every(x => x && !/\b(b[eê]ta|test)\b/i.test(x)), l); }
  for (const s of [256, 768]) assert.ok(fs.statSync(path.join(PUB, `assets/village/v1/charcoal-kiln-${s}.webp`)).size > 1000); assert.ok(fs.existsSync(path.join(PUB, DigCharcoal.IMG)));
});
