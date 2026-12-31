/**
 * #181 — Fonte de la Forge : accès, stocks de test et réels, débit unique, quantité, temps serveur / hors ligne, un seul lot, rejeu,
 * deux appareils, indépendance des améliorations de pioche, saison, pause, OFF, réinitialisation, réglages versionnés, lingot jamais
 * minable ni vendable, décision unique.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-smelt-181-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const smelting     = require('../server/smelting');
const Assets       = require('../public/js/villageAssets');

const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-26T10:00:00Z');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const start = (uid, qty = 1, body = {}, opts) => go(smelting.start, uid, { recipe: 'lingot_fer', qty, ...body }, opts);
const collect = (uid, body, opts) => go(smelting.collect, uid, body, opts);
const view = uid => village.playerView(uid).smelting;
/** Stock du fer seul : les métaux de #287 sont tous à zéro ici (leurs tests : mechanics-287). */
const iron = v => { const { lingot_fer, minerai_fer, charbon, ...rest } = v.stock; assert.ok(Object.values(rest).every(n => n === 0)); return { lingot_fer, minerai_fer, charbon }; };
const inv = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const real = uid => JSON.stringify([inv(uid), db.getUserSave(uid)?.data, c().prepare('SELECT * FROM village_tracks WHERE user_id = ?').all(uid)]);
const setMode = (mode, x = {}) => previews.updateSettings('smelting', { mode, ...x });
/** Un refus ne modifie ni le stock, ni les lots, ni le journal. */
function refused(uid, fn, code) {
  const pic = () => JSON.stringify([real(uid), view(uid)?.stock, c().prepare('SELECT * FROM village_smelts').all(), c().prepare('SELECT COUNT(*) n FROM village_ops').get().n]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

let lody, other;
function newUser(name, { forge = true, stock = { minerai_fer: 50, charbon: 20 } } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4);
  if (forge) b.run(id, 'forge', 16, 3, 3);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e7, coinsCents: 1e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); smelting.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #181' });
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => village._setNow(null));

test('fermée par défaut : aucun indice, aucune action, lingot hors circulation', () => {
  assert.strictEqual(view(lody), null);
  for (const fn of [smelting.start, smelting.collect]) err(() => go(fn, lody, { recipe: 'lingot_fer', qty: 1 }), 'smelt_off');
  assert.ok(!monuments.resources().has('lingot_fer'));
});

test('décision : recette privée avec kit, une seule fois, jamais rejouée après un OFF', () => {
  const r = smelting.applyOwnerDecisions();
  assert.deepStrictEqual(r[0].done, { smelting: 'private', accounts: ['lody'], kit: smelting.KIT });
  assert.deepStrictEqual(iron(view(lody)), { lingot_fer: 0, minerai_fer: 60, charbon: 20 });
  setMode('off');
  assert.deepStrictEqual(smelting.applyOwnerDecisions(), []);
  assert.strictEqual(previews.settings('smelting').mode, 'off');
  setMode('private');
  assert.strictEqual(view(other), null, 'autre joueur : rien');
  err(() => start(other), 'smelt_off');
  err(() => smelting.giveKit(other), 'not_listed');
  assert.ok(!monuments.resources().has('lingot_fer'), 'recette privée : lingot toujours hors circulation');
});

test('lancement : TOUS les ingrédients débités une fois, durée × quantité, rejeu sans second débit, rien de réel', () => {
  const before = real(lody), requestId = rid(), rev = village.playerView(lody).rev;
  const r = start(lody, 4, { requestId, expectRev: rev, version: view(lody).version });
  assert.deepStrictEqual(iron(view(lody)), { lingot_fer: 0, minerai_fer: 48, charbon: 16 });
  assert.strictEqual(r.result.readyMs, clock + 4 * 15 * SEC, '15 min ÷ 60 par lingot');
  assert.strictEqual(start(lody, 4, { requestId, expectRev: rev }).duplicate, true);
  assert.deepStrictEqual(iron(view(lody)), { lingot_fer: 0, minerai_fer: 48, charbon: 16 });
  refused(lody, () => start(lody, 1, { expectRev: rev }), 'stale');
  refused(lody, () => start(lody, 1), 'smelt_busy');
  assert.strictEqual(real(lody), before);
});

