/**
 * #242 — Potion de Force : dégâts fixes ajoutés au total du coup manuel, échéance exacte du serveur, un consommable = un effet, refus Force + Force et
 * Force + Rage sans rien consommer, fabrication dans la file des potions, profondeur requise, budget anti-triche, moteur Rage inchangé, essai isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-force-242-'), 'unit.sqlite');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const rage      = require('../server/rage');
const potions   = require('../server/ragePotionCraft');
const force     = require('../server/forcePotion');
const lab       = require('../server/forceTrial');
const seasons   = require('../server/seasons');
const UI        = require('../public/js/forceTrial');
const Client    = require('../public/js/rage');

const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now, MIN = 60_000;
let clock = Date.parse('2026-12-31T09:00:00Z'), seq = 0;
const RICH = { herbes: 60, viande: 40, baies: 60 };
function player({ mats = RICH, depth = 200, name = `f242_${++seq}`, home = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 5000, coinsCents: 500_000, coinSub: 0, walletV: 2, gems: 9, relicFragments: 5, depth: 30, blockSeed: 987654321, blockSeq: 40,
    block: { name: 'block.pierre', hp: 500, maxHp: 900, reward: 10, depth: 30, seq: 40 }, stats: { rageHits: 0, minedByType: {} } }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  if (depth) c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?)').run(db.getActiveSeason().id, u, depth);
  if (!home) return u;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)"); b.run(u, 'maison', 12, 4, 4); b.run(u, 'alchimie', 16, 2, 2);
  return u;
}
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const start = (u, item = 'force', body = {}) => potions.start(u, { item, requestId: rid(), ...body }), collect = u => potions.collect(u, { requestId: rid() });
const give = (u, item, qty) => rage.adminGrant({ username: db.getUserById(u).username, item, qty });
const fill = u => rage.adminGrant({ username: db.getUserById(u).username, fillGauge: true });
const drink = (u, o = {}) => force.drink(u, { requestId: rid(), ...o }, { nowMs: clock }), own = u => rage.stockOf(u).force ?? 0;
const item = u => village.playerView(u).alchemy.potions.items.find(i => i.id === 'force');
/** Un refus ne change rien : stocks, jauge, effets, sauvegarde. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['potion_stock', 'potion_ledger', 'potion_effects', 'potion_crafts', 'rage_state', 'rage_sessions', 'inventory_stock'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/materialSale').init(); require('../server/gemLedger').init(); village.init(); require('../server/alchemy').init();
  require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init(); force.init(); potions.init(); require('../server/iconStudio').init(); require('../server/creatures').init(); require('../server/creatureExplore').init(); require('../server/crops').init();
  seasons.checkAndRotateSeason();
  for (const k of ['inventory', 'village', 'creatures', 'alchemy', 'rage', 'rage_potions']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #242' });
});
test.after(() => { Date.now = realNow; });

test('ouverture : une seule fois, OFF du panel respecté ; fermée, ni fabrication ni utilisation, stock gardé', () => {
  const u = player(); give(u, 'force', 1); assert.strictEqual(item(u), undefined); refused(u, () => start(u), 'bad_item'); refused(u, () => drink(u), 'preview_off'); assert.strictEqual(rage.playerView(u).force, null);
  assert.deepStrictEqual(force.applyOpening().done, { force_potion: 'public' }); assert.strictEqual(force.applyOpening(), null);
  previews.updateSettings('force_potion', { mode: 'off' }); assert.deepStrictEqual(force.applyOpening({ ...force.OPENING, id: 't-off' }).done, { force_potion: 'inchangé (off)' }); refused(u, () => drink(u), 'preview_off'); assert.strictEqual(own(u), 1);
  previews.updateSettings('force_potion', { mode: 'public', go: 'GO', note: 'test #242' });
  for (const k of ['rage', 'rage_potions']) { previews.updateSettings(k, { mode: 'off' }); refused(u, () => drink(u), 'preview_off'); previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #242' }); }
  assert.strictEqual(item(u).damage, 5);
});

test('fabrication : profondeur atteinte une fois, débit exact, même file et mêmes limites que la Rage, récupération unique', () => {
  const low = player({ depth: 149 }); assert.strictEqual(item(low).locked, true); refused(low, () => start(low), 'potion_depth');
  const u = player({ depth: 150 }); assert.strictEqual(item(u).locked, false);
  const k = rid(); start(u, 'force', { requestId: k }); assert.strictEqual(start(u, 'force', { requestId: k }).duplicate, true);
  assert.deepStrictEqual([stock(u, 'herbes'), stock(u, 'viande'), stock(u, 'baies')], [56, 38, 60]); refused(u, () => start(u, 'rage_1'), 'potion_busy');
  clock += 10 * MIN - 1; refused(u, () => collect(u), 'potion_wait'); clock += 1;
  previews.updateSettings('force_potion', { mode: 'off' }); assert.ok(item(u), 'lot lancé : visible et récupérable après un OFF'); collect(u); assert.strictEqual(own(u), 1); refused(u, () => collect(u), 'potion_empty');
  previews.updateSettings('force_potion', { mode: 'public', go: 'GO', note: 'test #242' });
  start(u, 'force', { qty: 3 }); clock += 30 * MIN; collect(u); refused(u, () => start(u, 'force', { qty: 2 }), 'potion_full'); start(u, 'rage_1', { qty: 2 }); clock += 20 * MIN; collect(u); refused(u, () => start(u, 'force'), 'potion_daily');
  assert.deepStrictEqual([own(u), rage.stockOf(u).rage_1], [4, 2]);
});

test('effet : 30 s exactes, débit unique, second appareil, rejeu, jamais de cumul ni de prolongation', () => {
  const u = player(); refused(u, () => drink(u), 'no_potion'); give(u, 'force', 3); refused(u, () => drink(u, { requestId: 'x' }), 'bad_request_id');
  const k = rid(), r = drink(u, { requestId: k }), end = clock + 30_000; assert.deepStrictEqual([r.active, r.owned], [{ damage: 5, startedMs: clock, endsMs: end }, 2]);
  assert.deepStrictEqual([drink(u, { requestId: k }).duplicate, own(u)], [true, 2]); refused(u, () => drink(u), 'force_active');
  assert.deepStrictEqual(rage.playerView(u).force.active, r.active, 'autre appareil ou F5 : même échéance');
  clock = end - 1; assert.ok(force.active(u, clock)); refused(u, () => drink(u), 'force_active'); clock = end; assert.strictEqual(force.active(u, clock), null); assert.strictEqual(rage.playerView(u).force.active, null);
  assert.deepStrictEqual([drink(u, { requestId: k }).duplicate, own(u)], [true, 2], 'un vieux renvoi ne relance rien'); assert.strictEqual(force.active(u, clock), null);
  err(() => force.drink(u, { requestId: rid() }, { nowMs: clock, mayWrite: () => false }), 'not_controller');
  assert.throws(() => c().prepare('UPDATE potion_effects SET ends_ms = ends_ms + 9999').run(), /ajout seul/);
  drink(u); potions.updateSettings({ force: { damage: 3 } }); assert.strictEqual(force.active(u, clock).value, 5, 'effet lancé : valeurs figées'); potions.updateSettings({ force: { damage: 5 } });
});

test('Force et Rage : refus dans les deux sens, jauge et potions gardées ; la Rage reste la même ensuite', () => {
  const u = player(); give(u, 'force', 2); give(u, 'rage_1', 2); fill(u); const act = (source, it) => rage.activate(u, { source, item: it, requestId: rid() }, { nowMs: clock }), gauge = () => rage.playerView(u).gauge;
  drink(u); refused(u, () => act('gauge'), 'force_active'); refused(u, () => act('potion', 'rage_1'), 'force_active'); assert.strictEqual(gauge(), rage.settings().threshold);
  clock += 30_000; const g = act('gauge'); assert.strictEqual(g.active.endsMs - g.active.startedMs, 30_000); refused(u, () => drink(u), 'rage_active'); clock += 30_000;
  const p = act('potion', 'rage_1'); assert.deepStrictEqual([p.active.endsMs - p.active.startedMs, p.active.ranked], [45_000, true]); refused(u, () => drink(u), 'rage_active'); clock += 45_000; drink(u); assert.strictEqual(own(u), 0);
  assert.throws(() => rage.activate(u, { source: 'potion', item: 'force', requestId: rid() }, { nowMs: clock }), /inconnue/, 'une Force ne lance jamais de Rage');
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM rage_breaks WHERE user_id = ?').get(u).n, 0);
});

test('vérification anti-bot en cours : refus sans consommation', () => {
  const pvp = require('../server/pvpDuels'), old = [pvp.antibotHold, pvp.roundInPlay], u = player(); give(u, 'force', 1);
  try { pvp.antibotHold = () => 'challenge'; refused(u, () => drink(u), 'antibot_hold'); pvp.antibotHold = () => null; pvp.roundInPlay = () => ({}); refused(u, () => drink(u), 'pvp_busy'); } finally { [pvp.antibotHold, pvp.roundInPlay] = old; }
});

test('budget anti-triche : X de plus par coup seulement autour de l\'effet ; profondeur honnête acceptée, mêmes clics refusés sans potion', () => {
  const a = player({ depth: 0 }), b = player({ depth: 0 }); give(a, 'force', 1); drink(a); const t0 = clock;
  assert.deepStrictEqual([force.extraDamage(a, t0, t0 + 10_000), force.extraDamage(b, t0, t0 + 10_000)], [5, 0]);
  assert.strictEqual(force.extraDamage(a, t0 + 30_000 + force.LATE_MS - 1, t0 + 200_000), 5); assert.strictEqual(force.extraDamage(a, t0 + 30_000 + force.LATE_MS, t0 + 200_000), 0); assert.strictEqual(force.extraDamage(a, t0 - 60_000, t0 - 1), 0);
  const cfg = { depth_validation_enabled: 'true', depth_max_cps: '20', damage_budget_mode: 'enforce', exact_hp_mode: 'off', max_effective_cps: '8' }, season = db.getActiveSeason().id;
  const run = (u, clicks) => { seasons.validateDepth(u, season, { maxDepth: 500, manualClicks: 0, autoBlocks: 0 }, { ...cfg, depth_validation_enabled: 'false' }, 'x', t0); return seasons.validateDepth(u, season, { maxDepth: 700, manualClicks: clicks, autoBlocks: 0 }, cfg, 'x', t0 + 20_000).acceptedDepth; };
  const da = run(a, 160), dn = run(b, 160); assert.ok(da > dn && dn > 500, `${da} > ${dn}`); assert.ok((da - 500) / (dn - 500) < 1.35, `${da} / ${dn} : borne serrée`);
});

test('client : ajout fixe après le calcul normal, coup émoussé et Auto-Dig exclus, échéance exacte', async () => {
  const main = read('public/js/main.js'), hit = main.slice(main.indexOf('function onBlockHit'), main.indexOf('function _isMixedManual')), auto = main.slice(main.indexOf('function autoDigTick'), main.indexOf('// ── Événements ─'));
  assert.match(hit, /const usual = MicroBonus\.clickDamage\([^\n]*\n\s*const force = _forceBonus\(\), full = GameState\.normAmount\(usual \+ force\);/); assert.match(hit, /PickaxeCharges\.hit\(full,/);
  assert.doesNotMatch(auto, /orce/); assert.match(read('public/js/pickaxeCharges.js'), /if \(!this\.isFull\(now\)\) return \{ damage: 1, full: false/);
  for (const f of ['bombs.js', 'chestKeys.js', 'runes.js']) assert.doesNotMatch(read(`public/js/${f}`), /forceBonus/);
  // Vrai module du jeu, sans page : horloge et réponse du serveur simulées
  const t = clock; Client.setDeps({ api: async () => ({ ok: true, status: 200, data: { serverNow: t, threshold: 400, gauge: 0, potions: [], force: { item: 'force', owned: 0, damage: 5, secs: 30, active: { damage: 5, startedMs: t, endsMs: t + 30_000 } } } }) });
  global.document = { getElementById: () => null }; try { await Client.load(); assert.deepStrictEqual([Client.forceBonus(), Client.forceSecs()], [5, 30]); clock = t + 29_999; assert.strictEqual(Client.forceBonus(), 5); clock = t + 30_000; assert.deepStrictEqual([Client.forceBonus(), Client.forceSecs()], [0, 0]); Client.reset(); assert.strictEqual(Client.forceBonus(), 0); } finally { delete global.document; }
});

test('aucun effet sur les œufs, le classement ni les récompenses : aucun de ces moteurs ne lit la Force', () => {
  const users = fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js') && /forcePotion'\)|potion_effects/.test(read(`server/${f}`))).sort();
  assert.deepStrictEqual(users, ['dexterityPotion.js', 'forcePotion.js', 'forceTrial.js', 'index.js', 'rage.js', 'ragePotionCraft.js', 'rageRoutes.js', 'seasons.js']);
  assert.strictEqual(read('server/seasons.js').split('forcePotion').length - 1, 1, 'budget de dégâts seulement');
});

test('panel : bornes, décimales, historique, recette jamais payante', () => {
  for (const f of [{ damage: 0 }, { damage: 21 }, { damage: 1.234 }, { damage: true }, { secs: 4 }, { secs: 30.5 }, { minDepth: -1 }, { autre: 1 }]) err(() => potions.updateSettings({ force: f }), 'bad_setting');
  err(() => potions.updateSettings({ recipes: { force: { materials: { pierre: 2 } } } }), 'bad_material');
  const v = potions.settings().version; assert.deepStrictEqual(potions.updateSettings({ force: { damage: 3.5, secs: 20, minDepth: 0 } }).changes.force_effect.to, { damage: 3.5, secs: 20, minDepth: 0 }); assert.strictEqual(potions.settings().version, v + 1);
  const u = player({ depth: 0 }); assert.deepStrictEqual([item(u).locked, item(u).damage, item(u).secs], [false, 3.5, 20]); potions.updateSettings({ force: potions.DEFAULTS.force });
  assert.deepStrictEqual(potions.adminView().potions.map(p => p.id), ['rage_1', 'rage_2', 'rage_3', 'force', 'dexterity']);
});

test('essai rapide : isolé pour tous, avant / pendant / après, vraie durée, refus sans perte', () => {
  let now = clock; lab._setNow(() => now);
  const lody = player({ name: 'lody' }), std = player(), novice = player({ mats: {}, depth: 0, home: false }), view = u => lab.view(u), run = (k, u) => lab.run(k, u, { requestId: rid() });
  err(() => view(std), 'preview_off'); assert.deepStrictEqual(lab.applyOpening().done, { force_trial: 'test' }); assert.strictEqual(lab.applyOpening(), null); err(() => previews.updateSettings('force_trial', { mode: 'public', go: 'GO', note: 'x' }), 'public_locked');
  const print = () => JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'force_trial'" : ''}`).all()])), before = print();
  for (const u of [lody, std, novice]) {
    const t0 = now; let v = view(u); assert.deepStrictEqual([v.mode, v.step, v.potions, v.brew.recipe.materials, UI.damage(v, 0)], ['test', 'start', 1, { herbes: 4, viande: 2 }, 23]);
    err(() => run('drink', u), 'stale'); run('brew', u); err(() => run('collect', u), 'wait'); now = view(u).job.endsAt; run('collect', u); assert.strictEqual(view(u).potions, 2); err(() => run('rage', u), 'stale');
    run('drink', u); v = view(u); assert.deepStrictEqual([v.step, v.potions, v.effect.endsAt - v.effect.startedAt, UI.damage(v, 1), UI.damage(v, 0)], ['active', 1, 30_000, 28, 23]);
    for (const k of ['drink', 'rage']) err(() => run(k, u), 'force_active'); assert.deepStrictEqual(view(u).potions, 1);
    now = v.effect.endsAt - 1; assert.strictEqual(view(u).step, 'active'); now += 1; assert.strictEqual(view(u).step, 'done'); err(() => run('drink', u), 'stale'); assert.ok(now - t0 < 60_000); run('reset', u); assert.strictEqual(view(u).step, 'start');
  }
  assert.strictEqual(print(), before); assert.deepStrictEqual([Math.ceil(lab.BLOCK_HP / lab.PICKAXE), Math.ceil(lab.BLOCK_HP / (lab.PICKAXE + 5))], [7, 5]); lab._setNow(null);
});

test('textes en quatre langues, image, modules chargés', () => {
  const T = UI._test.TXT, keys = Object.keys(T.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const l of ['en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(T[l][k]), marks(T.fr[k]), `${l}.${k}`); }
  const R = read('public/js/rage.js'), V = read('public/js/village.js');
  for (const k of ['f_line', 'f_blunt', 'f_drink', 'info_force', 'e_force_active', 'e_rage_active', 'e_blunt']) assert.strictEqual(R.split(` ${k}: '`).length - 1, 4, k);
  for (const k of ['po_eff_force', 'po_depth', 'e_potion_depth']) assert.strictEqual(V.split(` ${k}: '`).length - 1, 4, k);
  for (const s of [128, 256]) assert.ok(fs.statSync(path.join(ROOT, `public/assets/rage/force-${s}.webp`)).size > 2000);
  assert.match(read('public/index.html'), /js\/quickTrial\.js[^]*js\/forceTrial\.js[^]*js\/trialHub\.js/);
});
