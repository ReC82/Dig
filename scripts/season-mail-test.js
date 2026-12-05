#!/usr/bin/env node
/**
 * scripts/season-mail-test.js — Aperçu et e-mail de TEST des e-mails de saison (#94).
 *
 * Travaille sur une COPIE de la base (jamais la base de production) :
 *   sqlite3 server/data/dig.sqlite ".backup /tmp/copie.sqlite"
 *   node scripts/season-mail-test.js /tmp/copie.sqlite              → aperçu texte (rien n'est envoyé)
 *   node scripts/season-mail-test.js /tmp/copie.sqlite --html out.html  → écrit aussi l'aperçu HTML
 *   node scripts/season-mail-test.js /tmp/copie.sqlite --send       → envoie l'e-mail « [TEST - pas la clôture] »
 *       au destinataire administrateur du fichier SMTP existant (SEASON_MAIL_SMTP_ENV ou
 *       ~/.config/plugadmin/smtp.env, lu sur place, aucune valeur affichée) et affiche la réponse SMTP.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const [dbArg, ...rest] = process.argv.slice(2);
if (!dbArg || !path.isAbsolute(dbArg)) {
  console.error('Usage : node scripts/season-mail-test.js /chemin/absolu/copie.sqlite [--html fichier] [--send]');
  process.exit(2);
}
const real = path.resolve(__dirname, '..', 'server', 'data', 'dig.sqlite');
if (path.resolve(dbArg) === real || path.basename(dbArg) === 'dig.sqlite') {
  console.error('Refusé : utiliser une COPIE de la base, jamais server/data/dig.sqlite.');
  process.exit(2);
}
process.env.DB_FILE = dbArg;
if (!process.env.PUBLIC_BASE_URL) process.env.PUBLIC_BASE_URL = 'https://dig.lodygames.com';   // liens du panel de production

const db = require('../server/db');
db.initDb();
const sm = require('../server/seasonMail');
sm.init();

(async () => {
  const now = new Date();
  const key = sm.enqueueTest(now, { force: true });
  const row = db.getDb().prepare('SELECT * FROM season_mail_outbox WHERE dedupe_key = ?').get(key);
  console.log(`Sujet : ${row.subject}\nComptes inclus : ${row.players_included}\n`);
  console.log(row.body_text);
  const htmlAt = rest.indexOf('--html');
  if (htmlAt >= 0 && rest[htmlAt + 1]) { fs.writeFileSync(rest[htmlAt + 1], row.body_html); console.log(`\nHTML : ${rest[htmlAt + 1]}`); }
  if (!rest.includes('--send')) { console.log('\n(aperçu seulement : rien n\'a été envoyé)'); return; }
  const t = sm.resolveTransport({ ...process.env, SEASON_MAIL_TRANSPORT: 'smtp-env' });
  if (!t.available) { console.error(`Envoi impossible : ${t.reason}`); process.exit(1); }
  sm._setTransport(t);
  await sm.flush(new Date());
  const after = db.getDb().prepare('SELECT status, attempts, smtp_response, message_id, last_error, sent_at FROM season_mail_outbox WHERE dedupe_key = ?').get(key);
  console.log(`\nDestinataire : ${t.recipient} (masqué)\nRésultat : ${JSON.stringify(after)}`);
  process.exit(after.status === 'sent' ? 0 : 1);
})().catch(err => { console.error(err.message); process.exit(1); });
