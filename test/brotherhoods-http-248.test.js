/** #248 — routes HTTP des confréries : invité, OFF, parcours à deux comptes, tiers refusé, compteur client ignoré, doubles appels, avis, panel protégé, essai. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_BROTHERHOODS || '3248', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms)), rid = () => crypto.randomBytes(8).toString('hex');
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : créer, inviter, participer, lancer, gagner un lot ; tout le reste est refusé', { timeout: 90_000 }, async () => {
  const dir = makeTmpDir('dig-brotherhoods-248-http-'), DB_FILE = path.join(dir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(24).toString('hex') } });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` }), [a, b, x] = [client(), client(), client()], guest = client(), P = '/api/brotherhood';
    for (const [cl, n] of [[a, 'conf_un'], [b, 'conf_deux'], [x, 'conf_trois']]) assert.strictEqual((await cl('POST', '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' })).status, 200);
    assert.strictEqual((await a('GET', P)).status, 404, 'fermé'); for (const k of ['inventory', 'brotherhoods']) assert.strictEqual((await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #248' })).status, 200);
    assert.strictEqual((await guest('GET', P)).status, 401); for (const u of ['create', 'claim', 'launch']) assert.strictEqual((await guest('POST', `${P}/${u}`, {})).status, 401, u); assert.strictEqual((await a('GET', '/api/admin/brotherhoods')).status, 401); assert.strictEqual((await a('POST', '/api/admin/brotherhoods/group', { id: 1, dissolve: true })).status, 401);

    let r = await a('POST', `${P}/create`, { name: 'Les Voisins' }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); r = await a('POST', `${P}/invite`, { username: 'conf_deux' }); assert.strictEqual(r.body.brotherhood.group.invites.length, 1);
    r = await b('GET', '/api/news'); const note = r.body.notices.find(n => n.brotherhood === 'invite'); assert.ok(note && !note.read); await b('POST', '/api/news/seen', { notices: [note.id] }); assert.ok((await b('GET', '/api/news')).body.notices.find(n => n.id === note.id).read);
    const id = (await b('GET', P)).body.invites[0].id; assert.strictEqual((await x('POST', `${P}/accept`, { id })).body.code, 'invite_gone', 'un tiers ne répond pas à la place'); assert.strictEqual((await b('POST', `${P}/accept`, { id })).status, 200);
    for (const k of ['invite', 'exclude', 'transfer', 'dissolve']) assert.strictEqual((await b('POST', `${P}/${k}`, { username: 'conf_trois' })).status, 403, k); assert.strictEqual((await x('POST', `${P}/ready`, {})).body.code, 'no_group');
    for (const cl of [a, b]) assert.strictEqual((await cl('POST', `${P}/ready`, {})).status, 200); const both = await Promise.all([a('POST', `${P}/launch`, { expected: 2 }), a('POST', `${P}/launch`, { expected: 2 })]); assert.deepStrictEqual(both.map(z => z.status).sort(), [200, 409], 'double clic : un seul lancement');

    // Aucun point envoyé par le navigateur : ni champ en trop, ni sauvegarde trafiquée
    const D = require('better-sqlite3')(DB_FILE), uid = D.prepare("SELECT id FROM users WHERE username = 'conf_un'").get().id, week = (await a('GET', P)).body.week.key; assert.strictEqual((await a('POST', `${P}/claim`, { week, tier: 1, item: 'bois', points: 12, due: true })).body.code, 'not_due');
    for (const k of ['credit', 'points', 'action']) assert.strictEqual((await a('POST', `${P}/${k}`, { action: 'trip' })).status, 404, k); assert.strictEqual(D.prepare('SELECT COUNT(*) n FROM brotherhood_points').get().n, 0);
    for (const [i, u] of [[0, uid], [1, uid], [2, uid]]) D.prepare("INSERT INTO brotherhood_points (user_id, week, day, action, group_id, created_ms) VALUES (?, ?, ?, 'trip', 1, 0)").run(u, week, `2000-01-0${i + 1}`);
    const claims = await Promise.all([a('POST', `${P}/claim`, { week, tier: 1, item: 'bois' }), a('POST', `${P}/claim`, { week, tier: 1, item: 'pierre' })]); assert.deepStrictEqual(claims.map(z => z.status), [200, 200]); assert.strictEqual(D.prepare('SELECT SUM(qty) n FROM inventory_stock WHERE user_id = ?').get(uid).n, 3, 'deux appareils : un seul lot');

    r = await admin('PUT', '/api/admin/brotherhoods', { perDay: 50 }); assert.strictEqual(r.status, 400); r = await admin('PUT', '/api/admin/brotherhoods', { blocks: 12 }); assert.strictEqual(r.body.settings.blocks, 12); assert.strictEqual((await a('GET', P)).body.rules.blocks, 10, 'chantier lancé : barème figé');
    r = await admin('POST', '/api/admin/brotherhoods/simulate', { points: [12, 10, 8, 6] }); assert.strictEqual(r.body.stage, 3); assert.ok([200, 404].includes((await x('GET', '/api/quick-trial/brotherhood')).status));
    await admin('PUT', '/api/admin/previews/brotherhoods', { mode: 'off', note: 'fin' }); assert.strictEqual((await a('GET', P)).status, 404); assert.strictEqual(D.prepare('SELECT COUNT(*) n FROM brotherhood_claims').get().n, 1); D.close();
  } finally { server.kill('SIGTERM'); await sleep(200); }
});

test('interface : script et style chargés avant main.js, entrées branchées', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), html = read('public/index.html'), at = f => html.indexOf(`js/${f}.js`);
  assert.ok(html.includes('css/brotherhood.css')); assert.ok(at('brotherhood') > at('friends') && at('brotherhood') < at('main')); assert.match(read('public/js/main.js'), /DigBrotherhood\.profileRow/); assert.match(read('public/js/trialHub.js'), /DigBrotherhood\.openTrial/); assert.match(read('public/js/news.js'), /n\.brotherhood/); assert.ok(read('public/admin/index.html').includes('brotherhood-admin.js'));
  for (const f of ['confrerie', 'chantier-1', 'chantier-2', 'chantier-3']) assert.ok(fs.statSync(path.join(ROOT, `public/assets/social/v1/${f}.webp`)).size < 60_000, f);
});
