/**
 * Habillage « Galerie des mineurs » (#282) : page servie, retour arrière par le panel, portée limitée à la présentation. Lancer : npm test
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const look = require('../server/gameLook');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PORT = process.env.DIG_TEST_PORT_LOOK282 || '3482', BASE = `http://127.0.0.1:${PORT}`, KEY = crypto.randomBytes(16).toString('hex');
let child, dir;

test.before(async () => {
  dir = makeTmpDir('dig-look282-');
  child = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: dir, NODE_ENV: 'test', PORT, ADMIN_SECRET: KEY, SESSION_SECRET: crypto.randomBytes(32).toString('hex'), SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: path.join(dir, 'look.sqlite') } });
  for (let i = 0; i < 150; i++) { try { await fetch(`${BASE}/health`); return; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('serveur non démarré');
});
test.after(() => { child?.kill(); });

const home = async (p = '/') => (await fetch(BASE + p)).text();
const put = value => fetch(`${BASE}/api/admin/config`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ key: look.KEY, value }) });
const sheets = html => [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);

test('par défaut : galerie servie, feuille en dernier, versionnée', async () => {
  const html = await home(), list = sheets(html);
  assert.strictEqual(list.at(-1), 'css/gallery.css'); assert.match(html, /css\/gallery\.css\?v=/); assert.match(html, /name="theme-color" content="#2a180d"/);
});

test('retour arrière : « classique » rend la page sans la feuille, sans redémarrage ; valeur inconnue refusée ; retour à galerie', async () => {
  const before = await home();
  assert.strictEqual((await put('rose')).status, 400); assert.strictEqual(await home(), before);
  assert.strictEqual((await put('classique')).status, 200);
  for (const p of ['/', '/index.html']) {
    const html = await home(p);
    assert.doesNotMatch(html, /href="css\/gallery\.css/); assert.match(html, /name="theme-color" content="#0f0f1a"/);
    assert.deepStrictEqual(sheets(html), sheets(before).slice(0, -1), 'seule la feuille de la galerie disparaît');
  }
  assert.strictEqual((await put('galerie')).status, 200); assert.strictEqual(await home(), before);
});

test('réglage absent ou inconnu : galerie ; les autres clés ne sont pas concernées', () => {
  assert.strictEqual(look.lookOf({}), 'galerie'); assert.strictEqual(look.lookOf(null), 'galerie'); assert.strictEqual(look.lookOf({ game_look: ' classique ' }), 'classique');
  assert.strictEqual(look.validateConfigValue('league_mode', 'x'), null);
  assert.match(read('public/admin/admin.js'), /game_look: .*options: \['galerie', 'classique'\]/);
});

test('décor : fichier présent et léger, écran Dig seulement, jamais cliquable ; seules les lanternes (#285) bougent', () => {
  const css = read('public/css/gallery.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const files = [...css.matchAll(/url\('([^']+)'\)/g)].map(m => m[1]);
  assert.deepStrictEqual(files, ['/assets/decor/v1/galerie-droite.webp', '/assets/decor/v1/galerie.webp']);
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(ROOT, 'public', f)).size, 0) < 100_000);
  assert.match(css, /\[data-screen="dig"\] #app::before \{[^}]*pointer-events: none/);
  assert.match(css, /#block::before \{[^}]*pointer-events: none/);
  assert.doesNotMatch(css, /display: none|!important|mask|filter: (?!none)/);
  assert.deepStrictEqual([...css.matchAll(/@keyframes (\S+)/g)].map(m => m[1]), ['lantern-glow', 'lantern-flame']);
  assert.match(read('public/js/main.js'), /dataset\.screen = viewId/); assert.match(read('public/index.html'), /<html lang="fr" data-screen="dig">/);
});

test('contraste : teintes de texte communes ≥ 4,5 sur chaque fond commun', () => {
  const css = read('public/css/gallery.css'), v = n => css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))[1];
  const lum = h => { const f = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  for (const t of ['text', 'muted', 'gold', 'purple']) for (const b of ['bg', 'surface', 'surface2', 'panel', 'wood-lo']) {
    const r = (lum(v(t)) + 0.05) / (lum(v(b)) + 0.05); assert.ok(r >= 4.5, `${t} sur ${b} : ${r.toFixed(2)}`);
  }
});
