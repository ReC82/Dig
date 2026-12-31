'use strict';
/**
 * miningRules.js — quelle courbe de minage vaut pour quelle saison (#266, GO du propriétaire du 30/12/2026 : A 0,08 / ×2 / reset du 04/01/2027).
 *
 * La règle est attachée à la SAISON, par sa date de début : tous les joueurs changent ensemble au reset, jamais en cours de saison. Avant 100 m les deux
 * courbes sont identiques et chacun repart de 1 m : aucun saut. Réglages (Config) : `mining_curve_from` = premier jour (UTC) dont les saisons utilisent la
 * courbe ; `mining_curve_until` = retour arrière, à partir de la première saison qui commence ce jour-là. Un réglage qui changerait la saison en cours est refusé.
 */
const db = require('./db');
const C  = require('./miningCurve');

const FROM = 'mining_curve_from', UNTIL = 'mining_curve_until';
const NEVER = 'jamais';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const BASE_IDS = new Set(C.YIELD_IDS);
const DEEP_FROM = C.PROPOSED.yields[0][0];

/** Version de courbe d'une saison : 0 = historique, 1 = adoucie. */
function versionOf(season, cfg = db.getAdminConfig()) {
  const day = String(season?.start_at ?? '').slice(0, 10), from = cfg[FROM] ?? '', until = cfg[UNTIL] ?? '';
  return DAY_RE.test(day) && DAY_RE.test(from) && day >= from && !(DAY_RE.test(until) && day >= until) ? C.CURRENT : 0;
}
const active = () => versionOf(db.getActiveSeason());

/** Paramètres de la courbe en cours (null = historique), pour les simulations du panel. */
const curve = () => C.of(active());

/** Rendement profond propre à une saison (#288) ; null = celui de la courbe. */
const yieldsOf = (season, cfg = db.getAdminConfig()) => require('./materialBalance').yieldsOf(season, cfg, versionOf(season, cfg));

/** Réglages du panel : AAAA-MM-JJ ou « jamais » ; jamais d'effet sur la saison en cours. null = clé non concernée. */
function validateConfigValue(key, raw) {
  if (key !== FROM && key !== UNTIL) return null;
  const value = String(raw).trim(), cfg = db.getAdminConfig(), season = db.getActiveSeason();
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (value !== NEVER && !(DAY_RE.test(value) && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value)) return { error: `${key} : date AAAA-MM-JJ attendue, ou « jamais ».` };
  if (season && versionOf(season, cfg) !== versionOf(season, { ...cfg, [key]: value })) return { error: `${key} : ce réglage changerait la saison en cours. Choisis une date après son début (${String(season.start_at).slice(0, 10)}).` };
  return { value };
}

function init() {
  db.getDb().exec(`
    CREATE TABLE IF NOT EXISTS mining_depth_cursors (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, season_id INTEGER NOT NULL, depth INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/**
 * Unités en plus des matériaux de base cassés dès 250 m : `blocks` = blocs validés par le serveur depuis la dernière sauvegarde, { id: n } → { id: n }.
 * La profondeur est celle que le serveur a retenue, jamais une déclaration du navigateur (les anciennes pages en profitent donc aussi). Un bloc = un
 * mètre : sur une saison, jamais plus de blocs profonds que de mètres descendus après 250 m. À appeler à chaque sauvegarde, dans sa transaction.
 */
function deepExtra(userId, blocks) {
  const season = db.getActiveSeason();
  if (!versionOf(season)) return {};
  const t = db.getDepthTracking(userId), depth = t && t.season_id === season.id ? t.accepted_depth : 0;
  const c = db.getDb(), row = c.prepare('SELECT * FROM mining_depth_cursors WHERE user_id = ?').get(userId), 
    cur = row && row.season_id === season.id && depth >= row.depth ? row : { depth: 0, used: 0 };   // profondeur en baisse : partie remise à zéro
  let left = Math.max(0, depth - DEEP_FROM - cur.used), used = 0;
  const out = {}, yields = yieldsOf(season), from = Math.max(cur.depth, DEEP_FROM);
  for (const id of Object.keys(blocks).filter(k => BASE_IDS.has(k)).sort()) {
    const n = Math.min(blocks[id], left);
    if (!(n > 0)) continue;
    // Blocs répartis également sur les mètres descendus depuis la dernière sauvegarde (#288 : le rendement dépend de la profondeur de chaque bloc)
    let extra = 0;
    for (let i = 0; i < n; i++) extra += C.yieldOf(id, from + Math.floor((i + 0.5) / n * Math.max(0, depth - from)), C.PROPOSED, yields) - 1;
    out[id] = extra; left -= n; used += n;
  }
  if (used || cur !== row || row.depth !== depth) {
    c.prepare(`INSERT INTO mining_depth_cursors (user_id, season_id, depth, used) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
      season_id = excluded.season_id, depth = excluded.depth, used = excluded.used, updated_at = datetime('now')`).run(userId, season.id, depth, cur.used + used);
  }
  return out;
}

module.exports = { FROM, UNTIL, NEVER, DEEP_FROM, versionOf, yieldsOf, active, curve, validateConfigValue, init, deepExtra };
