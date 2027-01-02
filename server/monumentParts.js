'use strict';
/**
 * monumentParts.js — Monuments « à participations » (#210, GO du propriétaire du 27/12/2026).
 *
 * Un monument V2 porte une configuration `monuments.parts` ; les monuments hérités (dons libres, #132) n'en ont pas et ne changent en rien.
 *   - Une PARTICIPATION = une petite recette payée en entier = 1 part de chantier. La recette dépend du rang de la participation de CE compte
 *     sur CE monument : même barème pour tous, premier lot en matériaux de surface, croissance plafonnée au dernier rang.
 *   - `dailyMax` participations par joueur, par monument et par jour (Europe/Brussels).
 *   - Le besoin est K parts, jamais une somme de matériaux. À l'achèvement, un joueur ayant k parts obtient floor(B × k / K) centièmes par
 *     bloc : B ≥ K garantit +0,01 à chacun, et la somme des bonus ne dépasse jamais B.
 *   - K, B, recettes et matériau du bonus sont figés dès l'ouverture. B > 100 (+1) exige un choix explicite dans le panel.
 *   - Droit personnel figé à l'achèvement (monument_rewards) ; le bonus agit seulement quand le monument est posé dans le village.
 * Dimensionnement (`sizing`) déterministe : aucune IA, aucune ouverture automatique.
 * `recipe` reste `[]` pour un V2 : l'ancien code, après un retour arrière, refuse tout don libre sur ces monuments.
 */
const crypto = require('crypto');
const db     = require('./db');

const conn = () => db.getDb();
const M = () => require('./monuments');
const V = () => require('./village');
const TZ = 'Europe/Brussels';
const REQ_RE = /^[A-Za-z0-9_-]{8,56}$/;
const MAX_TIERS = 8, MAX_TIER_MATS = 5, MAX_QTY = 50, MAX_GROWTH = 6, MAX_K = 5000, MAX_WINDOW = 120;
/** Budget sans choix explicite : +1 unité par bloc pour l'ensemble des contributeurs. */
const BASE_BUDGET = 100;
/** Premier lot : matériaux communs de surface, à la portée d'un débutant. Ensuite : commun ou peu commun, jamais une gemme. */
const FIRST_DEPTH = 5, RARITIES = ['commun', 'peu-commun'];
const FOOT = 2;
const DEFAULT_TIERS = [{ pierre: 5 }, { pierre: 5, charbon: 5 }, { pierre: 5, charbon: 5, argile: 5 }, { pierre: 5, charbon: 5, argile: 5, gres: 5 }];
const DEFAULTS = { days: 5, ratePct: 60, dailyMax: 1 };
const typeOf = id => `monument_${id}`;
const idOf = type => { const m = /^monument_(\d{1,9})$/.exec(String(type ?? '')); return m ? Number(m[1]) : null; };
const fail = (status, msg, code, extra = null) => { const e = new (M().MonumentError)(status, msg, code); if (extra) e.extra = extra; throw e; };

function init() {
  const c = conn();
  if (!c.prepare('PRAGMA table_info(monuments)').all().some(x => x.name === 'parts')) c.exec('ALTER TABLE monuments ADD COLUMN parts TEXT');
  c.exec(`
    CREATE TABLE IF NOT EXISTS monument_parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, monument_id INTEGER NOT NULL, user_id INTEGER NOT NULL, rank INTEGER NOT NULL CHECK (rank > 0),
      day TEXT NOT NULL, recipe TEXT NOT NULL, request_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (monument_id, user_id, rank), UNIQUE (user_id, request_id)
    );
    CREATE TRIGGER IF NOT EXISTS trg_monument_parts_no_update BEFORE UPDATE ON monument_parts
      BEGIN SELECT RAISE(ABORT, 'monument_parts est en ajout seul (#210)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_parts_no_delete BEFORE DELETE ON monument_parts
      BEGIN SELECT RAISE(ABORT, 'monument_parts est en ajout seul (#210)'); END;
    CREATE TABLE IF NOT EXISTS monument_rewards (
      monument_id INTEGER NOT NULL, user_id INTEGER NOT NULL, parts INTEGER NOT NULL, total INTEGER NOT NULL, budget INTEGER NOT NULL,
      item TEXT NOT NULL, cents INTEGER NOT NULL CHECK (cents > 0), granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (monument_id, user_id)
    );
    CREATE TRIGGER IF NOT EXISTS trg_monument_rewards_no_update BEFORE UPDATE ON monument_rewards
      BEGIN SELECT RAISE(ABORT, 'monument_rewards est figé (#210)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_rewards_no_delete BEFORE DELETE ON monument_rewards
      BEGIN SELECT RAISE(ABORT, 'monument_rewards est figé (#210)'); END;
  `);
}

