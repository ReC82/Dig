'use strict';
/**
 * leather.js — Maroquinerie du village et sacoches des Diglings (#213, GO du propriétaire du 27/12/2026).
 *
 *   - BÂTIMENT `maroquinerie` (type « leather ») du catalogue du village #136 : placement, coût, maison obligatoire, atomicité et
 *     idempotence du village. Aucun bâtiment n'est exigé pour partir en expédition.
 *   - FABRICATION : une pièce à la fois, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et
 *     unique. Coût, durée et version FIGÉS au lancement (moteur commun `village.operate` / `village.pay`).
 *   - OBJET : une ligne de `leather_gear` = UNE sacoche réelle, permanente (aucune usure, saison sans effet). Elle est soit dans
 *     l'inventaire (`creature_uuid` nul), soit portée par UN Digling ; l'index unique interdit deux sacoches au même emplacement.
 *     Ni vente, ni échange, ni don : aucune fonction ne change son propriétaire.
 *   - EFFET : objets garantis en plus (`flat`) à chaque expédition publique ordinaire, calculés au DÉPART par creatureExplore.applyYield
 *     et figés dans `params.yield`. Jamais Niviko (expéditions d'événement) ni une créature de recette, jamais une ressource rare,
 *     jamais multiplié : retirer ou changer la sacoche après le départ n'a aucun effet sur la sortie en cours.
 *   - DRAPEAU `leather` (#131) : OFF = ni construction, ni fabrication, ni port, ni bonus sur les NOUVEAUX départs ; objets et pièces en
 *     cours conservés, retrait toujours possible. Privé/pilote = RÉEL pour les comptes listés (comme `alchemy`) ; public = tous.
 *   - AJOUTER une sacoche = une entrée dans ITEMS et dans DEFAULTS.recipes.
 */
const db        = require('./db');
const monuments = require('./monuments');
const previews  = require('./previews');
const origins   = require('./resourceOrigins');
const village   = require('./village');

const conn = () => db.getDb();
const { VillageError } = village;
const KEY = 'leather', TYPE = 'maroquinerie', KIND = 'leather', SLOT = 'sacoche';
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

const ITEMS = [
  { id: 'sacoche_recolte', slot: SLOT, icon: '👜', image: '/assets/creatures/resources/v1/sacoche_recolte-256.webp',
    names: N('Sacoche de récolte', 'Harvest satchel', 'Oogsttas', 'Zurrón de cosecha') },
];
const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
/**
 * Barème de départ (tools/balance/leather-213-sim.js), réglable au panel. `bonus` = objets garantis en plus par expédition ordinaire.
 * Décision du propriétaire du 28/12/2026 : 3 roseaux (2 avant). DEFAULTS_VERSION augmente à chaque changement de ce barème : un écran
 * resté ouvert sur l'ancien coût est refusé sans débit. Un barème enregistré au panel prime toujours.
 */
const DEFAULTS_VERSION = 1;
const DEFAULTS = {
  recipes: { sacoche_recolte: { enabled: true, minutes: 20, materials: { bois: 6, roseau: 3 }, bonus: { bois: 1 } } },
};
const LIMITS = { minutes: [1, 1440], material: [1, 1000], bonus: [0, 5] };

