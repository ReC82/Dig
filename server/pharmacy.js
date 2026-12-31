'use strict';
/**
 * pharmacy.js — Pharmacie du village et remèdes des Diglings malades (#279, GO du propriétaire du 30/12/2026). Maladies : server/climate.js.
 *
 *   - BÂTIMENT `pharmacie` (type « pharmacy », 2×2) : placement et coût du moteur commun (server/village.js), un seul, sans niveau.
 *   - REMÈDES : trois, chacun pour trois maladies (`treats`) — neuf stocks à surveiller auraient été pénibles. En séparer un = une ligne dans REMEDIES et DEFAULTS.
 *   - INGRÉDIENTS : nature ordinaire et matériaux courants de la mine. Jamais une graine, une ressource rare ou exclusive, une gemme ni une monnaie (`isIngredient`,
 *     vérifié aussi au panel). Le remède de la Nature ne demande rien qu'un Digling Nature soit seul à rapporter.
 *   - PRÉPARATION : un lot à la fois, possible d'avance, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et unique. Coût,
 *     quantité, durée et version FIGÉS au lancement. Au plus `maxOwned` de chaque remède.
 *   - SOIN : volontaire, immédiat, même Pharmacie absente. Remède retiré et maladie close dans la même transaction ; Digling en forme, mauvais remède ou stock vide
 *     = refus sans débit. Ni énergie, ni XP, ni force : seulement la maladie. La guérison gratuite (climate.js) existe toujours.
 *   - DRAPEAU `climates` : OFF = ni construction, ni lot, ni soin ; bâtiments, lots et stocks conservés.
 */
const db        = require('./db');
const climate   = require('./climate');
const forage    = require('./creatureForage');
const monuments = require('./monuments');
const village   = require('./village');

