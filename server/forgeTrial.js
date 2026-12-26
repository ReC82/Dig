'use strict';
/**
 * forgeTrial.js — Forge « pierres d'affinité » (barème v3) en RECETTE (#180, GO du propriétaire du 26/12/2026).
 *
 * Même accès que le Sanctuaire tant qu'il est en recette (drapeau `lithomancy` privé/pilote, `sandbox`) : 404 pour tout autre compte, et
 * fermé dès que le Sanctuaire devient public ou OFF. Aucun drapeau ni réglage supplémentaire.
 *
 * ÉTANCHE : niveaux et travaux dans la table `forge_trials`, jamais dans `village_tracks` ni `village_buildings` — donc aucun bonus de
 * dégâts (village.forgeBonuses / forgeOwnedMax ne lisent que `village_tracks` réel). Pierres et ingrédients débités du stock de TEST de
 * `lithomancy` seulement ; pièces et fragments prévus sont affichés, jamais débités. Le barème public de la Forge n'est pas lu ni modifié.
 *
 * PARCOURS : lancer (n pierres pour le niveau n) → attendre (durée réelle ÷ accélération du Sanctuaire) → récupérer → niveau de test +1.
 * Une branche à la fois. Le bâtiment a son propre niveau de test (paliers #180), gratuit, conclu seul à l'échéance.
 */
const db         = require('./db');
const previews   = require('./previews');
const village    = require('./village');
const lithomancy = require('./lithomancy');
const FR         = require('./forgeRecipes');
const Grid       = require('../public/js/villageGrid');

const conn = () => db.getDb();
const { VillageError } = village;
const KEY = lithomancy.KEY;
const BUILDING = '';   // ligne du bâtiment dans forge_trials

const scopeOk = (userId, villageScope) => lithomancy.scopeOf(userId, villageScope) === 'sandbox';
const _rows = userId => new Map(conn().prepare('SELECT * FROM forge_trials WHERE user_id = ?').all(userId).map(r => [r.track, r]));
const _ms = (sec, speed) => Math.max(1000, Math.round(sec * 1000 / Math.max(1, speed)));
const _job = r => (r && r.work_ends_ms != null ? { target: r.work_target, startedAt: r.work_started_ms, endsAt: r.work_ends_ms } : null);

/** Niveau de test du bâtiment à l'instant `now` : des travaux échus comptent, même pas encore écrits en base. */
function _building(rows, now) {
  const r = rows.get(BUILDING), job = _job(r);
  if (job && job.endsAt <= now) return { level: job.target, job: null };
  return { level: r?.level ?? 1, job };
}
const _tierAt = level => FR.BUILDING_TIERS.reduce((t, r) => (r.level <= level ? r.effects.tier : t), 1);
const _needLevel = tk => (tk.legacy ? 1 : FR.BUILDING_TIERS.find(r => r.effects.tier >= tk.tier)?.level ?? null);
const _unlocked = (tk, level, buildingLevel) => tk.legacy || level > 0 || tk.tier <= _tierAt(buildingLevel);

/** Matériaux de test pour mener n'importe quelle branche à +5 (15 pierres + forge) : plancher du bouton « Compléter ». */
function floor() {
  const out = {};
  for (const tk of village.forgeTracks()) {
    const table = FR.v3Table(tk.material), stone = FR.v3Stone(tk.material, tk.rarity), need = {};
    for (const { recipe } of table) for (const [m, q] of Object.entries(recipe.materials)) {
      if (m !== stone.output) need[m] = (need[m] ?? 0) + q;
      else for (const [k, x] of Object.entries(stone.materials)) need[k] = (need[k] ?? 0) + x * q;
    }
    for (const [m, q] of Object.entries(need)) out[m] = Math.max(out[m] ?? 0, q);
  }
  return out;
}

function _op(userId, kind, body, opts, fn) {
  const off = () => new VillageError(404, 'Fonctionnalité indisponible.', 'trial_off');
  const v = village.access(userId);
  if (!v || !scopeOk(userId, v.scope)) throw off();
  return village.operate(userId, kind, body, opts, ctx => {
    if (!scopeOk(userId, ctx.scope)) throw off();
    if (!ctx.state.buildings.some(b => b.kind === 'forge')) throw new VillageError(409, 'Construis d\'abord ta Forge.', 'forge_required');
    const rows = _rows(userId);
    const { result, unpaid } = fn({ ...ctx, rows, building: _building(rows, ctx.now), speed: lithomancy.settings().speed });
    return { payload: { ...result, test: true, ...(unpaid ? { unpaid } : {}) }, cost: null, result };
  });
}

function _launch(userId, track, level, target, now, endsAt) {
  conn().prepare(`INSERT INTO forge_trials (user_id, track, level, work_target, work_started_ms, work_ends_ms) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, track) DO UPDATE SET level = excluded.level, work_target = excluded.work_target, work_started_ms = excluded.work_started_ms, work_ends_ms = excluded.work_ends_ms`)
    .run(userId, track, level, target, now, endsAt);
}

