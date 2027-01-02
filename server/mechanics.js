'use strict';
/**
 * mechanics.js — Atelier de mécanique du village (#287, GO du propriétaire du 31/12/2026).
 *
 *   - BÂTIMENT `mecanique` (type « mechanics », 2×1) : placement et coût du moteur commun, un seul, sans niveau. Son prix ne demande ni lingot, ni planche, ni pièce mécanique.
 *   - PIÈCES : engrenage, ressort, axe. Un lingot de fer et un lingot d'un métal que la Fonderie sait fondre (smelting.js). Rangées dans l'inventaire permanent, provenance
 *     « Fabrication » ; ressources NON minières (`registerResourceSource`) : jamais minées, vendues, achetées ni échangées, donc aucune conversion profitable.
 *   - USAGE : AUCUN pour l'instant. Préparatoires : aucune recette du jeu n'en demande, et l'écran le dit. Le puisage automatique (#237) est suspendu et rien ici ne le prépare en cachette.
 *   - FABRICATION : un lot à la fois, tout débité au lancement, échéance serveur, récupération volontaire et unique ; coût, durée et version figés au lancement.
 *   - AJOUTER une pièce = une entrée dans PARTS et DEFAULTS.parts, et son image.
 */
const db        = require('./db');
const monuments = require('./monuments');
const origins   = require('./resourceOrigins');
const previews  = require('./previews');
const village   = require('./village');

const conn = () => db.getDb();
const KEY = 'mechanics', TYPE = 'mecanique', KIND = 'mechanics';
const { VillageError } = village;
const { craftMs } = require('../public/js/playerLevel').PlayerLevel;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const _part = (id, file, icon, color, names) => ({ id, category: 'refined', rarity: 'rare', icon, color, image: `/assets/village/v1/${file}-256.webp`, names });

