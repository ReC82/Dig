'use strict';
/**
 * leather.js — Maroquinerie du village et sacoches des Diglings (#213, GO du propriétaire du 27/12/2026).
 *
 *   - BÂTIMENT `maroquinerie` (type « leather ») du catalogue du village #136 : placement, coût, maison obligatoire, atomicité et
 *     idempotence du village. Aucun bâtiment n'est exigé pour partir en expédition.
 *   - FABRICATION : une pièce à la fois, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et
 *     unique. Coût, durée et version FIGÉS au lancement (moteur commun `village.operate` / `village.pay`).
 *   - NIVEAUX (#256) : le niveau du bâtiment (table commune `village_levels`, effet `tier`) ouvre les modèles ; contrôlé au lancement, jamais à la récupération.
 *   - OBJET : une ligne de `leather_gear` = UNE sacoche réelle, permanente (aucune usure, saison sans effet). Elle est soit dans
 *     l'inventaire (`creature_uuid` nul), soit portée par UN Digling, à l'emplacement 1 (`sacoche`) ou 2 (`sacoche_2`, #256). Deux index uniques : une
 *     sacoche par emplacement, jamais deux du même modèle. Ni vente, ni échange, ni don : aucune fonction ne change son propriétaire.
 *   - EFFET : chaque modèle vise des ressources (`items`, fixées dans le code). Le butin est d'abord tiré SANS les sacoches ; `resolve` ajoute ensuite `qty` à UNE
 *     ressource visée réellement obtenue. Rien d'obtenu = rien ajouté ; deux sacoches n'améliorent jamais la même ressource (la meilleure compte).
 *     Expéditions ordinaires seulement ; jamais une ressource rare. Résultat figé dans `params.yield` : changer de sacoche après le départ n'y fait rien.
 *   - CHARGE (#256) : `load` % de durée en plus par sacoche portée, total plafonné (`maxLoad`), passé à la formule unique diglingStats.tripMs.
 *   - DRAPEAU `leather` (#131) : OFF = ni construction, ni fabrication, ni port, ni bonus sur les NOUVEAUX départs ; objets et pièces en
 *     cours conservés, retrait toujours possible. Privé/pilote = RÉEL pour les comptes listés (comme `alchemy`) ; public = tous.
 *   - AJOUTER une sacoche = une entrée dans ITEMS et dans DEFAULTS.recipes, et son image (tools/creatures/generate-satchel.js).
 */
const db        = require('./db');
const monuments = require('./monuments');
const previews  = require('./previews');
const origins   = require('./resourceOrigins');
const village   = require('./village');

const conn = () => db.getDb();
const { VillageError } = village;
const KEY = 'leather', TYPE = 'maroquinerie', KIND = 'leather', SLOTS = ['sacoche', 'sacoche_2'], SLOT = SLOTS[0];
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });

