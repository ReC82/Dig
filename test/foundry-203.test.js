/**
 * #203 — Vraie Fonderie : file unitaire (sortie à 15/30/45/60 min, stock plein, reprise, longue absence, niveau atteint en cours de lot), droit de pose
 * gratuit unique, prix sans Forge, Forge toujours utilisable avant la pose, lots antérieurs conservés, migration rejouée, retour arrière refusé sans perte,
 * niveaux et réglages, décision unique, missions et notifications.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-fonderie-203-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const smelting  = require('../server/smelting');
const fonderie  = require('../server/foundryBuilding');
const Queue     = require('../server/smeltQueue');
const Assets    = require('../public/js/villageAssets');

const MIN = 60_000, H = 60 * MIN, GO = { go: 'GO', note: 'test #203' }, PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const melt = (uid, qty, body = {}) => go(smelting.start, uid, { recipe: 'lingot_fer', qty, ...body });
const take = (uid, body) => go(smelting.collect, uid, body).result.qty;
const V = uid => village.playerView(uid), S = uid => V(uid).smelting, cat = uid => V(uid).catalog.find(x => x.id === 'fonderie');
const stock = uid => monuments.stockOf('real', uid), coins = uid => JSON.parse(db.getUserSave(uid).data).coinsCents / 100;
const free = (x, y) => ({ type: 'fonderie', x, y, free: true });
const setLevel = (uid, n) => c().prepare("UPDATE village_buildings SET level = ? WHERE user_id = ? AND type = 'fonderie'").run(n, uid);
const maxHouse = uid => c().prepare("UPDATE village_buildings SET level = 10 WHERE user_id = ? AND type = 'maison'").run(uid);   // #297 : niveau ≤ maison
/** Lot de l'ancienne version : seules les colonnes d'avant #203. */
const legacy = (uid, qty, started) => Number(c().prepare("INSERT INTO village_smelts (scope, user_id, recipe, output, qty, cost, version, started_ms, ready_ms) VALUES ('real', ?, 'lingot_fer', 'lingot_fer', ?, '{}', 1, ?, ?)").run(uid, qty, started, started + qty * 15 * MIN).lastInsertRowid);
let clock = Date.parse('2026-12-28T10:00:00Z'), seq = 0;

function player(forge = true, extra = [], parcels = [[3, 3], [4, 3], [3, 4]]) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`fondeur${++seq}`, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  parcels.forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ...(forge ? [['forge', 16, 12, 3]] : []), ...extra]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, w);
  for (const [it, q] of Object.entries({ minerai_fer: 300, charbon: 200, pierre: 50, granite: 50, minerai_or: 20 })) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); smelting.init(); fonderie.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'smelting']) previews.updateSettings(k, { mode: 'public', ...GO });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('moteur pur : avancer en une fois ou par petits pas donne le même résultat, jamais plus que le lot ni que la place', () => {
  const steps = [{ at: -Infinity, cap: 5, unitMs: 15 }, { at: 100, cap: 8, unitMs: 12 }];
  const run = times => { let s = { job: { qty: 12, made: 0, unitStart: null, unitMs: 15, pausedAt: 0, legacy: false }, out: 0 }; for (const t of times) s = Queue.advance(s.job, s.out, t, steps); return s; };
  const once = run([0, 1000]), small = run(Array.from({ length: 1001 }, (_, i) => i));
  assert.deepStrictEqual(once, small);
  // 5 sortis à 75 → pause ; niveau supérieur à 100 (stock 8) → 3 lingots de 12, puis pause à 136
  assert.deepStrictEqual([once.out, once.job.made, once.job.pausedAt, once.doneAt], [8, 8, 136, null]);
  assert.strictEqual(Queue.stopAt({ qty: 12, made: 0, unitStart: 0, unitMs: 15, pausedAt: null }, 0, steps.slice(0, 1)), 75);
});

