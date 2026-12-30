/**
 * #199 — extensions du village : barème par rang (peu de matériaux bruts, lingots et planches fabriqués), travaux d'aménagement côté serveur.
 * Décision unique, ancien village conservé, chaîne réelle bois → planche et minerai → lingot, débit unique, fin hors ligne (chantiers simultanés : parcels-parallel-233.test.js),
 * rien de constructible avant la fin, conditions, équivalent brut quand la fabrication est impossible (jamais d'impasse).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-parcels-199-'), 'unit.sqlite');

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

const MIN = 60_000, HOUR = 60 * MIN, GO = { go: 'GO', note: 'test #199' };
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
function player({ name = `v199_${++seq}`, ext = 0, house = 1, buildings = [], mats = {} } = {}) {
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
});
test.after(() => village._setNow(null));

test('sans barème par rang : ancien achat immédiat ; la décision s\'applique une fois, sans toucher pièces, fragments ni parcelles', () => {
  const old = player({ mats: { pierre: 100, gres: 100, granite: 100 } });
  assert.strictEqual(view(old).nextParcel.durationSec, 0);
  assert.ok(go(village.buyParcel, old, { px: 4, py: 3 }).result.parcel);
  const six = player({ ext: 5, house: 2 }), before = [village.settings().parcelCoins, village.settings().parcelFragments, village.settings().maxParcels];
  const last = view(six).nextParcel.recipe.materials;
  assert.deepStrictEqual(last, { pierre: 304, gres: 152, granite: 114 }, 'coût signalé par le propriétaire');
  assert.strictEqual(village.applyOwnerDecisions([village.PARCEL_WORKS_DECISION]).length, 1);
  assert.match(village.catalog().find(x => x.id === 'artisanat').descriptions.fr, /planches/);
  const s = village.settings();
  assert.deepStrictEqual([s.parcelCoins, s.parcelFragments, s.maxParcels], before);
  assert.deepStrictEqual(s.parcelRanks, Parcels.RANKS_199);
  assert.strictEqual(s.parcelRanks.length, s.maxParcels - 1, 'chaque rang ouvert est explicite');
  assert.strictEqual(view(six).parcels.length, 6);
  // Un réglage fait au panel n'est jamais écrasé
  village.updateSettings({ parcelRanks: [Parcels.RANKS_199[0]] });
  village.applyOwnerDecisions([{ ...village.PARCEL_WORKS_DECISION, id: 'essai-199' }]);
  assert.strictEqual(village.settings().parcelRanks.length, 1);
  assert.strictEqual(view(six).nextParcel, null, 'rang sans ligne : non ouvert, aucune croissance implicite');
  village.updateSettings({ parcelRanks: Parcels.RANKS_199 });
});

test('2e lot : pièces et fragments réduits une fois ; chantier déjà payé intact ; ancien prix affiché refusé sans débit ; panel respecté', () => {
  const u = player({ mats: { pierre: 100, argile: 20, gres: 20 } }), w0 = wallet(u), n = view(u).nextParcel;
  const paid = { px: 4, py: 3, version: n.version, requestId: rid() }, end = (village.buyParcel(u, paid), view(u).parcelWork.endsAt);
  const open = player({ mats: { pierre: 100, argile: 20 } }), old = view(open).nextParcel.version, parcels = view(u).parcels;
  const r = village.applyParcelWorks();
  assert.deepStrictEqual(r.map(x => [x.id, x.error]), [['issue199-parcel-costs-2026-12-27', undefined]]);
  assert.deepStrictEqual(village.applyParcelWorks(), [], 'une seule fois');
  const s = village.settings();
  assert.deepStrictEqual([s.parcelRanks, s.maxParcels], [Parcels.RANKS_199, 13]);
  assert.deepStrictEqual(Array.from({ length: 12 }, (_, i) => village.nextParcelRecipe(s, i + 1)).map(x => [x.coins, x.fragments, x.gems]),
    [[25_000, 0, 0], [50_000, 0, 0], [100_000, 0, 0], [200_000, 1, 0], [500_000, 1, 0], [800_000, 1, 0], [1_200_000, 2, 0], ...Array(5).fill([2_000_000, 2, 0])]);
  // Chantier lancé à 50 000 : ni remboursé, ni refacturé, même échéance ; la même demande rejouée ne débite pas au nouveau prix
  assert.deepStrictEqual([village.buyParcel(u, paid).duplicate, wallet(u)[0], view(u).parcelWork.endsAt, view(u).parcels], [true, w0[0] - 50_000, end, parcels]);
  // Page restée ouverte sur l'ancien prix
  const b = [stock(open), wallet(open)];
  err(() => go(village.buyParcel, open, { px: 4, py: 3, version: old }), 'recipe_changed');
  assert.deepStrictEqual([stock(open), wallet(open), view(open).parcelWork], [...b, null]);
  clock += 15 * MIN;
  assert.deepStrictEqual([view(u).parcels.length, wallet(u)[0], view(u).nextParcel.recipe.coins], [2, w0[0] - 50_000, 50_000]);
  // Un barème modifié au panel n'est pas écrasé
  village.updateSettings({ parcelCoins: [1000] });
  village.applyOwnerDecisions([{ ...village.PARCEL_COSTS_DECISION, id: 'essai-199-couts' }]);
  assert.deepStrictEqual(village.settings().parcelCoins, [1000]);
  village.updateSettings({ parcelCoins: s.parcelCoins });
});

test('premiers incubateurs (#168, #206) : maison + 1re extension + incubateur = 28 000 pièces, sans fragment ni autre bâtiment ; le 2e tient sur la 2e', () => {
  const u = player({ mats: { pierre: 20 + 20 + 25 + 20, argile: 10, charbon: 20, gres: 10 } });
  const set = (coins, frags) => db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 0, relicFragments: frags, stats: {} }));
  set(28_000, 0);
  assert.strictEqual(village.applyOwnerDecisions([village.OWNER_DECISIONS.find(d => d.id.startsWith('issue206'))]).length, 0);
  err(() => go(village.build, u, { type: 'incubateur', x: 16, y: 12 }), 'not_owned');
  go(village.buyParcel, u, { px: 4, py: 3 }); clock += 15 * MIN;
  assert.ok(go(village.build, u, { type: 'incubateur', x: 16, y: 12 }).result.building);
  assert.deepStrictEqual(wallet(u), [0, 0, 0]);
  set(53_000, 0);
  go(village.buyParcel, u, { px: 2, py: 3 }); clock += 30 * MIN;
  assert.ok(go(village.build, u, { type: 'incubateur_evenement', x: 8, y: 12 }).result.building);
  assert.deepStrictEqual([wallet(u), stock(u)], [[0, 0, 0], {}]);
});

test('débutant sans Forge ni Atelier : deux premières extensions, travaux serveur, un seul débit, rien avant la fin', () => {
  const u = player({ mats: { pierre: 60, argile: 40, gres: 20, terre_meuble: 50 } }), n = view(u).nextParcel;
  assert.deepStrictEqual([n.recipe, n.durationSec, n.crafted, n.replaced], [{ coins: 25_000, gems: 0, fragments: 0, materials: { pierre: 20, argile: 10 } }, 900, [], []]);
  const body = { px: 4, py: 3, version: n.version, requestId: rid() }, w0 = wallet(u);
  const r = village.buyParcel(u, body), dup = village.buyParcel(u, body);
  assert.deepStrictEqual([r.duplicate, dup.duplicate, dup.result], [false, true, r.result]);
  assert.deepStrictEqual([wallet(u)[0], stock(u).pierre, stock(u).argile], [w0[0] - 25_000, 40, 30], 'un seul débit malgré le double envoi');
  let v = view(u);
  assert.deepStrictEqual([v.parcels.length, v.parcelWork.px, v.parcelWork.endsAt - v.now, v.nextParcel.index, v.nextParcel.blocked.reason], [1, 4, 15 * MIN, 2, 'parcel_works_full']);
  assert.ok(!v.buyable.some(p => p.px === 4 && p.py === 3) && v.buyable.length === 3);
  err(() => go(village.buyParcel, u, { px: 4, py: 3 }), 'parcel_busy');            // autre appareil, autre clé, même parcelle
  err(() => go(village.build, u, { type: 'fontaine', x: 16, y: 12 }), 'not_owned');
  assert.throws(() => go(crops.plant, u, { px: 4, py: 3, plant: 'ble' }));
  clock += 15 * MIN - 1; assert.strictEqual(view(u).parcels.length, 1);
  clock += 1; v = view(u);                                                          // compteur à zéro, puis relectures
  assert.deepStrictEqual([v.parcels.length, v.parcelWork, view(u).parcels.length], [2, null, 2]);
  assert.ok(c().prepare("SELECT seed FROM village_parcels WHERE user_id = ? AND ordinal = 1").get(u).seed);
  assert.ok(go(village.build, u, { type: 'fontaine', x: 16, y: 12, ...(give(u, { pierre: 20, quartz: 2 }), {}) }).result.building);
  assert.deepStrictEqual(view(u).nextParcel.recipe.materials, { pierre: 25, gres: 10 });
  // Fin conclue par une action, longtemps après, sans relecture préalable
  go(village.buyParcel, u, { px: 2, py: 3 }); clock += 30 * 24 * HOUR;
  assert.ok(go(village.build, u, { type: 'fontaine', x: 8, y: 12, ...(give(u, { pierre: 20, quartz: 2 }), {}) }).result.building);
  assert.strictEqual(view(u).parcels.length, 3);
  const ops = c().prepare("SELECT kind, COUNT(*) n FROM village_ops WHERE user_id = ? AND kind LIKE 'parcel%' GROUP BY kind").all(u).map(x => [x.kind, x.n]);
  assert.deepStrictEqual(ops, [['parcel', 2], ['parcel_done', 2]]);
});

test('refus sans débit : ressources, version périmée, main sur un autre appareil, parcelle non voisine', () => {
  const u = player({ mats: { pierre: 19, argile: 10 } });
  const same = fn => { const b = [stock(u), wallet(u), view(u).parcelWork]; fn(); assert.deepStrictEqual([stock(u), wallet(u), view(u).parcelWork], b); };
  same(() => err(() => go(village.buyParcel, u, { px: 4, py: 3 }), 'missing'));
  give(u, { pierre: 100 });
  const v = view(u).nextParcel.version;
  same(() => err(() => go(village.buyParcel, u, { px: 5, py: 3 }), 'not_adjacent'));
  same(() => err(() => go(village.buyParcel, u, { px: 4, py: 3 }, { mayWrite: () => false }), 'not_controller'));
  const ranks = structuredClone(Parcels.RANKS_199); ranks[0].durationSec = 3600;
  village.updateSettings({ parcelRanks: ranks });
  same(() => err(() => go(village.buyParcel, u, { px: 4, py: 3, version: v }), 'recipe_changed'));
  village.updateSettings({ parcelRanks: Parcels.RANKS_199 });
  go(village.buyParcel, u, { px: 4, py: 3, version: v });
  village.updateSettings({ parcelRanks: ranks });   // un chantier lancé garde son échéance
  clock += 15 * MIN; assert.strictEqual(view(u).parcels.length, 2);
  village.updateSettings({ parcelRanks: Parcels.RANKS_199 });
});

for (const name of ['lody', 'inscrit199']) {
  test(`chaîne réelle complète (${name}) : 6 parcelles, bois → planches, minerai → lingots, 7e parcelle`, () => {
    const u = player({ name, ext: 5, house: 2, buildings: [['forge', 16, 12, 3], ['artisanat', 8, 12, 2]], mats: { pierre: 14 + 16, minerai_fer: 6, charbon: 2, bois: 6 } });
    digling(u);
    let n = view(u).nextParcel;
    assert.deepStrictEqual([n.index, n.recipe, n.durationSec, n.houseLevel, n.blocked, n.replaced], [6, { coins: 800_000, gems: 0, fragments: 1, materials: { pierre: 30, planche_bois: 3, lingot_fer: 2 } }, 6 * 3600, 2, null, []]);
    assert.deepStrictEqual(n.crafted.map(x => [x.item, x.type, x.built]), [['planche_bois', 'artisanat', true], ['lingot_fer', 'forge', true]]);
    err(() => go(village.buyParcel, u, { px: 1, py: 3 }), 'missing');
    const p = view(u).chestKeys.planks[0];
    assert.deepStrictEqual([p.id, p.materials, p.minutes, p.locked], ['planche_bois', { bois: 2 }, 10, false]);
    go(keys.start, u, { item: 'planche_bois', qty: 3, version: view(u).chestKeys.version });
    err(() => go(keys.start, u, { item: 'planche_bois', qty: 1 }), 'key_busy');
    go(smelting.start, u, { recipe: 'lingot_fer', qty: 2 });
    err(() => go(keys.collect, u), 'key_wait');
    clock += 30 * MIN;
    assert.strictEqual(go(keys.collect, u).result.owned, 3); err(() => go(keys.collect, u), 'key_empty');
    go(smelting.collect, u);
    assert.deepStrictEqual(stock(u), { lingot_fer: 2, pierre: 30, planche_bois: 3 });
    const plain = () => view(u).buildings.map(b => [b.id, b.type, b.x, b.y, b.level]), b0 = plain(), w0 = wallet(u);
    n = view(u).nextParcel; go(village.buyParcel, u, { px: 1, py: 3, version: n.version });
    assert.deepStrictEqual([stock(u), wallet(u)], [{}, [w0[0] - 800_000, 5, w0[2] - 1]]);
    clock += 6 * HOUR;
    const v = view(u);
    assert.deepStrictEqual([v.parcels.length, v.parcels[6].px, plain()], [7, 1, b0]);
    // Une planche n'est ni une clé, ni un matériau de la mine (jamais vendue, transmutée, bombardée)
    assert.ok(!monuments.materials().has('planche_bois') && monuments.resources().has('planche_bois'));
    assert.throws(() => keys.use(u, { item: 'planche_bois', requestId: rid(), seq: 1, depth: 1 }), e => e.code === 'bad_item');
  });
}

test('maison : niveau 2 dès la 5e extension, jamais exigé si les niveaux sont fermés', () => {
  const u = player({ ext: 4, house: 1, buildings: [['forge', 16, 12, 3], ['artisanat', 8, 12, 2]], mats: { pierre: 99, planche_bois: 9, lingot_fer: 9 } });
  assert.strictEqual(view(u).nextParcel.blocked.needLevel, 2);
  err(() => go(village.buyParcel, u, { px: 5, py: 3 }), 'house_level');
  village.saveLevels('maison', { mode: 'off' });
  assert.deepStrictEqual([view(u).nextParcel.houseLevel, view(u).nextParcel.blocked], [1, null]);
  village.saveLevels('maison', { mode: 'on' });
});

test('jamais d\'impasse : terrain plein ou atelier fermé → équivalent brut ; place libre (même en déplaçant) → fabrication demandée', () => {
  // Deux entrepôts occupent les deux seules parcelles libres : aucune démolition, la Forge ne tient plus
  const full = player({ ext: 2, buildings: [['entrepot', 16, 12, 3], ['entrepot', 8, 12, 3]] });
  let n = view(full).nextParcel;
  assert.deepStrictEqual([n.recipe.materials, n.replaced], [{ pierre: 20, minerai_fer: 3, charbon: 1 }, ['lingot_fer']]);
  give(full, { lingot_fer: 1 });
  assert.deepStrictEqual(view(full).nextParcel.recipe.materials, { pierre: 20, lingot_fer: 1 }, 'lingot déjà en stock : utilisé');
  // Des bâtiments mal rangés gênent, mais les déplacer (gratuit) suffit : la Forge reste demandée
  const messy = player({ ext: 2, buildings: [['fontaine', 17, 13, 2], ['fontaine', 9, 13, 2]] });
  n = view(messy).nextParcel;
  assert.deepStrictEqual([n.recipe.materials, n.replaced, n.crafted], [{ pierre: 20, lingot_fer: 1 }, [], [{ item: 'lingot_fer', type: 'forge', built: false }]]);
  // Planches : sans Digling, l'incubateur ET l'atelier doivent tenir
  const noInc = player({ ext: 3, buildings: [['forge', 16, 12, 3], ['entrepot', 8, 12, 3], ['entrepot', 12, 16, 3]] });
  assert.deepStrictEqual(view(noInc).nextParcel.recipe.materials, { pierre: 20, gres: 8, argile: 4 });
  const ok = player({ ext: 3, buildings: [['forge', 16, 12, 3], ['entrepot', 8, 12, 3]] });
  assert.deepStrictEqual([view(ok).nextParcel.replaced, view(ok).nextParcel.recipe.materials], [['planche_bois'], { pierre: 20, gres: 8, argile: 4 }], 'atelier 2×2 et incubateur 3×3 ne tiennent pas ensemble');
  digling(ok);
  assert.deepStrictEqual(view(ok).nextParcel.recipe.materials, { pierre: 20, planche_bois: 2 }, 'Digling déjà là : seul l\'atelier est nécessaire');
  // Fonction fermée au panel
  smelting.updateSettings({ recipes: { lingot_fer: { enabled: false } } });
  assert.deepStrictEqual(view(messy).nextParcel.replaced, ['lingot_fer']);
  smelting.updateSettings({ recipes: { lingot_fer: { enabled: true } } });
  previews.updateSettings('chest_keys', { mode: 'off', note: 'test' });
  assert.deepStrictEqual(view(ok).nextParcel.replaced, ['planche_bois']);
  village.updateSettings({ parcelRanks: village.settings().parcelRanks });   // le panel enregistre toujours le tableau
  previews.updateSettings('chest_keys', { mode: 'public', ...GO });
});

test('réglages : valeurs refusées, accès fermé, vue du panel', () => {
  for (const bad of [[{ materials: { inconnu: 1 } }], [{ materials: { pierre: 1 }, durationSec: -1 }], [{ materials: { pierre: 1 }, houseLevel: 0 }], [{ materials: { lingot_fer: 1.5 } }], [{}], 'x']) {
    assert.throws(() => village.updateSettings({ parcelRanks: bad }), e => e.status === 400);
  }
  const a = village.adminView();
  assert.strictEqual(a.proposedParcelRanks.length, 12); assert.ok('parcelWorks' in a.stats);
  assert.ok(keys.adminView().items.some(i => i.id === 'planche_bois' && i.blockId === null));
  // Aucune croissance : les matériaux bruts restent bornés à chaque rang
  for (const r of Parcels.RANKS_199) assert.ok(Object.entries(r.materials).reduce((s, [k, q]) => s + (Parcels.CRAFTED.includes(k) ? 0 : q), 0) <= 40);
});

test('client : textes dans les quatre langues, visuel de la planche', () => {
  const { TXT } = require('../public/js/village.js')._test;
  for (const l of ['en', 'nl', 'es']) for (const k of Object.keys(TXT.fr).filter(k => /^(pw|pl)_|e_parcel_busy/.test(k))) {
    assert.ok(TXT[l][k] && TXT[l][k] !== TXT.fr[k], `${l}.${k}`);
    assert.deepStrictEqual(TXT[l][k].match(/\{\w+\}/g), TXT.fr[k].match(/\{\w+\}/g), `${l}.${k}`);
  }
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', keys.PLANK.image)));
});
