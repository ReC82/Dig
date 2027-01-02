'use strict';
/**
 * festive.js — Décembre festif (#103, demande du propriétaire du 05/12/2026) : neige légère et blocs
 * festifs rares donnant 1 fragment garanti.
 *
 * Règles (vérifiées par test/festive-103.test.js) :
 *   - période : décembre 2026, heure de Bruxelles (1er décembre 00:00 → 1er janvier 00:00, réglable dans
 *     le panel). Hors période : ni neige ni nouveau bloc festif ; un bloc festif en attente expire ;
 *   - les 6 types festifs sont de VRAIS types du catalogue #37 (migration de contenu « festive-december-2026 »),
 *     marqués `festive: true` et INACTIFS pour le tirage ordinaire : ils n'entrent jamais dans le pool pondéré
 *     (ni client, ni simulations, ni PV anti-bot), donc aucune probabilité de bloc ordinaire, de coffre ou de
 *     souvenir ne change ;
 *   - APPARITION DÉCIDÉE PAR LE SERVEUR : à chaque sauvegarde acceptée, le serveur tire au hasard sur les
 *     blocs cassés À LA MAIN et VALIDÉS depuis la sauvegarde précédente (classement #73 : min(effective, manual),
 *     jamais le client, jamais l'Auto-Dig). Chance par bloc (‰), au plus UN bloc festif en attente à la fois,
 *     plafond par jour (Bruxelles) et pour la période : plafond atteint = plus aucun bloc festif (jamais un bloc
 *     « 1 fragment garanti » non payé). F5, onglets, rejeu de sauvegarde : le même bloc en attente revient,
 *     aucun nouveau tirage ;
 *   - le client affiche ce bloc comme bloc suivant (PV d'un bloc ordinaire de cette profondeur : aucune
 *     puissance de classement exploitable ; une destruction = un bloc, comme les autres) ;
 *   - PAIEMENT : POST /api/me/festive/claim, dans une transaction : bloc en attente du joueur, période ouverte,
 *     au moins un bloc manuel VALIDÉ par le serveur depuis son apparition, aucune vérification anti-bot en
 *     cours ni suspension ; passage pending → delivered par UPDATE conditionnel (exactement une fois) et
 *     +1 fragment écrit dans la sauvegarde (même parcours que Discord #104 / trophées #100). Ce n'est ni un
 *     coffre, ni un souvenir (#56), ni un objet hebdo (#39) : aucune conversion pièces → fragments (#49) ;
 *   - arrêt d'urgence : `festive_mode` = off → plus aucun bloc festif ni paiement (neige réglée à part).
 *     Journal `festive_log` en ajout seul.
 */

const crypto = require('crypto');
const db = require('./db');

const conn = () => db.getDb();
const TZ = 'Europe/Brussels';
const VERSION = 'v1-2026-12-06';

/** Réglages par défaut (admin_config `festive_*`). */
const DEFAULTS = {
  mode: 'on',                                   // blocs festifs actifs pendant la période
  snow: 'on',                                   // neige affichée pendant la période (indépendant des blocs)
  snowIntensity: 'light',                       // light ≈ 12 flocons, normal ≈ 20 (moins sur appareil modeste)
  startsAt: '2026-11-30T23:00:00.000Z',         // 1er décembre 2026 00:00, Bruxelles
  endsAt: '2026-12-31T23:00:00.000Z',           // 1er janvier 2027 00:00, Bruxelles (exclu)
  chancePerMille: 8,                            // 0,8 % par bloc manuel validé
  dailyCap: 2,                                  // blocs festifs au plus par joueur et par jour (Bruxelles)
  periodCap: 15,                                // blocs festifs au plus par joueur pour toute la période
};
const LIMITS = { chancePerMille: [0, 100], dailyCap: [0, 10], periodCap: [0, 100] };
const INTENSITIES = ['light', 'normal'];
/** Fragments par bloc festif : 1, fixé par la règle du propriétaire (« 1 fragment à coup sûr »). */
const FRAGMENTS = 1;
/** Au-delà de ce nombre de blocs manuels validés en une sauvegarde : pas de tirage (rattrapage, import). */
const MAX_BLOCKS_PER_SAVE = 500;

