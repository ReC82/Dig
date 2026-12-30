/** Écran de chargement et icônes d'installation (#272). Lancer : npm test */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = require('../public/js/splash.js'), html = read('public/index.html'), manifest = JSON.parse(read('public/manifest.webmanifest'));

test('phrases : au moins 24, uniques, quatre langues, courtes ; statuts traduits', () => {
  assert.ok(S.PHRASES.length >= 24);
  for (const p of S.PHRASES) { assert.strictEqual(p.length, S.LANGS.length, p[0]); for (const x of p) assert.ok(x.trim() && x.length <= 68, x); }
  S.LANGS.forEach((l, i) => {
    assert.strictEqual(new Set(S.PHRASES.map(p => p[i])).size, S.PHRASES.length, l);
    assert.deepStrictEqual(Object.keys(S.UI[l]), Object.keys(S.UI.fr), l);
  });
});

test('tirage : jamais deux fois de suite la même, toutes accessibles, mémoire invalide tolérée', () => {
  const n = S.PHRASES.length;
  for (let last = 0; last < n; last++) {
    const seen = new Set(); for (let i = 0; i < n * 4; i++) seen.add(S.nextPhrase(last, () => i / (n * 4)));
    assert.ok(!seen.has(last)); assert.strictEqual(seen.size, n - 1);
  }
  for (const bad of [NaN, -1, n, 1e9]) for (const r of [0, 0.9999]) assert.ok(S.PHRASES[S.nextPhrase(bad, () => r)]);
});

test('langue : celle du joueur, sinon celle de l\'appareil, sinon le français', () => {
  assert.deepStrictEqual([['nl', 'en-GB'], [null, 'es-MX'], [null, 'de-DE'], ['it', 'en'], [null, undefined]].map(a => S.pickLang(...a)), ['nl', 'es', 'fr', 'fr', 'fr']);
});

