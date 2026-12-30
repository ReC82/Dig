/**
 * #233 — plusieurs extensions de parcelles en même temps : rang et prix = acquises + réservées, échéances indépendantes, fin dans n'importe quel ordre,
 * chantier unique de #199 conservé tel quel, refus réels sans débit, concurrence entre appareils.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-parcels-233-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const Parcels      = require('../server/villageParcels');
const smelting     = require('../server/smelting');
const bombs        = require('../server/bombs');
const keys         = require('../server/chestKeys');
const crops        = require('../server/crops');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const MIN = 60_000, HOUR = 60 * MIN, GO = { go: 'GO', note: 'test #233' };
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
const stock = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const wallet = uid => { const d = JSON.parse(db.getUserSave(uid).data); return [d.coinsCents / 100, d.gems, d.relicFragments]; };
const give = (uid, o) => { for (const [it, q] of Object.entries(o)) monuments.adjustStock('real', uid, it, q, { kind: 'admin', ref: rid() }); };
const view = uid => village.playerView(uid);
const RING1 = [[4, 3], [2, 3], [3, 4], [3, 2]], RING2 = [[5, 3], [1, 3], [3, 5], [3, 1]];
let clock = Date.parse('2026-12-27T12:00:00Z'), seq = 0;

/** Village réel : maison niveau `house`, `ext` extensions déjà acquises, bâtiments donnés. */
function player({ name = `v233_${++seq}`, ext = 0, house = 1, buildings = [], mats = {} } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  const p = c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)");
  [[3, 3], ...RING1, ...RING2].slice(0, ext + 1).forEach(([x, y], i) => p.run(id, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)");
  b.run(id, 'maison', 12, 12, 4, 4, house);
  for (const [t, x, y, w] of buildings) b.run(id, t, x, y, w, w, 1);
  db.upsertUserSave(id, JSON.stringify({ coins: 3e7, coinsCents: 3e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 90, stats: {} }));
  give(id, mats);
  return id;
}
const digling = uid => c().prepare(`INSERT INTO creatures (uuid, scope, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
  VALUES (?, 'real', ?, 'e', 'mousselin', ?, ?, ?, 'f', 'common', 'normal', '{}', '[]', 100, 100)`).run(crypto.randomUUID(), crypto.randomUUID(), uid, uid, uid);

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init();
  village.init(); village.applyOwnerDecisions(); crops.init(); smelting.init(); require('../server/foundryBuilding').init();   // Fonderie fermée ici : son cas ouvert est dans foundry-203.test.js
  bombs.init(); keys.init(); creatures.init(); explore.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'crops', 'smelting', 'chest_keys']) previews.updateSettings(k, { mode: 'public', ...GO });
  c().exec("UPDATE village_catalog SET status = 'active' WHERE id = 'incubateur'");
  explore.updateSettings({ normal: { enabled: true }, ...GO });
  creatures.updateSettings({ building: { enabled: true } });
  village.applyOwnerDecisions([village.PARCEL_WORKS_DECISION]); village.applyParcelWorks();
});
test.after(() => village._setNow(null));

const START = { pierre: 500, argile: 100, gres: 100, planche_bois: 60, lingot_fer: 60 };
const ENDS = u => Object.fromEntries(view(u).parcelWorks.map(w => [`${w.px},${w.py}`, w.endsAt]));
const buy = (u, px, py, extra = {}) => { const v = view(u); return village.buyParcel(u, { px, py, version: v.nextParcel.version, expectRev: v.rev, requestId: rid(), ...extra }); };
const cost = n => { const s = village.settings(); return { ...village.nextParcelRecipe(s, n), materials: s.parcelRanks[n - 1].materials }; };
const setHouse = (u, level) => c().prepare("UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = 'maison'").run(level, u);   // niveaux au-delà du barème actuel : formule sans plafond
const same = (u, fn) => { const snap = () => [stock(u), wallet(u), view(u).parcelWorks, view(u).parcels]; const b = snap(); fn(); assert.deepStrictEqual(snap(), b); };

