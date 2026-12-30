/**
 * server/referral.js — Parrainage bêta (#99) : lien personnel, inscriptions rattachées au parrain,
 * +1 fragment par filleul actif (décision du propriétaire du 05/12/2026).
 *
 * Règles :
 *   - chaque compte inscrit possède un lien stable `https://<domaine>/?ref=<code>` ; le code est
 *     aléatoire (crypto, 10 caractères sans ambiguïté), sans lien avec l'ID, le pseudo, l'e-mail ou la
 *     session. Il est créé à la première consultation et peut être révoqué par l'admin ;
 *   - l'attribution n'a lieu QUE dans la transaction de création d'un NOUVEAU compte
 *     (POST /api/register) : jamais sur un clic, une visite, une connexion ou un compte existant.
 *     Une seule attribution par compte (UNIQUE referee_id), jamais réécrite. Un code invalide, révoqué
 *     ou un programme désactivé n'empêche pas l'inscription : il n'y a simplement pas d'attribution ;
 *   - autoparrainage refusé : la session qui crée le compte ne peut pas être celle du parrain ; un
 *     nouveau compte ne peut pas parrainer un compte plus ancien (donc pas de cycle) ;
 *   - récompense : +N fragments (1 par défaut) au parrain quand le filleul a miné un minimum de blocs
 *     MANUELS VALIDÉS par le serveur (10 par défaut, `season_rankings.effective_manual_blocks`) ;
 *     au plus `weekly_cap` filleuls récompensés par parrain sur 7 jours glissants (5 par défaut). Au-delà,
 *     le parrainage reste compté mais marqué « plafond atteint » (aucun crédit différé promis) ;
 *   - crédit dans un journal (`referrals.status = 'credited'`), puis versé dans la sauvegarde du
 *     parrain par POST /api/me/referral/collect (même schéma que l'ouverture de coffre : lecture,
 *     crédit, révision et marquage dans UNE transaction) : rejeu sans double crédit ;
 *   - mode d'inscription `invite` (#57) : le lien de parrainage ne remplace PAS un code d'invitation,
 *     sauf si l'admin fixe un quota `invite_quota` > 0 (inscriptions par parrain sur 7 jours) ;
 *   - interrupteurs admin journalisés : programme (liens + attribution) et récompenses, séparés.
 * Aucune donnée privée du filleul n'est exposée au parrain : compteurs agrégés seulement.
 */

'use strict';

const crypto = require('crypto');
const db     = require('./db');

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE_LEN = 10;
const CODE_RE = /^[a-z2-9]{10}$/;
const DAY_MS = 86400000;

const DEFAULTS = {
  enabled:           1,   // liens actifs + attribution à l'inscription
  rewards_enabled:   1,   // décision du 05/12 : +1 fragment par filleul actif
  reward_fragments:  1,
  activation_blocks: 10,  // blocs manuels validés par le serveur avant le crédit
  weekly_cap:        5,   // filleuls récompensés par parrain sur 7 jours glissants (proposition prudente)
  invite_quota:      0,   // mode `invite` : inscriptions par lien de parrainage / parrain / 7 jours (0 = code exigé)
};
const LIMITS = {
  reward_fragments:  [0, 10],
  activation_blocks: [1, 10000],
  weekly_cap:        [0, 100],
  invite_quota:      [0, 50],
};

class ReferralError extends Error {
  constructor(status, message, code = null) { super(message); this.status = status; this.code = code; }
}

const conn = () => db.getDb();
const sqlTime = d => d.toISOString().slice(0, 19).replace('T', ' ');