test('décision : fermé (« bientôt »), puis ouvert à tous une seule fois ; un OFF du panel est respecté', () => {
  const u = player();
  assert.deepStrictEqual([cat(u).status, cat(u).free], ['soon', undefined]);
  err(() => go(village.build, u, free(12, 16)), 'unavailable');
  melt(u, 1); clock += 15 * MIN; assert.strictEqual(take(u), 1, 'fonte dans la Forge, drapeau fermé');
  assert.deepStrictEqual(fonderie.applyOwnerDecisions()[0].done, { foundry_building: 'public' });
  assert.deepStrictEqual(fonderie.applyOwnerDecisions(), []);
  previews.updateSettings('foundry_building', { mode: 'off' });
  assert.strictEqual(fonderie.applyOwnerDecisions([{ ...fonderie.OWNER_DECISIONS[0], id: 'apres-off' }])[0].done.foundry_building, 'inchangé (off)');
  assert.strictEqual(cat(u).status, 'soon');
  previews.updateSettings('foundry_building', { mode: 'public', ...GO });
  assert.strictEqual(cat(u).status, 'active');
});

test('droit gratuit : une Forge, une Fonderie offerte ; rien débité, une seule fois, même rejouée ou bâtiment disparu', () => {
  const u = player(), before = [JSON.stringify(stock(u)), coins(u)];
  assert.deepStrictEqual([cat(u).free, cat(u).recipe.coins, cat(u).check.ok, cat(u).room, cat(u).w, cat(u).h], ['forge', 0, true, true, 2, 2]);
  err(() => go(village.build, u, free(13, 13)), 'collision');   // pose ratée ou annulée : droit intact
  assert.strictEqual(cat(u).free, 'forge');
  const requestId = rid(), r = village.build(u, { ...free(12, 16), requestId });
  assert.deepStrictEqual([r.cost, r.result.building.kind, village.build(u, { ...free(12, 16), requestId }).duplicate], [null, 'foundry', true]);
  assert.deepStrictEqual([JSON.stringify(stock(u)), coins(u)], before);
  err(() => go(village.build, u, free(14, 16)), 'max_count');
  c().prepare("DELETE FROM village_buildings WHERE user_id = ? AND type = 'fonderie'").run(u);
  assert.deepStrictEqual([cat(u).free, cat(u).recipe.coins], [undefined, 3000]);
  err(() => go(village.build, u, free(12, 16)), 'recipe_changed');
  assert.deepStrictEqual([JSON.stringify(stock(u)), coins(u)], before, 'refus sans débit');
});

test('sans Forge : prix du catalogue sans lingot, fonte possible ; construire la Forge ensuite ne donne pas de second droit', () => {
  const u = player(false);
  assert.deepStrictEqual([cat(u).free, cat(u).recipe], [undefined, { coins: 3000, gems: 0, fragments: 0, materials: { pierre: 20, charbon: 10 } }]);
  err(() => melt(u, 1), 'forge_required'); err(() => go(village.build, u, free(12, 16)), 'recipe_changed');
  go(village.build, u, { type: 'fonderie', x: 12, y: 16 });
  assert.deepStrictEqual([coins(u), stock(u).pierre, stock(u).charbon, S(u).host], [1e6 - 3000, 30, 190, 'foundry']);
  melt(u, 1); clock += 15 * MIN; assert.strictEqual(take(u), 1);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'forge', 16, 12, 3, 3)").run(u);
  assert.strictEqual(cat(u).free, undefined);
  err(() => go(village.build, u, free(14, 16)), 'max_count');
});

