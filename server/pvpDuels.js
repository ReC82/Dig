'use strict';
/**
 * pvpDuels.js — Duels PvP quotidiens 1/2/3 minutes (#126, ticket du propriétaire du 08/12/2026).
 *
 * ⚠ GO PRODUCTION OBLIGATOIRE : drapeau serveur `pvp_mode` = off par défaut. OFF = aucune route joueur (404),
 *   aucun défi, aucun combat, aucun versement de fragment. Le passage à `on` exige le mot « GO » et une note
 *   (décision écrite du propriétaire) ; `pilot` = seuls les comptes listés (les deux participants).
 *
 * Règles (vérifiées par test/pvp-duels-126.test.js) :
 *   - duel 1 contre 1 entre comptes INSCRITS (session) : un défi ouvert est accepté atomiquement par un autre
 *     joueur éligible du MÊME palier quotidien ; puis chacun se déclare prêt (fenêtre READY_WINDOW_MS) ; refus,
 *     annulation et expiration ne consomment aucun quota ;
 *   - au plus `durations.length` (3) combats par joueur et par jour (Europe/Brussels, convention des missions
 *     #68), initiateur ou accepteur confondus, dans l'ordre : palier 0 = 60 s / 1 fragment, palier 1 = 120 s /
 *     2 fragments, palier 2 = 180 s / 3 fragments ; défaite, égalité, abandon : aucune récompense ni perte ;
 *     au plus `maxFragmentsPerDay` (6) fragments par jour. Le quota est RÉSERVÉ au démarrage (les deux prêts),
 *     dans une transaction : clé primaire (user_id, day, slot) → jamais deux combats sur le même palier,
 *     jamais de combat simultané (un seul défi/duel non terminé par joueur), aucun contournement du reset
 *     (le jour est celui du serveur au démarrage) ;
 *   - le barème (durées, récompenses, plafonds) est FIGÉ dans le duel à sa création : un réglage modifié
 *     ensuite ne change jamais un duel existant (aucune modification rétroactive) ;
 *   - arène : un tap manuel = un point, aucun bonus (pioche, VIP, relique, collection, Auto-Dig), aucune
 *     consommation de pioche ; le client compte et chronomètre LOCALEMENT (performance.now), sans appel réseau
 *     par tap, garde un journal persistant (IndexedDB) et soumet UNE fois à la fin (retry idempotent jusqu'à
 *     `start + durée + SUBMIT_GRACE_MS`) ;
 *   - LE SERVEUR SEUL décide : il recompte le journal (bornes temporelles, ordre, doublons < MIN_INTERVAL_MS
 *     fusionnés sans sanction), contrôle la cadence (moyenne, rafale sur 5 s, régularité robotique) et les
 *     signaux anti-bot existants (#25 : vérification en attente / suspension) ; un journal invalide = aucun point
 *     (forfait), jamais une récompense. Le score envoyé par le client n'est jamais lu ;
 *   - résultat : le plus haut score valide gagne s'il atteint `minWinCps` × durée (anti-AFK / collusion) ;
 *     égalité = combat comptabilisé sans récompense ; l'adversaire absent (aucun envoi dans la fenêtre) perd ;
 *   - crédit : fragments du gagnant en attente (pvp_participants.fragments_status = pending), versés UNE fois
 *     dans la sauvegarde par POST /api/pvp/collect (même parcours atomique que #100/#103/#104), seulement si
 *     le drapeau est actif et sans vérification anti-bot en cours ;
 *   - journal `pvp_log` en ajout seul ; aucun classement PvP.
 *
 * Risque résiduel (documenté dans le rapport #126) : un journal client reste falsifiable (un script peut
 * produire des instants humains plausibles sous les seuils de cadence) ; le gain est borné à 6 fragments par
 * compte et par jour, l'éligibilité exige `minManualBlocks` blocs manuels validés (#73) contre les comptes
 * jetables, et la mise en service reste soumise au GO du propriétaire.
 */

const crypto = require('crypto');
const db = require('./db');

const conn = () => db.getDb();
const TZ = 'Europe/Brussels';
const VERSION = 'v1-2026-12-08';
const MODES = ['off', 'pilot', 'on'];
const MAX_PILOTS = 50;

/** Délais fixes (ms) — documentés dans le rapport, identiques pour tous. */
const OPEN_TTL_MS = 10 * 60_000;          // un défi ouvert non accepté expire après 10 min
const READY_WINDOW_MS = 90_000;           // après acceptation : 90 s pour que les deux se déclarent prêts
const COUNTDOWN_MS = 5_000;               // compte à rebours commun avant le premier tap
const SUBMIT_GRACE_MS = 15 * 60_000;      // reprise d'envoi après coupure : jusqu'à 15 min après la fin
const EARLY_TOLERANCE_MS = 3_000;         // envoi accepté au plus 3 s avant la fin théorique (horloges)
const END_TOLERANCE_MS = 300;             // instant de tap accepté jusqu'à durée + 300 ms
const MIN_INTERVAL_MS = 35;               // deux taps à moins de 35 ms = un seul (rebond, double événement) — sans sanction
const HARD_TAPS_PER_SEC = 25;             // au-delà : journal rejeté comme invalide (impossible humainement)
const BURST_WINDOW_MS = 5_000;
const REGULAR_MIN_TAPS = 120;             // régularité robotique évaluée à partir de 120 taps
const REGULAR_MAX_STDEV_MS = 4;           // écart-type des intervalles < 4 ms = autoclicker (un doigt varie de 15–40 ms)

