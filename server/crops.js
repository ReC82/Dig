'use strict';
/**
 * crops.js — Cultures du village : graines, plantation sur parcelle, eau, récolte (#171, demande du propriétaire du 25/12/2026).
 *
 * RECETTE SEULEMENT (drapeau `crops` de #131, jamais « public » tant que la boucle graines-eau-cultures n'est pas validée) :
 *   - TERRAIN : une culture occupe une PARCELLE entière possédée et sans aucun bâtiment (même à cheval). Un seul cycle actif par
 *     parcelle (index unique en base). Les cases de la parcelle comptent comme occupées pour construire ou déplacer un
 *     bâtiment. Récoltée ou déterrée, la parcelle redevient libre. Aucun terrain agricole à acheter, aucun bâtiment touché.
 *   - STOCK : graines, eau et récoltes vivent dans le bac à sable `preview_sandbox_stock` (#131) du compte de recette — jamais
 *     dans l'inventaire réel, sans vente, échange, consommation, XP ni classement. Identifiants du catalogue commun
 *     (creatureForage.js, contrat #170/#188) : graine = { plantId, harvest, zoneId }.
 *   - POUSSE : temps serveur, hors ligne compris. Durée, besoin en eau et rendement sont FIGÉS à la plantation (un réglage du
 *     panel ne change pas une culture en cours). `speed` accélère la recette (×60 : 4 h → 4 min).
 *   - EAU (contrat #172) : `water()` débite un `seau_eau` ; chaque seau couvre 1/besoin de la pousse. Sans eau, la pousse se met
 *     en PAUSE, jamais de perte. L'eau vient du puits (well.js, #172), plus du kit de recette.
 *   - RÉCOLTE volontaire, une seule fois par cycle, sans limite de temps. DÉTERRER avant maturité rend la graine et l'eau versée.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 * OFF (urgence) : écran et actions fermés, cultures et stocks conservés, parcelles constructibles.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const forage   = require('./creatureForage');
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
];
const BY_ID = new Map(PLANTS.map(p => [p.id, p]));
const WATER_ITEM = { id: WATER, icon: '🪣', image: '/assets/creatures/resources/v1/seau_eau-128.webp',
  names: { fr: 'Seau d\'eau', en: 'Bucket of water', nl: 'Emmer water', es: 'Cubo de agua', it: 'Secchio d\'acqua' } };
/** Articles admis dans le bac à sable des cultures : toutes les graines du catalogue commun, les récoltes et l'eau. */
const SEEDS = forage.RESOURCES.filter(r => r.seed).map(r => r.id);
const ITEM_IDS = [...new Set([...SEEDS, ...forage.RESOURCES.filter(r => r.seed).map(r => r.seed.harvest), WATER])];

/** Barème de RECETTE proposé (réglable dans le panel, rien d'arbitré) : minutes réelles, seaux, récolte min-max. */
const DEFAULTS = {
  speed: 60,
  plants: {
    ble:      { enabled: true, minutes: 240,  water: 1, min: 3, max: 5 },
    roncier:  { enabled: true, minutes: 720,  water: 2, min: 3, max: 6 },
    lampiole: { enabled: true, minutes: 1440, water: 3, min: 1, max: 2 },
  },
  well: { enabled: true, minutes: 30, qty: 1 },   // #172 : un seau = 30 min réelles, 1 seau d'eau
};
const LIMITS = { speed: [1, 3600], minutes: [1, 20160], water: [0, 10], min: [1, 99], max: [1, 99], wellMinutes: [1, 1440], wellQty: [1, 20] };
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
  village.registerOccupancy((scope, userId, st) => (open(userId) ? active(scope, userId).map(r => Grid.parcelRect(r, st.parcelSize)) : []));
  // Réinitialiser le bac à sable « crops » efface aussi ses cultures (données de recette), jamais un bâtiment ni une parcelle
  previews.registerSandboxHook(KEY, {
    count: uid => _parts.reduce((n, p) => n + p.count(uid), _sandbox(uid, 'SELECT COUNT(*) n FROM')),
    reset: uid => _parts.reduce((n, p) => n + p.reset(uid), _sandbox(uid, 'DELETE FROM')),
  });
  require('./well').init();   // #172 : puits, même recette et même bac à sable (chargé ici : well.js dépend de ce module)
}
/** Autres données de recette effacées avec ce bac à sable (#172 : puits). */
const _parts = [];
function registerSandboxPart(p) { _parts.length = 0; _parts.push(p); }
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED;
  const st = conn().prepare(`${verb} village_crops${all ? '' : ' WHERE user_id = ?'}`);
  const args = all ? [] : [uid];
  return verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Ouvert seulement en recette : un éventuel mode public n'ouvre rien (aucun stock réel n'existe). */
