'use strict';
/**
 * logicGame.js — socle serveur des jeux de réflexion des Épreuves : Résonance des filons (#159), Les Galeries oubliées (#251). Un jeu = des règles et des
 * grilles (`create({ … })`) ; accès, progression, brouillons, jeu du jour, récompense unique, barème et panel sont communs.
 *
 *   - NIVEAUX permanents (n1, n2…), chacun ouvert par la réussite du précédent, et une GRILLE DU JOUR (Europe/Brussels) : la même pour tous, tirée une fois
 *     puis gardée dans `<table>_daily`. Celle d'hier se termine encore pendant un jour : minuit ne fait perdre aucune grille.
 *   - Le navigateur reçoit les indices, jamais la solution ; il envoie un état complet, le serveur vérifie chaque contrainte.
 *   - RÉCOMPENSE : une seule fois par compte et par niveau, une fois par jour (clé primaire de `<table>_solves`, même transaction que le stock).
 *     Rejouer ne rapporte rien. Une demande renvoyée après coupure rend le même résultat (clé de requête).
 *   - BROUILLON : une grille commencée est gardée par compte ; `rev` refuse l'écriture d'un appareil en retard et lui rend l'état actuel.
 *   - PARTIE (#260) : `start` ouvre un niveau ou la grille du jour, une gratuite par jour puis en gemmes (challengePlays.js). Elle se quitte, se reprend et se
 *     recommence sans nouvelle entrée jusqu'à la réussite. Une grille commencée avant cette règle reste ouverte, sans frais.
 *   - Ni chronomètre, ni énergie ; aucun effet sur le minage, le classement, les missions, l'XP ou la sauvegarde.
 *   - DRAPEAU `key` (#131) : OFF = mode absent des Épreuves ; réussites et brouillons conservés. Privé/pilote : RÉEL pour les comptes listés.
 */
const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');

const DAY_MS = 86_400_000;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/, DAY_RE = /^j-(\d{4}-\d{2}-\d{2})$/, LEVEL_RE = /^n([1-9])$/;
const conn = () => db.getDb();
const plays = () => require('./challengePlays');   // #260 ; chargé à l'usage : il lit le jour de Bruxelles d'ici
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
class LogicError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

/** Jour civil de Bruxelles. */
const dayOf = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });
/** Prochain minuit de Bruxelles, au quart d'heure près : le jour y change, quel que soit le décalage d'été. */
function dayEnd(ms) { const d = dayOf(ms); let t = Math.ceil(ms / 900_000) * 900_000; while (dayOf(t) === d) t += 900_000; return t; }

const RUNE = { names: { fr: 'Rune commune', en: 'Common rune', nl: 'Gewone rune', es: 'Runa común', it: 'Runa comune' }, icon: '🔮', image: '/assets/news/v1/runes-256.webp' };

/** Rune commune utilisable par ce compte (matériau déjà découvert), ou null. */
function _rune(userId) {
  try { return require('./runes').access(userId)?.scope === 'real' ? require('./chestLoot').pickRune(userId, 'commun') : null; } catch (_) { return null; }
}
/** Récompense telle que ce compte la recevra : sans rune utilisable, 5 bois par rune. Même calcul pour l'affichage et le versement. */
function _rewardFor(userId, reward) {
  const { rune, ...rest } = reward;
  return !rune || _rune(userId) ? reward : { ...rest, bois: (rest.bois ?? 0) + 5 * rune };
}
/** Verse une récompense dans la transaction de l'appelant ; rend ce qui a été donné : [{ item, qty, rune? }]. */
function _pay(userId, reward, ref, kind) {
  return Object.entries(_rewardFor(userId, reward)).map(([item, qty]) => {
    if (item !== 'rune') { monuments.adjustStock('real', userId, item, qty, { kind, ref }); return { item, qty }; }
    const rune = _rune(userId); require('./runes').grantFromChest(userId, rune, qty, ref);
    return { item: rune, qty, rune: true };
  });
}

