/**
 * Pioche à charges (#71) : réglages validés et journalisés, drapeau OFF par défaut (jeu inchangé),
 * testeurs, moteur du navigateur (consommation, pioche émoussée à 1 dégât, seuil de reprise, recharge
 * hors ligne, recharges en pièces sans surfacturation, arbres en gemmes), mêmes formules côté serveur,
 * contrôles anti-fraude en observation (temps serveur), dépenses des arbres déduites par le registre de
 * gemmes, sauvegarde/reset/saison, boutique sans skins, et de bout en bout par HTTP.
 * Base temporaire hors server/data/.
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_PICKAXE || '3184';
const BASE = `http://127.0.0.1:${PORT}`;

const dir = makeTmpDir('dig-pickaxe-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db   = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges = require('../server/badges');
const pk   = require('../server/pickaxeCharges');
const gems = require('../server/gemLedger');

let userSeq = 0;
const newUser = (name = `pk_${++userSeq}`) => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid;
const anomalies = (u, kind) => db.getDb().prepare('SELECT * FROM pickaxe_charge_anomalies WHERE user_id = ? AND kind = ?').all(u, kind);

/** Charge les scripts du jeu dans un contexte isolé (GameState, Save, PickaxeCharges). */
function loadClient() {
  const store = {};
  const ctx = vm.createContext({ Math, Object, Array, Number, String, JSON, Date, Set,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } } });
  for (const f of ['gameState.js', 'save.js', 'pickaxeCharges.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8'), ctx, { filename: f });
  }
  return vm.runInContext('({ GameState, Save, PickaxeCharges })', ctx);
}
const cfg = (over = {}) => ({ enabled: true, ...pk.DEFAULTS, ...over });
const plain = o => JSON.parse(JSON.stringify(o));   // objets du contexte vm → comparables

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  gems.init();
  pk.init();
  pk.init();   // idempotent
  gems.init(); // colonne ref_pickaxe ajoutée une seule fois
});

const auditCount = () => db.getDb().prepare('SELECT COUNT(*) AS n FROM pickaxe_charge_audit').get().n;

const D1 = 'issue71-global-on-2026-11-08';
const D2 = 'issue71-capacity-10000-2026-12-04';
const D3 = 'issue71-base-5000-10s-2026-12-05';
const D4 = 'issue145-resume-threshold-0-2026-12-17';
const decision = id => db.getDb().prepare('SELECT * FROM admin_config_decisions WHERE id = ?').get(id);
const forget = (...ids) => { for (const id of ids) db.getDb().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(id); };

test('décisions du propriétaire (08/11, 04/12, 05/12 puis 17/12) : tous, 5 000 / 10 s, seuil 0, une seule fois, arrêt d\'urgence respecté', () => {
  const s = pk.getSettings();
  assert.deepStrictEqual([s.mode, s.capacity, s.regenSeconds, s.resumeThreshold], ['on', 5000, 10, 0]);
  assert.strictEqual(pk.publicConfig(null).enabled, true, 'tous les joueurs, invités compris');
  assert.strictEqual(pk.publicConfig(null).capacity, 5000);
  assert.strictEqual(pk.publicConfig(null).regenSeconds, 10);
  // Le reste des réglages développés est inchangé (arbres, prix, recharges)
  for (const k of ['capacityMult', 'capacityPrices', 'speedMult', 'speedPrices', 'refillPacks', 'refillCoinsPerCharge', 'refillEnabled']) {
    assert.deepStrictEqual(s[k], pk.DEFAULTS[k], k);
  }
  assert.strictEqual(decision(D1).outcome, 'applied');
  assert.deepStrictEqual(JSON.parse(decision(D1).old_value), { mode: 'off', capacity: 1500, regenSeconds: 3 });
  assert.strictEqual(decision(D2).outcome, 'applied');
  assert.deepStrictEqual([JSON.parse(decision(D2).old_value), JSON.parse(decision(D2).new_value)], [{ capacity: 5000 }, { capacity: 10000 }]);
  const audit = db.getDb().prepare('SELECT * FROM pickaxe_charge_audit ORDER BY id').all();
  assert.strictEqual(decision(D3).outcome, 'applied');
  assert.deepStrictEqual([JSON.parse(decision(D3).old_value), JSON.parse(decision(D3).new_value)], [{ capacity: 10000, regenSeconds: 2 }, { capacity: 5000, regenSeconds: 10 }]);
  assert.strictEqual(audit.length, 4, 'chaque décision journalisée une fois malgré deux init()');
  assert.strictEqual(decision(D4).outcome, 'applied');
  assert.deepStrictEqual([JSON.parse(decision(D4).old_value), JSON.parse(decision(D4).new_value)], [{ resumeThreshold: 0.1 }, { resumeThreshold: 0 }]);
  assert.match(audit[3].note, /Décision du propriétaire #145 \(17\/12\/2026\), option \(b\) : seuil de reprise 0/);
  assert.match(audit[2].note, /Décision finale du propriétaire #71 \(05\/12\/2026\) : base 5 000 coups, \+1 toutes les 10 s/);
  assert.match(audit[0].note, /Décision du propriétaire #71 \(08\/11/);
  assert.match(audit[1].note, /Décision du propriétaire #71 \(04\/12\/2026\) : capacité de base 10 000/);
  assert.strictEqual(JSON.parse(audit[1].old_value).capacity, 5000, 'retour arrière lisible dans le journal');
  // Arrêt d'urgence depuis le panel : jamais réactivé par un redémarrage
  pk.saveSettings({ mode: 'off' });
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().capacity, pk.getSettings().regenSeconds], ['off', 5000, 10]);
  // Production réelle au 04/12 (D1 déjà appliquée) : D2 appliquée si tous à 5 000 / 2 s…
  pk.saveSettings({ mode: 'on', capacity: 5000, regenSeconds: 2 });
  forget(D2);
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().capacity, pk.getSettings().regenSeconds], ['on', 10000, 2]);
  assert.strictEqual(decision(D2).outcome, 'applied');
  // … ignorée si l'arrêt d'urgence est actif (Mode OFF) : jamais de réactivation ni de changement
  pk.saveSettings({ mode: 'off', capacity: 5000 });
  forget(D2);
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().capacity], ['off', 5000]);
  assert.strictEqual(decision(D2).outcome, 'skipped');
  // … ignorée si le panel a fixé une autre capacité ; jamais rejouée ensuite
  pk.saveSettings({ mode: 'on', capacity: 7000 });
  forget(D2);
  pk.init();
  assert.strictEqual(pk.getSettings().capacity, 7000);
  assert.strictEqual(decision(D2).outcome, 'skipped');
  pk.saveSettings({ capacity: 5000 });
  pk.init();
  assert.strictEqual(pk.getSettings().capacity, 5000, 'décision déjà enregistrée : jamais rejouée');
  // Décision du 08/11 ignorée si le panel a changé avant elle
  forget(D1, D2);
  pk.saveSettings({ mode: 'off', capacity: 2000, regenSeconds: 3 });
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().capacity], ['off', 2000]);
  assert.strictEqual(decision(D1).outcome, 'skipped');
  // Retour aux valeurs par défaut développées pour la suite des tests
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3, resumeThreshold: 0.1 });
});

