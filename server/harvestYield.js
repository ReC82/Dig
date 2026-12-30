'use strict';
/**
 * harvestYield.js — Rendement RÉEL de la Forge (#204, GO du propriétaire du 28/12/2026 : options A/A/A du rapport).
 *
 *   - EFFET : +0,1 à +0,5 unité par bloc cassé à la main (yield.js, FORGE_BONUS), pour Pierre, Grès et Granite seulement. Ce module ne crédite rien : il
 *     déclare une source de bonus à harvest.js (#210), qui additionne Forge et monuments au centième, une fois par bloc manuel validé.
 *   - ATTRIBUTION : bloc cassé à la main, bloc mixte (any_hit, #118) et Rage naturelle. Rien pour l'Auto-Dig seul, bombes, runes, duels, expéditions,
 *     récompenses. `potion: false` : les blocs détruits sous potion de Rage (journal serveur rage_breaks) restent à la base.
 *   - NIVEAUX : table à part `village_yields`, jamais `village_tracks` : ni dégâts, ni attente partagée avec la Puissance. Un seul travail de Rendement
 *     à la fois ; niveau acquis à l'échéance serveur, hors ligne compris. Déblocage : les mêmes paliers du bâtiment que la Puissance (granite : Forge 2).
 *   - BARÈME réglable au panel (coûts et durées ; bonus par niveau et matériaux fixés par le GO). L'essai gratuit (forgeYield.js) lit ce même barème.
 *   - DRAPEAU `harvest_yield` (#131) : OFF = plus de travaux ni de bonus ; niveaux, travaux en cours et reliquats conservés. L'essai garde `forge_yield`.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const FR       = require('./forgeRecipes');
const Y        = require('./yield');

const conn = () => db.getDb();
const KEY = 'harvest_yield';
const { VillageError } = village;

const MATERIALS = [{ id: 'pierre', rarity: 'commun' }, { id: 'gres', rarity: 'commun' }, { id: 'granite', rarity: 'peu-commun' }];
const BY_ID = new Map(MATERIALS.map(m => [m.id, m]));
/** Barème validé le 28/12/2026. `stones` = pierres d'affinité du matériau amélioré : jamais aux deux premiers niveaux, donc aucune impasse de départ. */
const DEFAULT_LEVELS = [
  { coins: 25_000, stones: 0, charbon: 5, lingot_fer: 0, minutes: 60 },
  { coins: 75_000, stones: 0, charbon: 0, lingot_fer: 1, minutes: 3 * 60 },
  { coins: 200_000, stones: 1, charbon: 0, lingot_fer: 1, minutes: 8 * 60 },
  { coins: 500_000, stones: 1, charbon: 0, lingot_fer: 2, minutes: 16 * 60 },
  { coins: 1_200_000, stones: 2, charbon: 0, lingot_fer: 3, minutes: 24 * 60 },
];
const LIMITS = { coins: [0, 1_000_000_000], stones: [0, 100], charbon: [0, 1000], lingot_fer: [0, 1000], minutes: [1, 10_080] };
const FIELDS = Object.keys(LIMITS);
const MAX = DEFAULT_LEVELS.length;

