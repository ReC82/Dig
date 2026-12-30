/**
 * Interface du jeu et bloqueurs de publicité (ticket #46).
 *
 * Le bouton « Doubler la récompense » portait la classe `ad-btn` : la règle cosmétique générique
 * `##.ad-btn` d'EasyList (uBlock Origin, AdBlock, Adblock Plus, Brave…) le masquait sur les
 * ordinateurs équipés d'un bloqueur, alors qu'il restait visible sur téléphone.
 * Les identifiants et classes de l'interface du jeu ne doivent donc contenir aucun segment
 * « publicitaire » (ad, ads, advert, sponsor, promo…), que ces listes visent largement.
 * Même cause au #273 : `adv-box` (« Partir à l'aventure ») ; tout le code joueur est donc contrôlé, y compris les noms créés en JavaScript.
 * Seule la bannière publicitaire réelle (#45, créée par public/js/ads.js) peut en porter.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const AD_SEGMENT = /^(ad|ads|adv|advert|adverts|advertising|advertisement|sponsor|sponsored|promo|promoted|pub)$/i;
const isAdLike = name => name.split(/[-_]/).some(seg => AD_SEGMENT.test(seg));

test('index.html : aucun id ni classe de l\'interface ne ressemble à de la publicité', () => {
  const html = read('public/index.html');
  const names = new Set();
  for (const m of html.matchAll(/\b(?:id|class)="([^"]+)"/g)) for (const n of m[1].split(/\s+/)) names.add(n);
  assert.ok(names.size > 50, 'analyse de index.html incomplète');
  assert.deepStrictEqual([...names].filter(isAdLike), []);
});

test('style.css / main.js / monetization.js : aucun sélecteur publicitaire pour l\'interface du jeu', () => {
  const css = read('public/css/style.css')
    // la bannière réelle (#45), sa demande de consentement et son réglage gardent leurs noms
    .replace(/[#.](?:ad-consent[\w-]*|settings-ad-[\w-]+)\b/g, '');
  const sel = [...css.matchAll(/[#.]([a-zA-Z][\w-]*)/g)].map(m => m[1]);
  assert.deepStrictEqual([...new Set(sel.filter(isAdLike))], []);
  for (const f of ['public/js/main.js', 'public/js/monetization.js']) {
    const js = read(f);
    const ids = [...js.matchAll(/getElementById\(\s*['"]([\w-]+)['"]/g), ...js.matchAll(/querySelector(?:All)?\(\s*['"][#.]([\w-]+)/g)].map(m => m[1]);
    assert.deepStrictEqual([...new Set(ids.filter(isAdLike))], [], f);
  }
});

test('tout le code joueur : aucun nom composé publicitaire, même créé en JavaScript (#273)', () => {
  // Une classe posée par script (`el('div', 'wc-box adv-box')`) est masquée comme une autre : le voile reste, le contenu disparaît
  const files = ['js', 'css'].flatMap(d => fs.readdirSync(path.join(ROOT, 'public', d)).filter(f => /\.(js|css)$/.test(f)).map(f => `public/${d}/${f}`))
    .filter(f => !['public/js/ads.js', 'public/js/i18n.js'].includes(f));   // régie réelle (#45) ; textes traduits
  assert.ok(files.length > 80, 'fichiers joueurs introuvables');
  const OK = new Set(['is-adv', 'trd-pub']);   // état « en aventure » et formulaire d'échange : visés par aucune liste (contrôle du 30/12/2026)
  const bad = [];
  for (const f of files) {
    const src = read(f).replace(/[#.]?(?:ad-consent[\w-]*|settings-ad-[\w-]+)/g, '');
    for (const m of src.matchAll(/(?<![\w/-])[a-zA-Z][\w]*(?:-[\w]+)+/g)) if (isAdLike(m[0]) && !OK.has(m[0])) bad.push(`${f} : ${m[0]}`);
  }
  assert.deepStrictEqual([...new Set(bad)], []);
});

test('bouton bonus et sa modale : noms neutres présents et reliés', () => {
  const html = read('public/index.html');
  assert.match(html, /<button id="btn-bonus-boost" class="bonus-btn"/);
  assert.match(html, /<div id="bonus-modal" hidden role="dialog" aria-modal="true" aria-labelledby="bonus-card-title">/);
  assert.match(html, /id="bonus-card-title"/);
  for (const id of ['bonus-timer', 'bonus-countdown', 'btn-close-bonus', 'btn-skip-bonus', 'bonus-bar-fill']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  const main = read('public/js/main.js');
  assert.match(main, /getElementById\('btn-bonus-boost'\)\.addEventListener\('click'/);
  assert.match(main, /dataset\.bonusState = 'ready'/);
  const css = read('public/css/style.css');
  for (const s of ['ready', 'cooldown', 'used']) assert.match(css, new RegExp(`\\.bonus-btn\\[data-bonus-state="${s}"\\]`));
});
