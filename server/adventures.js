'use strict';
/**
 * adventures.js — Aventures de découverte (#188). Réelles pour tous depuis le GO du propriétaire du 27/12/2026 (option A/A).
 *
 *   - AVENTURE : un vrai Digling part explorer sans destination annoncée (2 h). Le serveur RÉSERVE au départ un lieu encore inconnu du compte ;
 *     le recueillir au retour le fait découvrir, une seule fois, garanti. Ni butin, ni XP. Plus aucun lieu libre = départ refusé, sans débit.
 *   - UN SEUL MOTEUR : une aventure est une ligne `kind = 'adventure'` des expéditions (creatureExplore.js) : même stamina, même horloge, hors
 *     ligne compris, même clé de requête, et jamais en même temps qu'une expédition, un combat ou une séance au camp.
 *   - EXPÉDITION : celle du jeu (30 min, #205), dans un lieu connu ; les lieux découverts s'ajoutent aux destinations des expéditions ordinaires.
 *   - Un lieu découvert l'est pour tout le compte et pour toujours : fermer un lieu dans le panel suspend ses expéditions, sans rien retirer.
 *     Un lieu ajouté au catalogue ou rouvert redevient découvrable aussitôt : tout est recalculé à chaque lecture.
 *   - NIVIKO peut partir à l'aventure (décision du 28/12/2026) ; ses expéditions ordinaires sont celles de tous (#229), son monde exclusif reste sur sa fiche.
 *   - ESSAI du 26/12 : ses lignes (`adventure_places` de portée « sandbox », `adventure_runs`, `adventure_diglings`) restent en base, jamais lues
 *     ni converties. L'essai rapide isolé (#219) est `adventure_trial` (activityTrials.js).
 */
const crypto    = require('crypto');
const db        = require('./db');
const viewCache = require('./viewCache');
const previews  = require('./previews');
const explore   = require('./creatureExplore');
const climate   = require('./climate');
const weather   = require('./climateEffects');   // #283
const { PLACES, UNKNOWN, byId } = require('./adventureData');

const { ExploreError } = explore;
const conn = () => db.getDb();
const KEY = 'adventures', MIN = 60_000;
/**
 * Barème réel (réversible, panel) : 2 h (ticket), ⚡40 sur 100 : le même effort par heure de sortie que l'expédition de 30 min à ⚡10 (#205).
 * `extraMinutesPerPlace` : allongement par lieu déjà découvert (0 = durée fixe).
 */
const DEFAULTS = { adventureMinutes: 120, extraMinutesPerPlace: 0, adventureCost: 40 };
const LIMITS = { adventureMinutes: [1, 10_080], extraMinutesPerPlace: [0, 1440], adventureCost: [0, 100] };
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

/** À appeler après creatureExplore.init() (colonne `kind`). */
function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS adventure_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS adventure_places (
      scope         TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id       INTEGER NOT NULL,
      place_id      TEXT    NOT NULL,
      discovered_ms INTEGER NOT NULL,
      run_uuid      TEXT    NOT NULL,
      seen_ms       INTEGER,
      PRIMARY KEY (scope, user_id, place_id)
    );
  `);
  // Aventure récupérée pendant un retour arrière du code (qui ignore `kind`) : la découverte n'est jamais perdue
  conn().prepare(`INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid)
    SELECT 'real', user_id, zone_id, claimed_ms, uuid FROM creature_explorations WHERE kind = 'adventure' AND status = 'claimed'`).run();
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor ?? null);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Toujours réel (privé/pilote : comptes listés) : l'essai isolé a son propre drapeau. */
function allowed(userId) { const a = previews.access(KEY, userId); return a.allowed && a.reason !== 'test'; }
function _must(userId) { if (!allowed(userId)) throw new ExploreError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

const settings = () => viewCache.once('adventures.settings', _readSettings);   // #140
function _readSettings() {
  const r = conn().prepare('SELECT * FROM adventure_settings WHERE id = 1').get(), d = _json(r?.data, {});
  return { ...DEFAULTS, ...Object.fromEntries(Object.keys(DEFAULTS).filter(k => Number.isSafeInteger(d[k])).map(k => [k, d[k]])),
    closed: (Array.isArray(d.closed) ? d.closed : []).filter(byId), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** `closed` : lieux fermés (ni découverte, ni expédition) ; les découvertes déjà faites sont conservées. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const was = settings(), pick = s => ({ ...Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, s[k]])), closed: [...s.closed].sort() }), next = pick(was);
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (input[k] !== undefined) {
    if (!Number.isSafeInteger(input[k]) || input[k] < lo || input[k] > hi) throw new ExploreError(400, `${k} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    next[k] = input[k];
  }
  if (input.closed !== undefined) {
    if (!Array.isArray(input.closed) || !input.closed.every(byId)) throw new ExploreError(400, 'Lieux fermés : liste de lieux à découvrir connus.', 'bad_place');
    next.closed = [...new Set(input.closed)].sort();
  }
  if (JSON.stringify(pick(was)) === JSON.stringify(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO adventure_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(JSON.stringify(next), actor);
    _audit('adventure_settings', { from: pick(was), to: next }, actor);
  });
  return { changed: true };
}

