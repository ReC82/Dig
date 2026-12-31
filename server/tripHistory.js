'use strict';
/**
 * tripHistory.js — Historique des sorties d'un compte et fiche de retour (#259, GO du propriétaire du 29/12/2026).
 *
 * AUCUN second registre : une sortie figée au départ (`creature_explorations`), son butin réellement versé (`creature_explore_loot`, écrit dans la transaction du
 * crédit) et son XP (`creature_xp_log`) existent déjà, en ajout seul. Ce module les LIT. Il ne crédite rien, ne rejoue aucun tirage et ne recalcule jamais un
 * bonus d'après l'équipement d'aujourd'hui.
 *
 *   - DÉTAIL : base = quantité versée − bonus figés au départ (`params.yield` : sacoches #213/#256, niveau #214) − graine garantie du retour (#227). Une sortie
 *     sans trace des bonus (avant le 28/12/2026), ou dont les chiffres ne s'accordent pas, montre son total et `detail: false`, jamais une supposition.
 *   - FICHE DE RETOUR : `creature_trip_recaps` reçoit une ligne par sortie réelle récupérée, dans la même transaction que le crédit (`credited`). `seen_ms` = fiche
 *     lue ; indépendant du crédit, commun à tous les appareils. Les sorties d'avant cette version n'ont pas de ligne : aucune vieille fiche ne s'ouvre.
 *   - `collect` : récupère tout ce qui est rentré en passant par creatureExplore.claim (seul moteur du crédit), une sortie à la fois.
 *   - Jamais : recette et essais (`test`), sorties annulées, ressources minées, achetées ou échangées. Visible du seul joueur concerné.
 */

const crypto  = require('crypto');
const db      = require('./db');
const forage  = require('./creatureForage');
const worlds  = require('./creatureWorlds');

