/**
 * server/seasons.js
 * Logique métier des saisons : rotation automatique, ranking, attribution de ligue.
 */

const db = require('./db');
const {
  getDb,
  getActiveSeason, getSeasonById, createSeason, updateSeason,
  getAdminConfig, getAllLeagues, getLeagueById, getLeagueByLevel, getHighestLeague,
  getLeagueForRank, getLowestLeague, createLeague,
  getUserLeague, getUserById, setUserLeague, getAllActivePlayersInLeague,
  upsertSeasonRanking,
  getSeasonLeaderboard, countSeasonActivePlayers, getPlayerSeasonRank,
  getLeagueLeaderboard, countLeaguePlayers, getPlayerLeagueRank,
  getPlayerSeasonEntry, getOrCreateSeasonEntry, updateAutoBlocksOnly,
  getClickTracking, upsertClickTracking, insertAntiCheatLog, updateEffectiveBlocks,
  getDepthTracking, upsertDepthTracking,
} = db;
const { getEconomy } = require('./economy');

const cal = require('./seasonCalendar');
const antibot = require('./antibot');
const autoclickDetector = require('./autoclickDetector');
const extensionSignatures = require('./extensionSignatures');
const antibotResponses = require('./antibotResponses');
const blockHp = require('./blockHp');
const miningRules = require('./miningRules');
const standings = require('./standings');
const rewardPoints = require('./rewardPoints');
const seasonThemes = require('./seasonThemes');
const guestTransfer = require('./guestTransfer');
const installPrompt = require('./installPrompt');
const { fmtUtc } = cal;

/** Limite de rattrapage : nombre maximal de saisons enchaînées en une passe (serveur arrêté longtemps). */
const MAX_CATCHUP_SEASONS = 520;
/** Intervalle du planificateur de rotation (ms). */
const SCHEDULER_INTERVAL_MS = 60_000;

/** Nom de saison libre : "Saison 44-2026", sinon "Saison 44-2026 · 2"… (clôture anticipée). */
function _uniqueSeasonName(start) {
  const base = cal.seasonName(start);
  let name = base;
  for (let i = 2; db.seasonNameExists(name); i++) name = `${base} · ${i}`;
  return name;
}

/**
 * Période de la saison qui suivra une saison terminée à `prevEnd` (lecture seule, aussi utilisée
 * pour l'aperçu admin #44) : { scheduled } si une saison programmée prend le relais, sinon
 * { start, end } (calendrier hebdomadaire, raccourci avant une saison programmée).
 */
function planNextSeason(prevEnd, now) {
  let { start, end } = prevEnd ? cal.nextSeasonPeriod(prevEnd) : cal.weekBounds(now);
  const scheduled = db.getNextScheduledSeason();
  const schedStart = scheduled ? cal.parseUtc(scheduled.start_at) : null;
  if (scheduled && schedStart && schedStart <= start) return { scheduled, start: schedStart, end: cal.parseUtc(scheduled.end_at) };
  if (schedStart && schedStart <= end) end = new Date(schedStart.getTime() - cal.SEC_MS);
  return { scheduled: null, start, end };
}

/**
 * Ouvre la saison qui suit une saison terminée à `prevEnd` (null : aucune saison antérieure).
 * À appeler dans une transaction, après la clôture de la précédente.
 *  - début = prevEnd + 1 s (sans trou) ; sinon lundi de la semaine de `now` ;
 *  - fin   = dimanche 23:59:59 de la semaine ISO du début ;
 *  - une saison programmée par l'admin (status 'scheduled') prend le relais à sa date :
 *    activée si elle a commencé, sinon la saison créée s'arrête juste avant elle.
 */
function _openNextSeason(prevEnd, now) {
  const { scheduled, start, end } = planNextSeason(prevEnd, now);
  if (scheduled) {
    console.log(`[seasons] Saison programmée activée : ${scheduled.name} (id=${scheduled.id})`);
    return updateSeason(scheduled.id, { status: 'active' });
  }

  const season = createSeason(_uniqueSeasonName(start), fmtUtc(start), fmtUtc(end));
  console.log(`[seasons] Nouvelle saison : ${season.name} (id=${season.id}, ${season.start_at} → ${season.end_at})`);
  return season;
}

// ── Noms / icônes pour les ligues auto-créées ─────────────────────────────────
// level 0 = Mimosa (seed), level 1 = Bronze, level 2 = Argent, …
const AUTO_LEAGUE_NAMES = ['Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Émeraude', 'Maître', 'Grand Maître'];
const AUTO_LEAGUE_ICONS = ['🥉',    '🥈',    '🥇', '💎',      '💠',      '💚',       '🔮',    '👑'];

/**
 * Retourne la ligue du niveau supérieur à `currentLeague`.
 * La crée automatiquement si elle n'existe pas encore.
 */
function _getOrCreateLeagueAbove(currentLeague) {
  const nextLevel = currentLeague.level + 1;
  const existing  = getLeagueByLevel(nextLevel);
  if (existing) return existing;

  const idx  = nextLevel - 1; // level 1 → index 0 = Bronze
  const name = AUTO_LEAGUE_NAMES[idx] ?? `Ligue ${nextLevel}`;
  const icon = AUTO_LEAGUE_ICONS[idx] ?? '🏆';

  const newLeague = createLeague(name, icon, nextLevel, 1, null, nextLevel);
  console.log(`[seasons] Ligue créée automatiquement : ${icon} ${name} (level=${nextLevel}, id=${newLeague.id})`);
  return newLeague;
}

/**
 * Calcule et applique les promotions pour toutes les ligues d'une saison.
 * Retourne le rapport de promotion (tableau par ligue).
 *
 * Formule :
 *   promotionPct = promotion_rate / (1 + league.level * difficulty_coefficient)
 *   promotedCount = max(1, floor(activePlayers * promotionPct)), au plus activePlayers
 */
/**
 * Paramètres de promotion lus dans la config admin. Une valeur absente, illisible ou hors bornes
 * reprend la valeur par défaut (sinon un NaN donnait 0 promu en silence, contre la règle
 * « au moins un promu par ligue éligible »). Ne change pas le barème par défaut.
 */
function leagueSettings(config) {
  const num = (raw, def, ok) => { const n = Number(String(raw ?? '').trim()); return String(raw ?? '').trim() !== '' && Number.isFinite(n) && ok(n) ? n : def; };
  return {
    promotionRate: num(config.promotion_rate,                0.50, n => n >= 0 && n <= 1),
    difficulty:    num(config.difficulty_coefficient,        0.45, n => n >= 0),
    minPlayers:    num(config.min_active_players_per_league, 10,   n => Number.isInteger(n) && n >= 1),
  };
}

/** Validation PUT /api/admin/config des paramètres de ligue ; null si la clé n'en est pas un. */
function validateLeagueConfigValue(key, raw) {
  if (key === 'league_mode') {
    const v = String(raw).trim();
    return LEAGUE_MODES.includes(v) ? { value: v } : { error: 'league_mode : promotion ou single attendu.' };
  }
  const rules = {
    promotion_rate:                ['nombre entre 0 et 1 attendu', n => n >= 0 && n <= 1],
    difficulty_coefficient:        ['nombre positif ou nul attendu', n => n >= 0],
    min_active_players_per_league: ['entier ≥ 1 attendu', n => Number.isInteger(n) && n >= 1],
  };
  if (!rules[key]) return null;
  const text = String(raw).trim();
  const n = Number(text);
  if (text === '' || !Number.isFinite(n) || !rules[key][1](n)) return { error: `${key} : ${rules[key][0]}.` };
  return { value: String(n) };
}

/**
 * Mode de ligue (#152, GO du propriétaire du 19/12/2026) :
 *  - 'promotion' (défaut, règle #19) : promotions à chaque clôture selon le barème ;
 *  - 'single'    : ligue unique de la bêta. À la clôture, AUCUNE promotion ni relégation, et tous les
 *    comptes sont regroupés dans la ligue de base (niveau le plus bas : Mimosa), dans la même
 *    transaction que la clôture. Les inscrits rejoignent déjà la ligue de base (createUser).
 * Le classement de la saison qui se termine n'est jamais touché (lignes season_rankings, classement figé
 * #29, points #33) : le regroupement ne vaut que pour la saison suivante. Réactivation : Config →
 * league_mode = promotion (effet à la clôture suivante ; personne n'est remis dans son ancienne ligue).
 */
const LEAGUE_MODES = Object.freeze(['promotion', 'single']);

function leagueMode(config) {
  return String(config?.league_mode ?? '').trim() === 'single' ? 'single' : 'promotion';
}

/**
 * Regroupe tous les comptes dans la ligue de base (#152). Idempotent : ne touche que les comptes qui n'y
 * sont pas encore (ligue NULL comprise). À appeler dans une transaction (clôture de saison).
 * @returns {{ baseLeague: object|null, moved: Array<{userId, username, fromLeagueId, fromLeagueName}> }}
 */
function regroupToBaseLeague() {
  const base = getLowestLeague();
  if (!base) return { baseLeague: null, moved: [] };
  const conn = getDb();
  const moved = conn.prepare(`
    SELECT u.id AS userId, u.username, u.league_id AS fromLeagueId, l.name AS fromLeagueName
      FROM users u LEFT JOIN leagues l ON l.id = u.league_id
     WHERE u.league_id IS NULL OR u.league_id <> ?
     ORDER BY u.id`).all(base.id);
  if (moved.length) conn.prepare('UPDATE users SET league_id = ? WHERE league_id IS NULL OR league_id <> ?').run(base.id, base.id);
  return { baseLeague: base, moved };
}

/**
 * Règle des blocs mixtes (#118) — un bloc touché à la main puis terminé par l'Auto-Dig :
 *   - 'last_hit' (défaut, règle historique #73) : le coup qui détruit décide ; Auto-Dig → bloc auto ;
 *   - 'any_hit' : au moins un coup manuel non suspect sur ce bloc → compté UNE fois comme manuel.
 * Seul le client applique la règle (le serveur reçoit des compteurs) ; les contrôles serveur restent
 * identiques (blocs manuels ≤ clics, cadence #10, profondeur #9/#25/#77). Changement de règle = décision
 * du propriétaire (équité : un coup par bloc + Auto-Dig suffirait en 'any_hit') ; jamais rétroactif.
 */
const MANUAL_BLOCK_RULES = Object.freeze(['last_hit', 'any_hit']);

function manualBlockRule(config) {
  return String(config?.manual_block_rule ?? '').trim() === 'any_hit' ? 'any_hit' : 'last_hit';
}

/** Validation PUT /api/admin/config de manual_block_rule ; null si ce n'est pas cette clé. */
function validateManualBlockRule(key, raw) {
  if (key !== 'manual_block_rule') return null;
  const v = String(raw).trim();
  return MANUAL_BLOCK_RULES.includes(v) ? { value: v } : { error: 'manual_block_rule : last_hit ou any_hit attendu.' };
}

