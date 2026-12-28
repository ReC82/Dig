/**
 * #218 — ancienne décoration « Parcelle cultivable » (`champ`) retirée du jeu : jamais proposée ni constructible, exemplaires posés retirés et remboursés une
 * seule fois à l'ouverture du village (journal de construction, sinon tarif d'origine), cultures, autres bâtiments et parcelles intacts.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-old-plot-218-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const crops        = require('../server/crops');

const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
const stock = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const coins = uid => JSON.parse(db.getUserSave(uid).data).coinsCents;
const rows = (t, uid) => c().prepare(`SELECT * FROM ${t} WHERE user_id = ? ORDER BY rowid`).all(uid);
const view = uid => village.playerView(uid);
const retire = (uid, body = {}, opts) => village.retireOld(uid, { requestId: rid(), ...body }, opts);
const COST = { coins: 1500, gems: 0, fragments: 0, materials: { terre_meuble: 10, argile: 5 } };
let seq = 0;

function player(plots = [], { scope = 'real' } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`v218_${++seq}`, 'x').lastInsertRowid);
  c().prepare('INSERT INTO village_plots (scope, user_id, rev) VALUES (?, ?, 1)').run(scope, id);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => c().prepare('INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES (?, ?, ?, ?, ?)').run(scope, id, x, y, i));
  const add = (type, x, y, w, extra = {}) => Number(c().prepare('INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, state, work_ends_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(scope, id, type, x, y, w, w, extra.level ?? 1, extra.state ?? null, extra.ends ?? null).lastInsertRowid);
  add('maison', 12, 12, 4);
  for (const p of plots) {
    const b = add('champ', p.x, p.y, 2, p);
    if (p.cost !== undefined) c().prepare("INSERT INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES (?, ?, 'build', ?, '{}', ?, ?, 1)")
      .run(scope, id, rid(), p.cost && JSON.stringify(p.cost), JSON.stringify({ building: { id: b, type: 'champ' } }));
  }
  db.upsertUserSave(id, JSON.stringify({ coins: 100.5, coinsCents: 10_050, coinSub: 7, walletV: 2, gems: 3, relicFragments: 2, depth: 42, stats: { x: 1 } }));
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); crops.init();
  for (const k of ['inventory', 'village', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #218' });
});

test('plus jamais proposée ni constructible, même remise « active » en base ou au panel ; décision unique', () => {
  const u = player();
  c().prepare("UPDATE village_catalog SET status = 'active' WHERE id = 'champ'").run();   // état de la production avant la livraison
  monuments.adjustStock('real', u, 'terre_meuble', 50, { kind: 'admin' }); monuments.adjustStock('real', u, 'argile', 50, { kind: 'admin' });
  db.upsertUserSave(u, JSON.stringify({ coins: 9000, coinsCents: 900_000, walletV: 2 }));
  const before = [stock(u), coins(u)];
  assert.ok(!view(u).catalog.some(x => x.id === 'champ') && view(u).catalog.some(x => x.id === 'fontaine'));
  err(() => village.build(u, { requestId: rid(), type: 'champ', x: 16, y: 12 }), 'unavailable');
  assert.deepStrictEqual([stock(u), coins(u)], before);
  const d = village.OWNER_DECISIONS.filter(x => x.id.startsWith('issue218'));
  assert.strictEqual(village.applyOwnerDecisions(d)[0].done.champ, 'hidden');
  assert.deepStrictEqual(village.applyOwnerDecisions(d), []);
  assert.strictEqual(village.catalog().find(x => x.id === 'champ').status, 'hidden');
  err(() => village.saveCatalogItem('champ', { status: 'active' }), 'retired');
  assert.ok(village.saveCatalogItem('champ', { sort: 41 }), 'autres réglages du panel possibles');
});

test('village sans ancienne décoration : rien à faire, rien d\'écrit', () => {
  const u = player(), save = db.getUserSave(u);
  assert.strictEqual(view(u).retired, 0);
  err(() => retire(u), 'nothing');
  assert.deepStrictEqual([db.getUserSave(u), rows('village_ops', u)], [save, []]);
});

test('retrait et remboursement du coût réellement payé, une seule fois ; le reste du village et la sauvegarde sont intacts', () => {
  const paid = { coins: 1200, gems: 0, fragments: 0, materials: { terre_meuble: 8 } };   // coût du panel ce jour-là, différent du tarif d'origine
  const u = player([{ x: 16, y: 12, cost: paid }, { x: 18, y: 12, cost: COST }]);
  monuments.adjustStock('real', u, 'graine_ble', 1, { kind: 'admin' });
  crops.plant(u, { requestId: rid(), px: 2, py: 3, plant: 'ble' });
  const keep = [rows('village_crops', u), rows('village_parcels', u), rows('village_buildings', u).filter(b => b.type !== 'champ')];
  const v = view(u), body = { requestId: rid(), expectRev: v.rev };
  assert.strictEqual(v.retired, 2);
  const r = village.retireOld(u, body);
  assert.deepStrictEqual(r.result, { removed: 2, refund: { coins: 2700, gems: 0, fragments: 0, materials: { terre_meuble: 18, argile: 5 } } });
  assert.deepStrictEqual([r.cost.coins, r.wallet.coinsCents, r.wallet.revision], [-2700, 280_050, db.getUserSave(u).version]);
  const s = JSON.parse(db.getUserSave(u).data);
  assert.deepStrictEqual([s.coinsCents, s.coinSub, s.gems, s.relicFragments, s.depth, s.stats], [280_050, 7, 3, 2, 42, { x: 1 }]);
  assert.deepStrictEqual(stock(u), { argile: 5, terre_meuble: 18 });
  const dup = village.retireOld(u, body);                                  // réponse perdue : même clé
  assert.deepStrictEqual([dup.duplicate, dup.wallet.coinsCents], [true, 280_050]);
  err(() => retire(u), 'nothing');                                         // autre appareil ou rechargement : autre clé
  assert.deepStrictEqual([coins(u), stock(u), view(u).retired], [280_050, { argile: 5, terre_meuble: 18 }, 0]);
  assert.deepStrictEqual([rows('village_crops', u), rows('village_parcels', u), rows('village_buildings', u)], keep);
  assert.strictEqual(rows('village_ops', u).filter(o => o.kind === 'retire').length, 1);
  monuments.adjustStock('real', u, 'graine_ble', 1, { kind: 'admin' });    // parcelle libérée : la vraie culture y est possible
  assert.ok(crops.plant(u, { requestId: rid(), px: 4, py: 3, plant: 'ble' }));
});

test('coût non tracé : tarif d\'origine ; exemplaire offert ou d\'essai : retiré sans compensation', () => {
  const a = player([{ x: 16, y: 12 }]);
  assert.deepStrictEqual(retire(a).result.refund, COST);
  const b = player([{ x: 16, y: 12, cost: null }]), save = db.getUserSave(b);
  assert.deepStrictEqual([retire(b).result.removed, coins(b), stock(b), db.getUserSave(b).version], [1, 10_050, {}, save.version]);
});

test('cas ambigu (chantier, niveau, état, culture dessus) : laissé en place, jamais proposé au retrait', () => {
  const u = player([{ x: 16, y: 12, cost: COST, level: 2 }, { x: 18, y: 12, cost: COST, ends: Date.now() + 1e9 }, { x: 16, y: 14, cost: COST, state: 'x' }, { x: 8, y: 12, cost: COST }]);
  c().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms)
    VALUES ('real', ?, 2, 3, 'ble', 'graine_ble', 'ble', 3, 1000000, 1, 1, 1)`).run(u);
  assert.strictEqual(view(u).retired, 0);
  err(() => retire(u), 'nothing');
  assert.strictEqual(rows('village_buildings', u).length, 5);
  assert.ok(!view(u).catalog.some(x => x.id === 'champ' && x.status === 'active'));
});

test('autre appareil, vue périmée ou sauvegarde absente : refus sans aucun effet', () => {
  const u = player([{ x: 16, y: 12, cost: COST }]);
  const snap = () => JSON.stringify([db.getUserSave(u), stock(u), rows('village_buildings', u), rows('village_ops', u)]), s0 = snap();
  err(() => retire(u, {}, { mayWrite: () => false }), 'not_controller');
  err(() => retire(u, { expectRev: 99 }), 'stale');
  assert.strictEqual(snap(), s0);
  c().prepare('DELETE FROM user_saves WHERE user_id = ?').run(u);
  err(() => retire(u), 'no_save');
  assert.deepStrictEqual([stock(u), rows('village_buildings', u).length], [{}, 2], 'transaction annulée en entier');
});

test('village de bac à sable : matériaux de test rendus, aucune pièce réelle', () => {
  const u = player([{ x: 16, y: 12, cost: COST }], { scope: 'sandbox' }), save = db.getUserSave(u);
  previews.updateSettings('village', { mode: 'private', privateAccounts: [`v218_${seq}`] });
  try {
    assert.strictEqual(retire(u).sandbox, true);
    assert.deepStrictEqual([stock(u), db.getUserSave(u)], [{}, save]);
    assert.deepStrictEqual(previews.stock('village', u).map(r => [r.item, r.qty]).sort(), [['argile', 5], ['terre_meuble', 10]]);
  } finally { previews.updateSettings('village', { mode: 'public', go: 'GO', note: 'test #218' }); }
});
