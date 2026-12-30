/**
 * #227 — garantie anti-série noire des graines : au plus 10 retours ordinaires admissibles de suite sans graine, par compte. Règle figée au départ, série comptée
 * au retour (une seule fois), historique repris sans crédit rétroactif, anciens départs intacts, lieux et sorties exclus, tous les régimes, panel, statistiques anonymes.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-seed-sure-227-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), forage = require('../server/creatureForage');
const training = require('../server/training'), leather = require('../server/leather'), village = require('../server/village'), crops = require('../server/crops'), adv = require('../server/adventures');
const rid = () => crypto.randomBytes(8).toString('hex'), c = () => db.getDb(), MIN = 60_000, ROOT = path.join(__dirname, '..');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now; let clock = realNow(), n = 0; Date.now = () => clock; test.after(() => { Date.now = realNow; });
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.kind === 'seedSure227');
const LUCK = () => 0, BAD = k => (k === 10_000 ? 9_999 : 0);   // jet de graine gagné / perdu ; le reste au minimum

const user = name => { const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid); db.upsertUserSave(id, JSON.stringify({ coins: 0, stats: {} })); return id; };
function hatched(uid, sp = 'mousselin') {
  const uuid = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(uuid, crypto.randomUUID(), sp, ++n, uid, uid);
  return uuid;
}
const discover = (u, id) => c().prepare("INSERT INTO adventure_places (scope, user_id, place_id, discovered_ms, seen_ms, run_uuid) VALUES ('real', ?, ?, ?, ?, 'test')").run(u, id, clock, clock);
const row = d => c().prepare('SELECT * FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC').get(d);
const go = (u, d, rand = BAD, zoneId = 'lisiere') => { c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = ? WHERE uuid = ?').run(clock, d); return explore.depart(u, { creatureUuid: d, zoneId, requestId: rid() }, { rand }).result; };
const claim = (u, d, requestId = rid()) => explore.claim(u, { creatureUuid: d, requestId }).result;
const trip = (u, d, rand, zone) => { go(u, d, rand, zone); clock += 31 * MIN; return claim(u, d); };
const seeds = u => c().prepare("SELECT COALESCE(SUM(qty), 0) q FROM inventory_stock WHERE user_id = ? AND item LIKE 'graine_%'").get(u).q;
const streak = u => c().prepare('SELECT streak, given FROM creature_seed_streaks WHERE user_id = ?').get(u);
const pub = () => forage.publicCfg(explore.settings().forage);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); adv.init(); crops.init(); try { require('../server/brotherhoods').init(); } catch (_) { /* confréries hors sujet */ }
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'adventures', 'crops', 'training', 'leather']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 227' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, givre: { enabled: true }, go: 'GO', note: 'test 227' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  Object.assign(d.forage.public, { enabled: true, openedAt: '2026-12-26T14:40:31.667Z' }); c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  for (const k of ['harvest205', 'seeds253']) assert.ok(!explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === k))[0].error);
});

let old, veteran;   // compte présent avant la garantie : 12 retours sans graine, un Digling déjà parti
test('avant la garantie : rien n\'est promis ; ouverture une seule fois, réglage du panel gardé', () => {
  old = user('ancien'); veteran = [hatched(old), hatched(old, 'sleeto')];
  for (let i = 0; i < 12; i++) assert.strictEqual(trip(old, veteran[0]).seedSure, undefined);
  assert.strictEqual(seeds(old), 0); assert.strictEqual(explore.seedSeries(old), null, 'garantie coupée : rien d\'affiché');
  c().exec('DELETE FROM creature_seed_streaks');   // comme en production : aucune série tenue avant cette version
  go(old, veteran[1]);
  c().exec('SAVEPOINT s'); explore.updateSettings({ forage: { public: { seedGuarantee: 5 } } }); assert.match(explore.applyOwnerDecisions(DEC())[0].done.seedGuarantee, /gardé/); assert.strictEqual(pub().seedGuarantee, 5); c().exec('ROLLBACK TO s; RELEASE s');
  assert.deepStrictEqual(explore.applyOwnerDecisions(DEC())[0].done, { seedGuarantee: 10 }); assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), []); assert.strictEqual(pub().seedGuarantee, 10);
});

