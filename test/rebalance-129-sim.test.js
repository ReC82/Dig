/**
 * Tests de l'outil d'étude #129 (tools/balance/rebalance-129-sim.js) et des crochets facultatifs ajoutés à
 * economy-sim.js : inactifs par défaut (résultats identiques), coffres indexés sur la PROFONDEUR MAXIMALE de
 * la saison par paliers (jamais le solde), plancher et plafond, multiplicateur réservé aux niveaux hauts.
 * Aucun serveur ni base de production. Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');

const sim = require(path.join(__dirname, '..', 'tools', 'balance', 'economy-sim.js'));
const rb  = require(path.join(__dirname, '..', 'tools', 'balance', 'rebalance-129-sim.js'));

const ONE = { label: 'test', activeMin: 20, cps: 5, idleMin: 0, idleCheckMin: 10, sessions: 2, days: [0, 1, 2], ad: false, chests: 'none' };
const run = rules => sim.simulatePlayers({ profile: ONE, rules, runs: 3, seed: 7 }).map(l => l[0]);

test('#129 : crochets absents ou neutres → simulation identique', () => {
  const a = run(sim.currentRules());
  const neutral = Object.assign(sim.currentRules(), {
    costMult: { pick: 1, bag: 1, luck: 1 },
    blockReward: type => type.reward,
    hpScale: d => 1 + (d - 1) * 0.12,
  });
  const b = run(neutral);
  assert.deepStrictEqual(b.map(m => [m.maxDepth, m.coinsEarned, m.coinsEnd]), a.map(m => [m.maxDepth, m.coinsEarned, m.coinsEnd]));
});

test('#129 : coûts plus chers → progression plus lente, niveaux hauts seulement → début inchangé', () => {
  const base = run(sim.currentRules());
  const x5 = run(Object.assign(sim.currentRules(), { costMult: { pick: 5, bag: 5, luck: 5 } }));
  assert.ok(x5[0].levels.pick <= base[0].levels.pick);
  const late = run(Object.assign(sim.currentRules(), { costMult: { late: { from: { pick: 30, bag: 30, luck: 30 }, mult: 5 } } }));
  assert.deepStrictEqual(late.map(m => m.coinsEarned), base.map(m => m.coinsEarned));   // aucun niveau concerné
});

test('#129 : coffre indexé = palier de profondeur max × Sac, plancher actuel, plafond', () => {
  const fn = rb.dynamicChest({ commun: [3, 6], rare: [5, 10], epique: [10, 20] }, { cap: 50_000, band: 25 });
  const row = { min: 300, max: 600 };
  const mid = () => 0.5;
  // Profondeur 1 : valeur de référence minuscule → plancher = minimum actuel de la ligne
  assert.strictEqual(fn({ row, rarity: 'rare', refDepth: 1, rewardMult: 1, random: mid }), 300);
  // Même palier (100–124 m) → même gain : creuser quelques mètres de plus avant d'ouvrir ne change rien
  const a = fn({ row, rarity: 'rare', refDepth: 100, rewardMult: 2, random: mid });
  const b = fn({ row, rarity: 'rare', refDepth: 124, rewardMult: 2, random: mid });
  assert.strictEqual(a, b);
  assert.strictEqual(a, Math.round(7.5 * rb.refValue(100) * 2));
  // Sac appliqué une seule fois (linéaire), plafond respecté
  assert.strictEqual(fn({ row, rarity: 'rare', refDepth: 100, rewardMult: 4, random: mid }), Math.round(7.5 * rb.refValue(100) * 4));
  assert.strictEqual(fn({ row, rarity: 'epique', refDepth: 2000, rewardMult: 4.6, random: () => 0.99 }), 50_000);
});

test('#129 : valeur de référence croissante avec la profondeur', () => {
  let prev = 0;
  for (const d of [10, 25, 50, 100, 200, 300, 500]) {
    const v = rb.refValue(d);
    assert.ok(v > prev, `${d} m`);
    prev = v;
  }
});
