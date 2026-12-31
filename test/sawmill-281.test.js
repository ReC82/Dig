/**
 * #281 — Scierie et carriole de récolte : bâtiment sans dépendance circulaire et offert aux anciens ateliers, planches déplacées sans perte ni double recette, carriole
 * permanente attelée à un seul Digling, récolte longue = quatre récoltes ordinaires sans multiplier graines ni raretés, retour unique et détaillé, réglages, essai isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-sawmill-281-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const keys = require('../server/chestKeys');
const forage = require('../server/creatureForage');
const trips = require('../server/tripHistory');
const Stats = require('../server/diglingStats');
const S = require('../server/sawmill');

const MIN = 60_000, CART = 'carriole', PLANK = 'planche_bois', PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
const realNow = Date.now;
let offset = 0, seq = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(u).map(r => [r.item, r.qty]));
const RICH = { bois: 90, roseau: 40, pierre: 90, cuir: 20, soie: 10, planche_bois: 12, lingot_fer: 6, granite: 40, gres: 30 };
function player({ mats = RICH, coins = 50_000, types = [S.TYPE] } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`m281_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)"), size = { maison: [4, 4], scierie: [2, 1], artisanat: [2, 2] };
  ['maison', ...types].reduce((x, t) => { b.run(u, t, x, ...size[t]); return x + size[t][0]; }, 12);
  return u;
}
function digling(u, species = 'mousselin', isTest = false) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest ? 1 : 0);
  return cu;
}
const coins = u => JSON.parse(db.getUserSave(u).data).coins;
const start = (u, item, qty = 1, body = {}) => S.start(u, { item, qty, requestId: rid(), ...body });
const collect = (u, body = {}) => S.collect(u, { requestId: rid(), ...body });
const give = (u, n = 1) => { for (let i = 0; i < n; i++) c().prepare('INSERT INTO sawmill_gear (user_id, item, craft_id) VALUES (?, ?, ?)').run(u, CART, 500_000 + ++seq); };
const wear = (u, cu, item = CART) => S.equip(u, { creatureUuid: cu, item, requestId: rid() });
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const away = cu => { const e = c().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(cu); return e && { ...e, ms: e.ends_ms - e.started_ms, params: JSON.parse(e.params), loot: JSON.parse(e.loot) }; };
const send = (u, cu, { long = true, zoneId = 'lisiere', rand = () => 0, ...body } = {}) => explore.depart(u, { creatureUuid: cu, zoneId, long, requestId: rid(), ...body }, { rand });
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId }).result;
const state = (u, cu) => creatures.playerView(u).creatures.find(x => x.uuid === cu);
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([stock(u), db.getUserSave(u).data, ...['sawmill_gear', 'sawmill_crafts', 'sawmill_gear_log', 'creature_explorations'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u)), c().prepare('SELECT uuid, stamina FROM creatures WHERE owner_id = ?').all(u)]), b = pic();
  err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const flag = mode => { if (mode === 'off') previews.updateSettings('sawmill', { mode }); else previews.updateSettings('sawmill', { mode, go: 'GO', note: 'test #281' }); };
const dice = (k, seed = (k * 2654435761 + 12345) >>> 0) => n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); keys.init(); leather.init(); S.init(); S.init(); creatures.init(); explore.init(); require('../server/training').init(); trips.init?.();
  for (const k of ['inventory', 'village', 'creatures', 'smelting', 'chest_keys', 'training']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #281' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #281' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; d.forage.public.seedGuarantee = 10; d.forage.public.seedZones = { ...forage.SEED_ZONES };
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});
test.after(() => { Date.now = realNow; });

test('avant l\'ouverture : rien ne change, planches à l\'Atelier ; la décision ouvre une fois, un OFF du panel est respecté', () => {
  const u = player({ types: ['artisanat'] }), cu = digling(u);
  assert.strictEqual(village.playerView(u).sawmill, null); assert.ok(!village.playerView(u).catalog.some(x => x.id === S.TYPE && x.status === 'active'), 'bâtiment caché');
  assert.strictEqual(village.playerView(u).chestKeys.planks.length, 1); assert.strictEqual(village.playerView(u).chestKeys.moved, undefined);
  err(() => start(u, PLANK), 'sawmill_off'); err(() => send(u, cu), 'cart_off'); assert.strictEqual(state(u, cu).exploration?.long, undefined);
  // Un lot est lancé à l'ancien établi, puis la Scierie ouvre
  keys.start(u, { item: PLANK, qty: 2, requestId: rid() });
  const r = S.applyOwnerDecisions(); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r)); assert.deepStrictEqual(S.applyOwnerDecisions(), []); assert.ok(S.isPublic());
  const ck = village.playerView(u).chestKeys; assert.deepStrictEqual(ck.moved, { type: S.TYPE, built: false }); assert.strictEqual(ck.planks.length, 1, 'le lot en cours reste visible'); assert.strictEqual(ck.job.qty, 2);
  const before = stock(u)[PLANK]; travel(21 * MIN); keys.collect(u, { requestId: rid() }); assert.strictEqual(stock(u)[PLANK], before + 2, 'lot commencé avant : récupéré');
  assert.strictEqual(village.playerView(u).chestKeys.planks.length, 0); refused(u, () => keys.start(u, { item: PLANK, qty: 1, requestId: rid() }), 'plank_moved');
  flag('off'); assert.deepStrictEqual(S.applyOwnerDecisions(), []); assert.ok(!S.isPublic());
  assert.strictEqual(village.playerView(u).chestKeys.planks.length, 1, 'Scierie fermée : la recette revient'); keys.start(u, { item: PLANK, qty: 1, requestId: rid() }); flag('public');
});

test('construction : ni planche, ni lingot, ni niveau de maison ; offerte une fois à un ancien atelier, payante sinon', () => {
  const r = village.catalog().find(x => x.id === S.TYPE); assert.deepStrictEqual([r.w, r.h, r.maxCount], [2, 1, 1]);
  assert.ok(!Object.keys(r.recipe.materials).some(m => [PLANK, 'lingot_fer'].includes(m)), 'aucune dépendance circulaire');
  const fresh = player({ types: [], mats: { bois: 4, pierre: 15 }, coins: 2000 }), put = u => village.build(u, { type: S.TYPE, x: 13, y: 17, requestId: rid(), expectRev: village.playerView(u).rev });
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 4, 2)").run(fresh);
  put(fresh); assert.deepStrictEqual([stock(fresh), coins(fresh)], [{}, 0]);
  const old = player({ types: ['artisanat'], mats: {}, coins: 0 }); c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 4, 2)").run(old);
  c().prepare("UPDATE village_buildings SET built_at = '2026-12-01 00:00:00' WHERE user_id = ?").run(old);
  assert.strictEqual(S.offer({ scope: 'real', userId: old, state: { buildings: [] } }), 'crafting'); put(old); assert.ok(village.playerView(old).sawmill);
  assert.strictEqual(S.offer({ scope: 'real', userId: old, state: { buildings: [] } }), null, 'une seule fois');
});

test('planches : même recette, même stock, même provenance ; lot figé, une seule récupération', () => {
  const u = player(), x = keys.settings().recipes[PLANK], v = village.playerView(u).sawmill, p = v.items.find(i => i.plank);
  assert.deepStrictEqual([p.minutes, p.materials, p.maxQty], [x.minutes, x.materials, keys.settings().maxQty]); assert.deepStrictEqual([x.minutes, x.materials], [10, { bois: 2 }]);
  const b = stock(u); start(u, PLANK, 3, { version: v.version }); assert.strictEqual(stock(u).bois, b.bois - 6);
  refused(u, () => start(u, CART), 'sawmill_busy'); refused(u, () => collect(u), 'sawmill_wait');
  const job = village.playerView(u).sawmill.job; assert.strictEqual(job.endsAt - job.startedAt, 30 * MIN);
  travel(30 * MIN); const req = rid(); collect(u, { craftId: job.id, requestId: req }); collect(u, { craftId: job.id, requestId: req }); assert.strictEqual(stock(u)[PLANK], b[PLANK] + 3, 'rejouée : une fois');
  refused(u, () => collect(u, { craftId: job.id }), 'sawmill_empty');
  assert.strictEqual(c().prepare("SELECT kind FROM inventory_ledger WHERE user_id = ? AND item = ? ORDER BY id DESC LIMIT 1").get(u, PLANK).kind, 'crafted');
  refused(u, () => start(u, PLANK, 6), 'bad_qty'); refused(u, () => start(u, PLANK, 1, { version: '0.9' }), 'recipe_changed'); refused(u, () => start(u, 'bois'), 'bad_item');
  refused(player({ types: [] }), () => start(seq && c().prepare('SELECT MAX(id) i FROM users').get().i, PLANK), 'sawmill_required');
});

test('agrandissements qui demandent des planches : le chemin mène à la Scierie', () => {
  const u = player({ types: [], mats: { pierre: 90 } }), chain = JSON.stringify(village.playerView(u));
  assert.ok(chain.includes('"scierie"')); assert.deepStrictEqual(S.recipeOf(PLANK).materials, { bois: 2 });
});

test('carriole : coût exact, durable, un seul Digling à la fois, retirée et confiée à un autre', () => {
  const u = player(), a = digling(u), b = digling(u), t = digling(u, 'mousselin', true), m = stock(u), w = coins(u);
  start(u, CART); assert.strictEqual(coins(u), w - 1000); const s = stock(u); assert.deepStrictEqual([m[PLANK] - s[PLANK], m.bois - s.bois, m.lingot_fer - s.lingot_fer], [4, 6, 2]);
  travel(15 * MIN); collect(u); assert.deepStrictEqual(S.counts(u)[CART], { owned: 1, free: 1 });
  wear(u, a); refused(u, () => wear(u, a), 'gear_same'); refused(u, () => wear(u, b), 'cart_none'); assert.strictEqual(state(u, a).cart.item, CART); assert.strictEqual(state(u, b).cart.item, null);
  assert.throws(() => c().prepare('UPDATE sawmill_gear SET user_id = 1 WHERE user_id = ?').run(u)); assert.throws(() => c().prepare('DELETE FROM sawmill_gear').run());
  wear(u, a, null); refused(u, () => wear(u, a, null), 'cart_none'); wear(u, b); assert.strictEqual(S.wornBy(b).item, CART); refused(u, () => wear(u, t), 'gear_unfit'); refused(u, () => wear(u, a, 'char'), 'bad_item');
  give(u); assert.throws(() => c().prepare('UPDATE sawmill_gear SET creature_uuid = ? WHERE user_id = ? AND creature_uuid IS NULL').run(b, u), /UNIQUE/, 'la base refuse deux carrioles');
  const other = player(); refused(other, () => wear(other, a), 'not_found');
  assert.ok(S.release(b)); assert.deepStrictEqual(S.counts(u)[CART], { owned: 2, free: 2 });
});

test('récolte longue : 2 h, énergie de quatre récoltes, carriole bloquée pendant le trajet, retour hors ligne compté une fois', () => {
  const u = player(), a = digling(u), b = digling(u), n = explore.settings().normal;
  refused(u, () => send(u, a), 'cart_none'); give(u); send(u, a);
  const e = away(a); const real = m => Stats.tripMs(m * MIN, e.params.speed ?? 0, 0); assert.deepStrictEqual([e.ms, e.stamina_cost, e.params.cart.rounds], [real(120), 36, 4]); assert.ok(e.ms > 115 * MIN); assert.ok(e.stamina_cost >= 35 && e.stamina_cost <= 4 * n.staminaCost);
  assert.strictEqual(S.wornBy(a).item, CART, 'attelée au départ'); refused(u, () => send(u, b), 'cart_none'); refused(u, () => wear(u, a, null), 'gear_away'); refused(u, () => send(u, a, { long: false }), 'already_away');
  assert.strictEqual(creatures.playerView(u).creatures.find(x => x.uuid === a).exploration.current.cart.item, CART);
  send(u, b, { long: false }); assert.deepStrictEqual([away(b).ms, away(b).stamina_cost, away(b).params.cart], [real(30), 10, undefined], 'récolte normale inchangée, en parallèle');
  err(() => claim(u, a), 'not_back'); travel(e.ms - 5000); err(() => claim(u, a), 'not_back');
  const st = c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(a).stamina; assert.ok(st <= 64, `aucune énergie gagnée en route : ${st}`);
  travel(3 * 24 * 60 * MIN); const before = stock(u), req = rid(); claim(u, a, req); claim(u, a, req); err(() => claim(u, a), 'nothing_to_claim');
  const after = stock(u); for (const [k, q] of Object.entries(e.loot)) if (!forage.isSeed(k)) assert.strictEqual((after[k] ?? 0) - (before[k] ?? 0), q, k);
  assert.strictEqual(S.wornBy(a).item, CART, 'gardée au retour'); wear(u, a, null); send(u, b.length && a, { long: true });
});

test('retour et historique : part de la carriole séparée, comptes justes, XP deux fois celle d\'une récolte', () => {
  const u = player(), a = digling(u); give(u);
  for (const s of [1, 2, 3, 4]) {
    rest(a); send(u, a, { rand: dice(s) }); const e = away(a); travel(121 * MIN); claim(u, a);
    const t = trips.history(u, {}).trips[0]; assert.deepStrictEqual([t.kind, t.cart, t.durationMs], ['long', CART, e.ms]);
    let cart = 0; for (const l of t.loot) { const p = (l.parts ?? []).reduce((n, x) => n + x.qty, 0); assert.strictEqual(l.qty, (l.base ?? 0) + p, JSON.stringify(l)); cart += (l.parts ?? []).filter(x => x.k === 'cart').reduce((n, x) => n + x.qty, 0); }
    assert.strictEqual(cart, Object.values(e.params.cart.extra).reduce((n, q) => n + q, 0)); assert.ok(cart > 0);
    assert.ok(e.params.xp > 0); assert.strictEqual(e.params.xp, 2 * require('../server/training').expeditionXp(a, 'expedition'));
  }
});

test('butin : quatre récoltes au plus, graines et trouvailles rares jamais multipliées, sacoches comptées une fois par récolte', () => {
  const T = (rounds, bags, seed, sp = 'mousselin', z = 'lisiere') => explore.trialTrip(sp, bags, dice(seed), z, 0, rounds);
  const bag = leather.sourceOf('sacoche_recolte', 1), sum = { one: 0, long: 0, bag: 0 };
  for (let i = 0; i < 60; i++) for (const [sp, z] of [['mousselin', 'lisiere'], ['sleeto', 'rives_lac']]) {
    const one = T(1, [], i, sp, z), long = T(4, [], i, sp, z), b = T(4, bag, i, sp, z); sum.one += one.loot.bois; sum.long += long.loot.bois; sum.bag += b.loot.bois;
    assert.ok(long.loot.bois >= 8 && long.loot.bois <= 16); assert.strictEqual(Object.keys(one.extra).length, 0);
    for (const [k, q] of Object.entries(long.loot)) { if (forage.isSeed(k)) assert.ok(q <= 1 && !long.extra[k], 'une graine au plus'); if (forage.resource(k)?.rarity === 'rare') assert.ok(!long.extra[k], k); }
    assert.ok(Object.keys(long.extra).every(k => long.loot[k] >= long.extra[k]));
  }
  assert.ok(Math.abs(sum.long / sum.one - 4) < 0.4, `${sum.long / sum.one}`); const per = (sum.bag - sum.long) / 120; assert.ok(Math.abs(per - 4) < 0.6, `sacoche : +1 bois par récolte (${per})`);
});

test('garantie de graine : une récolte longue compte pour un seul retour', () => {
  const u = player(), a = digling(u); give(u); const no = n => n - 1, series = () => JSON.stringify(explore.seedSeries(u)), pity = () => { rest(a); };
  pity(); send(u, a, { long: false, rand: no }); travel(31 * MIN); claim(u, a); const one = series(); pity(); send(u, a, { rand: no }); travel(121 * MIN); claim(u, a); const two = series();
  assert.notStrictEqual(one, two); const nums = s => (s.match(/\d+/g) ?? []).map(Number), d = nums(two).map((x, i) => Math.abs(x - nums(one)[i])); assert.strictEqual(Math.max(...d), 1, `${one} → ${two}`);
});

test('restrictions : monde exclusif et recette refusés, énergie insuffisante, départ de groupe, drapeau fermé en route', () => {
  const u = player(), a = digling(u), b = digling(u), g = digling(u, 'givrelin'); give(u, 1);
  const w = explore.WORLDS.find(x => state(u, g).exploration?.world?.id === x.id), zone = w && w.zones[0].id;
  if (zone) refused(u, () => send(u, g, { zoneId: zone }), 'cart_zone'); else refused(u, () => send(u, g, { zoneId: 'inconnu' }), 'bad_zone');
  const t = digling(u, 'mousselin', true); refused(u, () => send(u, t), 'cart_zone');
  c().prepare('UPDATE creatures SET stamina = 35, stamina_ms = ? WHERE uuid = ?').run(Date.now(), a); refused(u, () => send(u, a), 'tired'); assert.strictEqual(S.wornBy(a), null, 'pas attelée pour rien'); rest(a);
  const { result: r } = explore.departMany(u, { creatureUuids: [a, b], zoneId: 'lisiere', long: true, requestId: rid() }); assert.deepStrictEqual([r.sent.length, r.refused.map(x => x.code)], [1, ['cart_none']], 'une carriole, un départ');
  flag('off'); try { refused(u, () => send(u, b), 'cart_off'); travel(121 * MIN); claim(u, a); assert.strictEqual(S.counts(u)[CART].owned, 1, 'fermée : retour et carriole conservés'); wear(u, a, null); send(u, a, { long: false }); } finally { flag('public'); }
});

test('réglages : recette, durée, énergie et récoltes au panel, planches dans leur unique réglage, départs déjà faits inchangés', () => {
  const u = player(), a = digling(u); give(u); send(u, a); const before = away(a);
  const set = x => S.updateSettings(x, { actor: 'test' });
  assert.ok(set({ carts: { [CART]: { minutes: 12, coins: 900, materials: { bois: 5 }, long: { durationMinutes: 90, staminaCost: 30, rounds: 3 } } }, plank: { minutes: 8 } }).changed);
  assert.deepStrictEqual(away(a), before); assert.strictEqual(keys.settings().recipes[PLANK].minutes, 8);
  const x = village.playerView(u).sawmill.items.find(i => i.id === CART); assert.deepStrictEqual([x.minutes, x.coins, x.materials.bois, x.long.durationMinutes, x.long.rounds], [12, 900, 5, 90, 3]);
  for (const bad of [{ carts: { char: {} } }, { carts: { [CART]: { minutes: 0 } } }, { carts: { [CART]: { long: { rounds: 2, xpTimes: 3 } } } }, { carts: { [CART]: { materials: { or: 1 } } } }]) assert.throws(() => set(bad));
  assert.deepStrictEqual(S.adminView().feature, 'public'); set({ carts: S.DEFAULTS.carts, plank: { minutes: 10 } });
});

test('essai rapide : carriole, récolte normale puis longue ; environ une minute, base entière intacte (standard et lody)', () => {
  const B = require('../server/cartTrial'); let t = Date.now(); B.trial._setNow(() => t);
  assert.ok(B.applyOpening()); assert.ok(!B.applyOpening()); assert.strictEqual(previews.settings('cart_trial').mode, 'test'); assert.throws(() => previews.updateSettings('cart_trial', { mode: 'public', go: 'GO', note: 'x' }));
  const u = player({ types: [] }), lody = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES ('lody', 'x', '2026-01-01')").run().lastInsertRowid);
  const print = () => crypto.createHash('sha256').update(JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'preview_sandbox_state' ORDER BY name").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"`).all()]))).digest('hex'), before = print();
  for (const id of [u, lody]) {
    const t0 = t, act = (k, b = {}) => B.trial.run(k, id, { requestId: rid(), ...b }), v = () => B.view(id), wait = () => { t = v().job.endsAt; };
    err(() => act('depart', { place: 'lisiere' }), 'stale'); act('craft'); err(() => act('collect'), 'wait'); wait(); act('collect'); err(() => act('craft'), 'stale');
    const place = v().places[0].id; for (const long of [false, true]) { act('depart', { place, long }); assert.deepStrictEqual(Object.keys(v().job), ['kind', 'startedAt', 'endsAt']); wait(); act('claim'); }
    const [l, n] = v().trips; assert.ok(l.long && !n.long && l.loot.bois > n.loot.bois); assert.ok(l.extra.bois > 0); err(() => act('depart', { place: 'nulle_part' }), 'bad_zone');
    assert.ok(t - t0 < 60_000, `${t - t0} ms d'attente`); act('reset'); assert.strictEqual(v().step, 'start');
  }
  assert.strictEqual(print(), before); B.trial._setNow();
});

test('écran : cinq langues complètes, images légères, même agrandissement du butin que le tirage, essai ouvert depuis Paramètres → Bêta seulement', () => {
  const { DigCart, DigCartTrial } = require('../public/js/cart.js'), langs = ['fr', 'en', 'nl', 'es', 'it'];
  for (const T of [DigCart._txt, DigCartTrial._txt]) { assert.deepStrictEqual(Object.keys(T), langs); for (const l of langs) { assert.deepStrictEqual(Object.keys(T[l]).sort(), Object.keys(T.fr).sort(), l); for (const [k, x] of Object.entries(T[l])) assert.deepStrictEqual((x.match(/\{\w+\}/g) ?? []).sort(), (T.fr[k].match(/\{\w+\}/g) ?? []).sort(), `${l}.${k}`); } }
  assert.ok(!/\b(BÊTA|BETA|TEST|pilote)\b/.test(JSON.stringify([DigCart._txt, DigCartTrial._txt])));
  for (const i of S.CARTS) assert.deepStrictEqual(Object.keys(i.names), langs);
  for (const [f, max] of [['harvest-cart-256', 40_000], ['harvest-cart-128', 20_000], ['sawmill-1-256', 60_000], ['sawmill-1-768', 200_000]]) assert.ok(fs.statSync(path.join(PUB, 'assets/village/v1', `${f}.webp`)).size < max, f);
  // Chances annoncées = fréquences tirées ; graine et rareté : lignes inchangées
  const L = [{ g: 'sure', item: 'bois', min: 2, max: 4, lo: 100, hi: 100 }, { g: 'plant', item: 'x', min: 1, max: 2, lo: 40, hi: 60 }, { g: 'plant', item: 'r', rarity: 'rare', min: 1, max: 1, lo: 5, hi: 5 }, { g: 'seed', item: 's', min: 1, max: 1, lo: 6, hi: 6 }], G = DigCart.grow(L, 4);
  assert.deepStrictEqual([G[0].min, G[0].max, G[0].lo], [8, 16, 100]); assert.ok(Math.abs(G[1].lo - 87.04) < 0.001 && G[1].min === 1 && G[1].max === 8); assert.deepStrictEqual(G.slice(2), L.slice(2));
  const f = explore.trialLoot('mousselin', 'lisiere').forage.items.find(x => x.rarity !== 'rare'), want = DigCart.grow([{ g: 'plant', ...f, lo: f.pct, hi: f.pct }], 4)[0].lo; let n = 0;
  for (let i = 0; i < 800; i++) if (explore.trialTrip('mousselin', [], dice(i), 'lisiere', 0, 4).loot[f.item]) n++;
  assert.ok(Math.abs(n / 8 - want) < 6, `${f.item} : ${n / 8} % tiré, ${want} % annoncé`);
  const uses = fs.readdirSync(path.join(PUB, 'js')).filter(x => x.endsWith('.js') && /DigCartTrial\.open/.test(fs.readFileSync(path.join(PUB, 'js', x), 'utf8'))); assert.deepStrictEqual(uses, ['trialHub.js']);
});