test('ancien compte : historique repris, aucun crédit rétroactif, ancien départ inchangé, puis le départ suivant est garanti', () => {
  assert.deepStrictEqual(explore.seedSeries(old), { n: 9, max: 10 }); assert.strictEqual(streak(old), undefined, 'une lecture n\'écrit rien'); assert.strictEqual(seeds(old), 0);
  clock += 31 * MIN; const before = row(veteran[1]), r = claim(old, veteran[1]);
  assert.strictEqual(r.seedSure, undefined); assert.deepStrictEqual(r.loot, JSON.parse(before.loot)); assert.deepStrictEqual([seeds(old), streak(old).streak], [0, 13]);
  const s = trip(old, veteran[0]); assert.ok(['graine_ble', 'graine_roncier'].includes(s.seedSure)); assert.deepStrictEqual([s.loot[s.seedSure], seeds(old)], [1, 1]); assert.deepStrictEqual({ ...streak(old) }, { streak: 0, given: 1 });
});

test('neuf échecs puis la graine au dixième retour ; compteur du compte, tous régimes et Niviko ordinaire ; butin figé intact', () => {
  const u = user('serie'), team = ['mousselin', 'sleeto', 'lithor', 'taupyre', 'ripplo', 'givrelutin'].filter(id => creatures.speciesDiet(id)).map(id => hatched(u, id)); assert.ok(team.length >= 4);
  for (let i = 0; i < 9; i++) { assert.deepStrictEqual(explore.seedSeries(u), { n: i, max: 10 }); assert.strictEqual(trip(u, team[i % team.length]).seedSure, undefined, `retour ${i + 1}`); }
  assert.strictEqual(seeds(u), 0); const d = team[1], r = trip(u, d), e = row(d);
  assert.strictEqual(r.loot[r.seedSure], 1); assert.strictEqual(e.seed_gift, r.seedSure); assert.ok(!Object.keys(JSON.parse(e.loot)).some(forage.isSeed), 'tirage d\'origine conservé');
  assert.deepStrictEqual(JSON.parse(e.params).forage.pity, { max: 10, item: r.seedSure }); assert.strictEqual(c().prepare("SELECT qty FROM creature_explore_loot WHERE exploration_id = ? AND item = ?").get(e.id, r.seedSure).qty, 1);
  assert.strictEqual(explore.creatureState({ uuid: d }, u).last.loot[r.seedSure], 1, 'dernier butin complet'); assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM inventory_ledger WHERE user_id = ? AND item LIKE 'graine_%'").get(u).n, 1);
  assert.deepStrictEqual(explore.seedSeries(u), { n: 0, max: 10 });
  // La graine garantie se plante
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); assert.strictEqual(monuments.stockOf('real', u)[r.seedSure], 1);
});

test('chaque régime : jet de graine réel dans le lieu, et garantie au dixième pour un seul Digling de ce régime', () => {
  const by = new Map(creatures.species().map(sp => [forage.dietKey(sp), sp.id]).filter(x => x[0])); let k = 0;
  for (const key of forage.DIET_KEYS) {
    const sp = by.get(key); assert.ok(sp, `${key} : une espèce`); const u = user(`regime${k++}`), d = hatched(u, sp);
    const lucky = trip(u, d, LUCK); assert.strictEqual(Object.keys(lucky.loot).filter(forage.isSeed).length, 1, `${key} : graine tirée`); assert.strictEqual(lucky.seedSure, undefined); assert.strictEqual(seeds(u), 1);
    for (let i = 0; i < 9; i++) trip(u, d); assert.ok(trip(u, d).seedSure, `${key} : garantie`); assert.strictEqual(seeds(u), 2);
  }
});

