/**
 * #295 — Autel du bois : construction (Scierie demandée, coût exact), prix (barème du propriétaire, jamais avantageux en plusieurs fois), accélération atomique et unique,
 * refus sans débit, récupération inchangée, aucun autre métier ni quête, réglages versionnés, arrêt par le drapeau.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-altars-295-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const sawmill = require('../server/sawmill');
const A = require('../server/altars');
const { DigAltar } = require('../public/js/altar');

const MIN = 60_000, PUB = path.join(__dirname, '..', 'public'), ID = 'autel_bois';
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
let clock = Date.parse('2027-01-01T20:00:00Z'), seq = 0;
const SIZE = { maison: [4, 4], scierie: [2, 1], [ID]: [1, 1] };
function player({ mats = { bois: 60, planche_bois: 10, lingot_fer: 6, minerai_or: 10 }, coins = 35_000_000, types = ['scierie', ID] } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`a295_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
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
const start = (u, item = 'planche_bois', qty = 5) => { sawmill.start(u, { item, qty, requestId: rid() }); return view(u).sawmill.job; };
const collect = u => sawmill.collect(u, { requestId: rid() }).result;
/** Demande telle que l'écran l'envoie : ce que le joueur voit maintenant. */
const ask = (u, mode, extra = {}) => { const v = view(u), j = v.sawmill.job, a = v.altars.items[0] ?? A.DEFAULTS[ID]; return { altar: ID, craftId: j?.id ?? 1, endsAt: j?.endsAt ?? 1, version: v.altars.version, mode, max: DigAltar.quote(a, (j?.endsAt ?? clock + MIN) - clock, mode)?.price ?? 1e9, requestId: rid(), ...extra }; };
const boost = (u, mode, extra) => A.boost(u, ask(u, mode, extra)).result;
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['inventory_stock', 'sawmill_crafts', 'village_ops', 'village_buildings'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]), b = pic();
  err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const pub = k => previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #295' });

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/chestKeys').init(); sawmill.init(); sawmill.init(); require('../server/charcoal').init(); A.init(); A.init();
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys', 'sawmill']) pub(k);
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('ouverture : fermé avant la décision, ouvert une fois ; un OFF du panel est respecté et conserve tout', () => {
  const u = player(); assert.strictEqual(view(u).altars, null); assert.notStrictEqual(view(u).catalog.find(x => x.id === ID).status, 'active');
  const j = start(u), body = { altar: ID, craftId: j.id, endsAt: j.endsAt, version: 0, mode: 'finish', max: 1e9, requestId: rid() }; refused(u, () => A.boost(u, body), 'altar_off');
  const r = A.applyOwnerDecisions(); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r)); assert.deepStrictEqual(A.applyOwnerDecisions(), []); assert.ok(A.isPublic());
  boost(u, 'half'); previews.updateSettings(A.KEY, { mode: 'off' }); assert.deepStrictEqual(A.applyOwnerDecisions(), []); assert.ok(!A.isPublic());
  refused(u, () => A.boost(u, { ...body, requestId: rid() }), 'altar_off'); assert.ok(view(u).buildings.some(b => b.type === ID), 'autel conservé'); clock += 25 * MIN; assert.strictEqual(collect(u).qty, 5, 'lot raccourci récupérable autel fermé'); pub(A.KEY);
});