// ── Calcul des droits ────────────────────────────────────────────────────────────

/** Centièmes par bloc pour k parts sur K, budget collectif B : UN seul arrondi inférieur, sur le total du joueur. */
function shareCents(B, k, K) {
  if (![B, k, K].every(Number.isSafeInteger) || K < 1 || k < 0 || k > K || B < 1) throw new RangeError('parts invalides');
  return Math.floor(B * k / K);
}

// ── Dimensionnement ──────────────────────────────────────────────────────────────

const _pct = v => Math.max(1, Math.min(100, Math.round(Number(v)) || DEFAULTS.ratePct));
const _span = (v, max, dflt) => (Number.isSafeInteger(Number(v)) && Number(v) >= 1 ? Math.min(max, Number(v)) : dflt);
/** Recette du rang r (1 = première participation) ; au-delà du dernier palier, le dernier palier. */
const tierAt = (tiers, rank) => tiers[Math.min(rank, tiers.length) - 1];
const _units = t => Object.values(t).reduce((a, b) => a + b, 0);
/** Matériaux pour K parts réparties au mieux entre `players` joueurs. */
function volume(tiers, K, players) {
  const out = {}, p = Math.max(1, Math.min(players, K)), low = Math.floor(K / p), more = K % p;
  const add = (rank, n) => { if (n > 0) for (const [id, q] of Object.entries(tierAt(tiers, rank))) out[id] = (out[id] ?? 0) + q * n; };
  for (let r = 1; r <= low; r++) add(r, p);
  add(low + 1, more);
  return out;
}

/**
 * Taille proposée : K = max(1, A, ceil(A × D × r × L)) ; budget B = max(100, K) centièmes. `strict` garde +1 par monument : au-delà de 100
 * parts, le projet est coupé en sections égales. Rien n'est appliqué ici : c'est une proposition, avec ses hypothèses.
 */
function sizing({ active = null, days, ratePct, dailyMax, strict = false, tiers = DEFAULT_TIERS } = {}) {
  const known = Number.isSafeInteger(active) && active > 0, A = known ? active : 2;
  const D = _span(days, 60, DEFAULTS.days), L = _span(dailyMax, 5, DEFAULTS.dailyMax), r = _pct(ratePct ?? DEFAULTS.ratePct);
  const raw = Math.max(1, A, Math.ceil(A * D * r * L / 100));
  const sections = strict ? Math.ceil(raw / BASE_BUDGET) : 1, K = Math.ceil(raw / sections), B = Math.max(BASE_BUDGET, K);
  const at = (pct, players = A) => Math.max(1, Math.ceil(K * 100 / (players * L * pct)));
  const low = Math.max(10, Math.round(r / 2));
  return {
    active: A, known, days: D, ratePct: r, dailyMax: L, total: K, budget: B, sections, needsBudgetChoice: B > BASE_BUDGET,
    minCents: shareCents(B, 1, K), minDays: at(100),
    scenarios: { low: { ratePct: low, days: at(low) }, central: { ratePct: r, days: at(r) }, high: { ratePct: 100, days: at(100) },
      crowd: { players: A * 2, ratePct: r, days: at(r, A * 2) } },
    windowDays: Math.min(MAX_WINDOW, Math.max(14, at(low) * 2)),
    first: tiers.slice(0, 4), materials: volume(tiers, K, A), perPlayer: Math.ceil(K / A),
    warnings: [...(known ? [] : ['population_unknown']), ...(known && A < 3 ? ['population_small'] : []), ...(B > BASE_BUDGET ? ['budget_choice'] : []), ...(sections > 1 ? ['sections'] : [])],
  };
}

