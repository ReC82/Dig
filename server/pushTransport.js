'use strict';
/**
 * pushTransport.js — envoi Web Push standard (#209), sans dépendance : chiffrement aes128gcm (RFC 8188 / 8291), signature VAPID
 * (RFC 8292), requête HTTPS directe vers le service de notification du navigateur. Aucun service payant ni intermédiaire.
 *
 * Clés VAPID : stables, côté serveur seulement. `DIG_VAPID_PRIVATE_KEY` (base64url, 32 octets) si elle est fournie, sinon un fichier
 * `<base>.push-vapid.json` (mode 600) créé une fois à côté de la base, dans `server/data/` (jamais versionné ni servi). La clé
 * privée n'est jamais journalisée ni renvoyée ; perdre le fichier oblige seulement les joueurs à réactiver leurs appareils.
 *
 * SSRF : l'adresse d'abonnement vient du navigateur. Seuls les services officiels (liste fermée) sont acceptés, en HTTPS, port 443,
 * sans identifiants ; la résolution DNS est contrôlée au moment de la connexion (aucune adresse interne) ; aucune redirection suivie.
 *
 * Envoi réel : seulement en production sur la base réelle (`dig.sqlite`) et jamais sous un exécuteur de tests. Une copie de la
 * base ou un serveur de test n'envoie rien.
 *   DIG_PUSH=0            arrêt complet
 *   PUSH_TRANSPORT        auto (défaut) | off | file (tests, refusé en production)
 *   PUSH_OUTBOX_DIR       dossier des messages en mode file
 *   PUSH_CONTACT          contact VAPID (défaut : adresse publique du jeu)
 */
const crypto = require('crypto');
const dns    = require('dns');
const fs     = require('fs');
const https  = require('https');
const net    = require('net');
const path   = require('path');
const { underTest } = require('./testMailGuard');

const b64u = b => Buffer.from(b).toString('base64url');
const CURVE = 'prime256v1';
const MAX_ENDPOINT = 1024, MAX_PLAIN = 3000, TIMEOUT_MS = 10_000;

// ── Adresse d'abonnement ───────────────────────────────────────────────────────

/** Services de notification des navigateurs (Chrome/Edge/Samsung/Opera, Firefox, Edge ancien, Safari). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^(?:[a-z0-9-]+\.)+notify\.windows\.com$/, /^(?:[a-z0-9-]+\.)*push\.apple\.com$/];

/** Adresse d'abonnement acceptable → URL normalisée, sinon null. */
function checkEndpoint(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_ENDPOINT || /[\s\\]/.test(raw)) return null;
  let u;
  try { u = new URL(raw); } catch (_) { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password || u.hash) return null;
  return PUSH_HOSTS.some(re => re.test(u.hostname)) ? u.href : null;
}

/** Clés du navigateur : point P-256 non compressé (65 octets, réellement sur la courbe) et secret de 16 octets. */
function checkKeys({ p256dh, auth } = {}) {
  if (![p256dh, auth].every(k => typeof k === 'string' && /^[A-Za-z0-9_-]{16,120}={0,2}$/.test(k))) return null;
  const pub = Buffer.from(p256dh, 'base64url'), sec = Buffer.from(auth, 'base64url');
  if (pub.length !== 65 || pub[0] !== 4 || sec.length !== 16) return null;
  try { const e = crypto.createECDH(CURVE); e.generateKeys(); e.computeSecret(pub); } catch (_) { return null; }
  return { p256dh: b64u(pub), auth: b64u(sec) };
}

const _blocked = { 4: new net.BlockList(), 6: new net.BlockList() };   // séparées : une règle ::ffff:0:0/96 bloquerait sinon toute l'IPv4
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) _blocked[4].addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) _blocked[6].addSubnet(a, n, 'ipv6');
/** Adresse IP publique ? */
const isPublicIp = ip => { const f = net.isIP(ip); return !!f && !_blocked[f].check(ip, f === 6 ? 'ipv6' : 'ipv4'); };

/** Résolution DNS contrôlée AU MOMENT de la connexion : l'adresse vérifiée est celle utilisée. */
function safeLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || list.some(a => !isPublicIp(a.address))) return cb(Object.assign(new Error('adresse interne refusée'), { code: 'EPUSHADDR' }));
    return opts?.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

// ── Chiffrement et signature ───────────────────────────────────────────────────

