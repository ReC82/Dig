/**
 * #279 — climats du jour, résistance, maladies et Pharmacie : calendrier de Bruxelles, risque figé au départ et tiré une seule fois, butin intact, guérison
 * gratuite (hors ligne compris), blocages, remèdes sans débit perdu, arrêt global, ouverture unique, réglages, 200 Diglings, et rien pour les anciennes sorties.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-climate-279-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const training  = require('../server/training');
const climate   = require('../server/climate');
const pharmacy  = require('../server/pharmacy');
const trips     = require('../server/tripHistory');
const PUB = path.join(__dirname, '..', 'public'), MIN = 60_000, HOUR = 3_600_000;
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => { let got = 'aucun refus'; try { fn(); } catch (e) { got = e.code ?? e.message; } assert.strictEqual(got, code); };
const realNow = Date.now; let clock = Date.parse('2026-12-31T09:00:00Z'), user, zone;

function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], [training.TYPE, 18, 12, 2], ['pharmacie', 16, 12, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, '2026-01-01 00:00:00')").run(id, t, x, y, w, w);
  return id;
}
const digling = (u, species = 'mousselin') => { const id = crypto.randomUUID(); c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
  VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(id, crypto.randomUUID(), species, u, u); return id; };
const rows = (sql, ...a) => c().prepare(sql).all(...a), give = (u, items) => { for (const [k, q] of Object.entries(items)) monuments.adjustStock('real', u, k, q, { kind: 'admin', ref: 'seed' }); };
const paramsOf = d => JSON.parse(c().prepare('SELECT params FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(d).params);
const go = (u, d) => explore.depart(u, { creatureUuid: d, zoneId: zone, requestId: rid() });
const back = (u, d, requestId = rid()) => explore.claim(u, { creatureUuid: d, requestId });
/** Sortie complète, tirage imposé : vrai = malade s'il court un risque. */
function trip(u, d, sick) { climate._setRand(() => (sick ? 0 : 9_999)); go(u, d); clock += 31 * MIN; return back(u, d).result; }
/** Amène l'horloge au matin du prochain jour où ce climat règne. */
function toClimate(id) { let n = climate.dayOf(clock).n; do n++; while (climate.climateOn(n).id !== id); clock = Date.parse('2026-12-31T09:00:00Z') + n * 24 * HOUR; }
const vet = name => { const u = newUser(name), d = digling(u); for (let i = 0; i < 3; i++) { trip(u, d, true); clock += 3 * HOUR; } return { u, d }; };

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/leather').init(); training.init(); require('../server/orchard').init(); climate.init(); pharmacy.init(); require('../server/alchemy').init(); require('../server/iconStudio').init(); creatures.init(); explore.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'leather', 'training', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 279' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224', 'hidden225'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 279' });
  explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205'));
  user = newUser('joueur'); zone = explore.trialTrip('mousselin', [], () => 0).zone.id;
});
test.after(() => { Date.now = realNow; climate._setRand(null); });

test('fermé : ni climat, ni risque, ni pharmacie ; ouverture unique pour tous, OFF du panel respecté', () => {
  const d = digling(user); assert.deepStrictEqual([climate.view(user), climate.health(d), pharmacy.villageView(user)], [null, null, null]);
  go(user, d); assert.strictEqual(paramsOf(d).climate, undefined, 'sortie partie avant l\'ouverture');
  assert.deepStrictEqual(climate.applyOpening().done, { climates: 'public' }); assert.strictEqual(climate.applyOpening(), null);
  climate._setRand(() => 0); clock += 31 * MIN; assert.strictEqual(back(user, d).result.sick, undefined, 'ancienne sortie : jamais de maladie'); assert.deepStrictEqual(rows('SELECT * FROM climate_rolls'), []);
  previews.updateSettings('climates', { mode: 'off' }); assert.strictEqual(climate.applyOpening(), null); assert.strictEqual(climate.open(user), false);
  previews.updateSettings('climates', { mode: 'public', go: 'GO', note: 'test 279' }); assert.strictEqual(climate.open(user), true);
});

