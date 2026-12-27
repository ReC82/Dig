'use strict';
/**
 * guestTransfer.js — Partie invitée → compte (ticket #95).
 *
 * Un invité joue sans compte : sa partie n'existe que dans le navigateur (localStorage). À la
 * création du compte (ou à la connexion d'un compte qui n'a encore AUCUNE sauvegarde), le jeu
 * envoie cette partie ici, une seule fois, au lieu de la glisser dans la première sauvegarde
 * ordinaire. Le serveur :
 *   - refuse d'écraser une sauvegarde existante (409 `account_has_save`) : aucun écrasement
 *     silencieux d'un compte déjà joué ;
 *   - vérifie la cohérence de la partie (types, bornes, profondeur ≤ blocs cassés + 1) et rejette
 *     explicitement (400 `guest_save_invalid`, la partie reste dans le navigateur) ;
 *   - n'accorde AUCUN point classé rétroactif : les compteurs de saison (blocs manuels, clics,
 *     blocs auto, indices) repartent de zéro à la création du compte ; la profondeur classée se
 *     reconstruit par la validation serveur habituelle (#9/#25/#77), clic après clic ;
 *   - écrit la sauvegarde et le journal (user_events `guest_save_transferred`) dans la même
 *     transaction ; un renvoi avec le même `transferId` (double envoi, réponse perdue, F5) est
 *     rejoué sans rien réécrire (idempotent).
 * Ce que la partie invitée contient (pièces, gemmes, fragments, améliorations…) est une donnée du
 * navigateur, comme toute sauvegarde de ce jeu : elle est reprise telle quelle, sans gain ajouté.
 */

const db = require('./db');
const Wallet = require('./wallet');

const EVENT = 'guest_save_transferred';
const ID_RE = /^[a-z0-9-]{8,64}$/i;
const MAX_VALUE = 1e15;   // borne de vraisemblance (pièces, gemmes, fragments, compteurs)

/** Compteurs de saison remis à zéro au transfert (jamais crédités rétroactivement au classement). */
const RANKED_COUNTERS = ['manualBlocks', 'autoBlocks', 'manualClicks', 'suspiciousScore', 'suspiciousBlocks', 'suspiciousValidBlocks',
  'fastManualBlocks', 'fastOnlyBlocks',
  'throttledHits', 'regularityScore'];

// ── Réglages du rappel d'inscription (panel admin, sans redéploiement) ────────

const DEFAULTS = { guest_reminder_blocks: '20', guest_reminder_every: '60' };
const CONFIG_RULES = {
  guest_reminder_blocks: ['entier de 0 à 100000 attendu (blocs cassés avant la 1ʳᵉ fenêtre ; 0 = jamais)', v => /^\d+$/.test(v) && +v <= 100000],
  guest_reminder_every:  ['entier de 10 à 100000 attendu (blocs entre deux rappels)', v => /^\d+$/.test(v) && +v >= 10 && +v <= 100000],
};

/** Validation d'un réglage du rappel ; null si la clé n'est pas un réglage du rappel. */
function validateConfigValue(key, raw) {
  const rule = CONFIG_RULES[key];
  if (!rule) return null;
  const v = String(raw).trim();
  return rule[1](v) ? { value: String(+v) } : { error: `${key} : ${rule[0]}.` };
}

/** Réglages publics du rappel (lus par le jeu des invités). */
function reminderSettings(config = db.getAdminConfig()) {
  const get = k => { const c = validateConfigValue(k, config[k] ?? DEFAULTS[k]); return c.error ? +DEFAULTS[k] : +c.value; };
  return { firstBlocks: get('guest_reminder_blocks'), everyBlocks: get('guest_reminder_every') };
}

// ── Contrôle de la partie invitée ─────────────────────────────────────────────

const isCount = v => Number.isSafeInteger(v) && v >= 0 && v <= MAX_VALUE;
const isAmount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_VALUE;

/**
 * Raisons de refus (liste vide = partie acceptable). Seules des règles toujours vraies dans le jeu
 * officiel : chaque mètre descendu correspond à un bloc cassé (blocs normaux comme coffres).
 */