/** Familles visées. Jamais croc, corne, graine rare ni ressource d'un monde exclusif. */
const PLANTS = ['baies', 'herbes', 'roseau', 'saxifrage', 'algues', 'champignon', 'pomme', 'racine_doree', 'airelle'], INSECTS = ['insectes', 'luciole'], HUNT = ['cuir', 'viande'];
const STONES = ['pierre', 'gres', 'argile', 'granite'], SEEDS = ['graine_ble', 'graine_roncier', 'graine_roseau', 'graine_saxifrage', 'graine_champignon', 'graine_pommier', 'graine_cendrelle', 'graine_radis_ambre', 'graine_perle_marais'];
const T = {
  wood: N('bois', 'wood', 'hout', 'madera', 'legno'), insect: N('insecte trouvé', 'insect found', 'gevonden insect', 'insecto encontrado', 'insetto trovato'),
  plant: N('plante trouvée', 'plant found', 'gevonden plant', 'planta encontrada', 'pianta trovata'), hunt: N('cuir ou viande', 'leather or meat', 'leer of vlees', 'cuero o carne', 'cuoio o carne'),
  fish: N('poisson', 'fish', 'vis', 'pescado', 'pesce'), silk: N('soie', 'silk', 'zijde', 'seda', 'seta'),
  stone: N('matériau de construction', 'building material', 'bouwmateriaal', 'material de construcción', 'materiale da costruzione'),
  find: N('trouvaille (hors chasse et graines)', 'find (not hunting or seeds)', 'vondst (geen jacht of zaden)', 'hallazgo (sin caza ni semillas)', 'ritrovamento (no caccia o semi)'),
  seed: N('% : une 2ᵉ graine identique', '%: a second identical seed', '%: een tweede zelfde zaadje', '%: una segunda semilla igual', '%: un secondo seme uguale'),
};
const IMG = id => `/assets/creatures/resources/v1/${id}-256.webp`;
const I = (id, size, target, items, names) => ({ id, slot: SLOT, icon: '👜', image: IMG(id), size, target, items, names });
const ITEMS = [
  I('sacoche_recolte', 'small', 'wood', ['bois'], N('Sacoche de récolte', 'Harvest satchel', 'Oogsttas', 'Zurrón de cosecha', 'Borsa da raccolta')),
  I('filet_insectes', 'small', 'insect', INSECTS, N('Filet d\'insectes', 'Insect net', 'Insectennet', 'Red de insectos', 'Retino per insetti')),
  I('sacoche_cueilleur', 'small', 'plant', PLANTS, N('Sacoche du cueilleur', 'Forager\'s satchel', 'Plukkerstas', 'Zurrón de recolector', 'Borsa del raccoglitore')),
  I('sacoche_peche', 'small', 'fish', ['poisson'], N('Sacoche de pêche', 'Fishing satchel', 'Vistas', 'Zurrón de pesca', 'Borsa da pesca')),
  I('poche_graines', 'small', 'seed', SEEDS, N('Poche à graines', 'Seed pouch', 'Zaadbuidel', 'Bolsa de semillas', 'Sacchetto di semi')),
  I('sacoche_tisserand', 'small', 'silk', ['soie'], N('Sacoche de tisserand', 'Weaver\'s satchel', 'Weverstas', 'Zurrón de tejedor', 'Borsa del tessitore')),
  I('sac_trappeur', 'small', 'hunt', HUNT, N('Sac de trappeur', 'Trapper\'s bag', 'Trapperstas', 'Bolsa de trampero', 'Sacca del cacciatore')),
  I('sacoche_carrier', 'small', 'stone', STONES, N('Sacoche de carrier', 'Quarry satchel', 'Steenhouwerstas', 'Zurrón de cantero', 'Borsa del cavatore')),
  I('grande_besace', 'large', 'wood', ['bois'], N('Grande besace à bois', 'Large wood pack', 'Grote houttas', 'Gran morral de leña', 'Grande bisaccia da legna')),
  I('grand_recolte', 'large', 'find', [...PLANTS, ...INSECTS, 'soie', 'poisson', 'plume'], N('Grand sac de récolte', 'Large harvest pack', 'Grote oogstzak', 'Gran saco de cosecha', 'Grande sacco da raccolta')),
  I('grand_trappeur', 'large', 'hunt', HUNT, N('Grand sac de trappeur', 'Large trapper\'s pack', 'Grote trapperszak', 'Gran saco de trampero', 'Grande sacco del cacciatore')),
  I('grand_carrier', 'large', 'stone', STONES, N('Grand sac de carrier', 'Large quarry pack', 'Grote steenzak', 'Gran saco de cantero', 'Grande sacco del cavatore')),
];
const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
/**
 * Barème de départ (tools/balance/bags-256-sim.js), réglable au panel. `qty` = unités en plus de la ressource visée, avec `chance` % (100 = toujours) ;
 * `load` = % de durée en plus ; `tier` = palier de l'atelier. Recette de la première sacoche : décision du propriétaire du 28/12/2026 (3 roseaux).
 * DEFAULTS_VERSION augmente quand une recette existante change : un écran resté ouvert sur l'ancien coût est refusé sans débit.
 */
