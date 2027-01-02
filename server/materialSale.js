'use strict';
/**
 * materialSale.js — Revente volontaire des matériaux de l'inventaire contre des pièces (#134).
 *
 * Demande du propriétaire du 16/12/2026 + GO du même jour (16:49 UTC) : « tester la revente en public pendant la
 * bêta, après tests et garde-fous transactionnels […] prix provisoires très faibles, configurables admin […]
 * possibilité de désactiver indépendamment. Objectif débarras volontaire de matériaux contre quelques coins, pas
 * source majeure de revenus. Pas de multiplicateurs, pas de vente automatique, pas de conversion sandbox. Aucun
 * plafond arbitraire de stockage. »
 *
 * Règles
 *   - Vente AU JEU (pas de marché entre joueurs), toujours à l'initiative du joueur : matériau, quantité et prix
 *     unitaire affiché sont renvoyés tels quels ; le serveur refuse si le prix a changé entre-temps (le joueur
 *     confirme toujours le prix réellement payé). Aucun prélèvement automatique.
 *   - Prix unitaire en centimes de pièce (#113) : par défaut `pct` % de la récompense de BASE du bloc au catalogue
 *     publié (1 m, sans Sac, boost, relique ni souvenir) ; prix propre ou désactivation par matériau dans le panel.
 *     Aucun multiplicateur (Sac, VIP, boost, souvenirs) : le prix affiché est le prix payé.
 *   - UNE transaction : contrôle de la main de jeu (#35), doublon, accès, prix, stock, plafond facultatif, débit du
 *     stock (inventory_ledger « sell »), crédit du portefeuille au centime dans la sauvegarde (#113, nouvelle
 *     révision), journal `material_sales` (ajout seul). Une erreur annule tout. Clé de requête obligatoire : un
 *     renvoi rend la même vente, sans second débit ni second crédit. Dons (#132) et ventes passent par le même
 *     verrou SQLite : jamais de stock négatif, jamais vendu ET donné.
 *   - Portées (drapeau `material_sale` de #131, indépendant de l'inventaire et des monuments) :
 *       OFF → 404 ; privé/pilote, ou inventaire en avant-première → vente de TEST : stock de test débité, AUCUNE
 *       pièce créditée (montant affiché « à titre d'essai ») ; public ET inventaire public → vente réelle.
 *       Jamais de conversion bac à sable → pièces réelles.
 *   - Plafond quotidien de pièces par joueur (GO du propriétaire du 19/12/2026 : 50 000 pièces, réglable dans le
 *     panel, vide = aucun) : JOUR CIVIL de Bruxelles, remis à zéro chaque nuit à minuit (heure de Belgique) — heure
 *     de remise à zéro renvoyée au joueur (`capResetAt`). Cumul de TOUTES les ventes réelles du compte, quel que soit
 *     l'appareil, calculé dans la transaction de vente (SQLite sérialise les écritures : deux appareils ne peuvent
 *     pas dépasser le plafond ensemble). Une vente qui dépasserait le reste est refusée en entier (jamais partielle).
 *   - Barème « ancré » (GO du 19/12, `PRICE_DECISIONS`) : prix de vente et d'achat propres par matériau, appliqués
 *     UNE fois, plafond activé AVANT la hausse, et annulés en bloc si un prix de rune ou de bombe devait monter
 *     d'office (planchers anti-boucle).
 */

const db        = require('./db');
const previews  = require('./previews');
const monuments = require('./monuments');
const Wallet    = require('./wallet');

const conn = () => db.getDb();
const KEY = 'material_sale';
const INV_KEY = monuments.INV_KEY;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_QTY = 1_000_000;
const MAX_PRICE_CENTS = 10_000_000;     // 100 000 pièces par unité au plus (garde-fou de saisie)
const MAX_CAP_CENTS = 1_000_000_000;
const DEFAULT_PCT = 2;                  // barème provisoire : 2 % de la récompense de base du bloc
const MAX_PCT = 50;