test('#145 décision 17/12 (option b) : seuil 10 % → 0 une seule fois, seulement le seuil, panel et OFF respectés', () => {
  // Production réelle au 18/12 : tous, 5 000 / 10 s, seuil 10 %, décisions #71 déjà journalisées
  pk.saveSettings({ mode: 'on', capacity: 5000, regenSeconds: 10, resumeThreshold: 0.1 });
  const before = pk.getSettings();
  forget(D4);
  pk.init();
  const after = pk.getSettings();
  assert.strictEqual(after.resumeThreshold, 0);
  for (const k of Object.keys(before)) if (k !== 'resumeThreshold') assert.deepStrictEqual(after[k], before[k], `${k} inchangé`);
  assert.strictEqual(decision(D4).outcome, 'applied');
  assert.strictEqual(pk.publicConfig(null).resumeThreshold, 0, 'transmis aux navigateurs');
  // Jamais rejouée : un retour arrière du panel (10 %) survit aux redémarrages
  pk.saveSettings({ resumeThreshold: 0.1 });
  pk.init(); pk.init();
  assert.strictEqual(pk.getSettings().resumeThreshold, 0.1);
  // Arrêt d'urgence OFF : le seuil change, le mode reste OFF
  pk.saveSettings({ mode: 'off' });
  forget(D4);
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().resumeThreshold], ['off', 0]);
  // Autre seuil fixé dans le panel entre-temps : ignorée
  pk.saveSettings({ resumeThreshold: 0.02 });
  forget(D4);
  pk.init();
  assert.strictEqual(pk.getSettings().resumeThreshold, 0.02);
  assert.strictEqual(decision(D4).outcome, 'skipped');
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3, resumeThreshold: 0.1 });
});

test('capacité 10 000 (04/12) : acheteurs gardent leur multiplicateur, aucune charge offerte, seuil 1 000, recharges proportionnelles', () => {
  const live = { ...pk.getSettings(), mode: 'on', capacity: 10000, regenSeconds: 2 };
  // Avantage des acheteurs conservé : le niveau multiplie la nouvelle base, jamais ramené à 10 000
  assert.deepStrictEqual([0, 1, 2, 7].map(l => pk.capacityAt(live, l)), [10000, 15000, 22500, 150000]);
  // Moteur du navigateur : réserve sauvegardée à 5 000 / 5 000 → reste 5 000 puis remonte à +1 / 2 s
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 2_000_000;
  P.applyConfig(cfg({ capacity: 5000, regenSeconds: 2 }), t0);
  assert.strictEqual(GameState.pickaxe.charges, 5000);
  P.applyConfig(cfg({ capacity: 10000, regenSeconds: 2 }), t0);
  P.sync(t0);
  assert.strictEqual(GameState.pickaxe.charges, 5000, 'aucune charge ajoutée par le changement de capacité');
  assert.strictEqual(P.capacity(), 10000);
  assert.strictEqual(P.msUntilFull(t0), 5000 * 2 * 1000, 'pleine en 2 h 47 par la recharge normale');
  P.sync(t0 + 600_000);
  assert.strictEqual(GameState.pickaxe.charges, 5300, '10 min hors ligne : +300');
  P.sync(t0 + 24 * 3600_000);
  assert.strictEqual(GameState.pickaxe.charges, 10000, 'hors ligne : plafonnée au nouveau maximum');
  assert.strictEqual(P.resumeAt(), 1000, 'seuil de reprise 10 % = 1 000');
  // Pioche émoussée : 1 dégât, jamais bloquée
  GameState.pickaxe.charges = 1;
  P.hit(20, t0 + 24 * 3600_000);
  assert.deepStrictEqual(plain(P.hit(20, t0 + 24 * 3600_000)), { damage: 1, full: false, emptied: false, saved: false });
  // Recharges : 10/25/50 % = 1 000 / 2 500 / 5 000 charges, même prix par charge qu'avant
  GameState.pickaxe.charges = 0;
  GameState.depth = 1;
  assert.deepStrictEqual([10, 25, 50].map(pct => plain(P.refillOffer(pct, t0 + 24 * 3600_000)).add), [1000, 2500, 5000]);
  assert.strictEqual(pk.refillCost(live, 1000, 1) / 1000, pk.refillCost({ ...live, capacity: 5000 }, 500, 1) / 500);
  // Observation serveur : réserve d'avant (≤ 5 000) jamais signalée « au-dessus de la capacité »
  const u = newUser();
  pk.saveSettings({ mode: 'on', capacity: 10000, regenSeconds: 2 });
  const now = Date.parse('2026-12-04T16:00:00Z');
  assert.deepStrictEqual(pk.observeSave(u, { pickaxe: { charges: 5000, fullHits: 0, refilled: 0, capLevel: 1, speedLevel: 0 } }, { nowMs: now }).anomalies, []);
  assert.deepStrictEqual(pk.observeSave(u, { pickaxe: { charges: 5600, fullHits: 0, refilled: 0, capLevel: 1, speedLevel: 0 } }, { nowMs: now + 1_200_000 }).anomalies, [], 'recharge normale vers 15 000');
  assert.deepStrictEqual(pk.observeSave(u, { pickaxe: { charges: 14000, fullHits: 0, refilled: 0, capLevel: 1, speedLevel: 0 } }, { nowMs: now + 1_260_000 }).anomalies, ['fast_regen'], 'pas de remplissage soudain');
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3 });
});

