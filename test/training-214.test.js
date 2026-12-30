/**
 * #214 — Niveaux, XP et camp d'entraînement : courbe, crédit unique par expédition (figé au départ), bonus de bois par palier cumulé avec la
 * sacoche, séances (débit unique, exclusivité, fin serveur, récupération et arrêt uniques, deux appareils), grottes réelles seulement, jamais la recette,
 * recette, essai ou abandon ; niveaux conservés à l'arrêt d'urgence, réglages, décision unique, textes et visuels.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-training-214-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const training = require('../server/training');
const cave = require('../server/wildCave');
const Stats = require('../server/diglingStats');
const Assets = require('../public/js/villageAssets');

const MIN = 60_000, PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0, seq = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const stock = (u, i = 'bois') => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const coins = u => JSON.parse(db.getUserSave(u).data).coinsCents / 100;
const xp = cu => { const r = c().prepare('SELECT level, xp FROM creatures WHERE uuid = ?').get(cu); return [r.level, r.xp]; };
const setXp = (cu, n) => c().prepare('UPDATE creatures SET xp = ?, level = ? WHERE uuid = ?').run(n, training.levelAt(n, training.settings().curve), cu);
function player({ money = 50_000, camp = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t214_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: money, coinsCents: money * 100, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  for (const [i, q] of Object.entries({ bois: 40, roseau: 10, pierre: 60 })) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, '2026-01-01 00:00:00')");
  b.run(u, 'maison', 12, 4, 4); if (camp) b.run(u, training.TYPE, 16, 2, 2);
  return u;
}
function digling(u, species = 'mousselin', isTest = false, stats = {}) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', ?, '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, JSON.stringify(stats), isTest ? 1 : 0);
  return cu;
}
const start = (u, cu, program = 'court', body = {}) => training.start(u, { creatureUuid: cu, program, requestId: rid(), ...body });
const collect = (u, body = {}) => training.collect(u, { requestId: rid(), ...body });
const stop = (u, body = {}) => training.stop(u, { requestId: rid(), ...body });
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const depart = (u, cu, zoneId = 'lisiere') => explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, { rand: () => 0 });
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId });
const trip = (u, cu, zone) => { rest(cu); depart(u, cu, zone); travel(31 * MIN); return claim(u, cu).result; };
const params = cu => JSON.parse(c().prepare('SELECT params FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(cu).params);
/** Un refus ne modifie rien : monnaies, inventaire, séances, XP. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, stock(u), ...['training_sessions', 'creature_xp_log', 'village_buildings'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u)), c().prepare('SELECT uuid, level, xp, stamina FROM creatures WHERE owner_id = ?').all(u)]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const flag = on => previews.updateSettings('training', on ? { mode: 'public', go: 'GO', note: 'test #214' } : { mode: 'off' });

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); cave.init();
  for (const k of ['inventory', 'village', 'creatures', 'leather']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #214' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #214' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);   // barème de production (#170)
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z';
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});
test.after(() => { Date.now = realNow; });

test('fermé : ni camp, ni XP, ni bonus ; décision appliquée une fois, un OFF du panel jamais rejoué', () => {
  const u = player({ camp: false }), a = digling(u), card = () => village.playerView(u).catalog.find(x => x.id === training.TYPE);
  assert.deepStrictEqual([card().status, village.playerView(u).training, training.creatureView(a)], ['soon', null, null]);
  refused(u, () => start(u, a), 'preview_off');
  assert.strictEqual(trip(u, a).gain, undefined); assert.deepStrictEqual(xp(a), [1, 0]);
  assert.strictEqual(training.applyOwnerDecisions()[0].done.training, 'public');
  assert.deepStrictEqual([card().status, card().buildSec, training.applyOwnerDecisions()], ['active', 600, []]);
  flag(false); assert.deepStrictEqual(training.applyOwnerDecisions(), []); assert.strictEqual(training.isPublic(), false);
  assert.match(training.applyOwnerDecisions([{ id: 'test214-panel', note: 'x' }])[0].done.training, /^inchangé/);
  flag(true);
});

test('courbe : 20, 30, 40… XP, 540 au total ; bois aux niveaux 4, 7 et 10 seulement, plafonné', () => {
  const s = training.settings(), C = s.curve;
  assert.deepStrictEqual([1, 2, 3, 4, 7, 10].map(l => training.xpFor(l, C)), [0, 20, 50, 90, 270, 540]);
  assert.deepStrictEqual([0, 19, 20, 49, 50, 539, 540, 9999].map(x => training.levelAt(x, C)), [1, 1, 2, 2, 3, 9, 10, 10]);
  assert.deepStrictEqual(Array.from({ length: 10 }, (_, i) => training.woodAt(i + 1, s.harvest)), [0, 0, 0, 1, 1, 1, 2, 2, 2, 3]);
  assert.strictEqual(training.woodAt(50, s.harvest), 3);
  const p = training.progress({ level: 3, xp: 62 }); assert.deepStrictEqual([p.into, p.need, p.bonus, p.nextBonus], [12, 40, {}, { level: 4, bonus: { bois: 1 } }]);
  assert.deepStrictEqual(training.preview({ level: 9, xp: 535 }, 40), { gain: 5, after: training.progress({ level: 10, xp: 540 }) });
});

test('expédition : 5 XP à la récupération, une seule fois, figée au départ ; niveau 2 à la quatrième', () => {
  const u = player(), a = digling(u);
  depart(u, a); assert.deepStrictEqual([xp(a), explore.creatureState({ uuid: a }, u).current.xp], [[1, 0], 5]);
  err(() => claim(u, a), 'not_back');
  training.updateSettings({ xp: { expedition: 50 } });   // réglage changé en route : sans effet sur la sortie
  travel(31 * MIN); const k = rid();
  assert.deepStrictEqual(claim(u, a, k).result.gain, { xp: 5, from: 1, level: 1, bonusUp: null });
  assert.strictEqual(claim(u, a, k).duplicate, true); err(() => claim(u, a), 'nothing_to_claim'); assert.deepStrictEqual(xp(a), [1, 5]);
  training.updateSettings({ xp: { expedition: 5 } });
  trip(u, a); trip(u, a, 'rives_lac'); assert.deepStrictEqual(trip(u, a).gain, { xp: 5, from: 1, level: 2, bonusUp: null });
  assert.deepStrictEqual(xp(a), [2, 20]);
  const log = c().prepare('SELECT SUM(xp) x, COUNT(*) n FROM creature_xp_log WHERE creature_uuid = ?').get(a); assert.deepStrictEqual([log.x, log.n], [20, 4]);
  assert.throws(() => c().prepare('DELETE FROM creature_xp_log WHERE creature_uuid = ?').run(a), /ajout seul/);
  // Même source rejouée directement : la base ne compte qu'une fois
  const ref = c().prepare('SELECT ref FROM creature_xp_log WHERE creature_uuid = ?').get(a).ref; assert.strictEqual(training.grant(a, 'expedition', ref, 5), null);
});

test('récolte : +1 bois par palier, cumulé avec la sacoche, durée, stamina et reste du butin identiques', () => {
  const u = player(), a = digling(u);
  const bare = trip(u, a); assert.strictEqual(bare.levelBonus, undefined);
  for (const [total, level, plus] of [[89, 3, 0], [90, 4, 1], [270, 7, 2], [540, 10, 3]]) {
    setXp(a, total); rest(a); const before = stock(u); depart(u, a);
    const e = c().prepare("SELECT ends_ms - started_ms d, stamina_cost s FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(a); assert.deepStrictEqual([e.d, e.s], [Stats.tripMs(30 * MIN, Stats.speedAt(require('../server/creatures').speciesView(c().prepare('SELECT species_id s FROM creatures WHERE uuid = ?').get(a).s, true), level)), 10]);   // #254 : durée du niveau
    travel(31 * MIN); const got = claim(u, a).result;
    assert.deepStrictEqual(got.loot, { ...bare.loot, bois: bare.loot.bois + plus }, `niveau ${level}`);
    assert.deepStrictEqual(got.levelBonus, plus ? { level, bonus: { bois: plus } } : undefined); assert.strictEqual(stock(u) - before, got.loot.bois);
  }
  c().prepare("INSERT INTO leather_gear (user_id, item, slot, craft_id, creature_uuid) VALUES (?, 'sacoche_recolte', 'sacoche', ?, ?)").run(u, 90_000 + u, a);
  const both = trip(u, a); assert.strictEqual(both.loot.bois, bare.loot.bois + 4, 'plafond : +3 niveau, +1 sacoche');
  assert.deepStrictEqual([both.gear.length, both.levelBonus.level, both.gain], [1, 10, undefined], 'niveau maximum : plus aucune XP');
  // Niveau gagné pendant la sortie : le bonus reste celui du départ
  const b = digling(u); setXp(b, 89); depart(u, b); setXp(b, 90); travel(31 * MIN); assert.strictEqual(claim(u, b).result.loot.bois, bare.loot.bois);
});

test('camp : construction payée une fois, chantier, puis séance ; sans pièces ou sans camp, rien', () => {
  const u = player({ camp: false }), a = digling(u), id = rid(), w = stock(u), p = stock(u, 'pierre');
  refused(u, () => start(u, a), 'train_required');
  village.build(u, { type: training.TYPE, x: 16, y: 12, requestId: id }); assert.strictEqual(village.build(u, { type: training.TYPE, x: 16, y: 12, requestId: id }).duplicate, true);
  assert.deepStrictEqual([w - stock(u), p - stock(u, 'pierre'), coins(u)], [8, 25, 45_000]);
  c().prepare('UPDATE village_buildings SET built_at = ? WHERE user_id = ? AND type = ?').run(new Date(Date.now()).toISOString().slice(0, 19).replace('T', ' '), u, training.TYPE);
  assert.ok(village.playerView(u).training.site.endsAt > Date.now()); refused(u, () => start(u, a), 'train_site');
  travel(11 * MIN); assert.strictEqual(village.playerView(u).training.site, null); start(u, a);
  const poor = player({ money: 499 }), b = digling(poor); refused(poor, () => start(poor, b), 'missing');
});

test('séance : débit unique, un seul Digling, fin serveur, récupération unique, barème figé', () => {
  const u = player(), a = digling(u), b = digling(u), other = player(), foreign = digling(other), id = rid();
  refused(u, () => start(u, a, 'court', { version: 999 }), 'recipe_changed'); refused(u, () => start(u, a, 'toString'), 'bad_program');
  refused(u, () => start(u, foreign), 'train_unfit'); refused(u, () => collect(u), 'train_empty');
  start(u, a, 'court', { requestId: id }); assert.strictEqual(start(u, a, 'court', { requestId: id }).duplicate, true); assert.strictEqual(coins(u), 49_500);
  assert.throws(() => c().prepare('UPDATE training_sessions SET xp = 500 WHERE user_id = ?').run(u), /figée/); refused(u, () => start(u, b), 'train_busy'); refused(u, () => collect(u), 'train_wait');
  training.updateSettings({ programs: { court: { minutes: 90, xp: 99 } } });
  travel(61 * MIN); const k = rid(), sid = village.playerView(u).training.job.id;
  assert.deepStrictEqual(collect(u, { requestId: k, sessionId: sid }).result.gain, { xp: 10, from: 1, level: 1, bonusUp: null });
  assert.strictEqual(collect(u, { requestId: k, sessionId: sid }).duplicate, true); refused(u, () => collect(u, { sessionId: sid }), 'train_empty'); assert.deepStrictEqual(xp(a), [1, 10]);
  training.updateSettings({ programs: { court: { minutes: 60, xp: 10 } } });
  start(u, b, 'long'); travel(9 * 24 * 60 * MIN);   // neuf jours plus tard : XP toujours là, jamais plus que prévu
  assert.deepStrictEqual([collect(u).result.gain.level, xp(b)], [2, [2, 40]]);
  setXp(b, 540); refused(u, () => start(u, b), 'train_max');
  assert.throws(() => c().prepare('DELETE FROM training_sessions').run(), /conservées/);
});

test('exclusivité : ni expédition ni grotte pendant une séance ; séance finie = Digling libre ; stamina intacte', () => {
  const u = player(), a = digling(u);
  c().prepare('UPDATE creatures SET stamina = 40, stamina_ms = ? WHERE uuid = ?').run(Date.now(), a); start(u, a);
  refused(u, () => depart(u, a), 'in_training'); err(() => db.runTransaction(() => explore.spendForCave(a, 15, Date.now())), 'in_training');
  assert.deepStrictEqual([explore.restOf(a, 15).state, creatures.playerView(u).creatures[0].training.session.program], ['away', 'court']);
  travel(61 * MIN); assert.strictEqual(explore.creatureState({ uuid: a }, u).stamina, 60, 'repos normal pendant la séance');
  depart(u, a); assert.strictEqual(collect(u).result.gain.xp, 10);   // XP de la séance récupérable pendant la sortie suivante
  refused(u, () => start(u, a), 'train_away'); travel(31 * MIN); assert.strictEqual(claim(u, a).result.gain.xp, 5); assert.deepStrictEqual(xp(a), [1, 15]);
});

test('abandon : Digling libre aussitôt, ni XP ni remboursement ; une séance finie ne s\'arrête plus', () => {
  const u = player(), a = digling(u); start(u, a, 'long'); travel(MIN); const k = rid();
  stop(u, { requestId: k }); assert.strictEqual(stop(u, { requestId: k }).duplicate, true); refused(u, () => stop(u), 'train_empty'); refused(u, () => collect(u), 'train_empty');
  assert.deepStrictEqual([xp(a), coins(u)], [[1, 0], 48_000]); depart(u, a); travel(31 * MIN); claim(u, a);
  start(u, a); travel(61 * MIN); refused(u, () => stop(u), 'train_ready'); collect(u);
  start(u, a); explore.retireForCreature(a); assert.strictEqual(village.playerView(u).training.job, null); assert.deepStrictEqual(xp(a), [1, 15]);
});

test('jamais la recette ni une grotte d\'essai ; une vraie grotte gagnée compte une fois', () => {
  const u = player();
  for (const cu of [digling(u, 'opalisse', true)]) {
    assert.strictEqual(training.creatureView(cu), null); refused(u, () => start(u, cu), 'train_unfit');
    depart(u, cu, explore.creatureState({ uuid: cu }, u).zones[0].id); assert.strictEqual(params(cu).xp, undefined);
    travel(31 * MIN); assert.strictEqual(claim(u, cu).result.gain, undefined); assert.deepStrictEqual(xp(cu), [1, 0]);
  }
  assert.deepStrictEqual(village.playerView(u).training.diglings, []);
  const a = digling(u), battle = scope => ({ scope, uuid: `b-${u}`, creature_uuid: scope === 'real' ? a : `essai:${a}` });
  assert.strictEqual(training.caveWon(u, battle('sandbox')), null); assert.deepStrictEqual(xp(a), [1, 0]);
  assert.strictEqual(training.caveWon(u, battle('real')).xp, 10); assert.strictEqual(training.caveWon(u, battle('real')), null); assert.deepStrictEqual(xp(a), [1, 10]);
});

test('grotte réelle jouée jusqu\'à la victoire : XP dans la transaction du tour gagnant ; essai et défaite : rien', () => {
  const u = player(), a = digling(u, 'mousselin', false, { hp: 2000, atk: 200, def: 50, shield: 0, speed: 50 }), C = require('../server/wildCaveData').CAVES[0];
  const real = previews.access; let sandbox = true;
  previews.access = (k, id) => (k === 'wild_caves' ? { allowed: true, sandbox } : real(k, id));
  try {
    const fight = cu => { const b = cave.start(u, { caveId: C.id, stageId: C.stages[0].id, creatureUuid: cu, requestId: rid() }).battle; let r; for (let t = 1; t < 60 && !r?.outcome; t++) r = cave.turn(u, { battleUuid: b, action: 'attack', turn: JSON.parse(c().prepare('SELECT state FROM wild_cave_battles WHERE uuid = ?').get(b).state).turn }); return r; };
    assert.deepStrictEqual([fight(`essai:${a}`)].map(r => [r.outcome, r.gain]), [['won', undefined]]); assert.deepStrictEqual(xp(a), [1, 0]);
    sandbox = false; const r = fight(a); assert.deepStrictEqual([r.outcome, r.gain.xp, xp(a)], ['won', 10, [1, 10]]);
  } finally { previews.access = real; }
});

test('arrêt d\'urgence : niveaux, XP et gains figés conservés, aucun Digling retenu, bonus suspendu', () => {
  const u = player(), a = digling(u), b = digling(u); setXp(a, 90); depart(u, a); start(u, b);
  flag(false);
  refused(u, () => collect(u), 'preview_off'); travel(31 * MIN);
  assert.deepStrictEqual([claim(u, a).result.gain.xp, xp(a)], [5, [4, 95]], 'XP promise au départ tenue');
  depart(u, b); assert.deepStrictEqual([params(b).xp, params(b).yield], [undefined, []]);
  const off = trip(u, a); assert.deepStrictEqual([off.levelBonus, off.gain], [undefined, undefined]);
  assert.deepStrictEqual([training.creatureView(a).open, training.creatureView(a).level], [false, 4]);
  flag(true); travel(31 * MIN); assert.strictEqual(collect(u).result.gain.xp, 10);
});

test('réglages : bornes, version, courbe relevée sans perte de niveau ; vues et panel', () => {
  for (const x of [{ xp: { expedition: -1 } }, { xp: { autre: 1 } }, { curve: { maxLevel: 1 } }, { harvest: { wood: 9 } }, { buildMinutes: null }, { programs: { court: { coins: 1.5 } } }, { programs: { court: { enabled: 'oui' } } }, { programs: { autre: {} } }, { curve: 3 }]) err(() => training.updateSettings(x), 'bad_setting');
  const u = player(), a = digling(u), v = training.settings().version; setXp(a, 90);
  assert.strictEqual(training.updateSettings({ xp: { expedition: 5 } }).changed, false);
  training.updateSettings({ curve: { base: 500 } }); assert.strictEqual(training.settings().version, v + 1);
  const p = training.creatureView(a); assert.deepStrictEqual([p.level, p.into, p.bonus], [4, 0, { bois: 1 }]); trip(u, a); assert.strictEqual(xp(a)[0], 4);
  training.updateSettings({ curve: { base: 20 }, programs: { court: { enabled: false } } }); refused(u, () => start(u, a), 'recipe_off'); training.updateSettings({ programs: { court: { enabled: true } } });
  const d = village.playerView(u).training.diglings[0]; assert.deepStrictEqual([d.state, d.plans.court.gain, d.plans.court.after.level], ['free', 10, 4]);
  const ad = training.adminView(); assert.ok(ad.recent.length && ad.table[9].total === 540 && ad.table[9].wood === 3 && ad.stats.camps > 0);
  assert.ok(!c().prepare("SELECT sql FROM sqlite_master WHERE name IN ('training_sessions', 'creature_xp_log')").all().some(r => /season/.test(r.sql)), 'rien n\'est lié à une saison');
});

test('textes FR/EN/NL/ES complets et visuel présent', () => {
  for (const s of Assets.BUILDING_SIZES) assert.ok(fs.statSync(path.join(PUB, Assets.buildingUrl('training-1', s).split('?')[0])).size < 120_000);
  for (const n of [...training.PROGRAMS.map(p => p.names), village.catalog().find(x => x.id === training.TYPE).names]) assert.deepStrictEqual(Object.keys(n), ['fr', 'en', 'nl', 'es']);
  for (const [f, re] of [['js/village.js', /^ {6}tn_off: .*$/gm], ['js/creatures.js', /^ {6}t_xp: .*$/gm]]) {
    const keys = fs.readFileSync(path.join(PUB, f), 'utf8').match(re).map(l => [...l.matchAll(/(?:^ {6}|', )([a-z_]+): '/g)].map(m => m[1]).join());
    assert.strictEqual(keys.length, 4, f); assert.strictEqual(new Set(keys).size, 1, f);
  }
});
