'use strict';
/** #196 — bouton Retour : gestionnaire d'historique commun (backNav.js) et branchement dans le jeu. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const SRC = read('public/js/backNav.js');
const MAIN = read('public/js/main.js');
const VIL = read('public/js/village.js');

/** Historique de navigateur simulé : traversées asynchrones, « site précédent » sous l'entrée du jeu. */
function game({ entries = [{ s: 'site' }, { s: null }], at = 1 } = {}) {
  const on = {}, docOn = {};
  let left = false;
  const h = { entries, at, pushes: 0,
    get state() { return entries[h.at].s; },
    pushState(s) { entries.length = h.at + 1; entries.push({ s }); h.at++; h.pushes++; },
    go(d) { setTimeout(() => { const to = h.at + d; if (to < 0 || to >= entries.length) return; h.at = to; if (entries[to].s === 'site') { left = true; return; } on.popstate?.(); }, 2); } };
  const c = { history: h, console, setTimeout, clearTimeout, WeakSet, module: { exports: {} },
    window: { addEventListener: (k, f) => { on[k] = f; } },
    document: { addEventListener: (k, f) => { docOn[k] = f; }, querySelectorAll: () => [], body: {} },
    MutationObserver: class { observe() {} } };
  vm.createContext(c);
  vm.runInContext(SRC, c);
  const B = c.module.exports;
  const stack = [];       // niveaux ouverts du jeu
  const closed = [];
  B.setLayers(() => stack.map(x => ({ id: x.id, back: () => { if (x.stuck) { x.asked = (x.asked || 0) + 1; return; } closed.push(x.id); stack.splice(stack.indexOf(x)); } })));
  const wait = () => new Promise(r => setTimeout(r, 15));
  return { B, h, stack, closed, wait, left: () => left,
    act: async fn => { fn(); docOn.click(); await wait(); },
    back: async (n = 1) => { h.go(-n); await wait(); }, fwd: async () => { h.go(1); await wait(); } };
}

test('chaque retour remonte d\'un niveau, puis la racine laisse sortir', async () => {
  const g = game(); g.B.init();
  for (const id of ['village', 'maison', 'diglings', 'fiche']) await g.act(() => g.stack.push({ id }));
  assert.strictEqual(g.B._pos(), 4);
  for (let i = 0; i < 4; i++) await g.back();
  assert.deepStrictEqual(g.closed, ['fiche', 'diglings', 'maison', 'village']);
  assert.strictEqual(g.h.pushes, 4, 'aucune entrée reposée après un retour (Chrome Android la sauterait)');
  assert.strictEqual(g.left(), false);
  await g.back();
  assert.strictEqual(g.left(), true, 'à la racine, Retour quitte normalement');
});

test('fermer avec les boutons du jeu retire les entrées ; ouvrir et fermer n\'empile rien', async () => {
  const g = game(); g.B.init();
  for (let i = 0; i < 20; i++) { await g.act(() => g.stack.push({ id: 'fiche' })); await g.act(() => g.stack.pop()); }
  assert.strictEqual(g.B._pos(), 0);
  assert.ok(g.h.entries.length <= 3, String(g.h.entries.length));
  assert.deepStrictEqual(g.closed, [], 'aucun retour déclenché une seconde fois');
  // Trois niveaux quittés d'un coup (onglet du bas)
  await g.act(() => g.stack.push({ id: 'a' }, { id: 'b' }, { id: 'c' }));
  await g.act(() => { g.stack.length = 0; });
  assert.strictEqual(g.B._pos(), 0);
  await g.back();
  assert.strictEqual(g.left(), true);
});

test('fenêtre remplacée par une autre dans le même geste : même entrée', async () => {
  const g = game(); g.B.init();
  await g.act(() => g.stack.push({ id: 'aide' }));
  await g.act(() => { g.stack.pop(); g.stack.push({ id: 'journal' }); });
  assert.strictEqual(g.h.pushes, 1);
  await g.back();
  assert.deepStrictEqual(g.closed, ['journal']);
});

test('niveau qui refuse de se fermer (saisie en cours) : il reste ouvert et protégé', async () => {
  const g = game(); g.B.init();
  const form = { id: 'signalement', stuck: true };
  await g.act(() => g.stack.push({ id: 'vue' }, form));
  await g.back();
  assert.strictEqual(form.asked, 1);
  assert.strictEqual(g.stack.length, 2);
  assert.strictEqual(g.B._pos(), 2);
  form.stuck = false;
  await g.back();
  assert.deepStrictEqual(g.closed, ['signalement']);
});

test('saut de plusieurs entrées et « Suivant » sur PC', async () => {
  const g = game(); g.B.init();
  await g.act(() => g.stack.push({ id: 'a' }, { id: 'b' }, { id: 'c' }));
  await g.back(2);
  assert.deepStrictEqual(g.closed, ['c', 'b']);
  await g.back();
  await g.fwd();
  assert.strictEqual(g.B._pos(), 0, 'entrée vide quittée aussitôt');
  assert.strictEqual(g.stack.length, 0);
});

test('page rechargée depuis un sous-écran : anciennes entrées retirées, pas de retours à vide', async () => {
  const g = game({ entries: [{ s: 'site' }, { s: null }, { s: { digNav: 1 } }, { s: { digNav: 2 } }], at: 3 });
  g.B.init(); await g.wait();
  assert.strictEqual(g.h.at, 1);
  await g.back();
  assert.strictEqual(g.left(), true);
});

test('branchement : un seul gestionnaire, chargé avant main.js', () => {
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/backNav.js') > 0 && html.indexOf('js/backNav.js') < html.indexOf('js/main.js'));
  for (const f of fs.readdirSync(path.join(__dirname, '../public/js'))) {
    if (!f.endsWith('.js') || f === 'backNav.js') continue;
    assert.doesNotMatch(read(`public/js/${f}`), /history\.(pushState|back|go)\(|'popstate'/, f);
  }
  assert.match(MAIN, /DigBack\.setLayers\(_backLayers\)/);
});

test('Retour ne valide ni ne refuse jamais : seuls les boutons « ← » et « Annuler la saisie » sont marqués', () => {
  for (const f of ['bombs', 'materialShop', 'monuments', 'runes', 'trades', 'creatures']) {
    for (const l of read(`public/js/${f}.js`).split('\n').filter(x => x.includes('navBack'))) {
      assert.match(l, /mon-cancel', tr\('cancel(_form)?'\)|mon-back|trd-back|cr-bback/, `${f}: ${l.trim()}`);
      assert.doesNotMatch(l, /btn-primary|decline/);
    }
  }
  // Annuler ou refuser une VRAIE proposition d'échange reste un geste explicite
  const row = read('public/js/trades.js'); const i = row.indexOf('function _tradeRow');
  assert.doesNotMatch(row.slice(i, row.indexOf('function _list', i)), /navBack/);
  assert.match(MAIN, /BACK_IGNORE = \['lang-pick-screen', 'tab-inactive-modal', 'ad-consent'\]/);
});

test('village : envoi en cours jamais interrompu, confirmation et placement annulés d\'abord', () => {
  const f = VIL.slice(VIL.indexOf('function goUp()'), VIL.indexOf('function render()'));
  assert.match(f, /if \(_busy\) return;/);
  const order = ['_confirm) {', "_mode !== 'view'", '_screen != null', '_sel) {'].map(k => f.indexOf(k));
  assert.deepStrictEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(order[0] > 0);
  assert.doesNotMatch(f, /_send\(|_confirmPlace\(/);
});