const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS leather_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS leather_crafts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_leather_crafts_active ON leather_crafts (user_id) WHERE collected_ms IS NULL;
    CREATE TRIGGER IF NOT EXISTS trg_leather_crafts_no_delete BEFORE DELETE ON leather_crafts
      BEGIN SELECT RAISE(ABORT, 'Fabrications conservées (#213)'); END;
    CREATE TABLE IF NOT EXISTS leather_gear (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL,
      item          TEXT    NOT NULL,
      slot          TEXT    NOT NULL,
      craft_id      INTEGER NOT NULL UNIQUE,
      creature_uuid TEXT,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_leather_gear_worn ON leather_gear (creature_uuid, slot) WHERE creature_uuid IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_leather_gear_user ON leather_gear (user_id, item);
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_no_delete BEFORE DELETE ON leather_gear
      BEGIN SELECT RAISE(ABORT, 'Équipements conservés (#213)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_identity BEFORE UPDATE OF user_id, item, slot, craft_id ON leather_gear
      BEGIN SELECT RAISE(ABORT, 'Un équipement ne change ni de propriétaire ni de nature (#213)'); END;
    CREATE TABLE IF NOT EXISTS leather_gear_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      gear_id       INTEGER NOT NULL,
      user_id       INTEGER NOT NULL,
      kind          TEXT    NOT NULL CHECK (kind IN ('craft', 'equip', 'unequip', 'release')),
      creature_uuid TEXT,
      ref           TEXT    NOT NULL,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_log_no_update BEFORE UPDATE ON leather_gear_log
      BEGIN SELECT RAISE(ABORT, 'leather_gear_log est en ajout seul (#213)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_log_no_delete BEFORE DELETE ON leather_gear_log
      BEGIN SELECT RAISE(ABORT, 'leather_gear_log est en ajout seul (#213)'); END;
  `);
  // Constructible seulement si le drapeau est ouvert à ce compte (sinon « bientôt »). uid 0 = joueur ordinaire (vue du panel).
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  origins.register(KEY, 'crafting', () => ITEMS.map(i => i.id));   // #226 : sacoches visibles dans l'inventaire (lecture seule)
  origins.registerOwned(KEY, uid => { const c = counts(uid); return ITEMS.map(i => ({ item: i.id, qty: c[i.id].owned, worn: c[i.id].owned - c[i.id].free, names: i.names, image: i.image, icon: i.icon, rarity: null })); });
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Ouvert à ce compte : drapeau ET village réel (aucune sacoche de recette). */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real'; } catch (_) { return false; }
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM leather_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const recipes = Object.fromEntries(ITEMS.map(({ id }) => [id, structuredClone({ ...DEFAULTS.recipes[id], ...(d.recipes?.[id] ?? {}) })]));
  return { recipes, version: r?.version ?? DEFAULTS_VERSION, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

/** Quantités, durée, bonus et ouverture ; ingrédients et nature du bonus fixés dans le code (jamais une ressource rare au panel). */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), recipes = structuredClone(before.recipes);
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const it = BY_ID.get(id);
    if (!it) throw new VillageError(400, `Recette inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = recipes[id], label = it.names.fr;
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    for (const [grp, lim] of [['materials', LIMITS.material], ['bonus', LIMITS.bonus]]) for (const [m, q] of Object.entries(x?.[grp] ?? {})) {
      if (!Object.hasOwn(cur[grp], m)) throw new VillageError(400, `${label} : objet inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe');
      cur[grp][m] = int(q, lim, `${label} : ${m}`);
    }
  }
  const changes = {};
  for (const { id } of ITEMS) if (JSON.stringify(recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: recipes[id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO leather_settings (id, data, version, updated_by) VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify({ recipes }), before.version + 1, actor);
      _audit('leather_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

const _hasBonus = x => Object.values(x.bonus).some(q => q > 0);
/** Une sacoche ne se paie que si son effet existe vraiment : bonus non nul et expéditions ordinaires de récolte ouvertes. */
const _available = x => x.enabled && _hasBonus(x) && require('./creatureExplore').harvestOpen();
const active = userId => conn().prepare('SELECT * FROM leather_crafts WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ta Maroquinerie.', 'leather_required');
    return fn(ctx, active(userId));
  });
}

/** Lance une sacoche. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const it = BY_ID.get(String(body.item ?? ''));
  return _op(userId, 'leather_start', body, opts, ({ scope, stockKey, req, now }, cur) => {
    if (!it) throw new VillageError(400, 'Recette inconnue.', 'bad_item');
    const s = settings(), x = s.recipes[it.id];
    if (cur) throw new VillageError(409, 'L\'atelier est déjà occupé.', 'leather_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!_available(x)) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const cost = { coins: 0, gems: 0, fragments: 0, materials: x.materials };
    const paid = village.pay(scope, userId, stockKey, cost, req);
    const readyMs = now + x.minutes * 60_000;
    const id = Number(conn().prepare('INSERT INTO leather_crafts (user_id, item, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, it.id, JSON.stringify(x.materials), s.version, now, readyMs).lastInsertRowid);
    return { payload: { craftId: id, item: it.id, readyMs, version: s.version }, cost, result: { craftId: id, item: it.id, readyMs }, paid };
  });
}

/** Range la sacoche terminée dans l'inventaire : une seule fois, même depuis deux appareils (transition conditionnelle + `craft_id` unique). */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'leather_collect', body, opts, ({ now, req }, cur) => {
    if (!cur) throw new VillageError(409, 'Rien à récupérer.', 'leather_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'Pas encore terminé.', 'leather_wait', { readyInMs: cur.ready_ms - now });
    if (conn().prepare('UPDATE leather_crafts SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw new VillageError(409, 'Rien à récupérer.', 'leather_empty');
    const gearId = Number(conn().prepare('INSERT INTO leather_gear (user_id, item, slot, craft_id) VALUES (?, ?, ?, ?)').run(userId, cur.item, BY_ID.get(cur.item)?.slot ?? SLOT, cur.id).lastInsertRowid);
    _log(gearId, userId, 'craft', null, req);
    return { payload: { craftId: cur.id, item: cur.item, gearId }, result: { item: cur.item, qty: 1, owned: counts(userId)[cur.item].owned } };
  });
}

// ── Port par un Digling ──────────────────────────────────────────────────────────

function _log(gearId, userId, kind, creatureUuid, ref) {
  conn().prepare('INSERT INTO leather_gear_log (gear_id, user_id, kind, creature_uuid, ref) VALUES (?, ?, ?, ?, ?)').run(gearId, userId, kind, creatureUuid, ref);
}
/** { item: { owned, free } } : possédées, et rangées dans l'inventaire. */
function counts(userId) {
  const rows = new Map(conn().prepare('SELECT item, COUNT(*) owned, SUM(creature_uuid IS NULL) free FROM leather_gear WHERE user_id = ? GROUP BY item').all(userId).map(r => [r.item, r]));
  return Object.fromEntries(ITEMS.map(i => [i.id, { owned: rows.get(i.id)?.owned ?? 0, free: rows.get(i.id)?.free ?? 0 }]));
}
const _worn = uuid => conn().prepare('SELECT * FROM leather_gear WHERE creature_uuid = ? AND slot = ?').get(uuid, SLOT) ?? null;

/**
 * Met (`item`) ou retire (`item: null`) la sacoche d'un Digling, hors expédition. Le serveur choisit une sacoche RANGÉE du joueur : une
 * sacoche portée par un autre Digling n'est jamais prise. Idempotent par clé de requête ; deux appareils ne peuvent pas la dédoubler.
 */
function equip(userId, body = {}) {
  const explore = require('./creatureExplore');
  const { ExploreError } = explore;
  const off = body.item === null, it = off ? null : BY_ID.get(String(body.item ?? ''));
  if (!off && !it) throw new ExploreError(400, 'Équipement inconnu.', 'bad_item');
  return explore.creatureOp(userId, 'gear', body, ({ row, nowMs, req }) => {
    if (explore.isAway(row.uuid, nowMs)) throw new ExploreError(409, 'Attends son retour d\'expédition.', 'gear_away');
    const cur = _worn(row.uuid);
    if (off) {
      if (!cur) throw new ExploreError(409, 'Aucune sacoche à retirer.', 'gear_none');
    } else {
      if (!open(userId)) throw new ExploreError(404, 'Fonctionnalité indisponible.', 'preview_off');
      if (!explore.isOrdinary(row)) throw new ExploreError(409, 'Ce Digling ne peut pas porter de sacoche.', 'gear_unfit');
      if (cur?.item === it.id) throw new ExploreError(409, 'Il porte déjà cette sacoche.', 'gear_same');
    }
    if (cur) {
      conn().prepare('UPDATE leather_gear SET creature_uuid = NULL WHERE id = ?').run(cur.id);
      _log(cur.id, userId, 'unequip', row.uuid, req);
    }
    if (it) {
      const g = conn().prepare('SELECT id FROM leather_gear WHERE user_id = ? AND item = ? AND creature_uuid IS NULL ORDER BY id LIMIT 1').get(userId, it.id);
      if (!g) throw new ExploreError(409, 'Aucune sacoche rangée : retire-la d\'abord à un autre Digling.', 'gear_none');
      conn().prepare('UPDATE leather_gear SET creature_uuid = ? WHERE id = ? AND creature_uuid IS NULL').run(row.uuid, g.id);
      _log(g.id, userId, 'equip', row.uuid, req);
    }
    return { payload: { item: it?.id ?? null }, result: { item: it?.id ?? null, removed: cur?.item ?? null } };
  });
}

/** Créature retirée du jeu : sa sacoche revient à l'inventaire. À appeler dans la transaction du retrait. */
function release(creatureUuid, ref = 'retired') {
  const g = _worn(creatureUuid);
  if (!g) return 0;
  conn().prepare('UPDATE leather_gear SET creature_uuid = NULL WHERE id = ?').run(g.id);
  _log(g.id, g.user_id, 'release', creatureUuid, ref);
  return 1;
}

/** Sources de rendement d'un départ ordinaire (contrat de creatureExplore.applyYield) : [] sans sacoche, ou drapeau fermé. */
function yieldFor(row) {
  if (!open(row.owner_id)) return [];
  const g = _worn(row.uuid);
  return g ? sourceOf(g.item, g.id) : [];
}
/** Effet d'une sacoche, seule fabrique : vraie sacoche portée et essai rapide (#219). */
function sourceOf(item, gearId) {
  const bonus = settings().recipes[item]?.bonus, flat = bonus && Object.fromEntries(Object.entries(bonus).filter(([, q]) => q > 0));
  return flat && Object.keys(flat).length ? [{ id: item, pct: 0, flat, gear: gearId }] : [];
}

// ── Vues joueur ─────────────────────────────────────────────────────────────────

/** Où trouver les ingrédients naturels des recettes : lieux ouverts à CE joueur et régimes qui les rapportent (barème réel des expéditions). */
function _sources(userId, s) {
  const explore = require('./creatureExplore'), ids = new Set(ITEMS.flatMap(i => Object.keys(s.recipes[i.id].materials)));
  return Object.fromEntries([...ids].map(id => [id, explore.sourcesOf(id, userId)]).filter(([, l]) => l.length));
}

/** Bloc `leather` de la vue du village ; null = drapeau fermé pour ce compte. */
function villageView(userId) {
  if (!open(userId)) return null;
  const s = settings(), own = counts(userId), j = active(userId);
  return { version: s.version, buildType: TYPE,
    items: ITEMS.map(it => ({ ...it, ...s.recipes[it.id], enabled: _available(s.recipes[it.id]), ...own[it.id] })),
    sources: _sources(userId, s),
    job: j ? { id: j.id, item: j.item, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

/** Bloc commun des fiches de Diglings : modèles de sacoches et exemplaires rangés ; null = rien à montrer. */
function creaturesView(userId) {
  const own = counts(userId), on = open(userId), s = settings();
  if (!on && !ITEMS.some(i => own[i.id].owned)) return null;
  const built = !!conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ? LIMIT 1").get(userId, TYPE);
  return { open: on, built, buildType: TYPE, items: ITEMS.map(it => ({ ...it, bonus: s.recipes[it.id].bonus, ...own[it.id] })) };
}
/** Emplacement « Sacoche » d'un Digling : { item } porté ou null ; `null` tout court = pas d'emplacement (Niviko, recette). */
function slotOf(creatureUuid) {
  const g = _worn(creatureUuid);
  if (!g && !require('./creatureExplore').isOrdinary(creatureUuid)) return null;
  return { item: g?.item ?? null };
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView() {
  const c = conn(), one = (sql, ...a) => c.prepare(sql).get(...a).n;
  const name = id => { try { return db.getUserById(id)?.username ?? `#${id}`; } catch (_) { return `#${id}`; } };
  const res = monuments.resources();
  return {
    feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, items: ITEMS,
    materials: Object.fromEntries([...new Set(ITEMS.flatMap(i => Object.keys(DEFAULTS.recipes[i.id].materials)))].map(id => [id, res.get(id)?.names?.fr ?? id])),
    stats: {
      buildings: one("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?", TYPE),
      running: one('SELECT COUNT(*) n FROM leather_crafts WHERE collected_ms IS NULL'),
      gear: one('SELECT COUNT(*) n FROM leather_gear'), worn: one('SELECT COUNT(*) n FROM leather_gear WHERE creature_uuid IS NOT NULL'),
      trips: one("SELECT COUNT(*) n FROM creature_explorations WHERE test = 0 AND params LIKE '%\"gear\":%'"),
    },
    recent: c.prepare('SELECT l.*, g.item FROM leather_gear_log l JOIN leather_gear g ON g.id = l.gear_id ORDER BY l.id DESC LIMIT 30').all()
      .map(r => ({ id: r.id, at: r.created_at, username: name(r.user_id), gearId: r.gear_id, item: r.item, kind: r.kind })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue213-leather-beta-public-2026-12-28',
    note: 'GO du propriétaire du 27/12/2026 (#213 : développement et livraison BÊTA réelle dès les contrôles verts) + politique bêta #139 : Maroquinerie et sacoches ouvertes à tous les inscrits' },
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
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_leather', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[maroquinerie] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[maroquinerie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, SLOT, ITEMS, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings,
  start, collect, counts, equip, release, yieldFor, sourceOf, villageView, creaturesView, slotOf, adminView };
