#!/usr/bin/env node
/**
 * tools/icons/ai-usage.js — Bilan des appels API IA de Dig (#154) pour les rapports de ticket, en lecture seule.
 *
 *   node tools/icons/ai-usage.js [--json] [--months 3]
 *
 * Lit le journal commun (~/.local/state/dig-icons/ledger.jsonl ou DIG_ICONS_LEDGER) et l'éventuel garde-fou mensuel
 * réactivé par le propriétaire (~/.config/dig/openai.env, DIG_AI_MONTHLY_GUARD_USD ; aucun par défaut depuis le 21/12 ;
 * seuls les réglages sont lus, jamais la clé). Affiche : dépense estimée du mois (/ garde-fou s'il existe), état d'épuisement des crédits, par mois la répartition par source et
 * par modèle, et les derniers échecs. Les montants sont des ESTIMATIONS (usage renvoyé par l'API × tarifs configurés) :
 * le solde réel est celui du tableau de bord OpenAI.
 */
'use strict';

const fs = require('fs');
const oa = require('./openai-images');
const ab = require('./ai-budget');

function guardFromConfig() {
  try { return ab.resolveMonthlyGuard(fs.existsSync(oa.CONFIG_FILE) ? oa.parseEnvFile(oa.CONFIG_FILE).DIG_AI_MONTHLY_GUARD_USD : undefined); }
  catch (_) { return ab.resolveMonthlyGuard(undefined); }
}

function format(r) {
  const lines = [];
  lines.push(r.guardUsd == null
    ? `API IA de Dig — ${r.month} : ${r.monthUsd.toFixed(2)} USD estimés — aucun garde-fou mensuel local (limite = crédits prépayés)`
    : `API IA de Dig — ${r.month} : ${r.monthUsd.toFixed(2)} USD estimés / garde-fou ${r.guardUsd} USD (reste ${r.remainingUsd.toFixed(2)} USD)`);
  lines.push(r.exhaustion.exhausted
    ? `Crédits : ÉPUISÉS (refus du ${r.exhaustion.at})${r.exhaustion.paused ? ` — appels suspendus encore ${r.exhaustion.retryAfterH} h` : ' — un essai est permis'}`
    : 'Crédits : aucun refus « insufficient_quota » en cours');
  for (const [mo, b] of Object.entries(r.months)) {
    lines.push(`- ${mo} : ${b.calls} appels (${b.failures} échecs), ${b.usd.toFixed(2)} USD`);
    lines.push(`    sources : ${Object.entries(b.bySource).map(([k, v]) => `${k} ${v.calls}× ${v.usd.toFixed(2)}`).join(' · ')}`);
    lines.push(`    modèles : ${Object.entries(b.byModel).map(([k, v]) => `${k} ${v.calls}× ${v.usd.toFixed(2)}`).join(' · ')}`);
  }
  if (r.recentFailures.length) {
    lines.push('Derniers échecs :');
    for (const f of r.recentFailures) lines.push(`    ${f.at} ${f.source || ''} ${f.model || ''} — ${f.error}`);
  }
  return lines.join('\n');
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--months');
  const months = i >= 0 ? Number(argv[i + 1]) || 3 : 3;
  const r = ab.usageReport(oa.readLedger(), { guardUsd: guardFromConfig(), months });
  console.log(argv.includes('--json') ? JSON.stringify(r, null, 2) : format(r));
}

module.exports = { format, guardFromConfig };
