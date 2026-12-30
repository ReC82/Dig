/**
 * #170 — Régimes alimentaires par espèce et butins naturels d'expédition (recette ; public fermé jusqu'à openPublicForage).
 *
 *   - catalogue : ids stables, textes, visuels présents, rien de minable ni d'exclusif à Niviko, contrat des graines ;
 *   - régime propre à l'espèce : proposition écrite une fois, choix du panel jamais écrasé, jamais dévoilé avant l'éclosion ;
 *   - compatibilité espèce × régime × lieu ; graine rare possible ; quantités bornées ;
 *   - recette : butin figé au départ, retour hors ligne, une seule récupération, inventaire réel intact ;
 *   - public fermé et Niviko : zones, butins et refus inchangés ;
 *   - ouverture publique (appelée par #171) : verrouillée sans cultures, crédit réel unique, OFF respecté, recette isolée.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-forage-170-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');
const forage       = require('../server/creatureForage');
const crops        = require('../server/crops');

const MIN = 60_000;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.kind === 'openForage');
const DIET = () => creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170');
const stockAll = u => JSON.stringify(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(u));
const foods = (cfg, zone, key) => { const c = forage.compatible(cfg, zone, key); return [...c.finds, ...c.seeds].map(x => x.item).sort(); };
const cfg = () => explore.settings().forage;

let owner, testCr, pub, pubCr, niv, nivCr;
const newUser = n => Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(n, 'x', '2026-01-01 00:00:00').lastInsertRowid);
function newCreature(u, species, isTest = false) {
  const cu = crypto.randomUUID();
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest ? 1 : 0);
  return cu;
}
const state = (u, cu) => explore.creatureState({ uuid: cu }, u);
const rest = cu => db.getDb().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); creatures.init(); explore.init();
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test #170' });
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, go: 'GO', note: 'test #170' });
  owner = newUser('recette170'); testCr = newCreature(owner, 'opalisse', true);
  pub = newUser('pub170'); pubCr = newCreature(pub, 'fougerol');
  niv = newUser('niv170'); nivCr = newCreature(niv, 'givrelutin');
});
test.after(() => { Date.now = realNow; });

test('catalogue : ids stables, textes, visuels, rien de minable ni d\'exclusif à Niviko, contrat des graines', () => {
  assert.deepStrictEqual(forage.RESOURCES.map(r => r.id), ['baies', 'herbes', 'roseau', 'insectes', 'soie', 'poisson', 'viande', 'cuir', 'croc', 'corne', 'graine_roncier', 'graine_roseau',
    'graine_ble', 'ble', 'graine_lampiole', 'lampiole', ...forage.SEEDS_240.flatMap(id => [id, forage.resource(id).seed.harvest]), ...require('../server/adventureData').RESOURCES.map(r => r.id)], 'puis cultures (#171), plantes de #240 et lieux découverts (#188)');
  const ADV = {}; for (const p of require('../server/adventureData').PLACES) for (const e of p.table) if (e.item.startsWith('graine_')) (ADV[e.item] ??= []).push(p.id);
  const reserved = new Set(explore.WORLDS.flatMap(w => w.resources.map(r => r.id)));
  for (const r of forage.RESOURCES) {
    assert.ok(!monuments.materials().has(r.id), `${r.id} n'est pas minable`);
    assert.ok(!monuments.resources().has(r.id), `${r.id} absent du catalogue réel (recette seulement)`);
    assert.ok(!reserved.has(r.id));
    for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(r.names[l], `${r.id}.${l}`);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', r.image)), r.image);
    if (r.food === 'seed') {
      assert.deepStrictEqual([r.rarity, Object.keys(r.seed).sort()], ['rare', ['harvest', 'plantId', 'zoneId']]);
      assert.ok(forage.isNatural(r.seed.harvest));
      const zones = Object.entries(forage.DEFAULT_PUBLIC.tables).filter(([, t]) => t.some(e => e.item === r.id)).map(([z]) => z);
      // Public : chaque culture de #171 a une source ; une graine sans culture n'est pas distribuée
      assert.deepStrictEqual(zones, { graine_ble: ['lisiere', 'rives_lac'], graine_roncier: ['lisiere'], graine_lampiole: ['rives_lac'] }[r.id]?.concat(ADV[r.id] ?? []) ?? ADV[r.id] ?? [], r.id);
      if (zones.length) assert.ok(zones.includes(r.seed.zoneId) && crops.SEEDS.includes(r.id) && crops.PLANTS.some(p => p.seed === r.id));
    }
  }
  for (const z of forage.TEST_ZONES) for (const f of [z.image, z.thumb]) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', f)), f);
});

test('régimes : proposition par espèce écrite une fois, choix du panel conservé, spécialisation contrôlée', () => {
  creatures.saveSpecies('mousselin', { diet: 'omnivore' }, { actor: 'admin' });
  const r = creatures.applyOwnerDecisions(DIET());
  assert.deepStrictEqual(r[0].done, { lithor: 'omnivore', taupyre: 'carnivore/insectivore', opalisse: 'carnivore/insectivore', mousselin: 'inchangé (omnivore)', givrelutin: 'omnivore', ambrelin: 'herbivore' });
  assert.deepStrictEqual(creatures.applyOwnerDecisions(DIET()), [], 'jamais rejouée');
  creatures.saveSpecies('mousselin', { diet: 'herbivore' }, { actor: 'admin' });
  for (const sp of creatures.species()) assert.ok(forage.diet(forage.dietKey(sp)), `${sp.id} a un régime`);
  assert.deepStrictEqual(creatures.speciesDiet('nacrelle'), { diet: 'carnivore', dietDetail: 'piscivore' });
  err(() => creatures.saveSpecies('fougerol', { dietDetail: 'piscivore' }), 'bad_diet');
  err(() => creatures.saveSpecies('fougerol', { diet: 'pierre' }), 'bad_diet');
  err(() => creatures.saveSpecies('fougerol', { dietDetail: 'constructor' }), 'bad_diet');
  creatures.saveSpecies('cendrako', { diet: 'omnivore' });
  assert.deepStrictEqual(creatures.speciesDiet('cendrako'), { diet: 'omnivore', dietDetail: null }, 'spécialisation retirée avec son régime');
  creatures.saveSpecies('cendrako', { diet: 'carnivore', dietDetail: 'insectivore' });
});

test('affichage : régime sur la fiche d\'un Digling éclos et au bestiaire découvert, jamais pour une espèce cachée', () => {
  // Fiches publiées (en production : décisions #163/#177 avec leurs visuels)
  for (const id of ['fougerol', 'lithor']) db.getDb().prepare("UPDATE creature_species SET catalog_status = 'published', def = json_set(def, '$.bestiary', 'shown') WHERE id = ?").run(id);
  const v = creatures.playerView(pub);
  assert.deepStrictEqual([v.creatures[0].species.diet.id, v.creatures[0].species.diet.names.nl], ['herbivore', 'Herbivoor']);
  const known = v.bestiary.species.filter(s => s.discovered), hidden = v.bestiary.species.filter(s => !s.discovered);
  assert.ok(known.length === 1 && known[0].diet.id === 'herbivore' && hidden.length > 0);
  assert.ok(hidden.every(s => !('diet' in s)), 'aucun indice sur les espèces cachées');
  assert.ok(!('baies' in v.exploreItems), 'butins de recette absents de la vue d\'un joueur public');
});

test('compatibilité régime × lieu, volume égal, quantités bornées, graine rare', () => {
  const c = forage.normalize({});
  assert.deepStrictEqual(foods(c, 'lisiere', 'herbivore'), ['baies', 'graine_roncier', 'herbes']);
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore'), ['cuir', 'graine_roncier', 'insectes', 'soie', 'viande'], 'graines pour tous les régimes (#227)');
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore/insectivore'), ['graine_roncier', 'insectes', 'soie']);
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore/piscivore'), ['graine_roncier'], 'pas de poisson en forêt');
  assert.deepStrictEqual(foods(c, 'lisiere', 'omnivore'), ['baies', 'graine_roncier', 'herbes', 'insectes', 'soie']);
  assert.deepStrictEqual(foods(c, 'rives_lac', 'carnivore/piscivore'), ['graine_roseau', 'poisson', 'roseau'], 'roseaux pour tous les régimes (#253)');
  assert.deepStrictEqual(foods(c, 'rives_lac', 'herbivore'), ['graine_roseau', 'herbes', 'roseau']);
  assert.deepStrictEqual(foods(c, 'lisiere', null), ['graine_roncier']);
  let s = 170;   // générateur déterministe
  const rand = n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };
  for (const zone of Object.keys(c.tables)) for (const key of forage.DIET_KEYS) {
    const pv = forage.preview(c, zone, key), allowed = new Map([...pv.items, ...pv.seeds].map(x => [x.item, x]));
    let seeds = 0;
    for (let i = 0; i < 4000; i++) {
      const loot = forage.roll(c, zone, key, rand);
      for (const [item, q] of Object.entries(loot)) {
        assert.ok(allowed.has(item), `${zone}/${key} : ${item}`);
        assert.ok(q >= 1 && q <= allowed.get(item).max, `${item} ×${q} dans l'aperçu`);
        if (forage.resource(item).food === 'seed') seeds++;
      }
      if (pv.items.length) assert.ok(Object.keys(loot).filter(k => forage.resource(k).food !== 'seed').length >= 1);
      assert.ok(Object.keys(loot).length <= c.finds + 1);
    }
    if (pv.seeds.length) assert.ok(seeds > 120 && seeds < 290, `${zone}/${key} : ${seeds} graines sur 4000 (≈ 5 %)`);
    else assert.strictEqual(seeds, 0);
  }
});

test('fermé avant la décision ; ouverture unique pour la recette seule', () => {
  let x = state(owner, testCr);
  assert.deepStrictEqual([x.zones.map(z => z.id), x.forage], [['lisiere'], undefined]);
  err(() => explore.depart(owner, { creatureUuid: testCr, zoneId: 'rives_lac', requestId: rid() }), 'bad_zone');
  const before = explore.settings();
  const r = explore.applyOwnerDecisions(DEC());
  assert.match(JSON.stringify(r[0].done), /false → true/);
  assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), []);
  const after = explore.settings();
  for (const k of ['test', 'normal', 'givre', 'zones']) assert.deepStrictEqual(after[k], before[k], `${k} inchangé`);
  x = state(owner, testCr);
  assert.deepStrictEqual([x.zones.map(z => z.id), x.forage.diet.detail, x.forage.simulated], [['lisiere', 'rives_lac'], 'insectivore', false]);
  assert.deepStrictEqual(x.zones[0].forage.items.map(i => i.item), ['insectes', 'soie']);
  assert.ok(creatures.playerView(owner).exploreItems.graine_roseau.image);
});

test('recette : figé au départ, retour hors ligne, une seule récupération, inventaire réel intact', () => {
  explore.updateSettings({ forage: { simulateDiet: 'herbivore', seedChancePct: 100 } });
  const x = state(owner, testCr);
  assert.deepStrictEqual([x.forage.diet.id, x.forage.simulated, x.zones[1].forage.seedChancePct], ['herbivore', true, 100]);
  const stock = stockAll(owner);
  const ledger = db.getDb().prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ?').get(owner).n;
  explore.depart(owner, { creatureUuid: testCr, zoneId: 'rives_lac', requestId: rid() });
  const row = db.getDb().prepare("SELECT loot, params FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(testCr);
  assert.strictEqual(state(owner, testCr).current.loot, undefined, 'butin secret jusqu\'au retour');
  explore.updateSettings({ forage: { simulateDiet: 'carnivore', seedChancePct: 5 } });   // sans effet sur la sortie en cours
  travel(26 * 60 * MIN);   // longue absence
  const k = rid();
  const c = explore.claim(owner, { creatureUuid: testCr, requestId: k });
  assert.deepStrictEqual([c.result.test, c.result.credited, c.result.loot], [true, false, JSON.parse(row.loot)]);
  assert.strictEqual(c.result.loot.graine_roseau, 1);
  assert.ok(Object.keys(c.result.loot).every(i => ['herbes', 'roseau', 'graine_roseau'].includes(i)));
  assert.strictEqual(JSON.parse(row.params).forage.diet, 'herbivore');
  assert.deepStrictEqual(explore.claim(owner, { creatureUuid: testCr, requestId: k }).result, c.result);
  err(() => explore.claim(owner, { creatureUuid: testCr, requestId: rid() }), 'nothing_to_claim');
  assert.deepStrictEqual(state(owner, testCr).testLoot, c.result.loot, 'inventaire de recette = une seule sortie');
  assert.strictEqual(state(owner, testCr).testLootLegacy, null, 'jamais classé « ancienne ressource de mine »');
  assert.strictEqual(stockAll(owner), stock);
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ?').get(owner).n, ledger);
  // Piscivore en forêt : le bois du lieu seulement (une graine reste possible pour tous les régimes depuis #227 : 5 % au hasard, exclue ici)
  explore.updateSettings({ forage: { simulateDiet: 'carnivore/piscivore', seedChancePct: 0 } });
  rest(testCr);
  explore.depart(owner, { creatureUuid: testCr, zoneId: 'lisiere', requestId: rid() });
  travel(31 * MIN);
  assert.deepStrictEqual(Object.keys(explore.claim(owner, { creatureUuid: testCr, requestId: rid() }).result.loot), ['bois']);
  explore.updateSettings({ forage: { simulateDiet: null } });
});

test('public et Niviko inchangés : ni lieu de recette, ni butin naturel, ni crédit réel possible', () => {
  let x = state(pub, pubCr);
  assert.deepStrictEqual([x.mode, x.zones.map(z => z.id), x.forage, x.zones[0].forage], ['normal', ['lisiere'], undefined, undefined]);
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'rives_lac', requestId: rid() }), 'bad_zone');
  explore.depart(pub, { creatureUuid: pubCr, zoneId: 'lisiere', requestId: rid() });
  travel(121 * MIN);
  assert.deepStrictEqual(Object.keys(explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }).result.loot), ['bois']);
  x = state(niv, nivCr);
  assert.deepStrictEqual([x.world.id, x.world.zones.map(z => [z.id, z.rewards]), x.zones.map(z => z.id), x.forage], ['givre', explore.WORLDS[0].zones.map(z => [z.id, z.rewards]), ['lisiere'], undefined]);
  explore.depart(niv, { creatureUuid: nivCr, zoneId: 'grotte_givre', requestId: rid() });
  travel(16 * MIN);
  assert.deepStrictEqual(explore.claim(niv, { creatureUuid: nivCr, requestId: rid() }).result.loot, { glace_antique: 1 });
  // Zone publique avec un butin de recette : refusée ; butin réel falsifié : jamais crédité
  const z = explore.settings().zones[0];
  err(() => explore.updateSettings({ zones: [{ ...z, rewards: [{ item: 'baies', min: 1, max: 2 }] }] }), 'recipe_only');
  const now = Date.now(), stock = stockAll(pub);
  db.getDb().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
    VALUES (?, ?, ?, 0, 'lisiere', ?, ?, 40, '{"baies":3,"graine_roncier":1}', '{"mode":"normal"}')`).run(crypto.randomUUID(), pub, pubCr, now - 200 * MIN, now - MIN);
  assert.deepStrictEqual(explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }).result.loot, {});
  assert.strictEqual(stockAll(pub), stock);
});

test('panel : réglages bornés, rien de minable ni d\'exclusif, OFF respecté, aperçu admin', () => {
  const T = l => ({ forage: { tables: { lisiere: l } } });
  for (const item of ['pierre', 'charbon', 'glace_antique', 'bois', 'coins']) err(() => explore.updateSettings(T([{ item, min: 1, max: 1 }])), 'bad_material');
  err(() => explore.updateSettings(T([{ item: 'baies', min: 1, max: 6 }])), 'bad_setting');
  err(() => explore.updateSettings(T([{ item: 'graine_roncier', min: 1, max: 2 }])), 'bad_setting');
  err(() => explore.updateSettings(T([{ item: 'baies', min: 2, max: 1 }])), 'bad_forage');
  err(() => explore.updateSettings({ forage: { tables: { grotte_givre: [] } } }), 'bad_forage');
  err(() => explore.updateSettings({ forage: { finds: 5 } }), 'bad_setting');
  err(() => explore.updateSettings({ forage: { seedChancePct: 101 } }), 'bad_setting');
  err(() => explore.updateSettings({ forage: { simulateDiet: 'vegan' } }), 'bad_diet');
  err(() => explore.updateSettings({ forage: { rarityWeights: { commun: 0, 'peu-commun': 0, rare: 0 } } }), 'bad_setting');
  explore.updateSettings({ forage: { tables: { lisiere: [{ item: 'baies', min: 1, max: 1, rarity: 'rare' }] } } });
  assert.deepStrictEqual(cfg().tables.lisiere, [{ item: 'baies', min: 1, max: 1, rarity: 'rare' }]);
  assert.strictEqual(cfg().tables.rives_lac.length, 5, 'autre lieu conservé');
  const a = explore.adminView();
  assert.deepStrictEqual(a.forage.species.find(s => s.id === 'nacrelle').zones.rives_lac.items.map(i => i.item), ['roseau', 'poisson']);
  explore.updateSettings({ forage: { enabled: false } });
  db.getDb().prepare("DELETE FROM admin_config_decisions WHERE id LIKE 'issue170-forage%'").run();
  assert.match(JSON.stringify(explore.applyOwnerDecisions(DEC())[0].done), /réglé dans le panel/);
  assert.strictEqual(cfg().enabled, false);
  assert.deepStrictEqual(state(owner, testCr).zones.map(z => z.id), ['lisiere']);
});

test('ouverture publique : verrouillée sans cultures, puis unique ; OFF du panel jamais annulé', () => {
  const open = () => explore.openPublicForage({ note: 'GO conjoint', actor: 'décision test' });
  err(open, 'crops_required');
  err(() => explore.updateSettings({ forage: { public: { enabled: true } } }), 'public_locked');
  explore.updateSettings({ forage: { public: { finds: 3, seedChancePct: 25 } } });   // barème réglable avant l'ouverture
  assert.ok(!monuments.resources().has('baies') && !('baies' in explore.itemInfo()));
  const before = explore.settings();
  db.getDb().prepare(`INSERT INTO preview_features (feature_key, mode) VALUES ('crops', 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'`).run();
  assert.strictEqual(previews.settings('crops').mode, 'public', 'simulation de l\'ouverture faite par #171');
  err(() => explore.openPublicForage({}), 'note_required');
  assert.deepStrictEqual(open(), { changed: true, enabled: true });
  assert.deepStrictEqual(open(), { changed: false, enabled: true });
  const after = explore.settings();
  for (const k of ['test', 'normal', 'givre', 'zones']) assert.deepStrictEqual(after[k], before[k], `${k} inchangé`);
  explore.updateSettings({ forage: { public: { enabled: false } } });
  assert.deepStrictEqual(open(), { changed: false, enabled: false }, 'OFF respecté');
  assert.deepStrictEqual(state(pub, pubCr).zones.map(z => z.id), ['lisiere']);
  explore.updateSettings({ forage: { public: { enabled: true } } });
  // Au catalogue commun, mais jamais une ressource du minage (ni vente, ni rune, ni bombe)
  for (const r of forage.RESOURCES) assert.ok(monuments.resources().get(r.id).source === 'nature' && !monuments.materials().has(r.id), r.id);
});

test('public : 2 h, butin selon le régime et le lieu, crédité une seule fois au stock réel ; Niviko exclu', () => {
  rest(pubCr);
  const x = state(pub, pubCr);
  assert.deepStrictEqual([x.mode, x.rules.durationMinutes, x.zones.map(z => z.id), x.forage.diet.id, x.forage.simulated], ['normal', 120, ['lisiere', 'rives_lac'], 'herbivore', false]);
  assert.deepStrictEqual(x.zones.map(z => z.forage.seeds.map(i => i.item)), [['graine_roncier', 'graine_ble'], ['graine_lampiole', 'graine_ble']]);
  assert.deepStrictEqual(x.zones.map(z => z.forage.seeds.map(i => i.pct)), [[12.5, 12.5], [6.25, 18.75]], 'chance affichée = chance de chaque graine ; graine rare trois fois moins fréquente (#253)');
  const stock = () => Object.fromEntries(JSON.parse(stockAll(pub)).map(r => [r.item, r.qty]));
  for (const zone of ['lisiere', 'rives_lac']) {
    rest(pubCr);
    const before = stock(), k = rid();
    explore.depart(pub, { creatureUuid: pubCr, zoneId: zone, requestId: rid() }, { rand: () => 0 });   // tirage minimal : la graine tombe
    if (zone === 'rives_lac') explore.updateSettings({ forage: { public: { enabled: false } } });   // OFF pendant la sortie
    travel(116 * MIN);   // Nature niveau 1 : 2 h / 1,03 = 116 min 30 s (#254)
    err(() => explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }), 'not_back');
    travel(2 * MIN);
    const c = explore.claim(pub, { creatureUuid: pubCr, requestId: k });
    assert.deepStrictEqual(c.result.loot, zone === 'lisiere' ? { bois: 3, baies: 3, graine_roncier: 1 } : { herbes: 3, graine_lampiole: 1 });
    assert.deepStrictEqual([c.result.test, c.result.credited], [false, true]);
    const got = stock();
    for (const [i, q] of Object.entries(c.result.loot)) assert.strictEqual(got[i], (before[i] ?? 0) + q, i);
    assert.deepStrictEqual(explore.claim(pub, { creatureUuid: pubCr, requestId: k }).result, c.result, 'renvoi : même réponse');
    err(() => explore.claim(pub, { creatureUuid: pubCr, requestId: rid() }), 'nothing_to_claim');
    assert.deepStrictEqual(stock(), got, 'aucun double crédit');
  }
  const inv = monuments.playerView(pub).stock.find(i => i.item === 'graine_lampiole');   // OFF : biens conservés et nommés
  assert.deepStrictEqual([inv.qty, inv.names.fr, inv.source], [1, 'Graine de lampiole', 'nature']);
  explore.updateSettings({ forage: { public: { enabled: true } } });
  const n = state(niv, nivCr);
  assert.deepStrictEqual([n.world.zones.map(z => [z.id, z.forage]), n.zones.map(z => z.id), n.forage.diet.id], [explore.WORLDS[0].zones.map(z => [z.id, undefined]), ['lisiere', 'rives_lac'], 'omnivore'], '#229 : son monde sans butin naturel, le reste comme les autres');
});

test('public : recette toujours isolée ; lieu sans rien pour le régime refusé sans débit', () => {
  explore.updateSettings({ forage: { enabled: true, simulateDiet: 'herbivore', seedChancePct: 100 } });
  rest(testCr);
  const before = stockAll(owner);
  explore.depart(owner, { creatureUuid: testCr, zoneId: 'rives_lac', requestId: rid() });
  travel(31 * MIN);
  assert.strictEqual(explore.claim(owner, { creatureUuid: testCr, requestId: rid() }).result.credited, false);
  assert.strictEqual(stockAll(owner), before);
  assert.strictEqual(state(pub, pubCr).forage.simulated, false, 'régime simulé : recette seulement');
  explore.updateSettings({ forage: { public: { tables: { rives_lac: [{ item: 'poisson', min: 1, max: 2 }] } } } });
  rest(pubCr);
  err(() => explore.depart(pub, { creatureUuid: pubCr, zoneId: 'rives_lac', requestId: rid() }), 'nothing_here');
  assert.deepStrictEqual([state(pub, pubCr).stamina, state(pub, pubCr).current], [100, null]);
});
