/**
 * #209 — notifications du téléphone de bout en bout : vrai serveur (port ≠ 3000, base temporaire, messages écrits dans un dossier),
 * routes, origine, comptes, déconnexion, admin ; service worker et module client exécutés dans un navigateur simulé.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..'), PORT = process.env.DIG_TEST_PORT_PUSH_209 || '3209', BASE = `http://127.0.0.1:${PORT}`, ADMIN = crypto.randomBytes(16).toString('hex');
const dir = makeTmpDir('dig-push-http-209-'), outbox = path.join(dir, 'outbox'), dbFile = path.join(dir, 't.sqlite');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pause = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { const v = await fn(); if (v) return v; } return null; };
const box = () => (fs.existsSync(outbox) ? fs.readdirSync(outbox).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(outbox, f), 'utf8'))) : []);

function device() {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomBytes(8).toString('hex')}`, keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
}
function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const r = await fetch(BASE + url, { method, signal: AbortSignal.timeout(10_000), headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.getSetCookie(); if (set.length) cookie = set.map(x => x.split(';')[0]).join('; ');
    return { status: r.status, body: await r.json().catch(() => null), cache: r.headers.get('cache-control') };
  };
}
const signup = async name => { const c = client(), r = await c('POST', '/api/register', { username: name, email: `${name}@example.test`, password: 'secret123' }); assert.ok(r.status < 300, JSON.stringify(r)); return c; };

test('serveur réel : opt-in, envoi, déconnexion, changement de compte, origine, admin', async t => {
  const child = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: dir, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', DB_FILE: dbFile, SESSIONS_DIR: path.join(dir, 'sessions'), SESSION_SECRET: 'test-209-secret', ADMIN_SECRET: ADMIN, PUSH_TRANSPORT: 'file', PUSH_OUTBOX_DIR: outbox } });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  t.after(() => new Promise(r => { child.once('exit', r); child.kill(); }));
  assert.ok(await until(() => fetch(`${BASE}/health`).then(() => true, () => false), 30_000), log);
  const conn = new Database(dbFile); t.after(() => conn.close());
  const uid = name => conn.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const expedition = (name, ms) => conn.prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, 'z', ?, ?, 10, '{}', '{}')").run(crypto.randomUUID(), uid(name), crypto.randomUUID(), Date.now(), Date.now() + ms);

  for (const u of ['state', 'check', 'subscribe', 'renew', 'unsubscribe', 'test']) assert.strictEqual((await client()('POST', `/api/push/${u}`, {})).status, 401, u);
  assert.strictEqual((await client()('PUT', '/api/push/prefs', { enabled: true })).status, 401);
  const a = await signup('push_a'), d = device();
  const v = await a('POST', '/api/push/state', {});
  assert.strictEqual(v.status, 200); assert.match(v.cache, /no-store/); assert.strictEqual(v.body.enabled, false); assert.ok(Object.values(v.body.cats).every(x => !x)); assert.strictEqual(Buffer.from(v.body.publicKey, 'base64url').length, 65);
  // origine étrangère : refusée même avec une session valide
  for (const h of [{ Origin: 'https://evil.test' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }, { Origin: 'null' }]) assert.strictEqual((await a('POST', '/api/push/subscribe', { subscription: d }, h)).status, 403, JSON.stringify(h));
  assert.strictEqual((await a('POST', '/api/push/subscribe', { subscription: { ...d, endpoint: 'https://169.254.169.254/latest' } })).status, 400);
  const s = await a('POST', '/api/push/subscribe', { subscription: d, lang: 'en' }, { Origin: BASE, 'Sec-Fetch-Site': 'same-origin' });
  assert.strictEqual(s.status, 200); assert.strictEqual(s.body.devices.length, 1); assert.ok(!JSON.stringify(s.body).includes(d.endpoint));
  assert.strictEqual((await a('PUT', '/api/push/prefs', { cats: { return: true }, quiet: { on: false } })).body.cats.return, true);
  assert.strictEqual((await a('POST', '/api/push/test', { endpoint: d.endpoint })).status, 200);
  assert.strictEqual(box().length, 1); assert.strictEqual(box()[0].payload.t, 'Notifications are on');
  // cycle réel : départ observé puis échéance serveur, jeu fermé
  expedition('push_a', 5000);
  assert.ok(await until(() => box().length === 2), log); const m = box()[1];
  assert.strictEqual(m.endpoint, d.endpoint); assert.match(m.payload.t, /back from its expedition/); assert.strictEqual(m.payload.u, '/?go=creatures');
  await pause(4500); assert.strictEqual(box().length, 2, 'jamais deux fois');
  // déconnexion : retiré ; l'autre compte sur le même navigateur n'hérite de rien
  assert.strictEqual((await a('POST', '/api/logout', {})).status, 200);
  assert.strictEqual(conn.prepare('SELECT COUNT(*) n FROM push_subscriptions').get().n, 0);
  assert.strictEqual((await a('POST', '/api/login', { username: 'push_a', password: 'secret123' })).status, 200);
  await a('POST', '/api/push/subscribe', { subscription: d });
  const b = await signup('push_b');
  assert.strictEqual((await b('POST', '/api/push/test', { endpoint: d.endpoint })).status, 404);
  assert.strictEqual((await b('POST', '/api/push/unsubscribe', { endpoint: d.endpoint })).status, 200); assert.strictEqual(conn.prepare('SELECT COUNT(*) n FROM push_subscriptions').get().n, 1);
  assert.strictEqual((await a('POST', '/api/login', { username: 'push_b', password: 'secret123' })).status, 200);   // sans se déconnecter
  assert.strictEqual(conn.prepare('SELECT COUNT(*) n FROM push_subscriptions').get().n, 0, 'changement de compte : retiré');
  // admin
  assert.strictEqual((await b('GET', '/api/admin/push')).status, 401);
  const auth = { Authorization: `Bearer ${ADMIN}` }, adm = client();
  const av = await adm('GET', '/api/admin/push', null, auth); assert.strictEqual(av.status, 200); assert.strictEqual(av.body.cats.length, 6); assert.ok(!/fcm\.|push_a/.test(JSON.stringify(av.body)));
  assert.strictEqual((await adm('PUT', '/api/admin/push', { enabled: false }, auth)).body.settings.enabled, false);
  assert.strictEqual((await b('POST', '/api/push/subscribe', { subscription: device() })).status, 503);
  assert.strictEqual((await adm('PUT', '/api/admin/push', { weeklyDay: 9 }, auth)).status, 400);
  assert.strictEqual((await adm('PUT', '/api/admin/push', { enabled: true }, auth)).status, 200);
  const key = JSON.parse(fs.readFileSync(`${dbFile}.push-vapid.json`, 'utf8')).privateKey;
  assert.ok(!log.includes(key) && !log.includes(d.endpoint) && !log.includes('push_a'), 'journal sans clé, adresse ni pseudo');
});

// ── Service worker ────────────────────────────────────────────────────────────

function worker({ clients = [], fetchOk = true } = {}) {
  const h = {}, shown = [], opened = [], calls = [];
  const self = { addEventListener: (k, f) => { h[k] = f; }, registration: { showNotification: async (t, o) => { shown.push({ t, ...o }); }, pushManager: { subscribe: async o => ({ ...device(), o, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/n' }), unsubscribe: async () => { calls.push('unsub'); } }) } },
    clients: { matchAll: async () => clients, openWindow: async u => { opened.push(u); }, claim: async () => {} }, skipWaiting: () => {}, location: { origin: 'https://dig.example' } };
  vm.runInNewContext(read('public/sw.js'), { self, URL, caches: {}, fetch: async (u, o) => { calls.push([u, JSON.parse(o.body)]); return { ok: fetchOk }; } });
  const fire = async (k, e) => { let p; h[k]({ ...e, waitUntil: x => { p = x; } }); await p; };
  return { fire, shown, opened, calls };
}
test('service worker : affichage, message illisible, lien hors du jeu refusé', async () => {
  const w = worker(), push = d => w.fire('push', { data: { json: () => { if (d instanceof Error) throw d; return d; } } });
  await push({ t: 'Œuf prêt', b: 'Va voir', g: 'dig-1', u: '/?go=building-12' });
  assert.deepStrictEqual([w.shown[0].t, w.shown[0].body, w.shown[0].tag, w.shown[0].data.url], ['Œuf prêt', 'Va voir', 'dig-1', '/?go=building-12']);
  for (const f of [w.shown[0].icon, w.shown[0].badge]) assert.ok(fs.existsSync(path.join(ROOT, 'public', f)), f);
  await push(new Error('x')); assert.strictEqual(w.shown[1].t, 'DIG!');
  for (const u of ['https://evil.test/', '//evil.test', '/?go=x&y=1', '/admin/', 5]) { await push({ t: 'a', u }); assert.strictEqual(w.shown.at(-1).data.url, '/', String(u)); }
});
test('service worker : toucher → partie ouverte sans rechargement, sinon nouvelle fenêtre ; abonnement renouvelé', async () => {
  const msgs = [], win = { url: 'https://dig.example/', visibilityState: 'hidden', postMessage: m => msgs.push(m), focus: async () => { msgs.push('focus'); } }, adm = { url: 'https://dig.example/admin/', visibilityState: 'visible', postMessage: () => assert.fail('jamais l\'admin') };
  const n = () => ({ notification: { close() {}, data: { url: '/?go=village' } } });
  let w = worker({ clients: [adm, win] }); await w.fire('notificationclick', n()); assert.strictEqual(msgs[0].url, '/?go=village'); assert.strictEqual(msgs[1], 'focus'); assert.deepStrictEqual(w.opened, []);
  w = worker({ clients: [adm] }); await w.fire('notificationclick', n()); assert.deepStrictEqual(w.opened, ['/?go=village']);
  const old = { endpoint: 'https://fcm.googleapis.com/o', options: { applicationServerKey: new ArrayBuffer(65) } };
  w = worker(); await w.fire('pushsubscriptionchange', { oldSubscription: old }); assert.strictEqual(w.calls[0][0], '/api/push/renew'); assert.strictEqual(w.calls[0][1].oldEndpoint, old.endpoint); assert.strictEqual(w.calls.length, 1);
  w = worker({ fetchOk: false }); await w.fire('pushsubscriptionchange', { oldSubscription: old }); assert.strictEqual(w.calls[1], 'unsub', 'refusé par le serveur : abandonné');
});

// ── Client ────────────────────────────────────────────────────────────────────

function page({ perm = 'default', sub = null, account = { id: 1 }, search = '', known = true, ls = {} } = {}) {
  const calls = [], gone = [], asked = [], nav = [], store = { ...ls }; let cur = sub, onMsg = null;
  const make = () => ({ endpoint: 'https://fcm.googleapis.com/x', options: {}, toJSON: () => ({}), unsubscribe: async () => { gone.push(1); cur = null; } });
  if (cur === true) cur = make();
  const reg = { pushManager: { getSubscription: async () => cur, subscribe: async () => (cur = make()) }, getNotifications: async () => [] };
  const navigator = { serviceWorker: { ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener: (k, f) => { onMsg = f; } } };
  const Notification = { permission: perm, requestPermission: async () => { asked.push(1); return perm; } };
  const g = { navigator, Notification, PushManager: function () {}, isSecureContext: true, URL, URLSearchParams, setTimeout, module: { exports: {} }, atob, t: k => k, I18n: { getCurrent: () => 'fr', onLangChange: () => {} },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } }, document: { visibilityState: 'visible', addEventListener() {}, getElementById: () => null },
    location: { search, pathname: '/', hash: '', origin: 'https://dig.example' }, history: { state: null, replaceState: (s, t, u) => nav.push(u) } };
  g.window = g; vm.runInNewContext(read('public/js/push.js'), g);
  const P = g.module.exports, go = [];
  P.init({ api: async (m, u, b) => { calls.push([u, b]); return { ok: true, status: 200, data: { known } }; }, account: () => account, go: (l, o) => go.push([l, o]) });
  return { P, calls, gone, asked, nav, go, store, msg: url => onMsg({ data: { type: 'dig-go', url } }) };
}
test('client : aucune demande ni appel sans geste ; abonnement d\'un autre compte retiré ; déconnexion', async () => {
  let p = page(); await p.P.onAccount(); assert.deepStrictEqual([p.asked, p.calls], [[], []]);
  p = page({ perm: 'granted', sub: true, known: false, ls: { dig_push_v1: '1' } }); await p.P.onAccount(); assert.strictEqual(p.calls[0][0], '/api/push/check'); assert.strictEqual(p.gone.length, 1); assert.ok(!('dig_push_v1' in p.store));
  p = page({ perm: 'granted', sub: true }); await p.P.onAccount(); assert.strictEqual(p.gone.length, 0); assert.strictEqual(p.P.rowState(), 'push.row_on'); await p.P.onLogout(); assert.strictEqual(p.gone.length, 1); assert.deepStrictEqual(p.asked, []);
  assert.strictEqual(page({ perm: 'denied' }).P.rowState(), 'push.row_denied');
  const P = page().P; assert.strictEqual(P.support({ navigator: {} }), 'no'); assert.strictEqual(P.support({ navigator: { serviceWorker: {} }, PushManager: 1, Notification: { permission: 'default' }, isSecureContext: false }), 'no');
});
test('client : lien d\'une notification — écran prévu seulement, adresse nettoyée, accueil sans session', async () => {
  let p = page({ search: '?go=building-42&x=1' }); assert.deepStrictEqual(p.nav, ['/?x=1']); assert.deepStrictEqual(p.go, []); await p.P.onAccount(); assert.strictEqual(JSON.stringify(p.go), '[["building",{"id":42}]]');
  p.msg('/?go=creatures'); assert.strictEqual(p.go.at(-1)[0], 'creatures'); p.msg('/?go=admin'); assert.strictEqual(p.go.length, 2);
  p = page({ search: '?go=village', account: null }); await p.P.onAccount(); assert.deepStrictEqual([p.nav, p.go], [['/'], []]);
  p = page({ search: '?go=javascript:alert(1)' }); await p.P.onAccount(); assert.deepStrictEqual(p.go, []);
});
test('intégration : script chargé, déconnexion locale avant le serveur, textes dans les 4 langues, point « nouveau »', () => {
  assert.match(read('public/index.html'), /js\/push\.js/);
  const main = read('public/js/main.js'); assert.ok(main.indexOf('DigPush.onLogout()') > 0 && main.indexOf('DigPush.onLogout()') < main.indexOf("'/api/logout'"));
  assert.strictEqual((read('public/js/i18n.js').match(/^ {6}push: \{/gm) || []).length, 4);
  assert.ok(require('../server/discovery').FEATURES.some(f => f.key === 'phone_notifs')); assert.match(read('public/js/discover.js'), /phone_notifs:/);
  assert.ok(!/Notification\.requestPermission/.test(main));
});
