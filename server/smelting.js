'use strict';
/**
 * smelting.js — Fonte de la Forge : minerai de fer + charbon → lingots de fer (#181, demande du propriétaire du 25/12/2026).
 *
 *   - Onglet « Fonte » de la Forge EXISTANTE (#136) : aucun nouveau bâtiment, aucun effet sur la pioche.
 *   - RECETTES : catalogue extensible (RECIPES), ingrédients et durée réglables au panel, version +1 à chaque changement. Un seul
 *     lot à la fois par village : quantité choisie, tout est débité au lancement, tout est prêt à la même échéance (heure du
 *     serveur, hors ligne compris) et se récupère une seule fois, volontairement, sans limite de temps. Aucune relance automatique.
 *   - Ingrédients, durée et version sont FIGÉS au lancement : un réglage ne touche jamais un lot en cours.
 *   - EXCLUSIVITÉ : le fourneau est INDÉPENDANT des améliorations de pioche (`village_tracks`, 4 h à 4 jours). Une spécialisation
 *     lancée n'est ni bloquée, ni interrompue, ni effacée par la fonte, et inversement.
 *   - DRAPEAU `smelting` (#131). Privé/pilote = RECETTE : ingrédients et lingots de TEST (`preview_sandbox_stock`), durée ÷ `speed`,
 *     jamais l'inventaire réel. Public = RÉEL : minerais débités et lingots crédités dans l'inventaire permanent (#132). Ouvert à
 *     tous avec les clés de coffre (chestKeys.applyOpening, GO conjoint du 26/12/2026). OFF = tout est fermé et conservé.
 *   - Le lingot est une ressource NON minière (`registerResourceSource`) : absent de `materials()`, donc jamais miné, transmuté,
 *     bombardé, vendu, acheté ni échangé.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const village   = require('./village');
const Grid      = require('../public/js/villageGrid');

const conn = () => db.getDb();
const KEY = 'smelting';
const SOURCE = 'smelting';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const INGOT = { id: 'lingot_fer', category: 'refined', rarity: 'peu-commun', icon: '🔩', color: '#aab7c4', image: '/assets/village/v1/ingot-iron-256.webp',
  names: { fr: 'Lingot de fer', en: 'Iron ingot', nl: 'IJzerstaaf', es: 'Lingote de hierro', it: 'Lingotto di ferro' } };
const ITEMS = [INGOT];
/** Recettes connues (id = ressource produite). Ajouter un matériau raffiné = une ligne ici, dans ITEMS et dans DEFAULTS. */
const RECIPES = [{ id: INGOT.id, output: INGOT.id }];
const BY_ID = new Map(RECIPES.map(r => [r.id, r]));

