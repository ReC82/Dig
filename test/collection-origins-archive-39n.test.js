/**
 * #39-N (décision du propriétaire du 10/11, signalement bêta du 04/12) : la Collection des origines
 * quitte la partie principale de l'onglet Collection (puis les archives, #221 ; objets conservés), repères
 * « Collection de la semaine » / « Souvenirs du mois » traduits, aide à jour. Drops, coffres, chances
 * et catalogue inchangés. Parcours Chromium : test/e2e/collection-origins-archive-39n.e2e.js.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function i18n() {
  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n;', ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  return ctx.I18n;
}

test('onglet Collection : onglets, puis semaine + archives, souvenirs, Diglings, inventaire (#114/#192)', () => {
  const html = read('public/index.html');
  assert.doesNotMatch(html, /collection-guide/);
  const pos = ['collection-tabs', 'collection-grid', 'collection-archives', 'events-panel', 'creatures-panel', 'inventory-panel'].map(id => html.indexOf(`id="${id}"`));
  assert.ok(pos.every(p => p > 0), JSON.stringify(pos));
  assert.deepStrictEqual([...pos].sort((a, b) => a - b), pos);
});

test('les origines ne sont plus affichées dans Collection (#221), sans toucher drops, coffres ni catalogue', () => {
  const main = read('public/js/main.js');
  assert.match(main, /const COLLECTION_ARCHIVED_SERIES = new Set\(\['origines'\]\)/);
  assert.match(main, /archived: Collection\.isArchived\(series\) \|\| COLLECTION_ARCHIVED_SERIES\.has\(series\.id\)/);
  // Archives visibles seulement si le joueur y possède un objet ou le trophée, repliées par défaut
  assert.match(main, /const archives = groups\.filter\(g => g\.archived && !COLLECTION_ARCHIVED_SERIES\.has\(g\.series\.id\)/);
  assert.match(main, /let _collectionArchivesOpen = false;/);
  // La logique de drop (canDrop) n'est pas modifiée par ce choix d'affichage
  assert.doesNotMatch(read('public/js/collection.js'), /COLLECTION_ARCHIVED_SERIES/);
});

test('textes traduits (FR/EN/NL/ES + pilote IT) et aide sans « Collection des origines permanente »', () => {
  const I = i18n();
  const keys = ['archives', 'week_title', 'week_none', 'month_title', 'month_hint', 'month_none'];
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    for (const k of keys) {
      const v = I.get(`collection.${k}`, lang);
      assert.ok(typeof v === 'string' && v.length > 3, `${lang} collection.${k}`);
      if (lang !== 'fr') assert.notStrictEqual(v, I.get(`collection.${k}`, 'fr'), `${lang} collection.${k} traduit`);
    }
  }
  assert.strictEqual(I.get('collection.week_title', 'fr'), '📅 Collection de la semaine');
  assert.strictEqual(I.get('collection.month_title', 'fr'), '🎉 Souvenirs du mois');
  const help = I.get('help.topics.collection.short', 'fr');
  assert.doesNotMatch(help, /origines est permanente/);
  assert.match(help, /Saisons passées/);
  assert.doesNotMatch(I.get('help.topics.events.short', 'fr'), /en haut de l'onglet/);
});
