'use strict';
/**
 * runes.js — Runes de transmutation (#144, GO du propriétaire du 17/12/2026, priorité renforcée le même jour :
 * « joueur bloqué par manque de ~80 pierres malgré ~4 M de pièces »).
 *
 * Une rune est un CONSOMMABLE acheté en pièces, rangé dans un stock personnel, activé volontairement. Une rune active
 * transforme les `blocksPerRune` (10) prochains blocs ordinaires éligibles VALIDÉS PAR LE SERVEUR en matériau choisi.
 *
 * Règles (vérifiées par test/runes-144.test.js)
 *   - Décompte SERVEUR, persistant, multi-session : l'effet actif est une ligne `rune_effects` ; il avance seulement
 *     quand l'inventaire (#132, monuments.processSave) crédite des blocs détruits validés (manuel, Auto-Dig et mixte,
 *     comme l'inventaire), dans LA MÊME transaction : un bloc converti = 1 matériau choisi AU LIEU du matériau
 *     d'origine, jamais les deux. Aucune minuterie : rien n'expire, rien n'est perdu hors ligne, F5, autre appareil
 *     ou changement de saison.
 *   - Éligible : bloc ordinaire du catalogue publié crédité à l'inventaire, autre que le matériau choisi. Jamais :
 *     coffres, blocs festifs (#103), objets d'événement (#56), collections (#39), œufs (#135), duels PvP (#126, ils ne
 *     créditent rien), ni le bloc déjà entamé au moment de l'activation (`skip`, déclaré par le client, au plus 1).
 *   - PV, pièces, profondeur et classement du bloc INCHANGÉS : seule la nature du matériau rangé dans l'inventaire
 *     change. Pas d'arbitrage pièces minées : la rune ne crée aucune pièce.
 *   - Un seul effet actif à la fois par compte (index unique partiel) ; activation = 1 rune débitée + effet créé,
 *     atomique et idempotente (clé de requête). Achat = débit au centime (#113) + stock de runes, atomique et
 *     idempotent, sous la main de jeu (#35). Pas de revente ni d'échange de runes.
 *   - Rune disponible seulement pour un matériau DÉJÀ DÉCOUVERT par le joueur (au moins un bloc validé de ce type) et
 *     activé dans le barème (matériaux spéciaux fer météorique / cristal ancien désactivés par défaut, non validés).
 *   - Prix (barème provisoire bêta, panel 🎅 Monuments → 🔮 Runes) : blocsParRune × récompense de base × pct % ×
 *     multiplicateur de rareté, au moins `minCoins`, et TOUJOURS > valeur de revente des blocs obtenus (#134) ⇒
 *     acheter une rune puis revendre ses matériaux perd toujours des pièces. Prix propre ou suspension par matériau.
 *   - Portées (drapeau `runes` de #131, exige aussi l'inventaire) : OFF → 404 et conversion en pause (l'effet reste,
 *     rien n'est perdu) ; privé/pilote ou inventaire en avant-première → runes de TEST (aucune pièce, matériaux
 *     convertis dans le stock de TEST, jamais dans le réel) ; réel seulement si inventaire ET runes sont publics.
 */

const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const Wallet    = require('./wallet');

const conn = () => db.getDb();
const KEY = 'runes';
const INV_KEY = monuments.INV_KEY;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_QTY = 100;                       // runes par achat
const MAX_PRICE_CENTS = 10_000_000_000;    // 100 M pièces
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
/** Barème provisoire bêta (non définitif, réversible dans le panel). */
const DEFAULTS = {
  blocksPerRune: 10,
  pct: 100,                                // % de la récompense de base par bloc transformé
  minCoins: 25,                            // prix plancher d'une rune
  rarityMult: { commun: 1, 'peu-commun': 1.5, rare: 2, epique: 3, legendaire: 4 },
};
/** Matériaux spéciaux non validés par le propriétaire : rune désactivée par défaut (activable dans le panel). */
const SPECIAL_OFF = new Set(['fer_meteorique', 'cristal_ancien']);

const _sqlTime = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

