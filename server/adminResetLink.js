'use strict';
/**
 * adminResetLink.js — Lien personnel de réinitialisation du mot de passe généré par l'admin (#125).
 *
 * Pour un joueur qui a perdu son mot de passe sans pouvoir passer par l'e-mail (pas d'adresse,
 * adresse inaccessible, SMTP indisponible) : l'admin ouvre la fiche du joueur, confirme avec le
 * pseudo exact et obtient UN lien HTTPS à copier et à envoyer en privé (WhatsApp, Discord…).
 * Complète le mot de passe temporaire (#57) sans que l'admin ne voie ni ne transmette de mot de passe.
 *
 * Sécurité :
 *   - jeton de 32 octets aléatoires (crypto.randomBytes), seul son SHA-256 est stocké ;
 *   - le jeton est placé dans le FRAGMENT de l'URL (`/reinitialiser#…`) : le navigateur ne l'envoie
 *     jamais au serveur ni dans un en-tête Referer, il n'apparaît donc ni dans les journaux nginx
 *     ni dans un outil d'analyse ; la page l'efface de la barre d'adresse dès la lecture ;
 *   - lié à UN compte (user_id) et à UN usage (réinitialisation) : la page n'accepte aucun autre
 *     compte, le pseudo affiché vient du serveur ;
 *   - usage unique atomique (UPDATE … WHERE used_at IS NULL … : une seule requête gagne) ;
 *   - expiration courte (30 min par défaut, 5 à 1440 min) ; un nouveau lien révoque le précédent ;
 *     révocation manuelle possible ; changer de mot de passe par n'importe quel moyen révoque aussi
 *     (db.setUserPassword) ;
 *   - à l'usage : nouveau mot de passe (bcrypt), auth_version + 1 ⇒ toutes les sessions existantes du
 *     compte sont fermées ; PAS de connexion automatique (le joueur se connecte ensuite normalement,
 *     ce qui déclenche la réconciliation habituelle de la sauvegarde locale/serveur) ;
 *   - audit sans secret : user_events (création, révocation, utilisation, refus) avec l'identifiant
 *     du lien, sa durée et l'origine de l'action admin ; jamais le jeton ni le mot de passe.
 * Aucune donnée de jeu n'est lue ni écrite : identifiant, pseudo, sauvegarde, collections, boosts,
 * classement restent intacts.
 */

const crypto = require('crypto');
const db = require('./db');

const TTL_DEFAULT_MIN = 30;
const TTL_MIN_MIN = 5;
const TTL_MAX_MIN = 24 * 60;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 200;
const PATH = '/reinitialiser';

const conn = () => db.getDb();
const newToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');
const isTokenShape = t => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
const isValidNewPassword = p => typeof p === 'string' && p.length >= PASSWORD_MIN && p.length <= PASSWORD_MAX;

class ResetLinkError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

