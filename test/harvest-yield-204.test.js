/**
 * #204 — Rendement RÉEL de la Forge (server/harvestYield.js, server/harvest.js) : ouverture, paiement et travaux, dixièmes exacts par bloc manuel validé,
 * cumul avec les monuments, potions de Rage exclues, sources et classement intacts, saison, OFF du panel, écran.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-12T11:00:00Z') });   // #234 : jour fixe
process.env.DB_FILE = path.join(makeTmpDir('dig-harvest-yield-204-'), 'unit.sqlite');
global.VillageGrid = require('../public/js/villageGrid.js');
const VUI = require('../public/js/village.js')._test, MUI = require('../public/js/monuments.js');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const parts     = require('../server/monumentParts');
const village   = require('../server/village');
const rage      = require('../server/rage');
const discovery = require('../server/discovery');
const H         = require('../server/harvest');
const R         = require('../server/harvestYield');
const trial     = require('../server/forgeYield');
const audit     = require('../scripts/beta-flags-audit');

const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const HOUR = 3_600_000, ROOT = path.join(__dirname, '..');
let clock = Date.now(), seq = 0;
const stock = u => monuments.stockOf('real', u);
const have = (u, id = 'pierre') => [stock(u)[id] ?? 0, H.restOf(u)[id] ?? 0];
const coins = u => JSON.parse(db.getUserSave(u).data).coinsCents / 100;
const mat = (u, id = 'pierre') => village.playerView(u).yields.materials.find(m => m.id === id);
const start = (u, id = 'pierre', body = {}, opts) => R.upgrade(u, { material: id, level: mat(u, id).level + 1, version: R.settings().version, requestId: rid(), ...body }, opts);
const finish = u => { clock = c().prepare('SELECT MAX(work_ends_ms) e FROM village_yields WHERE user_id = ?').get(u).e; };
const setLevel = (u, id, level) => c().prepare('INSERT INTO village_yields (user_id, material, level) VALUES (?, ?, ?) ON CONFLICT(user_id, material) DO UPDATE SET level = excluded.level').run(u, id, level);

function user({ forge = 1, items = { charbon: 200, lingot_fer: 40, affinite_pierre: 10, affinite_gres: 10, affinite_granite: 10 }, money = 10_000_000 } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`y204_${++seq}`, 'x').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: money, coinsCents: money * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  for (const [t, x, w, l] of [['maison', 12, 4, 1], ...(forge ? [['forge', 16, 3, forge]] : [])]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, 12, ?, ?, ?)").run(u, t, x, w, w, l);
  for (const [id, q] of Object.entries(items)) monuments.adjustStock('real', u, id, q, { kind: 'admin', ref: 'seed' });
  return u;
}
/** Sauvegarde : `valid` blocs validés par le serveur, `claim` déclarés à la main par le navigateur, `manual` blocs manuels validés. */
const hand = {};
function mine(u, id, n, { claim = n, manual = n, season = db.getActiveSeason().id } = {}) {
  const s = hand[u] ??= {}; s[id] = (s[id] ?? 0) + claim;
  const add = (k, v) => c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value').run(u, k, v);
  add(`blocks:${id}`, n); add('manual_blocks', manual);
  return H.processSave(u, { seasonId: season, manualByType: { ...s } });
}
let brk = 0;
const potion = (u, id, source = 'potion', natural = 1) => c().prepare(`INSERT INTO rage_breaks (user_id, session_id, source, ranked, block_id, seed, seq, depth, hp_left, min_hp, exact_hp, season_id, hold_ms, request_id, natural)
  VALUES (?, 1, ?, 1, ?, 'g', ?, 10, 5, 5, 5, ?, 3000, ?, ?)`).run(u, source, id, ++brk, db.getActiveSeason().id, rid(), natural);
