'use strict';
/**
 * companies.js — Compagnies : pilote bêta « duos de mineurs » et classement coopératif (#82).
 *
 * GO du propriétaire du 17/12/2026 (commentaire 7813916847) : pilote pour le concours de la semaine du
 * 21 au 27 décembre, ouvert à tous les joueurs inscrits (#139), sans avant-première privée.
 *
 * Règles (paramètres provisoires réglables dans le panel, valeurs par défaut = décision du propriétaire) :
 * - compagnie = exactement 2 mineurs (fondateur + partenaire), identité permanente (numéro, nom, historique) ;
 * - création, invitation par pseudo ou par lien, acceptation explicite des règles affichées avant l'inscription ;
 *   accès immédiat sans village ; le parrainage (#99) reste indépendant (un lien de compagnie n'est pas un parrainage) ;
 * - score SAISONNIER séparé = blocs manuels validés par le serveur (#73/#118) PENDANT l'appartenance seulement :
 *   repère posé à l'arrivée (aucun transfert de score antérieur), crédit au fil des sauvegardes (plus haut niveau
 *   atteint, jamais de retrait), contributions conservées par la compagnie d'origine après un départ ;
 * - le classement individuel n'est pas touché (lecture seule de `season_rankings`) ;
 * - départ volontaire à tout moment ; exclusion par le fondateur seulement après 48 h d'appartenance du partenaire
 *   (et pas pendant le verrouillage de fin de saison) ; délai de 24 h avant de rejoindre ou créer une autre
 *   compagnie ; au plus 1 remplacement de partenaire par saison ; aucun remplacement pendant les 48 dernières heures ;
 * - palmarès à la clôture de la saison (figé une fois, jamais recalculé) : membre « éligible » = présent à la
 *   clôture, ancienneté ≥ 48 h, contribution ≥ 10 % du score de la compagnie ; égalités départagées par l'instant
 *   où le score a été atteint (le premier arrivé devant), puis l'ancienneté de la compagnie ;
 * - journal en ajout seul visible par les membres ; rapport d'anomalies (même adresse IP, compte récent, anti-bot,
 *   départ tardif…) dans le panel, sans sanction automatique.
 *
 * Aucune récompense en jeu, aucune monnaie, aucune transaction réelle : le concours privé entre collègues est réglé
 * à la main par le propriétaire, hors jeu. Le jeu n'affiche jamais de montant : il parle de « palmarès ».
 */

const crypto = require('crypto');
const db = require('./db');
const cal = require('./seasonCalendar');

const conn = () => db.getDb();
const VERSION = 'pilote-duos-2026-12-18';
const TEAM_SIZE = 2;                 // exactement 2 (décision du propriétaire, non réglable)
const MODES = ['off', 'on'];
const H = 3_600_000;
const MAX_PENDING_INVITES = 5;
const SEARCH_MIN = 2, SEARCH_MAX = 6; // suggestions de pseudos (28/12/2026)
const NAME_MIN = 3, NAME_MAX = 24;

const DEFAULTS = Object.freeze({
  mode: 'off',
  seniorityHours: 48,        // ancienneté minimale à la clôture pour le palmarès
  minSharePct: 10,           // contribution minimale de chacun (% du score de la compagnie)
  cooldownHours: 24,         // délai avant de rejoindre / créer une autre compagnie après un départ
  maxReplacements: 1,        // remplacements de partenaire par saison
  lockHours: 48,             // dernières heures de la saison : ni remplacement ni exclusion
  excludeAfterHours: 48,     // ancienneté du partenaire avant qu'il puisse être exclu
  inviteTtlHours: 72,        // durée de validité d'une invitation
});
const LIMITS = { seniorityHours: [0, 168], minSharePct: [0, 50], cooldownHours: [0, 168], maxReplacements: [0, 5], lockHours: [0, 96], excludeAfterHours: [0, 168], inviteTtlHours: [1, 168] };

class CompanyError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new CompanyError(status, message, code); };