test('récupération : pas avant le premier lingot, puis une seule fois, même longtemps après', () => {
  clock += 14 * SEC;
  refused(lody, () => collect(lody), 'smelt_wait');
  clock += 30 * DAY;   // jeu fermé, changement de saison : le lot attend
  refused(lody, () => collect(lody, {}, { mayWrite: () => false }), 'not_controller');
  const requestId = rid();
  assert.deepStrictEqual(collect(lody, { requestId }).result, { item: 'lingot_fer', qty: 4 });
  assert.strictEqual(collect(lody, { requestId }).duplicate, true);
  refused(lody, () => collect(lody), 'smelt_empty');
  assert.strictEqual(view(lody).stock.lingot_fer, 4);
  assert.strictEqual(view(lody).job, null);
  const rev = village.playerView(lody).rev; start(lody, 1); clock += DAY;
  refused(lody, () => collect(lody, { expectRev: rev }), 'stale');   // écran périmé
  collect(lody);
});

test('refus sans débit : quantité, recette, stock, version, forge absente', () => {
  for (const q of [0, -1, 1.5, 11, '2', null]) refused(lody, () => start(lody, q), 'bad_qty');
  refused(lody, () => start(lody, 1, { qty: undefined }), 'bad_qty');
  refused(lody, () => start(lody, 1, { recipe: 'lingot_cuivre' }), 'bad_recipe');
  refused(lody, () => start(lody, 1, { version: 99 }), 'recipe_changed');
  previews.adjustStock('smelting', lody, 'charbon', -view(lody).stock.charbon);
  refused(lody, () => start(lody, 1), 'missing');
  smelting.giveKit(lody);
  const bare = newUser('sansforge', { forge: false });
  setMode('pilot', { pilotAccounts: ['sansforge'] });
  err(() => start(bare), 'forge_required');
});

test('réglages : versionnés, validés, sans effet sur le lot en cours ; pause = récupération possible', () => {
  start(lody, 2);
  const job = view(lody).job, v = view(lody).version;
  assert.strictEqual(smelting.updateSettings({ recipes: { lingot_fer: { minutes: 30, materials: { minerai_fer: 5 }, enabled: false } } }).changed, true);
  assert.strictEqual(view(lody).version, v + 1);
  assert.deepStrictEqual(view(lody).job, job);
  clock += 30 * SEC;   // durée de base figée au lancement : 2 × 15 s
  collect(lody);
  refused(lody, () => start(lody, 1), 'recipe_off');
  for (const bad of [{ maxQty: 0 }, { speed: null }, { recipes: { lingot_fer: { minutes: 0 } } }, { recipes: { lingot_fer: { materials: { minerai_fer: 0 } } } }, { recipes: { lingot_fer: { enabled: 1 } } }]) err(() => smelting.updateSettings(bad), 'bad_setting');
  for (const bad of [{ recipes: { x: {} } }, { recipes: { lingot_fer: { materials: { diamant: 1 } } } }]) err(() => smelting.updateSettings(bad), 'bad_recipe');
  smelting.updateSettings({ recipes: { lingot_fer: smelting.DEFAULTS.recipes.lingot_fer } });
  assert.deepStrictEqual(smelting.settings().recipes, smelting.DEFAULTS.recipes);
  assert.strictEqual(smelting.updateSettings({ maxQty: 10 }).changed, false);
});

test('OFF : lot et stock conservés ; réinitialiser la recette n\'efface que des données de test', () => {
  start(lody, 1);
  const kept = view(lody), before = real(lody);
  setMode('off');
  assert.strictEqual(view(lody), null);
  err(() => collect(lody), 'smelt_off');
  setMode('private');
  assert.deepStrictEqual(view(lody), kept);
  assert.ok(previews.sandboxCounts('smelting', lody).extra > 0);
  previews.resetSandbox('smelting', lody, { confirm: 'smelting' });
  assert.deepStrictEqual([view(lody).job, iron(view(lody))], [null, { lingot_fer: 0, minerai_fer: 0, charbon: 0 }]);
  assert.strictEqual(real(lody), before);
});

