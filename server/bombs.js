'use strict';
/**
 * bombs.js — Bombes spécialisées achetables en pièces (#146, GO du propriétaire du 17/12/2026 : « priorité forte avec
 * #134/#144 pour débloquer la progression et absorber les pièces »).
 *
 * Audit de l'existant : AUCUNE bombe n'existait dans le jeu (ni objet, ni recharge gratuite, ni moteur de destruction :
 * voir aussi server/pickaxeCharges.js). Rien n'est donc supprimé ni remplacé ; l'annonce Bientôt « Tes bombes actuelles
 * restent comme elles sont » ne visait aucun objet réel.
 *
 * Une bombe est un CONSOMMABLE acheté en pièces (au centime, #113), rangé dans un stock personnel, utilisé
 * volontairement (CONFIRMATION) sur le bloc affiché. Règles (vérifiées par test/bombs-146.test.js) :
 *   - Compatibilité EXPLICITE par matériau réel du catalogue (réglable dans le panel) : une bombe refuse un bloc qui
 *     n'est pas dans sa liste (« la bombe de roche ne détruit pas une émeraude »), SANS débit. Jamais : coffres, blocs
 *     festifs (#103), objets d'événement (#56), œufs (#135) — ce ne sont pas des matériaux —, ni pendant une manche de
 *     duel PvP (#126), ni pendant une vérification ou une suspension anti-bot (#25/#91).
 *   - Bloc transformé par une rune (#144) : la bombe doit détruire AUSSI son matériau d'origine (#134, GO du 26/12/2026).
 *   - Effet : le bloc affiché est détruit d'un coup, quels que soient ses PV restants. Crédit normal UNIQUE : le
 *     matériau du bloc (inventaire #132 via les blocs validés), un mètre de profondeur. PAS de pièces, de gemme, de
 *     trouvaille, de coffre ni de mission pour ce bloc (aucune pièce créée ⇒ aucun arbitrage achat/gain), PAS de charge
 *     de pioche (#71), et le bloc n'est JAMAIS compté comme manuel (classement #73/#118 préservé).
 *   - Serveur autoritaire : la bombe vise le bloc de la DERNIÈRE sauvegarde reçue (le client l'envoie juste avant) ;
 *     numéro et profondeur doivent correspondre. Un bloc ne peut être bombardé qu'une fois (index unique réel).
 *     Débit atomique + journal dans la même transaction, clé de requête idempotente, main de jeu (#35, multisession).
 *   - Anti-bot : chaque bombe réelle enregistrée crédite UNE fois, à la sauvegarde qui dépasse sa profondeur, le mètre
 *     (seaux #9) et les PV du bloc (budget de dégâts #25 et PV réels #77) — un bloc payé n'est jamais freiné, et rien
 *     d'autre n'est crédité (depthCredit, appelé par seasons.validateDepth).
 *   - Pas de revente ni d'échange de bombes. Journaux en ajout seul.
 *   - Prix (barème provisoire bêta, panel 🛒 Matériaux, runes & bombes → 💣 Bombes) : fixes, croissants avec la puissance ; toujours
 *     supérieurs à la revente (#134) du matériau le plus cher compatible.
 *   - Portées (drapeau `bombs` de #131) : OFF → 404 ; privé/pilote → bombes de TEST (achat sans pièce, utilisation
 *     simulée : le bloc n'est PAS détruit, rien du réel ne bouge) ; public → réel.
 */

const db       = require('./db');
const previews = require('./previews');
const monuments = require('./monuments');
const Wallet   = require('./wallet');

const conn = () => db.getDb();
const KEY = 'bombs';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;
const MAX_QTY = 100;                       // bombes par achat
const MAX_PRICE_CENTS = 10_000_000_000;    // 100 M pièces

const TERRE   = ['terre_meuble', 'argile'];
const ROCHE   = [...TERRE, 'pierre', 'gres', 'granite', 'obsidienne'];
const MINERAI = [...ROCHE, 'charbon', 'minerai_fer', 'minerai_or', 'quartz', 'minerai_argent', 'minerai_platine'];
const GEMMES  = [...MINERAI, 'rubis', 'emeraude', 'diamant', 'saphir', 'amethyste'];
/**
 * Barème provisoire bêta (noms et prix non définitifs, réversibles dans le panel). Prix ×10 le 18/12/2026 (GO du
 * propriétaire, #146) : 500/2 500/15 000/60 000 → 5 000/25 000/150 000/600 000 ; un prix personnalisé du panel est
 * multiplié une seule fois par la décision issue146-bomb-prices-x10-2026-12-18. Une bombe plus puissante détruit
 * aussi les blocs des bombes plus faibles. fer_meteorique et cristal_ancien (spéciaux non validés) : dans aucune liste
 * par défaut, ajoutables dans le panel.
 */
const BOMBS = [
  { id: 'petard_terre', icon: '🧨', order: 1, priceCoins: 5_000, compat: TERRE,
    names: { fr: 'Pétard de terrassier', en: 'Digger\'s firecracker', nl: 'Graversrotje', es: 'Petardo de excavador' } },
  { id: 'bombe_roche', icon: '💣', order: 2, priceCoins: 25_000, compat: ROCHE,
    names: { fr: 'Bombe de roche', en: 'Rock bomb', nl: 'Rotsbom', es: 'Bomba de roca' } },
  { id: 'charge_minerai', icon: '💥', order: 3, priceCoins: 150_000, compat: MINERAI,
    names: { fr: 'Charge à minerai', en: 'Ore charge', nl: 'Ertslading', es: 'Carga de mineral' } },
  { id: 'charge_gemmes', icon: '🎇', order: 4, priceCoins: 600_000, compat: GEMMES,
    names: { fr: 'Charge à gemmes', en: 'Gem charge', nl: 'Edelsteenlading', es: 'Carga de gemas' } },
];
const BOMB_BY_ID = new Map(BOMBS.map(b => [b.id, b]));