/** Corps chiffré (RFC 8291, un seul enregistrement). `_fixed` : clé éphémère et sel imposés (vecteur de la RFC, tests). */
function encrypt(plain, { p256dh, auth }, _fixed = null) {
  const data = Buffer.from(plain);
  if (data.length > MAX_PLAIN) throw new Error('message trop long');
  const ua = Buffer.from(p256dh, 'base64url'), as = crypto.createECDH(CURVE);
  if (_fixed) as.setPrivateKey(_fixed.privateKey); else as.generateKeys();
  const salt = _fixed?.salt ?? crypto.randomBytes(16), pub = as.getPublicKey();
  const hkdf = (ikm, s, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hkdf(as.computeSecret(ua), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), ua, pub]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const head = Buffer.alloc(21);
  salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = pub.length;
  return Buffer.concat([head, pub, c.update(data), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}

function _keysFrom(privateKey) {
  const d = Buffer.from(String(privateKey), 'base64url');
  if (d.length !== 32) throw new Error('clé VAPID invalide');
  const e = crypto.createECDH(CURVE); e.setPrivateKey(d);
  const pub = e.getPublicKey();
  const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
  return { publicKey: b64u(pub), key };
}

let _vapid = null;
/** Clés du serveur : environnement, sinon fichier privé créé une seule fois (écriture exclusive). */
function vapid(env = process.env) {
  if (_vapid) return _vapid;
  if (env.DIG_VAPID_PRIVATE_KEY) return (_vapid = _keysFrom(env.DIG_VAPID_PRIVATE_KEY.trim()));
  const file = path.resolve(__dirname, 'data', `${env.DB_FILE || 'dig.sqlite'}.push-vapid.json`);
  if (!fs.existsSync(file)) {
    const e = crypto.createECDH(CURVE); e.generateKeys();
    const d = Buffer.alloc(32), k = e.getPrivateKey(); k.copy(d, 32 - k.length);
    try { fs.writeFileSync(file, JSON.stringify({ privateKey: b64u(d), createdAt: new Date().toISOString() }), { mode: 0o600, flag: 'wx' }); }
    catch (err) { if (err.code !== 'EEXIST') throw err; }
  }
  return (_vapid = _keysFrom(JSON.parse(fs.readFileSync(file, 'utf8')).privateKey));
}

/** En-tête d'autorisation VAPID pour un service de notification. */
function authorization(endpoint, { keys = vapid(), subject, nowMs = Date.now() } = {}) {
  const part = o => b64u(JSON.stringify(o));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: subject })}`;
  return `vapid t=${body}.${b64u(crypto.sign('sha256', Buffer.from(body), { key: keys.key, dsaEncoding: 'ieee-p1363' }))}, k=${keys.publicKey}`;
}

// ── Transport ──────────────────────────────────────────────────────────────────

/** Une requête, sans redirection. Rend { status, retryAfter } ; rejette seulement sur une erreur réseau. */
function _post(endpoint, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(endpoint, { method: 'POST', headers: { ...headers, 'Content-Length': body.length }, lookup: safeLookup, timeout: TIMEOUT_MS }, res => {
      res.resume();
      const ra = Number(res.headers['retry-after']);
      resolve({ status: res.statusCode, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null });
    });
    const limit = setTimeout(() => req.destroy(Object.assign(new Error('délai dépassé'), { code: 'ETIMEDOUT' })), TIMEOUT_MS * 2);
    req.on('timeout', () => req.destroy(Object.assign(new Error('délai dépassé'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.on('close', () => clearTimeout(limit));
    req.end(body);
  });
}

function resolveTransport(env = process.env) {
  const off = reason => ({ mode: 'off', available: false, reason, send: async () => { throw new Error(reason); } });
  if (env.DIG_PUSH === '0') return off('désactivé (DIG_PUSH=0)');
  const mode = (env.PUSH_TRANSPORT || 'auto').trim().toLowerCase(), prod = env.NODE_ENV === 'production';
  if (mode === 'file') {
    if (prod || !env.PUSH_OUTBOX_DIR) return off('mode file réservé aux tests');
    let n = 0;
    return { mode, available: true, reason: null, send: async (sub, payload, opts) => {
      fs.mkdirSync(env.PUSH_OUTBOX_DIR, { recursive: true });
      const f = path.join(env.PUSH_OUTBOX_DIR, `${Date.now()}-${process.pid}-${++n}.json`);
      fs.writeFileSync(`${f}.tmp`, JSON.stringify({ endpoint: sub.endpoint, payload, ...opts })); fs.renameSync(`${f}.tmp`, f);
      return { status: 201, retryAfter: null };
    } };
  }
  if (mode !== 'auto') return off(`désactivé (PUSH_TRANSPORT=${mode})`);
  if (!prod || (env.DB_FILE || 'dig.sqlite') !== 'dig.sqlite' || underTest(env)) return off('serveur hors production ou base de test : aucun envoi réel');
  const subject = env.PUSH_CONTACT || require('./mailer').resolvePublicBaseUrl(env);
  return { mode, available: true, reason: null, send: async (sub, payload, { ttl, topic }) => {
    if (!checkEndpoint(sub.endpoint)) return { status: 410, retryAfter: null };   // règle durcie depuis l'abonnement : appareil retiré
    const body = encrypt(JSON.stringify(payload), sub);
    return _post(sub.endpoint, { Authorization: authorization(sub.endpoint, { subject }), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'normal', ...(topic ? { Topic: topic } : {}) }, body);
  } };
}

module.exports = { PUSH_HOSTS, checkEndpoint, checkKeys, isPublicIp, safeLookup, encrypt, vapid, authorization, resolveTransport, _reset: () => { _vapid = null; } };
