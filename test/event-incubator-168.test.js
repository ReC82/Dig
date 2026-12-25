/**
 * #168 — recette du propriétaire du 25/12/2026 11:53 : œuf de Noël (Niviko) incubé en 2 h réelles cumulées et incubateur
 * ÉVÉNEMENTIEL obligatoire pour les œufs des éditions événementielles.
 *
 * Base temporaire : migration unique des cycles de Noël déjà commencés (durée ramenée à 2 h, progression et charbon
 * conservés, bâtiment inchangé, aucune éclosion automatique, autres cycles intacts, jamais rejouée) ; catalogue du village
 * (2×2, une place, barème modeste, maison obligatoire, coût atomique) ; placement refusé dans le mauvais incubateur sans
 * rien consommer ni modifier ; 119 min 59 s ≠ prêt, 120 min = prêt ; pauses chaleur/soin sans perte ; éclosion volontaire
 * et numéro unique ; vue joueur (classes, incubateurs compatibles, liens) ; catégorie réglable pour les futurs événements ;
 * œuf et incubateur conservés après le 31/12.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-event-inc-168-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const H = 3_600_000, MIN = 60_000;
const START = Date.parse('2026-12-24T23:00:00.000Z'), END = Date.parse('2026-12-31T23:00:00.000Z');
const IN = START + 10 * H;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const c = () => db.getDb();
const stock = (uid, it) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
const realNow = Date.now;

const setNow = ms => { Date.now = () => ms; };   // horloge figée (mesures à la milliseconde)
let seq = 0;
function player() {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`evi168_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Terrain + maison (parcelle d'origine pleine) + 1 extension portant l'incubateur ordinaire 3×3 (option) + 1 extension libre. */
function withVillage(u, { ordinary = true, event = false } = {}) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
  if (ordinary) village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  if (event) village.build(u, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() });
  return u;
}
const bld = (u, type) => c().prepare("SELECT id FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ?").get(u, type)?.id ?? null;
const xmasEgg = u => { const e = creatures.processHoliday(u, { nowMs: IN, trigger: 'test' }); assert.ok(e, 'œuf de Noël attribué'); return e.uuid; };
const starterEgg = u => creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` }).uuid;
const incOf = uuid => c().prepare("SELECT * FROM creature_incubations WHERE egg_uuid = ? AND status = 'active'").get(uuid);
const eggOf = (u, uuid) => creatures.playerView(u).eggs.find(e => e.uuid === uuid);
const snapshot = (u, uuid) => JSON.stringify({ egg: c().prepare('SELECT status FROM creature_eggs WHERE uuid = ?').get(uuid),
  incs: c().prepare('SELECT COUNT(*) n FROM creature_incubations WHERE user_id = ?').get(u).n, ops: c().prepare('SELECT COUNT(*) n FROM creature_ops WHERE user_id = ?').get(u).n,
  coal: stock(u, 'charbon'), coins: saveOf(u).coinsCents });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init();
  c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run('lody', 'x', '2026-01-01 00:00:00');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #168' });
  creatures.applyIncubator157();
  creatures.applyStarter163();
  creatures.applyHoliday168();
  setNow(IN);
});
test.after(() => { Date.now = realNow; });

// ── Migration (état de production AVANT la recette : catégorie non posée, 48 h, cycles déjà commencés) ──────────────
test('migration unique : cycles de Noël commencés ramenés à 2 h sans perte, bâtiment conservé, autres cycles intacts', () => {
  // État de production simulé : édition sans catégorie, fiche Niviko à 48 h
  c().prepare("UPDATE creature_editions SET category = NULL WHERE id = 'noel_2026'").run();
  const row = c().prepare("SELECT def FROM creature_species WHERE id = 'givrelutin'").get();
  const def = JSON.parse(row.def);
  def.incubation = { durationHours: 48, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 };
  c().prepare("UPDATE creature_species SET def = ? WHERE id = 'givrelutin'").run(JSON.stringify(def));
  assert.strictEqual(creatures.eggClass({ editionId: 'noel_2026' }), 'ordinary');

  const a = withVillage(player()), b = withVillage(player()), o = withVillage(player());
  const ea = xmasEgg(a), eb = xmasEgg(b), eo = starterEgg(o);
  for (const [u, e] of [[a, ea], [b, eb], [o, eo]]) {
    creatures.incubate(u, { eggUuid: e, requestId: rid() });
    creatures.fuel(u, { eggUuid: e, qty: 10, requestId: rid() });
  }
  assert.strictEqual(JSON.parse(incOf(ea).params).durationMs, 48 * H, 'ancien cycle : 48 h');
  const ordBefore = incOf(eo);
  // a : 30 min chauffées ; b : 3 h déjà acquises (≥ 2 h)
  c().prepare('UPDATE creature_incubations SET progress_ms = ?, last_tick_ms = ? WHERE id = ?').run(30 * MIN, IN, incOf(ea).id);
  c().prepare('UPDATE creature_incubations SET progress_ms = ?, last_tick_ms = ? WHERE id = ?').run(3 * H, IN, incOf(eb).id);
  const fuelA = incOf(ea).fuel_milli;

  const r = creatures.applyEventIncubator168();
  assert.ok(r && r.id === creatures.EVENT_INC_168.id, JSON.stringify(r));
  assert.deepStrictEqual(r.done.cycles, { found: 2, shortened: 2, readyNow: 1 });
  assert.strictEqual(r.done.edition, 'event');
  assert.deepStrictEqual(r.done.species, { durationHours: 2, reserveMax: 4 });
  assert.strictEqual(creatures.applyEventIncubator168(), null, 'jamais rejouée');

  const ia = incOf(ea), pa = JSON.parse(ia.params);
  assert.deepStrictEqual([pa.durationMs, pa.migratedFrom.durationMs, ia.progress_ms, ia.fuel_milli, ia.building_id], [2 * H, 48 * H, 30 * MIN, fuelA, bld(a, 'incubateur')],
    'durée 2 h, progression et charbon conservés, même bâtiment (exception de transition)');
  const va = eggOf(a, ea).incubation;
  assert.deepStrictEqual([va.ready, va.durationMs, va.progressMs], [false, 2 * H, 30 * MIN], 'aucun rétro-temps fictif');
  const vb = eggOf(b, eb).incubation;
  assert.strictEqual(vb.ready, true, '≥ 2 h valides → prêt à éclore');
  assert.strictEqual(c().prepare('SELECT status FROM creature_eggs WHERE uuid = ?').get(eb).status, 'incubating', 'aucune éclosion automatique');
  assert.deepStrictEqual(incOf(eo), ordBefore, 'cycle ordinaire (Mousselin) intact');

  // le cycle de transition se termine dans l'incubateur ordinaire ; éclosion volontaire, numéro public unique
  const nb = creatures.hatch(b, { eggUuid: eb, requestId: rid() }).result.creature;
  assert.deepStrictEqual([nb.speciesId, nb.editionId], ['givrelutin', 'noel_2026']);
  assert.ok(nb.publicNo > 0);
  // a finit son cycle : 1 h 30 de plus (temps réel chauffé et soigné)
  setNow(IN + 90 * MIN - 1000);
  assert.strictEqual(eggOf(a, ea).incubation.ready, false);
  setNow(IN + 90 * MIN);
  assert.strictEqual(eggOf(a, ea).incubation.ready, true);
  const na = creatures.hatch(a, { eggUuid: ea, requestId: rid() }).result.creature;
  assert.notStrictEqual(na.publicNo, nb.publicNo, 'numéros publics distincts');
  setNow(IN);
});

test('après migration : un nouvel œuf de Noël ne se place plus dans l\'incubateur ordinaire', () => {
  const u = withVillage(player());
  const e = xmasEgg(u);
  const before = snapshot(u, e);
  err(() => creatures.incubate(u, { eggUuid: e, requestId: rid() }), 'event_incubator_required');
  err(() => creatures.incubate(u, { eggUuid: e, incubatorId: bld(u, 'incubateur'), requestId: rid() }), 'event_incubator_required');
  assert.strictEqual(snapshot(u, e), before, 'refus sans consommation ni modification');
});

// ── Catalogue du village ─────────────────────────────────────────────────────────────────────────────────────────
test('catalogue : incubateur événementiel 2×2, une place, pièces + matériaux de surface, ni gemme ni fragment', () => {
  const t = village.catalog().find(x => x.id === 'incubateur_evenement');
  assert.ok(t);
  assert.deepStrictEqual([t.kind, t.w, t.h, t.maxCount, t.meta.eggClass], ['incubator', 2, 2, 1, 'event']);
  assert.deepStrictEqual([t.recipe.gems, t.recipe.fragments], [0, 0]);
  assert.ok(t.recipe.coins > 0 && t.recipe.coins <= 5000, 'barème modeste');
  assert.deepStrictEqual(Object.keys(t.recipe.materials).sort(), ['charbon', 'pierre']);
  assert.deepStrictEqual(['fr', 'en', 'nl', 'es'].map(l => !!t.names[l] && !!t.descriptions[l]), [true, true, true, true]);
  assert.strictEqual(village.buildingActive('incubateur_evenement', player()), true, 'constructible (porte des incubateurs ouverte)');
});

test('construction : maison obligatoire, coût débité une seule fois, maximum 1', () => {
  const u = player();
  village.buyLand(u, { requestId: rid() });
  err(() => village.build(u, { type: 'incubateur_evenement', x: 12, y: 12, requestId: rid() }), 'house_required');
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  const t = village.catalog().find(x => x.id === 'incubateur_evenement');
  const before = { coins: saveOf(u).coinsCents, pierre: stock(u, 'pierre'), charbon: stock(u, 'charbon') };
  const req = rid();
  village.build(u, { type: 'incubateur_evenement', x: 16, y: 12, requestId: req });
  village.build(u, { type: 'incubateur_evenement', x: 16, y: 12, requestId: req });   // rejeu idempotent
  assert.deepStrictEqual({ coins: saveOf(u).coinsCents, pierre: stock(u, 'pierre'), charbon: stock(u, 'charbon') },
    { coins: before.coins - t.recipe.coins * 100, pierre: before.pierre - t.recipe.materials.pierre, charbon: before.charbon - t.recipe.materials.charbon });
  err(() => village.build(u, { type: 'incubateur_evenement', x: 18, y: 14, requestId: rid() }), 'max_count');
  // l'incubateur ordinaire 3×3 se pose encore sur une autre extension (constructions existantes intactes)
  village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 8, y: 12, requestId: rid() });
});

// ── Placement ────────────────────────────────────────────────────────────────────────────────────────────────────
test('œuf ordinaire refusé dans l\'incubateur événementiel (sans rien consommer) ; incubateur ordinaire inchangé', () => {
  const u = withVillage(player(), { ordinary: false, event: true });
  const e = starterEgg(u);
  const before = snapshot(u, e);
  err(() => creatures.incubate(u, { eggUuid: e, requestId: rid() }), 'ordinary_incubator_required');
  err(() => creatures.incubate(u, { eggUuid: e, incubatorId: bld(u, 'incubateur_evenement'), requestId: rid() }), 'ordinary_incubator_required');
  assert.strictEqual(snapshot(u, e), before);
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  creatures.incubate(u, { eggUuid: e, requestId: rid() });
  const p = JSON.parse(incOf(e).params);
  assert.deepStrictEqual([incOf(e).building_id, p.durationMs], [bld(u, 'incubateur'), 48 * H], 'Mousselin : bâtiment et cycle habituels');
});

test('œuf de Noël sans aucun incubateur : message de l\'incubateur événementiel, lien de construction', () => {
  const u = player();
  const e = xmasEgg(u);
  assert.throws(() => creatures.incubate(u, { eggUuid: e, requestId: rid() }), x => x.code === 'event_incubator_required' && x.extra.buildType === 'incubateur_evenement');
});

test('2 h réelles cumulées : 119 min 59 s pas prête, 120 min prête ; réserve 4 ; pauses froid et soin sans perte', () => {
  const u = withVillage(player(), { event: true });
  const e = xmasEgg(u);
  setNow(IN);
  creatures.incubate(u, { eggUuid: e, requestId: rid() });
  assert.strictEqual(incOf(e).building_id, bld(u, 'incubateur_evenement'));
  const p = JSON.parse(incOf(e).params);
  assert.deepStrictEqual([p.durationMs, p.fuelPerHour, p.reserveMax, p.careMs, p.careExpired, p.timeScale], [2 * H, 1, 4, 24 * H, 'pause', 1]);
  err(() => creatures.fuel(u, { eggUuid: e, qty: 5, requestId: rid() }), 'reserve_full');
  // 1 seul charbon : 1 h de chaleur, puis l'œuf attend au froid sans rien perdre
  creatures.fuel(u, { eggUuid: e, qty: 1, requestId: rid() });
  setNow(IN + 3 * H);
  let v = eggOf(u, e).incubation;
  assert.deepStrictEqual([v.ready, v.progressMs, v.cold], [false, H, true], 'pause chaleur');
  creatures.fuel(u, { eggUuid: e, qty: 4, requestId: rid() });
  setNow(IN + 4 * H - 1000);
  v = eggOf(u, e).incubation;
  assert.deepStrictEqual([v.ready, v.progressMs], [false, 2 * H - 1000], '119 min 59 s');
  err(() => creatures.hatch(u, { eggUuid: e, requestId: rid() }), 'not_ready');
  setNow(IN + 4 * H);
  assert.strictEqual(eggOf(u, e).incubation.ready, true, '120 min cumulées');
  assert.strictEqual(c().prepare('SELECT status FROM creature_eggs WHERE uuid = ?').get(e).status, 'incubating', 'éclosion volontaire seulement');
  const cr = creatures.hatch(u, { eggUuid: e, requestId: rid() }).result.creature;
  assert.strictEqual(cr.speciesId, 'givrelutin');
  // soin : sans caresse depuis 24 h, l'œuf est en pause (sans perte)
  const u2 = withVillage(player(), { event: true });
  const e2 = xmasEgg(u2);
  setNow(IN);
  creatures.incubate(u2, { eggUuid: e2, requestId: rid() });
  creatures.fuel(u2, { eggUuid: e2, qty: 4, requestId: rid() });
  c().prepare('UPDATE creature_incubations SET last_care_ms = ? WHERE id = ?').run(IN - 24 * H + 30 * MIN, incOf(e2).id);   // soin expiré dans 30 min
  setNow(IN + 3 * H);
  v = eggOf(u2, e2).incubation;
  assert.deepStrictEqual([v.ready, v.progressMs, v.careExpired, v.speed], [false, 30 * MIN, true, 0], 'pause soin');
  creatures.care(u2, { eggUuid: e2, requestId: rid() });
  setNow(IN + 4 * H + 30 * MIN);
  assert.strictEqual(eggOf(u2, e2).incubation.ready, true);
  setNow(IN);
});

// ── Vue joueur et réglages ───────────────────────────────────────────────────────────────────────────────────────
test('vue joueur : classe de l\'œuf, incubateurs compatibles et bâtiment à construire', () => {
  const u = withVillage(player(), { event: true });
  const ex = xmasEgg(u), eo = starterEgg(u);
  const v = creatures.playerView(u);
  const x = v.eggs.find(e => e.uuid === ex), o = v.eggs.find(e => e.uuid === eo);
  assert.deepStrictEqual([x.eggClass, x.fits], ['event', [bld(u, 'incubateur_evenement')]]);
  assert.deepStrictEqual([o.eggClass, o.fits], ['ordinary', [bld(u, 'incubateur')]]);
  assert.deepStrictEqual(v.incubatorTypes, { event: 'incubateur_evenement', ordinary: 'incubateur' });
  assert.deepStrictEqual(v.incubators.map(i => i.eggClass).sort(), ['event', 'ordinary']);
  assert.strictEqual(x.rules.durationHours, 2);
  assert.deepStrictEqual(x.species, { id: null, icon: '🥚', hidden: true }, 'espèce toujours secrète avant l\'éclosion');
});

test('catégorie d\'édition réglable (futurs événements) : ordinary / event, valeur inconnue refusée', () => {
  err(() => creatures.saveEdition('noel_2026', { category: 'festif' }), 'bad_category');
  const e = creatures.saveEdition('parrains', { category: 'event' });
  assert.strictEqual(e.category, 'event');
  assert.strictEqual(creatures.eggClass({ editionId: 'parrains' }), 'event');
  assert.strictEqual(creatures.saveEdition('parrains', { category: 'ordinary' }).category, 'ordinary');
  assert.strictEqual(creatures.editions().find(x => x.id === 'noel_2026').category, 'event');
});

test('après le 31/12 : œuf et incubateur conservés, incubation toujours possible', () => {
  const u = withVillage(player(), { event: true });
  const e = xmasEgg(u);
  setNow(END + 2 * 24 * H);
  assert.strictEqual(creatures.processHoliday(player(), { nowMs: Date.now() }), null, 'plus aucune distribution');
  assert.ok(eggOf(u, e), 'œuf conservé');
  creatures.incubate(u, { eggUuid: e, requestId: rid() });
  assert.strictEqual(incOf(e).building_id, bld(u, 'incubateur_evenement'));
  setNow(IN);
});
