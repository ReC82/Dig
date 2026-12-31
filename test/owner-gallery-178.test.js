/**
 * #178 — Galerie privée du propriétaire : catalogue tiré des tables réelles, visuels manquants signalés, aucune donnée de
 * joueur ; accès par la session joueur du propriétaire seulement (page, JSON, images, export), refus partout ailleurs,
 * en-têtes privés, aucune écriture, aucune porte vers l'admin.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_OWNER_GALLERY || '3278';
const BASE = `http://127.0.0.1:${PORT}`;
const dir  = makeTmpDir('dig-gallery-178-');
process.env.DB_FILE = path.join(dir, 'http.sqlite');   // même base que le serveur : lue ici, écrite pour préparer les cas

const db = require('../server/db');
let child, gallery, creatures, conn;
const jar = {};
const get = (url, who, headers = {}) => fetch(BASE + url, { redirect: 'manual', headers: { ...(who && jar[who] ? { Cookie: jar[who] } : {}), ...headers } });
const post = (url, body, who) => fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(who ? { Cookie: jar[who] } : {}) }, body: JSON.stringify(body) });
async function register(name) {
  const r = await post('/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
  assert.strictEqual(r.status, 200, name);
  jar[name] = r.headers.get('set-cookie').split(';')[0];
}
const ROUTES = () => ['/galerie', '/api/galerie', '/api/galerie/export', `/api/galerie/image/${imageKey}/mini`, `/api/galerie/image/${imageKey}/grande`];
let imageKey = '0'.repeat(24);

test.before(async () => {
  child = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, PORT, NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), ADMIN_SECRET: crypto.randomBytes(32).toString('hex'), SESSIONS_DIR: path.join(dir, 'sessions') } });
  let log = ''; child.stderr.on('data', d => { log += d; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) break; } catch (_) { /* démarrage */ }
    if (i > 300 || child.exitCode !== null) throw new Error(`serveur de test absent : ${log.slice(-800)}`);
    await new Promise(r => setTimeout(r, 100));
  }
  db.initDb(); conn = db.getDb();
  creatures = require('../server/creatures');
  gallery = require('../server/ownerGallery');
  await register('lody'); await register('voisin');
  assert.strictEqual(conn.prepare("SELECT id FROM users WHERE username = 'lody'").get().id, 1);
  imageKey = (await (await get('/api/galerie', 'lody')).json()).buildings.flatMap(b => b.steps).find(s => s.image).image;
});
test.after(() => { child?.kill(); });

test('catalogue : toutes les espèces et tous les bâtiments des tables réelles, états et sources cohérents', () => {
  const g = gallery.catalogue();
  assert.deepStrictEqual(g.diglings.map(d => d.id).sort(), creatures.species().map(s => s.id).sort());
  const village = require('../server/village');
  assert.deepStrictEqual(g.buildings.filter(b => b.group === 'village').map(b => b.id), village.catalog().map(t => `village:${t.id}`));
  for (const d of g.diglings) {
    assert.ok(['live', 'published', 'illustrated', 'draft'].includes(d.state));
    assert.strictEqual(d.missing.length, (d.image ? 0 : 1) + (d.egg ? 0 : 1), d.id);
  }
  // #262 : les œufs cachés viennent de la source, avec leurs données de jeu ; date du dernier changement du bestiaire
  const H = require('../server/hiddenEggs225'), cached = g.diglings.filter(d => d.sources.includes('hidden'));
  assert.strictEqual(cached.length, H.EDITIONS_225.length);
  for (const s of H.SPECIES_225) { const d = g.diglings.find(x => x.id === s.id); assert.ok(d.incubationHours > 0 && d.skills.length === 2 && d.diet && d.type, s.id); assert.deepStrictEqual(d.stats, s.stats, s.id); }
  assert.ok(cached.every(d => d.minDepth === null || d.minDepth >= 100)); assert.ok(!Number.isNaN(Date.parse(g.changedAt)));
  const house = g.buildings.find(b => b.id === 'village:maison');
  assert.ok(house.steps[0].image && !house.steps[0].reused);
  assert.ok(house.steps.slice(1).every(s => s.reused), 'niveau sans visuel propre : signalé, jamais caché');
  assert.ok(g.buildings.some(b => b.steps.some(s => s.missing)), 'bâtiment sans visuel : signalé');
  assert.ok(g.buildings.some(b => b.group === 'monument') && g.buildings.some(b => b.group === 'crop'));
});