/** Réglages par défaut (admin_config `pvp_*`) — valeurs demandées par le propriétaire. */
const DEFAULTS = Object.freeze({
  mode: 'off',
  pilots: [],
  durations: [60, 120, 180],             // secondes, palier 0 → 2
  rewards: [1, 2, 3],                    // fragments au gagnant, palier 0 → 2
  maxFragmentsPerDay: 6,
  minWinCps: 1,                          // le gagnant doit avoir au moins 1 tap/s en moyenne
  maxCps: 15,                            // moyenne au-delà = cadence non humaine → journal invalide
  burstCps: 20,                          // sur une fenêtre de 5 s
  minManualBlocks: 100,                  // éligibilité : blocs manuels validés (#73), anti-comptes jetables
});
const LIMITS = { maxFragmentsPerDay: [0, 30], minWinCps: [0, 5], maxCps: [8, 25], burstCps: [10, 30], minManualBlocks: [0, 100000] };

class PvpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ── Schéma (ajout seul) ───────────────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS pvp_duels (
      id             TEXT    PRIMARY KEY,
      status         TEXT    NOT NULL CHECK (status IN ('open', 'accepted', 'running', 'finished', 'cancelled', 'expired')),
      creator_id     INTEGER NOT NULL,
      opponent_id    INTEGER,
      tier           INTEGER NOT NULL,
      duration_s     INTEGER NOT NULL,
      reward         INTEGER NOT NULL,
      rules          TEXT    NOT NULL,
      day            TEXT,
      created_at     TEXT    NOT NULL,
      expires_at     TEXT    NOT NULL,
      accepted_at    TEXT,
      ready_deadline TEXT,
      start_at       TEXT,
      end_at         TEXT,
      submit_deadline TEXT,
      finished_at    TEXT,
      result         TEXT,
      winner_id      INTEGER,
      end_reason     TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_pvp_duels_status ON pvp_duels (status, tier);
    CREATE INDEX IF NOT EXISTS idx_pvp_duels_creator ON pvp_duels (creator_id, status);
    CREATE INDEX IF NOT EXISTS idx_pvp_duels_opponent ON pvp_duels (opponent_id, status);
    CREATE TABLE IF NOT EXISTS pvp_participants (
      duel_id        TEXT    NOT NULL,
      user_id        INTEGER NOT NULL,
      role           TEXT    NOT NULL CHECK (role IN ('creator', 'opponent')),
      ready_at       TEXT,
      submitted_at   TEXT,
      payload_hash   TEXT,
      taps_raw       INTEGER,
      score          INTEGER,
      flags          TEXT,
      outcome        TEXT,
      fragments      INTEGER NOT NULL DEFAULT 0,
      fragments_status TEXT NOT NULL DEFAULT 'none' CHECK (fragments_status IN ('none', 'pending', 'delivered')),
      delivered_at   TEXT,
      PRIMARY KEY (duel_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_pvp_participants_user ON pvp_participants (user_id, fragments_status);
    CREATE TABLE IF NOT EXISTS pvp_quota (
      user_id    INTEGER NOT NULL,
      day        TEXT    NOT NULL,
      slot       INTEGER NOT NULL,
      duel_id    TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, day, slot)
    );
    CREATE TABLE IF NOT EXISTS pvp_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      action     TEXT    NOT NULL,
      duel_id    TEXT,
      user_id    INTEGER,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_pvp_log_no_update BEFORE UPDATE ON pvp_log
      BEGIN SELECT RAISE(ABORT, 'pvp_log est en ajout seul (#126)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_pvp_log_no_delete BEFORE DELETE ON pvp_log
      BEGIN SELECT RAISE(ABORT, 'pvp_log est en ajout seul (#126)'); END;
  `);
}

function _log(action, { duelId = null, userId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO pvp_log (action, duel_id, user_id, details, actor) VALUES (?, ?, ?, ?, ?)')
    .run(action, duelId, userId, details == null ? null : JSON.stringify(details), actor);
}

// ── Réglages ──────────────────────────────────────────────────────────────────

function _cfg(key) {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(`pvp_${key}`)?.value ?? null; } catch (_) { return null; }
}
function _setCfg(key, value) {
  conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(`pvp_${key}`, String(value));
}
function _intList(raw, min, max) {
  try {
    const a = JSON.parse(raw);
    if (Array.isArray(a) && a.length >= 1 && a.length <= 5 && a.every(n => Number.isInteger(n) && n >= min && n <= max)) return a;
  } catch (_) { /* valeur absente ou invalide : défaut */ }
  return null;
}

function settings() {
  const s = { ...DEFAULTS, pilots: [] };
  const mode = _cfg('mode'); if (MODES.includes(mode)) s.mode = mode;
  try {
    const p = JSON.parse(_cfg('pilots') ?? 'null');
    if (Array.isArray(p) && p.length <= MAX_PILOTS && p.every(n => Number.isSafeInteger(n) && n > 0)) s.pilots = p;
  } catch (_) { /* aucun pilote */ }
  const durations = _intList(_cfg('durations'), 10, 600);
  const rewards = _intList(_cfg('rewards'), 0, 10);
  if (durations && rewards && durations.length === rewards.length) { s.durations = durations; s.rewards = rewards; }
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    const raw = _cfg(k); const n = Number(raw);
    if (raw != null && Number.isFinite(n) && n >= min && n <= max) s[k] = n;
  }
  return s;
}

/**
 * Modifie les réglages (validés, journalisés). `mode: 'on'` exige `go: 'GO'` et une note (décision écrite du
 * propriétaire, ticket #126) ; les pilotes sont des pseudos exacts ou des { id }.
 */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const next = {};
  if (input.mode !== undefined) {
    if (!MODES.includes(input.mode)) throw new PvpError(400, 'Mode : off, pilot ou on.', 'bad_mode');
    const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (input.mode === 'on' && before.mode !== 'on') {
      if (input.go !== 'GO') throw new PvpError(400, 'Activation pour tous : tape « GO » (décision écrite du propriétaire, #126).', 'go_required');
      if (note.length < 3) throw new PvpError(400, 'Activation pour tous : note obligatoire (référence de la décision du propriétaire).', 'note_required');
    }
    next.mode = input.mode;
    if (note) next.note = note;
  }
  if (input.pilots !== undefined) {
    if (!Array.isArray(input.pilots) || input.pilots.length > MAX_PILOTS) throw new PvpError(400, `Pilotes : liste de ${MAX_PILOTS} comptes au plus.`, 'bad_pilots');
    const ids = [];
    for (const raw of input.pilots) {
      let u = null;
      if (raw && typeof raw === 'object') { const id = Number(raw.id); u = Number.isSafeInteger(id) && id > 0 ? db.getUserById(id) : null; }
      else {
        const name = String(raw ?? '').trim();
        if (!name) continue;
        u = conn().prepare('SELECT id, username FROM users WHERE lower(username) = lower(?)').get(name);
      }
      if (!u) throw new PvpError(400, `Compte pilote introuvable : « ${String(raw?.id ?? raw).slice(0, 40)} ».`, 'unknown_user');
      if (!ids.includes(u.id)) ids.push(u.id);
    }
    next.pilots = ids;
  }
  if (input.durations !== undefined || input.rewards !== undefined) {
    const d = input.durations ?? before.durations, r = input.rewards ?? before.rewards;
    const okD = Array.isArray(d) && d.length >= 1 && d.length <= 5 && d.every(n => Number.isInteger(n) && n >= 10 && n <= 600);
    const okR = Array.isArray(r) && r.length === (Array.isArray(d) ? d.length : -1) && r.every(n => Number.isInteger(n) && n >= 0 && n <= 10);
    if (!okD) throw new PvpError(400, 'Durées : 1 à 5 entiers de 10 à 600 secondes.', 'bad_durations');
    if (!okR) throw new PvpError(400, 'Récompenses : un entier de 0 à 10 par durée.', 'bad_rewards');
    next.durations = d; next.rewards = r;
  }
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    if (input[k] === undefined) continue;
    const n = Number(input[k]);
    if (!Number.isFinite(n) || n < min || n > max) throw new PvpError(400, `${k} : nombre de ${min} à ${max}.`, 'bad_value');
    next[k] = k === 'minWinCps' ? Math.round(n * 100) / 100 : Math.round(n);
  }
  const changes = {};
  for (const [k, v] of Object.entries(next)) {
    if (k === 'note') continue;
    if (JSON.stringify(before[k]) !== JSON.stringify(v)) changes[k] = { from: before[k], to: v };
  }
  if (!Object.keys(changes).length) return settings();
  db.runTransaction(() => {
    for (const [k, c] of Object.entries(changes)) _setCfg(k, Array.isArray(c.to) ? JSON.stringify(c.to) : c.to);
    // Durées et récompenses ne sont lues qu'ensemble (même longueur) : toujours écrites ensemble
    if (changes.durations || changes.rewards) { _setCfg('durations', JSON.stringify(next.durations)); _setCfg('rewards', JSON.stringify(next.rewards)); }
    _log('settings', { details: { ...changes, ...(next.note ? { note: next.note } : {}) }, actor });
  });
  return settings();
}

// ── Accès, jour, palier ───────────────────────────────────────────────────────

/** Le joueur voit-il le PvP ? off → personne ; pilot → comptes listés ; on → tous les inscrits. */
function accessFor(userId, s = settings()) {
  if (!userId) return { allowed: false, reason: 'guest' };
  if (s.mode === 'off') return { allowed: false, reason: 'off' };
  if (s.mode === 'pilot' && !s.pilots.includes(userId)) return { allowed: false, reason: 'not_pilot' };
  return { allowed: true, reason: s.mode };
}

function today(nowMs = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs));
}
/** Instant (ms) du prochain minuit Europe/Brussels (insensible aux changements d'heure). */
function nextDayMs(nowMs = Date.now()) {
  const d = today(nowMs);
  let lo = nowMs, hi = nowMs + 26 * 3_600_000;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (today(mid) === d) lo = mid; else hi = mid; }
  return hi;
}
const _iso = ms => new Date(ms).toISOString();
const _ms = iso => (iso ? Date.parse(iso) : NaN);

/** Combats déjà réservés (démarrés) aujourd'hui = palier suivant. */
function usedToday(userId, day) {
  return conn().prepare('SELECT COUNT(*) AS n FROM pvp_quota WHERE user_id = ? AND day = ?').get(userId, day).n;
}
function fragmentsOn(userId, day) {
  return conn().prepare(`SELECT COALESCE(SUM(p.fragments), 0) AS n FROM pvp_participants p JOIN pvp_duels d ON d.id = p.duel_id
      WHERE p.user_id = ? AND d.day = ?`).get(userId, day).n;
}

/** Blocs cassés à la main et validés par le serveur, toutes saisons (classement #73). */
function manualValidated(userId) {
  try {
    return Math.max(0, conn().prepare(`SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS n
        FROM season_rankings WHERE user_id = ?`).get(userId).n);
  } catch (_) { return 0; }
}

/** Vérification anti-bot en attente ou suspension active (#25/#91) — même règle que #103. */
function antibotHold(userId, nowMs = Date.now()) {
  try {
    if (conn().prepare(`SELECT 1 FROM antibot_challenges WHERE user_id = ? AND status = 'pending' LIMIT 1`).get(userId)) return 'challenge';
    if (conn().prepare(`SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1`).get(userId, nowMs)) return 'suspended';
  } catch (_) { /* tables anti-bot absentes (bases de test) */ }
  return null;
}

/** Défi ou duel non terminé du joueur (au plus un à la fois). */
function activeDuelOf(userId) {
  return conn().prepare(`SELECT * FROM pvp_duels WHERE status IN ('open', 'accepted', 'running')
      AND (creator_id = ? OR opponent_id = ?) ORDER BY created_at DESC LIMIT 1`).get(userId, userId) ?? null;
}

/** Contrôles communs avant de créer / accepter / se déclarer prêt. */
function _eligible(userId, s, nowMs, { ignoreActive = null } = {}) {
  const acc = accessFor(userId, s);
  if (!acc.allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  if (!db.getUserById(userId)) throw new PvpError(401, 'Compte introuvable.', 'no_account');
  const hold = antibotHold(userId, nowMs);
  if (hold) throw new PvpError(423, 'Vérification anti-bot en cours : les duels attendent.', 'antibot');
  if (manualValidated(userId) < s.minManualBlocks) {
    throw new PvpError(403, `Casse d'abord ${s.minManualBlocks} blocs à la main pour débloquer les duels.`, 'not_eligible');
  }
  const day = today(nowMs);
  const used = usedToday(userId, day);
  if (used >= s.durations.length) throw new PvpError(409, 'Tu as déjà fait tes combats du jour.', 'quota');
  const act = activeDuelOf(userId);
  if (act && act.id !== ignoreActive) throw new PvpError(409, 'Tu as déjà un défi ou un duel en cours.', 'busy');
  return { day, used };
}

// ── Cycle de vie ──────────────────────────────────────────────────────────────

function _rules(s) {
  return { version: VERSION, durations: s.durations, rewards: s.rewards, maxFragmentsPerDay: s.maxFragmentsPerDay,
    minWinCps: s.minWinCps, maxCps: s.maxCps, burstCps: s.burstCps };
}
function _get(id) { return conn().prepare('SELECT * FROM pvp_duels WHERE id = ?').get(id) ?? null; }
function _checkId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new PvpError(400, 'Duel invalide.', 'invalid');
}

