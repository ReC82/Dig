/**
 * #258 — maison niveaux 3 à 10 et terrain jusqu'à 49 parcelles : décision unique qui PROLONGE les tables sans réécrire une ligne, terrain possible par niveau,
 * distance et rang respectés, chantiers simultanés, débit unique, acquis conservés, ajout d'un niveau par le panel sans code.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-house-258-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const Parcels      = require('../server/villageParcels');
const Grid         = require('../public/js/villageGrid');

const HOUR = 3_600_000, c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const go = (fn, uid, body = {}) => fn(uid, { requestId: rid(), ...body });
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
const stock = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const coins = uid => JSON.parse(db.getUserSave(uid).data).coinsCents / 100;
const view = uid => village.playerView(uid), house = uid => view(uid).buildings.find(b => b.kind === 'house');
const MATS = { pierre: 9000, gres: 9000, granite: 9000, argile: 9000, minerai_fer: 9000, charbon: 9000, minerai_or: 900, quartz: 900, planche_bois: 2000, lingot_fer: 2000 };
/** Terrain possible attendu, niveaux 1 à 10. */
const LANDS = [5, 13, 17, 21, 25, 31, 37, 41, 45, 49];
let clock = Date.parse('2026-12-31T12:00:00Z'), seq = 0, before;

