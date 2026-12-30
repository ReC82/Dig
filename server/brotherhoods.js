'use strict';
/**
 * brotherhoods.js — Confréries (#248, GO du propriétaire du 29/12/2026) : petits groupes coopératifs de 2 à 6 et chantier hebdomadaire.
 *
 *   - GROUPE : une confrérie par joueur, création gratuite, invitation par pseudo public, chef et membres. Aucun lien avec les Compagnies (duo de saison, #82)
 *     ni avec le classement. Être membre ne donne aucun droit de visite : seule l'amitié (#247) le donne.
 *   - SEMAINE : du lundi 00:00 au dimanche 24:00, Europe/Brussels (même jour que les amis et les Épreuves). Une ligne `brotherhood_plays` par compte et par
 *     semaine (clé primaire) : jamais deux confréries, ni équipe et voie seule, dans la même semaine.
 *   - LANCEMENT : seuls les membres qui ont dit « je participe » comptent. Le chef lance ; après `launchWaitHours`, n'importe quel participant prêt le peut.
 *     Une inscription prise pour la semaine suivante part seule le lundi (2 prêts au moins ; un seul prêt : voie seule). N et le barème sont figés là.
 *   - POINTS : écrits par le serveur au moment d'une action réelle (credit), dans la transaction de cette action, une fois par jour et par action. Le navigateur
 *     n'envoie aucun compteur. Essais, Auto-Dig et Digling de recette n'y arrivent jamais.
 *   - DROITS : déduits de lignes jamais modifiées (points, barème figé, total du chantier) : un départ, une exclusion ou une dissolution ne retire rien, et le
 *     joueur sorti continue seul avec ses points. `brotherhood_claims` (compte, semaine, palier) empêche tout second lot.
 *   - DRAPEAU `brotherhoods` (#131) : OFF = tout disparaît et plus aucun point ; groupes, points et lots dus conservés.
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const companies = require('./companies');
const Core      = require('./brotherhoodCore');
const { dayOf, dayEnd, itemsView } = require('./filons');

const KEY = 'brotherhoods', DAY = 86_400_000, H = 3_600_000, SEARCH_MIN = 2, SEARCH_MAX = 6, LOG_SHOWN = 30, WEEKS_BACK = 12;
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class BrotherhoodError extends Error { constructor(status, code, message, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; } }
const fail = (status, code, message, extra) => { throw new BrotherhoodError(status, code, message, extra); };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS brotherhood_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS brotherhoods (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL, chief_id INTEGER NOT NULL, created_by INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dissolved')), created_ms INTEGER NOT NULL, ended_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brotherhoods_name ON brotherhoods (name_key) WHERE status = 'active';
    CREATE TABLE IF NOT EXISTS brotherhood_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, user_id INTEGER NOT NULL, joined_ms INTEGER NOT NULL, left_ms INTEGER, left_how TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brotherhood_members_one ON brotherhood_members (user_id) WHERE left_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_brotherhood_members_group ON brotherhood_members (group_id, left_ms);
    CREATE TABLE IF NOT EXISTS brotherhood_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, from_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')), created_ms INTEGER NOT NULL, responded_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brotherhood_invites_one ON brotherhood_invites (group_id, user_id) WHERE status = 'pending';
    CREATE INDEX IF NOT EXISTS idx_brotherhood_invites_to ON brotherhood_invites (user_id, status);
    -- Chantier commun d'une semaine : créé au lancement, N et barème figés ; \`points\` ne baisse jamais
    CREATE TABLE IF NOT EXISTS brotherhood_sites (
      group_id INTEGER NOT NULL, week TEXT NOT NULL, n INTEGER NOT NULL CHECK (n >= 2), points INTEGER NOT NULL DEFAULT 0, goal INTEGER NOT NULL, rules TEXT NOT NULL,
      started_ms INTEGER NOT NULL, done_ms INTEGER, PRIMARY KEY (group_id, week)
    );
    -- Choix d'un compte pour une semaine : une seule ligne, donc une seule voie et un seul groupe
    CREATE TABLE IF NOT EXISTS brotherhood_plays (
      user_id INTEGER NOT NULL, week TEXT NOT NULL, mode TEXT NOT NULL CHECK (mode IN ('team', 'solo')), group_id INTEGER, state TEXT NOT NULL CHECK (state IN ('ready', 'active')),
      created_ms INTEGER NOT NULL, started_ms INTEGER, left_ms INTEGER, rules TEXT, PRIMARY KEY (user_id, week)
    );
    CREATE INDEX IF NOT EXISTS idx_brotherhood_plays_group ON brotherhood_plays (group_id, week);
    CREATE TABLE IF NOT EXISTS brotherhood_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, week TEXT NOT NULL, day TEXT NOT NULL, action TEXT NOT NULL,
      group_id INTEGER, created_ms INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brotherhood_points_one ON brotherhood_points (user_id, day, action);
    CREATE INDEX IF NOT EXISTS idx_brotherhood_points_week ON brotherhood_points (user_id, week);
    CREATE INDEX IF NOT EXISTS idx_brotherhood_points_group ON brotherhood_points (group_id, week);
    CREATE TABLE IF NOT EXISTS brotherhood_claims (
      user_id INTEGER NOT NULL, week TEXT NOT NULL, tier INTEGER NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), via TEXT NOT NULL, created_ms INTEGER NOT NULL,
      PRIMARY KEY (user_id, week, tier)
    );
    -- Blocs manuels validés : repère de la saison, puis total du jour pendant un chantier
    CREATE TABLE IF NOT EXISTS brotherhood_cursor (user_id INTEGER PRIMARY KEY, season_id INTEGER, last_validated INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS brotherhood_blocks (user_id INTEGER NOT NULL, day TEXT NOT NULL, blocks INTEGER NOT NULL, PRIMARY KEY (user_id, day));
    CREATE TABLE IF NOT EXISTS brotherhood_prefs (user_id INTEGER PRIMARY KEY, bell_invite INTEGER NOT NULL DEFAULT 0, bell_lot TEXT);
    -- Journal d'audit : ni pseudo ni adresse, empreinte seulement
    CREATE TABLE IF NOT EXISTS brotherhood_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, group_id INTEGER, from_id INTEGER, to_id INTEGER, details TEXT, actor TEXT, ip_hash TEXT, created_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_brotherhood_log_group ON brotherhood_log (group_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_brotherhood_log_no_update BEFORE UPDATE ON brotherhood_log BEGIN SELECT RAISE(ABORT, 'brotherhood_log est en ajout seul (#248)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_brotherhood_log_no_delete BEFORE DELETE ON brotherhood_log BEGIN SELECT RAISE(ABORT, 'brotherhood_log est en ajout seul (#248)'); END;
  `);
}
const run = (sql, ...a) => conn().prepare(sql).run(...a);
const one = (sql, ...a) => conn().prepare(sql).get(...a) ?? null;
const all = (sql, ...a) => conn().prepare(sql).all(...a);
const _count = (sql, ...a) => conn().prepare(sql).get(...a).n;
const _log = (action, groupId, from, to = null, { details = null, actor = null, ip = null, at = _now() } = {}) =>
  run('INSERT INTO brotherhood_log (action, group_id, from_id, to_id, details, actor, ip_hash, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', action, groupId, from, to, details && JSON.stringify(details), actor, companies.ipHash(ip), at);

// ── Semaine (lundi 00:00, Europe/Brussels) ───────────────────────────────────────

const _shift = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const _dayStart = day => dayEnd(Date.parse(`${_shift(day, -1)}T12:00:00Z`));
function weekOf(ms) { const d = dayOf(ms); return _shift(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7)); }
const nextWeek = week => _shift(week, 7);

// ── Accès et réglages ────────────────────────────────────────────────────────────

const open = userId => { try { return previews.access(KEY, userId).allowed === true; } catch (_) { return false; } };
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
const _suspended = userId => { try { return !!one("SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1", userId, _now()); } catch (_) { return false; } };
function _must(userId, { act = true } = {}) {
  if (!open(userId)) fail(404, 'brotherhoods_off', 'Fonctionnalité indisponible.');
  if (act && _suspended(userId)) fail(403, 'suspended', 'Ton compte est suspendu pour le moment.');
}
function settings() {
  let r = null;
  try { r = one('SELECT * FROM brotherhood_settings WHERE id = 1'); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { ...Core.DEFAULTS, ...d, actions: { ...Core.DEFAULTS.actions, ...d.actions }, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Réglages proposés, complétés par les réglages actuels et vérifiés. */