test('décision finale 05/12 : base 5 000 / 10 s appliquée une fois depuis la prod (10 000 / 2 s), OFF respecté, jamais rejouée', () => {
  // Production réelle au 05/12 : tous, 10 000 / 2 s, décisions D1 et D2 déjà journalisées
  pk.saveSettings({ mode: 'on', capacity: 10000, regenSeconds: 2 });
  forget(D3);
  pk.init();
  let s = pk.getSettings();
  assert.deepStrictEqual([s.mode, s.capacity, s.regenSeconds, s.resumeThreshold], ['on', 5000, 10, 0.1]);
  for (const k of ['capacityMult', 'capacityPrices', 'speedMult', 'speedPrices', 'refillPacks', 'refillCoinsPerCharge', 'refillEnabled']) {
    assert.deepStrictEqual(s[k], pk.DEFAULTS[k], `${k} inchangé`);
  }
  assert.strictEqual(decision(D3).outcome, 'applied');
  assert.strictEqual(decision(D2).outcome !== undefined, true);
  // Redémarrages : ni D2 (10 000 / 2 s) ni D3 ne reviennent écraser un réglage du panel
  pk.saveSettings({ capacity: 6000 });
  pk.init(); pk.init();
  assert.deepStrictEqual([pk.getSettings().capacity, pk.getSettings().regenSeconds], [6000, 10]);
  // Arrêt d'urgence OFF : la base change, le mode reste OFF
  pk.saveSettings({ mode: 'off', capacity: 10000, regenSeconds: 2 });
  forget(D3);
  pk.init();
  assert.deepStrictEqual([pk.getSettings().mode, pk.getSettings().capacity, pk.getSettings().regenSeconds], ['off', 5000, 10]);
  // Autre réglage du panel entre-temps : ignorée
  pk.saveSettings({ mode: 'on', capacity: 10000, regenSeconds: 3 });
  forget(D3);
  pk.init();
  assert.deepStrictEqual([pk.getSettings().capacity, pk.getSettings().regenSeconds], [10000, 3]);
  assert.strictEqual(decision(D3).outcome, 'skipped');
  // Valeurs dérivées affichées dans le panel
  pk.saveSettings({ mode: 'on', capacity: 5000, regenSeconds: 10 });
  const sum = pk.adminSummary();
  assert.strictEqual(sum.preview.fullRefillSeconds, 50000, 'vide → pleine : 50 000 s = 13 h 53 min 20 s');
  assert.deepStrictEqual(sum.preview.capacity.slice(0, 3).map(x => [x.value, x.price]), [[5000, 0], [7500, 5], [11250, 10]]);
  assert.deepStrictEqual(sum.preview.speed.slice(0, 3).map(x => [x.value, x.price]), [[10, 0], [9, 5], [8, 10]]);
  assert.deepStrictEqual(sum.preview.speed.at(-1).value, 3);
  assert.deepStrictEqual(sum.preview.refill100m.map(x => x.add), [500, 1250, 2500]);
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3 });
});

test('base 5 000 / 10 s (05/12) : sans achat, niveaux achetés, hors ligne, seuil 500, recharges, surplus conservé sans recharge', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const T = 5_000_000;
  // Joueur sans amélioration, réserve sauvegardée pleine à l'ancien réglage 10 000 / 2 s
  P.applyConfig(cfg({ capacity: 10000, regenSeconds: 2 }), T);
  assert.strictEqual(GameState.pickaxe.charges, 10000);
  P.applyConfig(cfg({ capacity: 5000, regenSeconds: 10 }), T);
  P.sync(T + 3600_000);
  assert.strictEqual(GameState.pickaxe.charges, 10000, 'surplus conservé (jamais rogné) et sans recharge');
  assert.strictEqual(P.surplus(T + 3600_000), 5000);
  assert.strictEqual(P.msUntilFull(T + 3600_000), 0);
  assert.deepStrictEqual([10, 25, 50].map(pct => plain(P.refillOffer(pct, T + 3600_000)).add), [0, 0, 0], 'aucune recharge achetable au-dessus du maximum');
  GameState.coins = 1e9;
  assert.strictEqual(P.buyRefill(10, T + 3600_000), null);
  // Coups pleins : consomment le surplus ; la recharge reprend une fois sous le maximum
  for (let i = 0; i < 5100; i++) P.hit(20, T + 3600_000);
  assert.strictEqual(GameState.pickaxe.charges, 4900);
  P.sync(T + 3600_000 + 10_000);
  assert.strictEqual(GameState.pickaxe.charges, 4901, '+1 toutes les 10 s');
  // Hors ligne : 10 s, 100 s, 50 000 s depuis vide
  GameState.pickaxe.charges = 0; GameState.pickaxe.depleted = true;
  const t1 = T + 7200_000;
  GameState.pickaxe.at = t1;
  assert.strictEqual(P.resumeAt(), 500, 'seuil de reprise 10 % = 500');
  assert.strictEqual(P.fullRefillSeconds(), 50000, 'vide → pleine : 13 h 53 min 20 s');
  assert.strictEqual(P.msUntilFull(t1), 50_000_000);
  assert.strictEqual(P.msUntilResume(t1), 5_000_000, 'bonus de retour en 1 h 23 min 20 s');
  assert.deepStrictEqual(plain(P.hit(20, t1)), { damage: 1, full: false, emptied: false, saved: false }, 'émoussée : 1 dégât, jamais bloquée');
  P.sync(t1 + 10_000);   assert.strictEqual(GameState.pickaxe.charges, 1);
  P.sync(t1 + 100_000);  assert.strictEqual(GameState.pickaxe.charges, 10);
  assert.strictEqual(GameState.pickaxe.depleted, true);
  P.sync(t1 + 5_000_000); assert.strictEqual(GameState.pickaxe.depleted, false, 'reprise à 500');
  P.sync(t1 + 50_000_000); assert.strictEqual(GameState.pickaxe.charges, 5000);
  P.sync(t1 + 99_000_000); assert.strictEqual(GameState.pickaxe.charges, 5000, 'plafonnée sans surplus créé');
  // Rechargement (F5) : la réserve sauvegardée est relue telle quelle puis recharge à 10 s
  GameState.pickaxe.charges = 1234.5; GameState.pickaxe.at = t1;
  const saved = JSON.parse(JSON.stringify(GameState.pickaxe));
  const c2 = loadClient();
  Object.assign(c2.GameState.pickaxe, saved);
  c2.PickaxeCharges.applyConfig(cfg({ capacity: 5000, regenSeconds: 10 }), t1 + 20_000);
  c2.PickaxeCharges.sync(t1 + 20_000);
  assert.strictEqual(c2.GameState.pickaxe.charges, 1236.5);
  // Recharges 10/25/50 % : 500 / 1 250 / 2 500 au même prix par charge
  GameState.pickaxe.charges = 0; GameState.pickaxe.at = t1; GameState.depth = 1;
  assert.deepStrictEqual([10, 25, 50].map(pct => plain(P.refillOffer(pct, t1)).add), [500, 1250, 2500]);
  assert.deepStrictEqual([10, 25, 50].map(pct => plain(P.refillOffer(pct, t1)).cost), [1500, 3750, 7500]);
  // Partielle : plafonnée par la place libre
  GameState.pickaxe.charges = 4000;
  assert.strictEqual(plain(P.refillOffer(50, t1)).add, 1000);
  // Niveaux achetés conservés : capacité ×1,5 = 7 500 ; vitesse niveau 1 = 9 s, max = 3 s
  GameState.pickaxe.capLevel = 1; GameState.pickaxe.speedLevel = 1;
  assert.deepStrictEqual([P.capacity(), P.regenSeconds(), P.resumeAt()], [7500, 9, 750]);
  GameState.pickaxe.charges = 7000; GameState.pickaxe.at = t1;
  P.sync(t1 + 90_000);
  assert.strictEqual(GameState.pickaxe.charges, 7010);
  GameState.pickaxe.speedLevel = 7;
  assert.strictEqual(P.regenSeconds(), 3);
});

