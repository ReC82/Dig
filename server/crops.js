'use strict';
/**
 * crops.js — Cultures du village : graines, plantation sur parcelle, eau, récolte (#171, demande du propriétaire du 25/12/2026).
 *
 * PORTÉE (drapeau `crops` de #131, `scopeOf`) : `real` pour tous depuis l'ouverture conjointe #170/#171/#172 (GO du 26/12/2026, `applyOpening`) ;
 * `sandbox` en privé/pilote. Chaque culture et chaque seau portent leur portée : réinitialiser la recette n'efface jamais une vraie culture.
 *   - TERRAIN : une culture occupe une PARCELLE entière possédée et sans aucun bâtiment (même à cheval). Un seul cycle actif par
 *     parcelle (index unique en base). Les cases de la parcelle comptent comme occupées pour construire ou déplacer un
 *     bâtiment. Aucun terrain agricole à acheter, aucun bâtiment touché.
 *   - CHAMP (#235, `village_fields`) : le premier semis affecte la parcelle aux cultures. Récoltée ou déterrée, elle reste un champ vide, réservé et
 *     prêt pour n'importe quelle graine, jusqu'à ce que le joueur la rende libre (`clear`, champ vide seulement, sans débit ni remboursement).
 *     Un champ vide recouvert par un bâtiment (posé pendant un OFF ou un retour arrière du code) s'efface devant lui.
 *   - STOCK : graines, eau et récoltes dans l'inventaire réel (monuments.js), ou dans `preview_sandbox_stock` (#131) en recette ; jamais de
 *     passage de l'un à l'autre. Sans vente, échange, consommation, XP ni classement. Identifiants du catalogue commun
 *     (creatureForage.js, contrat #170/#188) : graine = { plantId, harvest, zoneId }.
 *   - POUSSE : temps serveur, hors ligne compris. Durée, besoin en eau et rendement sont FIGÉS à la plantation (un réglage du
 *     panel ne change pas une culture en cours). `speed` accélère la recette seulement (×60 : 4 h → 4 min).
 *   - EAU (contrat #172) : `water()` débite un `seau_eau` ; chaque seau couvre 1/besoin de la pousse. Sans eau, la pousse se met
 *     en PAUSE, jamais de perte. L'eau vient du puits (well.js, #172). Graines : expéditions des Diglings (#170).
 *   - GRAINE À LA RÉCOLTE (#227) : en plus du rendement, UN tirage serveur d'au plus une graine de la même plante, dans la transaction de la récolte.
 *     Chance (`seedPct`, plafond `seedCap`) FIGÉE à la plantation dans `seed_pct` ; null = culture semée avant #227, aucun tirage.
 *   - ENGRAIS (#239, `fertilize`) : `boost_pct` % du temps restant en moins, seulement pendant qu'elle pousse. Ni eau, ni rendement, ni chance de graine
 *     changés. CUMULABLE sans limite (30/12/2026) : chaque engrais retire le pourcentage du moment au temps qu'il reste alors (`boost_pct` = total,
 *     `boost_count` = nombre posé). Tous rendus si la culture est déterrée.
 *   - RÉCOLTE volontaire, une seule fois par cycle, sans limite de temps. DÉTERRER avant maturité rend la graine et l'eau versée.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 * OFF (urgence) : écran et actions fermés, cultures et stocks conservés, parcelles constructibles.
 */
const db       = require('./db');
const viewCache = require('./viewCache');
const previews = require('./previews');
const monuments = require('./monuments');
const village  = require('./village');
const forage   = require('./creatureForage');
const weather  = require('./climateEffects');   // #283
const Grid     = require('../public/js/villageGrid');

const conn = () => db.getDb();
const KEY = 'crops';
const WATER = 'seau_eau';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const PLANTS = [
  { id: 'ble', seed: 'graine_ble', names: { fr: 'Blé', en: 'Wheat', nl: 'Tarwe', es: 'Trigo', it: 'Grano' } },
  { id: 'roncier', seed: 'graine_roncier', names: { fr: 'Roncier', en: 'Bramble', nl: 'Braamstruik', es: 'Zarza', it: 'Rovo' } },
  { id: 'lampiole', seed: 'graine_lampiole', names: { fr: 'Lampiole', en: 'Lanternbell', nl: 'Lampionbloem', es: 'Farolilla', it: 'Lanternella' } },
  // #188 : graines des lieux découverts en aventure
  { id: 'pommier', seed: 'graine_pommier', names: { fr: 'Pommier', en: 'Apple tree', nl: 'Appelboom', es: 'Manzano', it: 'Melo' } },
  { id: 'saxifrage', seed: 'graine_saxifrage', names: { fr: 'Saxifrage', en: 'Saxifrage', nl: 'Steenbreek', es: 'Saxífraga', it: 'Sassifraga' } },
  { id: 'champignon', seed: 'graine_champignon', names: { fr: 'Champignons des brumes', en: 'Mist mushrooms', nl: 'Nevelpaddenstoelen', es: 'Setas de la bruma', it: 'Funghi delle nebbie' } },
  { id: 'roseau', seed: 'graine_roseau', names: { fr: 'Roseaux', en: 'Reeds', nl: 'Riet', es: 'Juncos', it: 'Canne di palude' } },
  { id: 'racine_doree', seed: 'graine_racine_doree', names: { fr: 'Racine dorée', en: 'Golden root', nl: 'Gouden wortel', es: 'Raíz dorada', it: 'Radice dorata' } },
  { id: 'airelle', seed: 'graine_airelle', names: { fr: 'Airelle', en: 'Lingonberry', nl: 'Rode bosbes', es: 'Arándano rojo', it: 'Mirtillo rosso' } },
  // #240 : plantes propres à DIG!
  { id: 'cendrelle', seed: 'graine_cendrelle', names: { fr: 'Cendrelle', en: 'Emberleaf', nl: 'Gloeiblad', es: 'Brasilla', it: 'Bracella' } },
  { id: 'radis_ambre', seed: 'graine_radis_ambre', names: { fr: 'Radis d\'ambre', en: 'Amber radish', nl: 'Barnsteenradijs', es: 'Rábano de ámbar', it: 'Ravanello d\'ambra' } },
  { id: 'perle_marais', seed: 'graine_perle_marais', names: { fr: 'Perle des marais', en: 'Marsh pearl', nl: 'Moerasparel', es: 'Perla del pantano', it: 'Perla di palude' } },
  { id: 'prismefleur', seed: 'graine_prismefleur', names: { fr: 'Prismefleur', en: 'Prismbloom', nl: 'Prismabloem', es: 'Prismaflor', it: 'Prismafiore' } },
  { id: 'givretille', seed: 'graine_givretille', names: { fr: 'Givretille', en: 'Frostbell', nl: 'Rijpklokje', es: 'Escarchina', it: 'Brinella' } },
  { id: 'sauge_lune', seed: 'graine_sauge_lune', names: { fr: 'Sauge de lune', en: 'Moon sage', nl: 'Maansalie', es: 'Salvia lunar', it: 'Salvia lunare' } },
];
const DISCOVERED = new Set(['pommier', 'saxifrage', 'champignon', 'roseau', 'racine_doree', 'airelle', 'cendrelle', 'radis_ambre', 'perle_marais', 'prismefleur', 'givretille', 'sauge_lune']);   // montrées au joueur dès qu'il connaît leur lieu ou possède leur graine
const BY_ID = new Map(PLANTS.map(p => [p.id, p]));
const WATER_ITEM = { id: WATER, icon: '🪣', image: '/assets/creatures/resources/v1/seau_eau-128.webp',
  names: { fr: 'Seau d\'eau', en: 'Bucket of water', nl: 'Emmer water', es: 'Cubo de agua', it: 'Secchio d\'acqua' } };
