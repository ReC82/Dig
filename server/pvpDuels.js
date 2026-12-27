'use strict';
/**
 * pvpDuels.js — Duels PvP quotidiens 1/2/3 minutes, ASYNCHRONES (#126 ; cadrage du propriétaire du 09/12/2026).
 *
 * ⚠ GO PRODUCTION OBLIGATOIRE : drapeau serveur `pvp_mode` = off par défaut. OFF = aucune route joueur (404),
 *   aucun défi, aucune manche, aucun versement de fragment. Le passage à `on` exige le mot « GO » et une note
 *   (décision écrite du propriétaire) ; `pilot` = seuls les comptes listés.
 *
 * Déroulé asynchrone (aucune présence simultanée, aucun « prêt » commun, aucun compte à rebours commun) :
 *   1. le CRÉATEUR lance un défi à son palier du jour : le serveur réserve son quota (clé primaire
 *      user/jour/palier), fige le barème ET la configuration de l'arène (même suite de blocs, mêmes PV, même
 *      puissance de pioche standard, aucun aléa, critique, bonus, Auto-Dig ni consommation de réserve), puis
 *      le client joue la manche LOCALEMENT (durée 60/120/180 s, horloge monotone, aucun appel réseau par tap,
 *      journal persistant) et envoie le résultat quand il peut (fenêtre ROUND_SUBMIT_MS, hors ligne compris) ;
 *   2. la manche validée (≥ minWinCps × durée) OUVRE le défi jusqu'à la fin de SA saison (#201 : saison du
 *      serveur à la création, `season_id` ; plus de durée fixe de 24 h) ; sinon il se ferme sans
 *      récompense (un défi vide ne doit pas offrir une victoire gratuite à un complice) ;
 *   3. un AUTRE joueur éligible du MÊME palier l'accepte (atomique, quota réservé à l'acceptation), reçoit la
 *      MÊME configuration et joue sa manche plus tard, sans voir le score du créateur ;
 *   4. son envoi verrouille sa manche et termine le duel : le serveur rejoue les deux journaux (recomptage,
 *      cadence, rafale, régularité, puis rejeu déterministe des blocs cassés et des PV restants), le plus grand
 *      nombre de taps valides gagne (égalité = sans récompense) ; un adversaire qui n'envoie rien à temps perd.
 *   Le score du créateur n'est jamais montré avant que la manche de l'adversaire soit verrouillée.
 *
 * Règles (arbitrages du propriétaire, GO du 09/12) : durée AU CHOIX, chaque palier au plus une fois par jour
 * (Europe/Brussels) — 60 s → 1 🔮, 120 s → 2 🔮, 180 s → 3 🔮 —, donc 3 combats au plus et 6 🔮 au plus par jour ;
 * l'adversaire joue la même durée que le défi ; défi sans adversaire à la fin de la saison = aucun gain (#201), un seul défi en attente
 * par créateur et par durée ; défaite sans perte ; barème figé dans le duel à sa
 * création ; crédit unique (pvp_rounds.fragments_status) versé dans la sauvegarde par POST /api/pvp/collect ;
 * anti-bot (#25/#91) ; éligibilité par blocs manuels validés (#73) ; journal `pvp_log` en ajout seul.
 * L'arène ne rapporte RIEN d'autre (ni pièces, ni XP, ni profondeur, ni objets, ni mission) : elle est séparée
 * du bloc du jeu.
 *
 * Risque résiduel (rapport #126) : un journal client reste falsifiable (instants humains plausibles sous les
 * seuils) ; gain borné à 6 fragments par compte et par jour, comptes jetables freinés par `minManualBlocks`,
 * mise en service soumise au GO du propriétaire.
 */

const crypto = require('crypto');
const db = require('./db');
const cal = require('./seasonCalendar');

const conn = () => db.getDb();
const TZ = 'Europe/Brussels';
const VERSION = 'v4-choix-2026-12-09';
const MODES = ['off', 'pilot', 'on'];
const MAX_PILOTS = 50;

/** Délais fixes (ms) — documentés dans le rapport, identiques pour tous. */
const COUNTDOWN_MS = 3_000;               // compte à rebours LOCAL avant le premier tap (chaque joueur le sien)
const ROUND_SUBMIT_MS = 2 * 3_600_000;    // une manche doit être envoyée au plus 2 h après sa réservation (hors ligne compris)
const EARLY_TOLERANCE_MS = 3_000;         // envoi refusé avant réservation + durée − 3 s (manche impossible à finir)
const END_TOLERANCE_MS = 300;             // instant de tap accepté jusqu'à durée + 300 ms
const MIN_INTERVAL_MS = 35;               // deux taps à moins de 35 ms = un seul (rebond) — sans sanction
const HARD_TAPS_PER_SEC = 25;             // au-delà : journal rejeté (impossible humainement)
const BURST_WINDOW_MS = 5_000;
const REGULAR_MIN_TAPS = 120;             // régularité robotique évaluée à partir de 120 taps
const REGULAR_MAX_STDEV_MS = 4;           // écart-type des intervalles < 4 ms = autoclicker
const ARENA_DAMAGE = 1;                   // pioche standard de l'arène : 1 dégât par tap valide, sans aléa
const ARENA_CYCLE_BLOCKS = 64;           // longueur du cycle de blocs, répété indéfiniment (jamais d'épuisement)

/** Matériaux de l'arène si le catalogue publié est illisible (bases de test) — PV de base du catalogue d'origine. */
const ARENA_FALLBACK = [
  { id: 'terre_meuble', icon: '🟤', color: 'linear-gradient(145deg,#78350f,#431407)', hp: 3, weight: 70 },
  { id: 'argile', icon: '🟫', color: 'linear-gradient(145deg,#92400e,#6b2d08)', hp: 6, weight: 45 },
  { id: 'pierre', icon: '🪨', color: 'linear-gradient(145deg,#4b5563,#374151)', hp: 12, weight: 60 },
  { id: 'gres', icon: '🏔', color: 'linear-gradient(145deg,#78716c,#57534e)', hp: 20, weight: 40 },
  { id: 'charbon', icon: '🖤', color: 'linear-gradient(145deg,#292524,#1c1917)', hp: 28, weight: 22 },
  { id: 'granite', icon: '⬛', color: 'linear-gradient(145deg,#3f3f46,#27272a)', hp: 38, weight: 28 },
  { id: 'minerai_fer', icon: '⚙', color: 'linear-gradient(145deg,#52637a,#334155)', hp: 55, weight: 15 },
];

