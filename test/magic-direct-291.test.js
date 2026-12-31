/**
 * #291 — Z tracé directement sur le bloc : reconnaissance à la taille du bloc, tapes jamais prises pour un tracé, abandons (second doigt, pointercancel,
 * bloc changé, sortie, onglet), clic de souris avalé une seule fois, aucun écouteur laissé, points acceptés par le serveur.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const D = require('../public/js/blockDraw'), G = require('../public/js/spellGesture'), { bench } = require('../tools/magic/gesture-bench-291');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** Cible d'événements minimale. */
const target = () => { const m = new Map(); return { addEventListener: (t, f) => { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); }, removeEventListener: (t, f) => m.get(t)?.delete(f), fire: (t, e = {}) => [...(m.get(t) || [])].forEach(f => f(e)), count: () => [...m.values()].reduce((s, x) => s + x.size, 0) }; };
function stage({ on = true } = {}) {
  let t = 1000; const saved = ['window', 'document', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const win = target(), doc = target(), set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('window', win); set('document', doc); set('performance', { now: () => t }); set('requestAnimationFrame', f => { f(); return 0; }); set('cancelAnimationFrame', () => {});
  const el = { ...target(), offsetWidth: 160, getBoundingClientRect: () => ({ left: 100, top: 200, width: 160, height: 160 }) }, log = { done: [], near: 0, trail: [], start: 0 }; let block = 7;
  const d = D.attach(el, { on: () => on, bind: () => block, same: b => b === block, start: () => log.start++, trail: p => log.trail.push(p), near: () => log.near++, done: (g, p, b) => log.done.push([g, p, b]) });
  const ev = (x, y, o = {}) => ({ pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, buttons: 1, clientX: 100 + x * 160, clientY: 200 + y * 160, ...o });
  const down = (x, y, o) => { doc.fire('pointerdown', ev(x, y, o)); el.fire('pointerdown', ev(x, y, o)); }, move = (x, y, o) => { t += 12; win.fire('pointermove', ev(x, y, o)); }, up = (x, y, o) => win.fire('pointerup', ev(x, y, o));
  const walk = (v, o, stop = Infinity) => { let n = 0; for (let i = 0; i < v.length - 1; i++) for (let k = 1; k <= 12; k++) { if (n++ >= stop) return; move(v[i][0] + (v[i + 1][0] - v[i][0]) * k / 12, v[i][1] + (v[i + 1][1] - v[i][1]) * k / 12, o); } };
  return { d, log, win, doc, el, down, move, up, walk, tick: ms => { t += ms; }, next: () => { block++; }, idle: () => win.count() + doc.count() === 0,
    draw: (v, o) => { down(...v[0], o); walk(v, o); up(...v[v.length - 1], o); }, end: () => saved.forEach(([k, p]) => (p ? Object.defineProperty(globalThis, k, p) : delete globalThis[k])) };
}
const Z = [[.18, .2], [.82, .2], [.18, .8], [.82, .8]];
const run = (name, fn, opt) => test(name, () => { const s = stage(opt); try { fn(s); } finally { s.end(); } });

test('banc simulé : Z reconnus à la taille du bloc, autres gestes jamais, traits et glissades ignorés sans message', () => {
  const n = 150, r = bench(n);
  for (const [k, v] of Object.entries(r)) if (v.good) assert.ok(v.glyph >= n * 0.98, `${k} : ${JSON.stringify(v)}`); else assert.ok(v.glyph <= n * 0.02, `${k} : ${JSON.stringify(v)}`);
  for (const k of ['trait', 'diagonale', 'défilement', 'petit Z', 'tape qui glisse', 'aller-retour']) assert.strictEqual(r[k].none, n, k);
});
for (const pointerType of ['touch', 'pen', 'mouse']) run(`tracé ${pointerType} : un seul sort, points acceptés par le serveur, bloc du départ`, s => {
  s.draw(Z, { pointerType }); assert.strictEqual(s.log.done.length, 1); const [g, p, b] = s.log.done[0];
  assert.deepStrictEqual([g, b, G.accept({ points: p }).ok, s.log.start], ['z', 7, true, 1]); assert.ok(s.idle(), 'aucun écouteur laissé');
  assert.deepStrictEqual([s.d.swallowClick(), s.d.swallowClick()], [pointerType !== 'touch', false], 'clic final avalé une fois, hors tactile');
});
run('tapes : rapides, maintenues, tremblées ou à deux pouces, jamais un tracé ni un clic avalé', s => {
  for (let i = 0; i < 40; i++) { s.down(.5, .5, { pointerType: 'mouse' }); s.move(.52, .53, { pointerType: 'mouse' }); s.up(.52, .53, { pointerType: 'mouse' }); assert.strictEqual(s.d.swallowClick(), false); s.tick(60); }
  s.down(.4, .4); for (let i = 0; i < 200; i++) s.move(.4 + (i % 3) * .01, .4); s.up(.4, .4);   // maintien tremblé : longueur sans déplacement
  // Tapes qui se suivent aux quatre coins d'un Z : quatre contacts, aucun tracé
  for (const [x, y] of Z) { s.down(x, y); s.up(x, y); s.tick(70); }
  s.down(.2, .2); s.down(.8, .8, { pointerId: 2, isPrimary: false }); s.up(.2, .2); s.up(.8, .8, { pointerId: 2 });
  assert.deepStrictEqual([s.log.done.length, s.log.near, s.log.start, s.log.trail.length], [0, 0, 0, 0]); assert.ok(s.idle());
});
run('abandons sans sort ni message : second doigt, annulation du navigateur, sortie, onglet, bloc changé, trop lent', s => {
  const half = () => { s.down(...Z[0]); s.walk(Z, {}, 20); assert.ok(s.d.isDrawing()); }, rest = () => { s.walk(Z.slice(2), {}); s.up(...Z[3]); };
  half(); s.down(.9, .9, { pointerId: 2, isPrimary: false }); rest();
  half(); s.win.fire('pointercancel', { pointerId: 1 }); rest();
  half(); s.move(1.5, .5); rest();
  half(); s.doc.fire('visibilitychange'); rest();
  half(); s.win.fire('blur'); rest();
  half(); s.win.fire('resize'); rest();
  half(); s.d.cancel(); rest();
  s.down(...Z[0]); s.walk(Z); s.next(); s.up(...Z[3]);
  s.down(...Z[0]); s.walk(Z); s.tick(6000); s.up(...Z[3]);
  assert.deepStrictEqual([s.log.done.length, s.log.near], [0, 0]); assert.strictEqual(s.log.trail.at(-1), null, 'trait effacé'); assert.ok(s.idle());
  s.draw(Z); assert.strictEqual(s.log.done.length, 1, 'le tracé suivant marche');
});
run('essai manqué signalé une fois ; trait et bouton droit ignorés', s => {
  s.draw([[.2, .2], [.8, .2], [.8, .8], [.2, .8], [.2, .2]]); assert.strictEqual(s.log.near, 1); s.draw([[.1, .5], [.9, .5]], { pointerType: 'mouse' }); assert.strictEqual(s.d.swallowClick(), false, 'un glissé ordinaire à la souris reste un coup');
  s.draw(Z, { pointerType: 'mouse', button: 2 }); s.down(...Z[0], { pointerType: 'mouse' }); s.walk(Z, { pointerType: 'mouse', buttons: 0 }); s.up(...Z[3], { pointerType: 'mouse' }); assert.deepStrictEqual([s.log.near, s.log.done.length], [1, 0]);
});
run('magie fermée ou inconnue : rien n\'est écouté', s => { s.down(...Z[0]); assert.ok(s.idle()); s.walk(Z); s.up(...Z[3]); assert.deepStrictEqual([s.log.done.length, s.log.trail.length], [0, 0]); }, { on: false });

test('raccords : minage inchangé, même route de sort, symboles extensibles', () => {
  const src = read('public/js/blockDraw.js'), main = read('public/js/main.js'), M = read('public/js/magic.js');
  assert.ok(!/preventDefault|stopPropagation|setPointerCapture/.test(src), 'le module n\'annule aucun événement');
  assert.match(main, /elBlock\.addEventListener\('touchstart', \(e\) => \{\n {2}e\.preventDefault\(\);\n {2}const \{ x, y \} = coordsFrom\(e\);\n {2}onBlockHit\(x, y, e\);/, 'coup au contact, sans attente');
  assert.strictEqual(main.split('/api/magic/cast').length - 1, 1); assert.ok(!/\/api\/magic\/cast/.test(M), 'le sort passe toujours par la partie');
  assert.match(read('public/index.html'), /js\/spellGesture\.js[^]*js\/blockDraw\.js[^]*js\/magic\.js/);
  assert.deepStrictEqual(G.GLYPHS.map(g => g.id), ['z']); assert.strictEqual(G.identify([[0, 0], [1, 1]]), null);
});
