/**
 * #183 — Sanctuaire de lithomancie et pierres d'affinité : barème (catalyseurs, aucune boucle), accès, sanctuaire de recette et niveaux non
 * débités, recettes ouvertes par rareté, incantation (débit unique, temps serveur, hors ligne, rejeu, deux appareils), refus sans débit, une
 * variante n'en remplace jamais une autre, seule origine = fabrication, Forge v3 (n pierres exactement, acquis et travaux intacts, refusée
 * avant l'ouverture), réglages versionnés, OFF, réinitialisation, décision unique, langues et visuels.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-litho-183-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const explore      = require('../server/creatureExplore');
const FR           = require('../server/forgeRecipes');
const litho        = require('../server/lithomancy');
const Assets       = require('../public/js/villageAssets');

const PUB = path.join(__dirname, '..', 'public');
const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;
const GO = { go: 'GO', note: 'test #183' };
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-26T10:00:00Z');
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const start = (uid, m = 'pierre', qty = 1, body = {}, opts) => go(litho.start, uid, { item: `affinite_${m}`, qty, ...body }, opts);
const collect = (uid, body, opts) => go(litho.collect, uid, body, opts);
const view = uid => village.playerView(uid).lithomancy;
const stone = (uid, m) => view(uid).items.find(i => i.material === m);
const bld = uid => village.playerView(uid).buildings.find(b => b.kind === 'sanctuary');
const setMode = (mode, x = {}) => previews.updateSettings('lithomancy', { mode, ...x });
const inv = uid => Object.fromEntries(c().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0 ORDER BY item').all(uid).map(r => [r.item, r.qty]));
const real = uid => JSON.stringify([inv(uid), db.getUserSave(uid)?.data]);
/** Un refus ne modifie ni stock, ni incantation, ni bâtiment, ni branche. */
function refused(uid, fn, code) {
  const pic = () => JSON.stringify([real(uid), ...['village_incantations', 'preview_sandbox_stock', 'village_buildings', 'village_tracks'].map(t => c().prepare(`SELECT * FROM ${t}`).all())]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
const craft = (uid, m, qty) => { start(uid, m, qty); clock += DAY; return collect(uid); };

let lody, other;
function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0), ('real', ?, 4, 3, 1), ('real', ?, 5, 3, 2)").run(id, id, id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4); b.run(id, 'forge', 17, 3, 3);
  db.upsertUserSave(id, JSON.stringify({ coins: 5e7, coinsCents: 5e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 90, stats: {} }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or', 'quartz', 'obsidienne', 'minerai_argent', 'diamant']) monuments.adjustStock('real', id, it, 500, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); require('../server/creatures').init(); explore.init(); litho.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', ...GO });
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' });
  village.saveLevels('forge.pierre', { mode: 'on' }, { actor: 'test' });
  lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => village._setNow(null));

test('barème : une pierre par branche de la Forge, catalyseur propre, jamais plus rare ni une gemme, jamais une pierre', () => {
  const mats = monuments.materials(), tracks = village.forgeTracks();
  assert.deepStrictEqual(litho.items().map(i => i.material), tracks.map(t => t.material));
  assert.deepStrictEqual([...Assets.AFFINITY].sort(), tracks.map(t => t.material).sort(), 'un visuel par matériau publié');
  for (const tk of tracks) {
    const s = FR.v3Stone(tk.material, tk.rarity), keys = Object.keys(s.materials);
    assert.strictEqual(keys.length, 2, `${tk.id} : cible + un catalyseur`);
    assert.strictEqual(s.materials[tk.material], FR.V3_STONE[tk.tier].target);
    const cat = mats.get(keys.find(k => k !== tk.material)), t = mats.get(tk.material);
    assert.ok(FR.tierOf(cat.rarity) <= Math.max(tk.tier, 2), `${tk.id} : catalyseur pas plus rare`);
    assert.ok(cat.id === 'quartz' || cat.category !== 'gemme', `${tk.id} : pas de gemme précieuse`);
    assert.ok(cat.minDepth <= Math.max(t.minDepth, 8), `${tk.id} : catalyseur accessible avant la cible`);
  }
  assert.strictEqual(new Set(tracks.map(tk => JSON.stringify(FR.v3Stone(tk.material, tk.rarity).materials))).size, tracks.length, 'recettes toutes différentes');
  assert.deepStrictEqual(FR.v3Stone('pierre', 'commun'), { output: 'affinite_pierre', materials: { pierre: 5, charbon: 2 }, durationSec: 1800 });
  // Pas de dépendance circulaire : ni la construction ni un niveau du sanctuaire ou de la Forge ne demande une pierre d'affinité
  const recipes = [village.catalog().find(x => x.id === 'sanctuaire').recipe, ...village.levels('sanctuaire').map(r => r.recipe), ...FR.BUILDING_TIERS.map(r => r.recipe)];
  for (const r of recipes) { assert.ok(Object.keys(r.materials).every(k => mats.has(k)), 'matériaux minables seulement'); assert.strictEqual(r.gems, 0); }
  // Niveau N payable avec des matériaux de rareté < N, sauf l'argent du niveau 5 (rare)
  for (const l of village.levels('sanctuaire').slice(1)) assert.ok(Object.keys(l.recipe.materials).every(m => FR.tierOf(mats.get(m).rarity) <= Math.max(2, l.level)), `niveau ${l.level}`);
});