/**
 * Pauses ponctuelles des promotions (#98, décision écrite du propriétaire du 05/12/2026).
 * Chaque entrée vise UNE saison précise, identifiée par son ID exact ET son nom ET son début
 * (production : id 12 = « Saison 49-2026 », 30/11/2026 → 06/12/2026 23:59:59 UTC). Les trois
 * doivent correspondre : une base de test créée la même semaine (autre id) n'est pas concernée. À sa clôture : classement figé, points et
 * e-mail #94 normaux, mais aucun changement de ligue (ni promotion ni relégation — le moteur n'en
 * fait d'ailleurs aucune). Ce n'est pas une bascule : la saison suivante (S50) se clôt avec les
 * règles normales #19, sans rien à remettre à OFF. La clôture étant transactionnelle et refusée
 * sur une saison déjà close, la pause est rejouée à l'identique après un crash (idempotence).
 */
const PROMOTION_PAUSES = Object.freeze([
  Object.freeze({
    key:        'issue98-s49-2026-no-promotion',
    ticket:     98,
    seasonId:   12,
    seasonName: 'Saison 49-2026',
    startAt:    '2026-11-30 00:00:00',
    reason:     'Test entre collègues à partir de S50 : tout le monde démarre S50 dans sa ligue actuelle.',
  }),
]);

/** Pause de promotion applicable à cette saison, ou null (correspondance exacte id + nom + début). */
function getPromotionPause(season) {
  if (!season) return null;
  return PROMOTION_PAUSES.find(p => p.seasonId === Number(season.id)
    && p.seasonName === season.name && p.startAt === season.start_at) ?? null;
}

function _applyPromotions(season, config) {
  const { promotionRate, difficulty, minPlayers } = leagueSettings(config);
  const pause = getPromotionPause(season);
  const single = !pause && leagueMode(config) === 'single';

  const leagues = getAllLeagues().sort((a, b) => a.level - b.level);
  const report  = [];

  for (const league of leagues) {
    const players = getAllActivePlayersInLeague(season.id, league.id);
    const total   = players.length;

    if (total === 0) {
      console.log(`[seasons][close] ${league.icon} ${league.name} — aucun joueur actif, ignorée`);
      continue;
    }

    if (pause) {
      console.log(`[seasons][close] ${league.icon} ${league.name} — ${total} joueur(s) actif(s), promotions suspendues pour ${season.name} (id=${season.id}, #${pause.ticket})`);
      report.push({ leagueId: league.id, leagueName: league.name, leagueLevel: league.level,
        activePlayers: total, promoted: 0, skipped: true, reason: 'promotion_pause', pauseKey: pause.key });
      continue;
    }

    if (single) {
      console.log(`[seasons][close] ${league.icon} ${league.name} — ${total} joueur(s) actif(s), ligue unique (#152) : aucune promotion`);
      report.push({ leagueId: league.id, leagueName: league.name, leagueLevel: league.level,
        activePlayers: total, promoted: 0, skipped: true, reason: 'single_league' });
      continue;
    }

    if (total < minPlayers) {
      console.log(`[seasons][close] ${league.icon} ${league.name} — ${total} joueurs < min=${minPlayers}, pas de promotion`);
      report.push({ leagueId: league.id, leagueName: league.name, leagueLevel: league.level,
        activePlayers: total, promoted: 0, skipped: true, reason: 'not_enough_players' });
      continue;
    }

    // Taux de promotion décroissant avec le niveau
    const promotionPct  = promotionRate / (1 + league.level * difficulty);
    const promotedCount = Math.min(total, Math.max(1, Math.floor(total * promotionPct)));
    const toPromote     = players.slice(0, promotedCount);

    const nextLeague = _getOrCreateLeagueAbove(league);

    // Mise à jour des ligues utilisateur (en dehors de la transaction pour la lisibilité)
    for (const p of toPromote) {
      setUserLeague(p.user_id, nextLeague.id);
    }

    console.log(`[seasons][close] ${league.icon} ${league.name} — ${promotedCount}/${total} promus vers ${nextLeague.icon} ${nextLeague.name} (${Math.round(promotionPct * 100)}%)`);

    report.push({
      leagueId:       league.id,
      leagueName:     league.name,
      leagueLevel:    league.level,
      activePlayers:  total,
      promotionPct:   Math.round(promotionPct * 100) + '%',
      promoted:       promotedCount,
      skipped:        false,
      nextLeagueId:   nextLeague.id,
      nextLeagueName: nextLeague.name,
      promotedUsers:  toPromote.map(p => ({ userId: p.user_id, username: p.username,
        manualBlocks: Math.min(p.effective_manual_blocks, p.manual_blocks), maxDepth: p.max_depth })),
    });
  }

  return report;
}

/**
 * Clôture une saison active :
 *  1. Validation : la saison doit être `active` (protection contre double-clôture).
 *  2. Calcul et application des promotions par ligue.
 *  3. Marquage de la saison comme `closed` + stockage du rapport dans `config`.
 *  4. Classement figé immuable (#29, server/standings.js).
 *  5. Création automatique de la saison suivante.
 *
 * @param {number} seasonId  ID de la saison à clôturer
 * @returns {{ closedSeason, newSeason, report }}
 * @throws {Error} si la saison n'est pas active ou si elle n'existe pas
 */
function closeActiveSeason(seasonId, now = new Date()) {
  const season = getSeasonById(seasonId);
  if (!season) throw new Error(`Saison ${seasonId} introuvable.`);
  if (season.status !== 'active') {
    throw new Error(`La saison ${seasonId} est déjà "${season.status}" — clôture impossible.`);
  }

  console.log(`[seasons][close] Début de clôture : ${season.name} (id=${season.id})`);

  const config = getAdminConfig();
  const report = [];

  // ── Tout dans une transaction SQLite pour garantir l'atomicité ────────────
  const db = getDb();
  const closeTx = db.transaction(() => {
    // 1. Appliquer les promotions (setUserLeague est synchrone, compatible tx)
    const promotionReport = _applyPromotions(season, config);
    report.push(...promotionReport);

    const closedAt = fmtUtc(now);

    // 2. Marquer la saison comme fermée + stocker le rapport.
    // Clôture anticipée (admin) ou end_at illisible : la fin effective devient l'instant de
    // clôture, pour que la saison suivante s'enchaîne sans trou ni chevauchement (#16).
    const plannedEnd = cal.parseUtc(season.end_at);
    const end        = plannedEnd && plannedEnd <= now ? plannedEnd : cal.endBefore(now);
    const pause = getPromotionPause(season);
    const single = !pause && leagueMode(config) === 'single';
    const closePayload = {
      promotionApplied: !pause && !single,
      closedAt,
      gemsCap:          parseInt(config.gems_cap ?? '100', 10),
      report,
    };
    if (single) {
      // Ligue unique (#152) : tout le monde commence la saison suivante dans la ligue de base. Les lignes
      // de la saison close gardent leur ligue (classement figé ci-dessous, points, historique).
      const { baseLeague, moved } = regroupToBaseLeague();
      closePayload.leagueMode = 'single';
      closePayload.singleLeague = { ticket: 152, appliedAt: closedAt,
        baseLeagueId: baseLeague?.id ?? null, baseLeagueName: baseLeague?.name ?? null,
        moved: moved.map(m => ({ userId: m.userId, username: m.username, fromLeagueId: m.fromLeagueId, fromLeagueName: m.fromLeagueName })) };
      console.log(`[seasons][close] Ligue unique #152 : ${moved.length} compte(s) regroupé(s) dans ${baseLeague?.name ?? '—'} pour la saison suivante.`);
    }
    if (pause) {
      // Trace d'audit (#98) : quelle pause, pour quelle saison, et la preuve qu'aucune ligue n'a bougé.
      closePayload.promotionPause = { key: pause.key, ticket: pause.ticket, seasonId: season.id,
        seasonName: season.name, reason: pause.reason, appliedAt: closedAt };
      console.log(`[seasons][close] Pause des promotions #${pause.ticket} appliquée à ${season.name} (id=${season.id}) : aucun changement de ligue.`);
    }
    if (fmtUtc(end) !== season.end_at) closePayload.plannedEndAt = season.end_at;
    updateSeason(season.id, {
      status:    'closed',
      closed_at: closedAt,
      end_at:    fmtUtc(end),
      config:    JSON.stringify(closePayload),
    });

    // 3. Figer le classement (#29), dans la même transaction (savepoint). Une panne ici ne
    // bloque pas la rotation : la saison se clôt quand même et le planificateur retentera
    // (freezeMissingSnapshots) — aucun score n'est plus accepté pour une saison close.
    try { standings.freezeSeasonStandings(season.id, { source: 'close', now }); }
    catch (err) {
      console.error(`[seasons][close] Classement figé en échec pour ${season.id} : ${err.message}`);
      try { antibot.logSecurityEvent('standings_freeze_failed', { seasonId: season.id, details: { error: err.message.slice(0, 200) } }); }
      catch (_) { /* déjà tracé dans la console */ }
    }

    // 4. Ouvrir la saison suivante, qui commence à la seconde suivant la fin (#16)
    return _openNextSeason(end, now);
  });

  const newSeason = closeTx();

  console.log(`[seasons][close] Clôture terminée. Promotions : ${report.filter(r => !r.skipped).reduce((s, r) => s + r.promoted, 0)} joueur(s) promu(s).`);

  // 5. Points de récompense (#33) : hors transaction de clôture (une panne ne la bloque pas) ;
  // le planificateur rattrape les saisons figées sans attribution (awardMissingSeasons).
  if (standings.getSnapshot(season.id)) {
    try { rewardPoints.awardSeason(season.id, { now }); }
    catch (err) { console.error(`[seasons][close] Points non attribués pour ${season.id} : ${err.message}`); }
  }

  const snap = standings.getSnapshot(season.id);
  return {
    closedSeason: getSeasonById(season.id),
    newSeason,
    report,
    standings: snap ? { participants: snap.participants, eligible: snap.eligible, hash: snap.snapshot_hash } : null,
  };
}

/**
 * Rotation des saisons (#16) : clôture la saison active expirée (avec promotions) et ouvre la
 * suivante à end_at + 1 s. Rattrape plusieurs semaines si le serveur a été arrêté, chaque
 * semaine gardant sa propre saison : l'historique reste contigu.
 * Appelée par le planificateur (chaque minute), au démarrage, sur POST /api/me/save et
 * GET /api/seasons/current. Idempotente.
 * @param {Date} [now]  Horloge injectable (tests)
 * @returns {object} La saison active après rotation éventuelle.
 */
