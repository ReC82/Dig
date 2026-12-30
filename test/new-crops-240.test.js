/**
 * #240 — six plantes propres à DIG! : catalogue, images et textes complets ; décision unique qui ajoute une graine par lieu sans baisser la chance de base des
 * graines existantes ; cycle complet (semer, arroser, engrais, récolter, graine rendue, replanter) sur deux appareils ; recettes de compost et de catalyseur ;
 * aucun indice sur un lieu inconnu ; provenances de l'inventaire.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-crops-240-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), village = require('../server/village'), crops = require('../server/crops'), compost = require('../server/compost');
const alchemy = require('../server/alchemy'), forage = require('../server/creatureForage'), explore = require('../server/creatureExplore'), adv = require('../server/adventures'), Assets = require('../public/js/villageAssets'), Grid = require('../public/js/villageGrid');
const PUB = path.join(__dirname, '..', 'public'), NEW = ['cendrelle', 'radis_ambre', 'perle_marais', 'prismefleur', 'givretille', 'sauge_lune'], ORDINARY = NEW.slice(0, 3), RARE = NEW.slice(3), LANGS = ['fr', 'en', 'nl', 'es', 'it'];
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), MIN = 60_000, err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-30T10:00:00Z'), n = 0;
const v = u => village.playerView(u), own = (u, k) => monuments.stockOf('real', u)[k] ?? 0, put = (u, o) => { for (const [k, q] of Object.entries(o)) monuments.adjustStock('real', u, k, q, { kind: 'admin', ref: rid() }); };
const op = (mod, fn, u, body = {}, opts) => mod[fn](u, { requestId: rid(), expectRev: v(u).rev, ...body }, opts);
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.kind === 'seeds240'), pub = () => forage.publicCfg(explore.settings().forage), pcts = cfg => Object.fromEntries(Object.keys(cfg.tables).map(z => [z, Object.fromEntries(forage.preview(cfg, z, null).seeds.map(s => [s.item, s.pct]))]));
const plants = u => v(u).crops.plants.map(p => p.id), discover = (u, zone) => c().prepare("INSERT INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid) VALUES ('real', ?, ?, ?, 'test')").run(u, zone, clock);
function player(stock = {}) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`np${n++}`, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 5000, coinsCents: 500000, coinSub: 0, walletV: 2, gems: 3, relicFragments: 2, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w, h] of [['maison', 12, 12, 4, 4], ['composteur', 16, 12, 2, 1], ['alchimie', 18, 12, 2, 2]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, h);
  put(id, stock); return id;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); crops.init(); compost.init(); alchemy.init(); require('../server/creatures').init(); explore.init(); adv.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'crops', 'compost', 'alchemy', 'adventures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #240' });
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #240' }); explore.openPublicForage({ note: 'test #240', actor: 'décision test' });
  explore.updateSettings({ forage: { public: { seedChancePct: 6.25, seedZones: forage.SEED_ZONES } } }, { actor: 'décision test' });
  village._setNow(() => clock);
});
test.after(() => { village._setNow(null); crops._setRand(null); });

test('catalogue : graine, récolte et champ illustrés à toutes les tailles, cinq langues, un usage chacune ; plantes existantes inchangées', () => {
  assert.deepStrictEqual(crops.PLANTS.slice(0, 9).map(p => p.id), ['ble', 'roncier', 'lampiole', 'pommier', 'saxifrage', 'champignon', 'roseau', 'racine_doree', 'airelle']); assert.deepStrictEqual(crops.PLANTS.slice(9).map(p => p.id), NEW);
  const seen = new Set();
  for (const id of NEW) {
    const p = crops.PLANTS.find(x => x.id === id), seed = forage.resource(`graine_${id}`), fruit = forage.resource(id);
    assert.deepStrictEqual([p.seed, seed.seed.plantId, seed.seed.harvest, fruit.food], [seed.id, id, id, 'plant']); assert.strictEqual(forage.RARE_SEEDS.has(seed.id), RARE.includes(id));
    for (const o of [p.names, seed.names, fruit.names]) for (const l of LANGS) assert.ok(o[l], `${id} ${l}`);
    for (const r of [seed, fruit]) for (const f of [r.image, r.image.replace('-128', '-256')]) { const b = fs.readFileSync(path.join(PUB, f)); assert.ok(!seen.has(b.toString('base64')), `${f} original`); seen.add(b.toString('base64')); }
    for (const s of ['grow', 'ripe']) for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(PUB, Assets.BASE, `${Assets.cropFile(id, s)}-${z}.webp`)));
    assert.ok(Object.values(ORDINARY.includes(id) ? compost.DEFAULTS.recipes : alchemy.DEFAULTS.recipes).some(r => (r.grown ?? r).materials[id] > 0), `${id} sert`);
  }
});

test('avant la décision : rien n\'est montré ; décision unique : une graine par lieu, aucune graine existante plus rare à aucun niveau, un seul jet', () => {
  const u = player(); assert.deepStrictEqual(plants(u), ['ble', 'roncier', 'lampiole']); const at = b => pcts({ ...pub(), seedBonus: b }), LV = [0, 0.25, 1, 2.25], before = LV.map(at);
  const r = explore.applyOwnerDecisions(DEC()); assert.deepStrictEqual(r[0].done.added, forage.SEEDS_240); assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), [], 'jamais rejouée');
  const after = pcts(pub()); LV.forEach((b, i) => { const now = at(b); for (const z of Object.keys(now)) for (const [item, p] of Object.entries(before[i][z])) assert.ok(now[z][item] >= p - 0.005 && now[z][item] <= p + 1.2, `${z} ${item} +${b} : ${p} → ${now[z][item]}`); });
  for (const id of forage.SEEDS_240) assert.deepStrictEqual(Object.keys(after).filter(z => after[z][id] > 0), [forage.resource(id).seed.zoneId], id);
  for (const z of Object.keys(after)) for (let i = 0; i < 300; i++) assert.ok(Object.entries(forage.roll(pub(), z, 'omnivore', k => crypto.randomInt(k))).filter(([k]) => forage.isSeed(k)).reduce((a, [, q]) => a + q, 0) <= 1);
  assert.deepStrictEqual(plants(u), ['ble', 'roncier', 'lampiole', 'cendrelle', 'radis_ambre'], 'lieux connus de tous');
});

test('réglages du panel respectés : lieu à 0 %, graine déjà ajoutée, taux personnalisé', () => {
  const p = { ...pub(), tables: { ...forage.DEFAULT_PUBLIC.tables, lisiere: [...forage.DEFAULT_PUBLIC.tables.lisiere, { item: 'graine_cendrelle', min: 1, max: 1 }] }, seedZones: { ...forage.SEED_ZONES, rives_lac: 0, marais_lumineux: 60 } }, w = forage.withSeeds(p, forage.SEEDS_240);
  assert.ok(!w.added.includes('graine_cendrelle') && !w.tables.lisiere && w.seedZones.lisiere === undefined); assert.deepStrictEqual([w.seedZones.rives_lac, w.seedZones.marais_lumineux], [0, 100]);
});

test('cycle complet des six plantes : semer, arroser, engrais, récolter sur un seul appareil, graine rendue, champ gardé, replanter', () => {
  for (const id of NEW) {
    const p = crops.settings().plants[id], seed = `graine_${id}`, u = player({ [seed]: 1, seau_eau: p.water, engrais: 1 }), at = { px: 2, py: 3 };
    crops._setRand(() => 0); assert.ok(plants(u).includes(id), 'graine possédée : plante montrée');
    const cropId = op(crops, 'plant', u, { ...at, plant: id }).result.cropId; assert.strictEqual(own(u, seed), 0);
    for (let i = 0; i < p.water; i++) op(crops, 'water', u, { cropId });
    const f = op(crops, 'fertilize', u, { cropId }).result; assert.ok(Math.abs(f.afterMs - p.minutes * MIN * 0.8) <= 2);
    clock += f.afterMs - 1; err(() => op(crops, 'harvest', u, { cropId }), 'not_ripe'); clock += 1; assert.strictEqual(Grid.cropState(v(u).crops.plots[0], clock).state, 'ripe');
    const requestId = rid(), expectRev = v(u).rev, h = crops.harvest(u, { cropId, requestId, expectRev }); assert.deepStrictEqual([h.result.item, h.result.qty, h.result.seed, h.result.seedQty], [id, p.min, seed, 1]);
    assert.strictEqual(crops.harvest(u, { cropId, requestId, expectRev }).duplicate, true); err(() => op(crops, 'harvest', u, { cropId }), 'crop_gone'); assert.deepStrictEqual([own(u, id), own(u, seed)], [p.min, 1]);
    assert.deepStrictEqual(v(u).crops.fields, [at]); op(crops, 'plant', u, { ...at, plant: id }); assert.strictEqual(own(u, seed), 0);
  }
  crops._setRand(null);
});

test('utilité : compost des trois ordinaires, catalyseurs des trois rares ; coût exact ; recettes publiées inchangées', () => {
  const u = player({ radis_ambre: 2, cendrelle: 2, perle_marais: 3, herbes: 3 });
  for (const [recipe, qty, mins] of [['radis', 1, 20], ['braise', 1, 10], ['perles', 2, 30]]) { const before = own(u, 'engrais'), r = op(compost, 'start', u, { recipe }).result; assert.deepStrictEqual([r.qty, r.readyMs - clock], [qty, mins * MIN]); clock = r.readyMs; op(compost, 'collect', u); assert.strictEqual(own(u, 'engrais'), before + qty); }
  assert.deepStrictEqual(['radis_ambre', 'cendrelle', 'perle_marais', 'herbes'].map(k => own(u, k)), [0, 0, 0, 0]);
  const w = player({ prismefleur: 1, givretille: 3, sauge_lune: 6, charbon: 20 }), g = id => v(w).alchemy.items.find(i => i.id === id);
  for (const id of ['catalyst_1', 'catalyst_2', 'catalyst_3']) { assert.ok(g(id).grown); op(alchemy, 'craft', w, { item: id, qty: 1, grown: true }); assert.strictEqual(alchemy.stockOf('real', w)[id], 1); }
  assert.deepStrictEqual([...RARE, 'charbon'].map(k => own(w, k)), [0, 0, 0, 0]); assert.strictEqual(JSON.parse(db.getUserSave(w).data).gems, 3, 'aucune gemme'); assert.throws(() => op(alchemy, 'craft', w, { item: 'catalyst_1', qty: 1, grown: true }));
  const D = alchemy.DEFAULTS.recipes; assert.deepStrictEqual([D.catalyst_1.recipe.gems, D.catalyst_1.natural.materials, compost.DEFAULTS.recipes.herbes.materials], [1, { pomme: 2, charbon: 2 }, { herbes: 3, baies: 2 }]);
  alchemy.updateSettings({ recipes: { catalyst_1: { grown: null } } }); assert.strictEqual(v(w).alchemy.items[0].grown, null); err(() => op(alchemy, 'craft', w, { item: 'catalyst_1', qty: 1, grown: true }), 'recipe_off'); alchemy.updateSettings({ recipes: { catalyst_1: { grown: D.catalyst_1.grown } } });
});

test('aucun indice sur un lieu inconnu ; tout apparaît quand il est découvert ; usages affichés d\'après les vraies recettes', () => {
  const u = player(), text = () => JSON.stringify([v(u).crops.plants, v(u).compost, v(u).alchemy]); for (const id of ['perle_marais', ...RARE]) assert.ok(!text().includes(id), id);
  assert.deepStrictEqual(v(u).compost.recipes.map(r => r.id), ['herbes', 'paille', 'radis', 'braise']); assert.deepStrictEqual(v(u).alchemy.items.map(i => i.grown), [null, null, null]); assert.strictEqual(v(u).compost.resources.cendrelle.names.fr, 'Feuille de cendrelle'); assert.ok(v(u).compost.resources.cendrelle.image);
  discover(u, 'marais_lumineux'); discover(u, 'carriere'); assert.ok(plants(u).includes('perle_marais') && plants(u).includes('prismefleur') && !plants(u).includes('givretille'));
  assert.ok(v(u).compost.recipes.some(r => r.id === 'perles')); assert.deepStrictEqual(v(u).alchemy.items.map(i => !!i.grown), [true, false, false]);
  const uses = Object.fromEntries(v(u).crops.plants.map(p => [p.id, p.uses])); assert.ok(uses.ble.includes('compost') && uses.cendrelle.includes('compost') && uses.prismefleur.includes('catalyst'));
  compost.updateSettings({ recipes: { braise: { enabled: false } } }); assert.deepStrictEqual(v(u).crops.plants.find(p => p.id === 'cendrelle').uses, []); compost.updateSettings({ recipes: { braise: { enabled: true } } });
});

test('inventaire : graine trouvée en expédition ou au champ, récolte du champ seulement', () => {
  const m = require('../server/resourceOrigins').all(monuments.resources()); for (const id of NEW) assert.deepStrictEqual([m.get(id), m.get(`graine_${id}`)], [['crops'], ['expedition', 'crops']], id);
});
