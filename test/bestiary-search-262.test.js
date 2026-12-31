/**
 * #262 — recherche du bestiaire : champ visible en haut, critères combinés, aucun indice sur une espèce non découverte ; galerie du propriétaire : données de
 * jeu des fiches, lues à la source. Parcours réel : test/e2e/hidden-eggs-225.e2e.js. Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const C = require('../public/js/creatures.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/js/creatures.js'), 'utf8');

const fire = { id: 'feu', names: { fr: 'Feu', en: 'Fire' } }, elec = { id: 'foudre', names: { fr: 'Foudre', en: 'Lightning' } };
const known = { discovered: true, names: { fr: 'Élanor', en: 'Élanor' }, type: elec, rarity: 'epique', origin: 'hidden', diet: { id: 'carnivore', detail: 'piscivore', names: { fr: 'Piscivore', en: 'Piscivore' } }, sources: [{ kind: 'hidden', minDepth: 450 }] };
const secret = { discovered: false, type: fire, rarity: 'rare', origin: 'progress', sources: [{ kind: 'progress', depth: 200 }] };
const cave = { discovered: false, type: fire, rarity: 'epique', origin: 'cave', sources: [{ kind: 'cave', level: 1 }] };
const f = o => ({ q: '', type: '', rarity: '', diet: '', depth: '', ...o });
const typeWord = (() => { try { return C._bMatch(secret, f({ q: 'feu' })) ? 'feu' : 'fire'; } catch (_) { return 'fire'; } })();

test('nom : sans casse ni accents, plusieurs mots, espèces connues seulement', () => {
  for (const q of ['elanor', 'ÉLAN', '  anor ', 'elanor piscivore']) assert.ok(C._bMatch(known, f({ q })), q);
  assert.ok(!C._bMatch(known, f({ q: 'elanor zzz' })));
  // Même si le serveur envoyait un nom par erreur, une espèce non découverte n'y répond pas
  const leak = { ...secret, names: { fr: 'Fuite', en: 'Fuite' }, diet: { id: 'herbivore', names: { fr: 'Herbivore', en: 'Herbivore' } } };
  for (const q of ['fuite', 'herbivore']) assert.ok(!C._bMatch(leak, f({ q })), q);
  assert.ok(!C._bMatch(leak, f({ diet: 'herbivore' })), 'régime secret');
  assert.ok(C._bMatch(secret, f({ q: typeWord })), 'type affiché : trouvable');
});

test('filtres combinés : type, rareté, régime, profondeur ; une source sans profondeur ne répond pas au filtre de profondeur', () => {
  assert.ok(C._bMatch(known, f({ type: 'foudre', rarity: 'epique', diet: 'piscivore', depth: '500', q: 'ela' })));
  for (const o of [{ type: 'feu' }, { rarity: 'rare' }, { diet: 'herbivore' }, { depth: '250' }]) assert.ok(!C._bMatch(known, f(o)), JSON.stringify(o));
  assert.deepStrictEqual([known, secret, cave].map(C._bDepth), [450, 200, null]);
  assert.deepStrictEqual([known, secret, cave].map(x => C._bMatch(x, f({ depth: '250' }))), [false, true, false]);
  assert.ok(C._bMatch(cave, f({})));
});

test('place : recherche avant les provenances, carte des œufs repliable au bestiaire, liste entière dans l\'inventaire', () => {
  const g = src.slice(src.indexOf('function _bestiaryGrid('), src.indexOf('function _bestiaryDetail('));
  assert.match(g, /insertBefore\(_bestiaryFilter\(b\.species, ordered, tiles, none\), top \|\| box\)/);
  assert.match(g, /_hiddenCard\(\{ fold: true \}\)/); assert.strictEqual((src.match(/_hiddenCard\(\);/g) || []).length, 1);
  for (const k of ['bf_btn', 'bf_search', 'bf_ph', 'bf_clear', 'bf_depth', 'bf_upto', 'bf_count', 'hd_more']) for (const t of [...['fr', 'en', 'nl', 'es'].map(l => C._txt[l]), C._it]) assert.ok(t[k], k);
});
