/**
 * Pioche émoussée (#145, retour du propriétaire du 17/12/2026) : « attente 2 h 30 qui semble figée,
 * aucune charge visible toutes les 8 s ». Reproduit le cas réel (réglages de production : base 5 000 /
 * 10 s, seuil 10 %, niveaux capacité 2 et vitesse 2 → 11 250 coups, +1 toutes les 8 s, reprise à 1 125)
 * avec le moteur du navigateur, et vérifie :
 *   - la recharge réelle (premier plan, hors ligne / F5) et la reprise exacte au seuil ;
 *   - les coups émoussés ne consomment aucune charge rechargée ;
 *   - l'état d'affichage (réserve réelle, prochaine charge, temps restant à la seconde) ;
 *   - la sortie de panne par une recharge en pièces ;
 *   - la sauvegarde porte une réserve à jour (plus de faux écart fast_regen côté serveur).
 * Aucun serveur ; base temporaire hors server/data/ pour le contrôle serveur.
 * Lancer : npm test
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-pickaxe-145-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const db = require('../server/db');
const pk = require('../server/pickaxeCharges');

/** Réglages de production au 17/12/2026 (décision finale #71 du 05/12). */
const PROD = { enabled: true, ...pk.DEFAULTS, capacity: 5000, regenSeconds: 10, resumeThreshold: 0.1 };

function loadClient() {
  const store = {};
  const ctx = vm.createContext({ Math, Object, Array, Number, String, JSON, Date, Set,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } } });
  for (const f of ['gameState.js', 'save.js', 'pickaxeCharges.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8'), ctx, { filename: f });
  }
  return vm.runInContext('({ GameState, Save, PickaxeCharges })', ctx);
}

/** Joueur aux niveaux du compte propriétaire, réserve vidée à `t0`. */
function ownerAtZero(t0) {
  const c = loadClient();
  c.GameState.pickaxe.capLevel = 2;
  c.GameState.pickaxe.speedLevel = 2;
  c.PickaxeCharges.applyConfig(PROD, t0);
  c.GameState.pickaxe.charges = 1;
  c.GameState.pickaxe.at = t0;
  const s = c.PickaxeCharges.hit(40, t0);
  assert.strictEqual(s.emptied, true);
  return c;
}

test('#145 : le cas réel — 11 250 coups, +1 / 8 s, reprise à 1 125 → 2 h 30 exactement (règle, pas un bug)', () => {
  const T = Date.UTC(2026, 11, 17, 12);
  const { PickaxeCharges: P } = ownerAtZero(T);
  assert.strictEqual(P.capacity(), 11250);
  assert.strictEqual(P.regenSeconds(), 8);
  assert.strictEqual(P.resumeAt(), 1125);
  assert.strictEqual(P.msUntilResume(T), 9000_000, '1 125 × 8 s = 9 000 s = 2 h 30');
});

test('#145 : en panne, la recharge avance réellement et se voit (réserve, prochaine charge, temps à la seconde)', () => {
  const T = Date.UTC(2026, 11, 17, 12);
  const { GameState, PickaxeCharges: P } = ownerAtZero(T);
  let b = P.bluntStatus(T);
  assert.strictEqual(b.charges, 0);
  assert.strictEqual(b.resumeAt, 1125);
  assert.strictEqual(b.nextMs, 8000);
  assert.strictEqual(b.resumeMs, 9000_000);
  b = P.bluntStatus(T + 3000);
  assert.ok(Math.abs(b.nextMs - 5000) < 1e-6, 'compte à rebours de la prochaine charge');
  assert.ok(Math.abs(b.resumeMs - 8997_000) < 1e-6, 'le temps restant baisse chaque seconde');
  b = P.bluntStatus(T + 8000);
  assert.ok(Math.abs(b.charges - 1) < 1e-9, '+1 charge après 8 s');
  assert.ok(Math.abs(b.progress - 1 / 1125) < 1e-9);
  b = P.bluntStatus(T + 60_000);
  assert.ok(Math.abs(b.charges - 7.5) < 1e-9, '+7,5 charges par minute');
  // 2 h 30 plus tard : puissance normale, plus de panne
  assert.strictEqual(P.bluntStatus(T + 9000_000), null);
  assert.strictEqual(GameState.pickaxe.depleted, false);
  assert.strictEqual(P.isFull(T + 9000_000), true);
  assert.strictEqual(P.msUntilNextCharge(T + 9000_000), 8000);
});

