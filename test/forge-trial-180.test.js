/**
 * #180 — Forge v3 (pierres d'affinité) en RECETTE privée, GO du propriétaire du 26/12/2026 : accès du seul compte listé, chemin 1 → 2 → 5,
 * n pierres pour le niveau n, débit et récupération uniques, refus sans débit, paliers de test, persistance, réinitialisation, et surtout
 * étanchéité : ni monnaie, ni stock, ni niveau, ni bonus réels ; barème public v1 inchangé.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-forge-trial-180-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const FR           = require('../server/forgeRecipes');
const litho        = require('../server/lithomancy');
const trial        = require('../server/forgeTrial');

const MIN = 60_000, DAY = 1440 * MIN, GO = { go: 'GO', note: 'test #180' };
const c = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
let clock = Date.parse('2026-12-26T10:00:00Z'), lody, other;
const go = (fn, uid, body = {}, opts) => fn(uid, { requestId: rid(), ...body }, opts);
const start = (track, level, x = {}) => go(trial.start, lody, { track, level, ...x });
const view = uid => village.playerView(uid).forgeTrial;
const branch = id => view(lody).tracks.find(t => t.id === id);
const stock = item => litho.stockOf('sandbox', lody)[item] ?? 0;
const give = (item, qty) => previews.adjustStock('lithomancy', lody, item, qty, { kind: 'seed' });
/** Tout ce qui est réel : sauvegarde, inventaire, branches, bâtiments, bonus et borne antibot, barème actif, classement. */
const real = uid => JSON.stringify([db.getUserSave(uid), c().prepare('SELECT * FROM inventory_stock ORDER BY user_id, item').all(), c().prepare('SELECT * FROM village_tracks').all(),
  c().prepare('SELECT * FROM village_buildings').all(), village.forgeBonuses(uid), village.forgeOwnedMax(uid), c().prepare('SELECT * FROM village_levels ORDER BY type, level').all(),
  c().prepare('SELECT * FROM season_rankings').all(), village.settings().forgeTiersMode]);
function refused(fn, code) {
  const pic = () => JSON.stringify([real(lody), c().prepare('SELECT * FROM forge_trials').all(), c().prepare('SELECT * FROM preview_sandbox_stock').all()]), b = pic();
  assert.throws(fn, e => e.code === code, code);
  assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}
function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0), ('real', ?, 4, 3, 1)").run(id, id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4); b.run(id, 'forge', 17, 3, 3);
  db.upsertUserSave(id, JSON.stringify({ coins: 5e7, coinsCents: 5e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 90, stats: {} }));
  monuments.adjustStock('real', id, 'pierre', 17, { kind: 'admin', ref: 'seed' });
  return id;
}

test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); village.init(); litho.init();
  village._setNow(() => clock);
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', ...GO });
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' });
  village.saveLevels('forge.pierre', { mode: 'on' }, { actor: 'test' });
  lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => village._setNow(null));