test('graine trouvée : série remise à zéro, jamais deux graines dans la même sortie', () => {
  const u = user('chance'), d = hatched(u); for (let i = 0; i < 9; i++) trip(u, d);
  const r = trip(u, d, LUCK); assert.strictEqual(r.seedSure, undefined); assert.deepStrictEqual([Object.entries(r.loot).filter(([i]) => forage.isSeed(i)).map(x => x[1]), streak(u).streak, streak(u).given], [[1], 0, 0]);
});

test('retours simultanés, renvoi et second appareil : une seule garantie, un seul crédit', () => {
  const u = user('groupe'), ids = Array.from({ length: 15 }, () => hatched(u)); for (const d of ids) go(u, d); clock += 31 * MIN;
  const k = rid(), a = explore.claimAll(u, { requestId: k }).result; assert.strictEqual(a.count, 15); assert.ok(a.seedSure); assert.strictEqual(a.loot[a.seedSure], 1);
  assert.deepStrictEqual([seeds(u), streak(u).streak, streak(u).given], [1, 5, 1]); err(() => explore.claimAll(u, { requestId: k }), 'nothing_to_claim');
  for (let i = 0; i < 4; i++) trip(u, ids[i]); go(u, ids[9]); clock += 31 * MIN; const q = rid(), one = claim(u, ids[9], q); assert.ok(one.seedSure);
  assert.deepStrictEqual(claim(u, ids[9], q), one, 'même demande, même réponse'); err(() => claim(u, ids[9]), 'nothing_to_claim'); assert.deepStrictEqual([seeds(u), streak(u).given], [2, 2]);
});

test('hors série : pas rentré, aventure, monde exclusif, lieu à graine rare seule, lieu sans graine ; aucune graine rare garantie', () => {
  const u = user('exclus'), d = hatched(u), niv = hatched(u, 'givrelutin'); discover(u, 'vallon_lucioles'); for (let i = 0; i < 9; i++) trip(u, d);
  go(u, d); err(() => claim(u, d), 'not_back'); assert.strictEqual(streak(u).streak, 9); c().prepare("UPDATE creature_explorations SET status = 'cancelled' WHERE creature_uuid = ? AND status = 'away'").run(d); assert.strictEqual(streak(u).streak, 9);
  const rare = trip(u, d, BAD, 'vallon_lucioles'); assert.deepStrictEqual([rare.seedSure, streak(u).streak, JSON.parse(row(d).params).forage.pity], [undefined, 9, undefined]);
  c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = ? WHERE uuid = ?').run(clock, niv); explore.depart(u, { creatureUuid: niv, zoneId: explore.WORLDS[0].zones[0].id, requestId: rid() }, { rand: BAD }); clock += 31 * MIN; assert.strictEqual(claim(u, niv).seedSure, undefined); assert.strictEqual(streak(u).streak, 9);
  c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = ? WHERE uuid = ?').run(clock, d); adv.depart(u, { creatureUuid: d, requestId: rid() }); clock += 24 * 60 * MIN; assert.strictEqual(claim(u, d).adventure, true); assert.strictEqual(streak(u).streak, 9);
  for (const zone of Object.keys(pub().tables)) for (let i = 0; i < 6; i++) { const p = forage.pityOf(pub(), zone, k => i % k); if (p) assert.ok(!forage.RARE_SEEDS.has(p.item) && pub().tables[zone].some(e => e.item === p.item), `${zone} ${p.item}`); assert.strictEqual(!p, ['vallon_lucioles', 'ravin_racines', 'hautes_terres'].includes(zone), zone); }
  const none = { ...pub(), tables: { x: [{ item: 'herbes', min: 1, max: 2 }] } }; assert.strictEqual(forage.pityOf(none, 'x', () => 0), null); assert.strictEqual(forage.pityCounts(forage.preview(none, 'x', 'herbivore')), false);
  assert.strictEqual(forage.pityOf({ ...pub(), seedZones: { lisiere: 0 } }, 'lisiere', () => 0), null, 'lieu mis à 0 % : aucune graine');
});