function _merge(input) {
  const was = settings(), next = {};
  for (const k of [...Object.keys(Core.LIMITS), ...Core.TIER_LISTS, 'lots']) next[k] = input[k] === undefined ? was[k] : input[k];
  next.actions = Object.fromEntries(Object.keys(Core.DEFAULTS.actions).map(k => { const v = input.actions?.[k]; if (v !== undefined && typeof v !== 'boolean') fail(400, 'bad_setting', `${k} : oui ou non.`); return [k, v ?? was.actions[k]]; }));
  if (Array.isArray(next.lots)) next.lots = next.lots.map(l => ({ item: l?.item, qty: l?.qty }));
  const why = Core.check(next); if (why) fail(400, 'bad_setting', why);
  return { was, next };
}
/** Journalisé. Un chantier déjà lancé garde son barème. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const { was, next } = _merge(input), changes = {};
  for (const [k, v] of Object.entries(next)) if (JSON.stringify(v) !== JSON.stringify(was[k])) changes[k] = [was[k], v];
  if (!Object.keys(changes).length) return { changed: false };
  db.runTransaction(() => {
    run(`INSERT INTO brotherhood_settings (id, data, updated_by) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = datetime('now'), updated_by = excluded.updated_by`, JSON.stringify(next), actor);
    _log('settings', null, null, null, { details: changes, actor });
  });
  return { changed: true };
}
const simulate = ({ settings: s = {}, points = [] } = {}) => {
  if (!Array.isArray(points) || !points.length || points.length > 10) fail(400, 'bad_setting', 'Simulation : de 1 à 10 joueurs.');
  return Core.simulate(points, _merge(s).next);
};

// ── Lectures ─────────────────────────────────────────────────────────────────────

const _name = id => one('SELECT username FROM users WHERE id = ?', id)?.username ?? null;
const _member = userId => one('SELECT m.*, g.name, g.chief_id FROM brotherhood_members m JOIN brotherhoods g ON g.id = m.group_id WHERE m.user_id = ? AND m.left_ms IS NULL', userId);
const _members = groupId => all('SELECT m.user_id id, u.username, m.joined_ms FROM brotherhood_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.left_ms IS NULL ORDER BY m.joined_ms, m.id', groupId);
const _play = (userId, week) => one('SELECT * FROM brotherhood_plays WHERE user_id = ? AND week = ?', userId, week);
const _site = (groupId, week) => one('SELECT * FROM brotherhood_sites WHERE group_id = ? AND week = ?', groupId, week);
const _pendingFor = groupId => all("SELECT i.id, i.user_id, u.username, i.created_ms FROM brotherhood_invites i JOIN users u ON u.id = i.user_id WHERE i.group_id = ? AND i.status = 'pending' ORDER BY i.id", groupId);
const _blockedPair = (a, b) => { try { return !!one('SELECT 1 FROM friend_blocks WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', a, b, b, a); } catch (_) { return false; } };
const _areFriends = (a, b) => { try { const f = require('./friends'); return f.open(a) && f.areFriends(a, b); } catch (_) { return false; } };
const _ready = (groupId, week) => all("SELECT p.* FROM brotherhood_plays p JOIN brotherhood_members m ON m.user_id = p.user_id AND m.group_id = p.group_id AND m.left_ms IS NULL JOIN users u ON u.id = p.user_id WHERE p.group_id = ? AND p.week = ? AND p.state = 'ready' ORDER BY p.created_ms", groupId, week);
/** Points d'un compte dans une semaine : tous, et ceux apportés au chantier commun. */
const _points = (userId, week) => { const r = one('SELECT COUNT(*) n, SUM(group_id IS NOT NULL) g FROM brotherhood_points WHERE user_id = ? AND week = ?', userId, week); return { points: r.n, given: r.g ?? 0 }; };
function _tiers(play) {
  const p = _points(play.user_id, play.week), site = play.mode === 'team' ? _site(play.group_id, play.week) : null, got = new Map(all('SELECT * FROM brotherhood_claims WHERE user_id = ? AND week = ?', play.user_id, play.week).map(c => [c.tier, c]));
  return { ...p, site, rules: _json(play.rules, null), tiers: Core.tiers({ ...p, team: site && { n: site.n, points: site.points } }, _json(play.rules, null)).map(t => { const c = got.get(t.tier); return { ...t, claimed: c ? { item: c.item, qty: c.qty } : null }; }) };
}

