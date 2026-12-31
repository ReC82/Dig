'use strict';
/**
 * ragePotionCraft.js — fabrication des potions de Rage I / II / III et des Potions de Force (#242) et de Dextérité (#275) dans l'Atelier d'alchimie (#228, GO du propriétaire du 28/12/2026).
 *
 *   - AUCUN second moteur : mêmes potions, durées, stock et règles que server/rage.js (classées, jamais d'œuf fossile). Ce module
 *     ne fait qu'ajouter une origine au stock ; le bâtiment est l'Atelier d'alchimie de server/alchemy.js, dont les catalyseurs ne changent pas.
 *   - RECETTES : ressources NATURELLES seulement (expéditions, cultures), jamais de pièces, gemmes, fragments, graines ni matériaux de la mine : une
 *     potion reste impossible à acheter (propriétaire, 25/12/2026), même par le détour de la boutique de matériaux. Vérifié aussi au panel.
 *   - FABRICATION : un lot à la fois, tout débité au lancement, échéance serveur (hors ligne compris), récupération volontaire et unique. Coût, durée
 *     et version figés au lancement ; le lot garde sa durée si le barème change.
 *   - PRUDENCE (les blocs d'une potion comptent au classement) : `maxOwned` potions de chaque sorte au plus, lot compris, et `dailyMax` potions lancées
 *     par jour (Bruxelles). Une potion de palier déjà gagnée n'est jamais retirée ni refusée.
 *   - `potion_crafts` est le journal des entrées fabriquées (`stock_after`) : la contrainte d'origine du journal des potions (rage.js)
 *     interdit « fabrication » et la modifier demanderait de reconstruire la table. Stock = somme de ce journal + lots récupérés.
 *   - OUVERT si `rage_potions` (réel), `rage` et `alchemy` le sont pour ce compte. Un OFF conserve lots et potions ; recette en pause : lot récupérable.
 */
const db       = require('./db');
const forage   = require('./creatureForage');
const origins  = require('./resourceOrigins');
const previews = require('./previews');
const rage     = require('./rage');
const village  = require('./village');
const force    = require('./forcePotion');
const dexterity = require('./dexterityPotion');
const alchemy  = require('./alchemy');

const conn = () => db.getDb();
const { VillageError } = village;
/** Potions préparées ici, dans l'ordre d'affichage ; `force` (#242) et `dexterity` (#275) ne sont proposées qu'aux comptes où leur drapeau est ouvert. */
const POTIONS = [...rage.POTIONS, force.POTION, dexterity.POTION];
const GATED = { [force.POTION.id]: force, [dexterity.POTION.id]: dexterity };
const offered = (id, userId) => !GATED[id] || GATED[id].open(userId);
const BY_ID = new Map(POTIONS.map(p => [p.id, p]));
const image = id => `/assets/rage/${id}-128.webp`;

