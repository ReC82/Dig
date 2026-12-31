'use strict';
/**
 * rage.js — Mode Rage manuel, potions Rage I/II/III et récompenses rétroactives de profondeur (#166, GO de
 * développement / recette du propriétaire du 24/12/2026 + décision complémentaire « classement et animation »).
 *
 * Règles (vérifiées par test/rage-166.test.js) :
 *   - JAUGE : chaque frappe manuelle humaine à pleine puissance qui consomme une charge normale (#71, ni coup émoussé,
 *     ni coup gratuit de la pioche économe, ni coup bridé/suspect, ni Auto-Dig/bombe) incrémente le compteur client
 *     `stats.rageHits` ; le SERVEUR n'accepte que l'écart depuis la sauvegarde précédente, borné par la cadence
 *     maximale (max_effective_cps × durée réelle, fenêtre ≤ 120 s) et ignoré pendant une Rage active (pas de
 *     recharge pendant l'effet). Jauge plafonnée au seuil (500 frappes d'origine, 400 depuis la décision #207), persistante (compte, appareils,
 *     saisons), jamais dépensée ni déchargée automatiquement.
 *   - ACTIVATION volontaire (« Activer la rage », jauge pleine) : la jauge est consommée une fois, Rage de 30 s
 *     (durée serveur). Extension VIP (45 s) seulement si un droit VIP RÉEL est actif ET le réglage la prévoit ; la
 *     portion au-delà des 30 s communes n'est jamais classée. POTIONS (stock serveur, 45/60/90 s) : même moteur, la
 *     jauge n'est pas touchée, destructions classées (propriétaire, 26/12/2026) mais jamais d'œuf fossile. Jamais deux Rages en
 *     même temps (rien n'est consommé si une Rage est active), pas de cumul ni de renouvellement automatique.
 *     Potions JAMAIS achetables (propriétaire, 25/12/2026 : ni pièces, gemmes, fragments, argent réel, boutique ou VIP) :
 *     origines = palier de profondeur, outil de recette admin (contrainte CHECK de potion_ledger.kind), ou fabrication à l'Atelier
 *     d'alchimie avec des ressources d'expédition et de culture (#228, ragePotionCraft.js, journal potion_crafts).
 *   - DESTRUCTION : pendant la Rage, maintien continu de 3 s sur le bloc courant (coffres compris). Le serveur
 *     horodate le début du maintien (/hold) et refuse la destruction (/break) avant 3 s réelles, après l'expiration,
 *     sur un autre bloc, sur un bloc déjà détruit (bombe ou Rage : index unique), pendant un duel ou une vérification
 *     anti-bot. Une destruction par maintien (le maintien est effacé). Le client applique ensuite le moteur NORMAL
 *     (pièces, coffre ouvert une seule fois avec le tirage déterministe du bloc, matériau, +1 m) — aucun second tirage.
 *   - CLASSEMENT (décisions du 24/12 et du 26/12) : une destruction de la Rage NATURELLE dans sa portion commune (≤ 30 s) ou
 *     d'une POTION crédite exactement UN bloc manuel classé (allocation consommée une fois par seasons.processAntiCheat, sans
 *     clic artificiel, sans rétro-crédit). Extension VIP : non classée. `ranked` n'autorise JAMAIS seul un œuf : la source
 *     (`gauge` / `potion`) est contrôlée à part (creatures._rageEligible). Jamais compté comme fini à la main (#163 : premier œuf exclu) ; œufs fossilisés (#177, décision du 25/12) : une
 *     destruction de Rage naturelle classée d'un bloc naturel compte pour le MÊME jet fossile (creatures._rageEligible).
 *   - ANTI-BOT : chaque destruction réelle crédite une fois le mètre et les PV de son bloc (seaux #9, budgets #25/#77)
 *     comme une bombe (depthCredit, appelé par seasons.validateDepth). Pas de consommation de charge de pioche.
 *   - PALIERS DE PROFONDEUR : Rage I à 100 m, II à 250 m, III à 500 m (réglables). Preuve serveur = maximum des
 *     profondeurs RETENUES (season_rankings.max_depth, toutes saisons, et depth_tracking.accepted_depth). Rétroactif,
 *     une seule fois par palier et par compte (clé primaire), potion + marqueur + journal dans la même transaction.
 *   - PORTÉES (#131), deux drapeaux depuis le GO du 26/12/2026 : `rage` = Rage naturelle, publique (tous les inscrits) ;
 *     `rage_potions` = potions et paliers. `rage` OFF ferme tout ; `rage_potions` fermé : ni potion affichée, ni palier attribué, ni
 *     activation (stocks conservés). Depuis le 26/12/2026 (#139) : mode `test` = mine d'essai gratuite pour tous (ragePotionTest.js),
 *     potions RÉELLES fermées à tous, lody compris, stocks conservés ; public depuis #228 (GO du 28/12/2026). Privé/pilote : RÉEL pour les comptes listés. Invités : jamais.
 */

const db       = require('./db');
const previews = require('./previews');

const conn = () => db.getDb();
const KEY = 'rage';
const POTIONS_KEY = 'rage_potions';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;
const HOLD_TOLERANCE_MS = 80;          // gigue réseau admise entre /hold et /break (2,9 s refusé)
const MAX_WINDOW_SECS = 120;

const POTIONS = [
  { id: 'rage_1', tier: 1, icon: '🧪', names: { fr: 'Potion de Rage I', en: 'Rage Potion I', nl: 'Woededrank I', es: 'Poción de Furia I' } },
  { id: 'rage_2', tier: 2, icon: '🧪', names: { fr: 'Potion de Rage II', en: 'Rage Potion II', nl: 'Woededrank II', es: 'Poción de Furia II' } },
  { id: 'rage_3', tier: 3, icon: '🧪', names: { fr: 'Potion de Rage III', en: 'Rage Potion III', nl: 'Woededrank III', es: 'Poción de Furia III' } },
];
const POTION_BY_ID = new Map(POTIONS.map(p => [p.id, p]));
/** Potions rangées dans le même stock : celles de Rage, la Potion de Force (#242) et la Potion de Dextérité (#275), qui ne lancent jamais de Rage. */
const STOCKED = new Set([...POTION_BY_ID.keys(), 'force', 'dexterity']);