/**
 * Les 6 blocs festifs (catalogue #37). Emoji = repli : les illustrations sont dans le catalogue publié (#167, #223) ; PV de base et
 * récompense proches de la pierre : le bloc festif prend de toute façon les PV d'un bloc ordinaire tiré au même
 * rang (Blocks.spawn), sa récompense en pièces reste modeste. Poids minimal (0,001) : le validateur l'exige > 0,
 * mais un type inactif n'est jamais tiré.
 */
const _f = (id, icon, names, color, accent) => ({
  id, names, category: 'pierre', icon, image: null, rarity: 'epique', color, accent,
  hpBase: 10, reward: 15, minDepth: 1, maxDepth: null, weight: 0.001, active: false, festive: true,
});
const FESTIVE_TYPES = [
  _f('festif_bonhomme_neige', '⛄', { fr: 'Bonhomme de neige', en: 'Snowman', nl: 'Sneeuwpop', es: 'Muñeco de nieve' },
    'linear-gradient(145deg,#f8fafc,#94a3b8)', '#e0f2fe'),
  _f('festif_boule_neige', '❄️', { fr: 'Boule de neige', en: 'Snowball', nl: 'Sneeuwbal', es: 'Bola de nieve' },
    'linear-gradient(145deg,#e0f2fe,#7dd3fc)', '#f0f9ff'),
  _f('festif_paquet_cadeau', '🎁', { fr: 'Paquet cadeau', en: 'Gift box', nl: 'Cadeaupakje', es: 'Paquete de regalo' },
    'linear-gradient(145deg,#dc2626,#7f1d1d)', '#fde68a'),
  _f('festif_pain_epices', '🍪', { fr: "Pain d'épices", en: 'Gingerbread', nl: 'Peperkoek', es: 'Pan de jengibre' },
    'linear-gradient(145deg,#b45309,#78350f)', '#fef3c7'),
  _f('festif_bonnet_noel', '🎅', { fr: 'Bonnet de Noël', en: 'Santa hat', nl: 'Kerstmuts', es: 'Gorro de Papá Noel' },
    'linear-gradient(145deg,#ef4444,#991b1b)', '#ffffff'),
  _f('festif_bouchon_champagne', '🍾', { fr: 'Bouchon de réveillon', en: 'Party popper cork', nl: 'Feestkurk', es: 'Corcho de Nochevieja' },
    'linear-gradient(145deg,#facc15,#a16207)', '#fef9c3'),
];
const FESTIVE_IDS = FESTIVE_TYPES.map(t => t.id);

