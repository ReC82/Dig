/**
 * Compte Discord lié + 1 fragment de bienvenue unique (ticket #104) : faux serveur OAuth2/API Discord
 * local (aucun appel extérieur), serveur DIG! de test sur un port ≠ 3000, bases temporaires.
 *   - désactivé par défaut : routes de liaison 404, statut « bientôt », aucun bouton cassé ;
 *   - OAuth2 code + PKCE S256 + state à usage unique, scope `identify` seul (jamais `email`) ;
 *   - jeton révoqué, jamais stocké (base, sessions) ; identifiant Discord = clé, pseudo = affichage ;
 *   - fragment : un seul à vie par compte DIG! ET par identifiant Discord, versé une fois (rejeu,
 *     double clic, nouvelle liaison, autre Discord, autre compte) ; progression jamais modifiée ailleurs ;
 *   - refus : Discord déjà lié ailleurs, annulation, state faux/rejoué, pause admin, pseudo identique ;
 *   - retrait avec mot de passe, historique et fragment conservés ; admin : réglages, retrait, journaux.
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const http     = require('http');
const os       = require('os');
const path     = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');

// Base de ce processus (règles unitaires) : temporaire, fixée avant de charger db.js.
const UNIT_DIR = makeTmpDir('dig-discord-unit-');
process.env.DB_FILE = path.join(UNIT_DIR, 'unit.sqlite');
const db = require('../server/db');
const discord = require('../server/discordLink');

const ROOT   = path.join(__dirname, '..');
const PORT   = process.env.DIG_TEST_PORT_DISCORD || '3183';
const DPORT  = process.env.DIG_TEST_PORT_DISCORD_API || '3184';
const BASE   = `http://127.0.0.1:${PORT}`;
const DBASE  = `http://127.0.0.1:${DPORT}`;
const CLIENT = '123456789012345678';
const SECRET = 'dig-discord-secret-de-test';
const ADMIN  = crypto.randomBytes(16).toString('hex');

const fetch = (url, opts = {}) => globalThis.fetch(url, { signal: AbortSignal.timeout(10000), ...opts });

// Identifiant Discord (snowflake) créé il y a `days` jours.
const T0 = Date.now();
const snowflake = (days, n = 0) => String(((BigInt(T0 - days * 86400000) - 1420070400000n) << 22n) + BigInt(n));
const dUser = (n, { days = 400, username = `mineur_${n}`, global = `Mineur ${n}` } = {}) =>
  ({ id: snowflake(days, n), username, global_name: global, discriminator: '0', email: 'secret@example.test', verified: true });

// ── Faux Discord (autorisation, jeton, /users/@me, révocation) ───────────────

function fakeDiscord() {
  const codes = new Map(), tokens = new Map();
  const f = { next: null, authorizeParams: null, revoked: [], tokenBodies: [], deny: false };
  f.server = http.createServer((req, res) => {
    const url  = new URL(req.url, DBASE);
    const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (url.pathname === '/oauth2/authorize') {
      const p = Object.fromEntries(url.searchParams);
      f.authorizeParams = p;
      if (f.deny) {
        res.writeHead(302, { Location: `${p.redirect_uri}?error=access_denied&state=${encodeURIComponent(p.state)}` });
        return res.end();
      }
      const code = crypto.randomBytes(12).toString('hex');
      codes.set(code, { ...p, user: f.next });
      res.writeHead(302, { Location: `${p.redirect_uri}?code=${code}&state=${encodeURIComponent(p.state)}` });
      return res.end();
    }
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      const p = Object.fromEntries(new URLSearchParams(body));
      if (url.pathname === '/oauth2/token' && req.method === 'POST') {
        f.tokenBodies.push(Object.keys(p).sort().join(','));
        const c = codes.get(p.code);
        codes.delete(p.code);   // code à usage unique
        if (!c || p.client_id !== CLIENT || p.client_secret !== SECRET || p.redirect_uri !== c.redirect_uri) return json(400, { error: 'invalid_grant' });
        const challenge = crypto.createHash('sha256').update(p.code_verifier || '').digest('base64url');
        if (challenge !== c.code_challenge) return json(400, { error: 'invalid_grant' });
        const token = crypto.randomBytes(16).toString('hex');
        tokens.set(token, c.user);
        return json(200, { access_token: token, token_type: 'Bearer', expires_in: 604800, refresh_token: 'r', scope: c.scope });
      }
      if (url.pathname === '/users/@me') {
        const user = tokens.get(String(req.headers.authorization || '').replace(/^Bearer /, ''));
        return user ? json(200, user) : json(401, { message: '401: Unauthorized' });
      }
      if (url.pathname === '/oauth2/token/revoke' && req.method === 'POST') {
        tokens.delete(p.token);
        f.revoked.push(p.token);
        return json(200, {});
      }
      json(404, { message: 'not found' });
    });
  });
  return f;
}

let dir, ds;
test.before(async () => {
  dir = makeTmpDir('dig-discord-104-');
  ds = fakeDiscord();
  await new Promise(r => ds.server.listen(Number(DPORT), '127.0.0.1', r));
  db.initDb();
  discord.init();
});
test.after(async () => {
  await new Promise(r => ds.server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
  try { db.getDb().close(); } catch (_) {}
  fs.rmSync(UNIT_DIR, { recursive: true, force: true });
});

const D_ENV = { DISCORD_LINKING_ENABLED: 'on', DISCORD_CLIENT_ID: CLIENT, DISCORD_CLIENT_SECRET: SECRET,
  DISCORD_OAUTH_BASE: DBASE, DISCORD_API_BASE: DBASE, DISCORD_ORIGINS: BASE };

async function startUp({ env = {} } = {}) {
  const dbFile = path.join(dir, `t-${Date.now()}.sqlite`);
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH, PORT, RATE_LIMIT: 'off', NODE_ENV: 'test', ADMIN_SECRET: ADMIN,
      SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: dbFile, PUBLIC_BASE_URL: BASE,
      SESSION_SECRET: 'test-104-discord-secret-de-session-stable-et-long',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.log = '';
  child.stdout.on('data', d => { child.log += d; });
  child.stderr.on('data', d => { child.log += d; });
  child.exited = new Promise(r => child.on('exit', code => r(code)));
  child.db = dbFile;
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${BASE}/health`); return child; } catch (_) {}
    if (child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  child.kill();
  throw new Error(`serveur non démarré :\n${child.log}`);
}

async function stop(child) {
  child.kill();
  const t = setTimeout(() => child.kill('SIGKILL'), 5000);
  await child.exited;
  clearTimeout(t);
}

function client() {
  const c = { cookie: null };
  const keep = (r) => { const set = r.headers.get('set-cookie'); if (set) c.cookie = set.split(';')[0]; };
  c.req = async (method, url, body, headers = {}) => {
    const r = await fetch(`${BASE}${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(c.cookie ? { Cookie: c.cookie } : {}), ...headers },
      body: body && JSON.stringify(body),
    });
    keep(r);
    let data = null;
    try { data = await r.json(); } catch (_) {}
    return { status: r.status, data };
  };
  c.get = async (url) => {
    const ours = !url.startsWith('http') || url.startsWith(BASE);
    const r = await fetch(ours && !url.startsWith('http') ? `${BASE}${url}` : url, { redirect: 'manual', headers: ours && c.cookie ? { Cookie: c.cookie } : {} });
    if (ours) keep(r);
    return { status: r.status, location: r.headers.get('location') };
  };
  /** Parcours complet : départ → Discord (faux) → retour. Renvoie le résultat « discord=… » ou le code d'erreur du départ. */
  c.linkDiscord = async (user) => {
    ds.next = user;
    const start = await c.req('POST', '/api/discord/link/start', {});
    if (start.status !== 200) return `start:${start.data?.code || start.status}`;
    const auth = await c.get(start.data.url);
    const back = await c.get(auth.location);
    assert.strictEqual(back.status, 302);
    c.lastCallback = auth.location;
    return new URL(back.location, BASE).searchParams.get('discord');
  };
  return c;
}
const admin = (method, url, body) => client().req(method, url, body, { Authorization: `Bearer ${ADMIN}` });