/** Barème de départ validé par le propriétaire le 26/12/2026 (tools/balance/smelting-181-sim.js), réglable au panel : par lingot. */
const DEFAULTS = {
  maxQty: 10, speed: 60,
  recipes: { lingot_fer: { enabled: true, minutes: 15, materials: { minerai_fer: 3, charbon: 1 } } },
};
const LIMITS = { maxQty: [1, 100], speed: [1, 3600], minutes: [1, 1440], material: [1, 1000] };
const KIT = { minerai_fer: 60, charbon: 20 };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS smelting_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS village_smelts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id      INTEGER NOT NULL,
      recipe       TEXT    NOT NULL,
      output       TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_smelts_active ON village_smelts (scope, user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_village_smelts_user ON village_smelts (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_village_smelts_real_no_delete BEFORE DELETE ON village_smelts WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Lots de fonte réels conservés (#181)'); END;
  `);
  monuments.registerResourceSource(SOURCE, _circulating);
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

/** Ressources mises en circulation : rien tant que la fonte n'est pas publique, puis conservées si un joueur en possède. */
function _circulating() {
  if (isPublic()) return ITEMS;
  return ITEMS.filter(i => conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(i.id));
}
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED;
  const st = conn().prepare(`${verb} village_smelts WHERE scope = 'sandbox'${all ? '' : ' AND user_id = ?'}`);
  const args = all ? [] : [uid];
  return verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** null = fermé ; 'real' seulement si la fonte ET le village sont réels pour ce compte. */
function scopeOf(userId, villageScope) {
  let a;
  try { a = previews.access(KEY, userId); } catch (_) { return null; }
  if (!a.allowed) return null;
  if (a.sandbox) return 'sandbox';
  return villageScope === 'real' ? 'real' : null;   // village de TEST + fonte publique : aucun bac à sable où écrire
}
function open(userId) { const v = village.access(userId); return !!v && scopeOf(userId, v.scope) != null; }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM smelting_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const recipes = {};
  for (const x of RECIPES) recipes[x.id] = structuredClone({ ...DEFAULTS.recipes[x.id], ...(d.recipes?.[x.id] ?? {}) });
  return { maxQty: d.maxQty ?? DEFAULTS.maxQty, speed: d.speed ?? DEFAULTS.speed, recipes, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings();
  const next = { maxQty: before.maxQty, speed: before.speed, recipes: structuredClone(before.recipes) };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  if (input.maxQty !== undefined) next.maxQty = int(input.maxQty, LIMITS.maxQty, 'Lingots par lot');
  if (input.speed !== undefined) next.speed = int(input.speed, LIMITS.speed, 'Accélération de recette');
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    if (!BY_ID.has(id)) throw new VillageError(400, `Recette inconnue : ${String(id).slice(0, 40)}.`, 'bad_recipe');
    const cur = next.recipes[id], label = _item(id).names.fr;
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    // Quantités seulement : les ingrédients d'une recette sont fixés dans le code (stock de test, visuels et textes en dépendent)
    for (const [m, q] of Object.entries(x?.materials ?? {})) {
      if (!Object.hasOwn(cur.materials, m)) throw new VillageError(400, `${label} : ingrédient inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe');
      cur.materials[m] = int(q, LIMITS.material, `${label} : ${m}`);
    }
  }
  const changes = {};
  for (const k of ['maxQty', 'speed']) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  for (const { id } of RECIPES) if (JSON.stringify(next.recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: next.recipes[id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO smelting_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify(next), actor);
      _audit('smelting_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Stock ────────────────────────────────────────────────────────────────────────

const _item = id => ITEMS.find(i => i.id === id);
/** Articles admis dans le bac à sable : ingrédients et produits de toutes les recettes. */
const itemIds = () => [...new Set(RECIPES.flatMap(r => [r.output, ...Object.keys(DEFAULTS.recipes[r.id].materials)]))];
/** Stock d'un compte dans sa portée (réel : inventaire permanent). Contrat pour l'Atelier d'artisanat (#182). */
const stockOf = (scope, userId) => monuments.stockOf(scope, userId, scope === 'sandbox' ? KEY : undefined);
/** Mouvement de stock DANS la transaction en cours. Une clé par article : un lot débite plusieurs matériaux. */
function _move(scope, userId, item, delta, kind, ref) {
  if (scope === 'sandbox') previews.adjustStock(KEY, userId, item, delta, { kind, idem: `${kind}:${ref}:${item}` });
  else monuments.adjustStock('real', userId, item, delta, { kind, ref });
}

/** Kit de recette (admin) : minerais de TEST pour un compte listé ; aucun stock réel. */
function giveKit(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  const a = previews.access(KEY, uid);
  if (!a.allowed || !a.sandbox) throw new VillageError(400, 'Ce compte n\'est pas en recette de la fonte (🧪 Avant-premières → smelting).', 'not_listed');
  db.runTransaction(() => { for (const [item, qty] of Object.entries(KIT)) previews.inject(KEY, uid, item, qty, { actor, note: 'kit de recette #181' }); });
  return { userId: uid, kit: KIT };
}

// ── Fonte ────────────────────────────────────────────────────────────────────────

const active = (scope, userId) => conn().prepare('SELECT * FROM village_smelts WHERE scope = ? AND user_id = ? AND collected_ms IS NULL').get(scope, userId) ?? null;
const _pub = r => (r ? { id: r.id, recipe: r.recipe, output: r.output, qty: r.qty, startedAt: r.started_ms, endsAt: r.ready_ms } : null);
/** Durée réelle d'un lingot ; en recette, divisée par l'accélération. */
const _unitMs = (s, id, scope) => Math.max(1000, Math.round(s.recipes[id].minutes * 60_000 / (scope === 'sandbox' ? s.speed : 1)));

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'smelt_off');
  return village.operate(userId, kind, body, opts, ctx => {
    const scope = scopeOf(userId, ctx.scope);
    if (!scope) throw new VillageError(404, 'Fonctionnalité indisponible.', 'smelt_off');
    if (!ctx.state.buildings.some(b => b.kind === 'forge')) throw new VillageError(409, 'Construis d\'abord ta Forge.', 'forge_required');
    return fn({ ...ctx, scope }, active(scope, userId));
  });
}

/**
 * Règles d'un lancement, sans aucune écriture : recette ouverte, quantité, barème vu par le joueur, fourneau libre, ingrédients présents.
 * Partagées par la vraie fonte et l'essai de la Fonderie (#203, server/foundry.js) : une seule définition, donc jamais deux barèmes.
 */
function plan(s, { recipe, qty, version, busy, stock }) {
  const r = BY_ID.get(String(recipe ?? ''));
  if (!r) throw new VillageError(400, 'Recette inconnue.', 'bad_recipe');
  const x = s.recipes[r.id];
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
  if (busy) throw new VillageError(409, 'Le fourneau est déjà occupé.', 'smelt_busy');
  if (version !== undefined && version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
  if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
  const materials = Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty]));
  const cost = { coins: 0, gems: 0, fragments: 0, materials };
  const cmp = Grid.compare(cost, { coins: 0, gems: 0, fragments: 0, materials: stock() });
  if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
  return { recipe: r, materials, cost };
}