const _sqlTime = ms => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

class BombError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS bomb_settings (
      item        TEXT    PRIMARY KEY,
      price_cents INTEGER,
      enabled     INTEGER NOT NULL DEFAULT 1,
      compat      TEXT,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by  TEXT
    );
    CREATE TABLE IF NOT EXISTS bomb_stock (
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, item)
    );
    CREATE TABLE IF NOT EXISTS bomb_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('buy', 'use', 'admin')),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bomb_ledger_ref ON bomb_ledger (scope, user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_bomb_ledger_no_update BEFORE UPDATE ON bomb_ledger
      BEGIN SELECT RAISE(ABORT, 'bomb_ledger est en ajout seul (#146)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_bomb_ledger_real_no_delete BEFORE DELETE ON bomb_ledger WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel des bombes en ajout seul (#146)'); END;
    CREATE TABLE IF NOT EXISTS bomb_buys (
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
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bomb_buys_req ON bomb_buys (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_bomb_buys_time ON bomb_buys (scope, created_at);
    CREATE TRIGGER IF NOT EXISTS trg_bomb_buys_no_update BEFORE UPDATE ON bomb_buys
      BEGIN SELECT RAISE(ABORT, 'bomb_buys est en ajout seul (#146)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_bomb_buys_real_no_delete BEFORE DELETE ON bomb_buys WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Achats réels de bombes en ajout seul (#146)'); END;
    -- Utilisations : un bloc (graine + n°) bombardé au plus une fois en réel. applied_ms : crédit anti-bot (mètre + PV)
    -- versé une seule fois par seasons.validateDepth ; seule cette colonne peut changer, une seule fois.
    CREATE TABLE IF NOT EXISTS bomb_uses (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      scope       TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id     INTEGER NOT NULL,
      item        TEXT    NOT NULL,
      block_id    TEXT    NOT NULL,
      seed        INTEGER NOT NULL,
      seq         INTEGER NOT NULL,
      depth       INTEGER NOT NULL,
      hp_left     REAL,
      max_hp      REAL,
      min_hp      REAL    NOT NULL DEFAULT 0,
      exact_hp    REAL,
      season_id   INTEGER,
      stock_after INTEGER NOT NULL,
      request_id  TEXT    NOT NULL,
      applied_ms  INTEGER,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bomb_uses_req ON bomb_uses (scope, user_id, request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bomb_uses_block ON bomb_uses (user_id, seed, seq) WHERE scope = 'real';
    CREATE INDEX IF NOT EXISTS idx_bomb_uses_pending ON bomb_uses (user_id, season_id) WHERE scope = 'real' AND applied_ms IS NULL;
    CREATE TRIGGER IF NOT EXISTS trg_bomb_uses_only_applied BEFORE UPDATE ON bomb_uses
      WHEN old.applied_ms IS NOT NULL OR new.applied_ms IS NULL OR new.scope IS NOT old.scope OR new.user_id IS NOT old.user_id
        OR new.item IS NOT old.item OR new.block_id IS NOT old.block_id OR new.seed IS NOT old.seed OR new.seq IS NOT old.seq
        OR new.depth IS NOT old.depth OR new.min_hp IS NOT old.min_hp OR new.exact_hp IS NOT old.exact_hp
        OR new.season_id IS NOT old.season_id OR new.request_id IS NOT old.request_id
      BEGIN SELECT RAISE(ABORT, 'bomb_uses est en ajout seul (#146)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_bomb_uses_real_no_delete BEFORE DELETE ON bomb_uses WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Utilisations réelles de bombes en ajout seul (#146)'); END;
    CREATE TABLE IF NOT EXISTS bomb_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_bomb_audit_no_update BEFORE UPDATE ON bomb_audit
      BEGIN SELECT RAISE(ABORT, 'bomb_audit est en ajout seul (#146)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_bomb_audit_no_delete BEFORE DELETE ON bomb_audit
      BEGIN SELECT RAISE(ABORT, 'bomb_audit est en ajout seul (#146)'); END;
    -- Préférence par compte (retour de recette du 17/12) : confirmation avant chaque explosion (1, défaut) ou non (0).
    CREATE TABLE IF NOT EXISTS bomb_prefs (
      user_id    INTEGER PRIMARY KEY,
      confirm    INTEGER NOT NULL DEFAULT 1 CHECK (confirm IN (0, 1)),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);
  previews.registerSandboxHook(KEY, {
    count: uid => (uid === previews.SHARED
      ? conn().prepare("SELECT COUNT(*) n FROM bomb_ledger WHERE scope = 'sandbox'").get().n
      : conn().prepare("SELECT COUNT(*) n FROM bomb_ledger WHERE scope = 'sandbox' AND user_id = ?").get(uid).n),
    reset: uid => {
      const where = uid === previews.SHARED ? "scope = 'sandbox'" : "scope = 'sandbox' AND user_id = ?";
      const args = uid === previews.SHARED ? [] : [uid];
      let n = 0;
      for (const t of ['bomb_buys', 'bomb_ledger', 'bomb_uses', 'bomb_stock']) n += conn().prepare(`DELETE FROM ${t} WHERE ${where}`).run(...args).changes;
      return n;
    },
  });
}

// ── Barème et compatibilité ─────────────────────────────────────────────────────

/** Revente (#134) la plus chère parmi les matériaux `ids` (centimes) : le prix d'une bombe la dépasse toujours. */
function _maxSell(ids) {
  let sell = {};
  try { sell = require('./materialSale').priceTable(); } catch (_) { sell = {}; }
  let m = 0;
  for (const id of ids) m = Math.max(m, Number(sell[id]?.unitCents) || 0);
  return m;
}

/** Barème : liste triée { item, icon, names, priceCents, enabled, compat[], source, compatSource, defaultCents, floorCents }. */
function catalog() {
  const mats = monuments.materials();
  const rows = new Map(conn().prepare('SELECT * FROM bomb_settings').all().map(r => [r.item, r]));
  return BOMBS.map(b => {
    const row = rows.get(b.id);
    const customCompat = row && row.compat != null ? _json(row.compat, null) : null;
    const compat = (Array.isArray(customCompat) ? customCompat : b.compat).filter(id => mats.has(id));
    const floor = _maxSell(compat) + 1;
    const def = b.priceCoins * 100;
    const custom = row && row.price_cents != null;
    return { item: b.id, icon: b.icon, order: b.order, names: b.names, compat,
      priceCents: Math.max(floor, custom ? row.price_cents : def), enabled: row ? row.enabled === 1 : true,
      source: custom ? 'custom' : 'default', compatSource: Array.isArray(customCompat) ? 'custom' : 'default',
      defaultCents: def, floorCents: floor, defaultCompat: b.compat.filter(id => mats.has(id)) };
  });
}
const _bomb = id => catalog().find(b => b.item === id) ?? null;

// ── Accès ────────────────────────────────────────────────────────────────────────

/** Drapeau `bombs` (#131). Réel seulement en public ; privé/pilote → TEST. null = fermé. */
function access(userId) {
  const a = previews.access(KEY, userId);
  if (!a.allowed) return null;
  return { scope: a.sandbox ? 'sandbox' : 'real' };
}
function _must(userId) {
  const a = access(userId);
  if (!a) throw new BombError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

function stockOf(scope, userId) {
  const out = {};
  for (const r of conn().prepare('SELECT item, qty FROM bomb_stock WHERE scope = ? AND user_id = ? AND qty > 0').all(scope, userId)) out[r.item] = r.qty;
  return out;
}

function _adjust(scope, userId, item, delta, { kind, ref }) {
  const cur = conn().prepare('SELECT qty FROM bomb_stock WHERE scope = ? AND user_id = ? AND item = ?').get(scope, userId, item)?.qty ?? 0;
  const qty = cur + delta;
  if (qty < 0) throw new BombError(409, 'Tu n\'as pas cette bombe.', 'no_bomb');
  conn().prepare(`INSERT INTO bomb_stock (scope, user_id, item, qty) VALUES (?, ?, ?, ?)
    ON CONFLICT(scope, user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(scope, userId, item, qty);
  conn().prepare('INSERT INTO bomb_ledger (scope, user_id, item, delta, qty_after, kind, ref) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(scope, userId, item, delta, qty, kind, ref);
  return qty;
}

/** Bombe gagnée dans un coffre (#147) : stock réel + journal (kind « admin » = hors achat), dans la transaction de l'appelant. */
function grantFromChest(userId, item, qty, ref) {
  if (!BOMB_BY_ID.has(item)) throw new BombError(400, 'Bombe inconnue.', 'not_bomb');
  return _adjust('real', userId, item, qty, { kind: 'admin', ref });
}

function _saveData(userId) {
  const s = db.getUserSave(userId);
  if (!s) return null;
  let data = null;
  try { data = JSON.parse(s.data); } catch (_) { data = null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { row: s, data: null };
  return { row: s, data };
}

function _coinsOf(userId) {
  const s = _saveData(userId);
  if (!s || !s.data) return null;
  try { return Wallet.read(s.data).cents; } catch (_) { return null; }
}

/** Bloc courant de la sauvegarde → { id, seed, seq, depth, hp, maxHp } ou null (absent ou déjà détruit). */
function _currentBlock(data) {
  const b = data?.block;
  const seed = data?.blockSeed;
  if (!b || typeof b !== 'object' || !Number.isSafeInteger(seed) || seed <= 0) return null;
  if (!Number.isSafeInteger(b.seq) || b.seq <= 0 || !Number.isSafeInteger(b.depth) || b.depth < 1) return null;
  if (!(Number(b.hp) > 0)) return null;
  const id = String(b.name ?? '').replace(/^block\./, '');
  if (!ID_RE.test(id)) return null;
  // Bloc transformé par une rune (#144) : matériau d'origine. Marque incomplète ou illisible → origine inconnue (null)
  const runed = b.runeId != null || b.nature != null;
  const nature = Number.isSafeInteger(b.runeId) && b.runeId > 0 && typeof b.nature === 'string' ? b.nature.replace(/^block\./, '') : '';
  return { id, seed, seq: b.seq, depth: b.depth, hp: Number(b.hp), maxHp: Number(b.maxHp) || null,
    natureId: !runed ? id : (ID_RE.test(nature) ? nature : null), natural: !runed && !b.festiveId };
}

/**
 * La bombe détruit-elle ce bloc ? Matériau AFFICHÉ et matériau d'ORIGINE tous deux dans sa liste (#134, GO du 26/12) :
 * une rune ne rend jamais un bloc accessible à une bombe moins puissante. Origine inconnue → refus.
 */
const canDestroy = (b, cur) => b.compat.includes(cur.id) && b.compat.includes(cur.natureId);

/** Bombe réelle déjà payée pour le bloc courant de la sauvegarde, mais pas encore appliquée par le client (reprise). */
function _pendingUse(userId, data) {
  const cur = _currentBlock(data);
  if (!cur) return null;
  const r = conn().prepare("SELECT id, item, block_id, seq, depth FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?")
    .get(userId, cur.seed, cur.seq);
  return r && r.depth === cur.depth ? { id: r.id, item: r.item, blockId: r.block_id, seq: r.seq, depth: r.depth } : null;
}

/** Préférence du compte : { confirm } (true par défaut : confirmation avant chaque explosion). */
function prefsOf(userId) {
  const r = conn().prepare('SELECT confirm FROM bomb_prefs WHERE user_id = ?').get(userId);
  return { confirm: r ? r.confirm === 1 : true };
}

/**
 * « Ne plus me demander de confirmer » (case de la confirmation) ou réactivation (Paramètres). Préférence du COMPTE
 * (tous ses appareils), sans effet sur le stock ni les pièces.
 */
function setPrefs(userId, { confirm } = {}) {
  _must(userId);
  if (typeof confirm !== 'boolean') throw new BombError(400, 'Préférence invalide.', 'bad_prefs');
  conn().prepare(`INSERT INTO bomb_prefs (user_id, confirm) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET confirm = excluded.confirm, updated_at = datetime('now')`).run(userId, confirm ? 1 : 0);
  return prefsOf(userId);
}

/** Vue joueur : barème, mes bombes, utilisation en attente de reprise, mes derniers achats, préférence de confirmation. */
function playerView(userId) {
  const a = _must(userId);
  const mine = stockOf(a.scope, userId);
  const items = catalog().filter(b => b.enabled || (mine[b.item] ?? 0) > 0)
    .map(b => ({ item: b.item, icon: b.icon, names: b.names, priceCents: b.priceCents, enabled: b.enabled, compat: b.compat, owned: mine[b.item] ?? 0 }));
  const recent = conn().prepare('SELECT id, item, qty, unit_cents, total_cents, created_at FROM bomb_buys WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(a.scope, userId).map(r => ({ id: r.id, item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  const s = a.scope === 'real' ? _saveData(userId) : null;
  return { scope: a.scope, sandbox: a.scope === 'sandbox', items, recent, prefs: prefsOf(userId), legendary: legendaryIds(),
    pending: s && s.data ? _pendingUse(userId, s.data) : null,
    coinsCents: s && s.data ? (() => { try { return Wallet.read(s.data).cents; } catch (_) { return null; } })() : null };
}

function _req(requestId) {
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new BombError(400, 'Clé de requête invalide.', 'bad_request_id');
  return req;
}

// ── Achat ────────────────────────────────────────────────────────────────────────

/** Achat de `qty` bombes `item` au prix unitaire vu `unitCents`. Atomique, idempotent, main de jeu (#35). */
function buy(userId, { item, qty, unitCents, requestId } = {}, { mayWrite = () => true } = {}) {
  const { scope } = _must(userId);
  const req = _req(requestId);
  const it = String(item ?? '');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_QTY) throw new BombError(400, 'Quantité invalide.', 'bad_qty');
  const seen = Number(unitCents);
  if (!Number.isSafeInteger(seen) || seen <= 0) throw new BombError(400, 'Prix invalide.', 'bad_price');
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new BombError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM bomb_buys WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it || dup.qty !== n) throw new BombError(409, 'Clé de requête déjà utilisée pour un autre achat.', 'request_reused');
      const cur = scope === 'real' ? db.getUserSave(userId) : null;
      return { duplicate: true, sandbox: scope === 'sandbox', buy: { id: dup.id, item: dup.item, qty: dup.qty, unitCents: dup.unit_cents, totalCents: dup.total_cents },
        totalCents: dup.total_cents, owned: stockOf(scope, userId)[it] ?? 0, ...(cur ? { coinsCents: _coinsOf(userId), revision: cur.version } : {}) };
    }
    const b = _bomb(it);
    if (!b) throw new BombError(400, 'Bombe inconnue.', 'not_bomb');
    if (!b.enabled) throw new BombError(409, 'Cette bombe est suspendue.', 'item_disabled');
    if (b.priceCents !== seen) throw new BombError(409, 'Le prix a changé : vérifie le nouveau prix avant de confirmer.', 'price_changed', { unitCents: b.priceCents });
    const total = b.priceCents * n;
    if (!Number.isSafeInteger(total)) throw new BombError(400, 'Quantité invalide.', 'bad_qty');
    let s = null, w = null;
    if (scope === 'real') {
      s = _saveData(userId);
      if (!s) throw new BombError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
      if (!s.data) throw new BombError(500, 'Sauvegarde illisible.', 'bad_save');
      w = Wallet.read(s.data);
      if (w.cents < total) throw new BombError(409, 'Pièces insuffisantes.', 'insufficient_coins', { coinsCents: w.cents });
    }
    const owned = _adjust(scope, userId, it, n, { kind: 'buy', ref: `buy:${req}` });
    let coinsCents = null, revision = null;
    if (scope === 'real') {
      Wallet.write(s.data, w.cents - total, w.sub);   // portefeuille au centime (#113)
      coinsCents = w.cents - total;
      revision = db.upsertUserSave(userId, JSON.stringify(s.data)).version;
    }
    const id = Number(conn().prepare(`INSERT INTO bomb_buys (scope, user_id, item, qty, unit_cents, total_cents, stock_after, coins_after_cents, revision, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, it, n, b.priceCents, total, owned, coinsCents, revision, req).lastInsertRowid);
    if (scope === 'real') db.logUserEvent(userId, 'bomb_buy', { item: it, qty: n, unitCents: b.priceCents, totalCents: total, buyId: id, owned, coinsCents });
    return { duplicate: false, sandbox: scope === 'sandbox', buy: { id, item: it, qty: n, unitCents: b.priceCents, totalCents: total },
      totalCents: total, owned, ...(scope === 'real' ? { coinsCents, revision } : {}) };
  });
}

// ── Avertissement « bloc légendaire » (#179, GO du propriétaire du 25/12/2026) ───────────────────────
//
// Une bombe ne donne JAMAIS d'œuf fossile (décision ferme #153/#177, inchangée). Pour qu'un joueur ne détruise pas par
// mégarde un bloc légendaire qui, miné à la main, aurait pu en donner un : à la fin du maintien de 2 s, le serveur REFUSE
// la première demande sur un bloc légendaire (aucun débit, bloc intact) et remet un jeton de confirmation à usage unique,
// lié au compte, à l'onglet de jeu (controllerId), au bloc précis (graine, n°, profondeur, matériau) et à la bombe, valable
// LEGENDARY_ACK_TTL_MS. Seule une seconde demande portant ce jeton, après le choix « Utiliser la bombe » dans la fenêtre,
// débite et détruit. Toujours exigé : la préférence « ne plus confirmer » (bomb_prefs) ne le désactive pas, et rien n'est
// mémorisé. Jetons en mémoire : un redémarrage du serveur les annule (erreur claire, le joueur recommence le maintien).
const LEGENDARY_ACK_TTL_MS = 60_000;
const ACK_RE = /^[a-f0-9]{32}$/;
const _acks = new Map();   // jeton → { userId, controllerId, seed, seq, depth, blockId, item, expMs }

/** Matériaux protégés : rareté « legendaire » du catalogue publié + matériaux ciblés par l'œuf fossile (diamant…). */
function legendaryIds() {
  const set = new Set();
  for (const m of monuments.materials().values()) if (m.rarity === 'legendaire') set.add(m.id);
  try { for (const id of require('./creatures').dropMaterials() ?? []) set.add(id); } catch (_) { /* créatures absentes (tests) */ }
  return [...set].sort();
}
function _isLegendary(cur) {
  const ids = legendaryIds();
  return ids.includes(cur.id) || ids.includes(cur.natureId);
}
function _purgeAcks(nowMs) { for (const [k, a] of _acks) if (a.expMs <= nowMs) _acks.delete(k); }
function _issueAck(userId, controllerId, cur, item, nowMs) {
  _purgeAcks(nowMs);
  for (const [k, a] of _acks) if (a.userId === userId) _acks.delete(k);   // un seul jeton en attente par compte
  const token = require('crypto').randomBytes(16).toString('hex');
  _acks.set(token, { userId, controllerId, seed: cur.seed, seq: cur.seq, depth: cur.depth, blockId: cur.id, item, expMs: nowMs + LEGENDARY_ACK_TTL_MS });
  return token;
}
/** Jeton présenté → vérifié (sans le consommer) ; lève legendary_ack_expired / legendary_ack_invalid. */
function _checkAck(token, userId, controllerId, cur, item, nowMs) {
  const a = ACK_RE.test(token) ? _acks.get(token) : null;
  if (!a || a.userId !== userId) throw new BombError(409, 'Confirmation expirée : le bloc est intact et rien n\'a été débité.', 'legendary_ack_expired');
  if (a.expMs <= nowMs) { _acks.delete(token); throw new BombError(409, 'Confirmation expirée : le bloc est intact et rien n\'a été débité.', 'legendary_ack_expired'); }
  if (a.controllerId !== controllerId || a.seed !== cur.seed || a.seq !== cur.seq || a.depth !== cur.depth || a.blockId !== cur.id || a.item !== item) {
    _acks.delete(token);
    throw new BombError(409, 'Cette confirmation ne vaut pas pour ce bloc ou cette bombe.', 'legendary_ack_invalid');
  }
}

// ── Utilisation ──────────────────────────────────────────────────────────────────

/** PV comptés par les budgets anti-bot pour ce bloc : minimum #25 et borne exacte #77 (si calculable). */
function _budgetHp(seed, seq, depth) {
  const antibot = require('./antibot');
  const min = antibot.minBlockHp(depth);
  let exact = null;
  try {
    const blockHp = require('./blockHp');
    if (blockHp.ensureReady()) exact = blockHp.creditHp(seed, seq, depth, antibot.MAX_HP_REDUCTION, require('./miningRules').active());
  } catch (_) { exact = null; }
  return { min, exact: Number.isFinite(exact) ? exact : null };
}

/**
 * Utilise une bombe `item` sur le bloc courant de la dernière sauvegarde reçue (n° `seq`, profondeur `depth` déclarés
 * par le client pour vérifier qu'il vise le même bloc). Refus sans débit : bloc incompatible, coffre, bloc festif,
 * bloc déjà détruit ou différent, duel PvP en cours, vérification anti-bot. Réel : 1 bombe débitée + utilisation
 * enregistrée (le client détruit alors le bloc). TEST : 1 bombe de TEST débitée, aucun bloc détruit.
 */
function use(userId, { item, requestId, seq, depth, legendaryAck, controllerId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  const { scope } = _must(userId);
  const req = _req(requestId);
  const it = String(item ?? '');
  const wantSeq = Number(seq), wantDepth = Number(depth);
  if (!Number.isSafeInteger(wantSeq) || wantSeq <= 0 || !Number.isSafeInteger(wantDepth) || wantDepth < 1) throw new BombError(400, 'Bloc invalide.', 'bad_block');
  return db.runTransaction(() => {
    if (scope === 'real' && !mayWrite()) throw new BombError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM bomb_uses WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.item !== it || dup.seq !== wantSeq) throw new BombError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, sandbox: scope === 'sandbox', use: _useRow(dup), owned: stockOf(scope, userId)[it] ?? 0 };
    }
    const b = _bomb(it);
    if (!b) throw new BombError(400, 'Bombe inconnue.', 'not_bomb');
    if ((stockOf(scope, userId)[it] ?? 0) <= 0) throw new BombError(409, 'Tu n\'as pas cette bombe.', 'no_bomb');
    const pvp = require('./pvpDuels');
    let hold = null;
    try { hold = pvp.antibotHold(userId, nowMs); } catch (_) { hold = null; }
    if (hold) throw new BombError(409, 'Vérification anti-bot en cours : les bombes attendent.', 'antibot_hold');
    let duel = null;
    try { duel = pvp.roundInPlay(userId, nowMs); } catch (_) { duel = null; }
    if (duel) throw new BombError(409, 'Duel en cours : les bombes ne servent pas en duel.', 'pvp_busy');
    const s = _saveData(userId);
    if (!s || !s.data) throw new BombError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
    const cur = _currentBlock(s.data);
    if (!cur || cur.seq !== wantSeq || cur.depth !== wantDepth) {
      throw new BombError(409, 'Le bloc a changé : réessaie sur le bloc affiché.', 'block_mismatch');
    }
    const mats = monuments.materials();
    if (!mats.has(cur.id)) throw new BombError(409, 'Les bombes ne servent pas sur ce bloc (coffre, bloc festif ou objet spécial).', 'not_material', { blockId: cur.id });
    if (!b.compat.includes(cur.id)) throw new BombError(409, 'Cette bombe ne peut pas détruire ce bloc.', 'incompatible', { blockId: cur.id, compat: b.compat });
    if (!canDestroy(b, cur)) throw new BombError(409, 'Cette bombe ne détruit pas le matériau d\'origine de ce bloc transformé.', 'incompatible_origin', { blockId: cur.id, originId: cur.natureId, compat: b.compat });
    if (scope === 'real' && conn().prepare("SELECT 1 FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?").get(userId, cur.seed, cur.seq)) {
      throw new BombError(409, 'Une bombe a déjà détruit ce bloc.', 'already_bombed');
    }
    // #179 : bloc légendaire → confirmation explicite obligatoire (jeton à usage unique), AVANT tout débit
    const ack = legendaryAck == null || legendaryAck === '' ? null : String(legendaryAck);
    const ctl = controllerId == null ? '' : String(controllerId);
    if (_isLegendary(cur)) {
      if (!ack) {
        let egg = null;
        try { egg = require('./creatures').eggHintForBlock(userId, { blockId: cur.natureId, depth: cur.depth, natural: cur.natural && cur.natureId === cur.id, nowMs }); }
        catch (_) { egg = null; }
        const token = _issueAck(userId, ctl, cur, it, nowMs);
        throw new BombError(409, 'Bloc légendaire : confirme avant d\'utiliser la bombe (elle t\'empêche de trouver un œuf).', 'legendary_confirm',
          { ackToken: token, ttlMs: LEGENDARY_ACK_TTL_MS, blockId: cur.id, seq: cur.seq, depth: cur.depth, item: it, egg });
      }
      _checkAck(ack, userId, ctl, cur, it, nowMs);
    }
    const owned = _adjust(scope, userId, it, -1, { kind: 'use', ref: `use:${req}` });
    if (ack) _acks.delete(ack);   // usage unique (consommé avec le débit)
    const hp = _budgetHp(cur.seed, cur.seq, cur.depth);
    const season = db.getActiveSeason();
    const id = Number(conn().prepare(`INSERT INTO bomb_uses (scope, user_id, item, block_id, seed, seq, depth, hp_left, max_hp, min_hp, exact_hp, season_id, stock_after, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(scope, userId, it, cur.id, cur.seed, cur.seq, cur.depth, cur.hp, cur.maxHp, hp.min, hp.exact, season?.id ?? null, owned, req).lastInsertRowid);
    if (scope === 'real') db.logUserEvent(userId, 'bomb_use', { item: it, useId: id, blockId: cur.id, seq: cur.seq, depth: cur.depth, hpLeft: cur.hp, owned,
      ...(ack ? { legendaryConfirmed: true } : {}) });
    const row = conn().prepare('SELECT * FROM bomb_uses WHERE id = ?').get(id);
    return { duplicate: false, sandbox: scope === 'sandbox', use: _useRow(row), owned };
  });
}
const _useRow = r => ({ id: r.id, item: r.item, blockId: r.block_id, seq: r.seq, depth: r.depth, at: r.created_at });

// ── Crédit anti-bot (appelé par seasons.validateDepth) ──────────────────────────

/**
 * Bombes réelles de la saison dont la profondeur est dépassée par la sauvegarde (`claimedDepth`) et pas encore
 * créditées : marquées créditées (une seule fois) ; renvoie { meters, minHp, exactHp } à ajouter aux seaux #9 et aux
 * budgets #25/#77. Une bombe ne crédite que SON bloc : rien d'autre n'est accordé.
 */
function depthCredit(userId, seasonId, claimedDepth, nowMs = Date.now()) {
  const none = { meters: 0, minHp: 0, exactHp: 0 };
  if (!Number.isSafeInteger(seasonId) || !Number.isSafeInteger(claimedDepth)) return none;
  let rows = [];
  try {
    rows = conn().prepare(`SELECT id, min_hp, exact_hp FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND season_id = ?
        AND applied_ms IS NULL AND depth < ?`).all(userId, seasonId, claimedDepth);
  } catch (_) { return none; }   // table absente (bases anciennes en test)
  if (!rows.length) return none;
  const out = { meters: 0, minHp: 0, exactHp: 0 };
  const mark = conn().prepare('UPDATE bomb_uses SET applied_ms = ? WHERE id = ? AND applied_ms IS NULL');
  for (const r of rows) {
    if (mark.run(nowMs, r.id).changes !== 1) continue;
    out.meters += 1;
    out.minHp += Number(r.min_hp) || 0;
    out.exactHp += Number.isFinite(r.exact_hp) ? r.exact_hp : (Number(r.min_hp) || 0);
  }
  return out;
}

// ── Administration ──────────────────────────────────────────────────────────────

/**
 * Réglages par bombe : { [item]: { priceCents?: entier|null (barème), enabled?: bool, compat?: string[]|null (défaut) } }.
 * Compatibilité : matériaux réels du catalogue seulement (ni coffre ni bloc festif), au moins un.
 */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  return db.runTransaction(() => {
    const items = input && input.items;
    if (!items || typeof items !== 'object' || Array.isArray(items)) throw new BombError(400, 'Réglages invalides.', 'bad_settings');
    const mats = monuments.materials();
    const changes = {};
    for (const [it, cfg] of Object.entries(items)) {
      const base = BOMB_BY_ID.get(it);
      if (!base) throw new BombError(400, `« ${String(it).slice(0, 40)} » n'est pas une bombe.`, 'bad_item');
      const c = cfg && typeof cfg === 'object' ? cfg : {};
      const row = conn().prepare('SELECT price_cents, enabled, compat FROM bomb_settings WHERE item = ?').get(it) ?? { price_cents: null, enabled: 1, compat: null };
      let price = row.price_cents, enabled = row.enabled, compat = row.compat;
      if (c.compat !== undefined) {
        if (c.compat === null) compat = null;
        else {
          if (!Array.isArray(c.compat) || c.compat.length > 200) throw new BombError(400, `Compatibilité de « ${it} » : liste de matériaux.`, 'bad_compat');
          const list = [...new Set(c.compat.map(String))];
          const bad = list.find(id => !mats.has(id));
          if (bad !== undefined) throw new BombError(400, `« ${bad.slice(0, 40)} » n'est pas un matériau (coffres et blocs festifs exclus).`, 'bad_compat');
          if (!list.length) throw new BombError(400, `La bombe « ${it} » doit détruire au moins un matériau (sinon : la suspendre).`, 'bad_compat');
          compat = JSON.stringify(list.sort());
          if (compat === JSON.stringify(base.compat.filter(id => mats.has(id)).slice().sort())) compat = null;
        }
      }
      if (c.priceCents !== undefined) {
        price = c.priceCents === null || c.priceCents === '' ? null : Number(c.priceCents);
        if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE_CENTS)) throw new BombError(400, `Prix de « ${it} » : vide (barème) ou entier de centimes.`, 'bad_price');
      }
      if (c.enabled !== undefined) enabled = c.enabled ? 1 : 0;
      if (price !== null) {
        const ids = compat != null ? _json(compat, []) : base.compat;
        const floor = _maxSell(ids) + 1;
        if (price < floor) throw new BombError(400, `Prix de « ${it} » : au moins ${floor} centimes (plus que la revente du matériau compatible le plus cher).`, 'below_resale');
      }
      if (price === row.price_cents && enabled === row.enabled && compat === row.compat) continue;
      conn().prepare(`INSERT INTO bomb_settings (item, price_cents, enabled, compat, updated_by) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(item) DO UPDATE SET price_cents = excluded.price_cents, enabled = excluded.enabled, compat = excluded.compat,
          updated_by = excluded.updated_by, updated_at = datetime('now')`).run(it, price, enabled, compat, actor);
      changes[it] = { from: { priceCents: row.price_cents, enabled: row.enabled === 1, compat: _json(row.compat, null) },
        to: { priceCents: price, enabled: enabled === 1, compat: _json(compat, null) } };
    }
    if (Object.keys(changes).length) conn().prepare('INSERT INTO bomb_audit (action, details, actor) VALUES (?, ?, ?)').run('settings', JSON.stringify(changes), actor);
    return { changed: Object.keys(changes).length > 0, changes };
  });
}

function adminView({ nowMs = Date.now() } = {}) {
  const c = conn();
  const d1 = _sqlTime(nowMs - 24 * 3600_000);
  const buys = since => c.prepare(`SELECT COUNT(DISTINCT user_id) players, COUNT(*) buys, COALESCE(SUM(qty), 0) bombs, COALESCE(SUM(total_cents), 0) cents
      FROM bomb_buys WHERE scope = 'real' AND created_at >= ?`).get(since);
  const uses = since => c.prepare(`SELECT COUNT(DISTINCT user_id) players, COUNT(*) uses FROM bomb_uses WHERE scope = 'real' AND created_at >= ?`).get(since);
  const uname = id => db.getUserById(id)?.username ?? `#${id}`;
  const recent = c.prepare('SELECT id, scope, user_id, item, qty, unit_cents, total_cents, created_at FROM bomb_buys ORDER BY id DESC LIMIT 30').all()
    .map(r => ({ id: r.id, scope: r.scope, username: uname(r.user_id), item: r.item, qty: r.qty, unitCents: r.unit_cents, totalCents: r.total_cents, at: r.created_at }));
  const recentUses = c.prepare('SELECT id, scope, user_id, item, block_id, depth, hp_left, max_hp, applied_ms, created_at FROM bomb_uses ORDER BY id DESC LIMIT 30').all()
    .map(r => ({ id: r.id, scope: r.scope, username: uname(r.user_id), item: r.item, blockId: r.block_id, depth: r.depth, hpLeft: r.hp_left, maxHp: r.max_hp,
      credited: r.applied_ms != null, at: r.created_at }));
  const byBlock = c.prepare("SELECT block_id AS blockId, COUNT(*) n FROM bomb_uses WHERE scope = 'real' GROUP BY block_id ORDER BY n DESC").all();
  const audit = c.prepare('SELECT id, created_at, action, details, actor FROM bomb_audit ORDER BY id DESC LIMIT 15').all()
    .map(r => ({ ...r, details: _json(r.details, null) }));
  const mats = [...monuments.materials().values()].map(m => ({ id: m.id, name: m.names?.fr ?? m.id, rarity: m.rarity, category: m.category, minDepth: m.minDepth }));
  return { feature: previews.settings(KEY).mode, bombs: catalog(), materials: mats,
    telemetry: { last24h: { ...buys(d1), uses: uses(d1).uses }, total: { ...buys('0000'), uses: uses('0000').uses }, byBlock },
    recent, recentUses, audit };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue146-public-bombs-2026-12-17',
    note: 'GO du propriétaire du 17/12/2026 (#146) : bombes spécialisées ouvertes à tous les inscrits en bêta après tests (#139), barème provisoire réversible, aucune dépense IA' },
  { id: 'issue146-bomb-prices-x10-2026-12-18', kind: 'scale', factor: 10,
    note: 'GO du propriétaire du 18/12/2026 09:22 (#146) : prix des bombes multipliés exactement par 10 (5 000/25 000/150 000/600 000 pièces), '
      + 'une seule fois ; stocks acquis, compatibilités et UX conservés' },
];

