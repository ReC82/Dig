'use strict';
/**
 * #132 — retour du propriétaire du 17/12 12:34 : contrôle du calcul affiché (13 pierres ≈ 4,5 %) et calibrage
 * des FUTURS monuments par catégorie de durée (outil d'étude, aucune recette active modifiée).
 */
const test = require('node:test');
const assert = require('node:assert');
const tiers = require('../tools/balance/monument-tiers');
const sim = require('../tools/balance/monument-sim');

test('constat du propriétaire : 13 pierres sur le Père Noël de pierre = 4,4 % (13/290, arrondi inférieur)', () => {
  const pierre = sim.RECIPES_V2['noel-2026-pere-noel-pierre'];
  assert.strictEqual(pierre.reduce((a, x) => a + x.qty, 0), 290);
  assert.strictEqual(tiers.giftPercent(pierre, 13), 4.4);
  assert.strictEqual(tiers.giftPercent(pierre, 999), 100, 'jamais au-delà de 100 %');
});

test('catégories : besoin croissant, proportionnel au débit, un don de 13 pèse < 2,5 % dès 7 jours', () => {
  const m = { blocksPerDay: 125, coinsPerDay: 1_000_000, mix: { pierre: 0.28, gres: 0.2, charbon: 0.1, granite: 0.12 } };
  const out = tiers.tierTargets(m);
  assert.deepStrictEqual(out.map(t => t.key), ['semaine', 'mois', 'saison', 'exceptionnel']);
  assert.deepStrictEqual(out[0].units.central, [530, 1050], '7 j × 125 × 0,6 ≈ 525 → 530 ; 14 j → 1 050');
  assert.deepStrictEqual(out[0].coins.central, [350000, 700000], '7 j × 1 M × 5 %');
  for (let i = 1; i < out.length; i++) assert.ok(out[i].units.central[0] > out[i - 1].units.central[0], out[i].key);
  for (const t of out) {
    assert.ok(t.refGiftPercent[0] <= 2.5, `${t.key} : ${t.refGiftPercent}`);
    const sum = t.example.min.reduce((a, x) => a + x.qty, 0);
    assert.ok(Math.abs(sum - t.units.central[0]) <= 20, `${t.key} : exemple ${sum} ≈ ${t.units.central[0]}`);
  }
  const double = tiers.tierTargets({ ...m, blocksPerDay: 250 });
  double[1].units.central.forEach((x, i) => assert.ok(Math.abs(x - 2 * out[1].units.central[i]) <= 10, 'deux fois plus de joueurs → deux fois plus de besoin (à l\'arrondi près)'));
});

test('outil d\'étude : refuse la base de production', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, [require.resolve('../tools/balance/monument-tiers'), 'server/data/dig.sqlite'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /copies hors server\/data/);
});
