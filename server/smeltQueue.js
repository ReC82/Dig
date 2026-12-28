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

/** Avance le lot jusqu'à `now`. Rend un nouvel état, le stock total et l'heure de fin du lot (null s'il continue). */
function advance(job, out, now, steps) {
  const j = { ...job };
  let doneAt = null;
  const begin = t => { j.unitStart = t; j.pausedAt = null; if (!j.legacy) j.unitMs = stepAt(steps, t).unitMs; };
  while (j.made < j.qty) {
    if (j.unitStart == null) {
      const from = j.pausedAt ?? now;
      const freed = steps.find(s => s.at > from && s.at <= now && s.cap > out);
      if (freed) begin(freed.at);
      else if (stepAt(steps, now).cap > out) begin(now);
      else { j.pausedAt = from; break; }
    }
    const end = j.unitStart + j.unitMs;
    if (end > now) break;
    j.made++; out++;
    if (j.made >= j.qty) { doneAt = end; j.unitStart = null; j.pausedAt = null; }
    else if (j.legacy || stepAt(steps, end).cap > out) begin(end);
    else { j.unitStart = null; j.pausedAt = end; }
  }
  return { job: j, out, doneAt };
}

/** Prochain arrêt prévu sans intervention du joueur : fin du lot, ou stock plein. Sert aux notifications. */
function stopAt(job, out, steps) {
  if (job.made >= job.qty) return null;
  if (job.unitStart == null) return job.pausedAt;
  let end = job.unitStart + job.unitMs, made = job.made + 1, stock = out + 1;
  while (made < job.qty) {
    const s = stepAt(steps, end);
    if (!job.legacy && s.cap <= stock) break;
    end += job.legacy ? job.unitMs : s.unitMs; made++; stock++;
  }
  return end;
}

module.exports = { advance, stopAt, stepAt };
