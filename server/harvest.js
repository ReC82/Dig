'use strict';
/**
 * harvest.js — bonus de récolte RÉELS au centième (#210 monuments, #204 Rendement de la Forge).
 *
 * Contrat de yield.js : 1 unité = 100 centièmes entiers. Les stocks entiers (`inventory_stock`) ne changent pas de format ; le reliquat 0–99 vit à
 * côté (`inventory_fractions`). Quand il passe 100, l'unité entière entre dans le stock avec sa ligne de journal (`mined_bonus`).
 *
 * Blocs éligibles : ordinaires, cassés à la main au sens du classement (#118). Le navigateur déclare un compteur PAR MATÉRIAU
 * (`seasonStats.manualByType`, sans rune, bombe, coffre ni bloc festif) ; le serveur le borne par deux compteurs à lui : blocs validés de ce
 * matériau (badges #38) et blocs manuels validés (classement #73). Le plus petit l'emporte : une fausse déclaration ne crée aucun bloc.
 * Potions de Rage (#204) : le serveur connaît chaque bloc qu'elles détruisent (rage_breaks) ; une source `potion: false` ne compte pas sur ceux-là.
 * Aucun rétro-crédit : les blocs cassés sans bonus actif sont consommés à 0. Ni classement, ni œufs, ni pièces, ni PV ne lisent ce module.
 */
const db = require('./db');
const Y  = require('./yield');

const conn = () => db.getDb();
const ID_RE = /^[a-z][a-z0-9_]{1,47}$/;
const MAX_TYPES = 100;

