'use strict';
/**
 * towerCore.js — règles pures de la Tour des mineurs (#246), communes au vrai mode (tower.js) et à l'essai rapide (towerTrial.js).
 *
 * Le recomptage des frappes est celui des duels (#126, pvpDuels.scoreTaps) : mêmes seuils, même rebond, même refus d'une cadence non humaine. Ici, une
 * frappe hors de la fenêtre n'est jamais comptée et une réussite est acquise dès que l'objectif est atteint, même si le joueur s'arrête avant la fin.
 */
const pvp = require('./pvpDuels');

const COUNTDOWN_MS = pvp.COUNTDOWN_MS, MIN_INTERVAL_MS = pvp.MIN_INTERVAL_MS;
/** Un envoi reste accepté 2 h, comme une manche de duel : une coupure de réseau ne fait pas perdre l'essai. */
const SUBMIT_MS = pvp.ROUND_SUBMIT_MS;
/** Tolérance d'horloge entre le serveur et l'appareil, comme en duel. */
const TOLERANCE_MS = pvp.EARLY_TOLERANCE_MS;
/** Six étages : objectif de frappes et durée proposés par le propriétaire (1 à 2,75 frappes par seconde ; les duels réels se jouent entre 6 et 8). */
const STAGES = [[30, 30], [60, 45], [100, 60], [160, 75], [220, 90], [330, 120]].map(([target, seconds]) => ({ target, seconds }));
const LIMITS = { target: [5, 600], seconds: [10, 180], pace: 4 };
const DAILY_SECONDS = [30, 45, 60];

/** Seuils anti-triche des duels, figés au départ de l'essai. */
const guard = () => { const { maxCps, burstCps } = pvp.settings(); return { maxCps, burstCps }; };
/** Fin de la fenêtre de jeu, en heure du serveur. */
const endOf = (startedMs, seconds) => startedMs + COUNTDOWN_MS + seconds * 1000;

/** Instant (ms) de la frappe valide qui atteint l'objectif, ou null. Même règle de rebond que le recomptage. */
function reachedAt(taps, target) {
  let n = 0, last = -Infinity;
  for (const t of taps) { if (t - last < MIN_INTERVAL_MS) continue; last = t; if (++n === target) return t; }
  return null;
}

/**
 * Juge un essai. `rules` : { target, seconds, maxCps, burstCps } figés au départ. Le score du navigateur n'est jamais lu.
 * Rend { status: 'won' | 'lost' | 'invalid', score, raw, reachedMs, flags } ou { early: true } si ce journal ne peut pas encore exister.
 */
function judge(taps, rules, startedMs, nowMs) {
  const span = rules.seconds * 1000, inside = Array.isArray(taps) ? taps.filter(t => !(t > span)) : null;
  const r = pvp.scoreTaps(inside, rules.seconds, rules);
  if (r.flags.length) return { status: 'invalid', score: 0, raw: Array.isArray(taps) ? taps.length : 0, reachedMs: null, flags: r.flags };
  const won = r.score >= rules.target, last = inside.length ? inside[inside.length - 1] : 0;
  if (nowMs < startedMs + COUNTDOWN_MS + (won ? last : span) - TOLERANCE_MS) return { early: true };
  return { status: won ? 'won' : 'lost', score: r.score, raw: taps.length, reachedMs: won ? reachedAt(inside, rules.target) : null, flags: [] };
}

/** Un record est battu par plus de frappes, ou par autant de frappes avec un objectif atteint plus tôt. */
const better = (a, b) => !b || a.score > b.score || (a.score === b.score && a.ms != null && (b.ms == null || a.ms < b.ms));

const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
/**
 * Défi du jour : la cadence d'un étage déjà réussi (à partir du deuxième), sur 30, 45 ou 60 s. Déterministe : même jour, mêmes étages réussis, même défi.
 * `cleared` : numéros des étages réussis. Rend { stage, target, seconds } ou null tant que l'étage 2 n'est pas réussi.
 */
function dailyFor(day, cleared, stages) {
  const pool = cleared.filter(n => n >= 2 && stages[n - 1]).sort((a, b) => a - b);
  if (!pool.length) return null;
  const stage = pool[hash(`étage ${day}`) % pool.length], seconds = DAILY_SECONDS[hash(`durée ${day}`) % DAILY_SECONDS.length], s = stages[stage - 1];
  return { stage, seconds, target: Math.max(LIMITS.target[0], Math.round(s.target / s.seconds * seconds / 5) * 5) };
}

module.exports = { COUNTDOWN_MS, MIN_INTERVAL_MS, SUBMIT_MS, TOLERANCE_MS, STAGES, LIMITS, DAILY_SECONDS, guard, endOf, reachedAt, judge, better, dailyFor };