function problems(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['data'];
  const out = [];
  const stats = data.stats && typeof data.stats === 'object' && !Array.isArray(data.stats) ? data.stats : null;
  if (!Number.isSafeInteger(data.depth) || data.depth < 1 || data.depth > MAX_VALUE) out.push('depth');
  if (!Number.isSafeInteger(data.pickaxeLevel ?? 1) || (data.pickaxeLevel ?? 1) < 1) out.push('pickaxeLevel');
  for (const k of ['coins', 'gems', 'relicFragments']) if (data[k] !== undefined && !isAmount(data[k])) out.push(k);
  if (!stats || !isCount(stats.blocksDestroyed ?? 0)) out.push('stats.blocksDestroyed');
  else if (Number.isSafeInteger(data.depth) && data.depth - 1 > (stats.blocksDestroyed ?? 0)) out.push('depth>blocks');
  if (stats) for (const k of ['totalCoinsEarned', 'gemsFound', 'chestsFound']) if (stats[k] !== undefined && !isAmount(stats[k])) out.push(`stats.${k}`);
  if (data.seasonStats !== undefined && (typeof data.seasonStats !== 'object' || data.seasonStats === null || Array.isArray(data.seasonStats))) out.push('seasonStats');
  return out;
}

/** Copie transférée : compteurs classés à zéro (saison et profondeur max conservées), trace du transfert. */
function sanitize(data, transferId, now = new Date()) {
  const ss = data.seasonStats && typeof data.seasonStats === 'object' ? data.seasonStats : {};
  const seasonStats = { ...ss, isActive: false };
  for (const k of RANKED_COUNTERS) seasonStats[k] = 0;
  return { ...data, seasonStats, guestTransfer: { id: transferId, at: now.toISOString() } };
}

/** Résumé journalisé (aucune donnée personnelle) et renvoyé au jeu pour le message de confirmation. */
function summary(data) {
  const ss = data.seasonStats && typeof data.seasonStats === 'object' ? data.seasonStats : {};
  return {
    coins: Wallet.coinsOf(data), gems: data.gems ?? 0, fragments: data.relicFragments ?? 0,
    depth: data.depth, pickaxeLevel: data.pickaxeLevel ?? 1, blocks: data.stats?.blocksDestroyed ?? 0,
    guestManualBlocks: Number.isSafeInteger(ss.manualBlocks) ? ss.manualBlocks : 0,
  };
}

/** Transfert déjà fait pour ce compte (le plus récent), ou null. */
function lastTransfer(userId) {
  const row = db.getDb().prepare(`SELECT metadata, created_at FROM user_events WHERE user_id = ? AND event_type = ?
    ORDER BY id DESC LIMIT 1`).get(userId, EVENT);
  if (!row) return null;
  try { return { ...JSON.parse(row.metadata), createdAt: row.created_at }; } catch (_) { return { createdAt: row.created_at }; }
}

/**
 * Transfert de la partie invitée vers le compte `userId`.
 * @param {object}   p
 * @param {object}   p.data         sauvegarde invitée (même format que POST /api/me/save)
 * @param {string}   p.transferId   identifiant tiré par le navigateur (rejeu idempotent)
 * @param {Function} [p.mayWrite]   contrôle de la session de jeu (#35), appelé dans la transaction
 * @param {Function} [p.beforeWrite] ajustements serveur de la copie (collection #39), dans la transaction
 * @returns {{ ok: true, version: number, replayed?: true, summary: object }
 *         | { error: 'invalid_id'|'guest_save_invalid'|'account_has_save'|'not_controller', fields?: string[] }}
 */
function transfer(userId, { data, transferId, mayWrite = () => true, beforeWrite = null, now = new Date() } = {}) {
  if (typeof transferId !== 'string' || !ID_RE.test(transferId)) return { error: 'invalid_id' };
  const bad = problems(data);
  if (bad.length) return { error: 'guest_save_invalid', fields: bad.slice(0, 10) };

  return db.runTransaction(() => {
    const prev = lastTransfer(userId);
    const current = db.getUserSave(userId);
    // Rejeu (double envoi, réponse perdue, F5 pendant l'envoi) : rien n'est réécrit
    if (prev && prev.transferId === transferId) {
      return { ok: true, replayed: true, version: current ? current.version : prev.version, summary: prev.summary ?? null };
    }
    if (!mayWrite()) return { error: 'not_controller' };
    // Le compte a déjà une partie : jamais écrasée par une partie invitée
    if (current) return { error: 'account_has_save' };

    const copy = sanitize(data, transferId, now);
    if (typeof beforeWrite === 'function') beforeWrite(copy);
    const res = db.upsertUserSave(userId, JSON.stringify(copy), { expectedVersion: null });
    if (res.conflict) return { error: 'account_has_save' };
    const sum = summary(data);
    db.logUserEvent(userId, EVENT, { transferId, version: res.version, summary: sum });
    return { ok: true, version: res.version, summary: sum };
  });
}

module.exports = { transfer, problems, sanitize, summary, lastTransfer, validateConfigValue, reminderSettings,
  RANKED_COUNTERS, EVENT, DEFAULTS };