const tables = () => c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
const print = () => Object.fromEntries(tables().map(n => [n, JSON.stringify(c().prepare(`SELECT * FROM "${n}"`).all())]));
const changed = (a, b) => Object.keys(b).filter(k => a[k] !== b[k]).sort();

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); rage.init(); R.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'monuments', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 204' });
  c().prepare("UPDATE village_catalog SET status = 'active', levels_mode = 'on' WHERE id = 'forge'").run();
  c().prepare("UPDATE village_settings SET forge_tiers_mode = 'on'").run();
  R._setNow(() => clock); village._setNow(() => clock); trial._setNow(() => clock);
});
test.after(() => { for (const m of [R, village, trial]) m._setNow(null); });

test('ouverture : fermé par défaut, publique une fois pour tous ; un OFF du panel n\'est jamais rejoué', () => {
  const u = user(); assert.strictEqual(village.playerView(u).yields, null); err(() => R.upgrade(u, { material: 'pierre', requestId: rid() }), 'preview_off');
  assert.deepStrictEqual(R.applyOpening().done, { harvest_yield: 'public' }); assert.strictEqual(R.applyOpening(), null);
  assert.ok(village.playerView(u).yields); assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:harvest_yield').status, 'EN LIGNE — BÊTA RÉELLE (tous)');
  previews.updateSettings('harvest_yield', { mode: 'off' }); assert.strictEqual(R.applyOpening({ ...R.OPENING, id: 'essai' }).done.harvest_yield, 'inchangé (off)');
  previews.updateSettings('harvest_yield', { mode: 'public', go: 'GO', note: 'test 204' });
  const f = discovery.FEATURES.find(x => x.key === 'forge_yield'); assert.deepStrictEqual([f.gate(u), f.gate(user({ forge: 0 }))], [true, false]);
});

test('barème validé : coûts, durées, trois matériaux, matériau visé jamais demandé aux niveaux 1 et 2 ; l\'essai lit le même', () => {
  const s = R.settings();
  assert.deepStrictEqual(s.levels.map(l => [l.coins, l.durationSec / 3600]), [[25_000, 1], [75_000, 3], [200_000, 8], [500_000, 16], [1_200_000, 24]]);
  assert.deepStrictEqual([1, 2, 3, 4, 5].map(l => R.recipeOf('gres', l).materials), [{ charbon: 5 }, { lingot_fer: 1 }, { lingot_fer: 1, affinite_gres: 1 }, { lingot_fer: 2, affinite_gres: 1 }, { lingot_fer: 3, affinite_gres: 2 }]);
  assert.deepStrictEqual(R.MATERIALS.map(m => m.id), ['pierre', 'gres', 'granite']);
  for (let l = 1; l <= 5; l++) assert.deepStrictEqual(trial.recipeOf('pierre', l), { coins: R.recipeOf('pierre', l).coins, materials: R.recipeOf('pierre', l).materials });
  const rows = structuredClone(s.rows); rows[0].charbon = 90; rows[0].minutes = 30;
  const u = user(); start(u); const paid = clock + HOUR;
  assert.strictEqual(R.updateSettings({ levels: rows }).changed, true); assert.strictEqual(R.updateSettings({ levels: rows }).changed, false);
  assert.deepStrictEqual([R.settings().version, trial.VERSION, mat(user()).next.recipe.materials.charbon, mat(u).work.endsAt], [2, 2, 90, paid], 'travail déjà payé : inchangé');
  err(() => start(user(), 'pierre', { version: 1 }), 'recipe_changed');
  for (const bad of [undefined, rows.slice(1), rows.map(r => ({ ...r, coins: -1 })), rows.map(r => ({ ...r, minutes: 1.5 })), rows.map(r => ({ ...r, stones: null }))]) err(() => R.updateSettings({ levels: bad }), 'bad_setting');
  R.updateSettings({ levels: R.DEFAULT_LEVELS });
});

