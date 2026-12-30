'use strict';
/**
 * survival.js — Épreuve des profondeurs, mode Survie des Diglings (#245, GO du propriétaire du 29/12/2026). Mode `survival` des Épreuves (challenges.js).
 *
 *   - ÉPREUVE : un Digling, des vagues sans attente, jusqu'à la défaite ou l'arrêt choisi. Règles pures : survivalCore.js, moteur des grottes. Forces, talent,
 *     faune, barème : figés au départ dans `params`. Une seule épreuve en cours par compte ; fermer le jeu la suspend, sans limite de temps ni pénalité.
 *   - TOUR REJOUÉ : l'appel porte la vague et le tour vus ; en retard (double clic, second appareil) → 409 et la vue actuelle, rien n'est rejoué.
 *   - ENTRÉE : une épreuve gratuite par jour, puis en gemmes (#260, challengePlays.js), en plus de la stamina.
 *   - STAMINA : débitée une fois au départ (creatureExplore.spendForCave). Le Digling est occupé jusqu'à la fin : ni expédition, ni grotte, ni camp.
 *   - RÉCOMPENSES, versées à la FIN (défaite ou arrêt), même transaction : seuils du jour (clé primaire compte + jour de Bruxelles + vague) → XP et ressources ;
 *     premières victoires (clé primaire compte + vague) → sceau, sur preuve du record. Sceaux fermés : le lot attend et sera versé une fois.
 *   - RECORD : meilleur nombre de vagues gagnées, lu dans `survival_runs` (jamais supprimées).
 *   - DRAPEAU `survival` (#131) : OFF = mode absent, Digling libéré tant que c'est fermé, épreuve en cours et records conservés. Privé/pilote : RÉEL pour les comptes listés.
 * Aucun effet sur le minage, le classement, les pièces, gemmes, fragments, œufs ni les grottes.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const monuments = require('./monuments');
const explore   = require('./creatureExplore');
const caves     = require('./wildCave');
const Combat    = require('./wildCaveCombat');
const Core      = require('./survivalCore');
const stats     = require('./diglingStats');
const { posesOf } = require('./wildCaveData');
const { ARENA, FAUNA, POOL_MAX, DEFAULTS, REWARD_ITEMS, LIMITS } = require('./survivalData');
const { dayOf, dayEnd } = require('./filons');
const plays     = require('./challengePlays');

const KEY = 'survival', REQ_RE = /^[A-Za-z0-9_-]{8,64}$/, HISTORY = 5;
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class SurvivalError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS survival_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS survival_runs (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid          TEXT    NOT NULL UNIQUE,
      user_id       INTEGER NOT NULL,
      creature_uuid TEXT    NOT NULL,
      request_id    TEXT    NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'lost', 'left', 'capped', 'cancelled')),
      waves         INTEGER NOT NULL DEFAULT 0,
      state         TEXT    NOT NULL,
      params        TEXT    NOT NULL,
      stamina_cost  INTEGER NOT NULL,
      started_ms    INTEGER NOT NULL,
      ended_ms      INTEGER,
      result        TEXT,
      UNIQUE (user_id, request_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_survival_active ON survival_runs (user_id) WHERE status = 'active';
    CREATE INDEX IF NOT EXISTS idx_survival_creature ON survival_runs (creature_uuid) WHERE status = 'active';
    CREATE INDEX IF NOT EXISTS idx_survival_best ON survival_runs (user_id, waves);
    CREATE TABLE IF NOT EXISTS survival_tiers (
      user_id  INTEGER NOT NULL,
      day      TEXT    NOT NULL,
      wave     INTEGER NOT NULL,
      run_uuid TEXT    NOT NULL,
      reward   TEXT    NOT NULL,
      PRIMARY KEY (user_id, day, wave)
    );
    CREATE TABLE IF NOT EXISTS survival_firsts (
      user_id    INTEGER NOT NULL,
      wave       INTEGER NOT NULL,
      seal_id    TEXT    NOT NULL,
      granted_ms INTEGER NOT NULL,
      PRIMARY KEY (user_id, wave)
    );
    CREATE TRIGGER IF NOT EXISTS trg_survival_runs_no_delete BEFORE DELETE ON survival_runs BEGIN SELECT RAISE(ABORT, 'Épreuves conservées (#245)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_survival_runs_frozen BEFORE UPDATE OF uuid, user_id, creature_uuid, request_id, params, stamina_cost, started_ms ON survival_runs
      BEGIN SELECT RAISE(ABORT, 'Épreuve figée au départ (#245)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_survival_runs_final BEFORE UPDATE ON survival_runs WHEN old.status != 'active' BEGIN SELECT RAISE(ABORT, 'Épreuve terminée : résultat définitif (#245)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_survival_tiers_no_delete BEFORE DELETE ON survival_tiers BEGIN SELECT RAISE(ABORT, 'Seuils payés conservés (#245)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_survival_firsts_no_delete BEFORE DELETE ON survival_firsts BEGIN SELECT RAISE(ABORT, 'Premières victoires conservées (#245)'); END;
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Ouvert à ce compte : drapeau, Diglings réels ET inventaire réel (les récompenses y vont). */
function open(userId) {
  try { const inv = previews.access('inventory', userId); return previews.access(KEY, userId).allowed === true && creatures.realAccess(userId) && inv.allowed && !inv.sandbox; } catch (_) { return false; }
}
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function _must(userId) { if (!open(userId)) throw new SurvivalError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM survival_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { staminaCost: d.staminaCost ?? DEFAULTS.staminaCost, rules: { ...DEFAULTS.rules, ...d.rules, foe: { ...DEFAULTS.rules.foe, ...d.rules?.foe }, boss: { ...DEFAULTS.rules.boss, ...d.rules?.boss } },
    tiers: d.tiers ?? DEFAULTS.tiers, firsts: d.firsts ?? DEFAULTS.firsts, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Barème du panel : vaut pour les épreuves lancées ensuite. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const { version: _v, updatedAt: _a, updatedBy: _b, ...was } = settings(), next = structuredClone(was);
  const bad = m => { throw new SurvivalError(400, m, 'bad_setting'); };
  const num = (v, [lo, hi], label, whole = true) => { if (typeof v !== 'number' || !Number.isFinite(v) || (whole && !Number.isInteger(v)) || v < lo || v > hi) bad(`${label} : ${whole ? 'entier' : 'nombre'} entre ${lo} et ${hi}.`); return v; };
  const rising = (list, max, label, fn) => {
    if (!Array.isArray(list) || list.length > max) bad(`${label} : ${max} lignes au plus.`);
    const out = list.map(x => ({ wave: num(x?.wave, LIMITS.wave, `${label}, vague`), ...fn(x) }));
    if (out.some((x, i) => i && x.wave <= out[i - 1].wave)) bad(`${label} : vagues croissantes, sans doublon.`);
    return out;
  };
  if (input.staminaCost !== undefined) next.staminaCost = num(input.staminaCost, LIMITS.staminaCost, 'Coût en stamina');
  for (const [k, v] of Object.entries(input.rules ?? {})) {
    if (k === 'foe') for (const [s, x] of Object.entries(v ?? {})) {
      if (!LIMITS.foe[s] || !Array.isArray(x) || x.length !== 2) bad(`Adversaire : réglage inconnu « ${s} ».`);
      next.rules.foe[s] = x.map((n, i) => num(n, LIMITS.foe[s][i], `Adversaire, ${s}`, false));
    } else if (k === 'boss') for (const [s, x] of Object.entries(v ?? {})) { if (!LIMITS.boss[s]) bad(`Gardien : réglage inconnu « ${s} ».`); next.rules.boss[s] = num(x, LIMITS.boss[s], `Gardien, ${s}`, false); }
    else if (Object.hasOwn(LIMITS.rules, k)) next.rules[k] = num(v, LIMITS.rules[k], k); else bad(`Règle inconnue : ${String(k).slice(0, 40)}.`);
  }
  if (input.tiers !== undefined) next.tiers = rising(input.tiers, LIMITS.tiers, 'Seuils du jour', x => ({ xp: num(x.xp, LIMITS.xp, 'XP'), items: Object.fromEntries(Object.entries(x.items ?? {}).map(([k, q]) => {
    if (!REWARD_ITEMS.includes(k)) bad(`Ressource inconnue : ${String(k).slice(0, 40)}.`); return [k, num(q, LIMITS.qty, k)];
  }).filter(([, q]) => q)) }));
  if (input.firsts !== undefined) next.firsts = rising(input.firsts, LIMITS.firsts, 'Premières victoires', x => { if (!_seals(s => s.info(String(x.sealId)))) bad(`Sceau inconnu : ${String(x.sealId).slice(0, 40)}.`); return { sealId: String(x.sealId) }; });
  if (JSON.stringify(was) === JSON.stringify(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO survival_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run('survival_settings', JSON.stringify({ from: was, to: next }), actor);
  });
  return { changed: true };
}

// ── Épreuve ──────────────────────────────────────────────────────────────────────

const _seals = fn => { try { return fn(require('./seals')); } catch (_) { return null; } };
const _active = uid => conn().prepare("SELECT * FROM survival_runs WHERE user_id = ? AND status = 'active'").get(uid) ?? null;
const best = uid => conn().prepare('SELECT COALESCE(MAX(waves), 0) n FROM survival_runs WHERE user_id = ?').get(uid).n;

/** Adversaires possibles : faune commune et espèces déjà obtenues par ce joueur, sans celle du Digling engagé. */
function _pool(uid, own) {
  const mine = conn().prepare("SELECT species_id s, MIN(hatched_at) t FROM creatures WHERE scope = 'real' AND owner_id = ? AND test = 0 AND retired_at IS NULL GROUP BY species_id ORDER BY t, s").all(uid).map(r => r.s);
  const seen = [...new Set([...FAUNA, ...mine])].filter(id => { try { return id !== own && !!creatures.speciesView(id, true).image; } catch (_) { return false; } });
  return (seen.length ? seen : FAUNA.filter(id => id !== own)).slice(0, POOL_MAX);   // catalogue sans illustration : l'icône de l'espèce suffit
}

/** Commence une épreuve. Même clé de requête = même épreuve, stamina débitée une fois. */
function start(userId, body = {}, { mayWrite } = {}) {
  _must(userId);
  const req = String(body.requestId ?? '');
  if (!REQ_RE.test(req)) throw new SurvivalError(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    if (conn().prepare('SELECT 1 FROM survival_runs WHERE user_id = ? AND request_id = ?').get(userId, req)) return { duplicate: true, paid: plays.receipt(userId, KEY, req) };
    if (_active(userId)) throw new SurvivalError(409, 'Une épreuve est déjà en cours.', 'run_active');
    const uuid = String(body.creatureUuid ?? ''), now = _now(), s = settings();
    if (!caves.realFighters(userId).includes(uuid)) throw new SurvivalError(404, 'Créature introuvable.', 'not_found');
    const paid = plays.begin(userId, KEY, { requestId: req, quote: body.quote, slot: uuid, mayWrite, now });
    explore.spendForCave(uuid, s.staminaCost, now);   // refuse aussi : camp, expédition, grotte
    const f = caves.fighterOf(uuid), pool = _pool(userId, f.sp.id), rules = { ...s.rules, combat: Combat.RULES };
    const me = Core.fighter({ stats: f.stats, level: stats.settings().enabled ? 1 : f.level, typeId: f.sp.typeId, loadout: _seals(x => x.fightOf(f.loadout)) ?? {} }, rules);   // #254 : niveau déjà compris dans f.stats
    conn().prepare('INSERT INTO survival_runs (uuid, user_id, creature_uuid, request_id, state, params, stamina_cost, started_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), userId, uuid, req, JSON.stringify(Core.begin(me, rules, pool)), JSON.stringify({ me, level: f.level, speciesId: f.sp.id, rules, tiers: s.tiers, pool, version: s.version, ...(f.loadout.sealsVersion !== undefined && { sealsVersion: f.loadout.sealsVersion }) }), s.staminaCost, now);
    _firsts(userId, now);   // lot resté en attente (sceaux fermés, seuil ajouté depuis)
    return { duplicate: false, paid };
  });
}
/** Épreuve en cours du joueur, vue à jour exigée. */
function _mine(userId, body) {
  const r = conn().prepare('SELECT * FROM survival_runs WHERE uuid = ? AND user_id = ?').get(String(body.runUuid ?? ''), userId);
  if (!r) throw new SurvivalError(404, 'Épreuve introuvable.', 'no_run');
  if (r.status !== 'active') throw stale();
  return { row: r, run: _json(r.state), p: _json(r.params) };
}
const stale = () => new SurvivalError(409, 'Déjà joué : vue actualisée.', 'stale');
function _save(userId, { row, p }, run) {
  if (run.phase !== 'over') { conn().prepare('UPDATE survival_runs SET state = ?, waves = ? WHERE id = ?').run(JSON.stringify(run), run.cleared, row.id); return null; }
  const now = _now(), before = conn().prepare('SELECT COALESCE(MAX(waves), 0) n FROM survival_runs WHERE user_id = ? AND id != ?').get(userId, row.id).n, day = dayOf(now), items = {};
  let xp = 0;
  const reached = [];
  for (const t of p.tiers) {
    if (run.cleared < t.wave || conn().prepare('INSERT OR IGNORE INTO survival_tiers (user_id, day, wave, run_uuid, reward) VALUES (?, ?, ?, ?, ?)').run(userId, day, t.wave, row.uuid, JSON.stringify({ xp: t.xp, items: t.items })).changes !== 1) continue;
    reached.push(t.wave); xp += t.xp;
    for (const [k, q] of Object.entries(t.items)) items[k] = (items[k] ?? 0) + q;
  }
  for (const [k, q] of Object.entries(items)) monuments.adjustStock('real', userId, k, q, { kind: 'survival', ref: `survival:${row.uuid}` });
  const gain = xp ? require('./training').survivalDone(userId, row.creature_uuid, row.uuid, xp) : null;
  // Le nombre de vagues est écrit avant les premières victoires : elles se lisent dans le record
  conn().prepare('UPDATE survival_runs SET waves = ? WHERE id = ?').run(run.cleared, row.id);
  const result = { waves: run.cleared, end: run.end, record: Math.max(before, run.cleared), isRecord: run.cleared > before, tiers: reached, gain, items: Object.entries(items).map(([item, qty]) => ({ item, qty })), seals: _firsts(userId, now) };
  conn().prepare('UPDATE survival_runs SET state = ?, status = ?, ended_ms = ?, result = ? WHERE id = ?').run(JSON.stringify(run), run.end, now, JSON.stringify(result), row.id);
  try { db.logUserEvent(userId, 'survival_end', { run: row.uuid, creature: row.creature_uuid, waves: run.cleared, end: run.end, tiers: reached, xp: gain?.xp ?? 0 }); } catch (_) { /* journal facultatif */ }
  return result;
}
/** Premières victoires dues d'après le record, versées une fois. Sceaux fermés ou en pause : le lot reste dû. */
function _firsts(userId, now) {
  const top = best(userId), out = [];
  for (const f of settings().firsts) {
    if (top < f.wave || conn().prepare('SELECT 1 FROM survival_firsts WHERE user_id = ? AND wave = ?').get(userId, f.wave)) continue;
    const given = _seals(s => (s.open(userId) && s.settings().seals[f.sealId]?.enabled ? s : null));
    if (!given) continue;
    const g = given.grant(userId, f.sealId, 'survival', `first:${userId}:${f.wave}`, { wave: f.wave });
    conn().prepare('INSERT INTO survival_firsts (user_id, wave, seal_id, granted_ms) VALUES (?, ?, ?, ?)').run(userId, f.wave, f.sealId, now);
    out.push({ wave: f.wave, sealId: f.sealId, qty: g.qty });
  }
  return out;
}

/** Joue un tour : `wave` et `turn` vus par le joueur. */
function turn(userId, body = {}) {
  _must(userId);
  if (!Combat.ACTIONS.includes(body.action)) throw new SurvivalError(400, 'Action inconnue.', 'bad_action');
  return db.runTransaction(() => {
    const x = _mine(userId, body), { run, p } = x;
    if (run.phase !== 'fight' || body.wave !== run.wave || body.turn !== run.combat.turn) throw stale();
    if (body.action === 'skill' && !Combat.ready(run.combat, p.me)) throw new SurvivalError(409, 'Compétence en recharge.', 'cooldown');
    const r = Core.act(run, body.action, p.me, p.rules, p.pool);
    _save(userId, x, r.run);
    return { events: r.events, won: r.won, over: r.run.phase === 'over' };
  });
}
/** Vague suivante, avec le choix s'il y en a un. */
function next(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const x = _mine(userId, body), { run, p } = x;
    if (!['next', 'choice'].includes(run.phase) || body.wave !== run.wave) throw stale();
    const choice = body.choice ?? null;
    if ((run.phase === 'choice') !== ['heal', 'shield'].includes(choice)) throw new SurvivalError(400, 'Choix invalide.', 'bad_choice');
    _save(userId, x, Core.next(run, choice, p.me, p.rules));
    return {};
  });
}
/** Termine l'épreuve : les vagues gagnées comptent, leurs seuils sont payés. */
function end(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => { const x = _mine(userId, body); _save(userId, x, Core.stop(x.run)); return { over: true }; });
}

