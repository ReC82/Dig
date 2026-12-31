/**
 * #283 — bienfaits du climat : barème complet, durée seule touchée et figée au lancement (récolte, récolte longue, découverte, culture, engrais, verger, puits), minuit de
 * Bruxelles, plancher et cumuls, anciennes activités inchangées, arrêts indépendants des maladies, réglages refusés, textes en cinq langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-climate-283-'), 'unit.sqlite');

const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), creatures = require('../server/creatures');
const explore = require('../server/creatureExplore'), adventures = require('../server/adventures'), climate = require('../server/climate'), fx = require('../server/climateEffects'), crops = require('../server/crops'), well = require('../server/well');
const orchard = require('../server/orchard'), compost = require('../server/compost'), sawmill = require('../server/sawmill'), Stats = require('../server/diglingStats'), trips = require('../server/tripHistory'), Grid = require('../public/js/villageGrid');
const MIN = 60_000, HOUR = 3_600_000, DAY = 24 * HOUR, T0 = Date.parse('2026-12-31T09:00:00Z');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), realNow = Date.now;
const err = (fn, code) => { let got = 'aucun refus'; try { fn(); } catch (e) { got = e.code ?? e.message; } assert.strictEqual(got, code); };
let clock = T0, u;
const give = (items, who = u) => { for (const [k, q] of Object.entries(items)) monuments.adjustStock('real', who, k, q, { kind: 'admin', ref: 'seed' }); };
const row = (sql, ...a) => c().prepare(sql).get(...a), stock = () => monuments.stockOf('real', u);
function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [3, 4], [2, 3], [3, 2]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ['puits', 16, 12, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, '2026-01-01 00:00:00')").run(id, t, x, y, w, w);
  return id;
}
/** Espèce ordinaire de ce type. */
const speciesOf = type => c().prepare('SELECT id FROM creature_species ORDER BY id').all().map(r => creatures.speciesView(r.id, true)).find(s => s.typeId === type).id;
const digling = (type, level = 1, who = u) => { const id = crypto.randomUUID(); c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level)
  VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0, ?)`).run(id, crypto.randomUUID(), speciesOf(type), who, who, level); return id; };
const last = d => { const e = row('SELECT * FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC', d); return { ...e, ms: e.ends_ms - e.started_ms, p: JSON.parse(e.params) }; };
const zone = () => explore.settings().zones.find(z => z.status === 'active')?.id ?? 'lisiere';
const go = (d, more = {}) => { explore.depart(u, { creatureUuid: d, zoneId: zone(), requestId: rid(), ...more }); return last(d); };
/** Matin du prochain jour où ce climat règne. */
function toClimate(id) { let n = climate.dayOf(clock).n; do n++; while (climate.climateOn(n).id !== id); clock = T0 + n * DAY; }
const base = () => explore.settings().normal.durationMinutes * MIN, expected = (type, level = 1) => Stats.tripMs(base(), Stats.speedAt(creatures.speciesView(speciesOf(type), false), level));
const V = () => village.playerView(u), act = (mod, fn, body) => mod[fn](u, { requestId: rid(), expectRev: V().rev, ...body }).result, wellId = () => V().buildings.find(b => b.type === 'puits').id;
const s15 = ms => Math.round(ms * 0.85 / 1000) * 1000;

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init();
  crops.init(); orchard.init(); compost.init(); for (const m of ['alchemy', 'chestKeys', 'leather']) require(`../server/${m}`).init(); sawmill.init(); creatures.init(); explore.init();
  for (const m of ['training', 'adventures', 'seals', 'climate', 'pharmacy', 'brotherhoods']) require(`../server/${m}`).init(); trips.init?.();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'smelting', 'chest_keys', 'leather', 'training', 'crops', 'compost', 'orchard', 'sawmill', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 283' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224', 'hidden225'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 283' }); explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205'));
  u = newUser('meteo');
});
test.after(() => { Date.now = realNow; });

test('climats fermés : aucune durée changée, aucune trace', () => {
  assert.strictEqual(climate.open(u), false); const d = digling('glace'); toClimate('gel');
  const e = go(d); assert.deepStrictEqual([e.ms, e.p.weather], [expected('glace'), undefined]);
  assert.deepStrictEqual([V().climate, V().crops.well.durationMs, V().crops.well.plainMs], [null, 30 * MIN, undefined]);
  previews.updateSettings('climates', { mode: 'public', go: 'GO', note: 'test 283' }); assert.strictEqual(last(d).ms, expected('glace'), 'un départ antérieur garde sa durée');
});

test('barème : neuf climats, un bienfait au moins, une récolte par type hors du jour fragile, familles complètes et bornes', () => {
  const D = climate.DEFAULTS, types = climate.CLIMATES.map(x => x.type); assert.deepStrictEqual(Object.keys(D.effects).sort(), climate.CLIMATES.map(x => x.id).sort());
  const harvest = [], found = new Set();
  for (const [id, l] of Object.entries(D.effects)) {
    assert.deepStrictEqual(fx.checkEffects(l, id, types, m => { throw new Error(m); }), l); assert.ok(l.some(e => e.pct < 0));
    for (const e of l) { if (e.on === 'harvest') { harvest.push(e.to); assert.notStrictEqual(e.to, D.affinity[id], `${id} : pas de récolte favorisée pour le type fragile`); } if (e.on === 'discovery') (e.to === 'all' ? types : [e.to]).forEach(t => found.add(t)); }
  }
  assert.deepStrictEqual([harvest.sort(), [...found].sort()], [[...types].sort(), [...types].sort()]);
  assert.strictEqual(Object.values(D.effects).flat().filter(e => e.pct > 0).length, 1, 'une seule gêne : le puits sous le gel');
  const plants = crops.settings().plants; assert.deepStrictEqual(fx.FAMILIES.flatMap(f => f.plants).sort(), [...Object.keys(plants), ...orchard.PLANTS.map(p => p.id)].sort());
});

test('récolte : chaque type, chaque climat ; durée affichée = durée réelle ; butin, XP, énergie et risque inchangés', () => {
  const pets = Object.fromEntries(climate.CLIMATES.map(x => [x.type, digling(x.type)]));
  for (const x of climate.CLIMATES) {
    toClimate(x.id); const v = adventures.playerView(u);
    for (const [type, d] of Object.entries(pets)) {
      const pct = climate.DEFAULTS.effects[x.id].some(e => e.on === 'harvest' && e.to === type) ? -15 : 0, plain = expected(type), seen = v.diglings.find(q => q.id === d);
      assert.deepStrictEqual([seen.tripMs, seen.weatherPct ?? 0, seen.plainMs ?? plain], [pct ? s15(plain) : plain, pct, plain], `${x.id}/${type}`);
      assert.strictEqual(explore.creatureState({ uuid: d }, u).rules.durationMs, seen.tripMs);
    }
  }
  toClimate('gel'); const d = pets.glace, e = go(d, { climate: climate.view(u).key }), plain = go(pets.eau);
  assert.deepStrictEqual([e.ms, e.p.weather, e.p.durationMinutes, e.stamina_cost], [s15(expected('glace')), { id: 'gel', pct: -15, plainMs: expected('glace') }, plain.p.durationMinutes, plain.stamina_cost]);
  assert.deepStrictEqual([e.p.xp, e.p.forage?.findsMin, plain.p.weather], [plain.p.xp, plain.p.forage?.findsMin, undefined]);
  clock = e.ends_ms - 1; err(() => explore.claim(u, { creatureUuid: d, requestId: rid() }), 'not_back'); clock++; explore.claim(u, { creatureUuid: d, requestId: rid() });
  assert.deepStrictEqual(trips.history(u, { creature: d }).trips[0].weather, { pct: -15, names: climate.byId('gel').names });
});

test('vitesse, charge et climat : appliqués une fois, jamais sous 70 % de la durée de base', () => {
  const b = 30 * MIN; toClimate('cendres');
  const t = fx.trip(u, 'harvest', 'air', Stats.tripMs(b, 20, 12), b, clock); assert.deepStrictEqual([t.ms, t.plainMs, t.pct], [s15(Stats.tripMs(b, 20, 12)), Stats.tripMs(b, 20, 12), -15]);
  climate.updateSettings({ effects: { cendres: [{ on: 'harvest', to: 'air', pct: -20 }, { on: 'harvest', to: 'all', pct: -20 }] } });
  assert.strictEqual(fx.pctOf('cendres', 'harvest', 'air', climate.settings()), -20, 'somme bornée'); assert.strictEqual(fx.trip(u, 'harvest', 'air', Stats.tripMs(b, 20), b, clock).ms, 0.7 * b, 'plancher');
  climate.updateSettings({ effects: { cendres: climate.DEFAULTS.effects.cendres } });
});

test('minuit de Bruxelles : la durée est celle du jour du départ, puis ne bouge plus ; durées d\'hier refusées sans débit', () => {
  toClimate('gel'); const d = digling('glace'), midnight = clock + climate.view(u).changesInMs, key = climate.view(u).key; clock = midnight - 1;
  const e = go(d, { climate: key }); assert.strictEqual(e.p.weather.pct, -15); clock = midnight; assert.strictEqual(last(d).ends_ms, e.ends_ms); assert.notStrictEqual(climate.view(u).today.id, 'gel');
  const n = digling('glace'); err(() => go(n, { climate: key }), 'climate_changed'); assert.strictEqual(explore.restOf(n, 10, clock).stamina, 100); assert.ok(go(n).ms >= expected('glace'), 'client ancien : accepté, sans le bienfait d\'hier');
  climate.updateSettings({ effects: { gel: [{ on: 'harvest', to: 'glace', pct: -5 }] } }); assert.strictEqual(last(d).ends_ms, e.ends_ms, 'réglage du panel : sans effet sur une sortie en cours'); climate.updateSettings({ effects: { gel: climate.DEFAULTS.effects.gel } });
});

test('envoi groupé : chacun sa durée ; récolte longue comprise ; renvoi sans second départ', () => {
  toClimate('fournaise'); const a = digling('feu'), b = digling('eau'), body = { creatureUuids: [a, b], zoneId: zone(), requestId: rid(), climate: climate.view(u).key };
  const r = explore.departMany(u, body).result; assert.strictEqual(r.sent.length, 2); assert.deepStrictEqual([last(a).ms, last(b).ms], [s15(expected('feu')), expected('eau')]);
  const id = last(a).id; clock += DAY; try { explore.departMany(u, body); } catch (_) { /* renvoi : aucun nouveau départ */ } assert.strictEqual(last(a).id, id);
  toClimate('fournaise'); const f = digling('feu'), l = adventures.playerView(u).diglings.find(x => x.id === f).long; assert.deepStrictEqual([l.weatherPct, l.durationMs], [-15, s15(l.plainMs)]);
});

test('découverte : par type ou pour tous, sans changer le coût ni le lieu', () => {
  toClimate('fournaise'); const v = adventures.playerView(u), air = digling('air'), eau = digling('eau'), plain = v.rules.adventureMs, w = adventures.playerView(u).diglings;
  assert.deepStrictEqual([w.find(x => x.id === air).advMs, w.find(x => x.id === air).advPct, w.find(x => x.id === eau).advMs], [s15(plain), -15, plain]);
  adventures.depart(u, { creatureUuid: air, requestId: rid(), climate: v.climate.key }); const e = last(air); assert.deepStrictEqual([e.ms, e.p.weather.pct, e.p.durationMinutes * MIN, e.stamina_cost], [s15(plain), -15, plain, v.rules.adventureCost]);
  err(() => adventures.depart(u, { creatureUuid: eau, requestId: rid(), climate: 'gel.0' }), 'climate_changed');
  toClimate('calme'); assert.ok(adventures.playerView(u).diglings.every(x => x.advPct === -10));
});

test('cultures : famille du jour, durée figée à la plantation, eau et engrais inchangés, ancienne culture intacte', () => {
  give({ graine_ble: 3, graine_roseau: 2, seau_eau: 20, engrais: 3 }); toClimate('gel'); act(crops, 'plant', { px: 3, py: 2, plant: 'ble' }); const old = row('SELECT * FROM village_crops ORDER BY id DESC'); assert.strictEqual(old.duration_ms, 240 * MIN);
  toClimate('fournaise'); const p = V().crops.plants.find(x => x.id === 'ble'); assert.deepStrictEqual([p.durationMs, p.plainMs, p.family.id], [204 * MIN, 240 * MIN, 'soleil']); assert.strictEqual(V().crops.plants.find(x => x.id === 'roseau').plainMs, undefined);
  err(() => act(crops, 'plant', { px: 3, py: 4, plant: 'ble', climate: 'gel.0' }), 'climate_changed'); assert.strictEqual(stock().graine_ble, 2);
  const id = act(crops, 'plant', { px: 3, py: 4, plant: 'ble', climate: V().climate.key }).cropId, get = () => V().crops.plots.find(x => x.id === id);
  act(crops, 'water', { cropId: id }); const f = act(crops, 'fertilize', { cropId: id }); assert.deepStrictEqual([f.beforeMs, f.afterMs], [204 * MIN, 204 * MIN * 0.8], '−20 % du temps restant, comme avant');
  toClimate('maree'); assert.deepStrictEqual([get().durationMs, row('SELECT * FROM village_crops WHERE id = ?', old.id)], [204 * MIN, old]); assert.strictEqual(Grid.cropState(get(), clock).state, 'ripe', 'pousse hors ligne');
});

test('verger : pousse et premier lot au jour de plantation, lot suivant au jour de la récolte, base jamais rognée deux fois', () => {
  give({ graine_eclatier: 1, bois: 50, pierre: 50, argile: 50, engrais: 2 }); for (const [k, q] of Object.entries(orchard.settings().recipe.materials ?? {})) give({ [k]: q });
  const id = act(orchard, 'prepare', { px: 2, py: 3 }).orchardId; toClimate('fournaise'); const o = () => row('SELECT * FROM village_orchards WHERE id = ?', id), P = orchard.settings().plants.eclatier;
  act(orchard, 'plant', { orchardId: id, plant: 'eclatier' }); assert.deepStrictEqual([o().grow_ms, o().fruit_ms, o().cycle_fruit_ms], [s15(P.growMinutes * MIN), P.fruitMinutes * MIN, s15(P.fruitMinutes * MIN)]);
  for (let i = 0; i < P.water; i++) act(orchard, 'water', { orchardId: id });
  const ripe = clock + o().grow_ms + o().cycle_fruit_ms, view = () => V().orchard.plots[0]; assert.strictEqual(Grid.orchardState(view(), ripe - 1).state, 'fruiting'); assert.strictEqual(Grid.orchardState(view(), ripe).state, 'ripe');
  toClimate('fournaise'); assert.deepStrictEqual([view().nextFruitMs, view().plainFruitMs], [s15(P.fruitMinutes * MIN), P.fruitMinutes * MIN]);
  assert.strictEqual(act(orchard, 'harvest', { orchardId: id }).nextMs, clock + s15(P.fruitMinutes * MIN)); toClimate('gel'); assert.strictEqual(o().cycle_fruit_ms, s15(P.fruitMinutes * MIN));
  act(orchard, 'harvest', { orchardId: id }); assert.deepStrictEqual([o().cycle_fruit_ms, view().fruitMs], [null, P.fruitMinutes * MIN], 'jour sans effet : durée de base');
});

test('puits : plus court à la marée, plus long au gel, jamais fermé ; seaux et niveau inchangés, seau descendu figé', () => {
  c().prepare("UPDATE village_buildings SET level = 3 WHERE type = 'puits' AND user_id = ?").run(u);
  for (const [id, ms] of [['maree', 24], ['gel', 36], ['fremissement', 27], ['calme', 30]]) {
    toClimate(id); const w = V().crops.well; assert.deepStrictEqual([w.durationMs, w.enabled, w.qty], [ms * MIN, true, 3], id); const before = stock().seau_eau ?? 0;
    const r = act(well, 'lower', { buildingId: wellId(), climate: V().climate.key }); assert.deepStrictEqual([r.readyMs - clock, r.qty], [ms * MIN, 3]);
    climate.updateSettings({ banes: false, boons: false }); clock = r.readyMs - 1; err(() => act(well, 'raise', { buildingId: wellId() }), 'well_wait'); clock++; climate.updateSettings({ banes: true, boons: true });
    act(well, 'raise', { buildingId: wellId() }); assert.strictEqual(stock().seau_eau, before + 3);
  }
});

test('panel : bienfaits et gênes coupés séparément, maladies intactes ; valeurs hors bornes refusées en entier', () => {
  toClimate('gel'); const pct = () => climate.view(u).today.effects.map(e => e.pct); assert.deepStrictEqual(pct(), [-15, -15, -15, 20]);
  climate.updateSettings({ banes: false }); assert.deepStrictEqual([pct(), V().crops.well.durationMs, climate.view(u).risk], [[-15, -15, -15], 30 * MIN, true]); climate.updateSettings({ boons: false, banes: true }); assert.deepStrictEqual(pct(), [20]);
  climate.updateSettings({ boons: true, risk: false }); assert.deepStrictEqual([pct().length, climate.view(u).risk], [4, false]); climate.updateSettings({ risk: true });
  const was = climate.settings(), bad = l => err(() => climate.updateSettings({ effects: { gel: l } }), 'bad_setting'), ok = { on: 'harvest', to: 'glace', pct: -15 };
  for (const l of [null, [], [{ ...ok, pct: 10 }], [{ ...ok, pct: -21 }], [{ ...ok, pct: -1.5 }], [{ ...ok, pct: 0 }], [{ ...ok, on: 'coins' }], [{ ...ok, to: 'soleil' }], [{ on: 'plants', to: 'glace', pct: -5 }], [ok, ok], Array(7).fill(ok)]) bad(l);
  err(() => climate.updateSettings({ effects: { pluie: [ok] } }), 'bad_setting'); err(() => climate.updateSettings({ boons: 'oui' }), 'bad_setting'); assert.deepStrictEqual(climate.settings(), was);
  const a = climate.adminView(); assert.deepStrictEqual([a.effects.samples.harvest, a.effects.limits.pct, a.effects.families.length], [30 * MIN, 20, 3]);
});

test('écrans : cinq langues au complet, noms des cibles, bienfaits d\'abord', () => {
  toClimate('gel'); const v = climate.view(u); for (const e of [...v.today.effects, ...v.tomorrow.effects]) if (e.to) for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(e.to.names[l], `${e.on} ${l}`);
  const T = require('../public/js/climate.js')._txt, keys = Object.keys(T.fr).sort(); for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l);
  for (const k of keys.filter(k => /^fx_|climate_changed/.test(k))) { const vars = s => (s.match(/\{\w+\}/g) ?? []).sort(); for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(vars(T[l][k]), vars(T.fr[k]), `${l}.${k}`); }
  assert.match(fs.readFileSync(path.join(__dirname, '../public/js/village.js'), 'utf8'), /climate_changed/);
});