const _day = ms => require('./dateFormat')('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const _has = t => !!conn().prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
/** Joueurs inscrits ayant cassé un bloc à la main VALIDÉ ces 7 derniers jours, hors comptes de test et comptes suspendus. */
function _activeIds(nowMs) {
  if (!_has('badge_tracking')) return [];
  const w = ['bt.last_day >= ?', db.NOT_QA('u.id')], args = [_day(nowMs - 6 * 86_400_000)];
  if (_has('test_accounts')) w.push('NOT EXISTS (SELECT 1 FROM test_accounts t WHERE t.user_id = u.id)');
  if (_has('antibot_suspensions')) { w.push("NOT EXISTS (SELECT 1 FROM antibot_suspensions a WHERE a.user_id = u.id AND a.status = 'active' AND a.ends_ms > ?)"); args.push(nowMs); }
  return conn().prepare(`SELECT u.id FROM badge_tracking bt JOIN users u ON u.id = bt.user_id WHERE ${w.join(' AND ')}`).all(...args).map(x => x.id);
}
/** Taux observé sur les V2 des 14 derniers jours : jours-joueurs ayant participé ÷ jours-joueurs possibles. null = pas assez de recul. */
function _observedRate(active, nowMs) {
  const days = 14, r = conn().prepare('SELECT COUNT(DISTINCT user_id) players, COUNT(DISTINCT day) days, COUNT(DISTINCT user_id || day) hits FROM monument_parts WHERE day >= ?').get(_day(nowMs - days * 86_400_000));
  if (r.players < 3 || r.days < 5 || !active) return null;
  return Math.max(1, Math.min(100, Math.round(100 * r.hits / (active * r.days))));
}
/** Chiffres du simulateur : agrégats seulement, aucun nom de joueur. */
function population({ tiers = DEFAULT_TIERS, nowMs = Date.now() } = {}) {
  const ids = _activeIds(nowMs), stocks = ids.map(id => M().stockOf('real', id));
  const items = [...new Set(tiers.flatMap(t => Object.keys(t)))], since = new Date(nowMs - 7 * 86_400_000).toISOString().replace('T', ' ').slice(0, 19);
  const mined = conn().prepare("SELECT COALESCE(SUM(delta), 0) n FROM inventory_ledger WHERE item = ? AND delta > 0 AND kind IN ('mined', 'autodig_offline') AND created_at >= ?");
  return { active: ids.length || null, observedRatePct: _observedRate(ids.length, nowMs),
    canPay: tiers.slice(0, 4).map(t => stocks.filter(s => Object.entries(t).every(([id, q]) => (s[id] ?? 0) >= q)).length),
    resources: items.map(id => ({ id, held: stocks.reduce((a, s) => a + (s[id] ?? 0), 0), minedPerDay: Math.round(mined.get(id, since).n / 7) })) };
}
function proposal(input = {}, { nowMs = Date.now() } = {}) {
  const tiers = input.tiers ? _tiers(input.tiers) : DEFAULT_TIERS, pop = population({ tiers, nowMs });
  const num = v => (v == null || v === '' ? null : Number(v));
  const s = sizing({ active: num(input.active) ?? pop.active, days: num(input.days) ?? undefined, ratePct: num(input.ratePct) ?? pop.observedRatePct ?? undefined,
    dailyMax: num(input.dailyMax) ?? undefined, strict: input.strict === true, tiers });
  return { population: pop, sizing: s, tiers, rateSource: num(input.ratePct) != null ? 'manual' : pop.observedRatePct ? 'observed' : 'default' };
}

// ── Configuration d'un monument V2 ───────────────────────────────────────────────

function _tiers(v) {
  if (!Array.isArray(v) || !v.length || v.length > MAX_TIERS) fail(400, `Recettes : 1 à ${MAX_TIERS} rangs.`, 'bad_tiers');
  const mats = M().materials();
  const out = v.map((t, i) => {
    const e = t && typeof t === 'object' && !Array.isArray(t) ? Object.entries(t) : [];
    if (!e.length || e.length > MAX_TIER_MATS) fail(400, `Rang ${i + 1} : 1 à ${MAX_TIER_MATS} matériaux.`, 'bad_tiers');
    for (const [id, q] of e) {
      const m = mats.get(id);
      if (!m || !RARITIES.includes(m.rarity)) fail(400, `Rang ${i + 1} : « ${String(id).slice(0, 40)} » n'est pas un matériau commun ou peu commun.`, 'bad_item');
      if (!Number.isSafeInteger(q) || q < 1 || q > MAX_QTY) fail(400, `Rang ${i + 1} : quantité entre 1 et ${MAX_QTY}.`, 'bad_qty');
      if (i === 0 && (m.rarity !== 'commun' || m.minDepth > FIRST_DEPTH)) fail(400, `Premier lot : matériaux communs trouvés dès ${FIRST_DEPTH} m seulement.`, 'first_lot');
    }
    return Object.fromEntries(e);
  });
  if (_units(out[0]) > 20) fail(400, 'Premier lot : 20 matériaux au plus.', 'first_lot');
  if (out.some(t => _units(t) > MAX_GROWTH * _units(out[0]))) fail(400, `Un rang ne dépasse jamais ${MAX_GROWTH} fois le premier lot.`, 'growth');
  return out;
}

/** Configuration validée ; refuse toute combinaison où une participation ne garantirait pas +0,01. */
function normalize(v) {
  const int = (x, min, max, label, code) => { const n = Number(x); if (!Number.isSafeInteger(n) || n < min || n > max) fail(400, `${label} : entier entre ${min} et ${max}.`, code); return n; };
  const total = int(v?.total, 1, MAX_K, 'Nombre de parts', 'bad_total'), budget = int(v?.budget, 1, MAX_K, 'Budget de bonus (centièmes)', 'bad_budget');
  if (budget < total) fail(400, `Budget trop petit : ${total} parts exigent au moins ${total} centièmes (+${(total / 100).toLocaleString('fr')}) pour garantir +0,01 à chacun. Augmente le budget ou coupe le projet en ${Math.ceil(total / budget)} sections.`, 'bonus_under_min');
  const item = String(v?.item ?? ''), mat = M().materials().get(item);
  if (!mat || !RARITIES.includes(mat.rarity)) fail(400, 'Bonus : matériau commun ou peu commun seulement.', 'bad_item');
  return { v: 2, item, total, budget, budgetAccepted: v?.budgetAccepted === true, dailyMax: int(v?.dailyMax ?? 1, 1, 5, 'Participations par jour', 'bad_daily'),
    windowDays: int(v?.windowDays ?? 30, 1, MAX_WINDOW, 'Durée d\'ouverture (jours)', 'bad_window'), tiers: _tiers(v?.tiers ?? DEFAULT_TIERS), sizing: v?.sizing ?? null, lockedAt: v?.lockedAt ?? null };
}

/**
 * Contrôles appelés par monuments.saveMonument. `before` : monument enregistré (ou null) ; `b` : version demandée. Rend la configuration à
 * enregistrer (null = monument hérité). Dès l'ouverture publique, règles, début, état public et visibilité ne bougent plus.
 */
function guard(before, b, input, nowMs = Date.now()) {
  if (!b.parts && !(before && before.parts)) return null;
  const locked = before?.parts?.lockedAt ?? null;
  if (locked) {
    if (input.parts !== undefined || input.recipe !== undefined) fail(409, 'Chantier déjà ouvert : parts, budget et recettes sont figés.', 'parts_locked');
    if (b.visibility !== before.visibility || b.status === 'draft' || b.startsAt !== before.startsAt) fail(409, 'Chantier déjà ouvert : début et visibilité sont figés.', 'parts_locked');
    if (Date.parse(b.endsAt) < Date.parse(before.endsAt)) fail(409, 'La fin d\'un chantier ouvert peut être repoussée, jamais avancée.', 'parts_locked');
    return before.parts;
  }
  if (before && !before.parts && conn().prepare("SELECT 1 FROM monument_contributions WHERE scope = 'real' AND monument_id = ? LIMIT 1").get(before.id)) {
    fail(409, 'Des joueurs ont déjà donné : ce monument garde ses dons libres.', 'has_real');
  }
  const p = normalize(b.parts);
  if (b.status === 'active' && b.visibility === 'public') {
    if (p.budget > BASE_BUDGET && !p.budgetAccepted) fail(409, `Budget de +${(p.budget / 100).toLocaleString('fr')} au total : choix explicite obligatoire avant l'ouverture.`, 'budget_choice');
    p.lockedAt = new Date(nowMs).toISOString();
  }
  return p;
}

/** Ouverture en un geste depuis le panel : début immédiat, fin selon la durée prévue. */
function open(id, { go, acceptBudget } = {}, { actor = 'admin', nowMs = Date.now() } = {}) {
  const m = M().getMonument(id);
  if (!m || !m.parts) fail(404, 'Monument à participations introuvable.', 'not_found');
  if (m.parts.lockedAt) fail(409, 'Chantier déjà ouvert.', 'parts_locked');
  const iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  return M().saveMonument(id, { status: 'active', visibility: 'public', go, startsAt: iso(nowMs), endsAt: iso(nowMs + m.parts.windowDays * 86_400_000),
    parts: { ...m.parts, budgetAccepted: acceptBudget === true || m.parts.budgetAccepted } }, { actor, nowMs });
}

// ── Progression ──────────────────────────────────────────────────────────────────

const _count = id => conn().prepare('SELECT COUNT(*) n FROM monument_parts WHERE monument_id = ?').get(id).n;
const _mine = (id, uid) => conn().prepare('SELECT COUNT(*) n FROM monument_parts WHERE monument_id = ? AND user_id = ?').get(id, uid).n;
const _today = (id, uid, day) => conn().prepare('SELECT COUNT(*) n FROM monument_parts WHERE monument_id = ? AND user_id = ? AND day = ?').get(id, uid, day).n;
function progress(m, scope = 'real') {
  const need = m.parts.total, done = scope === 'real' ? Math.min(need, _count(m.id)) : 0;
  return { items: [], need, done, percent: Math.floor(done / need * 1000) / 10, complete: done >= need };
}
/** Contributeurs classés en parts (jamais en quantité de matériaux). */
function contributors(m) {
  return conn().prepare(`SELECT user_id, COUNT(*) k, MIN(id) first FROM monument_parts WHERE monument_id = ? AND user_id > 0 AND ${db.NOT_QA('user_id')} GROUP BY user_id ORDER BY k DESC, first`).all(m.id)
    .map((r, i) => ({ rank: i + 1, userId: r.user_id, units: r.k, share: Math.round(r.k / m.parts.total * 1000) / 10 }));
}
const recipeVersion = (rank, recipe) => crypto.createHash('sha1').update(JSON.stringify([rank, Object.entries(recipe).sort()])).digest('hex').slice(0, 10);

function playerInfo(m, userId, phase, stock, nowMs) {
  const p = m.parts, k = _mine(m.id, userId), today = _today(m.id, userId, _day(nowMs)), rank = k + 1, recipe = tierAt(p.tiers, rank);
  const has = conn().prepare('SELECT cents FROM monument_rewards WHERE monument_id = ? AND user_id = ?').get(m.id, userId);
  const b = has ? _building(m.id, userId) : null, afford = Object.entries(recipe).every(([id, q]) => (stock[id] ?? 0) >= q);
  return { item: p.item, budget: p.budget, dailyMax: p.dailyMax, today, parts: k, cents: k ? shareCents(p.budget, k, p.total) : 0, tiers: p.tiers,
    next: phase === 'open' && k < p.total ? { rank, recipe, version: recipeVersion(rank, recipe), cents: shareCents(p.budget, rank, p.total), afford, wait: today >= p.dailyMax } : null,
    reward: has ? { cents: has.cents, buildingId: b?.id ?? null } : null };
}

/** Une participation : quota du jour, rang, recette et stock contrôlés dans UNE transaction ; tout est payé, ou rien. */
function participate(userId, monumentId, { requestId, rank, version } = {}, { nowMs = Date.now() } = {}) {
  const acc = M().monAccess(userId);
  if (!acc || acc.scope !== 'real') fail(404, 'Fonctionnalité indisponible.', 'preview_off');
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) fail(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT * FROM monument_parts WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) {
      if (dup.monument_id !== Number(monumentId)) fail(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, rank: dup.rank };
    }
    const m = M().getMonument(monumentId);
    if (!m || !m.parts || !m.parts.lockedAt || m.status === 'draft' || m.visibility !== 'public') fail(404, 'Monument introuvable.', 'not_found');
    const before = progress(m), phase = M().phaseOf(m, before, nowMs);
    if (phase === 'completed') fail(409, 'Monument déjà terminé.', 'completed');
    if (phase !== 'open') fail(409, 'Monument fermé.', phase);
    const k = _mine(m.id, userId) + 1, recipe = tierAt(m.parts.tiers, k), day = _day(nowMs);
    if (_today(m.id, userId, day) >= m.parts.dailyMax) fail(409, 'Participation du jour déjà faite : reviens demain.', 'daily_done');
    if (rank !== k || version !== recipeVersion(k, recipe)) fail(409, 'Ta participation a changé : vue actualisée.', 'stale_rank');
    const stock = M().stockOf('real', userId), missing = Object.entries(recipe).filter(([id, q]) => (stock[id] ?? 0) < q).map(([id, q]) => ({ item: id, missing: q - (stock[id] ?? 0) }));
    if (missing.length) fail(409, 'Il manque des matériaux.', 'insufficient_stock', { missing });
    conn().prepare('INSERT INTO monument_parts (monument_id, user_id, rank, day, recipe, request_id) VALUES (?, ?, ?, ?, ?, ?)').run(m.id, userId, k, day, JSON.stringify(recipe), req);
    const log = conn().prepare("INSERT INTO monument_contributions (scope, monument_id, user_id, item, qty, request_id) VALUES ('real', ?, ?, ?, ?, ?)");
    let last = 0;
    Object.entries(recipe).forEach(([id, q], i) => {
      M().adjustStock('real', userId, id, -q, { kind: 'contribute', ref: req });
      last = Number(log.run(m.id, userId, id, q, `${req}.${i}`).lastInsertRowid);
    });
    const completed = progress(m).complete;
    if (completed) { M().snapshotCompletion('real', m, last); _grant(m); }
    return { duplicate: false, rank: k, completed, cents: shareCents(m.parts.budget, k, m.parts.total) };
  });
}

