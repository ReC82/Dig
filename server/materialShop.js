'use strict';
/**
 * materialShop.js — Boutique communautaire des matériaux (#134, GO du propriétaire du 17/12/2026).
 *
 * Extension de la revente (#134, materialSale.js) : « Toute vente future alimente un stock commun permanent par
 * matériau ; l'achat en pièces débite le stock commun et crédite l'inventaire personnel, sans création artificielle
 * de stock ni marché entre joueurs. Prix d'achat et de vente configurables, achat strictement supérieur à la vente. »
 *
 * Règles
 *   - Stock commun `material_pool` (par portée : 'real' ou 'sandbox', jamais mélangées) alimenté UNIQUEMENT par les
 *     ventes au jeu : chaque vente ajoute exactement sa quantité, dans la même transaction que la vente, avec une
 *     ligne de journal `material_pool_ledger` de référence unique `sale:<id>` (aucun double crédit possible).
 *     Aucun stock n'est créé par l'admin ni par le jeu. Les drops du minage ne changent pas.
 *   - Reprise de l'historique : au démarrage, chaque vente RÉELLE du journal `material_sales` (ajout seul) qui n'a
 *     pas encore sa ligne `sale:<id>` est versée au stock commun — idempotent par l'index unique (contrôlé en prod :
 *     aucune vente réelle au 17/12, le stock commun démarre donc à zéro).
 *   - Achat : UNE transaction — main de jeu (#35), clé de requête (un renvoi rend le même achat), prix vu = prix
 *     courant, stock commun suffisant (dernier exemplaire : un seul gagnant, jamais de stock négatif), pièces
 *     suffisantes, débit du stock commun, crédit de l'inventaire personnel (inventory_ledger « buy »), débit du
 *     portefeuille au centime (#113, nouvelle révision), journal `material_buys` (ajout seul).
 *   - Prix d'achat par défaut : `buyPct` % de la récompense de base du bloc (catalogue publié, 1 m, sans bonus), et
 *     TOUJOURS strictement supérieur au prix de vente courant (pas d'arbitrage vente → achat). Prix propre ou
 *     suspension par matériau dans le panel (🛒 Matériaux, runes & bombes → 🧱 Matériaux).
 *   - Portées (drapeau `material_shop` de #131, indépendant de la vente) : OFF → 404 ; privé/pilote ou inventaire en
 *     avant-première → achat de TEST (stock commun de test, stock de test, aucune pièce débitée) ; public ET
 *     inventaire public → achat réel. Jamais de passage bac à sable → réel.
 */

const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const Wallet    = require('./wallet');
const sale      = require('./materialSale');

const conn = () => db.getDb();
const KEY = 'material_shop';
const INV_KEY = monuments.INV_KEY;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_QTY = 1_000_000;
const MAX_PRICE_CENTS = 100_000_000;
const DEFAULT_BUY_PCT = 50;             // barème provisoire bêta : achat = 50 % de la récompense de base (vente = 2 %)
const MAX_BUY_PCT = 1000;

const _sqlTime = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

