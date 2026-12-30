/**
 * #224 — trois derniers types communs (Glace 150 m, Air 300 m, Foudre 600 m) : données, décision unique, six paliers #206 intacts, rattrapage
 * des comptes déjà profonds, une fois à vie ; le carnivore de Glace éclot en 3 h et rapporte viande et cuir de la vraie Lisière.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-common-224-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const forage    = require('../server/creatureForage');
const facing    = require('../server/creatureFacing');
const { PROGRESS_SPECIES_206, PROGRESS_EDITIONS_206 } = require('../server/progressEggs206');
const { COMMON_SPECIES_224: SPECIES, COMMON_EDITIONS_224: EDITIONS } = require('../server/commonTypes224');

const H = 3_600_000, ALL = [50, 100, 150, 200, 300, 400, 600, 750, 1000];
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const D206 = creatures.OWNER_DECISIONS.find(d => d.kind === 'progress206'), D224 = creatures.OWNER_DECISIONS.find(d => d.kind === 'progress224');
let seq = 0;
const newUser = (name = `u224_${++seq}`) => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
const depth = (u, d) => c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES ((SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1), ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth`).run(u, d);
const got = r => r.map(x => x.depth);
const dump = ids => JSON.stringify([c().prepare(`SELECT * FROM creature_species WHERE id IN (${ids.map(() => '?')}) ORDER BY id`).all(...ids), c().prepare("SELECT * FROM creature_eggs ORDER BY uuid").all()]);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/iconStudio').init(); creatures.init(); explore.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  newUser('lody');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 224' });
});

test('espèces : communes, types manquants, régimes voulus, noms internationaux, stats au niveau des six premières, visuels versionnés', () => {
  assert.deepStrictEqual(SPECIES.map(s => [s.id, s.typeId, s.diet, s.dietDetail ?? null, s.incubation.durationHours, s.rarity]),
    [['sleeto', 'glace', 'carnivore', null, 3, 'commun'], ['wafto', 'air', 'herbivore', null, 7, 'commun'], ['rumblo', 'foudre', 'omnivore', null, 10, 'commun']]);
  assert.deepStrictEqual(EDITIONS.map(e => [e.id, e.minDepth, e.speciesId]), [['palier_150', 150, 'sleeto'], ['palier_300', 300, 'wafto'], ['palier_600', 600, 'rumblo']]);
  const all = [...PROGRESS_SPECIES_206, ...SPECIES], sum = s => Object.values(s.stats).reduce((a, b) => a + b, 0), old = PROGRESS_SPECIES_206.map(sum);
  assert.strictEqual(new Set(all.map(s => s.typeId)).size, 9, 'une espèce commune par type');
  for (const s of SPECIES) {
    assert.ok(sum(s) >= Math.min(...old) && sum(s) <= Math.max(...old), `${s.id} : ${sum(s)}`);
    assert.strictEqual(new Set(Object.values(s.names)).size, 1); assert.match(s.names.fr, /^[A-Z][a-z]{3,7}$/);
    const files = fs.readdirSync(path.join(__dirname, '..', 'art/creatures', s.id)), cre = files.find(f => /^creature-[0-9a-f]{16}\.webp$/.test(f));
    assert.ok(cre && files.some(f => /^oeuf-[0-9a-f]{16}\.webp$/.test(f)) && Object.hasOwn(facing.FACING, cre.slice(9, 25)), s.id);
  }
});

test('décision unique : trois paliers ajoutés, anciens œufs et fiches intacts, joueur déjà profond rattrapé une seule fois', () => {
  creatures.applyOwnerDecisions([D206]);
  const deep = newUser(), mid = newUser(); depth(deep, 1200); depth(mid, 420);
  assert.deepStrictEqual(got(creatures.processProgress(deep)), [50, 100, 200, 400, 750, 1000]); creatures.processProgress(mid);
  assert.strictEqual(creatures.progressGoal(deep), null);
  const ids = PROGRESS_SPECIES_206.map(s => s.id), before = dump(ids), eds = JSON.stringify(creatures.editions().filter(e => !EDITIONS.some(x => x.id === e.id)));
  const [r] = creatures.applyOwnerDecisions([D224]);
  assert.deepStrictEqual(Object.values(r.done.steps), ['sleeto : active', 'wafto : active', 'rumblo : active']);
  assert.deepStrictEqual(creatures.applyOwnerDecisions([D224]), [], 'jamais rejouée');
  assert.strictEqual(dump(ids), before); assert.strictEqual(JSON.stringify(creatures.editions().filter(e => !EDITIONS.some(x => x.id === e.id))), eds, 'fossiles, Noël et paliers existants inchangés');
  assert.deepStrictEqual(got(creatures.processProgress(deep, { trigger: 'session' })), [150, 300, 600]);
  assert.deepStrictEqual(got(creatures.processProgress(mid, { trigger: 'session' })), [150, 300]);
  for (const u of [deep, mid]) assert.deepStrictEqual(creatures.processProgress(u), [], 'F5, second appareil');
  assert.strictEqual(creatures.progressGoal(mid).depth, 600);
  const v = creatures.progressView(deep);
  assert.deepStrictEqual([v.owned, v.steps.map(x => x.depth)], [9, ALL]); assert.ok(!/sleeto|wafto|rumblo/i.test(JSON.stringify(v)), 'Diglings secrets');
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND channel = 'progress' AND json_extract(provenance, '$.source') = 'progress'").get(deep).n, 9);
});

test('neuf paliers indépendants, 1 m avant puis à l\'heure ; nouvelle saison sans doublon ; OFF du panel sans perte', () => {
  const u = newUser();
  for (const d of ALL) { depth(u, d - 1); assert.deepStrictEqual(creatures.processProgress(u), [], `${d - 1} m`); depth(u, d); assert.deepStrictEqual(got(creatures.processProgress(u)), [d]); }
  c().prepare("UPDATE season_rankings SET max_depth = 0 WHERE user_id = ?").run(u); assert.deepStrictEqual(creatures.processProgress(u), []);
  const w = newUser(); depth(w, 160); creatures.updateSettings({ progress: { enabled: false } }, { actor: 'admin' }); assert.deepStrictEqual(creatures.processProgress(w), []);
  creatures.updateSettings({ progress: { enabled: true } }, { actor: 'admin' }); assert.deepStrictEqual(got(creatures.processProgress(w)), [50, 100, 150]);
  assert.deepStrictEqual(creatures.processProgress(null), [], 'invité');
});

test('Glace : 3 h exactement avec 3 charbons, éclosion ordinaire, vraie sortie de 30 min avec bois, matériau, viande et cuir', () => {
  const d0 = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d0.forage.public.enabled = true; d0.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d0));
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 224' });
  assert.ok(!explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205'))[0].error);
  const u = newUser(); depth(u, 150); const egg = creatures.processProgress(u).find(e => e.depth === 150).uuid;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, 'incubateur', 16, 12, 2, 2, '2026-01-01 00:00:00')").run(u);
  monuments.adjustStock('real', u, 'charbon', 3, { kind: 'mined' });
  const real = Date.now, t0 = real();
  try {
    Date.now = () => t0;
    creatures.incubate(u, { eggUuid: egg, requestId: rid() }); creatures.fuel(u, { eggUuid: egg, qty: 3, requestId: rid() });
    Date.now = () => t0 + 3 * H - 1000;   // réserve au plus juste : arrondi toléré sous la seconde (#216)
     assert.throws(() => creatures.hatch(u, { eggUuid: egg, requestId: rid() }), e => e.code === 'not_ready');
    Date.now = () => t0 + 3 * H;
    const cr = creatures.hatch(u, { eggUuid: egg, requestId: rid() }, { roll: () => 0 }).result.creature;
    assert.strictEqual(cr.speciesId, 'sleeto');
    assert.ok(!['faible', 'forte', 'parfaite'].includes(cr.resonance) && !creatures.playerView(u).creatures[0].resonance?.level, 'jamais de Résonance rare pour un œuf garanti');
    const r = explore.depart(u, { creatureUuid: cr.uuid, zoneId: 'lisiere', requestId: rid() }).result;
    assert.strictEqual(new Date(r.endsAt).getTime() - (t0 + 3 * H), 1_765_000, 'Glace niveau 1 : 30 min / 1,02 (#254)');
    const loot = JSON.parse(c().prepare('SELECT loot FROM creature_explorations WHERE creature_uuid = ?').get(cr.uuid).loot);
    assert.ok(loot.bois >= 2 && loot.bois <= 4 && (loot.pierre || loot.granite), JSON.stringify(loot));
    // Tirage réel : une graine est possible pour toute espèce depuis #227 (6,25 %), les baies et herbes restent exclues
    assert.ok(Object.keys(loot).every(k => /^graine_/.test(k) || ['bois', 'pierre', 'granite', 'insectes', 'soie', 'viande', 'cuir', 'croc', 'corne'].includes(k)), JSON.stringify(loot));
  } finally { Date.now = real; }
  // Barème réel : ce que chaque espèce peut trouver, sans avoir touché aux tables
  const cfg = forage.publicCfg(explore.settings().forage), items = (z, sp) => { const p = forage.preview(cfg, z, forage.dietKey(creatures.speciesDiet(sp))); return p.items.map(x => x.item); };
  assert.deepStrictEqual(cfg.tables, forage.DEFAULT_PUBLIC.tables);
  assert.deepStrictEqual(items('lisiere', 'sleeto'), ['insectes', 'soie', 'viande', 'cuir', 'croc', 'corne']); assert.deepStrictEqual(items('rives_lac', 'sleeto'), ['roseau', 'insectes', 'poisson']);
  for (const id of ['wafto', 'rumblo', 'embrik', 'ripplo']) assert.ok(!items('lisiere', id).some(k => ['viande', 'cuir', 'croc', 'corne'].includes(k)), id);
  assert.deepStrictEqual(items('lisiere', 'wafto'), ['baies', 'herbes']); assert.deepStrictEqual(items('lisiere', 'rumblo'), ['baies', 'herbes', 'insectes', 'soie']);
});
