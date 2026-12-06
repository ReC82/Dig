/**
 * server/dailyLogin.js — Journal des récompenses de connexion quotidienne (#116, 06/12/2026).
 *
 * La récompense de connexion (série de 7 jours, public/js/daily.js) reste calculée et créditée par le
 * navigateur, puis écrite dans la sauvegarde (POST /api/me/save) : ce module NE CHANGE NI le barème,
 * NI la date de réinitialisation, NI la mécanique des 7 jours, NI aucun solde. Il tient seulement un
 * JOURNAL EN AJOUT SEUL de chaque réclamation observée dans une sauvegarde ACCEPTÉE :
 *
 *   - détection : `daily.lastClaimDate` de la nouvelle sauvegarde est une date valide, plus récente que
 *     celle de la sauvegarde précédente du compte (sauvegarde refusée en 409 = rien n'est noté) ;
 *   - montant : la récompense du jour `daily.streakDay` du barème que le serveur sert au navigateur
 *     (public/js/daily.js, lu tel quel), c'est-à-dire exactement ce que `Daily.claim()` crédite (pièces
 *     sans multiplicateur, gemmes entières, boost éventuel) ; pièces notées en centimes (#113) ;
 *   - idempotence : une ligne par (joueur, date de réclamation) — un rejeu, un F5 ou un 2e appareil
 *     ne créent jamais de 2e ligne ; aucune écriture rétroactive pour les réclamations d'avant #116
 *     (« prévu par le barème » côté jeu, jamais « reçu ») ;
 *   - cycle : compteur de séries du journal (+1 quand le jour revient à un numéro inférieur ou égal).
 *
 * Lecture joueur : GET /api/me/daily/history (60 dernières lignes, les plus récentes d'abord).
 */

'use strict';

const db = require('./db');

const conn = () => db.getDb();
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LIST = 60;

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS daily_login_claims (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL,
      claim_date    TEXT    NOT NULL,
      streak_day    INTEGER NOT NULL,
      cycle         INTEGER NOT NULL,
      coins_cents   INTEGER NOT NULL DEFAULT 0,
      gems          INTEGER NOT NULL DEFAULT 0,
      boost_mult    REAL,
      boost_minutes INTEGER,
      scale         TEXT    NOT NULL,
      revision      INTEGER,
      created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      UNIQUE (user_id, claim_date)
    );
    CREATE INDEX IF NOT EXISTS idx_daily_login_claims_user ON daily_login_claims(user_id, id);
  `);
}

// ── Barème servi au navigateur (public/js/daily.js, lu tel quel) ──────────────

let _rewards = null;
function rewards() {
  if (!_rewards) {
    const fs = require('fs'), path = require('path'), vm = require('vm');
    const ctx = vm.createContext({ Math, Object, Array, Number, String, JSON, Date, GameState: {} });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'daily.js'), 'utf8'), ctx, { filename: 'daily.js' });
    _rewards = JSON.parse(vm.runInContext('JSON.stringify(Daily.REWARDS)', ctx));
  }
  return _rewards;
}

/** Empreinte courte du barème : une modification future du barème se lit dans le journal. */
function scaleId() {
  const crypto = require('crypto');
  const r = rewards().map(x => [x.day, x.coins, x.gems, x.boost ? [x.boost.mult, x.boost.minutes] : null]);
  return 's-' + crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex').slice(0, 10);
}

function _validDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function _claimOf(data) {
  const d = data && typeof data === 'object' ? data.daily : null;
  if (!d || typeof d !== 'object') return null;
  const date = d.lastClaimDate;
  const day = Number(d.streakDay);
  if (!_validDate(date) || !Number.isInteger(day) || day < 1 || day > 7) return null;
  return { date, day };
}

/**
 * Sauvegarde acceptée : note la réclamation si la date de dernière réclamation a avancé.
 * Retourne la ligne ajoutée, ou null (rien de nouveau, rejeu, données invalides).
 */
function observeSave(userId, prevData, data, { revision = null } = {}) {
  const next = _claimOf(data);
  if (!next) return null;
  const prevDate = prevData?.daily?.lastClaimDate;
  if (typeof prevDate === 'string' && prevDate >= next.date) return null;   // inchangé ou retour en arrière : rien
  const r = rewards()[next.day - 1];
  if (!r) return null;
  const c = conn();
  const last = c.prepare('SELECT streak_day, cycle FROM daily_login_claims WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
  const cycle = !last ? 1 : (next.day <= last.streak_day ? last.cycle + 1 : last.cycle);
  const info = c.prepare(`INSERT OR IGNORE INTO daily_login_claims
      (user_id, claim_date, streak_day, cycle, coins_cents, gems, boost_mult, boost_minutes, scale, revision)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(userId, next.date, next.day, cycle, Math.round((Number(r.coins) || 0) * 100), Math.trunc(Number(r.gems) || 0),
      r.boost ? Number(r.boost.mult) : null, r.boost ? Math.trunc(Number(r.boost.minutes)) : null, scaleId(),
      Number.isSafeInteger(revision) ? revision : null);
  if (!info.changes) return null;
  return { date: next.date, day: next.day, cycle };
}

function _row(x) {
  return {
    date: x.claim_date, day: x.streak_day, cycle: x.cycle,
    coinsCents: x.coins_cents, coins: x.coins_cents / 100, gems: x.gems,
    boost: x.boost_mult ? { mult: x.boost_mult, minutes: x.boost_minutes } : null,
    recordedAt: x.created_at,
  };
}

/** Historique d'un joueur (plus récent d'abord) + barème en vigueur. */
function historyFor(userId, { limit = MAX_LIST } = {}) {
  const n = Math.max(1, Math.min(MAX_LIST, Number.parseInt(limit, 10) || MAX_LIST));
  const rows = conn().prepare(`SELECT claim_date, streak_day, cycle, coins_cents, gems, boost_mult, boost_minutes, created_at
      FROM daily_login_claims WHERE user_id = ? ORDER BY claim_date DESC, id DESC LIMIT ?`).all(userId, n);
  const total = conn().prepare('SELECT COUNT(*) AS n FROM daily_login_claims WHERE user_id = ?').get(userId).n;
  return { entries: rows.map(_row), total, scale: scaleId() };
}

module.exports = { init, observeSave, historyFor, rewards, scaleId, _claimOf };
