/**
 * #275 — Potion de Dextérité : 30 s de coups sans usure de la réserve, échéance exacte du serveur, refus sans consommation (autre potion, Rage, réserve vide),
 * recharge naturelle intacte, contrôle serveur des coups gratuits déclarés, fabrication dans la file des potions, essai isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-dex-275-'), 'unit.sqlite');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const rage      = require('../server/rage');
const potions   = require('../server/ragePotionCraft');
const force     = require('../server/forcePotion');
const dex       = require('../server/dexterityPotion');
const lab       = require('../server/dexterityTrial');
const pk        = require('../server/pickaxeCharges');
const seasons   = require('../server/seasons');
const UI        = require('../public/js/dexterityTrial');
const Client    = require('../public/js/rage');

const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now, MIN = 60_000, ON = { mode: 'public', go: 'GO', note: 'test #275' };
let clock = Date.parse('2026-12-31T09:00:00Z'), seq = 0;
const RICH = { herbes: 60, insectes: 40, viande: 40, baies: 60 };
const save = (u, pickaxe) => db.upsertUserSave(u, JSON.stringify({ coins: 5000, coinsCents: 500_000, coinSub: 0, walletV: 2, gems: 9, relicFragments: 5, depth: 30, blockSeed: 987654321, blockSeq: 40,
  block: { name: 'block.pierre', hp: 500, maxHp: 900, reward: 10, depth: 30, seq: 40 }, stats: { rageHits: 0, minedByType: {} }, ...(pickaxe ? { pickaxe } : {}) }));
function player({ mats = RICH, name = `d275_${++seq}`, home = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  save(u);
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  if (!home) return u;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)"); b.run(u, 'maison', 12, 4, 4); b.run(u, 'alchimie', 16, 2, 2);
  return u;
}
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const start = (u, item = 'dexterity', body = {}) => potions.start(u, { item, requestId: rid(), ...body }), collect = u => potions.collect(u, { requestId: rid() });
const give = (u, item, qty) => rage.adminGrant({ username: db.getUserById(u).username, item, qty });
const fill = u => rage.adminGrant({ username: db.getUserById(u).username, fillGauge: true });
const drink = (u, o = {}) => dex.drink(u, { requestId: rid(), ...o }, { nowMs: clock }), own = u => rage.stockOf(u).dexterity ?? 0;
const item = u => village.playerView(u).alchemy.potions.items.find(i => i.id === 'dexterity');
/** Sauvegarde observée : réserve et compteurs déclarés par le jeu. */
const observe = (u, p) => pk.observeSave(u, { depth: 30, pickaxe: { charges: 1000, fullHits: 0, refilled: 0, capLevel: 0, speedLevel: 0, ...p } }, { nowMs: clock }).anomalies;
/** Un refus ne change rien : stocks, jauge, effets, réserve, sauvegarde. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['potion_stock', 'potion_ledger', 'potion_effects', 'potion_crafts', 'rage_state', 'rage_sessions', 'inventory_stock', 'pickaxe_charge_state'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/materialSale').init(); require('../server/gemLedger').init(); village.init(); require('../server/alchemy').init();
  require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init(); force.init(); potions.init(); pk.init(); require('../server/iconStudio').init(); require('../server/creatures').init(); require('../server/creatureExplore').init(); require('../server/crops').init();
  seasons.checkAndRotateSeason();
  pk.saveSettings({ mode: 'on', capacity: 5000, regenSeconds: 10, resumeThreshold: 0 });
  for (const k of ['inventory', 'village', 'creatures', 'alchemy', 'rage', 'rage_potions', 'force_potion']) previews.updateSettings(k, ON);
});
test.after(() => { Date.now = realNow; });

test('ouverture : une seule fois, OFF du panel respecté ; fermée, ni fabrication ni utilisation, stock et lot gardés', () => {
  const u = player(); give(u, 'dexterity', 1); assert.strictEqual(item(u), undefined); refused(u, () => start(u), 'bad_item'); refused(u, () => drink(u), 'preview_off'); assert.strictEqual(rage.playerView(u).dexterity, null);
  assert.deepStrictEqual(dex.applyOpening().done, { dexterity_potion: 'public' }); assert.strictEqual(dex.applyOpening(), null);
  previews.updateSettings('dexterity_potion', { mode: 'off' }); assert.deepStrictEqual(dex.applyOpening({ ...dex.OPENING, id: 't-off' }).done, { dexterity_potion: 'inchangé (off)' }); refused(u, () => drink(u), 'preview_off'); assert.strictEqual(own(u), 1);
  previews.updateSettings('dexterity_potion', ON); start(u); previews.updateSettings('dexterity_potion', { mode: 'off' }); clock += 10 * MIN; assert.ok(item(u), 'lot lancé : visible'); collect(u); assert.strictEqual(own(u), 2);
  previews.updateSettings('dexterity_potion', ON); assert.strictEqual(item(u).secs, 30);
});

test('fabrication : débit exact, rejeu, même file et mêmes limites que les autres potions', () => {
  const u = player(), k = rid(); start(u, 'dexterity', { requestId: k }); assert.strictEqual(start(u, 'dexterity', { requestId: k }).duplicate, true);
  assert.deepStrictEqual([stock(u, 'herbes'), stock(u, 'insectes'), stock(u, 'viande')], [57, 38, 40]); refused(u, () => start(u, 'force'), 'potion_busy');
  clock += 10 * MIN - 1; refused(u, () => collect(u), 'potion_wait'); clock += 1; collect(u); refused(u, () => collect(u), 'potion_empty');
  start(u, 'dexterity', { qty: 3 }); clock += 30 * MIN; collect(u); refused(u, () => start(u, 'dexterity', { qty: 2 }), 'potion_full'); start(u, 'rage_1', { qty: 2 }); clock += 20 * MIN; collect(u); refused(u, () => start(u), 'potion_daily');
  assert.strictEqual(own(u), 4);
});

test('effet : 30 s exactes, débit unique, second appareil, rejeu, jamais de cumul ni de prolongation', () => {
  const u = player(); refused(u, () => drink(u), 'no_potion'); give(u, 'dexterity', 3); refused(u, () => drink(u, { requestId: 'x' }), 'bad_request_id');
  const k = rid(), r = drink(u, { requestId: k }), end = clock + 30_000; assert.deepStrictEqual([r.active, r.owned], [{ startedMs: clock, endsMs: end }, 2]);
  assert.deepStrictEqual([drink(u, { requestId: k }).duplicate, own(u)], [true, 2]); refused(u, () => drink(u), 'dex_active'); give(u, 'force', 1);
  err(() => force.drink(u, { requestId: k }, { nowMs: clock }), 'request_reused');
  assert.deepStrictEqual(rage.playerView(u).dexterity.active, r.active, 'autre appareil ou F5 : même échéance');
  clock = end - 1; assert.ok(dex.active(u, clock)); clock = end; assert.strictEqual(dex.active(u, clock), null); assert.strictEqual(rage.playerView(u).dexterity.active, null);
  assert.deepStrictEqual([drink(u, { requestId: k }).duplicate, own(u), dex.active(u, clock)], [true, 2, null], 'un vieux renvoi ne relance rien');
  err(() => dex.drink(u, { requestId: rid() }, { nowMs: clock, mayWrite: () => false }), 'not_controller');
  drink(u); potions.updateSettings({ dexterity: { secs: 10 } }); assert.strictEqual(dex.active(u, clock).ends_ms, clock + 30_000, 'effet lancé : durée figée'); potions.updateSettings({ dexterity: { secs: 30 } });
});

test('une potion à la fois : Force, Dextérité et Rage se refusent dans tous les sens, rien de perdu ; aucun bonus de dégâts', () => {
  const u = player(); give(u, 'force', 2); give(u, 'dexterity', 2); give(u, 'rage_1', 1); fill(u);
  const act = (source, it) => rage.activate(u, { source, item: it, requestId: rid() }, { nowMs: clock }), strong = () => force.drink(u, { requestId: rid() }, { nowMs: clock });
  drink(u); assert.deepStrictEqual([force.active(u, clock), force.extraDamage(u, clock, clock + 1000), rage.playerView(u).force.active], [null, 0, null], 'la Dextérité n\'est pas une Force');
  refused(u, strong, 'dex_active'); refused(u, () => act('gauge'), 'dex_active'); refused(u, () => act('potion', 'rage_1'), 'dex_active');
  clock += 30_000; strong(); assert.strictEqual(dex.active(u, clock), null); refused(u, () => drink(u), 'force_active'); clock += 30_000;
  act('gauge'); refused(u, () => drink(u), 'rage_active'); clock += 30_000; drink(u); assert.strictEqual(own(u), 0);
  assert.throws(() => rage.activate(u, { source: 'potion', item: 'dexterity', requestId: rid() }, { nowMs: clock }), /inconnue/);
});

test('réserve vide : refus sans débit ; une frappe rechargée suffit ; pioche sans usure : refus', () => {
  const u = player(); give(u, 'dexterity', 3); observe(u, { charges: 0.4, fullHits: 10 }); refused(u, () => drink(u), 'blunt');
  clock += 5_999; refused(u, () => drink(u), 'blunt'); clock += 1; assert.ok(Math.abs(pk.reserveOf(u, clock).charges - 1) < 1e-9); drink(u); assert.ok(pk.reserveOf(u, clock).charges < 1.001, 'aucune recharge offerte'); clock += 30_000;
  const w = player(); give(w, 'dexterity', 1); observe(w, { charges: 100 }); save(w, { charges: 100, depleted: true }); pk.saveSettings({ resumeThreshold: 0.1 }); refused(w, () => drink(w), 'blunt'); pk.saveSettings({ resumeThreshold: 0 }); drink(w);
  pk.saveSettings({ mode: 'off' }); refused(u, () => drink(u), 'no_reserve'); pk.saveSettings({ mode: 'on' });
  const pvp = require('../server/pvpDuels'), old = [pvp.antibotHold, pvp.roundInPlay];
  try { pvp.antibotHold = () => 'challenge'; refused(u, () => drink(u), 'antibot_hold'); pvp.antibotHold = () => null; pvp.roundInPlay = () => ({}); refused(u, () => drink(u), 'pvp_busy'); } finally { [pvp.antibotHold, pvp.roundInPlay] = old; }
});

test('contrôle serveur : coups gratuits admis pendant l\'effet seulement, bornés par la cadence ; sans potion, signalés et comptés', () => {
  const cps = parseFloat(db.getAdminConfig()?.max_effective_cps) || 10, u = player(); give(u, 'dexterity', 1); clock += 60_000; observe(u, {}); drink(u);
  clock += 20_000; assert.deepStrictEqual(observe(u, { charges: 1002, fullHits: 100, freeHits: 100 }), [], 'pendant : réserve intacte, recharge comprise');
  clock += 20_000; assert.deepStrictEqual(observe(u, { charges: 954, fullHits: 200, freeHits: 150 }), [], 'fin de l\'effet puis coups normaux');
  clock += 60_000; assert.deepStrictEqual(observe(u, { charges: 954, fullHits: 300, freeHits: 250 }).sort(), ['fast_regen', 'free_hits'], 'hors effet : coups normaux non payés');
  assert.strictEqual(dex.freeHitsMax(u, clock, clock + 1000, cps), 0);
  const v = player(); clock += 60_000; observe(v, {}); clock += 30_000; assert.deepStrictEqual(observe(v, { charges: 1000, fullHits: 100, freeHits: 100 }).sort(), ['fast_regen', 'free_hits'], 'jamais bu');
  const w = player(); give(w, 'dexterity', 1); observe(w, {}); drink(w); const max = dex.freeHitsMax(w, clock, clock + 90_000, cps); assert.strictEqual(max, Math.ceil(31 * cps));
  clock += 90_000; assert.ok(observe(w, { charges: 1000, fullHits: max + 200, freeHits: max + 200 }).includes('free_hits'), 'au-delà de la cadence possible');
});

test('client : aucune charge, dégâts identiques, recharge naturelle, pioche économe et jauge de Rage laissées ; pioche vide toujours émoussée', async () => {
  const vm = require('vm'), G = { pickaxe: { charges: 3, at: 1, depleted: false, capLevel: 0, speedLevel: 0, fullHits: 0, saved: 0, saveCarry: 0.5 } }, ctx = vm.createContext({ GameState: G, Date, MicroBonus: require('../public/js/microBonus') });
  const P = vm.runInContext(`${read('public/js/pickaxeCharges.js')};PickaxeCharges`, ctx); P.applyConfig({ enabled: true, capacity: 10, regenSeconds: 10, capacityMult: [1], speedMult: [1], resumeThreshold: 0 }, 1);
  for (let i = 0; i < 20; i++) assert.deepStrictEqual({ ...P.hit(7, 1, 50, true) }, { damage: 7, full: true, emptied: false, saved: false, free: true });
  assert.deepStrictEqual([G.pickaxe.charges, G.pickaxe.fullHits, G.pickaxe.freeHits, G.pickaxe.saveCarry, G.pickaxe.saved], [3, 20, 20, 0.5, 0]);
  P.hit(7, 10_001, 0, true); assert.strictEqual(G.pickaxe.charges, 4, 'recharge pendant l\'effet'); P.hit(7, 10_001, 0, false); assert.deepStrictEqual([G.pickaxe.charges, G.pickaxe.freeHits], [3, 21], 'après : consommation normale');
  G.pickaxe.charges = 0; G.pickaxe.depleted = true; assert.deepStrictEqual({ ...P.hit(7, 10_001, 0, true) }, { damage: 1, full: false, emptied: false, saved: false }); assert.strictEqual(G.pickaxe.freeHits, 21);
  const main = read('public/js/main.js'), auto = main.slice(main.indexOf('function autoDigTick'), main.indexOf('// ── Événements ─'));
  assert.match(main, /PickaxeCharges\.hit\(full, Date\.now\(\), savePct, _freeHits\(\)\)/); assert.doesNotMatch(auto, /_freeHits|dexOn/); assert.match(read('public/js/save.js'), /freeHits: int\(p\.freeHits\)/);
  // Vrai module du jeu, sans page : échéance exacte, jauge de Rage sans les coups gratuits (règle #166)
  const t = clock; Client.setDeps({ api: async () => ({ ok: true, status: 200, data: { serverNow: t, threshold: 400, gauge: 0, potions: [], force: null, dexterity: { item: 'dexterity', owned: 0, secs: 30, active: { startedMs: t, endsMs: t + 30_000 } } } }) });
  global.document = { getElementById: () => null }; global.GameState = { stats: { rageHits: 0 } };
  try {
    await Client.load(); assert.deepStrictEqual([Client.dexOn(), Client.forceBonus()], [true, 0]); Client.noteHit({ full: true, free: true }, false); assert.strictEqual(global.GameState.stats.rageHits, 0); Client.noteHit({ full: true, free: false }, false); assert.strictEqual(global.GameState.stats.rageHits, 1);
    clock = t + 29_999; assert.strictEqual(Client.dexOn(), true); clock = t + 30_000; assert.strictEqual(Client.dexOn(), false); Client.reset();
  } finally { delete global.document; delete global.GameState; }
});

test('aucun effet sur les œufs, le classement ni les récompenses : ces moteurs ne lisent pas la Dextérité', () => {
  const users = fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js') && /dexterityPotion'\)/.test(read(`server/${f}`))).sort();
  assert.deepStrictEqual(users, ['dexterityTrial.js', 'index.js', 'pickaxeCharges.js', 'rage.js', 'ragePotionCraft.js', 'rageRoutes.js']);
});

test('panel : bornes, historique, recette jamais payante, autres potions intactes', () => {
  for (const f of [{ secs: 4 }, { secs: 301 }, { secs: 30.5 }, { secs: true }, { damage: 5 }]) err(() => potions.updateSettings({ dexterity: f }), 'bad_setting');
  err(() => potions.updateSettings({ recipes: { dexterity: { materials: { pierre: 2 } } } }), 'bad_material'); err(() => potions.updateSettings({ recipes: { dexterity: { materials: { graine_ble: 1 } } } }), 'bad_material');
  const b = potions.settings(); assert.deepStrictEqual(potions.updateSettings({ dexterity: { secs: 20 } }).changes, { dexterity_effect: { from: { secs: 30 }, to: { secs: 20 } } }); assert.deepStrictEqual([potions.settings().version, potions.settings().force], [b.version + 1, b.force]);
  assert.strictEqual(item(player()).secs, 20); potions.updateSettings({ dexterity: { secs: 30 } }); assert.strictEqual(potions.adminView().feature.dexterity, 'public');
});

test('essai rapide : isolé pour tous, réserve avant / pendant / après, vraie durée, refus sans perte', () => {
  let now = clock; lab._setNow(() => now);
  const lody = player({ name: 'lody' }), std = player(), novice = player({ mats: {}, home: false }), view = u => lab.view(u), run = (k, u, b = {}) => lab.run(k, u, { requestId: rid(), ...b });
  err(() => view(std), 'preview_off'); assert.deepStrictEqual(lab.applyOpening().done, { dexterity_trial: 'test' }); assert.strictEqual(lab.applyOpening(), null); err(() => previews.updateSettings('dexterity_trial', ON), 'public_locked');
  const print = () => JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'dexterity_trial'" : ''}`).all()])), before = print();
  for (const u of [lody, std, novice]) {
    const t0 = now; let v = view(u); assert.deepStrictEqual([v.mode, v.step, v.potions, v.brew.recipe.materials, v.reserve, v.regenSec], ['test', 'start', 1, { herbes: 3, insectes: 2 }, 20, 10]);
    err(() => run('drink', u, { reserve: 20 }), 'stale'); run('brew', u); err(() => run('collect', u), 'wait'); now = view(u).job.endsAt; run('collect', u); err(() => run('rage', u), 'stale');
    for (const reserve of [0, undefined, 'x']) err(() => run('drink', u, { reserve }), 'blunt'); assert.strictEqual(view(u).potions, 2, 'réserve vide : potion gardée');
    run('drink', u, { reserve: 5 }); v = view(u); assert.deepStrictEqual([v.step, v.potions, v.effect.endsAt - v.effect.startedAt], ['active', 1, 30_000]);
    for (const k of ['drink', 'rage']) err(() => run(k, u, { reserve: 5 }), 'dex_active'); assert.strictEqual(view(u).potions, 1);
    now = v.effect.endsAt - 1; assert.strictEqual(view(u).step, 'active'); now += 1; assert.strictEqual(view(u).step, 'done'); assert.ok(now - t0 < 60_000); run('reset', u); assert.strictEqual(view(u).step, 'start');
  }
  assert.strictEqual(print(), before);
  // Frappes de l'essai : mêmes règles que la vraie pioche
  const d = view(std), T = UI._test, s = T.fresh(d); s.at = 0; for (let i = 0; i < 8; i++) T.strike(s, d, 'before', 0); assert.deepStrictEqual([s.res, s.used.before], [12, 8]);
  for (let i = 0; i < 30; i++) T.strike(s, d, 'during', 0); assert.deepStrictEqual([s.res, s.used.during, s.hits.during], [12, 0, 30]); T.strike(s, d, 'during', 10_000); assert.strictEqual(s.res, 13);
  for (let i = 0; i < 13; i++) assert.ok(T.strike(s, d, 'after', 10_000)); assert.strictEqual(T.strike(s, d, 'after', 10_000), false); assert.deepStrictEqual([s.res, s.used.after, s.hits.after], [0, 13, 14]); lab._setNow(null);
});

test('textes en quatre langues, image, modules chargés, cinq potions', () => {
  const T = UI._test.TXT, keys = Object.keys(T.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const l of ['en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(T[l][k]), marks(T.fr[k]), `${l}.${k}`); }
  const R = read('public/js/rage.js'), V = read('public/js/village.js');
  for (const k of ['d_line', 'd_started', 'd_ended', 'd_name', 'd_short', 'info_dexterity', 'e_dex_active', 'e_no_reserve']) assert.strictEqual(R.split(` ${k}: '`).length - 1, 4, k);
  assert.strictEqual(V.split(' po_eff_dex: \'').length - 1, 4); assert.strictEqual(V.split('DigRage').length > 1, true);
  for (const s of [128, 256]) assert.ok(fs.statSync(path.join(ROOT, `public/assets/rage/dexterity-${s}.webp`)).size > 2000);
  assert.match(read('public/index.html'), /js\/quickTrial\.js[^]*js\/dexterityTrial\.js[^]*js\/trialHub\.js/);
  assert.deepStrictEqual(potions.POTIONS.map(p => p.id), ['rage_1', 'rage_2', 'rage_3', 'force', 'dexterity']);
});
