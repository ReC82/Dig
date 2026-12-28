'use strict';
/**
 * adventures.js — Aventures de découverte (#188, demande du propriétaire du 25/12/2026).
 *
 *   - AVENTURE : un Digling part explorer sans destination annoncée (2 h). Le serveur RÉSERVE au départ un lieu encore inconnu du compte ; au
 *     retour ce lieu est découvert, une seule fois, garanti. Aucun autre gain. Plus aucun lieu libre = départ refusé, sans débit.
 *   - EXPÉDITION : récolte dans un lieu CONNU choisi par le joueur (30 min). Le lieu fixe les butins, le régime de l'espèce les filtre (#170).
 *   - Un lieu découvert l'est pour tout le compte et pour toujours : fermer un lieu dans le panel suspend ses expéditions, sans rien retirer.
 *     Un lieu ajouté au catalogue ou rouvert redevient découvrable aussitôt : tout est recalculé à chaque lecture.
 *   - Une sortie à la fois par Digling, aventure ou expédition ; tout est figé au départ, horloge du serveur, hors ligne compris.
 *   - DRAPEAU `adventures` (#131, #139) : TEST gratuit isolé pour tous les inscrits. Le joueur envoie la COPIE de ses Diglings, ou un Digling
 *     prêté. Énergie, lieux et butin d'essai n'existent que dans les tables adventure_* : aucune autre table n'est écrite, le vrai Digling n'est
 *     ni fatigué ni immobilisé. L'ouverture réelle est verrouillée dans previews.js.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const explore   = require('./creatureExplore');
const forage    = require('./creatureForage');
const { PLACES, CATALOG, UNKNOWN, LOAN, resource } = require('./adventureData');

const conn = () => db.getDb();
const KEY = 'adventures', SCOPE = 'sandbox';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MIN = 60_000, COPY = 'essai:', LOAN_ID = 'essai:pret';
const NIVIKO = 'givrelutin';   // #168 : ses expéditions d'hiver seulement
/**
 * Barème d'essai (réversible, panel). Expédition = recette #158/#170 : 30 min, ⚡30, 2 trouvailles, graine 5 %. Aventure : 2 h, ⚡60 sur 100,
 * soit 20 min de repos avant la suivante (+60/h). `extraMinutesPerPlace` : allongement par lieu déjà découvert (0 = durée fixe).
 */
const DEFAULTS = { adventureMinutes: 120, extraMinutesPerPlace: 0, adventureCost: 60, expeditionMinutes: 30, expeditionCost: 30, regenPerHour: 60, finds: 2, seedChancePct: 5 };
const LIMITS = { adventureMinutes: [1, 10_080], extraMinutesPerPlace: [0, 1440], adventureCost: [0, 100], expeditionMinutes: [1, 10_080], expeditionCost: [0, 100], regenPerHour: [1, 10_000], finds: [1, 4], seedChancePct: [0, 100] };
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
const _place = id => PLACES.find(p => p.id === id) ?? null;

