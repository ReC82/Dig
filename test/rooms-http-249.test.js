/** #249 — routes HTTP des salles enfouies : invité, OFF, sauvegarde réelle, porte d'un autre compte, coups en double, second appareil, entrée, panel, essai. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_ROOMS || '3349', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms)), rid = () => crypto.randomBytes(8).toString('hex');
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : porte dégagée une seule fois, vue partagée entre appareils, refus', { timeout: 90_000 }, async () => {
  const dir = makeTmpDir('dig-rooms-249-http-'), DB_FILE = path.join(dir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE, ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false; for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } } assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` }), [a, a2, b] = [client(), client(), client()], guest = client();
    for (const [cl, n] of [[a, 'salle_un'], [b, 'salle_deux']]) assert.strictEqual((await cl('POST', '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' })).status, 200);
    assert.strictEqual((await a2('POST', '/api/login', { username: 'salle_un', password: 'secret123' })).status, 200);
    assert.strictEqual((await a('GET', '/api/rooms')).status, 404, 'fermé'); assert.strictEqual((await a('GET', '/api/challenges')).body.rooms, null);
    for (const k of ['inventory', 'filons', 'tower', 'buried_rooms']) { const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'test #249' }); assert.strictEqual(r.status, 200, `${k} ${JSON.stringify(r.body)}`); }
    assert.strictEqual((await admin('PUT', '/api/admin/previews/buried_rooms_trial', { mode: 'test', note: 'test #249' })).status, 200);
    assert.strictEqual((await guest('GET', '/api/rooms')).status, 401); for (const k of ['dig', 'seen', 'enter']) assert.strictEqual((await guest('POST', `/api/rooms/${k}`, {})).status, 401, k);
    assert.strictEqual((await a('GET', '/api/admin/rooms')).status, 401); assert.strictEqual((await admin('PUT', '/api/admin/rooms', { odds: 1 })).status, 400);

    const D = require('better-sqlite3')(DB_FILE), uid = D.prepare("SELECT id FROM users WHERE username = 'salle_un'").get().id;
    D.prepare("INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, need, found_ms) VALUES ('porte', ?, 'veins', 'intro', 12, 12, 12, 6, ?)").run(uid, Date.now() - 60_000);
    let r = await a('GET', '/api/challenges'); assert.deepStrictEqual(r.body.rooms.doors, [{ id: 'porte', depth: 12, need: 6, hits: 0, isNew: true }]); assert.ok(!JSON.stringify(r.body.rooms).includes('veins'));
    assert.strictEqual((await b('POST', '/api/rooms/dig', { id: 'porte', from: 0, to: 1 })).status, 404); assert.strictEqual((await a('POST', '/api/rooms/enter', { room: 'veins' })).status, 404);
    const both = await Promise.all([a('POST', '/api/rooms/dig', { id: 'porte', from: 0, to: 3 }), a('POST', '/api/rooms/dig', { id: 'porte', from: 0, to: 3 })]); assert.deepStrictEqual(both.map(x => x.status), [200, 200]); assert.strictEqual(both[1].body.view.doors[0].hits, 3);
    r = await a2('GET', '/api/rooms'); assert.strictEqual(r.body.view.doors[0].hits, 3, 'autre appareil');
    r = await a2('POST', '/api/rooms/dig', { id: 'porte', from: 5, to: 6 }); assert.deepStrictEqual([r.status, r.body.code, r.body.view.doors[0].hits], [409, 'stale', 3]);
    await sleep(300); r = await a2('POST', '/api/rooms/dig', { id: 'porte', from: 3, to: 6 }); assert.deepStrictEqual([r.body.result.door.room, r.body.result.door.mode], ['veins', 'filons']); assert.deepStrictEqual(r.body.view, { doors: [], rooms: [{ room: 'veins', mode: 'filons' }], needDigling: false });
    assert.strictEqual((await a('POST', '/api/rooms/enter', { room: 'veins' })).body.result.mode, 'filons'); assert.strictEqual((await a('GET', '/api/challenges/filons')).status, 200);
    r = await admin('GET', '/api/admin/rooms'); assert.strictEqual(r.body.rooms[0].visits, 1); assert.strictEqual(r.body.recent[0].username, 'salle_un');
    r = await b('POST', '/api/quick-trial/rooms/mine', { requestId: rid() }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.trial.blocks, 1);
    D.close();
  } finally { server.kill(); await new Promise(z => { server.once('exit', z); setTimeout(z, 3000); }); }
});
