/**
 * tools/icons/text-model.js — Modèle texte OpenAI (Chat Completions) partagé par le panel admin
 * (blocs, badges, collections, actualités, contrôle du sujet de l'Atelier d'icônes) et l'outil de
 * traduction (#143).
 *
 * Incident du 17/12/2026 : `gpt-5-mini` (défaut historique) a été arrêté par OpenAI le 11/12/2026
 * (https://developers.openai.com/api/docs/deprecations) ; chaque appel répondait
 * « 404 model_not_found » et le contrôle du sujet des icônes échouait.
 *
 * Remplacement : `gpt-6-luna` — Chat Completions, entrée image et sorties structurées (json_schema)
 * prises en charge, 0,10 $ / 0,50 $ par million de jetons (moins cher que gpt-5-mini à 0,25 $ / 2 $).
 * Le remplaçant officiel listé par OpenAI, `gpt-6.1-terra` (1 $ / 5 $), reste sélectionnable.
 *
 * Configuration (~/.config/dig/openai.env, facultatif) : DIG_TEXT_MODEL, DIG_TEXT_PRICE_INPUT_PER_M,
 * DIG_TEXT_PRICE_OUTPUT_PER_M, DIG_TEXT_EST_COST_USD. Aucun secret ici.
 */

'use strict';

const DEFAULT_TEXT_MODEL = 'gpt-6-luna';

// Tarifs publics (USD par million de jetons) relevés le 18/12/2026 sur developers.openai.com
const KNOWN_TEXT_MODELS = Object.freeze({
  'gpt-6-luna':    { input: 0.1, output: 0.5 },
  'gpt-6.1-terra': { input: 1,   output: 5 },
});

// Modèle inconnu sans tarif configuré : tarif prudent (le plus cher connu) pour ne jamais sous-estimer
const FALLBACK_PRICES = Object.freeze({ input: 1, output: 5 });

// Modèles arrêtés par OpenAI (date d'arrêt, remplaçant conseillé) : refusés AVANT l'appel, message explicite
const RETIRED_TEXT_MODELS = Object.freeze({
  'gpt-5-mini':            { shutdown: '2026-12-11', replacement: DEFAULT_TEXT_MODEL },
  'gpt-5-mini-2025-08-07': { shutdown: '2026-12-11', replacement: DEFAULT_TEXT_MODEL },
  'gpt-4.1-nano':          { shutdown: '2026-10-23', replacement: DEFAULT_TEXT_MODEL },
  'gpt-4.1-nano-2025-04-14': { shutdown: '2026-10-23', replacement: DEFAULT_TEXT_MODEL },
});

const _frDate = iso => iso.split('-').reverse().join('/');

/** Message explicite pour un modèle arrêté (null s'il ne l'est pas). */
function retiredMessage(model) {
  const r = RETIRED_TEXT_MODELS[model];
  if (!r) return null;
  return `Modèle texte « ${model} » arrêté par OpenAI le ${_frDate(r.shutdown)} : aucun appel n'est possible avec lui. `
    + `Retirez DIG_TEXT_MODEL de ~/.config/dig/openai.env (défaut : ${DEFAULT_TEXT_MODEL}) ou indiquez un modèle disponible (ex. ${r.replacement}).`;
}

/**
 * Modèle texte et tarifs d'après la configuration brute (parseEnvFile). Les tarifs configurés priment ;
 * sinon ceux du modèle connu ; sinon un tarif prudent (`pricesKnown` = false).
 */
function textModelConfig(raw = {}) {
  const num = (k, d) => (raw[k] === undefined || raw[k] === '' || !Number.isFinite(Number(raw[k])) ? d : Number(raw[k]));
  const model = String(raw.DIG_TEXT_MODEL || '').trim() || DEFAULT_TEXT_MODEL;
  const known = KNOWN_TEXT_MODELS[model];
  const base = known ?? FALLBACK_PRICES;
  return {
    model,
    prices: { input: num('DIG_TEXT_PRICE_INPUT_PER_M', base.input), output: num('DIG_TEXT_PRICE_OUTPUT_PER_M', base.output) },
    pricesKnown: !!known || (raw.DIG_TEXT_PRICE_INPUT_PER_M != null && raw.DIG_TEXT_PRICE_OUTPUT_PER_M != null),
    estCostUsd: num('DIG_TEXT_EST_COST_USD', 0.01),
    retired: retiredMessage(model),
  };
}

/**
 * Message d'erreur lisible pour une réponse OpenAI en échec. Le cas « modèle introuvable / arrêté »
 * (404 model_not_found, incident #143) est nommé explicitement avec la marche à suivre.
 */
function describeApiError(status, error = {}, model = '', fallbackText = '') {
  const code = String(error.code || ''), type = String(error.type || '');
  const msg = String(error.message || fallbackText || '').slice(0, 300);
  if (code === 'model_not_found' || (status === 404 && /model/i.test(msg))) {
    return `OpenAI ${status} ${type} ${code} : modèle texte « ${model} » indisponible (retiré ou inaccessible à cette clé). `
      + `Retirez DIG_TEXT_MODEL de ~/.config/dig/openai.env (défaut : ${DEFAULT_TEXT_MODEL}) ou indiquez un modèle disponible. Détail OpenAI : ${msg}`;
  }
  return `OpenAI ${status} ${type} ${code} : ${msg}`;
}

module.exports = { DEFAULT_TEXT_MODEL, KNOWN_TEXT_MODELS, FALLBACK_PRICES, RETIRED_TEXT_MODELS, retiredMessage, textModelConfig, describeApiError };
