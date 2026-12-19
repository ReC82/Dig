/**
 * Pioche émoussée (#145, recette du propriétaire du 19/12/2026) : la ligne de réserve sous le bloc doit
 * tenir sur UNE ligne courte en portrait (« ⛏ 11 243 / 11 250 · +1/8 s »), la phrase complète restant
 * disponible pour l'accessibilité (lecteur d'écran + title). Affichage seul : aucune mécanique ne change.
 * Lancer : npm test
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const lib = require('../tools/i18n/lib');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SHORT = ['gauge_short', 'gauge_full_short', 'gauge_over_short', 'blunt_short'];
const FULL = ['gauge', 'gauge_full', 'gauge_over', 'blunt_reserve'];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
// Cas réel du propriétaire, nombres formatés comme en français (espace fine insécable)
const V = { n: '11\u202f243', cap: '11\u202f250', sec: '8', need: '1' };

function dictionaries() {
  const d = lib.builtinDictionaries();
  const it = lib.loadStore('it').entries;
  const out = {};
  for (const code of ['fr', 'en', 'nl', 'es']) out[code] = lib.flatten(d[code]);
  out.it = Object.fromEntries(Object.entries(it).map(([k, e]) => [k, e.text]));
  return out;
}

test('#145 : formes courtes présentes dans les 5 langues, une ligne de ≤ 30 caractères, mêmes variables', () => {
  for (const [code, dict] of Object.entries(dictionaries())) {
    for (let i = 0; i < SHORT.length; i++) {
      const short = dict[`pickaxe.${SHORT[i]}`];
      const full = dict[`pickaxe.${FULL[i]}`];
      assert.ok(short, `${code} pickaxe.${SHORT[i]} manquant`);
      assert.ok(full, `${code} pickaxe.${FULL[i]} (phrase complète) manquant`);
      const text = fill(short, V);
      assert.ok(!/[{}\n]/.test(text), `${code} ${SHORT[i]} : ${text}`);
      assert.ok([...text].length <= 30, `${code} ${SHORT[i]} trop long (${[...text].length}) : ${text}`);
      assert.ok([...text].length < [...fill(full, V)].length, `${code} ${SHORT[i]} doit être plus court que la phrase`);
    }
    assert.strictEqual(fill(dict['pickaxe.gauge_short'], V), '⛏ 11\u202f243 / 11\u202f250 · +1/8 s', code);
  }
});

test('#145 : choix de la forme selon l\'état (panne, au-dessus du max, pleine, en recharge)', () => {
  const src = read('public/js/main.js');
  const fn = src.match(/function _pickGaugeKeys\([\s\S]*?\n}\n/);
  assert.ok(fn, '_pickGaugeKeys absent de main.js');
  const pick = vm.runInNewContext(`(${fn[0]})`);
  assert.deepStrictEqual({ ...pick({ charges: 0 }, 0, 11250) }, { short: 'pickaxe.blunt_short', full: 'pickaxe.blunt_reserve' });
  assert.deepStrictEqual({ ...pick(null, 11251, 11250) }, { short: 'pickaxe.gauge_over_short', full: 'pickaxe.gauge_over' });
  assert.deepStrictEqual({ ...pick(null, 11250, 11250) }, { short: 'pickaxe.gauge_full_short', full: 'pickaxe.gauge_full' });
  assert.deepStrictEqual({ ...pick(null, 11243, 11250) }, { short: 'pickaxe.gauge_short', full: 'pickaxe.gauge' });
});

test('#145 : accessibilité — texte court masqué aux lecteurs d\'écran, phrase complète lue et en title', () => {
  const html = read('public/index.html');
  assert.match(html, /id="pick-charges-text"[^>]*aria-hidden="true"/);
  assert.match(html, /id="pick-charges-sr" class="sr-only"/);
  const src = read('public/js/main.js');
  assert.match(src, /gText\.title = gFull/);
  assert.match(src, /gSr\.textContent = gFull/);
  assert.match(read('public/css/style.css'), /\.pick-charges-text \{[^}]*white-space: nowrap/);
});