// ── Lien avec les autres activités ──────────────────────────────────────────────

/** Vrai si ce Digling est engagé. Mode fermé pour ce compte : jamais, une épreuve suspendue ne bloque rien. */
function isFighting(creatureUuid) {
  const r = conn().prepare("SELECT user_id FROM survival_runs WHERE creature_uuid = ? AND status = 'active'").get(creatureUuid);
  return !!r && open(r.user_id);
}
/** Créature retirée du jeu : épreuve annulée, sans récompense. */
const cancelFor = uuid => conn().prepare("UPDATE survival_runs SET status = 'cancelled', ended_ms = ? WHERE creature_uuid = ? AND status = 'active'").run(_now(), uuid).changes;

// ── Vues ─────────────────────────────────────────────────────────────────────────

const _look = id => { const s = creatures.speciesView(id, true); return { names: s.names, image: s.image, icon: s.icon, color: s.color, typeId: s.typeId, facing: s.facing, poses: posesOf(s.image) }; };
/** Vue d'une épreuve en cours, commune au réel et à l'essai. `who` : apparence du Digling. La scène reprend le contrat des grottes (DigWildCave.fight). */
function runView({ uuid, run, me, rules, who }) {
  const c = run.combat, foe = run.foe, look = _look(foe.speciesId), looks = _seals(s => s.looksOf(me)) ?? { ability: null, strike: null, cover: null }, ability = looks.ability, fight = run.phase === 'fight';
  return { uuid, wave: run.wave, cleared: run.cleared, phase: run.phase, danger: Core.danger(run, me, rules), boons: run.phase === 'choice' ? Core.boons(me, rules) : null, bossEvery: rules.bossEvery,
    me: { names: who.names, image: who.image, icon: who.icon, left: c.hp, hp: me.hp, shieldLeft: c.shield, cooldown: c.cooldown },
    foe: { ...look, wave: fight ? run.wave : run.wave + 1, boss: foe.boss, hp: foe.hp, atk: Combat.damage(foe.atk, me.def, 1), shield: foe.shield },
    cave: { id: ARENA.id, images: { arena: ARENA.image }, colony: look, stages: [{ id: 'vague', level: run.wave, guardian: foe.boss }] },
    battle: !fight ? null : { uuid: `${uuid}:${run.wave}`, stageId: 'vague', turn: c.turn, cooldown: c.cooldown, cds: c.cds ?? null, status: Combat.statusOf(c),
      me: { ...me, left: c.hp, shieldLeft: c.shield, ...who, ...looks, skill: ability?.names ?? who.skill, skillId: ability?.id ?? who.skillId },
      foe: { hp: foe.hp, atk: foe.atk, def: foe.def, shield: foe.shield, speed: foe.speed, left: c.foeHp, shieldLeft: c.foeShield }, forecast: Combat.forecast(c, me, foe, Core.rulesOf(rules)) } };
}
const whoOf = f => ({ names: f.names, image: f.sp.image, icon: f.sp.icon, color: f.sp.color, facing: f.sp.facing, skill: f.skill?.names ?? null, skillId: f.skill?.id ?? null });
/** Noms et images des ressources gagnées. */
function itemsView(tiers) {
  const all = monuments.resources(), out = {};
  for (const id of new Set(tiers.flatMap(t => Object.keys(t.items)))) { const m = all.get(id) ?? require('./creatureForage').resource(id); out[id] = { names: m?.names ?? { fr: id }, icon: m?.icon ?? '', image: m?.image ?? null }; }
  return out;
}
const _sealView = x => ({ ...x, ..._seals(s => { const i = s.info(x.sealId); return { names: i.names, image: i.image, rarity: i.rarity }; }) });
const _past = r => { const p = _json(r.params, {}); let l = {}; try { const s = creatures.speciesView(p.speciesId, true); l = { names: s.names, image: s.image, icon: s.icon }; } catch (_) { /* espèce retirée */ } return { waves: r.waves, level: p.level, at: r.ended_ms ?? r.started_ms, ...l }; };