test('fermé par défaut : ni bâtiment, ni action, ni ressource en circulation, Forge v3 refusée', () => {
  assert.strictEqual(view(lody), null);
  assert.strictEqual(village.playerView(lody).catalog.some(x => x.id === 'sanctuaire'), false);
  err(() => go(village.build, lody, { type: 'sanctuaire', x: 20, y: 12 }), 'unavailable');
  for (const fn of [litho.start, litho.collect]) err(() => go(fn, lody, { item: 'affinite_pierre', qty: 1 }), 'litho_off');
  assert.strictEqual([...monuments.resources().keys()].some(k => k.startsWith('affinite_')), false);
  err(() => village.applyForgeRecipeSet('v3-affinite-183'), 'set_unavailable');
});

test('décision : recette privée avec kit, une seule fois, jamais rejouée après un OFF ; rien pour les autres', () => {
  assert.strictEqual(litho.applyOwnerDecisions()[0].done.lithomancy, 'private');
  const v = view(lody);
  assert.strictEqual(v.test, true);
  for (const i of v.items) for (const [m, q] of Object.entries(i.materials)) assert.ok(v.stock[m] >= 3 * q, `${i.id} : kit pour 3 pierres`);
  setMode('off');
  assert.deepStrictEqual(litho.applyOwnerDecisions(), []);
  assert.strictEqual(previews.settings('lithomancy').mode, 'off');
  setMode('private');
  assert.strictEqual(view(other), null);
  assert.strictEqual(village.playerView(other).catalog.some(x => x.id === 'sanctuaire'), false);
  err(() => litho.giveKit(other), 'not_listed');
  err(() => village.applyForgeRecipeSet('v3-affinite-183'), 'set_unavailable');
});

test('recette : sanctuaire et niveaux gratuits et accélérés ; raretés ouvertes une à une, Pierre et Charbon dès le niveau 1', () => {
  refused(lody, () => start(lody), 'sanctuary_required');
  const before = real(lody);
  go(village.build, lody, { type: 'sanctuaire', x: 20, y: 12 });
  const openIds = () => view(lody).items.filter(i => !i.locked).map(i => i.material);
  assert.deepStrictEqual(openIds(), ['pierre', 'charbon', 'gres']);
  assert.deepStrictEqual([stone(lody, 'granite').needLevel, stone(lody, 'diamant').needLevel], [2, 5]);
  refused(lody, () => start(lody, 'granite'), 'stone_locked');
  for (let n = 2; n <= 5; n++) {
    const b = bld(lody);
    assert.deepStrictEqual([b.level, b.next.free], [n - 1, true]);
    const r = go(village.upgrade, lody, { buildingId: b.id });
    assert.strictEqual(r.result.work.endsAt - clock, Math.ceil(village.levels('sanctuaire')[n - 1].durationSec / 60) * SEC, 'durée ÷ 60');
    assert.strictEqual(r.cost, null);
    refused(lody, () => go(village.upgrade, lody, { buildingId: b.id }), 'busy');
    assert.strictEqual(view(lody).level, n - 1, 'pas avant la fin des travaux');
    clock += DAY;
    assert.ok(view(lody).items.every(i => i.locked === (!i.legacy && i.tier > n)), `niveau ${n}`);
  }
  assert.strictEqual(openIds().length, village.forgeTracks().length);
  refused(lody, () => go(village.upgrade, lody, { buildingId: bld(lody).id }), 'max_level');
  assert.strictEqual(real(lody), before, 'aucun débit réel');
});