const conn = () => db.getDb();
const KEY = 'pharmacy', TYPE = 'pharmacie', KIND = 'pharmacy';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const R = (id, file, icon, color, treats, names) => ({ id, category: 'refined', rarity: 'commun', icon, color, image: `/assets/village/v1/${file}-256.webp`, treats, names });
const REMEDIES = [
  R('baume_tempere', 'remedy-balm', '🧴', '#d9834a', ['fournaise', 'gel', 'brouillard'], N('Baume tempéré', 'Temperate balm', 'Milde balsem', 'Bálsamo templado', 'Balsamo temperato')),
  R('sirop_rosee', 'remedy-syrup', '🍶', '#3fa88f', ['cendres', 'secheresse', 'calme'], N('Sirop de rosée', 'Dew syrup', 'Dauwsiroop', 'Jarabe de rocío', 'Sciroppo di rugiada')),
  R('onguent_pierre', 'remedy-ointment', '🏺', '#b08a4a', ['maree', 'brumes', 'fremissement'], N('Onguent de pierre', 'Stone ointment', 'Steenzalf', 'Ungüento de piedra', 'Unguento di pietra')),
];
const BY_ID = new Map(REMEDIES.map(r => [r.id, r]));
const _r = (minutes, output, materials) => ({ enabled: true, minutes, output, materials });
/** Barème de départ (tools/balance/climate-279-sim.js), réglable au panel. */
const DEFAULTS = { maxOwned: 5, recipes: {
  baume_tempere:  _r(10, 1, { herbes: 2, argile: 2 }),
  sirop_rosee:    _r(10, 1, { roseau: 2, charbon: 2 }),    // roseaux : tout Digling en rapporte des Rives du lac
  onguent_pierre: _r(10, 1, { baies: 2, argile: 3 }),
} };
const LIMITS = { maxOwned: [1, 100], minutes: [1, 1440], output: [1, 10], material: [1, 1000] };
const MINED = new Set(['bois', 'pierre', 'terre_meuble', 'gres', 'argile', 'granite', 'charbon']);
const isIngredient = id => { const r = forage.resource(id); return MINED.has(id) || (!!r && r.food !== 'seed' && r.rarity !== 'rare'); };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS pharmacy_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS pharmacy_batches (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      remedy       TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pharmacy_batches_active ON pharmacy_batches (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_user ON pharmacy_batches (user_id, id);
  `);
  village.registerKindGate(KIND, uid => (uid ? open(uid) : climate.isPublic()));
  // Au catalogue commun dès l'ouverture, puis tant qu'un joueur en possède (un OFF ne masque rien)
  monuments.registerResourceSource(KEY, () => { const on = climate.isPublic(); return REMEDIES.filter(r => on || conn().prepare('SELECT 1 FROM inventory_stock WHERE item = ? LIMIT 1').get(r.id)); });
  require('./resourceOrigins').register(KEY, 'crafting', () => REMEDIES.map(r => r.id));   // #226
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Climats ouverts à ce compte, et vrai village. */
function open(userId) { try { return climate.open(userId) && village.access(userId)?.scope === 'real'; } catch (_) { return false; } }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM pharmacy_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {});
  return { maxOwned: d.maxOwned ?? DEFAULTS.maxOwned, recipes: Object.fromEntries(REMEDIES.map(({ id }) => [id, structuredClone({ ...DEFAULTS.recipes[id], ...d.recipes?.[id] })])),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = (m, code = 'bad_setting') => { throw new VillageError(400, m, code); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const before = settings(), next = { maxOwned: before.maxOwned, recipes: structuredClone(before.recipes) };
  const int = (v, [lo, hi], label) => { if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${label} : entier entre ${lo} et ${hi}.`); return v; };
  if (input.maxOwned !== undefined) next.maxOwned = int(input.maxOwned, LIMITS.maxOwned, 'Remèdes au plus');
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const r = BY_ID.get(id); if (!r) bad(`Remède inconnu : ${String(id).slice(0, 40)}.`, 'bad_recipe');
    const cur = next.recipes[id], label = r.names.fr;
    if (x?.enabled !== undefined) { if (typeof x.enabled !== 'boolean') bad(`${label} : ouvert = vrai ou faux.`); cur.enabled = x.enabled; }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    if (x?.output !== undefined) cur.output = int(x.output, LIMITS.output, `${label} : remèdes par lot`);
    if (x?.materials !== undefined) {
      if (!x.materials || typeof x.materials !== 'object' || Array.isArray(x.materials) || !Object.keys(x.materials).length) bad(`${label} : il faut au moins un ingrédient.`, 'bad_recipe');
      for (const [m, q] of Object.entries(x.materials)) {
        if (!isIngredient(m)) bad(`${label} : « ${String(m).slice(0, 40)} » refusé. Ressources courantes seulement (jamais de graine, de ressource rare, de gemme ni de monnaie).`, 'bad_material');
        int(q, LIMITS.material, `${label} : ${m}`);
      }
      cur.materials = village.checkRecipe({ materials: x.materials }, label).materials;
    }
  }
  for (const { id, names } of REMEDIES) if (next.recipes[id].output > next.maxOwned) bad(`${names.fr} : pas plus de remèdes par lot que le maximum possédé.`);
  const changes = {};
  if (next.maxOwned !== before.maxOwned) changes.maxOwned = { from: before.maxOwned, to: next.maxOwned };
  for (const { id } of REMEDIES) if (JSON.stringify(next.recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: next.recipes[id] };
  if (Object.keys(changes).length) db.runTransaction(() => {
    conn().prepare(`INSERT INTO pharmacy_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('pharmacy_settings', JSON.stringify(changes), actor);
  });
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Préparation ──────────────────────────────────────────────────────────────────

const active = userId => conn().prepare('SELECT * FROM pharmacy_batches WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;
/** Remèdes possédés : { id: n }. */
function stockOf(userId) { const have = monuments.stockOf('real', userId); return Object.fromEntries(REMEDIES.map(r => [r.id, have[r.id] ?? 0])); }

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'pharmacy_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'pharmacy_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ta Pharmacie.', 'pharmacy_required');
    return fn(ctx, active(userId));
  });
}
/** Lance un lot. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const r = BY_ID.get(String(body.remedy ?? ''));
  if (!r) throw new VillageError(400, 'Remède inconnu.', 'bad_recipe');
  return _op(userId, 'pharmacy_start', body, opts, ({ scope, stockKey, req, now }, cur) => {
    if (cur) throw new VillageError(409, 'Un remède est déjà en préparation.', 'pharmacy_busy');
    const s = settings(), x = s.recipes[r.id];
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    if (stockOf(userId)[r.id] + x.output > s.maxOwned) throw new VillageError(409, `Au plus ${s.maxOwned} de ce remède.`, 'pharmacy_full');
    const cost = { coins: 0, gems: 0, fragments: 0, materials: x.materials }, paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + x.minutes * 60_000;
    const id = Number(conn().prepare('INSERT INTO pharmacy_batches (user_id, remedy, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, r.id, x.output, JSON.stringify(x.materials), s.version, now, readyMs).lastInsertRowid);
    const result = { batchId: id, remedy: r.id, qty: x.output, readyMs };
    return { payload: { ...result, version: s.version }, cost, result, paid };
  });
}
/** Range le remède prêt dans l'inventaire : une seule fois, même depuis deux appareils. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'pharmacy_collect', body, opts, ({ now }, cur) => {
    const gone = () => new VillageError(409, 'Ce remède a déjà été récupéré.', 'pharmacy_empty');
    if (!cur || (body.batchId !== undefined && body.batchId !== cur.id)) throw gone();
    if (now < cur.ready_ms) throw new VillageError(409, 'Le remède n\'est pas encore prêt.', 'pharmacy_wait');
    if (conn().prepare('UPDATE pharmacy_batches SET collected_ms = ? WHERE id = ? AND collected_ms IS NULL').run(now, cur.id).changes !== 1) throw gone();
    monuments.adjustStock('real', userId, cur.remedy, cur.qty, { kind: 'pharmacy', ref: `pharmacy:${cur.id}` });
    const out = { batchId: cur.id, remedy: cur.remedy, qty: cur.qty };
    return { payload: out, result: { ...out, owned: stockOf(userId)[cur.remedy] } };
  });
}

// ── Soin ─────────────────────────────────────────────────────────────────────────

const _of = climateId => REMEDIES.find(r => r.treats.includes(climateId)) ?? null;
/** Remède d'une maladie ; `userId` : avec le nombre possédé. */
const remedyFor = (climateId, userId = null) => { const r = _of(climateId); return r && { id: r.id, names: r.names, image: r.image, icon: r.icon, ...(userId ? { owned: stockOf(userId)[r.id] } : {}) }; };
/** Soigne un Digling malade avec le remède de SA maladie (`remedy` facultatif : refusé s'il ne convient pas). Atomique et idempotent (clé de requête). */
function heal(userId, body = {}) {
  const explore = require('./creatureExplore'), { ExploreError } = explore;
  if (!open(userId)) throw new ExploreError(404, 'Fonctionnalité indisponible.', 'pharmacy_off');
  return explore.creatureOp(userId, 'heal', body, ({ row, nowMs }) => {
    const ill = climate.sickRow(row.uuid, nowMs); if (!ill) throw new ExploreError(409, 'Ce Digling est déjà en forme.', 'not_sick');
    const r = _of(ill.climate);
    if (body.remedy !== undefined && body.remedy !== r?.id) throw new ExploreError(409, 'Ce remède ne soigne pas cette maladie.', 'wrong_remedy');
    if (!r || stockOf(userId)[r.id] < 1) throw new ExploreError(409, 'Il te manque le bon remède.', 'no_remedy');
    if (!climate.cure(ill, r.id, nowMs)) throw new ExploreError(409, 'Ce Digling est déjà en forme.', 'not_sick');
    monuments.adjustStock('real', userId, r.id, -1, { kind: 'pharmacy_heal', ref: `heal:${ill.exploration_id}` });
    const out = { creature: row.uuid, healed: true, climate: ill.climate, remedy: r.id, left: stockOf(userId)[r.id] };
    return { payload: { climate: ill.climate, remedy: r.id, exploration: ill.exploration_id }, result: out };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const _built = userId => !!conn().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ? LIMIT 1").get(userId, TYPE);
/** Résumé pour les écrans des Diglings : stocks et Pharmacie construite ou non. null = fermée pour ce compte. */
const summary = userId => (open(userId) ? { type: TYPE, built: _built(userId), owned: stockOf(userId) } : null);
/** Bloc `pharmacy` de la vue du village ; null = fermée pour ce compte. */
function villageView(userId) {
  if (!open(userId)) return null;
  const s = settings(), j = active(userId), own = stockOf(userId), ids = REMEDIES.flatMap(r => Object.keys(s.recipes[r.id].materials)), cs = climate.settings();
  const sick = conn().prepare("SELECT climate, COUNT(*) n FROM climate_rolls r JOIN creatures c ON c.uuid = r.creature_uuid WHERE r.user_id = ? AND r.sick = 1 AND r.ended_ms IS NULL AND r.until_ms > ? AND c.owner_id = r.user_id AND c.retired_at IS NULL GROUP BY climate").all(userId, Date.now());
  return { type: TYPE, version: s.version, maxOwned: s.maxOwned, climate: climate.view(userId),
    remedies: REMEDIES.map(({ treats, ...r }) => ({ ...r, ...s.recipes[r.id], owned: own[r.id], sick: sick.filter(x => treats.includes(x.climate)).reduce((a, x) => a + x.n, 0),
      treats: treats.map(c => ({ climate: c, names: climate.byId(c).ill, type: climate.publicOf(c, cs).type })) })),
    sources: require('./ragePotionCraft').sourcesFor(userId, ids), resources: Object.fromEntries(ids.map(k => [k, forage.resource(k)]).filter(x => x[1]).map(([k, r]) => [k, { names: r.names, image: r.image }])),
    job: j ? { id: j.id, remedy: j.remedy, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}
function adminView() {
  const one = (sql, ...a) => conn().prepare(sql).get(...a).n;
  return { settings: settings(), defaults: DEFAULTS, limits: LIMITS, remedies: REMEDIES.map(r => ({ id: r.id, name: r.names.fr, treats: r.treats.map(c => climate.byId(c).ill.fr) })),
    ingredients: [...MINED, ...forage.RESOURCES.filter(r => isIngredient(r.id)).map(r => r.id)],
    stats: { buildings: one("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?", TYPE), made: one('SELECT COALESCE(SUM(qty), 0) n FROM pharmacy_batches WHERE collected_ms IS NOT NULL'),
      stock: one(`SELECT COALESCE(SUM(qty), 0) n FROM inventory_stock WHERE item IN (${REMEDIES.map(() => '?').join(',')})`, ...REMEDIES.map(r => r.id)) } };
}

module.exports = { KEY, TYPE, KIND, REMEDIES, DEFAULTS, LIMITS, init, open, isIngredient, settings, updateSettings, stockOf, start, collect, remedyFor, heal, summary, villageView, adminView };