function checkAndRotateSeason(now = new Date()) {
  for (let i = 0; i < MAX_CATCHUP_SEASONS; i++) {
    const season = getActiveSeason();

    if (!season) {
      // Aucune saison active (base existante sans saison active, clôture admin…) :
      // reprise à la fin de la dernière saison terminée, sinon semaine courante.
      getDb().transaction(() => {
        if (getActiveSeason()) return;
        const last = db.getLastEndedSeason();
        const lastEnd = last ? cal.parseUtc(last.end_at) : null;
        _openNextSeason(lastEnd, now);
      })();
      continue;
    }

    const end = cal.parseUtc(season.end_at);
    if (!end) {
      // Date illisible : ne jamais clôturer « par erreur » (ancien comportement) — à corriger via l'admin.
      console.warn(`[seasons] end_at illisible pour la saison ${season.id} (${season.end_at}) : rotation suspendue`);
      return season;
    }
    if (end > now) return season;

    try {
      closeActiveSeason(season.id, now);
    } catch (err) {
      console.warn(`[seasons] checkAndRotateSeason : ${err.message}`);
      return getActiveSeason() ?? season;
    }
  }
  console.warn(`[seasons] Rattrapage interrompu après ${MAX_CATCHUP_SEASONS} saisons`);
  return getActiveSeason();
}

/** Vrai si `nowMs` est dans la période [start_at, end_at] de la saison. */
function isWithinSeason(season, nowMs = Date.now()) {
  const start = cal.parseUtc(season?.start_at);
  const end   = cal.parseUtc(season?.end_at);
  return !!(start && end && nowMs >= start.getTime() && nowMs <= end.getTime());
}

let _schedulerTimer = null;

/**
 * Lance la rotation planifiée côté serveur : une passe immédiate puis une par minute.
 * Le timer est `unref()` : il n'empêche pas l'arrêt du processus.
 */
function startSeasonScheduler(intervalMs = SCHEDULER_INTERVAL_MS) {
  if (_schedulerTimer) return _schedulerTimer;
  const tick = () => {
    try { checkAndRotateSeason(new Date()); }
    catch (err) { console.error('[seasons][scheduler]', err.message); }
    try { standings.freezeMissingSnapshots(new Date()); }
    catch (err) { console.error('[seasons][scheduler] classement figé', err.message); }
    try { rewardPoints.awardMissingSeasons(new Date()); }
    catch (err) { console.error('[seasons][scheduler] points de récompense', err.message); }
    // Thèmes (#48) : après la rotation, jamais bloquant pour elle
    try { seasonThemes.sync(new Date()); }
    catch (err) { console.error('[seasons][scheduler] thèmes de saison', err.message); }
    // Collections de la semaine (#48, 05/12) : publication automatique des packs conformes (au plus / 10 min)
    try { require('./weeklyCollectionsAuto').tick(new Date()); }
    catch (err) { console.error('[seasons][scheduler] collections de la semaine', err.message); }
    // Actualités (#50) : annonces de saison et classements finaux, après les thèmes (ne lève jamais)
    require('./news').sync(new Date());
    // E-mails de début/fin de saison au propriétaire (#94) : après la clôture, le figement et les thèmes (ne lève jamais)
    try { require('./seasonMail').tick(new Date()); }
    catch (err) { console.error('[seasons][scheduler] e-mails de saison', err.message); }
  };
  tick();
  _schedulerTimer = setInterval(tick, intervalMs);
  if (typeof _schedulerTimer.unref === 'function') _schedulerTimer.unref();
  return _schedulerTimer;
}

function stopSeasonScheduler() {
  if (_schedulerTimer) clearInterval(_schedulerTimer);
  _schedulerTimer = null;
}

// ── Anti-autoclicker (validation serveur) ─────────────────────────────────────

/** Fenêtre minimale de mesure : en dessous, les clics restent en attente et sont cumulés. */
const AC_MIN_WINDOW_SECS = 3;
/** Fenêtre maximale retenue : une longue absence ne peut pas « diluer » une rafale de clics. */
const AC_MAX_WINDOW_SECS = 120;

/** Compteur client → entier ≥ 0 (valeur absente, négative ou non numérique → 0). */
function _toCount(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, Number.MAX_SAFE_INTEGER) : 0;
}

/**
 * Analyse les clics reçus dans le lot de sauvegarde et retourne le nombre de blocs
 * effectivement acceptés après application du plafond CPS côté serveur.
 *
 * Logique (fenêtre glissante entre deux mesures, table player_click_tracking) :
 *  1. Δclics / Δblocs / Δt depuis la dernière mesure retenue.
 *  2. Δt < 3 s → rien n'est décidé : la référence n'est pas avancée, les clics sont cumulés
 *     et évalués à la sauvegarde suivante (plus de contournement par sauvegardes rapprochées).
 *  3. Δblocs > Δclics est impossible (un bloc manuel exige un clic) : l'excédent est refusé,
 *     en particulier Δclics = 0 avec Δblocs > 0 (manualClicks inchangé). Exception bornée (#118) : règle
 *     des blocs mixtes 'any_hit' → au plus un clic de la fenêtre précédente reporté (bloc en cours).
 *  4. CPS = Δclics / min(Δt, 120 s) ; au-delà de max_effective_cps → réduction proportionnelle,
 *     sans jamais accepter plus de max_effective_cps × fenêtre blocs. La fraction de bloc restante (< 1) est
 *     reportée (accept_rest, #118) : aucun bloc entier perdu par arrondi. Les blocs de Rage ne sont pas réduits.
 *  5. Journalise l'événement si réduit ou refusé.
 *
 * @param {number} userId
 * @param {number} seasonId
 * @param {object} seasonStats  Objet complet du client (manualClicks, manualBlocks, regularityScore…)
 * @param {object} config       Config admin (max_effective_cps, anti_autoclick_enabled…)
 * @param {string} [username]   Pour le log
 * @param {number} [nowMs]      Horloge injectable (tests)
 * @returns {{ effectiveManualBlocks: number, action: string, effectiveRatio?: number }}
 */
function processAntiCheat(userId, seasonId, seasonStats, config, username, nowMs = Date.now()) {
  const maxCps  = parseFloat(config.max_effective_cps ?? config.cps_limit ?? '8');
  const enabled = String(config.anti_autoclick_enabled ?? 'true').toLowerCase() !== 'false';

  const newClicks      = _toCount(seasonStats.manualClicks);
  const newBlocks      = _toCount(seasonStats.manualBlocks);
  const clientRegScore = Number(seasonStats.regularityScore) || 0;
  const nowIso         = fmtUtc(new Date(nowMs));

  const tracking = getClickTracking(userId);

  // Invariant : les blocs validés ne dépassent jamais les blocs déclarés (plus grand total
  // connu : sauvegarde reçue, référence, ligne de classement). Corrige aussi un compteur
  // accepté gonflé par une version antérieure de l'anti-autoclic (recette #9 du 30/10).
  const entry      = getPlayerSeasonEntry(seasonId, userId);
  const claimedMax = Math.max(newBlocks, tracking?.season_id === seasonId ? tracking.last_blocks : 0, entry?.manual_blocks ?? 0);
  const cap        = n => Math.min(n, claimedMax);

  // Première sauvegarde ou changement de saison → initialiser sans pénalité
  // (sans dépasser le nombre de clics : un bloc manuel exige un clic)
  if (!tracking || tracking.season_id !== seasonId) {
    const initial = enabled ? Math.min(newBlocks, newClicks) : newBlocks;
    upsertClickTracking(userId, seasonId, newClicks, newBlocks, nowIso, initial, 0);
    return { effectiveManualBlocks: initial, action: 'init' };
  }

  const accepted = cap(tracking.accepted_blocks);

  // Compteurs revenus en arrière (réinitialisation locale, autre appareil) → nouvelle référence
  if (newClicks < tracking.last_manual_clicks || newBlocks < tracking.last_blocks) {
    upsertClickTracking(userId, seasonId, newClicks, newBlocks, nowIso, accepted);
    return { effectiveManualBlocks: accepted, action: 'rebase' };
  }

  const deltaClicks = newClicks - tracking.last_manual_clicks;
  const deltaBlocks = newBlocks - tracking.last_blocks;
  const deltaSecs   = Math.max(0, (nowMs - new Date(tracking.last_save_at + 'Z').getTime()) / 1000);

  // Aucune activité manuelle : on avance la référence (l'inactivité ne compte pas dans la fenêtre)
  if (deltaClicks === 0 && deltaBlocks === 0) {
    upsertClickTracking(userId, seasonId, newClicks, newBlocks, nowIso, accepted);
    return { effectiveManualBlocks: accepted, action: 'none' };
  }

  if (!enabled) {
    const next = cap(accepted + deltaBlocks);
    upsertClickTracking(userId, seasonId, newClicks, newBlocks, nowIso, next);
    return { effectiveManualBlocks: next, action: 'none' };
  }

  // Fenêtre trop courte → cumul : la référence n'est pas avancée, décision à la prochaine mesure
  if (deltaSecs < AC_MIN_WINDOW_SECS) {
    return { effectiveManualBlocks: accepted, action: 'pending' };
  }

  // Blocs mixtes (#118, règle 'any_hit') : le coup manuel peut tomber dans la sauvegarde précédente et l'Auto-Dig
  // finir le bloc dans celle-ci. Un seul bloc est en cours à la fois : au plus UN clic reporté, et seulement si
  // le cumul déclaré a un clic d'avance sur les blocs (total blocs manuels ≤ total clics, toujours vrai).
  const carry          = manualBlockRule(config) === 'any_hit' && tracking.last_manual_clicks > tracking.last_blocks ? 1 : 0;
  // Rage naturelle et potions (#166, décisions du propriétaire du 24/12 et du 26/12) : chaque destruction classée enregistrée par le serveur
  // (maintien de 3 s validé, hors extension VIP) autorise UN bloc manuel sans clic, une seule fois. Aucun clic fictif.
  let rageBlocks = 0;
  try { rageBlocks = require('./rage').rankCredit(userId, seasonId, nowMs); } catch (_) { rageBlocks = 0; }
  // Magie (#263) : un bloc touché par un sort n'est jamais classé ; 0 pour le jeu normal, qui ne le compte déjà pas
  let magicBlocks = 0;
  try { magicBlocks = require('./magic').rankDebit(userId, seasonId, { depth: _toCount(seasonStats.maxDepth), manualBlocks: newBlocks }, nowMs); } catch (_) { magicBlocks = 0; }
  const validBlocks    = Math.max(0, Math.min(deltaBlocks, deltaClicks + carry + rageBlocks) - magicBlocks);
  // Bloc de Rage : prouvé par un maintien serveur, sans clic → jamais réduit par la cadence des clics
  const heldBlocks     = Math.min(rageBlocks, validBlocks);
  const windowSecs     = Math.min(deltaSecs, AC_MAX_WINDOW_SECS);
  const inferredCps    = deltaClicks / windowSecs;
  // Minimum 10 % pour ne jamais bloquer totalement un joueur, mais jamais plus que
  // max_effective_cps × durée de la fenêtre : au-delà de 10 × le seuil, le plancher de 10 %
  // laissait passer davantage de blocs qu'un joueur au seuil (recette #10 du 30/10).
  const cpsRatio       = inferredCps <= maxCps ? 1 : Math.max(0.10, maxCps / inferredCps);
  // Réduction réellement proportionnelle (#118, 26/12) : la fraction de bloc non créditée (< 1) est reportée à la
  // mesure suivante. Avant, l'arrondi vers 0 perdait un bloc ENTIER dès 8,02 coups/s pour un seuil de 8.
  const credit         = heldBlocks + Math.min((validBlocks - heldBlocks) * cpsRatio, maxCps * windowSecs) + (tracking.accept_rest ?? 0);
  const effectiveDelta = Math.floor(credit + 1e-9);
  const rest           = Math.min(0.999999, Math.max(0, credit - effectiveDelta));
  const newAccepted    = cap(accepted + effectiveDelta);

  upsertClickTracking(userId, seasonId, newClicks, newBlocks, nowIso, newAccepted, rest);

  if (cpsRatio === 1 && validBlocks === deltaBlocks) {
    return { effectiveManualBlocks: newAccepted, action: 'none' };
  }

  const effectiveRatio = deltaBlocks > 0 ? effectiveDelta / deltaBlocks : cpsRatio;
  const action = cpsRatio < 1
    ? (cpsRatio < 0.40 ? 'flagged' : 'reduced')
    : 'rejected'; // CPS normal mais plus de blocs que de clics

  insertAntiCheatLog(
    userId,
    username ?? `user_${userId}`,
    seasonId,
    parseFloat(deltaSecs.toFixed(2)),
    deltaClicks,
    parseFloat(inferredCps.toFixed(2)),
    parseFloat(clientRegScore.toFixed(3)),
    parseFloat(effectiveRatio.toFixed(3)),
    action
  );

  console.log(`[anticheat] ${username ?? userId} : ${inferredCps.toFixed(1)} CPS (seuil=${maxCps}), ${deltaBlocks} blocs/${deltaClicks} clics → ${effectiveDelta} acceptés — ${action}`);

  return { effectiveManualBlocks: newAccepted, action, effectiveRatio,
    details: { clicks: deltaClicks, blocks: deltaBlocks, secs: parseFloat(windowSecs.toFixed(1)),
               cps: parseFloat(inferredCps.toFixed(1)), maxCps, acceptedBlocks: effectiveDelta } };
}

