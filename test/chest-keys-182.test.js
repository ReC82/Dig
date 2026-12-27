/**
 * #182 — Atelier d'artisanat et clés des coffres de la mine : accès, atelier de recette non débité, fabrication (débit unique, temps serveur,
 * hors ligne, un lot, plafond, rejeu, deux appareils), ouverture (bon coffre seulement, simulée en recette, réelle une fois), refus sans débit
 * (autre bloc, rune, festif, duel, anti-bot, page sans la main), exclusion Rage / bombe, aucun bloc manuel, crédit de profondeur unique, même
 * tirage que le coffre cassé, réglages versionnés, OFF, réinitialisation, décision unique, langues et visuels.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-keys-182-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const smelting     = require('../server/smelting');
const seasons      = require('../server/seasons');
const pvp          = require('../server/pvpDuels');
const bombs        = require('../server/bombs');
const rage         = require('../server/rage');
const keys         = require('../server/chestKeys');
const Assets       = require('../public/js/villageAssets');

const PUB = path.join(__dirname, '..', 'public');
const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN, SEED = 123456;
const GO = { go: 'GO', note: 'test #182' };
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-26T10:00:00Z');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const start = (uid, item = 'cle_commun', qty = 1, body = {}, opts) => go(keys.start, uid, { item, qty, ...body }, opts);
const collect = (uid, body, opts) => go(keys.collect, uid, body, opts);
const use = (uid, item, body = {}, opts) => go(keys.use, uid, { item, seq: 40, depth: 30, ...body }, opts);
const view = uid => village.playerView(uid).chestKeys;
const owned = uid => Object.fromEntries(view(uid).items.map(i => [i.id, i.owned]));
const setMode = (mode, x = {}) => previews.updateSettings('chest_keys', { mode, ...x });
const inv = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const real = uid => JSON.stringify([inv(uid), db.getUserSave(uid)?.data]);
/** Bloc courant de la dernière sauvegarde. */
function block(uid, name, x = {}) {
  const d = JSON.parse(db.getUserSave(uid).data);
  d.depth = x.depth ?? 30; d.blockSeed = SEED; d.blockSeq = x.seq ?? 40;
  d.block = { name: `block.${name}`, hp: 500, maxHp: 500, reward: 0, depth: 30, seq: 40, ...x };
  db.upsertUserSave(uid, JSON.stringify(d));
}
/** Un refus ne modifie ni stock, ni clé, ni lot, ni journal. */
function refused(uid, fn, code) {
  const tables = ['chest_key_stock', 'chest_key_ledger', 'chest_key_crafts', 'chest_key_uses', 'preview_sandbox_stock'];
  const pic = () => JSON.stringify([real(uid), ...tables.map(t => c().prepare(`SELECT * FROM ${t}`).all())]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const shop = uid => village.playerView(uid).buildings.find(b => b.type === 'artisanat');
const up = uid => go(village.upgrade, uid, { buildingId: shop(uid).id });
/** Clés réelles ou de test déjà en stock (raccourci de préparation, par le vrai chemin de fabrication). */
function craft(uid, item, qty = 1) { start(uid, item, qty); clock += DAY; collect(uid); }

let lody, other;
function newUser(name, { workshop = true } = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0), ('real', ?, 4, 3, 1)").run(id, id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4);
  if (workshop) b.run(id, 'artisanat', 16, 2, 2);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  for (const [it, q] of Object.entries({ lingot_fer: 40, pierre: 100, granite: 100, minerai_or: 40, minerai_fer: 40 })) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); smelting.init(); bombs.init(); rage.init(); keys.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', ...GO });
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  lody = newUser('lody', { workshop: false }); other = newUser('voisin', { workshop: false });
  block(lody, 'vieille_caisse');
});
test.after(() => village._setNow(null));

test('une clé par coffre réel de la mine : identifiants et raretés du catalogue publié', () => {
  const chests = [...blockCatalog.originTypes()].filter(t => t.category === 'coffre').map(t => [t.id, t.rarity]);
  assert.deepStrictEqual([...keys.ITEMS].map(i => [i.blockId, i.rarity]).sort(), chests.sort());
});

