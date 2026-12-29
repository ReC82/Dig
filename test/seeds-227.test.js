/**
 * #227 (lot 1) — Graine à la récolte et graines pour tous les Diglings : chance figée à la plantation, un seul tirage de 0 ou 1 graine, crédit unique
 * (renvoi, second appareil), cultures d'avant #227 sans tirage, réglages bornés ; en expédition, tous les régimes, bonus de niveau plafonné et figé au départ,
 * un seul jet, Niviko hivernal inchangé. Tirages déterministes.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-seeds-227-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const forage = require('../server/creatureForage');
const crops = require('../server/crops');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const training = require('../server/training');

const MIN = 60_000, H = 60 * MIN;
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T10:00:00Z'), seq = 0;
const realNow = Date.now; let offset = 0;
const inv = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0;
const ledger = (u, kind) => c().prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ? AND kind = ?').get(u, kind).n;
const go = (fn, u, body = {}) => fn(u, { requestId: rid(), ...body });
const plots = u => village.playerView(u).crops.plots;
function player() {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`t227_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coinsCents: 5_000_000, gems: 5, relicFragments: 5, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  [[3, 3], [4, 3], [2, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u);
  for (const [i, q] of Object.entries({ graine_ble: 5, graine_lampiole: 5, seau_eau: 20 })) monuments.adjustStock('real', u, i, q, { kind: 'admin', ref: rid() });
  return u;
}
function digling(u, species = 'mousselin', level = 1) {
  const cu = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0, ?)`).run(cu, crypto.randomUUID(), species, u, u, level);
  return cu;
}
/** Plante, arrose et mûrit ; rend l'identifiant de la culture. */
function grow(u, plant = 'ble', px = 4) {
  go(crops.plant, u, { px, py: 3, plant });
  const p = plots(u).find(x => x.px === px);
  for (let i = 0; i < p.waterNeeded; i++) go(crops.water, u, { cropId: p.id });
  clock += p.durationMs;
  return p.id;
}
/** Récolte avec un tirage imposé (0–99). */
function harvest(u, cropId, n, requestId = rid()) {
  crops._setRand(() => n);
  try { return crops.harvest(u, { requestId, cropId }); } finally { crops._setRand(null); }
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); village.init(); crops.init(); require('../server/leather').init(); training.init(); creatures.init(); explore.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village', 'creatures', 'crops', 'training']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #227' });
  explore.updateSettings({ normal: { enabled: true, durationMinutes: 30, staminaCost: 10 }, givre: { enabled: true }, go: 'GO', note: 'test #227' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);   // barème de production (#205)
  Object.assign(d.forage.public, { enabled: true, openedAt: '2026-12-26T14:40:31.667Z', findsMin: 1, finds: 2, seedChancePct: 6.25 });
  d.harvest = { ...explore.DEFAULT_HARVEST, activeAt: '2026-12-27T20:48:12.329Z' };
  c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
});
test.after(() => { village._setNow(null); Date.now = realNow; });

test('récolte : 0 ou 1 graine selon le tirage, rendement inchangé, chance annoncée avant de planter', () => {
  const u = player();
  const p = village.playerView(u).crops.plants;
  assert.deepStrictEqual([p.find(x => x.id === 'ble').chancePct, p.find(x => x.id === 'lampiole').chancePct], [60, 45], 'graine rare : moins souvent');
  const win = harvest(u, grow(u), 59).result;
  assert.deepStrictEqual([win.seed, win.seedQty, inv(u, 'graine_ble')], ['graine_ble', 1, 5]);
  assert.ok(win.qty >= 3 && win.qty <= 5); assert.strictEqual(inv(u, 'ble'), win.qty);
  const lost = harvest(u, grow(u), 60).result;
  assert.deepStrictEqual([lost.seedQty, inv(u, 'graine_ble')], [0, 4]);
  assert.strictEqual(inv(u, 'ble'), win.qty + lost.qty);
  assert.strictEqual(harvest(u, grow(u, 'lampiole'), 45).result.seedQty, 0);
  assert.deepStrictEqual(c().prepare("SELECT seed_pct, seed_back FROM village_crops WHERE user_id = ? ORDER BY id").all(u).map(r => [r.seed_pct, r.seed_back]), [[60, 1], [60, 0], [45, 0]]);
});

