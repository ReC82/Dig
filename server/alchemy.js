'use strict';
/**
 * alchemy.js — Atelier d'alchimie du village : fabrication de catalyseurs d'éclosion (#169, GO du propriétaire du
 * 25/12/2026 ; bâtiment noté dans la vision #161, dont RIEN d'autre n'est implémenté ici).
 *
 * Règles (vérifiées par test/alchemy-169.test.js) :
 *   - BÂTIMENT `alchimie` (kind « alchemy ») du catalogue du village #136 : placement, coût, maison obligatoire,
 *     atomicité et idempotence du village ; permanent entre saisons.
 *   - RECETTES : 3 catalyseurs (retrait de 10 / 30 / 60 min). Coût strictement proportionnel aux minutes : 1 gemme +
 *     2 charbons par tranche de 10 min, sans bonus de rendement caché. Tout est réglable dans le panel (minutes, recette,
 *     fabrication ouverte, quantité par commande), avec un avertissement si la proportion n'est plus respectée.
 *   - RECETTES NATURELLES (#188, GO du 27/12/2026) : le même catalyseur, sans gemme, avec les ressources des lieux découverts en aventure : 2 unités
 *     + 2 charbons par tranche de 10 min, chacune des huit ressources servant une fois. Montrée quand le joueur connaît (ou possède) chaque ingrédient.
 *   - RECETTES CULTIVÉES (#240) : troisième choix facultatif, une seule plante rare du village par catalyseur, 1 unité + 2 charbons par tranche de 10 min
 *     (une récolte moyenne = 30 min). Montrée quand le joueur connaît la plante. Les deux autres recettes ne changent pas.
 *   - RECETTES DU VERGER (#241) : quatrième choix facultatif, 2 fruits d'éclat + 2 charbons par tranche de 10 min. Montrée quand le joueur connaît l'Éclatier.
 *   - FABRICATION instantanée et volontaire, seulement avec l'atelier construit : débit (matériaux, gemmes) et stock dans
 *     la même transaction que le journal du village (même clé → même résultat, jamais deux débits). Aucune fabrication
 *     automatique, aucun achat de gemmes, aucune revente ni échange.
 *   - UTILISATION (server/creatures.js, `catalyst`) : retrait unique de temps restant sur un œuf au chaud ET soigné.
 *   - STOCK serveur par portée (réel / bac à sable), journal en ajout seul. Il a ses PROPRES tables, jamais mêlées aux potions de Rage :
 *     celles-ci se préparent dans le même bâtiment depuis #228 (ragePotionCraft.js), dans leur propre stock (rage.js).
 *   - DRAPEAU `alchemy` (#131) : OFF = ni fabrication ni utilisation, bâtiments et stocks conservés. Privé/pilote =
 *     RÉEL pour les comptes listés (comme `rage`) ; public = tous les inscrits.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');

const conn = () => db.getDb();
const KEY = 'alchemy';
const TYPE = 'alchimie';
const KIND = 'alchemy';
const MAX_MINUTES = 1440, MAX_CRAFT = 99;

// Espace insécable avant le niveau (jamais « I » seul à la ligne à 320 px).
const ITEMS = [
  { id: 'catalyst_1', tier: 1, icon: '🧪', image: '/assets/alchemy/catalyst_1-128.webp',
    names: { fr: 'Catalyseur d\'éclosion\u00a0I', en: 'Hatching Catalyst\u00a0I', nl: 'Broedkatalysator\u00a0I', es: 'Catalizador de eclosión\u00a0I' } },
  { id: 'catalyst_2', tier: 2, icon: '🧪', image: '/assets/alchemy/catalyst_2-128.webp',
    names: { fr: 'Catalyseur d\'éclosion\u00a0II', en: 'Hatching Catalyst\u00a0II', nl: 'Broedkatalysator\u00a0II', es: 'Catalizador de eclosión\u00a0II' } },
  { id: 'catalyst_3', tier: 3, icon: '🧪', image: '/assets/alchemy/catalyst_3-128.webp',
    names: { fr: 'Catalyseur d\'éclosion\u00a0III', en: 'Hatching Catalyst\u00a0III', nl: 'Broedkatalysator\u00a0III', es: 'Catalizador de eclosión\u00a0III' } },
];
const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
const _r = (gems, charbon) => ({ coins: 0, gems, fragments: 0, materials: { charbon } });
const _n = (charbon, plants) => ({ coins: 0, gems: 0, fragments: 0, materials: { ...plants, charbon } });
/** Barème proposé dans le ticket (réglable, réversible) : 1 gemme + 2 charbons par tranche de 10 minutes. */
const DEFAULTS = {
  maxCraft: 10,
  recipes: {
    catalyst_1: { minutes: 10, enabled: true, recipe: _r(1, 2), natural: _n(2, { pomme: 2 }), grown: _n(2, { prismefleur: 1 }), orchard: _n(2, { fruit_eclat: 2 }) },
    catalyst_2: { minutes: 30, enabled: true, recipe: _r(3, 6), natural: _n(6, { saxifrage: 2, champignon: 2, algues: 2 }), grown: _n(6, { givretille: 3 }), orchard: _n(6, { fruit_eclat: 6 }) },
    catalyst_3: { minutes: 60, enabled: true, recipe: _r(6, 12), natural: _n(12, { racine_doree: 3, airelle: 3, luciole: 3, plume: 3 }), grown: _n(12, { sauge_lune: 6 }), orchard: _n(12, { fruit_eclat: 12 }) },
  },
};

