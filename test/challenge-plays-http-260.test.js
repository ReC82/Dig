/** #260 — parties du jour par HTTP : invité, départ gratuit puis payant, deux appareils au même instant, appareil sans la main, vue au refus, panel. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_PLAYS || '3353', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms)), rid = () => crypto.randomBytes(8).toString('hex');
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : une gratuite, puis un seul débit malgré deux appareils', { timeout: 90_000 }, async () => {
  const dir = makeTmpDir('dig-plays-260-http-'), DB_FILE = path.join(dir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(32).toString('hex'), DIG_HOLIDAY_GIFT: '0' } });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` }), a = client(), a2 = client(), guest = client();
    assert.strictEqual((await a('POST', '/api/register', { username: 'partie_un', email: 'partie_un@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await a2('POST', '/api/login', { username: 'partie_un', password: 'secret123' })).status, 200);
    for (const k of ['inventory', 'filons', 'tower']) assert.strictEqual((await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #260' })).status, 200);
    for (const g of ['filons', 'galleries', 'tower', 'survival']) assert.strictEqual((await guest('POST', `/api/challenges/${g}/start`, {})).status, 401, g);
    const D = require('better-sqlite3')(DB_FILE), uid = D.prepare("SELECT id FROM users WHERE username = 'partie_un'").get().id;
    assert.strictEqual((await a('POST', '/api/me/save', { data: { gems: 5, coins: 1, coinsCents: 100, coinSub: 0, walletV: 2, lastSaveTime: Date.now(), stats: {} }, baseRevision: null, controllerId: 'appareil-1' })).status, 200);
    const gems = () => JSON.parse(D.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).gems, view = async () => (await a('GET', '/api/challenges/tower')).body;
    assert.strictEqual((await a('GET', '/api/challenges')).body.modes.find(m => m.id === 'tower').plays.price, 0);

    const start = (cl, quote, more = {}) => cl('POST', '/api/challenges/tower/start', { slot: 'e1', requestId: rid(), quote, controllerId: 'appareil-1', ...more }), quit = async () => { const v = await view(); if (v.active) await a('POST', '/api/challenges/tower/quit', { id: v.active.id }); };
    let r = await start(a, (await view()).plays.quote); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.wallet, undefined); assert.strictEqual(r.body.view.plays.price, 1); await quit();
    const q = (await view()).plays.quote, both = await Promise.all([start(a, q), start(a2, q)]); assert.deepStrictEqual(both.map(x => x.status).sort(), [200, 409]); assert.strictEqual(gems(), 4);
    const ok = both.find(x => x.status === 200).body, no = both.find(x => x.status === 409).body; assert.deepStrictEqual([ok.cost, ok.wallet.gems], [{ gems: 1 }, 4]); assert.strictEqual(no.view.plays.price, 2); await quit();
    r = await start(a, q); assert.deepStrictEqual([r.status, r.body.code, r.body.view.plays.price], [409, 'price_changed', 2]);
    r = await start(a2, (await view()).plays.quote, { controllerId: 'appareil-2' }); assert.deepStrictEqual([r.status, r.body.notController], [409, true]); assert.strictEqual(gems(), 4);
    const key = rid(), pay = async () => a('POST', '/api/challenges/tower/start', { slot: 'e1', requestId: key, quote: q2, controllerId: 'appareil-1' }), q2 = (await view()).plays.quote; await pay(); r = await pay(); assert.deepStrictEqual([r.body.duplicate, r.body.wallet.gems, gems()], [true, 2, 2]); await quit();
    r = await start(a, (await view()).plays.quote); assert.deepStrictEqual([r.status, r.body.code, r.body.need, r.body.have], [409, 'no_gems', 4, 2]);

    r = await a('POST', '/api/challenges/filons/start', { slot: 'n1', requestId: rid() }); assert.deepStrictEqual([r.status, r.body.view.levels[0].playing, r.body.view.plays.price], [200, true, 1]);
    assert.strictEqual((await a('GET', '/api/admin/challenges/plays')).status, 401); r = await admin('GET', '/api/admin/challenges/plays'); assert.deepStrictEqual([r.body.disciplines.find(d => d.id === 'tower').today.gems, r.body.recent.length], [3, 4]);
    assert.strictEqual((await admin('PUT', '/api/admin/challenges/plays', { tower: { free: 0 } })).status, 400); r = await admin('PUT', '/api/admin/challenges/plays', { tower: { free: 4 } }); assert.strictEqual(r.body.changed, true); assert.strictEqual((await view()).plays.price, 0);
    r = await admin('POST', '/api/admin/challenges/plays/reset', { username: 'partie_un', discipline: 'filons' }); assert.strictEqual(r.body.reset, 1); assert.strictEqual((await a('GET', '/api/challenges/filons')).body.plays.price, 0);
    D.close();
  } finally { server.kill(); await new Promise(z => { server.once('exit', z); setTimeout(z, 3000); }); }
});
