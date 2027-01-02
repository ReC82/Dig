/**
 * DIG! — Envoi des e-mails de compte : vérification d'adresse, mot de passe oublié (ticket #28).
 *
 * Variables d'environnement :
 *   MAIL_TRANSPORT   « smtp » (défaut si SMTP_HOST est défini), « shared », « file » (tests, hors
 *                    production) ou « off » : fonctions e-mail désactivées, le jeu fonctionne comme avant.
 *                    Sans MAIL_TRANSPORT ni SMTP_HOST : « shared » en production sur la base réelle si
 *                    le fichier SMTP transactionnel du serveur est complet, « off » sinon (#43, 07/12).
 *   ACCOUNT_MAIL_SHARED_SMTP  « 0 » : n'utilise jamais le fichier SMTP partagé (arrêt d'urgence)
 *   SHARED_SMTP_ENV  chemin du fichier SMTP partagé (défaut ~/.config/plugadmin/smtp.env, #94)
 *   MAIL_FROM_NAME   nom affiché de l'expéditeur en mode « shared » (défaut « DIG! »)
 *   MAIL_DAILY_MAX   e-mails de compte au plus par 24 h glissantes, tous joueurs (défaut 150) :
 *                    protège la boîte d'envoi partagée contre un abus qui contournerait la limite par IP
 *   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (« true » pour TLS direct, implicite sur le port 465),
 *   SMTP_USER, SMTP_PASS                        serveur d'envoi (jamais journalisés)
 *   MAIL_FROM        expéditeur, ex. « DIG! <dig@lodygames.com> » (obligatoire en smtp)
 *   MAIL_REPLY_TO    adresse de réponse (facultative) : les e-mails invitent à répondre en cas d'abus
 *   MAIL_OUTBOX_DIR  dossier des messages en mode « file » (un fichier JSON par message)
 *   PUBLIC_BASE_URL  adresse publique du jeu pour les liens (défaut https://dig.lodygames.com en
 *                    production) : jamais déduite de l'en-tête Host, qui est falsifiable.
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const { sharedSmtpPath, readSmtpEnv } = require('./sharedSmtp');
const { assertRealMailAllowed } = require('./testMailGuard');

/** Textes des e-mails (texte brut : rien à échapper, aucun contenu distant). */
const TEMPLATES = {
  fr: {
    test: {
      subject: 'DIG! — E-mail de test',
      text: (u, when) => `Bonjour ${u},\n\nCet e-mail de test confirme que DIG! peut envoyer des messages (${when}).\nVérifie qu'il n'est pas arrivé dans les indésirables.\n\n— DIG!`,
    },
    verify: {
      subject: 'DIG! — Confirme ton adresse e-mail',
      text: (u, link) => `Bonjour ${u},\n\nConfirme ton adresse e-mail pour sécuriser ton compte DIG! :\n${link}\n\nCe lien est valable 48 heures. Si tu n'as rien demandé, ignore ce message.\n\n— DIG!`,
    },
    reset: {
      subject: 'DIG! — Réinitialisation du mot de passe',
      text: (u, link) => `Bonjour ${u},\n\nUne réinitialisation du mot de passe de ton compte DIG! a été demandée.\nChoisis un nouveau mot de passe ici :\n${link}\n\nCe lien est valable 1 heure et ne sert qu'une fois. Si tu n'as rien demandé, ignore ce message : ton mot de passe actuel reste valable.\n\n— DIG!`,
    },
    emailChanged: {
      subject: 'DIG! — Adresse e-mail modifiée',
      text: (u, newEmail) => `Bonjour ${u},\n\nL'adresse e-mail de ton compte DIG! vient d'être remplacée par ${newEmail}.\nSi ce n'est pas toi, réponds à ce message ou contacte le support.\n\n— DIG!`,
    },
    socialLinked: {
      subject: 'DIG! — Compte Google lié',
      text: (u, email) => `Bonjour ${u},\n\nLe compte Google ${email} vient d'être lié à ton compte DIG! : tu peux maintenant te connecter avec Google.\nSi ce n'est pas toi, change ton mot de passe et réponds à ce message.\n\n— DIG!`,
    },
    socialUnlinked: {
      subject: 'DIG! — Compte Google retiré',
      text: (u, email) => `Bonjour ${u},\n\nLe compte Google ${email} n'est plus lié à ton compte DIG!. Ton mot de passe reste valable.\nSi ce n'est pas toi, change ton mot de passe et réponds à ce message.\n\n— DIG!`,
    },
  },
  en: {
    test: {
      subject: 'DIG! — Test email',
      text: (u, when) => `Hi ${u},\n\nThis test email confirms that DIG! can send messages (${when}).\nCheck that it did not land in your spam folder.\n\n— DIG!`,
    },
    verify: {
      subject: 'DIG! — Confirm your email address',
      text: (u, link) => `Hi ${u},\n\nConfirm your email address to secure your DIG! account:\n${link}\n\nThis link is valid for 48 hours. If you did not ask for it, ignore this message.\n\n— DIG!`,
    },
    reset: {
      subject: 'DIG! — Password reset',
      text: (u, link) => `Hi ${u},\n\nA password reset was requested for your DIG! account.\nChoose a new password here:\n${link}\n\nThis link is valid for 1 hour and works only once. If you did not ask for it, ignore this message: your current password still works.\n\n— DIG!`,
    },
    emailChanged: {
      subject: 'DIG! — Email address changed',
      text: (u, newEmail) => `Hi ${u},\n\nThe email address of your DIG! account was just changed to ${newEmail}.\nIf this was not you, reply to this message or contact support.\n\n— DIG!`,
    },
    socialLinked: {
      subject: 'DIG! — Google account linked',
      text: (u, email) => `Hi ${u},\n\nThe Google account ${email} was just linked to your DIG! account: you can now sign in with Google.\nIf this was not you, change your password and reply to this message.\n\n— DIG!`,
    },
    socialUnlinked: {
      subject: 'DIG! — Google account removed',
      text: (u, email) => `Hi ${u},\n\nThe Google account ${email} is no longer linked to your DIG! account. Your password still works.\nIf this was not you, change your password and reply to this message.\n\n— DIG!`,
    },
  },
  nl: {
    test: {
      subject: 'DIG! — Test-e-mail',
      text: (u, when) => `Hallo ${u},\n\nDeze test-e-mail bevestigt dat DIG! berichten kan versturen (${when}).\nControleer of hij niet in je spammap is beland.\n\n— DIG!`,
    },
    verify: {
      subject: 'DIG! — Bevestig je e-mailadres',
      text: (u, link) => `Hallo ${u},\n\nBevestig je e-mailadres om je DIG!-account te beveiligen:\n${link}\n\nDeze link is 48 uur geldig. Heb je niets aangevraagd? Negeer dan dit bericht.\n\n— DIG!`,
    },
    reset: {
      subject: 'DIG! — Wachtwoord opnieuw instellen',
      text: (u, link) => `Hallo ${u},\n\nEr is gevraagd om het wachtwoord van je DIG!-account opnieuw in te stellen.\nKies hier een nieuw wachtwoord:\n${link}\n\nDeze link is 1 uur geldig en werkt maar één keer. Heb je niets aangevraagd? Negeer dan dit bericht: je huidige wachtwoord blijft geldig.\n\n— DIG!`,
    },
    emailChanged: {
      subject: 'DIG! — E-mailadres gewijzigd',
      text: (u, newEmail) => `Hallo ${u},\n\nHet e-mailadres van je DIG!-account is zojuist gewijzigd in ${newEmail}.\nWas jij dit niet? Antwoord op dit bericht of neem contact op met de support.\n\n— DIG!`,
    },
    socialLinked: {
      subject: 'DIG! — Google-account gekoppeld',
      text: (u, email) => `Hallo ${u},\n\nHet Google-account ${email} is zojuist aan je DIG!-account gekoppeld: je kunt nu inloggen met Google.\nWas jij dit niet? Wijzig je wachtwoord en antwoord op dit bericht.\n\n— DIG!`,
    },
    socialUnlinked: {
      subject: 'DIG! — Google-account ontkoppeld',
      text: (u, email) => `Hallo ${u},\n\nHet Google-account ${email} is niet langer gekoppeld aan je DIG!-account. Je wachtwoord blijft geldig.\nWas jij dit niet? Wijzig je wachtwoord en antwoord op dit bericht.\n\n— DIG!`,
    },
  },
  es: {
    test: {
      subject: 'DIG! — Correo de prueba',
      text: (u, when) => `Hola ${u}:\n\nEste correo de prueba confirma que DIG! puede enviar mensajes (${when}).\nComprueba que no haya llegado a la carpeta de spam.\n\n— DIG!`,
    },
    verify: {
      subject: 'DIG! — Confirma tu correo electrónico',
      text: (u, link) => `Hola ${u}:\n\nConfirma tu correo electrónico para proteger tu cuenta DIG!:\n${link}\n\nEste enlace es válido durante 48 horas. Si no has pedido nada, ignora este mensaje.\n\n— DIG!`,
    },
    reset: {
      subject: 'DIG! — Restablecer la contraseña',
      text: (u, link) => `Hola ${u}:\n\nSe ha solicitado restablecer la contraseña de tu cuenta DIG!.\nElige una nueva contraseña aquí:\n${link}\n\nEste enlace es válido durante 1 hora y solo funciona una vez. Si no has pedido nada, ignora este mensaje: tu contraseña actual sigue siendo válida.\n\n— DIG!`,
    },
    emailChanged: {
      subject: 'DIG! — Correo electrónico cambiado',
      text: (u, newEmail) => `Hola ${u}:\n\nEl correo electrónico de tu cuenta DIG! acaba de cambiarse a ${newEmail}.\nSi no has sido tú, responde a este mensaje o contacta con el soporte.\n\n— DIG!`,
    },
    socialLinked: {
      subject: 'DIG! — Cuenta de Google vinculada',
      text: (u, email) => `Hola ${u}:\n\nLa cuenta de Google ${email} acaba de vincularse a tu cuenta DIG!: ahora puedes iniciar sesión con Google.\nSi no has sido tú, cambia tu contraseña y responde a este mensaje.\n\n— DIG!`,
    },
    socialUnlinked: {
      subject: 'DIG! — Cuenta de Google quitada',
      text: (u, email) => `Hola ${u}:\n\nLa cuenta de Google ${email} ya no está vinculada a tu cuenta DIG!. Tu contraseña sigue siendo válida.\nSi no has sido tú, cambia tu contraseña y responde a este mensaje.\n\n— DIG!`,
    },
  },
};