test('fermé par défaut : ni atelier au catalogue, ni action, ni ouverture', () => {
  assert.strictEqual(view(lody), null);
  assert.strictEqual(village.playerView(lody).catalog.find(x => x.id === 'artisanat')?.status ?? 'hidden', 'hidden');
  for (const fn of [keys.start, keys.collect]) err(() => go(fn, lody, { item: 'cle_commun', qty: 1 }), 'keys_off');
  err(() => use(lody, 'cle_commun'), 'keys_off'); err(() => keys.playerView(lody), 'keys_off');
});

test('décision : recette privée avec kit, une seule fois, jamais rejouée après un OFF', () => {
  smelting.applyOwnerDecisions();
  const before = view(lody);
  assert.strictEqual(before, null);
  assert.strictEqual(keys.applyOwnerDecisions()[0].done.chest_keys, 'private');
  assert.deepStrictEqual(view(lody).stock, { lingot_fer: 12, pierre: 30, granite: 30, minerai_or: 10, bois: 10, planche_bois: 0 });
  assert.strictEqual(smelting.stockOf('sandbox', lody).lingot_fer, 12, 'lingots partagés avec la fonte de recette (#181)');
  setMode('off');
  assert.deepStrictEqual(keys.applyOwnerDecisions(), []);
  assert.strictEqual(previews.settings('chest_keys').mode, 'off');
  setMode('private');
  assert.strictEqual(view(other), null, 'autre joueur : rien');
  assert.strictEqual(village.playerView(other).catalog.some(x => x.id === 'artisanat' && x.status !== 'hidden'), false);
  err(() => keys.giveKit(other), 'not_listed');
});

test('construction en recette : atelier de test, rien débité ; nécessaire pour fabriquer', () => {
  refused(lody, () => start(lody), 'craft_required');
  const before = real(lody);
  go(village.build, lody, { type: 'artisanat', x: 16, y: 12 });
  assert.strictEqual(real(lody), before);
  assert.strictEqual(c().prepare("SELECT state FROM village_buildings WHERE type = 'artisanat'").get().state, 'test');
});

test('niveaux en recette : une clé par niveau, refus sans débit, amélioration gratuite et accélérée', () => {
  const locks = () => view(lody).items.map(i => [i.id, i.needLevel, i.locked]);
  assert.deepStrictEqual(locks(), [['cle_commun', 1, false], ['cle_rare', 2, true], ['cle_epique', 3, true]]);
  refused(lody, () => start(lody, 'cle_rare'), 'key_locked'); refused(lody, () => start(lody, 'cle_epique'), 'key_locked');
  const before = real(lody);
  assert.strictEqual(up(lody).result.work.endsAt, clock + 60 * SEC, '1 h ÷ 60');
  refused(lody, () => start(lody, 'cle_rare'), 'key_locked');   // travaux en cours : pas encore ouverte
  clock += MIN;
  assert.deepStrictEqual([view(lody).level, view(lody).items[1].locked, view(lody).items[2].locked], [2, false, true]);
  up(lody); clock += 3 * MIN;
  assert.strictEqual(view(lody).items.some(i => i.locked), false);
  assert.strictEqual(real(lody), before);
});

test('fabrication : débit unique de tous les ingrédients, durée × quantité, rejeu, un lot à la fois, rien de réel', () => {
  const before = real(lody), requestId = rid(), rev = village.playerView(lody).rev;
  const r = start(lody, 'cle_rare', 2, { requestId, expectRev: rev, version: view(lody).version });
  assert.strictEqual(r.result.readyMs, clock + 2 * 15 * SEC, '15 min ÷ 60 par clé');
  assert.deepStrictEqual(view(lody).stock, { lingot_fer: 8, pierre: 30, granite: 20, minerai_or: 10, bois: 10, planche_bois: 0 });
  assert.strictEqual(start(lody, 'cle_rare', 2, { requestId, expectRev: rev }).duplicate, true);
  assert.deepStrictEqual(view(lody).stock, { lingot_fer: 8, pierre: 30, granite: 20, minerai_or: 10, bois: 10, planche_bois: 0 });
  refused(lody, () => start(lody, 'cle_commun', 1, { expectRev: rev }), 'stale');
  refused(lody, () => start(lody), 'key_busy');
  refused(lody, () => collect(lody), 'key_wait');
  clock += 30 * DAY;   // jeu fermé, changement de saison : le lot attend
  refused(lody, () => collect(lody, {}, { mayWrite: () => false }), 'not_controller');
  const id = view(lody).job.id, req2 = rid();
  assert.strictEqual(collect(lody, { craftId: id, requestId: req2 }).result.owned, 2);
  assert.strictEqual(collect(lody, { craftId: id, requestId: req2 }).duplicate, true);
  refused(lody, () => collect(lody, { craftId: id }), 'key_empty');
  assert.deepStrictEqual(owned(lody), { cle_commun: 0, cle_rare: 2, cle_epique: 0 });
  assert.strictEqual(real(lody), before);
});