const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS alchemy_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS alchemy_stock (
      scope      TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, item)
    );
    CREATE TABLE IF NOT EXISTS alchemy_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('craft', 'use')),
      ref        TEXT    NOT NULL,
      details    TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_alchemy_ledger_ref ON alchemy_ledger (scope, user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_alchemy_ledger_no_update BEFORE UPDATE ON alchemy_ledger
      BEGIN SELECT RAISE(ABORT, 'alchemy_ledger est en ajout seul (#169)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_alchemy_ledger_real_no_delete BEFORE DELETE ON alchemy_ledger WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel de l''alchimie en ajout seul (#169)'); END;
    CREATE TABLE IF NOT EXISTS alchemy_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_alchemy_audit_no_update BEFORE UPDATE ON alchemy_audit
      BEGIN SELECT RAISE(ABORT, 'alchemy_audit est en ajout seul (#169)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_alchemy_audit_no_delete BEFORE DELETE ON alchemy_audit
      BEGIN SELECT RAISE(ABORT, 'alchemy_audit est en ajout seul (#169)'); END;
  `);
  // Constructible seulement si le drapeau est ouvert à ce compte (sinon « bientôt »). uid 0 = joueur ordinaire (vue du panel).
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

function _sandbox(uid, verb) {
  let n = 0;
  for (const t of ['alchemy_stock', 'alchemy_ledger']) {
    const all = uid === previews.SHARED;
    const st = conn().prepare(`${verb} ${t} WHERE scope = 'sandbox'${all ? '' : ' AND user_id = ?'}`);
    const args = all ? [] : [uid];
    n += verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
  }
  return n;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function open(userId) { try { return previews.access(KEY, userId).allowed === true; } catch (_) { return false; } }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM alchemy_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const recipes = {};
  for (const it of ITEMS) recipes[it.id] = { ...DEFAULTS.recipes[it.id], ...(d.recipes?.[it.id] ?? {}) };
  return { maxCraft: d.maxCraft ?? DEFAULTS.maxCraft, recipes, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

/** Coût ramené à une minute, identique pour tous les niveaux ? (information du panel : « strictement proportionnel ») */
function isProportional(s = settings()) {
  const flat = x => ({ coins: x.recipe.coins, gems: x.recipe.gems, fragments: x.recipe.fragments, ...x.recipe.materials });
  const [ref, ...others] = Object.values(s.recipes);
  const a = flat(ref);
  return others.every(x => {
    const b = flat(x);
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => (a[k] ?? 0) * x.minutes === (b[k] ?? 0) * ref.minutes);
  });
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings();
  const next = { maxCraft: before.maxCraft, recipes: structuredClone(before.recipes) };
  const int = (v, min, max, label) => {
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw new VillageError(400, `${label} : entier entre ${min} et ${max}.`, 'bad_setting');
    return n;
  };
  if (input.maxCraft !== undefined) next.maxCraft = int(input.maxCraft, 1, MAX_CRAFT, 'Quantité maximum par commande');
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const it = BY_ID.get(id);
    if (!it) throw new VillageError(400, `Catalyseur inconnu : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = next.recipes[id];
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, 1, MAX_MINUTES, `${it.names.fr} : minutes`);
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${it.names.fr} : fabrication ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.recipe !== undefined) {
      cur.recipe = village.checkRecipe(x.recipe, it.names.fr);
      if (!cur.recipe.coins && !cur.recipe.gems && !cur.recipe.fragments && !Object.keys(cur.recipe.materials).length) {
        throw new VillageError(400, `${it.names.fr} : une recette ne peut pas être gratuite.`, 'bad_recipe');
      }
    }
    for (const [k, label] of [['natural', 'naturelle'], ['grown', 'cultivée'], ['orchard', 'du verger']]) if (x?.[k] !== undefined) {   // null = recette retirée
      cur[k] = x[k] === null ? null : village.checkRecipe(x[k], `${it.names.fr}, recette ${label}`);
      if (cur[k] && !Object.keys(cur[k].materials).length) throw new VillageError(400, `${it.names.fr} : une recette ${label} demande des ressources.`, 'bad_recipe');
    }
  }
  const changes = {};
  if (next.maxCraft !== before.maxCraft) changes.maxCraft = { from: before.maxCraft, to: next.maxCraft };
  for (const it of ITEMS) if (JSON.stringify(next.recipes[it.id]) !== JSON.stringify(before.recipes[it.id])) changes[it.id] = { from: before.recipes[it.id], to: next.recipes[it.id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO alchemy_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify(next), actor);
      conn().prepare('INSERT INTO alchemy_audit (action, details, actor) VALUES (?, ?, ?)').run('settings', JSON.stringify(changes), actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes, proportional: isProportional() };
}

