/**
 * Tests des crochets d'étude ajoutés le 19/12 à economy-sim.js pour l'audit Auto-Dig / gemmes (#129) :
 * inactifs par défaut (résultats identiques), prix alternatif en pièces d'un niveau en gemmes, niveau
 * d'Auto-Dig conservé d'une saison à l'autre seulement sur option. Aucun serveur ni base de production.
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');

const sim = require(path.join(__dirname, '..', 'tools', 'balance', 'economy-sim.js'));

const ONE = { label: 'test', activeMin: 30, cps: 6, idleMin: 0, idleCheckMin: 10, sessions: 2, days: [0, 1, 2, 3, 4, 5, 6], ad: false, chests: 'none' };
const run = (rules, options = {}, seasons = 1) => sim.simulatePlayers({ profile: ONE, rules, runs: 2, seasons, seed: 11, options });
const key = l => l.map(m => [m.maxDepth, m.coinsEarned, m.gemsEarned, m.levels.auto]);

test('#129 (19/12) : autodigCoinAlt vide et keepAutodig absent → simulation identique', () => {
  const a = run(sim.currentRules(), {}, 2).map(key);
  const b = run(Object.assign(sim.currentRules(), { autodigCoinAlt: [0, 0, 0, 0, 0, 0] }), { keepAutodig: false }, 2).map(key);
  assert.deepStrictEqual(b, a);
});

test('#129 (19/12) : prix alternatif en pièces → Auto-Dig 6 atteint sans gemme', () => {
  const r = Object.assign(sim.currentRules(), { autodigCoinAlt: [0, 0, 1, 1, 1, 1] });
  const m = run(r, { noGemAutodig: false })[0][0];
  assert.strictEqual(m.levels.auto, 6);
  assert.strictEqual(m.gemsSpent, 0);
});

test('#129 (19/12) : keepAutodig → la saison suivante commence au niveau atteint', () => {
  const r = Object.assign(sim.currentRules(), { autodigCoinAlt: [0, 0, 1, 1, 1, 1] });
  const [[s1, s2]] = run(r, { keepAutodig: true }, 2);
  assert.strictEqual(s1.levels.auto, 6);
  assert.strictEqual(s2.levels.auto, 6);
  assert.ok(s2.autodigAt.every(x => x === null));   // rien racheté en saison 2
});