// ── Lieux ────────────────────────────────────────────────────────────────────────

const _found = uid => new Map(conn().prepare("SELECT * FROM adventure_places WHERE scope = 'real' AND user_id = ?").all(uid).map(r => [r.place_id, r]));
/** Lieux découverts et ouverts d'un compte : ils s'ajoutent aux destinations de ses expéditions ordinaires. */
function openPlaces(userId) {
  if (!allowed(userId)) return [];
  const found = _found(userId), { closed } = settings();
  return PLACES.filter(p => found.has(p.id) && !closed.includes(p.id));
}
/** Où en est le compte : lieux connus, lieux qu'une aventure peut encore réserver, et raison d'un blocage. */
function _state(uid, s) {
  const found = _found(uid), reserved = new Set(conn().prepare("SELECT zone_id FROM creature_explorations WHERE user_id = ? AND kind = 'adventure' AND status = 'away'").all(uid).map(r => r.zone_id));
  const start = explore.startZones(), known = [...start, ...PLACES.filter(p => found.has(p.id))];
  const unknown = PLACES.filter(p => !found.has(p.id) && (!s.closed.includes(p.id) || reserved.has(p.id))), free = unknown.filter(p => !reserved.has(p.id));
  return { found, start, known, free, total: known.length + unknown.length, blocked: free.length ? null : unknown.length ? 'all_reserved' : 'all_discovered' };
}
const _adventureMs = (s, foundCount) => (s.adventureMinutes + s.extraMinutesPerPlace * foundCount) * MIN;
/**
 * #253 — ce qu'il faut pour choisir QUI envoie : niveau, espèce, régime, bonus déjà compris dans son butin, durée de SA sortie, monde exclusif. Aucune chance
 * calculée ici : `finds` et `tables` viennent des tables du tirage.
 */
const _facts = (c, sp, uuid, view, x) => { const t = explore.tripFacts(uuid, x); return { level: c.level ?? 1, rarity: c.rarity ?? sp.rarity ?? 'commun', type: sp.typeId ?? null, no: c.publicId ?? `#${c.serial}`, species: sp.names,
  tripMs: t.ms, ...(t.weatherPct ? { plainMs: t.plainMs, weatherPct: t.weatherPct } : {}), bonus: t.bonus, ...(t.gear ? { gear: t.gear } : {}), xp: t.xp, ...(t.long ? { long: { ...t.long, readyInMs: view?.current ? 0 : view?.long?.readyInMs ?? 0 } } : {}), ...(view?.world ? { world: view.world.id, worldInMs: view.current ? 0 : view.world.staminaReadyInMs, worldXp: view.world.xp } : {}) }; };
/** #283 — durée d'une découverte pour CE Digling aujourd'hui. */
const _advTime = t => ({ advMs: t.ms, ...(t.pct ? { advPct: t.pct } : {}) });
const _pub = p => ({ id: p.id, icon: p.icon, names: p.names, descriptions: p.descriptions, image: p.image, thumb: p.thumb });

const _typeId = row => require('./creatures').speciesView(row.species_id, false).typeId;

// ── Actions du joueur ────────────────────────────────────────────────────────────