// ── Semaine : mise à jour paresseuse, lancement ──────────────────────────────────

/** Chef absent (compte effacé) → le plus ancien membre ; plus personne → dissolution. */
function _heal(groupId, now) {
  const g = one("SELECT * FROM brotherhoods WHERE id = ? AND status = 'active'", groupId); if (!g) return null;
  const l = _members(groupId);
  if (!l.length) { run("UPDATE brotherhoods SET status = 'dissolved', ended_ms = ? WHERE id = ?", now, groupId); run("UPDATE brotherhood_invites SET status = 'cancelled', responded_ms = ? WHERE group_id = ? AND status = 'pending'", now, groupId); _log('dissolve', groupId, null, null, { at: now }); return null; }
  if (!l.some(m => m.id === g.chief_id)) { run('UPDATE brotherhoods SET chief_id = ? WHERE id = ?', l[0].id, groupId); _log('chief', groupId, null, l[0].id, { at: now }); g.chief_id = l[0].id; }
  return g;
}
const _activate = (userId, week, rules, at) => run("UPDATE brotherhood_plays SET state = 'active', started_ms = ?, rules = ? WHERE user_id = ? AND week = ? AND state = 'ready'", at, JSON.stringify(rules), userId, week);
/** Lance le chantier commun avec ces inscrits : N et barème figés. */
function _start(groupId, week, ready, at, by = null) {
  const rules = Core.rulesOf(settings());
  run('INSERT INTO brotherhood_sites (group_id, week, n, goal, rules, started_ms) VALUES (?, ?, ?, ?, ?, ?)', groupId, week, ready.length, rules.team[2] * ready.length, JSON.stringify(rules), at);
  for (const p of ready) _activate(p.user_id, week, rules, at);
  _log('launch', groupId, by, null, { details: { week, n: ready.length }, at });
}
/** Inscriptions prises AVANT ce lundi : le chantier part seul (2 prêts au moins) ; une seule personne prête : voie seule. À appeler dans une transaction. */
function _settle(userId, now) {
  const week = weekOf(now), p = _play(userId, week), start = _dayStart(week);
  if (!p || p.state !== 'ready' || p.created_ms >= start) return;
  if (p.mode === 'solo') { _activate(userId, week, Core.rulesOf(settings()), start); return; }
  if (_site(p.group_id, week)) return;
  const early = _ready(p.group_id, week).filter(r => r.created_ms < start);
  if (early.length >= 2) _start(p.group_id, week, early, start);
  else if (early.length) { run("UPDATE brotherhood_plays SET mode = 'solo', group_id = NULL WHERE user_id = ? AND week = ?", early[0].user_id, week); _activate(early[0].user_id, week, Core.rulesOf(settings()), start); }
}
/** Met à jour le compte, puis tous les prêts de sa confrérie (membre qui n'avait rien demandé compris). */
function _refresh(userId, now) {
  _settle(userId, now);
  const m = _member(userId); if (!m) return null;
  if (!_heal(m.group_id, now)) return null;
  const early = _ready(m.group_id, weekOf(now))[0]; if (early) _settle(early.user_id, now);
  return _member(userId);
}
const op = fn => db.runTransaction(() => { const now = _now(); return fn(now); });

// ── Points (appelés par les vraies actions) ──────────────────────────────────────

/** Repère des blocs sur le total validé actuel : rien d'antérieur au choix n'est compté. */
function _baseline(userId, now) {
  const season = companies.currentSeason(now);
  run(`INSERT INTO brotherhood_cursor (user_id, season_id, last_validated) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, last_validated = excluded.last_validated`, userId, season?.id ?? null, season ? companies.validated(userId, season.id) : 0);
}
function _credit(userId, action, now) {
  const week = weekOf(now);
  if (!_play(userId, week) || !open(userId) || _suspended(userId)) return false;
  _settle(userId, now);
  const p = _play(userId, week); if (p.state !== 'active') return false;
  const day = dayOf(now), rules = _json(p.rules, null);
  const why = Core.refuse(action, { done: !!one('SELECT 1 FROM brotherhood_points WHERE user_id = ? AND day = ? AND action = ?', userId, day, action),
    day: _count('SELECT COUNT(*) n FROM brotherhood_points WHERE user_id = ? AND day = ?', userId, day), week: _count('SELECT COUNT(*) n FROM brotherhood_points WHERE user_id = ? AND week = ?', userId, week) }, rules);
  if (why) return false;
  const group = p.mode === 'team' && p.left_ms == null ? p.group_id : null;   // sorti de la confrérie : ses points suivants ne nourrissent que sa voie seule
  run('INSERT INTO brotherhood_points (user_id, week, day, action, group_id, created_ms) VALUES (?, ?, ?, ?, ?, ?)', userId, week, day, action, group, now);
  if (group != null) run('UPDATE brotherhood_sites SET points = points + 1, done_ms = CASE WHEN done_ms IS NULL AND points + 1 >= goal THEN ? ELSE done_ms END WHERE group_id = ? AND week = ?', now, group, week);
  return true;
}
/** Une action réelle vient d'aboutir (expédition récupérée, culture récoltée, épreuve réussie). Ne lève jamais : l'action du joueur passe d'abord. */
function credit(userId, action, now = _now()) {
  try { return db.runTransaction(() => _credit(userId, action, now)); } catch (err) { console.error(`[confréries] point ${action}`, err.message); return false; }
}
/** Après chaque sauvegarde contrôlée : nouveaux blocs manuels validés (même définition que le classement), jamais l'Auto-Dig. */
function onProgress(userId, seasonId, { nowMs = _now() } = {}) {
  const week = weekOf(nowMs);
  if (!userId || !seasonId || !one('SELECT 1 FROM brotherhood_plays WHERE user_id = ? AND week >= ?', userId, week)) return 0;
  return db.runTransaction(() => {
    const v = companies.validated(userId, seasonId), cur = one('SELECT * FROM brotherhood_cursor WHERE user_id = ?', userId), last = cur && cur.season_id === seasonId ? cur.last_validated : 0;
    if (v <= last) return 0;
    run(`INSERT INTO brotherhood_cursor (user_id, season_id, last_validated) VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, last_validated = excluded.last_validated`, userId, seasonId, v);
    _settle(userId, nowMs);
    const p = _play(userId, week); if (!p || p.state !== 'active' || !open(userId)) return 0;
    const day = dayOf(nowMs), rules = _json(p.rules, null);
    run('INSERT INTO brotherhood_blocks (user_id, day, blocks) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET blocks = blocks + excluded.blocks', userId, day, v - last);
    const n = _blocksToday(userId, day);
    if (n >= rules.blocks) _credit(userId, 'blocks', nowMs);
    if (n >= rules.blocks2) _credit(userId, 'blocks2', nowMs);
    return v - last;
  });
}
const _blocksToday = (userId, day) => one('SELECT blocks FROM brotherhood_blocks WHERE user_id = ? AND day = ?', userId, day)?.blocks ?? 0;