/** Parcelles de la plus proche à la plus lointaine : ordre toujours voisin. */
const near = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)]).sort((a, b) => Grid.ringOf({ px: 3, py: 3 }, ...a) - Grid.ringOf({ px: 3, py: 3 }, ...b));
function player({ level = 1, parcels = 1, mats = MATS, money = 900_000_000 } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`h258_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  near.slice(0, parcels).forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, ?)").run(id, level);
  db.upsertUserSave(id, JSON.stringify({ coins: money, coinsCents: money * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 900, stats: {} }));
  for (const [it, q] of Object.entries(mats)) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: rid() });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); village.applyOwnerDecisions();
  require('../server/crops').init(); require('../server/smelting').init(); require('../server/foundryBuilding').init(); require('../server/bombs').init(); require('../server/chestKeys').init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #258' });
  village.applyParcelWorks();
  before = { s: village.settings(), l: village.levels('maison'), old: player({ level: 2, parcels: 9 }) };
  const v = view(before.old), p = v.buyable[0];
  go(village.buyParcel, before.old, { px: p.px, py: p.py, version: v.nextParcel.version });   // chantier payé avant la décision
  before.snap = { v: view(before.old), stock: stock(before.old), coins: coins(before.old) };
  assert.strictEqual(before.snap.v.house.lands.max, 13);
  assert.strictEqual(house(before.old).next, null, 'maison bloquée au niveau 2 avant la décision');
  assert.deepStrictEqual(village.applyHouseLevels().map(x => [x.id, x.error, x.done.house, x.done.parcels]), [['issue258-house-levels-2026-12-30', undefined, 'niveaux 3 à 10', { from: 13, to: 49 }]]);
});
test.after(() => village._setNow(null));

test('décision unique : lignes en place intactes, joueur existant inchangé', () => {
  const s = village.settings(), strip = l => l.map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects }));
  assert.deepStrictEqual(village.applyHouseLevels(), []);
  assert.deepStrictEqual(strip(village.levels('maison').slice(0, 2)), strip(before.l));
  assert.deepStrictEqual(s.parcelRanks.slice(0, 12), before.s.parcelRanks);
  for (let i = 1; i <= 12; i++) assert.deepStrictEqual(village.nextParcelRecipe(s, i), village.nextParcelRecipe(before.s, i), `prix du rang ${i}`);
  assert.deepStrictEqual([s.maxParcels, s.parcelRanks.length, s.parcelCoins.length, s.gridParcels, s.parcelFragments], [49, 48, 48, 7, before.s.parcelFragments]);
  const v = view(before.old);
  assert.deepStrictEqual([v.parcels, v.parcelWorks, stock(before.old), coins(before.old)], [before.snap.v.parcels, before.snap.v.parcelWorks, before.snap.stock, before.snap.coins]);
  assert.strictEqual(v.nextParcel.version, before.snap.v.nextParcel.version, 'une page ouverte garde un prix valable');
  assert.deepStrictEqual(v.house.lands, { owned: 9, reserved: 1, max: 13 });
  assert.strictEqual(house(before.old).next.level, 3);
});

test('panel déjà réglé : rien n\'est écrasé', () => {
  const s = village.settings(), l = village.levels('maison');
  const again = id => village.applyOwnerDecisions([{ ...village.HOUSE_LEVELS_DECISION, id }])[0].done;
  assert.deepStrictEqual(again('essai-258-a'), { house: 'inchangé (réglé au panel)', parcels: 'inchangé (réglé au panel)' });
  assert.deepStrictEqual([village.settings(), village.levels('maison')], [s, l]);
});

test('barème : progressif, sans gemme, sans exponentielle ; terrain possible par niveau', () => {
  const rows = village.levels('maison'), s = village.settings();
  assert.deepStrictEqual(rows.map(r => r.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (let i = 2; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    assert.ok(b.recipe.coins > a.recipe.coins && b.recipe.coins <= 2 * a.recipe.coins && b.durationSec > a.durationSec, `niveau ${b.level}`);
    assert.deepStrictEqual([b.recipe.gems, b.recipe.fragments], [0, 0]);
  }
  for (let i = 13; i <= 48; i++) {
    const a = village.nextParcelRecipe(s, i - 1), b = village.nextParcelRecipe(s, i);
    assert.ok(b.coins >= a.coins && b.coins <= 1.3 * a.coins && b.fragments === 2 && b.gems === 0, `rang ${i}`);
    assert.ok(s.parcelRanks[i - 1].durationSec >= s.parcelRanks[i - 2].durationSec && s.parcelRanks[i - 1].durationSec <= 86400);
  }
  assert.deepStrictEqual(house(player()).table.map(r => r.lands), LANDS);
  assert.deepStrictEqual(village.adminView().levelTables.find(t => t.type === 'maison').lands.map(x => x[1]), LANDS);
});

test('1 → 10 en vrai : chaque niveau payé une fois, terrain rempli jusqu\'au maximum annoncé, puis refusé sans débit', () => {
  const u = player();
  for (let lv = 1; lv <= 10; lv++) {
    assert.strictEqual(house(u).level, lv);
    for (;;) {   // autant de chantiers à la fois que le niveau, jusqu'au terrain possible
      const v = view(u), n = v.nextParcel;
      if (v.parcels.length === LANDS[lv - 1]) break;
      const spots = v.buyable.slice(0, Math.min(lv, LANDS[lv - 1] - v.parcels.length));
      assert.ok(spots.length && !n.blocked, `niveau ${lv}, ${v.parcels.length} parcelles : ${JSON.stringify(n?.blocked)}`);
      for (const p of spots) go(village.buyParcel, u, { px: p.px, py: p.py, version: view(u).nextParcel.version });
      assert.strictEqual(view(u).parcelWorks.length, spots.length);
      clock += 24 * HOUR;
    }
    const v = view(u), had = [coins(u), stock(u)];
    assert.deepStrictEqual(v.house.lands, { owned: LANDS[lv - 1], reserved: 0, max: LANDS[lv - 1] });
    const spot = [...v.buyable, ...v.lockedParcels][0];
    if (lv < 10) {
      assert.deepStrictEqual([v.nextParcel.blocked.reason, v.nextParcel.blocked.needLevel], ['house_level', lv + 1]);
      err(() => go(village.buyParcel, u, { px: spot.px, py: spot.py, version: v.nextParcel.version }), 'house_level');
      const nx = house(u).next, req = { buildingId: house(u).id, version: nx.version, requestId: rid() };
      village.upgrade(u, req); village.upgrade(u, req);   // double envoi
      assert.strictEqual(coins(u), had[0] - nx.recipe.coins);
      for (const [k, q] of Object.entries(nx.recipe.materials)) assert.strictEqual(stock(u)[k], had[1][k] - q, k);
      clock += nx.durationSec * 1000 - 1; assert.strictEqual(house(u).level, lv, 'pas avant l\'heure');
      clock += 1; assert.strictEqual(house(u).level, lv + 1, 'à l\'heure exacte, hors ligne');
    } else {
      assert.deepStrictEqual([v.nextParcel, spot, house(u).next], [null, undefined, null], 'carte pleine');
      assert.strictEqual(new Set(v.parcels.map(p => `${p.px},${p.py}`)).size, 49);
    }
    assert.deepStrictEqual([coins(u) <= had[0], view(u).parcels.length], [true, LANDS[lv - 1]]);
  }
});

test('maison niveau 3 : trois chantiers, le quatrième refusé ; ressources insuffisantes, aucun débit', () => {
  const u = player({ level: 3, parcels: 13 }), at = i => { const v = view(u); return { px: v.buyable[i].px, py: v.buyable[i].py, version: v.nextParcel.version }; };
  for (let i = 0; i < 3; i++) go(village.buyParcel, u, at(0));
  const had = [coins(u), stock(u)];
  err(() => go(village.buyParcel, u, at(0)), 'parcel_works_full');
  const poor = player({ level: 2, parcels: 13, mats: { gres: 39, planche_bois: 4, lingot_fer: 3 } }), h = house(poor);
  err(() => go(village.upgrade, poor, { buildingId: h.id, version: h.next.version }), 'missing');
  assert.deepStrictEqual([coins(u), stock(u), coins(poor), stock(poor).gres], [...had, 900_000_000, 39]);
});

test('panel : un niveau 11 s\'ajoute sans code ; un rang ne redescend jamais ; une table raccourcie ne retire rien', () => {
  const u = player({ level: 10, parcels: 49 }), rows = village.levels('maison'), plain = rows.map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects }));
  village.saveLevels('maison', { levels: [...plain, { ...plain[9], level: 11 }] });
  go(village.upgrade, u, { buildingId: house(u).id, version: house(u).next.version }); clock += 30 * HOUR;
  assert.deepStrictEqual([house(u).level, view(u).house.works.max, view(u).house.lands.max], [11, 11, 49]);
  const ranks = village.settings().parcelRanks;
  assert.throws(() => village.updateSettings({ parcelRanks: [...ranks.slice(0, 20), { ...ranks[20], houseLevel: 2 }] }), e => e.code === 'bad_setting');
  village.updateSettings({ maxParcels: 13 }); village.saveLevels('maison', { levels: plain.slice(0, 2) });
  assert.deepStrictEqual([house(u).level, view(u).parcels.length, view(u).nextParcel], [11, 49, null], 'acquis conservés');
  village.updateSettings({ maxParcels: 49 }); village.saveLevels('maison', { levels: plain });
});

test('terrain possible : rangs, distance et niveaux fermés', () => {
  const st = { gridParcels: 7, maxParcels: 49, parcelRanks: [...Parcels.RANKS_199, ...Parcels.RANKS_258] };
  assert.strictEqual(Parcels.capacity(st, { level: 3, maxRing: 1, top: 10 }), 5, 'la distance limite aussi');
  assert.strictEqual(Parcels.capacity(st, { level: 2, maxRing: null, top: 2 }), 49, 'niveau demandé inexistant : ramené au dernier');
  assert.strictEqual(Parcels.capacity({ ...st, parcelRanks: [] }, { level: 1 }), 49, 'ancien barème sans rangs');
  assert.strictEqual(Parcels.capacity(st, { level: Infinity }), 49, 'niveaux fermés');
});
