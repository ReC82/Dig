/**
 * server/souvenirInventory.js — Souvenirs d'événements : exemplaires en double et échanges entre
 * joueurs (#93, demande du propriétaire du 08/11/2026). TOUT est désactivé par défaut : sans décision
 * du propriétaire, aucun double n'est tiré et aucun échange n'est possible.
 *
 * Modèle (ajout seul, aucune donnée existante réécrite) :
 *   - Type de souvenir : identifiant stable `événement/objet` (monthly_event_items).
 *   - Première découverte : `monthly_event_finds` (inchangée, une ligne par joueur et par type,
 *     jamais déplacée). Elle compte pour UN exemplaire, conservé : on n'échange que des doubles.
 *   - Exemplaires supplémentaires : `souvenir_copies`, une ligne par exemplaire physique, avec son
 *     propriétaire actuel (`user_id`), son origine (`duplicate` = tiré pendant l'événement), son premier
 *     propriétaire, sa date de création (toujours PENDANT l'événement : aucune copie n'est créée après
 *     la fin) et sa réservation éventuelle par un échange en cours (`trade_id`).
 *   - Quantité possédée = découverte (0/1) + exemplaires supplémentaires ; réservée = exemplaires
 *     bloqués par un échange en attente ; échangeable = quantité − 1 − réservée (le dernier exemplaire
 *     ne part jamais). Version d'inventaire par joueur, incrémentée à chaque changement.
 *   - Journal `souvenir_copy_log` : chaque création, réservation, libération, transfert, annulation admin.
 *
 * Doubles (drapeau global `duplicates_enabled` = 0 ET règle explicite par événement/objet) :
 *   tirés par monthlyEvents.processSave sur les mêmes blocs validés que les premières découvertes,
 *   chance par bloc = chance de l'objet × `factor` (≤ 1), au plus `maxCopies` exemplaires créés par
 *   joueur et par type, au plus MAX_DUPS_PER_SAVE doubles par sauvegarde. Rien de rétroactif : le
 *   curseur de l'événement ne voit que les blocs minés depuis le passage précédent.
 *
 * Échanges (drapeau `trades_enabled` = 0) : 1 exemplaire contre 1 exemplaire d'un AUTRE type, jamais
 * contre pièces/gemmes/fragments. Proposition (réserve l'exemplaire offert) → acceptation par le
 * destinataire (choisit son exemplaire, échange atomique) ou contre-proposition / refus / annulation /
 * expiration (libère). Chaque étape est une transaction SQLite qui revérifie propriété, réservation,
 * statut et version : un double appel, un rejeu ou deux onglets ne peuvent ni dupliquer ni perdre.
 */

'use strict';

const db = require('./db');

const crypto = require('crypto');

const conn = () => db.getDb();

const KEY_RE = /^[a-z][a-z0-9_]{2,39}$/;
const MAX_DUPS_PER_SAVE = 3;     // doubles tirés au plus par sauvegarde (aucune rafale)
const HARD_MAX_COPIES = 10;      // plafond absolu d'exemplaires créés par joueur et par type
const SETTINGS_DEFAULT = {
  duplicates_enabled: '0',       // OFF : décision du propriétaire (#93)
  trades_enabled: '0',           // OFF : décision du propriétaire (#93)
  trade_ttl_hours: '48',
  trade_min_account_days: '7',
  trade_min_blocks: '500',       // blocs validés (#38) minimum pour échanger
  trade_max_pending: '5',        // propositions en attente par joueur (envoyées)
  trade_daily_max: '10',         // échanges conclus par joueur et par 24 h
  // Arrêt d'urgence des échanges (#93, GO du propriétaire du 17/12) : bloque TOUT échange, public comme avant-première,
  // et libère aussitôt les exemplaires réservés. Reprendre exige une confirmation explicite.
  trades_stop: '0',
  // Barème PAR DÉFAUT des doubles (#93, décision du propriétaire du 04/12) : s'applique à tout événement
  // mensuel sans règle propre (souvenir_dup_rules). Facteur en ‰ de la chance de l'objet (50 = 0,05) ;
  // exemplaires au plus par joueur et par type, découverte comprise (1 = aucun double).
  dup_default_factor_pm: '0',
  dup_default_max_copies: '1',
};
const SETTING_BOUNDS = {
  duplicates_enabled: [0, 1], trades_enabled: [0, 1], trades_stop: [0, 1], trade_ttl_hours: [1, 336], trade_min_account_days: [0, 365],
  trade_min_blocks: [0, 1_000_000], trade_max_pending: [1, 50], trade_daily_max: [1, 100],
  dup_default_factor_pm: [0, 1000], dup_default_max_copies: [1, 10],
};

class SouvenirError extends Error {
  constructor(status, message, code = null) { super(message); this.status = status; this.code = code; }
}

const _iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const J = (v, d) => { try { return v == null ? d : JSON.parse(v); } catch (_) { return d; } };