test('mise à jour automatique : nouvelle espèce, puis visuel ajouté et édition limitée, sans toucher à la page', async () => {
  conn.prepare("INSERT INTO creature_species (id, rarity, names, def) VALUES ('essai178', 'rare', ?, '{}')").run(JSON.stringify({ fr: 'Essai <b>' }));
  const read = async () => (await (await get('/api/galerie', 'lody')).json()).diglings.find(d => d.id === 'essai178');
  let d = await read();
  assert.strictEqual(d.state, 'draft'); assert.deepStrictEqual(d.missing, ['créature', 'œuf']); assert.deepStrictEqual(d.sources, ['none']);
  conn.prepare("UPDATE creature_species SET image = '/assets/village/v1/house-1-256.webp', egg_image = '/assets/village/v1/well-1-256.webp' WHERE id = 'essai178'").run();
  conn.prepare("INSERT INTO creature_editions (id, species_id, cap, status, names) VALUES ('ed178', 'essai178', 20, 'draft', '{\"fr\":\"Edition essai\"}')").run();
  conn.prepare("INSERT INTO creature_edition_channels (edition_id, channel, quota, issued) VALUES ('ed178', 'mining', 20, 3)").run();
  d = await read();
  assert.strictEqual(d.state, 'illustrated'); assert.deepStrictEqual(d.sources, ['fossil']);
  assert.deepStrictEqual([d.editions[0].limited, d.editions[0].remaining, d.editions[0].cap], [true, 17, 20]);
  const html = await (await get('/galerie', 'lody')).text();
  assert.ok(!html.includes('Essai <b>') && html.includes('Essai \\u003cb>'), 'données échappées dans la page');
  // Fichier absent ou chemin hors du dossier des visuels : signalé manquant, jamais servi
  for (const bad of ['/assets/village/v1/absent.webp', '/assets/../js/main.js', '/api/me', 'https://example.org/a.webp']) {
    conn.prepare("UPDATE creature_species SET image = ? WHERE id = 'essai178'").run(bad);
    assert.strictEqual((await read()).image, null, bad);
  }
});

test('propriétaire connecté : page, données, images et export, sans clé admin', async () => {
  for (const url of ROUTES()) {
    const r = await get(url, 'lody');
    assert.strictEqual(r.status, 200, url);
    assert.match(r.headers.get('cache-control'), /^private, no-(store|cache)$/, url);
    assert.match(r.headers.get('vary'), /Cookie/); assert.match(r.headers.get('x-robots-tag'), /noindex/);
  }
  const page = await get('/galerie', 'lody');
  const csp = page.headers.get('content-security-policy');
  const nonce = /script-src 'nonce-([^']+)'/.exec(csp)[1];
  const html = await page.text();
  assert.ok(html.includes(`<script nonce="${nonce}">`) && !/__(NONCE|DATA|IMAGES)__/.test(html));
  new vm.Script(/<script[^>]*>([\s\S]*)<\/script>/.exec(html)[1]);
  const img = await get(`/api/galerie/image/${imageKey}/mini`, 'lody');
  assert.strictEqual(img.headers.get('content-type'), 'image/webp');
  const again = await get(`/api/galerie/image/${imageKey}/mini`, 'lody', { 'If-None-Match': img.headers.get('etag'), 'Cache-Control': 'max-age=0' });
  assert.strictEqual(again.status, 304);
  for (const url of [`/api/galerie/image/${'a'.repeat(24)}/mini`, `/api/galerie/image/${imageKey}/enorme`, '/api/galerie/image/..%2F..%2Fpackage.json/mini']) assert.strictEqual((await get(url, 'lody')).status, 404, url);
});