async function register(c, username) {
  const r = await c.req('POST', '/api/register', { username, email: `${username}@example.test`, password: 'motdepasse1' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return r.data.user;
}
const resultOf = (loc) => new URL(loc, BASE).searchParams.get('discord');

// ── Tests ────────────────────────────────────────────────────────────────────

test('désactivé par défaut : routes de liaison 404, statut « bientôt », tables créées vides', async () => {
  const srv = await startUp();
  try {
    const c = client();
    assert.deepStrictEqual((await c.req('GET', '/api/me')).data.discord, { available: false, reason: 'login' });
    await register(c, 'sansdiscord');
    const me = (await c.req('GET', '/api/me')).data.discord;
    assert.strictEqual(me.available, false);
    assert.strictEqual(me.reason, 'soon');
    assert.strictEqual(me.linked, null);
    assert.strictEqual(me.pendingFragments, 0);
    assert.strictEqual((await c.req('POST', '/api/discord/link/start', {})).status, 404);
    assert.strictEqual((await c.get('/api/discord/callback?code=a&state=b')).status, 404);
    assert.strictEqual((await c.req('POST', '/api/discord/unlink', { password: 'motdepasse1' })).status, 404, 'rien à retirer');
    assert.strictEqual((await c.req('POST', '/api/me/discord/collect', {})).data.delivered, 0);
    const sum = (await admin('GET', '/api/admin/discord')).data;
    assert.strictEqual(sum.config.configured, false);
    assert.strictEqual(sum.config.reason, 'off');
    assert.strictEqual(sum.settings.rewardFragments, 1, '1 fragment par défaut (demande du 05/12)');
    const d = new Database(srv.db, { readonly: true });
    for (const t of ['discord_links', 'discord_link_history', 'discord_link_rewards']) {
      assert.strictEqual(d.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0, t);
    }
    d.close();
  } finally { await stop(srv); }
});

test('configuration : identifiant + secret requis, faux serveur refusé en production, origines https par défaut', () => {
  assert.strictEqual(discord.resolveDiscordConfig({ DISCORD_LINKING_ENABLED: 'on' }).reason, 'incomplete');
  assert.strictEqual(discord.resolveDiscordConfig({ DISCORD_LINKING_ENABLED: 'on', DISCORD_CLIENT_ID: CLIENT }).enabled, false);
  assert.strictEqual(discord.resolveDiscordConfig({ DISCORD_LINKING_ENABLED: 'peut-être', DISCORD_CLIENT_ID: CLIENT, DISCORD_CLIENT_SECRET: 's' }).reason, 'invalid');
  assert.strictEqual(discord.resolveDiscordConfig({ DISCORD_LINKING_ENABLED: 'on', DISCORD_CLIENT_ID: 'abc', DISCORD_CLIENT_SECRET: 's' }).reason, 'invalid');
  assert.strictEqual(discord.resolveDiscordConfig({ ...D_ENV, NODE_ENV: 'production' }).enabled, false);
  const prod = discord.resolveDiscordConfig({ DISCORD_LINKING_ENABLED: 'on', NODE_ENV: 'production', DISCORD_CLIENT_ID: CLIENT, DISCORD_CLIENT_SECRET: 's' },
    { publicBaseUrl: 'http://evil.example' });
  assert.strictEqual(prod.enabled, true);
  assert.strictEqual(prod.authorizeUrl, 'https://discord.com/oauth2/authorize');
  assert.strictEqual(prod.apiBase, 'https://discord.com/api/v10');
  assert.strictEqual(prod.pkce, true);
  assert.deepStrictEqual([...prod.origins].sort(), ['https://dig.lodygames.com', 'https://dig.lodylands.com'], 'http refusé en production');
  assert.strictEqual(discord.SCOPE, 'identify');
});

test('profil : identifiant snowflake obligatoire, pseudo nettoyé, date de création lue dans l\'identifiant, e-mail ignoré', () => {
  assert.throws(() => discord.profileFromUser({ id: 'abc', username: 'x' }));
  assert.throws(() => discord.profileFromUser({ id: snowflake(10), username: '' }));
  const p = discord.profileFromUser({ id: snowflake(10), username: 'mineur', global_name: 'Le‮ Mineur\u0000 ', email: 'a@b.c' });
  assert.strictEqual(p.displayName, 'Le Mineur');
  assert.ok(!JSON.stringify(p).includes('a@b.c'));
  const age = (Date.now() - Date.parse(p.createdAt)) / 86400000;
  assert.ok(age > 9.9 && age < 10.1, String(age));
});

test('liaison : PKCE + state, scope identify, jeton révoqué et jamais stocké, fragment unique versé une fois, progression intacte', async () => {
  const srv = await startUp({ env: D_ENV });
  try {
    // Non connecté : aucun départ vers Discord.
    const anon = client();
    assert.strictEqual(await anon.linkDiscord(dUser(1)), 'start:login');

    const a = client();
    const alice = await register(a, 'alice');
    const save = { coins: 4321, depth: 78, relicFragments: 2 };
    assert.strictEqual((await a.req('POST', '/api/me/save', { data: save })).status, 200);
    const d = new Database(srv.db, { readonly: true });

    let me = (await a.req('GET', '/api/me')).data.discord;
    assert.strictEqual(me.available, true);
    assert.deepStrictEqual(me.rule, { rewardsEnabled: true, fragments: 1, minAccountDays: 7 });

    assert.strictEqual(await a.linkDiscord(dUser(1)), 'linked');
    const p = ds.authorizeParams;
    assert.strictEqual(p.response_type, 'code');
    assert.strictEqual(p.scope, 'identify', 'scope minimal, jamais email');
    assert.strictEqual(p.code_challenge_method, 'S256');
    assert.strictEqual(p.redirect_uri, `${BASE}/api/discord/callback`);
    assert.strictEqual(p.client_id, CLIENT);
    assert.ok(p.state.length >= 43);
    assert.ok(!('prompt' in p) || p.prompt !== 'none');

    me = (await a.req('GET', '/api/me')).data;
    assert.strictEqual(me.discord.linked.name, 'Mineur 1');
    assert.strictEqual(me.discord.linked.username, 'mineur_1');
    assert.strictEqual(me.discord.pendingFragments, 1);
    assert.strictEqual(me.discord.bonus.fragments, 1);
    const raw = JSON.stringify(me);
    assert.ok(!raw.includes(dUser(1).id), 'identifiant Discord non exposé au joueur');
    assert.ok(!raw.includes('secret@example.test'), 'aucun e-mail Discord');

    // Jeton révoqué, absent de la base et des sessions.
    await new Promise(r => setTimeout(r, 200));
    assert.strictEqual(ds.revoked.length, 1);
    const token = ds.revoked[0];
    const row = d.prepare('SELECT * FROM discord_links WHERE user_id = ?').get(alice.id);
    assert.strictEqual(row.discord_user_id, dUser(1).id);
    const dump = JSON.stringify(d.prepare('SELECT * FROM discord_links').all()) + JSON.stringify(d.prepare('SELECT * FROM discord_link_attempts').all());
    assert.ok(!dump.includes(token) && !dump.includes('secret@example.test'));
    for (const f of fs.readdirSync(path.join(dir, 'sessions'))) {
      const s = fs.readFileSync(path.join(dir, 'sessions', f), 'utf8');
      assert.ok(!s.includes(token), 'jeton absent des sessions');
    }
    // Sauvegarde non touchée tant que le joueur n'a pas reçu le versement.
    assert.strictEqual(JSON.parse(d.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(alice.id).data).relicFragments, 2);

    // Versement : une fois, même en double clic ; seul relicFragments bouge.
    const [c1, c2] = await Promise.all([a.req('POST', '/api/me/discord/collect', {}), a.req('POST', '/api/me/discord/collect', {})]);
    assert.strictEqual(c1.data.delivered + c2.data.delivered, 1, JSON.stringify([c1.data, c2.data]));
    assert.strictEqual((await a.req('POST', '/api/me/discord/collect', {})).data.delivered, 0);
    const after = JSON.parse(d.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(alice.id).data);
    // Portefeuille au centime (#113) : la sauvegarde est écrite au format 2 (mêmes pièces, champs exacts ajoutés)
    assert.deepStrictEqual(after, { ...save, relicFragments: 3, coinsCents: save.coins * 100, coinSub: 0, walletV: 2, microCarry: { coins: 0 } });

    // Rejouer le retour (state à usage unique) : refusé, rien de plus.
    assert.strictEqual(resultOf((await a.get(a.lastCallback)).location), 'expired');
    // Revenir chez Discord avec le même compte : pseudo actualisé, jamais de deuxième fragment.
    assert.strictEqual(await a.linkDiscord(dUser(1, { global: 'Nouveau Nom' })), 'refreshed');
    me = (await a.req('GET', '/api/me')).data.discord;
    assert.strictEqual(me.linked.name, 'Nouveau Nom');
    assert.strictEqual(me.pendingFragments, 0);
    // Un autre Discord sur le même compte : refusé tant que le premier est lié.
    assert.strictEqual(await a.linkDiscord(dUser(2)), 'already');

    // Même Discord sur un autre compte DIG! : refusé (pas de compte doublon).
    const b = client();
    const bruno = await register(b, 'bruno');
    assert.strictEqual(await b.linkDiscord(dUser(1)), 'taken');
    // Refus chez Discord.
    ds.deny = true;
    assert.strictEqual(await b.linkDiscord(dUser(3)), 'cancelled');
    ds.deny = false;
    // Pseudo Discord identique à un pseudo DIG! ou à un autre Discord : ne prouve rien, l'ID seul compte.
    assert.strictEqual(await b.linkDiscord(dUser(4, { username: 'alice', global: 'mineur_1' })), 'linked');
    assert.strictEqual(d.prepare('SELECT user_id FROM discord_links WHERE discord_user_id = ?').get(dUser(4).id).user_id, bruno.id);
    assert.strictEqual(d.prepare('SELECT COUNT(*) n FROM discord_links WHERE user_id = ?').get(alice.id).n, 1);

    // State faux ou absent : refusé.
    ds.next = dUser(5);
    const c = client();
    await register(c, 'carla');
    const st = await c.req('POST', '/api/discord/link/start', {});
    const auth = await c.get(st.data.url);
    const forged = auth.location.replace(/state=[^&]+/, 'state=faux');
    assert.strictEqual(resultOf((await c.get(forged)).location), 'error');
    assert.strictEqual(resultOf((await c.get(auth.location)).location), 'expired', 'flux consommé par la tentative fausse');
    // Retour reçu dans une autre session (autre navigateur) : rien n'est lié.
    const other = client();
    await register(other, 'dora');
    ds.next = dUser(6);
    const st2 = await c.req('POST', '/api/discord/link/start', {});
    const auth2 = await c.get(st2.data.url);
    assert.strictEqual(resultOf((await other.get(auth2.location)).location), 'expired');
    assert.strictEqual(d.prepare('SELECT COUNT(*) n FROM discord_links WHERE discord_user_id = ?').get(dUser(6).id).n, 0);

    // Le code d'échange a toujours reçu client_id + client_secret + code_verifier, sans scope email.
    assert.ok(ds.tokenBodies.every(k => k === 'client_id,client_secret,code,code_verifier,grant_type,redirect_uri'), ds.tokenBodies.join(' | '));

    // Aucune autre table de progression touchée par la liaison (classement, parrainage).
    assert.strictEqual(d.prepare('SELECT COUNT(*) n FROM referrals').get().n, 0);
    d.close();
  } finally { await stop(srv); }
});

test('retrait : mot de passe exigé, fragment et historique conservés, nouvelle liaison sans fragment, anti-saut de compte', async () => {
  const srv = await startUp({ env: D_ENV });
  try {
    const a = client();
    const alice = await register(a, 'alice');
    await a.req('POST', '/api/me/save', { data: { coins: 1 } });
    assert.strictEqual(await a.linkDiscord(dUser(1)), 'linked');
    assert.strictEqual((await a.req('POST', '/api/me/discord/collect', {})).data.delivered, 1);

    assert.strictEqual((await a.req('POST', '/api/discord/unlink', {})).status, 403);
    assert.strictEqual((await a.req('POST', '/api/discord/unlink', { password: 'mauvais' })).status, 403);
    assert.strictEqual((await a.req('POST', '/api/discord/unlink', { password: 'motdepasse1' })).status, 200);
    assert.strictEqual((await a.req('POST', '/api/discord/unlink', { password: 'motdepasse1' })).status, 404);
    let me = (await a.req('GET', '/api/me')).data.discord;
    assert.strictEqual(me.linked, null);
    assert.strictEqual(me.bonus.fragments, 1, 'fragment déjà reçu conservé');

    // Un autre compte DIG! ne peut pas reprendre ce Discord tout de suite (30 jours).
    const b = client();
    await register(b, 'bruno');
    await b.req('POST', '/api/me/save', { data: { coins: 1 } });
    assert.strictEqual(await b.linkDiscord(dUser(1)), 'cooldown');
    // Alice relie le même Discord : lié, aucun nouveau fragment.
    assert.strictEqual(await a.linkDiscord(dUser(1)), 'linked');
    me = (await a.req('GET', '/api/me')).data.discord;
    assert.strictEqual(me.pendingFragments, 0);
    assert.strictEqual(me.linked.rewardNote, 'already_rewarded');
    // Alice retire puis tente un AUTRE Discord : attente de 7 jours ; jamais de deuxième fragment.
    await a.req('POST', '/api/discord/unlink', { password: 'motdepasse1' });
    assert.strictEqual(await a.linkDiscord(dUser(2)), 'switch');

    const d = new Database(srv.db, { readonly: true });
    assert.strictEqual(d.prepare('SELECT COUNT(*) n FROM discord_link_rewards').get().n, 1);
    assert.strictEqual(d.prepare('SELECT COUNT(*) n FROM discord_link_history WHERE user_id = ?').get(alice.id).n, 2);
    assert.ok(d.prepare("SELECT COUNT(*) n FROM discord_link_attempts WHERE result IN ('cooldown','switch')").get().n >= 2);
    d.close();
  } finally { await stop(srv); }
});

test('admin : pause immédiate, réglages bornés et journalisés, retrait admin annulant un fragment non versé, accès protégé', async () => {
  const srv = await startUp({ env: D_ENV });
  try {
    assert.strictEqual((await client().req('GET', '/api/admin/discord')).status, 401);
    const sum0 = (await admin('GET', '/api/admin/discord')).data;
    assert.strictEqual(sum0.config.configured, true);
    assert.deepStrictEqual(sum0.config.callbacks, [`${BASE}/api/discord/callback`]);
    assert.ok(!JSON.stringify(sum0).includes(SECRET), 'secret jamais renvoyé');
    assert.strictEqual((await admin('PUT', '/api/admin/discord/settings', { rewardFragments: 1000 })).status, 400);
    assert.strictEqual((await admin('PUT', '/api/admin/discord/settings', { enabled: 'non' })).status, 400);

    const a = client();
    const alice = await register(a, 'alice');
    await a.req('POST', '/api/me/save', { data: { coins: 1 } });
    assert.strictEqual((await admin('PUT', '/api/admin/discord/settings', { enabled: false })).status, 200);
    assert.strictEqual((await a.req('GET', '/api/me')).data.discord.reason, 'paused');
    assert.strictEqual(await a.linkDiscord(dUser(1)), 'start:paused');
    assert.strictEqual((await admin('PUT', '/api/admin/discord/settings', { enabled: true })).status, 200);

    assert.strictEqual(await a.linkDiscord(dUser(1)), 'linked');
    assert.strictEqual((await admin('POST', `/api/admin/discord/links/${alice.id}/unlink`)).status, 200);
    assert.strictEqual((await admin('POST', `/api/admin/discord/links/${alice.id}/unlink`)).status, 404);
    assert.strictEqual((await a.req('POST', '/api/me/discord/collect', {})).data.delivered, 0, 'fragment non versé annulé');
    const sum = (await admin('GET', '/api/admin/discord')).data;
    assert.strictEqual(sum.totals.linked, 0);
    assert.ok(sum.attempts.some(x => x.result === 'admin_unlinked'));
    assert.ok(sum.audit.some(x => x.action === 'settings'));
    assert.ok(sum.audit.some(x => x.action === 'admin_unlink'));
    // Le droit au fragment est consommé (ligne annulée conservée) : aucune nouvelle liaison n'en redonne.
    await new Promise(r => setTimeout(r, 10));
    const d = new Database(srv.db, { readonly: true });
    assert.strictEqual(d.prepare('SELECT status FROM discord_link_rewards WHERE user_id = ?').get(alice.id).status, 'revoked');
    d.close();
  } finally { await stop(srv); }
});

test('règles du fragment (unitaires) : compte Discord trop récent, récompense coupée, plafond 24 h — sans brûler le droit', () => {
  const mk = (name) => db.getDb().prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(name).lastInsertRowid;
  const prof = (days, n) => discord.profileFromUser({ id: snowflake(days, n), username: `u${n}` });
  const u1 = mk('regle1'), u2 = mk('regle2'), u3 = mk('regle3'), u4 = mk('regle4'), u5 = mk('regle5');

  // Compte Discord de 2 jours (< 7) : liaison faite, pas de fragment ; plus tard, une nouvelle liaison peut l'obtenir.
  const young = prof(2, 11);
  assert.deepStrictEqual(discord.linkAccount(u1, young).reward, { fragments: 0, note: 'account_too_new' });
  assert.strictEqual(discord.pendingDelivery(u1), 0);
  assert.strictEqual(discord.getReward(u1), undefined);

  discord.updateSettings({ rewardsEnabled: false });
  assert.deepStrictEqual(discord.linkAccount(u2, prof(100, 12)).reward, { fragments: 0, note: 'rewards_off' });
  discord.updateSettings({ rewardsEnabled: true, dailyCap: 1 });
  assert.deepStrictEqual(discord.linkAccount(u3, prof(100, 13)).reward, { fragments: 1, note: 'credited' });
  assert.deepStrictEqual(discord.linkAccount(u4, prof(100, 14)).reward, { fragments: 0, note: 'daily_cap' });
  discord.updateSettings({ dailyCap: 50, rewardFragments: 2 });
  // Montant réglable pour les NOUVELLES liaisons ; le fragment déjà accordé ne change pas.
  assert.deepStrictEqual(discord.linkAccount(u5, prof(100, 15)).reward, { fragments: 2, note: 'credited' });
  assert.strictEqual(discord.getReward(u3).fragments, 1);

  // Versement : relicFragments seulement, une fois.
  const data = { relicFragments: 4, coins: 9 };
  assert.deepStrictEqual(discord.deliverInto(u3, data), { fragments: 1 });
  assert.deepStrictEqual(data, { relicFragments: 5, coins: 9 });
  assert.deepStrictEqual(discord.deliverInto(u3, data), { fragments: 0 });
  const bad = { relicFragments: -3 };
  discord.deliverInto(u5, bad);
  assert.strictEqual(bad.relicFragments, 2, 'valeur invalide ramenée à 0 avant crédit');

  // Unicité en base : un deuxième crédit pour le même compte ou le même Discord est impossible.
  assert.throws(() => db.getDb().prepare("INSERT INTO discord_link_rewards (user_id, discord_user_id, fragments) VALUES (?, 'zz', 1)").run(u3));
  assert.throws(() => db.getDb().prepare('INSERT INTO discord_link_rewards (user_id, discord_user_id, fragments) VALUES (999, ?, 1)').run(prof(100, 13).discordUserId));
  discord.updateSettings({ rewardFragments: 1 });
});

test('jeu : carte Profil « Comptes liés », retour ?discord=, versement ; textes FR/EN/NL/ES/IT ; admin', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(main.includes("'/api/discord/link/start'"));
  assert.ok(main.includes("'/api/me/discord/collect'"));
  assert.ok(main.includes("params.get('discord')"));
  assert.ok(/_profSub === 'discord'\) return [^\n]*_discordCardHtml\(\)/.test(main) && /_profSub === 'referral'\) return [^\n]*_referralCardHtml\(\)/.test(main), 'cartes Discord et parrainage : sous-vues de Profil → Compte (#115)');
  assert.ok(!/discord[^\n]*email/i.test(main.split('// ── Compte Discord lié (#104)')[1].split('// ── Parrainage bêta')[0]), 'aucune adresse Discord affichée');
  const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
  assert.strictEqual((i18n.match(/\n {6}discord: \{/g) || []).length, 4, 'FR/EN/NL/ES');
  for (const k of ['btn_link', 'soon', 'paused', 'msg_taken', 'msg_cancelled', 'msg_expired', 'note_account_too_new', 'credited']) {
    assert.strictEqual((i18n.match(new RegExp(`\\n {8}${k}: "`, 'g')) || []).length >= 4, true, k);
  }
  const it = fs.readFileSync(path.join(ROOT, 'public/js/locales/it.js'), 'utf8');
  assert.ok(it.includes('"btn_link": "Collega il mio account Discord"'));
  const adminHtml = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adminHtml.includes('id="discord-admin-card"'));
});
