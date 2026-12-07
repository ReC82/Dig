'use strict';
/**
 * #52 (07/12/2026) — simulateur des règles de crédit de l'inventaire des matériaux.
 * Étude seulement : vérifie les propriétés sur lesquelles repose la recommandation du rapport.
 */
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../tools/balance/resource-sim.js');

const byKey = k => sim.HOUR_PROFILES.find(p => p.key === k);

test('#52 sim : coffres, gemmes et blocs festifs ne donnent aucun matériau (pas de bois sans décision)', () => {
  for (const id of ['vieille_caisse', 'coffre_bois', 'coffre_fer', 'rubis', 'diamant', 'festif_paquet_cadeau']) {
    assert.strictEqual(sim.RESOURCE_OF[id], undefined, id);
  }
  assert.ok(!sim.RESOURCES.includes('bois') && !sim.RESOURCES.includes('planches'));
  assert.strictEqual(sim.RESOURCE_OF.gres, 'pierre');
});

test('#52 sim : même graine → mêmes chiffres ; règle « bloc » = 1 unité par bloc manuel de matériau', () => {
  const a = sim.hour(byKey('debut'), { seconds: 900, seed: 3 });
  const b = sim.hour(byKey('debut'), { seconds: 900, seed: 3 });
  assert.deepStrictEqual(a, b);
  assert.ok(a.totals.bloc <= a.manualBlocks && a.totals.bloc > 0.8 * a.manualBlocks);
  assert.strictEqual(a.totals.bloc_tous, a.totals.bloc);   // jeu actif : tous les blocs sont manuels (any_hit)
  assert.ok(a.totals.clic > 20 * a.totals.bloc, 'un clic par coup donne des dizaines de fois plus d\'unités');
});

test('#52 sim : Auto-Dig seul ne crédite que la règle « bloc_tous »', () => {
  const h = sim.hour(byKey('onglet'), { seed: 5 });
  assert.strictEqual(h.manualBlocks, 0);
  assert.ok(h.autoBlocks > 0);
  assert.strictEqual(h.totals.clic + h.totals.bloc + h.totals.degats, 0);
  assert.ok(h.totals.bloc_tous > 0);
});

test('#52 sim : la règle « bloc » reste équitable, « clic » favorise l\'autoclicker, « degats » la profondeur', () => {
  const ref = sim.hourMean(byKey('debut'), 4);
  const bot = sim.hourMean(byKey('bot'), 4);
  const adv = sim.hourMean(byKey('avance'), 4);
  assert.ok(bot.totals.clic / ref.totals.clic > 1.7);
  assert.ok(bot.totals.bloc / ref.totals.bloc < 1.6);
  assert.ok(adv.totals.degats / ref.totals.degats > 3);
  assert.ok(adv.totals.bloc / ref.totals.bloc < 1.5);
});
