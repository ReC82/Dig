/** #247 — routes HTTP des amis : invité, OFF, accès direct au village d'un inconnu, invitation → visite → aide, réglages admin protégés, essai. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_FRIENDS || '3247', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms)), rid = () => crypto.randomBytes(8).toString('hex');
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : inviter, visiter, aider ; tout le reste est refusé', { timeout: 90_000 }, async () => {
  const dir = makeTmpDir('dig-friends-247-http-'), DB_FILE = path.join(dir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` }), [a, b, x] = [client(), client(), client()], guest = client();
    for (const [cl, n] of [[a, 'ami_un'], [b, 'ami_deux'], [x, 'ami_trois']]) assert.strictEqual((await cl('POST', '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' })).status, 200);
    for (const k of ['inventory', 'village', 'friends']) { const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #247' }); assert.strictEqual(r.status, 200, `${k} ${JSON.stringify(r.body)}`); }
    for (const u of ['', '/search?q=ami', '/visit?u=ami_un']) assert.strictEqual((await guest('GET', `/api/friends${u}`)).status, 401, u);
    for (const u of ['request', 'help', 'block']) assert.strictEqual((await guest('POST', `/api/friends/${u}`, { username: 'ami_un' })).status, 401, u);
    assert.strictEqual((await a('GET', '/api/admin/friends')).status, 401);

    const D = require('better-sqlite3')(DB_FILE), id = n => D.prepare('SELECT id FROM users WHERE username = ?').get(n).id, now = Date.now(), H = 3_600_000;
    D.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id('ami_deux')); D.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(id('ami_deux'));
    D.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, work_target, work_started_ms, work_ends_ms, work_request) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1, 2, ?, ?, 'x')").run(id('ami_deux'), now, now + 6 * H);
    D.prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (1, ?, 100, 100) ON CONFLICT DO UPDATE SET manual_blocks = 100, effective_manual_blocks = 100').run(id('ami_un'));

    let r = await a('GET', '/api/friends/visit?u=ami_deux'); assert.deepStrictEqual([r.status, r.body.code], [403, 'not_friends']); const unknown = await a('GET', '/api/friends/visit?u=personne'); assert.deepStrictEqual([unknown.status, unknown.body.error], [r.status, r.body.error], 'même réponse');
    r = await a('GET', '/api/friends/search?q=ami_'); assert.deepStrictEqual(r.body.players.map(p => Object.keys(p).sort().join()), ['status,username', 'status,username']);
    r = await a('POST', '/api/friends/request', { username: 'ami_deux' }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.friends.outgoing.length, 1);
    assert.strictEqual((await x('POST', '/api/friends/accept', { username: 'ami_un' })).body.code, 'request_gone', 'un tiers ne répond pas à la place');
    r = await b('GET', '/api/news'); assert.ok(JSON.stringify(r.body).includes('friend_request:'), 'avis de la cloche');
    assert.strictEqual((await b('POST', '/api/friends/accept', { username: 'ami_un' })).status, 200);
    r = await a('GET', '/api/friends/visit?u=ami_deux'); assert.strictEqual(r.status, 200); const w = r.body.works[0]; assert.deepStrictEqual([w.gainMs, w.why, w.plannedMs], [15 * 60_000, null, 6 * H]);
    assert.doesNotMatch(JSON.stringify(r.body), /"(id|userId|email|coins|gems|stock|inventory|request\w*)"/);
    const req = { username: 'ami_deux', site: w.key, requestId: rid() }, both = await Promise.all([a('POST', '/api/friends/help', req), a('POST', '/api/friends/help', req)]);
    assert.deepStrictEqual(both.map(z => z.status), [200, 200]); assert.strictEqual(D.prepare('SELECT COUNT(*) n FROM friend_helps').get().n, 1);
    assert.strictEqual(D.prepare("SELECT work_ends_ms e FROM village_buildings WHERE user_id = ?").get(id('ami_deux')).e, now + 6 * H - 15 * 60_000);
    assert.strictEqual((await x('POST', '/api/friends/help', { ...req, requestId: rid() })).status, 403);
    r = await b('GET', '/api/village'); assert.strictEqual(r.body.buildings[0].work.helpedMs, 15 * 60_000); assert.strictEqual(r.body.friends.helps, 1);

    r = await admin('PUT', '/api/admin/friends', { pct: 99 }); assert.strictEqual(r.status, 400); assert.strictEqual((await admin('PUT', '/api/admin/friends', { pct: 4 })).status, 200);
    r = await admin('GET', '/api/admin/friends'); assert.strictEqual(r.body.settings.pct, 4); assert.strictEqual(r.body.helps.length, 1);
    r = await x('POST', '/api/quick-trial/friends/visit', { requestId: rid() }); assert.ok([200, 404].includes(r.status));
    await admin('PUT', '/api/admin/previews/friends', { mode: 'off', note: 'fin' }); assert.strictEqual((await a('GET', '/api/friends')).status, 404); assert.strictEqual((await a('POST', '/api/friends/help', { ...req, requestId: rid() })).status, 404);
    assert.strictEqual(D.prepare("SELECT work_ends_ms e FROM village_buildings WHERE user_id = ?").get(id('ami_deux')).e, now + 6 * H - 15 * 60_000, 'OFF ne reprend rien'); D.close();
  } finally { server.kill('SIGTERM'); await sleep(200); }
});

test('interface : script et style chargés avant main.js, entrées branchées', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), html = read('public/index.html');
  assert.ok(html.includes('css/friends.css')); assert.ok(html.indexOf('js/friends.js') > html.indexOf('js/quickTrial.js') && html.indexOf('js/friends.js') < html.indexOf('js/main.js'));
  assert.match(read('public/js/village.js'), /discNode = 'vil:friends'/); assert.match(read('public/js/trialHub.js'), /DigFriends\.openTrial/); assert.match(read('public/js/main.js'), /DigFriends\.profileRow/); assert.ok(read('public/admin/index.html').includes('friends-admin.js'));
});