test('#145 : les coups émoussés ne consomment pas les charges rechargées ; reprise exacte au seuil', () => {
  const T = Date.UTC(2026, 11, 17, 12);
  const { GameState, PickaxeCharges: P } = ownerAtZero(T);
  for (let i = 0; i < 500; i++) {
    const s = P.hit(40, T + 60_000 + i * 100);   // 5 clics/s pendant 50 s
    assert.deepStrictEqual([s.damage, s.full], [1, false]);
  }
  P.sync(T + 110_000);
  assert.ok(Math.abs(GameState.pickaxe.charges - 110 / 8) < 1e-9, 'réserve = temps écoulé / 8 s, rien de consommé');
  // Une seconde avant le seuil : toujours émoussée ; au seuil : pleine puissance
  assert.strictEqual(P.hit(40, T + 9000_000 - 1000).damage, 1);
  const s = P.hit(40, T + 9000_000 + 5);   // + 5 ms : arrondi des flottants
  assert.deepStrictEqual([s.damage, s.full], [40, true]);
  assert.ok(Math.abs(GameState.pickaxe.charges - 1124) < 0.01, `le premier coup plein consomme 1 charge : ${GameState.pickaxe.charges}`);
});

test('#145 : hors ligne et F5 — la recharge continue sur l\'horodatage sauvegardé, sans gain ni perte', () => {
  const T = Date.now();   // la sauvegarde recalcule la réserve à l'heure réelle
  const a = ownerAtZero(T);
  const data = JSON.parse(JSON.stringify(a.Save.serialize()));
  const b = loadClient();
  assert.ok(b.Save.loadFromData(data));
  b.PickaxeCharges.applyConfig(PROD, T + 3600_000);   // rechargement de page 1 h plus tard
  const st = b.PickaxeCharges.bluntStatus(T + 3600_000);
  assert.ok(st, 'toujours émoussée après 1 h (450 / 1 125)');
  assert.ok(Math.abs(st.charges - 450) < 0.5, `hors ligne : ${st.charges}`);
  assert.ok(Math.abs(st.resumeMs - 5400_000) < 4000);
});

test('#145 : une recharge en pièces de +10 % fait sortir de la panne immédiatement', () => {
  const T = Date.UTC(2026, 11, 17, 12);
  const { GameState, PickaxeCharges: P } = ownerAtZero(T);
  GameState.depth = 450;
  GameState.addCoins(1_000_000);
  const o = P.buyRefill(10, T + 1000);
  assert.ok(o, 'achat accepté');
  assert.strictEqual(o.add, 1125);
  assert.strictEqual(GameState.pickaxe.depleted, false);
  assert.strictEqual(P.bluntStatus(T + 1000), null);
  assert.strictEqual(P.hit(40, T + 1000).damage, 40);
});

test('#145 : la sauvegarde porte la réserve à jour (onglet en arrière-plan) → plus de faux fast_regen', () => {
  db.initDb();
  pk.init();
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('pk145', 'x').lastInsertRowid;
  const c = loadClient();
  c.GameState.pickaxe.capLevel = 2;
  c.GameState.pickaxe.speedLevel = 2;
  const now = Date.now();
  c.PickaxeCharges.applyConfig(PROD, now - 120_000);
  c.GameState.pickaxe.charges = 4000;
  c.GameState.pickaxe.at = now - 120_000;   // dernier rafraîchissement il y a 2 min (minuteries ralenties)
  const first = JSON.parse(JSON.stringify(c.Save.serialize()));
  assert.ok(first.pickaxe.at >= now, 'horodatage de la réserve = instant de la sauvegarde');
  assert.ok(Math.abs(first.pickaxe.charges - 4015) < 0.1, `recharge des 2 min incluse : ${first.pickaxe.charges}`);
  pk.observeSave(uid, first, { revision: 1, nowMs: now });
  // Sauvegarde suivante 60 s plus tard (temps serveur) : +7,5 charges, aucun écart
  const r = pk.observeSave(uid, { ...first, pickaxe: { ...first.pickaxe, charges: first.pickaxe.charges + 7.5 } }, { revision: 2, nowMs: now + 60_000 });
  assert.deepStrictEqual(r.anomalies, []);
});
