/**
 * Boutique en rayons exclusifs (#134, GO UX du propriétaire du 18/12/2026) : vrais onglets Matériaux / Runes / Bombes /
 * Pioche / Gemmes / Boosts, un seul contenu visible, liste extensible ; accès directs (bombe grisée, rune, recharge de
 * pioche, village/monuments, promotion des gemmes, guide des boutiques) ouvrent le bon rayon ; solde utile au rayon ;
 * aucun onglet du bas surligné quand une vue de l'en-tête est ouverte ; textes FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const main = read('public/js/main.js'), css = read('public/css/style.css'), i18n = read('public/js/i18n.js');
const body = name => main.slice(main.indexOf(`function ${name}(`), main.indexOf('\n}\n', main.indexOf(`function ${name}(`)));

test('rayons : liste ordonnée et extensible, un seul panneau rendu', () => {
  const list = main.slice(main.indexOf('const SHOP_TABS = ['), main.indexOf('];', main.indexOf('const SHOP_TABS = [')));
  const ids = [...list.matchAll(/\{ id: '([a-z]+)'/g)].map(m => m[1]);
  assert.deepStrictEqual(ids, ['materials', 'runes', 'bombs', 'chests', 'pickaxe', 'gems', 'boosts']);   // #155 : 📦 Coffres
  const r = body('renderShop');
  assert.match(r, /role="tablist"/);
  assert.match(r, /role="tab"/);
  assert.match(r, /aria-selected="\$\{on\}"/);
  assert.strictEqual((r.match(/role="tabpanel"/g) || []).length, 1, 'un seul panneau dans le DOM');
  assert.doesNotMatch(r, /href="#shop-/, 'plus d\'ancres dans une longue page');
  assert.match(r, /_renderShopPanel\(container, active\)/);
  // Seul le rayon actif interroge son module (pas trois chargements à chaque ouverture)
  const p = body('_renderShopPanel');
  for (const [id, fn] of [['materials', '_renderMaterialShop'], ['runes', '_renderRuneShop'], ['bombs', '_renderBombShop']]) {
    assert.match(p, new RegExp(`if \\(id === '${id}'\\) ${fn}\\(container\\)`));
  }
});

test('rayons asynchrones révélés par le serveur ; rayon refusé → premier rayon disponible', () => {
  const st = body('_shopTabState');
  assert.match(st, /if \(!_account \|\| !m\) return false;/, 'invité : rayons serveur absents');
  assert.match(st, /m\.isOpen\(\)/);
  const r = body('renderShop');
  assert.match(r, /m\.access\(_apiFetch\)\.then/);
  assert.match(r, /if \(b\) b\.hidden = !ok;/);
  const res = body('_resolveShopTab');
  assert.match(res, /_shopTabReq && usable\(_shopTabReq\)/);
  assert.match(res, /_shopTab && usable\(_shopTab\)/);
});

test('clavier : flèches, Début et Fin parmi les rayons visibles', () => {
  const r = body('renderShop');
  for (const k of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(r.includes(`'${k}'`), k);
  assert.match(r, /\[data-shop-tab\]:not\(\[hidden\]\)/);
});

test('accès directs : chaque raccourci ouvre son rayon, retour par le même chemin que 🛒', () => {
  assert.match(body('_openShopTab'), /_toggleHeaderView\('shop'\)/);
  assert.match(body('_openBombShop'), /_openShopTab\('bombs'\)/);
  assert.match(main, /getElementById\('btn-pick-refill'\)\.addEventListener\('click', \(\) => _openShopTab\('pickaxe'\)\)/);
  assert.match(main, /getElementById\('rune-hud'\)[\s\S]{0,80}_openShopTab\('runes'\)/);
  assert.match(body('_goToShop'), /_openShopTab\('gems'\)/);
  assert.match(read('public/js/ads.js'), /_openShopTab\('gems'\)/);
  // Village / monuments : quantité préremplie conservée, rayon Matériaux
  const ms = read('public/js/materialShop.js');
  const open = ms.slice(ms.indexOf('function open('), ms.indexOf('function poolOf('));
  assert.match(open, /focusReq = \{ item, qty: n/);
  assert.match(open, /_openShopTab\('materials'\)/);
  // switchView('shop', { shopTab }) reste possible
  assert.match(body('switchView'), /if \(opts\.shopTab\) _shopTabReq = opts\.shopTab;/);
});

test('solde utile au rayon, sans libellés redondants', () => {
  const bal = body('_shopBalanceHtml');
  assert.match(bal, /cur === 'coins' \? coins : cur === 'gems' \? gems : cur === 'both' \? coins \+ gems : ''/);
  assert.match(bal, /NumFmt\.coinsExact\(GameState\.coinsCents\)/);
  const r = body('renderShop');
  assert.doesNotMatch(r, /shop-balance-sub|section-divider/, 'ni « Solde actuel » ni second titre répétant l\'onglet');
  assert.doesNotMatch(body('_pickaxeShopHtml'), /t\('pickaxe\.shop_section'\)/);
  // Guide des boutiques et mention des paiements : rayon Gemmes seulement (et Boosts pour la mention)
  const panel = body('_shopPanelHtml');
  assert.match(panel, /if \(id === 'gems'\) return `\$\{_shopGuideHtml\('gems'\)\}/);
});

test('vue de l\'en-tête ouverte : aucun onglet du bas surligné (onglet d\'origine gardé pour le retour)', () => {
  assert.match(body('switchView'), /getElementById\('bottom-nav'\)\?\.classList\.toggle\('hdr-view-open', viewId in HEADER_VIEWS\)/);
  assert.match(css, /#bottom-nav\.hdr-view-open \.nav-btn\.active \{ color: var\(--muted\); \}/);
  assert.match(css, /#bottom-nav\.hdr-view-open \.nav-btn\.active::before \{ display: none; \}/);
  // Le retour lit toujours l'onglet .active : il n'est pas retiré
  assert.match(body('_toggleHeaderView'), /document\.querySelector\('\.nav-btn\.active'\)/);
});

test('textes des onglets en fr, en, nl, es ; barre sans défilement latéral', () => {
  // Bloc shop de chaque langue (alignement propre à ce bloc)
  for (const k of ['tabs_aria', 'tab_pickaxe']) assert.strictEqual((i18n.match(new RegExp(`\\n {8}${k}: {2,}'[^']+',\\n`, 'g')) || []).length, 4, k);
  for (const v of ['Rayons de la boutique', 'Shop sections', 'Winkelafdelingen', 'Secciones de la tienda']) assert.ok(i18n.includes(`'${v}'`), v);
  assert.doesNotMatch(css.match(/\n\.shop-tabs \{[^}]*\}/)[0], /overflow-x|nowrap/, 'aucun défilement latéral (#208)');
  assert.match(css, /\.shop-tab \{[\s\S]*?min-height: 44px;/);
});

test('outil d\'étude des barèmes : refuse la base de production', () => {
  const sim = read('tools/balance/material-price-134-sim.js');
  assert.match(sim, /server\\\/data\\\/dig\\\.sqlite\$/);
  assert.match(sim, /fs\.copyFileSync\(src, tmp\)/);
});