/** Sources de bonus : fonction (userId) → [{ id, item, cents, potion? }] ; `potion: false` = rien sur un bloc détruit sous potion de Rage. */
const _sources = new Map();
function registerSource(name, fn) { _sources.set(name, fn); }

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS inventory_fractions (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL, rest INTEGER NOT NULL CHECK (rest BETWEEN 0 AND 99),
      blocks INTEGER NOT NULL DEFAULT 0, cents INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, item)
    );
    CREATE TABLE IF NOT EXISTS harvest_cursors (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS harvest_settings (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT, updated_by TEXT);
    INSERT OR IGNORE INTO harvest_settings (id, enabled) VALUES (1, 1);
  `);
  registerSource('monuments', uid => require('./monumentParts').bonuses(uid));
}

const enabled = () => conn().prepare('SELECT enabled FROM harvest_settings WHERE id = 1').get()?.enabled === 1;
/** Interrupteur d'urgence : suspend les bonus sans toucher aux droits ni aux reliquats. */
function setEnabled(on, actor = 'admin') {
  conn().prepare("UPDATE harvest_settings SET enabled = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(on ? 1 : 0, actor);
  return enabled();
}

/** Bonus actifs par matériau : { pierre: [{ id, cents }] }. */
function bonusesOf(userId) {
  const out = {};
  if (!enabled()) return out;
  for (const fn of _sources.values()) for (const b of fn(userId)) if (b.cents > 0) (out[b.item] ??= []).push({ id: b.id, cents: b.cents, ...(b.potion === false ? { potion: false } : {}) });
  return out;
}
/** Centièmes ajoutés par bloc, toutes sources réunies : { pierre: 13 }. */
const totalsOf = userId => Object.fromEntries(Object.entries(bonusesOf(userId)).map(([id, l]) => [id, l.reduce((a, b) => a + b.cents, 0)]));
/** Reliquats 1–99 par matériau. */
const restOf = userId => Object.fromEntries(conn().prepare('SELECT item, rest FROM inventory_fractions WHERE user_id = ? AND rest > 0').all(userId).map(r => [r.item, r.rest]));

function _counts(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, MAX_TYPES)) if (ID_RE.test(k) && Number.isSafeInteger(v) && v >= 0) out[k] = v;
  return out;
}

/** Dernière destruction de Rage connue, et blocs ordinaires classés détruits sous potion depuis `after`, par matériau. */
function _potionBreaks(userId, after) {
  try {
    const last = conn().prepare('SELECT MAX(id) m FROM rage_breaks WHERE user_id = ?').get(userId).m ?? 0;
    if (after == null || last <= after) return { last, blocks: [] };
    return { last, blocks: conn().prepare("SELECT block_id id, COUNT(*) n FROM rage_breaks WHERE user_id = ? AND id > ? AND source = 'potion' AND ranked = 1 AND natural = 1 GROUP BY block_id").all(userId, after) };
  } catch (_) { return { last: after ?? 0, blocks: [] }; }   // table absente : aucune Rage possible
}

/** Après monuments.processSave : consomme les blocs manuels validés et crédite les bonus actifs, une seule fois par bloc. */
function processSave(userId, seasonStats) {
  const reported = _counts(seasonStats?.manualByType), season = db.getActiveSeason();
  if (!reported || !season || Number(seasonStats.seasonId) !== season.id) return null;
  const acc = require('./previews').access('inventory', userId);
  if (!acc.allowed || acc.sandbox) return null;
  return db.runTransaction(() => {
    const stats = Object.fromEntries(conn().prepare("SELECT stat, value FROM badge_player_stats WHERE user_id = ? AND (stat = 'manual_blocks' OR stat LIKE 'blocks:%')").all(userId).map(r => [r.stat, r.value]));
    const valid = id => stats[`blocks:${id}`] ?? 0, manual = stats.manual_blocks ?? 0;
    const row = conn().prepare('SELECT data FROM harvest_cursors WHERE user_id = ?').get(userId);
    let s = null;
    try { s = row ? JSON.parse(row.data) : null; } catch (_) { s = null; }
    const save = d => conn().prepare(`INSERT INTO harvest_cursors (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`).run(userId, JSON.stringify(d));
    // Premier passage, ou compteurs du serveur remis à zéro (#75) : on part de l'état actuel, sans rien créditer
    if (!s || manual < s.m0 + s.used || Object.keys(s.done).some(id => valid(id) < (s.v0[id] ?? 0) + s.done[id])) {
      save({ season: season.id, ref: reported, claim: {}, done: {}, used: 0, rage: _potionBreaks(userId, null).last, potion: {}, m0: manual, v0: Object.fromEntries(Object.entries(stats).filter(([k]) => k !== 'manual_blocks').map(([k, v]) => [k.slice(7), v])) });
      return { started: true, credited: {} };
    }
    if (s.season !== season.id) { s.season = season.id; s.ref = {}; }
    for (const [id, n] of Object.entries(reported)) {
      const d = n - Math.min(n, s.ref[id] ?? 0);
      s.ref[id] = n;
      if (d > 0) s.claim[id] = (s.claim[id] ?? 0) + d;
    }
    // La destruction est enregistrée avant la sauvegarde qui déclare son bloc : elle attend ici que ce bloc soit validé
    const pb = _potionBreaks(userId, s.rage ?? null);
    s.rage = pb.last; s.potion ??= {};
    for (const b of pb.blocks) s.potion[b.id] = (s.potion[b.id] ?? 0) + b.n;
    const bonus = bonusesOf(userId), credited = {};
    let budget = manual - s.m0 - s.used;
    for (const id of Object.keys(s.claim).sort()) {
      const n = Math.min(budget, Math.min(s.claim[id], valid(id) - (s.v0[id] ?? 0)) - (s.done[id] ?? 0));
      if (n <= 0) continue;
      s.done[id] = (s.done[id] ?? 0) + n; s.used += n; budget -= n;
      // Palmarès des matériaux (#250) : mêmes blocs, même transaction ; une erreur du palmarès n'empêche jamais la récolte
      try { db.runTransaction(() => require('./palmares').creditOre(userId, season.id, id, n)); } catch (err) { console.error('[palmarès] matériaux', err.message); }
      const drunk = Math.min(n, s.potion[id] ?? 0);
      if (drunk > 0) s.potion[id] -= drunk;
      if (!bonus[id]) continue;
      const cents = Y.perBlock({}, bonus[id], 0) * (n - drunk) + Y.perBlock({}, bonus[id].filter(b => b.potion !== false), 0) * drunk, cur = conn().prepare('SELECT rest FROM inventory_fractions WHERE user_id = ? AND item = ?').get(userId, id)?.rest ?? 0;
      if (cents === 0) continue;
      const r = Y.credit({ qty: 0, rest: cur }, cents);
      if (r.qty > 0) require('./monuments').adjustStock('real', userId, id, r.qty, { kind: 'mined_bonus', ref: bonus[id].map(b => b.id).join('+') });
      conn().prepare(`INSERT INTO inventory_fractions (user_id, item, rest, blocks, cents) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, item)
        DO UPDATE SET rest = excluded.rest, blocks = blocks + excluded.blocks, cents = cents + excluded.cents, updated_at = datetime('now')`).run(userId, id, r.rest, n, cents);
      credited[id] = { blocks: n, cents };
    }
    save(s);
    return { credited };
  });
}

module.exports = { init, registerSource, enabled, setEnabled, bonusesOf, totalsOf, restOf, processSave };
