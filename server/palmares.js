'use strict';
/**
 * palmares.js — Palmarès par activité (#250, GO du propriétaire du 29/12/2026) : records honorifiques, à côté du classement officiel de la saison.
 *
 *   - AUCUN EFFET sur la saison : ce module n'écrit jamais dans le score officiel (blocs manuels validés, #73), les ligues, les points de mérite, les
 *     promotions ni les archives, et ne donne jamais rien (ni monnaie, ni objet, ni bonus). Pas de total entre catégories.
 *   - REGISTRE `MEASURES` : une mesure = clé stable, catégorie, source serveur, périodes, couverture, porte. Un seul tableau à l'écran, quelle que soit la
 *     longueur du registre. Nouvelle mesure : une entrée ici et ses textes dans public/js/palmares.js (contrôlé par test/palmares-250.test.js).
 *   - PÉRIODES : `season` (depuis le début de la saison en cours) et `all`. `since` = date de départ d'une source incomplète, toujours affichée ; null =
 *     la source existe depuis le premier jour de l'activité. Rien n'est reconstruit depuis un stock ou une déclaration du navigateur.
 *   - MATÉRIAUX : `palmares_ore`, blocs ordinaires cassés à la main, un par un. Le compte vient de harvest.js (#210), qui le borne déjà par les blocs validés de ce
 *     matériau et les blocs manuels validés : ni Auto-Dig, rune, bombe, coffre, achat, don, ni bonus de récolte (un bloc = 1, quels que soient les bonus).
 *     Compté dès la mise en service, même mesure ou drapeau fermés, pour que la date de départ reste vraie.
 *   - ÉLIGIBILITÉ : compte existant, hors compte de recette (#270) et comptes de test (#90). Un joueur peut se retirer des palmarès : il garde ses propres chiffres.
 *   - ÉGALITÉS : premier arrivé à ce résultat, puis identifiant. Entièrement déterministe.
 *   - CHARGE : un calcul par mesure et par période, gardé 30 s, partagé par tous les visiteurs ; pages découpées dans ce résultat.
 *   - DRAPEAU `palmares` (#131) : OFF = vue absente, classement officiel inchangé.
 */
const db       = require('./db');
const previews = require('./previews');

const KEY = 'palmares', CACHE_MS = 30_000, CACHE_MAX = 200, PAGE_FIRST = 10, PAGE_MAX = 50;
const conn = () => db.getDb();
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); clearCache(); };
let _ready = false;