test('amélioration : un seul débit entier, refus sans débit, échéance exacte, hors ligne, une seule fois', () => {
  const u = user(), k = rid(), before = coins(u), t0 = clock;
  const a = start(u, 'pierre', { requestId: k }), b = R.upgrade(u, { material: 'pierre', level: 1, version: R.settings().version, requestId: k });
  assert.deepStrictEqual([a.duplicate, b.duplicate, coins(u), stock(u).charbon], [false, true, before - 25_000, 195]);
  err(() => start(u, 'gres'), 'forge_busy'); assert.strictEqual(coins(u), before - 25_000);
  clock = t0 + HOUR - 1; assert.deepStrictEqual([mat(u).level, H.totalsOf(u).pierre], [0, undefined], '1 ms avant : rien');
  clock = t0 + HOUR; assert.strictEqual(H.totalsOf(u).pierre, 10, 'à l\'heure, sans rouvrir la Forge'); assert.strictEqual(mat(u).level, 1); assert.strictEqual(R.settle(u), 0);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND kind = 'yield_done'").get(u).n, 1);
  err(() => start(u, 'pierre', { level: 1 }), 'recipe_changed'); err(() => start(u, 'pierre', { level: 5 }), 'recipe_changed');
  for (let l = 2; l <= 5; l++) { start(u); finish(u); assert.strictEqual(mat(u).level, l); }
  assert.deepStrictEqual([mat(u).next, mat(u).bonus, coins(u), stock(u).affinite_pierre, stock(u).lingot_fer], [null, 50, before - 2_000_000, 6, 33]); err(() => R.upgrade(u, { material: 'pierre', level: 6, version: R.settings().version, requestId: rid() }), 'max_level');
  assert.deepStrictEqual(village.forgeBonuses(u), [], 'aucun dégât : la Puissance est à part'); assert.strictEqual(village.forgeOwnedMax(u), 0);
});

test('refus : sans Forge, granite sans Forge niveau 2, ressources, pièces, autre appareil, matériau inconnu', () => {
  err(() => start(user({ forge: 0 })), 'forge_required'); const u = user(); err(() => start(u, 'granite'), 'forge_tier'); assert.strictEqual(start(user({ forge: 2 }), 'granite').result.material, 'granite');
  const poor = user({ items: { charbon: 4 } }), broke = user({ money: 24_999 });
  for (const x of [poor, broke]) { const s = [coins(x), stock(x).charbon]; err(() => start(x), 'missing'); assert.deepStrictEqual([coins(x), stock(x).charbon, mat(x).work], [...s, null]); }
  err(() => start(u, 'pierre', {}, { mayWrite: () => false }), 'not_controller');
  for (const m of ['charbon', 'diamant', '__proto__', null, 3]) err(() => R.upgrade(u, { material: m, level: 1, version: 1, requestId: rid() }), 'bad_material');
});

test('indépendant de la Puissance : les deux travaux tournent ensemble', () => {
  const u = user({ items: { charbon: 200, minerai_fer: 100, lingot_fer: 9, affinite_pierre: 9, pierre: 900 } });
  village.forgeUpgrade(u, { track: 'pierre', requestId: rid() }); start(u); const v = village.playerView(u);
  assert.ok(v.forge.tracks.find(t => t.id === 'pierre').work && v.yields.busy === 'pierre');
});

test('récolte : dix blocs au niveau 1 donnent 1 de plus que la base, au niveau 5 cinq de plus ; matériau visé seulement', () => {
  const u = user(); setLevel(u, 'pierre', 1); mine(u, 'pierre', 30); assert.deepStrictEqual(have(u), [0, 0], 'blocs passés : jamais rattrapés');
  for (let i = 0; i < 9; i++) mine(u, 'pierre', 1);
  assert.deepStrictEqual(have(u), [0, 90]); err(() => monuments.adjustStock('real', u, 'pierre', -1, { kind: 'village', ref: 'x' }), 'insufficient_stock'); assert.deepStrictEqual(have(u), [0, 90]);
  mine(u, 'pierre', 1); assert.deepStrictEqual(have(u), [1, 0]);
  mine(u, 'pierre', 3); monuments.adjustStock('real', u, 'pierre', -1, { kind: 'village', ref: 'x' }); assert.deepStrictEqual(have(u), [0, 30], '1,3 − 1 = 0,3');
  mine(u, 'gres', 10); assert.deepStrictEqual(have(u, 'gres'), [0, 0]);
  const v = user(); setLevel(v, 'gres', 5); mine(v, 'gres', 0); mine(v, 'gres', 10); assert.deepStrictEqual(have(v, 'gres'), [5, 0]);
  assert.deepStrictEqual(c().prepare("SELECT DISTINCT ref FROM inventory_ledger WHERE user_id = ? AND kind = 'mined_bonus'").all(v), [{ ref: 'forge' }]);
});