/** Noms et images des objets gagnés ; un matériau de minage est absent : l'écran le lit dans le catalogue des blocs. */
function _items(rewards) {
  const all = monuments.resources(), out = {};
  for (const id of new Set(rewards.flatMap(r => Object.keys(r)))) { const m = all.get(id) ?? require('./creatureForage').resource(id); if (id === 'rune') out[id] = RUNE; else if (m?.source !== 'mining') out[id] = { names: m?.names ?? { fr: id }, icon: m?.icon ?? '', image: m?.image ?? null }; }
  return out;
}

/**
 * Un jeu de réflexion.
 *   key      drapeau, origine dans `inventory_ledger` et préfixe de référence      table   préfixe des tables       ticket  « #159 »
 *   event    nom au journal du compte      dayLabel  nom de la grille du jour (panel)      opening  { id, note } : ouverture unique autorisée
 *   data     { LEVELS, WEEK, FALLBACK, DEFAULTS, REWARD_ITEMS, MAX_QTY }
 *   rules    cells(texte, grille) → état remis en forme ou null · empty(grille) · left(grille, état) → contraintes non tenues, 0 = résolue ·
 *            hint(grille, état) · generate(jour, difficulté) · fits(grille, difficulté) · panel(grille) → { solution, … } réservé au propriétaire
 */
