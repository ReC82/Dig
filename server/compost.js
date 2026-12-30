'use strict';
/**
 * compost.js — Composteur du village : matières végétales → engrais, qui accélère une culture (#239, GO du propriétaire du 29/12/2026).
 *
 *   - BÂTIMENT `composteur` (type « compost », 2×1) : placement et coût du moteur commun (server/village.js), un seul, sans niveau.
 *   - RECETTES : catalogue extensible (RECIPES). Végétaux seulement, d'expédition ou de culture : jamais une graine, un butin de chasse, une monnaie ni
 *     un matériau de la mine (`isIngredient`, vérifié aussi au panel). La première ne demande rien de cultivé.
 *   - FERMENTATION : un seul lot à la fois, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et unique.
 *     Coût, quantité, durée et version FIGÉS au lancement. Au plus `maxOwned` engrais, lot compris. Aucune relance automatique.
 *   - ENGRAIS (`engrais`) : inventaire permanent, ni vendu, ni échangé, ni miné. Son effet est dans crops.fertilize : `boostPct` % du temps restant en
 *     moins à chaque application, cumulable (GO du 30/12/2026). Il s'utilise même composteur en pause.
 *   - DRAPEAU `compost` (#131) : OFF = ni construction, ni lot, ni nouvel engrais posé ; composteurs, lots, stock et cultures accélérées conservés.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 */
const db        = require('./db');
const forage    = require('./creatureForage');
const monuments = require('./monuments');
const previews  = require('./previews');
const village   = require('./village');

const conn = () => db.getDb();
const KEY = 'compost', TYPE = 'composteur', KIND = 'compost';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const FERTILIZER = { id: 'engrais', category: 'refined', rarity: 'commun', icon: '🌱', color: '#6b4a2b', image: '/assets/village/v1/fertilizer-256.webp',
  names: { fr: 'Engrais', en: 'Fertiliser', nl: 'Meststof', es: 'Abono', it: 'Concime' } };