test('serveur 05/12 : surplus admis s\'il ne grandit pas, coups consommés sur le surplus, recharge à 10 s contrôlée', () => {
  const u = newUser();
  const now = Date.parse('2026-12-05T22:00:00Z');
  pk.saveSettings({ mode: 'on', capacity: 10000, regenSeconds: 2 });
  assert.deepStrictEqual(pk.observeSave(u, { pickaxe: { charges: 9355, fullHits: 100, refilled: 0, capLevel: 0, speedLevel: 0 } }, { nowMs: now }).anomalies, []);
  pk.saveSettings({ capacity: 5000, regenSeconds: 10 });
  const obs = (charges, fullHits, dt, refilled = 0) => pk.observeSave(u, { pickaxe: { charges, fullHits, refilled, capLevel: 0, speedLevel: 0 } }, { nowMs: now + dt }).anomalies;
  assert.deepStrictEqual(obs(9355, 100, 60_000), [], 'surplus d\'avant conservé : pas d\'écart');
  assert.deepStrictEqual(obs(9000, 455, 120_000), [], '355 coups pris sur le surplus');
  assert.strictEqual(db.getDb().prepare('SELECT charges FROM pickaxe_charge_state WHERE user_id = ?').get(u).charges, 9000, 'surplus mémorisé, jamais rogné');
  assert.deepStrictEqual(obs(9200, 455, 180_000), ['over_capacity', 'fast_regen'], 'le surplus ne peut pas grandir');
  // Sous le maximum : recharge normale à 10 s admise, plus rapide signalée
  assert.deepStrictEqual(obs(4000, 5455, 240_000), []);
  assert.deepStrictEqual(obs(4060, 5455, 840_000), [], '10 min : +60');
  assert.deepStrictEqual(obs(4400, 5455, 900_000), ['fast_regen'], '1 min : +340 impossible à 10 s');
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3 });
});

test.after(() => {
  try { db.getDb().close(); } catch (_) { /* déjà fermée */ }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('réglages : OFF par défaut, valeurs prudentes, validation lisible et journal', () => {
  const s = pk.getSettings();
  assert.strictEqual(s.mode, 'off');
  assert.deepStrictEqual([s.capacity, s.regenSeconds, s.resumeThreshold], [1500, 3, 0.1]);
  assert.deepStrictEqual(pk.publicConfig(null), { enabled: false });
  for (const [patch, re] of [
    [{ mode: 'tous' }, /Mode inconnu/],
    [{ capacity: 5 }, /Capacité de base/],
    [{ capacityMult: '1 ; 2 ; 1,5' }, /augmenter/],
    [{ speedMult: '1 ; 1,2' }, /Arbre vitesse/],
    [{ capacityPrices: '1 ; 2' }, /7 prix attendus/],
    [{ capacityMult: '2 ; 3' }, /niveau 0 vaut 1/],
    [{ testers: 'inconnu_xyz' }, /Testeur inconnu/],
  ]) assert.throws(() => pk.saveSettings(patch), re, JSON.stringify(patch));
  const audit0 = auditCount();
  for (const patch of [{ mode: 'tous' }, { capacity: 5 }]) assert.throws(() => pk.saveSettings(patch));
  assert.strictEqual(auditCount(), audit0, 'refus : rien écrit');
  // Virgule décimale et « ; » acceptés
  const r = pk.saveSettings({ speedMult: '1 ; 0,8 ; 0,5', speedPrices: '4 ; 9', note: 'essai' });
  assert.strictEqual(r.changed, true);
  assert.deepStrictEqual(pk.getSettings().speedMult, [1, 0.8, 0.5]);
  assert.strictEqual(pk.saveSettings({ speedMult: [1, 0.8, 0.5] }).changed, false, 'même valeur : aucun journal');
  const audit = db.getDb().prepare('SELECT * FROM pickaxe_charge_audit ORDER BY id').all();
  assert.strictEqual(audit.length, audit0 + 1);
  assert.strictEqual(JSON.parse(audit.at(-1).old_value).speedMult.length, 8, 'ancienne valeur conservée');
  assert.throws(() => db.getDb().prepare('DELETE FROM pickaxe_charge_audit').run(), /ajout seul/);
  pk.saveSettings({ speedMult: pk.DEFAULTS.speedMult, speedPrices: pk.DEFAULTS.speedPrices });
});

test('drapeau : testeurs par pseudo (casse ignorée), tous, OFF = arrêt d\'urgence', () => {
  const a = newUser('Testeur_A'), b = newUser();
  pk.saveSettings({ mode: 'testers', testers: 'testeur_a' });
  assert.deepStrictEqual(pk.getSettings().testers, [a]);
  assert.strictEqual(pk.publicConfig(a).enabled, true);
  assert.deepStrictEqual(pk.publicConfig(b), { enabled: false });
  assert.deepStrictEqual(pk.publicConfig(null), { enabled: false }, 'invité : jamais en mode testeurs');
  pk.saveSettings({ mode: 'on' });
  assert.strictEqual(pk.publicConfig(null).enabled, true);
  pk.saveSettings({ refillEnabled: false });
  assert.deepStrictEqual(pk.publicConfig(b).refillPacks, [], 'recharges masquées');
  pk.saveSettings({ mode: 'off', refillEnabled: true, testers: '' });
  assert.deepStrictEqual(pk.publicConfig(a), { enabled: false });
});

test('moteur : 1 charge par coup plein, émoussée à 1 dégât sans consommer, reprise au seuil, recharge hors ligne', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 1_000_000;
  assert.deepStrictEqual(plain(P.hit(12, t0)), { damage: 12, full: true, emptied: false, saved: false }, 'inactif : jeu inchangé');
  assert.strictEqual(GameState.pickaxe.charges, null, 'inactif : réserve non touchée');
  P.applyConfig(cfg({ capacity: 20, regenSeconds: 10, resumeThreshold: 0.25 }), t0);
  assert.strictEqual(GameState.pickaxe.charges, 20, 'première activation : réserve pleine');
  let full = 0;
  for (let i = 0; i < 20; i++) { const h = P.hit(12, t0); if (h.full) full++; if (i === 19) assert.strictEqual(h.emptied, true); }
  assert.strictEqual(full, 20);
  assert.strictEqual(GameState.pickaxe.fullHits, 20);
  assert.deepStrictEqual(plain(P.hit(12, t0)), { damage: 1, full: false, emptied: false, saved: false }, 'émoussée : 1 dégât');
  assert.strictEqual(GameState.pickaxe.charges, 0, 'émoussée : aucun coup ne consomme');
  assert.strictEqual(P.resumeAt(), 5);
  assert.strictEqual(P.msUntilResume(t0), 50_000);
  // 1 charge plus tard : toujours émoussée (anti yo-yo)
  assert.strictEqual(P.hit(12, t0 + 10_000).damage, 1);
  // Seuil atteint : bonus de retour
  assert.strictEqual(P.hit(12, t0 + 50_000).damage, 12);
  // Hors ligne : recharge plafonnée à la capacité ; horloge reculée sans effet négatif
  P.sync(t0 + 10 * 3600_000);
  assert.strictEqual(GameState.pickaxe.charges, 20);
  P.sync(t0);
  assert.strictEqual(GameState.pickaxe.charges, 20);
});

test('recharges en pièces : charges réellement ajoutées, coût proportionnel, jamais au-delà de la capacité', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 5_000;
  P.applyConfig(cfg({ capacity: 1000, refillCoinsPerCharge: 3 }), t0);
  GameState.depth = 101;
  GameState.coins = 1_000_000;
  GameState.pickaxe.charges = 950;
  const near = P.refillOffer(50, t0);
  assert.deepStrictEqual([near.add, near.cost], [50, Math.ceil(50 * 3 * 6)], 'près du maximum : seulement la place libre');
  assert.strictEqual(near.cost, pk.refillCost(pk.getSettings(), 50, 101), 'même prix que le serveur');
  GameState.pickaxe.charges = 0;
  GameState.pickaxe.depleted = true;
  const o = P.buyRefill(25, t0);
  assert.deepStrictEqual([o.add, o.cost, GameState.pickaxe.charges, GameState.pickaxe.refilled], [250, 4500, 250, 250]);
  assert.strictEqual(GameState.coins, 1_000_000 - 4500);
  assert.strictEqual(GameState.pickaxe.depleted, false, 'recharge au-delà du seuil : bonus de retour');
  assert.strictEqual(P.buyRefill(33, t0), null, 'formule inconnue refusée');
  GameState.coins = 10;
  assert.strictEqual(P.buyRefill(10, t0), null, 'pas assez de pièces : rien ne change');
  assert.strictEqual(GameState.pickaxe.charges, 250);
  GameState.pickaxe.charges = 1000;
  assert.strictEqual(P.refillOffer(10, t0).add, 0, 'réserve pleine : rien à vendre');
});