test('un chantier de recette ne bloque pas un chantier réel, qui reste payé', () => {
  const house = village.playerView(lody).buildings.find(b => b.kind === 'house');
  village.saveLevels('maison', { mode: 'on' }, { actor: 'test' });
  c().prepare("UPDATE village_buildings SET level = 4 WHERE type = 'sanctuaire'").run();
  go(village.upgrade, lody, { buildingId: bld(lody).id });
  const coins = db.getUserSave(lody).data;
  const r = go(village.upgrade, lody, { buildingId: house.id });
  assert.strictEqual(r.cost.coins, 500_000);
  assert.notStrictEqual(db.getUserSave(lody).data, coins);
  assert.strictEqual(r.result.work.endsAt - clock, 2 * 60 * MIN, 'durée réelle non accélérée');
  clock += DAY; village.playerView(lody);
});

test('incantation : débit unique, durée × quantité, rejeu, une à la fois, hors ligne, récupération unique, rien de réel', () => {
  const before = real(lody), s0 = view(lody).stock, requestId = rid(), rev = village.playerView(lody).rev;
  const r = start(lody, 'pierre', 3, { requestId, expectRev: rev, version: view(lody).version });
  assert.strictEqual(r.result.readyMs, clock + 3 * 30 * SEC, '30 min ÷ 60 par pierre');
  assert.deepStrictEqual([view(lody).stock.pierre, view(lody).stock.charbon], [s0.pierre - 15, s0.charbon - 6]);
  assert.strictEqual(start(lody, 'pierre', 3, { requestId, expectRev: rev }).duplicate, true);
  assert.strictEqual(view(lody).stock.pierre, s0.pierre - 15);
  refused(lody, () => start(lody, 'gres', 1, { expectRev: rev }), 'stale');   // second appareil, vue périmée
  refused(lody, () => start(lody, 'gres'), 'incant_busy');
  refused(lody, () => collect(lody), 'incant_wait');
  clock += 40 * DAY;
  refused(lody, () => collect(lody, {}, { mayWrite: () => false }), 'not_controller');
  const id = view(lody).job.id, req2 = rid();
  assert.deepStrictEqual(collect(lody, { incantId: id, requestId: req2 }).result, { incantId: id, item: 'affinite_pierre', qty: 3 });
  assert.strictEqual(collect(lody, { incantId: id, requestId: req2 }).duplicate, true);
  refused(lody, () => collect(lody, { incantId: id }), 'incant_empty');
  assert.deepStrictEqual(view(lody).items.filter(i => i.owned).map(i => [i.id, i.owned]), [['affinite_pierre', 3]]);
  assert.strictEqual(view(lody).job, null, 'aucune relance automatique');
  assert.strictEqual(real(lody), before);
});

test('refus sans débit : quantité, pierre, version, stock, recette en pause ; une incantation payée se récupère toujours', () => {
  for (const q of [0, -1, 1.5, 6, '2', null]) refused(lody, () => start(lody, 'pierre', q), 'bad_qty');
  refused(lody, () => start(lody, 'licorne'), 'bad_item');
  refused(lody, () => go(litho.start, lody, { item: 'pierre', qty: 1 }), 'bad_item');
  refused(lody, () => start(lody, 'pierre', 1, { version: 99 }), 'recipe_changed');
  refused(lody, () => start(lody, 'cristal_ancien', 5), 'missing');
  start(lody, 'rubis', 1);
  litho.updateSettings({ recipes: { rubis: { enabled: false } } });
  clock += DAY;
  assert.strictEqual(collect(lody).result.item, 'affinite_rubis');
  refused(lody, () => start(lody, 'rubis'), 'recipe_off');
  litho.updateSettings({ recipes: { rubis: { enabled: true } } });
});

