'use strict';
/**
 * lithomancy.js — Sanctuaire de lithomancie : incantations et pierres d'affinité (#183, demande du propriétaire du 25/12/2026).
 *
 *   - BÂTIMENT `sanctuaire` (type « sanctuary ») du village #136, distinct de la Forge, de l'alchimie et de l'artisanat. Son niveau
 *     (table de niveaux commune, effet `tier`) ouvre les recettes par rareté ; Pierre et Charbon sont ouvertes dès le niveau 1, comme
 *     dans la Forge. Aucune pierre n'est demandée pour construire ni améliorer le sanctuaire : pas de dépendance circulaire.
 *   - PIERRES : une par branche possible de la Forge (`village.forgeTracks()`, catalogue publié), id `affinite_<matériau>`. Une variante
 *     n'en remplace jamais une autre. SEULE origine : la récupération d'une incantation (aucun drop, coffre, rune, bombe, Auto-Dig,
 *     expédition, achat, vente ni échange) ; ressource NON minière de l'inventaire permanent, comme le lingot (#181).
 *   - INCANTATION : une à la fois, quantité choisie, tout débité au lancement, échéance serveur (hors ligne compris), récupération
 *     volontaire et unique, jamais relancée seule. Coût, durée et version FIGÉS au lancement.
 *   - DRAPEAU `lithomancy` (#131). Privé/pilote = RECETTE : bâtiment et niveaux non débités, matériaux et pierres de TEST, durées ÷
 *     `speed`. Public = RÉEL. OFF = tout est fermé et conservé. Ouvert à tous avec le barème `v3-affinite-183`
 *     de la Forge et ses paliers (applyOpening, GO du 26/12) ; ce barème est refusé tant que le drapeau n'est pas public (server/village.js).
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const village   = require('./village');
const FR        = require('./forgeRecipes');
const Grid      = require('../public/js/villageGrid');
const { AFFINITY, ASSET_VERSION } = require('../public/js/villageAssets');

const conn = () => db.getDb();
const KEY = 'lithomancy', SOURCE = 'lithomancy';
const TYPE = 'sanctuaire', KIND = 'sanctuary';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const DEFAULTS = { maxQty: 5, speed: 60 };
const LIMITS = { maxQty: [1, 50], speed: [1, 3600], minutes: [1, 1440], material: [1, 1000] };
const KIT_STONES = 3;   // kit de recette : de quoi fabriquer 3 pierres de chaque variante
const NAMES = { fr: 'Pierre d\'affinité', en: 'Affinity stone', nl: 'Affiniteitssteen', es: 'Piedra de afinidad', it: 'Pietra di affinità' };

/** Noms des blocs d'origine, sans nom au catalogue publié (mêmes textes que `block.*` de public/js/i18n.js). */
const BASE_NAMES = Object.fromEntries([
  ['pierre', 'Pierre', 'Stone', 'Steen', 'Piedra'], ['gres', 'Grès', 'Sandstone', 'Zandsteen', 'Arenisca'], ['granite', 'Granite', 'Granite', 'Graniet', 'Granito'],
  ['charbon', 'Charbon', 'Coal', 'Steenkool', 'Carbón'], ['minerai_fer', 'Minerai de fer', 'Iron Ore', 'IJzererts', 'Mineral de hierro'],
  ['minerai_or', 'Minerai d\'or', 'Gold Ore', 'Gouderts', 'Mineral de oro'], ['rubis', 'Rubis', 'Ruby', 'Robijn', 'Rubí'],
  ['emeraude', 'Émeraude', 'Emerald', 'Smaragd', 'Esmeralda'], ['diamant', 'Diamant', 'Diamond', 'Diamant', 'Diamante'],
].map(([id, fr, en, nl, es]) => [id, { fr, en, nl, es }]));
const _matNames = id => ({ ...BASE_NAMES[id], ...monuments.materials().get(id)?.names });

// ── Catalogue des pierres (dérivé du catalogue publié) ───────────────────────────

