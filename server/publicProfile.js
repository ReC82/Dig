/**
 * server/publicProfile.js — Fiche publique d'un joueur, ouverte depuis le classement (#107).
 *
 * Règle de confidentialité : la réponse est construite champ par champ (LISTE BLANCHE). Jamais l'API
 * /api/me, jamais la sauvegarde brute : seuls quelques nombres en sont lus (niveau de pioche, dégâts,
 * niveaux d'améliorations, niveaux de reliques, objets de collection). Ne sont JAMAIS renvoyés :
 * e-mail, comptes liés (Google, X, Discord), mot de passe, IP, dernière connexion, statut anti-bot ou
 * sanction, soldes (pièces, gemmes, fragments, points), coffres en réserve, parrainage, réglages,
 * sessions, valeurs déclarées par le client pour le classement.
 *
 * Données fiables seulement :
 *   - saison : blocs manuels VALIDÉS et profondeur retenue par le serveur (season_rankings, #73), rang
 *     calculé comme le classement (db RANK_ORDER) ;
 *   - à vie : somme des blocs manuels validés de toutes les saisons, record de profondeur retenue,
 *     statistiques fiables des badges (#38 : blocs validés, coffres minés, jours actifs, meilleure
 *     série — suivies depuis la mise en service des badges, date renvoyée), classements figés (#29) ;
 *   - collections : types distincts (jamais les doublons #93), trophées #100 obtenus ;
 *   - bonus : moteur serveur des souvenirs et trophées (souvenirEffects.forPlayer, #81/#100), valeurs
 *     des reliques du catalogue publié (#64), séparés en « possédé » et « actif aujourd'hui ».
 * Aucun « niveau du joueur » n'est inventé : il n'existe pas de niveau global dans le jeu.
 *
 * Lecture seule : aucune écriture en base (ni journal, ni normalisation de sauvegarde).
 * Statistiques masquables par l'administration sans toucher au score du classement :
 * admin_config `public_profile_hidden` = liste « lifetime,pickaxe,collections,bonuses,badges ».
 */

'use strict';

const db = require('./db');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const CACHE_TTL_MS = 30_000;
const CACHE_MAX = 500;
const HIDEABLE = ['lifetime', 'pickaxe', 'collections', 'bonuses', 'badges'];
const HIGHLIGHT_BADGES = 5;
const UPGRADE_KEYS = ['luck', 'bag', 'autodig'];
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

const _cache = new Map();   // userId → { at, data }

function clearCache() { _cache.clear(); }

const _int = (v, max = 1e12) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Math.floor(Number(v)), max) : 0);
const _num = (v, max = 1e9) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Math.round(Number(v) * 100) / 100, max) : 0);
const _json = (s, d) => { try { return JSON.parse(s); } catch (_) { return d; } };
/** Sections masquées par l'administration (admin_config `public_profile_hidden`). */
function hiddenSections(config = db.getAdminConfig()) {
  return String(config.public_profile_hidden ?? '').split(/[;,\s]+/).filter(k => HIDEABLE.includes(k));
}

/** Petite protection : un module absent (tests isolés) ne casse pas toute la fiche. */
function _safe(label, fn, fallback = null) {
  try { return fn(); }
  catch (err) { console.error(`[publicProfile] ${label}`, err.message); return fallback; }
}

// ── Saison active ─────────────────────────────────────────────────────────────

function _leagueView(l) {
  return l ? { id: l.id, name: l.name, icon: l.icon, level: l.level ?? null } : null;
}