test('réglages : bornes, version, incantation en cours figée', () => {
  for (const bad of [{ maxQty: 0 }, { speed: 1.5 }, { recipes: { pierre: { minutes: 0 } } }, { recipes: { pierre: { materials: { pierre: 0 } } } }, { recipes: { pierre: { enabled: 1 } } }]) err(() => litho.updateSettings(bad), 'bad_setting');
  for (const bad of [{ recipes: { licorne: {} } }, { recipes: { pierre: { materials: { diamant: 1 } } } }]) err(() => litho.updateSettings(bad), 'bad_recipe');
  start(lody, 'charbon', 2);
  const job = view(lody).job, v = view(lody).version;
  assert.strictEqual(litho.updateSettings({ recipes: { charbon: { minutes: 90, materials: { charbon: 6 } } } }).changed, true);
  assert.strictEqual(view(lody).version, v + 1);
  assert.deepStrictEqual(view(lody).job, job);
  assert.deepStrictEqual(stone(lody, 'charbon').materials, { charbon: 6, pierre: 3 });
  assert.strictEqual(litho.updateSettings({ recipes: { charbon: { minutes: 90 } } }).changed, false);
  clock += DAY; assert.strictEqual(collect(lody).result.qty, 2);
  litho.updateSettings({ recipes: { charbon: { minutes: 45, materials: { charbon: 4 } } } });
});

test('réinitialisation du bac à sable : stocks, incantations et sanctuaire de test retirés, rien de réel', () => {
  start(lody, 'pierre', 1);
  const before = real(lody);
  previews.resetSandbox('lithomancy', lody, { confirm: 'lithomancy' });
  assert.deepStrictEqual([bld(lody), view(lody).job, view(lody).stock.pierre], [undefined, null, 0]);
  assert.strictEqual(real(lody), before);
});

test('public : sanctuaire payé, inventaire réel, pierres hors minage, vente, échange et expéditions', () => {
  setMode('public', GO);
  const b0 = inv(other);
  go(village.build, other, { type: 'sanctuaire', x: 20, y: 12 });
  assert.strictEqual(inv(other).pierre, b0.pierre - 40);
  refused(other, () => start(other, 'minerai_or'), 'stone_locked');
  const s = inv(other);
  const t0 = clock; assert.strictEqual(start(other, 'pierre', 5).result.readyMs - t0, 5 * 30 * MIN, 'durée réelle');
  assert.deepStrictEqual([inv(other).pierre, inv(other).charbon], [s.pierre - 25, s.charbon - 10]);
  clock += DAY; collect(other);
  craft(other, 'charbon', 2);
  assert.deepStrictEqual([inv(other).affinite_pierre, inv(other).affinite_charbon], [5, 2]);
  const r = monuments.resources().get('affinite_pierre');
  assert.deepStrictEqual([r.source, r.category], ['lithomancy', 'affinity']);
  assert.strictEqual([...monuments.materials().keys()].some(k => k.startsWith('affinite_')), false, 'jamais une ressource de minage (runes, bombes, vente, boutique, Auto-Dig)');
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', names: { fr: 'Lisière' }, rewards: [{ item: 'affinite_pierre', weight: 1, min: 1, max: 1 }] }] }), 'mining_item');
  err(() => c().prepare("DELETE FROM village_incantations WHERE scope = 'real'").run(), 'SQLITE_CONSTRAINT_TRIGGER');
  // Niveau payé pour de vrai, à la durée réelle
  db.getDb().prepare("UPDATE village_buildings SET level = 2 WHERE user_id = ? AND type = 'maison'").run(other);   // #297 : niveau ≤ maison
  const f0 = inv(other).granite, up = go(village.upgrade, other, { buildingId: bld(other).id });
  assert.deepStrictEqual([up.cost.coins, inv(other).granite, up.result.work.endsAt - clock], [100_000, f0 - 30, 3 * 60 * MIN]);
  clock += DAY;
  assert.strictEqual(stone(other, 'granite').locked, false);
});