class PalmaresError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS palmares_ore (
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      season_id INTEGER NOT NULL,
      item      TEXT    NOT NULL,
      blocks    INTEGER NOT NULL CHECK (blocks > 0),
      at_ms     INTEGER NOT NULL,
      PRIMARY KEY (user_id, season_id, item)
    );
    CREATE INDEX IF NOT EXISTS idx_palmares_ore ON palmares_ore (item, season_id, blocks);
    CREATE TABLE IF NOT EXISTS palmares_prefs (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, hidden INTEGER NOT NULL DEFAULT 0, updated_ms INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS palmares_settings (id INTEGER PRIMARY KEY CHECK (id = 1), off TEXT NOT NULL DEFAULT '[]', ore_since_ms INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS palmares_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at_ms INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, details TEXT);
  `);
  conn().prepare("INSERT OR IGNORE INTO palmares_settings (id, off, ore_since_ms) VALUES (1, '[]', ?)").run(_now());
  _ready = true; clearCache();
}

/** Blocs ordinaires cassés à la main, validés, jamais comptés avant. Appelé par harvest.js dans SA transaction : même garantie d'unicité. */
function creditOre(userId, seasonId, item, blocks) {
  if (!_ready || !(blocks > 0)) return;
  conn().prepare(`INSERT INTO palmares_ore (user_id, season_id, item, blocks, at_ms) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, season_id, item) DO UPDATE SET blocks = blocks + excluded.blocks, at_ms = excluded.at_ms`).run(userId, seasonId, item, blocks, _now());
}

// ── Registre ────────────────────────────────────────────────────────────────────

const pub = key => () => { try { return previews.settings(key).mode === 'public'; } catch (_) { return false; } };
const sql = (q, ...a) => conn().prepare(q).all(...a);
/** Date SQLite (UTC) → millisecondes. */
const MS = col => `CAST(ROUND((julianday(${col}) - 2440587.5) * 86400000) AS INTEGER)`;
/** Première saison ouverte après la validation serveur de la profondeur (#9, 30/10/2026). */
const DEPTH_SINCE = '2026-10-30 15:45:00';

/**
 * `rows({ from, seasonId, item })` → [{ user_id, value, at }] ; `from` : début de la période en ms (0 = tout). `at` : date à laquelle ce résultat a été atteint.
 * `source` : explication pour le panel. `periods` : la première est celle affichée d'abord.
 */
const MEASURES = [
  { key: 'ore', cat: 'mine', periods: ['season', 'all'], filter: 'item', gate: () => true,
    since: () => conn().prepare('SELECT ore_since_ms v FROM palmares_settings WHERE id = 1').get().v,
    source: 'palmares_ore : blocs ordinaires manuels validés (harvest.js), 1 par bloc, sans Auto-Dig, rune, bombe ni bonus',
    rows: p => (p.seasonId ? sql('SELECT user_id, blocks value, at_ms at FROM palmares_ore WHERE item = ? AND season_id = ?', p.item, p.seasonId)
      : sql('SELECT user_id, SUM(blocks) value, MAX(at_ms) at FROM palmares_ore WHERE item = ? GROUP BY user_id', p.item)) },
  { key: 'depth', cat: 'mine', periods: ['season', 'all'], gate: () => true, since: () => Date.parse(`${DEPTH_SINCE.replace(' ', 'T')}Z`),
    source: 'season_rankings.max_depth : profondeur retenue par le serveur (Auto-Dig compris), joueurs classés',
    // Même entrée que la saison officielle (au moins un bloc manuel validé)
    rows: p => sql(`SELECT r.user_id, r.max_depth value, r.max_depth_reached_at at FROM season_rankings r JOIN seasons s ON s.id = r.season_id
      WHERE r.is_active = 1 AND r.effective_manual_blocks > 0 AND r.max_depth > 0 AND s.start_at >= ? ${p.seasonId ? 'AND r.season_id = ?' : ''}`, DEPTH_SINCE, ...(p.seasonId ? [p.seasonId] : [])) },
  { key: 'species', cat: 'diglings', periods: ['all', 'season'], gate: pub('creatures'), since: () => null,
    source: 'creatures : espèces distinctes écloses par ce compte, hors essais, bac à sable et œufs offerts par l\'administration',
    rows: p => sql(`SELECT user_id, COUNT(*) value, MAX(first) at FROM (SELECT c.original_owner_id user_id, c.species_id, MIN(${MS('c.hatched_at')}) first FROM creatures c
      JOIN creature_eggs e ON e.uuid = c.egg_uuid WHERE c.scope = 'real' AND c.synthetic = 0 AND c.test = 0 AND e.channel NOT IN ('admin', 'vip') GROUP BY 1, 2) WHERE first >= ? GROUP BY user_id`, p.from) },
  { key: 'expeditions', cat: 'diglings', periods: ['season', 'all'], gate: pub('creatures'), since: () => null,
    source: 'creature_explorations : sorties réelles terminées, butin récupéré (essais exclus)',
    rows: p => sql("SELECT user_id, COUNT(*) value, MAX(claimed_ms) at FROM creature_explorations WHERE status = 'claimed' AND test = 0 AND claimed_ms >= ? GROUP BY user_id", p.from) },
  { key: 'puzzles', cat: 'challenges', periods: ['season', 'all'], gate: () => pub('filons')() || pub('galleries')(), since: () => null,
    source: 'filon_solves + gallery_solves : grilles différentes réussies, une fois chacune (rejouer ne compte pas)',
    rows: p => sql(`SELECT user_id, COUNT(*) value, MAX(first_ms) at FROM (SELECT user_id, first_ms FROM filon_solves UNION ALL SELECT user_id, first_ms FROM gallery_solves)
      WHERE first_ms >= ? GROUP BY user_id`, p.from) },
  { key: 'tower', cat: 'challenges', periods: ['all'], gate: pub('tower'), since: () => null,
    source: 'tower_clears : étage permanent le plus haut réussi (défis du jour et essais exclus)',
    rows: () => sql(`SELECT t.user_id, t.n value, MIN(t.first_ms) at FROM (SELECT user_id, CAST(SUBSTR(slot, 2) AS INTEGER) n, first_ms FROM tower_clears WHERE slot GLOB 'e[0-9]*') t
      JOIN (SELECT user_id, MAX(CAST(SUBSTR(slot, 2) AS INTEGER)) top FROM tower_clears WHERE slot GLOB 'e[0-9]*' GROUP BY user_id) m ON m.user_id = t.user_id AND m.top = t.n GROUP BY t.user_id`) },
  { key: 'survival', cat: 'challenges', periods: ['season', 'all'], gate: pub('survival'), since: () => null,
    source: 'survival_runs : plus grand nombre de vagues gagnées en une épreuve terminée (en cours, annulées et essais exclus)',
    rows: p => sql(`SELECT r.user_id, r.waves value, MIN(r.ended_ms) at FROM survival_runs r JOIN (SELECT user_id, MAX(waves) top FROM survival_runs
      WHERE status IN ('lost', 'left', 'capped') AND ended_ms >= ? GROUP BY user_id) m ON m.user_id = r.user_id AND m.top = r.waves
      WHERE r.status IN ('lost', 'left', 'capped') AND r.ended_ms >= ? AND r.waves > 0 GROUP BY r.user_id`, p.from, p.from) },
  { key: 'harvests', cat: 'village', periods: ['season', 'all'], gate: pub('crops'), since: () => null,
    source: 'village_crops : cultures réelles menées jusqu\'à la récolte (arrachées et bac à sable exclus)',
    rows: p => sql("SELECT user_id, COUNT(*) value, MAX(ended_ms) at FROM village_crops WHERE scope = 'real' AND ended = 'harvest' AND ended_ms >= ? GROUP BY user_id", p.from) },
  { key: 'collections', cat: 'collections', periods: ['all'], gate: () => true, since: () => null,
    source: 'weekly_trophies : collections de la semaine complètes (7/7), une fois par série',
    rows: () => sql(`SELECT user_id, COUNT(*) value, MAX(${MS('earned_at')}) at FROM weekly_trophies GROUP BY user_id`) },
];
const BY_KEY = new Map(MEASURES.map(m => [m.key, m]));

// ── Accès et réglages ────────────────────────────────────────────────────────────

const mode = () => { try { return previews.settings(KEY).mode; } catch (_) { return 'off'; } };
const isPublic = () => mode() === 'public';
/** Ouvert à ce visiteur. Public : comme le classement officiel, aussi pour un invité. */
function open(userId) { return isPublic() || (!!userId && previews.access(KEY, userId).allowed === true); }
const offKeys = () => { try { return new Set(JSON.parse(conn().prepare('SELECT off FROM palmares_settings WHERE id = 1').get().off)); } catch (_) { return new Set(); } };
const gateOpen = m => { try { return m.gate() === true; } catch (_) { return false; } };
const _log = (actor, action, details) => conn().prepare('INSERT INTO palmares_log (at_ms, actor, action, details) VALUES (?, ?, ?, ?)').run(_now(), actor, action, JSON.stringify(details));

function updateSettings({ off } = {}, { actor = 'admin' } = {}) {
  if (!Array.isArray(off) || off.some(k => !BY_KEY.has(k))) throw new PalmaresError(400, 'Mesure inconnue.', 'bad_measure');
  const was = [...offKeys()].sort(), next = [...new Set(off)].sort();
  if (JSON.stringify(was) === JSON.stringify(next)) return { changed: false };
  db.runTransaction(() => { conn().prepare('UPDATE palmares_settings SET off = ? WHERE id = 1').run(JSON.stringify(next)); _log(actor, 'mesures', { avant: was, après: next }); });
  clearCache();
  return { changed: true };
}

// ── Calcul ──────────────────────────────────────────────────────────────────────

const _cache = new Map();
function clearCache() { _cache.clear(); }

const _ms = v => { if (v == null) return null; if (typeof v === 'number') return v; const n = Number(v); return Number.isFinite(n) ? n : (Date.parse(`${String(v).replace(' ', 'T')}Z`) || null); };
/** Ordre unique : résultat ↓, premier arrivé ↑ (sans date : atteint avant le suivi, donc en premier), identifiant ↑. */
const order = (a, b) => b.value - a.value || (a.at ?? -1) - (b.at ?? -1) || a.user_id - b.user_id;

/** Résultat complet d'une mesure : { ranked: [{ rank, user_id, username, value }], values: Map (tous les comptes), at }. */
function compute(m, { period, item, season }) {
  const from = period === 'season' ? _ms(season.start_at) : 0;
  const best = new Map();
  for (const r of m.rows({ from, seasonId: period === 'season' ? season.id : null, item })) {
    const row = { user_id: r.user_id, value: Number(r.value), at: _ms(r.at) }, was = best.get(r.user_id);
    if (row.value > 0 && (!was || order(row, was) < 0)) best.set(r.user_id, row);   // une seule ligne par joueur (meilleure saison pour un record)
  }
  const names = new Map(sql(`SELECT id, username FROM users WHERE ${db.NOT_QA('id')} AND id NOT IN (SELECT user_id FROM test_accounts)
    AND id NOT IN (SELECT user_id FROM palmares_prefs WHERE hidden = 1)`).map(u => [u.id, u.username]));
  const ranked = [...best.values()].filter(r => names.has(r.user_id)).sort(order).map((r, i) => ({ ...r, rank: i + 1, username: names.get(r.user_id) }));
  return { ranked, ranks: new Map(ranked.map(r => [r.user_id, r.rank])), values: new Map([...best.values()].map(r => [r.user_id, r.value])), at: _now() };
}
function _result(m, q) {
  const k = `${m.key}|${q.period}|${q.period === 'season' ? q.season.id : ''}|${q.item ?? ''}`, hit = _cache.get(k);
  if (hit && _now() - hit.at < CACHE_MS && _now() >= hit.at) return hit;
  const out = compute(m, q);
  _cache.delete(k); _cache.set(k, out);
  if (_cache.size > CACHE_MAX) _cache.delete(_cache.keys().next().value);
  return out;
}

/** Matériaux proposés : ceux déjà comptés chez quelqu'un, plus pierre et charbon ; jamais un tableau vide par minerai inconnu. */
function items() {
  const seen = new Set(['pierre', 'charbon', ...sql('SELECT DISTINCT item FROM palmares_ore').map(r => r.item)]);
  return [...require('./monuments').materials().values()].filter(x => seen.has(x.id)).sort((a, b) => a.minDepth - b.minDepth || (a.id < b.id ? -1 : 1)).map(x => x.id);
}
const measures = () => { const off = offKeys(); return MEASURES.filter(m => !off.has(m.key) && gateOpen(m)); };

/** Sommaire : mesures ouvertes, matériaux, choix de visibilité du compte. */
function overview(userId) {
  if (!open(userId)) throw new PalmaresError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const season = db.getActiveSeason();
  return { measures: measures().map(m => ({ key: m.key, cat: m.cat, periods: m.periods, since: m.since(), ...(m.filter ? { items: items() } : {}) })),
    season: season ? { id: season.id, name: season.name, startMs: _ms(season.start_at) } : null,
    hidden: userId ? !!conn().prepare('SELECT hidden FROM palmares_prefs WHERE user_id = ?').get(userId)?.hidden : null };
}

const _int = (v, def, lo, hi) => { if (v === undefined) return def; const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new PalmaresError(400, 'Paramètre invalide.', 'bad_page'); return n; };
/** Un tableau : lignes `offset` … `offset + limit`, et le résultat du visiteur même hors page. Jamais de date d'activité ni de détail d'un autre joueur. */
function table(userId, key, query = {}) {
  if (!open(userId)) throw new PalmaresError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const m = measures().find(x => x.key === key);
  if (!m) throw new PalmaresError(404, 'Palmarès indisponible.', 'closed');
  const period = query.period ?? m.periods[0], offset = _int(query.offset, 0, 0, 1e6), limit = _int(query.limit, PAGE_FIRST, 1, PAGE_MAX);
  if (!m.periods.includes(period)) throw new PalmaresError(400, 'Période inconnue.', 'bad_period');
  let item = null;
  if (m.filter) { item = query.item ?? 'pierre'; if (!items().includes(item)) throw new PalmaresError(400, 'Matériau inconnu.', 'bad_item'); }
  const season = db.getActiveSeason();
  if (period === 'season' && !season) return { key, period, item, rows: [], total: 0, me: null, at: _now() };
  const r = _result(m, { period, item, season });
  let rows = r.ranked.slice(offset, offset + limit).map(x => ({ rank: x.rank, userId: x.user_id, username: x.username, value: x.value }));
  try { rows = require('./earlyAccess').markRows(rows); } catch (_) { /* étoile des pionniers facultative */ }
  return { key, period, item, rows, total: r.ranked.length, at: r.at, me: userId ? { value: r.values.get(userId) ?? 0, rank: r.ranks.get(userId) ?? null } : null };
}

function setHidden(userId, hidden) {
  if (!open(userId)) throw new PalmaresError(404, 'Fonctionnalité indisponible.', 'preview_off');
  if (typeof hidden !== 'boolean') throw new PalmaresError(400, 'Choix invalide.', 'bad_hidden');
  conn().prepare('INSERT INTO palmares_prefs (user_id, hidden, updated_ms) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET hidden = excluded.hidden, updated_ms = excluded.updated_ms').run(userId, hidden ? 1 : 0, _now());
  clearCache();
  return { hidden };
}

// ── Panel ───────────────────────────────────────────────────────────────────────

function adminView() {
  const off = offKeys(), season = db.getActiveSeason();
  return { feature: mode(), hiddenPlayers: conn().prepare('SELECT COUNT(*) n FROM palmares_prefs WHERE hidden = 1').get().n,
    measures: MEASURES.map(m => {
      let players = null, error = null;
      const period = season ? m.periods[0] : 'all';
      try { players = m.filter ? sql('SELECT COUNT(DISTINCT user_id) n FROM palmares_ore')[0].n : compute(m, { period, item: null, season }).ranked.length; } catch (err) { error = err.message; }
      return { key: m.key, cat: m.cat, periods: m.periods, source: m.source, since: m.since(), on: !off.has(m.key), open: gateOpen(m), players, error };
    }),
    log: sql('SELECT at_ms at, actor, action, details FROM palmares_log ORDER BY id DESC LIMIT 20') };
}
/** Contrôle à la demande : recalcul complet de chaque tableau (ordre, un joueur = une ligne, comptes écartés) ; matériaux jamais au-dessus des blocs validés du joueur. */
function verify({ actor = 'admin' } = {}) {
  const season = db.getActiveSeason(), out = [];
  const barred = new Set(sql('SELECT user_id FROM qa_accounts UNION SELECT user_id FROM test_accounts UNION SELECT user_id FROM palmares_prefs WHERE hidden = 1').map(r => r.user_id));
  for (const m of MEASURES) for (const period of m.periods) for (const item of m.filter ? items() : [null]) {
    if (period === 'season' && !season) continue;
    try {
      const list = compute(m, { period, item, season }).ranked;
      out.push({ key: m.key, period, item, players: list.length, ok: new Set(list.map(x => x.user_id)).size === list.length
        && list.every((x, i) => Number.isInteger(x.value) && x.value > 0 && !barred.has(x.user_id) && (!i || list[i - 1].value >= x.value)) });
    } catch (err) { out.push({ key: m.key, period, item, players: 0, ok: false, error: err.message }); }
  }
  const over = sql(`SELECT o.user_id, o.item, SUM(o.blocks) counted, COALESCE(MAX(b.value), 0) validated FROM palmares_ore o
    LEFT JOIN badge_player_stats b ON b.user_id = o.user_id AND b.stat = 'blocks:' || o.item GROUP BY o.user_id, o.item HAVING counted > validated`);
  const res = { checks: out.length, failed: out.filter(x => !x.ok), over };
  clearCache(); _log(actor, 'vérification', { contrôles: res.checks, échecs: res.failed.length, dépassements: over.length });
  return res;
}

// ── Ouverture et routes ─────────────────────────────────────────────────────────

const OPENING = { id: 'issue250-palmares-public-2026-12-31',
  note: 'GO écrit du propriétaire du 29/12/2026 (#250) : Palmarès par activité, V1 déployée selon le workflow bêta sans GO supplémentaire ; honorifique, sans effet sur la saison officielle' };
/** Ouvre une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try {
    return db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const done = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_palmares', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), first ? 'applied' : 'skipped');
      console.log(`[palmarès] Décision ${d.id} : ${JSON.stringify(done)}`);
      return { id: d.id, done };
    });
  } catch (err) {
    console.warn(`[palmarès] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