/** Articles admis dans le bac à sable des cultures : toutes les graines du catalogue commun, les récoltes et l'eau. */
const SEEDS = forage.RESOURCES.filter(r => r.seed).map(r => r.id);
const ITEM_IDS = [...new Set([...SEEDS, ...forage.RESOURCES.filter(r => r.seed).map(r => r.seed.harvest), WATER])];

/**
 * Barème proposé, commun au réel et à la recette (réversible, réglable dans le panel) : minutes réelles, seaux, récolte min-max, chance de retrouver
 * la graine et son plafond, bonus compris (#227 : 60 → 85 % ; pousses de 24 h, plus rares : 45 → 70 %).
 */
const DEFAULTS = {
  speed: 60,
  plants: {
    ble:      { enabled: true, minutes: 240,  water: 1, min: 3, max: 5, seedPct: 60, seedCap: 85 },
    roncier:  { enabled: true, minutes: 720,  water: 2, min: 3, max: 6, seedPct: 60, seedCap: 85 },
    lampiole: { enabled: true, minutes: 1440, water: 3, min: 1, max: 2, seedPct: 45, seedCap: 70 },
    // #188 : même ordre de grandeur que les trois premières ; récolte modeste, ces ressources servent à l'alchimie
    pommier:      { enabled: true, minutes: 720,  water: 2, min: 3, max: 5, seedPct: 60, seedCap: 85 },
    saxifrage:    { enabled: true, minutes: 720,  water: 2, min: 2, max: 3, seedPct: 60, seedCap: 85 },
    champignon:   { enabled: true, minutes: 720,  water: 2, min: 2, max: 3, seedPct: 60, seedCap: 85 },
    roseau:       { enabled: true, minutes: 720,  water: 3, min: 2, max: 3, seedPct: 60, seedCap: 85 },
    racine_doree: { enabled: true, minutes: 1440, water: 3, min: 2, max: 4, seedPct: 45, seedCap: 70 },
    airelle:      { enabled: true, minutes: 1440, water: 3, min: 2, max: 4, seedPct: 45, seedCap: 70 },
    // #240 : trois ordinaires de plus en plus longues (engrais), trois rares de 24 h (catalyseurs)
    radis_ambre:  { enabled: true, minutes: 360,  water: 1, min: 3, max: 5, seedPct: 60, seedCap: 85 },
    cendrelle:    { enabled: true, minutes: 480,  water: 2, min: 3, max: 5, seedPct: 60, seedCap: 85 },
    perle_marais: { enabled: true, minutes: 720,  water: 3, min: 3, max: 5, seedPct: 60, seedCap: 85 },
    prismefleur:  { enabled: true, minutes: 1440, water: 3, min: 2, max: 4, seedPct: 45, seedCap: 70 },
    givretille:   { enabled: true, minutes: 1440, water: 3, min: 2, max: 4, seedPct: 45, seedCap: 70 },
    sauge_lune:   { enabled: true, minutes: 1440, water: 3, min: 2, max: 4, seedPct: 45, seedCap: 70 },
  },
  well: { enabled: true, minutes: 30 },   // #172 : un cycle = 30 min réelles ; seaux par cycle : niveau du puits (#236)
};
const LIMITS = { speed: [1, 3600], minutes: [1, 20160], water: [0, 10], min: [1, 99], max: [1, 99], seedPct: [0, 95], seedCap: [0, 95], wellMinutes: [1, 1440] };
const KIT = { graine_ble: 3, graine_roncier: 2, graine_lampiole: 2 };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS crop_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS village_crops (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL,
      user_id      INTEGER NOT NULL,
      px           INTEGER NOT NULL,
      py           INTEGER NOT NULL,
      plant        TEXT    NOT NULL,
      seed         TEXT    NOT NULL,
      harvest      TEXT    NOT NULL,
      yield_qty    INTEGER NOT NULL CHECK (yield_qty > 0),
      duration_ms  INTEGER NOT NULL CHECK (duration_ms > 0),
      water_needed INTEGER NOT NULL CHECK (water_needed >= 0),
      water_given  INTEGER NOT NULL DEFAULT 0 CHECK (water_given >= 0 AND water_given <= water_needed),
      grown_ms     INTEGER NOT NULL DEFAULT 0,
      since_ms     INTEGER NOT NULL,
      planted_ms   INTEGER NOT NULL,
      ended_ms     INTEGER,
      ended        TEXT    CHECK (ended IN ('harvest', 'uproot'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_crops_active ON village_crops (scope, user_id, px, py) WHERE ended_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_village_crops_user ON village_crops (user_id, id);
  `);
  _initFields();
  // #227 : chance de graine figée à la plantation, et résultat du tirage (0 ou 1) écrit par la récolte
  const cols = conn().prepare('PRAGMA table_info(village_crops)').all().map(r => r.name);
  for (const k of ['seed_pct', 'seed_back']) if (!cols.includes(k)) conn().exec(`ALTER TABLE village_crops ADD COLUMN ${k} INTEGER`);
  // #239 : engrais posé sur ce cycle (NULL = aucun)
  if (!cols.includes('boost_pct')) conn().exec('ALTER TABLE village_crops ADD COLUMN boost_pct INTEGER');
  if (!cols.includes('boost_count')) conn().exec('ALTER TABLE village_crops ADD COLUMN boost_count INTEGER');   // NULL avec boost_pct = un seul, posé avant le cumul
  village.registerOccupancy((villageScope, userId, st) => {
    const scope = scopeOf(userId, villageScope);
    if (!scope) return [];
    return [...active(scope, userId).map(r => Grid.parcelRect(r, st.parcelSize)),
      ...emptyFields(scope, userId, villageScope, st.parcelSize).map(f => ({ ...Grid.parcelRect(f, st.parcelSize), empty: true }))];   // #235
  });
  monuments.registerResourceSource('crops', _circulating);
  require('./resourceOrigins').register('crops', 'crops', () => PLANTS.flatMap(p => [forage.resource(p.seed).seed.harvest, p.seed]));   // #226 ; graines : #227
  require('./resourceOrigins').register('well', 'well', () => [WATER]);
  // Réinitialiser le bac à sable « crops » efface aussi ses cultures (données de recette), jamais un bâtiment ni une parcelle
  previews.registerSandboxHook(KEY, {
    count: uid => _parts.reduce((n, p) => n + p.count(uid), _sandbox(uid, 'SELECT COUNT(*) n FROM')),
    reset: uid => _parts.reduce((n, p) => n + p.reset(uid), _sandbox(uid, 'DELETE FROM')),
  });
  require('./well').init();   // #172 : puits, même recette et même bac à sable (chargé ici : well.js dépend de ce module)
}
/** Champs du village (#235) : table en ajout seul ; à sa création, une seule fois, les champs prouvés par l'historique sont repris. */
function _initFields() {
  const c = conn();
  db.runTransaction(() => {
    if (c.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'village_fields'").get()) return;
    c.exec(`CREATE TABLE IF NOT EXISTS village_fields (
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      px         INTEGER NOT NULL,
      py         INTEGER NOT NULL,
      created_ms INTEGER NOT NULL,
      PRIMARY KEY (scope, user_id, px, py)
    );`);
    // Repris : culture en cours, ou dernier cycle terminé par une RÉCOLTE (déterrer = terrain rendu par le joueur), parcelle toujours possédée et sans bâtiment
    const n = c.prepare(`INSERT INTO village_fields (scope, user_id, px, py, created_ms)
      SELECT v.scope, v.user_id, v.px, v.py, COALESCE(v.ended_ms, v.planted_ms) FROM village_crops v
      WHERE v.scope = 'real' AND (v.ended IS NULL OR v.ended = 'harvest')
        AND v.id = (SELECT MAX(x.id) FROM village_crops x WHERE x.scope = v.scope AND x.user_id = v.user_id AND x.px = v.px AND x.py = v.py)
        AND EXISTS (SELECT 1 FROM village_parcels p WHERE p.scope = 'real' AND p.user_id = v.user_id AND p.px = v.px AND p.py = v.py)
        AND (v.ended IS NULL OR NOT EXISTS (${BUILT_ON('v', "'real'")}))`).run({ s: village.settings().parcelSize }).changes;
    if (n) console.log(`[crops] Champs repris de l'historique (#235) : ${n}`);
  });
}
/** Bâtiment posé sur la parcelle de `t`, même à cheval (@s : côté d'une parcelle). */
const BUILT_ON = (t, scope) => `SELECT 1 FROM village_buildings b WHERE b.scope = ${scope} AND b.user_id = ${t}.user_id
  AND b.x < (${t}.px + 1) * @s AND b.x + b.w > ${t}.px * @s AND b.y < (${t}.py + 1) * @s AND b.y + b.h > ${t}.py * @s`;
