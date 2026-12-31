'use strict';
/**
 * firstDayEgg.js — Œuf des missions du premier du mois (#286, GO du propriétaire du 31/12/2026).
 *
 * RÈGLE : un compte inscrit qui termine TOUTES ses missions quotidiennes d'un « premier du mois » ouvert reçoit un œuf, une seule fois pour toujours.
 *   - Jour ouvert : `firstDate` (01/01/2027), puis le 1er de chaque mois suivant si `recurring`, sauf les mois de `skipMonths`. Jour de Bruxelles, horloge du
 *     serveur : du 1er 00:00 inclus au 2 00:00 exclu.
 *   - Terminée = objectif atteint selon les compteurs du serveur (missionsLive, #68) ou réclamation payée par le serveur. Réclamer n'est pas exigé. Une mission
 *     « réclamée » par le seul navigateur ne compte pas, une journée sans mission non plus.
 *   - Preuve = la ligne `daily_mission_days` du jour : elle n'est plus écrite une fois le jour passé. Le rattrapage (`reconcile`, au démarrage) peut donc honorer
 *     une journée terminée mais pas encore servie (panne, mise en ligne tardive), jamais prolonger la fenêtre.
 *   - Unicité : `first_day_egg_grants` (compte + espèce) écrite dans la transaction de l'œuf. Elle survit à la remise à zéro du compte de recette (#270), aux saisons et à
 *     l'éclosion. Aucun quota global.
 * Réglages : creatures.settings().firstDay (panel → Créatures). Pour refuser un mois, l'ajouter à `skipMonths` : couper `enabled` suspend, le rattrapage reprend ensuite.
 */
const db = require('./db');
const { EDITION_ID } = require('./firstDaySpecies286');