/** Barème de départ (tools/balance/rage-potions-228-sim.js), réglable au panel. */
const DEFAULTS = {
  maxQty: 3, maxOwned: 5, dailyMax: 6,
  recipes: {
    rage_1: { enabled: true, minutes: 10, materials: { baies: 6, herbes: 6 } },
    rage_2: { enabled: true, minutes: 20, materials: { baies: 4, herbes: 6, viande: 2, croc: 1 } },
    rage_3: { enabled: true, minutes: 40, materials: { herbes: 8, viande: 4, corne: 1, ble: 3 } },
    force:  { enabled: true, minutes: 10, materials: { herbes: 4, viande: 2 } },
    dexterity: { enabled: true, minutes: 10, materials: { herbes: 3, insectes: 2 } },
  },
  // #242 : dégâts ajoutés à chaque coup, durée, profondeur déjà atteinte une fois pour la préparer (tools/balance/force-potion-242-sim.js)
  force: { damage: 5, secs: 30, minDepth: 150 },
  dexterity: { secs: 30 },   // #275 (tools/balance/dexterity-potion-275-sim.js)
};
const LIMITS = { maxQty: [1, 20], maxOwned: [1, 100], dailyMax: [1, 200], minutes: [1, 1440], material: [1, 1000], force: { damage: [0.5, 20], secs: [5, 300], minDepth: [0, 100_000] }, dexterity: { secs: [5, 300] } };
const FORCE_LABELS = { damage: 'Force : dégâts par coup', secs: 'Force : durée (s)', minDepth: 'Force : profondeur requise' };
const GLOBALS = { maxQty: 'Potions par lot', maxOwned: 'Potions de chaque sorte au plus', dailyMax: 'Potions lancées par jour' };
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
/** Ingrédient admis : ressource naturelle qui n'est pas une graine. */
const isIngredient = id => { const r = forage.resource(id); return !!r && r.food !== 'seed'; };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS potion_craft_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS potion_crafts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER,
      stock_after  INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_potion_crafts_active ON potion_crafts (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_potion_crafts_user ON potion_crafts (user_id, started_ms);
    CREATE TRIGGER IF NOT EXISTS trg_potion_crafts_once BEFORE UPDATE ON potion_crafts
      WHEN old.collected_ms IS NOT NULL OR new.user_id IS NOT old.user_id OR new.item IS NOT old.item OR new.qty IS NOT old.qty OR new.cost IS NOT old.cost
        OR new.started_ms IS NOT old.started_ms OR new.ready_ms IS NOT old.ready_ms
      BEGIN SELECT RAISE(ABORT, 'Un lot de potions ne change que par sa récupération, une fois (#228)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_potion_crafts_no_delete BEFORE DELETE ON potion_crafts
      BEGIN SELECT RAISE(ABORT, 'Lots de potions conservés (#228)'); END;
  `);
  origins.register('rage_potions', 'crafting', () => POTIONS.map(p => p.id));   // #226 : potions visibles dans l'inventaire (lecture seule)
  origins.registerOwned('rage_potions', uid => {
    const own = rage.potionAccess(uid) ? rage.stockOf(uid) : {};
    return POTIONS.filter(p => own[p.id]).map(p => ({ item: p.id, qty: own[p.id], names: p.names, image: image(p.id), icon: p.icon, rarity: null }));
  });
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

function open(userId) {
  try { return rage.potionAccess(userId) && alchemy.open(userId) && village.access(userId)?.scope === 'real'; } catch (_) { return false; }
}
/** Ouvert à tous les inscrits ? (point « nouveau » #164) */
const isPublic = () => { try { return [rage.KEY, rage.POTIONS_KEY, alchemy.KEY].every(k => previews.settings(k).mode === 'public'); } catch (_) { return false; } };

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM potion_craft_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {}, out = {};
  for (const k of Object.keys(GLOBALS)) out[k] = d[k] ?? DEFAULTS[k];
  out.recipes = Object.fromEntries(POTIONS.map(({ id }) => [id, structuredClone({ ...DEFAULTS.recipes[id], ...(d.recipes?.[id] ?? {}) })]));
  for (const k of ['force', 'dexterity']) out[k] = { ...DEFAULTS[k], ...(d[k] ?? {}) };
  return { ...out, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), next = { recipes: structuredClone(before.recipes), force: { ...before.force }, dexterity: { ...before.dexterity } };
  const int = (v, [lo, hi], label) => {
    const n = Number(v);
    if (v === null || v === '' || typeof v === 'boolean' || !Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    return n;
  };
  for (const [k, label] of Object.entries(GLOBALS)) next[k] = input[k] !== undefined ? int(input[k], LIMITS[k], label) : before[k];
  for (const [id, x] of Object.entries(input.recipes ?? {})) {
    const p = BY_ID.get(id);
    if (!p) throw new VillageError(400, `Potion inconnue : ${String(id).slice(0, 40)}.`, 'bad_item');
    const cur = next.recipes[id], label = p.names.fr;
    if (x?.enabled !== undefined) {
      if (typeof x.enabled !== 'boolean') throw new VillageError(400, `${label} : ouverte = vrai ou faux.`, 'bad_setting');
      cur.enabled = x.enabled;
    }
    if (x?.minutes !== undefined) cur.minutes = int(x.minutes, LIMITS.minutes, `${label} : minutes`);
    if (x?.materials !== undefined) {
      if (!x.materials || typeof x.materials !== 'object' || Array.isArray(x.materials) || !Object.keys(x.materials).length) throw new VillageError(400, `${label} : une potion demande des ressources.`, 'bad_recipe');
      const mats = {};
      for (const [m, q] of Object.entries(x.materials)) {
        if (!isIngredient(m)) throw new VillageError(400, `${label} : « ${String(m).slice(0, 40)} » refusé. Ressources d'expédition ou de culture seulement (jamais de monnaie, de graine ni de matériau de la mine).`, 'bad_material');
        mats[m] = int(q, LIMITS.material, `${label} : ${m}`);
      }
      cur.materials = village.checkRecipe({ materials: mats }, label).materials;
    }
  }
  for (const [k, v] of Object.entries(input.force ?? {})) {
    if (!FORCE_LABELS[k]) throw new VillageError(400, `Réglage inconnu : ${String(k).slice(0, 40)}.`, 'bad_setting');
    if (k !== 'damage') { next.force[k] = int(v, LIMITS.force[k], FORCE_LABELS[k]); continue; }
    const n = typeof v === 'boolean' || v === '' || v === null ? NaN : Number(v), [lo, hi] = LIMITS.force.damage;
    if (!(n >= lo && n <= hi) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-9) throw new VillageError(400, `${FORCE_LABELS.damage} : entre ${lo} et ${hi}, deux décimales au plus.`, 'bad_setting');
    next.force.damage = n;
  }
  for (const [k, v] of Object.entries(input.dexterity ?? {})) {
    if (k !== 'secs') throw new VillageError(400, `Réglage inconnu : ${String(k).slice(0, 40)}.`, 'bad_setting');
    next.dexterity.secs = int(v, LIMITS.dexterity.secs, 'Dextérité : durée (s)');
  }
  if (next.maxQty > next.maxOwned) throw new VillageError(400, 'Potions par lot : pas plus que le maximum possédé.', 'bad_setting');
  const changes = {};
  for (const k of Object.keys(GLOBALS)) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  for (const k of ['force', 'dexterity']) if (JSON.stringify(next[k]) !== JSON.stringify(before[k])) changes[`${k}_effect`] = { from: before[k], to: next[k] };
  for (const { id } of POTIONS) if (JSON.stringify(next.recipes[id]) !== JSON.stringify(before.recipes[id])) changes[id] = { from: before.recipes[id], to: next.recipes[id] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO potion_craft_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
      conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('potion_craft_settings', JSON.stringify(changes), actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Fabrication ──────────────────────────────────────────────────────────────────

const active = userId => conn().prepare('SELECT * FROM potion_crafts WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;
/** Potions lancées aujourd'hui (jour de Bruxelles). */
const launchedToday = (userId, now) => conn().prepare('SELECT COALESCE(SUM(qty), 0) n FROM potion_crafts WHERE user_id = ? AND started_ms >= ?')
  .get(userId, require('./creatureExplore').brusselsDay(now).startMs).n;

function _op(userId, kind, body, opts, fn) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
    if (!ctx.state.buildings.some(b => b.kind === alchemy.KIND)) throw new VillageError(409, 'Construis d\'abord ton Atelier d\'alchimie.', 'alchemy_required');
    return fn(ctx, active(userId));
  });
}