test('lot ×4 : un lingot à 15, 30, 45 et 60 min, récupération en cours, aucun lingot en double', () => {
  const u = player(); go(village.build, u, free(12, 16));
  const t0 = clock; melt(u, 4);
  assert.deepStrictEqual([stock(u).minerai_fer, stock(u).charbon, S(u).cap, S(u).job.endsAt, S(u).job.stopAt], [288, 196, 5, t0 + 15 * MIN, t0 + 60 * MIN]);
  clock = t0 + 15 * MIN - 1; err(() => take(u), 'smelt_wait'); err(() => melt(u, 1), 'smelt_busy');
  clock = t0 + 15 * MIN; assert.deepStrictEqual([S(u).out.total, S(u).job.made], [1, 1]);
  const requestId = rid(); assert.deepStrictEqual(smelting.collect(u, { requestId }).result, { item: 'lingot_fer', qty: 1 });
  assert.strictEqual(smelting.collect(u, { requestId }).duplicate, true);
  err(() => take(u), 'smelt_wait'); assert.strictEqual(S(u).job.endsAt, t0 + 30 * MIN, 'le lingot en cours n\'est pas dérangé');
  clock = t0 + 30 * MIN; assert.strictEqual(S(u).out.total, 1);
  clock = t0 + 45 * MIN; assert.strictEqual(S(u).out.total, 2);
  const rev = V(u).rev; assert.strictEqual(take(u, { expectRev: rev }), 2); err(() => take(u, { expectRev: rev }), 'stale');   // deux appareils
  err(() => go(smelting.collect, u, {}, { mayWrite: () => false }), 'not_controller');
  clock = t0 + 60 * MIN; assert.deepStrictEqual([S(u).out.total, S(u).job], [1, null]);
  melt(u, 1); assert.strictEqual(take(u), 1, 'nouveau lot lancé avant de vider le stock'); clock += 15 * MIN; assert.strictEqual(take(u), 1);
  err(() => take(u), 'smelt_empty');
  assert.strictEqual(stock(u).lingot_fer, 5);
});

test('stock plein : pause sans perte ni temps accumulé, reprise à la récupération ; longue absence', () => {
  const u = player(); go(village.build, u, free(12, 16)); melt(u, 10);
  const t0 = clock; clock += 30 * 24 * H;
  let s = S(u); assert.deepStrictEqual([s.out.total, s.job.made, s.job.paused, s.job.endsAt, s.job.stopAt], [5, 5, true, null, t0 + 75 * MIN]);
  const t1 = clock; assert.strictEqual(take(u), 5);
  s = S(u); assert.deepStrictEqual([s.out.total, s.job.endsAt], [0, t1 + 15 * MIN], 'repart de zéro à la récupération');
  clock = t1 + 75 * MIN; assert.deepStrictEqual([S(u).out.total, S(u).job], [5, null]);
  // Stock plein laissé en place : le lot suivant est payé mais attend
  melt(u, 2); clock += 10 * H; assert.deepStrictEqual([S(u).job.made, S(u).job.paused], [0, true]);
  assert.strictEqual(take(u), 5); clock += 30 * MIN; assert.strictEqual(take(u), 2); assert.strictEqual(stock(u).lingot_fer, 12);
});

test('niveaux : tables du GO, effet dès le lingot suivant et à l\'heure exacte des travaux ; niveau de Forge sans effet', () => {
  const u = player(); maxHouse(u); go(village.build, u, free(12, 16));
  assert.deepStrictEqual(S(u).levels.slice(0, 5).map(l => [l.level, l.stock, l.unitMs / MIN]), [[1, 5, 15], [2, 20, 15], [3, 30, 14], [4, 40, 13], [5, 50, 12]]);
  assert.ok(village.levels('fonderie').every(l => !l.recipe.materials.lingot_fer), 'aucun lingot demandé');
  c().prepare("UPDATE village_buildings SET level = 5 WHERE user_id = ? AND type = 'forge'").run(u);
  assert.deepStrictEqual([S(u).cap, S(u).level], [5, 1]);
  // Niveau 2 → 3 : travaux d'1 h pendant un lot de 10. À 60 min : 4 lingots, le 5e commence avec la nouvelle durée
  setLevel(u, 2); const t0 = clock; melt(u, 10);
  const b = V(u).buildings.find(x => x.type === 'fonderie'); assert.deepStrictEqual([b.next.level, b.next.durationSec, b.next.recipe.coins], [3, 3600, 60_000]);
  go(village.upgrade, u, { buildingId: b.id });
  clock = t0 + 59 * MIN; assert.deepStrictEqual([S(u).out.total, S(u).job.unitMs], [3, 15 * MIN]);
  clock = t0 + 60 * MIN + 14 * MIN * 6; assert.deepStrictEqual([S(u).out.total, S(u).job, S(u).cap, V(u).buildings.find(x => x.type === 'fonderie').level], [10, null, 30, 3]);
  take(u);
  // Plein au niveau 1, amélioré pendant une absence : la file repart à l'heure de fin des travaux
  const w = player(); maxHouse(w); go(village.build, w, free(12, 16)); const t1 = clock; melt(w, 8);
  clock = t1 + 80 * MIN; go(village.upgrade, w, { buildingId: V(w).buildings.find(x => x.type === 'fonderie').id });   // 30 min → 110 min
  clock = t1 + 10 * H; assert.deepStrictEqual([S(w).out.total, S(w).job], [8, null]);
  assert.strictEqual(c().prepare('SELECT collected_ms t FROM village_smelts WHERE user_id = ?').get(w).t, t1 + 155 * MIN);
});

