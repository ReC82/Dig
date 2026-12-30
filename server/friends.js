'use strict';
/**
 * friends.js — amis mutuels, visite de leur village et coups de main aux chantiers (#247, GO du propriétaire du 29/12/2026).
 *
 *   - AMIS : invitation par pseudo public, acceptation, refus, annulation, retrait, blocage, signalement (retours bêta existants). Seul le pseudo circule :
 *     ni e-mail, ni identifiant, ni présence. Un refus et un blocage donnent la même réponse neutre à celui qui réinvite.
 *   - VISITE : amitié mutuelle ET réglage de l'hôte. Vue construite champ par champ (village.visitView), sans stock, monnaie, culture ni fabrication, et sans
 *     aucune écriture : un chantier échu est montré terminé, c'est le passage de son propriétaire qui le conclut.
 *   - COUP DE MAIN : gratuit, un clic, rien pour le donneur. L'échéance enregistrée du chantier est avancée par village.shorten() dans la même transaction que
 *     la ligne `friend_helps`, dont les index uniques réservent la paire du jour et la clé de requête. Règles : friendCore.js.
 *   - Comptes : suspension anti-bot = ni ami, ni visite, ni aide. Un minimum de blocs validés avant d'aider freine les comptes secondaires. L'empreinte
 *     d'adresse n'est qu'un signal pour l'admin : jamais un refus.
 *   - DRAPEAU `friends` (#131) : OFF = tout disparaît, amis et journal conservés, aucune minute déjà donnée n'est reprise. Privé/pilote : RÉEL pour les listés.
 */
const db        = require('./db');
const previews  = require('./previews');
const village   = require('./village');
const companies = require('./companies');
const Core      = require('./friendCore');
const { dayOf, dayEnd } = require('./filons');

