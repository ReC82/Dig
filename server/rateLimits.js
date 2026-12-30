/**
 * DIG! — Limitation de débit des routes sensibles (ticket #14).
 *
 * Compteurs en mémoire (un seul processus Node) : remis à zéro à chaque redémarrage.
 * L'IP du client est celle vue par Express (`trust proxy` loopback : nginx local, #12).
 *
 * Variables d'environnement (facultatives) :
 *   RATE_LOGIN_MAX       échecs de connexion par IP et par minute       (défaut 10)
 *   RATE_REGISTER_MAX    tentatives d'inscription par IP / 15 minutes   (défaut 10)
 *   RATE_SAVE_MAX        sauvegardes cloud par compte (ou IP) / minute  (défaut 30)
 *   RATE_MAIL_MAX        envois d'e-mails de compte par IP / 15 minutes (défaut 5, #28)
 *   RATE_TOKEN_MAX       liens e-mail refusés par IP / 15 minutes       (défaut 20, #28)
 *   RATE_SOCIAL_MAX      départs/retours de connexion Google par IP / 15 min (défaut 30, #28)
 *   RATE_RAGE_MAX        actions du mode Rage par compte / minute         (défaut 90, #166)
 *   RATE_SHOP_MAX        échanges/annulations boutique par compte / minute (défaut 10, #34)
 *   RATE_PLAY_MAX        prises de contrôle + signaux de présence par compte / minute (défaut 30, #35)
 *   RATE_VILLAGE_MAX     actions du village (terrain, parcelle, construction, déplacement, amélioration, forge) par compte / minute (défaut 30, #168)
 *   RATE_CREATURES_MAX   actions des Diglings (placer, charbon, caresse, éclosion, expédition) par compte / minute (défaut 60, #168)
 *   RATE_ICONS_MAX       actions de l'atelier d'icônes (génération, téléversement, application) par IP / 15 min (défaut 60, #40)
 *   RATE_INVITE_CHECK_MAX vérifications de lien d'invitation par IP / 15 min (défaut 30, #57)
 *   RATE_PUSH_MAX        réglages des notifications du téléphone par compte / minute (défaut 40, #209) ; RATE_PUSH_TEST_MAX : essais / 10 min (défaut 5)
 *   RATE_COMPANY_SEARCH_MAX suggestions de pseudos des Compagnies par compte / minute (défaut 30, #82)
 *   RATE_QA_RESET_MAX    remises à zéro du compte de recette / 10 min (défaut 10, #270)
 *   RATE_LIMIT           « off » désactive toutes les limites (diagnostic uniquement)
 */

'use strict';

const { rateLimit } = require('express-rate-limit');

const MINUTE = 60 * 1000;