let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS village_yields (
      user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material        TEXT    NOT NULL,
      level           INTEGER NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 5),
      work_target     INTEGER,
      work_started_ms INTEGER,
      work_ends_ms    INTEGER,
      work_request    TEXT,
      work_version    INTEGER,
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, material)
    );
    CREATE TABLE IF NOT EXISTS village_yield_settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT);
  `);
  require('./harvest').registerSource('forge', bonuses);
}

// ── Barème ───────────────────────────────────────────────────────────────────────

/** Barème en vigueur : [{ level, coins, stones, materials, durationSec, … }] et sa version (1 = barème validé, jamais modifié). */
function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM village_yield_settings WHERE id = 1').get(); } catch (_) { r = null; }
  let rows = DEFAULT_LEVELS;
  try { const d = r && JSON.parse(r.data); if (Array.isArray(d?.levels) && d.levels.length === MAX) rows = d.levels; } catch (_) { rows = DEFAULT_LEVELS; }
  return { version: (r?.version ?? 0) + 1, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null, rows,
    levels: rows.map((x, i) => ({ level: i + 1, coins: x.coins, stones: x.stones, durationSec: x.minutes * 60,
      materials: Object.fromEntries(['charbon', 'lingot_fer'].filter(k => x[k] > 0).map(k => [k, x[k]])) })) };
}
function recipeOf(id, level, s = settings()) {
  const r = s.levels[level - 1];
  return { coins: r.coins, gems: 0, fragments: 0, materials: { ...r.materials, ...(r.stones ? { [FR.affinityId(id)]: r.stones } : {}) } };
}
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings(), list = input?.levels;
  if (!Array.isArray(list) || list.length !== MAX) throw new VillageError(400, `Barème : ${MAX} niveaux attendus.`, 'bad_setting');
  const levels = list.map((x, i) => Object.fromEntries(FIELDS.map(k => {
    const v = x?.[k], [lo, hi] = LIMITS[k];
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) throw new VillageError(400, `Niveau ${i + 1}, ${k} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return [k, v];
  })));
  if (JSON.stringify(levels) === JSON.stringify(before.rows)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO village_yield_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify({ levels }), actor);
    conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('yield_settings', JSON.stringify({ from: before.rows, to: levels }), actor);
  });
  return { changed: true };
}

// ── Accès et niveaux ─────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Réel seulement : drapeau ouvert (hors bac à sable) et vrai village. */
function open(userId) {
  try { const a = previews.access(KEY, userId); return a.allowed === true && !a.sandbox && village.access(userId)?.scope === 'real'; } catch (_) { return false; }
}
const _rows = userId => conn().prepare('SELECT * FROM village_yields WHERE user_id = ?').all(userId);
/** Niveau effectif : un travail échu compte dès son échéance, même pas encore enregistré. Lecture pure. */
const _level = (r, now) => (r && r.work_ends_ms != null && r.work_ends_ms <= now ? r.work_target : r?.level ?? 0);

/** Enregistre les travaux échus, une fois chacun. */
function settle(userId, now = _now()) {
  if (!_rows(userId).some(r => r.work_ends_ms != null && r.work_ends_ms <= now)) return 0;
  return db.runTransaction(() => {
    let n = 0;
    for (const r of _rows(userId)) {
      if (r.work_ends_ms == null || r.work_ends_ms > now) continue;
      if (!conn().prepare(`UPDATE village_yields SET level = work_target, work_target = NULL, work_started_ms = NULL, work_ends_ms = NULL, work_request = NULL, work_version = NULL,
        updated_at = datetime('now') WHERE user_id = ? AND material = ? AND work_ends_ms = ?`).run(userId, r.material, r.work_ends_ms).changes) continue;
      n++;
      const rev = conn().prepare("SELECT rev FROM village_plots WHERE scope = 'real' AND user_id = ?").get(userId)?.rev ?? 0, payload = { material: r.material, from: r.level, to: r.work_target, endsAt: r.work_ends_ms, version: r.work_version };
      conn().prepare("INSERT OR IGNORE INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES ('real', ?, 'yield_done', ?, ?, NULL, ?, ?)")
        .run(userId, `done-${r.work_request}-${r.work_target}`, JSON.stringify(payload), JSON.stringify({ level: r.work_target }), rev);
      db.logUserEvent(userId, 'village_yield_done', payload);
    }
    return n;
  });
}

/** Source de bonus de harvest.js. */
function bonuses(userId) {
  const now = _now(), rows = _rows(userId).filter(r => BY_ID.has(r.material) && _level(r, now) > 0);
  return rows.length && open(userId) ? rows.map(r => ({ ...Y.forgeBonus(_level(r, now)), item: r.material, potion: false })) : [];
}

// ── Amélioration ─────────────────────────────────────────────────────────────────