function register(app, { limit, requireAdmin, actorOf }) {
  const route = (method, path, mw, fn) => app[method](path, ...mw, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.json(fn(req)); } catch (err) {
      if (err instanceof PalmaresError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${method.toUpperCase()} ${path}]`, err);
      return res.status(500).json({ error: 'Erreur serveur.' });
    }
  });
  const uid = req => req.session.userId ?? null;
  route('get', '/api/palmares', [limit.profile], req => overview(uid(req)));
  route('get', '/api/palmares/:key', [limit.profile], req => table(uid(req), req.params.key, req.query));
  route('put', '/api/palmares/visibility', [limit.profile], req => { if (!uid(req)) throw new PalmaresError(401, 'Non connecté.', 'no_session'); return setHidden(uid(req), req.body?.hidden); });
  route('get', '/api/admin/palmares', [requireAdmin], () => adminView());
  route('put', '/api/admin/palmares', [requireAdmin], req => ({ ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...adminView() }));
  route('post', '/api/admin/palmares/verify', [requireAdmin], req => ({ result: verify({ actor: actorOf(req) }), ...adminView() }));
}

module.exports = { KEY, OPENING, MEASURES, DEPTH_SINCE, PalmaresError, init, creditOre, isPublic, open, updateSettings, clearCache, items, measures, overview, table, setHidden, adminView, verify, applyOpening, register, _setNow };
