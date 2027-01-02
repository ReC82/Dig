'use strict';
/**
 * smeltQueue.js — File de fonte unitaire (#203) : calcul PUR, sans base ni horloge, partagé par la vraie fonte et l'essai gratuit.
 *
 *   - Un lot de `qty` lingots prépayés sort UN lingot par intervalle, dans un stock de sortie de taille limitée.
 *   - Un lingot ne COMMENCE que s'il aura sa place : stock plein → file en pause, aucun lingot perdu, aucun temps accumulé.
 *   - La file repart à l'instant où une place se libère : récupération (l'appelant avance la file à cet instant) ou niveau supérieur atteint
 *     (`steps`, à son heure exacte même si le joueur était absent).
 *   - La durée d'un lingot est fixée quand il commence : un niveau gagné ne touche que les suivants.
 *   - `legacy` : lot payé avant #203. Il garde son calendrier d'origine et n'est jamais arrêté par la taille du stock.
 *
 * job  = { qty, made, unitStart, unitMs, pausedAt, legacy }   (unitStart nul = en pause depuis pausedAt)
 * step = { at, cap, unitMs } par date croissante ; le premier vaut depuis toujours.
 */

/** Règle (taille du stock, durée d'un lingot) en vigueur à l'instant t. */
function stepAt(steps, t) {
  let cur = steps[0];
  for (const s of steps) if (s.at <= t) cur = s;
  return cur;
}

/**
 * Plusieurs lignes, UN stock commun (#297) : rejoue les événements dans l'ordre (lingot fini, niveau atteint), donc le résultat ne dépend pas du moment où on lit.
 * Un lingot ne commence que s'il reste une place, lingots en cours des autres lignes compris ; la ligne qui attend depuis le plus longtemps passe d'abord.
 * `stepsOf(job, i)` : règles d'une ligne (même stock pour toutes, durée selon le métal). Rend les lignes dans l'ordre reçu, `pause` = premier arrêt rencontré.
 */
function _play(jobs, out, now, stepsOf) {
  const L = jobs.map((job, i) => ({ i, j: { ...job }, steps: stepsOf(job, i), doneAt: null, pause: null }));
  const waits = x => x.j.unitStart == null && x.j.made < x.j.qty, end = x => x.j.unitStart + x.j.unitMs;
  for (const x of L) if (waits(x)) { x.j.pausedAt ??= now; x.pause = x.j.pausedAt; }
  const fill = t => {
    for (const x of L.filter(v => waits(v) && v.j.pausedAt <= t).sort((a, b) => a.j.pausedAt - b.j.pausedAt || a.i - b.i)) {
      const s = stepAt(x.steps, t);
      if (!x.j.legacy && s.cap <= out + L.filter(v => v.j.unitStart != null).length) continue;
      x.j.unitStart = t; x.j.pausedAt = null; if (!x.j.legacy) x.j.unitMs = s.unitMs;
    }
  };
  const changes = [...new Set(L.flatMap(x => x.steps.map(s => s.at)))].filter(at => Number.isFinite(at) && at <= now).sort((a, b) => a - b);
  for (;;) {
    const x = L.filter(v => v.j.unitStart != null).sort((a, b) => end(a) - end(b) || a.i - b.i)[0], t = x ? end(x) : Infinity;
    if (changes.length && changes[0] <= t) { fill(changes.shift()); continue; }
    if (!x || t > now) break;
    x.j.made++; out++; x.j.unitStart = null;
    if (x.j.made >= x.j.qty) { x.doneAt = t; x.j.pausedAt = null; continue; }
    x.j.pausedAt = t; fill(t);
    if (waits(x)) x.pause ??= t;
  }
  if (Number.isFinite(now)) fill(now);
  return { lines: L.map(({ j, doneAt, pause }) => ({ job: j, doneAt, pause })), out };
}

/** Avance toutes les lignes jusqu'à `now` : { lines: [{ job, doneAt }], out }. `doneAt` = heure de fin du lot, null s'il continue. */
const advanceAll = (jobs, out, now, stepsOf) => _play(jobs, out, now, stepsOf);
/** Prochain arrêt de chaque ligne sans intervention du joueur : fin du lot, ou stock plein. Sert aux notifications. */
const stopsAll = (jobs, out, stepsOf) => _play(jobs, out, Infinity, stepsOf).lines.map((x, i) => (jobs[i].made >= jobs[i].qty ? null : x.pause ?? x.doneAt));

/** Une seule ligne (essai gratuit de la Fonderie). */
function advance(job, out, now, steps) { const r = advanceAll([job], out, now, () => steps); return { job: r.lines[0].job, out: r.out, doneAt: r.lines[0].doneAt }; }
const stopAt = (job, out, steps) => stopsAll([job], out, () => steps)[0];

module.exports = { advance, advanceAll, stopAt, stopsAll, stepAt };