function create({ key: KEY, table, ticket, event, dayLabel, opening, data, rules }) {
  const { LEVELS, WEEK, FALLBACK, DEFAULTS, REWARD_ITEMS, MAX_QTY } = data;
  let _now = () => Date.now();
  const _setNow = fn => { _now = fn || (() => Date.now()); };

  function init() {
    conn().exec(`
      CREATE TABLE IF NOT EXISTS ${table}_settings (
        id         INTEGER PRIMARY KEY CHECK (id = 1),
        data       TEXT    NOT NULL,
        version    INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
        updated_by TEXT
      );
      CREATE TABLE IF NOT EXISTS ${table}_daily (
        day        TEXT PRIMARY KEY,
        spec       TEXT NOT NULL,
        source     TEXT NOT NULL,
        grid       TEXT NOT NULL,
        created_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ${table}_drafts (
        user_id    INTEGER NOT NULL,
        slot       TEXT    NOT NULL,
        version    INTEGER NOT NULL,
        cells      TEXT    NOT NULL,
        rev        INTEGER NOT NULL,
        updated_ms INTEGER NOT NULL,
        PRIMARY KEY (user_id, slot)
      );
      CREATE TABLE IF NOT EXISTS ${table}_solves (
        user_id    INTEGER NOT NULL,
        slot       TEXT    NOT NULL,
        version    INTEGER NOT NULL,
        reward     TEXT    NOT NULL,
        request_id TEXT    NOT NULL,
        first_ms   INTEGER NOT NULL,
        replays    INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, slot)
      );
      CREATE INDEX IF NOT EXISTS idx_${table}_solves_slot ON ${table}_solves (slot);
      CREATE TRIGGER IF NOT EXISTS trg_${table}_solves_no_delete BEFORE DELETE ON ${table}_solves BEGIN SELECT RAISE(ABORT, 'Réussite définitive (${ticket})'); END;
    `);
  }

  // ── Accès et réglages ────────────────────────────────────────────────────────────

  /** Ouvert à ce compte : drapeau ET inventaire réel (les récompenses y vont). */
  function open(userId) {
    try { const inv = previews.access('inventory', userId); return previews.access(KEY, userId).allowed === true && inv.allowed && !inv.sandbox; } catch (_) { return false; }
  }
  const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
  function _must(userId) { if (!open(userId)) throw new LogicError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

  function settings() {
    let r = null;
    try { r = conn().prepare(`SELECT * FROM ${table}_settings WHERE id = 1`).get(); } catch (_) { r = null; }
    const d = _json(r?.data, {}) || {};
    return { levels: LEVELS.map((_, i) => d.levels?.[i] ?? DEFAULTS.levels[i]), daily: { ...DEFAULTS.daily, ...d.daily }, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
  }
  function _checkReward(x, label) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new LogicError(400, `${label} : récompense invalide.`, 'bad_setting');
    const out = {};
    for (const [k, q] of Object.entries(x)) {
      if (!REWARD_ITEMS.includes(k)) throw new LogicError(400, `${label} : objet inconnu « ${k} ».`, 'bad_setting');
      if (!Number.isInteger(q) || q < 0 || q > MAX_QTY[k]) throw new LogicError(400, `${label}, ${k} : entier entre 0 et ${MAX_QTY[k]}.`, 'bad_setting');
      if (q) out[k] = q;
    }
    return out;
  }
  function updateSettings(input = {}, { actor = 'admin' } = {}) {
    const was = settings(), next = { levels: was.levels.slice(), daily: { ...was.daily } };
    if (input.levels !== undefined) {
      if (!Array.isArray(input.levels) || input.levels.length !== LEVELS.length) throw new LogicError(400, `Niveaux : ${LEVELS.length} récompenses attendues.`, 'bad_setting');
      next.levels = input.levels.map((x, i) => _checkReward(x, `Niveau ${i + 1}`));
    }
    if (input.daily?.enabled !== undefined) {
      if (typeof input.daily.enabled !== 'boolean') throw new LogicError(400, `${dayLabel} : oui ou non.`, 'bad_setting');
      next.daily.enabled = input.daily.enabled;
    }
    if (input.daily?.reward !== undefined) next.daily.reward = _checkReward(input.daily.reward, dayLabel);
    const data = JSON.stringify(next);
    if (data === JSON.stringify({ levels: was.levels, daily: was.daily })) return { changed: false };
    conn().prepare(`INSERT INTO ${table}_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data, actor);
    console.log(`[${KEY}] Barème modifié par ${actor} : ${data}`);
    return { changed: true };
  }

  // ── Grilles ──────────────────────────────────────────────────────────────────────

  /** Grille du jour : tirée à la première lecture, vérifiée, puis figée en base (un changement du générateur ne la modifie pas). */
  function dailyGrid(day, gen = rules.generate) {
    const row = conn().prepare(`SELECT * FROM ${table}_daily WHERE day = ?`).get(day);
    if (row) return { spec: row.spec, grid: JSON.parse(row.grid) };
    const serial = Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS), want = WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()];
    let spec = want, source = 'generated', grid = null;
    try { grid = gen(day, want); if (grid && !rules.fits(grid, want)) grid = null; } catch (err) { console.error(`[${KEY}] Génération du ${day}`, err.message); grid = null; }
    if (!grid) { source = 'fallback'; spec = FALLBACK[want] ? want : 'expert'; grid = FALLBACK[spec][serial % FALLBACK[spec].length]; }
    conn().prepare(`INSERT OR IGNORE INTO ${table}_daily (day, spec, source, grid, created_ms) VALUES (?, ?, ?, ?, ?)`).run(day, spec, source, JSON.stringify(grid), _now());
    return dailyGrid(day);
  }

  const _solved = (userId, slot) => conn().prepare(`SELECT * FROM ${table}_solves WHERE user_id = ? AND slot = ?`).get(userId, slot) ?? null;
  /** Emplacement jouable par ce compte : { slot, spec, version, grid, reward } ; refus sinon. */
  function _slot(userId, raw) {
    const slot = String(raw ?? ''), lv = LEVEL_RE.exec(slot), dj = DAY_RE.exec(slot), s = settings();
    if (lv && LEVELS[lv[1] - 1]) {
      const i = lv[1] - 1, l = LEVELS[i];
      if (i && !_solved(userId, `n${i}`)) throw new LogicError(409, 'Termine d\'abord le niveau précédent.', 'locked');
      return { slot, spec: l.spec, version: l.version, grid: l.grid, reward: s.levels[i] };
    }
    if (dj && s.daily.enabled) {
      const now = _now(), today = dayOf(now), eve = dayOf(Date.parse(`${today}T12:00:00Z`) - DAY_MS);
      // Hier : seulement une grille déjà commencée ou réussie ce jour-là
      const late = dj[1] === eve && (plays().isOpen(userId, KEY, slot) || conn().prepare(`SELECT 1 FROM ${table}_drafts WHERE user_id = ? AND slot = ? UNION SELECT 1 FROM ${table}_solves WHERE user_id = ? AND slot = ?`).get(userId, slot, userId, slot));
      if (dj[1] === today || late) return { slot, version: 1, ...dailyGrid(dj[1]), reward: s.daily.reward };
      throw new LogicError(409, 'Cette grille du jour est passée.', 'day_over');
    }
    throw new LogicError(404, 'Grille inconnue.', 'bad_slot');
  }

  /** État écrit par le joueur, remis en forme par les règles du jeu ; refusé s'il ne peut pas exister. */
  function _cells(raw, grid) {
    const t = rules.cells(String(raw ?? ''), grid);
    if (t == null) throw new LogicError(400, 'Grille invalide.', 'bad_cells');
    return t;
  }
  const _empty = rules.empty;
  function _draft(userId, p) {
    const r = conn().prepare(`SELECT * FROM ${table}_drafts WHERE user_id = ? AND slot = ? AND version = ?`).get(userId, p.slot, p.version);
    return { cells: r?.cells || _empty(p.grid), rev: conn().prepare(`SELECT rev FROM ${table}_drafts WHERE user_id = ? AND slot = ?`).get(userId, p.slot)?.rev ?? 0 };
  }

  // ── Jeu ──────────────────────────────────────────────────────────────────────────

  /** Une partie est-elle ouverte sur cette grille ? Règle coupée : toujours. Brouillon sans partie : commencé avant la règle, il se termine librement. */
  const _playing = (userId, p, cells = _draft(userId, p).cells) => !plays().on(KEY) || plays().isOpen(userId, KEY, p.slot) || cells !== _empty(p.grid);
  function _mustPlay(userId, p) { if (!_playing(userId, p)) throw new LogicError(409, 'Aucune partie en cours sur cette grille.', 'no_play'); }

  /** Ouvre une partie sur une grille (#260). Déjà ouverte : reprise, sans nouvelle entrée. */
  function start(userId, body = {}, { mayWrite } = {}) {
    _must(userId);
    const req = String(body.requestId ?? '');
    if (!REQ_RE.test(req)) throw new LogicError(400, 'Clé de requête invalide.', 'bad_request_id');
    return db.runTransaction(() => {
      const done = plays().receipt(userId, KEY, req);
      if (done) return { slot: String(body.slot ?? ''), paid: done };
      const p = _slot(userId, body.slot);
      if (_playing(userId, p)) return { slot: p.slot, resumed: true, paid: null };
      return { slot: p.slot, paid: plays().begin(userId, KEY, { requestId: req, quote: body.quote, slot: p.slot, open: true, mayWrite, now: _now() }) };
    });
  }

  /** Garde une grille commencée. `rev` : dernière version vue par cet appareil ; en retard → 409 avec l'état actuel. */
  function save(userId, body = {}) {
    _must(userId);
    return db.runTransaction(() => {
      const p = _slot(userId, body.slot), cells = _cells(body.cells, p.grid), cur = _draft(userId, p);
      _mustPlay(userId, p);
      if (Number(body.rev) !== cur.rev) throw new LogicError(409, 'Grille modifiée sur un autre appareil.', 'stale', cur);
      conn().prepare(`INSERT INTO ${table}_drafts (user_id, slot, version, cells, rev, updated_ms) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, slot) DO UPDATE SET version = excluded.version, cells = excluded.cells, rev = excluded.rev, updated_ms = excluded.updated_ms`).run(userId, p.slot, p.version, cells, cur.rev + 1, _now());
      return { rev: cur.rev + 1, cells };
    });
  }

  /** Vérifie une grille complète ; première réussite = récompense, ensuite simple partie rejouée. */
  function solve(userId, body = {}) {
    _must(userId);
    const req = String(body.requestId ?? '');
    if (!REQ_RE.test(req)) throw new LogicError(400, 'Clé de requête invalide.', 'bad_request_id');
    return db.runTransaction(() => {
      const done = _solved(userId, String(body.slot ?? ''));
      if (done && done.request_id === req) return { duplicate: true, first: true, slot: done.slot, reward: _json(done.reward, []) };
      const p = _slot(userId, body.slot), cells = _cells(body.cells, p.grid), wrong = rules.left(p.grid, cells);
      _mustPlay(userId, p);
      if (wrong) throw new LogicError(409, 'La grille n\'est pas encore résolue.', 'not_solved', { wrong });
      // Brouillon vidé, numéro conservé : un autre appareil resté sur cette grille ne peut pas la remettre
      conn().prepare(`UPDATE ${table}_drafts SET cells = '', rev = rev + 1, updated_ms = ? WHERE user_id = ? AND slot = ?`).run(_now(), userId, p.slot);
      plays().close(userId, KEY, p.slot, _now());
      if (done) { conn().prepare(`UPDATE ${table}_solves SET replays = replays + 1 WHERE user_id = ? AND slot = ?`).run(userId, p.slot); return { first: false, slot: p.slot, reward: [] }; }
      const reward = _pay(userId, p.reward, `${KEY}:${userId}:${p.slot}`, KEY);
      conn().prepare(`INSERT INTO ${table}_solves (user_id, slot, version, reward, request_id, first_ms) VALUES (?, ?, ?, ?, ?, ?)`).run(userId, p.slot, p.version, JSON.stringify(reward), req, _now());
      require('./brotherhoods').credit(userId, 'challenge', _now());   // #248 : chantier de confrérie
      require('./grimoire').act(userId, 'challenge', _now());   // #292 : morceau de page
      try { db.logUserEvent(userId, event, { slot: p.slot, reward }); } catch (_) { /* journal facultatif */ }
      return { first: true, slot: p.slot, reward };
    });
  }

  /** Aide facultative et gratuite : une contrainte ou une impossibilité à regarder, selon les règles du jeu ; jamais la réponse. */
  function hint(userId, body = {}) {
    _must(userId);
    const p = _slot(userId, body.slot);
    _mustPlay(userId, p);
    return { hint: rules.hint(p.grid, _cells(body.cells, p.grid)) };
  }

  // ── Vues ─────────────────────────────────────────────────────────────────────────

  /** Vue complète du joueur ; null = fermé. Une grille n'est envoyée que si elle est jouable, sans sa solution. */
  function playerView(userId) {
    if (!open(userId)) return null;
    const now = _now(), s = settings(), solves = new Set(conn().prepare(`SELECT slot FROM ${table}_solves WHERE user_id = ?`).all(userId).map(r => r.slot));
    const sheet = (p, extra) => { const d = _draft(userId, p); return { slot: p.slot, size: p.grid.size, grid: p.grid, cells: d.cells, rev: d.rev, started: d.cells !== _empty(p.grid), playing: _playing(userId, p, d.cells), solved: solves.has(p.slot), reward: _rewardFor(userId, p.reward), ...extra }; };
    const levels = LEVELS.map((l, i) => {
      const slot = `n${i + 1}`, unlocked = !i || solves.has(`n${i}`), base = { slot, spec: l.spec, version: l.version, grid: l.grid, reward: s.levels[i] };
      return unlocked ? sheet(base, { n: i + 1, unlocked }) : { slot, n: i + 1, size: l.grid.size, unlocked, solved: false, reward: _rewardFor(userId, s.levels[i]) };
    });
    let daily = null, eve = null;
    if (s.daily.enabled) { const day = dayOf(now), slot = `j-${day}`; daily = sheet({ slot, version: 1, ...dailyGrid(day), reward: s.daily.reward }, { day, leftMs: dayEnd(now) - now });
      // Partie d'hier pas finie : elle garde sa grille et se termine encore aujourd'hui, sans nouvelle entrée
      const was = dayOf(Date.parse(`${day}T12:00:00Z`) - DAY_MS), old = { slot: `j-${was}`, version: 1, reward: s.daily.reward };
      if (!solves.has(old.slot) && (plays().isOpen(userId, KEY, old.slot) || conn().prepare(`SELECT 1 FROM ${table}_drafts WHERE user_id = ? AND slot = ? AND cells <> ''`).get(userId, old.slot))) eve = sheet({ ...old, ...dailyGrid(was) }, { day: was, eve: true, leftMs: dayEnd(now) - now }); }
    const p = plays().view(userId, KEY, now);
    return { ...(p ? { plays: p } : {}), levels, daily, eve, done: levels.filter(l => l.solved).length, total: levels.length, items: _items([...s.levels, s.daily.reward, { bois: 1 }]) };
  }

  /** Résumé pour la page Épreuves et pour toute autre entrée (salles enfouies #249). */
  function summary(userId) {
    const s = settings(), slots = new Set(conn().prepare(`SELECT slot FROM ${table}_solves WHERE user_id = ?`).all(userId).map(r => r.slot)), day = `j-${dayOf(_now())}`;
    return { done: LEVELS.filter((_, i) => slots.has(`n${i + 1}`)).length, total: LEVELS.length, daily: s.daily.enabled ? (slots.has(day) ? 'done' : 'open') : null };
  }

  /** Panel : barème, suivi et solutions (réservées au propriétaire). */
  function adminView() {
    const c = conn(), n = (sql, ...a) => c.prepare(sql).get(...a).n, day = dayOf(_now());
    const row = (slot, spec, grid) => ({ slot, spec, size: grid.size, ...rules.panel(grid),
      solved: n(`SELECT COUNT(*) n FROM ${table}_solves WHERE slot = ?`, slot), replays: n(`SELECT COALESCE(SUM(replays), 0) n FROM ${table}_solves WHERE slot = ?`, slot),
      started: n(`SELECT COUNT(*) n FROM ${table}_drafts WHERE slot = ? AND cells <> ''`, slot) });
    const s = settings(), d = dailyGrid(day);
    return { feature: previews.settings(KEY).mode, settings: s, rewardItems: REWARD_ITEMS, maxQty: MAX_QTY,
      levels: LEVELS.map((l, i) => row(`n${i + 1}`, l.spec, l.grid)), daily: row(`j-${day}`, d.spec, d.grid),
      days: c.prepare(`SELECT d.day, d.spec, d.source, (SELECT COUNT(*) FROM ${table}_solves x WHERE x.slot = 'j-' || d.day) solved FROM ${table}_daily d ORDER BY d.day DESC LIMIT 14`).all(),
      players: n(`SELECT COUNT(*) n FROM (SELECT user_id FROM ${table}_solves UNION SELECT user_id FROM ${table}_drafts)`) };
  }

  // ── Décision du propriétaire (une fois) ─────────────────────────────────────────

  /** Ouvre en bêta réelle une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
  function applyOpening(d = opening) {
    const c = conn();
    try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
    try {
      const done = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
        if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
        const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
        return out;
      });
      if (done) console.log(`[${KEY}] Décision ${d.id} : ${JSON.stringify(done)}`);
      return done && { id: d.id, done };
    } catch (err) {
      console.warn(`[${KEY}] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      return { id: d.id, error: err.message };
    }
  }

  return { KEY, OPENING: opening, init, applyOpening, isPublic, open, settings, updateSettings, dailyGrid, start, save, solve, hint, playerView, summary, adminView, _setNow, checkReward: _checkReward };
}

module.exports = { create, LogicError, dayOf, dayEnd, rewardFor: _rewardFor, pay: _pay, itemsView: _items };
