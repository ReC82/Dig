'use strict';
/**
 * push.js — notifications du téléphone et de l'ordinateur, même jeu fermé (#209, GO du propriétaire du 27/12/2026).
 *
 * Opt-in strict : rien n'est actif tant que le joueur n'a pas activé CET appareil (geste + autorisation du navigateur) puis coché une
 * catégorie. Distinct de la cloche (#50/#102) et des jauges du village (#191), qui ne changent pas. Aucun e-mail, aucune publicité.
 *
 *  - Préférences par COMPTE (`push_prefs`), abonnement par APPAREIL et par site (`push_subscriptions`), lié à la session : déconnexion,
 *    changement de compte ou de mot de passe, suppression du compte → plus aucun envoi vers cet appareil.
 *  - Échéances serveur : un passage par minute relit l'état RÉEL des comptes abonnés avec les moteurs existants (lecture seule : rien
 *    n'est avancé, récolté ni attribué). `push_watch` garde le dernier état observé ; seule une TRANSITION crée un événement
 *    (`push_events`, clé unique). Le premier état observé n'est qu'un point de départ : jamais de rattrapage à l'activation.
 *  - Envoi : événements du même moment réunis dans un seul message, revérifiés juste avant chaque envoi (périmé → annulé), délai minimal
 *    et maximum par jour, heures calmes, nouveaux essais limités par appareil, durée de vie courte. Un envoi interrompu par un arrêt
 *    du serveur n'est jamais refait : plutôt une notification perdue qu'un doublon.
 *  - Résumé des nouveautés : au plus un par semaine et par compte, seulement avec le changelog joueur publié dans la semaine.
 *  - Admin (📰 Actualités → 📱) : interrupteur global et par catégorie, horaire du résumé, volumes agrégés (ni adresse ni clé).
 */
const crypto = require('crypto');
const db   = require('./db');
const cal  = require('./seasonCalendar');
const Grid = require('../public/js/villageGrid');
const T    = require('./pushTransport');
const TEXT = require('./pushText');

const conn = () => db.getDb();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

/** Catégories, toutes indépendantes et éteintes par défaut. `craft` : sous-option de `works`. */
const CATS = ['incubation', 'egg', 'works', 'craft', 'return', 'weekly'];
const MAX_DEVICES = 10, STALE_DEVICE = 90 * DAY, KEEP = 30 * DAY;
const EVENT_TTL = 24 * HOUR;                         // au-delà (heures calmes, panne), l'événement n'est plus une nouvelle
const WEEKLY_GRACE = 12 * HOUR;                      // serveur arrêté à l'heure du résumé : envoyé dans les 12 h, sinon sauté
const SEEN_GRACE = 15 * MIN;                         // chantier déjà constaté en jeu depuis plus longtemps : inutile
const RETRY_MS = [MIN, 5 * MIN, 20 * MIN];           // 4 essais au plus
const TTL_S = { activity: 4 * 3600, weekly: 24 * 3600, test: 300 };

class PushError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

