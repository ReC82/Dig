/**
 * #220 — Bestiaire ouvert depuis « Mes Diglings » (maison et bulle de la carte) : même écran que Collection, aucun catalogue ni appel en plus.
 * Parcours réel (défilement, retours, langues) : test/e2e/bestiary-access-220.e2e.js. Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const cre = read('public/js/creatures.js'), vil = read('public/js/village.js');
const C = require('../public/js/creatures.js');

test('un seul bestiaire : la grille et la fiche de Collection, sans appel ni catalogue en plus', () => {
  assert.strictEqual((cre.match(/function _bestiaryGrid\(/g) || []).length, 1);
  assert.strictEqual((cre.match(/function _bestiaryDetail\(/g) || []).length, 1);
  const mine = cre.slice(cre.indexOf('  let _mine = null;'), cre.indexOf('  function creatureName('));
  assert.match(mine, /sp \? _bestiaryDetail\(sp\) : _bestiaryGrid\(data\.bestiary\)/);
  assert.doesNotMatch(mine, /api\('/);
  assert.doesNotMatch(vil, /\.species\b.*bestiary|data\.bestiary/, 'le village ne lit pas le catalogue');
});

test('sans bestiaire envoyé par le serveur ou hors du bestiaire : aucun bouton, aucun niveau de retour', () => {
  C._set(null); assert.strictEqual(C.bestiaryButton(() => {}), null);
  C._set({ creatures: [], eggs: [], bestiary: null }); assert.strictEqual(C.bestiaryButton(() => {}), null);
  assert.strictEqual(C.mineDepth(), 0); assert.strictEqual(C.mineHead(), null); assert.strictEqual(C.mineUp(), false);
  C._set(null);
});

test('italien : mêmes variables que le français, clés existantes', () => {
  const vars = s => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).filter(v => !/^\{DIGLINGS?\}$/.test(v)).sort();
  for (const [k, v] of Object.entries(C._it)) { assert.ok(C._txt.fr[k], k); assert.deepStrictEqual(vars(v), vars(C._txt.fr[k]), k); }
  for (const k of Object.keys(C._txt.fr).filter(k => /^(v_|bf_|o_|src_|s_(idle|ready|away|back|rest|done|train))/.test(k))) assert.ok(C._it[k], `it.${k}`);
});