const DEFAULTS_VERSION = 1;
const _r = (tier, minutes, qty, load, materials, chance = 100) => ({ enabled: true, minutes, materials, qty, chance, load, tier });
const DEFAULTS = {
  maxLoad: 12,
  recipes: {
    sacoche_recolte:   _r(1, 20, 1, 2, { bois: 6, roseau: 3 }),
    filet_insectes:    _r(1, 20, 1, 3, { bois: 5, roseau: 4 }),
    sacoche_cueilleur: _r(1, 20, 1, 3, { bois: 6, roseau: 4 }),
    sacoche_peche:     _r(1, 20, 1, 3, { bois: 5, roseau: 5 }),
    poche_graines:     _r(2, 30, 1, 3, { bois: 5, roseau: 3, soie: 1 }, 25),
    sacoche_tisserand: _r(2, 30, 1, 3, { bois: 4, roseau: 3, soie: 2 }),
    sac_trappeur:      _r(2, 30, 1, 4, { bois: 6, roseau: 2, cuir: 2 }),
    sacoche_carrier:   _r(2, 30, 1, 4, { bois: 6, pierre: 15, cuir: 2 }),
    grande_besace:     _r(3, 45, 2, 6, { bois: 14, roseau: 5, cuir: 2 }),
    grand_recolte:     _r(3, 45, 2, 6, { bois: 8, roseau: 5, cuir: 3, planche_bois: 4 }),
    grand_trappeur:    _r(3, 45, 2, 6, { bois: 8, cuir: 4, soie: 2 }),
    grand_carrier:     _r(3, 45, 2, 6, { pierre: 30, cuir: 3, lingot_fer: 2 }),
  },
};
const LIMITS = { minutes: [1, 1440], material: [1, 1000], qty: [0, 5], chance: [0, 100], load: [0, 10], tier: [1, 3], maxLoad: [0, 12] };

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
    CREATE UNIQUE INDEX IF NOT EXISTS idx_leather_gear_model ON leather_gear (creature_uuid, item) WHERE creature_uuid IS NOT NULL;
    CREATE TRIGGER IF NOT EXISTS trg_leather_gear_slot BEFORE UPDATE OF slot ON leather_gear WHEN NEW.slot NOT IN ('sacoche', 'sacoche_2')
      BEGIN SELECT RAISE(ABORT, 'Emplacement inconnu (#256)'); END;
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
  // #256 : l'emplacement change quand on met une sacoche en 2 ; même nom de garde-fou, pour qu'un retour à l'ancien code ne le recrée pas
  const old = conn().prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'trg_leather_gear_identity'").get();
  if (!old || /\bslot\b/.test(old.sql)) db.runTransaction(() => conn().exec(`
    DROP TRIGGER IF EXISTS trg_leather_gear_identity;
    CREATE TRIGGER trg_leather_gear_identity BEFORE UPDATE OF user_id, item, craft_id ON leather_gear
      BEGIN SELECT RAISE(ABORT, 'Un équipement ne change ni de propriétaire ni de nature (#213)'); END;`));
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
  return { recipes, maxLoad: d.maxLoad ?? DEFAULTS.maxLoad, version: r?.version ?? DEFAULTS_VERSION, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

/** Quantités, durée, effet, charge, palier et ouverture ; ingrédients et ressources visées fixés dans le code (jamais une ressource rare au panel). `dryRun` : aperçu sans écrire. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), recipes = structuredClone(before.recipes);
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  const maxLoad = input.maxLoad === undefined ? before.maxLoad : int(input.maxLoad, LIMITS.maxLoad, 'Charge totale');
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const it = BY_ID.get(id);
    if (!it) throw new VillageError(400, `Recette inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = recipes[id], label = it.names.fr;
    if (x?.bonus !== undefined) throw new VillageError(400, 'Écran d\'une ancienne version : recharge le panel.', 'bad_recipe');
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    for (const k of ['minutes', 'qty', 'chance', 'load', 'tier']) if (x?.[k] !== undefined) cur[k] = int(x[k], LIMITS[k], `${label} : ${k}`);
    if (it.target === 'seed' && cur.qty > 1) throw new VillageError(400, `${label} : une graine de plus au maximum.`, 'bad_setting');
    for (const [m, q] of Object.entries(x?.materials ?? {})) {
      if (!Object.hasOwn(cur.materials, m)) throw new VillageError(400, `${label} : objet inconnu « ${String(m).slice(0, 40)} ».`, 'bad_recipe');
      cur.materials[m] = int(q, LIMITS.material, `${label} : ${m}`);
    }
  }
  const changes = {};
  for (const { id } of ITEMS) if (JSON.stringify(recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: recipes[id] };
  if (maxLoad !== before.maxLoad) changes.maxLoad = { from: before.maxLoad, to: maxLoad };
  if (input.dryRun === true) return { changed: false, dryRun: true, changes, preview: _preview({ recipes, maxLoad }) };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO leather_settings (id, data, version, updated_by) VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify({ recipes, maxLoad }), before.version + 1, actor);
      _audit('leather_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

/** Une sacoche ne se paie que si son effet existe vraiment : quantité et chance non nulles, et ressource visée rapportée par les expéditions ordinaires ouvertes. */
const _hasEffect = x => x.qty > 0 && x.chance > 0;
const _available = (it, x) => x.enabled && _hasEffect(x) && require('./creatureExplore').harvests(it.items);
/** Premier niveau de l'atelier qui ouvre ce palier ; null si aucun. */
const _needLevel = (x, rows) => (x.tier <= 1 ? 1 : rows.find(r => Number(r.effects?.tier) >= x.tier)?.level ?? null);
const _locked = (x, level, rows) => { const n = _needLevel(x, rows); return n == null || level < n; };
const active = userId => conn().prepare('SELECT * FROM leather_crafts WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ta Maroquinerie.', 'leather_required');
    return fn({ ...ctx, level: ctx.state.buildings.find(b => b.kind === KIND).level ?? 1 }, active(userId));
  });
}