test('calendrier : minuit de Bruxelles, neuf climats par cycle, jamais deux jours de suite, même réponse partout', () => {
  const at = s => climate.climateAt(Date.parse(s)).id;
  assert.strictEqual(at('2027-01-10T22:59:59.999Z'), at('2027-01-10T00:00:00Z')); assert.strictEqual(climate.dayOf(Date.parse('2027-01-10T23:00:00Z')).key, '2027-01-11');
  assert.strictEqual(climate.dayOf(Date.parse('2027-07-10T21:59:59Z')).key, '2027-07-10'); assert.strictEqual(climate.dayOf(Date.parse('2027-07-10T22:00:00Z')).key, '2027-07-11');   // heure d'été
  assert.deepStrictEqual([climate.dayOf(Date.parse('2027-03-28T12:00:00Z')).n - climate.dayOf(Date.parse('2027-03-27T12:00:00Z')).n, climate.dayOf(Date.parse('2027-10-31T12:00:00Z')).n - climate.dayOf(Date.parse('2027-10-30T12:00:00Z')).n], [1, 1], 'changements d\'heure');
  const year = Array.from({ length: 9 * 60 }, (_, n) => climate.climateOn(n).id), count = {};
  year.forEach((id, i) => { count[id] = (count[id] ?? 0) + 1; if (i) assert.notStrictEqual(id, year[i - 1]); });
  assert.deepStrictEqual(Object.values(count), Array(9).fill(60)); assert.strictEqual(new Set(Object.values(climate.DEFAULTS.affinity)).size, 9);
  const types = new Set(creatures.types().map(t => t.id)); for (const x of climate.CLIMATES) assert.ok(types.has(x.type), x.type);
  const v = climate.view(user); assert.strictEqual(v.today.id, climate.climateAt(clock).id); assert.strictEqual(clock + v.changesInMs, Date.parse('2026-12-31T23:00:00Z')); assert.notStrictEqual(v.today.id, v.tomorrow.id);
});

test('résistance : stable, bornée, sans effet de rareté ; risque ≈ 6 % × (1 − résistance), zéro pour les autres types', () => {
  const sp = creatures.speciesView('mousselin', false), of = (uuid, level = 1, x = sp) => climate.resistance({ uuid, level, sp: x });
  const all = Array.from({ length: 200 }, () => of(crypto.randomUUID())), one = crypto.randomUUID();
  assert.deepStrictEqual(of(one), of(one)); for (const r of all) assert.ok(r.value >= 0 && r.value <= 40 && Math.abs(r.own) <= 3); assert.ok(new Set(all.map(r => r.own)).size > 3);
  assert.deepStrictEqual(of(one, 1, { ...sp, rarity: 'legendaire' }), of(one)); assert.strictEqual(of(one, 10).value, of(one).value + 9);
  assert.deepStrictEqual([0, 10, 40].map(r => climate.chanceBp(r)), [600, 540, 360]);
});

