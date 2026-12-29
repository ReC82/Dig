/**
 * #180 / #219 — essai rapide du +1 dégât Pierre : mêmes barèmes et même calcul que la vraie Forge, cycle < 1 min, base entière inchangée,
 * vrai chantier de 4 h intact puis conclu seul à son échéance avec le même bonus.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-forge-power-180-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const litho     = require('../server/lithomancy');
const power     = require('../server/forgePower');
const Quick     = require('../server/quickTrial');
const audit     = require('../scripts/beta-flags-audit');
const Micro     = require('../public/js/microBonus');
const Shell     = require('../public/js/quickTrial');
const UI        = require('../public/js/forgePower');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const view = uid => power.playerView(uid), run = (k, uid) => power.run(k, uid, { requestId: rid() });
const dmg = v => UI.damage(v, Micro);
let clock = Date.parse('2026-12-28T15:00:00Z'), lody, other, novice;

function newUser(name, withVillage) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  if (!withVillage) return id;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ['forge', 16, 12, 3]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, w);
  for (const [k, q] of [['pierre', 7], ['charbon', 20], ['minerai_fer', 10], ['affinite_pierre', 1]]) monuments.adjustStock('real', id, k, q, { kind: 'admin', ref: 'seed' });
  return id;
}
/** Empreinte de toute la base ; seule la ligne d'état de l'essai est exclue. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'forge_power'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); litho.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 180' });
  assert.ok(litho.applyOpening().done, 'barème v3 en vigueur, comme en production');
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' }); village.saveLevels('forge.pierre', { mode: 'on' }, { actor: 'test' });
  village._setNow(() => clock); power._setNow(() => clock);
  lody = newUser('lody', true); other = newUser('standard', true); novice = newUser('novice', false);
});
test.after(() => { village._setNow(null); power._setNow(null); });

test('ouverture : fermé, puis TEST pour tous une seule fois ; OFF du panel respecté ; jamais réel', () => {
  err(() => view(lody), 'preview_off'); err(() => run('incant', lody), 'preview_off'); assert.strictEqual(village.playerView(lody).forgePower, null);
  assert.deepStrictEqual(power.applyTrialOpening().done, { forge_power: 'test' }); assert.strictEqual(power.applyTrialOpening(), null);
  previews.updateSettings('forge_power', { mode: 'off' });
  assert.strictEqual(power.applyTrialOpening({ ...power.TRIAL_OPENING, id: 'essai-off' }).done.forge_power, 'inchangé (off)'); err(() => view(other), 'preview_off');
  previews.updateSettings('forge_power', { mode: 'test', note: 'test 180' });
  err(() => previews.updateSettings('forge_power', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  for (const guest of [0, null, undefined]) err(() => view(guest), 'preview_off');
  for (const u of [lody, other, novice]) assert.deepStrictEqual([view(u).mode, village.playerView(u).forgePower], ['test', { test: true, material: 'pierre', gain: 1 }]);
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:forge_power').status, 'EN LIGNE — TEST GRATUIT (tous)');
});

test('parcours complet : vrais coûts, moins d\'une minute, 2 → 3 dégâts, base entière identique (lody, standard, sans village)', () => {
  const before = fingerprint();
  for (const u of [lody, other, novice]) {
    const at = clock; let v = view(u);
    assert.deepStrictEqual([v.step, dmg(v), v.bonuses], ['start', 2, []]);
    assert.deepStrictEqual(v.carve.recipe.materials, litho.settings().recipes.pierre.materials);
    assert.deepStrictEqual([v.forge.recipe, v.forge.durationSec], [village.trackLevel('pierre', 1).recipe, 4 * 3600]);
    err(() => run('forge', u), 'missing'); err(() => run('collect', u), 'stale');
    run('incant', u); err(() => run('collect', u), 'wait'); err(() => run('incant', u), 'busy');
    clock = view(u).job.endsAt; assert.strictEqual(view(u).step, 'incant', 'la pierre se récupère à la main'); run('collect', u); assert.strictEqual(view(u).step, 'ready');
    run('forge', u); clock = view(u).job.endsAt - 1; assert.deepStrictEqual([view(u).level, dmg(view(u))], [0, 2], 'aucun bonus avant la fin');
    clock += 1; v = view(u); assert.deepStrictEqual([v.step, v.level, dmg(v), v.job], ['done', 1, 3, null]);
    assert.deepStrictEqual([v.stock.coins, v.stock.fragments, ...Object.values(v.stock.materials)].filter(Boolean), [], 'dotation exacte : tout est consommé');
    assert.strictEqual(Micro.clickDamage(v.pickaxe, v.bonuses, { block: { id: 'charbon' } }), 2, 'Pierre seulement');
    assert.ok(clock - at < 60_000, `${clock - at} ms`); err(() => run('forge', u), 'stale'); err(() => run('incant', u), 'stale');
  }
  assert.deepStrictEqual(fingerprint(), before);
  assert.deepStrictEqual([village.forgeBonuses(lody), village.forgeOwnedMax(lody)], [[], 0], 'aucun bonus réel, borne anti-triche inchangée');
});

test('double envoi : un seul effet ; recommencer rend la dotation, un vieux renvoi ne rejoue rien', () => {
  run('reset', other); assert.strictEqual(view(other).step, 'start');
  const k = rid(); power.run('incant', other, { requestId: k }); const job = view(other).job;
  assert.strictEqual(power.run('incant', other, { requestId: k }).duplicate, true); assert.deepStrictEqual(view(other).job, job);
  err(() => power.run('forge', other, { requestId: k }), 'request_reused'); err(() => power.run('forge', other, {}), 'bad_request_id');
  run('reset', other); assert.strictEqual(power.run('incant', other, { requestId: k }).duplicate, true); assert.strictEqual(view(other).step, 'start');
});

test('vrai chantier de 4 h : intact pendant l\'essai, conclu seul à l\'échéance, même bonus que l\'essai', () => {
  const at = clock; village.forgeUpgrade(other, { track: 'pierre', requestId: rid(), expectRev: village.playerView(other).rev });
  const row = () => c().prepare("SELECT * FROM village_tracks WHERE scope = 'real' AND user_id = ?").get(other), work = row(), before = fingerprint();
  assert.strictEqual(work.work_ends_ms - at, 4 * 3_600_000);
  run('reset', other); run('incant', other); clock = view(other).job.endsAt; run('collect', other); run('forge', other); clock = view(other).job.endsAt; assert.strictEqual(view(other).level, 1);
  assert.deepStrictEqual(row(), work); assert.deepStrictEqual(fingerprint(), before);
  clock = work.work_ends_ms - 1; assert.deepStrictEqual(village.forgeBonuses(other), []);
  clock += 1; assert.deepStrictEqual(village.forgeBonuses(other), view(other).bonuses, 'même bonus, même fabrique');
  assert.deepStrictEqual([row().level, row().work_ends_ms], [1, null]);
  run('reset', other); assert.strictEqual(village.forgeBonuses(other)[0].value, 1, 'recommencer l\'essai ne retire rien de réel');
});

test('barème changé au panel : l\'essai suit, et reste court', () => {
  const lv = village.levels('forge.pierre').map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects }));
  village.saveLevels('forge.pierre', { levels: lv.map(r => (r.level === 1 ? { ...r, durationSec: 86400 * 3, recipe: { ...r.recipe, coins: 123 } } : r)) }, { actor: 'test' });
  run('reset', novice); const v = view(novice); assert.deepStrictEqual([v.stock.coins, v.forge.recipe.coins, v.forge.trialMs], [123, 123, 30_000]);
  assert.deepStrictEqual([1800, 4 * 3600, 1].map(Quick.trialMs), [3000, 20_000, 3000]);
});

test('écran : quatre langues complètes, modules chargés dans l\'ordre, trois entrées', () => {
  for (const T of [UI._test.TXT, Shell._test.TXT]) {
    const keys = Object.keys(T.fr).sort();
    for (const l of ['en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  }
  assert.match(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), /js\/quickTrial\.js[^]*js\/forgePower\.js/);
  assert.strictEqual((fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8').match(/appendChild\((?:DigQuickTrial\.strip\()?_powerBtn\(/g) || []).length, 3);   // #219 : encart sur la fiche
});
