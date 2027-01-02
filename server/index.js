/**
 * server/index.js
 * Point d'entrée Express du jeu DIG!
 *
 * Démarrage : npm start
 *             npm run dev  (rechargement automatique via nodemon)
 *
 * Routes statiques :
 *   GET  /*                          → public/  (le jeu HTML/CSS/JS)
 *
 * Routes API :
 *   GET  /health                     → statut du serveur
 *   (L'ancienne API anonyme /api/players/:token/* est supprimée — 404, ticket #14.)
 *
 * Routes API — Comptes utilisateurs (session) :
 *   POST /api/register               → crée un compte (username + password)
 *   POST /api/login                  → ouvre une session
 *   GET  /api/me                     → retourne l'utilisateur connecté (ou null)
 *   POST /api/logout                 → détruit la session
 *   E-mail vérifié, mot de passe oublié / changé, changement d'adresse : server/accountRoutes.js (#28)
 */

require('dotenv').config();

// Séparation DEV / PROD (#140) : avant tout module qui lit l'environnement. Sans DIG_ENV, rien ne change.
const deployEnv = require('./deployEnv');
try { deployEnv.apply(); } catch (err) { console.error(`[env] ${err.message}`); process.exit(1); }

const express   = require('express');
const session   = require('express-session');
const FileStore = require('session-file-store')(session);
const bcrypt    = require('./passwords');   // hors du fil du jeu (#140)
const path      = require('path');
const fs        = require('fs');

const { APP_VERSION } = require('./version');

const {
  initDb,
  getDb,
  logUserEvent,
  runTransaction, oneCommit,
  createUser,
  getUserByUsername,
  getUserById,
  getUserByEmail,
  getUserAuth,
  getUserSave,
  upsertUserSave,
  searchUsers,
  suggestUsers,
  getAllSeasons,
  createSeason,
  updateSeason,
  getSeasonById,
  getAllLeagues,
  createLeague,
  updateLeague,
  deleteLeague,
  getAdminConfig,
  setAdminConfig,
  getSeasonLeaderboard,
  getActiveSeason,
  countSeasonActivePlayers,
  getAllLeaguesWithStats,
  getAntiCheatLogs,
  countAntiCheatLogs,
  getAntiCheatCoverage,
  correctSeasonRanking,
  insertAntiCheatLog,
} = require('./db');
const Wallet = require('./wallet');   // portefeuille au centime (#113)

const {
  checkAndRotateSeason,
  closeActiveSeason,
  syncPlayerRanking,
  buildCurrentSeasonResponse,
  buildLeaderboard,
  buildGlobalLeaderboard,
  buildLeagueLeaderboard,
  buildActiveSeasonLeaderboard,
  startSeasonScheduler,
  validateLeagueConfigValue,
  validateManualBlockRule,
} = require('./seasons');
const { normalizeDate, parseUtc, endBefore } = require('./seasonCalendar');
const seasonEnd = require('./seasonEnd');
const standings = require('./standings');
const seasonArchive = require('./seasonArchive');
const contest   = require('./contest');
const shop      = require('./shop');
const blockCatalog = require('./blockCatalog');
const relicCatalog = require('./relicCatalog');
const upgradeCatalog = require('./upgradeCatalog');
const missionCatalog = require('./missionCatalog');
const missionsLive = require('./missionsLive');
const weeklyCatalog = require('./weeklyCatalog');
const weeklyMissions = require('./weeklyMissions');
const blockAi      = require('./blockAi');
const iconStudio   = require('./iconStudio');
const collectionCatalog = require('./collectionCatalog');
const collectionAi = require('./collectionAi');
const collectionPity = require('./collectionPity');
const weeklyTrophies = require('./weeklyTrophies');
const earlyAccess = require('./earlyAccess');
const dailyLogin = require('./dailyLogin');
const festive = require('./festive');
const companies = require('./companies');   // Compagnies, pilote duos (#82) : drapeau OFF par défaut, GO du propriétaire 17/12
const pvpDuels = require('./pvpDuels');   // duels PvP quotidiens (#126) : drapeau OFF par défaut, GO du propriétaire
const previews = require('./previews');
const vip = require('./vip');               // Pass VIP facultatif : registre des droits, tout OFF, aucun avantage branché (#130)
const autodigOffline = require('./autodigOffline');   // matériaux de l'Auto-Dig pendant l'absence (#132, GO 17/12)
const monuments = require('./monuments');   // inventaire permanent et monuments communautaires, sur le cadre #131 (#132)
const materialSale = require('./materialSale');
const creatures    = require('./creatures');      // Œufs fossilisés, incubation et créatures (#135)
const village      = require('./village');        // Mon village : terrain personnel, parcelles et bâtiments (#136)   // revente volontaire des matériaux contre des pièces (#134)
const seasonThemes = require('./seasonThemes');
const badges = require('./badges');
const publicProfile = require('./publicProfile');
const badgeAi = require('./badgeAi');
const news    = require('./news');
const whatsNew = require('./whatsNew');
const discovery = require('./discovery');
const tutorial = require('./tutorial');
const monthlyEvents = require('./monthlyEvents');
const rewardPoints = require('./rewardPoints');
const gemLedger = require('./gemLedger');
const economyRules = require('./economyRules');
const gemShop = require('./gemShop');
const fragmentPack = require('./fragmentPack');
const pickaxeCharges = require('./pickaxeCharges');
const microBonusDrafts = require('./microBonusDrafts');
const souvenirEffects = require('./souvenirEffects');
const souvenirBonus = require('./souvenirBonus');

const { SHOP_CHESTS, rollChest, describeChests } = require('./chestShop');
const rewardTables = require('./rewardTables');
const chestLoot = require('./chestLoot');
const treasure = require('./treasure');
const mineLoot = require('./mineLoot');
const { validateEconomyValue, getEconomy } = require('./economy');
const security = require('./security');
const { createRateLimiters, describeMailLimits } = require('./rateLimits');
const antibot = require('./antibot');
const autoclickDetector = require('./autoclickDetector');
const extensionSignatures = require('./extensionSignatures');
const antibotResponses = require('./antibotResponses');
const playSession = require('./playSession');
const testRuns = require('./testRuns');
const qaAccount = require('./qaAccount');   // #270 : compte de recette LODYNOOB
const playerAdmin = require('./playerAdmin');
const ads = require('./ads');
const legal = require('./legal');
const beta  = require('./beta');
const referral = require('./referral');
const referralEgg = require('./referralEgg');   // #157 : œuf de créature pour 5 filleuls à 100 m validés
const adminResetLink = require('./adminResetLink');
const guestTransfer = require('./guestTransfer');
const installPrompt = require('./installPrompt');
const adminSession = require('./adminSession');
const { isValidEmail, intParam } = require('./validation');
const { createMailer } = require('./mailer');
const { registerAccountRoutes, authVersionGuard, publicAccount } = require('./accountRoutes');
const { resolveSocialConfig, registerSocialRoutes } = require('./socialAuth');
const xLink = require('./xLink');
const discordLink = require('./discordLink');

// Secrets : refus de démarrer en production sans SESSION_SECRET solide (#12)
let SESSION_SECRET, ADMIN_SECRET;
try {
  SESSION_SECRET = security.resolveSessionSecret();
  ADMIN_SECRET   = security.resolveAdminSecret();
} catch (err) {
  console.error(`[security] ${err.message}`);
  process.exit(1);
}

const app  = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';

// Limitation de débit : connexion, inscription, sauvegarde cloud (#14), coffres (#25)
const limit = createRateLimiters();

// Journal de sécurité (#25) : IP hachées avec une clé dérivée du secret de session
antibot.configure({ ipSecret: SESSION_SECRET });

// E-mails de compte (#28) : SMTP dédié, sinon SMTP transactionnel partagé du serveur en production (#43)
const mailer = createMailer();
if (mailer.enabled) {
  // Journal sans secret, contrôlé par scripts/dig-smtp-config.sh (#43).
  console.log(`[mail] e-mails de compte actifs : ${mailer.summary}, liens vers ${mailer.baseUrl}, limites ${describeMailLimits()}`);
  if (mailer.mode === 'smtp' || mailer.mode === 'shared') {
    mailer.verify().then(r => {
      if (r.ok) console.log('[mail] connexion SMTP vérifiée');
      else console.error(`[mail] connexion SMTP refusée : ${r.error}`);
    });
  }
}

// Connexion Google via Auth0 (#28) : désactivée tant que SOCIAL_LOGIN n'est pas « link »
const socialConfig = resolveSocialConfig(process.env, { publicBaseUrl: mailer.baseUrl });
let social;   // routes enregistrées plus bas, après les routes de compte
const xConfig = xLink.resolveXConfig(process.env, { publicBaseUrl: mailer.baseUrl });
let xStatus;  // compte X lié (#51), routes enregistrées avec celles de Google
const discordConfig = discordLink.resolveDiscordConfig(process.env, { publicBaseUrl: mailer.baseUrl });
let discordStatus;  // compte Discord lié (#104), routes enregistrées avec celles de X
if (discordConfig.enabled) console.log(`[discord] liaison de compte Discord ouverte${discordConfig.users.size ? ` (${discordConfig.users.size} compte(s) autorisé(s))` : ''}`);
if (xConfig.enabled) console.log(`[x] liaison de compte X : mode ${xConfig.mode}${xConfig.users.size ? ` (${xConfig.users.size} compte(s) autorisé(s))` : ''}`);
if (socialConfig.enabled) console.log(`[social] connexion Google : mode ${socialConfig.mode}${socialConfig.users.size ? ` (${socialConfig.users.size} compte(s) autorisé(s))` : ''}`);

// ── Middlewares ───────────────────────────────────────────────────────────────

// Derrière nginx (même machine) : req.secure / req.ip reflètent le client réel
app.set('trust proxy', security.parseTrustProxy(process.env.TRUST_PROXY));
app.disable('x-powered-by');
app.use(security.securityHeaders);
app.use(deployEnv.noIndex);   // #140

// Sessions persistées sur disque — survivent aux redémarrages du serveur
app.use(session({
  store: require('./sessionTouch').throttle(new FileStore({
    // SESSIONS_DIR : chemin absolu ou relatif à server/data/ (tests : dossier temporaire).
    path:         path.resolve(__dirname, 'data', process.env.SESSIONS_DIR || 'sessions'),
    ttl:          7 * 24 * 3600,   // 7 jours en secondes
    reapInterval: 3600,            // nettoie les sessions expirées chaque heure
    logFn:        () => {},        // silence les logs de session-file-store
  })),
  secret:            SESSION_SECRET,
  resave:            false,
  saveUninitialized: false,
  // #125 : le cookie est renvoyé à chaque réponse avec une nouvelle échéance (7 jours SANS activité).
  // Avant, il n'était émis qu'à la connexion : le navigateur l'effaçait 7 jours après la connexion,
  // même chez un joueur actif (déconnexion surprise, partie affichée en invité).
  rolling:           true,
  cookie:            {
    maxAge:   7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    httpOnly: true,
    secure:   security.cookieSecure(), // true en production : cookie envoyé en HTTPS uniquement
  },
}));

// Mot de passe changé ailleurs : les autres sessions du compte sont fermées (#28)
app.use(authVersionGuard);

// Parse les corps JSON (les saves font quelques Ko au maximum). Exception : le téléversement
// d'icônes du panel (#40, image ≤ 4 Mo en base64) est lu par sa route, APRÈS la clé admin.
const ICON_UPLOAD_PATH = /^\/api\/admin\/icons\/targets\/[^/]+\/upload$/;
const jsonBody = express.json({ limit: '512kb' });
app.use((req, res, next) => (ICON_UPLOAD_PATH.test(req.path) ? next() : jsonBody(req, res, next)));
app.use(qaAccount.guard);   // #270 : le compte de recette n'agit pas sur les autres joueurs

// ── Cache busting ─────────────────────────────────────────────────────────────

const gameLook = require('./gameLook');   // #282
const _publicDir = path.join(__dirname, '..', 'public');
const _htmlCache = new Map(); // Fichiers HTML pré-traités, mis en cache pour la durée du process

/**
 * Injecte ?v=APP_VERSION sur tous les assets locaux d'un fichier HTML
 * et expose window.APP_VERSION avant </head>.
 */
function _versionHtml(raw) {
  return raw
    // Ajoute ?v= sur les assets locaux (href/src). Écrase un ?v= existant.
    .replace(
      /((?:href|src)=")(?!https?:\/\/|\/\/)([^"]+\.(?:css|js|png|jpg|jpeg|svg|ico|webp|gif))(?:\?[^"]*)?"/g,
      (_m, prefix, assetPath) => `${prefix}${assetPath}?v=${APP_VERSION}"`,
    )
    // Injecte window.APP_VERSION juste avant </head>
    .replace('</head>', `  <script>window.APP_VERSION='${APP_VERSION}';</script>\n</head>`);
}

function _getVersionedHtml(filePath) {
  if (!_htmlCache.has(filePath)) {
    try {
      _htmlCache.set(filePath, _versionHtml(deployEnv.html(fs.readFileSync(filePath, 'utf8'))));
    } catch {
      return null;
    }
  }
  return _htmlCache.get(filePath);
}

/**
 * Page publique du lien personnel de réinitialisation (#125). Le jeton est dans le fragment (#…),
 * jamais envoyé au serveur ; la page n'est ni mise en cache ni indexée et n'envoie aucun Referer.
 */
app.get(adminResetLink.PATH, (_req, res, next) => {
  const html = _getVersionedHtml(path.join(_publicDir, 'reinitialiser.html'));
  if (!html) return next();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-App-Version', APP_VERSION);
  res.send(html);
});

/**
 * Middleware : intercepte les requêtes vers des fichiers .html (et les index de dossiers)
 * AVANT express.static pour contrôler les headers et injecter la version.
 */
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();

  let reqPath = req.path;
  if (reqPath.endsWith('/'))    reqPath += 'index.html';
  if (!reqPath.endsWith('.html')) return next();

  const filePath = path.join(_publicDir, reqPath);
  const html     = _getVersionedHtml(filePath);
  if (!html) return next();

  res.setHeader('Content-Type',  'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.setHeader('X-App-Version', APP_VERSION);
  res.send(reqPath === '/index.html' ? gameLook.page(html, getAdminConfig()) : html);   // #282, #285
});

/**
 * PWA (#21) : service worker servi avec la version injectée et sans cache HTTP,
 * pour que chaque déploiement installe un nouveau worker et purge l'ancien cache.
 */
let _swSource = null;
app.get('/sw.js', (_req, res, next) => {
  if (_swSource === null) {
    try {
      _swSource = fs.readFileSync(path.join(_publicDir, 'sw.js'), 'utf8')
        .replace(/__APP_VERSION__/g, APP_VERSION);
    } catch {
      return next();
    }
  }
  res.setHeader('Content-Type',  'text/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  res.send(_swSource);
});

// Fichiers non versionnés (pas de ?v=) : toujours revalidés.
const _NO_CACHE_FILES = new Set(['manifest.webmanifest', 'library.json']);

// Sert tout le dossier public/ avec headers de cache longs pour les assets versionnés
app.use(express.static(_publicDir, {
  etag:         true,
  lastModified: true,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html') || _NO_CACHE_FILES.has(path.basename(filePath))) {
      // Sécurité : ne devrait pas passer ici (intercepté avant), mais au cas où
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else {
      // Assets avec ?v= → mise en cache permanente (URL change à chaque déploiement)
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));

// ── Validation ────────────────────────────────────────────────────────────────

/** Normalise un nom d'utilisateur : minuscules + trim. */
function normalizeUsername(u) {
  return typeof u === 'string' ? u.toLowerCase().trim() : '';
}

/** Vérifie qu'un nom d'utilisateur normalisé est valide : 3-20 car. [a-z0-9_-]. */
function isValidUsername(u) {
  return /^[a-z0-9_-]{3,20}$/.test(u);
}

/** Vérifie qu'un mot de passe est suffisamment long. */
function isValidPassword(p) {
  return typeof p === 'string' && p.length >= 6;
}


// ── Routes API ────────────────────────────────────────────────────────────────

/**
 * GET /health
 * Sanity-check : retourne ok + timestamp.
 */
app.get('/health', (_req, res) => {
  // La base doit répondre (#57) : un serveur vivant dont la base est inaccessible n'est pas sain.
  try { getDb().prepare('SELECT 1').get(); }
  catch (err) {
    console.error('[health] base indisponible', err.message);
    return res.status(503).json({ ok: false, db: false, ts: new Date().toISOString() });
  }
  res.json({ ok: true, db: true, ts: new Date().toISOString() });
});

/**
 * GET /api/version
 * Retourne la version courante du serveur. Utilisé par le client pour détecter
 * une mise à jour pendant qu'une session est ouverte.
 */
app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ version: APP_VERSION });
});

// ── Routes comptes utilisateurs ───────────────────────────────────────────────

/**
 * POST /api/register
 * Body : { username, email, password }
 * Crée un compte, ouvre une session et retourne l'utilisateur.
 */