/** Champs en attente de graine : ni culture en cours, ni bâtiment dessus. */
const emptyFields = (scope, userId, villageScope, parcelSize) => conn().prepare(`SELECT f.px, f.py FROM village_fields f WHERE f.scope = @scope AND f.user_id = @userId
  AND NOT EXISTS (SELECT 1 FROM village_crops v WHERE v.scope = f.scope AND v.user_id = f.user_id AND v.px = f.px AND v.py = f.py AND v.ended_ms IS NULL)
  AND NOT EXISTS (${BUILT_ON('f', '@vs')}) ORDER BY f.created_ms, f.px, f.py`).all({ scope, userId, vs: villageScope, s: parcelSize });
/** Affecte la parcelle aux cultures ; sans effet si elle l'est déjà. */
const _field = (r, now) => conn().prepare('INSERT OR IGNORE INTO village_fields (scope, user_id, px, py, created_ms) VALUES (?, ?, ?, ?, ?)').run(r.scope, r.user_id, r.px, r.py, now);
/** Autres données de recette effacées avec ce bac à sable (#172 : puits). */
const _parts = [];
function registerSandboxPart(p) { _parts.length = 0; _parts.push(p); }
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED;
  const args = all ? [] : [uid];
  return ['village_crops', 'village_fields'].reduce((n, t) => {
    const st = conn().prepare(`${verb} ${t} WHERE scope = 'sandbox'${all ? '' : ' AND user_id = ?'}`);   // jamais une vraie culture
    return n + (verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes);
  }, 0);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** null = fermé ; 'real' seulement si les cultures ET le village sont réels pour ce compte. */
