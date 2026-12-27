/**
 * #204 — Rendement de la Forge : comptabilité commune au centième (yield.js, partagée avec #210) et essai gratuit isolé (forgeYield.js).
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-yield-204-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const Y         = require('../server/yield');
const trial     = require('../server/forgeYield');
const audit     = require('../scripts/beta-flags-audit');
const UI        = require('../public/js/forgeYield');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const view = uid => trial.playerView(uid);
const go = (k, uid, body = {}) => trial[k](uid, { requestId: rid(), ...body });
const mine = (uid, material = 'pierre', body = {}) => go('mine', uid, { material, block: view(uid).block, ...body });
const mat = (uid, id = 'pierre') => view(uid).materials.find(m => m.id === id);
const up = (uid, material = 'pierre') => { const r = go('upgrade', uid, { material, level: mat(uid, material).level + 1, version: trial.VERSION }); clock = view(uid).job.endsAt; return r; };
let clock = Date.parse('2026-12-27T21:00:00Z'), lody, other, novice;

function newUser(name, withVillage) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e7, coinsCents: 1e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  if (!withVillage) return id;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], ['forge', 16, 12, 3]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(id, t, x, y, w, w);
  monuments.adjustStock('real', id, 'pierre', 7, { kind: 'admin', ref: 'seed' });
  return id;
}
/** Empreinte de toute la base ; seule la ligne d'état de l'essai est exclue. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'forge_yield'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 204' });
  village._setNow(() => clock); trial._setNow(() => clock);
  lody = newUser('lody', true); other = newUser('standard', true); novice = newUser('novice', false);
});
test.after(() => { village._setNow(null); trial._setNow(null); });

// ── Comptabilité commune ──

test('centièmes : 10 × 1,1 = 11 ; 100 × 0,01 = 1 ; cumul Forge + monument exact, un seul crédit', () => {
  const run = (n, bonuses) => { let s = { qty: 0, rest: 0 }; for (let i = 0; i < n; i++) s = Y.credit(s, Y.perBlock({}, bonuses)); return s; };
  assert.deepStrictEqual(run(9, [Y.forgeBonus(1)]), { qty: 9, rest: 90 }); assert.deepStrictEqual(run(10, [Y.forgeBonus(1)]), { qty: 11, rest: 0 });
  assert.deepStrictEqual(run(10, [Y.forgeBonus(5)]), { qty: 15, rest: 0 }); assert.deepStrictEqual(run(10, [Y.forgeBonus(0)]), { qty: 10, rest: 0 });
  assert.deepStrictEqual(run(100, [{ id: 'monument', cents: 1 }]), { qty: 101, rest: 0 });
  assert.deepStrictEqual(run(100, [Y.forgeBonus(1), { id: 'monument', cents: 1 }]), { qty: 111, rest: 0 });
  assert.deepStrictEqual(run(100_000, [Y.forgeBonus(3), { id: 'monument', cents: 7 }]), { qty: 137_000, rest: 0 }, 'aucune dérive');
});
test('dépenses entières : 1,3 − 1 = 0,3 ; 0,9 ne paie pas 1 ; valeurs invalides refusées', () => {
  assert.deepStrictEqual(Y.spend({ qty: 1, rest: 30 }, 1), { qty: 0, rest: 30 }); assert.strictEqual(Y.spend({ qty: 0, rest: 90 }, 1), null);
  for (const n of [-1, 0.5, NaN, '1']) assert.throws(() => Y.spend({ qty: 5, rest: 0 }, n), RangeError);
  for (const s of [{ qty: 1.1, rest: 0 }, { qty: 1, rest: 100 }, { qty: -1, rest: 0 }, null]) assert.throws(() => Y.credit(s, 1), RangeError);
  for (const b of [[{ id: 'x', cents: 0.5 }], [{ id: 'x', cents: -1 }], [Y.forgeBonus(1), Y.forgeBonus(1)]]) assert.throws(() => Y.perBlock({}, b), RangeError);
  assert.throws(() => Y.forgeBonus(6), RangeError);
});
test('éligibilité : à la main et bloc mixte seulement ; toutes les autres sources restent à 1', () => {
  const g = o => Y.perBlock(o, [Y.forgeBonus(5)]);
  assert.deepStrictEqual([g({ by: 'hand' }), g({ by: 'auto', touched: true }), g({ by: 'auto', touched: false }), g({ by: 'auto', touched: 'oui' })], [150, 150, 100, 100]);
  for (const source of [...Y.NO_BONUS, 'inconnue']) assert.strictEqual(g({ source, by: 'hand', touched: true }), 100, source);
});

// ── Essai ──

test('ouverture : fermé, puis TEST pour tous une seule fois ; OFF du panel respecté ; réel verrouillé', () => {
  err(() => view(lody), 'preview_off'); err(() => go('mine', lody), 'preview_off'); assert.strictEqual(village.playerView(lody).forgeYield, null);
  assert.deepStrictEqual(trial.applyTrialOpening().done, { forge_yield: 'test' }); assert.strictEqual(trial.applyTrialOpening(), null);
  previews.updateSettings('forge_yield', { mode: 'off' });
  assert.strictEqual(trial.applyTrialOpening({ ...trial.TRIAL_OPENING, id: 'essai-off' }).done.forge_yield, 'inchangé (off)'); err(() => view(other), 'preview_off');
  previews.updateSettings('forge_yield', { mode: 'test', note: 'test 204' });
  err(() => previews.updateSettings('forge_yield', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  for (const guest of [0, null, undefined]) err(() => view(guest), 'preview_off');
  for (const u of [lody, other, novice]) assert.deepStrictEqual([view(u).mode, village.playerView(u).forgeYield.started], ['test', false]);
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:forge_yield').status, 'EN LIGNE — TEST GRATUIT (tous)');
});

test('isolation : parcours complet jusqu\'au niveau 5, base entière identique (lody, compte standard, sans village)', () => {
  const before = fingerprint();
  for (const u of [lody, other, novice]) {
    for (let l = 1; l <= 5; l++) {
      const need = mat(u).next.recipe.materials.affinite_pierre ?? 0;
      while (view(u).stock.affinite_pierre.qty < need) { mine(u, 'pierre', { count: 10 }); go('carve', u, { material: 'pierre' }); }
      up(u); assert.strictEqual(mat(u).level, l);
    }
    assert.strictEqual(mat(u).next, null); err(() => go('upgrade', u, { material: 'pierre', level: 6, version: 1 }), 'max_level');
    assert.deepStrictEqual(mine(u).result.gain, { qty: 1, rest: 50 }); assert.deepStrictEqual(mine(u, 'gres').result.gain, { qty: 1, rest: 0 }, 'matériau ciblé seulement');
  }
  assert.deepStrictEqual(fingerprint(), before);
  assert.strictEqual(monuments.stockOf('real', lody).pierre, 7);
  for (const u of [lody, other, novice]) go('reset', u);
  assert.deepStrictEqual(fingerprint(), before);
});

test('dix récoltes au niveau 1, reprise après la neuvième, dépense entière', () => {
  up(lody);
  for (let i = 0; i < 9; i++) mine(lody);
  assert.deepStrictEqual(view(lody).stock.pierre, { qty: 9, rest: 90 });
  assert.deepStrictEqual(previews.getState('forge_yield', lody).stock.pierre, { qty: 9, rest: 90 }, 'relu de la base : rien de tronqué');
  mine(lody); assert.deepStrictEqual(view(lody).stock.pierre, { qty: 11, rest: 0 });
  mine(lody); assert.deepStrictEqual(view(lody).stock.pierre, { qty: 12, rest: 10 });
  go('carve', lody, { material: 'pierre' }); go('carve', lody, { material: 'pierre' });
  assert.deepStrictEqual(view(lody).stock.pierre, { qty: 2, rest: 10 }); err(() => go('carve', lody, { material: 'pierre' }), 'missing');
  assert.deepStrictEqual([view(lody).stock.pierre, view(lody).stock.affinite_pierre], [{ qty: 2, rest: 10 }, { qty: 2, rest: 0 }], 'refus sans débit partiel');
  go('reset', lody);
});

test('un bloc = un gain : renvoi, double envoi, bloc déjà récolté ; auto, mixte et valeurs du client', () => {
  up(lody); const block = view(lody).block, k = rid(), a = trial.mine(lody, { material: 'pierre', block, requestId: k }), b = trial.mine(lody, { material: 'pierre', block, requestId: k });
  assert.deepStrictEqual([a.duplicate, b.duplicate, b.result], [undefined, true, a.result]);
  for (let i = 0; i < 5; i++) err(() => go('mine', lody, { material: 'pierre', block }), 'block_gone');   // autre appareil ou coups répétés sur la même pierre
  assert.deepStrictEqual(view(lody).stock.pierre, { qty: 1, rest: 10 }); err(() => trial.carve(lody, { material: 'pierre', requestId: k }), 'request_reused');
  assert.deepStrictEqual(mine(lody, 'pierre', { by: 'auto' }).result.gain, { qty: 1, rest: 0 }); assert.deepStrictEqual(mine(lody, 'pierre', { by: 'auto', touched: true }).result.gain, { qty: 1, rest: 10 });
  assert.deepStrictEqual(mine(lody, 'pierre', { gain: 999, bonus: 50, level: 5 }).result.gain, { qty: 1, rest: 10 }, 'valeurs du client ignorées');
  for (const [body, code] of [[{ count: 2 }, 'bad_count'], [{ count: -10 }, 'bad_count'], [{ by: 'bomb' }, 'bad_source'], [{ touched: 1 }, 'bad_source']]) err(() => mine(lody, 'pierre', body), code);
  for (const m of ['diamant', '__proto__', null]) err(() => mine(lody, m), 'bad_material'); err(() => trial.mine(lody, { material: 'pierre' }), 'bad_request_id');
  go('reset', lody); err(() => go('mine', lody, { material: 'pierre', block }), 'block_gone'); assert.strictEqual(trial.mine(lody, { material: 'pierre', block, requestId: k }).duplicate, true, 'vieux renvoi après « recommencer » : rien');
  assert.deepStrictEqual(view(lody).stock.pierre, { qty: 0, rest: 0 });
});

test('travaux : un à la fois, ancien niveau jusqu\'à la fin ; Puissance lue dans la vraie Forge, sans effet sur la quantité', () => {
  const at = clock; go('upgrade', other, { material: 'gres', level: 1, version: 1 });
  err(() => go('upgrade', other, { material: 'pierre', level: 1, version: 1 }), 'busy'); assert.deepStrictEqual(mine(other, 'gres').result.gain, { qty: 1, rest: 0 });
  clock = view(other).job.endsAt; assert.strictEqual(clock - at, 5000); assert.deepStrictEqual(mine(other, 'gres').result.gain, { qty: 1, rest: 10 });
  err(() => go('upgrade', other, { material: 'gres', level: 1, version: 1 }), 'recipe_changed'); err(() => go('upgrade', other, { material: 'gres', level: 2, version: 9 }), 'recipe_changed');
  const real = village.forgeBonuses; village.forgeBonuses = () => [{ value: 4, target: { type: 'block', id: 'pierre' }, source: { level: 4 } }];
  try { assert.deepStrictEqual(mat(other).power, { level: 4, damage: 4 }); assert.deepStrictEqual(mine(other).result.gain, { qty: 1, rest: 0 }); } finally { village.forgeBonuses = real; }
  previews.resetSandbox('forge_yield', other, { confirm: 'forge_yield' }); assert.strictEqual(mat(other, 'gres').level, 0);
});

test('barème : aucun matériau visé aux niveaux 1 et 2, 20 unités brutes au plus en tout ; dotation suffisante pour les trois', () => {
  let coins = 0; const use = {};
  for (const { id } of trial.MATERIALS) {
    for (let l = 1; l <= 5; l++) { const r = trial.recipeOf(id, l); coins += r.coins; for (const [k, q] of Object.entries(r.materials)) { if (k.startsWith('affinite_')) { assert.ok(l > 2); for (const [m, n] of Object.entries(trial.stoneOf(id).materials)) use[`${id}:${m}`] = (use[`${id}:${m}`] ?? 0) + n * q; } else use[`kit:${k}`] = (use[`kit:${k}`] ?? 0) + q; } }
    assert.ok(use[`${id}:${id}`] <= 20, id);
  }
  assert.strictEqual(coins, trial.KIT.coins); assert.strictEqual(use['kit:lingot_fer'], trial.KIT.lingot_fer);
  assert.ok(use['kit:charbon'] + use['pierre:charbon'] <= trial.KIT.charbon && use['granite:minerai_fer'] <= trial.KIT.minerai_fer);
});

test('écran : quantités exactes et localisées, quatre langues complètes, module chargé', () => {
  assert.deepStrictEqual([[0, 90], [5, 50], [12, 5], [11, 0], [1234, 1]].map(([qty, rest]) => UI.amount({ qty, rest }, 'fr')), ['0,9', '5,5', '12,05', '11', '1234,01']);
  assert.deepStrictEqual([UI.cents(110, 'en'), UI.cents(150, 'nl'), UI.cents(101, 'es')], ['1.1', '1,5', '1,01']);
  const T = UI._test.TXT, keys = Object.keys(T.fr).sort();
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l);
  for (const l of Object.keys(T)) for (const k of keys) assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.match(html, /js\/forgeYield\.js/); assert.match(html, /css\/forge-yield\.css/);
  assert.strictEqual((fs.readFileSync(path.join(PUB, 'js/village.js'), 'utf8').match(/_yieldBtn\('/g) || []).length, 3);
});