test('accès : fermé par défaut, puis le seul compte en recette du Sanctuaire ; les autres gardent le barème public', () => {
  assert.strictEqual(view(lody), null);
  refused(() => start('pierre', 1), 'trial_off');
  previews.updateSettings('lithomancy', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  assert.ok(view(lody));
  assert.strictEqual(view(other), null);
  for (const fn of [trial.start, trial.collect, trial.upgrade, trial.refill]) refused(() => go(fn, other, { track: 'pierre' }), 'trial_off');
  for (const uid of [lody, other]) {
    const pub = village.playerView(uid).forge.tracks.find(t => t.id === 'pierre').next.recipe;
    assert.deepStrictEqual([pub.materials.pierre, pub.materials.affinite_pierre], [150, undefined], 'coût public inchangé');
  }
});

test('chemin 1 → 2 → 5 : n pierres au niveau n, 15 au total, une seule consommation, une seule récupération, rien de réel', () => {
  const before = real(lody);
  refused(() => start('pierre', 1), 'missing');
  go(trial.refill, lody);
  assert.strictEqual(stock('affinite_pierre'), 0, 'les pierres ne viennent que des incantations');
  assert.strictEqual(view(lody).refill, false);
  refused(() => start('pierre', 1), 'missing');
  give('affinite_pierre', 15);
  assert.deepStrictEqual(branch('pierre').next.recipe.materials, { affinite_pierre: 1, charbon: 8, minerai_fer: 4 });
  assert.strictEqual(branch('pierre').next.ms, 4 * MIN, '4 h ÷ 60');
  const coal = stock('charbon'), body = { requestId: rid(), track: 'pierre', level: 1 };
  trial.start(lody, body);
  assert.strictEqual(trial.start(lody, body).duplicate, true, 'rejeu : même résultat, aucun second débit');
  assert.deepStrictEqual([stock('affinite_pierre'), stock('charbon')], [14, coal - 8]);
  refused(() => start('charbon', 1), 'forge_busy');
  clock += 4 * MIN - 1; refused(() => go(trial.collect, lody), 'trial_wait');
  clock += 1;
  assert.strictEqual(branch('pierre').level, 0, 'terminé, pas encore récupéré');
  refused(() => go(trial.collect, lody, { track: 'charbon' }), 'trial_empty');
  go(trial.collect, lody, { track: 'pierre' });
  refused(() => go(trial.collect, lody), 'trial_empty');
  assert.deepStrictEqual([branch('pierre').level, branch('pierre').damage], [1, 1]);
  refused(() => start('pierre', 1), 'stale');
  for (let n = 2, left = 14; n <= 5; n++) {
    start('pierre', n); left -= n;
    assert.strictEqual(stock('affinite_pierre'), left, `${n} pierres au niveau ${n}`);
    clock += DAY; go(trial.collect, lody);
  }
  assert.deepStrictEqual([branch('pierre').level, branch('pierre').damage, branch('pierre').next, stock('affinite_pierre')], [5, 5, null, 0]);
  refused(() => start('pierre', 6), 'max_level');
  assert.strictEqual(real(lody), before, 'ni pièces, ni fragments, ni stock, ni niveau, ni bonus réels');
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM village_ops WHERE kind LIKE 'forge_trial%' AND cost IS NOT NULL").get().n, 0);
});

test('une pierre ne remplace jamais celle d\'un autre matériau, même déjà en stock réel', () => {
  give('affinite_gres', 5);
  refused(() => start('charbon', 1), 'missing');
});

test('paliers de test : gratuits, conclus à l\'échéance, ouvrent la rareté ; vrai bâtiment intact', () => {
  const before = real(lody);
  give('affinite_minerai_fer', 1);
  assert.deepStrictEqual(branch('minerai_fer').locked, { needLevel: 2 });
  refused(() => start('minerai_fer', 1), 'forge_tier');
  go(trial.upgrade, lody);
  refused(() => go(trial.upgrade, lody), 'busy');
  clock += 6 * MIN;
  assert.deepStrictEqual([view(lody).building.level, view(lody).building.next.level], [2, 3]);
  start('minerai_fer', 1);
  assert.strictEqual(view(lody).building.level, 2);
  for (const n of [3, 4, 5]) { go(trial.upgrade, lody); clock += DAY; assert.strictEqual(view(lody).building.level, n); }
  assert.ok(view(lody).tracks.every(t => !t.locked));
  refused(() => go(trial.upgrade, lody), 'max_level');
  assert.strictEqual(real(lody), before);
});

test('compléter : assez pour +5 dans chaque branche, jamais de retrait ni de pierre', () => {
  give('pierre', 5000);
  const p = stock('pierre'), s = stock('affinite_gres');
  go(trial.refill, lody);
  assert.deepStrictEqual([stock('pierre'), stock('affinite_gres')], [p, s]);
  for (const [m, q] of Object.entries(trial.floor())) { assert.ok(stock(m) >= q, m); assert.ok(!m.startsWith('affinite_')); }
  assert.ok(trial.floor().charbon >= FR.v3Table('pierre').reduce((n, r) => n + r.recipe.materials.charbon, 30));
});

test('OFF ou public : recette fermée, niveaux conservés ; réinitialiser efface la recette de ce compte seulement', () => {
  previews.updateSettings('lithomancy', { mode: 'off', note: 'test' });
  assert.strictEqual(view(lody), null);
  previews.updateSettings('lithomancy', { mode: 'public', ...GO });
  assert.strictEqual(view(lody), null);
  refused(() => start('charbon', 1), 'trial_off');
  assert.deepStrictEqual([village.forgeBonuses(lody), village.forgeOwnedMax(lody)], [[], 0], 'aucun transit vers le réel à l\'ouverture');
  previews.updateSettings('lithomancy', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  assert.strictEqual(branch('pierre').level, 5, 'persistant');
  const before = real(lody);
  previews.resetSandbox('lithomancy', lody, { confirm: 'lithomancy' });
  assert.deepStrictEqual([branch('pierre').level, view(lody).building.level, c().prepare('SELECT COUNT(*) n FROM forge_trials').get().n], [0, 1, 0]);
  assert.strictEqual(real(lody), before);
});

test('langues : mêmes textes de recette en FR, EN, NL et ES', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'village.js'), 'utf8');
  const keys = [...src.matchAll(/\/\/ #180 — Forge v3 de recette\n(.*)\n/g)].map(m => [...m[1].matchAll(/\b((?:ft|e_trial)_\w+): '/g)].map(x => x[1]).join());
  assert.strictEqual(keys.length, 4);
  assert.strictEqual(new Set(keys).size, 1);
  assert.ok(keys[0].includes('ft_up'));
});

test('amélioration du bâtiment : confirmation en fenêtre accessible, pour la Forge seulement, textes dans les 4 langues', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'village.js'), 'utf8');
  for (const k of ['up_ttl', 'up_gain_2', 'up_gain_3', 'up_gain_4', 'up_gain_5', 'up_free', 'up_t_test', 'up_t_real', 'lv_test', 'lv_real']) assert.strictEqual([...src.matchAll(new RegExp(`\\b${k}: '`, 'g'))].length, 4, k);
  assert.match(src, /setAttribute\('role', 'dialog'\); wrap\.setAttribute\('aria-modal', 'true'\)/);
  // Une seule entrée « Retour » pour la fenêtre : main.js la compte déjà par son rôle, backDepth ne la compte pas une 2e fois
  assert.match(src, /\(_confirm && !_confirm\.modal\) \|\| _mode !== 'view'/);
  assert.match(src, /_confirm = \{ modal: true, back: `\.\$\{cls\}`, test: !!nx\.free/);
});

test('amélioration du bâtiment : prévu réel annoncé (coût, 6 h) et durée de test distincte dans la vue', () => {
  const nx = view(lody).building.next;
  assert.deepStrictEqual([nx.level, nx.tier, nx.realSec, nx.ms < nx.realSec * 1000, nx.recipe], [2, 2, 6 * 3600, true, FR.BUILDING_TIERS[1].recipe]);
});
