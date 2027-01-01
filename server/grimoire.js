'use strict';
/**
 * grimoire.js — « Grimoire des voiles » (#292, GO du propriétaire du 31/12/2026) : cinq morceaux d'une page, une incantation, un œuf Esprit.
 *
 *   - MORCEAUX : cinq objets distincts et permanents, un par activité (`source`). Chaque action réelle tente sa chance, avec une garantie au bout de `max` actions.
 *       mine      bloc ordinaire fini à la main et validé (creatures.ordinaryProgress, même preuve que les sceaux #232, curseur propre)
 *       challenge première réussite d'une grille ou d'un palier d'Épreuves, ou fin d'une Survie d'au moins une vague
 *       trip      Récolte récupérée      discovery  Découverte récupérée      harvest  culture ou verger récolté
 *     VOIE DE SECOURS : le morceau du minage trouvé, chaque série de `altBlocks` blocs ordinaires donne un morceau manquant, quel qu'il soit. La quête se
 *     termine donc toujours, sans village, Digling, événement, autre joueur ni partie payante. Au plus `dailyMax` morceaux par jour (Bruxelles) : au plafond, les
 *     actions comptent encore et la garantie atteinte est servie à la prochaine action permise. Jamais de doublon ; page complète = plus aucun tirage.
 *   - PAGE : assemblée par le joueur, puis l'INCANTATION (cinq signes dans l'ordre, au doigt, à la souris ou au clavier). Aucun coût, rien n'est consommé.
 *   - ŒUF : un seul par compte pour toujours. `grimoire_rites` est écrite dans la transaction de l'œuf et survit à l'éclosion, aux saisons et à la remise à zéro
 *     du compte de recette (#270) ; la clé d'émission protège une seconde fois.
 *   - Aucun autre tirage, gain ou curseur n'est lu ni modifié. Les essais gratuits n'appellent jamais `act`.
 * Une autre page = une ligne dans PAGES (et son édition) ; les réglages valent pour toutes, une page se cherche après l'autre.
 * DRAPEAU `grimoire` (#131) : OFF = plus de morceau, d'incantation ni d'onglet ; morceaux, compteurs et œufs conservés.
 */
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const { dayOf } = require('./filons');
const { EDITION_ID } = require('./spiritSpecies292');

const KEY = 'grimoire', VOICE = 'grimoire_voice';
const SOURCES = ['mine', 'challenge', 'trip', 'discovery', 'harvest'];
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const PAGES = [{ id: 'voiles', editionId: EDITION_ID, names: N('Grimoire des voiles', 'Grimoire of Veils', 'Grimoire van de Sluiers', 'Grimorio de los Velos', 'Grimorio dei Veli'),
  formula: 'Issa velu, noro thil amé',
  spoken: N('Que le voile s\'ouvre, que l\'esprit s\'éveille', 'Let the veil open, let the spirit awaken', 'Laat de sluier opengaan, laat de geest ontwaken', 'Que el velo se abra, que el espíritu despierte', 'Che il velo si apra, che lo spirito si risvegli'), signs: 5, pieces: SOURCES.map((source, i) => ({ id: `p${i + 1}`, source })) }];
const BY_ID = new Map(PAGES.map(p => [p.id, p]));
/** Barème provisoire et réversible (tools/balance/grimoire-292-sim.js) : `pct` = chance par action, `max` = garantie ; `max` 0 ferme la source, la voie de secours reste. */
const DEFAULTS = { dailyMax: 2, altBlocks: 250, mineDepth: 40,
  sources: { mine: { pct: 1.5, max: 120 }, challenge: { pct: 40, max: 3 }, trip: { pct: 20, max: 6 }, discovery: { pct: 35, max: 3 }, harvest: { pct: 20, max: 6 } } };
const LIMITS = { dailyMax: [1, 5], altBlocks: [20, 5000], mineDepth: [0, 1000], pct: [0, 100], max: [0, 2000] };