app.post('/api/register', limit.register, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const email    = (req.body?.email || '').trim().toLowerCase();
  const password = req.body?.password ?? '';

  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Nom d\'utilisateur invalide (3-20 car., lettres/chiffres/_ ou -).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  }
  if (!isValidPassword(password)) {
    return res.status(400).json({ error: 'Mot de passe trop court (6 caractères minimum).' });
  }

  // Bêta fermée (#57) : inscriptions fermées ou sur invitation (code vérifié avant le hachage,
  // puis consommé avec la création du compte, dans la même transaction).
  // Parrainage (#99) : lien d'un ami. En mode invitation, il ne remplace un code que dans le quota admin.
  const refCode = referral.normalizeCode(req.body?.refCode);
  const inviteGiven = typeof req.body?.inviteCode === 'string' && req.body.inviteCode.trim() !== '';
  let referralPass = false;
  try { referralPass = !!refCode && !inviteGiven && beta.getSettings().registrationMode === 'invite' && referral.opensInviteMode(refCode); }
  catch (err) { console.error('[register] parrainage', err.message); }
  let inviteCode = null;
  try { inviteCode = beta.checkRegistration(req.body?.inviteCode, new Date(), { referralPass }); }
  catch (err) {
    if (err instanceof beta.BetaError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error('[register] invitation', err); return res.status(500).json({ error: 'Erreur serveur.' });
  }

  // Message identique pour le nom et l'e-mail : l'inscription ne révèle pas
  // si une adresse e-mail possède déjà un compte (#14).
  if (getUserByUsername(username) || getUserByEmail(email)) {
    return res.status(409).json({ error: 'Ce nom d\'utilisateur ou cette adresse e-mail est déjà utilisé.' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const sessionUserId = req.session.userId ?? null;
    let referred = false;
    // Attribution dans la transaction de création du compte, jamais ailleurs (#99). Hors quota du
    // mode invitation, une erreur de parrainage n'empêche pas l'inscription (point de sauvegarde).
    const afterCreate = !refCode ? null : u => {
      try { referred = runTransaction(() => referral.attach(u.id, refCode, { sessionUserId, viaInviteQuota: referralPass })).attached; }
      catch (err) {
        if (referralPass) throw err;
        console.error('[register] parrainage', err.message);
      }
    };
    const user = beta.registerWithInvite(inviteCode, () => createUser(username, email, hash), new Date(), { referralPass, afterCreate });
    require('./push').revokeSession(req.sessionID);   // #209 : nouveau compte dans ce navigateur
    req.session.userId      = user.id;
    req.session.authVersion = 0;
    _eggTouch(user.id, 'register');   // #168 : œuf de Noël (nouveau compte inscrit pendant la fenêtre)
    res.json({ user: { id: user.id, username: user.username }, ...(referred ? { referral: { attached: true } } : {}) });
  } catch (err) {
    if (err instanceof beta.BetaError || err instanceof referral.ReferralError) return res.status(err.status).json({ error: err.message, code: err.code });
    if (/UNIQUE/.test(err.message)) return res.status(409).json({ error: 'Ce nom d\'utilisateur ou cette adresse e-mail est déjà utilisé.' });
    console.error('[register]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/login
 * Body : { username, password }  (username : insensible à la casse)
 * Vérifie les identifiants, ouvre une session et retourne l'utilisateur.
 */
app.post('/api/login', limit.login, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = req.body?.password ?? '';

  if (!isValidUsername(username) || !isValidPassword(password)) {
    return res.status(400).json({ error: 'Identifiants invalides.' });
  }

  const row = getUserByUsername(username);
  if (!row) {
    return res.status(401).json({ error: 'Nom d\'utilisateur ou mot de passe incorrect.' });
  }

  try {
    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Nom d\'utilisateur ou mot de passe incorrect.' });
    }
    if (req.session.userId !== row.id) require('./push').revokeSession(req.sessionID);   // #209 : changement de compte dans ce navigateur
    req.session.userId      = row.id;
    req.session.authVersion = row.auth_version ?? 0;
    _eggTouch(row.id, 'login');       // #168 : œuf de Noël (connexion authentifiée pendant la fenêtre)
    // Compte Google en attente (#28) : proposé à la liaison, jamais lié sans confirmation.
    const socialPending = social.onPasswordLogin(req, row);
    const qa = qaAccount.describe(row.id);   // #270
    res.json({ user: { id: row.id, username: row.username, ...(qa ? { qa } : {}) }, ...(socialPending ? { socialPending } : {}) });
  } catch (err) {
    console.error('[login]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/me
 * Retourne l'utilisateur actuellement connecté, ou { user: null }.
 */
/**
 * #168 — cadeau de Noël 2026 : œuf exclusif attribué par le serveur sur une activité AUTHENTIFIÉE (inscription, connexion,
 * reprise de session, sauvegarde, vue des créatures) pendant la fenêtre. Idempotent (clé d'émission unique) et sans effet hors
 * fenêtre ou interrupteur OFF ; une erreur n'empêche jamais la requête.
 */
function _holidayTouch(userId, trigger) {
  try { return creatures.processHoliday(userId, { trigger }); }
  catch (err) { console.error(`[holiday168] ${trigger}`, err.message); return null; }
}

/** Œuf des missions du premier du mois (#286) : jamais bloquant ; null si rien n'est dû à cet instant. */
function _firstDayEgg(userId, source) {
  try { return require('./firstDayEgg').check(userId, { source }); }
  catch (err) { console.error(`[first-day-egg] ${source}`, err.message); return null; }
}

/** Œufs dus à un compte qui arrive (inscription, connexion, reprise) : cadeau de Noël (#168) et paliers de profondeur déjà atteints (#206). */
function _eggTouch(userId, trigger) {
  _holidayTouch(userId, trigger);
  try { creatures.processProgress(userId, { trigger }); } catch (err) { console.error(`[progress206] ${trigger}`, err.message); }
}

app.get('/api/me', (req, res) => {
  try {
    const mail = mailer.enabled;
    if (!req.session.userId) {
      // Compte supprimé (#90) : signalé une seule fois, le client a purgé sa sauvegarde locale
      const accountDeleted = req.session.accountDeleted === true;
      if (accountDeleted) delete req.session.accountDeleted;
      return res.json({ user: null, mail, social: social.describe(req, null), x: xStatus.describe(null), discord: discordStatus.describe(null), ...(accountDeleted ? { accountDeleted } : {}) });
    }
    const user = getUserAuth(req.session.userId);
    if (!user) { req.session.destroy(() => {}); return res.json({ user: null, mail }); }
    _eggTouch(user.id, 'session');    // #168 : reprise d'une session déjà ouverte (aucune reconnexion nécessaire)
    res.json({ user: publicAccount(user), mail, social: social.describe(req, user), x: xStatus.describe(user), discord: discordStatus.describe(user) });
  } catch (err) {
    console.error('[GET /api/me]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/logout
 * Détruit la session courante.
 */
app.post('/api/logout', (req, res) => {
  const { controllerId } = req.body ?? {};
  if (req.session.userId && playSession.isValidControllerId(controllerId)) {
    try { playSession.release(req.session.userId, controllerId); } catch (err) { console.error('[POST /api/logout] session de jeu', err.message); }
  }
  require('./push').revokeSession(req.sessionID);   // #209 : plus aucune notification du compte sur cet appareil
  req.session.destroy(() => res.json({ ok: true }));
});

// E-mail vérifié et récupération de compte (#28)
registerAccountRoutes(app, { limit, mailer });

// Compte de recette (#270) : remise à zéro de SA partie
qaAccount.registerRoutes(app, { limit, afterReset: id => _eggTouch(id, 'register') });

// Connexion Google via Auth0 Free, liaison explicite des comptes (#28)
social = registerSocialRoutes(app, { limit, mailer, config: socialConfig });

// Compte X lié : statut social vérifié, récompense hebdomadaire désactivée (#51)
xStatus = xLink.registerXRoutes(app, { limit, config: xConfig });

// Compte Discord lié (OAuth2 identify) + 1 fragment de bienvenue unique (#104)
discordStatus = discordLink.registerDiscordRoutes(app, { limit, config: discordConfig });


// ── Routes sauvegardes cloud (liées au compte) ────────────────────────────────

/**
 * GET /api/me/save
 * Retourne la sauvegarde cloud de l'utilisateur connecté.
 */
app.get('/api/me/save', (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const row = getUserSave(req.session.userId);
    res.json({ save: savePayload(row, req.session.userId) });
  } catch (err) {
    console.error('[GET /api/me/save]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * Sauvegarde renvoyée au client : `revision` = révision serveur (alias historique `version`).
 * Objets de collection trouvés par le serveur (chance croissante, #39) réinjectés s'ils manquent.
 */
function savePayload(row, userId = null) {
  if (!row) return null;
  const data = JSON.parse(row.data);
  if (userId) {
    try { collectionPity.mergeInto(userId, data); }
    catch (err) { console.error('[savePayload] collection', err.message); }
    // Registre de gemmes (#49) : le solde de référence ne fait foi qu'en mode `enforce` (désactivé par défaut)
    try { gemLedger.mergeInto(userId, data); }
    catch (err) { console.error('[savePayload] gemmes', err.message); }
    // Missions déjà payées par le serveur : affichées « réclamées » même en mode OFF (#83)
    try { missionsLive.mergeInto(userId, data); }
    catch (err) { console.error('[savePayload] missions', err.message); }
  }
  return { data, revision: row.version, version: row.version, saved_at: row.saved_at };
}

/**
 * POST /api/me/save
 * Body : { data: { ...GameState }, baseRevision?: number|null }
 * Crée ou écrase la sauvegarde cloud de l'utilisateur connecté.
 * `baseRevision` = révision serveur sur laquelle le client a travaillé (null : aucune
 * sauvegarde connue). Si la sauvegarde a changé depuis (autre onglet ou appareil,
 * coffre, reset admin), la sauvegarde est refusée en 409 avec la version actuelle,
 * que le client applique au lieu de l'écraser (#18). Sans `baseRevision` (ancien client
 * encore ouvert), l'écriture reste acceptée comme avant.
 */
app.post('/api/me/save', limit.save, oneCommit('[POST /api/me/save]', (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { data, baseRevision, telemetry, controllerId } = req.body ?? {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Champ "data" manquant ou invalide.' });
    if (baseRevision !== undefined && baseRevision !== null && !Number.isSafeInteger(baseRevision)) {
      return res.status(400).json({ error: 'Champ "baseRevision" invalide.' });
    }
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    // Contrôle de la session de jeu (#35) et écriture dans la même transaction : une prise de
    // contrôle par un autre appareil ne peut pas s'intercaler entre les deux.
    const result = runTransaction(() => {
      if (!playSession.mayWrite(req.session.userId, controllerId)) return { notController: true };
      // Après un reset/restauration admin (#75) : une page d'avant #18 (sans révision) ne peut plus écraser l'état
      if (baseRevision === undefined && testRuns.getGuard(req.session.userId)) return { conflict: true, current: getUserSave(req.session.userId) };
      // Collection (#39) : objets donnés par le serveur gardés, objets « serveur seul » falsifiés retirés
      collectionPity.mergeInto(req.session.userId, data, { strip: true });
      treasure.mergeInto(req.session.userId, data);   // Trésors (#147) : niveau payé gardé si l'onglet date d'avant
      // Mission déjà payée par le serveur réclamée une 2e fois par le navigateur (#83) : refusée, version serveur reprise
      const current = getUserSave(req.session.userId);
      let prevData = null;
      try { prevData = current ? JSON.parse(current.data) : null; } catch (_) { prevData = null; }
      const doubled = missionsLive.guardSave(req.session.userId, prevData, data);
      if (doubled) {
        logUserEvent(req.session.userId, 'daily_mission_double_claim_blocked', doubled);
        return { conflict: true, current };
      }
      // Portefeuille au centime (#113) : sauvegarde écrite au format 2 (ancien onglet : conversion pure, rejouable).
      // Premier passage du compte au format 2 : journal d'audit (ancien solde + reliquat → centimes obtenus).
      const w = Wallet.normalize(data);
      if (prevData && prevData.walletV !== 2) {
        const old = Wallet.read(prevData);
        logUserEvent(req.session.userId, 'wallet_cents_migrated', { fromCoins: old.legacy?.coins ?? null, fromCarry: old.legacy?.carry ?? null,
          expectedCents: old.cents, expectedSub: old.sub, cents: w.cents, sub: w.sub, legacyClient: w.migrated });
      }
      const saved = upsertUserSave(req.session.userId, JSON.stringify(data), { expectedVersion: baseRevision });
      // Connexion quotidienne (#116) : réclamation notée dans le journal en ajout seul, seulement si la sauvegarde est acceptée
      if (saved && !saved.conflict) {
        try { dailyLogin.observeSave(req.session.userId, prevData, data, { revision: saved.version }); }
        catch (err) { console.error('[POST /api/me/save] connexion quotidienne', err.message); }
      }
      return saved;
    });
    if (result.notController) return res.status(409).json(notControllerBody(req.session.userId));
    if (result.conflict) {
      return res.status(409).json({ error: 'Sauvegarde obsolète.', conflict: true, save: savePayload(result.current, req.session.userId) });
    }
    const { version } = result;
    // Sync saisonnier piggybacked
    // Anti-bot (#25 lot C) : défi ou suspension du minage manuel à afficher (mode Appliqué seulement)
    let antibotState = null;
    if (data.seasonStats) {
      try { checkAndRotateSeason(); antibotState = syncPlayerRanking(req.session.userId, data.seasonStats, { telemetry, ip: req.ip, save: data }) ?? null; }
      catch (err) { console.error('[POST /api/me/save] sync saisonnier', err.message); }
    }
    // Parrainage (#99) : filleul actif (blocs manuels validés ci-dessus) → crédit du parrain, une seule fois
    try { referral.onSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] parrainage', err.message); }
    // Parrainage (#157) : filleul à 100 m validés → qualification persistante ; 5 filleuls → 1 œuf au parrain, une fois
    try { referralEgg.checkReferee(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] parrainage œuf', err.message); }
    // Pass VIP (#130) : récompense VIP du parrainage, une seule fois par parrainage — inerte tant qu'elle est OFF (défaut)
    try { vip.onSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] vip', err.message); }
    // Pionnier de l'Early Access (#119) : blocs manuels validés ci-dessus → statut unique (badge notifié juste après)
    let pioneerNew = null;
    try { pioneerNew = earlyAccess.evaluate(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] early access', err.message); }
    // Badges honorifiques (#38) : statistiques bornées par la profondeur retenue, attribution unique
    let badgesEarned = [];
    try { badgesEarned = badges.processSave(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] badges', err.message); }
    // Inventaire permanent (#132) : blocs validés ci-dessus (badges) → stock, une seule fois ; rien si la fonctionnalité
    // n'est pas ouverte à ce compte ; bac à sable en avant-première. AUCUN don automatique aux monuments.
    try { monuments.processSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] inventaire', err.message); }
    // Bonus de récolte au centième (#210) : blocs manuels validés × monuments posés, une seule fois par bloc
    try { require('./harvest').processSave(req.session.userId, data.seasonStats); }
    catch (err) { console.error('[POST /api/me/save] récolte', err.message); }
    // Runes de transmutation (#144) : effet actif (décompte serveur) renvoyé au client pour le compteur
    let runeState = null;
    try { runeState = require('./runes').stateFor(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] runes', err.message); }
    // Mode Rage (#166) : frappes éligibles → jauge (écart borné), paliers de profondeur prouvés → potions, une fois
    let rageState = null;
    try { rageState = require('./rage').onSave(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] rage', err.message); }
    // Actualités (#50) : palier de profondeur validée, seulement si activé et accepté par le joueur
    try { news.onSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] actualités', err.message); }
    // Événements mensuels (#56) : tirage serveur sur les blocs validés ci-dessus (badges), objet unique par joueur
    let eventFinds = [];
    try { eventFinds = monthlyEvents.processSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] événements', err.message); }
    // Collection à chance croissante (#39) : tirage serveur sur les mêmes blocs validés, compteur par objet
    let collectionFinds = [];
    try { collectionFinds = collectionPity.processSave(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] collection', err.message); }
    // Collection hebdomadaire complète (#100) : trophée + bonus + fragment(s), une seule fois par compte et par série
    let weeklyTrophiesEarned = [];
    try { weeklyTrophiesEarned = weeklyTrophies.evaluate(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] trophées hebdomadaires', err.message); }
    // Décembre festif (#103) : bloc festif tiré par le serveur sur les blocs manuels validés ci-dessus (plafonds)
    let festiveSpawn = null;
    try { festiveSpawn = festive.processSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] blocs festifs', err.message); }
    // Œufs fossilisés (#135) : tirage serveur sur les blocs manuels validés ci-dessus, finis d'un coup MANUEL (jamais
    // l'Auto-Dig, même en bloc mixte) et à une profondeur validée ≥ palier de l'édition ; drop réel OFF tant que le
    // propriétaire n'a pas publié catalogue, visuels, quotas et probabilité (verrous « GO ») — aucun rétro-drop
    let creatureFind = null;
    try { creatureFind = creatures.processSave(req.session.userId, { seasonStats: data.seasonStats }); }
    catch (err) { console.error('[POST /api/me/save] œufs fossilisés', err.message); }
    // Premier œuf (#163) : une fois par compte, blocs manuels validés finis à la main, chance progressive puis garantie
    try { const st = creatures.processStarter(req.session.userId, { seasonStats: data.seasonStats }); if (st && !creatureFind) creatureFind = st; }
    catch (err) { console.error('[POST /api/me/save] premier œuf', err.message); }
    // Œuf de Noël 2026 (#168) : activité authentifiée pendant la fenêtre → une fois par compte
    { const hol = _holidayTouch(req.session.userId, 'save'); if (hol && !creatureFind) creatureFind = hol; }
    // Œufs de progression (#206) : paliers de profondeur validée atteints → un œuf garanti par palier, une fois par compte
    let progressEggs = [];
    try { progressEggs = creatures.processProgress(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] progression', err.message); }
    // Œufs cachés (#225) : blocs ordinaires seulement, jamais en même temps qu'un autre œuf (blocs reportés à la sauvegarde suivante)
    try { if (!creatureFind && !progressEggs.length) creatureFind = creatures.processHidden(req.session.userId, { seasonStats: data.seasonStats }); }
    catch (err) { console.error('[POST /api/me/save] œufs cachés', err.message); }
    // Sceaux de maîtrise (#232) : tirage indépendant, curseur propre, sans effet sur les œufs ci-dessus
    let sealFinds = [];
    try { sealFinds = require('./seals').onSave(req.session.userId, { seasonStats: data.seasonStats }); }
    catch (err) { console.error('[POST /api/me/save] sceaux', err.message); }
    // Graines du verger (#241) : tirage indépendant, curseur propre
    let seedFinds = [], seedNews = [];   // seedNews : découvertes dont la fenêtre n'a pas encore été fermée (rechargement, autre appareil)
    try { const o = require('./orchard'); seedFinds = o.onSave(req.session.userId, { seasonStats: data.seasonStats }); seedNews = o.discoveries(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] verger', err.message); }
    // Salles enfouies (#249) : même preuve de blocs, curseur propre ; ne lit ni ne change le bloc suivant ou un autre tirage
    let doorFind = null;
    try { doorFind = require('./rooms').onSave(req.session.userId, { seasonStats: data.seasonStats }); }
    catch (err) { console.error('[POST /api/me/save] salles enfouies', err.message); }
    // Grimoire (#292) : morceau de page trouvé en minant ; `grimoireNews` = morceaux de toute activité dont la fenêtre n'a pas été fermée
    let grimoireNews = [];
    try { const g = require('./grimoire'); g.onSave(req.session.userId, { seasonStats: data.seasonStats }); grimoireNews = g.news(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] grimoire', err.message); }
    // Registre de gemmes (#49) : observation après validation des blocs (badges) ; sauvegarde jamais modifiée.
    // `gems` n'est renvoyé qu'en mode `enforce` (activation réservée au propriétaire).
    // Pioche à charges (#71) : contrôle anti-fraude en observation (temps serveur), sauvegarde jamais modifiée
    try { pickaxeCharges.observeSave(req.session.userId, data, { revision: version }); }
    catch (err) { console.error('[POST /api/me/save] pioche', err.message); }
    // Missions quotidiennes du serveur (#68, étape B) : progression du jour cumulée ; sans effet si le drapeau est OFF
    try { missionsLive.observeSave(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] missions', err.message); }
    const firstDayFind = _firstDayEgg(req.session.userId, 'save');   // #286 : dernière mission d'un premier du mois → œuf, sans réclamation ni reconnexion
    // Missions de la semaine (#217) : mêmes compteurs, période de la saison
    try { weeklyMissions.observeSave(req.session.userId, data); }
    catch (err) { console.error('[POST /api/me/save] semaine', err.message); }
    // Recette autoclicker (#25, 08/11) : coffres récupérés seuls pour le seul compte en essai
    let antibotRecipe = false;
    try { antibotRecipe = antibotResponses.recipeActive(req.session.userId, getAdminConfig()); }
    catch (err) { console.error('[POST /api/me/save] recette anti-bot', err.message); }
    let gemsAuthoritative = null;
    try { if (gemLedger.observeSave(req.session.userId, data, { revision: version })) gemsAuthoritative = gemLedger.authoritativeBalance(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] gemmes', err.message); }
    // Niveau du joueur (#160) : en dernier, quand le classement et les découvertes de cette sauvegarde sont écrits
    let playerLevel = null;
    try { playerLevel = require('./playerXp').onSave(req.session.userId); }
    catch (err) { console.error('[POST /api/me/save] niveau', err.message); }
    res.json({ ok: true, revision: version, version, ...(badgesEarned.length ? { badgesEarned } : {}), ...(playerLevel ? { playerLevel } : {}), ...(eventFinds.length ? { eventFinds } : {}),
      ...(collectionFinds.length ? { collectionFinds } : {}), ...(weeklyTrophiesEarned.length ? { weeklyTrophies: weeklyTrophiesEarned } : {}),
      ...(festiveSpawn ? { festiveSpawn } : {}), ...(creatureFind ? { creatureFind } : {}), ...(firstDayFind ? { firstDayEgg: firstDayFind } : {}), ...(progressEggs.length ? { progressEggs } : {}), ...(sealFinds.length ? { sealFinds } : {}), ...(seedFinds.length ? { seedFinds } : {}), ...(seedNews.length ? { seedNews } : {}), ...(doorFind ? { doorFind } : {}), ...(grimoireNews.length ? { grimoireNews } : {}), ...(pioneerNew ? { pioneer: pioneerNew } : {}),
      ...(gemsAuthoritative !== null ? { gems: gemsAuthoritative } : {}), ...(runeState ? { runes: runeState } : {}), ...(rageState ? { rage: rageState } : {}),
      antibot: antibotState, ...(antibotRecipe ? { antibotRecipe: true } : {}) });
  } catch (err) {
    console.error('[POST /api/me/save]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
}));

/**
 * GET /api/me/daily/history
 * Récompenses de connexion quotidienne notées par le serveur depuis #116 (plus récentes d'abord).
 * Lecture seule : aucune réclamation ni aucun crédit ne passe par cette route.
 */
app.get('/api/me/daily/history', (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json(dailyLogin.historyFor(req.session.userId, { limit: req.query.limit }));
  } catch (err) {
    console.error('[GET /api/me/daily/history]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/me/guest-transfer
 * Body : { data, transferId, controllerId }
 * Partie invitée du navigateur rattachée au compte connecté (#95), une seule fois, seulement si le
 * compte n'a encore aucune sauvegarde. Compteurs classés remis à zéro (aucun point rétroactif),
 * écriture + journal dans une transaction, rejeu idempotent par `transferId`.
 * Réponses : 200 { ok, revision, save, summary, replayed? } · 409 { code: 'account_has_save' | notController }
 *            · 400 { code: 'guest_save_invalid', fields } (la partie reste dans le navigateur).
 */
app.post('/api/me/guest-transfer', limit.save, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const userId = req.session.userId;
    const { data, transferId, controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const r = guestTransfer.transfer(userId, {
      data, transferId,
      mayWrite: () => playSession.mayWrite(userId, controllerId),
      // Collection (#39) : objets « serveur seul » falsifiés retirés, comme pour toute sauvegarde
      beforeWrite: copy => { collectionPity.mergeInto(userId, copy, { strip: true }); treasure.importGuest(userId, copy); delete copy.lootClaims; delete copy.lotClaims; },
    });
    if (r.error === 'invalid_id') return res.status(400).json({ error: 'Champ "transferId" invalide.', code: r.error });
    if (r.error === 'guest_save_invalid') {
      logUserEvent(userId, 'guest_save_rejected', { transferId: String(transferId).slice(0, 64), fields: r.fields });
      return res.status(400).json({ error: 'Partie invitée incohérente : non transférée.', code: r.error, fields: r.fields });
    }
    if (r.error === 'not_controller') return res.status(409).json(notControllerBody(userId));
    if (r.error === 'account_has_save') return res.status(409).json({ error: 'Ce compte a déjà une partie.', code: r.error });
    res.json({ ok: true, revision: r.version, version: r.version, summary: r.summary, ...(r.replayed ? { replayed: true } : {}),
      save: savePayload(getUserSave(userId), userId) });
  } catch (err) {
    console.error('[POST /api/me/guest-transfer]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Anti-bot, défi et suspension du minage manuel (#25 lot C) ─────────────────
// Le défi est décidé par le serveur (sauvegardes) ; ces routes permettent seulement de le voir,
// d'obtenir une énigme (usage unique, 5 min) et d'y répondre. Rien ici ne peut lever une
// suspension ni créditer des clics. Mode Observation : aucun état n'est renvoyé au joueur.

const _int = v => (Number.isSafeInteger(v) && v >= 0 ? v : null);

/** GET /api/me/antibot — état courant (F5, second appareil) ; null si rien à afficher. */
app.get('/api/me/antibot', (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, antibot: antibotResponses.playerStatus(req.session.userId, { config: getAdminConfig() }) });
  } catch (err) { console.error('[GET /api/me/antibot]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * POST /api/me/antibot/ext { results } — signatures d'extensions vérifiées au chargement du jeu (#92).
 * Seules les signatures activées pour ce joueur sont lues ; réponse détaillée pour un compte de test
 * uniquement. `source: 'recheck'` : nouvelle vérification demandée depuis la fenêtre de blocage (journal
 * de reprise). `blocked` : signatures qui bloquent le minage manuel. Jamais de sanction ici.
 */
app.post('/api/me/antibot/ext', limit.play, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const source = req.body?.source === 'recheck' ? 'recheck' : 'load';
    const r = extensionSignatures.record(req.session.userId, req.body?.results, { config: getAdminConfig(), source, ip: req.ip });
    res.json({ ok: true, blocked: r.blocked, ...(r.feedback ? { test: r.feedback } : {}) });
  } catch (err) { console.error('[POST /api/me/antibot/ext]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/me/antibot/seen { challengeId, manualClicks } — le défi est affiché (relevé du compteur). */
app.post('/api/me/antibot/seen', limit.play, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { challengeId, manualClicks } = req.body ?? {};
    if (!Number.isSafeInteger(challengeId)) return res.status(400).json({ error: 'challengeId invalide.' });
    res.json({ ok: antibotResponses.markSeen(req.session.userId, challengeId, { manualClicks: _int(manualClicks) }) });
  } catch (err) { console.error('[POST /api/me/antibot/seen]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/me/antibot/puzzle { challengeId, kind: grid|text } — nouvelle énigme (relance plafonnée). */
app.post('/api/me/antibot/puzzle', limit.play, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { challengeId, kind } = req.body ?? {};
    if (!Number.isSafeInteger(challengeId)) return res.status(400).json({ error: 'challengeId invalide.' });
    const p = antibotResponses.newPuzzle(req.session.userId, challengeId, { kind: kind === 'text' ? 'text' : 'grid', config: getAdminConfig() });
    if (p.error === 'no_challenge') return res.status(404).json({ error: 'Aucun défi en attente.', code: p.error });
    if (p.error) return res.status(429).json({ error: 'Trop d\'énigmes demandées, réessayez plus tard.', code: p.error, retryAt: p.retryAt });
    res.json({ ok: true, puzzle: p });
  } catch (err) { console.error('[POST /api/me/antibot/puzzle]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/me/antibot/answer { challengeId, puzzleId, answer, manualClicks, manualBlocks } */
app.post('/api/me/antibot/answer', limit.play, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { challengeId, puzzleId, answer, manualClicks, manualBlocks } = req.body ?? {};
    if (!Number.isSafeInteger(challengeId) || typeof puzzleId !== 'string' || !/^[0-9a-f]{32}$/.test(puzzleId)
      || (typeof answer !== 'string' && typeof answer !== 'number')) {
      return res.status(400).json({ error: 'Réponse invalide.' });
    }
    const config = getAdminConfig();
    const r = antibotResponses.answer(req.session.userId, challengeId, puzzleId, String(answer), {
      manualClicks: _int(manualClicks), manualBlocks: _int(manualBlocks), config, ip: req.ip });
    if (r.reason === 'no_challenge') return res.status(404).json({ error: 'Aucun défi en attente.', code: r.reason });
    res.json({ ok: true, solved: r.solved, reason: r.reason ?? null,
      antibot: antibotResponses.playerStatus(req.session.userId, { config }) });
  } catch (err) { console.error('[POST /api/me/antibot/answer]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Session de jeu unique (#35) ───────────────────────────────────────────────

const NOT_CONTROLLER = { error: 'Partie ouverte sur un autre appareil.', notController: true };
/** Refus d'écriture : `adminReset` si la main a été reprise par un reset/restauration admin (#75). */
function notControllerBody(userId) {
  return testRuns.isResetController(userId)
    ? { error: 'Progression réinitialisée par l\'administrateur.', notController: true, adminReset: true }
    : NOT_CONTROLLER;
}

/** Valide la session et le controllerId ; renvoie l'id ou null (réponse déjà envoyée). */
function playRequest(req, res) {
  if (!req.session.userId) { res.status(401).json({ error: 'Non connecté.' }); return null; }
  const { controllerId } = req.body ?? {};
  if (!playSession.isValidControllerId(controllerId)) { res.status(400).json({ error: 'Champ "controllerId" invalide.' }); return null; }
  return controllerId;
}

/**
 * POST /api/me/play/claim
 * Body : { controllerId, onlyIfFree?: boolean }
 * Cette page devient le seul contrôleur du compte (les autres onglets et appareils ne peuvent
 * plus miner ni sauvegarder). `onlyIfFree` : uniquement si personne ne joue (bail expiré).
 * Retourne { ok, epoch, previousActive, save } — `save` = sauvegarde serveur à reprendre.
 */
app.post('/api/me/play/claim', limit.play, (req, res) => {
  try {
    const controllerId = playRequest(req, res);
    if (!controllerId) return;
    // Auto-Dig pendant l'absence (#132) : lu AVANT la prise de main (signe de vie de l'ancienne page), crédité une fois
    const onlyIfFree = req.body.onlyIfFree === true;
    const ctl = playSession.getController(req.session.userId);
    const takeover = !ctl || ctl.controller_id !== controllerId;
    const result = playSession.claim(req.session.userId, controllerId, { onlyIfFree });
    if (!result.ok) return res.status(409).json({ ...NOT_CONTROLLER, epoch: result.epoch });
    const offlineMaterials = takeover && !result.previousActive ? autodigOffline.onClaim(req.session.userId, controllerId, { prev: ctl }) : null;
    res.json({ ...result, save: savePayload(getUserSave(req.session.userId), req.session.userId), ...(offlineMaterials ? { offlineMaterials } : {}) });
  } catch (err) {
    console.error('[POST /api/me/play/claim]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/me/play/heartbeat
 * Body : { controllerId } → { active, canResume?, epoch }
 * Signal de présence du contrôleur actif ; une autre page apprend ainsi qu'elle a perdu la main.
 */
app.post('/api/me/play/heartbeat', limit.play, (req, res) => {
  try {
    const controllerId = playRequest(req, res);
    if (!controllerId) return;
    const hb = playSession.heartbeat(req.session.userId, controllerId);
    if (!hb.active && testRuns.isResetController(req.session.userId)) hb.adminReset = true;
    res.json(hb);
  } catch (err) {
    console.error('[POST /api/me/play/heartbeat]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Routes saisons (publiques) ────────────────────────────────────────────────

/**
 * GET /api/seasons/current
 * Saison active + config + rang global + rang intraligue du joueur connecté.
 */
app.get('/api/seasons/current', (req, res) => {
  try {
    const userId = req.session.userId ?? null;
    res.json(buildCurrentSeasonResponse(userId));
  } catch (err) {
    console.error('[GET /api/seasons/current]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/seasons/archive?page=1
 * Archives de l'onglet Saison (#117) : saisons closes, une ligne compacte chacune, place officielle
 * (classement figé) du joueur connecté. Lecture seule, paginée, chargée à la demande.
 */
app.get('/api/seasons/archive', (req, res) => {
  try {
    const page = intParam(req.query.page, { def: 1, min: 1 });
    res.json(seasonArchive.list({ page, userId: req.session.userId ?? null }));
  } catch (err) {
    console.error('[GET /api/seasons/archive]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/seasons/active/leaderboard?page=1[&league=<leagueId>]
 * Classement de la saison active (global si pas de ?league, intraligue sinon).
 * DOIT être défini avant /api/seasons/:id/leaderboard pour ne pas matcher "active" comme ID.
 */
app.get('/api/seasons/active/leaderboard', (req, res) => {
  try {
    const page     = intParam(req.query.page, { def: 1, min: 1 });
    const leagueId = req.query.league ? parseInt(req.query.league, 10) : null;
    if (req.query.league && isNaN(leagueId)) {
      return res.status(400).json({ error: 'Paramètre league invalide.' });
    }
    const result = buildActiveSeasonLeaderboard(leagueId, page);
    if (!result) return res.status(404).json({ error: 'Aucune saison active.' });
    res.json(result);
  } catch (err) {
    console.error('[GET /api/seasons/active/leaderboard]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/seasons/:seasonId/leagues/:leagueId/leaderboard?page=1
 * Classement intraligue paginé.
 * Règles : au moins un bloc manuel validé, tri aux blocs manuels validés (db RANK_ORDER, #73).
 * auto_blocks jamais utilisé pour le tri.
 */
app.get('/api/seasons/:seasonId/leagues/:leagueId/leaderboard', (req, res) => {
  try {
    const seasonId = parseInt(req.params.seasonId, 10);
    const leagueId = parseInt(req.params.leagueId, 10);
    const page     = intParam(req.query.page, { def: 1, min: 1 });
    if (isNaN(seasonId) || isNaN(leagueId)) {
      return res.status(400).json({ error: 'IDs invalides.' });
    }
    res.json(buildLeagueLeaderboard(seasonId, leagueId, page));
  } catch (err) {
    console.error('[GET /api/seasons/:seasonId/leagues/:leagueId/leaderboard]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/seasons/:id/leaderboard?page=1
 * Classement global paginé d'une saison (rétrocompat + nouvelles métadonnées).
 */
app.get('/api/seasons/:id/leaderboard', (req, res) => {
  try {
    const seasonId = parseInt(req.params.id, 10);
    const page     = intParam(req.query.page, { def: 1, min: 1 });
    if (isNaN(seasonId)) return res.status(400).json({ error: 'ID saison invalide.' });
    // rétrocompat : enveloppe { leaderboard: [...] } conservée
    const result = buildGlobalLeaderboard(seasonId, page);
    res.json({ leaderboard: result.leaderboard, page: result.page, total: result.total, totalPages: result.totalPages });
  } catch (err) {
    console.error('[GET /api/seasons/:id/leaderboard]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/seasons/:id/standings?page=1   (:id = identifiant de saison ou « last »)
 * Classement figé à la clôture (#29) : rang au mérite, éligibilité, empreinte de l'instantané.
 * `me` : la ligne du joueur connecté s'il a participé. 404 tant que la saison n'est pas figée.
 */
app.get('/api/seasons/:id/standings', (req, res) => {
  try {
    const ref  = req.params.id === 'last' ? 'last' : intParam(req.params.id, { def: NaN, min: 1 });
    if (ref !== 'last' && !Number.isInteger(ref)) return res.status(400).json({ error: 'ID saison invalide.' });
    const page = intParam(req.query.page, { def: 1, min: 1 });
    const result = standings.buildStandings(ref, { page, userId: req.session.userId ?? null });
    if (!result) return res.status(404).json({ error: 'Classement figé indisponible pour cette saison.' });
    res.json(result);
  } catch (err) {
    console.error('[GET /api/seasons/:id/standings]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Fiche publique d'un joueur (#107) ─────────────────────────────────────────

/**
 * GET /api/players/:id/profile
 * Fiche publique ouverte depuis le classement (identifiant stable de la ligne : un changement de pseudo
 * ne casse pas le lien). Liste blanche de champs (server/publicProfile.js) : jamais d'e-mail, de solde,
 * de compte lié, de statut anti-bot ni de sauvegarde brute. `self` : c'est la fiche du visiteur.
 */
app.get('/api/players/:id/profile', limit.profile, (req, res) => {
  try {
    const id = /^\d{1,12}$/.test(String(req.params.id)) ? Number(req.params.id) : NaN;
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Identifiant de joueur invalide.' });
    const profile = publicProfile.build(id);
    if (!profile) return res.status(404).json({ error: 'Joueur introuvable.', code: 'not_found' });
    res.set('Cache-Control', 'private, max-age=30');
    res.json({ profile: { ...profile, self: req.session.userId === id } });
  } catch (err) {
    console.error('[GET /api/players/:id/profile]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Points de récompense saisonniers (#33) ───────────────────────────────────

function pointsRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof rewardPoints.PointsError || err instanceof contest.ContestError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Barème public et mode (simulation : points calculés, jamais crédités).
app.get('/api/points/scale', pointsRoute('GET /api/points/scale', () => rewardPoints.publicScale()));

// Portefeuille du joueur connecté : solde, historique, attributions, récompense potentielle.
app.get('/api/points/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
  pointsRoute('GET /api/points/me', r => rewardPoints.buildPlayerSummary(r.session.userId))(req, res);
});

// ── Publicité (#45) : désactivée par défaut, domaine officiel seulement ─────────

// Domaine public officiel (canonical, robots, ads.txt) ; l'adresse alternative reste
// accessible telle quelle, sans redirection (décision du propriétaire, #45).
const CANONICAL_HOST = ads.normalizeHost(process.env.CANONICAL_HOST || 'dig.lodygames.com');

function adsRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof ads.AdError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

function pickaxeRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof pickaxeCharges.PickaxeError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Pioche à charges (#71) : configuration effective pour ce joueur ({ enabled: false } tant que le drapeau est OFF).
app.get('/api/pickaxe/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  pickaxeRoute('GET /api/pickaxe/config', r => pickaxeCharges.publicConfig(r.session.userId ?? null))(req, res);
});

// Configuration lue par le jeu : emplacements actifs pour CE domaine (jamais de clé de régie).
app.get('/api/ads/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  adsRoute('GET /api/ads/config', r => ads.publicConfig(r.hostname, { userId: r.session.userId }))(req, res);
});

// Document d'un emplacement, chargé UNIQUEMENT dans une iframe sandbox (origine opaque).
app.get('/ads/frame/:slot', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  let doc = null;
  try { doc = ads.frameDocument(req.params.slot, req.hostname); }
  catch (err) { console.error('[GET /ads/frame]', err); }
  if (!doc) return res.status(404).type('text/plain').send('');
  res.setHeader('Content-Security-Policy', doc.csp);
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=()');
  res.type('html').send(doc.html);
});

app.get('/ads.txt', (req, res) => {
  let txt = null;
  try { txt = ads.adsTxt(req.hostname); } catch (err) { console.error('[GET /ads.txt]', err); }
  if (!txt) return res.status(404).type('text/plain').send('');
  res.setHeader('Cache-Control', 'no-cache');
  res.type('text/plain').send(txt);
});

app.get('/robots.txt', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.type('text/plain').send(ads.robotsTxt(req.hostname, CANONICAL_HOST));
});

app.get('/legal/confidentialite', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(legal.privacyPage(req.hostname, CANONICAL_HOST));
  } catch (err) { console.error('[GET /legal/confidentialite]', err); res.status(500).type('text/plain').send('Erreur serveur.'); }
});

// ── Boutique de cadeaux (#34) ────────────────────────────────────────────────

function shopRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof shop.ShopError || err instanceof rewardPoints.PointsError || err instanceof contest.ContestError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

function requireUser(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
  next();
}

// Catalogue public : articles visibles, coût, stock, disponibilité (« bientôt » pour le réel).
app.get('/api/shop', shopRoute('GET /api/shop', () => shop.publicCatalog()));

// Solde et commandes du joueur connecté.
app.get('/api/shop/me', requireUser, shopRoute('GET /api/shop/me', req => shop.buildPlayerView(req.session.userId)));

// Échange : { itemId, requestId } — requestId généré par le client, réutilisé en cas de renvoi.
app.post('/api/shop/orders', limit.shop, requireUser, shopRoute('POST /api/shop/orders', req =>
  shop.placeOrder(req.session.userId, Number(req.body?.itemId), req.body?.requestId)));

// Annulation par le joueur d'une commande encore en attente (points remboursés).
app.post('/api/shop/orders/:id/cancel', limit.shop, requireUser, shopRoute('POST /api/shop/orders/:id/cancel', req =>
  shop.cancelByPlayer(req.session.userId, Number(req.params.id))));

// Catalogue de blocs publié (#37) : lu par le jeu au démarrage (types désactivés compris).
app.get('/api/blocks/catalog', (req, res) => {
  try { res.set('Cache-Control', 'no-cache'); res.json(blockCatalog.publicCatalog({ format: req.query.format === '2' ? 2 : 1 })); }
  catch (err) { console.error('[GET /api/blocks/catalog]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Catalogue de reliques publié (#64) : lu par le jeu au démarrage (reliques archivées comprises).
app.get('/api/relics/catalog', (req, res) => {
  try { res.set('Cache-Control', 'no-cache'); res.json(relicCatalog.publicCatalog()); }
  catch (err) { console.error('[GET /api/relics/catalog]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Barème et suspensions des améliorations (#69) : relus par le jeu au démarrage puis chaque minute.
app.get('/api/upgrades/catalog', (req, res) => {
  try { res.set('Cache-Control', 'no-cache'); res.json(upgradeCatalog.publicCatalog()); }
  catch (err) { console.error('[GET /api/upgrades/catalog]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Confirmation d'un achat payé en gemmes (#69) : { id, level, gems, version } → 200 si le prix est
// celui de la version publiée (celle que débite le registre #49), sinon 409 + barème à jour. Le jeu
// ne débite les gemmes qu'après ce feu vert : jamais au prix d'un barème périmé.
app.post('/api/upgrades/purchase-check', limit.shop, (req, res) => {
  try {
    const r = upgradeCatalog.checkPurchase(req.body ?? {});
    res.status(r.ok ? 200 : 409).json(r);
  } catch (err) {
    if (err instanceof upgradeCatalog.CatalogError) return res.status(err.status).json({ error: err.message });
    console.error('[POST /api/upgrades/purchase-check]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

function catalogRoute(label, fn) {
  return async (req, res) => {
    try { res.json(await fn(req)); }
    catch (err) {
      if (err instanceof blockCatalog.CatalogError || err instanceof blockAi.AiError || err instanceof relicCatalog.CatalogError
        || err instanceof missionCatalog.CatalogError || err instanceof upgradeCatalog.CatalogError) {
        return res.status(err.status).json({ error: err.message, details: err.details });
      }
      if (err instanceof rewardTables.RewardError) return res.status(err.status).json({ error: err.message, details: err.details });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Images de blocs créées dans le panel (#37) : stockées dans la base, URL persistante et immuable.
app.get('/media/blocks/:file', (req, res) => {
  const m = /^([a-f0-9]{16})\.webp$/.exec(String(req.params.file));
  const img = m && blockAi.getImage(m[1]);
  if (!img) return res.status(404).end();
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(img.bytes);
});

// Collections saisonnières publiées (#39) : séries, objets, fiches, saisons référencées.
app.get('/api/collections/catalog', (_req, res) => {
  try { res.set('Cache-Control', 'no-cache'); res.json(collectionCatalog.publicCatalog()); }
  catch (err) { console.error('[GET /api/collections/catalog]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Images téléversées depuis le panel (#39) : contenu adressé par empreinte, donc immuable.
app.get('/api/collections/images/:file', (req, res) => {
  const m = /^([0-9a-f]{64})\.(png|jpg|webp)$/.exec(String(req.params.file));
  const img = m && collectionCatalog.getImage(m[1], m[2]);
  if (!img) return res.status(404).end();
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(img.data);
});

function collectionRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof collectionCatalog.CatalogError || err instanceof collectionAi.CollectionAiError || err instanceof collectionPity.PityError) {
        return res.status(err.status).json({ error: err.message, details: err.details });
      }
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Badges et succès du joueur connecté (#38) : obtenus, à obtenir, progression.
app.get('/api/me/badges', (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.set('Cache-Control', 'no-store');
    res.json(badges.playerView(req.session.userId));
  } catch (err) { console.error('[GET /api/me/badges]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Accusé d'affichage des notifications de déblocage (recette #38-E) : plus renvoyées ensuite.
app.post('/api/me/badges/seen', limit.save, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, marked: badges.markNotified(req.session.userId, req.body?.ids) });
  } catch (err) { console.error('[POST /api/me/badges/seen]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Badges épinglés (favoris, 3 au plus, badges obtenus seulement) : mis en avant dans le Profil.
app.post('/api/me/badges/pin', limit.save, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, ...badges.setPinned(req.session.userId, req.body?.id, req.body?.pinned === true) });
  } catch (err) {
    if (err instanceof badges.BadgeError) return res.status(err.status).json({ error: err.message, details: err.details });
    console.error('[POST /api/me/badges/pin]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

function badgeRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof badges.BadgeError || err instanceof badgeAi.BadgeAiError) return res.status(err.status).json({ error: err.message, details: err.details });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// ── Middleware admin ──────────────────────────────────────────────────────────

// Accès admin : clé en en-tête Authorization (scripts, tests) OU session admin du panel (cookie
// HttpOnly à durée limitée + en-tête X-Dig-Admin, #57 recette du 03/11). La clé n'est jamais
// conservée par le navigateur.
const ADMIN_FP = ADMIN_SECRET ? adminSession.secretFingerprint(ADMIN_SECRET, SESSION_SECRET) : null;

function adminAuth(req) {
  if (!ADMIN_SECRET) return null;
  if (req.headers['authorization']) {
    return security.isValidBearer(req.headers['authorization'], ADMIN_SECRET) ? { via: 'key' } : null;
  }
  if (req.headers[adminSession.HEADER] !== '1') return null;
  const s = adminSession.check(adminSession.readCookie(req), ADMIN_FP);
  return s ? { via: 'session', ...s } : null;
}

function requireAdmin(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (!ADMIN_SECRET) return res.status(503).json({ error: 'Panel admin non configuré (ADMIN_SECRET manquant ou trop court).' });
  const auth = adminAuth(req);
  if (!auth) return res.status(401).json({ error: 'Accès refusé.', code: 'admin_auth' });
  req.adminVia = auth.via;
  next();
}

// Journal d'audit admin (#25, lot A) : toute action admin qui modifie quelque chose
// (POST/PUT/DELETE authentifié) est tracée dans security_events — route, statut, champs
// envoyés (noms seulement ; les valeurs de config sont tracées par PUT /api/admin/config).
app.use('/api/admin', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => {
    if (!req.adminVia) return;
    try {
      const fields = req.body && typeof req.body === 'object' ? Object.keys(req.body).slice(0, 20) : [];
      antibot.logSecurityEvent('admin_action', {
        details: { method: req.method, path: req.originalUrl.slice(0, 200), status: res.statusCode, fields, via: req.adminVia },
        ip: req.ip,
      });
    } catch (err) { console.error('[antibot] audit admin', err.message); }
  });
  next();
});

// ── Session du panel admin (#57) ──────────────────────────────────────────────
// POST : la clé saisie (en-tête Authorization, une seule fois) ouvre une session admin limitée dans
// le temps ; GET : état de la session (rechargement de la page) ; DELETE : déconnexion de cette
// session ; POST /revoke-all : déconnecte toutes les sessions admin, y compris celle-ci.
function adminCookieSecure(req) {
  const v = security.cookieSecure();
  return v === 'auto' ? req.secure : v;
}

app.post('/api/admin/session', limit.login, (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!ADMIN_SECRET) return res.status(503).json({ error: 'Panel admin non configuré (ADMIN_SECRET manquant ou trop court).' });
  if (!security.isValidBearer(req.headers['authorization'], ADMIN_SECRET)) {
    try { antibot.logSecurityEvent('admin_login_failed', { ip: req.ip }); } catch (_) {}
    return res.status(401).json({ error: 'Clé incorrecte.' });
  }
  try {
    const s = adminSession.create(ADMIN_FP);
    res.cookie(adminSession.COOKIE, s.token, { ...adminSession.cookieOptions(adminCookieSecure(req)), maxAge: adminSession.MAX_AGE_MS });
    try { antibot.logSecurityEvent('admin_login', { ip: req.ip }); } catch (_) {}
    res.json({ ok: true, expiresAt: new Date(Math.min(s.expiresAt, Date.now() + adminSession.IDLE_MS)).toISOString(), idleMinutes: adminSession.IDLE_MS / 60000 });
  } catch (err) { console.error('[POST /api/admin/session]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.get('/api/admin/session', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!ADMIN_SECRET) return res.status(503).json({ error: 'Panel admin non configuré (ADMIN_SECRET manquant ou trop court).' });
  const auth = adminAuth(req);
  if (!auth) return res.status(401).json({ error: 'Session admin absente ou expirée.', code: 'admin_auth' });
  res.json({ ok: true, via: auth.via, expiresAt: auth.expiresAt ? new Date(auth.expiresAt).toISOString() : null, idleMinutes: adminSession.IDLE_MS / 60000 });
});

app.delete('/api/admin/session', (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { adminSession.revoke(adminSession.readCookie(req)); }
  catch (err) { console.error('[DELETE /api/admin/session]', err); }
  res.clearCookie(adminSession.COOKIE, adminSession.cookieOptions(adminCookieSecure(req)));
  res.json({ ok: true });
});

app.post('/api/admin/session/revoke-all', requireAdmin, (req, res) => {
  try {
    const n = adminSession.revokeAll();
    res.clearCookie(adminSession.COOKIE, adminSession.cookieOptions(adminCookieSecure(req)));
    res.json({ ok: true, revoked: n });
  } catch (err) { console.error('[POST /api/admin/session/revoke-all]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Routes admin ──────────────────────────────────────────────────────────────

app.get('/api/admin/seasons', requireAdmin, (req, res) => {
  try {
    // Thème affiché aux joueurs (#48) : facultatif, une panne du module ne masque pas la liste
    let themes = {};
    try { themes = seasonThemes.themesBySeason(); } catch (err) { console.error('[GET /api/admin/seasons] thèmes', err.message); }
    res.json({ seasons: getAllSeasons().map(s => ({ ...s, theme: themes[s.id] ?? null })) });
  } catch (err) { console.error('[GET /api/admin/seasons]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * GET /api/admin/seasons/active/summary
 * Résumé complet de la saison active : données saison + joueurs actifs + ligues avec stats.
 * DOIT être avant /api/admin/seasons/:id pour éviter le conflit de route.
 */
app.get('/api/admin/seasons/active/summary', requireAdmin, (req, res) => {
  try {
    const season = getActiveSeason();
    if (!season) return res.status(404).json({ error: 'Aucune saison active.' });
    const activePlayers = countSeasonActivePlayers(season.id);
    const leagues       = getAllLeaguesWithStats(season.id);
    res.json({ season, activePlayers, leagues });
  } catch (err) {
    console.error('[GET /api/admin/seasons/active/summary]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Date de fin configurable de la saison active (#44) ────────────────────────
// Aperçu → confirmation (nom exact de la saison + fin actuelle attendue) → programmation ;
// annulation tant que l'échéance n'est pas atteinte. La clôture reste celle du planificateur.
function seasonEndRoute(label, handler) {
  return (req, res) => {
    try { res.json(handler(req)); }
    catch (err) {
      if (err instanceof seasonEnd.SeasonEndError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
const optSeasonId = v => (v == null || v === '' ? null : intParam(v, { def: NaN, min: 1 }));
app.get('/api/admin/seasons/active/end', requireAdmin, seasonEndRoute('GET /api/admin/seasons/active/end',
  () => seasonEnd.state()));
app.post('/api/admin/seasons/active/end/preview', requireAdmin, seasonEndRoute('POST /api/admin/seasons/active/end/preview',
  req => seasonEnd.preview(optSeasonId(req.body?.seasonId), seasonEnd.parseRequestedEnd(req.body))));
app.put('/api/admin/seasons/active/end', requireAdmin, seasonEndRoute('PUT /api/admin/seasons/active/end',
  req => seasonEnd.setEnd(optSeasonId(req.body?.seasonId), seasonEnd.parseRequestedEnd(req.body), {
    confirm: req.body?.confirm, expectedEndAt: req.body?.expectedEndAt, reason: req.body?.reason,
  })));
app.delete('/api/admin/seasons/active/end', requireAdmin, seasonEndRoute('DELETE /api/admin/seasons/active/end',
  req => seasonEnd.cancel(optSeasonId(req.body?.seasonId), { expectedEndAt: req.body?.expectedEndAt, reason: req.body?.reason })));

const SEASON_STATUSES = ['scheduled', 'active', 'closed', 'archived'];

/** Erreur SQLite de l'index « une seule saison active » (#16). */
const isOneActiveViolation = err => err?.code === 'SQLITE_CONSTRAINT_UNIQUE' && /seasons\.status/.test(err.message);

/**
 * POST /api/admin/seasons — dates normalisées en UTC "YYYY-MM-DD HH:MM:SS" (#16).
 * Début futur → saison 'scheduled', activée par la rotation à sa date ; sinon 'active',
 * refusé (409) si une saison est déjà active.
 */
app.post('/api/admin/seasons', requireAdmin, (req, res) => {
  try {
    const { name, start_at, end_at } = req.body ?? {};
    if (!name || !start_at || !end_at) return res.status(400).json({ error: 'Champs name, start_at, end_at requis.' });
    const start = normalizeDate(start_at), end = normalizeDate(end_at);
    if (!start || !end) return res.status(400).json({ error: 'Dates invalides (format attendu : YYYY-MM-DD HH:MM:SS, UTC).' });
    if (end <= start)   return res.status(400).json({ error: 'end_at doit être postérieur à start_at.' });
    const status = parseUtc(start) > new Date() ? 'scheduled' : 'active';
    if (status === 'active' && getActiveSeason()) {
      return res.status(409).json({ error: 'Une saison est déjà active : clôturez-la ou programmez une date de début future.' });
    }
    const season = createSeason(String(name), start, end, status);
    res.json({ season });
  } catch (err) {
    if (isOneActiveViolation(err)) return res.status(409).json({ error: 'Une saison est déjà active.' });
    console.error('[POST /api/admin/seasons]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

app.put('/api/admin/seasons/:id', requireAdmin, (req, res) => {
  try {
    const id     = parseInt(req.params.id, 10);
    const before = Number.isInteger(id) ? getSeasonById(id) : null;
    if (!before) return res.status(404).json({ error: 'Saison introuvable.' });
    const fields = {};
    const { name, start_at, end_at, status } = req.body ?? {};
    if (name)     fields.name     = String(name);
    if (start_at) fields.start_at = normalizeDate(start_at);
    if (end_at)   fields.end_at   = normalizeDate(end_at);
    if (status)   fields.status   = status;
    if (!Object.keys(fields).length) return res.status(400).json({ error: 'Aucun champ à modifier.' });
    if (fields.start_at === null || fields.end_at === null) {
      return res.status(400).json({ error: 'Dates invalides (format attendu : YYYY-MM-DD HH:MM:SS, UTC).' });
    }
    if (status && !SEASON_STATUSES.includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
    // Fin de la saison active : uniquement via la route dédiée (aperçu, confirmation, audit — #44)
    if (before.status === 'active' && fields.end_at && status !== 'closed') {
      return res.status(409).json({ error: 'Fin de la saison active : utilisez « Date de fin » (PUT /api/admin/seasons/active/end).' });
    }
    if ((fields.end_at ?? normalizeDate(before.end_at)) <= (fields.start_at ?? normalizeDate(before.start_at))) {
      return res.status(400).json({ error: 'end_at doit être postérieur à start_at.' });
    }
    if (status === 'closed' && before.status === 'active') {
      // Clôture manuelle sans promotion : la saison s'arrête maintenant, la rotation ouvre la
      // suivante à la seconde suivante (pas de trou jusqu'à l'ancienne date de fin) — #16
      const now = new Date(), plannedEnd = parseUtc(fields.end_at ?? before.end_at);
      if (!fields.end_at || !plannedEnd || plannedEnd > now) {
        fields.end_at = normalizeDate(!plannedEnd || plannedEnd > now ? endBefore(now) : plannedEnd);
      }
      fields.closed_at = normalizeDate(now);
    }
    const active = getActiveSeason();
    if (status === 'active' && active && active.id !== id) return res.status(409).json({ error: 'Une autre saison est déjà active.' });
    const season = updateSeason(id, fields);
    // Clôture manuelle : le classement est figé tout de suite (#29) ; en cas d'échec, le
    // planificateur retente chaque minute.
    if (status === 'closed' && before.status === 'active') {
      try { standings.freezeSeasonStandings(id, { source: 'admin_close' }); }
      catch (err) { console.error('[PUT /api/admin/seasons/:id] classement figé', err.message); }
    }
    res.json({ season });
  } catch (err) {
    if (isOneActiveViolation(err)) return res.status(409).json({ error: 'Une autre saison est déjà active.' });
    console.error('[PUT /api/admin/seasons/:id]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/admin/seasons/:id/close
 * Clôture manuellement une saison active : applique les promotions, crée la saison suivante.
 * Protection intégrée : échoue si la saison n'est pas active (évite la double clôture).
 *
 * Body optionnel : {} (aucun champ requis — toute la logique vient de la config DB)
 *
 * Réponse :
 *   { closedSeason, newSeason, report: [{ leagueId, leagueName, activePlayers, promoted, promotedUsers }] }
 */
app.post('/api/admin/seasons/:id/close', requireAdmin, (req, res) => {
  try {
    const seasonId = parseInt(req.params.id, 10);
    if (isNaN(seasonId)) return res.status(400).json({ error: 'ID saison invalide.' });
    const result = closeActiveSeason(seasonId);
    res.json(result);
  } catch (err) {
    // Erreurs métier (double-clôture, saison introuvable) → 409 ; autres → 500
    const status = err.message.includes('introuvable') ? 404
                 : err.message.includes('déjà')        ? 409
                 : 500;
    console.error('[POST /api/admin/seasons/:id/close]', err.message);
    res.status(status).json({ error: err.message });
  }
});

// Classement figé complet d'une saison (#29) : audit (niveau de risque, blocs bruts) et
// vérification des empreintes (lignes, instantané, chaîne).
app.get('/api/admin/seasons/:id/standings', requireAdmin, (req, res) => {
  try {
    const seasonId = intParam(req.params.id, { def: NaN, min: 1 });
    if (!Number.isInteger(seasonId)) return res.status(400).json({ error: 'ID saison invalide.' });
    const result = standings.buildStandings(seasonId, { admin: true });
    if (!result) return res.status(404).json({ error: 'Classement figé indisponible pour cette saison.' });
    res.json(result);
  } catch (err) { console.error('[GET /api/admin/seasons/:id/standings]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Concours au mérite (#30) ──────────────────────────────────────────────────
// Réglages, aperçu, attribution (aucun tirage), suivi des gagnants et journal. Cadeaux réels
// verrouillés tant que CONTEST_REAL_PRIZES ≠ « on ». Aucun e-mail ni code dans les journaux.

/** Exécute un handler du concours : ContestError → statut et message, autre erreur → 500. */
function contestRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof contest.ContestError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err.message);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

function idParam(value, what) {
  const id = intParam(value, { def: NaN, min: 1 });
  if (!Number.isInteger(id)) throw new contest.ContestError(400, `ID ${what} invalide.`);
  return id;
}

app.get('/api/admin/contest', requireAdmin, contestRoute('GET /api/admin/contest', () => ({
  settings: contest.getSettings(), seasons: contest.listSeasons(),
  statuses: contest.STATUSES, transitions: contest.TRANSITIONS,
})));

app.put('/api/admin/contest/settings', requireAdmin, contestRoute('PUT /api/admin/contest/settings',
  req => ({ settings: contest.updateSettings(req.body) })));

app.get('/api/admin/contest/seasons/:id/preview', requireAdmin, contestRoute('GET /api/admin/contest/seasons/:id/preview',
  req => contest.preview(idParam(req.params.id, 'saison'), { mode: req.query.mode === 'real' ? 'real' : 'simulation' })));

app.post('/api/admin/contest/seasons/:id/attribute', requireAdmin, contestRoute('POST /api/admin/contest/seasons/:id/attribute',
  req => ({ winners: contest.attribute(idParam(req.params.id, 'saison'), { mode: req.body?.mode === 'real' ? 'real' : 'simulation' }) })));

app.post('/api/admin/contest/seasons/:id/exclusions', requireAdmin, contestRoute('POST /api/admin/contest/seasons/:id/exclusions',
  req => { contest.setExclusion(idParam(req.params.id, 'saison'), idParam(req.body?.userId, 'joueur'), req.body?.reason); return { ok: true }; }));

app.delete('/api/admin/contest/seasons/:id/exclusions/:userId', requireAdmin, contestRoute('DELETE /api/admin/contest/seasons/:id/exclusions/:userId',
  req => { contest.removeExclusion(idParam(req.params.id, 'saison'), idParam(req.params.userId, 'joueur')); return { ok: true }; }));

app.get('/api/admin/contest/winners', requireAdmin, contestRoute('GET /api/admin/contest/winners', req => ({
  winners: contest.listWinners({
    mode:   contest.MODES.includes(req.query.mode) ? req.query.mode : null,
    status: contest.STATUSES.includes(req.query.status) ? req.query.status : null,
  }),
})));

app.post('/api/admin/contest/winners/:id/status', requireAdmin, contestRoute('POST /api/admin/contest/winners/:id/status',
  req => ({ winner: contest.transition(idParam(req.params.id, 'gagnant'), req.body?.status, req.body?.note) })));

// Coordonnées du gagnant : POST (jamais en cache ni dans un historique d'URL), consultation journalisée.
app.post('/api/admin/contest/winners/:id/contact', requireAdmin, contestRoute('POST /api/admin/contest/winners/:id/contact',
  req => contest.contact(idParam(req.params.id, 'gagnant'))));

app.get('/api/admin/contest/audit', requireAdmin, contestRoute('GET /api/admin/contest/audit', req => contest.listAudit({
  limit:    intParam(req.query.limit,  { def: 100, min: 1, max: 500 }),
  offset:   intParam(req.query.offset, { def: 0,   min: 0 }),
  winnerId: req.query.winnerId ? intParam(req.query.winnerId, { def: 0, min: 0 }) || null : null,
})));

// Points de récompense (#33) : réglages, barème versionné, mode, attributions, ajustements.
// ── Badges honorifiques (#38) : création, modification, statut, aperçu, journal ──
app.get('/api/admin/badges', requireAdmin, badgeRoute('GET /api/admin/badges', () => badges.adminSummary()));
app.post('/api/admin/badges', requireAdmin, badgeRoute('POST /api/admin/badges', req => ({ badge: badges.createBadge(req.body) })));
app.post('/api/admin/badges/preview', requireAdmin, badgeRoute('POST /api/admin/badges/preview', req => badges.previewBadge(req.body)));
app.get('/api/admin/badges/audit', requireAdmin, badgeRoute('GET /api/admin/badges/audit', req => ({ entries: badges.listAudit({ limit: req.query.limit }) })));
app.put('/api/admin/badges/:id', requireAdmin, badgeRoute('PUT /api/admin/badges/:id', req => ({ badge: badges.updateBadge(String(req.params.id), req.body) })));
app.post('/api/admin/badges/:id/status', requireAdmin, badgeRoute('POST /api/admin/badges/:id/status', req => ({ badge: badges.setStatus(String(req.params.id), req.body?.status) })));

// Création de badges assistée par IA (#38, 31/10) : proposition texte en arrière-plan → corrections →
// badge DÉSACTIVÉ (jamais activé ici) ; critères limités aux métriques suivies ; image dans l'atelier (#40).
app.get('/api/admin/badges/ai', requireAdmin, badgeRoute('GET /api/admin/badges/ai',
  () => ({ status: blockAi.status(), proposals: badgeAi.listProposals(), metrics: badgeAi.METRICS })));
app.post('/api/admin/badges/ai/proposals', requireAdmin, badgeRoute('POST /api/admin/badges/ai/proposals',
  req => ({ proposal: badgeAi.startProposal({ concept: req.body?.concept }).proposal })));
app.get('/api/admin/badges/ai/proposals/:id', requireAdmin, badgeRoute('GET /api/admin/badges/ai/proposals/:id', req => {
  const proposal = badgeAi.getProposal(Number(req.params.id));
  if (!proposal) throw new badgeAi.BadgeAiError(404, 'Proposition introuvable.');
  return { proposal };
}));
app.put('/api/admin/badges/ai/proposals/:id', requireAdmin, badgeRoute('PUT /api/admin/badges/ai/proposals/:id',
  req => ({ proposal: badgeAi.updateProposal(Number(req.params.id), req.body ?? {}) })));
app.post('/api/admin/badges/ai/proposals/:id/draft', requireAdmin, badgeRoute('POST /api/admin/badges/ai/proposals/:id/draft',
  req => badgeAi.addToDraft(Number(req.params.id))));
app.post('/api/admin/badges/ai/proposals/:id/redo', requireAdmin, badgeRoute('POST /api/admin/badges/ai/proposals/:id/redo',
  req => ({ proposal: badgeAi.redoProposal(Number(req.params.id)).proposal })));
app.delete('/api/admin/badges/ai/proposals/:id', requireAdmin, badgeRoute('DELETE /api/admin/badges/ai/proposals/:id',
  req => { badgeAi.discardProposal(Number(req.params.id)); return { ok: true }; }));

app.get('/api/admin/points', requireAdmin, pointsRoute('GET /api/admin/points', () => rewardPoints.buildAdminSummary()));

app.put('/api/admin/points/scale', requireAdmin, pointsRoute('PUT /api/admin/points/scale',
  req => rewardPoints.setScale(req.body?.scale, req.body?.note)));

app.post('/api/admin/points/scale/preview', requireAdmin, pointsRoute('POST /api/admin/points/scale/preview',
  req => rewardPoints.previewScale(req.body?.scale, idParam(req.body?.seasonId, 'saison'))));

app.put('/api/admin/points/mode', requireAdmin, pointsRoute('PUT /api/admin/points/mode',
  req => rewardPoints.setMode(req.body?.mode)));

app.get('/api/admin/points/seasons/:id', requireAdmin, pointsRoute('GET /api/admin/points/seasons/:id',
  req => ({ awards: rewardPoints.seasonAwards(idParam(req.params.id, 'saison')) })));

app.post('/api/admin/points/adjust', requireAdmin, pointsRoute('POST /api/admin/points/adjust', req => {
  const amount = req.body?.amount;
  if (!Number.isInteger(amount) || amount === 0) throw new rewardPoints.PointsError(400, 'Montant entier non nul requis.');
  const r = rewardPoints.adminAdjust(idParam(req.body?.userId, 'joueur'), amount,
    { reason: req.body?.reason, idemKey: req.body?.idemKey });
  return { entry: r.entry, duplicate: r.duplicate, wallet: rewardPoints.getWallet(r.entry.user_id) };
}));

// Boutique (#34) : réglages, catalogue (jamais supprimé : masquer), commandes et journal.
app.get('/api/admin/shop', requireAdmin, shopRoute('GET /api/admin/shop', req =>
  shop.buildAdminSummary({ status: shop.STATUSES.includes(req.query.status) ? req.query.status : null })));

app.put('/api/admin/shop/settings', requireAdmin, shopRoute('PUT /api/admin/shop/settings',
  req => ({ settings: shop.updateSettings(req.body ?? {}) })));

app.post('/api/admin/shop/items', requireAdmin, shopRoute('POST /api/admin/shop/items',
  req => ({ item: shop.createItem(req.body?.item) })));

app.put('/api/admin/shop/items/:id', requireAdmin, shopRoute('PUT /api/admin/shop/items/:id',
  req => ({ item: shop.updateItem(idParam(req.params.id, 'article'), req.body?.item) })));

app.post('/api/admin/shop/orders/:id/status', requireAdmin, shopRoute('POST /api/admin/shop/orders/:id/status',
  req => ({ order: shop.transition(idParam(req.params.id, 'commande'), req.body?.status, req.body?.note) })));

app.get('/api/admin/shop/audit', requireAdmin, shopRoute('GET /api/admin/shop/audit',
  req => ({ audit: shop.listAudit({ limit: intParam(req.query.limit, { def: 100, min: 1, max: 500 }) }) })));

// Catalogue de blocs (#37) : brouillon validé et simulé, publication atomique, retour arrière.
app.get('/api/admin/blocks', requireAdmin, catalogRoute('GET /api/admin/blocks', () => blockCatalog.buildAdminView()));

app.put('/api/admin/blocks/draft/types/:id', requireAdmin, catalogRoute('PUT /api/admin/blocks/draft/types/:id', req => {
  const type = req.body?.type;
  if (!type || type.id !== req.params.id) throw new blockCatalog.CatalogError(400, 'Identifiant incohérent.');
  return { type: blockCatalog.upsertDraftType(type) };
}));

app.delete('/api/admin/blocks/draft/types/:id', requireAdmin, catalogRoute('DELETE /api/admin/blocks/draft/types/:id',
  req => { blockCatalog.removeDraftType(String(req.params.id)); return { ok: true }; }));

app.post('/api/admin/blocks/draft/types/:id/revert', requireAdmin, catalogRoute('POST /api/admin/blocks/draft/types/:id/revert',
  req => blockCatalog.revertDraftType(String(req.params.id))));

app.post('/api/admin/blocks/translate', requireAdmin, catalogRoute('POST /api/admin/blocks/translate',
  req => blockAi.translateNames(req.body ?? {})));

app.delete('/api/admin/blocks/draft', requireAdmin, catalogRoute('DELETE /api/admin/blocks/draft',
  () => ({ discarded: blockCatalog.discardDraft() })));

app.post('/api/admin/blocks/simulate', requireAdmin, catalogRoute('POST /api/admin/blocks/simulate', req => {
  const source = req.body?.source === 'draft' ? blockCatalog.getDraft() : blockCatalog.getPublished();
  if (!source) throw new blockCatalog.CatalogError(404, 'Aucun brouillon.');
  const v = blockCatalog.validateCatalog(source.types);
  if (v.errors.length) throw new blockCatalog.CatalogError(400, 'Catalogue invalide.', v.errors);
  return { results: blockCatalog.simulate(v.types, {
    depths: req.body?.depths, n: Number(req.body?.n ?? 10000), luckLevel: Number(req.body?.luckLevel ?? 0), curve: require('./miningRules').curve() }) };
}));

app.post('/api/admin/blocks/publish', requireAdmin, catalogRoute('POST /api/admin/blocks/publish',
  req => blockCatalog.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null })));

app.post('/api/admin/blocks/rollback', requireAdmin, catalogRoute('POST /api/admin/blocks/rollback',
  req => blockCatalog.rollbackTo(Number(req.body?.version), { note: req.body?.note })));

// Catalogue de reliques (#64) : brouillon validé, écarts, publication explicite, retour arrière, journal.
app.get('/api/admin/relics', requireAdmin, catalogRoute('GET /api/admin/relics', () => relicCatalog.buildAdminView()));

app.put('/api/admin/relics/draft/relics/:id', requireAdmin, catalogRoute('PUT /api/admin/relics/draft/relics/:id', req => {
  const relic = req.body?.relic;
  if (!relic || relic.id !== req.params.id) throw new relicCatalog.CatalogError(400, 'Identifiant incohérent.');
  return relicCatalog.upsertDraftRelic(relic);
}));

app.delete('/api/admin/relics/draft/relics/:id', requireAdmin, catalogRoute('DELETE /api/admin/relics/draft/relics/:id',
  req => { relicCatalog.removeDraftRelic(String(req.params.id)); return { ok: true }; }));

app.post('/api/admin/relics/draft/relics/:id/revert', requireAdmin, catalogRoute('POST /api/admin/relics/draft/relics/:id/revert',
  req => relicCatalog.revertDraftRelic(String(req.params.id))));

app.delete('/api/admin/relics/draft', requireAdmin, catalogRoute('DELETE /api/admin/relics/draft',
  () => ({ discarded: relicCatalog.discardDraft() })));

app.post('/api/admin/relics/publish', requireAdmin, catalogRoute('POST /api/admin/relics/publish',
  req => relicCatalog.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null })));

app.post('/api/admin/relics/rollback', requireAdmin, catalogRoute('POST /api/admin/relics/rollback',
  req => relicCatalog.rollbackTo(Number(req.body?.version), { note: req.body?.note })));

// ── Améliorations (#69) : barème versionné (brouillon → publication) et suspension d'urgence ──
app.get('/api/admin/upgrades', requireAdmin, catalogRoute('GET /api/admin/upgrades',
  () => ({ ...upgradeCatalog.buildAdminView(), pictos: iconStudio.uiIconMap().icons ?? {} })));   // pictogrammes appliqués (#67)

app.put('/api/admin/upgrades/draft/upgrades/:id', requireAdmin, catalogRoute('PUT /api/admin/upgrades/draft/upgrades/:id', req => {
  const upgrade = req.body?.upgrade;
  if (!upgrade || upgrade.id !== req.params.id) throw new upgradeCatalog.CatalogError(400, 'Identifiant incohérent.');
  return upgradeCatalog.upsertDraftUpgrade(upgrade);
}));

app.post('/api/admin/upgrades/draft/upgrades/:id/revert', requireAdmin, catalogRoute('POST /api/admin/upgrades/draft/upgrades/:id/revert',
  req => upgradeCatalog.revertDraftUpgrade(String(req.params.id))));

app.delete('/api/admin/upgrades/draft', requireAdmin, catalogRoute('DELETE /api/admin/upgrades/draft',
  () => ({ discarded: upgradeCatalog.discardDraft() })));

app.post('/api/admin/upgrades/publish', requireAdmin, catalogRoute('POST /api/admin/upgrades/publish',
  req => upgradeCatalog.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null })));

app.post('/api/admin/upgrades/rollback', requireAdmin, catalogRoute('POST /api/admin/upgrades/rollback',
  req => upgradeCatalog.rollbackTo(Number(req.body?.version), { note: req.body?.note })));

app.get('/api/admin/upgrades/audit', requireAdmin, catalogRoute('GET /api/admin/upgrades/audit',
  req => ({ audit: upgradeCatalog.listAudit(intParam(req.query.limit, { def: 100, min: 1, max: 500 })), controls: upgradeCatalog.listControlAudit(100) })));

// Aperçu des conséquences d'une suspension : rien n'est appliqué.
app.post('/api/admin/upgrades/:id/controls/preview', requireAdmin, catalogRoute('POST /api/admin/upgrades/:id/controls/preview',
  req => upgradeCatalog.previewControl(String(req.params.id), req.body?.controls)));

// Suspension / réactivation immédiate : motif obligatoire, identifiant recopié pour effets et affichage.
app.post('/api/admin/upgrades/:id/controls', requireAdmin, catalogRoute('POST /api/admin/upgrades/:id/controls',
  req => upgradeCatalog.setControl(String(req.params.id), req.body?.controls,
    { reason: req.body?.reason, confirm: req.body?.confirm, via: req.adminVia })));

app.get('/api/admin/relics/audit', requireAdmin, catalogRoute('GET /api/admin/relics/audit',
  req => ({ audit: relicCatalog.listAudit(intParam(req.query.limit, { def: 100, min: 1, max: 500 })) })));

// Catalogue de missions quotidiennes (#68, étape A) : brouillon, publication, retour arrière, journal,
// aperçu par profondeur et simulateur de rotation. Le jeu n'utilise PAS encore ce catalogue (drapeau OFF).
app.get('/api/admin/missions', requireAdmin, catalogRoute('GET /api/admin/missions', () => missionCatalog.buildAdminView()));

app.put('/api/admin/missions/draft/missions/:id', requireAdmin, catalogRoute('PUT /api/admin/missions/draft/missions/:id', req => {
  const mission = req.body?.mission;
  if (!mission || mission.id !== req.params.id) throw new missionCatalog.CatalogError(400, 'Identifiant incohérent.');
  return missionCatalog.upsertDraftMission(mission);
}));

app.delete('/api/admin/missions/draft/missions/:id', requireAdmin, catalogRoute('DELETE /api/admin/missions/draft/missions/:id',
  req => { missionCatalog.removeDraftMission(String(req.params.id)); return { ok: true }; }));

app.post('/api/admin/missions/draft/missions/:id/revert', requireAdmin, catalogRoute('POST /api/admin/missions/draft/missions/:id/revert',
  req => missionCatalog.revertDraftMission(String(req.params.id))));

app.put('/api/admin/missions/draft/rotation', requireAdmin, catalogRoute('PUT /api/admin/missions/draft/rotation',
  req => missionCatalog.setDraftRotation(req.body?.rotation)));

// Bonus trois missions (#68, 05/11) : brouillon seulement, le jeu ne le lit pas
app.put('/api/admin/missions/draft/set-bonus', requireAdmin, catalogRoute('PUT /api/admin/missions/draft/set-bonus',
  req => missionCatalog.setDraftSetBonus(req.body?.setBonus)));

// 🎁 Bonus du jour (#68, 06/12) : boost de pièces en brouillon, appliqué seulement après publication (comptes en mode serveur)
app.put('/api/admin/missions/draft/day-boost', requireAdmin, catalogRoute('PUT /api/admin/missions/draft/day-boost',
  req => missionCatalog.setDraftDayBoost(req.body?.dayBoost)));

// Missions de la semaine (#217) : section du même brouillon ; essai sans écriture ; bilan par semaine
app.put('/api/admin/missions/draft/weekly', requireAdmin, catalogRoute('PUT /api/admin/missions/draft/weekly',
  req => missionCatalog.setDraftWeekly(req.body?.weekly)));
app.post('/api/admin/missions/weekly/simulate', requireAdmin, catalogRoute('POST /api/admin/missions/weekly/simulate',
  req => weeklyCatalog.simulate(req.body?.weekly, { weeks: req.body?.weeks ?? 4 })));
app.get('/api/admin/missions/weekly/stats', requireAdmin, catalogRoute('GET /api/admin/missions/weekly/stats', () => ({ weeks: weeklyMissions.stats() })));

app.post('/api/admin/missions/draft/proposal', requireAdmin, catalogRoute('POST /api/admin/missions/draft/proposal',
  () => missionCatalog.loadProposalIntoDraft()));

app.delete('/api/admin/missions/draft', requireAdmin, catalogRoute('DELETE /api/admin/missions/draft',
  () => ({ discarded: missionCatalog.discardDraft() })));

app.post('/api/admin/missions/publish', requireAdmin, catalogRoute('POST /api/admin/missions/publish',
  req => missionCatalog.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null })));

app.post('/api/admin/missions/rollback', requireAdmin, catalogRoute('POST /api/admin/missions/rollback',
  req => missionCatalog.rollbackTo(Number(req.body?.version), { note: req.body?.note })));

// Activation en jeu (#68, étape B) : drapeau off / pilot / on, journal, inspection d'un joueur (lecture seule)
function liveRoute(label, fn) {
  return catalogRoute(label, req => {
    try { return fn(req); }
    catch (err) { if (err instanceof missionsLive.MissionError) throw new missionCatalog.CatalogError(err.status, err.message); throw err; }
  });
}
app.get('/api/admin/missions/live', requireAdmin, liveRoute('GET /api/admin/missions/live',
  () => ({ settings: missionsLive.adminSettings(), audit: missionsLive.listAudit(50) })));
app.put('/api/admin/missions/live', requireAdmin, liveRoute('PUT /api/admin/missions/live',
  req => ({ settings: missionsLive.setSettings({ mode: req.body?.mode, pilots: req.body?.pilots, note: req.body?.note }), audit: missionsLive.listAudit(50) })));
app.get('/api/admin/missions/live/player', requireAdmin, liveRoute('GET /api/admin/missions/live/player',
  req => missionsLive.inspectPlayer({ userId: req.query.userId, username: req.query.username })));

app.get('/api/admin/missions/audit', requireAdmin, catalogRoute('GET /api/admin/missions/audit',
  req => ({ audit: missionCatalog.listAudit(intParam(req.query.limit, { def: 100, min: 1, max: 500 })) })));

app.post('/api/admin/missions/preview', requireAdmin, catalogRoute('POST /api/admin/missions/preview',
  req => missionCatalog.previewMission(req.body?.mission, { rotation: req.body?.rotation ?? null })));

app.post('/api/admin/missions/simulate', requireAdmin, catalogRoute('POST /api/admin/missions/simulate', req => {
  const b = req.body ?? {};
  return missionCatalog.simulate({ source: b.source, days: b.days ?? 7, start: b.start ?? null,
    profiles: Array.isArray(b.profiles) && b.profiles.length ? b.profiles : undefined, playerKey: b.playerKey });
}));

// Tables de récompenses des coffres (#37, objectif 4) : même cycle brouillon → publication → retour arrière.
// Prix (#88) : proposés dans le brouillon, écrits dans admin_config par la publication (même transaction) ;
// les prix en vigueur servent à refuser une table qui rendrait plus que son prix.
const chestCosts = () => getEconomy(getAdminConfig()).chestCosts;

/** Journal de sécurité (#25) des prix changés par une publication ou un retour arrière (#88). */
function logChestPriceChanges(out, ip) {
  for (const c of out.priceChanges ?? []) {
    antibot.logSecurityEvent('admin_config', { details: { key: `chest_cost_${c.id}`, old: String(c.before), new: String(c.after), via: `rewards v${out.version}` }, ip });
  }
  return out;
}

app.get('/api/admin/rewards', requireAdmin, catalogRoute('GET /api/admin/rewards',
  () => rewardTables.buildAdminView({ costs: chestCosts() })));

app.put('/api/admin/rewards/draft', requireAdmin, catalogRoute('PUT /api/admin/rewards/draft',
  req => rewardTables.saveDraft(req.body?.tables, { costs: chestCosts() })));

// #49 (06/11) : préréglage « rareté des fragments » → brouillon seulement (jamais publié ici)
app.post('/api/admin/rewards/draft/preset', requireAdmin, catalogRoute('POST /api/admin/rewards/draft/preset',
  req => rewardTables.applyPreset(String(req.body?.preset ?? ''), { costs: chestCosts() })));

app.delete('/api/admin/rewards/draft', requireAdmin, catalogRoute('DELETE /api/admin/rewards/draft',
  () => ({ discarded: rewardTables.discardDraft() })));

app.post('/api/admin/rewards/simulate', requireAdmin, catalogRoute('POST /api/admin/rewards/simulate', req => {
  const source = req.body?.source === 'draft' ? rewardTables.getDraft() : rewardTables.getPublished();
  if (!source) throw new rewardTables.RewardError(404, 'Aucun brouillon.');
  const v = rewardTables.validateTables(source.tables, { costs: chestCosts() });
  // #88 : une table qui rend plus que son prix se simule quand même (c'est ce qu'on veut comprendre) ;
  // seules les tables illisibles (types, bornes) sont refusées.
  const blocking = v.errors.filter(e => !/\(boucle de profit\)\.$/.test(e));
  if (!v.tables || blocking.length) throw new rewardTables.RewardError(400, 'Tables invalides.', blocking.length ? blocking : v.errors);
  return { results: rewardTables.simulate(rewardTables.withCosts(v.tables, chestCosts(), { override: req.body?.source !== 'draft' }), { n: Number(req.body?.n ?? 10000) }) };
}));

app.post('/api/admin/rewards/publish', requireAdmin, catalogRoute('POST /api/admin/rewards/publish',
  req => logChestPriceChanges(rewardTables.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null, costs: chestCosts() }), req.ip)));

app.post('/api/admin/rewards/rollback', requireAdmin, catalogRoute('POST /api/admin/rewards/rollback',
  req => logChestPriceChanges(rewardTables.rollbackTo(Number(req.body?.version), { note: req.body?.note, costs: chestCosts() }), req.ip)));

app.get('/api/admin/rewards/audit', requireAdmin, catalogRoute('GET /api/admin/rewards/audit',
  () => ({ audit: rewardTables.listAudit() })));

// Création assistée par IA (#37) : propositions → corrections → brouillon ; jamais publiée ici.
app.get('/api/admin/blocks/ai', requireAdmin, catalogRoute('GET /api/admin/blocks/ai',
  () => ({ status: blockAi.status(), proposals: blockAi.listProposals(), calls: blockAi.listCalls() })));

app.post('/api/admin/blocks/ai/proposals', requireAdmin, catalogRoute('POST /api/admin/blocks/ai/proposals',
  async req => ({ proposal: await blockAi.createProposal({ concept: req.body?.concept, withImage: req.body?.withImage !== false, background: true }) })));

app.put('/api/admin/blocks/ai/proposals/:id', requireAdmin, catalogRoute('PUT /api/admin/blocks/ai/proposals/:id',
  req => ({ proposal: blockAi.updateProposal(Number(req.params.id), req.body ?? {}) })));

app.post('/api/admin/blocks/ai/proposals/:id/regenerate', requireAdmin, catalogRoute('POST /api/admin/blocks/ai/proposals/:id/regenerate',
  async req => ({ proposal: await blockAi.regenerate(Number(req.params.id), String(req.body?.what ?? ''), { background: true }) })));

app.get('/api/admin/blocks/ai/proposals/:id/impact', requireAdmin, catalogRoute('GET /api/admin/blocks/ai/proposals/:id/impact',
  req => ({ impact: blockAi.impact(Number(req.params.id)) })));

app.post('/api/admin/blocks/ai/proposals/:id/draft', requireAdmin, catalogRoute('POST /api/admin/blocks/ai/proposals/:id/draft',
  req => blockAi.addToDraft(Number(req.params.id), { blockId: req.body?.blockId })));

app.delete('/api/admin/blocks/ai/proposals/:id', requireAdmin, catalogRoute('DELETE /api/admin/blocks/ai/proposals/:id',
  req => { blockAi.discardProposal(Number(req.params.id)); return { ok: true }; }));

// ── Atelier d'icônes IA (#40) ─────────────────────────────────────────────────

function iconRoute(label, fn) {
  return async (req, res) => {
    try { res.json(await fn(req)); }
    catch (err) {
      if (err instanceof iconStudio.StudioError || err instanceof blockCatalog.CatalogError || err instanceof collectionCatalog.CatalogError || err instanceof badges.BadgeError || err instanceof monthlyEvents.EventError) {
        return res.status(err.status).json({ error: err.message, details: err.details });
      }
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Images de l'atelier : stockées dans la base, adressées par empreinte (immuables).
// Pictogrammes d'interface appliqués depuis l'atelier (#67) : lus à chaque chargement du jeu, jamais
// mis en cache (un retour arrière s'applique au rechargement suivant) ; les images, elles, sont immuables.
app.get('/api/ui-icons', (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(iconStudio.uiIconMap());
  } catch (err) {
    console.error('[GET /api/ui-icons]', err.message);
    res.status(500).json({ error: 'Pictogrammes indisponibles.' });
  }
});

app.get('/media/icons/:file', (req, res) => {
  const m = /^([a-f0-9]{16})\.webp$/.exec(String(req.params.file));
  const img = m && iconStudio.getImage(m[1]);
  if (!img) return res.status(404).end();
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(img.bytes);
});

app.get('/api/admin/icons', requireAdmin, iconRoute('GET /api/admin/icons', () => iconStudio.overview()));

// Visuels des six coffres (#66) : état et cible de l'atelier, pour l'onglet Coffres & drops
app.get('/api/admin/icons/chests', requireAdmin, iconRoute('GET /api/admin/icons/chests', () => ({ chests: iconStudio.chestTargets() })));

app.get('/api/admin/icons/job', requireAdmin, iconRoute('GET /api/admin/icons/job', () => ({ job: iconStudio.jobView(), status: iconStudio.status() })));

app.put('/api/admin/icons/budget', requireAdmin, limit.icons, iconRoute('PUT /api/admin/icons/budget',
  // Plafond de dépense IA de tout Dig (décision du 03/11) : désactivé par défaut, réactivable ici
  req => ({ status: iconStudio.setSpendCap({ enabled: req.body?.enabled, capUsd: req.body?.capUsd }) })));

// Une seule image par action (refonte UX du 31/10) : génération en arrière-plan, suivie par GET …/job.
app.post('/api/admin/icons/targets/:key/generate', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/targets/:key/generate',
  req => ({ job: iconStudio.generate(String(req.params.key), { instruction: req.body?.instruction ?? '', basedOn: req.body?.basedOn ?? null,
    acknowledge: req.body?.acknowledge ?? [],
    // Version du panel qui envoie la demande (en-tête) et fiche visée (corps) : refus d'un onglet obsolète
    client: { build: req.get('x-dig-admin-build') ?? null, target: req.body?.target ?? null } }) })));

// Lecture du sujet pendant la saisie (recettes des 02 et 03/11) : aucun appel IA, aucune écriture.
app.post('/api/admin/icons/targets/:key/subject-check', requireAdmin, iconRoute('POST /api/admin/icons/targets/:key/subject-check',
  req => iconStudio.subjectCheck(String(req.params.key), { instruction: req.body?.instruction ?? '',
    subject: req.body?.subject ?? null, details: req.body?.details ?? null })));

// Relancer le contrôle IA du sujet d'une image existante (#143) : un appel texte explicite de l'admin
app.post('/api/admin/icons/targets/:key/recheck', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/targets/:key/recheck',
  async req => ({ check: await iconStudio.checkAsset(String(req.params.key), String(req.body?.sha ?? '')) })));

// Collection entière (demande du 02/11) : une image par objet sans image, enchaînées en arrière-plan.
app.get('/api/admin/icons/series/:id', requireAdmin, iconRoute('GET /api/admin/icons/series/:id',
  req => ({ plan: iconStudio.seriesPlan(String(req.params.id)) })));

app.post('/api/admin/icons/series/:id/generate', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/series/:id/generate',
  req => ({ job: iconStudio.generateSeries(String(req.params.id), {
    client: { build: req.get('x-dig-admin-build') ?? null, target: req.body?.target ?? null } }) })));

app.post('/api/admin/icons/job/cancel', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/job/cancel',
  () => ({ job: iconStudio.cancelJob() })));

app.get('/api/admin/icons/targets/:key', requireAdmin, iconRoute('GET /api/admin/icons/targets/:key',
  req => ({ target: iconStudio.getTarget(String(req.params.key)) })));

app.put('/api/admin/icons/targets/:key/brief', requireAdmin, limit.icons, iconRoute('PUT /api/admin/icons/targets/:key/brief',
  req => ({ brief: iconStudio.setBrief(String(req.params.key), req.body ?? {}) })));

app.post('/api/admin/icons/targets/:key/upload', requireAdmin, limit.icons, express.json({ limit: '6mb' }), iconRoute('POST /api/admin/icons/targets/:key/upload',
  req => iconStudio.upload(String(req.params.key), req.body?.data)));

app.post('/api/admin/icons/targets/:key/mark', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/targets/:key/mark',
  req => ({ target: iconStudio.mark(String(req.params.key), String(req.body?.sha ?? ''), String(req.body?.status ?? '')) })));

app.post('/api/admin/icons/targets/:key/apply', requireAdmin, limit.icons, iconRoute('POST /api/admin/icons/targets/:key/apply',
  req => iconStudio.apply(String(req.params.key), { sha: req.body?.sha ? String(req.body.sha) : null, override: req.body?.override === true, live: req.body?.live === true,
    doubtful: req.body?.doubtful === true })));

app.get('/api/admin/blocks/audit', requireAdmin, catalogRoute('GET /api/admin/blocks/audit',
  req => ({ audit: blockCatalog.listAudit(intParam(req.query.limit, { def: 100, min: 1, max: 500 })) })));

// Classement global admin d'une saison
// ── Collections saisonnières (#39) ────────────────────────────────────────────
app.get('/api/admin/collections', requireAdmin, collectionRoute('GET /api/admin/collections', () => collectionCatalog.buildAdminView()));
app.put('/api/admin/collections/draft/series/:id', requireAdmin, collectionRoute('PUT /api/admin/collections/draft/series/:id', req => {
  const series = req.body?.series;
  if (!series || series.id !== req.params.id) throw new collectionCatalog.CatalogError(400, 'Identifiant incohérent.');
  return { series: collectionCatalog.upsertDraftSeries(series) };
}));
app.put('/api/admin/collections/draft/items/:id', requireAdmin, collectionRoute('PUT /api/admin/collections/draft/items/:id', req => {
  const item = req.body?.item;
  if (!item || item.id !== req.params.id) throw new collectionCatalog.CatalogError(400, 'Identifiant incohérent.');
  return { item: collectionCatalog.upsertDraftItem(item) };
}));
app.delete('/api/admin/collections/draft/:kind/:id', requireAdmin, collectionRoute('DELETE /api/admin/collections/draft/:kind/:id',
  req => { collectionCatalog.removeDraftEntry(String(req.params.kind), String(req.params.id)); return { ok: true }; }));
app.delete('/api/admin/collections/draft', requireAdmin, collectionRoute('DELETE /api/admin/collections/draft',
  () => ({ discarded: collectionCatalog.discardDraft() })));
app.post('/api/admin/collections/publish', requireAdmin, collectionRoute('POST /api/admin/collections/publish',
  req => collectionCatalog.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.expectedBasedOn, confirmDrops: req.body?.confirmDrops === true,
    confirmIncomplete: req.body?.confirmIncomplete === true })));
// Publication ciblée d'une seule série du brouillon (03/11) : le reste du brouillon n'est pas publié
app.post('/api/admin/collections/series/:id/publish', requireAdmin, collectionRoute('POST /api/admin/collections/series/:id/publish',
  req => collectionCatalog.publishSeries(String(req.params.id), { note: req.body?.note, expectedBasedOn: req.body?.expectedBasedOn,
    confirmDrops: req.body?.confirmDrops === true, confirmPermanent: req.body?.confirmPermanent === true })));
// Chance croissante (#39, 04/11) : modèle appliqué au BROUILLON d'une série (rien publié ni activé),
// simulation comparative en arrière-plan (processus enfant de basse priorité), compteurs des joueurs.
app.post('/api/admin/collections/draft/series/:id/preset', requireAdmin, collectionRoute('POST /api/admin/collections/draft/series/:id/preset',
  req => collectionCatalog.applyPresetToDraft(String(req.params.id), String(req.body?.preset ?? ''))));
// Assistant « Finaliser et publier cette collection » (#39) : vue d'une série et préparation en BROUILLON seulement
app.get('/api/admin/collections/series/:id/wizard', requireAdmin, collectionRoute('GET /api/admin/collections/series/:id/wizard',
  req => collectionCatalog.wizardView(String(req.params.id))));
app.post('/api/admin/collections/draft/series/:id/prepare', requireAdmin, collectionRoute('POST /api/admin/collections/draft/series/:id/prepare',
  req => collectionCatalog.prepareSeriesInDraft(String(req.params.id), { dryRun: req.body?.dryRun === true })));
app.get('/api/admin/collections/simulation', requireAdmin, collectionRoute('GET /api/admin/collections/simulation',
  () => ({ ...collectionPity.simulationStatus(), counters: collectionPity.adminStats() })));
app.post('/api/admin/collections/simulation', requireAdmin, collectionRoute('POST /api/admin/collections/simulation',
  req => collectionPity.startSimulation(String(req.body?.seriesId ?? ''), { runs: req.body?.runs ?? 2000 })));
app.post('/api/admin/collections/rollback', requireAdmin, collectionRoute('POST /api/admin/collections/rollback',
  req => collectionCatalog.rollbackTo(Number(req.body?.version), { note: req.body?.note })));
app.post('/api/admin/collections/images', requireAdmin, collectionRoute('POST /api/admin/collections/images',
  req => collectionCatalog.storeImage(req.body?.data, req.body?.label)));
app.get('/api/admin/collections/audit', requireAdmin, collectionRoute('GET /api/admin/collections/audit',
  req => ({ audit: collectionCatalog.listAudit(intParam(req.query.limit, { def: 100, min: 1, max: 500 })) })));

// Création de collections assistée par IA (#39, 31/10) : proposition texte en arrière-plan → corrections →
// brouillon (drops inactifs) ; jamais publiée ici ; images une par une dans l'atelier (#40).
app.get('/api/admin/collections/ai', requireAdmin, collectionRoute('GET /api/admin/collections/ai',
  () => ({ status: blockAi.status(), proposals: collectionAi.listProposals(), defaultDrops: collectionAi.DEFAULT_DROPS,
    itemsMin: collectionAi.ITEMS_MIN, itemsMax: collectionAi.ITEMS_MAX })));
app.post('/api/admin/collections/ai/proposals', requireAdmin, collectionRoute('POST /api/admin/collections/ai/proposals',
  req => ({ proposal: collectionAi.startProposal({ concept: req.body?.concept, itemCount: req.body?.itemCount ?? 6, seasonId: req.body?.seasonId ?? null }).proposal })));
app.get('/api/admin/collections/ai/proposals/:id', requireAdmin, collectionRoute('GET /api/admin/collections/ai/proposals/:id', req => {
  const proposal = collectionAi.getProposal(Number(req.params.id));
  if (!proposal) throw new collectionAi.CollectionAiError(404, 'Proposition introuvable.');
  return { proposal };
}));
app.put('/api/admin/collections/ai/proposals/:id', requireAdmin, collectionRoute('PUT /api/admin/collections/ai/proposals/:id',
  req => ({ proposal: collectionAi.updateProposal(Number(req.params.id), req.body ?? {}) })));
app.post('/api/admin/collections/ai/proposals/:id/draft', requireAdmin, collectionRoute('POST /api/admin/collections/ai/proposals/:id/draft',
  req => collectionAi.addToDraft(Number(req.params.id))));
app.delete('/api/admin/collections/ai/proposals/:id', requireAdmin, collectionRoute('DELETE /api/admin/collections/ai/proposals/:id',
  req => { collectionAi.discardProposal(Number(req.params.id)); return { ok: true }; }));

app.get('/api/admin/seasons/:id/leaderboard', requireAdmin, (req, res) => {
  try {
    const seasonId = parseInt(req.params.id, 10);
    const page     = intParam(req.query.page, { def: 1, min: 1 });
    if (isNaN(seasonId)) return res.status(400).json({ error: 'ID saison invalide.' });
    const result   = buildGlobalLeaderboard(seasonId, page, { admin: true });
    res.json({ leaderboard: result.leaderboard, page: result.page, total: result.total, totalPages: result.totalPages });
  } catch (err) { console.error('[GET /api/admin/seasons/:id/leaderboard]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * PUT /api/admin/seasons/:seasonId/rankings/:userId
 * Body : { maxDepth?, effectiveManualBlocks?, reason? }
 * Corrige une ligne du classement (valeurs imposées). Journalisé dans anticheat_logs
 * (action « admin_fix ») avec les valeurs avant/après.
 */
app.put('/api/admin/seasons/:seasonId/rankings/:userId', requireAdmin, (req, res) => {
  try {
    const seasonId = parseInt(req.params.seasonId, 10);
    const userId   = parseInt(req.params.userId, 10);
    if (!Number.isInteger(seasonId) || !Number.isInteger(userId)) return res.status(400).json({ error: 'IDs invalides.' });

    const { maxDepth, effectiveManualBlocks, reason } = req.body ?? {};
    const isCount = v => Number.isSafeInteger(v) && v >= 0;
    const fields  = {};
    if (maxDepth != null) {
      if (!isCount(maxDepth)) return res.status(400).json({ error: 'maxDepth doit être un entier ≥ 0.' });
      fields.maxDepth = maxDepth;
    }
    if (effectiveManualBlocks != null) {
      if (!isCount(effectiveManualBlocks)) return res.status(400).json({ error: 'effectiveManualBlocks doit être un entier ≥ 0.' });
      fields.effectiveManualBlocks = effectiveManualBlocks;
    }
    if (!Object.keys(fields).length) return res.status(400).json({ error: 'Aucun champ à corriger.' });

    const result = correctSeasonRanking(seasonId, userId, fields);
    if (!result) return res.status(404).json({ error: 'Ligne de classement introuvable.' });

    const { before, after } = result;
    const user = getUserById(userId);
    insertAntiCheatLog(
      userId, user?.username ?? `user_${userId}`, seasonId, 0, 0, 0, 0,
      before.max_depth > 0 ? parseFloat((after.max_depth / before.max_depth).toFixed(3)) : 1,
      'admin_fix',
      {
        before: { maxDepth: before.max_depth, effectiveManualBlocks: before.effective_manual_blocks },
        after:  { maxDepth: after.max_depth,  effectiveManualBlocks: after.effective_manual_blocks },
        reason: typeof reason === 'string' ? reason.slice(0, 200) : '',
      },
    );
    console.log(`[admin] Classement corrigé : saison ${seasonId}, joueur ${userId} — prof. ${before.max_depth}→${after.max_depth}, blocs ${before.effective_manual_blocks}→${after.effective_manual_blocks}`);
    res.json({ ok: true, ranking: {
      userId, maxDepth: after.max_depth, reportedMaxDepth: after.reported_max_depth,
      effectiveManualBlocks: after.effective_manual_blocks,
    } });
  } catch (err) {
    console.error('[PUT /api/admin/seasons/:seasonId/rankings/:userId]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// Classement intraligue admin
app.get('/api/admin/seasons/:seasonId/leagues/:leagueId/leaderboard', requireAdmin, (req, res) => {
  try {
    const seasonId = parseInt(req.params.seasonId, 10);
    const leagueId = parseInt(req.params.leagueId, 10);
    const page     = intParam(req.query.page, { def: 1, min: 1 });
    if (isNaN(seasonId) || isNaN(leagueId)) return res.status(400).json({ error: 'IDs invalides.' });
    res.json(buildLeagueLeaderboard(seasonId, leagueId, page));
  } catch (err) { console.error('[GET /api/admin/seasons/:seasonId/leagues/:leagueId/leaderboard]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.get('/api/admin/leagues', requireAdmin, (req, res) => {
  try { res.json({ leagues: getAllLeagues() }); }
  catch (err) { console.error('[GET /api/admin/leagues]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.post('/api/admin/leagues', requireAdmin, (req, res) => {
  try {
    const { name, icon = '🏅', level = 0, rank_min, rank_max, sort_order = 0 } = req.body ?? {};
    if (!name || rank_min == null) return res.status(400).json({ error: 'Champs name et rank_min requis.' });
    const league = createLeague(name, icon, level, rank_min, rank_max ?? null, sort_order);
    res.json({ league });
  } catch (err) { console.error('[POST /api/admin/leagues]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.put('/api/admin/leagues/:id', requireAdmin, (req, res) => {
  try {
    const id     = parseInt(req.params.id, 10);
    const fields = {};
    const { name, icon, level, rank_min, rank_max, sort_order } = req.body ?? {};
    if (name       != null) fields.name       = name;
    if (icon       != null) fields.icon       = icon;
    if (level      != null) fields.level      = level;
    if (rank_min   != null) fields.rank_min   = rank_min;
    if (rank_max   !== undefined) fields.rank_max = rank_max;
    if (sort_order != null) fields.sort_order = sort_order;
    if (!Object.keys(fields).length) return res.status(400).json({ error: 'Aucun champ à modifier.' });
    const league = updateLeague(id, fields);
    res.json({ league });
  } catch (err) { console.error('[PUT /api/admin/leagues/:id]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.delete('/api/admin/leagues/:id', requireAdmin, (req, res) => {
  try {
    deleteLeague(parseInt(req.params.id, 10));
    res.json({ ok: true });
  } catch (err) { console.error('[DELETE /api/admin/leagues/:id]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Publicité (#45) : réglages, emplacements, état effectif par domaine, cadres servis.
app.get('/api/admin/pickaxe', requireAdmin, pickaxeRoute('GET /api/admin/pickaxe', () => pickaxeCharges.adminSummary()));
app.put('/api/admin/pickaxe/settings', requireAdmin, pickaxeRoute('PUT /api/admin/pickaxe/settings', req => {
  const { note, ...patch } = req.body ?? {};
  const r = pickaxeCharges.saveSettings(patch, { note });
  return { changed: r.changed, ...pickaxeCharges.adminSummary() };
}));
// Micro-bonus de dégâts fractionnaires (#81, étape C) : BROUILLONS seulement, jamais transmis au jeu.
function microBonusRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof microBonusDrafts.DraftError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
const _mbId = req => { const n = parseInt(req.params.id, 10); if (!Number.isSafeInteger(n) || n <= 0) throw new microBonusDrafts.DraftError(400, 'Brouillon invalide.'); return n; };
app.get('/api/admin/micro-bonuses', requireAdmin, microBonusRoute('GET /api/admin/micro-bonuses', () => microBonusDrafts.adminSummary()));
app.post('/api/admin/micro-bonuses/preview', requireAdmin, microBonusRoute('POST /api/admin/micro-bonuses/preview',
  req => microBonusDrafts.preview(req.body?.effect, { depth: req.body?.depth, luck: req.body?.luck })));
app.post('/api/admin/micro-bonuses', requireAdmin, microBonusRoute('POST /api/admin/micro-bonuses', req => {
  const draft = microBonusDrafts.create(req.body || {});
  return { draft, ...microBonusDrafts.adminSummary() };
}));
app.put('/api/admin/micro-bonuses/:id', requireAdmin, microBonusRoute('PUT /api/admin/micro-bonuses/:id', req => {
  const draft = microBonusDrafts.update(_mbId(req), req.body || {});
  return { draft, ...microBonusDrafts.adminSummary() };
}));
// Fiche « ✨ Bonus du souvenir » (#81, demande du 08/11) : proposition chiffrée en LECTURE seule.
const _sbId = v => { const s = String(v ?? ''); if (!/^[a-z][a-z0-9_]{1,39}$/.test(s)) throw new microBonusDrafts.DraftError(400, 'Souvenir invalide.'); return s; };
app.get('/api/admin/souvenir-bonus/:eventId/:itemId', requireAdmin, microBonusRoute('GET /api/admin/souvenir-bonus',
  req => souvenirBonus.itemSheet(_sbId(req.params.eventId), _sbId(req.params.itemId))));
// Bonus EN JEU des souvenirs d'événements (#81, décision du propriétaire du 04/12) : catalogue, simulation, arrêt d'urgence
app.get('/api/admin/souvenir-effects', requireAdmin, microBonusRoute('GET /api/admin/souvenir-effects', () => souvenirEffects.adminView()));
app.post('/api/admin/souvenir-effects/mode', requireAdmin, microBonusRoute('POST /api/admin/souvenir-effects/mode', req => {
  if (req.body?.confirm !== true) throw new microBonusDrafts.DraftError(400, 'Confirmation requise.');
  return { mode: souvenirEffects.setMode(req.body?.mode, { actor: 'admin' }) };
}));
app.post('/api/admin/micro-bonuses/:id/archive', requireAdmin, microBonusRoute('POST /api/admin/micro-bonuses/:id/archive', req => {
  const draft = microBonusDrafts.setArchived(_mbId(req), req.body?.archived !== false);
  return { draft, ...microBonusDrafts.adminSummary() };
}));
app.get('/api/admin/ads', requireAdmin, adsRoute('GET /api/admin/ads', req => ads.adminView(req.hostname)));
app.put('/api/admin/ads/settings', requireAdmin, adsRoute('PUT /api/admin/ads/settings', req => {
  ads.updateSettings(req.body || {});
  return ads.adminView(req.hostname);
}));
app.put('/api/admin/ads/promo', requireAdmin, adsRoute('PUT /api/admin/ads/promo', req => {
  ads.updatePromo(req.body || {});
  return ads.adminView(req.hostname);
}));
app.put('/api/admin/ads/slots/:slot', requireAdmin, adsRoute('PUT /api/admin/ads/slots/:slot', req => {
  ads.updateSlot(req.params.slot, req.body || {});
  return ads.adminView(req.hostname);
}));

app.get('/api/admin/config', requireAdmin, (req, res) => {
  try { res.json({ config: getAdminConfig() }); }
  catch (err) { console.error('[GET /api/admin/config]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** Actions consignées dans le journal anti-autoclicker (anomalies et corrections admin uniquement). */
const ANTICHEAT_ACTIONS = ['flagged', 'reduced', 'rejected', 'depth_capped', 'depth_rejected', 'damage_capped', 'exact_capped', 'admin_fix'];

/**
 * GET /api/admin/anticheat/logs?limit=100&offset=0&action=
 * Journal des ANOMALIES anti-autoclicker : les sauvegardes normales (action « none ») ne sont
 * pas consignées. `total` = toutes les lignes, `matching` = lignes du filtre, `coverage` =
 * contrôles de la saison active (joueurs suivis, dernier contrôle), lus sans journaliser.
 * Filtre optionnel : ?action=<une de ANTICHEAT_ACTIONS>
 */
app.get('/api/admin/anticheat/logs', requireAdmin, (req, res) => {
  try {
    const limit  = intParam(req.query.limit,  { def: 100, min: 1, max: 500 });
    const offset = intParam(req.query.offset, { def: 0, min: 0 });
    const action = ANTICHEAT_ACTIONS.includes(req.query.action) ? req.query.action : null;
    const logs   = getAntiCheatLogs(limit, offset, action);
    const total  = countAntiCheatLogs();
    const matching = action ? countAntiCheatLogs(action) : total;
    const season = getActiveSeason();
    res.json({ logs, total, matching, action, limit, offset, coverage: { seasonId: season?.id ?? null, ...getAntiCheatCoverage(season?.id ?? null) } });
  } catch (err) {
    console.error('[GET /api/admin/anticheat/logs]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

app.put('/api/admin/config', requireAdmin, (req, res) => {
  try {
    const { key, value } = req.body ?? {};
    if (!key || value == null) return res.status(400).json({ error: 'Champs key et value requis.' });
    // #88 : un seul endroit pour les prix des coffres (brouillon + publication avec les récompenses)
    if (/^chest_cost_/.test(String(key))) {
      return res.status(409).json({ error: 'Le prix des coffres se modifie dans 🎲 Coffres & drops (fiche du coffre → brouillon → publication), avec ses récompenses.' });
    }
    // Paramètres économiques bornés (#20), interrupteurs anti-bot (#25) et paramètres de ligue (#19) : appliqués sans redéploiement.
    const checked = antibot.validateConfigValue(key, value) ?? antibotResponses.validateConfigValue(key, value) ?? autoclickDetector.validateConfigValue(key, value) ?? extensionSignatures.validateConfigValue(key, value) ?? validateLeagueConfigValue(key, value) ?? seasonThemes.validateConfigValue(key, value) ?? guestTransfer.validateConfigValue(key, value)
      ?? installPrompt.validateConfigValue(key, value)
      ?? validateManualBlockRule(key, value)
      ?? require('./miningRules').validateConfigValue(key, value)
      ?? require('./advancedCosts').validateConfigValue(key, value)
      ?? require('./materialBalance').validateConfigValue(key, value)
      ?? gameLook.validateConfigValue(key, value)
      ?? validateEconomyValue(key, value);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const previous = getAdminConfig()[key];
    setAdminConfig(key, checked.value);
    if (key === require('./advancedCosts').FROM) require('./advancedCosts').sync();   // #276 : effet immédiat, sans attendre la minute suivante
    if (key === require('./materialBalance').COSTS) require('./materialBalance').sync();   // #288
    // Audit (#25) : ancienne et nouvelle valeur, seulement si la valeur change
    if (previous !== checked.value) {
      antibot.logSecurityEvent('admin_config', {
        details: { key: String(key).slice(0, 60), old: previous ?? null, new: checked.value.slice(0, 200) }, ip: req.ip,
      });
    }
    res.json({ ok: true });
  } catch (err) { console.error('[PUT /api/admin/config]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Admin — E-mails de début/fin de saison (#94) ─────────────────────────────

/** Journal des e-mails de saison (état, essais, code SMTP, erreurs résumées), transport sans secret. */
app.get('/api/admin/season-mails', requireAdmin, (req, res) => {
  try { res.json(require('./seasonMail').adminView()); }
  catch (err) { console.error('[GET /api/admin/season-mails]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** E-mail de TEST (« pas la clôture ») : aperçu fin + début de la saison active, au destinataire admin. */
app.post('/api/admin/season-mails/test', requireAdmin, (req, res) => {
  try {
    const sm = require('./seasonMail');
    const key = sm.enqueueTest(new Date());
    sm.flush(new Date());
    antibot.logSecurityEvent('admin_action', { details: { action: 'season_mail_test', key }, ip: req.ip });
    res.json({ ok: true, key, ...sm.adminView() });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[POST /api/admin/season-mails/test]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/** Réessai d'un e-mail en échec (jamais d'un e-mail déjà envoyé). */
app.post('/api/admin/season-mails/:id/retry', requireAdmin, (req, res) => {
  try {
    const sm = require('./seasonMail');
    sm.retry(intParam(req.params.id, { def: 0, min: 1 }));
    antibot.logSecurityEvent('admin_action', { details: { action: 'season_mail_retry', id: Number(req.params.id) || null }, ip: req.ip });
    res.json({ ok: true, ...sm.adminView() });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[POST /api/admin/season-mails/:id/retry]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Admin — Saisons thématiques (#48) ────────────────────────────────────────

function themeRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof seasonThemes.ThemeError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

/** Saison actuelle / suivante : thème, préparation, annonce, collection, images, journal. */
app.get('/api/admin/season-themes', requireAdmin, themeRoute('GET /api/admin/season-themes', () => seasonThemes.adminView()));

/** Préparer la saison suivante tout de suite (sans attendre l'horizon). Idempotent. */
app.post('/api/admin/season-themes/prepare', requireAdmin, themeRoute('POST /api/admin/season-themes/prepare', () => {
  seasonThemes.sync(new Date(), { force: true });
  return seasonThemes.adminView();
}));

app.put('/api/admin/season-themes/:id', requireAdmin, themeRoute('PUT /api/admin/season-themes/:id',
  req => ({ theme: seasonThemes.updateTheme(intParam(req.params.id, { def: 0, min: 1 }), req.body ?? {}) })));

app.post('/api/admin/season-themes/:id/reroll', requireAdmin, themeRoute('POST /api/admin/season-themes/:id/reroll',
  req => ({ theme: seasonThemes.rerollTheme(intParam(req.params.id, { def: 0, min: 1 }), { exclude: req.body?.exclude === true }) })));

app.post('/api/admin/season-themes/exclusions', requireAdmin, themeRoute('POST /api/admin/season-themes/exclusions',
  req => ({ key: seasonThemes.addExclusion(req.body?.label) })));

app.delete('/api/admin/season-themes/exclusions/:key', requireAdmin, themeRoute('DELETE /api/admin/season-themes/exclusions/:key',
  req => { seasonThemes.removeExclusion(String(req.params.key)); return { ok: true }; }));

// ── Admin — Anti-bot (#25, lot A) ────────────────────────────────────────────

/**
 * GET /api/admin/security/summary
 * Modes, comptes de la saison active par niveau de risque (non appliqués en shadow),
 * comptes au score le plus élevé, événements des 7 derniers jours, temps de calcul.
 */
app.get('/api/admin/security/summary', requireAdmin, (req, res) => {
  try {
    const season = getActiveSeason();
    const config = getAdminConfig();
    const summary = antibot.buildSummary(season?.id ?? null, config);
    summary.responseMode = antibotResponses.getGlobalMode(config);
    summary.sanctionsApplied = summary.responseMode === 'enforce';
    res.json(summary);
  } catch (err) { console.error('[GET /api/admin/security/summary]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * GET /api/admin/security/events?limit=100&offset=0&type=&group=player|admin|system&days=1|7|30&userId=
 * Journal de sécurité (signaux, changements de niveau, audit admin), du plus récent au plus ancien.
 */
app.get('/api/admin/security/events', requireAdmin, (req, res) => {
  try {
    const limit  = intParam(req.query.limit,  { def: 100, min: 1, max: 500 });
    const offset = intParam(req.query.offset, { def: 0, min: 0 });
    const type   = typeof req.query.type === 'string' && /^[a-z_]{1,40}$/.test(req.query.type) ? req.query.type : null;
    const userId = /^\d{1,10}$/.test(String(req.query.userId ?? '')) ? parseInt(req.query.userId, 10) : null;
    const group  = Object.hasOwn(antibot.EVENT_GROUPS, String(req.query.group ?? '')) ? req.query.group : null;
    const days   = parseInt(req.query.days, 10);
    const sinceDays = antibot.EVENT_PERIODS.includes(days) ? days : null;
    res.json(antibot.listEvents({ limit, offset, type, group, sinceDays, userId }));
  } catch (err) { console.error('[GET /api/admin/security/events]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * GET /api/admin/security/player?q=<pseudo|id>&seasonId=
 * Fiche diagnostique d'un joueur (lecture seule) : progression retenue vs déclarée, compteurs,
 * score de risque expliqué, journal filtré, échantillons par sauvegarde, réponses appliquées.
 */
// ── Admin — Anti-bot → Extensions (#92) ──────────────────────────────────────

/** Catalogue des signatures, interrupteurs, comptes de test et journal court. */
app.get('/api/admin/antibot/extensions', requireAdmin, (req, res) => {
  try { res.json(extensionSignatures.adminView(getAdminConfig())); }
  catch (err) { console.error('[GET /api/admin/antibot/extensions]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** PUT { users: "pseudo, #12" } — comptes concernés par le mode « Mon compte de test » (5 au plus). */
app.put('/api/admin/antibot/extensions/test-users', requireAdmin, (req, res) => {
  try {
    const raw = String(req.body?.users ?? '').split(',').map(x => x.trim()).filter(Boolean);
    if (raw.length > extensionSignatures.MAX_TEST_USERS) return res.status(400).json({ error: `${extensionSignatures.MAX_TEST_USERS} comptes de test au plus.` });
    const ids = [];
    for (const q of raw) {
      const found = antibot.findPlayer(q);
      if (!found) return res.status(404).json({ error: `Compte introuvable : ${q.slice(0, 40)} (pseudo exact ou #ID).` });
      if (!ids.includes(found.id)) ids.push(found.id);
    }
    const value = ids.join(',');
    const previous = getAdminConfig().ab_ext_test_users ?? '';
    setAdminConfig('ab_ext_test_users', value);
    if (previous !== value) antibot.logSecurityEvent('admin_config', { details: { key: 'ab_ext_test_users', old: previous || null, new: value }, ip: req.ip });
    res.json({ ok: true, ...extensionSignatures.adminView(getAdminConfig()) });
  } catch (err) { console.error('[PUT /api/admin/antibot/extensions/test-users]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST { results, browser } — essai dans le navigateur de l'admin : résultat journalisé (audit), rien d'autre. */
app.post('/api/admin/antibot/extensions/check', requireAdmin, (req, res) => {
  try {
    const raw = req.body?.results && typeof req.body.results === 'object' ? req.body.results : {};
    const results = extensionSignatures.CATALOG.filter(s => s.probe && Object.hasOwn(raw, s.id))
      .map(s => ({ id: s.id, installed: raw[s.id]?.i === 1, active: raw[s.id]?.a > 0 }));
    antibot.logSecurityEvent('antibot_admin', { details: { action: 'extension_check', browser: String(req.body?.browser ?? '').slice(0, 40), results }, ip: req.ip });
    res.json({ ok: true, results });
  } catch (err) { console.error('[POST /api/admin/antibot/extensions/check]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

app.get('/api/admin/security/player', requireAdmin, (req, res) => {
  try {
    const found = antibot.findPlayer(req.query.q);
    if (!found) return res.status(404).json({ error: 'Joueur introuvable (pseudo exact ou identifiant).' });
    const seasonId = /^\d{1,10}$/.test(String(req.query.seasonId ?? '')) ? parseInt(req.query.seasonId, 10) : null;
    const config = getAdminConfig();
    const report = antibot.playerReport(found.id, { seasonId, config });
    // Lot C : état de défi / suspension, mesures d'activité, historique (lecture seule ici)
    if (report) report.lotC = antibotResponses.playerSection(found.id, { config });
    res.json(report);
  } catch (err) { console.error('[GET /api/admin/security/player]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Admin — Réponses anti-bot (#25 lot C) ─────────────────────────────────────
// Mode global dans Config (antibot_response_mode, défaut observe). Les actions ci-dessous sont
// tracées par l'audit admin (admin_action) et dans le journal (antibot_admin).

function _abAdminLog(req, details) {
  try { antibot.logSecurityEvent('antibot_admin', { userId: details.userId ?? null, details, ip: req.ip }); }
  catch (err) { console.error('[antibot] audit lot C', err.message); }
}

/** GET /api/admin/security/responses — mode, paramètres, compteurs 7 j, défis et suspensions récents. */
app.get('/api/admin/security/responses', requireAdmin, (req, res) => {
  try { res.json(antibotResponses.adminSummary({ config: getAdminConfig() })); }
  catch (err) { console.error('[GET /api/admin/security/responses]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/admin/security/player/:id/test-mode { enforce: bool } — essai « Appliqué » sur ce seul compte. */
app.post('/api/admin/security/player/:id/test-mode', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!getUserById(userId)) return res.status(404).json({ error: 'Joueur introuvable.' });
    const enforce = req.body?.enforce === true;
    const mode = antibotResponses.setForceMode(userId, enforce);
    _abAdminLog(req, { action: 'test_mode', userId, enforce });
    res.json({ ok: true, forceMode: mode, effectiveMode: antibotResponses.getUserMode(userId, getAdminConfig()) });
  } catch (err) { console.error('[POST test-mode]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * POST /api/admin/security/player/:id/test-threshold { minutes: 1–10 | null } — recette
 * autoclicker : seuil « minage continu » court pour ce seul compte en essai (expire en 2 h,
 * effacé par la fin de l'essai). Le réglage global ab_streak_min n'est pas modifié.
 */
app.post('/api/admin/security/player/:id/test-threshold', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!getUserById(userId)) return res.status(404).json({ error: 'Joueur introuvable.' });
    const raw = req.body?.minutes;
    if (raw !== null && typeof raw !== 'number') return res.status(400).json({ error: 'Champ "minutes" : nombre ou null attendu.' });
    const season = getActiveSeason();
    const r = antibotResponses.setTestThreshold(userId, raw, { seasonId: season?.id ?? null });
    if (r.error) return res.status(409).json({ error: r.error });
    _abAdminLog(req, { action: 'test_threshold', userId, minutes: raw });
    res.json({ ok: true, ...r });
  } catch (err) { console.error('[POST test-threshold]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/admin/security/player/:id/challenge — émet un défi d'essai (mode effectif du compte). */
app.post('/api/admin/security/player/:id/challenge', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!getUserById(userId)) return res.status(404).json({ error: 'Joueur introuvable.' });
    const season = getActiveSeason();
    if (!season) return res.status(409).json({ error: 'Aucune saison active.' });
    const r = antibotResponses.adminIssueChallenge(userId, season.id, { config: getAdminConfig() });
    if (r.error) return res.status(409).json({ error: r.error });
    _abAdminLog(req, { action: 'challenge', userId, challengeId: r.id, mode: r.mode });
    res.json({ ok: true, ...r });
  } catch (err) { console.error('[POST challenge]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/admin/security/player/:id/violation-level { level } — ajuste le palier (0 = remise à zéro). */
app.post('/api/admin/security/player/:id/violation-level', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const level = req.body?.level;
    if (!getUserById(userId)) return res.status(404).json({ error: 'Joueur introuvable.' });
    if (!Number.isInteger(level) || level < 0 || level > 50) return res.status(400).json({ error: 'Palier de 0 à 50 attendu.' });
    _abAdminLog(req, { action: 'violation_level', userId, level });
    res.json({ ok: true, level: antibotResponses.setViolationLevel(userId, level) });
  } catch (err) { console.error('[POST violation-level]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/admin/security/challenge/:id/cancel { note } — annule un défi en attente. */
app.post('/api/admin/security/challenge/:id/cancel', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!antibotResponses.cancelChallenge(id, { note: req.body?.note })) return res.status(404).json({ error: 'Aucun défi en attente avec cet identifiant.' });
    _abAdminLog(req, { action: 'cancel_challenge', challengeId: id });
    res.json({ ok: true });
  } catch (err) { console.error('[POST cancel challenge]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/admin/security/suspension/:id/lift { note } — lève une suspension active. */
app.post('/api/admin/security/suspension/:id/lift', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!antibotResponses.liftSuspension(id, { note: req.body?.note })) return res.status(404).json({ error: 'Aucune suspension active avec cet identifiant.' });
    _abAdminLog(req, { action: 'lift_suspension', suspensionId: id });
    res.json({ ok: true });
  } catch (err) { console.error('[POST lift]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Missions quotidiennes attribuées par le serveur (#68, étape B, drapeau OFF par défaut) ──

/** GET /api/me/missions → { live:false } (jeu inchangé) ou missions du jour, progression serveur, réclamations. */
app.get('/api/me/missions', requireUser, (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const uid = req.session.userId, view = missionsLive.playerView(uid);
    if (view.live) { _firstDayEgg(uid, 'view'); view.firstDay = require('./firstDayEgg').playerView(uid); }   // #286
    res.json(view);
  }
  catch (err) { console.error('[GET /api/me/missions]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * POST /api/me/missions/claim
 * Body : { slot, day, controllerId } — réclamation unique (rejeu = même résultat, aucun double gain).
 * Retourne { ok, replayed, reward, newCoins, newGems, revision }.
 */
app.post('/api/me/missions/claim', limit.chest, requireUser, (req, res) => {
  try {
    const { slot, day, controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const userId = req.session.userId;
    let r;
    try {
      r = missionsLive.claim(userId, { slot, day: typeof day === 'string' ? day : null, mayWrite: () => playSession.mayWrite(userId, controllerId) });
    } catch (err) {
      if (!(err instanceof missionsLive.MissionError)) throw err;
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(userId));
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    // Registre de gemmes (#49) : gemmes données par le serveur, pas un écart déclaré par le client
    if (!r.replayed && r.reward.gems > 0 && gemLedger.getMode() !== 'off') {
      try { gemLedger.credit(userId, r.reward.gems, `mission:${missionsLive.today()}:${r.slot}`, { reason: 'daily_mission' }); }
      catch (err) { if (err.code !== 'no_account') console.error('[POST /api/me/missions/claim] gemmes', err.message); }
    }
    const firstDayFind = _firstDayEgg(userId, 'claim');   // #286
    res.json({ ok: true, replayed: r.replayed, reward: r.reward, newCoins: r.coins, newCoinsCents: r.coinsCents, newGems: r.gems, revision: r.revision,
      bonusGranted: !!r.bonusGranted, boost: r.boost ?? null, ...(firstDayFind ? { firstDayEgg: firstDayFind } : {}) });
  } catch (err) {
    console.error('[POST /api/me/missions/claim]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/** GET /api/me/missions/week → { live:false } ou missions de la semaine, semaine précédente encore réclamable, historique (#217). */
app.get('/api/me/missions/week', requireUser, (req, res) => {
  try { res.set('Cache-Control', 'no-store'); res.json(weeklyMissions.playerView(req.session.userId)); }
  catch (err) { console.error('[GET /api/me/missions/week]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** POST /api/me/missions/week/claim — Body : { slot, seasonId, controllerId }. Réclamation unique (rejeu = même résultat). */
app.post('/api/me/missions/week/claim', limit.chest, requireUser, (req, res) => {
  try {
    const { slot, seasonId, controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    const userId = req.session.userId;
    let r;
    try { r = weeklyMissions.claim(userId, { slot, seasonId, mayWrite: () => playSession.mayWrite(userId, controllerId) }); }
    catch (err) {
      if (!(err instanceof missionsLive.MissionError)) throw err;
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(userId));
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    if (!r.replayed && r.gemsGained > 0 && gemLedger.getMode() !== 'off') {
      try { gemLedger.credit(userId, r.gemsGained, `week:${r.seasonId}:${r.slot}`, { reason: 'weekly_mission' }); }
      catch (err) { if (err.code !== 'no_account') console.error('[POST /api/me/missions/week/claim] gemmes', err.message); }
    }
    res.json({ ok: true, replayed: r.replayed, reward: weeklyMissions.describe(r.reward), bonus: weeklyMissions.describe(r.bonus), newCoins: r.coins, newCoinsCents: r.coinsCents,
      newGems: r.gems, newRelicFragments: r.fragments, revision: r.revision });
  } catch (err) { console.error('[POST /api/me/missions/week/claim]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Coffres achetables ────────────────────────────────────────────────────────

/**
 * GET /api/shop/chests
 * Public, lecture seule : coûts effectifs, limites, probabilités exactes et règles de quantité des
 * coffres — la table même utilisée par rollChest (fenêtre « Récompenses et chances », #20).
 */
app.get('/api/shop/chests', (req, res) => {
  try {
    res.json(describeChests(getAdminConfig()));
  } catch (err) {
    console.error('[GET /api/shop/chests]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/me/shop/chest/open
 * Body : { chestId: 'simple' | 'rare' | 'antique' }
 *
 * Valide le coût côté serveur, tire la récompense et met à jour la sauvegarde.
 * Le client ne peut pas influencer le tirage ni falsifier le coût.
 * Retourne : { ok, reward, boughtThisSeason, cost, newCoins, newRelicFragments }
 */
app.post('/api/me/shop/chest/open', limit.chest, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });

    const { chestId, controllerId } = req.body ?? {};
    if (!SHOP_CHESTS[chestId]) return res.status(400).json({ error: 'Coffre inconnu.' });
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }

    const userId = req.session.userId;
    const config = getAdminConfig();

    // Lecture, débit/crédit et journalisation dans une seule transaction :
    // si une étape échoue, la sauvegarde n'est pas modifiée.
    const outcome = runTransaction(() => {
      if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
      const row = getUserSave(userId);
      if (!row) return { status: 404, error: 'Sauvegarde introuvable. Jouez d\'abord quelques blocs !' };

      let data;
      try { data = JSON.parse(row.data); }
      catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }

      let result;
      // Consommables rares (#147) : bombe/rune versée dans CETTE transaction, sinon la ligne « pièces » principale
      const grantLoot = row => chestLoot.grant(userId, row, { source: 'shop', chestId });
      try { result = rollChest(chestId, data, config, { grantLoot }); }
      catch (err) { return { status: 400, error: err.message }; }

      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'chest_shop_open', { chestId, rewardType: result.reward.type, ...(result.reward.item ? { item: result.reward.item } : {}) });
      return { data, result, revision: version };
    });

    if (outcome.error) return res.status(outcome.status).json({ error: outcome.error, ...(outcome.notController ? { notController: true } : {}),
      ...(outcome.adminReset ? { adminReset: true } : {}) });

    const { data, result, revision } = outcome;
    res.json({
      ok:                true,
      revision,
      reward:            result.reward,
      boughtThisSeason:  result.boughtThisSeason,
      cost:              result.cost,
      newCoins:          data.coins,
      newCoinsCents:     data.coinsCents,   // solde exact au centime (#113)
      newRelicFragments: data.relicFragments ?? 0,
    });
  } catch (err) {
    console.error('[POST /api/me/shop/chest/open]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Centre d'actualités (#50) : cloche du jeu, annonces, mise en forme IA ──────

function newsRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof news.NewsError) return res.status(err.status).json({ error: err.message, details: err.details });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
const newsId = req => intParam(req.params.id, { def: 0, min: 1 });

// Jeu : annonces visibles (« À venir », « Dernières »), non lues et préférences du compte connecté.
app.get('/api/news', limit.news, newsRoute('GET /api/news', req => news.publicView(req.session.userId || null)));
app.post('/api/news/seen', limit.news, requireUser, newsRoute('POST /api/news/seen', req => news.markSeen(req.session.userId, new Date(), { notices: req.body?.notices })));
app.put('/api/news/prefs', limit.news, requireUser, newsRoute('PUT /api/news/prefs', req => ({ prefs: news.setPrefs(req.session.userId, req.body ?? {}) })));
// Nouveautés au retour (#102) : récapitulatif unique, états par annonce, « Lire plus tard », historique paginé
app.get('/api/news/recap', limit.news, requireUser, newsRoute('GET /api/news/recap',
  req => whatsNew.recap(req.session.userId, { check: req.query.check === '1' })));
app.post('/api/news/viewed', limit.news, requireUser, newsRoute('POST /api/news/viewed', req => whatsNew.markViewed(req.session.userId, req.body?.ids)));
app.post('/api/news/read', limit.news, requireUser, newsRoute('POST /api/news/read', req => whatsNew.markRead(req.session.userId, req.body?.ids)));
app.post('/api/news/later', limit.news, requireUser, newsRoute('POST /api/news/later', req => whatsNew.later(req.session.userId)));
app.post('/api/news/recap-shown', limit.news, requireUser, newsRoute('POST /api/news/recap-shown', req => whatsNew.shown(req.session.userId)));
app.get('/api/news/changes', limit.news, newsRoute('GET /api/news/changes', req => whatsNew.history(req.session.userId || null, {
  offset: intParam(req.query.offset, { def: 0, min: 0, max: 10000 }), limit: intParam(req.query.limit, { def: 20, min: 1, max: 50 }),
  kind: String(req.query.kind || '') || null })));

// Notifications du téléphone (#209) : opt-in par appareil et par catégorie
require('./pushRoutes').registerPushRoutes(app, { limit, requireUser, requireAdmin });

// Points « nouveau » sur les fonctionnalités jamais consultées (#164) : état serveur par compte, multi-appareils.
function discoverRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof discovery.DiscoveryError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
app.get('/api/discover', limit.news, discoverRoute('GET /api/discover', req => discovery.playerView(req.session.userId || null)));
app.post('/api/discover/seen', limit.news, requireUser, discoverRoute('POST /api/discover/seen', req => discovery.markSeen(req.session.userId, req.body?.keys)));
app.get('/api/admin/discover', requireAdmin, discoverRoute('GET /api/admin/discover', () => discovery.adminView()));
app.put('/api/admin/discover', requireAdmin, discoverRoute('PUT /api/admin/discover', req => {
  const out = discovery.updateSettings(req.body ?? {});
  try { require('./news')._internal._log(null, 'discover_settings', out); } catch (_) { /* journal facultatif */ }
  return { settings: out, ...discovery.adminView() };
}));

// Tutoriel de première partie (#79) : état par compte (jamais commencé / en cours / terminé / passé).
app.get('/api/me/tutorial', limit.tutorial, requireUser, (req, res) => {
  try { res.set('Cache-Control', 'no-store'); res.json({ tutorial: tutorial.get(req.session.userId) }); }
  catch (err) { console.error('[GET /api/me/tutorial]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
app.put('/api/me/tutorial', limit.tutorial, requireUser, (req, res) => {
  try { res.json({ tutorial: tutorial.set(req.session.userId, req.body ?? {}) }); }
  catch (err) {
    if (err instanceof tutorial.TutorialError) return res.status(err.status).json({ error: err.message });
    console.error('[PUT /api/me/tutorial]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// Panel : liste, création (toujours en brouillon), modification, publication/programmation, archivage, journal.
app.get('/api/admin/news', requireAdmin, newsRoute('GET /api/admin/news',
  req => ({ ...news.listAdmin({ status: String(req.query.status || 'all'), category: req.query.category ? String(req.query.category) : null }), proposals: news.listProposals() })));
app.put('/api/admin/news/settings', requireAdmin, newsRoute('PUT /api/admin/news/settings', req => ({ settings: news.updateSettings(req.body ?? {}) })));
app.post('/api/admin/news', requireAdmin, newsRoute('POST /api/admin/news', req => ({ item: news.createItem(req.body ?? {}) })));
app.put('/api/admin/news/:id', requireAdmin, newsRoute('PUT /api/admin/news/:id', req => ({ item: news.updateItem(newsId(req), req.body ?? {}) })));
app.post('/api/admin/news/:id/publish', requireAdmin, newsRoute('POST /api/admin/news/:id/publish',
  req => ({ item: news.publishItem(newsId(req), { at: req.body?.at || null }) })));
app.post('/api/admin/news/:id/unpublish', requireAdmin, newsRoute('POST /api/admin/news/:id/unpublish', req => ({ item: news.unpublishItem(newsId(req)) })));
app.post('/api/admin/news/:id/deliver', requireAdmin, newsRoute('POST /api/admin/news/:id/deliver',   // Bientôt → Nouveautés (#121)
  req => ({ item: news.deliverItem(newsId(req), { appLink: req.body?.appLink || null }) })));
app.post('/api/admin/news/:id/archive', requireAdmin, newsRoute('POST /api/admin/news/:id/archive', req => ({ item: news.archiveItem(newsId(req)) })));
app.post('/api/admin/news-ai', requireAdmin, newsRoute('POST /api/admin/news-ai', req => ({ proposal: news.startProposal({ text: req.body?.text }).proposal })));
app.get('/api/admin/news-ai/:id', requireAdmin, newsRoute('GET /api/admin/news-ai/:id', req => {
  const proposal = news.getProposal(newsId(req));
  if (!proposal) throw new news.NewsError(404, 'Proposition introuvable.');
  return { proposal };
}));
app.delete('/api/admin/news-ai/:id', requireAdmin, newsRoute('DELETE /api/admin/news-ai/:id', req => { news.discardProposal(newsId(req)); return { ok: true }; }));

// ── Événements mensuels (#56) : objets exclusifs, calendrier, admin ──────────

function eventRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof monthlyEvents.EventError) return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
const eventId = req => String(req.params.id || '');

// Jeu : événements en cours (objets trouvés ou « ? »), à venir (publics, J-7) et souvenirs du joueur.
app.get('/api/events', limit.news, eventRoute('GET /api/events', req => {
  const view = monthlyEvents.publicView(req.session.userId || null);
  // #81 (04/12) : effet EN JEU de chaque souvenir POSSÉDÉ (jamais d'un objet non découvert), un par type
  const mine = souvenirEffects.forPlayer(req.session.userId || null);
  // Liste à plat (effet principal puis second effet v2 « pioche économe », même source) → un bonus par fiche
  const byKey = new Map();
  for (const b of mine.bonuses) {
    if (!b.source || b.source.eventId == null) continue;   // trophée hebdomadaire (#100) : affiché dans Collection, pas ici
    const k = `${b.source.eventId}/${b.source.itemId}`;
    const e = { kind: b.kind, value: b.value, target: b.target, schedule: b.schedule };
    if (!byKey.has(k)) byKey.set(k, e); else (byKey.get(k).extras ??= []).push(e);
  }
  for (const ev of [...view.active, ...view.souvenirs]) {
    for (const it of ev.items) {
      const b = it.found && byKey.get(`${ev.id}/${it.id}`);
      if (b) it.bonus = b;
    }
  }
  // caps = bornes techniques seulement ; stacking 'uncapped' : aucun plafond de cumul (décision du 05/12)
  view.souvenirBonus = { enabled: mine.enabled, caps: mine.caps, stacking: mine.stacking, count: byKey.size };   // souvenirs (types) avec un bonus, pas d'effets
  return view;
}));
// Bonus des souvenirs possédés appliqués par le jeu (#81, 04/12) : un par TYPE, types distincts additionnés sans plafond (05/12) ; invité ou mode OFF → []
app.get('/api/me/souvenir-bonuses', limit.news, (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const fp = souvenirEffects.forPlayer(req.session.userId || null);
    // #108 : noms et icônes des souvenirs possédés porteurs d'un effet (fiche « Ta pioche »), jamais d'inconnu
    // 🎁 Bonus du jour des missions (#68, 06/12) : boost de pièces acquis en cours (sinon null), appliqué par le jeu
    let dayBoost = null;
    try { dayBoost = missionsLive.activeBoost(req.session.userId || null); } catch (_) { dayBoost = null; }
    // Récolte (#204, #210) : centièmes ajoutés à chaque bloc cassé à la main, par matériau — affichage de la fiche du bloc seulement
    let harvest = {};
    try { harvest = req.session.userId ? require('./harvest').totalsOf(req.session.userId) : {}; } catch (err) { console.error('[GET /api/me/souvenir-bonuses] récolte', err.message); }
    res.json({ ok: true, ...fp, labels: souvenirEffects.labelsFor(fp.bonuses), harvest, dayBoost });
  } catch (err) { console.error('[GET /api/me/souvenir-bonuses]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
// Fenêtre de découverte (#56, 10/11) : acquisitions réelles pas encore fermées, puis acquittement par le joueur
app.get('/api/me/event-discoveries', limit.news, (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, discoveries: monthlyEvents.pendingDiscoveries(req.session.userId) });
  } catch (err) { console.error('[GET /api/me/event-discoveries]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
app.post('/api/me/event-discoveries/ack', limit.save, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, acked: monthlyEvents.ackDiscoveries(req.session.userId, req.body?.ids) });
  } catch (err) { console.error('[POST /api/me/event-discoveries/ack]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

// ── Souvenirs : doubles et échanges (#93) — tout OFF par défaut, activation = décision du propriétaire ──
const souvenirInventory = require('./souvenirInventory');
function souvenirRoute(label, fn, { auth = true } = {}) {
  return (req, res) => {
    if (auth && !req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof souvenirInventory.SouvenirError) return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
const tradeId = req => intParam(req.params.id, { def: 0, min: 1 });
// Inventaire du joueur (lecture seule) et état des fonctionnalités : toujours disponible.
app.get('/api/souvenirs/inventory', limit.news, souvenirRoute('GET /api/souvenirs/inventory', req => {
  const s = souvenirInventory.settings();
  return { ...souvenirInventory.inventory(req.session.userId), duplicates: s.duplicates_enabled === 1, trades: s.trades_enabled === 1 };
}));
// Échanges (#93, GO du propriétaire du 17/12) : accès public (`trades_enabled`) ou avant-première par compte (« souvenir_trades ») ;
// 403 `trades_disabled` / `trades_stopped` sinon. `/access` ne renvoie jamais d'erreur (le client cache l'onglet).
app.get('/api/souvenirs/trades/access', limit.news, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const a = souvenirInventory.tradeAccess(req.session.userId || null);
    const unread = a.allowed ? souvenirInventory.notices(req.session.userId).length : 0;
    res.json({ allowed: a.allowed, public: a.public, unread });
  } catch (err) { console.error('[GET /api/souvenirs/trades/access]', err); res.json({ allowed: false, public: false, unread: 0 }); }
});
app.get('/api/souvenirs/trades', limit.news, souvenirRoute('GET /api/souvenirs/trades', req => souvenirInventory.playerView(req.session.userId)));
app.get('/api/souvenirs/trades/players', limit.profile, souvenirRoute('GET /api/souvenirs/trades/players',
  req => souvenirInventory.searchPlayers(req.session.userId, String(req.query.q ?? '').slice(0, 40))));
app.get('/api/souvenirs/trades/players/:username', limit.profile, souvenirRoute('GET /api/souvenirs/trades/players/:username',
  req => souvenirInventory.playerCards(req.session.userId, String(req.params.username ?? '').slice(0, 40))));
app.post('/api/souvenirs/trades/notices/seen', limit.news, souvenirRoute('POST /api/souvenirs/trades/notices/seen', req => {
  const up = req.body?.upToId;
  return { seen: souvenirInventory.markNoticesSeen(req.session.userId, up == null ? null : intParam(up, { def: 0, min: 0 })) };
}));
app.post('/api/souvenirs/trades', limit.shop, souvenirRoute('POST /api/souvenirs/trades', req => ({ trade: souvenirInventory.propose(req.session.userId,
  { to: req.body?.to, offer: req.body?.offer, want: req.body?.want, requestId: req.body?.requestId }) })));
for (const action of ['accept', 'decline', 'cancel']) {
  app.post(`/api/souvenirs/trades/:id/${action}`, limit.shop, souvenirRoute(`POST /api/souvenirs/trades/:id/${action}`,
    req => ({ trade: souvenirInventory[action](req.session.userId, tradeId(req), { version: req.body?.version ?? null }) })));
}
// Offres publiques (#93, retour du propriétaire du 19/12) : publier, lister (filtres côté client), accepter directement ;
// suggestions de partenaires sans saisie. Annulation d'une offre : route `/:id/cancel` ci-dessus (même moteur).
app.get('/api/souvenirs/trades/offers', limit.profile, souvenirRoute('GET /api/souvenirs/trades/offers',
  req => souvenirInventory.publicOffers(req.session.userId)));
app.get('/api/souvenirs/trades/suggestions', limit.profile, souvenirRoute('GET /api/souvenirs/trades/suggestions',
  req => souvenirInventory.suggestPartners(req.session.userId)));
app.post('/api/souvenirs/trades/offers', limit.shop, souvenirRoute('POST /api/souvenirs/trades/offers', req => ({ trade: souvenirInventory.publishOffer(req.session.userId,
  { offer: req.body?.offer, want: req.body?.want, requestId: req.body?.requestId }) })));
app.post('/api/souvenirs/trades/offers/:id/accept', limit.shop, souvenirRoute('POST /api/souvenirs/trades/offers/:id/accept',
  req => ({ trade: souvenirInventory.acceptOffer(req.session.userId, tradeId(req), { version: req.body?.version ?? null }) })));
app.post('/api/souvenirs/trades/:id/counter', limit.shop, souvenirRoute('POST /api/souvenirs/trades/:id/counter', req => ({ trade: souvenirInventory.counter(req.session.userId,
  tradeId(req), { want: req.body?.want, version: req.body?.version ?? null, requestId: req.body?.requestId }) })));
// Admin : état, réglages (activation avec confirmation explicite), règles de doubles, simulation, retour arrière.
app.get('/api/admin/souvenirs', requireAdmin, souvenirRoute('GET /api/admin/souvenirs', () => souvenirInventory.adminView(), { auth: false }));
app.put('/api/admin/souvenirs/settings', requireAdmin, souvenirRoute('PUT /api/admin/souvenirs/settings', req => {
  const input = req.body?.settings ?? {};
  // #93 (17/12) : ouverture PUBLIQUE des échanges = décision distincte du propriétaire, après la recette privée → « GO » tapé
  if (Number(input.trades_enabled) === 1 && souvenirInventory.settings().trades_enabled !== 1 && req.body?.go !== 'GO') {
    throw new souvenirInventory.SouvenirError(400, 'Ouverture des échanges à tous : tape « GO » (décision écrite du propriétaire).', 'go_required');
  }
  return { settings: souvenirInventory.updateSettings(input, { confirm: req.body?.confirm === true }) };
}, { auth: false }));
app.put('/api/admin/souvenirs/rules/:eventId/:itemId', requireAdmin, souvenirRoute('PUT /api/admin/souvenirs/rules',
  req => ({ rules: souvenirInventory.setRule(String(req.params.eventId).slice(0, 40), String(req.params.itemId).slice(0, 40), req.body ?? {}, { confirm: req.body?.confirm === true }) }), { auth: false }));
app.get('/api/admin/souvenirs/simulate/:eventId', requireAdmin, souvenirRoute('GET /api/admin/souvenirs/simulate', req => {
  const ev = monthlyEvents.getEvent(String(req.params.eventId).slice(0, 40));
  if (!ev) throw new souvenirInventory.SouvenirError(404, 'Événement introuvable.');
  const num = (v, d, lo, hi) => { const n = Number(v ?? d); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  return souvenirInventory.simulateDuplicates(ev, { players: Math.round(num(req.query.players, 10000, 100, 10000)),
    factor: num(req.query.factor, 0.1, 0, 1), maxCopies: Math.round(num(req.query.maxCopies, 3, 1, souvenirInventory.HARD_MAX_COPIES)),
    days: req.query.days ? Math.round(num(req.query.days, 31, 1, 62)) : null });
}, { auth: false }));
app.get('/api/admin/souvenirs/trades', requireAdmin, souvenirRoute('GET /api/admin/souvenirs/trades',
  req => souvenirInventory.adminTrades({ status: req.query.status ? String(req.query.status).slice(0, 20) : null, limit: intParam(req.query.limit, { def: 50, min: 1, max: 200 }) }), { auth: false }));
app.post('/api/admin/souvenirs/trades/:id/rollback', requireAdmin, souvenirRoute('POST /api/admin/souvenirs/trades/:id/rollback',
  req => souvenirInventory.adminRollback(tradeId(req), { reason: req.body?.reason }), { auth: false }));

// Panel : liste + calendrier + IA, création/édition en brouillon, planification, retour en brouillon, révisions.
app.get('/api/admin/events', requireAdmin, eventRoute('GET /api/admin/events', () => monthlyEvents.adminView()));
// Préparation du mois prochain et calendrier navigable (#56, 08/11) : lecture seule ; `at` simule une autre heure sans rien modifier
app.get('/api/admin/events/preparation', requireAdmin, eventRoute('GET /api/admin/events/preparation', req => {
  const at = req.query.at ? Date.parse(String(req.query.at)) : Date.now();
  if (!Number.isFinite(at)) throw new monthlyEvents.EventError(400, 'Heure simulée invalide (ISO).');
  return { preparation: monthlyEvents.preparation(at), simulated: !!req.query.at };
}));
app.get('/api/admin/events/calendar', requireAdmin, eventRoute('GET /api/admin/events/calendar',
  req => ({ calendar: monthlyEvents.proposeCalendar(intParam(req.query.year, { def: monthlyEvents.monthOf(Date.now()).year, min: 2024, max: 2100 })) })));
app.post('/api/admin/events', requireAdmin, eventRoute('POST /api/admin/events', req => ({ event: monthlyEvents.createEvent(req.body ?? {}) })));
app.post('/api/admin/events/test', requireAdmin, eventRoute('POST /api/admin/events/test',
  req => ({ event: monthlyEvents.createTestEvent({ testers: req.body?.testers, minutes: req.body?.minutes }) })));
app.post('/api/admin/events/simulate', requireAdmin, eventRoute('POST /api/admin/events/simulate',
  req => monthlyEvents.simulate(monthlyEvents.normalizeEvent(req.body?.event ?? {}),
    { depth: intParam(req.body?.depth, { def: 50, min: 0, max: 100000 }), blocksPerDay: intParam(req.body?.blocksPerDay, { def: 300, min: 1, max: 100000 }) })));
app.put('/api/admin/events/:id', requireAdmin, eventRoute('PUT /api/admin/events/:id', req => ({ event: monthlyEvents.updateEvent(eventId(req), req.body ?? {}) })));
app.post('/api/admin/events/:id/schedule', requireAdmin, eventRoute('POST /api/admin/events/:id/schedule',
  req => ({ event: monthlyEvents.scheduleEvent(eventId(req), { confirmRates: req.body?.confirmRates === true, confirmPublic: req.body?.confirmPublic === true,
    confirmElapsed: req.body?.confirmElapsed === true }) })));
// Recette #56-C : événement TEST en brouillon → bornes recalées sur maintenant + planification, atomiquement.
app.post('/api/admin/events/:id/start-now', requireAdmin, eventRoute('POST /api/admin/events/:id/start-now',
  req => ({ event: monthlyEvents.startTestNow(eventId(req), { minutes: req.body?.minutes }) })));
// #65 : images de la fiche → images vues des joueurs (action explicite, aucun changement de statut ni de drops)
app.post('/api/admin/events/:id/publish-images', requireAdmin, eventRoute('POST /api/admin/events/:id/publish-images', req => monthlyEvents.publishImages(eventId(req))));
app.put('/api/admin/events/:id/items/:itemId/lore', requireAdmin, eventRoute('PUT /api/admin/events/:id/items/:itemId/lore',
  req => ({ lore: monthlyEvents.setItemLore(eventId(req), String(req.params.itemId ?? '').slice(0, 40), req.body ?? {}) })));
// Recette #56-K : souvenirs PROPOSÉS (brouillon ou planifié ; ni drop ni affichage joueur avant « Publier les propositions »)
const itemParam = req => String(req.params.itemId ?? '').slice(0, 40);
app.post('/api/admin/events/:id/proposals', requireAdmin, eventRoute('POST /api/admin/events/:id/proposals',
  req => ({ event: monthlyEvents.addProposal(eventId(req), req.body ?? {}) })));
app.put('/api/admin/events/:id/proposals/:itemId', requireAdmin, eventRoute('PUT /api/admin/events/:id/proposals/:itemId',
  req => ({ event: monthlyEvents.updateProposal(eventId(req), itemParam(req), req.body ?? {}) })));
app.delete('/api/admin/events/:id/proposals/:itemId', requireAdmin, eventRoute('DELETE /api/admin/events/:id/proposals/:itemId',
  req => ({ event: monthlyEvents.removeProposal(eventId(req), itemParam(req)) })));
app.post('/api/admin/events/:id/proposals-publish', requireAdmin, eventRoute('POST /api/admin/events/:id/proposals-publish',
  req => monthlyEvents.publishProposals(eventId(req), { itemIds: req.body?.itemIds, confirmRates: req.body?.confirmRates === true })));
app.post('/api/admin/events/:id/proposals-unpublish', requireAdmin, eventRoute('POST /api/admin/events/:id/proposals-unpublish',
  req => monthlyEvents.unpublishProposals(eventId(req), { itemIds: req.body?.itemIds })));
app.put('/api/admin/events/:id/target', requireAdmin, eventRoute('PUT /api/admin/events/:id/target',
  req => ({ event: monthlyEvents.setItemTarget(eventId(req), req.body?.itemTarget) })));
app.post('/api/admin/events/:id/unschedule', requireAdmin, eventRoute('POST /api/admin/events/:id/unschedule', req => ({ event: monthlyEvents.unscheduleEvent(eventId(req)) })));
app.get('/api/admin/events/:id/revisions', requireAdmin, eventRoute('GET /api/admin/events/:id/revisions', req => ({ revisions: monthlyEvents.listRevisions(eventId(req)) })));
app.post('/api/admin/events/:id/restore', requireAdmin, eventRoute('POST /api/admin/events/:id/restore',
  req => ({ event: monthlyEvents.restoreRevision(eventId(req), intParam(req.body?.revision, { def: 0, min: 1 })) })));
app.post('/api/admin/events-ai', requireAdmin, eventRoute('POST /api/admin/events-ai',
  req => ({ job: monthlyEvents.startAiDraft({ concept: req.body?.concept, startsAt: req.body?.startsAt, endsAt: req.body?.endsAt, itemCount: req.body?.itemCount }).job })));
app.get('/api/admin/events-ai/:id', requireAdmin, eventRoute('GET /api/admin/events-ai/:id', req => {
  const job = monthlyEvents.getAiJob(intParam(req.params.id, { def: 0, min: 1 }));
  if (!job) throw new monthlyEvents.EventError(404, 'Génération introuvable.');
  return { job };
}));

// ── Bêta fermée (#57) : bandeau, invitations, signalements ────────────────────

function betaRoute(label, fn) {
  return (req, res) => {
    try { res.json(fn(req)); }
    catch (err) {
      if (err instanceof beta.BetaError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

// Configuration lue par le jeu (bandeau, mode d'inscription, lien Discord, textes).
app.get('/api/beta/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  betaRoute('GET /api/beta/config', () => beta.publicConfig())(req, res);
});

// Signalement de bug (joueur connecté ou invité) : diagnostic seulement si la case est cochée.
// État d'un lien d'invitation (#57) : l'invité est accueilli, ou sait tout de suite que le lien a expiré.
app.get('/api/beta/invite/:code', limit.inviteCheck,
  betaRoute('GET /api/beta/invite/:code', req => beta.inviteStatus(req.params.code)));

app.post('/api/beta/reports', limit.feedback,
  betaRoute('POST /api/beta/reports', req => ({ report: beta.createReport(req.session.userId, req.body) })));

// Suivi par le joueur connecté de ses signalements (statut, correction).
app.get('/api/beta/reports/mine', requireUser,
  betaRoute('GET /api/beta/reports/mine', req => ({ reports: beta.listMyReports(req.session.userId) })));

app.get('/api/admin/beta', requireAdmin, betaRoute('GET /api/admin/beta', () => beta.adminSummary()));
app.put('/api/admin/beta/settings', requireAdmin,
  betaRoute('PUT /api/admin/beta/settings', req => ({ settings: beta.updateSettings(req.body) })));
// Auteur des actions de gestion (#80) : une seule clé admin, on note la voie (panel ou script).
const betaActor = req => `admin (${req.adminVia})`;
app.post('/api/admin/beta/invites', requireAdmin,
  betaRoute('POST /api/admin/beta/invites', req => ({ invites: beta.createInvites(req.body, new Date(), betaActor(req)) })));
app.post('/api/admin/beta/invites/:id/revoke', requireAdmin,
  betaRoute('POST /api/admin/beta/invites/:id/revoke', req => ({ ok: true, ...beta.revokeInvite(req.params.id, betaActor(req)) })));
// #80 : archiver / réafficher un lien, retirer / réintégrer un testeur, archiver / réafficher un retour.
// Toutes réversibles, idempotentes (`changed: false` si rien à faire), journalisées dans beta_audit.
app.post('/api/admin/beta/invites/:id/archive', requireAdmin,
  betaRoute('POST /api/admin/beta/invites/:id/archive', req => ({ ok: true, ...beta.archiveInvite(req.params.id, betaActor(req)) })));
app.post('/api/admin/beta/invites/:id/unarchive', requireAdmin,
  betaRoute('POST /api/admin/beta/invites/:id/unarchive', req => ({ ok: true, ...beta.unarchiveInvite(req.params.id, betaActor(req)) })));
app.post('/api/admin/beta/testers/:userId/remove', requireAdmin,
  betaRoute('POST /api/admin/beta/testers/:userId/remove', req => ({ ok: true, ...beta.removeTester(req.params.userId, req.body, betaActor(req)) })));
app.post('/api/admin/beta/testers/:userId/restore', requireAdmin,
  betaRoute('POST /api/admin/beta/testers/:userId/restore', req => ({ ok: true, ...beta.restoreTester(req.params.userId, betaActor(req)) })));
app.post('/api/admin/beta/reports/:id/archive', requireAdmin,
  betaRoute('POST /api/admin/beta/reports/:id/archive', req => ({ ok: true, ...beta.archiveReport(req.params.id, betaActor(req)) })));
app.post('/api/admin/beta/reports/:id/unarchive', requireAdmin,
  betaRoute('POST /api/admin/beta/reports/:id/unarchive', req => ({ ok: true, ...beta.unarchiveReport(req.params.id, betaActor(req)) })));
app.get('/api/admin/beta/reports', requireAdmin,
  betaRoute('GET /api/admin/beta/reports', req => beta.listReports({
    status: req.query.status, archived: req.query.archived === '1' ? true : req.query.archived === 'all' ? 'all' : false,
  })));
app.put('/api/admin/beta/reports/:id', requireAdmin,
  betaRoute('PUT /api/admin/beta/reports/:id', req => ({ report: beta.updateReport(req.params.id, req.body) })));

// ── Parrainage bêta (#99) : lien personnel, inscriptions rattachées, +1 fragment par filleul actif ──
function referralRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof referral.ReferralError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
// État public d'un lien : valable ou non, sans aucune information sur le parrain.
app.get('/api/referral/:code', limit.inviteCheck,
  referralRoute('GET /api/referral/:code', req => referral.linkStatus(req.params.code)));
// Carte « Inviter des amis » : lien, compteurs agrégés, règles en vigueur.
app.get('/api/me/referral', requireUser,
  referralRoute('GET /api/me/referral', req => ({ ...referral.playerView(req.session.userId, mailer.baseUrl),
    referee: referral.refereeInfo(req.session.userId), egg: referralEgg.playerView(req.session.userId) })));
/**
 * POST /api/me/referral/collect — Body : { controllerId }
 * Verse dans la sauvegarde du parrain les fragments crédités (lecture, crédit, révision et marquage
 * dans une transaction, comme l'ouverture d'un coffre) : un rejeu ne verse rien de plus.
 */
app.post('/api/me/referral/collect', limit.chest, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const userId = req.session.userId;
    const out = runTransaction(() => {
      if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
      if (!referral.pendingDelivery(userId)) return { delivered: 0 };
      const row = getUserSave(userId);
      if (!row) return { status: 404, error: 'Sauvegarde introuvable : joue quelques blocs puis réessaie.' };
      let data;
      try { data = JSON.parse(row.data); } catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }
      const d = referral.deliverInto(userId, data);
      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'referral_fragments_delivered', { fragments: d.fragments, referrals: d.count });
      return { delivered: d.fragments, count: d.count, revision: version, newRelicFragments: data.relicFragments };
    });
    if (out.error) return res.status(out.status).json({ error: out.error, ...(out.notController ? { notController: true } : {}),
      ...(out.adminReset ? { adminReset: true } : {}) });
    res.json({ ok: true, ...out });
  } catch (err) {
    console.error('[POST /api/me/referral/collect]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});
const referralActor = req => `admin (${req.adminVia})`;

// ── Trophées de collection hebdomadaire complète (#100) ───────────────────────
// Seuls les trophées OBTENUS par le joueur connecté sont décrits (récompense secrète avant 7/7).
app.get('/api/me/weekly-trophies', limit.news, (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, ...weeklyTrophies.forPlayer(req.session.userId) });
  } catch (err) { console.error('[GET /api/me/weekly-trophies]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
// Popup « Collection terminée ! » vue : plus jamais remontrée (tous appareils)
app.post('/api/me/weekly-trophies/:seriesId/seen', limit.news, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const id = String(req.params.seriesId || '');
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(id)) return res.status(400).json({ error: 'Série invalide.' });
    res.json({ ok: true, changed: weeklyTrophies.markSeen(req.session.userId, id) });
  } catch (err) { console.error('[POST /api/me/weekly-trophies/seen]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
/**
 * POST /api/me/weekly-trophies/collect — Body : { controllerId }
 * Verse dans la sauvegarde les fragments des trophées obtenus (lecture, crédit, révision et marquage dans
 * une transaction, comme Discord #104 / parrainage #99) : un rejeu ne verse rien de plus.
 */
app.post('/api/me/weekly-trophies/collect', limit.chest, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const userId = req.session.userId;
    const out = runTransaction(() => {
      if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
      if (!weeklyTrophies.pendingDelivery(userId)) return { delivered: 0 };
      const row = getUserSave(userId);
      if (!row) return { status: 404, error: 'Sauvegarde introuvable : joue quelques blocs puis réessaie.' };
      let data;
      try { data = JSON.parse(row.data); } catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }
      const d = weeklyTrophies.deliverInto(userId, data);
      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'weekly_trophy_fragments_delivered', { fragments: d.fragments, series: d.series });
      return { delivered: d.fragments, revision: version, newRelicFragments: data.relicFragments };
    });
    if (out.error) return res.status(out.status).json({ error: out.error, ...(out.notController ? { notController: true } : {}),
      ...(out.adminReset ? { adminReset: true } : {}) });
    res.json({ ok: true, ...out });
  } catch (err) {
    console.error('[POST /api/me/weekly-trophies/collect]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});
function trophyRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof weeklyTrophies.TrophyError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
// Admin (#100) : état, attributions, journal, simulation ; arrêt d'urgence et nombre de fragments journalisés
app.get('/api/admin/weekly-trophies', requireAdmin, trophyRoute('GET /api/admin/weekly-trophies', () => weeklyTrophies.adminView()));
app.put('/api/admin/weekly-trophies/settings', requireAdmin, trophyRoute('PUT /api/admin/weekly-trophies/settings', req => {
  const actor = referralActor(req);
  if (req.body?.mode !== undefined) weeklyTrophies.setMode(String(req.body.mode), { actor });
  if (req.body?.fragments !== undefined) weeklyTrophies.setFragments(req.body.fragments, { actor });
  return weeklyTrophies.adminView();
}));
app.post('/api/admin/weekly-trophies/audit', requireAdmin, trophyRoute('POST /api/admin/weekly-trophies/audit',
  req => weeklyTrophies.retroAudit({ dryRun: req.body?.dryRun !== false })));

// ── Early Access (#119) : statut Pionnier, badge, pseudo distinctif, +0,5 dégât ─
function earlyAccessRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof earlyAccess.EarlyAccessError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
// Admin : réglages (attributions, bonus, fin sans date par défaut, seuil), aperçu des éligibles, simulation, journal
app.get('/api/admin/early-access', requireAdmin, earlyAccessRoute('GET /api/admin/early-access', () => earlyAccess.adminView()));
app.put('/api/admin/early-access/settings', requireAdmin, earlyAccessRoute('PUT /api/admin/early-access/settings', req => {
  const b = req.body || {};
  earlyAccess.setSettings({ mode: b.mode, bonus: b.bonus, endsAt: b.endsAt, minBlocks: b.minBlocks }, { actor: referralActor(req) });
  return earlyAccess.adminView();
}));
app.post('/api/admin/early-access/audit', requireAdmin, earlyAccessRoute('POST /api/admin/early-access/audit', req => {
  const r = earlyAccess.retroAudit({ dryRun: req.body?.dryRun !== false });
  return { ...r, eligible: r.eligible.length, sample: r.eligible.slice(0, 50) };
}));
// Ajout manuel d'un participant oublié (identifiant ou pseudo exact), journalisé ; jamais de retrait automatique
app.post('/api/admin/early-access/grant', requireAdmin, earlyAccessRoute('POST /api/admin/early-access/grant', req => {
  const b = req.body || {};
  let id = Number.isSafeInteger(Number(b.userId)) && Number(b.userId) > 0 ? Number(b.userId) : null;
  if (!id && typeof b.username === 'string' && b.username.trim()) {
    id = getDb().prepare('SELECT id FROM users WHERE username = ?').get(b.username.trim().toLowerCase())?.id ?? null;
  }
  if (!id) throw new earlyAccess.EarlyAccessError(404, 'Compte introuvable.');
  return earlyAccess.grant(id, { actor: referralActor(req) });
}));

// ── Décembre festif (#103) : neige et blocs festifs à fragment garanti ────────
// Configuration publique (neige, période) : aussi pour les parties invitées (neige seulement)
// ── Duels PvP quotidiens (#126) : routes joueur fermées (404) tant que le drapeau est OFF ─
require('./pvpRoutes').register(app, { limit, requireAdmin, runTransaction, getUserSave, upsertUserSave, logUserEvent, playSession,
  notControllerBody, actorOf: req => `admin (${req.adminVia})` });
// ── Compagnies (#82) : pilote duos de mineurs, classement coopératif séparé (404 si le drapeau est OFF) ─
require('./companyRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });
// ── Avant-premières privées (#131) : décision d'accès serveur par compte, bac à sable isolé ─
require('./previewRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, pvpSettings: () => pvpDuels.settings() });
// Inventaire permanent et monuments communautaires (#132) : mêmes gardes d'accès que l'avant-première (404 sinon)
require('./monumentRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });
// Revente volontaire des matériaux (#134) : drapeau « material_sale » séparé, pièces réelles seulement en public
require('./materialSaleRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });
require('./runeRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // runes (#144)
require('./bombRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // bombes (#146)
require('./magic').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // magie du mineur (#263)
require('./magicTrial').register(app, { limit });
require('./charcoal').register(app, { requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Four à charbon (#296)
require('./sawmill').register(app, { requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Scierie (#281)
require('./mechanics').register(app, { requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Atelier de mécanique (#287)
require('./altars').register(app, { requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Autels des artisans (#295)
require('./climate').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // climats et Pharmacie (#279)
require('./rageRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // mode Rage + potions (#166)
require('./mineLots').register(app, { limit });   // derniers lots de matériaux (#274)
mineLoot.register(app, { limit, playSession, notControllerBody });   // bombes et runes des coffres de la mine (#147)
treasure.register(app, { limit, playSession, notControllerBody });   // Trésors (#147) : achat et bonus des coffres de la mine
require('./chestKeyRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // clés de coffre (#182)
require('./collectionCards').register(app, { limit });   // fiches de collection en cartes (#137) : affichage seul
require('./villageRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });
require('./creatureRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });
require('./wildCaveRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });
require('./sealRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // sceaux de maîtrise (#232)
require('./friends').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Amis, visites et coups de main (#247)
require('./friendsTrial').register(app, { limit });
require('./brotherhoods').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Confréries et chantier hebdomadaire (#248)
require('./brotherhoodTrial').register(app, { limit });
require('./playerXp').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Niveau du joueur et compétences (#160)
require('./challenges').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})`, playSession, notControllerBody });   // Épreuves : Résonance des filons (#159), Les Galeries oubliées (#251), Épreuve des profondeurs (#245), Tour des mineurs (#246)
require('./dailyHub').register(app, { limit });   // Quotidien : onglet Épreuves et rappel du village (#267), lecture seule
require('./rooms').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Salles enfouies (#249) : portes trouvées en minant, vers les Épreuves
require('./roomsTrial').register(app, { limit });
require('./grimoire').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Grimoire des voiles (#292) : morceaux de page, incantation, œuf Esprit
require('./grimoireTrial').register(app, { limit });
require('./tripHistory').register(app, { limit, requireAdmin });   // Historique des sorties et fiche de retour (#259)
require('./palmares').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Palmarès par activité (#250) : lecture seule, honorifique
require('./diglingStats').register(app, { requireAdmin, actorOf: req => `admin (${req.adminVia})` });   // Statistiques des Diglings par espèce et niveau (#254)
require('./statsTrial').register(app, { limit });
require('./chestTrial').register(app, { limit });   // #274 : coffres de la mine, à la main ou à la clé
require('./miningTrial').register(app, { limit });   // #266 : minage profond, actuel / proposé
require('./bagsTrial').register(app, { limit });   // #256 : deux sacoches, essai rapide
require('./cartTrial').register(app, { limit });   // #281 : carriole et récolte longue, essai rapide
require('./skillTrial').register(app, { limit });   // #255 : compétences par emplacement, essai rapide
require('./adventureRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });
require('./foundryRoutes').register(app, { limit });   // essai gratuit de la Fonderie (#203)
require('./forceTrial').register(app, { limit });   // essai rapide de la Potion de Force (#242)
require('./dexterityTrial').register(app, { limit });   // essai rapide de la Potion de Dextérité (#275)
require('./forgePower').register(app, { limit });   // essai rapide du +1 dégât de la Forge (#180)
require('./activityTrials').register(app, { limit });   // essais rapides : sacoche, camp, cultures (#219)
require('./trialHub').register(app, { limit });   // liste des essais ouverts, Paramètres → Bêta (#269)
require('./forgeYieldRoutes').register(app, { limit });   // essai gratuit du Rendement de la Forge (#204)
require('./ownerGallery').register(app, { limit });   // galerie privée du propriétaire (#178) : lecture seule, session joueur du propriétaire
// Pass VIP (#130) : avant-première « vip_pass » OFF par défaut (404) ; aucun paiement, aucun avantage branché
require('./vipRoutes').register(app, { limit, requireAdmin, actorOf: req => `admin (${req.adminVia})` });

app.get('/api/festive/config', limit.news, (_req, res) => {
  try { res.set('Cache-Control', 'no-cache'); res.json(festive.publicConfig()); }
  catch (err) { console.error('[GET /api/festive/config]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
// Joueur connecté : bloc festif en attente (F5, autre appareil : le même revient), compteurs du jour et de la période
app.get('/api/me/festive', limit.news, (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    res.json({ ok: true, ...festive.forPlayer(req.session.userId) });
  } catch (err) { console.error('[GET /api/me/festive]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});
/**
 * POST /api/me/festive/claim — Body : { id, controllerId }
 * Bloc festif cassé à la main : contrôles serveur (bloc en attente du joueur, période, bloc manuel validé depuis
 * son apparition, aucune vérification anti-bot), +1 fragment écrit dans la sauvegarde, révision et marquage dans
 * une transaction (comme Discord #104) : un rejeu, un double clic ou un autre onglet ne versent rien de plus.
 */
app.post('/api/me/festive/claim', limit.chest, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { id, controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const userId = req.session.userId;
    const out = runTransaction(() => {
      if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
      const row = getUserSave(userId);
      if (!row) return { status: 404, error: 'Sauvegarde introuvable : joue quelques blocs puis réessaie.' };
      let data;
      try { data = JSON.parse(row.data); } catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }
      const d = festive.claimInto(userId, id, data);
      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'festive_fragment_delivered', { fragments: d.fragments, typeId: d.typeId });
      return { delivered: d.fragments, typeId: d.typeId, revision: version, newRelicFragments: data.relicFragments };
    });
    if (out.error) return res.status(out.status).json({ error: out.error, ...(out.notController ? { notController: true } : {}),
      ...(out.adminReset ? { adminReset: true } : {}) });
    res.json({ ok: true, ...out });
  } catch (err) {
    if (err instanceof festive.FestiveError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error('[POST /api/me/festive/claim]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});
function festiveRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof festive.FestiveError) return res.status(err.status).json({ error: err.message });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
// Admin (#103) : état, réglages journalisés (ON/OFF, neige, intensité, période, chance, plafonds), simulation
app.get('/api/admin/festive', requireAdmin, festiveRoute('GET /api/admin/festive', () => festive.adminView()));
app.put('/api/admin/festive/settings', requireAdmin, festiveRoute('PUT /api/admin/festive/settings', req => {
  festive.updateSettings(req.body ?? {}, { actor: referralActor(req) });
  return festive.adminView();
}));

/**
 * POST /api/me/discord/collect — Body : { controllerId }
 * Verse dans la sauvegarde le fragment de bienvenue Discord crédité (#104) : lecture, crédit,
 * révision et marquage dans une transaction (comme le parrainage) ; un rejeu ne verse rien de plus.
 */
app.post('/api/me/discord/collect', limit.chest, (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    const { controllerId } = req.body ?? {};
    if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    const userId = req.session.userId;
    const out = runTransaction(() => {
      if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
      if (!discordLink.pendingDelivery(userId)) return { delivered: 0 };
      const row = getUserSave(userId);
      if (!row) return { status: 404, error: 'Sauvegarde introuvable : joue quelques blocs puis réessaie.' };
      let data;
      try { data = JSON.parse(row.data); } catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }
      const d = discordLink.deliverInto(userId, data);
      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'discord_fragment_delivered', { fragments: d.fragments });
      return { delivered: d.fragments, revision: version, newRelicFragments: data.relicFragments };
    });
    if (out.error) return res.status(out.status).json({ error: out.error, ...(out.notController ? { notController: true } : {}),
      ...(out.adminReset ? { adminReset: true } : {}) });
    res.json({ ok: true, ...out });
  } catch (err) {
    console.error('[POST /api/me/discord/collect]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});
// Admin Discord (#104) : configuration (sans secret), réglages journalisés, liaisons, tentatives, retrait.
function discordRoute(label, fn) {
  return (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); }
    catch (err) {
      if (err instanceof discordLink.DiscordError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
app.get('/api/admin/discord', requireAdmin, discordRoute('GET /api/admin/discord', () => discordLink.adminSummary(discordConfig)));
app.put('/api/admin/discord/settings', requireAdmin,
  discordRoute('PUT /api/admin/discord/settings', req => ({ settings: discordLink.updateSettings(req.body, referralActor(req)) })));
app.post('/api/admin/discord/links/:userId/unlink', requireAdmin, discordRoute('POST /api/admin/discord/links/:userId/unlink', req => {
  const userId = parseInt(req.params.userId, 10);
  if (!Number.isSafeInteger(userId)) throw new discordLink.DiscordError(400, 'userId invalide.');
  if (!discordLink.unlinkAccount(userId, 'admin', referralActor(req))) throw new discordLink.DiscordError(404, 'Aucune liaison Discord pour ce joueur.');
  return { ok: true };
}));
app.get('/api/admin/referral', requireAdmin, referralRoute('GET /api/admin/referral', () => referral.adminSummary()));
app.put('/api/admin/referral/settings', requireAdmin,
  referralRoute('PUT /api/admin/referral/settings', req => ({ settings: referral.updateSettings(req.body, referralActor(req)) })));
app.post('/api/admin/referral/:id/revoke', requireAdmin,
  referralRoute('POST /api/admin/referral/:id/revoke', req => ({ ok: true, ...referral.revokeReferral(req.params.id, referralActor(req)) })));
app.post('/api/admin/referral/referrers/:userId/block', requireAdmin,
  referralRoute('POST /api/admin/referral/referrers/:userId/block', req => referral.blockReferrer(req.params.userId, req.body?.reason, referralActor(req))));
app.post('/api/admin/referral/referrers/:userId/unblock', requireAdmin,
  referralRoute('POST /api/admin/referral/referrers/:userId/unblock', req => referral.unblockReferrer(req.params.userId, referralActor(req))));

/**
 * POST /api/admin/players/:userId/temp-password
 * Mot de passe temporaire pour un joueur qui a perdu le sien tant que les e-mails ne sont pas
 * configurés (#57, en attendant #43). Affiché une seule fois au panel, jamais stocké en clair ;
 * toutes les sessions du joueur sont fermées. Le joueur le change ensuite dans Paramètres.
 */
const TEMP_PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
app.post('/api/admin/players/:userId/temp-password', requireAdmin, async (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ error: 'userId invalide.' });
    const user = getUserById(userId);
    if (!user) return res.status(404).json({ error: 'Joueur introuvable.' });
    if (req.body?.confirm !== user.username) {
      return res.status(400).json({ error: 'Confirmation requise : saisir exactement le nom du joueur.' });
    }
    const tempPassword = Array.from(require('crypto').randomBytes(12),
      b => TEMP_PASSWORD_ALPHABET[b % TEMP_PASSWORD_ALPHABET.length]).join('');
    require('./db').setUserPassword(userId, await bcrypt.hash(tempPassword, 10));
    logUserEvent(userId, 'admin_temp_password', null);
    res.json({ username: user.username, tempPassword });
  } catch (err) {
    console.error('[POST /api/admin/players/:userId/temp-password]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * Lien personnel de réinitialisation du mot de passe (#125), sans e-mail : l'admin le copie et
 * l'envoie en privé au joueur. Voir server/adminResetLink.js (jeton haché, usage unique, expiration
 * courte, remplacement du précédent, fragment d'URL jamais journalisé, pas de connexion automatique).
 *   GET  /api/admin/players/:userId/reset-link          état (lien actif, historique) — jamais le jeton
 *   POST /api/admin/players/:userId/reset-link          { confirm: pseudo exact, ttlMinutes } → { url } une fois
 *   POST /api/admin/players/:userId/reset-link/revoke   annule le lien en cours
 *   POST /api/auth/admin-reset/check                    { token } → { username, expiresAt }
 *   POST /api/auth/admin-reset                          { token, password } → mot de passe remplacé
 */
function resetLinkRoute(label, fn) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const userId = req.params.userId === undefined ? null : Number(req.params.userId);
      if (userId !== null && (!Number.isSafeInteger(userId) || userId <= 0)) return res.status(400).json({ error: 'userId invalide.' });
      res.json(await fn(req, userId));
    } catch (err) {
      if (err instanceof adminResetLink.ResetLinkError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err.message);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}
app.get('/api/admin/players/:userId/reset-link', requireAdmin, resetLinkRoute('GET reset-link', (_req, userId) => {
  if (!getUserById(userId)) throw new adminResetLink.ResetLinkError(404, 'Joueur introuvable.', 'not_found');
  return adminResetLink.status(userId);
}));
app.post('/api/admin/players/:userId/reset-link', requireAdmin, resetLinkRoute('POST reset-link', (req, userId) =>
  adminResetLink.createLink(userId, { confirm: req.body?.confirm, ttlMinutes: req.body?.ttlMinutes, actor: referralActor(req), baseUrl: mailer.baseUrl })));
app.post('/api/admin/players/:userId/reset-link/revoke', requireAdmin, resetLinkRoute('POST reset-link/revoke', (req, userId) =>
  adminResetLink.revoke(userId, referralActor(req))));
app.post('/api/auth/admin-reset/check', limit.token, resetLinkRoute('POST admin-reset/check', req => adminResetLink.check(req.body?.token)));
app.post('/api/auth/admin-reset', limit.token, resetLinkRoute('POST admin-reset', async req => {
  const { token, password } = req.body ?? {};
  if (!adminResetLink.isTokenShape(token)) throw new adminResetLink.ResetLinkError(400, 'Lien invalide, expiré ou déjà utilisé.', 'invalid');
  if (!adminResetLink.isValidNewPassword(password)) {
    throw new adminResetLink.ResetLinkError(400, `Mot de passe : ${adminResetLink.PASSWORD_MIN} à ${adminResetLink.PASSWORD_MAX} caractères.`, 'password');
  }
  const done = adminResetLink.consume(token, await bcrypt.hash(password, 10));
  if (!done) throw new adminResetLink.ResetLinkError(400, 'Lien invalide, expiré ou déjà utilisé.', 'invalid');
  // Pas de connexion automatique : si ce navigateur avait une session de ce compte, elle est fermée.
  if (req.session?.userId === done.userId) { delete req.session.userId; delete req.session.authVersion; }
  return { ok: true, username: done.username };
}));

// ── Admin — Joueurs ───────────────────────────────────────────────────────────

function playerAdminRoute(label, fn) {
  return (req, res) => {
    const userId = parseInt(req.params.userId, 10);
    if (req.params.userId !== undefined && (!Number.isSafeInteger(userId) || userId <= 0)) return res.status(400).json({ error: 'userId invalide.' });
    try { res.json(fn(req, userId)); }
    catch (err) {
      if (err instanceof playerAdmin.PlayerAdminError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err);
      res.status(500).json({ error: 'Erreur serveur : aucune modification appliquée.' });
    }
  };
}

/**
 * GET /api/admin/players?q=&page=&per=10|20|50&sort=activity|created_desc|created_asc|username|id&filter=all|active7|testers|test_accounts|suspended
 * Liste paginée côté serveur (#90), affichée dès l'ouverture de la rubrique. Jamais d'e-mail.
 */
app.get('/api/admin/players', requireAdmin, playerAdminRoute('GET /api/admin/players', req => playerAdmin.listPlayers(req.query)));
/** POST { confirmUsername, reason } — marque « compte de test » (prérequis de la suppression, #90). */
app.post('/api/admin/players/:userId/test-account', requireAdmin, playerAdminRoute('POST test-account',
  (req, id) => ({ ok: true, ...playerAdmin.markTestAccount(id, req.body, { actor: `admin (${req.adminVia})` }) })));
/** DELETE — retire la marque « compte de test ». */
app.delete('/api/admin/players/:userId/test-account', requireAdmin, playerAdminRoute('DELETE test-account',
  (req, id) => ({ ok: true, ...playerAdmin.unmarkTestAccount(id, { actor: `admin (${req.adminVia})` }) })));
/** GET — aperçu de la suppression : verrous, données effacées / conservées. Ne modifie rien. */
app.get('/api/admin/players/:userId/delete-preview', requireAdmin, playerAdminRoute('GET delete-preview', (req, id) => playerAdmin.previewDelete(id)));
/** POST { confirmUsername, confirmWord: 'SUPPRIMER', reason, requestId } — supprime un compte de test (#90). */
app.post('/api/admin/players/:userId/delete', requireAdmin, playerAdminRoute('POST delete',
  (req, id) => playerAdmin.deleteTestAccount(id, req.body, { actor: `admin (${req.adminVia})`, ip: req.ip })));
/** GET — dernières suppressions de comptes de test (trace d'audit). */
app.get('/api/admin/players-deletions', requireAdmin, playerAdminRoute('GET players-deletions', () => ({ deletions: playerAdmin.listDeletions() })));

/**
 * GET /api/admin/players/search?q=<username>
 * Recherche des joueurs par nom d'utilisateur (max 20 résultats).
 */
app.get('/api/admin/players/search', requireAdmin, (req, res) => {
  try {
    const q = (req.query.q ?? '').trim();
    if (!q) return res.status(400).json({ error: 'Paramètre q requis.' });
    const users = searchUsers(q);
    res.json({ users });
  } catch (err) {
    console.error('[GET /api/admin/players/search]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/admin/players/suggest?q=<début ou partie du pseudo>
 * Autocomplétion (#37) : identifiant stable + pseudo uniquement, sans e-mail, 10 au plus.
 * Réutilisable par d'autres écrans admin (ex. événements TEST #56).
 */
app.get('/api/admin/players/suggest', requireAdmin, (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim().slice(0, 64);
    res.json({ users: q ? suggestUsers(q, 10) : [] });
  } catch (err) {
    console.error('[GET /api/admin/players/suggest]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * GET /api/admin/players/:userId/save
 * Retourne les infos clés de la sauvegarde d'un joueur (sans le blob brut complet).
 */
app.get('/api/admin/players/:userId/save', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ error: 'userId invalide.' });

    const userRow = getUserById(userId);
    if (!userRow) return res.status(404).json({ error: 'Joueur introuvable.' });

    const saveRow = getUserSave(userId);
    if (!saveRow) return res.json({ user: userRow, save: null });

    let data;
    try { data = JSON.parse(saveRow.data); }
    catch { return res.status(500).json({ error: 'Sauvegarde corrompue.' }); }

    const summary = {
      coins:           Wallet.coinsOf(data),            // solde exact au centime (#113)
      coinsCents:      Wallet.read(data).cents,
      depth:           data.depth           ?? 1,
      pickaxeLevel:    data.pickaxeLevel     ?? 1,
      damage:          data.damage           ?? 1,
      gems:            data.gems             ?? 0,
      relicFragments:  data.relicFragments   ?? 0,
      relicsUnlocked:  Object.values(data.relics ?? {}).filter(l => l >= 1).length,
      relicsObj:       data.relics           ?? {},
      upgrades:        data.upgrades         ?? { luck: 0, bag: 0, autodig: 0 },
      shopChestsBought: data.shopChestsBought ?? { simple: 0, rare: 0, antique: 0 },
      seasonStats:     data.seasonStats      ?? {},
      saveVersion:     data.saveVersion      ?? null,
      updatedAt:       saveRow.saved_at      ?? null,
      revision:        saveRow.version,
    };

    res.json({ user: userRow, save: summary });
  } catch (err) {
    console.error('[GET /api/admin/players/:userId/save]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

/**
 * POST /api/admin/players/:userId/season-reset
 * Réinitialisation saisonnière PARTIELLE (sauvegarde seule) : ne touche ni au classement de la
 * saison, ni aux suivis profondeur / clics, ni au score anti-bot. Conserve gems (plafonnées),
 * reliques, fragments, collection, stats lifetime. Pour repartir de zéro : « Recommencer un test
 * à zéro » (#75). Depuis #75, un instantané complet est archivé avant toute écriture.
 * Requiert { confirm: true } dans le body.
 */
app.post('/api/admin/players/:userId/season-reset', requireAdmin, (req, res) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) return res.status(400).json({ error: 'userId invalide.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirmation requise (confirm: true).' });

    const userRow = getUserById(userId);
    if (!userRow) return res.status(404).json({ error: 'Joueur introuvable.' });

    const saveRow = getUserSave(userId);
    if (!saveRow) return res.status(404).json({ error: 'Sauvegarde introuvable.' });

    let data;
    try { data = JSON.parse(saveRow.data); }
    catch { return res.status(500).json({ error: 'Sauvegarde corrompue.' }); }

    const config   = getAdminConfig();
    const gemsCap  = parseInt(config.gems_cap ?? '100', 10);
    const activeSeason = getActiveSeason();

    // Reset saisonnier — conserve tout le reste
    Wallet.write(data, 0, Wallet.read(data).sub);   // pièces à 0 au centime (#113), fraction < 0,01 gardée comme l'ancien reliquat
    data.depth        = 1;
    data.pickaxeLevel = 1;
    data.damage       = 1;
    data.coinBoost    = { multiplier: 1, expiresAt: 0 };
    data.upgrades     = { luck: 0, bag: 0, treasure: 0, autodig: 0 };
    delete data.treasureClaims;
    delete data.lootClaims;
    delete data.lotClaims;
    data.gems         = Math.min(data.gems ?? 0, gemsCap);
    data.shopChestsBought = { simple: 0, rare: 0, antique: 0 };
    // Horodatage récent : un ancien client qui compare encore les dates garde aussi le reset (#18)
    data.lastSaveTime = Date.now();
    data.seasonStats  = {
      seasonId:     activeSeason?.id ?? null,
      maxDepth:     0,
      manualBlocks: 0,
      autoBlocks:   0,
      manualClicks: 0,
      chestsOpened: 0,
      relicsUnlocked: 0,
      coinsSpent:   0,
    };

    // La révision augmente : la prochaine sauvegarde du client (basée sur l'ancienne
    // révision) est refusée et le client applique le reset au lieu de l'écraser (#18).
    const revision = runTransaction(() => {
      const archived = testRuns.archiveBefore(userId, { kind: 'season_reset_partial', reason: 'Réinitialisation saisonnière partielle', actor: `admin (${req.adminVia})` });
      const { version } = upsertUserSave(userId, JSON.stringify(data));
      logUserEvent(userId, 'admin_season_reset', { adminAction: true, testRunId: archived.testRunId });
      gemLedger.onAdminSeasonReset(userId, gemsCap, { revision: version });
      return version;
    });

    res.json({ ok: true, revision, message: `Réinitialisation saisonnière partielle appliquée pour ${userRow.username} (instantané archivé ; classement et anti-bot inchangés).` });
  } catch (err) {
    console.error('[POST /api/admin/players/:userId/season-reset]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Essais de test : instantané, reset complet, restauration (#75) ───────────

function testRunRoute(label, fn) {
  return (req, res) => {
    const userId = parseInt(req.params.userId, 10);
    if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'userId invalide.' });
    try { res.json(fn(req, userId)); }
    catch (err) {
      if (err instanceof testRuns.TestRunError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err);
      res.status(500).json({ error: 'Erreur serveur : aucune modification appliquée.' });
    }
  };
}
const _runId = req => { const n = parseInt(req.params.runId, 10); if (!Number.isSafeInteger(n) || n <= 0) throw new testRuns.TestRunError(400, 'Essai invalide.', 'run_invalid'); return n; };

/** GET — essais archivés, essai en cours (statistiques en direct), journal d'audit et sa vérification. */
app.get('/api/admin/players/:userId/test-runs', requireAdmin, testRunRoute('GET test-runs', (req, id) => testRuns.listRuns(id)));
/** GET — aperçu du reset complet : récapitulatif d'impact, révision à confirmer. */
app.get('/api/admin/players/:userId/test-runs/reset-preview', requireAdmin, testRunRoute('GET reset-preview', (req, id) => testRuns.previewReset(id)));
/** POST { confirmUsername, expectedRevision, requestId, reason } — recommencer un test à zéro (tout ou rien, idempotent). */
app.post('/api/admin/players/:userId/test-runs/reset', requireAdmin, testRunRoute('POST test-runs/reset',
  (req, id) => testRuns.resetPlayer(id, req.body, { actor: `admin (${req.adminVia})` })));
/** GET — différences entre l'état courant et l'instantané d'un essai archivé. */
app.get('/api/admin/players/:userId/test-runs/:runId/restore-preview', requireAdmin, testRunRoute('GET restore-preview',
  (req, id) => testRuns.previewRestore(id, _runId(req))));
/** POST { confirmUsername, expectedRevision, requestId, reason } — restaure un instantané (l'essai en cours est archivé d'abord). */
app.post('/api/admin/players/:userId/test-runs/:runId/restore', requireAdmin, testRunRoute('POST test-runs/restore',
  (req, id) => testRuns.restoreRun(id, _runId(req), req.body, { actor: `admin (${req.adminVia})` })));
/** GET ?format=json|csv&full=1 — export de l'historique des essais (instantanés complets avec full=1, JSON seulement). */
app.get('/api/admin/players/:userId/test-runs/export', requireAdmin, (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'userId invalide.' });
  try {
    const out = testRuns.exportRuns(userId, { format: req.query.format === 'csv' ? 'csv' : 'json', full: req.query.full === '1' });
    res.set('Content-Type', out.type);
    res.set('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.body);
  } catch (err) {
    if (err instanceof testRuns.TestRunError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error('[GET test-runs/export]', err);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Registre de gemmes de référence (#49) ────────────────────────────────────

/** GET /api/admin/economy/gems — mode, totaux, mouvements par motif, anomalies récentes, journal des modes. */
app.get('/api/admin/economy/gems', requireAdmin, (req, res) => {
  try { res.json(gemLedger.adminSummary()); }
  catch (err) { console.error('[GET /api/admin/economy/gems]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/** GET /api/admin/economy/gems/players/:userId — solde de référence et derniers mouvements d'un joueur. */
app.get('/api/admin/economy/gems/players/:userId', requireAdmin, (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'userId invalide.' });
  try { res.json(gemLedger.playerLedger(userId)); }
  catch (err) { console.error('[GET /api/admin/economy/gems/players]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
});

/**
 * POST /api/admin/economy/gems/mode — { mode: off|observe|enforce, confirm: true, note }
 * `enforce` remplace les gemmes envoyées aux joueurs : exige en plus confirmText = "ENFORCE".
 */
app.post('/api/admin/economy/gems/mode', requireAdmin, (req, res) => {
  const { mode, confirm, confirmText, note } = req.body ?? {};
  if (confirm !== true) return res.status(400).json({ error: 'Confirmation requise (confirm: true).' });
  if (mode === 'enforce' && confirmText !== 'ENFORCE') return res.status(400).json({ error: 'Mode « fait foi » : saisir ENFORCE pour confirmer.' });
  try { res.json({ ok: true, ...gemLedger.setMode(mode, { note }) }); }
  catch (err) {
    if (err instanceof gemLedger.GemError) return res.status(err.status).json({ error: err.message });
    console.error('[POST /api/admin/economy/gems/mode]', err); res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ── Règles économiques versionnées et boutique en gemmes (#49, lots 1.2 et 2.6) ─────────
// Référence pilotable : publier une version n'a aucun effet en jeu (voir server/economyRules.js).

function economyRoute(label, fn) {
  return async (req, res) => {
    try { res.json(await fn(req)); }
    catch (err) {
      if (err instanceof economyRules.EconomyRulesError) return res.status(err.status).json({ error: err.message, details: err.details });
      if (err instanceof gemShop.GemShopError || err instanceof gemLedger.GemError || err instanceof fragmentPack.FragmentPackError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[${label}]`, err); res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
}

app.get('/api/admin/economy/rules', requireAdmin, economyRoute('GET /api/admin/economy/rules',
  () => economyRules.buildAdminView()));
app.put('/api/admin/economy/rules/draft', requireAdmin, economyRoute('PUT /api/admin/economy/rules/draft',
  req => economyRules.saveDraft(req.body?.rules)));
app.delete('/api/admin/economy/rules/draft', requireAdmin, economyRoute('DELETE /api/admin/economy/rules/draft',
  () => ({ discarded: economyRules.discardDraft() })));
app.post('/api/admin/economy/rules/preset', requireAdmin, economyRoute('POST /api/admin/economy/rules/preset',
  req => economyRules.applyPreset(String(req.body?.preset ?? ''))));
app.post('/api/admin/economy/rules/simulate', requireAdmin, economyRoute('POST /api/admin/economy/rules/simulate', async req => {
  const draft = economyRules.getDraft();
  if (!draft) throw new economyRules.EconomyRulesError(404, 'Aucun brouillon à comparer.');
  const v = economyRules.validateRules(draft.rules);
  if (v.errors.length) throw new economyRules.EconomyRulesError(400, 'Brouillon invalide.', v.errors);
  return economyRules.simulateCompare(economyRules.getPublished().rules, v.rules,
    { runs: Number(req.body?.runs ?? 300), seasons: Number(req.body?.seasons ?? 1) });
}));
app.post('/api/admin/economy/rules/publish', requireAdmin, economyRoute('POST /api/admin/economy/rules/publish', req => {
  if (req.body?.confirm !== true) throw new economyRules.EconomyRulesError(400, 'Confirmation requise (confirm: true).');
  return economyRules.publishDraft({ note: req.body?.note, expectedBasedOn: req.body?.basedOn ?? null });
}));
app.post('/api/admin/economy/rules/rollback', requireAdmin, economyRoute('POST /api/admin/economy/rules/rollback', req => {
  if (req.body?.confirm !== true) throw new economyRules.EconomyRulesError(400, 'Confirmation requise (confirm: true).');
  return economyRules.rollbackTo(Number(req.body?.version), { note: req.body?.note });
}));
app.get('/api/admin/economy/rules/audit', requireAdmin, economyRoute('GET /api/admin/economy/rules/audit',
  () => ({ audit: economyRules.listAudit() })));

app.get('/api/admin/economy/gem-shop', requireAdmin, economyRoute('GET /api/admin/economy/gem-shop',
  () => gemShop.adminSummary()));
/** POST /api/admin/economy/gem-shop/flag — { enabled, confirm: true, confirmText: "OUVRIR" pour ouvrir, note } */
app.post('/api/admin/economy/gem-shop/flag', requireAdmin, economyRoute('POST /api/admin/economy/gem-shop/flag', req => {
  const { enabled, confirm, confirmText, note } = req.body ?? {};
  if (confirm !== true) throw new gemShop.GemShopError(400, 'Confirmation requise (confirm: true).');
  if (enabled === true && confirmText !== 'OUVRIR') throw new gemShop.GemShopError(400, 'Ouverture : saisir OUVRIR pour confirmer.');
  return { ok: true, ...gemShop.setEnabled(enabled === true, { note }) };
}));

// Joueur : fermée → { open: false } ; achats refusés tant que la boutique n'est pas ouverte.
app.get('/api/gem-shop', requireUser, economyRoute('GET /api/gem-shop',
  req => gemShop.playerView(req.session.userId)));
app.post('/api/gem-shop/buy', limit.shop, requireUser, economyRoute('POST /api/gem-shop/buy',
  req => gemShop.buy(req.session.userId, String(req.body?.itemId ?? ''), req.body?.requestId)));

// ── Lot de 10 fragments en euros (#85) : désactivé, aucun prestataire de paiement ─────────
// L'activation est refusée par le serveur tant qu'aucun paiement réel n'est intégré.

app.get('/api/admin/economy/fragment-pack', requireAdmin, economyRoute('GET /api/admin/economy/fragment-pack',
  () => fragmentPack.adminSummary()));
/** PUT /api/admin/economy/fragment-pack/settings — { priceCents?, limitPerAccount?, limitPerSeason?, note } */
app.put('/api/admin/economy/fragment-pack/settings', requireAdmin, economyRoute('PUT /api/admin/economy/fragment-pack/settings', req => {
  const { priceCents, limitPerAccount, limitPerSeason, note } = req.body ?? {};
  return { ok: true, ...fragmentPack.updateSettings({ priceCents, limitPerAccount, limitPerSeason }, { note }) };
}));
/** POST /api/admin/economy/fragment-pack/flag — { enabled, confirm: true, confirmText: "ACTIVER" pour activer, note } */
app.post('/api/admin/economy/fragment-pack/flag', requireAdmin, economyRoute('POST /api/admin/economy/fragment-pack/flag', req => {
  const { enabled, confirm, confirmText, note } = req.body ?? {};
  if (confirm !== true) throw new fragmentPack.FragmentPackError(400, 'Confirmation requise (confirm: true).');
  if (enabled === true && confirmText !== 'ACTIVER') throw new fragmentPack.FragmentPackError(400, 'Activation : saisir ACTIVER pour confirmer.');
  return { ok: true, ...fragmentPack.setEnabled(enabled === true, { note }) };
}));

// Joueur : fermé → { open: false } ; tout paiement est refusé (aucun crédit de fragments possible).
app.get('/api/fragment-pack', requireUser, economyRoute('GET /api/fragment-pack',
  req => fragmentPack.playerView(req.session.userId, getActiveSeason()?.id ?? null)));
app.post('/api/fragment-pack/checkout', limit.shop, requireUser, economyRoute('POST /api/fragment-pack/checkout',
  () => fragmentPack.checkout()));

// Toute autre route /api/* (dont l'ancienne API /api/players/:token/*) : 404 JSON (#14)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Route inconnue.' });
});

// Gestionnaire d'erreurs Express : un corps illisible (JSON invalide, encodage « br »
// non pris en charge, corps trop gros…) donne une réponse 4xx JSON et UNE ligne de
// journal, au lieu d'une pile complète dans journald (audit B11).
app.use((err, req, res, next) => {
  const code   = err.status ?? err.statusCode;
  const status = Number.isInteger(code) && code >= 400 && code < 600 ? code : 500;
  if (status < 500) {
    console.warn(`[http] ${status} ${req.method} ${req.path} — ${err.type ?? err.name}: ${err.message}`);
  } else {
    console.error(`[http] ${status} ${req.method} ${req.path}`, err);
  }
  if (res.headersSent) return next(err);
  const error = status === 413 ? 'Requête trop volumineuse.'
              : status < 500   ? 'Requête invalide.'
              : 'Erreur serveur.';
  res.status(status).json({ error });
});

// ── Démarrage ─────────────────────────────────────────────────────────────────

// Exception non gérée : l'état du processus n'est plus fiable. On journalise et on
// quitte ; systemd (Restart=always) relance un processus sain (audit, risques P3).
// Une promesse rejetée non gérée est seulement journalisée.
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException] arrêt du processus', err);
  process.exit(1);
});
process.on('unhandledRejection', (r) => console.error('[unhandledRejection]', r));

// Arrêt sur SIGTERM / SIGINT (#111) : gestionnaire PERMANENT. Sans lui, session-file-store
// (write-file-atomic → signal-exit) n'installe un gestionnaire SIGTERM que pendant l'écriture d'une
// session puis le retire : un SIGTERM reçu dans cette fenêtre était perdu et le serveur continuait
// de tourner (CI GitHub bloquée 120 s, et `systemctl stop` ramené au SIGKILL après 90 s).
// Le gestionnaire s'exécute entre deux tâches : jamais au milieu d'une transaction SQLite synchrone.
let _stopping = false;
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    if (_stopping) return;
    _stopping = true;
    console.log(`[arrêt] ${sig} reçu : fermeture de la base puis sortie.`);
    try { getDb().close(); } catch (err) { console.error('[arrêt] fermeture de la base :', err.message); }
    process.exit(0);
  });
}

// Initialise la base (crée server/data/ + tables si absents)
initDb();
blockCatalog.init();             // catalogue de blocs v1 = 14 blocs d'origine, budget anti-bot (#37)
relicCatalog.init();             // catalogue de reliques v1 = 6 reliques d'origine, valeurs identiques (#64)
upgradeCatalog.init();           // améliorations v1 = barème du jeu à l'identique, aucune suspension (#69)
// GO du propriétaire du 21/12/2026 (#129) : Auto-Dig barème D publié UNE fois au reset de saison du lundi 28/12 (00:00 UTC),
// vérifié au démarrage puis chaque minute ; jamais rejoué (admin_config_decisions) ; pas en test (bases neuves)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_UPGRADE_DECISIONS !== '0') {
  const applyUpgradeDecisions = () => { try { upgradeCatalog.applyOwnerDecisions(); } catch (err) { console.error('[upgrades.decisions]', err.message); } };
  applyUpgradeDecisions();
  setInterval(applyUpgradeDecisions, 60_000).unref();
}
missionCatalog.init();           // missions quotidiennes v1 = 6 missions d'origine ; jeu inchangé, drapeau OFF (#68)
missionsLive.init();             // missions attribuées par le serveur (#68, étape B) : tables ajoutées, drapeau OFF
// Décision écrite du propriétaire (#68, 07/12) : catalogue gradué publié + « Tous » dès le prochain reset, une seule fois
weeklyMissions.init();           // missions de la semaine (#217) : tables ajoutées
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MISSION_DECISIONS !== '0') { missionsLive.applyOwnerDecisions(); weeklyMissions.applyOwnerDecisions(); }
rewardTables.init();             // tables de récompenses des coffres v1 = tables d'origine (#37)
blockAi.init();                  // création de blocs assistée par IA : propositions, images, journal d'appels (#37)
iconStudio.init();               // atelier d'icônes : images, historique, appels, briefs, plafond (#40)
collectionCatalog.init();        // collections v1 = 8 trouvailles d'origine, drops identiques (#39)
collectionAi.init();             // propositions de collections assistées par IA (#39)
collectionPity.init();           // chance croissante : compteurs par joueur et par objet (#39, 04/11)
// Collections préparées (server/content/collections) → brouillon, une seule fois (#39) ; pas en test (bases neuves)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_COLLECTIONS !== '0') collectionAi.importPrepared();
seasonThemes.init();             // saisons thématiques : thèmes, noms réservés, journal ; préparation par le planificateur (#48)
// Collections de la semaine décidées par écrit par le propriétaire (#39, S50 du 04/12) : une seule fois,
// publication ciblée auditée (brouillon → publishSeries) ; jamais rejouée après un retrait depuis le panel
if (process.env.NODE_ENV !== 'test' && process.env.DIG_COLLECTION_DECISIONS !== '0') require('./collectionDecisions').applyOwnerDecisions();
// Collections de la semaine (#48, décision du 05/12) : packs conformes publiés automatiquement (puis chaque 10 min via le planificateur)
if (process.env.NODE_ENV !== 'test') { try { require('./weeklyCollectionsAuto').tick(new Date()); } catch (err) { console.error('[weekly-auto]', err.message); } }
xLink.init();                    // compte X lié, historique, demandes de récompense (désactivées) (#51)
referral.init();                 // parrainage bêta (#99) : tables en ajout seul
adminResetLink.init();           // liens personnels de réinitialisation générés par l'admin (#125) : table en ajout seul
companies.init();                // Compagnies (#82) : tables en ajout seul, drapeau OFF par défaut (GO du propriétaire 17/12)
pvpDuels.init();                 // duels PvP (#126) : tables en ajout seul, drapeau OFF par défaut (GO du propriétaire)
previews.init();                 // avant-premières (#131) : tables preview_* en ajout seul, tout OFF par défaut
vip.init();                      // Pass VIP (#130) : tables vip_* en ajout seul, récompense parrainage OFF, aucun avantage branché
autodigOffline.init();           // crédits de l'Auto-Dig hors ligne (#132) : table en ajout seul
monuments.init();                // inventaire et monuments (#132) : tables en ajout seul, 3 Pères Noël en avant-première, rien de public
// GO public du propriétaire du 16/12/2026 (#132) : inventaire + monuments ouverts à tous, UNE fois (admin_config_decisions),
// sans écraser un choix fait depuis le panel ; pas en test (bases neuves : chaque test règle ses drapeaux)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { monuments.applyOwnerDecisions(); require('./monumentParts').seedFirst(); }   // #210 : premier projet en brouillon invisible
materialSale.init();             // revente des matériaux (#134) : tables en ajout seul, barème par défaut 2 % de la récompense de base
require('./materialShop').init();   // boutique communautaire (#134, 17/12) : stock commun alimenté par les ventes, reprise idempotente
// GO public du propriétaire du 16/12/2026 16:49 UTC (#134) : vente ouverte à tous, UNE fois, sans écraser un choix du panel
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') materialSale.applyOwnerDecisions();
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./materialShop').applyOwnerDecisions();
require('./runes').init();          // runes de transmutation (#144) : tables en ajout seul, barème provisoire
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./runes').applyOwnerDecisions();
require('./bombs').init();          // bombes spécialisées (#146) : tables en ajout seul, barème provisoire
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./bombs').applyOwnerDecisions();
require('./rage').init();           // mode Rage + potions (#166) : tables en ajout seul, barème de recette réglable
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./rage').applyOwnerDecisions(); require('./rage').applyOpening(); require('./rage').applyPotionTest(); require('./rage').applyPotionOpening(); require('./rage').applyThresholdCut(); }
treasure.init();                  // Trésors (#147) : achats et bonus, tables en ajout seul
mineLoot.init();                  // réclamations des coffres de la mine (#147), ajout seul
require('./mineLots').init();     // lots de matériaux des coffres de la mine (#274), ajout seul
require('./chestLoot').init();      // consommables rares des coffres (#147) : journal en ajout seul
// GO du propriétaire du 19/12/2026 (#147) : coffres de la boutique v. consommables + coffre simple < 80 %, UNE fois,
// seulement si les tables publiées sont toujours la v2 d'origine (un choix fait depuis le panel n'est jamais écrasé)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') rewardTables.applyOwnerDecisions();
// Barème « ancré » + plafond quotidien de revente (#134, GO du 19/12) : APRÈS runes et bombes, dont il vérifie les prix
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { materialSale.applyPriceDecisions(); require('./materialBalance').applyDemandDecision(); }   // #288 : prime de rareté
// Barème accessible matériaux + runes + bombes (#134, GO du 26/12) : APRÈS toutes les décisions de prix précédentes
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./accessiblePrices134').applyDecision();
// GO du propriétaire du 17/12/2026 (#137) : cartes de collection pour tous les inscrits, UNE fois, sans écraser le panel
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./collectionCards').applyOwnerDecisions();
village.init();                  // Mon village (#136) : tables en ajout seul, catalogue initial, barème provisoire réglable
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') village.applyOwnerDecisions();
require('./alchemy').init();     // Atelier d'alchimie (#169) : tables en ajout seul, recettes réglables, porte du bâtiment
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./alchemy').applyOwnerDecisions();
require('./crops').init();       // Cultures et puits (#171, #172) : tables en ajout seul ; ouverture publique plus bas, avec les butins naturels
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./crops').applyOwnerDecisions();
require('./smelting').init();    // Fonte de la Forge (#181) : tables en ajout seul ; ouverte à tous avec les clés (GO du 26/12, #182), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./smelting').applyOwnerDecisions();
require('./chestKeys').init();   // Clés des coffres de la mine (#182) : tables en ajout seul ; ouvertes à tous avec la fonte (GO du 26/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./chestKeys').applyOwnerDecisions(); require('./chestKeys').applyOpening(); }
require('./lithomancy').init();  // Sanctuaire de lithomancie (#183) : tables en ajout seul ; ouvert à tous avec la Forge v3 et ses paliers (GO du 26/12, #180), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./lithomancy').applyOwnerDecisions(); require('./lithomancy').applyOpening(); }
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { village.applyParcelWorks(); village.applyHouseLevels(); village.applyFoundryLines(); }   // #199, #258 : extensions par rang et niveaux de maison, une fois, après fonte et artisanat
require('./forcePotion').init();   // Potion de Force (#242) : effets en ajout seul ; ouverte à tous (GO du 29/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./forcePotion').applyOpening(); require('./forceTrial').applyOpening(); require('./dexterityPotion').applyOpening(); require('./dexterityTrial').applyOpening(); }   // Dextérité (#275) : mêmes tables
require('./ragePotionCraft').init();   // Potions de Rage fabriquées à l'Atelier d'alchimie (#228) : tables en ajout seul, recettes réglables
require('./leather').init();     // Maroquinerie et sacoches des Diglings (#213) : tables en ajout seul ; ouverte à tous (GO du 27/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./leather').applyOwnerDecisions();
require('./diglingStats').init();   // #254 : table en ajout seul, avant tout calcul de niveau
require('./training').init();     // Niveaux des Diglings et camp d'entraînement (#214) : tables en ajout seul ; ouvert à tous (GO du 27/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./training').applyOwnerDecisions();
creatures.init();                // Œufs fossilisés, incubateur, éclosion (#135) : ajout seul ; drop réel OFF (verrou GO)
require('./creatureExplore').init();   // #158 : exploration des créatures (ajout seul) ; recette OFF jusqu'au GO éclosion
// GO conjoint du propriétaire du 26/12/2026 (#170, #171, #172) : cultures + puits + butins naturels, une fois, après les réglages d'exploration
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./crops').applyOpening();
require('./seals').init();       // Sceaux de maîtrise (#232) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./seals').applyOpening(); require('./sealTrial').applyOpening(); }
require('./challengePlays').init();   // Droit d'entrée des Épreuves (#260) : une partie gratuite par jour, puis en gemmes ; tables en ajout seul, compteurs à zéro
require('./filons').init();      // Résonance des filons (#159) : tables en ajout seul ; bêta réelle ouverte une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./filons').applyOpening();
require('./galleries').init();   // Les Galeries oubliées (#251) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./galleries').applyOpening(); require('./galleryTrial').applyOpening(); }
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./statsTrial').applyOpening(); require('./skillTrial').applyOpening(); require('./bagsTrial').applyOpening(); require('./miningTrial').applyOpening(); require('./chestTrial').applyOpening(); }   // #254 : essai rapide, ouvert une fois (GO du 29/12)
require('./survival').init();    // Épreuve des profondeurs (#245) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./survival').applyOpening(); require('./survivalTrial').applyOpening(); }
require('./friends').init();     // Amis (#247) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./friends').applyOpening(); require('./friendsTrial').applyOpening(); }
require('./brotherhoods').init();   // Confréries (#248) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./brotherhoods').applyOpening(); require('./brotherhoodTrial').applyOpening(); }
require('./tower').init();       // Tour des mineurs (#246) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./tower').applyOpening(); require('./towerTrial').applyOpening(); require('./playsTrial').applyOpening(); }
require('./palmares').init();    // Palmarès par activité (#250) : tables en ajout seul ; ouvert à tous (GO du 29/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./palmares').applyOpening();
require('./grimoire').init();    // Grimoire (#292) : tables en ajout seul
require('./rooms').init();       // Salles enfouies (#249) : tables en ajout seul ; bêta réelle et essai rapide ouverts une fois (GO du 29/12)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./rooms').applyOpening(); require('./roomsTrial').applyOpening(); }
require('./wildCave').init();    // Grottes sauvages (#184) : tables en ajout seul ; essai gratuit (GO du 26/12), puis progression réelle pour tous (GO du 27/12), une fois chacun
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./wildCave').applyOwnerDecisions(); require('./wildCave').applyTrialOpening(); require('./wildCave').applyRealOpening(); }
require('./adventures').init();  // Aventures de découverte (#188) : réelles pour tous (GO du 27/12), une fois ; après creatureExplore (colonne `kind`)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./adventures').applyRealOpening();
require('./foundryBuilding').init();   // Vraie Fonderie (#203) : porte du bâtiment et droit gratuit des propriétaires de Forge ; ouverte à tous (GO du 28/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./foundryBuilding').applyOwnerDecisions();
require('./orchard').init();   // Verger (#241) : tables en ajout seul ; ouvert à tous (GO du 29/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./orchard').applyOwnerDecisions();
require('./magic').init();   // Magie du mineur (#263) : tables en ajout seul ; prototype réel pour le propriétaire, essai isolé pour tous
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./magic').applyOpening(); require('./magicTrial').applyOpening(); }
require('./climate').init();   // Climats du jour, maladies et Pharmacie (#279) : tables en ajout seul ; ouverts à tous (GO du 30/12), une fois
require('./pharmacy').init();
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./climate').applyOpening();
require('./sawmill').init();   // Scierie et carriole de récolte (#281) : tables en ajout seul ; ouvertes à tous (GO du 31/12), une fois, après les textes de l'artisanat (#199)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./sawmill').applyOwnerDecisions(); require('./cartTrial').applyOpening(); }
require('./charcoal').init();   // Four à charbon de la Scierie (#296) : deux tables en ajout seul ; ouvert à tous (GO du 02/01), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./charcoal').applyOwnerDecisions();
require('./mechanics').init();   // Atelier de mécanique (#287) : deux tables en ajout seul ; ouvert à tous (GO du 31/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./mechanics').applyOwnerDecisions();
require('./playerXp').init();   // Niveau du joueur et compétences (#160) : tables en ajout seul ; ouvert à tous (GO du 02/01), passé crédité une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./playerXp').applyOpening();
require('./altars').init();   // Autels des artisans (#295), après la Scierie : une table de réglages ; ouverts à tous (GO du 01/01), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./altars').applyOwnerDecisions();
require('./compost').init();   // Composteur et engrais (#239) : table en ajout seul ; ouvert à tous (GO du 29/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./compost').applyOwnerDecisions();
require('./farm').init();   // Ferme (#227) : porte du bâtiment ; ouverte à tous (GO du 28/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./farm').applyOwnerDecisions();
// Essai accéléré de la Fonderie (#203) : TEST gratuit isolé pour tous, ouvert une fois ; aucune table, tout tient dans le bac à sable
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./foundry').applyTrialOpening();
// Rendement de la Forge (#204) : niveaux réels, puis essai rapide isolé (son propre drapeau)
require('./harvestYield').init();   // tables en ajout seul ; ouvert à tous (GO du 28/12), une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./harvestYield').applyOpening(); require('./forgeYield').applyTrialOpening(); }
// Essai rapide du +1 dégât Pierre (#180, #219) : TEST gratuit isolé ouvert une fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./forgePower').applyTrialOpening();
// Essais rapides de la sacoche, du camp et des cultures (#219) : même principe, une décision par essai
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./activityTrials').applyTrialOpenings();
// #168 : DIG_HOLIDAY_GIFT=0 (posé par scripts/run-tests.js) — pas de cadeau de Noël dans les serveurs de test des autres suites
// (l'horloge réelle peut tomber dans la fenêtre) ; la production n'a pas cette variable.
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') creatures.applyOwnerDecisions(process.env.DIG_HOLIDAY_GIFT === '0' ? creatures.OWNER_DECISIONS.filter(d => d.kind !== 'holiday168') : undefined);
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') { require('./grimoire').applyOpening(); require('./grimoire').applyOpening(require('./grimoire').VOICE_OPENING); require('./grimoireTrial').applyOpening(); }   // #292 : une fois, APRÈS l'activation de l'édition de l'œuf (GO du 31/12)
// #286 : journées du premier du mois terminées selon le serveur mais pas encore servies (panne, mise en ligne tardive) ; idempotent
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') {
  try { const r = require('./firstDayEgg').reconcile(); if (r.granted) console.log(`[first-day-egg] rattrapage : ${JSON.stringify(r)}`); }
  catch (err) { console.warn('[first-day-egg] rattrapage', err.message); }
}
// #158 : ouverture de l'exploration de RECETTE (GO du propriétaire du 24/12 après l'éclosion #157), une seule fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') require('./creatureExplore').applyOwnerDecisions();
// Niveaux avancés (#276) : coûts en pièces de la saison du 04/01/2027, passage vérifié au démarrage puis chaque minute ; pas en test (bases neuves).
// Après l'exploration : le bois doit déjà être une ressource connue
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') {
  const syncCosts = () => { try { require('./advancedCosts').sync(); } catch (err) { console.error('[advancedCosts]', err.message); } try { require('./materialBalance').sync(); } catch (err) { console.error('[materialBalance]', err.message); } };
  syncCosts();
  setInterval(syncCosts, 60_000).unref();
}
festive.init();                  // décembre festif : blocs festifs, curseurs, journal en ajout seul (#103)
referralEgg.init();              // #157 : qualifications de filleuls (ajout seul) pour l'œuf de parrainage
// Rétroactivité (#157) : parrainages existants réexaminés une fois au démarrage (mêmes règles, attribution idempotente)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') {
  try { const r = referralEgg.scanAll(); if (r.qualified || r.awarded) console.log(`[referral-egg] rétroactif : ${JSON.stringify(r)}`); }
  catch (err) { console.warn('[referral-egg] rétroactif', err.message); }
}
dailyLogin.init();               // journal des récompenses de connexion quotidienne (#116) : table en ajout seul
// #168 : œuf de Noël — réconciliation RÉTROACTIVE des comptes dont une trace serveur prouve l'activité pendant la fenêtre
// (sauvegarde, journal, connexion quotidienne) ; idempotente (clé d'émission unique), rien sans preuve
if (process.env.NODE_ENV !== 'test' && process.env.DIG_MONUMENT_DECISIONS !== '0') {
  if (process.env.DIG_HOLIDAY_GIFT !== '0') try { const r = creatures.reconcileHoliday(); if (r.checked) console.log(`[holiday168] rétroactif : ${JSON.stringify(r)}`); }
  catch (err) { console.warn('[holiday168] rétroactif', err.message); }
}
weeklyTrophies.init();           // trophées de collection hebdomadaire complète (#100) : tables en ajout seul
// Rétroactivité contrôlée (#100) : sauvegardes déjà à 7/7 → trophée unique (source « retro »), mêmes contrôles
if (process.env.NODE_ENV !== 'test' && process.env.DIG_WEEKLY_TROPHY_RETRO !== '0') {
  try { const r = weeklyTrophies.retroAudit(); if (r.awarded.length) console.log(`[weeklyTrophies] rétroactif : ${r.awarded.length} trophée(s)`); }
  catch (err) { console.error('[weeklyTrophies.retroAudit]', err.message); }
}
discordLink.init();              // compte Discord lié + fragment de bienvenue unique (#104) : tables en ajout seul
gemLedger.init();                // registre de gemmes de référence, désactivé par défaut (#49)
economyRules.init();             // règles économiques v1 = valeurs en vigueur, barème A en brouillon (#49)
gemShop.init();                  // boutique en gemmes, fermée par défaut (#49)
fragmentPack.init();             // lot de 10 fragments en euros : désactivé, sans paiement (#85)
microBonusDrafts.init();         // micro-bonus fractionnaires : brouillons seulement, tables en ajout seul (#81)
pickaxeCharges.init();           // pioche à charges : réglages, drapeau OFF par défaut, écarts observés (#71)
badges.init();                   // badges honorifiques : tables en ajout seul, première série (#38)
earlyAccess.init();              // statut Pionnier de l'Early Access (#119) : tables en ajout seul, badge « pionnier »
// Joueurs existants inclus (#119) : rattrapage idempotent des comptes qui remplissent déjà les critères
if (process.env.NODE_ENV !== 'test' && process.env.DIG_EARLY_ACCESS_RETRO !== '0') {
  try { const r = earlyAccess.retroAudit(); if (r.awarded) console.log(`[earlyAccess] rattrapage : ${r.awarded} pionnier(s)`); }
  catch (err) { console.error('[earlyAccess.retroAudit]', err.message); }
}
badgeAi.init();                  // propositions de badges assistées par IA (#38)
tutorial.init();                 // tutoriel de première partie : état par compte, table en ajout seul (#79)
news.init();                     // centre d'actualités : annonces, lu par compte, IA, faits joueurs (#50)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_NEWS_DECISIONS !== '0') { news.applySoonDecisions(); news.applySoonImageDecisions(); news.applySoonTextDecisions(); }   // Bientôt (#121) + vignettes (19/12)
// GO public du propriétaire du 16/12/2026 (#126) : duels PvP ouverts à tous les inscrits, UNE fois (admin_config_decisions),
// sans écraser un OFF ultérieur du panel ; annonce 🔜 Bientôt « Duels PvP » archivée (après les décisions Bientôt) ; pas en test
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PVP_DECISIONS !== '0') pvpDuels.applyOwnerDecisions();
// GO du propriétaire du 17/12/2026 (#82) : pilote Compagnies ouvert à tous les inscrits, UNE fois (admin_config_decisions)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_COMPANIES_DECISIONS !== '0') companies.applyOwnerDecisions();
// Changelog joueur du dépôt (server/content/changelog) → brouillons publiés après confirmation du service (#102)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_CHANGELOG !== '0') whatsNew.importChangelog({ version: APP_VERSION });
monthlyEvents.init();            // événements mensuels : objets exclusifs, souvenirs permanents, révisions (#56)
// Événements préparés (server/content/events) → brouillon, une seule fois ; pas en test (bases neuves)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_EVENTS !== '0') monthlyEvents.importPrepared();
// « Pourquoi cet objet ? » préparés (server/content/event-lore) : seulement pour les objets sans explication (#86)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_EVENTS !== '0') monthlyEvents.importLore();
// Illustrations IA préparées hors ligne (art/events, #165) : rangées dans la FICHE des objets sans image, jamais publiées ici
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_EVENTS !== '0') monthlyEvents.importPreparedImages();
// Pictogrammes d'interface préparés hors ligne (art/ui-icons, #167) : rangés dans l'atelier, appliqués une fois s'ils n'ont jamais été choisis
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_UI_ICONS !== '0') iconStudio.importPreparedUiIcons();
// Illustrations de blocs choisies dans l'atelier mais restées au brouillon (#167, Fer météorique) : publiées une seule fois
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_UI_ICONS !== '0') {
  try {
    const r = blockCatalog.publishChosenImages(undefined, { hasImage: sha => !!iconStudio.getImage(sha) });
    if (r.published.length) console.log(`[block-catalog] images publiées (v${r.version}) : ${r.published.join(', ')}`);
  } catch (err) { console.error('[block-catalog] images choisies non publiées :', err.message); }
  // Blocs festifs (#223) : illustrations originales préparées hors ligne (art/festive-blocks), mises en jeu une seule fois
  try {
    const lot = iconStudio.importPreparedBlockImages();
    const r = lot && blockCatalog.publishPreparedImages(lot.decision, { hasImage: sha => !!iconStudio.getImage(sha) });
    if (r?.published.length) console.log(`[block-catalog] illustrations préparées publiées (v${r.version}) : ${r.published.join(', ')}`);
  } catch (err) { console.error('[block-catalog] illustrations préparées non publiées :', err.message); }
}
// Décisions écrites du propriétaire (planification de novembre et Noël 2026), une seule fois, mêmes contrôles que « Planifier »
if (process.env.NODE_ENV !== 'test' && process.env.DIG_EVENT_DECISIONS !== '0') monthlyEvents.applyOwnerDecisions();
// Souvenirs PROPOSÉS préparés (server/content/event-proposals) : jamais publiés ni tirés, après les décisions (#56-K)
if (process.env.NODE_ENV !== 'test' && process.env.DIG_PREPARED_EVENTS !== '0') monthlyEvents.importProposals();
// Doubles des souvenirs (#93, décision du propriétaire du 04/12) : une seule fois, jamais rejouée après un OFF du panel
if (process.env.NODE_ENV !== 'test' && process.env.DIG_SOUVENIR_DECISIONS !== '0') souvenirInventory.applyOwnerDecisions();
souvenirEffects.init();          // bonus EN JEU des souvenirs : tables en ajout seul (#81, 04/12)
souvenirEffects.sync();          // un effet figé par souvenir d'événement public (barème v1), nouveaux mois compris
if (process.env.NODE_ENV !== 'test') setInterval(() => { try { souvenirEffects.sync(); } catch (err) { console.error('[souvenirEffects.sync]', err); } }, 3_600_000).unref();
require('./seasonMail').init();  // e-mails de début/fin de saison au propriétaire : file persistée, tables en ajout seul (#94)
require('./push').init();        // notifications du téléphone (#209) : tables en ajout seul, tout éteint par défaut
playerAdmin.init();              // liste paginée des joueurs, comptes de test et suppression contrôlée (#90)
testRuns.init();                 // essais de test : instantanés, reset complet, restauration, audit chaîné (#75)
// #257 : purge de deux comptes de test nommés par le propriétaire (GO du 29/12/2026), une seule fois ; tous les autres comptes intacts
if (process.env.NODE_ENV !== 'test' && process.env.DIG_ACCOUNT_PURGE !== '0') {
  try { for (const r of require('./accountPurge257').apply()) console.log(`[purge257] ${JSON.stringify(r)}`); }
  catch (err) { console.error('[purge257]', err.message); }
}
// #270 : compte de recette LODYNOOB (GO du 29/12/2026) — droit inscrit une seule fois, aucune donnée de jeu touchée
if (process.env.NODE_ENV !== 'test' && process.env.DIG_QA_ACCOUNT !== '0') {
  try { const r = qaAccount.applyOwnerDecision(); if (r) console.log(`[qa270] compte de recette inscrit : #${r.userId}`); }
  catch (err) { console.error('[qa270]', err.message); }
}
rewardPoints.ensureDefaults();   // barème proposé v1 en simulation si aucun barème (#33)
rewardPoints.applyOwnerDecision();   // décision du 30/10/2026 : barème v1 validé, crédit réel (une seule fois)

// Duels PvP (#126) : expirations et résultats dus (adversaire absent) même sans requête joueur
// Compagnies (#82) : palmarès figé à la clôture de chaque saison (une seule fois, jamais recalculé)
if (process.env.NODE_ENV !== 'test') setInterval(() => { try { companies.freezeClosed(); } catch (err) { console.error('[companies.freeze]', err.message); } }, 60_000).unref();
if (process.env.NODE_ENV !== 'test') setInterval(() => { try { pvpDuels.sweepTx(); } catch (err) { console.error('[pvp.sweep]', err.message); } }, 60_000).unref();

// Notifications du téléphone (#209) : un passage par minute, comptes abonnés seulement ; aucun envoi hors production
if (process.env.NODE_ENV !== 'test' || process.env.PUSH_TRANSPORT === 'file') require('./push').start(process.env.NODE_ENV === 'test' ? 2000 : undefined);

// Rotation planifiée des saisons : une passe au démarrage puis chaque minute (#16)
startSeasonScheduler();

// Purge du journal de sécurité de plus de 90 jours (#25) : au démarrage puis toutes les 12 h
antibot.startPurgeScheduler();

app.listen(PORT, HOST, () => {
  console.log(`\n⛏  DIG! server — http://${HOST}:${PORT}\n`);
});