const conn = () => db.getDb();
const live = () => require('./missionsLive');
const creatures = () => require('./creatures');

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS first_day_egg_grants (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      species_id TEXT    NOT NULL,
      day        TEXT    NOT NULL,
      egg_uuid   TEXT    NOT NULL,
      source     TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, species_id)
    );`);
}

const settings = () => creatures().settings().firstDay;
/** Jour (YYYY-MM-DD, Bruxelles) ouvert ? Ne dit rien de `enabled`. */
function isOpenDay(day, s = settings()) {
  if (day === s.firstDate) return !s.skipMonths.includes(day.slice(0, 7));
  return s.recurring && day > s.firstDate && day.endsWith('-01') && !s.skipMonths.includes(day.slice(0, 7));
}
/** Prochain jour ouvert strictement après `day` (null : plus aucun). */
function nextDay(day, s = settings()) {
  if (day < s.firstDate && isOpenDay(s.firstDate, s)) return s.firstDate;
  if (!s.recurring) return null;
  let [y, m] = (day < s.firstDate ? s.firstDate : day).split('-').map(Number);
  for (let i = 0; i < 60; i++) {
    if (++m > 12) { m = 1; y++; }
    const d = `${y}-${String(m).padStart(2, '0')}-01`;
    if (isOpenDay(d, s)) return d;
  }
  return null;
}

const grantOf = (userId, speciesId) => conn().prepare('SELECT day, egg_uuid AS uuid FROM first_day_egg_grants WHERE user_id = ? AND species_id = ?').get(userId, speciesId) ?? null;

/** Missions terminées d'une journée, d'après le serveur seul. */
function progressOf(userId, day) {
  const st = live().dayStatus(userId, day);
  return st ? { done: st.filter(m => m.done).length, total: st.length } : { done: 0, total: 0 };
}

/**
 * Donne l'œuf si la journée `day` est ouverte et entièrement terminée. Idempotent (deux appareils, rejeu, redémarrage).
 * @returns {{ uuid, serial, day }|null} l'œuf donné à CET appel
 */
function award(userId, day, source) {
  const s = settings();
  if (!s.enabled || !isOpenDay(day, s)) return null;
  const ed = creatures().editions().find(e => e.id === EDITION_ID);
  if (!ed || ed.status !== 'active' || !db.getUserById(userId) || grantOf(userId, ed.speciesId)) return null;
  const p = progressOf(userId, day);
  if (!p.total || p.done < p.total) return null;
  return db.runTransaction(() => {
    if (grantOf(userId, ed.speciesId)) return null;
    const egg = creatures().mintEgg({ scope: 'real', userId, editionId: ed.id, channel: 'event', mintKey: `first_day:${ed.speciesId}:${userId}`,
      provenance: { source: 'first_day', day, missions: p.total, trigger: source, at: new Date().toISOString() } });
    if (!egg) return null;
    conn().prepare('INSERT INTO first_day_egg_grants (user_id, species_id, day, egg_uuid, source) VALUES (?, ?, ?, ?, ?)').run(userId, ed.speciesId, day, egg.uuid, source);
    if (egg.duplicate) return null;
    db.logUserEvent(userId, 'first_day_egg', { day, uuid: egg.uuid, serial: egg.serial, missions: p.total, source });
    return { uuid: egg.uuid, serial: egg.serial, day };
  });
}

/** Après une sauvegarde, une réclamation ou une lecture des missions : journée en cours seulement. */
const check = (userId, { nowMs = Date.now(), source = 'save' } = {}) => award(Number(userId), live().today(nowMs), source);

/** Rattrapage : journées ouvertes des 40 derniers jours, terminées selon le serveur mais sans œuf. */
function reconcile({ nowMs = Date.now() } = {}) {
  const out = { checked: 0, granted: 0 }, s = settings();
  if (!s.enabled) return out;
  const to = live().today(nowMs), from = live().today(nowMs - 40 * 86_400_000);
  for (const r of conn().prepare("SELECT user_id AS uid, day FROM daily_mission_days WHERE day >= ? AND day <= ? ORDER BY day, user_id").all(from, to)) {
    if (!isOpenDay(r.day, s)) continue;
    out.checked++;
    try { if (award(r.uid, r.day, 'retro')) out.granted++; } catch (err) { console.error('[first-day-egg] rattrapage', r.uid, err.message); }
  }
  return out;
}

/** Encart du Quotidien : null hors d'une journée ouverte. L'espèce n'est jamais dite, seule l'image de l'œuf est montrée. */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const s = settings(), day = live().today(nowMs);
  if (!s.enabled || !isOpenDay(day, s)) return null;
  const ed = creatures().editions().find(e => e.id === EDITION_ID);
  if (!ed || ed.status !== 'active') return null;
  const got = grantOf(userId, ed.speciesId);
  return { day, nowMs, endsAt: live().dayEnd(nowMs), received: !!got, ...progressOf(userId, day), next: nextDay(day, s),
    image: creatures().species().find(x => x.id === ed.speciesId)?.published?.eggImage ?? null };
}

/** Source affichée au bestiaire : rien avant le premier jour (aucune annonce en avance). */
function publicSource({ nowMs = Date.now() } = {}) {
  const s = settings(), day = live().today(nowMs);
  if (!s.enabled || day < s.firstDate) return null;
  const open = isOpenDay(day, s);
  return { kind: 'first_day', live: open, next: open ? day : nextDay(day, s) };
}

function stats({ nowMs = Date.now() } = {}) {
  const s = settings(), day = live().today(nowMs), upcoming = [];
  for (let d = isOpenDay(day, s) ? day : nextDay(day, s); d && upcoming.length < 6; d = nextDay(d, s)) upcoming.push(d);
  return { settings: s, today: day, live: s.enabled && isOpenDay(day, s), upcoming,
    byDay: conn().prepare('SELECT day, COUNT(*) n FROM first_day_egg_grants GROUP BY day ORDER BY day DESC LIMIT 12').all() };
}

module.exports = { init, isOpenDay, nextDay, award, check, reconcile, playerView, publicSource, stats, progressOf, EDITION_ID };
