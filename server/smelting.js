'use strict';
/**
 * smelting.js — Fonte : minerai + charbon → lingots de fer (#181, puis production unitaire de la Fonderie #203, GO du 28/12/2026), d'or, d'argent et de platine (#287).
 *
 *   - LIEU : la Fonderie (server/foundryBuilding.js) ; tant qu'elle n'est pas posée, la Forge. Même file, même stock, mêmes règles.
 *   - RECETTES : catalogue extensible (RECIPES), ingrédients et durée réglables au panel, version +1 à chaque changement. Quantité
 *     choisie, tout est débité au lancement. Aucune relance automatique.
 *   - LIGNES (#297) : autant de lots en parallèle que l'effet `slots` du niveau de la Fonderie (1 à la Forge), chacun avec son métal et ses heures. Le stock
 *     de sortie est commun : stock plein, les lignes attendent puis repartent dans l'ordre où elles se sont arrêtées.
 *   - PRODUCTION UNITAIRE (server/smeltQueue.js) : un lingot par intervalle, déposé dans le stock de sortie (`village_smelt_output`), que le
 *     joueur vide quand il veut. Stock plein → pause sans perte ni temps accumulé. Tout est calculé à la lecture, d'après les heures
 *     enregistrées (hors ligne compris) : aucune tâche de fond. Taille du stock et durée d'un lingot : niveau de la Fonderie (1 sans elle).
 *   - NIVEAU (#287) : `level` d'une recette = niveau de Fonderie exigé (1 à la Forge). Un lot déjà payé n'est jamais bloqué.
 *   - LOT ANTÉRIEUR à #203 (`base_ms` nul) : calendrier d'origine conservé, jamais mis en pause ; dépasse au besoin la taille du stock.
 *   - Ingrédients, durée de base et version sont FIGÉS au lancement : un réglage ne touche jamais un lot en cours.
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
const Queue     = require('./smeltQueue');
const Slots     = require('./workSlots');
const Grid      = require('../public/js/villageGrid');

const conn = () => db.getDb();
const KEY = 'smelting';
const SOURCE = 'smelting';
const FOUNDRY = 'fonderie', HOSTS = ['foundry', 'forge'];   // bâtiments où la fonte est accessible, le premier construit l'emporte
const MIN_UNIT_SHARE = 0.8;   // jamais plus de 20 % de temps gagné par lingot, quel que soit le réglage du panel
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const INGOT = { id: 'lingot_fer', category: 'refined', rarity: 'peu-commun', icon: '🔩', color: '#aab7c4', image: '/assets/village/v1/ingot-iron-256.webp',
  names: { fr: 'Lingot de fer', en: 'Iron ingot', nl: 'IJzerstaaf', es: 'Lingote de hierro', it: 'Lingotto di ferro' } };
const _ingot = (id, file, color, names) => ({ ...INGOT, id, rarity: 'rare', icon: '🪙', color, image: `/assets/village/v1/${file}-256.webp`, names });
/** #287 — seuls métaux que la mine donne vraiment (pas de cuivre). Leur usage : les pièces de l'Atelier de mécanique (mechanics.js). */
const ITEMS = [INGOT,
  _ingot('lingot_or', 'ingot-gold', '#e2b33c', { fr: 'Lingot d\'or', en: 'Gold ingot', nl: 'Goudstaaf', es: 'Lingote de oro', it: 'Lingotto d\'oro' }),
  _ingot('lingot_argent', 'ingot-silver', '#dfe5ea', { fr: 'Lingot d\'argent', en: 'Silver ingot', nl: 'Zilverstaaf', es: 'Lingote de plata', it: 'Lingotto d\'argento' }),
  _ingot('lingot_platine', 'ingot-platinum', '#a9d3d6', { fr: 'Lingot de platine', en: 'Platinum ingot', nl: 'Platinastaaf', es: 'Lingote de platino', it: 'Lingotto di platino' }),
];
/** Recettes connues (id = ressource produite). Ajouter un matériau raffiné = une ligne ici, dans ITEMS et dans DEFAULTS. */
const RECIPES = ITEMS.map(i => ({ id: i.id, output: i.id }));
const BY_ID = new Map(RECIPES.map(r => [r.id, r]));

