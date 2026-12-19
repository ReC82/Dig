/**
 * DIG! — Session de jeu unique par compte (ticket #35).
 *
 * Un seul « contrôleur » (onglet, navigateur, appareil ou PWA) peut miner pour un compte.
 * Chaque page de jeu tire un identifiant aléatoire (`controllerId`) et prend la main au
 * chargement (POST /api/me/play/claim) : la dernière page ouverte gagne, les autres reçoivent
 * « Partie ouverte sur un autre appareil — Jouer ici ». Le serveur refuse toute sauvegarde ou
 * ouverture de coffre d'un ancien contrôleur (requête tardive comprise) : rien n'est écrasé,
 * aucun gain n'est dupliqué. La déconnexion n'est jamais forcée : seul le droit de jouer change.
 *
 * Bail : le contrôleur actif signale sa présence (heartbeat) ; sans signal pendant LEASE_TTL_MS
 * (onglet fermé, appareil éteint, plantage), une autre page déjà ouverte peut reprendre la main
 * sans action du joueur. Toutes les écritures sont synchrones (better-sqlite3) dans une
 * transaction : deux prises de contrôle simultanées ne peuvent pas réussir toutes les deux.
 *
 * Reprise sur un autre appareil (#150) : une page ÉVINCÉE par une prise de main explicite (autre
 * appareil, autre onglet) est mémorisée (`play_displaced`). Elle ne reprend plus jamais la main
 * d'elle-même, même bail expiré (`onlyIfFree` refusé, `canResume` faux, pas de prise implicite par
 * une écriture) : sinon un PC resté ouvert au travail reprenait la partie dès que le téléphone passait
 * en arrière-plan 45 s, et le téléphone se voyait refuser ses runes. Seul le bouton « Reprendre la
 * partie sur cet appareil » (prise explicite) la rend de nouveau active.
 */

'use strict';

const db = require('./db');

const LEASE_TTL_MS = 45_000;
const DISPLACED_KEEP_MS = 30 * 24 * 3600 * 1000;   // une page ouverte plus d'un mois est rechargée de toute façon
const CONTROLLER_RE = /^[A-Za-z0-9_-]{8,64}$/;

function isValidControllerId(id) {
  return typeof id === 'string' && CONTROLLER_RE.test(id);
}

function getController(userId) {
  return db.getDb().prepare('SELECT * FROM play_controllers WHERE user_id = ?').get(userId) ?? null;
}

function isDisplaced(userId, controllerId) {
  return !!db.getDb().prepare('SELECT 1 FROM play_displaced WHERE user_id = ? AND controller_id = ?').get(userId, controllerId);
}

function describe(row, now) {
  return { controllerId: row.controller_id, epoch: row.epoch, expired: now - row.heartbeat_ms > LEASE_TTL_MS };
}

/**
 * Prend la main pour `controllerId` (idempotent pour le contrôleur déjà actif).
 * @param {object} [opts]
 * @param {boolean} [opts.onlyIfFree]  ne prend la main que si personne ne l'a ou si le bail a expiré
 * @returns {{ ok: boolean, epoch: number, previousActive: boolean }}
 */
function claim(userId, controllerId, { onlyIfFree = false, now = Date.now() } = {}) {
  const d = db.getDb();
  return d.transaction(() => {
    const row = getController(userId);
    if (row && row.controller_id === controllerId) {
      d.prepare('UPDATE play_controllers SET heartbeat_ms = ? WHERE user_id = ?').run(now, userId);
      return { ok: true, epoch: row.epoch, previousActive: false };
    }
    const previousActive = !!row && now - row.heartbeat_ms <= LEASE_TTL_MS;
    if (onlyIfFree && previousActive) return { ok: false, epoch: row.epoch, previousActive };
    // Page évincée (#150) : jamais de reprise automatique, seulement explicite
    if (onlyIfFree && isDisplaced(userId, controllerId)) return { ok: false, epoch: row ? row.epoch : 0, previousActive, displaced: true };
    const epoch = row ? row.epoch + 1 : 1;
    if (row) {
      d.prepare('DELETE FROM play_displaced WHERE user_id = ? AND displaced_ms < ?').run(userId, now - DISPLACED_KEEP_MS);
      d.prepare(`INSERT INTO play_displaced (user_id, controller_id, displaced_ms) VALUES (?, ?, ?)
        ON CONFLICT(user_id, controller_id) DO UPDATE SET displaced_ms = excluded.displaced_ms`).run(userId, row.controller_id, now);
    }
    d.prepare('DELETE FROM play_displaced WHERE user_id = ? AND controller_id = ?').run(userId, controllerId);
    d.prepare(`
      INSERT INTO play_controllers (user_id, controller_id, epoch, claimed_ms, heartbeat_ms)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        controller_id = excluded.controller_id, epoch = excluded.epoch,
        claimed_ms = excluded.claimed_ms, heartbeat_ms = excluded.heartbeat_ms
    `).run(userId, controllerId, epoch, now, now);
    return { ok: true, epoch, previousActive };
  })();
}

/** Signal de présence : { active } (le bail n'est prolongé que pour le contrôleur actif). */
function heartbeat(userId, controllerId, now = Date.now()) {
  const row = getController(userId);
  if (row && row.controller_id === controllerId) {
    db.getDb().prepare('UPDATE play_controllers SET heartbeat_ms = ? WHERE user_id = ?').run(now, userId);
    return { active: true, epoch: row.epoch };
  }
  // Personne ne joue (aucun bail ou bail expiré) : la page peut reprendre la main d'elle-même,
  // sauf si elle a été évincée par une reprise ailleurs (#150 : bouton explicite seulement)
  const displaced = isDisplaced(userId, controllerId);
  const out = { active: false, canResume: !displaced && (!row || describe(row, now).expired), epoch: row ? row.epoch : 0 };
  if (displaced) out.displaced = true;
  return out;
}

/**
 * Droit d'écriture d'une requête de jeu (sauvegarde, coffre) — à appeler DANS la transaction
 * d'écriture pour qu'aucune prise de contrôle ne puisse s'intercaler.
 *   - `controllerId` fourni : accepté s'il est le contrôleur actif, ou si personne n'a la main
 *     (il la prend alors) ; refusé si un autre contrôleur l'a, même avec un bail expiré
 *     (l'ancien appareil doit d'abord reprendre la main explicitement et relire la sauvegarde).
 *   - absent (onglet ouvert avant la mise à jour) : accepté sauf si un contrôleur actif existe.
 * @returns {boolean}
 */
function mayWrite(userId, controllerId, now = Date.now()) {
  const row = getController(userId);
  if (controllerId === undefined || controllerId === null) {
    return !row || describe(row, now).expired;
  }
  if (!row) {
    if (isDisplaced(userId, controllerId)) return false;   // page évincée puis déconnexion ailleurs : pas de prise implicite (#150)
    claim(userId, controllerId, { now }); return true;
  }
  if (row.controller_id !== controllerId) return false;
  db.getDb().prepare('UPDATE play_controllers SET heartbeat_ms = ? WHERE user_id = ?').run(now, userId);
  return true;
}

/** Fin de partie volontaire (déconnexion) : libère la main si cette page l'avait. */
function release(userId, controllerId) {
  db.getDb().prepare('DELETE FROM play_controllers WHERE user_id = ? AND controller_id = ?').run(userId, controllerId);
}

module.exports = { LEASE_TTL_MS, isValidControllerId, getController, isDisplaced, claim, heartbeat, mayWrite, release };