class SaleError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS material_sale_settings (
      id              INTEGER PRIMARY KEY CHECK (id = 1),
      default_pct     REAL    NOT NULL DEFAULT ${DEFAULT_PCT},
      daily_cap_cents INTEGER,
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by      TEXT
    );
    CREATE TABLE IF NOT EXISTS material_sale_prices (
      item        TEXT    PRIMARY KEY,
      price_cents INTEGER,
      enabled     INTEGER NOT NULL DEFAULT 1,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by  TEXT
    );
    CREATE TABLE IF NOT EXISTS material_sales (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      scope        TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id      INTEGER NOT NULL,
      item         TEXT    NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      unit_cents   INTEGER NOT NULL CHECK (unit_cents >= 0),
      total_cents  INTEGER NOT NULL CHECK (total_cents >= 0),
      stock_after  INTEGER NOT NULL,
      coins_after_cents INTEGER,
      revision     INTEGER,
      request_id   TEXT    NOT NULL,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_material_sales_req ON material_sales (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_material_sales_user ON material_sales (scope, user_id, id);
    CREATE INDEX IF NOT EXISTS idx_material_sales_time ON material_sales (scope, created_at);
    CREATE TRIGGER IF NOT EXISTS trg_material_sales_no_update BEFORE UPDATE ON material_sales
      BEGIN SELECT RAISE(ABORT, 'material_sales est en ajout seul (#134)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_material_sales_real_no_delete BEFORE DELETE ON material_sales
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Ventes réelles en ajout seul (#134) : seul le bac à sable se réinitialise'); END;
    CREATE TABLE IF NOT EXISTS material_sale_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_material_sale_audit_no_update BEFORE UPDATE ON material_sale_audit
      BEGIN SELECT RAISE(ABORT, 'material_sale_audit est en ajout seul (#134)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_material_sale_audit_no_delete BEFORE DELETE ON material_sale_audit
      BEGIN SELECT RAISE(ABORT, 'material_sale_audit est en ajout seul (#134)'); END;
  `);
  conn().prepare('INSERT OR IGNORE INTO material_sale_settings (id) VALUES (1)').run();
  // Réinitialisation du bac à sable « material_sale » (#131) : ventes de TEST de ce compte (ou toutes, compte 0)
  previews.registerSandboxHook(KEY, {
    count: uid => (uid === previews.SHARED
      ? conn().prepare("SELECT COUNT(*) n FROM material_sales WHERE scope = 'sandbox'").get().n
      : conn().prepare("SELECT COUNT(*) n FROM material_sales WHERE scope = 'sandbox' AND user_id = ?").get(uid).n),
    reset: uid => (uid === previews.SHARED
      ? conn().prepare("DELETE FROM material_sales WHERE scope = 'sandbox'").run().changes
      : conn().prepare("DELETE FROM material_sales WHERE scope = 'sandbox' AND user_id = ?").run(uid).changes),
  });
}

function _audit(action, details, actor) {
  conn().prepare('INSERT INTO material_sale_audit (action, details, actor) VALUES (?, ?, ?)')
    .run(action, details == null ? null : JSON.stringify(details), actor ?? null);
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

/**
 * GO public du propriétaire du 16/12/2026 16:49 UTC (#134) : vente ouverte à tous les joueurs inscrits pendant la
 * bêta, prix provisoires très faibles. Appliquée UNE fois (admin_config_decisions) et seulement si le drapeau n'a
 * jamais été touché dans le panel : un choix du panel (OFF, privé…) l'emporte toujours.
 */
const OWNER_DECISIONS = [
  { id: 'issue134-public-material-sale-2026-12-16',
    note: 'GO du propriétaire du 16/12/2026 (#134) : revente volontaire des matériaux ouverte à tous en bêta, prix provisoires très faibles (2 % de la récompense de base)' },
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
          done = { [KEY]: 'public', pct: settings().defaultPct };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        _audit('owner_decision', { id: d.id, done }, `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_material_sale', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[vente] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[vente] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/**
 * GO du propriétaire du 19/12/2026 (#134, commentaire 7867563411) : « barème ancré recommandé validé intégralement
 * […] plafond quotidien de revente 50 000 pièces/joueur configurable panel, à activer avant hausse. Appliquer table
 * complète rapport, contrôler garde-fous avec prix ×10 actuels […] préserver stocks et historique. Pas de hausse
 * supplémentaire gemmes ni changement runes/bombes sans GO. »
 * Table = colonne « D ancré » de l'annexe du 18/12 (docs/claude-reports/2026-12-18_ticket-134-simulations-baremes.md),
 * en PIÈCES, revente / achat. Valeurs absolues : la formule n'est PAS recalculée sur les prix de runes ×10 du 18/12
 * (elle donnerait ×10, refusé : « pas de hausse supplémentaire »).
 */
const ANCHORED_2026_12_19 = Object.freeze({
  terre_meuble: [180, 450], argile: [200, 500], pierre: [400, 1000], charbon: [1240, 3100], gres: [520, 1300],
  minerai_fer: [1880, 4700], granite: [1000, 2500], rubis: [20400, 51000], minerai_or: [5600, 14000],
  emeraude: [24000, 60000], diamant: [24000, 60000], quartz: [2240, 5600], obsidienne: [1000, 2500],
  minerai_argent: [6000, 15000], saphir: [24000, 60000], minerai_platine: [6000, 15000], amethyste: [24000, 60000],
  fer_meteorique: [60000, 150000], cristal_ancien: [76000, 190000],
});
const PRICE_DECISIONS = [
  { id: 'issue134-anchored-prices-daily-cap-2026-12-19', capCents: 5_000_000, table: ANCHORED_2026_12_19,
    note: 'GO du propriétaire du 19/12/2026 (#134) : barème « ancré » (annexe du 18/12) + plafond quotidien de revente 50 000 pièces/joueur, activé avant la hausse' },
];

/** Prix courants des runes et des bombes (centimes), pour vérifier qu'aucun plancher anti-boucle ne les fait monter. */
function _runeBombPrices() {
  const out = {};
  try { for (const [id, r] of Object.entries(require('./runes').priceTable())) out[`rune:${id}`] = r.priceCents; } catch (_) { /* runes absentes */ }
  try { for (const b of require('./bombs').catalog()) out[`bomb:${b.item}`] = b.priceCents; } catch (_) { /* bombes absentes */ }
  return out;
}

/**
 * Applique UNE fois chaque barème décidé (admin_config_decisions), dans UNE transaction :
 *   1. plafond quotidien activé d'abord (seulement s'il n'y en a aucun : un plafond choisi dans le panel est gardé) ;
 *   2. prix de vente puis d'achat de chaque matériau SANS prix propre (un prix saisi dans le panel l'emporte) ;
 *   3. garde-fou : si un prix de rune ou de bombe change (plancher « revente × 10 + 1 » / « revente max + 1 »), tout
 *      est annulé et la décision est retentée au prochain démarrage (avertissement dans le journal).
 * Stocks, stock commun, ventes et achats passés ne sont jamais touchés.
 */
function applyPriceDecisions(list = PRICE_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const shop = require('./materialShop');
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const actor = `décision ${d.id}`;
        const guardBefore = _runeBombPrices();
        const before = { cap: settings().dailyCapCents };
        const done = { cap: null, prices: {}, kept: [] };
        if (before.cap == null) { updateSettings({ dailyCapCents: d.capCents }, { actor }); done.cap = d.capCents; }
        else done.cap = `inchangé (${before.cap})`;
        const rows = new Map(c.prepare('SELECT item, price_cents, buy_cents FROM material_sale_prices').all().map(x => [x.item, x]));
        const mats = monuments.materials();
        const sellIn = {}, buyIn = {};
        for (const [it, [sellCoins, buyCoins]] of Object.entries(d.table)) {
          if (!mats.has(it)) { done.kept.push(`${it} (absent du catalogue)`); continue; }
          const row = rows.get(it);
          if (row?.price_cents != null || row?.buy_cents != null) { done.kept.push(`${it} (prix du panel)`); continue; }
          sellIn[it] = { priceCents: sellCoins * 100 };
          buyIn[it] = { buyCents: buyCoins * 100 };
          done.prices[it] = [sellCoins, buyCoins];
        }
        if (Object.keys(sellIn).length) {
          updateSettings({ prices: sellIn }, { actor });
          shop.updateSettings({ buyPrices: buyIn }, { actor });
        }
        const guardAfter = _runeBombPrices();
        const moved = Object.keys(guardBefore).filter(k => guardAfter[k] !== guardBefore[k]);
        if (moved.length) throw new SaleError(409, `Barème refusé : il ferait monter ${moved.join(', ')} (plancher anti-boucle)`, 'floor_moved');
        _audit('owner_decision', { id: d.id, done, runesBombsUnchanged: Object.keys(guardBefore).length }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'material_sale_prices', JSON.stringify(before), JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[vente] Décision ${r.id} appliquée : plafond ${r.done.cap}, ${Object.keys(r.done.prices).length} prix, gardés : ${r.done.kept.join(', ') || 'aucun'}`); out.push(r); }
    } catch (err) {
      console.warn(`[vente] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

// ── Barème ───────────────────────────────────────────────────────────────────────

function settings() {
  const r = conn().prepare('SELECT * FROM material_sale_settings WHERE id = 1').get()
    ?? { default_pct: DEFAULT_PCT, daily_cap_cents: null, updated_at: null, updated_by: null };
  return { defaultPct: r.default_pct, dailyCapCents: r.daily_cap_cents ?? null, updatedAt: r.updated_at, updatedBy: r.updated_by };
}

/** Prix par défaut d'un matériau : pct % de sa récompense de base (catalogue), en centimes, au moins 1 centime. */
function defaultCents(reward, pct) {
  const r = Number(reward);
  if (!(r > 0) || !(pct > 0)) return 0;
  return Math.max(1, Math.round(r * pct));   // pièces × pct / 100 × 100 centimes
}

/** Barème complet : item → { unitCents, enabled, source: 'default'|'custom', baseReward, defaultCents }. */
function priceTable() {
  const s = settings();
  const rows = new Map(conn().prepare('SELECT item, price_cents, enabled FROM material_sale_prices').all().map(r => [r.item, r]));
  const out = {};
  for (const m of monuments.materials().values()) {
    const def = defaultCents(m.reward, s.defaultPct);
    const row = rows.get(m.id);
    const custom = row && row.price_cents != null;
    const unit = custom ? row.price_cents : def;
    out[m.id] = { item: m.id, unitCents: unit, enabled: (row ? row.enabled === 1 : true) && unit > 0, source: custom ? 'custom' : 'default',
      baseReward: m.reward ?? 0, defaultCents: def, rarity: m.rarity, category: m.category, minDepth: m.minDepth, name: m.names?.fr ?? m.id, icon: m.icon ?? null };
  }
  return out;
}

/** Prix payés au joueur dans cette portée, prime de rareté comprise (#288) : item → { unitCents, wanted }. Le bac à sable reste au barème. */
function offerTable(scope, table = priceTable()) {
  const shop = require('./materialShop'), balance = require('./materialBalance');
  if (scope !== 'real' || !balance.demand().pct || previews.settings(shop.KEY).mode !== 'public') return Object.fromEntries(Object.entries(table).map(([id, p]) => [id, { unitCents: p.unitCents, wanted: false }]));
  const runes = require('./runes'), bombs = require('./bombs');
  return balance.offers(table, shop.poolOf(scope), { buy: shop.buyTable(), runes: runes.priceTable(), bombs: bombs.catalog(), blocksPerRune: runes.settings().blocksPerRune, dailyCap: settings().dailyCapCents });
}

/** Matériaux à garder : le prochain niveau de chaque bâtiment et la prochaine extension (#288). null = village fermé ou illisible. */
function plannedNeeds(userId) {
  try {
    const v = require('./village').playerView(userId), out = {};
    for (const r of [...v.buildings.map(b => (b.work ? null : b.next?.recipe)), v.nextParcel?.recipe]) for (const [id, q] of Object.entries(r?.materials ?? {})) out[id] = (out[id] ?? 0) + q;
    return out;
  } catch (_) { return null; }
}

// ── Accès ────────────────────────────────────────────────────────────────────────

/**
 * Portée de la VENTE : exige l'inventaire ET le drapeau `material_sale`. Réelle seulement si les deux sont publics
 * pour ce compte ; sinon TEST, avec le stock de test de l'inventaire (s'il est en avant-première) ou celui de la
 * vente (inventaire réel, vente en avant-première : stock de test injecté par l'admin, jamais le réel).
 */
function access(userId) {
  const inv = previews.access(INV_KEY, userId);
  const sale = previews.access(KEY, userId);
  if (!inv.allowed || !sale.allowed) return null;
  const sandbox = inv.sandbox || sale.sandbox;
  return { scope: sandbox ? 'sandbox' : 'real', stockKey: sandbox ? (inv.sandbox ? INV_KEY : KEY) : INV_KEY };
}
function _must(userId) {
  const a = access(userId);
  if (!a) throw new SaleError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

const _sqlTime = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
const TZ = 'Europe/Brussels';

/** Décalage (ms) de l'heure de Bruxelles par rapport à UTC à l'instant `ms` (+1 h l'hiver, +2 h l'été). */
function _tzOffset(ms) {
  const p = {};
  for (const x of require('./dateFormat')('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
/** Minuit (heure de Bruxelles) du jour de `ms`, et minuit du lendemain, en ms UTC. Les changements d'heure ont lieu à 2-3 h. */
function capDay(nowMs = Date.now()) {
  const local = new Date(nowMs + _tzOffset(nowMs));
  const midnightUtc = d => { const t = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d); return t - _tzOffset(t - _tzOffset(t)); };
  return { startMs: midnightUtc(0), resetMs: midnightUtc(1) };
}

/** Pièces (centimes) déjà reçues par ventes de ce compte depuis minuit (heure de Bruxelles), tous appareils confondus. */
function _soldCentsToday(scope, userId, nowMs) {
  return conn().prepare('SELECT COALESCE(SUM(total_cents), 0) c FROM material_sales WHERE scope = ? AND user_id = ? AND created_at >= ?')
    .get(scope, userId, _sqlTime(capDay(nowMs).startMs)).c;
}

/** Vue joueur : barème des matériaux vendables, stock utilisable, plafond restant, mes dernières ventes. */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const a = _must(userId);
  const s = settings();
  const table = priceTable();
  const prices = {}, offer = offerTable(a.scope, table), wanted = [];
  for (const [id, p] of Object.entries(table)) if (p.enabled) { prices[id] = offer[id].unitCents; if (offer[id].wanted) wanted.push(id); }
  const stock = monuments.stockOf(a.scope, userId, a.stockKey);
  const sold = _soldCentsToday(a.scope, userId, nowMs);
  const capOn = s.dailyCapCents != null;
  const recent = conn().prepare('SELECT id, item, qty, unit_cents, total_cents, created_at FROM material_sales WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(a.scope, userId).map(r => ({ id: r.id, item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  return { scope: a.scope, sandbox: a.scope === 'sandbox', prices, stock, wanted, planned: a.scope === 'real' ? plannedNeeds(userId) : null,
    dailyCapCents: s.dailyCapCents, capLeftCents: capOn ? Math.max(0, s.dailyCapCents - sold) : null,
    capUsedCents: capOn ? sold : null, capResetAt: capOn ? new Date(capDay(nowMs).resetMs).toISOString() : null, recent };
}

/**
 * Vente volontaire de `qty` × `item` au prix unitaire `unitCents` vu par le joueur. Voir l'en-tête pour les règles.
 * `mayWrite` : contrôle de la main de jeu (#35), fourni par la route (vente réelle seulement).
 * @returns {{ duplicate, sale, stockLeft, totalCents, coinsCents?, revision?, sandbox }}
 */
function sell(userId, { item, qty, unitCents, requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  const { scope, stockKey } = _must(userId);
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new SaleError(400, 'Clé de requête invalide.', 'bad_request_id');
  const it = String(item ?? '');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_QTY) throw new SaleError(400, 'Quantité invalide.', 'bad_qty');
  const seen = Number(unitCents);
  if (!Number.isSafeInteger(seen) || seen < 0) throw new SaleError(400, 'Prix invalide.', 'bad_price');
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new SaleError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM material_sales WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it || dup.qty !== n) throw new SaleError(409, 'Clé de requête déjà utilisée pour une autre vente.', 'request_reused');
      const cur = scope === 'real' ? db.getUserSave(userId) : null;
      let coinsCents = null;
      if (cur) { try { coinsCents = Wallet.read(JSON.parse(cur.data)).cents; } catch (_) { coinsCents = null; } }
      return { duplicate: true, sandbox: scope === 'sandbox', sale: { id: dup.id, item: dup.item, qty: dup.qty, unitCents: dup.unit_cents, totalCents: dup.total_cents },
        totalCents: dup.total_cents, stockLeft: monuments.stockOf(scope, userId, stockKey)[it] ?? 0,
        ...(cur ? { coinsCents, revision: cur.version } : {}) };
    }
    const p = priceTable()[it];
    if (!p) throw new SaleError(400, 'Ce matériau ne se vend pas.', 'not_sellable');
    if (!p.enabled) throw new SaleError(409, 'La vente de ce matériau est suspendue.', 'item_disabled');
    const unit = offerTable(scope)[it].unitCents;
    if (unit !== seen) throw new SaleError(409, 'Le prix a changé : vérifie le nouveau prix avant de confirmer.', 'price_changed', { unitCents: unit });
    const have = monuments.stockOf(scope, userId, stockKey)[it] ?? 0;
    if (n > have) throw new SaleError(409, 'Stock insuffisant.', 'insufficient_stock', { stock: have });
    const total = unit * n;
    if (!Number.isSafeInteger(total)) throw new SaleError(400, 'Quantité invalide.', 'bad_qty');
    const cap = settings().dailyCapCents;
    if (cap != null) {
      const left = Math.max(0, cap - _soldCentsToday(scope, userId, nowMs));
      if (total > left) throw new SaleError(409, 'Plafond de ventes du jour atteint pour cette quantité.', 'daily_cap',
        { capLeftCents: left, capResetAt: new Date(capDay(nowMs).resetMs).toISOString() });
    }
    let save = null, data = null;
    if (scope === 'real') {
      save = db.getUserSave(userId);
      if (!save) throw new SaleError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
      try { data = JSON.parse(save.data); } catch (_) { data = null; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SaleError(500, 'Sauvegarde illisible.', 'bad_save');
    }
    const left = monuments.adjustStock(scope, userId, it, -n, { kind: 'sell', ref: req, key: stockKey });
    let coinsCents = null, revision = null;
    if (scope === 'real') {
      const w = Wallet.read(data);
      Wallet.write(data, w.cents + total, w.sub);   // portefeuille au centime (#113), aucun multiplicateur
      coinsCents = w.cents + total;
      revision = db.upsertUserSave(userId, JSON.stringify(data)).version;
    }
    const id = conn().prepare(`INSERT INTO material_sales (scope, user_id, item, qty, unit_cents, total_cents, stock_after, coins_after_cents, revision, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, it, n, unit, total, left, coinsCents, revision, req).lastInsertRowid;
    // Boutique communautaire (#134, 17/12) : la vente alimente le stock commun de sa portée, dans cette transaction
    require('./materialShop').creditFromSale(scope, Number(id), it, n, userId);
    if (scope === 'real') db.logUserEvent(userId, 'material_sale', { item: it, qty: n, unitCents: unit, totalCents: total, saleId: Number(id) });
    return { duplicate: false, sandbox: scope === 'sandbox', sale: { id: Number(id), item: it, qty: n, unitCents: unit, totalCents: total },
      totalCents: total, stockLeft: left, ...(scope === 'real' ? { coinsCents, revision } : {}) };
  });
}

// ── Administration ──────────────────────────────────────────────────────────────

/**
 * Réglages : `defaultPct` (0 < pct ≤ 50), `dailyCapCents` (null = aucun plafond), et par matériau
 * `prices: { item: { priceCents: entier|null (null = barème par défaut), enabled: bool } }`.
 */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = { settings: settings(), table: priceTable() };
  const mats = monuments.materials();
  return db.runTransaction(() => {
    const changes = {};
    if (input.defaultPct !== undefined) {
      const v = Number(input.defaultPct);
      if (!Number.isFinite(v) || v <= 0 || v > MAX_PCT) throw new SaleError(400, `Pourcentage par défaut : entre 0 (exclu) et ${MAX_PCT}.`, 'bad_pct');
      const r = Math.round(v * 100) / 100;
      if (r !== before.settings.defaultPct) { conn().prepare("UPDATE material_sale_settings SET default_pct = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(r, actor); changes.defaultPct = { from: before.settings.defaultPct, to: r }; }
    }
    if (input.dailyCapCents !== undefined) {
      const raw = input.dailyCapCents;
      const v = raw === null || raw === '' ? null : Number(raw);
      if (v !== null && (!Number.isSafeInteger(v) || v <= 0 || v > MAX_CAP_CENTS)) throw new SaleError(400, 'Plafond quotidien : vide (aucun) ou entier de centimes > 0.', 'bad_cap');
      if (v !== before.settings.dailyCapCents) { conn().prepare("UPDATE material_sale_settings SET daily_cap_cents = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(v, actor); changes.dailyCapCents = { from: before.settings.dailyCapCents, to: v }; }
    }
    if (input.prices !== undefined) {
      if (!input.prices || typeof input.prices !== 'object' || Array.isArray(input.prices)) throw new SaleError(400, 'Barème invalide.', 'bad_prices');
      for (const [it, cfg] of Object.entries(input.prices)) {
        if (!mats.has(it)) throw new SaleError(400, `« ${String(it).slice(0, 40)} » n'est pas un matériau vendable (coffres et blocs festifs exclus).`, 'bad_item');
        const c = cfg && typeof cfg === 'object' ? cfg : {};
        const old = conn().prepare('SELECT price_cents, enabled FROM material_sale_prices WHERE item = ?').get(it) ?? { price_cents: null, enabled: 1 };
        let price = old.price_cents, enabled = old.enabled;
        if (c.priceCents !== undefined) {
          price = c.priceCents === null || c.priceCents === '' ? null : Number(c.priceCents);
          if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE_CENTS)) throw new SaleError(400, `Prix de « ${it} » : vide (barème) ou entier de centimes entre 1 et ${MAX_PRICE_CENTS}.`, 'bad_price');
        }
        if (c.enabled !== undefined) enabled = c.enabled ? 1 : 0;
        if (price === old.price_cents && enabled === old.enabled) continue;
        conn().prepare(`INSERT INTO material_sale_prices (item, price_cents, enabled, updated_by) VALUES (?, ?, ?, ?)
          ON CONFLICT(item) DO UPDATE SET price_cents = excluded.price_cents, enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = datetime('now')`)
          .run(it, price, enabled, actor);
        (changes.prices ??= {})[it] = { from: { priceCents: old.price_cents, enabled: old.enabled === 1 }, to: { priceCents: price, enabled: enabled === 1 } };
      }
    }
    if (Object.keys(changes).length) _audit('update', changes, actor);
    return { changed: Object.keys(changes).length > 0, changes };
  });
}

/** Surveillance (ventes RÉELLES seulement) : volumes 24 h / 7 j / total, par matériau, plus gros vendeur sur 24 h. */
function telemetry({ nowMs = Date.now() } = {}) {
  const c = conn();
  const agg = since => c.prepare(`SELECT COUNT(DISTINCT user_id) players, COUNT(*) sales, COALESCE(SUM(qty), 0) units, COALESCE(SUM(total_cents), 0) cents
      FROM material_sales WHERE scope = 'real' AND created_at >= ?`).get(since);
  const d1 = _sqlTime(nowMs - 24 * 3600_000), d7 = _sqlTime(nowMs - 7 * 24 * 3600_000);
  const top24 = c.prepare(`SELECT user_id, SUM(total_cents) cents, SUM(qty) units FROM material_sales WHERE scope = 'real' AND created_at >= ?
      GROUP BY user_id ORDER BY cents DESC LIMIT 1`).get(d1);
  const byItem = c.prepare(`SELECT item, COUNT(*) sales, SUM(qty) units, SUM(total_cents) cents FROM material_sales WHERE scope = 'real'
      GROUP BY item ORDER BY cents DESC`).all();
  return { last24h: agg(d1), last7d: agg(d7), total: agg('0000'), byItem,
    top24h: top24 ? { userId: top24.user_id, username: db.getUserById(top24.user_id)?.username ?? `#${top24.user_id}`, cents: top24.cents, units: top24.units } : null };
}

function adminView({ nowMs = Date.now() } = {}) {
  const recent = conn().prepare(`SELECT id, scope, user_id, item, qty, unit_cents, total_cents, stock_after, created_at FROM material_sales
      ORDER BY id DESC LIMIT 40`).all().map(r => ({ id: r.id, scope: r.scope, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, item: r.item, qty: r.qty,
      unitCents: r.unit_cents, totalCents: r.total_cents, stockAfter: r.stock_after, at: r.created_at }));
  const audit = conn().prepare('SELECT * FROM material_sale_audit ORDER BY id DESC LIMIT 40').all()
    .map(r => ({ id: r.id, createdAt: r.created_at, action: r.action, actor: r.actor, details: (() => { try { return JSON.parse(r.details); } catch (_) { return null; } })() }));
  return { feature: previews.settings(KEY).mode, inventory: previews.settings(INV_KEY).mode, settings: settings(),
    prices: Object.values(priceTable()), telemetry: telemetry({ nowMs }), recent, audit };
}

module.exports = {
  KEY, DEFAULT_PCT, SaleError, OWNER_DECISIONS, PRICE_DECISIONS, ANCHORED_2026_12_19, init, applyOwnerDecisions, applyPriceDecisions, capDay, settings, defaultCents, priceTable, offerTable, plannedNeeds, access, playerView, sell,
  updateSettings, telemetry, adminView,
};