let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class AdventureError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS adventure_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS adventure_runs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid         TEXT    NOT NULL UNIQUE,
      scope        TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id      INTEGER NOT NULL,
      kind         TEXT    NOT NULL CHECK (kind IN ('adventure', 'expedition')),
      digling_id   TEXT    NOT NULL,
      place_id     TEXT    NOT NULL,
      request_id   TEXT    NOT NULL,
      status       TEXT    NOT NULL DEFAULT 'away' CHECK (status IN ('away', 'done')),
      started_ms   INTEGER NOT NULL,
      ends_ms      INTEGER NOT NULL,
      stamina_cost INTEGER NOT NULL,
      loot         TEXT    NOT NULL DEFAULT '{}',
      params       TEXT    NOT NULL,
      done_ms      INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_adventure_one ON adventure_runs (scope, user_id, digling_id) WHERE status = 'away';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_adventure_reserved ON adventure_runs (scope, user_id, place_id) WHERE status = 'away' AND kind = 'adventure';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_adventure_req ON adventure_runs (scope, user_id, request_id);
    CREATE TABLE IF NOT EXISTS adventure_places (
      scope         TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      user_id       INTEGER NOT NULL,
      place_id      TEXT    NOT NULL,
      discovered_ms INTEGER NOT NULL,
      run_uuid      TEXT    NOT NULL,
      seen_ms       INTEGER,
      PRIMARY KEY (scope, user_id, place_id)
    );
    CREATE TABLE IF NOT EXISTS adventure_diglings (
      user_id    INTEGER NOT NULL,
      digling_id TEXT    NOT NULL,
      stamina    INTEGER NOT NULL,
      stamina_ms INTEGER NOT NULL,
      PRIMARY KEY (user_id, digling_id)
    );
  `);
  previews.registerSandboxHook(KEY, { count: uid => _sandbox(uid, false), reset: uid => _sandbox(uid, true) });
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor ?? null);
}
/** Essai d'un compte (0 = tous) : sorties, lieux et énergie d'essai comptés ou effacés. */
function _sandbox(uid, reset) {
  const all = uid === previews.SHARED, args = all ? [] : [uid];
  let n = 0;
  for (const t of ['adventure_runs', 'adventure_places', 'adventure_diglings']) {
    const from = `FROM ${t} WHERE ${t === 'adventure_diglings' ? '1 = 1' : `scope = '${SCOPE}'`}${all ? '' : ' AND user_id = ?'}`;
    n += reset ? conn().prepare(`DELETE ${from}`).run(...args).changes : conn().prepare(`SELECT COUNT(*) n ${from}`).get(...args).n;
  }
  return n;
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Essai isolé seulement : la voie réelle n'existe pas encore (publicLocked). */
function allowed(userId) { const a = previews.access(KEY, userId); return a.allowed && a.sandbox; }
function _must(userId) { if (!allowed(userId)) throw new AdventureError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() {
  const r = conn().prepare('SELECT * FROM adventure_settings WHERE id = 1').get(), d = _json(r?.data, {});
  return { ...DEFAULTS, ...Object.fromEntries(Object.keys(DEFAULTS).filter(k => Number.isSafeInteger(d[k])).map(k => [k, d[k]])),
    closed: (Array.isArray(d.closed) ? d.closed : []).filter(_place), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** `closed` : lieux fermés (ni découverte, ni expédition) ; les découvertes déjà faites sont conservées. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const was = settings(), pick = s => ({ ...Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, s[k]])), closed: [...s.closed].sort() }), next = pick(was);
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (input[k] !== undefined) {
    if (!Number.isSafeInteger(input[k]) || input[k] < lo || input[k] > hi) throw new AdventureError(400, `${k} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    next[k] = input[k];
  }
  if (input.closed !== undefined) {
    if (!Array.isArray(input.closed) || !input.closed.every(id => _place(id))) throw new AdventureError(400, 'Lieux fermés : liste de lieux connus.', 'bad_place');
    if (PLACES.filter(p => p.start).every(p => input.closed.includes(p.id))) throw new AdventureError(400, 'Garde au moins un lieu de départ ouvert.', 'no_start_place');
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

const _found = uid => new Map(conn().prepare('SELECT * FROM adventure_places WHERE scope = ? AND user_id = ?').all(SCOPE, uid).map(r => [r.place_id, r]));
const _away = uid => conn().prepare("SELECT * FROM adventure_runs WHERE scope = ? AND user_id = ? AND status = 'away' ORDER BY ends_ms, id").all(SCOPE, uid);

/** Aventures rentrées : le lieu réservé devient connu, une seule fois, daté du retour. À appeler avant toute lecture ou action. */
function _settle(uid, now) {
  if (!conn().prepare("SELECT 1 FROM adventure_runs WHERE scope = ? AND user_id = ? AND status = 'away' AND kind = 'adventure' AND ends_ms <= ?").get(SCOPE, uid, now)) return;
  db.runTransaction(() => {
    for (const r of _away(uid)) {
      if (r.kind !== 'adventure' || r.ends_ms > now) continue;
      conn().prepare("UPDATE adventure_runs SET status = 'done', done_ms = ? WHERE id = ? AND status = 'away'").run(r.ends_ms, r.id);
      conn().prepare('INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid) VALUES (?, ?, ?, ?, ?)').run(SCOPE, uid, r.place_id, r.ends_ms, r.uuid);
    }
  });
}
/** Où en est le compte : lieux connus, lieux qu'une aventure peut encore réserver, et raison d'un blocage. */
function _state(uid, s) {
  const found = _found(uid), away = _away(uid), reserved = new Set(away.filter(r => r.kind === 'adventure').map(r => r.place_id));
  const known = PLACES.filter(p => p.start || found.has(p.id)), unknown = PLACES.filter(p => !p.start && !found.has(p.id) && !s.closed.includes(p.id));
  const free = unknown.filter(p => !reserved.has(p.id));
  return { found, away, known, free, total: known.length + unknown.length, blocked: free.length ? null : unknown.length ? 'all_reserved' : 'all_discovered' };
}

// ── Diglings d'essai ─────────────────────────────────────────────────────────────

/** Copie de chaque Digling éclos du joueur ; un Digling prêté s'il n'en a aucun qui puisse partir (ou tant que le prêté est dehors). */
function _diglings(uid, away) {
  const own = conn().prepare("SELECT uuid, species_id FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL ORDER BY hatched_at, uuid").all(uid)
    .map(r => ({ id: COPY + r.uuid, uuid: r.uuid, speciesId: r.species_id, winter: r.species_id === NIVIKO }));
  const loan = own.every(d => d.winter) || away.some(r => r.digling_id === LOAN_ID);
  return loan ? [{ id: LOAN_ID, uuid: null, speciesId: LOAN.speciesId, winter: false }, ...own] : own;
}
const _dietKey = d => forage.dietKey(creatures.speciesDiet(d.speciesId));
function _stamina(uid, d, s, now) {
  const max = d.uuid ? creatures.creature(d.uuid).staminaMax : LOAN.staminaMax, r = conn().prepare('SELECT stamina, stamina_ms FROM adventure_diglings WHERE user_id = ? AND digling_id = ?').get(uid, d.id);
  return { max, ...explore.staminaAt({ stamina: r?.stamina ?? max, staminaMax: max, staminaMs: r?.stamina_ms ?? now }, s.regenPerHour, now) };
}
const _readyIn = (st, cost, s, now) => (st.value >= cost ? 0 : Math.max(0, Math.ceil((cost - st.value) * 60 * MIN / s.regenPerHour) - (now - st.anchorMs)));

// ── Actions du joueur ────────────────────────────────────────────────────────────

const _forageCfg = s => ({ finds: s.finds, seedChancePct: s.seedChancePct, rarityWeights: forage.DEFAULT_FORAGE.rarityWeights, catalog: CATALOG, tables: Object.fromEntries(PLACES.map(p => [p.id, p.table])) });
const _nothing = (p, f) => !p.rewards.length && !f.items.length && !f.seeds.length;
const _adventureMs = (s, foundCount) => (s.adventureMinutes + s.extraMinutesPerPlace * foundCount) * MIN;

/** Départ. `kind` : adventure (destination choisie et réservée par le serveur) ou expedition (`placeId` connu). Même clé = même sortie. */
function depart(userId, body = {}, { rand = n => crypto.randomInt(0, n) } = {}) {
  _must(userId);
  const req = String(body.requestId ?? ''), kind = body.kind;
  if (!REQ_RE.test(req)) throw new AdventureError(400, 'Clé de requête invalide.', 'bad_request_id');
  if (kind !== 'adventure' && kind !== 'expedition') throw new AdventureError(400, 'Aventure ou expédition ?', 'bad_kind');
  const now = _now(); _settle(userId, now);
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT uuid, kind, digling_id FROM adventure_runs WHERE scope = ? AND user_id = ? AND request_id = ?').get(SCOPE, userId, req);
    if (dup) {
      if (dup.kind !== kind || dup.digling_id !== body.diglingId) throw new AdventureError(409, 'Clé de requête déjà utilisée pour une autre sortie.', 'request_reused');
      return { duplicate: true, run: dup.uuid };
    }
    const s = settings(), st = _state(userId, s), d = _diglings(userId, st.away).find(x => x.id === body.diglingId);
    if (!d) throw new AdventureError(404, 'Digling introuvable.', 'not_found');
    if (d.winter) throw new AdventureError(409, 'Niviko ne part qu\'en expédition d\'hiver.', 'winter_only');
    if (st.away.some(r => r.digling_id === d.id)) throw new AdventureError(409, 'Ce Digling est déjà sorti.', 'already_away');
    let place, loot = {}, durationMs, cost;
    if (kind === 'adventure') {
      if (st.blocked) throw new AdventureError(409, st.blocked === 'all_discovered' ? 'Tous les lieux sont découverts.' : 'Tes aventures en cours visent déjà les derniers lieux.', st.blocked);
      place = st.free[rand(st.free.length)]; durationMs = _adventureMs(s, st.found.size); cost = s.adventureCost;
    } else {
      place = st.known.find(p => p.id === body.placeId);
      if (!place) throw new AdventureError(404, 'Lieu inconnu.', 'unknown_place');
      if (s.closed.includes(place.id)) throw new AdventureError(409, 'Ce lieu est fermé pour le moment.', 'place_closed');
      const cfg = _forageCfg(s), diet = _dietKey(d);
      if (_nothing(place, forage.preview(cfg, place.id, diet))) throw new AdventureError(409, 'Rien pour son régime dans ce lieu.', 'nothing_here');
      loot = explore.rollLoot(place, rand);
      for (const [item, q] of Object.entries(forage.roll(cfg, place.id, diet, rand))) loot[item] = (loot[item] ?? 0) + q;
      durationMs = s.expeditionMinutes * MIN; cost = s.expeditionCost;
    }
    const sta = _stamina(userId, d, s, now);
    if (sta.value < cost) throw new AdventureError(409, 'Ton Digling doit se reposer.', 'tired', { stamina: sta.value, need: cost, readyInMs: _readyIn(sta, cost, s, now) });
    const uuid = crypto.randomUUID(), ends = now + durationMs;
    conn().prepare('INSERT INTO adventure_runs (uuid, scope, user_id, kind, digling_id, place_id, request_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(uuid, SCOPE, userId, kind, d.id, place.id, req, now, ends, cost, JSON.stringify(loot), JSON.stringify({ version: s.version, durationMs, cost }));
    // L'énergie ne remonte qu'à partir du retour
    conn().prepare('INSERT INTO adventure_diglings (user_id, digling_id, stamina, stamina_ms) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, digling_id) DO UPDATE SET stamina = excluded.stamina, stamina_ms = excluded.stamina_ms')
      .run(userId, d.id, sta.value - cost, ends);
    return { duplicate: false, run: uuid };
  });
}