const KEY = 'friends', REQ_RE = /^[A-Za-z0-9_-]{8,64}$/, DAY = 86_400_000;
const SEARCH_MIN = 2, SEARCH_MAX = 6, LOG_SHOWN = 30;
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class FriendError extends Error { constructor(status, code, message, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; } }
const fail = (status, code, message, extra) => { throw new FriendError(status, code, message, extra); };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS friend_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT
    );
    -- Amitié = DEUX lignes, une par sens : un compte effacé n'en laisse jamais qu'une, donc plus aucune amitié
    CREATE TABLE IF NOT EXISTS friend_links (
      user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL CHECK (friend_id <> user_id), since_ms INTEGER NOT NULL, PRIMARY KEY (user_id, friend_id)
    );
    CREATE TABLE IF NOT EXISTS friend_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL CHECK (friend_id <> user_id),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')), created_ms INTEGER NOT NULL, responded_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_friend_requests_one ON friend_requests (user_id, friend_id) WHERE status = 'pending';
    CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests (user_id, created_ms);
    CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests (friend_id, status);
    CREATE TABLE IF NOT EXISTS friend_blocks (
      user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL, created_ms INTEGER NOT NULL, PRIMARY KEY (user_id, friend_id)
    );
    CREATE TABLE IF NOT EXISTS friend_prefs (
      user_id INTEGER PRIMARY KEY, visits INTEGER NOT NULL DEFAULT 1, seen_help INTEGER NOT NULL DEFAULT 0, bell_help INTEGER NOT NULL DEFAULT 0, bell_request INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS friend_helps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL,               -- donneur, propriétaire du chantier
      day TEXT NOT NULL, pair TEXT NOT NULL, kind TEXT NOT NULL, site TEXT NOT NULL, type TEXT, target INTEGER,
      planned_ms INTEGER NOT NULL, before_ms INTEGER NOT NULL, after_ms INTEGER NOT NULL, saved_ms INTEGER NOT NULL CHECK (saved_ms > 0),
      request_id TEXT NOT NULL, created_ms INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_friend_helps_pair ON friend_helps (day, pair);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_friend_helps_req ON friend_helps (user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_friend_helps_owner ON friend_helps (friend_id, site);
    -- Journal d'audit : ni pseudo ni adresse, empreinte seulement
    CREATE TABLE IF NOT EXISTS friend_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, from_id INTEGER, to_id INTEGER, details TEXT, actor TEXT, ip_hash TEXT, created_ms INTEGER NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS trg_friend_log_no_update BEFORE UPDATE ON friend_log BEGIN SELECT RAISE(ABORT, 'friend_log est en ajout seul (#247)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_friend_log_no_delete BEFORE DELETE ON friend_log BEGIN SELECT RAISE(ABORT, 'friend_log est en ajout seul (#247)'); END;
  `);
}
const _log = (action, from, to = null, { details = null, actor = null, ip = null } = {}) => conn().prepare('INSERT INTO friend_log (action, from_id, to_id, details, actor, ip_hash, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(action, from, to, details && JSON.stringify(details), actor, companies.ipHash(ip), _now());

// ── Accès et réglages ────────────────────────────────────────────────────────────

const open = userId => { try { return previews.access(KEY, userId).allowed === true; } catch (_) { return false; } };
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
const _suspended = userId => { try { return !!conn().prepare("SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1").get(userId, _now()); } catch (_) { return false; } };
function _must(userId, { act = true } = {}) {
  if (!open(userId)) fail(404, 'friends_off', 'Fonctionnalité indisponible.');
  if (act && _suspended(userId)) fail(403, 'suspended', 'Ton compte est suspendu pour le moment.');
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM friend_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { ...Core.DEFAULTS, ...d, kinds: { ...Core.DEFAULTS.kinds, ...d.kinds }, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Réglages bornés et journalisés. Une aide déjà donnée n'est jamais recalculée. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const was = settings(), next = {}, changes = {};
  for (const [k, [lo, hi]] of Object.entries(Core.LIMITS)) {
    const v = input[k] === undefined ? was[k] : input[k];
    if (!Number.isInteger(v) || v < lo || v > hi) fail(400, 'bad_setting', `${k} : entier de ${lo} à ${hi}.`);
    next[k] = v; if (v !== was[k]) changes[k] = [was[k], v];
  }
  const bool = (v, d, label) => { if (v === undefined) return d; if (typeof v !== 'boolean') fail(400, 'bad_setting', `${label} : oui ou non.`); return v; };
  for (const k of ['visits', 'helps']) { next[k] = bool(input[k], was[k], k); if (next[k] !== was[k]) changes[k] = [was[k], next[k]]; }
  next.kinds = Object.fromEntries(Core.KINDS.map(k => [k, bool(input.kinds?.[k], was.kinds[k], k)]));
  for (const k of Core.KINDS) if (next.kinds[k] !== was.kinds[k]) changes[`kinds.${k}`] = [was.kinds[k], next.kinds[k]];
  if (!Object.keys(changes).length) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO friend_settings (id, data, updated_by) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    _log('settings', null, null, { details: changes, actor });
  });
  return { changed: true };
}

// ── Lectures ─────────────────────────────────────────────────────────────────────

const _count = (sql, ...a) => conn().prepare(sql).get(...a).n;
const _user = name => conn().prepare(`SELECT id, username FROM users WHERE lower(username) = lower(?) AND ${db.NOT_QA('id')}`).get(String(name ?? '').trim().slice(0, 60)) ?? null;
const _name = id => conn().prepare('SELECT username FROM users WHERE id = ?').get(id)?.username ?? null;
const areFriends = (a, b) => _count('SELECT COUNT(*) n FROM friend_links WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', a, b, b, a) === 2;
const _friendCount = id => _count('SELECT COUNT(*) n FROM friend_links l JOIN users u ON u.id = l.friend_id WHERE l.user_id = ?', id);
const _blocked = (by, who) => !!conn().prepare('SELECT 1 FROM friend_blocks WHERE user_id = ? AND friend_id = ?').get(by, who);
const _prefs = id => conn().prepare('SELECT * FROM friend_prefs WHERE user_id = ?').get(id) ?? { visits: 1, seen_help: 0, bell_help: 0, bell_request: 0 };
const _setPref = (id, col, v) => { conn().prepare('INSERT OR IGNORE INTO friend_prefs (user_id) VALUES (?)').run(id); conn().prepare(`UPDATE friend_prefs SET ${col} = ? WHERE user_id = ?`).run(v, id); };
const _pending = (from, to) => conn().prepare("SELECT * FROM friend_requests WHERE user_id = ? AND friend_id = ? AND status = 'pending'").get(from, to) ?? null;
const _pair = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
/** Joueur visé, jamais soi-même. */
function _target(userId, username) {
  const u = _user(username);
  if (!u) fail(404, 'unknown_user', 'Aucun joueur avec ce pseudo.');
  if (u.id === userId) fail(400, 'self', 'C\'est toi !');
  return u;
}
/** Blocs manuels validés, toutes saisons (même définition que le classement). */
const _blocks = id => _count('SELECT COALESCE(SUM(MIN(COALESCE(effective_manual_blocks, 0), manual_blocks)), 0) n FROM season_rankings WHERE user_id = ?', id);

function _quota(userId, now = _now()) {
  const day = dayOf(now);
  return { day, given: _count('SELECT COUNT(*) n FROM friend_helps WHERE user_id = ? AND day = ?', userId, day), received: _count('SELECT COUNT(*) n FROM friend_helps WHERE friend_id = ? AND day = ?', userId, day) };
}
/** Chantiers aidables du village réel de `ownerId`, avec leurs aides. Vide si le village n'est pas public pour ce compte. */
function _sites(ownerId, s, now) {
  const rows = new Map(conn().prepare('SELECT site, COUNT(*) n, SUM(saved_ms) saved, MAX(planned_ms) planned FROM friend_helps WHERE friend_id = ? GROUP BY site').all(ownerId).map(r => [r.site, r]));
  return village.worksOf(ownerId, now).filter(w => s.kinds[w.kind]).map(w => {
    const h = rows.get(w.key), left = w.endsAt - now, planned = Math.max(h?.planned ?? 0, w.endsAt - w.startedAt + (h?.saved ?? 0));
    return { ...w, left, planned, helped: h?.n ?? 0, savedMs: h?.saved ?? 0, gain: Core.gain(planned, left, s) };
  });
}
/** Raison du refus d'une aide, ou null. Ordre : compte, puis limites. */
function _why(userId, ownerId, site, s, mine, theirs) {
  if (!s.helps) return 'helps_off';
  if (_blocks(userId) < s.minHelperBlocks) return 'beginner';
  return Core.limit({ left: site.left, site: site.helped, received: theirs.received, given: mine.given, pair: !!conn().prepare('SELECT 1 FROM friend_helps WHERE day = ? AND pair = ?').get(mine.day, _pair(userId, ownerId)) }, s);
}
/** L'hôte est-il visitable par cet ami ? null ou la raison. */
function _closed(ownerId, s) {
  if (!s.visits) return 'visits_off';
  if (!_prefs(ownerId).visits || !open(ownerId) || _suspended(ownerId)) return 'visit_closed';
  return village.worksOf(ownerId) ? null : 'no_village';
}

function _helpLog(userId) {
  return conn().prepare(`SELECT h.*, u.username FROM friend_helps h LEFT JOIN users u ON u.id = CASE WHEN h.user_id = ? THEN h.friend_id ELSE h.user_id END
    WHERE h.user_id = ? OR h.friend_id = ? ORDER BY h.id DESC LIMIT ?`).all(userId, userId, userId, LOG_SHOWN)
    .map(h => ({ dir: h.user_id === userId ? 'out' : 'in', username: h.username, at: h.created_ms, kind: h.kind, names: h.type ? village.namesOf(h.type) : null, level: h.kind === 'upgrade' ? h.target : null, savedMs: h.saved_ms }));
}

/** Compteurs légers : demandes reçues et aides reçues pas encore vues (bulle du village, Profil). null = fermé. */
function summary(userId) {
  if (!open(userId)) return null;
  return { pending: _count("SELECT COUNT(*) n FROM friend_requests r JOIN users u ON u.id = r.user_id WHERE r.friend_id = ? AND r.status = 'pending'", userId),
    helps: _count('SELECT COUNT(*) n FROM friend_helps WHERE friend_id = ? AND id > ?', userId, _prefs(userId).seen_help) };
}

function stateFor(userId) {
  _must(userId, { act: false });
  const now = _now(), s = settings(), q = _quota(userId, now), p = _prefs(userId);
  const list = (sql, ...a) => conn().prepare(sql).all(...a);
  let reports = false; try { reports = require('./beta').getSettings().reportsEnabled === true; } catch (_) { reports = false; }
  return {
    mode: null, now, prefs: { visits: !!p.visits }, reports, suspended: _suspended(userId),
    friends: list(`SELECT u.id, u.username, l.since_ms FROM friend_links l JOIN friend_links b ON b.user_id = l.friend_id AND b.friend_id = l.user_id JOIN users u ON u.id = l.friend_id WHERE l.user_id = ? ORDER BY lower(u.username)`, userId)
      .map(u => {
        const closed = _closed(u.id, s), sites = closed ? [] : _sites(u.id, s, now).filter(x => x.left > 0), theirs = sites.length ? _quota(u.id, now) : null;
        return { username: u.username, since: u.since_ms, closed, works: sites.length, helpable: sites.filter(x => !_why(userId, u.id, x, s, q, theirs)).length };
      }),
    incoming: list("SELECT u.username, r.created_ms at FROM friend_requests r JOIN users u ON u.id = r.user_id WHERE r.friend_id = ? AND r.status = 'pending' ORDER BY r.id DESC", userId),
    outgoing: list("SELECT u.username, r.created_ms at FROM friend_requests r JOIN users u ON u.id = r.friend_id WHERE r.user_id = ? AND r.status = 'pending' ORDER BY r.id DESC", userId),
    blocked: list('SELECT u.username FROM friend_blocks b JOIN users u ON u.id = b.friend_id WHERE b.user_id = ? ORDER BY lower(u.username)', userId).map(r => r.username),
    quota: { given: q.given, givenMax: s.givenPerDay, received: q.received, receivedMax: s.receivedPerDay, perSite: s.perSite, pct: s.pct, capMin: s.capMin, resetMs: dayEnd(now) - now,
      asked: _askedToday(userId, now), askMax: s.requestsPerDay, max: s.maxFriends },
    unseen: summary(userId).helps, log: _helpLog(userId),
  };
}

// ── Amis ─────────────────────────────────────────────────────────────────────────

/** Suggestions : début de pseudo, pseudo seul. Bloqués (dans un sens ou l'autre) et suspendus absents, sans le dire. */
function search(userId, q) {
  _must(userId);
  const term = String(q ?? '').trim().toLowerCase().slice(0, 40);
  if (term.length < SEARCH_MIN) return { players: [] };
  const players = [];
  for (const u of conn().prepare(`SELECT id, username FROM users WHERE username LIKE ? ESCAPE '\\' AND id <> ? AND ${db.NOT_QA('id')} ORDER BY length(username), username LIMIT 30`).all(`${term.replace(/[\\%_]/g, x => `\\${x}`)}%`, userId)) {
    if (_blocked(userId, u.id) || _blocked(u.id, userId) || _suspended(u.id)) continue;
    players.push({ username: u.username, status: areFriends(userId, u.id) ? 'friend' : _pending(userId, u.id) ? 'asked' : _pending(u.id, userId) ? 'asks' : null });
    if (players.length >= SEARCH_MAX) break;
  }
  return { players };
}

const _dayStart = now => dayEnd(now) - 26 * 3_600_000;   // borne large, le jour exact est vérifié ligne à ligne
const _askedToday = (userId, now) => { const d = dayOf(now); return conn().prepare('SELECT created_ms FROM friend_requests WHERE user_id = ? AND created_ms >= ?').all(userId, _dayStart(now)).filter(r => dayOf(r.created_ms) === d).length; };
function _link(a, b, now, s) {
  for (const id of [a, b]) if (_friendCount(id) >= s.maxFriends) fail(409, 'friends_full', `Au plus ${s.maxFriends} amis par joueur.`, { max: s.maxFriends });
  const ins = conn().prepare('INSERT OR IGNORE INTO friend_links (user_id, friend_id, since_ms) VALUES (?, ?, ?)');
  ins.run(a, b, now); ins.run(b, a, now);
}

function request(userId, { username } = {}, { ip } = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const s = settings(), now = _now(), u = _target(userId, username);
    if (_blocked(userId, u.id)) fail(409, 'you_blocked', 'Débloque d\'abord ce joueur.');
    if (areFriends(userId, u.id)) fail(409, 'already_friends', 'Vous êtes déjà amis.');
    if (_pending(userId, u.id)) fail(409, 'already_asked', 'Demande déjà envoyée.');
    const theirs = _pending(u.id, userId);
    if (theirs) { _accept(userId, theirs, now, s, ip); return { accepted: true }; }   // les deux le veulent : amis tout de suite
    // Bloqué, refusé récemment ou boîte pleine : une seule réponse, qui ne dit pas pourquoi
    const refused = conn().prepare("SELECT 1 FROM friend_requests WHERE user_id = ? AND friend_id = ? AND status = 'declined' AND responded_ms > ?").get(userId, u.id, now - s.retryDays * DAY);
    const inbox = _count("SELECT COUNT(*) n FROM friend_requests WHERE friend_id = ? AND status = 'pending'", u.id);
    if (refused || _blocked(u.id, userId) || _suspended(u.id) || !open(u.id) || inbox >= s.maxPendingIn) fail(409, 'unavailable', 'Impossible d\'inviter ce joueur pour le moment.');
    if (_friendCount(userId) >= s.maxFriends) fail(409, 'friends_full', `Au plus ${s.maxFriends} amis par joueur.`, { max: s.maxFriends });
    if (_askedToday(userId, now) >= s.requestsPerDay) fail(429, 'ask_day', `Au plus ${s.requestsPerDay} demandes par jour.`, { max: s.requestsPerDay });
    if (_count("SELECT COUNT(*) n FROM friend_requests WHERE user_id = ? AND status = 'pending'", userId) >= s.maxPendingOut) fail(429, 'ask_pending', `Au plus ${s.maxPendingOut} demandes en attente.`, { max: s.maxPendingOut });
    conn().prepare('INSERT INTO friend_requests (user_id, friend_id, created_ms) VALUES (?, ?, ?)').run(userId, u.id, now);
    _log('request', userId, u.id, { ip });
    return { asked: true };
  });
}
const _close = (id, status, now) => conn().prepare("UPDATE friend_requests SET status = ?, responded_ms = ? WHERE id = ? AND status = 'pending'").run(status, now, id).changes === 1;
function _accept(userId, r, now, s, ip) { _link(r.user_id, r.friend_id, now, s); _close(r.id, 'accepted', now); _log('accept', userId, r.user_id, { ip }); }
/** Demande encore en attente, dans le bon sens ; sinon refus neutre (déjà répondue ailleurs, annulée). */
function _answer(userId, username, mine, fn) {
  return db.runTransaction(() => {
    const u = _target(userId, username), r = mine ? _pending(userId, u.id) : _pending(u.id, userId);
    if (!r) fail(409, 'request_gone', 'Cette demande n\'est plus en attente.');
    fn(r, _now(), u); return {};
  });
}
const accept = (userId, { username } = {}, { ip } = {}) => { _must(userId); return _answer(userId, username, false, (r, now) => _accept(userId, r, now, settings(), ip)); };
const decline = (userId, { username } = {}) => { _must(userId, { act: false }); return _answer(userId, username, false, (r, now) => { _close(r.id, 'declined', now); _log('decline', userId, r.user_id); }); };
const cancel = (userId, { username } = {}) => { _must(userId, { act: false }); return _answer(userId, username, true, (r, now) => { _close(r.id, 'cancelled', now); _log('cancel', userId, r.friend_id); }); };
const _unlink = (a, b) => conn().prepare('DELETE FROM friend_links WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').run(a, b, b, a).changes;
function remove(userId, { username } = {}) {
  _must(userId, { act: false });
  return db.runTransaction(() => { const u = _target(userId, username); if (!_unlink(userId, u.id)) fail(409, 'not_friends', 'Vous n\'êtes plus amis.'); _log('remove', userId, u.id); return {}; });
}
/** Blocage : amitié et demandes en cours disparaissent ; l'autre joueur n'en est pas informé. */
function block(userId, { username } = {}) {
  _must(userId, { act: false });
  return db.runTransaction(() => {
    const u = _target(userId, username), now = _now();
    _unlink(userId, u.id);
    for (const r of [_pending(userId, u.id), _pending(u.id, userId)]) if (r) _close(r.id, r.user_id === userId ? 'cancelled' : 'declined', now);
    if (conn().prepare('INSERT OR IGNORE INTO friend_blocks (user_id, friend_id, created_ms) VALUES (?, ?, ?)').run(userId, u.id, now).changes) _log('block', userId, u.id);
    return {};
  });
}
function unblock(userId, { username } = {}) {
  _must(userId, { act: false });
  return db.runTransaction(() => { const u = _target(userId, username); if (conn().prepare('DELETE FROM friend_blocks WHERE user_id = ? AND friend_id = ?').run(userId, u.id).changes) _log('unblock', userId, u.id); return {}; });
}
/** Signalement : retours bêta existants (panel seulement), un par joueur visé et par jour. */
function report(userId, { username, reason } = {}) {
  _must(userId);
  const u = _target(userId, username), why = String(reason ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (why.length < 5) fail(400, 'bad_reason', 'Explique en quelques mots (5 caractères minimum).');
  if (conn().prepare("SELECT 1 FROM friend_log WHERE action = 'report' AND from_id = ? AND to_id = ? AND created_ms > ?").get(userId, u.id, _now() - DAY)) fail(429, 'already_reported', 'Tu as déjà signalé ce joueur aujourd\'hui.');
  const beta = require('./beta');
  if (!beta.getSettings().reportsEnabled) fail(409, 'reports_off', 'Les signalements sont fermés pour le moment.');
  return db.runTransaction(() => { const r = beta.createReport(userId, { step: 'Amis — signalement d\'un joueur', observed: `Joueur signalé : ${u.username}. Motif : ${why}` }); _log('report', userId, u.id, { details: { report: Number(r.id) } }); return { reported: true }; });
}
function setPrefs(userId, { visits } = {}) {
  _must(userId, { act: false });
  if (typeof visits !== 'boolean') fail(400, 'bad_pref', 'Réglage invalide.');
  _setPref(userId, 'visits', visits ? 1 : 0);
  return {};
}
/** Coups de main reçus : vus. */
function seen(userId) {
  _must(userId, { act: false });
  const top = _count('SELECT COALESCE(MAX(id), 0) n FROM friend_helps WHERE friend_id = ?', userId);
  if (top > _prefs(userId).seen_help) _setPref(userId, 'seen_help', top);
  return {};
}

// ── Visite et coup de main ───────────────────────────────────────────────────────

/** Ami mutuel dont le village est ouvert ; sinon refus. Même réponse pour un inconnu et un joueur qui n'est pas ami. */
function _host(userId, username, s) {
  const u = _user(username);
  if (!u || u.id === userId || !areFriends(userId, u.id)) fail(403, 'not_friends', 'Ce village est réservé à ses amis.');
  const closed = _closed(u.id, s);
  if (closed) fail(403, closed, closed === 'no_village' ? 'Ce joueur n\'a pas encore de village.' : 'Ce village est fermé aux visites.');
  return u;
}
const _siteView = (userId, ownerId, x, s, mine, theirs) => ({ key: x.key, kind: x.kind, names: x.type ? village.namesOf(x.type) : null, type: x.type, buildingKind: x.buildingKind, level: x.level, px: x.px, py: x.py,
  leftMs: x.left, plannedMs: x.planned, helped: x.helped, helpedMax: s.perSite, gainMs: x.gain, why: _why(userId, ownerId, x, s, mine, theirs) });
/** Village d'un ami : lecture seule, aucune écriture. */
function visit(userId, username) {
  _must(userId);
  const s = settings(), now = _now(), u = _host(userId, username, s), mine = _quota(userId, now), theirs = _quota(u.id, now);
  return { now, username: u.username, ...village.visitView(u.id, now), works: _sites(u.id, s, now).filter(x => x.left > 0).map(x => _siteView(userId, u.id, x, s, mine, theirs)),
    quota: { given: mine.given, givenMax: s.givenPerDay, received: theirs.received, receivedMax: s.receivedPerDay, resetMs: dayEnd(now) - now, minBlocks: s.minHelperBlocks } };
}

const WHY = { helps_off: 'Les coups de main sont en pause.', beginner: 'Casse encore quelques blocs à la main avant d\'aider.', site_done: 'Ce chantier vient de se terminer.', pair_today: 'Un seul coup de main par jour entre vous deux.',
  given_max: 'Tu as donné tous tes coups de main du jour.', received_max: 'Ton ami a reçu tous ses coups de main du jour.', site_max: 'Ce chantier a reçu toute l\'aide possible.' };
/** Un coup de main. Tout est relu dans la transaction : amitié, réglage, échéance, limites. Même clé → même résultat, rien de plus. */
function help(userId, { username, site, requestId } = {}, { ip } = {}) {
  _must(userId);
  if (!REQ_RE.test(String(requestId ?? ''))) fail(400, 'bad_request_id', 'Clé de requête invalide.');
  return db.runTransaction(() => {
    const done = conn().prepare('SELECT * FROM friend_helps WHERE user_id = ? AND request_id = ?').get(userId, requestId);
    if (done) return { duplicate: true, helped: { savedMs: done.saved_ms, beforeMs: done.before_ms - done.created_ms, afterMs: done.after_ms - done.created_ms, finished: done.after_ms <= done.created_ms } };
    const s = settings(), now = _now(), u = _host(userId, username, s), x = _sites(u.id, s, now).find(v => v.key === String(site ?? ''));
    if (!x) fail(409, 'site_done', WHY.site_done);
    const mine = _quota(userId, now), why = _why(userId, u.id, x, s, mine, _quota(u.id, now));
    if (why) fail(409, why, WHY[why]);
    const after = village.shorten(u.id, x.key, x.gain, now);
    if (after == null) fail(409, 'site_done', WHY.site_done);
    conn().prepare(`INSERT INTO friend_helps (user_id, friend_id, day, pair, kind, site, type, target, planned_ms, before_ms, after_ms, saved_ms, request_id, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, u.id, mine.day, _pair(userId, u.id), x.kind, x.key, x.type, x.level, x.planned, x.endsAt, after, x.endsAt - after, requestId, now);
    _log('help', userId, u.id, { ip, details: { site: x.key, savedMs: x.endsAt - after } });
    db.logUserEvent(u.id, 'village_help_received', { site: x.key, kind: x.kind, savedMs: x.endsAt - after, endsAt: after });
    return { helped: { savedMs: x.endsAt - after, beforeMs: x.left, afterMs: after - now, finished: after <= now } };
  });
}
/** Temps déjà gagné par chantier (clé → ms), pour les écrans du propriétaire. */
const savedMap = ownerId => Object.fromEntries(conn().prepare('SELECT site, SUM(saved_ms) ms FROM friend_helps WHERE friend_id = ? GROUP BY site').all(ownerId).map(r => [r.site, r.ms]));

// ── Avis de la cloche (#191) ─────────────────────────────────────────────────────

/** Demandes et aides non vues : un avis de chaque au plus, qui disparaît quand il n'a plus d'objet. */
function notices(userId) {
  const n = summary(userId); if (!n) return [];
  const p = _prefs(userId), out = [], top = (sql) => _count(sql, userId);
  if (n.pending) { const id = top("SELECT COALESCE(MAX(id), 0) n FROM friend_requests WHERE friend_id = ? AND status = 'pending'"); out.push({ id: `friend_request:${id}`, friends: 'request', count: n.pending, read: id <= p.bell_request }); }
  if (n.helps) { const id = top('SELECT COALESCE(MAX(id), 0) n FROM friend_helps WHERE friend_id = ?'); out.push({ id: `friend_help:${id}`, friends: 'help', count: n.helps, read: id <= p.bell_help }); }
  return out;
}
function markNotices(userId, ids) {
  const own = new Set(notices(userId).map(n => n.id));   // seulement ce qui existe vraiment pour ce compte
  for (const raw of ids) { const m = /^friend_(request|help):(\d+)$/.exec(String(raw)); if (m && own.has(m[0])) _setPref(userId, `bell_${m[1]}`, Number(m[2])); }
}

// ── Admin ────────────────────────────────────────────────────────────────────────

function adminView() {
  const now = _now(), day = dayOf(now), week = now - 7 * DAY;
  const named = r => ({ ...r, from: r.from_id && (_name(r.from_id) ?? `#${r.from_id}`), to: r.to_id && (_name(r.to_id) ?? `#${r.to_id}`) });
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: Core.LIMITS, kinds: Core.KINDS,
    totals: { friendships: _count('SELECT COUNT(*) n FROM friend_links') / 2, pending: _count("SELECT COUNT(*) n FROM friend_requests WHERE status = 'pending'"), blocks: _count('SELECT COUNT(*) n FROM friend_blocks'), closed: _count('SELECT COUNT(*) n FROM friend_prefs WHERE visits = 0'),
      helps: _count('SELECT COUNT(*) n FROM friend_helps'), helpsToday: _count('SELECT COUNT(*) n FROM friend_helps WHERE day = ?', day), savedMin: Math.round(_count('SELECT COALESCE(SUM(saved_ms), 0) n FROM friend_helps') / 60_000) },
    helps: conn().prepare('SELECT user_id from_id, friend_id to_id, kind, type, target, planned_ms, before_ms, after_ms, saved_ms, created_ms at FROM friend_helps ORDER BY id DESC LIMIT 50').all().map(named),
    // Signal seulement : même empreinte d'adresse des deux côtés sur 7 jours (famille, bureau et école compris)
    sameAddress: conn().prepare(`SELECT h.from_id, h.to_id, COUNT(*) n FROM friend_log h WHERE h.action = 'help' AND h.created_ms > ? AND h.ip_hash IS NOT NULL
      AND EXISTS (SELECT 1 FROM friend_log o WHERE o.from_id = h.to_id AND o.ip_hash = h.ip_hash AND o.created_ms > ?) GROUP BY h.from_id, h.to_id ORDER BY n DESC LIMIT 30`).all(week, week).map(named),
    log: conn().prepare('SELECT action, from_id, to_id, details, actor, created_ms at FROM friend_log ORDER BY id DESC LIMIT 80').all().map(named) };
}