// ── Groupe ───────────────────────────────────────────────────────────────────────

function _mine(userId, now, { chief = false } = {}) {
  const m = _refresh(userId, now);
  if (!m) fail(409, 'no_group', 'Tu ne fais plus partie d\'une confrérie.');
  if (chief && m.chief_id !== userId) fail(403, 'chief_only', 'Seul le chef peut faire cela.');
  return m;
}
const _nameOf = raw => { try { return companies.normalizeName(raw); } catch (err) { return fail(err.status ?? 400, err.code ?? 'bad_name', err.message); } };
function create(userId, { name } = {}, { ip } = {}) {
  _must(userId);
  const n = _nameOf(name);
  return op(now => {
    if (_refresh(userId, now)) fail(409, 'already_member', 'Tu fais déjà partie d\'une confrérie.');
    const s = settings();
    if (_count('SELECT COUNT(*) n FROM brotherhoods WHERE created_by = ? AND created_ms > ?', userId, now - 7 * DAY) >= s.createPerWeek) fail(429, 'create_week', 'Tu as déjà créé plusieurs confréries cette semaine.');
    if (one("SELECT 1 FROM brotherhoods WHERE name_key = ? AND status = 'active'", n.key)) fail(409, 'name_taken', 'Ce nom est déjà pris.');
    const id = Number(run('INSERT INTO brotherhoods (name, name_key, chief_id, created_by, created_ms) VALUES (?, ?, ?, ?, ?)', n.name, n.key, userId, userId, now).lastInsertRowid);
    _join(id, userId, now); _log('create', id, userId, null, { details: { name: n.name }, ip });
    return {};
  });
}
function _join(groupId, userId, now) {
  run('INSERT INTO brotherhood_members (group_id, user_id, joined_ms) VALUES (?, ?, ?)', groupId, userId, now);
  run("UPDATE brotherhood_invites SET status = 'cancelled', responded_ms = ? WHERE user_id = ? AND status = 'pending'", now, userId);   // une confrérie à la fois
}

