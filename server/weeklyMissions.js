/**
 * server/weeklyMissions.js — Missions de la semaine : attribution, progression, paiement (#217, GO du propriétaire du 28/12/2026).
 *
 * Même moteur que les missions du jour (#68) : compteurs du SERVEUR et de la sauvegarde acceptée (missionsLive.readCounters /
 * bump), mêmes modes d'activation, catalogue versionné commun (section `weekly`, server/weeklyCatalog.js).
 *
 *   - PÉRIODE = saison officielle active : même bascule que le classement (lundi 00:00 UTC, donc 01:00 ou 02:00 à Bruxelles selon
 *     l'heure d'été). Indépendante des missions du jour, qui changent à minuit à Bruxelles.
 *   - ATTRIBUTION : au premier accès de la semaine, une seule fois (clé primaire joueur + saison). Missions, objectifs et récompenses
 *     sont figés ; publier un nouveau barème ne change que les semaines suivantes. La progression part de zéro à cet instant.
 *   - PRORATA : la semaine de mise en service et la semaine d'inscription d'un compte, objectifs réduits au temps restant.
 *   - PAIEMENT : une ligne par joueur, saison et mission (clé primaire, ajout seul), dans la même transaction que tous les crédits.
 *     Récompense finale = emplacement -1, versée avec la dernière mission. Un rejeu rend le premier résultat sans recréditer.
 *   - Une mission terminée mais pas réclamée reste réclamable pendant la semaine SUIVANTE (progression arrêtée à la bascule).
 *   - Classement, collections, ligues et œufs ne sont jamais lus ni modifiés ici.
 */
'use strict';

const db = require('./db');
const Wallet = require('./wallet');
const catalog = require('./missionCatalog');
const weekly = require('./weeklyCatalog');
const live = require('./missionsLive');
const { parseUtc } = require('./seasonCalendar');