/** { material, level, version, requestId, controllerId, expectRev } : paie et lance le niveau suivant. Aucune annulation. */
function upgrade(userId, body = {}, opts = {}) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const id = typeof body.material === 'string' && BY_ID.has(body.material) ? body.material : null;
  if (!id) throw new VillageError(400, 'Matériau inconnu.', 'bad_material');
  return village.operate(userId, 'yield', body, opts, ({ scope, stockKey, req, state }) => {
    const now = _now(), s = settings();
    settle(userId, now);
    const rows = _rows(userId), level = rows.find(r => r.material === id)?.level ?? 0, gate = village.forgeGate(userId, state, id);
    if (!gate.built) throw new VillageError(409, 'Construis d\'abord ta Forge.', 'forge_required');
    if (level === 0 && !gate.unlocked) throw new VillageError(409, `Forge niveau ${gate.needLevel} nécessaire pour ce matériau.`, 'forge_tier', { needLevel: gate.needLevel });
    if (rows.some(r => r.work_ends_ms != null)) throw new VillageError(409, 'La Forge améliore déjà un rendement : attends la fin.', 'forge_busy');
    if (level >= MAX) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    if (body.level !== level + 1 || body.version !== s.version) throw new VillageError(409, 'Le coût a changé : vue actualisée.', 'recipe_changed');
    const recipe = recipeOf(id, level + 1, s), sec = s.levels[level].durationSec, endsAt = now + sec * 1000;
    const paid = village.pay(scope, userId, stockKey, recipe, req);
    conn().prepare('INSERT OR IGNORE INTO village_yields (user_id, material, level) VALUES (?, ?, 0)').run(userId, id);
    const done = conn().prepare(`UPDATE village_yields SET work_target = ?, work_started_ms = ?, work_ends_ms = ?, work_request = ?, work_version = ?, updated_at = datetime('now')
      WHERE user_id = ? AND material = ? AND level = ? AND work_ends_ms IS NULL`).run(level + 1, now, endsAt, req, s.version, userId, id, level);
    if (!done.changes) throw new VillageError(409, 'Ton village a changé : vue actualisée.', 'stale');
    return { payload: { material: id, from: level, to: level + 1, durationSec: sec, version: s.version, endsAt }, cost: recipe, result: { material: id, work: { target: level + 1, startedAt: now, endsAt } }, paid };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `yields` de la vue du village ; null = Rendement fermé. Le verrou de chaque matériau est celui de la Puissance (vue `forge`). */
function villageView(userId, scope) {
  if (scope !== 'real' || !open(userId)) return null;
  settle(userId);
  const s = settings(), rows = new Map(_rows(userId).map(r => [r.material, r]));
  return { version: s.version, busy: [...rows.values()].find(r => r.work_ends_ms != null)?.material ?? null,
    materials: MATERIALS.map(({ id }) => {
      const r = rows.get(id), level = r?.level ?? 0, work = r?.work_ends_ms != null ? { target: r.work_target, startedAt: r.work_started_ms, endsAt: r.work_ends_ms } : null;
      return { id, level, maxLevel: MAX, bonus: Y.FORGE_BONUS[level], work, workBonus: work ? Y.FORGE_BONUS[work.target] : null,
        next: !work && level < MAX ? { level: level + 1, bonus: Y.FORGE_BONUS[level + 1], recipe: recipeOf(id, level + 1, s), durationSec: s.levels[level].durationSec } : null };
    }) };
}
function adminView() {
  const s = settings(), c = conn();
  return { feature: previews.settings(KEY).mode, version: s.version, updatedAt: s.updatedAt, updatedBy: s.updatedBy, levels: s.rows, bonus: Y.FORGE_BONUS, limits: LIMITS, materials: MATERIALS.map(m => m.id),
    stats: c.prepare('SELECT material, level, COUNT(*) n, SUM(work_ends_ms IS NOT NULL) working FROM village_yields GROUP BY material, level ORDER BY material, level').all(),
    given: c.prepare("SELECT item, SUM(blocks) blocks, SUM(cents) cents FROM inventory_fractions GROUP BY item ORDER BY item").all() };
}

// ── Ouverture (une fois) ─────────────────────────────────────────────────────────

const OPENING = { id: 'issue204-forge-yield-public-2026-12-30',
  note: 'GO écrit du propriétaire du 28/12/2026 (#204, « 204 ok », options A/A/A) : Rendement réel de la Forge pour tous, Pierre, Grès et Granite, barème du rapport' };
/** Ouverture publique, seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
      if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old: s.mode, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_harvest_yield', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), fresh ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[rendement] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rendement] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, MATERIALS, MAX, DEFAULT_LEVELS, LIMITS, OPENING, init, settings, updateSettings, recipeOf, isPublic, open, settle, bonuses, upgrade, villageView, adminView, applyOpening, _setNow };
