'use strict';
/**
 * rooms.js — « Salles enfouies » (#249, GO du propriétaire du 29/12/2026) : une porte trouvée en minant, dégagée en quelques coups, qui ouvre une épreuve.
 *
 *   - DÉCOUVERTE : blocs ordinaires finis à la main et validés (creatures.ordinaryProgress, même preuve que les sceaux #232, curseur propre). Jamais
 *     l'Auto-Dig, une bombe, une rune ou un bloc légendaire. Le bloc suivant, ses gains et tous les autres tirages ne sont ni lus ni modifiés.
 *     Première porte garantie entre `introMin` et `introMax` blocs, puis 1 chance sur `odds` par bloc, garantie à `pity`, au plus `dailyMax` par jour
 *     (Bruxelles). Une seule porte fermée par type de salle : sans type libre ou au plafond du jour, le compteur attend.
 *   - DÉGAGEMENT : `taps` coups figés à la découverte, comptés ici ; aucun coût, gain, classement ni mission. Le type de salle reste caché jusqu'à l'ouverture.
 *   - SALLE : une entrée du registre ROOMS = un mode déjà en ligne de challenges.js. Entrer ouvre ce mode, avec ses règles, sa progression et ses
 *     récompenses : passer par une porte ou par la page Épreuves revient au même. Un mode fermé ou impossible au joueur ne donne jamais de porte.
 *   - DRAPEAU `buried_rooms` (#131) : OFF = plus de porte ni de liste ; portes, coups et salles conservés. Privé/pilote : RÉEL pour les comptes listés.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const { FilonError: RoomError, dayOf } = require('./filons');

const KEY = 'buried_rooms';
/** `mode` : épreuve ouverte. `ready` : le joueur peut-il y jouer ? `last` : seulement une fois les autres salles connues. */
const ROOMS = [
  { id: 'veins', mode: 'filons', label: 'Sanctuaire des filons' },
  { id: 'echoes', mode: 'tower', label: 'Galerie des échos' },
  { id: 'beacons', mode: 'galleries', label: 'Galerie des balises' },   // #251
  { id: 'depths', mode: 'survival', label: 'Arène des profondeurs', last: true, ready: uid => require('./survival').summary(uid).eligible },
];
const BY_ID = new Map(ROOMS.map(r => [r.id, r]));
/** Barème provisoire et réversible du ticket. */
const DEFAULTS = { introMin: 10, introMax: 20, odds: 100, pity: 150, dailyMax: 3, taps: 6, rooms: Object.fromEntries(ROOMS.map(r => [r.id, true])) };
const LIMITS = { introMin: [1, 200], introMax: [1, 200], odds: [5, 10_000], pity: [5, 10_000], dailyMax: [0, 20], taps: [3, 10] };
const TAP_MS = 80, MAX_BATCH = 3;   // même écart minimal entre deux frappes que les duels et la Tour