class GrimoireError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now(), _rand = Math.random;
const _setNow = fn => { _now = fn || (() => Date.now()); };
const _setRand = fn => { _rand = fn || Math.random; };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS grimoire_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS grimoire_cursors (
      user_id       INTEGER PRIMARY KEY,
      last_manual   INTEGER NOT NULL,
      last_ordinary INTEGER,
      last_fossil   INTEGER,
      last_depth    INTEGER NOT NULL,
      season_id     INTEGER
    );
    CREATE TABLE IF NOT EXISTS grimoire_counts (
      user_id INTEGER NOT NULL,
      page_id TEXT    NOT NULL,
      source  TEXT    NOT NULL,
      n       INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0),
      PRIMARY KEY (user_id, page_id, source)
    );
    CREATE TABLE IF NOT EXISTS grimoire_pieces (
      user_id  INTEGER NOT NULL,
      page_id  TEXT    NOT NULL,
      piece    TEXT    NOT NULL,
      source   TEXT    NOT NULL,
      via      TEXT    NOT NULL CHECK (via IN ('luck', 'sure', 'alt')),
      tries    INTEGER NOT NULL,
      depth    INTEGER,
      found_ms INTEGER NOT NULL,
      seen_ms  INTEGER,
      PRIMARY KEY (user_id, page_id, piece)
    );
    CREATE TABLE IF NOT EXISTS grimoire_rites (
      user_id      INTEGER NOT NULL,
      page_id      TEXT    NOT NULL,
      assembled_ms INTEGER NOT NULL,
      done_ms      INTEGER,
      egg_uuid     TEXT,
      PRIMARY KEY (user_id, page_id)
    );
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

