'use strict';
/**
 * training.js — Niveaux, XP des Diglings et Camp d'entraînement du village (#214, GO du propriétaire du 27/12/2026).
 *
 *   - PROGRESSION : `creatures.level` et `creatures.xp` (XP CUMULÉE, colonnes de #135, 1 et 0 pour tous avant ce ticket). Un niveau acquis ne
 *     baisse jamais, même si la courbe du panel change. Aucune saison, aucune remise à zéro, stamina et compagnons intacts.
 *   - SOURCES : butin récupéré d'une expédition ordinaire (XP figée au DÉPART), victoire dans une VRAIE grotte (#184, encore en essai gratuit :
 *     branchée, muette tant que la portée « real » est fermée), séance du camp. Sortie d'un monde exclusif (#229) :
 *     XP plus modeste (`xp.event`). Jamais une créature de recette, un essai gratuit ni un abandon. Un seul crédit par source : UNIQUE (source, ref) de `creature_xp_log`.
 *   - RÉCOLTE : `flat` de creatureExplore.applyYield, +`wood` bois tous les `everyLevels` niveaux, au plus `max`. Figé au départ, jamais
 *     multiplié, s'ajoute à la sacoche (#213). Chance de graine (#227) : +`seedStep` centièmes de point par niveau après le premier, `seedMax` au plus. Stamina, trouvailles et matériaux de construction inchangés. Statistiques de combat et durée de récolte par niveau : diglingStats.js (#254).
 *   - CAMP (`camp_entrainement`, type « training ») : une séance par emplacement, autant que l'effet `slots` du niveau du camp (#297), jamais deux pour le même Digling. Pièces débitées au lancement ; XP, coût et durée figés ;
 *     fin calculée par le serveur (hors ligne compris) ; récupération volontaire, unique, sans limite de temps. Le Digling n'est retenu que
 *     jusqu'à la fin de la séance (ni expédition ni grotte) ; sa stamina remonte normalement. Arrêt possible : ni XP ni remboursement.
 *   - DRAPEAU `training` (#131) : OFF = ni construction, ni séance, ni XP ni bonus sur les NOUVEAUX départs, aucun Digling retenu ; niveaux, XP,
 *     séances en cours et gains déjà figés conservés.
 *   - SUITES possibles sans migration destructive : nouvelle source = une valeur de SOURCES ; nouveau programme = une entrée de PROGRAMS ;
 *     compétences, soins, statuts et équipes liront `level`, sans changer ce module. Rien de tout cela n'est créé ici.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const Slots    = require('./workSlots');

const conn = () => db.getDb();
const { VillageError } = village;
const KEY = 'training', TYPE = 'camp_entrainement', KIND = 'training', WOOD = 'bois';
const SOURCES = ['expedition', 'cave', 'training', 'survival'];
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

const PROGRAMS = [
  { id: 'court', names: N('Séance courte', 'Short session', 'Korte sessie', 'Sesión corta') },
  { id: 'long', names: N('Longue séance', 'Long session', 'Lange sessie', 'Sesión larga') },
];
/** Barème de départ (tools/balance/training-214-sim.js), réglable au panel. Passer du niveau n au suivant : base + step × (n − 1) XP. */
const DEFAULTS = {
  xp: { expedition: 5, cave: 10, event: 2 },   // event (#229) : sortie de 15 min d'un monde exclusif, sous le rythme d'une expédition ordinaire (5 XP en 30 min)
  curve: { base: 20, step: 10, maxLevel: 10 },
  harvest: { everyLevels: 3, wood: 1, max: 3, seedStep: 25, seedMax: 225 },   // graines (#227) en centièmes de point : 0,25 par niveau, 2,25 au plus
  buildMinutes: 10,
  programs: { court: { enabled: true, minutes: 60, xp: 10, coins: 500 }, long: { enabled: true, minutes: 480, xp: 40, coins: 2000 } },
};
const LIMITS = {
  xp: { expedition: [0, 100], cave: [0, 100], event: [0, 100] },
  curve: { base: [1, 10_000], step: [0, 10_000], maxLevel: [2, 50] },
  harvest: { everyLevels: [1, 50], wood: [0, 5], max: [0, 10], seedStep: [0, 100], seedMax: [0, 500] },
  buildMinutes: [0, 1440],
  program: { minutes: [1, 1440], xp: [1, 1000], coins: [0, 1_000_000] },
};
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS training_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS training_sessions (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL,
      creature_uuid TEXT    NOT NULL,
      program       TEXT    NOT NULL,
      xp            INTEGER NOT NULL CHECK (xp > 0),
      coins         INTEGER NOT NULL,
      version       INTEGER NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'stopped', 'cancelled')),
      started_ms    INTEGER NOT NULL,
      ready_ms      INTEGER NOT NULL CHECK (ready_ms > started_ms),
      closed_ms     INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_training_active_user ON training_sessions (user_id) WHERE status = 'active';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_training_active_creature ON training_sessions (creature_uuid) WHERE status = 'active';
    CREATE TRIGGER IF NOT EXISTS trg_training_no_delete BEFORE DELETE ON training_sessions
      BEGIN SELECT RAISE(ABORT, 'Séances conservées (#214)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_training_frozen BEFORE UPDATE OF user_id, creature_uuid, program, xp, coins, version, started_ms, ready_ms ON training_sessions
      BEGIN SELECT RAISE(ABORT, 'Séance figée au lancement (#214)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_training_final BEFORE UPDATE ON training_sessions WHEN old.status != 'active'
      BEGIN SELECT RAISE(ABORT, 'Séance terminée : résultat définitif (#214)'); END;
    CREATE TABLE IF NOT EXISTS creature_xp_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL,
      creature_uuid TEXT    NOT NULL,
      source        TEXT    NOT NULL,
      ref           TEXT    NOT NULL,
      xp            INTEGER NOT NULL CHECK (xp > 0),
      level_from    INTEGER NOT NULL,
      level_to      INTEGER NOT NULL CHECK (level_to >= level_from),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (source, ref)
    );
    CREATE INDEX IF NOT EXISTS idx_creature_xp_log ON creature_xp_log (creature_uuid, id);
    CREATE TRIGGER IF NOT EXISTS trg_creature_xp_log_no_update BEFORE UPDATE ON creature_xp_log
      BEGIN SELECT RAISE(ABORT, 'creature_xp_log est en ajout seul (#214)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_xp_log_no_delete BEFORE DELETE ON creature_xp_log
      BEGIN SELECT RAISE(ABORT, 'creature_xp_log est en ajout seul (#214)'); END;
  `);
  Slots.migrate('training_sessions', 'idx_training_active_user', 'user_id', "status = 'active'");   // #297
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));   // uid 0 = joueur ordinaire (vue du panel)
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Ouvert à ce compte : drapeau ET village réel. */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real'; } catch (_) { return false; }
}
const _explore = () => require('./creatureExplore');

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM training_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return {
    xp: { ...DEFAULTS.xp, ...d.xp }, curve: { ...DEFAULTS.curve, ...d.curve }, harvest: { ...DEFAULTS.harvest, ...d.harvest },
    buildMinutes: d.buildMinutes ?? DEFAULTS.buildMinutes,
    programs: Object.fromEntries(PROGRAMS.map(({ id }) => [id, { ...DEFAULTS.programs[id], ...d.programs?.[id] }])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null,
  };
}

const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = m => { throw new VillageError(400, m, 'bad_setting'); };
  const obj = (v, label) => { if (!v || typeof v !== 'object' || Array.isArray(v)) bad(`${label} : réglages invalides.`); return v; };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) bad(`${label} : entier entre ${lo} et ${hi}.`);
    return n;
  };
  obj(input, 'Entraînement');
  const { version: _v, updatedAt: _a, updatedBy: _b, ...before } = settings(), next = structuredClone(before);
  for (const g of ['xp', 'curve', 'harvest']) if (input[g] !== undefined) for (const [k, v] of Object.entries(obj(input[g], g))) {
    if (!Object.hasOwn(LIMITS[g], k)) bad(`Réglage inconnu : ${g}.${String(k).slice(0, 40)}.`);
    next[g][k] = int(v, LIMITS[g][k], `${g}.${k}`);
  }
  if (input.buildMinutes !== undefined) next.buildMinutes = int(input.buildMinutes, LIMITS.buildMinutes, 'Chantier (min)');
  if (input.programs !== undefined) for (const [id, x] of Object.entries(obj(input.programs, 'Séances'))) {
    if (!Object.hasOwn(next.programs, id)) bad(`Séance inconnue : ${String(id).slice(0, 40)}.`);
    for (const [k, v] of Object.entries(obj(x, id))) {
      if (k === 'enabled') { if (typeof v !== 'boolean') bad(`${id} : ouverte = vrai ou faux.`); next.programs[id].enabled = v; }
      else if (Object.hasOwn(LIMITS.program, k)) next.programs[id][k] = int(v, LIMITS.program[k], `${id}.${k}`);
      else bad(`Réglage inconnu : ${id}.${String(k).slice(0, 40)}.`);
    }
  }
  const changes = Object.fromEntries(Object.keys(next).filter(k => JSON.stringify(next[k]) !== JSON.stringify(before[k])).map(k => [k, { from: before[k], to: next[k] }]));
  if (!Object.keys(changes).length) return { changed: false, changes };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO training_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    _audit('training_settings', changes, actor);
  });
  return { changed: true, changes };
}

// ── Niveaux (calcul pur) ─────────────────────────────────────────────────────────

/** XP cumulée nécessaire pour ATTEINDRE un niveau (1 → 0). */
const xpFor = (level, c) => { const n = level - 1; return n * c.base + c.step * n * (n - 1) / 2; };
function levelAt(xp, c) { let l = 1; while (l < c.maxLevel && xp >= xpFor(l + 1, c)) l++; return l; }
const woodAt = (level, h) => Math.min(h.max, Math.floor((level - 1) / h.everyLevels) * h.wood);

/** #227 — points de pourcentage ajoutés à la chance de graine d'une expédition. */
const seedAt = (level, h = settings().harvest) => Math.min(h.seedMax, (level - 1) * h.seedStep) / 100;

/** Progression affichée. `level` acquis conservé même si la courbe a été relevée ensuite (barre alors à zéro). */
function progress({ level, xp }, s = settings()) {
  const c = s.curve, max = level >= c.maxLevel, from = xpFor(level, c), need = max ? 0 : xpFor(level + 1, c) - from;
  const bonus = woodAt(level, s.harvest);
  let next = null;
  for (let l = level + 1; l <= c.maxLevel && !next; l++) if (woodAt(l, s.harvest) > bonus) next = { level: l, bonus: { [WOOD]: woodAt(l, s.harvest) } };
  return { level, xp, into: max ? 0 : Math.max(0, Math.min(need, xp - from)), need, max, maxLevel: c.maxLevel, bonus: bonus > 0 ? { [WOOD]: bonus } : {}, nextBonus: next };
}
/** Effet d'un gain, sans rien écrire : XP réellement comptée (plafond du niveau maximum) et progression qui en résulte. */
function preview({ level, xp }, gain, s = settings()) {
  const c = s.curve, got = level >= c.maxLevel ? 0 : Math.max(0, Math.min(gain, xpFor(c.maxLevel, c) - xp)), total = xp + got;
  return { gain: got, after: progress({ level: Math.max(level, levelAt(total, c)), xp: total }, s) };
}

const _row = uuid => conn().prepare('SELECT uuid, scope, owner_id, species_id, test, retired_at, level, xp FROM creatures WHERE uuid = ?').get(uuid) ?? null;
/** Digling qui progresse : réel, hors recette ; les espèces événementielles aussi (#229). */
const eligible = row => !!row && _explore().isOrdinary(row);

/**
 * Crédite un gain, DANS la transaction de l'appelant. Un même (source, ref) ne compte qu'une fois. null = rien compté
 * (déjà crédité, niveau maximum, créature qui ne progresse pas).
 */
function grant(uuid, source, ref, amount) {
  if (!SOURCES.includes(source) || !ref) throw new RangeError('XP : source inconnue');
  const row = _row(uuid);
  if (!eligible(row) || !(amount > 0)) return null;
  const s = settings(), { gain, after } = preview(row, amount, s);
  if (!gain) return null;
  if (conn().prepare('INSERT OR IGNORE INTO creature_xp_log (user_id, creature_uuid, source, ref, xp, level_from, level_to) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(row.owner_id, uuid, source, String(ref), gain, row.level, after.level).changes !== 1) return null;
  conn().prepare('UPDATE creatures SET xp = xp + ?, level = MAX(level, ?) WHERE uuid = ?').run(gain, after.level, uuid);
  return { xp: gain, from: row.level, level: after.level, bonusUp: (after.bonus[WOOD] ?? 0) > woodAt(row.level, s.harvest) ? after.bonus : null };
}

// ── Branchements : expéditions et grottes ───────────────────────────────────────

/** XP d'une sortie, à figer au départ ; `kind` = clé du barème (ordinaire, ou monde exclusif #229). 0 = drapeau fermé, niveau maximum ou créature qui ne progresse pas. */
function expeditionXp(uuid, kind = 'expedition', times = 1) {
  const row = _row(uuid);
  if (!eligible(row) || !open(row.owner_id)) return 0;
  const s = settings();
  return preview(row, s.xp[kind] * times, s).gain;   // `times` : récolte longue (#281)
}
/** Source de rendement d'un départ (contrat de creatureExplore.applyYield). */
function yieldFor(uuid) {
  const row = _row(uuid);
  if (!eligible(row) || !open(row.owner_id)) return [];
  return sourceOf(row);
}
/** Bonus de graine d'un départ (#227) ; 0 = drapeau fermé ou créature qui ne progresse pas. */
function seedBonus(uuid) {
  const row = _row(uuid);
  return eligible(row) && open(row.owner_id) ? seedAt(row.level) : 0;
}
/** Effet d'un niveau, seule fabrique : vrai Digling et essai rapide (#219). */
function sourceOf(row) {
  const { bonus } = progress(row);
  return bonus[WOOD] ? [{ id: 'niveau', pct: 0, flat: bonus, level: row.level }] : [];
}
/** Victoire dans une vraie grotte, dans la transaction du tour gagnant. */
function caveWon(userId, battle) {
  if (battle.scope !== 'real' || !open(userId)) return null;
  return grant(battle.creature_uuid, 'cave', battle.uuid, settings().xp.cave);
}

/** Seuils du jour atteints dans l'Épreuve des profondeurs (#245), dans la transaction de fin ; une ligne d'historique par épreuve. */
function survivalDone(userId, uuid, runUuid, xp) { return open(userId) ? grant(uuid, 'survival', runUuid, xp) : null; }

/** Séances en cours ou finies à récupérer, par emplacement (#297). */
const actives = userId => conn().prepare("SELECT * FROM training_sessions WHERE user_id = ? AND status = 'active' ORDER BY slot, id").all(userId);
const _activeOf = uuid => conn().prepare("SELECT * FROM training_sessions WHERE creature_uuid = ? AND status = 'active'").get(uuid) ?? null;
/** Temps restant pendant lequel ce Digling est retenu au camp (0 = libre, séance finie comprise). */
function busyMs(uuid, nowMs = Date.now()) {
  const j = _activeOf(uuid);
  return j && j.ready_ms > nowMs && open(j.user_id) ? j.ready_ms - nowMs : 0;
}

// ── Camp ─────────────────────────────────────────────────────────────────────────

/** Fin du chantier du camp (ms), d'après sa date de construction. */
const _builtMs = camp => Date.parse(`${String(camp.builtAt).replace(' ', 'T')}Z`);
const _siteReady = (camp, s) => _builtMs(camp) + s.buildMinutes * 60_000 - (camp.buildCutMs || 0);   // #247 : coups de main reçus
/** Chantier du camp (terminé ou non), pour les coups de main ; null si le camp est fermé. */
const siteOf = camp => { const s = settings(); return s.buildMinutes > 0 && isPublic() ? { startedAt: _builtMs(camp), endsAt: _siteReady(camp, s) } : null; };

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return village.operate(userId, kind, body, opts, ctx => {
    const camp = ctx.state.buildings.find(b => b.kind === KIND);
    if (ctx.scope !== 'real' || !camp) throw new VillageError(409, 'Construis d\'abord ton camp d\'entraînement.', 'train_required');
    return fn(ctx, actives(userId), camp);
  });
}

/**
 * Lance une séance, ou la même pour plusieurs Diglings (`creatureUuids`, tout ou rien). `slot` : emplacement voulu pour un seul Digling, sinon le premier libre.
 * `version` = barème vu par le joueur : refus sans débit s'il a changé.
 */
function start(userId, body = {}, opts = {}) {
  return _op(userId, 'training_start', body, opts, ({ scope, stockKey, req, now }, jobs, camp) => {
    const s = settings(), p = Object.hasOwn(s.programs, String(body.program ?? '')) ? s.programs[body.program] : null;
    if (!p) throw new VillageError(400, 'Séance inconnue.', 'bad_program');
    const list = body.creatureUuids === undefined ? [body.creatureUuid] : body.creatureUuids;
    if (!Array.isArray(list) || !list.length || list.length > 100 || new Set(list).size !== list.length) throw new VillageError(400, 'Choix de Diglings invalide.', 'bad_request');
    const site = _siteReady(camp, s);
    if (site > now) throw new VillageError(409, 'Le camp est encore en chantier.', 'train_site', { readyInMs: site - now });
    const slots = Slots.pick(jobs.map(j => j.slot), Slots.capacity(TYPE, camp.level), body.slot, list.length);
    if (!slots) throw new VillageError(409, 'Le camp est déjà occupé.', 'train_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'Les séances viennent de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!p.enabled) throw new VillageError(409, 'Cette séance est en pause.', 'recipe_off');
    const rows = list.map(uuid => {
      const row = _row(String(uuid ?? ''));
      if (!row || row.owner_id !== userId || !eligible(row)) throw new VillageError(404, 'Digling introuvable.', 'train_unfit');
      if (jobs.some(j => j.creature_uuid === row.uuid)) throw new VillageError(409, 'Ce Digling a déjà une séance au camp.', 'train_busy');
      if (row.level >= s.curve.maxLevel) throw new VillageError(409, 'Ce Digling est au niveau maximum.', 'train_max');
      if (_explore().isAway(row.uuid, now) || _explore().inCave(row.uuid)) throw new VillageError(409, 'Ce Digling est occupé ailleurs.', 'train_away');
      if (require('./climate').sickMs(row.uuid, now)) throw new VillageError(409, 'Ce Digling est malade : soigne-le ou laisse-le guérir.', 'train_sick');   // #279
      return row;
    });
    const cost = { coins: p.coins * rows.length, gems: 0, fragments: 0, materials: {} };
    const paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + p.minutes * 60_000;
    const made = rows.map((row, i) => ({ creatureUuid: row.uuid, slot: slots[i],
      sessionId: Number(conn().prepare('INSERT INTO training_sessions (user_id, creature_uuid, program, xp, coins, version, started_ms, ready_ms, slot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(userId, row.uuid, body.program, p.xp, p.coins, s.version, now, readyMs, slots[i]).lastInsertRowid) }));
    const result = { ...made[0], program: body.program, readyMs, ...(made.length > 1 ? { sessions: made } : {}) };
    return { payload: { ...result, xp: p.xp, version: s.version }, cost, result, paid };
  });
}

function _close(id, status, now) {
  if (conn().prepare("UPDATE training_sessions SET status = ?, closed_ms = ? WHERE id = ? AND status = 'active'").run(status, now, id).changes !== 1) throw new VillageError(409, 'Séance déjà terminée.', 'train_empty');
}
const _pick = (jobs, body) => { const j = body.sessionId === undefined ? jobs[0] : jobs.find(x => x.id === body.sessionId); if (!j) throw new VillageError(409, 'Séance déjà terminée.', 'train_empty'); return j; };

/** Récupère l'XP d'une séance finie (`sessionId`, sinon la première finie) ou de toutes (`all: true`) : une seule fois chacune, même depuis deux appareils. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'training_collect', body, opts, ({ now }, jobs) => {
    const ready = jobs.filter(j => j.ready_ms <= now), cur = _pick(body.sessionId === undefined && ready.length ? ready : jobs, body);
    if (now < cur.ready_ms) throw new VillageError(409, 'La séance n\'est pas terminée.', 'train_wait', { readyInMs: cur.ready_ms - now });
    const got = (body.all === true ? ready : [cur]).map(j => { _close(j.id, 'done', now); return { sessionId: j.id, creatureUuid: j.creature_uuid, gain: grant(j.creature_uuid, 'training', `session:${j.id}`, j.xp) }; });
    const more = got.length > 1 ? { sessions: got } : {};
    return { payload: { ...got[0], ...more }, result: { creatureUuid: got[0].creatureUuid, gain: got[0].gain, ...more } };
  });
}
/** Arrête une séance en cours : Digling libre aussitôt, ni XP ni remboursement (annoncé avant confirmation). */
function stop(userId, body = {}, opts = {}) {
  return _op(userId, 'training_stop', body, opts, ({ now }, jobs) => {
    const cur = _pick(jobs, body);
    if (now >= cur.ready_ms) throw new VillageError(409, 'La séance est finie : récupère son XP.', 'train_ready');
    _close(cur.id, 'stopped', now);
    return { payload: { sessionId: cur.id, creatureUuid: cur.creature_uuid }, result: { creatureUuid: cur.creature_uuid, stopped: true } };
  });
}
/** Créature retirée du jeu : sa séance est close, sans XP. Dans la transaction du retrait. */
const cancelFor = uuid => conn().prepare("UPDATE training_sessions SET status = 'cancelled', closed_ms = ? WHERE creature_uuid = ? AND status = 'active'").run(Date.now(), uuid).changes;

// ── Vues joueur ─────────────────────────────────────────────────────────────────

const _jobView = j => (j ? { id: j.id, creatureUuid: j.creature_uuid, program: j.program, xp: j.xp, slot: j.slot, startedAt: j.started_ms, endsAt: j.ready_ms } : null);
const buildSec = () => settings().buildMinutes * 60;

/** Bloc `training` de la vue du village ; null = drapeau fermé pour ce compte. */
function villageView(userId, buildings = [], nowMs = Date.now()) {
  if (!open(userId)) return null;
  const s = settings(), camp = buildings.find(b => b.kind === KIND), mine = actives(userId), at = new Map(mine.map(j => [j.creature_uuid, j])), creatures = require('./creatures');
  const jobs = mine.map(j => ({ ..._jobView(j), gain: preview(_row(j.creature_uuid), j.xp, s).gain }));
  const site = camp ? { startedAt: _builtMs(camp), endsAt: _siteReady(camp, s) } : null;
  const rows = !camp ? [] : conn().prepare("SELECT uuid, scope, owner_id, species_id, test, retired_at, level, xp, nickname, variant FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL ORDER BY hatched_at, uuid").all(userId).filter(eligible);
  return {
    version: s.version, buildType: TYPE, site: site && site.endsAt > nowMs ? site : null, slots: Slots.capacity(TYPE, camp?.level), jobs, job: jobs[0] ?? null,   // `job` : pages ouvertes avant #297
    programs: PROGRAMS.map(p => ({ ...p, ...s.programs[p.id] })),
    diglings: rows.map(r => {
      const sp = creatures.speciesView(r.species_id, false);
      return { uuid: r.uuid, names: r.nickname ? { fr: r.nickname } : sp.names, image: sp.image, icon: sp.icon, color: sp.color, variant: r.variant, progress: progress(r, s),
        state: r.level >= s.curve.maxLevel ? 'max' : at.has(r.uuid) ? (at.get(r.uuid).ready_ms > nowMs ? 'training' : 'ready') : _explore().isAway(r.uuid, nowMs) || _explore().inCave(r.uuid) ? 'away' : require('./climate').sickMs(r.uuid, nowMs) ? 'sick' : 'free',
        plans: Object.fromEntries(PROGRAMS.map(p => [p.id, preview(r, s.programs[p.id].xp, s)])) };
    }),
  };
}

/** Bloc `training` d'une fiche de Digling ; null = ne progresse pas (recette) ou drapeau fermé et rien d'acquis. */
function creatureView(uuid) {
  const row = _row(uuid);
  if (!eligible(row)) return null;
  const on = open(row.owner_id);
  if (!on && row.level === 1 && !row.xp) return null;
  const s = settings(), j = _activeOf(uuid);
  return { open: on, buildType: TYPE, ...progress(row, s), seedBonus: on ? seedAt(row.level, s.harvest) : 0, expeditionXp: on ? preview(row, s.xp.expedition, s).gain : 0, session: on ? _jobView(j) : null };
}

/** Ce Digling réel ne gagne jamais d'XP (recette) : dit sur sa fiche au lieu d'un niveau (#222). */
const neverGains = uuid => { const row = _row(uuid); return !!row && row.scope === 'real' && !eligible(row); };

// ── Historique des gains (#222) : lecture seule de creature_xp_log, écrit par grant() dans la transaction du crédit ──

const HISTORY_PAGE = 8;
/** Contexte lisible d'une ligne, lu dans la source d'origine : { names, detail, image, icon, planned }. Nouvelle source = une entrée ici. */
const CONTEXTS = {
  expedition(ref) {
    const e = conn().prepare('SELECT zone_id, params FROM creature_explorations WHERE uuid = ?').get(ref);
    if (!e) return {};
    const x = _explore(), z = x.zoneById(e.zone_id);
    return { names: z?.names, icon: z?.icon, image: z?.thumb, planned: _json(e.params, {}).xp };
  },
  training(ref) {
    const j = conn().prepare('SELECT program, xp FROM training_sessions WHERE id = ?').get(Number(String(ref).replace('session:', '')));
    return j ? { names: PROGRAMS.find(p => p.id === j.program)?.names, planned: j.xp } : {};
  },
  survival(ref) {
    const r = conn().prepare('SELECT waves FROM survival_runs WHERE uuid = ?').get(ref), n = r?.waves;
    return r ? { names: N(`Survie — vague ${n}`, `Survival — wave ${n}`, `Overleven — golf ${n}`, `Supervivencia — oleada ${n}`), image: require('./survivalData').ARENA.image } : {};
  },
  cave(ref) {
    const b = conn().prepare('SELECT cave_id, stage_id FROM wild_cave_battles WHERE uuid = ?').get(ref);
    const cave = b && require('./wildCaveData').CAVES.find(o => o.id === b.cave_id);
    return cave ? { names: cave.names, detail: cave.stages.find(o => o.id === b.stage_id)?.names, image: cave.images.scene } : {};
  },
};

/**
 * Historique d'XP d'un Digling de ce joueur, du plus récent au plus ancien. null = pas à lui (ou inconnu, retiré, bac à sable).
 * `before` = curseur (id de la dernière ligne vue), `source` = filtre. Total et niveau : état du Digling, jamais la somme des lignes ;
 * `since` = date du premier gain connu si le journal n'explique pas toute l'XP.
 */
function history(userId, uuid, { before, source } = {}) {
  const row = _row(String(uuid ?? ''));
  if (!row || row.owner_id !== userId || row.scope !== 'real' || row.retired_at) return null;
  if (!eligible(row)) return { gains: false, items: [], sources: [], next: null, since: null };
  const c = conn(), src = SOURCES.includes(source) ? source : null, cur = Number.isSafeInteger(Number(before)) && Number(before) > 0 ? Number(before) : null;
  const rows = c.prepare(`SELECT id, source, ref, xp, level_from, level_to, created_at FROM creature_xp_log WHERE creature_uuid = ? AND user_id = ?
    ${src ? 'AND source = ?' : ''} ${cur ? 'AND id < ?' : ''} ORDER BY id DESC LIMIT ?`).all(...[row.uuid, userId, src, cur, HISTORY_PAGE + 1].filter(x => x !== null));
  const page = rows.slice(0, HISTORY_PAGE);
  const all = c.prepare('SELECT source, COUNT(*) n, SUM(xp) xp, MIN(created_at) first FROM creature_xp_log WHERE creature_uuid = ? AND user_id = ? GROUP BY source ORDER BY source').all(row.uuid, userId);
  const known = all.reduce((a, x) => a + x.xp, 0);
  return {
    gains: true, level: row.level, xp: row.xp, max: row.level >= settings().curve.maxLevel,
    items: page.map(r => {
      const { planned, ...ctx } = CONTEXTS[r.source]?.(r.ref) ?? {};
      return { id: r.id, at: r.created_at, source: r.source, xp: r.xp, ...(r.level_to > r.level_from ? { level: r.level_to } : {}), ...(planned > r.xp ? { capped: true } : {}), ...ctx };
    }),
    next: rows.length > HISTORY_PAGE ? page.at(-1).id : null,
    sources: all.map(x => ({ id: x.source, n: x.n })),
    since: all.length && known < row.xp ? all.map(x => x.first).sort()[0] : null, partial: known < row.xp,
  };
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView() {
  const c = conn(), one = (sql, ...a) => c.prepare(sql).get(...a).n, s = settings();
  const name = id => { try { return db.getUserById(id)?.username ?? `#${id}`; } catch (_) { return `#${id}`; } };
  return {
    feature: previews.settings(KEY).mode, settings: s, defaults: DEFAULTS, limits: LIMITS, programs: PROGRAMS,
    table: Array.from({ length: s.curve.maxLevel }, (_, i) => ({ level: i + 1, total: xpFor(i + 1, s.curve), wood: woodAt(i + 1, s.harvest), seed: seedAt(i + 1, s.harvest) })),
    stats: {
      camps: one("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?", TYPE),
      running: one("SELECT COUNT(*) n FROM training_sessions WHERE status = 'active'"), done: one("SELECT COUNT(*) n FROM training_sessions WHERE status = 'done'"),
      coins: one('SELECT COALESCE(SUM(coins), 0) n FROM training_sessions'),
    },
    levels: c.prepare("SELECT level, COUNT(*) n FROM creatures WHERE scope = 'real' AND test = 0 AND retired_at IS NULL GROUP BY level ORDER BY level").all(),
    bySource: c.prepare('SELECT source, COUNT(*) n, SUM(xp) xp FROM creature_xp_log GROUP BY source ORDER BY source').all(),
    recent: c.prepare('SELECT l.*, c.species_id FROM creature_xp_log l JOIN creatures c ON c.uuid = l.creature_uuid ORDER BY l.id DESC LIMIT 30').all()
      .map(r => ({ id: r.id, at: r.created_at, username: name(r.user_id), species: r.species_id, source: r.source, xp: r.xp, from: r.level_from, to: r.level_to })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue214-training-beta-public-2026-12-28',
    note: 'GO du propriétaire du 27/12/2026 (#214 : déploiement public bêta réelle après contrôles, sans validation intermédiaire) + politique bêta #139 : niveaux, XP et camp d\'entraînement ouverts à tous les inscrits' },
];
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_training', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[camp] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[camp] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/** Séances proposées au camp, pour la fiche d'un Digling (#252) ; null = camp fermé. */
function publicPrograms() {
  if (!isPublic()) return null;
  const s = settings();
  return { programs: PROGRAMS.filter(p => s.programs[p.id].enabled).map(p => ({ id: p.id, names: p.names, minutes: s.programs[p.id].minutes, coins: s.programs[p.id].coins, xp: s.programs[p.id].xp })) };
}
module.exports = { publicPrograms, KEY, TYPE, KIND, PROGRAMS, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings, xpFor, levelAt, woodAt,
  progress, preview, grant, expeditionXp, seedAt, seedBonus, yieldFor, sourceOf, caveWon, survivalDone, busyMs, start, collect, stop, cancelFor, buildSec, siteOf, villageView, creatureView, neverGains, history, HISTORY_PAGE, adminView };