/** Suggestions : début de pseudo, pseudo seul. Bloqués et suspendus absents, sans le dire. */
function search(userId, q) {
  _must(userId);
  const term = String(q ?? '').trim().toLowerCase().slice(0, 40), m = _member(userId), players = [];
  if (term.length < SEARCH_MIN || !m) return { players };
  for (const u of all(`SELECT id, username FROM users WHERE username LIKE ? ESCAPE '\\' AND id <> ? AND ${db.NOT_QA('id')} ORDER BY length(username), username LIMIT 30`, `${term.replace(/[\\%_]/g, x => `\\${x}`)}%`, userId)) {
    if (_blockedPair(userId, u.id) || _suspended(u.id)) continue;
    const g = _member(u.id);
    players.push({ username: u.username, status: g ? (g.group_id === m.group_id ? 'member' : 'taken') : one("SELECT 1 FROM brotherhood_invites WHERE group_id = ? AND user_id = ? AND status = 'pending'", m.group_id, u.id) ? 'asked' : null });
    if (players.length >= SEARCH_MAX) break;
  }
  return { players };
}
function _target(userId, username) {
  const u = one(`SELECT id, username FROM users WHERE lower(username) = lower(?) AND ${db.NOT_QA('id')}`, String(username ?? '').trim().slice(0, 60));
  if (!u) fail(404, 'unknown_user', 'Aucun joueur avec ce pseudo.');
  if (u.id === userId) fail(400, 'self', 'C\'est toi !');
  return u;
}
function invite(userId, { username } = {}, { ip } = {}) {
  _must(userId);
  return op(now => {
    const m = _mine(userId, now, { chief: true }), s = settings(), u = _target(userId, username), pending = _pendingFor(m.group_id), theirs = _member(u.id);
    if (theirs) fail(409, theirs.group_id === m.group_id ? 'is_member' : 'taken', 'Ce joueur fait déjà partie d\'une confrérie.');
    if (pending.some(p => p.user_id === u.id)) fail(409, 'already_asked', 'Invitation déjà envoyée.');
    if (_members(m.group_id).length + pending.length >= s.maxMembers) fail(409, 'group_full', `Au plus ${s.maxMembers} membres, invitations comprises.`, { max: s.maxMembers });
    if (_count('SELECT COUNT(*) n FROM brotherhood_invites WHERE from_id = ? AND created_ms >= ?', userId, _dayStart(dayOf(now))) >= s.invitesPerDay) fail(429, 'ask_day', `Au plus ${s.invitesPerDay} invitations par jour.`, { max: s.invitesPerDay });
    // Bloqué, refusé récemment, suspendu, fonction fermée ou boîte pleine : une seule réponse, qui ne dit pas pourquoi
    const refused = one("SELECT 1 FROM brotherhood_invites WHERE group_id = ? AND user_id = ? AND status = 'declined' AND responded_ms > ?", m.group_id, u.id, now - s.retryDays * DAY);
    if (refused || _blockedPair(userId, u.id) || _suspended(u.id) || !open(u.id) || _count("SELECT COUNT(*) n FROM brotherhood_invites WHERE user_id = ? AND status = 'pending'", u.id) >= s.maxPendingIn) fail(409, 'unavailable', 'Impossible d\'inviter ce joueur pour le moment.');
    run('INSERT INTO brotherhood_invites (group_id, from_id, user_id, created_ms) VALUES (?, ?, ?, ?)', m.group_id, userId, u.id, now);
    _log('invite', m.group_id, userId, u.id, { ip });
    return { asked: true };
  });
}
const _answerInvite = (id, status, now) => run("UPDATE brotherhood_invites SET status = ?, responded_ms = ? WHERE id = ? AND status = 'pending'", status, now, id);
function cancel(userId, { username } = {}) {
  _must(userId, { act: false });
  return op(now => {
    const m = _mine(userId, now, { chief: true }), u = _target(userId, username), i = _pendingFor(m.group_id).find(p => p.user_id === u.id);
    if (!i) fail(409, 'invite_gone', 'Cette invitation n\'est plus en attente.');
    _answerInvite(i.id, 'cancelled', now); _log('cancel', m.group_id, userId, u.id); return {};
  });
}
const _invited = (userId, id) => one("SELECT i.* FROM brotherhood_invites i JOIN brotherhoods g ON g.id = i.group_id AND g.status = 'active' WHERE i.id = ? AND i.user_id = ? AND i.status = 'pending'", Number(id) || 0, userId) ?? fail(409, 'invite_gone', 'Cette invitation n\'est plus en attente.');
function accept(userId, { id } = {}, { ip } = {}) {
  _must(userId);
  return op(now => {
    const i = _invited(userId, id);
    if (_refresh(userId, now)) fail(409, 'already_member', 'Tu fais déjà partie d\'une confrérie.');
    const g = _heal(i.group_id, now), s = settings();
    if (!g || _blockedPair(userId, g.chief_id)) fail(409, 'invite_gone', 'Cette invitation n\'est plus en attente.');
    if (_members(g.id).length >= s.maxMembers) fail(409, 'group_full', `Au plus ${s.maxMembers} membres.`, { max: s.maxMembers });
    _answerInvite(i.id, 'accepted', now); _join(g.id, userId, now); _log('join', g.id, userId, null, { ip });
    return { name: g.name };
  });
}
function decline(userId, { id } = {}) {
  _must(userId, { act: false });
  return op(now => { const i = _invited(userId, id); _answerInvite(i.id, 'declined', now); _log('decline', i.group_id, userId); return {}; });
}
/** Sortie d'un membre : inscriptions non lancées effacées ; chantier en cours quitté, points et lots dus conservés. */
function _out(groupId, userId, how, now) {
  run('UPDATE brotherhood_members SET left_ms = ?, left_how = ? WHERE group_id = ? AND user_id = ? AND left_ms IS NULL', now, how, groupId, userId);
  run("DELETE FROM brotherhood_plays WHERE user_id = ? AND group_id = ? AND state = 'ready'", userId, groupId);
  run('UPDATE brotherhood_plays SET left_ms = ? WHERE user_id = ? AND group_id = ? AND week = ? AND left_ms IS NULL', now, userId, groupId, weekOf(now));
}
function leave(userId) {
  _must(userId, { act: false });
  return op(now => { const m = _mine(userId, now); _out(m.group_id, userId, 'leave', now); _log('leave', m.group_id, userId); _heal(m.group_id, now); return {}; });
}
function _other(m, userId, username) { const u = _target(userId, username); if (!_members(m.group_id).some(x => x.id === u.id)) fail(409, 'not_member', 'Ce joueur n\'est plus dans la confrérie.'); return u; }
function exclude(userId, { username } = {}) {
  _must(userId);
  return op(now => { const m = _mine(userId, now, { chief: true }), u = _other(m, userId, username); _out(m.group_id, u.id, 'excluded', now); _log('exclude', m.group_id, userId, u.id); return {}; });
}
function transfer(userId, { username } = {}) {
  _must(userId, { act: false });
  return op(now => { const m = _mine(userId, now, { chief: true }), u = _other(m, userId, username); run('UPDATE brotherhoods SET chief_id = ? WHERE id = ?', u.id, m.group_id); _log('chief', m.group_id, userId, u.id); return {}; });
}
function _dissolve(groupId, by, now, actor = null) {
  for (const x of all('SELECT user_id FROM brotherhood_members WHERE group_id = ? AND left_ms IS NULL', groupId)) _out(groupId, x.user_id, 'dissolved', now);
  run("UPDATE brotherhood_invites SET status = 'cancelled', responded_ms = ? WHERE group_id = ? AND status = 'pending'", now, groupId);
  run("UPDATE brotherhoods SET status = 'dissolved', ended_ms = ? WHERE id = ?", now, groupId); _log('dissolve', groupId, by, null, { actor });
}
function dissolve(userId) {
  _must(userId, { act: false });
  return op(now => { _dissolve(_mine(userId, now, { chief: true }).group_id, userId, now); return {}; });
}

// ── Participation ────────────────────────────────────────────────────────────────