test('cas du propriétaire : chantier de 6 h déjà lancé par l\'ancienne version, deux autres en parallèle, rangs et prix successifs, fins indépendantes et hors ligne', () => {
  const u = player({ ext: 5, house: 3, mats: { ...START, quartz: 9 } }), t0 = clock - 2 * HOUR, old = { px: 1, py: 3 };
  c().prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 1, 3, 6, ?, ?, 'ancienchantier')").run(u, t0, t0 + 6 * HOUR);
  const row = c().prepare('SELECT * FROM village_parcel_works WHERE user_id = ?').get(u), w0 = wallet(u), s0 = stock(u);
  village.init();   // redémarrage : rien n'est déplacé ni relancé
  let v = view(u); assert.deepStrictEqual([v.parcelWorks, v.parcelWork], [[{ ...old, index: 6, startedAt: t0, endsAt: t0 + 6 * HOUR }], v.parcelWorks[0]]);
  assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.durationSec, v.nextParcel.blocked, v.nextParcel.recipe], [7, 8 * 3600, null, cost(7)]);
  assert.ok(v.buyable.length >= 2 && !v.buyable.some(p => p.px === 1 && p.py === 3));
  assert.strictEqual(buy(u, 3, 5).result.work.index, 7); clock += HOUR; assert.strictEqual(buy(u, 3, 1).result.work.index, 8);
  assert.deepStrictEqual(c().prepare('SELECT * FROM village_parcel_works WHERE user_id = ?').get(u), row, 'ligne d\'origine identique');
  assert.deepStrictEqual(ENDS(u), { '1,3': t0 + 6 * HOUR, '3,5': t0 + 10 * HOUR, '3,1': t0 + 15 * HOUR });
  assert.deepStrictEqual(wallet(u), [w0[0] - cost(7).coins - cost(8).coins, w0[1], w0[2] - cost(7).fragments - cost(8).fragments]);
  for (const k of Object.keys(s0)) assert.strictEqual(stock(u)[k] ?? 0, s0[k] - (cost(7).materials[k] ?? 0) - (cost(8).materials[k] ?? 0), k);
  clock = t0 + 6 * HOUR - 1; assert.strictEqual(view(u).parcels.length, 6);
  clock += 1; v = view(u); assert.deepStrictEqual([v.parcels.length, v.parcelWorks.map(w => w.index), v.nextParcel.index], [7, [7, 8], 9]);
  go(village.build, u, { type: 'fontaine', x: 4, y: 12 }); err(() => go(village.build, u, { type: 'fontaine', x: 12, y: 20 }), 'not_owned');
  buy(u, 2, 2); assert.deepStrictEqual(view(u).parcelWorks.map(w => w.index), [7, 8, 9], 'la première place libérée resservie');
  clock += 40 * HOUR; v = view(u); assert.deepStrictEqual([v.parcels.length, v.parcels.map(p => p.ordinal), v.parcelWorks], [10, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], []]);
  const ops = c().prepare("SELECT request_id FROM village_ops WHERE user_id = ? AND kind = 'parcel_done'").all(u); assert.strictEqual(new Set(ops.map(o => o.request_id)).size, 4); assert.strictEqual(ops.length, 4);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM village_parcel_sites WHERE user_id = ?').get(u).n, 0); assert.strictEqual(view(u).parcels.length, 10);
});

test('fin dans l\'ordre inverse : mêmes prix, aucune double attribution, numéros sans trou', () => {
  const run = reverse => {
    const u = player({ house: 3, mats: START }), w0 = wallet(u), ranks = structuredClone(Parcels.RANKS_199);
    if (reverse) { ranks[0].durationSec = 3 * 3600; ranks[1].durationSec = 2 * 3600; ranks[2].durationSec = 3600; village.updateSettings({ parcelRanks: ranks }); }
    for (const [x, y] of RING1.slice(0, 3)) buy(u, x, y);
    const order = view(u).parcelWorks.map(w => w.index), seen = [];
    village.updateSettings({ parcelRanks: Parcels.RANKS_199 });
    for (const w of view(u).parcelWorks) { clock = w.endsAt; seen.push(view(u).parcels.length); assert.strictEqual(view(u).nextParcel.index, 4); assert.deepStrictEqual(view(u).nextParcel.recipe.coins, cost(4).coins); }
    assert.deepStrictEqual(view(u).parcels.map(p => p.ordinal), [0, 1, 2, 3]);
    return { order, seen, paid: w0[0] - wallet(u)[0], stock: stock(u) };
  };
  const a = run(false), b = run(true);
  assert.deepStrictEqual([a.order, b.order, a.seen, b.seen], [[1, 2, 3], [3, 2, 1], [2, 3, 4], [2, 3, 4]]);
  assert.deepStrictEqual([a.paid, a.stock], [b.paid, b.stock]); assert.strictEqual(a.paid, 175_000);
});

test('deux appareils : même parcelle, prix périmé, double envoi ; un seul débit à chaque fois', () => {
  const u = player({ house: 2, mats: START }), v = view(u), w0 = wallet(u);
  const body = { px: 4, py: 3, version: v.nextParcel.version, expectRev: v.rev, requestId: rid() };
  assert.strictEqual(village.buyParcel(u, body).duplicate, false); assert.strictEqual(village.buyParcel(u, body).duplicate, true);
  same(u, () => err(() => village.buyParcel(u, { ...body, requestId: rid() }), 'stale'));
  same(u, () => err(() => village.buyParcel(u, { px: 4, py: 3, requestId: rid() }), 'parcel_busy'));
  same(u, () => err(() => village.buyParcel(u, { px: 2, py: 3, version: v.nextParcel.version, requestId: rid() }), 'recipe_changed'));   // affichait le prix du 1er rang
  assert.strictEqual(wallet(u)[0], w0[0] - 25_000);
  buy(u, 2, 3); same(u, () => err(() => village.buyParcel(u, { px: 2, py: 3, requestId: rid() }), 'parcel_busy'));
  assert.strictEqual(wallet(u)[0], w0[0] - 75_000);
});