class RuneError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS rune_settings (
      id              INTEGER PRIMARY KEY CHECK (id = 1),
      blocks_per_rune INTEGER NOT NULL DEFAULT ${DEFAULTS.blocksPerRune},
      pct             REAL    NOT NULL DEFAULT ${DEFAULTS.pct},
      min_cents       INTEGER NOT NULL DEFAULT ${DEFAULTS.minCoins * 100},
      rarity_mult     TEXT    NOT NULL DEFAULT '${JSON.stringify(DEFAULTS.rarityMult)}',
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by      TEXT
    );
    INSERT OR IGNORE INTO rune_settings (id) VALUES (1);
    CREATE TABLE IF NOT EXISTS rune_prices (
      item        TEXT    PRIMARY KEY,
      price_cents INTEGER,
      enabled     INTEGER NOT NULL DEFAULT 1,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by  TEXT
    );
    CREATE TABLE IF NOT EXISTS rune_stock (
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, item)
    );
    CREATE TABLE IF NOT EXISTS rune_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('buy', 'activate', 'admin')),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rune_ledger_ref ON rune_ledger (scope, user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_rune_ledger_no_update BEFORE UPDATE ON rune_ledger
      BEGIN SELECT RAISE(ABORT, 'rune_ledger est en ajout seul (#144)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rune_ledger_real_no_delete BEFORE DELETE ON rune_ledger WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel des runes en ajout seul (#144)'); END;
    CREATE TABLE IF NOT EXISTS rune_buys (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      scope             TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id           INTEGER NOT NULL,
      item              TEXT    NOT NULL,
      qty               INTEGER NOT NULL CHECK (qty > 0),
      unit_cents        INTEGER NOT NULL CHECK (unit_cents > 0),
      total_cents       INTEGER NOT NULL CHECK (total_cents > 0),
      stock_after       INTEGER NOT NULL,
      coins_after_cents INTEGER,
      revision          INTEGER,
      request_id        TEXT    NOT NULL,
      created_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rune_buys_req ON rune_buys (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_rune_buys_time ON rune_buys (scope, created_at);
    CREATE TRIGGER IF NOT EXISTS trg_rune_buys_no_update BEFORE UPDATE ON rune_buys
      BEGIN SELECT RAISE(ABORT, 'rune_buys est en ajout seul (#144)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rune_buys_real_no_delete BEFORE DELETE ON rune_buys WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Achats réels de runes en ajout seul (#144)'); END;
    CREATE TABLE IF NOT EXISTS rune_effects (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      scope       TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id     INTEGER NOT NULL,
      item        TEXT    NOT NULL,
      total       INTEGER NOT NULL CHECK (total > 0),
      remaining   INTEGER NOT NULL CHECK (remaining >= 0),
      skip        INTEGER NOT NULL DEFAULT 0 CHECK (skip >= 0),
      status      TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done')),
      request_id  TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rune_effects_req ON rune_effects (scope, user_id, request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rune_effects_one_active ON rune_effects (scope, user_id) WHERE status = 'active';
    CREATE TRIGGER IF NOT EXISTS trg_rune_effects_real_no_delete BEFORE DELETE ON rune_effects WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Effets réels des runes conservés (#144)'); END;
    CREATE TABLE IF NOT EXISTS rune_conversions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      effect_id  INTEGER NOT NULL,
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty > 0),
      skipped    INTEGER NOT NULL DEFAULT 0,
      replaced   TEXT    NOT NULL,
      remaining  INTEGER NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_rune_conversions_user ON rune_conversions (scope, user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_rune_conversions_no_update BEFORE UPDATE ON rune_conversions
      BEGIN SELECT RAISE(ABORT, 'rune_conversions est en ajout seul (#144)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rune_conversions_real_no_delete BEFORE DELETE ON rune_conversions WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Conversions réelles en ajout seul (#144)'); END;
    CREATE TABLE IF NOT EXISTS rune_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_rune_audit_no_update BEFORE UPDATE ON rune_audit
      BEGIN SELECT RAISE(ABORT, 'rune_audit est en ajout seul (#144)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rune_audit_no_delete BEFORE DELETE ON rune_audit
      BEGIN SELECT RAISE(ABORT, 'rune_audit est en ajout seul (#144)'); END;
  `);
  previews.registerSandboxHook(KEY, {
    count: uid => (uid === previews.SHARED
      ? conn().prepare("SELECT COUNT(*) n FROM rune_ledger WHERE scope = 'sandbox'").get().n
      : conn().prepare("SELECT COUNT(*) n FROM rune_ledger WHERE scope = 'sandbox' AND user_id = ?").get(uid).n),
    reset: uid => {
      const where = uid === previews.SHARED ? "scope = 'sandbox'" : "scope = 'sandbox' AND user_id = ?";
      const args = uid === previews.SHARED ? [] : [uid];
      let n = 0;
      for (const t of ['rune_buys', 'rune_ledger', 'rune_conversions', 'rune_effects', 'rune_stock']) n += conn().prepare(`DELETE FROM ${t} WHERE ${where}`).run(...args).changes;
      return n;
    },
  });
}

// ── Barème ──────────────────────────────────────────────────────────────────────

function settings() {
  const r = conn().prepare('SELECT * FROM rune_settings WHERE id = 1').get();
  const mult = { ...DEFAULTS.rarityMult, ..._json(r?.rarity_mult, {}) };
  return { blocksPerRune: r?.blocks_per_rune ?? DEFAULTS.blocksPerRune, pct: r?.pct ?? DEFAULTS.pct,
    minCents: r?.min_cents ?? DEFAULTS.minCoins * 100, rarityMult: mult };
}

/** Prix par défaut (centimes) d'une rune du matériau `m` ; > valeur de revente des blocs obtenus, toujours. */
function _defaultCents(m, s, sellCents) {
  const mult = Number(s.rarityMult[m.rarity] ?? 1) || 1;
  const raw = Math.round(s.blocksPerRune * (Number(m.reward) || 0) * s.pct * mult);   // reward × pct % × 100 centimes
  return Math.max(s.minCents, raw, _floor(s, sellCents));
}
const _floor = (s, sellCents) => s.blocksPerRune * (Number(sellCents) || 0) + 1;

/** Barème : item → { item, priceCents, enabled, source, defaultCents, floorCents, rarity, reward, minDepth, name }. */
function priceTable() {
  const s = settings();
  let sell = {};
  try { sell = require('./materialSale').priceTable(); } catch (_) { sell = {}; }
  const rows = new Map(conn().prepare('SELECT item, price_cents, enabled FROM rune_prices').all().map(r => [r.item, r]));
  const out = {};
  for (const m of monuments.materials().values()) {
    if (!(Number(m.reward) > 0)) continue;
    const sellCents = sell[m.id]?.unitCents ?? 0;
    const def = _defaultCents(m, s, sellCents);
    const row = rows.get(m.id);
    const custom = row && row.price_cents != null;
    const floor = _floor(s, sellCents);
    out[m.id] = { item: m.id, priceCents: Math.max(floor, custom ? row.price_cents : def), enabled: row ? row.enabled === 1 : !SPECIAL_OFF.has(m.id),
      source: custom ? 'custom' : 'default', defaultCents: def, floorCents: floor, rarity: m.rarity, reward: m.reward, minDepth: m.minDepth,
      name: m.names?.fr ?? m.id, icon: m.icon ?? null };
  }
  return out;
}

// ── Accès ────────────────────────────────────────────────────────────────────────

/** Exige l'inventaire ET le drapeau `runes`. Réel seulement si les deux sont publics ; sinon TEST. null = fermé. */
function access(userId) {
  const inv = previews.access(INV_KEY, userId);
  const r = previews.access(KEY, userId);
  if (!inv.allowed || !r.allowed) return null;
  const sandbox = inv.sandbox || r.sandbox;
  return { scope: sandbox ? 'sandbox' : 'real', invSandbox: inv.sandbox, stockKey: sandbox ? (inv.sandbox ? INV_KEY : KEY) : INV_KEY };
}
function _must(userId) {
  const a = access(userId);
  if (!a) throw new RuneError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

/** Matériaux découverts : au moins un bloc de ce type validé par le serveur (badges #38, toutes saisons). */
function discovered(userId) {
  const out = new Set();
  for (const r of conn().prepare("SELECT stat FROM badge_player_stats WHERE user_id = ? AND stat LIKE 'blocks:%' AND value > 0").all(userId)) out.add(r.stat.slice(7));
  return out;
}

function stockOf(scope, userId) {
  const out = {};
  for (const r of conn().prepare('SELECT item, qty FROM rune_stock WHERE scope = ? AND user_id = ? AND qty > 0').all(scope, userId)) out[r.item] = r.qty;
  return out;
}

function _runeAdjust(scope, userId, item, delta, { kind, ref }) {
  const cur = conn().prepare('SELECT qty FROM rune_stock WHERE scope = ? AND user_id = ? AND item = ?').get(scope, userId, item)?.qty ?? 0;
  const qty = cur + delta;
  if (qty < 0) throw new RuneError(409, 'Tu n\'as pas cette rune.', 'no_rune');
  conn().prepare(`INSERT INTO rune_stock (scope, user_id, item, qty) VALUES (?, ?, ?, ?)
    ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(scope, userId, item, qty);
  conn().prepare('INSERT INTO rune_ledger (scope, user_id, item, delta, qty_after, kind, ref) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(scope, userId, item, delta, qty, kind, ref);
  return qty;
}

const _effectRow = r => !r ? null : { id: r.id, item: r.item, total: r.total, remaining: r.remaining, done: r.total - r.remaining, skip: r.skip,
  status: r.status, startedAt: r.created_at, finishedAt: r.finished_at };
function activeEffect(scope, userId) {
  return _effectRow(conn().prepare("SELECT * FROM rune_effects WHERE scope = ? AND user_id = ? AND status = 'active'").get(scope, userId));
}

/** État léger renvoyé après chaque sauvegarde : effet actif (ou null), dernier effet terminé. null si fermé. */
function stateFor(userId) {
  const a = access(userId);
  if (!a) return null;
  const last = conn().prepare("SELECT * FROM rune_effects WHERE scope = ? AND user_id = ? AND status = 'done' ORDER BY id DESC LIMIT 1").get(a.scope, userId);
  return { sandbox: a.scope === 'sandbox', active: activeEffect(a.scope, userId), lastDone: last ? { id: last.id, item: last.item, total: last.total, finishedAt: last.finished_at } : null };
}

function _coinsOf(userId) {
  const s = db.getUserSave(userId);
  if (!s) return null;
  try { return Wallet.read(JSON.parse(s.data)).cents; } catch (_) { return null; }
}

/** Vue joueur : barème des runes ouvertes, découvertes, mes runes, effet actif, mes derniers achats. */
function playerView(userId) {
  const a = _must(userId);
  const s = settings();
  const known = discovered(userId);
  const mine = stockOf(a.scope, userId);
  const items = Object.values(priceTable()).filter(p => p.enabled || (mine[p.item] ?? 0) > 0)
    .map(p => ({ item: p.item, priceCents: p.priceCents, enabled: p.enabled, rarity: p.rarity, minDepth: p.minDepth,
      unlocked: known.has(p.item), owned: mine[p.item] ?? 0 }));
  const recent = conn().prepare('SELECT id, item, qty, unit_cents, total_cents, created_at FROM rune_buys WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(a.scope, userId).map(r => ({ id: r.id, item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  return { scope: a.scope, sandbox: a.scope === 'sandbox', blocksPerRune: s.blocksPerRune, items, recent,
    active: activeEffect(a.scope, userId), coinsCents: a.scope === 'real' ? _coinsOf(userId) : null };
}

function _req(requestId) {
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new RuneError(400, 'Clé de requête invalide.', 'bad_request_id');
  return req;
}

// ── Achat ────────────────────────────────────────────────────────────────────────

/** Achat de `qty` runes de `item` au prix unitaire vu `unitCents`. Atomique, idempotent, main de jeu (#35). */
function buy(userId, { item, qty, unitCents, requestId } = {}, { mayWrite = () => true } = {}) {
  const { scope } = _must(userId);
  const req = _req(requestId);
  const it = String(item ?? '');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_QTY) throw new RuneError(400, 'Quantité invalide.', 'bad_qty');
  const seen = Number(unitCents);
  if (!Number.isSafeInteger(seen) || seen <= 0) throw new RuneError(400, 'Prix invalide.', 'bad_price');
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new RuneError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM rune_buys WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it || dup.qty !== n) throw new RuneError(409, 'Clé de requête déjà utilisée pour un autre achat.', 'request_reused');
      const cur = scope === 'real' ? db.getUserSave(userId) : null;
      return { duplicate: true, sandbox: scope === 'sandbox', buy: { id: dup.id, item: dup.item, qty: dup.qty, unitCents: dup.unit_cents, totalCents: dup.total_cents },
        totalCents: dup.total_cents, owned: stockOf(scope, userId)[it] ?? 0, ...(cur ? { coinsCents: _coinsOf(userId), revision: cur.version } : {}) };
    }
    const p = priceTable()[it];
    if (!p) throw new RuneError(400, 'Aucune rune pour ce matériau.', 'not_rune');
    if (!p.enabled) throw new RuneError(409, 'Cette rune est suspendue.', 'item_disabled');
    if (!discovered(userId).has(it)) throw new RuneError(409, 'Découvre d\'abord ce matériau en minant.', 'locked');
    if (p.priceCents !== seen) throw new RuneError(409, 'Le prix a changé : vérifie le nouveau prix avant de confirmer.', 'price_changed', { unitCents: p.priceCents });
    const total = p.priceCents * n;
    if (!Number.isSafeInteger(total)) throw new RuneError(400, 'Quantité invalide.', 'bad_qty');
    let data = null, w = null;
    if (scope === 'real') {
      const save = db.getUserSave(userId);
      if (!save) throw new RuneError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
      try { data = JSON.parse(save.data); } catch (_) { data = null; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RuneError(500, 'Sauvegarde illisible.', 'bad_save');
      w = Wallet.read(data);
      if (w.cents < total) throw new RuneError(409, 'Pièces insuffisantes.', 'insufficient_coins', { coinsCents: w.cents });
    }
    const owned = _runeAdjust(scope, userId, it, n, { kind: 'buy', ref: `buy:${req}` });
    let coinsCents = null, revision = null;
    if (scope === 'real') {
      Wallet.write(data, w.cents - total, w.sub);   // portefeuille au centime (#113)
      coinsCents = w.cents - total;
      revision = db.upsertUserSave(userId, JSON.stringify(data)).version;
    }
    const id = Number(conn().prepare(`INSERT INTO rune_buys (scope, user_id, item, qty, unit_cents, total_cents, stock_after, coins_after_cents, revision, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, it, n, p.priceCents, total, owned, coinsCents, revision, req).lastInsertRowid);
    if (scope === 'real') db.logUserEvent(userId, 'rune_buy', { item: it, qty: n, unitCents: p.priceCents, totalCents: total, buyId: id, owned, coinsCents });
    return { duplicate: false, sandbox: scope === 'sandbox', buy: { id, item: it, qty: n, unitCents: p.priceCents, totalCents: total },
      totalCents: total, owned, ...(scope === 'real' ? { coinsCents, revision } : {}) };
  });
}

// ── Activation ───────────────────────────────────────────────────────────────────

/**
 * Active une rune de `item` : 1 rune débitée, effet de `blocksPerRune` blocs créé. Refus si un effet est déjà actif.
 * `skipCurrent` : le bloc affiché (déjà entamé ou en cours) est éligible → il ne sera pas transformé.
 */
function activate(userId, { item, requestId, skipCurrent } = {}, { mayWrite = () => true } = {}) {
  const { scope } = _must(userId);
  const req = _req(requestId);
  const it = String(item ?? '');
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new RuneError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM rune_effects WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it) throw new RuneError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, sandbox: scope === 'sandbox', effect: _effectRow(dup), owned: stockOf(scope, userId)[it] ?? 0 };
    }
    const cur = activeEffect(scope, userId);
    if (cur) throw new RuneError(409, 'Une rune est déjà active : attends qu\'elle soit terminée.', 'already_active', { active: cur });
    if (!monuments.materials().has(it)) throw new RuneError(400, 'Aucune rune pour ce matériau.', 'not_rune');
    if ((stockOf(scope, userId)[it] ?? 0) <= 0) throw new RuneError(409, 'Tu n\'as pas cette rune.', 'no_rune');
    const owned = _runeAdjust(scope, userId, it, -1, { kind: 'activate', ref: `activate:${req}` });
    const total = settings().blocksPerRune;
    const skip = skipCurrent === true || skipCurrent === 1 ? 1 : 0;
    const id = Number(conn().prepare('INSERT INTO rune_effects (scope, user_id, item, total, remaining, skip, request_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, it, total, total, skip, req).lastInsertRowid);
    if (scope === 'real') db.logUserEvent(userId, 'rune_activate', { item: it, effectId: id, total, skip, owned });
    return { duplicate: false, sandbox: scope === 'sandbox', effect: activeEffect(scope, userId), owned };
  });
}

// ── Conversion (appelée par monuments.processSave, DANS sa transaction) ─────────

/**
 * `deltas` : matériaux que l'inventaire s'apprête à créditer (portée `invScope`) pour cette sauvegarde.
 * Convertit au plus `remaining` blocs éligibles (autres que le matériau choisi), les moins précieux d'abord.
 * Retourne null (rien à faire) ou { deltas, credit: { item, qty, ref } | null } :
 *   - mêmes portées (réel/réel, ou TEST avec l'inventaire de TEST) : `deltas` réduits, `credit` à verser par l'appelant
 *     dans la même transaction (kind « rune ») ;
 *   - runes de TEST avec un inventaire réel : `deltas` inchangés (le réel ne bouge jamais), matériau versé ICI dans le
 *     stock de TEST des runes.
 */
function convertCredits(invScope, userId, deltas) {
  const a = access(userId);
  if (!a) return null;                                     // drapeau OFF : conversion en pause, effet conservé
  const eff = conn().prepare("SELECT * FROM rune_effects WHERE scope = ? AND user_id = ? AND status = 'active'").get(a.scope, userId);
  if (!eff) return null;
  const mats = monuments.materials();
  const ids = Object.keys(deltas).filter(id => id !== eff.item && deltas[id] > 0 && mats.has(id))
    .sort((x, y) => ((mats.get(x).reward ?? 0) - (mats.get(y).reward ?? 0)) || (x < y ? -1 : 1));
  let avail = ids.reduce((n, id) => n + deltas[id], 0);
  if (avail <= 0) return null;
  const skipped = Math.min(eff.skip, avail);
  avail -= skipped;
  const qty = Math.min(eff.remaining, avail);
  const out = { ...deltas };
  const replaced = {};
  if (qty > 0) {
    let toSkip = skipped, toTake = qty;
    for (const id of ids) {
      let d = out[id];
      const s = Math.min(toSkip, d); toSkip -= s; d -= s;
      const t = Math.min(toTake, d); toTake -= t;
      if (t > 0) { replaced[id] = t; out[id] -= t; if (out[id] <= 0) delete out[id]; }
      if (toTake <= 0) break;
    }
  }
  const remaining = eff.remaining - qty;
  const done = remaining <= 0;
  conn().prepare(`UPDATE rune_effects SET remaining = ?, skip = ?, status = ?, finished_at = CASE WHEN ? THEN datetime('now') ELSE finished_at END
      WHERE id = ? AND status = 'active' AND remaining = ?`).run(remaining, eff.skip - skipped, done ? 'done' : 'active', done ? 1 : 0, eff.id, eff.remaining);
  if (qty <= 0) return { deltas, credit: null, skipped };
  const convId = Number(conn().prepare('INSERT INTO rune_conversions (scope, effect_id, user_id, item, qty, skipped, replaced, remaining) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(a.scope, eff.id, userId, eff.item, qty, skipped, JSON.stringify(replaced), remaining).lastInsertRowid);
  const ref = `rune:${eff.id}:${convId}`;
  if (a.scope === invScope) {
    if (a.scope === 'real') db.logUserEvent(userId, 'rune_convert', { effectId: eff.id, item: eff.item, qty, replaced, remaining });
    return { deltas: out, credit: { item: eff.item, qty, ref }, skipped, effectId: eff.id, remaining };
  }
  // Runes de TEST, inventaire réel : le réel n'est jamais modifié ; matériau de TEST dans le stock des runes
  previews.adjustStock(a.stockKey, userId, eff.item, qty, { kind: 'rune', idem: ref });
  return { deltas, credit: null, skipped, effectId: eff.id, remaining, testOnly: true };
}

// ── Administration ──────────────────────────────────────────────────────────────

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  return db.runTransaction(() => {
    const changes = {};
    const old = settings();
    const set = (col, key, v) => {
      conn().prepare(`UPDATE rune_settings SET ${col} = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1`).run(v, actor);
      changes[key] = { from: old[key], to: v };
    };
    if (input.pct !== undefined) {
      const v = Number(input.pct);
      if (!Number.isFinite(v) || v <= 0 || v > 10_000) throw new RuneError(400, 'Pourcentage : nombre > 0 et ≤ 10 000.', 'bad_pct');
      const r = Math.round(v * 100) / 100;
      if (r !== old.pct) set('pct', 'pct', r);
    }
    if (input.minCoins !== undefined) {
      const v = Number(input.minCoins);
      if (!Number.isSafeInteger(v) || v < 1 || v > 1_000_000) throw new RuneError(400, 'Prix plancher : entier de pièces entre 1 et 1 000 000.', 'bad_min');
      if (v * 100 !== old.minCents) { conn().prepare("UPDATE rune_settings SET min_cents = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(v * 100, actor); changes.minCoins = { from: old.minCents / 100, to: v }; }
    }
    if (input.blocksPerRune !== undefined) {
      const v = Number(input.blocksPerRune);
      if (!Number.isSafeInteger(v) || v < 1 || v > 100) throw new RuneError(400, 'Blocs par rune : entier entre 1 et 100 (effets déjà actifs inchangés).', 'bad_blocks');
      if (v !== old.blocksPerRune) set('blocks_per_rune', 'blocksPerRune', v);
    }
    if (input.rarityMult !== undefined) {
      const m = input.rarityMult;
      if (!m || typeof m !== 'object' || Array.isArray(m)) throw new RuneError(400, 'Multiplicateurs de rareté invalides.', 'bad_mult');
      const next = { ...old.rarityMult };
      for (const [k, raw] of Object.entries(m)) {
        const v = Number(raw);
        if (!RARITIES.includes(k) || !Number.isFinite(v) || v <= 0 || v > 1000) throw new RuneError(400, `Multiplicateur « ${String(k).slice(0, 20)} » : rareté connue et nombre > 0.`, 'bad_mult');
        next[k] = Math.round(v * 100) / 100;
      }
      if (JSON.stringify(next) !== JSON.stringify(old.rarityMult)) {
        conn().prepare("UPDATE rune_settings SET rarity_mult = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(next), actor);
        changes.rarityMult = { from: old.rarityMult, to: next };
      }
    }
    if (input.prices !== undefined) {
      if (!input.prices || typeof input.prices !== 'object' || Array.isArray(input.prices)) throw new RuneError(400, 'Barème invalide.', 'bad_prices');
      const table = priceTable();
      for (const [it, cfg] of Object.entries(input.prices)) {
        if (!table[it]) throw new RuneError(400, `« ${String(it).slice(0, 40)} » n'a pas de rune (coffres et blocs festifs exclus).`, 'bad_item');
        const c = cfg && typeof cfg === 'object' ? cfg : {};
        const row = conn().prepare('SELECT price_cents, enabled FROM rune_prices WHERE item = ?').get(it) ?? { price_cents: null, enabled: SPECIAL_OFF.has(it) ? 0 : 1 };
        let price = row.price_cents, enabled = row.enabled;
        if (c.priceCents !== undefined) {
          price = c.priceCents === null || c.priceCents === '' ? null : Number(c.priceCents);
          if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE_CENTS)) throw new RuneError(400, `Prix de la rune « ${it} » : vide (barème) ou entier de centimes.`, 'bad_price');
          if (price !== null && price < table[it].floorCents) throw new RuneError(400, `Prix de la rune « ${it} » : au moins ${table[it].floorCents} centimes (plus que la revente des matériaux obtenus).`, 'below_resale');
        }
        if (c.enabled !== undefined) enabled = c.enabled ? 1 : 0;
        const before = conn().prepare('SELECT 1 FROM rune_prices WHERE item = ?').get(it);
        if (before && price === row.price_cents && enabled === row.enabled) continue;
        if (!before && price === null && enabled === (SPECIAL_OFF.has(it) ? 0 : 1)) continue;
        conn().prepare(`INSERT INTO rune_prices (item, price_cents, enabled, updated_by) VALUES (?, ?, ?, ?)
          ON CONFLICT(item) DO UPDATE SET price_cents = excluded.price_cents, enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = datetime('now')`)
          .run(it, price, enabled, actor);
        (changes.prices ??= {})[it] = { from: { priceCents: row.price_cents, enabled: row.enabled === 1 }, to: { priceCents: price, enabled: enabled === 1 } };
      }
    }
    if (Object.keys(changes).length) conn().prepare('INSERT INTO rune_audit (action, details, actor) VALUES (?, ?, ?)').run('settings', JSON.stringify(changes), actor);
    return { changed: Object.keys(changes).length > 0, changes };
  });
}

function adminView({ nowMs = Date.now() } = {}) {
  const c = conn();
  const d1 = _sqlTime(nowMs - 24 * 3600_000);
  const agg = since => c.prepare(`SELECT COUNT(DISTINCT user_id) players, COUNT(*) buys, COALESCE(SUM(qty), 0) runes, COALESCE(SUM(total_cents), 0) cents
      FROM rune_buys WHERE scope = 'real' AND created_at >= ?`).get(since);
  const uname = id => db.getUserById(id)?.username ?? `#${id}`;
  const recent = c.prepare('SELECT id, scope, user_id, item, qty, unit_cents, total_cents, created_at FROM rune_buys ORDER BY id DESC LIMIT 30').all()
    .map(r => ({ id: r.id, scope: r.scope, username: uname(r.user_id), item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  const active = c.prepare("SELECT * FROM rune_effects WHERE status = 'active' ORDER BY id DESC LIMIT 30").all()
    .map(r => ({ ...(_effectRow(r)), scope: r.scope, username: uname(r.user_id) }));
  const converted = c.prepare("SELECT item, COALESCE(SUM(qty), 0) qty FROM rune_conversions WHERE scope = 'real' GROUP BY item ORDER BY qty DESC").all();
  const audit = c.prepare('SELECT id, created_at, action, details, actor FROM rune_audit ORDER BY id DESC LIMIT 15').all()
    .map(r => ({ ...r, details: _json(r.details, null) }));
  return { feature: previews.settings(KEY).mode, settings: settings(), prices: Object.values(priceTable()),
    telemetry: { last24h: agg(d1), total: agg('0000'), converted }, recent, active, audit };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue144-public-runes-2026-12-17',
    note: 'GO du propriétaire du 17/12/2026 (#144) : runes de transmutation ouvertes à tous les inscrits en bêta après tests (#139), barème provisoire réversible, aucune dépense IA' },
];

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY);
        let done;
        if (s.updatedAt == null && s.mode === 'off') {
          previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
          done = { [KEY]: 'public' };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        c.prepare('INSERT INTO rune_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_runes', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[runes] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[runes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  KEY, DEFAULTS, SPECIAL_OFF, RuneError, OWNER_DECISIONS, init, applyOwnerDecisions, settings, priceTable, access, discovered,
  stockOf, activeEffect, stateFor, playerView, buy, activate, convertCredits, updateSettings, adminView,
};
