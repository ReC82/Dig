/**
 * Auto-Dig « barème D » (#129, GO du propriétaire du 21/12/2026) :
 * - décision appliquée UNE fois, pas avant le 28/12 00:00 UTC (reset de saison du lundi 28/12), nouvelle version
 *   du barème (#69) avec 3/5/8/12 💎 OU 100 k/300 k/800 k/2 M 🪙 ; jamais rejouée ; écartée si le panel a déjà changé
 *   les prix en gemmes ; brouillon du panel conservé ;
 * - validation du prix alternatif (`coinAlt`) : longueur, bornes, seulement sur un niveau en gemmes ;
 * - confirmation serveur d'un achat payé en pièces (prix périmé refusé) ;
 * - registre de gemmes (#49) : un niveau payé en pièces n'est pas débité en gemmes ;
 * - client : deux façons de payer, pièces débitées et niveau marqué, gemmes intactes ; ancien barème inchangé.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-autodig-d-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const catalog      = require('../server/upgradeCatalog');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const gems         = require('../server/gemLedger');

const AT = Date.parse('2026-12-28T00:00:00Z');
const D = catalog.OWNER_DECISIONS.find(d => d.id === 'issue129-autodig-bareme-d');
const autodig = () => catalog.getPublished().upgrades.find(u => u.id === 'autodig');
const decision = id => db.getDb().prepare('SELECT * FROM admin_config_decisions WHERE id = ?').get(id);

test.before(() => {
  db.initDb();
  catalog.init();
  blockCatalog.init();
  badges.init();
  gems.init();
});
test.after(() => { try { db.getDb().close(); } catch (_) { /* fermée */ } });

test('décision du propriétaire : valeurs exactes du GO et date du reset du 28/12', () => {
  assert.ok(D);
  assert.strictEqual(D.at, '2026-12-28T00:00:00Z');   // reset de saison du lundi 28/12 (rotation à 00:00 UTC)
  assert.deepStrictEqual(D.gems, [0, 0, 3, 5, 8, 12]);
  assert.deepStrictEqual(D.coinAlt, [0, 0, 100_000, 300_000, 800_000, 2_000_000]);
  // Le barème d'origine (v1) est celui du jeu : c'est ce que la décision attend avant d'agir
  assert.deepStrictEqual(catalog.originUpgrades().find(u => u.id === 'autodig').gems, D.expectGems);
});

test('prix alternatif en pièces : validation', () => {
  const base = JSON.parse(JSON.stringify(autodig()));
  const ok = catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, 10, 20, 30, 40] });
  assert.deepStrictEqual(ok.coinAlt, [0, 0, 10, 20, 30, 40]);
  assert.strictEqual(catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, 0, 0, 0, 0] }).coinAlt, undefined);   // vide = omis
  const status = fn => { try { fn(); return 0; } catch (e) { return e.status; } };
  assert.strictEqual(status(() => catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, 10] })), 400);              // longueur
  assert.strictEqual(status(() => catalog.normalizeUpgrade({ ...base, coinAlt: [5, 0, 10, 20, 30, 40] })), 400);  // niveau sans gemmes
  assert.strictEqual(status(() => catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, -1, 20, 30, 40] })), 400);  // borne
  assert.strictEqual(status(() => catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, 1.5, 20, 30, 40] })), 400);
  assert.strictEqual(status(() => catalog.normalizeUpgrade({ ...base, coinAlt: [0, 0, 1e9, 20, 30, 40] })), 400);
});