function open(userId) { try { const a = previews.access(KEY, userId); return a.allowed === true && a.reason !== 'test'; } catch (_) { return false; } }
/** Formule à réciter au micro (#293) : drapeau `grimoire_voice`. Le navigateur écoute et compare ; le serveur ne reçoit ni son, ni texte, ni choix, et juge l'incantation comme avant. */
const spoken = (userId, p) => { try { return previews.access(VOICE, userId).allowed === true ? p.spoken : null; } catch (_) { return null; } };
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function _must(userId) { if (!open(userId)) throw new GrimoireError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM grimoire_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { ...DEFAULTS, ...d, sources: Object.fromEntries(SOURCES.map(k => [k, { ...DEFAULTS.sources[k], ...d.sources?.[k] }])), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
/** Réglages du panel : valent pour les actions suivantes, morceaux et compteurs conservés. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const pack = s => ({ dailyMax: s.dailyMax, altBlocks: s.altBlocks, mineDepth: s.mineDepth, sources: structuredClone(s.sources) });
  const was = pack(settings()), next = pack(was);
  const num = (v, k, label) => {
    const [lo, hi] = LIMITS[k], ok = k === 'pct' ? typeof v === 'number' && Number.isFinite(v) : Number.isInteger(v);
    if (!ok || v < lo || v > hi) throw new GrimoireError(400, `${label} : nombre ${k === 'pct' ? '' : 'entier '}entre ${lo} et ${hi}.`, 'bad_setting');
    return Math.round(v * 100) / 100;
  };
  for (const k of ['dailyMax', 'altBlocks', 'mineDepth']) if (input[k] !== undefined) next[k] = num(input[k], k, k);
  for (const [id, x] of Object.entries(input.sources ?? {})) {
    if (!SOURCES.includes(id) || !x || typeof x !== 'object') throw new GrimoireError(400, `Source inconnue : ${String(id).slice(0, 30)}.`, 'bad_setting');
    for (const k of ['pct', 'max']) if (x[k] !== undefined) next.sources[id][k] = num(x[k], k, `${id}, ${k}`);
  }
  if (!next.sources.mine.max) throw new GrimoireError(400, 'Minage : garantie obligatoire, c\'est l\'entrée de la quête.', 'bad_setting');
  const data = JSON.stringify(next);
  if (data === JSON.stringify(was)) return { changed: false };
  conn().prepare(`INSERT INTO grimoire_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data, actor);
  console.log(`[grimoire] Réglages modifiés par ${actor} : ${data}`);
  return { changed: true };
}

// ── Morceaux ─────────────────────────────────────────────────────────────────────

const _pieces = (userId, pageId) => conn().prepare('SELECT * FROM grimoire_pieces WHERE user_id = ? AND page_id = ?').all(userId, pageId);
const _rite = (userId, pageId) => conn().prepare('SELECT * FROM grimoire_rites WHERE user_id = ? AND page_id = ?').get(userId, pageId) ?? null;
const _counts = (userId, pageId) => Object.fromEntries(conn().prepare('SELECT source, n FROM grimoire_counts WHERE user_id = ? AND page_id = ?').all(userId, pageId).map(r => [r.source, r.n]));
const _setCount = (userId, pageId, source, n) => conn().prepare(`INSERT INTO grimoire_counts (user_id, page_id, source, n) VALUES (?, ?, ?, ?)
  ON CONFLICT(user_id, page_id, source) DO UPDATE SET n = excluded.n`).run(userId, pageId, source, n);
/** Page en cours de recherche : { page, have }, ou null quand toutes sont complètes. */
function _current(userId) {
  for (const page of PAGES) {
    if (_rite(userId, page.id)) continue;
    const have = _pieces(userId, page.id);
    if (have.length < page.pieces.length) return { page, have, missing: page.pieces.filter(p => !have.some(h => h.piece === p.id)) };
  }
  return null;
}
function _today(userId, now) {
  const day = dayOf(now);
  return conn().prepare('SELECT found_ms FROM grimoire_pieces WHERE user_id = ? AND found_ms > ?').all(userId, now - 26 * 3_600_000).filter(r => dayOf(r.found_ms) === day).length;
}
/** Issue d'une action : `n` = actions comptées depuis le début, celle-ci comprise. */
const draw = ({ pct, max }, n, rand = _rand) => (n >= max ? 'sure' : rand() * 100 < pct ? 'luck' : null);

function _grant(userId, page, piece, { via, tries, depth = null, source }, now) {
  conn().prepare('INSERT INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, depth, found_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(userId, page.id, piece.id, source, via, tries, depth, now);
  try { db.logUserEvent(userId, 'grimoire_piece', { page: page.id, piece: piece.id, source, via, tries, ...(depth == null ? {} : { depth }) }); } catch (_) { /* journal facultatif */ }
  return { page: page.id, piece: piece.id, source, via };
}

function _act(userId, source, now) {
  if (!open(userId)) return null;
  const s = settings(), rule = s.sources[source]; if (!rule?.max) return null;
  const cur = _current(userId), piece = cur?.missing.find(p => p.source === source); if (!piece) return null;
  const n = Math.min(rule.max, (_counts(userId, cur.page.id)[source] ?? 0) + 1);
  _setCount(userId, cur.page.id, source, n);
  if (_today(userId, now) >= s.dailyMax) return null;   // l'action compte, le morceau attend demain
  const via = draw(rule, n);
  return via ? _grant(userId, cur.page, piece, { via, tries: n, source }, now) : null;
}
/** Une action réelle vient d'aboutir (épreuve, récolte, découverte, culture), dans sa transaction. Ne lève jamais : l'action du joueur passe d'abord. */
function act(userId, source, nowMs = _now()) {
  try { return db.runTransaction(() => _act(Number(userId), source, nowMs)); } catch (err) { console.error(`[grimoire] ${source}`, err.message); return null; }
}

/** Après une sauvegarde acceptée : blocs ordinaires finis à la main depuis le curseur. Au plus un morceau. Premier passage = point de départ, sans rétro-tirage. */
function onSave(userId, { seasonStats = null } = {}) {
  if (!open(userId) || !creatures.ordinaryOpen()) return null;
  return db.runTransaction(() => {
    const cur = _current(userId); if (!cur) return null;
    const c = conn(), s = settings(), now = _now(), kept = c.prepare('SELECT * FROM grimoire_cursors WHERE user_id = ?').get(userId), p = creatures.ordinaryProgress(userId, seasonStats, kept, s.mineDepth);
    if (kept && p.pending) return null;
    c.prepare(`INSERT INTO grimoire_cursors (user_id, last_manual, last_ordinary, last_fossil, last_depth, season_id) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, last_ordinary = excluded.last_ordinary, last_fossil = excluded.last_fossil, last_depth = excluded.last_depth, season_id = excluded.season_id`)
      .run(userId, p.manual, p.ordinary, p.fossil, p.depth, p.season);
    const n = kept && !creatures.antibotHold(userId, now) ? p.blocks : 0; if (n <= 0) return null;
    const own = cur.missing.find(x => x.source === 'mine'), key = own ? 'mine' : 'alt', max = own ? s.sources.mine.max : s.altBlocks, free = _today(userId, now) < s.dailyMax;
    let count = _counts(userId, cur.page.id)[key] ?? 0, via = null;
    for (let i = 0; i < n && !via; i++) { count = Math.min(max, count + 1); if (free) via = own ? draw(s.sources.mine, count) : count >= max ? 'alt' : null; }
    _setCount(userId, cur.page.id, key, via && !own ? 0 : count);
    return via ? _grant(userId, cur.page, own ?? cur.missing[0], { via, tries: count, depth: Math.max(1, p.depth - 1), source: 'mine' }, now) : null;
  });
}

// ── Page et incantation ──────────────────────────────────────────────────────────

const _page = id => { const p = BY_ID.get(String(id ?? '')); if (!p) throw new GrimoireError(404, 'Page introuvable.', 'not_found'); return p; };
/** Assemble la page : possible seulement avec tous ses morceaux ; renvoyé deux fois, même état. */
function assemble(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const p = _page(body.page); if (_rite(userId, p.id)) return { duplicate: true };
    if (_pieces(userId, p.id).length < p.pieces.length) throw new GrimoireError(409, 'Il manque encore des morceaux.', 'incomplete');
    conn().prepare('INSERT INTO grimoire_rites (user_id, page_id, assembled_ms) VALUES (?, ?, ?)').run(userId, p.id, _now());
    return {};
  });
}
/** Prononce l'incantation : signes touchés dans l'ordre. L'œuf et la fin de la quête sont écrits ensemble, une seule fois. */
function ritual(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const p = _page(body.page), r = _rite(userId, p.id);
    if (!r) throw new GrimoireError(409, 'La page n\'est pas encore assemblée.', 'not_assembled');
    if (r.done_ms) return { duplicate: true };
    if (!isPattern(p, body.steps)) throw new GrimoireError(409, 'Les signes ne sont pas dans le bon ordre.', 'wrong_signs');
    const now = _now(), egg = creatures.mintEgg({ scope: 'real', userId, editionId: p.editionId, channel: 'event', mintKey: `rite:${p.id}:${userId}`,
      provenance: { source: 'ritual', page: p.id, at: new Date(now).toISOString() } });
    if (!egg) throw new GrimoireError(409, 'Le voile ne s\'ouvre pas pour le moment. Rien n\'est perdu : réessaie plus tard.', 'closed');
    conn().prepare('UPDATE grimoire_rites SET done_ms = ?, egg_uuid = ? WHERE user_id = ? AND page_id = ?').run(now, egg.uuid, userId, p.id);
    try { db.logUserEvent(userId, 'grimoire_ritual', { page: p.id, egg: egg.uuid, serial: egg.serial }); } catch (_) { /* journal facultatif */ }
    return { egg: egg.uuid };
  });
}
const isPattern = (p, steps) => Array.isArray(steps) && steps.length === p.signs && steps.every((x, i) => x === i + 1);
/** Fenêtre d'un morceau fermée. */
function seen(userId, body = {}) {
  _must(userId);
  conn().prepare('UPDATE grimoire_pieces SET seen_ms = COALESCE(seen_ms, ?) WHERE user_id = ? AND page_id = ? AND piece = ?').run(_now(), userId, _page(body.page).id, String(body.piece ?? ''));
  return {};
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** L'activité est-elle possible maintenant pour ce compte ? Sinon l'écran montre la voie de secours. */
const READY = {
  mine: () => true,
  challenge: uid => require('./challenges').MODES.some(m => { try { return m.open(uid); } catch (_) { return false; } }),
  trip: uid => _hasDigling(uid) && require('./creatureExplore').settings().normal.enabled === true,
  discovery: uid => _hasDigling(uid) && require('./adventures').allowed(uid),
  harvest: uid => require('./crops').open(uid) && !!conn().prepare("SELECT 1 FROM village_plots WHERE scope = 'real' AND user_id = ? LIMIT 1").get(uid),
};
const _hasDigling = uid => !!conn().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND NOT test AND retired_at IS NULL LIMIT 1").get(uid);
const _ready = (uid, source) => { try { return READY[source](uid) === true; } catch (_) { return false; } };
const _eggImage = p => { try { const e = creatures.editions().find(x => x.id === p.editionId); return creatures.species().find(x => x.id === e.speciesId)?.published?.eggImage ?? null; } catch (_) { return null; } };

/** null = fermé. L'espèce n'est jamais dite ; l'image de l'œuf n'est montrée qu'une fois l'œuf apparu. */
function view(userId) {
  if (!open(userId)) return null;
  const s = settings(), now = _now(), searching = _current(userId)?.page.id ?? null;
  return { today: { n: _today(userId, now), max: s.dailyMax }, altBlocks: s.altBlocks, mineDepth: s.mineDepth, odds: SOURCES.filter(k => s.sources[k].max).map(k => ({ source: k, ...s.sources[k] })), pages: PAGES.map(p => {
    const have = new Map(_pieces(userId, p.id).map(x => [x.piece, x])), r = _rite(userId, p.id), n = _counts(userId, p.id), all = !!r?.done_ms;   // incantation faite : la page reste, même après une remise à zéro
    const pieces = p.pieces.map(q => {
      const h = have.get(q.id), rule = s.sources[q.source];
      return h ? { id: q.id, source: h.source, found: true, at: h.found_ms, depth: h.depth, isNew: h.seen_ms == null }
        : all ? { id: q.id, source: q.source, found: true, at: null, depth: null, isNew: false }
          : { id: q.id, source: q.source, found: false, open: rule.max > 0, ready: _ready(userId, q.source), n: Math.min(rule.max, n[q.source] ?? 0), max: rule.max };
    });
    const found = pieces.filter(x => x.found).length;
    return { id: p.id, names: p.names, pieces, found, total: p.pieces.length, searching: p.id === searching, alt: pieces[0].found ? Math.min(s.altBlocks, n.alt ?? 0) : null,
      state: all ? 'done' : r ? 'assembled' : found === p.pieces.length ? 'complete' : 'search', formula: r ? p.formula : null, spoken: r && !all ? spoken(userId, p) : null, signs: p.signs, doneAt: r?.done_ms ?? null, egg: all ? _eggImage(p) : null };
  }) };
}
/** Morceaux dont la fenêtre n'a pas encore été fermée (toute activité, tout appareil) : joints à chaque sauvegarde. */
function news(userId) {
  if (!open(userId)) return [];
  return conn().prepare('SELECT page_id, piece, source, depth FROM grimoire_pieces WHERE user_id = ? AND seen_ms IS NULL ORDER BY found_ms, piece').all(userId).filter(r => BY_ID.has(r.page_id)).map(r => {
    const p = BY_ID.get(r.page_id); return { page: p.id, piece: r.piece, source: r.source, depth: r.depth, names: p.names, found: _pieces(userId, p.id).length, total: p.pieces.length };
  });
}
/** Source affichée au bestiaire. */
const publicSource = editionId => (isPublic() && PAGES.some(p => p.editionId === editionId) ? { kind: 'ritual' } : null);

function adminView() {
  const c = conn(), one = (q, ...a) => c.prepare(q).get(...a).n;
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: LIMITS, sourceIds: SOURCES,
    pages: PAGES.map(p => ({ id: p.id, name: p.names.fr, seekers: one('SELECT COUNT(DISTINCT user_id) n FROM grimoire_counts WHERE page_id = ?', p.id),
      steps: c.prepare('SELECT found, COUNT(*) players FROM (SELECT user_id, COUNT(*) found FROM grimoire_pieces WHERE page_id = ? GROUP BY user_id) GROUP BY found ORDER BY found').all(p.id),
      assembled: one('SELECT COUNT(*) n FROM grimoire_rites WHERE page_id = ?', p.id), done: one('SELECT COUNT(*) n FROM grimoire_rites WHERE page_id = ? AND done_ms IS NOT NULL', p.id) })),
    found: c.prepare('SELECT source, via, COUNT(*) n, ROUND(AVG(tries), 1) tries FROM grimoire_pieces GROUP BY source, via ORDER BY source, via').all(),
    recent: c.prepare('SELECT g.found_ms foundAt, u.username, g.piece, g.source, g.via, g.tries, g.depth FROM grimoire_pieces g LEFT JOIN users u ON u.id = g.user_id ORDER BY g.found_ms DESC LIMIT 30').all() };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue292-grimoire-public-2026-12-31', note: 'GO écrit du propriétaire du 31/12/2026 (#292) : première quête réelle du Grimoire des voiles pour tous les inscrits, déployée après contrôles sans approbation intermédiaire' };
const VOICE_OPENING = { id: 'issue293-grimoire-voice-public-2027-01-01', key: VOICE, note: 'Demande écrite du propriétaire du 01/01/2027 (#293) : incantation récitée au micro, facultative, déployée si viable avec drapeau réversible, sans seconde validation' };
/** Ouvre une seule fois, si le drapeau n'a jamais été touché (un OFF du panel est respecté) et si l'œuf peut vraiment apparaître. */
function applyOpening(d = OPENING) {
  const c = conn(), key = d.key ?? KEY;
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      if (key === KEY && !PAGES.every(p => creatures.editions().find(e => e.id === p.editionId)?.status === 'active')) throw new Error('édition de l\'œuf pas encore active');
      const s = previews.settings(key), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(key, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [key]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${key}`, JSON.stringify({ [key]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[grimoire] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[grimoire] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/** Joueur (401 invité) : GET /api/grimoire, POST /api/grimoire/{assemble,ritual,seen}. Admin : GET/PUT /api/admin/grimoire. */
function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, more = {}) => {
    if (err instanceof GrimoireError) return res.status(err.status).json({ error: err.message, code: err.code, ...more });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const route = (method, path, fn) => app[method](path, limit.challenges, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); } catch (err) {
      let v = null; if (err.status === 409) { try { v = view(uid); } catch (_) { v = null; } }
      return fail(res, err, `${method.toUpperCase()} ${path}`, v ? { view: v } : {});
    }
  });
  route('get', '/api/grimoire', uid => { _must(uid); return { view: view(uid), news: news(uid) }; });
  for (const [k, fn] of Object.entries({ assemble, ritual, seen })) route('post', `/api/grimoire/${k}`, (uid, b) => { const result = fn(uid, b); return { ok: true, result, view: view(uid) }; });
  const admin = (method, fn) => app[method]('/api/admin/grimoire', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/grimoire`); }
  });
  admin('get', () => ({}));
  admin('put', req => updateSettings(req.body ?? {}, { actor: actorOf(req) }));
}

module.exports = { KEY, VOICE, VOICE_OPENING, spoken, PAGES, SOURCES, DEFAULTS, LIMITS, OPENING, init, applyOpening, isPublic, open, settings, updateSettings, draw, act, onSave, assemble, ritual, isPattern, seen, view, news, publicSource, adminView, register, _setNow, _setRand };