// ── Validation serveur de la profondeur (ticket #9) ───────────────────────────
//
// Côté client, chaque bloc détruit (clic ou autodig) fait descendre d'un mètre :
// maxDepth ≤ 1 + blocs détruits, un bloc détruit à la main exige au moins un clic, et
// l'autodig frappe une fois par seconde (≤ 1 bloc/s). La profondeur retenue pour le
// classement est donc plafonnée par les clics et blocs auto « plausibles » au vu du temps
// réel écoulé côté serveur (seaux de jetons) :
//   profondeur retenue ≤ profondeur retenue précédente + clics acceptés + blocs auto acceptés
// Les compteurs qui dépassent le rythme maximal restent en attente et sont acceptés plus
// tard (gigue réseau, sauvegardes perdues) ; au-delà de 10 min de jeu au rythme maximal,
// l'excédent est rejeté et journalisé.

/** Clics/s maximum retenus pour la progression (surchargeable : config depth_max_cps). */
const DEPTH_MAX_CPS_DEFAULT = 20;
/**
 * Blocs/s maximum retenus pour l'autodig : autoDigTick frappe toutes les 1 s (au plus un bloc
 * par coup) ; marge de 25 % pour pouvoir rattraper un retard (sauvegardes perdues).
 */
const AUTODIG_MAX_BPS = 1.25;
/** Capacité des seaux : temps de jeu au rythme maximal accumulable entre deux sauvegardes. */
const DEPTH_BUCKET_SECS = 20;
/** Au-delà de ce temps de jeu au rythme maximal en attente, l'excédent est rejeté. */
const DEPTH_PENDING_MAX_SECS = 600;
/** Écart déclaré − retenu à partir duquel un plafonnement est journalisé. */
const DEPTH_LOG_GAP = 50;

/**
 * Accepte une partie des compteurs en attente selon les jetons disponibles.
 * @returns {{ ok: number, tokens: number, ref: number, discarded: number }}
 */
function _drainCounter(claimed, ref, tokens, rate) {
  if (claimed < ref) return { ok: 0, tokens, ref: claimed, discarded: 0 }; // compteur revenu en arrière
  const pending = claimed - ref;
  const ok      = Math.min(pending, Math.floor(tokens));
  let newRef    = ref + ok;
  let discarded = 0;
  if (pending - ok > rate * DEPTH_PENDING_MAX_SECS) {
    discarded = pending - ok;
    newRef    = claimed;
  }
  return { ok, tokens: tokens - ok, ref: newRef, discarded };
}

// ── Budget aux PV réels des blocs (#77) ──────────────────────────────────────
//
// Même crédit de dégâts que le budget #25 (clics crédités au rythme maximal × 25 dégâts + Auto-Dig
// max, temps mesuré par le serveur), mais chaque mètre coûte les PV RÉELS de son bloc, recalculés
// depuis la graine épinglée par le serveur et le n° du bloc (server/blockHp.js), au lieu des PV du
// bloc le plus faible. Bonus non vérifiables (pioche, reliques, catalogue chargé) : au maximum en
// faveur du joueur. Les n° de blocs déclarés ne servent qu'à mesurer les blocs « sautés » (rerolls) :
// au-delà des rerolls déclarés (≤ 99 par saison) et d'une petite réserve, la suite des n° du serveur
// continue sans tenir compte des n° déclarés (impossible de « choisir » des blocs faibles).
// Mode shadow (défaut) : calcul et journal seuls ; enforce : la profondeur retenue est bornée.

/** Rerolls de bloc au plus par saison (upgradeCatalog : block_reroll, 99 achats). */
const REROLL_MAX = 99;
/** Blocs sautés sans reroll tolérés (reprise du bloc impossible au chargement) : réserve, recharge. */
const FREE_SKIPS_MAX = 3;
const FREE_SKIP_REFILL_SECS = 600;
/** Changements de graine acceptés par saison ; au-delà, la graine épinglée est conservée. */
const SEED_CHANGES_MAX = 3;

function _parseXhp(raw) {
  if (raw == null) return null;
  try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; }
  catch (_) { return null; }
}

/**
 * Bloc courant déclaré par la sauvegarde → point d'ancrage { seed, depth, seq } : le bloc à la
 * profondeur `depth` porte le n° `seq`. Bloc détruit dont le suivant n'est pas encore tiré
 * (sauvegarde pendant l'animation) : le suivant portera le n° + 1, un mètre plus bas.
 */
function _claimedBlock(save) {
  const b = save?.block;
  const seed = save?.blockSeed;
  if (!b || typeof b !== 'object' || !Number.isSafeInteger(seed) || seed <= 0) return null;
  if (!Number.isSafeInteger(b.seq) || b.seq <= 0 || !Number.isSafeInteger(b.depth) || b.depth < 1) return null;
  const destroyed = !(Number(b.hp) > 0);
  return {
    seed, depth: destroyed ? b.depth + 1 : b.depth, seq: destroyed ? b.seq + 1 : b.seq,
    blockDepth: b.depth, blockSeq: b.seq, maxHp: destroyed ? null : Number(b.maxHp),
  };
}

/**
 * Budget aux PV réels pour une sauvegarde (#77). N'écrit rien : retourne l'état à enregistrer.
 * État (player_depth_tracking.xhp_state, JSON) :
 *   depth, credit, refClicks, gap : comme dmg_* (#25) ;
 *   seed : graine épinglée ; aDepth/aSeq : le bloc à aDepth porte un n° ≥ aSeq (ancrage) ;
 *   rerollRef : rerolls déclarés à l'ancrage ; free : réserve de sauts ; seedChanges, skipLogged, hpSeq.
 * @returns {{ depth: number, gap: number, path: string, state: object, signals: object[] }}
 */