/** Départ à l'aventure : destination choisie et réservée par le serveur, stamina débitée, dans une transaction. Même clé = même sortie. */
function depart(userId, body = {}, { rand = n => crypto.randomInt(0, n) } = {}) {
  _must(userId);
  return explore.creatureOp(userId, 'adventure', body, ({ row, nowMs }) => {
    if (row.test) throw new ExploreError(409, 'Un Digling d\'essai ne part pas en découverte.', 'test_creature');
    const m = explore.modeOf(row);
    if (!m.mode) throw new ExploreError(409, 'Les explorations sont en pause.', 'explore_closed');
    explore.assertFree(row.uuid, nowMs);
    if (weather.stale(userId, body.climate, nowMs)) throw new ExploreError(409, ...weather.STALE);
    const s = settings(), st = _state(userId, s);
    if (st.blocked) throw new ExploreError(409, st.blocked === 'all_discovered' ? 'Tous les lieux sont découverts.' : 'Tes découvertes en cours visent déjà les derniers lieux.', st.blocked);
    const place = st.free[rand(st.free.length)], baseMs = _adventureMs(s, st.found.size), time = weather.trip(userId, 'discovery', _typeId(row), baseMs, baseMs, nowMs), durationMs = time.ms, ends = nowMs + durationMs, uuid = crypto.randomUUID();
    explore.spendForTrip(row, s.adventureCost, nowMs, ends);
    const params = { mode: 'adventure', durationMinutes: baseMs / MIN, staminaCost: s.adventureCost, version: s.version, ...weather.stamp(time), ...climate.freeze(row, nowMs) };   // #279
    conn().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
      VALUES (?, ?, ?, 0, 'adventure', ?, ?, ?, ?, '{}', ?)`).run(uuid, userId, row.uuid, place.id, nowMs, ends, s.adventureCost, JSON.stringify(params));
    return { payload: { exploration: uuid, durationMinutes: params.durationMinutes, staminaCost: s.adventureCost }, result: { exploration: uuid, endsAt: new Date(ends).toISOString() } };
  });
}
/** Aventure récupérée (creatureExplore.claim, dans sa transaction) : le lieu réservé devient connu, même si le drapeau a été coupé entre-temps. */
function discover(userId, run, nowMs) {
  conn().prepare("INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid) VALUES ('real', ?, ?, ?, ?)").run(userId, run.zone_id, nowMs, run.uuid);
  const p = byId(run.zone_id);
  return p ? _pub(p) : null;
}
/** Fenêtre de découverte lue (sur n'importe quel appareil). */
function seen(userId, body = {}) {
  _must(userId);
  const now = Date.now(), done = markSeen(userId, String(body.placeId ?? ''), now);
  require('./tripHistory').placeSeen(userId, body.placeId ?? '', now);   // #259 : la fiche de retour ne le répète pas
  return { seen: done };
}
function markSeen(userId, placeId, nowMs) { return conn().prepare("UPDATE adventure_places SET seen_ms = ? WHERE scope = 'real' AND user_id = ? AND place_id = ? AND seen_ms IS NULL").run(nowMs, userId, placeId).changes === 1; }

// ── Vues ─────────────────────────────────────────────────────────────────────────

const _own = uid => conn().prepare("SELECT uuid FROM creatures WHERE scope = 'real' AND owner_id = ? AND test = 0 AND retired_at IS NULL ORDER BY hatched_at, uuid").all(uid).map(r => r.uuid);

/** #253 — noms et images des ressources des lieux connus (les blocs de mine : catalogue du navigateur). */
function _itemsOf(places, worlds) {
  const info = explore.itemInfo(), ids = new Set([...places.map(p => p.table), ...worlds.flatMap(w => w.zones)].filter(Boolean).flatMap(t => [...t.rewards, ...(t.forage ? [...t.forage.items, ...t.forage.seeds] : [])]).map(r => r.item));
  return Object.fromEntries([...ids].filter(id => info[id]).map(id => [id, info[id]]));
}
/** Vue du joueur : seulement les lieux connus, leurs butins et le nombre total ; rien ne révèle un lieu mystère. */
const playerView = userId => viewCache.during(() => { const v = _playerView(userId); return { ...v, items: _itemsOf(v.places, v.worlds) }; });   // #252
function _playerView(userId) {
  _must(userId);
  const creatures = require('./creatures'), training = require('./training');
  const now = Date.now(), s = settings(), st = _state(userId, s), x = explore.settings(), finds = {}, worlds = {}, advMs = _adventureMs(s, st.found.size);
  const diglings = _own(userId).map(uuid => {
    const c = creatures.creature(uuid), sp = creatures.speciesView(c.speciesId, false), view = explore.creatureState({ uuid }, userId, { nowMs: now, s: x });
    const rest = explore.restOf(uuid, s.adventureCost, now), camp = training.busyMs(uuid, now), pts = view?.mode === 'normal' ? training.seedBonus(uuid) : 0, diet = `${sp.diet ? `${sp.diet.id}/${sp.diet.detail ?? ''}` : ''}${pts ? `+${pts}` : ''}`;   // #227 : le niveau change la chance de graine
    if (view?.mode === 'normal') finds[diet] ??= Object.fromEntries(view.zones.map(z => [z.id, { rewards: z.rewards, build: z.build ?? null, forage: z.forage ?? null }]));   // mêmes chances pour un même régime et un même bonus de niveau
    if (view?.world) worlds[view.world.id] ??= { id: view.world.id, icon: view.world.icon, names: view.world.names, rules: view.world.rules, daily: view.world.daily, zones: view.world.zones };   // #253 : lieux exclusifs, à part
    return { id: uuid, ..._facts(c, sp, uuid, view, x), ..._advTime(weather.trip(userId, 'discovery', sp.typeId, advMs, advMs, now)), names: c.nickname ? { fr: c.nickname } : sp.names, image: sp.image, icon: sp.icon, facing: sp.facing ?? 'left', variant: c.variant ?? 'normal', resonance: c.resonance ?? 'normal', diet, dietNames: sp.diet?.names ?? null,
      ordinary: view?.mode === 'normal', stamina: rest.stamina, staminaMax: rest.staminaMax, adventureInMs: rest.state === 'tired' ? rest.readyInMs : 0,
      expeditionInMs: view?.mode === 'normal' && !view.current ? view.staminaReadyInMs : 0, campMs: camp, inCave: explore.inCave(uuid), health: climate.health(uuid, now),
      run: view?.current ? { uuid: view.current.uuid, kind: view.current.kind ?? 'expedition', ...(view.current.cart ? { long: true } : {}), placeId: view.current.zoneId, ...(view.current.zoneId && !st.known.some(p => p.id === view.current.zoneId) ? { place: _pub(explore.zoneById(view.current.zoneId) ?? UNKNOWN) } : {}), durationMs: view.current.durationMs, leftMs: view.current.leftMs } : null };
  });
  return { mode: previews.playerMode(KEY, userId), nowMs: now, unknown: UNKNOWN,
    rules: { adventureMs: _adventureMs(s, st.found.size), adventureCost: s.adventureCost, expeditionMs: x.normal.durationMinutes * MIN, expeditionCost: x.normal.staminaCost, regenPerHour: x.normal.staminaRegenPerHour },
    climate: climate.view(userId, now), known: st.known.length, total: st.total, blocked: st.blocked, seedSeries: explore.seedSeries(userId, x), finds, diglings, worlds: Object.values(worlds), diets: require('./creatureForage').dietList(), types: _types(diglings), bags: (() => { try { const v = require('./leather').creaturesView(userId); return v && { items: v.items.filter(i => i.owned > 0) }; } catch (_) { return null; } })(),   // #256
    carts: (() => { try { return require('./sawmill').creaturesView(userId); } catch (_) { return null; } })(),   // #281 : carrioles et règles des récoltes longues, null = rien
    places: st.known.map(p => { const f = st.found.get(p.id); return { ..._pub(p), table: explore.placeTable(p, x), closed: s.closed.includes(p.id), discoveredMs: f?.discovered_ms ?? null, isNew: !!f && f.seen_ms == null }; }) };
}
const _types = list => { const own = new Set(list.map(d => d.type)); return require('./creatures').types().filter(t => own.has(t.id)).map(t => ({ id: t.id, icon: t.icon, names: t.names })); };
/** Résumé pour l'entrée des pages Diglings et Maison ; null = fermé pour ce compte. */
function summary(userId) {
  if (!allowed(userId)) return null;
  const now = Date.now(), s = settings(), st = _state(userId, s);
  const runs = conn().prepare("SELECT ends_ms FROM creature_explorations WHERE user_id = ? AND kind = 'adventure' AND status = 'away' ORDER BY ends_ms").all(userId), out = runs.filter(r => r.ends_ms > now);
  return { image: UNKNOWN.thumb, known: st.known.length, total: st.total, blocked: st.blocked, adventureMs: _adventureMs(s, st.found.size), adventureCost: s.adventureCost,
    found: [...st.found.values()].filter(r => r.seen_ms == null && byId(r.place_id)).length, back: runs.length - out.length, away: out.length, nextMs: out.length ? out[0].ends_ms - now : null };
}

/** #253 — ressources rapportées par au moins un lieu ouvert à ce joueur : les ateliers mènent au bon lieu quand il en manque. null = Exploration fermée. */
function findable(userId) {
  if (!allowed(userId)) return null;
  const x = explore.settings(), out = new Set();
  for (const p of [...explore.startZones(x), ...openPlaces(userId)]) { const t = explore.placeTable(p, x); if (t) for (const e of [...t.rewards, ...(t.build ? t.build.items : []), ...(t.forage ? [...t.forage.items, ...t.forage.seeds] : [])]) out.add(e.item); }
  return [...out];
}

// ── Administration ───────────────────────────────────────────────────────────────

function adminView() {
  const s = settings(), now = Date.now(), name = id => db.getUserById(id)?.username ?? `#${id}`, res = require('./monuments').resources(), r = id => res.get(id)?.names?.fr ?? id;
  const found = Object.fromEntries(conn().prepare("SELECT place_id, COUNT(*) n FROM adventure_places WHERE scope = 'real' GROUP BY place_id").all().map(x => [x.place_id, x.n]));
  const x = explore.settings(), loot = p => [...(x.forage.public.tables[p.id] ?? []), ...(x.harvest.build.tables[p.id] ?? [])].map(e => `${r(e.item)} ${e.min}–${e.max}`).join(', ');
  return { feature: previews.settings(KEY).mode, settings: s, defaults: DEFAULTS, limits: LIMITS,
    places: PLACES.map(p => ({ id: p.id, name: p.names.fr, icon: p.icon, closed: s.closed.includes(p.id), found: found[p.id] ?? 0, loot: loot(p) })),
    recent: conn().prepare("SELECT * FROM creature_explorations WHERE kind = 'adventure' ORDER BY id DESC LIMIT 30").all().map(e => ({ username: name(e.user_id), place: byId(e.zone_id)?.names.fr ?? e.zone_id,
      status: e.status === 'away' && now >= e.ends_ms ? 'back' : e.status, startedAt: new Date(e.started_ms).toISOString(), endsAt: new Date(e.ends_ms).toISOString() })) };
}

// ── Ouverture réelle (une fois) ──────────────────────────────────────────────────

/**
 * GO du propriétaire du 27/12/2026 (#188, option A/A) : aventures réelles pour tous, graines en cultures, autres ressources en alchimie, rien repris
 * de l'essai. Appliquée une fois ; un OFF fait au panel est respecté.
 */
const REAL_OPENING = { id: 'issue188-adventures-real-2026-12-28',
  note: 'GO du propriétaire du 27/12/2026 (#188, option A/A) : aventures réelles pour tous les inscrits avec leurs vrais Diglings, lieux découverts permanents, graines en cultures et ressources en alchimie ; rien repris de l\'essai' };
function applyRealOpening(d = REAL_OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = ['private', 'pilot', 'test'].includes(s.mode) || (s.mode === 'off' && s.updatedAt == null);
      if (open) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [KEY]: open ? 'public' : `inchangé (${s.mode})` };
      _audit('owner_decision', { id: d.id, old: s.mode, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_adventures', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[aventures] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[aventures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, DEFAULTS, LIMITS, REAL_OPENING, init, allowed, settings, updateSettings, openPlaces, depart, discover, seen, markSeen, playerView, summary, findable, adminView, applyRealOpening };
