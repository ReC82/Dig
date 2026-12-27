'use strict';
/**
 * forgeYield.js — Rendement de la Forge, PROTOTYPE en essai gratuit isolé (#204, demande du propriétaire du 27/12/2026).
 *
 *   - Seconde spécialité par matériau, à côté de la Puissance (+dégâts, #180, inchangée) : +0,1 à +0,5 unité par bloc cassé à la main.
 *   - Mini-mine d'essai : un crédit par bloc DÉTRUIT, jamais par coup. Le serveur numérote les blocs : un bloc déjà récolté est refusé.
 *   - Niveau de Puissance lu dans la vraie Forge (lecture seule) : il rend la mini-mine plus rapide, sans jamais changer la quantité.
 *   - DRAPEAU `forge_yield` (#131, #139) : TEST pour tous. Tout l'état tient dans `preview_sandbox_state` ; aucune table, aucun débit ni gain réels.
 *     L'ouverture réelle est verrouillée dans previews.js (barème et bascule à valider).
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const FR       = require('./forgeRecipes');
const Y        = require('./yield');

const KEY = 'forge_yield';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_REQS = 40;
const BATCH = 10;
const H = 3600;
/** Un jour réel = 2 minutes d'essai. */
const SPEED = 720;
const { VillageError } = village;

/** Matériaux de l'essai ; l'ouverture des autres reste une décision séparée. */
const MATERIALS = [{ id: 'pierre', rarity: 'commun' }, { id: 'gres', rarity: 'commun' }, { id: 'granite', rarity: 'peu-commun' }];
const BY_ID = new Map(MATERIALS.map(m => [m.id, m]));
/**
 * Barème PROPOSÉ (tools/balance/yield-204-sim.js) : le matériau visé n'entre que par 4 pierres d'affinité au total (20 pierres brutes pour
 * +0,5), jamais aux deux premiers niveaux : aucune impasse de départ. `stones` = pierres d'affinité du matériau amélioré.
 */
const VERSION = 1;
const LEVELS = [
  { level: 1, coins: 25_000, stones: 0, materials: { charbon: 5 }, durationSec: H },
  { level: 2, coins: 75_000, stones: 0, materials: { lingot_fer: 1 }, durationSec: 3 * H },
  { level: 3, coins: 200_000, stones: 1, materials: { lingot_fer: 1 }, durationSec: 8 * H },
  { level: 4, coins: 500_000, stones: 1, materials: { lingot_fer: 2 }, durationSec: 16 * H },
  { level: 5, coins: 1_200_000, stones: 2, materials: { lingot_fer: 3 }, durationSec: 24 * H },
];
const MAX = LEVELS.length;
/** Dotation d'essai : de quoi mener les trois matériaux au niveau 5, sauf le matériau miné, à récolter dans la mini-mine. */
const KIT = { coins: 6_000_000, charbon: 60, lingot_fer: 21, minerai_fer: 10 };
/** Points de vie d'un bloc de la mini-mine ; 1 dégât par coup + Puissance. */
const BLOCK_HP = 6;

const stoneOf = id => FR.v3Stone(id, BY_ID.get(id).rarity);
function recipeOf(id, level) {
  const r = LEVELS[level - 1];
  return { coins: r.coins, materials: { ...r.materials, ...(r.stones ? { [FR.affinityId(id)]: r.stones } : {}) } };
}

let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

// ── Accès et état ────────────────────────────────────────────────────────────────

