/**
 * #222 — Historique d'XP d'un Digling : lecture seule du journal de crédit (#214). Contexte (lieu, séance, grotte et étape), niveau atteint, plafond,
 * pages, filtre, accès réservé au propriétaire, aucun doublon, recette sans gain, essai gratuit absent, journal incomplet annoncé, 4 langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-xp-history-222-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const training = require('../server/training');
const cave = require('../server/wildCave');

const MIN = 60_000, PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0, seq = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const xp = cu => { const r = c().prepare('SELECT level, xp FROM creatures WHERE uuid = ?').get(cu); return [r.level, r.xp]; };
const setXp = (cu, n) => c().prepare('UPDATE creatures SET xp = ?, level = ? WHERE uuid = ?').run(n, training.levelAt(n, training.settings().curve), cu);
function player({ money = 50_000, camp = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t222_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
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
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const depart = (u, cu, zoneId = 'lisiere') => explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, { rand: () => 0 });
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId });
const trip = (u, cu, zone) => { rest(cu); depart(u, cu, zone); travel(31 * MIN); return claim(u, cu).result; };
const flag = on => previews.updateSettings('training', on ? { mode: 'public', go: 'GO', note: 'test #222' } : { mode: 'off' });

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); cave.init();
  for (const k of ['inventory', 'village', 'creatures', 'leather']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #222' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, forage: { enabled: true }, go: 'GO', note: 'test #222' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);   // barème de production (#170)
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z';
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
});
test.after(() => { Date.now = realNow; });

/** Combat déjà gagné (la victoire réelle est jouée de bout en bout dans training-214). */
function won(u, cu, scope = 'real', stage = 'entree') {
  const b = { uuid: crypto.randomUUID(), scope, creature_uuid: cu };
  c().prepare(`INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms)
    VALUES (?, ?, ?, 'calcaire', ?, ?, ?, 'won', '{}', '{}', 10, 1, 2)`).run(b.uuid, scope, u, stage, cu, rid());
  return db.runTransaction(() => training.caveWon(u, b));
}
const hist = (u, cu, o) => training.history(u, cu, o);

test('expédition, entraînement, grotte : gain exact, contexte et niveau, du plus récent au plus ancien', () => {
  flag(true);
  const u = player(), a = digling(u);
  assert.deepStrictEqual([hist(u, a).items, hist(u, a).partial, hist(u, a).since], [[], false, null], 'vide');
  trip(u, a); start(u, a); travel(61 * MIN); collect(u); won(u, a);
  const h = hist(u, a);
  assert.deepStrictEqual(h.items.map(r => [r.source, r.xp, r.level ?? null, r.names.fr, r.detail?.fr ?? null]),
    [['cave', 10, 2, 'Grotte des Karstos', 'Entrée'], ['training', 10, null, 'Séance courte', null], ['expedition', 5, null, explore.DEFAULT_ZONES[0].names.fr, null]]);
  assert.match(h.items[2].image, /lisiere-320\.webp$/);
  assert.deepStrictEqual([h.level, h.xp, h.partial, h.max, h.next], [2, 25, false, false, null]);
  assert.deepStrictEqual(h.sources, [{ id: 'cave', n: 1 }, { id: 'expedition', n: 1 }, { id: 'training', n: 1 }]);
  assert.ok(!/ref|session:|user_id/.test(JSON.stringify(h)), 'aucune référence interne');
  setXp(a, 0); start(u, a, 'long'); travel(481 * MIN); collect(u); assert.deepStrictEqual([hist(u, a).items[0].xp, hist(u, a).items[0].names.fr], [40, 'Longue séance']);
});

