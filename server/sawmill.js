'use strict';
/**
 * sawmill.js — Scierie du village et carriole de récolte (#281, GO du propriétaire du 31/12/2026).
 *
 *   - BÂTIMENT `scierie` (type « sawmill », 2×1) : placement, coût et niveaux du moteur commun, un seul. Un POSTE de travail par niveau (effet `slots`, #297). Son prix ne demande ni planche ni lingot. Offerte une
 *     fois à qui avait déjà un Atelier d'artisanat à l'ouverture : il y fabriquait ses planches.
 *   - PLANCHES (#199) : seule recette déplacée. Coût, durée et taille de lot restent UN réglage, celui de chestKeys.js ; objet, stock et provenance sont les mêmes.
 *     Scierie fermée pour un compte (drapeau OFF) = planches de nouveau à l'Atelier d'artisanat. Un lot commencé là-bas s'y récupère toujours.
 *   - CARRIOLE : une ligne de `sawmill_gear` = UNE carriole réelle et permanente (ni usure, ni niveau, ni vente, ni don), rangée ou attelée à UN Digling. Emplacement
 *     à part des deux sacoches (leather.js). Jamais deux par Digling, jamais une carriole sur deux Diglings (index uniques), aucun changement pendant une activité.
 *   - RÉCOLTE LONGUE : une option d'un départ ORDINAIRE (creatureExplore.depart, `long: true`), jamais d'une découverte ni d'un monde exclusif. `long` dit la durée,
 *     l'énergie, le nombre de récoltes enchaînées (`rounds`) et le nombre de fois l'XP. Règles figées au départ : `params.cart`.
 *   - FABRICATION : un lot par poste, chacun avec sa recette et ses heures, tout débité au lancement, échéance serveur, récupération volontaire et unique ; coût, durée et version figés au lancement.
 *   - AJOUTER une carriole = une entrée dans CARTS et DEFAULTS.carts, et son image.
 */
const db        = require('./db');
const chestKeys = require('./chestKeys');
const monuments = require('./monuments');
const origins   = require('./resourceOrigins');
const previews  = require('./previews');
const village   = require('./village');
const Slots     = require('./workSlots');

const conn = () => db.getDb();
const KEY = 'sawmill', TYPE = 'scierie', KIND = 'sawmill';
const { PLANK } = chestKeys;
const { VillageError } = village;
const { craftMs } = require('../public/js/playerLevel').PlayerLevel;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });

