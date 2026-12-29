/**
 * #203 — Fonderie indépendante, essai gratuit : ouvert à tous une fois, réel verrouillé ; isolation (base ENTIÈRE comparée : lody, compte standard, joueur
 * sans village) ; copie du terrain, village plein, terrain changé depuis ; fonte unique et continue avant / après la pose ; mêmes recette et refus que la
 * vraie fonte, dont le lot en cours et la Forge restent intacts ; rejeu ; textes et visuels.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-foundry-203-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const smelting  = require('../server/smelting');
const foundry   = require('../server/foundry');
const audit     = require('../scripts/beta-flags-audit');
const Assets    = require('../public/js/villageAssets');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const go = (k, uid, body = {}) => foundry[k](uid, { requestId: rid(), ...body });
const melt = (uid, qty = 1, body = {}) => go('start', uid, { recipe: 'lingot_fer', qty, ...body });
const view = uid => foundry.playerView(uid);
let clock = Date.parse('2026-12-27T20:00:00Z'), lody, other, novice, full;

function newUser(name, buildings, parcels = [[3, 3]]) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e7, coinsCents: 1e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  if (!buildings) return id;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  parcels.forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ...buildings]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, w);
  for (const [it, q] of [['minerai_fer', 50], ['charbon', 20]]) monuments.adjustStock('real', id, it, q, { kind: 'admin', ref: 'seed' });
  return id;
}
/** Empreinte de toute la base ; seule la ligne d'état de l'essai est exclue. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'foundry'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); smelting.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'smelting']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 203' });
  village._setNow(() => clock); foundry._setNow(() => clock);
  lody = newUser('lody', [['forge', 16, 12, 3]], [[3, 3], [4, 3], [3, 4]]);
  other = newUser('standard', [['forge', 16, 12, 3]], [[3, 3], [4, 3], [3, 4]]);
  novice = newUser('novice', null);
  full = newUser('plein', [['forge', 16, 12, 3]], [[3, 3], [4, 3]]);   // 7 cases libres, aucun carré 2×2
});
test.after(() => { village._setNow(null); foundry._setNow(null); });

test('ouverture : fermé, puis TEST pour tous une seule fois ; OFF du panel respecté ; réel verrouillé', () => {
  err(() => view(lody), 'preview_off'); err(() => melt(lody), 'preview_off'); assert.strictEqual(foundry.summary(lody), null); assert.strictEqual(village.playerView(lody).foundry, null);
  assert.deepStrictEqual(foundry.applyTrialOpening().done, { foundry: 'test' }); assert.strictEqual(foundry.applyTrialOpening(), null);
  previews.updateSettings('foundry', { mode: 'off' });
  assert.strictEqual(foundry.applyTrialOpening({ ...foundry.TRIAL_OPENING, id: 'essai-off' }).done.foundry, 'inchangé (off)'); err(() => view(other), 'preview_off');
  previews.updateSettings('foundry', { mode: 'test', note: 'test 203' });
  err(() => previews.updateSettings('foundry', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  for (const guest of [0, null, undefined]) err(() => view(guest), 'preview_off');
  for (const u of [lody, other, novice, full]) assert.deepStrictEqual([view(u).mode, village.playerView(u).foundry.started], ['test', false]);
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:foundry').status, 'EN LIGNE — TEST GRATUIT (tous)');
  err(() => village.build(lody, { type: 'foundry', x: 12, y: 16, requestId: rid() }), 'unavailable');
});

test('isolation : parcours complet, base entière identique (lody, compte standard, sans village, village plein)', () => {
  const before = fingerprint();
  for (const u of [lody, other, novice, full]) {
    const v = view(u); melt(u, 2); go('place', u, v.land.suggest); clock += 60_000;
    assert.deepStrictEqual(go('collect', u).result, { item: 'lingot_fer', qty: 2 });
    assert.deepStrictEqual(view(u).stock, { lingot_fer: 2, minerai_fer: 54, charbon: 18 });
    foundry.summary(u);
  }
  assert.deepStrictEqual(fingerprint(), before);
  for (const u of [lody, other, novice, full]) go('reset', u);
  assert.deepStrictEqual(fingerprint(), before);
  assert.deepStrictEqual([view(lody).placed, view(lody).job, view(lody).stock.minerai_fer], [null, null, 60]);
});

test('terrain : copie du vrai village, règles réelles, 2×2 ; sans village, terrain prêté', () => {
  const v = view(lody); assert.deepStrictEqual([v.size, v.land.lent, v.land.loan, v.land.parcels.length, v.land.buildings.map(b => b.type)], [{ w: 2, h: 2 }, null, undefined, 3, ['maison', 'forge']]);
  err(() => go('place', lody, { x: 13, y: 13 }), 'collision'); err(() => go('place', lody, { x: 18, y: 14 }), 'collision'); err(() => go('place', lody, { x: 15, y: 17 }), 'not_owned');
  err(() => go('place', lody, { x: -1, y: 0 }), 'out_of_world'); err(() => go('place', lody, {}), 'bad_coords'); err(() => foundry.place(lody, { x: 12, y: 16 }), 'bad_request_id');
  assert.strictEqual(view(lody).placed, null);
  go('place', lody, { x: 12, y: 16 }); go('place', lody, { x: 13, y: 17 }); assert.deepStrictEqual(view(lody).placed, { x: 13, y: 17 }, 'déplacée, jamais deux');
  const n = view(novice); assert.deepStrictEqual([n.land.loan, n.land.parcels.length, n.land.buildings.map(b => b.kind), !!n.land.suggest], [true, 3, ['house', 'forge'], true]);
  go('reset', lody);
});

test('village plein : la fonte marche depuis la Forge sans rien poser ; une parcelle est prêtée à l\'essai seulement', () => {
  const v = view(full); assert.ok(v.land.lent && v.land.suggest); assert.strictEqual(v.land.parcels.length, 3);
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM village_parcels WHERE user_id = ?').get(full).n, 2, 'aucune parcelle réelle');
  melt(full); clock += 15_000; go('collect', full); assert.deepStrictEqual([view(full).placed, view(full).stock.lingot_fer], [null, 1]);
  go('place', full, v.land.suggest); assert.ok(view(full).placed); go('reset', full);
});

test('vrai village changé depuis : place perdue, lot et minerais gardés', () => {
  go('place', other, { x: 12, y: 16 }); melt(other, 3);
  const id = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'puits', 12, 16, 2, 2)").run(other).lastInsertRowid;
  const v = view(other); assert.deepStrictEqual([v.placed, v.job.qty, v.stock.minerai_fer], [null, 3, 51]);
  c().prepare('DELETE FROM village_buildings WHERE id = ?').run(id); go('reset', other);
});

test('un seul fourneau : lot lancé depuis la Forge, repris tel quel dans la Fonderie ; aucune production double', () => {
  melt(lody, 4); const job = view(lody).job; clock += 10_000;
  go('place', lody, { x: 12, y: 16 }); assert.deepStrictEqual(view(lody).job, job, 'même lot, même échéance');
  err(() => melt(lody), 'smelt_busy'); err(() => go('collect', lody), 'smelt_wait');
  clock = job.stopAt; const key = rid(), a = foundry.collect(lody, { requestId: key }), b = foundry.collect(lody, { requestId: key });
  assert.deepStrictEqual([a.duplicate, b.duplicate, a.result, b.result, view(lody).stock.lingot_fer], [undefined, true, { item: 'lingot_fer', qty: 4 }, a.result, 4]);
  err(() => go('collect', lody), 'smelt_empty'); err(() => foundry.reset(lody, { requestId: key }), 'request_reused');
  const k2 = rid(); foundry.start(lody, { recipe: 'lingot_fer', qty: 1, requestId: k2 }); assert.strictEqual(foundry.start(lody, { recipe: 'lingot_fer', qty: 1, requestId: k2 }).duplicate, true);
  assert.strictEqual(view(lody).stock.minerai_fer, 60 - 12 - 3); go('reset', lody);
  assert.strictEqual(foundry.start(lody, { recipe: 'lingot_fer', qty: 1, requestId: k2 }).duplicate, true, 'vieux renvoi après « recommencer » : rien'); assert.strictEqual(view(lody).job, null);
});

test('mêmes recette, lots et refus que la vraie fonte ; réglage du panel suivi ; vrai lot et Forge intacts', () => {
  const v = view(lody), real = village.playerView(lody).smelting;
  assert.deepStrictEqual([v.recipes[0].materials, v.recipes[0].minutes, v.maxQty], [{ minerai_fer: 3, charbon: 1 }, 15, 10]);
  assert.deepStrictEqual([v.recipes[0].materials, v.recipes[0].minutes, v.maxQty, v.version], [real.recipes[0].materials, real.recipes[0].minutes, real.maxQty, real.version]);
  assert.deepStrictEqual([v.recipes[0].unitMs, real.recipes[0].unitMs], [15_000, 900_000]);
  for (const q of [0, 11, 1.5, '2', null]) err(() => melt(lody, q), 'bad_qty'); err(() => melt(lody, 1, { recipe: 'or' }), 'bad_recipe'); err(() => melt(lody, 1, { version: 99 }), 'recipe_changed');
  // Vraie fonte en cours : l'essai ne la voit pas, ne la bloque pas et ne la récupère pas
  smelting.start(lody, { recipe: 'lingot_fer', qty: 2, requestId: rid() }); const job = village.playerView(lody).smelting.job, inv = JSON.stringify(monuments.stockOf('real', lody));
  assert.strictEqual(view(lody).job, null); go('place', lody, { x: 12, y: 16 });
  for (let i = 0; i < 2; i++) {
    melt(lody, 10); clock += 150_000; assert.deepStrictEqual([view(lody).out, view(lody).job.paused], [5, true], 'stock plein');
    go('collect', lody); clock += 75_000; go('collect', lody);
  }
  err(() => melt(lody), 'missing'); assert.deepStrictEqual(view(lody).stock, { lingot_fer: 20, minerai_fer: 0, charbon: 0 });
  assert.deepStrictEqual([village.playerView(lody).smelting.job.id, village.playerView(lody).smelting.out.total], [job.id, 0]); assert.strictEqual(JSON.stringify(monuments.stockOf('real', lody)), inv);
  assert.strictEqual(c().prepare("SELECT level FROM village_buildings WHERE user_id = ? AND type = 'forge'").get(lody).level, 1);
  clock = Math.max(clock, job.stopAt); smelting.collect(lody, { requestId: rid() }); assert.strictEqual(monuments.stockOf('real', lody).lingot_fer, 2, 'vrai lot récupéré normalement');
  smelting.updateSettings({ recipes: { lingot_fer: { enabled: false } } }); go('reset', lody); err(() => melt(lody), 'recipe_off'); smelting.updateSettings({ recipes: { lingot_fer: { enabled: true } } });
});

test('réinitialisation du panel limitée à l\'essai du compte', () => {
  melt(lody); melt(other); previews.resetSandbox('foundry', lody, { confirm: 'foundry' });
  assert.deepStrictEqual([view(lody).job, view(other).job.qty], [null, 1]); go('reset', other);
});

test('écran : quatre langues complètes, visuels présents, module chargé, entrées sans village et depuis la Fonte', () => {
  const T = require('../public/js/foundryTrial')._test.TXT, keys = Object.keys(T.fr).sort();
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l);
  for (const l of Object.keys(T)) for (const k of keys) assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`);
  const art = Assets.buildingAsset({ type: 'foundry', kind: 'foundry', level: 1 }); for (const s of [256, 768]) assert.ok(fs.existsSync(path.join(PUB, Assets.buildingUrl(art.file, s).split('?')[0])));
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.match(html, /js\/foundryTrial\.js/); assert.match(html, /css\/foundry-trial\.css/);
  const js = fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8');
  assert.strictEqual((js.match(/_foundryBtn\('/g) || []).length, 3); assert.match(js, /\(_inSmelt\(\) \|\| b\.kind === 'foundry'\) && _foundry\(\)\) body\.appendChild\(DigQuickTrial\.strip\(_foundryBtn/);   // #219 : une seule ligne pour la Fonte et la Fonderie
  assert.match(js, /_foundryOpen, 'vil-foundry-go'\)/);   // #212 : dans le catalogue, une ligne compacte
});
