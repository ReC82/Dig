/**
 * Pioche émoussée — option (b) validée par le propriétaire le 17/12/2026 (#145) : seuil de reprise 0 =
 * puissance normale dès 1 charge disponible. Moteur du navigateur avec les réglages de production
 * (base 5 000 / 10 s) et le compte du propriétaire (niveaux 2/2 → 11 250 coups, +1 / 8 s). Vérifie :
 *   - zéro / 1 charge : panne de 8 s au plus, reprise exacte à 1 charge, coups émoussés sans consommation ;
 *   - une panne en cours avec l'ancien seuil (10 %) se termine dès la nouvelle configuration, sans charge offerte ;
 *   - hors ligne / F5 ; recharges en pièces ; Auto-Dig jamais concerné ;
 *   - anti-bot : le débit de coups pleins reste borné par la recharge, contrôle serveur full_hits inchangé ;
 *   - #129 : la simulation des souvenirs (chargeSession) suit la même règle.
 * Aucun serveur ; base temporaire hors server/data/.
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
const dir = makeTmpDir('dig-pickaxe-145b-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const db = require('../server/db');
const pk = require('../server/pickaxeCharges');

const PROD = { enabled: true, ...pk.DEFAULTS, capacity: 5000, regenSeconds: 10, resumeThreshold: 0 };
const OLD = { ...PROD, resumeThreshold: 0.1 };

function loadClient() {
  const store = {};
  const ctx = vm.createContext({ Math, Object, Array, Number, String, JSON, Date, Set,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } } });
  for (const f of ['gameState.js', 'save.js', 'pickaxeCharges.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8'), ctx, { filename: f });
  }
  return vm.runInContext('({ GameState, Save, PickaxeCharges })', ctx);
}

function owner(config, t0, charges = 1) {
  const c = loadClient();
  c.GameState.pickaxe.capLevel = 2;
  c.GameState.pickaxe.speedLevel = 2;
  c.PickaxeCharges.applyConfig(config, t0);
  c.GameState.pickaxe.charges = charges;
  c.GameState.pickaxe.at = t0;
  return c;
}

test('#145 (b) : la décision du propriétaire est bien « seuil 0 » et le panel l\'accepte', () => {
  const d = pk.OWNER_DECISIONS.find(x => x.id === 'issue145-resume-threshold-0-2026-12-17');
  assert.deepStrictEqual([d.expected, d.patch], [{ resumeThreshold: 0.1 }, { resumeThreshold: 0 }]);
  assert.strictEqual(pk.validate({ ...pk.DEFAULTS, resumeThreshold: 0 }).resumeThreshold, 0);
  assert.strictEqual(pk.validate({ ...pk.DEFAULTS, resumeThreshold: '0' }).resumeThreshold, 0, 'saisie panel « 0 »');
});

test('#145 (b) : 1 charge → coup plein ; 0 charge → émoussée au plus 8 s, reprise exacte à 1 charge', () => {
  const T = Date.UTC(2026, 11, 18, 12);
  const { GameState, PickaxeCharges: P } = owner(PROD, T, 1);
  assert.strictEqual(P.resumeAt(), 1, 'seuil 0 → 1 charge (jamais 0 : il faut une charge pour frapper)');
  assert.strictEqual(P.capacity(), 11250);
  assert.strictEqual(P.regenSeconds(), 8);
  const s = P.hit(40, T);
  assert.deepStrictEqual([s.damage, s.full, s.emptied], [40, true, true]);
  const st = P.bluntStatus(T);
  assert.deepStrictEqual([st.resumeAt, st.charges], [1, 0]);
  assert.strictEqual(st.resumeMs, 8000, 'puissance normale dans 8 s (et non 2 h 30)');
  // Coups émoussés pendant l'attente : 1 dégât, rien consommé
  for (let i = 1; i <= 7; i++) assert.deepStrictEqual([P.hit(40, T + i * 1000).damage, P.hit(40, T + i * 1000).full], [1, false]);
  assert.ok(Math.abs(GameState.pickaxe.charges - 7 / 8) < 1e-9);
  assert.strictEqual(P.isFull(T + 7999), false);
  assert.strictEqual(P.isFull(T + 8000), true, 'reprise exacte à 1 charge');
  assert.strictEqual(P.bluntStatus(T + 8000), null);
  assert.deepStrictEqual([P.hit(40, T + 8000).damage, GameState.pickaxe.depleted], [40, true], '1 coup plein puis nouvelle courte panne');
  assert.strictEqual(P.msUntilResume(T + 8000), 8000);
  // Réserve partiellement rechargée (pas de panne en cours) : chaque charge entière = 1 coup plein
  GameState.pickaxe.charges = 3.5; GameState.pickaxe.depleted = false; GameState.pickaxe.at = T + 9000;
  const dmg = [1, 2, 3, 4].map(() => P.hit(40, T + 9000).damage);
  assert.deepStrictEqual(dmg, [40, 40, 40, 1], '3 coups pleins (3,5 → 0,5), puis émoussée');
});

test('#145 (b) : une panne en cours avec l\'ancien seuil 10 % finit dès la nouvelle configuration, sans charge offerte', () => {
  const T = Date.now() - 600 * 8000 - 5000;   // la sauvegarde recalcule la réserve à l'heure réelle
  const c = owner(OLD, T, 1);
  c.PickaxeCharges.hit(40, T);
  c.PickaxeCharges.sync(T + 600 * 8000);   // 600 charges rechargées, seuil 1 125 pas atteint
  assert.ok(c.PickaxeCharges.bluntStatus(T + 600 * 8000), 'toujours émoussée avec 10 %');
  const data = JSON.parse(JSON.stringify(c.Save.serialize()));
  const b = loadClient();
  assert.ok(b.Save.loadFromData(data));
  const L = Date.now();
  b.PickaxeCharges.applyConfig(PROD, L);
  b.PickaxeCharges.sync(L);
  const charges = b.GameState.pickaxe.charges;
  const expected = data.pickaxe.charges + Math.max(0, L - data.pickaxe.at) / 8000;
  assert.ok(Math.abs(charges - expected) < 1e-6, 'réserve = sauvegarde + recharge normale, rien d\'offert');
  assert.ok(charges > 590 && charges < 1125, `réserve ${charges}`);
  assert.strictEqual(b.PickaxeCharges.bluntStatus(L), null, 'puissance normale tout de suite');
  assert.ok(Math.abs(b.GameState.pickaxe.charges - charges) < 1e-9, 'aucune charge ajoutée');
  assert.strictEqual(b.PickaxeCharges.hit(40, L).damage, 40);
});

test('#145 (b) : hors ligne / F5 — une pioche sauvegardée émoussée revient pleine après 8 s d\'absence', () => {
  const T = Date.now();
  const a = owner(PROD, T, 1);
  a.PickaxeCharges.hit(40, T);
  const data = JSON.parse(JSON.stringify(a.Save.serialize()));
  assert.strictEqual(data.pickaxe.depleted, true);
  const b = loadClient();
  assert.ok(b.Save.loadFromData(data));
  b.PickaxeCharges.applyConfig(PROD, T + 5000);
  assert.ok(b.PickaxeCharges.bluntStatus(T + 5000), 'encore 3 s après 5 s d\'absence');
  assert.strictEqual(b.PickaxeCharges.isFull(T + 3600_000), true);
  assert.ok(Math.abs(b.GameState.pickaxe.charges - 450) < 0.5, `1 h hors ligne : +450 (${b.GameState.pickaxe.charges})`);
});

test('#145 (b) : recharges en pièces inchangées (prix, quantités) et sortie de panne immédiate', () => {
  const T = Date.UTC(2026, 11, 18, 12);
  const n = owner(PROD, T, 0), o = owner(OLD, T, 0);
  for (const c of [n, o]) { c.GameState.depth = 450; c.GameState.pickaxe.depleted = true; }
  for (const pct of [10, 25, 50]) {
    const a = n.PickaxeCharges.refillOffer(pct, T), b = o.PickaxeCharges.refillOffer(pct, T);
    assert.deepStrictEqual([a.add, a.cost], [b.add, b.cost], `+${pct} % : même offre qu'avec 10 %`);
  }
  n.GameState.addCoins(1_000_000);
  assert.ok(n.PickaxeCharges.buyRefill(10, T + 1000));
  assert.strictEqual(n.PickaxeCharges.bluntStatus(T + 1000), null);
  assert.strictEqual(n.PickaxeCharges.hit(40, T + 1000).damage, 40);
});

test('#145 (b) : l\'Auto-Dig ne touche jamais la réserve (seul le coup manuel appelle PickaxeCharges.hit)', () => {
  const calls = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'public/js')).filter(x => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8');
    const code = src.split('\n').filter(l => !/^\s*(\*|\/\/)/.test(l)).join('\n');   // hors commentaires
    if (/PickaxeCharges\.hit\(/.test(code)) calls.push(f);
  }
  assert.deepStrictEqual(calls, ['main.js']);
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const hits = [...main.matchAll(/^(?!\s*(\*|\/\/)).*PickaxeCharges\.hit\(/gm)];
  assert.strictEqual(hits.length, 1, 'un seul appel, dans onBlockHit (coup manuel)');
});

test('#145 (b) anti-bot : coups pleins d\'un bot à 8 clics/s bornés par la recharge (1 / 8 s), comme avec 10 %', () => {
  const T = Date.UTC(2026, 11, 18, 0);
  const run = cfg => {
    const { PickaxeCharges: P } = owner(cfg, T, 0);
    let full = 0;
    for (let ms = 0; ms < 8 * 3600_000; ms += 125) if (P.hit(40, T + ms).full) full++;
    return full;
  };
  const zero = run(PROD), old = run(OLD);
  const bound = 8 * 3600 / 8;   // 3 600 coups pleins en 8 h de recharge
  assert.ok(zero <= bound + 1 && zero >= bound - 1, `seuil 0 : ${zero}`);
  assert.ok(old <= bound + 1, `seuil 10 % : ${old}`);
  assert.ok(zero - old <= 1125, 'écart au plus d\'un seuil (le bot obtient les mêmes coups, simplement étalés)');
  assert.ok(zero / (8 * 3600 * 8) < 0.02, 'moins de 2 % des clics du bot à pleine puissance');
});

test('#145 (b) anti-bot serveur : full_hits au-delà de la recharge toujours signalé, recharge normale jamais', () => {
  db.initDb();
  pk.init();
  pk.saveSettings({ mode: 'on', capacity: 5000, regenSeconds: 10, resumeThreshold: 0 });
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('pk145b', 'x').lastInsertRowid;
  const now = Date.parse('2026-12-18T12:00:00Z');
  const base = { charges: 0, fullHits: 1000, refilled: 0, capLevel: 2, speedLevel: 2 };
  pk.observeSave(uid, { pickaxe: base }, { revision: 1, nowMs: now });
  // 10 min à réserve vide : 75 charges rechargées, 75 coups pleins (1 toutes les 8 s) → aucun écart
  assert.deepStrictEqual(pk.observeSave(uid, { pickaxe: { ...base, fullHits: 1075 } }, { revision: 2, nowMs: now + 600_000 }).anomalies, []);
  // 10 min de plus : 400 coups pleins déclarés pour 75 charges → écart journalisé (sauvegarde intacte)
  assert.ok(pk.observeSave(uid, { pickaxe: { ...base, fullHits: 1475 } }, { revision: 3, nowMs: now + 1_200_000 }).anomalies.includes('full_hits'));
});

test('#145 (b) / #129 : la simulation des souvenirs (pioche économe) suit le même seuil', () => {
  const { chargeSession } = require('../server/souvenirEffects');
  const a = chargeSession({ capacity: 5000, regenSeconds: 10, resume: 0, cps: 8, minutes: 600 });
  const b = chargeSession({ capacity: 5000, regenSeconds: 10, resume: 0.1, cps: 8, minutes: 600 });
  assert.ok(a.fullPct0 >= b.fullPct0, `jamais moins de coups pleins avec le seuil 0 (${a.fullPct0} / ${b.fullPct0})`);
  assert.ok(a.fullPct0 - b.fullPct0 < 0.5, `écart minime pour un bot à 8 clics/s pendant 10 h (${a.fullPct0} % contre ${b.fullPct0} %)`);
});

test('#145 (b) : client, HUD, boutique et simulation lisent le même seuil (max(1, ⌈seuil × capacité⌉))', () => {
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(src('public/js/pickaxeCharges.js'), /Math\.max\(1, Math\.ceil\(\(this\.config\?\.resumeThreshold \?\? 0\) \* this\.capacity\(\)\)\)/);
  assert.match(src('public/js/hudSheets.js'), /resumeAt: PickaxeCharges\.resumeAt\(\)/);
  // Boutique (#208) : temps avant la puissance normale, calculé par le client sur ce même seuil
  assert.match(src('public/js/main.js'), /shop_line_blunt', \{ time: _fmtExact\(Math\.ceil\(PickaxeCharges\.msUntilResume\(\) \/ 1000\)\)/);
  assert.match(src('public/js/pickaxeCharges.js'), /\(this\.resumeAt\(\) - p\.charges\) \* this\.regenSeconds\(\) \* 1000/);
  assert.match(src('server/souvenirEffects.js'), /Math\.max\(1, Math\.ceil\(resume \* capacity\)\)/);
  // Annonces : panne au plus 1 fois / 10 min, retour seulement après ≥ 1 min de panne (pas de toasts toutes les 8 s)
  const main = src('public/js/main.js');
  assert.match(main, /PICK_EMPTIED_TOAST_COOLDOWN_MS = 10 \* 60_000/);
  assert.match(main, /Date\.now\(\) - _pickBluntSince >= PICK_RESUMED_TOAST_MIN_MS/);
  const i18n = src('public/js/i18n.js');
  assert.strictEqual((i18n.match(/emptied_toast_next: /g) || []).length, 4, 'FR/EN/NL/ES');
});