const { MissionError } = live;
const conn = () => db.getDb();
const DAY_MS = 86_400_000, WEEK_MS = 7 * DAY_MS;
const FINAL = -1;
const LAUNCH_KEY = 'weekly_launch_season';
const _nat = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const _utcDay = ms => new Date(ms).toISOString().slice(0, 10);

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS weekly_mission_weeks (
      user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      season_id       INTEGER NOT NULL,
      start_ms        INTEGER NOT NULL,
      end_ms          INTEGER NOT NULL,
      catalog_version INTEGER NOT NULL,
      missions        TEXT    NOT NULL,
      completion      TEXT    NOT NULL,
      counters        TEXT    NOT NULL,
      days            TEXT    NOT NULL DEFAULT '{}',
      profile         TEXT    NOT NULL,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, season_id)
    );
    CREATE TRIGGER IF NOT EXISTS trg_weekly_mission_weeks_frozen BEFORE UPDATE OF user_id, season_id, start_ms, end_ms, catalog_version, missions, completion, profile ON weekly_mission_weeks
      BEGIN SELECT RAISE(ABORT, 'Semaine figée à l''attribution (#217)'); END;
    CREATE TABLE IF NOT EXISTS weekly_mission_claims (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      season_id  INTEGER NOT NULL,
      slot       INTEGER NOT NULL,
      mission_id TEXT    NOT NULL,
      target     INTEGER NOT NULL,
      progress   INTEGER NOT NULL,
      reward     TEXT    NOT NULL,
      claimed_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, season_id, slot)
    );
    CREATE TRIGGER IF NOT EXISTS trg_weekly_mission_claims_no_update BEFORE UPDATE ON weekly_mission_claims
      BEGIN SELECT RAISE(ABORT, 'weekly_mission_claims est en ajout seul (#217)'); END;
  `);
}

// ── Période, compteurs, profil ────────────────────────────────────────────────

/** Semaine officielle en cours : { seasonId, startMs, endMs } (fin exclue), ou null entre deux saisons. */
function period(nowMs = Date.now()) {
  const s = db.getActiveSeason();
  const start = parseUtc(s?.start_at)?.getTime(), end = parseUtc(s?.end_at)?.getTime();
  return start && end && nowMs >= start && nowMs < end + 1000 ? { seasonId: s.id, startMs: start, endMs: end + 1000 } : null;
}

/** Activités du village et des Diglings : cumuls lus dans les tables d'événements réels, jamais un essai gratuit. */
const ACTIVITY = {
  expeditions: ["SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ? AND test = 0 AND kind = 'expedition' AND status = 'claimed'"],
  harvests: ["SELECT COUNT(*) n FROM village_crops WHERE user_id = ? AND scope = 'real' AND ended = 'harvest'"],
  crafts: ["SELECT COUNT(*) n FROM village_smelts WHERE user_id = ? AND scope = 'real' AND claimed_ms IS NOT NULL",
    "SELECT COUNT(*) n FROM chest_key_crafts WHERE user_id = ? AND scope = 'real' AND collected_ms IS NOT NULL",
    'SELECT COUNT(*) n FROM leather_crafts WHERE user_id = ? AND collected_ms IS NOT NULL',
    'SELECT COUNT(*) n FROM potion_crafts WHERE user_id = ? AND collected_ms IS NOT NULL',
    'SELECT COUNT(*) n FROM compost_batches WHERE user_id = ? AND collected_ms IS NOT NULL',
    'SELECT COUNT(*) n FROM sawmill_crafts WHERE user_id = ? AND collected_ms IS NOT NULL AND boosts = 0',   // #295 : un lot accéléré en pièces n'avance pas la quête
    'SELECT COUNT(*) n FROM charcoal_batches WHERE user_id = ? AND collected_ms IS NOT NULL AND boosts = 0',   // #296 : un lot entier = une fabrication
    'SELECT COUNT(*) n FROM mechanics_crafts WHERE user_id = ? AND collected_ms IS NOT NULL',
    'SELECT COUNT(*) n FROM pharmacy_batches WHERE user_id = ? AND collected_ms IS NOT NULL',
    "SELECT COUNT(*) n FROM alchemy_ledger WHERE user_id = ? AND scope = 'real' AND kind = 'craft'"],
};
const _count = (sql, userId) => { try { return conn().prepare(sql).get(userId).n; } catch (_) { return 0; } };   // table absente : module non initialisé

function _counters(userId, data) {
  const all = live.readCounters(userId, data);
  const out = { break_manual: all.break_manual, open_chests: all.open_chests, mine_ores: all.mine_ores };
  for (const [k, list] of Object.entries(ACTIVITY)) out[k] = list.reduce((s, sql) => s + _count(sql, userId), 0);
  return out;
}

const _try = (fn, d = false) => { try { return fn(); } catch (_) { return d; } };

/** Ce que le joueur peut vraiment faire cette semaine : jamais une activité fermée, un bâtiment absent ni une graine qu'il n'a pas. */
function _facilities(userId) {
  return {
    expeditions: _try(() => {
      const ex = require('./creatureExplore');
      return ex.harvestOpen() && conn().prepare("SELECT uuid FROM creatures WHERE owner_id = ? AND scope = 'real'").all(userId).some(c => ex.isOrdinary(c.uuid));
    }),
    seeds: _try(() => {
      const crops = require('./crops');
      if (!crops.isPublic() || !crops.open(userId)) return 0;
      const stock = require('./monuments').stockOf('real', userId);
      return crops.SEEDS.reduce((s, id) => s + (stock[id] ?? 0), 0) + _count("SELECT COUNT(*) n FROM village_crops WHERE user_id = ? AND scope = 'real' AND ended_ms IS NULL", userId);
    }, 0),
    crafts: _try(() => require('./smelting').isPublic()
      && !!conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type IN ('forge', 'fonderie') AND state IS NULL LIMIT 1").get(userId)),
  };
}

function _profile(userId, data, nowMs) {
  const p = live.profileOf(userId, data, nowMs);
  const best = conn().prepare('SELECT MAX(max_depth) d FROM (SELECT max_depth FROM season_rankings WHERE user_id = ? ORDER BY season_id DESC LIMIT 4)').get(userId)?.d ?? 0;
  return { ...p, level: Math.max(p.depth, best), facilities: _facilities(userId) };
}

/** Récompense utilisable en vrai par ce joueur (fonction publique, objet actif) ? */
function _usable(userId, r) {
  if (r.kind === 'material') return _try(() => { const mo = require('./monuments'); return mo.scopeFor(userId) === 'real' && mo.resources().has(r.item); });
  if (r.kind === 'bomb') return _try(() => { const b = require('./bombs'); return b.access(userId)?.scope === 'real' && b.catalog().some(x => x.item === r.item && x.enabled); });
  if (r.kind === 'rune') return _try(() => { const ru = require('./runes'); return ru.access(userId)?.scope === 'real' && ru.priceTable()[r.item]?.enabled === true; });
  return true;
}

/** Part de la semaine restante (jours entamés comptés), pour la semaine de lancement et celle de l'inscription ; sinon 1. */
function _ratio(userId, per, nowMs) {
  const launch = Number(conn().prepare('SELECT value FROM mission_live_settings WHERE key = ?').get(LAUNCH_KEY)?.value);
  const created = Date.parse(`${String(db.getUserById(userId)?.created_at ?? '').replace(' ', 'T')}Z`);
  if (launch !== per.seasonId && !(created >= per.startMs)) return 1;
  return Math.min(1, Math.ceil((per.endMs - nowMs) / DAY_MS) / Math.max(1, Math.round((per.endMs - per.startMs) / DAY_MS)));
}

// ── Attribution et progression ────────────────────────────────────────────────

const _parse = r => (r ? { ...r, missions: JSON.parse(r.missions), completion: JSON.parse(r.completion), counters: JSON.parse(r.counters), days: JSON.parse(r.days), profile: JSON.parse(r.profile) } : null);
const _row = (userId, seasonId) => _parse(conn().prepare('SELECT * FROM weekly_mission_weeks WHERE user_id = ? AND season_id = ?').get(userId, seasonId));
/** Semaine précédente encore réclamable (terminée depuis moins de 7 jours). */
const _previous = (userId, seasonId, nowMs) => _parse(conn().prepare('SELECT * FROM weekly_mission_weeks WHERE user_id = ? AND season_id <> ? AND end_ms <= ? AND end_ms > ? ORDER BY end_ms DESC LIMIT 1')
  .get(userId, seasonId ?? 0, nowMs, nowMs - WEEK_MS));

function _ensure(userId, per, data, nowMs) {
  const existing = _row(userId, per.seasonId);
  if (existing || !data) return existing;
  const pub = catalog.getPublished(), w = pub.weekly;
  if (!w?.enabled) return null;
  const profile = _profile(userId, data, nowMs);
  const last = _parse(conn().prepare('SELECT * FROM weekly_mission_weeks WHERE user_id = ? AND end_ms <= ? ORDER BY end_ms DESC LIMIT 1').get(userId, per.startMs));
  const { missions } = weekly.plan(w, { week: per.seasonId, playerKey: String(userId), profile, previous: last?.missions.map(m => m.id) ?? [],
    ratio: _ratio(userId, per, nowMs), daysLeft: Math.ceil((per.endMs - nowMs) / DAY_MS), usable: r => _usable(userId, r) });
  if (!missions.length) return null;
  const counters = Object.fromEntries(Object.entries(_counters(userId, data)).map(([k, v]) => [k, { last: v, gained: 0 }]));
  conn().prepare(`INSERT OR IGNORE INTO weekly_mission_weeks (user_id, season_id, start_ms, end_ms, catalog_version, missions, completion, counters, profile) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(userId, per.seasonId, per.startMs, per.endMs, pub.version, JSON.stringify(missions), JSON.stringify(w.completion), JSON.stringify(counters), JSON.stringify(profile));
  return _row(userId, per.seasonId);
}

