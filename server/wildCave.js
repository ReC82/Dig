'use strict';
/**
 * wildCave.js — Grottes sauvages PvE des Diglings (#184, demande du propriétaire du 25/12/2026, arbitrages du 26/12).
 *
 *   - PARCOURS : une grotte = un NIVEAU (wildCaveData.js) fait d'étapes, chacune un combat gagné contre un Digling de la colonie, puis le
 *     nid. Une étape gagnée l'est pour toujours : ni échec, ni absence, ni changement de créature ne la retire.
 *   - RYTHME : après une victoire, l'étape suivante du même niveau ouvre au bout de `waitMinutes[niveau]` (horloge du serveur, date de la
 *     victoire en base). Le délai suit le compte, pas la créature. Aucun délai après une défaite, avant le nid, ni avant un autre niveau.
 *   - NIVEAUX : recueillir l'œuf d'un niveau ouvre le suivant, une fois. Un niveau sans grotte est annoncé « à venir », jamais jouable.
 *   - COMBAT : wildCaveCombat.js, sans hasard, joué tour par tour par le serveur. Forces des deux camps FIGÉES au départ. Un seul combat à
 *     la fois ; il survit à une coupure ou à un changement d'appareil ; un tour rejoué (double clic, F5) ne compte qu'une fois.
 *   - NID : œuf de l'espèce de la grotte, garanti, réclamé une fois. Seule origine de cette espèce (canal « cave »).
 *   - DRAPEAU `wild_caves` (#131, #139). TEST (tous), privé et pilote = ESSAI ISOLÉ, portée « sandbox » : le joueur entre avec la COPIE de ses
 *     Diglings éclos, ou un Digling prêté s'il n'en a pas. Énergie, parcours, œuf et éclosion d'essai n'existent que dans les tables
 *     wild_cave_* : aucune autre table n'est écrite, la vraie créature n'est ni fatiguée ni immobilisée, rien n'est transféré au réel.
 *     PUBLIC (GO du propriétaire du 27/12/2026) = portée « real » : vrais Diglings, vraie stamina, œuf réel unique par compte et par grotte,
 *     XP de #214. Le parcours réel part de zéro : rien n'est repris de l'essai, dont les lignes sont conservées.
 *     Jamais de pièces, fragments, classement ni bonus de pioche.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const explore   = require('./creatureExplore');
const Combat    = require('./wildCaveCombat');
const Stats     = require('./diglingStats');
const diglingAnim = require('./diglingAnim');   // #185 : Opalisse respire et cligne pendant le combat
const { posesOf, CAVES, LEVELS, TRIAL, KARSTO, PROVISIONAL, VISUALS } = require('./wildCaveData');

const conn = () => db.getDb();
const KEY = 'wild_caves';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const STATS = ['hp', 'atk', 'def', 'shield', 'speed'];
const DEFAULTS = { staminaCost: 15 };
const MIN = 60_000, COPY = 'essai:', LOAN = 'essai:pret';
const LIMITS = { waitMinutes: [0, 10_080], staminaCost: [0, 100], hp: [1, 2000], atk: [1, 200], def: [0, 200], shield: [0, 500], speed: [0, 200], pattern: [1, 8] };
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
    CREATE TABLE IF NOT EXISTS wild_cave_trial_fighters (
      user_id    INTEGER NOT NULL,
      fighter_id TEXT    NOT NULL,
      stamina    INTEGER NOT NULL,
      stamina_ms INTEGER NOT NULL,
      PRIMARY KEY (user_id, fighter_id)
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
  if (!conn().prepare('PRAGMA table_info(wild_cave_progress)').all().some(c => c.name === 'hatched_ms')) conn().exec('ALTER TABLE wild_cave_progress ADD COLUMN hatched_ms INTEGER');
  // Visuels du brouillon : les définitifs remplacent les dessins provisoires, jamais une image choisie dans l'atelier
  for (const [col, k] of [['image', 'creature'], ['egg_image', 'egg']]) {
    conn().prepare(`UPDATE creature_species SET ${col} = ? WHERE id = ? AND catalog_status = 'draft' AND (${col} IS NULL OR ${col} = ?)`).run(VISUALS[k], KARSTO.id, PROVISIONAL[k]);
  }
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, false), reset: uid => _sandbox(uid, true) });
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor ?? null);
}
/** Essai d'un compte (0 = tous) : combats, parcours et énergie effacés ; un œuf de la recette d'avant le 26/12 est retiré de la vue, jamais supprimé. */
function _sandbox(uid, reset) {
  const all = uid === previews.SHARED, args = all ? [] : [uid], one = all ? '' : ' AND user_id = ?';
  let n = 0;
  for (const t of ['wild_cave_battles', 'wild_cave_progress', 'wild_cave_trial_fighters']) {
    const from = `FROM ${t} WHERE ${t === 'wild_cave_trial_fighters' ? '1 = 1' : "scope = 'sandbox'"}${one}`;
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
  const waitMinutes = Object.fromEntries(LEVELS.map(l => [l.level, d.waitMinutes?.[l.level] ?? l.waitMinutes]));
  return { waitMinutes, staminaCost: d.staminaCost ?? DEFAULTS.staminaCost, stages, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const int = (v, [lo, hi], label) => { if (!Number.isSafeInteger(v) || v < lo || v > hi) throw new CaveError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting'); return v; };
  const next = { waitMinutes: before.waitMinutes, staminaCost: before.staminaCost, stages: before.stages };
  for (const [l, v] of Object.entries(input.waitMinutes ?? {})) {
    if (!(l in next.waitMinutes)) throw new CaveError(400, `Niveau inconnu : ${l}.`, 'bad_level');
    next.waitMinutes[l] = int(v, LIMITS.waitMinutes, `Niveau ${l}, minutes entre deux étapes`);
  }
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
  const was = settings(), pick = s => JSON.stringify([s.waitMinutes, s.staminaCost, s.stages]);
  if (pick(was) === pick(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO wild_cave_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    _audit('cave_settings', { from: { waitMinutes: was.waitMinutes, staminaCost: was.staminaCost, stages: was.stages }, to: next }, actor);
  });
  return { changed: true };
}

// ── Parcours ─────────────────────────────────────────────────────────────────────

const _progress = (scope, uid, caveId) => conn().prepare('SELECT * FROM wild_cave_progress WHERE scope = ? AND user_id = ? AND cave_id = ?').get(scope, uid, caveId) ?? null;
const _won = (scope, uid, caveId) => new Set(conn().prepare("SELECT stage_id FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND cave_id = ? AND status = 'won'").all(scope, uid, caveId).map(r => r.stage_id));
const _active = (scope, uid) => conn().prepare("SELECT * FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND status = 'active'").get(scope, uid) ?? null;
const _open = (stage, won) => !won.has(stage.id) && stage.requires.every(id => won.has(id));

/**
 * Délai avant l'étape suivante de cette grotte : dernière victoire + minutes du niveau. Jamais plus long que ce délai (horloge reculée,
 * date absente). `quota_from` : attente levée par le panel, en essai seulement.
 */
function _wait(scope, uid, cave, now, s) {
  const everyMs = s.waitMinutes[cave.level] * MIN;
  const last = conn().prepare("SELECT MAX(COALESCE(ended_ms, started_ms)) t FROM wild_cave_battles WHERE scope = ? AND user_id = ? AND cave_id = ? AND status = 'won'").get(scope, uid, cave.id).t;
  const lifted = scope === 'sandbox' && last != null && (_progress(scope, uid, cave.id)?.quota_from ?? 0) > last;
  const leftMs = last == null || lifted ? 0 : Math.max(0, Math.min(everyMs, last + everyMs - now));
  return { open: leftMs === 0, everyMs, leftMs };
}
/** Un niveau est ouvert quand l'œuf du niveau précédent est recueilli ; le premier l'est toujours. */
const _claimed = (scope, uid, level) => { const c = CAVES.find(x => x.level === level); return !!c && !!_progress(scope, uid, c.id)?.egg_uuid; };
const _levelOpen = (scope, uid, level) => level <= 1 || _claimed(scope, uid, level - 1);

/** Identifiants des créatures qui peuvent entrer. Essai : copie de chaque Digling éclos du joueur, sinon un Digling prêté. */
function _fighters(scope, uid) {
  const trial = scope === 'sandbox';
  const own = conn().prepare(`SELECT uuid FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL${trial ? '' : ' AND test = 0'} ORDER BY hatched_at, uuid`).all(uid).map(r => r.uuid);
  return trial ? (own.length ? own.map(u => COPY + u) : [LOAN]) : own;
}
const _seals = fn => { try { return fn(require('./seals')); } catch (_) { return null; } };
function _fighter(id) {
  const loan = id === LOAN, c = loan ? null : creatures.creature(id.startsWith(COPY) ? id.slice(COPY.length) : id);
  const sp = creatures.speciesView(loan ? TRIAL.loanSpeciesId : c.speciesId, loan || c.test), raw = loan ? sp.stats : c.stats;
  return { loan, level: c?.level ?? 1, names: c?.nickname ? { fr: c.nickname } : sp.names, variant: loan ? 'normal' : c.variant, sp, staminaMax: loan ? TRIAL.staminaMax : c.staminaMax,
    stats: Stats.effective({ birth: raw, level: c?.level ?? 1, sp }),   // #254 : mêmes valeurs que la fiche
    skill: sp.skills.active.find(x => loan || c.skills.active.includes(x.id)) ?? null, loadout: (loan ? null : _seals(s => s.loadoutOf(c.uuid))) ?? {} };   // #232, #255 : compétences choisies ; absente = coup, garde ou talent natal
}
/** #245 : mêmes Diglings et mêmes forces pour l'Épreuve des profondeurs. */
const realFighters = uid => _fighters('real', uid);
/** Énergie d'essai d'une copie : pleine à la première entrée, remonte seule, sans lien avec la vraie créature. */
function _trialStamina(uid, id, now) {
  const max = _fighter(id).staminaMax, r = conn().prepare('SELECT stamina, stamina_ms FROM wild_cave_trial_fighters WHERE user_id = ? AND fighter_id = ?').get(uid, id);
  return { max, ...explore.staminaAt({ stamina: r?.stamina ?? max, staminaMax: max, staminaMs: r?.stamina_ms ?? now }, TRIAL.staminaPerHour, now) };
}
function _restOf(scope, uid, id, cost, now) {
  if (scope === 'real') return explore.restOf(id, cost, now);
  const st = _trialStamina(uid, id, now), tired = st.value < cost;
  return { stamina: st.value, staminaMax: st.max, state: tired ? 'tired' : 'ready', readyInMs: tired ? Math.max(0, Math.ceil((cost - st.value) * 60 * MIN / TRIAL.staminaPerHour) - (now - st.anchorMs)) : 0 };
}
/** Débite l'énergie d'un combat, dans la transaction de l'appelant. */
function _spend(scope, uid, id, cost, now) {
  if (scope === 'real') return explore.spendForCave(id, cost, now);
  const st = _trialStamina(uid, id, now);
  if (st.value < cost) throw new CaveError(409, 'Ta créature d\'essai doit se reposer.', 'tired', { stamina: st.value, need: cost });
  conn().prepare('INSERT INTO wild_cave_trial_fighters (user_id, fighter_id, stamina, stamina_ms) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, fighter_id) DO UPDATE SET stamina = excluded.stamina, stamina_ms = excluded.stamina_ms')
    .run(uid, id, st.value - cost, Math.round(st.anchorMs));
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
    if (!_levelOpen(scope, userId, cave.level)) throw new CaveError(409, 'Termine d\'abord le niveau précédent.', 'level_locked');
    const now = _now(), s = settings(), won = _won(scope, userId, cave.id);
    if (won.has(stage.id)) throw new CaveError(409, 'Étape déjà gagnée.', 'stage_won');
    if (!_open(stage, won)) throw new CaveError(409, 'Gagne d\'abord l\'étape précédente.', 'stage_locked');
    const w = _wait(scope, userId, cave, now, s);
    if (!w.open) throw new CaveError(409, 'La colonie se repose : la prochaine étape n\'est pas encore ouverte.', 'resting', { waitMs: w.leftMs });
    const uuid = String(body.creatureUuid ?? '');
    if (!_fighters(scope, userId).includes(uuid)) throw new CaveError(404, 'Créature introuvable.', 'not_found');
    _spend(scope, userId, uuid, s.staminaCost, now);
    const f = _fighter(uuid), foe = { ...s.stages[cave.id][stage.id], typeId: creatures.speciesView(cave.speciesId, true).typeId };
    const me = { ...f.stats, typeId: f.sp.typeId, ...(_seals(x => x.fightOf(f.loadout)) ?? {}) };   // #232, #255 : effets figés avec le combat
    const id = crypto.randomUUID();
    conn().prepare(`INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, state, params, stamina_cost, started_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, scope, userId, cave.id, stage.id, uuid, req, JSON.stringify(Combat.begin(me, foe)), JSON.stringify({ me, foe, rules: Combat.RULES, version: s.version, ...(f.loadout.sealsVersion !== undefined && { sealsVersion: f.loadout.sealsVersion }) }), s.staminaCost, now);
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
    if (body.action === 'skill' && !Combat.ready(st, p.me)) throw new CaveError(409, 'Compétence en recharge.', 'cooldown');
    const now = _now(), r = Combat.play(st, body.action, p.me, p.foe, p.rules), out = r.state.outcome;
    conn().prepare('UPDATE wild_cave_battles SET state = ?, status = ?, ended_ms = ? WHERE id = ?').run(JSON.stringify(r.state), out ?? 'active', out ? now : null, b.id);
    if (out) _log(userId, `creature_cave_${out}`, b);
    const gain = out === 'won' ? require('./training').caveWon(userId, b) : null;   // #214 : vraies grottes seulement
    return { events: r.events, outcome: out, stage: b.stage_id, ...(gain ? { gain } : {}) };
  });
}

/** Quitte le combat : étape à refaire, rien d'autre de perdu que la stamina déjà dépensée. */
function leave(userId, body = {}) {
  const scope = _must(userId);
  const r = conn().prepare("UPDATE wild_cave_battles SET status = 'left', ended_ms = ? WHERE uuid = ? AND scope = ? AND user_id = ? AND status = 'active'").run(_now(), String(body.battleUuid ?? ''), scope, userId);
  return { left: r.changes === 1 };
}
/** Journal du joueur : combats réels seulement, un essai ne laisse aucune trace hors de ses tables. */
function _log(uid, kind, b) {
  if (b.scope !== 'real') return;
  try { db.logUserEvent(uid, kind, { cave: b.cave_id, stage: b.stage_id, creature: b.creature_uuid }); } catch (_) { /* journal facultatif */ }
}

/** Réclame l'œuf du nid : toutes les étapes gagnées, une seule fois par parcours. Rejouer renvoie le même œuf. */
function claim(userId, body = {}) {
  const scope = _must(userId), cave = _cave(body.caveId);
  if (!cave) throw new CaveError(404, 'Grotte inconnue.', 'bad_cave');
  return db.runTransaction(() => {
    const p = _progress(scope, userId, cave.id);
    if (p?.egg_uuid) return { duplicate: true, eggUuid: p.egg_uuid };
    const won = _won(scope, userId, cave.id);
    if (!cave.stages.every(s => won.has(s.id))) throw new CaveError(409, 'Le nid est encore gardé.', 'nest_guarded');
    // Essai : œuf fictif, connu du seul parcours. Réel : une clé par compte et par grotte, à vie.
    const egg = scope === 'sandbox' ? { uuid: COPY + crypto.randomUUID() }
      : creatures.mintEgg({ scope: 'real', userId, editionId: cave.editionId, channel: 'cave', mintKey: `cave:${cave.id}:${userId}`, provenance: { source: 'wild_cave', cave: cave.id, level: cave.level, stages: cave.stages.length } });
    if (!egg) throw new CaveError(409, 'Œuf indisponible pour le moment : ton parcours est conservé.', 'egg_unavailable');
    conn().prepare(`INSERT INTO wild_cave_progress (scope, user_id, cave_id, claimed_ms, egg_uuid) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(scope, user_id, cave_id) DO UPDATE SET claimed_ms = excluded.claimed_ms, egg_uuid = excluded.egg_uuid`).run(scope, userId, cave.id, _now(), egg.uuid);
    return { duplicate: false, eggUuid: egg.uuid };
  });
}

/** Essai seulement : fait éclore l'œuf d'essai sur place. Rien ne rejoint l'incubateur, le bestiaire ni la collection. */
function hatch(userId, body = {}) {
  const scope = _must(userId), cave = _cave(body.caveId);
  if (!cave) throw new CaveError(404, 'Grotte inconnue.', 'bad_cave');
  if (scope !== 'sandbox') throw new CaveError(409, 'L\'œuf éclot dans un incubateur.', 'use_incubator');
  if (!_progress(scope, userId, cave.id)?.egg_uuid) throw new CaveError(409, 'Aucun œuf à faire éclore.', 'no_egg');
  const r = conn().prepare("UPDATE wild_cave_progress SET hatched_ms = ? WHERE scope = 'sandbox' AND user_id = ? AND cave_id = ? AND hatched_ms IS NULL").run(_now(), userId, cave.id);
  return { duplicate: r.changes === 0 };
}

// ── Lien avec les expéditions ────────────────────────────────────────────────────

/** Vrai si la vraie créature est au combat (une copie d'essai porte un autre identifiant et ne la bloque jamais). Grottes fermées pour ce compte : jamais, un combat suspendu ne bloque pas une expédition. */
function isFighting(creatureUuid) {
  const b = conn().prepare("SELECT scope, user_id FROM wild_cave_battles WHERE creature_uuid = ? AND status = 'active'").get(creatureUuid);
  return !!b && b.scope === 'real' && scopeOf(b.user_id) === 'real';
}
/** Créature retirée (remise à zéro de sa recette) : combat annulé. */
function cancelFor(creatureUuid) {
  return conn().prepare("UPDATE wild_cave_battles SET status = 'cancelled', ended_ms = ? WHERE creature_uuid = ? AND status = 'active'").run(_now(), creatureUuid).changes;
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const _looks = me => _seals(s => s.looksOf(me)) ?? { ability: null, strike: null, cover: null };
function _battleView(b) {
  if (!b) return null;
  const st = _json(b.state), p = _json(b.params), f = _fighter(b.creature_uuid), looks = _looks(p.me);
  return { uuid: b.uuid, caveId: b.cave_id, stageId: b.stage_id, turn: st.turn, creatureUuid: b.creature_uuid, cooldown: st.cooldown, cds: st.cds ?? null, status: Combat.statusOf(st),
    me: { ...p.me, left: st.hp, shieldLeft: st.shield, names: f.names, image: f.sp.image, icon: f.sp.icon, color: f.sp.color, ...looks, skill: looks.ability?.names ?? f.skill?.names ?? null,
      facing: f.sp.facing, skillId: p.me.ability?.id ?? f.skill?.id ?? null, anim: diglingAnim.forCreature(f.sp, { mode: creatures.settings().anim.mode, test: b.scope === 'sandbox' }) },   // #198 : rendu seulement
    foe: { ...Object.fromEntries(STATS.map(k => [k, p.foe[k]])), left: st.foeHp, shieldLeft: st.foeShield },
    forecast: Combat.forecast(st, p.me, p.foe, p.rules) };
}

/** Niveaux connus : grotte jouable, ou annonce « à venir » (`caveId` null). `state` : locked | open | done | coming. */
function _levels(scope, uid, s) {
  return LEVELS.map(({ level }) => {
    const cave = CAVES.find(c => c.level === level), open = _levelOpen(scope, uid, level);
    return { level, caveId: cave?.id ?? null, everyMs: s.waitMinutes[level] * MIN, state: !open ? 'locked' : !cave ? 'coming' : _claimed(scope, uid, level) ? 'done' : 'open' };
  });
}
/** Pastille du joueur (#139) : tout essai isolé se dit TEST, y compris pour un compte de mise au point. */
const _modeOf = (scope, uid) => (scope === 'sandbox' ? 'test' : previews.playerMode(KEY, uid));

function playerView(userId) {
  const scope = _must(userId), now = _now(), s = settings(), battle = _active(scope, userId);
  const caves = CAVES.map(cave => {
    const won = _won(scope, userId, cave.id), p = _progress(scope, userId, cave.id), foe = creatures.speciesView(cave.speciesId, true);
    const done = cave.stages.every(x => won.has(x.id));
    return { id: cave.id, names: cave.names, level: cave.level, unlocked: _levelOpen(scope, userId, cave.level), images: cave.images, won: won.size, total: cave.stages.length, pct: Math.round(100 * won.size / cave.stages.length),
      colony: { names: foe.names, image: foe.image, icon: foe.icon, color: foe.color, typeId: foe.typeId, facing: foe.facing, poses: posesOf(foe.image) }, eggImage: foe.eggImage,
      stages: cave.stages.map(x => ({ id: x.id, names: x.names, level: x.level, guardian: !!x.guardian, state: won.has(x.id) ? 'won' : _open(x, won) ? 'open' : 'locked' })),
      wait: _wait(scope, userId, cave, now, s), nest: { open: done, claimed: !!p?.egg_uuid, hatched: !!p?.hatched_ms } };
  });
  return { test: scope === 'sandbox', mode: _modeOf(scope, userId), nowMs: now, staminaCost: s.staminaCost, caves, levels: _levels(scope, userId, s), battle: _battleView(battle),
    seals: scope === 'real' ? _seals(x => x.playerView(userId)) : null,   // #232 : choix de la capacité avant le combat
    fighters: _fighters(scope, userId).map(uuid => {
      const f = _fighter(uuid);
      return { uuid, loan: f.loan, names: f.names, image: f.sp.image, icon: f.sp.icon, color: f.sp.color, variant: f.variant, stats: f.stats, skill: f.skill?.names ?? null, ..._looks(f.loadout), ..._restOf(scope, userId, uuid, s.staminaCost, now) };
    }) };
}
/** Résumé pour l'entrée de la page des Diglings : niveau en cours, sinon le dernier terminé ; null = fermé pour ce compte. */
function summary(userId) {
  const scope = scopeOf(userId);
  if (!scope) return null;
  const open = CAVES.filter(c => _levelOpen(scope, userId, c.level)), c = open.find(x => !_claimed(scope, userId, x.level)) ?? open[open.length - 1];
  const won = _won(scope, userId, c.id), p = _progress(scope, userId, c.id), w = _wait(scope, userId, c, _now(), settings()), left = won.size < c.stages.length;
  return { names: c.names, level: c.level, image: c.images.scene, pct: Math.round(100 * won.size / c.stages.length), battle: !!_active(scope, userId),
    ready: left && w.open, waitMs: left ? w.leftMs : 0, egg: !left && !p?.egg_uuid, done: !!p?.egg_uuid, test: scope === 'sandbox', mode: _modeOf(scope, userId) };
}

// ── Administration ───────────────────────────────────────────────────────────────

/** Essai : lève l'attente en cours d'un compte, sans toucher à l'horloge ni au parcours. Refusé en réel. */
function skipWait(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  if (scopeOf(uid) !== 'sandbox' || !db.getUserById(uid)) throw new CaveError(409, 'Ce compte n\'est pas en essai des grottes.', 'not_sandbox');
  return db.runTransaction(() => {
    const now = _now();
    for (const c of CAVES) conn().prepare(`INSERT INTO wild_cave_progress (scope, user_id, cave_id, quota_from) VALUES ('sandbox', ?, ?, ?)
      ON CONFLICT(scope, user_id, cave_id) DO UPDATE SET quota_from = excluded.quota_from`).run(uid, c.id, now + 1);
    _audit('cave_skip_wait', { userId: uid }, actor);
    return { skipped: true };
  });
}

/** Comptes montrés au panel : les listes, puis les derniers joueurs entrés dans une grotte. */
function _accounts(f, max = 30) {
  const recent = conn().prepare('SELECT user_id FROM wild_cave_battles GROUP BY user_id ORDER BY MAX(id) DESC LIMIT ?').all(max).map(r => r.user_id);
  return [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : []), ...recent])];
}
function adminView() {
  const f = previews.settings(KEY), name = id => db.getUserById(id)?.username ?? `#${id}`;
  return { feature: f.mode, settings: settings(), limits: LIMITS, levels: LEVELS.map(l => ({ level: l.level, cave: CAVES.find(c => c.level === l.level)?.names.fr ?? null })), intents: Combat.INTENTS,
    caves: CAVES.map(c => ({ id: c.id, name: c.names.fr, stages: c.stages.map(s => ({ id: s.id, name: s.names.fr, level: s.level })) })),
    accounts: _accounts(f).map(id => {
      const scope = scopeOf(id), v = scope ? playerView(id) : null;
      return { id, username: name(id), sandbox: scope === 'sandbox', caves: v ? v.caves.map(c => ({ id: c.id, won: c.won, total: c.total, waitMs: c.wait.leftMs, claimed: c.nest.claimed, hatched: c.nest.hatched })) : [], fighters: v ? v.fighters.length : 0 };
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

/**
 * GO du propriétaire du 26/12/2026 (#184, 15:15 et 15:41) : essai gratuit et isolé pour tous les inscrits, une seule fois. Un OFF fait au panel
 * est respecté. Parcours de recette existants (étapes déjà gagnées) conservés tels quels.
 */
const TRIAL_OPENING = { id: 'issue184-wild-caves-free-test-2026-12-26',
  note: 'GO du propriétaire du 26/12/2026 (#184) : grottes ouvertes à tous les inscrits en TEST gratuit isolé, 1 h entre deux étapes au niveau 1 ; aucune ouverture réelle' };
function applyTrialOpening(d = TRIAL_OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = s.mode === 'private' || s.mode === 'pilot' || (s.mode === 'off' && s.updatedAt == null);
      if (open) previews.updateSettings(KEY, { mode: 'test', note: d.note }, { actor });
      const out = { [KEY]: open ? 'test' : `inchangé (${s.mode})` };
      _audit('owner_decision', { id: d.id, old: s.mode, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_wild_caves', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[grottes] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[grottes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/**
 * GO du propriétaire du 27/12/2026 (#184) : progression réelle pour tous, niveaux 1 et 2, une seule fois. Espèces, éditions et drapeau s'ouvrent
 * ensemble ou pas du tout (nouvel essai au démarrage suivant). Un OFF fait au panel est respecté.
 */
const REAL_OPENING = { id: 'issue184-wild-caves-real-2026-12-28',
  note: 'GO du propriétaire du 27/12/2026 (#184) : grottes en progression réelle pour tous, niveaux 1 et 2, un œuf exclusif par compte et par grotte, rien repris de l\'essai' };
function applyRealOpening(d = REAL_OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = ['private', 'pilot', 'test'].includes(s.mode);
      const out = { editions: creatures.publishCaves184(d) };
      if (open) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      out[KEY] = open ? 'public' : `inchangé (${s.mode})`;
      _audit('owner_decision', { id: d.id, old: s.mode, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_wild_caves', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[grottes] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[grottes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}
const isPublic = () => previews.settings(KEY).mode === 'public';

module.exports = { KEY, REAL_OPENING, applyRealOpening, isPublic, DEFAULTS, LIMITS, OWNER_DECISIONS, TRIAL_OPENING, CaveError, init, applyOwnerDecisions, applyTrialOpening, scopeOf, settings, updateSettings, start, turn, leave, claim, hatch, isFighting, cancelFor, realFighters, fighterOf: _fighter,
  playerView, summary, skipWait, adminView, _setNow };