test('refus sans débit : quantité, clé, version, stock, plafond de clés', () => {
  for (const q of [0, -1, 1.5, 6, '2', null]) refused(lody, () => start(lody, 'cle_commun', q), 'bad_qty');
  refused(lody, () => start(lody, 'cle_or'), 'bad_item');
  refused(lody, () => start(lody, 'cle_commun', 1, { version: 99 }), 'recipe_changed');
  refused(lody, () => start(lody, 'cle_epique', 5), 'missing');
  keys.updateSettings({ maxOwned: 3 });
  refused(lody, () => start(lody, 'cle_rare', 2), 'key_full');
  keys.updateSettings({ maxOwned: 10 });
});

test('recette : ouverture simulée — clé de test débitée, coffre et partie intacts, aucun crédit de profondeur', () => {
  block(lody, 'coffre_bois');
  const before = real(lody), requestId = rid();
  const r = use(lody, 'cle_rare', { requestId });
  assert.deepStrictEqual([r.sandbox, r.owned, r.use.blockId], [true, 1, 'coffre_bois']);
  assert.strictEqual(use(lody, 'cle_rare', { requestId }).duplicate, true);
  assert.strictEqual(owned(lody).cle_rare, 1);
  assert.strictEqual(real(lody), before);
  assert.strictEqual(keys.opened(lody, SEED, 40), false);
  assert.strictEqual(keys.playerView(lody).pending, null);
  assert.strictEqual(use(lody, 'cle_rare').owned, 0, 'même coffre rejouable en recette');
  refused(lody, () => use(lody, 'cle_rare'), 'no_key');
});

test('OFF conserve tout ; réinitialiser n\'efface que la recette, atelier de test compris', () => {
  keys.giveKit(lody); start(lody);
  const kept = view(lody), before = real(lody);
  setMode('off'); err(() => collect(lody), 'keys_off'); setMode('private');
  assert.deepStrictEqual(view(lody), kept);
  previews.resetSandbox('chest_keys', lody, { confirm: 'chest_keys' });
  assert.strictEqual(view(lody).job, null);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM village_buildings WHERE type = 'artisanat'").get().n, 0);
  assert.strictEqual(real(lody), before);
});