test('export : fichier autonome, miniatures intégrées, daté, proposé en téléchargement', async () => {
  const r = await get('/api/galerie/export', 'lody');
  assert.match(r.headers.get('content-disposition'), /^attachment; filename="galerie-dig-\d{4}-\d\d-\d\d-\d\d-\d\d\.html"$/);
  const html = await r.text();
  assert.ok(html.includes(`"${imageKey}":"data:image/webp;base64,`) && html.includes('"generatedAt":"'));
  assert.ok(!/(?:src|href)="https?:/.test(html), 'aucune ressource externe');
});

test('refus : anonyme 401, autre inscrit et VIP 404, quels que soient paramètres, en-têtes ou corps', async () => {
  const vip = conn.prepare("SELECT id FROM users WHERE username = 'voisin'").get().id;
  conn.prepare("INSERT INTO vip_grants (user_id, source, source_ref, days) VALUES (?, 'test', 'g178', 30)").run(vip);
  for (const url of ROUTES()) {
    for (const suffix of ['', '?user=lody&userId=1&owner=1&admin=1']) {
      const forged = { 'X-User': 'lody', 'X-User-Id': '1', 'X-Dig-Admin': '1' };
      const anon = await get(url + suffix, null, forged), other = await get(url + suffix, 'voisin', forged);
      assert.strictEqual(anon.status, 401, url); assert.strictEqual(other.status, 404, url);
      for (const r of [anon, other]) {
        assert.match(r.headers.get('cache-control'), /no-store/);
        assert.doesNotMatch(await r.text(), /mousselin|lithor|diglings|generatedAt/i, url);
      }
    }
  }
  assert.strictEqual((await get('/api/galerie', null, { Cookie: 'connect.sid=s%3Afaux.signature' })).status, 401);
  for (const u of ['/ownerGalleryPage.html', '/server/ownerGalleryPage.html', '/galerie.html']) assert.strictEqual((await get(u, 'voisin')).status, 404, u);
});

test('la session joueur du propriétaire n\'ouvre pas l\'admin ; aucune méthode d\'écriture ; aucune donnée de joueur ; aucune écriture en base', async () => {
  for (const u of ['/api/admin/creatures', '/api/admin/village']) assert.ok([401, 403].includes((await get(u, 'lody', { 'X-Dig-Admin': '1' })).status), u);
  for (const m of ['POST', 'PUT', 'DELETE']) for (const u of ['/galerie', '/api/galerie']) assert.strictEqual((await fetch(BASE + u, { method: m, headers: { Cookie: jar.lody } })).status, 404, `${m} ${u}`);
  const counts = () => conn.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().filter(t => !/^sqlite_/.test(t.name)).map(t => `${t.name}:${conn.prepare(`SELECT COUNT(*) n FROM "${t.name}"`).get().n}`).join();
  const before = counts(), v = conn.pragma('data_version', { simple: true });
  const json = await (await get('/api/galerie', 'lody')).text();
  await (await get('/api/galerie/export', 'lody')).text();
  assert.strictEqual(counts(), before); assert.strictEqual(conn.pragma('data_version', { simple: true }), v);
  assert.doesNotMatch(json, /lody|voisin|example\.invalid|userId|owner|updatedBy|publishedBy|briefs|prompt|costUsd|\/media\//i);
});

test('identité : ID et pseudo ensemble, mot de passe changé, compte renommé, déconnexion', async () => {
  const req = (userId, authVersion = 0) => ({ session: { userId, authVersion } });
  assert.strictEqual(gallery.accessOf(req(1)), 'owner');
  assert.strictEqual(gallery.accessOf(req(1, 7)), 'anonymous');
  assert.strictEqual(gallery.accessOf(req(999)), 'anonymous');
  assert.strictEqual(gallery.accessOf({ session: null }), 'anonymous');
  conn.prepare("UPDATE users SET username = 'renomme' WHERE id = 1").run();
  assert.strictEqual((await get('/galerie', 'lody')).status, 404);
  conn.prepare("UPDATE users SET username = 'lody', auth_version = auth_version + 1 WHERE id = 1").run();
  // /galerie n'est pas sous /api : le contrôle de version est fait par la galerie elle-même
  for (const url of ROUTES()) assert.strictEqual((await get(url, 'lody')).status, 401, url);
  conn.prepare('UPDATE users SET auth_version = 0 WHERE id = 1').run();
  const login = await post('/api/login', { username: 'lody', password: 'secret123' });
  jar.lody = login.headers.get('set-cookie').split(';')[0];
  const page = await get('/galerie', 'lody');
  assert.strictEqual(page.status, 200); await page.text();
  // Réponses en cours pendant la déconnexion : elles ne doivent pas recréer la session
  const pending = Array.from({ length: 12 }, (_, i) => get(i % 2 ? '/api/galerie' : `/api/galerie/image/${imageKey}/grande`, 'lody'));
  await Promise.all(pending);
  await post('/api/logout', {}, 'lody');
  for (const url of ROUTES()) assert.strictEqual((await get(url, 'lody')).status, 401, `après déconnexion ${url}`);
});

test('service worker et robots : la galerie n\'est jamais mise en cache ni annoncée', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.match(sw, /url\.pathname !== '\/' && url\.pathname !== '\/index\.html'\) return;/);
  assert.match(sw, /startsWith\('\/api\/'\)/);
  const pub = ['public/index.html', 'public/js/main.js', 'public/manifest.webmanifest'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('');
  assert.ok(!/['"(]\/galerie|api\/galerie/.test(pub));
  assert.ok(!fs.existsSync(path.join(ROOT, 'public/galerie.html')));
});
