'use strict';
/**
 * diglingStats.js — Statistiques des Diglings selon l'espèce et le niveau (#254, GO du propriétaire du 29/12/2026). SEULE formule : la fiche, les grottes,
 * l'Épreuve des profondeurs et les expéditions la lisent, aucune ne recalcule.
 *
 *   - NIVEAU 1 = statistiques de naissance (`creatures.birth_stats`, jamais réécrites). Au-delà : valeur de naissance + niveau × pas du PROFIL de l'espèce, en
 *     ligne droite. Chaque niveau rapporte au moins 1 PV, 0,1 d'attaque et 0,1 de défense. Le bouclier ne monte pas.
 *   - PROFIL (robuste, offensif, agile, équilibré) : lu dans les statistiques de base de l'espèce, donc sans table d'espèces ni avantage de rareté ; le panel
 *     peut l'imposer espèce par espèce.
 *   - INITIATIVE = `speed` de naissance + points par niveau. Elle ne décide que de l'ordre d'un tour (wildCaveCombat.js).
 *   - VITESSE D'EXPÉDITION, distincte : pourcentage du type de l'espèce (ou imposé), + pas par niveau, plafonné. Récoltes ordinaires seulement.
 *     durée = base × (1 + charge) / (1 + vitesse), à la seconde, jamais sous 5/6 de la base. `load` : charge des sacoches (#256), 0 d'ici là.
 *   - `enabled: false` (panel) : retour aux statistiques de naissance, à la durée de base et à l'ancien bonus de niveau de l'Épreuve des profondeurs.
 * Combats, épreuves et sorties figent leurs valeurs au départ : un réglage ou un niveau gagné ne change jamais ce qui est en cours.
 */
const db = require('./db');

const conn = () => db.getDb();
const STATS = ['hp', 'atk', 'def', 'shield', 'speed'], GROWN = ['hp', 'atk', 'def'];
const PROFILES = ['equilibre', 'robuste', 'offensif', 'agile'];
const TYPES = ['air', 'cristal', 'eau', 'esprit', 'feu', 'foudre', 'glace', 'nature', 'roche', 'terre'];
/** Repère des profils : valeurs médianes du catalogue du 30/12/2026. Écart minimal avec la moyenne pour quitter « équilibré ». */
const REF = { hp: 108, atk: 12.5, def: 12.5, speed: 12 }, EDGE = 0.12;
const MIN_STEP = { hp: 1, atk: 0.1, def: 0.1 }, FLOOR = 5 / 6;

const DEFAULTS = {
  enabled: true,
  growth: {   // % de la valeur de naissance, par niveau après le premier
    equilibre: { hp: 4, atk: 3, def: 2 }, robuste: { hp: 5, atk: 2.5, def: 2.5 }, offensif: { hp: 3.5, atk: 4, def: 1.5 }, agile: { hp: 3.5, atk: 3.5, def: 1.5 },
  },
  initiative: 1,   // points par niveau après le premier
  trip: { base: { air: 5, foudre: 4, eau: 3.5, nature: 3, feu: 2.5, esprit: 2.5, glace: 2, cristal: 1.5, terre: 1, roche: 0.5 }, perLevel: 1.5, max: 20 },
  species: {},     // { id: { profile?, trip? } } : valeurs imposées par le panel
};
const LIMITS = { growth: { hp: [0.5, 10], atk: [0.5, 10], def: [0.5, 10] }, initiative: [0, 5], base: [0, 5], perLevel: [0, 5], max: [0, 20] };

class StatsError extends Error { constructor(message, code = 'bad_setting', status = 400) { super(message); this.code = code; this.status = status; } }
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
const _r1 = n => Math.round(n * 10) / 10;