/** Barème de recette (proposé dans le ticket, non validé définitivement) : tout est réglable dans le panel. */
const DEFAULTS = {
  threshold: 500,          // frappes éligibles pour remplir la jauge (valeur d'origine ; −20 % = 400 par la décision #207)
  naturalSecs: 30,         // Rage naturelle commune (classée)
  vipSecs: 45,             // Rage naturelle avec droit VIP réel (portion > naturalSecs non classée)
  vipEnabled: false,       // extension VIP branchée ? (aucun VIP commercial : OFF par défaut)
  holdMs: 3000,            // maintien pour détruire un bloc
  potion1Secs: 45, potion2Secs: 60, potion3Secs: 90,
  milestone1: 100, milestone2: 250, milestone3: 500,
  potionsRanked: true,     // décision du propriétaire du 26/12/2026 (classées, jamais d'œuf fossile)
};
const LIMITS = {
  threshold: [10, 100_000], naturalSecs: [5, 600], vipSecs: [5, 900], holdMs: [1000, 10_000],
  potion1Secs: [5, 900], potion2Secs: [5, 900], potion3Secs: [5, 900],
  milestone1: [2, 1_000_000], milestone2: [2, 1_000_000], milestone3: [2, 1_000_000],
};
const BOOLS = new Set(['vipEnabled', 'potionsRanked']);

