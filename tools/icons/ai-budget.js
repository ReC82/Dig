/**
 * tools/icons/ai-budget.js — Garde-fous de la politique API IA permanente (#154, décision du propriétaire du 19/12/2026).
 *
 * Politique (détails : docs/AI-API-POLICY.md) : les API IA sont autorisées PAR DÉFAUT pour les tâches approuvées, dans
 * les crédits disponibles. Aucun achat de crédit, aucune recharge automatique, aucun dépassement. Ce module ne lit que
 * le journal commun (~/.local/state/dig-icons/ledger.jsonl, alimenté par le panel, les scripts hors ligne et les
 * sessions) ; il ne lit jamais la clé et ne fait aucun appel réseau.
 *
 * Deux garde-fous, vérifiés AVANT chaque appel des outils hors ligne (sessions Claude/DIGORCH) :
 *   1. garde-fou mensuel local : dépense estimée du mois civil (UTC, comme la facturation OpenAI) de TOUT Dig
 *      + réservation de l'appel ≤ DIG_AI_MONTHLY_GUARD_USD (configuration du propriétaire, ~/.config/dig/openai.env ;
 *      20 USD par défaut, sous une recharge de ~20 EUR). Une variable d'environnement du même nom peut seulement
 *      l'ABAISSER (une session ne peut pas relever le plafond du propriétaire) ;
 *   2. épuisement des crédits : si le dernier événement significatif du journal est un refus « insufficient_quota »
 *      (crédits prépayés épuisés) de moins de EXHAUSTION_PAUSE_H heures, aucun nouvel appel : on signale et on continue
 *      la tâche sans API. Passé ce délai, un seul essai est permis (un refus pour crédit épuisé n'est pas facturé).
 * Le panel admin (⚙ Config → Budget IA) garde sa règle propre (plafond désactivé par défaut, décision du 03/11).
 */

'use strict';

const MONTHLY_GUARD_DEFAULT_USD = 20;
const EXHAUSTION_PAUSE_H = 6;

/** Refus fournisseur pour crédits épuisés / facturation (≠ limitation de débit temporaire). */
function isQuotaExhaustedMessage(msg) {
  return /insufficient_quota|billing_hard_limit|billing_not_active|exceeded your current quota|credit balance is too low/i.test(String(msg || ''));
}

function monthKey(now = new Date()) { return now.toISOString().slice(0, 7); }

/**
 * Garde-fou mensuel effectif : valeur du propriétaire (fichier de configuration) ou défaut, abaissable seulement par
 * l'environnement. `fileValue` : chaîne lue dans openai.env (ou undefined).
 */
function resolveMonthlyGuard(fileValue, envValue = process.env.DIG_AI_MONTHLY_GUARD_USD) {
  const owner = fileValue === undefined || fileValue === '' ? MONTHLY_GUARD_DEFAULT_USD : Number(fileValue);
  const base = Number.isFinite(owner) && owner >= 0 ? owner : MONTHLY_GUARD_DEFAULT_USD;
  const env = envValue === undefined || envValue === '' ? NaN : Number(envValue);
  return Number.isFinite(env) && env >= 0 ? Math.min(base, env) : base;
}

/** Dépense estimée du mois (UTC) de tout le journal commun. */
function monthSpend(entries, now = new Date()) {
  const month = monthKey(now);
  let usd = 0, calls = 0, failures = 0;
  for (const e of entries) {
    if (!String(e.at || '').startsWith(month)) continue;
    usd += Number(e.cost_usd) || 0; calls += 1;
    if (e.ok === false) failures += 1;
  }
  return { month, usd: +usd.toFixed(4), calls, failures };
}

/**
 * État d'épuisement : le dernier refus pour crédits épuisés n'a été suivi d'aucun appel réussi.
 * `paused` = ce refus date de moins de `pauseH` heures (aucun nouvel appel).
 */