test('public : GO obligatoire, atelier payé, ingrédients réels, atelier de test sans valeur', () => {
  go(village.build, lody, { type: 'artisanat', x: 16, y: 12 });   // atelier de TEST laissé en place
  assert.throws(() => setMode('public'), e => e.code === 'go_required');
  setMode('public', GO);
  err(() => start(lody), 'craft_required');
  const coins = () => JSON.parse(db.getUserSave(other).data).coinsCents, b = coins();
  go(village.build, other, { type: 'artisanat', x: 16, y: 12 });
  assert.strictEqual(b - coins(), 800_000);
  assert.deepStrictEqual(inv(other), { granite: 80, lingot_fer: 40, minerai_fer: 30, minerai_or: 40, pierre: 70 });
  // Niveaux réels : payés une fois, la fabrication en cours et les clés acquises continuent pendant les travaux
  refused(other, () => start(other, 'cle_epique'), 'key_locked');
  start(other, 'cle_commun', 1);
  const b1 = coins(), requestId = rid(), pay = () => village.upgrade(other, { buildingId: shop(other).id, requestId });
  pay(); assert.strictEqual(pay().duplicate, true);
  assert.strictEqual(b1 - coins(), 4_000_000);
  assert.deepStrictEqual(inv(other), { granite: 60, lingot_fer: 39, minerai_fer: 20, minerai_or: 40, pierre: 65 });
  clock += 60 * MIN - 1; assert.strictEqual(shop(other).level, 1);
  assert.strictEqual(collect(other).result.owned, 1);
  clock += 1; assert.strictEqual(shop(other).level, 2);
  refused(other, () => start(other, 'cle_epique'), 'key_locked');
  up(other); clock += 180 * MIN;
  assert.deepStrictEqual([shop(other).level, shop(other).next, b1 - coins()], [3, null, 16_000_000]);
  assert.deepStrictEqual(inv(other), { granite: 30, lingot_fer: 39, minerai_fer: 5, minerai_or: 35, pierre: 65 });
  const r = start(other, 'cle_epique', 2);
  assert.strictEqual(r.result.readyMs, clock + 60 * MIN, 'aucune accélération en réel');
  assert.deepStrictEqual(inv(other), { granite: 30, lingot_fer: 33, minerai_fer: 5, minerai_or: 31, pierre: 65 });
  clock += DAY; collect(other);
  craft(other, 'cle_commun', 4); craft(other, 'cle_rare', 2);
  assert.deepStrictEqual(owned(other), { cle_commun: 5, cle_rare: 2, cle_epique: 2 });
});

test('ouverture réelle : seulement SON coffre ; tout autre bloc est refusé sans débit', () => {
  const chest = { cle_commun: 'vieille_caisse', cle_rare: 'coffre_bois', cle_epique: 'coffre_fer' };
  for (const k of Object.keys(chest)) for (const b of [...Object.values(chest).filter(x => x !== chest[k]), 'pierre', 'diamant']) {
    block(other, b); refused(other, () => use(other, k), 'incompatible');
  }
  block(other, 'vieille_caisse', { nature: 'block.pierre', runeId: 7 }); refused(other, () => use(other, 'cle_commun'), 'incompatible');
  block(other, 'vieille_caisse', { festiveId: 3 }); refused(other, () => use(other, 'cle_commun'), 'incompatible');
  block(other, 'vieille_caisse');
  refused(other, () => use(other, 'cle_commun', { seq: 41 }), 'block_mismatch');
  refused(other, () => use(other, 'cle_commun', { depth: 31 }), 'block_mismatch');
  for (const bad of [{ seq: '40' }, { depth: 0 }, { seq: undefined }]) refused(other, () => use(other, 'cle_commun', bad), 'bad_block');
  refused(other, () => use(other, 'cle_commun', { requestId: 'x' }), 'bad_request_id');
  refused(other, () => use(other, 'cle_commun', {}, { mayWrite: () => false }), 'not_controller');
  for (const [fn, code] of [['antibotHold', 'antibot_hold'], ['roundInPlay', 'pvp_busy']]) {
    const orig = pvp[fn]; pvp[fn] = () => ({ id: 1 });
    try { refused(other, () => use(other, 'cle_commun'), code); } finally { pvp[fn] = orig; }
  }
});

test('ouverture réelle : une fois par coffre, rejeu sans débit, reprise après F5', () => {
  block(other, 'vieille_caisse');
  const requestId = rid(), before = real(other);
  assert.strictEqual(use(other, 'cle_commun', { requestId }).owned, 4);
  assert.strictEqual(use(other, 'cle_commun', { requestId }).duplicate, true);
  refused(other, () => use(other, 'cle_commun'), 'already_opened');
  refused(other, () => use(other, 'cle_rare', { requestId }), 'request_reused');
  assert.strictEqual(real(other), before, 'le serveur ne crédite aucun butin lui-même');
  assert.strictEqual(keys.playerView(other).pending.seq, 40, 'coffre payé, pas encore ouvert par le client');
  block(other, 'pierre', { seq: 41, depth: 31 });
  assert.strictEqual(keys.playerView(other).pending, null);
  assert.throws(() => c().prepare("DELETE FROM chest_key_uses WHERE scope = 'real'").run(), /conservées/);
  assert.throws(() => c().prepare('UPDATE chest_key_ledger SET delta = 5').run(), /ajout seul/);
});