/** Lance une sacoche. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const it = BY_ID.get(String(body.item ?? ''));
  return _op(userId, 'leather_start', body, opts, ({ scope, stockKey, req, now, level }, cur) => {
    if (!it) throw new VillageError(400, 'Recette inconnue.', 'bad_item');
    const s = settings(), x = s.recipes[it.id];
    if (cur) throw new VillageError(409, 'L\'atelier est déjà occupé.', 'leather_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!_available(it, x)) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const rows = village.levels(TYPE);
    if (_locked(x, level, rows)) throw new VillageError(409, 'Ce modèle demande une Maroquinerie de niveau supérieur.', 'leather_locked', { needLevel: _needLevel(x, rows) });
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
    const gearId = Number(conn().prepare('INSERT INTO leather_gear (user_id, item, slot, craft_id) VALUES (?, ?, ?, ?)').run(userId, cur.item, SLOT, cur.id).lastInsertRowid);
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
/** Sacoches portées, dans l'ordre des emplacements. */
const _worn = uuid => conn().prepare('SELECT * FROM leather_gear WHERE creature_uuid = ? ORDER BY slot').all(uuid);
const _off = (g, ref, kind) => { conn().prepare('UPDATE leather_gear SET creature_uuid = NULL, slot = ? WHERE id = ?').run(SLOT, g.id); _log(g.id, g.user_id, kind, g.creature_uuid, ref); };

/**
 * Met (`item`) ou retire (`item: null`) une sacoche d'un Digling, hors expédition. `slot` (1 ou 2) : emplacement voulu, occupé = échange ; sans lui, le premier
 * libre (mise) ou le premier porté (retrait). Le serveur choisit une sacoche RANGÉE du joueur : celle d'un autre Digling n'est jamais prise. Tout dans une
 * transaction, idempotent par clé de requête ; deux appareils ne peuvent ni la dédoubler, ni en mettre une troisième.
 */