class FestiveError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ── Schéma ────────────────────────────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS festive_blocks (
      id            TEXT    PRIMARY KEY,
      user_id       INTEGER NOT NULL,
      type_id       TEXT    NOT NULL,
      status        TEXT    NOT NULL CHECK (status IN ('pending', 'delivered', 'expired')),
      issued_at     TEXT    NOT NULL,
      issued_day    TEXT    NOT NULL,
      issued_manual INTEGER NOT NULL,
      claimed_at    TEXT,
      fragments     INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_festive_blocks_user ON festive_blocks (user_id, status);
    CREATE INDEX IF NOT EXISTS idx_festive_blocks_day ON festive_blocks (issued_day);
    CREATE TABLE IF NOT EXISTS festive_cursors (
      user_id     INTEGER PRIMARY KEY,
      last_manual INTEGER NOT NULL,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS festive_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      action     TEXT    NOT NULL,
      user_id    INTEGER,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_festive_log_no_update BEFORE UPDATE ON festive_log
      BEGIN SELECT RAISE(ABORT, 'festive_log est en ajout seul (#103)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_festive_log_no_delete BEFORE DELETE ON festive_log
      BEGIN SELECT RAISE(ABORT, 'festive_log est en ajout seul (#103)'); END;
  `);
}

function _log(action, { userId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO festive_log (action, user_id, details, actor) VALUES (?, ?, ?, ?)')
    .run(action, userId, details == null ? null : JSON.stringify(details), actor);
}

// ── Réglages (admin_config, journalisés) ──────────────────────────────────────

function _cfg(key) {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(`festive_${key}`)?.value ?? null; } catch (_) { return null; }
}
function _setCfg(key, value) {
  conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(`festive_${key}`, String(value));
}

function settings() {
  const s = { ...DEFAULTS };
  const mode = _cfg('mode'); if (mode === 'on' || mode === 'off') s.mode = mode;
  const snow = _cfg('snow'); if (snow === 'on' || snow === 'off') s.snow = snow;
  const it = _cfg('snowIntensity'); if (INTENSITIES.includes(it)) s.snowIntensity = it;
  for (const k of ['startsAt', 'endsAt']) { const v = _cfg(k); if (v && Number.isFinite(Date.parse(v))) s[k] = new Date(v).toISOString(); }
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    const raw = _cfg(k);
    const n = Number(raw);
    if (raw != null && Number.isInteger(n) && n >= min && n <= max) s[k] = n;
  }
  return s;
}

/** Modifie un ou plusieurs réglages (validés, journalisés). */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const next = {};
  if (input.mode !== undefined) {
    if (input.mode !== 'on' && input.mode !== 'off') throw new FestiveError(400, 'Blocs festifs : « on » ou « off ».');
    next.mode = input.mode;
  }
  if (input.snow !== undefined) {
    if (input.snow !== 'on' && input.snow !== 'off') throw new FestiveError(400, 'Neige : « on » ou « off ».');
    next.snow = input.snow;
  }
  if (input.snowIntensity !== undefined) {
    if (!INTENSITIES.includes(input.snowIntensity)) throw new FestiveError(400, 'Intensité de la neige : light ou normal.');
    next.snowIntensity = input.snowIntensity;
  }
  for (const k of ['startsAt', 'endsAt']) {
    if (input[k] === undefined) continue;
    const ms = Date.parse(input[k]);
    if (!Number.isFinite(ms)) throw new FestiveError(400, `Date invalide (${k}).`);
    next[k] = new Date(ms).toISOString();
  }
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    if (input[k] === undefined) continue;
    const n = Number(input[k]);
    if (!Number.isInteger(n) || n < min || n > max) throw new FestiveError(400, `${k} : entier de ${min} à ${max}.`);
    next[k] = n;
  }
  const merged = { ...before, ...next };
  if (Date.parse(merged.endsAt) <= Date.parse(merged.startsAt)) throw new FestiveError(400, 'La fin doit suivre le début.');
  const changes = Object.fromEntries(Object.entries(next).filter(([k, v]) => before[k] !== v).map(([k, v]) => [k, { from: before[k], to: v }]));
  if (!Object.keys(changes).length) return settings();
  db.runTransaction(() => {
    for (const [k, c] of Object.entries(changes)) _setCfg(k, c.to);
    _log('settings', { details: changes, actor });
  });
  return settings();
}

// ── Période et jour ───────────────────────────────────────────────────────────

function inWindow(s = settings(), nowMs = Date.now()) {
  return nowMs >= Date.parse(s.startsAt) && nowMs < Date.parse(s.endsAt);
}

function _dayInTz(ms) {
  return require('./dateFormat')('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

const _iso = ms => new Date(ms).toISOString();

/** Blocs cassés à la main et validés par le serveur, toutes saisons (classement #73) : jamais le client. */
function manualValidated(userId) {
  return Math.max(0, conn().prepare(`SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS n
      FROM season_rankings WHERE user_id = ?`).get(userId).n);
}

/** Vérification anti-bot en attente ou suspension active (#25) : aucun bloc festif ni paiement. */
function antibotHold(userId, nowMs = Date.now()) {
  try {
    if (conn().prepare(`SELECT 1 FROM antibot_challenges WHERE user_id = ? AND status = 'pending' LIMIT 1`).get(userId)) return 'challenge';
    if (conn().prepare(`SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1`).get(userId, nowMs)) return 'suspended';
  } catch (_) { /* tables anti-bot absentes (bases de test) : rien à retenir */ }
  return null;
}

function _festiveTypes() {
  try {
    return require('./blockCatalog').readPublished().types.filter(t => t.festive === true && FESTIVE_IDS.includes(t.id));
  } catch (_) { return []; }
}

/** Bloc en attente du joueur (expire hors période). */
function pendingFor(userId, { nowMs = Date.now(), s = settings() } = {}) {
  const row = conn().prepare(`SELECT * FROM festive_blocks WHERE user_id = ? AND status = 'pending' ORDER BY issued_at DESC LIMIT 1`).get(userId);
  if (!row) return null;
  if (!inWindow(s, nowMs)) {
    if (nowMs >= Date.parse(s.endsAt)) {
      conn().prepare(`UPDATE festive_blocks SET status = 'expired' WHERE id = ? AND status = 'pending'`).run(row.id);
      _log('expired', { userId, details: { id: row.id, typeId: row.type_id } });
    }
    return null;
  }
  return row;
}

function _counts(userId, s, nowMs) {
  const day = _dayInTz(nowMs);
  const today = conn().prepare(`SELECT COUNT(*) AS n FROM festive_blocks WHERE user_id = ? AND issued_day = ?`).get(userId, day).n;
  const period = conn().prepare(`SELECT COUNT(*) AS n FROM festive_blocks WHERE user_id = ? AND issued_at >= ? AND issued_at < ?`)
    .get(userId, s.startsAt, s.endsAt).n;
  const delivered = conn().prepare(`SELECT COUNT(*) AS n FROM festive_blocks WHERE user_id = ? AND status = 'delivered' AND issued_at >= ? AND issued_at < ?`)
    .get(userId, s.startsAt, s.endsAt).n;
  return { day, today, period, delivered };
}

// ── Apparition (à chaque sauvegarde acceptée) ─────────────────────────────────

/**
 * Tirage serveur après une sauvegarde acceptée (classement déjà synchronisé). Renvoie le bloc festif
 * nouvellement apparu { id, typeId } ou null. Le curseur avance toujours (aucun bloc rétroactif).
 */
function processSave(userId, { nowMs = Date.now(), rand = Math.random } = {}) {
  const s = settings();
  return db.runTransaction(() => {
    const manual = manualValidated(userId);
    const cur = conn().prepare('SELECT last_manual FROM festive_cursors WHERE user_id = ?').get(userId);
    conn().prepare(`INSERT INTO festive_cursors (user_id, last_manual, updated_at) VALUES (?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, updated_at = excluded.updated_at`).run(userId, manual);
    if (s.mode !== 'on' || !inWindow(s, nowMs) || !cur) return null;
    const delta = manual - cur.last_manual;
    if (delta <= 0) return null;
    if (delta > MAX_BLOCKS_PER_SAVE) { _log('skip_burst', { userId, details: { blocks: delta } }); return null; }
    if (pendingFor(userId, { nowMs, s })) return null;            // un seul bloc festif en attente à la fois
    if (antibotHold(userId, nowMs)) return null;
    const c = _counts(userId, s, nowMs);
    if (c.today >= s.dailyCap || c.period >= s.periodCap) return null;   // plafond atteint : plus de bloc festif
    const types = _festiveTypes();
    if (!types.length || s.chancePerMille <= 0) return null;
    const pAny = 1 - Math.pow(1 - s.chancePerMille / 1000, delta);
    if (rand() >= pAny) return null;
    const type = types[Math.min(types.length - 1, Math.floor(rand() * types.length))];
    const id = crypto.randomBytes(12).toString('hex');
    conn().prepare(`INSERT INTO festive_blocks (id, user_id, type_id, status, issued_at, issued_day, issued_manual)
        VALUES (?, ?, ?, 'pending', ?, ?, ?)`).run(id, userId, type.id, _iso(nowMs), c.day, manual);
    _log('spawn', { userId, details: { id, typeId: type.id, blocks: delta } });
    return { id, typeId: type.id };
  });
}

// ── Paiement (dans la transaction qui écrit la sauvegarde) ─────────────────────

/**
 * Vérifie et paie le bloc festif `id` : +1 fragment dans `data` (modifié sur place). À appeler DANS la
 * transaction d'écriture de la sauvegarde. Renvoie { fragments } ou lève FestiveError (code).
 */
function claimInto(userId, id, data, { nowMs = Date.now() } = {}) {
  const s = settings();
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) throw new FestiveError(400, 'Bloc festif invalide.', 'invalid');
  const row = conn().prepare('SELECT * FROM festive_blocks WHERE id = ?').get(id);
  if (!row || row.user_id !== userId) throw new FestiveError(404, 'Bloc festif introuvable.', 'not_found');
  if (row.status === 'delivered') throw new FestiveError(409, 'Fragment déjà versé pour ce bloc.', 'already_claimed');
  if (row.status !== 'pending') throw new FestiveError(410, 'Ce bloc festif a expiré.', 'expired');
  if (s.mode !== 'on') throw new FestiveError(503, 'Blocs festifs suspendus.', 'off');
  if (!pendingFor(userId, { nowMs, s })) throw new FestiveError(410, 'La période festive est terminée.', 'expired');
  const hold = antibotHold(userId, nowMs);
  if (hold) throw new FestiveError(423, 'Vérification anti-bot en cours : le fragment attend.', 'antibot');
  if (manualValidated(userId) <= row.issued_manual) {
    throw new FestiveError(409, 'Bloc pas encore validé par le serveur.', 'not_validated');
  }
  if (!conn().prepare(`UPDATE festive_blocks SET status = 'delivered', claimed_at = ?, fragments = ? WHERE id = ? AND status = 'pending'`)
    .run(_iso(nowMs), FRAGMENTS, id).changes) {
    throw new FestiveError(409, 'Fragment déjà versé pour ce bloc.', 'already_claimed');
  }
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + FRAGMENTS;
  _log('delivered', { userId, details: { id, typeId: row.type_id, fragments: FRAGMENTS } });
  return { fragments: FRAGMENTS, typeId: row.type_id };
}

// ── Vues ─────────────────────────────────────────────────────────────────────

/** Configuration publique (neige + période) : sans compte. */
function publicConfig(nowMs = Date.now()) {
  const s = settings();
  const open = inWindow(s, nowMs);
  return {
    version: VERSION,
    nowMs, endsAt: s.endsAt,   // #286 : une page restée ouverte s'arrête d'elle-même à la fin exacte
    snow: { on: open && s.snow === 'on', intensity: s.snowIntensity },
    festive: { on: open && s.mode === 'on', endsAt: s.endsAt, dailyCap: s.dailyCap, periodCap: s.periodCap, fragments: FRAGMENTS },
    types: FESTIVE_IDS,
  };
}

/** État du joueur connecté : bloc en attente, compteurs. */
function forPlayer(userId, nowMs = Date.now()) {
  const s = settings();
  const pending = pendingFor(userId, { nowMs, s });
  const c = _counts(userId, s, nowMs);
  return {
    ...publicConfig(nowMs),
    pending: pending && s.mode === 'on' ? { id: pending.id, typeId: pending.type_id } : null,
    today: c.today, period: c.period, found: c.delivered,
  };
}

/** E[min(cap, Binomiale(n, p))] — blocs festifs attendus par jour avec le plafond quotidien. */
function _expectedCapped(n, p, cap) {
  if (cap <= 0 || p <= 0 || n <= 0) return 0;
  let e = 0, pmf = Math.pow(1 - p, n), cdf = 0;
  for (let k = 0; k < cap; k++) {
    e += k * pmf; cdf += pmf;
    pmf = pmf * (n - k) / (k + 1) * p / (1 - p);
  }
  return e + cap * (1 - cdf);
}

/**
 * Rendement prévisible par profil (blocs manuels validés par jour) : blocs festifs / fragments par jour et
 * sur la période (plafonds compris). Un bloc festif apparu n'est payé que s'il est cassé à la main.
 */
function simulate(s = settings(), { days = null } = {}) {
  const p = s.chancePerMille / 1000;
  const periodDays = days ?? Math.max(1, Math.round((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 86_400_000));
  const profiles = [
    { id: 'novice', label: 'Novice (≈ 15 min/j)', blocks: 40 },
    { id: 'regulier', label: 'Régulier (≈ 45 min/j)', blocks: 120 },
    { id: 'assidu', label: 'Assidu (≈ 2 h/j)', blocks: 350 },
    { id: 'autoclick', label: 'Autoclick toléré (plafond anti-bot)', blocks: 2000 },
  ];
  return { periodDays, profiles: profiles.map(pr => {
    const perDay = _expectedCapped(pr.blocks, p, s.dailyCap);
    return { ...pr, perDay: Math.round(perDay * 100) / 100, perPeriod: Math.round(Math.min(s.periodCap, perDay * periodDays) * 10) / 10 };
  }) };
}

function adminView(nowMs = Date.now()) {
  const s = settings();
  const c = conn();
  const totals = c.prepare(`SELECT
      COUNT(*) AS issued,
      COALESCE(SUM(status = 'delivered'), 0) AS delivered,
      COALESCE(SUM(status = 'pending'), 0) AS pending,
      COALESCE(SUM(status = 'expired'), 0) AS expired,
      COUNT(DISTINCT user_id) AS players,
      COALESCE(SUM(fragments), 0) AS fragments
    FROM festive_blocks`).get();
  const byDay = c.prepare(`SELECT issued_day AS day, COUNT(*) AS issued, COALESCE(SUM(status = 'delivered'), 0) AS delivered
      FROM festive_blocks GROUP BY issued_day ORDER BY issued_day DESC LIMIT 14`).all();
  const recent = c.prepare(`SELECT f.id, f.user_id AS userId, u.username, f.type_id AS typeId, f.status, f.issued_at AS issuedAt,
        f.claimed_at AS claimedAt, f.fragments
      FROM festive_blocks f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.issued_at DESC LIMIT 30`).all();
  const log = c.prepare('SELECT created_at AS createdAt, action, user_id AS userId, details, actor FROM festive_log ORDER BY id DESC LIMIT 20')
    .all().map(l => ({ ...l, details: l.details ? JSON.parse(l.details) : null }));
  return {
    version: VERSION, settings: s, open: inWindow(s, nowMs), fragments: FRAGMENTS, limits: LIMITS,
    types: _festiveTypes().map(t => ({ id: t.id, icon: t.icon, name: t.names?.fr ?? t.id })),
    totals, byDay, recent, log, simulation: simulate(s),
  };
}

module.exports = {
  VERSION, DEFAULTS, FRAGMENTS, FESTIVE_TYPES, FESTIVE_IDS, MAX_BLOCKS_PER_SAVE, FestiveError,
  init, settings, updateSettings, inWindow, manualValidated, antibotHold, pendingFor, processSave, claimInto,
  publicConfig, forPlayer, simulate, adminView, _expectedCapped,
};