class RageError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS rage_settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS rage_state (
      user_id    INTEGER PRIMARY KEY,
      gauge      INTEGER NOT NULL DEFAULT 0 CHECK (gauge >= 0),
      hits_ref   INTEGER NOT NULL DEFAULT 0,
      hits_ms    INTEGER NOT NULL DEFAULT 0,
      total_hits INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS rage_sessions (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL,
      source          TEXT    NOT NULL CHECK (source IN ('gauge', 'potion')),
      item            TEXT,
      started_ms      INTEGER NOT NULL,
      ends_ms         INTEGER NOT NULL,
      ranked_until_ms INTEGER NOT NULL,
      vip             INTEGER NOT NULL DEFAULT 0,
      request_id      TEXT    NOT NULL,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rage_sessions_req ON rage_sessions (user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_rage_sessions_user ON rage_sessions (user_id, ends_ms);
    CREATE TRIGGER IF NOT EXISTS trg_rage_sessions_no_update BEFORE UPDATE ON rage_sessions
      BEGIN SELECT RAISE(ABORT, 'rage_sessions est en ajout seul (#166)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rage_sessions_no_delete BEFORE DELETE ON rage_sessions
      BEGIN SELECT RAISE(ABORT, 'rage_sessions est en ajout seul (#166)'); END;
    CREATE TABLE IF NOT EXISTS rage_holds (
      user_id    INTEGER PRIMARY KEY,
      session_id INTEGER NOT NULL,
      seed       INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      started_ms INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rage_breaks (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL,
      session_id      INTEGER NOT NULL,
      source          TEXT    NOT NULL,
      ranked          INTEGER NOT NULL CHECK (ranked IN (0, 1)),
      block_id        TEXT    NOT NULL,
      seed            INTEGER NOT NULL,
      seq             INTEGER NOT NULL,
      depth           INTEGER NOT NULL,
      hp_left         REAL,
      min_hp          REAL    NOT NULL DEFAULT 0,
      exact_hp        REAL,
      season_id       INTEGER,
      hold_ms         INTEGER NOT NULL,
      request_id      TEXT    NOT NULL,
      applied_ms      INTEGER,
      rank_applied_ms INTEGER,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rage_breaks_req ON rage_breaks (user_id, request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_rage_breaks_block ON rage_breaks (user_id, seed, seq);
    CREATE TRIGGER IF NOT EXISTS trg_rage_breaks_only_marks BEFORE UPDATE ON rage_breaks
      WHEN new.user_id IS NOT old.user_id OR new.session_id IS NOT old.session_id OR new.ranked IS NOT old.ranked
        OR new.seed IS NOT old.seed OR new.seq IS NOT old.seq OR new.depth IS NOT old.depth OR new.season_id IS NOT old.season_id
        OR (old.applied_ms IS NOT NULL AND new.applied_ms IS NOT old.applied_ms)
        OR (old.rank_applied_ms IS NOT NULL AND new.rank_applied_ms IS NOT old.rank_applied_ms)
      BEGIN SELECT RAISE(ABORT, 'rage_breaks est en ajout seul (#166)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rage_breaks_no_delete BEFORE DELETE ON rage_breaks
      BEGIN SELECT RAISE(ABORT, 'rage_breaks est en ajout seul (#166)'); END;
    CREATE TABLE IF NOT EXISTS potion_stock (
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, item)
    );
    CREATE TABLE IF NOT EXISTS potion_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      qty_after  INTEGER NOT NULL CHECK (qty_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('milestone', 'use', 'admin')),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_potion_ledger_ref ON potion_ledger (user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_potion_ledger_no_update BEFORE UPDATE ON potion_ledger
      BEGIN SELECT RAISE(ABORT, 'potion_ledger est en ajout seul (#166)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_potion_ledger_no_delete BEFORE DELETE ON potion_ledger
      BEGIN SELECT RAISE(ABORT, 'potion_ledger est en ajout seul (#166)'); END;
    CREATE TABLE IF NOT EXISTS rage_milestones (
      user_id     INTEGER NOT NULL,
      tier        INTEGER NOT NULL CHECK (tier IN (1, 2, 3)),
      threshold   INTEGER NOT NULL,
      proof_depth INTEGER NOT NULL,
      item        TEXT    NOT NULL,
      seen        INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, tier)
    );
    CREATE TRIGGER IF NOT EXISTS trg_rage_milestones_no_delete BEFORE DELETE ON rage_milestones
      BEGIN SELECT RAISE(ABORT, 'rage_milestones est en ajout seul (#166)'); END;
    CREATE TABLE IF NOT EXISTS rage_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_rage_audit_no_update BEFORE UPDATE ON rage_audit
      BEGIN SELECT RAISE(ABORT, 'rage_audit est en ajout seul (#166)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_rage_audit_no_delete BEFORE DELETE ON rage_audit
      BEGIN SELECT RAISE(ABORT, 'rage_audit est en ajout seul (#166)'); END;
  `);
  // #177 : bloc NATUREL (ni transmuté par une rune) au moment de la destruction — œufs fossilisés (Rage naturelle) ;
  // colonne ajoutée seulement (NULL pour les destructions antérieures = jamais éligibles)
  if (!conn().prepare('PRAGMA table_info(rage_breaks)').all().some(c => c.name === 'natural')) conn().exec('ALTER TABLE rage_breaks ADD COLUMN natural INTEGER');
}

// ── Réglages ─────────────────────────────────────────────────────────────────────

function settings() {
  const out = { ...DEFAULTS };
  let rows = [];
  try { rows = conn().prepare('SELECT key, value FROM rage_settings').all(); } catch (_) { rows = []; }
  for (const r of rows) {
    if (!(r.key in DEFAULTS)) continue;
    if (BOOLS.has(r.key)) out[r.key] = r.value === '1' || r.value === 'true';
    else { const n = Number(r.value); if (Number.isSafeInteger(n)) out[r.key] = n; }
  }
  return out;
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RageError(400, 'Réglages invalides.', 'bad_settings');
  const before = settings();
  const next = { ...before };
  for (const [k, v] of Object.entries(input)) {
    if (!(k in DEFAULTS)) throw new RageError(400, `Réglage inconnu : ${String(k).slice(0, 40)}.`, 'bad_key');
    if (BOOLS.has(k)) { if (typeof v !== 'boolean') throw new RageError(400, `${k} : vrai ou faux.`, 'bad_value'); next[k] = v; continue; }
    const n = Number(v);
    const [lo, hi] = LIMITS[k];
    if (!Number.isSafeInteger(n) || n < lo || n > hi) throw new RageError(400, `${k} : entier entre ${lo} et ${hi}.`, 'bad_value');
    next[k] = n;
  }
  if (!(next.milestone1 < next.milestone2 && next.milestone2 < next.milestone3)) throw new RageError(400, 'Paliers : 1 < 2 < 3.', 'bad_value');
  if (next.vipSecs < next.naturalSecs) throw new RageError(400, 'Durée VIP ≥ durée naturelle.', 'bad_value');
  const changes = {};
  for (const k of Object.keys(DEFAULTS)) if (next[k] !== before[k]) changes[k] = { from: before[k], to: next[k] };
  if (!Object.keys(changes).length) return { changed: false, settings: before };
  db.runTransaction(() => {
    const up = conn().prepare(`INSERT INTO rage_settings (key, value, updated_by) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = datetime('now')`);
    for (const k of Object.keys(changes)) up.run(k, BOOLS.has(k) ? (next[k] ? '1' : '0') : String(next[k]), actor);
    conn().prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)').run('settings', JSON.stringify(changes), actor);
  });
  return { changed: true, changes, settings: settings() };
}

const potionSecs = (s, tier) => s[`potion${tier}Secs`];
const milestoneOf = (s, tier) => s[`milestone${tier}`];

// ── Accès ────────────────────────────────────────────────────────────────────────

/** Drapeau `rage` (#131). Privé/pilote : RÉEL pour les comptes listés (recette propriétaire). null = fermé. */
function access(userId) {
  let a;
  try { a = previews.access(KEY, userId); } catch (_) { return null; }
  return a && a.allowed ? { reason: a.reason } : null;
}
function _potionReason(userId) {
  if (!access(userId)) return null;
  try { const a = previews.access(POTIONS_KEY, userId); return a.allowed ? a.reason : null; } catch (_) { return null; }
}
/** Potions RÉELLES et paliers : Rage ouverte ET drapeau `rage_potions` ouvert à ce compte, jamais en mode TEST (#139). */
function potionAccess(userId) { const r = _potionReason(userId); return r !== null && r !== 'test'; }
/** Mine d'essai des potions (ragePotionTest.js) : mode TEST seulement, même accès pour tous les inscrits. */
const potionTestAccess = userId => _potionReason(userId) === 'test';
function _must(userId) {
  const a = access(userId);
  if (!a) throw new RageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}
function _req(requestId) {
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new RageError(400, 'Clé de requête invalide.', 'bad_request_id');
  return req;
}

// ── Stock de potions ─────────────────────────────────────────────────────────────

function stockOf(userId) {
  const out = {};
  for (const r of conn().prepare('SELECT item, qty FROM potion_stock WHERE user_id = ? AND qty > 0').all(userId)) out[r.item] = r.qty;
  return out;
}
function _adjust(userId, item, delta, { kind, ref }) {
  const cur = conn().prepare('SELECT qty FROM potion_stock WHERE user_id = ? AND item = ?').get(userId, item)?.qty ?? 0;
  const qty = cur + delta;
  if (qty < 0) throw new RageError(409, 'Tu n\'as pas cette potion.', 'no_potion');
  conn().prepare(`INSERT INTO potion_stock (user_id, item, qty) VALUES (?, ?, ?)
    ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(userId, item, qty);
  conn().prepare('INSERT INTO potion_ledger (user_id, item, delta, qty_after, kind, ref) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, item, delta, qty, kind, ref);
  return qty;
}

/**
 * #228 — potions fabriquées ajoutées au stock, DANS la transaction de leur récupération (ragePotionCraft.collect, seul appelant) : le lot conclu
 * dans `potion_crafts` en est le journal. Rend le stock obtenu.
 */
function addCrafted(userId, item, qty) {
  if (!STOCKED.has(item) || !Number.isSafeInteger(qty) || qty < 1) throw new RageError(400, 'Potion inconnue.', 'not_potion');
  conn().prepare(`INSERT INTO potion_stock (user_id, item, qty) VALUES (?, ?, ?)
    ON CONFLICT(user_id, item) DO UPDATE SET qty = qty + excluded.qty, updated_at = datetime('now')`).run(userId, item, qty);
  return stockOf(userId)[item];
}

/** #242 : une potion bue hors du moteur Rage, dans la transaction de son effet. */
const consume = (userId, item, ref) => _adjust(userId, item, -1, { kind: 'use', ref });

// ── Sauvegarde / bloc courant ───────────────────────────────────────────────────

function _saveData(userId) {
  const s = db.getUserSave(userId);
  if (!s) return null;
  try { const d = JSON.parse(s.data); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; } catch (_) { return null; }
}
function _currentBlock(data) {
  const b = data?.block;
  const seed = data?.blockSeed;
  if (!b || typeof b !== 'object' || !Number.isSafeInteger(seed) || seed <= 0) return null;
  if (!Number.isSafeInteger(b.seq) || b.seq <= 0 || !Number.isSafeInteger(b.depth) || b.depth < 1) return null;
  if (!(Number(b.hp) > 0)) return null;
  const id = String(b.name ?? '').replace(/^block\./, '');
  if (!ID_RE.test(id)) return null;
  // #144 : un bloc transformé par une rune porte sa nature d'origine (`nature`, `runeId`) — jamais « naturel » (#177)
  const natural = !b.festiveId && b.nature == null && b.runeId == null;
  return { id, seed, seq: b.seq, depth: b.depth, hp: Number(b.hp), festive: !!b.festiveId, natural };
}

// ── État joueur ──────────────────────────────────────────────────────────────────

function _state(userId) {
  return conn().prepare('SELECT * FROM rage_state WHERE user_id = ?').get(userId) ?? null;
}
function activeSession(userId, nowMs = Date.now()) {
  return conn().prepare('SELECT * FROM rage_sessions WHERE user_id = ? AND ends_ms > ? ORDER BY id DESC LIMIT 1').get(userId, nowMs) ?? null;
}
const _sessionView = (r, nowMs) => (r ? { id: r.id, source: r.source, item: r.item, startedMs: r.started_ms, endsMs: r.ends_ms,
  rankedUntilMs: r.ranked_until_ms, vip: r.vip === 1, remainingMs: Math.max(0, r.ends_ms - nowMs),
  ranked: nowMs < r.ranked_until_ms } : null);

/** Cadence maximale admise pour la jauge : config max_effective_cps (défaut 10). */
function _maxCps() {
  let cps = 10;
  try { const c = db.getAdminConfig ? db.getAdminConfig() : null; const v = parseFloat(c?.max_effective_cps); if (v > 0) cps = v; } catch (_) {}
  return cps;
}

/**
 * Sauvegarde acceptée : frappes éligibles déclarées (`stats.rageHits`, cumul client) → jauge, écart seulement,
 * borné par la cadence maximale et le temps réel ; rien pendant une Rage active. Paliers de profondeur ensuite.
 * Renvoie { gauge, threshold, grants } ou null (fonctionnalité fermée).
 */
function onSave(userId, data, { nowMs = Date.now() } = {}) {
  if (!access(userId)) return null;
  const raw = Number(data?.stats?.rageHits);
  const hits = Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  if (hits !== null) {
    db.runTransaction(() => {
      const s = settings();
      const st = _state(userId);
      if (!st) {   // premier passage : référence, aucun rétro-crédit de frappes
        conn().prepare('INSERT INTO rage_state (user_id, gauge, hits_ref, hits_ms) VALUES (?, 0, ?, ?)').run(userId, hits, nowMs);
        return;
      }
      let gain = 0;
      if (hits > st.hits_ref && !activeSession(userId, nowMs)) {
        const dt = Math.min(MAX_WINDOW_SECS, Math.max(0, (nowMs - st.hits_ms) / 1000));
        gain = Math.min(hits - st.hits_ref, Math.floor(_maxCps() * dt) + 1);
      }
      const gauge = Math.min(s.threshold, st.gauge + gain);
      conn().prepare(`UPDATE rage_state SET gauge = ?, hits_ref = ?, hits_ms = ?, total_hits = total_hits + ?, updated_at = datetime('now')
        WHERE user_id = ?`).run(gauge, hits, nowMs, gain, userId);
    });
  }
  const grants = grantMilestones(userId);
  return { gauge: _state(userId)?.gauge ?? 0, threshold: settings().threshold, grants };   // seuil : une page ouverte suit un changement de barème (#207)
}

/** Profondeur maximale historique PROUVÉE par le serveur (profondeurs retenues, toutes saisons). */
function provenDepth(userId) {
  let d = 0;
  try { d = Math.max(d, conn().prepare('SELECT COALESCE(MAX(max_depth), 0) d FROM season_rankings WHERE user_id = ?').get(userId).d || 0); } catch (_) {}
  try { d = Math.max(d, conn().prepare('SELECT COALESCE(MAX(max_depth), 0) d FROM season_standings WHERE user_id = ?').get(userId).d || 0); } catch (_) {}
  try { d = Math.max(d, conn().prepare('SELECT COALESCE(MAX(accepted_depth), 0) d FROM player_depth_tracking WHERE user_id = ?').get(userId).d || 0); } catch (_) {}
  return d;
}

/** Paliers atteints (preuve serveur) pas encore attribués : 1 potion + marqueur + journal, atomique, une fois. */
function grantMilestones(userId) {
  if (!potionAccess(userId)) return [];
  const s = settings();
  const depth = provenDepth(userId);
  const out = [];
  for (const p of POTIONS) {
    const th = milestoneOf(s, p.tier);
    if (depth < th) continue;
    const r = db.runTransaction(() => {
      const ins = conn().prepare('INSERT OR IGNORE INTO rage_milestones (user_id, tier, threshold, proof_depth, item) VALUES (?, ?, ?, ?, ?)')
        .run(userId, p.tier, th, depth, p.id);
      if (ins.changes !== 1) return null;
      const qty = _adjust(userId, p.id, 1, { kind: 'milestone', ref: `milestone:${p.tier}` });
      db.logUserEvent(userId, 'rage_milestone', { tier: p.tier, threshold: th, proofDepth: depth, item: p.id, qty });
      return { tier: p.tier, item: p.id, threshold: th, qty };
    });
    if (r) out.push(r);
  }
  return out;
}

/** Vue joueur : jauge, Rage active, potions, paliers (non encore vus → notification), barème visible. */
function playerView(userId, { nowMs = Date.now() } = {}) {
  _must(userId);
  grantMilestones(userId);
  const s = settings();
  const st = _state(userId);
  const potionsOpen = potionAccess(userId);
  const stock = potionsOpen ? stockOf(userId) : {};
  const potionsTest = potionTestAccess(userId);
  const ms = potionsOpen ? conn().prepare('SELECT tier, threshold, item, seen, created_at FROM rage_milestones WHERE user_id = ? ORDER BY tier').all(userId) : [];
  return {
    threshold: s.threshold, gauge: Math.min(s.threshold, st?.gauge ?? 0), holdMs: s.holdMs, naturalSecs: s.naturalSecs,
    active: _sessionView(activeSession(userId, nowMs), nowMs), serverNow: nowMs, potionsOpen, potionsTest,
    // Vraies potions déjà gagnées, gardées pendant l'essai : affichées pour information, jamais utilisables ici
    keptPotions: potionsTest ? Object.values(stockOf(userId)).reduce((n, q) => n + q, 0) : 0,
    force: require('./forcePotion').view(userId, nowMs),   // #242
    dexterity: require('./dexterityPotion').view(userId, nowMs),   // #275
    potions: potionsOpen ? POTIONS.map(p => ({ item: p.id, tier: p.tier, icon: p.icon, names: p.names, secs: potionSecs(s, p.tier), owned: stock[p.id] ?? 0,
      milestone: milestoneOf(s, p.tier) })) : [],
    milestones: ms.map(m => ({ tier: m.tier, threshold: m.threshold, item: m.item, at: m.created_at, seen: m.seen === 1 })),
    provenDepth: provenDepth(userId),
  };
}

/** Notifications de paliers lues (le joueur a vu la fenêtre) : marqueur `seen` seulement. */
function markSeen(userId) {
  _must(userId);
  conn().prepare('UPDATE rage_milestones SET seen = 1 WHERE user_id = ? AND seen = 0').run(userId);
  return { ok: true };
}

function _holdGuards(userId, nowMs) {
  const pvp = require('./pvpDuels');
  let hold = null;
  try { hold = pvp.antibotHold(userId, nowMs); } catch (_) { hold = null; }
  if (hold) throw new RageError(409, 'Vérification anti-bot en cours : la Rage attend.', 'antibot_hold');
  let duel = null;
  try { duel = pvp.roundInPlay(userId, nowMs); } catch (_) { duel = null; }
  if (duel) throw new RageError(409, 'Duel en cours : la Rage ne sert pas en duel.', 'pvp_busy');
}

// ── Activation ───────────────────────────────────────────────────────────────────

/** Rage naturelle (source 'gauge', jauge pleine) ou potion (source 'potion', item). Atomique, idempotente. */
function activate(userId, { source, item, requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  _must(userId);
  const req = _req(requestId);
  const src = String(source ?? '');
  if (src !== 'gauge' && src !== 'potion') throw new RageError(400, 'Source invalide.', 'bad_source');
  const it = src === 'potion' ? String(item ?? '') : null;
  if (src === 'potion' && !potionAccess(userId)) throw new RageError(404, 'Fonctionnalité indisponible.', 'potions_off');
  if (src === 'potion' && !POTION_BY_ID.has(it)) throw new RageError(400, 'Potion inconnue.', 'not_potion');
  return db.runTransaction(() => {
    if (!mayWrite()) throw new RageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM rage_sessions WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) {
      if (dup.source !== src || (dup.item ?? null) !== it) throw new RageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, active: _sessionView(dup, nowMs), gauge: _state(userId)?.gauge ?? 0, owned: stockOf(userId) };
    }
    if (activeSession(userId, nowMs)) throw new RageError(409, 'Une Rage est déjà active : rien n\'a été consommé.', 'already_active');
    // #242 : jamais de Rage pendant une Potion de Force ; jauge et potion gardées
    if (require('./forcePotion').active(userId, nowMs)) throw new RageError(409, 'Ta Potion de Force agit encore : rien n\'a été consommé.', 'force_active');
    if (require('./dexterityPotion').active(userId, nowMs)) throw new RageError(409, 'Ta Potion de Dextérité agit encore : rien n\'a été consommé.', 'dex_active');   // #275
    _holdGuards(userId, nowMs);
    const s = settings();
    let secs, rankedSecs, vip = 0;
    if (src === 'gauge') {
      const st = _state(userId);
      if (!st || st.gauge < s.threshold) throw new RageError(409, 'La jauge n\'est pas encore pleine.', 'gauge_not_full', { gauge: st?.gauge ?? 0, threshold: s.threshold });
      conn().prepare("UPDATE rage_state SET gauge = 0, updated_at = datetime('now') WHERE user_id = ?").run(userId);
      secs = s.naturalSecs; rankedSecs = s.naturalSecs;
      if (s.vipEnabled) {
        let v = false;
        try { v = require('./vip').eligibility(userId, new Date(nowMs)); v = !!(v && v.eligible && !v.sandbox); } catch (_) { v = false; }
        if (v) { secs = s.vipSecs; vip = 1; }
      }
    } else {
      if ((stockOf(userId)[it] ?? 0) <= 0) throw new RageError(409, 'Tu n\'as pas cette potion.', 'no_potion');
      _adjust(userId, it, -1, { kind: 'use', ref: `use:${req}` });
      secs = potionSecs(s, POTION_BY_ID.get(it).tier);
      rankedSecs = s.potionsRanked ? secs : 0;
    }
    const id = Number(conn().prepare(`INSERT INTO rage_sessions (user_id, source, item, started_ms, ends_ms, ranked_until_ms, vip, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(userId, src, it, nowMs, nowMs + secs * 1000, nowMs + rankedSecs * 1000, vip, req).lastInsertRowid);
    db.logUserEvent(userId, 'rage_activate', { sessionId: id, source: src, item: it, secs, rankedSecs, vip: vip === 1 });
    const row = conn().prepare('SELECT * FROM rage_sessions WHERE id = ?').get(id);
    return { duplicate: false, active: _sessionView(row, nowMs), gauge: _state(userId)?.gauge ?? 0, owned: stockOf(userId) };
  });
}

// ── Maintien et destruction ─────────────────────────────────────────────────────

function _checkBlock(userId, seq, depth) {
  const wantSeq = Number(seq), wantDepth = Number(depth);
  if (!Number.isSafeInteger(wantSeq) || wantSeq <= 0 || !Number.isSafeInteger(wantDepth) || wantDepth < 1) throw new RageError(400, 'Bloc invalide.', 'bad_block');
  const data = _saveData(userId);
  if (!data) throw new RageError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
  const cur = _currentBlock(data);
  if (!cur || cur.seq !== wantSeq || cur.depth !== wantDepth) throw new RageError(409, 'Le bloc a changé : maintiens à nouveau sur le bloc affiché.', 'block_mismatch');
  if (cur.festive) throw new RageError(409, 'La Rage ne sert pas sur un bloc festif.', 'not_allowed', { blockId: cur.id });
  if (conn().prepare('SELECT 1 FROM rage_breaks WHERE user_id = ? AND seed = ? AND seq = ?').get(userId, cur.seed, cur.seq)) {
    throw new RageError(409, 'Ce bloc a déjà été détruit par la Rage.', 'already_broken');
  }
  try {
    if (conn().prepare("SELECT 1 FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ?").get(userId, cur.seed, cur.seq)) {
      throw new RageError(409, 'Une bombe a déjà détruit ce bloc.', 'already_broken');
    }
  } catch (err) { if (err instanceof RageError) throw err; }
  if (require('./chestKeys').opened(userId, cur.seed, cur.seq)) throw new RageError(409, 'Une clé a déjà ouvert ce coffre.', 'already_broken');   // #182
  return cur;
}

/** Début du maintien sur le bloc courant (horodatage serveur). Remplace un maintien précédent. */
function holdStart(userId, { seq, depth } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  _must(userId);
  return db.runTransaction(() => {
    if (!mayWrite()) throw new RageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const sess = activeSession(userId, nowMs);
    if (!sess) throw new RageError(409, 'La Rage n\'est pas active.', 'not_active');
    _holdGuards(userId, nowMs);
    const cur = _checkBlock(userId, seq, depth);
    conn().prepare(`INSERT INTO rage_holds (user_id, session_id, seed, seq, depth, started_ms) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET session_id = excluded.session_id, seed = excluded.seed, seq = excluded.seq,
        depth = excluded.depth, started_ms = excluded.started_ms`).run(userId, sess.id, cur.seed, cur.seq, cur.depth, nowMs);
    return { holdMs: settings().holdMs, startedMs: nowMs, active: _sessionView(sess, nowMs) };
  });
}

/** Maintien relâché / annulé côté client : le maintien serveur est effacé (rien n'est consommé). */
function holdCancel(userId) {
  _must(userId);
  conn().prepare('DELETE FROM rage_holds WHERE user_id = ?').run(userId);
  return { ok: true };
}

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

/** Fin du maintien (≥ holdMs serveur, Rage encore active) : destruction enregistrée une fois. */
function breakBlock(userId, { seq, depth, requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  _must(userId);
  const req = _req(requestId);
  return db.runTransaction(() => {
    if (!mayWrite()) throw new RageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM rage_breaks WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) {
      if (dup.seq !== Number(seq)) throw new RageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, break: _breakRow(dup) };
    }
    const sess = activeSession(userId, nowMs);
    if (!sess) throw new RageError(409, 'La Rage est terminée : rien n\'a été détruit.', 'expired');
    _holdGuards(userId, nowMs);
    const cur = _checkBlock(userId, seq, depth);
    const h = conn().prepare('SELECT * FROM rage_holds WHERE user_id = ?').get(userId);
    if (!h || h.session_id !== sess.id || h.seed !== cur.seed || h.seq !== cur.seq || h.depth !== cur.depth) {
      throw new RageError(409, 'Maintiens le bloc pendant toute la durée.', 'no_hold');
    }
    const s = settings();
    const held = nowMs - h.started_ms;
    if (held < s.holdMs - HOLD_TOLERANCE_MS) throw new RageError(409, 'Maintien trop court.', 'hold_short', { heldMs: held, holdMs: s.holdMs });
    conn().prepare('DELETE FROM rage_holds WHERE user_id = ?').run(userId);   // une destruction par maintien
    // Portion classée fixée à l'activation : Rage naturelle commune, potion (réglage potionsRanked) ; jamais l'extension VIP
    const spelled = require('./magic').touched(userId, cur.seed, cur.seq);   // #263 : bloc touché par la magie, ni classé ni œuf
    const ranked = nowMs <= sess.ranked_until_ms && !spelled ? 1 : 0;
    const hp = _budgetHp(cur.seed, cur.seq, cur.depth);
    const season = db.getActiveSeason();
    const id = Number(conn().prepare(`INSERT INTO rage_breaks (user_id, session_id, source, ranked, block_id, seed, seq, depth, hp_left, min_hp, exact_hp,
        season_id, hold_ms, request_id, natural) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, sess.id, sess.source, ranked, cur.id, cur.seed, cur.seq, cur.depth, cur.hp, hp.min, hp.exact, season?.id ?? null, held, req, cur.natural && !spelled ? 1 : 0).lastInsertRowid);
    db.logUserEvent(userId, 'rage_break', { breakId: id, sessionId: sess.id, source: sess.source, ranked: ranked === 1, blockId: cur.id, seq: cur.seq, depth: cur.depth, heldMs: held });
    return { duplicate: false, break: _breakRow(conn().prepare('SELECT * FROM rage_breaks WHERE id = ?').get(id)), active: _sessionView(sess, nowMs) };
  });
}
const _breakRow = r => ({ id: r.id, source: r.source, ranked: r.ranked === 1, blockId: r.block_id, seq: r.seq, depth: r.depth, at: r.created_at });

// ── Crédits anti-bot et classement ──────────────────────────────────────────────

/** Comme bombs.depthCredit : mètre + PV de chaque destruction Rage dépassée par la sauvegarde, une fois. */
function depthCredit(userId, seasonId, claimedDepth, nowMs = Date.now()) {
  const none = { meters: 0, minHp: 0, exactHp: 0 };
  if (!Number.isSafeInteger(seasonId) || !Number.isSafeInteger(claimedDepth)) return none;
  let rows = [];
  try {
    rows = conn().prepare('SELECT id, min_hp, exact_hp FROM rage_breaks WHERE user_id = ? AND season_id = ? AND applied_ms IS NULL AND depth < ?')
      .all(userId, seasonId, claimedDepth);
  } catch (_) { return none; }
  const out = { ...none };
  const mark = conn().prepare('UPDATE rage_breaks SET applied_ms = ? WHERE id = ? AND applied_ms IS NULL');
  for (const r of rows) {
    if (mark.run(nowMs, r.id).changes !== 1) continue;
    out.meters += 1;
    out.minHp += Number(r.min_hp) || 0;
    out.exactHp += Number.isFinite(r.exact_hp) ? r.exact_hp : (Number(r.min_hp) || 0);
  }
  return out;
}

/**
 * Blocs manuels classés de la Rage (naturelle ou potion) pas encore pris en compte pour cette saison : marqués (une fois) et
 * renvoyés comme allocation « bloc sans clic » à seasons.processAntiCheat. Jamais de clic artificiel.
 */
function rankCredit(userId, seasonId, nowMs = Date.now()) {
  if (!Number.isSafeInteger(seasonId)) return 0;
  let rows = [];
  try { rows = conn().prepare('SELECT id FROM rage_breaks WHERE user_id = ? AND season_id = ? AND ranked = 1 AND rank_applied_ms IS NULL').all(userId, seasonId); }
  catch (_) { return 0; }
  const mark = conn().prepare('UPDATE rage_breaks SET rank_applied_ms = ? WHERE id = ? AND rank_applied_ms IS NULL');
  let n = 0;
  for (const r of rows) n += mark.run(nowMs, r.id).changes;
  return n;
}

// ── Administration ──────────────────────────────────────────────────────────────

function adminView({ nowMs = Date.now() } = {}) {
  const c = conn();
  const uname = id => db.getUserById(id)?.username ?? `#${id}`;
  const d1 = new Date(nowMs - 24 * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
  const agg = since => ({
    sessions: c.prepare('SELECT source, COUNT(*) n, COUNT(DISTINCT user_id) players FROM rage_sessions WHERE created_at >= ? GROUP BY source').all(since),
    breaks: c.prepare('SELECT source, ranked, COUNT(*) n FROM rage_breaks WHERE created_at >= ? GROUP BY source, ranked').all(since),
  });
  return {
    feature: previews.settings(KEY).mode, potionsFeature: previews.settings(POTIONS_KEY).mode, settings: settings(), defaults: DEFAULTS, potions: POTIONS,
    telemetry: { last24h: agg(d1), total: agg('0000'),
      milestones: c.prepare('SELECT tier, COUNT(*) n FROM rage_milestones GROUP BY tier').all(),
      gaugeFull: c.prepare('SELECT COUNT(*) n FROM rage_state WHERE gauge >= ?').get(settings().threshold).n },
    recentSessions: c.prepare('SELECT * FROM rage_sessions ORDER BY id DESC LIMIT 20').all().map(r => ({ ..._sessionView(r, nowMs), username: uname(r.user_id), at: r.created_at })),
    recentBreaks: c.prepare('SELECT * FROM rage_breaks ORDER BY id DESC LIMIT 30').all().map(r => ({ ..._breakRow(r), username: uname(r.user_id), heldMs: r.hold_ms })),
    audit: c.prepare('SELECT id, created_at, action, details, actor FROM rage_audit ORDER BY id DESC LIMIT 15').all(),
  };
}

/**
 * Outils de recette admin (journalisés) : donner `qty` potions (kind « admin ») et/ou remplir la jauge d'un compte.
 * Aucun effet sur les pièces, la sauvegarde ni le classement.
 */
function adminGrant({ username, item, qty = 0, fillGauge = false } = {}, { actor = 'admin' } = {}) {
  const u = db.getDb().prepare('SELECT id, username FROM users WHERE username = ? COLLATE NOCASE').get(String(username ?? '').trim());
  if (!u) throw new RageError(404, 'Compte introuvable.', 'no_user');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n < 0 || n > 20) throw new RageError(400, 'Quantité : 0 à 20.', 'bad_qty');
  if (n > 0 && !STOCKED.has(String(item))) throw new RageError(400, 'Potion inconnue.', 'not_potion');
  if (!n && !fillGauge) throw new RageError(400, 'Rien à faire.', 'nothing');
  return db.runTransaction(() => {
    const ref = `admin:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    if (n > 0) _adjust(u.id, String(item), n, { kind: 'admin', ref });
    if (fillGauge) {
      conn().prepare(`INSERT INTO rage_state (user_id, gauge, hits_ref, hits_ms) VALUES (?, ?, 0, ?)
        ON CONFLICT(user_id) DO UPDATE SET gauge = excluded.gauge, updated_at = datetime('now')`).run(u.id, settings().threshold, Date.now());
    }
    conn().prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)')
      .run('admin_grant', JSON.stringify({ user: u.username, item: n ? item : null, qty: n, fillGauge: !!fillGauge }), actor);
    return { ok: true, user: u.username, owned: stockOf(u.id), gauge: _state(u.id)?.gauge ?? 0 };
  });
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue166-rage-owner-recette-2026-12-24', accounts: ['lody'],
    note: 'GO de développement / recette du propriétaire du 24/12/2026 (#166) : Rage + potions activées pour la recette du compte lody ; '
      + 'ouverture publique après validation ciblée du barème et de la règle de classement des potions/extension VIP' },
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
          previews.updateSettings(KEY, { mode: 'private', privateAccounts: d.accounts, note: d.note }, { actor: `décision ${d.id}` });
          done = { [KEY]: 'private', accounts: d.accounts };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        c.prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_rage', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[rage] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[rage] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/**
 * GO PUBLIC du propriétaire du 26/12/2026 (Rage naturelle seulement) + arbitrage du même jour (potions classées, sans œuf), une
 * seule fois et dans UNE transaction. Les comptes de recette de `rage` passent d'abord dans `rage_potions` (jamais plus large).
 * Un OFF fait au panel est respecté. Jauges, potions, paliers et scores existants : intacts, aucun rétro-crédit.
 */
const OPENING = { id: 'issue166-natural-rage-public-2026-12-26',
  note: 'GO du propriétaire du 26/12/2026 (#166) : Rage naturelle ouverte à tous les inscrits (500 frappes, 30 s, maintien 3 s) ; '
    + 'potions toujours en recette privée, classées, jamais d\'œuf fossile' };

function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), p = previews.settings(POTIONS_KEY);
      const old = { [KEY]: s.mode, [POTIONS_KEY]: p.mode, potionsRanked: settings().potionsRanked };
      const out = { [KEY]: `inchangé (${s.mode})`, [POTIONS_KEY]: `inchangé (${p.mode})` };
      if (p.updatedAt == null && (s.privateIds.length || s.pilotIds.length)) {
        const mode = s.pilotIds.length ? 'pilot' : 'private';
        previews.updateSettings(POTIONS_KEY, { mode, privateAccounts: s.privateIds, pilotAccounts: s.pilotIds, note: d.note }, { actor });
        out[POTIONS_KEY] = mode;
      }
      if (s.mode !== 'public' && (s.mode !== 'off' || s.updatedAt == null)) {
        previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        out[KEY] = 'public';
      }
      updateSettings({ potionsRanked: true }, { actor });
      out.potionsRanked = true;
      c.prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'previews_rage', JSON.stringify(old), JSON.stringify(out), out[KEY] === 'public' ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[rage] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rage] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/**
 * Décision du propriétaire du 26/12/2026 (#139, #166) : l'essai des potions passe en TEST GRATUIT pour tous les inscrits, une seule fois.
 * Potions, paliers et journaux réels : intacts. Un OFF fait au panel ou une ouverture publique est respecté.
 */
const POTION_TEST = { id: 'issue166-potions-free-test-2026-12-26',
  note: 'Décision du propriétaire du 26/12/2026 (#139/#166) : essai gratuit et isolé des potions pour tous les inscrits ; potions réelles '
    + 'fermées tant que leur obtention n\'est pas validée, stocks conservés' };

function applyPotionTest(d = POTION_TEST) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, p = previews.settings(POTIONS_KEY);
      const open = p.mode === 'private' || p.mode === 'pilot' || (p.mode === 'off' && p.updatedAt == null);
      if (open) previews.updateSettings(POTIONS_KEY, { mode: 'test', note: d.note }, { actor });
      const out = { [POTIONS_KEY]: open ? 'test' : `inchangé (${p.mode})` };
      c.prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old: p.mode, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'previews_rage_potions', JSON.stringify({ [POTIONS_KEY]: p.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[rage] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rage] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/**
 * GO du propriétaire du 28/12/2026 (#228) : vraies potions ouvertes à tous les inscrits (fabrication à l'Atelier d'alchimie, paliers déjà prévus),
 * une seule fois. Règles, durées et stocks inchangés. Un OFF fait au panel est respecté.
 */
const POTION_OPENING = { id: 'issue228-rage-potions-public-2026-12-29',
  note: 'GO du propriétaire du 28/12/2026 (#228) : vraies potions de Rage I/II/III ouvertes à tous les inscrits, fabriquées à l\'Atelier d\'alchimie ; classées, '
    + 'jamais d\'œuf fossile, jamais achetables' };

function applyPotionOpening(d = POTION_OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, p = previews.settings(POTIONS_KEY);
      const open = p.mode === 'test' || p.mode === 'private' || p.mode === 'pilot' || (p.mode === 'off' && p.updatedAt == null);
      if (open) previews.updateSettings(POTIONS_KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [POTIONS_KEY]: open ? 'public' : `inchangé (${p.mode})` };
      c.prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old: p.mode, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'previews_rage_potions', JSON.stringify({ [POTIONS_KEY]: p.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[rage] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rage] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

/**
 * Demande du propriétaire du 27/12/2026 (#207) : jauge remplie 20 % plus vite (500 → 400 frappes), une seule fois. Un seuil déjà réglé
 * autrement au panel est réduit de 20 % lui aussi. Drapeaux et jauges : non touchés (la jauge est stockée en frappes, tout est gardé).
 */
const THRESHOLD_CUT = { id: 'issue207-rage-threshold-minus-20-2026-12-27', factor: 0.8,
  note: 'GO du propriétaire du 27/12/2026 (#207) : remplissage de la Rage naturelle réduit d\'environ 20 % (500 → 400 frappes)' };

function applyThresholdCut(d = THRESHOLD_CUT) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, old = settings().threshold;
      const out = { threshold: Math.max(LIMITS.threshold[0], Math.round(old * d.factor)) };
      updateSettings(out, { actor });
      c.prepare('INSERT INTO rage_audit (action, details, actor) VALUES (?, ?, ?)')
        .run('owner_decision', JSON.stringify({ id: d.id, old: { threshold: old }, done: out, note: d.note }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, 'rage_threshold', String(old), String(out.threshold), 'applied');
      return out;
    });
    if (done) console.log(`[rage] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[rage] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = {
  KEY, POTIONS_KEY, POTIONS, DEFAULTS, RageError, OWNER_DECISIONS, OPENING, POTION_TEST, POTION_OPENING, THRESHOLD_CUT, init, applyOwnerDecisions, applyOpening, applyPotionTest, applyPotionOpening, addCrafted, consume, playGuards: _holdGuards, checkRequest: _req, applyThresholdCut, settings, updateSettings, access, potionAccess, potionTestAccess, stockOf,
  onSave, provenDepth, grantMilestones, playerView, markSeen, activate, holdStart, holdCancel, breakBlock, activeSession,
  depthCredit, rankCredit, adminView, adminGrant,
};
