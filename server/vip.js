'use strict';
/**
 * vip.js — Pass VIP facultatif : registre serveur des droits temporaires et récompense VIP du parrainage (#130).
 *
 * ⚠ ARCHITECTURE ISOLÉE, TOUT OFF (GO du propriétaire du 09/12/2026 : « préparer le chantier », sans paiement,
 *   sans tarif, sans activation VIP réelle, sans attribution rétroactive ni annonce publique).
 *   - Visibilité : avant-première `vip_pass` (#131), `off` par défaut. OFF = aucune route joueur (404), rien ne
 *     s'affiche. `private`/`pilot` = comptes listés seulement, droits de TEST (bac à sable, réinitialisables).
 *     `public` exige « GO » + note dans 🧪 Avant-premières.
 *   - AUCUN avantage n'est branché sur le jeu : le catalogue BENEFITS ci-dessous est déclaratif (statut d'étude).
 *     Rien ne lit `isActive()` pour modifier la pioche, les pièces, la pub, le PvP ou le classement. Chaque
 *     branchement futur fera l'objet d'un ticket, après validation du rééquilibrage #129.
 *   - Paiement : la source `purchase` est réservée et REFUSÉE (aucun prestataire, #11 PAYMENTS_ENABLED = false).
 *
 * Registre (`vip_grants`) : chaque ligne = N jours de VIP accordés par une source, avec une clé d'unicité
 * (source, source_ref) qui rend toute attribution idempotente (rejeu, double clic, deux processus).
 * Les périodes se CUMULENT et PROLONGENT : une attribution commence à la fin de la précédente (ou maintenant si
 * le VIP est expiré). Pas de renouvellement automatique. Une révocation retire ses jours ; les périodes suivantes
 * sont recalculées (aucune donnée de jeu n'est touchée). Plafond de jours restants cumulés (`max_banked_days`).
 *
 * Parrainage (réutilise #99 sans le modifier) : quand un filleul atteint `referral_activation_blocks` blocs
 * manuels VALIDÉS par le serveur (#73), le parrain reçoit `referral_referrer_days` jours (et le filleul
 * `referral_referee_days`, 0 = rien), au plus `referral_max_rewarded` filleuls récompensés À VIE par parrain.
 * Décision unique par parrainage (`vip_referral_rewards`, clé primaire = id du parrainage) prise dans UNE
 * transaction. Les fragments de #99 sont inchangés (audit seulement). Rétroactivité : seuls les parrainages
 * créés après `referral_since` comptent (fixé à l'activation) ; l'aperçu admin chiffre les cas antérieurs sans
 * rien attribuer.
 *
 * Confidentialité : le joueur ne voit que son propre statut et des compteurs agrégés ; jamais l'identité d'un
 * filleul ou d'un parrain. Journal `vip_audit` en ajout seul (triggers).
 */

const db = require('./db');
const previews = require('./previews');

const conn = () => db.getDb();
const FEATURE = 'vip_pass';
const DAY_MS = 86_400_000;

/** Sources d'attribution. `purchase` est réservée : refusée tant qu'aucun paiement n'est validé par le propriétaire. */
const SOURCES = {
  admin:            { label: 'Attribution manuelle (admin)', manual: true },
  compensation:     { label: 'Geste commercial / compensation (admin)', manual: true },
  referral_referrer: { label: 'Parrainage — parrain', manual: false },
  referral_referee:  { label: 'Parrainage — filleul', manual: false },
  purchase:         { label: 'Achat (réservé — aucun paiement branché)', manual: false, reserved: true },
};

/**
 * Catalogue d'ÉTUDE des avantages (rapport #130, matrice gratuit/VIP). `wired: false` partout : rien n'est
 * appliqué. `competitive` = effet mesurable sur le classement manuel (#73) ; `status` : proposed | excluded |
 * later. Les valeurs chiffrées attendent la validation de #129 (aucune n'est lue par le jeu).
 */
