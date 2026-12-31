'use strict';
/**
 * orchard.js — Verger du village : un arbre ou un buisson fruitier permanent par parcelle (#241, GO du propriétaire du 29/12/2026).
 *
 *   - GRAINES : trouvées SEULEMENT en minant. Un jet commun aux deux espèces par bloc ordinaire fini à la main et validé (creatures.ordinaryProgress, même
 *     preuve que les œufs cachés #225 et les sceaux #232), curseur propre : aucun autre tirage n'est lu, décalé ni réduit. Jamais l'Auto-Dig, une bombe, une
 *     rune, la Rage ni un bloc légendaire. Aucun rétro-tirage. La PREMIÈRE graine du compte arrive au plus tard au bloc `firstGuarantee`, une seule fois.
 *   - TERRAIN : une parcelle possédée et sans bâtiment, ou un champ vide (#235) réaffecté. Préparation payée (village.pay) et chronométrée, puis la parcelle
 *     attend une graine. Elle compte comme occupée pour construire ou semer, même drapeau fermé : un arbre n'est jamais recouvert.
 *   - POUSSE : eau au premier cycle seulement (chaque seau couvre une part, comme une culture : pause sans eau, jamais de perte), puis adulte POUR TOUJOURS.
 *   - FRUITS : un seul lot à la fois. Il mûrit après la pousse, puis après chaque récolte ; il attend sans limite de temps et rien ne s'accumule. Aucune
 *     graine rendue, aucun lien avec la Ferme (#227).
 *   - ENGRAIS (#239) : UN au plus, pendant la pousse initiale seulement.
 *   - RETRAIT volontaire et confirmé : le végétal et la préparation sont perdus, jamais le terrain. Refusé si des fruits sont mûrs.
 * CLIMAT (#283) : la pousse et le premier lot de fruits prennent le climat du jour de plantation, chaque lot suivant celui de la récolte précédente (`cycle_fruit_ms`).
 * Durées, eau et rendement FIGÉS à la plantation. L'état vient de VillageGrid.orchardState (temps serveur, hors ligne compris) : aucune écriture différée.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 * DRAPEAU `orchard` (#131) : OFF = ni graine trouvée, ni action ; arbres, stock et parcelles conservés.
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const village   = require('./village');
const weather   = require('./climateEffects');   // #283
const Grid      = require('../public/js/villageGrid');

const conn = () => db.getDb();
const KEY = 'orchard', WATER = 'seau_eau';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const IMG = id => `/assets/creatures/resources/v1/${id}-128.webp`;

/** Espèces. En ajouter une = une ligne ici, ses deux ressources, DEFAULTS.plants et ses images (villageAssets.ORCHARD). `food` : classement pour un futur nourrissage (#161), sans effet. */
const PLANTS = [
  { id: 'nebelis', kind: 'bush', seed: 'graine_nebelis', fruit: 'nebelique', names: N('Nébélis', 'Nebelis', 'Nebelis', 'Nebelis', 'Nebelis') },
  { id: 'eclatier', kind: 'tree', seed: 'graine_eclatier', fruit: 'fruit_eclat', names: N('Éclatier', 'Glintwood', 'Glinsterboom', 'Destellero', 'Scintillero') },
];
const R = (id, food, rarity, icon, color, names) => ({ id, food, rarity, icon, color, category: food === 'seed' ? 'seed' : 'natural', image: IMG(id), names });
const RESOURCES = [
  R('graine_nebelis', 'seed', 'rare', '🌰', '#7d6aa8', N('Graine de nébélis', 'Nebelis seed', 'Nebeliszaad', 'Semilla de nebelis', 'Seme di nebelis')),
  R('nebelique', 'plant', 'peu-commun', '🫐', '#d9d3ea', N('Nébélique', 'Nebelberry', 'Nebelbes', 'Baya de nebelis', 'Bacca di nebelis')),
  R('graine_eclatier', 'seed', 'rare', '🌰', '#d99a35', N('Graine d\'éclatier', 'Glintwood seed', 'Glinsterboomzaad', 'Semilla de destellero', 'Seme di scintillero')),
  R('fruit_eclat', 'plant', 'peu-commun', '🍐', '#e8a83c', N('Fruit d\'éclat', 'Glint fruit', 'Glinstervrucht', 'Fruto de destello', 'Frutto di scintilla')),
];
const BY_ID = new Map(PLANTS.map(p => [p.id, p])), RES = new Map(RESOURCES.map(r => [r.id, Object.freeze(r)]));
const FRUITS = PLANTS.map(p => p.fruit), SEEDS = PLANTS.map(p => p.seed);
const resource = id => RES.get(id) ?? null;