test('renvoi, second appareil, trop tôt : une seule graine, jamais de second tirage', () => {
  const u = player(), id = grow(u), req = rid();
  clock -= 1; err(() => harvest(u, id, 0), 'not_ripe'); clock += 1;
  const lose = harvest(u, id, 99, req);
  assert.strictEqual(lose.result.seedQty, 0);
  const dup = harvest(u, id, 0, req);
  assert.deepStrictEqual([dup.duplicate, dup.result.seedQty], [true, 0], 'renvoi : même résultat, même avec un meilleur tirage');
  err(() => harvest(u, id, 0), 'crop_gone');
  assert.deepStrictEqual([ledger(u, 'crop_seed_back'), inv(u, 'graine_ble')], [0, 4]);
  const b = grow(u); harvest(u, b, 0); err(() => harvest(u, b, 0), 'crop_gone');
  assert.strictEqual(ledger(u, 'crop_seed_back'), 1);
});

test('contrat figé : un réglage ne change pas une culture en cours ; culture d\'avant #227 : aucun tirage', () => {
  const u = player(), id = grow(u);
  crops.updateSettings({ plants: { ble: { seedPct: 0 } } });
  assert.strictEqual(harvest(u, id, 59).result.seedQty, 1, '60 % gardés');
  assert.strictEqual(harvest(u, grow(u), 0).result.seedQty, 0, '0 % : jamais');
  crops.updateSettings({ plants: { ble: { seedPct: 60 } } });
  const old = grow(u); c().prepare('UPDATE village_crops SET seed_pct = NULL WHERE id = ?').run(old);
  const r = harvest(u, old, 0).result;
  assert.deepStrictEqual([r.seed, r.seedQty], [undefined, undefined]);
  err(() => crops.updateSettings({ plants: { ble: { seedPct: 90 } } }), 'bad_setting');
  err(() => crops.updateSettings({ plants: { ble: { seedPct: 100, seedCap: 100 } } }), 'bad_setting');
  for (const p of crops.PLANTS) { const s = crops.settings().plants[p.id]; assert.ok(s.seedPct > 0 && s.seedPct <= s.seedCap && s.seedCap < 100, p.id); }
  assert.deepStrictEqual([crops.seedChance({ seedPct: 60, seedCap: 85 }, 25), crops.seedChance({ seedPct: 60, seedCap: 85 }, 90), crops.seedChance({ seedPct: 45, seedCap: 70 }, 25)], [85, 85, 70]);
});

test('déterrer rend exactement la graine plantée, sans tirage', () => {
  const u = player(); go(crops.plant, u, { px: 4, py: 3, plant: 'ble' });
  go(crops.uproot, u, { cropId: plots(u)[0].id });
  assert.deepStrictEqual([inv(u, 'graine_ble'), ledger(u, 'crop_seed_back')], [5, 0]);
});

test('expéditions : chaque régime trouve les graines du lieu, et seulement celles-là ; les autres butins suivent le régime', () => {
  const pub = forage.publicCfg(explore.settings().forage);
  for (const [zone, seeds] of [['lisiere', ['graine_ble', 'graine_roncier']], ['rives_lac', ['graine_ble', 'graine_lampiole']]]) for (const key of forage.DIET_KEYS) {
    const pv = forage.preview(pub, zone, key);
    assert.deepStrictEqual(pv.seeds.map(s => s.item).sort(), seeds, `${zone}/${key}`);
    assert.ok(pv.items.every(i => forage.CARRIED.has(i.item) || forage.diet(key).eats.includes(forage.resource(i.item).food)));
  }
  assert.deepStrictEqual(forage.preview({ ...pub, tables: { vide: [{ item: 'baies', min: 1, max: 1 }] } }, 'vide', 'carnivore').seeds, [], 'lieu sans graine : aucune');
  // Espèce d'événement en sortie ordinaire (#229) : même règle
  assert.ok(Object.keys(explore.trialTrip('givrelutin', [], () => 0).loot).some(k => k.startsWith('graine_')));
});