/** Crée un défi ouvert au palier du créateur. */
function createChallenge(userId, { nowMs = Date.now() } = {}) {
  const s = settings();
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const { used } = _eligible(userId, s, nowMs);
    const id = crypto.randomBytes(12).toString('hex');
    conn().prepare(`INSERT INTO pvp_duels (id, status, creator_id, tier, duration_s, reward, rules, created_at, expires_at)
        VALUES (?, 'open', ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, userId, used, s.durations[used], s.rewards[used], JSON.stringify(_rules(s)), _iso(nowMs), _iso(nowMs + OPEN_TTL_MS));
    conn().prepare(`INSERT INTO pvp_participants (duel_id, user_id, role) VALUES (?, ?, 'creator')`).run(id, userId);
    _log('create', { duelId: id, userId, details: { tier: used } });
    return _get(id);
  });
}

/** Accepte un défi ouvert (atomique : un seul accepteur). */
function acceptChallenge(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  const s = settings();
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const d = _get(id);
    if (!d || d.status !== 'open') throw new PvpError(410, 'Ce défi n\'est plus disponible.', 'gone');
    if (d.creator_id === userId) throw new PvpError(409, 'Tu ne peux pas accepter ton propre défi.', 'own');
    const { used } = _eligible(userId, s, nowMs);
    if (used !== d.tier) throw new PvpError(409, 'Ce défi est d\'un autre palier que le tien.', 'tier');
    if (!accessFor(d.creator_id, s).allowed) throw new PvpError(410, 'Ce défi n\'est plus disponible.', 'gone');
    const r = conn().prepare(`UPDATE pvp_duels SET status = 'accepted', opponent_id = ?, accepted_at = ?, ready_deadline = ?
        WHERE id = ? AND status = 'open'`).run(userId, _iso(nowMs), _iso(nowMs + READY_WINDOW_MS), id);
    if (!r.changes) throw new PvpError(410, 'Ce défi vient d\'être pris par un autre joueur.', 'gone');
    conn().prepare(`INSERT INTO pvp_participants (duel_id, user_id, role) VALUES (?, ?, 'opponent')`).run(id, userId);
    _log('accept', { duelId: id, userId });
    return _get(id);
  });
}

/** Annule (créateur, défi ouvert) ou refuse (un participant, avant le départ). Aucun quota consommé. */
function cancel(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const d = _get(id);
    if (!d || (d.creator_id !== userId && d.opponent_id !== userId)) throw new PvpError(404, 'Duel introuvable.', 'not_found');
    if (!['open', 'accepted'].includes(d.status)) throw new PvpError(409, 'Ce duel a déjà commencé ou est terminé.', 'started');
    const reason = d.status === 'open' ? 'cancelled_by_creator' : (userId === d.creator_id ? 'declined_by_creator' : 'declined_by_opponent');
    conn().prepare(`UPDATE pvp_duels SET status = 'cancelled', finished_at = ?, end_reason = ? WHERE id = ? AND status IN ('open', 'accepted')`)
      .run(_iso(nowMs), reason, id);
    _log('cancel', { duelId: id, userId, details: { reason } });
    return _get(id);
  });
}

/** Se déclare prêt. Quand les deux le sont : réservation atomique du quota et départ commun. */
function ready(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  const s = settings();
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const d = _get(id);
    if (!d || (d.creator_id !== userId && d.opponent_id !== userId)) throw new PvpError(404, 'Duel introuvable.', 'not_found');
    if (d.status === 'running' || d.status === 'finished') return d;
    if (d.status !== 'accepted') throw new PvpError(410, 'Ce duel n\'est plus disponible.', 'gone');
    _eligible(userId, s, nowMs, { ignoreActive: id });
    conn().prepare('UPDATE pvp_participants SET ready_at = COALESCE(ready_at, ?) WHERE duel_id = ? AND user_id = ?').run(_iso(nowMs), id, userId);
    _log('ready', { duelId: id, userId });
    const n = conn().prepare('SELECT COUNT(*) AS n FROM pvp_participants WHERE duel_id = ? AND ready_at IS NOT NULL').get(id).n;
    if (n < 2) return _get(id);
    // Les deux sont prêts : même palier aujourd'hui (jour du serveur au démarrage), quotas réservés ensemble
    const day = today(nowMs);
    const a = usedToday(d.creator_id, day), b = usedToday(d.opponent_id, day);
    const rules = JSON.parse(d.rules);
    const stop = reason => {
      conn().prepare(`UPDATE pvp_duels SET status = 'cancelled', finished_at = ?, end_reason = ? WHERE id = ?`).run(_iso(nowMs), reason, id);
      _log('cancel', { duelId: id, details: { reason, a, b } });
      return _get(id);
    };
    if (a !== b) return stop('tier_mismatch');
    if (a >= rules.durations.length) return stop('quota');
    for (const uid of [d.creator_id, d.opponent_id]) {
      if (!accessFor(uid, s).allowed) return stop('access');
      if (antibotHold(uid, nowMs)) return stop('antibot');
    }
    const ins = conn().prepare('INSERT INTO pvp_quota (user_id, day, slot, duel_id) VALUES (?, ?, ?, ?)');
    ins.run(d.creator_id, day, a, id);         // clé primaire : un second départ sur ce palier lève une erreur
    ins.run(d.opponent_id, day, a, id);
    const start = nowMs + COUNTDOWN_MS;
    const dur = rules.durations[a];
    conn().prepare(`UPDATE pvp_duels SET status = 'running', day = ?, tier = ?, duration_s = ?, reward = ?, start_at = ?, end_at = ?, submit_deadline = ?
        WHERE id = ? AND status = 'accepted'`)
      .run(day, a, dur, rules.rewards[a], _iso(start), _iso(start + dur * 1000), _iso(start + dur * 1000 + SUBMIT_GRACE_MS), id);
    _log('start', { duelId: id, details: { day, tier: a, durationS: dur, reward: rules.rewards[a] } });
    return _get(id);
  });
}

// ── Journal du client : recomptage serveur ───────────────────────────────────

/**
 * Recompte un journal de taps (instants en ms depuis le départ). Renvoie { score, raw, flags[] } ;
 * flags non vide = journal invalide (aucun point). Ne lit JAMAIS un score fourni par le client.
 */
function scoreTaps(taps, durationS, rules = DEFAULTS) {
  const flags = [];
  if (!Array.isArray(taps)) return { score: 0, raw: 0, flags: ['malformed'] };
  const raw = taps.length;
  const maxMs = durationS * 1000 + END_TOLERANCE_MS;
  if (raw > durationS * HARD_TAPS_PER_SEC + 5) return { score: 0, raw, flags: ['overflow'] };
  let prev = -1, score = 0, last = -Infinity;
  const kept = [];
  for (const t of taps) {
    if (!Number.isInteger(t) || t < 0 || t > maxMs) return { score: 0, raw, flags: ['out_of_bounds'] };
    if (t < prev) return { score: 0, raw, flags: ['unordered'] };
    prev = t;
    if (t - last < MIN_INTERVAL_MS) continue;    // rebond / double événement : fusionné, sans sanction
    last = t; score++; kept.push(t);
  }
  if (score / durationS > rules.maxCps) flags.push('cadence');
  // Rafale : fenêtre glissante de 5 s
  let j = 0;
  for (let i = 0; i < kept.length; i++) {
    while (kept[i] - kept[j] >= BURST_WINDOW_MS) j++;
    if (i - j + 1 > rules.burstCps * BURST_WINDOW_MS / 1000) { flags.push('burst'); break; }
  }
  // Régularité robotique : intervalles quasi identiques sur un long journal
  if (kept.length >= REGULAR_MIN_TAPS) {
    const iv = [];
    for (let i = 1; i < kept.length; i++) iv.push(kept[i] - kept[i - 1]);
    const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
    const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
    if (sd < REGULAR_MAX_STDEV_MS) flags.push('regular');
  }
  return { score, raw, flags };
}

const _hash = taps => crypto.createHash('sha256').update(JSON.stringify(taps)).digest('hex');

/**
 * Envoi final du journal (idempotent : le même journal renvoie le même état ; un journal différent après un
 * premier envoi est refusé). Finalise le duel si les deux ont envoyé.
 */
function submit(userId, id, taps, { nowMs = Date.now() } = {}) {
  _checkId(id);
  const s = settings();
  if (!accessFor(userId, s).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const d = _get(id);
    const p = d && conn().prepare('SELECT * FROM pvp_participants WHERE duel_id = ? AND user_id = ?').get(id, userId);
    if (!d || !p) throw new PvpError(404, 'Duel introuvable.', 'not_found');
    const hash = _hash(Array.isArray(taps) ? taps : null);
    if (p.submitted_at) {
      if (p.payload_hash === hash) return _get(id);
      throw new PvpError(409, 'Résultat déjà envoyé pour ce duel.', 'already_submitted');
    }
    if (d.status === 'finished') throw new PvpError(410, 'Le délai d\'envoi est dépassé : le duel est terminé.', 'too_late');
    if (d.status !== 'running') throw new PvpError(409, 'Ce duel n\'a pas commencé.', 'not_running');
    if (nowMs < _ms(d.end_at) - EARLY_TOLERANCE_MS) throw new PvpError(425, 'Le duel n\'est pas terminé.', 'too_early');
    if (nowMs > _ms(d.submit_deadline)) throw new PvpError(410, 'Le délai d\'envoi est dépassé.', 'too_late');
    const rules = JSON.parse(d.rules);
    const sc = scoreTaps(taps, d.duration_s, rules);
    conn().prepare(`UPDATE pvp_participants SET submitted_at = ?, payload_hash = ?, taps_raw = ?, score = ?, flags = ?
        WHERE duel_id = ? AND user_id = ? AND submitted_at IS NULL`)
      .run(_iso(nowMs), hash, sc.raw, sc.flags.length ? 0 : sc.score, sc.flags.length ? JSON.stringify(sc.flags) : null, id, userId);
    _log('submit', { duelId: id, userId, details: { raw: sc.raw, score: sc.score, flags: sc.flags } });
    const n = conn().prepare('SELECT COUNT(*) AS n FROM pvp_participants WHERE duel_id = ? AND submitted_at IS NOT NULL').get(id).n;
    if (n >= 2) _finalize(d, nowMs);
    return _get(id);
  });
}

/** Résultat définitif (dans une transaction). Gagnant crédité en attente ; une seule fois (status running → finished). */
function _finalize(d, nowMs) {
  const rules = JSON.parse(d.rules);
  const parts = conn().prepare('SELECT * FROM pvp_participants WHERE duel_id = ?').all(d.id);
  const valid = p => p.submitted_at && !p.flags;
  const minScore = Math.ceil(rules.minWinCps * d.duration_s);
  const cands = parts.filter(valid).sort((a, b) => b.score - a.score);
  let winner = null, result = 'void';
  if (cands.length === 2 && cands[0].score === cands[1].score) result = 'tie';
  else if (cands.length >= 1 && cands[0].score >= minScore) { winner = cands[0]; result = 'win'; }
  else if (cands.length >= 1) result = 'low_activity';
  const r = conn().prepare(`UPDATE pvp_duels SET status = 'finished', finished_at = ?, result = ?, winner_id = ?, end_reason = ?
      WHERE id = ? AND status = 'running'`).run(_iso(nowMs), result, winner ? winner.user_id : null,
    parts.every(p => p.submitted_at) ? 'submitted' : 'deadline', d.id);
  if (!r.changes) return;                      // déjà finalisé
  for (const p of parts) {
    const outcome = !p.submitted_at ? 'absent' : p.flags ? 'invalid' : winner ? (p.user_id === winner.user_id ? 'win' : 'loss') : result;
    conn().prepare('UPDATE pvp_participants SET outcome = ? WHERE duel_id = ? AND user_id = ?').run(outcome, d.id, p.user_id);
  }
  if (winner && d.reward > 0) {
    const already = fragmentsOn(winner.user_id, d.day);
    const frags = Math.max(0, Math.min(d.reward, rules.maxFragmentsPerDay - already));
    if (frags > 0) {
      conn().prepare(`UPDATE pvp_participants SET fragments = ?, fragments_status = 'pending' WHERE duel_id = ? AND user_id = ? AND fragments_status = 'none'`)
        .run(frags, d.id, winner.user_id);
    }
  }
  _log('finish', { duelId: d.id, details: { result, winner: winner ? winner.user_id : null,
    scores: parts.map(p => ({ u: p.user_id, s: p.score, f: p.flags ? JSON.parse(p.flags) : null, sub: !!p.submitted_at })) } });
}

/** Expirations et finalisations dues (appelé à chaque requête et par le planificateur). */
function sweep(nowMs = Date.now()) {
  const n = _iso(nowMs);
  const c = conn();
  const open = c.prepare(`SELECT id FROM pvp_duels WHERE status = 'open' AND expires_at <= ?`).all(n);
  for (const r of open) {
    if (c.prepare(`UPDATE pvp_duels SET status = 'expired', finished_at = ?, end_reason = 'not_accepted' WHERE id = ? AND status = 'open'`).run(n, r.id).changes) {
      _log('expire', { duelId: r.id, details: { reason: 'not_accepted' } });
    }
  }
  const acc = c.prepare(`SELECT id FROM pvp_duels WHERE status = 'accepted' AND ready_deadline <= ?`).all(n);
  for (const r of acc) {
    if (c.prepare(`UPDATE pvp_duels SET status = 'expired', finished_at = ?, end_reason = 'not_ready' WHERE id = ? AND status = 'accepted'`).run(n, r.id).changes) {
      _log('expire', { duelId: r.id, details: { reason: 'not_ready' } });
    }
  }
  for (const d of c.prepare(`SELECT * FROM pvp_duels WHERE status = 'running' AND submit_deadline <= ?`).all(n)) _finalize(d, nowMs);
}
function sweepTx(nowMs = Date.now()) { return db.runTransaction(() => sweep(nowMs)); }

// ── Fragments ─────────────────────────────────────────────────────────────────

function pendingFragments(userId) {
  return conn().prepare(`SELECT COALESCE(SUM(fragments), 0) AS n FROM pvp_participants WHERE user_id = ? AND fragments_status = 'pending'`).get(userId).n;
}

/**
 * Verse les fragments gagnés en attente dans `data` (modifiée sur place), DANS la transaction qui écrit la
 * sauvegarde. Refusé si le drapeau est coupé (aucune distribution sans GO) ou si l'anti-bot retient le joueur.
 */
function deliverInto(userId, data, { nowMs = Date.now() } = {}) {
  if (!accessFor(userId).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  if (antibotHold(userId, nowMs)) throw new PvpError(423, 'Vérification anti-bot en cours : tes fragments attendent.', 'antibot');
  const list = conn().prepare(`SELECT duel_id, fragments FROM pvp_participants WHERE user_id = ? AND fragments_status = 'pending' AND fragments > 0`).all(userId);
  if (!list.length) return { fragments: 0, duels: [] };
  let total = 0;
  const upd = conn().prepare(`UPDATE pvp_participants SET fragments_status = 'delivered', delivered_at = ?
      WHERE duel_id = ? AND user_id = ? AND fragments_status = 'pending'`);
  for (const r of list) {
    if (!upd.run(_iso(nowMs), r.duel_id, userId).changes) throw new Error('Versement PvP concurrent.');
    total += r.fragments;
  }
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + total;
  _log('fragments_delivered', { userId, details: { fragments: total, duels: list.map(r => r.duel_id) } });
  return { fragments: total, duels: list.map(r => r.duel_id) };
}

// ── Vues ──────────────────────────────────────────────────────────────────────

const _name = id => (id ? db.getUserById(id)?.username ?? `#${id}` : null);

/** Duel vu par un participant : jamais le journal adverse ; score adverse seulement après la fin. */
function _duelView(d, userId, nowMs) {
  if (!d) return null;
  const me = conn().prepare('SELECT * FROM pvp_participants WHERE duel_id = ? AND user_id = ?').get(d.id, userId);
  const other = conn().prepare('SELECT * FROM pvp_participants WHERE duel_id = ? AND user_id != ?').get(d.id, userId);
  const done = d.status === 'finished';
  return {
    id: d.id, status: d.status, role: me?.role ?? null, tier: d.tier, durationS: d.duration_s, reward: d.reward,
    minWinScore: Math.ceil((JSON.parse(d.rules).minWinCps ?? DEFAULTS.minWinCps) * d.duration_s),
    opponent: _name(d.creator_id === userId ? d.opponent_id : d.creator_id),
    createdAt: d.created_at, expiresAt: d.expires_at, readyDeadline: d.ready_deadline,
    startAt: d.start_at, endAt: d.end_at, submitDeadline: d.submit_deadline,
    meReady: !!me?.ready_at, otherReady: !!other?.ready_at,
    meSubmitted: !!me?.submitted_at, otherSubmitted: !!other?.submitted_at,
    result: done ? d.result : null, endReason: d.end_reason,
    outcome: done ? me?.outcome ?? null : null,
    myScore: me?.submitted_at ? me.score : null, myFlags: me?.flags ? JSON.parse(me.flags) : null,
    otherScore: done && other?.submitted_at ? other.score : null,
    fragments: me?.fragments ?? 0, fragmentsStatus: me?.fragments_status ?? 'none',
  };
}

/** État du joueur connecté (route GET /api/pvp/state). Lève 404 si le PvP n'est pas ouvert pour lui. */
function stateFor(userId, { nowMs = Date.now() } = {}) {
  const s = settings();
  if (!accessFor(userId, s).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);
  const day = today(nowMs);
  const used = usedToday(userId, day);
  const act = activeDuelOf(userId);
  const tiers = s.durations.map((dur, i) => ({ index: i, durationS: dur, reward: s.rewards[i], done: i < used }));
  const open = used < s.durations.length && !act
    ? conn().prepare(`SELECT id, creator_id, tier, duration_s, reward, expires_at FROM pvp_duels
        WHERE status = 'open' AND tier = ? AND creator_id != ? ORDER BY created_at LIMIT 20`).all(used, userId)
      .filter(r => accessFor(r.creator_id, s).allowed)
      .map(r => ({ id: r.id, creator: _name(r.creator_id), tier: r.tier, durationS: r.duration_s, reward: r.reward, expiresAt: r.expires_at }))
    : [];
  const recent = conn().prepare(`SELECT d.* FROM pvp_duels d JOIN pvp_participants p ON p.duel_id = d.id
      WHERE p.user_id = ? AND d.status IN ('finished', 'running') ORDER BY COALESCE(d.start_at, d.created_at) DESC LIMIT 10`).all(userId);
  const lastClosed = conn().prepare(`SELECT d.* FROM pvp_duels d JOIN pvp_participants p ON p.duel_id = d.id
      WHERE p.user_id = ? AND d.status IN ('cancelled', 'expired') AND d.finished_at >= ? ORDER BY d.finished_at DESC LIMIT 1`)
    .get(userId, _iso(nowMs - 120_000));
  let eligible = true, blockedReason = null;
  if (manualValidated(userId) < s.minManualBlocks) { eligible = false; blockedReason = 'not_eligible'; }
  else if (antibotHold(userId, nowMs)) { eligible = false; blockedReason = 'antibot'; }
  return {
    ok: true, version: VERSION, mode: s.mode, serverTime: _iso(nowMs), day, nextResetAt: _iso(nextDayMs(nowMs)),
    used, maxPerDay: s.durations.length, tiers, next: used < s.durations.length ? tiers[used] : null,
    fragmentsToday: fragmentsOn(userId, day), maxFragmentsPerDay: s.maxFragmentsPerDay,
    minManualBlocks: s.minManualBlocks, eligible, blockedReason,
    active: _duelView(act, userId, nowMs), lastClosed: lastClosed ? _duelView(lastClosed, userId, nowMs) : null,
    open, history: recent.map(d => _duelView(d, userId, nowMs)), pendingFragments: pendingFragments(userId),
    timings: { openTtlMs: OPEN_TTL_MS, readyWindowMs: READY_WINDOW_MS, countdownMs: COUNTDOWN_MS, submitGraceMs: SUBMIT_GRACE_MS },
  };
}

function duelFor(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  if (!accessFor(userId).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);
  const d = _get(id);
  if (!d || (d.creator_id !== userId && d.opponent_id !== userId)) throw new PvpError(404, 'Duel introuvable.', 'not_found');
  return { ok: true, serverTime: _iso(nowMs), duel: _duelView(d, userId, nowMs) };
}

function adminView({ nowMs = Date.now(), limit = 40 } = {}) {
  sweepTx(nowMs);
  const s = settings();
  const c = conn();
  const totals = c.prepare(`SELECT COUNT(*) AS duels,
      COALESCE(SUM(status = 'finished'), 0) AS finished, COALESCE(SUM(status = 'running'), 0) AS running,
      COALESCE(SUM(status IN ('open', 'accepted')), 0) AS waiting, COALESCE(SUM(status IN ('cancelled', 'expired')), 0) AS closed,
      COALESCE(SUM(result = 'tie'), 0) AS ties FROM pvp_duels`).get();
  const frags = c.prepare(`SELECT COALESCE(SUM(fragments), 0) AS total, COALESCE(SUM(CASE WHEN fragments_status = 'delivered' THEN fragments ELSE 0 END), 0) AS delivered,
      COALESCE(SUM(CASE WHEN fragments_status = 'pending' THEN fragments ELSE 0 END), 0) AS pending,
      COALESCE(SUM(flags IS NOT NULL), 0) AS invalid FROM pvp_participants`).get();
  const byDay = c.prepare(`SELECT d.day, COUNT(DISTINCT d.id) AS duels, COALESCE(SUM(p.fragments), 0) AS fragments, COUNT(DISTINCT p.user_id) AS players
      FROM pvp_duels d JOIN pvp_participants p ON p.duel_id = d.id WHERE d.day IS NOT NULL GROUP BY d.day ORDER BY d.day DESC LIMIT 14`).all();
  const recent = c.prepare('SELECT * FROM pvp_duels ORDER BY created_at DESC LIMIT ?').all(limit).map(d => ({
    id: d.id, status: d.status, tier: d.tier, durationS: d.duration_s, reward: d.reward, day: d.day, createdAt: d.created_at,
    startAt: d.start_at, finishedAt: d.finished_at, result: d.result, endReason: d.end_reason, winner: _name(d.winner_id),
    participants: c.prepare('SELECT * FROM pvp_participants WHERE duel_id = ? ORDER BY role').all(d.id).map(p => ({
      userId: p.user_id, username: _name(p.user_id), role: p.role, ready: !!p.ready_at, submittedAt: p.submitted_at,
      tapsRaw: p.taps_raw, score: p.score, flags: p.flags ? JSON.parse(p.flags) : null, outcome: p.outcome,
      fragments: p.fragments, fragmentsStatus: p.fragments_status, deliveredAt: p.delivered_at,
    })),
  }));
  const log = c.prepare('SELECT created_at AS createdAt, action, duel_id AS duelId, user_id AS userId, details, actor FROM pvp_log ORDER BY id DESC LIMIT 30')
    .all().map(l => ({ ...l, details: l.details ? JSON.parse(l.details) : null }));
  return {
    version: VERSION, settings: { ...s, pilotAccounts: s.pilots.map(id => ({ id, username: _name(id) })) }, modes: MODES, limits: LIMITS,
    timezone: TZ, today: today(nowMs),
    timings: { openTtlMs: OPEN_TTL_MS, readyWindowMs: READY_WINDOW_MS, countdownMs: COUNTDOWN_MS, submitGraceMs: SUBMIT_GRACE_MS,
      minIntervalMs: MIN_INTERVAL_MS, hardTapsPerSec: HARD_TAPS_PER_SEC, regularMaxStdevMs: REGULAR_MAX_STDEV_MS },
    totals, fragments: frags, byDay, recent, log,
  };
}

module.exports = {
  VERSION, DEFAULTS, MODES, LIMITS, PvpError, TZ,
  OPEN_TTL_MS, READY_WINDOW_MS, COUNTDOWN_MS, SUBMIT_GRACE_MS, EARLY_TOLERANCE_MS, MIN_INTERVAL_MS, HARD_TAPS_PER_SEC,
  init, settings, updateSettings, accessFor, today, nextDayMs, usedToday, fragmentsOn, manualValidated, antibotHold, activeDuelOf,
  createChallenge, acceptChallenge, cancel, ready, submit, scoreTaps, sweep, sweepTx, pendingFragments, deliverInto,
  stateFor, duelFor, adminView,
};