function _accumulate(userId, row, data, nowMs) {
  const { counters, changed } = live.bump(row.counters, _counters(userId, data));
  if (!changed) return row;
  const hand = counters.break_manual.gained - (row.counters.break_manual?.gained ?? 0), day = _utcDay(nowMs);
  const days = hand > 0 ? { ...row.days, [day]: (row.days[day] ?? 0) + hand } : row.days;
  conn().prepare("UPDATE weekly_mission_weeks SET counters = ?, days = ?, updated_at = datetime('now') WHERE user_id = ? AND season_id = ?")
    .run(JSON.stringify(counters), JSON.stringify(days), userId, row.season_id);
  return { ...row, counters, days };
}

/** Semaine en cours du joueur, attribuée si besoin et à jour (dans la transaction de l'appelant) ; null = aucune. */
function _current(userId, nowMs, data = live.readSave(userId).data) {
  const per = period(nowMs);
  if (!per || !data) return null;
  const row = _ensure(userId, per, data, nowMs);
  return row ? _accumulate(userId, row, data, nowMs) : null;
}

/** À chaque sauvegarde acceptée. Sans effet si les missions du serveur sont fermées à ce compte. */
function observeSave(userId, data, { nowMs = Date.now() } = {}) {
  if (!live.isLiveFor(userId, nowMs)) return null;
  return db.runTransaction(() => _current(userId, nowMs, data));
}

