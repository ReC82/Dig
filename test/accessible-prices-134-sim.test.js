'use strict';
/** #134 (26/12/2026) — barèmes « accessibles » proposés : garde-fous anti-boucle du simulateur. Aucun prix réel n'est lu ni modifié. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { PROPOSALS, guard, bestIncome } = require('../tools/balance/accessible-prices-134-sim');
const { BOMBS } = require('../server/bombs');
const { ANCHORED_2026_12_19 } = require('../server/materialSale');

const compat = Object.fromEntries(BOMBS.map(b => [b.id, b.compat]));

test('les barèmes proposés respectent tous les garde-fous et couvrent les 19 matériaux', () => {
  for (const p of Object.values(PROPOSALS)) {
    assert.deepEqual(guard(p, compat), [], p.label);
    assert.deepEqual(Object.keys(p.materials).sort(), Object.keys(ANCHORED_2026_12_19).sort(), p.label);
    assert.deepEqual(Object.keys(p.bombs).sort(), Object.keys(compat).sort(), p.label);
  }
  // Combinaison recommandée : matériaux et runes A, bombes B
  assert.deepEqual(guard({ ...PROPOSALS.accessible, bombs: PROPOSALS.prudent.bombs }, compat), []);
});

test('le contrôle détecte une boucle, un objet invendable et une progression cassée', () => {
  const broken = f => { const p = structuredClone(PROPOSALS.accessible); f(p); return guard(p, compat).join('|'); };
  assert.match(broken(p => { p.runes.pierre = 3000; }), /rune ≤ revente des 10 blocs : pierre/);
  assert.match(broken(p => { p.bombs.charge_gemmes = 24000; }), /bombe ≤ revente : charge_gemmes\/diamant/);
  assert.match(broken(p => { p.materials.pierre = [300, 300]; }), /achat ≤ revente : pierre/);
  assert.match(broken(p => { p.materials.cristal_ancien = [190000, 76000]; }), /invendable .* : cristal_ancien/);
  assert.match(broken(p => { p.runes.gres = 10000; }), /rune non croissant/);
});

test('politique optimale des bombes : jamais utilisée si trop chère, exacte sur un cas simple', () => {
  // Deux blocs équiprobables : 100 pièces en 1 s, 0 pièce en 9 s → 10 pièces/s sans bombe
  const cells = [{ id: 'a', p: 0.5, v: 100, t: 1 }, { id: 'b', p: 0.5, v: 0, t: 9 }];
  assert.ok(Math.abs(bestIncome(cells, []).income - 10) < 1e-6);
  const dear = bestIncome(cells, [{ price: 1000, t: 1, compat: new Set(['b']) }]);
  assert.ok(Math.abs(dear.income - 10) < 1e-6 && dear.used === 0);
  // Bombe à 20 pièces, 1 s, sur le bloc lent : (100 − 20) / 2 s = 40 pièces/s
  const cheap = bestIncome(cells, [{ price: 20, t: 1, compat: new Set(['b']) }]);
  assert.ok(Math.abs(cheap.income - 40) < 1e-6 && cheap.used === 0.5);
});