// ── Schéma (ajout seul) ───────────────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      name_key      TEXT    NOT NULL,
      founder_id    INTEGER,
      status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dissolved')),
      partner_joins INTEGER NOT NULL DEFAULT 0,
      created_by    INTEGER NOT NULL,
      created_ms    INTEGER NOT NULL,
      dissolved_ms  INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_name_active ON companies (name_key) WHERE status = 'active';
    CREATE TABLE IF NOT EXISTS company_members (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id  INTEGER NOT NULL,
      user_id     INTEGER NOT NULL,
      joined_ms   INTEGER NOT NULL,
      left_ms     INTEGER,
      left_reason TEXT CHECK (left_reason IS NULL OR left_reason IN ('leave', 'excluded', 'admin')),
      replacement INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_company_members_one_active ON company_members (user_id) WHERE left_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_company_members_company ON company_members (company_id, left_ms);
    CREATE INDEX IF NOT EXISTS idx_company_members_user ON company_members (user_id, left_ms);
    CREATE TABLE IF NOT EXISTS company_invites (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      token        TEXT    NOT NULL UNIQUE,
      company_id   INTEGER NOT NULL,
      inviter_id   INTEGER NOT NULL,
      invitee_id   INTEGER,
      kind         TEXT    NOT NULL CHECK (kind IN ('user', 'link')),
      status       TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
      created_ms   INTEGER NOT NULL,
      expires_ms   INTEGER NOT NULL,
      responded_ms INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_company_invites_company ON company_invites (company_id, status);
    CREATE INDEX IF NOT EXISTS idx_company_invites_invitee ON company_invites (invitee_id, status);
    -- Repère de crédit par joueur : plus haut total de blocs manuels validés déjà compté (saison du repère)
    CREATE TABLE IF NOT EXISTS company_cursor (
      user_id         INTEGER PRIMARY KEY,
      season_id       INTEGER,
      last_validated  INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS company_contrib (
      company_id  INTEGER NOT NULL,
      season_id   INTEGER NOT NULL,
      user_id     INTEGER NOT NULL,
      blocks      INTEGER NOT NULL DEFAULT 0,
      last_ms     INTEGER,
      PRIMARY KEY (company_id, season_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS company_season (
      company_id    INTEGER NOT NULL,
      season_id     INTEGER NOT NULL,
      score         INTEGER NOT NULL DEFAULT 0,
      reached_ms    INTEGER,
      replacements  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (company_id, season_id)
    );
    CREATE INDEX IF NOT EXISTS idx_company_season_rank ON company_season (season_id, score DESC);
    -- Palmarès figé à la clôture (jamais recalculé)
    CREATE TABLE IF NOT EXISTS company_results (
      season_id   INTEGER NOT NULL,
      company_id  INTEGER NOT NULL,
      rank        INTEGER NOT NULL,
      name        TEXT    NOT NULL,
      score       INTEGER NOT NULL,
      reached_ms  INTEGER,
      members     TEXT    NOT NULL,
      eligible    INTEGER NOT NULL,
      anomalies   TEXT,
      PRIMARY KEY (season_id, company_id)
    );
    CREATE TABLE IF NOT EXISTS company_freeze (
      season_id  INTEGER PRIMARY KEY,
      frozen_ms  INTEGER NOT NULL,
      rules      TEXT    NOT NULL,
      companies  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS company_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id  INTEGER,
      user_id     INTEGER,
      action      TEXT    NOT NULL,
      details     TEXT,
      actor       TEXT,
      ip_hash     TEXT,
      created_ms  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_company_log_company ON company_log (company_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_company_log_no_update BEFORE UPDATE ON company_log
      BEGIN SELECT RAISE(ABORT, 'company_log est en ajout seul (#82)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_company_log_no_delete BEFORE DELETE ON company_log
      BEGIN SELECT RAISE(ABORT, 'company_log est en ajout seul (#82)'); END;
  `);
}

/** Empreinte courte d'adresse IP (repérage des comptes multiples, jamais l'adresse elle-même). */
function ipHash(ip) {
  if (!ip) return null;
  return crypto.createHash('sha256').update(`dig-companies:${String(ip)}`).digest('hex').slice(0, 16);
}

function _log(action, { companyId = null, userId = null, details = null, actor = null, ip = null, nowMs = Date.now() } = {}) {
  conn().prepare('INSERT INTO company_log (company_id, user_id, action, details, actor, ip_hash, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(companyId, userId, action, details == null ? null : JSON.stringify(details), actor, ipHash(ip), nowMs);
}

// ── Réglages ──────────────────────────────────────────────────────────────────

function _cfg(key) {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(`companies_${key}`)?.value ?? null; } catch (_) { return null; }
}
function _setCfg(key, value) {
  conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(`companies_${key}`, String(value));
}

function settings() {
  const s = { ...DEFAULTS };
  const mode = _cfg('mode'); if (MODES.includes(mode)) s.mode = mode;
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    const raw = _cfg(k); const n = Number(raw);
    if (raw != null && Number.isInteger(n) && n >= min && n <= max) s[k] = n;
  }
  return s;
}

/** Réglages validés et journalisés. Le palmarès d'une saison déjà close n'est jamais recalculé. */
function updateSettings(input = {}, { actor = 'admin', nowMs = Date.now() } = {}) {
  const before = settings();
  const next = {};
  if (input.mode !== undefined) {
    if (!MODES.includes(input.mode)) fail(400, 'bad_mode', 'Mode : off ou on.');
    next.mode = input.mode;
  }
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    if (input[k] === undefined) continue;
    const n = Number(input[k]);
    if (!Number.isInteger(n) || n < min || n > max) fail(400, 'bad_value', `${k} : entier de ${min} à ${max}.`);
    next[k] = n;
  }
  const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const changes = {};
  for (const [k, v] of Object.entries(next)) if (before[k] !== v) changes[k] = { from: before[k], to: v };
  if (!Object.keys(changes).length) return settings();
  db.runTransaction(() => {
    for (const [k, c] of Object.entries(changes)) _setCfg(k, c.to);
    _log('settings', { details: { ...changes, ...(note ? { note } : {}) }, actor, nowMs });
  });
  return settings();
}

function accessFor(userId, s = settings()) {
  if (!userId) return { allowed: false, reason: 'guest' };
  if (s.mode !== 'on') return { allowed: false, reason: 'off' };
  return { allowed: true, reason: 'on' };
}
function _requireOn(userId) {
  if (!accessFor(userId).allowed) fail(404, 'companies_off', 'Compagnies indisponibles.');
}

// ── Lectures ──────────────────────────────────────────────────────────────────

const _company = id => conn().prepare('SELECT * FROM companies WHERE id = ?').get(id) ?? null;
const _activeMembership = userId => conn().prepare('SELECT * FROM company_members WHERE user_id = ? AND left_ms IS NULL').get(userId) ?? null;
const _members = companyId => conn().prepare(`SELECT m.*, u.username FROM company_members m JOIN users u ON u.id = m.user_id
  WHERE m.company_id = ? AND m.left_ms IS NULL ORDER BY m.joined_ms, m.id`).all(companyId);
const _username = id => conn().prepare('SELECT username FROM users WHERE id = ?').get(id)?.username ?? null;

/** Saison en cours (période contenant `nowMs`), avec ses instants en ms. */
function currentSeason(nowMs = Date.now()) {
  const s = db.getActiveSeason();
  if (!s) return null;
  const start = cal.parseUtc(s.start_at), end = cal.parseUtc(s.end_at);
  if (!start || !end || nowMs < start.getTime() || nowMs > end.getTime()) return null;
  return { id: s.id, name: s.name, startMs: start.getTime(), endMs: end.getTime() };
}

/** Blocs manuels validés par le serveur pour la saison (même définition que le classement individuel, #73). */
function validated(userId, seasonId) {
  if (!seasonId) return 0;
  const r = conn().prepare('SELECT manual_blocks, effective_manual_blocks FROM season_rankings WHERE season_id = ? AND user_id = ?').get(seasonId, userId);
  if (!r) return 0;
  return Math.max(0, Math.min(r.effective_manual_blocks ?? r.manual_blocks ?? 0, r.manual_blocks ?? 0));
}

/** Dernier départ (fin du délai avant une autre compagnie). */
function cooldownUntil(userId, s = settings()) {
  const last = conn().prepare('SELECT MAX(left_ms) AS t FROM company_members WHERE user_id = ? AND left_ms IS NOT NULL').get(userId)?.t;
  return last ? last + s.cooldownHours * H : 0;
}

function antibotHold(userId, nowMs = Date.now()) {
  try {
    if (conn().prepare(`SELECT 1 FROM antibot_challenges WHERE user_id = ? AND status = 'pending' LIMIT 1`).get(userId)) return 'challenge';
    if (conn().prepare(`SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1`).get(userId, nowMs)) return 'suspended';
  } catch (_) { /* tables anti-bot absentes (bases de test) */ }
  return null;
}

// ── Noms ──────────────────────────────────────────────────────────────────────

const RESERVED = ['admin', 'administrateur', 'moderateur', 'modo', 'staff', 'dig', 'digorch', 'officiel', 'support'];
const BLOCKED_WORDS = ['nazi', 'nazis', 'pute', 'putes', 'putain', 'shit', 'bitch', 'negro', 'pd', 'merde', 'cul', 'sex', 'sexe', 'kanker', 'hoer', 'puta', 'mierda'];
const BLOCKED_PARTS = ['hitler', 'salope', 'encule', 'connard', 'fuck', 'nigg', 'porn'];
const _fold = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Nom de compagnie : 3 à 24 caractères, lettres/chiffres/espaces et ' - _ . & !, sans mot réservé ni grossier. */
function normalizeName(raw) {
  const name = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) fail(400, 'bad_name', `Nom : ${NAME_MIN} à ${NAME_MAX} caractères.`);
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '’\-_.&!]*$/u.test(name)) fail(400, 'bad_name', 'Nom : lettres, chiffres, espaces et \' - _ . & ! seulement.');
  const key = _fold(name).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!key) fail(400, 'bad_name', 'Nom : au moins une lettre ou un chiffre.');
  const words = key.split(' '), glued = key.replace(/ /g, '');
  if (RESERVED.some(w => words.includes(w))) fail(400, 'name_reserved', 'Ce nom est réservé : choisis-en un autre.');
  if (BLOCKED_WORDS.some(w => words.includes(w)) || BLOCKED_PARTS.some(w => glued.includes(w))) fail(400, 'name_refused', 'Ce nom n\'est pas accepté : choisis-en un autre.');
  return { name, key: glued };
}

// ── Crédit des blocs (appelé après chaque sauvegarde contrôlée) ───────────────

/** Pose le repère du joueur sur son total actuel : rien d'antérieur à l'arrivée n'est compté (aucun transfert). */
function _baseline(userId, nowMs) {
  const season = currentSeason(nowMs);
  const v = season ? validated(userId, season.id) : 0;
  conn().prepare(`INSERT INTO company_cursor (user_id, season_id, last_validated) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, last_validated = excluded.last_validated`)
    .run(userId, season ? season.id : null, v);
}

/**
 * Nouveaux blocs manuels validés du joueur depuis son repère → contribution de sa compagnie actuelle pour la
 * saison. Plus haut niveau seulement : une correction à la baisse ne retire rien et n'est jamais recomptée.
 * Sans compagnie : rien n'est écrit (le repère sera posé à l'arrivée).
 */
function onProgress(userId, seasonId, { nowMs = Date.now() } = {}) {
  if (!userId || !seasonId) return 0;
  if (settings().mode !== 'on') return 0;
  const m = _activeMembership(userId);
  if (!m) return 0;
  const v = validated(userId, seasonId);
  const cur = conn().prepare('SELECT * FROM company_cursor WHERE user_id = ?').get(userId);
  const last = cur && cur.season_id === seasonId ? cur.last_validated : 0;
  if (v <= last) return 0;
  const delta = v - last;
  conn().prepare(`INSERT INTO company_cursor (user_id, season_id, last_validated) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, last_validated = excluded.last_validated`).run(userId, seasonId, v);
  conn().prepare(`INSERT INTO company_contrib (company_id, season_id, user_id, blocks, last_ms) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(company_id, season_id, user_id) DO UPDATE SET blocks = blocks + excluded.blocks, last_ms = excluded.last_ms`)
    .run(m.company_id, seasonId, userId, delta, nowMs);
  conn().prepare(`INSERT INTO company_season (company_id, season_id, score, reached_ms) VALUES (?, ?, ?, ?)
    ON CONFLICT(company_id, season_id) DO UPDATE SET score = score + excluded.score, reached_ms = excluded.reached_ms`)
    .run(m.company_id, seasonId, delta, nowMs);
  return delta;
}

// ── Actions des joueurs ───────────────────────────────────────────────────────

function _checkFree(userId, s, nowMs) {
  if (_activeMembership(userId)) fail(409, 'already_member', 'Tu fais déjà partie d\'une compagnie.');
  const until = cooldownUntil(userId, s);
  if (until > nowMs) fail(409, 'cooldown', `Tu as quitté une compagnie récemment : attends ${Math.ceil((until - nowMs) / H)} h avant d'en rejoindre ou d'en créer une autre.`);
}
const _rulesOk = v => v === true || v === 'true' || v === 1;

function create(userId, { name, acceptRules, nowMs = Date.now(), ip = null } = {}) {
  _requireOn(userId);
  if (!_rulesOk(acceptRules)) fail(400, 'rules_required', 'Lis et accepte les règles avant de créer une compagnie.');
  const n = normalizeName(name);
  const s = settings();
  return db.runTransaction(() => {
    _checkFree(userId, s, nowMs);
    if (conn().prepare("SELECT 1 FROM companies WHERE name_key = ? AND status = 'active'").get(n.key)) fail(409, 'name_taken', 'Ce nom est déjà pris.');
    const id = conn().prepare('INSERT INTO companies (name, name_key, founder_id, created_by, created_ms) VALUES (?, ?, ?, ?, ?)')
      .run(n.name, n.key, userId, userId, nowMs).lastInsertRowid;
    conn().prepare('INSERT INTO company_members (company_id, user_id, joined_ms) VALUES (?, ?, ?)').run(id, userId, nowMs);
    _baseline(userId, nowMs);
    _log('create', { companyId: id, userId, details: { name: n.name, rules: VERSION }, ip, nowMs });
    return Number(id);
  });
}

function _founderCompany(userId) {
  const m = _activeMembership(userId);
  if (!m) fail(409, 'no_company', 'Tu ne fais partie d\'aucune compagnie.');
  const c = _company(m.company_id);
  if (c.founder_id !== userId) fail(403, 'not_founder', 'Seul le fondateur peut faire cela.');
  return c;
}
function _seatFree(companyId) {
  if (_members(companyId).length >= TEAM_SIZE) fail(409, 'full', 'La compagnie est déjà complète (2 mineurs).');
}

/**
 * Suggestions de pseudos pour l'invitation : réservées au fondateur d'une compagnie qui a une place libre (ce n'est pas un
 * annuaire), début du pseudo seulement, 2 caractères au moins, 6 réponses au plus. Ne renvoie que le pseudo et ce qui concerne
 * l'invitation (déjà invité / déjà dans une compagnie). Les comptes suspendus ne sont pas proposés, sans le dire.
 * Aide à la saisie seulement : inviteUser() revérifie tout.
 */
function searchInvitees(userId, q, { nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const c = _founderCompany(userId);
  _seatFree(c.id);
  const term = String(q ?? '').trim().toLowerCase().slice(0, 40);
  if (term.length < SEARCH_MIN) return { players: [] };
  const rows = conn().prepare(`SELECT u.id, u.username,
      EXISTS (SELECT 1 FROM company_invites i WHERE i.company_id = ? AND i.invitee_id = u.id AND i.status = 'pending' AND i.expires_ms > ?) AS invited,
      EXISTS (SELECT 1 FROM company_members m WHERE m.user_id = u.id AND m.left_ms IS NULL) AS member
    FROM users u WHERE u.username LIKE ? ESCAPE '\\' AND u.id <> ? AND ${db.NOT_QA('u.id')} ORDER BY length(u.username), u.username LIMIT 30`)
    .all(c.id, nowMs, `${term.replace(/[\\%_]/g, x => `\\${x}`)}%`, userId);
  const players = [];
  for (const u of rows) {
    if (antibotHold(u.id, nowMs) === 'suspended') continue;
    players.push({ username: u.username, status: u.invited ? 'invited' : u.member ? 'in_company' : null });
    if (players.length >= SEARCH_MAX) break;
  }
  return { players };
}

/** Invitation nominative (pseudo exact). */
function inviteUser(userId, { username, nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const s = settings();
  return db.runTransaction(() => {
    const c = _founderCompany(userId);
    _seatFree(c.id);
    const target = conn().prepare(`SELECT id, username FROM users WHERE lower(username) = lower(?) AND ${db.NOT_QA('id')}`).get(String(username ?? '').trim());
    if (!target) fail(404, 'unknown_user', 'Aucun joueur avec ce pseudo.');
    if (target.id === userId) fail(400, 'self', 'Tu ne peux pas t\'inviter toi-même.');
    const pending = conn().prepare("SELECT COUNT(*) AS n FROM company_invites WHERE company_id = ? AND status = 'pending' AND expires_ms > ?").get(c.id, nowMs).n;
    if (pending >= MAX_PENDING_INVITES) fail(429, 'too_many_invites', `Au plus ${MAX_PENDING_INVITES} invitations en attente.`);
    if (conn().prepare("SELECT 1 FROM company_invites WHERE company_id = ? AND invitee_id = ? AND status = 'pending' AND expires_ms > ?").get(c.id, target.id, nowMs)) {
      fail(409, 'already_invited', 'Ce joueur est déjà invité.');
    }
    const token = crypto.randomBytes(12).toString('base64url');
    conn().prepare("INSERT INTO company_invites (token, company_id, inviter_id, invitee_id, kind, created_ms, expires_ms) VALUES (?, ?, ?, ?, 'user', ?, ?)")
      .run(token, c.id, userId, target.id, nowMs, nowMs + s.inviteTtlHours * H);
    _log('invite', { companyId: c.id, userId, details: { invitee: target.username }, nowMs });
    return { invitee: target.username };
  });
}

/** Lien d'invitation (un seul actif par compagnie : un nouveau lien annule le précédent). */
function inviteLink(userId, { nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const s = settings();
  return db.runTransaction(() => {
    const c = _founderCompany(userId);
    _seatFree(c.id);
    conn().prepare("UPDATE company_invites SET status = 'cancelled', responded_ms = ? WHERE company_id = ? AND kind = 'link' AND status = 'pending'").run(nowMs, c.id);
    const token = crypto.randomBytes(12).toString('base64url');
    conn().prepare("INSERT INTO company_invites (token, company_id, inviter_id, kind, created_ms, expires_ms) VALUES (?, ?, ?, 'link', ?, ?)")
      .run(token, c.id, userId, nowMs, nowMs + s.inviteTtlHours * H);
    _log('invite_link', { companyId: c.id, userId, nowMs });
    return { token, expiresAt: new Date(nowMs + s.inviteTtlHours * H).toISOString() };
  });
}

function cancelInvite(userId, inviteId, { nowMs = Date.now() } = {}) {
  _requireOn(userId);
  return db.runTransaction(() => {
    const c = _founderCompany(userId);
    const r = conn().prepare("UPDATE company_invites SET status = 'cancelled', responded_ms = ? WHERE id = ? AND company_id = ? AND status = 'pending'").run(nowMs, Number(inviteId), c.id);
    if (!r.changes) fail(404, 'unknown_invite', 'Invitation introuvable.');
    _log('invite_cancel', { companyId: c.id, userId, details: { invite: Number(inviteId) }, nowMs });
    return { ok: true };
  });
}

function _findInvite({ token, inviteId }) {
  if (token != null) {
    const t = String(token);
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(t)) return null;
    return conn().prepare('SELECT * FROM company_invites WHERE token = ?').get(t) ?? null;
  }
  const id = Number(inviteId);
  return Number.isSafeInteger(id) ? conn().prepare('SELECT * FROM company_invites WHERE id = ?').get(id) ?? null : null;
}

/** Aperçu d'une invitation (lien ou nominative) avant acceptation. */
function previewInvite(userId, { token, inviteId, nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const inv = _findInvite({ token, inviteId });
  if (!inv || (inv.kind === 'user' && inv.invitee_id !== userId)) fail(404, 'unknown_invite', 'Invitation introuvable.');
  const c = _company(inv.company_id);
  const members = c && c.status === 'active' ? _members(c.id) : [];
  let state = 'valid';
  if (inv.status !== 'pending') state = inv.status === 'accepted' ? 'used' : 'cancelled';
  else if (inv.expires_ms <= nowMs) state = 'expired';
  else if (!c || c.status !== 'active') state = 'dissolved';
  else if (members.length >= TEAM_SIZE) state = 'full';
  return { id: inv.id, state, company: c ? { id: c.id, name: c.name, members: members.map(m => m.username) } : null,
    inviter: _username(inv.inviter_id), expiresAt: new Date(inv.expires_ms).toISOString(), own: !!members.find(m => m.user_id === userId) };
}

/** Rejoindre une compagnie (invitation nominative ou lien), règles acceptées. Atomique. */
function join(userId, { token, inviteId, acceptRules, nowMs = Date.now(), ip = null } = {}) {
  _requireOn(userId);
  if (!_rulesOk(acceptRules)) fail(400, 'rules_required', 'Lis et accepte les règles avant de rejoindre une compagnie.');
  const s = settings();
  return db.runTransaction(() => {
    const inv = _findInvite({ token, inviteId });
    if (!inv || (inv.kind === 'user' && inv.invitee_id !== userId)) fail(404, 'unknown_invite', 'Invitation introuvable.');
    if (inv.status !== 'pending') fail(410, 'invite_used', 'Cette invitation n\'est plus valable.');
    if (inv.expires_ms <= nowMs) fail(410, 'invite_expired', 'Cette invitation a expiré : demande un nouveau lien.');
    const c = _company(inv.company_id);
    if (!c || c.status !== 'active') fail(410, 'dissolved', 'Cette compagnie n\'existe plus.');
    if (inv.inviter_id === userId || _members(c.id).some(m => m.user_id === userId)) fail(409, 'already_member', 'Tu fais déjà partie de cette compagnie.');
    _checkFree(userId, s, nowMs);
    _seatFree(c.id);
    const season = currentSeason(nowMs);
    const isReplacement = c.partner_joins >= 1;
    if (isReplacement && season) {
      if (nowMs >= season.endMs - s.lockHours * H) fail(409, 'locked', `Composition verrouillée pendant les ${s.lockHours} dernières heures de la saison : aucun remplacement.`);
      const used = conn().prepare('SELECT replacements FROM company_season WHERE company_id = ? AND season_id = ?').get(c.id, season.id)?.replacements ?? 0;
      if (used >= s.maxReplacements) fail(409, 'replacement_limit', `Cette compagnie a déjà remplacé ${s.maxReplacements > 1 ? 'ses partenaires' : 'son partenaire'} cette saison : nouveau partenaire possible la saison prochaine.`);
    }
    conn().prepare('INSERT INTO company_members (company_id, user_id, joined_ms, replacement) VALUES (?, ?, ?, ?)').run(c.id, userId, nowMs, isReplacement ? 1 : 0);
    conn().prepare('UPDATE companies SET partner_joins = partner_joins + 1 WHERE id = ?').run(c.id);
    if (isReplacement && season) {
      conn().prepare(`INSERT INTO company_season (company_id, season_id, score, replacements) VALUES (?, ?, 0, 1)
        ON CONFLICT(company_id, season_id) DO UPDATE SET replacements = replacements + 1`).run(c.id, season.id);
    }
    conn().prepare("UPDATE company_invites SET status = 'accepted', responded_ms = ? WHERE id = ?").run(nowMs, inv.id);
    // Compagnie complète : les autres invitations en attente tombent
    conn().prepare("UPDATE company_invites SET status = 'cancelled', responded_ms = ? WHERE company_id = ? AND status = 'pending'").run(nowMs, c.id);
    // Mes autres invitations reçues restent (je peux les refuser) mais ne sont plus utilisables tant que je suis membre
    _baseline(userId, nowMs);
    _log('join', { companyId: c.id, userId, details: { via: inv.kind, replacement: isReplacement, inviter: _username(inv.inviter_id) }, ip, nowMs });
    return c.id;
  });
}

function declineInvite(userId, inviteId, { nowMs = Date.now() } = {}) {
  _requireOn(userId);
  return db.runTransaction(() => {
    const inv = _findInvite({ inviteId });
    if (!inv || inv.kind !== 'user' || inv.invitee_id !== userId || inv.status !== 'pending') fail(404, 'unknown_invite', 'Invitation introuvable.');
    conn().prepare("UPDATE company_invites SET status = 'declined', responded_ms = ? WHERE id = ?").run(nowMs, inv.id);
    _log('invite_declined', { companyId: inv.company_id, userId, nowMs });
    return { ok: true };
  });
}

/** Départ d'un membre (volontaire, exclusion, administration). Le fondateur partant transmet son rôle ; dernier membre → dissolution. */
function _depart(m, reason, { nowMs, actor = null, byUserId = null, ip = null }) {
  const s = settings();
  const season = currentSeason(nowMs);
  conn().prepare('UPDATE company_members SET left_ms = ?, left_reason = ? WHERE id = ?').run(nowMs, reason, m.id);
  const c = _company(m.company_id);
  const rest = _members(c.id);
  const late = !!(season && nowMs >= season.endMs - s.lockHours * H);
  const details = { reason, late };
  if (!rest.length) {
    conn().prepare("UPDATE companies SET status = 'dissolved', dissolved_ms = ?, founder_id = NULL WHERE id = ?").run(nowMs, c.id);
    conn().prepare("UPDATE company_invites SET status = 'cancelled', responded_ms = ? WHERE company_id = ? AND status = 'pending'").run(nowMs, c.id);
    details.dissolved = true;
  } else if (c.founder_id === m.user_id) {
    conn().prepare('UPDATE companies SET founder_id = ? WHERE id = ?').run(rest[0].user_id, c.id);
    details.newFounder = rest[0].username;
  }
  _log(reason === 'leave' ? 'leave' : reason === 'excluded' ? 'exclude' : 'admin_remove',
    { companyId: c.id, userId: m.user_id, details: { ...details, ...(byUserId ? { by: _username(byUserId) } : {}) }, actor, ip, nowMs });
  return details;
}

function leave(userId, { confirm, nowMs = Date.now(), ip = null } = {}) {
  _requireOn(userId);
  if (!_rulesOk(confirm)) fail(400, 'confirm_required', 'Confirme ton départ.');
  return db.runTransaction(() => {
    const m = _activeMembership(userId);
    if (!m) fail(409, 'no_company', 'Tu ne fais partie d\'aucune compagnie.');
    return _depart(m, 'leave', { nowMs, ip });
  });
}

function exclude(userId, { memberId, nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const s = settings();
  return db.runTransaction(() => {
    const c = _founderCompany(userId);
    const target = _members(c.id).find(m => m.user_id === Number(memberId));
    if (!target || target.user_id === userId) fail(404, 'unknown_member', 'Membre introuvable.');
    if (nowMs - target.joined_ms < s.excludeAfterHours * H) {
      fail(409, 'too_early', `Exclusion possible seulement après ${s.excludeAfterHours} h dans la compagnie (encore ${Math.ceil((target.joined_ms + s.excludeAfterHours * H - nowMs) / H)} h).`);
    }
    const season = currentSeason(nowMs);
    if (season && nowMs >= season.endMs - s.lockHours * H) fail(409, 'locked', `Composition verrouillée pendant les ${s.lockHours} dernières heures de la saison : exclusion impossible.`);
    return _depart(target, 'excluded', { nowMs, byUserId: userId });
  });
}

// ── Classements ───────────────────────────────────────────────────────────────

/** Membres présents à l'instant `atMs` (arrivés avant, pas encore partis). */
function _presentAt(companyId, atMs) {
  return conn().prepare(`SELECT m.*, u.username FROM company_members m JOIN users u ON u.id = m.user_id
    WHERE m.company_id = ? AND m.joined_ms <= ? AND (m.left_ms IS NULL OR m.left_ms > ?) ORDER BY m.joined_ms, m.id`).all(companyId, atMs, atMs);
}
const _contribs = (companyId, seasonId) => conn().prepare(`SELECT c.user_id, c.blocks, u.username FROM company_contrib c JOIN users u ON u.id = c.user_id
  WHERE c.company_id = ? AND c.season_id = ? ORDER BY c.blocks DESC, c.user_id`).all(companyId, seasonId);

/**
 * Classement d'une saison. `final` : membres présents à la clôture et éligibilité définitive ; sinon membres
 * actuels et éligibilité « en bonne voie » (ancienneté atteinte d'ici la clôture s'ils restent, part ≥ minimum).
 */
function computeRanking(seasonId, { endMs, nowMs = Date.now(), final = false, s = settings() } = {}) {
  const rows = conn().prepare(`SELECT cs.company_id, cs.score, cs.reached_ms, c.name, c.status, c.created_ms, c.founder_id
    FROM company_season cs JOIN companies c ON c.id = cs.company_id
    WHERE cs.season_id = ? AND cs.score > 0 ORDER BY cs.score DESC, cs.reached_ms ASC, c.created_ms ASC, c.id ASC`).all(seasonId);
  const at = final ? endMs : nowMs;
  return rows.map((r, i) => {
    const contribs = _contribs(r.company_id, seasonId);
    const share = uid => { const b = contribs.find(x => x.user_id === uid)?.blocks ?? 0; return { blocks: b, pct: r.score ? (100 * b) / r.score : 0 }; };
    const present = _presentAt(r.company_id, at).map(m => {
      const sh = share(m.user_id);
      const seniorityOk = endMs - m.joined_ms >= s.seniorityHours * H;
      const shareOk = sh.pct >= s.minSharePct;
      return { userId: m.user_id, username: m.username, founder: r.founder_id === m.user_id && !final ? true : undefined,
        joinedAt: new Date(m.joined_ms).toISOString(), blocks: sh.blocks, sharePct: Math.round(sh.pct * 10) / 10,
        seniorityOk, shareOk, eligible: seniorityOk && shareOk };
    });
    const former = contribs.filter(x => !present.some(p => p.userId === x.user_id))
      .map(x => ({ userId: x.user_id, username: x.username, blocks: x.blocks, sharePct: Math.round((1000 * x.blocks) / r.score) / 10 }));
    return { rank: i + 1, companyId: r.company_id, name: r.name, dissolved: r.status === 'dissolved', score: r.score,
      reachedAt: r.reached_ms ? new Date(r.reached_ms).toISOString() : null, complete: present.length === TEAM_SIZE,
      members: present, former, eligibleMembers: present.filter(p => p.eligible).length };
  });
}

/** Anomalies à examiner (aucune sanction automatique). */
function anomaliesFor(companyId, seasonId, { startMs = 0, endMs = Date.now(), nowMs = Date.now() } = {}) {
  const out = [];
  const members = conn().prepare(`SELECT m.*, u.username, u.created_at FROM company_members m JOIN users u ON u.id = m.user_id
    WHERE m.company_id = ? AND m.joined_ms <= ? AND (m.left_ms IS NULL OR m.left_ms >= ?)`).all(companyId, endMs, startMs);
  const hashes = new Map();
  for (const m of members) {
    const hs = conn().prepare('SELECT DISTINCT ip_hash FROM company_log WHERE user_id = ? AND ip_hash IS NOT NULL').all(m.user_id).map(r => r.ip_hash);
    for (const h of hs) { if (!hashes.has(h)) hashes.set(h, new Set()); hashes.get(h).add(m.username); }
    const created = cal.parseUtc(m.created_at);
    if (created && m.joined_ms - created.getTime() < 48 * H) out.push({ type: 'young_account', user: m.username });
    const hold = antibotHold(m.user_id, nowMs);
    if (hold) out.push({ type: `antibot_${hold}`, user: m.username });
  }
  for (const set of hashes.values()) if (set.size > 1) out.push({ type: 'same_ip', users: [...set] });
  const late = conn().prepare(`SELECT l.action, l.details, u.username FROM company_log l LEFT JOIN users u ON u.id = l.user_id
    WHERE l.company_id = ? AND l.action IN ('leave', 'exclude', 'admin_remove') AND l.created_ms BETWEEN ? AND ?`).all(companyId, startMs, endMs);
  for (const l of late) { try { if (JSON.parse(l.details).late) out.push({ type: 'late_departure', user: l.username, action: l.action }); } catch (_) { /* illisible */ } }
  if (seasonId) {
    const rep = conn().prepare('SELECT replacements FROM company_season WHERE company_id = ? AND season_id = ?').get(companyId, seasonId)?.replacements ?? 0;
    if (rep > 0) out.push({ type: 'replacement', count: rep });
  }
  return out;
}

/** Fige le palmarès des saisons terminées (une seule fois par saison, jamais recalculé). */
function freezeClosed(nowMs = Date.now()) {
  const seasons = conn().prepare(`SELECT DISTINCT cs.season_id FROM company_season cs
    LEFT JOIN company_freeze f ON f.season_id = cs.season_id WHERE f.season_id IS NULL`).all().map(r => r.season_id);
  const done = [];
  for (const sid of seasons) {
    const season = db.getSeasonById(sid);
    const end = season && cal.parseUtc(season.end_at);
    const start = season && cal.parseUtc(season.start_at);
    if (!end || end.getTime() >= nowMs) continue;
    const s = settings();
    db.runTransaction(() => {
      if (conn().prepare('SELECT 1 FROM company_freeze WHERE season_id = ?').get(sid)) return;
      const rows = computeRanking(sid, { endMs: end.getTime(), nowMs, final: true, s });
      const ins = conn().prepare('INSERT INTO company_results (season_id, company_id, rank, name, score, reached_ms, members, eligible, anomalies) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const r of rows) {
        const an = anomaliesFor(r.companyId, sid, { startMs: start ? start.getTime() : 0, endMs: end.getTime(), nowMs });
        ins.run(sid, r.companyId, r.rank, r.name, r.score, r.reachedAt ? Date.parse(r.reachedAt) : null,
          JSON.stringify({ present: r.members, former: r.former, complete: r.complete }), r.eligibleMembers, an.length ? JSON.stringify(an) : null);
      }
      const rules = { seniorityHours: s.seniorityHours, minSharePct: s.minSharePct, version: VERSION };
      conn().prepare('INSERT INTO company_freeze (season_id, frozen_ms, rules, companies) VALUES (?, ?, ?, ?)').run(sid, nowMs, JSON.stringify(rules), rows.length);
      _log('freeze', { details: { seasonId: sid, companies: rows.length, rules }, actor: 'system', nowMs });
    });
    done.push(sid);
  }
  return done;
}

function _frozen(seasonId) {
  const f = conn().prepare('SELECT * FROM company_freeze WHERE season_id = ?').get(seasonId);
  if (!f) return null;
  const rows = conn().prepare('SELECT * FROM company_results WHERE season_id = ? ORDER BY rank').all(seasonId).map(r => {
    const m = JSON.parse(r.members);
    return { rank: r.rank, companyId: r.company_id, name: r.name, score: r.score, reachedAt: r.reached_ms ? new Date(r.reached_ms).toISOString() : null,
      complete: m.complete, members: m.present, former: m.former, eligibleMembers: r.eligible, anomalies: r.anomalies ? JSON.parse(r.anomalies) : [] };
  });
  return { seasonId, frozenAt: new Date(f.frozen_ms).toISOString(), rules: JSON.parse(f.rules), rows };
}

// ── Vues ──────────────────────────────────────────────────────────────────────

function rulesView(s = settings()) {
  return { teamSize: TEAM_SIZE, seniorityHours: s.seniorityHours, minSharePct: s.minSharePct, cooldownHours: s.cooldownHours,
    maxReplacements: s.maxReplacements, lockHours: s.lockHours, excludeAfterHours: s.excludeAfterHours, inviteTtlHours: s.inviteTtlHours, version: VERSION };
}

/** Ligne de classement publique (pseudos et blocs, aucune donnée d'éligibilité d'autrui). */
const _publicRow = r => ({ rank: r.rank, companyId: r.companyId, name: r.name, score: r.score, dissolved: !!r.dissolved, complete: r.complete,
  members: r.members.map(m => ({ username: m.username, blocks: m.blocks })) });

function stateFor(userId, { nowMs = Date.now() } = {}) {
  _requireOn(userId);
  const s = settings();
  const season = currentSeason(nowMs);
  const m = _activeMembership(userId);
  const out = { serverTime: new Date(nowMs).toISOString(), rules: rulesView(s), season: null, company: null, invites: [], ranking: [], myRank: null,
    cooldownUntil: null, last: null };
  const cd = cooldownUntil(userId, s);
  if (cd > nowMs) out.cooldownUntil = new Date(cd).toISOString();
  if (season) {
    out.season = { id: season.id, name: season.name, endsAt: new Date(season.endMs).toISOString(), lockAt: new Date(season.endMs - s.lockHours * H).toISOString(),
      locked: nowMs >= season.endMs - s.lockHours * H };
  }
  const ranking = season ? computeRanking(season.id, { endMs: season.endMs, nowMs, s }) : [];
  out.ranking = ranking.slice(0, 20).map(_publicRow);
  out.rankedCount = ranking.length;
  if (m) {
    const c = _company(m.company_id);
    const members = _members(c.id);
    const mine = ranking.find(r => r.companyId === c.id);
    const contribs = season ? _contribs(c.id, season.id) : [];
    const score = mine ? mine.score : 0;
    out.company = {
      id: c.id, name: c.name, founder: _username(c.founder_id), iAmFounder: c.founder_id === userId, complete: members.length === TEAM_SIZE,
      createdAt: new Date(c.created_ms).toISOString(), score, rank: mine ? mine.rank : null,
      replacementsUsed: season ? (conn().prepare('SELECT replacements FROM company_season WHERE company_id = ? AND season_id = ?').get(c.id, season.id)?.replacements ?? 0) : 0,
      nextIsReplacement: c.partner_joins >= 1,
      members: members.map(x => {
        const b = contribs.find(k => k.user_id === x.user_id)?.blocks ?? 0;
        const pct = score ? (100 * b) / score : 0;
        const seniorityOk = season ? season.endMs - x.joined_ms >= s.seniorityHours * H : false;
        return { userId: x.user_id, username: x.username, founder: c.founder_id === x.user_id, me: x.user_id === userId,
          joinedAt: new Date(x.joined_ms).toISOString(), blocks: b, sharePct: Math.round(pct * 10) / 10,
          seniorityAt: new Date(x.joined_ms + s.seniorityHours * H).toISOString(), seniorityOk, seniorityReached: nowMs - x.joined_ms >= s.seniorityHours * H, shareOk: pct >= s.minSharePct,
          canExclude: c.founder_id === userId && x.user_id !== userId && nowMs - x.joined_ms >= s.excludeAfterHours * H && !(out.season?.locked),
          excludeAt: new Date(x.joined_ms + s.excludeAfterHours * H).toISOString() };
      }),
      former: contribs.filter(k => !members.some(x => x.user_id === k.user_id)).map(k => ({ username: k.username, blocks: k.blocks })),
      invites: c.founder_id === userId ? conn().prepare(`SELECT i.id, i.kind, i.token, i.expires_ms, u.username FROM company_invites i LEFT JOIN users u ON u.id = i.invitee_id
        WHERE i.company_id = ? AND i.status = 'pending' AND i.expires_ms > ? ORDER BY i.id DESC`).all(c.id, nowMs)
        .map(i => ({ id: i.id, kind: i.kind, username: i.username, token: i.kind === 'link' ? i.token : undefined, expiresAt: new Date(i.expires_ms).toISOString() })) : [],
      log: conn().prepare(`SELECT l.action, l.details, l.created_ms, u.username FROM company_log l LEFT JOIN users u ON u.id = l.user_id
        WHERE l.company_id = ? ORDER BY l.id DESC LIMIT 30`).all(c.id).map(l => {
        let d = null; try { d = l.details ? JSON.parse(l.details) : null; } catch (_) { /* illisible */ }
        if (d) { delete d.rules; }
        return { action: l.action, user: l.username, at: new Date(l.created_ms).toISOString(), details: d };
      }),
    };
    out.myRank = mine ? mine.rank : null;
  }
  out.invites = conn().prepare(`SELECT i.id, i.expires_ms, c.name, u.username AS inviter FROM company_invites i JOIN companies c ON c.id = i.company_id
    JOIN users u ON u.id = i.inviter_id WHERE i.invitee_id = ? AND i.kind = 'user' AND i.status = 'pending' AND i.expires_ms > ? AND c.status = 'active' ORDER BY i.id DESC`)
    .all(userId, nowMs).map(i => ({ id: i.id, company: i.name, inviter: i.inviter, expiresAt: new Date(i.expires_ms).toISOString() }));
  // Dernier palmarès figé (saison précédente)
  const lastF = conn().prepare('SELECT season_id FROM company_freeze ORDER BY season_id DESC LIMIT 1').get();
  if (lastF) {
    const f = _frozen(lastF.season_id);
    const se = db.getSeasonById(lastF.season_id);
    out.last = { seasonId: f.seasonId, seasonName: se ? se.name : null, top: f.rows.slice(0, 3).map(r => ({ rank: r.rank, name: r.name, score: r.score,
      members: r.members.map(x => x.username) })) };
  }
  return out;
}

function adminView({ nowMs = Date.now() } = {}) {
  const s = settings();
  const season = currentSeason(nowMs);
  const live = season ? computeRanking(season.id, { endMs: season.endMs, nowMs, s }).map(r => ({ ...r,
    anomalies: anomaliesFor(r.companyId, season.id, { startMs: season.startMs, endMs: nowMs, nowMs }) })) : [];
  const companies = conn().prepare(`SELECT c.*, (SELECT COUNT(*) FROM company_members m WHERE m.company_id = c.id AND m.left_ms IS NULL) AS n
    FROM companies c ORDER BY c.status, c.id DESC LIMIT 200`).all().map(c => ({ id: c.id, name: c.name, status: c.status, founder: _username(c.founder_id),
    members: _members(c.id).map(m => ({ userId: m.user_id, username: m.username, joinedAt: new Date(m.joined_ms).toISOString() })),
    createdAt: new Date(c.created_ms).toISOString(), partnerJoins: c.partner_joins,
    anomalies: season ? anomaliesFor(c.id, season.id, { startMs: season.startMs, endMs: nowMs, nowMs }) : [] }));
  const frozen = conn().prepare('SELECT season_id FROM company_freeze ORDER BY season_id DESC LIMIT 6').all().map(r => {
    const f = _frozen(r.season_id); const se = db.getSeasonById(r.season_id);
    return { ...f, seasonName: se ? se.name : null };
  });
  const log = conn().prepare(`SELECT l.*, u.username FROM company_log l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 120`).all()
    .map(l => ({ at: new Date(l.created_ms).toISOString(), companyId: l.company_id, user: l.username, action: l.action, details: l.details ? JSON.parse(l.details) : null, actor: l.actor }));
  return { version: VERSION, settings: s, rules: rulesView(s), limits: LIMITS,
    season: season ? { id: season.id, name: season.name, startsAt: new Date(season.startMs).toISOString(), endsAt: new Date(season.endMs).toISOString(),
      lockAt: new Date(season.endMs - s.lockHours * H).toISOString() } : null,
    totals: { active: companies.filter(c => c.status === 'active').length, complete: companies.filter(c => c.status === 'active' && c.members.length === TEAM_SIZE).length,
      dissolved: companies.filter(c => c.status === 'dissolved').length, ranked: live.length },
    live, companies, frozen, log };
}

/** Modération : renommer (nom inapproprié) ou retirer un membre. Journalisé. */
function adminRename(companyId, rawName, { actor = 'admin', nowMs = Date.now() } = {}) {
  const n = normalizeName(rawName);
  return db.runTransaction(() => {
    const c = _company(Number(companyId));
    if (!c) fail(404, 'unknown_company', 'Compagnie introuvable.');
    if (conn().prepare("SELECT 1 FROM companies WHERE name_key = ? AND status = 'active' AND id <> ?").get(n.key, c.id)) fail(409, 'name_taken', 'Ce nom est déjà pris.');
    conn().prepare('UPDATE companies SET name = ?, name_key = ? WHERE id = ?').run(n.name, n.key, c.id);
    _log('admin_rename', { companyId: c.id, details: { from: c.name, to: n.name }, actor, nowMs });
    return { ok: true };
  });
}
function adminRemove(companyId, userId, { actor = 'admin', nowMs = Date.now() } = {}) {
  return db.runTransaction(() => {
    const m = _activeMembership(Number(userId));
    if (!m || m.company_id !== Number(companyId)) fail(404, 'unknown_member', 'Membre introuvable.');
    return _depart(m, 'admin', { nowMs, actor });
  });
}

/**
 * Décisions écrites du propriétaire, appliquées une seule fois au démarrage (consignées dans
 * `admin_config_decisions`) : un retour à OFF fait ensuite dans le panel n'est jamais écrasé.
 */
const OWNER_DECISIONS = [
  // #82, commentaire du propriétaire du 17/12/2026 17:05 UTC : « GO propriétaire 17/12 : implémenter et activer pilote bêta
  // Compagnies / duos de mineurs pour concours semaine 21–27 décembre […] déploiement tous inscrits #139 après tests ».
  { id: 'issue82-companies-pilot-on-2026-12-17', note: 'GO du propriétaire du 17/12/2026 (#82) : pilote Compagnies / duos ouvert à tous les joueurs inscrits' },
];

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const before = settings().mode;
        if (before !== 'on') updateSettings({ mode: 'on', note: d.note }, { actor: `décision ${d.id}` });
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'companies_mode', before, 'on', 'applied');
        return { id: d.id, before };
      });
      if (r) { console.log(`[companies] Décision ${r.id} appliquée (${r.before} → on)`); out.push(r); }
    } catch (err) {
      console.warn(`[companies] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  VERSION, TEAM_SIZE, DEFAULTS, LIMITS, MODES, CompanyError,
  init, settings, updateSettings, accessFor, currentSeason, validated, cooldownUntil, normalizeName, ipHash,
  onProgress, create, searchInvitees, inviteUser, inviteLink, cancelInvite, previewInvite, join, declineInvite, leave, exclude,
  computeRanking, anomaliesFor, freezeClosed, stateFor, adminView, adminRename, adminRemove, rulesView,
  OWNER_DECISIONS, applyOwnerDecisions,
};