const _done = (row, m) => Math.min(m.target, m.type === 'active_days'
  ? Object.values(row.days).filter(n => n >= weekly.ACTIVE_DAY_BLOCKS).length : row.counters[m.type]?.gained ?? 0);
const _claims = (userId, seasonId) => new Map(conn().prepare('SELECT * FROM weekly_mission_claims WHERE user_id = ? AND season_id = ?').all(userId, seasonId)
  .map(c => [c.slot, { ...c, reward: JSON.parse(c.reward) }]));

// ── Paiement ──────────────────────────────────────────────────────────────────

/** Crédite une récompense dans la transaction de l'appelant. Rend vrai si la sauvegarde `data` a changé. */
function _deliver(userId, list, data, ref) {
  let touched = false;
  for (const r of list) {
    if (!_usable(userId, r)) throw new MissionError(409, 'Cette récompense est en pause : réessaie plus tard, elle reste acquise.', 'reward_paused');
    if (r.kind === 'material') require('./monuments').adjustStock('real', userId, r.item, r.qty, { kind: 'mission', ref });
    else if (r.kind === 'bomb') require('./bombs').grantFromChest(userId, r.item, r.qty, `${ref}:${r.item}`);
    else if (r.kind === 'rune') require('./runes').grantFromChest(userId, r.item, r.qty, `${ref}:${r.item}`);
    else {
      touched = true;
      if (r.kind === 'coins') Wallet.credit(data, r.qty);
      else if (r.kind === 'gems') data.gems = _nat(Number(data.gems)) + r.qty;
      else data.relicFragments = _nat(Number(data.relicFragments)) + r.qty;
    }
  }
  return touched;
}
const _sum = (list, kind) => list.filter(r => r.kind === kind).reduce((s, r) => s + r.qty, 0);

/**
 * Réclame une mission de la semaine en cours ou de la précédente. Tout dans UNE transaction.
 * @returns {{ replayed, seasonId, slot, reward, bonus, coins, coinsCents, gems, fragments, revision }}
 */