function _exactHpBudget({ mode, t, prev, save, claimedClicks, dtSecs, target, handRate, clickDamage, bonus = 0, curve = 0 }) {
  const fresh = prev == null || !Number.isSafeInteger(prev.depth);
  const x = fresh ? { depth: t.accepted_depth, credit: 0, refClicks: t.ref_clicks, gap: 0, free: FREE_SKIPS_MAX, seedChanges: 0 } : prev;
  const from = Math.max(1, mode === 'enforce' || fresh ? t.accepted_depth : x.depth);
  const signals = [];
  const claim = _claimedBlock(save);
  const rerolls = Math.min(REROLL_MAX, _toCount(save?.upgrades?.block_reroll));
  const free = Math.min(FREE_SKIPS_MAX, (Number.isFinite(x.free) ? x.free : FREE_SKIPS_MAX) + dtSecs / FREE_SKIP_REFILL_SECS);
  const state = { ...x, free };
  delete state.depth;
  // Courbe de la saison (#266) : certaine seulement si la sauvegarde précédente la déclarait déjà
  const declared = curve > 0 && save?.seasonStats?.curve === curve;
  const curveSure = declared && x.curve === curve;
  if (declared) state.curve = curve; else delete state.curve;

  // Graine épinglée par le serveur à la première sauvegarde qui en porte une
  let seed = Number.isSafeInteger(x.seed) ? x.seed : null;
  let repinned = false;
  if (claim) {
    if (seed == null) seed = claim.seed;
    else if (claim.seed !== seed) {
      state.seedChanges = (x.seedChanges ?? 0) + 1;
      const accept = state.seedChanges <= SEED_CHANGES_MAX;
      if (state.seedChanges <= SEED_CHANGES_MAX + 1) {
        signals.push({ type: 'block_seed_changed', details: { changes: state.seedChanges, accepted: accept } });
      }
      if (accept) { seed = claim.seed; repinned = true; state.aDepth = null; state.aSeq = null; }
    }
  }
  state.seed = seed;

  // Contrôle du bloc courant : ses PV max ne peuvent pas être inférieurs aux PV recalculés
  if (claim && claim.maxHp != null && blockHp.ensureReady() && x.hpSeq !== claim.blockSeq) {
    const known = blockHp.allVariants();   // courbe adoucie : le bloc peut avoir été commencé avant qu'elle soit connue
    const lb = blockHp.blockHp(claim.seed, claim.blockSeq, claim.blockDepth, curve ? [...known, ...known.map(v => blockHp.withCurve(v, curve))] : known, antibot.MAX_HP_REDUCTION);
    if (!(claim.maxHp >= lb)) {
      signals.push({ type: 'block_hp_mismatch', details: { depth: claim.blockDepth, seq: claim.blockSeq, maxHp: claim.maxHp, minHp: lb } });
      state.hpSeq = claim.blockSeq;
    }
  }

  // Chemin exact : graine connue et non changée dans cette fenêtre. Le bloc courant déclaré borne
  // les n° par le haut (mesure des sauts) s'il est cohérent : même graine, au-delà de la cible.
  const seedOk  = seed != null && !repinned && blockHp.ensureReady();
  const upper   = seedOk && claim && claim.seed === seed && claim.depth >= target && claim.depth >= from;
  const anchored = seedOk && Number.isSafeInteger(x.aSeq) && Number.isSafeInteger(x.aDepth) && from >= x.aDepth;
  if (!claim && seed != null && !x.missLogged && save) {
    // Un client à jour envoie toujours son bloc courant (#35) : plus de bloc après en avoir envoyé un
    signals.push({ type: 'block_seq_skips', details: { missingBlock: true } });
    state.missLogged = true;
  }
  let reach = antibot.reachableDepth;
  let path = 'min';
  let base = 0, K = 0, deltaR = 0;
  if (anchored || upper) {
    const maxSeqAtFrom = upper ? claim.seq - (claim.depth - from) : null;   // n° max du bloc à `from` (déclaration)
    if (anchored) {
      base = x.aSeq + (from - x.aDepth);
      deltaR = Math.max(0, rerolls - (Number.isSafeInteger(x.rerollRef) ? x.rerollRef : rerolls));
      const allowance = Math.min(blockHp.MAX_DP_SKIPS, deltaR + Math.floor(free));
      if (upper) {
        const slack = maxSeqAtFrom - base;
        K = Math.max(0, Math.min(slack, allowance));
        const beyond = slack > allowance;
        if (beyond && !x.skipLogged) signals.push({ type: 'block_seq_skips', details: { skipped: slack, rerolls: deltaR, allowed: allowance } });
        state.skipLogged = beyond;
      } else {
        K = allowance;   // bloc courant absent ou incohérent : suite des n° du serveur, sauts admis
      }
    } else {
      // Pas d'ancrage (première sauvegarde, nouvelle graine) : fenêtre large, rerolls de la saison compris
      K = Math.min(blockHp.MAX_DP_SKIPS, rerolls + FREE_SKIPS_MAX);
      base = Math.max(1, maxSeqAtFrom - K);
      K = Math.max(0, maxSeqAtFrom - base);
      deltaR = K;
    }
    // Un client utilise un seul catalogue entre deux sauvegardes : chaque variante possible est
    // évaluée séparément et la plus favorable au joueur est retenue.
    const groups = blockHp.groupsFor(save?.blockCatalog, { version: curve, sure: curveSure });
    const lowSeq = base, skips = K;
    reach = (f, credit, tgt) => {
      let best = null;
      for (const variants of groups) {
        const w = blockHp.minCostWalk({ seed, lowSeq: lowSeq + (f - from), skips, from: f, credit, target: tgt,
          variants, maxReduction: antibot.MAX_HP_REDUCTION });
        if (!best || w.depth > best.depth || (w.depth === best.depth && w.spent < best.spent)) best = w;
      }
      return best;
    };
    path = 'exact';
  }

  const inputs = {
    fromDepth: from,
    credit:    fresh ? 0 : Number(x.credit) || 0,
    refClicks: fresh ? t.ref_clicks : Number.isSafeInteger(x.refClicks) ? x.refClicks : t.ref_clicks,
    claimedClicks, dtSecs, target, handRate, reach, clickDamage, bonus,
  };
  const r = antibot.applyDamageBudget(inputs);
  // gap : profondeur visée non couverte par les PV réels (ce que enforce retirerait à cette sauvegarde) ;
  // ugap : écart inexpliqué même en créditant tous les clics déclarés en attente
  const gap = Math.max(0, target - r.depth);
  let ugap = 0;
  if (r.depth < target) {
    const explained = r.pendingClicks > 0 ? antibot.applyDamageBudget({ ...inputs, uncapped: true }).depth : r.depth;
    ugap = Math.max(0, target - explained);
  }
  Object.assign(state, { credit: r.credit, refClicks: r.refClicks, gap, ugap });

  // Ancrage suivant (borne inférieure du n° du bloc à une profondeur connue)
  if (path === 'exact') {
    if (upper && r.depth >= claim.depth) {
      // Tous les blocs jusqu'au bloc courant payés : n° du bloc courant (sauts admis seulement)
      state.aDepth = claim.depth;
      state.aSeq = base + (claim.depth - from) + K;
      state.rerollRef = rerolls;
      state.free = Math.max(0, free - Math.max(0, K - deltaR));
    } else {
      state.aDepth = r.depth;
      state.aSeq = base + (r.depth - from);
    }
    // n° déclarés incohérents ou absents : les sauts admis sont consommés (pas de réserve renouvelée
    // à chaque fenêtre). Joueur honnête : ses n° sont toujours dans l'allocation, rien n'est consommé ici.
    if (!upper || state.skipLogged) {
      state.free = Math.max(0, free - Math.max(0, K - deltaR));
      state.rerollRef = rerolls;
    }
  } else if (claim && seed === claim.seed && r.depth >= claim.depth) {
    state.aDepth = claim.depth; state.aSeq = claim.seq; state.rerollRef = rerolls;
  }
  return { depth: r.depth, gap, ugap, path, base, from, state, signals };
}

/**
 * État à enregistrer, couvert jusqu'à `depth`. En enforce, la profondeur retenue peut être en deçà
 * de l'ancrage (autre borne plus stricte) : l'ancrage est ramené à cette profondeur (n° minimal,
 * sans saut) pour rester une borne inférieure valable.
 */
function _exactStateAt(exact, depth) {
  const st = { ...exact.state, depth };
  if (Number.isSafeInteger(st.aDepth) && st.aDepth > depth) {
    if (exact.path === 'exact') { st.aDepth = depth; st.aSeq = exact.base + (depth - exact.from); }
    else { st.aDepth = null; st.aSeq = null; }
  }
  return st;
}

/**
 * Mètre d'un bloc mixte à cheval sur deux sauvegardes (#118, 'any_hit') : le clic est dans la précédente, l'Auto-Dig
 * finit le bloc dans celle-ci (compté manuel, donc ni clic ni bloc auto nouveau) → la profondeur classée restait 1 m
 * derrière le jeu jusqu'au clic suivant. Même condition et même borne que l'anti-autoclic : au plus UN mètre, et le
 * budget de dégâts (#25) s'applique toujours.
 */
function _mixedMeter(userId, seasonId, seasonStats, config) {
  if (manualBlockRule(config) !== 'any_hit') return 0;
  const c = getClickTracking(userId);
  if (!c || c.season_id !== seasonId || c.last_manual_clicks <= c.last_blocks) return 0;
  const dClicks = _toCount(seasonStats.manualClicks) - c.last_manual_clicks;
  const dBlocks = _toCount(seasonStats.manualBlocks) - c.last_blocks;
  return dClicks >= 0 && dBlocks > dClicks ? 1 : 0;
}

/**
 * Calcule la profondeur maximale retenue pour le classement à partir de la sauvegarde.
 *
 * @param {number} userId
 * @param {number} seasonId
 * @param {object} seasonStats  Objet du client (maxDepth, manualClicks, autoBlocks, regularityScore…)
 * @param {object} config       Config admin (depth_validation_enabled, depth_max_cps)
 * @param {string} [username]   Pour le log
 * @param {number} [nowMs]      Horloge injectable (tests)
 * @param {object} [save]       Sauvegarde complète (graine, bloc courant, rerolls : PV réels #77)
 * @returns {{ acceptedDepth: number, reportedDepth: number, action: string }}
 *          action : none | init | capped | depth_capped | depth_rejected | damage_capped | exact_capped | disabled
 */