const conn = () => db.getDb();
const _explore = () => require('./creatureExplore');
const _json = (s, d) => { try { return JSON.parse(s) ?? d; } catch (_) { return d; } };
const PAGE = 12, RECAP_MAX = 60, DAY = 86_400_000, PERIODS = [1, 7, 30], SEEDS = 'seeds';
const REAL = "e.test = 0 AND e.status = 'claimed'";

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS creature_trip_recaps (
      exploration_id INTEGER PRIMARY KEY,
      user_id        INTEGER NOT NULL,
      claimed_ms     INTEGER NOT NULL,
      seen_ms        INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_trip_recaps_unseen ON creature_trip_recaps (user_id, claimed_ms) WHERE seen_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_creature_expl_claimed ON creature_explorations (user_id, claimed_ms, id) WHERE status = 'claimed' AND test = 0;
    CREATE INDEX IF NOT EXISTS idx_creature_expl_claimed_one ON creature_explorations (creature_uuid, claimed_ms, id) WHERE status = 'claimed' AND test = 0;
  `);
}

/** Sortie réelle récupérée : fiche de retour à montrer. Appelé par creatureExplore.claim, dans sa transaction. */
function credited(userId, e, nowMs) {
  if (e.test) return;
  conn().prepare('INSERT OR IGNORE INTO creature_trip_recaps (exploration_id, user_id, claimed_ms) VALUES (?, ?, ?)').run(e.id, userId, nowMs);
}

// ── Détail d'un butin ────────────────────────────────────────────────────────────

/**
 * Provenance de chaque ressource versée. `rows` = lignes du registre [{ item, qty }], `params` figés au départ, `gift` = graine garantie.
 * → { detail, lines: [{ item, qty, base?, parts? }], idle } ; parts : { k: 'cart' | 'bag' | 'level' | 'sure', qty, id?, level? } (cart : récoltes de plus de la carriole, #281) ; idle = sacoches portées restées sans effet.
 */
function breakdown(rows, params, gift = null) {
  const src = Array.isArray(params?.yield) ? params.yield : null, known = !!src && src.every(x => !x.pct);   // un pourcentage arrondi au sort ne se décompose pas
  const cart = params?.cart, of = item => [
    ...(cart?.extra?.[item] > 0 ? [{ k: 'cart', id: cart.item, qty: cart.extra[item] }] : []),
    ...(src ?? []).filter(x => x.flat?.[item] > 0).map(x => (x.gear !== undefined ? { k: 'bag', id: x.id, qty: x.flat[item] } : { k: 'level', level: x.level ?? null, qty: x.flat[item] })),
    ...(gift === item ? [{ k: 'sure', qty: 1 }] : [])];
  let detail = known;
  const lines = rows.map(({ item, qty }) => {
    const parts = of(item), base = qty - parts.reduce((a, p) => a + p.qty, 0);
    if (!known || base < 0) { detail = false; return { item, qty }; }
    return { item, qty, base, parts };
  });
  return { detail, lines, idle: detail ? src.filter(x => x.gear !== undefined && x.items && !Object.keys(x.flat ?? {}).length).map(x => x.id) : [] };
}

/** Lignes de `creature_explorations` → sorties lisibles ; butins, XP et Diglings lus en une requête chacun. */
function _views(list) {
  if (!list.length) return [];
  const x = _explore(), s = x.settings(), marks = a => a.map(() => '?').join(','), ids = list.map(e => e.id), uuids = list.map(e => e.uuid);
  const loot = new Map(), xp = new Map(), ills = require('./climate').illnessesOf(ids);   // #279
  for (const r of conn().prepare(`SELECT exploration_id id, item, qty FROM creature_explore_loot WHERE test = 0 AND exploration_id IN (${marks(ids)}) ORDER BY id`).all(...ids)) loot.set(r.id, [...(loot.get(r.id) ?? []), { item: r.item, qty: r.qty }]);
  for (const r of conn().prepare(`SELECT ref, xp, level_from f, level_to t FROM creature_xp_log WHERE source = 'expedition' AND ref IN (${marks(uuids)})`).all(...uuids)) xp.set(r.ref, r);
  return list.map(e => {
    const p = _json(e.params, {}), adventure = e.kind === 'adventure', z = x.zoneById(e.zone_id, s), w = worlds.byId(p.mode), g = xp.get(e.uuid);
    const own = new Set((w?.resources ?? []).map(r => r.id)), b = adventure ? null : breakdown(loot.get(e.id) ?? [], p, e.seed_gift);
    const level = p.level ?? p.yield?.find?.(y => y.level)?.level ?? null, bags = (p.yield ?? []).filter(y => y.gear !== undefined).map(y => y.id);
    return { uuid: e.uuid, creature: e.creature_uuid, kind: adventure ? 'adventure' : w ? 'special' : p.cart ? 'long' : 'harvest', ...(p.cart ? { cart: p.cart.item } : {}), at: e.claimed_ms, startedAt: e.started_ms, durationMs: e.ends_ms - e.started_ms,
      place: { id: e.zone_id, names: z?.names ?? { fr: e.zone_id }, icon: z?.icon ?? null, thumb: z?.thumb ?? null, image: z?.image ?? null }, ...(w ? { world: w.names } : {}),
      ...(level ? { level } : {}), ...(bags.length ? { bags } : {}), ...(p.load ? { load: p.load } : {}), ...(p.weather ? { weather: { pct: p.weather.pct, names: require('./climate').byId(p.weather.id)?.names ?? {} } } : {}),   // #283
      ...(b ? { detail: b.detail, loot: b.lines.map(l => (own.has(l.item) ? { ...l, only: true } : l)), idle: b.idle } : {}),
      ...(g ? { xp: g.xp, ...(g.t > g.f ? { levelUp: g.t } : {}) } : {}), ...(ills.has(e.id) ? { sick: ills.get(e.id) } : {}) };
  });
}

/** Noms et images de tout ce que la réponse cite : Diglings, ressources, sacoches. Les blocs de mine viennent du catalogue du navigateur. */
function _names(trips, more = {}) {
  const creatures = require('./creatures'), info = _explore().itemInfo({ natural: true }), bags = new Map([...require('./leather').ITEMS, ...require('./sawmill').CARTS].map(i => [i.id, i]));
  const who = new Set([...trips.map(t => t.creature), ...(more.creatures ?? [])]), items = new Set([...trips.flatMap(t => (t.loot ?? []).map(l => l.item)), ...(more.items ?? [])]), worn = new Set(trips.flatMap(t => [...(t.bags ?? []), ...(t.cart ? [t.cart] : [])]));
  const diglings = {}, species = new Map();
  if (who.size) for (const c of conn().prepare(`SELECT uuid, species_id sp, nickname, variant, resonance FROM creatures WHERE uuid IN (${[...who].map(() => '?').join(',')})`).all(...who)) {
    if (!species.has(c.sp)) species.set(c.sp, creatures.speciesView(c.sp, false));
    const v = species.get(c.sp); diglings[c.uuid] = { names: c.nickname ? { fr: c.nickname, en: c.nickname, nl: c.nickname, es: c.nickname } : v?.names ?? { fr: c.sp }, image: v?.image ?? null, icon: v?.icon ?? '🦎', variant: c.variant ?? 'normal', resonance: c.resonance ?? 'normal' };
  }
  return { diglings, items: Object.fromEntries([...items].filter(i => info[i]).map(i => [i, info[i]])), bags: Object.fromEntries([...worn].filter(i => bags.has(i)).map(i => [i, { names: bags.get(i).names, icon: bags.get(i).icon, image: bags.get(i).image }])) };
}

// ── Historique ───────────────────────────────────────────────────────────────────

/**
 * Sorties réellement récupérées par ce joueur, de la plus récente à la plus ancienne. Filtres : `creature`, `zone`, `item` (une ressource, ou « seeds »), `days`
 * (1, 7, 30) ; `before` = curseur rendu par la page précédente. `creature` inconnu ou d'un autre joueur → null. La première page ajoute les totaux reçus dans le
 * filtre, les choix possibles et la date de la plus ancienne sortie gardée.
 */
function history(userId, { creature, zone, item, days, before } = {}, nowMs = Date.now()) {
  const c = conn(), one = creature ? String(creature) : null;
  if (one && !c.prepare("SELECT 1 FROM creatures WHERE uuid = ? AND owner_id = ? AND scope = 'real'").get(one, userId)) return null;
  const where = [REAL, 'e.user_id = ?'], args = [userId], seeds = forage.RESOURCES.filter(r => forage.isSeed(r.id)).map(r => r.id);
  const wanted = item ? (item === SEEDS ? seeds : [String(item)]) : null, inWanted = wanted && `(${wanted.map(() => '?').join(',')})`;
  if (one) { where.push('e.creature_uuid = ?'); args.push(one); }
  if (zone) { where.push('e.zone_id = ?'); args.push(String(zone)); }
  if (PERIODS.includes(Number(days))) { where.push('e.claimed_ms >= ?'); args.push(nowMs - Number(days) * DAY); }
  if (wanted) { where.push(`EXISTS (SELECT 1 FROM creature_explore_loot l WHERE l.exploration_id = e.id AND l.item IN ${inWanted})`); args.push(...wanted); }
  const cur = /^(\d{1,16})-(\d{1,12})$/.exec(String(before ?? '')), page = cur ? [Number(cur[1]), Number(cur[1]), Number(cur[2])] : [];
  const rows = c.prepare(`SELECT e.* FROM creature_explorations e WHERE ${where.join(' AND ')} ${cur ? 'AND (e.claimed_ms < ? OR (e.claimed_ms = ? AND e.id < ?))' : ''} ORDER BY e.claimed_ms DESC, e.id DESC LIMIT ?`).all(...args, ...page, PAGE + 1);
  const shown = rows.slice(0, PAGE), last = shown.at(-1), trips = _views(shown), next = rows.length > PAGE ? `${last.claimed_ms}-${last.id}` : null;
  if (cur) return { trips, next, ..._names(trips) };
  const n = c.prepare(`SELECT COUNT(*) n, SUM(e.kind = 'adventure') adventures FROM creature_explorations e WHERE ${where.join(' AND ')}`).get(...args);
  const totals = c.prepare(`SELECT l.item, SUM(l.qty) qty FROM creature_explorations e JOIN creature_explore_loot l ON l.exploration_id = e.id WHERE ${where.join(' AND ')} ${wanted ? `AND l.item IN ${inWanted}` : ''} GROUP BY l.item ORDER BY qty DESC, l.item`).all(...args, ...(wanted ?? []));
  // Choix : ce que ce joueur (ou ce Digling) a vraiment dans son historique, jamais un lieu ou une ressource encore inconnus de lui
  const scope = `${REAL} AND e.user_id = ?${one ? ' AND e.creature_uuid = ?' : ''}`, mine = one ? [userId, one] : [userId], x = _explore(), s = x.settings();
  const zones = c.prepare(`SELECT e.zone_id id, COUNT(*) n FROM creature_explorations e WHERE ${scope} GROUP BY e.zone_id ORDER BY n DESC, id`).all(...mine).map(z => ({ ...z, names: x.zoneById(z.id, s)?.names ?? { fr: z.id } }));
  const items = c.prepare(`SELECT DISTINCT l.item FROM creature_explorations e JOIN creature_explore_loot l ON l.exploration_id = e.id WHERE ${scope} ORDER BY l.item`).all(...mine).map(r => r.item);
  const who = c.prepare(`SELECT e.creature_uuid id FROM creature_explorations e WHERE ${REAL} AND e.user_id = ? GROUP BY e.creature_uuid ORDER BY MAX(e.claimed_ms) DESC`).all(userId).map(r => r.id);
  return { trips, next, count: n.n, adventures: n.adventures ?? 0, totals, since: c.prepare(`SELECT MIN(e.claimed_ms) t FROM creature_explorations e WHERE ${scope}`).get(...mine).t,
    filters: { zones, items, seeds: items.some(forage.isSeed), creatures: who, days: PERIODS }, ..._names(trips, { items, creatures: who }) };
}

// ── Fiche de retour ──────────────────────────────────────────────────────────────

const _due = (userId, nowMs) => conn().prepare(`SELECT e.* FROM creature_explorations e JOIN creatures c ON c.uuid = e.creature_uuid
  WHERE e.user_id = ? AND e.status = 'away' AND e.test = 0 AND e.ends_ms <= ? AND c.owner_id = e.user_id AND c.retired_at IS NULL ORDER BY e.ends_ms, e.id`).all(userId, nowMs);

/**
 * `ready` = rentrés, rien n'est encore versé (le butin reste caché, le lieu d'une aventure aussi) ; `trips` = récupérés, fiche pas encore lue ; `nextMs` = prochain
 * retour. Lecture seule.
 */
function recap(userId, nowMs = Date.now()) {
  const due = _due(userId, nowMs), x = _explore(), s = x.settings();
  const rows = conn().prepare('SELECT e.* FROM creature_trip_recaps r JOIN creature_explorations e ON e.id = r.exploration_id WHERE r.user_id = ? AND r.seen_ms IS NULL ORDER BY r.claimed_ms, r.exploration_id LIMIT ?').all(userId, RECAP_MAX);
  const trips = _views(rows), ready = due.slice(0, RECAP_MAX).map(e => {
    const z = e.kind === 'adventure' ? null : x.zoneById(e.zone_id, s), p = _json(e.params, {});
    return { uuid: e.uuid, creature: e.creature_uuid, kind: e.kind === 'adventure' ? 'adventure' : worlds.byId(p.mode) ? 'special' : p.cart ? 'long' : 'harvest', endedAt: e.ends_ms, ...(z ? { place: { id: z.id, names: z.names, icon: z.icon ?? null, thumb: z.thumb ?? null } } : {}) };
  });
  const next = conn().prepare("SELECT MIN(ends_ms) t FROM creature_explorations WHERE user_id = ? AND status = 'away' AND test = 0 AND ends_ms > ?").get(userId, nowMs).t;
  return { ready, readyCount: due.length, trips, nextMs: next == null ? null : next - nowMs, ..._names(trips, { creatures: ready.map(r => r.creature) }) };
}

/** Récupère toutes les sorties rentrées, aventures comprises. Rejouable sans risque : une sortie déjà récupérée (autre appareil, renvoi) est simplement passée. */
function collect(userId, body = {}) {
  const x = _explore(), req = String(body?.requestId ?? '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(req)) throw new x.ExploreError(400, 'Clé de requête invalide.', 'bad_request_id');
  let claimed = 0;
  for (const e of _due(userId, Date.now()).slice(0, RECAP_MAX)) {
    try { x.claim(userId, { creatureUuid: e.creature_uuid, requestId: crypto.createHash('sha256').update(`${req}:${e.uuid}`).digest('hex').slice(0, 40) }); claimed++; }
    catch (err) { if (!(err instanceof x.ExploreError) || err.status !== 409) throw err; }
  }
  return { claimed };
}

/** Fiche lue : ces sorties ne s'annoncent plus, sur aucun appareil. Un lieu découvert montré ici est lu aussi dans Exploration (#188). */
function seen(userId, body = {}, nowMs = Date.now()) {
  const ids = Array.isArray(body?.trips) ? [...new Set(body.trips.map(String))].slice(0, RECAP_MAX) : [];
  return db.runTransaction(() => {
    let n = 0;
    for (const uuid of ids) {
      const e = conn().prepare('SELECT id, kind, zone_id FROM creature_explorations WHERE uuid = ? AND user_id = ?').get(uuid, userId); if (!e) continue;
      n += conn().prepare('UPDATE creature_trip_recaps SET seen_ms = ? WHERE exploration_id = ? AND user_id = ? AND seen_ms IS NULL').run(nowMs, e.id, userId).changes;
      if (e.kind === 'adventure') require('./adventures').markSeen(userId, e.zone_id, nowMs);
    }
    return { seen: n };
  });
}
/** Lieu découvert lu dans Exploration : la fiche de retour de cette aventure ne le répète pas. */
function placeSeen(userId, placeId, nowMs = Date.now()) {
  conn().prepare(`UPDATE creature_trip_recaps SET seen_ms = ? WHERE user_id = ? AND seen_ms IS NULL AND exploration_id IN
    (SELECT id FROM creature_explorations WHERE user_id = ? AND kind = 'adventure' AND zone_id = ?)`).run(nowMs, userId, userId, String(placeId));
}

// ── Diagnostic (panel, lecture seule) ────────────────────────────────────────────

const AUDIT_MAX = 5000;
/** Compare, pour les derniers retours réels : butin figé au départ, registre de butin et mouvement d'inventaire. Aucune correction, aucun crédit, aucun joueur nommé. */
function audit() {
  const c = conn(), led = new Map(), loot = new Map(), bonus = { cart: { n: 0, qty: 0 }, bag: { n: 0, qty: 0 }, level: { n: 0, qty: 0 }, sure: { n: 0, qty: 0 } }, versions = {}, odd = [];
  for (const r of c.prepare("SELECT ref, item, SUM(delta) qty, COUNT(*) n FROM inventory_ledger WHERE kind = 'exploration' AND ref LIKE 'explore:%' GROUP BY ref, item").iterate()) led.set(`${r.ref.slice(8)}|${r.item}`, r);
  const list = c.prepare(`SELECT e.* FROM creature_explorations e WHERE ${REAL} AND e.kind = 'expedition' ORDER BY e.id DESC LIMIT ?`).all(AUDIT_MAX);
  for (const r of c.prepare('SELECT exploration_id id, item, qty FROM creature_explore_loot WHERE test = 0 AND exploration_id >= ?').iterate(list.at(-1)?.id ?? 0)) loot.set(r.id, [...(loot.get(r.id) ?? []), r]);
  let lines = 0, noDetail = 0;
  for (const e of list) {
    const p = _json(e.params, {}), rows = loot.get(e.id) ?? [], b = breakdown(rows, p, e.seed_gift), frozen = _json(e.loot, {}), v = `v${p.rev ?? 1}`;
    if (e.seed_gift) frozen[e.seed_gift] = (frozen[e.seed_gift] ?? 0) + 1;
    versions[v] = (versions[v] ?? 0) + 1; if (!b.detail) noDetail++;
    for (const l of b.lines) {
      lines++; for (const x of l.parts ?? []) { bonus[x.k].n++; bonus[x.k].qty += x.qty; }
      const m = led.get(`${e.uuid}|${l.item}`), why = !m ? 'aucun mouvement d\'inventaire' : m.n > 1 ? `${m.n} mouvements` : m.qty !== l.qty ? `inventaire +${m.qty}` : frozen[l.item] !== l.qty ? `tiré ${frozen[l.item] ?? 0}` : null;
      if (why) odd.push({ trip: e.uuid, version: v, item: l.item, credited: l.qty, why });
    }
    // Un butin écarté par le garde-fou « ressource de mine » (#158) est normal ; il est seulement signalé
    for (const [i, q] of Object.entries(frozen)) if (q > 0 && !rows.some(r => r.item === i)) odd.push({ trip: e.uuid, version: v, item: i, credited: 0, why: `tiré ${q}, non versé` });
  }
  return { trips: list.length, lines, noDetail, bonus, versions, odd: odd.slice(0, 50), oddCount: odd.length, unread: c.prepare('SELECT COUNT(*) n FROM creature_trip_recaps WHERE seen_ms IS NULL').get().n };
}

/**
 * Joueur (401 invité ; 404 si les Diglings sont fermés à ce compte) :
 *   GET  /api/trips          ?creature=&zone=&item=&days=&before=   historique
 *   GET  /api/trips/recap                                           retours à récupérer ou à lire
 *   POST /api/trips/collect  { requestId }                          récupère tout ce qui est rentré, puis la fiche
 *   POST /api/trips/seen     { trips: [uuid] }                      fiche lue
 * Admin : GET /api/admin/trips  diagnostic
 */
function register(app, { limit, requireAdmin }) {
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try {
      const out = require('./creatures').viewAccess(uid) ? fn(uid, req) : null;
      return out ? res.json(out) : res.status(404).json({ error: 'Introuvable.', code: 'not_found' });
    } catch (err) {
      if (err instanceof _explore().ExploreError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${method.toUpperCase()} ${path}]`, err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  });
  player('get', '/api/trips', limit.profile, (uid, req) => history(uid, req.query));
  player('get', '/api/trips/recap', limit.profile, uid => recap(uid));
  player('post', '/api/trips/collect', limit.creatures, (uid, req) => ({ ok: true, ...collect(uid, req.body ?? {}), ...recap(uid) }));
  player('post', '/api/trips/seen', limit.creatures, (uid, req) => ({ ok: true, ...seen(uid, req.body ?? {}) }));
  app.get('/api/admin/trips', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(audit()); } catch (err) { console.error('[GET /api/admin/trips]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
  });
}

module.exports = { PAGE, RECAP_MAX, SEEDS, init, credited, breakdown, history, recap, collect, seen, placeSeen, audit, register };
