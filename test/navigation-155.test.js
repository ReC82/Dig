/**
 * #155 — refonte de la navigation (recette du propriétaire du 19/12) : Amélios = progression du minage seulement ;
 * coffres de saison → Boutique (rayon 📦 Coffres) ; objectifs personnels → Quotidien (section repliée, distincte des
 * missions) ; Compagnies → Saison ; réinitialisation → Paramètres (zone repliée, même confirmation). Six entrées en
 * bas (cinq depuis #231), aucun changement d'économie.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('public/index.html'), main = read('public/js/main.js'), i18n = read('public/js/i18n.js');
const companies = read('public/js/companies.js'), news = read('server/news.js');
const body = name => main.slice(main.indexOf(`function ${name}(`), main.indexOf('\n}\n', main.indexOf(`function ${name}(`)));

test('cinq entrées en bas, village au centre ; Saison dans l\'en-tête (#231)', () => {
  const nav = html.slice(html.indexOf('<nav id="bottom-nav"'), html.indexOf('</nav>'));
  const views = [...nav.matchAll(/data-view="(\w+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(views, ['dig', 'upgrades', 'village', 'collection', 'daily']);
  assert.doesNotMatch(nav, /badge-season/);
  assert.match(html, /<button id="btn-season"[\s\S]{0,600}?id="badge-season"[\s\S]{0,60}?<\/button>/, 'pastille Saison (invitation de compagnie) sur le trophée');
});

test('Saison ouverte par le trophée (#231) : vue de l\'en-tête, retour vers elle depuis Profil et Boutique', () => {
  assert.match(main, /getElementById\('btn-season'\)\.addEventListener\('click', \(\) => _toggleHeaderView\('season'\)\)/);
  assert.match(body('_updateSeasonNavDot'), /getElementById\('btn-season'\)/);
  assert.match(read('public/js/discover.js'), /companies: \{ path: \['hdr:season', 'season:duo'\]/);
  assert.match(html, /id="btn-season"[^>]*data-disc-node="hdr:season"/);
  assert.match(read('public/js/tutorial.js'), /id: 'ranking', targets: \['#btn-season'\]/);
  // Pile de retour réelle, exécutée hors navigateur
  const run = (tab, over, view) => new Function('HEADER_VIEWS', '_settingsFrom', '_villageBack', '_overSeason', '_navTab',
    `${body('_viewStack')}\n}\nreturn _viewStack(${JSON.stringify(view)});`)({ profile: 1, settings: 1, shop: 1, season: 1 }, null, 'dig', over, () => tab);
  assert.deepStrictEqual(run('collection', false, 'season'), ['collection', 'season']);
  assert.deepStrictEqual(run('dig', true, 'profile'), ['season', 'profile']);
  assert.deepStrictEqual(run('upgrades', true, 'shop'), ['upgrades', 'season', 'shop']);
  assert.deepStrictEqual(run('village', false, 'season'), ['village', 'season']);
});

test('Amélios : uniquement la liste des améliorations', () => {
  const v = html.slice(html.indexOf('<div id="view-upgrades"'), html.indexOf('<!-- Vue Collection -->'));
  assert.match(v, /id="upgrades-list"/);
  for (const id of ['shop-chests-list', 'shop-guide-chests', 'quests-list', 'btn-reset']) assert.ok(!v.includes(id), id);
  const sw = main.slice(main.indexOf("if (viewId === 'upgrades') {"), main.indexOf("if (viewId === 'collection') {"));
  assert.ok(!/renderShopChests|renderQuests/.test(sw));
});

test('coffres : rayon 📦 Coffres de la Boutique, mêmes achats, accessible aux invités', () => {
  const tab = main.match(/\{ id: 'chests',\s+async: false[^\n]*\}/);
  assert.ok(tab, 'rayon synchrone (aucun compte nécessaire)');
  assert.ok(!/ok:/.test(tab[0]), 'toujours visible');
  assert.match(body('_renderShopPanel'), /if \(id === 'chests'\) renderShopChests\(\);/);
  assert.match(body('_goToShop'), /_openShopTab\('chests'\)/);
  assert.match(body('_shopGuideHtml'), /where: t\('nav\.shop'\) \},\n/);
  // Lien des annonces (changelog/panel) vers ce rayon
  assert.match(news, /const APP_LINKS = \[[^\]]*'chests'\]/);
  assert.match(body('_whatsNewGo'), /link === 'chests'\) \{ _openShopTab\('chests'\)/);
  assert.strictEqual(JSON.parse(read('server/content/changelog/2026-12-20-coffres-boutique-bombes-runes.json')).link, 'chests');
  assert.strictEqual((i18n.match(/wn_open_chests: '/g) || []).length, 4);
  // Achat inchangé : même fonction serveur, même table, mêmes limites
  assert.match(body('openShopChest'), /\/api\/me\/shop\/chest\/open/);
});

test('objectifs : onglet du Quotidien après Jour et Semaine (#217), compteur compact', () => {
  const d = body('renderDaily');
  const iMissions = d.indexOf('daily-missions-list'), iObj = d.indexOf('daily-panel-goals');
  assert.ok(iMissions > 0 && iObj > iMissions, 'objectifs sous les missions, section distincte');
  assert.match(body('_dailyTabs'), /\['day', 'week', 'goals'\]/);
  assert.match(d, /renderQuests\(\);/);
  assert.match(body('_renderDailyTabCounts'), /\/\$\{Quests\.DEFS\.length\}`/);
  assert.match(body('handleQuestsCompleted'), /isViewActive\('daily'\)\) renderQuests\(\)/);
});

test('réinitialisation : Paramètres → zone repliée, même confirmation', () => {
  const s = body('renderSettings');
  assert.match(s, /<details class="settings-section settings-danger" id="settings-danger">[\s\S]*id="btn-reset"/);
  assert.match(s, /#btn-reset'\)\?\.addEventListener\('click', _onResetClick\)/);
  assert.match(body('_onResetClick'), /if \(!confirm\(t\('ui\.confirm_reset'\)\)\) return;\n  Save\.reset\(\);/);
  for (const k of ['danger_title', 'reset_hint']) assert.strictEqual((i18n.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
});

test('Compagnies : bouton 👥 dans l\'écran Saison, plus sur l\'écran de minage', () => {
  assert.ok(!/getElementById\('block-container'\)/.test(companies), 'plus de bouton flottant sur le minage');
  assert.match(companies, /function mountEntry\(host\)/);
  assert.match(body('renderSeasonView'), /<span class="season-co-slot" id="season-co-slot"><\/span>/);
  assert.match(body('renderSeasonView'), /DigCompanies\.mountEntry\(document\.getElementById\('season-co-slot'\)\)/);
  assert.match(main, /onAlert: on => \{ if \(on\) setNavBadge\('season'\); else clearNavBadge\('season'\); \}/);
});

test('aide : coffres dans la Boutique, objectifs dans Quotidien (4 langues)', () => {
  assert.match(read('public/js/help.js'), /tab_shop: t\('nav\.shop_aria'\)/);
  assert.strictEqual((i18n.match(/\{tab_shop\}/g) || []).length, 4);
  assert.ok(!/même page propose aussi les coffres|same page also offers season chests/.test(i18n));
});
