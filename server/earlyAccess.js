'use strict';
/**
 * earlyAccess.js — Statut « Pionnier » de l'accès anticipé (Early Access) de Dig (#119).
 *
 * Demande du propriétaire du 06/12/2026 (S50 « Grottes et dés » = test Early Access avec collègues et amis
 * des proches) et DÉCISION du 06/12 18:14 (issue #119) :
 *   - badge permanent « Pionnier » (#38) et pseudo distinctif (couleur + 🌟) dans le classement et la fiche
 *     publique (#107) ;
 *   - bonus FIXE de +0,5 dégât par coup de pioche MANUEL (moteur #81 MicroBonus, kind damage_flat), valable à
 *     chaque saison (il ne dépend pas de la sauvegarde : aucune remise à zéro de saison ne l'efface) et NON
 *     cumulatif : une seule ligne par compte (clé primaire user_id) → +0,5, jamais +0,5 × nombre de saisons ;
 *   - date de fin de l'Early Access volontairement NON fixée : réglage `early_access_ends_at` vide = ouvert ;
 *     le propriétaire la fixe plus tard dans l'admin, jamais inventée ici.
 *
 * Attribution (serveur seul, idempotente) — vérifiée par test/early-access-119.test.js :
 *   - compte INSCRIT (un invité n'a pas de compte ; sa partie rattachée #95 compte dès la sauvegarde suivante) ;
 *   - au moins `early_access_min_blocks` (1 par défaut) blocs cassés À LA MAIN et VALIDÉS par le serveur, toutes
 *     saisons (season_rankings, même calcul que le classement #73 et les badges #38) : une inscription seule,
 *     l'Auto-Dig seul ou un onglet ouvert ne suffisent pas ;
 *   - pas de suspension anti-bot ACTIVE au moment de l'évaluation (#25/#91) : le statut sera attribué plus tard,
 *     à une sauvegarde normale, si l'Early Access est encore ouvert ;
 *   - évaluation pendant la période seulement (avant `early_access_ends_at` si fixée) ; joueurs existants inclus
 *     (rattrapage au démarrage, source « retro ») ; nouveaux participants en cours de saison : à leur première
 *     sauvegarde qui remplit les critères (source « live ») ;
 *   - INSERT OR IGNORE dans une transaction : rejeu de sauvegarde, F5, onglets ou appareils multiples, double
 *     démarrage → une seule ligne, un seul badge ;
 *   - ajout manuel par l'administration (source « admin ») pour un participant oublié, même après la fin ;
 *   - interrupteurs (admin_config, journalisés) : `early_access_mode` (attributions on/off) et
 *     `early_access_bonus` (bonus de dégâts on/off, arrêt d'urgence). Un statut acquis reste acquis ; le badge
 *     et le pseudo distinctif ne disparaissent jamais.
 *
 * Bonus : même chemin que les souvenirs et trophées (souvenirEffects.forPlayer → GameState.eventBonuses →
 * MicroBonus.clickDamage) : coup MANUEL seulement (pas l'Auto-Dig, pas la pioche émoussée #71 qui frappe à 1),
 * source { pioneer: true }. Contrôles serveur : souvenirEffects.playerTotals l'inclut (borne haute du budget de
 * dégâts antibot, interrupteur ON ou OFF) → un gain légitime n'est jamais pris pour de la triche. Aucun effet sur
 * les pièces, gemmes, fragments, coffres, chances, CAPTCHA ou scores historiques (season_standings figés).
 */

const db = require('./db');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const MODE_KEY = 'early_access_mode';
const BONUS_KEY = 'early_access_bonus';
const ENDS_KEY = 'early_access_ends_at';
const MIN_BLOCKS_KEY = 'early_access_min_blocks';
const DEFAULT_MIN_BLOCKS = 1;
const MAX_MIN_BLOCKS = 100000;
const VERSION = 'v1-2026-12-07';
const BADGE_ID = 'pionnier';
/** Montant validé par le propriétaire le 06/12/2026 18:14 : +0,5 dégât par coup manuel, tous blocs, toujours. */
const EFFECT_V1 = Object.freeze({ kind: 'damage_flat', value: 0.5, target: Object.freeze({ type: 'all' }), schedule: Object.freeze({}) });
/** Montants comparés dans l'étude (#119) : simulation admin et rapport. */
const COMPARE = [0.1, 0.25, 0.5];
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/;

