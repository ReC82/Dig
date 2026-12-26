/**
 * #120 (retour du propriétaire du 07/12/2026) : un objet de collection (hebdomadaire ou autre) ouvre la même
 * fenêtre de découverte que les souvenirs d'événement mensuels (#56) — image, nom, rareté, collection/saison —
 * seulement sur acquisition réelle (objet ajouté pour la première fois), jamais deux fois, file partagée avec
 * les souvenirs (aucune fenêtre écrasée), fermeture identique, aucun appel serveur d'acquittement.
 * Vraies sections de public/js/main.js et public/js/collection.js exécutées en vm ; aucun taux ni économie touché.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });

function gameWindow() {
  const els = new Map();
  const mk = id => {
    const e = { id, hidden: id === 'discovery-modal', textContent: '', className: '', children: [], focused: 0,
      appendChild(c) { this.children.push(c); }, replaceChildren(...c) { this.children = c; }, append(...c) { this.children.push(...c); },
      focus() { doc.activeElement = this; this.focused++; } };
    els.set(id, e);
    return e;
  };
  const doc = { activeElement: null, getElementById: id => els.get(id) || mk(id), createElement: tag => ({ tag }), contains: () => true,
    documentElement: {}, querySelectorAll: () => [], head: { appendChild: () => {} } };
  const calls = [];
  const ctx = vm.createContext({
    console, Intl, Date, JSON, Math, Object, Array, Number, String, Boolean, Set, Map, Promise, RegExp,
    setTimeout: fn => fn(),
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] },
    location: { search: '', hash: '', pathname: '/', href: 'https://dig.example/' },
    history: { replaceState: () => {} },
    document: doc,
  });
  ctx.window = ctx;
  for (const f of ['languages.js', 'i18n.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js', f), 'utf8') + (f === 'i18n.js' ? '\nthis.I18n = I18n; this.t = t;' : ''), ctx);
  }
  ctx.GameState = { collection: [], collectionMeta: {}, seasonStats: { seasonId: 12 } };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/collection.js'), 'utf8') + '\nthis.Collection = Collection;', ctx);
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const cut = (from, to) => { const a = main.indexOf(from), b = main.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return main.slice(a, b); };
  Object.assign(ctx, {
    _account: { id: 1 }, isViewActive: () => false, renderEvents: () => {}, renderCollection: () => {}, setNavBadge: () => {},
    COLLECTION_ARCHIVED_SERIES: new Set(), _collectionArchivesOpen: false,
    showAchievement: (...a) => calls.push(['toast', ...a]),
    _logMineEvent: (...a) => calls.push(['log', ...a]),
    _apiFetch: async (method, url, body) => { calls.push([method, url, body]); return { ok: true, data: { discoveries: [] } }; },
  });
  vm.runInContext([
    cut('function _badgeText(map)', '/** Critère d\'un badge'),
    cut('function _onEventFinds(list)', 'let _eventsReq = 0;'),
    cut('function handleFindDrop(find)', '// ── Particules'),
    'this._onEventFinds = _onEventFinds; this.discoveryOpen = discoveryOpen; this._closeDiscovery = _closeDiscovery; this.handleFindDrop = handleFindDrop;',
  ].join('\n'), ctx);
  // Catalogue publié : une collection de la semaine (saison 12) de 3 objets
  const item = (id, rarity, extra = {}) => ({ id, seriesId: 'chemin', names: tx(`Objet ${id}`), stories: tx(`Histoire ${id}`), icon: '🎁', rarity,
    drop: { from: ['pierre'], minDepth: 0, chance: 1 }, dropEnabled: true, active: true, ...extra });
  assert.ok(ctx.Collection.applyCatalog({ version: 3, series: [{ id: 'chemin', names: tx('Le Chemin'), seasonId: 12, icon: '🎄', active: true }],
    seasons: { 12: { name: 'Saison 12' } },
    items: [item('botte', 'commun', { image: '/media/icons/botte.webp' }), item('mitre', 'legendaire'), item('carotte', 'peu-commun', { drop: { from: ['pierre'], minDepth: 0, chance: 0.1, pityStep: 0.01 }, serverDrop: true })] }));
  return { ctx, el: id => doc.getElementById(id), calls, doc };
}

test('jeu : objet de collection trouvé → fenêtre de découverte (image, nom, rareté, collection · saison, progression)', () => {
  const g = gameWindow();
  g.ctx.I18n.setLang('fr');
  const find = g.ctx.Collection.tryDrop({ category: 'pierre' }, 5, () => 0);
  assert.strictEqual(find.id, 'botte');
  g.ctx.handleFindDrop(find);
  assert.ok(g.ctx.discoveryOpen());
  assert.strictEqual(g.el('discovery-modal').hidden, false);
  assert.strictEqual(g.el('discovery-title').textContent, 'Objet botte');
  assert.strictEqual(g.el('discovery-kicker').textContent, '✨ Nouvel objet de collection\u00a0!');
  assert.strictEqual(g.el('discovery-inner').className, 'disc-rarity-commun');
  assert.strictEqual(g.el('discovery-art').children[0].src, '/media/icons/botte.webp');
  assert.strictEqual(g.el('discovery-rarity').children[0].className, 'rarity-badge rarity-commun');
  assert.strictEqual(g.el('discovery-event').textContent, 'Collection\u00a0: 🎄 Le Chemin · Saison 12');
  assert.strictEqual(g.el('discovery-desc').textContent, 'Histoire botte');
  assert.strictEqual(g.el('discovery-bonus').hidden, true, 'aucun bonus pour un objet de collection');
  assert.match(g.el('discovery-note').textContent, /1\/3 objets de cette collection/);
  assert.strictEqual(g.doc.activeElement, g.el('btn-discovery-close'));
  assert.ok(!g.calls.some(c => c[0] === 'toast'), 'fenêtre au lieu du simple toast');
  assert.ok(g.calls.some(c => c[0] === 'log' && c[4] === 'find' && c[5] === 'find:botte'), 'ligne du Journal du minage');
  // Fermeture identique aux événements (Échap / bouton), aucun acquittement serveur
  assert.strictEqual(g.el('discovery-modal').onclick, null, 'un clic à côté ne ferme pas');
  g.el('discovery-modal').onkeydown({ key: 'Escape', preventDefault: () => {} });
  assert.strictEqual(g.ctx.discoveryOpen(), false);
  assert.strictEqual(g.el('discovery-modal').hidden, true);
  assert.ok(!g.calls.some(c => c[0] === 'POST'), 'rien à acquitter côté serveur');
  // Même objet annoncé une seconde fois dans la page : jamais de deuxième fenêtre ; déjà possédé : jamais retiré
  g.ctx.handleFindDrop(find);
  assert.strictEqual(g.ctx.discoveryOpen(), false);
  assert.strictEqual(g.ctx.Collection.tryDrop({ category: 'pierre' }, 5, () => 0)?.id, 'mitre', 'botte possédée : plus tirée');
});

test('jeu : découvertes simultanées collection + souvenir d\'événement en file, sans écrasement ; acquittement du souvenir seulement', () => {
  const g = gameWindow();
  g.ctx.I18n.setLang('fr');
  g.ctx.handleFindDrop(g.ctx.Collection.tryDrop({ category: 'pierre' }, 5, () => 0));
  // Objet à chance croissante tiré par le serveur (réponse de sauvegarde) + souvenir d'événement dans la même réponse
  const added = g.ctx.Collection.addServerFinds([{ itemId: 'carotte' }, { itemId: 'botte' }]);
  assert.strictEqual(added.length, 1, 'objet déjà possédé : pas de nouvelle acquisition');
  added.forEach(f => g.ctx.handleFindDrop(f));
  g.ctx._onEventFinds([{ discoveryId: 41, eventId: 'dec', itemId: 'cloche', icon: '🔔', names: tx('Cloche'), descs: tx('Ding.'), rarity: 'rare', eventIcon: '🎄', eventNames: tx('Noël') }]);
  assert.strictEqual(g.el('discovery-title').textContent, 'Objet botte', 'la première reste affichée');
  assert.strictEqual(g.el('discovery-more').textContent, 'Encore 2 découverte(s) à voir');
  g.el('btn-discovery-close').onclick();
  assert.strictEqual(g.el('discovery-title').textContent, 'Objet carotte');
  assert.strictEqual(g.el('discovery-kicker').textContent, '✨ Belle trouvaille\u00a0!');
  assert.match(g.el('discovery-note').textContent, /2\/3/);
  g.el('btn-discovery-close').onclick();
  assert.strictEqual(g.el('discovery-title').textContent, 'Cloche', 'souvenir d\'événement inchangé');
  assert.match(g.el('discovery-event').textContent, /Souvenir de l.événement 🎄 Noël/);
  g.el('btn-discovery-close').onclick();
  assert.strictEqual(g.ctx.discoveryOpen(), false);
  assert.strictEqual(JSON.stringify(g.calls.filter(c => c[0] === 'POST')), JSON.stringify([['POST', '/api/me/event-discoveries/ack', { ids: [41] }]]));
});

test('jeu : objet serveur inconnu du catalogue local → données du serveur ; textes FR/EN/NL/ES ; texte seul', () => {
  const g = gameWindow();
  g.ctx.I18n.setLang('es');
  const [f] = g.ctx.Collection.addServerFinds([{ itemId: 'inconnu', names: { fr: '<b>x</b>' }, icon: '🧭', image: 'javascript:alert(1)', rarity: 'epique', seriesId: 'chemin' }]);
  g.ctx.handleFindDrop(f);
  assert.strictEqual(g.el('discovery-title').textContent, '<b>x</b>', 'texte, jamais du HTML');
  assert.strictEqual(g.el('discovery-art').textContent, '🧭', 'adresse d\'image non locale refusée');
  assert.strictEqual(g.el('discovery-kicker').textContent, '✨ ¡Hallazgo épico!');
  assert.match(g.el('discovery-event').textContent, /^Colección: 🎄 Le Chemin ES · Saison 12$/);
  assert.strictEqual(g.el('btn-discovery-close').textContent, 'Continuar');
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    for (const k of ['disc_commun', 'disc_peu_commun', 'disc_series', 'disc_keep', 'disc_keep_progress']) {
      assert.ok(g.ctx.I18n.get(`collection.${k}`, lang), `${lang} collection.${k}`);
    }
  }
});

test('jeu : coups manuels ignorés sous la fenêtre ; branchement sur tous les chemins d\'acquisition', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /if \(discoveryOpen\(\)\) return;/);
  assert.match(main, /const find = Collection\.tryDrop\(type, depth, Blocks\.rewardRng\('find'\)\);\n\s*if \(find\) handleFindDrop\(find\);/, 'drop en jeu');
  assert.match(main, /Collection\.addServerFinds\(res\.data\.collectionFinds\)\.forEach\(\(f, i\) => setTimeout\(\(\) => handleFindDrop\(f\)/, 'chance croissante (serveur)');
  assert.match(main, /Collection\.add\(reward\.itemId\);\n\s*const find = Collection\.getById\(reward\.itemId\);\n\s*if \(find\) handleFindDrop\(find\);/, 'coffre');
});
