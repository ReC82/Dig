/**
 * #43 (décision du propriétaire du 07/12/2026) — e-mails de compte par le SMTP transactionnel
 * partagé du serveur, de bout en bout : un faux serveur SMTP local (aucun envoi réel) reçoit le
 * message ; le lien du message sert à choisir un nouveau mot de passe ; l'ancien est refusé, le
 * lien rejoué ou expiré aussi, et le compte garde son identifiant et toute sa progression.
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const fs       = require('fs');
const os       = require('os');
const net      = require('net');
const path     = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_MAIL43 || '3243';
const BASE = `http://127.0.0.1:${PORT}`;
const fetch = (url, opts = {}) => globalThis.fetch(url, { signal: AbortSignal.timeout(10000), ...opts });

let dir;
test.before(() => { dir = makeTmpDir('dig-mail43-'); });
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Faux serveur SMTP (texte clair, AUTH PLAIN/LOGIN acceptés) : garde les messages reçus. */
function fakeSmtp() {
  const received = [];
  const auths = [];
  const server = net.createServer(sock => {
    let buf = '', inData = false, cur = null, authLogin = 0;
    const say = l => sock.write(`${l}\r\n`);
    say('220 fake.smtp.test ESMTP');
    sock.on('data', chunk => {
      buf += chunk.toString('utf8');
      for (;;) {
        if (inData) {
          const end = buf.indexOf('\r\n.\r\n');
          if (end < 0) return;
          cur.data = buf.slice(0, end);
          buf = buf.slice(end + 5);
          inData = false;
          received.push(cur);
          say('250 2.0.0 Ok: queued as FAKE1');
          continue;
        }
        const i = buf.indexOf('\r\n');
        if (i < 0) return;
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const up = line.toUpperCase();
        if (authLogin) { auths.push(line); authLogin -= 1; say(authLogin ? '334 UGFzc3dvcmQ6' : '235 2.7.0 ok'); }
        else if (up.startsWith('EHLO') || up.startsWith('HELO')) say('250-fake.smtp.test\r\n250 AUTH PLAIN LOGIN');
        else if (up.startsWith('AUTH PLAIN ')) { auths.push(line.slice(11)); say('235 2.7.0 ok'); }
        else if (up === 'AUTH LOGIN') { authLogin = 2; say('334 VXNlcm5hbWU6'); }
        else if (up.startsWith('MAIL FROM')) { cur = { from: line, to: [] }; say('250 ok'); }
        else if (up.startsWith('RCPT TO')) { cur.to.push(line); say('250 ok'); }
        else if (up === 'DATA') { inData = true; say('354 go'); }
        else if (up === 'QUIT') { say('221 bye'); sock.end(); }
        else if (up === 'RSET' || up === 'NOOP') say('250 ok');
        else say('502 unknown');
      }
    });
    sock.on('error', () => {});
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, received, auths, port: server.address().port })));
}

function smtpEnvFile(port, extra = '') {
  const f = path.join(dir, `smtp-${port}-${Date.now()}.env`);
  fs.writeFileSync(f, [
    `PLUGADMIN_SMTP_HOST=127.0.0.1`, `PLUGADMIN_SMTP_PORT=${port}`,
    `PLUGADMIN_SMTP_USERNAME=envoi@expediteur.test`, `PLUGADMIN_SMTP_PASSWORD='mdp-secret=43'`,
    `PLUGADMIN_SMTP_FROM=envoi@expediteur.test`, `PLUGADMIN_SMTP_TO=admin@expediteur.test`, extra,
  ].join('\n'), { mode: 0o600 });
  return f;
}