function equip(userId, body = {}) {
  const explore = require('./creatureExplore');
  const { ExploreError } = explore;
  const off = body.item === null, it = off ? null : BY_ID.get(String(body.item ?? ''));
  if (!off && !it) throw new ExploreError(400, 'Équipement inconnu.', 'bad_item');
  if (body.slot !== undefined && body.slot !== 1 && body.slot !== 2) throw new ExploreError(400, 'Emplacement inconnu.', 'bad_slot');
  return explore.creatureOp(userId, 'gear', body, ({ row, nowMs, req }) => {
    if (explore.isAway(row.uuid, nowMs)) throw new ExploreError(409, 'Attends son retour d\'expédition.', 'gear_away');
    const worn = _worn(row.uuid), at = body.slot ? SLOTS[body.slot - 1] : off ? worn[0]?.slot : SLOTS.find(k => !worn.some(g => g.slot === k));
    const cur = worn.find(g => g.slot === at) ?? null;
    if (off) {
      if (!cur) throw new ExploreError(409, 'Aucune sacoche à retirer.', 'gear_none');
    } else {
      if (!open(userId)) throw new ExploreError(404, 'Fonctionnalité indisponible.', 'preview_off');
      if (!explore.isOrdinary(row)) throw new ExploreError(409, 'Ce Digling ne peut pas porter de sacoche.', 'gear_unfit');
      if (worn.some(g => g.item === it.id)) throw new ExploreError(409, 'Il porte déjà cette sacoche.', 'gear_same');
      if (!at) throw new ExploreError(409, 'Ses deux emplacements sont pris.', 'gear_full');
    }
    const g = it && conn().prepare('SELECT id FROM leather_gear WHERE user_id = ? AND item = ? AND creature_uuid IS NULL ORDER BY id LIMIT 1').get(userId, it.id);
    if (it && !g) throw new ExploreError(409, 'Aucune sacoche rangée : retire-la d\'abord à un autre Digling.', 'gear_none');
    if (cur) _off(cur, req, 'unequip');
    if (g) {
      if (conn().prepare('UPDATE leather_gear SET creature_uuid = ?, slot = ? WHERE id = ? AND creature_uuid IS NULL').run(row.uuid, at, g.id).changes !== 1) throw new ExploreError(409, 'Aucune sacoche rangée.', 'gear_none');
      _log(g.id, userId, 'equip', row.uuid, req);
    }
    const slot = SLOTS.indexOf(at) + 1;
    return { payload: { item: it?.id ?? null, slot }, result: { item: it?.id ?? null, slot, removed: cur?.item ?? null } };
  });
}

/** Créature retirée du jeu : ses sacoches reviennent à l'inventaire. À appeler dans la transaction du retrait. */
function release(creatureUuid, ref = 'retired') {
  const list = _worn(creatureUuid);
  for (const g of list) _off(g, ref, 'release');
  return list.length;
}

/** Sources de rendement d'un départ ordinaire : [] sans sacoche, ou drapeau fermé. Potentiel seulement : `resolve` décide après le tirage. */
function yieldFor(row) {
  if (!open(row.owner_id)) return [];
  const worn = _worn(row.uuid); if (!worn.length) return [];
  const s = settings();
  return worn.flatMap(g => sourceOf(g.item, g.id, s));
}
/** Effet d'une sacoche, seule fabrique : vraie sacoche portée et essais rapides (#219, #256). Sans effet réglé au panel : ni bonus, ni charge. */
function sourceOf(item, gearId, s = settings()) {
  const it = BY_ID.get(item), x = s.recipes[item];
  return it && _hasEffect(x) ? [{ id: item, pct: 0, gear: gearId, items: it.items, qty: x.qty, ...(x.chance < 100 ? { chance: x.chance } : {}), load: x.load }] : [];
}
/** Charge totale (%) de ces sources, plafonnée. */
const loadOf = (sources, s = null) => { const n = sources.reduce((a, x) => a + (x.load ?? 0), 0); return n ? Math.min((s ?? settings()).maxLoad, n) : 0; };

/**
 * Bonus réels, une fois le butin tiré SANS les sacoches. Les plus grandes d'abord ; chacune choisit UNE ressource visée réellement présente et pas déjà
 * améliorée par l'autre, de préférence une que l'autre ne vise pas (sinon au hasard). Une `chance` < 100 (graines) est un jet sur une graine déjà obtenue : la
 * chance de découverte ne change pas. N'écrit rien ; les autres sources (niveau) passent telles quelles.
 */
function resolve(sources, loot, rand) {
  const bags = sources.filter(x => x.gear !== undefined && x.items).sort((a, b) => b.qty - a.qty), taken = new Set(), flat = new Map();
  bags.forEach((b, i) => {
    const hit = b.items.filter(id => loot[id] > 0 && !taken.has(id)), spare = hit.filter(id => !bags.slice(i + 1).some(o => o.items.includes(id))), list = spare.length ? spare : hit;
    if (!list.length) return;
    const item = list.length > 1 ? list[rand(list.length)] : list[0];
    if (b.chance !== undefined && rand(100) >= b.chance) return;
    taken.add(item); flat.set(b, { [item]: b.qty });
  });
  return sources.map(x => (flat.has(x) ? { ...x, flat: flat.get(x) } : x));
}

// ── Vues joueur ─────────────────────────────────────────────────────────────────