function init() {
  conn().exec(`CREATE TABLE IF NOT EXISTS digling_stats_settings (
    id         INTEGER PRIMARY KEY CHECK (id = 1),
    data       TEXT    NOT NULL,
    version    INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_by TEXT
  )`);
}
function settings() {
  return require('./viewCache').once('diglingStats', () => {
    let r = null;
    try { r = conn().prepare('SELECT * FROM digling_stats_settings WHERE id = 1').get(); } catch (_) { r = null; }
    const d = _json(r?.data, {}) || {};
    return { enabled: d.enabled ?? DEFAULTS.enabled, growth: Object.fromEntries(PROFILES.map(p => [p, { ...DEFAULTS.growth[p], ...d.growth?.[p] }])), initiative: d.initiative ?? DEFAULTS.initiative,
      trip: { ...DEFAULTS.trip, ...d.trip, base: { ...DEFAULTS.trip.base, ...d.trip?.base } }, species: d.species ?? {}, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
  });
}

/** Réglages du panel : valent pour les combats et départs suivants. Espèce : `null` rend la main au calcul automatique. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = m => { throw new StatsError(m); };
  const obj = (v, label) => { if (!v || typeof v !== 'object' || Array.isArray(v)) bad(`${label} : réglages invalides.`); return Object.entries(v); };
  const num = (v, [lo, hi], label) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) bad(`${label} : nombre entre ${lo} et ${hi}.`); return Math.round(v * 100) / 100; };
  const { version: _v, updatedAt: _a, updatedBy: _b, ...was } = settings(), next = structuredClone(was);
  obj(input, 'Statistiques');
  if (input.enabled !== undefined) { if (typeof input.enabled !== 'boolean') bad('Progression : vrai ou faux.'); next.enabled = input.enabled; }
  if (input.growth !== undefined) for (const [p, g] of obj(input.growth, 'Profils')) {
    if (!PROFILES.includes(p)) bad(`Profil inconnu : ${String(p).slice(0, 40)}.`);
    for (const [k, v] of obj(g, p)) { if (!GROWN.includes(k)) bad(`${p} : statistique inconnue.`); next.growth[p][k] = num(v, LIMITS.growth[k], `${p}, ${k}`); }
  }
  if (input.initiative !== undefined) next.initiative = num(input.initiative, LIMITS.initiative, 'Initiative par niveau');
  if (input.trip !== undefined) for (const [k, v] of obj(input.trip, 'Vitesse d\'expédition')) {
    if (k === 'base') for (const [t, x] of obj(v, 'Vitesse par type')) { if (!TYPES.includes(t)) bad(`Type inconnu : ${String(t).slice(0, 40)}.`); next.trip.base[t] = num(x, LIMITS.base, `Vitesse, ${t}`); }
    else if (k === 'perLevel' || k === 'max') next.trip[k] = num(v, LIMITS[k], k === 'max' ? 'Vitesse maximale' : 'Vitesse par niveau');
    else bad(`Réglage inconnu : ${String(k).slice(0, 40)}.`);
  }
  if (input.species !== undefined) for (const [id, x] of obj(input.species, 'Espèces')) {
    if (!conn().prepare('SELECT 1 FROM creature_species WHERE id = ?').get(id)) bad(`Espèce inconnue : ${String(id).slice(0, 40)}.`);
    const cur = {};
    if (x !== null) for (const [k, v] of obj(x, id)) {
      if (k === 'profile') { if (v === null) continue; if (!PROFILES.includes(v)) bad(`${id} : profil inconnu.`); cur.profile = v; }
      else if (k === 'trip') { if (v !== null) cur.trip = num(v, LIMITS.base, `${id}, vitesse`); } else bad(`${id} : réglage inconnu.`);
    }
    if (Object.keys(cur).length) next.species[id] = cur; else delete next.species[id];
  }
  if (JSON.stringify(was) === JSON.stringify(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO digling_stats_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run('digling_stats_settings', JSON.stringify({ from: was, to: next }), actor);
  });
  return { changed: true };
}

// ── Calcul pur ──────────────────────────────────────────────────────────────────

/** Profil d'une espèce d'après ses statistiques de base : ce qu'elle a de plus marqué face au repère, sinon « équilibré ». */
function profileOf(base = {}) {
  const r = k => (Number(base[k]) || 0) / REF[k], v = { robuste: (r('hp') + r('def')) / 2, offensif: r('atk'), agile: r('speed') };
  const mean = (v.robuste + v.offensif + v.agile) / 3, top = Object.keys(v).reduce((a, k) => (v[k] > v[a] ? k : a));
  return v[top] - mean < EDGE ? 'equilibre' : top;
}
const _profile = (sp, s) => s.species[sp.id]?.profile ?? profileOf(sp.stats);
/** Statistiques à un niveau. `birth` : valeurs de naissance ; rend toujours les cinq, bornées comme avant (PV et attaque ≥ 1). */
function at(birth, level, profile, s = settings()) {
  const n = s.enabled ? Math.max(0, level - 1) : 0, out = {};
  for (const k of STATS) {
    const b = Math.max(k === 'hp' || k === 'atk' ? 1 : 0, Number(birth?.[k]) || 0);
    if (!n || k === 'shield') out[k] = b;
    else if (k === 'speed') out[k] = _r1(b + s.initiative * n);
    else { const v = b + n * Math.max(MIN_STEP[k], b * s.growth[profile][k] / 100); out[k] = k === 'hp' ? Math.round(v) : _r1(v); }
  }
  return out;
}
/** Vitesse d'expédition (en %) d'une espèce à un niveau. */
function speedAt(sp, level, s = settings()) {
  if (!s.enabled) return 0;
  const base = s.species[sp.id]?.trip ?? s.trip.base[sp.typeId] ?? 0;
  return Math.round(Math.min(s.trip.max, base + s.trip.perLevel * Math.max(0, level - 1)) * 100) / 100;
}
/** Durée d'une récolte ordinaire (ms, à la seconde). `speed` et `load` en %. Seule formule du jeu. */
function tripMs(baseMs, speed = 0, load = 0) {
  if (!speed && !load) return Math.round(baseMs);
  const sec = baseMs / 1000;
  return Math.max(Math.ceil(sec * FLOOR), Math.round(sec * (1 + load / 100) / (1 + speed / 100))) * 1000;
}

/** Statistiques effectives d'un individu. `sp` : { id, typeId, stats } de son espèce. */
const effective = ({ birth, level = 1, sp }, s = settings()) => at(birth, level, _profile(sp, s), s);
/** Bloc de la fiche : profil, gains du prochain niveau (null au niveau maximum ou progression coupée) et vitesse d'expédition. */
function growthView({ birth, level = 1, sp, maxLevel, grows = true }, s = settings()) {
  if (!s.enabled) return null;
  const profile = _profile(sp, s), now = at(birth, level, profile, s), more = grows && level < maxLevel ? at(birth, level + 1, profile, s) : null;
  return { profile, next: more && Object.fromEntries(STATS.filter(k => more[k] > now[k]).map(k => [k, _r1(more[k] - now[k])])), trip: speedAt(sp, level, s), tripNext: more ? speedAt(sp, level + 1, s) : null };
}

/** Panel : catalogue complet avec ses valeurs aux niveaux 1, 5 et maximum, et la durée d'une récolte. Jamais envoyé aux joueurs (espèces secrètes). */
function adminView() {
  const s = settings(), creatures = require('./creatures'), max = require('./training').settings().curve.maxLevel, baseMs = require('./creatureExplore').settings().normal.durationMinutes * 60_000;
  const levels = [...new Set([1, Math.min(5, max), max])];
  return { settings: s, defaults: DEFAULTS, limits: LIMITS, profiles: PROFILES, types: TYPES, levels, baseMs, floorMs: Math.ceil(baseMs / 1000 * FLOOR) * 1000,
    species: conn().prepare('SELECT id FROM creature_species ORDER BY id').all().map(({ id }) => {
      const sp = creatures.speciesView(id, true), v = { id, typeId: sp.typeId, stats: sp.stats }, profile = _profile(v, s);
      return { id, name: sp.names?.fr ?? id, rarity: sp.rarity, type: sp.typeId, profile, auto: profileOf(sp.stats), forced: s.species[id] ?? null,
        at: levels.map(level => { const speed = speedAt(v, level, s); return { level, ...at(sp.stats, level, profile, s), trip: speed, tripMs: tripMs(baseMs, speed) }; }) };
    }),
    recent: conn().prepare("SELECT created_at at, actor, details FROM creature_audit WHERE action = 'digling_stats_settings' ORDER BY id DESC LIMIT 10").all() };
}

/** Panel : GET et PUT des réglages. */
function register(app, { requireAdmin, actorOf }) {
  const run = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.json(fn(req)); } catch (err) {
      if (err instanceof StatsError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[/api/admin/digling-stats]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/digling-stats', requireAdmin, run(() => adminView()));
  app.put('/api/admin/digling-stats', requireAdmin, run(req => ({ ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...adminView() })));
}

module.exports = { STATS, PROFILES, TYPES, DEFAULTS, LIMITS, FLOOR, StatsError, init, settings, updateSettings, profileOf, at, speedAt, tripMs, effective, growthView, adminView, register };
