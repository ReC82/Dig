/**
 * Mon village — Forge : améliorations permanentes de pioche par matériau, règle des couronnes et fragments
 * d'extension (#136, GO du propriétaire du 19/12/2026).
 *
 * Forge : branches Pierre / Charbon, +N dégâts ADDITIFS par coup manuel sur le matériau ciblé (moteur MicroBonus
 * `damage_flat`, source { forge }), travaux persistants hors ligne, un seul travail de forge à la fois, débit atomique
 * et idempotent, aucun bonus avant la fin, interrupteur du panel (mode de la Forge), bac à sable sans effet réel,
 * borne antibot. Décision unique de migration « couronnes » de la maison. Fragments d'extension réglables.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-village-forge-136-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const souvenirs    = require('../server/souvenirEffects');
const antibot      = require('../server/antibot');
const MicroBonus   = require('../public/js/microBonus');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`vfg_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const stock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const RICH = { pierre: 50000, gres: 50000, charbon: 50000, granite: 50000, minerai_fer: 50000, minerai_or: 5000, quartz: 5000, obsidienne: 5000 };
function player({ coins = 20_000_000, gems = 100, frags = 100 } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems, relicFragments: frags }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
function settled(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  return u;
}
const withForge = u => { village.build(u, { type: 'forge', x: 16, y: 12, requestId: rid() }); return u; };
const forgeOf = u => village.playerView(u).forge;
const track = (u, id) => forgeOf(u).tracks.find(t => t.id === id);
let clock = Date.parse('2026-12-20T12:00:00Z');
const tick = sec => { clock += sec * 1000; };
const forgeOn = mode => village.saveLevels('forge.pierre', { mode }, { actor: 'test' });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #136' });
  require('../server/monthlyEvents').init(); require('../server/microBonusDrafts').init(); require('../server/pickaxeCharges').init(); souvenirs.init();
  village.saveCatalogItem('forge', { status: 'active' }, { actor: 'test' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));

test('barème proposé inséré une fois, INACTIF : branches Pierre et Charbon, +1 à +5, aucune amélioration ni bonus', () => {
  village.init();
  for (const id of ['pierre', 'charbon']) {
    const rows = village.levels(`forge.${id}`);
    assert.deepStrictEqual(rows.map(r => r.effects.damage), [1, 2, 3, 4, 5]);
    assert.ok(rows.every(r => r.durationSec > 0 && r.recipe.coins > 0 && r.recipe.materials[id] > 0 && r.recipe.gems === 0));
    assert.ok(rows.every((r, i) => !i || r.recipe.coins > rows[i - 1].recipe.coins), 'coûts progressifs');
  }
  const u = withForge(settled(player()));
  const f = forgeOf(u);
  assert.strictEqual(f.open, false);
  assert.ok(f.tracks.every(t => t.level === 0 && t.next === null));
  err(() => village.forgeUpgrade(u, { track: 'pierre', requestId: rid() }), 'levels_off');
  assert.deepStrictEqual(village.forgeBonuses(u), []);
});

test('Forge ouverte : forge requise, débit unique, travaux persistants, bonus seulement à la fin, une forge à la fois', () => {
  forgeOn('on');
  try {
    const u = settled(player());
    err(() => village.forgeUpgrade(u, { track: 'pierre', requestId: rid() }), 'forge_required');
    err(() => village.forgeUpgrade(u, { track: 'licorne', requestId: rid() }), 'bad_track');
    withForge(u);
    const nx = track(u, 'pierre').next;
    assert.deepStrictEqual([nx.level, nx.damage], [1, 1]);
    const before = { s: saveOf(u), st: stock(u) };
    const req = rid();
    const r = village.forgeUpgrade(u, { track: 'pierre', requestId: req });
    assert.strictEqual(r.result.work.target, 1);
    const after = { s: saveOf(u), st: stock(u) };
    assert.strictEqual(after.s.coinsCents, before.s.coinsCents - nx.recipe.coins * 100);
    assert.strictEqual(after.s.relicFragments, before.s.relicFragments - nx.recipe.fragments);
    for (const [m, q] of Object.entries(nx.recipe.materials)) assert.strictEqual(after.st[m], before.st[m] - q, m);
    assert.strictEqual(village.forgeUpgrade(u, { track: 'pierre', requestId: req }).duplicate, true);
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, after, 'même clé : aucun second débit');
    err(() => village.forgeUpgrade(u, { track: 'charbon', requestId: rid() }), 'forge_busy');
    assert.deepStrictEqual({ s: saveOf(u), st: stock(u) }, after, 'refus sans débit');
    assert.deepStrictEqual(village.forgeBonuses(u), [], 'aucun bonus avant la fin des travaux');
    assert.strictEqual(track(u, 'pierre').work.remainingSec, nx.durationSec);

    tick(nx.durationSec - 1);
    assert.strictEqual(track(u, 'pierre').level, 0);
    tick(1);
    // Hors ligne : la demande de bonus (jeu) conclut les travaux elle-même
    assert.deepStrictEqual(village.forgeBonuses(u), [{ kind: 'damage_flat', value: 1, target: { type: 'block', id: 'pierre' }, schedule: {}, source: { forge: 'pierre', level: 1 } }]);
    assert.deepStrictEqual([track(u, 'pierre').level, track(u, 'pierre').damage, track(u, 'pierre').work], [1, 1, null]);
    assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM village_ops WHERE user_id = ? AND kind = 'forge_done'").get(u).n, 1);

    // Cumul au niveau 2 (+2, pas +1 + 2) et branche Charbon ensuite
    const n2 = track(u, 'pierre').next;
    village.forgeUpgrade(u, { track: 'pierre', requestId: rid() });
    tick(n2.durationSec);
    village.forgeUpgrade(u, { track: 'charbon', requestId: rid() });
    tick(track(u, 'charbon').work.remainingSec);
    const bon = village.forgeBonuses(u);
    assert.deepStrictEqual(bon.map(b => [b.target.id, b.value]).sort(), [['charbon', 1], ['pierre', 2]]);

    // Jeu : même moteur que les souvenirs (forPlayer), borne antibot = le plus fort bonus possédé
    const fp = souvenirs.forPlayer(u);
    assert.deepStrictEqual(fp.bonuses.filter(b => b.source.forge).length, 2);
    assert.strictEqual(souvenirs.playerTotals(u).damage, 2);
    assert.strictEqual(antibot.maxClickDamageFor(u), 27);

    // Interrupteur du panel : OFF coupe l'effet en jeu, la borne antibot garde ce qui est possédé
    forgeOn('off');
    assert.deepStrictEqual(village.forgeBonuses(u), []);
    assert.strictEqual(antibot.maxClickDamageFor(u), 27);
    err(() => village.forgeUpgrade(u, { track: 'charbon', requestId: rid() }), 'levels_off');
    forgeOn('on');

    // Niveau maximum
    for (let l = 3; l <= 5; l++) { const t = track(u, 'pierre'); village.forgeUpgrade(u, { track: 'pierre', requestId: rid() }); tick(t.next.durationSec); }
    assert.deepStrictEqual([track(u, 'pierre').level, track(u, 'pierre').next], [5, null]);
    err(() => village.forgeUpgrade(u, { track: 'pierre', requestId: rid() }), 'max_level');
  } finally { forgeOn('off'); }
});

test('ressources insuffisantes : refus atomique ; bac à sable : aucun bonus réel', () => {
  forgeOn('on');
  try {
    const poor = withForge(settled(player({ coins: 60_000 })));
    const before = { s: saveOf(poor), st: stock(poor) };
    err(() => village.forgeUpgrade(poor, { track: 'pierre', requestId: rid() }), 'missing');
    assert.deepStrictEqual({ s: saveOf(poor), st: stock(poor) }, before);
    assert.strictEqual(track(poor, 'pierre').work, null);

    const sb = newUser();
    db.getDb().prepare("INSERT INTO village_tracks (scope, user_id, track, level) VALUES ('sandbox', ?, 'pierre', 3)").run(sb);
    assert.deepStrictEqual(village.forgeBonuses(sb), []);
    assert.strictEqual(village.forgeOwnedMax(sb), 0);
  } finally { forgeOn('off'); }
});

test('panel : tables de branche validées (niveau 1 payant, durée > 0, dégâts croissants), mode partagé avec la Forge', () => {
  const L = village.levels('forge.charbon').map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
  err(() => village.saveLevels('forge.charbon', { levels: [{ ...L[0], durationSec: 0 }, L[1]] }), 'bad_levels');
  err(() => village.saveLevels('forge.charbon', { levels: [L[1], { ...L[0], level: 2 }] }), 'bad_levels');
  err(() => village.saveLevels('forge.charbon', { levels: [{ ...L[0], effects: { damage: 21 } }] }), 'bad_effect');
  err(() => village.saveLevels('forge.charbon', { levels: [{ ...L[0], effects: { maxRing: 1 } }] }), 'bad_effect');
  err(() => village.saveLevels('forge.licorne', { mode: 'on' }), 'not_found');
  const v0 = village.catalog().find(c => c.id === 'forge').levelsVersion;
  village.saveLevels('forge.charbon', { levels: L.map((r, i) => (i ? r : { ...r, recipe: { ...r.recipe, coins: r.recipe.coins + 1 } })) }, { actor: 'test' });
  assert.strictEqual(village.levels('forge.charbon')[0].recipe.coins, L[0].recipe.coins + 1);
  assert.strictEqual(village.catalog().find(c => c.id === 'forge').levelsVersion, v0 + 1, 'version de barème incrémentée');
  village.saveLevels('forge.charbon', { levels: L }, { actor: 'test' });
  village.saveLevels('forge.charbon', { mode: 'pilot' }, { actor: 'test' });
  assert.strictEqual(village.catalog().find(c => c.id === 'forge').levelsMode, 'pilot', 'un seul interrupteur pour toutes les branches');
  forgeOn('off');
  const a = village.adminView();
  // #180 : branches historiques d'abord, puis une table (inactive) par matériau publié de roche/minerai/gemme
  const tracks = a.levelTables.filter(t => t.kind === 'forge_track');
  assert.deepStrictEqual(tracks.slice(0, 2).map(t => t.type), ['forge.pierre', 'forge.charbon']);
  assert.ok(tracks.slice(2).every(t => !t.legacy && t.tier >= 1), 'nouvelles branches marquées non historiques');
});

test('MicroBonus : la Forge dépasse la borne d\'un micro-bonus, cible un seul matériau, jamais un souvenir', () => {
  const b = MicroBonus.normalize({ kind: 'damage_flat', value: 3, target: { type: 'block', id: 'pierre' }, source: { forge: 'pierre', level: 3 } });
  assert.deepStrictEqual(b.source, { forge: 'pierre', level: 3 });
  assert.throws(() => MicroBonus.normalize({ kind: 'damage_flat', value: 3, target: { type: 'all' } }));
  assert.throws(() => MicroBonus.normalize({ kind: 'damage_flat', value: 21, source: { forge: 'pierre' } }));
  const list = [b, { kind: 'damage_flat', value: 0.5, target: { type: 'all' }, schedule: {}, source: { pioneer: true } }];
  const cap = MicroBonus.SAFETY_BOUNDS.damage;
  assert.strictEqual(MicroBonus.clickDamage(7, list, { block: { id: 'pierre' }, cap }), 10.5);
  assert.strictEqual(MicroBonus.clickDamage(7, list, { block: { id: 'charbon' }, cap }), 7.5);
});

test('fragments d\'extension : liste réglable par rang, ajoutée sans croissance, débitée ; vide = aucun', () => {
  const u = settled(player());
  assert.strictEqual(village.playerView(u).nextParcel.recipe.fragments, 0);
  err(() => village.updateSettings({ parcelFragments: '1, x' }), 'bad_setting');
  village.updateSettings({ parcelFragments: '1, 1, 2' }, { actor: 'test' });
  try {
    assert.deepStrictEqual(village.settings().parcelFragments, [1, 1, 2]);
    let v = village.playerView(u);
    assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.fragments], [2, 1]);
    const f0 = saveOf(u).relicFragments;
    village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
    assert.strictEqual(saveOf(u).relicFragments, f0 - 1);
    village.buyParcel(u, { px: 3, py: 2, requestId: rid() });
    v = village.playerView(u);
    assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.fragments], [4, 2], 'au-delà de la liste : dernière valeur');
  } finally { village.updateSettings({ parcelFragments: [] }, { actor: 'test' }); }
});

test('pièces par extension (#136, 20/12) : liste par rang réglable, acquis non refacturés, matériaux inchangés ; vide = barème actuel', () => {
  const u = settled(player());   // 1 extension déjà achetée au barème actuel
  const before = village.playerView(u).nextParcel.recipe;
  assert.strictEqual(before.coins, 12_000, 'barème actuel : 8 000 × 1,5');
  assert.deepStrictEqual(village.settings().parcelCoins, []);
  err(() => village.updateSettings({ parcelCoins: '100000, x' }), 'bad_setting');
  err(() => village.updateSettings({ parcelCoins: [-1] }), 'bad_setting');
  const parcels0 = village.playerView(u).parcels.length;
  const c0 = saveOf(u).coinsCents;
  village.updateSettings({ parcelCoins: '100 000, 200 000, 400\u202f000' }, { actor: 'test' });
  try {
    assert.deepStrictEqual(village.settings().parcelCoins, [100_000, 200_000, 400_000]);
    let v = village.playerView(u);
    assert.strictEqual(v.parcels.length, parcels0, 'parcelles acquises conservées');
    assert.strictEqual(saveOf(u).coinsCents, c0, 'aucun supplément rétroactif');
    assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.coins], [2, 200_000], 'prix du rang suivant');
    assert.deepStrictEqual(v.nextParcel.recipe.materials, before.materials, 'matériaux : toujours × progression');
    village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
    assert.strictEqual(saveOf(u).coinsCents, c0 - 200_000 * 100, 'débit exact');
    assert.strictEqual(village.playerView(u).nextParcel.recipe.coins, 400_000);
    village.buyParcel(u, { px: 3, py: 2, requestId: rid() });
    v = village.playerView(u);
    assert.deepStrictEqual([v.nextParcel.index, v.nextParcel.recipe.coins], [4, 400_000], 'au-delà de la liste : dernière valeur');
    assert.ok(village.adminView().proposedParcelCoins.length === 8, 'proposition affichée dans le panel');
  } finally { village.updateSettings({ parcelCoins: [] }, { actor: 'test' }); }
  assert.strictEqual(village.playerView(u).nextParcel.recipe.coins, Math.ceil(8000 * 1.5 ** 3), 'liste vidée : barème actuel');
});

test('décision « couronnes » : ancienne table 0/2/4/6/8 remplacée une fois, recette du niveau 2 gardée, mode inchangé', () => {
  const c = db.getDb();
  c.prepare("DELETE FROM village_levels WHERE type = 'maison'").run();
  const ins = c.prepare('INSERT INTO village_levels (type, level, recipe, duration_sec, effects) VALUES (?, ?, ?, ?, ?)');
  const old = [[1, 0, {}, 0], [2, 7200, { coins: 123_456, materials: { pierre: 7 } }, 2], [3, 3600, { coins: 9 }, 4]];
  for (const [lv, d, rec, ext] of old) ins.run('maison', lv, JSON.stringify(rec), d, JSON.stringify({ maxExtensions: ext }));
  const dec = village.OWNER_DECISIONS.find(d => d.id === 'issue136-house-rings-2026-12-19');
  const k = { ...dec, id: `test-rings-${rid()}` };
  const r = village.applyOwnerDecisions([k]);
  assert.ok(!r[0].error, r[0].error);
  const rows = village.levels('maison');
  assert.deepStrictEqual(rows.map(x => x.effects), [{ maxRing: 1 }, { maxRing: 2 }]);
  assert.strictEqual(rows[1].recipe.coins, 123_456);
  assert.strictEqual(rows[1].durationSec, 7200);
  assert.deepStrictEqual(village.applyOwnerDecisions([k]), [], 'une seule fois');
  assert.strictEqual(village.catalog().find(x => x.id === 'maison').levelsMode, 'off');
  const again = village.applyOwnerDecisions([{ ...dec, id: `test-rings-${rid()}` }]);
  assert.match(JSON.stringify(again[0].done), /déjà en couronnes/);
});

test('décision « description de la Forge » : remplace le « Bientôt. » d\'attente une fois, jamais un texte du panel', () => {
  const dec = village.OWNER_DECISIONS.find(d => d.id === 'issue136-forge-description-2026-12-20');
  db.getDb().prepare("UPDATE village_catalog SET descriptions = ? WHERE id = 'forge'").run(JSON.stringify({ fr: 'Bientôt.', en: 'Coming soon.', nl: 'Binnenkort.', es: 'Próximamente.' }));
  const k = { ...dec, id: `test-fdesc-${rid()}` };
  village.applyOwnerDecisions([k]);
  assert.match(village.catalog().find(c => c.id === 'forge').descriptions.fr, /forge renforce ta pioche/);
  village.saveCatalogItem('forge', { descriptions: { fr: 'Texte du panel', en: 'x', nl: 'x', es: 'x' } }, { actor: 'test' });
  const r = village.applyOwnerDecisions([{ ...dec, id: `test-fdesc-${rid()}` }]);
  assert.match(JSON.stringify(r[0].done), /inchangé/);
  assert.strictEqual(village.catalog().find(c => c.id === 'forge').descriptions.fr, 'Texte du panel');
});

test('décision du 21/12 (GO économie) : Forge constructible et ouverte, maison niv. 2 à 500 k, couronnes, prix par rang, 13 parcelles, acquis préservés, une seule fois', () => {
  const c = db.getDb();
  // État de la production avant la décision : Forge « bientôt », niveaux inactifs, réglages vides, 9 parcelles au plus.
  forgeOn('off');
  village.saveLevels('maison', { mode: 'off' }, { actor: 'test' });
  c.prepare("UPDATE village_catalog SET status = 'soon' WHERE id = 'forge'").run();
  village.updateSettings({ parcelCoins: [], parcelFragments: [], maxParcels: 9 }, { actor: 'test' });
  const u = settled(player());   // 2 parcelles déjà acquises au barème actuel
  const before = village.playerView(u);
  const dec = village.OWNER_DECISIONS.find(d => d.id === 'issue136-economy-activation-2026-12-21');
  assert.ok(dec, 'décision déclarée');
  const k = { ...dec, id: `test-eco-${rid()}` };
  const r = village.applyOwnerDecisions([k]);
  assert.ok(!r[0].error, r[0].error);
  const st = village.settings();
  assert.deepStrictEqual(st.parcelCoins, [50_000, 100_000, 200_000, 400_000, 1_250_000, 2_000_000, 3_000_000, 5_000_000]);
  assert.deepStrictEqual(st.parcelFragments, [0, 0, 1, 1, 2, 3, 4, 5]);
  assert.strictEqual(st.maxParcels, 13);
  const cat = village.catalog();
  assert.strictEqual(cat.find(x => x.id === 'forge').status, 'active');
  assert.strictEqual(cat.find(x => x.id === 'forge').levelsMode, 'on');
  assert.strictEqual(cat.find(x => x.id === 'maison').levelsMode, 'on');
  const h = village.levels('maison');
  assert.deepStrictEqual(h.map(x => x.effects), [{ maxRing: 1 }, { maxRing: 2 }]);
  assert.deepStrictEqual(h[1].recipe, { coins: 500_000, gems: 0, fragments: 0, materials: { pierre: 60, granite: 40, minerai_fer: 20 } });
  assert.strictEqual(h[1].durationSec, 7200);
  for (const t of ['forge.pierre', 'forge.charbon']) assert.deepStrictEqual(village.levels(t).map(x => x.effects.damage), [1, 2, 3, 4, 5]);
  // Acquis préservés : mêmes parcelles et bâtiments ; prochaine extension = rang 2 (100 000, aucun fragment).
  const v = village.playerView(u);
  assert.deepStrictEqual(v.parcels, before.parcels);
  assert.deepStrictEqual(v.buildings.map(b => [b.id, b.type, b.level]), before.buildings.map(b => [b.id, b.type, b.level]));
  assert.strictEqual(v.nextParcel.index, 2);
  assert.strictEqual(v.nextParcel.recipe.coins, 100_000);
  assert.strictEqual(v.nextParcel.recipe.fragments, 0);
  assert.strictEqual(v.house.maxRing, 1);
  assert.ok(v.forge.open && v.catalog.find(x => x.id === 'forge').status === 'active');
  // Rang 9+ : 5 M et 5 fragments (dernière valeur répétée).
  for (const n of [9, 12]) assert.deepStrictEqual([village.nextParcelRecipe(st, n).coins, village.nextParcelRecipe(st, n).fragments], [5_000_000, 5]);
  // Une seule fois : un OFF du panel n'est jamais annulé.
  forgeOn('off');
  assert.deepStrictEqual(village.applyOwnerDecisions([k]), [], 'une seule fois');
  assert.strictEqual(village.catalog().find(x => x.id === 'forge').levelsMode, 'off');
  forgeOn('on');
});