/** Par lingot, réglable au panel. Fer : validé par le propriétaire le 26/12/2026 (tools/balance/smelting-181-sim.js). Autres (#287) : peu de charbon, qui manque (#288). */
const DEFAULTS = {
  maxQty: 10, speed: 60,
  recipes: {
    lingot_fer: { enabled: true, minutes: 15, level: 1, materials: { minerai_fer: 3, charbon: 1 } },
    lingot_or: { enabled: true, minutes: 15, level: 1, materials: { minerai_or: 4, charbon: 1 } },
    lingot_argent: { enabled: true, minutes: 15, level: 1, materials: { minerai_argent: 4, charbon: 1 } },
    lingot_platine: { enabled: true, minutes: 20, level: 2, materials: { minerai_platine: 4, charbon: 1 } },
  },
};
const LIMITS = { maxQty: [1, 100], speed: [1, 3600], minutes: [1, 1440], level: [1, 30], material: [1, 1000] };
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
    CREATE TABLE IF NOT EXISTS village_smelt_output (
      scope   TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id INTEGER NOT NULL,
      item    TEXT    NOT NULL,
      qty     INTEGER NOT NULL CHECK (qty >= 0),
      PRIMARY KEY (scope, user_id, item)
    );
  `);
  _migrateQueue();
  Slots.migrate('village_smelts', 'idx_village_smelts_active', 'scope, user_id', 'collected_ms IS NULL');   // #297
  village.registerBeforeSettle(settleAll);
  monuments.registerResourceSource(SOURCE, _circulating);
  require('./resourceOrigins').register(SOURCE, 'crafting', () => ITEMS.map(i => i.id));   // #226
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

/**
 * Production unitaire (#203) : colonnes AJOUTÉES, aucune ligne existante réécrite. `collected_ms` = lot entièrement produit (la file est libre) ;
 * `claimed_ms` = lingots pris par le joueur ; `ready_ms` = fin prévue au lancement, sans pause.
 */
function _migrateQueue() {
  const c = conn(), has = new Set(c.prepare('PRAGMA table_info(village_smelts)').all().map(r => r.name));
  for (const [col, def] of [['made', 'INTEGER NOT NULL DEFAULT 0'], ['base_ms', 'INTEGER'], ['unit_start_ms', 'INTEGER'], ['unit_ms', 'INTEGER'], ['paused_ms', 'INTEGER'], ['stop_ms', 'INTEGER'], ['claimed_ms', 'INTEGER']]) {
    if (!has.has(col)) c.exec(`ALTER TABLE village_smelts ADD COLUMN ${col} ${def}`);
  }
  // Retour à une version antérieure : elle créditerait un lot ENTIER. Refusé si des lingots de ce lot sont déjà sortis un par un.
  c.exec(`CREATE TRIGGER IF NOT EXISTS trg_village_smelts_partial BEFORE UPDATE OF collected_ms ON village_smelts
    WHEN new.collected_ms IS NOT NULL AND new.made > 0 AND new.made < new.qty
    BEGIN SELECT RAISE(ABORT, 'Lot en production unitaire (#203)'); END`);
  // Lots récupérés en entier par l'ancienne règle (made = 0) : déjà pris
  c.exec('UPDATE village_smelts SET claimed_ms = collected_ms WHERE collected_ms IS NOT NULL AND claimed_ms IS NULL AND made = 0');
}

/** Ressources mises en circulation : rien tant que la fonte n'est pas publique, puis conservées si un joueur en possède. */
function _circulating() {
  if (isPublic()) return ITEMS;
  return ITEMS.filter(i => conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(i.id));
}
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED;
  const args = all ? [] : [uid];
  return ['village_smelts', 'village_smelt_output'].reduce((n, t) => {
    const st = conn().prepare(`${verb} ${t} WHERE scope = 'sandbox'${all ? '' : ' AND user_id = ?'}`);
    return n + (verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes);
  }, 0);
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
    if (x?.level !== undefined) cur.level = int(x.level, LIMITS.level, `${label} : niveau de Fonderie`);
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

/** Lots en production, par ligne (#297). */
const actives = (scope, userId) => conn().prepare('SELECT * FROM village_smelts WHERE scope = ? AND user_id = ? AND collected_ms IS NULL ORDER BY slot, id').all(scope, userId);
/** Durée de base d'un lingot (niveau 1) ; en recette, divisée par l'accélération. */
const _unitMs = (s, id, scope) => Math.max(1000, Math.round(s.recipes[id].minutes * 60_000 / (scope === 'sandbox' ? s.speed : 1)));

/** Effets de la Fonderie à ce niveau : lignes de fonte, taille du stock de sortie, minutes gagnées par lingot. */
function _rule(level) {
  const e = village.effectsAt(FOUNDRY, level) ?? village.effectsAt(FOUNDRY, 1) ?? {};
  return { slots: Math.max(1, e.slots ?? 1), stock: e.stock ?? 5, savedMin: e.savedMin ?? 0 };
}
/** Durée d'un lingot à ce niveau, au plus 20 % sous la base. */
const _unitAt = (baseMs, rule, speed = 1) => Math.max(Math.ceil(baseMs * MIN_UNIT_SHARE), baseMs - Math.round(rule.savedMin * 60_000 / speed));

/** La Fonderie du village, telle qu'enregistrée : son chantier terminé n'est pas encore appliqué quand la file est avancée. */
const _foundryRow = (villageScope, userId) => conn().prepare("SELECT level, work_target, work_ends_ms FROM village_buildings WHERE scope = ? AND user_id = ? AND type = ? AND COALESCE(state, '') <> 'test' ORDER BY level DESC LIMIT 1").get(villageScope, userId, FOUNDRY) ?? null;
/** Règles successives de la file : niveau actuel, puis niveau en travaux à son heure exacte. Un niveau payé garde son effet drapeau fermé. */
function _steps(b, baseMs, speed) {
  const step = (at, level) => { const r = _rule(level); return { at, level, slots: r.slots, cap: r.stock, unitMs: _unitAt(baseMs, r, speed) }; };
  const out = [step(-Infinity, b?.level ?? 1)];
  if (b?.work_ends_ms != null && b.work_target > b.level) out.push(step(b.work_ends_ms, b.work_target));
  return out;
}

const _legacy = r => r.base_ms == null;
/** État de la file d'un lot : un lot antérieur à #203 se déduit de ses dates d'origine. */
function _job(r) {
  if (!_legacy(r)) return { qty: r.qty, made: r.made, unitStart: r.unit_start_ms, unitMs: r.unit_ms, pausedAt: r.paused_ms, legacy: false };
  const unitMs = (r.ready_ms - r.started_ms) / r.qty;
  return { qty: r.qty, made: r.made, unitStart: r.started_ms + r.made * unitMs, unitMs, pausedAt: null, legacy: true };
}
/** Stock de sortie : { items: { id: qté }, total }. */
function output(scope, userId) {
  const items = Object.fromEntries(conn().prepare('SELECT item, qty FROM village_smelt_output WHERE scope = ? AND user_id = ? AND qty > 0 ORDER BY item').all(scope, userId).map(r => [r.item, r.qty]));
  return { items, total: Object.values(items).reduce((a, q) => a + q, 0) };
}

/**
 * Avance toutes les lignes jusqu'à `now` et range les lingots terminés dans le stock de sortie. Idempotent : n'écrit que ce qui change.
 * Rend l'état à jour : `lines` = lots encore en production [{ row, job, stop }], le stock et les règles du moment.
 */
function settle(scope, userId, villageScope, now) {
  const rows = actives(scope, userId), b = _foundryRow(villageScope, userId), speed = scope === 'sandbox' ? settings().speed : 1, base = _unitMs(settings(), RECIPES[0].id, scope);
  let out = output(scope, userId), lines = [];
  if (rows.length) {
    const before = rows.map(_job), steps = rows.map(x => _steps(b, x.base_ms ?? base, speed)), stepsOf = (_, i) => steps[i];
    const r = Queue.advanceAll(before, out.total, now, stepsOf), stops = Queue.stopsAll(r.lines.map(x => x.job), r.out, stepsOf);
    lines = rows.map((row, i) => ({ row, job: r.lines[i].job, doneAt: r.lines[i].doneAt, stop: stops[i], made: r.lines[i].job.made - before[i].made }));
    const dirty = lines.filter(({ row: c, job, doneAt, stop, made }) => made || doneAt != null || stop !== c.stop_ms || (!_legacy(c) && (job.unitStart !== c.unit_start_ms || job.pausedAt !== c.paused_ms)));
    if (dirty.length) db.runTransaction(() => {
      for (const { row: c, job, doneAt, stop, made } of dirty) {
        const l = _legacy(c);
        const u = conn().prepare('UPDATE village_smelts SET made = ?, unit_start_ms = ?, unit_ms = ?, paused_ms = ?, stop_ms = ?, collected_ms = ? WHERE id = ? AND collected_ms IS NULL AND made = ?')
          .run(job.made, l ? null : job.unitStart, l ? null : job.unitMs, job.pausedAt, stop ?? doneAt ?? c.stop_ms, doneAt, c.id, c.made);
        if (u.changes !== 1) throw new Error(`lot ${c.id} modifié pendant le calcul`);
        if (made) conn().prepare('INSERT INTO village_smelt_output (scope, user_id, item, qty) VALUES (?, ?, ?, ?) ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = qty + excluded.qty').run(scope, userId, c.output, made);
      }
    });
    if (dirty.some(x => x.made)) out = output(scope, userId);
    lines = lines.filter(x => x.doneAt == null);
  }
  return { lines, out, rule: Queue.stepAt(_steps(b, base, speed), now) };
}
/** Avant qu'un chantier terminé du village ne soit appliqué : la file doit connaître l'heure exacte du changement de niveau. */
function settleAll(villageScope, userId, now) {
  for (const { scope } of conn().prepare('SELECT DISTINCT scope FROM village_smelts WHERE user_id = ? AND collected_ms IS NULL').all(userId)) settle(scope, userId, villageScope, now);
}

const _host = buildings => HOSTS.map(k => buildings.find(b => b.kind === k && !b.test)).find(Boolean) ?? null;

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'smelt_off');
  return village.operate(userId, kind, body, opts, ctx => {
    const scope = scopeOf(userId, ctx.scope);
    if (!scope) throw new VillageError(404, 'Fonctionnalité indisponible.', 'smelt_off');
    if (!_host(ctx.state.buildings)) throw new VillageError(409, 'Construis d\'abord ta Fonderie ou ta Forge.', 'forge_required');
    return fn({ ...ctx, scope, villageScope: ctx.scope }, settle(scope, userId, ctx.scope, ctx.now));
  });
}

/**
 * Règles d'un lancement, sans aucune écriture : recette ouverte, quantité, barème vu par le joueur, fourneau libre, ingrédients présents.
 * Partagées par la vraie fonte et l'essai de la Fonderie (#203, server/foundry.js) : une seule définition, donc jamais deux barèmes.
 */
function plan(s, { recipe, qty, version, busy, stock, level = 1 }) {
  const r = BY_ID.get(String(recipe ?? ''));
  if (!r) throw new VillageError(400, 'Recette inconnue.', 'bad_recipe');
  const x = s.recipes[r.id];
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
  if (busy) throw new VillageError(409, 'Le fourneau est déjà occupé.', 'smelt_busy');
  if (version !== undefined && version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
  if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
  if (level < x.level) throw new VillageError(409, `Ce métal demande une Fonderie de niveau ${x.level}.`, 'smelt_level', { needLevel: x.level });
  const materials = Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty]));
  const cost = { coins: 0, gems: 0, fragments: 0, materials };
  const cmp = Grid.compare(cost, { coins: 0, gems: 0, fragments: 0, materials: stock() });
  if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
  return { recipe: r, materials, cost };
}

/** Lance un lot : ingrédients vérifiés puis débités dans la même transaction. Stock plein : le lot attend une place. `version` = barème vu par le joueur. */
function start(userId, body = {}, opts = {}) {
  const r = BY_ID.get(String(body.recipe ?? ''));
  const qty = body.qty;
  return _op(userId, 'smelt_start', body, opts, ({ scope, villageScope, req, now }, q) => {
    const slot = Slots.pick(q.lines.map(x => x.row.slot), q.rule.slots, body.slot)?.[0];   // ligne demandée, sinon la première libre
    const s = settings(), { materials, cost } = plan(s, { recipe: body.recipe, qty, version: body.version, busy: !slot, level: q.rule.level, stock: () => stockOf(scope, userId) });
    for (const [item, n] of Object.entries(materials)) _move(scope, userId, item, -n, 'smelt', req);
    const base = _unitMs(s, r.id, scope), first = Queue.stepAt(_steps(_foundryRow(villageScope, userId), base, scope === 'sandbox' ? s.speed : 1), now);
    const readyMs = now + first.unitMs * qty;
    const id = Number(conn().prepare('INSERT INTO village_smelts (scope, user_id, recipe, output, qty, cost, version, started_ms, ready_ms, base_ms, unit_ms, paused_ms, slot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, r.id, r.output, qty, JSON.stringify(materials), s.version, now, readyMs, base, first.unitMs, now, slot).lastInsertRowid);
    settle(scope, userId, villageScope, now);   // premier lingot lancé tout de suite s'il a sa place
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { smeltId: id, recipe: r.id, qty, slot, readyMs, version: s.version, ...test }, cost: scope === 'real' ? cost : null, result: { smeltId: id, qty, slot, readyMs } };
  });
}

/** Vide le stock de sortie vers l'inventaire (un seul métal avec `item`), une seule fois, même pendant la production ou recette en pause ; les lignes qui attendaient repartent. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'smelt_collect', body, opts, ({ scope, villageScope, req, now }, q) => {
    const only = body.item === undefined ? null : String(body.item), took = only == null ? q.out.items : Object.hasOwn(q.out.items, only) ? { [only]: q.out.items[only] } : {}, ids = Object.keys(took);
    if (!ids.length) {
      if (q.lines.length && !q.out.total) throw new VillageError(409, 'Aucun lingot prêt pour l\'instant.', 'smelt_wait');
      throw new VillageError(409, 'Lingots déjà récupérés : vue actualisée.', 'smelt_empty');
    }
    for (const [item, qty] of Object.entries(took)) {
      conn().prepare('UPDATE village_smelt_output SET qty = qty - ? WHERE scope = ? AND user_id = ? AND item = ?').run(qty, scope, userId, item);
      _move(scope, userId, item, qty, 'smelted', `smelt-out:${req}`);
    }
    conn().prepare(`UPDATE village_smelts SET claimed_ms = ? WHERE scope = ? AND user_id = ? AND collected_ms IS NOT NULL AND claimed_ms IS NULL${only == null ? '' : ' AND output = ?'}`).run(now, scope, userId, ...(only == null ? [] : [only]));
    settle(scope, userId, villageScope, now);
    const item = ids[0], qty = Object.values(took).reduce((a, n) => a + n, 0);
    const items = ids.length > 1 ? { items: took } : {};   // plusieurs métaux dans le stock prêt (#287)
    return { payload: { item, qty, ...items, ...(q.lines.length ? { smeltId: q.lines[0].row.id } : {}), ...(scope === 'sandbox' ? { test: true } : {}) }, result: { item, qty, ...items } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const recipesView = (s, scope) => RECIPES.map(r => ({ id: r.id, ..._item(r.output), enabled: s.recipes[r.id].enabled, materials: s.recipes[r.id].materials, minutes: s.recipes[r.id].minutes, needLevel: s.recipes[r.id].level, unitMs: _unitMs(s, r.id, scope) }));
/** Bloc `smelting` de la vue du village ; null = fermé pour ce compte (l'onglet reste « bientôt »). */
function villageView(userId, villageScope, buildings = [], now = Date.now()) {
  const scope = scopeOf(userId, villageScope);
  if (!scope) return null;
  const s = settings(), own = stockOf(scope, userId), q = settle(scope, userId, villageScope, now), speed = scope === 'sandbox' ? s.speed : 1, base = _unitMs(s, RECIPES[0].id, scope), jobs = q.lines.map(x => ({ ...jobView(x.row, x.job, x.stop), slot: x.row.slot }));
  return { test: scope === 'sandbox', version: s.version, maxQty: s.maxQty, speed: scope === 'sandbox' ? s.speed : 1,
    stock: Object.fromEntries(itemIds().map(id => [id, own[id] ?? 0])),
    // Durée d'un lingot et ouverture au niveau actuel de la Fonderie
    recipes: recipesView(s, scope).map(r => ({ ...r, nowMs: _unitAt(r.unitMs, _rule(q.rule.level), speed), locked: q.rule.level < r.needLevel })),
    host: _host(buildings)?.kind ?? null, level: q.rule.level, cap: q.rule.cap, out: q.out,
    levels: village.levels(FOUNDRY).map(l => { const x = _rule(l.level); return { level: l.level, slots: x.slots, stock: x.stock, unitMs: _unitAt(base, x, speed) }; }),
    slots: q.rule.slots, jobs, job: jobs[0] ?? null };   // `job` : pages ouvertes avant #297
}
/** Lot en production vu du joueur : `endsAt` = prochain lingot (null en pause), `stopAt` = fin du lot ou stock plein. */
const jobView = (x, job, stopAt) => ({ id: x.id, recipe: x.recipe, output: x.output, qty: job.qty, made: job.made, unitMs: job.unitMs,
  startedAt: job.unitStart, endsAt: job.unitStart == null ? null : job.unitStart + job.unitMs, stopAt, paused: job.unitStart == null });

function adminView() {
  const f = previews.settings(KEY), now = Date.now(), c = conn();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, kit: KIT,
    recipes: RECIPES.map(r => ({ id: r.id, name: _item(r.output).names.fr, image: _item(r.output).image })),
    materials: Object.fromEntries(itemIds().map(id => [id, monuments.materials().get(id)?.names?.fr ?? _item(id)?.names.fr ?? id])),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), sandbox: previews.access(KEY, id, f).sandbox, stock: stockOf('sandbox', id) })),
    stats: c.prepare("SELECT output, COUNT(DISTINCT user_id) players, SUM(qty) launched, SUM(CASE WHEN collected_ms IS NOT NULL THEN qty ELSE made END) produced FROM village_smelts WHERE scope = 'real' GROUP BY output").all(),
    waiting: c.prepare("SELECT COALESCE(SUM(qty), 0) n FROM village_smelt_output WHERE scope = 'real'").get().n,
    recent: c.prepare('SELECT * FROM village_smelts ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), output: r.output, qty: r.qty,
      cost: _json(r.cost, {}), version: r.version, startedAt: new Date(r.started_ms).toISOString(), made: r.collected_ms ? r.qty : r.made,
      state: r.claimed_ms ? 'collected' : r.collected_ms ? 'ready' : (r.stop_ms ?? r.ready_ms) <= now ? 'ready' : 'melting' })),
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
  giveKit, plan, unitMs: _unitMs, recipesView, output, settle, jobView, start, collect, villageView, adminView };
