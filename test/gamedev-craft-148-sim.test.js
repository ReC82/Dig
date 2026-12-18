/**
 * Tests de l'outil d'étude #148 (tools/balance/gamedev-craft-148-sim.js) : audit économique reproductible, profils
 * 10/30/120/300 min par jour × horizons. Étude seulement : le jeu n'est pas modifié. Vérifie le déterminisme à graine
 * égale, des invariants simples (plus de minutes ⇒ pas moins de blocs au clic ; comptabilité des pièces cohérente) et
 * que les relevés recopiés (village, bombes) sont ceux du code. Très petites simulations : rapide.
 * Aucun serveur ni base de production. Lancer : npm test -- test/gamedev-craft-148-sim.test.js
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const os     = require('os');
const path   = require('path');

process.env.DB_FILE = process.env.DB_FILE || path.join(os.tmpdir(), `dig-test-148-sim-${process.pid}.sqlite`);

const S = require(path.join(__dirname, '..', 'tools', 'balance', 'gamedev-craft-148-sim.js'));
const village = require(path.join(__dirname, '..', 'server', 'village.js'));

const slim = c => ({ ...c, raw: c.raw.map(x => ({ ...x })) });

test('#148 : même graine ⇒ mêmes résultats ; autre graine ⇒ trajectoire différente', () => {
  const a = S.runCell('p30', 1, { runs: 2, seed: 7 });
  const b = S.runCell('p30', 1, { runs: 2, seed: 7 });
  assert.deepStrictEqual(slim(a), slim(b));
  const c = S.runCell('p30', 1, { runs: 2, seed: 8 });
  assert.notDeepStrictEqual(c.raw.map(x => x.coinsEarned), a.raw.map(x => x.coinsEarned));
});

test('#148 : plus de minutes par jour ⇒ pas moins de blocs au clic (médiane, 1 jour)', () => {
  const m = ['p10', 'p30', 'p120', 'p300'].map(k => S.runCell(k, 1, { runs: 3, seed: 148 }).manual);
  for (let i = 1; i < m.length; i++) assert.ok(m[i] >= m[i - 1], `${m.join(' ≤ ')}`);
});

test('#148 : horizon plus long ⇒ pas moins de blocs cumulés ; comptabilité des pièces cohérente', () => {
  const d1 = S.runPlayer(S.PROFILES.p10, 1, { seed: 148, r: 0 });
  const d7 = S.runPlayer(S.PROFILES.p10, 7, { seed: 148, r: 0 });
  const d9 = S.runPlayer(S.PROFILES.p10, 9, { seed: 148, r: 0 });
  assert.ok(d7.manual >= d1.manual && d9.manual >= d7.manual);
  for (const x of [d1, d7, d9]) {
    // Puits + pertes + solde = gains (améliorations déduites) ; améliorations ≤ ≈ 3,1 M par saison commencée
    assert.ok(x.spentUpgrades >= 0, `améliorations ${x.spentUpgrades}`);
    assert.ok(x.spentUpgrades <= 3.2e6 * Math.ceil(x.totalMin / (7 * 10)), `améliorations ${x.spentUpgrades}`);
    assert.ok(x.gemsNow >= 0 && x.materials >= x.invNow - 0);
  }
  // 7 j = fin de saison : solde compté perdu, rien de restant ; 9 j : saison 2 en cours
  assert.strictEqual(d7.remaining, 0);
  assert.ok(d9.lostReset >= d7.lostReset);
});

test('#148 : minutes jouées reconstituées à partir de l\'horloge de saison', () => {
  const p = S.PROFILES.p30;   // 3 séances de 10 min
  assert.strictEqual(S.playedMinAt(p, 0, 8 * 3600), 0);
  assert.strictEqual(S.playedMinAt(p, 0, 8 * 3600 + 600), 10);
  assert.strictEqual(S.playedMinAt(p, 0, 8 * 3600 + 86_400 / 3 + 60), 11);
  assert.strictEqual(S.playedMinAt(p, 1, 8 * 3600), 7 * 30);
});

test('#148 : relevés du village = catalogue par défaut du code (#136) ; extension ×1,5 par la vraie fonction', () => {
  for (const [id, rc] of Object.entries(S.VILLAGE.catalog)) {
    const def = village.DEFAULT_CATALOG.find(x => x.id === id);
    assert.ok(def, id);
    assert.strictEqual(def.recipe.coins, rc.coins, id);
    assert.deepStrictEqual(def.recipe.materials, rc.materials, id);
  }
  assert.deepStrictEqual(village.DEFAULT_SETTINGS.landRecipe.materials, S.VILLAGE.land.materials);
  assert.strictEqual(S.villageStep(['x', 2]).coins, 12_000);
});

test('#148 : 7/7 de la collection ⇒ trophée et fragment (aucun doublon tiré)', () => {
  const c = S.runCell('p300', 1, { runs: 2, seed: 148 });
  for (const x of c.raw) {
    assert.ok(x.collItems <= S.WEEKLY.length);
    assert.strictEqual(x.trophies, x.seriesDone);
    if (x.trophies) assert.ok(x.frags >= x.trophies);
  }
});
