#!/usr/bin/env node
/**
 * DIG! — Essai RÉEL des e-mails de compte par le SMTP transactionnel partagé (#43).
 *
 * Envoie UN e-mail « test » (gabarit des e-mails joueurs, expéditeur « DIG! ») à l'adresse
 * administrateur du fichier SMTP partagé (destinataire déjà autorisé des e-mails de saison #94),
 * puis affiche la réponse SMTP et le destinataire masqué. Aucun secret affiché, aucune base lue.
 *
 *   node scripts/account-mail-test.js [--lang fr|en|nl|es]
 *
 * Une réponse « 250 » prouve que le serveur d'envoi a ACCEPTÉ le message, pas qu'il est arrivé :
 * la réception (et le dossier indésirables) se vérifie dans la boîte du propriétaire.
 */

'use strict';

const { createMailer } = require('../server/mailer');
const { sharedSmtpPath, readSmtpEnv } = require('../server/sharedSmtp');
const { maskAddress } = require('../server/seasonMail');

async function main() {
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