const BENEFITS = Object.freeze([
  { key: 'no_ads',              status: 'proposed', competitive: false, wired: false, note: 'Masque bannières et promotion interne (#45). Aucune pub n\'est active aujourd\'hui.' },
  { key: 'ad_bonus_no_watch',   status: 'proposed', competitive: true,  wired: false, note: '×2 pièces 2 min sans visionnage, MÊMES limites que le gratuit (rechargement 5 min). +0 à +2,6 % de blocs au clic (#123).' },
  { key: 'pickaxe_capacity',    status: 'later',    competitive: true,  wired: false, note: 'Réserve +25 % (hypothèse ×2 = +4 à +5 %) sans toucher à la recharge ; attend #129.' },
  { key: 'cosmetics',           status: 'proposed', competitive: false, wired: false, note: 'Badge « Soutien », cadre, couleur de pseudo distincte des pionniers (#119), décorations/skins exclusifs.' },
  { key: 'extended_stats',      status: 'proposed', competitive: false, wired: false, note: 'Statistiques et historiques étendus (le gratuit garde l\'existant).' },
  { key: 'previews',            status: 'proposed', competitive: false, wired: false, note: 'Avant-premières non compétitives (#131), sans gain transférable.' },
  { key: 'ai_credits',          status: 'later',    competitive: false, wired: false, note: 'Crédits IA plafonnés (village futur) ; aucune dépense autorisée, plafond #22/#110 obligatoire.' },
  { key: 'pvp_extra_honorific', status: 'proposed', competitive: false, wired: false, note: 'Combats PvP supplémentaires SANS fragment en plus (plafond de récompenses commun) ; #126 inchangé avant arbitrage.' },
  // Complément du propriétaire du 17/12 (exclusivités VIP, aucune activation) : canal d'œufs réservé, éditions VIP,
  // activités exclusives et variantes cosmétiques — étudiés au rapport #130, sans avantage compétitif.
  { key: 'vip_egg_channel',     status: 'proposed', competitive: false, wired: false, note: 'Canal d\'œufs réservé VIP : sous-quota « vip » d\'une édition #135, DANS son plafond global ; contrôle serveur du VIP actif, attribution atomique, provenance tracée, 1 œuf par édition et par joueur (réglable). Œuf identique aux autres canaux (stats, compétences). Prêt mais OFF (GO + note).' },
  { key: 'vip_editions',        status: 'later',    competitive: false, wired: false, note: 'Éditions éventuellement 100 % VIP (tous les quotas sur le canal vip) : variante COSMÉTIQUE seulement, jamais de meilleures stats ; aucune avant la mécanique de combat #135.' },
  { key: 'exclusive_activities', status: 'later',   competitive: false, wired: false, note: 'Activités/missions/expéditions exclusives : récompenses cosmétiques ou honorifiques uniquement (aucun fragment, coffre, pièce, point de saison).' },
  { key: 'cosmetic_variants',   status: 'proposed', competitive: false, wired: false, note: 'Variantes cosmétiques village/incubateur/cartes/profil. Possession acquise conservée après expiration du VIP (proposition).' },
  { key: 'pickaxe_regen_speed', status: 'excluded', competitive: true,  wired: false, note: 'Recharge plus rapide : +9 à +39 % au classement (#123). Exclu.' },
  { key: 'coins_x3',            status: 'excluded', competitive: true,  wired: false, note: '×3 pièces : inégalité visible. Exclu.' },
  { key: 'gems_fragments_chests', status: 'excluded', competitive: true, wired: false, note: 'Gemmes, fragments, coffres, points de saison, objets aléatoires : pay-to-win / loot box. Exclu.' },
]);

const DEFAULTS = Object.freeze({
  referral_vip_enabled:       0,    // récompense VIP du parrainage (GO obligatoire)
  referral_referrer_days:     7,    // jours au parrain par filleul validé (proposition du propriétaire)
  referral_referee_days:      7,    // jours au filleul validé (« 7 jours chacun » — à confirmer, question 1)
  referral_max_rewarded:      5,    // filleuls récompensés À VIE par parrain (5 × 7 = 35 jours)
  referral_activation_blocks: 100,  // blocs manuels validés du filleul (proposition à valider)
  referral_since:             '',   // ISO : seuls les parrainages créés après comptent ('' = jamais rien d'antérieur)
  max_banked_days:            120,  // jours restants cumulés au plus (au-delà : refus, rien n'est perdu en silence)
  max_grant_days:             31,   // jours au plus par attribution manuelle
  egg_channel_enabled:        0,    // canal d'œufs réservé VIP (#135 canal « vip ») — GO + note + avant-première publique
  egg_channel_per_edition:    1,    // œufs VIP au plus par joueur et par édition (proposition, à valider)
});
const INT_LIMITS = {
  referral_referrer_days: [0, 31], referral_referee_days: [0, 31], referral_max_rewarded: [0, 50],
  referral_activation_blocks: [10, 100_000], max_banked_days: [7, 730], max_grant_days: [1, 365],
  egg_channel_per_edition: [1, 5],
};

