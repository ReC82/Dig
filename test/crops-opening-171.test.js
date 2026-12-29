/**
 * #171 (avec #170 et #172) — GO public conjoint du 26/12/2026 : ouverture unique et atomique des cultures, du puits et des butins naturels ; recette
 * archivée puis retirée sans conversion ; boucle RÉELLE complète (expédition 2 h → graine → puits payé → seau → arrosage → pousse → récolte →
 * parcelle libre) sans double gain ni double débit ; OFF, redémarrage et réinitialisation de recette sans perte.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-crops-opening-171-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const forage       = require('../server/creatureForage');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');
const crops        = require('../server/crops');
const well         = require('../server/well');
const discovery    = require('../server/discovery');
const Grid         = require('../public/js/villageGrid');

const MIN = 60_000, HOUR = 60 * MIN, GO = { go: 'GO', note: 'test #171' };
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
let clock = Date.parse('2026-12-26T15:00:00Z'), lody, player, digling;
const view = uid => village.playerView(uid);
const inv = (uid, item) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
const ledger = (uid, item) => c().prepare('SELECT kind, delta FROM inventory_ledger WHERE user_id = ? AND item = ? ORDER BY id').all(uid, item).map(r => `${r.kind}:${r.delta}`);
const real = uid => JSON.stringify([db.getUserSave(uid), c().prepare('SELECT * FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid), c().prepare('SELECT * FROM village_buildings WHERE user_id = ? AND state IS NULL').all(uid)]);
/** Même requête deux fois : un seul effet. */
const once = (fn, uid, body) => {
  const requestId = rid(), a = fn(uid, { requestId, ...body }), after = real(uid);
  assert.strictEqual(fn(uid, { requestId, ...body }).duplicate, true, 'renvoi reconnu');
  assert.strictEqual(real(uid), after, 'renvoi sans effet');
  return a;
};

