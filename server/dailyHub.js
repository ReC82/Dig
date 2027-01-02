'use strict';
/**
 * dailyHub.js — Quotidien : onglet Épreuves et rappel du village (#267, GO du propriétaire du 29/12/2026).
 *
 * LECTURE SEULE. Aucune partie, aucun compteur, aucun gain ici : les épreuves viennent du registre commun (challenges.js) et de leur propre vue ; jouer passe par
 * les mêmes routes que l'écran Dig et les salles enfouies. Le rappel du village compte ce que les moteurs disent terminé ; récolter se fait sur leurs écrans.
 *
 * GET /api/daily/hub (401 invité) → {
 *   modes:   [{ …résumé du registre, card: { digling, minutes | seconds, resume, prize: { items: [{ id, qty, names?, image?, icon? }], xp?, wave? } | null, team } }]
 *            team (épreuve à Digling) : { state: 'ready' | 'none' | 'back' | 'away' | 'camp' | 'fighting' | 'tired', readyInMs }
 *   starter: sans Digling seulement — { incubation: { buildingId, ready } | null, eggs, goal: { depth } | null } : la vraie voie d'obtention, sans nom d'espèce
 *   climate: climat du jour et de demain (climate.view, #279), null = fermé, ou ni Digling ni village (#283 : plantes et puits)
 *   village: [{ kind: 'trips' | 'place' | 'egg' | 'crop' | 'craft' | 'training', n, buildingId? }] — vide = rien à montrer
 * }
 */
const db         = require('./db');
const challenges = require('./challenges');
const Grid       = require('../public/js/villageGrid');

const conn = () => db.getDb();
const _try = (label, fn, dflt) => { try { return fn(); } catch (err) { console.error(`[quotidien] ${label}`, err.message); return dflt; } };

// ── Épreuves ─────────────────────────────────────────────────────────────────────

const _prize = (reward, items, more = {}) => ({ items: Object.entries(reward).map(([id, qty]) => ({ id, qty, ...items[id] })), ...more });
const _none = { state: 'none', readyInMs: 0 };

/** Jeux de réflexion : la partie en cours d'abord, sinon la grille du jour, sinon le premier niveau à réussir. */
function _logic(v) {
  const all = [v.daily, v.eve, ...v.levels].filter(s => s && s.unlocked !== false), going = all.find(s => (v.plays ? s.playing : s.started && !s.solved)), next = going && !going.solved ? going : all.find(s => !s.solved);
  return { digling: false, minutes: [1, 5], resume: !!going, prize: next ? _prize(next.reward, v.items) : null };
}
function _tower(v) {
  const next = v.daily && !v.daily.locked && !v.daily.cleared ? v.daily : v.stages.find(s => s.unlocked && !s.cleared);
  return { digling: false, seconds: (next ?? v.stages[v.stages.length - 1]).seconds, resume: false, prize: next ? _prize(next.reward, v.items) : null };
}
function _survival(v) {
  const tier = v.tiers.find(t => !t.done), rest = v.fighters.filter(f => f.state !== 'ready').map(f => ({ state: f.camp ? 'camp' : f.state === 'away' && !f.readyInMs ? 'back' : f.state, readyInMs: f.readyInMs }));
  const team = !v.fighters.length ? _none : rest.length < v.fighters.length ? { state: 'ready', readyInMs: 0 } : rest.find(f => f.state === 'back') ?? rest.sort((a, b) => (a.readyInMs || Infinity) - (b.readyInMs || Infinity))[0];
  return { digling: true, minutes: [3, 5], resume: !!v.run, prize: tier ? _prize(tier.items, v.items, { xp: tier.xp, wave: tier.wave }) : null, team };
}
const CARDS = { filons: ['./filons', _logic], galleries: ['./galleries', _logic], survival: ['./survival', _survival], tower: ['./tower', _tower] };

/** Épreuves réellement ouvertes à ce compte. Une épreuve sans carte détaillée reste jouable, avec son seul résumé. */
function modes(userId) {
  return challenges.available(userId).map(m => {
    const [mod, fn] = CARDS[m.id] ?? [];
    return { ...m, card: mod ? _try(m.id, () => fn(require(mod).playerView(userId)), null) : null };
  });
}