function _season(userId) {
  const season = db.getActiveSeason();
  if (!season) return null;
  const base = { id: season.id, name: season.name, ranked: false, rank: null, rankInLeague: null, league: null, manualBlocks: 0, maxDepth: 0 };
  const e = db.getPlayerSeasonEntry(season.id, userId);
  if (!e) return base;
  const validated = Math.min(e.effective_manual_blocks ?? e.manual_blocks ?? 0, e.manual_blocks ?? 0);
  const ranked = e.is_active === 1 && (e.manual_blocks ?? 0) > 0 && (e.effective_manual_blocks ?? 0) > 0;
  const rank = ranked ? (db.getPlayerSeasonRank(season.id, userId)?.rank_global ?? null) : null;
  const leagues = new Map(db.getAllLeagues().map(l => [l.id, l]));
  const league = e.league_id ? leagues.get(e.league_id) : (rank ? db.getLeagueForRank(rank) : null);
  const rankInLeague = ranked && e.league_id ? db.getPlayerLeagueRank(season.id, userId, e.league_id) : null;
  return { ...base, ranked, rank, rankInLeague: rankInLeague ?? null, league: _leagueView(league),
    manualBlocks: _int(validated), maxDepth: _int(e.max_depth) };
}

// ── À vie ─────────────────────────────────────────────────────────────────────

function _lifetime(userId) {
  const r = conn().prepare(`SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS manual,
      COALESCE(MAX(max_depth), 0) AS depth, COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks) > 0), 0) AS seasons
      FROM season_rankings WHERE user_id = ?`).get(userId);
  const st = conn().prepare(`SELECT COUNT(DISTINCT season_id) AS played, COALESCE(SUM(rank <= 3), 0) AS podiums,
      COALESCE(SUM(rank = 1), 0) AS wins, MIN(rank) AS best FROM season_standings
      WHERE user_id = ? AND eligible = 1 AND rank IS NOT NULL`).get(userId);
  const stats = _safe('badges stats', () => Object.fromEntries(conn()
    .prepare('SELECT stat, value FROM badge_player_stats WHERE user_id = ?').all(userId).map(x => [x.stat, x.value])), {});
  const since = _safe('badges activatedAt', () => require('./badges').activatedAt(), null);
  return {
    manualBlocks: _int(Math.max(r.manual, stats.manual_blocks ?? 0)),
    bestDepth: _int(Math.max(r.depth, stats.max_depth ?? 0)),
    seasonsWithBlocks: _int(r.seasons),
    // Classements officiels figés à la clôture (#29) : jamais un classement provisoire
    seasonsRanked: _int(st.played), podiums: _int(st.podiums), wins: _int(st.wins), bestRank: st.best == null ? null : _int(st.best),
    // Statistiques fiables des badges (#38), comptées depuis leur mise en service
    trackedSince: since ? String(since).slice(0, 10) : null,
    blocksValidated: _int(stats.blocks_total), chestsMined: _int(stats.chests_opened),
    activeDays: _int(stats.play_days), bestStreak: _int(stats.streak_best),
  };
}

// ── Pioche et améliorations (sauvegarde : quelques nombres seulement) ─────────

function _saveData(userId) {
  const row = db.getUserSave(userId);
  const data = row ? _json(row.data, null) : null;
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
}

function _pickaxe(data) {
  if (!data) return null;
  const up = data.upgrades && typeof data.upgrades === 'object' ? data.upgrades : {};
  return {
    level: Math.max(1, _int(data.pickaxeLevel, 1e6)),
    damage: _num(data.damage, 1e6),
    upgrades: Object.fromEntries(UPGRADE_KEYS.map(k => [k, _int(up[k], 1e4)])),
  };
}

// ── Collections ───────────────────────────────────────────────────────────────

function _weekly(userId, data, seasonId) {
  const wt = require('./weeklyTrophies');
  const series = wt.weeklySeries();
  const serverFound = new Set(require('./collectionPity').serverFinds(userId).map(f => f.item_id));
  let total = 0;
  let current = null;
  for (const w of series) {
    const owned = wt.ownedLegit(w, data || {}, serverFound).length;
    total += owned;
    if (seasonId != null && Number(w.seasonId) === Number(seasonId)) {
      current = { seriesId: w.series.id, icon: w.series.icon || '📦', names: w.series.names || {}, owned, total: w.items.length };
    }
  }
  const trophies = Object.values(wt.forPlayer(userId).trophies || {})
    .map(t => ({ seriesId: t.seriesId, icon: t.icon, seriesIcon: t.seriesIcon, names: t.names, at: t.at ? String(t.at).slice(0, 10) : null }));
  return { current, typesTotal: total, trophies };
}