function exhaustion(entries, now = new Date(), pauseH = EXHAUSTION_PAUSE_H) {
  let lastExhausted = null, lastOk = null;
  for (const e of entries) {
    const at = String(e.at || '');
    if (e.ok === false && isQuotaExhaustedMessage(e.error)) { if (!lastExhausted || at > lastExhausted) lastExhausted = at; }
    else if (e.ok === true || (e.ok === undefined && Number(e.cost_usd) > 0)) { if (!lastOk || at > lastOk) lastOk = at; }
  }
  const exhausted = !!lastExhausted && (!lastOk || lastExhausted > lastOk);
  const ageH = exhausted ? (now.getTime() - Date.parse(lastExhausted)) / 3600e3 : null;
  return { exhausted, at: exhausted ? lastExhausted : null, paused: exhausted && ageH < pauseH, retryAfterH: exhausted ? Math.max(0, +(pauseH - ageH).toFixed(1)) : 0 };
}

/**
 * Contrôle avant appel (outils hors ligne). Lève une erreur `code = 'AI_EXHAUSTED' | 'AI_MONTHLY_GUARD'` ;
 * rend { month, spentUsd, guardUsd, remainingUsd } sinon.
 */
function preflight({ entries = [], plannedUsd = 0, guardUsd = MONTHLY_GUARD_DEFAULT_USD, now = new Date() } = {}) {
  const ex = exhaustion(entries, now);
  if (ex.paused) {
    const err = new Error(`crédits API épuisés (refus « insufficient_quota » du ${ex.at}) : aucun nouvel appel avant ${ex.retryAfterH} h. `
      + 'Signale l\'épuisement au propriétaire et continue la tâche sans API (aucun achat ni recharge automatique, #154).');
    err.code = 'AI_EXHAUSTED'; throw err;
  }
  const m = monthSpend(entries, now);
  if (m.usd + plannedUsd > guardUsd + 1e-9) {
    const err = new Error(`garde-fou mensuel local atteint (#154) : ${m.usd.toFixed(2)} USD estimés en ${m.month} + ${plannedUsd.toFixed(2)} USD `
      + `réservés > ${guardUsd} USD (DIG_AI_MONTHLY_GUARD_USD, réglé par le propriétaire). Signale-le et continue sans API.`);
    err.code = 'AI_MONTHLY_GUARD'; throw err;
  }
  return { month: m.month, spentUsd: m.usd, guardUsd, remainingUsd: +(guardUsd - m.usd).toFixed(4) };
}

/** Bilan du journal pour les rapports : mois, sources, modèles, échecs récents, état d'épuisement. */
function usageReport(entries, { now = new Date(), guardUsd = MONTHLY_GUARD_DEFAULT_USD, months = 3 } = {}) {
  const byMonth = {};
  for (const e of entries) {
    const mo = String(e.at || '').slice(0, 7) || '?';
    const b = byMonth[mo] ||= { usd: 0, calls: 0, failures: 0, bySource: {}, byModel: {} };
    const c = Number(e.cost_usd) || 0;
    b.usd += c; b.calls += 1; if (e.ok === false) b.failures += 1;
    const src = e.source || (e.material ? 'icons-cli' : '?');
    const s = b.bySource[src] ||= { usd: 0, calls: 0 }; s.usd += c; s.calls += 1;
    const mdl = e.model || '?';
    const md = b.byModel[mdl] ||= { usd: 0, calls: 0 }; md.usd += c; md.calls += 1;
  }
  const keys = Object.keys(byMonth).sort().slice(-months);
  const round = o => { for (const v of Object.values(o)) v.usd = +v.usd.toFixed(4); return o; };
  const out = {};
  for (const k of keys) { const b = byMonth[k]; out[k] = { usd: +b.usd.toFixed(4), calls: b.calls, failures: b.failures, bySource: round(b.bySource), byModel: round(b.byModel) }; }
  const m = monthSpend(entries, now);
  return {
    month: m.month, monthUsd: m.usd, guardUsd, remainingUsd: +(guardUsd - m.usd).toFixed(4),
    exhaustion: exhaustion(entries, now), months: out,
    recentFailures: entries.filter(e => e.ok === false).slice(-5).map(e => ({ at: e.at, source: e.source || null, model: e.model || null, error: String(e.error || '').slice(0, 120) })),
  };
}

module.exports = {
  MONTHLY_GUARD_DEFAULT_USD, EXHAUSTION_PAUSE_H, isQuotaExhaustedMessage, monthKey, resolveMonthlyGuard, monthSpend,
  exhaustion, preflight, usageReport,
};
