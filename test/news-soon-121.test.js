/**
 * Onglet « Bientôt / Soon » du centre d'actualités (#121) :
 * - catégorie `soon` : brouillon invisible, publication, ordre d'affichage, image facultative validée,
 *   archivage ; jamais dans « À venir » / « Dernières », jamais comptée dans la pastille ;
 * - « Livré → Nouveautés » : devient une nouveauté ✨ du changelog (#102), non lue pour les joueurs ;
 * - décision écrite du propriétaire (« Inventaire et monuments historiques ») appliquée une seule fois,
 *   en première position, aucune annonce « missions » (#68 actif) ;
 * - routes HTTP (admin protégé, invité) et interface (onglet, textes FR/EN/NL/ES, panel).
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_SOON || '3159';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

const dir = makeTmpDir('dig-soon-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db   = require('../server/db');
const news = require('../server/news');

db.initDb();
news.init();
const conn = () => db.getDb();
let seq = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`soon_user_${++seq}`, 'x').lastInsertRowid;
const T4 = (fr, en = '', nl = '', es = '') => ({ fr, en, nl, es });

test('Bientôt : brouillon invisible, publié à part, ordre, sans pastille, archivage', () => {
  const user = newUser();
  const ordinary = news.publishItem(news.createItem({ titles: T4('Annonce ordinaire') }).id);
  const a = news.createItem({ category: 'soon', icon: '🔜', titles: T4('Plus tard', 'Later'), summaries: T4('Un jour.'), sortOrder: 5 });
  const b = news.createItem({ category: 'soon', titles: T4('En premier'), sortOrder: 0, imageUrl: '/img/ui/test.png' });
  const c = news.createItem({ category: 'soon', titles: T4('Sans ordre') });
  assert.strictEqual(a.status, 'draft');
  assert.strictEqual(b.imageUrl, '/img/ui/test.png');
  let v = news.publicView(user);
  assert.deepStrictEqual(v.soon, [], 'brouillon invisible');
  news.markSeen(user);
  for (const x of [a, b, c]) news.publishItem(x.id);
  v = news.publicView(user);
  assert.deepStrictEqual(v.soon.map(x => x.titles.fr), ['En premier', 'Plus tard', 'Sans ordre'], 'ordre croissant, sans ordre à la fin');
  assert.strictEqual(v.soon[0].imageUrl, '/img/ui/test.png');
  assert.ok(!('eventAt' in v.soon[0]) && !('publishAt' in v.soon[0]), 'aucune date servie');
  assert.ok(![...v.upcoming, ...v.latest].some(x => [a.id, b.id, c.id].includes(x.id)), 'jamais dans À venir / Dernières');
  assert.ok(v.latest.some(x => x.id === ordinary.id), 'annonces ordinaires intactes');
  assert.strictEqual(v.unread, 0, 'pas de pastille pour Bientôt');
  assert.strictEqual(news.publicView(null).soon.length, 3, 'visible des invités');
  news.archiveItem(c.id);
  assert.deepStrictEqual(news.publicView(user).soon.map(x => x.id), [b.id, a.id], 'archivée retirée');
  const adm = news.listAdmin({ category: 'soon' });
  assert.deepStrictEqual(adm.items.map(x => x.id), [b.id, a.id, c.id], 'filtre admin dans l\'ordre du jeu');
  assert.ok(adm.categories.includes('soon'));
  for (const x of [a, b]) news.archiveItem(x.id);
});

test('Bientôt : validations (ordre, image, pas de type changelog)', () => {
  const bad = input => assert.throws(() => news.createItem({ category: 'soon', titles: T4('X'), ...input }), news.NewsError);
  bad({ sortOrder: -1 });
  bad({ sortOrder: 1.5 });
  bad({ sortOrder: 'abc' });
  bad({ imageUrl: 'javascript:alert(1)' });
  bad({ imageUrl: 'data:image/png;base64,AAAA' });
  bad({ imageUrl: 'http://exemple.test/a.png' });
  bad({ imageUrl: '/img/../../etc/passwd' });
  bad({ kind: 'feature' });
  const ok = news.createItem({ category: 'soon', titles: T4('Image https'), imageUrl: 'https://exemple.test/a.png' });
  assert.strictEqual(ok.imageUrl, 'https://exemple.test/a.png');
  const ed = news.updateItem(ok.id, { sortOrder: 3, imageUrl: '' });
  assert.strictEqual(ed.sortOrder, 3);
  assert.strictEqual(ed.imageUrl, null);
  news.archiveItem(ok.id);
});

test('Livré → Nouveautés : nouveauté ✨ du changelog, non lue, hors Bientôt', () => {
  const user = newUser();
  conn().prepare("UPDATE users SET created_at = datetime('now', '-30 days') WHERE id = ?").run(user);
  const it = news.publishItem(news.createItem({ category: 'soon', titles: T4('Coffres rares'), summaries: T4('Bientôt.') }).id);
  news.markSeen(user);
  assert.strictEqual(news.publicView(user).changes.unread, 0);
  const d = news.deliverItem(it.id, { appLink: 'shop' });
  assert.strictEqual(d.category, 'update');
  assert.strictEqual(d.kind, 'feature');
  assert.strictEqual(d.status, 'published');
  assert.strictEqual(d.appLink, 'shop');
  assert.ok(d.availableAt);
  const v = news.publicView(user);
  assert.ok(!v.soon.some(x => x.id === it.id), 'quitte Bientôt');
  assert.ok(v.changes.items.some(x => x.id === it.id && x.kind === 'feature' && x.state === 'unread'), 'nouveauté non lue');
  assert.ok(v.unread >= 1, 'pastille : nouveauté livrée');
  assert.throws(() => news.deliverItem(it.id), /Bientôt/, 'seulement depuis Bientôt');
  const dr = news.createItem({ category: 'soon', titles: T4('Brouillon') });
  assert.strictEqual(news.deliverItem(dr.id).status, 'draft', 'un brouillon reste un brouillon');
  const ar = news.createItem({ category: 'soon', titles: T4('Archivée') });
  news.archiveItem(ar.id);
  assert.throws(() => news.deliverItem(ar.id), /archivée/);
  assert.ok(conn().prepare("SELECT 1 FROM news_log WHERE news_id = ? AND action = 'deliver'").get(it.id), 'journalisé');
});

test('décision du propriétaire : inventaire et monuments, une seule fois, en premier ; pas de missions', () => {
  assert.ok(news.SOON_DECISIONS.length >= 1);
  const texts = JSON.stringify(news.SOON_DECISIONS.map(d => d.item));
  assert.doesNotMatch(texts, /missions?/i, 'aucune annonce Bientôt pour les missions (#68 actif)');
  assert.doesNotMatch(texts, /\d+\s*%|\d{1,2}\/\d{1,2}|janvier|février|mars|202\d/i, 'ni date ni montant promis');
  const r1 = news.applySoonDecisions();
  assert.strictEqual(r1.filter(r => r.outcome === 'applied').length, news.SOON_DECISIONS.length);
  assert.deepStrictEqual(news.applySoonDecisions(), [], 'jamais rejouée');
  news.createItem({ category: 'soon', titles: T4('Autre'), sortOrder: 2 });
  news.publishItem(conn().prepare("SELECT id FROM news_items WHERE titles LIKE '%Autre%'").get().id);
  const soon = news.publicView(null).soon;
  assert.strictEqual(soon[0].titles.fr, 'Inventaire et monuments historiques', 'première position');
  for (const l of news.LANGS) assert.ok(soon[0].titles[l] && soon[0].summaries[l] && soon[0].bodies[l], `traduit ${l}`);
  // Archivée par l'admin : jamais recréée
  news.archiveItem(soon[0].id);
  assert.deepStrictEqual(news.applySoonDecisions(), []);
  assert.ok(!news.publicView(null).soon.some(x => x.titles.fr === 'Inventaire et monuments historiques'));
});

let server = null;
const httpDir = makeTmpDir('dig-soon-http-');

test('HTTP : démarrage', async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_ENV: 'test', PORT, DB_FILE: path.join(httpDir, 'http.sqlite'), ADMIN_SECRET: ADMIN,
      SESSION_SECRET: crypto.randomBytes(32).toString('hex'), SESSIONS_DIR: path.join(httpDir, 'sessions'), RATE_LIMIT: 'off' },
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch (_) { /* pas encore prêt */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('serveur non démarré');
});