test('avec le vrai suivi de l\'inventaire : dix pierres à la main = 11', () => {
  const u = user(); setLevel(u, 'pierre', 1); monuments.processSave(u); mine(u, 'pierre', 0); monuments.processSave(u);
  const s = hand[u]; s.pierre += 10;
  c().prepare("UPDATE badge_player_stats SET value = value + 10 WHERE user_id = ? AND stat IN ('blocks:pierre', 'manual_blocks')").run(u);
  monuments.processSave(u); H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: { ...s } }); assert.deepStrictEqual(have(u), [11, 0]);
  H.processSave(u, { seasonId: db.getActiveSeason().id, manualByType: { ...s } }); monuments.processSave(u); assert.deepStrictEqual(have(u), [11, 0], 'même sauvegarde renvoyée : rien');
});

test('cumul avec un monument : additionné, un seul crédit au centième', () => {
  const u = user(); setLevel(u, 'pierre', 1);
  const m = monuments.saveMonument(null, { slug: 'y204', names: { fr: 'Essai' }, startsAt: '2027-01-01T00:00:00Z', endsAt: '2027-02-01T00:00:00Z', parts: { item: 'pierre', total: 4, budget: 100, dailyMax: 1, windowDays: 30, tiers: parts.DEFAULT_TIERS } });
  c().prepare('INSERT INTO monument_rewards (monument_id, user_id, parts, total, budget, item, cents) VALUES (?, ?, 1, 100, 100, ?, 1)').run(m.id, u, 'pierre');
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, 12, 16, 2, 2)").run(u, parts.typeOf(m.id));
  assert.strictEqual(H.totalsOf(u).pierre, 11); mine(u, 'pierre', 0); mine(u, 'pierre', 100); assert.deepStrictEqual(have(u), [11, 0]);
  potion(u, 'pierre'); mine(u, 'pierre', 1); assert.deepStrictEqual(have(u), [11, 1], 'potion : le monument compte, pas la Forge');
});

test('potions de Rage exclues d\'après le journal du serveur ; Rage naturelle comptée ; bloc validé plus tard', () => {
  const u = user(); setLevel(u, 'pierre', 5); potion(u, 'pierre'); mine(u, 'pierre', 0);   // destruction antérieure au suivi : ignorée
  mine(u, 'pierre', 1); assert.deepStrictEqual(have(u), [0, 50]);
  potion(u, 'pierre', 'gauge'); mine(u, 'pierre', 1); assert.deepStrictEqual(have(u), [1, 0], 'Rage naturelle : comme à la main');
  potion(u, 'pierre'); potion(u, 'pierre'); mine(u, 'pierre', 3); assert.deepStrictEqual(have(u), [1, 50], 'trois blocs dont deux sous potion');
  potion(u, 'pierre'); mine(u, 'pierre', 0, { claim: 1 }); mine(u, 'pierre', 1, { claim: 0 }); assert.deepStrictEqual(have(u), [1, 50], 'bloc de potion validé à la sauvegarde suivante : toujours exclu');
  potion(u, 'gres'); potion(u, 'pierre', 'potion', 0); mine(u, 'pierre', 1); assert.deepStrictEqual(have(u), [2, 0], 'autre matériau, bloc de rune : sans effet ici');
});

