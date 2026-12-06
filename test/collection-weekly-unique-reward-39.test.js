/**
 * #39 — décisions du propriétaire du 05/12 (soir) :
 *  1. collection hebdomadaire = 7 objets DISTINCTS, au plus 1 exemplaire par joueur : aucun tirage
 *     (client, chance croissante serveur, coffres) ne redonne un objet déjà trouvé ni ne crée de copie ;
 *  2. grande case « 🎁 Récompense secrète » au-dessus des 7 cartes, hors compteur x/7, qui explique la
 *     règle sans rien révéler (nature, effet, montant) ; à 7/7, le trophée #100 s'affiche s'il existe ;
 *  3. « 7 objets différents à découvrir · un seul exemplaire de chacun » ; ×1/×2/×3 seulement pour les
 *     souvenirs du mois, ×1 explicite ;
 *  4. plus de liens d'ancrage en tête de Collection, un ? d'aide partagé (DigHelp) par rubrique.
 * Parcours Chromium : test/e2e/collection-weekly-reward-39.e2e.js.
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

function loadCollection(seasonId) {
  const ctx = { Math: Object.create(Math), t: k => k, console, I18n: { getCurrent: () => 'fr' } };
  ctx.GameState = { collection: [], collectionMeta: {}, seasonStats: { seasonId } };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/collection.js')}\n;this.Collection = Collection;`, ctx);
  return ctx;
}

test('tirage client : un objet hebdomadaire déjà trouvé n\'est plus jamais tiré, aucune copie (n reste 1)', () => {
  const c = loadCollection(49);
  c.Collection.SERIES = [{ id: 'w49', seasonId: 49, active: true }];
  c.Collection.FINDS = Array.from({ length: 7 }, (_, i) => ({ id: `w49_${i}`, seriesId: 'w49', chance: 1, minDepth: 0, dropFrom: ['pierre'] }));
  const found = [];
  for (let k = 0; k < 20; k++) {   // chance 100 % : 7 objets différents, puis plus rien
    const f = c.Collection.tryDrop({ category: 'pierre' }, 10, () => 0);
    if (f) found.push(f.id);
  }
  assert.strictEqual(found.length, 7);
  assert.strictEqual(new Set(found).size, 7);
  assert.strictEqual(c.GameState.collection.length, 7);
  for (const id of found) assert.strictEqual(c.GameState.collectionMeta[id].n, 1);
  // Ajout forcé d'un objet possédé (coffre, réponse serveur rejouée) : refusé, rien ne change
  assert.strictEqual(c.Collection.add('w49_0'), false);
  assert.strictEqual(c.Collection.addServerFinds([{ itemId: 'w49_1' }]).length, 0);
  assert.strictEqual(c.GameState.collection.length, 7);
  assert.strictEqual(c.GameState.collectionMeta.w49_0.n, 1);
});

test('tirages serveur : chance croissante et coffres ignorent un objet déjà possédé', () => {
  const pity = read('server/collectionPity.js');
  assert.match(pity, /if \(owned\.has\(it\.id\) \|\| depth < it\.drop\.minDepth\) continue;/);
  assert.match(pity, /WHERE collection_pity\.found_at IS NULL/);   // un objet trouvé n'est jamais retrouvé
  const chest = read('server/chestShop.js');
  assert.match(chest, /entry\.type === 'collection'/);
  assert.match(chest, /const have\s+= Array\.isArray\(data\.collection\)/);
});

test('textes FR/EN/NL/ES/IT : règle d\'unicité, case secrète, ×1 — traduits, sans rien révéler de la récompense', () => {
  const c = i18n();
  const keys = ['collection.week_unique', 'collection.reward_title', 'collection.reward_locked', 'collection.reward_progress',
    'collection.reward_complete', 'collection.reward_unlocked', 'collection.reward_story', 'collection.reward_complete_story',
    'collection.reward_note', 'events.owned_one', 'help.topics.weekly.title', 'help.topics.weekly.short',
    'help.topics.monthly.title', 'help.topics.monthly.short'];
  for (const lang of LANGS) {
    for (const k of keys) {
      const v = c.I18n.get(k, lang);
      assert.ok(typeof v === 'string' && v.length > 3, `${lang} ${k}`);
      if (lang !== 'fr' && !/owned_one|reward_progress/.test(k)) assert.notStrictEqual(v, c.I18n.get(k, 'fr'), `${lang} ${k} traduit`);
    }
    // La case secrète ne dit jamais ce qu'elle contient : ni fragment, ni bonus, ni pourcentage, ni gemme, ni chiffre
    for (const k of keys.filter(k => /reward_/.test(k))) {
      const v = c.I18n.get(k, lang).replace(/\{\w+\}/g, '');
      assert.doesNotMatch(v, /fragment|frammento|bonus|bonificaci|%|gem|\d/i, `${lang} ${k} : ${v}`);
    }
    assert.match(c.I18n.get('events.owned_one', lang), /×1$/);
  }
  c.I18n.setLang('fr');
  assert.strictEqual(c.t('collection.week_unique', { total: 7 }), '7 objets différents à découvrir · un seul exemplaire de chacun');
  assert.match(c.I18n.get('help.topics.weekly.short', 'fr'), /aucun double/);
  assert.match(c.I18n.get('help.topics.weekly.short', 'fr'), /récompense secrète/);
  assert.match(c.I18n.get('help.topics.monthly.short', 'fr'), /×1, ×2, ×3…, dans une limite par type/);
  assert.match(c.I18n.get('help.topics.monthly.short', 'fr'), /bonus permanent : il ne disparaît pas/);
  assert.match(c.I18n.get('help.topics.monthly.more3', 'fr'), /pas encore ouverts/);
});

test('aide : un ? partagé (DigHelp) à côté de chaque titre, plus de liens d\'ancrage en tête de Collection', () => {
  const html = read('public/index.html');
  const main = read('public/js/main.js');
  const help = read('public/js/help.js');
  assert.doesNotMatch(html, /collection-guide/);
  assert.doesNotMatch(main, /collection-guide|cg-item|_syncSouvenirsGuide/);
  assert.match(help, /\['weekly', '📅'\], \['monthly', '🎉'\]/);
  assert.match(main, /weekHead\.insertAdjacentHTML\('beforeend', DigHelp\.tipHtml\('weekly'\)\)/);
  assert.match(main, /DigHelp\.tipHtml\('monthly'\)/);
  // #114 : le titre du mois en cours est le nom de l'événement (« 🎄 Noël… · 11/31 ») ; « Souvenirs du mois »
  // (pictogramme #67 conservé) ne sert plus que lorsqu'aucun événement n'est en cours
  assert.match(main, /data-month-head="1">\$\{UiIcons\.lead\('evenements', escapeHtml\(t\('collection\.month_title'\)\)\)\}/);
});

test('case secrète : au-dessus des cartes, hors compteur, aucune donnée de récompense côté client avant #100', () => {
  const main = read('public/js/main.js');
  const tileAt = main.indexOf('section.appendChild(_weeklyRewardTile(g, n))');
  const gridAt = main.indexOf("list.className = 'collection-series-grid'");
  assert.ok(tileAt > 0 && gridAt > tileAt, 'case insérée avant la grille des 7 cartes');
  // Compteur x/7 et légende de rareté calculés sur les seuls objets de la série (la case n'est pas un objet)
  assert.match(main, /const n = g\.items\.filter\(f => owned\(f\.id\)\)\.length;/);
  assert.match(main, /RarityUi\.summaryHtml\(g\.items\.map/);
  // Contenu réel seulement via le trophée attribué (#100) ; sinon textes génériques
  // (#100 livré : le trophée n'existe qu'après un 7/7 réel côté serveur, il fait foi sur la case)
  assert.match(main, /const trophy = _weeklyTrophy\(g\.series\);\n  if \(trophy\) n = total;/);
  assert.match(main, /GameState\.weeklyTrophies/);
  // Fiche d'un objet de collection : plus de « Quantité » (un seul exemplaire)
  assert.doesNotMatch(main, /collection\.quantity/);
});

test('souvenirs du mois : ×1 explicite sur la carte et la fiche, ×N au-delà', () => {
  const c = i18n();
  const main = read('public/js/main.js');
  const a = main.indexOf('function _ownedLabel(qty)');
  const b = main.indexOf('\n}\n', a) + 3;
  vm.runInContext(main.slice(a, b) + '\nthis._ownedLabel = _ownedLabel;', c);
  c.I18n.setLang('fr');
  assert.strictEqual(c._ownedLabel(1), 'Possédé ×1');
  assert.strictEqual(c._ownedLabel(undefined), 'Possédé ×1');
  assert.strictEqual(c._ownedLabel(3), 'Possédé ×3 · doubles disponibles ×2');
  assert.match(main, /\(it\.found \? `<span class="find-qty" aria-label="\$\{escapeHtml\(_ownedLabel\(it\.qty\)\)\}">×\$\{Math\.max\(1, Number\(it\.qty\) \|\| 1\)\}<\/span>` : ''\)/);
});
