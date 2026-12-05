/**
 * #81 — demandes du propriétaire du 05/12/2026 (issuecomment-7437680359, -7437708323, -7439652608).
 *
 * Vérifie :
 *   1. pioche économe (`charge_save_pct`) : modèle partagé déterministe (2 % = 1 coup sur 50), textes
 *      FR/EN/NL/ES, plafond 3 % ; moteur du jeu (PickaxeCharges.hit) : coup gratuit sans charge, compteur
 *      `saved` et report sauvegardés (F5) ; rien si la pioche est émoussée ou inactive ;
 *   2. contrôle serveur (#71) : coups gratuits légitimes jamais signalés, excès au-delà du plafond signalé ;
 *   3. barème v2 : second effet AJOUTÉ aux rares/épiques/légendaires, effets v1 intacts, idempotent,
 *      un par TYPE (doubles sans effet), décrit dans la fiche et la fenêtre de découverte ;
 *   4. simulation de séance : avantage au plafond ≤ 2 % de dégâts manuels ;
 *   5. affichage : valeurs exactes par défaut (≤ 2 décimales), arrondi sur choix du joueur ; pièces des
 *      souvenirs : report sauvegardé, étiquette ✨ unique, jamais « +0,00 ».
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-se-v2-81-'));
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');
const drafts       = require('../server/microBonusDrafts');
const se           = require('../server/souvenirEffects');
const pk           = require('../server/pickaxeCharges');
const MicroBonus   = require('../public/js/microBonus');

const NOV = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/events/novembre-histoire-2026.json'), 'utf8'));
const conn = () => db.getDb();
const plain = o => JSON.parse(JSON.stringify(o));

function loadClient() {
  const store = {};
  const ctx = vm.createContext({ Math, Object, Array, Number, String, JSON, Date, Set, MicroBonus,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } });
  for (const f of ['gameState.js', 'save.js', 'pickaxeCharges.js', 'numFmt.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8'), ctx, { filename: f });
  }
  return { ...vm.runInContext('({ GameState, Save, PickaxeCharges, NumFmt })', ctx), store };
}

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  ev.init();
  drafts.init();
  pk.init();
  pk.init();   // colonne `saved` ajoutée une seule fois
  se.init();
  ev.createEvent(NOV);
  conn().prepare("UPDATE monthly_events SET audience = 'public' WHERE id = ?").run(NOV.id);
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('modèle : pioche économe déterministe, bornée, plafonnée à 3 %, textes 4 langues', () => {
  const e = MicroBonus.normalize({ kind: 'charge_save_pct', value: 2 });
  assert.deepStrictEqual(e, { kind: 'charge_save_pct', value: 2, target: { type: 'all' }, schedule: {} });
  assert.throws(() => MicroBonus.normalize({ kind: 'charge_save_pct', value: 0.05 }), /0.1 à 5 % de charges/);
  assert.throws(() => MicroBonus.normalize({ kind: 'charge_save_pct', value: 6 }), /0.1 à 5 % de charges/);
  // 2 % = exactement 1 coup gratuit sur 50 (jamais de hasard), report conservé entre deux appels
  let carry = 0, free = 0;
  for (let i = 0; i < 1000; i++) { const r = MicroBonus.chargeSaveStep(carry, 2); carry = r.carry; if (r.free) free++; }
  assert.strictEqual(free, 20);
  assert.deepStrictEqual(MicroBonus.chargeSaveStep(0.4, 0), { free: false, carry: 0.4 });
  assert.deepStrictEqual(MicroBonus.chargeSaveStep(5, 1), { free: false, carry: 0.01 }, 'report invalide → 0');
  // cumul plafonné : 2 + 1 + 1 = 4 → 3
  const list = [e, MicroBonus.normalize({ kind: 'charge_save_pct', value: 1 }), MicroBonus.normalize({ kind: 'charge_save_pct', value: 1 }),
    MicroBonus.normalize({ kind: 'coins_pct', value: 1 })];
  assert.strictEqual(MicroBonus.chargeSavePct(list, { cap: MicroBonus.SOUVENIR_CAPS.chargeSavePct }), 3);
  assert.strictEqual(MicroBonus.total(list, { kind: 'damage_flat' }), 0, 'n\'ajoute jamais de dégâts');
  assert.strictEqual(MicroBonus.coinsPct(list, {}), 1);
  // textes, et second effet décrit avec le principal
  assert.strictEqual(MicroBonus.describe(e, 'fr'), 'Pioche économe : 2 % des coups à pleine puissance sans consommer de charge');
  assert.strictEqual(MicroBonus.describe(e, 'en'), 'Thrifty pickaxe: 2% of full-power hits use no charge');
  assert.match(MicroBonus.describe(e, 'nl'), /^Zuinig houweel: 2% /);
  assert.match(MicroBonus.describe(e, 'es'), /^Pico ahorrador: el 2 % /);
  const both = { kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: {}, extras: [{ kind: 'charge_save_pct', value: 2, target: { type: 'all' }, schedule: {} }] };
  assert.strictEqual(MicroBonus.describe(both, 'fr'), '+0,02 dégât par coup sur tous les blocs + Pioche économe : 2 % des coups à pleine puissance sans consommer de charge');
  // état de CHAQUE effet : le second effet permanent n'hérite jamais du calendrier du principal
  const monday = { ...both, schedule: { weekdays: [1] } };
  assert.strictEqual(MicroBonus.describeWithState(monday, 'fr', Date.parse('2026-12-08T11:00:00Z')),
    '+0,02 dégât par coup sur tous les blocs — les lundis (Inactif — actif les lundis) + Pioche économe : 2 % des coups à pleine puissance sans consommer de charge (Actif actuellement)');
});

test('jeu : coup gratuit sans charge, compteur et report sauvegardés, rien si émoussée ou inactive', () => {
  const { GameState, Save, PickaxeCharges: P } = loadClient();
  const t0 = Date.parse('2026-12-05T12:00:00Z');
  // inactive : jeu inchangé
  assert.deepStrictEqual(plain(P.hit(3, t0, 3)), { damage: 3, full: true, emptied: false, saved: false });
  P.applyConfig({ enabled: true, ...pk.DEFAULTS, capacity: 10000, regenSeconds: 2 }, t0);
  let saved = 0;
  for (let i = 0; i < 100; i++) if (P.hit(3, t0, 2).saved) saved++;
  assert.strictEqual(saved, 2, '2 % de 100 coups');
  assert.strictEqual(GameState.pickaxe.charges, 10000 - 98);
  assert.strictEqual(GameState.pickaxe.fullHits, 100);
  assert.strictEqual(GameState.pickaxe.saved, 2);
  // F5 : la sauvegarde rend le report et le compteur exacts
  for (let i = 0; i < 30; i++) P.hit(3, t0, 2);   // report 0,6
  const data = JSON.parse(JSON.stringify(Save.serialize(t0)));
  assert.ok(Math.abs(data.pickaxe.saveCarry - 0.6) < 1e-9);
  const again = Save.pickaxeFrom(data.pickaxe);
  assert.strictEqual(again.saved, 2);
  assert.ok(Math.abs(again.saveCarry - 0.6) < 1e-9);
  assert.strictEqual(Save.pickaxeFrom({ saveCarry: 7 }).saveCarry, 0, 'report hors [0, 1) ignoré');
  // émoussée : 1 dégât, aucun coup gratuit, aucun compteur
  GameState.pickaxe.charges = 0.5;
  GameState.pickaxe.depleted = true;
  const before = GameState.pickaxe.saved;
  for (let i = 0; i < 100; i++) assert.deepStrictEqual(plain(P.hit(3, t0, 3)), { damage: 1, full: false, emptied: false, saved: false });
  assert.strictEqual(GameState.pickaxe.saved, before);
});

test('serveur : coups gratuits légitimes jamais signalés, excès au-delà du plafond signalé', () => {
  pk.saveSettings({ mode: 'on', capacity: 10000, regenSeconds: 2 });
  const u = conn().prepare("INSERT INTO users (username, password_hash) VALUES ('v2_81', 'x')").run().lastInsertRowid;
  const now = Date.parse('2026-12-05T12:00:00Z');
  const obs = (p, dt) => pk.observeSave(u, { pickaxe: { capLevel: 0, speedLevel: 0, refilled: 0, ...p } }, { nowMs: now + dt }).anomalies;
  assert.deepStrictEqual(obs({ charges: 10000, fullHits: 0, saved: 0 }, 0), []);
  // 3 000 coups en 10 s, dont 90 gratuits (3 %) : 2 910 charges consommées, 5 rechargées
  assert.deepStrictEqual(obs({ charges: 10000 - 2910 + 5, fullHits: 3000, saved: 90 }, 10_000), []);
  // sans compter les gratuits, le même état aurait été signalé (réserve plus haute que possible)
  // 1 000 coups annoncés avec 200 gratuits (20 %) : excès signalé
  assert.deepStrictEqual(obs({ charges: 7095 - 800 + 5, fullHits: 4000, saved: 290 }, 20_000).sort(), ['charge_save', 'fast_regen']);
  const a = conn().prepare("SELECT amount FROM pickaxe_charge_anomalies WHERE user_id = ? AND kind = 'charge_save'").get(u);
  assert.strictEqual(a.amount, 200 - 31);
  assert.strictEqual(conn().prepare('SELECT saved FROM pickaxe_charge_state WHERE user_id = ?').get(u).saved, 290);
  pk.saveSettings({ mode: 'off', capacity: 1500, regenSeconds: 3 });
});

test('barème v2 : second effet des rares et plus, v1 intact, idempotent, un par TYPE, fiche et découverte', () => {
  const v1Count = NOV.items.length;
  const rarePlus = NOV.items.filter(i => ['rare', 'epique', 'legendaire'].includes(i.rarity));
  assert.ok(rarePlus.length > 0);
  assert.strictEqual(se.sync(), v1Count + rarePlus.length);
  assert.strictEqual(se.sync(), 0);
  const v1 = conn().prepare('SELECT event_id, item_id, effect, version FROM souvenir_effects ORDER BY item_id').all();
  assert.ok(v1.every(r => r.version === se.VERSION));
  const map = se.effectMap();
  for (const it of NOV.items) {
    const e = map.get(`${NOV.id}/${it.id}`);
    const x = se.BAREME_V2_EXTRAS[it.rarity];
    if (!x) { assert.ok(!e.extras, it.id); continue; }
    assert.deepStrictEqual(e.extras, [MicroBonus.normalize(x[0])], it.id);
    assert.ok(e.extras[0].value <= MicroBonus.SOUVENIR_CAPS.chargeSavePct);
  }
  // rareté croissante, jamais 10× : rare < épique < légendaire ≤ plafond
  const v = ['rare', 'epique', 'legendaire'].map(r => se.BAREME_V2_EXTRAS[r][0].value);
  assert.ok(v[0] < v[1] && v[1] < v[2] && v[2] <= MicroBonus.SOUVENIR_CAPS.chargeSavePct, String(v));
  // Rejouer sync après ajout d'un objet rare : rien d'existant ne bouge
  const snap = JSON.stringify([...se.effectMap().entries()]);
  conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct) VALUES (?, 'zz_rare_v2', 99, '🆕', '{"fr":"Nouveau"}', '{"fr":"x"}', 'rare', 0.1)`).run(NOV.id);
  assert.strictEqual(se.sync(), 2);
  const after = se.effectMap();
  for (const [k, val] of JSON.parse(snap)) assert.deepStrictEqual(after.get(k), val, k);
  // Joueur : un rare possédé ×3 → son effet principal + la pioche économe, une seule fois
  const it = rarePlus[0];
  const uid = 5151;
  conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)').run(uid, NOV.id, it.id, '2026-11-05T10:00:00Z');
  const ins = conn().prepare(`INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since)
    VALUES (?, ?, ?, 'duplicate', ?, ?, '2026-11-06T10:00:00Z', '2026-11-06T10:00:00Z')`);
  for (let k = 0; k < 2; k++) ins.run(NOV.id, it.id, uid, `v2-${k}`, uid);
  const mine = se.forPlayer(uid);
  assert.strictEqual(mine.versionV2, se.VERSION_V2);
  assert.deepStrictEqual(mine.bonuses.map(b => b.kind).sort(), [map.get(`${NOV.id}/${it.id}`).kind, 'charge_save_pct'].sort());
  assert.ok(mine.bonuses.every(b => b.source.itemId === it.id && !b.extras));
  // Fiche (effectForItem) et fenêtre de découverte : principal + second effet
  assert.deepStrictEqual(se.effectForItem(NOV.id, it.id).extras, map.get(`${NOV.id}/${it.id}`).extras);
  const idx = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf8');
  assert.match(idx, /if \(!byKey\.has\(k\)\) byKey\.set\(k, e\); else \(byKey\.get\(k\)\.extras \?\?= \[\]\)\.push\(e\);/);
  assert.match(fs.readFileSync(path.join(ROOT, 'server/monthlyEvents.js'), 'utf8'), /e\.extras\?\.length \? \{ extras: e\.extras \}/);
  // Arrêt d'urgence : tout s'arrête, second effet compris
  se.setMode('off', { actor: 'test' });
  assert.deepStrictEqual(se.forPlayer(uid).bonuses, []);
  se.setMode('on', { actor: 'test' });
  // Journal : attribution v2 tracée
  assert.ok(conn().prepare("SELECT 1 FROM souvenir_effect_log WHERE action = 'sync_v2'").get());
  // Admin : barème v2 et tableau de séances
  const view = se.adminView();
  assert.strictEqual(view.versionV2, se.VERSION_V2);
  assert.strictEqual(view.chargeSave.rows.length, 3);
});

test('simulation : pioche économe au plafond ≤ 2 % de dégâts manuels en plus, rien pour un joueur calme', () => {
  for (const s of [{ cps: 2, minutes: 30 }, { cps: 5, minutes: 60 }, { cps: 8, minutes: 120 }, { cps: 10, minutes: 240 }]) {
    const r = se.chargeSession({ ...s, savePct: 3 });
    assert.ok(r.moreDamagePct <= 2, JSON.stringify(r));
    assert.ok(r.moreDamagePct >= 0);
  }
  assert.strictEqual(se.chargeSession({ cps: 2, minutes: 30, savePct: 3 }).moreDamagePct, 0, 'réserve jamais vide : aucun avantage');
  assert.strictEqual(se.chargeSession({ savePct: 50 }).moreDamagePct, se.chargeSession({ savePct: 3 }).moreDamagePct, 'plafond appliqué');
});

test('affichage : exact par défaut (≤ 2 décimales), arrondi sur choix ; pièces des souvenirs : report sauvegardé, ✨ unique', () => {
  const { NumFmt, GameState, Save, store } = loadClient();
  assert.strictEqual(NumFmt.isPrecise(), true, 'valeurs exactes par défaut (05/12)');
  assert.strictEqual(NumFmt.damage(3.02, NumFmt.isPrecise()), '3,02');   // contexte sans I18n : langue 'fr'
  assert.strictEqual(NumFmt.exact(10.05, 'fr'), '10,05');
  assert.strictEqual(NumFmt.exact(10.5, 'fr'), '10,5');
  assert.strictEqual(NumFmt.exact(10, 'fr'), '10');
  assert.strictEqual(NumFmt.exact(1.23456, 'fr'), '1,23');
  NumFmt.setPrecise(false);
  assert.strictEqual(store['dig.precise'], '0');
  assert.strictEqual(NumFmt.isPrecise(), false);
  assert.strictEqual(NumFmt.damage(3.02, false), '3');
  NumFmt.setPrecise(true);
  assert.strictEqual(NumFmt.isPrecise(), true);
  // report des pièces sauvegardé et relu (F5, autre appareil)
  GameState.microCarry.coins = 0.42;
  const data = JSON.parse(JSON.stringify(Save.serialize(Date.now())));
  assert.deepStrictEqual(data.microCarry, { coins: 0.42 });
  // étiquette ✨ : code réel extrait de main.js
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('async function _loadSouvenirBonuses'), main.indexOf('async function _loadPendingDiscoveries'));
  const floats = [];
  const tr = (k, p) => `${k}:${JSON.stringify(p)}`;
  let clock = 10_000;
  const c = { MicroBonus, Math, Number, NumFmt: { exact: v => String(Math.round(v * 100) / 100).replace('.', ',') }, t: tr,
    performance: { now: () => clock }, spawnFloatText: (txt, cls) => floats.push([txt, cls]), document: { hidden: true },
    GameState: { eventBonuses: [{ kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {} }], eventBonusCaps: { coinsPct: 2 }, getCoinBoostMultiplier: () => 1, microCarry: { coins: 0.9 } },
    Upgrades: { getRewardMultiplier: () => 1 } };
  vm.createContext(c);
  vm.runInContext(`${fn.replace(/^if \(typeof setInterval.*$/m, '')}\nthis.coins = _souvenirCoins; this.float = _souvenirCoinFloat;`, c);
  // base 10, +0,5 % = +0,05 : réserve 0,95, rien crédité
  let sc = c.coins(10, { id: 'pierre', category: 'pierre' });
  assert.deepStrictEqual({ whole: sc.whole, part: +sc.part.toFixed(4), carry: +sc.carry.toFixed(4) }, { whole: 0, part: 0.05, carry: 0.95 });
  c.float(sc, 0, 0);
  assert.deepStrictEqual(floats.pop(), ['notif.souvenir_coin_acc:{"part":"0,05","carry":"0,95"}', 'coin coin-souvenir']);
  // le bloc suivant franchit 1 : une pièce créditée, réserve 0
  clock += 1000;
  sc = c.coins(10, { id: 'pierre', category: 'pierre' });
  assert.strictEqual(sc.whole, 1);
  c.float(sc, 0, 0);
  assert.deepStrictEqual(floats.pop(), ['notif.souvenir_coin_credit:{"part":"0,05","n":1}', 'coin coin-souvenir']);
  // gain minuscule : jamais « +0,00 »
  clock += 1000;
  sc = c.coins(1, { id: 'terre', category: 'terre' });   // 0,005
  c.GameState.eventBonuses = [{ kind: 'coins_pct', value: 0.1, target: { type: 'all' }, schedule: {} }];
  sc = c.coins(1, { id: 'terre', category: 'terre' });   // 0,001
  c.float(sc, 0, 0);
  assert.match(floats.pop()[0], /^notif\.souvenir_coin_acc:\{"part":"notif\.souvenir_lt:/);
  // pression de clics : pas de seconde étiquette dans les 400 ms (sauf pièce créditée)
  const n = floats.length;
  c.float(c.coins(10, { id: 'pierre', category: 'pierre' }), 0, 0);
  assert.strictEqual(floats.length, n, 'pas d\'empilement');
  // une seule étiquette ✨ par bloc, ajoutée à côté du « +N 💰 » (qui inclut les pièces créditées)
  assert.match(main, /spawnFloatText\(t\('notif\.coin_float', \{ amount: reward \}\), 'coin', cx \+ 14, cy - 24\);\n\s+_souvenirCoinFloat\(sc, cx, cy\);/);
});