function scopeOf(userId, villageScope) {
  let a;
  try { a = previews.access(KEY, userId); } catch (_) { return null; }
  if (!a.allowed) return null;
  if (a.sandbox) return 'sandbox';
  return villageScope === 'real' ? 'real' : null;
}
function open(userId) { const v = village.access(userId); return !!v && scopeOf(userId, v.scope) != null; }
const _testing = userId => { try { const a = previews.access(KEY, userId); return a.allowed && a.sandbox; } catch (_) { return false; } };
/** Portée des cultures dans une opération du village ; fermée entre-temps → refus sans effet. */
function scopeIn(userId, villageScope) {
  const s = scopeOf(userId, villageScope);
  if (!s) throw new VillageError(404, 'Fonctionnalité indisponible.', 'crops_off');
  return s;
}
/** Seau d'eau au catalogue commun : dès l'ouverture publique, puis tant qu'un joueur en possède (un OFF ne masque rien). */
function _circulating() {
  const w = { ...WATER_ITEM, category: 'natural', rarity: 'commun', color: '#4f7f96' };
  return isPublic() || conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(WATER) ? [w] : [];
}
/** Durée effective : l'accélération ne vaut que pour la recette. */
const durationOf = (minutes, scope, s = settings()) => Math.max(1000, Math.round(minutes * 60_000 / (scope === 'sandbox' ? s.speed : 1)));
function _must(userId) { if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'crops_off'); }