function claim(userId, { slot, seasonId, mayWrite = () => true, nowMs = Date.now() } = {}) {
  if (!live.isLiveFor(userId, nowMs)) throw new MissionError(409, 'Missions du serveur désactivées.', 'not_live');
  if (!Number.isInteger(slot) || slot < 0 || slot >= weekly.LIMITS.missions || !Number.isSafeInteger(seasonId)) throw new MissionError(400, 'Mission inconnue.', 'bad_slot');
  return db.runTransaction(() => {
    if (!mayWrite()) throw new MissionError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const { row: save, data } = live.readSave(userId);
    if (!save || !data) throw new MissionError(404, 'Sauvegarde introuvable.', 'no_save');
    const cur = _current(userId, nowMs, data);
    const row = cur?.season_id === seasonId ? cur : _previous(userId, cur?.season_id, nowMs);
    if (row?.season_id !== seasonId) throw new MissionError(409, 'Semaine terminée : les missions ont changé.', 'week_over');
    const m = row.missions.find(x => x.slot === slot);
    if (!m) throw new MissionError(400, 'Mission inconnue.', 'bad_slot');
    const claims = _claims(userId, seasonId);
    const out = (extra, revision) => ({ seasonId, slot, coins: Wallet.coinsOf(data), coinsCents: Wallet.read(data).cents, gems: _nat(Number(data.gems)), fragments: _nat(Number(data.relicFragments)), revision, ...extra });
    if (claims.has(slot)) return out({ replayed: true, reward: claims.get(slot).reward, bonus: [] }, save.version);
    const progress = _done(row, m);
    if (progress < m.target) throw new MissionError(409, 'Mission pas encore terminée.', 'not_done');

    const pay = conn().prepare('INSERT INTO weekly_mission_claims (user_id, season_id, slot, mission_id, target, progress, reward) VALUES (?, ?, ?, ?, ?, ?, ?)');
    pay.run(userId, seasonId, slot, m.id, m.target, progress, JSON.stringify(m.reward));
    let touched = _deliver(userId, m.reward, data, `week:${seasonId}:${slot}`), bonus = [];
    if (row.completion.length && row.missions.every(x => x.slot === slot || claims.has(x.slot))) {
      bonus = row.completion;
      pay.run(userId, seasonId, FINAL, 'completion', row.missions.length, row.missions.length, JSON.stringify(bonus));
      touched = _deliver(userId, bonus, data, `week:${seasonId}:final`) || touched;
    }
    const revision = touched ? db.upsertUserSave(userId, JSON.stringify(data)).version : save.version;
    db.logUserEvent(userId, 'weekly_mission_claim', { seasonId, slot, missionId: m.id, target: m.target, reward: m.reward, ...(bonus.length ? { bonus } : {}) });
    return out({ replayed: false, reward: m.reward, bonus, gemsGained: _sum([...m.reward, ...bonus], 'gems') }, revision);
  });
}

// ── Vues ──────────────────────────────────────────────────────────────────────

/** Nom et image de chaque objet gagné ; pièces, gemmes et fragments : libellés et pictogrammes du jeu. */
function describe(list) {
  return list.map(r => {
    if (r.kind === 'bomb') { const b = _try(() => require('./bombs').catalog().find(x => x.item === r.item), null); return { ...r, names: b?.names ?? null, icon: b?.icon ?? '💣', image: b?.image ?? null }; }
    if (r.kind === 'material' || r.kind === 'rune') {
      const x = _try(() => require('./monuments').resources().get(r.item), null);
      return { ...r, names: x?.names ?? null, icon: r.kind === 'rune' ? '🔮' : x?.icon ?? '📦', image: x?.image ?? null };
    }
    return r;
  });
}

function _missionsView(userId, row, { onlyReady = false } = {}) {
  const claims = _claims(userId, row.season_id);
  const defs = new Map((catalog.getVersion(row.catalog_version)?.weekly?.missions ?? []).map(d => [d.id, d]));
  const missions = row.missions.map(m => {
    const d = defs.get(m.id) ?? {}, c = claims.get(m.slot);
    return { slot: m.slot, id: m.id, type: m.type, target: m.target, progress: c ? m.target : _done(row, m), claimed: !!c,
      reward: describe(c?.reward ?? m.reward), icon: d.icon ?? '🎯', image: d.image ?? null, names: d.names ?? {}, descs: weekly.currentDescs(d.descs) };
  });
  return { seasonId: row.season_id, missions: onlyReady ? missions.filter(m => !m.claimed && m.progress >= m.target) : missions,
    completion: { reward: describe(row.completion), earned: claims.has(FINAL), claimed: missions.filter(m => m.claimed).length, total: missions.length } };
}

function playerView(userId, { nowMs = Date.now() } = {}) {
  if (!live.isLiveFor(userId, nowMs)) return { live: false };
  const row = db.runTransaction(() => _current(userId, nowMs));
  const prev = _previous(userId, row?.season_id ?? period(nowMs)?.seasonId, nowMs);
  const previous = prev ? _missionsView(userId, prev, { onlyReady: true }) : null;
  if (!row && !previous?.missions.length) return { live: false };
  const history = conn().prepare(`SELECT w.season_id seasonId, w.start_ms startMs, json_array_length(w.missions) total,
      (SELECT COUNT(*) FROM weekly_mission_claims c WHERE c.user_id = w.user_id AND c.season_id = w.season_id AND c.slot >= 0) claimed
      FROM weekly_mission_weeks w WHERE w.user_id = ? AND w.end_ms <= ? ORDER BY w.end_ms DESC LIMIT 6`).all(userId, nowMs);
  return { live: true, endsAt: row?.end_ms ?? null, ...(row ? _missionsView(userId, row) : { seasonId: null, missions: [], completion: null }),
    previous: previous?.missions.length ? previous : null, history };
}