test('avant la date : rien ne change ; à la date : nouvelle version unique, brouillon conservé', () => {
  // Un brouillon du panel en cours (autre amélioration) ne doit pas être perdu
  const bag = JSON.parse(JSON.stringify(catalog.getPublished().upgrades.find(u => u.id === 'bag')));
  catalog.upsertDraftUpgrade({ ...bag, costs: bag.costs.map(c => c + 1) });
  const v0 = catalog.getPublished().version;

  assert.deepStrictEqual(catalog.applyOwnerDecisions({ now: AT - 60_000 }), [{ id: D.id, pending: true }]);
  assert.strictEqual(catalog.getPublished().version, v0);
  assert.strictEqual(decision(D.id), undefined);
  assert.deepStrictEqual(catalog.checkPurchase({ id: 'autodig', level: 3, gems: 4 }).ok, true);   // ancien prix encore valable

  const r = catalog.applyOwnerDecisions({ now: AT });
  assert.deepStrictEqual(r, [{ id: D.id, outcome: 'applied', version: v0 + 1 }]);
  const a = autodig();
  assert.deepStrictEqual(a.gems, [0, 0, 3, 5, 8, 12]);
  assert.deepStrictEqual(a.coinAlt, [0, 0, 100_000, 300_000, 800_000, 2_000_000]);
  assert.deepStrictEqual(a.costs, [800, 3000, 0, 0, 0, 0]);   // niveaux 1–2 en pièces inchangés
  assert.strictEqual(a.maxLevel, 6);
  // Les autres améliorations sont identiques
  for (const u of catalog.getPublished().upgrades.filter(x => x.id !== 'autodig')) {
    assert.deepStrictEqual(u, catalog.getVersion(v0).upgrades.find(x => x.id === u.id));
  }
  assert.strictEqual(decision(D.id).outcome, 'applied');
  assert.ok(catalog.getDraft(), 'brouillon du panel conservé');
  assert.deepStrictEqual(catalog.publicCatalog().upgrades.find(u => u.id === 'autodig').coinAlt, D.coinAlt);
  // Le registre de gemmes lit le nouveau barème
  const p = catalog.autodigGemCosts();
  assert.deepStrictEqual(p.costs, { 1: 0, 2: 0, 3: 3, 4: 5, 5: 8, 6: 12 });
  assert.deepStrictEqual(p.coinAlt, { 3: 100_000, 4: 300_000, 5: 800_000, 6: 2_000_000 });

  // Jamais rejouée, même après un retour arrière du panel
  catalog.discardDraft();
  catalog.rollbackTo(v0, { note: 'retour test' });
  assert.deepStrictEqual(catalog.applyOwnerDecisions({ now: AT + 86_400_000 }), []);
  assert.deepStrictEqual(autodig().gems, D.expectGems);
  assert.strictEqual(autodig().coinAlt, undefined);
});

test('décision écartée si le panel a déjà modifié les prix en gemmes', () => {
  const custom = { ...D, id: 'test-129-skip' };
  const a = JSON.parse(JSON.stringify(autodig()));
  catalog.upsertDraftUpgrade({ ...a, gems: [0, 0, 2, 4, 6, 9] });
  catalog.publishDraft({ note: 'choix du panel (test)' });
  const v = catalog.getPublished().version;
  assert.deepStrictEqual(catalog.applyOwnerDecisions({ list: [custom], now: AT }), [{ id: custom.id, outcome: 'skipped' }]);
  assert.strictEqual(catalog.getPublished().version, v);
  assert.deepStrictEqual(autodig().gems, [0, 0, 2, 4, 6, 9]);
  assert.strictEqual(decision(custom.id).outcome, 'skipped');
  // Remise au barème d'origine pour la suite
  catalog.upsertDraftUpgrade({ ...a });
  catalog.publishDraft({ note: 'retour à l\'origine (test)' });
});

test('confirmation serveur : payer en pièces au prix publié', () => {
  const a = JSON.parse(JSON.stringify(autodig()));
  catalog.upsertDraftUpgrade({ ...a, gems: D.gems, coinAlt: D.coinAlt });
  catalog.publishDraft({ note: 'barème D (test)' });
  assert.deepStrictEqual(catalog.checkPurchase({ id: 'autodig', level: 3, gems: 3 }).ok, true);
  const coins = catalog.checkPurchase({ id: 'autodig', level: 6, gems: 12, pay: 'coins', coins: 2_000_000 });
  assert.strictEqual(coins.ok, true);
  assert.strictEqual(coins.pay, 'coins');
  const stale = catalog.checkPurchase({ id: 'autodig', level: 6, gems: 12, pay: 'coins', coins: 1_000_000 });
  assert.strictEqual(stale.ok, false);
  assert.strictEqual(stale.code, 'stale_price');
  assert.strictEqual(stale.coinAlt, 2_000_000);
  // Niveau sans prix alternatif (niveau 2, en pièces) : pas de paiement « ou 🪙 »
  assert.strictEqual(catalog.checkPurchase({ id: 'autodig', level: 2, gems: 0, pay: 'coins', coins: 3000 }).ok, false);
});

