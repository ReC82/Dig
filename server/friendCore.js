'use strict';
/**
 * friendCore.js — règles pures du coup de main (#247), partagées par le vrai jeu (friends.js) et l'essai rapide (friendsTrial.js) : une seule définition.
 *   gain = `pct` % de la durée INITIALE du chantier, plafonné à `capMin` minutes, jamais plus que le temps restant.
 *   Limites : par chantier, reçues par jour, données par jour, une seule aide par paire de joueurs et par jour (dans un sens ou dans l'autre).
 */
const MIN = 60_000;
const DEFAULTS = Object.freeze({
  maxFriends: 50, requestsPerDay: 10, maxPendingOut: 10, maxPendingIn: 30, retryDays: 30,
  visits: true, helps: true, pct: 5, capMin: 15, perSite: 3, receivedPerDay: 3, givenPerDay: 5, minHelperBlocks: 50,
  kinds: Object.freeze({ build: true, upgrade: true, parcel: true }),
});
/** Bornes de l'admin. */
const LIMITS = { maxFriends: [1, 200], requestsPerDay: [1, 50], maxPendingOut: [1, 50], maxPendingIn: [1, 200], retryDays: [1, 365],
  pct: [1, 20], capMin: [1, 120], perSite: [1, 10], receivedPerDay: [1, 20], givenPerDay: [1, 20], minHelperBlocks: [0, 1000] };
const KINDS = Object.keys(DEFAULTS.kinds);

/** Millisecondes retirées par une aide, à la seconde près (au moins une seconde tant qu'il reste du temps). */
function gain(plannedMs, leftMs, s) {
  if (!(leftMs > 0)) return 0;
  const cut = Math.floor(Math.min(plannedMs * s.pct / 100, s.capMin * MIN) / 1000) * 1000;
  return Math.min(leftMs, Math.max(1000, cut));
}
/** Première limite atteinte, ou null. `n` = { left, site, received, given, pair }. */
function limit(n, s) {
  if (!(n.left > 0)) return 'site_done';
  if (n.pair) return 'pair_today';
  if (n.given >= s.givenPerDay) return 'given_max';
  if (n.received >= s.receivedPerDay) return 'received_max';
  return n.site >= s.perSite ? 'site_max' : null;
}

module.exports = { DEFAULTS, LIMITS, KINDS, gain, limit };
