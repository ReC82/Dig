'use strict';
/**
 * seasonArchive.js — Archives des saisons pour l'onglet Saison (#117), lecture seule.
 *
 * Une ligne compacte par saison close (numéro, thème, dates, place officielle du joueur connecté),
 * paginée et chargée à la demande. Les saisons portant le même numéro (clôture exceptionnelle #44 :
 * « Saison 44-2026 » puis « Saison 44-2026 · 2 ») restent deux entrées distinctes, distinguées par
 * leur identifiant et leurs dates : rien n'est fusionné ni supprimé.
 *
 * La place affichée vient exclusivement du classement figé (season_standings, #29) : aucune place
 * n'est inventée pour une saison sans instantané. Aucune écriture.
 */

const db = require('./db');
const seasonThemes = require('./seasonThemes');

const PAGE_SIZE = 20;

/**
 * @param {object} [o]
 * @param {number} [o.page=1]
 * @param {number|null} [o.userId]  joueur connecté : sa place officielle par saison
 */
function list({ page = 1, userId = null } = {}) {
  const c = db.getDb();
  const total = c.prepare("SELECT COUNT(*) AS n FROM seasons WHERE status IN ('closed', 'archived')").get().n;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = Math.min(Math.max(1, page | 0), totalPages);
  // Thèmes (#48) seulement s'ils sont publics (même règle que GET /api/seasons/current) et si la table
  // existe déjà : aucune création de table ici. Au plus un thème par saison (season_id).
  const themed = seasonThemes.settings().public
    && !!c.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'season_themes'").get();
  const themeCols = themed
    ? `(SELECT t.names FROM season_themes t WHERE t.season_id = s.id ORDER BY t.id LIMIT 1) AS theme_names,
           (SELECT t.icon  FROM season_themes t WHERE t.season_id = s.id ORDER BY t.id LIMIT 1) AS theme_icon,`
    : 'NULL AS theme_names, NULL AS theme_icon,';
  const rows = c.prepare(`
    SELECT s.id, s.name, s.start_at, s.end_at,
           ${themeCols}
           sn.participants, sn.eligible, sn.algorithm
      FROM seasons s
      LEFT JOIN season_snapshots sn ON sn.season_id = s.id
     WHERE s.status IN ('closed', 'archived')
     ORDER BY s.start_at DESC, s.id DESC
     LIMIT ? OFFSET ?`).all(PAGE_SIZE, (p - 1) * PAGE_SIZE);

  let mine = new Map();
  if (userId && rows.length) {
    const ids = rows.map(r => r.id);
    mine = new Map(c.prepare(`SELECT season_id, rank, eligible FROM season_standings
      WHERE user_id = ? AND season_id IN (${ids.map(() => '?').join(',')})`).all(userId, ...ids)
      .map(r => [r.season_id, { rank: r.rank, eligible: !!r.eligible }]));
  }

  const parse = s => { try { return JSON.parse(s); } catch (_) { return null; } };
  return {
    page: p, pageSize: PAGE_SIZE, total, totalPages,
    seasons: rows.map(r => ({
      id: r.id, name: r.name, startAt: r.start_at, endAt: r.end_at,
      theme: r.theme_names ? { names: parse(r.theme_names), icon: r.theme_icon } : null,
      frozen: r.participants != null,
      participants: r.participants ?? null,
      eligible: r.eligible ?? null,
      byDepth: r.algorithm === 'merit-v1',
      me: userId ? (mine.get(r.id) ?? null) : null,
    })),
  };
}

module.exports = { list, PAGE_SIZE };
