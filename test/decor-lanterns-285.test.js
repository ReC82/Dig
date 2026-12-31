/**
 * Décor de la galerie (#285) : voile sombre réglable, lueurs des lanternes ancrées, sans clic, fixes en mouvement réduit. Lancer : npm test
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const look = require('../server/gameLook');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = read('public/css/gallery.css').replace(/\/\*[\s\S]*?\*\//g, ''), html = read('public/index.html');
const rule = sel => { const i = css.indexOf(`${sel} {`); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf('}', i)); };

test('page : intacte aux valeurs par défaut ou invalides ; voile et lueur fixe posés sur <html> sinon ; rien en « classique »', () => {
  for (const c of [{}, null, { game_look_veil: '26', game_look_lanterns: 'on' }, { game_look_veil: '99' }, { game_look_veil: '1"><script>' }, { game_look_veil: '' }]) assert.strictEqual(look.page(html, c), html);
  assert.match(look.page(html, { game_look_veil: '0' }), /<html lang="fr" data-screen="dig" style="--decor-veil: 0">/);
  assert.match(look.page(html, { game_look_veil: '35', game_look_lanterns: 'off' }), /<html lang="fr" data-screen="dig" class="lanterns-still" style="--decor-veil: 0\.35">/);
  assert.strictEqual(look.page(html, { game_look: 'classique', game_look_veil: '35', game_look_lanterns: 'off' }), look.apply(html, 'classique'));
});

test('réglages du panel : bornés, mêmes défauts partout', () => {
  const v = (k, x) => look.validateConfigValue(k, x);
  for (const ok of ['0', '26', 40]) assert.strictEqual(v('game_look_veil', ok).value, String(ok));
  for (const bad of ['41', '-1', '12.5', 'x', '', '100']) assert.ok(v('game_look_veil', bad).error, bad);
  assert.strictEqual(v('game_look_lanterns', 'off').value, 'off'); assert.ok(v('game_look_lanterns', 'vite').error); assert.strictEqual(v('autre', '1'), null);
  assert.match(css, new RegExp(`--decor-veil: ${look.VEIL_DEFAULT / 100};`));
  assert.match(read('server/db.js'), new RegExp(`'game_look_veil', '${look.VEIL_DEFAULT}'`));
  assert.match(read('public/admin/admin.js'), new RegExp(`game_look_veil: .*Défaut ${look.VEIL_DEFAULT}\\..*min: 0, max: ${look.VEIL_MAX},`));
});

test('voile : dans le calque du décor seulement', () => {
  assert.strictEqual(css.split('var(--decor-veil)').length - 1, 2);
  assert.match(rule('[data-screen="dig"] #app::before'), /z-index: -1[\s\S]*var\(--decor-veil\)/);
});

test('lanternes : sous l\'interface, sans clic, masquées sans la feuille, opacité et transformation seulement', () => {
  assert.match(html, /<div id="app">\s*<div id="lanterns" aria-hidden="true" hidden><i class="ln-l"><\/i><i class="ln-r"><\/i><\/div>/);
  assert.match(rule('[data-screen="dig"] #lanterns'), /z-index: -1;.*pointer-events: none/);
  const frames = css.match(/@keyframes lantern-\S+ \{(?: [\d%, ]+\{[^}]*\})+ \}/g);
  assert.strictEqual(frames.length, 2);
  assert.match(css, /animation: lantern-glow [\d.]+s steps\(\d\) infinite/); assert.match(css, /animation: lantern-flame [\d.]+s steps\(\d\) infinite/);   // peu de mises à jour par seconde
  for (const f of frames) {
    for (const [, p] of f.matchAll(/[{;] *([a-z-]+):/g)) assert.ok(['opacity', 'transform'].includes(p), p);
    // Jamais éteinte, variation bornée entre deux étapes, mais assez ample pour se voir (essai du propriétaire du 31/12/2026)
    const o = [...f.matchAll(/opacity: ([\d.]+)/g)].map(m => +m[1]); o.push(o[0]);
    assert.ok(Math.min(...o) >= 0.3 && Math.max(...o) - Math.min(...o) >= 0.5); o.slice(1).forEach((x, i) => assert.ok(Math.abs(x - o[i]) <= 0.61));
    // Aucun flash : sommets de lumière par seconde, très en dessous du seuil de 3 par seconde (WCAG 2.3.1)
    const name = f.match(/lantern-\w+/)[0], sel = name === 'lantern-glow' ? '#lanterns .ln-r' : '#lanterns .ln-r::before';
    const peaks = o.slice(0, -1).filter((x, i) => x > o[(i || o.length - 1) - 1] && x > o[i + 1]).length;
    for (const d of [css.match(new RegExp(`${name} ([\\d.]+)s`))[1], rule(sel).match(/animation-duration: ([\d.]+)s/)[1]]) assert.ok(peaks / d < 1, `${name} : ${peaks} sommets en ${d} s`);
  }
});

test('lanternes : centre de chaque lueur sur la flamme peinte (image 900 × 1350, échelle = hauteur)', () => {
  const size = +css.match(/#lanterns i \{[^}]*height: (\d+)%/)[1] / 100;
  const at = (c, side) => { const m = rule(`#lanterns .${c}`).match(/top: ([\d.]+)%; transform: translateX\((-?[\d.]+)%\)/), y = (+m[1] / 100 + size / 2) * 1350, x = (size / 2 + (side * m[2] / 100) * size) * 1350; return [side > 0 ? x : 900 - x, y]; };
  for (const [got, want] of [[at('ln-l', 1), [160, 185]], [at('ln-r', -1), [843, 465]]]) got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) < 6, `${got} / ${want}`));
});

test('mouvement réduit, batterie faible, réglage du panel : lueur fixe ; onglet caché : pause', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ #lanterns i, #lanterns i::before \{ animation: none; \} \}/);
  for (const c of ['lanterns-still', 'low-power']) assert.match(css, new RegExp(`\\.${c} #lanterns i::before[^{]*\\{ animation: none; \\}`));
  assert.match(css, /\.tab-hidden #lanterns i::before \{ animation-play-state: paused; \}/);
});

test('festive.js pose les états « onglet caché » et « batterie faible »', async () => {
  const on = new Set(), ev = {}, bat = { charging: false, level: 0.1, addEventListener: (n, f) => { ev[n] = f; } };
  const document = { hidden: false, documentElement: { classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) } }, addEventListener: (n, f) => { ev[n] = f; }, getElementById: () => null };
  const ctx = vm.createContext({ document, navigator: { getBattery: async () => bat }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: { getItem: () => null }, console });
  vm.runInContext(`${read('public/js/festive.js')}\n;globalThis.F = DigFestive;`, ctx); ctx.F.bind();
  await new Promise(r => setTimeout(r, 5)); assert.deepStrictEqual([...on], ['low-power']);
  document.hidden = true; ev.visibilitychange(); assert.ok(on.has('tab-hidden'));
  document.hidden = false; ev.visibilitychange(); bat.charging = true; ev.chargingchange(); assert.strictEqual(on.size, 0);
});