function validateDepth(userId, seasonId, seasonStats, config, username, nowMs = Date.now(), save = null) {
  const enabled  = String(config.depth_validation_enabled ?? 'true').toLowerCase() !== 'false';
  const cfgRate  = parseFloat(config.depth_max_cps);
  // Jamais plus que la cadence de frappe du client (#74) : un clic au-delà ne fait aucun dégât en
  // jeu, un compteur déclaré plus rapide (client modifié, autoclicker) n'est donc pas crédité.
  const handRate = Math.min(Number.isFinite(cfgRate) && cfgRate > 0 ? cfgRate : DEPTH_MAX_CPS_DEFAULT,
    antibot.getHitLimits(config).rate);

  const claimedDepth  = _toCount(seasonStats.maxDepth);
  const claimedClicks = _toCount(seasonStats.manualClicks);
  const claimedAuto   = _toCount(seasonStats.autoBlocks);

  let t = getDepthTracking(userId);
  let action = 'none';
  if (!t || t.season_id !== seasonId) {
    action = 'init';
    // Ligne de classement antérieure à la validation (données existantes) : on la reprend
    // telle quelle et on repart des derniers compteurs enregistrés, sans crédit.
    const entry = getPlayerSeasonEntry(seasonId, userId);
    t = entry && entry.max_depth > 0
      ? { ref_clicks: entry.manual_clicks, ref_auto: entry.auto_blocks, accepted_depth: entry.max_depth }
      : { ref_clicks: 0, ref_auto: 0, accepted_depth: 0 };
    Object.assign(t, { season_id: seasonId, hand_tokens: 0, auto_tokens: 0, last_gap: 0, updated_ms: nowMs });
  }

  if (!enabled) {
    const accepted = Math.max(t.accepted_depth, claimedDepth);
    upsertDepthTracking(userId, { ...t, ref_clicks: claimedClicks, ref_auto: claimedAuto,
      hand_tokens: 0, auto_tokens: 0, accepted_depth: accepted, last_gap: 0, updated_ms: nowMs,
      dmg_depth: null, dmg_credit: null, dmg_gap: 0 });
    return { acceptedDepth: accepted, reportedDepth: claimedDepth, action: 'disabled', signals: [] };
  }

  // Recharge des seaux selon le temps réel écoulé (plafonnée : l'inactivité ne s'accumule pas)
  const dtSecs     = Math.max(0, (nowMs - t.updated_ms) / 1000);
  const handTokens = Math.min(handRate * DEPTH_BUCKET_SECS, t.hand_tokens + handRate * dtSecs);
  const autoTokens = Math.min(AUTODIG_MAX_BPS * DEPTH_BUCKET_SECS, t.auto_tokens + AUTODIG_MAX_BPS * dtSecs);

  const pendingClicks = Math.max(0, claimedClicks - t.ref_clicks);
  const hand = _drainCounter(claimedClicks, t.ref_clicks, handTokens, handRate);
  const auto = _drainCounter(claimedAuto,   t.ref_auto,   autoTokens, AUTODIG_MAX_BPS);

  // Bombes spécialisées (#146) : chaque bombe réelle enregistrée par le serveur, dont le bloc est dépassé par cette
  // sauvegarde, crédite UNE fois son mètre (seaux) et les PV de son bloc (budgets #25/#77). Rien d'autre.
  let bombs = { meters: 0, minHp: 0, exactHp: 0 };
  try { bombs = require('./bombs').depthCredit(userId, seasonId, claimedDepth, nowMs); }
  catch (err) { console.error('[validateDepth] bombes', err.message); }
  // Rage (#166) : chaque destruction Rage réelle crédite de même UNE fois son mètre et les PV de son bloc
  try {
    const rg = require('./rage').depthCredit(userId, seasonId, claimedDepth, nowMs);
    bombs = { meters: bombs.meters + rg.meters, minHp: bombs.minHp + rg.minHp, exactHp: bombs.exactHp + rg.exactHp };
  } catch (err) { console.error('[validateDepth] rage', err.message); }
  // Clés de coffre (#182) : chaque coffre ouvert par une clé réelle crédite de même UNE fois son mètre et ses PV (jamais un bloc manuel)
  try {
    const k = require('./chestKeys').depthCredit(userId, seasonId, claimedDepth, nowMs);
    bombs = { meters: bombs.meters + k.meters, minHp: bombs.minHp + k.minHp, exactHp: bombs.exactHp + k.exactHp };
  } catch (err) { console.error('[validateDepth] clés', err.message); }
  // Magie du mineur (#263) : chaque sort réel crédite de même UNE fois les PV qu'il a retirés, et le mètre s'il a fini le bloc
  try {
    const m = require('./magic').depthCredit(userId, seasonId, claimedDepth, nowMs);
    bombs = { meters: bombs.meters + m.meters, minHp: bombs.minHp + m.minHp, exactHp: bombs.exactHp + m.exactHp };
  } catch (err) { console.error('[validateDepth] magie', err.message); }
  const ceiling  = Math.max(t.accepted_depth, 1) + hand.ok + auto.ok + bombs.meters + _mixedMeter(userId, seasonId, seasonStats, config);
  const target   = Math.min(claimedDepth, ceiling);

  // ── Budget de dégâts (#25, lot B) : chaque mètre exige les PV minimum de son bloc ──
  // enforce : la profondeur retenue est aussi bornée par le budget ; shadow : le budget est
  // calculé à part (dmg_depth) et seul l'écart est journalisé ; off : rien.
  // Ligne antérieure à #25 (dmg_* NULL) : reprise à la profondeur retenue, sans crédit.
  const budgetMode = antibot.getDamageBudgetMode(config);
  // Dégâts max d'un clic de CE joueur : base + somme réelle de ses bonus de souvenirs (#81, sans plafond, 05/12)
  const clickDamage = antibot.maxClickDamageFor(userId);
  const hitDamage = clickDamage + require('./forcePotion').extraDamage(userId, t.updated_ms, nowMs);   // Potion de Force (#242), seulement si elle a servi
  let budget = null;
  let budgetGap = 0;
  if (budgetMode !== 'off') {
    const fresh   = t.dmg_depth == null;
    const inputs  = {
      fromDepth:  budgetMode === 'enforce' || fresh ? t.accepted_depth : t.dmg_depth,
      credit:     fresh ? 0 : t.dmg_credit ?? 0,
      refClicks:  fresh ? t.ref_clicks : t.dmg_ref_clicks ?? t.ref_clicks,
      claimedClicks, dtSecs, target, handRate, clickDamage: hitDamage, bonus: bombs.minHp,
    };
    budget = antibot.applyDamageBudget(inputs);
    // Écart « inexpliqué » : même en créditant tous les clics déclarés encore en attente
    // (sauvegardes perdues, gigue réseau), le budget ne couvre pas la profondeur visée.
    if (budget.depth < target) {
      const explained = budget.pendingClicks > 0 ? antibot.applyDamageBudget({ ...inputs, uncapped: true }).depth : budget.depth;
      budgetGap = Math.max(0, target - explained);
    }
  }
  // ── PV réels des blocs (#77) : shadow = calcul et journal ; enforce = profondeur bornée ──
  const exactMode = antibot.getExactHpMode(config);
  const prevX     = exactMode !== 'off' ? _parseXhp(t.xhp_state) : null;
  const exact     = exactMode !== 'off'
    ? _exactHpBudget({ mode: exactMode, t, prev: prevX, save, claimedClicks, dtSecs, target, handRate, clickDamage: hitDamage, bonus: bombs.exactHp,
      curve: miningRules.versionOf(getSeasonById(seasonId), config) })
    : null;

  let bounded     = budgetMode === 'enforce' ? Math.min(target, budget.depth) : target;
  if (exactMode === 'enforce') bounded = Math.min(bounded, exact.depth);
  const accepted  = Math.max(t.accepted_depth, bounded);
  const gap       = Math.max(0, claimedDepth - accepted);
  const budgetNew = budgetGap >= antibot.DAMAGE_LOG_GAP && (t.dmg_gap ?? 0) < antibot.DAMAGE_LOG_GAP;
  const exactNew  = !!exact && exact.gap >= antibot.DAMAGE_LOG_GAP && (prevX?.gap ?? 0) < antibot.DAMAGE_LOG_GAP;

  upsertDepthTracking(userId, {
    season_id: seasonId, ref_clicks: hand.ref, ref_auto: auto.ref,
    hand_tokens: hand.tokens, auto_tokens: auto.tokens,
    accepted_depth: accepted, last_gap: gap, updated_ms: nowMs,
    dmg_depth:  budget ? (budgetMode === 'enforce' ? accepted : budget.depth) : null,
    dmg_credit: budget ? budget.credit : null,
    dmg_ref_clicks: budget ? budget.refClicks : null,
    dmg_gap:    budgetGap,
    xhp_state:  exact ? _exactStateAt(exact, exactMode === 'enforce' ? accepted : exact.depth) : null,
  });

  const signals = [];
  if (hand.discarded > 0 || auto.discarded > 0) {
    signals.push({ type: 'depth_rejected', details: { reportedDepth: claimedDepth, acceptedDepth: accepted,
      discardedClicks: hand.discarded, discardedAutoBlocks: auto.discarded } });
  }
  if (budgetNew) {
    signals.push({ type: 'damage_budget', details: { mode: budgetMode, reportedDepth: claimedDepth,
      acceptedDepth: accepted, budgetDepth: budget.depth, gap: target - budget.depth, unexplainedGap: budgetGap } });
  }

  if (exact) signals.push(...exact.signals);
  if (exactNew) {
    signals.push({ type: 'exact_hp_budget', details: { mode: exactMode, path: exact.path, reportedDepth: claimedDepth,
      acceptedDepth: accepted, exactDepth: exact.depth, budgetDepth: budget?.depth ?? null, gap: exact.gap, unexplainedGap: exact.ugap } });
  }

  let logAction = null;
  if (hand.discarded > 0 || auto.discarded > 0) logAction = 'depth_rejected';
  else if (budgetNew && budgetMode === 'enforce') logAction = 'damage_capped';
  else if (exactNew && exactMode === 'enforce') logAction = 'exact_capped';
  else if (gap >= DEPTH_LOG_GAP && t.last_gap < DEPTH_LOG_GAP) logAction = 'depth_capped';

  if (logAction) {
    const cps = dtSecs > 0 ? pendingClicks / dtSecs : pendingClicks;
    insertAntiCheatLog(
      userId, username ?? `user_${userId}`, seasonId,
      parseFloat(dtSecs.toFixed(2)),
      pendingClicks,
      parseFloat(cps.toFixed(2)),
      parseFloat((Number(seasonStats.regularityScore) || 0).toFixed(3)),
      parseFloat((claimedDepth > 0 ? accepted / claimedDepth : 1).toFixed(3)),
      logAction,
      { reportedDepth: claimedDepth, acceptedDepth: accepted,
        discardedClicks: hand.discarded, discardedAutoBlocks: auto.discarded,
        ...(budget ? { budgetDepth: budget.depth } : {}), ...(exact ? { exactDepth: exact.depth } : {}) },
    );
    console.log(`[anticheat] ${username ?? userId} : profondeur déclarée ${claimedDepth} → retenue ${accepted} — ${logAction}`);
    return { acceptedDepth: accepted, reportedDepth: claimedDepth, budgetDepth: budget?.depth ?? null,
      exactDepth: exact?.depth ?? null, exactPath: exact?.path ?? null, action: logAction, signals };
  }

  return { acceptedDepth: accepted, reportedDepth: claimedDepth, budgetDepth: budget?.depth ?? null,
    exactDepth: exact?.depth ?? null, exactPath: exact?.path ?? null, action: gap > 0 ? 'capped' : action, signals };
}

// ── Utilitaires de stats saisonnières ────────────────────────────────────────

/**
 * Garantit l'existence d'une ligne de stats pour ce joueur dans cette saison.
 * La ligne est créée inactive (is_active = 0) — le joueur n'est pas encore classé.
 * @returns {object} L'entrée season_rankings (existante ou nouvelle)
 */
function getOrCreateSeasonStats(userId, seasonId, leagueId) {
  return getOrCreateSeasonEntry(seasonId, userId, leagueId);
}

/**
 * Enregistre un bris de bloc MANUEL.
 * — Met à jour max_depth, manual_blocks, manual_clicks, suspicious_score.
 * — Marque le joueur comme actif (is_active = 1) → il apparaît dans le classement.
 * — L'autodig n'appelle JAMAIS cette fonction.
 *
 * @param {number} userId
 * @param {object} season      Ligne de la table seasons
 * @param {object} opts
 * @param {number} opts.maxDepth          Profondeur validée côté serveur (classement)
 * @param {number} [opts.reportedMaxDepth] Profondeur déclarée par le client (audit)
 * @param {number} opts.manualBlocks
 * @param {number} opts.manualClicks   Total de clics (y compris sans destruction)
 * @param {number} opts.suspiciousScore Clics suspects détectés côté client
 * @param {number|null} opts.leagueId  Ligue actuelle du joueur
 */
function recordManualBreaks(userId, season, { maxDepth, reportedMaxDepth, manualBlocks, manualClicks, suspiciousScore, leagueId }) {
  if (manualBlocks < 1) return;
  upsertSeasonRanking(
    season.id, userId,
    maxDepth, manualBlocks,
    null,            // auto_blocks : géré exclusivement par recordAutoBreaks
    manualClicks  ?? 0,
    suspiciousScore ?? 0,
    leagueId ?? null,
    reportedMaxDepth ?? maxDepth
  );
}

