/**
 * #228 — potions de Rage fabriquées à l'Atelier d'alchimie : butin des carnivores (croc, corne) sans trouvaille en plus, tables enregistrées
 * complétées une fois, débit et récupération uniques, attente du serveur, plafonds, effets réels 45/60/90 s, règles de classement et d'œufs inchangées,
 * recettes naturelles seulement (jamais achetables), OFF et panel, saison, catalyseurs intacts, décisions uniques, textes et visuels.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-potions-228-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const forage = require('../server/creatureForage');
const alchemy = require('../server/alchemy');
const rage = require('../server/rage');
const potions = require('../server/ragePotionCraft');
const sale = require('../server/materialSale');
const PLACES = require('../server/adventureData').PLACES;

const MIN = 60_000, ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
const BASE = Date.parse('2026-12-29T09:00:00Z') ; let clock = BASE;
const travel = ms => { clock += ms; };
const stock = u => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(u).map(r => [r.item, r.qty]));
const RICH = { baies: 60, herbes: 90, viande: 40, croc: 10, corne: 10, ble: 30 };
let seq = 0;
function player({ mats = RICH, workshop = true } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`p228_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 5000, coinsCents: 500_000, coinSub: 0, walletV: 2, gems: 9, relicFragments: 5, depth: 30, blockSeed: 987654321, blockSeq: 40,
    block: { name: 'block.pierre', hp: 500, maxHp: 900, reward: 10, depth: 30, seq: 40 }, stats: { rageHits: 0, minedByType: {} } }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(u, 'maison', 12, 4, 4); if (workshop) b.run(u, 'alchimie', 16, 2, 2);
  return u;
}
const start = (u, item, body = {}) => potions.start(u, { item, requestId: rid(), ...body });
const collect = (u, body = {}) => potions.collect(u, { requestId: rid(), ...body });
const view = u => village.playerView(u).alchemy.potions;
/** Un refus ne modifie rien : inventaire, monnaies, lots, potions, village. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([stock(u), db.getUserSave(u).data, rage.stockOf(u), ...['potion_crafts', 'potion_ledger', 'village_ops', 'village_buildings'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
let s = 228; const rand = n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); sale.init(); require('../server/gemLedger').init(); village.init(); alchemy.init();
  require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init(); potions.init(); require('../server/iconStudio').init(); creatures.init(); explore.init(); require('../server/crops').init(); require('../server/push').init();
  require('../server/seasons').checkAndRotateSeason();
  for (const k of ['inventory', 'village', 'creatures', 'alchemy', 'crops', 'rage', 'material_sale']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #228' });
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test #228' });
});
test.after(() => { Date.now = realNow; });

test('butin : croc et corne des carnivores généralistes seulement, en lieu ordinaire, sans trouvaille de plus ni ressource retirée', () => {
  const cfg = { ...forage.publicCfg(forage.normalize({})), finds: 2, findsMin: 1 }, has = (z, k) => forage.compatible(cfg, z, k).finds.map(x => x.item).filter(i => ['croc', 'corne'].includes(i));
  assert.deepStrictEqual(has('lisiere', 'carnivore'), ['croc', 'corne']);
  for (const k of forage.DIET_KEYS.filter(k => k !== 'carnivore')) for (const z of Object.keys(cfg.tables)) assert.deepStrictEqual(has(z, k), [], `${k} ${z}`);
  assert.deepStrictEqual(PLACES.flatMap(p => p.table.filter(e => ['croc', 'corne'].includes(e.item)).map(e => [p.id, e.item])), [['foret_brumes', 'croc'], ['hautes_terres', 'corne']]);
  const old = { ...cfg, tables: { ...cfg.tables, lisiere: cfg.tables.lisiere.filter(e => !['croc', 'corne'].includes(e.item)) } };
  const run = conf => { const t = {}; let draws = 0; for (let i = 0; i < 30_000; i++) { const o = forage.roll(conf, 'lisiere', 'carnivore', rand); draws = Math.max(draws, Object.keys(o).filter(k => forage.resource(k).food !== 'seed').length); for (const [k, q] of Object.entries(o)) t[k] = (t[k] ?? 0) + q / 30_000; } return { t, draws }; };
  const a = run(old), b = run(cfg);
  assert.ok(a.draws === 2 && b.draws === 2, 'une à deux trouvailles, comme avant');
  assert.ok(b.t.croc > 0.12 && b.t.croc < 0.25 && b.t.corne > 0.04 && b.t.corne < 0.12 && b.t.corne < b.t.croc, JSON.stringify(b.t));
  for (const k of ['insectes', 'soie', 'viande', 'cuir']) assert.ok(b.t[k] > a.t[k] * 0.7, `${k} : ${a.t[k]} → ${b.t[k]}`);
  // Chaque composant sert à une recette du lot
  const used = new Set(Object.values(potions.DEFAULTS.recipes).flatMap(r => Object.keys(r.materials))); assert.ok(used.has('croc') && used.has('corne'));
});

test('tables enregistrées en production : complétées une seule fois ; entrée retirée au panel jamais remise', () => {
  const D = explore.OWNER_DECISIONS.filter(d => d.kind === 'loot228'); assert.strictEqual(D.length, 1);
  const read = () => JSON.parse(c().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data);
  const write = d => c().prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(JSON.stringify(d));
  const d0 = read(); d0.forage = { ...d0.forage, public: { ...d0.forage?.public, enabled: true, openedAt: '2026-12-26T14:40:31.667Z', tables: {
    lisiere: [{ item: 'baies', min: 1, max: 2 }, { item: 'herbes', min: 1, max: 3 }, { item: 'viande', min: 1, max: 2 }], rives_lac: [{ item: 'herbes', min: 1, max: 2 }] } } };
  write(d0);
  assert.ok(!explore.settings().forage.public.tables.lisiere.some(e => e.item === 'croc'));
  const r = explore.applyOwnerDecisions(D); assert.deepStrictEqual(r[0].done, { loot: { lisiere: ['croc', 'corne'] } });
  const t = read().forage.public.tables; assert.deepStrictEqual([t.lisiere.slice(0, 3), t.lisiere.slice(3).map(e => e.item), t.rives_lac], [d0.forage.public.tables.lisiere, ['croc', 'corne'], d0.forage.public.tables.rives_lac]);
  const d1 = read(); d1.forage.public.tables.lisiere = d1.forage.public.tables.lisiere.filter(e => e.item !== 'corne'); write(d1);
  assert.deepStrictEqual(explore.applyOwnerDecisions(D), []); assert.ok(!read().forage.public.tables.lisiere.some(e => e.item === 'corne'));
  delete d1.forage.public.tables; write(d1);
  assert.deepStrictEqual(explore.applyOwnerDecisions([{ ...D[0], id: 'test-228-code' }])[0].done, { loot: 'tables du code' });
});

test('ouverture : TEST → réel une seule fois ; OFF manuel du panel respecté ; fermé, rien ne se fabrique', () => {
  const u = player(); refused(u, () => start(u, 'rage_1'), 'preview_off'); assert.strictEqual(view(u), null);
  rage.applyPotionTest(); assert.strictEqual(previews.settings('rage_potions').mode, 'test'); refused(u, () => start(u, 'rage_1'), 'preview_off');
  assert.deepStrictEqual(rage.applyPotionOpening().done, { rage_potions: 'public' }); assert.strictEqual(rage.applyPotionOpening(), null); assert.strictEqual(potions.isPublic(), true);
  previews.updateSettings('rage_potions', { mode: 'off' });
  assert.strictEqual(rage.applyPotionOpening(), null); assert.deepStrictEqual(rage.applyPotionOpening({ id: 'test-228-off', note: 'x' }).done, { rage_potions: 'inchangé (off)' });
  previews.updateSettings('rage_potions', { mode: 'public', go: 'GO', note: 'test #228' });
});

test('fabrication : débit exact et unique, attente du serveur, récupération unique, rejeu, second appareil, retour hors ligne', () => {
  const none = player({ workshop: false }); refused(none, () => start(none, 'rage_1'), 'alchemy_required');
  const poor = player({ mats: { baies: 6, herbes: 5 } }); refused(poor, () => start(poor, 'rage_1'), 'missing');
  const u = player(), before = stock(u), money = db.getUserSave(u).data, id = rid(), v = view(u);
  refused(u, () => start(u, 'rage_9'), 'bad_item'); refused(u, () => start(u, 'rage_1', { version: v.version + 1 }), 'recipe_changed'); refused(u, () => collect(u), 'potion_empty');
  for (const qty of [0, -1, 1.5, '2', 4]) refused(u, () => start(u, 'rage_1', { qty }), 'bad_qty');
  start(u, 'rage_1', { requestId: id, qty: 2, version: v.version }); assert.strictEqual(start(u, 'rage_1', { requestId: id, qty: 2, version: v.version }).duplicate, true);
  assert.deepStrictEqual([before.baies - stock(u).baies, before.herbes - stock(u).herbes, db.getUserSave(u).data], [12, 12, money], 'deux recettes, aucune monnaie');
  refused(u, () => start(u, 'rage_2'), 'potion_busy');
  const job = view(u).job; assert.strictEqual(job.endsAt - job.startedAt, 20 * MIN);
  // Barème changé en cours : le lot garde coût et durée ; recette en pause : lot récupérable
  potions.updateSettings({ recipes: { rage_1: { minutes: 40, enabled: false } } });
  clock = job.endsAt - 1; refused(u, () => collect(u), 'potion_wait'); assert.strictEqual(rage.stockOf(u).rage_1 ?? 0, 0);
  clock = job.endsAt + 3 * 86_400_000;   // longue absence
  const k = rid(); assert.strictEqual(collect(u, { requestId: k, craftId: job.id }).result.owned, 2); assert.strictEqual(collect(u, { requestId: k, craftId: job.id }).duplicate, true);
  refused(u, () => collect(u, { craftId: job.id }), 'potion_empty'); refused(u, () => start(u, 'rage_1'), 'recipe_off');
  potions.updateSettings({ recipes: { rage_1: { minutes: 10, enabled: true } } });
  assert.strictEqual(rage.stockOf(u).rage_1, 2);
  assert.throws(() => c().prepare('UPDATE potion_crafts SET qty = 9 WHERE id = ?').run(job.id), /une fois/); assert.throws(() => c().prepare('DELETE FROM potion_crafts').run(), /conserv/);
});

test('plafonds : possédées par sorte (lot compris), par jour de Bruxelles ; une potion de palier n\'est jamais refusée', () => {
  const u = player(); const make = (id, qty) => { start(u, id, { qty }); travel(3 * 60 * MIN); collect(u); };
  clock = Date.parse('2027-01-03T06:00:00Z');
  make('rage_1', 3); refused(u, () => start(u, 'rage_1', { qty: 3 }), 'potion_full'); make('rage_1', 2); assert.strictEqual(view(u).today, 5);
  refused(u, () => start(u, 'rage_2', { qty: 2 }), 'potion_daily'); make('rage_2', 1); refused(u, () => start(u, 'rage_3'), 'potion_daily');
  c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 600)').run(db.getActiveSeason().id, u);
  assert.deepStrictEqual(rage.grantMilestones(u).map(m => m.item), ['rage_1', 'rage_2', 'rage_3']); assert.deepStrictEqual(rage.grantMilestones(u), []);
  assert.deepStrictEqual(rage.stockOf(u), { rage_1: 6, rage_2: 2, rage_3: 1 }); assert.strictEqual(view(u).items[0].owned, 6);
  clock = Date.parse('2027-01-03T22:59:59Z'); refused(u, () => start(u, 'rage_3'), 'potion_daily');
  clock = Date.parse('2027-01-03T23:00:00Z'); assert.strictEqual(view(u).today, 0); start(u, 'rage_3');   // minuit à Bruxelles
});

test('effet : I, II et III durent 45, 60 et 90 s, une seule consommation, classées comme prévu, jamais de second effet', () => {
  const u = player();
  for (const id of ['rage_1', 'rage_2', 'rage_3']) { start(u, id); travel(60 * MIN); collect(u); }
  for (const [id, secs] of [['rage_1', 45], ['rage_2', 60], ['rage_3', 90]]) {
    const requestId = rid(), r = rage.activate(u, { source: 'potion', item: id, requestId });
    assert.strictEqual(r.active.endsMs - r.active.startedMs, secs * 1000, id); assert.strictEqual(r.active.ranked, rage.settings().potionsRanked, id);
    assert.strictEqual(rage.activate(u, { source: 'potion', item: id, requestId }).duplicate, true); assert.strictEqual(rage.stockOf(u)[id] ?? 0, 0);
    travel(5 * MIN); err(() => rage.activate(u, { source: 'potion', item: id, requestId: rid() }), 'no_potion');
  }
  // Un moteur, un stock : fabriquées + journal des potions = stock
  const n = c().prepare('SELECT (SELECT COALESCE(SUM(qty), 0) FROM potion_crafts WHERE user_id = @u AND collected_ms IS NOT NULL) + (SELECT COALESCE(SUM(delta), 0) FROM potion_ledger WHERE user_id = @u) n').get({ u }).n;
  assert.strictEqual(n, 0);
});

test('règles inchangées : aucune potion ne se vend, s\'achète ou s\'échange ; œufs et classement toujours décidés par la source de la Rage', () => {
  const eggs = fs.readFileSync(path.join(ROOT, 'server/ragePotionCraft.js'), 'utf8');
  assert.ok(!/creature_eggs|rankCredit|depthCredit|season_rankings/.test(eggs), 'aucune seconde règle de classement ou d\'œuf');
  const sold = new Set(Object.keys(sale.priceTable())); assert.ok(sold.has('pierre'), 'la table lue est la bonne');
  for (const id of ['rage_1', 'rage_2', 'rage_3', 'croc', 'corne', 'viande', 'baies']) { assert.ok(!sold.has(id), id); err(() => sale.sell(player(), { item: id, qty: 1, unitCents: 1, requestId: rid() }), 'not_sellable'); }
  for (const r of Object.values(potions.DEFAULTS.recipes)) for (const m of Object.keys(r.materials)) assert.ok(forage.isNatural(m) && forage.resource(m).food !== 'seed', m);
  // Potion I : herbivore à la Lisière, ni carnivore, ni culture, ni graine, ni Niviko
  const herb = forage.compatible(forage.publicCfg(forage.normalize({})), 'lisiere', 'herbivore').finds.map(x => x.item); assert.ok(Object.keys(potions.DEFAULTS.recipes.rage_1.materials).every(m => herb.includes(m)));
});

test('panel : recettes naturelles seulement, bornes, journal, version croissante', () => {
  const v0 = potions.settings().version;
  for (const m of ['pierre', 'cuivre', 'diamant', 'graine_ble', 'cristal_givre', 'licorne', 'constructor']) err(() => potions.updateSettings({ recipes: { rage_1: { materials: { [m]: 1 } } } }), 'bad_material');
  for (const bad of [{ recipes: { rage_1: { materials: {} } } }, { recipes: { rage_1: { materials: 'x' } } }]) err(() => potions.updateSettings(bad), 'bad_recipe');
  for (const bad of [{ maxQty: 0 }, { maxQty: 6 }, { dailyMax: 1.5 }, { recipes: { rage_1: { minutes: 0 } } }, { recipes: { rage_1: { enabled: 'oui' } } }, { recipes: { rage_1: { materials: { baies: -1 } } } }]) err(() => potions.updateSettings(bad), 'bad_setting');
  assert.strictEqual(potions.settings().version, v0, 'aucun refus n\'écrit');
  assert.strictEqual(potions.updateSettings({ recipes: { rage_1: { materials: { baies: 5, herbes: 6 } } } }).changed, true); assert.strictEqual(potions.settings().version, v0 + 1); assert.strictEqual(potions.updateSettings({ recipes: { rage_1: { materials: { baies: 5, herbes: 6 } } } }).changed, false);
  potions.updateSettings({ recipes: { rage_1: { materials: { baies: 6, herbes: 6 } } } });
  assert.ok(c().prepare("SELECT 1 FROM village_audit WHERE action = 'potion_craft_settings'").get()); const a = potions.adminView();
  assert.deepStrictEqual(a.potions.map(p => p.id), ['rage_1', 'rage_2', 'rage_3', 'force', 'dexterity']); assert.ok(a.ingredients.some(i => i.id === 'croc') && !a.ingredients.some(i => i.id.startsWith('graine_')) && a.stats.length && a.recent.length);
});

test('arrêt d\'urgence et saison : lot, potions et ressources conservés, puis repris sans perte', () => {
  const u = player(); start(u, 'rage_2'); const job = view(u).job; travel(60 * MIN);
  for (const k of ['rage_potions', 'rage', 'alchemy']) { previews.updateSettings(k, { mode: 'off' }); refused(u, () => collect(u), 'preview_off'); previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #228' }); }
  assert.deepStrictEqual(view(u).job, job);
  c().prepare("UPDATE seasons SET end_at = datetime('now', '-1 minute') WHERE id = ?").run(db.getActiveSeason().id); require('../server/seasons').checkAndRotateSeason();
  assert.strictEqual(collect(u).result.owned, 1);
});

test('manque : lieux et régimes réels de l\'ingrédient, culture signalée ; inventaire : provenance « expédition » et « fabriqué »', () => {
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data); d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const u = player({ mats: {} }), src = view(u).sources;
  assert.deepStrictEqual(src.croc.places.map(p => [p.id, p.diets.map(x => x.id)]), [['lisiere', ['carnivore']]]); assert.ok(src.baies.places[0].diets.some(x => x.id === 'herbivore'));
  assert.deepStrictEqual([src.ble.crops, src.croc.crops, src.ble.places.length], [true, false, 0]);
  const origins = require('../server/resourceOrigins'), all = origins.all(monuments.resources()); for (const id of ['croc', 'corne']) assert.deepStrictEqual(all.get(id), ['expedition'], id);
  const maker = player(); start(maker, 'rage_1'); travel(10 * MIN); collect(maker);
  const mine = monuments.playerView(maker).crafted.filter(x => x.item === 'rage_1'); assert.deepStrictEqual(mine.map(x => [x.qty, x.origins]), [[1, ['crafting']]]);
});

test('catalyseurs d\'œufs (#169) : recettes, coût et stock inchangés, même atelier, en même temps qu\'une potion', () => {
  assert.deepStrictEqual(Object.values(alchemy.settings().recipes).map(r => [r.minutes, r.enabled, r.recipe.gems, r.recipe.materials]), [[10, true, 1, { charbon: 2 }], [30, true, 3, { charbon: 6 }], [60, true, 6, { charbon: 12 }]]);
  const u = player({ mats: { ...RICH, charbon: 10 } }), it = alchemy.villageView(u).items[0]; start(u, 'rage_1');
  alchemy.craft(u, { item: it.id, qty: 1, requestId: rid() }); assert.strictEqual(alchemy.stockOf('real', u)[it.id], 1); assert.ok(view(u).job); assert.strictEqual(rage.stockOf(u).rage_1 ?? 0, 0);
});

test('mission, rappel, visuels et textes en quatre langues', () => {
  const push = require('../server/pushText'), txt = fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8');
  for (const l of push.LANGS) assert.ok(push.TXT[l].potion, l);
  for (const k of ['po_tab', 'po_go', 'po_collect', 'po_ready', 'po_full', 'po_today', 'po_help', 'po_confirm', 'po_find', 'po_grow']) assert.strictEqual((txt.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 4, `${k} : FR, EN, NL, ES`);
  for (const e of ['potion_busy', 'potion_full', 'potion_daily', 'potion_wait', 'potion_empty']) assert.strictEqual((txt.match(new RegExp(`\\be_${e}:`, 'g')) || []).length, 4, e);
  for (const id of ['croc', 'corne']) { const r = forage.resource(id); for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(r.names[l]); for (const w of [128, 256]) assert.ok(fs.existsSync(path.join(PUB, `assets/creatures/resources/v1/${id}-${w}.webp`))); }
  for (const p of view(player()).items) assert.ok(fs.existsSync(path.join(PUB, p.image)));
});
