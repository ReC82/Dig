/**
 * #276 — niveaux avancés payés surtout en pièces : date exacte, départ et autres barèmes intacts, chantiers payés conservés, valeurs du panel respectées,
 * retour arrière complet, refus sans débit si le prix a changé sous les yeux du joueur.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-costs-276-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), A = require('../server/advancedCosts');

const T = Date.parse('2027-01-04T00:00:00Z'), c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`));
const table = () => c().prepare('SELECT type, level, recipe, duration_sec, effects FROM village_levels ORDER BY type, level').all().map(r => ({ ...r, recipe: JSON.parse(r.recipe) }));
const at = (type, level) => village.levels(type).find(r => r.level === level).recipe;
const set = v => db.setAdminConfig(A.FROM, v);
const players = () => JSON.stringify(['village_plots', 'village_parcels', 'village_buildings', 'village_ops', 'inventory_stock', 'user_saves'].map(t => c().prepare(`SELECT * FROM ${t}`).all()));
const coins = u => JSON.parse(db.getUserSave(u).data).coinsCents / 100, puits = u => village.playerView(u).buildings.find(b => b.type === 'puits');
let clock = T - 3_600_000, n = 0, first;
function player(level) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`c276_${++n}`, 'x').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'puits', 16, 12, 2, 2, ?)").run(u, level);
  db.upsertUserSave(u, JSON.stringify({ coins: 2_000_000, coinsCents: 200_000_000, coinSub: 0, walletV: 2, gems: 0, relicFragments: 0 }));
  for (const k of ['pierre', 'planche_bois', 'lingot_fer']) monuments.adjustStock('real', u, k, 500, { kind: 'admin', ref: 'seed' });
  return u;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); require('../server/crops').init(); require('../server/smelting').init(); require('../server/chestKeys').init(); require('../server/creatures').init(); require('../server/creatureExplore').init();
  for (const k of ['inventory', 'village', 'crops', 'smelting', 'chest_keys']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #276' });
  village._setNow(() => clock); first = table();
});
test.after(() => village._setNow(null));

test('barème : pièces en hausse, aucun matériau en hausse, niveaux 1-2 exclus, prix croissants et sous le plafond', () => {
  assert.strictEqual(db.getAdminConfig()[A.FROM], '2027-01-04');
  for (const s of A.STEPS) {
    assert.ok(s.level >= 3 && s.after.coins > s.before.coins && s.after.coins <= 1_200_000, `${s.type} ${s.level}`);
    assert.deepStrictEqual([s.after.gems, s.after.fragments, Object.keys(s.after.materials)], [0, 0, Object.keys(s.before.materials)]);
    for (const [k, q] of Object.entries(s.after.materials)) assert.ok(q <= s.before.materials[k], `${s.type} ${s.level} ${k}`);
    assert.deepStrictEqual(at(s.type, s.level), s.before, 'coût d\'avant = coût réellement en place');
    const prev = A.STEPS.find(x => x.type === s.type && x.level === s.level - 1); assert.ok(s.after.coins > (prev ? prev.after : at(s.type, s.level - 1)).coins);
  }
});

test('date : rien 1 ms avant, tout à l\'heure dite, une seule fois ; le reste du barème et les joueurs intacts', () => {
  const u = player(2), old = puits(u); village.upgrade(u, { requestId: rid(), buildingId: old.id, version: old.next.version });
  assert.strictEqual(coins(u), 1_980_000); const work = puits(u).work, stale = player(3), seen = puits(stale).next, was = players();
  assert.strictEqual(A.sync({ now: T - 1 }), null); assert.deepStrictEqual(table(), first);
  const r = A.sync({ now: T }); assert.deepStrictEqual([r.active, r.changed.length, r.kept], [true, A.STEPS.length, []]); assert.strictEqual(A.sync({ now: T + 60_000 }), null);
  assert.strictEqual(players(), was, 'aucune donnée de joueur modifiée');
  const step = (t, l) => A.STEPS.find(s => s.type === t && s.level === l);
  assert.deepStrictEqual(table(), first.map(x => (step(x.type, x.level) ? { ...x, recipe: step(x.type, x.level).after } : x)), 'durées, effets et autres niveaux inchangés');
  // Chantier payé avant : fin prévue conservée, aucun supplément
  assert.deepStrictEqual([puits(u).work.target, puits(u).work.endsAt], [work.target, work.endsAt]); clock = work.endsAt; assert.strictEqual(puits(u).level, 3); assert.strictEqual(coins(u), 1_980_000);
  // Page restée ouverte sur l'ancien prix : refus sans débit, puis le prix affiché est le prix débité
  err(() => village.upgrade(stale, { requestId: rid(), buildingId: puits(stale).id, version: seen.version }), 'recipe_changed'); assert.strictEqual(coins(stale), 2_000_000);
  const nx = puits(stale).next; assert.deepStrictEqual([seen.recipe.coins, nx.recipe.coins], [50_000, 250_000]); assert.deepStrictEqual(puits(stale).table.map(x => x.coins), [0, 8000, 60_000, 250_000, 800_000]);
  village.upgrade(stale, { requestId: rid(), buildingId: puits(stale).id, version: nx.version }); assert.strictEqual(coins(stale), 1_750_000);
});

test('retour arrière : « jamais » rend exactement les anciens coûts, une valeur du panel survit aux deux sens', () => {
  set(A.NEVER); assert.strictEqual(A.sync({ now: T + 1 }).active, false); assert.deepStrictEqual(table(), first); assert.strictEqual(A.sync({ now: T + 2 }), null);
  const mine = { coins: 77_777, gems: 0, fragments: 0, materials: { pierre: 1 } };
  const edit = level => village.saveLevels('puits', { levels: village.levels('puits').map(({ level: l, recipe, durationSec, effects }) => ({ level: l, recipe: l === level ? mine : recipe, durationSec, effects })) }, { actor: 'test' });
  edit(4); set('2027-01-04'); assert.deepStrictEqual(A.sync({ now: T }).kept, ['puits 4']); assert.deepStrictEqual(at('puits', 4), mine);
  edit(5); assert.strictEqual(A.sync({ now: T + 60_000 }), null, 'jamais réécrit ensuite'); set(A.NEVER); assert.deepStrictEqual(A.sync({ now: T }).kept, ['puits 4', 'puits 5']); assert.deepStrictEqual([at('puits', 5), at('puits', 3)], [mine, first.find(x => x.type === 'puits' && x.level === 3).recipe]);
});

test('réglage du panel : date réelle ou « jamais »', () => {
  assert.strictEqual(A.validateConfigValue('autre', 'x'), null);
  for (const v of ['', '2027-02-30', '04/01/2027', 'oui']) assert.ok(A.validateConfigValue(A.FROM, v).error, v);
  for (const v of ['2027-01-11', 'jamais']) assert.deepStrictEqual(A.validateConfigValue(A.FROM, v), { value: v });
});
