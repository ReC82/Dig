'use strict';
/**
 * challengePlays.js — droit d'entrée des Épreuves (#260, GO du propriétaire du 29/12/2026) : une partie réelle gratuite par épreuve et par jour, puis 1, 2, 4, 8…
 * gemmes. Un seul moteur pour toutes les épreuves : chacune appelle `begin` dans la transaction qui crée sa partie.
 *
 *   - COMPTEUR par compte, épreuve et jour de Bruxelles, commun aux niveaux, au défi du jour et aux salles enfouies. Une partie compte quand elle démarre :
 *     jamais à l'ouverture d'un écran, sur un refus ni sur une erreur (débit, ligne et partie naissent ensemble ou pas du tout).
 *   - PRIX : 0 pour les parties gratuites, puis base × multiplicateur^n ; au-delà de `max` parties, plus de partie avant minuit.
 *   - ACCORD : une partie payante exige le devis affiché (`jour:rang:prix:version`). Prix changé (autre appareil, réglage) → refus et vue à jour, rien n'est
 *     débité. Minuit passé : la partie redevient gratuite, le devis payant n'est pas appliqué.
 *   - UNE CLÉ DE REQUÊTE = une partie, débitée une fois. Reprendre une partie commencée n'appelle pas ce module. Abandonner ne rend rien.
 *   - Les gemmes viennent de la sauvegarde du compte (registre #49 débité aussi s'il est actif). Payer n'ouvre qu'une partie : récompenses, plafonds, records et
 *     classements restent ceux de l'épreuve.
 *   - Compteurs à zéro à la mise en service : rien n'est repris des parties d'avant.
 */
const db     = require('./db');
const { LogicError: PlayError, dayOf, dayEnd } = require('./logicGame');

const DISCIPLINES = [{ id: 'filons', label: 'Résonance des filons' }, { id: 'galleries', label: 'Les Galeries oubliées' }, { id: 'survival', label: 'Épreuve des profondeurs' }, { id: 'tower', label: 'Tour des mineurs' }];
const IDS = new Set(DISCIPLINES.map(d => d.id));
const DEFAULTS = { enabled: true, free: 1, base: 1, mult: 2, max: 8 };
const LIMITS = { free: [1, 20], base: [1, 50], mult: [1, 4], max: [1, 20] };
const MAX_PRICE = 100_000;
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
const _int = v => (Number.isSafeInteger(v) && v > 0 ? v : 0);

// ── Prix (fonctions pures, communes à l'essai isolé) ─────────────────────────────