/** Lance un lot. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  const p = BY_ID.get(String(body.item ?? '')), qty = body.qty ?? 1;
  return _op(userId, 'potion_start', body, opts, ({ scope, stockKey, req, now }, cur) => {
    if (!p || !offered(p.id, userId)) throw new VillageError(400, 'Potion inconnue.', 'bad_item');
    const s = settings(), x = s.recipes[p.id];
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
    if (cur) throw new VillageError(409, 'Une potion est déjà en préparation.', 'potion_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!x.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    if (p.id === force.POTION.id && rage.provenDepth(userId) < s.force.minDepth) throw new VillageError(409, `Descends d'abord une fois à ${s.force.minDepth} m.`, 'potion_depth');
    if ((rage.stockOf(userId)[p.id] ?? 0) + qty > s.maxOwned) throw new VillageError(409, `Au plus ${s.maxOwned} potions de cette sorte.`, 'potion_full');
    if (launchedToday(userId, now) + qty > s.dailyMax) throw new VillageError(409, `Au plus ${s.dailyMax} potions par jour.`, 'potion_daily');
    const materials = Object.fromEntries(Object.entries(x.materials).map(([k, q]) => [k, q * qty])), cost = { coins: 0, gems: 0, fragments: 0, materials };
    const paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + x.minutes * 60_000 * qty;
    const id = Number(conn().prepare('INSERT INTO potion_crafts (user_id, item, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, p.id, qty, JSON.stringify(materials), s.version, now, readyMs).lastInsertRowid);
    return { payload: { craftId: id, item: p.id, qty, readyMs, version: s.version }, cost, result: { craftId: id, item: p.id, qty, readyMs }, paid };
  });
}

/** Range le lot prêt dans le stock de potions : une seule fois, même depuis deux appareils. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'potion_collect', body, opts, ({ now }, cur) => {
    if (!cur || (body.craftId !== undefined && body.craftId !== cur.id)) throw new VillageError(409, 'Ce lot a déjà été récupéré.', 'potion_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'La potion n\'est pas encore terminée.', 'potion_wait');
    const owned = rage.addCrafted(userId, cur.item, cur.qty);
    if (conn().prepare('UPDATE potion_crafts SET collected_ms = ?, stock_after = ? WHERE id = ? AND collected_ms IS NULL').run(now, owned, cur.id).changes !== 1) throw new VillageError(409, 'Ce lot a déjà été récupéré.', 'potion_empty');
    return { payload: { craftId: cur.id, item: cur.item, qty: cur.qty }, result: { craftId: cur.id, item: cur.item, qty: cur.qty, owned } };
  });
}

// ── Vue joueur ───────────────────────────────────────────────────────────────────

/** Où trouver un ingrédient (`crops` compte aussi le verger #241, une fois sa plante connue) : lieux ouverts à CE joueur et régimes qui le rapportent (vraies tables), `crops` = se cultive aussi. */
function sourcesFor(userId, ids) {
  const explore = require('./creatureExplore'), crops = require('./crops');
  const grown = new Set(crops.scopeOf(userId, 'real') === 'real' ? crops.PLANTS.filter(p => crops.settings().plants[p.id].enabled).map(p => forage.resource(p.seed).seed.harvest) : []);
  try { const o = require('./orchard'); if (o.open(userId)) for (const p of o.known(userId)) grown.add(p.fruit); } catch (_) { /* verger fermé */ }
  return Object.fromEntries([...new Set(ids)]
    .map(id => [id, { places: explore.sourcesOf(id, userId), crops: grown.has(id) }]));
}

