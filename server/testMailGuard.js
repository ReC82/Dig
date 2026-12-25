/**
 * DIG! — Garde-fou « aucun e-mail réel pendant les tests » (#190, retour du propriétaire du 25/12/2026).
 *
 * Incident du 25/12/2026 17:39:24 UTC : un lancement de la suite (`run-tests.js` avec des options
 * `--test-reporter=…` mais sans fichier) a laissé `node --test` appliquer son motif par défaut
 * `**\/*-test.js`, qui a exécuté `scripts/account-mail-test.js` avec le vrai HOME : un « DIG! — E-mail
 * de test » réel est parti vers l'adresse administrateur du SMTP partagé.
 *
 * Règle : dans un processus de test (exécuteur `node --test` → NODE_TEST_CONTEXT, ou lanceur
 * scripts/run-tests.js → DIG_TEST_RUN_DIR, hérités par les serveurs de test), toute connexion SMTP
 * vers un hôte qui n'est pas local (127.0.0.0/8, ::1, localhost) est refusée AVANT d'ouvrir la
 * connexion : ni envoi, ni authentification avec des identifiants réels. Les faux serveurs SMTP
 * locaux des tests restent utilisables. Hors test (production, commande manuelle explicite) : aucun effet.
 */

'use strict';

/** Vrai si le processus courant tourne sous un exécuteur de tests Dig ou `node --test`. */
function underTest(env = process.env) {
  return Boolean(env.NODE_TEST_CONTEXT || env.DIG_TEST_RUN_DIR);
}

/** Hôte local (faux serveur SMTP d'un test) ? */
function isLoopbackHost(host) {
  const h = String(host || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '::1' || /^127(\.\d{1,3}){3}$/.test(h);
}

/**
 * Lève ETESTGUARD si une connexion SMTP vers `host` est tentée depuis un test.
 * @param {string} host  hôte SMTP visé
 * @param {object} [env] environnement (défaut : process.env)
 */
function assertRealMailAllowed(host, env = process.env) {
  if (underTest(env) && !isLoopbackHost(host)) {
    throw Object.assign(new Error('envoi SMTP réel refusé pendant les tests (hôte non local)'), { code: 'ETESTGUARD' });
  }
}

module.exports = { underTest, isLoopbackHost, assertRealMailAllowed };