const settings = () => viewCache.once('crops.settings', _readSettings);   // #140
function _readSettings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM crop_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const plants = {};
  for (const p of PLANTS) plants[p.id] = { ...DEFAULTS.plants[p.id], ...(d.plants?.[p.id] ?? {}) };
  return { speed: d.speed ?? DEFAULTS.speed, plants, well: { enabled: d.well?.enabled ?? DEFAULTS.well.enabled, minutes: d.well?.minutes ?? DEFAULTS.well.minutes }, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings();
  const next = { speed: before.speed, plants: structuredClone(before.plants), well: { ...before.well } };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  if (input.speed !== undefined) next.speed = int(input.speed, LIMITS.speed, 'Accélération de recette');
  for (const [id, x] of Object.entries(input.plants ?? {})) {
    const p = BY_ID.get(id);
    if (!p) throw new VillageError(400, `Plante inconnue : ${String(id).slice(0, 40)}.`, 'bad_plant');
    const cur = next.plants[id];
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${p.names.fr} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    for (const [k, label] of [['minutes', 'minutes'], ['water', 'seaux'], ['min', 'récolte min'], ['max', 'récolte max'], ['seedPct', 'chance de graine (%)'], ['seedCap', 'plafond de graine (%)']]) {
      if (x?.[k] !== undefined) cur[k] = int(x[k], LIMITS[k], `${p.names.fr} : ${label}`);
    }
    if (cur.min > cur.max) throw new VillageError(400, `${p.names.fr} : récolte min ≤ max.`, 'bad_setting');
    if (cur.seedPct > cur.seedCap) throw new VillageError(400, `${p.names.fr} : chance de graine ≤ plafond.`, 'bad_setting');
  }
  if (input.well?.enabled !== undefined) {
    if (typeof input.well.enabled !== 'boolean') throw new VillageError(400, 'Puits : ouvert = vrai ou faux.', 'bad_setting');
    next.well.enabled = input.well.enabled;
  }
  if (input.well?.minutes !== undefined) next.well.minutes = int(input.well.minutes, LIMITS.wellMinutes, 'Puits : minutes');
  const changes = {};
  if (JSON.stringify(next.well) !== JSON.stringify(before.well)) changes.well = { from: before.well, to: next.well };
  if (next.speed !== before.speed) changes.speed = { from: before.speed, to: next.speed };
  for (const p of PLANTS) if (JSON.stringify(next.plants[p.id]) !== JSON.stringify(before.plants[p.id])) changes[p.id] = { from: before.plants[p.id], to: next.plants[p.id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO crop_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`)
        .run(JSON.stringify(next), actor);
      _audit('crops_settings', changes, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Stock (réel ou recette) ──────────────────────────────────────────────────────

const stockOf = (scope, userId) => monuments.stockOf(scope, userId, KEY);
/** Unique mouvement de stock, dans la transaction de l'appelant ; `ref` = requête, culture ou seau concerné. */
const move = (scope, userId, item, delta, kind, ref) => monuments.adjustStock(scope, userId, item, delta, { kind, ref: String(ref), key: KEY });
function _debit(scope, userId, item, req, kind, code, message) {
  if (!((stockOf(scope, userId)[item] ?? 0) > 0)) throw new VillageError(409, message, code);
  move(scope, userId, item, -1, kind, req);
}

/** Kit de recette (admin) : graines de TEST pour un compte listé ; aucun stock réel. */
function giveKit(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  if (!_testing(uid)) throw new VillageError(400, 'Ce compte n\'est pas dans la recette des cultures (🧪 Avant-premières → crops).', 'not_listed');
  db.runTransaction(() => { for (const [item, qty] of Object.entries(KIT)) previews.inject(KEY, uid, item, qty, { actor, note: 'kit de recette #171' }); });
  return { userId: uid, kit: KIT };
}

/** Graines trouvées par la créature de RECETTE (#170) : ajoutées une fois au stock de test du même compte, s'il est en recette. */
function onTestLoot(userId, loot, ref) {
  if (!_testing(userId)) return 0;
  let n = 0;
  for (const [item, qty] of Object.entries(loot ?? {})) {
    if (!SEEDS.includes(item) || !(qty > 0)) continue;
    if (!previews.adjustStock(KEY, userId, item, qty, { kind: 'expedition', idem: `loot:${ref}:${item}` }).duplicate) n += qty;
  }
  return n;
}

// ── Cultures ─────────────────────────────────────────────────────────────────────

const active = (scope, userId) => conn().prepare('SELECT * FROM village_crops WHERE scope = ? AND user_id = ? AND ended_ms IS NULL ORDER BY id').all(scope, userId);
const _pub = r => ({ id: r.id, px: r.px, py: r.py, plant: r.plant, seed: r.seed, harvest: r.harvest, durationMs: r.duration_ms, waterNeeded: r.water_needed,
  waterGiven: r.water_given, grownMs: r.grown_ms, sinceMs: r.since_ms, plantedMs: r.planted_ms, seedPct: r.seed_pct, boostPct: r.boost_pct ?? 0, boostCount: r.boost_count ?? (r.boost_pct != null ? 1 : 0) });
const _t = scope => (scope === 'sandbox' ? { test: true } : {});
const _cryptoRand = n => require('crypto').randomInt(n);
let _rand = _cryptoRand;
/** Tests : tirages déterministes. */
function _setRand(fn) { _rand = fn || _cryptoRand; }
/** Récolte tirée pour une plante (réglage `plants.<id>`) : vraie culture et essai rapide (#219). */
const yieldOf = c => c.min + _rand(c.max - c.min + 1);
/** Chance (%) de retrouver la graine : base de la plante + bonus en points, jamais au-delà de son plafond (#227). */
const seedChance = (c, bonus = 0) => Math.min(c.seedCap, c.seedPct + bonus);
/** Un seul tirage par récolte : 0 ou 1 graine. */
const seedBack = pct => (pct > 0 && _rand(100) < pct ? 1 : 0);
/** Culture après un seau de plus : la pousse acquise est figée au plafond de l'eau déjà versée. */
const watered = (crop, now) => ({ waterGiven: crop.waterGiven + 1, grownMs: Grid.cropState(crop, now).grownMs, sinceMs: now });

/** Durée de pousse d'une plante semée maintenant (#283) ; bac à sable : jamais de climat. */
function growTime(userId, id, scope, s, now = Date.now()) {
  const ms = durationOf(s.plants[id].minutes, scope, s);
  return scope === 'real' ? weather.timed(userId, 'plants', id, ms, now) : { ms, plainMs: ms, pct: 0 };
}

function _parcel(body) {
  const px = Number(body.px), py = Number(body.py);
  if (!Number.isSafeInteger(px) || !Number.isSafeInteger(py)) throw new VillageError(400, 'Parcelle invalide.', 'bad_parcel');
  return { px, py };
}
/** Culture active visée, relue DANS la transaction ; déjà récoltée ailleurs → refus sans effet. */
function _target(scope, userId, body) {
  const r = active(scope, userId).find(x => x.id === Number(body.cropId));
  if (!r) throw new VillageError(409, 'Cette culture n\'est plus là : vue actualisée.', 'crop_gone');
  return r;
}

function plant(userId, body = {}, opts = {}) {
  _must(userId);
  const p = BY_ID.get(String(body.plant ?? ''));
  if (!p) throw new VillageError(400, 'Plante inconnue.', 'bad_plant');
  const at = _parcel(body);
  return village.operate(userId, 'crop_plant', body, opts, ({ scope: vs, req, state, st, now }) => {
    const scope = scopeIn(userId, vs);
    if (!state.parcels.some(x => x.px === at.px && x.py === at.py)) throw new VillageError(409, 'Cette parcelle ne t\'appartient pas.', 'not_owned');
    if (state.stage !== 'developing') throw new VillageError(409, 'Construis d\'abord ta maison principale.', 'house_required');
    if (!Grid.parcelFree(st, state.buildings, at)) throw new VillageError(409, 'Un bâtiment occupe cette parcelle.', 'parcel_built');
    if (active(scope, userId).some(x => x.px === at.px && x.py === at.py)) throw new VillageError(409, 'Une culture pousse déjà ici.', 'crop_here');
    if (scope === 'real' && require('./orchard').occupies(userId, at)) throw new VillageError(409, 'Cette parcelle est un verger.', 'orchard_here');   // #241
    const s = settings(), c = s.plants[p.id];
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'Les cultures viennent d\'être réglées : vérifie avant de planter.', 'crop_changed');
    if (!c.enabled) throw new VillageError(409, 'Cette plante est en pause.', 'crop_paused');
    _debit(scope, userId, p.seed, req, 'crop_plant', 'no_seed', 'Tu n\'as pas cette graine.');
    const harvest = forage.resource(p.seed).seed.harvest;
    if (scope === 'real' && weather.stale(userId, body.climate, now)) throw new VillageError(409, ...weather.STALE);
    const time = growTime(userId, p.id, scope, s, now), duration = time.ms;   // #283 : climat du jour de plantation, figé
    const qty = yieldOf(c);   // figé à la plantation : identique sur tous les appareils
    const pct = seedChance(c, require('./farm').bonusOf(userId, state.buildings));   // #227 : figée elle aussi, Ferme comprise
    const id = Number(conn().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms, seed_pct)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, at.px, at.py, p.id, p.seed, harvest, qty, duration, c.water, now, now, pct).lastInsertRowid);
    _field({ scope, user_id: userId, ...at }, now);   // #235
    return { payload: { ...at, plant: p.id, seedPct: pct, ...weather.stamp(time), ..._t(scope) }, result: { cropId: id, ...at, plant: p.id } };
  });
}

/**
 * Verse un seau (contrat #172 : le puits crédite `seau_eau`). La pousse acquise est d'abord figée au plafond de
 * l'eau déjà versée : le temps passé sans eau n'est jamais rattrapé, mais rien n'est perdu.
 */
function water(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_water', body, opts, ({ scope: vs, req, now }) => {
    const scope = scopeIn(userId, vs);
    const r = _target(scope, userId, body);
    const next = watered(_pub(r), now);
    if (r.water_given >= r.water_needed) throw new VillageError(409, 'Cette culture a assez d\'eau.', 'crop_full');
    _debit(scope, userId, WATER, req, 'crop_water', 'no_water', 'Il te faut un seau d\'eau.');
    conn().prepare('UPDATE village_crops SET water_given = water_given + 1, grown_ms = ?, since_ms = ? WHERE id = ? AND ended_ms IS NULL').run(next.grownMs, next.sinceMs, r.id);
    return { payload: { cropId: r.id, plant: r.plant, ..._t(scope) }, result: { cropId: r.id, waterGiven: r.water_given + 1 } };
  });
}

/** Pose un engrais sur une culture qui pousse (#239), autant de fois que voulu ; refus sans débit si elle attend de l'eau, est mûre ou gagnerait moins d'une seconde. */
function fertilize(userId, body = {}, opts = {}) {
  _must(userId);
  const compost = require('./compost');
  if (!compost.open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'compost_off');
  return village.operate(userId, 'crop_fertilize', body, opts, ({ scope: vs, req, now }) => {
    const scope = scopeIn(userId, vs), s = compost.settings(), r = _target(scope, userId, body), crop = _pub(r), f = Grid.fertilized(crop, s.boostPct, now), { next } = f;
    if (scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'compost_off');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'L\'engrais vient d\'être réglé : vérifie avant de l\'utiliser.', 'compost_changed');
    if (f.state === 'ripe') throw new VillageError(409, 'C\'est mûr : récolte plutôt !', 'crop_ripe');
    if (f.state !== 'growing') throw new VillageError(409, 'Arrose d\'abord cette culture.', 'crop_dry');
    if (!f.useful) throw new VillageError(409, 'C\'est presque mûr : un engrais ne changerait rien.', 'crop_soon');
    _debit(scope, userId, compost.FERTILIZER.id, req, 'crop_fertilize', 'no_fertilizer', 'Il te faut un engrais.');
    if (conn().prepare('UPDATE village_crops SET boost_pct = ?, boost_count = ?, grown_ms = ?, since_ms = ? WHERE id = ? AND ended_ms IS NULL AND boost_pct IS ?').run(next.boostPct, next.boostCount, next.grownMs, next.sinceMs, r.id, r.boost_pct).changes !== 1) throw new VillageError(409, 'Cette culture n\'est plus là : vue actualisée.', 'crop_gone');
    const out = { cropId: r.id, boostPct: s.boostPct, count: next.boostCount, totalPct: next.boostPct, beforeMs: f.beforeMs, afterMs: f.afterMs };
    return { payload: { ...out, plant: r.plant }, result: out };
  });
}

function _end(r, how, now) {
  const u = conn().prepare('UPDATE village_crops SET ended_ms = ?, ended = ? WHERE id = ? AND ended_ms IS NULL').run(now, how, r.id);
  if (u.changes !== 1) throw new VillageError(409, 'Cette culture n\'est plus là : vue actualisée.', 'crop_gone');
  _field(r, now);   // #235 : le champ reste, même pour une culture semée avant cette règle
}

function harvest(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_harvest', body, opts, ({ scope: vs, now }) => {
    const scope = scopeIn(userId, vs);
    const r = _target(scope, userId, body);
    if (Grid.cropState(_pub(r), now).state !== 'ripe') throw new VillageError(409, 'Ce n\'est pas encore mûr.', 'not_ripe');
    _end(r, 'harvest', now);
    move(scope, userId, r.harvest, r.yield_qty, 'crop_harvest', `crop:${r.id}`);
    let seed = {};
    if (r.seed_pct != null) {   // #227 : tiré une fois, avec la fin du cycle ; un renvoi relit ce résultat
      const n = seedBack(r.seed_pct);
      conn().prepare('UPDATE village_crops SET seed_back = ? WHERE id = ?').run(n, r.id);
      if (n) move(scope, userId, r.seed, n, 'crop_seed_back', `crop:${r.id}`);
      seed = { seed: r.seed, seedQty: n };
    }
    if (scope === 'real') require('./brotherhoods').credit(userId, 'harvest', now);   // #248 : chantier de confrérie
    if (scope === 'real') require('./grimoire').act(userId, 'harvest', now);   // #292 : morceau de page
    const out = { cropId: r.id, item: r.harvest, qty: r.yield_qty, ...seed };
    return { payload: { ...out, plant: r.plant, ..._t(scope) }, result: out };
  });
}

/** Déterre une culture pas encore mûre : graine, eau versée et engrais (#239) rendus, seul le temps est perdu. */
function uproot(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_uproot', body, opts, ({ scope: vs, now }) => {
    const scope = scopeIn(userId, vs);
    const r = _target(scope, userId, body);
    if (Grid.cropState(_pub(r), now).state === 'ripe') throw new VillageError(409, 'C\'est mûr : récolte plutôt !', 'crop_ripe');
    _end(r, 'uproot', now);
    move(scope, userId, r.seed, 1, 'crop_uproot', `crop:${r.id}`);
    if (r.water_given > 0) move(scope, userId, WATER, r.water_given, 'crop_uproot_water', `crop:${r.id}`);
    const fertilizer = _pub(r).boostCount;
    if (fertilizer) move(scope, userId, require('./compost').FERTILIZER.id, fertilizer, 'crop_uproot_fertilizer', `crop:${r.id}`);
    return { payload: { cropId: r.id, plant: r.plant, ...(fertilizer ? { fertilizer } : {}), ..._t(scope) }, result: { cropId: r.id, seed: r.seed, water: r.water_given, fertilizer } };
  });
}

/** Rend un champ VIDE au terrain libre (#235) : seule l'affectation est retirée ; terrain, stocks et monnaies ne bougent pas. */
function clear(userId, body = {}, opts = {}) {
  _must(userId);
  const at = _parcel(body);
  return village.operate(userId, 'crop_clear', body, opts, ({ scope: vs }) => {
    const scope = scopeIn(userId, vs);
    if (active(scope, userId).some(x => x.px === at.px && x.py === at.py)) throw new VillageError(409, 'Une culture pousse déjà ici.', 'crop_here');
    const n = conn().prepare('DELETE FROM village_fields WHERE scope = ? AND user_id = ? AND px = ? AND py = ?').run(scope, userId, at.px, at.py).changes;
    if (n !== 1) throw new VillageError(409, 'Ce terrain est déjà libre.', 'field_gone');
    return { payload: { ...at, ..._t(scope) }, result: at };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Lieux d'expédition qui rapportent vraiment chaque graine (barème public #170) : { graine: [noms localisés] } ; vide si les butins sont en pause. Lieux découverts (#188) : ceux du compte seulement. */
function seedSources(userId = null) {
  const out = {};
  try {
    const x = require('./creatureExplore').settings(), f = x.forage.public;
    if (!x.normal.enabled || !f.enabled) return out;
    const zones = new Map([...forage.TEST_ZONES, ...x.zones, ...(userId == null ? [] : require('./adventures').openPlaces(userId))].map(z => [z.id, z]));
    for (const [id, list] of Object.entries(f.tables)) {
      const z = zones.get(id);
      if (z?.status === 'active' && forage.seedPct(f, id) > 0) for (const e of list) if (SEEDS.includes(e.item)) (out[e.item] ??= []).push(z.names);
    }
  } catch (_) { /* exploration non chargée : aucune source affichée */ }
  return out;
}

/** #227/#253 — chance qu'une expédition rapporte une graine dans le meilleur lieu connu du compte, et ce que le niveau du Digling y ajoute (points) ; null si les butins sont en pause. */
function seedTrip(userId = null) {
  try {
    const x = require('./creatureExplore').settings(), f = x.forage.public;
    if (!x.normal.enabled || !f.enabled) return null;
    const known = [...forage.TEST_ZONES, ...x.zones, ...(userId == null ? [] : require('./adventures').openPlaces(userId))].filter(z => z.status === 'active' && (f.tables[z.id] ?? []).some(e => SEEDS.includes(e.item)));
    const pct = Math.max(0, ...known.map(z => forage.seedPct(f, z.id)));
    if (!(pct > 0)) return null;
    const series = userId == null ? null : require('./creatureExplore').seedSeries(userId, x);
    return { pct, ...(series ? { series } : {}), levelMax: x.harvest.activeAt && require('./previews').settings('training').mode === 'public' ? require('./training').settings().harvest.seedMax / 100 : 0 };
  } catch (_) { return null; }
}

/** Plante montrée au joueur : connue de tous, ou lieu découvert, graine possédée ou culture en cours (jamais un indice sur le reste). */
const _shown = (scope, own, sources, plots) => p => scope === 'sandbox' || !DISCOVERED.has(p.id) || own[p.seed] > 0 || !!sources[p.seed] || plots.some(r => r.plant === p.id);
/** #240 — récoltes de plantes encore inconnues de ce compte : une recette qui en demande n'est pas montrée. */
function unknownHarvests(userId) {
  const own = stockOf('real', userId), know = _shown('real', own, seedSources(userId), active('real', userId));
  return new Set([...PLANTS.filter(p => !know(p)).map(p => forage.resource(p.seed).seed.harvest).filter(h => !(own[h] > 0)), ...require('./orchard').unknownFruits(userId)]);   // #241 : fruits du verger compris
}
/** #240 — à quoi sert chaque récolte, d'après les recettes ouvertes : { ressource: ['compost' | 'catalyst' | 'rage' | 'leather'] }. */
function usesOf(userId) {
  const out = {}, add = (use, fn) => { try { for (const m of fn()) for (const k of Object.keys(m ?? {})) if (!(out[k] ??= []).includes(use)) out[k].push(use); } catch (_) { /* atelier non chargé : aucun usage affiché */ } };
  const on = s => Object.values(s.recipes).filter(r => r.enabled);
  add('compost', () => { const m = require('./compost'); return m.open(userId) ? on(m.settings()).map(r => r.materials) : []; });
  add('catalyst', () => { const m = require('./alchemy'); return m.open(userId) ? on(m.settings()).flatMap(r => [r.natural?.materials, r.grown?.materials, r.orchard?.materials]) : []; });
  add('rage', () => { const m = require('./ragePotionCraft'); return m.open(userId) ? on(m.settings()).map(r => r.materials) : []; });
  add('leather', () => { const m = require('./leather'); return m.open(userId) ? on(m.settings()).map(r => r.materials) : []; });
  return out;
}

/** Bloc `crops` de la vue du village ; null = fermé pour ce compte (aucun indice). */
function villageView(userId, villageScope, buildings = []) {
  const scope = scopeOf(userId, villageScope);
  if (!scope) return null;
  const s = settings();
  const items = { [WATER]: WATER_ITEM };
  for (const id of ITEM_IDS) { const r = forage.resource(id); if (r) items[id] = { id, icon: r.icon, image: r.image, names: r.names, rarity: r.rarity }; }
  const farm = require('./farm').bonusOf(userId, buildings);
  const own = stockOf(scope, userId), sources = scope === 'real' ? seedSources(userId) : {}, plots = active(scope, userId);
  const shown = _shown(scope, own, sources, plots), uses = scope === 'real' ? usesOf(userId) : {};
  return { test: scope === 'sandbox', version: s.version, speed: scope === 'sandbox' ? s.speed : 1, water: WATER,
    stock: Object.fromEntries(ITEM_IDS.filter(id => own[id] > 0).map(id => [id, own[id]])), items,
    plants: PLANTS.filter(shown).map(p => { const t = growTime(userId, p.id, scope, s); return { id: p.id, seed: p.seed, harvest: forage.resource(p.seed).seed.harvest, names: p.names, ...s.plants[p.id],
      durationMs: t.ms, ...(t.pct ? { plainMs: t.plainMs } : {}), ...(scope === 'real' ? { family: weather.familyOf(p.id) } : {}), sources: sources[p.seed] ?? [], uses: uses[forage.resource(p.seed).seed.harvest] ?? [], chancePct: seedChance(s.plants[p.id], farm) }; }),
    farmBonus: farm,   // #227 : points de la Ferme, déjà comptés dans chancePct
    seedTrip: scope === 'real' ? seedTrip(userId) : null,
    plots: plots.map(_pub), fields: emptyFields(scope, userId, villageScope, village.settings().parcelSize), well: require('./well').villageView(userId, scope, buildings) };
}

function adminView() {
  const f = previews.settings(KEY), now = Date.now();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, kit: KIT,
    plants: PLANTS.map(p => ({ id: p.id, name: p.names.fr, seed: p.seed, harvest: forage.resource(p.seed).seed.harvest, rarity: forage.resource(p.seed).rarity, zoneId: forage.resource(p.seed).seed.zoneId })),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), open: _testing(id), stock: stockOf('sandbox', id) })),
    recentWells: require('./well').adminRecent(),
    recent: conn().prepare('SELECT * FROM village_crops ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), plant: r.plant, px: r.px, py: r.py,
      plantedAt: new Date(r.planted_ms).toISOString(), water: `${r.water_given}/${r.water_needed}`, state: r.ended ?? Grid.cropState(_pub(r), now).state, qty: r.ended === 'harvest' ? r.yield_qty : null, seedPct: r.seed_pct, seedBack: r.seed_back, boostPct: r.boost_pct, boostCount: _pub(r).boostCount })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue171-crops-owner-recette-2026-12-26', accounts: ['lody'],
    note: 'Demande du propriétaire du 25/12/2026 (#171) : cultures en recette isolée sur son compte (graines et eau de test) ; '
      + 'pas d\'ouverture publique avant validation de la boucle graines-eau-cultures' },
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
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_crops', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[crops] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[crops] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/**
 * GO PUBLIC CONJOINT du propriétaire du 26/12/2026 (#171 pilote, avec #170 et #172) : cultures, puits et butins naturels d'expédition ouverts dans UNE
 * transaction, une seule fois. Une graine a donc toujours un lieu d'origine ET un usage.
 */
const OPENING = { id: 'issue170-171-172-public-opening-2026-12-26',
  note: 'GO public conjoint du propriétaire du 26/12/2026 (#171 commentaire 8092900080, #170 8092899636, #172 8092900531) : cultures, puits et butins naturels d\'expédition ouverts à tous les inscrits' };
/** Le bâtiment décoratif « Parcelle cultivable » (#136) annonçait des cultures à venir : texte corrigé, sauf s'il a été réécrit au panel. */
const CHAMP = {
  fr: 'Décoration, sans effet de jeu. Pour cultiver, plante tes graines sur une parcelle sans bâtiment.',
  en: 'Decoration, no gameplay effect. To grow crops, plant your seeds on a plot without buildings.',
  nl: 'Decoratie, zonder spelfunctie. Wil je telen, plant je zaden dan op een perceel zonder gebouw.',
  es: 'Decoración, sin efecto en el juego. Para cultivar, planta tus semillas en una parcela sin edificios.',
};
/**
 * Un OFF fait au panel est respecté : rien n'est ouvert. La recette (stock, cultures, seaux et puits de TEST) est copiée dans `village_audit` puis
 * retirée, jamais convertie : ni graine, ni eau, ni bâtiment non payé ne passent au réel. À appeler après creatureExplore.init().
 */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), actor = `décision ${d.id}`;
      let out = { [KEY]: 'inchangé (off au panel)' };
      if (s.mode !== 'off' || s.updatedAt == null) {
        let users = [];
        if (s.mode !== 'public') {
          // Avant cette livraison, la recette notait ses cultures et ses seaux avec la portée du village (« real ») : tout est de TEST ici
          for (const t of ['village_crops', 'village_wells']) c.prepare(`UPDATE ${t} SET scope = 'sandbox' WHERE scope = 'real'`).run();
          const archive = {
            stock: c.prepare('SELECT * FROM preview_sandbox_stock WHERE feature_key = ?').all(KEY),
            crops: c.prepare("SELECT * FROM village_crops WHERE scope = 'sandbox'").all(),
            wells: c.prepare("SELECT * FROM village_wells WHERE scope = 'sandbox'").all(),
            buildings: c.prepare("SELECT * FROM village_buildings WHERE type = 'puits' AND state = 'test'").all(),
          };
          users = [...new Set(Object.values(archive).flat().map(r => r.user_id))];
          if (users.length) _audit('sandbox_archive', { id: d.id, ...archive }, actor);
          for (const uid of users) previews.resetSandbox(KEY, uid, { confirm: KEY, actor });
          previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        }
        const champ = _json(c.prepare("SELECT descriptions FROM village_catalog WHERE id = 'champ'").get()?.descriptions, null);
        if (champ && /^Les cultures arriveront plus tard/.test(champ.fr ?? '')) village.saveCatalogItem('champ', { descriptions: { ...champ, ...CHAMP } }, { actor });
        const f = require('./creatureExplore').openPublicForage({ note: d.note, actor });
        out = { [KEY]: 'public', well: 'public', forage: f.enabled ? 'public' : 'inchangé (off au panel)', sandboxAccounts: users.length };
      }
      _audit('owner_decision', { id: d.id, note: d.note, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'previews_crops', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), out.forage ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[crops] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[crops] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { OPENING, applyOpening, isPublic, scopeOf, scopeIn, durationOf, yieldOf, watered, seedChance, seedBack, _setRand, WATER_ITEM, move, seedSources, unknownHarvests, usesOf, KEY, WATER, PLANTS, SEEDS, ITEM_IDS, DEFAULTS, KIT, OWNER_DECISIONS, init, registerSandboxPart, applyOwnerDecisions, open, settings, updateSettings, stockOf, giveKit, onTestLoot,
  plant, water, fertilize, harvest, uproot, clear, villageView, adminView };