test('Rage et bombes : un même coffre n\'est jamais ouvert deux fois', () => {
  previews.updateSettings('rage', { mode: 'public', ...GO });
  const T = Date.now();
  block(other, 'coffre_fer', { seq: 60 });
  c().prepare(`INSERT INTO rage_sessions (user_id, source, started_ms, ends_ms, ranked_until_ms, vip, request_id) VALUES (?, 'gauge', ?, ?, ?, 0, 'session182')`).run(other, T, T + 30_000, T + 30_000);
  rage.holdStart(other, { seq: 60, depth: 30 }, { nowMs: T });   // maintien commencé, puis clé
  use(other, 'cle_epique', { seq: 60 });
  err(() => rage.breakBlock(other, { seq: 60, depth: 30, requestId: rid() }, { nowMs: T + 4000 }), 'already_broken');
  block(other, 'coffre_fer', { seq: 61 });
  rage.holdStart(other, { seq: 61, depth: 30 }, { nowMs: T + 5000 });
  rage.breakBlock(other, { seq: 61, depth: 30, requestId: rid() }, { nowMs: T + 9000 });
  refused(other, () => use(other, 'cle_epique', { seq: 61 }), 'already_opened');
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM rage_state WHERE user_id = ? AND gauge > 0').get(other).n, 0, 'jauge de Rage intacte');
});

test('classement : le coffre crédite son mètre une seule fois et jamais un bloc manuel', () => {
  const season = db.getActiveSeason();
  const u = newUser('classement');
  const cfg = { depth_validation_enabled: 'true', depth_max_cps: '20', damage_budget_mode: 'enforce', exact_hp_mode: 'off' }, t = Date.now();
  db.upsertDepthTracking(u, { season_id: season.id, ref_clicks: 1000, ref_auto: 0, hand_tokens: 0, auto_tokens: 0, accepted_depth: 30,
    last_gap: 0, updated_ms: t, dmg_depth: 30, dmg_credit: 0, dmg_ref_clicks: 1000, dmg_gap: 0, xhp_state: null });
  const v = depth => seasons.validateDepth(u, season.id, { maxDepth: depth, manualClicks: 1000, autoBlocks: 0 }, cfg, 'classement', t).acceptedDepth;
  assert.strictEqual(v(31), 30, 'sans clé : aucun clic, le mètre n\'est pas retenu');
  craft(u, 'cle_commun', 1);
  block(u, 'vieille_caisse'); use(u, 'cle_commun');
  assert.deepStrictEqual(keys.depthCredit(u, season.id, 30), { meters: 0, minHp: 0, exactHp: 0 }, 'pas avant d\'avoir dépassé le coffre');
  assert.deepStrictEqual(keys.depthCredit(u, season.id + 1, 99), { meters: 0, minHp: 0, exactHp: 0 }, 'autre saison');
  assert.strictEqual(v(31), 31, 'le mètre du coffre est accepté sans aucun clic');
  assert.ok(c().prepare('SELECT applied_ms FROM chest_key_uses WHERE user_id = ?').get(u).applied_ms > 0);
  assert.strictEqual(keys.depthCredit(u, season.id, 99).meters, 0, 'une seule fois');
  assert.strictEqual(rage.rankCredit(u, season.id), 0, 'aucune allocation de bloc manuel');
});