const CARTS = [
  { id: 'carriole', icon: '🛒', image: '/assets/village/v1/harvest-cart-256.webp', names: N('Carriole de récolte', 'Harvest cart', 'Oogstkar', 'Carreta de cosecha', 'Carretto da raccolta') },
];
const BY_ID = new Map(CARTS.map(c => [c.id, c]));
/** Barème de départ (tools/balance/cart-281-sim.js), réglable au panel. */
const DEFAULTS = { carts: {
  carriole: { enabled: true, minutes: 15, coins: 1000, materials: { planche_bois: 4, bois: 6, lingot_fer: 2 }, long: { durationMinutes: 120, staminaCost: 36, rounds: 4, xpTimes: 2 } },
} };
const LIMITS = { minutes: [1, 1440], coins: [0, 1_000_000], material: [1, 1000], durationMinutes: [31, 1440], staminaCost: [1, 100], rounds: [1, 8], xpTimes: [1, 8] };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS sawmill_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS sawmill_crafts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      TEXT    NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sawmill_crafts_active ON sawmill_crafts (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_sawmill_crafts_user ON sawmill_crafts (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_sawmill_crafts_no_delete BEFORE DELETE ON sawmill_crafts
      BEGIN SELECT RAISE(ABORT, 'Fabrications conservées (#281)'); END;
    CREATE TABLE IF NOT EXISTS sawmill_gear (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL,
      item          TEXT    NOT NULL,
      craft_id      INTEGER NOT NULL UNIQUE,
      creature_uuid TEXT,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sawmill_gear_worn ON sawmill_gear (creature_uuid) WHERE creature_uuid IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_sawmill_gear_user ON sawmill_gear (user_id, item);
    CREATE TRIGGER IF NOT EXISTS trg_sawmill_gear_no_delete BEFORE DELETE ON sawmill_gear
      BEGIN SELECT RAISE(ABORT, 'Équipements conservés (#281)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_sawmill_gear_identity BEFORE UPDATE OF user_id, item, craft_id ON sawmill_gear
      BEGIN SELECT RAISE(ABORT, 'Une carriole ne change ni de propriétaire ni de nature (#281)'); END;
    CREATE TABLE IF NOT EXISTS sawmill_gear_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      gear_id       INTEGER NOT NULL,
      user_id       INTEGER NOT NULL,
      kind          TEXT    NOT NULL CHECK (kind IN ('craft', 'equip', 'unequip', 'release')),
      creature_uuid TEXT,
      ref           TEXT    NOT NULL,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TRIGGER IF NOT EXISTS trg_sawmill_gear_log_no_update BEFORE UPDATE ON sawmill_gear_log
      BEGIN SELECT RAISE(ABORT, 'sawmill_gear_log est en ajout seul (#281)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_sawmill_gear_log_no_delete BEFORE DELETE ON sawmill_gear_log
      BEGIN SELECT RAISE(ABORT, 'sawmill_gear_log est en ajout seul (#281)'); END;
  `);
  // #295 : accélérations payées à l'Autel du bois pendant ce lot (server/altars.js). Colonne ajoutée, 0 par défaut.
  if (!conn().prepare('PRAGMA table_info(sawmill_crafts)').all().some(c => c.name === 'boosts')) conn().exec('ALTER TABLE sawmill_crafts ADD COLUMN boosts INTEGER NOT NULL DEFAULT 0');
  Slots.migrate('sawmill_crafts', 'idx_sawmill_crafts_active', 'user_id', 'collected_ms IS NULL');   // #297
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  village.registerBuildOffer(KIND, offer);
  origins.register(KEY, 'crafting', () => CARTS.map(c => c.id));   // les planches gardent leur source d'origine (chestKeys.js)
  origins.registerOwned(KEY, uid => { const c = counts(uid); return CARTS.map(i => ({ item: i.id, qty: c[i.id].owned, worn: c[i.id].owned - c[i.id].free, names: i.names, image: i.image, icon: i.icon, rarity: null })); });
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Ouverte à ce compte : drapeau, vrai village, et vraies planches (l'atelier d'origine garde la clé de la recette). */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && chestKeys.scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}
/** Atelier d'artisanat déjà là à l'ouverture de la Scierie, et aucune Scierie jamais posée : la première est offerte. */
function offer({ scope, userId, state }) {
  if (scope !== 'real' || !open(userId) || state.buildings.some(b => b.type === TYPE)) return null;
  const since = conn().prepare("SELECT MIN(applied_at) t FROM admin_config_decisions WHERE id = ?").get(OWNER_DECISIONS[0].id)?.t;
  const old = conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ? AND state IS NOT 'test' AND (? IS NULL OR built_at <= ?) LIMIT 1").get(userId, chestKeys.TYPE, since ?? null, since ?? null);
  const built = conn().prepare("SELECT 1 FROM village_ops WHERE scope = 'real' AND user_id = ? AND kind = 'build' AND json_extract(payload, '$.type') = ? LIMIT 1").get(userId, TYPE);
  return old && !built ? 'crafting' : null;
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM sawmill_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {});
  return { carts: Object.fromEntries(CARTS.map(({ id }) => { const def = DEFAULTS.carts[id], own = d.carts?.[id] ?? {}; return [id, structuredClone({ ...def, ...own, long: { ...def.long, ...(own.long ?? {}) } })]; })),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Barème vu par le joueur : recettes des planches ET des carrioles. */
const _version = () => `${chestKeys.settings().version}.${settings().version}`;
const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

/** `carts` : cette table ; `plank` : { enabled, minutes, bois }, écrit dans l'unique réglage de la recette (chestKeys). Les deux, ou rien. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = (m, code = 'bad_setting') => { throw new VillageError(400, m, code); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const before = settings(), next = { carts: structuredClone(before.carts) };
  const int = (v, k, label) => { const [lo, hi] = LIMITS[k]; if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${label} : entier entre ${lo} et ${hi}.`); return v; };
  for (const [id, x] of Object.entries(input.carts ?? {})) {
    const it = BY_ID.get(id); if (!it) bad(`Carriole inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = next.carts[id], label = it.names.fr;
    if (x?.enabled !== undefined) { if (typeof x.enabled !== 'boolean') bad(`${label} : ouverte = vrai ou faux.`); cur.enabled = x.enabled; }
    for (const k of ['minutes', 'coins']) if (x?.[k] !== undefined) cur[k] = int(x[k], k, `${label} : ${k === 'coins' ? 'pièces' : k}`);
    for (const [m, q] of Object.entries(x?.materials ?? {})) { if (!Object.hasOwn(cur.materials, m)) bad(`${label} : ingrédient inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe'); cur.materials[m] = int(q, 'material', `${label} : ${m}`); }
    for (const [k, v] of Object.entries(x?.long ?? {})) { if (!Object.hasOwn(cur.long, k)) bad(`${label} : réglage inconnu « ${String(k).slice(0, 40)} ».`); cur.long[k] = int(v, k, `${label} : ${k}`); }
    if (cur.long.xpTimes > cur.long.rounds) bad(`${label} : pas plus de fois l'XP que de récoltes enchaînées.`);
  }
  const changes = {};
  for (const { id } of CARTS) if (JSON.stringify(next.carts[id]) !== JSON.stringify(before.carts[id])) changes[id] = { from: before.carts[id], to: next.carts[id] };
  const p = input.plank;
  return db.runTransaction(() => {
    if (Object.keys(changes).length) {
      conn().prepare(`INSERT INTO sawmill_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
      _audit('sawmill_settings', changes, actor);
    }
    const plank = p === undefined ? null : chestKeys.updateSettings({ recipes: { [PLANK.id]: { ...(p.enabled === undefined ? {} : { enabled: p.enabled }), ...(p.minutes === undefined ? {} : { minutes: p.minutes }), ...(p.bois === undefined ? {} : { materials: { bois: p.bois } }) } } }, { actor });
    return { changed: Object.keys(changes).length > 0 || !!plank?.changed, changes: { ...changes, ...(plank?.changes ?? {}) } };
  });
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

/** Main experte (#160) : % de durée en moins, sur les NOUVELLES commandes de planches ; une carriole est un équipement, hors de cet effet. */
const craftPct = (userId, item) => (item === PLANK.id ? require('./playerXp').effectOf(userId, 'main_experte') : 0);
/** Lots en cours ou prêts, par poste (#297). */
const actives = userId => conn().prepare('SELECT * FROM sawmill_crafts WHERE user_id = ? AND collected_ms IS NULL ORDER BY slot, id').all(userId);
const _job = j => ({ id: j.id, item: j.item, qty: j.qty, slot: j.slot, startedAt: j.started_ms, endsAt: j.ready_ms });
/** Lot `id` pour l'Autel du bois (#295), un seul poste à la fois ; null = il n'est plus en cours. */
function jobOf(userId, id) { const j = actives(userId).find(x => x.id === id); return j ? _job(j) : null; }
/** Avance l'échéance de CE lot, dans la transaction de l'appelant ; faux = le lot n'est plus celui qu'il a lu. Rien d'autre ne change. */
const hasten = (userId, id, from, to) => conn().prepare('UPDATE sawmill_crafts SET ready_ms = ?, boosts = boosts + 1 WHERE id = ? AND user_id = ? AND ready_ms = ? AND collected_ms IS NULL').run(to, id, userId, from).changes === 1;
/** Recette d'un objet de la Scierie : { enabled, minutes, coins, materials, maxQty } ; null = inconnu. */
function recipeOf(id) {
  if (id === PLANK.id) { const s = chestKeys.settings(), x = s.recipes[id]; return { enabled: x.enabled, minutes: x.minutes, coins: 0, materials: x.materials, maxQty: s.maxQty }; }
  const x = BY_ID.has(id) ? settings().carts[id] : null;
  return x && { enabled: x.enabled, minutes: x.minutes, coins: x.coins, materials: x.materials, maxQty: 1 };
}
function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'sawmill_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'sawmill_off');
    const mill = ctx.state.buildings.find(b => b.kind === KIND);
    if (!mill) throw new VillageError(409, 'Construis d\'abord ta Scierie.', 'sawmill_required');
    return fn(ctx, actives(userId), mill);
  });
}
/** Lance un lot au poste `slot`, sinon au premier libre. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const id = String(body.item ?? ''), x = recipeOf(id), qty = body.qty ?? 1;
  if (!x) throw new VillageError(400, 'Recette inconnue.', 'bad_item');
  return _op(userId, 'sawmill_start', body, opts, ({ scope, stockKey, req, now }, jobs, mill) => {
    const slot = Slots.pick(jobs.map(j => j.slot), Slots.capacity(TYPE, mill.level), body.slot)?.[0];
    if (!slot) throw new VillageError(409, 'La Scierie est déjà occupée.', 'sawmill_busy');
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > x.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${x.maxQty}.`, 'bad_qty');
    const version = _version();
    if (body.version !== undefined && body.version !== version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const pct = craftPct(userId, id);
    if (body.pct !== undefined && body.pct !== pct) throw new VillageError(409, 'La durée vient de changer : vérifie-la.', 'recipe_changed');
    const cost = { coins: x.coins * qty, gems: 0, fragments: 0, materials: Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty])) };
    const paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + craftMs(x.minutes * 60_000 * qty, pct);
    const craftId = Number(conn().prepare('INSERT INTO sawmill_crafts (user_id, item, qty, cost, version, started_ms, ready_ms, slot) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(userId, id, qty, JSON.stringify(cost), version, now, readyMs, slot).lastInsertRowid);
    const result = { craftId, item: id, qty, slot, readyMs };
    return { payload: { ...result, version, ...(pct ? { pct } : {}) }, cost, result, paid };
  });
}
/** Range un lot prêt (`craftId`, sinon le premier prêt) ou tous (`all: true`) : planches dans l'inventaire, ou une carriole de plus. Une seule fois, même depuis deux appareils. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'sawmill_collect', body, opts, ({ now, req }, jobs) => {
    const gone = () => new VillageError(409, 'Ce lot a déjà été récupéré.', 'sawmill_empty'), ready = jobs.filter(j => j.ready_ms <= now);
    const mine = body.craftId === undefined ? jobs : jobs.filter(j => j.id === body.craftId), take = body.all === true ? ready : mine.filter(j => j.ready_ms <= now).slice(0, 1);
    if (!mine.length) throw gone();
    if (!take.length) throw new VillageError(409, 'La fabrication n\'est pas terminée.', 'sawmill_wait');
    const out = take.map(cur => {
      if (conn().prepare('UPDATE sawmill_crafts SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw gone();
      if (BY_ID.has(cur.item)) {
        const gearId = Number(conn().prepare('INSERT INTO sawmill_gear (user_id, item, craft_id) VALUES (?, ?, ?)').run(userId, cur.item, cur.id).lastInsertRowid);
        _log(gearId, userId, 'craft', null, req);
      } else monuments.adjustStock('real', userId, cur.item, cur.qty, { kind: 'crafted', ref: `sawmill:${cur.id}` });
      return { craftId: cur.id, item: cur.item, qty: cur.qty };
    });
    const owned = BY_ID.has(out[0].item) ? counts(userId)[out[0].item].owned : monuments.stockOf('real', userId)[out[0].item] ?? 0;
    const more = out.length > 1 ? { items: out } : {};
    return { payload: { ...out[0], ...more }, result: { ...out[0], ...more, owned } };
  });
}

// ── Attelage ─────────────────────────────────────────────────────────────────────

const _log = (gearId, userId, kind, creatureUuid, ref) => conn().prepare('INSERT INTO sawmill_gear_log (gear_id, user_id, kind, creature_uuid, ref) VALUES (?, ?, ?, ?, ?)').run(gearId, userId, kind, creatureUuid, ref);
/** { item: { owned, free } } */
function counts(userId) {
  const rows = new Map(conn().prepare('SELECT item, COUNT(*) owned, SUM(creature_uuid IS NULL) free FROM sawmill_gear WHERE user_id = ? GROUP BY item').all(userId).map(r => [r.item, r]));
  return Object.fromEntries(CARTS.map(i => [i.id, { owned: rows.get(i.id)?.owned ?? 0, free: rows.get(i.id)?.free ?? 0 }]));
}
const wornBy = uuid => conn().prepare('SELECT * FROM sawmill_gear WHERE creature_uuid = ?').get(uuid) ?? null;
const _off = (g, ref, kind) => { conn().prepare('UPDATE sawmill_gear SET creature_uuid = NULL WHERE id = ?').run(g.id); _log(g.id, g.user_id, kind, g.creature_uuid, ref); };
/** Attelle une carriole RANGÉE de ce joueur, dans la transaction de l'appelant ; null = aucune rangée. Celle d'un autre Digling n'est jamais prise. */
function _hitch(row, item, ref) {
  const g = conn().prepare('SELECT * FROM sawmill_gear WHERE user_id = ? AND item = ? AND creature_uuid IS NULL ORDER BY id LIMIT 1').get(row.owner_id, item);
  if (!g || conn().prepare('UPDATE sawmill_gear SET creature_uuid = ? WHERE id = ? AND creature_uuid IS NULL').run(row.uuid, g.id).changes !== 1) return null;
  _log(g.id, row.owner_id, 'equip', row.uuid, ref); return { ...g, creature_uuid: row.uuid };
}
/** Attelle (`item`) ou dételle (`item: null`) la carriole d'un Digling disponible. */
function equip(userId, body = {}) {
  const explore = require('./creatureExplore'), { ExploreError } = explore, off = body.item === null, it = off ? null : BY_ID.get(String(body.item ?? ''));
  if (!off && !it) throw new ExploreError(400, 'Équipement inconnu.', 'bad_item');
  return explore.creatureOp(userId, 'cart', body, ({ row, nowMs, req }) => {
    if (explore.isBusy(row.uuid, nowMs)) throw new ExploreError(409, 'Attends qu\'il soit de nouveau disponible.', 'gear_away');
    const cur = wornBy(row.uuid);
    if (off) { if (!cur) throw new ExploreError(409, 'Aucune carriole à retirer.', 'cart_none'); _off(cur, req, 'unequip'); return { payload: { item: null }, result: { item: null, removed: cur.item } }; }
    if (!open(userId)) throw new ExploreError(404, 'Fonctionnalité indisponible.', 'preview_off');
    if (!explore.isOrdinary(row)) throw new ExploreError(409, 'Ce Digling ne peut pas tirer de carriole.', 'gear_unfit');
    if (cur?.item === it.id) throw new ExploreError(409, 'Il a déjà cette carriole.', 'gear_same');
    if (cur) _off(cur, req, 'unequip');
    if (!_hitch(row, it.id, req)) throw new ExploreError(409, 'Aucune carriole rangée : retire-la d\'abord à un autre Digling.', 'cart_none');
    return { payload: { item: it.id }, result: { item: it.id, removed: cur?.item ?? null } };
  });
}
/** Créature retirée du jeu : sa carriole est rangée. Dans la transaction du retrait. */
function release(creatureUuid, ref = 'retired') { const g = wornBy(creatureUuid); if (g) _off(g, ref, 'release'); return !!g; }

// ── Récolte longue ───────────────────────────────────────────────────────────────

/** Règles d'une récolte longue avec cette carriole : { item, durationMinutes, staminaCost, rounds, xpTimes }. */
const longOf = (item, s = settings()) => ({ item, ...s.carts[item].long });
/**
 * Départ avec carriole, dans la transaction de creatureExplore.depart : celle du Digling, sinon une carriole rangée qu'il attelle en partant. Rend les règles à
 * figer ; refuse sans rien changer s'il n'y en a pas.
 */
function harness(row, ref) {
  const { ExploreError } = require('./creatureExplore');
  if (!open(row.owner_id)) throw new ExploreError(409, 'Les récoltes longues sont en pause.', 'cart_off');
  let g = wornBy(row.uuid);
  for (const c of CARTS) g ??= _hitch(row, c.id, ref);
  if (!g) throw new ExploreError(409, 'Aucune carriole libre pour ce Digling.', 'cart_none');
  return { ...longOf(g.item), gear: g.id };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Noms et images des ingrédients de la Scierie. */
function villageItems() {
  const res = monuments.resources(), ids = new Set([PLANK.id, ...CARTS.map(c => c.id)].flatMap(id => Object.keys(recipeOf(id).materials)).filter(k => res.has(k)));
  return Object.fromEntries([...ids].map(k => [k, { names: res.get(k).names, image: res.get(k).image, icon: res.get(k).icon ?? null }]));
}
const _level = userId => conn().prepare("SELECT MAX(level) n FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ?").get(userId, TYPE).n ?? 1;
const _built = userId => !!conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ? LIMIT 1").get(userId, TYPE);
const _item = c => ({ id: c.id, names: c.names, image: c.image, icon: c.icon });
/** Bloc `sawmill` de la vue du village ; null = fermée pour ce compte. */
function villageView(userId) {
  if (!open(userId)) return null;
  const jobs = actives(userId).map(_job), own = counts(userId), stock = monuments.stockOf('real', userId);
  const items = [{ ..._item(PLANK), plank: true, owned: stock[PLANK.id] ?? 0, ...recipeOf(PLANK.id), pct: craftPct(userId, PLANK.id) }, ...CARTS.map(c => ({ ..._item(c), ...own[c.id], ...recipeOf(c.id), long: longOf(c.id) }))];
  return { type: TYPE, version: _version(), items, resources: villageItems(),
    slots: Slots.capacity(TYPE, _level(userId)), jobs, job: jobs[0] ?? null };   // `job` : pages ouvertes avant #297
}
/** Écrans des Diglings : carrioles possédées et règles des récoltes longues ; null = rien à montrer. Fermée : carrioles visibles, départs longs impossibles. */
function creaturesView(userId) {
  const own = counts(userId), on = open(userId), s = settings();
  if (!on && !CARTS.some(c => own[c.id].owned)) return null;
  return { open: on, built: _built(userId), buildType: TYPE, items: CARTS.map(c => ({ ..._item(c), ...own[c.id], long: longOf(c.id, s) })) };
}
/** Carriole attelée à ce Digling : { item } ; `item` nul = aucune ; null = pas d'emplacement (recette). */
function slotOf(creatureUuid) {
  const g = wornBy(creatureUuid);
  return g || require('./creatureExplore').isOrdinary(creatureUuid) ? { item: g?.item ?? null } : null;
}

function adminView() {
  const one = (sql, ...a) => conn().prepare(sql).get(...a).n, res = monuments.resources(), k = chestKeys.settings().recipes[PLANK.id];
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, plank: { enabled: k.enabled, minutes: k.minutes, bois: k.materials.bois }, plankDefault: chestKeys.DEFAULTS.recipes[PLANK.id],
    carts: CARTS.map(c => ({ id: c.id, name: c.names.fr })), materials: Object.fromEntries([...new Set(CARTS.flatMap(c => Object.keys(DEFAULTS.carts[c.id].materials)))].map(id => [id, res.get(id)?.names?.fr ?? id])),
    stats: { buildings: one("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?", TYPE), running: one('SELECT COUNT(*) n FROM sawmill_crafts WHERE collected_ms IS NULL'),
      planks: one('SELECT COALESCE(SUM(qty), 0) n FROM sawmill_crafts WHERE item = ? AND collected_ms IS NOT NULL', PLANK.id), oldPlanks: one("SELECT COUNT(*) n FROM chest_key_crafts WHERE scope = 'real' AND item = ? AND collected_ms IS NULL", PLANK.id),
      gear: one('SELECT COUNT(*) n FROM sawmill_gear'), worn: one('SELECT COUNT(*) n FROM sawmill_gear WHERE creature_uuid IS NOT NULL'),
      trips: one("SELECT COUNT(*) n FROM creature_explorations WHERE test = 0 AND json_extract(params, '$.cart') IS NOT NULL") } };
}

/** Admin : GET et PUT /api/admin/sawmill { carts?, plank? }. Joueur : actions dans villageRoutes.js et creatureRoutes.js. */
function register(app, { requireAdmin, actorOf }) {
  const wrap = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) {
      if (err instanceof VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[admin/sawmill]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/sawmill', requireAdmin, wrap(adminView));
  app.put('/api/admin/sawmill', requireAdmin, wrap(req => ({ ok: true, ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), view: adminView() })));
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue281-sawmill-public-2026-12-31',
    note: 'GO du propriétaire du 31/12/2026 (#281 : Scierie, planches déplacées, première carriole et récolte longue, livrées jouables dès les contrôles verts) + politique bêta #139 : ouvertes à tous les inscrits' },
];
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. L'Atelier perd la mention des planches, sauf texte réécrit au panel. */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn(), out = [];
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})`, artisanat: fresh ? village.keysOnlyText(actor) : 'inchangé' };
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_sawmill', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[scierie] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[scierie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, CARTS, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, offer, settings, updateSettings, recipeOf, start, collect, jobOf, hasten, counts, wornBy, equip, release, longOf, harness, villageItems, villageView, creaturesView, slotOf, adminView, register };
