/**
 * #170 — Régimes alimentaires par espèce et butins naturels d'expédition (recette seulement).
 *
 *   - catalogue : ids stables, textes, visuels présents, rien de minable ni d'exclusif à Niviko, contrat des graines ;
 *   - régime propre à l'espèce : proposition écrite une fois, choix du panel jamais écrasé, jamais dévoilé avant l'éclosion ;
 *   - compatibilité espèce × régime × lieu ; graine rare possible ; quantités bornées ;
 *   - recette : butin figé au départ, retour hors ligne, une seule récupération, inventaire réel intact ;
 *   - public et Niviko : zones, butins et refus inchangés.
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
  assert.deepStrictEqual(forage.RESOURCES.map(r => r.id), ['baies', 'herbes', 'roseau', 'insectes', 'soie', 'poisson', 'viande', 'cuir', 'graine_roncier', 'graine_roseau',
    'graine_ble', 'ble', 'graine_lampiole', 'lampiole'], 'les 4 derniers : cultures (#171)');
  const reserved = new Set(explore.HOLIDAY_RESOURCES.map(r => r.id));
  for (const r of forage.RESOURCES) {
    assert.ok(!monuments.materials().has(r.id), `${r.id} n'est pas minable`);
    assert.ok(!monuments.resources().has(r.id), `${r.id} absent du catalogue réel (recette seulement)`);
    assert.ok(!reserved.has(r.id));
    for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(r.names[l], `${r.id}.${l}`);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', r.image)), r.image);
    if (r.food === 'seed') {
      assert.deepStrictEqual([r.rarity, Object.keys(r.seed).sort()], ['rare', ['harvest', 'plantId', 'zoneId']]);
      assert.ok(forage.isNatural(r.seed.harvest));
      const zones = Object.entries(forage.DEFAULT_FORAGE.tables).filter(([, t]) => t.some(e => e.item === r.id)).map(([z]) => z);
      assert.deepStrictEqual(zones, r.seed.zoneId ? [r.seed.zoneId] : [], 'graine trouvée dans son lieu, ou nulle part (#171)');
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
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore'), ['cuir', 'insectes', 'soie', 'viande']);
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore/insectivore'), ['insectes', 'soie']);
  assert.deepStrictEqual(foods(c, 'lisiere', 'carnivore/piscivore'), [], 'pas de poisson en forêt');
  assert.deepStrictEqual(foods(c, 'lisiere', 'omnivore'), ['baies', 'graine_roncier', 'herbes', 'insectes', 'soie']);
  assert.deepStrictEqual(foods(c, 'rives_lac', 'carnivore/piscivore'), ['poisson']);
  assert.deepStrictEqual(foods(c, 'rives_lac', 'herbivore'), ['graine_roseau', 'herbes', 'roseau']);
  assert.deepStrictEqual(foods(c, 'lisiere', null), []);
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
  // Piscivore en forêt : le bois du lieu seulement
  explore.updateSettings({ forage: { simulateDiet: 'carnivore/piscivore' } });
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
  assert.deepStrictEqual([x.mode, x.zones.map(z => [z.id, z.rewards]), x.forage], ['givre', explore.GIVRE_ZONES.map(z => [z.id, z.rewards]), undefined]);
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
  assert.deepStrictEqual(a.forage.species.find(s => s.id === 'nacrelle').zones.rives_lac.items.map(i => i.item), ['poisson']);
  explore.updateSettings({ forage: { enabled: false } });
  db.getDb().prepare("DELETE FROM admin_config_decisions WHERE id LIKE 'issue170-forage%'").run();
  assert.match(JSON.stringify(explore.applyOwnerDecisions(DEC())[0].done), /réglé dans le panel/);
  assert.strictEqual(cfg().enabled, false);
  assert.deepStrictEqual(state(owner, testCr).zones.map(z => z.id), ['lisiere']);
});