const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS buried_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS buried_cursors (
      user_id       INTEGER PRIMARY KEY,
      last_manual   INTEGER NOT NULL,
      last_ordinary INTEGER,
      last_fossil   INTEGER,
      last_depth    INTEGER NOT NULL,
      season_id     INTEGER,
      blocks        INTEGER NOT NULL DEFAULT 0,
      since         INTEGER NOT NULL DEFAULT 0,
      intro_at      INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS buried_doors (
      id        TEXT    PRIMARY KEY,
      user_id   INTEGER NOT NULL,
      room      TEXT    NOT NULL,
      source    TEXT    NOT NULL CHECK (source IN ('intro', 'roll', 'pity')),
      depth     INTEGER NOT NULL,
      block     INTEGER NOT NULL,
      waited    INTEGER NOT NULL,
      season_id INTEGER,
      need      INTEGER NOT NULL,
      hits      INTEGER NOT NULL DEFAULT 0 CHECK (hits >= 0 AND hits <= need),
      found_ms  INTEGER NOT NULL,
      seen_ms   INTEGER,
      last_ms   INTEGER,
      opened_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_buried_doors_closed ON buried_doors (user_id, room) WHERE opened_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_buried_doors_user ON buried_doors (user_id, found_ms);
    CREATE TABLE IF NOT EXISTS buried_visits (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      room    TEXT    NOT NULL,
      at_ms   INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_buried_visits_user ON buried_visits (user_id, room, at_ms);
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

function open(userId) { try { return previews.access(KEY, userId).allowed === true; } catch (_) { return false; } }
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function _must(userId) { if (!open(userId)) throw new RoomError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM buried_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { ...DEFAULTS, ...d, rooms: { ...DEFAULTS.rooms, ...d.rooms }, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const pack = s => ({ ...Object.fromEntries(Object.keys(LIMITS).map(k => [k, s[k]])), rooms: { ...s.rooms } });
  const was = pack(settings()), next = pack(was);
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (input[k] !== undefined) {
    if (!Number.isInteger(input[k]) || input[k] < lo || input[k] > hi) throw new RoomError(400, `${k} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    next[k] = input[k];
  }
  for (const [id, on] of Object.entries(input.rooms ?? {})) {
    if (!BY_ID.has(id) || typeof on !== 'boolean') throw new RoomError(400, `Salle « ${id} » : oui ou non.`, 'bad_setting');
    next.rooms[id] = on;
  }
  if (next.introMin > next.introMax) throw new RoomError(400, 'Première porte : le minimum dépasse le maximum.', 'bad_setting');
  const data = JSON.stringify(next);
  if (data === JSON.stringify(was)) return { changed: false };
  conn().prepare(`INSERT INTO buried_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data, actor);
  console.log(`[salles] Réglages modifiés par ${actor} : ${data}`);
  return { changed: true };
}

// ── Découverte ───────────────────────────────────────────────────────────────────

/** Épreuve ouverte à ce compte ? Une panne d'un mode ferme sa salle, jamais le minage. */
function _live(userId, room, s) {
  if (!s.rooms[room.id]) return false;
  try { return require('./challenges').MODES.some(m => m.id === room.mode && m.open(userId)); } catch (err) { console.error(`[salles] ${room.id}`, err.message); return false; }
}
const _ready = (userId, room) => { try { return !room.ready || room.ready(userId) === true; } catch (_) { return false; } };
const _doors = userId => conn().prepare('SELECT * FROM buried_doors WHERE user_id = ? ORDER BY found_ms, id').all(userId);

/** Salles qui peuvent apparaître maintenant : jamais une porte déjà en attente ; les types jamais vus d'abord. */
function candidates(userId, s = settings()) {
  const doors = _doors(userId), known = new Set(doors.map(d => d.room)), waiting = new Set(doors.filter(d => d.opened_ms == null).map(d => d.room));
  const live = ROOMS.filter(r => _live(userId, r, s));
  const free = live.filter(r => !waiting.has(r.id) && _ready(userId, r) && (!r.last || known.has(r.id) || live.every(o => o.last || known.has(o.id))));
  const fresh = free.filter(r => !known.has(r.id));
  return fresh.length ? fresh : free;
}
/** Une découverte à ce bloc ? `since` : blocs admissibles depuis la dernière, celui-ci compris. */
function draw({ first, since, introAt }, s, rand = Math.random) {
  if (first) return since >= introAt ? 'intro' : null;
  if (since >= s.pity) return 'pity';
  return rand() * s.odds < 1 ? 'roll' : null;
}

/** Après une sauvegarde acceptée : au plus une porte. Renvoie { id, depth } ou null. */
function onSave(userId, { seasonStats = null, rand = Math.random } = {}) {
  if (!open(userId) || !creatures.ordinaryOpen()) return null;
  return db.runTransaction(() => {
    const c = conn(), s = settings(), now = _now(), kept = c.prepare('SELECT * FROM buried_cursors WHERE user_id = ?').get(userId);
    let cur = kept, p = creatures.ordinaryProgress(userId, seasonStats, kept, 0);
    if (!kept) {
      cur = { since: 0, intro_at: s.introMin + Math.floor(rand() * (s.introMax - s.introMin + 1)) };
      // Compte tout neuf : ses tout premiers blocs comptent ; ancien compte : départ d'ici, sans rétro-tirage
      if (p.manual <= s.introMax) p = creatures.ordinaryProgress(userId, seasonStats, { last_manual: 0, last_ordinary: 0, last_fossil: 0, last_depth: 0, season_id: p.season }, 0);
    } else if (p.pending) return null;
    const n = creatures.antibotHold(userId, now) ? 0 : p.blocks;
    let since = cur.since, found = null;
    if (n > 0) {
      const pool = candidates(userId, s), doors = _doors(userId), today = dayOf(now);
      if (pool.length && doors.filter(d => dayOf(d.found_ms) === today).length < s.dailyMax) {
        for (let i = 0; i < n; i++) {
          since += 1;
          const source = found ? null : draw({ first: !doors.length, since, introAt: cur.intro_at }, s, rand);
          if (!source) continue;
          const room = pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
          found = { id: crypto.randomUUID(), depth: Math.max(1, p.depth - n + i + 1) };
          c.prepare('INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, season_id, need, found_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(found.id, userId, room.id, source, found.depth, p.manual - n + i + 1, since, p.season, s.taps, now);
          try { db.logUserEvent(userId, 'buried_door_found', { door: found.id, room: room.id, source, depth: found.depth, blocks: since }); } catch (_) { /* journal facultatif */ }
          since = 0;
        }
      }
    }
    c.prepare(`INSERT INTO buried_cursors (user_id, last_manual, last_ordinary, last_fossil, last_depth, season_id, blocks, since, intro_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, last_ordinary = excluded.last_ordinary, last_fossil = excluded.last_fossil, last_depth = excluded.last_depth,
        season_id = excluded.season_id, blocks = buried_cursors.blocks + excluded.blocks, since = excluded.since`).run(userId, p.manual, p.ordinary, p.fossil, p.depth, p.season, n, since, cur.intro_at);
    return found;
  });
}

// ── Dégager, entrer ──────────────────────────────────────────────────────────────

const _door = (userId, id) => { const d = conn().prepare('SELECT * FROM buried_doors WHERE id = ? AND user_id = ?').get(String(id ?? ''), userId); if (!d) throw new RoomError(404, 'Porte introuvable.', 'not_found'); return d; };
/** La salle n'est nommée qu'une fois la porte ouverte. */
const _card = d => ({ id: d.id, depth: d.depth, need: d.need, hits: d.hits, isNew: d.seen_ms == null, ...(d.opened_ms != null ? { room: d.room, mode: BY_ID.get(d.room)?.mode ?? null } : {}) });

/** Coups `from` + 1 à `to`. Renvoyé après une coupure : même état, rien de compté deux fois. */
function dig(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const d = _door(userId, body.id), { from, to } = body, now = _now();
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > d.need) throw new RoomError(400, 'Coups invalides.', 'bad_hits');
    if (to <= d.hits) return { door: _card(d), duplicate: true };
    if (from !== d.hits) throw new RoomError(409, 'Porte déjà avancée ailleurs : vue actualisée.', 'stale');
    if (to - from > MAX_BATCH || now - (d.last_ms ?? d.found_ms) < (to - from) * TAP_MS) throw new RoomError(409, 'Un coup à la fois.', 'too_fast');
    const opened = to === d.need;
    conn().prepare('UPDATE buried_doors SET hits = ?, last_ms = ?, seen_ms = COALESCE(seen_ms, ?), opened_ms = ? WHERE id = ?').run(to, now, now, opened ? now : null, d.id);
    if (opened) { try { db.logUserEvent(userId, 'buried_door_opened', { door: d.id, room: d.room }); } catch (_) { /* journal facultatif */ } }
    return { door: _card(_door(userId, d.id)) };
  });
}
/** « Plus tard » : la porte reste, son annonce se replie. */
function seen(userId, body = {}) {
  _must(userId);
  conn().prepare('UPDATE buried_doors SET seen_ms = COALESCE(seen_ms, ?) WHERE id = ?').run(_now(), _door(userId, body.id).id);
  return { seen: true };
}
/** Entrée dans une salle déjà ouverte : note la visite et rend l'épreuve à lancer ; tout le reste appartient à l'épreuve. */
function enter(userId, body = {}) {
  _must(userId);
  const room = BY_ID.get(String(body.room ?? '')), now = _now(), c = conn();
  if (!room || !c.prepare('SELECT 1 FROM buried_doors WHERE user_id = ? AND room = ? AND opened_ms IS NOT NULL').get(userId, room.id)) throw new RoomError(404, 'Salle pas encore découverte.', 'not_found');
  if (!_live(userId, room, settings())) throw new RoomError(409, 'Cette salle est fermée pour le moment.', 'closed');
  if (!c.prepare('SELECT 1 FROM buried_visits WHERE user_id = ? AND room = ? AND at_ms > ?').get(userId, room.id, now - 3000)) c.prepare('INSERT INTO buried_visits (user_id, room, at_ms) VALUES (?, ?, ?)').run(userId, room.id, now);
  return { room: room.id, mode: room.mode };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Portes à dégager et salles découvertes, celles dont l'épreuve est ouverte ; null = fermé. `needDigling` : une salle attend un premier Digling. */
function view(userId) {
  if (!open(userId)) return null;
  const s = settings(), live = new Map(ROOMS.filter(r => _live(userId, r, s)).map(r => [r.id, r])), doors = _doors(userId).filter(d => live.has(d.room));
  const rooms = ROOMS.filter(r => doors.some(d => d.room === r.id && d.opened_ms != null)).map(r => ({ room: r.id, mode: r.mode }));
  const known = new Set(doors.map(d => d.room));
  return { doors: doors.filter(d => d.opened_ms == null).map(_card), rooms,
    needDigling: rooms.length > 0 && [...live.values()].some(r => r.last && !known.has(r.id) && !_ready(userId, r)) && [...live.values()].every(r => r.last || known.has(r.id)) };
}

/** Panel : réglages, mesures par salle, dernières portes. */
function adminView() {
  const c = conn(), per = Object.fromEntries(c.prepare(`SELECT room, COUNT(*) found, COUNT(DISTINCT user_id) players, SUM(hits > 0) started, SUM(opened_ms IS NOT NULL) opened FROM buried_doors GROUP BY room`).all().map(r => [r.room, r]));
  const visits = Object.fromEntries(c.prepare('SELECT room, COUNT(*) n, COUNT(DISTINCT user_id) players FROM buried_visits GROUP BY room').all().map(r => [r.room, r]));
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: LIMITS,
    rooms: ROOMS.map(r => ({ id: r.id, label: r.label, mode: r.mode, found: per[r.id]?.found ?? 0, players: per[r.id]?.players ?? 0, started: per[r.id]?.started ?? 0, opened: per[r.id]?.opened ?? 0, visits: visits[r.id]?.n ?? 0, visitors: visits[r.id]?.players ?? 0 })),
    sources: c.prepare('SELECT source, COUNT(*) n, ROUND(AVG(waited), 1) blocks FROM buried_doors GROUP BY source ORDER BY source').all(),
    totals: c.prepare('SELECT COUNT(*) players, COALESCE(SUM(blocks), 0) blocks FROM buried_cursors').get(),
    recent: c.prepare('SELECT d.found_ms foundAt, u.username, d.room, d.source, d.depth, d.block, d.waited, d.hits, d.need, d.opened_ms openedAt FROM buried_doors d LEFT JOIN users u ON u.id = d.user_id ORDER BY d.found_ms DESC LIMIT 30').all() };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue249-buried-rooms-beta-public-2026-12-29',
  note: 'GO écrit du propriétaire du 29/12/2026 (#249) : salles enfouies, V1 jouable en bêta réelle, aucun nouveau GO nécessaire pour les détails et ajustements réversibles' };
/** Ouvre en bêta réelle une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[salles] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[salles] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/** Joueur (401 invité) : GET /api/rooms, POST /api/rooms/{dig,seen,enter}. Admin : GET/PUT /api/admin/rooms. Chaque réponse du joueur porte la vue à jour. */
function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, more = {}) => {
    if (err instanceof RoomError) return res.status(err.status).json({ error: err.message, code: err.code, ...more });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const route = (method, path, fn) => app[method](path, limit.challenges, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); } catch (err) {
      let v = null; if (err.status === 409) { try { v = view(uid); } catch (_) { v = null; } }
      return fail(res, err, `${method.toUpperCase()} ${path}`, v ? { view: v } : {});
    }
  });
  route('get', '/api/rooms', uid => { _must(uid); return { view: view(uid) }; });
  for (const [k, fn] of Object.entries({ dig, seen, enter })) route('post', `/api/rooms/${k}`, (uid, b) => { const result = fn(uid, b); return { ok: true, result, view: view(uid) }; });
  const admin = (method, fn) => app[method]('/api/admin/rooms', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/rooms`); }
  });
  admin('get', () => ({}));
  admin('put', req => updateSettings(req.body ?? {}, { actor: actorOf(req) }));
}

module.exports = { KEY, ROOMS, DEFAULTS, LIMITS, OPENING, init, applyOpening, isPublic, open, settings, updateSettings, candidates, draw, onSave, dig, seen, enter, view, adminView, register, _setNow };
