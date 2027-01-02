'use strict';
/**
 * deployEnv.js — séparation DEV / PROD (#140).
 *
 * `DIG_ENV` dit sur quel environnement tourne ce serveur ; `NODE_ENV=production` reste vrai sur les deux (cookies HTTPS,
 * secrets obligatoires), il ne permet donc pas de les distinguer.
 *
 *   (absent)     serveur unique actuel : AUCUN changement de comportement.
 *   production   serveur des joueurs : adresse publique https obligatoire (`PUBLIC_BASE_URL`), base `dig.sqlite`, IA simulée refusée,
 *                aucune IA réelle non plus.
 *   dev          serveur d'essai : base d'un autre nom obligatoire, aucun e-mail, notification ni appel d'IA réel possible,
 *                bandeau DEV, jamais indexé.
 *
 * Le nom de domaine n'est écrit nulle part dans le code : tout découle de `PUBLIC_BASE_URL`.
 * Appelé une fois, au tout début de server/index.js, avant le chargement des modules qui lisent l'environnement.
 */
const path = require('path');

const LEGACY_BASE = 'https://dig.lodygames.com';   // adresse écrite dans public/index.html (canonical, aperçus)
const MODES = ['production', 'dev'];

const mode  = (env = process.env) => (env.DIG_ENV || '').trim().toLowerCase();
const isDev = (env = process.env) => mode(env) === 'dev';

/** IA simulée : tests et développement local (hors production), et serveur DEV. Jamais en PROD. */
const fakeAiAllowed = (env = process.env) => env.NODE_ENV !== 'production' || isDev(env);

/** Contrôle la configuration et complète `env`. Lève une erreur claire : le serveur refuse alors de démarrer. */
function apply(env = process.env) {
  const m = mode(env);
  if (!m) return null;
  if (!MODES.includes(m)) throw new Error(`DIG_ENV=${m} inconnu (attendu : ${MODES.join(' ou ')}).`);

  let url;
  try { url = new URL((env.PUBLIC_BASE_URL || '').trim()); } catch { throw new Error(`PUBLIC_BASE_URL obligatoire avec DIG_ENV=${m} (ex. https://mon-domaine).`); }
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username) throw new Error('PUBLIC_BASE_URL doit être une adresse https sans chemin.');
  const db = path.basename(env.DB_FILE || 'dig.sqlite');

  if (m === 'production') {
    if (db !== 'dig.sqlite') throw new Error(`DIG_ENV=production refuse la base ${db} (dig.sqlite attendue).`);
    if (env.DIG_AI_FAKE === '1' || env.DIG_I18N_FAKE === '1') throw new Error('IA simulée refusée en production.');
    env.DIG_OPENAI_CONFIG = '/nonexistent/ia-reservee-a-dev';   // aucun appel d'IA depuis la PROD (propriétaire, 02/01/2027), même si une clé y traîne
  } else {
    if (db === 'dig.sqlite') throw new Error('DIG_ENV=dev refuse une base nommée dig.sqlite (nom réservé aux joueurs).');
    if ((env.MAIL_TRANSPORT || '').trim().toLowerCase() !== 'file') env.MAIL_TRANSPORT = 'off';   // « file » : messages déposés dans un dossier local
    env.SEASON_MAIL_TRANSPORT = 'off';
    env.PUSH_TRANSPORT = 'off';
    env.DIG_PUSH = '0';
    env.DIG_AI_FAKE = '1';
    env.DIG_I18N_FAKE = '1';
    delete env.CONTEST_REAL_PRIZES;
  }
  env.PUBLIC_BASE_URL = url.origin;
  env.CANONICAL_HOST ||= url.host;
  for (const k of ['SOCIAL_ORIGINS', 'X_ORIGINS', 'DISCORD_ORIGINS']) env[k] ||= url.origin;
  const old = previousOrigins(env);
  if (old.some(o => !/^https:\/\/[a-z0-9.-]+$/.test(o) || o === url.origin)) throw new Error('DIG_PREVIOUS_ORIGINS : adresses https séparées par une virgule, différentes de PUBLIC_BASE_URL.');
  return { mode: m, origin: url.origin };
}

/** Anciennes adresses du jeu : la partie d'un invité peut en être reprise (public/js/originMove.js). */
const previousOrigins = (env = process.env) => (env.DIG_PREVIOUS_ORIGINS || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);

const BANNER = '<div id="dig-dev-banner" role="note" style="position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:2147483000;pointer-events:none;'
  + 'padding:1px 10px;border-radius:8px 8px 0 0;background:#b3261e;color:#fff;font:700 11px/16px system-ui,sans-serif;letter-spacing:.08em">DEV</div>';

/** Page HTML servie : adresse publique réelle, et repère DEV sur le serveur d'essai. Inchangée sans DIG_ENV. */
function html(raw, env = process.env) {
  if (!mode(env)) return raw;
  let out = raw.split(LEGACY_BASE).join(env.PUBLIC_BASE_URL);
  const old = previousOrigins(env);
  if (old.length) out = out.replace('<head>', `<head>\n  <meta name="dig-previous-origins" content="${old.join(' ')}">\n  <script src="/js/originMove.js"></script>`);
  return isDev(env) ? out.replace(/<title>/, '<title>[DEV] ').replace('</body>', `${BANNER}\n</body>`) : out;
}

/** Serveur DEV : aucune page ni API dans un moteur de recherche. */
function noIndex(_req, res, next) {
  if (isDev()) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
}

module.exports = { mode, isDev, fakeAiAllowed, apply, html, noIndex };