function open(userId) { try { const a = previews.access(KEY, userId); return a.allowed && a.sandbox; } catch (_) { return false; } }
function _must(userId) { if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'crops_off'); }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM crop_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  const plants = {};
  for (const p of PLANTS) plants[p.id] = { ...DEFAULTS.plants[p.id], ...(d.plants?.[p.id] ?? {}) };
  return { speed: d.speed ?? DEFAULTS.speed, plants, well: { ...DEFAULTS.well, ...(d.well ?? {}) }, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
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
    for (const [k, label] of [['minutes', 'minutes'], ['water', 'seaux'], ['min', 'récolte min'], ['max', 'récolte max']]) {
      if (x?.[k] !== undefined) cur[k] = int(x[k], LIMITS[k], `${p.names.fr} : ${label}`);
    }
    if (cur.min > cur.max) throw new VillageError(400, `${p.names.fr} : récolte min ≤ max.`, 'bad_setting');
  }
  if (input.well?.enabled !== undefined) {
    if (typeof input.well.enabled !== 'boolean') throw new VillageError(400, 'Puits : ouvert = vrai ou faux.', 'bad_setting');
    next.well.enabled = input.well.enabled;
  }
  if (input.well?.minutes !== undefined) next.well.minutes = int(input.well.minutes, LIMITS.wellMinutes, 'Puits : minutes');
  if (input.well?.qty !== undefined) next.well.qty = int(input.well.qty, LIMITS.wellQty, 'Puits : seaux par remontée');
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

// ── Stock de recette ─────────────────────────────────────────────────────────────

const stockOf = userId => Object.fromEntries(previews.stock(KEY, userId).map(r => [r.item, r.qty]));
function _debit(userId, item, req, kind, code, message) {
  if (!((stockOf(userId)[item] ?? 0) > 0)) throw new VillageError(409, message, code);
  previews.adjustStock(KEY, userId, item, -1, { kind, idem: `${kind}:${req}` });
}

/** Kit de recette (admin) : graines de TEST pour un compte listé ; aucun stock réel. */
function giveKit(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  if (!open(uid)) throw new VillageError(400, 'Ce compte n\'est pas dans la recette des cultures (🧪 Avant-premières → crops).', 'not_listed');
  db.runTransaction(() => { for (const [item, qty] of Object.entries(KIT)) previews.inject(KEY, uid, item, qty, { actor, note: 'kit de recette #171' }); });
  return { userId: uid, kit: KIT };
}

/** Graines trouvées par la créature de RECETTE (#170) : ajoutées une fois au stock de test du même compte, s'il est en recette. */
function onTestLoot(userId, loot, ref) {
  if (!open(userId)) return 0;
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
  waterGiven: r.water_given, grownMs: r.grown_ms, sinceMs: r.since_ms, plantedMs: r.planted_ms });
