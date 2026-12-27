/**
 * #157 — Ouverture de l'incubation PUBLIQUE (GO du propriétaire du 24/12/2026 après l'éclosion réussie de l'œuf de recette).
 *
 * Décision unique (drapeau `creatures` OFF posé par une décision → public ; un OFF manuel du panel n'est jamais rouvert ;
 * jamais rejouée) ; paramètres NORMAUX propres à chaque espèce pour les œufs réels (bac à sable : réglages communs) ;
 * réglage de l'espèce borné et figé au placement ; parcours complet d'un œuf public déjà possédé (premier œuf Mousselin) :
 * placement, froid, charbon réel, caresse, pause sans perte, hors ligne, éclosion idempotente, numéro public, fiche
 * persistante ; œuf et créature de recette préservés (réglages de test inchangés) ; exploration publique toujours fermée.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-creatures-157-public-');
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
const DECISION = creatures.OWNER_DECISIONS.find(d => d.kind === 'publicIncubation157');
let seq = 0, owner = null;
function newUser(name = `cr157p_${++seq}`) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
}
function withSave(u) {
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
function withIncubator(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
}
const shift = (uuid, ms) => db.getDb().prepare('UPDATE creature_incubations SET started_ms = started_ms - ?, last_tick_ms = last_tick_ms - ?, last_care_ms = last_care_ms - ? WHERE egg_uuid = ?').run(ms, ms, ms, uuid);
const eggView = (u, uuid) => creatures.playerView(u).eggs.find(e => e.uuid === uuid);
const starterEgg = u => creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init();
  referral.init(); referralEgg.init();
  owner = newUser('lody');
  assert.strictEqual(owner, 1);
  withSave(owner);
  pub('inventory'); pub('village');
  // État de la production avant le 24/12 : décisions #157 et #163 appliquées, drapeau OFF posé par la décision #139
  creatures.applyIncubator157();
  creatures.applyStarter163();
  previews.updateSettings('creatures', { mode: 'private', privateAccounts: [owner], note: 'x' }, { actor: 'décision issue135-creatures-private-owner-2026-12-17' });
  previews.updateSettings('creatures', { mode: 'off', privateAccounts: [], note: 'x' }, { actor: 'décision issue139-creatures-preview-off-2026-12-20' });
});

test('avant la décision : œuf public possédé visible mais non incubable (incubation_closed)', () => {
  const u = withSave(newUser());
  withIncubator(u);
  const egg = starterEgg(u);
  const v = creatures.playerView(u);
  assert.deepStrictEqual([v.publicIncubation, v.eggs[0].canIncubate], [false, false]);
  err(() => creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() }), 'incubation_closed');
});

test('décision unique : OFF posé par décision → public ; jamais rejouée ; un OFF manuel du panel est respecté', () => {
  assert.ok(DECISION && /8035051389/.test(DECISION.note));
  const r = creatures.applyOwnerDecisions([DECISION]);
  assert.deepStrictEqual(r.map(x => x.done), [{ creatures: 'off → public' }]);
  assert.strictEqual(previews.settings('creatures').mode, 'public');
  assert.match(previews.settings('creatures').updatedBy, /issue157-public-incubation/);
  // Le panel referme (urgence) : la décision n'est jamais rejouée
  previews.updateSettings('creatures', { mode: 'off', note: 'urgence' }, { actor: 'admin' });
  assert.deepStrictEqual(creatures.applyOwnerDecisions([DECISION]), []);
  assert.strictEqual(previews.settings('creatures').mode, 'off');
  // Même sans trace de décision (nouvelle base) : un OFF réglé par un admin n'est pas rouvert
  db.getDb().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(DECISION.id);
  assert.deepStrictEqual(creatures.applyOwnerDecisions([DECISION]).map(x => x.done), [{ creatures: 'inchangé (off, réglé dans le panel)' }]);
  assert.strictEqual(previews.settings('creatures').mode, 'off');
  pub('creatures');
});

test('paramètres normaux par espèce (réels) ; bac à sable et recette inchangés ; réglage de l\'espèce borné', () => {
  const s = creatures.settings().incubation;
  assert.deepStrictEqual([creatures.speciesIncubation('mousselin').durationHours, creatures.speciesIncubation('taupyre').durationHours,
    creatures.speciesIncubation('opalisse').durationHours, creatures.speciesIncubation('lithor').durationHours], [24, 24, 24, 24]);
  assert.strictEqual(creatures.speciesIncubation('inconnue').durationHours, s.durationHours, 'repli sur les réglages communs');
  err(() => creatures.saveSpecies('mousselin', { incubation: { durationHours: 0, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' }), 'bad_incubation');
  err(() => creatures.saveSpecies('mousselin', { incubation: { durationHours: 48, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'x', slowPct: 0 } }, { actor: 't' }), 'bad_incubation');
  creatures.saveSpecies('taupyre', { incubation: { durationHours: 36, fuelPerHour: 1, reserveMax: 48, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });
  assert.strictEqual(creatures.speciesIncubation('taupyre').durationHours, 36);
  creatures.saveSpecies('taupyre', { incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });
  // Œuf de recette (compte propriétaire) : toujours les réglages de RECETTE, pas ceux de l'espèce
  creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'GO' }, { actor: 't' });
  const t = creatures.playerView(owner).eggs.find(e => e.test);
  assert.deepStrictEqual([t.canIncubate, t.rules.durationHours, t.rules.careIntervalHours], [true, 2, 0.5]);
});

test('parcours public complet d\'un œuf déjà possédé : placement, froid, charbon réel, caresse, pause, hors ligne, éclosion, fiche persistante', () => {
  creatures.saveSpecies('mousselin', { incubation: { durationHours: 48, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });   // plafond exceptionnel (#216) : pause et reprise observées sur deux jours
  const u = withSave(newUser());
  const egg = starterEgg(u);
  let v = creatures.playerView(u);
  let e = v.eggs.find(x => x.uuid === egg.uuid);
  assert.deepStrictEqual([v.publicIncubation, e.canIncubate, e.rules.durationHours, e.rules.careIntervalHours, e.rules.timeScale], [true, true, 48, 24, 1]);
  err(() => creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() }), 'no_incubator');
  withIncubator(u);
  const k = rid();
  creatures.incubate(u, { eggUuid: egg.uuid, requestId: k });
  assert.strictEqual(creatures.incubate(u, { eggUuid: egg.uuid, requestId: k }).duplicate, true, 'double clic');
  let inc = eggView(u, egg.uuid).incubation;
  assert.deepStrictEqual([inc.durationMs, inc.fuelMax, inc.fuelPerHour, inc.timeScale, inc.careMode, inc.careMs], [48 * H, 24, 1, 1, 'pause', 24 * H]);
  // Froid : aucune progression, rien perdu
  shift(egg.uuid, 3 * H);
  inc = eggView(u, egg.uuid).incubation;
  assert.deepStrictEqual([inc.progressMs, inc.cold], [0, true]);
  const c0 = realStock(u, 'charbon');
  creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.fuel(u, { eggUuid: egg.uuid, qty: 24, requestId: rid() });
  assert.strictEqual(realStock(u, 'charbon'), c0 - 24, 'charbon de l\'inventaire réel débité');
  err(() => creatures.fuel(u, { eggUuid: egg.uuid, qty: 1, requestId: rid() }), 'reserve_full');
  // 20 h au chaud et caressé (hors ligne) : 20 h de progression
  shift(egg.uuid, 20 * H);
  inc = eggView(u, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 20 * H) < 5000, String(inc.progressMs));
  // Soin oublié : pause à 24 h, charbon non brûlé pendant la pause
  shift(egg.uuid, 10 * H);
  inc = eggView(u, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 24 * H) < 5000 && inc.careExpired && inc.speed === 0, JSON.stringify(inc));
  const f = inc.fuel;
  shift(egg.uuid, 48 * H);
  inc = eggView(u, egg.uuid).incubation;
  assert.ok(Math.abs(inc.progressMs - 24 * H) < 5000 && Math.abs(inc.fuel - f) < 0.001, 'longue absence : rien perdu');
  err(() => creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }), 'not_ready');
  for (let i = 0; i < 6 && !eggView(u, egg.uuid).incubation.ready; i++) {
    creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
    const room = Math.floor(24 - eggView(u, egg.uuid).incubation.fuel);
    if (room > 0) creatures.fuel(u, { eggUuid: egg.uuid, qty: room, requestId: rid() });
    shift(egg.uuid, 12 * H);
  }
  assert.ok(eggView(u, egg.uuid).incubation.ready);
  const hk = rid();
  const cr = creatures.hatch(u, { eggUuid: egg.uuid, requestId: hk }, { rand: () => 0.4 }).result.creature;
  assert.deepStrictEqual([cr.speciesId, cr.test, cr.synthetic], ['mousselin', false, false]);
  assert.strictEqual(creatures.hatch(u, { eggUuid: egg.uuid, requestId: hk }).duplicate, true);
  err(() => creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }), 'already_hatched');
  // Fiche persistante (nouvelle lecture = reconnexion) : créature publique numérotée, stats figées
  const no = db.getDb().prepare('SELECT public_no FROM creatures WHERE uuid = ?').get(cr.uuid).public_no;
  assert.ok(Number.isSafeInteger(no) && no >= 1);
  v = creatures.playerView(u);
  const c = v.creatures.find(x => x.uuid === cr.uuid);
  assert.ok(c && c.species.id === 'mousselin');
  assert.deepStrictEqual(c.stats, cr.stats);
  assert.ok(!v.eggs.some(x => x.uuid === egg.uuid));
  // Exploration publique toujours fermée pour une créature non-recette
  assert.strictEqual(c.exploration ?? null, null);
  creatures.saveSpecies('mousselin', { incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });
});

test('le changement d\'un réglage d\'espèce n\'altère pas une incubation en cours (paramètres figés)', () => {
  const u = withSave(newUser());
  withIncubator(u);
  const egg = starterEgg(u);
  creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.saveSpecies('mousselin', { incubation: { durationHours: 10, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });
  assert.strictEqual(eggView(u, egg.uuid).incubation.durationMs, 24 * H);
  creatures.saveSpecies('mousselin', { incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } }, { actor: 't' });
});