test('page : écran et son script avant toute feuille de style, retiré par le démarrage du jeu', () => {
  const at = s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('<div id="dig-splash">') < at('src="js/splash.js') && at('src="js/splash.js') < at('rel="stylesheet"') && at('rel="stylesheet"') < at('<div id="app">'));
  assert.match(html, /class="spl-status" role="status"/); assert.match(html, /prefers-reduced-motion: reduce\) \{ \.spl-dots i \{ animation: none/);
  assert.doesNotMatch(html, /lang-pick-logo">⛏/);
  const main = read('public/js/main.js');
  assert.match(main, /renderStats\(\);\n  _splashDone\(\);/); assert.match(main, /_showLangPickScreen\(init\);\n    _splashDone\(\);/);
});

test('une seule couleur de fond : manifest, page, script et icônes (aucun carré visible au démarrage Android)', async () => {
  const bg = manifest.background_color;
  assert.strictEqual(S.BG, bg); assert.strictEqual(manifest.theme_color, bg); assert.ok(html.includes(`html { background: ${bg}; }`) && html.includes(`${bg};\n      color:`));
  const rgb = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16));
  for (const icon of manifest.icons) {
    const { data, info } = await sharp(path.join(ROOT, 'public', icon.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
    assert.deepStrictEqual(px(2, info.height >> 1), [...rgb, 255], icon.src);
    if (icon.purpose !== 'maskable') continue;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {   // rien hors de la zone sûre ronde
      if (Math.hypot(x - info.width / 2, y - info.height / 2) > info.width * 0.405) assert.deepStrictEqual(px(x, y), [...rgb, 255], `${x},${y}`);
    }
  }
});

test('ancienne pioche : plus aucune référence, noms de fichiers nouveaux (cache d\'un an)', () => {
  for (const f of ['public/index.html', 'public/manifest.webmanifest', 'public/sw.js', 'public/reinitialiser.html']) assert.doesNotMatch(read(f), /pwa\/icon-/, f);
});

/** Page minimale : exécute splash.js avec une horloge et des événements pilotés. */
function mount({ store = {}, language = 'fr-BE' } = {}) {
  const timers = [], on = { win: {}, doc: {} }, els = {}, calls = [];
  const el = () => ({ textContent: '', hidden: true, classes: new Set(), addEventListener(n, f) { this[n] = f; }, focus() { calls.push('focus'); }, get classList() { return { add: c => this.classes.add(c) }; }, remove() { this.gone = true; } });
  const root = Object.assign(el(), { querySelector: s => (els[s] ??= el()) }), app = {}, theme = { content: '#0f0f1a' };
  const ctx = { URL, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, navigator: { language }, location: { reload: () => calls.push('reload') },
    document: { getElementById: i => (i === 'dig-splash' ? root : app), querySelector: () => theme, addEventListener: (n, f) => { on.doc[n] = f; } },
    setTimeout: (f, ms) => timers.push({ f, ms }), setInterval: (f, ms) => timers.push({ f, ms, every: true }), clearTimeout: i => { if (i) timers[i - 1].off = true; }, clearInterval: i => { if (i) timers[i - 1].off = true; } };
  ctx.window = { addEventListener: (n, f) => { on.win[n] = f; }, removeEventListener: n => { delete on.win[n]; } };
  vm.runInNewContext(read('public/js/splash.js') + '\nthis.api = DigSplash;', ctx);
  const run = ms => timers.filter(x => x.ms === ms && !x.off).forEach(x => x.f());
  return { api: ctx.api, root, els, app, theme, calls, store, run, err: (tag, src) => on.win.error?.({ target: { tagName: tag, [tag === 'LINK' ? 'href' : 'src']: 'http://x' + src } }), dcl: () => { on.doc.DOMContentLoaded(); run(0); } };
}

test('prêt : gestes rendus aussitôt, couleur du jeu rétablie, retrait de la page, plus aucun échec possible', () => {
  const p = mount({ store: { dig_lang: 'en' } });
  assert.strictEqual(p.els['.spl-text'].textContent, 'Loading'); assert.strictEqual(p.theme.content, S.BG);
  const first = p.els['.spl-phrase'].textContent; p.run(6000); assert.notStrictEqual(p.els['.spl-phrase'].textContent, first);
  p.api.ready(); assert.ok(p.root.classes.has('is-ready')); assert.strictEqual(p.theme.content, '#0f0f1a');
  p.run(200); assert.ok(p.root.gone); p.run(10000); p.dcl();
  assert.ok(!p.root.classes.has('is-failed')); assert.strictEqual(p.els['.spl-retry'].hidden, true);
});

test('chargement long : Réessayer proposé, le jeu peut encore s\'ouvrir', () => {
  const p = mount(); p.run(10000);
  assert.strictEqual(p.els['.spl-retry'].hidden, false); assert.strictEqual(p.els['.spl-text'].textContent, S.UI.fr.slow);
  p.els['.spl-retry'].click(); assert.deepStrictEqual(p.calls, ['reload']);
  p.api.ready(); assert.ok(p.root.classes.has('is-ready'));
});

test('échec : fichier en cause affiché, Réessayer, jeu inaccessible ; un fichier secondaire manquant n\'empêche pas de jouer', () => {
  const p = mount(); p.err('SCRIPT', '/js/save.js?v=1'); p.dcl();
  assert.ok(p.root.classes.has('is-failed') && p.app.inert); assert.strictEqual(p.els['.spl-phrase'].textContent, '/js/save.js'); assert.strictEqual(p.els['.spl-retry'].hidden, false);
  p.api.ready(); assert.ok(!p.root.classes.has('is-ready'), 'un démarrage tardif ne masque pas l\'échec');
  const q = mount(); q.err('LINK', '/css/trades.css?v=1'); q.api.ready(); assert.ok(q.root.classes.has('is-ready'));
  const r = mount(); r.err('LINK', '/css/style.css?v=1'); r.api.ready(); assert.ok(r.root.classes.has('is-failed'), 'sans mise en page, le jeu est inutilisable');
});