function allowed(userId) { const a = previews.access(KEY, userId); return a.allowed && a.sandbox; }
function _must(userId) { if (!allowed(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

const _fresh = () => ({ stock: Object.fromEntries(Object.entries(KIT).map(([k, qty]) => [k, { qty, rest: 0 }])), levels: {}, job: null, block: 1, reqs: [] });
const _of = (s, item) => s.stock[item] ?? { qty: 0, rest: 0 };
/** Travaux terminés → niveau acquis. Déterministe : la lecture l'applique sans écrire, la prochaine action l'enregistre. */
function _load(uid) {
  const s = previews.getState(KEY, uid) ?? _fresh();
  if (s.job && _now() >= s.job.endsAt) { s.levels[s.job.material] = s.job.level; s.job = null; }
  return s;
}
/** Puissance réelle du joueur par matériau, en lecture seule. */
function _power(uid) {
  const out = {};
  for (const b of village.forgeBonuses(uid)) if (BY_ID.has(b.target.id)) out[b.target.id] = { level: b.source.level, damage: b.value };
  return out;
}

// ── Actions ──────────────────────────────────────────────────────────────────────

function _op(userId, kind, body, fn) {
  _must(userId);
  const uid = Number(userId), req = String(body.requestId ?? '');
  if (!REQ_RE.test(req)) throw new VillageError(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    const s = _load(uid), done = s.reqs.find(r => r.id === req);
    if (done) {
      if (done.kind !== kind) throw new VillageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, result: done.result };
    }
    const result = fn(s) ?? {};
    s.reqs = [...s.reqs, { id: req, kind, result }].slice(-MAX_REQS);
    previews.setState(KEY, uid, s);
    return { result };
  });
}
function _material(id) {
  if (typeof id !== 'string' || !BY_ID.has(id)) throw new VillageError(400, 'Matériau inconnu.', 'bad_material');
  return id;
}
function _pay(s, recipe) {
  const next = {};
  for (const [item, q] of Object.entries({ ...(recipe.coins ? { coins: recipe.coins } : {}), ...recipe.materials })) {
    next[item] = Y.spend(_of(s, item), q);
    if (!next[item]) throw new VillageError(409, 'Il manque des ressources.', 'missing');
  }
  Object.assign(s.stock, next);
}

/** Récolte `count` blocs (1 ou 10) à partir du bloc attendu : { material, block, count, by: 'hand'|'auto', touched }. */
function mine(userId, body = {}) {
  return _op(userId, 'mine', body, s => {
    const id = _material(body.material), { block, count = 1, by = 'hand', touched = false } = body;
    if (count !== 1 && count !== BATCH) throw new VillageError(400, 'Quantité invalide.', 'bad_count');
    if (by !== 'hand' && by !== 'auto') throw new VillageError(400, 'Origine invalide.', 'bad_source');
    if (typeof touched !== 'boolean') throw new VillageError(400, 'Origine invalide.', 'bad_source');
    if (block !== s.block) throw new VillageError(409, 'Ce bloc est déjà récolté : vue actualisée.', 'block_gone');
    const cents = Y.perBlock({ source: 'mine', by, touched }, [Y.forgeBonus(s.levels[id] ?? 0)]) * count;
    s.stock[id] = Y.credit(_of(s, id), cents);
    s.block += count;
    return { material: id, blocks: count, gain: Y.credit({ qty: 0, rest: 0 }, cents) };
  });
}
/** Taille une pierre d'affinité d'essai avec la vraie recette du Sanctuaire, sans attente. */
function carve(userId, body = {}) {
  return _op(userId, 'carve', body, s => {
    const r = stoneOf(_material(body.material));
    _pay(s, { materials: r.materials });
    s.stock[r.output] = Y.credit(_of(s, r.output), Y.UNIT);
    return { item: r.output };
  });
}
function upgrade(userId, body = {}) {
  return _op(userId, 'upgrade', body, s => {
    const id = _material(body.material), level = (s.levels[id] ?? 0) + 1;
    if (body.version !== VERSION) throw new VillageError(409, 'Le barème a changé : vue actualisée.', 'recipe_changed');
    if (s.job) throw new VillageError(409, 'La Forge d\'essai travaille déjà.', 'busy');
    if (level > MAX) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    if (body.level !== level) throw new VillageError(409, 'Niveau déjà acquis : vue actualisée.', 'recipe_changed');
    _pay(s, recipeOf(id, level));
    const now = _now();
    s.job = { material: id, level, startedAt: now, endsAt: now + LEVELS[level - 1].durationSec * 1000 / SPEED };
    return { material: id, level };
  });
}
/** Recommence l'essai. Le numéro de bloc et les clés restent : un vieux renvoi ne rejoue rien. */
function reset(userId, body = {}) {
  return _op(userId, 'reset', body, s => { Object.assign(s, _fresh(), { block: s.block, reqs: s.reqs }); });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

function playerView(userId) {
  _must(userId);
  const uid = Number(userId), s = _load(uid), power = _power(uid);
  return { mode: previews.playerMode(KEY, uid), now: _now(), version: VERSION, speed: SPEED, block: s.block, blockHp: BLOCK_HP, batch: BATCH, job: s.job,
    stock: Object.fromEntries([...new Set([...Object.keys(KIT), ...MATERIALS.flatMap(m => [m.id, FR.affinityId(m.id)])])].map(k => [k, _of(s, k)])),
    materials: MATERIALS.map(m => {
      const level = s.levels[m.id] ?? 0, r = LEVELS[level], stone = stoneOf(m.id);
      return { id: m.id, level, maxLevel: MAX, bonus: Y.FORGE_BONUS[level], power: power[m.id] ?? { level: 0, damage: 0 },
        forgeLevel: FR.LEGACY_TRACKS.includes(m.id) ? 1 : FR.tierOf(m.rarity),
        stone: { id: stone.output, materials: stone.materials },
        next: r ? { level: r.level, bonus: Y.FORGE_BONUS[r.level], recipe: recipeOf(m.id, r.level), durationSec: r.durationSec, trialMs: r.durationSec * 1000 / SPEED } : null };
    }) };
}
/** Entrée de l'essai dans l'écran du village ; null = fermé. */
function summary(userId) {
  if (!allowed(userId)) return null;
  const s = _load(Number(userId));
  return { test: true, materials: MATERIALS.map(m => m.id), started: s.block > 1 || !!s.job || Object.keys(s.levels).length > 0 };
}

// ── Ouverture de l'essai (une fois) ──────────────────────────────────────────────

/** Demande écrite du propriétaire (#204) et règle #139 : essai isolé ouvert à tous, une fois, seulement si le drapeau n'a jamais été touché. */
const TRIAL_OPENING = { id: 'issue204-forge-yield-free-test-2026-12-27',
  note: 'Ticket #204 du propriétaire (27/12/2026) et règle #139 : Rendement de la Forge ouvert à tous les inscrits en TEST gratuit isolé ; aucune activation économique réelle avant sa validation' };
function applyTrialOpening(d = TRIAL_OPENING) {
  const c = db.getDb();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = s.mode === 'off' && s.updatedAt == null;
      if (open) previews.updateSettings(KEY, { mode: 'test', note: d.note }, { actor });
      const out = { [KEY]: open ? 'test' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old: s.mode, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_forge_yield', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[rendement] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rendement] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, VERSION, MATERIALS, LEVELS, KIT, SPEED, TRIAL_OPENING, allowed, mine, carve, upgrade, reset, playerView, summary, recipeOf, stoneOf, applyTrialOpening, _setNow };