test('sortie : premières sorties protégées, risque figé au départ, un seul tirage, butin et XP intacts', () => {
  const u = newUser('sortie'), d = digling(u); toClimate('cendres');
  for (let i = 3; i > 0; i--) { assert.deepStrictEqual([climate.view(u).newcomerLeft, climate.health(d).safe, climate.health(d).pct], [i, 'new', 0]); assert.strictEqual(trip(u, d, true).sick, undefined); clock += 2 * HOUR; }
  toClimate('gel'); assert.deepStrictEqual([climate.health(d).fragile, climate.health(d).pct], [false, 0]); assert.strictEqual(trip(u, d, true).sick, undefined);
  toClimate('cendres'); const h = climate.health(d); assert.ok(h.fragile && h.pct > 3 && h.pct < 6); assert.strictEqual(h.pct, climate.chanceBp(h.resist.value) / 100);
  go(u, d); const p = paramsOf(d).climate; assert.deepStrictEqual(p, { id: 'cendres', bp: Math.round(h.pct * 100), resist: h.resist.value, heal: 120 });
  climate.updateSettings({ basePct: 25, healMinutes: 700 }); clock += 31 * MIN; let asked = 0; climate._setRand(n => { asked++; assert.strictEqual(n, 10_000); return p.bp - 1; });
  const loot = JSON.parse(c().prepare("SELECT loot FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(d).loot), key = rid(), r = back(u, d, key).result;
  assert.deepStrictEqual([r.sick.climate, r.loot, !!r.gain, asked], ['cendres', loot, true, 1]);
  assert.deepStrictEqual(back(u, d, key).result.sick.climate, 'cendres'); err(() => back(u, d), 'nothing_to_claim'); assert.strictEqual(asked, 1, 'renvoi ou second appareil : pas de second tirage');
  const row = rows('SELECT * FROM climate_rolls WHERE creature_uuid = ? ORDER BY exploration_id DESC', d)[0]; assert.strictEqual(row.until_ms - row.started_ms, 120 * MIN, 'durée du départ');
  assert.throws(() => c().prepare('UPDATE climate_rolls SET sick = 0 WHERE exploration_id = ?').run(row.exploration_id), /définitif/);
  climate.updateSettings({ basePct: 6, healMinutes: 120 });
});

test('malade : ni sortie, ni combat, ni séance ; énergie qui remonte ; guérison à l\'heure exacte, même récupéré très tard', () => {
  const { u, d } = vet('malade'); toClimate('cendres'); const r = trip(u, d, true), end = r.sick.endsAt, h = climate.health(d); assert.strictEqual(h.sick.leftMs, end - clock);
  const x = explore.restOf(d, 10, clock); assert.deepStrictEqual([x.state, x.readyInMs], ['sick', end - clock]);
  err(() => go(u, d), 'sick'); err(() => explore.spendForCave(d, 10, clock), 'sick');
  const V = () => village.playerView(u); err(() => training.start(u, { creatureUuid: d, program: training.settings().programs ? Object.keys(training.settings().programs)[0] : 'court', requestId: rid(), expectRev: V().rev }), 'train_sick'); assert.strictEqual(V().training.diglings[0].state, 'sick');
  const before = explore.restOf(d, 10, clock).stamina; clock = end - 1; assert.ok(explore.restOf(d, 10, clock).stamina > before); err(() => go(u, d), 'sick'); clock = end; assert.strictEqual(climate.health(d).sick, null);
  assert.strictEqual(climate.health(d).safe, 'had', 'un épisode par jour'); assert.strictEqual(trip(u, d, true).sick, undefined);
  toClimate('cendres'); climate._setRand(() => 0); go(u, d); clock += 10 * HOUR; assert.strictEqual(back(u, d).result.sick, undefined, 'maladie déjà finie pendant l\'absence'); assert.strictEqual(explore.restOf(d, 10, clock).state, 'ready');
  const t = trips.history(u, {}).trips.find(q => q.sick); assert.ok(t && t.sick.leftMs === 0);
});

test('Pharmacie : recettes ordinaires, un lot, débit atomique, échéance, plafond, double récupération', () => {
  for (const r of Object.values(pharmacy.DEFAULTS.recipes)) { assert.ok(r.minutes >= 5 && r.minutes <= 15); for (const m of Object.keys(r.materials)) assert.ok(pharmacy.isIngredient(m), m); }
  assert.deepStrictEqual(pharmacy.REMEDIES.flatMap(r => r.treats).sort(), climate.CLIMATES.map(x => x.id).sort());
  const u = newUser('pharmacie'), V = () => village.playerView(u), P = () => V().pharmacy, start = (remedy, more = {}) => pharmacy.start(u, { remedy, requestId: rid(), expectRev: V().rev, ...more }), take = (b = {}) => pharmacy.collect(u, { requestId: rid(), expectRev: V().rev, ...b });
  err(() => start('sirop_rosee'), 'missing'); assert.strictEqual(P().job, null); give(u, { roseau: 20, charbon: 20 }); const key = rid(), rev = V().rev;
  pharmacy.start(u, { remedy: 'sirop_rosee', requestId: key, expectRev: rev }); pharmacy.start(u, { remedy: 'sirop_rosee', requestId: key, expectRev: rev }); assert.strictEqual(monuments.stockOf('real', u).roseau, 18, 'double clic : un seul débit');
  err(() => start('sirop_rosee'), 'pharmacy_busy'); const job = P().job; clock = job.endsAt - 1; err(() => take(), 'pharmacy_wait'); clock++; take({ batchId: job.id }); err(() => take({ batchId: job.id }), 'pharmacy_empty'); assert.strictEqual(pharmacy.stockOf(u).sirop_rosee, 1);
  give(u, { sirop_rosee: 4 }); err(() => start('sirop_rosee'), 'pharmacy_full'); err(() => start('sirop_rosee', { version: 99 }), 'recipe_changed'); err(() => start('inconnu'), 'bad_recipe'); assert.strictEqual(monuments.stockOf('real', u).roseau, 18);
  c().prepare("DELETE FROM village_buildings WHERE user_id = ? AND type = 'pharmacie'").run(u); err(() => start('baume_tempere'), 'pharmacy_required');
});

test('soin : bon remède seulement, aucun débit sur refus, une fois, sans Pharmacie ; Digling d\'un autre refusé', () => {
  const { u, d } = vet('soin'), heal = (b = {}, who = u) => pharmacy.heal(who, { creatureUuid: d, requestId: rid(), ...b }), stock = () => pharmacy.stockOf(u); give(u, { baume_tempere: 1 });
  err(() => heal(), 'not_sick'); toClimate('cendres'); trip(u, d, true); err(() => heal(), 'no_remedy'); err(() => heal({ remedy: 'baume_tempere' }), 'wrong_remedy'); assert.deepStrictEqual(stock(), { baume_tempere: 1, sirop_rosee: 0, onguent_pierre: 0 });
  give(u, { sirop_rosee: 2 }); c().prepare("DELETE FROM village_buildings WHERE user_id = ? AND type = 'pharmacie'").run(u); assert.throws(() => heal({}, user));
  const xp = c().prepare('SELECT * FROM creatures WHERE uuid = ?').get(d), key = rid(); assert.strictEqual(heal({ requestId: key }).result.healed, true); heal({ requestId: key }); err(() => heal(), 'not_sick'); assert.strictEqual(stock().sirop_rosee, 1);
  assert.deepStrictEqual(c().prepare('SELECT * FROM creatures WHERE uuid = ?').get(d), xp, 'soin : rien d\'autre ne change'); assert.strictEqual(explore.restOf(d, 1, clock).state, 'ready'); assert.strictEqual(trips.history(u, {}).trips.find(t => t.sick).sick.by, 'remedy');
});

test('arrêt : plus de risque et malades libérés, stocks et historique gardés ; drapeau OFF : rien de bloquant', () => {
  const { u, d } = vet('arret'); give(u, { sirop_rosee: 2 }); toClimate('cendres'); trip(u, d, true); assert.strictEqual(climate.updateSettings({ risk: false }).released, 1);
  assert.deepStrictEqual([climate.health(d).sick, climate.view(u).risk, pharmacy.stockOf(u).sirop_rosee], [null, false, 2]); clock += 2 * HOUR; toClimate('cendres'); assert.strictEqual(climate.health(d).safe, 'off'); assert.strictEqual(trip(u, d, true).sick, undefined);
  climate.updateSettings({ risk: true }); toClimate('cendres'); trip(u, d, true); assert.ok(climate.sickMs(d) > 0); previews.updateSettings('climates', { mode: 'off' });
  assert.deepStrictEqual([climate.sickMs(d), climate.view(u), explore.restOf(d, 1, clock).state], [0, null, 'ready']); err(() => pharmacy.heal(u, { creatureUuid: d, requestId: rid() }), 'pharmacy_off');
  previews.updateSettings('climates', { mode: 'public', go: 'GO', note: 'test 279' });
});

test('panel : bornes, neuf types toujours couverts, calendrier à partir de demain, recettes sans graine ni monnaie', () => {
  const today = climate.dayOf(clock), next = climate.dayOf(clock + 24 * HOUR), other = climate.CLIMATES.find(x => x.id !== climate.climateOn(next.n).id).id;
  for (const b of [{ basePct: 90 }, { healMinutes: 1 }, { risk: 'oui' }, { resist: { profile: { inconnu: 3 } } }, { resist: { species: { inconnue: 3 } } }]) err(() => climate.updateSettings(b), 'bad_setting');
  err(() => climate.updateSettings({ affinity: { gel: 'eau' } }), 'bad_affinity'); climate.updateSettings({ affinity: { gel: 'eau', secheresse: 'feu' } }); climate.updateSettings({ affinity: { gel: 'feu', secheresse: 'eau' } });
  err(() => climate.updateSettings({ calendar: { [today.key]: other } }), 'bad_day'); err(() => climate.updateSettings({ calendar: { '2027-02-31': other } }), 'bad_day');
  climate.updateSettings({ calendar: { [next.key]: other } }); assert.strictEqual(climate.view(user).tomorrow.id, other); climate.updateSettings({ calendar: { [next.key]: null } }); assert.notStrictEqual(climate.view(user).tomorrow.id, other);
  for (const m of ['graine_ble', 'gems', 'coins', 'inconnu']) assert.throws(() => pharmacy.updateSettings({ recipes: { baume_tempere: { materials: { [m]: 1 } } } }), e => e.status === 400, m);
  assert.strictEqual(pharmacy.updateSettings({ maxOwned: 6 }).changed, true); pharmacy.updateSettings({ maxOwned: 5 }); assert.strictEqual(climate.adminView().days.length, 18);
});

test('200 Diglings : fréquence proche du risque affiché, vue du joueur rapide', () => {
  const u = newUser('grand'), ds = Array.from({ length: 200 }, () => digling(u)); clock += HOUR; for (let i = 0; i < 3; i++) { toClimate('gel'); trip(u, ds[0], false); }
  toClimate('cendres'); let seed = 7; climate._setRand(n => { seed = (seed * 48271) % 2147483647; return seed % n; });
  let expected = 0; for (const d of ds) { expected += climate.health(d).pct / 100; go(u, d); } clock += 31 * MIN; for (const d of ds) back(u, d);
  const sick = rows('SELECT * FROM climate_rolls WHERE user_id = ? AND sick = 1', u).length; assert.ok(expected > 8 && expected < 12, String(expected)); assert.ok(Math.abs(sick - expected) <= 9, `${sick} / ${expected}`);
  const t = performance.now(), v = creatures.playerView(u); assert.ok(performance.now() - t < 2500); assert.strictEqual(v.creatures.filter(x => x.health.sick).length, sick); assert.ok(v.climate.today);
});

test('écran : cinq langues complètes, images présentes, modules chargés', () => {
  const T = require('../public/js/climate')._txt, keys = Object.keys(T.fr).sort(), vars = s => (s.match(/\{\w+\}/g) || []).filter(x => !/DIGLING/.test(x)).sort().join();
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.strictEqual(vars(T[l][k]), vars(T.fr[k]), `${l}.${k}`); }
  for (const x of climate.CLIMATES) { assert.ok(fs.existsSync(path.join(PUB, x.image)), x.image); for (const o of [x.names, x.ill, x.why]) assert.deepStrictEqual(Object.keys(o), ['fr', 'en', 'nl', 'es', 'it']); }
  for (const r of pharmacy.REMEDIES) assert.ok(fs.existsSync(path.join(PUB, r.image)));
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); for (const f of ['js/climate.js', 'css/climate.css']) assert.ok(html.includes(f));
});
