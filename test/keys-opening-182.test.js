/**
 * #181/#182 — GO public conjoint du 26/12/2026 : décision unique et atomique (fonte + clés), recette archivée puis retirée sans conversion, réel
 * intact, OFF du panel respecté, niveaux de l'atelier ajoutés à une base existante, chaîne réelle complète (minerai → lingot → clé → coffre) avec
 * débits exacts, points « nouveau », audit des drapeaux.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-keys-opening-182-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const smelting     = require('../server/smelting');
const bombs        = require('../server/bombs');
const keys         = require('../server/chestKeys');
const discovery    = require('../server/discovery');
const audit        = require('../scripts/beta-flags-audit');

const MIN = 60_000, HOUR = 60 * MIN, GO = { go: 'GO', note: 'test #182' }, FLAGS = ['smelting', 'chest_keys'];
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const go = (fn, uid, body = {}) => fn(uid, { requestId: rid(), ...body });
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const modes = () => FLAGS.map(k => previews.settings(k).mode);
const priv = () => FLAGS.forEach(k => previews.updateSettings(k, { mode: 'private', privateAccounts: ['lody'], note: 'test' }));
const inv = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const shop = uid => village.playerView(uid).buildings.find(b => b.type === 'artisanat');
/** Tout ce qui est réel : monnaies, inventaire, bâtiments payés, lots et clés réels. */
const real = () => JSON.stringify([c().prepare('SELECT user_id, data FROM user_saves ORDER BY user_id').all(), c().prepare('SELECT * FROM inventory_stock ORDER BY user_id, item').all(),
  c().prepare('SELECT * FROM village_buildings WHERE state IS NULL').all(), ...['village_smelts', 'chest_key_crafts', 'chest_key_stock', 'chest_key_ledger', 'chest_key_uses'].map(t => c().prepare(`SELECT * FROM ${t} WHERE scope = 'real'`).all())]);
let clock = Date.parse('2026-12-26T18:00:00Z'), lody, other;

function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0), ('real', ?, 4, 3, 1), ('real', ?, 5, 3, 2)").run(id, id, id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4); b.run(id, 'forge', 17, 3, 3);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  for (const it of ['pierre', 'granite', 'charbon', 'minerai_fer', 'minerai_or']) monuments.adjustStock('real', id, it, 100, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init();
  village.init();
  // Base de production d'avant cette livraison : atelier au catalogue, sans table de niveaux
  c().exec("DELETE FROM village_levels WHERE type = 'artisanat'; UPDATE village_catalog SET levels_mode = 'off' WHERE id = 'artisanat'");
  village.init(); smelting.init(); bombs.init(); keys.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', ...GO });
  lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => village._setNow(null));

test('base existante : niveaux ajoutés une fois, actifs, sans dépendance circulaire ; un réglage du panel n\'est jamais réécrit', () => {
  const t = () => village.levels('artisanat').map(r => [r.durationSec / 3600, r.effects.tier, r.recipe.coins, r.recipe.gems + r.recipe.fragments]);
  assert.deepStrictEqual(t(), [[0, 1, 0, 0], [1, 2, 40_000, 0], [3, 3, 120_000, 0]]);
  for (const r of village.levels('artisanat')) for (const m of Object.keys(r.recipe.materials)) assert.ok(monuments.materials().has(m), `${m} : minable`);
  const mode = () => village.catalog().find(x => x.id === 'artisanat').levelsMode;
  assert.strictEqual(mode(), 'on');
  village.saveLevels('artisanat', { mode: 'off' }); village.init(); assert.strictEqual(mode(), 'off');
  village.saveLevels('artisanat', { mode: 'on' });
});

test('un OFF du panel sur l\'un des deux drapeaux est respecté : aucun ne s\'ouvre', () => {
  for (const k of FLAGS) {
    priv(); previews.updateSettings(k, { mode: 'off', note: 'urgence' });
    const before = modes(), id = `essai-off-${k}`;
    assert.match(keys.applyOpening({ ...keys.OPENING, id }).done[k], /inchangé/);
    assert.deepStrictEqual(modes(), before);
    assert.strictEqual(c().prepare('SELECT outcome FROM admin_config_decisions WHERE id = ?').get(id).outcome, 'skipped');
  }
});

test('échec en cours de route : tout est annulé, puis retenté', () => {
  priv(); smelting.giveKit(lody);
  const n = () => c().prepare('SELECT COUNT(*) n FROM preview_sandbox_stock').get().n, before = n();
  const orig = previews.updateSettings;
  previews.updateSettings = (k, ...a) => { if (k === 'chest_keys') throw new Error('panne simulée'); return orig(k, ...a); };
  try { assert.ok(keys.applyOpening().error); } finally { previews.updateSettings = orig; }
  assert.deepStrictEqual([modes(), n()], [['private', 'private'], before], 'jamais la fonte sans les clés ; recette intacte');
  assert.strictEqual(c().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(keys.OPENING.id), undefined);
});