/** Prix en gemmes de la n-ième partie du jour (n ≥ 1). */
const priceOf = (n, s) => (n <= s.free ? 0 : s.base * s.mult ** (n - s.free - 1));
/** Devis de la prochaine partie après `count` parties ce jour-là. */
function offer(count, s, day, now) {
  const n = count + 1, over = n > s.max, price = over ? null : priceOf(n, s);
  return { price, quote: over ? null : `${day}:${n}:${price}:${s.version ?? 0}`, count, free: s.free, freeLeft: Math.max(0, s.free - count), left: Math.max(0, s.max - count), max: s.max, ladder: Array.from({ length: s.max - s.free }, (_, i) => priceOf(s.free + 1 + i, s)), leftMs: dayEnd(now) - now };
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS challenge_play_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS challenge_plays (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL,
      discipline  TEXT    NOT NULL,
      day         TEXT    NOT NULL,
      n           INTEGER NOT NULL,
      price       INTEGER NOT NULL CHECK (price >= 0),
      gems_before INTEGER,
      gems_after  INTEGER,
      slot        TEXT,
      request_id  TEXT    NOT NULL,
      version     INTEGER NOT NULL,
      started_ms  INTEGER NOT NULL,
      open        INTEGER NOT NULL DEFAULT 0,
      ended_ms    INTEGER,
      voided_ms   INTEGER,
      voided_by   TEXT,
      UNIQUE (user_id, discipline, request_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_challenge_plays_rank ON challenge_plays (user_id, discipline, day, n) WHERE voided_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_challenge_plays_open ON challenge_plays (user_id, discipline, slot) WHERE open = 1;
    CREATE INDEX IF NOT EXISTS idx_challenge_plays_day ON challenge_plays (day, discipline);
    CREATE TRIGGER IF NOT EXISTS trg_challenge_plays_no_delete BEFORE DELETE ON challenge_plays BEGIN SELECT RAISE(ABORT, 'Parties conservées (#260)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_challenge_plays_frozen BEFORE UPDATE OF user_id, discipline, day, n, price, gems_before, gems_after, slot, request_id, version, started_ms ON challenge_plays
      BEGIN SELECT RAISE(ABORT, 'Partie figée au départ (#260)'); END;
  `);
}

// ── Réglages ─────────────────────────────────────────────────────────────────────

function _row() { return conn().prepare('SELECT * FROM challenge_play_settings WHERE id = 1').get() ?? null; }
/** Règles d'une épreuve ; sans argument, toutes. */
function settings(id = null) {
  const r = _row(), d = _json(r?.data, {}) || {}, version = r?.version ?? 0;
  if (id) return { ...DEFAULTS, ...d[id], version };
  return { rules: Object.fromEntries(DISCIPLINES.map(x => [x.id, { ...DEFAULTS, ...d[x.id] }])), version, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const on = id => settings(id).enabled;
/** Réglages du panel : valent pour les parties lancées ensuite. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const was = settings().rules, next = structuredClone(was), bad = m => { throw new PlayError(400, m, 'bad_setting'); };
  for (const [id, x] of Object.entries(input ?? {})) {
    if (!IDS.has(id) || !x || typeof x !== 'object') bad(`Épreuve inconnue : ${String(id).slice(0, 40)}.`);
    const label = DISCIPLINES.find(d => d.id === id).label, s = next[id];
    if (x.enabled !== undefined) { if (typeof x.enabled !== 'boolean') bad(`${label} : règle active, oui ou non.`); s.enabled = x.enabled; }
    for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (x[k] !== undefined) { if (!Number.isInteger(x[k]) || x[k] < lo || x[k] > hi) bad(`${label}, ${k} : entier entre ${lo} et ${hi}.`); s[k] = x[k]; }
    if (s.free > s.max) bad(`${label} : plus de parties gratuites que de parties par jour.`);
    if (priceOf(s.max, s) > MAX_PRICE) bad(`${label} : la dernière partie du jour dépasserait ${MAX_PRICE} gemmes. Baisse le maximum, le prix ou le multiplicateur.`);
  }
  const data = JSON.stringify(next);
  if (data === JSON.stringify(was)) return { changed: false };
  conn().prepare(`INSERT INTO challenge_play_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data, actor);
  console.log(`[parties] Règles modifiées par ${actor} : ${data}`);
  return { changed: true };
}

// ── Parties ──────────────────────────────────────────────────────────────────────

const _count = (userId, id, day) => conn().prepare('SELECT COALESCE(MAX(n), 0) n FROM challenge_plays WHERE user_id = ? AND discipline = ? AND day = ? AND voided_ms IS NULL').get(userId, id, day).n;
/** Prochaine partie de ce compte ; null = règle coupée, parties libres. */
function view(userId, id, now = Date.now()) {
  const s = settings(id);
  if (!s.enabled) return null;
  const day = dayOf(now);
  return offer(_count(userId, id, day), s, day, now);
}

/** Débite la sauvegarde du compte, dans la transaction de l'appelant. */
function _debit(userId, price, key, details) {
  const save = db.getUserSave(userId), data = _json(save?.data, null), gems = _int(data?.gems);
  if (!data || typeof data !== 'object' || gems < price) throw new PlayError(409, 'Pas assez de gemmes.', 'no_gems', { need: price, have: gems });
  const ledger = require('./gemLedger');
  if (ledger.getMode() !== 'off') {
    try { ledger.spend(userId, price, key, { reason: 'challenge', details }); }
    catch (err) { if (['insufficient', 'no_account'].includes(err.code)) throw new PlayError(409, 'Pas assez de gemmes.', 'no_gems', { need: price, have: gems }); throw err; }
  }
  data.gems = gems - price;
  return { before: gems, after: data.gems, revision: db.upsertUserSave(userId, JSON.stringify(data)).version };
}

/**
 * Ouvre le droit à UNE partie, dans la transaction qui la crée. `quote` : devis accepté ; `slot` : niveau, étage ou défi ; `open` : partie que l'on peut
 * quitter et reprendre (fermée par `close`) ; `mayWrite` : cet appareil a la main sur la sauvegarde. Rend { cost, wallet } ou null (gratuit ou règle coupée).
 */
function begin(userId, id, { requestId, quote = null, slot = null, open = false, mayWrite = () => true, now = Date.now() }) {
  const s = settings(id);
  if (!s.enabled) return null;
  const day = dayOf(now), o = offer(_count(userId, id, day), s, day, now);
  if (o.price === null) throw new PlayError(409, 'Limite du jour atteinte : reviens après minuit.', 'day_full');
  if (o.price > 0) {
    if (quote !== o.quote) throw new PlayError(409, 'Le prix a changé : vérifie avant de lancer.', 'price_changed');
    if (!mayWrite()) throw new PlayError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
  }
  const n = o.count + 1, paid = o.price ? _debit(userId, o.price, `play:${id}:${userId}:${requestId}`, { discipline: id, day, n, slot }) : null;
  conn().prepare('INSERT INTO challenge_plays (user_id, discipline, day, n, price, gems_before, gems_after, slot, request_id, version, started_ms, open) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(userId, id, day, n, o.price, paid?.before ?? null, paid?.after ?? null, slot, requestId, s.version, now, open ? 1 : 0);
  try { db.logUserEvent(userId, 'challenge_play', { discipline: id, day, n, price: o.price, slot }); } catch (_) { /* journal facultatif */ }
  return paid && { cost: { gems: o.price }, wallet: { gems: paid.after, revision: paid.revision } };
}
/** Demande renvoyée après une coupure : ce qu'elle avait coûté et le solde actuel, sans rien débiter. */
function receipt(userId, id, requestId) {
  const p = conn().prepare('SELECT price FROM challenge_plays WHERE user_id = ? AND discipline = ? AND request_id = ?').get(userId, id, requestId);
  if (!p) return null;
  const save = p.price ? db.getUserSave(userId) : null;
  return { duplicate: true, cost: { gems: p.price }, wallet: save ? { gems: _int(_json(save.data, {})?.gems), revision: save.version } : null };
}
const isOpen = (userId, id, slot) => !!conn().prepare('SELECT 1 FROM challenge_plays WHERE user_id = ? AND discipline = ? AND slot = ? AND open = 1').get(userId, id, slot);
const close = (userId, id, slot, now) => { conn().prepare('UPDATE challenge_plays SET open = 0, ended_ms = ? WHERE user_id = ? AND discipline = ? AND slot = ? AND open = 1').run(now, userId, id, slot); };

// ── Panel ────────────────────────────────────────────────────────────────────────

function adminView() {
  const c = conn(), now = Date.now(), day = dayOf(now), from = dayOf(now - 6 * 86_400_000);
  const stat = c.prepare(`SELECT COUNT(*) plays, COUNT(DISTINCT user_id) players, COALESCE(SUM(price > 0), 0) paid, COALESCE(SUM(price), 0) gems FROM challenge_plays WHERE discipline = ? AND day >= ? AND day <= ?`);
  return { settings: settings(), limits: LIMITS, maxPrice: MAX_PRICE, day,
    disciplines: DISCIPLINES.map(d => { const s = settings(d.id); return { ...d, prices: Array.from({ length: s.max }, (_, i) => priceOf(i + 1, s)), today: stat.get(d.id, day, day), week: stat.get(d.id, from, day) }; }),
    recent: c.prepare('SELECT p.*, u.username FROM challenge_plays p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 40').all()
      .map(p => ({ startedAt: p.started_ms, username: p.username, discipline: p.discipline, slot: p.slot, n: p.n, price: p.price, gemsBefore: p.gems_before, gemsAfter: p.gems_after, voided: p.voided_ms != null })) };
}
/** Remet à zéro le compteur du jour d'un compte (recette) : les parties restent au journal, aucune gemme n'est rendue. */
function resetToday(input = {}, { actor = 'admin' } = {}) {
  const u = conn().prepare('SELECT id, username FROM users WHERE username = ?').get(String(input?.username ?? '').trim().toLowerCase());
  if (!u) throw new PlayError(404, 'Joueur introuvable.', 'not_found');
  if (!IDS.has(input.discipline)) throw new PlayError(400, 'Épreuve inconnue.', 'bad_setting');
  const now = Date.now(), n = conn().prepare('UPDATE challenge_plays SET voided_ms = ?, voided_by = ? WHERE user_id = ? AND discipline = ? AND day = ? AND voided_ms IS NULL').run(now, actor, u.id, input.discipline, dayOf(now)).changes;
  console.log(`[parties] Compteur du jour remis à zéro par ${actor} : ${u.username}, ${input.discipline}, ${n} partie(s)`);
  return { reset: n };
}

module.exports = { DISCIPLINES, DEFAULTS, LIMITS, PlayError, priceOf, offer, init, settings, on, updateSettings, view, begin, receipt, isOpen, close, adminView, resetToday };