function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(id);
  db.upsertUserSave(id, JSON.stringify({ coinsCents: 600_000, coins: 6000, coinSub: 0, walletV: 2, gems: 1, relicFragments: 1, stats: {} }));
  monuments.adjustStock('real', id, 'pierre', 50, { kind: 'admin', ref: 'seed' });
  monuments.adjustStock('real', id, 'argile', 20, { kind: 'admin', ref: 'seed' });
  return id;
}
function newDigling(uid, species) {
  const egg = crypto.randomUUID(), cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
    VALUES (?, 'real', 0, 'fossile_nature', ?, 1, 'admin', ?, ?, 'hatched', ?, 0)`).run(egg, species, uid, uid, cu);
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'fossile_nature', ?, 1, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(cu, egg, species, uid, uid);
  return cu;
}
/** Avance l'horloge des expéditions (dates en base) et celle du village. */
function travel(ms) {
  clock += ms;
  c().exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  c().prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE status = 'away'").run(ms, ms);
}
/** Une expédition publique entière ; `pick` choisit la graine du lieu (0 = première), tirage minimal ailleurs. */
function expedition(zoneId, pick = 0) {
  c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(digling);
  let seedRoll = false;
  const rand = n => { if (n === 10_000) { seedRoll = true; return 0; } if (seedRoll) { seedRoll = false; return Math.min(pick, n - 1); } return 0; };
  explore.depart(player, { creatureUuid: digling, zoneId, requestId: rid() }, { rand });
  travel(2 * HOUR + MIN);
  const requestId = rid(), r = explore.claim(player, { creatureUuid: digling, requestId }).result, after = real(player);
  assert.deepStrictEqual(explore.claim(player, { creatureUuid: digling, requestId }).result, r);
  err(() => explore.claim(player, { creatureUuid: digling, requestId: rid() }), 'nothing_to_claim');
  assert.strictEqual(real(player), after, 'butin crédité une seule fois');
  return r.loot;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); crops.init(); creatures.init(); explore.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', ...GO });
  explore.updateSettings({ normal: { enabled: true, go: 'GO' }, go: 'GO', note: 'test #171' });
  lody = newUser('lody'); player = newUser('voisin');
  digling = newDigling(player, 'fougerol');
});
test.after(() => village._setNow(null));

test('un OFF fait au panel est respecté ; un échec annule tout', () => {
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  previews.updateSettings('crops', { mode: 'off', note: 'urgence' });
  assert.match(crops.applyOpening({ ...crops.OPENING, id: 'essai-off' }).done.crops, /inchangé/);
  assert.strictEqual(c().prepare("SELECT outcome FROM admin_config_decisions WHERE id = 'essai-off'").get().outcome, 'skipped');
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  assert.ok(crops.applyOpening({ ...crops.OPENING, note: '' }).error);
  assert.deepStrictEqual([previews.settings('crops').mode, explore.settings().forage.public.enabled], ['private', false], 'jamais des cultures sans graines, ni l\'inverse');
});

test('ouverture : recette archivée et retirée (anciennes lignes « real » comprises), rien converti, réel intact, une seule fois', () => {
  crops.giveKit(lody);
  go(village.build, lody, { type: 'puits', x: 16, y: 12 });
  go(well.lower, lody, { buildingId: view(lody).buildings.find(b => b.type === 'puits').id });
  go(crops.plant, lody, { px: 2, py: 3, plant: 'ble' });
  c().prepare("UPDATE village_crops SET scope = 'real'").run();   // écriture d'avant cette livraison
  c().prepare("UPDATE village_wells SET scope = 'real'").run();
  const before = [real(lody), real(player)];
  const r = crops.applyOpening();
  assert.deepStrictEqual(r.done, { crops: 'public', well: 'public', forage: 'public', sandboxAccounts: 1 });
  assert.deepStrictEqual([real(lody), real(player)], before);
  for (const t of ['village_crops', 'village_wells']) assert.strictEqual(c().prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0, t);
  assert.deepStrictEqual([crops.stockOf('sandbox', lody), view(lody).crops.stock, view(lody).buildings.length], [{}, {}, 1]);
  const a = JSON.parse(c().prepare("SELECT details FROM village_audit WHERE action = 'sandbox_archive'").get().details);
  assert.deepStrictEqual([a.crops.length, a.wells.length, a.buildings.length, a.stock.find(x => x.item === 'graine_ble').qty], [1, 1, 1, 2]);
  assert.match(village.catalog().find(x => x.id === 'champ').descriptions.fr, /^Décoration/, 'plus d\'annonce trompeuse');
  assert.strictEqual(crops.applyOpening(), null);
  previews.updateSettings('crops', { mode: 'off' });
  assert.strictEqual(crops.applyOpening(), null);
  assert.strictEqual(previews.settings('crops').mode, 'off');
  previews.updateSettings('crops', { mode: 'public', ...GO });
});

test('aucune impasse : chaque culture ouverte a une graine trouvable et annoncée, rien de minable ni de vendable', () => {
  const v = view(player).crops;
  assert.deepStrictEqual([v.test, v.speed], [false, 1]);
  assert.deepStrictEqual(Object.fromEntries(v.plants.map(p => [p.id, p.sources.map(n => n.fr)])),
    { ble: ['Lisière des bois', 'Rives du lac'], roncier: ['Lisière des bois'], lampiole: ['Rives du lac'] });
  assert.deepStrictEqual(v.plants.map(p => p.durationMs / HOUR), [4, 12, 24], 'aucune accélération');
  assert.strictEqual(v.well.durationMs, 30 * MIN);
  for (const id of [...v.plants.flatMap(p => [p.seed, p.harvest]), 'seau_eau']) assert.ok(monuments.resources().has(id) && !monuments.materials().has(id), id);
  assert.ok(forage.diet(forage.dietKey(forage.SPECIES_DIETS.mousselin)).eats.includes('seed'), 'Mousselin, premier Digling de chaque compte, rapporte des graines');
  err(() => crops.giveKit(player), 'not_listed');
  explore.updateSettings({ forage: { public: { enabled: false } } });
  assert.ok(view(player).crops.plants.every(p => !p.sources.length), 'butins en pause : aucune source annoncée');
  explore.updateSettings({ forage: { public: { enabled: true } } });
});

test('boucle réelle : expédition → graine → puits payé → seau → arrosage → pousse → récolte → parcelle libre', () => {
  err(() => go(crops.plant, player, { px: 2, py: 3, plant: 'ble' }), 'no_seed');
  const loot = expedition('lisiere', 1);
  assert.deepStrictEqual([loot.graine_ble, inv(player, 'graine_ble')], [1, 1]);

  err(() => go(village.build, player, { type: 'puits', x: 16, y: 12 }, { mayWrite: () => false }), 'not_controller');
  const coins = JSON.parse(db.getUserSave(player).data).coinsCents;
  once(village.build, player, { type: 'puits', x: 16, y: 12 });
  const b = view(player).buildings.find(x => x.type === 'puits');
  assert.deepStrictEqual([coins - JSON.parse(db.getUserSave(player).data).coinsCents, inv(player, 'pierre'), inv(player, 'argile'), b.test], [500_000, 10, 5, false]);

  once(crops.plant, player, { px: 2, py: 3, plant: 'ble' });
  assert.strictEqual(inv(player, 'graine_ble'), 0);
  err(() => go(crops.plant, player, { px: 4, py: 3, plant: 'ble' }), 'parcel_built');
  err(() => go(village.move, player, { buildingId: b.id, x: 8, y: 12 }), 'crop');
  const id = view(player).crops.plots[0].id;
  err(() => go(crops.water, player, { cropId: id }), 'no_water');

  once(well.lower, player, { buildingId: b.id });
  clock += 30 * MIN - 1;
  err(() => go(well.raise, player, { buildingId: b.id }), 'well_wait');
  clock += 1;
  const rev = view(player).rev;
  once(well.raise, player, { buildingId: b.id });
  err(() => go(well.raise, player, { buildingId: b.id, expectRev: rev }), 'stale');
  err(() => go(well.raise, player, { buildingId: b.id }), 'well_empty');
  assert.strictEqual(inv(player, 'seau_eau'), 1);

  once(crops.water, player, { cropId: id });
  clock += 4 * HOUR - 1;
  err(() => go(crops.harvest, player, { cropId: id }), 'not_ripe');
  clock += 1;
  crops._setRand(k => k - 1);   // tirage imposé : récolte maximale, graine non rendue (60 % au hasard depuis #227, couvert par seeds-227.test.js)
  const n = once(crops.harvest, player, { cropId: id }).result.qty;
  crops._setRand(null);
  assert.ok(n >= 3 && n <= 5);
  err(() => go(crops.harvest, player, { cropId: id }), 'crop_gone');
  assert.deepStrictEqual([ledger(player, 'graine_ble'), ledger(player, 'seau_eau'), ledger(player, 'ble')],
    [['exploration:1', 'crop_plant:-1'], ['well:1', 'crop_water:-1'], [`crop_harvest:${n}`]], 'journal réel complet');
  assert.ok(Grid.parcelFree({ parcelSize: 4 }, view(player).buildings, { px: 2, py: 3 }) && !view(player).crops.plots.length);
  assert.ok(monuments.playerView(player).stock.some(i => i.item === 'ble' && i.names.fr === 'Blé'));
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM preview_sandbox_stock WHERE user_id = ?').get(player).n, 0);
});

test('roncier et lampiole : graine de leur lieu ; sec = pause sans perte ; déterrer rend graine et eau', () => {
  assert.strictEqual(expedition('lisiere', 0).graine_roncier, 1);
  assert.strictEqual(expedition('rives_lac', 0).graine_lampiole, 1);
  const buildingId = view(player).buildings.find(x => x.type === 'puits').id;
  const bucket = () => { go(well.lower, player, { buildingId }); clock += 30 * MIN; go(well.raise, player, { buildingId }); };
  go(crops.plant, player, { px: 2, py: 3, plant: 'roncier' });
  const id = view(player).crops.plots[0].id, st = () => Grid.cropState(view(player).crops.plots[0], clock);
  bucket(); go(crops.water, player, { cropId: id });
  clock += 90 * 24 * HOUR;
  assert.deepStrictEqual([st().state, st().grownMs], ['thirsty', 6 * HOUR]);
  bucket(); go(crops.water, player, { cropId: id });
  clock += 6 * HOUR;
  assert.strictEqual(go(crops.harvest, player, { cropId: id }).result.item, 'baies');
  go(crops.plant, player, { px: 2, py: 3, plant: 'lampiole' });
  const lamp = view(player).crops.plots[0].id;
  bucket(); go(crops.water, player, { cropId: lamp });
  once(crops.uproot, player, { cropId: lamp });
  assert.deepStrictEqual([inv(player, 'graine_lampiole'), inv(player, 'seau_eau')], [1, 1]);
});

test('OFF, redémarrage et réinitialisation de la recette : vraies cultures, seau, puits et stocks conservés', () => {
  const buildingId = view(player).buildings.find(x => x.type === 'puits').id;
  go(crops.plant, player, { px: 2, py: 3, plant: 'lampiole' });
  go(well.lower, player, { buildingId });
  const snap = () => JSON.stringify([real(player), c().prepare('SELECT * FROM village_crops').all(), c().prepare('SELECT * FROM village_wells').all()]), before = snap();
  previews.updateSettings('crops', { mode: 'off' });
  assert.strictEqual(view(player).crops, null);
  err(() => go(crops.water, player, { cropId: 1 }), 'crops_off');
  assert.ok(monuments.playerView(player).stock.find(i => i.item === 'seau_eau').names.fr, 'un bien possédé garde son nom');
  // Retour en recette pour ce compte : le réel est invisible, intouchable et survit à la réinitialisation
  previews.updateSettings('crops', { mode: 'private', privateAccounts: ['voisin'], note: 'test' });
  assert.deepStrictEqual([view(player).crops.test, view(player).crops.plots], [true, []]);
  err(() => go(well.lower, player, { buildingId }), 'well_gone');
  previews.resetSandbox('crops', player, { confirm: 'crops' });
  previews.resetSandbox('crops', previews.SHARED, { confirm: 'crops' });
  previews.updateSettings('crops', { mode: 'public', ...GO });
  crops.init(); explore.init();   // redémarrage
  assert.strictEqual(crops.applyOpening(), null);
  assert.strictEqual(snap(), before);
  assert.deepStrictEqual([view(player).crops.plots.length, view(player).crops.well.buckets.length], [1, 1]);
});

test('points « nouveau » : cultures et puits pour tous, éteints en OFF', () => {
  const has = uid => discovery.playerView(uid).features.map(f => f.key).filter(k => ['crops', 'well'].includes(k));
  assert.deepStrictEqual([has(lody), has(player)], [['crops', 'well'], []]);
  previews.updateSettings('crops', { mode: 'off' });
  assert.deepStrictEqual(has(lody), []);
});
