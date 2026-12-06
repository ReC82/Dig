/**
 * #39 (décision du propriétaire du 05/12) — rareté visible sur les 7 cases de la collection de la
 * semaine, y compris les « ? » : bordure/teinte + libellé texte, légende et compte « trouvés / total »
 * par rareté calculés sur la vraie série publiée. Rien d'autre n'est révélé (nom, image, description,
 * probabilité). Aucune modification du catalogue, des chances, des drops ni des saisons.
 * Module partagé public/js/rarityUi.js (prévu pour l'événement mensuel #56).
 * Parcours Chromium : test/e2e/collection-rarity-public-39.e2e.js.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RarityUi = require('../public/js/rarityUi.js');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function i18n() {
  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n;', ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  return ctx.I18n;
}

const s49 = JSON.parse(read('server/content/weekly-collections/2026-w49-saint-nicolas.json'));

test('compte par rareté sur la vraie série S49 (7 cases), les 5 raretés toujours dans la légende', () => {
  const items = s49.items.map(it => ({ rarity: it.rarity, found: false }));
  assert.strictEqual(items.length, 7);
  const c = RarityUi.counts(items);
  assert.deepStrictEqual(c.map(x => x.rarity), ['commun', 'peu-commun', 'rare', 'epique', 'legendaire']);
  assert.deepStrictEqual(c.map(x => [x.found, x.total]), [[0, 3], [0, 2], [0, 1], [0, 0], [0, 1]]);
  assert.strictEqual(c.reduce((n, x) => n + x.total, 0), 7);
  // Partiellement trouvé
  items[3].found = true; items[6].found = true;   // carotte (commun), crosse (légendaire)
  const c2 = RarityUi.counts(items);
  assert.deepStrictEqual(c2.map(x => [x.found, x.total]), [[1, 3], [0, 2], [0, 1], [0, 0], [1, 1]]);
});

test('rareté inconnue ou absente : repli « commun », jamais une classe arbitraire', () => {
  assert.strictEqual(RarityUi.normalize('mythique'), 'commun');
  assert.strictEqual(RarityUi.normalize(undefined), 'commun');
  assert.strictEqual(RarityUi.cardClass('"><img>'), 'has-rar rar-commun');
  assert.strictEqual(RarityUi.i18nKey('peu-commun'), 'rarity.peu_commun');
});

test('pastilles compactes (06/12) : point + x/y, nom de la rareté dans l\'intitulé et la bulle, aucun nom d\'objet divulgué (FR/EN/NL/ES/IT)', () => {
  const I18n = i18n();
  const items = s49.items.map(it => ({ rarity: it.rarity, found: it.id === 'carotte_ane_nicolas' }));
  const seen = new Set();
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    I18n.setLang(lang);
    assert.strictEqual(I18n.getCurrent(), lang);
    const t = (k, v) => I18n.t(k, v);
    for (const k of ['collection.rarity_summary', 'collection.rarity_count_aria', 'collection.rarity_none_aria', 'collection.rarity_aria']) {
      assert.ok(I18n.has(k, lang), `${lang} ${k}`);
    }
    const html = RarityUi.summaryHtml(items, t, esc);
    // Retour du propriétaire du 06/12 : raretés présentes seulement (S49 : pas d'épique), boutons ≥ cible tactile
    assert.strictEqual((html.match(/<li>/g) || []).length, 4, lang);
    assert.strictEqual((html.match(/<button type="button" class="rar-chip /g) || []).length, 4, lang);
    assert.match(html, /<b>1\/3<\/b>/); assert.match(html, /<b>0\/2<\/b>/); assert.match(html, /<b>0\/1<\/b>/);
    assert.doesNotMatch(html, /rar-epique|rar-absent|—/);
    // Libellé « Commun », « Peu commun »… plus affiché en clair : seulement dans aria-label (jamais la couleur seule)
    const visible = html.replace(/<[^>]+>/g, ' ');
    for (const r of RarityUi.ORDER) assert.ok(!visible.includes(t(RarityUi.i18nKey(r))), `${lang} : libellé ${r} masqué`);
    assert.match(html, /aria-expanded="false"/);
    // Bulle : nom, trouvés / total, définition brève, traduits
    for (const r of RarityUi.ORDER) {
      const pop = RarityUi.popoverHtml(r, 1, 3, t, esc);
      assert.ok(pop.includes(esc(t(RarityUi.i18nKey(r)))), `${lang} bulle ${r}`);
      assert.ok(pop.includes('1/3'), `${lang} bulle compte`);
      assert.ok(!/collection\.rarity_def|\{(found|total)\}/.test(pop), `${lang} bulle ${r} : définition traduite`);
    }
    assert.ok(html.includes(esc(t('collection.rarity_count_aria', { rarity: t('rarity.commun'), found: 1, total: 3 }))), lang);
    assert.ok(!/\{(rarity|found|total)\}/.test(html), `${lang} : variables remplacées`);
    seen.add(html);
    for (const it of s49.items) for (const name of Object.values(it.names || {})) assert.ok(!html.includes(name), `${lang} : ${name}`);
  }
  assert.strictEqual(seen.size, 5, 'un texte par langue');
  I18n.setLang('fr');
  const t = (k, v) => I18n.t(k, v);
  assert.strictEqual(RarityUi.cardLabel('Objet non découvert', 'rare', t), 'Objet non découvert — rareté : Rare');
});

test('jeu : rareté publique seulement pour la collection de la semaine, fiche « ? » sans autre détail', () => {
  const main = read('public/js/main.js');
  assert.match(main, /const publicRarity = week\.includes\(g\);/);
  assert.match(main, /RarityUi\.summaryHtml\(g\.items\.map\(f => \(\{ rarity: f\.rarity, found: owned\(f\.id\) \}\)\), t, escapeHtml\)/);
  assert.match(main, /\(publicRarity \? ' ' \+ RarityUi\.cardClass\(find\.rarity\) : ''\)/);
  assert.match(main, /showFindSheet\(find, g\.series, \{ publicRarity \}\)/);
  // Fiche : rareté publique ; nom, image, histoire et « Pourquoi » restent masqués avant découverte
  assert.match(main, /rarity: isFound \? \(find\.rarity \|\| 'commun'\) : \(opts\.publicRarity \? RarityUi\.normalize\(find\.rarity\) : null\)/);
  assert.match(main, /title: isFound \? Collection\.displayName\(find\) : t\('collection\.unknown_title'\)/);
  assert.match(main, /icon\.textContent = isFound \? find\.icon : '\?'/);
  // Événements mensuels : même module, appliqué depuis #56-P (décision du 05/12) ; script chargé avant main.js
  assert.ok(main.includes("${RarityUi.cardClass(it.rarity)}"));
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/rarityUi.js') > 0 && html.indexOf('js/rarityUi.js') < html.indexOf('js/main.js'));
});

test('couleurs : palette de .rarity-badge, libellé ≥ 4,5:1 et bordure ≥ 3:1 sur tous les fonds', () => {
  const css = read('public/css/style.css');
  const vars = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map(m => [m[1], m[2]]));
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const palette = {};
  for (const m of css.matchAll(/\.has-rar\.rar-([\w-]+)\s*\{\s*--rar:\s*(#[0-9a-f]{6})/gi)) palette[m[1]] = m[2];
  assert.deepStrictEqual(Object.keys(palette), RarityUi.ORDER);
  assert.strictEqual(new Set(Object.values(palette)).size, 5, 'cinq couleurs distinctes');
  assert.strictEqual(palette.epique, vars.purple); assert.strictEqual(palette.legendaire, vars.gold);
  for (const [r, col] of Object.entries(palette)) for (const bg of [vars.surface, vars.surface2, vars.bg]) {
    assert.ok(ratio(col, bg) >= 4.5, `${r} ${col} / ${bg} = ${ratio(col, bg).toFixed(2)}`);
  }
  assert.match(css, /\.find-card\.has-rar:not\(\.found\) \{ border-style: dashed; \}/);
  assert.match(css, /\.find-rar \{[^}]*color: var\(--rar\)/);
});