const _when = (w, now) => (w === 'next' ? nextWeek(weekOf(now)) : weekOf(now));
/** « Je participe » au chantier commun, cette semaine (avant son lancement) ou la suivante. */
function ready(userId, { when } = {}) {
  _must(userId);
  return op(now => {
    const m = _mine(userId, now), week = _when(when, now), p = _play(userId, week);
    if (p?.state === 'active') fail(409, 'week_chosen', 'Ton choix de la semaine est déjà fait.');
    if (_site(m.group_id, week)) fail(409, 'started', 'Le chantier est déjà lancé : rejoins le prochain.');
    if (p?.mode === 'team' && p.group_id === m.group_id) return {};
    run("INSERT INTO brotherhood_plays (user_id, week, mode, group_id, state, created_ms) VALUES (?, ?, 'team', ?, 'ready', ?) ON CONFLICT(user_id, week) DO UPDATE SET mode = 'team', group_id = excluded.group_id, created_ms = excluded.created_ms", userId, week, m.group_id, now);
    _baseline(userId, now); _log('ready', m.group_id, userId, null, { details: { week } }); return {};
  });
}
/** Voie seule : tout de suite, ou inscrite pour lundi prochain. */
function solo(userId, { when } = {}) {
  _must(userId);
  return op(now => {
    const m = _refresh(userId, now), week = _when(when, now), p = _play(userId, week), next = when === 'next';
    if (p?.state === 'active') fail(409, 'week_chosen', 'Ton choix de la semaine est déjà fait.');
    run("INSERT INTO brotherhood_plays (user_id, week, mode, state, created_ms) VALUES (?, ?, 'solo', 'ready', ?) ON CONFLICT(user_id, week) DO UPDATE SET mode = 'solo', group_id = NULL, created_ms = excluded.created_ms", userId, week, now);
    if (!next) _activate(userId, week, Core.rulesOf(settings()), now);
    _baseline(userId, now); _log('solo', m?.group_id ?? null, userId, null, { details: { week } }); return {};
  });
}
/** Retire une inscription tant que rien n'est lancé. */
function unready(userId, { when } = {}) {
  _must(userId, { act: false });
  return op(now => {
    _refresh(userId, now); const week = _when(when, now), p = _play(userId, week);
    if (p?.state === 'active') fail(409, 'week_chosen', 'Ton choix de la semaine est déjà fait.');
    if (p) { run("DELETE FROM brotherhood_plays WHERE user_id = ? AND week = ? AND state = 'ready'", userId, week); _log('unready', p.group_id, userId, null, { details: { week } }); }
    return {};
  });
}
/** Qui peut lancer : le chef, ou un participant prêt une fois le délai passé. */
function _launch(m, userId, now, s, list = _ready(m.group_id, weekOf(now))) {
  const from = list.length ? list[0].created_ms + s.launchWaitHours * H : null, mine = list.some(p => p.user_id === userId);
  return { ready: list.length, from, can: list.length >= 2 && (m.chief_id === userId || (mine && now >= from)) };
}
function launch(userId, { expected } = {}) {
  _must(userId);
  return op(now => {
    const m = _mine(userId, now), week = weekOf(now), list = _ready(m.group_id, week), l = _launch(m, userId, now, settings(), list);
    if (_site(m.group_id, week)) fail(409, 'started', 'Le chantier est déjà lancé.');
    if (list.length < 2) fail(409, 'need_two', 'Il faut au moins deux participants prêts.');
    if (!l.can) fail(403, 'chief_only', 'Seul le chef peut lancer pour le moment.');
    if (expected !== undefined && expected !== list.length) fail(409, 'changed', 'Le nombre de participants vient de changer : vérifie, puis relance.');   // N affiché = N figé
    _start(m.group_id, week, list, now, userId);
    return { n: list.length };
  });
}

/** Lot d'un palier, au choix. Une fois par compte, semaine et palier : un renvoi rend le même lot. */
function claim(userId, { week, tier, item } = {}) {
  _must(userId);
  return op(now => {
    _settle(userId, now);
    const w = String(week ?? ''), t = Number(tier), done = one('SELECT * FROM brotherhood_claims WHERE user_id = ? AND week = ? AND tier = ?', userId, w, t);
    if (done) return { duplicate: true, item: done.item, qty: done.qty, tier: t };
    const p = _play(userId, w), v = p?.state === 'active' ? _tiers(p) : null, x = v?.tiers.find(y => y.tier === t);
    if (!x?.due) fail(409, 'not_due', 'Ce palier n\'est pas encore atteint.');
    const lot = v.rules.lots.find(l => l.item === item);
    if (!lot) fail(400, 'bad_lot', 'Choisis un des lots proposés.');
    run('INSERT INTO brotherhood_claims (user_id, week, tier, item, qty, via, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?)', userId, w, t, lot.item, lot.qty, x.via, now);
    monuments.adjustStock('real', userId, lot.item, lot.qty, { kind: 'brotherhood', ref: `brotherhood:${userId}:${w}:${t}` });
    db.logUserEvent(userId, 'brotherhood_lot', { week: w, tier: t, item: lot.item, qty: lot.qty, via: x.via });
    return { item: lot.item, qty: lot.qty, tier: t };
  });
}

// ── Vue du joueur ────────────────────────────────────────────────────────────────