test('Forge v3 : niveau n = n pierres du bon matériau, travail payé avant et niveaux acquis intacts, refus sans débit', () => {
  const tr = id => village.playerView(other).forge.tracks.find(t => t.id === id);
  go(village.forgeUpgrade, other, { track: 'charbon' });   // travail engagé au barème v1
  village.applyForgeRecipeSet('v3-affinite-183', { actor: 'test' });
  assert.strictEqual(village.forgeRecipeSets().tracks.find(t => t.id === 'pierre').matches, 'v3-affinite-183');
  clock += DAY;
  assert.strictEqual(tr('charbon').level, 1, 'travail payé conclu');
  assert.strictEqual(inv(other).affinite_charbon, 2, 'pas de second paiement');
  for (let n = 1; n <= 2; n++) {
    const b = inv(other);
    go(village.forgeUpgrade, other, { track: 'pierre' });
    assert.strictEqual(inv(other).affinite_pierre, b.affinite_pierre - n);
    assert.strictEqual(inv(other).pierre, b.pierre, 'plus de pierre brute');
    clock += 4 * DAY;
    assert.strictEqual(tr('pierre').damage, n, '+1 par niveau');
  }
  // 2 pierres restantes pour 3 demandées ; des pierres d'un autre matériau n'aident pas
  craft(other, 'gres', 5);
  refused(other, () => go(village.forgeUpgrade, other, { track: 'pierre' }), 'missing');
  assert.strictEqual(tr('pierre').next.recipe.materials.affinite_pierre, 3);
  assert.deepStrictEqual(village.levels('forge.pierre').reduce((s, r) => s + r.recipe.materials.affinite_pierre, 0), 15);
  village.applyForgeRecipeSet('v1-136', { actor: 'test' });
  assert.deepStrictEqual([tr('pierre').level, inv(other).affinite_pierre], [2, 2], 'retour arrière : niveaux et pierres gardés');
});

test('OFF : sanctuaire fermé, pierres, niveau et incantation conservés, puis retrouvés', () => {
  start(other, 'pierre', 1);
  const before = real(other), lvl = bld(other).level;
  setMode('off');
  assert.strictEqual(view(other), null);
  err(() => collect(other), 'litho_off');
  err(() => go(village.upgrade, other, { buildingId: bld(other).id }), 'levels_off');
  assert.ok(monuments.resources().has('affinite_pierre'), 'nom et image gardés dans l\'inventaire');
  assert.deepStrictEqual([real(other), bld(other).level], [before, lvl]);
  setMode('public', GO);
  clock += DAY;
  assert.strictEqual(collect(other).result.qty, 1);
});

test('langues et visuels : textes complets, images présentes et légères', () => {
  const src = fs.readFileSync(path.join(PUB, 'js', 'village.js'), 'utf8');
  const keys = [...src.matchAll(/li_tier_eff: .*/g)].map(m => [...m[0].matchAll(/(?:^|, )((?:li|e)_\w+): /g)].map(x => x[1]));
  assert.strictEqual(keys.length, 4);
  for (const k of keys) assert.deepStrictEqual(k, keys[0]);
  for (const i of litho.items()) for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(i.names[l] && !i.names[l].includes('undefined'), `${i.id} ${l}`);
  // Nom du matériau traduit (jamais l'identifiant technique ni le français en NL/ES), identique aux textes du jeu
  const by = Object.fromEntries(litho.items().map(i => [i.material, i.names]));
  assert.equal(by.pierre.es, 'Piedra de afinidad (Piedra)'); assert.equal(by.minerai_or.nl, 'Affiniteitssteen (Gouderts)'); assert.equal(by.emeraude.fr, 'Pierre d\'affinité (Émeraude)');
  for (const i of litho.items()) for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(!i.names[l].includes(`(${i.material})`), `${i.id} ${l} : identifiant technique`);
  for (const f of ['sanctuary-1', ...Assets.RITUAL_FILES, ...Assets.AFFINITY_FILES]) for (const size of [256, 768]) {
    const st = fs.statSync(path.join(PUB, 'assets', 'village', 'v1', `${f}-${size}.webp`));
    assert.ok(st.size > 1000 && st.size < 160_000, `${f}-${size} : ${st.size}`);
  }
  // Fichiers servis avec un cache d'un an : l'adresse change avec ASSET_VERSION ; chaque pierre a sa propre illustration d'origine (plus de teinte provisoire)
  const sources = fs.readdirSync(path.join(__dirname, '..', 'art', 'village', 'v1', 'source'));
  for (const i of litho.items()) {
    assert.strictEqual(i.image, `/assets/village/v1/affinity-${i.material}-256.webp?v=${Assets.ASSET_VERSION}`);
    assert.ok(sources.some(f => f.startsWith(`affinity-${i.material}-`)), `${i.id} : illustration d'origine absente`);
  }
});
