/**
 * #297 — Niveaux des bâtiments limités par la Maison ; Camp, Fonderie et Scierie à un emplacement par niveau : règle commune (refus sans débit, maison en travaux, niveaux acquis
 * conservés), emplacements indépendants aux niveaux 1, 2, 3 et 10, mêmes coûts et durées par unité, accélération d'un seul poste, stock plein, migration des lots en cours,
 * doubles envois et deux appareils, niveau qui change pendant une production, retour à l'ancienne version.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), path = require('path'), fs = require('fs');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-levels-297-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village');
const smelting = require('../server/smelting'), sawmill = require('../server/sawmill'), training = require('../server/training'), altars = require('../server/altars');
const creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), Slots = require('../server/workSlots'), Queue = require('../server/smeltQueue');
const { DigSlots } = require('../public/js/workSlots'), { DigAltar } = require('../public/js/altar');

const MIN = 60_000, H = 60 * MIN, c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
const SIZE = { maison: [4, 4], fonderie: [2, 2], scierie: [2, 1], camp_entrainement: [2, 2], autel_bois: [1, 1], puits: [1, 1], forge: [3, 3] };
const RICH = { bois: 2000, gres: 500, granite: 300, quartz: 60, minerai_fer: 900, minerai_or: 200, minerai_argent: 100, obsidienne: 60, charbon: 600, pierre: 300, lingot_fer: 9, planche_bois: 9 };
let clock = Date.parse('2027-01-02T10:00:00Z'), seq = 0;
function player({ house = 10, coins = 60_000_000, mats = RICH, ...lv } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`b297_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [3, 4], [4, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, ?, '2026-01-01 00:00:00')");
  Object.entries({ maison: house, ...lv }).reduce((x, [t, n]) => { b.run(u, t, x, ...SIZE[t], n); return x + SIZE[t][0]; }, 12);
  return u;
}
function digling(u) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(cu, crypto.randomUUID(), u, u);
  return cu;
}
const V = u => village.playerView(u), B = (u, t) => V(u).buildings.find(b => b.type === t), stock = (u, i) => monuments.stockOf('real', u)[i] ?? 0, coins = u => JSON.parse(db.getUserSave(u).data).coins;
const level = (u, t, n) => c().prepare('UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = ?').run(n, u, t);
const melt = (u, recipe = 'lingot_fer', qty = 1, x = {}) => smelting.start(u, { recipe, qty, requestId: rid(), ...x }), takeM = (u, x = {}) => smelting.collect(u, { requestId: rid(), ...x }).result;
const saw = (u, item = 'planche_bois', qty = 1, x = {}) => sawmill.start(u, { item, qty, requestId: rid(), ...x }).result, takeS = (u, x = {}) => sawmill.collect(u, { requestId: rid(), ...x }).result;
const train = (u, who, x = {}) => training.start(u, { ...(Array.isArray(who) ? { creatureUuids: who } : { creatureUuid: who }), program: 'court', requestId: rid(), ...x }).result, takeT = (u, x = {}) => training.collect(u, { requestId: rid(), ...x }).result;
const up = (u, t, x = {}) => village.upgrade(u, { buildingId: B(u, t).id, requestId: rid(), ...x });
/** Un refus ne modifie rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['inventory_stock', 'village_buildings', 'village_smelts', 'sawmill_crafts', 'training_sessions'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  V(u); const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/chestKeys').init();
  require('../server/leather').init(); training.init(); creatures.init(); explore.init(); require('../server/wildCave').init(); smelting.init(); sawmill.init(); altars.init(); require('../server/foundryBuilding').init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys', 'sawmill', 'training', 'altars', 'foundry_building', 'creatures', 'creature_explore']) { try { previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #297' }); } catch (e) { if (['village', 'smelting', 'sawmill', 'training'].includes(k)) throw e; } }
  village.saveLevels('maison', { mode: 'on', levels: village.PROPOSED_HOUSE_LEVELS ?? undefined }, { actor: 'test' });
  village.applyHouseLevels();
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('tables : un emplacement de plus par niveau jusqu\'au niveau maximal de la maison, rien de circulaire, niveaux 1 et 2 accessibles', () => {
  const max = village.levels('maison').at(-1).level; assert.ok(max >= 10);
  for (const t of ['fonderie', 'camp_entrainement', 'scierie']) {
    const L = village.levels(t); assert.deepStrictEqual(L.map(l => [l.level, l.effects.slots]), Array.from({ length: max }, (_, i) => [i + 1, i + 1]), t);
    for (const l of L) assert.ok(!Object.keys(l.recipe.materials).some(m => /^lingot_|planche/.test(m)), `${t} ${l.level}`);
    assert.ok(L[1].recipe.coins <= 20_000 && L[1].durationSec <= 1800); L.slice(2).forEach((l, i) => assert.ok(l.recipe.coins > L[i + 1].recipe.coins && l.durationSec >= L[i + 1].durationSec, `${t} ${l.level} croissant`));
  }
  assert.deepStrictEqual(village.levels('fonderie').map(l => l.effects.stock), [5, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
});

test('règle commune : niveau ≤ maison achevée, refus N+1 sans débit ; maison en travaux non comptée ; rien d\'automatique ensuite', () => {
  const u = player({ house: 1, scierie: 1, puits: 1, fonderie: 1, camp_entrainement: 1 });
  for (const t of ['scierie', 'puits', 'fonderie', 'camp_entrainement']) { assert.strictEqual(B(u, t).next.needHouse, 2, t); refused(u, () => up(u, t), 'house_first'); }
  assert.strictEqual(B(u, 'maison').next.needHouse, null); up(u, 'maison'); assert.strictEqual(B(u, 'maison').work.target, 2);
  village.updateSettings({ workSlots: 2 }, { actor: 'test' }); refused(u, () => up(u, 'scierie'), 'house_first');
  clock = B(u, 'maison').work.endsAt - 1; refused(u, () => up(u, 'scierie'), 'house_first');
  clock += 1; assert.deepStrictEqual([B(u, 'maison').level, B(u, 'scierie').level, B(u, 'scierie').next.needHouse], [2, 1, null], 'maison achevée : amélioration possible, pas automatique');
  const before = coins(u); up(u, 'scierie'); assert.strictEqual(before - coins(u), 20_000); clock += 30 * MIN;
  assert.deepStrictEqual([B(u, 'scierie').level, V(u).sawmill.slots, B(u, 'scierie').next.needHouse], [2, 2, 3]); refused(u, () => up(u, 'scierie'), 'house_first');
  village.updateSettings({ workSlots: 1 }, { actor: 'test' });
});

test('niveaux acquis et travaux en cours conservés au-dessus de la maison ; interrupteur du panel', () => {
  const u = player({ house: 1, fonderie: 4, puits: 2 });
  assert.deepStrictEqual([V(u).smelting.slots, V(u).smelting.cap, B(u, 'fonderie').level, B(u, 'fonderie').next.needHouse], [4, 40, 4, 5]); refused(u, () => up(u, 'fonderie'), 'house_first');
  c().prepare("UPDATE village_buildings SET work_target = 3, work_started_ms = ?, work_ends_ms = ? WHERE user_id = ? AND type = 'puits'").run(clock, clock + H, u);
  clock += H; assert.strictEqual(B(u, 'puits').level, 3, 'travaux déjà payés terminés');
  village.updateSettings({ houseCap: 0 }, { actor: 'test' }); assert.strictEqual(B(u, 'fonderie').next.needHouse, null); village.updateSettings({ houseCap: 1 }, { actor: 'test' });
  err(() => village.updateSettings({ houseCap: 2 }), 'bad_setting');
  village.saveLevels('maison', { mode: 'off' }, { actor: 'test' }); assert.strictEqual(B(u, 'fonderie').next.needHouse, null, 'maison sans niveaux : règle suspendue'); village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
});

test('Scierie niveaux 1, 2, 3 et 10 : autant de lots que de postes, mêmes bois et durée par planche, chacun son heure', () => {
  for (const n of [1, 2, 3, 10]) {
    const u = player({ scierie: n }), w = stock(u, 'bois'), t0 = clock, S = V(u).sawmill, it = S.items.find(i => i.plank); assert.deepStrictEqual([S.slots, it.maxQty], [n, 5]);
    for (let i = 1; i <= n; i++) { assert.strictEqual(saw(u, 'planche_bois', 5).slot, i); clock += MIN; }
    assert.strictEqual(w - stock(u, 'bois'), 5 * n * it.materials.bois); refused(u, () => saw(u), 'sawmill_busy'); refused(u, () => saw(u, 'planche_bois', 1, { slot: n + 1 }), 'slot_locked');
    assert.deepStrictEqual(V(u).sawmill.jobs.map(j => [j.slot, j.startedAt - t0, j.endsAt - j.startedAt]), Array.from({ length: n }, (_, i) => [i + 1, i * MIN, 5 * it.minutes * MIN]));
    clock = t0 + 5 * it.minutes * MIN; const p = stock(u, 'planche_bois'); assert.strictEqual(takeS(u).qty, 5, 'le premier poste seul est prêt'); err(() => takeS(u), n > 1 ? 'sawmill_wait' : 'sawmill_empty');
    assert.strictEqual(saw(u, 'planche_bois', 1).slot, 1, 'le poste libéré resert pendant que les autres travaillent'); clock += 2 * H;
    const r = takeS(u, { all: true }), sum = (r.items || [r]).reduce((a, x) => a + x.qty, 0); assert.strictEqual(sum, 5 * (n - 1) + 1); assert.strictEqual(stock(u, 'planche_bois') - p, 5 * n + 1); err(() => takeS(u, { all: true }), 'sawmill_empty');
  }
});

test('Scierie : planches et carriole en même temps ; double envoi et second appareil ne créditent qu\'une fois', () => {
  const u = player({ scierie: 2 }), S = V(u).sawmill, cart = S.items.find(i => !i.plank), body = { item: 'planche_bois', qty: 2, requestId: rid(), slot: 2 }, w = stock(u, 'bois');
  assert.strictEqual(sawmill.start(u, body).result.slot, 2); assert.ok(sawmill.start(u, body).duplicate); assert.strictEqual(w - stock(u, 'bois'), 4);
  refused(u, () => saw(u, 'planche_bois', 1, { slot: 2 }), 'sawmill_busy'); for (const slot of [0, 1.5, '1', null]) refused(u, () => saw(u, 'planche_bois', 1, { slot }), 'bad_slot');
  assert.strictEqual(saw(u, cart.id, 1).slot, 1); clock += 10 * H; const ids = V(u).sawmill.jobs.map(j => j.id), q = stock(u, 'planche_bois');
  assert.strictEqual(takeS(u, { craftId: ids[1] }).item, 'planche_bois'); err(() => takeS(u, { craftId: ids[1] }), 'sawmill_empty'); assert.strictEqual(takeS(u, { craftId: ids[0] }).item, cart.id); assert.strictEqual(stock(u, 'planche_bois') - q, 2);
});

test('Autel du bois : seul le poste choisi est raccourci, au prix du temps réellement retiré', () => {
  const u = player({ scierie: 3, autel_bois: 1 }); for (const q of [5, 3, 5]) saw(u, 'planche_bois', q); clock += MIN;
  const v = V(u), a = v.altars?.items?.[0]; assert.ok(a?.open);
  const [j1, j2, j3] = v.sawmill.jobs, q = DigAltar.quote(a, j2.endsAt - clock, 'finish'), m = coins(u), ask = j => ({ altar: a.id, trade: 'sawmill', craftId: j.id, endsAt: j.endsAt, version: v.altars.version, mode: 'finish', max: q.price, requestId: rid() });
  altars.boost(u, ask(j2)); assert.strictEqual(m - coins(u), q.price);
  const after = V(u).sawmill.jobs; assert.deepStrictEqual([after[0].endsAt, after[2].endsAt], [j1.endsAt, j3.endsAt]); assert.ok(after[1].endsAt < j2.endsAt); assert.strictEqual(takeS(u).qty, 3);
  assert.throws(() => altars.boost(u, ask(j2)), e => /^altar_/.test(e.code)); assert.strictEqual(m - coins(u), q.price);
});

test('Camp niveaux 1, 2, 3 et 10 : une place par niveau, même coût et même XP par Digling, jamais deux fois le même', () => {
  const p = training.settings().programs.court;
  for (const n of [1, 2, 3, 10]) {
    const u = player({ camp_entrainement: n }), D = Array.from({ length: n + 1 }, () => digling(u)), m = coins(u), t0 = clock;
    assert.strictEqual(V(u).training.slots, n); D.slice(0, n).forEach((d, i) => { assert.strictEqual(train(u, d).slot, i + 1); clock += 30_000; });
    assert.strictEqual(m - coins(u), n * p.coins); refused(u, () => train(u, D[n]), 'train_busy');
    clock = t0 + p.minutes * MIN; assert.strictEqual(takeT(u).creatureUuid, D[0], 'premier fini, seul prêt'); if (n > 1) { err(() => takeT(u), 'train_wait'); refused(u, () => train(u, D[1]), 'train_busy'); }
    train(u, D[n]); clock += 10 * H; const r = takeT(u, { all: true }); assert.strictEqual((r.sessions || [r]).length, n);
    for (const d of D) assert.deepStrictEqual(c().prepare("SELECT COUNT(*) n, SUM(xp) x FROM creature_xp_log WHERE creature_uuid = ?").get(d), { n: 1, x: p.xp }, 'une ligne d\'historique, l\'XP d\'une séance'); err(() => takeT(u, { all: true }), 'train_empty');
  }
});

test('Camp : groupe tout ou rien, Digling libre exigé, arrêt d\'une seule séance, terminé non récupéré = encore occupé', () => {
  const u = player({ camp_entrainement: 3 }), [a, b, d, e] = Array.from({ length: 4 }, () => digling(u)), x = digling(player()), p = training.settings().programs.court;
  refused(u, () => train(u, [a, a]), 'bad_request'); refused(u, () => train(u, []), 'bad_request'); refused(u, () => train(u, [a, x]), 'train_unfit'); refused(u, () => train(u, [a, b, d, e]), 'train_busy');
  const poor = player({ camp_entrainement: 2, coins: p.coins * 2 - 1 }), P = [digling(poor), digling(poor)]; refused(poor, () => train(poor, P), 'missing'); train(poor, P[0]);
  const m = coins(u), r = train(u, [a, b]); assert.deepStrictEqual(r.sessions.map(s => s.slot), [1, 2]); assert.strictEqual(m - coins(u), 2 * p.coins); refused(u, () => train(u, [b, d]), 'train_busy');
  training.stop(u, { sessionId: r.sessions[0].sessionId, requestId: rid() }); assert.deepStrictEqual(V(u).training.jobs.map(j => j.creatureUuid), [b]); assert.strictEqual(train(u, d).slot, 1);
  clock += 10 * H; assert.deepStrictEqual(V(u).training.diglings.filter(y => y.state === 'ready').map(y => y.uuid).sort(), [b, d].sort()); refused(u, () => train(u, b), 'train_busy');
});

test('Fonderie niveaux 1, 2, 3 et 10 : lignes vraiment parallèles, un lingot payé = un lingot, durée par lingot inchangée', () => {
  const at = { 1: 15, 2: 15, 3: 14, 10: 12 };
  for (const n of [1, 2, 3, 10]) {
    const u = player({ fonderie: n }), i0 = stock(u, 'minerai_fer'), it = V(u).smelting.recipes.find(r => r.id === 'lingot_fer'), q0 = stock(u, 'lingot_fer'), per = n === 1 ? 5 : 4, t0 = clock;
    for (let i = 1; i <= n; i++) assert.strictEqual(melt(u, 'lingot_fer', per).result.slot, i); refused(u, () => melt(u), 'smelt_busy'); assert.strictEqual(i0 - stock(u, 'minerai_fer'), n * per * it.materials.minerai_fer);
    clock = t0 + at[n] * MIN - 1; assert.strictEqual(V(u).smelting.out.total, 0); clock += 1; assert.strictEqual(V(u).smelting.out.total, n, `${n} lingots au même instant`);
    assert.strictEqual(takeM(u).qty, n, 'un par un, sans attendre le lot'); clock = t0 + per * at[n] * MIN; assert.strictEqual(takeM(u).qty, n * (per - 1)); assert.strictEqual(V(u).smelting.jobs.length, 0); err(() => takeM(u), 'smelt_empty');
    assert.strictEqual(stock(u, 'lingot_fer') - q0, n * per);
  }
});

test('Fonderie : métaux différents par ligne, un seul récupéré à la demande ; stock plein sans perte, reprise partagée', () => {
  const u = player({ fonderie: 2 }), t0 = clock; melt(u, 'lingot_fer', 10); clock += 5 * MIN; melt(u, 'lingot_or', 10); clock = t0 + 50 * H;
  let s = V(u).smelting; assert.deepStrictEqual([s.out.items, s.jobs.length], [{ lingot_fer: 10, lingot_or: 10 }, 0]); melt(u, 'lingot_argent', 3); clock += 10 * H;
  s = V(u).smelting; assert.deepStrictEqual([s.out.total, s.jobs[0].made, s.jobs[0].paused], [20, 0, true]); const g = stock(u, 'lingot_fer'), t1 = clock;
  assert.deepStrictEqual(takeM(u, { item: 'lingot_or' }), { item: 'lingot_or', qty: 10 }); assert.strictEqual(stock(u, 'lingot_fer'), g); err(() => takeM(u, { item: 'lingot_or' }), 'smelt_empty'); err(() => takeM(u, { item: '__proto__' }), 'smelt_empty');
  clock = t1 + 15 * MIN; assert.deepStrictEqual(V(u).smelting.out.items, { lingot_argent: 1, lingot_fer: 10 }, 'repart à la récupération, pas avant');
  for (let i = 0; i < 400; i += 7) { clock += 7 * 1000; V(u); } clock += H; assert.strictEqual(takeM(u).qty, 13);
});

test('file pure : plusieurs lignes, en une fois ou par petits pas, même résultat ; jamais plus que le stock, les lignes se partagent la place', () => {
  const steps = [{ at: -Infinity, cap: 7, unitMs: 15 }], of = () => steps, job = qty => ({ qty, made: 0, unitStart: null, unitMs: 15, pausedAt: 0, legacy: false });
  const run = T => { let L = [job(5), job(5), job(5)], out = 0; for (const t of T) { const r = Queue.advanceAll(L, out, t, of); L = r.lines.map(x => x.job); out = r.out; } return { L, out }; };
  const a = run([0, 1000]), b = run(Array.from({ length: 1001 }, (_, i) => i)); assert.deepStrictEqual(a, b); assert.strictEqual(a.out, 7); assert.deepStrictEqual(a.L.map(j => j.made).sort(), [2, 2, 3]);
});

test('niveau atteint pendant la production : lots en cours ni annulés ni allongés, nouvelle place ouverte à l\'heure des travaux', () => {
  const u = player({ scierie: 1, fonderie: 1 }); saw(u, 'planche_bois', 5); melt(u, 'lingot_fer', 5); const e = V(u).sawmill.job.endsAt, f = V(u).smelting.job.stopAt; up(u, 'scierie'); refused(u, () => saw(u), 'sawmill_busy');
  clock += 30 * MIN; assert.deepStrictEqual([V(u).sawmill.slots, V(u).sawmill.job.endsAt, V(u).smelting.job.stopAt], [2, e, f]); assert.strictEqual(saw(u).slot, 2); up(u, 'fonderie'); clock += 30 * MIN; assert.strictEqual(V(u).smelting.slots, 2); assert.strictEqual(melt(u, 'lingot_or', 2).result.slot, 2); assert.strictEqual(V(u).smelting.jobs[0].stopAt, f);
  level(u, 'scierie', 1); assert.strictEqual(V(u).sawmill.jobs.length, 2, 'niveau réglé à la baisse : rien de perdu'); clock += 10 * H; assert.strictEqual(takeS(u, { all: true }).items.length, 2);
});

test('migration : un lot actif d\'avant devient la place 1 sans rien changer ; rejouable ; même nom d\'index, l\'ancienne version démarre encore', () => {
  for (const [t, idx, cols, where] of [['village_smelts', 'idx_village_smelts_active', 'scope, user_id', 'collected_ms IS NULL'], ['sawmill_crafts', 'idx_sawmill_crafts_active', 'user_id', 'collected_ms IS NULL'], ['training_sessions', 'idx_training_active_user', 'user_id', "status = 'active'"]]) {
    const sql = () => c().prepare('SELECT sql FROM sqlite_master WHERE name = ?').get(idx).sql; assert.match(sql(), /slot/);
    c().exec(`CREATE TABLE old_${t} (id INTEGER PRIMARY KEY, scope TEXT, user_id INTEGER, collected_ms INTEGER, status TEXT); CREATE UNIQUE INDEX old_${idx} ON old_${t} (${cols}) WHERE ${where}; INSERT INTO old_${t} VALUES (1, 'real', 7, NULL, 'active'), (2, 'real', 8, 5, 'done')`);
    const before = c().prepare(`SELECT * FROM old_${t}`).all(); for (let i = 0; i < 2; i++) Slots.migrate(`old_${t}`, `old_${idx}`, cols, where);
    assert.deepStrictEqual(c().prepare(`SELECT * FROM old_${t}`).all(), before.map(r => ({ ...r, slot: 1 }))); const ins = s => c().prepare(`INSERT INTO old_${t} (scope, user_id, collected_ms, status, slot) VALUES ('real', 7, NULL, 'active', ?)`).run(s);
    ins(2); assert.throws(() => ins(2), /UNIQUE/); assert.throws(() => ins(0), /CHECK/); c().exec(`CREATE UNIQUE INDEX IF NOT EXISTS old_${idx} ON old_${t} (${cols}) WHERE ${where}; DROP TABLE old_${t}`);
  }
});

test('décision Fonderie : recettes et durées existantes intactes, stock réglé au panel jamais baissé, une seule fois', () => {
  const old = [[0, 5, 0], [20_000, 8, 0], [99_000, 33, 1], [150_000, 16, 2], [350_000, 20, 3]].map(([co, st, sv], i) => ({ level: i + 1, durationSec: i * 600, recipe: { coins: co, materials: i ? { granite: i } : {} }, effects: { stock: st, savedMin: sv } }));
  c().prepare("DELETE FROM village_levels WHERE type = 'fonderie'").run(); for (const l of old) c().prepare('INSERT INTO village_levels (type, level, recipe, duration_sec, effects) VALUES (?, ?, ?, ?, ?)').run('fonderie', l.level, JSON.stringify(l.recipe), l.durationSec, JSON.stringify(l.effects));
  const u = player({ fonderie: 3 }); assert.deepStrictEqual([V(u).smelting.slots, V(u).smelting.cap], [1, 33], 'avant la décision : une ligne');
  assert.strictEqual(village.applyFoundryLines().length, 1); const L = village.levels('fonderie'); assert.strictEqual(L.length, 10);
  assert.deepStrictEqual(L.slice(0, 5).map(l => [l.recipe.coins, l.durationSec, l.recipe.materials, l.effects.stock, l.effects.slots]), old.map((l, i) => [l.recipe.coins, l.durationSec, l.recipe.materials, [5, 20, 33, 40, 50][i], i + 1]));
  assert.strictEqual(V(u).smelting.slots, 3); assert.deepStrictEqual(village.applyFoundryLines(), []);
});

test('écran : cases, choix par défaut stable, gains avant → après, cinq langues, annonce joueur', () => {
  const v = { slots: 3, jobs: [{ slot: 1, endsAt: 50 }, { slot: 2, endsAt: 10 }] }; DigSlots.reset();
  assert.deepStrictEqual([DigSlots.current('sawmill', v, 20).slot, DigSlots.current('sawmill', v, 60).slot, DigSlots.freeSlots(v), DigSlots.total({ slots: 1, jobs: [{ slot: 4 }] })], [2, 2, [3], 4]); DigSlots.reset('sawmill'); assert.strictEqual(DigSlots.current('sawmill', v, 5).slot, 3);
  assert.strictEqual(DigSlots.soonest(v, 5).slot, 2); assert.deepStrictEqual(DigSlots.jobs({ job: { id: 1 } }), [{ id: 1 }], 'réponse d\'avant #297'); assert.deepStrictEqual(DigSlots.gains('foundry', { slots: 2, stock: 20 }, { slots: 3, stock: 30 }, String).map(x => x.slice(1)), [['2', '3'], ['20', '30']]);
  const vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(); for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(DigSlots.TXT[l]).sort(), Object.keys(DigSlots.TXT.fr).sort(), l); for (const k in DigSlots.TXT.fr) assert.strictEqual(vars(DigSlots.TXT[l][k]), vars(DigSlots.TXT.fr[k]), `${l}.${k}`); }
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8'); assert.ok(html.includes('js/workSlots.js')); for (const k of ['house_first', 'slot_locked', 'bad_slot']) assert.ok(DigSlots.err(k)); assert.strictEqual(DigSlots.err('training'), '');
});