/** Vue complète du joueur ; null = fermé. */
function playerView(userId) {
  if (!open(userId)) return null;
  const now = _now(), s = settings(), c = conn(), day = dayOf(now), row = _active(userId), paid = new Set(c.prepare('SELECT wave FROM survival_tiers WHERE user_id = ? AND day = ?').all(userId, day).map(r => r.wave));
  const got = new Set(c.prepare('SELECT wave FROM survival_firsts WHERE user_id = ?').all(userId).map(r => r.wave)), top = c.prepare('SELECT * FROM survival_runs WHERE user_id = ? AND waves > 0 ORDER BY waves DESC, id LIMIT 1').get(userId);
  const last = c.prepare("SELECT * FROM survival_runs WHERE user_id = ? AND status IN ('lost', 'left', 'capped') ORDER BY ended_ms DESC, id DESC LIMIT 1").get(userId), res = last && _json(last.result, null);
  let run = null;
  if (row) { const p = _json(row.params); run = runView({ uuid: row.uuid, run: _json(row.state), me: p.me, rules: p.rules, who: whoOf(caves.fighterOf(row.creature_uuid)) }); }
  const entry = plays.view(userId, KEY, now);
  return { trial: false, ...(entry ? { plays: entry } : {}), canTry: _trialOpen(userId), mode: previews.playerMode(KEY, userId), staminaCost: s.staminaCost, arena: ARENA.image, choiceEvery: s.rules.choiceEvery, bossEvery: s.rules.bossEvery, maxWaves: s.rules.maxWaves,
    run, best: top ? _past(top) : null, tiers: s.tiers.map(t => ({ ...t, done: paid.has(t.wave) })), leftMs: dayEnd(now) - now, firsts: s.firsts.map(f => _sealView({ ...f, done: got.has(f.wave) })), items: itemsView([...s.tiers, ...(row ? _json(row.params).tiers : []), ...(res ? [{ items: Object.fromEntries(res.items.map(i => [i.item, 1])) }] : [])]),
    last: res ? { uuid: last.uuid, creatureUuid: last.creature_uuid, ...res, seals: res.seals.map(_sealView) } : null,
    history: c.prepare("SELECT * FROM survival_runs WHERE user_id = ? AND status IN ('lost', 'left', 'capped') ORDER BY ended_ms DESC, id DESC LIMIT ?").all(userId, HISTORY).map(_past),
    seals: _seals(x => x.playerView(userId)),
    fighters: caves.realFighters(userId).map(uuid => {
      const f = caves.fighterOf(uuid);
      return { uuid, level: f.level, names: f.names, image: f.sp.image, icon: f.sp.icon, skill: f.skill?.names ?? null, ...(_seals(x => x.looksOf(f.loadout)) ?? { ability: null }), ...explore.restOf(uuid, s.staminaCost, now) };
    }) };
}
function _trialOpen(userId) { try { return require('./survivalTrial').trial.allowed(userId); } catch (_) { return false; } }