// ── Schéma (ajout seul, idempotent) ────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS push_prefs (
      user_id      INTEGER PRIMARY KEY,
      enabled      INTEGER NOT NULL DEFAULT 0,
      ${CATS.map(k => `c_${k} INTEGER NOT NULL DEFAULT 0,`).join('\n      ')}
      quiet        INTEGER NOT NULL DEFAULT 1,
      quiet_from   INTEGER NOT NULL DEFAULT 22 CHECK (quiet_from BETWEEN 0 AND 23),
      quiet_to     INTEGER NOT NULL DEFAULT 8  CHECK (quiet_to BETWEEN 0 AND 23),
      weekly_since INTEGER,
      updated_ms   INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      endpoint     TEXT    NOT NULL UNIQUE,
      p256dh       TEXT    NOT NULL,
      auth         TEXT    NOT NULL,
      site         TEXT    NOT NULL,
      label        TEXT    NOT NULL,
      lang         TEXT    NOT NULL,
      session_tag  TEXT    NOT NULL,
      auth_version INTEGER NOT NULL DEFAULT 0,
      fails        INTEGER NOT NULL DEFAULT 0,
      created_ms   INTEGER NOT NULL,
      seen_ms      INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_push_sub_user ON push_subscriptions (user_id);
    CREATE INDEX IF NOT EXISTS idx_push_sub_session ON push_subscriptions (session_tag);
    CREATE TABLE IF NOT EXISTS push_watch (
      user_id INTEGER NOT NULL,
      subject TEXT    NOT NULL,
      state   TEXT    NOT NULL,
      due_ms  INTEGER,
      PRIMARY KEY (user_id, subject)
    );
    CREATE TABLE IF NOT EXISTS push_events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      cat        TEXT    NOT NULL,
      key        TEXT    NOT NULL,
      ref        TEXT    NOT NULL,
      at_ms      INTEGER NOT NULL,
      status     TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'expired')),
      message_id INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_push_events_key ON push_events (user_id, key);
    CREATE INDEX IF NOT EXISTS idx_push_events_pending ON push_events (user_id) WHERE status = 'pending';
    CREATE INDEX IF NOT EXISTS idx_push_events_message ON push_events (message_id);
    CREATE TABLE IF NOT EXISTS push_messages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      kind       TEXT    NOT NULL,
      created_ms INTEGER NOT NULL,
      expires_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_push_messages_user ON push_messages (user_id, created_ms);
    CREATE TABLE IF NOT EXISTS push_deliveries (
      message_id INTEGER NOT NULL,
      sub_id     INTEGER NOT NULL,
      user_id    INTEGER NOT NULL,
      status     TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'gone', 'cancelled')),
      attempts   INTEGER NOT NULL DEFAULT 0,
      next_ms    INTEGER NOT NULL,
      http       INTEGER,
      PRIMARY KEY (message_id, sub_id)
    );
    CREATE INDEX IF NOT EXISTS idx_push_deliveries_due ON push_deliveries (next_ms) WHERE status = 'pending';
    CREATE TABLE IF NOT EXISTS push_stats (
      day     TEXT    NOT NULL,
      cat     TEXT    NOT NULL,
      outcome TEXT    NOT NULL,
      n       INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, cat, outcome)
    );
  `);
}

// ── Réglages (admin_config) ────────────────────────────────────────────────────

const _int = (v, d, min, max) => { const n = Number(v); return v !== undefined && v !== '' && Number.isInteger(n) && n >= min && n <= max ? n : d; };
function settings(c = db.getAdminConfig()) {
  const off = String(c.push_off_cats ?? '').split(',').filter(k => CATS.includes(k));
  return { enabled: (c.push_enabled ?? 'true') === 'true', off, weeklyDay: _int(c.push_weekly_day, 7, 1, 7), weeklyHour: _int(c.push_weekly_hour, 18, 0, 23),
    gapMinutes: _int(c.push_gap_minutes, 5, 0, 240), dailyMax: _int(c.push_daily_max, 12, 1, 100) };
}
function updateSettings(input = {}) {
  const before = settings(), set = {};
  if (input.enabled !== undefined) { if (typeof input.enabled !== 'boolean') throw new PushError(400, 'enabled : true ou false attendu.'); set.push_enabled = String(input.enabled); }
  if (input.off !== undefined) {
    if (!Array.isArray(input.off) || input.off.some(k => !CATS.includes(k))) throw new PushError(400, `off : liste parmi ${CATS.join(', ')}.`);
    set.push_off_cats = [...new Set(input.off)].join(',');
  }
  for (const [k, key, min, max] of [['weeklyDay', 'push_weekly_day', 1, 7], ['weeklyHour', 'push_weekly_hour', 0, 23], ['gapMinutes', 'push_gap_minutes', 0, 240], ['dailyMax', 'push_daily_max', 1, 100]]) {
    if (input[k] === undefined) continue;
    if (!Number.isInteger(input[k]) || input[k] < min || input[k] > max) throw new PushError(400, `${k} : entier de ${min} à ${max}.`);
    set[key] = input[k];
  }
  db.runTransaction(() => {
    for (const [k, v] of Object.entries(set)) db.setAdminConfig(k, v);
    const now = settings();
    // Coupure ou reprise : on repart de l'état du moment, rien de ce qui s'est passé pendant l'arrêt n'est envoyé
    if (before.enabled !== now.enabled || before.off.join() !== now.off.join()) {
      conn().prepare('DELETE FROM push_watch').run();
      if (!now.enabled) conn().prepare("UPDATE push_events SET status = 'cancelled' WHERE status = 'pending'").run();
      if (!now.enabled) conn().prepare("UPDATE push_deliveries SET status = 'cancelled' WHERE status = 'pending'").run();
    }
  });
  return settings();
}

let _transport = null;
const transport = () => (_transport ??= T.resolveTransport());

// ── Préférences et appareils ───────────────────────────────────────────────────

const _prefRow = uid => conn().prepare('SELECT * FROM push_prefs WHERE user_id = ?').get(uid) ?? null;
function prefs(uid) {
  const r = _prefRow(uid);
  return { enabled: !!r?.enabled, cats: Object.fromEntries(CATS.map(k => [k, !!r?.[`c_${k}`]])), quiet: { on: r ? !!r.quiet : true, from: r?.quiet_from ?? 22, to: r?.quiet_to ?? 8 } };
}
const tagOf = sid => crypto.createHash('sha256').update(`push:${sid}`).digest('hex').slice(0, 32);
const _subs = uid => conn().prepare('SELECT * FROM push_subscriptions WHERE user_id = ? ORDER BY id').all(uid);
const _byEndpoint = e => (typeof e === 'string' ? conn().prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?').get(e) ?? null : null);

/** Nom lisible de l'appareil, déduit de l'en-tête du navigateur (l'en-tête lui-même n'est pas gardé). */
function deviceLabel(ua = '') {
  const s = String(ua);
  const os = /iPad/.test(s) ? 'iPad' : /iPhone/.test(s) ? 'iPhone' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /CrOS/.test(s) ? 'ChromeOS' : /Mac OS X/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : '';
  const b = /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Edg/.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /Chrome|CriOS/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : '';
  return [b, os].filter(Boolean).join(' · ') || 'Navigateur';
}

/** Écran Paramètres → Notifications. `endpoint` : abonnement de CE navigateur, s'il en a un. */
function view(uid, { endpoint = null, sid = null } = {}) {
  const s = settings(), cur = _byEndpoint(endpoint);
  if (cur && cur.user_id === uid && sid) _touch(cur, uid, sid);
  return { available: s.enabled && transport().available, publicKey: s.enabled && transport().available ? T.vapid().publicKey : null,
    off: s.off, weekly: { day: s.weeklyDay, hour: s.weeklyHour }, ...prefs(uid),
    devices: _subs(uid).map(d => ({ id: d.id, label: d.label, site: d.site, current: d.id === cur?.id, addedAt: new Date(d.created_ms).toISOString() })) };
}
const _version = uid => db.getUserAuthVersion(uid) ?? 0;
function _touch(row, uid, sid, lang = null) {
  conn().prepare('UPDATE push_subscriptions SET session_tag = ?, auth_version = ?, seen_ms = ?, lang = COALESCE(?, lang) WHERE id = ?').run(tagOf(sid), _version(uid), Date.now(), lang, row.id);
}

/** Abonne CE navigateur (geste explicite du joueur). La même adresse n'appartient jamais à deux comptes. */
function subscribe(uid, { subscription, lang } = {}, { sid, ua, site }) {
  if (!settings().enabled || !transport().available) throw new PushError(503, 'Les notifications sont en pause pour le moment.', 'push_off');
  const endpoint = T.checkEndpoint(subscription?.endpoint), keys = T.checkKeys(subscription?.keys);
  if (!endpoint || !keys) throw new PushError(400, 'Ce navigateur n\'est pas pris en charge.', 'bad_subscription');
  const now = Date.now(), l = TEXT.lang(lang);
  return db.runTransaction(() => {
    const old = _byEndpoint(endpoint);
    if (old && old.user_id !== uid) _drop(old);
    if (!old || old.user_id !== uid) {
      if (_subs(uid).length >= MAX_DEVICES) throw new PushError(409, 'Trop d\'appareils : retires-en un d\'abord.', 'too_many');
      conn().prepare(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, site, label, lang, session_tag, auth_version, created_ms, seen_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(uid, endpoint, keys.p256dh, keys.auth, String(site).slice(0, 80), deviceLabel(ua), l, tagOf(sid), _version(uid), now, now);
    } else {
      conn().prepare('UPDATE push_subscriptions SET p256dh = ?, auth = ?, fails = 0 WHERE id = ?').run(keys.p256dh, keys.auth, old.id);
      _touch(old, uid, sid, l);
    }
    const first = _subs(uid).length === 1;
    // Activer un appareil rallume l'interrupteur du compte ; aucune catégorie n'est cochée à la place du joueur
    conn().prepare(`INSERT INTO push_prefs (user_id, enabled, updated_ms) VALUES (?, 1, ?) ON CONFLICT(user_id) DO UPDATE SET enabled = 1, updated_ms = excluded.updated_ms`).run(uid, now);
    if (first) conn().prepare('UPDATE push_prefs SET weekly_since = ? WHERE user_id = ?').run(now, uid);
    scan(uid, now);
    return view(uid, { endpoint });
  });
}

/** Le navigateur a remplacé son abonnement : accepté seulement si l'ancien appartient déjà à ce compte. */
function renew(uid, { oldEndpoint, subscription } = {}, ctx) {
  const old = _byEndpoint(oldEndpoint);
  if (!old || old.user_id !== uid) throw new PushError(404, 'Appareil inconnu.', 'unknown_device');
  const endpoint = T.checkEndpoint(subscription?.endpoint), keys = T.checkKeys(subscription?.keys);
  if (!endpoint || !keys) throw new PushError(400, 'Ce navigateur n\'est pas pris en charge.', 'bad_subscription');
  db.runTransaction(() => {
    const other = _byEndpoint(endpoint);
    if (other && other.id !== old.id) _drop(other);
    conn().prepare('UPDATE push_subscriptions SET endpoint = ?, p256dh = ?, auth = ?, fails = 0 WHERE id = ?').run(endpoint, keys.p256dh, keys.auth, old.id);
    _touch(old, uid, ctx.sid);
  });
  return { ok: true };
}

/**
 * Au chargement du jeu : l'abonnement présent dans ce navigateur est-il celui du compte connecté ? Celui d'un AUTRE compte est supprimé
 * (le navigateur a changé de joueur) ; `known: false` → le client se désabonne localement (appareil retiré ailleurs).
 */
function check(uid, { endpoint, lang } = {}, { sid }) {
  const r = _byEndpoint(endpoint);
  if (!r) return { known: false };
  if (r.user_id !== uid) { db.runTransaction(() => _drop(r)); return { known: false }; }
  _touch(r, uid, sid, lang ? TEXT.lang(lang) : null);
  return { known: true, publicKey: transport().available ? T.vapid().publicKey : null };
}

function _drop(row) {
  conn().prepare("UPDATE push_deliveries SET status = 'cancelled' WHERE sub_id = ? AND status = 'pending'").run(row.id);
  conn().prepare('DELETE FROM push_subscriptions WHERE id = ?').run(row.id);
  if (!conn().prepare('SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1').get(row.user_id)) _forget(row.user_id);
}
/** Plus rien à surveiller pour ce compte : à la prochaine activation, on repart de l'état du moment. */
function _forget(uid) {
  conn().prepare('DELETE FROM push_watch WHERE user_id = ?').run(uid);
  conn().prepare("UPDATE push_events SET status = 'cancelled' WHERE user_id = ? AND status = 'pending'").run(uid);
}
function unsubscribe(uid, { id = null, endpoint = null } = {}) {
  const r = _subs(uid).find(d => d.id === Number(id) || (endpoint && d.endpoint === endpoint));
  if (r) db.runTransaction(() => _drop(r));
  return view(uid);
}
/** Déconnexion ou changement de compte dans ce navigateur : ses abonnements sont supprimés. Ne lève jamais. */
function revokeSession(sid) {
  if (!sid) return 0;
  try {
    const rows = conn().prepare('SELECT * FROM push_subscriptions WHERE session_tag = ?').all(tagOf(sid));
    if (rows.length) db.runTransaction(() => rows.forEach(_drop));
    return rows.length;
  } catch (err) { console.error('[push] révocation', err.message); return 0; }
}
/** Mot de passe changé : les autres sessions sont fermées, leurs appareils aussi ; celui-ci garde ses notifications. */
function keepSession(uid, sid) {
  try {
    const tag = tagOf(sid), rows = _subs(uid);
    db.runTransaction(() => rows.forEach(r => (r.session_tag === tag ? _touch(r, uid, sid) : _drop(r))));
  } catch (err) { console.error('[push] mot de passe', err.message); }
}

function setPrefs(uid, input = {}) {
  const set = {}, bool = (k, v) => { if (typeof v !== 'boolean') throw new PushError(400, `${k} : true ou false attendu.`, 'bad_prefs'); return v ? 1 : 0; };
  if (input.enabled !== undefined) set.enabled = bool('enabled', input.enabled);
  for (const [k, v] of Object.entries(input.cats ?? {})) { if (!CATS.includes(k)) throw new PushError(400, 'Catégorie inconnue.', 'bad_prefs'); set[`c_${k}`] = bool(k, v); }
  if (input.quiet !== undefined) {
    const q = input.quiet ?? {};
    if (q.on !== undefined) set.quiet = bool('quiet', q.on);
    for (const [k, col] of [['from', 'quiet_from'], ['to', 'quiet_to']]) if (q[k] !== undefined) {
      if (!Number.isInteger(q[k]) || q[k] < 0 || q[k] > 23) throw new PushError(400, 'Heure invalide.', 'bad_prefs');
      set[col] = q[k];
    }
  }
  const now = Date.now();
  return db.runTransaction(() => {
    const before = prefs(uid);
    // Résumé : seulement les semaines qui se terminent APRÈS l'activation
    if (set.c_weekly && !(before.enabled && before.cats.weekly)) set.weekly_since = now;
    if (set.enabled && !before.enabled) set.weekly_since = now;
    conn().prepare('INSERT OR IGNORE INTO push_prefs (user_id, updated_ms) VALUES (?, ?)').run(uid, now);
    const cols = Object.keys(set);
    conn().prepare(`UPDATE push_prefs SET ${cols.map(c => `${c} = ?, `).join('')}updated_ms = ? WHERE user_id = ?`).run(...cols.map(c => set[c]), now, uid);
    if (!prefs(uid).enabled) _forget(uid); else scan(uid, now);
    return prefs(uid);
  });
}

// ── État réel du compte (lecture seule, moteurs existants) ─────────────────────

const _open = fn => { try { return fn(); } catch (err) { console.error('[push] lecture', err.message); return []; } };
const _names = type => J(conn().prepare('SELECT names FROM village_catalog WHERE id = ?').get(type)?.names, {});

/** Minuteries en cours : [{ subject, cat, due }]. Village RÉEL seulement, bâtiments de recette et essais gratuits exclus. */
function _timers(uid, want) {
  const all = (sql, ...a) => _open(() => conn().prepare(sql).all(...a)), out = [];
  if (want.has('works')) {
    for (const b of all("SELECT id, work_target t, work_ends_ms e FROM village_buildings WHERE scope = 'real' AND user_id = ? AND work_ends_ms IS NOT NULL AND COALESCE(state, '') <> 'test'", uid)) out.push({ subject: `b:${b.id}:${b.t}`, cat: 'works', due: b.e });
    for (const k of all("SELECT track, work_target t, work_ends_ms e FROM village_tracks WHERE scope = 'real' AND user_id = ? AND work_ends_ms IS NOT NULL", uid)) out.push({ subject: `t:${k.track}:${k.t}`, cat: 'works', due: k.e });
    for (const y of all('SELECT material, work_target t, work_ends_ms e FROM village_yields WHERE user_id = ? AND work_ends_ms IS NOT NULL', uid)) out.push({ subject: `y:${y.material}:${y.t}`, cat: 'works', due: y.e });   // #204
    for (const p of all("SELECT px, py, ends_ms e FROM village_parcel_sites WHERE scope = 'real' AND user_id = ?", uid)) out.push({ subject: `p:${p.px}:${p.py}`, cat: 'works', due: p.e });
  }
  if (want.has('craft')) {
    // Fonte (#203) : une seule annonce, quand la file s'arrête (lot fini ou stock plein), jamais à chaque lingot
    for (const x of all("SELECT id, COALESCE(stop_ms, ready_ms) e FROM village_smelts WHERE scope = 'real' AND user_id = ? AND claimed_ms IS NULL", uid)) out.push({ subject: `s:${x.id}`, cat: 'craft', due: x.e });
    for (const x of all("SELECT id, ready_ms e FROM chest_key_crafts WHERE scope = 'real' AND user_id = ? AND collected_ms IS NULL", uid)) out.push({ subject: `k:${x.id}`, cat: 'craft', due: x.e });
    for (const x of all('SELECT id, ready_ms e FROM leather_crafts WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `l:${x.id}`, cat: 'craft', due: x.e });
    for (const x of all('SELECT id, ready_ms e FROM potion_crafts WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `r:${x.id}`, cat: 'craft', due: x.e });   // #228
    for (const x of all('SELECT id, ready_ms e FROM pharmacy_batches WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `h:${x.id}`, cat: 'craft', due: x.e });   // #279
    for (const x of all('SELECT id, ready_ms e FROM sawmill_crafts WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `w:${x.id}`, cat: 'craft', due: x.e });   // #281
    for (const x of all('SELECT id, ready_ms e FROM charcoal_batches WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `c:${x.id}`, cat: 'craft', due: x.e });   // #296 : lot entier, jamais à chaque unité
    for (const x of all('SELECT id, ready_ms e FROM mechanics_crafts WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `g:${x.id}`, cat: 'craft', due: x.e });   // #287
    for (const x of all('SELECT id, ready_ms e FROM compost_batches WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `q:${x.id}`, cat: 'craft', due: x.e });   // #239
  }
  if (want.has('craft')) for (const x of all('SELECT id, ready_ms e FROM mana_batches WHERE user_id = ? AND collected_ms IS NULL', uid)) out.push({ subject: `m:${x.id}`, cat: 'craft', due: x.e });   // #263
  if (want.has('return')) for (const x of all("SELECT id, ends_ms e FROM creature_explorations WHERE user_id = ? AND test = 0 AND status = 'away'", uid)) out.push({ subject: `x:${x.id}`, cat: 'return', due: x.e });
  if (want.has('return')) for (const x of all("SELECT id, ready_ms e FROM training_sessions WHERE user_id = ? AND status = 'active'", uid)) out.push({ subject: `e:${x.id}`, cat: 'return', due: x.e });   // #214
  return out;
}
const _crop = r => Grid.cropState({ durationMs: r.duration_ms, waterNeeded: r.water_needed, waterGiven: r.water_given, grownMs: r.grown_ms, sinceMs: r.since_ms, boostPct: r.boost_pct }, Date.now()).state;
const _crops = uid => _open(() => conn().prepare("SELECT * FROM village_crops WHERE scope = 'real' AND user_id = ? AND ended_ms IS NULL").all(uid)).map(r => ({ id: r.id, ripe: _crop(r) === 'ripe' }));
const _incs = (uid, now) => _open(() => require('./creatures').incubationStates(uid, now));

/** Catégories réellement écoutées : cochées par le joueur et ouvertes par l'admin. */
function _wanted(p, s = settings()) {
  if (!p.enabled || !s.enabled) return new Set();
  return new Set(CATS.filter(k => p.cats[k] && !s.off.includes(k) && (k !== 'craft' || p.cats.works)));
}

/** Compare l'état réel au dernier état observé et enregistre les événements NOUVEAUX. Un seul compte, dans une transaction. */
function scan(uid, now = Date.now()) {
  const want = _wanted(prefs(uid));
  const old = new Map(conn().prepare('SELECT * FROM push_watch WHERE user_id = ?').all(uid).map(r => [r.subject, r]));
  const put = conn().prepare('INSERT INTO push_watch (user_id, subject, state, due_ms) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, subject) DO UPDATE SET state = excluded.state, due_ms = excluded.due_ms');
  const seen = new Set();
  const event = (cat, key, ref) => { if (want.has(cat)) _stat(cat, 'event', conn().prepare('INSERT OR IGNORE INTO push_events (user_id, cat, key, ref, at_ms) VALUES (?, ?, ?, ?, ?)').run(uid, cat, key, JSON.stringify(ref), now).changes); };
  const state = (subject, value, then) => {
    seen.add(subject);
    const prev = old.get(subject);
    if (prev?.state === value) return;
    put.run(uid, subject, value, null);
    if (prev) then(prev.state);
  };
  if (want.has('incubation') || want.has('egg')) for (const i of _incs(uid, now)) {
    state(`i:${i.id}`, i.ready ? 'ready' : i.stopped ? 'stop' : 'run', () => {
      if (i.ready) event('egg', `ready:${i.id}`, { inc: i.id });
      else if (i.stopped) event('incubation', `stop:${i.id}:${now}`, { inc: i.id });   // une fois par pause : tant que l'œuf reste arrêté, l'état ne change plus
    });
  }
  if (want.has('return')) for (const c of _crops(uid)) state(`c:${c.id}`, c.ripe ? 'ripe' : 'run', () => { if (c.ripe) event('return', `crop:${c.id}`, { crop: c.id }); });
  // Minuteries : retenues tant qu'elles courent, puis conclues à l'échéance — même si le jeu a déjà rangé la ligne d'origine
  for (const t of _timers(uid, want)) {
    const prev = old.get(t.subject);
    if (t.due > now) { seen.add(t.subject); if (prev?.due_ms !== t.due) put.run(uid, t.subject, t.cat, t.due); }
    else if (prev?.due_ms > t.due) prev.due_ms = t.due;   // #247 : échéance avancée par un coup de main depuis le dernier passage, déjà atteinte
  }
  for (const [subject, w] of old) {
    if (seen.has(subject)) continue;
    if (w.due_ms != null && w.due_ms <= now) event(w.state, `${subject}:${w.due_ms}`, { timer: subject, due: w.due_ms });
    conn().prepare('DELETE FROM push_watch WHERE user_id = ? AND subject = ?').run(uid, subject);
  }
  if (want.has('weekly')) _weekly(uid, now, event);
}

// ── Résumé hebdomadaire ────────────────────────────────────────────────────────

const _local = ms => ms + cal.tzOffsetMs(new Date(ms));
const _utc = local => { const g = local - cal.tzOffsetMs(new Date(local)); return local - cal.tzOffsetMs(new Date(g)); };

/** Dernier rendez-vous passé (heure de Bruxelles, changements d'heure compris) : { slot, week } ; `week` = lundi de sa semaine. */
function weeklySlot(now, s = settings()) {
  const day = Math.floor(_local(now) / DAY) * DAY;
  for (let k = 0; k < 8; k++) {
    const d = day - k * DAY, dow = new Date(d).getUTCDay() || 7;
    if (dow !== s.weeklyDay) continue;
    const slot = _utc(d + s.weeklyHour * HOUR);
    if (slot <= now) return { slot, week: new Date(d - (dow - 1) * DAY).toISOString().slice(0, 10) };
  }
  return null;
}
/** Nouveautés du changelog joueur publiées dans ]from, to], plus récentes d'abord ; jamais les annonces « Bientôt ». */
function weeklyNews(uid, from, to) {
  const created = cal.parseUtc(db.getUserById(uid)?.created_at)?.getTime() ?? 0;
  const at = v => cal.parseUtc(v)?.getTime() ?? NaN;
  return require('./news')._internal._visible(new Date(Date.now()), { registered: true })
    .filter(r => r.kind && r.category !== 'soon' && at(r.publish_at) > Math.max(from, created) && at(r.publish_at) <= to && !(at(r.available_at) > to));
}
function _weekly(uid, now, event) {
  const w = weeklySlot(now), since = _prefRow(uid)?.weekly_since;
  if (!w || now - w.slot > WEEKLY_GRACE || !since || since >= w.slot) return;
  if (conn().prepare('SELECT 1 FROM push_events WHERE user_id = ? AND key = ?').get(uid, `weekly:${w.week}`)) return;
  const last = J(conn().prepare("SELECT ref FROM push_events WHERE user_id = ? AND cat = 'weekly' AND key <> ? ORDER BY id DESC LIMIT 1").get(uid, `weekly:${w.week}`)?.ref, null);
  const from = Math.max(w.slot - 7 * DAY, last?.to ?? 0);   // horaire changé en cours de semaine : rien n'est répété
  if (weeklyNews(uid, from, w.slot).length) event('weekly', `weekly:${w.week}`, { from, to: w.slot });
}

// ── Pertinence au moment de l'envoi ────────────────────────────────────────────

/** Fait encore vrai et utile ? Rend de quoi rédiger le texte, sinon null (événement périmé, annulé). */
function _fact(uid, e, ref, now, cache) {
  const one = (sql, ...a) => _open(() => [conn().prepare(sql).get(...a)])[0] ?? null;
  if (ref.inc) {
    const i = (cache.incs ??= _incs(uid, now)).find(x => x.id === ref.inc);
    if (!i || (e.cat === 'egg' ? !i.ready : !i.stopped)) return null;
    return { kind: e.cat === 'egg' ? 'ready' : 'stop', heat: i.heat, care: i.care, building: i.buildingId };
  }
  if (ref.crop) return (cache.crops ??= _crops(uid)).some(c => c.id === ref.crop && c.ripe) ? { kind: 'crop' } : null;
  if (ref.to) { const items = weeklyNews(uid, ref.from, ref.to); return items.length ? { kind: 'news', items } : null; }
  const [k, a, b] = String(ref.timer ?? '').split(':'), recent = now - ref.due <= SEEN_GRACE;
  const done = (r, target) => !!r && ((r.e === ref.due && r.e <= now) || (r.e !== ref.due && r.level >= target && recent));
  if (k === 'b') {
    const r = one("SELECT type, level, work_ends_ms e FROM village_buildings WHERE id = ? AND scope = 'real' AND user_id = ?", Number(a), uid);
    return done(r, Number(b)) ? { kind: 'building', names: _names(r.type), level: Number(b), building: Number(a) } : null;
  }
  if (k === 't') return done(one("SELECT level, work_ends_ms e FROM village_tracks WHERE scope = 'real' AND user_id = ? AND track = ?", uid, a), Number(b)) ? { kind: 'forge' } : null;
  if (k === 'y') return done(one('SELECT level, work_ends_ms e FROM village_yields WHERE user_id = ? AND material = ?', uid, a), Number(b)) ? { kind: 'forge' } : null;   // #204
  if (k === 'p') {
    const w = one("SELECT ends_ms e FROM village_parcel_sites WHERE scope = 'real' AND user_id = ? AND px = ? AND py = ?", uid, Number(a), Number(b));
    const got = !w && recent && one("SELECT 1 FROM village_parcels WHERE scope = 'real' AND user_id = ? AND px = ? AND py = ?", uid, Number(a), Number(b));
    return (w && w.e <= now) || got ? { kind: 'parcel' } : null;
  }
  if (k === 's') return one('SELECT 1 FROM village_smelts WHERE id = ? AND user_id = ? AND claimed_ms IS NULL AND COALESCE(stop_ms, ready_ms) <= ?', Number(a), uid, now) ? { kind: 'smelt' } : null;
  if (k === 'k') return one('SELECT 1 FROM chest_key_crafts WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'key' } : null;
  if (k === 'l') return one('SELECT 1 FROM leather_crafts WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'leather' } : null;
  if (k === 'r') return one('SELECT 1 FROM potion_crafts WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'potion' } : null;   // #228
  if (k === 'h') return one('SELECT 1 FROM pharmacy_batches WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'remedy' } : null;   // #279
  if (k === 'w') { const x = one('SELECT item FROM sawmill_crafts WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now); return x ? { kind: x.item === 'planche_bois' ? 'planks' : 'cart' } : null; }   // #281
  if (k === 'c') return one('SELECT 1 FROM charcoal_batches WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'charcoal' } : null;   // #296
  if (k === 'g') return one('SELECT 1 FROM mechanics_crafts WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'parts' } : null;   // #287
  if (k === 'q') return one('SELECT 1 FROM compost_batches WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'compost' } : null;   // #239
  if (k === 'm') return one('SELECT 1 FROM mana_batches WHERE id = ? AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?', Number(a), uid, now) ? { kind: 'mana' } : null;   // #263
  if (k === 'e') return one("SELECT 1 FROM training_sessions WHERE id = ? AND user_id = ? AND status = 'active' AND ready_ms <= ?", Number(a), uid, now) ? { kind: 'training' } : null;
  if (k === 'x') { const x = one("SELECT kind FROM creature_explorations WHERE id = ? AND user_id = ? AND status = 'away' AND ends_ms <= ?", Number(a), uid, now); return x ? { kind: x.kind === 'adventure' ? 'adventure' : 'expedition' } : null; }   // #188
  return null;
}

/** Heures calmes du joueur (heure de Bruxelles) : l'envoi attend la fin de la plage. */
function isQuiet(q, now) {
  if (!q.on || q.from === q.to) return false;
  const h = new Date(_local(now)).getUTCHours();
  return q.from < q.to ? h >= q.from && h < q.to : h >= q.from || h < q.to;
}

const _stat = (cat, outcome, n = 1) => { if (n > 0) conn().prepare('INSERT INTO push_stats (day, cat, outcome, n) VALUES (?, ?, ?, ?) ON CONFLICT(day, cat, outcome) DO UPDATE SET n = n + excluded.n').run(new Date(Date.now()).toISOString().slice(0, 10), cat, outcome, n); };
function _close(e, status) { if (conn().prepare('UPDATE push_events SET status = ? WHERE id = ? AND status <> ?').run(status, e.id, status).changes) _stat(e.cat, status); }

/** Événements encore valables parmi `events` ; `close` : les autres sont clos (périmés ou annulés). */
function _valid(uid, events, now, close = true) {
  const drop = (e, status) => { if (close) _close(e, status); };
  const want = _wanted(prefs(uid)), cache = {}, out = [];
  for (const e of events) {
    if (now - e.at_ms > EVENT_TTL) { drop(e, 'expired'); continue; }
    const f = want.has(e.cat) ? _fact(uid, e, J(e.ref, {}), now, cache) : null;
    if (f) out.push({ e, f }); else drop(e, 'cancelled');
  }
  return out;
}

/** Réunit les événements en attente d'un compte en un message (activité) et un résumé (nouveautés) ; prépare un envoi par appareil. */
function compose(uid, now = Date.now()) {
  const s = settings(), p = prefs(uid);
  const pending = conn().prepare("SELECT * FROM push_events WHERE user_id = ? AND status = 'pending' ORDER BY id").all(uid);
  if (!pending.length || isQuiet(p.quiet, now)) return 0;
  const ok = _valid(uid, pending, now), subs = _subs(uid);
  let n = 0;
  for (const kind of ['activity', 'weekly']) {
    const list = ok.filter(x => (x.e.cat === 'weekly') === (kind === 'weekly'));
    if (!list.length || !subs.length) continue;
    if (kind === 'activity') {
      const r = conn().prepare("SELECT MAX(created_ms) last, SUM(created_ms > ?) day FROM push_messages WHERE user_id = ? AND kind = 'activity'").get(now - DAY, uid);
      if ((r.last && now - r.last < s.gapMinutes * MIN) || (r.day ?? 0) >= s.dailyMax) continue;   // attend, réuni avec la suite
    }
    const id = Number(conn().prepare('INSERT INTO push_messages (user_id, kind, created_ms, expires_ms) VALUES (?, ?, ?, ?)').run(uid, kind, now, now + TTL_S[kind] * 1000).lastInsertRowid);
    for (const { e } of list) conn().prepare("UPDATE push_events SET message_id = ?, status = 'sent' WHERE id = ? AND status = 'pending'").run(id, e.id);
    for (const d of subs) conn().prepare('INSERT INTO push_deliveries (message_id, sub_id, user_id, next_ms) VALUES (?, ?, ?, ?)').run(id, d.id, uid, now);
    n++;
  }
  return n;
}

// ── Envoi ──────────────────────────────────────────────────────────────────────

const _naming = () => { try { return require('./creatures').settings().naming; } catch (_) { return null; } };

/** Une livraison due : réservée avant l'envoi (jamais deux fois), revérifiée, puis envoyée. */
async function _deliver(d, now) {
  const claim = db.runTransaction(() => {
    if (!conn().prepare("UPDATE push_deliveries SET status = 'sending', attempts = attempts + 1 WHERE message_id = ? AND sub_id = ? AND status = 'pending'").run(d.message_id, d.sub_id).changes) return null;
    const end = status => { conn().prepare('UPDATE push_deliveries SET status = ? WHERE message_id = ? AND sub_id = ?').run(status, d.message_id, d.sub_id); return null; };
    const m = conn().prepare('SELECT * FROM push_messages WHERE id = ?').get(d.message_id), sub = conn().prepare('SELECT * FROM push_subscriptions WHERE id = ? AND user_id = ?').get(d.sub_id, d.user_id);
    if (!m || !sub || m.expires_ms <= now) return end('cancelled');
    if (db.getUserAuthVersion(sub.user_id) !== sub.auth_version) { _drop(sub); return end('cancelled'); }   // mot de passe changé ou compte supprimé
    if (isQuiet(prefs(d.user_id).quiet, now)) return end('cancelled');
    const facts = _valid(d.user_id, conn().prepare("SELECT * FROM push_events WHERE message_id = ? AND status = 'sent' ORDER BY id").all(m.id), now, false);
    if (!facts.length) return end('cancelled');
    return { m, sub, cat: m.kind === 'weekly' ? 'weekly' : facts[0].e.cat, payload: TEXT.render(m, facts.map(x => x.f), sub.lang, _naming()) };
  });
  if (!claim) return;
  const { m, sub, cat } = claim, attempts = d.attempts + 1;
  let r;
  try { r = await transport().send(sub, claim.payload, { ttl: Math.max(60, Math.floor((m.expires_ms - now) / 1000)), topic: m.kind === 'weekly' ? 'dig-news' : null }); }
  catch (err) { r = { status: 0, retryAfter: null, error: err.code || 'erreur' }; }
  db.runTransaction(() => {
    const out = _outcome(r.status);
    const next = now + Math.max(RETRY_MS[attempts - 1] ?? 0, Math.min(r.retryAfter ?? 0, 3600) * 1000);
    const retry = out === 'retry' && attempts <= RETRY_MS.length && next < m.expires_ms;
    const status = out === 'ok' ? 'sent' : out === 'gone' ? 'gone' : retry ? 'pending' : 'failed';
    conn().prepare('UPDATE push_deliveries SET status = ?, http = ?, next_ms = ? WHERE message_id = ? AND sub_id = ?').run(status, r.status, retry ? next : now, m.id, sub.id);
    _stat(cat, status === 'pending' ? 'retry' : status === 'sent' ? 'delivered' : status);
    _afterSend(sub, out);
  });
}
/** Réponse du service de notification → ok | gone (abonnement mort) | retry (passager) | refused. */
const _outcome = s => (s >= 200 && s < 300 ? 'ok' : s === 404 || s === 410 ? 'gone' : s === 0 || s === 408 || s === 429 || s >= 500 ? 'retry' : 'refused');
function _afterSend(sub, out) {
  if (out === 'gone' || (out === 'refused' && sub.fails + 1 >= 5)) _drop(sub);
  else if (out === 'refused') conn().prepare('UPDATE push_subscriptions SET fails = fails + 1 WHERE id = ?').run(sub.id);
  else if (out === 'ok' && sub.fails) conn().prepare('UPDATE push_subscriptions SET fails = 0 WHERE id = ?').run(sub.id);
}

/** Essai demandé par le joueur : CET appareil seulement, texte fixe, aucun événement enregistré. */
async function sendTest(uid, { endpoint } = {}) {
  const sub = _byEndpoint(endpoint);
  if (!sub || sub.user_id !== uid) throw new PushError(404, 'Active d\'abord cet appareil.', 'unknown_device');
  if (!settings().enabled || !transport().available) throw new PushError(503, 'Les notifications sont en pause pour le moment.', 'push_off');
  let r;
  try { r = await transport().send(sub, TEXT.test(sub.lang), { ttl: TTL_S.test, topic: 'dig-test' }); } catch (_) { r = { status: 0 }; }
  const out = _outcome(r.status);
  db.runTransaction(() => { _stat('test', out === 'ok' ? 'delivered' : out === 'gone' ? 'gone' : 'failed'); _afterSend(sub, out); });
  if (out !== 'ok') throw new PushError(502, 'Le service de notification n\'a pas répondu : réessaie plus tard.', out === 'gone' ? 'gone' : 'send_failed');
  return { ok: true };
}

// ── Passage périodique ─────────────────────────────────────────────────────────

let _busy = false, _purgedDay = null;
/** Un passage : comptes abonnés seulement, puis livraisons dues. Jamais deux à la fois. */
async function tick(now = Date.now()) {
  if (_busy || !settings().enabled || !transport().available) return { skipped: true };
  _busy = true;
  let users = 0, sent = 0;
  try {
    _purge(now);
    for (const { user_id: uid } of conn().prepare('SELECT DISTINCT p.user_id FROM push_prefs p JOIN push_subscriptions d ON d.user_id = p.user_id WHERE p.enabled = 1').all()) {
      users++;
      try { db.runTransaction(() => { scan(uid, now); compose(uid, now); }); } catch (err) { console.error('[push] passage', err.message); }
    }
    const due = conn().prepare("SELECT * FROM push_deliveries WHERE status = 'pending' AND next_ms <= ? ORDER BY next_ms LIMIT 500").all(now);
    for (let i = 0; i < due.length; i += 10) {
      const r = await Promise.allSettled(due.slice(i, i + 10).map(d => _deliver(d, now)));
      for (const x of r) if (x.status === 'rejected') console.error('[push] livraison', x.reason?.message);
    }
    sent = due.length;
  } finally { _busy = false; }
  return { users, sent };
}
function _purge(now) {
  const day = Math.floor(now / DAY);
  if (_purgedDay === day) return;
  _purgedDay = day;
  db.runTransaction(() => {
    conn().prepare('SELECT * FROM push_subscriptions WHERE seen_ms < ?').all(now - STALE_DEVICE).forEach(_drop);
    conn().prepare("DELETE FROM push_events WHERE at_ms < ? AND status <> 'pending'").run(now - KEEP);
    conn().prepare('DELETE FROM push_deliveries WHERE message_id IN (SELECT id FROM push_messages WHERE created_ms < ?)').run(now - KEEP);
    conn().prepare('DELETE FROM push_messages WHERE created_ms < ?').run(now - KEEP);
  });
}
/** Au démarrage : un envoi en cours lors de l'arrêt a peut-être abouti, il n'est pas refait. */
function start(intervalMs = MIN) {
  const n = conn().prepare("UPDATE push_deliveries SET status = 'failed' WHERE status = 'sending'").run().changes;
  const t = transport();
  console.log(`[push] notifications du téléphone : ${t.available ? 'actives' : t.reason}${n ? ` (${n} envoi(s) interrompu(s), non refaits)` : ''}`);
  if (!t.available) return null;
  try { T.vapid(); } catch (err) { console.error('[push] clé du serveur illisible', err.message); _transport = { mode: 'off', available: false, reason: 'clé du serveur illisible', send: async () => { throw new Error('off'); } }; return null; }
  const timer = setInterval(() => { tick().catch(err => console.error('[push]', err.message)); }, intervalMs);
  timer.unref();
  return timer;
}

// ── Admin : volumes agrégés seulement ──────────────────────────────────────────

function adminView(now = Date.now()) {
  const n = (sql, ...a) => conn().prepare(sql).get(...a).n, s = settings();
  const since = new Date(now - 13 * DAY).toISOString().slice(0, 10), by = {};
  for (const r of conn().prepare('SELECT cat, outcome, SUM(n) n FROM push_stats WHERE day >= ? GROUP BY cat, outcome').all(since)) (by[r.cat] ??= {})[r.outcome] = r.n;
  const slot = weeklySlot(now + 7 * DAY, s);
  return { settings: s, transport: { available: transport().available, reason: transport().reason }, nextWeekly: slot ? new Date(slot.slot).toISOString() : null,
    accounts: n('SELECT COUNT(DISTINCT p.user_id) n FROM push_prefs p JOIN push_subscriptions d ON d.user_id = p.user_id WHERE p.enabled = 1'), devices: n('SELECT COUNT(*) n FROM push_subscriptions'),
    pending: n("SELECT COUNT(*) n FROM push_events WHERE status = 'pending'"),
    cats: CATS.map(k => ({ key: k, active: !s.off.includes(k), accounts: n(`SELECT COUNT(*) n FROM push_prefs p WHERE enabled = 1 AND c_${k} = 1 AND EXISTS (SELECT 1 FROM push_subscriptions d WHERE d.user_id = p.user_id)`), stats: by[k] ?? {} })), test: by.test ?? {} };
}

module.exports = { CATS, PushError, init, settings, updateSettings, prefs, setPrefs, view, subscribe, renew, check, unsubscribe, revokeSession, keepSession, sendTest, scan, compose, tick, start, weeklySlot, weeklyNews, isQuiet, deviceLabel, adminView,
  _setTransport: t => { _transport = t; } };