/** Barème de départ (tools/balance/orchard-241-sim.js), réglable au panel. `weight` : part de l'espèce dans le jet commun. */
const DEFAULTS = {
  prepMinutes: 30, recipe: { coins: 250, gems: 0, fragments: 0, materials: { terre_meuble: 5 } },
  drop: { enabled: true, chancePerMillion: 2000, minDepth: 50, firstGuarantee: 500 },
  plants: {
    nebelis:  { enabled: true, weight: 3, water: 1, growMinutes: 360, fruitMinutes: 240, min: 1, max: 2 },
    eclatier: { enabled: true, weight: 2, water: 2, growMinutes: 720, fruitMinutes: 480, min: 1, max: 2 },
  },
};
const LIMITS = { prepMinutes: [1, 1440], chancePerMillion: [0, 100_000], minDepth: [1, 5000], firstGuarantee: [0, 100_000],
  weight: [0, 100], water: [0, 10], growMinutes: [1, 20160], fruitMinutes: [1, 20160], min: [1, 99], max: [1, 99] };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS orchard_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS village_orchards (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      px           INTEGER NOT NULL,
      py           INTEGER NOT NULL,
      prep_ms      INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > prep_ms),
      plant        TEXT,
      version      INTEGER NOT NULL,
      grow_ms      INTEGER,
      fruit_ms     INTEGER,
      yield_min    INTEGER,
      yield_max    INTEGER,
      water_needed INTEGER NOT NULL DEFAULT 0,
      water_given  INTEGER NOT NULL DEFAULT 0 CHECK (water_given >= 0 AND water_given <= water_needed),
      grown_ms     INTEGER NOT NULL DEFAULT 0,
      since_ms     INTEGER,
      planted_ms   INTEGER,
      boost_pct    INTEGER,
      cycle_ms     INTEGER,
      cycles       INTEGER NOT NULL DEFAULT 0,
      ended_ms     INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_orchards_active ON village_orchards (user_id, px, py) WHERE ended_ms IS NULL;
    CREATE TABLE IF NOT EXISTS orchard_finds (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id   INTEGER NOT NULL,
      seed      TEXT    NOT NULL,
      depth     INTEGER NOT NULL,
      exact     INTEGER NOT NULL,
      sure      INTEGER NOT NULL DEFAULT 0,
      block_no  INTEGER NOT NULL,
      season_id INTEGER,
      found_ms  INTEGER NOT NULL,
      seen_ms   INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_orchard_finds_user ON orchard_finds (user_id, id);
    CREATE TABLE IF NOT EXISTS orchard_cursors (
      user_id       INTEGER PRIMARY KEY,
      last_manual   INTEGER NOT NULL,
      last_ordinary INTEGER,
      last_fossil   INTEGER,
      last_depth    INTEGER NOT NULL,
      season_id     INTEGER,
      blocks        INTEGER NOT NULL DEFAULT 0
    );
  `);
  // #244 : bloc source d'une graine, seulement s'il est prouvé (blockProof.js) ; ajouts seuls
  const addCol = (t, col, type = 'TEXT') => { if (!conn().prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === col)) conn().exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${type}`); };
  addCol('orchard_cursors', 'last_types'); addCol('orchard_finds', 'block_id');
  addCol('village_orchards', 'cycle_fruit_ms', 'INTEGER');   // #283 : durée du lot en cours ; NULL = `fruit_ms`, la durée de base figée à la plantation
  _ready = true;
  // Occupée même drapeau fermé : un arbre permanent n'est jamais recouvert
  village.registerOccupancy((scope, userId, st) => (scope === 'real' ? active(userId).map(r => ({ ...Grid.parcelRect(r, st.parcelSize), orchard: true })) : []));
  monuments.registerResourceSource(KEY, () => {   // dès l'ouverture, puis tant qu'un joueur en possède (un OFF ne masque rien)
    if (isPublic()) return RESOURCES;
    const own = conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1');
    return RESOURCES.filter(r => own.get(r.id));
  });
  const origins = require('./resourceOrigins');   // #226
  origins.register('orchard_seeds', 'mining', () => SEEDS);
  origins.register('orchard_fruits', 'crops', () => FRUITS);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Vrai village et vraies cultures (l'eau vient du puits) seulement. */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && require('./crops').scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM orchard_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { prepMinutes: d.prepMinutes ?? DEFAULTS.prepMinutes, recipe: structuredClone(d.recipe ?? DEFAULTS.recipe), drop: { ...DEFAULTS.drop, ...d.drop },
    plants: Object.fromEntries(PLANTS.map(({ id }) => [id, { ...DEFAULTS.plants[id], ...d.plants?.[id] }])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), next = settings();
  const int = (v, k, label) => {
    const [lo, hi] = LIMITS[k], n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  const flag = (v, label) => { if (typeof v !== 'boolean') throw new VillageError(400, `${label} : vrai ou faux.`, 'bad_setting'); return v; };
  if (input.prepMinutes !== undefined) next.prepMinutes = int(input.prepMinutes, 'prepMinutes', 'Préparation (minutes)');
  if (input.recipe !== undefined) next.recipe = village.checkRecipe(input.recipe, 'Préparation du terrain');
  if (input.drop?.enabled !== undefined) next.drop.enabled = flag(input.drop.enabled, 'Graines en minant');
  for (const [k, label] of [['chancePerMillion', 'Chance par bloc (par million)'], ['minDepth', 'Profondeur minimum'], ['firstGuarantee', 'Première graine au plus tard']]) if (input.drop?.[k] !== undefined) next.drop[k] = int(input.drop[k], k, label);
  for (const [id, x] of Object.entries(input.plants ?? {})) {
    const p = BY_ID.get(id), cur = next.plants[id];
    if (!p) throw new VillageError(400, `Plante inconnue : ${String(id).slice(0, 40)}.`, 'bad_plant');
    if (x?.enabled !== undefined) cur.enabled = flag(x.enabled, `${p.names.fr}, ouverte`);
    for (const [k, label] of [['weight', 'part du jet'], ['water', 'seaux'], ['growMinutes', 'minutes de pousse'], ['fruitMinutes', 'minutes entre deux récoltes'], ['min', 'récolte min'], ['max', 'récolte max']]) if (x?.[k] !== undefined) cur[k] = int(x[k], k, `${p.names.fr} : ${label}`);
    if (cur.min > cur.max) throw new VillageError(400, `${p.names.fr} : récolte min ≤ max.`, 'bad_setting');
  }
  const data = s => ({ prepMinutes: s.prepMinutes, recipe: s.recipe, drop: s.drop, plants: s.plants }), changes = {};
  for (const [k, v] of Object.entries(data(next))) if (JSON.stringify(v) !== JSON.stringify(before[k])) changes[k] = { from: before[k], to: v };
  if (Object.keys(changes).length) db.runTransaction(() => {
    conn().prepare(`INSERT INTO orchard_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(data(next)), actor);
    _audit('orchard_settings', changes, actor);
  });
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Graines trouvées en minant ───────────────────────────────────────────────────

/** Un bloc : espèce trouvée ou null. `sure` : première graine garantie, le jet est forcé mais le choix de l'espèce reste le même. */
function roll(s, rand = Math.random, sure = false) {
  const pool = PLANTS.filter(p => s.plants[p.id].enabled && s.plants[p.id].weight > 0);
  if (!pool.length || (rand() * 1_000_000 >= s.drop.chancePerMillion && !sure)) return null;
  let left = rand() * pool.reduce((a, p) => a + s.plants[p.id].weight, 0);
  for (const p of pool) { left -= s.plants[p.id].weight; if (left < 0) return p; }
  return pool[pool.length - 1];
}

/** Après une sauvegarde acceptée. Renvoie les graines reçues : [{ seed, names, image, depth, exact, first }]. */
function onSave(userId, { seasonStats = null, rand = Math.random, nowMs = Date.now() } = {}) {
  if (!open(userId)) return [];
  const s = settings(), creatures = require('./creatures');
  if (!s.drop.enabled || !creatures.ordinaryOpen()) return [];
  return db.runTransaction(() => {
    const c = conn(), cur = c.prepare('SELECT * FROM orchard_cursors WHERE user_id = ?').get(userId), p = creatures.ordinaryProgress(userId, seasonStats, cur, s.drop.minDepth);
    if (p.pending) return [];                                               // bloc manuel pas encore validé : reporté
    const blocks = creatures.antibotHold(userId, nowMs) ? 0 : p.blocks, base = cur?.blocks ?? 0, out = [];
    const snap = require('./blockProof').snapshot(userId, seasonStats);
    c.prepare(`INSERT INTO orchard_cursors (user_id, last_manual, last_ordinary, last_fossil, last_depth, season_id, blocks, last_types) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, last_ordinary = excluded.last_ordinary, last_fossil = excluded.last_fossil,
        last_depth = excluded.last_depth, season_id = excluded.season_id, blocks = excluded.blocks, last_types = excluded.last_types`).run(userId, p.manual, p.ordinary, p.fossil, p.depth, p.season, base + blocks, snap && JSON.stringify(snap));
    let any = !!c.prepare('SELECT 1 FROM orchard_finds WHERE user_id = ? LIMIT 1').get(userId);
    for (let i = 1; i <= blocks; i++) {
      const sure = !any && s.drop.firstGuarantee > 0 && base + i >= s.drop.firstGuarantee, hit = roll(s, rand, sure);
      if (!hit) continue;
      any = true;
      const from = creatures.ordinaryProof(seasonStats, cur, p, snap), blockId = from.block?.id ?? null;   // #244 : même preuve et même profondeur que les œufs
      const depth = Math.max(s.drop.minDepth, p.depth - 1 - blocks + i), exact = blocks === 1 && from.depthExact;   // plusieurs blocs dans la même sauvegarde : profondeur approchée, dite comme telle
      const first = !c.prepare('SELECT 1 FROM orchard_finds WHERE user_id = ? AND seed = ? LIMIT 1').get(userId, hit.seed);
      const id = Number(c.prepare('INSERT INTO orchard_finds (user_id, seed, depth, exact, sure, block_no, season_id, found_ms, seen_ms, block_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(userId, hit.seed, depth, exact ? 1 : 0, sure ? 1 : 0, base + i, p.season, nowMs, first ? null : nowMs, blockId).lastInsertRowid);
      monuments.adjustStock('real', userId, hit.seed, 1, { kind: 'orchard_seed', ref: `orchard_find:${id}` });
      db.logUserEvent(userId, 'orchard_seed_found', { seed: hit.seed, depth, exact, blockId, source: 'mining' });
      out.push({ seed: hit.seed, names: resource(hit.seed).names, image: resource(hit.seed).image, depth, exact, blockId, first });
    }
    return out;
  });
}

/** Premières trouvailles dont la fenêtre n'a pas encore été fermée. `village` : le joueur peut déjà préparer un terrain. */
function discoveries(userId) {
  if (!open(userId)) return [];
  const s = settings(), ready = !!village.landCopy(userId);
  return conn().prepare('SELECT seed, depth, exact, block_id FROM orchard_finds WHERE user_id = ? AND seen_ms IS NULL ORDER BY id').all(userId).map(r => {
    const p = PLANTS.find(x => x.seed === r.seed), it = resource(r.seed);
    return p && { seed: r.seed, plant: p.names, kind: p.kind, names: it.names, image: it.image.replace('-128', '-256'), rarity: it.rarity, depth: r.depth, exact: !!r.exact, blockId: r.block_id ?? null, fruit: resource(p.fruit).names, everyMs: s.plants[p.id].fruitMinutes * 60_000, village: ready };
  }).filter(Boolean);
}
function seen(userId, body = {}) {
  const list = Array.isArray(body.seeds) ? body.seeds.filter(x => SEEDS.includes(x)) : [];
  const up = conn().prepare('UPDATE orchard_finds SET seen_ms = ? WHERE user_id = ? AND seed = ? AND seen_ms IS NULL');
  return { changed: db.runTransaction(() => list.reduce((n, x) => n + up.run(Date.now(), userId, x).changes, 0)) > 0 };
}

// ── Parcelles ────────────────────────────────────────────────────────────────────

let _ready = false;   // tables créées ; sans elles (module non démarré), aucun verger
const active = userId => !_ready ? [] : conn().prepare('SELECT * FROM village_orchards WHERE user_id = ? AND ended_ms IS NULL ORDER BY id').all(userId);
/** Verger sur cette parcelle ? Interrogé par les cultures avant de semer. */
const occupies = (userId, at) => active(userId).some(r => r.px === at.px && r.py === at.py);
const _pub = r => ({ id: r.id, px: r.px, py: r.py, prepMs: r.prep_ms, readyMs: r.ready_ms, plant: r.plant, growMs: r.grow_ms, fruitMs: r.cycle_fruit_ms ?? r.fruit_ms, min: r.yield_min, max: r.yield_max, waterNeeded: r.water_needed, waterGiven: r.water_given,
  grownMs: r.grown_ms, sinceMs: r.since_ms, boostPct: r.boost_pct ?? 0, cycleMs: r.cycle_ms, cycles: r.cycles });
const _cryptoRand = n => require('crypto').randomInt(n);
let _rand = _cryptoRand;
/** Tests : récoltes déterministes. */
const _setRand = fn => { _rand = fn || _cryptoRand; };
const yieldOf = (c, rand = _rand) => c.min + rand(c.max - c.min + 1);

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'orchard_off');
  return village.operate(userId, `orchard_${kind}`, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'orchard_off');
    return fn(ctx);
  });
}
/** Parcelle de verger visée, relue DANS la transaction, avec son état. */
function _target(userId, body, now) {
  const r = active(userId).find(x => x.id === Number(body.orchardId));
  if (!r) throw new VillageError(409, 'Ce verger n\'est plus là : vue actualisée.', 'orchard_gone');
  return { r, st: Grid.orchardState(_pub(r), now) };
}
const _one = n => { if (n !== 1) throw new VillageError(409, 'Ce verger a changé : vue actualisée.', 'orchard_gone'); };
function _debit(userId, item, req, kind, code, message) {
  if (!((monuments.stockOf('real', userId)[item] ?? 0) > 0)) throw new VillageError(409, message, code);
  monuments.adjustStock('real', userId, item, -1, { kind, ref: String(req) });
}
const _version = (body, s) => { if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'Le verger vient d\'être réglé : vérifie avant de confirmer.', 'orchard_changed'); };

/** Durée d'une étape lancée maintenant, sous le climat du jour (#283). */
const _time = (userId, plant, ms, now = Date.now()) => weather.timed(userId, 'plants', plant, ms, now);

/** Affecte une parcelle libre (ou un champ vide) au verger : coût débité, échéance figée. */
function prepare(userId, body = {}, opts = {}) {
  const px = Number(body.px), py = Number(body.py);
  if (!Number.isSafeInteger(px) || !Number.isSafeInteger(py)) throw new VillageError(400, 'Parcelle invalide.', 'bad_parcel');
  return _op(userId, 'prepare', body, opts, ({ scope, stockKey, req, state, st, now }) => {
    if (!state.parcels.some(x => x.px === px && x.py === py)) throw new VillageError(409, 'Cette parcelle ne t\'appartient pas.', 'not_owned');
    if (state.stage !== 'developing') throw new VillageError(409, 'Construis d\'abord ta maison principale.', 'house_required');
    if (!Grid.parcelFree(st, state.buildings, { px, py })) throw new VillageError(409, 'Un bâtiment occupe cette parcelle.', 'parcel_built');
    if (occupies(userId, { px, py })) throw new VillageError(409, 'Cette parcelle est déjà un verger.', 'orchard_here');
    if (conn().prepare("SELECT 1 FROM village_crops WHERE scope = 'real' AND user_id = ? AND px = ? AND py = ? AND ended_ms IS NULL").get(userId, px, py)) throw new VillageError(409, 'Une culture pousse déjà ici.', 'crop_here');
    const s = settings();
    _version(body, s);
    const paid = village.pay(scope, userId, stockKey, s.recipe, req), readyMs = now + s.prepMinutes * 60_000;
    const field = conn().prepare("DELETE FROM village_fields WHERE scope = 'real' AND user_id = ? AND px = ? AND py = ?").run(userId, px, py).changes === 1;   // champ vide réaffecté
    const id = Number(conn().prepare('INSERT INTO village_orchards (user_id, px, py, prep_ms, ready_ms, version) VALUES (?, ?, ?, ?, ?, ?)').run(userId, px, py, now, readyMs, s.version).lastInsertRowid);
    return { payload: { orchardId: id, px, py, readyMs, ...(field ? { field: true } : {}) }, cost: s.recipe, result: { orchardId: id, px, py, readyMs }, paid };
  });
}

function plant(userId, body = {}, opts = {}) {
  const p = BY_ID.get(String(body.plant ?? ''));
  if (!p) throw new VillageError(400, 'Plante inconnue.', 'bad_plant');
  return _op(userId, 'plant', body, opts, ({ req, now }) => {
    const { r, st } = _target(userId, body, now), s = settings(), c = s.plants[p.id];
    if (r.plant) throw new VillageError(409, 'Un végétal pousse déjà ici.', 'orchard_here');
    if (st.state !== 'ready') throw new VillageError(409, 'Le terrain n\'est pas encore prêt.', 'orchard_wait');
    _version(body, s);
    if (!c.enabled) throw new VillageError(409, 'Cette plante est en pause.', 'crop_paused');
    if (weather.stale(userId, body.climate, now)) throw new VillageError(409, ...weather.STALE);
    const grow = _time(userId, p.id, c.growMinutes * 60_000, now), fruit = _time(userId, p.id, c.fruitMinutes * 60_000, now);
    _debit(userId, p.seed, req, 'orchard_plant', 'no_seed', 'Tu n\'as pas cette graine.');
    _one(conn().prepare(`UPDATE village_orchards SET plant = ?, version = ?, grow_ms = ?, fruit_ms = ?, cycle_fruit_ms = ?, yield_min = ?, yield_max = ?, water_needed = ?, since_ms = ?, planted_ms = ? WHERE id = ? AND ended_ms IS NULL AND plant IS NULL`)
      .run(p.id, s.version, grow.ms, fruit.plainMs, fruit.pct ? fruit.ms : null, c.min, c.max, c.water, now, now, r.id).changes);
    return { payload: { orchardId: r.id, plant: p.id, ...weather.stamp(grow) }, result: { orchardId: r.id, plant: p.id } };
  });
}

/** Un seau, pendant la pousse initiale seulement ; la pousse acquise est figée au plafond de l'eau déjà versée, comme pour une culture. */
function water(userId, body = {}, opts = {}) {
  return _op(userId, 'water', body, opts, ({ req, now }) => {
    const { r, st } = _target(userId, body, now);
    if (!r.plant || st.adult || r.water_given >= r.water_needed) throw new VillageError(409, 'Il a assez d\'eau.', 'crop_full');
    _debit(userId, WATER, req, 'orchard_water', 'no_water', 'Il te faut un seau d\'eau.');
    _one(conn().prepare('UPDATE village_orchards SET water_given = water_given + 1, grown_ms = ?, since_ms = ? WHERE id = ? AND ended_ms IS NULL AND water_given = ?').run(st.grownMs, now, r.id, r.water_given).changes);
    return { payload: { orchardId: r.id, plant: r.plant }, result: { orchardId: r.id, waterGiven: r.water_given + 1 } };
  });
}

/** Un engrais au plus, pendant la pousse initiale : même effet que sur une culture (#239), jamais sur les fruits. */
function fertilize(userId, body = {}, opts = {}) {
  const compost = require('./compost');
  if (!compost.open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'compost_off');
  return _op(userId, 'fertilize', body, opts, ({ req, now }) => {
    const { r, st } = _target(userId, body, now), cs = compost.settings();
    if (body.version !== undefined && body.version !== cs.version) throw new VillageError(409, 'L\'engrais vient d\'être réglé : vérifie avant de l\'utiliser.', 'compost_changed');
    if (r.boost_pct != null) throw new VillageError(409, 'Il a déjà reçu son engrais.', 'orchard_fed');
    if (!r.plant || st.adult) throw new VillageError(409, 'L\'engrais ne sert que pendant la pousse.', 'orchard_grown');
    if (st.state !== 'growing') throw new VillageError(409, 'Arrose d\'abord.', 'crop_dry');
    const f = Grid.fertilized(Grid.orchardYoung(_pub(r)), cs.boostPct, now);
    if (!f.useful) throw new VillageError(409, 'C\'est presque fini : un engrais ne changerait rien.', 'crop_soon');
    _debit(userId, compost.FERTILIZER.id, req, 'orchard_fertilize', 'no_fertilizer', 'Il te faut un engrais.');
    _one(conn().prepare('UPDATE village_orchards SET boost_pct = ?, grown_ms = ?, since_ms = ? WHERE id = ? AND ended_ms IS NULL AND boost_pct IS NULL').run(f.next.boostPct, f.next.grownMs, f.next.sinceMs, r.id).changes);
    const out = { orchardId: r.id, boostPct: cs.boostPct, beforeMs: f.beforeMs, afterMs: f.afterMs };
    return { payload: { ...out, plant: r.plant }, result: out };
  });
}

/** Récolte le lot mûr : le végétal reste, un nouveau lot commence maintenant. */
function harvest(userId, body = {}, opts = {}) {
  return _op(userId, 'harvest', body, opts, ({ now }) => {
    const { r, st } = _target(userId, body, now), p = BY_ID.get(r.plant);
    if (!p || st.state !== 'ripe') throw new VillageError(409, 'Les fruits ne sont pas encore mûrs.', 'not_ripe');
    const qty = yieldOf({ min: r.yield_min, max: r.yield_max }), next = _time(userId, r.plant, r.fruit_ms, now);
    _one(conn().prepare('UPDATE village_orchards SET cycle_ms = ?, cycle_fruit_ms = ?, cycles = cycles + 1 WHERE id = ? AND ended_ms IS NULL AND cycles = ?').run(now, next.pct ? next.ms : null, r.id, r.cycles).changes);
    monuments.adjustStock('real', userId, p.fruit, qty, { kind: 'orchard_harvest', ref: `orchard:${r.id}:${r.cycles + 1}` });
    require('./grimoire').act(userId, 'harvest', now);   // #292 : morceau de page
    const out = { orchardId: r.id, item: p.fruit, qty, cycle: r.cycles + 1, nextMs: now + next.ms };
    return { payload: { ...out, plant: r.plant, ...weather.stamp(next) }, result: out };
  });
}

/** Retire le verger de la parcelle : végétal et préparation perdus, terrain gardé et libre. */
function remove(userId, body = {}, opts = {}) {
  return _op(userId, 'remove', body, opts, ({ now }) => {
    const { r, st } = _target(userId, body, now);
    if (st.state === 'ripe') throw new VillageError(409, 'Des fruits sont mûrs : récolte-les d\'abord.', 'crop_ripe');
    _one(conn().prepare('UPDATE village_orchards SET ended_ms = ? WHERE id = ? AND ended_ms IS NULL').run(now, r.id).changes);
    return { payload: { orchardId: r.id, px: r.px, py: r.py, plant: r.plant, cycles: r.cycles }, result: { orchardId: r.id, px: r.px, py: r.py } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Espèces que ce compte connaît : graine déjà trouvée ou possédée, fruit possédé, plant en place. */
function known(userId, own = monuments.stockOf('real', userId)) {
  const found = new Set(conn().prepare('SELECT DISTINCT seed FROM orchard_finds WHERE user_id = ?').all(userId).map(r => r.seed)), planted = new Set(active(userId).map(r => r.plant));
  return PLANTS.filter(p => found.has(p.seed) || own[p.seed] > 0 || own[p.fruit] > 0 || planted.has(p.id));
}
/** Fruits encore inconnus : une recette qui en demande n'est pas montrée. */
function unknownFruits(userId) {
  const own = monuments.stockOf('real', userId), ids = new Set((open(userId) ? known(userId, own) : []).map(p => p.fruit));
  return FRUITS.filter(f => !ids.has(f) && !(own[f] > 0));
}

/** Bloc `orchard` de la vue du village ; null = fermé pour ce compte. Fermé avec un verger en place : `closed`, la carte continue de le montrer. Le détail d'une espèce jamais trouvée n'est pas envoyé. */
function villageView(userId) {
  const closed = !open(userId), plots = active(userId).map(r => { const t = !closed && r.plant ? _time(userId, r.plant, r.fruit_ms) : null; return { ..._pub(r), ...(t?.pct ? { nextFruitMs: t.ms, plainFruitMs: t.plainMs } : {}) }; });
  if (closed && !plots.length) return null;
  const s = settings(), own = monuments.stockOf('real', userId), uses = require('./crops').usesOf(userId), list = known(userId, own);
  return { closed, version: s.version, prepMs: s.prepMinutes * 60_000, recipe: s.recipe, total: PLANTS.length, drop: s.drop.enabled ? { chancePct: s.drop.chancePerMillion / 10_000, minDepth: s.drop.minDepth } : null,
    items: Object.fromEntries(list.flatMap(p => [p.seed, p.fruit]).map(id => { const r = resource(id); return [id, { id, icon: r.icon, image: r.image, names: r.names, rarity: r.rarity }]; })),
    plants: list.map(p => { const c = s.plants[p.id], g = _time(userId, p.id, c.growMinutes * 60_000), f = _time(userId, p.id, c.fruitMinutes * 60_000); return { ...p, family: weather.familyOf(p.id), enabled: c.enabled, water: c.water, growMs: g.ms, fruitMs: f.ms, ...(g.pct ? { plainGrowMs: g.plainMs, plainFruitMs: f.plainMs } : {}), min: c.min, max: c.max, seeds: own[p.seed] ?? 0, fruits: own[p.fruit] ?? 0, uses: uses[p.fruit] ?? [] }; }),
    plots };
}

function adminView() {
  const c = conn(), one = (sql, ...a) => c.prepare(sql).get(...a).n, name = id => db.getUserById(id)?.username ?? `#${id}`, now = Date.now();
  return {
    feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, plants: PLANTS.map(p => ({ id: p.id, name: p.names.fr, kind: p.kind })),
    stats: { plots: one('SELECT COUNT(*) n FROM village_orchards WHERE ended_ms IS NULL'), planted: one('SELECT COUNT(*) n FROM village_orchards WHERE ended_ms IS NULL AND plant IS NOT NULL'), harvests: one('SELECT COALESCE(SUM(cycles), 0) n FROM village_orchards'),
      finds: one('SELECT COUNT(*) n FROM orchard_finds'), finders: one('SELECT COUNT(DISTINCT user_id) n FROM orchard_finds'), sure: one('SELECT COUNT(*) n FROM orchard_finds WHERE sure = 1'), blocks: one('SELECT COALESCE(SUM(blocks), 0) n FROM orchard_cursors') },
    recent: c.prepare('SELECT * FROM village_orchards ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, username: name(r.user_id), px: r.px, py: r.py, plant: r.plant, state: r.ended_ms ? 'retiré' : Grid.orchardState(_pub(r), now).state, cycles: r.cycles, preparedAt: r.prep_ms, plantedAt: r.planted_ms })),
    finds: c.prepare('SELECT * FROM orchard_finds ORDER BY id DESC LIMIT 30').all().map(r => ({ username: name(r.user_id), seed: r.seed, depth: r.depth, exact: !!r.exact, sure: !!r.sure, block: r.block_no, at: r.found_ms })),
  };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue241-orchard-beta-public-2026-12-30',
    note: 'GO du propriétaire du 29/12/2026 (#241 : verger magique, graines exclusivement minières, « bêta réelle après contrôles », « aucun autre GO nécessaire sur le principe ») + politique bêta #139 : verger ouvert à tous les inscrits' },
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
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[verger] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[verger] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, PLANTS, RESOURCES, SEEDS, FRUITS, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, resource, settings, updateSettings, roll, onSave, discoveries, seen, occupies, yieldOf, _setRand, known, unknownFruits,
  prepare, plant, water, fertilize, harvest, remove, villageView, adminView };
