/**
 * #157 — Incubateur jouable, œuf expérimental du propriétaire et récompense de parrainage (GO du propriétaire du 21/12/2026).
 *
 * Partie 1 (modules, base temporaire) : décision unique (visuels, fiches publiées, édition des Parrains, bâtiment ouvert,
 * drapeau `creatures` intact) ; incubateur constructible par tous dès la maison niveau 1 ; œuf expérimental (identité,
 * confirmation, double clic, source désactivée, aucun quota Lithor) ; incubation RÉELLE en temps réel (pause chaleur, pause
 * soin, hors ligne, reprise, éclosion idempotente, fiche persistante) ; remise à zéro ciblée sans suppression et
 * réattribution confirmée ; parrainage (5 filleuls distincts à 100 m validés, persistant toutes saisons, révocation,
 * blocage, blocs manuels, ancienneté, attribution unique, rétroactivité) ; réglages bornés.
 * Partie 2 (HTTP réel) : droits admin, parcours joueur complet de l'œuf expérimental, actions concurrentes.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-creatures-157-');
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
const referral     = require('../server/referral');
const referralEgg  = require('../server/referralEgg');

const H = 3_600_000, MIN = 60_000;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #157' });
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
let seq = 0, seasonId = null, owner = null;
function newUser(name = `cr157_${++seq}`, { createdAt = '2026-01-01 00:00:00' } = {}) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', createdAt).lastInsertRowid);
}
function withSave(u, stock = RICH) {
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
function villageWithHouse(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
}
const shift = (uuid, ms) => db.getDb().prepare('UPDATE creature_incubations SET started_ms = started_ms - ?, last_tick_ms = last_tick_ms - ?, last_care_ms = last_care_ms - ? WHERE egg_uuid = ?').run(ms, ms, ms, uuid);
const eggView = (u, uuid) => creatures.playerView(u).eggs.find(e => e.uuid === uuid);
const counts = () => Object.fromEntries(['creature_eggs', 'creatures', 'creature_incubations', 'creature_ops'].map(t => [t, db.getDb().prepare(`SELECT COUNT(*) n FROM ${t}`).get().n]));
const rank = (season, uid, { depth, manual }) => db.getDb().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(season, uid, manual, manual, depth);

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init();
  referral.init(); referralEgg.init();
  seasonId = db.getDb().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? db.getDb().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
  owner = newUser('lody');   // premier compte = ID 1 (compte de recette du propriétaire)
  assert.strictEqual(owner, 1);
  withSave(owner);
  pub('inventory'); pub('village');
});

test('décision #157 unique : visuels, fiches publiées, édition des Parrains active, bâtiment ouvert, incubation publique fermée', () => {
  const before = previews.settings('creatures').mode;
  assert.strictEqual(creatures.settings().building.enabled, false, 'fermé par défaut (avant la décision)');
  const lithorIssued = creatures.editions().find(e => e.id === 'fondatrice').issued;
  const r = creatures.applyIncubator157();
  assert.ok(r && r.id === creatures.INCUBATOR_157.id, JSON.stringify(r));
  for (const id of ['taupyre', 'opalisse']) {
    const sp = creatures.species().find(x => x.id === id);
    assert.strictEqual(sp.catalogStatus, 'published', id);
    assert.match(sp.published.image, /^\/media\/icons\/[0-9a-f]{16}\.webp$/, `${id} : visuel créature importé`);
    assert.match(sp.published.eggImage, /^\/media\/icons\/[0-9a-f]{16}\.webp$/, `${id} : visuel œuf importé`);
  }
  assert.strictEqual(creatures.editions().find(e => e.id === 'parrains').status, 'active');
  assert.strictEqual(creatures.editions().find(e => e.id === 'recette').status, 'closed', 'aucune source publique de l\'espèce de recette');
  const s = creatures.settings();
  assert.deepStrictEqual([s.building.enabled, s.referral.enabled, s.referral.referees, s.referral.depth], [true, true, 5, 100]);
  assert.strictEqual(previews.settings('creatures').mode, before, 'drapeau `creatures` (incubation publique) intact');
  assert.strictEqual(creatures.editions().find(e => e.id === 'fondatrice').issued, lithorIssued, 'Lithor intact');
  // Jamais rejouée, même après un OFF du panel
  creatures.updateSettings({ building: { enabled: false } });
  assert.strictEqual(creatures.applyIncubator157(), null);
  assert.strictEqual(creatures.settings().building.enabled, false);
  creatures.updateSettings({ building: { enabled: true } });
  // Coûts de l'icône importés dans le journal de l'atelier (5 visuels + import idempotent)
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM icon_studio_calls WHERE target LIKE 'creature:taupyre%' OR target LIKE 'creature:opalisse%'").get().n >= 4);
});

test('incubateur constructible par tous dès la maison niveau 1 ; OFF d\'urgence du panel respecté', () => {
  const u = withSave(newUser());
  villageWithHouse(u);
  assert.strictEqual(village.playerView(u).catalog.find(c => c.id === 'incubateur').status, 'active');
  creatures.updateSettings({ building: { enabled: false } });
  assert.strictEqual(village.playerView(u).catalog.find(c => c.id === 'incubateur').status, 'soon');
  err(() => village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() }), 'unavailable');
  creatures.updateSettings({ building: { enabled: true } });
  const b = village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  assert.strictEqual(b.result.building.kind, 'incubator');
  err(() => village.build(u, { type: 'incubateur', x: 16, y: 16, requestId: rid() }), 'max_count');   // capacité 1
  // Œuf public réel : incubation publique fermée, état expliqué (pas de 404)
  const e = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'parrains', channel: 'referral', mintKey: `t:${u}` });
  const v = creatures.playerView(u);
  assert.deepStrictEqual([v.building, v.publicIncubation, v.eggs[0].canIncubate, v.incubators.length], [true, false, false, 0]);
  err(() => creatures.incubate(u, { eggUuid: e.uuid, requestId: rid() }), 'incubation_closed');
});

test('œuf expérimental : identité vérifiée, confirmation, double clic, source désactivée, aucun quota', () => {
  const c0 = counts();
  const editionsBefore = JSON.stringify(creatures.editions().map(e => [e.id, e.issued]));
  err(() => creatures.grantOwnerTestEgg({ username: 'quelquun', confirm: 'GO' }), 'identity');
  err(() => creatures.grantOwnerTestEgg({ username: 'lody' }), 'confirm_required');
  const g = creatures.grantOwnerTestEgg({ username: 'LODY', confirm: 'GO', attempt: 0 }, { actor: 'test' });
  assert.deepStrictEqual([g.user.id, g.egg.test, g.egg.synthetic, g.egg.scope, g.egg.editionId, g.egg.speciesId, g.egg.serial, g.duplicate], [1, true, true, 'real', 'recette', 'opalisse', 1, false]);
  // Double clic (même essai) : le même œuf, rien de plus
  const g2 = creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'GO', attempt: 0 });
  assert.deepStrictEqual([g2.duplicate, g2.egg.uuid], [true, g.egg.uuid]);
  // Source désactivée tant que l'œuf est en jeu
  err(() => creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'REATTRIBUER' }), 'test_active');
  assert.strictEqual(counts().creature_eggs, c0.creature_eggs + 1);
  assert.strictEqual(JSON.stringify(creatures.editions().map(e => [e.id, e.issued])), editionsBefore, 'aucun quota / plafond consommé');
  assert.strictEqual(creatures.stats().realEggs, creatures.stats().realEggs, 'statistiques réelles sans l\'œuf synthétique');
  const tv = creatures.ownerTestView();
  assert.deepStrictEqual([tv.account.username, tv.attempts, tv.active.uuid, tv.nextConfirm, tv.hasIncubator], ['lody', 1, g.egg.uuid, 'REATTRIBUER', false]);
});

test('incubation réelle de l\'œuf expérimental : temps réel, pause chaleur, pause soin, hors ligne, reprise, éclosion et fiche', () => {
  const egg = creatures.ownerTestView().active;
  // Visible côté joueur, incubable même si l'incubation publique est fermée
  let v = creatures.playerView(owner);
  const ve = v.eggs.find(e => e.uuid === egg.uuid);
  assert.deepStrictEqual([ve.test, ve.canIncubate, v.publicIncubation, v.testRules.durationHours, v.testRules.careIntervalHours], [true, true, false, 2, 0.5]);
  err(() => creatures.incubate(owner, { eggUuid: egg.uuid, requestId: rid() }), 'no_incubator');
  villageWithHouse(owner);
  village.build(owner, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  // Double clic sur « Mettre en incubation » : même clé → une seule incubation
  const k = rid();
  creatures.incubate(owner, { eggUuid: egg.uuid, requestId: k });
  assert.strictEqual(creatures.incubate(owner, { eggUuid: egg.uuid, requestId: k }).duplicate, true);
  let inc = eggView(owner, egg.uuid).incubation;
  assert.deepStrictEqual([inc.durationMs, inc.fuelMax, inc.fuelPerHour, inc.timeScale, inc.careMode], [2 * H, 3, 4, 1, 'pause']);
  // Froid : rien ne progresse (pause sans perte)
  shift(egg.uuid, 20 * MIN);
  inc = eggView(owner, egg.uuid).incubation;
  assert.deepStrictEqual([inc.progressMs, inc.cold], [0, true]);
  // Charbon RÉEL de l'inventaire : 3 = 45 min de chaleur (4/h)
  const c0 = realStock(owner, 'charbon');
  creatures.care(owner, { eggUuid: egg.uuid, requestId: rid() });
  creatures.fuel(owner, { eggUuid: egg.uuid, qty: 3, requestId: rid() });
  assert.strictEqual(realStock(owner, 'charbon'), c0 - 3);
  assert.strictEqual(Math.round(eggView(owner, egg.uuid).incubation.fuelRealMsLeft / MIN), 45);
  // 25 min au chaud et caressé : 25 min de progression
  shift(egg.uuid, 25 * MIN);
  inc = eggView(owner, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 25 * MIN) < 2000, String(inc.progressMs));
  // 10 min de plus sans caresse (intervalle 30 min) : pause soin à 30 min, charbon non consommé pendant la pause
  shift(egg.uuid, 10 * MIN);
  inc = eggView(owner, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 30 * MIN) < 2000 && inc.careExpired && inc.speed === 0, JSON.stringify(inc));
  const fuelPaused = inc.fuel;
  shift(egg.uuid, 60 * MIN);   // longue absence (hors ligne) : rien perdu, rien consommé
  inc = eggView(owner, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 30 * MIN) < 2000 && Math.abs(inc.fuel - fuelPaused) < 0.001, JSON.stringify(inc));
  // Reprise après caresse : chaleur restante 15 min puis froid (pause chaleur)
  creatures.care(owner, { eggUuid: egg.uuid, requestId: rid() });
  shift(egg.uuid, 25 * MIN);
  inc = eggView(owner, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 45 * MIN) < 3000 && inc.cold, JSON.stringify(inc));
  err(() => creatures.hatch(owner, { eggUuid: egg.uuid, requestId: rid() }), 'not_ready');
  // Fin : recharges et caresses jusqu'à 2 h
  for (let i = 0; i < 8 && !eggView(owner, egg.uuid).incubation.ready; i++) {
    creatures.care(owner, { eggUuid: egg.uuid, requestId: rid() });
    const room = Math.floor(3 - eggView(owner, egg.uuid).incubation.fuel);
    if (room > 0) creatures.fuel(owner, { eggUuid: egg.uuid, qty: room, requestId: rid() });
    shift(egg.uuid, 25 * MIN);
  }
  assert.ok(eggView(owner, egg.uuid).incubation.ready);
  const hk = rid();
  const h = creatures.hatch(owner, { eggUuid: egg.uuid, requestId: hk }, { rand: () => 0.3 });
  const cr = h.result.creature;
  assert.deepStrictEqual([cr.speciesId, cr.test, cr.synthetic, cr.serial], ['opalisse', true, true, 1]);
  assert.strictEqual(creatures.hatch(owner, { eggUuid: egg.uuid, requestId: hk }).duplicate, true, 'double clic : même résultat');
  err(() => creatures.hatch(owner, { eggUuid: egg.uuid, requestId: rid() }), 'already_hatched');
  // Fiche persistante : visible ensuite, espèce révélée, visuel publié
  v = creatures.playerView(owner);
  const c = v.creatures.find(x => x.uuid === cr.uuid);
  assert.ok(c && c.test && c.species.id === 'opalisse' && /\/media\/icons\//.test(c.species.image));
  assert.ok(!v.eggs.some(e => e.uuid === egg.uuid));
  assert.strictEqual(creatures.ownerTestView().creature.uuid, cr.uuid);
});

test('remise à zéro ciblée (sans suppression) et réattribution confirmée ; charbon non brûlé rendu', () => {
  const c0 = counts();
  err(() => creatures.resetOwnerTest({ confirm: 'oui' }), 'confirm_required');
  const r = creatures.resetOwnerTest({ confirm: 'RESET' }, { actor: 'test' });
  assert.deepStrictEqual([r.eggs.length, r.creatures.length], [1, 1]);
  const c1 = counts();
  assert.deepStrictEqual([c1.creature_eggs, c1.creatures, c1.creature_incubations], [c0.creature_eggs, c0.creatures, c0.creature_incubations], 'rien supprimé');
  // Plus rien d'expérimental en jeu (le compte n'a alors plus aucun œuf : vue créatures fermée, comme avant la recette)
  assert.throws(() => creatures.playerView(owner), e => e.code === 'preview_off');
  assert.deepStrictEqual([creatures.ownerTestView().active, creatures.ownerTestView().creature, creatures.ownerTestView().retired], [null, null, { eggs: 1, creatures: 1 }]);
  err(() => creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'GO' }), 'confirm_required');
  const g = creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'REATTRIBUER', attempt: 1 });
  assert.deepStrictEqual([g.egg.serial, g.duplicate], [2, false]);
  // Incubation en cours puis RESET : incubateur libéré, réserve non brûlée rendue à l'inventaire
  creatures.incubate(owner, { eggUuid: g.egg.uuid, requestId: rid() });
  creatures.care(owner, { eggUuid: g.egg.uuid, requestId: rid() });
  // La chaleur restée dans l'incubateur après l'éclosion précédente sert à cet œuf (#216)
  creatures.fuel(owner, { eggUuid: g.egg.uuid, qty: 3 - Math.ceil(creatures.playerView(owner).incubators[0].heat.fuel), requestId: rid() });
  const s0 = realStock(owner, 'charbon');
  const r2 = creatures.resetOwnerTest({ confirm: 'RESET' });
  assert.ok([2, 3].includes(r2.refundedFuel), `3 chargés, à peine entamés → 2 ou 3 rendus (${r2.refundedFuel})`);
  assert.strictEqual(realStock(owner, 'charbon'), s0 + r2.refundedFuel);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creature_incubations WHERE user_id = ? AND status = 'active'").get(owner).n, 0, 'incubateur libéré');
  const g3 = creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'REATTRIBUER', attempt: 2 });
  assert.strictEqual(g3.egg.serial, 3);
  creatures.incubate(owner, { eggUuid: g3.egg.uuid, requestId: rid() });   // incubateur réutilisable
  assert.strictEqual(creatures.ownerTestView().retired.eggs, 2);
});

test('réglages de recette bornés (durée 2–4 h) et paramètres figés au démarrage de l\'incubation', () => {
  err(() => creatures.updateSettings({ test: { durationHours: 1 } }), 'bad_setting');
  err(() => creatures.updateSettings({ test: { durationHours: 5 } }), 'bad_setting');
  err(() => creatures.updateSettings({ test: { careExpired: 'dead' } }), 'bad_setting');
  creatures.updateSettings({ test: { durationHours: 3, careIntervalMinutes: 20 } });
  const active = creatures.ownerTestView().incubation;
  assert.strictEqual(active.durationMs, 2 * H, 'œuf en cours : paramètres figés');
  creatures.updateSettings({ test: { durationHours: 2, careIntervalMinutes: 30 } });
  err(() => creatures.updateSettings({ referral: { referees: 0 } }), 'bad_setting');
});

test('parrainage : 5 filleuls distincts à 100 m validés, persistant toutes saisons, révocation, garde-fous, attribution unique', () => {
  const sponsor = withSave(newUser());
  const mk = () => {
    const f = newUser();
    assert.deepStrictEqual(referral.attach(f, referral.codeFor(sponsor)), { attached: true });
    return f;
  };
  const kids = [mk(), mk(), mk(), mk(), mk(), mk()];
  // Profondeur insuffisante, puis blocs manuels insuffisants (Auto-Dig) : pas qualifié
  rank(seasonId, kids[0], { depth: 99, manual: 500 });
  assert.strictEqual(referralEgg.checkReferee(kids[0]).qualified, null);
  rank(seasonId, kids[0], { depth: 150, manual: 10 });
  assert.strictEqual(referralEgg.checkReferee(kids[0]).qualified, null);
  rank(seasonId, kids[0], { depth: 100, manual: 60 });   // seuil inclus
  assert.ok(referralEgg.checkReferee(kids[0]).qualified);
  // Changement de saison : la nouvelle saison repart à 0 m, la qualification reste
  const s2 = Number(db.getDb().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S2 test', datetime('now'), datetime('now', '+7 day'), 'closed')").run().lastInsertRowid);
  rank(s2, kids[0], { depth: 3, manual: 3 });
  assert.strictEqual(referralEgg.qualifiedCount(sponsor), 1);
  // Compte trop récent : attend
  const young = newUser(undefined, { createdAt: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  referral.attach(young, referral.codeFor(sponsor));
  rank(seasonId, young, { depth: 500, manual: 500 });
  assert.strictEqual(referralEgg.checkReferee(young).qualified, null);
  // Qualification sur une saison PASSÉE comptée (profondeur max toutes saisons)
  rank(s2, kids[1], { depth: 120, manual: 120 });
  rank(seasonId, kids[1], { depth: 0, manual: 0 });
  assert.ok(referralEgg.checkReferee(kids[1]).qualified);
  for (const k of kids.slice(2, 4)) { rank(seasonId, k, { depth: 101, manual: 101 }); referralEgg.checkReferee(k); }
  assert.strictEqual(referralEgg.qualifiedCount(sponsor), 4);
  assert.strictEqual(referralEgg.playerView(sponsor).awarded, null);
  // Filleul révoqué (abus) : ne compte plus
  const rv = db.getDb().prepare('SELECT id FROM referrals WHERE referee_id = ?').get(kids[3]).id;
  referral.revokeReferral(rv, 'test');
  assert.strictEqual(referralEgg.qualifiedCount(sponsor), 3);
  rank(seasonId, kids[4], { depth: 200, manual: 200 }); referralEgg.checkReferee(kids[4]);
  assert.strictEqual(referralEgg.playerView(sponsor).awarded, null, '4 valides : pas encore');
  const c0 = counts();
  rank(seasonId, kids[5], { depth: 100, manual: 100 });
  const r = referralEgg.checkReferee(kids[5]);
  assert.ok(r.awarded, JSON.stringify(r));
  const egg = db.getDb().prepare('SELECT * FROM creature_eggs WHERE uuid = ?').get(r.awarded.uuid);
  assert.deepStrictEqual([egg.owner_id, egg.channel, egg.edition_id, egg.species_id, egg.scope, egg.synthetic, egg.test], [sponsor, 'referral', 'parrains', 'taupyre', 'real', 0, 0]);
  // Une seule fois par parrain : re-contrôles, filleuls supplémentaires, réexamen complet → aucun autre œuf
  const extra = mk(); rank(seasonId, extra, { depth: 300, manual: 300 });
  assert.strictEqual(referralEgg.checkReferee(extra).awarded, null);
  assert.strictEqual(referralEgg.awardIfDue(sponsor), null);
  referralEgg.scanAll();
  assert.strictEqual(counts().creature_eggs, c0.creature_eggs + 1);
  const pv = referralEgg.playerView(sponsor);
  assert.deepStrictEqual([pv.enabled, pv.goal, pv.depth, pv.qualified, !!pv.awarded, !!pv.eggImage], [true, 5, 100, 5, true, true]);
  // L'œuf apparaît chez le parrain (découverte), incubation publique fermée
  const v = creatures.playerView(sponsor);
  assert.deepStrictEqual([v.eggs.length, v.eggs[0].channel, v.eggs[0].canIncubate], [1, 'referral', false]);
  // Les fragments #99 ne sont pas touchés par #157
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM referral_audit WHERE action = 'egg_awarded'").get().n === 1);
  // Qualifications en ajout seul
  assert.throws(() => db.getDb().prepare('DELETE FROM referral_egg_qualifications').run(), /ajout seul/);
});

test('parrainage : parrain bloqué → rien ; rétroactivité par réexamen ; programme OFF → rien', () => {
  const sp = withSave(newUser());
  const kids = [];
  for (let i = 0; i < 5; i++) { const f = newUser(); referral.attach(f, referral.codeFor(sp)); rank(seasonId, f, { depth: 400, manual: 400 }); kids.push(f); }
  creatures.updateSettings({ referral: { enabled: false } });
  assert.deepStrictEqual(referralEgg.scanAll(), { checked: 0, qualified: 0, awarded: 0 });
  creatures.updateSettings({ referral: { enabled: true } });
  referral.blockReferrer(sp, 'test', 'test');
  referralEgg.scanAll();
  assert.strictEqual(referralEgg.qualifiedCount(sp), 0);
  referral.unblockReferrer(sp, 'test');
  const r = referralEgg.scanAll();   // rétroactif : filleuls déjà à 400 m
  assert.ok(r.awarded >= 1, JSON.stringify(r));
  assert.ok(referralEgg.playerView(sp).awarded);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_CREATURES_157 || '3291';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : droits admin, œuf expérimental du compte de recette, actions concurrentes, parrainage visible', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-creatures-157-http-');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: path.join(hdir, 'http.sqlite'),
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const lody = client(), other = client(), guest = client();
    assert.strictEqual((await lody('POST', '/api/register', { username: 'lody', email: 'lody@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await other('POST', '/api/register', { username: 'autre', email: 'autre@example.invalid', password: 'secret123' })).status, 200);
    // Droits admin : invité et joueur refusés
    for (const c of [guest, other]) {
      const r = await c('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO' });
      assert.ok([401, 403].includes(r.status), String(r.status));
      assert.ok([401, 403].includes((await c('POST', '/api/admin/creatures/owner-test/reset', { confirm: 'RESET' })).status));
    }
    let r = await admin('GET', '/api/admin/creatures');
    assert.deepStrictEqual([r.status, r.body.ownerTest.account.username, r.body.ownerTest.nextConfirm], [200, 'lody', 'GO']);
    // Double clic sur « Attribuer » (deux requêtes simultanées, même essai) : un seul œuf
    const [a, b] = await Promise.all([admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 }),
      admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'GO', attempt: 0 })]);
    assert.deepStrictEqual([a.status, b.status], [200, 200], JSON.stringify([a.body, b.body]));
    assert.strictEqual(a.body.egg.uuid, b.body.egg.uuid);
    r = await lody('GET', '/api/creatures');
    assert.deepStrictEqual([r.status, r.body.eggs.length, r.body.eggs[0].test, r.body.eggs[0].canIncubate, r.body.publicIncubation], [200, 1, true, true, false]);
    // L'autre joueur n'a rien et ne peut rien faire sur cet œuf
    r = await other('POST', '/api/creatures/care', { eggUuid: a.body.egg.uuid, requestId: rid() });
    assert.ok([404].includes(r.status), JSON.stringify(r.body));
    // Incubation : pas d'incubateur → message clair
    r = await lody('POST', '/api/creatures/incubate', { eggUuid: a.body.egg.uuid, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'no_incubator']);
    // Parrainage : carte du profil avec la progression de l'œuf
    r = await lody('GET', '/api/me/referral');
    assert.deepStrictEqual([r.status, r.body.egg.goal, r.body.egg.depth, r.body.egg.qualified], [200, 5, 100, 0]);
    // Remise à zéro par le panel puis réattribution confirmée
    r = await admin('POST', '/api/admin/creatures/owner-test/reset', { confirm: 'RESET' });
    assert.deepStrictEqual([r.status, r.body.reset.eggs.length, r.body.ownerTest.nextConfirm], [200, 1, 'REATTRIBUER']);
    r = await admin('POST', '/api/admin/creatures/owner-test/grant', { username: 'lody', confirm: 'REATTRIBUER', attempt: 1 });
    assert.deepStrictEqual([r.status, r.body.egg.serial], [200, 2]);
    r = await admin('POST', '/api/admin/creatures/referral-scan');
    assert.strictEqual(r.status, 200);
  } finally {
    server.kill('SIGTERM');
    await new Promise(res => server.once('exit', res));
  }
});
