/**
 * Tests du ticket #106 : journal des événements de minage (150–200 messages utiles, sans dégâts)
 * et zone d'événements lisible séparée des « −19 ».
 *  - NotifLog : 200 entrées, la 201e évince la plus ancienne ; catégorie « mine » filtrable ;
 *    clé d'événement = jamais deux fois le même (F5, second onglet) ; regroupement ×N proche ;
 *  - DigToasts : 2 messages au plus, regroupés ×N, retirés après 5 s ;
 *  - branchement du jeu : dégâts jamais notés, gemme/coffre/découverte notés, bouton Journal hors du bloc,
 *    traductions FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function loadLog(store = new Map()) {
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const ctx = vm.createContext({ localStorage, Date, JSON, Math, Number, String, Array });
  vm.runInContext(`${read('public/js/notifLog.js')}\nthis.NL = NotifLog;`, ctx);
  return ctx.NL;
}

test('200 événements utiles : le 201e évince le plus ancien, F5 garde le journal', () => {
  const store = new Map();
  const NL = loadLog(store);
  assert.strictEqual(NL.MAX, 200);
  for (let i = 1; i <= 200; i++) NL.add({ icon: '💎', text: `Gemme ${i}`, cat: 'mine', ev: 'gem', at: i * 1000 });
  assert.strictEqual(NL.list().length, 200);
  assert.strictEqual(NL.list()[199].text, 'Gemme 1');
  NL.add({ icon: '📦', text: 'Coffre 201', cat: 'mine', ev: 'chest_rare', at: 201_000 });
  const after = loadLog(store).list();   // rechargement de page
  assert.strictEqual(after.length, 200);
  assert.strictEqual(after[0].text, 'Coffre 201');
  assert.strictEqual(after[199].text, 'Gemme 2', 'le plus ancien (Gemme 1) est évincé');
});

test('catégorie Minage filtrable, anciennes entrées #26 = générales', () => {
  const store = new Map([['dig_notif_log', JSON.stringify([{ at: 1, type: 'info', icon: '☁️', text: 'ancienne', count: 1 }])]]);
  const NL = loadLog(store);
  NL.add({ icon: '🔍', text: 'Fossile trouvé !', cat: 'mine', ev: 'find', at: 10 });
  NL.add({ icon: '☁️', text: 'Sauvegarde reprise', at: 20 });
  assert.deepStrictEqual(NL.list({ cat: 'mine' }).map(e => e.text), ['Fossile trouvé !']);
  assert.deepStrictEqual(NL.list({ cat: 'general' }).map(e => e.text), ['Sauvegarde reprise', 'ancienne']);
  assert.strictEqual(NL.list().length, 3);
  assert.strictEqual(NL.countSince(5, { cat: 'mine' }), 1);
  assert.strictEqual(NL.countSince(10, { cat: 'mine' }), 0);
});

test('même événement serveur (clé) jamais noté deux fois : F5, second onglet', () => {
  const store = new Map();
  const tab1 = loadLog(store);
  const tab2 = loadLog(store);
  assert.strictEqual(tab1.add({ icon: '🎁', text: 'Objet trouvé : Boule', cat: 'mine', ev: 'souvenir', key: 'disc:42', at: 1 }), true);
  assert.strictEqual(tab2.add({ icon: '🎁', text: 'Objet trouvé : Boule', cat: 'mine', ev: 'souvenir', key: 'disc:42', at: 2 }), false);
  assert.strictEqual(loadLog(store).add({ icon: '🎁', text: 'Objet trouvé : Boule', cat: 'mine', ev: 'souvenir', key: 'disc:42', at: 3 }), false);
  assert.strictEqual(tab1.list().length, 1);
  assert.strictEqual(tab1.list()[0].count, 1);
  // Deux découvertes distinctes au même nom restent deux lignes (récompenses distinctes jamais fusionnées)
  tab1.add({ icon: '🎁', text: 'Objet trouvé : Boule', cat: 'mine', ev: 'souvenir', key: 'disc:43', at: 4 });
  assert.strictEqual(tab1.list().length, 2);
});

test('regroupement ×N des événements identiques proches seulement (2 min), valeurs différentes jamais fusionnées', () => {
  const NL = loadLog();
  NL.add({ icon: '💎', text: 'Gemme trouvée : +1 💎 (Rubis)', cat: 'mine', ev: 'gem', at: 0 });
  NL.add({ icon: '💎', text: 'Gemme trouvée : +1 💎 (Rubis)', cat: 'mine', ev: 'gem', at: 30_000 });
  NL.add({ icon: '💎', text: 'Gemme trouvée : +1 💎 (Rubis)', cat: 'mine', ev: 'gem', at: 60_000 });
  NL.add({ icon: '📦', text: 'Coffre : 🔮 1 fragment', cat: 'mine', ev: 'chest_rare', at: 61_000 });
  NL.add({ icon: '📦', text: 'Coffre : 🔮 2 fragments', cat: 'mine', ev: 'chest_rare', at: 62_000 });
  let l = NL.list();
  assert.strictEqual(l.length, 3);
  assert.deepStrictEqual(l.map(e => [e.text, e.count]), [['Coffre : 🔮 2 fragments', 1], ['Coffre : 🔮 1 fragment', 1], ['Gemme trouvée : +1 💎 (Rubis)', 3]]);
  NL.add({ icon: '💎', text: 'Gemme trouvée : +1 💎 (Rubis)', cat: 'mine', ev: 'gem', at: 60_000 + NL.DEDUP_MINE_MS + 1 });
  assert.strictEqual(NL.list().length, 4, 'au-delà de 2 min : nouvelle ligne');
  // Une ligne générale au même texte n'absorbe pas l'événement de minage
  NL.add({ icon: '💎', text: 'Gemme trouvée : +1 💎 (Rubis)', at: 60_000 + NL.DEDUP_MINE_MS + 2 });
  assert.strictEqual(NL.list({ cat: 'mine' }).length, 4);
});

// ── Zone d'événements : DOM minimal ─────────────────────────────────────────
function fakeDom() {
  class El {
    constructor(tag) { this.tagName = tag; this.children = []; this.parent = null; this.dataset = {}; this.attrs = {}; this.textContent = ''; this.hidden = false; this.id = '';
      const cls = new Set(); this.classList = { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) }; this._cls = cls; }
    set className(v) { this._cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this._cls.add(c)); }
    get className() { return [...this._cls].join(' '); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    append(...k) { k.forEach(c => { c.parent = this; this.children.push(c); }); }
    appendChild(c) { this.append(c); return c; }
    prepend(c) { if (c.parent) c.remove(); c.parent = this; this.children.unshift(c); }
    remove() { if (!this.parent) return; const a = this.parent.children; a.splice(a.indexOf(this), 1); this.parent = null; }
    get lastElementChild() { return this.children[this.children.length - 1]; }
    querySelector(sel) { const c = sel.replace('.', ''); for (const k of this.children) { if (k.classList.contains(c)) return k; const r = k.querySelector(sel); if (r) return r; } return null; }
  }
  const body = new El('body');
  const doc = { body, createElement: t => new El(t), getElementById: id => body.children.find(c => c.id === id) || null };
  return { doc, body };
}

test('zone d\'événements : 2 messages au plus, 4 s minimum chacun, file courte, identiques regroupés ×N', () => {
  const { doc } = fakeDom();
  let clock = 0;
  let timers = [];
  const ctx = vm.createContext({
    document: doc, String, Number,
    Date: { now: () => clock },
    setTimeout: (f, ms) => { const t = { f, at: clock + ms }; timers.push(t); return t; },
    clearTimeout: t => { timers = timers.filter(x => x !== t); },
  });
  ctx.window = ctx;
  vm.runInContext(read('public/js/eventToasts.js'), ctx);
  const advance = ms => {
    const end = clock + ms;
    for (;;) {
      const due = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter(t => t !== due);
      clock = due.at;
      due.f();
    }
    clock = end;
  };
  const T = ctx.DigToasts;
  const texts = () => doc.getElementById('event-toasts').children.filter(e => !e.classList.contains('evt-out')).map(e => e.querySelector('.evt-text').textContent);
  assert.ok(T.SHOW_MS >= 4000 && T.SHOW_MS <= 6000, 'durée 4–6 s');
  T.show({ icon: '💎', text: 'Gemme' });
  advance(100);
  T.show({ icon: '🎯', text: 'Objectif' });
  T.show({ icon: '🎯', text: 'Objectif' });
  const box = doc.getElementById('event-toasts');
  assert.strictEqual(box.attrs['aria-live'], 'polite');
  assert.deepStrictEqual(texts(), ['Objectif', 'Gemme']);
  assert.strictEqual(box.children[0].querySelector('.evt-count').textContent, '×2');
  T.show({ icon: '🔍', text: 'Trouvaille' });
  T.show({ icon: '🔍', text: 'Trouvaille' });
  assert.deepStrictEqual(texts(), ['Objectif', 'Gemme'], 'la gemme n\'est pas chassée avant 4 s');
  advance(T.MIN_MS - 200);
  assert.ok(texts().includes('Gemme'));
  advance(200);
  assert.deepStrictEqual(texts(), ['Trouvaille', 'Objectif'], 'la trouvaille prend la place après 4 s');
  assert.strictEqual(box.children[0].querySelector('.evt-count').textContent, '×2', 'regroupée dans la file aussi');
  for (let i = 0; i < 20; i++) T.show({ icon: '🏅', text: `Badge ${i}` });
  advance(60_000);
  assert.strictEqual(box.children.length, 0, 'tout disparaît, aucune pile');
});

test('jeu : dégâts jamais notés, événements utiles en catégorie Minage, Journal hors du bloc', () => {
  const main = read('public/js/main.js');
  // Le texte flottant (dégâts, pièces, ✨) ne passe jamais par l'historique
  const sft = main.match(/function spawnFloatText\(text, cssClass, cx, cy\) \{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(sft, /NotifLog|showAchievement/);
  assert.match(sft, /DMG_FLOAT_MAX/, 'rafales de « −19 » limitées à l\'écran');
  const hit = main.match(/function onBlockHit\(cx, cy, ev\) \{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(hit.replace(/showAchievement\('🪫'[^\n]*/, ''), /NotifLog|showAchievement/, 'aucun coup noté, seulement la pioche vide');
  assert.match(main, /showAchievement\('💎', t\('notif\.gem_log'[^\n]*cat: 'mine'/);
  assert.match(main, /_logMineEvent\('📦', t\('notif\.chest_log'/);
  assert.match(main, /_logMineEvent\([^\n]*`disc:\$\{id\}`\)/);
  assert.match(main, /showAchievement\('🔍', t\('notif\.find_drop'[^\n]*cat: 'mine'/);
  assert.match(main, /key: `festive:\$\{id\}`/);
  assert.match(main, /DigToasts\.show\(/);
  assert.doesNotMatch(main, /float-text achievement/, 'plus de toast flottant superposé');

  const html = read('public/index.html');
  const cont = html.match(/<div id="block-container">([\s\S]*?)<div id="block" /)[1];
  assert.match(cont, /id="btn-minelog"/, 'bouton Journal à côté du bloc, pas dedans');
  assert.match(html, /<div id="minelog-panel" hidden role="dialog"/);
  const css = read('public/css/style.css');
  assert.match(css, /#event-toasts \{[^}]*pointer-events: none/);
  assert.match(css, /\.float-text\.dmg\s*\{[^}]*z-index: 998/);
  assert.match(css, /prefers-reduced-motion[\s\S]*\.evt-toast/);

  const i18n = read('public/js/i18n.js');
  for (const key of ['gem_log', 'chest_log', 'filter_mine', 'filter_all', 'filter_aria', 'local_note']) {
    assert.strictEqual(i18n.split(`${key}:`).length - 1, 4, `clé ${key} en fr/en/nl/es`);
  }
  assert.strictEqual(i18n.split('minelog: {').length - 1, 4);
});