test('arbres en gemmes : prix et valeurs du barème, niveau max, mêmes calculs que le serveur', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const s = pk.getSettings();
  P.applyConfig(cfg(), 0);
  GameState.gems = 16;
  const o = P.treeNext('cap');
  assert.deepStrictEqual([o.level, o.price, o.now, o.next], [0, 5, 1500, 2250]);
  assert.ok(P.buyTree('cap', 0));
  assert.ok(P.buyTree('cap', 0));
  assert.strictEqual(GameState.gems, 1);
  assert.strictEqual(P.buyTree('cap', 0), null, 'pas assez de gemmes');
  assert.strictEqual(P.capacity(), pk.capacityAt(s, 2));
  GameState.gems = 10_000;
  for (let i = 0; i < 20; i++) P.buyTree('speed', 0);
  assert.strictEqual(GameState.pickaxe.speedLevel, 7);
  assert.strictEqual(P.treeNext('speed'), null, 'niveau maximum');
  assert.strictEqual(P.regenSeconds(), pk.regenSecondsAt(s, 7));
  assert.strictEqual(10_000 - GameState.gems, pk.treeCost(s.speedPrices, 0, 7));
});

test('sauvegarde : réserve et niveaux sauvegardés, conservés par le reset joueur, remis à neuf par la déconnexion', () => {
  const { GameState, Save } = loadClient();
  GameState.pickaxe = { ...GameState.pickaxe, charges: 42.5, at: 123, capLevel: 2, speedLevel: 1, fullHits: 9 };
  const data = JSON.parse(JSON.stringify(Save.serialize()));
  assert.strictEqual(data.pickaxe.capLevel, 2);
  GameState.reset();
  assert.strictEqual(GameState.pickaxe.capLevel, 2, 'reset joueur : niveaux achetés conservés');
  assert.ok(Save.loadFromData({ ...data, pickaxe: { capLevel: -3, charges: 'x', speedLevel: 1.5 } }));
  assert.deepStrictEqual([GameState.pickaxe.capLevel, GameState.pickaxe.charges, GameState.pickaxe.speedLevel], [0, null, 0], 'valeurs invalides → défaut');
  assert.ok(Save.loadFromData({ ...data, pickaxe: undefined }));
  assert.strictEqual(GameState.pickaxe.charges, null, 'ancienne sauvegarde : réserve pleine à l\'activation');
  assert.ok(Save.loadFromData(data));
  assert.strictEqual(GameState.pickaxe.charges, 42.5);
  Save.purge();
  assert.strictEqual(GameState.pickaxe.capLevel, 0);
  // Changement de saison (main.js) et reset admin partiel (index.js) : champ `pickaxe` jamais touché
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const season = main.slice(main.indexOf('function _applySeasonReset'), main.indexOf('function _applyServerEconomy'));
  assert.doesNotMatch(season, /pickaxe\b(?!Level)/);
});