test('client : même tirage qu\'en cassant le coffre ; ouverture jamais marquée manuelle', () => {
  const G = { coins: 0, relicFragments: 0, stats: { totalCoinsEarned: 0 }, relicBonuses: { relicFragmentBonus: 1 }, addCoins(n) { this.coins += n; }, setCoinBoost(...a) { this.boost = a; } };
  const ctx = vm.createContext({ GameState: G, t: k => k });
  vm.runInContext(`${fs.readFileSync(path.join(PUB, 'js/chests.js'), 'utf8')};this.Chests = Chests;`, ctx);
  const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const seen = new Set();
  for (const r of ['commun', 'rare', 'epique']) for (let s = 1; s < 60; s++) {
    const before = JSON.stringify(G), rolled = ctx.Chests.roll(r, rng(s * 7919));
    assert.strictEqual(JSON.stringify(G), before, 'simulation : rien crédité');
    assert.deepStrictEqual(ctx.Chests.open(r, rng(s * 7919)), rolled);
    seen.add(rolled.type);
  }
  assert.deepStrictEqual([...seen].sort(), ['boost', 'coins', 'relics']);
  assert.ok(G.coins > 0 && G.coins === G.stats.totalCoinsEarned && G.relicFragments > 0 && G.boost);
  const main = fs.readFileSync(path.join(PUB, 'js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('function _keyDestroy()'), main.indexOf('function _keyResume()'));
  assert.ok(/handleBlockDestroyed\([^{]*\);/.test(fn) && !/isManual|handFinal|noteHit/.test(fn));
  const write = new RegExp(/const _PLAY_WRITE_RE = \/(.*)\/;/.exec(main)[1]);
  for (const u of ['/api/chest-keys/use', '/api/village/keys/start', '/api/village/keys/collect']) assert.ok(write.test(u), `${u} : signé par la page qui a la main (#150)`);
});

test('réglages : versionnés, validés, sans effet sur le lot en cours ; pause = récupération possible', () => {
  start(other, 'cle_commun', 1);
  const job = view(other).job, v = view(other).version;
  assert.strictEqual(keys.updateSettings({ recipes: { cle_commun: { minutes: 9, enabled: false, materials: { lingot_fer: 2 } } } }).changed, true);
  assert.strictEqual(view(other).version, v + 1);
  assert.deepStrictEqual(view(other).job, job);
  clock += DAY; collect(other);
  refused(other, () => start(other, 'cle_commun'), 'recipe_off');
  for (const bad of [{ maxQty: 0 }, { maxOwned: null }, { speed: 'x' }, { recipes: { cle_rare: { minutes: 0 } } }, { recipes: { cle_rare: { enabled: 1 } } }, { recipes: { cle_rare: { materials: { granite: 0 } } } }]) err(() => keys.updateSettings(bad), 'bad_setting');
  err(() => keys.updateSettings({ recipes: { cle_or: {} } }), 'bad_item');
  err(() => keys.updateSettings({ recipes: { cle_rare: { materials: { diamant: 1 } } } }), 'bad_recipe');
  // Niveaux réglables ; un niveau acquis ouvre toujours ce qu'il ouvrait, un lot lancé se récupère même si sa clé se reverrouille
  const table = village.levels('artisanat'), rows = table.map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects }));
  err(() => village.saveLevels('artisanat', { levels: rows.map((r, i) => ({ ...r, effects: { tier: 3 - i } })) }), 'bad_levels');
  start(other, 'cle_epique', 1); clock += DAY;
  village.saveLevels('artisanat', { levels: rows.map(r => ({ ...r, effects: { tier: Math.min(r.level, 2) } })) });
  assert.deepStrictEqual([view(other).items[2].needLevel, view(other).items[2].locked], [null, true]);
  collect(other); refused(other, () => start(other, 'cle_epique'), 'key_locked');
  village.saveLevels('artisanat', { levels: rows });
  const a = keys.adminView();
  assert.ok(a.recent.length && a.uses.some(u => u.scope === 'real') && a.stats.some(s => s.kind === 'use'));
});

test('visuels et langues', () => {
  for (const n of ['crafting-1', ...Assets.KEY_FILES]) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(PUB, Assets.BASE, `${n}-${z}.webp`)), n);
  for (const i of keys.ITEMS) { assert.ok(fs.existsSync(path.join(PUB, i.image))); assert.deepStrictEqual(Object.keys(i.names).sort(), ['en', 'es', 'fr', 'nl']); }
  const src = fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8');
  for (const k of new Set([...src.matchAll(/tr\('(ky_[a-z_]+)'/g)].map(m => m[1]).concat('e_key_busy', 'e_key_empty', 'e_key_wait', 'e_key_full', 'e_key_locked', 'e_craft_required'))) assert.strictEqual(src.split(` ${k}: '`).length - 1, 4, `${k} : FR/EN/NL/ES`);
  const { TXT } = require('../public/js/chestKeys');
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(TXT[l]), Object.keys(TXT.fr), l);
});
