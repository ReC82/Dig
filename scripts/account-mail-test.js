#!/usr/bin/env node
/**
 * DIG! — Essai RÉEL des e-mails de compte par le SMTP transactionnel partagé (#43).
 *
 * Envoie UN e-mail « test » (gabarit des e-mails joueurs, expéditeur « DIG! ») à l'adresse
 * administrateur du fichier SMTP partagé (destinataire déjà autorisé des e-mails de saison #94),
 * puis affiche la réponse SMTP et le destinataire masqué. Aucun secret affiché, aucune base lue.
 *
 *   node scripts/account-mail-test.js --send [--lang fr|en|nl|es]
 *
 * `--send` est OBLIGATOIRE (#190) : sans lui, rien n'est envoyé (code 2). Le nom du fichier correspond au
 * motif par défaut de `node --test` (`*-test.js`) : le 25/12/2026, un lancement de la suite sans fichier
 * l'a exécuté et a envoyé un vrai e-mail de test. Sous un exécuteur de tests, l'envoi est de plus refusé
 * (server/testMailGuard.js). Commande manuelle uniquement, sur décision explicite.
 *
 * Une réponse « 250 » prouve que le serveur d'envoi a ACCEPTÉ le message, pas qu'il est arrivé :
 * la réception (et le dossier indésirables) se vérifie dans la boîte du propriétaire.
 */

'use strict';

const { createMailer } = require('../server/mailer');
const { sharedSmtpPath, readSmtpEnv } = require('../server/sharedSmtp');
const { maskAddress } = require('../server/seasonMail');

async function main() {
  if (!process.argv.includes('--send')) {
    console.error('Rien envoyé : ajoute --send pour un essai RÉEL (commande manuelle uniquement, #190).');
    console.error('Usage : node scripts/account-mail-test.js --send [--lang fr|en|nl|es]');
    process.exit(2);
  }
  const { underTest } = require('../server/testMailGuard');
  if (underTest()) { console.error('Refusé : essai réel interdit depuis un exécuteur de tests (#190).'); process.exit(2); }
  const i = process.argv.indexOf('--lang');
  const lang = i > 0 ? process.argv[i + 1] : 'fr';
  const mailer = createMailer({ ...process.env, MAIL_TRANSPORT: 'shared', MAIL_DAILY_MAX: '5' });
  if (!mailer.enabled) { console.error('SMTP partagé indisponible (voir le message [mail] ci-dessus).'); process.exit(2); }
  console.log(`Transport : ${mailer.summary}`);
  const v = await mailer.verify();
  console.log(`Connexion + authentification : ${v.ok ? 'OK' : `refusée (${v.error})`}`);
  if (!v.ok) process.exit(1);
  const to = readSmtpEnv(sharedSmtpPath(process.env), ['TO']).TO;
  const when = new Date().toLocaleString('fr-BE', { timeZone: 'Europe/Brussels' });
  const info = await mailer.send(mailer.compose('test', { to, username: 'DIG!', lang, arg: `${when}, heure de Bruxelles` }));
  console.log(`Envoyé à ${maskAddress(to)} — réponse SMTP : ${info?.response || '?'}`);
}

main().catch(err => {
  const { smtpErrorSummary } = require('../server/mailer');
  console.error(`Échec de l'envoi : ${smtpErrorSummary(err)}`);
  process.exit(1);
});
