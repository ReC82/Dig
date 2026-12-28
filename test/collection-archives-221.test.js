/**
 * #221 — archives des saisons : tri par date réelle, une ligne par saison, recherche et filtres cumulables.
 * La Collection des origines n'est plus affichée ; objets, drops et compteurs intacts.
 * Parcours Chromium (repli, focus, Retour, 320/390/PC) : test/e2e/collection-archives-221.e2e.js.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function load(seasons = {}) {
  const ctx = vm.createContext({ console, GameState: { collection: [], collectionMeta: {}, seasonStats: { seasonId: 99 } } });
  vm.runInContext(read('public/js/collection.js') + '\nthis.Collection = Collection;', ctx);
  ctx.Collection.SEASONS = seasons;
  return ctx.Collection;
}
const S = (id, name, startAt, endAt) => ({ id, name, startAt, endAt });
const names = (fr, en = fr, nl = fr, es = fr) => ({ fr, en, nl, es });
const order = (C, list) => [...list].sort((a, b) => C.compareArchives(a, b)).map(s => s.id);
const plain = v => JSON.parse(JSON.stringify(v));

test('tri par date réelle : changement d\'année, semaine 9 / 10, identifiants et ordre du catalogue sans effet', () => {
  const C = load({
    40: S(40, 'Saison 9-2027', '2027-03-01 00:00:00', '2027-03-07 23:59:59'),
    12: S(12, 'Saison 10-2027', '2027-03-08 00:00:00', '2027-03-14 23:59:59'),
    30: S(30, 'Saison 53-2026', '2026-12-28 00:00:00', '2027-01-03 23:59:59'),
    31: S(31, 'Saison 1-2027', '2027-01-04 00:00:00', '2027-01-10 23:59:59'),
    13: S(13, 'Saison 50-2026', '2026-12-07 00:00:00', '2026-12-13 23:59:59'),
  });
  const list = [13, 40, 31, 12, 30].map(n => ({ id: `s${n}`, seasonId: n }));
  assert.deepStrictEqual(order(C, list), ['s12', 's40', 's31', 's30', 's13']);
  assert.deepStrictEqual(order(C, list.reverse()), ['s12', 's40', 's31', 's30', 's13']);
});

test('tri : saison intermédiaire (deux clôtures la même semaine), égalité stable', () => {
  const C = load({
    6: S(6, 'Saison 44-2026', '2026-10-26 00:00:00', '2026-10-30 15:45:00'),
    7: S(7, 'Saison 44-2026 · 2', '2026-10-30 15:45:01', '2026-11-01 23:59:59'),
  });
  assert.deepStrictEqual(order(C, [{ id: 'a', seasonId: 6 }, { id: 'b', seasonId: 7 }]), ['b', 'a']);
  const twins = [{ id: 'z', seasonId: 7 }, { id: 'y', seasonId: 7 }];
  assert.deepStrictEqual(order(C, twins), ['y', 'z']);
  assert.deepStrictEqual(order(C, twins.reverse()), ['y', 'z']);
});

test('historique incomplet : date manquante déduite, semaine ISO en repli, sans aucune date à la fin mais gardée', () => {
  const C = load({
    20: { id: 20, name: 'Saison 51-2026', endAt: '2026-12-20 23:59:59' },
    21: S(21, 'Saison 50-2026', '2026-12-07 00:00:00', '2026-12-13 23:59:59'),
  });
  const list = [{ id: 'sans_date', seasonId: 500 }, { id: 's50', seasonId: 21 }, { id: 's51', seasonId: 20 }, { id: 'w53', seasonId: 22, seasonWeek: '2026-W53' }];
  assert.deepStrictEqual(order(C, list), ['w53', 's51', 's50', 'sans_date']);
  assert.strictEqual(new Date(C.seasonSpan(list[3]).start).toISOString(), '2026-12-28T00:00:00.000Z');
  assert.strictEqual(C.seasonYear(list[0]), null);
});

test('année : celle de la saison, même quand elle finit en janvier', () => {
  const C = load({ 30: S(30, 'Saison 53-2026', '2026-12-28 00:00:00', '2027-01-03 23:59:59'), 31: S(31, 'Saison 1-2027', '2027-01-04 00:00:00', '2027-01-10 23:59:59') });
  assert.strictEqual(C.seasonYear({ seasonId: 30 }), 2026);
  assert.strictEqual(C.seasonYear({ seasonId: 31 }), 2027);
});

function sample() {
  const C = load({ 13: S(13, 'Saison 50-2026', '2026-12-07 00:00:00', '2026-12-13 23:59:59'), 31: S(31, 'Saison 1-2027', '2027-01-04 00:00:00', '2027-01-10 23:59:59'),
    32: S(32, 'Saison 2-2027', '2027-01-11 00:00:00', '2027-01-17 23:59:59') });
  const item = (id, n) => ({ id, names: n });
  const entries = [
    { series: { id: 'gel', seasonId: 32, names: names('Les Éclats de l’Hiver', 'Winter Shards') }, found: [item('lampe', names('Lampe gelée', 'Frozen lamp'))], complete: false },
    { series: { id: 'nuit', seasonId: 31, names: names('La Nuit des Fossiles', 'Fossil Night') }, found: [item('os', names('Os poli', 'Polished bone')), item('lampe2', names('Lampe à huile', 'Oil lamp'))], complete: true },
    { series: { id: 'des', seasonId: 13, names: names('Le Butin des Dés', 'The Dice Hoard') }, found: [item('de', names('Dé de Bugge', 'Bugge die'))], complete: true },
  ];
  return { C, ids: (f, lang = 'fr') => plain(C.filterArchives(entries, f, lang).map(h => h.entry.series.id)), entries };
}

test('recherche : collection, saison, année, objet ; accents, majuscules et langue du joueur', () => {
  const { C, ids, entries } = sample();
  assert.deepStrictEqual(ids({}), ['gel', 'nuit', 'des']);
  assert.deepStrictEqual(ids({ query: 'ECLATS' }), ['gel']);
  assert.deepStrictEqual(ids({ query: "l'hiver" }), ['gel']);
  assert.deepStrictEqual(ids({ query: 'S50' }), ['des']);
  assert.deepStrictEqual(ids({ query: 'saison 50' }), ['des']);
  assert.deepStrictEqual(ids({ query: '2027' }), ['gel', 'nuit']);
  assert.deepStrictEqual(ids({ query: 'lampe' }), ['gel', 'nuit']);
  assert.deepStrictEqual(ids({ query: 'lampe 2027 huile' }), ['nuit']);
  assert.deepStrictEqual(ids({ query: 'fossil' }, 'en'), ['nuit']);
  assert.deepStrictEqual(ids({ query: 'lampe' }, 'en'), []);
  assert.deepStrictEqual(ids({ query: '  ' }), ['gel', 'nuit', 'des']);
  assert.deepStrictEqual(ids({ query: '(.*' }), ['gel', 'nuit', 'des']);
  // Le résultat dit quel objet correspond
  assert.deepStrictEqual(plain(C.matchArchive(entries[1], 'huile', 'fr').items.map(i => i.id)), ['lampe2']);
  assert.deepStrictEqual(plain(C.matchArchive(entries[1], 'nuit', 'fr').items), []);
});

test('filtres cumulables : état + année + recherche', () => {
  const { ids } = sample();
  assert.deepStrictEqual(ids({ state: 'complete' }), ['nuit', 'des']);
  assert.deepStrictEqual(ids({ state: 'incomplete' }), ['gel']);
  assert.deepStrictEqual(ids({ state: 'complete', year: '2027' }), ['nuit']);
  assert.deepStrictEqual(ids({ state: 'complete', year: '2027', query: 'lampe' }), ['nuit']);
  assert.deepStrictEqual(ids({ state: 'incomplete', year: '2026' }), []);
});

test('un objet encore inconnu n\'est jamais transmis à la recherche ; aucune sauvegarde modifiée par le rendu', () => {
  const main = read('public/js/main.js');
  const render = main.slice(main.indexOf('_archEntries = archives.map'), main.indexOf('function _weeklyRewardTile'));
  assert.match(render, /const found = g\.items\.filter\(f => owned\(f\.id\)\);/);
  assert.doesNotMatch(render, /GameState\.collection(Meta)?\s*=|\.push\(|Save\.|_apiFetch/);
  assert.match(render, /back\.dataset\.navBack = '1'/);
});
