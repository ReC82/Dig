'use strict';
/**
 * brotherhoodCore.js — règles pures du chantier hebdomadaire des Confréries (#248), partagées par le vrai jeu (brotherhoods.js), l'essai rapide
 * (brotherhoodTrial.js) et la simulation du panel : une seule définition.
 *   - Une action réelle = 1 point, une fois par jour et par action ; au plus `perDay` par jour et `perWeek` par semaine et par compte.
 *   - Palier t atteint EN ÉQUIPE : points du chantier ≥ team[t] × N (N figé au lancement) ET points apportés par ce joueur ≥ mins[t].
 *   - Palier t atteint SEUL (voie personnelle, ou rattrapage d'un participant) : points personnels de la semaine ≥ solo[t].
 *   - Un seul lot par palier, quelle que soit la voie.
 */
const ACTIONS = ['blocks', 'blocks2', 'trip', 'harvest', 'challenge'];
const LOT_ITEMS = ['bois', 'pierre', 'roseau', 'argile', 'gres', 'terre_meuble', 'herbes'];   // matériaux ordinaires, et eux seuls
const DEFAULTS = Object.freeze({
  maxMembers: 6, invitesPerDay: 10, maxPendingIn: 20, retryDays: 7, createPerWeek: 2, launchWaitHours: 24,
  perDay: 2, perWeek: 12, blocks: 10, blocks2: 30,
  actions: Object.freeze({ blocks2: true, trip: true, harvest: true, challenge: true }),
  team: Object.freeze([3, 6, 9]), mins: Object.freeze([2, 4, 6]), solo: Object.freeze([3, 6, 9]),
  lots: Object.freeze([{ item: 'bois', qty: 3 }, { item: 'pierre', qty: 3 }, { item: 'roseau', qty: 1 }]),
});
/** Bornes de l'admin. */
const LIMITS = { maxMembers: [2, 10], invitesPerDay: [1, 50], maxPendingIn: [1, 100], retryDays: [0, 90], createPerWeek: [1, 10], launchWaitHours: [0, 72], perDay: [1, 4], perWeek: [3, 28], blocks: [5, 200], blocks2: [10, 500] };
const TIER_LISTS = ['team', 'mins', 'solo'], MAX_LOT = 10;
/** Partie du barème figée au lancement : un réglage changé ensuite ne touche jamais un chantier commencé. */
const RULE_KEYS = ['perDay', 'perWeek', 'blocks', 'blocks2', 'actions', 'team', 'mins', 'solo', 'lots'];
const rulesOf = s => Object.fromEntries(RULE_KEYS.map(k => [k, s[k]]));

/** Barème cohérent ? Rend un message, ou null. */
function check(s) {
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (!Number.isInteger(s[k]) || s[k] < lo || s[k] > hi) return `${k} : entier de ${lo} à ${hi}.`;
  if (s.perWeek > s.perDay * 7) return 'Le plafond de la semaine dépasse 7 fois celui du jour.';
  if (s.blocks2 <= s.blocks) return 'Le second objectif de blocs doit être plus haut que le premier.';
  for (const k of TIER_LISTS) if (!Array.isArray(s[k]) || s[k].length !== 3 || s[k].some(n => !Number.isInteger(n) || n < 1) || !(s[k][0] < s[k][1] && s[k][1] < s[k][2])) return `${k} : trois entiers croissants.`;
  if (s.team[2] > s.perWeek || s.solo[2] > s.perWeek) return 'Le dernier palier dépasse le plafond de la semaine : il serait impossible.';
  if (s.mins.some((n, i) => n > s.solo[i])) return 'Le minimum en équipe ne peut pas dépasser le seuil de la voie seule.';
  if (!Array.isArray(s.lots) || !s.lots.length || s.lots.length > 4 || new Set(s.lots.map(l => l?.item)).size !== s.lots.length) return 'Lots : de 1 à 4 choix différents.';
  for (const l of s.lots) if (!LOT_ITEMS.includes(l.item) || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_LOT) return `Lot : ${LOT_ITEMS.join(', ')}, quantité de 1 à ${MAX_LOT}.`;
  return null;
}

const enabled = (action, r) => action === 'blocks' || r.actions[action] === true;
/** Pourquoi cette action ne donne pas de point maintenant, ou null. `n` = { done (déjà comptée aujourd'hui), day, week }. */
function refuse(action, n, r) {
  if (!ACTIONS.includes(action) || !enabled(action, r)) return 'closed';
  if (n.done) return 'done';
  if (n.week >= r.perWeek) return 'week_full';
  return n.day >= r.perDay ? 'day_full' : null;
}
/** Les trois paliers d'un joueur. `p` = { points, given (points apportés au chantier commun), team: { n, points } | null }. */
function tiers(p, r) {
  return r.solo.map((alone, i) => {
    const need = p.team ? r.team[i] * p.team.n : null, byTeam = !!p.team && p.team.points >= need && p.given >= r.mins[i], bySolo = p.points >= alone;
    return { tier: i + 1, need, min: p.team ? r.mins[i] : null, solo: alone, teamOk: !!p.team && p.team.points >= need, due: byTeam || bySolo, via: byTeam ? 'team' : bySolo ? 'solo' : null };
  });
}
/** Étape visible du chantier (0 à 3). */
const stage = (points, goals) => goals.filter(g => points >= g).length;
const goals = (n, r) => (n ? r.team.map(x => x * n) : r.solo);

/** Une semaine simulée : points de chaque joueur (déjà plafonnés) → étape commune, lots par joueur, et ce que chacun aurait eu seul. */
function simulate(points, r) {
  const list = points.map(x => Math.max(0, Math.min(r.perWeek, Math.floor(Number(x) || 0)))), total = list.reduce((a, b) => a + b, 0), team = list.length > 1 ? { n: list.length, points: total } : null;
  return { n: list.length, total, goals: goals(team ? list.length : 0, r), stage: stage(total, goals(team ? list.length : 0, r)),
    players: list.map(x => { const t = tiers({ points: x, given: x, team }, r); return { points: x, lots: t.filter(y => y.due).length, byTeam: t.filter(y => y.via === 'team').length, alone: r.solo.filter(y => x >= y).length }; }) };
}

module.exports = { ACTIONS, LOT_ITEMS, DEFAULTS, LIMITS, TIER_LISTS, MAX_LOT, RULE_KEYS, rulesOf, check, enabled, refuse, tiers, stage, goals, simulate };
