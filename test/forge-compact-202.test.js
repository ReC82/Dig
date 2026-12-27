'use strict';
/** #202 — Forge compacte : une fiche, tuiles, Fonte en écran séparé. Contrôles de source ; le parcours réel est dans test/e2e/forge-compact-202.e2e.js. */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/js/village.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public/css/village.css'), 'utf8');
const TXT = new Function(`${src.slice(src.indexOf('const TXT = {'), src.indexOf('// ── fin TXT'))}; return TXT;`)();

test('interface joueur : plus de « branches », dans les quatre langues', () => {
  const RE = { fr: /\bbranches?\b/i, en: /\bbranch(es)?\b/i, nl: /\btak(ken)?\b/i, es: /\bramas?\b/i };
  for (const [l, re] of Object.entries(RE)) for (const [k, v] of Object.entries(TXT[l])) assert.ok(!re.test(v), `${l}.${k} : ${v}`);
});

test('textes de la Forge : chaque clé utilisée existe en FR, EN, NL et ES, avec les mêmes variables', () => {
  const used = new Set([...src.matchAll(/tr\('((?:fg|f|sm|ft|up)_\w+)'/g)].map(m => m[1]));
  assert.ok(used.has('fg_up') && used.has('sm_ttl'));
  const vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
  for (const k of used) for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.ok(TXT[l][k], `${l}.${k}`);
    assert.strictEqual(vars(TXT[l][k]), vars(TXT.fr[k]), `${l}.${k}`);
  }
});

test('Fonte : écran à part, un niveau de Retour de plus, et mêmes requêtes au serveur', () => {
  assert.match(src, /_inSmelt\(\) \? 1 : 0/);
  assert.match(src, /else if \(_inSmelt\(\)\) _forgeGo\('pick'\); else _closeScreen\(\)/);
  assert.match(src, /'\/api\/village\/forge', body: \{ track: tk\.id, requestId: _reqId\(\), expectRev: _data\.rev \}/);
  assert.match(src, /'\/api\/village\/smelt\/start', body: \{ recipe: it\.id, qty: n, version: sm\.version, requestId/);
  assert.match(src, /'\/api\/village\/upgrade', body: \{ buildingId: b\.id, requestId/);
});

test('aucun filtre défilant ; tuiles en grille d\'au moins 44 px ; mouvement réduit respecté', () => {
  assert.ok(!/vil-fchip/.test(src + css));
  assert.match(css, /\.vil-fg-tiles \{ grid-template-columns: repeat\(auto-fill, minmax\(44px, 1fr\)\)/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.vil-fg-work/);
});