/** Où trouver les ingrédients naturels des recettes : lieux ouverts à CE joueur et régimes qui les rapportent (barème réel des expéditions). */
function _sources(userId, s) {
  const explore = require('./creatureExplore'), ids = new Set(ITEMS.flatMap(i => Object.keys(s.recipes[i.id].materials)));
  return Object.fromEntries([...ids].map(id => [id, explore.sourcesOf(id, userId)]).filter(([, l]) => l.length));
}

/** « +1 insecte trouvé », « 25 % : une 2ᵉ graine identique » : effet d'un modèle, dans chaque langue. */
const _effect = (it, x) => Object.fromEntries(Object.entries(T[it.target]).map(([l, t]) => [l, it.target === 'seed' ? `${x.chance}${l === 'en' || l === 'nl' ? '' : '\u00a0'}${t}` : `+${x.qty}\u00a0${t}`]));
/** Fiche publique d'un modèle ; `bonus` = quantité garantie à chaque sortie (bois), lue aussi par un onglet resté ouvert. */
const _itemView = (it, x) => ({ id: it.id, icon: it.icon, image: it.image, names: it.names, size: it.size, target: it.target, items: it.items, qty: x.qty, chance: x.chance, load: x.load, effect: _effect(it, x), bonus: it.target === 'wood' ? { bois: x.qty } : {} });

/** Bloc `leather` de la vue du village ; null = drapeau fermé pour ce compte. `level` : niveau acquis de l'atelier (0 = pas construit). */
function villageView(userId, buildings = []) {
  if (!open(userId)) return null;
  const s = settings(), own = counts(userId), j = active(userId), rows = village.levels(TYPE), level = buildings.find(b => b.kind === KIND)?.level ?? 0;
  return { version: s.version, buildType: TYPE, maxLoad: s.maxLoad,
    items: ITEMS.map(it => { const x = s.recipes[it.id]; return { ..._itemView(it, x), materials: x.materials, minutes: x.minutes, tier: x.tier, locked: level > 0 && _locked(x, level, rows), needLevel: _needLevel(x, rows), enabled: _available(it, x), ...own[it.id] }; }),
    sources: _sources(userId, s),
    job: j ? { id: j.id, item: j.item, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

/** Bloc commun des fiches de Diglings : modèles de sacoches et exemplaires rangés ; null = rien à montrer. */
function creaturesView(userId) {
  const own = counts(userId), on = open(userId), s = settings();
  if (!on && !ITEMS.some(i => own[i.id].owned)) return null;
  const built = !!conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ? LIMIT 1").get(userId, TYPE);
  return { open: on, built, buildType: TYPE, maxLoad: s.maxLoad, items: ITEMS.map(it => ({ ..._itemView(it, s.recipes[it.id]), ...own[it.id] })) };
}
/** Emplacements d'un Digling : `slots` = les deux, vides ou portés ; `item` = le premier (onglet resté ouvert) ; `null` tout court = pas d'emplacement (recette). */
function slotOf(creatureUuid) {
  const worn = _worn(creatureUuid);
  if (!worn.length && !require('./creatureExplore').isOrdinary(creatureUuid)) return null;
  const slots = SLOTS.map(k => worn.find(g => g.slot === k)?.item ?? null);
  return { item: slots[0], slots };
}

/** Durées de 30 min avec ces réglages, vitesse 0 : chaque modèle seul, et le total plafonné. */
function _preview(s) {
  const ms = load => require('./diglingStats').tripMs(require('./creatureExplore').settings().normal.durationMinutes * 60_000, 0, load);
  return { base: ms(0), max: ms(s.maxLoad), items: Object.fromEntries(ITEMS.map(i => [i.id, ms(Math.min(s.maxLoad, s.recipes[i.id].load))])) };
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView() {
  const c = conn(), one = (sql, ...a) => c.prepare(sql).get(...a).n;
  const name = id => { try { return db.getUserById(id)?.username ?? `#${id}`; } catch (_) { return `#${id}`; } };
  const res = monuments.resources();
  return {
    feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, items: ITEMS.map(i => ({ ...i, effect: T[i.target].fr })), preview: _preview(settings()), levels: village.levels(TYPE).map(r => ({ level: r.level, tier: r.effects?.tier ?? 1 })),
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
  SLOTS, start, collect, counts, equip, release, yieldFor, sourceOf, loadOf, resolve, itemView: id => _itemView(BY_ID.get(id), settings().recipes[id]), villageView, creaturesView, slotOf, adminView };
