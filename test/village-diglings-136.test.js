/**
 * #136 (GO du propriétaire du 25/12) — « Mes Diglings » depuis la maison du village : états affichés, résumé compact,
 * textes 4 langues, et aucune logique/endpoint dupliqué (mêmes données et actions que l'inventaire #163/#158/#168).
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const C = require('../public/js/creatures.js');
const NOW = Date.parse('2026-12-25T12:00:00Z');
const rules = { staminaCost: 30, durationMinutes: 30, staminaRegenPerHour: 10 };
const sp = (k) => ({ names: { fr: k }, image: `/img/${k}.png`, icon: '🦎', color: '#333' });
const cr = (uuid, exploration, extra = {}) => ({ uuid, species: sp(uuid), variant: 'normal', stamina: 50, staminaMax: 100, exploration, ...extra });
const iso = ms => new Date(ms).toISOString();

test('mineState : repos sans exploration, prêt, en expédition, butin prêt, repos, limite du jour', () => {
  C._set({ creatures: [], eggs: [] });
  assert.strictEqual(C.mineState(cr('a', null), NOW).k, 'idle');
  assert.strictEqual(C.mineState(cr('b', { rules, stamina: 50, current: null }), NOW).k, 'ready');
  const away = C.mineState(cr('c', { rules, stamina: 20, current: { startedAt: iso(NOW - 60_000), endsAt: iso(NOW + 600_000) } }), NOW);
  assert.strictEqual(away.k, 'away');
  assert.match(away.text, /10/);
  assert.strictEqual(C.mineState(cr('d', { rules, stamina: 20, current: { startedAt: iso(NOW - 60_000), endsAt: iso(NOW - 1) } }), NOW).k, 'back');
  assert.strictEqual(C.mineState(cr('e', { rules, stamina: 10, staminaReadyInMs: 3_600_000, current: null }), NOW).k, 'rest');
  assert.strictEqual(C.mineState(cr('f', { mode: 'world', rules, stamina: 90, world: { daily: { used: 2, max: 2, resetInMs: 1000 } }, current: null }), NOW).k, 'done');
  assert.strictEqual(C.mineState(cr('f2', { mode: 'normal', rules, stamina: 90, world: { daily: { used: 2, max: 2, resetInMs: 1000 } }, current: null }), NOW).k, 'ready', '#229 : quota épuisé, expéditions ordinaires possibles');
});

test('mineSummary : nombre, portraits (4 max), états comptés ; texte « premier œuf » quand aucun Digling', () => {
  const list = [
    cr('a', { rules, stamina: 50, current: null }),
    cr('b', { rules, stamina: 20, current: { startedAt: iso(Date.now() - 60_000), endsAt: iso(Date.now() + 600_000) } }),
    cr('c', { rules, stamina: 20, current: { startedAt: iso(Date.now() - 60_000), endsAt: iso(Date.now() - 1) } }),
    cr('d', null), cr('e', null)];
  C._set({ creatures: list, eggs: [] });
  const s = C.mineSummary();
  assert.strictEqual(s.count, 5);
  assert.strictEqual(s.portraits.length, 4);
  assert.strictEqual(s.back, 1);
  assert.strictEqual(s.states.length, 3);
  assert.strictEqual(s.empty, null);
  C._set({ creatures: [], eggs: [], starter: { live: true, found: false, guarantee: 150 } });
  assert.match(C.mineSummary().empty, /150/);
  C._set({ creatures: [], eggs: [{ uuid: 'x' }] });
  assert.ok(C.mineSummary().empty);
  C._set(null);
  assert.strictEqual(C.mineSummary(), null);
});

test('textes FR/EN/NL/ES complets pour la vue « Mes Diglings » du village', () => {
  const keys = Object.keys(C._txt.fr).filter(k => /^(vm_|s_(idle|ready|away|back|rest|done)$)/.test(k));
  assert.ok(keys.length >= 15, String(keys.length));
  for (const l of ['en', 'nl', 'es']) for (const k of keys) assert.ok(C._txt[l][k], `${l}.${k}`);
});

test('village : la maison montre « Mes Diglings » via DigCreatures, sans nouvel endpoint ni logique dupliquée', () => {
  const v = read('public/js/village.js');
  assert.match(v, /_screens\.house = [\s\S]*?_diglingsSection\(box\)/);
  assert.match(v, /mountMine\(/);
  // retour fiche → liste → maison, Échap compris
  assert.match(v, /if \(_crSub\) _crBack\(\); else if \(_inSmelt\(\)\) _forgeGo\('pick'\); else _closeScreen\(\)/);
  const block = v.slice(v.indexOf('function _diglingsSection'), v.indexOf('function _renderDiglings'));
  assert.ok(!/\/api\/creatures/.test(block), 'aucun appel direct aux routes des créatures depuis le village');
  // les actions d'expédition restent celles du module commun (mêmes routes et clés d'idempotence)
  const c = read('public/js/creatures.js');
  const mine = c.slice(c.indexOf('function mineState'), c.indexOf('function creatureName'));
  assert.ok(!/api\('POST'/.test(mine), 'la vue du village ne poste rien elle-même');
  assert.match(mine, /_sheet\(c\)/);   // #252 : même fiche et même galerie que Collection
  assert.match(mine, /_gallery\(\)/);
});