async function startUp(env) {
  const db = path.join(dir, `t-${Date.now()}.sqlite`);
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH, PORT, RATE_LIMIT: 'off', DB_FILE: db,
      SESSIONS_DIR: path.join(dir, 'sessions'), PUBLIC_BASE_URL: 'https://dig.example.test',
      SESSION_SECRET: 'test-43-secret-de-session-stable-entre-redemarrages', ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.log = '';
  child.stdout.on('data', d => { child.log += d; });
  child.stderr.on('data', d => { child.log += d; });
  child.exited = new Promise(r => child.on('exit', code => r(code)));
  child.db = db;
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
  c.req = async (method, url, body) => {
    const r = await fetch(`${BASE}${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(c.cookie ? { Cookie: c.cookie } : {}) },
      body: body && JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    if (set) c.cookie = set.split(';')[0];
    let data = null;
    try { data = await r.json(); } catch (_) {}
    return { status: r.status, data };
  };
  c.post = (url, body = {}) => c.req('POST', url, body);
  c.get  = url => c.req('GET', url);
  return c;
}

async function waitFor(fn, ms = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); }
  return fn();
}

/** Corps décodé d'un message reçu (quoted-printable simple). */
const bodyOf = m => m.data.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const resetToken = m => bodyOf(m).match(/https:\/\/dig\.example\.test\/\?reset=([A-Za-z0-9_-]{43})/)?.[1];

test('#43 SMTP partagé : mot de passe oublié de bout en bout, progression intacte, lien rejoué/expiré et ancien mot de passe refusés', async () => {
  const smtp = await fakeSmtp();
  const srv = await startUp({ MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: smtpEnvFile(smtp.port) });
  try {
    assert.match(srv.log, /e-mails de compte actifs : SMTP partagé du serveur 127\.0\.0\.1:\d+, expéditeur « DIG! » @expediteur\.test/);
    assert.ok(!srv.log.includes('mdp-secret'), 'mot de passe jamais journalisé');
    assert.ok(!srv.log.includes('envoi@expediteur'), 'identifiant jamais journalisé');
    await waitFor(() => srv.log.includes('connexion SMTP vérifiée'));
    assert.match(srv.log, /connexion SMTP vérifiée/);

    // Compte avec de la progression, ouvert aussi sur un « autre appareil »
    const other = client();
    assert.strictEqual((await other.post('/api/register', { username: 'carla', email: 'carla@example.com', password: 'ancien-mdp' })).status, 200);
    const saved = await other.post('/api/me/save', { data: { coins: 1234, depth: 42, lastSaveTime: Date.now(), collection: ['h_leg'] } });
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.data));
    assert.strictEqual((await other.get('/api/me')).data.mail, true, 'récupération proposée au joueur');
    const snap = () => {
      const db = new Database(srv.db, { readonly: true });
      try {
        return {
          user: db.prepare('SELECT id, username, email, created_at, league_id FROM users WHERE username = ?').get('carla'),
          save: db.prepare('SELECT * FROM user_saves WHERE user_id = (SELECT id FROM users WHERE username = ?)').get('carla'),
        };
      } finally { db.close(); }
    };
    const before = snap();
    assert.ok(before.save, 'sauvegarde serveur présente');
    const cloudBefore = (await other.get('/api/me/save')).data.save;
    assert.ok(cloudBefore);

    // Réponses identiques (anti-énumération), un seul message réellement envoyé
    const a = await client().post('/api/auth/password/forgot', { identifier: 'carla@example.com', lang: 'fr' });
    const b = await client().post('/api/auth/password/forgot', { identifier: 'personne@example.com', lang: 'fr' });
    assert.deepStrictEqual([a.status, a.data], [200, { ok: true }]);
    assert.deepStrictEqual([b.status, b.data], [200, { ok: true }]);
    const mail = await waitFor(() => smtp.received[0]);
    assert.ok(mail, `message reçu par le SMTP :\n${srv.log}`);
    await new Promise(r => setTimeout(r, 300));
    assert.strictEqual(smtp.received.length, 1);
    assert.match(mail.from, /<envoi@expediteur\.test>/);
    assert.deepStrictEqual(mail.to.map(l => l.replace(/^RCPT TO:\s*/i, '')), ['<carla@example.com>']);
    assert.match(mail.data, /^From: "?DIG!"? <envoi@expediteur\.test>/m, 'nom affiché DIG!');
    assert.ok(smtp.auths.length >= 1, 'authentifié avec les identifiants du fichier');
    const token = resetToken(mail);
    assert.ok(token, 'lien de réinitialisation dans le message');

    // Le jeton n'est stocké que haché
    const db = new Database(srv.db, { readonly: true });
    assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM auth_tokens WHERE token_hash = ?').get(token).n, 0);
    db.close();

    const fresh = client();
    const r = await fresh.post('/api/auth/password/reset', { token, password: 'nouveau-mdp-43' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.strictEqual((await other.get('/api/me')).data.user, null, 'autres sessions fermées');
    assert.strictEqual((await client().post('/api/auth/password/reset', { token, password: 'rejoue-43' })).status, 400, 'lien rejoué refusé');
    assert.strictEqual((await client().post('/api/login', { username: 'carla', password: 'ancien-mdp' })).status, 401, 'ancien mot de passe refusé');
    const relog = client();
    assert.strictEqual((await relog.post('/api/login', { username: 'carla', password: 'nouveau-mdp-43' })).status, 200);

    // Même identifiant, même sauvegarde, octet pour octet
    const after = snap();
    assert.deepStrictEqual(after.user, before.user);
    assert.deepStrictEqual(after.save, before.save);
    const cloud = await relog.get('/api/me/save');
    assert.strictEqual(cloud.status, 200);
    assert.deepStrictEqual(cloud.data.save, cloudBefore, 'progression rendue au joueur identique');

    // Lien expiré : refusé
    const w = new Database(srv.db);
    w.prepare(`UPDATE auth_tokens SET created_at = datetime('now', '-5 minutes')`).run();
    w.close();
    await client().post('/api/auth/password/forgot', { identifier: 'carla' });
    const mail2 = await waitFor(() => smtp.received[1]);
    const token2 = resetToken(mail2);
    const w2 = new Database(srv.db);
    w2.prepare(`UPDATE auth_tokens SET expires_at = datetime('now', '-1 minute') WHERE used_at IS NULL`).run();
    w2.close();
    assert.strictEqual((await client().post('/api/auth/password/reset', { token: token2, password: 'expire-43' })).status, 400, 'lien expiré refusé');
    assert.strictEqual((await client().post('/api/login', { username: 'carla', password: 'nouveau-mdp-43' })).status, 200);
  } finally { await stop(srv); smtp.server.close(); }
});

test('#43 SMTP partagé : actif seulement en production sur la base réelle, arrêt d\'urgence, fichier absent ou incomplet', () => {
  const { createMailer, autoMode } = require('../server/mailer');
  const f = smtpEnvFile(2525);
  assert.strictEqual(autoMode({ NODE_ENV: 'production' }), 'shared');
  assert.strictEqual(autoMode({ NODE_ENV: 'production', DB_FILE: 'dig.sqlite' }), 'shared');
  assert.strictEqual(autoMode({ NODE_ENV: 'production', DB_FILE: 'prodcopy.sqlite' }), 'off', 'copie de prod : jamais d\'envoi');
  assert.strictEqual(autoMode({}), 'off', 'serveur de test : jamais d\'envoi');
  assert.strictEqual(autoMode({ NODE_ENV: 'production', ACCOUNT_MAIL_SHARED_SMTP: '0' }), 'off');
  assert.strictEqual(createMailer({ NODE_ENV: 'production', DB_FILE: 'copie.sqlite', SHARED_SMTP_ENV: f }).enabled, false);
  assert.strictEqual(createMailer({ NODE_ENV: 'production', SHARED_SMTP_ENV: f }).mode, 'shared');
  assert.strictEqual(createMailer({ NODE_ENV: 'production', SHARED_SMTP_ENV: f, SMTP_HOST: 'smtp.dedie.test', MAIL_FROM: 'a@b.test' }).mode, 'smtp', 'SMTP dédié prioritaire');
  assert.strictEqual(createMailer({ MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: f, ACCOUNT_MAIL_SHARED_SMTP: '0' }).enabled, false);
  assert.strictEqual(createMailer({ MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: path.join(dir, 'absent.env') }).enabled, false);
  const partial = path.join(dir, 'partiel.env');
  fs.writeFileSync(partial, 'PLUGADMIN_SMTP_HOST=h\nPLUGADMIN_SMTP_FROM=a@b.test\n');
  assert.strictEqual(createMailer({ MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: partial }).enabled, false);
  const m = createMailer({ MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: f });
  assert.ok(!m.summary.includes('mdp-secret') && !m.summary.includes('envoi@'), 'résumé sans secret');
});

test('#43 plafond journalier : au-delà de MAIL_DAILY_MAX, aucun envoi jusqu\'à la fin de la fenêtre de 24 h', async () => {
  const { withDailyCap } = require('../server/mailer');
  let now = 1_000_000;
  const sent = [];
  const send = withDailyCap(async m => { sent.push(m); }, { MAIL_DAILY_MAX: '2' }, () => now);
  const errLog = console.error; console.error = () => {};
  try {
    await send(1); await send(2);
    await assert.rejects(send(3), e => e.code === 'EQUOTA');
    now += 24 * 3600 * 1000 + 1;
    await send(4);
    assert.deepStrictEqual(sent, [1, 2, 4]);
  } finally { console.error = errLog; }
});