/** Résumé pour les Épreuves, la page des Diglings et toute autre entrée (#249). `eligible` : au moins un Digling à engager. */
function summary(userId) {
  return { best: best(userId), active: !!_active(userId), eligible: caves.realFighters(userId).length > 0, image: ARENA.image };
}
const tileSummary = userId => (open(userId) ? summary(userId) : null);

function adminView() {
  const c = conn(), n = (sql, ...a) => c.prepare(sql).get(...a).n, name = id => db.getUserById(id)?.username ?? `#${id}`;
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, rewardItems: REWARD_ITEMS, seals: _seals(s => s.adminView().seals.map(x => ({ id: x.id, name: x.name, rarity: x.rarity }))) ?? [],
    stats: { players: n('SELECT COUNT(DISTINCT user_id) n FROM survival_runs'), runs: n('SELECT COUNT(*) n FROM survival_runs'), active: n("SELECT COUNT(*) n FROM survival_runs WHERE status = 'active'") },
    reached: settings().tiers.map(t => ({ wave: t.wave, players: n('SELECT COUNT(DISTINCT user_id) n FROM survival_runs WHERE waves >= ?', t.wave), paid: n('SELECT COUNT(*) n FROM survival_tiers WHERE wave = ?', t.wave) })),
    recent: c.prepare('SELECT * FROM survival_runs ORDER BY id DESC LIMIT 20').all().map(r => { const p = _json(r.params, {}); return { username: name(r.user_id), species: p.speciesId, level: p.level, seal: p.me?.ability?.id ?? null, waves: r.waves, status: r.status, version: p.version, startedAt: new Date(r.started_ms).toISOString() }; }) };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue245-survival-beta-public-2026-12-29',
  note: 'GO écrit du propriétaire du 29/12/2026 (#245) : Épreuve des profondeurs développée et ouverte directement en bêta réelle après contrôles, sans autre validation' };
/** Ouvre en bêta réelle une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_survival', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[survie] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[survie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, OPENING, SurvivalError, init, applyOpening, isPublic, open, settings, updateSettings, best, start, turn, next, end, isFighting, cancelFor, runView, whoOf, itemsView, playerView, summary, tileSummary, adminView, _setNow };