// ── Stock ────────────────────────────────────────────────────────────────────────

function stockOf(scope, userId) {
  return Object.fromEntries(conn().prepare('SELECT item, qty FROM alchemy_stock WHERE scope = ? AND user_id = ? AND qty > 0').all(scope, userId).map(r => [r.item, r.qty]));
}
/** Mouvement de stock, à appeler DANS une transaction : stock et journal ensemble, `ref` unique par compte. */
function adjust(scope, userId, item, delta, { kind, ref, details = null }) {
  const qty = (stockOf(scope, userId)[item] ?? 0) + delta;
  if (qty < 0) throw new VillageError(409, 'Tu n\'as pas ce catalyseur.', 'no_catalyst');
  conn().prepare(`INSERT INTO alchemy_stock (scope, user_id, item, qty) VALUES (?, ?, ?, ?)
    ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(scope, userId, item, qty);
  conn().prepare('INSERT INTO alchemy_ledger (scope, user_id, item, delta, qty_after, kind, ref, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(scope, userId, item, delta, qty, kind, ref, details ? JSON.stringify(details) : null);
  return qty;
}

/** Catalyseur connu + ses minutes actuelles, ou null. */
function item(id, s = settings()) {
  const it = BY_ID.get(String(id ?? ''));
  return it ? { ...it, ...s.recipes[it.id] } : null;
}

// ── Vues joueur ─────────────────────────────────────────────────────────────────

/** Bloc `alchemy` de la vue du village (écran de l'atelier) ; null = drapeau fermé pour ce compte. */
function villageView(userId, scope) {
  if (!open(userId)) return null;
  const s = settings(), own = stockOf(scope, userId);
  const items = ITEMS.map(it => ({ ...it, ...s.recipes[it.id], natural: _knows(userId, scope, s.recipes[it.id].natural), grown: _knowsGrown(userId, scope, s.recipes[it.id].grown), orchard: _knowsGrown(userId, scope, s.recipes[it.id].orchard), owned: own[it.id] ?? 0 }));
  // Noms et images des ingrédients naturels affichés : hors catalogue des blocs, inconnus du client
  const forage = require('./creatureForage'), orchard = require('./orchard'), resources = {};
  for (const it of items) for (const k of Object.keys({ ...it.natural?.materials, ...it.grown?.materials, ...it.orchard?.materials })) { const r = forage.resource(k) ?? orchard.resource(k); if (r) resources[k] = { names: r.names, image: r.image }; }
  const potions = (() => { try { return scope === 'real' ? require('./ragePotionCraft').villageView(userId) : null; } catch (err) { console.error('[village] potions', err.message); return null; } })();   // #228
  for (const p of potions?.items ?? []) for (const k of Object.keys(p.materials)) { const r = forage.resource(k) ?? orchard.resource(k); if (r) resources[k] = { names: r.names, image: r.image }; }
  return { version: s.version, maxCraft: s.maxCraft, items, resources, potions };
}
/** Recette naturelle si le joueur peut réunir chaque ingrédient (possédé, ou trouvé dans un lieu qu'il connaît) ; sinon null, sans rien révéler. */
function _knows(userId, scope, recipe) {
  if (!recipe) return null;
  try {
    const forage = require('./creatureForage'), stock = require('./monuments').stockOf(scope, userId), tables = require('./creatureExplore').settings().forage.public.tables;
    const found = new Set(require('./adventures').openPlaces(userId).flatMap(p => (tables[p.id] ?? []).map(e => e.item)));
    return Object.keys(recipe.materials).every(k => !forage.isNatural(k) || found.has(k) || stock[k] > 0) ? recipe : null;
  } catch (_) { return null; }
}
/** #240 — recette cultivée si le joueur connaît chaque plante demandée et a de vraies cultures ; sinon null, sans rien révéler. */
function _knowsGrown(userId, scope, recipe) {
  if (!recipe || scope !== 'real') return null;
  try {
    const crops = require('./crops'), hidden = crops.scopeOf(userId, 'real') === 'real' ? crops.unknownHarvests(userId) : null;
    return hidden && !Object.keys(recipe.materials).some(k => hidden.has(k)) ? recipe : null;
  } catch (_) { return null; }
}
/** Bloc `catalysts` de la vue des œufs (écran de l'incubateur) ; null = drapeau fermé pour ce compte. */
function eggView(userId, scope) {
  if (!open(userId)) return null;
  const s = settings(), own = stockOf(scope, userId);
  const built = !!conn().prepare('SELECT 1 FROM village_buildings b JOIN village_catalog c ON c.id = b.type WHERE b.scope = ? AND b.user_id = ? AND c.kind = ? LIMIT 1').get(scope, userId, KIND);
  return { built, buildType: TYPE, items: ITEMS.map(it => ({ ...it, minutes: s.recipes[it.id].minutes, owned: own[it.id] ?? 0 })) };
}

// ── Fabrication ─────────────────────────────────────────────────────────────────

const _times = (r, n) => ({ coins: r.coins * n, gems: r.gems * n, fragments: r.fragments * n,
  materials: Object.fromEntries(Object.entries(r.materials).map(([k, q]) => [k, q * n])) });

/** Fabrique `qty` catalyseurs (instantané). `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function craft(userId, body = {}, opts = {}) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const it = BY_ID.get(String(body.item ?? ''));
  if (!it) throw new VillageError(400, 'Catalyseur inconnu.', 'bad_item');
  const qty = Number(body.qty ?? 1);
  if (!Number.isSafeInteger(qty) || qty < 1) throw new VillageError(400, 'Quantité invalide.', 'bad_qty');
  return village.operate(userId, 'alchemy', body, opts, ({ scope, stockKey, req, state }) => {
    if (!state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ton Atelier d\'alchimie.', 'alchemy_required');
    const s = settings(), r = s.recipes[it.id];
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!r.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    if (qty > s.maxCraft) throw new VillageError(400, `Au plus ${s.maxCraft} par fabrication.`, 'bad_qty');
    const kind = body.orchard === true ? 'orchard' : body.grown === true ? 'grown' : body.natural === true ? 'natural' : null, recipe = r[kind ?? 'recipe'];
    if (!recipe) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const cost = _times(recipe, qty);
    const paid = village.pay(scope, userId, stockKey, cost, req);
    const owned = adjust(scope, userId, it.id, qty, { kind: 'craft', ref: `craft:${req}`, details: { cost, minutes: r.minutes, ...(kind ? { [kind]: true } : {}) } });
    return { payload: { item: it.id, qty, minutes: r.minutes }, cost, result: { item: it.id, qty, owned }, paid };
  });
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView() {
  const c = conn();
  const s = settings();
  const rows = (sql, ...a) => c.prepare(sql).all(...a);
  return {
    feature: previews.settings(KEY).mode, settings: s, defaults: DEFAULTS, items: ITEMS, proportional: isProportional(s),
    stats: {
      buildings: c.prepare("SELECT COUNT(*) n FROM village_buildings b JOIN village_catalog k ON k.id = b.type WHERE b.scope = 'real' AND k.kind = ?").get(KIND).n,
      moves: rows("SELECT item, kind, SUM(ABS(delta)) n, COUNT(DISTINCT user_id) players FROM alchemy_ledger WHERE scope = 'real' GROUP BY item, kind ORDER BY item, kind"),
      stock: rows("SELECT item, SUM(qty) n FROM alchemy_stock WHERE scope = 'real' GROUP BY item"),
    },
    recent: rows('SELECT * FROM alchemy_ledger ORDER BY id DESC LIMIT 40').map(r => ({ id: r.id, at: r.created_at, scope: r.scope,
      username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, item: r.item, delta: r.delta, qtyAfter: r.qty_after, kind: r.kind, details: _json(r.details, null) })),
    audit: rows('SELECT id, created_at, action, details, actor FROM alchemy_audit ORDER BY id DESC LIMIT 20'),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue169-alchemy-beta-public-2026-12-26',
    note: 'GO du propriétaire du 25/12/2026 (#169) + politique bêta #139 (fonctionnalité demandée livrée active, barème réversible) : Atelier d\'alchimie et catalyseurs d\'éclosion ouverts à tous les inscrits' },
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
        const s = previews.settings(KEY);
        const fresh = s.updatedAt == null && s.mode === 'off';
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
        c.prepare('INSERT INTO alchemy_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_alchemy', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[alchemy] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[alchemy] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, ITEMS, DEFAULTS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings, isProportional,
  stockOf, adjust, item, villageView, eggView, craft, adminView };