test('panel : seuil réglable et coupure, départs en cours gardent leur règle, saisie contrôlée ; statistiques sans aucun nom', () => {
  const u = user('panel'), a = hatched(u), b = hatched(u); for (let i = 0; i < 8; i++) trip(u, a);
  go(u, a); const set = v => explore.updateSettings({ forage: { public: { seedGuarantee: v } } }, { actor: 'admin' });
  for (const v of [1, 51, -1, 2.5, '', null]) err(() => set(v), 'bad_setting');
  set(0); assert.strictEqual(explore.seedSeries(u), null); go(u, b); clock += 31 * MIN; assert.strictEqual(claim(u, b).seedSure, undefined, 'parti garantie coupée'); assert.ok(claim(u, a).seedSure, 'parti avec la garantie : due');
  set(3); assert.deepStrictEqual(explore.seedSeries(u), { n: 0, max: 3 }); trip(u, a); trip(u, a); assert.ok(trip(u, a).seedSure); set(10);
  const s = explore.adminView().seedStats, raw = JSON.stringify(s); assert.ok(!/panel|serie|ancien|user/i.test(raw)); const l = s.rows.filter(r => r.zone === 'lisiere'); assert.ok(l.reduce((x, r) => x + r.returns, 0) > 50 && l.some(r => r.sure > 0 && r.found > 0 && r.expected > 0)); assert.ok(s.given >= 5 && s.longest >= 9);
});

test('écrans : série dans la vue du joueur et le conseil des cultures ; lieu rare signalé ; textes présents', () => {
  const u = user('vue'), d = hatched(u); discover(u, 'vallon_lucioles'); trip(u, d); const v = adv.playerView(u);
  assert.deepStrictEqual(v.seedSeries, { n: 1, max: 10 }); assert.deepStrictEqual(v.places.map(p => [p.id, p.table.forage.seedCounts]), [['lisiere', true], ['rives_lac', true], ['vallon_lucioles', false]]);
  assert.deepStrictEqual(village.playerView(u).crops.seedTrip.series, { n: 1, max: 10 });
  const read = f => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8'), times = (f, k) => read(f).split(`${k}: '`).length - 1;
  for (const k of ['seed_run', 'seed_next', 'seed_not']) assert.strictEqual(times('js/adventures.js', k), 5, k); for (const k of ['cr_run', 'cr_run_next']) assert.strictEqual(times('js/village.js', k), 4, k); assert.strictEqual(times('js/creatures.js', 'x_seed_sure'), 5);
  assert.match(read('admin/index.html'), /cre-fo-psure[^]*cre-seed-rows/);
});

test('Monte-Carlo : chance par lieu, régime et niveau inchangée par la garantie ; série jamais au-delà de 9 ; 9 sorties ≈ 70 % au niveau 1', () => {
  let s = 227; const rand = k => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * k); };
  const T = 700, N = 1200;   // calcul large : tools/balance/seed-guarantee-227-sim.js
  for (const zone of ['lisiere', 'rives_lac', 'marais_lumineux', 'vallon_lucioles']) for (const key of forage.DIET_KEYS) for (const lv of [0, 2.25]) {
    const cfg = { ...pub(), seedBonus: lv }, f = { ...forage.preview(cfg, zone, key), pity: forage.pityOf(cfg, zone, rand) }, p = f.seedChancePct / 100; let hit = 0, k = 0, worst = 0;
    for (let i = 0; i < T; i++) { const l = forage.roll(cfg, zone, key, rand); if (Object.keys(l).some(forage.isSeed)) hit++; k = forage.pityStep(k, f, l).streak; worst = Math.max(worst, k); }
    assert.ok(Math.abs(hit / T - p) < 5 * Math.sqrt(p * (1 - p) / T), `${zone}/${key}/${lv} : ${hit / T} pour ${p}`); assert.ok(worst <= 9);
  }
  let some = 0; for (let i = 0; i < N; i++) { let ok = false; for (let j = 0; j < 9; j++) ok ||= Object.keys(forage.roll(pub(), 'lisiere', 'herbivore', rand)).some(forage.isSeed); some += ok; } assert.ok(Math.abs(some / N - (1 - 0.875 ** 9)) < 0.065, String(some / N));
});