function _monthly(userId, nowMs) {
  const inv = require('./souvenirInventory').inventory(userId).items;
  const pub = new Map(conn().prepare("SELECT id, icon, names, status, starts_at, ends_at FROM monthly_events WHERE audience = 'public'").all().map(e => [e.id, e]));
  const rarityOf = new Map(conn().prepare('SELECT event_id, id, rarity FROM monthly_event_items').all().map(i => [`${i.event_id}/${i.id}`, i.rarity]));
  const rarities = Object.fromEntries(RARITIES.map(r => [r, 0]));
  let types = 0;
  for (const [k, it] of Object.entries(inv)) {
    if (!(it.qty > 0) || !pub.has(it.eventId)) continue;   // événement de test ou privé : jamais compté
    types++;   // un TYPE, quel que soit le nombre d'exemplaires (#93)
    const r = rarityOf.get(k);
    if (r in rarities) rarities[r]++;
  }
  // Événement public en cours : x / N objets proposés au tirage
  const iso = new Date(nowMs).toISOString();
  let current = null;
  for (const e of pub.values()) {
    if (e.status !== 'scheduled' || !(e.starts_at <= iso && iso < e.ends_at)) continue;
    const items = conn().prepare('SELECT id FROM monthly_event_items WHERE event_id = ? AND enabled = 1 AND proposal = 0').all(e.id);
    const owned = items.filter(i => (inv[`${e.id}/${i.id}`]?.qty ?? 0) > 0).length;
    current = { eventId: e.id, icon: e.icon, names: _json(e.names, {}), owned, total: items.length };
    break;
  }
  return { types, current, rarities };
}

// ── Bonus ─────────────────────────────────────────────────────────────────────

function _sums(list, nowMs) {
  const owned = { damage: 0, coinsPct: 0, chargeSavePct: 0 };
  const active = { damage: 0, coinsPct: 0, chargeSavePct: 0 };
  const key = { damage_flat: 'damage', coins_pct: 'coinsPct', charge_save_pct: 'chargeSavePct' };
  let targeted = false;
  for (const b of list) {
    const k = key[b.kind];
    if (!k) continue;
    const c = Math.round(Number(b.value) * 100);
    if (!Number.isFinite(c)) continue;
    owned[k] += c;
    if (MicroBonus.isActiveAt(b, nowMs)) active[k] += c;
    if (b.target && b.target.type && b.target.type !== 'all') targeted = true;
  }
  const r = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));
  return { count: list.length, owned: r(owned), active: r(active), targeted };
}

function _bonuses(userId, data, nowMs) {
  const se = require('./souvenirEffects');
  const fp = se.forPlayer(userId);
  const list = fp.bonuses || [];
  const souvenirs = list.filter(b => b.source && b.source.eventId);
  const trophies = list.filter(b => b.source && b.source.trophy);
  const souvenirTypes = new Set(souvenirs.map(b => `${b.source.eventId}/${b.source.itemId}`)).size;
  const chargesOn = _safe('pickaxeCharges', () => require('./pickaxeCharges').isEnabledFor(userId), false);
  // Reliques : niveau de la sauvegarde, valeur du catalogue publié (même calcul que Relics.applyBonuses)
  const relics = [];
  const levels = data?.relics && typeof data.relics === 'object' ? data.relics : {};
  const catalog = _safe('relics', () => require('./relicCatalog').getPublished().relics, []);
  for (const def of catalog) {
    const level = _int(levels[def.id], 100);
    if (level < 1 || !Array.isArray(def.values) || !def.values.length) continue;
    const value = def.values[Math.min(level, def.values.length) - 1];
    if (value == null || !Number.isFinite(Number(value))) continue;
    relics.push({ id: def.id, icon: def.icon, image: def.image || null, names: def.names || {}, level: Math.min(level, def.maxLevel || level),
      maxLevel: def.maxLevel || null, effect: def.effect, value: Number(value) });
  }
  return {
    enabled: fp.enabled === true,
    souvenirs: { types: souvenirTypes, ..._sums(souvenirs, nowMs) },
    trophies: _sums(trophies, nowMs),
    pioneer: _sums(list.filter(b => b.source && b.source.pioneer), nowMs),   // +0,5 dégât de l'Early Access (#119)
    chargesActive: !!chargesOn,
    relics,
  };
}