test('construction : Scierie demandée, coût exact, une seule ; la Scierie marche sans autel', () => {
  const x = village.catalog().find(i => i.id === ID); assert.deepStrictEqual([x.w, x.h, x.maxCount, x.status, x.recipe.coins], [1, 1, 1, 'active', 1_000_000]);
  for (const m of ['pierre', 'charbon', 'argile', 'granite']) assert.ok(!(m in x.recipe.materials), m);
  assert.ok(!JSON.stringify([village.catalog().map(t => [t.recipe, village.levels(t.id)]), sawmill.DEFAULTS, village.settings()]).includes(ID), 'aucune recette ne demande l\'autel');
  const build = u => village.build(u, { type: ID, x: 13, y: 17, requestId: rid(), expectRev: view(u).rev });
  const no = player({ types: [] }); assert.strictEqual(view(no).catalog.find(i => i.id === ID).need, 'scierie'); refused(no, () => build(no), 'building_required');
  const u = player({ types: ['scierie'], mats: { ...x.recipe.materials }, coins: 1_000_000 }); assert.strictEqual(view(u).catalog.find(i => i.id === ID).need, undefined); build(u);
  assert.deepStrictEqual([coins(u), ...Object.keys(x.recipe.materials).map(m => stock(u, m))], [0, 0, 0]); refused(u, () => build(u), 'max_count');
  const poor = player({ types: ['scierie'], coins: 999_999 }); refused(poor, () => build(poor), 'missing');
  const free = player({ types: ['scierie'], coins: 0 }); start(free, 'planche_bois', 2); assert.deepStrictEqual(view(free).altars.items, []); refused(free, () => A.boost(free, ask(free, 'finish')), 'altar_required'); clock += 20 * MIN; assert.strictEqual(collect(free).qty, 2, 'débutant sans autel : rien de changé');
});

test('prix : exemples du propriétaire, minute entamée due, jamais moins cher en plusieurs fois', () => {
  const x = A.DEFAULTS[ID], p = (min, mode = 'finish') => DigAltar.quote(x, min * MIN, mode)?.price;
  assert.deepStrictEqual([10, 30, 60, 120].map(m => p(m)), [150_000, 250_000, 400_000, 700_000]); assert.strictEqual(p(50, 'half'), 225_000, 'sur la durée retirée, pas la durée initiale');
  assert.strictEqual(DigAltar.quote(x, 10 * MIN + 1, 'finish').price, 155_000); assert.deepStrictEqual([DigAltar.quote(x, 0, 'finish'), DigAltar.quote(x, -5, 'half'), DigAltar.quote(x, 2 * MIN - 1, 'half')], [null, null, null]);
  for (let s = 120; s < 7200; s += 37) { const h = DigAltar.quote(x, s * 1000, 'half'), end = DigAltar.quote(x, s * 1000 - h.savedMs, 'finish'); assert.ok(h.price + end.price > DigAltar.quote(x, s * 1000, 'finish').price, `${s} s`); }
});

test('moitié puis fin : débits exacts, échéance avancée, ingrédients et quantité intacts, une seule récupération', () => {
  for (const [item, qty, min] of [['planche_bois', 5, 50], ['carriole', 1, 15]]) {
    const u = player(), j = start(u, item, qty), w = coins(u), wood = stock(u, 'bois'), cost = c().prepare('SELECT cost FROM sawmill_crafts WHERE id = ?').get(j.id).cost; assert.strictEqual(j.endsAt - clock, min * MIN);
    const h = boost(u, 'half'); assert.deepStrictEqual([h.savedMs, h.price], [min * MIN / 2, 100_000 + 5_000 * Math.ceil(min / 2)]); assert.strictEqual(w - coins(u), h.price); assert.strictEqual(view(u).sawmill.job.endsAt, j.endsAt - h.savedMs);
    refused(u, () => collect(u), 'sawmill_wait'); clock += 1; const f = boost(u, 'finish'); assert.strictEqual(w - coins(u), h.price + f.price); assert.strictEqual(view(u).sawmill.job.endsAt, clock);
    refused(u, () => A.boost(u, ask(u, 'finish')), 'altar_done'); const before = item === 'carriole' ? sawmill.counts(u).carriole.owned : stock(u, item); const got = collect(u); assert.deepStrictEqual([got.item, got.qty, got.owned], [item, qty, before + qty]); refused(u, () => collect(u), 'sawmill_empty');
    assert.strictEqual(stock(u, 'bois'), wood); assert.strictEqual(c().prepare('SELECT cost FROM sawmill_crafts WHERE id = ?').get(j.id).cost, cost); const d = JSON.parse(db.getUserSave(u).data); assert.deepStrictEqual([d.gems, d.relicFragments], [5, 5]);
    assert.deepStrictEqual(view(u).altars.items[0].past.map(p => [p.item, p.price]), [[item, f.price], [item, h.price]], 'historique');
  }
});