// ── Schéma (ajout seul, idempotent) ───────────────────────────────────────────

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS souvenir_copies (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id        TEXT    NOT NULL,
      item_id         TEXT    NOT NULL,
      user_id         INTEGER NOT NULL,
      origin          TEXT    NOT NULL,
      origin_key      TEXT    NOT NULL UNIQUE,
      first_owner_id  INTEGER NOT NULL,
      created_at      TEXT    NOT NULL,
      owner_since     TEXT    NOT NULL,
      depth           INTEGER,
      trade_id        INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_souvenir_copies_owner ON souvenir_copies(user_id, event_id, item_id);
    CREATE INDEX IF NOT EXISTS idx_souvenir_copies_trade ON souvenir_copies(trade_id);
    CREATE TABLE IF NOT EXISTS souvenir_copy_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      at         TEXT    NOT NULL DEFAULT (datetime('now')),
      copy_id    INTEGER,
      action     TEXT    NOT NULL,
      from_user  INTEGER,
      to_user    INTEGER,
      trade_id   INTEGER,
      details    TEXT
    );
    CREATE TABLE IF NOT EXISTS souvenir_inventory_versions (
      user_id  INTEGER PRIMARY KEY,
      version  INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS souvenir_settings (
      key         TEXT PRIMARY KEY,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS souvenir_dup_rules (
      event_id    TEXT    NOT NULL,
      item_id     TEXT    NOT NULL DEFAULT '*',
      allowed     INTEGER NOT NULL DEFAULT 0,
      factor      REAL    NOT NULL DEFAULT 0,
      max_copies  INTEGER NOT NULL DEFAULT 1,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (event_id, item_id)
    );
    CREATE TABLE IF NOT EXISTS souvenir_trades (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user      INTEGER NOT NULL,
      to_user        INTEGER NOT NULL,
      offer_event    TEXT    NOT NULL,
      offer_item     TEXT    NOT NULL,
      offer_copy_id  INTEGER NOT NULL,
      want_event     TEXT    NOT NULL,
      want_item      TEXT    NOT NULL,
      want_copy_id   INTEGER,
      status         TEXT    NOT NULL DEFAULT 'pending',
      parent_id      INTEGER,
      request_id     TEXT,
      version        INTEGER NOT NULL DEFAULT 1,
      created_at     TEXT    NOT NULL,
      expires_at     TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL,
      UNIQUE (from_user, request_id)
    );
    CREATE INDEX IF NOT EXISTS idx_souvenir_trades_from ON souvenir_trades(from_user, status);
    CREATE INDEX IF NOT EXISTS idx_souvenir_trades_to ON souvenir_trades(to_user, status);
    CREATE TABLE IF NOT EXISTS souvenir_trade_notices (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      trade_id   INTEGER NOT NULL,
      kind       TEXT    NOT NULL,
      created_at TEXT    NOT NULL,
      seen_at    TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_souvenir_trade_notices_user ON souvenir_trade_notices(user_id, seen_at);
    CREATE TABLE IF NOT EXISTS souvenir_admin_log (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      at       TEXT NOT NULL DEFAULT (datetime('now')),
      action   TEXT NOT NULL,
      details  TEXT
    );
  `);
  // Offres publiques (#93, retour du propriétaire du 19/12) : colonne AJOUTÉE (idempotent). Une offre publique est un
  // échange en attente sans destinataire (`to_user` = 0) que tout joueur éligible peut accepter ; le premier qui accepte
  // devient le destinataire, dans la même transaction que le transfert.
  if (!c.prepare('PRAGMA table_info(souvenir_trades)').all().some(col => col.name === 'is_public')) {
    c.exec('ALTER TABLE souvenir_trades ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0');
  }
  c.exec('CREATE INDEX IF NOT EXISTS idx_souvenir_trades_public ON souvenir_trades(is_public, status)');
  const ins = c.prepare('INSERT OR IGNORE INTO souvenir_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(SETTINGS_DEFAULT)) ins.run(k, v);
}

// ── Réglages ──────────────────────────────────────────────────────────────────

function settings() {
  const out = {};
  for (const [k, v] of Object.entries(SETTINGS_DEFAULT)) out[k] = Number(v);
  for (const r of conn().prepare('SELECT key, value FROM souvenir_settings').all()) if (r.key in out) out[r.key] = Number(r.value);
  return out;
}
const duplicatesEnabled = () => settings().duplicates_enabled === 1;
const tradesEnabled = () => settings().trades_enabled === 1;

function _adminLog(action, details) {
  conn().prepare('INSERT INTO souvenir_admin_log (action, details) VALUES (?, ?)').run(action, details == null ? null : JSON.stringify(details));
}

/**
 * Modifie des réglages. Activer les doubles ou les échanges exige `confirm: true` (décision du
 * propriétaire) ; désactiver est toujours possible et ne supprime aucun exemplaire.
 */
function updateSettings(input = {}, { confirm = false } = {}) {
  const cur = settings();
  const next = { ...cur };
  for (const [k, v] of Object.entries(input || {})) {
    if (!(k in SETTING_BOUNDS)) throw new SouvenirError(400, `Réglage inconnu : ${k}.`);
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v);
    const [lo, hi] = SETTING_BOUNDS[k];
    if (!Number.isInteger(n) || n < lo || n > hi) throw new SouvenirError(400, `${k} : entier entre ${lo} et ${hi} attendu.`);
    next[k] = n;
  }
  const turningOn = ['duplicates_enabled', 'trades_enabled'].filter(k => next[k] === 1 && cur[k] !== 1);
  if (next.trades_stop === 0 && cur.trades_stop === 1) turningOn.push('trades_stop');   // reprise après arrêt d'urgence
  // Conditions anti-abus des échanges assouplies (ancienneté, blocs, plafond quotidien, attente, durée) : même confirmation
  const loosening = [['trade_min_account_days', -1], ['trade_min_blocks', -1], ['trade_daily_max', 1], ['trade_max_pending', 1], ['trade_ttl_hours', 1]]
    .filter(([k, dir]) => (next[k] - cur[k]) * dir > 0).map(([k]) => k);
  // Barème par défaut plus généreux (facteur ou plafond en hausse) : même confirmation explicite.
  const raising = ['dup_default_factor_pm', 'dup_default_max_copies'].filter(k => next[k] > cur[k]);
  if ((turningOn.length || raising.length || loosening.length) && !confirm) {
    throw new SouvenirError(409, 'Activation des doubles ou des échanges : décision du propriétaire, confirmation explicite requise.', 'confirm_required');
  }
  const changed = Object.keys(next).filter(k => next[k] !== cur[k]);
  if (!changed.length) return settings();
  db.runTransaction(() => {
    const up = conn().prepare(`INSERT INTO souvenir_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`);
    for (const k of changed) up.run(k, String(next[k]));
    _adminLog('settings', Object.fromEntries(changed.map(k => [k, { from: cur[k], to: next[k] }])));
    // Désactiver les échanges libère aussitôt les exemplaires réservés (aucun objet supprimé).
    if ((cur.trades_enabled === 1 && next.trades_enabled === 0) || (cur.trades_stop === 0 && next.trades_stop === 1)) _closePending('disabled', Date.now());
  });
  return settings();
}

// ── Décisions écrites du propriétaire (appliquées UNE fois au démarrage) ─────────

/**
 * Même principe que pickaxeCharges.OWNER_DECISIONS : journalisées dans `admin_config_decisions` et
 * `souvenir_admin_log`, jamais rejouées (un arrêt d'urgence depuis le panel reste acquis), ignorées si
 * les réglages ont changé entre-temps (`expected`).
 */
const OWNER_DECISIONS = [
  // #93, commentaire du propriétaire du 04/12/2026 (issuecomment-7415763334) : « un souvenir mensuel déjà
  // découvert doit pouvoir retomber comme deuxième, troisième… exemplaire » ; mise en service des drops
  // de doubles avec un barème raisonnable (aucun barème chiffré imposé). Barème retenu : facteur 0,05
  // (un double est 20 fois plus rare que la première découverte du même objet), 3 exemplaires au plus
  // par joueur et par type (2 doubles), 3 doubles au plus par sauvegarde. Doubles = objets de collection
  // (bonus #81 un par TYPE, jamais × quantité) ; échanges toujours OFF. Simulation Noël (rapport #93 du
  // 04/12) : en 31 jours, un joueur régulier obtient ≈ 16 doubles, un acharné ≈ 52 (plafond 62).
  // Arrêt d'urgence : admin ✨ Micro-bonus → carte « Doubles des souvenirs » → OFF (aucun exemplaire supprimé).
  {
    id: 'issue93-duplicates-on-2026-12-04',
    expected: { duplicates_enabled: 0, dup_default_factor_pm: 0, dup_default_max_copies: 1 },
    patch: { duplicates_enabled: 1, dup_default_factor_pm: 50, dup_default_max_copies: 3 },
    note: 'Décision du propriétaire #93 (04/12/2026) : doubles des souvenirs mensuels ON, facteur 0,05, 3 exemplaires au plus',
  },
  // #93, décision du propriétaire du 17/12/2026 11:41 UTC (issuecomment-7804764296) : Dig est une plateforme unique de
  // bêta/test ; pour ce chantier déjà autorisé, plus de GO public distinct — après tests verts, déployer ET activer pour
  // tous les testeurs inscrits (invités exclus par tradeAccess). Seul `trades_enabled` passe à 1 : conditions anti-abus
  // inchangées (7 j, 500 blocs validés, 5 en attente, 10 par 24 h, 48 h — barème non arbitré, rien n'est assoupli),
  // doubles et bonus par type inchangés. Ignorée si l'arrêt d'urgence est actif ou si le panel a déjà changé l'état.
  // Arrêt : admin ✨ Micro-bonus → 🔄 Échanges → arrêt d'urgence (libère les doubles réservés, aucun objet supprimé).
  {
    id: 'issue93-trades-public-2026-12-17',
    expected: { trades_enabled: 0, trades_stop: 0 },
    patch: { trades_enabled: 1 },
    note: 'Décision du propriétaire #93 (17/12/2026) : échanges de souvenirs ouverts à tous les joueurs inscrits pendant la bêta, conditions anti-abus inchangées',
  },
  // #93, GO explicite du propriétaire du 17/12/2026 12:50 UTC (issuecomment-7806489621) : conditions bêta assouplies
  // TEMPORAIREMENT à compte ≥ 24 h (1 jour, comparaison à la fraction de jour près) et ≥ 200 blocs validés. Toutes les
  // autres protections restent : 5 propositions en attente, 10 échanges par 24 h, expiration 48 h, suspension anti-bot,
  // invités exclus, dernier exemplaire protégé, doubles (facteur 0,05, 3 exemplaires) inchangés, aucun double créé.
  // Ignorée si l'arrêt d'urgence est actif ou si le panel a déjà changé ces seuils ; jamais rejouée.
  // Retour au barème précédent : ✨ Micro-bonus → 🔄 Échanges (7 j / 500 blocs), sans confirmation (durcissement).
  {
    id: 'issue93-trades-beta-conditions-2026-12-17',
    expected: { trade_min_account_days: 7, trade_min_blocks: 500, trades_stop: 0 },
    patch: { trade_min_account_days: 1, trade_min_blocks: 200 },
    note: 'Décision du propriétaire #93 (17/12/2026 12:50) : conditions bêta des échanges assouplies temporairement à compte ≥ 24 h et ≥ 200 blocs validés',
  },
];

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  try { conn().prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch { return []; }
  const out = [];
  for (const d of list) {
    db.runTransaction(() => {
      if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return;
      const cur = settings();
      const apply = Object.entries(d.expected).every(([k, v]) => cur[k] === v);
      if (apply) {
        updateSettings(d.patch, { confirm: true });
        _adminLog('owner_decision', { id: d.id, note: d.note });
      }
      const pick = s => JSON.stringify(Object.fromEntries(Object.keys(d.patch).map(k => [k, s[k]])));
      conn().prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'souvenir_settings', pick(cur), JSON.stringify(d.patch), apply ? 'applied' : 'skipped');
      console.log(`[souvenirs] Décision ${d.id} : ${apply ? `${pick(cur)} → ${JSON.stringify(d.patch)}` : `inchangé (${pick(cur)})`}`);
      out.push({ id: d.id, outcome: apply ? 'applied' : 'skipped' });
    });
  }
  return out;
}

// ── Règles des doubles ────────────────────────────────────────────────────────

function _rule(r) { return { eventId: r.event_id, itemId: r.item_id, allowed: !!r.allowed, factor: r.factor, maxCopies: r.max_copies, updatedAt: r.updated_at }; }
function listRules(eventId = null) {
  const rows = eventId ? conn().prepare('SELECT * FROM souvenir_dup_rules WHERE event_id = ? ORDER BY item_id').all(eventId)
    : conn().prepare('SELECT * FROM souvenir_dup_rules ORDER BY event_id, item_id').all();
  return rows.map(_rule);
}

/**
 * Règle de doubles pour un événement (`itemId` = '*') ou un objet. `factor` : multiplicateur de la
 * chance de l'objet pour un double (0 à 1) ; `maxCopies` : exemplaires au plus par joueur (1 = aucun
 * double, découverte comprise). Enregistrer une règle autorisant des doubles exige `confirm: true`.
 * Aucun effet tant que le drapeau global est OFF ; n'altère ni l'événement ni ses révisions.
 */
function setRule(eventId, itemId = '*', input = {}, { confirm = false } = {}) {
  const ev = require('./monthlyEvents').getEvent(String(eventId || ''));
  if (!ev) throw new SouvenirError(404, 'Événement introuvable.');
  const item = itemId === '*' ? '*' : String(itemId || '');
  if (item !== '*' && !ev.items.some(i => i.id === item)) throw new SouvenirError(404, 'Objet introuvable dans cet événement.');
  const allowed = input.allowed === true;
  const factor = Number(input.factor ?? 0);
  const maxCopies = Number(input.maxCopies ?? 1);
  if (!(factor >= 0 && factor <= 1)) throw new SouvenirError(400, 'Facteur des doubles : entre 0 et 1.');
  if (!Number.isInteger(maxCopies) || maxCopies < 1 || maxCopies > HARD_MAX_COPIES) throw new SouvenirError(400, `Exemplaires au plus : entier entre 1 et ${HARD_MAX_COPIES}.`);
  if (allowed && factor > 0 && maxCopies > 1 && !confirm) {
    throw new SouvenirError(409, 'Barème des doubles : décision du propriétaire, confirmation explicite requise.', 'confirm_required');
  }
  conn().prepare(`INSERT INTO souvenir_dup_rules (event_id, item_id, allowed, factor, max_copies, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(event_id, item_id) DO UPDATE SET allowed = excluded.allowed, factor = excluded.factor, max_copies = excluded.max_copies, updated_at = excluded.updated_at`)
    .run(ev.id, item, allowed ? 1 : 0, factor, maxCopies);
  _adminLog('rule', { eventId: ev.id, itemId: item, allowed, factor, maxCopies });
  return listRules(ev.id);
}

/** Barème par défaut (réglages), ou null s'il n'autorise aucun double. */
function defaultRule(s = settings()) {
  const factor = s.dup_default_factor_pm / 1000;
  const maxCopies = Math.min(s.dup_default_max_copies, HARD_MAX_COPIES);
  return factor > 0 && maxCopies > 1 ? { eventId: '*', itemId: '*', allowed: true, factor, maxCopies, isDefault: true } : null;
}

const _usable = r => !!(r && r.allowed && r.factor > 0 && r.maxCopies > 1);

/**
 * Règles effectives d'un événement pour le tirage des doubles, ou null (drapeau OFF, ou ni règle
 * autorisée ni barème par défaut) : dans ce cas monthlyEvents.processSave se comporte exactement comme
 * avant #93. Priorité : règle de l'objet > règle de l'événement (`*`) > barème par défaut. Une règle
 * explicite « non autorisée » l'emporte sur le défaut (exclure un événement ou un objet).
 */
function dupPlanFor(eventId) {
  const s = settings();
  if (s.duplicates_enabled !== 1) return null;
  const rules = listRules(eventId);
  const def = defaultRule(s);
  const byItem = new Map(rules.map(r => [r.itemId, r]));
  const ruleFor = itemId => {
    const r = byItem.get(itemId) ?? byItem.get('*') ?? def;
    return _usable(r) ? r : null;
  };
  if (!def && !rules.some(_usable)) return null;
  return { left: MAX_DUPS_PER_SAVE, ruleFor };
}

// ── Inventaire ────────────────────────────────────────────────────────────────

function _bump(userId) {
  conn().prepare(`INSERT INTO souvenir_inventory_versions (user_id, version) VALUES (?, 1)
      ON CONFLICT(user_id) DO UPDATE SET version = version + 1`).run(userId);
}
function inventoryVersion(userId) {
  return conn().prepare('SELECT version FROM souvenir_inventory_versions WHERE user_id = ?').get(userId)?.version ?? 0;
}
function _copyLog(copyId, action, { from = null, to = null, tradeId = null, details = null } = {}) {
  conn().prepare('INSERT INTO souvenir_copy_log (copy_id, action, from_user, to_user, trade_id, details) VALUES (?, ?, ?, ?, ?, ?)')
    .run(copyId, action, from, to, tradeId, details == null ? null : JSON.stringify(details));
}

/** Types possédés par un joueur via un exemplaire supplémentaire (reçu ou double) : Set 'événement/objet'. */
function extraTypes(userId, eventId = null) {
  const rows = eventId ? conn().prepare('SELECT DISTINCT event_id, item_id FROM souvenir_copies WHERE user_id = ? AND event_id = ?').all(userId, eventId)
    : conn().prepare('SELECT DISTINCT event_id, item_id FROM souvenir_copies WHERE user_id = ?').all(userId);
  return new Set(rows.map(r => `${r.event_id}/${r.item_id}`));
}

/**
 * Inventaire d'un joueur : { version, items: { 'événement/objet': { eventId, itemId, qty, duplicates,
 * reserved, tradeable, discovered, firstAt } } }. Lecture seule.
 */
function inventory(userId) {
  const items = {};
  const get = (e, i) => (items[`${e}/${i}`] ??= { eventId: e, itemId: i, qty: 0, duplicates: 0, reserved: 0, tradeable: 0, discovered: false, firstAt: null, copies: [] });
  for (const f of conn().prepare('SELECT event_id, item_id, found_at FROM monthly_event_finds WHERE user_id = ?').all(userId)) {
    const it = get(f.event_id, f.item_id);
    it.qty += 1; it.discovered = true; it.firstAt = f.found_at;
  }
  for (const c of conn().prepare('SELECT event_id, item_id, owner_since, trade_id, first_owner_id FROM souvenir_copies WHERE user_id = ? ORDER BY owner_since, id').all(userId)) {
    const it = get(c.event_id, c.item_id);
    it.qty += 1;
    // Provenance (#93, 04/12) : double trouvé en minant par ce joueur, ou reçu d'un autre joueur (échange).
    it.copies.push({ at: c.owner_since, origin: c.first_owner_id === userId ? 'mined' : 'received' });
    if (c.trade_id) it.reserved += 1;
    if (!it.firstAt || c.owner_since < it.firstAt) it.firstAt = c.owner_since;
  }
  for (const it of Object.values(items)) {
    it.duplicates = Math.max(0, it.qty - 1);
    it.tradeable = Math.max(0, it.qty - 1 - it.reserved);
  }
  return { version: inventoryVersion(userId), items };
}

/** Quantités { 'événement/objet': n } (pour souvenirBonus.resolve : un bonus par TYPE, jamais × quantité). */
function quantities(userId) {
  return Object.fromEntries(Object.entries(inventory(userId).items).map(([k, v]) => [k, v.qty]));
}

/**
 * Crée un double pendant l'événement (appelé par monthlyEvents.processSave, DANS sa transaction).
 * Borne : au plus `rule.maxCopies − 1` doubles créés par ce joueur pour ce type, quel que soit le
 * nombre d'exemplaires échangés depuis (un échange ne permet pas de refarmer).
 * @returns {number|null} nouvelle quantité possédée, ou null si la borne est atteinte.
 */
function mintDuplicate(userId, eventId, itemId, rule, { nowMs = Date.now(), depth = null } = {}) {
  // Règle du propriétaire du 05/12 : seuls les souvenirs d'événements MENSUELS ont des doubles. Un objet de la
  // collection de la semaine (#39/#48/#100) ou tout autre identifiant inconnu n'en reçoit jamais, quel que soit l'appelant.
  if (!conn().prepare('SELECT 1 FROM monthly_event_items WHERE event_id = ? AND id = ?').get(eventId, itemId)) return null;
  const minted = conn().prepare("SELECT COUNT(*) AS n FROM souvenir_copies WHERE first_owner_id = ? AND event_id = ? AND item_id = ? AND origin = 'duplicate'")
    .get(userId, eventId, itemId).n;
  if (minted >= Math.min(rule.maxCopies, HARD_MAX_COPIES) - 1) return null;
  const at = _iso(nowMs);
  const r = conn().prepare(`INSERT OR IGNORE INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since, depth)
      VALUES (?, ?, ?, 'duplicate', ?, ?, ?, ?, ?)`)
    .run(eventId, itemId, userId, `dup:${userId}:${eventId}:${itemId}:${minted + 1}`, userId, at, at, depth);
  if (!r.changes) return null;
  _copyLog(r.lastInsertRowid, 'mint', { to: userId, details: { depth } });
  _bump(userId);
  return inventory(userId).items[`${eventId}/${itemId}`]?.qty ?? null;
}

// ── Échanges ──────────────────────────────────────────────────────────────────
//
// GO du propriétaire du 17/12/2026 (issuecomment-7804557931) : ce moteur (#93, 09/11) est repris tel quel et complété :
//   - accès : public (`trades_enabled`) OU avant-première par compte (previews « souvenir_trades », recette privée à
//     deux comptes) ; les DEUX joueurs d'un échange doivent y avoir accès ; arrêt d'urgence `trades_stop` ;
//   - cartes mensuelles AUTHENTIQUES seulement : exemplaires tirés par le serveur (souvenir_copies) d'un événement
//     mensuel PUBLIC (archives comprises), jamais un objet hebdomadaire, un trophée, une monnaie, un matériau ;
//   - notifications persistantes côté serveur (souvenir_trade_notices), lues par le client et confirmées vues.

const PREVIEW_KEY = 'souvenir_trades';
const NOTICE_KINDS = new Set(['received', 'countered', 'accepted', 'declined', 'cancelled', 'expired', 'closed', 'failed', 'rolled_back']);

const _typeKey = t => `${t.eventId}/${t.itemId}`;
function _type(raw, label) {
  const eventId = String(raw?.eventId ?? ''), itemId = String(raw?.itemId ?? '');
  if (!KEY_RE.test(eventId) || !KEY_RE.test(itemId)) throw new SouvenirError(400, `${label} : souvenir invalide.`);
  const ev = require('./monthlyEvents').getEvent(eventId);
  const it = ev && ev.items.find(i => i.id === itemId);
  // Seuls les souvenirs d'événements mensuels PUBLICS s'échangent (en cours ou archivés) : jamais un événement de test.
  if (!it || it.proposal || ev.audience !== 'public') throw new SouvenirError(404, `${label} : souvenir introuvable.`);
  return { eventId, itemId };
}

/** Description publique d'un type (nom, icône, image PUBLIÉE, rareté, événement, mois) ; `cache` : événements déjà lus. */
function typeInfo(eventId, itemId, cache = new Map()) {
  if (!cache.has(eventId)) { let ev = null; try { ev = require('./monthlyEvents').getEvent(eventId); } catch (_) { ev = null; } cache.set(eventId, ev); }
  const ev = cache.get(eventId);
  const it = ev && ev.items.find(i => i.id === itemId);
  const ms = Date.parse(String(ev?.startsAt || ''));
  return { eventId, itemId, icon: it?.icon ?? '🎁', image: it?.publishedImage ?? null, names: it?.names ?? {}, rarity: it?.rarity ?? 'commun',
    eventIcon: ev?.icon ?? '🎉', eventNames: ev?.names ?? {}, month: Number.isFinite(ms) ? new Date(ms + 43_200_000).toISOString().slice(0, 7) : null,
    tradable: !!(it && !it.proposal && ev.audience === 'public') };
}

/**
 * Carte jamais possédée (#175) : seulement son numéro, sa rareté et son mois. Ni nom, ni image, ni icône, et une référence
 * opaque à la place de l'identifiant (qui contient souvent le nom). Le nom reste révélé par la découverte ou par un double offert.
 */
const MASK_RE = /^~[0-9a-f]{16}$/;
const _maskRef = (eventId, itemId) => `~${crypto.createHash('sha256').update(`souvenir:${eventId}/${itemId}`).digest('hex').slice(0, 16)}`;
const _published = ev => (ev ? ev.items.filter(i => i.enabled && !i.proposal) : []);
function _masked(info, cache = new Map()) {
  if (!cache.has(info.eventId)) typeInfo(info.eventId, info.itemId, cache);
  const no = _published(cache.get(info.eventId)).findIndex(i => i.id === info.itemId) + 1 || null;
  const n = no ?? '?';
  return { eventId: info.eventId, itemId: _maskRef(info.eventId, info.itemId), masked: true, no, icon: '❔', image: null,
    names: { fr: `Carte n° ${n}`, en: `Card no. ${n}`, nl: `Kaart nr. ${n}`, es: `Carta n.º ${n}`, it: `Carta n. ${n}` },
    rarity: info.rarity, eventIcon: info.eventIcon, eventNames: info.eventNames, month: info.month, tradable: info.tradable };
}
/** Référence masquée → souvenir réel (carte recherchée d'une offre publique seulement) ; une référence normale passe telle quelle. */
function _unmask(raw) {
  const eventId = String(raw?.eventId ?? ''), ref = String(raw?.itemId ?? '');
  if (!MASK_RE.test(ref) || !KEY_RE.test(eventId)) return raw;
  const ev = require('./monthlyEvents').getEvent(eventId);
  const it = ev && ev.items.find(i => _maskRef(eventId, i.id) === ref);
  return { eventId, itemId: it ? it.id : '' };
}
/** Le joueur possède-t-il (ou a-t-il trouvé) ce souvenir ? */
function _owns(userId, eventId, itemId) {
  return !!(conn().prepare('SELECT 1 FROM monthly_event_finds WHERE user_id = ? AND event_id = ? AND item_id = ?').get(userId, eventId, itemId)
    || conn().prepare('SELECT 1 FROM souvenir_copies WHERE user_id = ? AND event_id = ? AND item_id = ? LIMIT 1').get(userId, eventId, itemId));
}

function _user(id) { return conn().prepare('SELECT id, username, created_at FROM users WHERE id = ?').get(id); }

/**
 * Accès aux échanges pour un compte : arrêt d'urgence > public (`trades_enabled`) > avant-première « souvenir_trades »
 * (private/pilot : échanges RÉELS, réservés aux comptes listés des deux côtés). Invité : jamais.
 */
function tradeAccess(userId, s = settings()) {
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0) return { allowed: false, reason: 'guest', public: false };
  if (s.trades_stop === 1) return { allowed: false, reason: 'stopped', public: false };
  if (s.trades_enabled === 1) return { allowed: true, reason: 'public', public: true };
  let a = null;
  try { a = require('./previews').access(PREVIEW_KEY, uid); } catch (_) { a = null; }
  if (a && a.allowed) return { allowed: true, reason: a.reason, public: a.reason === 'public' };
  return { allowed: false, reason: 'closed', public: false };
}

/** Conditions de déblocage (compte ancien, minage validé, pas de suspension anti-bot active). */
function eligibility(userId, nowMs = Date.now()) {
  const s = settings();
  const u = _user(userId);
  const reasons = [];
  if (!u) return { ok: false, reasons: ['account_missing'] };
  const ageDays = (nowMs - Date.parse(String(u.created_at).replace(' ', 'T') + 'Z')) / 86_400_000;
  if (!(ageDays >= s.trade_min_account_days)) reasons.push('account_too_new');
  let blocks = 0;
  try {
    const stats = require('./badges').validatedStats(userId);
    for (const [k, v] of Object.entries(stats)) if (k.startsWith('blocks:')) blocks += v;
  } catch (_) { /* statistiques absentes : 0 */ }
  if (blocks < s.trade_min_blocks) reasons.push('not_enough_blocks');
  try {
    if (conn().prepare("SELECT 1 FROM antibot_suspensions WHERE user_id = ? AND status = 'active' AND ends_ms > ?").get(userId, nowMs)) reasons.push('suspended');
  } catch (_) { /* table absente */ }
  return { ok: !reasons.length, reasons, ageDays: Math.floor(ageDays), blocks, minDays: s.trade_min_account_days, minBlocks: s.trade_min_blocks };
}

function _assertAccess(userId, { peer = false, s = settings() } = {}) {
  const a = tradeAccess(userId, s);
  if (a.allowed) return a;
  if (a.reason === 'stopped') throw new SouvenirError(403, 'Les échanges de souvenirs sont suspendus pour le moment.', 'trades_stopped');
  if (peer) throw new SouvenirError(403, 'Ce joueur n\'a pas accès aux échanges.', 'peer_closed');
  throw new SouvenirError(403, 'Les échanges de souvenirs ne sont pas encore ouverts.', 'trades_disabled');
}
function _assertEligible(userId, who, nowMs) {
  const e = eligibility(userId, nowMs);
  if (!e.ok) throw new SouvenirError(403, `${who} ne peut pas encore échanger (${e.reasons.join(', ')}).`, who === 'Vous' ? 'not_eligible' : 'peer_not_eligible');
}

/** Un exemplaire supplémentaire libre de ce type, si le joueur en garde au moins un autre. */
function _freeCopy(userId, t) {
  const inv = inventory(userId).items[_typeKey(t)];
  if (!inv || inv.tradeable < 1) return null;
  return conn().prepare("SELECT * FROM souvenir_copies WHERE user_id = ? AND event_id = ? AND item_id = ? AND trade_id IS NULL AND origin = 'duplicate' ORDER BY created_at, id LIMIT 1")
    .get(userId, t.eventId, t.itemId) ?? null;
}

/** Notification persistante (dans la transaction de l'action) : relue par le client jusqu'à confirmation. */
function _notice(userId, tradeId, kind) {
  if (!userId || !NOTICE_KINDS.has(kind)) return;
  conn().prepare('INSERT INTO souvenir_trade_notices (user_id, trade_id, kind, created_at) VALUES (?, ?, ?, ?)').run(userId, tradeId, kind, _iso(Date.now()));
}

function _release(tradeId, userId) {
  const rows = conn().prepare('SELECT id FROM souvenir_copies WHERE trade_id = ?').all(tradeId);
  conn().prepare('UPDATE souvenir_copies SET trade_id = NULL WHERE trade_id = ?').run(tradeId);
  for (const r of rows) _copyLog(r.id, 'release', { from: userId, tradeId });
  if (rows.length && userId) _bump(userId);
}

function _setStatus(tr, status, nowMs) {
  conn().prepare('UPDATE souvenir_trades SET status = ?, version = version + 1, updated_at = ? WHERE id = ?').run(status, _iso(nowMs), tr.id);
}

/**
 * Ferme les propositions en attente : expirées, celles dont un joueur a perdu l'accès (avant-première retirée), ou
 * toutes (échanges désactivés / arrêt d'urgence). Chaque fermeture libère l'exemplaire réservé et prévient les deux joueurs.
 */
function _closePending(reason, nowMs) {
  const s = settings();
  const all = conn().prepare("SELECT * FROM souvenir_trades WHERE status = 'pending'").all();
  const nowIso = _iso(nowMs);
  const acc = new Map();
  const ok = uid => { if (!acc.has(uid)) acc.set(uid, tradeAccess(uid, s).allowed); return acc.get(uid); };
  let n = 0;
  for (const tr of all) {
    let status = null, kind = null;
    if (reason === 'disabled') { status = 'cancelled'; kind = 'closed'; }
    else if (tr.expires_at <= nowIso) { status = 'expired'; kind = 'expired'; }
    else if (!ok(tr.from_user) || (!tr.is_public && !ok(tr.to_user))) { status = 'cancelled'; kind = 'closed'; }
    if (!status) continue;
    _release(tr.id, tr.from_user); _setStatus(tr, status, nowMs);
    _notice(tr.from_user, tr.id, kind); if (!tr.is_public) _notice(tr.to_user, tr.id, kind);
    n += 1;
  }
  // Réservation orpheline (ex. exemplaire restauré par un reset de test #75) : libérée, jamais bloquée à vie.
  const orphans = conn().prepare(`SELECT c.id, c.user_id FROM souvenir_copies c LEFT JOIN souvenir_trades t ON t.id = c.trade_id
      WHERE c.trade_id IS NOT NULL AND (t.id IS NULL OR t.status <> 'pending' OR t.from_user <> c.user_id)`).all();
  for (const o of orphans) { conn().prepare('UPDATE souvenir_copies SET trade_id = NULL WHERE id = ?').run(o.id); _copyLog(o.id, 'release_orphan', { from: o.user_id }); }
  return n;
}
function expireTrades(nowMs = Date.now()) {
  // Rien en attente : aucune écriture (appelé à chaque lecture de la liste)
  if (!conn().prepare("SELECT 1 FROM souvenir_trades WHERE status = 'pending' LIMIT 1").get()
    && !conn().prepare('SELECT 1 FROM souvenir_copies WHERE trade_id IS NOT NULL LIMIT 1').get()) return 0;
  return db.runTransaction(() => _closePending('expired', nowMs));
}

function _get(id) { return conn().prepare('SELECT * FROM souvenir_trades WHERE id = ?').get(id); }

function _tradeView(tr, viewerId, cache = new Map()) {
  // #175 : la carte recherchée d'une offre publique peut n'avoir jamais été vue par le lecteur : identité masquée
  const want = typeInfo(tr.want_event, tr.want_item, cache);
  return { id: tr.id, status: tr.status, version: tr.version, mine: tr.from_user === viewerId, public: !!tr.is_public,
    from: _user(tr.from_user)?.username ?? null, to: tr.to_user ? (_user(tr.to_user)?.username ?? null) : null,
    offer: typeInfo(tr.offer_event, tr.offer_item, cache), want: tr.is_public && viewerId != null && !_owns(viewerId, tr.want_event, tr.want_item) ? _masked(want, cache) : want,
    parentId: tr.parent_id, createdAt: tr.created_at, expiresAt: tr.expires_at, updatedAt: tr.updated_at };
}

/**
 * Proposition : `fromId` offre UN double de `offer` à `to` (pseudo) contre UN double de `want`.
 * Réserve aussitôt l'exemplaire offert. `requestId` rend la proposition idempotente (double clic,
 * rejeu, deux onglets) : la même proposition est renvoyée, rien n'est réservé deux fois.
 */
function propose(fromId, { to, offer, want, requestId = null, parentId = null } = {}, { nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(fromId, { s });
  const o = _type(offer, 'Souvenir offert'), w = _type(want, 'Souvenir demandé');
  if (_typeKey(o) === _typeKey(w)) throw new SouvenirError(400, 'Échange d\'un souvenir contre le même souvenir : refusé.', 'same_type');
  const rid = requestId == null ? null : String(requestId).slice(0, 64);
  expireTrades(nowMs);   // transaction à part : validée même si la suite est refusée
  return db.runTransaction(() => {
    if (rid) {
      const prev = conn().prepare('SELECT * FROM souvenir_trades WHERE from_user = ? AND request_id = ?').get(fromId, rid);
      if (prev) return _tradeView(prev, fromId);
    }
    const dest = conn().prepare(`SELECT id FROM users WHERE username = ? AND ${db.NOT_QA('id')}`).get(String(to ?? '').trim().toLowerCase());
    if (!dest) throw new SouvenirError(404, 'Joueur introuvable.', 'no_user');
    if (dest.id === fromId) throw new SouvenirError(400, 'Échange avec soi-même : refusé.', 'self_trade');
    _assertAccess(dest.id, { peer: true, s });
    _assertEligible(fromId, 'Vous', nowMs);
    _assertEligible(dest.id, 'Ce joueur', nowMs);
    const pending = conn().prepare("SELECT COUNT(*) AS n FROM souvenir_trades WHERE from_user = ? AND status = 'pending'").get(fromId).n;
    if (pending >= s.trade_max_pending) throw new SouvenirError(429, 'Trop de propositions en attente.', 'too_many_pending');
    // Même proposition déjà en attente vers ce joueur : refusée (aucun deuxième exemplaire bloqué par erreur)
    if (conn().prepare(`SELECT 1 FROM souvenir_trades WHERE from_user = ? AND to_user = ? AND status = 'pending'
        AND offer_event = ? AND offer_item = ? AND want_event = ? AND want_item = ?`).get(fromId, dest.id, o.eventId, o.itemId, w.eventId, w.itemId)) {
      throw new SouvenirError(409, 'Cette proposition attend déjà sa réponse.', 'duplicate_pending');
    }
    const copy = _freeCopy(fromId, o);
    if (!copy) throw new SouvenirError(409, 'Aucun double libre de ce souvenir à offrir.', 'no_free_copy');
    const at = _iso(nowMs);
    const r = conn().prepare(`INSERT INTO souvenir_trades (from_user, to_user, offer_event, offer_item, offer_copy_id, want_event, want_item,
        parent_id, request_id, created_at, expires_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(fromId, dest.id, o.eventId, o.itemId, copy.id, w.eventId, w.itemId, parentId, rid, at, _iso(nowMs + s.trade_ttl_hours * 3_600_000), at);
    const u = conn().prepare('UPDATE souvenir_copies SET trade_id = ? WHERE id = ? AND user_id = ? AND trade_id IS NULL').run(r.lastInsertRowid, copy.id, fromId);
    if (u.changes !== 1) throw new SouvenirError(409, 'Exemplaire déjà réservé.', 'race');
    _copyLog(copy.id, 'reserve', { from: fromId, to: dest.id, tradeId: r.lastInsertRowid });
    _bump(fromId);
    _notice(dest.id, r.lastInsertRowid, parentId ? 'countered' : 'received');
    return _tradeView(_get(r.lastInsertRowid), fromId);
  });
}

function _pendingFor(id, userId, role, version) {
  const tr = _get(Number(id));
  if (!tr || (tr.from_user !== userId && tr.to_user !== userId)) throw new SouvenirError(404, 'Échange introuvable.', 'no_trade');
  if (role === 'to' && tr.to_user !== userId) throw new SouvenirError(403, 'Seul le destinataire peut répondre.', 'not_recipient');
  if (role === 'from' && tr.from_user !== userId) throw new SouvenirError(403, 'Seul l\'auteur peut annuler.', 'not_author');
  if (tr.status !== 'pending') throw new SouvenirError(409, `Échange déjà ${tr.status}.`, 'not_pending');
  if (version != null && Number(version) !== tr.version) throw new SouvenirError(409, 'Échange modifié entre-temps : rechargez.', 'stale');
  return tr;
}

/**
 * Acceptation par le destinataire : échange atomique de l'exemplaire réservé de l'auteur contre un
 * double libre du destinataire. Tout est revérifié dans la transaction ; un deuxième appel trouve
 * l'échange conclu (409) et ne transfère rien.
 */
function accept(userId, tradeId, { version = null, nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(userId, { s });
  // Échec qui CLÔT l'échange (exemplaire offert disparu) : validé, puis signalé hors transaction.
  let closed = null;
  expireTrades(nowMs);
  const res = db.runTransaction(() => {
    const tr = _pendingFor(tradeId, userId, 'to', version);
    const out = _complete(tr, userId, s, nowMs);
    if (out && out.closed) { closed = out.closed; return null; }
    return out;
  });
  if (closed) throw closed;
  return res;
}

/**
 * Transfert atomique d'un échange en attente dont `userId` est le destinataire (DANS la transaction de l'appelant).
 * Renvoie la vue de l'échange conclu, `{ closed }` si l'exemplaire offert a disparu (échange clos, à valider), ou lève.
 */
function _complete(tr, userId, s, nowMs) {
  {
    _assertAccess(tr.from_user, { peer: true, s });
    _assertEligible(tr.from_user, 'L\'auteur', nowMs);
    _assertEligible(tr.to_user, 'Vous', nowMs);
    const since = _iso(nowMs - 86_400_000);
    for (const u of [tr.from_user, tr.to_user]) {
      const n = conn().prepare("SELECT COUNT(*) AS n FROM souvenir_trades WHERE status = 'completed' AND (from_user = ? OR to_user = ?) AND updated_at > ?").get(u, u, since).n;
      if (n >= s.trade_daily_max) throw new SouvenirError(429, 'Limite quotidienne d\'échanges atteinte.', 'daily_limit');
    }
    const offered = conn().prepare('SELECT * FROM souvenir_copies WHERE id = ?').get(tr.offer_copy_id);
    if (!offered || offered.user_id !== tr.from_user || offered.trade_id !== tr.id) {
      _release(tr.id, tr.from_user); _setStatus(tr, 'failed', nowMs); _notice(tr.from_user, tr.id, 'failed');
      return { closed: new SouvenirError(409, 'L\'exemplaire offert n\'est plus disponible : échange annulé.', 'offer_gone') };
    }
    const fromInv = inventory(tr.from_user).items[`${tr.offer_event}/${tr.offer_item}`];
    if (!fromInv || fromInv.qty < 2) {
      _release(tr.id, tr.from_user); _setStatus(tr, 'failed', nowMs); _notice(tr.from_user, tr.id, 'failed');
      return { closed: new SouvenirError(409, 'Inventaire incohérent : échange annulé.', 'inconsistent') };
    }
    const mine = _freeCopy(userId, { eventId: tr.want_event, itemId: tr.want_item });
    if (!mine) throw new SouvenirError(409, 'Vous n\'avez pas de double libre du souvenir demandé.', 'no_free_copy');
    const at = _iso(nowMs);
    const a = conn().prepare('UPDATE souvenir_copies SET user_id = ?, owner_since = ?, trade_id = NULL WHERE id = ? AND user_id = ? AND trade_id = ?')
      .run(tr.to_user, at, offered.id, tr.from_user, tr.id);
    const b = conn().prepare('UPDATE souvenir_copies SET user_id = ?, owner_since = ? WHERE id = ? AND user_id = ? AND trade_id IS NULL')
      .run(tr.from_user, at, mine.id, userId);
    if (a.changes !== 1 || b.changes !== 1) throw new SouvenirError(409, 'Exemplaire modifié pendant l\'échange : rien n\'a été transféré.', 'race');
    conn().prepare("UPDATE souvenir_trades SET status = 'completed', want_copy_id = ?, version = version + 1, updated_at = ? WHERE id = ?").run(mine.id, at, tr.id);
    _copyLog(offered.id, 'transfer', { from: tr.from_user, to: tr.to_user, tradeId: tr.id });
    _copyLog(mine.id, 'transfer', { from: tr.to_user, to: tr.from_user, tradeId: tr.id });
    _bump(tr.from_user); _bump(tr.to_user);
    _notice(tr.from_user, tr.id, 'accepted');
    try { db.logUserEvent(tr.from_user, 'souvenir_trade_completed', { tradeId: tr.id }); db.logUserEvent(tr.to_user, 'souvenir_trade_completed', { tradeId: tr.id }); } catch (_) { /* journal facultatif */ }
    return _tradeView(_get(tr.id), userId);
  }
}

/** Refus (destinataire) ou annulation (auteur) : libère l'exemplaire réservé. */
function decline(userId, tradeId, { version = null, nowMs = Date.now() } = {}) {
  _assertAccess(userId);
  expireTrades(nowMs);
  return db.runTransaction(() => {
    const tr = _pendingFor(tradeId, userId, 'to', version);
    _release(tr.id, tr.from_user); _setStatus(tr, 'declined', nowMs); _notice(tr.from_user, tr.id, 'declined');
    return _tradeView(_get(tr.id), userId);
  });
}
function cancel(userId, tradeId, { version = null, nowMs = Date.now() } = {}) {
  _assertAccess(userId);
  expireTrades(nowMs);
  return db.runTransaction(() => {
    const tr = _pendingFor(tradeId, userId, 'from', version);
    _release(tr.id, tr.from_user); _setStatus(tr, 'cancelled', nowMs); _notice(tr.to_user, tr.id, 'cancelled');
    return _tradeView(_get(tr.id), userId);
  });
}

/**
 * Contre-proposition du destinataire : l'échange initial est clos (`countered`, exemplaire libéré) et
 * une nouvelle proposition part dans l'autre sens — il offre le souvenir demandé, contre `want`.
 * Tout ou rien : si la nouvelle proposition est refusée (pas de double libre…), l'échange initial reste en attente.
 * Rejeu (même `requestId`) : la contre-proposition déjà créée est renvoyée.
 */
function counter(userId, tradeId, { want, version = null, requestId = null } = {}, { nowMs = Date.now() } = {}) {
  _assertAccess(userId);
  const rid = requestId == null ? null : String(requestId).slice(0, 64);
  if (rid) {
    const prev = conn().prepare('SELECT * FROM souvenir_trades WHERE from_user = ? AND request_id = ? AND parent_id = ?').get(userId, rid, Number(tradeId));
    if (prev) return _tradeView(prev, userId);
  }
  expireTrades(nowMs);
  return db.runTransaction(() => {
    const tr = _pendingFor(tradeId, userId, 'to', version);
    const author = _user(tr.from_user);
    if (!author) throw new SouvenirError(404, 'Joueur introuvable.', 'no_user');
    _release(tr.id, tr.from_user); _setStatus(tr, 'countered', nowMs);
    return propose(userId, { to: author.username, offer: { eventId: tr.want_event, itemId: tr.want_item },
      want: want ?? { eventId: tr.offer_event, itemId: tr.offer_item }, requestId: rid, parentId: tr.id }, { nowMs });
  });
}

// ── Offres publiques (#93, retour du propriétaire du 19/12/2026, issuecomment-7867788307) ──────────────────────────
//
// « La recherche par pseudo obligatoire est inadaptée : les joueurs ne connaissent pas la communauté. » Une offre publique
// est un échange 1 contre 1 SANS destinataire (to_user = 0, is_public = 1) : même moteur que l'échange privé — l'exemplaire
// offert est réservé dès la publication, le dernier exemplaire ne part jamais, les limites anti-spam (propositions en
// attente, échanges par 24 h, expiration) sont PARTAGÉES avec les échanges privés, annulation/expiration/arrêt d'urgence
// libèrent la réserve. Le premier joueur éligible qui accepte devient le destinataire dans la transaction du transfert :
// une seule acceptation concurrente réussit, les suivantes reçoivent `not_pending`. Jamais de pièces (#124 hors périmètre).

/** Publie une offre : `fromId` offre UN double de `offer` contre UN double de `want`, à n'importe quel joueur éligible. */
function publishOffer(fromId, { offer, want, requestId = null } = {}, { nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(fromId, { s });
  const o = _type(offer, 'Souvenir offert'), w = _type(_unmask(want), 'Souvenir demandé');
  if (_typeKey(o) === _typeKey(w)) throw new SouvenirError(400, 'Échange d\'un souvenir contre le même souvenir : refusé.', 'same_type');
  // Carte recherchée : mêmes règles que la liste proposée (jamais un souvenir à venir, en brouillon ou retiré). Aucun double
  // disponible n'est exigé (#175) : l'offre attend qu'un joueur en obtienne un.
  if (!_wantAllowed(fromId, w, nowMs)) throw new SouvenirError(404, 'Souvenir demandé : souvenir introuvable.');
  const rid = requestId == null ? null : String(requestId).slice(0, 64);
  expireTrades(nowMs);
  return db.runTransaction(() => {
    if (rid) {
      const prev = conn().prepare('SELECT * FROM souvenir_trades WHERE from_user = ? AND request_id = ?').get(fromId, rid);
      if (prev) return _tradeView(prev, fromId);
    }
    _assertEligible(fromId, 'Vous', nowMs);
    const pending = conn().prepare("SELECT COUNT(*) AS n FROM souvenir_trades WHERE from_user = ? AND status = 'pending'").get(fromId).n;
    if (pending >= s.trade_max_pending) throw new SouvenirError(429, 'Trop de propositions en attente.', 'too_many_pending');
    if (conn().prepare(`SELECT 1 FROM souvenir_trades WHERE from_user = ? AND is_public = 1 AND status = 'pending'
        AND offer_event = ? AND offer_item = ? AND want_event = ? AND want_item = ?`).get(fromId, o.eventId, o.itemId, w.eventId, w.itemId)) {
      throw new SouvenirError(409, 'Cette offre est déjà publiée.', 'duplicate_pending');
    }
    const copy = _freeCopy(fromId, o);
    if (!copy) throw new SouvenirError(409, 'Aucun double libre de ce souvenir à offrir.', 'no_free_copy');
    const at = _iso(nowMs);
    const r = conn().prepare(`INSERT INTO souvenir_trades (from_user, to_user, offer_event, offer_item, offer_copy_id, want_event, want_item,
        request_id, created_at, expires_at, updated_at, is_public) VALUES (?,0,?,?,?,?,?,?,?,?,?,1)`)
      .run(fromId, o.eventId, o.itemId, copy.id, w.eventId, w.itemId, rid, at, _iso(nowMs + s.trade_ttl_hours * 3_600_000), at);
    const u = conn().prepare('UPDATE souvenir_copies SET trade_id = ? WHERE id = ? AND user_id = ? AND trade_id IS NULL').run(r.lastInsertRowid, copy.id, fromId);
    if (u.changes !== 1) throw new SouvenirError(409, 'Exemplaire déjà réservé.', 'race');
    _copyLog(copy.id, 'reserve', { from: fromId, tradeId: r.lastInsertRowid, details: { public: true } });
    _bump(fromId);
    return _tradeView(_get(r.lastInsertRowid), fromId);
  });
}

/**
 * Acceptation directe d'une offre publique par `userId` : il devient le destinataire et l'échange se fait dans la même
 * transaction (mêmes contrôles que accept). Deux acceptations simultanées : une seule réussit (`to_user = 0` exigé).
 */
function acceptOffer(userId, tradeId, { version = null, nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(userId, { s });
  let closed = null;
  expireTrades(nowMs);
  const res = db.runTransaction(() => {
    const tr0 = _get(Number(tradeId));
    if (!tr0 || !tr0.is_public) throw new SouvenirError(404, 'Offre introuvable.', 'no_trade');
    if (tr0.from_user === userId) throw new SouvenirError(400, 'Échange avec soi-même : refusé.', 'self_trade');
    if (tr0.status !== 'pending' || tr0.to_user !== 0) throw new SouvenirError(409, 'Cette offre n\'est plus disponible.', 'not_pending');
    if (version != null && Number(version) !== tr0.version) throw new SouvenirError(409, 'Offre modifiée entre-temps : rechargez.', 'stale');
    const taken = conn().prepare("UPDATE souvenir_trades SET to_user = ? WHERE id = ? AND is_public = 1 AND status = 'pending' AND to_user = 0").run(userId, tr0.id);
    if (taken.changes !== 1) throw new SouvenirError(409, 'Cette offre n\'est plus disponible.', 'not_pending');
    const out = _complete(_get(tr0.id), userId, s, nowMs);
    if (out && out.closed) {
      conn().prepare('UPDATE souvenir_trades SET to_user = 0 WHERE id = ?').run(tr0.id);
      closed = out.closed; return null;
    }
    return out;
  });
  if (closed) throw closed;
  return res;
}

/**
 * Offres publiques en attente des AUTRES joueurs (auteur éligible), décrites pour le demandeur : `compatible` (il a un
 * double libre de la carte recherchée), `newForMe` (il ne possède pas encore la carte offerte). Seul le pseudo de
 * l'auteur est montré (déjà public au classement) : aucune donnée privée. Compatibles et nouvelles d'abord.
 */
function publicOffers(viewerId, { nowMs = Date.now(), limit = 100 } = {}) {
  const s = settings();
  _assertAccess(viewerId, { s });
  expireTrades(nowMs);
  const mine = inventory(viewerId).items;
  const cache = new Map(), okAuthor = new Map();
  const authorOk = uid => {
    if (!okAuthor.has(uid)) okAuthor.set(uid, tradeAccess(uid, s).allowed && eligibility(uid, nowMs).ok);
    return okAuthor.get(uid);
  };
  const rows = conn().prepare("SELECT * FROM souvenir_trades WHERE is_public = 1 AND status = 'pending' AND to_user = 0 AND from_user <> ? AND expires_at > ? ORDER BY id DESC LIMIT 300")
    .all(viewerId, _iso(nowMs));
  const offers = [];
  for (const tr of rows) {
    if (!authorOk(tr.from_user)) continue;
    const v = _tradeView(tr, viewerId, cache);
    if (!v.offer.tradable || !v.want.tradable) continue;
    const want = mine[`${tr.want_event}/${tr.want_item}`];
    offers.push({ ...v, compatible: !!(want && want.tradeable >= 1), newForMe: !(mine[`${tr.offer_event}/${tr.offer_item}`]?.qty > 0),
      iHave: mine[`${tr.offer_event}/${tr.offer_item}`]?.qty ?? 0 });
  }
  offers.sort((a, b) => (b.compatible - a.compatible) || (b.newForMe - a.newForMe) || (b.id - a.id));
  const lim = Math.max(1, Math.min(200, limit));
  return { offers: offers.slice(0, lim), wantable: wantable(viewerId, { nowMs, cache, mine, authorOk }), counts: { all: offers.length, compatible: offers.filter(o => o.compatible).length,
    missing: offers.filter(o => o.newForMe).length, compatibleMissing: offers.filter(o => o.compatible && o.newForMe).length } };
}

/**
 * Cartes qu'on peut chercher dans une offre publique (#175) : TOUTES les cartes publiées des événements mensuels publics
 * déjà commencés, qu'un double existe ou non, plus celles que le demandeur possède ou qui circulent déjà. Rien d'un mois à
 * venir, d'un brouillon ni d'une carte retirée jamais obtenue. Avant #175, seules les cartes ayant un double quelque part
 * étaient listées : tant que tous les doubles appartenaient au demandeur, aucune carte manquante n'apparaissait.
 * `iHave` : quantité possédée (0 → identité masquée) ; `available` : un AUTRE joueur éligible en a un double libre.
 */
function wantable(viewerId, { nowMs = Date.now(), cache = new Map(), mine = inventory(viewerId).items, authorOk = null } = {}) {
  const s = settings();
  const ok = authorOk || (uid => tradeAccess(uid, s).allowed && eligibility(uid, nowMs).ok);
  const keys = new Set(Object.keys(mine));
  for (const { id } of conn().prepare("SELECT id FROM monthly_events WHERE status = 'scheduled' AND audience = 'public' AND starts_at <= ?").all(_iso(nowMs))) {
    if (_started(id, nowMs, cache)) for (const it of _published(cache.get(id))) keys.add(`${id}/${it.id}`);
  }
  const available = new Set();
  for (const r of conn().prepare(`SELECT c.event_id, c.item_id, c.user_id, COUNT(*) - SUM(c.trade_id IS NOT NULL) - 1
      + EXISTS (SELECT 1 FROM monthly_event_finds f WHERE f.user_id = c.user_id AND f.event_id = c.event_id AND f.item_id = c.item_id) AS free
      FROM souvenir_copies c GROUP BY c.event_id, c.item_id, c.user_id`).all()) {
    const k = `${r.event_id}/${r.item_id}`;
    keys.add(k);
    if (r.user_id !== viewerId && r.free >= 1 && !available.has(k) && ok(r.user_id)) available.add(k);
  }
  const out = [];
  for (const k of keys) {
    const [eventId, itemId] = k.split('/');
    const info = typeInfo(eventId, itemId, cache);
    if (!info.tradable || !_started(eventId, nowMs, cache)) continue;
    const iHave = mine[k]?.qty ?? 0;
    const no = _published(cache.get(eventId)).findIndex(i => i.id === itemId) + 1 || null;
    out.push({ ...(iHave ? { ...info, no } : _masked(info, cache)), iHave, available: available.has(k) });
  }
  // Manquantes d'abord, celles qu'un joueur peut donner tout de suite en tête, puis mois récent et ordre du catalogue
  return out.sort((a, b) => (Number(a.iHave > 0) - Number(b.iHave > 0)) || (b.available - a.available)
    || (b.month || '').localeCompare(a.month || '') || ((a.no ?? 999) - (b.no ?? 999)) || a.itemId.localeCompare(b.itemId));
}
/** La carte `w` peut-elle être recherchée par ce joueur ? (mêmes règles que `wantable`, sans calcul de disponibilité) */
function _wantAllowed(userId, w, nowMs) {
  const cache = new Map();
  if (!_started(w.eventId, nowMs, cache)) return false;
  const ev = cache.get(w.eventId);
  if (ev.status === 'scheduled' && _published(ev).some(i => i.id === w.itemId)) return true;
  return _owns(userId, w.eventId, w.itemId) || !!conn().prepare('SELECT 1 FROM souvenir_copies WHERE event_id = ? AND item_id = ? LIMIT 1').get(w.eventId, w.itemId);
}
function _started(eventId, nowMs, cache = new Map()) {
  if (!cache.has(eventId)) { let ev = null; try { ev = require('./monthlyEvents').getEvent(eventId); } catch (_) { ev = null; } cache.set(eventId, ev); }
  const ms = Date.parse(String(cache.get(eventId)?.startsAt || ''));
  return Number.isFinite(ms) && ms <= nowMs;
}

/**
 * Partenaires suggérés sans saisie : joueurs ayant accès et pouvant échanger, qui ont au moins un double libre d'une
 * carte que le demandeur n'a PAS encore. Classés par intérêt mutuel (cartes nouvelles pour moi, puis pour eux).
 * Renvoie seulement pseudo + compteurs (aucune donnée privée).
 */
function suggestPartners(viewerId, { nowMs = Date.now(), limit = 6 } = {}) {
  const s = settings();
  _assertAccess(viewerId, { s });
  const mine = inventory(viewerId).items;
  const myTradeable = Object.values(mine).filter(it => it.tradeable >= 1).map(it => `${it.eventId}/${it.itemId}`);
  const cands = conn().prepare("SELECT DISTINCT user_id FROM souvenir_copies WHERE user_id <> ? AND trade_id IS NULL AND origin = 'duplicate' LIMIT 500").all(viewerId);
  const cache = new Map();
  const out = [];
  for (const { user_id: uid } of cands) {
    if (!tradeAccess(uid, s).allowed || !eligibility(uid, nowMs).ok) continue;
    const cards = tradeableCards(uid, cache);
    const newForMe = cards.filter(c => !(mine[`${c.eventId}/${c.itemId}`]?.qty > 0)).length;
    if (!newForMe) continue;
    const theirs = inventory(uid).items;
    const newForThem = myTradeable.filter(k => !(theirs[k]?.qty > 0)).length;
    const u = _user(uid);
    if (!u) continue;
    out.push({ username: u.username, newForMe, newForThem, tradeable: cards.reduce((n, c) => n + c.tradeable, 0) });
  }
  out.sort((a, b) => (Math.min(b.newForMe, b.newForThem) - Math.min(a.newForMe, a.newForThem)) || (b.newForMe - a.newForMe) || a.username.localeCompare(b.username));
  return { players: out.slice(0, Math.max(1, Math.min(20, limit))) };
}

function listTrades(userId, { nowMs = Date.now(), limit = 50 } = {}) {
  expireTrades(nowMs);
  const cache = new Map();
  return conn().prepare('SELECT * FROM souvenir_trades WHERE from_user = ? OR to_user = ? ORDER BY id DESC LIMIT ?')
    .all(userId, userId, Math.max(1, Math.min(100, limit))).map(tr => _tradeView(tr, userId, cache));
}

/** Notifications d'échanges non confirmées (plus anciennes d'abord), avec l'échange concerné. */
function notices(userId, { limit = 20 } = {}) {
  const cache = new Map();
  return conn().prepare('SELECT * FROM souvenir_trade_notices WHERE user_id = ? AND seen_at IS NULL ORDER BY id LIMIT ?').all(userId, limit).map(n => {
    const tr = _get(n.trade_id);
    return { id: n.id, kind: n.kind, at: n.created_at, trade: tr ? _tradeView(tr, userId, cache) : null };
  });
}
/** Le client a affiché les notifications (toast + historique #26) : jusqu'à `upToId` compris (toutes si absent). */
function markNoticesSeen(userId, upToId = null) {
  const at = _iso(Date.now());
  const r = upToId == null
    ? conn().prepare('UPDATE souvenir_trade_notices SET seen_at = ? WHERE user_id = ? AND seen_at IS NULL').run(at, userId)
    : conn().prepare('UPDATE souvenir_trade_notices SET seen_at = ? WHERE user_id = ? AND seen_at IS NULL AND id <= ?').run(at, userId, Number(upToId) || 0);
  return r.changes;
}

/** Doubles échangeables d'un joueur (types d'événements mensuels publics, quantité − 1 − réservés ≥ 1), décrits. */
function tradeableCards(userId, cache = new Map()) {
  const out = [];
  for (const it of Object.values(inventory(userId).items)) {
    if (it.tradeable < 1) continue;
    const info = typeInfo(it.eventId, it.itemId, cache);
    if (!info.tradable) continue;
    out.push({ ...info, qty: it.qty, tradeable: it.tradeable, reserved: it.reserved });
  }
  return out.sort((a, b) => (a.month || '').localeCompare(b.month || '') || a.itemId.localeCompare(b.itemId));
}

/**
 * Vue joueur de l'onglet « Échanges » : accès, conditions, limites, mes doubles (y compris réservés), échanges
 * reçus/envoyés en attente, historique, notifications non lues. 403 si le compte n'a pas accès.
 */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const s = settings();
  const access = _assertAccess(userId, { s });
  const cache = new Map();
  const trades = listTrades(userId, { nowMs });
  const my = [];
  for (const it of Object.values(inventory(userId).items)) {
    if (it.qty < 2) continue;
    const info = typeInfo(it.eventId, it.itemId, cache);
    if (!info.tradable) continue;
    my.push({ ...info, qty: it.qty, tradeable: it.tradeable, reserved: it.reserved });
  }
  const since = _iso(nowMs - 86_400_000);
  const done24h = conn().prepare("SELECT COUNT(*) AS n FROM souvenir_trades WHERE status = 'completed' AND (from_user = ? OR to_user = ?) AND updated_at > ?").get(userId, userId, since).n;
  return {
    access: { public: access.public, reason: access.reason },
    eligibility: eligibility(userId, nowMs),
    limits: { ttlHours: s.trade_ttl_hours, dailyMax: s.trade_daily_max, maxPending: s.trade_max_pending, done24h,
      pendingSent: trades.filter(t => t.status === 'pending' && t.mine).length },
    myCards: my.sort((a, b) => (a.month || '').localeCompare(b.month || '') || a.itemId.localeCompare(b.itemId)),
    trades,
    notices: notices(userId),
  };
}

/**
 * Recherche d'un joueur par début de pseudo (2 caractères au moins), parmi les comptes qui ont accès aux échanges.
 * Ne renvoie que le pseudo, s'il peut échanger (sans le détail des conditions) et son nombre de doubles échangeables.
 */
function searchPlayers(viewerId, q, { nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(viewerId, { s });
  const needle = String(q ?? '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24);
  if (needle.length < 2) return { players: [] };
  const like = `${needle.replace(/[\\%_]/g, c => `\\${c}`)}%`;
  const rows = conn().prepare(`SELECT id, username FROM users WHERE username LIKE ? ESCAPE '\\' AND id <> ? AND ${db.NOT_QA('id')} ORDER BY length(username), username LIMIT 30`).all(like, viewerId);
  const players = [];
  for (const u of rows) {
    if (!tradeAccess(u.id, s).allowed) continue;
    const cards = tradeableCards(u.id);
    const canTrade = eligibility(u.id, nowMs).ok;
    const tradeable = cards.reduce((n, c) => n + c.tradeable, 0);
    // Raison concise et non privée (#93, 19/12) : jamais le détail des conditions (ancienneté, blocs, suspension).
    players.push({ username: u.username, canTrade, tradeable, types: cards.length, reason: !canTrade ? 'not_eligible' : (!tradeable ? 'no_doubles' : null) });
    if (players.length >= 8) break;
  }
  return { players };
}

/** Doubles échangeables d'un joueur précis (pseudo exact), avec ce que le demandeur possède déjà de chaque type. */
function playerCards(viewerId, username, { nowMs = Date.now() } = {}) {
  const s = settings();
  _assertAccess(viewerId, { s });
  const u = conn().prepare(`SELECT id, username FROM users WHERE username = ? AND ${db.NOT_QA('id')}`).get(String(username ?? '').trim().toLowerCase());
  if (!u || u.id === viewerId || !tradeAccess(u.id, s).allowed) throw new SouvenirError(404, 'Joueur introuvable.', 'no_user');
  const mine = inventory(viewerId).items;
  const cards = tradeableCards(u.id).map(c => ({ ...c, iHave: mine[`${c.eventId}/${c.itemId}`]?.qty ?? 0 }));
  return { username: u.username, canTrade: eligibility(u.id, nowMs).ok, cards };
}

/**
 * Retour arrière admin d'un échange conclu : chaque exemplaire revient à son propriétaire précédent,
 * seulement s'il est toujours chez le receveur et libre (sinon refus, rien n'est modifié).
 */
function adminRollback(tradeId, { reason = '', nowMs = Date.now() } = {}) {
  return db.runTransaction(() => {
    const tr = _get(Number(tradeId));
    if (!tr) throw new SouvenirError(404, 'Échange introuvable.');
    if (tr.status !== 'completed') throw new SouvenirError(409, 'Seul un échange conclu peut être annulé.');
    const at = _iso(nowMs);
    const a = conn().prepare('UPDATE souvenir_copies SET user_id = ?, owner_since = ? WHERE id = ? AND user_id = ? AND trade_id IS NULL').run(tr.from_user, at, tr.offer_copy_id, tr.to_user);
    const b = conn().prepare('UPDATE souvenir_copies SET user_id = ?, owner_since = ? WHERE id = ? AND user_id = ? AND trade_id IS NULL').run(tr.to_user, at, tr.want_copy_id, tr.from_user);
    if (a.changes !== 1 || b.changes !== 1) throw new SouvenirError(409, 'Exemplaires déjà déplacés ou réservés : retour arrière impossible, rien n\'a changé.', 'moved');
    _setStatus(tr, 'rolled_back', nowMs);
    _copyLog(tr.offer_copy_id, 'rollback', { from: tr.to_user, to: tr.from_user, tradeId: tr.id, details: { reason: String(reason).slice(0, 200) } });
    _copyLog(tr.want_copy_id, 'rollback', { from: tr.from_user, to: tr.to_user, tradeId: tr.id, details: { reason: String(reason).slice(0, 200) } });
    _bump(tr.from_user); _bump(tr.to_user);
    _adminLog('rollback', { tradeId: tr.id, reason: String(reason).slice(0, 200) });
    _notice(tr.from_user, tr.id, 'rolled_back'); _notice(tr.to_user, tr.id, 'rolled_back');
    return { trade: _tradeView(_get(tr.id), null) };
  });
}

/** Surveillance admin des échanges : derniers échanges (tous statuts), compteurs 24 h / 7 j, accès avant-première. */
function adminTrades({ status = null, limit = 50, nowMs = Date.now() } = {}) {
  const c = conn();
  const lim = Math.max(1, Math.min(200, Number(limit) || 50));
  const rows = status ? c.prepare('SELECT * FROM souvenir_trades WHERE status = ? ORDER BY id DESC LIMIT ?').all(String(status), lim)
    : c.prepare('SELECT * FROM souvenir_trades ORDER BY id DESC LIMIT ?').all(lim);
  const cache = new Map();
  const by = (sql, ...a) => Object.fromEntries(c.prepare(sql).all(...a).map(r => [r.status, r.n]));
  let preview = null;
  try {
    const p = require('./previews').settings(PREVIEW_KEY);
    const names = ids => ids.map(id => _user(id)?.username ?? `#${id}`);
    preview = { mode: p.mode, privateIds: p.privateIds, pilotIds: p.pilotIds, privateNames: names(p.privateIds), pilotNames: names(p.pilotIds) };
  } catch (_) { preview = null; }
  const s = settings();
  return {
    settings: s,
    preview,
    eligibleAccounts: (() => { try { return c.prepare('SELECT id FROM users ORDER BY id LIMIT 5000').all().filter(u => eligibility(u.id, nowMs).ok).length; } catch (_) { return null; } })(),
    accounts: c.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    holders: c.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM souvenir_copies').get().n,
    counts: { last24h: by('SELECT status, COUNT(*) AS n FROM souvenir_trades WHERE updated_at > ? GROUP BY status', _iso(nowMs - 86_400_000)),
      last7d: by('SELECT status, COUNT(*) AS n FROM souvenir_trades WHERE updated_at > ? GROUP BY status', _iso(nowMs - 7 * 86_400_000)),
      total: by('SELECT status, COUNT(*) AS n FROM souvenir_trades GROUP BY status') },
    trades: rows.map(tr => {
      const v = _tradeView(tr, null, cache);
      return { id: v.id, status: v.status, public: v.public, from: v.from, to: v.to, fromId: tr.from_user, toId: tr.to_user,
        offer: `${v.offer.eventId}/${v.offer.itemId}`, offerName: v.offer.names?.fr ?? v.offer.itemId,
        want: `${v.want.eventId}/${v.want.itemId}`, wantName: v.want.names?.fr ?? v.want.itemId,
        offerCopyId: tr.offer_copy_id, wantCopyId: tr.want_copy_id, parentId: tr.parent_id,
        createdAt: tr.created_at, updatedAt: tr.updated_at, expiresAt: tr.expires_at };
    }),
    log: c.prepare("SELECT id, at, copy_id, action, from_user, to_user, trade_id FROM souvenir_copy_log WHERE action IN ('reserve','release','transfer','rollback','release_orphan') ORDER BY id DESC LIMIT 40").all(),
  };
}

// ── Contrôles et vue admin ────────────────────────────────────────────────────

/**
 * Audit d'intégrité (lecture seule) : réservations orphelines, exemplaire en double avec sa propre
 * découverte… Doit toujours renvoyer des listes vides.
 */
function audit() {
  const c = conn();
  return {
    orphanReservations: c.prepare(`SELECT c.id FROM souvenir_copies c LEFT JOIN souvenir_trades t ON t.id = c.trade_id
        WHERE c.trade_id IS NOT NULL AND (t.id IS NULL OR t.status <> 'pending' OR t.from_user <> c.user_id)`).all().map(r => r.id),
    pendingWithoutReservation: c.prepare(`SELECT t.id FROM souvenir_trades t LEFT JOIN souvenir_copies c ON c.id = t.offer_copy_id AND c.trade_id = t.id
        WHERE t.status = 'pending' AND c.id IS NULL`).all().map(r => r.id),
    overMinted: c.prepare(`SELECT first_owner_id AS u, event_id AS e, item_id AS i, COUNT(*) AS n FROM souvenir_copies WHERE origin = 'duplicate'
        GROUP BY 1, 2, 3 HAVING n > ${HARD_MAX_COPIES - 1}`).all(),
  };
}

function adminView() {
  const c = conn();
  const count = (sql, ...a) => c.prepare(sql).get(...a).n;
  const s = settings();
  const def = defaultRule(s);
  // Doubles par événement (exemplaires créés, joueurs concernés) et simulation 7 / 31 jours du barème
  // par défaut sur les événements publics en cours ou à venir (lecture seule, 2 000 joueurs simulés).
  const me = require('./monthlyEvents');
  const perEvent = c.prepare(`SELECT event_id, COUNT(*) AS copies, COUNT(DISTINCT user_id) AS holders,
      SUM(CASE WHEN origin = 'duplicate' THEN 1 ELSE 0 END) AS minted, MAX(created_at) AS last_at FROM souvenir_copies GROUP BY event_id`).all();
  const nowIso = _iso(Date.now());
  const simulations = [];
  if (def) {
    for (const r of c.prepare("SELECT id FROM monthly_events WHERE status = 'scheduled' AND audience = 'public' AND ends_at > ? ORDER BY starts_at LIMIT 2").all(nowIso)) {
      const ev = me.getEvent(r.id);
      if (!ev) continue;
      const sims = [7, 31].map(days => simulateDuplicates(ev, { players: 2000, factor: def.factor, maxCopies: def.maxCopies, days }));
      simulations.push({ eventId: ev.id, icon: ev.icon, name: ev.names?.fr ?? ev.id, items: sims[0].items, week: sims[0].profiles, month: sims[1].profiles });
    }
  }
  return {
    settings: s,
    defaultRule: def,
    maxDupsPerSave: MAX_DUPS_PER_SAVE,
    perEvent,
    simulations,
    rules: listRules(),
    totals: {
      discoveries: count('SELECT COUNT(*) AS n FROM monthly_event_finds'),
      extraCopies: count('SELECT COUNT(*) AS n FROM souvenir_copies'),
      reserved: count('SELECT COUNT(*) AS n FROM souvenir_copies WHERE trade_id IS NOT NULL'),
      tradesPending: count("SELECT COUNT(*) AS n FROM souvenir_trades WHERE status = 'pending'"),
      tradesCompleted: count("SELECT COUNT(*) AS n FROM souvenir_trades WHERE status = 'completed'"),
    },
    audit: audit(),
    recent: c.prepare('SELECT id, at, action, details FROM souvenir_admin_log ORDER BY id DESC LIMIT 20').all().map(r => ({ ...r, details: J(r.details, null) })),
  };
}

// ── Simulation des doubles (aucune écriture) ──────────────────────────────────

/** PRNG déterministe (mulberry32) : simulation reproductible. */
function _prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Tirage géométrique : rang (≥ 1) du premier succès de probabilité p, Infinity si p = 0. */
const _geom = (p, r) => (p > 0 ? Math.ceil(Math.log(1 - r()) / Math.log1p(-p)) || 1 : Infinity);

/** Profils de joueurs : part de la population, blocs validés par jour, profondeur retenue. */
const PROFILES = [
  { key: 'occasionnel', share: 0.5, blocksPerDay: 100, depth: 8, days: 10 },
  { key: 'regulier', share: 0.3, blocksPerDay: 300, depth: 25, days: 20 },
  { key: 'assidu', share: 0.15, blocksPerDay: 800, depth: 50, days: 28 },
  { key: 'acharne', share: 0.05, blocksPerDay: 2000, depth: 80, days: 30 },
];

/**
 * Simule `players` joueurs (répartis selon PROFILES) sur un événement, avec un barème de doubles :
 * { factor, maxCopies } (même règle pour tous les objets, sinon `byRarity`). Probabilité par bloc
 * = chance de l'objet × part des blocs éligibles (monthlyEvents.simulate). Renvoie par profil : types
 * distincts trouvés, doubles obtenus, part des joueurs ayant au moins un double échangeable, part
 * ayant la collection complète, exemplaires au total (pour borner l'inventaire).
 */
function simulateDuplicates(ev, { players = 10_000, factor = 0, maxCopies = 1, byRarity = null, seed = 93, profiles = PROFILES, days = null } = {}) {
  const me = require('./monthlyEvents');
  const r = _prng(seed);
  const items = ev.items.filter(i => i.enabled !== false && !i.proposal);
  const pCache = new Map();
  const pOf = depth => {
    if (!pCache.has(depth)) pCache.set(depth, me.simulate({ ...ev, items }, { depth, blocksPerDay: 1 }).items.map(x => x.perBlock));
    return pCache.get(depth);
  };
  const out = [];
  for (const pr of profiles) {
    const n = Math.max(1, Math.round(players * pr.share));
    const ps = pOf(pr.depth);
    const blocks = pr.blocksPerDay * (days ?? pr.days);
    let distinct = 0, dups = 0, withDup = 0, complete = 0, maxCopiesSeen = 0;
    const dist = [];
    for (let k = 0; k < n; k++) {
      let d = 0, du = 0;
      items.forEach((it, idx) => {
        const rule = byRarity?.[it.rarity] ?? { factor, maxCopies };
        const t = _geom(ps[idx], r);
        if (t > blocks) return;
        d += 1;
        let left = blocks - t, got = 0;
        const pd = ps[idx] * rule.factor;
        while (got < rule.maxCopies - 1) { const g = _geom(pd, r); if (g > left) break; left -= g; got += 1; }
        du += got;
        if (got + 1 > maxCopiesSeen) maxCopiesSeen = got + 1;
      });
      distinct += d; dups += du; if (du > 0) withDup += 1; if (d === items.length) complete += 1;
      dist.push(d);
    }
    dist.sort((a, b) => a - b);
    out.push({ profile: pr.key, players: n, blocks, depth: pr.depth,
      avgDistinct: Math.round(distinct / n * 10) / 10, medianDistinct: dist[Math.floor(n / 2)],
      avgDuplicates: Math.round(dups / n * 10) / 10, withDuplicatePct: Math.round(withDup / n * 1000) / 10,
      completePct: Math.round(complete / n * 1000) / 10, maxCopiesSeen });
  }
  return { items: items.length, factor, maxCopies, byRarity, days, profiles: out };
}

module.exports = {
  SouvenirError, SETTINGS_DEFAULT, MAX_DUPS_PER_SAVE, HARD_MAX_COPIES, PROFILES,
  OWNER_DECISIONS, applyOwnerDecisions, defaultRule,
  init, settings, updateSettings, duplicatesEnabled, tradesEnabled,
  listRules, setRule, dupPlanFor, mintDuplicate, extraTypes,
  inventory, inventoryVersion, quantities, eligibility, tradeAccess, typeInfo, PREVIEW_KEY,
  propose, accept, decline, cancel, counter, listTrades, expireTrades, adminRollback, adminTrades,
  notices, markNoticesSeen, tradeableCards, playerView, searchPlayers, playerCards,
  publishOffer, acceptOffer, publicOffers, suggestPartners, wantable,
  audit, adminView, simulateDuplicates,
};