/** Table en ajout seul (idempotent). */
function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS admin_reset_links (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash  TEXT    NOT NULL UNIQUE,
      ttl_minutes INTEGER NOT NULL,
      created_by  TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      expires_at  TEXT    NOT NULL,
      used_at     TEXT,
      revoked_at  TEXT,
      revoked_why TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_admin_reset_links_user ON admin_reset_links (user_id, created_at DESC);
  `);
}

/** Durée demandée → minutes entières bornées ; défaut 30 min. */
function parseTtl(raw) {
  if (raw === undefined || raw === null || raw === '') return TTL_DEFAULT_MIN;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < TTL_MIN_MIN || n > TTL_MAX_MIN) {
    throw new ResetLinkError(400, `Durée de validité : ${TTL_MIN_MIN} à ${TTL_MAX_MIN} minutes.`, 'ttl_invalid');
  }
  return n;
}

const utc = s => (s ? `${String(s).replace(' ', 'T')}Z` : null);

/** Lien encore utilisable du joueur (sans jeton), ou null. */
function activeLink(userId) {
  const row = conn().prepare(
    `SELECT id, ttl_minutes, created_by, created_at, expires_at FROM admin_reset_links
      WHERE user_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')
      ORDER BY id DESC LIMIT 1`).get(userId);
  return row ? { id: row.id, ttlMinutes: row.ttl_minutes, createdBy: row.created_by, createdAt: utc(row.created_at), expiresAt: utc(row.expires_at) } : null;
}

/** Derniers liens du joueur (historique sans jeton) + lien actif. */
function status(userId) {
  const rows = conn().prepare(
    `SELECT id, ttl_minutes, created_by, created_at, expires_at, used_at, revoked_at, revoked_why
       FROM admin_reset_links WHERE user_id = ? ORDER BY id DESC LIMIT 5`).all(userId);
  const now = Date.now();
  return {
    active: activeLink(userId),
    defaultTtlMinutes: TTL_DEFAULT_MIN,
    history: rows.map(r => ({
      id: r.id, ttlMinutes: r.ttl_minutes, createdBy: r.created_by, createdAt: utc(r.created_at), expiresAt: utc(r.expires_at),
      state: r.used_at ? 'used' : r.revoked_at ? 'revoked' : Date.parse(utc(r.expires_at)) <= now ? 'expired' : 'active',
      usedAt: utc(r.used_at), revokedAt: utc(r.revoked_at), revokedWhy: r.revoked_why,
    })),
  };
}

function _revokeAll(userId, why) {
  return conn().prepare(
    `UPDATE admin_reset_links SET revoked_at = datetime('now'), revoked_why = ?
      WHERE user_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`).run(why, userId).changes;
}

/**
 * Crée un lien pour `userId` (confirmation = pseudo exact) ; révoque les liens précédents.
 * @returns {{ url, linkId, username, ttlMinutes, expiresAt, replaced }}  — `url` n'est renvoyée qu'ici, une fois.
 */
function createLink(userId, { confirm, ttlMinutes, actor, baseUrl }) {
  const user = db.getUserById(userId);
  if (!user) throw new ResetLinkError(404, 'Joueur introuvable.', 'not_found');
  if (typeof confirm !== 'string' || confirm.trim().toLowerCase() !== user.username) {
    throw new ResetLinkError(400, 'Confirmation requise : saisir exactement le pseudo du joueur.', 'confirm');
  }
  const ttl = parseTtl(ttlMinutes);
  const base = String(baseUrl || '').replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(base)) throw new ResetLinkError(500, 'Adresse publique du jeu non configurée.', 'base_url');
  if (process.env.NODE_ENV === 'production' && !base.startsWith('https://')) {
    throw new ResetLinkError(500, 'Adresse publique du jeu non HTTPS : lien refusé.', 'base_url');
  }
  const token = newToken();
  const out = db.runTransaction(() => {
    const replaced = _revokeAll(userId, 'replaced');
    const info = conn().prepare(
      `INSERT INTO admin_reset_links (user_id, token_hash, ttl_minutes, created_by, expires_at)
       VALUES (?, ?, ?, ?, datetime('now', ?))`).run(userId, hashToken(token), ttl, actor ? String(actor).slice(0, 80) : null, `+${ttl} minutes`);
    const linkId = Number(info.lastInsertRowid);
    db.logUserEvent(userId, 'admin_reset_link_created', { linkId, ttlMinutes: ttl, replaced, actor: actor ? String(actor).slice(0, 80) : null });
    return { linkId, replaced };
  });
  const row = conn().prepare('SELECT expires_at FROM admin_reset_links WHERE id = ?').get(out.linkId);
  return { url: `${base}${PATH}#${token}`, linkId: out.linkId, username: user.username, ttlMinutes: ttl, expiresAt: utc(row.expires_at), replaced: out.replaced };
}

/** Révocation manuelle par l'admin. */
function revoke(userId, actor) {
  if (!db.getUserById(userId)) throw new ResetLinkError(404, 'Joueur introuvable.', 'not_found');
  const n = db.runTransaction(() => {
    const changes = _revokeAll(userId, 'admin');
    if (changes) db.logUserEvent(userId, 'admin_reset_link_revoked', { count: changes, actor: actor ? String(actor).slice(0, 80) : null });
    return changes;
  });
  return { revoked: n };
}

function _findUsable(token) {
  if (!isTokenShape(token)) return null;
  return conn().prepare(
    `SELECT l.id, l.user_id, l.expires_at, u.username FROM admin_reset_links l JOIN users u ON u.id = l.user_id
      WHERE l.token_hash = ? AND l.used_at IS NULL AND l.revoked_at IS NULL AND l.expires_at > datetime('now')`).get(hashToken(token));
}

/** Page publique : pseudo du compte ciblé (rien d'autre) si le lien est encore valable. */
function check(token) {
  const row = _findUsable(token);
  if (!row) throw new ResetLinkError(400, 'Lien invalide, expiré ou déjà utilisé.', 'invalid');
  return { username: row.username, expiresAt: utc(row.expires_at) };
}

/**
 * Consomme le lien et remplace le mot de passe (hash bcrypt fourni) en UNE transaction :
 * la première requête marque le lien utilisé, toute autre (rejeu, double clic, onglet parallèle)
 * trouve used_at renseigné et échoue. Retourne { userId, username }.
 */
function consume(token, passwordHash) {
  return db.runTransaction(() => {
    const row = _findUsable(token);
    if (!row) return null;
    const claimed = conn().prepare(
      `UPDATE admin_reset_links SET used_at = datetime('now')
        WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`).run(row.id).changes;
    if (claimed !== 1) return null;
    // auth_version + 1 : toutes les sessions fermées ; les autres liens (e-mail, admin) sont annulés
    db.setUserPassword(row.user_id, passwordHash);
    db.logUserEvent(row.user_id, 'admin_reset_link_used', { linkId: row.id });
    return { userId: row.user_id, username: row.username };
  });
}

module.exports = {
  init, createLink, revoke, status, check, consume, activeLink,
  parseTtl, isTokenShape, isValidNewPassword, hashToken, ResetLinkError,
  TTL_DEFAULT_MIN, TTL_MIN_MIN, TTL_MAX_MIN, PASSWORD_MIN, PASSWORD_MAX, PATH,
};