test('refus réels, sans débit : ressources, voisine en travaux, niveau de maison, nombre maximum ; terrain en travaux ni constructible ni cultivable', () => {
  const poor = player({ house: 2, mats: { pierre: 20, argile: 10 } }); buy(poor, 4, 3);
  same(poor, () => err(() => buy(poor, 2, 3), 'missing')); assert.strictEqual(view(poor).nextParcel.blocked, null, 'seules les ressources manquent');
  const u = player({ house: 2, mats: START }); buy(u, 4, 3);
  same(u, () => { err(() => buy(u, 5, 3), 'not_adjacent'); err(() => go(village.build, u, { type: 'fontaine', x: 16, y: 12 }), 'not_owned'); assert.throws(() => go(crops.plant, u, { px: 4, py: 3, plant: 'ble' })); });
  // Maison niveau 1 : les quatre voisines, l'une après l'autre ; le rang 5 demande le niveau 2, et cette raison passe avant la place de travaux
  const small = player({ mats: START }); for (const [x, y] of RING1) { clock += 3 * HOUR; buy(small, x, y); }
  let v = view(small); assert.deepStrictEqual([v.parcelWorks.length, v.buyable, v.nextParcel.index, v.nextParcel.blocked], [1, [], 5, { reason: 'house_level', needLevel: 2 }]);
  clock += 3 * HOUR; same(small, () => err(() => buy(small, 5, 3), 'house_level'));
  assert.strictEqual(view(small).nextParcel.blocked.reason, 'house_level');
  // Possédées + réservées = 13 : plus aucune, même si des chantiers restent en cours
  const full = player({ ext: 8, house: 4, mats: START }), diag = [[4, 4], [2, 2], [4, 2], [2, 4]]; for (const [x, y] of diag) buy(full, x, y);
  v = view(full); assert.deepStrictEqual([v.parcels.length, v.parcelWorks.length, v.nextParcel, v.buyable], [9, 4, null, []]);
  same(full, () => err(() => village.buyParcel(full, { px: 6, py: 3, requestId: rid() }), 'max_parcels'));
  clock += 13 * HOUR; assert.strictEqual(view(full).parcels.length, 13);
});

test('chantiers en même temps = niveau acquis de la maison : N+1e refusé sans débit, une fin libère la place à l\'heure exacte, formule sans plafond', () => {
  for (const n of [1, 2, 3, 4]) {
    const u = player({ house: n, ext: 1, mats: START }), spots = n === 1 ? RING1.slice(1, 3) : [...RING1.slice(1), [5, 3], [4, 4]];
    for (const [x, y] of spots.slice(0, n)) buy(u, x, y);
    let v = view(u); assert.deepStrictEqual([v.house.works.active, v.house.works.max, v.house.works.full], [n, n, true], `niveau ${n}`);
    const [x, y] = spots[n];
    if (n === 1) assert.deepStrictEqual(v.nextParcel.blocked, { reason: 'parcel_works_full', active: 1, max: 1, full: true, needLevel: 2 });
    else assert.deepStrictEqual([v.nextParcel.blocked.reason, v.nextParcel.blocked.needLevel], ['parcel_works_full', null], 'aucun niveau suivant dans le barème : attendre');
    same(u, () => assert.throws(() => buy(u, x, y), e => e.code === 'parcel_works_full' && e.message.includes(`(${n}/${n})`)));
    clock = v.parcelWorks[0].endsAt - 1; same(u, () => err(() => buy(u, x, y), 'parcel_works_full'));
    clock += 1; v = view(u); assert.deepStrictEqual([v.house.works.active, v.house.works.full, v.nextParcel.blocked], [n - 1, false, null]);
    buy(u, x, y); assert.strictEqual(view(u).parcelWorks.length, n);
  }
});

