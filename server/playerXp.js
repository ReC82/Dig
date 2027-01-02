'use strict';
/**
 * playerXp.js — Niveau permanent du JOUEUR et premières compétences (#160, GO du propriétaire du 02/01/2027).
 *
 *   - RIEN À VOIR avec l'XP des Diglings (training.js), les points de saison, les pièces ni le classement : aucune conversion, aucun reset de saison.
 *   - XP PAR PREUVE : ce module ne reçoit aucun gain du navigateur et aucun autre module n'a à l'appeler. `sync` relit les preuves que le serveur tient déjà :
 *       · blocs manuels VALIDÉS de chaque saison (classement #73 : ni Auto-Dig, magie, bombe, essai, ni bloc refusé). `player_xp_blocks` retient le plus haut compte déjà payé
 *         par saison : un compte qui baisse puis remonte n'est jamais payé deux fois ;
 *       · premières fois (`FACTS`) : une clé par fait, payée une fois (`player_xp_facts`), jamais les répétitions.
 *     Le passé se calcule donc avec le même barème et le même code que la suite, à la première lecture. Drapeau OFF : rien n'est payé, tout est rattrapé à la réouverture.
 *   - PASSÉ NON REPRIS : saisons commencées avant la validation des blocs par le serveur (`SINCE`, #9).
 *   - NIVEAU ACQUIS : enregistré, il ne baisse jamais, même si la courbe change au panel. 1 niveau = `pointsPerLevel` point, crédité une fois.
 *   - COMPÉTENCES (`SKILLS`) : le rang r coûte r points, l'un après l'autre. `effectOf` est le seul accès des autres modules ; il rend 0 tant que la compétence ne doit pas agir.
 *       · endurance (Minage) : capacité de la réserve de pioche, jamais une recharge. Agit, et s'apprend, seulement dans une saison commencée à partir de `enduranceFrom` ;
 *       · main_experte (Artisanat) : durée des NOUVELLES commandes de planches et de pièces mécaniques, seulement ;
 *       · canalisation (Magie) : réserve de mana de qui a déjà la magie (#263) et son sort. N'ouvre aucun accès, ne change ni coût ni puissance.
 *   - RETOUR ARRIÈRE : panel (compétence en pause, points rendus) ou drapeau `player_xp` OFF : effets coupés, XP, niveaux, points et rangs conservés.
 *   - AJOUTER une compétence = une entrée dans SKILLS et DEFAULTS.skills, ses textes et son image (public/js/playerSkills.js), et `effectOf` là où elle agit. Une source = une entrée dans FACTS.
 *   - NIVEAU POUR LES AUTRES MODULES (#300) : `levelOf(userId)`, toujours ≥ 1.
 */
const db       = require('./db');
const previews = require('./previews');
const { PlayerLevel } = require('../public/js/playerLevel');

const conn = () => db.getDb();
const KEY = 'player_xp';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Premières saisons dont les blocs manuels sont validés par le serveur (#9). */
const SINCE = '2026-10-30 15:45:00';
const FACTS_EVERY_MS = 30_000;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); _factsAt.clear(); };

class SkillError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

const SKILLS = [
  { id: 'endurance',    branch: 'mining', unit: 'pct' },
  { id: 'main_experte', branch: 'craft',  unit: 'pct' },
  { id: 'canalisation', branch: 'magic',  unit: 'mana' },
];
const BY_ID = new Map(SKILLS.map(s => [s.id, s]));

/** Barème de départ (tools/balance/player-xp-160-sim.js), réglable au panel. `xp` : par bloc, puis par première fois. */
const DEFAULTS = {
  base: 50, step: 25, pointsPerLevel: 1,
  xp: { blocks: 1, species: 10, place: 10, collection: 10, build: 10, recipe: 5, challenge: 5 },
  enduranceFrom: '2027-01-04',
  skills: { endurance: { enabled: true, perRank: 1, maxRank: 5 }, main_experte: { enabled: true, perRank: 2, maxRank: 5 }, canalisation: { enabled: true, perRank: 1, maxRank: 5 } },
};
const LIMITS = { base: [10, 10_000], step: [0, 10_000], pointsPerLevel: [1, 10], xp: [0, 1000], maxRank: [1, 10], perRank: { endurance: [1, 5], main_experte: [1, 5], canalisation: [1, 5] } };