/** Droits personnels, une fois par contributeur, dans la transaction de la dernière participation. */
function _grant(m) {
  const { total, budget, item } = m.parts, ins = conn().prepare('INSERT OR IGNORE INTO monument_rewards (monument_id, user_id, parts, total, budget, item, cents) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const c of contributors(m)) ins.run(m.id, c.userId, c.units, total, budget, item, shareCents(budget, c.units, total));
}

// ── Monument personnel dans le village ───────────────────────────────────────────

const _building = (id, uid) => conn().prepare("SELECT id FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ?").get(uid, typeOf(id)) ?? null;
const _vfail = (status, msg, code) => { throw new (V().VillageError)(status, msg, code); };

/** Pose gratuite du monument mérité, sur une place choisie par le joueur. */
function place(userId, body = {}, opts = {}) {
  const id = Number(body.monumentId), x = Number(body.x), y = Number(body.y);
  if (![id, x, y].every(Number.isSafeInteger)) _vfail(400, 'Position invalide.', 'bad_coords');
  return V().operate(userId, 'monument_place', body, { ...opts, needsController: false }, ({ scope, state, st }) => {
    if (scope !== 'real' || !conn().prepare('SELECT 1 FROM monument_rewards WHERE monument_id = ? AND user_id = ?').get(id, userId)) _vfail(404, 'Monument introuvable.', 'not_found');
    if (state.stage !== 'developing') _vfail(409, 'Construis d\'abord ta maison principale.', 'house_required');
    if (_building(id, userId)) _vfail(409, 'Ce monument est déjà posé.', 'already_placed');
    const chk = V().checkSpot(userId, scope, state, st, { x, y, w: FOOT, h: FOOT, kind: 'monument' });
    if (!chk.ok) _vfail(409, 'Emplacement impossible.', chk.reason);
    const bid = Number(conn().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(userId, typeOf(id), x, y, FOOT, FOOT).lastInsertRowid);
    return { payload: { monumentId: id, x, y }, cost: null, result: { building: { id: bid, type: typeOf(id), kind: 'monument', x, y, w: FOOT, h: FOOT, level: 1 } } };
  });
}
/** Range le monument : le droit reste, le bonus s'arrête jusqu'à la prochaine pose. */
function remove(userId, body = {}, opts = {}) {
  const bid = Number(body.buildingId);
  return V().operate(userId, 'monument_remove', body, { ...opts, needsController: false }, ({ scope, state }) => {
    const b = state.buildings.find(v => v.id === bid && idOf(v.type));
    if (!b) _vfail(404, 'Monument introuvable.', 'not_found');
    conn().prepare('DELETE FROM village_buildings WHERE id = ? AND scope = ? AND user_id = ?').run(bid, scope, userId);
    return { payload: { monumentId: idOf(b.type), x: b.x, y: b.y }, cost: null, result: { removed: bid } };
  });
}

const _art = m => M().stageImage(`asset:${m.slug}-sprite`) ?? M().stageImage((m.stages || []).find(s => s.at === 100)?.image) ?? (m.imageSha ? M().stageImage(`sha:${m.imageSha}`) : null);
/** Droits du joueur : [{ monumentId, names, item, cents, parts, total, buildingId, image }]. */
function rewards(userId) {
  return conn().prepare('SELECT * FROM monument_rewards WHERE user_id = ? ORDER BY granted_at, monument_id').all(userId).map(r => {
    const m = M().getMonument(r.monument_id);
    return { monumentId: r.monument_id, names: m?.names ?? {}, icon: m?.icon ?? '🗿', image: m ? _art(m) : null, item: r.item, cents: r.cents, parts: r.parts, total: r.total, buildingId: _building(r.monument_id, userId)?.id ?? null };
  });
}
/** Bonus de récolte ACTIFS : monuments mérités et posés. */
function bonuses(userId) {
  const mine = conn().prepare('SELECT monument_id id, item, cents FROM monument_rewards WHERE user_id = ?').all(userId);
  return mine.filter(r => _building(r.id, userId)).map(r => ({ id: `monument:${r.id}`, item: r.item, cents: r.cents }));
}

/**
 * Raccourci « Monuments » du village. `todo` : une action est possible MAINTENANT (participation payable et quota restant, don libre d'un
 * matériau possédé sans don fait aujourd'hui, ou monument mérité à poser avec une place libre).
 */
function summary(userId, { room = null, nowMs = Date.now() } = {}) {
  const acc = M().monAccess(userId);
  if (!acc) return null;
  const mine = acc.scope === 'real' ? rewards(userId) : [], icon = M().stageImage('asset:premier-mineur-sprite');
  let todo = !!room && mine.some(r => !r.buildingId) && room();
  if (!todo && acc.scope === 'real') {
    const stock = M().stockOf('real', userId), day = _day(nowMs), last = conn().prepare("SELECT MAX(created_at) t FROM monument_contributions WHERE scope = 'real' AND monument_id = ? AND user_id = ?");
    todo = M().allMonuments().some(m => {
      if (m.status !== 'active' || m.visibility !== 'public') return false;
      const pr = M().progressOf('real', m), phase = M().phaseOf(m, pr, nowMs);
      if (phase !== 'open') return false;
      if (m.parts) { const n = playerInfo(m, userId, phase, stock, nowMs).next; return !!n && n.afford && !n.wait; }
      const t = last.get(m.id, userId).t;
      return !(t && _day(Date.parse(`${t.replace(' ', 'T')}Z`)) === day) && pr.items.some(x => x.remaining > 0 && (stock[x.item] ?? 0) > 0);
    });
  }
  return { todo, icon: icon ? icon.thumb : null, rewards: mine };
}

// ── Premier projet, préparé en brouillon ─────────────────────────────────────────

const FIRST = {
  slug: 'premier-mineur', icon: '🗿', sort: 10,
  names: { fr: 'Statue du premier mineur', en: 'Statue of the first miner', nl: 'Standbeeld van de eerste mijnwerker', es: 'Estatua del primer minero' },
  descriptions: { fr: 'Celui qui a donné le premier coup de pioche, taillé dans la pierre par toute la communauté.', en: 'The one who struck the first blow, carved in stone by the whole community.',
    nl: 'Wie de eerste slag met het houweel gaf, door de hele gemeenschap uit steen gehouwen.', es: 'Quien dio el primer golpe de pico, tallado en piedra por toda la comunidad.' },
};
/** Inséré une fois, INVISIBLE : le propriétaire valide le projet proposé dans le panel (« Admin valide le projet proposé », #210). */
function seedFirst() {
  const c = conn();
  if (c.prepare('SELECT 1 FROM monuments WHERE slug = ?').get(FIRST.slug) || c.prepare("SELECT 1 FROM monument_audit WHERE action = 'seed' AND actor = 'seed #210'").get()) return;
  let s; try { s = proposal().sizing; } catch (_) { s = sizing(); }
  const parts = { v: 2, item: 'pierre', total: s.total, budget: s.budget, budgetAccepted: false, dailyMax: s.dailyMax, windowDays: s.windowDays, tiers: DEFAULT_TIERS, sizing: { active: s.active, days: s.days, ratePct: s.ratePct }, lockedAt: null };
  const stages = [0, 25, 50, 75, 100].map(at => ({ at, image: `asset:${FIRST.slug}-${at}` })), now = Date.now(), iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const id = c.prepare(`INSERT INTO monuments (slug, names, descriptions, reward_note, recipe, starts_at, ends_at, status, visibility, icon, sort_order, stages, parts, updated_by)
      VALUES (?, ?, ?, '{}', '[]', ?, ?, 'draft', 'preview', ?, ?, ?, ?, 'seed #210')`)
    .run(FIRST.slug, JSON.stringify(FIRST.names), JSON.stringify(FIRST.descriptions), iso(now), iso(now + s.windowDays * 86_400_000), FIRST.icon, FIRST.sort, JSON.stringify(stages), JSON.stringify(parts)).lastInsertRowid;
  c.prepare("INSERT INTO monument_audit (monument_id, action, details, actor) VALUES (?, 'seed', ?, 'seed #210')").run(id, JSON.stringify({ slug: FIRST.slug, parts }));
}

module.exports = { BASE_BUDGET, DEFAULT_TIERS, DEFAULTS, FOOT, init, shareCents, sizing, volume, tierAt, population, proposal, normalize, guard, open, progress, contributors, playerInfo, recipeVersion,
  seedFirst, participate, place, remove, rewards, bonuses, summary, typeOf, idOf };