/** Lance un lot : ingrédients vérifiés puis débités dans la même transaction. `version` = barème vu par le joueur. */
function start(userId, body = {}, opts = {}) {
  const r = BY_ID.get(String(body.recipe ?? ''));
  const qty = body.qty;
  return _op(userId, 'smelt_start', body, opts, ({ scope, req, now }, cur) => {
    const s = settings(), { materials, cost } = plan(s, { recipe: body.recipe, qty, version: body.version, busy: !!cur, stock: () => stockOf(scope, userId) });
    for (const [item, q] of Object.entries(materials)) _move(scope, userId, item, -q, 'smelt', req);
    const readyMs = now + _unitMs(s, r.id, scope) * qty;
    const id = Number(conn().prepare('INSERT INTO village_smelts (scope, user_id, recipe, output, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, r.id, r.output, qty, JSON.stringify(materials), s.version, now, readyMs).lastInsertRowid);
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { smeltId: id, recipe: r.id, qty, readyMs, version: s.version, ...test }, cost: scope === 'real' ? cost : null, result: { smeltId: id, qty, readyMs } };
  });
}

/** Récupère le lot prêt : lingots crédités une seule fois, fourneau de nouveau libre. Possible même recette en pause. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'smelt_collect', body, opts, ({ scope, now }, cur) => {
    if (!cur || (body.smeltId !== undefined && body.smeltId !== cur.id)) throw new VillageError(409, 'Ce lot a déjà été récupéré : vue actualisée.', 'smelt_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'La fonte n\'est pas terminée.', 'smelt_wait');
    const u = conn().prepare('UPDATE village_smelts SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id);
    if (u.changes !== 1) throw new VillageError(409, 'Ce lot a déjà été récupéré : vue actualisée.', 'smelt_empty');
    _move(scope, userId, cur.output, cur.qty, 'smelted', `smelt:${cur.id}`);
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { smeltId: cur.id, item: cur.output, qty: cur.qty, ...test }, result: { smeltId: cur.id, item: cur.output, qty: cur.qty } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const recipesView = (s, scope) => RECIPES.map(r => ({ id: r.id, ..._item(r.output), enabled: s.recipes[r.id].enabled, materials: s.recipes[r.id].materials, minutes: s.recipes[r.id].minutes, unitMs: _unitMs(s, r.id, scope) }));
/** Bloc `smelting` de la vue du village ; null = fermé pour ce compte (l'onglet reste « bientôt »). */
function villageView(userId, villageScope) {
  const scope = scopeOf(userId, villageScope);
  if (!scope) return null;
  const s = settings(), own = stockOf(scope, userId);
  return { test: scope === 'sandbox', version: s.version, maxQty: s.maxQty, speed: scope === 'sandbox' ? s.speed : 1,
    stock: Object.fromEntries(itemIds().map(id => [id, own[id] ?? 0])),
    recipes: recipesView(s, scope),
    job: _pub(active(scope, userId)) };
}

function adminView() {
  const f = previews.settings(KEY), now = Date.now(), c = conn();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, kit: KIT,
    recipes: RECIPES.map(r => ({ id: r.id, name: _item(r.output).names.fr, image: _item(r.output).image })),
    materials: Object.fromEntries(itemIds().map(id => [id, monuments.materials().get(id)?.names?.fr ?? _item(id)?.names.fr ?? id])),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), sandbox: previews.access(KEY, id, f).sandbox, stock: stockOf('sandbox', id) })),
    stats: c.prepare("SELECT output, COUNT(DISTINCT user_id) players, SUM(qty) launched, SUM(CASE WHEN collected_ms IS NOT NULL THEN qty ELSE 0 END) collected FROM village_smelts WHERE scope = 'real' GROUP BY output").all(),
    recent: c.prepare('SELECT * FROM village_smelts ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), output: r.output, qty: r.qty,
      cost: _json(r.cost, {}), version: r.version, startedAt: new Date(r.started_ms).toISOString(), state: r.collected_ms ? 'collected' : now >= r.ready_ms ? 'ready' : 'melting' })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue181-smelting-owner-recette-2026-12-26', accounts: ['lody'],
    note: 'Demande du propriétaire du 25/12/2026 (#181) : fonte de la Forge en recette privée sur son compte (minerais et lingots de test) ; '
      + 'pas d\'activation publique avant présentation et validation du barème' },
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
          const next = previews.updateSettings(KEY, { mode: 'private', privateAccounts: d.accounts, note: d.note }, { actor });
          for (const id of next.privateIds) giveKit(id, { actor });
          done = { [KEY]: 'private', accounts: d.accounts, kit: KIT };
        }
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_smelting', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[fonte] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[fonte] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, INGOT, ITEMS, RECIPES, DEFAULTS, LIMITS, KIT, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, scopeOf, open, settings, updateSettings, itemIds, stockOf,
  giveKit, plan, unitMs: _unitMs, recipesView, start, collect, villageView, adminView };