function pickLang(lang) {
  return Object.prototype.hasOwnProperty.call(TEMPLATES, lang) ? lang : 'fr';
}

/** Adresse publique du jeu (sans barre finale) pour construire les liens des e-mails. */
function resolvePublicBaseUrl(env = process.env) {
  const raw = (env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (raw) return raw;
  return env.NODE_ENV === 'production'
    ? 'https://dig.lodygames.com'
    : `http://127.0.0.1:${env.PORT || 3000}`;
}

/**
 * Construit le service d'envoi. `enabled` = false : aucune fonction e-mail n'est proposée
 * (le jeu et les comptes fonctionnent exactement comme avant #28).
 * `summary` décrit la configuration sans aucun secret (journal) ; `verify()` teste la connexion SMTP.
 * @returns {{ enabled: boolean, mode: string, baseUrl: string, send: Function, compose: Function, verify: Function, summary: string }}
 */
function createMailer(env = process.env) {
  const smtpHost = (env.SMTP_HOST || '').trim();
  const mode     = (env.MAIL_TRANSPORT || (smtpHost ? 'smtp' : autoMode(env))).trim().toLowerCase();
  const from     = (env.MAIL_FROM || '').trim();
  const baseUrl  = resolvePublicBaseUrl(env);
  const disabled = (reason) => {
    if (reason) console.warn(`[mail] e-mails de compte désactivés : ${reason}`);
    return {
      enabled: false, mode: 'off', baseUrl, compose, summary: 'désactivé',
      send: async () => { throw new Error('mail désactivé'); },
      verify: async () => ({ ok: false, error: 'désactivé' }),
    };
  };

  let deliver;
  let verify  = async () => ({ ok: true });
  let summary = mode;
  if (mode === 'file') {
    // Boîte d'envoi locale : tests automatisés uniquement.
    if (env.NODE_ENV === 'production' && env.DIG_ENV !== 'dev') return disabled('MAIL_TRANSPORT=file refusé en production');
    const dir = (env.MAIL_OUTBOX_DIR || '').trim();
    if (!dir) return disabled('MAIL_OUTBOX_DIR manquant');
    fs.mkdirSync(dir, { recursive: true });
    let n = 0;
    deliver = async (msg) => {
      const name = `${Date.now()}-${process.pid}-${++n}.json`;
      // Écriture atomique : fichier temporaire caché puis renommage, pour qu'un
      // lecteur ne voie jamais un message à moitié écrit.
      const tmp = path.join(dir, `.${name}.tmp`);
      fs.writeFileSync(tmp, JSON.stringify({ ...msg, from: from || 'dig@localhost' }));
      fs.renameSync(tmp, path.join(dir, name));
    };
  } else if (mode === 'smtp') {
    if (!smtpHost) return disabled('SMTP_HOST manquant');
    if (!from)     return disabled('MAIL_FROM manquant');
    if (!senderDomain(from)) return disabled('MAIL_FROM sans adresse valide');
    const nodemailer = require('nodemailer');
    const port = parseInt(env.SMTP_PORT, 10) || 587;
    const transport = nodemailer.createTransport({
      host:   smtpHost,
      port,
      secure: String(env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465,
      auth:   env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS || '' } : undefined,
      // Aucun contenu lu depuis un fichier ou une URL : les messages sont du texte construit ici.
      disableFileAccess: true,
      disableUrlAccess:  true,
      connectionTimeout: 10_000,
      greetingTimeout:   10_000,
      socketTimeout:     20_000,
    });
    const replyTo = (env.MAIL_REPLY_TO || '').trim() || undefined;
    // #190 : jamais de connexion à un vrai SMTP depuis un test (garde-fou vérifié à chaque appel).
    deliver = async (msg) => { assertRealMailAllowed(smtpHost, env); return transport.sendMail({ from, replyTo, ...msg }); };
    // Connexion et authentification sans envoi (ticket #43) : erreur réduite à son code.
    verify = async () => {
      try { assertRealMailAllowed(smtpHost, env); } catch (err) { return { ok: false, error: smtpErrorSummary(err) }; }
      return transport.verify().then(() => ({ ok: true }), err => ({ ok: false, error: smtpErrorSummary(err) }));
    };
    summary = `SMTP ${smtpHost}:${port} (${port === 465 || String(env.SMTP_SECURE || '').toLowerCase() === 'true' ? 'TLS direct' : 'STARTTLS si proposé'}), `
      + `expéditeur @${senderDomain(from) || '?'}${env.SMTP_USER ? ', authentifié' : ', sans authentification'}`;
  } else if (mode === 'shared') {
    // Fichier SMTP transactionnel déjà utilisé sur ce serveur (#94) : relu à chaque envoi, jamais
    // copié ni journalisé. Seul le domaine de l'expéditeur apparaît dans le résumé.
    if (String(env.ACCOUNT_MAIL_SHARED_SMTP || '').trim() === '0') return disabled('SMTP partagé coupé (ACCOUNT_MAIL_SHARED_SMTP=0)');
    const file = sharedSmtpPath(env);
    let cfg;
    try { cfg = readSmtpEnv(file, SHARED_REQUIRED); }
    catch (err) {
      return disabled(err.code === 'ENOENT' ? 'fichier SMTP partagé absent'
        : err.code === 'EACCES' ? 'fichier SMTP partagé illisible'
        : err.code === 'ECONFIG' ? err.message : 'fichier SMTP partagé illisible');
    }
    const fromAddr = bareAddress(cfg.FROM);
    if (!fromAddr) return disabled('expéditeur du SMTP partagé sans adresse valide');
    const fromName = (env.MAIL_FROM_NAME || 'DIG!').replace(/["<>\r\n]/g, '').trim() || 'DIG!';
    const replyTo  = (env.MAIL_REPLY_TO || '').trim() || undefined;
    const nodemailer = require('nodemailer');
    const open = () => {
      const c = readSmtpEnv(file, SHARED_REQUIRED);
      assertRealMailAllowed(c.HOST, env);   // #190 : jamais le SMTP partagé réel depuis un test
      const port = parseInt(c.PORT, 10) || 465;
      return {
        from: { name: fromName, address: bareAddress(c.FROM) || fromAddr },
        transport: nodemailer.createTransport({
          host: c.HOST, port, secure: port === 465,   // 465 = SMTPS (fichier actuel), sinon STARTTLS si proposé
          auth: { user: c.USERNAME, pass: c.PASSWORD },
          disableFileAccess: true, disableUrlAccess: true,
          connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
        }),
      };
    };
    deliver = async (msg) => {
      const { from: f, transport } = open();
      try {
        const info = await transport.sendMail({ from: f, replyTo, ...msg });
        if (!info.accepted?.length) throw Object.assign(new Error('destinataire refusé'), { code: 'EREFUSED' });
        return { response: String(info.response || '').replace(/[^\x20-\x7e]/g, '').slice(0, 120), messageId: info.messageId ?? null };
      } finally { transport.close(); }
    };
    verify = async () => {
      let t;
      try { t = open().transport; await t.verify(); return { ok: true }; }
      catch (err) { return { ok: false, error: smtpErrorSummary(err) }; }
      finally { t?.close(); }
    };
    const port = parseInt(cfg.PORT, 10) || 465;
    summary = `SMTP partagé du serveur ${cfg.HOST}:${port}, expéditeur « ${fromName} » @${senderDomain(fromAddr) || '?'}`;
  } else {
    return disabled(mode === 'off' ? null : `MAIL_TRANSPORT=${mode} inconnu`);
  }

  return { enabled: true, mode, baseUrl, compose, send: withDailyCap(deliver, env), verify, summary };
}

/** Clés du fichier partagé nécessaires aux e-mails de compte (TO = destinataire admin, inutile ici). */
const SHARED_REQUIRED = ['HOST', 'USERNAME', 'PASSWORD', 'FROM'];

/**
 * Mode par défaut sans MAIL_TRANSPORT ni SMTP_HOST : le SMTP partagé du serveur, seulement en
 * production sur la base réelle (un serveur de test ou une copie de la base n'envoie jamais).
 */
function autoMode(env) {
  const realDb = (env.DB_FILE || 'dig.sqlite') === 'dig.sqlite';
  if (env.NODE_ENV !== 'production' || !realDb) return 'off';
  if (String(env.ACCOUNT_MAIL_SHARED_SMTP || '').trim() === '0') return 'off';
  return 'shared';
}

/** Adresse nue d'un expéditeur (« Nom <a@b.be> » ou « a@b.be ») ou null. */
function bareAddress(from) {
  const m = /<?([^<>\s@"]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>?\s*$/.exec(String(from || '').trim());
  return m ? m[1] : null;
}

/**
 * Plafond global d'envois sur 24 h glissantes (#43) : au-delà, l'envoi échoue (EQUOTA) sans
 * contacter le serveur SMTP. Compteur en mémoire, remis à zéro au redémarrage (volume bêta).
 */
function withDailyCap(deliver, env, now = () => Date.now()) {
  const max = Math.max(0, parseInt(env.MAIL_DAILY_MAX, 10) || 150);
  const sent = [];
  let warned = 0;
  return async (msg) => {
    const t = now();
    while (sent.length && sent[0] <= t - 24 * 3600 * 1000) sent.shift();
    if (sent.length >= max) {
      if (t - warned > 3600 * 1000) { warned = t; console.error(`[mail] plafond de ${max} e-mails de compte / 24 h atteint : envois suspendus`); }
      throw Object.assign(new Error('plafond journalier d\'e-mails atteint'), { code: 'EQUOTA' });
    }
    sent.push(t);
    return deliver(msg);
  };
}

/** Domaine de l'adresse d'expédition (« DIG! <dig@exemple.be> » → « exemple.be »). */
function senderDomain(from) {
  const m = /@([A-Za-z0-9.-]+\.[A-Za-z]{2,})>?\s*$/.exec(String(from || '').trim());
  return m ? m[1].toLowerCase() : null;
}

/**
 * Résumé d'une erreur SMTP pour le journal : code et réponse numérique seulement. Le texte du
 * serveur distant peut citer l'identifiant ; le mot de passe n'y figure jamais, mais on s'en tient
 * aux codes, suffisants pour diagnostiquer (EAUTH = identifiants refusés, ECONNECTION…).
 */
function smtpErrorSummary(err) {
  const parts = [];
  if (err && err.code) parts.push(String(err.code).replace(/[^A-Z0-9_]/gi, ''));
  if (err && err.responseCode) parts.push(String(err.responseCode).replace(/\D/g, ''));
  return parts.length ? parts.join(' ') : 'erreur inconnue';
}

/**
 * Prépare un message { to, subject, text }.
 * @param {'verify'|'reset'|'emailChanged'|'socialLinked'|'socialUnlinked'|'test'} kind
 * @param {{ to: string, username: string, lang?: string, arg: string }} p  arg = lien, nouvelle adresse ou adresse Google
 */
function compose(kind, { to, username, lang, arg }) {
  const tpl = TEMPLATES[pickLang(lang)][kind];
  return { to, subject: tpl.subject, text: tpl.text(username, arg) };
}

module.exports = { createMailer, resolvePublicBaseUrl, compose, pickLang, senderDomain, smtpErrorSummary, autoMode, bareAddress, withDailyCap };