test('anti-fraude : écarts journalisés sur le temps serveur, sauvegarde jamais modifiée, tolérance', () => {
  const u = newUser();
  pk.saveSettings({ mode: 'on', capacity: 100, regenSeconds: 10 });
  const t0 = Date.parse('2026-11-05T10:00:00Z');
  const data = (charges, fullHits = 0, refilled = 0, capLevel = 0) => ({ pickaxe: { charges, fullHits, refilled, capLevel, speedLevel: 0 } });
  assert.deepStrictEqual(pk.observeSave(u, data(100), { nowMs: t0 }).anomalies, []);
  // 60 s plus tard : 50 coups pleins, réserve 56 (= 100 − 50 + 6) → normal
  assert.deepStrictEqual(pk.observeSave(u, data(56, 50), { nowMs: t0 + 60_000 }).anomalies, []);
  // 10 s plus tard : réserve remontée à 100 sans achat → recharge trop rapide
  const d = data(100, 50);
  const before = JSON.stringify(d);
  assert.deepStrictEqual(pk.observeSave(u, d, { nowMs: t0 + 70_000 }).anomalies, ['fast_regen']);
  assert.strictEqual(JSON.stringify(d), before, 'sauvegarde jamais modifiée');
  // 300 coups pleins en 10 s avec 100 de capacité → coups sans charge
  assert.ok(pk.observeSave(u, data(0, 350), { nowMs: t0 + 80_000 }).anomalies.includes('full_hits'));
  // Au-dessus de la capacité ; niveau hors barème
  assert.ok(pk.observeSave(u, data(500, 350), { nowMs: t0 + 9_000_000 }).anomalies.includes('over_capacity'));
  assert.ok(pk.observeSave(u, data(10, 350, 0, 99), { nowMs: t0 + 9_100_000 }).anomalies.includes('tree_level'));
  // Recharge achetée : pas d'écart
  assert.deepStrictEqual(pk.observeSave(u, data(80, 350, 70), { nowMs: t0 + 9_110_000 }).anomalies, []);
  for (const k of ['fast_regen', 'full_hits', 'over_capacity', 'tree_level']) assert.strictEqual(anomalies(u, k).length, 1, k);
  // OFF : aucune observation
  pk.saveSettings({ mode: 'off' });
  assert.strictEqual(pk.observeSave(u, data(9999), { nowMs: t0 + 9_200_000 }), null);
  pk.saveSettings({ capacity: pk.DEFAULTS.capacity, regenSeconds: pk.DEFAULTS.regenSeconds });
});

test('registre de gemmes : niveaux d\'arbres achetés déduits (jamais deux fois), sans fausse « perte client »', () => {
  const u = newUser();
  const s = pk.getSettings();
  let rev = 0;
  const save = (g, cap, speed) => ({ gems: g, upgrades: { autodig: 0 }, stats: { minedByType: {} }, seasonStats: { seasonId: 1 }, pickaxe: { capLevel: cap, speedLevel: speed } });
  const obs = d => gems.observeSave(u, d, { revision: ++rev, force: true });
  assert.strictEqual(obs(save(50, 1, 0)).opened, true, 'ouverture : niveaux déjà possédés non débités');
  const cost = pk.treeCost(s.capacityPrices, 1, 3) + pk.treeCost(s.speedPrices, 0, 1);
  const r = obs(save(50 - cost, 3, 1));
  assert.deepStrictEqual([r.debited, r.loss, r.balance], [cost, 0, 50 - cost]);
  assert.strictEqual(obs(save(50 - cost, 3, 1)).debited, 0, 'mêmes niveaux : aucun débit');
  // Reset de test : niveaux à 0 → nouvelle référence ; rachat débité normalement
  obs(save(50 - cost, 0, 0));
  assert.strictEqual(obs(save(50 - cost - 5, 1, 0)).debited, 5);
  const led = db.getDb().prepare("SELECT * FROM gem_ledger WHERE user_id = ? AND reason = 'pickaxe_tree'").all(u);
  assert.strictEqual(led.length, 2);
});

test('boutique : skins de pioche remplacés par « Pioche et entretien », droits existants conservés', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const shop = main.slice(main.indexOf('// ── Rendu boutique'), main.indexOf('function _fillShopGrid'));
  assert.doesNotMatch(shop, /section_skins|shop-grid-skins|type === 'skin'/);
  assert.match(shop, /_pickaxeShopHtml\(\)/);
  // Un éventuel skin possédé reste affiché sur le bloc (aucun droit retiré)
  assert.match(main, /elBlock\.classList\.add\(`skin-\$\{skin\}`\)/);
  // Coup de pioche : dégâts fournis par la réserve, Auto-Dig inchangé
  assert.match(main, /const strike = PickaxeCharges\.hit\(full, Date\.now\(\), savePct, _freeHits\(\)\);\s+const destroyed = Blocks\.hit\(strike\.damage\);/);
  const auto = main.slice(main.indexOf('function autoDigTick'), main.indexOf('function coordsFrom'));
  assert.doesNotMatch(auto, /PickaxeCharges/);
  // Achat en gemmes : confirmation avec coût et gain affichés avant achat
  assert.match(main, /_shopConfirm\(\{\s+title: t\('pickaxe\.confirm_title'\)/);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.indexOf('js/pickaxeCharges.js') < html.indexOf('js/main.js'));
});

test('simulation : les chiffres exploratoires videraient la réserve en moins d\'une minute de jeu actif', () => {
  const sim = require('../tools/balance/pickaxe-charges-sim.js');
  const res = sim.run({ runs: 3, profiles: { lent: sim.PROFILES.lent },
    settings: { 'jeu actuel': null, exploratoire: { capacity: 100, regenS: 10, threshold: 0.1 }, defaut: { capacity: 1500, regenS: 3, threshold: 0.1 } } });
  const r = res.lent.rows;
  assert.ok(r.exploratoire.firstEmptyMin < 1.5, `1re panne ${r.exploratoire.firstEmptyMin}`);
  assert.ok(r.exploratoire.maxDepth < r['jeu actuel'].maxDepth * 0.7);
  assert.ok(r.defaut.maxDepth > r.exploratoire.maxDepth);
});

test('simulation du 08/11 : 5 000 / 2 s freine le bot nocturne sans toucher le débutant ; les recharges en pièces lèvent le frein', () => {
  const sim = require('../tools/balance/pickaxe-night-sim.js');
  const S = sim.SETTINGS;
  const res = sim.run({ runs: 3, profiles: { debutant: sim.PROFILES.debutant, bot: sim.PROFILES.bot },
    settings: { 'jeu actuel (OFF)': null, live: S['5 000/2 s (activé)'], dev: S['1 500/3 s'], refill: S['5 000/2 s + recharges +50 %'] } });
  const d = res.debutant.rows, b = res.bot.rows;
  assert.ok(d.live.manualBlocks >= d['jeu actuel (OFF)'].manualBlocks * 0.97, 'débutant 20 min/j : pas de perte');
  assert.ok(d.dev.manualBlocks < d['jeu actuel (OFF)'].manualBlocks * 0.85, '1 500 / 3 s pénaliserait le débutant');
  assert.ok(b.live.manualBlocks < b['jeu actuel (OFF)'].manualBlocks * 0.5, 'bot nocturne : frein fort');
  assert.ok(b.refill.manualBlocks > b['jeu actuel (OFF)'].manualBlocks * 0.85, 'constat : recharges payées en pièces = frein levé');
});