/**
 * Multiplie une fois les prix personnalisés du panel (les prix du barème par défaut sont déjà ×10 dans BOMBS).
 * Stocks, compatibilités, activation et achats passés intacts. Renvoie { factor, items: { item: [avant, après] } }
 * (prix effectifs en centimes) pour le journal.
 */
function _scaleCustomPrices(factor, actor) {
  const f = Number(factor);
  if (!Number.isSafeInteger(f) || f < 2) throw new Error(`facteur invalide : ${factor}`);
  const c = conn();
  for (const row of c.prepare('SELECT item, price_cents FROM bomb_settings WHERE price_cents IS NOT NULL').all()) {
    if (!BOMB_BY_ID.has(row.item)) continue;
    const want = Math.min(MAX_PRICE_CENTS, row.price_cents * f);
    c.prepare("UPDATE bomb_settings SET price_cents = ?, updated_by = ?, updated_at = datetime('now') WHERE item = ?").run(want, actor, row.item);
  }
  const items = {};
  for (const b of catalog()) items[b.item] = [b.source === 'custom' ? 'personnalisé' : 'barème', b.priceCents];
  return { factor: f, items };
}

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        let done, key = 'previews_bombs';
        if (d.kind === 'scale') {
          done = _scaleCustomPrices(d.factor, `décision ${d.id}`);
          key = 'bomb_prices';
        } else {
          const s = previews.settings(KEY);
          if (s.updatedAt == null && s.mode === 'off') {
            previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
            done = { [KEY]: 'public' };
          } else done = { [KEY]: `inchangé (${s.mode})` };
        }
        c.prepare('INSERT INTO bomb_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, key, null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[bombes] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[bombes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  KEY, BOMBS, BombError, OWNER_DECISIONS, init, applyOwnerDecisions, catalog, access, stockOf, playerView, buy, use,
  prefsOf, setPrefs, depthCredit, updateSettings, adminView, grantFromChest, legendaryIds, LEGENDARY_ACK_TTL_MS,
  _acks, canDestroy,
  currentBlock: _currentBlock, budgetHp: _budgetHp,   // #182 : clés de coffre (même bloc visé, mêmes PV crédités)
};