const PREFIX = FR.affinityId('');
/** Descripteur d'une pierre ; `tk` absent = matériau retiré du catalogue (stock et incantation en cours conservés). */
function _stone(material, tk = null) {
  const m = monuments.materials().get(material), n = _matNames(material);
  return { id: FR.affinityId(material), material, category: 'affinity', rarity: tk?.rarity ?? m?.rarity ?? null, tier: tk?.tier ?? 1, legacy: !!tk?.legacy, icon: '💠', color: m?.color ?? null,
    image: AFFINITY.includes(material) ? `/assets/village/v1/affinity-${material}-256.webp?v=${ASSET_VERSION}` : null,
    names: Object.fromEntries(Object.entries(NAMES).map(([l, t]) => [l, `${t} (${n[l] ?? n.fr ?? material})`])) };
}
const items = () => village.forgeTracks().map(tk => _stone(tk.material, tk));

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS lithomancy_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS village_incantations (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id      INTEGER NOT NULL,
      material     TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_incantations_active ON village_incantations (scope, user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_village_incantations_user ON village_incantations (user_id, id);
    -- #180 : Forge v3 de recette (server/forgeTrial.js), niveaux et travaux de TEST seulement ; track '' = bâtiment
    CREATE TABLE IF NOT EXISTS forge_trials (
      user_id         INTEGER NOT NULL,
      track           TEXT    NOT NULL,
      level           INTEGER NOT NULL DEFAULT 0,
      work_target     INTEGER,
      work_started_ms INTEGER,
      work_ends_ms    INTEGER,
      PRIMARY KEY (user_id, track)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_forge_trials_active ON forge_trials (user_id) WHERE track <> '' AND work_ends_ms IS NOT NULL;
    CREATE TRIGGER IF NOT EXISTS trg_village_incantations_real_no_delete BEFORE DELETE ON village_incantations WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Incantations réelles conservées (#183)'); END;
  `);
  village.registerTestKind(KIND, open, () => !isPublic(), () => settings().speed);
  monuments.registerResourceSource(SOURCE, _circulating);
  require('./resourceOrigins').register(SOURCE, 'crafting', () => _circulating().map(i => i.id));   // #226 : pierres du catalogue, et retirées mais encore possédées
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

/** Ressources en circulation : aucune tant que le sanctuaire n'est pas public ; ensuite conservées si un joueur en possède. */
function _circulating() {
  const list = items();
  if (isPublic()) return list;
  const held = conn().prepare('SELECT DISTINCT item FROM inventory_stock WHERE item GLOB ?').all(`${PREFIX}*`).map(r => r.item);
  return held.map(id => list.find(i => i.id === id) ?? _stone(id.slice(PREFIX.length)));
}
/** Bac à sable : incantations, sanctuaire et Forge v3 (#180) de TEST de ce compte (0 = tous), jamais rien de réel ni de payé. */
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED, args = all ? [] : [uid], one = all ? '' : ' AND user_id = ?';
  let n = 0;
  for (const from of [`village_incantations WHERE scope = 'sandbox'${one}`, `village_buildings WHERE type = '${TYPE}' AND state = 'test'${one}`, `forge_trials WHERE 1 = 1${one}`]) {
    const st = conn().prepare(`${verb} ${from}`);
    n += verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
  }
  return n;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** null = fermé ; 'real' seulement si le sanctuaire ET le village sont réels pour ce compte. */
function scopeOf(userId, villageScope) {
  let a;
  try { a = previews.access(KEY, userId); } catch (_) { return null; }
  if (!a.allowed) return null;
  if (a.sandbox) return 'sandbox';
  return villageScope === 'real' ? 'real' : null;
}
function open(userId) { const v = village.access(userId); return !!v && scopeOf(userId, v.scope) != null; }

/** Barème en vigueur : proposition de forgeRecipes.STONES, remplacée par les valeurs du panel. */
function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM lithomancy_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const recipes = {};
  for (const tk of village.forgeTracks()) {
    const s = FR.v3Stone(tk.material, tk.rarity);
    recipes[tk.material] = { enabled: true, minutes: s.durationSec / 60, materials: s.materials, ...(d.recipes?.[tk.material] ?? {}) };
  }
  return { maxQty: d.maxQty ?? DEFAULTS.maxQty, speed: d.speed ?? DEFAULTS.speed, recipes, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

const GLOBALS = { maxQty: 'Pierres par incantation', speed: 'Accélération de recette' };
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings();
  const next = { maxQty: before.maxQty, speed: before.speed, recipes: structuredClone(before.recipes) };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  for (const [k, label] of Object.entries(GLOBALS)) if (input[k] !== undefined) next[k] = int(input[k], LIMITS[k], label);
  for (const [m, x] of Object.entries(input.recipes ?? {})) {
    if (!Object.hasOwn(next.recipes, m)) throw new VillageError(400, `Pierre inconnue : ${String(m).slice(0, 40)}.`, 'bad_recipe');
    const cur = next.recipes[m];
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${m} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${m} : minutes`);
    for (const [k, q] of Object.entries(x?.materials ?? {})) {   // quantités seulement : les ingrédients sont fixés dans le code
      if (!Object.hasOwn(cur.materials, k)) throw new VillageError(400, `${m} : ingrédient inconnu « ${String(k).slice(0, 40)} ».`, 'bad_recipe');
      cur.materials[k] = int(q, LIMITS.material, `${m} : ${k}`);
    }
  }
  const changes = {};
  for (const k of Object.keys(GLOBALS)) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  for (const m of Object.keys(next.recipes)) if (JSON.stringify(next.recipes[m]) !== JSON.stringify(before.recipes[m])) changes[m] = { from: before.recipes[m], to: next.recipes[m] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      // Seules les pierres réglées au panel sont enregistrées : les autres suivent le barème du code, matériaux retirés compris
      const saved = _json(conn().prepare('SELECT data FROM lithomancy_settings WHERE id = 1').get()?.data, {}) || {};
      const recipes = { ...(saved.recipes ?? {}) };
      for (const m of Object.keys(changes)) if (next.recipes[m]) recipes[m] = next.recipes[m];
      conn().prepare(`INSERT INTO lithomancy_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify({ maxQty: next.maxQty, speed: next.speed, recipes }), actor);
      _audit('lithomancy_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Stock ────────────────────────────────────────────────────────────────────────

/** Articles admis dans le bac à sable : ingrédients et pierres. */
const itemIds = () => [...new Set(village.forgeTracks().flatMap(tk => [FR.affinityId(tk.material), ...Object.keys(FR.v3Stone(tk.material, tk.rarity).materials)]))];
/** Stock d'un compte dans sa portée (réel : inventaire permanent). */
const stockOf = (scope, userId) => monuments.stockOf(scope, userId, scope === 'sandbox' ? KEY : undefined);
function _move(scope, userId, item, delta, kind, ref) {
  if (scope === 'sandbox') previews.adjustStock(KEY, userId, item, delta, { kind, idem: `${kind}:${ref}:${item}` });
  else monuments.adjustStock('real', userId, item, delta, { kind, ref });
}

/** Kit de recette (admin) : matériaux de TEST pour un compte listé, de quoi fabriquer quelques pierres de chaque variante. */
function kit() {
  const out = {};
  for (const tk of village.forgeTracks()) for (const [m, q] of Object.entries(FR.v3Stone(tk.material, tk.rarity).materials)) out[m] = (out[m] ?? 0) + q * KIT_STONES;
  return out;
}
function giveKit(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId), a = previews.access(KEY, uid), k = kit();
  if (!a.allowed || !a.sandbox) throw new VillageError(400, 'Ce compte n\'est pas en recette du sanctuaire (🧪 Avant-premières → lithomancy).', 'not_listed');
  db.runTransaction(() => { for (const [item, qty] of Object.entries(k)) previews.inject(KEY, uid, item, qty, { actor, note: 'kit de recette #183' }); });
  return { userId: uid, kit: k };
}

// ── Incantations ─────────────────────────────────────────────────────────────────

const active = (scope, userId) => conn().prepare('SELECT * FROM village_incantations WHERE scope = ? AND user_id = ? AND collected_ms IS NULL').get(scope, userId) ?? null;
const _pub = r => (r ? { id: r.id, item: FR.affinityId(r.material), qty: r.qty, startedAt: r.started_ms, endsAt: r.ready_ms } : null);
/** Durée d'une pierre ; en recette, divisée par l'accélération. */
const _unitMs = (s, m, scope) => Math.max(1000, Math.round(s.recipes[m].minutes * 60_000 / (scope === 'sandbox' ? s.speed : 1)));

/** Premier niveau du sanctuaire qui ouvre cette pierre (1 pour Pierre et Charbon) ; null si aucun. */
function _needLevel(it, rows) {
  if (it.legacy || it.tier <= 1) return 1;
  return rows.find(r => Number(r.effects?.tier) >= it.tier)?.level ?? null;
}
const _unlocked = (it, level, rows) => { const n = _needLevel(it, rows); return n != null && level >= n; };

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'litho_off');
  return village.operate(userId, kind, body, opts, ctx => {
    const scope = scopeOf(userId, ctx.scope);
    if (!scope) throw new VillageError(404, 'Fonctionnalité indisponible.', 'litho_off');
    // En réel, un sanctuaire de recette (jamais payé) ne compte pas
    const b = ctx.state.buildings.find(x => x.kind === KIND && (scope === 'sandbox' || !x.test));
    if (!b) throw new VillageError(409, 'Construis d\'abord ton Sanctuaire de lithomancie.', 'sanctuary_required');
    return fn({ ...ctx, scope, level: b.level }, active(scope, userId));
  });
}

/** Lance une incantation. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const it = items().find(i => i.id === body.item), qty = body.qty;
  return _op(userId, 'incant_start', body, opts, ({ scope, req, now, level }, cur) => {
    if (!it) throw new VillageError(400, 'Pierre inconnue.', 'bad_item');
    const s = settings(), x = s.recipes[it.material], rows = village.levels(TYPE);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
    if (!_unlocked(it, level, rows)) throw new VillageError(409, 'Cette pierre demande un sanctuaire de niveau supérieur.', 'stone_locked', { needLevel: _needLevel(it, rows) });
    if (cur) throw new VillageError(409, 'Une incantation est déjà en cours.', 'incant_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const materials = Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty]));
    const cost = { coins: 0, gems: 0, fragments: 0, materials };
    const cmp = Grid.compare(cost, { coins: 0, gems: 0, fragments: 0, materials: stockOf(scope, userId) });
    if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
    for (const [item, q] of Object.entries(materials)) _move(scope, userId, item, -q, 'incant', req);
    const readyMs = now + _unitMs(s, it.material, scope) * qty;
    const id = Number(conn().prepare('INSERT INTO village_incantations (scope, user_id, material, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, it.material, qty, JSON.stringify(materials), s.version, now, readyMs).lastInsertRowid);
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { incantId: id, item: it.id, qty, readyMs, version: s.version, ...test }, cost: scope === 'real' ? cost : null, result: { incantId: id, item: it.id, qty, readyMs } };
  });
}

/** Récupère les pierres : créditées une seule fois. Possible même si la recette est en pause ou le matériau retiré. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'incant_collect', body, opts, ({ scope, now }, cur) => {
    const gone = () => new VillageError(409, 'Ces pierres ont déjà été récupérées : vue actualisée.', 'incant_empty');
    if (!cur || (body.incantId !== undefined && body.incantId !== cur.id)) throw gone();
    if (now < cur.ready_ms) throw new VillageError(409, 'L\'incantation n\'est pas terminée.', 'incant_wait');
    if (conn().prepare('UPDATE village_incantations SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw gone();
    const item = FR.affinityId(cur.material), result = { incantId: cur.id, item, qty: cur.qty };
    _move(scope, userId, item, cur.qty, 'incanted', `incant:${cur.id}`);
    return { payload: { ...result, ...(scope === 'sandbox' ? { test: true } : {}) }, result };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `lithomancy` de la vue du village ; null = fermé pour ce compte. `level` = niveau de son sanctuaire (0 = pas construit). */
function villageView(userId, villageScope, buildings = []) {
  const scope = scopeOf(userId, villageScope);
  if (!scope) return null;
  const s = settings(), own = stockOf(scope, userId), rows = village.levels(TYPE), job = active(scope, userId);
  const level = buildings.find(b => b.kind === KIND && (scope === 'sandbox' || !b.test))?.level ?? 0;
  const list = items().map(i => ({ ...i, ...s.recipes[i.material], unitMs: _unitMs(s, i.material, scope), owned: own[i.id] ?? 0,
    needLevel: _needLevel(i, rows), locked: !_unlocked(i, level, rows) }));
  // Matériau retiré du catalogue pendant une incantation : la pierre reste récupérable
  if (job && !list.some(i => i.material === job.material)) list.push({ ..._stone(job.material), enabled: false, minutes: 0, materials: {}, unitMs: 0, owned: own[FR.affinityId(job.material)] ?? 0, needLevel: 1, locked: false });
  return { test: scope === 'sandbox', version: s.version, maxQty: s.maxQty, speed: scope === 'sandbox' ? s.speed : 1, level,
    stock: Object.fromEntries(itemIds().map(id => [id, own[id] ?? 0])), items: list, job: _pub(job) };
}

function adminView() {
  const f = previews.settings(KEY), now = Date.now(), c = conn();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), limits: LIMITS, kit: kit(),
    items: items().map(i => ({ id: i.id, material: i.material, name: i.names.fr, image: i.image, rarity: i.rarity, tier: i.tier })),
    materials: Object.fromEntries(itemIds().map(id => [id, _matNames(id).fr ?? id])),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), sandbox: previews.access(KEY, id, f).sandbox, stock: stockOf('sandbox', id) })),
    stats: c.prepare("SELECT material, COUNT(DISTINCT user_id) players, SUM(qty) launched, SUM(CASE WHEN collected_ms IS NOT NULL THEN qty ELSE 0 END) collected FROM village_incantations WHERE scope = 'real' GROUP BY material").all(),
    recent: c.prepare('SELECT * FROM village_incantations ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), item: FR.affinityId(r.material), qty: r.qty,
      cost: _json(r.cost, {}), version: r.version, startedAt: new Date(r.started_ms).toISOString(), state: r.collected_ms ? 'collected' : now >= r.ready_ms ? 'ready' : 'casting' })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue183-lithomancy-owner-recette-2026-12-26', accounts: ['lody'],
    note: 'Demande du propriétaire du 25/12/2026 (#183) : Sanctuaire de lithomancie en recette privée sur son compte (matériaux et pierres de test) ; '
      + 'pas d\'activation publique ni de barème de Forge en pierres avant validation conjointe avec #180' },
];
/**
 * GO PUBLIC CONJOINT du propriétaire du 26/12/2026 (#180 et #183) : Sanctuaire + barème v3 de la Forge (pierres d'affinité) + 5 paliers du
 * bâtiment, dans UNE transaction, une seule fois. Les pierres sont donc toujours fabricables quand la Forge en demande.
 */
const OPENING = { id: 'issue180-183-public-opening-2026-12-26', set: 'v3-affinite-183',
  note: 'GO public conjoint du propriétaire du 26/12/2026 (#180 et #183) : Sanctuaire de lithomancie, Forge v3 en pierres d\'affinité et 5 paliers de la Forge ouverts à tous les inscrits, sans v2' };
/**
 * Un OFF fait au panel est respecté : rien n'est ouvert ni changé. La recette (stock, incantations, sanctuaire et Forge de TEST) est copiée dans
 * `village_audit` puis retirée, jamais convertie. Niveaux, travaux payés, stocks et bonus réels : intacts.
 */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), actor = `décision ${d.id}`, old = { [KEY]: s.mode, forgeTiersMode: village.settings().forgeTiersMode };
      let out = { [KEY]: 'inchangé (off au panel)' };
      if (s.mode !== 'off' || s.updatedAt == null) {
        const archive = {
          stock: c.prepare('SELECT * FROM preview_sandbox_stock WHERE feature_key = ?').all(KEY),
          incantations: c.prepare("SELECT * FROM village_incantations WHERE scope = 'sandbox'").all(),
          buildings: c.prepare("SELECT * FROM village_buildings WHERE type = ? AND state = 'test'").all(TYPE),
          forge: c.prepare('SELECT * FROM forge_trials').all(),
        };
        const users = [...new Set(Object.values(archive).flat().map(r => r.user_id))];
        if (users.length) _audit('sandbox_archive', { id: d.id, ...archive }, actor);
        for (const uid of users) previews.resetSandbox(KEY, uid, { confirm: KEY, actor });
        if (s.mode !== 'public') previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const set = village.applyForgeRecipeSet(d.set, { actor });
        village.updateSettings({ forgeTiersMode: 'on' }, { actor });
        out = { [KEY]: 'public', forgeSet: d.set, forgeTracks: set.changed.length, forgeTiersMode: 'on', sandboxAccounts: users.length };
      }
      _audit('owner_decision', { id: d.id, note: d.note, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_lithomancy', JSON.stringify(old), JSON.stringify(out), out.forgeSet ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[lithomancie] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[lithomancie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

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
          done = { [KEY]: 'private', accounts: d.accounts };
        }
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_lithomancy', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[lithomancie] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[lithomancie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, SOURCE, TYPE, KIND, DEFAULTS, LIMITS, OWNER_DECISIONS, OPENING, init, applyOwnerDecisions, applyOpening, isPublic, scopeOf, open, items, settings, updateSettings, itemIds, stockOf,
  kit, giveKit, start, collect, villageView, adminView };