test('Auto-Dig seul et fausses déclarations : rien ; nouvelle saison : dixièmes et niveau gardés', () => {
  const u = user(); setLevel(u, 'pierre', 1); mine(u, 'pierre', 0);
  mine(u, 'pierre', 50, { claim: 0, manual: 0 }); mine(u, 'pierre', 0, { claim: 5000 }); assert.deepStrictEqual(have(u), [0, 0]);
  const v = user(); setLevel(v, 'pierre', 1); mine(v, 'pierre', 0); mine(v, 'pierre', 7); assert.deepStrictEqual(have(v), [0, 70]);
  const old = db.getActiveSeason().id;
  c().prepare("UPDATE seasons SET status = 'archived' WHERE id = ?").run(old);
  const cols = c().prepare('PRAGMA table_info(seasons)').all().map(x => x.name).filter(x => x !== 'id'), row = c().prepare('SELECT * FROM seasons WHERE id = ?').get(old);
  for (const k of cols) if (/number|slug|key|name/.test(k) && row[k] != null) row[k] = typeof row[k] === 'number' ? row[k] + 1 : `${row[k]}b`;
  row.status = 'active'; const next = Number(c().prepare(`INSERT INTO seasons (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map(k => row[k])).lastInsertRowid);
  assert.strictEqual(db.getActiveSeason().id, next); hand[v] = {};
  assert.strictEqual(H.processSave(v, { seasonId: old, manualByType: { pierre: 999 } }), null); mine(v, 'pierre', 3); assert.deepStrictEqual([have(v), mat(v).level], [[1, 0], 1]);
});

test('OFF du panel : plus de bonus ni de travaux ; niveaux, travail en cours et dixièmes gardés, rien de rattrapé', () => {
  const u = user(); setLevel(u, 'pierre', 1); mine(u, 'pierre', 0); mine(u, 'pierre', 4); start(u, 'gres'); previews.updateSettings('harvest_yield', { mode: 'off' });
  mine(u, 'pierre', 5); assert.deepStrictEqual([have(u), village.playerView(u).yields, H.totalsOf(u)], [[0, 40], null, {}]); err(() => R.upgrade(u, { material: 'pierre', requestId: rid() }), 'preview_off');
  finish(u); previews.updateSettings('harvest_yield', { mode: 'public', go: 'GO', note: 'test 204' }); assert.deepStrictEqual([mat(u).level, mat(u, 'gres').level], [1, 1]); mine(u, 'pierre', 6); assert.deepStrictEqual(have(u), [1, 0]);
});

test('étanchéité : une récolte n\'écrit que le stock ; l\'essai n\'écrit rien de réel', () => {
  const u = user(); setLevel(u, 'pierre', 5); mine(u, 'pierre', 0); let a = print(); mine(u, 'pierre', 10);
  assert.deepStrictEqual(changed(a, print()), ['badge_player_stats', 'harvest_cursors', 'inventory_fractions', 'inventory_ledger', 'inventory_stock'], 'badge_player_stats : écrit par le test');
  trial.applyTrialOpening(); a = print(); trial.upgrade(u, { material: 'pierre', level: 1, version: trial.VERSION, requestId: rid() }); clock += 6000;
  trial.mine(u, { material: 'pierre', block: 1, count: 10, requestId: rid() }); assert.deepStrictEqual(trial.playerView(u).stock.pierre, { qty: 11, rest: 0 }); assert.deepStrictEqual(changed(a, print()), ['preview_sandbox_state']);
});

test('écran : textes en quatre langues, dixièmes sans zéro superflu, porte et fiche du bloc branchées', () => {
  const keys = Object.keys(VUI.TXT.fr).filter(k => k.startsWith('fy_')); assert.ok(keys.length >= 12);
  for (const l of ['en', 'nl', 'es']) for (const k of keys) { assert.ok(VUI.TXT[l][k], `${l}.${k}`); assert.deepStrictEqual(VUI.TXT[l][k].match(/\{\w+\}/g) ?? [], VUI.TXT.fr[k].match(/\{\w+\}/g) ?? [], `${l}.${k}`); }
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(read('public/js/discover.js'), /forge_yield: \{ path: \['nav:village', 'vil:yield'\]/); assert.match(read('server/index.js'), /harvest = req\.session\.userId \? require\('\.\/harvest'\)\.totalsOf/);
  assert.match(read('public/js/hudSheets.js'), /blk\.harvest/); assert.strictEqual(read('public/js/i18n.js').match(/\bharvest: "[^"]*\{n\}/g).length, 4); assert.ok(MUI);
  assert.match(read('public/admin/index.html'), /yield-admin\.js/);
});