test('niveau : +0,25 point par niveau, +2,25 au plus, figé au départ, un seul jet de graine', () => {
  assert.deepStrictEqual([1, 2, 5, 10, 50].map(l => training.seedAt(l)), [0, 0.25, 1, 2.25, 2.25]);
  const u = player(), one = digling(u, 'mousselin', 1), ten = digling(u, 'mousselin', 10);
  const pct = cu => explore.creatureState({ uuid: cu }, u).zones[0].forage;
  assert.deepStrictEqual([pct(one).seedChancePct, pct(one).seedBonus, pct(ten).seedChancePct, pct(ten).seedBonus], [6.25, undefined, 8.5, 2.25]);
  assert.deepStrictEqual(village.playerView(u).crops.seedTrip, { pct: 6.25, levelMax: 2.25 });
  // Tirage de graine reconnu à son échelle (10 000) : 700 perd à 6,25 %, gagne à 8,5 %
  let rolls = 0;
  const rand = n => { if (n === 10_000) { rolls++; return 700; } return 0; };
  const seeds = cu => { explore.depart(u, { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() }, { rand });
    const e = c().prepare('SELECT loot, params FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(cu);
    return [Object.entries(JSON.parse(e.loot)).filter(([k]) => k.startsWith('graine_')).reduce((a, [, q]) => a + q, 0), JSON.parse(e.params).forage.seedChancePct]; };
  assert.deepStrictEqual([seeds(one), rolls], [[0, 6.25], 1]);
  assert.deepStrictEqual([seeds(ten), rolls], [[1, 8.5], 2]);
  // Réglage changé pendant la sortie : butin figé
  training.updateSettings({ harvest: { seedMax: 0 } });
  offset += 31 * MIN; Date.now = () => realNow() + offset;
  const got = explore.claim(u, { creatureUuid: ten, requestId: rid() }).result;
  assert.strictEqual(got.loot.graine_roncier, 1); assert.strictEqual(inv(u, 'graine_roncier'), 1);
  assert.strictEqual(pct(ten).seedBonus, undefined);
  training.updateSettings({ harvest: { seedMax: 225 } });
  err(() => training.updateSettings({ harvest: { seedStep: 0.5 } }), 'bad_setting');
  previews.updateSettings('training', { mode: 'off' });
  assert.strictEqual(training.seedBonus(ten), 0, 'drapeau fermé : aucun bonus');
  previews.updateSettings('training', { mode: 'public', go: 'GO', note: 'test #227' });
});

test('Niviko, sorties hivernales : ni graine ni bonus, ressources inchangées', () => {
  const u = player(), n = digling(u, 'givrelutin', 1), v = explore.creatureState({ uuid: n }, u);
  assert.strictEqual(v.world.id, 'givre'); assert.ok(v.world.zones.every(z => !z.forage)); assert.ok(v.zones.some(z => z.forage?.seeds.length), 'graines dans ses expéditions ordinaires (#229)');
  explore.depart(u, { creatureUuid: n, zoneId: 'grotte_givre', requestId: rid() }, { rand: () => 0 });
  assert.deepStrictEqual(Object.keys(JSON.parse(c().prepare('SELECT loot FROM creature_explorations WHERE creature_uuid = ?').get(n).loot)).sort(), ['bois', 'glace_antique']);
});

test('migration : colonnes ajoutées sans toucher aux cultures existantes, relance sans effet', () => {
  const before = c().prepare('SELECT * FROM village_crops ORDER BY id').all();
  crops.init(); crops.init();
  assert.deepStrictEqual(c().prepare('SELECT * FROM village_crops ORDER BY id').all(), before);
});
