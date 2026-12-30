'use strict';
/**
 * #217 (décision du propriétaire du 28/12/2026) — objectifs personnels retirés : une récompense déjà gagnée mais jamais versée est
 * créditée une seule fois au chargement d'une partie d'avant la version 17 ; rien pour une nouvelle partie ; historique conservé.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function game() {
  const store = new Map();
  const ctx = { console, Math, Date, JSON, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } };
  vm.createContext(ctx);
  for (const f of ['balance.js', 'gameState.js', 'quests.js', 'save.js']) vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  vm.runInContext('this.GS = GameState; this.S = Save;', ctx);
  return { ...ctx, store };
}
const old = (extra = {}) => ({ saveVersion: 16, coins: 1000, gems: 2, depth: 40, quests: { break10: true, coins100: true },
  stats: { blocksDestroyed: 50, totalCoinsEarned: 900, gemsFound: 1, totalUpgradesBought: 4 }, ...extra });
const wallet = g => [g.GS.coinsCents, g.GS.gems];
const clone = x => JSON.parse(JSON.stringify(x));

test('récompense due (25 m et gemme) : versée une fois ; objectifs déjà payés ou non atteints : rien', () => {
  const g = game(), raw = old();
  assert.ok(g.S.loadFromData(raw));
  assert.deepStrictEqual(wallet(g), [130_000, 3], '1000 + 100 + 200 pièces, 2 + 1 gemme');
  assert.deepStrictEqual(clone(g.GS.quests), { break10: true, coins100: true, depth25: true, find_gem: true }, 'historique gardé');
  // Même sauvegarde relue avant d'avoir été réécrite (F5, second appareil) : même résultat, jamais un cumul
  assert.ok(g.S.loadFromData(raw));
  assert.deepStrictEqual(wallet(g), [130_000, 3]);
  // Réécrite puis relue : plus rien
  g.S.save();
  assert.strictEqual(JSON.parse(g.store.get(g.S.KEY)).saveVersion, 17);
  for (let i = 0; i < 2; i++) { assert.ok(g.S.load()); assert.deepStrictEqual(wallet(g), [130_000, 3]); }
});

test('partie où tout est déjà versé : aucun changement', () => {
  const g = game(), quests = { break10: true, depth25: true, coins100: true, find_gem: true, upgrade5: true };
  assert.ok(g.S.loadFromData(old({ quests, stats: { blocksDestroyed: 9999, totalCoinsEarned: 1e6, gemsFound: 80, totalUpgradesBought: 60 } })));
  assert.deepStrictEqual(wallet(g), [100_000, 2]);
  assert.deepStrictEqual(clone(g.S.serialize(1).quests), quests);
});

test('partie en version 17 : franchir un ancien seuil ne donne plus rien', () => {
  const g = game();
  g.S.save();
  assert.strictEqual(JSON.parse(g.store.get(g.S.KEY)).saveVersion, 17, 'nouvelle partie');
  assert.ok(g.S.loadFromData(old({ saveVersion: 17, quests: {} })));
  assert.deepStrictEqual(wallet(g), [100_000, 2]);
  assert.deepStrictEqual(clone(g.GS.quests), {});
});
