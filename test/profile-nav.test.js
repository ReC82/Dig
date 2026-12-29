'use strict';
/**
 * #63 / #194 — En-tête joueur : un seul bouton « personne » → Profil ; les Paramètres (vue distincte) s'ouvrent depuis le Profil.
 * Contrôles statiques ; le parcours réel (PC 1280×900, smartphone 390×844) est dans
 * test/e2e/profile-settings.e2e.js (serveur de test uniquement).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('public/index.html');
const main = read('public/js/main.js');
const fnBody = name => {
  const start = main.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  const next = main.indexOf('\nfunction ', start + 10);
  const nextAsync = main.indexOf('\nasync function ', start + 10);
  return main.slice(start, Math.min(...[next, nextAsync].filter(i => i > 0)));
};

test('en-tête : trophée et Profil à droite, deux vues distinctes, Paramètres visibles dès l\'Aperçu (#194)', () => {
  assert.match(html, /<div id="view-profile" class="view hidden"><\/div>/);
  assert.match(html, /<div id="view-settings" class="view hidden"><\/div>/);
  assert.match(html, /<button id="btn-account"[^>]*aria-controls="view-profile"/);
  const right = html.slice(html.indexOf('<div class="header-btns">'), html.indexOf('</header>'));
  assert.deepStrictEqual(right.match(/<button id="[^"]+"/g), ['<button id="btn-season"', '<button id="btn-account"'], 'trophée Saison (#231) puis Profil, rien d\'autre');
  assert.doesNotMatch(html + main, /['"]btn-settings['"]/);
  assert.match(main, /getElementById\('btn-account'\)\.addEventListener\('click', \(\) => _toggleHeaderView\('profile'\)\)/);
  const go = /row\('data-profile-go="settings" id="prof-row-settings"'/;
  assert.match(fnBody('_profileOverviewHtml'), /_profileRow\('data-profile-go="settings" id="prof-row-settings"'/, 'Aperçu');
  assert.match(fnBody('_profileAccountHtml'), go, 'Compte');
});

test('navigation : les vues d\'en-tête laissent l\'onglet du bas intact (retour sans perdre le bloc)', () => {
  const sw = fnBody('switchView');
  // #134 (17/12) : la Boutique est aussi une vue de l'en-tête (bouton 🛒 à côté de la cloche)
  assert.match(main, /const HEADER_VIEWS = \{ profile: 'btn-account', settings: 'btn-account', shop: 'btn-shop', season: 'btn-season' \};/);
  assert.match(sw, /if \(!\(viewId in HEADER_VIEWS\)\)/);
  assert.match(sw, /setAttribute\('aria-current', viewId === 'settings' \? 'true' : 'page'\)/);
  assert.match(sw, /if \(viewId === 'profile'\) \{[\s\S]{0,160}renderProfile\(\{ tab: opts\.profileTab \|\| 'overview'/);   // #115 : Aperçu par défaut
  const toggle = fnBody('_toggleHeaderView');
  assert.match(toggle, /if \(isViewActive\(viewId\)\) \{ switchView\(_previousView, \{ keepCollectionTab: true \}\); return; \}/);   // #114 : onglet de Collection conservé au retour
  assert.match(toggle, /_previousView = activeBtn \? activeBtn\.dataset\.view : 'dig';/);
  // #194 : ouverts depuis le Profil, les Paramètres y ramènent (bouton Retour et Retour du téléphone) ; lien direct : onglet
  assert.match(sw, /if \(viewId !== 'settings'\) _settingsFrom = null;/);
  assert.match(fnBody('_viewStack'), /view === 'settings' && _settingsFrom\) return \[\.\.\._viewStack\('profile'\), view\]/);
  assert.match(main, /getElementById\('btn-settings-back'\)\s*\.addEventListener\('click', \(\) => _viewBack\('settings'\)\)/);
  // Langue changée ou compte relu : la vue Profil ouverte est re-rendue
  assert.match(main, /if \(isViewActive\('profile'\)\)\s+renderProfile\(\);/);
});

test('Profil : lecture seule, sans réglage du compte ; Paramètres : sans statistiques du profil', () => {
  // #115 : le Profil est rendu par plusieurs fonctions (Aperçu, Badges, Compte) : toute la section est contrôlée
  const profile = main.slice(main.indexOf('// ── Rendu profil (#63'), main.indexOf('// ── Compte Discord lié'));
  for (const forbidden of [/<input/, /<form/, /password/i, /btn-account-logout/, /lang-picker/, /notif-history/, /_account\.email\b|acc\.email\b/]) {
    assert.doesNotMatch(profile, forbidden, `Profil : ${forbidden}`);
  }
  assert.match(profile, /escapeHtml\(name\)/, 'pseudo échappé');
  assert.match(profile, /_pointsData \?/, 'points de saison seulement s\'ils sont déjà chargés (aucun appel en plus)');
  assert.match(profile, /PROFILE_BADGES_TTL/, 'décompte des badges gardé une minute');
  const settings = fnBody('renderSettings');
  assert.doesNotMatch(settings, /profile-|GameState\.stats/);
  for (const kept of ['_accountSectionHtml()', 'lang-picker', 'notif-history', 'DigAds.settingsSectionHtml()', '/legal/confidentialite']) {
    assert.ok(settings.includes(kept), `Paramètres conserve ${kept}`);
  }
});

test('textes du Profil : mêmes clés en fr, en, nl et es ; libellé du bouton « Profil »', () => {
  const ctx = { console, Intl, URLSearchParams, location: { search: '' },
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}) } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  const keys = (read('public/js/i18n.js').match(/^      profile: \{[\s\S]*?^      \},/m)[0].match(/^        (\w+):/gm) || [])
    .map(k => k.trim().slice(0, -1));
  assert.ok(keys.length >= 20, keys.join());
  const expected = { fr: 'Profil', en: 'Profile', nl: 'Profiel', es: 'Perfil' };
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    ctx.I18n.setLang(lang);
    assert.strictEqual(ctx.t('account.header_aria'), expected[lang], lang);
    assert.strictEqual(ctx.t('profile.title'), expected[lang], lang);
    for (const k of keys) assert.notStrictEqual(ctx.t(`profile.${k}`), `profile.${k}`, `${lang} profile.${k}`);
    if (lang !== 'fr') assert.notStrictEqual(ctx.t('profile.public_info'), (ctx.I18n.setLang('fr'), ctx.t('profile.public_info')));
    ctx.I18n.setLang(lang);
    assert.match(ctx.t('profile.member_since', { date: 'X' }), /X/);
  }
});

test('bandeau bêta : statut et croix, sans bouton de signalement ; formulaire gardé dans Paramètres (#194)', () => {
  const beta = read('public/js/beta.js');
  const banner = beta.slice(beta.indexOf('function _renderBanner'), beta.indexOf('// ── Paramètres'));
  assert.match(banner, /t\('beta\.banner'\)/);
  assert.match(banner, /t\('beta\.banner_close'\)/);
  assert.doesNotMatch(banner, /openReport|banner_report/);
  assert.match(beta, /querySelector\('#btn-beta-report'\)\?\.addEventListener\('click', openReport\)/);
  assert.match(fnBody('renderSettings'), /DigBeta\.settingsSectionHtml\(\)/);
});

test('CSS : liens du Profil ≥ 44 px, bouton d\'en-tête actif visible', () => {
  const css = read('public/css/style.css');
  assert.match(css.match(/\.profile-link \{[\s\S]*?\}/)[0], /min-height: 44px;/);
  assert.match(css, /\.header-btns button\.is-active \{/);
});