class ShopError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function _hasCol(table, col) { return conn().prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col); }

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS material_pool (
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, item)
    );
    CREATE TABLE IF NOT EXISTS material_pool_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('sale', 'buy')),
      ref        TEXT    NOT NULL,
      user_id    INTEGER,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_material_pool_ledger_ref ON material_pool_ledger (scope, ref);
    CREATE INDEX IF NOT EXISTS idx_material_pool_ledger_item ON material_pool_ledger (scope, item, id);
    CREATE TRIGGER IF NOT EXISTS trg_material_pool_ledger_no_update BEFORE UPDATE ON material_pool_ledger
      BEGIN SELECT RAISE(ABORT, 'material_pool_ledger est en ajout seul (#134)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_material_pool_ledger_real_no_delete BEFORE DELETE ON material_pool_ledger
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Stock commun réel en ajout seul (#134)'); END;
    CREATE TABLE IF NOT EXISTS material_buys (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      unit_cents   INTEGER NOT NULL CHECK (unit_cents > 0),
      total_cents  INTEGER NOT NULL CHECK (total_cents > 0),
      pool_after   INTEGER NOT NULL,
      stock_after  INTEGER NOT NULL,
      coins_after_cents INTEGER,
      revision     INTEGER,
      request_id   TEXT    NOT NULL,
      source       TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_material_buys_req ON material_buys (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_material_buys_user ON material_buys (scope, user_id, id);
    CREATE INDEX IF NOT EXISTS idx_material_buys_time ON material_buys (scope, created_at);
    CREATE TRIGGER IF NOT EXISTS trg_material_buys_no_update BEFORE UPDATE ON material_buys
      BEGIN SELECT RAISE(ABORT, 'material_buys est en ajout seul (#134)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_material_buys_real_no_delete BEFORE DELETE ON material_buys
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Achats réels en ajout seul (#134)'); END;
  `);
  // Colonnes ajoutées aux tables du barème de la revente (ajout seul)
  if (!_hasCol('material_sale_settings', 'buy_pct')) conn().exec(`ALTER TABLE material_sale_settings ADD COLUMN buy_pct REAL NOT NULL DEFAULT ${DEFAULT_BUY_PCT}`);
  if (!_hasCol('material_sale_settings', 'buy_cap_units')) conn().exec('ALTER TABLE material_sale_settings ADD COLUMN buy_cap_units INTEGER');
  if (!_hasCol('material_sale_prices', 'buy_cents')) conn().exec('ALTER TABLE material_sale_prices ADD COLUMN buy_cents INTEGER');
  if (!_hasCol('material_sale_prices', 'buy_enabled')) conn().exec('ALTER TABLE material_sale_prices ADD COLUMN buy_enabled INTEGER NOT NULL DEFAULT 1');
  previews.registerSandboxHook(KEY, {
    count: uid => (uid === previews.SHARED
      ? conn().prepare("SELECT COUNT(*) n FROM material_buys WHERE scope = 'sandbox'").get().n
        + conn().prepare("SELECT COUNT(*) n FROM material_pool_ledger WHERE scope = 'sandbox'").get().n
      : conn().prepare("SELECT COUNT(*) n FROM material_buys WHERE scope = 'sandbox' AND user_id = ?").get(uid).n),
    reset: uid => {
      if (uid !== previews.SHARED) return conn().prepare("DELETE FROM material_buys WHERE scope = 'sandbox' AND user_id = ?").run(uid).changes;
      const n = conn().prepare("DELETE FROM material_buys WHERE scope = 'sandbox'").run().changes
        + conn().prepare("DELETE FROM material_pool_ledger WHERE scope = 'sandbox'").run().changes;
      conn().prepare("DELETE FROM material_pool WHERE scope = 'sandbox'").run();
      return n;
    },
  });
  backfillFromSales();
}

// ── Stock commun ────────────────────────────────────────────────────────────────

function poolOf(scope) {
  const out = {};
  for (const r of conn().prepare('SELECT item, qty FROM material_pool WHERE scope = ? AND qty > 0').all(scope)) out[r.item] = r.qty;
  return out;
}

/** Mouvement du stock commun avec sa ligne de journal ; `ref` unique par portée (renvoi = aucun effet, null). */
function _poolAdjust(scope, item, delta, { kind, ref, userId = null }) {
  // Compte de recette (#270) : achat ou vente simulé côté stock commun, qui reste celui des autres joueurs
  if (scope === 'real' && require('./qaAccount').isQa(userId)) return poolOf(scope)[item] ?? 0;
  if (conn().prepare('SELECT 1 FROM material_pool_ledger WHERE scope = ? AND ref = ?').get(scope, ref)) return null;
  const cur = conn().prepare('SELECT qty FROM material_pool WHERE scope = ? AND item = ?').get(scope, item)?.qty ?? 0;
  const qty = cur + delta;
  if (qty < 0) throw new ShopError(409, 'Rupture de stock.', 'out_of_stock', { pool: cur });
  conn().prepare(`INSERT INTO material_pool (scope, item, qty) VALUES (?, ?, ?)
    ON CONFLICT(scope, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(scope, item, qty);
  conn().prepare('INSERT INTO material_pool_ledger (scope, item, delta, qty_after, kind, ref, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(scope, item, delta, qty, kind, ref, userId);
  return qty;
}

/** Appelée par materialSale.sell() DANS sa transaction : la vente alimente le stock commun de sa portée. */
function creditFromSale(scope, saleId, item, qty, userId) {
  return _poolAdjust(scope, item, qty, { kind: 'sale', ref: `sale:${saleId}`, userId });
}

/** Reprise idempotente des ventes RÉELLES déjà journalisées (index unique sur la référence). Retourne le nombre repris. */
function backfillFromSales() {
  return db.runTransaction(() => {
    const rows = conn().prepare(`SELECT s.id, s.item, s.qty, s.user_id FROM material_sales s
        WHERE s.scope = 'real' AND NOT EXISTS (SELECT 1 FROM material_pool_ledger l WHERE l.scope = 'real' AND l.ref = 'sale:' || s.id)
          AND ${db.NOT_QA('s.user_id')} ORDER BY s.id`).all();
    for (const r of rows) creditFromSale('real', r.id, r.item, r.qty, r.user_id);
    if (rows.length) console.log(`[boutique] Reprise de ${rows.length} vente(s) réelle(s) dans le stock commun`);
    return rows.length;
  });
}

// ── Barème d'achat ──────────────────────────────────────────────────────────────

/**
 * `buyCapUnits` : garde-fou facultatif (null = aucun, par défaut) — unités d'UN matériau qu'un joueur peut acheter
 * sur 24 h glissantes, pour qu'un seul compte riche (fin de saison : pièces remises à zéro) ne vide pas le stock commun.
 */
function buySettings() {
  const r = conn().prepare('SELECT buy_pct, buy_cap_units FROM material_sale_settings WHERE id = 1').get();
  return { buyPct: r?.buy_pct ?? DEFAULT_BUY_PCT, buyCapUnits: r?.buy_cap_units ?? null };
}
/** Unités de `item` achetées (portée donnée) par ce joueur sur les dernières 24 h. */
function _bought24h(scope, userId, item, nowMs) {
  return conn().prepare('SELECT COALESCE(SUM(qty), 0) q FROM material_buys WHERE scope = ? AND user_id = ? AND item = ? AND created_at >= ?')
    .get(scope, userId, item, _sqlTime(nowMs - 24 * 3600_000)).q;
}

/** Barème d'achat : item → { buyCents, enabled, source, sellCents, defaultBuyCents }. Achat > vente, toujours. */
function buyTable() {
  const { buyPct } = buySettings();
  const sell = sale.priceTable();
  const rows = new Map(conn().prepare('SELECT item, buy_cents, buy_enabled FROM material_sale_prices').all().map(r => [r.item, r]));
  const out = {};
  for (const [id, p] of Object.entries(sell)) {
    const floor = p.unitCents + 1;
    const def = Math.max(floor, p.baseReward > 0 ? Math.round(p.baseReward * buyPct) : 0);
    const row = rows.get(id);
    const custom = row && row.buy_cents != null;
    const buy = Math.max(floor, custom ? row.buy_cents : def);
    out[id] = { item: id, buyCents: buy, enabled: (row ? row.buy_enabled !== 0 : true) && p.baseReward > 0, source: custom ? 'custom' : 'default',
      sellCents: p.unitCents, defaultBuyCents: def, baseReward: p.baseReward, rarity: p.rarity, name: p.name };
  }
  return out;
}

// ── Accès ────────────────────────────────────────────────────────────────────────

function access(userId) {
  const inv = previews.access(INV_KEY, userId);
  const shop = previews.access(KEY, userId);
  if (!inv.allowed || !shop.allowed) return null;
  const sandbox = inv.sandbox || shop.sandbox;
  return { scope: sandbox ? 'sandbox' : 'real', stockKey: sandbox ? (inv.sandbox ? INV_KEY : KEY) : INV_KEY };
}
function _must(userId) {
  const a = access(userId);
  if (!a) throw new ShopError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

/** Vue joueur : stock commun, prix d'achat (et de vente pour comparaison), mon stock, mes derniers achats. */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const a = _must(userId);
  const table = buyTable(), offer = sale.offerTable(a.scope);
  const pool = poolOf(a.scope);
  const mine = monuments.stockOf(a.scope, userId, a.stockKey);
  const items = Object.values(table).filter(p => p.enabled).map(p => ({ item: p.item, buyCents: p.buyCents, sellCents: offer[p.item].unitCents, wanted: offer[p.item].wanted,
    pool: pool[p.item] ?? 0, mine: mine[p.item] ?? 0, rarity: p.rarity }));
  const recent = conn().prepare('SELECT id, item, qty, unit_cents, total_cents, created_at FROM material_buys WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(a.scope, userId).map(r => ({ id: r.id, item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  let coinsCents = null;
  if (a.scope === 'real') {
    const s = db.getUserSave(userId);
    if (s) { try { coinsCents = Wallet.read(JSON.parse(s.data)).cents; } catch (_) { coinsCents = null; } }
  }
  const cap = buySettings().buyCapUnits;
  if (cap != null) for (const i of items) i.capLeft = Math.max(0, cap - _bought24h(a.scope, userId, i.item, nowMs));
  return { scope: a.scope, sandbox: a.scope === 'sandbox', items, recent, coinsCents, buyCapUnits: cap };
}

const SOURCES = new Set(['shop', 'village', 'monuments', 'incubator', 'inventory']);

/**
 * Achat de `qty` × `item` au prix unitaire `unitCents` vu par le joueur. Voir l'en-tête pour les règles.
 * @returns {{ duplicate, sandbox, buy, totalCents, poolLeft, stockAfter, coinsCents?, revision? }}
 */
function buy(userId, { item, qty, unitCents, requestId, source } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  const { scope, stockKey } = _must(userId);
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new ShopError(400, 'Clé de requête invalide.', 'bad_request_id');
  const it = String(item ?? '');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_QTY) throw new ShopError(400, 'Quantité invalide.', 'bad_qty');
  const seen = Number(unitCents);
  if (!Number.isSafeInteger(seen) || seen <= 0) throw new ShopError(400, 'Prix invalide.', 'bad_price');
  const src = SOURCES.has(String(source)) ? String(source) : 'shop';
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new ShopError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM material_buys WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it || dup.qty !== n) throw new ShopError(409, 'Clé de requête déjà utilisée pour un autre achat.', 'request_reused');
      const cur = scope === 'real' ? db.getUserSave(userId) : null;
      let coinsCents = null;
      if (cur) { try { coinsCents = Wallet.read(JSON.parse(cur.data)).cents; } catch (_) { coinsCents = null; } }
      return { duplicate: true, sandbox: scope === 'sandbox', buy: { id: dup.id, item: dup.item, qty: dup.qty, unitCents: dup.unit_cents, totalCents: dup.total_cents },
        totalCents: dup.total_cents, poolLeft: poolOf(scope)[it] ?? 0, stockAfter: monuments.stockOf(scope, userId, stockKey)[it] ?? 0,
        ...(cur ? { coinsCents, revision: cur.version } : {}) };
    }
    const p = buyTable()[it];
    if (!p) throw new ShopError(400, 'Ce matériau ne s\'achète pas.', 'not_buyable');
    if (!p.enabled) throw new ShopError(409, 'L\'achat de ce matériau est suspendu.', 'item_disabled');
    if (p.buyCents !== seen) throw new ShopError(409, 'Le prix a changé : vérifie le nouveau prix avant de confirmer.', 'price_changed', { unitCents: p.buyCents });
    const avail = poolOf(scope)[it] ?? 0;
    if (avail <= 0) throw new ShopError(409, 'Rupture de stock : plus aucun exemplaire dans le stock commun.', 'out_of_stock', { pool: 0 });
    if (n > avail) throw new ShopError(409, 'Stock commun insuffisant pour cette quantité.', 'out_of_stock', { pool: avail });
    const cap = buySettings().buyCapUnits;
    if (cap != null) {
      const left = Math.max(0, cap - _bought24h(scope, userId, it, nowMs));
      if (n > left) throw new ShopError(409, 'Limite d\'achat de ce matériau sur 24 h atteinte pour cette quantité.', 'buy_cap', { capLeft: left });
    }
    const total = p.buyCents * n;
    if (!Number.isSafeInteger(total)) throw new ShopError(400, 'Quantité invalide.', 'bad_qty');
    let save = null, data = null, w = null;
    if (scope === 'real') {
      save = db.getUserSave(userId);
      if (!save) throw new ShopError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
      try { data = JSON.parse(save.data); } catch (_) { data = null; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ShopError(500, 'Sauvegarde illisible.', 'bad_save');
      w = Wallet.read(data);
      if (w.cents < total) throw new ShopError(409, 'Pièces insuffisantes.', 'insufficient_coins', { coinsCents: w.cents });
    }
    const poolLeft = _poolAdjust(scope, it, -n, { kind: 'buy', ref: `buy:${userId}:${req}`, userId });
    const stockAfter = monuments.adjustStock(scope, userId, it, n, { kind: 'buy', ref: req, key: stockKey });
    let coinsCents = null, revision = null;
    if (scope === 'real') {
      Wallet.write(data, w.cents - total, w.sub);   // portefeuille au centime (#113)
      coinsCents = w.cents - total;
      revision = db.upsertUserSave(userId, JSON.stringify(data)).version;
    }
    const id = Number(conn().prepare(`INSERT INTO material_buys (scope, user_id, item, qty, unit_cents, total_cents, pool_after, stock_after, coins_after_cents, revision, request_id, source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, it, n, p.buyCents, total, poolLeft, stockAfter, coinsCents, revision, req, src).lastInsertRowid);
    if (scope === 'real') db.logUserEvent(userId, 'material_buy', { item: it, qty: n, unitCents: p.buyCents, totalCents: total, buyId: id, poolLeft, stockAfter, coinsCents, source: src });
    return { duplicate: false, sandbox: scope === 'sandbox', buy: { id, item: it, qty: n, unitCents: p.buyCents, totalCents: total },
      totalCents: total, poolLeft, stockAfter, ...(scope === 'real' ? { coinsCents, revision } : {}) };
  });
}

// ── Administration ──────────────────────────────────────────────────────────────

/** `buyPct` (> pct de vente, ≤ 1000) et par matériau `buyPrices: { item: { buyCents: entier|null, enabled: bool } }`. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const sellTable = sale.priceTable();
  return db.runTransaction(() => {
    const changes = {};
    if (input.buyPct !== undefined) {
      const v = Number(input.buyPct);
      const sellPct = sale.settings().defaultPct;
      if (!Number.isFinite(v) || v <= sellPct || v > MAX_BUY_PCT) throw new ShopError(400, `Pourcentage d'achat : strictement supérieur au pourcentage de vente (${sellPct}) et au plus ${MAX_BUY_PCT}.`, 'bad_buy_pct');
      const r = Math.round(v * 100) / 100;
      const old = buySettings().buyPct;
      if (r !== old) { conn().prepare("UPDATE material_sale_settings SET buy_pct = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(r, actor); changes.buyPct = { from: old, to: r }; }
    }
    if (input.buyCapUnits !== undefined) {
      const raw = input.buyCapUnits;
      const v = raw === null || raw === '' ? null : Number(raw);
      if (v !== null && (!Number.isSafeInteger(v) || v <= 0 || v > MAX_QTY)) throw new ShopError(400, 'Limite d\'achat sur 24 h : vide (aucune) ou entier > 0.', 'bad_cap');
      const old = buySettings().buyCapUnits;
      if (v !== old) { conn().prepare("UPDATE material_sale_settings SET buy_cap_units = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(v, actor); changes.buyCapUnits = { from: old, to: v }; }
    }
    if (input.buyPrices !== undefined) {
      if (!input.buyPrices || typeof input.buyPrices !== 'object' || Array.isArray(input.buyPrices)) throw new ShopError(400, 'Barème d\'achat invalide.', 'bad_prices');
      for (const [it, cfg] of Object.entries(input.buyPrices)) {
        if (!sellTable[it]) throw new ShopError(400, `« ${String(it).slice(0, 40)} » n'est pas un matériau (coffres et blocs festifs exclus).`, 'bad_item');
        const c = cfg && typeof cfg === 'object' ? cfg : {};
        const old = conn().prepare('SELECT buy_cents, buy_enabled FROM material_sale_prices WHERE item = ?').get(it) ?? { buy_cents: null, buy_enabled: 1 };
        let price = old.buy_cents, enabled = old.buy_enabled;
        if (c.buyCents !== undefined) {
          price = c.buyCents === null || c.buyCents === '' ? null : Number(c.buyCents);
          if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE_CENTS)) throw new ShopError(400, `Prix d'achat de « ${it} » : vide (barème) ou entier de centimes.`, 'bad_price');
          if (price !== null && price <= sellTable[it].unitCents) throw new ShopError(400, `Prix d'achat de « ${it} » : doit être strictement supérieur au prix de vente (${sellTable[it].unitCents} centimes).`, 'buy_not_above_sell');
        }
        if (c.enabled !== undefined) enabled = c.enabled ? 1 : 0;
        if (price === old.buy_cents && enabled === old.buy_enabled) continue;
        conn().prepare(`INSERT INTO material_sale_prices (item, price_cents, enabled, buy_cents, buy_enabled, updated_by) VALUES (?, NULL, 1, ?, ?, ?)
          ON CONFLICT(item) DO UPDATE SET buy_cents = excluded.buy_cents, buy_enabled = excluded.buy_enabled, updated_by = excluded.updated_by, updated_at = datetime('now')`)
          .run(it, price, enabled, actor);
        (changes.buyPrices ??= {})[it] = { from: { buyCents: old.buy_cents, enabled: old.buy_enabled !== 0 }, to: { buyCents: price, enabled: enabled !== 0 } };
      }
    }
    if (Object.keys(changes).length) conn().prepare('INSERT INTO material_sale_audit (action, details, actor) VALUES (?, ?, ?)').run('shop_update', JSON.stringify(changes), actor);
    return { changed: Object.keys(changes).length > 0, changes };
  });
}

function adminView({ nowMs = Date.now() } = {}) {
  const c = conn();
  const d1 = _sqlTime(nowMs - 24 * 3600_000);
  const agg = since => c.prepare(`SELECT COUNT(DISTINCT user_id) players, COUNT(*) buys, COALESCE(SUM(qty), 0) units, COALESCE(SUM(total_cents), 0) cents
      FROM material_buys WHERE scope = 'real' AND created_at >= ?`).get(since);
  const recent = c.prepare('SELECT id, scope, user_id, item, qty, unit_cents, total_cents, source, created_at FROM material_buys ORDER BY id DESC LIMIT 40').all()
    .map(r => ({ id: r.id, scope: r.scope, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, item: r.item, qty: r.qty,
      unitCents: r.unit_cents, totalCents: r.total_cents, source: r.source, at: r.created_at }));
  return { feature: previews.settings(KEY).mode, buyPct: buySettings().buyPct, buyCapUnits: buySettings().buyCapUnits, buyPrices: Object.values(buyTable()),
    pool: poolOf('real'), sandboxPool: poolOf('sandbox'), telemetry: { last24h: agg(d1), total: agg('0000') }, recent };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue134-public-material-shop-2026-12-17',
    note: 'GO du propriétaire du 17/12/2026 (#134) : boutique communautaire des matériaux ouverte à tous les inscrits en bêta après tests (#139), prix provisoires réversibles (achat 50 % de la récompense de base, vente 2 %)' },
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
          done = { [KEY]: 'public', buyPct: buySettings().buyPct };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        c.prepare('INSERT INTO material_sale_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_material_shop', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[boutique] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[boutique] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  KEY, DEFAULT_BUY_PCT, ShopError, OWNER_DECISIONS, init, applyOwnerDecisions, poolOf, creditFromSale, backfillFromSales,
  buySettings, buyTable, access, playerView, buy, updateSettings, adminView,
};
