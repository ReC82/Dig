'use strict';
/**
 * installPrompt.js — Invitation à installer Dig sur l'écran d'accueil du smartphone (ticket #96).
 *
 * Le jeu (public/js/installPrompt.js) propose l'installation de la PWA (#21) une fois, sur
 * smartphone, après N blocs cassés ; « Plus tard » (ou une invitation ignorée) la repousse de
 * D jours. Ces deux réglages se changent dans le panel admin, sans redéploiement. Aucune donnée
 * de joueur n'est écrite côté serveur : le choix du joueur reste dans son navigateur.
 */

const db = require('./db');

const DEFAULTS = { install_prompt_blocks: '30', install_prompt_snooze_days: '7' };
const CONFIG_RULES = {
  install_prompt_blocks:      ['entier de 0 à 100000 attendu (blocs cassés avant l\'invitation ; 0 = jamais)', v => /^\d+$/.test(v) && +v <= 100000],
  install_prompt_snooze_days: ['entier de 1 à 365 attendu (jours avant de reproposer après « Plus tard »)', v => /^\d+$/.test(v) && +v >= 1 && +v <= 365],
};

/** Validation d'un réglage de l'invitation ; null si la clé n'en est pas un. */
function validateConfigValue(key, raw) {
  const rule = CONFIG_RULES[key];
  if (!rule) return null;
  const v = String(raw).trim();
  return rule[1](v) ? { value: String(+v) } : { error: `${key} : ${rule[0]}.` };
}

/** Réglages publics de l'invitation (lus par le jeu). */
function settings(config = db.getAdminConfig()) {
  const get = k => { const c = validateConfigValue(k, config[k] ?? DEFAULTS[k]); return c.error ? +DEFAULTS[k] : +c.value; };
  return { firstBlocks: get('install_prompt_blocks'), snoozeDays: get('install_prompt_snooze_days') };
}

module.exports = { validateConfigValue, settings, DEFAULTS };
