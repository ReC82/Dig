/**
 * Lien personnel de réinitialisation généré par l'admin (#125) + cookie de session renouvelé.
 * Serveur de test sur un port ≠ 3000, base et sessions temporaires hors server/data/.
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
const bcrypt   = require('bcryptjs');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_RESET_125 || '3225';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

const dir = makeTmpDir('dig-reset-125-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
db.initDb();
const resetLink = require('../server/adminResetLink');
resetLink.init();

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const fetchT = (url, opts = {}) => fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'manual', ...opts });

function client() {
  const c = { cookie: null, lastSetCookie: null };
  c.req = async (method, url, body, headers = {}) => {
    const r = await fetchT(`${BASE}${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(c.cookie ? { Cookie: c.cookie } : {}), ...headers },
      body: body && JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    c.lastSetCookie = set;
    if (set) c.cookie = set.split(';')[0];
    let data = null;
    try { data = await r.json(); } catch (_) { /* pas de JSON */ }
    return { status: r.status, data, headers: r.headers };
  };
  return c;
}
const admin = (method, url, body) => client().req(method, url, body, { Authorization: `Bearer ${ADMIN}` });
const tokenOf = url => url.split('#')[1];

test('unitaire : durée bornée, jeton haché, remplacement, usage unique, expiration', async () => {
  assert.strictEqual(resetLink.parseTtl(undefined), 30);
  assert.strictEqual(resetLink.parseTtl('60'), 60);
  for (const bad of [0, 4, 1441, 2.5, 'abc', -10]) assert.throws(() => resetLink.parseTtl(bad), e => e.code === 'ttl_invalid');

  const u = db.createUser('unit125', 'unit125@example.test', await bcrypt.hash('ancien-mdp', 4));
  const base = 'https://dig.example.test';
  assert.throws(() => resetLink.createLink(u.id, { confirm: 'autre', baseUrl: base }), e => e.code === 'confirm');
  assert.throws(() => resetLink.createLink(999999, { confirm: 'x', baseUrl: base }), e => e.status === 404);
  const a = resetLink.createLink(u.id, { confirm: 'Unit125', baseUrl: base, actor: 'admin (test)' });
  assert.match(a.url, /^https:\/\/dig\.example\.test\/reinitialiser#[A-Za-z0-9_-]{43}$/);
  assert.strictEqual(a.ttlMinutes, 30);
  const conn = db.getDb();
  const raw = JSON.stringify(conn.prepare('SELECT * FROM admin_reset_links').all()) + JSON.stringify(conn.prepare('SELECT * FROM user_events').all());
  assert.ok(!raw.includes(tokenOf(a.url)), 'jeton jamais stocké en clair (lien ni audit)');
  assert.strictEqual(conn.prepare('SELECT token_hash FROM admin_reset_links WHERE id = ?').get(a.linkId).token_hash, resetLink.hashToken(tokenOf(a.url)));

  const b = resetLink.createLink(u.id, { confirm: 'unit125', baseUrl: base, ttlMinutes: 5 });
  assert.strictEqual(b.replaced, 1, 'le lien précédent est révoqué');
  assert.throws(() => resetLink.check(tokenOf(a.url)), e => e.code === 'invalid');
  assert.deepStrictEqual(Object.keys(resetLink.check(tokenOf(b.url))).sort(), ['expiresAt', 'username']);

  // Expiration
  conn.prepare("UPDATE admin_reset_links SET expires_at = datetime('now', '-1 minute') WHERE id = ?").run(b.linkId);
  assert.throws(() => resetLink.check(tokenOf(b.url)), e => e.code === 'invalid');
  assert.strictEqual(resetLink.consume(tokenOf(b.url), 'h'), null, 'lien expiré inutilisable');

  // Usage unique et révocation par un autre changement de mot de passe
  const c = resetLink.createLink(u.id, { confirm: 'unit125', baseUrl: base });
  db.setUserPassword(u.id, await bcrypt.hash('change-ailleurs', 4));
  assert.throws(() => resetLink.check(tokenOf(c.url)), e => e.code === 'invalid', 'changement de mot de passe ailleurs = lien annulé');
  const d = resetLink.createLink(u.id, { confirm: 'unit125', baseUrl: base });
  assert.deepStrictEqual(resetLink.consume(tokenOf(d.url), await bcrypt.hash('nouveau', 4)), { userId: u.id, username: 'unit125' });
  assert.strictEqual(resetLink.consume(tokenOf(d.url), 'h'), null, 'rejeu refusé');
  const st = resetLink.status(u.id);
  assert.strictEqual(st.active, null);
  assert.deepStrictEqual(st.history.map(h => h.state), ['used', 'revoked', 'expired', 'revoked']);
  assert.ok(!JSON.stringify(st).includes(tokenOf(d.url)));

  // Production : jamais de lien HTTP
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try { assert.throws(() => resetLink.createLink(u.id, { confirm: 'unit125', baseUrl: 'http://dig.example.test' }), e => e.code === 'base_url'); }
  finally { process.env.NODE_ENV = prev; }
});

test('parcours HTTP : droits admin, page, concurrence, rejeu, sessions fermées, progression intacte, cookie renouvelé', async (t) => {
  // Joueur existant avec une vraie progression
  const user = db.createUser('lody125', 'lody125@example.test', await bcrypt.hash('ancien-mdp', 4));
  const saveData = JSON.stringify({ saveVersion: 16, coins: 44145.99, coinsCents: 4414599, depth: 150, gems: 13, relicFragments: 26, pickaxeLevel: 13, collection: ['relic', 'fossil'] });
  db.upsertUserSave(user.id, saveData);
  const saveBefore = db.getDb().prepare('SELECT data FROM user_saves WHERE user_id = ?').get(user.id).data;

  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, NODE_ENV: 'test', RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: path.join(dir, 'unit.sqlite'),
      ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(24).toString('hex'), PUBLIC_BASE_URL: 'https://dig.example.test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  t.after(() => server.kill());
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    try { await fetchT(`${BASE}/health`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
  }
  assert.ok(up, `serveur de test non démarré :\n${log}`);

  // Session ouverte avant la réinitialisation (autre appareil)
  const old = client();
  assert.strictEqual((await old.req('POST', '/api/login', { username: 'lody125', password: 'ancien-mdp' })).status, 200);
  // Cookie de session renouvelé à chaque réponse (7 jours sans activité, plus 7 jours après la connexion)
  const me = await old.req('GET', '/api/me');
  assert.strictEqual(me.data.user.username, 'lody125');
  assert.match(String(old.lastSetCookie), /connect\.sid=.*Expires=/i, 'Set-Cookie renvoyé sur une requête ordinaire (rolling)');

  // Droits admin
  const anon = client();
  assert.strictEqual((await anon.req('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'lody125' })).status, 401);
  assert.strictEqual((await old.req('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'lody125' })).status, 401, 'un joueur connecté n\'est pas admin');
  assert.strictEqual((await anon.req('GET', `/api/admin/players/${user.id}/reset-link`)).status, 401);
  assert.strictEqual((await admin('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'mauvais' })).status, 400);
  assert.strictEqual((await admin('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'lody125', ttlMinutes: 99999 })).status, 400);
  assert.strictEqual((await admin('POST', '/api/admin/players/abc/reset-link', { confirm: 'lody125' })).status, 400);
  assert.strictEqual((await admin('POST', '/api/admin/players/999999/reset-link', { confirm: 'x' })).status, 404);

  // Création + remplacement
  const first = await admin('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'lody125', ttlMinutes: 30 });
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.headers.get('cache-control'), 'no-store');
  const created = await admin('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'LODY125', ttlMinutes: 15 });
  assert.strictEqual(created.status, 200);
  assert.strictEqual(created.data.replaced, 1);
  const token = tokenOf(created.data.url);
  assert.match(created.data.url, /^https:\/\/dig\.example\.test\/reinitialiser#/);
  const st = await admin('GET', `/api/admin/players/${user.id}/reset-link`);
  assert.strictEqual(st.data.active.ttlMinutes, 15);
  assert.ok(!JSON.stringify(st.data).includes(token), 'l\'état admin ne renvoie jamais le jeton');
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset/check', { token: tokenOf(first.data.url) })).status, 400, 'ancien lien annulé');

  // Page publique : sans cache, sans Referer, non indexée ; le jeton n'est pas dans l'URL envoyée
  const page = await fetchT(`${BASE}/reinitialiser`);
  assert.strictEqual(page.status, 200);
  assert.strictEqual(page.headers.get('cache-control'), 'no-store');
  assert.strictEqual(page.headers.get('referrer-policy'), 'no-referrer');
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  const html = await page.text();
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /js\/resetLink\.js/);

  // Vérification : pseudo seulement
  const chk = await anon.req('POST', '/api/auth/admin-reset/check', { token });
  assert.strictEqual(chk.status, 200);
  assert.deepStrictEqual(Object.keys(chk.data).sort(), ['expiresAt', 'username']);
  assert.strictEqual(chk.data.username, 'lody125');
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset/check', { token: 'x'.repeat(43) })).status, 400);
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset', { token, password: '123' })).data.code, 'password');

  // Concurrence : 6 envois simultanés du même lien → un seul réussit
  const results = await Promise.all(Array.from({ length: 6 }, (_, i) => client().req('POST', '/api/auth/admin-reset', { token, password: `nouveau-mdp-${i}` })));
  const winners = results.filter(r => r.status === 200);
  assert.strictEqual(winners.length, 1, `un seul gagnant : ${results.map(r => r.status)}`);
  assert.ok(results.filter(r => r.status !== 200).every(r => r.status === 400));
  assert.strictEqual(winners[0].data.username, 'lody125');
  assert.ok(!('user' in winners[0].data) && !winners[0].headers.get('set-cookie'), 'pas de connexion automatique');
  const newPw = `nouveau-mdp-${results.indexOf(winners[0])}`;

  // Rejeu refusé
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset', { token, password: 'encore-autre' })).status, 400);
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset/check', { token })).status, 400);

  // Ancienne session fermée, ancien mot de passe refusé, nouveau accepté
  assert.strictEqual((await old.req('GET', '/api/me')).data.user, null, 'session de l\'autre appareil fermée');
  assert.strictEqual((await client().req('POST', '/api/login', { username: 'lody125', password: 'ancien-mdp' })).status, 401);
  const fresh = client();
  const login = await fresh.req('POST', '/api/login', { username: 'lody125', password: newPw });
  assert.strictEqual(login.status, 200);
  assert.strictEqual(login.data.user.id, user.id, 'même identifiant');

  // Progression intacte : même sauvegarde au caractère près, même pseudo
  const conn = db.getDb();
  assert.strictEqual(conn.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(user.id).data, saveBefore);
  assert.strictEqual(db.getUserById(user.id).username, 'lody125');

  // Audit sans secret
  const events = conn.prepare("SELECT event_type, metadata FROM user_events WHERE user_id = ? AND event_type LIKE 'admin_reset_link_%' ORDER BY id").all(user.id);
  assert.deepStrictEqual(events.map(e => e.event_type), ['admin_reset_link_created', 'admin_reset_link_created', 'admin_reset_link_used']);
  assert.ok(!JSON.stringify(events).includes(token) && !JSON.stringify(events).includes(newPw));
  assert.ok(!log.includes(token) && !log.includes(newPw), 'ni jeton ni mot de passe dans les journaux du serveur');

  // Révocation manuelle
  const third = await admin('POST', `/api/admin/players/${user.id}/reset-link`, { confirm: 'lody125' });
  assert.strictEqual((await anon.req('POST', `/api/admin/players/${user.id}/reset-link/revoke`, {})).status, 401);
  assert.deepStrictEqual((await admin('POST', `/api/admin/players/${user.id}/reset-link/revoke`, {})).data, { revoked: 1 });
  assert.strictEqual((await anon.req('POST', '/api/auth/admin-reset', { token: tokenOf(third.data.url), password: 'jamais-applique' })).status, 400);
  assert.strictEqual((await client().req('POST', '/api/login', { username: 'lody125', password: newPw })).status, 200, 'mot de passe inchangé après révocation');
});