const OPENING = { id: 'issue247-friends-public-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#247) : amis, visites de villages et coups de main, bêta réelle pour tous les inscrits' };
/** Ouvre la fonctionnalité une seule fois, et seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_friends', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[amis] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[amis] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

// ── Routes ───────────────────────────────────────────────────────────────────────

/** GET /api/friends, /search?q=, /visit?u= ; POST /api/friends/<action> (réponse : `friends` = état à jour). 401 invité, 404 fermé. */
function register(app, { limit, requireAdmin, actorOf }) {
  const send = (res, err, label) => {
    if (err instanceof FriendError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    console.error(`[${label}]`, err); return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const route = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(req.session.userId, req.body ?? {}, req)); } catch (err) { return send(res, err, `${method.toUpperCase()} ${path}`); }
  });
  const text = v => (typeof v === 'string' ? v : '');
  route('get', '/api/friends', limit.companies, uid => stateFor(uid));
  route('get', '/api/friends/search', limit.companySearch, (uid, b, req) => search(uid, text(req.query.q)));
  route('get', '/api/friends/visit', limit.companies, (uid, b, req) => visit(uid, text(req.query.u)));
  for (const [k, fn] of Object.entries({ request, accept, decline, cancel, remove, block, unblock, report, prefs: setPrefs, seen })) {
    route('post', `/api/friends/${k}`, limit.companies, (uid, b, req) => ({ ok: true, result: fn(uid, b, { ip: req.ip }), friends: stateFor(uid) }));
  }
  route('post', '/api/friends/help', limit.companies, (uid, b, req) => {
    const r = help(uid, b, { ip: req.ip });
    let v = null; try { v = visit(uid, text(b.username)); } catch (_) { v = null; }
    return { ok: true, ...r, visit: v };
  });
  app.get('/api/admin/friends', requireAdmin, (req, res) => { res.setHeader('Cache-Control', 'no-store'); try { res.json(adminView()); } catch (err) { send(res, err, 'GET /api/admin/friends'); } });
  app.put('/api/admin/friends', requireAdmin, (req, res) => { res.setHeader('Cache-Control', 'no-store'); try { const r = updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...adminView() }); } catch (err) { send(res, err, 'PUT /api/admin/friends'); } });
}

module.exports = { KEY, OPENING, FriendError, init, applyOpening, isPublic, open, settings, updateSettings, areFriends, search, request, accept, decline, cancel, remove, block, unblock, report, setPrefs, seen, summary, stateFor, visit, help, savedMap, notices, markNotices, adminView, register, _setNow };
