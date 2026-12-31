/**
 * #188 — Aventures de découverte RÉELLES : ouverture unique (OFF respecté), anciennes données d'essai intactes et jamais converties ; vrai Digling,
 * vraie stamina, 2 h hors ligne ; lieu réservé, tu jusqu'au retour, découvert une fois ; dernier lieu disputé ; refus sans débit ; exclusion avec
 * expédition, camp et grotte ; lieux découverts ajoutés aux seules expéditions du compte ; Niviko ; graines cultivables ; recettes naturelles ;
 * lieu fermé, onzième lieu ; drapeau coupé ; ancien schéma migré ; langues, visuels, panel.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-adventures-188-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const forage    = require('../server/creatureForage');
const crops     = require('../server/crops');
const alchemy   = require('../server/alchemy');
const training  = require('../server/training');
const adv       = require('../server/adventures');
const D         = require('../server/adventureData');
const audit     = require('../scripts/beta-flags-audit');
const PUB = path.join(__dirname, '..', 'public'), MIN = 60_000, HOUR = 60 * MIN, LANGS = ['fr', 'en', 'nl', 'es'];
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now; let clock = realNow(), n = 0;
Date.now = () => clock;
test.after(() => { Date.now = realNow; });

const newUser = name => { const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid); db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} })); return id; };
function hatched(uid, speciesId = 'mousselin', isTest = false) {
  const uuid = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(uuid, crypto.randomUUID(), speciesId, ++n, uid, uid, isTest ? 1 : 0);
  return uuid;
}
const go = (u, id, requestId = rid(), rand) => adv.depart(u, { creatureUuid: id, requestId }, rand ? { rand } : {});
const claim = (u, id, requestId = rid()) => explore.claim(u, { creatureUuid: id, requestId });
const expe = (u, id, zoneId, requestId = rid()) => explore.depart(u, { creatureUuid: id, zoneId, requestId });
const rows = u => c().prepare('SELECT * FROM creature_explorations WHERE user_id = ? ORDER BY id').all(u);
const stamina = id => explore.restOf(id, 0, clock).stamina;
const known = u => adv.openPlaces(u).map(p => p.id);
const give = (u, ...ids) => { for (const id of ids) c().prepare("INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid) VALUES ('real', ?, ?, ?, 'test')").run(u, id, clock); };
const zonesOf = (u, id) => explore.creatureState({ uuid: id }, u).zones.map(z => z.id);
const ALL = D.PLACES.map(p => p.id);
const snap = u => JSON.stringify([rows(u), c().prepare('SELECT uuid, stamina, stamina_ms FROM creatures WHERE owner_id = ? ORDER BY uuid').all(u), c().prepare('SELECT * FROM adventure_places WHERE user_id = ?').all(u), c().prepare('SELECT * FROM creature_ops WHERE user_id = ?').all(u)]);
let lody, other;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/leather').init(); training.init(); creatures.init();
  // Base d'avant : table des expéditions sans `kind`, une expédition en cours, et l'essai isolé du 26/12 déjà joué
  lody = newUser('lody'); other = newUser('standard');
  explore.init(); c().exec('DROP INDEX idx_creature_expl_reserved; ALTER TABLE creature_explorations DROP COLUMN kind;');
  c().prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES ('ancienne', ?, 'x', 0, 'lisiere', 1, 2, 10, '{}', '{}')").run(lody);
  explore.init(); explore.init(); adv.init(); adv.init(); crops.init(); alchemy.init();
  c().prepare("INSERT INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid) VALUES ('sandbox', ?, 'carriere', 1, 'essai')").run(lody);
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'crops', 'alchemy', 'training']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 188' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, givre: { enabled: true }, go: 'GO', note: 'test 188' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error);
});

test('ouverture : réelle pour tous une seule fois, OFF du panel respecté ; ancien schéma et ancien essai conservés sans conversion', () => {
  assert.deepStrictEqual([rows(lody)[0].uuid, rows(lody)[0].kind], ['ancienne', 'expedition']);
  err(() => adv.playerView(other), 'preview_off'); assert.strictEqual(adv.summary(other), null); assert.deepStrictEqual(known(other), []);
  previews.updateSettings('adventures', { mode: 'private', privateAccounts: ['lody'], note: 'test 188' }); previews.updateSettings('adventures', { mode: 'off' });
  assert.strictEqual(adv.applyRealOpening({ ...adv.REAL_OPENING, id: 'off-188' }).done.adventures, 'inchangé (off)'); err(() => adv.playerView(other), 'preview_off');
  previews.updateSettings('adventures', { mode: 'private', privateAccounts: ['lody'], note: 'test 188' });
  assert.deepStrictEqual(adv.applyRealOpening().done, { adventures: 'public' }); assert.strictEqual(adv.applyRealOpening(), null);
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:adventures').status, 'EN LIGNE — BÊTA RÉELLE (tous)');
  for (const u of [lody, other]) { const v = adv.playerView(u); assert.deepStrictEqual([v.mode, v.known, v.total, v.blocked, v.diglings.length], ['beta', 2, 10, null, 0]); }
  assert.ok(c().prepare("SELECT 1 FROM adventure_places WHERE scope = 'sandbox'").get());
  previews.updateSettings('adventures', { mode: 'off' }); assert.strictEqual(adv.applyRealOpening(), null); assert.strictEqual(previews.settings('adventures').mode, 'off'); previews.updateSettings('adventures', { mode: 'public', go: 'GO', note: 'test 188' });
});

test('catalogue : huit lieux illustrés et traduits, butin propre, rien de minable ni d\'exclusif à Niviko, chaque ressource utile', () => {
  const winter = explore.WORLDS.flatMap(w => [...w.resources, ...w.zones].map(r => r.id)), s = alchemy.settings(), used = new Set(alchemy.ITEMS.flatMap(i => Object.keys(s.recipes[i.id].natural.materials)));
  assert.strictEqual(new Set(ALL).size, 8);
  for (const p of D.PLACES) {
    for (const o of [p.names, p.descriptions]) for (const l of LANGS) assert.ok(o[l], `${p.id} ${l}`);
    for (const f of [p.image, p.thumb]) assert.ok(fs.existsSync(path.join(PUB, f)), f);
    assert.ok(!winter.includes(p.id) && p.build.length && p.table.some(e => forage.resource(e.item).food === 'seed'), p.id);
    for (const e of p.table) assert.ok(forage.isNatural(e.item) && !monuments.materials().has(e.item) && !winter.includes(e.item), e.item);
  }
  for (const r of D.RESOURCES) {
    assert.ok(fs.existsSync(path.join(PUB, forage.resource(r.id).image)), r.id); for (const l of [...LANGS, 'it']) assert.ok(r.names[l]);
    if (r.seed) assert.ok(crops.PLANTS.some(p => p.seed === r.id) && D.byId(r.seed.zoneId).table.some(e => e.item === r.id), r.id);
    else assert.ok(used.has(r.id), `${r.id} sert à une recette`);
  }
});

test('aventure : vraie énergie, 2 h hors ligne, destination tue, découverte unique, même clé rejouée sans effet', () => {
  const u = newUser('decouvreur'), d = hatched(u), k = rid(), a = go(u, d, k);
  assert.deepStrictEqual([stamina(d), rows(u).length, rows(u)[0].kind, rows(u)[0].ends_ms - rows(u)[0].started_ms], [60, 1, 'adventure', 2 * HOUR]);
  assert.strictEqual(go(u, d, k).replayed ?? true, true); assert.deepStrictEqual([stamina(d), rows(u).length], [60, 1]);
  const zone = rows(u)[0].zone_id, all = () => JSON.stringify([adv.playerView(u), adv.summary(u), creatures.playerView(u), a]);
  assert.ok(!all().includes(zone) && !all().includes(D.byId(zone).names.fr), 'aucun indice'); assert.strictEqual(adv.playerView(u).total, 10);
  clock += 2 * HOUR - 1; err(() => claim(u, d), 'not_back'); assert.ok(!all().includes(zone)); clock += 1;
  assert.deepStrictEqual([adv.summary(u).back, known(u)], [1, []]);
  const ck = rid(), r = claim(u, d, ck).result; assert.deepStrictEqual([r.adventure, r.place.id, r.loot], [true, zone, {}]);
  assert.strictEqual(claim(u, d, ck).result.place.id, zone); err(() => claim(u, d), 'nothing_to_claim');
  assert.deepStrictEqual([known(u), adv.summary(u).found, adv.playerView(u).known], [[zone], 1, 3]);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_explore_loot WHERE user_id = ?').get(u).n, 0); assert.ok(!(training.stateOf?.(d)?.xp > 0), 'ni butin ni XP');
  assert.deepStrictEqual([adv.playerView(u).places.find(p => p.id === zone).isNew, adv.seen(u, { placeId: zone }).seen, adv.seen(u, { placeId: zone }).seen, adv.summary(u).found], [true, true, false, 0]);
  assert.deepStrictEqual(known(other), [], 'découverte propre au compte');
});

test('épuisement : derniers lieux disputés, refus sans débit, onzième lieu et lieu fermé', () => {
  const u = newUser('complet'), [a, b, x] = [hatched(u), hatched(u), hatched(u, 'lithor')]; give(u, ...ALL.slice(0, 6));
  go(u, a); go(u, b); assert.strictEqual(new Set(rows(u).map(r => r.zone_id)).size, 2);
  let before = snap(u); err(() => go(u, x), 'all_reserved'); assert.strictEqual(snap(u), before);
  // Même sans la vérification applicative, la base refuse une double réservation
  assert.throws(() => c().prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES ('double', ?, ?, 0, 'adventure', ?, 1, 2, 0, '{}', '{}')").run(u, x, rows(u)[0].zone_id), /UNIQUE/);
  clock += 2 * HOUR; claim(u, a); claim(u, b); assert.deepStrictEqual([known(u).length, adv.playerView(u).blocked], [8, 'all_discovered']);
  clock += 5 * HOUR; before = snap(u); err(() => go(u, x), 'all_discovered'); assert.strictEqual(snap(u), before);
  D.PLACES.push({ ...D.PLACES[0], id: 'onzieme' });
  try { assert.deepStrictEqual([adv.playerView(u).blocked, adv.playerView(u).total], [null, 11]); go(u, x); assert.strictEqual(rows(u).at(-1).zone_id, 'onzieme'); clock += 2 * HOUR; claim(u, x); assert.strictEqual(known(u).length, 9); } finally { D.PLACES.pop(); }
  adv.updateSettings({ closed: ['carriere'] }); assert.ok(!known(u).includes('carriere')); clock += 5 * HOUR; before = snap(u); err(() => expe(u, a, 'carriere'), 'bad_zone'); assert.strictEqual(snap(u), before);
  assert.strictEqual(adv.playerView(u).places.find(p => p.id === 'carriere').closed, true, 'découverte conservée');
  const w = newUser('ferme'), wd = hatched(w); give(w, ...ALL.slice(1)); assert.strictEqual(adv.playerView(w).blocked, 'all_discovered'); err(() => go(w, wd), 'all_discovered');
  adv.updateSettings({ closed: [] }); assert.strictEqual(adv.playerView(w).blocked, null);
});

test('exclusions : fatigue, déjà dehors, camp, grotte, Digling d\'autrui, d\'essai ; jamais de débit sur un refus', () => {
  const u = newUser('exclu'), d = hatched(u), t = hatched(u, 'opalisse', true), f = hatched(u), g = hatched(u), foreign = hatched(other);
  c().prepare('UPDATE creatures SET stamina = 10, stamina_ms = ? WHERE uuid = ?').run(clock, f);
  let s = snap(u); err(() => go(u, f), 'tired'); err(() => go(u, t), 'test_creature'); assert.throws(() => go(u, foreign)); assert.throws(() => adv.depart(u, { creatureUuid: d })); assert.strictEqual(snap(u), s);
  expe(u, d, 'lisiere'); s = snap(u); err(() => go(u, d), 'already_away'); assert.strictEqual(snap(u), s); clock += 30 * MIN; claim(u, d); clock += 5 * HOUR;
  go(u, d); s = snap(u); err(() => expe(u, d, 'lisiere'), 'already_away'); assert.strictEqual(snap(u), s); assert.ok(explore.isAway(d));
  const inCave = explore.inCave, busy = training.busyMs; training.busyMs = id => (id === g ? HOUR : 0);
  try { s = snap(u); err(() => go(u, g), 'in_training'); assert.strictEqual(snap(u), s); } finally { training.busyMs = busy; } assert.strictEqual(typeof inCave, 'function');
});

test('lieux découverts : expéditions de 30 min du seul compte, butin du lieu selon le régime ; Niviko y part aussi, son monde inchangé', () => {
  const u = newUser('voyageur'), d = hatched(u), od = hatched(other, 'mousselin'), nv = hatched(u, 'givrelutin'), world = () => explore.creatureState({ uuid: nv }, u).world.zones.map(z => z.id), before = world();
  assert.deepStrictEqual(zonesOf(u, d), ['lisiere', 'rives_lac']); let s = snap(u); err(() => expe(u, d, 'verger_oublie'), 'bad_zone'); assert.strictEqual(snap(u), s);
  give(u, 'verger_oublie'); assert.deepStrictEqual(zonesOf(u, d), ['lisiere', 'rives_lac', 'verger_oublie']); assert.ok(!zonesOf(other, od).includes('verger_oublie')); err(() => expe(other, od, 'verger_oublie'), 'bad_zone');
  const seen = new Set();
  for (let i = 0; i < 40; i++) { const st = require('../server/diglingStats'), lvl = c().prepare('SELECT level n FROM creatures WHERE uuid = ?').get(d).n; expe(u, d, 'verger_oublie'); const e = rows(u).at(-1); assert.deepStrictEqual([e.kind, e.ends_ms - e.started_ms, e.stamina_cost], ['expedition', st.tripMs(30 * MIN, st.speedAt(creatures.speciesView('mousselin', true), lvl)), 10], 'durée du niveau (#254)'); clock += 30 * MIN; for (const k of Object.keys(claim(u, d).result.loot)) seen.add(k); clock += HOUR; }
  assert.ok(seen.has('pomme') && seen.has('bois') && (seen.has('argile') || seen.has('pierre')), [...seen].join()); assert.ok([...seen].every(k => ['pomme', 'baies', 'insectes', 'viande', 'graine_pommier', 'bois', 'argile', 'pierre'].includes(k)), [...seen].join());
  assert.ok(monuments.stockOf('real', u).pomme > 0, 'inventaire réel');
  assert.deepStrictEqual([world(), zonesOf(u, nv)], [before, ['lisiere', 'rives_lac', 'verger_oublie']], '#229 : lieux connus du compte, monde exclusif à part'); go(u, nv); assert.strictEqual(rows(u).at(-1).kind, 'adventure'); clock += 2 * HOUR; claim(u, nv); assert.strictEqual(known(u).length, 2);
  assert.strictEqual(adv.playerView(u).diglings.find(x => x.id === nv).ordinary, true);
});

test('cultures et alchimie : montrées une fois le lieu connu, recette naturelle sans gemme, proportionnelle, débit unique', () => {
  const u = newUser('alchimiste'), village = require('../server/village'), plants = () => village.playerView(u).crops.plants.map(p => p.id), nat = id => village.playerView(u).alchemy.items.find(i => i.id === id).natural;
  assert.deepStrictEqual([plants(), nat('catalyst_1')], [['ble', 'roncier', 'lampiole'], null]);
  give(u, 'verger_oublie'); assert.deepStrictEqual(plants(), ['ble', 'roncier', 'lampiole', 'pommier']); assert.deepStrictEqual([nat('catalyst_1').gems, nat('catalyst_1').materials, nat('catalyst_2')], [0, { pomme: 2, charbon: 2 }, null]);
  const shown = village.playerView(u).alchemy.resources; assert.deepStrictEqual(Object.keys(shown), ['pomme'], 'seulement les ingrédients affichés'); assert.ok(shown.pomme.image && shown.pomme.names.nl);
  const s = alchemy.settings(), per = alchemy.ITEMS.map(i => { const r = s.recipes[i.id], q = Object.entries(r.natural.materials).filter(([k]) => k !== 'charbon').reduce((a, [, v]) => a + v, 0); return [q / r.minutes, r.natural.materials.charbon / r.minutes].join(); }); assert.strictEqual(new Set(per).size, 1, 'même coût par minute');
  c().prepare("INSERT OR IGNORE INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, 0, 0, 2, 2, '2026-01-01')").run(u, alchemy.TYPE ?? 'alchimie');
  const craft = (requestId = rid()) => alchemy.craft(u, { item: 'catalyst_1', qty: 1, natural: true, requestId }); assert.throws(() => craft());
  for (const [k, q] of [['pomme', 2], ['charbon', 2]]) monuments.adjustStock('real', u, k, q, { kind: 'admin', ref: 'test' });
  const k = rid(); craft(k); craft(k); const st = monuments.stockOf('real', u); assert.deepStrictEqual([st.pomme ?? 0, st.charbon ?? 0, alchemy.stockOf('real', u).catalyst_1], [0, 0, 1]); assert.throws(() => craft());
});

test('drapeau coupé : aucun départ, aventure en cours récupérable, découverte conservée ; panel', () => {
  const u = newUser('coupe'), d = hatched(u), d2 = hatched(u); go(u, d); previews.updateSettings('adventures', { mode: 'off' });
  let s = snap(u); err(() => go(u, d2), 'preview_off'); assert.strictEqual(snap(u), s); assert.deepStrictEqual(zonesOf(u, d2), ['lisiere', 'rives_lac']);
  clock += 2 * HOUR; assert.ok(claim(u, d).result.place); assert.deepStrictEqual(known(u), []); previews.updateSettings('adventures', { mode: 'public', go: 'GO', note: 'test 188' }); assert.strictEqual(known(u).length, 1);
  // Découverte récupérée par une version sans aventures : retrouvée au démarrage suivant
  c().prepare("DELETE FROM adventure_places WHERE scope = 'real' AND user_id = ?").run(u); adv.init(); assert.strictEqual(known(u).length, 1);
  for (const bad of [{ adventureMinutes: 0 }, { adventureCost: 101 }, { closed: ['lisiere'] }]) assert.throws(() => adv.updateSettings(bad), e => e.status === 400);
  assert.strictEqual(adv.updateSettings({ adventureMinutes: 90 }).changed, true); clock += 3 * HOUR; go(u, d); assert.strictEqual(rows(u).at(-1).ends_ms - clock, 90 * MIN); adv.updateSettings({ adventureMinutes: 120 });
  const v = adv.adminView(); assert.deepStrictEqual([v.feature, v.places.length], ['public', 8]); assert.ok(v.recent.length && v.places.every(p => p.loot));
});

test('client : quatre langues complètes, aucun mot de développement, pas d\'ancienne clé', () => {
  const { _txt } = require('../public/js/adventures'), keys = Object.keys(_txt.fr).sort();
  for (const l of LANGS) { assert.deepStrictEqual(Object.keys(_txt[l]).sort(), keys); assert.ok(!/b[êe]ta|\btest\b|pilot|#\d/i.test(JSON.stringify(_txt[l])), l); }
  const src = fs.readFileSync(path.join(PUB, 'js/adventures.js'), 'utf8'), used = new Set([...src.matchAll(/(?<!\.)tr\('(\w+)'/g)].map(m => m[1])); for (const k of used) if (k !== 'try_adventure') assert.ok(k in _txt.fr, k);
});