// ── Badges ────────────────────────────────────────────────────────────────────

function _badges(userId, nowMs) {
  const v = require('./badges').playerView(userId, { nowMs });
  const earned = v.badges.filter(b => b.earned && !b.hidden);
  const byRecent = (a, b) => (String(b.earnedAt) > String(a.earnedAt) ? 1 : String(b.earnedAt) < String(a.earnedAt) ? -1 : 0);
  const pinned = earned.filter(b => b.pinned).sort(byRecent);
  const rest = earned.filter(b => !b.pinned).sort(byRecent);
  const pick = [...pinned, ...rest].slice(0, HIGHLIGHT_BADGES);
  return {
    earned: earned.length,
    highlights: pick.map(b => ({ id: b.id, icon: b.icon, image: b.image || null, names: b.names || {}, descriptions: b.descriptions || {},
      category: b.category, earnedAt: b.earnedAt ? String(b.earnedAt).slice(0, 10) : null, pinned: !!b.pinned })),
  };
}

// ── Fiche ─────────────────────────────────────────────────────────────────────

/**
 * Fiche publique (sans le drapeau « c'est moi », ajouté par la route). null si le compte n'existe pas.
 * Mise en cache CACHE_TTL_MS par joueur (même rendu pour tous les visiteurs).
 */
function build(userId, { nowMs = Date.now(), useCache = true } = {}) {
  if (!Number.isSafeInteger(userId) || userId < 1) return null;
  if (useCache) {
    const hit = _cache.get(userId);
    if (hit && nowMs - hit.at < CACHE_TTL_MS) return hit.data;
  }
  const user = conn().prepare('SELECT id, username, created_at FROM users WHERE id = ?').get(userId);
  if (!user) { _cache.delete(userId); return null; }
  const hidden = new Set(hiddenSections());
  const data = _saveData(userId);
  const season = _safe('season', () => _season(userId));
  const out = {
    id: user.id,
    username: user.username,
    memberSince: user.created_at ? String(user.created_at).slice(0, 10) : null,
    level: null,   // aucun niveau global n'existe dans le jeu : rien n'est inventé (#107)
    // Pionnier de l'Early Access (#119) : pseudo distinctif, « depuis » seulement (jamais la source ni l'admin)
    pioneer: _safe('pioneer', () => require('./earlyAccess').publicStatus(userId)),
    season,
    hidden: [...hidden],
  };
  if (!hidden.has('lifetime')) out.lifetime = _safe('lifetime', () => _lifetime(userId));
  if (!hidden.has('pickaxe')) out.pickaxe = _safe('pickaxe', () => _pickaxe(data));
  if (!hidden.has('collections')) {
    out.collections = {
      weekly: _safe('weekly', () => _weekly(userId, data, season?.id ?? null)),
      monthly: _safe('monthly', () => _monthly(userId, nowMs)),
    };
  }
  if (!hidden.has('bonuses')) out.bonuses = _safe('bonuses', () => _bonuses(userId, data, nowMs));
  if (!hidden.has('badges')) out.badges = _safe('badges', () => _badges(userId, nowMs));
  if (useCache) {
    if (_cache.size >= CACHE_MAX) _cache.delete(_cache.keys().next().value);
    _cache.set(userId, { at: nowMs, data: out });
  }
  return out;
}

module.exports = { build, clearCache, hiddenSections, HIDEABLE, CACHE_TTL_MS };