test('amélioration de la maison : le niveau futur ne compte pas, le niveau acquis ouvre la place tout de suite ; les autres travaux ne prennent aucune place', () => {
  const u = player({ mats: { ...START, granite: 200, minerai_fer: 100 } }), house = view(u).house.buildingId; buy(u, 4, 3);
  go(village.upgrade, u, { buildingId: house }); clock += 1000;   // barème réel : 2 h
  const b = view(u).buildings.find(x => x.id === house); assert.strictEqual(b.work.target, 2);
  c().prepare('UPDATE village_parcel_works SET ends_ms = ? WHERE user_id = ?').run(b.work.endsAt + HOUR, u);   // la première parcelle finit après la maison
  clock = b.work.endsAt - 1; same(u, () => err(() => buy(u, 2, 3), 'parcel_works_full')); assert.strictEqual(view(u).house.works.max, 1);
  clock += 1; buy(u, 2, 3); assert.deepStrictEqual([view(u).house.works.active, view(u).house.works.max], [2, 2]);
  const w = player({ mats: START }); c().prepare("UPDATE village_buildings SET work_target = 2, work_started_ms = ?, work_ends_ms = ? WHERE user_id = ?").run(clock, clock + HOUR, w);
  assert.strictEqual(view(w).nextParcel.blocked, null); buy(w, 4, 3);
});

test('chantiers lancés avant la règle, au-delà du niveau : conservés jusqu\'au bout, aucun nouveau départ tant que la place manque', () => {
  const u = player({ house: 3, mats: START }); for (const [x, y] of RING1.slice(0, 3)) buy(u, x, y); setHouse(u, 1);
  const rows = c().prepare('SELECT * FROM village_parcel_sites WHERE user_id = ? ORDER BY rank').all(u), w0 = wallet(u); village.init();
  let v = view(u); assert.deepStrictEqual([v.parcelWorks.length, v.house.works], [3, { active: 3, max: 1, full: true, needLevel: null }], 'le niveau 2 ne suffirait pas : seulement attendre');
  assert.deepStrictEqual([c().prepare('SELECT * FROM village_parcel_sites WHERE user_id = ? ORDER BY rank').all(u), wallet(u)], [rows, w0]);
  for (const left of [2, 1]) { same(u, () => err(() => buy(u, 3, 2), 'parcel_works_full')); clock = view(u).parcelWorks[0].endsAt; assert.strictEqual(view(u).parcelWorks.length, left); }
  same(u, () => err(() => buy(u, 3, 2), 'parcel_works_full')); assert.strictEqual(view(u).house.works.needLevel, 2);
  clock = view(u).parcelWorks[0].endsAt; buy(u, 3, 2); v = view(u); assert.deepStrictEqual([v.parcels.length, v.parcelWorks.map(w => w.index)], [4, [4]]);
});

test('deux appareils pour la dernière place : un seul lancement, un seul débit', () => {
  const u = player({ house: 2, mats: START }); buy(u, 4, 3); const v = view(u), w0 = wallet(u), at = (px, py) => ({ px, py, version: v.nextParcel.version, requestId: rid() });
  village.buyParcel(u, at(2, 3)); same(u, () => err(() => village.buyParcel(u, at(3, 4)), 'parcel_works_full'));
  assert.deepStrictEqual([wallet(u)[0], view(u).parcelWorks.length], [w0[0] - cost(2).coins, 2]);
});

test('retour arrière puis redéploiement : la parcelle rachetée entre-temps ne bloque pas le village', () => {
  const u = player({ house: 2, mats: START }); buy(u, 4, 3); buy(u, 2, 3);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 2, 3, 1)").run(u);
  clock += HOUR; const v = view(u); assert.deepStrictEqual([v.parcels.length, v.parcelWorks.length, v.parcels.map(p => p.ordinal)], [3, 0, [0, 1, 2]]);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND payload LIKE '%alreadyOwned%'").get(u).n, 1);
});

test('téléphone : une échéance par chantier, dans les deux tables ; statistiques du panel', () => {
  const u = player({ house: 2, mats: START }); buy(u, 4, 3); buy(u, 2, 3);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM village_parcel_sites WHERE user_id = ?").get(u).n, 2);
  assert.strictEqual(village.adminView().stats.parcelWorks, c().prepare("SELECT COUNT(*) n FROM village_parcel_sites WHERE scope = 'real'").get().n);
  assert.strictEqual((fs.readFileSync(path.join(__dirname, '../server/push.js'), 'utf8').match(/FROM village_parcel_sites/g) || []).length, 2);
});

test('client : textes des chantiers simultanés dans les quatre langues, plus de message « une seule à la fois »', () => {
  const { TXT } = require('../public/js/village.js')._test;
  for (const l of ['fr', 'en', 'nl', 'es']) { for (const k of ['pw_count', 'pw_full', 'pw_full_up', 'pw_full_wait', 'pw_full_soon', 'pw_slots', 'pw_slots_up', 'e_parcel_works_full', 'pw_near', 'pw_done_n', 'e_parcel_busy']) assert.ok(TXT[l][k], `${l}.${k}`); assert.ok(!('pw_busy' in TXT[l])); }
});