test('une seule fois : même requête rejouée, deux appareils, vue périmée, double tap sur la moitié', () => {
  const u = player(); start(u); const w = coins(u), first = ask(u, 'half'), twin = { ...first, requestId: rid() }, r = A.boost(u, first); assert.ok(!r.duplicate); assert.ok(A.boost(u, first).duplicate); assert.strictEqual(w - coins(u), r.result.price, 'un seul débit');
  refused(u, () => A.boost(u, twin), 'altar_changed'); refused(u, () => A.boost(u, { ...ask(u, 'half'), expectRev: view(u).rev - 1 }), 'stale'); refused(u, () => A.boost(u, ask(u, 'half'), { mayWrite: () => false }), 'not_controller');
  clock += 1; const end = ask(u, 'finish'), other = { ...end, requestId: rid() }; A.boost(u, end); refused(u, () => A.boost(u, other), 'altar_done'); assert.strictEqual(view(u).sawmill.job.qty, 5);
  const o = player(); start(o); refused(o, () => A.boost(o, { ...ask(o, 'finish'), craftId: end.craftId }), 'altar_done');   // lot d'un autre joueur
});

test('pendant la confirmation : le temps fait baisser le prix, fin du lot ou nouveau barème = aucun débit', () => {
  const u = player(); start(u); let q = ask(u, 'finish'); clock += 10 * MIN; const w = coins(u), r = A.boost(u, q).result; assert.deepStrictEqual([r.price, w - coins(u), q.max], [300_000, 300_000, 350_000]);
  const v = player(); start(v); q = ask(v, 'finish'); clock += 50 * MIN; refused(v, () => A.boost(v, q), 'altar_done'); collect(v); refused(v, () => A.boost(v, { ...q, requestId: rid() }), 'altar_done'); refused(v, () => A.boost(v, { ...q, requestId: rid(), craftId: q.craftId + 1 }), 'altar_done');
  const x = player(); start(x); q = ask(x, 'finish'); A.updateSettings({ altars: { [ID]: { perMinute: 1_000 } } }); refused(x, () => A.boost(x, q), 'altar_changed'); A.updateSettings({ altars: A.DEFAULTS }); refused(x, () => A.boost(x, { ...ask(x, 'finish'), max: 349_999 }), 'altar_changed');
  refused(x, () => A.boost(x, ask(x, 'finish', { endsAt: clock + MIN })), 'altar_changed'); for (const k of ['craftId', 'endsAt', 'version', 'max']) refused(x, () => A.boost(x, ask(x, 'finish', { [k]: undefined })), 'bad_request');
  refused(x, () => A.boost(x, ask(x, 'quarter')), 'bad_mode'); refused(x, () => A.boost(x, ask(x, 'finish', { altar: 'autel_braises' })), 'bad_item'); clock = view(x).sawmill.job.endsAt - 90_000; refused(x, () => A.boost(x, ask(x, 'half', { max: 1e9 })), 'altar_short');
});

test('solde insuffisant : refus sans débit ; prix identique quel que soit le solde', () => {
  const poor = player({ coins: 349_999 }); start(poor); refused(poor, () => A.boost(poor, ask(poor, 'finish')), 'missing'); assert.strictEqual(boost(poor, 'half').price, 225_000);
  const exact = player({ coins: 350_000 }), rich = player({ coins: 900_000_000 }); start(exact); start(rich); assert.strictEqual(boost(exact, 'finish').price, boost(rich, 'finish').price); assert.strictEqual(coins(exact), 0);
});