/** Voie d'obtention du premier Digling, selon ce que le compte a déjà. */
function starter(userId) {
  const C = require('./creatures');
  if (!C.realAccess(userId)) return null;
  const incs = C.incubationStates(userId), inc = incs.find(i => i.ready) ?? incs[0], goal = C.progressGoal(userId);
  return { incubation: inc ? { buildingId: inc.buildingId, ready: inc.ready } : null, goal: goal ? { depth: goal.depth } : null,
    eggs: conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND owner_id = ? AND status = 'stored'").get(userId).n };
}

// ── Village ──────────────────────────────────────────────────────────────────────

/** Fabrications terminées et pas encore récupérées : module (accès), bâtiment, requête. Un atelier fermé à ce compte ne compte pas. */
const CRAFTS = [
  ['./chestKeys', 'artisanat', "SELECT 1 FROM chest_key_crafts WHERE scope = 'real' AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?"],
  ['./leather', 'maroquinerie', 'SELECT 1 FROM leather_crafts WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./ragePotionCraft', 'alchimie', 'SELECT 1 FROM potion_crafts WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./pharmacy', 'pharmacie', 'SELECT 1 FROM pharmacy_batches WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./sawmill', 'scierie', 'SELECT 1 FROM sawmill_crafts WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./charcoal', 'scierie', 'SELECT 1 FROM charcoal_batches WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./mechanics', 'mecanique', 'SELECT 1 FROM mechanics_crafts WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./compost', 'composteur', 'SELECT 1 FROM compost_batches WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./magic', require('./magic').TYPE, 'SELECT 1 FROM mana_batches WHERE user_id = ? AND collected_ms IS NULL AND ready_ms <= ?'],
  ['./lithomancy', 'sanctuaire', "SELECT 1 FROM village_incantations WHERE scope = 'real' AND user_id = ? AND collected_ms IS NULL AND ready_ms <= ?"],
];

function village(userId, now = Date.now()) {
  const out = [], add = (kind, n, buildingId) => { if (n > 0) out.push({ kind, n, ...(buildingId ? { buildingId } : {}) }); };
  const C = require('./creatures'), pets = _try('diglings', () => C.viewAccess(userId) && C.realAccess(userId), false);
  if (pets) {
    const r = _try('retours', () => require('./tripHistory').recap(userId, now), null);
    if (r) add('trips', r.readyCount);
    // Lieu découvert : après la fiche de retour, qui le montre elle-même et le marque lu
    if (r && !r.trips.length) add('place', _try('lieux', () => require('./adventures').summary(userId)?.found ?? 0, 0));
  }
  const a = _try('village', () => require('./village').access(userId), null);
  if (!a || a.scope !== 'real') return out;
  const at = new Map(conn().prepare("SELECT type, MIN(id) id FROM village_buildings WHERE scope = 'real' AND user_id = ? AND COALESCE(state, '') <> 'test' GROUP BY type").all(userId).map(r => [r.type, r.id]));
  if (pets) { const ready = _try('œufs', () => C.incubationStates(userId, now).filter(i => i.ready), []); add('egg', ready.length, ready[0]?.buildingId); }
  add('crop', _try('cultures', () => (require('./crops').open(userId) ? conn().prepare("SELECT * FROM village_crops WHERE scope = 'real' AND user_id = ? AND ended_ms IS NULL").all(userId)
    .filter(r => Grid.cropState({ durationMs: r.duration_ms, waterNeeded: r.water_needed, waterGiven: r.water_given, grownMs: r.grown_ms, sinceMs: r.since_ms, boostPct: r.boost_pct }, now).state === 'ripe').length : 0), 0)
    + _try('verger', () => (require('./orchard').villageView(userId)?.plots ?? []).filter(o => Grid.orchardState(o, now).state === 'ripe').length, 0));
  const done = CRAFTS.filter(([mod, type, sql]) => at.has(type) && _try(type, () => require(mod).open(userId) && !!conn().prepare(sql).get(userId, now), false)).map(([, type]) => at.get(type));
  const smelter = at.get('fonderie') ?? at.get('forge');
  if (smelter && _try('fonte', () => { const S = require('./smelting'); return S.open(userId) && S.settle('real', userId, 'real', now).out.total > 0; }, false)) done.push(smelter);
  add('craft', done.length, done[0]);
  const camp = at.get('camp_entrainement');
  if (camp && _try('camp', () => require('./training').open(userId), false)) add('training', conn().prepare("SELECT COUNT(*) n FROM training_sessions WHERE user_id = ? AND status = 'active' AND ready_ms <= ?").get(userId, now).n, camp);
  return out;
}

function view(userId) {
  const list = modes(userId);
  return { modes: list, starter: list.some(m => m.card?.team?.state === 'none') ? _try('premier Digling', () => starter(userId), null) : null, village: _try('rappel', () => village(userId), []),
    climate: _try('climat', () => (conn().prepare("SELECT 1 FROM creatures WHERE owner_id = ? AND scope = 'real' AND test = 0 AND retired_at IS NULL UNION ALL SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? LIMIT 1").get(userId, userId) ? require('./climate').view(userId) : null), null) };   // #279
}

function register(app, { limit }) {
  app.get('/api/daily/hub', limit.challenges, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(view(req.session.userId)); } catch (err) { console.error('[GET /api/daily/hub]', err); return res.status(500).json({ error: 'Erreur serveur.' }); }
  });
}

module.exports = { modes, starter, village, view, register };
