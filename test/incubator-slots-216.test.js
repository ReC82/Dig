/**
 * #216 — incubateur à plusieurs emplacements, chaleur commune et durées raisonnables.
 *
 * Base temporaire, horloge figée : emplacements par niveau (2 → 6), incubations parallèles indépendantes, chaleur commune consommée une seule
 * fois et jamais à vide, caresse groupée, éclosion individuelle, incubateur événementiel inchangé, améliorations, migration des cycles en
 * cours (raccourcis sans perte, jamais éclos d'office, une seule fois) et retour arrière du code possible.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-slots-216-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const alchemy      = require('../server/alchemy');
const explore      = require('../server/creatureExplore');
const Grid         = require('../public/js/villageGrid');

const H = 3_600_000, MIN = 60_000, IN = Date.parse('2026-12-27T09:00:00.000Z');
const rid = () => crypto.randomBytes(8).toString('hex');
const c = () => db.getDb();
const realNow = Date.now;
let clock = IN, seq = 0;
const at = ms => { clock = ms; Date.now = () => clock; };
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);

function player({ event = false } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`s216_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 50_000_000, coinsCents: 5_000_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or', 'quartz', 'obsidienne']) monuments.adjustStock('real', u, it, 1000, { kind: 'mined' });
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  if (event) { village.buyParcel(u, { px: 2, py: 3, requestId: rid() }); village.build(u, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() }); }
  return u;
}
const HOURS = { pebbo: 2, tuftik: 4, embrik: 6, ripplo: 8, clayto: 12, glinto: 24 };
const edOf = sp => c().prepare("SELECT edition_id FROM creature_edition_channels ch JOIN creature_editions e ON e.id = ch.edition_id WHERE e.species_id = ? AND ch.channel = 'progress'").get(sp).edition_id;
const egg = (u, sp) => creatures.mintEgg({ scope: 'real', userId: u, editionId: edOf(sp), channel: 'progress', mintKey: `t:${sp}:${u}:${rid()}` }).uuid;
const act = (fn, u, eggUuid, extra = {}) => creatures[fn](u, { eggUuid, requestId: rid(), ...extra });
const inc = (u, e) => creatures.playerView(u).eggs.find(x => x.uuid === e).incubation;
const bld = (u, type = 'incubateur') => creatures.playerView(u).incubators.find(i => i.type === type);
const coal = u => monuments.stockOf('real', u).charbon;
const rows = u => c().prepare("SELECT * FROM creature_incubations WHERE user_id = ? AND status = 'active' ORDER BY slot").all(u);
const DEC = creatures.OWNER_DECISIONS.find(d => d.kind === 'durations216');

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init(); alchemy.init();
  for (const k of ['inventory', 'village', 'creatures', 'alchemy']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #216' });
  creatures.applyIncubator157(); creatures.applyStarter163(); creatures.applyHoliday168(); creatures.applyEventIncubator168();
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'progress206'));
  at(IN);
});
test.after(() => { Date.now = realNow; });

test('barème : 2 emplacements dès la construction, 3/4/5/6 aux niveaux 2–5, coûts croissants sans pierre, gemme ni fragment', () => {
  const L = village.DEFAULT_LEVELS.incubateur;
  assert.deepStrictEqual(L.map(r => r.effects.slots), [2, 3, 4, 5, 6]);
  for (let i = 1; i < L.length; i++) {
    const r = L[i].recipe;
    assert.ok(r.coins > L[i - 1].recipe.coins && L[i].durationSec > L[i - 1].durationSec);
    assert.deepStrictEqual([r.gems, r.fragments, r.materials.pierre], [0, 0, undefined]);
  }
  assert.strictEqual(village.catalog().find(x => x.id === 'incubateur').levelsMode, 'on');
  assert.strictEqual(village.catalog().find(x => x.id === 'incubateur_evenement').levelsMode, 'off');
  for (const sp of creatures.species()) if (sp.incubation) assert.ok(sp.incubation.durationHours <= 24, `${sp.id} : 24 h au plus`);
  err(() => creatures.saveSpecies('lithor', { incubation: { durationHours: 49, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }), 'bad_incubation');
  err(() => creatures.updateSettings({ incubation: { durationHours: 25 } }), 'bad_setting');
});

test('deux œufs en parallèle : états propres, chaleur commune payée une fois, troisième refusé sans effet', () => {
  at(IN);
  const u = player(), a = egg(u, 'pebbo'), b = egg(u, 'glinto'), x = egg(u, 'tuftik');
  act('incubate', u, a); act('incubate', u, b);
  assert.deepStrictEqual(rows(u).map(r => r.slot), [0, 1]);
  assert.deepStrictEqual([bld(u).capacity, bld(u).used, bld(u).busy], [2, 2, true]);
  const before = JSON.stringify([rows(u), coal(u)]);
  err(() => act('incubate', u, x), 'incubator_busy');
  err(() => act('incubate', u, x, { incubatorId: bld(u).id }), 'incubator_busy');
  err(() => act('incubate', u, a), 'bad_state');
  assert.strictEqual(JSON.stringify([rows(u), coal(u)]), before);
  assert.throws(() => c().prepare("INSERT INTO creature_incubations (scope, user_id, egg_uuid, building_id, slot, started_ms, last_tick_ms, last_care_ms, params) VALUES ('real', ?, ?, ?, 1, 0, 0, 0, '{}')").run(u, x, bld(u).id), /UNIQUE/);
  const c0 = coal(u);
  act('fuel', u, a, { qty: 10 });
  assert.strictEqual(coal(u), c0 - 10);
  assert.deepStrictEqual([bld(u).heat.fuel, bld(u).heat.perHour, bld(u).heat.max, bld(u).heat.need], [10, 2, 28, 16]);
  assert.strictEqual(bld(u).heat.msLeft, 8 * H, '2 h à deux œufs (4) puis 6 h à un seul (6)');
  at(IN + 4 * H);   // Pebbo fini à 2 h : il ne consomme plus
  assert.deepStrictEqual([inc(u, a).ready, inc(u, b).ready, inc(u, b).progressMs, bld(u).heat.fuel, bld(u).heat.perHour], [true, false, 4 * H, 4, 1]);
  at(IN + 30 * H);  // réserve vide à 8 h : Glinto attend
  assert.deepStrictEqual([inc(u, b).progressMs, inc(u, b).cold], [8 * H, true]);
  // Éclosion individuelle : une seule créature, l'autre œuf ne bouge pas, la place se libère
  const k = rid(), cr = creatures.hatch(u, { eggUuid: a, requestId: k });
  assert.strictEqual(creatures.hatch(u, { eggUuid: a, requestId: k }).result.creature.uuid, cr.result.creature.uuid);
  err(() => act('hatch', u, a), 'already_hatched');
  err(() => act('hatch', u, b), 'not_ready');
  assert.deepStrictEqual([bld(u).used, inc(u, b).progressMs], [1, 8 * H]);
  act('incubate', u, x);
  assert.deepStrictEqual(rows(u).map(r => [r.slot, r.egg_uuid]), [[0, x], [1, b]], 'emplacement libéré réutilisé');
});

test('un œuf ajouté plus tard ne consomme rien rétroactivement ; soin oublié : cet œuf seul s\'arrête et ne brûle plus rien', () => {
  at(IN);
  const u = player(), a = egg(u, 'glinto'), b = egg(u, 'clayto');
  act('incubate', u, a); act('fuel', u, a, { qty: 24 });
  at(IN + 10 * H);
  act('incubate', u, b);
  assert.deepStrictEqual([bld(u).heat.fuel, inc(u, a).progressMs, inc(u, b).progressMs, inc(u, b).heating], [14, 10 * H, 0, true], 'au chaud dès son arrivée');
  at(IN + 14 * H);  // Glinto (caresse 12 h) en pause depuis 2 h : 2 × 1 + 2 × 2 = 6 charbons
  assert.deepStrictEqual([inc(u, a).progressMs, inc(u, a).careExpired, inc(u, b).progressMs, bld(u).heat.fuel], [12 * H, true, 4 * H, 8]);
});

test('caresser tous les œufs : une action, œufs prêts exclus, rejouée sans effet ; caresse individuelle conservée', () => {
  at(IN);
  const u = player(), a = egg(u, 'glinto'), b = egg(u, 'pebbo');
  act('incubate', u, a); act('incubate', u, b); act('fuel', u, a, { qty: 20 });
  at(IN + 1 * H);
  const k = rid();
  assert.strictEqual(creatures.care(u, { eggUuid: a, all: true, requestId: k }).result.cared, 2);
  assert.strictEqual(creatures.care(u, { eggUuid: a, all: true, requestId: k }).duplicate, true);
  assert.deepStrictEqual(rows(u).map(r => [r.last_care_ms, r.cares]), [[IN + H, 1], [IN + H, 1]]);
  at(IN + 3 * H);
  assert.strictEqual(act('care', u, b, { all: true }).result.cared, 1, 'Pebbo est prêt');
  act('care', u, a);
  assert.deepStrictEqual(rows(u).map(r => r.cares), [3, 1]);
  const other = player();
  err(() => act('care', other, a, { all: true }), 'not_found');
});

test('à vide, rien ne brûle : chaleur gardée par le bâtiment après la dernière éclosion, offerte à l\'œuf suivant', () => {
  at(IN);
  const u = player(), a = egg(u, 'pebbo'), b = egg(u, 'tuftik');
  act('incubate', u, a); act('fuel', u, a, { qty: 4 });
  at(IN + 5 * H);
  act('hatch', u, a);
  at(IN + 500 * H);
  assert.deepStrictEqual([bld(u).heat.fuel, bld(u).heat.perHour, bld(u).used], [2, 0, 0]);
  act('incubate', u, b);
  assert.deepStrictEqual([bld(u).heat.fuel, inc(u, b).heating], [2, true]);
  at(IN + 501 * H);
  assert.deepStrictEqual([bld(u).heat.fuel, inc(u, b).progressMs], [1, H]);
});

test('remplir au plus juste suffit : 60 caresses en route, prêt à l\'heure, aucun charbon grignoté', () => {
  at(IN);
  const u = player(), a = egg(u, 'pebbo'), b = egg(u, 'embrik');
  act('incubate', u, a); act('incubate', u, b);
  assert.strictEqual(bld(u).heat.need, 8);
  act('fuel', u, a, { qty: 8 });
  assert.strictEqual(bld(u).heat.need, 0);
  for (let i = 1; i <= 60; i++) { at(IN + i * 97_531); act('care', u, b, { all: true }); }
  assert.strictEqual(bld(u).heat.need, 0);
  at(IN + 6 * H + 1000);
  assert.deepStrictEqual([inc(u, a).ready, inc(u, b).ready, inc(u, b).progress], [true, true, 1]);
});

test('incubateur événementiel : une seule place, sa propre chaleur, règles d\'accès inchangées', () => {
  at(IN);
  const u = player({ event: true }), a = egg(u, 'pebbo');
  const x = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'noel_2026', channel: 'event', mintKey: `x:${u}` }).uuid;
  const y = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'noel_2026', channel: 'event', mintKey: `y:${u}` }).uuid;
  err(() => act('incubate', u, x, { incubatorId: bld(u).id }), 'event_incubator_required');
  act('incubate', u, x); act('incubate', u, a); act('fuel', u, a, { qty: 3 });
  assert.deepStrictEqual([bld(u, 'incubateur_evenement').capacity, bld(u, 'incubateur_evenement').heat.fuel, bld(u).heat.fuel], [1, 0, 3]);
  err(() => act('incubate', u, y), 'incubator_busy');
});

test('amélioration : place gagnée à la fin des travaux (même hors ligne), œufs en cours intacts, niveau gardé si le panel ferme', () => {
  at(IN); village._setNow(() => clock);
  const u = player(), id = bld(u).id, a = egg(u, 'glinto');
  act('incubate', u, a); act('fuel', u, a, { qty: 10 });
  const v = village.playerView(u), b = v.buildings.find(x => x.id === id);
  assert.deepStrictEqual([b.next.level, b.next.effects.slots, b.maxLevel], [2, 3, 5]);
  village.upgrade(u, { buildingId: id, expectRev: v.rev, requestId: rid() });
  at(IN + 10 * MIN); assert.strictEqual(bld(u).capacity, 2, 'pendant les travaux');
  at(IN + 1 * H);
  assert.deepStrictEqual([bld(u).capacity, inc(u, a).progressMs], [3, H], 'travaux finis, village pas encore relu');
  village.playerView(u);
  assert.deepStrictEqual([bld(u).capacity, bld(u).level], [3, 2]);
  village.saveLevels('incubateur', { mode: 'off' });
  assert.strictEqual(bld(u).capacity, 3, 'niveau payé conservé');
  village.saveLevels('incubateur', { mode: 'on' });
  err(() => village.saveLevels('incubateur', { levels: [{ level: 1, effects: { slots: 3 } }, { level: 2, recipe: {}, effects: { slots: 2 } }] }), 'bad_levels');
  village._setNow(null);
});

test('catalyseur : ne raccourcit que l\'œuf choisi, chaleur commune intacte', () => {
  at(IN);
  const u = player(), a = egg(u, 'glinto'), b = egg(u, 'clayto');
  act('incubate', u, a); act('incubate', u, b); act('fuel', u, a, { qty: 20 });
  const it = alchemy.settings ? Object.keys(alchemy.eggView(u, 'real').items.reduce((o, i) => ({ ...o, [i.id]: 1 }), {}))[0] : null;
  alchemy.adjust('real', u, it, 1, { kind: 'craft', ref: `t:${u}` });
  const min = alchemy.item(it).minutes;
  act('catalyst', u, a, { item: it });
  assert.deepStrictEqual([inc(u, a).progressMs, inc(u, b).progressMs, bld(u).heat.fuel], [min * MIN, 0, 20]);
});

test('migration : cycle de 7 jours raccourci sans perte (catalyseur compris), prêt si déjà assez avancé, une seule fois ; retour arrière du code possible', () => {
  at(IN);
  const u = player(), w = player(), z = player({ event: true });
  const legacy = { durationMs: 168 * H, fuelPerHour: 1, reserveMax: 72, careMs: 48 * H, careExpired: 'slow', slowPct: 50, fuelItem: 'charbon', timeScale: 1 };
  const a = egg(u, 'glinto'), b = egg(w, 'glinto'), s = egg(u, 'pebbo');
  const x = creatures.mintEgg({ scope: 'real', userId: z, editionId: 'noel_2026', channel: 'event', mintKey: `m:${z}` }).uuid;
  act('incubate', u, a); act('incubate', u, s); act('incubate', w, b); act('incubate', z, x);
  const set = (e, prog, fuel) => c().prepare('UPDATE creature_incubations SET params = ?, progress_ms = ?, fuel_milli = ? WHERE egg_uuid = ?').run(JSON.stringify(legacy), prog, fuel, e);
  set(a, 10 * H, 40_000); set(b, 30 * H, 50_000);
  c().prepare(`UPDATE creature_species SET def = json_set(def, '$.incubation', json(?)) WHERE id = 'lithor'`).run(JSON.stringify({ durationHours: 168, fuelPerHour: 1, reserveMax: 72, careIntervalHours: 48, careExpired: 'slow', slowPct: 50 }));
  const st = c().prepare('SELECT data FROM creature_settings WHERE id = 1').get().data, old = JSON.parse(st);
  old.incubation = { ...old.incubation, durationHours: 168, reserveMax: 72 };
  c().prepare('UPDATE creature_settings SET data = ? WHERE id = 1').run(JSON.stringify(old));
  c().prepare("DELETE FROM admin_config_decisions WHERE id = ?").run(DEC.id);
  const keep = e => { const r = c().prepare('SELECT * FROM creature_incubations WHERE egg_uuid = ?').get(e); delete r.params; return r; };
  const k0 = [a, b, s, x].map(keep), stock = [u, w].map(coal), pebbo = inc(u, s).durationMs, xmas = inc(z, x).durationMs;
  at(IN + 2 * H);
  const r = creatures.applyDurations216();
  assert.deepStrictEqual([r.done.common, r.done.species, r.done.cycles], [24, ['lithor'], { shortened: 2, readyNow: 1 }]);
  assert.deepStrictEqual([a, b, s, x].map(keep), k0, 'début, caresse, progression et charbon inchangés');
  assert.deepStrictEqual([u, w].map(coal), stock, 'aucun débit');
  assert.deepStrictEqual([inc(u, a).progressMs, inc(u, a).durationMs, inc(u, a).ready], [12 * H, 24 * H, false]);
  assert.deepStrictEqual([inc(w, b).ready, inc(w, b).status, bld(w).heat.fuel], [true, 'active', 50], 'prêt, pas éclos, rien brûlé après coup');
  assert.deepStrictEqual([inc(u, s).durationMs, inc(z, x).durationMs], [pebbo, xmas], 'durées déjà courtes inchangées');
  assert.deepStrictEqual([creatures.speciesIncubation('lithor').durationHours, creatures.speciesIncubation('lithor').reserveMax, creatures.speciesIncubation('lithor').careIntervalHours], [24, 24, 48]);
  assert.strictEqual(creatures.applyDurations216(), null, 'jamais rejouée');
  act('hatch', w, b);
  // Base d'avant #216 : index sans emplacement → élargi au démarrage ; l'ancien code (IF NOT EXISTS, même nom) redémarre avec deux œufs par bâtiment
  assert.strictEqual(rows(u).length, 2);
  c().exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_inc_slot ON creature_incubations (scope, user_id, building_id) WHERE status = 'active'");
  c().exec("DROP INDEX idx_creature_inc_slot; UPDATE creature_incubations SET status = 'done' WHERE user_id != " + z + "; CREATE UNIQUE INDEX idx_creature_inc_slot ON creature_incubations (scope, user_id, building_id) WHERE status = 'active'");
  creatures.init(); creatures.init();
  assert.match(c().prepare("SELECT sql FROM sqlite_master WHERE name = 'idx_creature_inc_slot'").get().sql, /slot\)/);
});

test('moteur commun : identique à une simulation pas à pas, charbon conservé, calcul en une ou plusieurs fois équivalent', () => {
  let seed = 216;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let k = 0; k < 60; k++) {
    const n = 1 + rnd(6), end = (1 + rnd(40)) * H;
    const incs = Array.from({ length: n }, () => ({ progressMs: rnd(3) * H, fuelMilli: rnd(12) * 1000, lastTickMs: 0, lastCareMs: -rnd(10) * H,
      params: { durationMs: (4 + rnd(20)) * H, fuelPerHour: 1 + rnd(2), reserveMax: 24, careMs: 12 * H, careExpired: rnd(2) ? 'pause' : 'slow', slowPct: 50, timeScale: 1 } }));
    const r = creatures.advanceTogether(incs, 3000, end);
    // Référence : pas d'une minute
    let pool = 3000 + incs.reduce((s, i) => s + i.fuelMilli, 0); const prog = incs.map(i => i.progressMs);
    for (let t = 0; t < end; t += MIN) {
      const run = incs.map((i, j) => (prog[j] >= i.params.durationMs ? 0 : t < i.lastCareMs + i.params.careMs ? 1 : i.params.careExpired === 'pause' ? 0 : 0.5));
      const burn = run.reduce((s, v, j) => s + (v > 0 ? incs[j].params.fuelPerHour * 1000 / 60 : 0), 0), f = burn > 0 ? Math.min(1, pool / burn) : 0;
      pool -= burn * f; run.forEach((v, j) => { prog[j] = Math.min(incs[j].params.durationMs, prog[j] + v * MIN * f); });
    }
    r.states.forEach((s, j) => assert.ok(Math.abs(s.progressMs - prog[j]) <= 2 * MIN, `essai ${k}, œuf ${j} : ${s.progressMs} / ${prog[j]}`));
    assert.ok(Math.abs(r.fuelMilli - pool) <= 200, `essai ${k} : charbon ${r.fuelMilli} / ${pool}`);
    const half = creatures.advanceTogether(incs, 3000, end / 2);
    const two = creatures.advanceTogether(incs.map((i, j) => ({ ...i, progressMs: half.states[j].progressMs, fuelMilli: 0, lastTickMs: end / 2 })), half.fuelMilli, end);
    two.states.forEach((s, j) => assert.ok(Math.abs(s.progressMs - r.states[j].progressMs) <= 5, 'reprise équivalente'));
  }
});

test('carte du village : un œuf prêt prime, puis un œuf qui attend ; jauge vide sans œuf', () => {
  const i = (o = {}) => ({ ready: false, progressMs: H, durationMs: 4 * H, speed: 1, timeScale: 1, heatMs: 9 * H, careMs: 9 * H, ...o });
  assert.deepStrictEqual([Grid.incGroup([]).state, Grid.incGroup([]).count], ['empty', 0]);
  assert.deepStrictEqual((({ state, progress, count }) => [state, progress, count])(Grid.incGroup([i(), i({ progressMs: 2 * H })])), ['run', 0.5, 2]);
  assert.strictEqual(Grid.incGroup([i(), i({ careMs: 0, speed: 0 })]).state, 'wait');
  assert.deepStrictEqual((({ state, ready }) => [state, ready])(Grid.incGroup([i(), i({ ready: true }), i({ careMs: 0 })])), ['ready', 1]);
});