test('seulement la Scierie : aucun lot, autre métier, quête de la semaine ni table étrangère', () => {
  const u = player(); refused(u, () => A.boost(u, ask(u, 'finish')), 'altar_done'); assert.deepStrictEqual(Object.keys(A.TRADES), ['sawmill', 'charcoal']); assert.ok(Object.values(A.TRADES).every(t => t.workshop === sawmill.TYPE)); refused(u, () => A.boost(u, ask(u, 'finish', { trade: 'foundry' })), 'bad_trade');
  const weekly = require('../server/weeklyMissions'), crafts = () => { const m = fs.readFileSync(require.resolve('../server/weeklyMissions'), 'utf8').match(/'(SELECT COUNT\(\*\) n FROM sawmill_crafts[^']+)'/)[1]; return c().prepare(m).get(u).n; }; assert.ok(weekly);
  start(u, 'planche_bois', 1); clock += 10 * MIN; collect(u); assert.strictEqual(crafts(), 1); start(u, 'planche_bois', 1); clock += 1; boost(u, 'finish'); collect(u); assert.strictEqual(crafts(), 1, 'lot accéléré non compté');
  const tables = c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(t => t.name), pic = () => Object.fromEntries(tables.map(t => [t, crypto.createHash('md5').update(JSON.stringify(c().prepare(`SELECT * FROM "${t}"`).all())).digest('hex')]));
  start(u); const b = pic(); boost(u, 'half'); const a = pic(); const touched = tables.filter(t => a[t] !== b[t]); const allowed = ['user_saves', 'sawmill_crafts', 'village_ops', 'village_plots', 'user_events', 'user_event_log']; assert.deepStrictEqual(touched.filter(t => !allowed.includes(t)), [], 'rien d\'autre ne bouge');
});

test('réglages : bornes (jamais gratuit), version, recette fermée, panel', () => {
  for (const bad of [{ flat: 0 }, { flat: '5' }, { perMinute: 1.5 }, { perMinute: -1 }, { items: { carriole: 1 } }]) err(() => A.updateSettings({ altars: { [ID]: bad } }), 'bad_setting'); err(() => A.updateSettings([]), 'bad_setting'); err(() => A.updateSettings({ altars: { x: {} } }), 'bad_item'); err(() => A.updateSettings({ altars: { [ID]: { items: { lingot_fer: true } } } }), 'bad_recipe');
  const v = A.settings().version; assert.strictEqual(A.updateSettings({ altars: A.DEFAULTS }).changed, false); assert.strictEqual(A.settings().version, v); assert.ok(A.updateSettings({ altars: { [ID]: { items: { carriole: false } } } }).changed); assert.strictEqual(A.settings().version, v + 1);
  const u = player(); start(u, 'carriole', 1); refused(u, () => A.boost(u, ask(u, 'finish')), 'altar_item'); A.updateSettings({ altars: A.DEFAULTS }); boost(u, 'finish');
  const d = A.adminView(), s = d.altars[0].stats; assert.ok(s.n >= 1 && s.coins >= s.weekCoins && s.players >= 1); assert.strictEqual(d.recent[0].item, 'carriole'); assert.ok(d.names.carriole && d.names.planche_bois);
});

test('textes et image : cinq langues, mêmes clés ; fichiers présents', () => {
  const keys = Object.keys(DigAltar.TXT.fr).sort(); for (const [l, t] of Object.entries(DigAltar.TXT)) { assert.deepStrictEqual(Object.keys(t).sort(), keys, l); assert.ok(Object.values(t).every(x => x && !/\b(b[eê]ta|test)\b/i.test(x)), l); }
  assert.ok(DigAltar.err('altar_done')); assert.strictEqual(DigAltar.err('missing'), ''); for (const s of [256, 768]) assert.ok(fs.statSync(path.join(PUB, `assets/village/v1/altar-wood-1-${s}.webp`)).size > 1000);
});