function intFromEnv(env, name, fallback) {
  const n = parseInt(env[name], 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Réponse 429 JSON homogène, avec Retry-After (secondes). */
function tooManyRequests(req, res) {
  const reset = req.rateLimit?.resetTime;
  const wait  = reset ? Math.max(1, Math.ceil((reset.getTime() - Date.now()) / 1000)) : 60;
  res.setHeader('Retry-After', String(wait));
  res.status(429).json({ error: `Trop de tentatives. Réessayez dans ${wait} s.`, retryAfter: wait });
}

/**
 * Construit les trois limiteurs. Avec RATE_LIMIT=off, chaque limiteur est un middleware neutre.
 * @returns {{ login: Function, register: Function, save: Function, mail: Function, token: Function, chest: Function, social: Function, shop: Function, play: Function, icons: Function, feedback: Function, inviteCheck: Function, news: Function, push: Function, pushTest: Function, tutorial: Function, village: Function, creatures: Function, rage: Function, rageTest: Function, yieldTest: Function, challenges: Function, qaReset: Function }}
 */
function createRateLimiters(env = process.env) {
  if (String(env.RATE_LIMIT || '').toLowerCase() === 'off') {
    const pass = (_req, _res, next) => next();
    return { login: pass, register: pass, save: pass, mail: pass, token: pass, chest: pass, social: pass, shop: pass, play: pass, icons: pass, feedback: pass, inviteCheck: pass, news: pass, push: pass, pushTest: pass, tutorial: pass, profile: pass, pvp: pass, companies: pass, companySearch: pass, village: pass, creatures: pass, rage: pass, rageTest: pass, yieldTest: pass, challenges: pass, qaReset: pass };
  }

  const common = {
    standardHeaders: 'draft-7', // en-tête RateLimit / RateLimit-Policy
    legacyHeaders:   false,
    handler:         tooManyRequests,
  };

  return {
    // Connexion : seuls les échecs (réponses ≥ 400) comptent — un joueur qui se connecte
    // normalement n'est jamais bloqué, une attaque par force brute l'est vite.
    login: rateLimit({
      ...common,
      windowMs:               MINUTE,
      limit:                  intFromEnv(env, 'RATE_LOGIN_MAX', 10),
      skipSuccessfulRequests: true,
    }),

    // Inscription : toutes les tentatives comptent (création de comptes en masse).
    register: rateLimit({
      ...common,
      windowMs: 15 * MINUTE,
      limit:    intFromEnv(env, 'RATE_REGISTER_MAX', 10),
    }),

    // Sauvegarde cloud : le client envoie au plus 1 sauvegarde / 12 s (+ sortie d'onglet).
    // Compté par compte connecté (plusieurs joueurs derrière une même IP ne se gênent pas),
    // à défaut par IP.
    save: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_SAVE_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Coffres de la boutique (#25) : ≤ 30 ouvertures / min / compte (un joueur ouvre un coffre
    // à la fois, avec une animation) ; à défaut de session, par IP.
    chest: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_CHEST_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Boutique de cadeaux (#34) : échanges et annulations, ≤ 10 / min / compte (un échange se
    // confirme à la main) ; à défaut de session, par IP.
    shop: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_SHOP_MAX', 10),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Session de jeu unique (#35) : une prise de contrôle au chargement + un signal de présence
    // toutes les 15 s (onglet visible) ; ≤ 30 / min / compte laisse une large marge.
    play: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_PLAY_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // E-mails de compte (vérification, mot de passe oublié) : chaque demande compte, pour
    // qu'une IP ne puisse pas faire envoyer des messages en masse (#28).
    mail: rateLimit({
      ...common,
      windowMs: 15 * MINUTE,
      limit:    intFromEnv(env, 'RATE_MAIL_MAX', 5),
    }),

    // Liens reçus par e-mail (vérification, réinitialisation) : seuls les refus comptent,
    // ce qui rend inutile l'essai de jetons au hasard (#28).
    token: rateLimit({
      ...common,
      windowMs:               15 * MINUTE,
      limit:                  intFromEnv(env, 'RATE_TOKEN_MAX', 20),
      skipSuccessfulRequests: true,
    }),

    // Connexion Google (#28) : départs et retours d'Auth0, toutes les requêtes comptent.
    social: rateLimit({
      ...common,
      windowMs: 15 * MINUTE,
      limit:    intFromEnv(env, 'RATE_SOCIAL_MAX', 30),
    }),

    // Mode Rage (#166) : 10 maintiens au plus en 30 s, chacun ≤ 2 appels (début, puis fin ou annulation) ; compteur propre pour ne
    // pas être bloqué par le profil ou la boutique.
    rage: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_RAGE_MAX', 90),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Essai gratuit des potions (#166) : à part, pour qu'un essai n'entame jamais le quota de la vraie Rage.
    rageTest: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_RAGE_TEST_MAX', 120),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Essai du Rendement de la Forge (#204) : une requête par bloc de la mini-mine, sans entamer le quota du vrai village.
    yieldTest: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_YIELD_TEST_MAX', 120),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Remise à zéro du compte de recette (#270) : mot de passe vérifié, donc essais limités même en cas d'échec.
    qaReset: rateLimit({
      ...common,
      windowMs:     10 * MINUTE,
      limit:        intFromEnv(env, 'RATE_QA_RESET_MAX', 10),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Épreuves (#159) : une grille en cours s'enregistre au fil des coups, sans entamer un autre quota.
    challenges: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_CHALLENGES_MAX', 120),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Village (#136, #168) : compteur propre, séparé de la boutique. Avant le 25/12/2026, le village et les
    // Diglings partageaient `shop` (10 / min / compte) : 6 « +1 charbon » et 3 caresses suffisaient à refuser la
    // construction suivante (« Trop de tentatives »). Chaque action reste idempotente (clé de requête) et
    // transactionnelle : ce plafond ne freine que les rafales anormales.
    village: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_VILLAGE_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Diglings (#157, #168) : placer un œuf, charbon (+1 par toucher), caresse, éclosion, expédition — gestes
    // ordinaires d'une visite à l'incubateur, comptés à part du village et de la boutique.
    creatures: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_CREATURES_MAX', 60),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Atelier d'icônes du panel (#40) : actions qui modifient ou dépensent (en plus de la clé
    // admin, d'une génération à la fois et du plafond de dépense s'il est réactivé ; plus de quota
    // journalier pour les images manuelles depuis #110).
    icons: rateLimit({
      ...common,
      windowMs: 15 * MINUTE,
      limit:    intFromEnv(env, 'RATE_ICONS_MAX', 60),
    }),

    // Vérification d'un lien d'invitation (#57) : ≤ 30 / 15 min / IP (aucune énumération des codes).
    inviteCheck: rateLimit({
      ...common,
      windowMs: 15 * MINUTE,
      limit:    intFromEnv(env, 'RATE_INVITE_CHECK_MAX', 30),
    }),

    // Centre d'actualités (#50) : lecture à l'ouverture du jeu et du panneau, lu / préférences ;
    // ≤ 30 / min / compte (à défaut, par IP).
    news: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_NEWS_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Notifications du téléphone (#209) : réglages et abonnement ; essai vers son propre appareil bien plus rare.
    push: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_PUSH_MAX', 40),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),
    pushTest: rateLimit({
      ...common,
      windowMs:     10 * MINUTE,
      limit:        intFromEnv(env, 'RATE_PUSH_TEST_MAX', 5),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Fiche publique d'un joueur (#107) : ouverte au toucher dans le classement ; ≤ 60 / min / compte
    // (à défaut, par IP) — consultation normale largement couverte, aspiration en masse freinée.
    profile: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_PROFILE_MAX', 60),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Duels PvP (#126) : état relu toutes les 2 s fenêtre ouverte (5 s en attente d'un adversaire), actions
    // ponctuelles ; ≤ 90 / min / compte (à défaut, par IP). Aucun appel par tap : le comptage est local.
    pvp: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_PVP_MAX', 90),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Compagnies (#82) : état relu à l'ouverture et toutes les 60 s fenêtre ouverte, actions ponctuelles ;
    // ≤ 60 / min / compte (à défaut, par IP).
    companies: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_COMPANIES_MAX', 60),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Suggestions de pseudos de l'invitation (#82) : une requête par pause de saisie ; compteur propre pour qu'une saisie
    // hésitante ne bloque jamais l'invitation elle-même, et assez bas pour freiner une énumération.
    companySearch: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_COMPANY_SEARCH_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Tutoriel de première partie (#79) : état lu à la connexion, écrit à chaque étape ;
    // ≤ 30 / min / compte (à défaut, par IP).
    tutorial: rateLimit({
      ...common,
      windowMs:     MINUTE,
      limit:        intFromEnv(env, 'RATE_TUTORIAL_MAX', 30),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),

    // Signalements de bugs de la bêta (#57) : ≤ 5 / 15 min / compte (à défaut, par IP).
    feedback: rateLimit({
      ...common,
      windowMs:     15 * MINUTE,
      limit:        intFromEnv(env, 'RATE_FEEDBACK_MAX', 5),
      keyGenerator: (req) => (req.session?.userId ? `u:${req.session.userId}` : `ip:${req.ip}`),
    }),
  };
}

/** Limites des e-mails de compte, pour le journal de démarrage (#43). */
function describeMailLimits(env = process.env) {
  if (String(env.RATE_LIMIT || '').toLowerCase() === 'off') return 'DÉSACTIVÉES (RATE_LIMIT=off)';
  return `${intFromEnv(env, 'RATE_MAIL_MAX', 5)} envois/IP/15 min, ${intFromEnv(env, 'RATE_TOKEN_MAX', 20)} liens refusés/IP/15 min`;
}

module.exports = { createRateLimiters, tooManyRequests, describeMailLimits };