const PARTS = [
  _part('engrenage', 'part-gear', '⚙️', '#c9a24a', N('Engrenage', 'Gear', 'Tandwiel', 'Engranaje', 'Ingranaggio')),
  _part('ressort', 'part-spring', '🌀', '#c3ccd6', N('Ressort', 'Spring', 'Veer', 'Muelle', 'Molla')),
  _part('axe_mecanique', 'part-axle', '🔩', '#8fb6bd', N('Axe mécanique', 'Mechanical axle', 'Mechanische as', 'Eje mecánico', 'Asse meccanico')),
];
const BY_ID = new Map(PARTS.map(p => [p.id, p]));
/** Barème de départ, réglable au panel : peu de fer et de charbon (rares, #288), un débouché pour l'or, l'argent et le platine. */
const DEFAULTS = { maxQty: 5, parts: {
  engrenage: { enabled: true, minutes: 10, coins: 500, materials: { lingot_fer: 1, lingot_or: 1 } },
  ressort: { enabled: true, minutes: 8, coins: 500, materials: { lingot_fer: 1, lingot_argent: 1 } },
  axe_mecanique: { enabled: true, minutes: 12, coins: 1000, materials: { lingot_fer: 1, lingot_platine: 1 } },
} };
const LIMITS = { maxQty: [1, 50], minutes: [1, 1440], coins: [0, 1_000_000], material: [1, 1000] };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS mechanics_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS mechanics_crafts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mechanics_crafts_active ON mechanics_crafts (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_mechanics_crafts_user ON mechanics_crafts (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_mechanics_crafts_no_delete BEFORE DELETE ON mechanics_crafts
      BEGIN SELECT RAISE(ABORT, 'Fabrications conservées (#287)'); END;
  `);
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  monuments.registerResourceSource(KEY, _circulating);
  origins.register(KEY, 'crafting', () => PARTS.map(p => p.id));
}

/** Pièces en circulation : rien tant que l'atelier n'est pas public, puis conservées si un joueur en possède. */
const _circulating = () => (isPublic() ? PARTS : PARTS.filter(p => conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(p.id)));

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Ouvert à ce compte : drapeau, vrai village et vraie fonte (sans lingots, l'atelier ne servirait à rien). */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && require('./smelting').scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM mechanics_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {});
  return { maxQty: d.maxQty ?? DEFAULTS.maxQty, parts: Object.fromEntries(PARTS.map(({ id }) => [id, structuredClone({ ...DEFAULTS.parts[id], ...(d.parts?.[id] ?? {}) })])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = (m, code = 'bad_setting') => { throw new VillageError(400, m, code); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const before = settings(), next = { maxQty: before.maxQty, parts: structuredClone(before.parts) };
  const int = (v, k, label) => { const [lo, hi] = LIMITS[k]; if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${label} : entier entre ${lo} et ${hi}.`); return v; };
  if (input.maxQty !== undefined) next.maxQty = int(input.maxQty, 'maxQty', 'Pièces par lot');
  for (const [id, x] of Object.entries(input.parts ?? {})) {
    const p = BY_ID.get(id); if (!p) bad(`Pièce inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = next.parts[id], label = p.names.fr;
    if (x?.enabled !== undefined) { if (typeof x.enabled !== 'boolean') bad(`${label} : ouverte = vrai ou faux.`); cur.enabled = x.enabled; }
    for (const k of ['minutes', 'coins']) if (x?.[k] !== undefined) cur[k] = int(x[k], k, `${label} : ${k === 'coins' ? 'pièces' : k}`);
    for (const [m, q] of Object.entries(x?.materials ?? {})) { if (!Object.hasOwn(cur.materials, m)) bad(`${label} : ingrédient inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe'); cur.materials[m] = int(q, 'material', `${label} : ${m}`); }
  }
  const changes = {};
  if (next.maxQty !== before.maxQty) changes.maxQty = { from: before.maxQty, to: next.maxQty };
  for (const { id } of PARTS) if (JSON.stringify(next.parts[id]) !== JSON.stringify(before.parts[id])) changes[id] = { from: before.parts[id], to: next.parts[id] };
  if (Object.keys(changes).length) db.runTransaction(() => {
    conn().prepare(`INSERT INTO mechanics_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    _audit('mechanics_settings', changes, actor);
  });
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

/** Main experte (#160) : % de durée en moins sur les nouvelles commandes. */
const craftPct = userId => require('./playerXp').effectOf(userId, 'main_experte');
const active = userId => conn().prepare('SELECT * FROM mechanics_crafts WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;
function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'mechanics_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'mechanics_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ton Atelier de mécanique.', 'mechanics_required');
    return fn(ctx, active(userId));
  });
}
/** Lance un lot. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const id = String(body.item ?? ''), qty = body.qty ?? 1;
  if (!BY_ID.has(id)) throw new VillageError(400, 'Recette inconnue.', 'bad_item');
  return _op(userId, 'mechanics_start', body, opts, ({ scope, stockKey, req, now }, cur) => {
    const s = settings(), x = s.parts[id];
    if (cur) throw new VillageError(409, 'L\'atelier est déjà occupé.', 'mechanics_busy');
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const pct = craftPct(userId);
    if (body.pct !== undefined && body.pct !== pct) throw new VillageError(409, 'La durée vient de changer : vérifie-la.', 'recipe_changed');
    const cost = { coins: x.coins * qty, gems: 0, fragments: 0, materials: Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty])) };
    const paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + craftMs(x.minutes * 60_000 * qty, pct);
    const craftId = Number(conn().prepare('INSERT INTO mechanics_crafts (user_id, item, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, id, qty, JSON.stringify(cost), s.version, now, readyMs).lastInsertRowid);
    const result = { craftId, item: id, qty, readyMs };
    return { payload: { ...result, version: s.version, ...(pct ? { pct } : {}) }, cost, result, paid };
  });
}
/** Range le lot prêt dans l'inventaire. Une seule fois, même depuis deux appareils, même recette en pause. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'mechanics_collect', body, opts, ({ now }, cur) => {
    const gone = () => new VillageError(409, 'Ce lot a déjà été récupéré.', 'mechanics_empty');
    if (!cur || (body.craftId !== undefined && body.craftId !== cur.id)) throw gone();
    if (now < cur.ready_ms) throw new VillageError(409, 'La fabrication n\'est pas terminée.', 'mechanics_wait');
    if (conn().prepare('UPDATE mechanics_crafts SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw gone();
    const owned = monuments.adjustStock('real', userId, cur.item, cur.qty, { kind: 'crafted', ref: `mechanics:${cur.id}` }), out = { craftId: cur.id, item: cur.item, qty: cur.qty };
    return { payload: out, result: { ...out, owned } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `mechanics` de la vue du village ; null = fermé pour ce compte. */
function villageView(userId) {
  if (!open(userId)) return null;
  const s = settings(), j = active(userId), stock = monuments.stockOf('real', userId), res = monuments.resources();
  const ids = [...new Set(PARTS.flatMap(p => Object.keys(s.parts[p.id].materials)))].filter(k => res.has(k));
  return { type: TYPE, version: s.version, maxQty: s.maxQty, pct: craftPct(userId), items: PARTS.map(p => ({ id: p.id, names: p.names, image: p.image, icon: p.icon, owned: stock[p.id] ?? 0, ...s.parts[p.id] })),
    resources: Object.fromEntries(ids.map(k => [k, { names: res.get(k).names, image: res.get(k).image, icon: res.get(k).icon ?? null }])),
    job: j ? { id: j.id, item: j.item, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

function adminView() {
  const one = (sql, ...a) => conn().prepare(sql).get(...a).n, res = monuments.resources(), ids = new Set(PARTS.flatMap(p => Object.keys(DEFAULTS.parts[p.id].materials)));
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, parts: PARTS.map(p => ({ id: p.id, name: p.names.fr, icon: p.icon })),
    materials: Object.fromEntries([...ids].map(id => [id, res.get(id)?.names?.fr ?? id])),
    stats: { buildings: one("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?", TYPE), running: one('SELECT COUNT(*) n FROM mechanics_crafts WHERE collected_ms IS NULL'),
      made: Object.fromEntries(PARTS.map(p => [p.id, one('SELECT COALESCE(SUM(qty), 0) n FROM mechanics_crafts WHERE item = ? AND collected_ms IS NOT NULL', p.id)])) } };
}

/** Admin : GET et PUT /api/admin/mechanics { maxQty?, parts? }. Joueur : actions dans villageRoutes.js. */
function register(app, { requireAdmin, actorOf }) {
  const wrap = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) {
      if (err instanceof VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[admin/mechanics]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/mechanics', requireAdmin, wrap(adminView));
  app.put('/api/admin/mechanics', requireAdmin, wrap(req => ({ ok: true, ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), view: adminView() })));
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue287-mechanics-public-2026-12-31',
    note: 'Demande du propriétaire du 31/12/2026 (#287 : Atelier de mécanique, engrenages, ressorts, axes et fonte multi-métaux, déployés après tests) + politique bêta #139 : ouvert à tous les inscrits. Aucun puisage automatique (#237 suspendu)' },
];
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn(), out = [];
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_mechanics', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[mécanique] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[mécanique] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, PARTS, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings, start, collect, villageView, adminView, register };