const BADGE = {
  id: BADGE_ID, status: 'active', category: 'fidelite', visibility: 'visible', icon: '🌟', condition: 'early_access', threshold: 1, sort: 5,
  names: { fr: 'Pionnier', en: 'Pioneer', nl: 'Pionier', es: 'Pionero' },
  descriptions: {
    fr: 'A creusé pendant l\'accès anticipé (Early Access) de Dig. Badge permanent, pseudo distinctif et +0,5 dégât par coup de pioche.',
    en: 'Dug during Dig\'s Early Access. Permanent badge, distinctive name and +0.5 damage per pickaxe hit.',
    nl: 'Groef tijdens de Early Access van Dig. Blijvende badge, opvallende naam en +0,5 schade per houw.',
    es: 'Cavó durante el acceso anticipado (Early Access) de Dig. Insignia permanente, nombre destacado y +0,5 de daño por golpe de pico.',
  },
};

class EarlyAccessError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const _json = (s, d) => { try { return JSON.parse(s); } catch (_) { return d; } };
const _iso = (d = new Date()) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z');

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS early_access_pioneers (
      user_id       INTEGER PRIMARY KEY,
      awarded_at    TEXT NOT NULL,
      source        TEXT NOT NULL DEFAULT 'live',
      manual_blocks INTEGER NOT NULL DEFAULT 0,
      season_id     INTEGER,
      version       TEXT NOT NULL,
      actor         TEXT
    );
    CREATE TABLE IF NOT EXISTS early_access_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      action      TEXT NOT NULL,
      user_id     INTEGER,
      details     TEXT,
      actor       TEXT,
      created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
  `);
  _ensureBadge();
}

/** Badge #38 « Pionnier » (ajouté une fois, jamais réécrit s'il a été modifié dans le panel). */
function _ensureBadge() {
  try {
    const badges = require('./badges');
    if (badges.getBadgeRow(BADGE_ID)) return;
    badges.createBadge({ ...BADGE, endsAt: endsAt() });
  } catch (err) { console.error('[earlyAccess] badge', err.message); }
}

function _log(action, { userId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO early_access_log (action, user_id, details, actor) VALUES (?, ?, ?, ?)')
    .run(action, userId, details == null ? null : JSON.stringify(details), actor);
}

// ── Réglages (admin_config, journalisés) ──────────────────────────────────────

function _cfg(key) {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(key)?.value ?? null; } catch (_) { return null; }
}
function _setCfg(key, value) {
  conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(key, String(value));
}

/** Attributions actives par défaut (autorisées par le propriétaire le 06/12) ; « off » = plus aucune nouvelle. */
function mode() { return _cfg(MODE_KEY) === 'off' ? 'off' : 'on'; }
/** Bonus de dégâts actif par défaut (montant validé le 06/12) ; « off » = arrêt d'urgence (statut et badge gardés). */
function bonusMode() { return _cfg(BONUS_KEY) === 'off' ? 'off' : 'on'; }
/** Fin de l'Early Access (ISO UTC) ou null = ouvert, sans date (décision du propriétaire : ne rien inventer). */
function endsAt() { const v = _cfg(ENDS_KEY); return v && ISO_RE.test(v) ? v : null; }
function minBlocks() {
  const n = Number(_cfg(MIN_BLOCKS_KEY));
  return _cfg(MIN_BLOCKS_KEY) != null && Number.isInteger(n) && n >= 1 && n <= MAX_MIN_BLOCKS ? n : DEFAULT_MIN_BLOCKS;
}
function isOpen(now = new Date()) { const e = endsAt(); return !e || _iso(now) < e; }

/**
 * Modifie les réglages (un ou plusieurs). `endsAt` : ISO UTC, ou '' / null pour « pas de date ».
 * La date de fin est recopiée dans le badge (il disparaît alors de la liste de ceux qui ne l'ont pas).
 */
function setSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const changes = {};
  if (input.mode !== undefined) {
    if (input.mode !== 'on' && input.mode !== 'off') throw new EarlyAccessError(400, 'Attributions : « on » ou « off ».');
    changes[MODE_KEY] = input.mode;
  }
  if (input.bonus !== undefined) {
    if (input.bonus !== 'on' && input.bonus !== 'off') throw new EarlyAccessError(400, 'Bonus : « on » ou « off ».');
    changes[BONUS_KEY] = input.bonus;
  }
  if (input.minBlocks !== undefined) {
    const n = Number(input.minBlocks);
    if (!Number.isInteger(n) || n < 1 || n > MAX_MIN_BLOCKS) throw new EarlyAccessError(400, `Blocs manuels validés requis : 1 à ${MAX_MIN_BLOCKS}.`);
    changes[MIN_BLOCKS_KEY] = n;
  }
  if (input.endsAt !== undefined) {
    const v = input.endsAt == null ? '' : String(input.endsAt).trim();
    if (v && (!ISO_RE.test(v) || Number.isNaN(Date.parse(v)))) throw new EarlyAccessError(400, 'Fin de l\'Early Access : date ISO UTC (AAAA-MM-JJTHH:MM:SSZ) ou vide.');
    changes[ENDS_KEY] = v ? new Date(v).toISOString().replace(/\.\d{3}Z$/, 'Z') : '';
  }
  if (!Object.keys(changes).length) return before;
  db.runTransaction(() => {
    for (const [k, v] of Object.entries(changes)) _setCfg(k, v);
    _log('settings', { details: { before, changes }, actor });
  });
  if (ENDS_KEY in changes) {
    try { require('./badges').updateBadge(BADGE_ID, { endsAt: changes[ENDS_KEY] || null }); }
    catch (err) { console.error('[earlyAccess] fin du badge', err.message); }
  }
  return settings();
}

function settings() {
  return { mode: mode(), bonus: bonusMode(), endsAt: endsAt(), minBlocks: minBlocks(), open: isOpen() };
}

// ── Éligibilité et attribution ────────────────────────────────────────────────

/** Blocs cassés à la main et validés par le serveur, toutes saisons (même calcul que badges #38 / classement #73). */
function manualValidated(userId) {
  try {
    return Math.max(0, conn().prepare(`SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS n
        FROM season_rankings WHERE user_id = ?`).get(userId).n);
  } catch (_) { return 0; }
}

function _suspended(userId, nowMs) {
  try {
    return !!conn().prepare(`SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ? LIMIT 1`).get(userId, nowMs);
  } catch (_) { return false; }   // table absente : aucune suspension possible
}

function row(userId) {
  if (!userId) return null;
  try { return conn().prepare('SELECT * FROM early_access_pioneers WHERE user_id = ?').get(userId) ?? null; } catch (_) { return null; }
}
function isPioneer(userId) { return !!row(userId); }

/** Ensemble des pionniers parmi des identifiants (classement : une requête par page). */
function pioneerSet(userIds) {
  const ids = [...new Set((userIds || []).filter(id => Number.isSafeInteger(id) && id > 0))];
  if (!ids.length) return new Set();
  try {
    return new Set(conn().prepare(`SELECT user_id FROM early_access_pioneers WHERE user_id IN (${ids.map(() => '?').join(',')})`)
      .all(...ids).map(r => r.user_id));
  } catch (_) { return new Set(); }
}

/** Ajoute `pioneer: true` aux lignes de classement des pionniers (aucun autre champ modifié). */
function markRows(rows) {
  const set = pioneerSet((rows || []).map(r => r && r.userId));
  for (const r of rows || []) if (r && set.has(r.userId)) r.pioneer = true;
  return rows;
}

/** Raison pour laquelle le compte n'est pas (encore) éligible, ou null. Ne regarde pas s'il l'est déjà. */
function _whyNot(userId, { now = new Date(), manual = null } = {}) {
  if (mode() !== 'on') return 'mode_off';
  if (!isOpen(now)) return 'closed';
  if (!conn().prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) return 'no_account';
  const n = manual ?? manualValidated(userId);
  if (n < minBlocks()) return 'not_enough_blocks';
  if (_suspended(userId, now.getTime())) return 'suspended';
  return null;
}

function _insert(userId, { source, manual, actor = null, now = new Date() }) {
  const season = (() => { try { return db.getActiveSeason()?.id ?? null; } catch (_) { return null; } })();
  return db.runTransaction(() => {
    const at = _iso(now);
    const r = conn().prepare(`INSERT OR IGNORE INTO early_access_pioneers (user_id, awarded_at, source, manual_blocks, season_id, version, actor)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(userId, at, source, manual, season, VERSION, actor);
    if (!r.changes) return null;   // déjà pionnier (requête concurrente, rejeu) : rien de plus
    // Badge #38 : statistique + badge obtenu, notification au joueur par le parcours habituel (pendingNotifications)
    try {
      conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'early_access', 1)
          ON CONFLICT(user_id, stat) DO UPDATE SET value = 1`).run(userId);
      conn().prepare('INSERT OR IGNORE INTO player_badges (user_id, badge_id, earned_at, value, notified) VALUES (?, ?, ?, 1, 0)')
        .run(userId, BADGE_ID, new Date(now).toISOString());
    } catch (err) { console.error('[earlyAccess] badge joueur', err.message); }
    _log('awarded', { userId, details: { source, manualBlocks: manual, seasonId: season, version: VERSION }, actor });
    try { require('./publicProfile').clearCache(); } catch (_) { /* fiche publique : cache de 30 s */ }
    return view(row(userId));
  });
}

/**
 * Évalue un compte inscrit (après la synchronisation du classement d'une sauvegarde acceptée).
 * @returns {object|null} statut NOUVELLEMENT attribué (vue joueur), sinon null
 */
function evaluate(userId, { source = 'live', now = new Date() } = {}) {
  if (!userId || isPioneer(userId)) return null;
  const manual = manualValidated(userId);
  if (_whyNot(userId, { now, manual })) return null;
  return _insert(userId, { source, manual, now });
}

/** Ajout manuel par l'administration (participant oublié) : même après la fin, sans critère de blocs. */
function grant(userId, { actor = 'admin', now = new Date() } = {}) {
  const u = conn().prepare('SELECT id, username FROM users WHERE id = ?').get(userId);
  if (!u) throw new EarlyAccessError(404, 'Compte introuvable.');
  if (isPioneer(u.id)) return { already: true, pioneer: view(row(u.id)) };
  return { already: false, pioneer: _insert(u.id, { source: 'admin', manual: manualValidated(u.id), actor, now }) };
}

/**
 * Rattrapage : tous les comptes existants qui remplissent les critères (source « retro »). `dryRun` : rien
 * n'est écrit (aperçu admin). Idempotent : un pionnier n'est jamais compté deux fois.
 */
function retroAudit({ dryRun = false, now = new Date() } = {}) {
  const res = { scanned: 0, eligible: [], awarded: 0, skipped: {} };
  if (mode() !== 'on' || !isOpen(now)) return res;
  const min = minBlocks();
  const list = conn().prepare(`SELECT u.id AS userId, u.username, COALESCE(SUM(MIN(r.effective_manual_blocks, r.manual_blocks)), 0) AS manual
      FROM users u LEFT JOIN season_rankings r ON r.user_id = u.id
      WHERE u.id NOT IN (SELECT user_id FROM early_access_pioneers) GROUP BY u.id ORDER BY u.id`).all();
  for (const u of list) {
    res.scanned++;
    const why = u.manual < min ? 'not_enough_blocks' : (_suspended(u.userId, now.getTime()) ? 'suspended' : null);
    if (why) { res.skipped[why] = (res.skipped[why] || 0) + 1; continue; }
    res.eligible.push({ userId: u.userId, username: u.username, manualBlocks: u.manual });
    if (!dryRun && _insert(u.userId, { source: 'retro', manual: u.manual, now })) res.awarded++;
  }
  if (!dryRun && res.awarded) _log('retro_audit', { details: { scanned: res.scanned, awarded: res.awarded, skipped: res.skipped } });
  return res;
}

// ── Vues ──────────────────────────────────────────────────────────────────────

function view(r) {
  return r ? { since: r.awarded_at, source: r.source, bonus: bonusMode() === 'on' ? { ...EFFECT_V1 } : null, badgeId: BADGE_ID } : null;
}

/** Statut du joueur connecté (fiche Profil, /api/me) : null s'il n'est pas pionnier. */
function forPlayer(userId) { return view(row(userId)); }

/** Statut public (classement, fiche publique) : seulement « pionnier depuis », jamais la source ni l'admin. */
function publicStatus(userId) {
  const r = row(userId);
  return r ? { since: String(r.awarded_at).slice(0, 10) } : null;
}

/** Bonus appliqués par le jeu (liste à plat MicroBonus, source { pioneer }). Bonus OFF ou non pionnier → []. */
function bonuses(userId) {
  if (!userId || bonusMode() !== 'on' || !isPioneer(userId)) return [];
  return [{ ...EFFECT_V1, target: { ...EFFECT_V1.target }, schedule: {}, source: { pioneer: true } }];
}

/** Effets POSSÉDÉS (borne haute des contrôles serveur, interrupteur ON ou OFF — même règle que #81/#100). */
function ownedEffects(userId) {
  return userId && isPioneer(userId) ? [{ ...EFFECT_V1 }] : [];
}

/**
 * Comparaison +0,1 / +0,25 / +0,5 sur les profils du simulateur #81 (moteur réel, PV et nature tirés séparément
 * #32) : % de blocs détruits en plus à nombre de coups manuels égal (= avance au classement #73 à effort égal).
 */
function simulate(values = COMPARE) {
  const se = require('./souvenirEffects');
  return values.map(v => {
    const set = [{ kind: 'damage_flat', value: v, target: { type: 'all' }, schedule: {} }];
    const profiles = {};
    for (const p of se.PROFILES) {
      const g = se.profileGain(set, p);
      profiles[p.key] = { label: p.label, base: p.base, depth: p.depth, blocksPct: g.blocksAvg, dmgPct: Math.round((v / p.base) * 1000) / 10 };
    }
    return { value: v, validated: v === EFFECT_V1.value, profiles };
  });
}

function adminView() {
  const c = conn();
  const totals = c.prepare(`SELECT COUNT(*) AS pioneers, SUM(source = 'live') AS live, SUM(source = 'retro') AS retro,
      SUM(source = 'admin') AS admin FROM early_access_pioneers`).get();
  const recent = c.prepare(`SELECT p.user_id AS userId, u.username, p.awarded_at AS awardedAt, p.source, p.manual_blocks AS manualBlocks,
      p.season_id AS seasonId FROM early_access_pioneers p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.awarded_at DESC, p.user_id DESC LIMIT 200`).all();
  const log = c.prepare('SELECT id, action, user_id AS userId, details, actor, created_at AS createdAt FROM early_access_log ORDER BY id DESC LIMIT 50').all()
    .map(r => ({ ...r, details: _json(r.details, null) }));
  const preview = retroAudit({ dryRun: true });
  return {
    settings: settings(), version: VERSION, badgeId: BADGE_ID, effect: EFFECT_V1, effectText: MicroBonus.describe(EFFECT_V1, 'fr'),
    totals: { pioneers: totals.pioneers || 0, live: totals.live || 0, retro: totals.retro || 0, admin: totals.admin || 0 },
    preview: { eligible: preview.eligible.length, sample: preview.eligible.slice(0, 20), skipped: preview.skipped },
    recent, log, simulation: simulate(),
  };
}

module.exports = {
  init, mode, bonusMode, endsAt, minBlocks, isOpen, settings, setSettings, manualValidated, isPioneer, pioneerSet, markRows,
  evaluate, grant, retroAudit, forPlayer, publicStatus, bonuses, ownedEffects, simulate, adminView, EarlyAccessError,
  whyNot: _whyNot, MODE_KEY, BONUS_KEY, ENDS_KEY, MIN_BLOCKS_KEY, DEFAULT_MIN_BLOCKS, VERSION, BADGE_ID, EFFECT_V1, COMPARE, BADGE,
};