const _rand = n => require('crypto').randomInt(n);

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
  return village.operate(userId, 'crop_plant', body, opts, ({ scope, req, state, st, now }) => {
    if (!state.parcels.some(x => x.px === at.px && x.py === at.py)) throw new VillageError(409, 'Cette parcelle ne t\'appartient pas.', 'not_owned');
    if (state.stage !== 'developing') throw new VillageError(409, 'Construis d\'abord ta maison principale.', 'house_required');
    if (!Grid.parcelFree(st, state.buildings, at)) throw new VillageError(409, 'Un bâtiment occupe cette parcelle.', 'parcel_built');
    if (active(scope, userId).some(x => x.px === at.px && x.py === at.py)) throw new VillageError(409, 'Une culture pousse déjà ici.', 'crop_here');
    const s = settings(), c = s.plants[p.id];
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'Les cultures viennent d\'être réglées : vérifie avant de planter.', 'crop_changed');
    if (!c.enabled) throw new VillageError(409, 'Cette plante est en pause.', 'crop_paused');
    _debit(userId, p.seed, req, 'plant', 'no_seed', 'Tu n\'as pas cette graine.');
    const harvest = forage.resource(p.seed).seed.harvest;
    const duration = Math.max(1000, Math.round(c.minutes * 60_000 / s.speed));
    const qty = c.min + _rand(c.max - c.min + 1);   // figé à la plantation : identique sur tous les appareils
    const id = Number(conn().prepare(`INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, at.px, at.py, p.id, p.seed, harvest, qty, duration, c.water, now, now).lastInsertRowid);
    return { payload: { ...at, plant: p.id, test: true }, result: { cropId: id, ...at, plant: p.id } };
  });
}

/**
 * Verse un seau (contrat #172 : le puits crédite `seau_eau`). La pousse acquise est d'abord figée au plafond de
 * l'eau déjà versée : le temps passé sans eau n'est jamais rattrapé, mais rien n'est perdu.
 */
function water(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_water', body, opts, ({ scope, req, now }) => {
    const r = _target(scope, userId, body);
    const s = Grid.cropState(_pub(r), now);
    if (r.water_given >= r.water_needed) throw new VillageError(409, 'Cette culture a assez d\'eau.', 'crop_full');
    _debit(userId, WATER, req, 'water', 'no_water', 'Il te faut un seau d\'eau.');
    conn().prepare('UPDATE village_crops SET water_given = water_given + 1, grown_ms = ?, since_ms = ? WHERE id = ? AND ended_ms IS NULL').run(s.grownMs, now, r.id);
    return { payload: { cropId: r.id, plant: r.plant, test: true }, result: { cropId: r.id, waterGiven: r.water_given + 1 } };
  });
}

function _end(r, how, now) {
  const u = conn().prepare('UPDATE village_crops SET ended_ms = ?, ended = ? WHERE id = ? AND ended_ms IS NULL').run(now, how, r.id);
  if (u.changes !== 1) throw new VillageError(409, 'Cette culture n\'est plus là : vue actualisée.', 'crop_gone');
}

function harvest(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_harvest', body, opts, ({ scope, now }) => {
    const r = _target(scope, userId, body);
    if (Grid.cropState(_pub(r), now).state !== 'ripe') throw new VillageError(409, 'Ce n\'est pas encore mûr.', 'not_ripe');
    _end(r, 'harvest', now);
    previews.adjustStock(KEY, userId, r.harvest, r.yield_qty, { kind: 'harvest', idem: `harvest:${r.id}` });
    return { payload: { cropId: r.id, plant: r.plant, item: r.harvest, qty: r.yield_qty, test: true }, result: { cropId: r.id, item: r.harvest, qty: r.yield_qty } };
  });
}

/** Déterre une culture pas encore mûre : graine et eau versée rendues, seul le temps est perdu. */
function uproot(userId, body = {}, opts = {}) {
  _must(userId);
  return village.operate(userId, 'crop_uproot', body, opts, ({ scope, now }) => {
    const r = _target(scope, userId, body);
    if (Grid.cropState(_pub(r), now).state === 'ripe') throw new VillageError(409, 'C\'est mûr : récolte plutôt !', 'crop_ripe');
    _end(r, 'uproot', now);
    previews.adjustStock(KEY, userId, r.seed, 1, { kind: 'uproot', idem: `uproot:${r.id}` });
    if (r.water_given > 0) previews.adjustStock(KEY, userId, WATER, r.water_given, { kind: 'uproot', idem: `uproot-water:${r.id}` });
    return { payload: { cropId: r.id, plant: r.plant, test: true }, result: { cropId: r.id, seed: r.seed, water: r.water_given } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `crops` de la vue du village ; null = recette fermée pour ce compte (aucun indice). */
function villageView(userId, scope) {
  if (!open(userId)) return null;
  const s = settings();
  const items = { [WATER]: WATER_ITEM };
  for (const id of ITEM_IDS) { const r = forage.resource(id); if (r) items[id] = { id, icon: r.icon, image: r.image, names: r.names, rarity: r.rarity }; }
  return { version: s.version, speed: s.speed, water: WATER, stock: stockOf(userId), items,
    plants: PLANTS.map(p => ({ id: p.id, seed: p.seed, harvest: forage.resource(p.seed).seed.harvest, names: p.names, ...s.plants[p.id],
      durationMs: Math.max(1000, Math.round(s.plants[p.id].minutes * 60_000 / s.speed)) })),
    plots: active(scope, userId).map(_pub), well: require('./well').villageView(userId, scope) };
}

function adminView() {
  const f = previews.settings(KEY), now = Date.now();
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  return {
    feature: f.mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, kit: KIT,
    plants: PLANTS.map(p => ({ id: p.id, name: p.names.fr, seed: p.seed, harvest: forage.resource(p.seed).seed.harvest, rarity: forage.resource(p.seed).rarity, zoneId: forage.resource(p.seed).seed.zoneId })),
    accounts: [...new Set([...f.privateIds, ...(f.mode === 'pilot' ? f.pilotIds : [])])].map(id => ({ id, username: name(id), open: open(id), stock: stockOf(id) })),
    recentWells: require('./well').adminRecent(),
    recent: conn().prepare('SELECT * FROM village_crops ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, username: name(r.user_id), plant: r.plant, px: r.px, py: r.py,
      plantedAt: new Date(r.planted_ms).toISOString(), water: `${r.water_given}/${r.water_needed}`, state: r.ended ?? Grid.cropState(_pub(r), now).state, qty: r.ended === 'harvest' ? r.yield_qty : null })),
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

module.exports = { KEY, WATER, PLANTS, SEEDS, ITEM_IDS, DEFAULTS, KIT, OWNER_DECISIONS, init, registerSandboxPart, applyOwnerDecisions, open, settings, updateSettings, stockOf, giveKit, onTestLoot,
  plant, water, harvest, uproot, villageView, adminView };