test('HTTP : config par joueur, routes admin protégées, observation à la sauvegarde', async () => {
  const httpDb = path.join(dir, 'http.sqlite');
  const adminSecret = crypto.randomBytes(16).toString('hex');
  const env = { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: httpDb, ADMIN_SECRET: adminSecret, SESSION_SECRET: crypto.randomBytes(16).toString('hex') };
  let log = '';
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', x => { log += x; });
  server.stderr.on('data', x => { log += x; });
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
  }
  assert.ok(up, log);
  const admin = { Authorization: `Bearer ${adminSecret}`, 'Content-Type': 'application/json' };
  const call = (method, p, body, headers = admin) => fetch(`${BASE}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  try {
    // Base neuve : décisions du propriétaire appliquées au démarrage (tous, 5 000 / 2 s puis 10 000)
    const initial = await (await fetch(`${BASE}/api/pickaxe/config`)).json();
    assert.deepStrictEqual([initial.enabled, initial.capacity, initial.regenSeconds, initial.resumeThreshold, initial.refillPacks], [true, 5000, 10, 0, [10, 25, 50]]);
    assert.match(log, /Décision issue71-global-on-2026-11-08/);
    assert.match(log, /Décision issue71-capacity-10000-2026-12-04 : \{"capacity":5000\} → \{"capacity":10000\}/);
    assert.match(log, /Décision issue71-base-5000-10s-2026-12-05 : \{"capacity":10000,"regenSeconds":2\} → \{"capacity":5000,"regenSeconds":10\}/);
    assert.match(log, /Décision issue145-resume-threshold-0-2026-12-17 : \{"resumeThreshold":0.1\} → \{"resumeThreshold":0\}/);
    for (const [m, p] of [['GET', '/api/admin/pickaxe'], ['PUT', '/api/admin/pickaxe/settings']]) {
      assert.strictEqual((await fetch(`${BASE}${p}`, { method: m, headers: { 'Content-Type': 'application/json' }, body: m === 'PUT' ? '{"mode":"on"}' : undefined })).status, 401, p);
    }
    const reg = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'pickhttp', email: 'pickhttp@example.invalid', password: 'secret123' }) });
    assert.strictEqual(reg.status, 200);
    const player = { Cookie: reg.headers.get('set-cookie').split(';')[0], 'Content-Type': 'application/json' };
    assert.strictEqual((await call('PUT', '/api/admin/pickaxe/settings', { mode: 'testers', testers: 'inconnu' })).status, 400);
    const put = await call('PUT', '/api/admin/pickaxe/settings', { mode: 'testers', testers: 'PICKHTTP', capacity: 1500, regenSeconds: 3, note: 'recette' });
    assert.strictEqual(put.status, 200);
    const sum = await put.json();
    assert.deepStrictEqual(sum.testers.map(x => x.username), ['pickhttp']);
    assert.strictEqual(sum.preview.capacity[1].value, 2250);
    assert.deepStrictEqual(await (await fetch(`${BASE}/api/pickaxe/config`)).json(), { enabled: false }, 'invité : désactivé');
    const conf = await (await call('GET', '/api/pickaxe/config', null, player)).json();
    assert.deepStrictEqual([conf.enabled, conf.capacity, conf.regenSeconds], [true, 1500, 3]);
    const seasonId = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
    let baseRevision = null;
    const send = async pickaxe => {
      const r = await call('POST', '/api/me/save', { data: { coins: 5, gems: 0, lastSaveTime: Date.now(), upgrades: { autodig: 0 }, seasonStats: { seasonId }, pickaxe }, baseRevision }, player);
      const body = await r.json();
      if (r.ok) baseRevision = body.revision;
      return r.status;
    };
    assert.strictEqual(await send({ charges: 1500, fullHits: 0, refilled: 0, capLevel: 0, speedLevel: 0 }), 200);
    assert.strictEqual(await send({ charges: 1500, fullHits: 900, refilled: 0, capLevel: 0, speedLevel: 0 }), 200);
    const adm = await (await call('GET', '/api/admin/pickaxe')).json();
    assert.strictEqual(adm.players[0].username, 'pickhttp');
    assert.ok(adm.anomalies.some(a => a.kind === 'fast_regen'));
    const stored = await (await call('GET', '/api/me/save', null, player)).json();
    assert.strictEqual(stored.save.data.pickaxe.charges, 1500, 'sauvegarde jamais modifiée');
  } finally {
    await new Promise(r => { server.once('exit', r); server.kill('SIGTERM'); });
  }
});

// ── #109 : recharges près du plein, devis = débit, contrôle serveur du prix ─────
test('#109 recharges : capture 7 191 / 7 500 à 416 m → une seule offre « Compléter », 308 coups pour 20 097 pièces', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 1_000_000;
  P.applyConfig(cfg({ capacity: 5000, regenSeconds: 10 }), t0);
  Object.assign(GameState.pickaxe, { capLevel: 1, speedLevel: 1, charges: 7191.4, at: t0, depleted: false });
  GameState.depth = 416;
  GameState.coins = 632_898;
  assert.strictEqual(P.capacity(), 7500);
  assert.strictEqual(P.refillPricePerCharge(), 65.25, '3 pièces × (1 + 5 % × 415 m)');
  const offers = plain(P.refillOffers(t0));
  assert.strictEqual(offers.length, 1, 'les trois formules plafonnées deviennent UNE offre');
  assert.deepStrictEqual([offers[0].fill, offers[0].add, offers[0].cost, offers[0].same], [true, 308, 20097, [10, 25, 50]]);
  assert.strictEqual(offers[0].cost, pk.refillCost(pk.getSettings(), 308, 416), 'même devis que le serveur');
  const o = P.buyRefill(offers[0].pct, t0, offers[0].cost);
  assert.deepStrictEqual([o.add, o.cost], [308, 20097]);
  assert.strictEqual(GameState.coins, 632_898 - 20097, 'débit = devis affiché, ni plus ni moins');
  assert.strictEqual(GameState.pickaxe.charges, 7500, 'réserve pleine, jamais au-delà (fraction en cours offerte)');
  assert.strictEqual(GameState.pickaxe.refilled, 308, 'seules les charges entières sont facturées et comptées');
  assert.strictEqual(P.buyRefill(10, t0 + 5, Infinity), null, 'double toucher / autre onglet : réserve pleine, rien à acheter');
  assert.strictEqual(GameState.coins, 632_898 - 20097);
});

test('#109 recharges : 0 / 50 / 90 / 99 % / plein sur 7 500 et 5 000, quantités distinctes quand la place le permet', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 2_000_000;
  P.applyConfig(cfg({ capacity: 5000, regenSeconds: 10 }), t0);
  GameState.depth = 416;
  GameState.coins = 10_000_000;
  const view = (charges, capLevel = 1) => {
    Object.assign(GameState.pickaxe, { capLevel, charges, at: t0, depleted: false });
    return plain(P.refillOffers(t0)).map(o => [o.pct, o.add, o.cost, o.fill, o.same.join('/')]);
  };
  assert.deepStrictEqual(view(0), [[10, 750, 48938, false, '10'], [25, 1875, 122344, false, '25'], [50, 3750, 244688, false, '50']],
    'réserve vide : 750 / 1 875 / 3 750, trois offres distinctes');
  assert.deepStrictEqual(view(100), [[10, 750, 48938, false, '10'], [25, 1875, 122344, false, '25'], [50, 3750, 244688, false, '50']]);
  assert.deepStrictEqual(view(3750), [[10, 750, 48938, false, '10'], [25, 1875, 122344, false, '25'], [50, 3750, 244688, true, '50']], '50 %');
  assert.deepStrictEqual(view(6750), [[10, 750, 48938, true, '10/25/50']], '90 % : une seule offre');
  assert.deepStrictEqual(view(7425), [[10, 75, 4894, true, '10/25/50']], '99 %');
  assert.deepStrictEqual(view(7500), [[10, 0, 0, true, '10/25/50']], 'pleine : une seule carte « réserve pleine »');
  assert.strictEqual(plain(P.refillOffers(t0))[0].affordable, false);
  assert.deepStrictEqual(view(4000), [[10, 750, 48938, false, '10'], [25, 1875, 122344, false, '25'], [50, 3500, 228375, true, '50']],
    'seule la formule plafonnée devient « Compléter », les autres restent distinctes');
  assert.deepStrictEqual(view(0, 0), [[10, 500, 32625, false, '10'], [25, 1250, 81563, false, '25'], [50, 2500, 163125, false, '50']], 'base 5 000');
  assert.deepStrictEqual(view(4600, 0), [[10, 400, 26100, true, '10/25/50']], 'base 5 000 à 92 %');
  // Prix toujours proportionnel aux charges livrées : jamais plus cher par charge qu'une formule entière
  for (const c of [0, 1234.5, 3750, 6000.9, 7000, 7499.2]) {
    for (const o of plain((view(c), P.refillOffers(t0)))) if (o.add) assert.ok(o.cost <= Math.ceil(o.add * 65.25), `${c} : ${o.pct}`);
  }
});

test('#109 recharges : prix recalculé à l\'achat, jamais au-dessus du devis affiché, régénération déduite', () => {
  const { GameState, PickaxeCharges: P } = loadClient();
  const t0 = 3_000_000;
  P.applyConfig(cfg({ capacity: 5000, regenSeconds: 10 }), t0);
  Object.assign(GameState.pickaxe, { capLevel: 1, speedLevel: 1, charges: 7191, at: t0, depleted: false });
  GameState.depth = 416;
  GameState.coins = 1_000_000;
  const shown = plain(P.refillOffers(t0))[0];
  assert.deepStrictEqual([shown.add, shown.cost], [309, 20163]);
  // 30 s plus tard (recharge 9 s) : 3 charges sont revenues seules → elles ne sont pas facturées
  const o = P.buyRefill(shown.pct, t0 + 30_000, shown.cost);
  assert.deepStrictEqual([o.add, o.cost], [305, Math.ceil(305 * 65.25)]);
  assert.strictEqual(GameState.coins, 1_000_000 - o.cost);
  assert.strictEqual(GameState.pickaxe.charges, 7500);
  // Profondeur gagnée (Auto-Dig) entre l'affichage et le clic : refus, rien n'est débité
  GameState.pickaxe.charges = 0;
  const quote = plain(P.refillOffer(25, t0 + 30_000));
  GameState.depth = 420;
  const before = GameState.coins;
  assert.strictEqual(P.buyRefill(25, t0 + 30_000, quote.cost), null, 'prix monté : achat refusé');
  assert.deepStrictEqual([GameState.coins, GameState.pickaxe.charges, GameState.pickaxe.refilled], [before, 0, 305]);
  assert.ok(P.buyRefill(25, t0 + 30_000, P.refillOffer(25, t0 + 30_000).cost), 'nouveau devis accepté');
  GameState.coins = 5;
  GameState.pickaxe.charges = 0;
  assert.strictEqual(P.buyRefill(10, t0 + 30_000), null, 'pièces insuffisantes');
  assert.strictEqual(GameState.coins, 5);
});

test('#109 serveur : pièces de recharge contrôlées (surfacturation / sous-paiement), colonne ajoutée idempotente', () => {
  pk.init();   // idempotent avec la nouvelle colonne
  const cols = db.getDb().prepare('PRAGMA table_info(pickaxe_charge_state)').all().map(c => c.name);
  assert.ok(cols.includes('refill_coins'));
  const u = newUser();
  pk.saveSettings({ mode: 'testers', testers: String(u) });
  const s = pk.getSettings();
  const t0 = Date.now();
  const cap = pk.capacityAt(s, 1);
  let at = t0;
  const send = (charges, refilled, refillCoins, depth = 416) => pk.observeSave(u,
    { depth, pickaxe: { charges, fullHits: 0, refilled, refillCoins, capLevel: 1, speedLevel: 1 } }, { nowMs: (at += 1000) }).anomalies;
  assert.deepStrictEqual(send(cap - 309, 0, 0), []);
  assert.deepStrictEqual(send(cap, 308, pk.refillCost(s, 308, 416)), [], 'achat au tarif');
  assert.deepStrictEqual(send(cap, 308, pk.refillCost(s, 308, 416)), [], 'rien acheté');
  assert.deepStrictEqual(send(cap, 616, pk.refillCost(s, 308, 416) * 2 + 500), ['refill_overpaid']);
  assert.strictEqual(anomalies(u, 'refill_overpaid').length, 1);
  assert.deepStrictEqual(send(cap, 1616, pk.refillCost(s, 308, 416) * 2 + 500 + 10), ['refill_underpaid']);
  // Ancienne sauvegarde sans compteur de pièces : aucune comparaison
  const v = newUser();
  pk.saveSettings({ mode: 'testers', testers: `${u},${v}` });
  pk.observeSave(v, { depth: 10, pickaxe: { charges: 100, fullHits: 0, refilled: 0, capLevel: 0, speedLevel: 0 } }, { nowMs: t0 });
  assert.deepStrictEqual(pk.observeSave(v, { depth: 10, pickaxe: { charges: 600, fullHits: 0, refilled: 500, refillCoins: 2175, capLevel: 0, speedLevel: 0 } }, { nowMs: t0 + 1000 }).anomalies, []);
  pk.saveSettings({ mode: 'off', testers: '' });
});