/** Réglages par défaut (admin_config `pvp_*`) — valeurs demandées par le propriétaire. */
const DEFAULTS = Object.freeze({
  mode: 'off',
  pilots: [],
  durations: [60, 120, 180],             // secondes, palier 0 → 2
  rewards: [1, 2, 3],                    // fragments au gagnant, palier 0 → 2
  maxFragmentsPerDay: 6,
  minWinCps: 1,                          // le gagnant (et un défi ouvert) : au moins 1 tap/s en moyenne
  maxCps: 15,                            // moyenne au-delà = cadence non humaine → journal invalide
  burstCps: 20,                          // sur une fenêtre de 5 s
  minManualBlocks: 100,                  // éligibilité : blocs manuels validés (#73), anti-comptes jetables
});
const LIMITS = { maxFragmentsPerDay: [0, 30], minWinCps: [0, 5], maxCps: [8, 25], burstCps: [10, 30], minManualBlocks: [0, 100000] };

class PvpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ── Schéma (ajout seul ; nouvelles tables : la v1 simultanée n'a jamais été en production) ─────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS pvp_matches (
      id             TEXT    PRIMARY KEY,
      status         TEXT    NOT NULL CHECK (status IN ('creator_play', 'open', 'opponent_play', 'finished', 'expired')),
      creator_id     INTEGER NOT NULL,
      opponent_id    INTEGER,
      tier           INTEGER NOT NULL,
      duration_s     INTEGER NOT NULL,
      reward         INTEGER NOT NULL,
      rules          TEXT    NOT NULL,
      arena          TEXT    NOT NULL,
      created_at     TEXT    NOT NULL,
      opened_at      TEXT,
      open_until     TEXT,
      accepted_at    TEXT,
      finished_at    TEXT,
      result         TEXT,
      winner_id      INTEGER,
      end_reason     TEXT,
      season_id      INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_pvp_matches_status ON pvp_matches (status, tier);
    CREATE INDEX IF NOT EXISTS idx_pvp_matches_creator ON pvp_matches (creator_id, status);
    CREATE INDEX IF NOT EXISTS idx_pvp_matches_opponent ON pvp_matches (opponent_id, status);
    CREATE TABLE IF NOT EXISTS pvp_rounds (
      match_id       TEXT    NOT NULL,
      user_id        INTEGER NOT NULL,
      role           TEXT    NOT NULL CHECK (role IN ('creator', 'opponent')),
      day            TEXT    NOT NULL,
      started_at     TEXT    NOT NULL,
      deadline       TEXT    NOT NULL,
      submitted_at   TEXT,
      payload_hash   TEXT,
      taps_raw       INTEGER,
      score          INTEGER,
      broken         INTEGER,
      hp_left        INTEGER,
      flags          TEXT,
      outcome        TEXT,
      fragments      INTEGER NOT NULL DEFAULT 0,
      fragments_status TEXT NOT NULL DEFAULT 'none' CHECK (fragments_status IN ('none', 'pending', 'delivered')),
      delivered_at   TEXT,
      PRIMARY KEY (match_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_pvp_rounds_user ON pvp_rounds (user_id, fragments_status);
    CREATE INDEX IF NOT EXISTS idx_pvp_rounds_day ON pvp_rounds (user_id, day);
    CREATE TABLE IF NOT EXISTS pvp_quota (
      user_id    INTEGER NOT NULL,
      day        TEXT    NOT NULL,
      slot       INTEGER NOT NULL,
      duel_id    TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, day, slot)
    );
    CREATE TABLE IF NOT EXISTS pvp_intro (
      user_id    INTEGER PRIMARY KEY,
      seen_at    TEXT    NOT NULL,
      action     TEXT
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
  _migrateSeason();
}

/**
 * #201 : ajout de `season_id` et rattachement des défis encore en cours à la saison de leur création. Un défi dont
 * les 24 h de l'ancienne règle sont déjà passées est fermé comme avant (jamais réactivé) ; les défis encore valides
 * profitent de la nouvelle limite ; l'historique terminé n'est pas touché. Idempotent (seuls les NULL sont traités,
 * y compris ceux créés par une version antérieure après un retour arrière).
 */
function _migrateSeason(nowMs = Date.now()) {
  const c = conn();
  if (!c.prepare('PRAGMA table_info(pvp_matches)').all().some(x => x.name === 'season_id')) {
    c.exec('ALTER TABLE pvp_matches ADD COLUMN season_id INTEGER');
  }
  db.runTransaction(() => {
    for (const d of c.prepare(`SELECT id FROM pvp_matches WHERE season_id IS NULL AND status = 'open' AND open_until <= ?`).all(_iso(nowMs))) {
      _expireOpen(d.id, 'not_accepted', nowMs);
    }
    for (const d of c.prepare(`SELECT id, status, created_at FROM pvp_matches WHERE season_id IS NULL AND status IN ('creator_play', 'open')`).all()) {
      const at = cal.fmtUtc(new Date(d.created_at));
      const season = c.prepare('SELECT * FROM seasons WHERE start_at <= ? AND end_at >= ? ORDER BY id DESC LIMIT 1').get(at, at) ?? db.getActiveSeason();
      if (!season) continue;
      c.prepare('UPDATE pvp_matches SET season_id = ?, open_until = CASE WHEN status = \'open\' THEN ? ELSE open_until END WHERE id = ?')
        .run(season.id, _seasonEndIso(season), d.id);
      _log('season_attach', { duelId: d.id, details: { season: season.id, status: d.status } });
    }
  });
}

// ── Saison de rattachement (#201) ─────────────────────────────────────────────

const _seasonEndIso = season => { const e = cal.parseUtc(season?.end_at); return e ? e.toISOString() : null; };
/** La saison accepte-t-elle encore des défis ? Même borne que la rotation : terminée dès que `end_at` est atteint. */
function _seasonLive(season, nowMs) {
  if (!season || season.status !== 'active') return false;
  const e = cal.parseUtc(season.end_at);
  return !e || e.getTime() > nowMs;   // date illisible : la rotation est suspendue, la saison reste active
}
/** Saison active du serveur à cet instant ; la rotation due est faite d'abord (sinon jusqu'à une minute de retard). */
function _currentSeason(nowMs) {
  const s = db.getActiveSeason();
  return _seasonLive(s, nowMs) ? s : require('./seasons').checkAndRotateSeason(new Date(nowMs));
}
/** Ferme un défi sans adversaire : manche du créateur sans récompense ni perte (dans une transaction). */
function _expireOpen(id, reason, nowMs) {
  const c = conn();
  if (!c.prepare(`UPDATE pvp_matches SET status = 'expired', finished_at = ?, end_reason = ? WHERE id = ? AND status IN ('open', 'creator_play')`)
    .run(_iso(nowMs), reason, id).changes) return;
  c.prepare(`UPDATE pvp_rounds SET outcome = 'unmatched' WHERE match_id = ? AND role = 'creator'`).run(id);
  _log('expire', { duelId: id, details: { reason } });
}
/** Durées (s) pour lesquelles ce créateur a déjà un défi qui attend un adversaire. */
function _waitingDurations(userId) {
  return conn().prepare(`SELECT DISTINCT duration_s FROM pvp_matches WHERE creator_id = ? AND status IN ('creator_play', 'open')`).all(userId).map(r => r.duration_s);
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

/** Manches déjà réservées aujourd'hui (tous paliers). */
function usedToday(userId, day) {
  return conn().prepare('SELECT COUNT(*) AS n FROM pvp_quota WHERE user_id = ? AND day = ?').get(userId, day).n;
}
/** Paliers déjà joués (réservés) aujourd'hui — chaque palier une seule fois par jour, dans l'ordre choisi (#126, GO 09/12). */
function tiersDone(userId, day) {
  return conn().prepare('SELECT slot FROM pvp_quota WHERE user_id = ? AND day = ? ORDER BY slot').all(userId, day).map(r => r.slot);
}
/** Fragments gagnés par les manches réservées ce jour-là (plafond quotidien). */
function fragmentsOn(userId, day) {
  return conn().prepare('SELECT COALESCE(SUM(fragments), 0) AS n FROM pvp_rounds WHERE user_id = ? AND day = ?').get(userId, day).n;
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

/** Manche du joueur non encore envoyée et encore dans sa fenêtre (au plus une à la fois). */
function roundInPlay(userId, nowMs = Date.now()) {
  return conn().prepare(`SELECT r.*, m.status AS match_status FROM pvp_rounds r JOIN pvp_matches m ON m.id = r.match_id
      WHERE r.user_id = ? AND r.submitted_at IS NULL AND r.deadline > ?
        AND m.status IN ('creator_play', 'opponent_play') ORDER BY r.started_at DESC LIMIT 1`).get(userId, _iso(nowMs)) ?? null;
}

/**
 * Contrôles communs avant de créer / accepter un défi au palier `tier`. Arbitrage du propriétaire (GO du 09/12) :
 * durée au choix (60/120/180 s), chaque palier au plus une fois par jour, donc trois combats au plus.
 */
function _eligible(userId, s, nowMs, tier) {
  const acc = accessFor(userId, s);
  if (!acc.allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  if (!db.getUserById(userId)) throw new PvpError(401, 'Compte introuvable.', 'no_account');
  const hold = antibotHold(userId, nowMs);
  if (hold) throw new PvpError(423, 'Vérification anti-bot en cours : les duels attendent.', 'antibot');
  if (manualValidated(userId) < s.minManualBlocks) {
    throw new PvpError(403, `Casse d'abord ${s.minManualBlocks} blocs à la main pour débloquer les duels.`, 'not_eligible');
  }
  const day = today(nowMs);
  const done = tiersDone(userId, day);
  if (done.length >= s.durations.length) throw new PvpError(409, 'Tu as déjà fait tes manches du jour.', 'quota');
  if (roundInPlay(userId, nowMs)) throw new PvpError(409, 'Termine d\'abord ta manche en cours.', 'busy');
  if (!Number.isInteger(tier) || tier < 0 || tier >= s.durations.length) throw new PvpError(400, 'Durée de duel inconnue.', 'bad_tier');
  if (done.includes(tier)) throw new PvpError(409, 'Tu as déjà joué cette durée aujourd\'hui.', 'tier_done');
  return { day, used: done.length };
}

/** Palier demandé : index `tier`, ou `durationS` ; à défaut, le premier palier pas encore joué aujourd'hui. */
function _pickTier(userId, s, nowMs, { tier, durationS } = {}) {
  if (tier !== undefined && tier !== null) return Number.isInteger(tier) ? tier : -1;
  if (durationS !== undefined && durationS !== null) return s.durations.indexOf(Number(durationS));
  const done = tiersDone(userId, today(nowMs));
  const waiting = _waitingDurations(userId);
  let free = s.durations.findIndex((d, i) => !done.includes(i) && !waiting.includes(d));
  if (free < 0) free = s.durations.findIndex((_, i) => !done.includes(i));   // refus explicite plus loin
  return free < 0 ? 0 : free;
}

// ── Arène : configuration immuable commune, rejeu déterministe ───────────────

function _prng(seedHex) {
  let a = parseInt(seedHex.slice(0, 8), 16) >>> 0;
  return () => {   // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Matériaux ordinaires du catalogue publié (terre, pierre, minerai actifs), PV de base sans profondeur. */
function _arenaMaterials() {
  try {
    const cat = require('./blockCatalog').getPublished();
    const list = (cat && Array.isArray(cat.types) ? cat.types : [])
      .filter(t => ['terre', 'pierre', 'minerai'].includes(t.category) && t.active !== false
        && Number.isInteger(t.hpBase) && t.hpBase >= 1 && t.hpBase <= 200 && Number(t.weight) > 0)
      .map(t => ({ id: String(t.id), name: t.name ? String(t.name) : `block.${t.id}`, icon: t.icon || '⛏', color: t.color || null,
        image: typeof t.image === 'string' ? t.image : null, hp: t.hpBase, weight: Number(t.weight) }));
    if (list.length >= 2) return list;
  } catch (_) { /* catalogue absent : matériaux d'origine */ }
  return ARENA_FALLBACK.map(t => ({ ...t, name: `block.${t.id}`, image: null }));
}

/**
 * Configuration de l'arène, figée à la création du défi et servie telle quelle aux deux joueurs : un CYCLE
 * déterministe de ARENA_CYCLE_BLOCKS blocs (tiré une fois de la graine), mêmes PV, pioche standard
 * (ARENA_DAMAGE), aucun aléa ni bonus. Le bloc n° i est `blocks[i % blocks.length]` : le cycle se répète
 * indéfiniment, la suite ne s'épuise donc jamais, quelles que soient la durée et la cadence (#126, complément
 * propriétaire du 09/12). Aucun appel réseau par bloc : la manche n'utilise que cette configuration.
 */
function buildArena(durationS, seed = crypto.randomBytes(8).toString('hex')) {
  const mats = _arenaMaterials();
  const rnd = _prng(seed);
  const total = mats.reduce((a, m) => a + m.weight, 0);
  const blocks = [];
  while (blocks.length < ARENA_CYCLE_BLOCKS) {
    let x = rnd() * total, m = mats[0];
    for (const c of mats) { if ((x -= c.weight) < 0) { m = c; break; } }
    blocks.push([mats.indexOf(m), m.hp]);
  }
  const used = [...new Set(blocks.map(b => b[0]))].sort((a, b) => a - b);
  const remap = new Map(used.map((i, k) => [i, k]));
  return {
    version: VERSION, seed, cycle: true, damage: ARENA_DAMAGE, countdownMs: COUNTDOWN_MS, minIntervalMs: MIN_INTERVAL_MS,
    materials: used.map(i => { const { weight, hp, ...m } = mats[i]; return m; }),
    blocks: blocks.map(([i, hp]) => [remap.get(i), hp]),
  };
}

/** Bloc n° `i` de l'arène (le cycle se répète indéfiniment). */
function arenaBlock(arena, i) {
  const n = arena.blocks.length;
  return arena.blocks[((i % n) + n) % n];
}

/**
 * Rejeu déterministe : `score` taps valides → blocs cassés et PV restants du bloc en cours. Les cycles complets
 * sont sautés d'un coup (coût indépendant de la cadence), puis le cycle en cours est parcouru.
 */
function replay(arena, score) {
  const cyc = arena.blocks.reduce((t, b) => t + b[1], 0);
  let dmg = Math.max(0, score) * arena.damage, broken = 0;
  if (cyc > 0 && dmg >= cyc) { const k = Math.floor(dmg / cyc); broken = k * arena.blocks.length; dmg -= k * cyc; }
  for (let i = 0; ; i++) {
    const hp = arena.blocks[i][1];
    if (dmg < hp) return { broken, hpLeft: hp - dmg };
    dmg -= hp; broken++;
  }
}

// ── Cycle de vie ──────────────────────────────────────────────────────────────

function _rules(s) {
  return { version: VERSION, durations: s.durations, rewards: s.rewards, maxFragmentsPerDay: s.maxFragmentsPerDay,
    minWinCps: s.minWinCps, maxCps: s.maxCps, burstCps: s.burstCps };
}
function _get(id) { return conn().prepare('SELECT * FROM pvp_matches WHERE id = ?').get(id) ?? null; }
function _round(id, userId) { return conn().prepare('SELECT * FROM pvp_rounds WHERE match_id = ? AND user_id = ?').get(id, userId) ?? null; }
function _checkId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new PvpError(400, 'Duel invalide.', 'invalid');
}
function _reserve(userId, day, slot, id, role, nowMs) {
  // Clé primaire (user, jour, palier) : jamais deux manches sur le même palier le même jour
  conn().prepare('INSERT INTO pvp_quota (user_id, day, slot, duel_id) VALUES (?, ?, ?, ?)').run(userId, day, slot, id);
  conn().prepare(`INSERT INTO pvp_rounds (match_id, user_id, role, day, started_at, deadline) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(id, userId, role, day, _iso(nowMs), _iso(nowMs + ROUND_SUBMIT_MS));
}

/**
 * Lance un défi à la durée choisie (`tier` = index du palier, ou `durationS`) : quota du créateur réservé sur ce
 * palier, configuration figée, saison du serveur rattachée (#201), manche du créateur à jouer. Refusé tant qu'un
 * défi de la même durée attend encore un adversaire, même après minuit.
 */
function createChallenge(userId, { nowMs = Date.now(), tier, durationS } = {}) {
  const s = settings();
  const season = _currentSeason(nowMs);
  sweepTx(nowMs);   // hors de la transaction de l'action : un refus n'annule pas les expirations dues
  return db.runTransaction(() => {
    const t = _pickTier(userId, s, nowMs, { tier, durationS });
    const { day } = _eligible(userId, s, nowMs, t);
    const id = crypto.randomBytes(12).toString('hex');
    const dur = s.durations[t];
    if (_waitingDurations(userId).includes(dur)) throw new PvpError(409, 'Ton défi de cette durée attend déjà un adversaire.', 'already_open');
    if (!_seasonLive(season, nowMs)) throw new PvpError(409, 'La saison change : réessaie dans un instant.', 'season_over');
    conn().prepare(`INSERT INTO pvp_matches (id, status, creator_id, tier, duration_s, reward, rules, arena, created_at, season_id)
        VALUES (?, 'creator_play', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, userId, t, dur, s.rewards[t], JSON.stringify(_rules(s)), JSON.stringify(buildArena(dur)), _iso(nowMs), season.id);
    _reserve(userId, day, t, id, 'creator', nowMs);
    _log('create', { duelId: id, userId, details: { tier: t, day, season: season.id } });
    return _get(id);
  });
}

/** Accepte un défi ouvert (atomique : un seul adversaire) ; quota de l'adversaire réservé, sa manche commence. */
function acceptChallenge(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  const s = settings();
  sweepTx(nowMs);
  return db.runTransaction(() => {
    const d = _get(id);
    if (!d || d.status !== 'open') throw new PvpError(410, 'Ce défi n\'est plus disponible.', 'gone');
    if (d.creator_id === userId) throw new PvpError(409, 'Tu ne peux pas relever ton propre défi.', 'own');
    if (!_seasonLive(db.getSeasonById(d.season_id), nowMs)) throw new PvpError(410, 'La saison de ce défi est terminée.', 'gone');
    // Même durée que le défi : l'adversaire joue le palier du créateur, s'il ne l'a pas déjà joué aujourd'hui
    if (d.tier >= s.durations.length) throw new PvpError(410, 'Ce défi n\'est plus disponible.', 'gone');
    const { day } = _eligible(userId, s, nowMs, d.tier);
    if (!accessFor(d.creator_id, s).allowed) throw new PvpError(410, 'Ce défi n\'est plus disponible.', 'gone');
    const r = conn().prepare(`UPDATE pvp_matches SET status = 'opponent_play', opponent_id = ?, accepted_at = ? WHERE id = ? AND status = 'open'`)
      .run(userId, _iso(nowMs), id);
    if (!r.changes) throw new PvpError(410, 'Ce défi vient d\'être pris par un autre joueur.', 'gone');
    _reserve(userId, day, d.tier, id, 'opponent', nowMs);
    _log('accept', { duelId: id, userId, details: { day } });
    return _get(id);
  });
}

// ── Journal du client : recomptage serveur ───────────────────────────────────

/**
 * Recompte un journal de taps (instants en ms depuis le début de la manche). Renvoie { score, raw, flags[] } ;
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
  let j = 0;
  for (let i = 0; i < kept.length; i++) {
    while (kept[i] - kept[j] >= BURST_WINDOW_MS) j++;
    if (i - j + 1 > rules.burstCps * BURST_WINDOW_MS / 1000) { flags.push('burst'); break; }
  }
  if (kept.length >= REGULAR_MIN_TAPS) {
    const iv = [];
    for (let i = 1; i < kept.length; i++) iv.push(kept[i] - kept[i - 1]);
    const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
    const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
    if (sd < REGULAR_MAX_STDEV_MS) flags.push('regular');
  }
  return { score, raw, flags };
}

const _hash = p => crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex');
const _minScore = (rules, durS) => Math.ceil(rules.minWinCps * durS);

/**
 * Envoi final d'une manche : { taps:number[], broken:int, hpLeft:int } (blocs cassés et PV restants vus par
 * le client, contrôlés par rejeu). Idempotent : le même envoi renvoie le même état ; un envoi différent après
 * un premier est refusé. Créateur : ouvre (ou ferme) le défi. Adversaire : verrouille et termine le duel.
 */
function submit(userId, id, payload, { nowMs = Date.now() } = {}) {
  _checkId(id);
  const s = settings();
  if (!accessFor(userId, s).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);
  return db.runTransaction(() => {
    const d = _get(id);
    const p = d && _round(id, userId);
    if (!d || !p) throw new PvpError(404, 'Duel introuvable.', 'not_found');
    const taps = payload && Array.isArray(payload.taps) ? payload.taps : null;
    const claim = { broken: payload?.broken, hpLeft: payload?.hpLeft };
    const hash = _hash({ taps, ...claim });
    if (p.submitted_at) {
      if (p.payload_hash === hash) return _get(id);
      throw new PvpError(409, 'Résultat déjà envoyé pour cette manche.', 'already_submitted');
    }
    const playing = (p.role === 'creator' && d.status === 'creator_play') || (p.role === 'opponent' && d.status === 'opponent_play');
    if (!playing || nowMs > _ms(p.deadline)) throw new PvpError(410, 'Le délai d\'envoi est dépassé.', 'too_late');
    if (nowMs < _ms(p.started_at) + d.duration_s * 1000 - EARLY_TOLERANCE_MS) throw new PvpError(425, 'La manche n\'est pas terminée.', 'too_early');
    const rules = JSON.parse(d.rules), arena = JSON.parse(d.arena);
    const sc = scoreTaps(taps, d.duration_s, rules);
    const rp = replay(arena, sc.score);
    if (!sc.flags.length && (claim.broken !== rp.broken || claim.hpLeft !== rp.hpLeft)) sc.flags.push('replay_mismatch');
    const bad = sc.flags.length > 0;
    conn().prepare(`UPDATE pvp_rounds SET submitted_at = ?, payload_hash = ?, taps_raw = ?, score = ?, broken = ?, hp_left = ?, flags = ?
        WHERE match_id = ? AND user_id = ? AND submitted_at IS NULL`)
      .run(_iso(nowMs), hash, sc.raw, bad ? 0 : sc.score, bad ? 0 : rp.broken, bad ? null : rp.hpLeft, bad ? JSON.stringify(sc.flags) : null, id, userId);
    _log('submit', { duelId: id, userId, details: { role: p.role, raw: sc.raw, score: sc.score, broken: rp.broken, flags: sc.flags } });
    if (p.role === 'creator') {
      if (bad || sc.score < _minScore(rules, d.duration_s)) {
        // Manche nulle ou invalide : le défi ne s'ouvre pas (aucune victoire offerte à un complice)
        conn().prepare(`UPDATE pvp_matches SET status = 'expired', finished_at = ?, end_reason = ? WHERE id = ? AND status = 'creator_play'`)
          .run(_iso(nowMs), bad ? 'creator_invalid' : 'creator_low_activity', id);
        conn().prepare('UPDATE pvp_rounds SET outcome = ? WHERE match_id = ? AND user_id = ?').run(bad ? 'invalid' : 'low_activity', id, userId);
        _log('close', { duelId: id, details: { reason: bad ? 'creator_invalid' : 'creator_low_activity' } });
      } else if (!_seasonLive(db.getSeasonById(d.season_id), nowMs)) {
        // Manche valide envoyée après la fin de sa saison : enregistrée, mais le défi n'est jamais publié (#201)
        _expireOpen(id, 'season_over', nowMs);
      } else {
        conn().prepare(`UPDATE pvp_matches SET status = 'open', opened_at = ?, open_until = ? WHERE id = ? AND status = 'creator_play'`)
          .run(_iso(nowMs), _seasonEndIso(db.getSeasonById(d.season_id)), id);
        _log('open', { duelId: id });
      }
    } else {
      _finalize(_get(id), nowMs);
    }
    return _get(id);
  });
}

/** Résultat définitif (dans une transaction), une seule fois (opponent_play → finished). */
function _finalize(d, nowMs) {
  const rules = JSON.parse(d.rules);
  const parts = conn().prepare('SELECT * FROM pvp_rounds WHERE match_id = ?').all(d.id);
  const valid = p => p.submitted_at && !p.flags;
  const minScore = _minScore(rules, d.duration_s);
  const cands = parts.filter(valid).sort((a, b) => b.score - a.score);
  let winner = null, result = 'void';
  if (cands.length === 2 && cands[0].score === cands[1].score) result = 'tie';
  else if (cands.length >= 1 && cands[0].score >= minScore) { winner = cands[0]; result = 'win'; }
  else if (cands.length >= 1) result = 'low_activity';
  const r = conn().prepare(`UPDATE pvp_matches SET status = 'finished', finished_at = ?, result = ?, winner_id = ?, end_reason = ?
      WHERE id = ? AND status = 'opponent_play'`).run(_iso(nowMs), result, winner ? winner.user_id : null,
    parts.every(p => p.submitted_at) ? 'submitted' : 'deadline', d.id);
  if (!r.changes) return;
  for (const p of parts) {
    const outcome = !p.submitted_at ? 'absent' : p.flags ? 'invalid' : winner ? (p.user_id === winner.user_id ? 'win' : 'loss') : result;
    conn().prepare('UPDATE pvp_rounds SET outcome = ? WHERE match_id = ? AND user_id = ?').run(outcome, d.id, p.user_id);
  }
  if (winner && d.reward > 0) {
    const already = fragmentsOn(winner.user_id, winner.day);
    const frags = Math.max(0, Math.min(d.reward, rules.maxFragmentsPerDay - already));
    if (frags > 0) {
      conn().prepare(`UPDATE pvp_rounds SET fragments = ?, fragments_status = 'pending' WHERE match_id = ? AND user_id = ? AND fragments_status = 'none'`)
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
  // Créateur sans envoi dans sa fenêtre : le défi ne s'ouvre jamais
  for (const r of c.prepare(`SELECT m.id FROM pvp_matches m JOIN pvp_rounds r ON r.match_id = m.id AND r.role = 'creator'
      WHERE m.status = 'creator_play' AND r.deadline <= ?`).all(n)) {
    if (c.prepare(`UPDATE pvp_matches SET status = 'expired', finished_at = ?, end_reason = 'creator_absent' WHERE id = ? AND status = 'creator_play'`).run(n, r.id).changes) {
      c.prepare(`UPDATE pvp_rounds SET outcome = 'absent' WHERE match_id = ? AND role = 'creator'`).run(r.id);
      _log('expire', { duelId: r.id, details: { reason: 'creator_absent' } });
    }
  }
  // Défi sans adversaire dont la saison est finie (date atteinte ou clôture anticipée) : fermé sans gain ni perte (#201)
  const seasons = new Map();
  for (const r of c.prepare(`SELECT id, season_id FROM pvp_matches WHERE status = 'open'`).all()) {
    if (!seasons.has(r.season_id)) seasons.set(r.season_id, _seasonLive(db.getSeasonById(r.season_id), nowMs));
    if (!seasons.get(r.season_id)) _expireOpen(r.id, 'season_over', nowMs);
  }
  // Adversaire sans envoi dans sa fenêtre : duel terminé (absent)
  for (const d of c.prepare(`SELECT m.* FROM pvp_matches m JOIN pvp_rounds r ON r.match_id = m.id AND r.role = 'opponent'
      WHERE m.status = 'opponent_play' AND r.deadline <= ?`).all(n)) _finalize(d, nowMs);
}
function sweepTx(nowMs = Date.now()) { return db.runTransaction(() => sweep(nowMs)); }

// ── Fragments ─────────────────────────────────────────────────────────────────

function pendingFragments(userId) {
  return conn().prepare(`SELECT COALESCE(SUM(fragments), 0) AS n FROM pvp_rounds WHERE user_id = ? AND fragments_status = 'pending'`).get(userId).n;
}

/**
 * Verse les fragments gagnés en attente dans `data` (modifiée sur place), DANS la transaction qui écrit la
 * sauvegarde. Refusé si le drapeau est coupé (aucune distribution sans GO) ou si l'anti-bot retient le joueur.
 */
function deliverInto(userId, data, { nowMs = Date.now() } = {}) {
  if (!accessFor(userId).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  if (antibotHold(userId, nowMs)) throw new PvpError(423, 'Vérification anti-bot en cours : tes fragments attendent.', 'antibot');
  const list = conn().prepare(`SELECT match_id, fragments FROM pvp_rounds WHERE user_id = ? AND fragments_status = 'pending' AND fragments > 0`).all(userId);
  if (!list.length) return { fragments: 0, duels: [] };
  let total = 0;
  const upd = conn().prepare(`UPDATE pvp_rounds SET fragments_status = 'delivered', delivered_at = ?
      WHERE match_id = ? AND user_id = ? AND fragments_status = 'pending'`);
  for (const r of list) {
    if (!upd.run(_iso(nowMs), r.match_id, userId).changes) throw new Error('Versement PvP concurrent.');
    total += r.fragments;
  }
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + total;
  _log('fragments_delivered', { userId, details: { fragments: total, duels: list.map(r => r.match_id) } });
  return { fragments: total, duels: list.map(r => r.match_id) };
}

// ── Popup de lancement (une fois par compte, mémorisée côté serveur) ──────────

function introSeen(userId) {
  return !!conn().prepare('SELECT 1 FROM pvp_intro WHERE user_id = ?').get(userId);
}
function markIntroSeen(userId, action = 'close', { nowMs = Date.now() } = {}) {
  if (!accessFor(userId).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  const a = ['open', 'close'].includes(action) ? action : 'close';
  const r = conn().prepare('INSERT OR IGNORE INTO pvp_intro (user_id, seen_at, action) VALUES (?, ?, ?)').run(userId, _iso(nowMs), a);
  if (r.changes) _log('intro_seen', { userId, details: { action: a } });
  return { ok: true, introSeen: true };
}

// ── Vues ──────────────────────────────────────────────────────────────────────

const _name = id => (id ? db.getUserById(id)?.username ?? `#${id}` : null);

/** Fin réelle d'un défi ouvert : celle de sa saison (la date peut être avancée ou reculée dans le panel, #44). */
const _openUntil = d => (d.status === 'open' ? _seasonEndIso(db.getSeasonById(d.season_id)) : d.open_until);

/**
 * Duel vu par un participant. Le score du créateur n'est JAMAIS montré à l'adversaire avant la fin (manche de
 * l'adversaire verrouillée) ; la configuration de l'arène n'est servie qu'au joueur dont la manche est à jouer.
 */
function _duelView(d, userId, nowMs) {
  if (!d) return null;
  const me = _round(d.id, userId);
  const otherId = d.creator_id === userId ? d.opponent_id : d.creator_id;
  const other = otherId ? _round(d.id, otherId) : null;
  const done = d.status === 'finished';
  const rules = JSON.parse(d.rules);
  const myTurn = !!me && !me.submitted_at && _ms(me.deadline) > nowMs
    && ((me.role === 'creator' && d.status === 'creator_play') || (me.role === 'opponent' && d.status === 'opponent_play'));
  return {
    id: d.id, status: d.status, role: me?.role ?? null, tier: d.tier, durationS: d.duration_s, reward: d.reward,
    minWinScore: _minScore(rules, d.duration_s),
    opponent: _name(otherId), createdAt: d.created_at, openUntil: _openUntil(d),
    myTurn, startedAt: me?.started_at ?? null, deadline: me?.deadline ?? null,
    arena: myTurn ? JSON.parse(d.arena) : null,
    meSubmitted: !!me?.submitted_at, otherSubmitted: done ? !!other?.submitted_at : null,
    result: done ? d.result : null, endReason: d.end_reason,
    outcome: me?.outcome ?? null,
    myScore: me?.submitted_at ? me.score : null, myBroken: me?.submitted_at ? me.broken : null, myFlags: me?.flags ? JSON.parse(me.flags) : null,
    otherScore: done && other?.submitted_at ? other.score : null, otherBroken: done && other?.submitted_at ? other.broken : null,
    fragments: me?.fragments ?? 0, fragmentsStatus: me?.fragments_status ?? 'none', finishedAt: d.finished_at,
  };
}

/** État du joueur connecté (route GET /api/pvp/state). Lève 404 si le PvP n'est pas ouvert pour lui. */
function stateFor(userId, { nowMs = Date.now() } = {}) {
  const s = settings();
  if (!accessFor(userId, s).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);
  const day = today(nowMs);
  const done = tiersDone(userId, day);
  const used = done.length;
  const waitingDur = _waitingDurations(userId);
  const tiers = s.durations.map((dur, i) => ({ index: i, durationS: dur, reward: s.rewards[i], done: done.includes(i), waiting: waitingDur.includes(dur) }));
  const free = tiers.filter(t => !t.done).map(t => t.index);
  const play = roundInPlay(userId, nowMs);
  const open = free.length && !play
    ? conn().prepare(`SELECT id, status, season_id, creator_id, tier, duration_s, reward, open_until FROM pvp_matches
        WHERE status = 'open' AND creator_id != ? AND tier IN (${free.map(() => '?').join(',')}) ORDER BY opened_at LIMIT 60`).all(userId, ...free)
      .filter(r => accessFor(r.creator_id, s).allowed).slice(0, 20)
      .map(r => ({ id: r.id, creator: _name(r.creator_id), tier: r.tier, durationS: r.duration_s, reward: r.reward, openUntil: _openUntil(r) }))
    : [];
  const openAll = conn().prepare(`SELECT tier, COUNT(*) AS n FROM pvp_matches WHERE status = 'open' AND creator_id != ? GROUP BY tier`).all(userId);
  const mine = conn().prepare(`SELECT m.* FROM pvp_matches m JOIN pvp_rounds r ON r.match_id = m.id
      WHERE r.user_id = ? AND (m.status IN ('creator_play', 'open', 'opponent_play') OR m.finished_at >= ?)
      ORDER BY COALESCE(m.finished_at, '9999') DESC, m.created_at DESC LIMIT 40`).all(userId, _iso(nowMs - 7 * 86_400_000));
  const views = mine.map(d => _duelView(d, userId, nowMs));
  let eligible = true, blockedReason = null;
  if (manualValidated(userId) < s.minManualBlocks) { eligible = false; blockedReason = 'not_eligible'; }
  else if (antibotHold(userId, nowMs)) { eligible = false; blockedReason = 'antibot'; }
  return {
    ok: true, version: VERSION, mode: s.mode, serverTime: _iso(nowMs), day, nextResetAt: _iso(nextDayMs(nowMs)),
    used, maxPerDay: s.durations.length, tiers, available: free, next: free.length ? tiers[free[0]] : null,
    fragmentsToday: fragmentsOn(userId, day), maxFragmentsPerDay: s.maxFragmentsPerDay,
    minManualBlocks: s.minManualBlocks, minWinCps: s.minWinCps, eligible, blockedReason,
    playing: play ? _duelView(_get(play.match_id), userId, nowMs) : null,
    waiting: views.filter(v => ['open', 'opponent_play'].includes(v.status) && v.meSubmitted),
    open, openByTier: Object.fromEntries(openAll.map(r => [r.tier, r.n])),
    history: views.filter(v => v.status === 'finished' || v.status === 'expired').slice(0, 10),
    pendingFragments: pendingFragments(userId), introSeen: introSeen(userId),
    timings: { countdownMs: COUNTDOWN_MS, roundSubmitMs: ROUND_SUBMIT_MS, minIntervalMs: MIN_INTERVAL_MS },
  };
}

function duelFor(userId, id, { nowMs = Date.now() } = {}) {
  _checkId(id);
  if (!accessFor(userId).allowed) throw new PvpError(404, 'Duels indisponibles.', 'pvp_off');
  sweepTx(nowMs);
  const d = _get(id);
  if (!d || !_round(id, userId)) throw new PvpError(404, 'Duel introuvable.', 'not_found');
  return { ok: true, serverTime: _iso(nowMs), duel: _duelView(d, userId, nowMs) };
}

function adminView({ nowMs = Date.now(), limit = 40 } = {}) {
  sweepTx(nowMs);
  const s = settings();
  const c = conn();
  const totals = c.prepare(`SELECT COUNT(*) AS duels,
      COALESCE(SUM(status = 'finished'), 0) AS finished, COALESCE(SUM(status IN ('creator_play', 'opponent_play')), 0) AS playing,
      COALESCE(SUM(status = 'open'), 0) AS open, COALESCE(SUM(status = 'expired'), 0) AS expired,
      COALESCE(SUM(result = 'tie'), 0) AS ties FROM pvp_matches`).get();
  const frags = c.prepare(`SELECT COALESCE(SUM(fragments), 0) AS total, COALESCE(SUM(CASE WHEN fragments_status = 'delivered' THEN fragments ELSE 0 END), 0) AS delivered,
      COALESCE(SUM(CASE WHEN fragments_status = 'pending' THEN fragments ELSE 0 END), 0) AS pending,
      COALESCE(SUM(flags IS NOT NULL), 0) AS invalid FROM pvp_rounds`).get();
  const byDay = c.prepare(`SELECT day, COUNT(*) AS rounds, COUNT(DISTINCT match_id) AS duels, COALESCE(SUM(fragments), 0) AS fragments, COUNT(DISTINCT user_id) AS players
      FROM pvp_rounds GROUP BY day ORDER BY day DESC LIMIT 14`).all();
  const recent = c.prepare('SELECT * FROM pvp_matches ORDER BY created_at DESC LIMIT ?').all(limit).map(d => ({
    id: d.id, status: d.status, tier: d.tier, durationS: d.duration_s, reward: d.reward, createdAt: d.created_at,
    openUntil: _openUntil(d), seasonId: d.season_id, finishedAt: d.finished_at, result: d.result, endReason: d.end_reason, winner: _name(d.winner_id),
    seed: JSON.parse(d.arena).seed,
    participants: c.prepare('SELECT * FROM pvp_rounds WHERE match_id = ? ORDER BY role').all(d.id).map(p => ({
      userId: p.user_id, username: _name(p.user_id), role: p.role, day: p.day, startedAt: p.started_at, submittedAt: p.submitted_at,
      tapsRaw: p.taps_raw, score: p.score, broken: p.broken, hpLeft: p.hp_left, flags: p.flags ? JSON.parse(p.flags) : null, outcome: p.outcome,
      fragments: p.fragments, fragmentsStatus: p.fragments_status, deliveredAt: p.delivered_at,
    })),
  }));
  const log = c.prepare('SELECT created_at AS createdAt, action, duel_id AS duelId, user_id AS userId, details, actor FROM pvp_log ORDER BY id DESC LIMIT 30')
    .all().map(l => ({ ...l, details: l.details ? JSON.parse(l.details) : null }));
  const intro = c.prepare('SELECT COUNT(*) AS n FROM pvp_intro').get().n;
  return {
    version: VERSION, settings: { ...s, pilotAccounts: s.pilots.map(id => ({ id, username: _name(id) })) }, modes: MODES, limits: LIMITS,
    timezone: TZ, today: today(nowMs),
    timings: { countdownMs: COUNTDOWN_MS, roundSubmitMs: ROUND_SUBMIT_MS, minIntervalMs: MIN_INTERVAL_MS, hardTapsPerSec: HARD_TAPS_PER_SEC,
      regularMaxStdevMs: REGULAR_MAX_STDEV_MS, arenaDamage: ARENA_DAMAGE },
    totals, fragments: frags, byDay, recent, log, introSeen: intro,
  };
}

// ── Décisions écrites du propriétaire (appliquées UNE fois au démarrage) ─────────

/**
 * Consignées dans `admin_config_decisions`, jamais rejouées : un retour à OFF fait ensuite dans le panel
 * (interrupteur d'urgence) n'est jamais écrasé par un redémarrage ou un nouveau déploiement.
 */
const OWNER_DECISIONS = [
  // #126, commentaire du propriétaire du 16/12/2026 17:00 UTC : « GO PUBLIC explicite » — PvP asynchrone ouvert à
  // tous les bêta-testeurs (joueurs inscrits), remplace l'interdiction d'ouverture publique et la recette privée
  // préalable. Règles validées inchangées (1/2/3 min au choix, chaque durée une fois/jour, cycle infini identique,
  // 1/2/3 fragments, popup unique, aucun changement VIP) ; OFF immédiat possible depuis le panel.
  { id: 'issue126-public-pvp-2026-12-16',
    note: 'GO public du propriétaire du 16/12/2026 (#126) : duels PvP asynchrones ouverts à tous les joueurs inscrits',
    archiveSoon: 'issue126-soon-duels-pvp-2026-12-08' },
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
        const done = { mode: before === 'on' ? 'inchangé (on)' : `${before} → on` };
        if (before !== 'on') updateSettings({ mode: 'on', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
        if (d.archiveSoon) {
          const row = c.prepare('SELECT new_value FROM admin_config_decisions WHERE id = ?').get(d.archiveSoon);
          let newsId = null; try { newsId = row ? JSON.parse(row.new_value).newsId : null; } catch (_) { /* illisible */ }
          const item = newsId ? c.prepare('SELECT id, status, category FROM news_items WHERE id = ?').get(newsId) : null;
          if (item && item.category === 'soon' && item.status === 'published') {
            require('./news').archiveItem(item.id);
            done.soon = `annonce ${item.id} archivée`;
          } else done.soon = item ? `inchangée (${item.status})` : 'absente';
        }
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'pvp_mode', before, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[pvp] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[pvp] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  VERSION, DEFAULTS, MODES, LIMITS, PvpError, TZ,
  COUNTDOWN_MS, ROUND_SUBMIT_MS, EARLY_TOLERANCE_MS, MIN_INTERVAL_MS, HARD_TAPS_PER_SEC, ARENA_DAMAGE,
  init, settings, updateSettings, accessFor, today, nextDayMs, usedToday, tiersDone, fragmentsOn, manualValidated, antibotHold, roundInPlay,
  ARENA_CYCLE_BLOCKS, buildArena, arenaBlock, replay, createChallenge, acceptChallenge, submit, scoreTaps, sweep, sweepTx, pendingFragments, deliverInto,
  introSeen, markIntroSeen, stateFor, duelFor, adminView, OWNER_DECISIONS, applyOwnerDecisions,
};