/** Lots dus et pas encore pris, semaines passées comprises. */
function _dues(userId, now) {
  return all("SELECT * FROM brotherhood_plays WHERE user_id = ? AND state = 'active' AND week >= ? ORDER BY week DESC", userId, _shift(weekOf(now), -7 * WEEKS_BACK))
    .flatMap(p => { const v = _tiers(p); return v.tiers.filter(t => t.due && !t.claimed).map(t => ({ week: p.week, tier: t.tier, lots: v.rules.lots })); });
}
function _groupLog(groupId) {
  const rows = all("SELECT action, from_id, to_id, details, created_ms at FROM brotherhood_log WHERE group_id = ? AND action IN ('create', 'join', 'leave', 'exclude', 'chief', 'launch', 'rename') ORDER BY id DESC LIMIT ?", groupId, LOG_SHOWN)
    .map(l => ({ kind: l.action, who: l.from_id && _name(l.from_id), to: l.to_id && _name(l.to_id), n: _json(l.details, {})?.n ?? null, at: l.at }));
  const pts = all('SELECT p.action, p.created_ms at, u.username FROM brotherhood_points p LEFT JOIN users u ON u.id = p.user_id WHERE p.group_id = ? ORDER BY p.id DESC LIMIT ?', groupId, LOG_SHOWN).map(p => ({ kind: 'point', who: p.username, action: p.action, at: p.at }));
  return [...rows, ...pts].sort((a, b) => b.at - a.at).slice(0, LOG_SHOWN);
}
function stateFor(userId) {
  _must(userId, { act: false });
  return op(now => {
    const m = _refresh(userId, now), s = settings(), week = weekOf(now), next = nextWeek(week), day = dayOf(now), endMs = _dayStart(next), p = _play(userId, week), n = _play(userId, next), active = p?.state === 'active';
    const v = active ? _tiers(p) : null, rules = v?.rules ?? Core.rulesOf(s), done = all('SELECT action FROM brotherhood_points WHERE user_id = ? AND day = ?', userId, day).map(r => r.action);
    const daysLeft = Math.max(1, Math.round((endMs - _dayStart(day)) / DAY)), pts = v?.points ?? 0, room = Math.max(0, Math.min(rules.perWeek - pts, rules.perDay * daysLeft - (active ? done.length : 0)));
    let group = null;
    if (m) {
      const site = _site(m.group_id, week), list = _members(m.group_id), given = new Map(all('SELECT user_id, COUNT(*) n FROM brotherhood_points WHERE group_id = ? AND week = ? GROUP BY user_id', m.group_id, week).map(r => [r.user_id, r.n]));
      const plays = new Map(all('SELECT * FROM brotherhood_plays WHERE group_id = ? AND week IN (?, ?)', m.group_id, week, next).map(r => [`${r.user_id}:${r.week}`, r])), chief = m.chief_id === userId;
      group = {
        name: m.name, chief, max: s.maxMembers, since: m.joined_ms, trophies: _count('SELECT COUNT(*) n FROM brotherhood_sites WHERE group_id = ? AND done_ms IS NOT NULL', m.group_id),
        members: list.map(u => { const a = plays.get(`${u.id}:${week}`); return { username: u.username, chief: u.id === m.chief_id, me: u.id === userId, friend: u.id !== userId && _areFriends(userId, u.id), points: given.get(u.id) ?? 0, ready: a?.state === 'ready', playing: a?.state === 'active' && a.left_ms == null, next: plays.has(`${u.id}:${next}`) }; }),
        invites: chief ? _pendingFor(m.group_id).map(i => ({ username: i.username, at: i.created_ms })) : [],
        site: site && { n: site.n, points: site.points, goals: Core.goals(site.n, _json(site.rules, rules)), stage: Core.stage(site.points, Core.goals(site.n, _json(site.rules, rules))) },
        launch: site ? null : _launch(m, userId, now, s), log: _groupLog(m.group_id),
      };
    }
    const dues = _dues(userId, now);
    return {
      now, suspended: _suspended(userId), limits: { max: s.maxMembers }, week: { key: week, endMs, daysLeft, nextMs: endMs }, rules, group,
      invites: m ? [] : all("SELECT i.id, g.name, u.username \"from\", i.created_ms at, (SELECT COUNT(*) FROM brotherhood_members x WHERE x.group_id = g.id AND x.left_ms IS NULL) members FROM brotherhood_invites i JOIN brotherhoods g ON g.id = i.group_id AND g.status = 'active' JOIN users u ON u.id = i.from_id WHERE i.user_id = ? AND i.status = 'pending' ORDER BY i.id DESC", userId),
      play: p && { mode: p.mode, active, inGroup: p.mode === 'team' && p.left_ms == null, points: pts, given: v?.given ?? 0, tiers: v?.tiers ?? null, stage: v ? Core.stage(pts, rules.solo) : 0,
        team: v?.site ? { n: v.site.n, points: v.site.points, goals: Core.goals(v.site.n, rules), stage: Core.stage(v.site.points, Core.goals(v.site.n, rules)) } : null },
      next: n && { mode: n.mode }, room,
      today: { done: active ? done : [], left: active ? Math.max(0, Math.min(rules.perDay - done.length, rules.perWeek - pts)) : 0, blocks: active ? _blocksToday(userId, day) : 0, resetMs: dayEnd(now) - now, actions: Core.ACTIONS.filter(a => Core.enabled(a, rules)) },
      dues: dues.filter(d => d.week !== week), items: itemsView([...rules.lots, ...dues.flatMap(d => d.lots)].map(l => ({ [l.item]: 1 }))),
      history: all('SELECT week, tier, item, qty, via, created_ms at FROM brotherhood_claims WHERE user_id = ? ORDER BY created_ms DESC, tier DESC LIMIT 12', userId),
      solos: _count("SELECT COUNT(*) n FROM (SELECT x.week FROM brotherhood_points x JOIN brotherhood_plays y ON y.user_id = x.user_id AND y.week = x.week AND y.mode = 'solo' WHERE x.user_id = ? GROUP BY x.week HAVING COUNT(*) >= json_extract(MAX(y.rules), '$.solo[2]'))", userId),
    };
  });
}

/** Compteurs légers (Profil, cloche). null = fermé. Aucune écriture. */
function summary(userId) {
  if (!open(userId)) return null;
  const m = _member(userId), inv = m ? null : one("SELECT COUNT(*) n, MAX(i.id) top FROM brotherhood_invites i JOIN brotherhoods g ON g.id = i.group_id AND g.status = 'active' JOIN users u ON u.id = i.from_id WHERE i.user_id = ? AND i.status = 'pending'", userId), dues = _dues(userId, _now());
  return { name: m?.name ?? null, invites: inv?.n ?? 0, lots: dues.length, topInvite: inv?.top ?? 0, topLot: dues.length ? `${dues[0].week}-${Math.max(...dues.filter(d => d.week === dues[0].week).map(d => d.tier))}` : null };
}

// ── Avis de la cloche (#191) ─────────────────────────────────────────────────────

function notices(userId) {
  const s = summary(userId); if (!s) return [];
  const p = one('SELECT * FROM brotherhood_prefs WHERE user_id = ?', userId), out = [];
  if (s.invites) out.push({ id: `brotherhood_invite:${s.topInvite}`, brotherhood: 'invite', count: s.invites, read: s.topInvite <= (p?.bell_invite ?? 0) });
  if (s.lots) out.push({ id: `brotherhood_lot:${s.topLot}`, brotherhood: 'lot', count: s.lots, read: p?.bell_lot === s.topLot });
  return out;
}
function markNotices(userId, ids) {
  for (const n of notices(userId)) if (ids.includes(n.id)) {
    run('INSERT OR IGNORE INTO brotherhood_prefs (user_id) VALUES (?)', userId);
    const v = n.id.split(':')[1]; if (n.brotherhood === 'invite') run('UPDATE brotherhood_prefs SET bell_invite = ? WHERE user_id = ?', Number(v), userId); else run('UPDATE brotherhood_prefs SET bell_lot = ? WHERE user_id = ?', v, userId);
  }
}