test('durée : l\'unité commencée garde la sienne, base figée au lancement, jamais plus de 20 % de gain', () => {
  const u = player(); go(village.build, u, free(12, 16)); const t0 = clock; melt(u, 3);
  clock += 5 * MIN; setLevel(u, 5); assert.strictEqual(S(u).job.endsAt, t0 + 15 * MIN);
  clock = t0 + 15 * MIN; assert.strictEqual(S(u).job.endsAt, t0 + 27 * MIN);
  smelting.updateSettings({ recipes: { lingot_fer: { minutes: 60 } } });
  clock = t0 + 27 * MIN; assert.strictEqual(S(u).job.endsAt, t0 + 39 * MIN, 'réglage sans effet sur le lot en cours');
  smelting.updateSettings({ recipes: { lingot_fer: { minutes: 15 } } }); clock = t0 + 39 * MIN; assert.strictEqual(take(u), 3);
  const rows = village.levels('fonderie').map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects })), v = village.catalog().find(x => x.id === 'fonderie').levelsVersion;
  village.saveLevels('fonderie', { levels: rows.map(r => (r.level >= 5 ? { ...r, effects: { ...r.effects, savedMin: 14 } } : r)) });
  assert.strictEqual(S(u).levels[4].unitMs, 12 * MIN); assert.strictEqual(village.catalog().find(x => x.id === 'fonderie').levelsVersion, v + 1, 'barème versionné');
  err(() => village.saveLevels('fonderie', { levels: rows.map(r => (r.level === 3 ? { ...r, effects: { ...r.effects, stock: 7 } } : r)) }), 'bad_levels');
  err(() => village.saveLevels('fonderie', { levels: rows.map(r => (r.level === 1 ? { ...r, effects: { ...r.effects, stock: 0 } } : r)) }), 'bad_effect');
  village.saveLevels('fonderie', { levels: rows });
});

test('transition : lot lancé à la Forge, Fonderie posée pendant la fonte, même file ; village plein : Forge toujours utilisable', () => {
  const u = player(); melt(u, 4); clock += 20 * MIN; const job = S(u).job;
  assert.deepStrictEqual([S(u).host, S(u).out.total], ['forge', 1]);
  go(village.build, u, free(12, 16));
  assert.deepStrictEqual([S(u).host, S(u).job, S(u).out.total], ['foundry', job, 1]); err(() => melt(u, 1), 'smelt_busy');
  clock += 40 * MIN; assert.strictEqual(take(u), 4);
  const full = player(true, [], [[3, 3], [4, 3]]);
  assert.deepStrictEqual([cat(full).free, cat(full).room], ['forge', false]);
  melt(full, 1); clock += 15 * MIN; assert.strictEqual(take(full), 1);
});

test('lots antérieurs : en cours, prêt et au-dessus de 5 — dates d\'origine, tout récupérable, puis nouvelle règle', () => {
  const t0 = clock, run = player(), ready = player(), big = player();
  legacy(run, 4, t0 - 20 * MIN); legacy(ready, 3, t0 - 5 * H); legacy(big, 10, t0 - 100 * MIN);
  assert.deepStrictEqual([S(run).out.total, S(run).job.made, S(run).job.endsAt, S(run).job.stopAt], [1, 1, t0 + 10 * MIN, t0 + 40 * MIN]);
  assert.deepStrictEqual([S(ready).out.total, S(ready).job], [3, null]); assert.strictEqual(take(ready), 3); err(() => take(ready), 'smelt_empty');
  assert.deepStrictEqual([S(big).out.total, S(big).job.paused], [6, false], 'jamais arrêté par la taille du stock');
  clock = t0 + 50 * MIN; assert.deepStrictEqual([S(big).out.total, S(big).job], [10, null]);
  melt(big, 2); clock += H; assert.deepStrictEqual([S(big).out.total, S(big).job.paused], [10, true], 'bloque seulement les nouvelles sorties');
  assert.strictEqual(take(big), 10); clock += 30 * MIN; assert.strictEqual(take(big), 2); assert.strictEqual(take(run), 4);
});