class VipError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

const sqlTime = d => d.toISOString().slice(0, 19).replace('T', ' ');
const parseSql = s => new Date(String(s).replace(' ', 'T') + 'Z');

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS vip_grants (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source      TEXT    NOT NULL,
      source_ref  TEXT    NOT NULL,
      days        INTEGER NOT NULL CHECK (days BETWEEN 1 AND 365),
      sandbox     INTEGER NOT NULL DEFAULT 0 CHECK (sandbox IN (0, 1)),
      granted_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      actor       TEXT,
      note        TEXT,
      revoked_at  TEXT,
      revoked_by  TEXT,
      UNIQUE (source, source_ref, sandbox)
    );
    CREATE INDEX IF NOT EXISTS idx_vip_grants_user ON vip_grants (user_id, sandbox, id);
    CREATE TABLE IF NOT EXISTS vip_referral_rewards (
      referral_id  INTEGER PRIMARY KEY,
      referrer_id  INTEGER NOT NULL,
      referee_id   INTEGER NOT NULL,
      status       TEXT    NOT NULL CHECK (status IN ('granted', 'capped', 'blocked', 'banked_full')),
      decided_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_vip_referral_rewards_referrer ON vip_referral_rewards (referrer_id, status);
    CREATE TABLE IF NOT EXISTS vip_settings (
      key         TEXT PRIMARY KEY,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS vip_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      action      TEXT NOT NULL,
      user_id     INTEGER,
      details     TEXT,
      actor       TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_vip_audit_no_update BEFORE UPDATE ON vip_audit
      BEGIN SELECT RAISE(ABORT, 'vip_audit est en ajout seul (#130)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_vip_audit_no_delete BEFORE DELETE ON vip_audit
      BEGIN SELECT RAISE(ABORT, 'vip_audit est en ajout seul (#130)'); END;
  `);
  const ins = conn().prepare('INSERT INTO vip_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING');
  for (const [k, v] of Object.entries(DEFAULTS)) ins.run(k, String(v));
  // Bac à sable de l'avant-première : seuls les droits de TEST (sandbox = 1) d'un compte sont comptés/effacés.
  previews.registerSandboxHook(FEATURE, {
    count: uid => (uid > 0 ? conn().prepare('SELECT COUNT(*) AS n FROM vip_grants WHERE sandbox = 1 AND user_id = ?').get(uid).n : 0),
    reset: uid => (uid > 0 ? conn().prepare('DELETE FROM vip_grants WHERE sandbox = 1 AND user_id = ?').run(uid).changes : 0),
  });
}

function _audit(action, { userId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO vip_audit (action, user_id, details, actor) VALUES (?, ?, ?, ?)')
    .run(action, userId, details == null ? null : JSON.stringify(details), actor ? String(actor).slice(0, 80) : null);
}

// ── Réglages ─────────────────────────────────────────────────────────────────────

function getSettings() {
  const raw = {};
  for (const r of conn().prepare('SELECT key, value FROM vip_settings').all()) raw[r.key] = r.value;
  const int = k => { const n = parseInt(raw[k] ?? '', 10); return Number.isSafeInteger(n) ? n : DEFAULTS[k]; };
  const since = String(raw.referral_since ?? '');
  return {
    referralVipEnabled: int('referral_vip_enabled') === 1,
    referrerDays: int('referral_referrer_days'),
    refereeDays: int('referral_referee_days'),
    maxRewarded: int('referral_max_rewarded'),
    activationBlocks: int('referral_activation_blocks'),
    referralSince: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(since) ? since : null,
    maxBankedDays: int('max_banked_days'),
    maxGrantDays: int('max_grant_days'),
    eggChannelEnabled: int('egg_channel_enabled') === 1,
    eggPerEdition: int('egg_channel_per_edition'),
  };
}

const FIELD_KEYS = {
  referrerDays: 'referral_referrer_days', refereeDays: 'referral_referee_days', maxRewarded: 'referral_max_rewarded',
  activationBlocks: 'referral_activation_blocks', maxBankedDays: 'max_banked_days', maxGrantDays: 'max_grant_days',
  eggPerEdition: 'egg_channel_per_edition',
};

/**
 * Mise à jour journalisée. Activer la récompense VIP du parrainage exige `go: 'GO'` + une note (décision écrite
 * du propriétaire) ET l'avant-première `vip_pass` en mode public ; l'activation fixe `referral_since` à maintenant
 * (aucune rétroactivité implicite).
 */
function updateSettings(body = {}, { actor = 'admin', now = new Date() } = {}) {
  const cur = getSettings();
  const next = { ...cur };
  for (const [f, key] of Object.entries(FIELD_KEYS)) {
    if (body[f] === undefined) continue;
    const [lo, hi] = INT_LIMITS[key];
    if (!Number.isSafeInteger(body[f]) || body[f] < lo || body[f] > hi) throw new VipError(400, `${f} : entier entre ${lo} et ${hi}.`, 'bad_value');
    next[f] = body[f];
  }
  if (body.referralVipEnabled !== undefined) {
    if (typeof body.referralVipEnabled !== 'boolean') throw new VipError(400, 'referralVipEnabled : vrai ou faux.', 'bad_value');
    next.referralVipEnabled = body.referralVipEnabled;
  }
  if (body.eggChannelEnabled !== undefined) {
    if (typeof body.eggChannelEnabled !== 'boolean') throw new VipError(400, 'eggChannelEnabled : vrai ou faux.', 'bad_value');
    next.eggChannelEnabled = body.eggChannelEnabled;
  }
  const note = String(body.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const enabling = next.referralVipEnabled && !cur.referralVipEnabled;
  if (enabling) {
    if (body.go !== 'GO') throw new VipError(400, 'Récompense VIP du parrainage : tape « GO » (décision écrite du propriétaire).', 'go_required');
    if (note.length < 3) throw new VipError(400, 'Récompense VIP du parrainage : note obligatoire (référence de la décision).', 'note_required');
    if (previews.settings(FEATURE).mode !== 'public') throw new VipError(409, 'Ouvre d\'abord l\'avant-première « vip_pass » à tous (🧪 Avant-premières, GO).', 'feature_not_public');
    next.referralSince = sqlTime(now);
  }
  // Canal d'œufs réservé VIP : même verrou (complément du 17/12 : « aucune activation VIP ni distribution autorisée »).
  if (next.eggChannelEnabled && !cur.eggChannelEnabled) {
    if (body.go !== 'GO') throw new VipError(400, 'Canal d\'œufs VIP : tape « GO » (décision écrite du propriétaire).', 'go_required');
    if (note.length < 3) throw new VipError(400, 'Canal d\'œufs VIP : note obligatoire (référence de la décision).', 'note_required');
    if (previews.settings(FEATURE).mode !== 'public') throw new VipError(409, 'Ouvre d\'abord l\'avant-première « vip_pass » à tous (🧪 Avant-premières, GO).', 'feature_not_public');
  }
  const changes = {};
  for (const f of [...Object.keys(FIELD_KEYS), 'referralVipEnabled', 'referralSince', 'eggChannelEnabled']) {
    if (next[f] !== cur[f]) changes[f] = { from: cur[f], to: next[f] };
  }
  if (!Object.keys(changes).length) return getSettings();
  db.runTransaction(() => {
    const up = conn().prepare(`INSERT INTO vip_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`);
    for (const [f, key] of Object.entries(FIELD_KEYS)) if (changes[f]) up.run(key, String(next[f]));
    if (changes.referralVipEnabled) up.run('referral_vip_enabled', next.referralVipEnabled ? '1' : '0');
    if (changes.referralSince) up.run('referral_since', next.referralSince ?? '');
    if (changes.eggChannelEnabled) up.run('egg_channel_enabled', next.eggChannelEnabled ? '1' : '0');
    _audit('settings', { details: { ...changes, ...(note ? { note } : {}) }, actor });
  });
  return getSettings();
}

// ── Registre et périodes ─────────────────────────────────────────────────────────

/** Mode effectif pour un compte : `real` (public), `sandbox` (compte listé en privé/pilote) ou null (fermé). */
function _ledgerFor(userId) {
  const a = previews.access(FEATURE, userId);
  if (!a.allowed) return null;
  return a.sandbox ? 'sandbox' : 'real';
}

function _grants(userId, sandbox) {
  return conn().prepare(`SELECT id, source, source_ref AS sourceRef, days, granted_at AS grantedAt, actor, note, revoked_at AS revokedAt
      FROM vip_grants WHERE user_id = ? AND sandbox = ? ORDER BY id`).all(userId, sandbox ? 1 : 0);
}

/**
 * Périodes cumulées : chaque attribution non révoquée commence à max(sa date, fin de la précédente).
 * Fonction pure (testée) : [{ id, days, grantedAt }] → [{ id, start, end }].
 */
function timeline(grants) {
  let end = 0;
  const out = [];
  for (const g of grants) {
    if (g.revokedAt) continue;
    const at = parseSql(g.grantedAt).getTime();
    const start = Math.max(at, end);
    end = start + g.days * DAY_MS;
    out.push({ id: g.id, start: new Date(start), end: new Date(end) });
  }
  return out;
}

function _statusOf(userId, sandbox, now) {
  const list = _grants(userId, sandbox);
  const periods = timeline(list);
  const t = now.getTime();
  const cur = periods.find(p => p.start.getTime() <= t && t < p.end.getTime());
  const last = periods.length ? periods[periods.length - 1].end : null;
  const until = last && last.getTime() > t ? last : null;
  return {
    active: !!cur,
    until: until ? until.toISOString() : null,
    remainingDays: until ? Math.ceil((until.getTime() - t) / DAY_MS) : 0,
    totalDays: list.filter(g => !g.revokedAt).reduce((s, g) => s + g.days, 0),
    grants: list.length,
    periods, list,
  };
}

/**
 * Le compte bénéficie-t-il du VIP MAINTENANT ? Faux si l'avant-première est fermée pour lui. En privé/pilote,
 * seuls les droits de test comptent. Aucun code de jeu ne l'appelle encore (aucun avantage branché).
 */
function isActive(userId, now = new Date()) {
  const ledger = _ledgerFor(userId);
  if (!ledger) return false;
  return _statusOf(Number(userId), ledger === 'sandbox', now).active;
}

/**
 * Contrôle d'éligibilité SERVEUR aux exclusivités VIP (canal d'œufs #135…). Ne fait confiance à aucun indicateur
 * client : relit le registre au moment `now`. `sandbox: true` = droit de TEST (ne donne jamais rien de réel).
 * @returns {{ eligible: boolean, reason: string|null, sandbox: boolean, grantId?: number, until?: string }}
 */
function eligibility(userId, now = new Date()) {
  const uid = Number(userId);
  const ledger = Number.isSafeInteger(uid) && uid > 0 ? _ledgerFor(uid) : null;
  if (!ledger) return { eligible: false, reason: 'preview_off', sandbox: false };
  const sandbox = ledger === 'sandbox';
  const st = _statusOf(uid, sandbox, now);
  const t = now.getTime();
  const cur = st.periods.find(p => p.start.getTime() <= t && t < p.end.getTime());
  if (!cur) return { eligible: false, reason: 'not_vip', sandbox };
  return { eligible: true, reason: null, sandbox, grantId: cur.id, until: st.until };
}

/**
 * Ajoute une attribution (dans la transaction de l'appelant si besoin). Idempotente par (source, sourceRef).
 * Refuse si le cumul de jours restants dépasserait `max_banked_days`.
 * @returns {{ created: boolean, id: number, reason?: string }}
 */
function _grant(userId, { source, sourceRef, days, sandbox, actor = null, note = null, now = new Date() }) {
  if (!SOURCES[source] || SOURCES[source].reserved) throw new VipError(400, 'Source d\'attribution refusée.', 'bad_source');
  if (!Number.isSafeInteger(days) || days < 1 || days > 365) throw new VipError(400, 'Durée invalide.', 'bad_days');
  const have = conn().prepare('SELECT id FROM vip_grants WHERE source = ? AND source_ref = ? AND sandbox = ?').get(source, sourceRef, sandbox ? 1 : 0);
  if (have) return { created: false, id: have.id, reason: 'duplicate' };
  const st = _statusOf(userId, sandbox, now);
  if (st.remainingDays + days > getSettings().maxBankedDays) return { created: false, id: null, reason: 'banked_full' };
  const info = conn().prepare(`INSERT INTO vip_grants (user_id, source, source_ref, days, sandbox, granted_at, actor, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(userId, source, sourceRef, days, sandbox ? 1 : 0, sqlTime(now), actor, note);
  _audit('grant', { userId, details: { id: Number(info.lastInsertRowid), source, sourceRef, days, sandbox: !!sandbox }, actor });
  return { created: true, id: Number(info.lastInsertRowid) };
}

/**
 * Attribution manuelle (admin). Le compte doit voir l'avant-première : en privé/pilote → droit de TEST (bac à
 * sable) ; en public → droit réel (GO exigé, aucun avantage n'étant branché il reste sans effet de jeu).
 */
function adminGrant({ userId, days, source = 'admin', note = '', go = '' } = {}, { actor = 'admin', now = new Date(), requestId = null } = {}) {
  const uid = Number(userId);
  const u = Number.isSafeInteger(uid) && uid > 0 ? db.getUserById(uid) : null;
  if (!u) throw new VipError(404, 'Compte introuvable.', 'unknown_user');
  if (!SOURCES[source]?.manual) throw new VipError(400, 'Source : admin ou compensation.', 'bad_source');
  const s = getSettings();
  if (!Number.isSafeInteger(days) || days < 1 || days > s.maxGrantDays) throw new VipError(400, `Durée : 1 à ${s.maxGrantDays} jours.`, 'bad_days');
  const txt = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (txt.length < 3) throw new VipError(400, 'Note obligatoire (raison de l\'attribution).', 'note_required');
  const ledger = _ledgerFor(uid);
  if (!ledger) throw new VipError(409, 'Ce compte ne voit pas l\'avant-première « vip_pass » (🧪 Avant-premières) : rien n\'est attribué.', 'not_in_preview');
  if (ledger === 'real' && go !== 'GO') throw new VipError(400, 'Droit VIP RÉEL : tape « GO » (décision écrite du propriétaire).', 'go_required');
  const ref = requestId && /^[A-Za-z0-9_-]{8,64}$/.test(String(requestId)) ? `req:${requestId}` : `adm:${now.getTime()}:${uid}`;
  return db.runTransaction(() => {
    const r = _grant(uid, { source, sourceRef: ref, days, sandbox: ledger === 'sandbox', actor, note: txt, now });
    if (!r.created && r.reason === 'banked_full') throw new VipError(409, `Plafond de ${s.maxBankedDays} jours restants cumulés atteint.`, 'banked_full');
    return { ...r, sandbox: ledger === 'sandbox', status: publicStatus(uid, now, ledger === 'sandbox') };
  });
}

/** Révoque une attribution (abus, erreur). Les périodes suivantes sont recalculées. */
function revokeGrant(id, { actor = 'admin', reason = '', now = new Date() } = {}) {
  return db.runTransaction(() => {
    const g = conn().prepare('SELECT * FROM vip_grants WHERE id = ?').get(Number(id));
    if (!g) throw new VipError(404, 'Attribution introuvable.', 'unknown_grant');
    if (g.revoked_at) return { already: true };
    conn().prepare('UPDATE vip_grants SET revoked_at = ?, revoked_by = ? WHERE id = ?').run(sqlTime(now), String(actor).slice(0, 80), g.id);
    _audit('revoke', { userId: g.user_id, details: { id: g.id, source: g.source, days: g.days, reason: String(reason ?? '').slice(0, 300) }, actor });
    return { already: false };
  });
}

// ── Parrainage → VIP ─────────────────────────────────────────────────────────────

function _validatedManualBlocks(userId) {
  return conn().prepare('SELECT COALESCE(SUM(effective_manual_blocks), 0) AS n FROM season_rankings WHERE user_id = ?').get(userId).n;
}
function _referralTablesReady() {
  return !!conn().prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'referrals'").get();
}

/**
 * Après une sauvegarde du FILLEUL : décide une seule fois la récompense VIP de son parrainage. Ne fait rien si la
 * récompense est désactivée (défaut), si l'avant-première n'est pas publique, si le parrainage est antérieur à
 * `referral_since`, révoqué, déjà décidé, ou si le filleul n'a pas assez de blocs manuels validés.
 */
function onSave(refereeId, now = new Date()) {
  const s = getSettings();
  if (!s.referralVipEnabled || !s.referralSince) return null;
  if (previews.settings(FEATURE).mode !== 'public') return null;
  if (!_referralTablesReady()) return null;
  const r = conn().prepare(`SELECT r.id, r.referrer_id, r.referee_id, r.created_at FROM referrals r
      LEFT JOIN vip_referral_rewards v ON v.referral_id = r.id
      WHERE r.referee_id = ? AND r.revoked_at IS NULL AND r.status <> 'revoked' AND v.referral_id IS NULL AND r.created_at > ?`)
    .get(refereeId, s.referralSince);
  if (!r) return null;
  if (_validatedManualBlocks(refereeId) < s.activationBlocks) return null;
  return db.runTransaction(() => {
    if (conn().prepare('SELECT 1 FROM vip_referral_rewards WHERE referral_id = ?').get(r.id)) return null;
    let status;
    const blocked = !!conn().prepare('SELECT 1 FROM referral_blocks WHERE user_id = ?').get(r.referrer_id);
    const rewarded = conn().prepare("SELECT COUNT(*) AS n FROM vip_referral_rewards WHERE referrer_id = ? AND status = 'granted'").get(r.referrer_id).n;
    if (blocked) status = 'blocked';
    else if (rewarded >= s.maxRewarded) status = 'capped';
    else {
      status = 'granted';
      if (s.referrerDays > 0) {
        const g = _grant(r.referrer_id, { source: 'referral_referrer', sourceRef: `r:${r.id}`, days: s.referrerDays, sandbox: false, actor: 'parrainage', now });
        if (!g.created && g.reason === 'banked_full') status = 'banked_full';
      }
      if (status === 'granted' && s.refereeDays > 0) {
        _grant(r.referee_id, { source: 'referral_referee', sourceRef: `r:${r.id}`, days: s.refereeDays, sandbox: false, actor: 'parrainage', now });
      }
    }
    conn().prepare('INSERT INTO vip_referral_rewards (referral_id, referrer_id, referee_id, status, decided_at) VALUES (?, ?, ?, ?, ?)')
      .run(r.id, r.referrer_id, r.referee_id, status, sqlTime(now));
    _audit('referral_decided', { userId: r.referrer_id, details: { referralId: r.id, status } });
    return { status };
  });
}

/**
 * Aperçu SANS ÉCRITURE de la rétroactivité : parrainages existants qui rempliraient le seuil aujourd'hui, et jours
 * qui seraient attribués avec les réglages actuels (plafond par parrain appliqué). Rien n'est attribué.
 */
function retroPreview() {
  const s = getSettings();
  if (!_referralTablesReady()) return { referrals: 0, eligible: 0, referrers: 0, referrerDays: 0, refereeDays: 0, capped: 0 };
  const rows = conn().prepare(`SELECT r.id, r.referrer_id, r.referee_id,
        (SELECT COALESCE(SUM(effective_manual_blocks), 0) FROM season_rankings sr WHERE sr.user_id = r.referee_id) AS blocks
      FROM referrals r WHERE r.revoked_at IS NULL AND r.status <> 'revoked' ORDER BY r.id`).all();
  const per = new Map();
  let eligible = 0, capped = 0;
  for (const r of rows) {
    if (r.blocks < s.activationBlocks) continue;
    eligible++;
    const n = per.get(r.referrer_id) ?? 0;
    if (n >= s.maxRewarded) { capped++; continue; }
    per.set(r.referrer_id, n + 1);
  }
  const rewarded = [...per.values()].reduce((a, b) => a + b, 0);
  return {
    referrals: rows.length, eligible, referrers: per.size, capped,
    referrerDays: rewarded * s.referrerDays, refereeDays: rewarded * s.refereeDays,
    threshold: s.activationBlocks,
  };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Statut d'un compte (sans détail des sources parrainage : compteurs seulement). */
function publicStatus(userId, now = new Date(), sandbox = null) {
  const sb = sandbox ?? (_ledgerFor(userId) === 'sandbox');
  const st = _statusOf(Number(userId), sb, now);
  return { active: st.active, until: st.until, remainingDays: st.remainingDays, totalDays: st.totalDays, grants: st.grants, sandbox: sb, autoRenew: false };
}

/** Vue joueur : null si l'avant-première est fermée pour ce compte (la route répond alors 404). */
function playerView(userId, now = new Date()) {
  const ledger = _ledgerFor(userId);
  if (!ledger) return null;
  const s = getSettings();
  const uid = Number(userId);
  const rewarded = conn().prepare("SELECT COUNT(*) AS n FROM vip_referral_rewards WHERE referrer_id = ? AND status = 'granted'").get(uid).n;
  return {
    status: publicStatus(uid, now, ledger === 'sandbox'),
    benefits: BENEFITS.filter(b => b.status !== 'excluded').map(b => ({ key: b.key, status: b.status, active: false })),
    referral: {
      enabled: s.referralVipEnabled, referrerDays: s.referrerDays, refereeDays: s.refereeDays,
      maxRewarded: s.maxRewarded, activationBlocks: s.activationBlocks, rewarded,
    },
    payments: false,
  };
}

function adminView(now = new Date()) {
  const s = getSettings();
  const t = conn().prepare(`SELECT COUNT(*) AS grants,
        SUM(CASE WHEN revoked_at IS NULL THEN days ELSE 0 END) AS days,
        SUM(CASE WHEN sandbox = 1 THEN 1 ELSE 0 END) AS sandbox,
        SUM(CASE WHEN revoked_at IS NOT NULL THEN 1 ELSE 0 END) AS revoked
      FROM vip_grants`).get();
  const users = conn().prepare('SELECT DISTINCT user_id AS id, sandbox FROM vip_grants WHERE revoked_at IS NULL').all();
  let activeReal = 0, activeSandbox = 0;
  for (const u of users) if (_statusOf(u.id, u.sandbox === 1, now).active) { if (u.sandbox) activeSandbox++; else activeReal++; }
  const recent = conn().prepare(`SELECT g.id, g.user_id AS userId, u.username, g.source, g.days, g.sandbox, g.granted_at AS grantedAt,
        g.actor, g.note, g.revoked_at AS revokedAt FROM vip_grants g LEFT JOIN users u ON u.id = g.user_id ORDER BY g.id DESC LIMIT 100`).all()
    .map(g => ({ ...g, sandbox: g.sandbox === 1 }));
  const referral = conn().prepare('SELECT status, COUNT(*) AS n FROM vip_referral_rewards GROUP BY status').all();
  const audit = conn().prepare('SELECT id, created_at AS createdAt, action, user_id AS userId, details, actor FROM vip_audit ORDER BY id DESC LIMIT 50').all()
    .map(a => ({ ...a, details: a.details ? JSON.parse(a.details) : null }));
  return {
    feature: FEATURE, preview: previews.settings(FEATURE),
    settings: s, limits: INT_LIMITS, sources: SOURCES, benefits: BENEFITS,
    totals: { grants: t.grants || 0, days: t.days || 0, sandbox: t.sandbox || 0, revoked: t.revoked || 0, activeReal, activeSandbox },
    referral: Object.fromEntries(referral.map(r => [r.status, r.n])),
    retro: retroPreview(),
    recent, audit,
    payments: false,
  };
}

module.exports = {
  FEATURE, SOURCES, BENEFITS, DEFAULTS, INT_LIMITS, VipError,
  init, getSettings, updateSettings, timeline, isActive, eligibility, adminGrant, revokeGrant, onSave, retroPreview,
  publicStatus, playerView, adminView,
};