/** Tables en ajout seul. Idempotent. */
function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS referral_codes (
      code        TEXT PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at  TEXT,
      revoked_by  TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_referral_codes_user ON referral_codes(user_id);
    CREATE TABLE IF NOT EXISTS referrals (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      referee_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      referrer_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code          TEXT NOT NULL,
      via_invite_quota INTEGER NOT NULL DEFAULT 0,
      status        TEXT NOT NULL DEFAULT 'registered',
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      activated_at  TEXT,
      rewarded_at   TEXT,
      fragments     INTEGER NOT NULL DEFAULT 0,
      delivered_at  TEXT,
      revoked_at    TEXT,
      note          TEXT,
      CHECK (referee_id <> referrer_id)
    );
    CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id, created_at);
    CREATE TABLE IF NOT EXISTS referral_blocks (
      user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      reason      TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS referral_settings (
      key         TEXT PRIMARY KEY,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS referral_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      action      TEXT NOT NULL,
      actor       TEXT,
      details     TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const ins = conn().prepare('INSERT INTO referral_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING');
  for (const [k, v] of Object.entries(DEFAULTS)) ins.run(k, String(v));
}

function _audit(action, details = null, actor = null) {
  conn().prepare('INSERT INTO referral_audit (action, actor, details) VALUES (?, ?, ?)')
    .run(action, actor ? String(actor).slice(0, 80) : null, details ? JSON.stringify(details) : null);
}

// ── Réglages ──────────────────────────────────────────────────────────────────

function getSettings() {
  const raw = {};
  for (const r of conn().prepare('SELECT key, value FROM referral_settings').all()) raw[r.key] = r.value;
  const int = (k) => {
    const n = parseInt(raw[k] ?? '', 10);
    return Number.isSafeInteger(n) ? n : DEFAULTS[k];
  };
  return {
    enabled:          int('enabled') === 1,
    rewardsEnabled:   int('rewards_enabled') === 1,
    rewardFragments:  int('reward_fragments'),
    activationBlocks: int('activation_blocks'),
    weeklyCap:        int('weekly_cap'),
    inviteQuota:      int('invite_quota'),
  };
}

const FIELD_KEYS = {
  enabled: 'enabled', rewardsEnabled: 'rewards_enabled', rewardFragments: 'reward_fragments',
  activationBlocks: 'activation_blocks', weeklyCap: 'weekly_cap', inviteQuota: 'invite_quota',
};

/** Mise à jour partielle et journalisée (admin). */
function updateSettings(body = {}, actor = null) {
  const cur = getSettings();
  const next = { ...cur };
  for (const f of ['enabled', 'rewardsEnabled']) {
    if (body[f] !== undefined) {
      if (typeof body[f] !== 'boolean') throw new ReferralError(400, `${f} : vrai ou faux attendu.`);
      next[f] = body[f];
    }
  }
  for (const f of ['rewardFragments', 'activationBlocks', 'weeklyCap', 'inviteQuota']) {
    if (body[f] === undefined) continue;
    const [lo, hi] = LIMITS[FIELD_KEYS[f]];
    if (!Number.isSafeInteger(body[f]) || body[f] < lo || body[f] > hi) throw new ReferralError(400, `${f} : entier entre ${lo} et ${hi}.`);
    next[f] = body[f];
  }
  return db.runTransaction(() => {
    const up = conn().prepare(`INSERT INTO referral_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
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

// ── Codes ─────────────────────────────────────────────────────────────────────

function normalizeCode(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim().toLowerCase();
  return CODE_RE.test(s) ? s : '';
}

function _newCode() {
  // Rejet des octets ≥ 248 : distribution uniforme sur les 31 caractères.
  let out = '';
  while (out.length < CODE_LEN) {
    for (const b of crypto.randomBytes(16)) {
      if (b < 248 && out.length < CODE_LEN) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return out;
}

function _isBlocked(userId) {
  return !!conn().prepare('SELECT 1 FROM referral_blocks WHERE user_id = ?').get(userId);
}

function _activeCodeOf(userId) {
  return conn().prepare('SELECT code FROM referral_codes WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .get(userId)?.code ?? null;
}

/** Code actif du joueur, créé à la première demande (null si parrainage bloqué pour ce compte). */
function codeFor(userId) {
  if (_isBlocked(userId)) return null;
  const have = _activeCodeOf(userId);
  if (have) return have;
  return db.runTransaction(() => {
    const again = _activeCodeOf(userId);
    if (again) return again;
    for (let i = 0; i < 5; i++) {
      const code = _newCode();
      const info = conn().prepare('INSERT INTO referral_codes (code, user_id) VALUES (?, ?) ON CONFLICT(code) DO NOTHING').run(code, userId);
      if (info.changes) return code;
    }
    throw new Error('Impossible de créer un code de parrainage unique.');
  });
}

/** Ligne du code s'il est utilisable (programme actif, code non révoqué, parrain non bloqué), sinon null. */
function _usableCode(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code || !getSettings().enabled) return null;
  const row = conn().prepare(`SELECT c.code, c.user_id FROM referral_codes c JOIN users u ON u.id = c.user_id
      WHERE c.code = ? AND c.revoked_at IS NULL AND ${db.NOT_QA('c.user_id')}`).get(code);
  if (!row || _isBlocked(row.user_id)) return null;
  return row;
}

/** État public d'un lien (aucune information sur le parrain). */
function linkStatus(rawCode) {
  return { valid: !!_usableCode(rawCode), enabled: getSettings().enabled };
}

// ── Inscription ───────────────────────────────────────────────────────────────

function _since(days, now) { return sqlTime(new Date(now.getTime() - days * DAY_MS)); }

/**
 * Mode `invite` : le lien de parrainage ouvre-t-il l'inscription (quota admin > 0, non épuisé) ?
 * Lecture seule ; relue dans la transaction par attach().
 */
function opensInviteMode(rawCode, now = new Date()) {
  const s = getSettings();
  if (s.inviteQuota <= 0) return false;
  const row = _usableCode(rawCode);
  if (!row) return false;
  const used = conn().prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ? AND via_invite_quota = 1 AND created_at > ?')
    .get(row.user_id, _since(7, now)).n;
  return used < s.inviteQuota;
}

/**
 * Rattache le compte qui VIENT d'être créé au parrain du code. Appelé DANS la transaction
 * d'inscription. Ne lève que si `required` (inscription ouverte grâce au quota du mode invite) :
 * l'inscription est alors annulée. Sinon renvoie { attached, reason }.
 */
function attach(newUserId, rawCode, { sessionUserId = null, viaInviteQuota = false, now = new Date() } = {}) {
  const fail = reason => {
    if (viaInviteQuota) throw new ReferralError(403, 'Lien de parrainage invalide ou quota atteint.', 'referral_invalid');
    return { attached: false, reason };
  };
  if (!rawCode) return fail('no_code');
  const row = _usableCode(rawCode);
  if (!row) return fail('invalid');
  if (row.user_id === newUserId || (sessionUserId && sessionUserId === row.user_id)) {
    _audit('self_referral_refused', { referrerId: row.user_id, refereeId: newUserId });
    return fail('self');
  }
  // Le filleul doit être plus récent que le parrain (jamais de cycle A → B → A).
  if (newUserId < row.user_id) return fail('older');
  if (viaInviteQuota && !opensInviteMode(row.code, now)) return fail('quota');
  conn().prepare(`INSERT INTO referrals (referee_id, referrer_id, code, via_invite_quota, created_at) VALUES (?, ?, ?, ?, ?)`)
    .run(newUserId, row.user_id, row.code, viaInviteQuota ? 1 : 0, sqlTime(now));
  return { attached: true };
}

// ── Activation et crédit ──────────────────────────────────────────────────────

function _validatedManualBlocks(userId) {
  return conn().prepare('SELECT COALESCE(SUM(effective_manual_blocks), 0) AS n FROM season_rankings WHERE user_id = ?').get(userId).n;
}

/**
 * Après chaque sauvegarde du filleul : si son parrainage attend l'activation et qu'il a miné assez
 * de blocs manuels validés, décide le crédit du parrain (une seule fois, transaction).
 * @returns {null|{status, fragments}}
 */
function onSave(refereeId, now = new Date()) {
  const pending = conn().prepare("SELECT id FROM referrals WHERE referee_id = ? AND status = 'registered'").get(refereeId);
  if (!pending) return null;
  const s = getSettings();
  if (_validatedManualBlocks(refereeId) < s.activationBlocks) return null;
  return db.runTransaction(() => {
    const r = conn().prepare("SELECT * FROM referrals WHERE id = ? AND status = 'registered'").get(pending.id);
    if (!r) return null;
    const nowSql = sqlTime(now);
    let status, fragments = 0;
    if (!s.enabled || !s.rewardsEnabled || s.rewardFragments <= 0) status = 'rewards_off';
    else if (_isBlocked(r.referrer_id)) status = 'blocked';
    else {
      const recent = conn().prepare("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ? AND fragments > 0 AND rewarded_at > ?")
        .get(r.referrer_id, _since(7, now)).n;
      if (recent >= s.weeklyCap) status = 'capped';
      else { status = 'credited'; fragments = s.rewardFragments; }
    }
    conn().prepare('UPDATE referrals SET status = ?, activated_at = ?, rewarded_at = ?, fragments = ? WHERE id = ?')
      .run(status, nowSql, fragments ? nowSql : null, fragments, r.id);
    _audit('activated', { referralId: r.id, status, fragments });
    return { status, fragments };
  });
}

/** Fragments crédités mais pas encore versés dans la sauvegarde du parrain. */
function pendingDelivery(referrerId) {
  return conn().prepare(`SELECT COALESCE(SUM(fragments), 0) AS n FROM referrals
      WHERE referrer_id = ? AND status = 'credited' AND delivered_at IS NULL AND fragments > 0`).get(referrerId).n;
}

/**
 * Verse les fragments en attente dans la sauvegarde `data` (objet modifié sur place). À appeler DANS
 * la transaction qui écrit la sauvegarde. Renvoie le nombre de fragments versés et de filleuls.
 */
function deliverInto(referrerId, data, now = new Date()) {
  const rows = conn().prepare(`SELECT id, fragments FROM referrals
      WHERE referrer_id = ? AND status = 'credited' AND delivered_at IS NULL AND fragments > 0`).all(referrerId);
  if (!rows.length) return { fragments: 0, count: 0 };
  const total = rows.reduce((a, r) => a + r.fragments, 0);
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + total;
  const mark = conn().prepare('UPDATE referrals SET delivered_at = ? WHERE id = ? AND delivered_at IS NULL');
  for (const r of rows) {
    if (!mark.run(sqlTime(now), r.id).changes) throw new Error('Versement de parrainage concurrent.');
  }
  _audit('delivered', { referrerId, fragments: total, referrals: rows.map(r => r.id) });
  return { fragments: total, count: rows.length };
}

/** Vue du joueur connecté (compteurs agrégés seulement). */
function playerView(userId, baseUrl) {
  const s = getSettings();
  const ineligible = require('./qaAccount').isQa(userId);   // #270 : le lien du compte de recette n'inscrit personne, il n'est donc pas proposé
  const blocked = ineligible || _isBlocked(userId);
  const code = s.enabled && !blocked ? codeFor(userId) : null;
  const c = conn().prepare(`SELECT COUNT(*) AS registered,
        SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) AS waiting,
        SUM(CASE WHEN fragments > 0 AND status IN ('credited') THEN 1 ELSE 0 END) AS rewarded,
        SUM(CASE WHEN status = 'credited' THEN fragments ELSE 0 END) AS fragments,
        SUM(CASE WHEN status = 'capped' THEN 1 ELSE 0 END) AS capped
      FROM referrals WHERE referrer_id = ? AND revoked_at IS NULL`).get(userId);
  return {
    enabled: s.enabled && !blocked,
    ...(ineligible ? { ineligible: true } : {}),
    link: code ? `${baseUrl}/?ref=${code}` : null,
    registered: c.registered || 0,
    waiting: c.waiting || 0,
    rewarded: c.rewarded || 0,
    fragments: c.fragments || 0,
    capped: c.capped || 0,
    pendingFragments: pendingDelivery(userId),
    rules: {
      rewardsEnabled: s.enabled && s.rewardsEnabled && s.rewardFragments > 0,
      rewardFragments: s.rewardFragments,
      activationBlocks: s.activationBlocks,
      weeklyCap: s.weeklyCap,
    },
  };
}

/** Le filleul : son compte est-il rattaché (sans dire à qui) ? */
function refereeInfo(userId) {
  const r = conn().prepare('SELECT status FROM referrals WHERE referee_id = ? AND revoked_at IS NULL').get(userId);
  return r ? { referred: true, active: r.status !== 'registered' } : { referred: false };
}

// ── Admin ─────────────────────────────────────────────────────────────────────

function adminSummary(now = new Date()) {
  const s = getSettings();
  const totals = conn().prepare(`SELECT COUNT(*) AS registered,
        SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) AS waiting,
        SUM(CASE WHEN status = 'credited' THEN 1 ELSE 0 END) AS credited,
        SUM(CASE WHEN status = 'credited' THEN fragments ELSE 0 END) AS fragments,
        SUM(CASE WHEN status = 'credited' AND delivered_at IS NOT NULL THEN fragments ELSE 0 END) AS delivered,
        SUM(CASE WHEN status = 'capped' THEN 1 ELSE 0 END) AS capped,
        SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked,
        SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) AS last7
      FROM referrals`).get(_since(7, now));
  for (const k of Object.keys(totals)) totals[k] = totals[k] || 0;
  totals.fragments30 = conn().prepare("SELECT COALESCE(SUM(fragments), 0) AS n FROM referrals WHERE status = 'credited' AND rewarded_at > ?")
    .get(_since(30, now)).n;
  const referrers = conn().prepare(`SELECT r.referrer_id AS userId, u.username, COUNT(*) AS registered,
        SUM(CASE WHEN r.status = 'registered' THEN 1 ELSE 0 END) AS waiting,
        SUM(CASE WHEN r.status = 'credited' THEN 1 ELSE 0 END) AS credited,
        SUM(CASE WHEN r.status = 'credited' THEN r.fragments ELSE 0 END) AS fragments,
        SUM(CASE WHEN r.status = 'capped' THEN 1 ELSE 0 END) AS capped,
        SUM(CASE WHEN r.status = 'revoked' THEN 1 ELSE 0 END) AS revoked,
        MAX(r.created_at) AS lastAt,
        EXISTS(SELECT 1 FROM referral_blocks b WHERE b.user_id = r.referrer_id) AS blocked
      FROM referrals r JOIN users u ON u.id = r.referrer_id
      GROUP BY r.referrer_id ORDER BY registered DESC, lastAt DESC LIMIT 200`).all()
    .map(x => ({ ...x, blocked: x.blocked === 1 }));
  const recent = conn().prepare(`SELECT r.id, r.referrer_id AS referrerId, p.username AS referrer, f.username AS referee,
        r.status, r.created_at AS createdAt, r.activated_at AS activatedAt, r.rewarded_at AS rewardedAt,
        r.fragments, r.delivered_at AS deliveredAt, r.via_invite_quota AS viaInviteQuota
      FROM referrals r JOIN users p ON p.id = r.referrer_id JOIN users f ON f.id = r.referee_id
      ORDER BY r.id DESC LIMIT 100`).all();
  const blocks = conn().prepare(`SELECT b.user_id AS userId, u.username, b.reason, b.created_at AS createdAt
      FROM referral_blocks b JOIN users u ON u.id = b.user_id ORDER BY b.created_at DESC`).all();
  const audit = conn().prepare('SELECT id, action, actor, details, created_at AS createdAt FROM referral_audit ORDER BY id DESC LIMIT 50').all()
    .map(a => ({ ...a, details: a.details ? JSON.parse(a.details) : null }));
  return { settings: s, totals, referrers, recent, blocks, audit };
}

/** Annule un parrainage (abus) : plus compté, plus crédité ; un fragment déjà versé n'est pas retiré. */
function revokeReferral(id, actor = null, now = new Date()) {
  return db.runTransaction(() => {
    const r = conn().prepare('SELECT * FROM referrals WHERE id = ?').get(Number(id));
    if (!r) throw new ReferralError(404, 'Parrainage introuvable.');
    if (r.status === 'revoked') return { already: true };
    conn().prepare("UPDATE referrals SET status = 'revoked', revoked_at = ? WHERE id = ?").run(sqlTime(now), r.id);
    _audit('revoke_referral', { referralId: r.id, previous: r.status, fragments: r.fragments, delivered: !!r.delivered_at }, actor);
    return { already: false, delivered: !!r.delivered_at };
  });
}

/** Bloque le parrainage d'un compte : son lien cesse immédiatement de fonctionner, plus aucun crédit. */
function blockReferrer(userId, reason = '', actor = null) {
  const uid = Number(userId);
  if (!conn().prepare('SELECT 1 FROM users WHERE id = ?').get(uid)) throw new ReferralError(404, 'Joueur introuvable.');
  return db.runTransaction(() => {
    conn().prepare('INSERT INTO referral_blocks (user_id, reason) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING')
      .run(uid, String(reason ?? '').slice(0, 300));
    conn().prepare("UPDATE referral_codes SET revoked_at = datetime('now'), revoked_by = ? WHERE user_id = ? AND revoked_at IS NULL")
      .run(actor ? String(actor).slice(0, 80) : 'admin', uid);
    _audit('block_referrer', { userId: uid, reason: String(reason ?? '').slice(0, 300) }, actor);
    return { ok: true };
  });
}

/** Lève le blocage : un NOUVEAU lien sera créé (l'ancien reste mort). */
function unblockReferrer(userId, actor = null) {
  const uid = Number(userId);
  return db.runTransaction(() => {
    const n = conn().prepare('DELETE FROM referral_blocks WHERE user_id = ?').run(uid).changes;
    if (n) _audit('unblock_referrer', { userId: uid }, actor);
    return { ok: true, changed: n > 0 };
  });
}

module.exports = {
  ReferralError, DEFAULTS, LIMITS, CODE_RE,
  init, getSettings, updateSettings, normalizeCode, codeFor, linkStatus,
  opensInviteMode, attach, onSave, pendingDelivery, deliverInto, playerView, refereeInfo,
  adminSummary, revokeReferral, blockReferrer, unblockReferrer,
};
