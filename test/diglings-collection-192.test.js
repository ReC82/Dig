/**
 * #192 — Diglings au premier niveau de Collection, bouton « Voir … » après l'éclosion ; #187 — Reliques dans Amélios.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('public/index.html'), main = read('public/js/main.js'), cre = read('public/js/creatures.js');
const mon = read('public/js/monuments.js'), vil = read('public/js/village.js'), i18n = read('public/js/i18n.js');
const body = (src, name, end = '\n}\n') => { const i = src.indexOf(`function ${name}(`); assert.ok(i > 0, name); return src.slice(i, src.indexOf(end, i)); };

test('Collection : onglet Diglings fermé par défaut, à la place des Reliques, plus aucun onglet Diglings dans l\'inventaire', () => {
  const tabs = html.slice(html.indexOf('id="collection-tabs"'), html.indexOf('id="coll-panel-week"'));
  assert.deepStrictEqual([...tabs.matchAll(/data-coll-tab="(\w+)"/g)].map(m => m[1]), ['week', 'events', 'creatures', 'inventory', 'trades', 'grimoire']);
  assert.match(tabs, /id="coll-tab-creatures"[^>]*hidden/);
  assert.doesNotMatch(mon, /'cre'|paneCreatures/);
  assert.match(mon, /\['egg', _cr\(\)\.tr\('tab_special'\)\]/, 'les œufs restent dans l\'inventaire');
});

test('accès : décision du serveur, indépendante de l\'inventaire et d\'une maison', () => {
  const ctx = { out: null };
  vm.createContext(ctx);
  const src = main.slice(main.indexOf('const COLLECTION_TABS_ALL'), main.indexOf('/** Touches de largeur égale'));
  vm.runInContext(`${src}\nout = (i, c, t) => { _invAccess = { inventory: i, creatures: c }; _tradesAccess = { allowed: t }; return _collTabs().join(); };`, ctx);
  assert.strictEqual(ctx.out(false, false, false), 'week,events');
  assert.strictEqual(ctx.out(false, true, false), 'week,events,creatures');
  assert.strictEqual(ctx.out(true, true, true), 'week,events,creatures,inventory,trades');
  assert.match(read('server/monumentRoutes.js'), /creatures\.access\(req\.session\.userId\)/);
});

test('anciens chemins : Inventaire → Diglings et Collection → Reliques redirigés, liens directs conservés', () => {
  assert.match(body(main, '_setCollectionTab'), /tab === 'inventory' && _invTabNext === 'cre'\) \{ tab = 'creatures'; _invTabNext = null; \}/);
  assert.match(body(main, 'switchView'), /opts\.collectionTab === 'relics'\) \{ viewId = 'upgrades'; opts = \{ upgradesTab: 'relics' \}; \}/);
  assert.match(body(main, '_whatsNewGo'), /link === 'creatures'\) \{ _openCreatureSheet\(null\)/);
});

test('éclosion : « Voir … » en plus de Fermer, sans aucun appel au serveur ; Maison si construite, sinon Collection', () => {
  const s = body(cre, '_hatchScene', '\n  }\n');
  assert.match(s, /i_see'[\s\S]*_openCreature\(c\.uuid\)[\s\S]*i_close'/);
  assert.doesNotMatch(s + body(cre, '_openCreature', '\n  }\n'), /_act\(|api\(/);
  assert.doesNotMatch(cre, /(Inventaire|Inventory|Inventaris|Inventario) → 🦎/, 'ancien chemin retiré des textes');
  const run = (house, village = true) => {
    const calls = [];
    const ctx = { calls, DigVillage: village ? { openDigling: u => { calls.push(`maison ${u}`); return house; } } : undefined, _openCreatureSheet: u => calls.push(`collection ${u}`) };
    vm.createContext(ctx);
    vm.runInContext(`${body(cre, '_openCreature', '\n  }\n')}\n}\n_openCreature('u1');`, ctx);
    return calls;
  };
  assert.deepStrictEqual(run(true), ['maison u1']);
  assert.deepStrictEqual(run(false), ['maison u1', 'collection u1']);
  assert.deepStrictEqual(run(false, false), ['collection u1']);
  assert.match(body(vil, 'openDigling', '\n  }\n'), /if \(!h \|\| !_C\(\)\) return false;/);
});

test('Amélios : Améliorations (par défaut) | Reliques, un niveau de retour, pastille sur Amélios et plus sur Collection', () => {
  const v = html.slice(html.indexOf('<div id="view-upgrades"'), html.indexOf('<!-- Vue Collection -->'));
  assert.deepStrictEqual([...v.matchAll(/data-upg-tab="(\w+)"/g)].map(m => m[1]), ['upgrades', 'relics']);
  assert.match(v, /id="upg-panel-relics"[^>]*hidden/);
  assert.strictEqual((html.match(/id="relics-grid"/g) || []).length, 1, 'aucun doublon');
  assert.match(main, /_upgTab === 'relics'\) add\(1, 'relics', \(\) => _setUpgradesTab\('upgrades'\)\)/);
  assert.match(body(main, '_relicBadge'), /setNavBadge\('upgrades'\)/);
  assert.doesNotMatch(main, /canUpgrade\(r\.id\)\)\) setNavBadge\('collection'\)/);
});

test('textes FR/EN/NL/ES et italien', () => {
  for (const k of ['tab_creatures', 'upgrades_tabs_aria']) assert.strictEqual((i18n.match(new RegExp(`\\b${k}: +'`, 'g')) || []).length, 4, k);
  assert.strictEqual((cre.match(/\bi_see: '[^']*\{n\}/g) || []).length, 4);
  const it = JSON.parse(read('i18n/it.json')).entries;
  assert.ok(it['collection.tab_creatures'] && it['ui.upgrades_tabs_aria']);
});