test('HTTP : admin protégé, Bientôt public, Livré → Nouveautés', async () => {
  const adm = (method, p, body) => fetch(`${BASE}${p}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: body && JSON.stringify(body) });
  let r = await adm('POST', '/api/admin/news', { category: 'soon', titles: T4('Bientôt HTTP', 'Soon HTTP'), sortOrder: 1 });
  const { item } = await r.json();
  assert.strictEqual(item.status, 'draft');
  assert.deepStrictEqual((await (await fetch(`${BASE}/api/news`)).json()).soon, [], 'brouillon invisible');
  assert.strictEqual((await fetch(`${BASE}/api/admin/news/${item.id}/deliver`, { method: 'POST' })).status, 401, 'admin protégé');
  assert.strictEqual((await adm('POST', `/api/admin/news/${item.id}/publish`, {})).status, 200);
  let v = await (await fetch(`${BASE}/api/news`)).json();
  assert.deepStrictEqual(v.soon.map(x => x.titles.en), ['Soon HTTP']);
  r = await adm('GET', '/api/admin/news?category=soon');
  assert.deepStrictEqual((await r.json()).items.map(x => x.id), [item.id]);
  r = await adm('POST', `/api/admin/news/${item.id}/deliver`, {});
  assert.strictEqual((await r.json()).item.kind, 'feature');
  v = await (await fetch(`${BASE}/api/news`)).json();
  assert.deepStrictEqual(v.soon, []);
  assert.ok(v.changes.items.some(x => x.id === item.id));
  r = await adm('POST', '/api/admin/news', { category: 'soon', titles: T4('X'), imageUrl: 'javascript:alert(1)' });
  assert.strictEqual(r.status, 400);
});

test('HTTP : arrêt', () => { server?.kill(); });

test('interface : onglet Bientôt traduit, panel avec ordre, image et « Livré → Nouveautés »', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/js/news.js'), 'utf8');
  assert.match(js, /soon: 'news\.tab_soon'/);   // fil magazine (#121, 19/12) : onglet 🔜 + libellé traduit
  assert.match(js, /soon: '🔜'/);
  const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
  assert.strictEqual((i18n.match(/ tab_soon: '/g) || []).length, 4, 'FR/EN/NL/ES');
  assert.strictEqual((i18n.match(/soon_intro: '/g) || []).length, 4);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/js/locales/it.js'), 'utf8'), /"tab_soon"/, 'italien (aperçu) à jour');
  const admin = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  for (const id of ['btn-news-add-soon', 'news-cat-filter', 'nw-sort', 'nw-image']) assert.match(admin, new RegExp(`id="${id}"`));
  assert.match(admin, /<option value="soon">/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8'), /Livré → Nouveautés/);
});

test.after(() => {
  server?.kill();
  try { db.getDb().close(); } catch (_) { /* déjà fermée */ }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(httpDir, { recursive: true, force: true });
});