/** Recettes connues. En ajouter une = une ligne ici et dans DEFAULTS. */
const RECIPES = [
  { id: 'herbes', names: { fr: 'Herbes et baies', en: 'Herbs and berries', nl: 'Kruiden en bessen', es: 'Hierbas y bayas', it: 'Erbe e bacche' } },
  { id: 'paille', names: { fr: 'Paille de blé', en: 'Wheat straw', nl: 'Tarwestro', es: 'Paja de trigo', it: 'Paglia di grano' } },
  // #240 : une recette par plante ordinaire, montrée quand le joueur connaît la plante
  { id: 'radis', names: { fr: 'Radis d\'ambre', en: 'Amber radish', nl: 'Barnsteenradijs', es: 'Rábano de ámbar', it: 'Ravanello d\'ambra' } },
  { id: 'braise', names: { fr: 'Cendrelle', en: 'Emberleaf', nl: 'Gloeiblad', es: 'Brasilla', it: 'Bracella' } },
  { id: 'nebelis', names: { fr: 'Nébélique', en: 'Nebelberry', nl: 'Nebelbes', es: 'Baya de nebelis', it: 'Bacca di nebelis' } },   // #241 : fruit du verger
  { id: 'perles', names: { fr: 'Perle des marais', en: 'Marsh pearl', nl: 'Moerasparel', es: 'Perla del pantano', it: 'Perla di palude' } },
];
const BY_ID = new Map(RECIPES.map(r => [r.id, r]));
/** Barème de départ proposé par le propriétaire (tools/balance/compost-239-sim.js), réglable au panel. */
const DEFAULTS = {
  boostPct: 20, maxOwned: 10,
  recipes: {
    herbes: { enabled: true, minutes: 20, output: 1, materials: { herbes: 3, baies: 2 } },
    paille: { enabled: true, minutes: 20, output: 1, materials: { ble: 2, herbes: 2 } },
    radis:  { enabled: true, minutes: 20, output: 1, materials: { radis_ambre: 2, herbes: 1 } },
    braise: { enabled: true, minutes: 10, output: 1, materials: { cendrelle: 2 } },                 // la plus rapide
    nebelis: { enabled: true, minutes: 20, output: 2, materials: { nebelique: 3, herbes: 1 } },
    perles: { enabled: true, minutes: 30, output: 2, materials: { perle_marais: 3, herbes: 2 } },   // deux engrais d'un coup
  },
};
const LIMITS = { boostPct: [1, 50], maxOwned: [1, 100], minutes: [1, 1440], output: [1, 10], material: [1, 1000] };
const GLOBALS = { boostPct: 'Temps restant en moins (%)', maxOwned: 'Engrais au plus' };
/** Végétal d'expédition, de culture ou du verger (#241). */
const _res = id => forage.resource(id) ?? require('./orchard').resource(id);
/** Ingrédient admis : végétal qui n'est pas une graine. */
const isIngredient = id => _res(id)?.food === 'plant';

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS compost_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS compost_batches (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      recipe       TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_compost_batches_active ON compost_batches (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_compost_batches_user ON compost_batches (user_id, id);
  `);
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  // Au catalogue commun dès l'ouverture, puis tant qu'un joueur en possède (un OFF ne masque rien)
  monuments.registerResourceSource(KEY, () => (isPublic() || conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(FERTILIZER.id) ? [FERTILIZER] : []));
  require('./resourceOrigins').register(KEY, 'crafting', () => [FERTILIZER.id]);   // #226
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Vrai village et vraies cultures seulement : un engrais sans champ ne servirait à rien. */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && require('./crops').scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM compost_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { boostPct: d.boostPct ?? DEFAULTS.boostPct, maxOwned: d.maxOwned ?? DEFAULTS.maxOwned,
    recipes: Object.fromEntries(RECIPES.map(({ id }) => [id, structuredClone({ ...DEFAULTS.recipes[id], ...(d.recipes?.[id] ?? {}) })])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), next = { recipes: structuredClone(before.recipes) };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  for (const [k, label] of Object.entries(GLOBALS)) next[k] = input[k] !== undefined ? int(input[k], LIMITS[k], label) : before[k];
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const r = BY_ID.get(id);
    if (!r) throw new VillageError(400, `Recette inconnue : ${String(id).slice(0, 40)}.`, 'bad_recipe');
    const cur = next.recipes[id], label = r.names.fr;
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    if (x?.output !== undefined) cur.output = int(x.output, LIMITS.output, `${label} : engrais par lot`);
    if (x?.materials !== undefined) {
      if (!x.materials || typeof x.materials !== 'object' || Array.isArray(x.materials) || !Object.keys(x.materials).length) throw new VillageError(400, `${label} : il faut au moins un ingrédient.`, 'bad_recipe');
      const mats = {};
      for (const [m, q] of Object.entries(x.materials)) {
        if (!isIngredient(m)) throw new VillageError(400, `${label} : « ${String(m).slice(0, 40)} » refusé. Végétaux d'expédition ou de culture seulement (jamais de graine, de monnaie ni de matériau de la mine).`, 'bad_material');
        mats[m] = int(q, LIMITS.material, `${label} : ${m}`);
      }
      cur.materials = village.checkRecipe({ materials: mats }, label).materials;
    }
  }
  for (const { id, names } of RECIPES) if (next.recipes[id].output > next.maxOwned) throw new VillageError(400, `${names.fr} : pas plus d'engrais par lot que le maximum possédé.`, 'bad_setting');
  const changes = {};
  for (const k of Object.keys(GLOBALS)) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  for (const { id } of RECIPES) if (JSON.stringify(next.recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: next.recipes[id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO compost_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
      conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('compost_settings', JSON.stringify(changes), actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Fermentation ─────────────────────────────────────────────────────────────────

const active = userId => conn().prepare('SELECT * FROM compost_batches WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;
const stockOf = userId => monuments.stockOf('real', userId)[FERTILIZER.id] ?? 0;

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'compost_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'compost_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ton composteur.', 'compost_required');
    return fn(ctx, active(userId));
  });
}

/** Lance un lot. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const r = BY_ID.get(String(body.recipe ?? ''));
  if (!r) throw new VillageError(400, 'Recette inconnue.', 'bad_recipe');
  return _op(userId, 'compost_start', body, opts, ({ scope, stockKey, req, now }, cur) => {
    if (cur) throw new VillageError(409, 'Un lot fermente déjà.', 'compost_busy');
    const s = settings(), x = s.recipes[r.id];
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    if (stockOf(userId) + x.output > s.maxOwned) throw new VillageError(409, `Au plus ${s.maxOwned} engrais.`, 'compost_full');
    const cost = { coins: 0, gems: 0, fragments: 0, materials: x.materials };
    const paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + x.minutes * 60_000;
    const id = Number(conn().prepare('INSERT INTO compost_batches (user_id, recipe, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, r.id, x.output, JSON.stringify(x.materials), s.version, now, readyMs).lastInsertRowid);
    return { payload: { batchId: id, recipe: r.id, qty: x.output, readyMs, version: s.version }, cost, result: { batchId: id, recipe: r.id, qty: x.output, readyMs }, paid };
  });
}

/** Range l'engrais prêt dans l'inventaire : une seule fois, même depuis deux appareils. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'compost_collect', body, opts, ({ now }, cur) => {
    if (!cur || (body.batchId !== undefined && body.batchId !== cur.id)) throw new VillageError(409, 'Ce lot a déjà été récupéré.', 'compost_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'Le compost fermente encore.', 'compost_wait');
    if (conn().prepare('UPDATE compost_batches SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw new VillageError(409, 'Ce lot a déjà été récupéré.', 'compost_empty');
    monuments.adjustStock('real', userId, FERTILIZER.id, cur.qty, { kind: 'compost', ref: `compost:${cur.id}` });
    const out = { batchId: cur.id, item: FERTILIZER.id, qty: cur.qty };
    return { payload: out, result: { ...out, owned: stockOf(userId) } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `compost` de la vue du village ; null = fermé pour ce compte. */
function villageView(userId) {
  if (!open(userId)) return null;
  const s = settings(), j = active(userId), hidden = require('./crops').unknownHarvests(userId);
  const shown = RECIPES.filter(r => !Object.keys(s.recipes[r.id].materials).some(k => hidden.has(k)));   // #240 : aucun indice sur une plante inconnue
  return { type: TYPE, version: s.version, boostPct: s.boostPct, maxOwned: s.maxOwned, item: FERTILIZER, owned: stockOf(userId),
    recipes: shown.map(r => ({ ...r, ...s.recipes[r.id] })),
    sources: require('./ragePotionCraft').sourcesFor(userId, shown.flatMap(r => Object.keys(s.recipes[r.id].materials))),
    resources: Object.fromEntries(shown.flatMap(r => Object.keys(s.recipes[r.id].materials)).map(k => [k, _res(k)]).filter(x => x[1]).map(([k, r]) => [k, { names: r.names, image: r.image }])),   // #240 : nom et image de chaque ingrédient
    job: j ? { id: j.id, recipe: j.recipe, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

function adminView() {
  const c = conn(), one = sql => c.prepare(sql).get().n;
  return {
    feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, recipes: RECIPES.map(r => ({ id: r.id, name: r.names.fr })),
    ingredients: [...forage.RESOURCES, ...require('./orchard').RESOURCES].filter(r => isIngredient(r.id)).map(r => ({ id: r.id, name: r.names.fr })),
    stats: { buildings: one(`SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = '${TYPE}'`), made: one('SELECT COALESCE(SUM(qty), 0) n FROM compost_batches WHERE collected_ms IS NOT NULL'),
      players: one('SELECT COUNT(DISTINCT user_id) n FROM compost_batches'), stock: one(`SELECT COALESCE(SUM(qty), 0) n FROM inventory_stock WHERE item = '${FERTILIZER.id}'`),
      used: one("SELECT COALESCE(SUM(COALESCE(boost_count, 1)), 0) n FROM village_crops WHERE scope = 'real' AND boost_pct IS NOT NULL AND COALESCE(ended, '') <> 'uproot'") },
    recent: c.prepare('SELECT * FROM compost_batches ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, recipe: r.recipe, qty: r.qty,
      cost: _json(r.cost, null), startedAt: r.started_ms, readyAt: r.ready_ms, collectedAt: r.collected_ms })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue239-compost-beta-public-2026-12-30',
    note: 'GO du propriétaire du 29/12/2026 (#239 : composteur et engrais, lot fonctionnel réel, « GO bêta réelle après tests ») + politique bêta #139 : composteur ouvert à tous les inscrits' },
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
        c.prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[composteur] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[composteur] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, FERTILIZER, RECIPES, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, isIngredient, settings, updateSettings, stockOf, start, collect, villageView, adminView };
