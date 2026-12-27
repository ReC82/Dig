'use strict';
/**
 * #195 — écran Dig compact : valeurs dans les barres, contraste à tout pourcentage, un seul accès « Bonus », ×2 expliqué
 * avant de lancer la pub, jauge de Rage reconstruite seulement si sa structure change. Mesures en pixels et captures :
 * test/e2e/mine-compact-195.e2e.js.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('public/index.html'), css = read('public/css/style.css'), main = read('public/js/main.js'), rage = read('public/js/rage.js');

const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const onWhite = h => 1.05 / (lum(h) + 0.05);

test('barres : texte blanc lisible (≥ 4,5) sur chaque remplissage et sur le vide', () => {
  const rules = ['#hp-bar', '#hp-bar.low', '#hp-bar.critical', '#pick-charges-fill', '.pick-charges.is-blunt #pick-charges-fill', '.rage-fill'];
  for (const sel of rules) {
    const m = css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.#]/g, '\\$&')}\\s*\\{[^}]*linear-gradient\\(180deg, (#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`));
    assert.ok(m, sel);
    for (const c of [m[1], m[2]]) assert.ok(onWhite(c) >= 4.5, `${sel} ${c} : ${onWhite(c).toFixed(2)}`);
  }
  const bg = css.match(/#hp-bar-wrap, \.rage-gauge, \.pick-charges-bar \{[^}]*background: (#[0-9a-f]{6});/);
  assert.ok(onWhite(bg[1]) >= 4.5);
  assert.match(css, /#hp-text, \.pick-charges-text, \.rage-label \{[^}]*color: #fff;/);
});

test('PV et charges écrits dans leur barre ; recharge : icône nommée', () => {
  assert.match(html, /<div id="hp-bar-wrap">\s*<div id="hp-bar"><\/div>\s*<div id="hp-text"><\/div>\s*<\/div>/);
  assert.match(html, /<div class="pick-charges-bar"><div id="pick-charges-fill"><\/div><span id="pick-charges-text"/);
  assert.match(html, /<button id="btn-pick-refill"[^>]*data-i18n-aria="pickaxe\.refill_aria"[^>]*>\s*<svg/);
  assert.match(main, /getElementById\('btn-pick-refill'\)\.addEventListener\('click', \(\) => _openShopTab\('pickaxe'\)\)/);
});

test('×2 : l\'icône ouvre l\'explication, seul « Regarder » lance la pub', () => {
  const open = main.match(/getElementById\('btn-bonus-boost'\)\.addEventListener\('click',[^\n]*/)[0];
  assert.match(open, /_toggleBonusPop/);
  assert.doesNotMatch(open, /showRewardedAd/);
  assert.strictEqual(main.split('Monetization.showRewardedAd(').length, 2, 'un seul point de lancement');
  assert.ok(main.indexOf('Monetization.showRewardedAd(') > main.indexOf("getElementById('btn-bonus-watch').addEventListener"));
});

test('Bonus : un bouton, la fiche à onglets existante', () => {
  assert.match(html, /<button id="btn-block-bonus"[^>]*aria-haspopup="dialog"[^>]*data-i18n-aria="blk\.open_bonus"/);
  assert.match(main, /getElementById\('btn-block-bonus'\)\?\.addEventListener\('click', e => HudSheets\.open\('block', e\.currentTarget, 'dmg'\)\)/);
});

test('Duel : image « deux mineurs », épées en repli, libellé toujours affiché', () => {
  assert.match(read('public/js/pvp.js'), /data-ui-icon="duel">⚔️</);
  assert.doesNotMatch(read('public/css/pvp.css'), /pvp-entry-label \{ display: none/);
});

test('Rage : ouvrir la jauge ou les potions ne consomme rien et ne reconstruit pas la barre à chaque tick', () => {
  // DOM minimal
  let built = 0;
  const node = tag => {
    const n = { tag, children: [], dataset: {}, style: {}, attrs: {}, hidden: false, on: {}, _t: '', className: '' };
    Object.assign(n, {
      append: (...c) => { n.children.push(...c); }, appendChild: c => { n.children.push(c); return c; },
      setAttribute: (k, v) => { n.attrs[k] = v; }, getAttribute: k => n.attrs[k] ?? null, addEventListener: (k, f) => { n.on[k] = f; },
      contains: () => false, querySelector: () => null, replaceWith() {},
    });
    Object.defineProperty(n, 'textContent', { get: () => n._t, set: v => { n._t = v; if (n === host) { n.children = []; built++; } } });
    return n;
  };
  const host = node('div');
  const all = n => [n, ...n.children.flatMap(all)];
  const find = cls => all(host).find(n => n.className.split(' ').includes(cls));
  global.document = { getElementById: id => (id === 'rage-bar' ? host : null), createElement: node, addEventListener() {}, activeElement: null };
  global.window = { matchMedia: () => ({ matches: false }) };
  global.GameState = { stats: { rageHits: 0 } };
  global.I18n = { getCurrent: () => 'fr' };
  delete require.cache[require.resolve('../public/js/rage.js')];
  const R = require('../public/js/rage.js');
  const calls = [];
  const state = { gauge: 170, threshold: 1000, holdMs: 3000, naturalSecs: 30, milestones: [], active: null, potions: [{ item: 'rage_1', secs: 30, owned: 3, names: { fr: 'Rage I' } }] };
  R.setDeps({ api: async (m, p) => { calls.push(`${m} ${p}`); return { ok: true, status: 200, data: { ...state, serverNow: Date.now() } }; } });
  return R.load().then(() => {
    assert.strictEqual(find('rage-label')._t, 'Rage 17 %');
    assert.strictEqual(find('rage-fill').style.width, '17%');
    assert.strictEqual(find('rage-pn')._t, '3');
    const n = built;
    for (let i = 0; i < 30; i++) R.noteHit({ full: true }, false);
    assert.strictEqual(find('rage-label')._t, 'Rage 20 %');
    assert.strictEqual(built, n, 'même structure : aucun élément recréé');
    find('rage-pbtn').on.click();
    assert.ok(find('rage-pick') && find('rage-drink'));
    find('rage-gauge-btn').on.click();
    assert.ok(find('rage-pop') && !find('rage-pick'), 'un seul panneau à la fois');
    assert.ok(R.isPopOpen());
    R.closePop();
    assert.ok(!find('rage-pop'));
    assert.deepStrictEqual(calls, ['GET /api/rage'], 'aucune consommation ni activation');
    state.potions = [];   // potions réelles fermées à ce compte (#139) : jauge et explication seules
    return R.load();
  }).then(() => {
    assert.ok(find('rage-gauge-btn') && !find('rage-pbtn'), 'sans accès : aucun bouton de potion');
    find('rage-gauge-btn').on.click();
    assert.ok(find('rage-help') && !all(host).some(n => /potion/i.test(n._t)), 'l\'explication ne parle pas des potions');
  }).finally(() => { for (const k of ['document', 'window', 'GameState', 'I18n']) delete global[k]; });
});