test('registre de gemmes : un niveau payé en pièces n\'est pas débité', () => {
  const season = db.getActiveSeason();
  const u = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('ad129', 'x').lastInsertRowid;
  const save = (g, level, mask) => ({ gems: g, upgrades: { autodig: level, ...(mask ? { autodig_coin_mask: mask } : {}) }, stats: { minedByType: {} }, seasonStats: { seasonId: season.id } });
  let rev = 0;
  const obs = data => gems.observeSave(u, data, { revision: ++rev, force: true });
  obs(save(20, 2));                              // ouverture : 20 💎, Auto-Dig 2
  // Niveau 3 en gemmes (3), niveau 4 en pièces (bit 4) : seules 3 gemmes sont débitées
  const r = obs(save(17, 4, 1 << 4));
  assert.strictEqual(r.debited, 3);
  assert.strictEqual(r.balance, 17);
  // Bit d'un niveau sans prix alternatif publié (niveau 2) : ignoré ; niveaux 5 et 6 en gemmes = 8 + 12
  const r2 = obs(save(0, 6, (1 << 4) | (1 << 2)));
  assert.strictEqual(r2.debited, 17);   // 20 dus, solde 17 : débit borné + anomalie
});

function loadClient() {
  const ctx = { console, Math, JSON, Number, Object, Array, String, Set, Map, Promise, t: k => k, I18n: { getCurrent: () => 'fr', has: () => false } };
  vm.createContext(ctx);
  for (const f of ['gameState.js', 'balance.js', 'blocks.js', 'upgrades.js', 'relics.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8'), ctx, { filename: f });
  }
  return vm.runInContext('({ GameState, Balance, Upgrades })', ctx);
}

test('client : gemmes OU pièces, niveau marqué, ancien barème inchangé', () => {
  const { GameState, Upgrades } = loadClient();
  // Ancien barème (v1, sans coinAlt) : comportement d'avant
  GameState.upgrades.autodig = 2;
  GameState.gems = 4;
  GameState.coins = 5_000_000;
  assert.strictEqual(Upgrades.hasCoinOption('autodig'), false);
  assert.strictEqual(Upgrades.buy('autodig', 'coins'), true);   // pas d'option pièces → paiement en gemmes
  assert.strictEqual(GameState.gems, 0);
  assert.strictEqual(GameState.coins, 5_000_000);

  // Barème D publié
  const pub = catalog.publicCatalog();
  assert.ok(Upgrades.applyCatalog(JSON.parse(JSON.stringify(pub))));
  GameState.upgrades = { luck: 0, bag: 0, autodig: 2, fragment_shop: 0, block_reroll: 0 };
  GameState.gems = 3;
  GameState.coins = 450_000;
  const c = Upgrades.getCost('autodig');
  assert.strictEqual(c.gems, 3);
  assert.strictEqual(c.coinAlt, 100_000);
  assert.strictEqual(Upgrades.canAfford('autodig', 'gems'), true);
  assert.strictEqual(Upgrades.canAfford('autodig', 'coins'), true);
  assert.strictEqual(Upgrades.buy('autodig', 'gems'), true);           // niveau 3 : 3 💎
  assert.strictEqual(GameState.gems, 0);
  assert.strictEqual(Upgrades.canAfford('autodig', 'gems'), false);    // niveau 4 : 5 💎 manquants
  assert.strictEqual(Upgrades.canAfford('autodig', 'any'), true);      // … mais payable en pièces
  assert.strictEqual(Upgrades.buy('autodig', 'gems'), false);
  assert.strictEqual(Upgrades.buy('autodig', 'coins'), true);          // niveau 4 : 300 000 🪙
  assert.strictEqual(GameState.coins, 150_000);
  assert.strictEqual(GameState.gems, 0);
  assert.strictEqual(GameState.upgrades.autodig, 4);
  assert.strictEqual(GameState.upgrades.autodig_coin_mask, 1 << 4);
  assert.strictEqual(Upgrades.canAfford('autodig', 'any'), false);     // niveau 5 : ni 8 💎 ni 800 000 🪙
  assert.strictEqual(Upgrades.buy('autodig', 'coins'), false);
  assert.strictEqual(GameState.upgrades.autodig, 4);

  // Barème invalide (coinAlt mal formé) refusé : rien n'est modifié
  const bad = JSON.parse(JSON.stringify(pub));
  bad.upgrades.find(u => u.id === 'autodig').coinAlt = [1, 2];
  assert.strictEqual(Upgrades.applyCatalog(bad), false);
});
