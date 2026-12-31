'use strict';
/**
 * chestKeys.js — Atelier d'artisanat du village et clés des coffres de la mine (#182, demande du propriétaire du 25/12/2026).
 *
 *   - BÂTIMENT `artisanat` (type « crafting ») du catalogue du village #136, distinct de la Forge et de l'alchimie. Son niveau (table de
 *     niveaux commune, effet `tier`) ouvre les clés dans l'ordre des coffres ; contrôlé à chaque lancement, jamais à la récupération
 *     ni à l'usage : une clé ou un lot déjà acquis ne se perd pas.
 *   - CLÉS : une par coffre RÉELLEMENT trouvé en minant (chestVisuals.MINED_CHEST_BLOCKS : Vieille caisse, Coffre en bois, Coffre en
 *     fer). Aucun lien avec les coffres de la boutique. Un bloc ajouté au catalogue n'a pas de clé tant qu'il n'est pas listé ici.
 *   - FABRICATION : un seul lot à la fois, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et
 *     unique. Coût, durée et version FIGÉS au lancement. Au plus `maxOwned` clés de chaque type, lot en cours compris.
 *   - UTILISATION : une clé ouvre d'un coup LE bloc courant de la dernière sauvegarde s'il s'agit de SON coffre. Le client lance alors
 *     le mécanisme de coffre normal : même tirage (graine + numéro du bloc), ni relance, ni butin de plus, ni effet sur le bloc suivant.
 *     JAMAIS compté manuel (classement), aucune chance d'œuf, aucune frappe de Rage, aucune charge. Refus SANS débit : autre
 *     bloc, mauvais coffre, bloc festif ou transmuté, duel, vérification anti-bot, page sans la main, bloc déjà ouvert (clé, Rage, bombe).
 *   - PLANCHES (#199) : matériau de construction. Fabriquées à la Scierie (#281, sawmill.js) dès qu'elle est ouverte à ce compte ; la recette, elle, se règle
 *     toujours ici. Scierie fermée : à cet établi, dès le niveau 1. Un lot de planches commencé ici s'y récupère toujours.
 *   - DRAPEAU `chest_keys` (#131). Privé/pilote = RECETTE : bâtiment non débité, ingrédients et clés de TEST, durée ÷ `speed`,
 *     ouverture SIMULÉE (contenu montré, coffre intact, rien crédité). Public = RÉEL ; attend l'accord du propriétaire sur le barème et le
 *     classement (« GO » + note). OFF = tout est fermé et conservé.
 *   - Clés permanentes entre saisons, ni vente, ni achat, ni échange. Journal en ajout seul.
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const village   = require('./village');
const smelting  = require('./smelting');
const origins   = require('./resourceOrigins');
const bombs     = require('./bombs');
const { MINED_CHEST_BLOCKS } = require('./chestVisuals');
const Grid      = require('../public/js/villageGrid');

const conn = () => db.getDb();
const KEY = 'chest_keys';
const TYPE = 'artisanat', KIND = 'crafting';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

class KeyError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

const NAMES = {
  commun: { fr: 'Clé de vieille caisse', en: 'Old crate key', nl: 'Sleutel voor oude kist', es: 'Llave de caja vieja' },
  rare:   { fr: 'Clé de coffre en bois', en: 'Wooden chest key', nl: 'Sleutel voor houten kist', es: 'Llave de cofre de madera' },
  epique: { fr: 'Clé de coffre en fer', en: 'Iron chest key', nl: 'Sleutel voor ijzeren kist', es: 'Llave de cofre de hierro' },
};
/** Une clé par coffre de la mine ; `blockId` = identifiant du bloc dans le catalogue publié. */
const ITEMS = MINED_CHEST_BLOCKS.map((b, i) => ({ id: `cle_${b.rarity}`, blockId: b.id, rarity: b.rarity, tier: i + 1, icon: '🗝️',
  image: `/assets/village/v1/key-${b.rarity}-256.webp`, names: NAMES[b.rarity] }));