/** Bloc `alchemy.potions` de la vue du village ; null = fermé pour ce compte. */
function villageView(userId, now = Date.now()) {
  if (!open(userId)) return null;
  const s = settings(), own = rage.stockOf(userId), j = active(userId), secs = rage.settings(), F = force.POTION.id;
  const shown = POTIONS.filter(p => offered(p.id, userId) || j?.item === p.id);   // un lot lancé reste visible et récupérable après un OFF
  const effect = p => (p.id === F ? { secs: s.force.secs, damage: s.force.damage, minDepth: s.force.minDepth, locked: rage.provenDepth(userId) < s.force.minDepth } : p.id === dexterity.POTION.id ? { secs: s.dexterity.secs } : { tier: p.tier, secs: secs[`potion${p.tier}Secs`] });
  return { version: s.version, maxQty: s.maxQty, maxOwned: s.maxOwned, dailyMax: s.dailyMax, today: launchedToday(userId, now),
    items: shown.map(p => ({ id: p.id, names: p.names, icon: p.icon, image: image(p.id), ...effect(p), owned: own[p.id] ?? 0, ...s.recipes[p.id] })),
    sources: sourcesFor(userId, shown.flatMap(p => Object.keys(s.recipes[p.id].materials))),
    job: j ? { id: j.id, item: j.item, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView() {
  const c = conn();
  return {
    feature: { rage: previews.settings(rage.KEY).mode, potions: previews.settings(rage.POTIONS_KEY).mode, force: previews.settings(force.KEY).mode, dexterity: previews.settings(dexterity.KEY).mode }, settings: settings(), defaults: DEFAULTS, limits: LIMITS,
    potions: POTIONS.map(p => ({ id: p.id, name: p.names.fr })),
    ingredients: forage.RESOURCES.filter(r => isIngredient(r.id)).map(r => ({ id: r.id, name: r.names.fr })),
    stats: c.prepare('SELECT item, SUM(qty) made, COUNT(DISTINCT user_id) players, SUM(collected_ms IS NULL) running FROM potion_crafts GROUP BY item').all(),
    recent: c.prepare('SELECT * FROM potion_crafts ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, item: r.item, qty: r.qty,
      cost: _json(r.cost, null), startedAt: r.started_ms, readyAt: r.ready_ms, collectedAt: r.collected_ms })),
  };
}

module.exports = { POTIONS, DEFAULTS, LIMITS, init, open, isPublic, isIngredient, settings, updateSettings, start, collect, launchedToday, sourcesFor, villageView, adminView };
