/**
 * DIG! — Lier son compte DIG! à Discord (OAuth2 « identify ») + 1 fragment de bienvenue (ticket #104).
 *
 * Liaison : OAuth2 Discord « Authorization Code » + PKCE + `state` à usage unique, à l'initiative
 * du joueur DÉJÀ connecté à DIG! (aucune connexion « avec Discord », aucun compte créé ni fusionné).
 * Seul le scope `identify` est demandé : ni e-mail, ni serveurs, ni messages, ni bot. Le jeton
 * d'accès sert une seule fois à lire `GET /users/@me` (identifiant permanent + pseudo), puis il est
 * révoqué et oublié : aucun jeton Discord n'est conservé, ni en base ni en session. La clé de la
 * liaison est l'IDENTIFIANT Discord (snowflake), jamais le pseudo ; le pseudo ne sert qu'à l'affichage
 * et est mis à jour à chaque nouveau passage par Discord (« Actualiser »).
 *
 * Fragment de bienvenue : au plus UN crédit à vie par compte DIG! ET par identifiant Discord
 * (`discord_link_rewards`, UNIQUE user_id, UNIQUE discord_user_id), décidé dans la transaction de
 * liaison puis versé dans la sauvegarde par POST /api/me/discord/collect (même schéma que le
 * parrainage #99 : lecture, crédit, révision et marquage dans UNE transaction, rejeu sans effet).
 * Pas de crédit (sans « brûler » le droit) si : récompenses coupées, montant 0, compte Discord plus
 * récent que `min_account_days` (date lue dans l'identifiant), plafond global sur 24 h atteint.
 * La liaison ne crée ni parrain ni filleul (#99 reste séparé).
 *
 * Variables d'environnement (secrets hors Git, dans /etc/dig/dig.env) :
 *   DISCORD_LINKING_ENABLED  « on » (ou 1/true/link) pour ouvrir ; défaut « off » : statut « bientôt ».
 *   DISCORD_CLIENT_ID        identifiant OAuth2 de l'application (Discord Developer Portal)
 *   DISCORD_CLIENT_SECRET    secret client (jamais affiché ni journalisé)
 *   DISCORD_ORIGINS          origines publiques autorisées pour l'adresse de retour (virgules) ;
 *                            défaut en production : https://dig.lodygames.com et https://dig.lodylands.com
 *   DISCORD_LINK_USERS       noms d'utilisateur DIG! autorisés (virgules) ; vide = tous.
 *   DISCORD_PKCE             « off » pour ne pas envoyer PKCE (secours) ; défaut : PKCE S256.
 *   DISCORD_OAUTH_BASE, DISCORD_API_BASE   tests uniquement (refusés en production) : faux Discord local
 *
 * Interrupteur admin (base, journalisé) : `enabled` (pause immédiate), récompenses, montant, âge
 * minimal du compte Discord, plafond global sur 24 h. Routes :
 *   POST /api/discord/link/start   → { url } vers le consentement Discord (joueur connecté)
 *   GET  /api/discord/callback     retour de Discord → /?discord=<résultat>
 *   POST /api/discord/unlink       { password } retire la liaison (historique et fragment conservés)
 *   (POST /api/me/discord/collect et les routes admin sont déclarées dans index.js)
 */

'use strict';

const crypto = require('crypto');
const bcrypt = require('./passwords');   // hors du fil du jeu (#140)

const db = require('./db');

const AUTHORIZE_URL   = 'https://discord.com/oauth2/authorize';
const API_BASE        = 'https://discord.com/api/v10';
const SCOPE           = 'identify';
const FLOW_TTL_MS     = 10 * 60 * 1000;
const HTTP_TIMEOUT_MS = 10_000;
const DAY_MS          = 86_400_000;
const DISCORD_EPOCH   = 1420070400000n;

// Anti-comptes multiples (même règles que X, #51) : un Discord retiré ne peut pas être lié à un
// AUTRE compte DIG! avant RELINK_OTHER_DAYS ; un compte DIG! ne change pas de Discord avant SWITCH_DAYS.
const RELINK_OTHER_DAYS = 30;
const SWITCH_DAYS       = 7;