/**
 * Enregistre des blocs cassés par l'AUTO-DIG.
 * — Met à jour UNIQUEMENT auto_blocks.
 * — NE marque PAS le joueur actif.
 * — NE contribue PAS au classement, au tie-break ni à la promotion.
 *
 * @param {number} userId
 * @param {number} seasonId
 * @param {number} autoBlocks
 */
function recordAutoBreaks(userId, seasonId, autoBlocks) {
  if (autoBlocks <= 0) return;
  updateAutoBlocksOnly(seasonId, userId, autoBlocks);
}

/**
 * Coordinateur appelé depuis POST /api/me/save.
 * Dispatch vers recordManualBreaks ou recordAutoBreaks selon la source du bloc.
 * Appelle processAntiCheat pour calculer les blocs effectivement acceptés.
 */
function syncPlayerRanking(userId, seasonStats, { telemetry = null, ip = null, save = null, nowMs = Date.now() } = {}) {
  if (!seasonStats || typeof seasonStats !== 'object') return null;
  const started = process.hrtime.bigint();
  let out;
  try { out = _syncPlayerRanking(userId, seasonStats, telemetry, ip, save, nowMs); }
  finally { antibot.recordTiming(Number(process.hrtime.bigint() - started) / 1e6); }
  // Compagnies (#82) : nouveaux blocs manuels validés → score de la compagnie actuelle (lecture seule du classement individuel)
  try {
    const season = getActiveSeason();
    if (season && season.id === seasonStats.seasonId) require('./companies').onProgress(userId, season.id, { nowMs });
  } catch (err) { console.error('[companies] crédit des blocs', err.message); }
  // Confréries (#248) : mêmes blocs validés → objectif du jour du chantier choisi ; aucun effet sur le classement ni sur la Compagnie
  try {
    const season = getActiveSeason();
    if (season && season.id === seasonStats.seasonId) require('./brotherhoods').onProgress(userId, season.id, { nowMs });
  } catch (err) { console.error('[confréries] crédit des blocs', err.message); }
  return out;
}

/**
 * Clics manuels déjà « consommés » sans crédit (#25 lot C) : les références des contrôles de
 * profondeur (#9, budget #25, PV réels #77) et de l'anti-autoclic (#10) avancent jusqu'à ces
 * compteurs, sans rien créditer. Les références ne reculent jamais.
 */
function _consumeManualCounters(userId, seasonId, clicks, blocks, sinceMs = null) {
  const t = getDepthTracking(userId);
  if (t && t.season_id === seasonId) {
    let x = t.xhp_state;
    if (x) {
      try {
        const o = JSON.parse(x);
        if (Number.isSafeInteger(o.refClicks)) o.refClicks = Math.max(o.refClicks, clicks);
        x = JSON.stringify(o);
      } catch (_) { /* état illisible : laissé tel quel */ }
    }
    upsertDepthTracking(userId, { ...t, ref_clicks: Math.max(t.ref_clicks, clicks),
      dmg_ref_clicks: t.dmg_ref_clicks == null ? null : Math.max(t.dmg_ref_clicks, clicks), xhp_state: x });
  }
  const c = getClickTracking(userId);
  if (c && c.season_id === seasonId) {
    // Reprise après un défi résolu : la fenêtre de cadence part de la résolution (jamais en arrière)
    const since = sinceMs != null ? fmtUtc(new Date(sinceMs)) : null;
    const at = since && since > c.last_save_at ? since : c.last_save_at;
    upsertClickTracking(userId, seasonId, Math.max(c.last_manual_clicks, clicks), Math.max(c.last_blocks, blocks), at, c.accepted_blocks);
  }
}

function _syncPlayerRanking(userId, seasonStats, telemetry, ip, save, nowMs) {
  const { seasonId, maxDepth, manualBlocks, autoBlocks, manualClicks, suspiciousScore } = seasonStats;

  // Validation minimale
  if (!seasonId || typeof maxDepth !== 'number' || typeof manualBlocks !== 'number') return;

  // Vérifie que la saison active existe et correspond à ce que le client envoie
  const season = getActiveSeason();
  if (!season) {
    console.warn('[seasons] syncPlayerRanking : aucune saison active');
    return;
  }
  if (season.id !== seasonId) {
    console.warn(`[seasons] syncPlayerRanking : décalage de saison client=${seasonId} serveur=${season.id}`);
    return;
  }
  // Aucun score hors de la période de la saison (avant start_at ou après end_at) — #16
  if (!isWithinSeason(season, nowMs)) {
    console.warn(`[seasons] syncPlayerRanking : saison ${season.id} hors période (${season.start_at} → ${season.end_at}), score ignoré`);
    return;
  }

  const user       = getUserById(userId);
  const userLeague = getUserLeague(userId);
  const leagueId   = userLeague ? userLeague.id : null;
  const config     = getAdminConfig();

  // ── Réponses anti-bot (#25 lot C) : défi en attente ou suspension en mode Appliqué →
  // les clics manuels de cette fenêtre ne créditent ni la profondeur ni les blocs classés ──
  const tel = antibot.normalizeTelemetry(telemetry);
  let pre = null;
  try {
    pre = antibotResponses.beforeSave(userId, season.id, { claimedClicks: _toCount(manualClicks), claimedBlocks: _toCount(manualBlocks),
      telemetry: tel, config, nowMs, ip });
    if (pre.rebase) _consumeManualCounters(userId, season.id, pre.rebase.clicks, pre.rebase.blocks, pre.rebase.sinceMs ?? null);
  } catch (err) { console.error('[antibot] réponses (avant)', err.message); }

  // ── Profondeur : validée côté serveur à chaque sauvegarde (ticket #9, budget #25) ─
  const { acceptedDepth, reportedDepth, budgetDepth, exactDepth, signals } = validateDepth(userId, season.id, seasonStats, config, user?.username, nowMs, save);
  if (pre?.signals?.length) signals.push(...pre.signals);

  // ── Observation anti-bot (#25, lot A) : indices et preuves, aucune réponse appliquée ──
  const forged = antibot.forgedCounters(seasonStats);
  if (forged.length) signals.push({ type: 'forged_counters', details: { fields: forged } });
  signals.push(...antibot.telemetrySignals(tel));
  // Signatures d'extensions d'autoclic (#92) : OFF par défaut, journal court ; vérification seulement
  // si le réglage le demande et que l'indicateur d'autoclic est présent pendant les coups
  let ext = null;
  if (tel?.e) {
    try { ext = extensionSignatures.record(userId, tel.e, { config, source: 'save', seasonId: season.id, nowMs, ip }).challenge; }
    catch (err) { console.error('[antibot] signatures d\'extensions', err.message); }
  }
  let acAction = null;

  // ── Blocs auto (jamais comptés dans le classement) ────────────────────────
  if ((autoBlocks ?? 0) > 0) {
    recordAutoBreaks(userId, season.id, autoBlocks);
  }

  // Gel strict pendant un défi / une suspension (#25, recette du 08/11) : blocs validés relevés
  // avant ce traitement, jamais dépassés après (garde-fou en plus des compteurs consommés)
  const validatedOf = e => (e ? Math.min(e.effective_manual_blocks ?? e.manual_blocks ?? 0, e.manual_blocks ?? 0) : 0);
  const heldBefore = pre?.hold ? validatedOf(getPlayerSeasonEntry(season.id, userId)) : null;

  // ── Blocs manuels + validation anti-autoclicker ───────────────────────────
  if (manualBlocks >= 1) {
    // Enregistre les stats brutes (audit) — marque le joueur actif
    recordManualBreaks(userId, season, {
      maxDepth:         acceptedDepth,
      reportedMaxDepth: reportedDepth,
      manualBlocks,
      manualClicks:    manualClicks    ?? 0,
      suspiciousScore: suspiciousScore ?? 0,
      leagueId,
    });

    // Calcule les blocs effectifs validés côté serveur
    const ac = processAntiCheat(userId, season.id, seasonStats, config, user?.username, nowMs);
    const { effectiveManualBlocks } = ac;
    acAction = ac.action;
    if (acAction === 'rejected') signals.push({ type: 'blocks_gt_clicks', details: ac.details });
    else if (acAction === 'flagged') signals.push({ type: 'cps_flagged', details: ac.details });
    else if (acAction === 'reduced') signals.push({ type: 'cps_reduced', details: ac.details });

    // Met à jour le compteur effectif (utilisé pour le classement et les promotions).
    // Chaque bloc manuel fait descendre d'un mètre : blocs manuels ≤ profondeur retenue − 1.
    updateEffectiveBlocks(season.id, userId, Math.min(effectiveManualBlocks, Math.max(0, acceptedDepth - 1)));
  }

  if (pre?.hold) {
    try {
      const after = validatedOf(getPlayerSeasonEntry(season.id, userId));
      const keep = antibotResponses.recordHoldSave(userId, season.id, pre.held, { before: heldBefore, after, nowMs, ip });
      if (keep < after) updateEffectiveBlocks(season.id, userId, keep);
    } catch (err) { console.error('[antibot] gel du classement', err.message); }
  }

  if (signals.length) {
    try { antibot.recordSignals(userId, season.id, signals, { config, ip, nowMs }); }
    catch (err) { console.error('[antibot] score de risque', err.message); }
  }

  // Fiche joueur admin (#25) : une ligne agrégée par sauvegarde contrôlée, sans effet sur le jeu
  if (antibot.getAntibotMode(config) !== 'off') {
    try {
      antibot.recordSaveSample(userId, season.id, {
        reportedDepth, acceptedDepth, budgetDepth, exactDepth, seasonStats, acAction, telemetry: tel,
        blocksDestroyed: save?.stats?.blocksDestroyed, autodigLevel: save?.upgrades?.autodig,
      }, nowMs);
    } catch (err) { console.error('[antibot] échantillon', err.message); }
  }

  // Lot C : défi éventuel d'après les mesures et le score à jour (Observation : simulé, rien d'affiché)
  try { return antibotResponses.afterSave(userId, season.id, { config, nowMs, ip, fast: pre?.fast ?? null, ext }); }
  catch (err) { console.error('[antibot] réponses (après)', err.message); return null; }
}

const PAGE_SIZE = 50;

/**
 * « Blocs manuels » affichés partout (carte du joueur, classement global et de ligue) :
 * les blocs validés côté serveur, jamais plus que les blocs déclarés. Une seule définition
 * pour que toutes les vues d'une même saison affichent la même valeur (recette #9).
 */
function _validatedBlocks(r) {
  const raw = r.manual_blocks ?? 0;
  return Math.min(r.effective_manual_blocks ?? raw, raw);
}