test('public : GO obligatoire, inventaire réel, lingot connu mais jamais minable, vendable ni transmutable', () => {
  smelting.giveKit(lody); start(lody, 1);   // lot de TEST laissé en cours
  assert.throws(() => setMode('public'), e => e.code === 'go_required');
  setMode('public', { go: 'GO', note: 'barème validé (test)' });
  assert.strictEqual(view(lody).job, null, 'le lot de test ne devient jamais réel');
  assert.strictEqual(view(other).test, false);
  const saved = db.getUserSave(other).data;
  const r = start(other, 10);
  assert.strictEqual(r.result.readyMs, clock + 150 * MIN, 'aucune accélération en réel');
  assert.deepStrictEqual(inv(other), { charbon: 10, minerai_fer: 20 });
  clock += 150 * MIN;   // stock de 5 plein à 75 min : les 5 suivants attendent la récupération, sans temps accumulé
  assert.deepStrictEqual([view(other).out.total, view(other).job.made, view(other).job.paused], [5, 5, true]);
  collect(other); clock += 75 * MIN; collect(other);
  assert.deepStrictEqual(inv(other), { charbon: 10, lingot_fer: 10, minerai_fer: 20 });
  assert.strictEqual(db.getUserSave(other).data, saved, 'aucune monnaie touchée');
  assert.deepStrictEqual(c().prepare("SELECT kind, item, delta FROM inventory_ledger WHERE user_id = ? AND kind LIKE 'smelt%' ORDER BY id").all(other).map(x => Object.values(x).join(' ')),
    ['smelt minerai_fer -30', 'smelt charbon -10', 'smelted lingot_fer 5', 'smelted lingot_fer 5']);
  assert.strictEqual(monuments.resources().get('lingot_fer').source, 'smelting');
  assert.ok(!monuments.materials().has('lingot_fer'), 'hors minage, runes, bombes, vente et boutique');
  assert.strictEqual(monuments.playerView(other).stock.find(s => s.item === 'lingot_fer').names.fr, 'Lingot de fer');
  const sale = require('../server/materialSale'); sale.init();
  previews.updateSettings('material_sale', { mode: 'public', go: 'GO', note: 'test' });
  err(() => sale.sell(other, { item: 'lingot_fer', qty: 1, unitCents: 1, requestId: rid() }), 'not_sellable');
  assert.strictEqual(inv(other).lingot_fer, 10);
  assert.throws(() => c().prepare("DELETE FROM village_smelts WHERE scope = 'real'").run(), /conservés/);
  setMode('off');
  assert.ok(monuments.resources().has('lingot_fer'), 'fonte fermée : les lingots possédés gardent leur nom');
});

test('indépendance : fonte et amélioration de pioche en même temps, aucune n\'interrompt l\'autre', () => {
  setMode('public', { go: 'GO', note: 'barème validé (test)' });
  const f = village.catalog().find(x => x.kind === 'forge').id;
  village.saveLevels(`${f}.pierre`, { mode: 'on' });
  const u = newUser('double', { stock: { pierre: 500, charbon: 100, minerai_fer: 100 } });
  start(u, 2);
  go(village.forgeUpgrade, u, { track: 'pierre' });
  const work = () => c().prepare('SELECT work_target, work_ends_ms FROM village_tracks WHERE user_id = ?').get(u), w = work();
  assert.strictEqual(w.work_target, 1);
  clock += 30 * MIN; collect(u); start(u, 1);
  assert.deepStrictEqual(work(), w, 'travail de pioche intact');
  clock += 4 * 60 * MIN;
  assert.strictEqual(village.playerView(u).forge.tracks.find(t => t.id === 'pierre').level, 1);
  assert.strictEqual(collect(u).result.qty, 1);
});

test('panel et visuels : vue admin, images présentes, langues complètes', () => {
  const a = smelting.adminView();
  assert.strictEqual(a.stats.find(s => s.output === 'lingot_fer').players, 2);
  assert.ok(a.recent.some(r => r.scope === 'sandbox') && a.recent.some(r => r.scope === 'real'));
  for (const n of Assets.SMELT_FILES) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', Assets.BASE, `${n}-${z}.webp`)), n);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', smelting.INGOT.image)));
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'village.js'), 'utf8');
  for (const k of new Set([...src.matchAll(/tr\('(sm_[a-z_]+)'/g)].map(m => m[1]).concat('e_smelt_busy', 'e_smelt_empty', 'e_smelt_wait'))) assert.strictEqual(src.split(` ${k}: '`).length - 1, 4, `${k} : FR/EN/NL/ES`);
});