/**
 * Premières fois : `rows(userId)` → [{ k }], k = clé stable du fait. Progression réelle seulement (ni bac à sable, ni essai), travail terminé. Défis : niveaux fixes, jamais le défi du jour.
 * Les tables lues sont effacées avec la partie du compte de recette (#270) : rien n'y est relu après sa remise à zéro.
 */
const FACTS = {
  species: ["SELECT DISTINCT c.species_id k FROM creatures c JOIN creature_eggs e ON e.uuid = c.egg_uuid WHERE c.scope = 'real' AND c.synthetic = 0 AND c.test = 0 AND c.original_owner_id = ? AND e.channel NOT IN ('admin', 'vip')"],
  place: ["SELECT DISTINCT place_id k FROM adventure_places WHERE scope = 'real' AND user_id = ?"],
  collection: ['SELECT series_id k FROM weekly_trophies WHERE user_id = ?'],
  // Bâtiments qui servent à quelque chose ; une décoration n'est pas un chantier
  build: ["SELECT DISTINCT json_extract(o.payload, '$.type') k FROM village_ops o JOIN village_catalog c ON c.id = json_extract(o.payload, '$.type') AND c.kind <> 'decoration' WHERE o.scope = 'real' AND o.kind = 'build' AND o.user_id = ?"],
  recipe: [
    "SELECT DISTINCT output k FROM village_smelts WHERE scope = 'real' AND made > 0 AND (claimed_ms IS NOT NULL OR collected_ms IS NOT NULL) AND user_id = ?",
    "SELECT DISTINCT item k FROM chest_key_crafts WHERE scope = 'real' AND collected_ms IS NOT NULL AND user_id = ?",
    'SELECT DISTINCT item k FROM sawmill_crafts WHERE collected_ms IS NOT NULL AND user_id = ?',
    'SELECT DISTINCT item k FROM mechanics_crafts WHERE collected_ms IS NOT NULL AND user_id = ?',
    'SELECT DISTINCT item k FROM leather_crafts WHERE collected_ms IS NOT NULL AND user_id = ?',
    'SELECT DISTINCT item k FROM potion_crafts WHERE collected_ms IS NOT NULL AND user_id = ?',
    'SELECT DISTINCT remedy k FROM pharmacy_batches WHERE collected_ms IS NOT NULL AND user_id = ?',
    "SELECT DISTINCT 'engrais:' || recipe k FROM compost_batches WHERE collected_ms IS NOT NULL AND user_id = ?",
    "SELECT DISTINCT 'incantation:' || material k FROM village_incantations WHERE scope = 'real' AND collected_ms IS NOT NULL AND user_id = ?",
    "SELECT DISTINCT item k FROM alchemy_ledger WHERE scope = 'real' AND kind = 'craft' AND user_id = ?",
    "SELECT 'charbon' k FROM charcoal_batches WHERE collected_ms IS NOT NULL AND user_id = ? LIMIT 1",
    "SELECT 'mana' k FROM mana_batches WHERE collected_ms IS NOT NULL AND user_id = ? LIMIT 1",
  ],
  challenge: [
    "SELECT 'tour:' || slot k FROM tower_clears WHERE slot GLOB 'e[0-9]*' AND user_id = ?",
    "SELECT 'filons:' || slot k FROM filon_solves WHERE slot GLOB 'n[0-9]*' AND user_id = ?",
    "SELECT 'galeries:' || slot k FROM gallery_solves WHERE slot GLOB 'n[0-9]*' AND user_id = ?",
    "SELECT 'survie:' || wave k FROM survival_firsts WHERE user_id = ?",
    "SELECT DISTINCT 'grotte:' || cave_id || ':' || stage_id k FROM wild_cave_battles WHERE scope = 'real' AND status = 'won' AND user_id = ?",
  ],
};
const SOURCES = ['blocks', ...Object.keys(FACTS)];

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS player_xp (
      user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp         INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
      level      INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
      points     INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
      created_ms INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS player_xp_blocks (
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      season_id INTEGER NOT NULL,
      paid      INTEGER NOT NULL CHECK (paid >= 0),
      PRIMARY KEY (user_id, season_id)
    );
    CREATE TABLE IF NOT EXISTS player_xp_facts (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source  TEXT    NOT NULL,
      fact    TEXT    NOT NULL,
      xp      INTEGER NOT NULL CHECK (xp >= 0),
      at_ms   INTEGER NOT NULL,
      PRIMARY KEY (user_id, source, fact)
    );
    -- Historique affiché, regroupé par jour (UTC) et par source ; jour '' = crédit du passé
    CREATE TABLE IF NOT EXISTS player_xp_days (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day     TEXT    NOT NULL,
      source  TEXT    NOT NULL,
      n       INTEGER NOT NULL,
      xp      INTEGER NOT NULL,
      PRIMARY KEY (user_id, day, source)
    );
    CREATE TABLE IF NOT EXISTS player_skills (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      skill   TEXT    NOT NULL,
      rank    INTEGER NOT NULL CHECK (rank >= 0),
      spent   INTEGER NOT NULL CHECK (spent >= 0),
      PRIMARY KEY (user_id, skill)
    );
    -- Tout mouvement de points : niveau(x) gagné(s), rang appris, points rendus
    CREATE TABLE IF NOT EXISTS player_skill_log (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind         TEXT    NOT NULL CHECK (kind IN ('level', 'learn', 'refund')),
      skill        TEXT,
      value        INTEGER NOT NULL,
      delta        INTEGER NOT NULL,
      points_after INTEGER NOT NULL CHECK (points_after >= 0),
      request_id   TEXT,
      at_ms        INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_player_skill_log_req ON player_skill_log (user_id, request_id) WHERE request_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_player_skill_log_user ON player_skill_log (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_player_skill_log_no_update BEFORE UPDATE ON player_skill_log
      BEGIN SELECT RAISE(ABORT, 'player_skill_log est en ajout seul (#160)'); END;
    CREATE TABLE IF NOT EXISTS player_xp_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS player_xp_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at_ms INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, details TEXT NOT NULL);
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function open(userId) { try { return Number.isSafeInteger(userId) && previews.access(KEY, userId).allowed === true; } catch (_) { return false; } }
const _must = userId => { if (!open(userId)) throw new SkillError(404, 'Fonctionnalité indisponible.', 'preview_off'); };

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM player_xp_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {});
  return { ...DEFAULTS, ...d, xp: { ...DEFAULTS.xp, ...(d.xp ?? {}) }, skills: Object.fromEntries(SKILLS.map(({ id }) => [id, { ...DEFAULTS.skills[id], ...(d.skills?.[id] ?? {}) }])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const _audit = (action, details, actor) => conn().prepare('INSERT INTO player_xp_audit (at_ms, actor, action, details) VALUES (?, ?, ?, ?)').run(_now(), actor, action, JSON.stringify(details));

const _season = () => { try { return db.getActiveSeason() ?? null; } catch (_) { return null; } };
/** Cette saison commence-t-elle à partir de la date choisie ? Même principe que la courbe de minage (#266) : jamais d'effet en cours de saison. */
const _enduranceIn = (s, season) => !!season && String(season.start_at).slice(0, 10) >= s.enduranceFrom;

/** Tout ou rien, nouvelle version, journalisé. Un changement ne reprend ni XP, ni niveau, ni point déjà acquis. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = m => { throw new SkillError(400, m, 'bad_setting'); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const before = settings(), pick = s => ({ base: s.base, step: s.step, pointsPerLevel: s.pointsPerLevel, xp: s.xp, enduranceFrom: s.enduranceFrom, skills: s.skills }), next = structuredClone(pick(before));
  const int = (v, [lo, hi], label) => { if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${label} : entier entre ${lo} et ${hi}.`); return v; };
  for (const k of ['base', 'step', 'pointsPerLevel']) if (input[k] !== undefined) next[k] = int(input[k], LIMITS[k], k);
  for (const [k, v] of Object.entries(input.xp ?? {})) { if (!Object.hasOwn(next.xp, k)) bad(`Source inconnue : ${String(k).slice(0, 40)}.`); next.xp[k] = int(v, LIMITS.xp, `XP ${k}`); }
  if (input.enduranceFrom !== undefined) {
    const v = String(input.enduranceFrom), ms = Date.parse(`${v}T00:00:00Z`);
    if (!DAY_RE.test(v) || !Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== v) bad('Début de l\'endurance : date AAAA-MM-JJ.');
    next.enduranceFrom = v;
  }
  for (const [id, x] of Object.entries(input.skills ?? {})) {
    if (!BY_ID.has(id)) bad(`Compétence inconnue : ${String(id).slice(0, 40)}.`);
    if (x?.enabled !== undefined) { if (typeof x.enabled !== 'boolean') bad('Ouverte = vrai ou faux.'); next.skills[id].enabled = x.enabled; }
    if (x?.perRank !== undefined) next.skills[id].perRank = int(x.perRank, LIMITS.perRank[id], `${id}, effet par rang`);
    if (x?.maxRank !== undefined) next.skills[id].maxRank = int(x.maxRank, LIMITS.maxRank, `${id}, rangs`);
  }
  const season = _season();
  if (_enduranceIn(before, season) !== _enduranceIn(next, season)) bad(`Début de l'endurance : ce réglage changerait la saison en cours (commencée le ${String(season.start_at).slice(0, 10)}). Pour l'arrêter tout de suite, mets la compétence en pause.`);
  const changes = Object.fromEntries(Object.keys(next).filter(k => JSON.stringify(next[k]) !== JSON.stringify(before[k])).map(k => [k, { from: before[k], to: next[k] }]));
  if (!Object.keys(changes).length) return { changed: false, changes };
  return db.runTransaction(() => {
    conn().prepare(`INSERT INTO player_xp_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    _audit('settings', changes, actor);
    return { changed: true, changes };
  });
}

// ── XP ───────────────────────────────────────────────────────────────────────────

const _row = userId => { try { return conn().prepare('SELECT * FROM player_xp WHERE user_id = ?').get(userId) ?? null; } catch (_) { return null; } };
const _factsAt = new Map();   // dernière relecture des premières fois, par joueur (les blocs, eux, à chaque sauvegarde)

function _facts(userId, source) {
  const out = new Set();
  for (const sql of FACTS[source]) {
    try { for (const r of conn().prepare(sql).all(userId)) if (r.k) out.add(String(r.k)); }
    catch (err) { if (!/no such (table|column)/.test(err.message)) throw err; }   // activité absente de cette base : aucune preuve
  }
  return out;
}

/**
 * Paie ce qui est prouvé et pas encore payé, dans une seule transaction. null = fermé pour ce compte.
 * Rend { xp, level, points, gained, levels } ; `levels` > 0 = niveau(x) gagné(s) à cet appel. `facts: false` : blocs seulement.
 */
function sync(userId, { facts = true } = {}) {
  if (!open(userId)) return null;
  return db.runTransaction(() => {
    const now = _now(), s = settings(), c = conn(), first = !_row(userId);
    if (first) { if (!db.getUserById(userId)) return null; c.prepare('INSERT INTO player_xp (user_id, created_ms) VALUES (?, ?)').run(userId, now); }
    const day = first ? '' : new Date(now).toISOString().slice(0, 10), got = {};
    const add = (source, n, xp) => { const g = got[source] ??= { n: 0, xp: 0 }; g.n += n; g.xp += xp; };
    for (const r of c.prepare(`SELECT r.season_id sid, MIN(r.effective_manual_blocks, r.manual_blocks) n, COALESCE(p.paid, 0) paid FROM season_rankings r JOIN seasons s ON s.id = r.season_id AND s.start_at >= ?
      LEFT JOIN player_xp_blocks p ON p.user_id = r.user_id AND p.season_id = r.season_id WHERE r.user_id = ?`).all(SINCE, userId)) {
      if (!(r.n > r.paid)) continue;
      c.prepare('INSERT INTO player_xp_blocks (user_id, season_id, paid) VALUES (?, ?, ?) ON CONFLICT(user_id, season_id) DO UPDATE SET paid = excluded.paid').run(userId, r.sid, r.n);
      add('blocks', r.n - r.paid, (r.n - r.paid) * s.xp.blocks);
    }
    if (facts || first) {
      const ins = c.prepare('INSERT OR IGNORE INTO player_xp_facts (user_id, source, fact, xp, at_ms) VALUES (?, ?, ?, ?, ?)');
      for (const source of Object.keys(FACTS)) for (const k of _facts(userId, source)) if (ins.run(userId, source, k, s.xp[source], now).changes) add(source, 1, s.xp[source]);
      _factsAt.set(userId, now);
    }
    let gained = 0;
    for (const [source, g] of Object.entries(got)) {
      gained += g.xp;
      c.prepare(`INSERT INTO player_xp_days (user_id, day, source, n, xp) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, day, source) DO UPDATE SET n = n + excluded.n, xp = xp + excluded.xp`).run(userId, day, source, g.n, g.xp);
    }
    const cur = _row(userId), xp = Math.min(Number.MAX_SAFE_INTEGER, cur.xp + gained), level = Math.max(cur.level, PlayerLevel.levelFor(xp, s)), levels = level - cur.level, delta = levels * s.pointsPerLevel;
    if (gained || levels) c.prepare('UPDATE player_xp SET xp = ?, level = ?, points = points + ? WHERE user_id = ?').run(xp, level, delta, userId);
    if (levels) _log(userId, 'level', null, level, delta, cur.points + delta, null, now);
    return { xp, level, points: cur.points + delta, gained, levels, first };
  });
}
const _log = (userId, kind, skill, value, delta, after, req, now) => conn().prepare('INSERT INTO player_skill_log (user_id, kind, skill, value, delta, points_after, request_id, at_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(userId, kind, skill, value, delta, after, req, now);

/** Après une sauvegarde acceptée : blocs validés tout de suite, premières fois au plus toutes les 30 s. Rend { level, points } seulement quand un niveau est gagné en jouant. */
function onSave(userId) {
  const r = sync(userId, { facts: _now() - (_factsAt.get(userId) ?? 0) >= FACTS_EVERY_MS });
  return r && r.levels > 0 && !r.first ? { level: r.level, levels: r.levels, points: r.points } : null;
}

/** Niveau réellement acquis, pour les autres modules (#300). 1 = jamais calculé, ou fonctionnalité fermée pour ce compte. */
const levelOf = userId => (open(userId) ? _row(userId)?.level ?? 1 : 1);

// ── Compétences ──────────────────────────────────────────────────────────────────

const _rank = (userId, id) => { try { return conn().prepare('SELECT rank FROM player_skills WHERE user_id = ? AND skill = ?').get(userId, id)?.rank ?? 0; } catch (_) { return 0; } };
/** Pourquoi cette compétence n'agit pas et ne s'apprend pas ; null = active. */
function lockOf(userId, id, s = settings()) {
  if (!s.skills[id].enabled) return 'paused';
  if (id === 'endurance' && !_enduranceIn(s, _season())) return 'season';
  if (id === 'canalisation') {
    const m = require('./magic');
    if (!m.open(userId)) return 'magic';
    if (!m.hasSpell(userId)) return 'spell';
  }
  return null;
}
/** Effet total en ce moment (% ou mana) ; 0 tant que la compétence ne doit pas agir. Ne lève jamais d'erreur. */
function effectOf(userId, id) {
  try {
    if (!open(userId)) return 0;
    const rank = _rank(userId, id); if (!rank) return 0;
    const s = settings(); if (lockOf(userId, id, s)) return 0;
    return Math.min(rank, s.skills[id].maxRank) * s.skills[id].perRank;
  } catch (err) { console.error(`[compétences] ${id}`, err.message); return 0; }
}

/** Durée d'une commande ordinaire avec la Main experte : part retirée une seule fois du total, jamais moins d'une minute (ni plus que la durée normale). */
const craftMs = (ms, pct) => PlayerLevel.craftMs(ms, pct);

/** Apprend le rang suivant. `rank` = rang que le joueur a vu sur le bouton : un double tap ou un autre appareil ne paie jamais deux rangs. */
function learn(userId, body = {}) {
  _must(userId);
  const id = String(body.skill ?? ''), req = String(body.requestId ?? ''), rank = body.rank;
  if (!BY_ID.has(id)) throw new SkillError(400, 'Compétence inconnue.', 'bad_skill');
  if (!REQ_RE.test(req)) throw new SkillError(400, 'Clé de requête invalide.', 'bad_request_id');
  if (!Number.isSafeInteger(rank) || rank < 1) throw new SkillError(400, 'Rang invalide.', 'bad_rank');
  sync(userId);
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT * FROM player_skill_log WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) { if (dup.skill !== id || dup.value !== rank) throw new SkillError(409, 'Clé de requête déjà utilisée.', 'request_reused'); return { duplicate: true, skill: id, rank }; }
    const s = settings(), lock = lockOf(userId, id, s), cur = _rank(userId, id), row = _row(userId), cost = PlayerLevel.rankCost(rank), now = _now();
    if (lock) throw new SkillError(409, 'Cette compétence est verrouillée pour le moment.', `locked_${lock}`);
    if (cur >= s.skills[id].maxRank) throw new SkillError(409, 'Rang maximal atteint.', 'max_rank');
    if (rank !== cur + 1) throw new SkillError(409, 'Ton rang vient de changer.', 'rank_changed');
    if (!row || row.points < cost) throw new SkillError(409, 'Pas assez de points.', 'no_points');
    conn().prepare('UPDATE player_xp SET points = points - ? WHERE user_id = ?').run(cost, userId);
    conn().prepare('INSERT INTO player_skills (user_id, skill, rank, spent) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, skill) DO UPDATE SET rank = excluded.rank, spent = spent + excluded.spent').run(userId, id, rank, cost);
    _log(userId, 'learn', id, rank, -cost, row.points - cost, req, now);
    db.logUserEvent(userId, 'skill_learned', { skill: id, rank, cost, pointsAfter: row.points - cost });
    return { duplicate: false, skill: id, rank };
  });
}

/** Panel, rééquilibrage : rend à chaque joueur les points dépensés dans UNE compétence et remet son rang à 0. */
function refund(id, { actor = 'admin' } = {}) {
  if (!BY_ID.has(id)) throw new SkillError(400, 'Compétence inconnue.', 'bad_skill');
  return db.runTransaction(() => {
    const rows = conn().prepare('SELECT * FROM player_skills WHERE skill = ? AND rank > 0').all(id), now = _now(); let points = 0;
    for (const r of rows) {
      conn().prepare('UPDATE player_xp SET points = points + ? WHERE user_id = ?').run(r.spent, r.user_id);
      conn().prepare('UPDATE player_skills SET rank = 0, spent = 0 WHERE user_id = ? AND skill = ?').run(r.user_id, id);
      _log(r.user_id, 'refund', id, 0, r.spent, _row(r.user_id).points, null, now); points += r.spent;
    }
    if (rows.length) _audit('refund', { skill: id, players: rows.length, points }, actor);
    return { players: rows.length, points };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Valeurs réelles du joueur sur lesquelles l'effet s'applique, sans la compétence ; null = inconnue. */
function _baseOf(userId, id) {
  try {
    if (id === 'endurance') return require('./pickaxeCharges').baseCapacityOf(userId);
    if (id === 'canalisation') return require('./magic').settings().capacity;
  } catch (_) { /* inconnue */ }
  return null;
}
function playerView(userId) {
  _must(userId);
  sync(userId);
  const s = settings(), p = _row(userId), bar = PlayerLevel.progress(p.xp, p.level, s);
  return { version: s.version, level: p.level, xp: p.xp, into: bar.into, need: bar.need, points: p.points, pointsPerLevel: s.pointsPerLevel, rates: s.xp,
    skills: SKILLS.map(k => { const x = s.skills[k.id], lock = lockOf(userId, k.id, s);
      return { id: k.id, branch: k.branch, unit: k.unit, rank: _rank(userId, k.id), maxRank: x.maxRank, perRank: x.perRank, lock, ...(lock === 'season' ? { from: s.enduranceFrom } : {}), ...(lock === 'magic' || lock === 'spell' ? {} : { base: _baseOf(userId, k.id) }) }; }),
    history: conn().prepare("SELECT day, source, n, xp FROM player_xp_days WHERE user_id = ? AND xp > 0 AND (day = '' OR day IN (SELECT DISTINCT day FROM player_xp_days WHERE user_id = ? AND day <> '' ORDER BY day DESC LIMIT 7)) ORDER BY day = '', day DESC, xp DESC").all(userId, userId) };
}

function adminView() {
  const c = conn(), one = sql => c.prepare(sql).get();
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, sources: SOURCES, enduranceActive: _enduranceIn(settings(), _season()),
    stats: one('SELECT COUNT(*) players, COALESCE(MAX(level), 0) top, COALESCE(ROUND(AVG(level), 1), 0) average, COALESCE(SUM(points), 0) points FROM player_xp'),
    skills: Object.fromEntries(SKILLS.map(k => [k.id, c.prepare('SELECT COUNT(*) players, COALESCE(SUM(spent), 0) points, COALESCE(MAX(rank), 0) top FROM player_skills WHERE skill = ? AND rank > 0').get(k.id)])),
    bySource: c.prepare('SELECT source, SUM(n) n, SUM(xp) xp FROM player_xp_days GROUP BY source ORDER BY xp DESC').all(),
    players: c.prepare('SELECT u.username, p.level, p.xp, p.points, (SELECT COALESCE(SUM(spent), 0) FROM player_skills k WHERE k.user_id = p.user_id) spent FROM player_xp p JOIN users u ON u.id = p.user_id ORDER BY p.xp DESC LIMIT 50').all(),
    // Contrôle : XP = somme de l'historique ; points gagnés − dépensés = solde
    broken: c.prepare(`SELECT p.user_id FROM player_xp p WHERE p.xp <> (SELECT COALESCE(SUM(xp), 0) FROM player_xp_days d WHERE d.user_id = p.user_id)
      OR p.points <> (SELECT COALESCE(SUM(delta), 0) FROM player_skill_log l WHERE l.user_id = p.user_id)`).all().map(r => r.user_id),
    audit: c.prepare('SELECT at_ms at, actor, action, details FROM player_xp_audit ORDER BY id DESC LIMIT 15').all() };
}

// ── Décision du propriétaire (une fois) et routes ───────────────────────────────

const OPENING = { id: 'issue160-player-xp-public-2027-01-02',
  note: 'GO explicite du propriétaire du 02/01/2027 (#160 : XP permanente du joueur et trois premières compétences, dans le vrai jeu après contrôles) + politique bêta #139. Endurance du mineur : seulement à partir de la saison du 04/01' };
/** Ouvre une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté), puis crédite le passé de tous les comptes. */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    return db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), fresh = s.mode === 'off' && s.updatedAt == null;
      if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const past = fresh ? c.prepare('SELECT id FROM users ORDER BY id').all().map(u => sync(u.id)).filter(Boolean) : [];
      const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})`, comptes: past.length, xp: past.reduce((a, r) => a + r.xp, 0) };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_player_xp', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
      console.log(`[niveau] Décision ${d.id} : ${JSON.stringify(done)}`);
      return { id: d.id, done };
    });
  } catch (err) {
    console.warn(`[niveau] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