/**
 * Matériau de construction de l'atelier (#199) : la planche, dès le niveau 1, dans le MÊME établi que les clés (un seul lot à la fois). Produit
 * rangé dans l'inventaire permanent, sans plafond de possession ; bois rapporté par les expéditions réelles des Diglings (#158).
 */
const PLANK = { id: 'planche_bois', category: 'refined', rarity: 'commun', tier: 1, icon: '🪵', color: '#c08a4a', image: '/assets/creatures/resources/v1/planche_bois-256.webp',
  names: { fr: 'Planche de bois', en: 'Wooden plank', nl: 'Houten plank', es: 'Tablón de madera', it: 'Asse di legno' } };
const MATERIALS = [PLANK];
const ALL = [...ITEMS, ...MATERIALS];
const BY_ID = new Map(ALL.map(i => [i.id, i]));
const WOOD = () => require('./creatureExplore').WOOD;
const _isKey = it => !!it.blockId;

/** Barème de départ validé par le propriétaire le 26/12/2026 (tools/balance/chest-keys-182-sim.js), réglable au panel : par clé. */
const DEFAULTS = {
  maxQty: 5, maxOwned: 10, speed: 60,
  recipes: {
    cle_commun: { enabled: true, minutes: 5,  materials: { lingot_fer: 1, pierre: 5 } },
    cle_rare:   { enabled: true, minutes: 15, materials: { lingot_fer: 2, granite: 5 } },
    cle_epique: { enabled: true, minutes: 30, materials: { lingot_fer: 3, minerai_or: 2 } },
    planche_bois: { enabled: true, minutes: 10, materials: { bois: 2 } },   // #199 : proposition du propriétaire
  },
};
const LIMITS = { maxQty: [1, 50], maxOwned: [1, 1000], speed: [1, 3600], minutes: [1, 1440], material: [1, 1000] };
const KIT = { lingot_fer: 12, pierre: 30, granite: 30, minerai_or: 10, bois: 10 };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS chest_key_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS chest_key_crafts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chest_key_crafts_active ON chest_key_crafts (scope, user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_chest_key_crafts_user ON chest_key_crafts (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_chest_key_crafts_real_no_delete BEFORE DELETE ON chest_key_crafts WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Lots de clés réels conservés (#182)'); END;
    CREATE TABLE IF NOT EXISTS chest_key_stock (
      scope      TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, item)
    );
    CREATE TABLE IF NOT EXISTS chest_key_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('craft', 'use')),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chest_key_ledger_ref ON chest_key_ledger (scope, user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_chest_key_ledger_no_update BEFORE UPDATE ON chest_key_ledger
      BEGIN SELECT RAISE(ABORT, 'chest_key_ledger est en ajout seul (#182)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_chest_key_ledger_real_no_delete BEFORE DELETE ON chest_key_ledger WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel des clés en ajout seul (#182)'); END;
    CREATE TABLE IF NOT EXISTS chest_key_uses (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      block_id   TEXT    NOT NULL,
      seed       INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      hp_left    REAL,
      min_hp     REAL    NOT NULL,
      exact_hp   REAL,
      season_id  INTEGER,
      request_id TEXT    NOT NULL,
      applied_ms INTEGER,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chest_key_uses_req ON chest_key_uses (scope, user_id, request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chest_key_uses_block ON chest_key_uses (user_id, seed, seq) WHERE scope = 'real';
    CREATE INDEX IF NOT EXISTS idx_chest_key_uses_credit ON chest_key_uses (user_id, season_id) WHERE applied_ms IS NULL;
    CREATE TRIGGER IF NOT EXISTS trg_chest_key_uses_real_no_delete BEFORE DELETE ON chest_key_uses WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Ouvertures réelles conservées (#182)'); END;
  `);
  // Recette : bâtiment visible des seuls comptes ouverts, coût affiché mais jamais débité. Public : bâtiment ordinaire, payé.
  village.registerTestKind(KIND, open, () => !isPublic(), () => settings().speed);
  monuments.registerResourceSource('crafting', () => (isPublic() ? MATERIALS : MATERIALS.filter(i => conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(i.id))));
  origins.register('chest_keys', 'crafting', () => ALL.map(i => i.id));   // #226
  origins.registerOwned('chest_keys', uid => { const s = stockOf('real', uid); return ITEMS.map(i => ({ item: i.id, qty: s[i.id], names: i.names, image: i.image, icon: i.icon, rarity: i.rarity })); });
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

/** Bac à sable : lots, clés, ouvertures et atelier de TEST de ce compte (0 = tous), jamais rien de réel ni de payé. */
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED, args = all ? [] : [uid], one = all ? '' : ' AND user_id = ?';
  let n = 0;
  for (const from of [...['crafts', 'stock', 'ledger', 'uses'].map(t => `chest_key_${t} WHERE scope = 'sandbox'${one}`), `village_buildings WHERE type = '${TYPE}' AND state = 'test'${one}`]) {
    const st = conn().prepare(`${verb} ${from}`);
    n += verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
  }
  return n;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** null = fermé ; 'real' seulement si les clés ET le village sont réels pour ce compte. */
function scopeOf(userId, villageScope) {
  let a;
  try { a = previews.access(KEY, userId); } catch (_) { return null; }
  if (!a.allowed) return null;
  if (a.sandbox) return 'sandbox';
  return villageScope === 'real' ? 'real' : null;
}
function _scope(userId) { const v = village.access(userId); return v ? scopeOf(userId, v.scope) : null; }
const open = userId => _scope(userId) != null;

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM chest_key_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const recipes = {};
  for (const { id } of ALL) recipes[id] = structuredClone({ ...DEFAULTS.recipes[id], ...(d.recipes?.[id] ?? {}) });
  return { maxQty: d.maxQty ?? DEFAULTS.maxQty, maxOwned: d.maxOwned ?? DEFAULTS.maxOwned, speed: d.speed ?? DEFAULTS.speed, recipes,
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

const GLOBALS = { maxQty: 'Clés par lot', maxOwned: 'Clés possédées au plus', speed: 'Accélération de recette' };
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings();
  const next = { maxQty: before.maxQty, maxOwned: before.maxOwned, speed: before.speed, recipes: structuredClone(before.recipes) };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  for (const [k, label] of Object.entries(GLOBALS)) if (input[k] !== undefined) next[k] = int(input[k], LIMITS[k], label);
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const it = BY_ID.get(id);
    if (!it) throw new VillageError(400, `Recette inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = next.recipes[id], label = it.names.fr;
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    // Quantités seulement : les ingrédients d'une clé sont fixés dans le code (stock de test et textes en dépendent)
    for (const [m, q] of Object.entries(x?.materials ?? {})) {
      if (!Object.hasOwn(cur.materials, m)) throw new VillageError(400, `${label} : ingrédient inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe');
      cur.materials[m] = int(q, LIMITS.material, `${label} : ${m}`);
    }
  }
  const changes = {};
  for (const k of Object.keys(GLOBALS)) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  for (const { id } of ALL) if (JSON.stringify(next.recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: next.recipes[id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO chest_key_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify(next), actor);
      _audit('chest_key_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Stocks ───────────────────────────────────────────────────────────────────────

/** Ingrédients admis dans le bac à sable des clés. */
const itemIds = () => [...new Set([...ALL.flatMap(i => Object.keys(DEFAULTS.recipes[i.id].materials)), ...MATERIALS.map(i => i.id)])];
/**
 * Bac à sable où vit un ingrédient de TEST : les lingots viennent de la fonte de recette (#181) tant qu'elle est elle-même en
 * recette pour ce compte (chaîne Forge → Atelier jouable) ; tout le reste, et les lingots sinon, du stock de test des clés.
 */
function _storeOf(userId, item) {
  if (item !== smelting.INGOT.id) return KEY;
  try { const a = previews.access(smelting.KEY, userId); return a.allowed && a.sandbox ? smelting.KEY : KEY; } catch (_) { return KEY; }
}
function materialsOf(scope, userId) {
  const own = scope === 'real' ? monuments.stockOf('real', userId) : null;
  return Object.fromEntries(itemIds().map(id => [id, (own ?? monuments.stockOf('sandbox', userId, _storeOf(userId, id)))[id] ?? 0]));
}
/** Débit d'ingrédient DANS la transaction en cours (une clé de mouvement par article). */
function _spend(scope, userId, item, qty, ref) {
  if (scope === 'sandbox') previews.adjustStock(_storeOf(userId, item), userId, item, -qty, { kind: 'chest_key', idem: `chest_key:${ref}:${item}` });
  else monuments.adjustStock('real', userId, item, -qty, { kind: 'chest_key', ref });
}
function stockOf(scope, userId) {
  const rows = new Map(conn().prepare('SELECT item, qty FROM chest_key_stock WHERE scope = ? AND user_id = ?').all(scope, userId).map(r => [r.item, r.qty]));
  return Object.fromEntries(ITEMS.map(i => [i.id, rows.get(i.id) ?? 0]));
}
/** Mouvement de clés DANS la transaction en cours : stock et journal ensemble, `ref` unique par compte. */
function _adjust(scope, userId, item, delta, kind, ref) {
  const qty = stockOf(scope, userId)[item] + delta;
  if (qty < 0) throw new KeyError(409, 'Tu n\'as pas cette clé.', 'no_key');
  conn().prepare(`INSERT INTO chest_key_stock (scope, user_id, item, qty) VALUES (?, ?, ?, ?)
    ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(scope, userId, item, qty);
  conn().prepare('INSERT INTO chest_key_ledger (scope, user_id, item, delta, qty_after, kind, ref) VALUES (?, ?, ?, ?, ?, ?, ?)').run(scope, userId, item, delta, qty, kind, ref);
  return qty;
}

/** Range un matériau fabriqué DANS la transaction en cours ; rend le stock obtenu. */
function _store(scope, userId, item, qty, ref) {
  if (scope === 'sandbox') previews.adjustStock(KEY, userId, item, qty, { kind: 'crafted', idem: `crafted:${ref}` });
  else monuments.adjustStock('real', userId, item, qty, { kind: 'crafted', ref });
  return materialsOf(scope, userId)[item];
}

/** Kit de recette (admin) : ingrédients de TEST pour un compte listé ; aucun stock réel. */
function giveKit(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  const a = previews.access(KEY, uid);
  if (!a.allowed || !a.sandbox) throw new VillageError(400, 'Ce compte n\'est pas en recette des clés (🧪 Avant-premières → chest_keys).', 'not_listed');
  db.runTransaction(() => { for (const [item, qty] of Object.entries(KIT)) previews.inject(_storeOf(uid, item), uid, item, qty, { actor, note: 'kit de recette #182' }); });
  return { userId: uid, kit: KIT };
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

const active = (scope, userId) => conn().prepare('SELECT * FROM chest_key_crafts WHERE scope = ? AND user_id = ? AND collected_ms IS NULL').get(scope, userId) ?? null;
const _pub = r => (r ? { id: r.id, item: r.item, qty: r.qty, startedAt: r.started_ms, endsAt: r.ready_ms } : null);
/** Durée d'une clé ; en recette, divisée par l'accélération. */
const _unitMs = (s, id, scope) => Math.max(1000, Math.round(s.recipes[id].minutes * 60_000 / (scope === 'sandbox' ? s.speed : 1)));

/** Premier niveau de l'atelier qui ouvre cette clé ; null si aucun. */
const _needLevel = (it, rows) => (it.tier <= 1 ? 1 : rows.find(r => Number(r.effects?.tier) >= it.tier)?.level ?? null);
const _unlocked = (it, level, rows) => { const n = _needLevel(it, rows); return n != null && level >= n; };
/** L'atelier qui compte dans cette portée : en réel, un atelier de recette (jamais payé) ne compte pas. */
const _workshop = (buildings, scope) => buildings.find(b => b.kind === KIND && (scope === 'sandbox' || !b.test));

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'keys_off');
  return village.operate(userId, kind, body, opts, ctx => {
    const scope = scopeOf(userId, ctx.scope);
    if (!scope) throw new VillageError(404, 'Fonctionnalité indisponible.', 'keys_off');
    const b = _workshop(ctx.state.buildings, scope);
    if (!b) throw new VillageError(409, 'Construis d\'abord ton Atelier d\'artisanat.', 'craft_required');
    return fn({ ...ctx, scope, level: b.level }, active(scope, userId));
  });
}

/** #281 — planches parties à la Scierie pour ce compte. */
const _moved = userId => { try { return require('./sawmill').open(userId); } catch (_) { return false; } };
/** Lance un lot de clés. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const it = BY_ID.get(String(body.item ?? '')), qty = body.qty;
  return _op(userId, 'key_start', body, opts, ({ scope, req, now, level }, cur) => {
    if (!it) throw new VillageError(400, 'Recette inconnue.', 'bad_item');
    const s = settings(), x = s.recipes[it.id], rows = village.levels(TYPE);
    if (it === PLANK && _moved(userId)) throw new VillageError(409, 'Les planches se fabriquent maintenant à la Scierie.', 'plank_moved');
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
    if (!_unlocked(it, level, rows)) throw new VillageError(409, 'Cette clé demande un atelier de niveau supérieur.', 'key_locked', { needLevel: _needLevel(it, rows) });
    if (cur) throw new VillageError(409, 'L\'atelier est déjà occupé.', 'key_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    if (_isKey(it) && stockOf(scope, userId)[it.id] + qty > s.maxOwned) throw new VillageError(409, `Au plus ${s.maxOwned} clés de ce type.`, 'key_full', { maxOwned: s.maxOwned });
    const materials = Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty]));
    const cost = { coins: 0, gems: 0, fragments: 0, materials };
    const cmp = Grid.compare(cost, { coins: 0, gems: 0, fragments: 0, materials: materialsOf(scope, userId) });
    if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
    for (const [item, q] of Object.entries(materials)) _spend(scope, userId, item, q, req);
    const readyMs = now + _unitMs(s, it.id, scope) * qty;
    const id = Number(conn().prepare('INSERT INTO chest_key_crafts (scope, user_id, item, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, it.id, qty, JSON.stringify(materials), s.version, now, readyMs).lastInsertRowid);
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { craftId: id, item: it.id, qty, readyMs, version: s.version, ...test }, cost: scope === 'real' ? cost : null, result: { craftId: id, qty, readyMs } };
  });
}

/** Récupère le lot prêt : clés ajoutées une seule fois. Possible même recette en pause. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'key_collect', body, opts, ({ scope, now }, cur) => {
    if (!cur || (body.craftId !== undefined && body.craftId !== cur.id)) throw new VillageError(409, 'Ce lot a déjà été récupéré : vue actualisée.', 'key_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'La fabrication n\'est pas terminée.', 'key_wait');
    const u = conn().prepare('UPDATE chest_key_crafts SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id);
    if (u.changes !== 1) throw new VillageError(409, 'Ce lot a déjà été récupéré : vue actualisée.', 'key_empty');
    const owned = _isKey(BY_ID.get(cur.item)) ? _adjust(scope, userId, cur.item, cur.qty, 'craft', `craft:${cur.id}`) : _store(scope, userId, cur.item, cur.qty, `craft:${cur.id}`);
    const test = scope === 'sandbox' ? { test: true } : {};
    return { payload: { craftId: cur.id, item: cur.item, qty: cur.qty, ...test }, result: { craftId: cur.id, item: cur.item, qty: cur.qty, owned } };
  });
}

// ── Ouverture d'un coffre de la mine ─────────────────────────────────────────────

const _useRow = r => ({ id: r.id, item: r.item, blockId: r.block_id, seq: r.seq, depth: r.depth, at: r.created_at });
/** Bloc déjà ouvert pour de vrai par une clé ? (contrôlé aussi par la Rage #166) */
function opened(userId, seed, seq) {
  try { return !!conn().prepare("SELECT 1 FROM chest_key_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?").get(userId, seed, seq); }
  catch (_) { return false; }   // table absente (bases de test partielles)
}
function _brokenElsewhere(userId, cur) {
  for (const sql of ['SELECT 1 FROM rage_breaks WHERE user_id = ? AND seed = ? AND seq = ?', "SELECT 1 FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?"]) {
    try { if (conn().prepare(sql).get(userId, cur.seed, cur.seq)) return true; } catch (_) { /* table absente (bases de test partielles) */ }
  }
  return false;
}
function _saveData(userId) {
  const d = _json(db.getUserSave(userId)?.data, null);
  return d && typeof d === 'object' && !Array.isArray(d) ? d : null;
}

/**
 * Utilise la clé `item` sur le coffre courant (n° `seq`, profondeur `depth` déclarés par le client, vérifiés sur la dernière
 * sauvegarde). Débit et ouverture enregistrés dans la même transaction, clé de requête idempotente.
 */
function use(userId, { item, requestId, seq, depth } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  const scope = _scope(userId);
  if (!scope) throw new KeyError(404, 'Fonctionnalité indisponible.', 'keys_off');
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new KeyError(400, 'Clé de requête invalide.', 'bad_request_id');
  const it = BY_ID.get(String(item ?? ''));
  if (!it || !_isKey(it)) throw new KeyError(400, 'Clé inconnue.', 'bad_item');
  if (!Number.isSafeInteger(seq) || seq <= 0 || !Number.isSafeInteger(depth) || depth < 1) throw new KeyError(400, 'Bloc invalide.', 'bad_block');
  return db.runTransaction(() => {
    if (!mayWrite()) throw new KeyError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const sandbox = scope === 'sandbox';
    const dup = conn().prepare('SELECT * FROM chest_key_uses WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it.id || dup.seq !== seq) throw new KeyError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, sandbox, use: _useRow(dup), owned: stockOf(scope, userId)[it.id] };
    }
    const pvp = require('./pvpDuels');
    const ask = fn => { try { return fn(userId, nowMs); } catch (_) { return null; } };
    if (ask(pvp.antibotHold)) throw new KeyError(409, 'Vérification anti-bot en cours : les clés attendent.', 'antibot_hold');
    if (ask(pvp.roundInPlay)) throw new KeyError(409, 'Duel en cours : les clés ne servent pas en duel.', 'pvp_busy');
    const data = _saveData(userId);
    if (!data) throw new KeyError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
    const cur = bombs.currentBlock(data);
    if (!cur || cur.seq !== seq || cur.depth !== depth) throw new KeyError(409, 'Le bloc a changé : réessaie sur le bloc affiché.', 'block_mismatch');
    if (!cur.natural || cur.id !== it.blockId) throw new KeyError(409, 'Cette clé n\'ouvre pas ce bloc.', 'incompatible', { blockId: cur.id });
    if (opened(userId, cur.seed, cur.seq) || _brokenElsewhere(userId, cur)) throw new KeyError(409, 'Ce coffre a déjà été ouvert.', 'already_opened');
    const owned = _adjust(scope, userId, it.id, -1, 'use', `use:${req}`);
    const hp = bombs.budgetHp(cur.seed, cur.seq, cur.depth);
    const id = Number(conn().prepare(`INSERT INTO chest_key_uses (scope, user_id, item, block_id, seed, seq, depth, hp_left, min_hp, exact_hp, season_id, request_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, it.id, cur.id, cur.seed, cur.seq, cur.depth, cur.hp, hp.min, hp.exact, db.getActiveSeason()?.id ?? null, req).lastInsertRowid);
    if (!sandbox) db.logUserEvent(userId, 'chest_key_use', { useId: id, item: it.id, blockId: cur.id, seq: cur.seq, depth: cur.depth, hpLeft: cur.hp, owned });
    return { duplicate: false, sandbox, use: _useRow(conn().prepare('SELECT * FROM chest_key_uses WHERE id = ?').get(id)), owned };
  });
}

/**
 * Comme bombs.depthCredit (appelé par seasons.validateDepth) : mètre et PV de chaque coffre ouvert pour de vrai et dépassé par la
 * sauvegarde, une seule fois. Aucun bloc manuel n'est jamais accordé (classement #73).
 */
function depthCredit(userId, seasonId, claimedDepth, nowMs = Date.now()) {
  const out = { meters: 0, minHp: 0, exactHp: 0 };
  if (!Number.isSafeInteger(seasonId) || !Number.isSafeInteger(claimedDepth)) return out;
  let rows;
  try {
    rows = conn().prepare("SELECT id, min_hp, exact_hp FROM chest_key_uses WHERE scope = 'real' AND user_id = ? AND season_id = ? AND applied_ms IS NULL AND depth < ?")
      .all(userId, seasonId, claimedDepth);
  } catch (_) { return out; }   // table absente (bases de test partielles)
  const mark = conn().prepare('UPDATE chest_key_uses SET applied_ms = ? WHERE id = ? AND applied_ms IS NULL');
  for (const r of rows) {
    if (mark.run(nowMs, r.id).changes !== 1) continue;
    out.meters += 1;
    out.minHp += r.min_hp;
    out.exactHp += r.exact_hp ?? r.min_hp;
  }
  return out;
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `chestKeys` de la vue du village (écran de l'atelier) ; null = fermé pour ce compte. `level` = niveau de son atelier (0 = pas construit). */
function villageView(userId, villageScope, buildings = []) {
  const scope = scopeOf(userId, villageScope);
  if (!scope) return null;
  const s = settings(), own = stockOf(scope, userId), mats = materialsOf(scope, userId), rows = village.levels(TYPE), level = _workshop(buildings, scope)?.level ?? 0, cur = active(scope, userId), moved = _moved(userId);
  return { test: scope === 'sandbox', version: s.version, maxQty: s.maxQty, maxOwned: s.maxOwned, speed: scope === 'sandbox' ? s.speed : 1, level,
    refined: Object.fromEntries([...smelting.ITEMS, ...MATERIALS, WOOD()].map(i => [i.id, { names: i.names, image: i.image }])),
    stock: mats, job: _pub(cur), ...(moved ? { moved: { type: 'scierie', built: buildings.some(b => b.type === 'scierie') } } : {}),   // #281 : où sont les planches
    items: ITEMS.map(i => ({ ...i, ...s.recipes[i.id], unitMs: _unitMs(s, i.id, scope), owned: own[i.id], needLevel: _needLevel(i, rows), locked: !_unlocked(i, level, rows) })),
    planks: MATERIALS.filter(i => !moved || cur?.item === i.id).map(i => ({ ...i, ...s.recipes[i.id], unitMs: _unitMs(s, i.id, scope), owned: mats[i.id], needLevel: 1, locked: false })) };
}

/** Écran de minage : clés possédées, et ouverture réelle payée mais pas encore appliquée par le client (coupure, F5). */
function playerView(userId) {
  const scope = _scope(userId);
  if (!scope) throw new KeyError(404, 'Fonctionnalité indisponible.', 'keys_off');
  const own = stockOf(scope, userId);
  let pending = null;
  const cur = scope === 'real' ? bombs.currentBlock(_saveData(userId)) : null;
  if (cur) {
    const r = conn().prepare("SELECT * FROM chest_key_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?").get(userId, cur.seed, cur.seq);
    if (r && r.depth === cur.depth) pending = _useRow(r);
  }
  return { sandbox: scope === 'sandbox', workshop: TYPE, items: ITEMS.map(i => ({ ...i, owned: own[i.id] })), pending };
}

function adminView() {
  const f = previews.settings(KEY), now = Date.now(), c = conn();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, kit: KIT,
    items: ALL.map(i => ({ id: i.id, name: i.names.fr, image: i.image, blockId: i.blockId ?? null, rarity: i.rarity })),
    materials: Object.fromEntries(itemIds().map(id => [id, monuments.materials().get(id)?.names?.fr ?? [...smelting.ITEMS, ...MATERIALS, WOOD()].find(x => x.id === id)?.names.fr ?? id])),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), sandbox: previews.access(KEY, id, f).sandbox,
      stock: materialsOf('sandbox', id), keys: stockOf('sandbox', id) })),
    stats: c.prepare("SELECT item, kind, SUM(ABS(delta)) n, COUNT(DISTINCT user_id) players FROM chest_key_ledger WHERE scope = 'real' GROUP BY item, kind ORDER BY item, kind").all(),
    recent: c.prepare('SELECT * FROM chest_key_crafts ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), item: r.item, qty: r.qty,
      cost: _json(r.cost, {}), version: r.version, startedAt: new Date(r.started_ms).toISOString(), state: r.collected_ms ? 'collected' : now >= r.ready_ms ? 'ready' : 'crafting' })),
    uses: c.prepare('SELECT * FROM chest_key_uses ORDER BY id DESC LIMIT 30').all().map(r => ({ ..._useRow(r), scope: r.scope, username: name(r.user_id) })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue182-chest-keys-owner-recette-2026-12-26', accounts: ['lody'],
    note: 'Demande du propriétaire du 25/12/2026 (#182) : Atelier d\'artisanat et clés de coffre en recette privée sur son compte (stocks de test, '
      + 'ouverture simulée) ; pas d\'activation publique avant validation des recettes et de la règle de classement' },
];
/** GO PUBLIC CONJOINT du propriétaire du 26/12/2026 (#181 et #182) : fonte + atelier de clés par niveau, dans UNE transaction, une seule fois. */
const OPENING = { id: 'issue181-182-public-opening-2026-12-26',
  note: 'GO public conjoint du propriétaire du 26/12/2026 (#182 commentaire 8089906533, #181 commentaire 8089906794) : fonte de la Forge et clés des coffres '
    + 'de la mine ouvertes à tous les inscrits, clés débloquées par niveau de l\'Atelier d\'artisanat' };
/**
 * Un OFF fait au panel sur l'un des deux drapeaux est respecté : rien n'est ouvert (les clés demandent des lingots). La recette (stocks, lots, clés,
 * ouvertures simulées et atelier de TEST) est copiée dans `village_audit` puis retirée, jamais convertie. Tout ce qui est réel reste intact.
 */
function applyOpening(d = OPENING) {
  const c = conn(), flags = [smelting.KEY, KEY];
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = flags.map(k => previews.settings(k)), actor = `décision ${d.id}`, old = Object.fromEntries(flags.map((k, i) => [k, s[i].mode]));
      const open = !s.some(x => x.mode === 'off' && x.updatedAt != null);
      let out = Object.fromEntries(flags.map((k, i) => [k, `inchangé (${s[i].mode} au panel)`]));
      if (open) {
        const sb = t => c.prepare(`SELECT * FROM ${t} WHERE scope = 'sandbox'`).all();
        const archive = {
          stock: c.prepare('SELECT * FROM preview_sandbox_stock WHERE feature_key IN (?, ?)').all(...flags),
          smelts: sb('village_smelts'), crafts: sb('chest_key_crafts'), keys: sb('chest_key_stock'), ledger: sb('chest_key_ledger'), uses: sb('chest_key_uses'),
          buildings: c.prepare("SELECT * FROM village_buildings WHERE type = ? AND state = 'test'").all(TYPE),
        };
        const users = [...new Set(Object.values(archive).flat().map(r => r.user_id))];
        if (users.length) _audit('sandbox_archive', { id: d.id, ...archive }, actor);
        for (const uid of users) for (const k of flags) previews.resetSandbox(k, uid, { confirm: k, actor });
        flags.forEach((k, i) => { if (s[i].mode !== 'public') previews.updateSettings(k, { mode: 'public', go: 'GO', note: d.note }, { actor }); });
        out = { [smelting.KEY]: 'public', [KEY]: 'public', sandboxAccounts: users.length };
      }
      _audit('owner_decision', { id: d.id, note: d.note, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'previews_smelting+chest_keys', JSON.stringify(old), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[clés] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[clés] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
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
          done = { [KEY]: 'private', accounts: d.accounts, kit: KIT };
        }
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_chest_keys', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[clés] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[clés] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, ITEMS, MATERIALS, PLANK, DEFAULTS, LIMITS, KIT, OWNER_DECISIONS, OPENING, KeyError, init, applyOwnerDecisions, applyOpening, isPublic, scopeOf, open, settings, updateSettings,
  itemIds, materialsOf, stockOf, giveKit, start, collect, use, opened, depthCredit, villageView, playerView, adminView };
