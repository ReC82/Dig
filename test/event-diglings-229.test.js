/**
 * #229 — un Digling événementiel (Niviko) est un Digling comme les autres, avec EN PLUS son monde exclusif : expéditions ordinaires (bois, matériau,
 * trouvailles, graines, XP, niveau, sacoche), camp, grottes et aventures ; deux sorties spéciales par compte et par jour de Bruxelles, jamais
 * amplifiées ni contournables ; aucune XP rétroactive ; autres espèces exclues de son monde ; registre déclaratif, sans espèce nommée dans le moteur.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-event-229-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const leather = require('../server/leather');
const training = require('../server/training');
const cave = require('../server/wildCave');
const adventures = require('../server/adventures');
const worlds = require('../server/creatureWorlds');
const alchemy = require('../server/alchemy');
const potions = require('../server/ragePotionCraft');

const MIN = 60_000, HOUR = 60 * MIN, PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now; let clock = Date.parse('2026-12-29T08:00:00Z'), seq = 0;   // 9 h à Bruxelles
const at = iso => { clock = Date.parse(iso); };
const row = cu => c().prepare('SELECT * FROM creatures WHERE uuid = ?').get(cu);
const xp = cu => [row(cu).level, row(cu).xp], stock = u => monuments.stockOf('real', u);
const setXp = (cu, n) => c().prepare('UPDATE creatures SET xp = ?, level = ? WHERE uuid = ?').run(n, training.levelAt(n, training.settings().curve), cu);
const state = (u, cu) => explore.creatureState({ uuid: cu }, u);
const params = cu => JSON.parse(c().prepare('SELECT params FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC LIMIT 1').get(cu).params);
function player() {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t229_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 50_000, coinsCents: 5_000_000, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5 }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  for (const [t, x, w] of [['maison', 12, 4], [training.TYPE, 16, 2], [leather.TYPE, 18, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, 12, ?, ?, '2026-01-01 00:00:00')").run(u, t, x, w, w);
  return u;
}
function digling(u, species = 'givrelutin', isTest = 0) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, ?, ?, 1, ?, ?, 'f', 'epique', 'normal', '{"hp":100,"atk":10,"def":12,"shield":10,"speed":14}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species === 'givrelutin' ? 'noel_2026' : 'parrains', species, u, u, isTest);
  return cu;
}
const rest = cu => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const depart = (u, cu, zoneId, requestId = rid(), rand = () => 0) => explore.depart(u, { creatureUuid: cu, zoneId, requestId }, { rand });
const claim = (u, cu, requestId = rid()) => explore.claim(u, { creatureUuid: cu, requestId }).result;
const trip = (u, cu, zone) => { rest(cu); depart(u, cu, zone); clock += 31 * MIN; return claim(u, cu); };
const CAVE = 'grotte_givre', GLADE = 'clairiere_etoiles';

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); cave.init(); adventures.init(); alchemy.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'leather', 'training', 'crops', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #229' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  explore.updateSettings({ normal: { enabled: true, durationMinutes: 120, staminaCost: 40 }, givre: { enabled: true }, go: 'GO', note: 'test #229' });
  explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(d => d.kind === 'harvest205'));
  explore.openPublicForage({ note: 'test #229' });
});
test.after(() => { Date.now = realNow; });

test('expédition ordinaire : mêmes lieux, durée, énergie, bois, trouvailles, graines et XP qu\'un autre Digling ; niveau dès la fiche', () => {
  const u = player(), n = digling(u), m = digling(u, 'lithor'), a = state(u, n), b = state(u, m);   // deux omnivores
  const own = ({ durationMs, speed, byLoad, ...r }) => r;   // #254 : seule la vitesse de l'espèce change la durée
  assert.deepStrictEqual([a.mode, own(a.rules), a.zones, a.forage], [b.mode, own(b.rules), b.zones, b.forage]); assert.deepStrictEqual([a.rules.durationMs, b.rules.durationMs], [1_773_000, 1_791_000]);
  assert.ok(a.zones.length >= 2 && a.zones.some(z => z.forage.seeds.length)); assert.deepStrictEqual([a.world.id, b.world], ['givre', undefined]);
  const view = creatures.playerView(u).creatures.find(x => x.uuid === n); assert.deepStrictEqual([view.training.level, view.training.xp, view.noXp, view.gear], [1, 0, false, { item: null, slots: [null, null] }], 'aucune XP rétroactive');
  depart(u, n, 'lisiere'); depart(u, m, 'lisiere'); const [pn, pm] = [params(n), params(m)]; assert.deepStrictEqual(own(pn), own(pm)); assert.strictEqual(pn.mode, 'normal');
  clock += 31 * MIN; const rn = claim(u, n), rm = claim(u, m); assert.deepStrictEqual(rn.loot, rm.loot); assert.strictEqual(rn.gain.xp, training.settings().xp.expedition); assert.ok(rn.loot.bois >= 2);
  assert.deepStrictEqual(training.history(u, n).items.map(x => [x.source, x.xp]), [['expedition', 5]]);
  for (let i = 0; i < 3; i++) trip(u, n, 'rives_lac'); assert.deepStrictEqual(xp(n), [2, 20], 'niveau 2 atteint');
});

test('niveau, sacoche et graines : bonus dans l\'ordinaire, jamais dans son monde ; butin exclusif inchangé', () => {
  const u = player(), n = digling(u); setXp(n, 90); monuments.adjustStock('real', u, 'bois', 20, { kind: 'admin', ref: rid() }); monuments.adjustStock('real', u, 'roseau', 5, { kind: 'admin', ref: rid() });
  const item = leather.ITEMS[0].id; leather.start(u, { item, requestId: rid() }); clock += 2 * HOUR; leather.collect(u, { requestId: rid() }); leather.equip(u, { creatureUuid: n, item, requestId: rid() }); assert.deepStrictEqual(leather.slotOf(n), { item, slots: [item, null] });
  depart(u, n, 'lisiere'); assert.deepStrictEqual(params(n).yield.map(y => y.id).sort(), [item, 'niveau'].sort()); clock += 31 * MIN; assert.strictEqual(claim(u, n).loot.bois, 2 + 1 + 1);
  rest(n); depart(u, n, CAVE); const p = params(n); assert.deepStrictEqual([p.mode, p.yield, p.forage, p.build, p.xp, p.durationMinutes, p.staminaCost, p.dailyMax], ['givre', [], undefined, undefined, training.settings().xp.event, 15, 30, 2]);
  clock += 16 * MIN; const r = claim(u, n); assert.deepStrictEqual([r.loot, r.gain.xp], [{ glace_antique: 1, bois: 1 }, 2]);
  assert.ok(training.settings().xp.event / 15 < training.settings().xp.expedition / 30, 'XP par minute sous l\'ordinaire');
  assert.strictEqual(training.history(u, n).items[0].names.fr, 'Grotte du givre');
});

test('quota : 2 par compte et par jour pour tous les lieux, individus et appareils ; troisième refusée sans débit ; ordinaire, camp et aventure possibles', () => {
  at('2026-12-30T08:00:00Z'); const u = player(), n = digling(u), n2 = digling(u);
  depart(u, n, CAVE); err(() => depart(u, n2, GLADE), 'already_away'); err(() => depart(u, n, 'lisiere'), 'already_away');
  depart(u, n2, 'lisiere'); clock += 31 * MIN; claim(u, n); claim(u, n2);   // une sortie spéciale n'arrête pas l'autre individu
  rest(n2); depart(u, n2, GLADE); clock += 16 * MIN; claim(u, n2); setXp(n, 540);
  for (const cu of [n, n2]) for (const z of [CAVE, GLADE]) { rest(cu); const before = JSON.stringify([row(cu), stock(u)]); err(() => depart(u, cu, z), 'daily_limit'); assert.strictEqual(JSON.stringify([row(cu), stock(u)]), before); }
  const v = state(u, n); assert.deepStrictEqual([v.world.daily.used, v.world.daily.max, v.mode, v.zones.length > 1], [2, 2, 'normal', true]);
  trip(u, n2, 'lisiere'); assert.deepStrictEqual(state(u, n2).world.daily.used, 2, 'ordinaire hors quota');
  training.start(u, { creatureUuid: n2, program: 'court', requestId: rid() }); err(() => depart(u, n2, 'lisiere'), 'in_training'); err(() => depart(u, n2, CAVE), 'in_training');
  clock += 61 * MIN; assert.strictEqual(training.collect(u, { requestId: rid() }).result.gain.xp, 10);
  rest(n2); adventures.depart(u, { creatureUuid: n2, requestId: rid() }); err(() => depart(u, n2, 'lisiere'), 'already_away'); clock += 2 * HOUR; const place = explore.claim(u, { creatureUuid: n2, requestId: rid() }).result.place;
  assert.ok(state(u, n2).zones.some(z => z.id === place.id)); rest(n2); assert.ok(trip(u, n2, place.id).gain.xp > 0, 'expédition dans un lieu découvert');
});

test('jour de Bruxelles : remise à zéro à minuit local, hiver comme été ; l\'heure du départ compte', () => {
  const u = player(), n = digling(u);
  for (const [a, b, next] of [['2026-12-31T21:00:00Z', '2026-12-31T22:59:00Z', '2026-12-31T23:00:01Z'], ['2027-07-01T20:00:00Z', '2027-07-01T21:59:00Z', '2027-07-01T22:00:01Z']]) {
    at(a); for (const z of [CAVE, GLADE]) { rest(n); depart(u, n, z); clock += 16 * MIN; claim(u, n); }
    at(b); rest(n); err(() => depart(u, n, CAVE), 'daily_limit'); at(next); assert.strictEqual(state(u, n).world.daily.used, 0); depart(u, n, CAVE); clock += 16 * MIN; claim(u, n);
  }
});

test('double envoi et second appareil : un départ, un butin, une XP', () => {
  at('2027-01-05T09:00:00Z'); const u = player(), n = digling(u), k = rid(), q = rid();
  depart(u, n, CAVE, k); assert.strictEqual(explore.depart(u, { creatureUuid: n, zoneId: CAVE, requestId: k }).duplicate, true); err(() => depart(u, n, CAVE), 'already_away'); err(() => claim(u, n), 'not_back');
  clock += 15 * MIN; const r = claim(u, n, q), s = JSON.stringify([stock(u), xp(n)]); assert.deepStrictEqual(claim(u, n, q), r); err(() => claim(u, n), 'nothing_to_claim'); assert.strictEqual(JSON.stringify([stock(u), xp(n)]), s); assert.strictEqual(state(u, n).world.daily.used, 1);
});

test('monde exclusif : ni autre espèce, ni recette ; ses ressources ne sont ni vendables, ni dans un lieu ordinaire, ni exigées par une recette', () => {
  const u = player(); for (const [sp, t] of [['mousselin', 0], ['opalisse', 1]]) { const cu = digling(u, sp, t); if (t) explore.updateSettings({ test: { enabled: true }, go: 'GO', note: 'test #229' }); err(() => depart(u, cu, CAVE), 'bad_zone'); assert.strictEqual(state(u, cu).world, undefined); }
  const ids = [...worlds.RESOURCE_IDS]; assert.deepStrictEqual(ids, ['glace_antique', 'eclat_etoile_noel']);
  for (const id of ids) { assert.ok(!monuments.materials().has(id)); err(() => explore.updateSettings({ zones: [{ id: 'lisiere', names: { fr: 'L' }, rewards: [{ item: id, min: 1, max: 1 }] }] }), 'exclusive_item'); }
  const recipes = JSON.stringify([alchemy.settings().recipes, potions.settings().recipes, leather.settings().recipes, village.catalog().map(x => x.recipe)]); for (const id of ids) assert.ok(!recipes.includes(id), id);
});

test('grotte réelle : Niviko combat et gagne la même XP que les autres', () => {
  const u = player(), n = digling(u), C = require('../server/wildCaveData').CAVES[0], real = previews.access; setXp(n, 0);
  previews.access = (k, id) => (k === 'wild_caves' ? { allowed: true, sandbox: false } : real(k, id));
  try {
    assert.ok(cave.start(u, { caveId: C.id, stageId: C.stages[0].id, creatureUuid: n, requestId: rid() }).battle); err(() => depart(u, n, 'lisiere'), 'in_cave'); err(() => depart(u, n, CAVE), 'in_cave');
  } finally { previews.access = real; }
  assert.strictEqual(training.caveWon(u, { scope: 'real', uuid: `b-${u}`, creature_uuid: n }).xp, training.settings().xp.cave);
});

test('interrupteurs : chacun son arrêt ; sortie engagée récupérable ; réglages anciens relus, repos commun à tous', () => {
  const u = player(), n = digling(u), m = digling(u, 'mousselin'), legacy = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data); legacy.givre.staminaRegenPerHour = 30;
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(legacy)); assert.strictEqual('staminaRegenPerHour' in explore.settings().givre, false);
  for (const cu of [n, m]) c().prepare('UPDATE creatures SET stamina = 0, stamina_ms = ? WHERE uuid = ?').run(clock, cu); clock += HOUR; assert.deepStrictEqual([state(u, n).stamina, state(u, m).stamina], [20, 20]); rest(n);
  depart(u, n, CAVE); explore.updateSettings({ givre: { enabled: false } }); clock += 16 * MIN; assert.strictEqual(claim(u, n).loot.glace_antique, 1);
  assert.strictEqual(state(u, n).world, undefined); rest(n); err(() => depart(u, n, CAVE), 'givre_off'); trip(u, n, 'lisiere');
  explore.updateSettings({ givre: { enabled: true }, normal: { enabled: false } }); const v = state(u, n); assert.deepStrictEqual([v.mode, v.zones, v.world.id, v.rules.durationMinutes], ['world', [], 'givre', 15]); assert.strictEqual(state(u, m), null);
  rest(n); err(() => depart(u, n, 'lisiere'), 'explore_soon'); depart(u, n, GLADE); assert.deepStrictEqual([creatures.woodSource(u).open, creatures.woodSource(u).creature], [true, true]);
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #229' });
});

test('registre : données complètes et uniques, images présentes, aucune espèce nommée dans le moteur ; individu intact', () => {
  const zones = worlds.WORLDS.flatMap(w => w.zones), ordinary = [...explore.startZones(), ...require('../server/adventureData').PLACES].map(z => z.id);
  assert.strictEqual(new Set([...zones.map(z => z.id), ...ordinary]).size, zones.length + ordinary.length); assert.strictEqual(new Set(worlds.WORLDS.map(w => w.speciesId)).size, worlds.WORLDS.length);
  for (const w of worlds.WORLDS) {
    assert.ok(!['test', 'normal', 'adventure', 'world', 'forage', 'harvest', 'zones'].includes(w.id)); assert.ok(w.xpKey in training.settings().xp); assert.strictEqual(w.defaults.enabled, false);
    for (const x of [w, ...w.zones, ...w.resources]) for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(x.names[l]);
    for (const f of [...w.zones.flatMap(z => [z.image, z.thumb]), ...w.resources.map(r => r.image)]) assert.ok(fs.existsSync(path.join(PUB, f)), f);
    for (const z of w.zones) for (const r of z.rewards) assert.ok(worlds.RESOURCE_IDS.has(r.item));
  }
  assert.ok(!/givrelutin/.test(fs.readFileSync(path.join(__dirname, '..', 'server', 'creatureExplore.js'), 'utf8')));
  const u = player(), n = digling(u), keep = r => { const { stamina, stamina_ms, xp: _x, level, ...o } = r; return o; }, was = keep(row(n)); trip(u, n, 'lisiere'); trip(u, n, CAVE); assert.deepStrictEqual(keep(row(n)), was);
});
