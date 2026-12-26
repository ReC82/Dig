/**
 * Forge — paliers du bâtiment et barèmes versionnés (#180, demande du propriétaire du 25/12/2026).
 *
 * Niveau du BÂTIMENT Forge (1…5) ≠ niveau d'une branche (0…5, +1 dégât chacun). Le bâtiment ouvre les branches par
 * rareté du catalogue publié (1 commun … 5 légendaire) ; Pierre et Charbon (historiques) restent ouvertes dès le
 * niveau 1. Interrupteur propre `forgeTiersMode` (OFF par défaut : comportement #136 inchangé, rien d'annoncé).
 * Barèmes : v1 (#136, actif) reproduit à l'identique, v2 proposé (cible minoritaire, fusion des rôles), v3 (#183)
 * non applicable. Application d'un jeu = action admin explicite, versionnée, sans toucher acquis ni travaux.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-forge-tiers-180-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const souvenirs    = require('../server/souvenirEffects');
const FR           = require('../server/forgeRecipes');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`ft180_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const stock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const RICH = { pierre: 50000, gres: 50000, charbon: 50000, granite: 50000, minerai_fer: 50000, minerai_or: 5000, quartz: 5000, obsidienne: 5000,
  minerai_argent: 5000, rubis: 500, emeraude: 500, diamant: 500 };
function player({ coins = 50_000_000, frags = 200 } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems: 0, relicFragments: frags }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
function withForge(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.build(u, { type: 'forge', x: 16, y: 12, requestId: rid() });
  return u;
}
const view = u => village.playerView(u);
const forgeB = u => view(u).buildings.find(b => b.kind === 'forge');
const tr = (u, id) => view(u).forge.tracks.find(t => t.id === id);
let clock = Date.parse('2026-12-26T12:00:00Z');
const tick = sec => { clock += sec * 1000; };
const tiers = mode => village.updateSettings({ forgeTiersMode: mode }, { actor: 'test' });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #180' });
  require('../server/monthlyEvents').init(); require('../server/microBonusDrafts').init(); require('../server/pickaxeCharges').init(); souvenirs.init();
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' });
  village.saveLevels('forge.pierre', { mode: 'on' }, { actor: 'test' });   // branches ouvertes comme en production (21/12)
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('données : v1 reproduit le barème actif #136 ; v2 cible minoritaire, rôles fusionnés, légendaires ≠ communs', () => {
  for (const m of ['pierre', 'charbon']) {
    const active = village.levels(`forge.${m}`).map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
    assert.deepStrictEqual(active, FR.v1Table(m), `v1 ${m} identique à la table insérée`);
  }
  const p = FR.v2Table('pierre', 'commun');
  assert.deepStrictEqual(p[0].recipe, { coins: 100_000, gems: 0, fragments: 1, materials: { pierre: 10, charbon: 10, minerai_fer: 5 } });
  assert.deepStrictEqual(p.map(r => r.durationSec), FR.v1Table('pierre').map(r => r.durationSec), 'durées v1 conservées');
  assert.deepStrictEqual(p.map(r => r.recipe.coins), FR.v1Table('pierre').map(r => r.recipe.coins), 'pièces v1 conservées');
  assert.strictEqual(p.reduce((s, r) => s + r.recipe.materials.pierre, 0), 150, '+5 cumulé = 150 pierres (l\'ancien niveau 1 seul)');
  // Charbon = cible ET combustible : une seule ligne (maximum), jamais additionnée
  const c = FR.v2Table('charbon', 'peu-commun');
  assert.deepStrictEqual(Object.keys(c[0].recipe.materials).sort(), ['charbon', 'minerai_fer']);
  assert.strictEqual(c[0].recipe.materials.charbon, 10, 'max(cible 8, combustible 10)');
  assert.deepStrictEqual(FR.v2Merged('charbon'), ['fuel']);
  const fer = FR.v2Table('minerai_fer', 'peu-commun');
  assert.strictEqual(fer[0].recipe.materials.minerai_fer, 8, 'fer : max(cible 8, métal 5)');
  const d = FR.v2Table('diamant', 'legendaire');
  assert.ok(d[0].recipe.materials.diamant < p[0].recipe.materials.pierre && d[0].recipe.materials.diamant !== FR.V2_TARGET[4][0]);
  for (const t of [p, c, d]) assert.ok(t.every((r, i) => !i || Object.values(r.recipe.materials).reduce((a, b) => a + b) >= Object.values(t[i - 1].recipe.materials).reduce((a, b) => a + b)), 'croissance');
  // v3 : n pierres d'affinité au niveau n, 15 cumulées, aucun matériau brut cible
  const v3 = FR.v3Table('pierre');
  assert.deepStrictEqual(v3.map(r => r.recipe.materials.affinite_pierre), [1, 2, 3, 4, 5]);
  assert.ok(v3.every(r => !('pierre' in r.recipe.materials)));
  assert.deepStrictEqual(FR.v3Stone('pierre', 'commun').materials, { pierre: 5, charbon: 2 });
  assert.deepStrictEqual(FR.v3Stone('charbon', 'peu-commun').materials, { charbon: 4, pierre: 3 }, 'catalyseur propre à chaque pierre (#183), jamais la cible');
  assert.deepStrictEqual(FR.v3Stone('diamant', 'legendaire').materials, { diamant: 1, charbon: 6 });
});

test('branches dérivées du catalogue publié : historiques d\'abord, roches/minerais/gemmes actifs, hors terre/coffres/festifs', () => {
  const ts = village.forgeTracks();
  assert.deepStrictEqual(ts.slice(0, 2).map(t => [t.id, t.tier, t.legacy]), [['pierre', 1, true], ['charbon', 2, true]], 'palier = rareté réelle, ouverte car historique');
  const ids = ts.map(t => t.id);
  for (const no of ['terre_meuble', 'argile', 'vieille_caisse', 'coffre_bois']) assert.ok(!ids.includes(no), no);
  assert.ok(!ids.some(id => id.startsWith('festif_')));
  for (const yes of ['gres', 'granite', 'minerai_fer', 'minerai_or', 'rubis', 'diamant']) assert.ok(ids.includes(yes), yes);
  assert.strictEqual(ts.find(t => t.id === 'granite').tier, 2);
  assert.strictEqual(ts.find(t => t.id === 'minerai_or').tier, 3);
  assert.strictEqual(ts.find(t => t.id === 'rubis').tier, 4);
  assert.strictEqual(ts.find(t => t.id === 'diamant').tier, 5);
  // Une table v2 (inactive) insérée une fois par nouvelle branche ; les historiques jamais réécrites
  assert.deepStrictEqual(village.levels('forge.minerai_or').map(r => r.recipe), FR.v2Table('minerai_or', 'rare').map(r => r.recipe));
  village.init();
  assert.deepStrictEqual(village.levels('forge.pierre').map(r => r.recipe), FR.v1Table('pierre').map(r => r.recipe));
});

test('paliers OFF (défaut) : comportement #136 inchangé — seulement Pierre/Charbon, aucun niveau de Forge annoncé ni achetable', () => {
  assert.strictEqual(village.settings().forgeTiersMode, 'off');
  const u = withForge(player());
  const v = view(u);
  assert.deepStrictEqual(v.forge.tracks.map(t => t.id), ['pierre', 'charbon']);
  assert.strictEqual(v.forge.tiers, null);
  const b = forgeB(u);
  assert.deepStrictEqual([b.levelsOn, b.next, b.upcoming], [false, null, null]);
  const before = { s: saveOf(u), st: stock(u) };
  err(() => village.upgrade(u, { buildingId: b.id, requestId: rid() }), 'levels_off');
  err(() => village.forgeUpgrade(u, { track: 'minerai_or', requestId: rid() }), 'bad_track');
  assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, before, 'refus sans débit');
  assert.ok(tr(u, 'pierre').next, 'Pierre toujours améliorable');
});

test('paliers ON : branches verrouillées par rareté, amélioration du bâtiment, déblocage progressif, refus sans débit', () => {
  tiers('on');
  try {
    const u = withForge(player());
    let f = view(u).forge;
    assert.deepStrictEqual([f.tiers.level, f.tiers.tier], [1, 1]);
    assert.strictEqual(tr(u, 'pierre').locked, null);
    assert.strictEqual(tr(u, 'charbon').locked, null, 'Charbon (peu commun) reste ouvert dès le niveau 1 : branche historique');
    assert.strictEqual(tr(u, 'gres').locked, null, 'grès commun : ouvert au niveau 1');
    assert.deepStrictEqual(tr(u, 'granite').locked, { needLevel: 2 });
    assert.deepStrictEqual(tr(u, 'diamant').locked, { needLevel: 5 });
    assert.strictEqual(tr(u, 'granite').next, null);
    const before = { s: saveOf(u), st: stock(u) };
    assert.throws(() => village.forgeUpgrade(u, { track: 'granite', requestId: rid() }), e => e.code === 'forge_tier' && e.extra.needLevel === 2);
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, before, 'refus sans débit');

    // Amélioration du bâtiment (infrastructure commune) : recette payée une fois, travaux hors ligne, palier à la fin
    const b = forgeB(u);
    assert.strictEqual(b.levelsOn, true);
    assert.deepStrictEqual([b.next.level, b.next.effects], [2, { tier: 2 }]);
    const req = rid();
    village.upgrade(u, { buildingId: b.id, requestId: req });
    assert.strictEqual(village.upgrade(u, { buildingId: b.id, requestId: req }).duplicate, true);
    const paid = FR.BUILDING_TIERS[1].recipe;
    assert.strictEqual(saveOf(u).coinsCents, before.s.coinsCents - paid.coins * 100);
    assert.strictEqual(stock(u).granite, before.st.granite - paid.materials.granite);
    assert.deepStrictEqual(tr(u, 'granite').locked, { needLevel: 2 }, 'aucun déblocage avant la fin des travaux');
    tick(FR.BUILDING_TIERS[1].durationSec);
    f = view(u).forge;
    assert.deepStrictEqual([f.tiers.level, f.tiers.tier], [2, 2]);
    assert.strictEqual(tr(u, 'granite').locked, null);
    assert.ok(tr(u, 'granite').next);
    assert.deepStrictEqual(tr(u, 'minerai_or').locked, { needLevel: 3 });

    // Branche nouvelle : même moteur (débit, travaux, bonus +1 manuel sur le seul granite)
    const nx = tr(u, 'granite').next;
    village.forgeUpgrade(u, { track: 'granite', requestId: rid() });
    tick(nx.durationSec);
    const bon = village.forgeBonuses(u).filter(x => x.source.forge === 'granite');
    assert.deepStrictEqual(bon.map(x => [x.target.id, x.value]), [['granite', 1]]);

    // OFF ensuite : le droit acquis reste (branche visible, bonus, amélioration poursuivable), rien d'autre n'apparaît
    tiers('off');
    assert.deepStrictEqual(view(u).forge.tracks.map(t => t.id), ['pierre', 'charbon', 'granite']);
    assert.strictEqual(village.forgeBonuses(u).filter(x => x.source.forge === 'granite').length, 1);
    assert.ok(tr(u, 'granite').next, 'branche acquise : niveau suivant possible');
  } finally { tiers('off'); }
});

test('pilote : paliers pour les comptes listés seulement ; panel : mode des paliers distinct de celui des branches', () => {
  const u = withForge(player());
  const other = withForge(player());
  village.updateSettings({ levelsPilots: String(u), forgeTiersMode: 'pilot' }, { actor: 'test' });
  try {
    assert.ok(view(u).forge.tiers);
    assert.strictEqual(view(other).forge.tiers, null);
    // Le panel enregistre la table du bâtiment : le mode va aux PALIERS, l'interrupteur des branches reste « on »
    const rows = village.levels('forge').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
    village.saveLevels('forge', { levels: rows, mode: 'off' }, { actor: 'test' });
    assert.strictEqual(village.settings().forgeTiersMode, 'off');
    assert.strictEqual(village.catalog().find(c => c.id === 'forge').levelsMode, 'on');
    err(() => village.saveLevels('forge', { levels: [rows[0], { ...rows[1], effects: { tier: 0 } }] }), 'bad_effect');
    err(() => village.saveLevels('forge', { levels: [{ ...rows[0], effects: { tier: 3 } }, rows[1]] }), 'bad_levels');
    err(() => village.updateSettings({ forgeTiersMode: 'all' }), 'bad_setting');
    const a = village.adminView();
    const t = a.levelTables.find(x => x.type === 'forge');
    assert.deepStrictEqual([t.mode, t.tiers], ['off', true]);
  } finally { village.updateSettings({ levelsPilots: '', forgeTiersMode: 'off' }, { actor: 'test' }); }
});

test('jeux de recettes : comparaison, application explicite versionnée (acquis et travaux en cours intacts), v3 refusé', () => {
  const sets = village.forgeRecipeSets();
  const p = sets.tracks.find(t => t.id === 'pierre');
  assert.strictEqual(p.matches, 'v1-136');
  assert.strictEqual(sets.tracks.find(t => t.id === 'minerai_or').matches, 'v2-direct-180');
  assert.deepStrictEqual(sets.sets.map(s => [s.id, s.applicable]), [['v1-136', true], ['v2-direct-180', true], ['v3-affinite-183', false]]);

  const u = withForge(player());
  village.forgeUpgrade(u, { track: 'pierre', requestId: rid() });   // travail payé au barème v1
  const paidV1 = FR.v1Table('pierre')[0].recipe;
  const v0 = village.catalog().find(c => c.id === 'forge').levelsVersion;
  err(() => village.applyForgeRecipeSet('v3-affinite-183'), 'set_unavailable');
  err(() => village.applyForgeRecipeSet('v9'), 'bad_set');
  err(() => village.applyForgeRecipeSet('v2-direct-180', { tracks: ['licorne'] }), 'bad_track');
  const before = { s: saveOf(u), st: stock(u) };
  const r = village.applyForgeRecipeSet('v2-direct-180', { tracks: ['pierre', 'charbon'], actor: 'test' });
  try {
    assert.deepStrictEqual(r.changed.sort(), ['charbon', 'pierre']);
    assert.ok(r.levelsVersion > v0);
    assert.deepStrictEqual(village.levels('forge.pierre')[1].recipe, FR.v2Table('pierre', 'commun')[1].recipe);
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, before, 'rien refacturé ni remboursé');
    assert.strictEqual(village.catalog().find(c => c.id === 'forge').levelsMode, 'on', 'mode des branches inchangé');
    // Le travail payé en v1 se conclut normalement au niveau prévu
    tick(14_400);
    assert.strictEqual(tr(u, 'pierre').level, 1);
    assert.strictEqual(tr(u, 'pierre').next.recipe.materials.pierre, 15, 'niveau suivant au nouveau barème');
    assert.ok(paidV1.materials.pierre === 150);
    assert.strictEqual(village.forgeRecipeSets().tracks.find(t => t.id === 'pierre').matches, 'v2-direct-180');
    // Idempotent : réappliquer ne change rien
    assert.deepStrictEqual(village.applyForgeRecipeSet('v2-direct-180', { tracks: ['pierre'], actor: 'test' }).changed, []);
  } finally { village.applyForgeRecipeSet('v1-136', { tracks: ['pierre', 'charbon'], actor: 'test' }); }
});
