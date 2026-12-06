/**
 * #39 — retour du propriétaire du 06/12/2026 (capture mobile) : collection de la semaine compactée.
 *  - un seul titre (nom de la série + ? + saison discrète), plus de « Collection » ni « Collection de la semaine » répétés ;
 *  - x/7 à UN seul endroit : la case « Récompense secrète » (plus de « 6/7 trouvées » ni de « · 6/7 » dans le titre) ;
 *  - plus de phrases « 7 objets différents… » / « Un objet par jour… » dans la vue : elles vivent dans le ? weekly ;
 *  - pastilles de rareté compactes (point + x/y, raretés présentes, bulle au toucher), aussi pour le mois.
 * Aucune règle métier touchée (chances, tirages, trophées, unicité). Essai navigateur :
 * test/e2e/collection-compact-39.e2e.js.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LANGS = ['fr', 'en', 'nl', 'es', 'it'];

function i18n() {
  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n; this.t = t;', ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  return ctx;
}

test('page Collection : plus de petit titre « Collection » ni de compteur général (titre gardé pour les lecteurs d\'écran)', () => {
  const html = read('public/index.html');
  const view = html.slice(html.indexOf('<div id="view-collection"'), html.indexOf('<!-- Vue Quotidien -->'));
  assert.doesNotMatch(view, /class="view-title-bar"/);
  assert.match(view, /<h2 class="sr-only"><span data-i18n="ui\.view_collection"/);
  assert.match(view, /<div id="collection-header" hidden><\/div>/);
  const main = read('public/js/main.js');
  assert.doesNotMatch(main, /t\('ui\.collection_header'/);
});

test('collection de la semaine : un titre, x/7 seulement dans la case secrète, phrases de règle retirées de la vue', () => {
  const main = read('public/js/main.js');
  const render = main.slice(main.indexOf('function renderCollection()'), main.indexOf('function _closeRarityPop'));
  // Titre de la série hebdomadaire = icône + nom, sans « · n/7 » ; ? weekly à côté ; saison discrète au bout des pastilles
  assert.match(render, /title\.textContent = `\$\{g\.series\.icon \|\| '📦'\} \$\{Collection\.seriesName\(g\.series\)\}`;\n\s+head\.appendChild\(title\);\n\s+head\.insertAdjacentHTML\('beforeend', DigHelp\.tipHtml\('weekly'\)\);/);
  assert.match(render, /tag\.className = 'collection-week-season';/);
  // « Collection de la semaine » seulement quand il n'y a pas de série cette semaine
  const weekTitleAt = render.indexOf("weekTitle.textContent = t('collection.week_title')");
  assert.ok(weekTitleAt > render.indexOf('if (!week.length) {'), 'titre de rubrique seulement sans série');
  // Phrases retirées de la vue
  assert.doesNotMatch(render, /t\('collection\.week_unique'|t\('collection\.week_days'\)/);
  // x/7 : uniquement weekly-reward-count ; la barre est décorative (progression dans l'intitulé de la case)
  assert.strictEqual((render.match(/\$\{Math\.min\(n, total\)\}\/\$\{total\}/g) || []).length, 1);
  assert.match(render, /count\.className = 'weekly-reward-count';/);
  assert.match(render, /bar\.setAttribute\('aria-hidden', 'true'\);/);
  assert.match(render, /tile\.setAttribute\('aria-label', `\$\{title\.textContent\} — \$\{sub\.textContent\} — \$\{t\('collection\.reward_progress'/);
  // Case secrète toujours au-dessus des cartes et hors compteur ; fiche inchangée (règle seule avant 7/7)
  assert.ok(render.indexOf('_weeklyRewardTile(g, n)') < render.indexOf("list.className = 'collection-series-grid'"));
  assert.match(main, /story: trophy \? \(_badgeText\(trophy\.descs\) \|\| t\('collection\.reward_unlocked'\)\)/);
});

test('règles déplacées dans le ? « Collection de la semaine » (5 langues), textes courts de la case', () => {
  const c = i18n();
  for (const lang of LANGS) {
    const more2 = c.I18n.get('help.topics.weekly.more2', lang);
    assert.ok(more2 && more2 !== 'help.topics.weekly.more2' && /7/.test(more2), `${lang} more2`);
    assert.ok(/7/.test(c.I18n.get('help.topics.weekly.short', lang)), `${lang} short`);
    for (const k of ['reward_label', 'reward_to_unlock', 'reward_done_short', 'reward_unlocked_short', 'rarity_pop_count',
      'rarity_def_commun', 'rarity_def_peu_commun', 'rarity_def_rare', 'rarity_def_epique', 'rarity_def_legendaire']) {
      assert.ok(c.I18n.has(`collection.${k}`, lang), `${lang} collection.${k}`);
    }
    // Case mince : textes courts (une ligne sur 320 px)
    assert.ok(c.I18n.get('collection.reward_to_unlock', lang).length <= 20, `${lang} reward_to_unlock court`);
    assert.doesNotMatch(c.I18n.get('collection.reward_label', lang), /🎁/);
  }
  c.I18n.setLang('fr');
  assert.match(c.I18n.get('help.topics.weekly.short', 'fr'), /un seul exemplaire : aucun double/);
  assert.match(c.I18n.get('help.topics.weekly.more2', 'fr'), /du lundi au dimanche/);
});

test('pastilles : même module pour la semaine et le mois, bulle unique, clavier (Échap) et appui ailleurs', () => {
  const main = read('public/js/main.js');
  assert.match(main, /_initRarityChips\(\);/);
  assert.match(main, /RarityUi\.popoverHtml\(chip\.dataset\.rarity, Number\(chip\.dataset\.found\), Number\(chip\.dataset\.total\), t, escapeHtml\)/);
  assert.match(main, /if \(e\.key === 'Escape' && document\.querySelector\('\.rar-pop'\)\) _closeRarityPop\(true\);\n  \}, true\);/);
  assert.match(main, /pop\.setAttribute\('role', 'status'\);/);
  // Le mois réutilise le même rendu
  assert.match(main, /<div class="collection-rarity">\$\{RarityUi\.summaryHtml\(ev\.items\.filter\(i => !i\.retired\)/);
  const css = read('public/css/style.css');
  assert.match(css, /\.rar-chip \{[^}]*min-width: 44px; min-height: 36px;/);
  assert.match(css, /\.weekly-reward \{[^}]*min-height: 48px;/);
});
