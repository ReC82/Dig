/**
 * #120 (reprise du 28/12/2026) : les fenêtres de découverte attendent la fin de la Rage — acquisition immédiate, ordre gardé, aucun doublon,
 * CAPTCHA et duel respectés, objet de collection retrouvé après un F5. Vraies sections de public/js/main.js exécutées en vm, horloge simulée.
 * Lancer : npm test
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
const cut = (from, to) => { const a = main.indexOf(from), b = main.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return main.slice(a, b); };

function page({ storage = new Map(), owned = [] } = {}) {
  const els = new Map(), calls = [], timers = [];
  let now = 1_000_000;
  const mk = id => { const e = { id, hidden: true, textContent: '', className: '', style: {}, children: [], getClientRects: () => [1],
    classList: { add() {}, remove() {}, toggle() {} }, appendChild(c) { this.children.push(c); }, append(...c) { this.children.push(...c); },
    replaceChildren(...c) { this.children = c; }, focus() { doc.activeElement = this; } }; els.set(id, e); return e; };
  const $ = id => els.get(id) || mk(id);
  const dialogs = ['discovery-modal', 'chest-modal', 'find-modal', 'antibot-modal'];
  dialogs.forEach($);
  const doc = { activeElement: null, getElementById: $, createElement: tag => ({ tag }), contains: () => true, hidden: false,
    querySelectorAll: sel => (sel.startsWith('#antibot-modal') ? [...[$('antibot-modal')].filter(d => !d.hidden), ...(rage.trial && sel.includes('.rt-modal') ? [{}] : [])] : dialogs.map($)) };
  const rage = { active: false, starting: false, known: true };
  const finds = ['a', 'b', 'c'].map(id => ({ id, seriesId: 's', icon: '🎁', rarity: 'commun' }));
  const D = class extends Date { static now() { return now; } };
  const ctx = vm.createContext({ console, JSON, Math, Object, Array, Number, String, Boolean, Set, Map, Promise, Date: D, Intl, RegExp,
    document: doc, setTimeout: (fn, ms) => { timers.push({ at: now + (ms || 0), fn }); return timers.length; }, clearTimeout() {},
    localStorage: { getItem: k => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    t: (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k), I18n: { getCurrent: () => 'fr' },
    DigRage: { isActive: () => rage.active, isStarting: () => rage.starting, isKnown: () => rage.known },
    DigPvp: { busy: false }, DigToasts: { show: m => calls.push(['toast', m.icon, m.text]) },
    GameState: { collection: [...owned] },
    Collection: { SEASONS: {}, FINDS: finds, SERIES: [{ id: 's' }], seriesOf: () => ({ id: 's', icon: '📦' }), seriesName: () => 'S', displayName: f => f.id, story: () => '',
      getById: id => finds.find(f => f.id === id), isArchived: () => false },
    Chests: { rewardLabel: r => r.label, isRemarkable: () => false }, IconLibrary: { render() {} },
    COLLECTION_ARCHIVED_SERIES: new Set(), _collectionArchivesOpen: false, _account: { id: 7 }, blockAnimating: true, _antibotRecipe: false,
    isViewActive: () => false, setNavBadge() {}, renderEvents() {}, renderCollection() {}, renderStats() {}, renderBoostBanner() {}, _relicBadge() {},
    nextBlock: () => calls.push(['next']), Save: { save: () => calls.push(['save']) }, _logMineEvent() {}, showAchievement() {},
    _apiFetch: async (m, u, b) => { calls.push([m, u, b]); return { ok: true, data: {} }; } });
  vm.runInContext([cut('function _badgeText(map)', "/** Critère d'un badge"), cut('function _onEventFinds(list)', 'let _eventsReq = 0;'),
    cut('function handleFindDrop(find)', '// ── Particules'), cut('function _renderChestLot(', '// ── Pioche à charges (#71)'),
    'this.unknown = ms => { _rageUnknownUntil = Date.now() + ms; };'].join('\n'), ctx);
  const tick = ms => { const end = now + ms; for (;;) { const i = timers.map((x, k) => [x.at, k]).filter(x => x[0] <= end).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]; if (!i) break; const x = timers.splice(i[1], 1)[0]; now = Math.max(now, x.at); x.fn(); } now = end; };
  const find = id => { ctx.GameState.collection.push(id); ctx.handleFindDrop(finds.find(f => f.id === id)); };
  const souvenir = id => ctx._onEventFinds([{ discoveryId: id, icon: '🔔', names: { fr: `souvenir ${id}` }, rarity: 'rare', eventNames: { fr: 'Noël' } }]);
  return { ctx, $, calls, tick, rage, storage, find, souvenir, title: () => ($('discovery-modal').hidden ? null : $('discovery-title').textContent), close: () => $('btn-discovery-close').onclick() };
}
const acks = g => g.calls.filter(c => c[0] === 'POST' && /ack/.test(c[1])).map(c => c[2].ids[0]);

test('sans Rage : fenêtre immédiate, fermable tout de suite, aucun signal', () => {
  const g = page();
  g.find('a');
  assert.strictEqual(g.title(), 'a');
  g.close();
  assert.strictEqual(g.title(), null);
  assert.ok(!g.calls.some(c => c[0] === 'toast'));
});

test('Rage : hebdo + mensuelle + hebdo en attente, minage libre ; à la fin, une par une dans l\'ordre, sans doublon', () => {
  const g = page();
  g.rage.active = true;
  g.find('a'); g.souvenir(41); g.find('b'); g.souvenir(41);
  g.tick(29_000);
  assert.strictEqual(g.title(), null);
  assert.strictEqual(g.ctx.discoveryOpen(), false, 'les coups restent comptés');
  assert.deepStrictEqual(acks(g), [], 'souvenir non acquitté : le serveur le représente après un F5');
  assert.strictEqual(g.calls.filter(c => c[0] === 'toast' && c[2] === 'events.disc_signal').length, 4);
  g.rage.active = false;
  g.tick(400);
  assert.strictEqual(g.title(), 'a');
  g.close();
  assert.strictEqual(g.title(), 'a', 'dernier coup de la Rage : ne ferme pas la fenêtre');
  g.tick(900); g.close(); g.tick(200);
  assert.strictEqual(g.title(), 'souvenir 41');
  g.close(); g.tick(200);
  assert.strictEqual(g.title(), 'b');
  g.close(); g.tick(5000);
  assert.strictEqual(g.title(), null);
  assert.deepStrictEqual(acks(g), [41]);
});

test('Rage relancée entre deux fenêtres, ou en train de démarrer : la suivante attend de nouveau', () => {
  const g = page();
  g.rage.starting = true;
  g.find('a'); g.find('b');
  assert.strictEqual(g.title(), null);
  g.rage.starting = false; g.tick(400);
  assert.strictEqual(g.title(), 'a');
  g.tick(900); g.close();
  g.rage.active = true; g.tick(5000);
  assert.strictEqual(g.title(), null);
  g.rage.active = false; g.tick(400);
  assert.strictEqual(g.title(), 'b');
});

test('fin de Rage sous CAPTCHA, duel ou autre fenêtre : la découverte attend, le CAPTCHA n\'est jamais retardé', () => {
  const g = page();
  g.rage.active = true; g.find('a'); g.rage.active = false;
  g.$('antibot-modal').hidden = false; g.tick(3000);
  assert.strictEqual(g.title(), null);
  g.$('antibot-modal').hidden = true; g.ctx.DigPvp.busy = true; g.tick(3000);
  assert.strictEqual(g.title(), null);
  g.ctx.DigPvp.busy = false; g.$('find-modal').hidden = false; g.tick(3000);
  assert.strictEqual(g.title(), null);
  g.$('find-modal').hidden = true; g.tick(400);
  assert.strictEqual(g.title(), 'a');
});

test('mine d\'essai des potions ouverte (sa Rage est à part) : la découverte attend sa fermeture', () => {
  const g = page();
  g.rage.trial = true; g.find('a'); g.tick(60_000);
  assert.strictEqual(g.title(), null);
  g.rage.trial = false; g.tick(400);
  assert.strictEqual(g.title(), 'a');
  const wild = fs.readFileSync(path.join(ROOT, 'public/js/wildCave.js'), 'utf8'), trial = fs.readFileSync(path.join(ROOT, 'public/js/rageTest.js'), 'utf8');
  assert.match(trial, /el\('div', 'rt-modal'\)/); assert.match(wild, /'wc-modal'/);
  for (const js of [wild, trial]) assert.match(js, /root\.remove\(\)/, 'retirée du DOM : jamais bloquée');
});

test('F5 pendant la Rage : objet de collection retrouvé une fois, jamais s\'il est déjà vu ou pas possédé', () => {
  const g = page();
  g.rage.active = true; g.find('a'); g.find('b');
  // Rechargement : « b » n'était pas dans la sauvegarde ; état de la Rage pas encore connu
  const h = page({ storage: g.storage, owned: ['a'] });
  h.rage.known = false; h.ctx.unknown(8000);
  h.ctx._restoreCollectionDiscoveries();
  h.tick(2000);
  assert.strictEqual(h.title(), null, 'rien tant que la Rage n\'est pas connue');
  h.rage.known = true; h.rage.active = true; h.tick(10_000);
  assert.strictEqual(h.title(), null);
  h.rage.active = false; h.tick(400);
  assert.strictEqual(h.title(), 'a');
  h.tick(900); h.close(); h.tick(1000);
  assert.strictEqual(h.title(), null);
  const i = page({ storage: g.storage, owned: ['a', 'b'] });
  i.ctx._restoreCollectionDiscoveries();
  assert.strictEqual(i.title(), null, 'déjà vue : plus jamais');
  // Serveur muet sur la Rage : attente bornée
  const j = page(); j.rage.known = false; j.ctx.unknown(8000); j.find('c'); j.tick(8500);
  assert.strictEqual(j.title(), 'c');
});

test('coffre pendant la Rage : bloc suivant aussitôt, fenêtre à son tour après la Rage sans rejouer le bloc', () => {
  const g = page(), type = { name: 'coffre', rarityKey: 'rare' };
  g.rage.active = true;
  g.ctx.showChestPopup(type, { type: 'coins', label: '50 🪙' }); g.find('a');
  assert.strictEqual(g.ctx.blockAnimating, false);
  assert.strictEqual(g.calls.filter(c => c[0] === 'next').length, 1);
  assert.strictEqual(g.$('chest-modal').hidden, true);
  assert.ok(g.calls.some(c => c[0] === 'toast' && /50 🪙/.test(c[2])), 'contenu annoncé');
  g.rage.active = false; g.tick(2000);
  assert.strictEqual(g.$('chest-modal').hidden, false);
  assert.strictEqual(g.title(), null, 'jamais deux fenêtres à la fois');
  g.$('btn-collect-chest').onclick(); g.tick(400);
  assert.strictEqual(g.$('chest-modal').hidden, true);
  assert.strictEqual(g.title(), 'a');
  assert.strictEqual(g.calls.filter(c => c[0] === 'next').length, 1, 'fermer ne passe pas un bloc');
  // Hors Rage : inchangé
  const h = page();
  h.ctx.showChestPopup(type, { type: 'coins', label: 'x' });
  assert.strictEqual(h.$('chest-modal').hidden, false);
  assert.strictEqual(h.ctx.blockAnimating, true);
  h.$('btn-collect-chest').onclick();
  assert.strictEqual(h.calls.filter(c => c[0] === 'next').length, 1);
});

test('branchements : reprise avant les souvenirs, trophée, « Quoi de neuf », installation et annonce des duels', () => {
  assert.match(main, /_rageUnknownUntil = Date\.now\(\) \+ RAGE_UNKNOWN_MAX_MS;.*\n\s*_restoreCollectionDiscoveries\(\);\n[^\n]*\n\s*_loadPendingDiscoveries\(\);/);
  assert.match(main, /if \(_rageBusy\(\)\) \{ _queueWindow\(show\); return; \}/);
  assert.match(cut('function _whatsNewCanShow()', '\n}'), /_rageBusy\(\)/);
  assert.match(cut('function _installPromptCanShow()', '\n}'), /_rageBusy\(\)/);
  assert.match(main, /DigPvp\.init\(\{[^\n]*quiet: _rageBusy/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/js/pvp.js'), 'utf8'), /!deps\.quiet\(\)\) _showIntro\(\)/);
});