/**
 * Formate une ligne brute de season_rankings en objet API normalisé.
 * `admin` : ajoute les valeurs déclarées par le client (audit), absentes de l'API publique.
 */
function _formatRow(r, leagueMap, admin = false) {
  const league = r.league_id ? (leagueMap[r.league_id] ?? null) : null;
  const audit  = admin ? { reportedMaxDepth: r.reported_max_depth ?? null, manualClicks: r.manual_clicks ?? null } : {};
  return {
    ...audit,
    rank:                 r.rank ?? r.rank_in_league ?? null,
    userId:               r.user_id,
    username:             r.username,
    leagueId:             r.league_id ?? null,
    league:               league ? { id: league.id, name: league.name, icon: league.icon } : null,
    maxDepth:             r.max_depth,
    manualBlocks:         _validatedBlocks(r),      // classement basé sur l'effectif
    manualBlocksBroken:   r.manual_blocks,          // total brut revendiqué par le client
    effectiveBlocks:      r.effective_manual_blocks, // validé côté serveur
    autoBlocksBroken:     r.auto_blocks,             // informatif uniquement
  };
}

/**
 * Blocs manuels déclarés mais refusés par la validation (#118), pour le joueur lui-même. Seulement ce qui est décidé :
 * une fenêtre en attente (< 3 s) n'est pas comptée, ni le bloc dont la fraction reportée reste à créditer.
 */
function _notValidatedBlocks(userId, entry) {
  const c = getClickTracking(userId);
  if (!c || c.season_id !== entry.season_id) return 0;
  const decided = c.last_blocks - c.accepted_blocks - (c.accept_rest > 0 ? 1 : 0);
  return Math.max(0, Math.min(decided, entry.manual_blocks - _validatedBlocks(entry)));
}

/**
 * Construit la réponse pour GET /api/seasons/current.
 * Inclut le rang global ET le rang intraligue du joueur connecté.
 */
function buildCurrentSeasonResponse(userId = null) {
  const season = checkAndRotateSeason();
  // Thème, collection publiée, annonce J-1 et historique (#48) : une panne n'empêche pas la réponse
  let themed = { theme: null, collection: null, next: null, history: [] };
  try { seasonThemes.sync(); themed = seasonThemes.publicView(season); }
  catch (err) { console.error('[seasons] thèmes de saison', err.message); }
  const config = getAdminConfig();
  const leagues = getAllLeagues();
  const leagueMap = Object.fromEntries(leagues.map(l => [l.id, l]));

  let playerInfo = null;
  if (userId) {
    const entry = getPlayerSeasonEntry(season.id, userId);
    if (entry && entry.is_active) {
      // Rang global (tous joueurs actifs confondus)
      const globalRankRow = getPlayerSeasonRank(season.id, userId);
      const rankGlobal    = globalRankRow ? globalRankRow.rank_global : null;

      // Rang intraligue (parmi les joueurs de la même ligue)
      const leagueId   = entry.league_id;
      const rankLeague = leagueId ? getPlayerLeagueRank(season.id, userId, leagueId) : null;
      const league     = leagueId ? (leagueMap[leagueId] ?? null) : (rankGlobal ? getLeagueForRank(rankGlobal) : null);

      playerInfo = {
        maxDepth:      entry.max_depth,
        manualBlocks:  _validatedBlocks(entry),   // même valeur que la ligne du classement
        manualBlocksBroken: entry.manual_blocks,  // total brut revendiqué par le client
        notValidated:  _notValidatedBlocks(userId, entry),   // #118 : son propre compte seulement
        autoBlocks:    entry.auto_blocks,
        isActive:      true,
        rankGlobal,
        rankInLeague:  rankLeague,
        rank:          rankLeague ?? rankGlobal, // rétrocompat — préférer rankInLeague
        league:        league ? { id: league.id, name: league.name, icon: league.icon, level: league.level } : null,
      };
    }
  }

  return {
    season: {
      id:      season.id,
      name:    season.name,
      startAt: season.start_at,
      endAt:   season.end_at,
      status:  season.status,
      theme:   themed.theme,
      collection: themed.collection,
    },
    next:    themed.next,
    history: themed.history,
    config: {
      gemsCap:              parseInt(config.gems_cap          ?? '100',  10),
      cpsLimit:             parseInt(config.max_effective_cps ?? config.cps_limit ?? '8', 10),
      manualBlockRule:      manualBlockRule(config),   // #118 : règle des blocs mixtes (main + Auto-Dig)
      palmares:             _palmaresOpen(userId),     // #250 : vue Palmarès à côté de la saison officielle
      leagueMode:           leagueMode(config),        // #152 : 'single' = ligue unique, promotions suspendues
      hitRate:              antibot.getHitLimits(config).rate,
      hitBurst:             antibot.getHitLimits(config).burst,
      // #91 : le jeu envoie sa sauvegarde dès N coups au même pixel (vérification en secondes)
      samePixelClicks:      autoclickDetector.getSettings(config).ab_fast_mode === 'on' ? autoclickDetector.getSettings(config).ab_same_pixel_clicks : null,
      // #92 : signatures d'extensions activées pour CE joueur (vide par défaut : le jeu ne vérifie rien)
      extSignatures:        userId ? extensionSignatures.forUser(userId, config) : [],
      antiAutoclickEnabled: (config.anti_autoclick_enabled ?? 'true') === 'true',
      miningCurve:          miningRules.versionOf(season, config),   // #266 : courbe des PV de cette saison
      materialYields:       miningRules.yieldsOf(season, config),    // #288 : matériaux par bloc selon la profondeur, null = règle de #266
      economy:              getEconomy(config),
      // #95 : grande fenêtre « Sauvegardez votre progression » des invités (seuil et espacement en blocs)
      guestReminder:        guestTransfer.reminderSettings(config),
      // #96 : invitation « Installer Dig » sur smartphone (seuil en blocs, délai après « Plus tard »)
      installPrompt:        installPrompt.settings(config),
    },
    player: playerInfo,
  };
}

/**
 * Classement global paginé d'une saison (ancienne route).
 * Rétrocompat — la réponse `{ leaderboard }` est conservée.
 */
function buildLeaderboard(seasonId, page = 1) {
  const offset  = (page - 1) * PAGE_SIZE;
  const rows    = getSeasonLeaderboard(seasonId, PAGE_SIZE, offset);
  const total   = countSeasonActivePlayers(seasonId);
  const leagues = getAllLeagues();
  const leagueMap = Object.fromEntries(leagues.map(l => [l.id, l]));

  return rows.map(r => _formatRow(r, leagueMap));
}

/** Pseudo distinctif des pionniers de l'Early Access (#119) : `pioneer: true`, aucun score ni rang modifié. */
/** Palmarès par activité (#250) ouvert à ce visiteur ? Affichage seulement. */
function _palmaresOpen(userId) { try { return require('./palmares').open(userId); } catch (_) { return false; } }

function _markPioneers(list) {
  try { return require('./earlyAccess').markRows(list); } catch (_) { return list; }
}

/**
 * Classement global paginé — réponse enrichie avec totaux et pagination.
 */
function buildGlobalLeaderboard(seasonId, page = 1, { admin = false } = {}) {
  const offset  = (page - 1) * PAGE_SIZE;
  // Admin : aussi les participants sans bloc manuel validé (rang null), pour l'outil de correction
  const rows    = getSeasonLeaderboard(seasonId, PAGE_SIZE, offset, { includeUnranked: admin });
  const total   = countSeasonActivePlayers(seasonId, { includeUnranked: admin });
  const leagues = getAllLeagues();
  const leagueMap = Object.fromEntries(leagues.map(l => [l.id, l]));

  return {
    page,
    pageSize:   PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    leaderboard: _markPioneers(rows.map(r => _formatRow(r, leagueMap, admin))),
  };
}

/**
 * Classement intraligue paginé.
 * Règles strictes :
 *  1. Uniquement les joueurs classés (db RANKED_WHERE : au moins un bloc manuel validé).
 *  2. Tri : db RANK_ORDER — blocs manuels validés ↓, premier arrivé à ce total, identifiant (#73).
 *  3. Ni la profondeur ni auto_blocks ne participent au tri.
 *
 * @param {number} seasonId
 * @param {number} leagueId
 * @param {number} [page=1]
 */
function buildLeagueLeaderboard(seasonId, leagueId, page = 1) {
  const offset  = (page - 1) * PAGE_SIZE;
  const rows    = getLeagueLeaderboard(seasonId, leagueId, PAGE_SIZE, offset);
  const total   = countLeaguePlayers(seasonId, leagueId);
  const leagues = getAllLeagues();
  const leagueMap = Object.fromEntries(leagues.map(l => [l.id, l]));

  return {
    page,
    pageSize:   PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    leaderboard: _markPioneers(rows.map(r => ({
      rank:               r.rank_in_league,
      userId:             r.user_id,
      username:           r.username,
      leagueId:           r.league_id ?? null,
      league:             leagueMap[r.league_id] ? {
        id:   leagueMap[r.league_id].id,
        name: leagueMap[r.league_id].name,
        icon: leagueMap[r.league_id].icon,
      } : null,
      maxDepth:           r.max_depth,
      manualBlocks:       _validatedBlocks(r),
      manualBlocksBroken: r.manual_blocks,
      autoBlocksBroken:   r.auto_blocks,  // informatif uniquement
    }))),
  };
}

/**
 * Classement de la saison active, global ou filtré par ligue.
 * Sans leagueId → global enrichi. Avec leagueId → intraligue.
 *
 * @param {number|null} leagueId
 * @param {number}      page
 */
function buildActiveSeasonLeaderboard(leagueId = null, page = 1) {
  const season = getActiveSeason();
  if (!season) return null;

  const base = { season: { id: season.id, name: season.name, status: season.status } };

  if (leagueId) {
    return { ...base, ...buildLeagueLeaderboard(season.id, leagueId, page) };
  }
  return { ...base, ...buildGlobalLeaderboard(season.id, page) };
}

module.exports = {
  checkAndRotateSeason,
  leagueSettings,
  getPromotionPause,
  PROMOTION_PAUSES,
  validateLeagueConfigValue,
  leagueMode,
  regroupToBaseLeague,
  LEAGUE_MODES,
  manualBlockRule,
  validateManualBlockRule,
  MANUAL_BLOCK_RULES,
  planNextSeason,
  isWithinSeason,
  startSeasonScheduler,
  stopSeasonScheduler,
  closeActiveSeason,
  syncPlayerRanking,
  processAntiCheat,
  validateDepth,
  getOrCreateSeasonStats,
  recordManualBreaks,
  recordAutoBreaks,
  buildCurrentSeasonResponse,
  buildLeaderboard,           // rétrocompat
  buildGlobalLeaderboard,
  buildLeagueLeaderboard,
  buildActiveSeasonLeaderboard,
};