test('chaque lieu d\'expédition, de départ, à découvrir ou d\'événement, a son nom et son image', () => {
  const u = player(), ids = [...new Set([...explore.startZones(), ...require('../server/adventureData').PLACES, ...explore.WORLDS.flatMap(w => w.zones)].map(z => z.id))];
  assert.ok(ids.includes('rives_lac') && ids.length > 8, ids.join());
  for (const id of ids) {
    const a = digling(u), e = crypto.randomUUID();
    c().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, ?, 1, 2, 10, '{}', '{"xp":5}')`).run(e, u, a, id);
    db.runTransaction(() => training.grant(a, 'expedition', e, 5));
    const r = hist(u, a).items[0]; assert.deepStrictEqual(['fr', 'en', 'nl', 'es'].filter(l => !r.names?.[l]), [], id); assert.ok(r.image, id);
  }
  assert.ok(explore.startZones().some(z => z.id === 'rives_lac'));
});

test('réessai et second appareil : une seule ligne ; consulter n\'écrit rien', () => {
  const u = player(), a = digling(u);
  depart(u, a); travel(31 * MIN); const k = rid(); claim(u, a, k); claim(u, a, k); err(() => claim(u, a), 'nothing_to_claim');
  assert.strictEqual(hist(u, a).items.length, 1);
  const pic = () => JSON.stringify([xp(a), c().prepare('SELECT COUNT(*) n FROM creature_xp_log').get(), c().prepare('SELECT total_changes() n').get()]);
  const b = pic(); hist(u, a); hist(u, a, { source: 'cave', before: 3 }); assert.strictEqual(pic(), b);
});

test('pages et filtre : aucune ligne perdue ni répétée ; paramètres invalides ignorés', () => {
  const u = player(), a = digling(u), P = training.HISTORY_PAGE;
  for (let i = 0; i < P + 3; i++) db.runTransaction(() => training.grant(a, i % 2 ? 'cave' : 'expedition', `t222-${i}`, 1));
  const p1 = hist(u, a), p2 = hist(u, a, { before: String(p1.next) }), ids = [...p1.items, ...p2.items].map(r => r.id);
  assert.deepStrictEqual([p1.items.length, p2.items.length, p2.next, new Set(ids).size], [P, 3, null, P + 3]);
  assert.deepStrictEqual(ids, [...ids].sort((x, y) => y - x));
  const f = hist(u, a, { source: 'cave' }); assert.ok(f.items.length && f.items.every(r => r.source === 'cave')); assert.strictEqual(f.sources.length, 2, 'le filtre garde toutes les sources');
  for (const o of [{ before: 'x' }, { before: '-1' }, { before: ['1'], source: ['cave'] }, { source: "' OR 1=1" }]) assert.ok(hist(u, a, o).items.length >= 0);
  assert.strictEqual(hist(u, a, { source: 'autre' }).items.length, P);
});

test('niveau maximum : dernier gain plafonné signalé, puis plus aucune ligne', () => {
  const u = player(), a = digling(u); setXp(a, 535);
  start(u, a); travel(61 * MIN); collect(u);
  const h = hist(u, a); assert.deepStrictEqual([h.items[0].xp, h.items[0].capped, h.items[0].level, h.max], [5, true, 10, true]);
  trip(u, a); assert.strictEqual(hist(u, a).items.length, 1);
});

test('journal incomplet : total du Digling conservé, date du premier gain connu', () => {
  const u = player(), a = digling(u); setXp(a, 90);
  assert.deepStrictEqual([hist(u, a).partial, hist(u, a).since, hist(u, a).xp], [true, null, 90]);
  trip(u, a); const h = hist(u, a); assert.deepStrictEqual([h.partial, h.xp, h.level, h.since], [true, 95, 4, h.items[0].at]);
});

test('recette : aucun gain, dit clairement ; Niviko gagne comme les autres (#229) ; grotte d\'essai : aucune ligne', () => {
  const u = player(), n = digling(u, 'givrelutin'), t = digling(u, 'opalisse', true), a = digling(u);
  assert.ok(won(u, n, 'real', 'entree').xp > 0); assert.strictEqual(training.neverGains(n), false);
  for (const [x, stage] of [[t, 'galerie']]) { assert.strictEqual(won(u, x, 'real', stage), null); assert.deepStrictEqual(hist(u, x), { gains: false, items: [], sources: [], next: null, since: null }); assert.strictEqual(training.neverGains(x), true); }
  assert.strictEqual(won(u, a, 'sandbox', 'galerie'), null); assert.deepStrictEqual([hist(u, a).items, training.neverGains(a)], [[], false]);
  const v = creatures.playerView(u).creatures; assert.deepStrictEqual([n, t, a].map(x => v.find(o => o.uuid === x).noXp), [false, true, false]);
});

test('accès : propriétaire seulement, y compris par l\'API ; arrêt d\'urgence : historique conservé', async () => {
  const u = player(), other = player(), a = digling(u); trip(u, a);
  for (const [who, id] of [[other, a], [u, 'inconnu'], [u, undefined], [u, crypto.randomUUID()]]) assert.strictEqual(hist(who, id), null);
  const app = require('express')(), pass = (q, r, n) => n(); let uid = null;
  app.use((q, r, n) => { q.session = { userId: uid }; n(); });
  require('../server/creatureRoutes').register(app, { limit: { profile: pass, creatures: pass }, requireAdmin: pass, actorOf: () => 'test' });
  const srv = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  const get = async q => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/creatures/${a}/xp${q ?? ''}`); return [r.status, await r.json(), r.headers.get('cache-control')]; };
  try {
    assert.strictEqual((await get())[0], 401); uid = other; const no = await get(); assert.deepStrictEqual([no[0], no[1].items], [404, undefined]);
    uid = u; const ok = await get('?source=expedition&before='); assert.deepStrictEqual([ok[0], ok[1].items.length, ok[2]], [200, 1, 'no-store']);
    flag(false); assert.strictEqual((await get())[1].items.length, 1); flag(true);
  } finally { srv.close(); }
});

test('textes FR/EN/NL/ES complets, une entrée par source livrée', () => {
  const js = fs.readFileSync(path.join(PUB, 'js/creatures.js'), 'utf8');
  const keys = js.match(/^ {6}xh_btn: .*$/gm).map(l => [...l.matchAll(/(?:^ {6}|', )(xh_[a-z_]+): '/g)].map(m => m[1]));
  assert.strictEqual(keys.length, 4); assert.strictEqual(new Set(keys.map(k => k.join())).size, 1);
  for (const s of ['expedition', 'training', 'cave']) assert.ok(keys[0].includes(`xh_${s}`), s);
});