test('migration : rejouable, lots déjà récupérés laissés tranquilles ; l\'ancienne version ne peut pas créditer deux fois', () => {
  const u = player(), old = legacy(u, 2, clock - 10 * H); c().prepare('UPDATE village_smelts SET collected_ms = ? WHERE id = ?').run(clock - H, old);
  smelting.init(); const row = c().prepare('SELECT * FROM village_smelts WHERE id = ?').get(old);
  assert.deepStrictEqual([row.claimed_ms, row.made, S(u).out.total], [clock - H, 0, 0]);
  const all = JSON.stringify(c().prepare('SELECT * FROM village_smelts').all()); smelting.init(); assert.strictEqual(JSON.stringify(c().prepare('SELECT * FROM village_smelts').all()), all);
  melt(u, 3); clock += 15 * MIN; S(u);
  assert.throws(() => c().prepare('UPDATE village_smelts SET collected_ms = ? WHERE user_id = ? AND collected_ms IS NULL').run(clock, u), /unitaire/);
  clock += 30 * MIN; assert.strictEqual(take(u), 3);
});

test('drapeau refermé : pose fermée, Fonderie, niveau et production conservés', () => {
  const u = player(), w = player(); go(village.build, u, free(12, 16)); setLevel(u, 3); melt(u, 6);
  previews.updateSettings('foundry_building', { mode: 'off' });
  assert.deepStrictEqual([S(u).cap, S(u).host, cat(w).status], [30, 'foundry', 'soon']); err(() => go(village.build, w, free(12, 16)), 'unavailable');
  clock += 6 * 14 * MIN; assert.strictEqual(take(u), 6);
  previews.updateSettings('foundry_building', { mode: 'public', ...GO });
});

test('extensions : le lingot renvoie à la Fonderie posée, sinon à la Forge, sinon à la Fonderie 2×2 à construire', () => {
  village.applyOwnerDecisions(); village.applyParcelWorks();
  const link = u => V(u).nextParcel.crafted.find(x => x.item === 'lingot_fer'), n3 = [[3, 3], [4, 3], [3, 4]];
  const forge = player(true, [], n3), both = player(true, [], n3), none = player(false, [], n3); go(village.build, both, free(12, 16));
  for (const [u, type, built] of [[forge, 'forge', true], [both, 'fonderie', true], [none, 'fonderie', false]]) { const x = link(u); if (V(u).nextParcel.recipe.materials.lingot_fer) assert.deepStrictEqual([x.type, x.built], [type, built]); else assert.fail('lingot attendu'); }
});

test('écran, visuels et textes : quatre langues, image présente, vue admin', () => {
  const src = fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8');
  const TXT = new Function(`${src.slice(src.indexOf('const TXT = {'), src.indexOf('// ── fin TXT'))}; return TXT;`)(), vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
  for (const k of new Set([...src.matchAll(/'((?:fo|sm)_[a-z]+)'/g)].map(m => m[1]))) for (const l of ['fr', 'en', 'nl', 'es']) { assert.ok(TXT[l][k], `${l}.${k}`); assert.strictEqual(vars(TXT[l][k]), vars(TXT.fr[k]), `${l}.${k}`); }
  const art = Assets.buildingAsset({ type: 'fonderie', kind: 'foundry', level: 4 }); for (const z of Assets.BUILDING_SIZES) assert.ok(fs.existsSync(path.join(PUB, Assets.buildingUrl(art.file, z).split('?')[0])));
  const a = smelting.adminView(); assert.ok(a.stats[0].produced > 0 && a.recent.every(r => ['melting', 'ready', 'collected'].includes(r.state)));
});
