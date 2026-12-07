/**
 * DIG! — Fichier SMTP transactionnel existant du serveur (~/.config/plugadmin/smtp.env), partagé
 * par les e-mails de saison (#94) et, depuis le 07/12/2026, les e-mails de compte des joueurs (#43).
 *
 * Le fichier appartient à l'administrateur du serveur (permissions 600) ; il n'est jamais copié,
 * affiché ni journalisé : seules les valeurs nécessaires au transport sont lues, à chaque envoi
 * (une rotation du mot de passe s'applique sans redémarrage). Clés acceptées : PLUGADMIN_SMTP_* ou
 * SMTP_* (HOST, PORT, USERNAME, PASSWORD, FROM, TO).
 */

'use strict';

const fs   = require('fs');
const os   = require('os');
const path = require('path');

const KEYS = ['HOST', 'PORT', 'USERNAME', 'PASSWORD', 'FROM', 'TO'];

/** Chemin du fichier : `envVar` (ex. SEASON_MAIL_SMTP_ENV) s'il est défini, sinon le fichier PlugAdmin. */
function sharedSmtpPath(env = process.env, envVar = 'SHARED_SMTP_ENV') {
  return (env[envVar] || '').trim() || path.join(os.homedir(), '.config', 'plugadmin', 'smtp.env');
}

/**
 * Lit le fichier. `required` : clés obligatoires (erreur ECONFIG sinon, message sans valeur).
 * @returns {{ HOST: string, PORT: string, USERNAME: string, PASSWORD: string, FROM: string, TO: string }}
 */
function readSmtpEnv(file, required = KEYS) {
  const values = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    values[line.slice(0, i).trim().replace(/^export\s+/, '')] = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  const get = n => values[`PLUGADMIN_SMTP_${n}`] || values[`SMTP_${n}`] || '';
  const cfg = Object.fromEntries(KEYS.map(k => [k, get(k)]));
  const missing = required.filter(k => !cfg[k]);
  if (missing.length) throw Object.assign(new Error(`configuration SMTP incomplète (${missing.join(', ')})`), { code: 'ECONFIG' });
  return cfg;
}

module.exports = { sharedSmtpPath, readSmtpEnv, KEYS };