test('ouverture : recette archivée et retirée, rien de converti, réel intact, une seule fois', () => {
  keys.giveKit(lody);
  go(village.build, lody, { type: 'artisanat', x: 21, y: 12 });
  go(village.upgrade, lody, { buildingId: shop(lody).id });                 // travaux de test encore en cours
  go(smelting.start, lody, { recipe: 'lingot_fer', qty: 2 });               // lot de test non récupéré
  go(keys.start, lody, { item: 'cle_commun', qty: 2 }); clock += 10_000; go(keys.collect, lody);
  const before = real();
  const r = keys.applyOpening();
  assert.deepStrictEqual(r.done, { smelting: 'public', chest_keys: 'public', sandboxAccounts: 1 });
  assert.strictEqual(real(), before, 'rien de réel modifié');
  const v = village.playerView(lody);
  assert.deepStrictEqual([shop(lody), v.smelting.job, v.chestKeys.job, v.chestKeys.level, v.chestKeys.items.map(i => i.owned), v.chestKeys.stock.lingot_fer], [undefined, null, null, 0, [0, 0, 0], 0]);
  for (const t of ['village_smelts', 'chest_key_crafts', 'chest_key_stock', 'chest_key_ledger', 'chest_key_uses']) assert.strictEqual(c().prepare(`SELECT COUNT(*) n FROM ${t} WHERE scope = 'sandbox'`).get().n, 0, t);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM preview_sandbox_stock WHERE feature_key IN ('smelting', 'chest_keys')").get().n, 0);
  const a = JSON.parse(c().prepare("SELECT details FROM village_audit WHERE action = 'sandbox_archive'").get().details);
  assert.deepStrictEqual([a.buildings.length, a.smelts.length, a.crafts.length, a.keys[0].qty], [1, 1, 1, 2], 'copie complète avant retrait');

  assert.strictEqual(keys.applyOpening(), null);
  previews.updateSettings('chest_keys', { mode: 'off' });
  assert.strictEqual(keys.applyOpening(), null);
  assert.deepStrictEqual(modes(), ['public', 'off'], 'une coupure au panel n\'est jamais rejouée');
  previews.updateSettings('chest_keys', { mode: 'public', ...GO });
});

test('points « nouveau » : atelier et fonte pour tous, éteints une fois utilisés', () => {
  const has = uid => ['craft_workshop', 'smelting'].map(k => discovery.playerView(uid).features.some(f => f.key === k));
  assert.deepStrictEqual(has(other), [true, true]);   // `lody` : première visite seulement après usage (test suivant)
});

test('chaîne réelle : minerai → lingot → atelier payé → niveau 2 → clé → coffre ouvert une fois', () => {
  for (const uid of [lody, other]) {
    err(() => go(keys.start, uid, { item: 'cle_commun', qty: 1 }), 'craft_required');
    go(village.build, uid, { type: 'artisanat', x: 21, y: 12 });
    assert.strictEqual(shop(uid).test, false);
    go(smelting.start, uid, { recipe: 'lingot_fer', qty: 3 });
    clock += 15 * MIN - 1; err(() => go(smelting.collect, uid), 'smelt_wait'); clock += 30 * MIN + 1;
    go(smelting.collect, uid); err(() => go(smelting.collect, uid), 'smelt_empty');
    go(village.upgrade, uid, { buildingId: shop(uid).id }); clock += HOUR;
    go(keys.start, uid, { item: 'cle_rare', qty: 1 }); clock += 15 * MIN; go(keys.collect, uid);
    // Fonte : 9 fer + 3 charbon ; atelier : 30 pierre, 20 granite, 10 fer ; niveau 2 : 20 granite, 10 fer ; clé : 2 lingots, 5 granite
    assert.deepStrictEqual(inv(uid), { charbon: 97, granite: 55, lingot_fer: 1, minerai_fer: 71, minerai_or: 100, pierre: 70 });
    const d = JSON.parse(db.getUserSave(uid).data);
    assert.deepStrictEqual([d.coinsCents, d.gems, d.relicFragments], [1e8 - 4_800_000, 5, 9]);
    Object.assign(d, { depth: 30, blockSeed: 7, blockSeq: 40, block: { name: 'block.coffre_bois', hp: 500, maxHp: 500, reward: 0, depth: 30, seq: 40 } });
    db.upsertUserSave(uid, JSON.stringify(d));
    const open = () => go(keys.use, uid, { item: 'cle_rare', seq: 40, depth: 30 }), r = open();
    assert.deepStrictEqual([r.sandbox, r.owned, keys.playerView(uid).pending.seq], [false, 0, 40], 'ouverture réelle, reprise possible');
    err(open, 'already_opened');
  }
  assert.strictEqual(discovery.playerView(lody).features.some(f => ['craft_workshop', 'smelting'].includes(f.key)), false);
});

test('lingots et clés : ni vente, ni achat, ni échange', () => {
  const sale = require('../server/materialSale'); sale.init();
  assert.ok(!monuments.materials().has('lingot_fer') && !monuments.resources().has('cle_rare'));
  assert.ok(!Object.keys(sale.priceTable()).includes('lingot_fer'));
});

test('audit : les deux fonctionnalités en bêta réelle, plus aucun suivi', () => {
  const by = Object.fromEntries(audit.inventory(c()).map(r => [r.id, r]));
  for (const k of FLAGS) { assert.strictEqual(by[`preview:${k}`].status, 'EN LIGNE — BÊTA RÉELLE (tous)'); assert.ok(!audit.FOLLOWUPS[`preview:${k}`]); }
});
