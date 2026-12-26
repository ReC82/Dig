'use strict';
/**
 * wildCave.js — Grottes sauvages PvE des Diglings (#184, demande du propriétaire du 25/12/2026).
 *
 *   - PARCOURS : une grotte = des étapes (wildCaveData.js), chacune un combat gagné contre un Digling de la colonie, puis le nid. Une
 *     étape gagnée l'est pour toujours : ni échec, ni absence, ni changement de créature ne la retire.
 *   - RYTHME : `winsPerDay` victoires au plus par jour de Bruxelles (horloge du serveur), toujours moins que le nombre d'étapes : la grotte
 *     ne se termine jamais en un jour. Aucun achat, potion ni VIP ne contourne cette limite. Une défaite ne la consomme pas.
 *   - COMBAT : wildCaveCombat.js, sans hasard, joué tour par tour par le serveur. Forces des deux camps FIGÉES au départ. Un seul combat à
 *     la fois ; il survit à une coupure ou à un changement d'appareil ; un tour rejoué (double clic, F5) ne compte qu'une fois.
 *   - CRÉATURE : éclose, reposée, pas en expédition. Le combat coûte de la stamina, jamais la créature. Elle ne part pas en expédition
 *     pendant le combat.
 *   - NID : œuf de l'espèce de la grotte, garanti, réclamé une fois. Seule origine de cette espèce (canal « cave »).
 *   - DRAPEAU `wild_caves` (#131). Privé/pilote = RECETTE : créatures de recette seulement, œuf synthétique marqué test (aucun quota, aucun
 *     numéro public). Ouverture publique verrouillée dans le code (previews.js) jusqu'au retour du propriétaire. Jamais de pièces, fragments,
 *     classement ni bonus de pioche.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const explore   = require('./creatureExplore');
const Combat    = require('./wildCaveCombat');
const { CAVES, KARSTO, PROVISIONAL } = require('./wildCaveData');

const conn = () => db.getDb();
const KEY = 'wild_caves';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const STATS = ['hp', 'atk', 'def', 'shield', 'speed'];
const DEFAULTS = { winsPerDay: 1, staminaCost: 15 };
const LIMITS = { staminaCost: [0, 100], hp: [1, 2000], atk: [1, 200], def: [0, 200], shield: [0, 500], speed: [0, 200], pattern: [1, 8] };
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
const _cave = id => CAVES.find(c => c.id === id);

let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class CaveError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS wild_cave_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS wild_cave_progress (
      scope      TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id    INTEGER NOT NULL,
      cave_id    TEXT    NOT NULL,
      quota_from INTEGER NOT NULL DEFAULT 0,
      claimed_ms INTEGER,
      egg_uuid   TEXT,
      PRIMARY KEY (scope, user_id, cave_id)
    );
    CREATE TABLE IF NOT EXISTS wild_cave_battles (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid          TEXT    NOT NULL UNIQUE,
      scope         TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id       INTEGER NOT NULL,
      cave_id       TEXT    NOT NULL,
      stage_id      TEXT    NOT NULL,
      creature_uuid TEXT    NOT NULL,
      request_id    TEXT    NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'won', 'lost', 'left', 'cancelled')),
      state         TEXT    NOT NULL,
      params        TEXT    NOT NULL,
      stamina_cost  INTEGER NOT NULL,
      started_ms    INTEGER NOT NULL,
      ended_ms      INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_wild_cave_active ON wild_cave_battles (scope, user_id) WHERE status = 'active';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_wild_cave_won ON wild_cave_battles (scope, user_id, cave_id, stage_id) WHERE status = 'won';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_wild_cave_req ON wild_cave_battles (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_wild_cave_creature ON wild_cave_battles (creature_uuid) WHERE status = 'active';
    CREATE TRIGGER IF NOT EXISTS trg_wild_cave_battles_no_delete BEFORE DELETE ON wild_cave_battles WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Combats réels conservés (#184)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_wild_cave_battles_frozen BEFORE UPDATE OF uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, params, stamina_cost, started_ms ON wild_cave_battles
      BEGIN SELECT RAISE(ABORT, 'Combat figé au départ (#184)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_wild_cave_battles_final BEFORE UPDATE ON wild_cave_battles WHEN old.status != 'active'
      BEGIN SELECT RAISE(ABORT, 'Combat terminé : résultat définitif (#184)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_wild_cave_progress_no_delete BEFORE DELETE ON wild_cave_progress WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Parcours réels conservés (#184)'); END;
  `);
  // Visuels PROVISOIRES du brouillon, tant que l'atelier n'a pas livré les définitifs
  conn().prepare("UPDATE creature_species SET image = COALESCE(image, ?), egg_image = COALESCE(egg_image, ?) WHERE id = ? AND catalog_status = 'draft'").run(PROVISIONAL.creature, PROVISIONAL.egg, KARSTO.id);
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, false), reset: uid => _sandbox(uid, true) });
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor ?? null);
}
/** Recette d'un compte (0 = tous) : combats et parcours effacés ; œuf et créature de grotte retirés de la vue, jamais supprimés. */
function _sandbox(uid, reset) {
  const all = uid === previews.SHARED, args = all ? [] : [uid], one = all ? '' : ' AND user_id = ?';
  let n = 0;
  for (const t of ['wild_cave_battles', 'wild_cave_progress']) {
    const from = `FROM ${t} WHERE scope = 'sandbox'${one}`;
    n += reset ? conn().prepare(`DELETE ${from}`).run(...args).changes : conn().prepare(`SELECT COUNT(*) n ${from}`).get(...args).n;
  }
  const eggs = conn().prepare(`SELECT uuid FROM creature_eggs WHERE channel = 'cave' AND test = 1 AND retired_at IS NULL${all ? '' : ' AND owner_id = ?'}`).all(...args).map(r => r.uuid);
  if (reset && eggs.length) creatures.retireTestEggs(eggs, { actor: 'reset wild_caves', ref: 'reset184' });
  return n + eggs.length;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const _scopeOf = a => (a.allowed ? (a.sandbox ? 'sandbox' : 'real') : null);
function scopeOf(userId) { try { return _scopeOf(previews.access(KEY, userId)); } catch (_) { return null; } }
function _must(userId) {
  const s = scopeOf(userId);
  if (!s) throw new CaveError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return s;
}

/** Barème : valeurs du panel par-dessus la proposition. `stages` : forces de chaque adversaire, par grotte puis par étape. */
function settings() {
  const r = conn().prepare('SELECT * FROM wild_cave_settings WHERE id = 1').get(), d = _json(r?.data, {});
  const stages = {};
  for (const c of CAVES) stages[c.id] = Object.fromEntries(c.stages.map(s => [s.id, { ...Object.fromEntries([...STATS, 'pattern'].map(k => [k, s[k]])), ...d.stages?.[c.id]?.[s.id] }]));
  return { winsPerDay: d.winsPerDay ?? DEFAULTS.winsPerDay, staminaCost: d.staminaCost ?? DEFAULTS.staminaCost, stages, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Plus de victoires par jour que cela, et la plus courte grotte se finirait en une journée. */
const maxWinsPerDay = () => Math.max(1, Math.min(...CAVES.map(c => c.stages.length)) - 1);

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const int = (v, [lo, hi], label) => { if (!Number.isSafeInteger(v) || v < lo || v > hi) throw new CaveError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting'); return v; };
  const next = { winsPerDay: before.winsPerDay, staminaCost: before.staminaCost, stages: before.stages };
  if (input.winsPerDay !== undefined) next.winsPerDay = int(input.winsPerDay, [1, maxWinsPerDay()], 'Victoires par jour');
  if (input.staminaCost !== undefined) next.staminaCost = int(input.staminaCost, LIMITS.staminaCost, 'Coût en stamina');
  for (const [cid, list] of Object.entries(input.stages ?? {})) for (const [sid, x] of Object.entries(list ?? {})) {
    const cur = next.stages[cid]?.[sid];
    if (!cur || !x || typeof x !== 'object') throw new CaveError(400, `Étape inconnue : ${cid}/${sid}.`, 'bad_stage');
    for (const k of STATS) if (x[k] !== undefined) cur[k] = int(x[k], LIMITS[k], `${sid} ${k}`);
    if (x.pattern !== undefined) {
      const p = x.pattern, [lo, hi] = LIMITS.pattern;
      if (!Array.isArray(p) || p.length < lo || p.length > hi || !p.every(i => Combat.INTENTS.includes(i))) throw new CaveError(400, `${sid} : ${lo} à ${hi} gestes parmi ${Combat.INTENTS.join(', ')}.`, 'bad_pattern');
      cur.pattern = [...p];
    }
  }
  const was = settings(), pick = s => JSON.stringify([s.winsPerDay, s.staminaCost, s.stages]);
  if (pick(was) === pick(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO wild_cave_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    _audit('cave_settings', { from: { winsPerDay: was.winsPerDay, staminaCost: was.staminaCost, stages: was.stages }, to: next }, actor);
  });
  return { changed: true };
}

// ── Parcours ─────────────────────────────────────────────────────────────────────

const _progress = (scope, uid, caveId) => conn().prepare('SELECT * FROM wild_cave_progress WHERE scope = ? AND user_id = ? AND cave_id = ?').get(scope, uid, caveId) ?? null;
const _won = (scope, uid, caveId) => new Set(conn().prepare("SELECT stage_id FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND cave_id = ? AND status = 'won'").all(scope, uid, caveId).map(r => r.stage_id));
const _active = (scope, uid) => conn().prepare("SELECT * FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND status = 'active'").get(scope, uid) ?? null;
const _open = (stage, won) => !won.has(stage.id) && stage.requires.every(id => won.has(id));

/** Victoires du jour (Bruxelles), toutes créatures. `quota_from` : « jour suivant » simulé par le panel, en recette seulement. */
function _quota(scope, uid, cave, now, s) {
  const { startMs, resetMs } = explore.brusselsDay(now);
  const from = Math.max(startMs, scope === 'sandbox' ? _progress(scope, uid, cave.id)?.quota_from ?? 0 : 0);
  const used = conn().prepare("SELECT COUNT(*) n FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND cave_id = ? AND status = 'won' AND ended_ms >= ?").get(scope, uid, cave.id, from).n;
  return { max: s.winsPerDay, used, open: used < s.winsPerDay, resetMs };
}

/** Créatures qui peuvent entrer : écloses, non retirées ; créatures de recette et seulement elles pendant la recette. */
function _fighters(scope, uid) {
  return conn().prepare("SELECT uuid FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL AND test = ? ORDER BY hatched_at, uuid").all(uid, scope === 'sandbox' ? 1 : 0).map(r => r.uuid);
}
function _fighter(uuid) {
  const c = creatures.creature(uuid), sp = creatures.speciesView(c.speciesId, c.test);
  return { c, sp, stats: Object.fromEntries(STATS.map(k => [k, Math.max(k === 'hp' || k === 'atk' ? 1 : 0, Number(c.stats[k]) || 0)])),
    skill: sp.skills.active.find(x => c.skills.active.includes(x.id)) ?? null };
}

// ── Actions du joueur ────────────────────────────────────────────────────────────

/** Commence le combat d'une étape. Même clé de requête = même combat, stamina débitée une fois. */
function start(userId, body = {}) {
  const scope = _must(userId), req = String(body.requestId ?? '');
  if (!REQ_RE.test(req)) throw new CaveError(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT uuid FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) return { duplicate: true, battle: dup.uuid };
    const cave = _cave(body.caveId), stage = cave?.stages.find(x => x.id === body.stageId);
    if (!stage) throw new CaveError(404, 'Étape inconnue.', 'bad_stage');
    if (_active(scope, userId)) throw new CaveError(409, 'Un combat est déjà en cours.', 'battle_active');
    const now = _now(), s = settings(), won = _won(scope, userId, cave.id);
    if (won.has(stage.id)) throw new CaveError(409, 'Étape déjà gagnée.', 'stage_won');
    if (!_open(stage, won)) throw new CaveError(409, 'Gagne d\'abord l\'étape précédente.', 'stage_locked');
    const q = _quota(scope, userId, cave, now, s);
    if (!q.open) throw new CaveError(409, 'La colonie se repose : prochaine étape demain.', 'daily_limit', { resetInMs: q.resetMs - now });
    const uuid = String(body.creatureUuid ?? '');
    if (!_fighters(scope, userId).includes(uuid)) throw new CaveError(404, 'Créature introuvable.', 'not_found');
    explore.spendForCave(uuid, s.staminaCost, now);
    const f = _fighter(uuid), foe = { ...s.stages[cave.id][stage.id], typeId: creatures.speciesView(cave.speciesId, true).typeId };
    const me = { ...f.stats, typeId: f.sp.typeId };
    const id = crypto.randomUUID();
    conn().prepare(`INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, state, params, stamina_cost, started_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, scope, userId, cave.id, stage.id, uuid, req, JSON.stringify(Combat.begin(me, foe)), JSON.stringify({ me, foe, rules: Combat.RULES, version: s.version }), s.staminaCost, now);
    return { duplicate: false, battle: id };
  });
}

/** Joue un tour. `turn` = tour vu par le joueur : un tour déjà joué n'est jamais rejoué, la vue actuelle est renvoyée. */
function turn(userId, body = {}) {
  const scope = _must(userId);
  if (!Combat.ACTIONS.includes(body.action)) throw new CaveError(400, 'Action inconnue.', 'bad_action');
  return db.runTransaction(() => {
    const b = conn().prepare('SELECT * FROM wild_cave_battles WHERE uuid = ? AND scope = ? AND user_id = ?').get(String(body.battleUuid ?? ''), scope, userId);
    if (!b) throw new CaveError(404, 'Combat introuvable.', 'no_battle');
    const st = _json(b.state), p = _json(b.params);
    if (b.status !== 'active' || body.turn !== st.turn) throw new CaveError(409, 'Tour déjà joué : vue actualisée.', 'stale_turn');
    if (body.action === 'skill' && st.cooldown > 0) throw new CaveError(409, 'Compétence en recharge.', 'cooldown');
    const now = _now(), r = Combat.play(st, body.action, p.me, p.foe, p.rules), out = r.state.outcome;
    // Quota relu à la victoire : un réglage baissé ou un second combat ne donne jamais une victoire de trop
    if (out === 'won' && !_quota(scope, userId, _cave(b.cave_id), now, settings()).open) throw new CaveError(409, 'La colonie se repose : prochaine étape demain.', 'daily_limit');
    conn().prepare('UPDATE wild_cave_battles SET state = ?, status = ?, ended_ms = ? WHERE id = ?').run(JSON.stringify(r.state), out ?? 'active', out ? now : null, b.id);
    if (out) _log(userId, `creature_cave_${out}`, b);
    return { events: r.events, outcome: out, stage: b.stage_id };
  });
}

/** Quitte le combat : étape à refaire, rien d'autre de perdu que la stamina déjà dépensée. */
function leave(userId, body = {}) {
  const scope = _must(userId);
  const r = conn().prepare("UPDATE wild_cave_battles SET status = 'left', ended_ms = ? WHERE uuid = ? AND scope = ? AND user_id = ? AND status = 'active'").run(_now(), String(body.battleUuid ?? ''), scope, userId);
  return { left: r.changes === 1 };
}
const _log = (uid, kind, b) => { try { db.logUserEvent(uid, kind, { cave: b.cave_id, stage: b.stage_id, creature: b.creature_uuid, test: b.scope === 'sandbox' }); } catch (_) { /* journal facultatif */ } };

/** Réclame l'œuf du nid : toutes les étapes gagnées, une seule fois par parcours. Rejouer renvoie le même œuf. */
function claim(userId, body = {}) {
  const scope = _must(userId), cave = _cave(body.caveId);
  if (!cave) throw new CaveError(404, 'Grotte inconnue.', 'bad_cave');
  return db.runTransaction(() => {
    const p = _progress(scope, userId, cave.id);
    if (p?.egg_uuid) return { duplicate: true, eggUuid: p.egg_uuid };
    const won = _won(scope, userId, cave.id);
    if (!cave.stages.every(s => won.has(s.id))) throw new CaveError(409, 'Le nid est encore gardé.', 'nest_guarded');
    const test = scope === 'sandbox';
    // Recette répétable après une remise à zéro : numéro d'essai dans la clé. Réel : une clé par compte et par grotte, à vie.
    const nth = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave' AND test = 1 AND original_owner_id = ?").get(userId).n + 1;
    const egg = creatures.mintEgg({ scope: 'real', userId, editionId: cave.editionId, channel: 'cave', synthetic: test, test,
      mintKey: test ? `test184:${cave.id}:${userId}:${nth}` : `cave:${cave.id}:${userId}`, provenance: { source: 'wild_cave', cave: cave.id, stages: cave.stages.length, ...(test ? { test: true } : {}) } });
    if (!egg) throw new CaveError(409, 'Œuf indisponible pour le moment : ton parcours est conservé.', 'egg_unavailable');
    conn().prepare(`INSERT INTO wild_cave_progress (scope, user_id, cave_id, claimed_ms, egg_uuid) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(scope, user_id, cave_id) DO UPDATE SET claimed_ms = excluded.claimed_ms, egg_uuid = excluded.egg_uuid`).run(scope, userId, cave.id, _now(), egg.uuid);
    return { duplicate: false, eggUuid: egg.uuid };
  });
}

// ── Lien avec les expéditions ────────────────────────────────────────────────────

/** Vrai si la créature est au combat. Grottes fermées pour ce compte : jamais, un combat suspendu ne bloque pas une expédition. */
function isFighting(creatureUuid) {
  const b = conn().prepare("SELECT scope, user_id FROM wild_cave_battles WHERE creature_uuid = ? AND status = 'active'").get(creatureUuid);
  return !!b && scopeOf(b.user_id) === b.scope;
}
/** Créature retirée (remise à zéro de sa recette) : combat annulé. */
function cancelFor(creatureUuid) {
  return conn().prepare("UPDATE wild_cave_battles SET status = 'cancelled', ended_ms = ? WHERE creature_uuid = ? AND status = 'active'").run(_now(), creatureUuid).changes;
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

function _battleView(b) {
  if (!b) return null;
  const st = _json(b.state), p = _json(b.params), f = _fighter(b.creature_uuid);
  return { uuid: b.uuid, caveId: b.cave_id, stageId: b.stage_id, turn: st.turn, creatureUuid: b.creature_uuid, cooldown: st.cooldown,
    me: { ...p.me, left: st.hp, shieldLeft: st.shield, names: f.c.nickname ? { fr: f.c.nickname } : f.sp.names, image: f.sp.image, icon: f.sp.icon, color: f.sp.color, skill: f.skill?.names ?? null },
    foe: { ...Object.fromEntries(STATS.map(k => [k, p.foe[k]])), left: st.foeHp, shieldLeft: st.foeShield },
    forecast: Combat.forecast(st, p.me, p.foe, p.rules) };
}

function playerView(userId) {
  const scope = _must(userId), now = _now(), s = settings(), battle = _active(scope, userId);
  const caves = CAVES.map(cave => {
    const won = _won(scope, userId, cave.id), p = _progress(scope, userId, cave.id), q = _quota(scope, userId, cave, now, s), foe = creatures.speciesView(cave.speciesId, true);
    const done = cave.stages.every(x => won.has(x.id));
    return { id: cave.id, names: cave.names, level: cave.level, images: cave.images, won: won.size, total: cave.stages.length, pct: Math.round(100 * won.size / cave.stages.length),
      colony: { names: foe.names, image: foe.image, icon: foe.icon, color: foe.color, typeId: foe.typeId }, eggImage: foe.eggImage,
      stages: cave.stages.map(x => ({ id: x.id, names: x.names, level: x.level, guardian: !!x.guardian, state: won.has(x.id) ? 'won' : _open(x, won) ? 'open' : 'locked' })),
      quota: { max: q.max, used: q.used, open: q.open, resetInMs: q.resetMs - now }, nest: { open: done, claimed: !!p?.egg_uuid } };
  });
  return { test: scope === 'sandbox', nowMs: now, staminaCost: s.staminaCost, caves, battle: _battleView(battle),
    fighters: _fighters(scope, userId).map(uuid => {
      const f = _fighter(uuid), r = explore.restOf(uuid, s.staminaCost, now);
      return { uuid, names: f.c.nickname ? { fr: f.c.nickname } : f.sp.names, image: f.sp.image, icon: f.sp.icon, color: f.sp.color, variant: f.c.variant, stats: f.stats, skill: f.skill?.names ?? null, ...r };
    }) };
}
/** Résumé pour l'entrée de la page des Diglings ; null = fermé pour ce compte. */
function summary(userId) {
  const scope = scopeOf(userId);
  if (!scope) return null;
  const c = CAVES[0], won = _won(scope, userId, c.id), p = _progress(scope, userId, c.id);
  return { names: c.names, image: c.images.scene, pct: Math.round(100 * won.size / c.stages.length), battle: !!_active(scope, userId),
    ready: won.size < c.stages.length && _quota(scope, userId, c, _now(), settings()).open, egg: won.size === c.stages.length && !p?.egg_uuid, done: !!p?.egg_uuid, test: scope === 'sandbox' };
}

// ── Administration ───────────────────────────────────────────────────────────────

/** Recette : rouvre l'étape du jour comme si minuit était passé, sans toucher à l'horloge. Refusé hors recette. */
function skipDay(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  if (scopeOf(uid) !== 'sandbox') throw new CaveError(409, 'Ce compte n\'est pas en recette des grottes.', 'not_sandbox');
  return db.runTransaction(() => {
    const now = _now();
    for (const c of CAVES) conn().prepare(`INSERT INTO wild_cave_progress (scope, user_id, cave_id, quota_from) VALUES ('sandbox', ?, ?, ?)
      ON CONFLICT(scope, user_id, cave_id) DO UPDATE SET quota_from = excluded.quota_from`).run(uid, c.id, now + 1);
    _audit('cave_skip_day', { userId: uid }, actor);
    return { skipped: true };
  });
}

function adminView() {
  const f = previews.settings(KEY), name = id => db.getUserById(id)?.username ?? `#${id}`;
  return { feature: f.mode, settings: settings(), limits: { ...LIMITS, winsPerDay: [1, maxWinsPerDay()] }, intents: Combat.INTENTS,
    caves: CAVES.map(c => ({ id: c.id, name: c.names.fr, stages: c.stages.map(s => ({ id: s.id, name: s.names.fr, level: s.level })) })),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => {
      const scope = scopeOf(id), v = scope ? playerView(id) : null;
      return { id, username: name(id), sandbox: scope === 'sandbox', caves: v ? v.caves.map(c => ({ id: c.id, won: c.won, total: c.total, quotaOpen: c.quota.open, claimed: c.nest.claimed })) : [], fighters: v ? v.fighters.length : 0 };
    }),
    recent: conn().prepare('SELECT * FROM wild_cave_battles ORDER BY id DESC LIMIT 30').all().map(b => ({ uuid: b.uuid, scope: b.scope, username: name(b.user_id), cave: b.cave_id, stage: b.stage_id, status: b.status,
      turns: _json(b.state, {}).turn, version: _json(b.params, {}).version, startedAt: new Date(b.started_ms).toISOString() })) };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue184-wild-caves-owner-recette-2026-12-26', accounts: ['lody'],
    note: 'Ticket #184 du propriétaire (25/12/2026) : prototype de grotte jouable en recette sur son compte (créature et œuf de test) ; pas d\'activation publique ni de barème définitif avant son retour' },
];
/** Ouvre la recette une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), actor = `décision ${d.id}`;
        let done = { [KEY]: `inchangé (${s.mode})` };
        if (s.updatedAt == null && s.mode === 'off') {
          previews.updateSettings(KEY, { mode: 'private', privateAccounts: d.accounts, note: d.note }, { actor });
          done = { [KEY]: 'private', accounts: d.accounts };
        }
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_wild_caves', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[grottes] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[grottes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, DEFAULTS, LIMITS, OWNER_DECISIONS, CaveError, init, applyOwnerDecisions, scopeOf, settings, updateSettings, maxWinsPerDay, start, turn, leave, claim, isFighting, cancelFor,
  playerView, summary, skipDay, adminView, _setNow };