/** Semaine d'un joueur pour le panel : lecture seule, aucune attribution. */
function inspect(userId, { nowMs = Date.now() } = {}) {
  const per = period(nowMs), row = per && _row(userId, per.seasonId);
  return row ? { catalogVersion: row.catalog_version, profile: row.profile, days: row.days, updatedAt: row.updated_at, ..._missionsView(userId, row) } : null;
}

/** Bilan des 8 dernières semaines (panel). */
function stats() {
  return conn().prepare(`SELECT w.season_id seasonId, s.name, COUNT(*) players, SUM(json_array_length(w.missions)) missions,
      (SELECT COUNT(*) FROM weekly_mission_claims c WHERE c.season_id = w.season_id AND c.slot >= 0) claimed,
      (SELECT COUNT(*) FROM weekly_mission_claims c WHERE c.season_id = w.season_id AND c.slot = ${FINAL}) completed
      FROM weekly_mission_weeks w LEFT JOIN seasons s ON s.id = w.season_id GROUP BY w.season_id ORDER BY w.season_id DESC LIMIT 8`).all();
}

// ── Décision du propriétaire (une fois) ───────────────────────────────────────

const OWNER_DECISIONS = [{ id: 'issue217-weekly-missions-public-2026-12-28',
  note: 'GO du propriétaire du 28/12/2026 (#217 : développement et bêta réelle après tests) : missions de la semaine ouvertes à tous les inscrits' }];

/** Publie le barème une seule fois, si les missions du serveur sont ouvertes à tous et si la section n'a jamais été touchée. */
function applyOwnerDecisions(list = OWNER_DECISIONS, { nowMs = Date.now() } = {}) {
  const out = [];
  for (const d of list) {
    try {
      db.runTransaction(() => {
        if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return;
        const pub = catalog.getPublished(), draft = catalog.getDraft();
        const untouched = !pub.weekly.enabled && !pub.weekly.missions.length && !draft?.weekly.missions.length;
        const apply = live.getMode() === 'on' && untouched;
        let version = pub.version;
        if (apply) {
          // Pictogrammes déjà créés pour les missions du jour, sinon illustrations du jeu
          const art = new Map([...pub.missions, ...(draft?.missions ?? [])].filter(m => m.image).map(m => [m.id, m.image]));
          const content = { ...weekly.PROPOSAL, missions: weekly.PROPOSAL.missions.map(m => ({ ...m, image: m.image ?? art.get(m.id) ?? null })) };
          version = catalog.publishWeekly(content, { note: d.note }).version;
          const per = period(nowMs);
          if (per) conn().prepare("INSERT INTO mission_live_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").run(LAUNCH_KEY, String(per.seasonId));
        }
        conn().prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?, ?, ?, ?, ?)')
          .run(d.id, 'mission_catalog.weekly', JSON.stringify({ version: pub.version, enabled: pub.weekly.enabled }), JSON.stringify({ version, enabled: apply || pub.weekly.enabled }), apply ? 'applied' : 'skipped');
        console.log(`[missions] Décision ${d.id} : ${apply ? `missions de la semaine publiées (v${version})` : 'inchangé'}`);
        out.push({ id: d.id, outcome: apply ? 'applied' : 'skipped', version });
      });
    } catch (err) {
      console.error(`[missions] Décision ${d.id} non appliquée :`, err.message, err.details ?? '');
      out.push({ id: d.id, outcome: 'error', error: err.message });
    }
  }
  return out;
}

module.exports = { FINAL, LAUNCH_KEY, OWNER_DECISIONS, init, applyOwnerDecisions, period, observeSave, playerView, claim, describe, inspect, stats };