function register(app, { limit, requireAdmin, actorOf }) {
  const route = (method, path, mw, fn) => app[method](path, ...mw, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.json(fn(req)); } catch (err) {
      if (err instanceof SkillError) { let v = null; if (err.status === 409 && !path.includes('/admin/')) { try { v = playerView(req.session.userId); } catch (_) { v = null; } } return res.status(err.status).json({ error: err.message, code: err.code, ...(v ? { skills: v } : {}) }); }
      console.error(`[${method.toUpperCase()} ${path}]`, err);
      return res.status(500).json({ error: 'Erreur serveur.' });
    }
  });
  const uid = req => { if (!req.session.userId) throw new SkillError(401, 'Non connecté.', 'no_session'); return req.session.userId; };
  route('get', '/api/me/skills', [limit.profile], req => playerView(uid(req)));
  route('post', '/api/me/skills/learn', [limit.profile], req => { const u = uid(req); return { ok: true, result: learn(u, req.body ?? {}), skills: playerView(u) }; });
  route('get', '/api/admin/player-xp', [requireAdmin], () => adminView());
  route('put', '/api/admin/player-xp', [requireAdmin], req => ({ ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), view: adminView() }));
  route('post', '/api/admin/player-xp/refund', [requireAdmin], req => {
    if (req.body?.confirm !== true) throw new SkillError(400, 'Confirmation requise.', 'confirm');
    return { ...refund(String(req.body?.skill ?? ''), { actor: actorOf(req) }), view: adminView() };
  });
}

module.exports = { KEY, SINCE, SKILLS, SOURCES, FACTS, DEFAULTS, LIMITS, OPENING, SkillError, init, isPublic, open, settings, updateSettings, sync, onSave, levelOf, lockOf, effectOf, craftMs, learn, refund, playerView, adminView, applyOpening, register, _setNow };