// ── Admin ────────────────────────────────────────────────────────────────────────

function adminView() {
  const now = _now(), week = weekOf(now), named = r => ({ ...r, from: r.from_id && (_name(r.from_id) ?? `#${r.from_id}`), to: r.to_id && (_name(r.to_id) ?? `#${r.to_id}`) });
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: Core.LIMITS, actions: Object.keys(Core.DEFAULTS.actions), lotItems: Core.LOT_ITEMS, maxLot: Core.MAX_LOT, week,
    totals: { groups: _count("SELECT COUNT(*) n FROM brotherhoods WHERE status = 'active'"), members: _count('SELECT COUNT(*) n FROM brotherhood_members WHERE left_ms IS NULL'), pending: _count("SELECT COUNT(*) n FROM brotherhood_invites WHERE status = 'pending'"),
      sites: _count('SELECT COUNT(*) n FROM brotherhood_sites WHERE week = ?', week), solo: _count("SELECT COUNT(*) n FROM brotherhood_plays WHERE week = ? AND mode = 'solo' AND state = 'active'", week), points: _count('SELECT COUNT(*) n FROM brotherhood_points WHERE week = ?', week), lots: _count('SELECT COUNT(*) n FROM brotherhood_claims WHERE week = ?', week) },
    groups: all("SELECT g.id, g.name, g.chief_id, g.created_ms, s.n, s.points, s.goal FROM brotherhoods g LEFT JOIN brotherhood_sites s ON s.group_id = g.id AND s.week = ? WHERE g.status = 'active' ORDER BY g.id DESC LIMIT 100", week)
      .map(g => ({ id: g.id, name: g.name, chief: _name(g.chief_id), members: _members(g.id).map(m => m.username), at: g.created_ms, site: g.n ? { n: g.n, points: g.points, goal: g.goal } : null })),
    given: all('SELECT week, item, SUM(qty) qty, COUNT(*) lots, COUNT(DISTINCT user_id) players FROM brotherhood_claims GROUP BY week, item ORDER BY week DESC, item LIMIT 40'),
    // Signal seulement : comptes vus sur la même adresse dans un même groupe (famille, bureau et école compris)
    sameAddress: all("SELECT a.group_id, g.name, COUNT(DISTINCT a.from_id) n FROM brotherhood_log a JOIN brotherhoods g ON g.id = a.group_id WHERE a.ip_hash IS NOT NULL AND a.action IN ('create', 'join') GROUP BY a.group_id, a.ip_hash HAVING n > 1 ORDER BY n DESC LIMIT 30"),
    log: all('SELECT action, group_id, from_id, to_id, details, actor, created_ms at FROM brotherhood_log ORDER BY id DESC LIMIT 100').map(named) };
}
/** Modération : renommer ou dissoudre. Points, lots dus et journal conservés. */
function adminGroup({ id, name, dissolve: end } = {}, { actor = 'admin' } = {}) {
  return op(now => {
    const g = one("SELECT * FROM brotherhoods WHERE id = ? AND status = 'active'", Number(id) || 0); if (!g) fail(404, 'no_group', 'Confrérie introuvable.');
    if (end === true) { _dissolve(g.id, null, now, actor); return {}; }
    const n = _nameOf(name);
    if (one("SELECT 1 FROM brotherhoods WHERE name_key = ? AND status = 'active' AND id <> ?", n.key, g.id)) fail(409, 'name_taken', 'Ce nom est déjà pris.');
    run('UPDATE brotherhoods SET name = ?, name_key = ? WHERE id = ?', n.name, n.key, g.id); _log('rename', g.id, null, null, { details: { from: g.name, to: n.name }, actor }); return {};
  });
}

const OPENING = { id: 'issue248-brotherhoods-public-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#248) : confréries et chantier hebdomadaire, bêta réelle pour tous les inscrits' };
/** Ouvre la fonctionnalité une seule fois, et seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (one('SELECT 1 FROM admin_config_decisions WHERE id = ?', d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      run('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)', d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[confréries] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[confréries] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

// ── Routes ───────────────────────────────────────────────────────────────────────

/** GET /api/brotherhood, /search?q= ; POST /api/brotherhood/<action> (réponse : `brotherhood` = état à jour). 401 invité, 404 fermé. */
function register(app, { limit, requireAdmin, actorOf }) {
  const send = (res, err, label) => {
    if (err instanceof BrotherhoodError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    console.error(`[${label}]`, err); return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const route = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(req.session.userId, req.body ?? {}, req)); } catch (err) { return send(res, err, `${method.toUpperCase()} ${path}`); }
  });
  route('get', '/api/brotherhood', limit.companies, uid => stateFor(uid));
  route('get', '/api/brotherhood/search', limit.companySearch, (uid, b, req) => search(uid, typeof req.query.q === 'string' ? req.query.q : ''));
  for (const [k, fn] of Object.entries({ create, invite, cancel, accept, decline, leave, exclude, transfer, dissolve, ready, unready, solo, launch, claim })) {
    route('post', `/api/brotherhood/${k}`, limit.companies, (uid, b, req) => ({ ok: true, result: fn(uid, b, { ip: req.ip }), brotherhood: stateFor(uid) }));
  }
  const admin = (method, path, fn) => app[method](path, requireAdmin, (req, res) => { res.setHeader('Cache-Control', 'no-store'); try { res.json(fn(req)); } catch (err) { send(res, err, `${method.toUpperCase()} ${path}`); } });
  admin('get', '/api/admin/brotherhoods', () => adminView());
  admin('put', '/api/admin/brotherhoods', req => ({ ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...adminView() }));
  admin('post', '/api/admin/brotherhoods/simulate', req => simulate(req.body ?? {}));
  admin('post', '/api/admin/brotherhoods/group', req => { adminGroup(req.body ?? {}, { actor: actorOf(req) }); return adminView(); });
}

module.exports = { KEY, OPENING, BrotherhoodError, init, applyOpening, isPublic, open, settings, updateSettings, simulate, weekOf, nextWeek, credit, onProgress, create, search, invite, cancel, accept, decline, leave, exclude, transfer, dissolve,
  ready, unready, solo, launch, claim, summary, stateFor, notices, markNotices, adminView, adminGroup, register, _setNow };
