/**
 * #180/#183 — GO public conjoint du 26/12/2026 : décision unique et atomique (Sanctuaire + barème v3 + paliers), recette archivée puis retirée sans
 * conversion, acquis et travaux réels intacts, OFF du panel respecté, chaîne réelle complète (construction → incantation → 1 → 2 → bonus),
 * aucune impasse de matériau ni de niveau, retour arrière.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-forge-opening-180-'), 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const FR           = require('../server/forgeRecipes');
const litho        = require('../server/lithomancy');
const trial        = require('../server/forgeTrial');
const discovery    = require('../server/discovery');

const HOUR = 3_600_000, GO = { go: 'GO', note: 'test #180' };
const c = () => db.getDb();
let clock = Date.parse('2026-12-26T13:00:00Z'), lody, other;
const go = (fn, uid, body = {}) => fn(uid, { requestId: crypto.randomBytes(8).toString('hex'), ...body });
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const inv = (uid, item) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
const save = uid => JSON.parse(db.getUserSave(uid).data);
const track = (uid, id) => village.playerView(uid).forge.tracks.find(t => t.id === id);
const bld = (uid, kind) => village.playerView(uid).buildings.find(b => b.kind === kind);
/** Réel d'un compte : monnaies, inventaire, branches, bâtiments payés, bonus. */
const real = uid => JSON.stringify([db.getUserSave(uid), c().prepare('SELECT * FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid), c().prepare('SELECT * FROM village_tracks WHERE user_id = ?').all(uid),
  c().prepare('SELECT * FROM village_buildings WHERE user_id = ? AND state IS NULL').all(uid), village.forgeBonuses(uid)]);

function newUser(name) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0), ('real', ?, 4, 3, 1), ('real', ?, 5, 3, 2)").run(id, id, id);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  b.run(id, 'maison', 12, 4, 4); b.run(id, 'forge', 17, 3, 3);
  db.upsertUserSave(id, JSON.stringify({ coins: 5e7, coinsCents: 5e9, coinSub: 0, walletV: 2, gems: 5, relicFragments: 90, stats: {} }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer']) monuments.adjustStock('real', id, it, 1000, { kind: 'admin', ref: 'seed' });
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

test('un OFF fait au panel est respecté : rien ne s\'ouvre, la Forge garde son barème', () => {
  previews.updateSettings('lithomancy', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  previews.updateSettings('lithomancy', { mode: 'off', note: 'urgence' });
  const r = litho.applyOpening({ ...litho.OPENING, id: 'essai-off' });
  assert.match(r.done.lithomancy, /inchangé/);
  assert.strictEqual(c().prepare("SELECT outcome FROM admin_config_decisions WHERE id = 'essai-off'").get().outcome, 'skipped');
  assert.deepStrictEqual([village.settings().forgeTiersMode, village.forgeRecipeSets().tracks.find(t => t.id === 'pierre').matches], ['off', 'v1-136']);
});

test('échec en cours de route : tout est annulé, puis retenté', () => {
  previews.updateSettings('lithomancy', { mode: 'private', privateAccounts: ['lody'], note: 'test' });
  assert.ok(litho.applyOpening({ ...litho.OPENING, set: 'jeu-inconnu' }).error);
  assert.deepStrictEqual([previews.settings('lithomancy').mode, village.settings().forgeTiersMode], ['private', 'off'], 'jamais une Forge en pierres sans Sanctuaire, ni l\'inverse');
  assert.strictEqual(c().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(litho.OPENING.id), undefined);
});

test('ouverture : recette archivée et retirée, rien de converti ; réel et travail payé intacts ; une seule fois', () => {
  litho.giveKit(lody);
  go(village.build, lody, { type: 'sanctuaire', x: 21, y: 12 });
  go(litho.start, lody, { item: 'affinite_pierre', qty: 1 }); clock += HOUR; go(litho.collect, lody);
  go(trial.start, lody, { track: 'pierre', level: 1 }); clock += HOUR; go(trial.collect, lody, { track: 'pierre' });
  go(trial.upgrade, lody);                                    // palier de test encore en travaux
  go(village.forgeUpgrade, other, { track: 'charbon' });      // vrai travail payé au barème v1
  const before = [real(lody), real(other)];

  const r = litho.applyOpening();
  assert.deepStrictEqual([r.done.lithomancy, r.done.forgeSet, r.done.forgeTiersMode, r.done.sandboxAccounts], ['public', 'v3-affinite-183', 'on', 1]);
  assert.deepStrictEqual([real(lody), real(other)], before, 'rien de réel modifié');
  assert.deepStrictEqual([bld(lody, 'sanctuary'), village.playerView(lody).forgeTrial, inv(lody, 'affinite_pierre'), track(lody, 'pierre').level, village.forgeOwnedMax(lody)], [undefined, null, 0, 0, 0]);
  for (const [t, w] of [['forge_trials', '1 = 1'], ['village_incantations', "scope = 'sandbox'"], ['preview_sandbox_stock', "feature_key = 'lithomancy'"]]) assert.strictEqual(c().prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${w}`).get().n, 0, t);
  const a = JSON.parse(c().prepare("SELECT details FROM village_audit WHERE action = 'sandbox_archive'").get().details);
  assert.deepStrictEqual([a.buildings.length, a.incantations.length, a.forge.find(x => x.track === 'pierre').level], [1, 1, 1], 'copie complète avant retrait');

  // Jamais rejouée, même après une coupure au panel
  assert.strictEqual(litho.applyOpening(), null);
  previews.updateSettings('lithomancy', { mode: 'off' });
  assert.strictEqual(litho.applyOpening(), null);
  assert.strictEqual(previews.settings('lithomancy').mode, 'off');
  previews.updateSettings('lithomancy', { mode: 'public', ...GO });

  // Travail payé avant l'ouverture : conclu, jamais repayé
  clock += 5 * HOUR;
  assert.deepStrictEqual([track(other, 'charbon').level, inv(other, 'affinite_charbon')], [1, 0]);
});

test('aucune impasse : chaque pierre demandée est fabricable au même niveau, avec des matériaux minables', () => {
  const mine = monuments.materials(), v = village.playerView(other);
  assert.strictEqual(v.forge.tracks.length, 17);
  for (const tk of v.forge.tracks) {
    const st = v.lithomancy.items.find(i => i.material === tk.material), rows = village.levels(`forge.${tk.id}`);
    assert.ok(st?.enabled, tk.id);
    assert.ok(st.needLevel <= (tk.locked?.needLevel ?? 1), `${tk.id} : Sanctuaire niveau ${st.needLevel}`);
    assert.deepStrictEqual(rows.map(r => [r.recipe.materials[st.id], r.effects.damage]), [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]);
    for (const m of [...Object.keys(st.materials), ...rows.flatMap(r => Object.keys(r.recipe.materials)).filter(m => m !== st.id)]) assert.ok(mine.has(m), `${tk.id} : ${m}`);
  }
  for (const t of ['forge', 'sanctuaire']) for (const r of village.levels(t)) for (const m of Object.keys(r.recipe.materials)) assert.ok(mine.has(m), `${t} ${r.level} : ${m}`);
});

test('chaîne réelle : construire, incanter, récupérer, forger 1 puis 2 ; coûts exacts, un seul débit, bonus manuel unique', () => {
  const pay = (fn, want) => {
    const b = save(lody), s = Object.fromEntries(Object.keys(want.materials).map(m => [m, inv(lody, m)]));
    const requestId = crypto.randomBytes(8).toString('hex');
    fn(requestId); const once = real(lody); const dup = fn(requestId);
    assert.strictEqual(dup.duplicate, true); assert.strictEqual(real(lody), once, 'renvoi : pas de second débit');
    const a = save(lody);
    assert.deepStrictEqual([(b.coinsCents - a.coinsCents) / 100, b.relicFragments - a.relicFragments], [want.coins ?? 0, want.fragments ?? 0]);
    for (const [m, q] of Object.entries(want.materials)) assert.strictEqual(s[m] - inv(lody, m), q, m);
  };
  err(() => go(village.forgeUpgrade, lody, { track: 'pierre' }), 'missing');
  pay(requestId => village.build(lody, { type: 'sanctuaire', x: 21, y: 12, requestId }), { coins: 15_000, materials: { pierre: 40, gres: 20, charbon: 10 } });
  assert.strictEqual(bld(lody, 'sanctuary').test, false);
  for (const n of [1, 2]) {
    pay(requestId => litho.start(lody, { item: 'affinite_pierre', qty: n, requestId }), { materials: { pierre: 5 * n, charbon: 2 * n } });
    err(() => go(litho.collect, lody), 'incant_wait');
    clock += n * HOUR / 2;
    go(litho.collect, lody); err(() => go(litho.collect, lody), 'incant_empty');
    assert.strictEqual(inv(lody, 'affinite_pierre'), n);
    const r = FR.v3Table('pierre')[n - 1];
    pay(requestId => village.forgeUpgrade(lody, { track: 'pierre', requestId }), r.recipe);
    assert.strictEqual(village.forgeOwnedMax(lody), n - 1, 'aucun bonus avant la fin');
    clock += r.durationSec * 1000;
    assert.deepStrictEqual(village.forgeBonuses(lody).map(b => [b.kind, b.value, b.target.id]), [['damage_flat', n, 'pierre']]);
  }
  // Palier du bâtiment : réel, payé, ouvre le peu commun
  err(() => go(village.forgeUpgrade, lody, { track: 'granite' }), 'forge_tier');
  pay(requestId => village.upgrade(lody, { buildingId: bld(lody, 'forge').id, requestId }), FR.BUILDING_TIERS[1].recipe);
  clock += 6 * HOUR;
  assert.deepStrictEqual([bld(lody, 'forge').level, track(lody, 'granite').locked], [2, null]);
});

test('point « nouveau » du Sanctuaire : ouvert à tous, éteint une fois construit ou en OFF', () => {
  const has = uid => discovery.playerView(uid).features.some(f => f.key === 'sanctuary');
  assert.deepStrictEqual([has(other), has(lody)], [true, false]);
  previews.updateSettings('lithomancy', { mode: 'off' });
  assert.strictEqual(has(other), false);
});

test('retour arrière : Sanctuaire OFF + v1 + paliers OFF → anciens coûts, niveaux, pierres et bonus gardés', () => {
  const before = real(lody);
  village.applyForgeRecipeSet('v1-136', { actor: 'test' });
  village.updateSettings({ forgeTiersMode: 'off' }, { actor: 'test' });
  assert.strictEqual(real(lody), before);
  assert.strictEqual(track(lody, 'pierre').next.recipe.materials.pierre, 600);
  assert.strictEqual(bld(lody, 'forge').level, 2);
});