/** Récupère le butin d'essai d'une expédition rentrée, une seule fois ; rejouer renvoie le même butin. */
function claim(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const r = conn().prepare("SELECT * FROM adventure_runs WHERE uuid = ? AND scope = ? AND user_id = ? AND kind = 'expedition'").get(String(body.run ?? ''), SCOPE, userId), now = _now();
    if (!r) throw new AdventureError(404, 'Expédition introuvable.', 'not_found');
    if (r.status === 'away' && now < r.ends_ms) throw new AdventureError(409, 'Pas encore rentré.', 'not_back', { backInMs: r.ends_ms - now });
    const first = conn().prepare("UPDATE adventure_runs SET status = 'done', done_ms = ? WHERE id = ? AND status = 'away'").run(now, r.id).changes === 1;
    return { duplicate: !first, loot: _json(r.loot, {}), place: r.place_id };
  });
}

/** Fenêtre de découverte lue (sur n'importe quel appareil). */
function seen(userId, body = {}) {
  _must(userId);
  return { seen: conn().prepare('UPDATE adventure_places SET seen_ms = ? WHERE scope = ? AND user_id = ? AND place_id = ? AND seen_ms IS NULL').run(_now(), SCOPE, userId, String(body.placeId ?? '')).changes === 1 };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

const _pub = p => ({ id: p.id, icon: p.icon, names: p.names, descriptions: p.descriptions, image: p.image, thumb: p.thumb });
/** Sortie en cours. Une aventure ne dit jamais où elle va. */
function _runView(r, now) {
  return { uuid: r.uuid, kind: r.kind, diglingId: r.digling_id, placeId: r.kind === 'expedition' ? r.place_id : null, durationMs: r.ends_ms - r.started_ms, leftMs: Math.max(0, r.ends_ms - now), back: now >= r.ends_ms };
}

/** Vue du joueur : seulement les lieux connus, leurs butins et le nombre total ; rien ne révèle un lieu mystère. */
function playerView(userId) {
  _must(userId);
  const now = _now(); _settle(userId, now);
  const s = settings(), st = _state(userId, s), cfg = _forageCfg(s), diglings = _diglings(userId, st.away), items = {}, finds = {};
  const note = id => { const r = resource(id); if (r) items[id] = { names: r.names, icon: r.icon, image: r.image, rarity: r.rarity, seed: r.food === 'seed' }; };
  for (const key of new Set(diglings.map(_dietKey))) finds[key] = Object.fromEntries(st.known.map(p => {
    const f = forage.preview(cfg, p.id, key), none = _nothing(p, f);
    const list = [...p.rewards.map(r => ({ item: r.item, min: r.min, max: r.max })), ...f.items.map(x => ({ item: x.item, min: x.min, max: x.max })), ...f.seeds.map(x => ({ item: x.item, min: x.min, max: x.max, pct: x.pct }))];
    list.forEach(x => note(x.item));
    return [p.id, { none, list }];
  }));
  const bag = {};
  for (const r of conn().prepare("SELECT loot FROM adventure_runs WHERE scope = ? AND user_id = ? AND kind = 'expedition' AND status = 'done'").all(SCOPE, userId)) for (const [k, q] of Object.entries(_json(r.loot, {}))) { bag[k] = (bag[k] ?? 0) + q; note(k); }
  return { test: true, mode: 'test', nowMs: now, unknown: UNKNOWN,
    rules: { adventureMs: _adventureMs(s, st.found.size), adventureCost: s.adventureCost, expeditionMs: s.expeditionMinutes * MIN, expeditionCost: s.expeditionCost, regenPerHour: s.regenPerHour, finds: s.finds },
    known: st.known.length, total: st.total, blocked: st.blocked,
    places: st.known.map(p => ({ ..._pub(p), closed: s.closed.includes(p.id), start: !!p.start, discoveredMs: st.found.get(p.id)?.discovered_ms ?? null, isNew: !!st.found.get(p.id) && st.found.get(p.id).seen_ms == null })),
    finds, items, bag, runs: st.away.map(r => _runView(r, now)),
    diglings: diglings.map(d => {
      const c = d.uuid ? creatures.creature(d.uuid) : null, sp = creatures.speciesView(d.speciesId, !c || c.test), sta = _stamina(userId, d, s, now);
      return { id: d.id, uuid: d.uuid, loan: !d.uuid, winter: d.winter, names: c?.nickname ? { fr: c.nickname } : sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing ?? 'left', variant: c?.variant ?? 'normal', resonance: c?.resonance ?? 'normal',
        diet: _dietKey(d), stamina: sta.value, staminaMax: sta.max, adventureInMs: _readyIn(sta, s.adventureCost, s, now), expeditionInMs: _readyIn(sta, s.expeditionCost, s, now) };
    }) };
}
/** Résumé pour l'entrée des pages Diglings et Maison ; null = fermé pour ce compte. */
function summary(userId) {
  if (!allowed(userId)) return null;
  const now = _now(); _settle(userId, now);
  const st = _state(userId, settings()), out = st.away.filter(r => r.ends_ms > now);
  return { test: true, image: UNKNOWN.thumb, known: st.known.length, total: st.total, blocked: st.blocked, found: [...st.found.values()].filter(r => r.seen_ms == null).length,
    back: st.away.length - out.length, away: out.length, nextMs: out.length ? out[0].ends_ms - now : null };
}

// ── Administration ───────────────────────────────────────────────────────────────

/** Essai : fait rentrer tout de suite les sorties d'un compte, sans toucher à l'horloge. */
function finish(userId, { actor = 'admin' } = {}) {
  const uid = Number(userId);
  if (!allowed(uid) || !db.getUserById(uid)) throw new AdventureError(409, 'Ce compte n\'est pas en essai des aventures.', 'not_sandbox');
  return db.runTransaction(() => {
    const now = _now();
    conn().prepare("UPDATE adventure_diglings SET stamina_ms = ? WHERE user_id = ? AND stamina_ms > ?").run(now, uid, now);
    const n = conn().prepare("UPDATE adventure_runs SET ends_ms = ? WHERE scope = ? AND user_id = ? AND status = 'away' AND ends_ms > ?").run(now, SCOPE, uid, now).changes;
    _audit('adventure_finish', { userId: uid, runs: n }, actor);
    return { finished: n };
  });
}
function adminView() {
  const s = settings(), now = _now(), name = id => db.getUserById(id)?.username ?? `#${id}`, r = id => { const x = resource(id); return x?.names.fr ?? id; };
  const found = Object.fromEntries(conn().prepare('SELECT place_id, COUNT(*) n FROM adventure_places WHERE scope = ? GROUP BY place_id').all(SCOPE).map(x => [x.place_id, x.n]));
  const users = conn().prepare('SELECT user_id FROM adventure_runs WHERE scope = ? GROUP BY user_id ORDER BY MAX(id) DESC LIMIT 30').all(SCOPE).map(x => x.user_id);
  return { feature: previews.settings(KEY).mode, settings: s, defaults: DEFAULTS, limits: LIMITS,
    places: PLACES.map(p => ({ id: p.id, name: p.names.fr, icon: p.icon, start: !!p.start, closed: s.closed.includes(p.id), found: found[p.id] ?? 0, loot: [...p.rewards, ...p.table].map(e => `${r(e.item)} ${e.min}–${e.max}`).join(', ') })),
    accounts: users.map(id => { const st = _state(id, s); return { id, username: name(id), known: st.known.length, total: st.total, away: st.away.filter(x => x.ends_ms > now).length }; }),
    recent: conn().prepare('SELECT * FROM adventure_runs WHERE scope = ? ORDER BY id DESC LIMIT 30').all(SCOPE).map(x => ({ username: name(x.user_id), kind: x.kind, place: _place(x.place_id)?.names.fr ?? x.place_id,
      status: x.status === 'done' ? 'done' : now >= x.ends_ms ? 'back' : 'away', startedAt: new Date(x.started_ms).toISOString(), endsAt: new Date(x.ends_ms).toISOString() })) };
}

// ── Ouverture de l'essai (une fois) ──────────────────────────────────────────────

/**
 * GO du propriétaire du 25/12/2026 (#188 : développement et recette) et règle du 26/12/2026 (#139 : pas de recette de jeu réservée à un compte ; un
 * essai isolé s'ouvre à tous les inscrits). Appliquée une fois, seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté.
 */
const TRIAL_OPENING = { id: 'issue188-adventures-free-test-2026-12-26',
  note: 'Ticket #188 du propriétaire (25/12/2026) et règle #139 du 26/12/2026 : aventures de découverte ouvertes à tous les inscrits en TEST gratuit isolé ; aucune ouverture réelle ni récompense économique' };
function applyTrialOpening(d = TRIAL_OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = s.mode === 'off' && s.updatedAt == null;
      if (open) previews.updateSettings(KEY, { mode: 'test', note: d.note }, { actor });
      const out = { [KEY]: open ? 'test' : `inchangé (${s.mode})` };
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

module.exports = { KEY, DEFAULTS, LIMITS, TRIAL_OPENING, AdventureError, init, allowed, settings, updateSettings, depart, claim, seen, playerView, summary, finish, adminView, applyTrialOpening, _setNow };