/** Lance le niveau suivant d'une branche. `level` = niveau affiché au joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const tk = village.forgeTracks().find(t => t.id === body.track);
  return _op(userId, 'forge_trial_start', body, opts, ({ rows, building, speed, now }) => {
    if (!tk) throw new VillageError(400, 'Branche de forge inconnue.', 'bad_track');
    const level = rows.get(tk.id)?.level ?? 0;
    if (!_unlocked(tk, level, building.level)) throw new VillageError(409, 'Cette branche demande une Forge de niveau supérieur.', 'forge_tier', { needLevel: _needLevel(tk) });
    if ([...rows].some(([k, r]) => k !== BUILDING && r.work_ends_ms != null)) throw new VillageError(409, 'La Forge travaille déjà : attends la fin du travail en cours.', 'forge_busy');
    const nx = FR.v3Table(tk.material).find(r => r.level === level + 1);
    if (!nx) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    if (body.level !== undefined && body.level !== nx.level) throw new VillageError(409, 'Ce niveau a déjà été forgé : vue actualisée.', 'stale');
    const { coins, fragments, materials } = nx.recipe;
    const cmp = Grid.compare({ coins: 0, gems: 0, fragments: 0, materials }, { coins: 0, gems: 0, fragments: 0, materials: lithomancy.stockOf('sandbox', userId) });
    if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
    // Rejeu déjà écarté par la clé de requête (village.operate), dans la même transaction
    for (const [item, q] of Object.entries(materials)) previews.adjustStock(KEY, userId, item, -q, { kind: 'forge_trial', payload: { track: tk.id, level: nx.level } });
    const endsAt = now + _ms(nx.durationSec, speed);
    _launch(userId, tk.id, level, nx.level, now, endsAt);
    return { result: { track: tk.id, level: nx.level, endsAt, materials }, unpaid: { coins, fragments } };
  });
}

/** Récupère l'amélioration terminée : niveau de test +1, une seule fois. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'forge_trial_collect', body, opts, ({ rows, now }) => {
    const r = [...rows.values()].find(x => x.track !== BUILDING && x.work_ends_ms != null);
    if (!r || (body.track !== undefined && body.track !== r.track)) throw new VillageError(409, 'Cette amélioration a déjà été récupérée.', 'trial_empty');
    if (now < r.work_ends_ms) throw new VillageError(409, 'Le travail de forge n\'est pas terminé.', 'trial_wait');
    conn().prepare('UPDATE forge_trials SET level = work_target, work_target = NULL, work_started_ms = NULL, work_ends_ms = NULL WHERE user_id = ? AND track = ? AND work_ends_ms IS NOT NULL').run(userId, r.track);
    return { result: { track: r.track, level: r.work_target } };
  });
}

/** Améliore le bâtiment de TEST (paliers #180) : gratuit et accéléré, le vrai bâtiment ne change pas. */
function upgrade(userId, body = {}, opts = {}) {
  return _op(userId, 'forge_trial_upgrade', body, opts, ({ building, speed, now }) => {
    if (building.job) throw new VillageError(409, 'Des travaux sont déjà en cours sur ce bâtiment.', 'busy');
    const nx = FR.BUILDING_TIERS.find(r => r.level === building.level + 1);
    if (!nx) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    const endsAt = now + _ms(nx.durationSec, speed);
    _launch(userId, BUILDING, building.level, nx.level, now, endsAt);
    return { result: { building: true, level: nx.level, endsAt }, unpaid: nx.recipe };
  });
}

/** Complète les matériaux de TEST jusqu'au plancher (jamais les pierres : elles viennent des incantations ; jamais de retrait). */
function refill(userId, body = {}, opts = {}) {
  return _op(userId, 'forge_trial_refill', body, opts, () => {
    const own = lithomancy.stockOf('sandbox', userId), added = {};
    for (const [item, q] of Object.entries(floor())) {
      const d = q - (own[item] ?? 0);
      if (d > 0) { previews.adjustStock(KEY, userId, item, d, { kind: 'forge_refill' }); added[item] = d; }
    }
    return { result: { added } };
  });
}

/** Bloc `forgeTrial` de la vue du village ; null pour tout compte hors recette. */
function villageView(userId, villageScope, now = Date.now()) {
  if (!scopeOk(userId, villageScope)) return null;
  const rows = _rows(userId), own = lithomancy.stockOf('sandbox', userId), { speed } = lithomancy.settings();
  const b = _building(rows, now), up = b.job ? null : FR.BUILDING_TIERS.find(r => r.level === b.level + 1);
  const stock = {}, need = floor();
  const tracks = village.forgeTracks().map(tk => {
    const r = rows.get(tk.id), level = r?.level ?? 0, table = FR.v3Table(tk.material), nx = table.find(x => x.level === level + 1);
    for (const x of table) for (const m of Object.keys(x.recipe.materials)) stock[m] = own[m] ?? 0;
    return { id: tk.id, material: tk.material, stone: FR.affinityId(tk.material), tier: tk.tier, level, maxLevel: table.length, damage: table.find(x => x.level === level)?.effects.damage ?? 0,
      locked: _unlocked(tk, level, b.level) ? null : { needLevel: _needLevel(tk) }, work: _job(r),
      next: nx && !_job(r) ? { level: nx.level, recipe: nx.recipe, damage: nx.effects.damage, ms: _ms(nx.durationSec, speed), realSec: nx.durationSec } : null };
  });
  return { speed, stock, tracks, refill: Object.entries(need).some(([m, q]) => (own[m] ?? 0) < q),
    building: { level: b.level, tier: _tierAt(b.level), maxLevel: FR.BUILDING_TIERS.length, work: b.job,
      next: up ? { level: up.level, tier: up.effects.tier, recipe: up.recipe, ms: _ms(up.durationSec, speed), realSec: up.durationSec } : null } };
}

module.exports = { floor, start, collect, upgrade, refill, villageView };