const ID_RE = /^[0-9]{15,21}$/;

const DEFAULTS = {
  enabled:          1,   // pause admin (n'ouvre rien si la configuration serveur manque)
  rewards_enabled:  1,
  reward_fragments: 1,   // demande du propriétaire du 05/12 : 1 fragment unique
  min_account_days: 7,   // compte Discord d'au moins 7 jours pour le fragment (anti-comptes jetables)
  daily_cap:        50,  // fragments de bienvenue accordés au plus sur 24 h glissantes (tous joueurs)
};
const LIMITS = {
  reward_fragments: [0, 10],
  min_account_days: [0, 365],
  daily_cap:        [0, 1000],
};
const FIELD_KEYS = {
  enabled: 'enabled', rewardsEnabled: 'rewards_enabled', rewardFragments: 'reward_fragments',
  minAccountDays: 'min_account_days', dailyCap: 'daily_cap',
};

class DiscordError extends Error {
  constructor(status, message, code = null) { super(message); this.status = status; this.code = code; }
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const random = () => b64url(crypto.randomBytes(32));
const sameString = (a, b) => typeof a === 'string' && typeof b === 'string'
  && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const conn = () => db.getDb();
const sqlTime = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const since = (days, now = new Date()) => sqlTime(new Date(now.getTime() - days * DAY_MS));

// ── Schéma (ajout seul, idempotent) ──────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS discord_links (
      user_id          INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      discord_user_id  TEXT    NOT NULL UNIQUE,
      discord_username TEXT    NOT NULL,
      display_name     TEXT,
      account_created_at TEXT,
      linked_at        TEXT    NOT NULL DEFAULT (datetime('now')),
      verified_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      reward_note      TEXT
    );
    -- Historique des liaisons (audit + règles anti-comptes multiples) : jamais purgé ici.
    CREATE TABLE IF NOT EXISTS discord_link_history (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id          INTEGER NOT NULL,
      discord_user_id  TEXT    NOT NULL,
      discord_username TEXT    NOT NULL,
      linked_at        TEXT    NOT NULL,
      unlinked_at      TEXT,
      reason           TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_discord_history_d    ON discord_link_history (discord_user_id, unlinked_at);
    CREATE INDEX IF NOT EXISTS idx_discord_history_user ON discord_link_history (user_id, unlinked_at);
    -- Fragment de bienvenue : une ligne à vie par compte DIG! ET par identifiant Discord.
    CREATE TABLE IF NOT EXISTS discord_link_rewards (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id          INTEGER NOT NULL UNIQUE,
      discord_user_id  TEXT    NOT NULL UNIQUE,
      fragments        INTEGER NOT NULL,
      status           TEXT    NOT NULL DEFAULT 'credited',
      credited_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      delivered_at     TEXT,
      revoked_at       TEXT,
      note             TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_discord_rewards_at ON discord_link_rewards (credited_at);
    -- Journal des tentatives et refus (support, abus) : pas de jeton, pas d'e-mail.
    CREATE TABLE IF NOT EXISTS discord_link_attempts (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id          INTEGER,
      result           TEXT    NOT NULL,
      discord_user_id  TEXT,
      detail           TEXT,
      created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_discord_attempts_at ON discord_link_attempts (created_at);
    CREATE TABLE IF NOT EXISTS discord_link_settings (
      key         TEXT PRIMARY KEY,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS discord_link_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      action      TEXT NOT NULL,
      actor       TEXT,
      details     TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const ins = conn().prepare('INSERT INTO discord_link_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING');
  for (const [k, v] of Object.entries(DEFAULTS)) ins.run(k, String(v));
}

function _audit(action, details = null, actor = null) {
  conn().prepare('INSERT INTO discord_link_audit (action, actor, details) VALUES (?, ?, ?)')
    .run(action, actor ? String(actor).slice(0, 80) : null, details ? JSON.stringify(details) : null);
}

function logAttempt(userId, result, { discordUserId = null, detail = null } = {}) {
  try {
    conn().prepare('INSERT INTO discord_link_attempts (user_id, result, discord_user_id, detail) VALUES (?, ?, ?, ?)')
      .run(userId ?? null, String(result).slice(0, 40), discordUserId, detail ? String(detail).slice(0, 200) : null);
  } catch (err) { console.error('[discord] journal', err.message); }
}

// ── Réglages admin ───────────────────────────────────────────────────────────

function getSettings() {
  const raw = {};
  for (const r of conn().prepare('SELECT key, value FROM discord_link_settings').all()) raw[r.key] = r.value;
  const int = (k) => { const n = parseInt(raw[k] ?? '', 10); return Number.isSafeInteger(n) ? n : DEFAULTS[k]; };
  return {
    enabled:         int('enabled') === 1,
    rewardsEnabled:  int('rewards_enabled') === 1,
    rewardFragments: int('reward_fragments'),
    minAccountDays:  int('min_account_days'),
    dailyCap:        int('daily_cap'),
  };
}

function updateSettings(body = {}, actor = null) {
  const cur = getSettings();
  const next = { ...cur };
  for (const f of ['enabled', 'rewardsEnabled']) {
    if (body[f] === undefined) continue;
    if (typeof body[f] !== 'boolean') throw new DiscordError(400, `${f} : vrai ou faux attendu.`);
    next[f] = body[f];
  }
  for (const f of ['rewardFragments', 'minAccountDays', 'dailyCap']) {
    if (body[f] === undefined) continue;
    const [lo, hi] = LIMITS[FIELD_KEYS[f]];
    if (!Number.isSafeInteger(body[f]) || body[f] < lo || body[f] > hi) throw new DiscordError(400, `${f} : entier entre ${lo} et ${hi}.`);
    next[f] = body[f];
  }
  return db.runTransaction(() => {
    const up = conn().prepare(`INSERT INTO discord_link_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`);
    const changed = {};
    for (const [f, key] of Object.entries(FIELD_KEYS)) {
      if (next[f] === cur[f]) continue;
      up.run(key, String(typeof next[f] === 'boolean' ? (next[f] ? 1 : 0) : next[f]));
      changed[f] = { from: cur[f], to: next[f] };
    }
    if (Object.keys(changed).length) _audit('settings', changed, actor);
    return getSettings();
  });
}

// ── Configuration serveur ────────────────────────────────────────────────────

function resolveDiscordConfig(env = process.env, { publicBaseUrl } = {}) {
  const raw = String(env.DISCORD_LINKING_ENABLED || 'off').trim().toLowerCase();
  const off = (reason, missing = null) => {
    if (missing) console.warn(`[discord] liaison Discord désactivée : ${missing}`);
    return { enabled: false, reason };
  };
  if (['', 'off', '0', 'false', 'no'].includes(raw)) return off('off');
  if (!['on', '1', 'true', 'yes', 'link'].includes(raw)) return off('invalid', `DISCORD_LINKING_ENABLED=${raw} inconnu (valeurs : off, on)`);

  const prod = env.NODE_ENV === 'production';
  const testOauth = (env.DISCORD_OAUTH_BASE || '').trim().replace(/\/+$/, '');
  const testApi   = (env.DISCORD_API_BASE || '').trim().replace(/\/+$/, '');
  if ((testOauth || testApi) && prod) return off('invalid', 'DISCORD_OAUTH_BASE / DISCORD_API_BASE sont réservés aux tests');

  const clientId     = (env.DISCORD_CLIENT_ID || '').trim();
  const clientSecret = (env.DISCORD_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) return off('incomplete', 'DISCORD_CLIENT_ID ou DISCORD_CLIENT_SECRET manquant');
  if (!ID_RE.test(clientId)) return off('invalid', 'DISCORD_CLIENT_ID invalide (identifiant numérique attendu)');

  const originsRaw = (env.DISCORD_ORIGINS || '').trim();
  const origins = new Set(
    (originsRaw ? originsRaw.split(',') : (prod ? ['https://dig.lodygames.com', 'https://dig.lodylands.com'] : []))
      .concat(publicBaseUrl ? [publicBaseUrl] : [])
      .map(o => o.trim().replace(/\/+$/, ''))
      .filter(o => /^https?:\/\/[a-z0-9.:-]+$/i.test(o))
      .filter(o => !prod || o.startsWith('https://'))
  );
  const users = new Set((env.DISCORD_LINK_USERS || '').split(',').map(u => u.trim().toLowerCase()).filter(Boolean));

  return {
    enabled: true,
    reason: null,
    clientId,
    clientSecret,
    pkce: String(env.DISCORD_PKCE || 'on').trim().toLowerCase() !== 'off',
    authorizeUrl: testOauth ? `${testOauth}/oauth2/authorize` : AUTHORIZE_URL,
    apiBase:      testApi || API_BASE,
    origins,
    users,
  };
}

// ── Client OAuth2 Discord minimal ────────────────────────────────────────────

function createDiscordClient(cfg, { fetchImpl = globalThis.fetch } = {}) {
  async function call(pathname, opts = {}) {
    const res = await fetchImpl(`${cfg.apiBase}${pathname}`, {
      ...opts, redirect: 'error', signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: { Accept: 'application/json', 'User-Agent': 'DigGame (https://dig.lodygames.com, 1.0)', ...(opts.headers || {}) },
    });
    let body = null;
    try { body = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error(`${pathname} → HTTP ${res.status}${body?.error ? ` (${String(body.error).slice(0, 40)})` : ''}`);
    return body;
  }
  const form = (fields) => ({
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    new URLSearchParams({ ...fields, client_id: cfg.clientId, client_secret: cfg.clientSecret }).toString(),
  });

  function authorizationUrl({ redirectUri, state, verifier }) {
    const url = new URL(cfg.authorizeUrl);
    const params = { response_type: 'code', client_id: cfg.clientId, redirect_uri: redirectUri, scope: SCOPE, state };
    if (cfg.pkce) {
      params.code_challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      params.code_challenge_method = 'S256';
    }
    url.search = new URLSearchParams(params).toString();
    return url.toString();
  }

  /** Échange le code, lit /users/@me, révoque le jeton (au mieux) : renvoie le profil, jamais le jeton. */
  async function fetchIdentity({ code, redirectUri, verifier }) {
    const tokens = await call('/oauth2/token', form({
      grant_type: 'authorization_code', code, redirect_uri: redirectUri, ...(cfg.pkce ? { code_verifier: verifier } : {}),
    }));
    const token = tokens?.access_token;
    if (typeof token !== 'string' || !token || token.length > 4096) throw new Error('jeton d\'accès absent');
    try {
      const me = await call('/users/@me', { headers: { Authorization: `Bearer ${token}` } });
      return profileFromUser(me);
    } finally {
      call('/oauth2/token/revoke', form({ token, token_type_hint: 'access_token' }))
        .catch(err => console.warn('[discord] révocation du jeton :', err.message));
    }
  }

  return { authorizationUrl, fetchIdentity };
}

/** Texte affichable : sans caractères de contrôle ni de mise en forme bidirectionnelle, borné. */
function cleanName(v, max = 32) {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').replace(/\s+/g, ' ').trim();
  return s ? Array.from(s).slice(0, max).join('') : null;
}

/** Date de création du compte Discord, lue dans l'identifiant (snowflake). */
function snowflakeDate(id) {
  try {
    const ms = Number((BigInt(id) >> 22n) + DISCORD_EPOCH);
    return Number.isFinite(ms) && ms > 1420070400000 ? new Date(ms) : null;
  } catch (_) { return null; }
}

/** Profil Discord minimal (identifiant, pseudo, nom affiché) ; erreur si la réponse n'est pas plausible. */
function profileFromUser(u) {
  const id = String(u?.id ?? '');
  const username = cleanName(u?.username, 40);
  if (!ID_RE.test(id) || !username) throw new Error('profil Discord invalide');
  const created = snowflakeDate(id);
  return {
    discordUserId: id,
    username,
    displayName: cleanName(u?.global_name) || null,
    createdAt: created ? created.toISOString() : null,
  };
}

// ── Données ──────────────────────────────────────────────────────────────────

function getLink(userId) {
  return conn().prepare(`SELECT user_id, discord_user_id, discord_username, display_name, account_created_at,
      linked_at, verified_at, reward_note FROM discord_links WHERE user_id = ?`).get(userId);
}

function getReward(userId) {
  return conn().prepare('SELECT * FROM discord_link_rewards WHERE user_id = ?').get(userId);
}

/** Décide le fragment de bienvenue (dans la transaction de liaison). Renvoie { fragments, note }. */
function _decideReward(userId, profile, now) {
  const c = conn();
  if (c.prepare('SELECT 1 FROM discord_link_rewards WHERE user_id = ?').get(userId)) return { fragments: 0, note: 'already_rewarded' };
  if (c.prepare('SELECT 1 FROM discord_link_rewards WHERE discord_user_id = ?').get(profile.discordUserId)) return { fragments: 0, note: 'discord_already_rewarded' };
  const s = getSettings();
  if (!s.rewardsEnabled || s.rewardFragments <= 0) return { fragments: 0, note: 'rewards_off' };
  const created = profile.createdAt ? Date.parse(profile.createdAt) : NaN;
  if (s.minAccountDays > 0 && (!Number.isFinite(created) || now.getTime() - created < s.minAccountDays * DAY_MS)) {
    return { fragments: 0, note: 'account_too_new' };
  }
  const last24 = c.prepare('SELECT COUNT(*) AS n FROM discord_link_rewards WHERE credited_at > ?').get(since(1, now)).n;
  if (last24 >= s.dailyCap) return { fragments: 0, note: 'daily_cap' };
  c.prepare(`INSERT INTO discord_link_rewards (user_id, discord_user_id, fragments, status, credited_at)
      VALUES (?, ?, ?, 'credited', ?)`).run(userId, profile.discordUserId, s.rewardFragments, sqlTime(now));
  _audit('reward_credited', { userId, fragments: s.rewardFragments });
  return { fragments: s.rewardFragments, note: 'credited' };
}

/**
 * Lie un compte Discord prouvé à un compte DIG! (transaction). Résultat : 'linked' | 'refreshed' |
 * 'taken' | 'already' | 'cooldown' | 'switch'. Aucune donnée de progression n'est touchée ici.
 */
function linkAccount(userId, profile, now = new Date()) {
  const c = conn();
  return db.runTransaction(() => {
    const owner = c.prepare('SELECT user_id FROM discord_links WHERE discord_user_id = ?').get(profile.discordUserId);
    const mine  = getLink(userId);
    let result;
    if (owner) result = owner.user_id === userId ? 'refreshed' : 'taken';
    else if (mine) result = 'already';
    else if (c.prepare('SELECT 1 FROM discord_link_history WHERE discord_user_id = ? AND user_id <> ? AND unlinked_at >= ? LIMIT 1')
      .get(profile.discordUserId, userId, since(RELINK_OTHER_DAYS, now))) result = 'cooldown';
    else if (c.prepare('SELECT 1 FROM discord_link_history WHERE user_id = ? AND discord_user_id <> ? AND unlinked_at >= ? LIMIT 1')
      .get(userId, profile.discordUserId, since(SWITCH_DAYS, now))) result = 'switch';
    else result = 'new';

    if (result === 'refreshed') {   // même compte Discord : pseudo mis à jour, jamais de nouveau fragment
      c.prepare(`UPDATE discord_links SET discord_username = ?, display_name = ?, verified_at = ? WHERE user_id = ?`)
        .run(profile.username, profile.displayName, sqlTime(now), userId);
      logAttempt(userId, 'refreshed', { discordUserId: profile.discordUserId });
      return { result };
    }
    if (result !== 'new') {
      logAttempt(userId, result, { discordUserId: profile.discordUserId });
      db.logUserEvent(userId, 'discord_link_refused', { reason: result });
      return { result };
    }
    const reward = _decideReward(userId, profile, now);
    c.prepare(`INSERT INTO discord_links (user_id, discord_user_id, discord_username, display_name, account_created_at, linked_at, verified_at, reward_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, profile.discordUserId, profile.username, profile.displayName, profile.createdAt, sqlTime(now), sqlTime(now), reward.note);
    c.prepare('INSERT INTO discord_link_history (user_id, discord_user_id, discord_username, linked_at) VALUES (?, ?, ?, ?)')
      .run(userId, profile.discordUserId, profile.username, sqlTime(now));
    logAttempt(userId, 'linked', { discordUserId: profile.discordUserId, detail: `reward:${reward.note}` });
    db.logUserEvent(userId, 'discord_linked', { reward: reward.note, fragments: reward.fragments });
    return { result: 'linked', reward };
  });
}

/** Retire la liaison (le fragment déjà obtenu et l'historique sont conservés). */
function unlinkAccount(userId, reason = 'user', actor = null) {
  const c = conn();
  return db.runTransaction(() => {
    const link = getLink(userId);
    if (!link) return false;
    c.prepare('DELETE FROM discord_links WHERE user_id = ?').run(userId);
    c.prepare(`UPDATE discord_link_history SET unlinked_at = datetime('now'), reason = ? WHERE user_id = ? AND discord_user_id = ? AND unlinked_at IS NULL`)
      .run(reason, userId, link.discord_user_id);
    logAttempt(userId, reason === 'admin' ? 'admin_unlinked' : 'unlinked', { discordUserId: link.discord_user_id });
    db.logUserEvent(userId, 'discord_unlinked', { reason });
    if (reason === 'admin') {
      // Abus : un fragment pas encore versé est annulé ; un fragment déjà versé n'est pas retiré.
      const r = c.prepare(`UPDATE discord_link_rewards SET status = 'revoked', revoked_at = datetime('now'), note = 'admin'
          WHERE user_id = ? AND status = 'credited' AND delivered_at IS NULL`).run(userId);
      _audit('admin_unlink', { userId, pendingRewardCancelled: r.changes > 0 }, actor);
    }
    return true;
  });
}

function pendingDelivery(userId) {
  return conn().prepare(`SELECT COALESCE(SUM(fragments), 0) AS n FROM discord_link_rewards
      WHERE user_id = ? AND status = 'credited' AND delivered_at IS NULL AND fragments > 0`).get(userId).n;
}

/**
 * Verse le fragment en attente dans la sauvegarde `data` (objet modifié sur place). À appeler DANS
 * la transaction qui écrit la sauvegarde. Renvoie le nombre de fragments versés.
 */
function deliverInto(userId, data, now = new Date()) {
  const row = conn().prepare(`SELECT id, fragments FROM discord_link_rewards
      WHERE user_id = ? AND status = 'credited' AND delivered_at IS NULL AND fragments > 0`).get(userId);
  if (!row) return { fragments: 0 };
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + row.fragments;
  if (!conn().prepare('UPDATE discord_link_rewards SET delivered_at = ? WHERE id = ? AND delivered_at IS NULL').run(sqlTime(now), row.id).changes) {
    throw new Error('Versement Discord concurrent.');
  }
  _audit('delivered', { userId, fragments: row.fragments });
  return { fragments: row.fragments };
}

// ── Vues ─────────────────────────────────────────────────────────────────────

function adminSummary(cfg = { enabled: false, reason: 'off' }) {
  const c = conn();
  const totals = c.prepare(`SELECT
      (SELECT COUNT(*) FROM discord_links) AS linked,
      (SELECT COUNT(*) FROM discord_link_history) AS everLinked,
      (SELECT COUNT(*) FROM discord_link_rewards WHERE status <> 'revoked') AS rewarded,
      (SELECT COALESCE(SUM(fragments), 0) FROM discord_link_rewards WHERE status <> 'revoked') AS fragments,
      (SELECT COALESCE(SUM(fragments), 0) FROM discord_link_rewards WHERE delivered_at IS NOT NULL) AS delivered,
      (SELECT COUNT(*) FROM discord_link_rewards WHERE credited_at > ?) AS rewarded24h,
      (SELECT COUNT(*) FROM discord_link_attempts WHERE result NOT IN ('linked','refreshed','unlinked') AND created_at > ?) AS refused7d`)
    .get(since(1), since(7));
  const links = c.prepare(`SELECT l.user_id AS userId, u.username, l.discord_user_id AS discordUserId, l.discord_username AS discordUsername,
      l.display_name AS displayName, l.account_created_at AS discordCreatedAt, l.linked_at AS linkedAt, l.verified_at AS verifiedAt,
      l.reward_note AS rewardNote, r.fragments, r.status AS rewardStatus, r.delivered_at AS deliveredAt
    FROM discord_links l JOIN users u ON u.id = l.user_id LEFT JOIN discord_link_rewards r ON r.user_id = l.user_id
    ORDER BY l.linked_at DESC LIMIT 100`).all();
  const attempts = c.prepare(`SELECT a.id, a.user_id AS userId, u.username, a.result, a.discord_user_id AS discordUserId, a.detail, a.created_at AS createdAt
    FROM discord_link_attempts a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100`).all();
  const audit = c.prepare('SELECT action, actor, details, created_at AS createdAt FROM discord_link_audit ORDER BY id DESC LIMIT 50').all()
    .map(a => ({ ...a, details: a.details ? JSON.parse(a.details) : null }));
  return {
    config: {
      configured: !!cfg.enabled,
      reason: cfg.enabled ? null : (cfg.reason || 'off'),
      origins: cfg.enabled ? [...cfg.origins] : [],
      callbacks: cfg.enabled ? [...cfg.origins].map(o => `${o}/api/discord/callback`) : [],
      restrictedTo: cfg.enabled ? cfg.users.size : 0,
      pkce: cfg.enabled ? cfg.pkce : null,
    },
    settings: getSettings(),
    totals,
    links,
    attempts,
    audit,
  };
}

// ── Routes ───────────────────────────────────────────────────────────────────

function registerDiscordRoutes(app, { limit, config, client: injected }) {
  const cfg    = config;
  const client = cfg.enabled ? (injected || createDiscordClient(cfg)) : null;
  const allowed  = (user) => !cfg.users?.size || cfg.users.has(String(user?.username || '').toLowerCase());
  const notFound = (res) => res.status(404).json({ error: 'Route API introuvable.' });
  const done = (req, res, result) => req.session.save(() => res.redirect(302, `/?discord=${result}`));

  /** État de disponibilité pour un compte (null = utilisable). */
  function unavailable(user) {
    if (!cfg.enabled) return 'soon';
    if (!getSettings().enabled) return 'paused';
    if (user && !allowed(user)) return 'soon';
    return null;
  }

  /** Statut Discord pour /api/me : toujours présent, sans identifiant Discord ni e-mail. */
  function describe(user) {
    if (!user) return { available: false, reason: 'login' };
    const reason = unavailable(user);
    const link = getLink(user.id);
    const reward = getReward(user.id);
    const s = getSettings();
    return {
      available: !reason,
      reason,
      linked: link ? {
        name: link.display_name || link.discord_username,
        username: link.discord_username,
        linkedAt: link.linked_at,
        verifiedAt: link.verified_at,
        rewardNote: link.reward_note,
      } : null,
      rule: { rewardsEnabled: s.rewardsEnabled && s.rewardFragments > 0, fragments: s.rewardFragments, minAccountDays: s.minAccountDays },
      bonus: reward ? { fragments: reward.fragments, creditedAt: reward.credited_at, delivered: !!reward.delivered_at, status: reward.status } : null,
      pendingFragments: pendingDelivery(user.id),
    };
  }

  app.post('/api/discord/link/start', limit.social, (req, res) => {
    if (!cfg.enabled) return notFound(res);
    try {
      if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'login' });
      const user = db.getUserAuth(req.session.userId);
      if (!user) return res.status(401).json({ error: 'Non connecté.', code: 'login' });
      const why = unavailable(user);
      if (why) {
        logAttempt(user.id, `start_${why}`);
        return res.status(403).json({ error: 'Liaison Discord indisponible pour le moment.', code: why });
      }
      const origin = `${req.protocol}://${req.get('host')}`;
      if (!cfg.origins.has(origin)) {
        logAttempt(user.id, 'bad_origin', { detail: origin.slice(0, 120) });
        return res.status(400).json({ error: 'Adresse du site non autorisée pour Discord.', code: 'origin' });
      }
      const flow = { state: random(), verifier: random(), userId: user.id, redirectUri: `${origin}/api/discord/callback`, exp: Date.now() + FLOW_TTL_MS };
      req.session.discordFlow = flow;
      req.session.save(() => res.json({ ok: true, url: client.authorizationUrl(flow) }));
    } catch (err) {
      console.error('[POST /api/discord/link/start]', err);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  });

  app.get('/api/discord/callback', limit.social, async (req, res) => {
    if (!cfg.enabled) return notFound(res);
    const flow = req.session.discordFlow;
    delete req.session.discordFlow;                 // usage unique, même en cas d'échec
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const uid = req.session.userId || null;
    if (!flow || flow.exp < Date.now()) { logAttempt(uid, 'expired'); return done(req, res, 'expired'); }
    if (!sameString(state, flow.state)) { logAttempt(uid, 'bad_state'); return done(req, res, 'error'); }
    if (req.query.error) {
      const cancelled = req.query.error === 'access_denied';
      logAttempt(uid, cancelled ? 'cancelled' : 'provider_error', { detail: String(req.query.error).slice(0, 40) });
      return done(req, res, cancelled ? 'cancelled' : 'error');
    }
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!code || code.length > 2048) { logAttempt(uid, 'bad_code'); return done(req, res, 'error'); }
    // Toujours le même compte connecté qu'au départ.
    const user = req.session.userId === flow.userId && db.getUserAuth(flow.userId);
    if (!user) { logAttempt(uid, 'session_changed'); return done(req, res, 'expired'); }
    const why = unavailable(user);
    if (why) { logAttempt(user.id, `callback_${why}`); return done(req, res, 'unavailable'); }

    let profile;
    try {
      profile = await client.fetchIdentity({ code, redirectUri: flow.redirectUri, verifier: flow.verifier });
    } catch (err) {
      console.warn('[discord] retour refusé :', err.message);
      logAttempt(user.id, 'exchange_failed', { detail: err.message });
      return done(req, res, 'error');
    }
    try {
      done(req, res, linkAccount(user.id, profile).result);
    } catch (err) {
      console.error('[discord] liaison', err);
      logAttempt(user.id, 'error');
      done(req, res, 'error');
    }
  });

  // Retrait : toujours possible (même en pause ou sans configuration), avec le mot de passe DIG!.
  app.post('/api/discord/unlink', limit.login, async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    try {
      const user = db.getUserAuth(req.session.userId);
      if (!user) return res.status(401).json({ error: 'Non connecté.' });
      const password = req.body?.password;
      if (typeof password !== 'string' || !password || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(403).json({ error: 'Mot de passe incorrect.', code: 'password' });
      }
      if (!unlinkAccount(user.id)) return res.status(404).json({ error: 'Aucun compte Discord lié.', code: 'none' });
      res.json({ ok: true });
    } catch (err) {
      console.error('[POST /api/discord/unlink]', err);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  });

  return { describe };
}

module.exports = {
  init, resolveDiscordConfig, createDiscordClient, registerDiscordRoutes, profileFromUser, snowflakeDate, cleanName,
  getSettings, updateSettings, getLink, getReward, linkAccount, unlinkAccount, pendingDelivery, deliverInto,
  adminSummary, logAttempt, DiscordError, DEFAULTS, RELINK_OTHER_DAYS, SWITCH_DAYS, SCOPE,
};
