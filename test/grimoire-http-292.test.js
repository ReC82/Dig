/** #292 — routes HTTP du Grimoire : invité, OFF, compte d'autrui, deux appareils en même temps, œuf unique, panel, essai. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_GRIMOIRE || '3392', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms)), rid = () => crypto.randomBytes(8).toString('hex');
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : quête réelle, deux appareils, un seul œuf', { timeout: 90_000 }, async () => {
  const dir = makeTmpDir('dig-grimoire-292-http-'), DB_FILE = path.join(dir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` }), [a, a2, b] = [client(), client(), client()], guest = client();
    for (const [cl, n] of [[a, 'voile_un'], [b, 'voile_deux']]) assert.strictEqual((await cl('POST', '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' })).status, 200);
    assert.strictEqual((await a2('POST', '/api/login', { username: 'voile_un', password: 'secret123' })).status, 200);
    assert.strictEqual((await a('GET', '/api/grimoire')).status, 404, 'fermé'); assert.strictEqual((await guest('GET', '/api/grimoire')).status, 401); for (const k of ['assemble', 'ritual', 'seen']) assert.strictEqual((await guest('POST', `/api/grimoire/${k}`, {})).status, 401, k);
    for (const k of ['inventory', 'creatures', 'grimoire']) { const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #292' }); assert.strictEqual(r.status, 200, `${k} ${JSON.stringify(r.body)}`); }
    assert.strictEqual((await admin('PUT', '/api/admin/previews/grimoire_trial', { mode: 'test', note: 'test #292' })).status, 200);
    const D = require('better-sqlite3')(DB_FILE), uid = D.prepare("SELECT id FROM users WHERE username = 'voile_un'").get().id, eggs = () => D.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE edition_id = 'grimoire_voiles'").get().n;
    let r = await a('GET', '/api/grimoire'); assert.deepStrictEqual([r.body.view.pages[0].state, r.body.news], ['search', []]);
    r = await a('POST', '/api/grimoire/assemble', { page: 'voiles' }); assert.deepStrictEqual([r.status, r.body.code, r.body.view.pages[0].found], [409, 'incomplete', 0]);
    ['mine', 'challenge', 'trip', 'discovery', 'harvest'].forEach((s, i) => D.prepare("INSERT INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, found_ms) VALUES (?, 'voiles', ?, ?, 'luck', 1, ?)").run(uid, `p${i + 1}`, s, Date.now() - 1000));
    assert.strictEqual((await a('GET', '/api/grimoire')).body.news.length, 5); r = await a2('POST', '/api/grimoire/seen', { page: 'voiles', piece: 'p1' }); assert.strictEqual(r.status, 200); assert.strictEqual((await a('GET', '/api/grimoire')).body.news.length, 4);
    assert.strictEqual((await b('GET', '/api/grimoire')).body.view.pages[0].found, 0); const steps = [1, 2, 3, 4, 5];
    assert.strictEqual((await b('POST', '/api/grimoire/ritual', { page: 'voiles', steps })).body.code, 'not_assembled'); assert.strictEqual((await a('POST', '/api/grimoire/assemble', { page: 'voiles' })).body.view.pages[0].state, 'assembled');
    D.prepare("UPDATE creature_editions SET status = 'active' WHERE id = 'grimoire_voiles'").run();
    const both = await Promise.all([a, a2, a, a2].map(x => x('POST', '/api/grimoire/ritual', { page: 'voiles', steps }))); assert.deepStrictEqual(both.map(x => x.status), [200, 200, 200, 200], JSON.stringify(both.map(x => x.body))); assert.strictEqual(both.filter(x => x.body.result.egg).length, 1); assert.strictEqual(eggs(), 1);
    r = await a2('GET', '/api/grimoire'); assert.strictEqual(r.body.view.pages[0].state, 'done');
    r = await admin('GET', '/api/admin/grimoire'); assert.strictEqual(r.body.pages[0].done, 1); assert.strictEqual((await a('GET', '/api/admin/grimoire')).status, 401); assert.strictEqual((await admin('PUT', '/api/admin/grimoire', { dailyMax: 99 })).status, 400); assert.strictEqual((await admin('PUT', '/api/admin/grimoire', { dailyMax: 3 })).body.settings.dailyMax, 3);
    r = await b('GET', '/api/quick-trial/grimoire'); assert.strictEqual(r.body.page.state, 'complete'); r = await b('POST', '/api/quick-trial/grimoire/assemble', { requestId: rid() }); assert.strictEqual(r.body.trial.page.state, 'assembled'); assert.strictEqual(eggs(), 1);
    await admin('PUT', '/api/admin/previews/grimoire', { mode: 'off', note: 'fin' }); assert.strictEqual((await a('GET', '/api/grimoire')).status, 404); assert.strictEqual(eggs(), 1);
    D.close();
  } finally { server.kill(); await new Promise(z => { server.once('exit', z); setTimeout(z, 3000); }); }
});
