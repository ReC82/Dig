/**
 * server/missionCatalog.js — Catalogue de missions quotidiennes administrable (#68, étape A).
 *
 * Même principe que les catalogues de blocs (#37) et de reliques (#64) :
 *   - versions publiées en ajout seul (`mission_catalog_versions`) ; la version 1 est la conversion
 *     à l'identique des six missions du jeu, relues dans public/js/dailyMissions.js (objectifs,
 *     récompenses) et public/js/i18n.js (noms et descriptions FR/EN/NL/ES), avec la rotation
 *     d'origine (3 missions par jour, tirage uniforme commun à tous, date du navigateur) ;
 *   - un brouillon unique (`mission_catalog_draft`) validé côté serveur, comparé à la version en
 *     vigueur puis publié explicitement ; journal `mission_catalog_audit` en ajout seul ;
 *   - une mission publiée n'est jamais supprimée (les sauvegardes du jour y font référence) :
 *     elle s'archive ;
 *   - seuls les compteurs réellement tenus par le moteur sont proposés (TYPES) ; les autres
 *     demandes du ticket sont listées comme indisponibles, avec la raison.
 *
 * ÉTAPE A : le jeu N'UTILISE PAS ce catalogue (drapeau `missions_catalog_live` absent / OFF).
 * Les missions des joueurs restent celles de public/js/dailyMissions.js. Le catalogue sert à
 * préparer les missions, les illustrer (atelier d'icônes) et simuler la rotation adaptative
 * (profondeur, ancienneté, améliorations restantes, objectifs atteignables) avant toute décision.
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const db = require('./db');
const blockCatalog = require('./blockCatalog');
const weeklyCatalog = require('./weeklyCatalog');   // section « Semaine » (#217), versionnée avec le reste

const LANGS = [...require('./languages').CONTENT_LANGS];   // registre des langues (#59)
const MAX_MISSIONS = 60;
const MAX_BANDS = 8;
const MAX_TARGETS = 8;
const DEPTH_MAX = 100_000;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;
const IMAGE_RE = /^\/media\/icons\/[a-f0-9]{16}\.webp$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Catégories de répartition (au plus N par jour d'une même catégorie, réglage de rotation). */
const CATEGORIES = {
  minage:      'Minage',
  exploration: 'Exploration',
  tresors:     'Trésors',
  progression: 'Progression',
};

/**
 * Compteurs réellement tenus par le moteur (public/js/gameState.js, upgrades.js, chests.js).
 * Progression d'une mission = valeur du compteur − valeur au premier affichage du jour.
 * `cap` : objectif maximal accepté (garde-fou de saisie, pas un barème).
 */
const TYPES = {
  break_blocks: {
    label: 'Casser des blocs', unit: 'blocs', category: 'minage', cap: 5000, stat: 'stats.blocksDestroyed',
    event: 'Chaque bloc détruit, au clic ou par l\'Auto-Dig (GameState.onBlockDestroyed).',
    validation: 'Compté par le navigateur ; les blocs crédités sont bornés côté serveur par la progression de la partie et l\'anti-bot (#25 : plafond de blocs par minute).',
    limits: 'Le moteur ne distingue pas les blocs cassés à la main de ceux de l\'Auto-Dig.',
  },
  earn_coins: {
    label: 'Gagner des pièces', unit: 'pièces', category: 'progression', cap: 10_000_000, stat: 'stats.totalCoinsEarned',
    event: 'Pièces des blocs détruits (Sac, reliques, boosts compris) et pièces des coffres minés.',
    validation: 'Compté par le navigateur ; le solde de pièces de la sauvegarde est contrôlé par la révision de sauvegarde (#18) et les règles économiques.',
    limits: 'Les pièces gagnent 5 % par mètre de profondeur : un objectif fixe devient trivial en profondeur (prévoir des tranches).',
  },
  open_chests: {
    label: 'Ouvrir des coffres minés', unit: 'coffres', category: 'tresors', cap: 50, stat: 'stats.chestsFound',
    event: 'Chaque bloc coffre détruit dans la mine (catégorie « coffre » du catalogue de blocs).',
    validation: 'Compté par le navigateur ; le tirage des blocs est reproductible (#35) et vérifiable côté serveur.',
    limits: 'Les coffres achetés en boutique ne comptent PAS (compteur distinct absent du moteur).',
    blockCategory: 'coffre',
  },
  buy_upgrades: {
    label: 'Acheter des améliorations', unit: 'achats', category: 'progression', cap: 20, stat: 'stats.totalUpgradesBought',
    event: 'Chaque achat de la boutique d\'améliorations : pioche, Chance, Sac, Auto-Dig, fragment de relique, relance de bloc.',
    validation: 'Compté par le navigateur ; niveaux et pièces dépensées contrôlés dans la sauvegarde.',
    limits: 'Une relance de bloc (jusqu\'à 99 par saison) compte comme un achat : la mission reste toujours faisable avec des pièces. La rotation adaptative ne compte que les niveaux restants (pioche, Chance, Sac, Auto-Dig, fragments).',
    needsUpgrades: true,
  },
  find_gems: {
    label: 'Trouver des gemmes', unit: 'gemmes', category: 'tresors', cap: 30, stat: 'stats.gemsFound',
    event: 'Chaque bloc gemme qui rapporte une gemme (catégorie « gemme », gain de gemme actif).',
    validation: 'Compté par le navigateur ; gemmes plafonnées par le grand livre serveur (#49, allocation quotidienne).',
    limits: 'Aucune gemme n\'apparaît avant la profondeur minimale des blocs gemmes (35 m dans le catalogue d\'origine).',
    blockCategory: 'gemme',
  },
  depth_gain: {
    label: 'Descendre de X mètres', unit: 'm', category: 'exploration', cap: 5000, stat: 'depth',
    event: 'Chaque mètre gagné (1 bloc détruit = 1 m) ; une baisse (fin de saison) conserve le gain du jour (B11).',
    validation: 'Profondeur bornée côté serveur (règle de profondeur, #29 et #35).',
    limits: 'La profondeur repart à 1 m à chaque saison : la progression du jour est conservée.',
  },
  // Compteurs SERVEUR (06/12, demande du propriétaire : « blocs manuels confirmés », minerais réellement minés).
  // `serverOnly` : jamais calculés par le navigateur ; tirés seulement par le moteur serveur (missionsLive).
  break_manual: {
    label: 'Casser des blocs à la main', unit: 'blocs', category: 'minage', cap: 5000, stat: 'serveur : blocs manuels validés (#73)',
    event: 'Chaque bloc cassé à la main ET validé par le serveur (classement #73) ; l\'Auto-Dig ne compte jamais.',
    validation: 'Compteur du serveur uniquement (MIN(blocs manuels, blocs manuels effectifs) du classement) : aucune valeur du navigateur.',
    limits: 'Moteur serveur seulement (Pilote / Tous) ; le jeu hors serveur ne le propose pas.',
    serverOnly: true,
  },
  mine_ores: {
    label: 'Miner des minerais', unit: 'minerais', category: 'tresors', cap: 2000, stat: 'serveur : blocs « minerai » validés (#38)',
    event: 'Chaque bloc de catégorie « minerai » (charbon, fer, or…) crédité par le serveur (blocs bornés par la profondeur retenue).',
    validation: 'Compteur du serveur uniquement (statistiques des badges, #38) : aucune valeur du navigateur.',
    limits: 'Moteur serveur seulement ; aucun minerai avant la profondeur minimale des blocs « minerai ».',
    blockCategory: 'minerai', serverOnly: true,
  },
};

/**
 * Paliers de difficulté (06/12, demande du propriétaire : « Facile → Intermédiaire → Difficile → Défi »).
 * `share` = part de la journée de référence (rotation.dayBlocks) nécessaire pour réussir la mission ;
 * l'objectif est calculé pour le profil réel du joueur (profondeur, Chance, Sac) avec le catalogue de
 * blocs publié. Les missions avancent toutes en même temps : finir le Défi ≈ finir la journée.
 */
const TIERS = {
  easy:      { label: 'Facile',        share: 0.15, rank: 1 },
  mid:       { label: 'Intermédiaire', share: 0.35, rank: 2 },
  hard:      { label: 'Difficile',     share: 0.55, rank: 3 },
  // 07/12 (recalibrage demandé par le propriétaire : « 30 min de jeu manuel normal » doivent suffire, avancés
  // compris) : Défi 0,9 → 0,85 d'une SÉANCE de référence de 30 min (rotation.dayBlocks = 60 blocs).
  challenge: { label: 'Défi',          share: 0.75, rank: 4 },
};
/** Seuil de réussite d'un objectif aléatoire sur le travail du palier (règle du 06/12, sans séance de référence). */
const RANDOM_CONFIDENCE = 0.75;
/**
 * Objectif aléatoire (coffres, gemmes, minerais) depuis le 07/12 : le plus grand objectif à la fois
 *   - atteint au moins une fois sur deux au stade du palier (part de la séance : c'est ce qui fait sa difficulté) ;
 *   - et atteint dans au moins 97 % des cas à la fin de la séance de référence de 30 min.
 * La chance de TOUT finir est le produit des chances de chaque mission : 97 % × 3 au plus ≈ 91 %.
 */
const RANDOM_TIER_MEDIAN = 0.5;
const RANDOM_SESSION_CONFIDENCE = 0.97;
/** Missions à tirage aléatoire : au plus 2 par jour, jamais en Défi (07/12 : « privilégier les objectifs contrôlables »). */
const RANDOM_TYPES = new Set(['open_chests', 'find_gems', 'mine_ores']);
const MAX_RANDOM = 3;
/**
 * Blocs cassés À LA MAIN (compteur #73) : avec l'Auto-Dig, une partie des blocs de la séance part à l'Auto-Dig.
 * Télémétrie de production (07/12, échantillons de sauvegarde de 250 m et plus) : 40 à 50 % des blocs cassés à la
 * main ; 60 % retenu pour l'objectif (calculé sur le travail du palier, plus court que la séance), 100 % sans Auto-Dig.
 */
const MANUAL_SHARE_WITH_AUTODIG = 0.6;
/** « Acheter des améliorations » ne dépend pas du minage : seulement Facile (1) et Intermédiaire (2). */
const UPGRADE_TIER_TARGET = { easy: 1, mid: 2 };

/** Demandes du ticket sans compteur dans le moteur : non proposées, avec la raison (étape B). */
const UNAVAILABLE = [
  { id: 'open_shop_chests', label: 'Ouvrir X coffres achetés', reason: 'Les achats de coffres sont connus du serveur (boutique de coffres) mais pas du compteur du jour ; à brancher à l\'activation.' },
  { id: 'collect_fragments', label: 'Collecter X fragments de relique', reason: 'Pas de cumul des fragments gagnés (seul le solde est sauvegardé).' },
  { id: 'use_pickaxe', label: 'Utiliser une pioche / ses charges', reason: 'Dépend de la pioche à charges (#71), pas encore livrée.' },
];

/** Réglages de rotation : bornes et sens (documentés dans le panel). */
const ROTATION_FIELDS = {
  mode:           'origin = tirage uniforme commun à tous (jeu actuel) ; adaptive = pondéré, par joueur, selon la progression',
  perDay:         'Missions par jour (1 à 7)',
  maxPerCategory: 'Au plus N missions d\'une même catégorie le même jour',
  repeatDays:     'Fenêtre anti-répétition : jours précédents examinés (0 à 7)',
  repeatFactor:   'Poids d\'une mission déjà tirée dans la fenêtre (0 = exclue si possible, 1 = aucun effet)',
  perPlayer:      'Rotation propre à chaque joueur (sinon la même pour tous)',
  dayBlocks:      'Référence de blocs cassés par jour pour plafonner les objectifs atteignables (coffres, gemmes, mètres, blocs)',
  timezone:       'Changement de jour : « browser » (minuit du navigateur, jeu actuel) ou « Europe/Brussels »',
  graded:         'Paliers de difficulté par profondeur (Facile → Défi) et part de récompense ; vide = objectifs des tranches',
};
const ORIGIN_ROTATION = { mode: 'origin', perDay: 3, maxPerCategory: 5, repeatDays: 0, repeatFactor: 1, perPlayer: false, dayBlocks: 0, timezone: 'browser' };
const GRADED_LIMITS = { maxBands: 6, minPerDay: 1, maxPerDay: 7, rewardShare: [0, 0.5] };

/**
 * Bonus « toutes les missions du jour réussies » (arbitrage du propriétaire du 05/11) : accessible à
 * tous, par palier de profondeur (montants FIXES par palier, jamais proportionnels aux revenus : pas
 * de boule de neige), gemmes plafonnées. Brouillon et simulateur seulement : le jeu et le moteur
 * serveur (missionsLive.js) ne le lisent PAS ; `enabled` reste false tant que le propriétaire n'a
 * pas validé un barème. Absent des versions publiées avant ce réglage = désactivé, aucun palier.
 */
const SET_BONUS_LIMITS = { maxBands: 6, coins: [0, 1_000_000], gems: [0, 3] };
const ORIGIN_SET_BONUS = { enabled: false, bands: [] };

/**
 * « 🎁 Bonus du jour » (demande du propriétaire du 06/12/2026) : quand TOUTES les missions du jour sont
 * réclamées, UNE fois par compte et par journée (Europe/Brussels), un boost temporaire de pièces gagnées
 * en minant (blocs détruits ; jamais le gain hors ligne, les coffres, les gemmes, les fragments, les
 * dégâts ni le classement des blocs manuels #73). Versionné avec le catalogue (brouillon → publication
 * → retour arrière). Lu par le moteur serveur (missionsLive) seulement pour les comptes en mode serveur.
 * Un nouveau bonus ne s'additionne jamais à un bonus du jour encore actif : il le PROLONGE (règle #47).
 * Absent des versions publiées avant ce réglage = désactivé.
 */
const DAY_BOOST_LIMITS = { coinsPct: [1, 25], hours: [1, 48] };
const ORIGIN_DAY_BOOST = { enabled: false, coinsPct: 0, hours: 0 };

class CatalogError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const conn = () => db.getDb();

// ── Catalogue d'origine ───────────────────────────────────────────────────────

let _origin = null;
let _client = null;

function _load(file, name, ctx) {
  vm.runInContext(`${fs.readFileSync(path.join(__dirname, '..', 'public', 'js', file), 'utf8')}\n;this.${name} = ${name};`, ctx);
  return ctx[name];
}

/** Module client des missions (pool d'origine), chargé hors navigateur. */
function clientMissions() {
  if (!_client) {
    const ctx = { window: {}, navigator: { language: 'fr' }, t: k => k };
    vm.createContext(ctx);
    _client = { DailyMissions: _load('dailyMissions.js', 'DailyMissions', ctx), I18n: _load('i18n.js', 'I18n', ctx) };
  }
  return _client;
}

/**
 * Récompense d'origine → barème du catalogue : pièces = arrondi(objectif × coinsPerUnit),
 * gemmes = `gems` si objectif ≥ gemsFromTarget. Vérifié sur chaque objectif (tests).
 */
function _originReward(def) {
  const coinsPerUnit = def.rewardFn(1000).coins / 1000;
  const withGems = def.targets.filter(n => def.rewardFn(n).gems > 0);
  return withGems.length
    ? { coinsPerUnit, gems: def.rewardFn(withGems[0]).gems, gemsFromTarget: withGems[0] }
    : { coinsPerUnit, gems: 0, gemsFromTarget: 1 };
}

/** Les six missions d'origine, au format catalogue (valeurs identiques au jeu). */
function originMissions() {
  if (!_origin) {
    const { DailyMissions, I18n } = clientMissions();
    const texts = (key) => Object.fromEntries(LANGS.map(l => [l, I18n.get(key, l) ?? '']));
    _origin = DailyMissions.POOL.map(d => ({
      id: d.id,
      active: true,
      type: d.id,                              // les six identifiants d'origine sont aussi les types
      category: TYPES[d.id].category,
      icon: d.icon,
      image: null,
      names: texts(`mission.${d.id}.name`),
      descs: texts(`mission.${d.id}.desc`),
      weight: 10,
      minAccountDays: 0,
      maxAccountDays: null,
      bands: [{ fromDepth: 1, targets: [...d.targets] }],
      reward: _originReward(d),
    }));
  }
  return JSON.parse(JSON.stringify(_origin));
}

/**
 * Proposition de barème adaptatif (#68) — NON appliquée : chargée dans le brouillon uniquement sur
 * clic, publiée seulement après accord du propriétaire. Récompenses par unité inchangées ; seuls
 * les objectifs suivent la profondeur et la rotation devient pondérée, par joueur, anti-répétition.
 */
const PROPOSAL = {
  // 06/12 (demande du propriétaire) : 5 à 7 missions graduées selon la profondeur, objectifs calculés pour le
  // profil réel ; récompense = 5 % des pièces que rapporte le travail demandé (chiffres : rapport #68 du 06/12).
  // 07/12 (GO du propriétaire, réserve « 30 min de jeu manuel normal doivent suffire, avancés compris ») : la
  // référence n'est plus une journée (60 puis 100 blocs) mais une SÉANCE de 30 min = 60 blocs pour toutes les
  // tranches (télémétrie de production : 60 à 100 blocs par 30 min de jeu actif selon la profondeur ; 60 = bas de
  // la fourchette). Défi = 85 % de la séance (51 blocs), tirages aléatoires à 95 %, au plus 2, jamais en Défi.
  // Simulation (rapport #68 du 07/12) : chance de tout finir en 30 min ≥ 80 % pour chaque profil.
  rotation: { mode: 'adaptive', perDay: 7, maxPerCategory: 3, repeatDays: 2, repeatFactor: 0.25, perPlayer: true, dayBlocks: 60, timezone: 'Europe/Brussels',
    graded: { rewardShare: 0.05, bands: [
      { fromDepth: 1, tiers: ['easy', 'easy', 'mid', 'hard', 'challenge'] },
      { fromDepth: 100, tiers: ['easy', 'easy', 'mid', 'mid', 'hard', 'challenge'] },
      { fromDepth: 250, tiers: ['easy', 'easy', 'mid', 'mid', 'hard', 'hard', 'challenge'] },
    ] } },
  // Bonus du jour proposé (06/12) : +10 % de pièces en minant pendant 24 h, prolongé (jamais cumulé) — à valider
  dayBoost: { enabled: true, coinsPct: 10, hours: 24 },
  // Missions à compteur serveur ajoutées au brouillon si absentes
  newMissions: [
    { id: 'break_manual', active: true, type: 'break_manual', category: 'minage', icon: '✋', image: null,
      names: { fr: 'À la main', en: 'By hand', nl: 'Met de hand', es: 'A mano' },
      descs: { fr: 'Casser {t} blocs à la main', en: 'Break {t} blocks by hand', nl: '{t} blokken met de hand breken', es: 'Romper {t} bloques a mano' },
      weight: 10, minAccountDays: 0, maxAccountDays: null, bands: [{ fromDepth: 1, targets: [20, 40, 60, 100] }],
      reward: { coinsPerUnit: 4, gems: 0, gemsFromTarget: 1 } },
    { id: 'mine_ores', active: true, type: 'mine_ores', category: 'tresors', icon: '🪙', image: null,
      names: { fr: 'Prospecteur', en: 'Prospector', nl: 'Goudzoeker', es: 'Prospector' },
      descs: { fr: 'Miner {t} minerai{s}', en: 'Mine {t} ore{s}', nl: '{t} erts mijnen', es: 'Extraer {t} mineral(es)' },
      weight: 8, minAccountDays: 0, maxAccountDays: null, bands: [{ fromDepth: 1, targets: [3, 5, 10, 20] }],
      reward: { coinsPerUnit: 30, gems: 0, gemsFromTarget: 1 } },
  ],
  // 07/12 : descriptions manquantes du catalogue d'origine (vides : le jeu affichait le français) ; seulement si vides
  fillDescs: {
    open_chests:  { nl: '{t} kist(en) openen' },
    buy_upgrades: { nl: '{t} upgrade(s) kopen' },
    find_gems:    { nl: '{t} edelsteen/edelstenen vinden' },
  },
  // Bonus trois missions proposé le 05/11 (chiffres : rapport #68) — désactivé jusqu'à validation
  setBonus: { enabled: false, bands: [
    { fromDepth: 1, coins: 300, gems: 1 }, { fromDepth: 50, coins: 2000, gems: 1 },
    { fromDepth: 150, coins: 10000, gems: 1 }, { fromDepth: 300, coins: 40000, gems: 2 },
  ] },
  missions: {
    break_blocks: { weight: 10, bands: [{ fromDepth: 1, targets: [20, 40, 60] }, { fromDepth: 100, targets: [50, 75, 100] }] },
    earn_coins:   { weight: 8, bands: [{ fromDepth: 1, targets: [500, 1000, 2000] }, { fromDepth: 50, targets: [5000, 10000, 20000] }, { fromDepth: 150, targets: [30000, 60000, 100000] }, { fromDepth: 300, targets: [100000, 200000, 400000] }] },
    open_chests:  { weight: 10, bands: [{ fromDepth: 1, targets: [1, 2, 3] }, { fromDepth: 100, targets: [2, 3, 4, 5] }] },
    buy_upgrades: { weight: 6, bands: [{ fromDepth: 1, targets: [1, 2, 3] }, { fromDepth: 80, targets: [2, 3, 4] }] },
    find_gems:    { weight: 8, bands: [{ fromDepth: 35, targets: [1, 2] }, { fromDepth: 120, targets: [1, 2, 3] }] },
    depth_gain:   { weight: 10, bands: [{ fromDepth: 1, targets: [10, 20, 30] }, { fromDepth: 100, targets: [20, 30, 50] }, { fromDepth: 250, targets: [30, 50, 75] }] },
  },
};

/**
 * Profils de simulation (recette : débutant 20 m, régulier 100 m, avancé 250 m, très avancé 500 m).
 * Activité : 1 bloc = 1 m ; le jeu actif fait 130 à 200 m/h (rapport #49, « une heure à équipement
 * figé ») ; débutant ≈ 30 min, régulier ≈ 45 min, avancés ≈ 1 h par jour.
 */
const PROFILES = [
  { id: 'debutant', label: 'Débutant', depth: 20, accountDays: 1, blocksPerDay: 60, upgrades: { pickaxe: 2, luck: 0, bag: 1, autodig: 0, fragment_shop: 0 } },
  { id: 'regulier', label: 'Régulier', depth: 100, accountDays: 14, blocksPerDay: 120, upgrades: { pickaxe: 8, luck: 4, bag: 5, autodig: 2, fragment_shop: 2 } },
  { id: 'avance', label: 'Avancé', depth: 250, accountDays: 60, blocksPerDay: 170, upgrades: { pickaxe: 15, luck: 12, bag: 12, autodig: 6, fragment_shop: 10 } },
  { id: 'tres_avance', label: 'Très avancé', depth: 500, accountDays: 120, blocksPerDay: 160, upgrades: { pickaxe: 15, luck: 12, bag: 12, autodig: 6, fragment_shop: 10 } },
  // 07/12 (réserve du propriétaire) : joueur avancé (niv. 15, 439 m) qui ne joue que 30 min = 60 blocs (bas de la télémétrie)
  { id: 'avance_30min', label: 'Avancé, 30 min', depth: 439, accountDays: 40, blocksPerDay: 60, upgrades: { pickaxe: 15, luck: 12, bag: 12, autodig: 4, fragment_shop: 0 } },
];
/** Niveaux maximaux d'achat comptés par « Acheter des améliorations » (public/js/upgrades.js). */
const UPGRADE_MAX = { pickaxe: 15, luck: 12, bag: 12, autodig: 6, fragment_shop: 10 };

// ── Schéma ────────────────────────────────────────────────────────────────────

/** Tables (ajout seul) et version 1 = catalogue d'origine. Idempotent. */
function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS mission_catalog_versions (
      version      INTEGER PRIMARY KEY,
      content      TEXT    NOT NULL,
      source       TEXT    NOT NULL CHECK (source IN ('origin', 'publish', 'rollback')),
      note         TEXT,
      from_version INTEGER,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS mission_catalog_draft (
      id          INTEGER PRIMARY KEY CHECK (id = 1),
      content     TEXT    NOT NULL,
      based_on    INTEGER NOT NULL,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS mission_catalog_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      action      TEXT    NOT NULL,
      version     INTEGER,
      details     TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_mission_catalog_versions_no_update BEFORE UPDATE ON mission_catalog_versions
      BEGIN SELECT RAISE(ABORT, 'mission_catalog_versions est en ajout seul (#68)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_mission_catalog_versions_no_delete BEFORE DELETE ON mission_catalog_versions
      BEGIN SELECT RAISE(ABORT, 'mission_catalog_versions est en ajout seul (#68)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_mission_catalog_audit_no_update BEFORE UPDATE ON mission_catalog_audit
      BEGIN SELECT RAISE(ABORT, 'mission_catalog_audit est en ajout seul (#68)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_mission_catalog_audit_no_delete BEFORE DELETE ON mission_catalog_audit
      BEGIN SELECT RAISE(ABORT, 'mission_catalog_audit est en ajout seul (#68)'); END;
  `);
  conn().transaction(() => {
    if (conn().prepare('SELECT 1 FROM mission_catalog_versions LIMIT 1').get()) return;
    const content = { missions: originMissions(), rotation: { ...ORIGIN_ROTATION } };   // sans setBonus = désactivé
    conn().prepare("INSERT INTO mission_catalog_versions (version, content, source, note) VALUES (1, ?, 'origin', ?)")
      .run(JSON.stringify(content), 'Conversion à l\'identique des six missions quotidiennes du jeu (#68)');
    _audit('migrate', 1, { missions: content.missions.length });
  })();
  _invalidate();
}

function _audit(action, version, details) {
  conn().prepare('INSERT INTO mission_catalog_audit (action, version, details) VALUES (?, ?, ?)')
    .run(action, version, details == null ? null : JSON.stringify(details));
}

// ── Lecture ───────────────────────────────────────────────────────────────────

let _published = null;
function _invalidate() { _published = null; }
const _originSetBonus = () => ({ ...ORIGIN_SET_BONUS, bands: [] });
const _originDayBoost = () => ({ ...ORIGIN_DAY_BOOST });

function _row(r) {
  if (!r) return null;
  const c = JSON.parse(r.content);
  return { version: r.version, missions: c.missions, rotation: c.rotation, setBonus: c.setBonus ?? _originSetBonus(), dayBoost: c.dayBoost ?? _originDayBoost(), weekly: c.weekly ?? weeklyCatalog.origin(), source: r.source, note: r.note, fromVersion: r.from_version, createdAt: r.created_at };
}

function getPublished() {
  if (!_published) _published = _row(conn().prepare('SELECT * FROM mission_catalog_versions ORDER BY version DESC LIMIT 1').get());
  return _published ?? { version: 0, missions: originMissions(), rotation: { ...ORIGIN_ROTATION }, setBonus: _originSetBonus(), dayBoost: _originDayBoost(), weekly: weeklyCatalog.origin(), source: 'origin' };
}

function getVersion(version) {
  return _row(conn().prepare('SELECT * FROM mission_catalog_versions WHERE version = ?').get(Number(version)));
}

function listVersions() {
  return conn().prepare('SELECT version, source, note, from_version AS fromVersion, created_at AS createdAt FROM mission_catalog_versions ORDER BY version DESC').all();
}

function getDraft() {
  const r = conn().prepare('SELECT * FROM mission_catalog_draft WHERE id = 1').get();
  if (!r) return null;
  const c = JSON.parse(r.content);
  return { missions: c.missions, rotation: c.rotation, setBonus: c.setBonus ?? _originSetBonus(), dayBoost: c.dayBoost ?? _originDayBoost(), weekly: c.weekly ?? weeklyCatalog.origin(), basedOn: r.based_on, updatedAt: r.updated_at };
}

function publishedIds() {
  const ids = new Set();
  for (const r of conn().prepare('SELECT content FROM mission_catalog_versions').all()) for (const x of JSON.parse(r.content).missions) ids.add(x.id);
  return ids;
}

/**
 * Catalogue lu par le jeu de TOUS les joueurs (drapeau de server/missionsLive.js en mode `on`, #68
 * étape B). OFF par défaut ; le mode `pilot` ne concerne que des comptes listés (pas le manifeste d'icônes).
 */
function isLive(nowMs = Date.now()) {
  try { return require('./missionsLive').onForAll(nowMs); } catch (_) { return false; }
}

// ── Validation ────────────────────────────────────────────────────────────────

const _round = (n) => Math.round(n * 10000) / 10000;
function _text(v, max) { return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max); }
const _isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Normalise une mission saisie ; lève CatalogError au premier défaut bloquant. */
function normalizeMission(input) {
  if (!input || typeof input !== 'object') throw new CatalogError(400, 'Mission invalide.');
  const id = String(input.id ?? '').trim();
  if (!ID_RE.test(id)) throw new CatalogError(400, `Identifiant « ${id} » invalide (a-z, 0-9, _ ; 2 à 40 caractères).`);
  const where = `« ${id} »`;
  const type = String(input.type ?? '');
  const def = TYPES[type];
  if (!def) throw new CatalogError(400, `${where} : type inconnu (compteurs du moteur uniquement).`);
  const category = String(input.category || def.category);
  if (!CATEGORIES[category]) throw new CatalogError(400, `${where} : catégorie inconnue.`);
  const weight = Number(input.weight);
  if (!_isInt(weight, 1, 100)) throw new CatalogError(400, `${where} : poids entier de 1 à 100.`);
  const minAccountDays = Number(input.minAccountDays ?? 0);
  if (!_isInt(minAccountDays, 0, 3650)) throw new CatalogError(400, `${where} : ancienneté minimale entière de 0 à 3650 jours.`);
  const maxAccountDays = input.maxAccountDays == null || input.maxAccountDays === '' ? null : Number(input.maxAccountDays);
  if (maxAccountDays != null && (!_isInt(maxAccountDays, minAccountDays, 3650))) {
    throw new CatalogError(400, `${where} : ancienneté maximale entière ≥ ancienneté minimale (ou vide).`);
  }
  const rawBands = Array.isArray(input.bands) ? input.bands : [];
  if (!rawBands.length || rawBands.length > MAX_BANDS) throw new CatalogError(400, `${where} : 1 à ${MAX_BANDS} tranches de profondeur.`);
  const bands = rawBands.map((b, i) => {
    const fromDepth = Number(b?.fromDepth);
    if (!_isInt(fromDepth, 1, DEPTH_MAX)) throw new CatalogError(400, `${where} : tranche ${i + 1}, profondeur de départ entière de 1 à ${DEPTH_MAX}.`);
    const targets = (Array.isArray(b?.targets) ? b.targets : []).map(Number);
    if (!targets.length || targets.length > MAX_TARGETS) throw new CatalogError(400, `${where} : tranche dès ${fromDepth} m, 1 à ${MAX_TARGETS} objectifs.`);
    targets.forEach(n => {
      if (!_isInt(n, 1, def.cap)) throw new CatalogError(400, `${where} : tranche dès ${fromDepth} m, objectifs entiers de 1 à ${def.cap} ${def.unit}.`);
    });
    if (new Set(targets).size !== targets.length) throw new CatalogError(400, `${where} : tranche dès ${fromDepth} m, objectif en double.`);
    return { fromDepth, targets: [...targets].sort((a, c) => a - c) };
  });
  bands.sort((a, c) => a.fromDepth - c.fromDepth);
  for (let i = 1; i < bands.length; i++) {
    if (bands[i].fromDepth === bands[i - 1].fromDepth) throw new CatalogError(400, `${where} : deux tranches commencent à ${bands[i].fromDepth} m.`);
  }
  const r = input.reward ?? {};
  const coinsPerUnit = Number(r.coinsPerUnit);
  if (!Number.isFinite(coinsPerUnit) || coinsPerUnit < 0 || coinsPerUnit > 1000) throw new CatalogError(400, `${where} : pièces par unité de 0 à 1000.`);
  const gems = Number(r.gems ?? 0);
  if (!_isInt(gems, 0, 5)) throw new CatalogError(400, `${where} : gemmes de récompense entières de 0 à 5.`);
  const gemsFromTarget = Number(r.gemsFromTarget ?? 1);
  if (!_isInt(gemsFromTarget, 1, def.cap)) throw new CatalogError(400, `${where} : seuil des gemmes entier de 1 à ${def.cap}.`);
  const names = {}, descs = {};
  for (const l of LANGS) {
    names[l] = _text(input.names?.[l], 40);
    descs[l] = _text(input.descs?.[l], 120);
  }
  if (!names.fr) throw new CatalogError(400, `${where} : nom français obligatoire.`);
  if (!descs.fr.includes('{t}')) throw new CatalogError(400, `${where} : la description française doit contenir {t} (l'objectif).`);
  const icon = _text(input.icon, 8);
  if (!icon) throw new CatalogError(400, `${where} : icône (emoji) obligatoire, elle sert de repli à l'image.`);
  const image = input.image ? String(input.image) : null;
  if (image && !IMAGE_RE.test(image)) throw new CatalogError(400, `${where} : image invalide (atelier d'icônes uniquement).`);
  return {
    id, active: input.active !== false, type, category, icon, image, names, descs, weight, minAccountDays, maxAccountDays,
    bands, reward: { coinsPerUnit: _round(coinsPerUnit), gems, gemsFromTarget },
  };
}

function normalizeRotation(input) {
  const r = input ?? {};
  const mode = r.mode === 'adaptive' ? 'adaptive' : r.mode === 'origin' ? 'origin' : null;
  if (!mode) throw new CatalogError(400, 'Rotation : mode « origin » ou « adaptive ».');
  const n = (k, min, max) => {
    const v = Number(r[k]);
    if (!_isInt(v, min, max)) throw new CatalogError(400, `Rotation : ${ROTATION_FIELDS[k]} — entier de ${min} à ${max}.`);
    return v;
  };
  const repeatFactor = Number(r.repeatFactor);
  if (!Number.isFinite(repeatFactor) || repeatFactor < 0 || repeatFactor > 1) throw new CatalogError(400, 'Rotation : poids anti-répétition de 0 à 1.');
  const timezone = r.timezone === 'Europe/Brussels' ? 'Europe/Brussels' : r.timezone === 'browser' ? 'browser' : null;
  if (!timezone) throw new CatalogError(400, 'Rotation : changement de jour « browser » ou « Europe/Brussels ».');
  const graded = normalizeGraded(r.graded);
  if (graded && mode !== 'adaptive') throw new CatalogError(400, 'Rotation : les paliers de difficulté exigent le mode « adaptive ».');
  if (graded && !(Number(r.dayBlocks) > 0)) throw new CatalogError(400, 'Rotation : les paliers de difficulté exigent une journée de référence (blocs) > 0.');
  return {
    mode, perDay: n('perDay', 1, GRADED_LIMITS.maxPerDay), maxPerCategory: n('maxPerCategory', 1, GRADED_LIMITS.maxPerDay), repeatDays: n('repeatDays', 0, 7),
    repeatFactor: _round(repeatFactor), perPlayer: r.perPlayer === true, dayBlocks: n('dayBlocks', 0, 20000), timezone, ...(graded ? { graded } : {}),
  };
}

/**
 * Paliers de difficulté (06/12) : null (objectifs des tranches, comportement d'avant) ou
 * { bands: [{ fromDepth, tiers: ['easy', 'easy', 'mid', …] }], rewardShare }. Le nombre de missions du
 * jour = nombre de paliers de la tranche de profondeur du joueur (5 à 7 selon la progression).
 * `rewardShare` : récompense en pièces = part des pièces que rapporte le travail demandé (indexée sur la
 * profondeur, jamais un pourcentage du solde) ; 0 = barème par unité de la mission.
 */
function normalizeGraded(input) {
  if (input == null || input === false) return null;
  if (typeof input !== 'object') throw new CatalogError(400, 'Paliers de difficulté : objet attendu.');
  const raw = Array.isArray(input.bands) ? input.bands : [];
  if (!raw.length || raw.length > GRADED_LIMITS.maxBands) throw new CatalogError(400, `Paliers de difficulté : 1 à ${GRADED_LIMITS.maxBands} tranches.`);
  const bands = raw.map((b, i) => {
    const fromDepth = Number(b?.fromDepth);
    if (!_isInt(fromDepth, 1, DEPTH_MAX)) throw new CatalogError(400, `Paliers de difficulté, tranche ${i + 1} : profondeur entière de 1 à ${DEPTH_MAX}.`);
    const tiers = Array.isArray(b?.tiers) ? b.tiers.map(String) : [];
    if (tiers.length < GRADED_LIMITS.minPerDay || tiers.length > GRADED_LIMITS.maxPerDay) throw new CatalogError(400, `Paliers de difficulté, dès ${fromDepth} m : ${GRADED_LIMITS.minPerDay} à ${GRADED_LIMITS.maxPerDay} missions.`);
    for (const t of tiers) if (!TIERS[t]) throw new CatalogError(400, `Paliers de difficulté, dès ${fromDepth} m : palier « ${t.slice(0, 20)} » inconnu (${Object.keys(TIERS).join(', ')}).`);
    // Journée de référence propre à la tranche (débutants : séance plus courte) ; absente = celle de la rotation
    const dayBlocks = b?.dayBlocks == null || b.dayBlocks === '' ? null : Number(b.dayBlocks);
    if (dayBlocks != null && !_isInt(dayBlocks, 10, 20000)) throw new CatalogError(400, `Paliers de difficulté, dès ${fromDepth} m : journée de référence entière de 10 à 20 000 blocs.`);
    return { fromDepth, tiers: [...tiers].sort((a, c) => TIERS[a].rank - TIERS[c].rank), ...(dayBlocks != null ? { dayBlocks } : {}) };
  });
  for (let i = 1; i < bands.length; i++) {
    if (bands[i].fromDepth <= bands[i - 1].fromDepth) throw new CatalogError(400, 'Paliers de difficulté : profondeurs strictement croissantes.');
  }
  if (bands[0].fromDepth !== 1) throw new CatalogError(400, 'Paliers de difficulté : la première tranche commence à 1 m (débutants compris).');
  const rewardShare = Number(input.rewardShare ?? 0);
  if (!Number.isFinite(rewardShare) || rewardShare < GRADED_LIMITS.rewardShare[0] || rewardShare > GRADED_LIMITS.rewardShare[1]) {
    throw new CatalogError(400, `Paliers de difficulté : part de récompense de ${GRADED_LIMITS.rewardShare[0]} à ${GRADED_LIMITS.rewardShare[1]}.`);
  }
  return { bands, rewardShare: _round(rewardShare) };
}

/** Tranche de paliers pour une profondeur (null = rotation sans paliers). */
function gradedBand(rotation, depth) {
  const g = rotation?.graded;
  if (!g) return null;
  return [...g.bands].reverse().find(b => depth >= b.fromDepth) ?? g.bands[0];
}
/** Paliers du jour pour une profondeur (null = rotation sans paliers). */
function tiersFor(rotation, depth) {
  return gradedBand(rotation, depth)?.tiers ?? null;
}

/** Nombre maximal de missions par jour d'une rotation (paliers compris). */
function maxPerDay(rotation) {
  return rotation?.graded ? Math.max(...rotation.graded.bands.map(b => b.tiers.length)) : (rotation?.perDay ?? 0);
}

/** Bonus du jour : boost de pièces borné, désactivé par défaut. */
function normalizeDayBoost(input) {
  const b = input ?? {};
  const enabled = b.enabled === true;
  const coinsPct = Number(b.coinsPct ?? 0), hours = Number(b.hours ?? 0);
  if (!enabled && !coinsPct && !hours) return _originDayBoost();
  const [pMin, pMax] = DAY_BOOST_LIMITS.coinsPct, [hMin, hMax] = DAY_BOOST_LIMITS.hours;
  if (!Number.isFinite(coinsPct) || coinsPct < pMin || coinsPct > pMax || Math.round(coinsPct * 10) !== coinsPct * 10) {
    throw new CatalogError(400, `Bonus du jour : pièces en plus de ${pMin} à ${pMax} % (au dixième).`);
  }
  if (!_isInt(hours, hMin, hMax)) throw new CatalogError(400, `Bonus du jour : durée entière de ${hMin} à ${hMax} heures.`);
  return { enabled, coinsPct, hours };
}

/** Bonus trois missions : paliers croissants par profondeur, montants bornés. */
function normalizeSetBonus(input) {
  const b = input ?? {};
  if (!Array.isArray(b.bands ?? [])) throw new CatalogError(400, 'Bonus trois missions : paliers attendus.');
  const raw = b.bands ?? [];
  if (raw.length > SET_BONUS_LIMITS.maxBands) throw new CatalogError(400, `Bonus trois missions : au plus ${SET_BONUS_LIMITS.maxBands} paliers.`);
  const bands = raw.map((x, i) => {
    const fromDepth = Number(x?.fromDepth), coins = Number(x?.coins ?? 0), gems = Number(x?.gems ?? 0);
    if (!_isInt(fromDepth, 1, DEPTH_MAX)) throw new CatalogError(400, `Bonus trois missions, palier ${i + 1} : profondeur entière de 1 à ${DEPTH_MAX}.`);
    if (!_isInt(coins, ...SET_BONUS_LIMITS.coins)) throw new CatalogError(400, `Bonus trois missions, palier ${i + 1} : pièces de 0 à ${SET_BONUS_LIMITS.coins[1]}.`);
    if (!_isInt(gems, ...SET_BONUS_LIMITS.gems)) throw new CatalogError(400, `Bonus trois missions, palier ${i + 1} : gemmes de 0 à ${SET_BONUS_LIMITS.gems[1]} (plafond anti-inflation).`);
    return { fromDepth, coins, gems };
  });
  for (let i = 1; i < bands.length; i++) {
    if (bands[i].fromDepth <= bands[i - 1].fromDepth) throw new CatalogError(400, 'Bonus trois missions : profondeurs des paliers strictement croissantes.');
  }
  if (bands.length && bands[0].fromDepth !== 1) throw new CatalogError(400, 'Bonus trois missions : le premier palier commence à 1 m (accessible à tous, débutants compris).');
  const enabled = b.enabled === true;
  if (enabled && !bands.some(x => x.coins || x.gems)) throw new CatalogError(400, 'Bonus trois missions activé sans aucune récompense.');
  return { enabled, bands };
}

/** Palier du bonus trois missions à une profondeur (null si aucun). */
function setBonusFor(setBonus, depth) {
  const band = [...(setBonus?.bands ?? [])].reverse().find(b => depth >= b.fromDepth);
  return band ? { fromDepth: band.fromDepth, coins: band.coins, gems: band.gems } : null;
}

/**
 * Valide un catalogue complet (brouillon avant publication).
 * @returns {{ errors: string[], warnings: string[], missions: object[], rotation: object|null }}
 */
function validateCatalog(raw, rotationRaw, { requiredIds = publishedIds(), setBonus: setBonusRaw = ORIGIN_SET_BONUS, dayBoost: dayBoostRaw = ORIGIN_DAY_BOOST, weekly: weeklyRaw = null } = {}) {
  const errors = [], warnings = [];
  let rotation = null, setBonus = null, dayBoost = null, weekly = null;
  try { weekly = weeklyCatalog.normalize(weeklyRaw); } catch (err) { if (!(err instanceof CatalogError)) throw err; errors.push(err.message); }
  try { dayBoost = normalizeDayBoost(dayBoostRaw); } catch (err) { if (!(err instanceof CatalogError)) throw err; errors.push(err.message); }
  if (dayBoost?.enabled) warnings.push(`Bonus du jour activé : +${dayBoost.coinsPct} % de pièces en minant pendant ${dayBoost.hours} h, une fois par jour, pour les comptes en mode serveur (Pilote ou Tous).`);
  try { rotation = normalizeRotation(rotationRaw); } catch (err) { if (!(err instanceof CatalogError)) throw err; errors.push(err.message); }
  try { setBonus = normalizeSetBonus(setBonusRaw); } catch (err) { if (!(err instanceof CatalogError)) throw err; errors.push(err.message); }
  if (setBonus?.enabled) warnings.push('Bonus trois missions activé : le jeu ne l\'applique pas encore (moteur à brancher après validation du barème).');
  if (!Array.isArray(raw) || !raw.length) return { errors: [...errors, 'Catalogue vide.'], warnings, missions: [], rotation, setBonus, dayBoost, weekly };
  if (raw.length > MAX_MISSIONS) errors.push(`Au plus ${MAX_MISSIONS} missions.`);
  const missions = [];
  const seen = new Set();
  for (const m of raw) {
    try {
      const x = normalizeMission(m);
      if (seen.has(x.id)) { errors.push(`Identifiant « ${x.id} » en double.`); continue; }
      seen.add(x.id);
      missions.push(x);
    } catch (err) {
      if (!(err instanceof CatalogError)) throw err;
      errors.push(err.message);
    }
  }
  for (const id of requiredIds) {
    if (!seen.has(id)) errors.push(`« ${id} » est déjà publiée : elle ne peut pas être supprimée, seulement archivée.`);
  }
  const active = missions.filter(x => x.active);
  if (rotation && active.length < maxPerDay(rotation)) errors.push(`${maxPerDay(rotation)} missions par jour mais seulement ${active.length} mission(s) active(s).`);
  if (rotation?.mode === 'origin' && missions.some(x => x.active && TYPES[x.type]?.serverOnly)) {
    warnings.push('Rotation « origin » : une mission à compteur serveur active peut être tirée (comptes en mode serveur seulement).');
  }
  for (const x of missions) {
    if (!x.active) warnings.push(`« ${x.id} » est archivée : plus jamais tirée ; une mission déjà attribuée aujourd'hui reste réclamable.`);
    for (const l of LANGS) {
      if (!x.names[l]) warnings.push(`« ${x.id} » : nom ${l.toUpperCase()} manquant (repli sur le français).`);
      else if (x.descs[l] && !x.descs[l].includes('{t}')) warnings.push(`« ${x.id} » : description ${l.toUpperCase()} sans {t} (objectif non affiché).`);
    }
  }
  if (rotation?.mode === 'origin' && missions.some(x => x.bands.length > 1)) {
    warnings.push('Rotation « origin » : seule la première tranche de profondeur est utilisée (comme le jeu actuel).');
  }
  return { errors, warnings, missions, rotation, setBonus, dayBoost, weekly };
}

/** Écarts entre deux catalogues, champ par champ (missions + réglages de rotation). */
function diff(from, to) {
  const before = new Map(from.missions.map(x => [x.id, x]));
  const changes = [];
  for (const x of to.missions) {
    const b = before.get(x.id);
    if (!b) { changes.push({ id: x.id, kind: 'added' }); continue; }
    const fields = Object.keys(x).filter(k => JSON.stringify(x[k] ?? null) !== JSON.stringify(b[k] ?? null))
      .map(k => ({ field: k, before: b[k] ?? null, after: x[k] ?? null }));
    if (fields.length) changes.push({ id: x.id, kind: 'changed', fields });
  }
  const rf = Object.keys(ROTATION_FIELDS).filter(k => JSON.stringify(from.rotation?.[k] ?? null) !== JSON.stringify(to.rotation?.[k] ?? null))
    .map(k => ({ field: k, before: from.rotation?.[k] ?? null, after: to.rotation?.[k] ?? null }));
  if (rf.length) changes.push({ id: '(rotation)', kind: 'rotation', fields: rf });
  if (from.setBonus !== undefined || to.setBonus !== undefined) {
    const a = from.setBonus ?? ORIGIN_SET_BONUS, b = to.setBonus ?? ORIGIN_SET_BONUS;
    const bf = ['enabled', 'bands'].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => ({ field: k, before: a[k], after: b[k] }));
    if (bf.length) changes.push({ id: '(bonus)', kind: 'setBonus', fields: bf });
  }
  if (from.dayBoost !== undefined || to.dayBoost !== undefined) {
    const a = from.dayBoost ?? ORIGIN_DAY_BOOST, b = to.dayBoost ?? ORIGIN_DAY_BOOST;
    const bf = ['enabled', 'coinsPct', 'hours'].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => ({ field: k, before: a[k], after: b[k] }));
    if (bf.length) changes.push({ id: '(bonus du jour)', kind: 'dayBoost', fields: bf });
  }
  if (from.weekly !== undefined || to.weekly !== undefined) {
    const a = from.weekly ?? weeklyCatalog.origin(), b = to.weekly ?? weeklyCatalog.origin();
    const wf = ['enabled', 'count', 'refBlocks', 'completion', 'missions'].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => ({ field: k, before: a[k], after: b[k] }));
    if (wf.length) changes.push({ id: '(semaine)', kind: 'weekly', fields: wf });
  }
  return changes;
}

// ── Brouillon, publication, retour arrière ────────────────────────────────────

function _saveDraft(missions, rotation, basedOn, setBonus, dayBoost, weekly) {
  conn().prepare(`INSERT INTO mission_catalog_draft (id, content, based_on, updated_at) VALUES (1, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET content = excluded.content, based_on = excluded.based_on, updated_at = excluded.updated_at`)
    .run(JSON.stringify({ missions, rotation, setBonus: setBonus ?? _originSetBonus(), dayBoost: dayBoost ?? _originDayBoost(), weekly: weekly ?? weeklyCatalog.origin() }), basedOn);
}

function _draftOrCurrent() {
  const current = getPublished();
  // Copie : la version en vigueur est en cache et ne doit jamais être modifiée en place
  return getDraft() ?? { ...JSON.parse(JSON.stringify({ missions: current.missions, rotation: current.rotation, setBonus: current.setBonus, dayBoost: current.dayBoost, weekly: current.weekly })), basedOn: current.version };
}

/** Brouillon identique à la version en vigueur : supprimé (aucun changement en attente). */
function _dropIfClean() {
  const draft = getDraft();
  const current = getPublished();
  if (!draft || draft.basedOn !== current.version || draft.missions.length !== current.missions.length) return false;
  if (diff(current, draft).length) return false;
  conn().prepare('DELETE FROM mission_catalog_draft WHERE id = 1').run();
  _audit('draft_clean', null, null);
  return true;
}

/** Ajoute ou modifie une mission dans le brouillon (créé depuis la version en vigueur si absent). */
function upsertDraftMission(input) {
  const x = normalizeMission(input);
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    const i = draft.missions.findIndex(m => m.id === x.id);
    if (i < 0 && draft.missions.length >= MAX_MISSIONS) throw new CatalogError(400, `Au plus ${MAX_MISSIONS} missions.`);
    const before = i >= 0 ? draft.missions[i] : null;
    if (i >= 0) draft.missions[i] = x; else draft.missions.push(x);
    _saveDraft(draft.missions, draft.rotation, draft.basedOn, draft.setBonus, draft.dayBoost, draft.weekly);
    _audit(i >= 0 ? 'draft_update' : 'draft_add', null, { id: x.id, changes: before ? diff({ missions: [before] }, { missions: [x] })[0]?.fields ?? [] : null });
    return { mission: x, draftDropped: _dropIfClean() };
  })();
}

/** Modifie les réglages de rotation dans le brouillon. */
function setDraftRotation(input) {
  const rotation = normalizeRotation(input);
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    const changes = diff({ missions: [], rotation: draft.rotation }, { missions: [], rotation }).flatMap(c => c.fields);
    _saveDraft(draft.missions, rotation, draft.basedOn, draft.setBonus, draft.dayBoost, draft.weekly);
    _audit('draft_rotation', null, { changes });
    return { rotation, draftDropped: _dropIfClean() };
  })();
}

/** Modifie le bonus trois missions dans le brouillon (jamais lu par le jeu tant que non branché). */
function setDraftSetBonus(input) {
  const setBonus = normalizeSetBonus(input);
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    const changes = diff({ missions: [], setBonus: draft.setBonus }, { missions: [], setBonus }).flatMap(c => c.fields);
    _saveDraft(draft.missions, draft.rotation, draft.basedOn, setBonus, draft.dayBoost, draft.weekly);
    _audit('draft_set_bonus', null, { changes });
    return { setBonus, draftDropped: _dropIfClean() };
  })();
}

/** Modifie le bonus du jour dans le brouillon (appliqué seulement après publication, comptes en mode serveur). */
function setDraftDayBoost(input) {
  const dayBoost = normalizeDayBoost(input);
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    const changes = diff({ missions: [], dayBoost: draft.dayBoost }, { missions: [], dayBoost }).flatMap(c => c.fields);
    _saveDraft(draft.missions, draft.rotation, draft.basedOn, draft.setBonus, dayBoost, draft.weekly);
    _audit('draft_day_boost', null, { changes });
    return { dayBoost, draftDropped: _dropIfClean() };
  })();
}

/** Modifie la section « Semaine » (#217) dans le brouillon : jamais appliquée avant publication, ni aux semaines déjà attribuées. */
function setDraftWeekly(input) {
  const weekly = weeklyCatalog.normalize(input);
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    const changes = diff({ missions: [], weekly: draft.weekly }, { missions: [], weekly }).flatMap(c => c.fields);
    _saveDraft(draft.missions, draft.rotation, draft.basedOn, draft.setBonus, draft.dayBoost, weekly);
    _audit('draft_weekly', null, { changes });
    return { weekly, draftDropped: _dropIfClean() };
  })();
}

/**
 * Publie la section « Semaine » seule (décision du propriétaire #217) : missions du jour, rotation et bonus de la version en
 * vigueur inchangés. Un brouillon en cours est conservé et rebasé, jamais publié à l'insu du panel.
 */
function publishWeekly(input, { note } = {}) {
  const r = conn().transaction(() => {
    const cur = getPublished(), draft = getDraft();
    const v = validateCatalog(cur.missions, cur.rotation, { setBonus: cur.setBonus, dayBoost: cur.dayBoost, weekly: input });
    if (v.errors.length) throw new CatalogError(400, 'Missions de la semaine invalides.', v.errors);
    const version = cur.version + 1;
    conn().prepare("INSERT INTO mission_catalog_versions (version, content, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
      .run(version, JSON.stringify({ missions: cur.missions, rotation: cur.rotation, setBonus: cur.setBonus, dayBoost: cur.dayBoost, weekly: v.weekly }), _text(note, 300) || null, cur.version);
    if (draft && draft.basedOn === cur.version) _saveDraft(draft.missions, draft.rotation, version, draft.setBonus, draft.dayBoost, v.weekly);
    _audit('publish', version, { note: _text(note, 300) || null, changes: diff(cur, { ...cur, weekly: v.weekly }), draftRebased: !!draft });
    return { version };
  })();
  _invalidate();
  return r;
}

/**
 * Charge la proposition de barème adaptatif dans le brouillon (objectifs par tranche de
 * profondeur, poids, rotation). Rien n'est publié ; récompenses par unité inchangées.
 */
function loadProposalIntoDraft() {
  return conn().transaction(() => {
    const draft = _draftOrCurrent();
    for (const m of draft.missions) {
      const p = PROPOSAL.missions[m.id];
      if (p) Object.assign(m, JSON.parse(JSON.stringify(p)));
    }
    // Textes manquants (07/12) : complétés seulement s'ils sont vides (une traduction saisie dans le panel est gardée)
    for (const m of draft.missions) {
      for (const [lang, txt] of Object.entries(PROPOSAL.fillDescs[m.id] ?? {})) if (!String(m.descs?.[lang] ?? '').trim()) m.descs = { ...m.descs, [lang]: txt };
    }
    // Missions à compteur serveur (06/12) : ajoutées si absentes (une mission déjà présente garde ses textes et son image)
    const added = [];
    for (const nm of PROPOSAL.newMissions) {
      if (!draft.missions.some(m => m.id === nm.id)) { draft.missions.push(JSON.parse(JSON.stringify(nm))); added.push(nm.id); }
    }
    // Bonus trois missions : paliers proposés, état (activé ou non) du brouillon conservé
    const setBonus = { ...JSON.parse(JSON.stringify(PROPOSAL.setBonus)), enabled: draft.setBonus?.enabled === true };
    const dayBoost = { ...PROPOSAL.dayBoost };
    const v = validateCatalog(draft.missions, PROPOSAL.rotation, { setBonus, dayBoost });
    if (v.errors.length) throw new CatalogError(400, 'Proposition incompatible avec le brouillon.', v.errors);
    _saveDraft(v.missions, v.rotation, draft.basedOn, v.setBonus, v.dayBoost, draft.weekly);
    _audit('draft_proposal', null, { missions: Object.keys(PROPOSAL.missions), added });
    return { draftDropped: _dropIfClean() };
  })();
}

/** Remet UNE mission publiée à son état en vigueur dans le brouillon. */
function revertDraftMission(id) {
  return conn().transaction(() => {
    const draft = getDraft();
    const pub = getPublished().missions.find(m => m.id === id);
    if (!pub) throw new CatalogError(409, `« ${id} » n'est pas dans la version en vigueur : retirez-la du brouillon.`);
    const i = draft ? draft.missions.findIndex(m => m.id === id) : -1;
    if (i < 0 || !diff({ missions: [pub] }, { missions: [draft.missions[i]] }).length) throw new CatalogError(409, `« ${id} » n'a aucune modification dans le brouillon.`);
    draft.missions[i] = pub;
    _saveDraft(draft.missions, draft.rotation, draft.basedOn, draft.setBonus, draft.dayBoost, draft.weekly);
    _audit('draft_revert', null, { id });
    return { mission: pub, draftDropped: _dropIfClean() };
  })();
}

/** Retire du brouillon une mission jamais publiée. */
function removeDraftMission(id) {
  return conn().transaction(() => {
    if (publishedIds().has(id)) throw new CatalogError(409, `« ${id} » est déjà publiée : archivez-la au lieu de la supprimer.`);
    const draft = getDraft();
    if (!draft || !draft.missions.some(m => m.id === id)) throw new CatalogError(404, 'Mission absente du brouillon.');
    _saveDraft(draft.missions.filter(m => m.id !== id), draft.rotation, draft.basedOn, draft.setBonus, draft.dayBoost, draft.weekly);
    _audit('draft_remove', null, { id });
    _dropIfClean();
  })();
}

function discardDraft() {
  const r = conn().prepare('DELETE FROM mission_catalog_draft WHERE id = 1').run();
  if (r.changes) _audit('draft_discard', null, null);
  return r.changes > 0;
}

/** Publication atomique du brouillon (refusée si invalide ou si la version a changé entre-temps). */
function publishDraft({ note, expectedBasedOn } = {}) {
  const result = conn().transaction(() => {
    const draft = getDraft();
    if (!draft) throw new CatalogError(409, 'Aucun brouillon à publier.');
    const current = getPublished();
    if (draft.basedOn !== current.version || (expectedBasedOn != null && Number(expectedBasedOn) !== current.version)) {
      throw new CatalogError(409, `Le brouillon part de la version ${draft.basedOn}, la version en vigueur est la ${current.version} : rechargez.`);
    }
    const v = validateCatalog(draft.missions, draft.rotation, { setBonus: draft.setBonus, dayBoost: draft.dayBoost, weekly: draft.weekly });
    if (v.errors.length) throw new CatalogError(400, 'Brouillon invalide.', v.errors);
    const changes = diff(current, v);
    if (!changes.length) throw new CatalogError(409, 'Aucun changement par rapport à la version en vigueur.');
    const version = current.version + 1;
    conn().prepare("INSERT INTO mission_catalog_versions (version, content, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
      .run(version, JSON.stringify({ missions: v.missions, rotation: v.rotation, setBonus: v.setBonus, dayBoost: v.dayBoost, weekly: v.weekly }), _text(note, 300) || null, current.version);
    conn().prepare('DELETE FROM mission_catalog_draft WHERE id = 1').run();
    _audit('publish', version, { changes });
    return { version, changes, warnings: v.warnings };
  })();
  _invalidate();
  return result;
}

/** Retour arrière : publie une NOUVELLE version reprenant une version antérieure (missions ajoutées depuis : archivées). */
function rollbackTo(target, { note } = {}) {
  const result = conn().transaction(() => {
    const old = getVersion(target);
    if (!old) throw new CatalogError(404, 'Version introuvable.');
    const current = getPublished();
    if (old.version === current.version) throw new CatalogError(409, 'Cette version est déjà en vigueur.');
    const ids = new Set(old.missions.map(x => x.id));
    const missions = [...old.missions, ...current.missions.filter(x => !ids.has(x.id)).map(x => ({ ...x, active: false }))];
    const v = validateCatalog(missions, old.rotation, { setBonus: old.setBonus, dayBoost: old.dayBoost, weekly: old.weekly });
    if (v.errors.length) throw new CatalogError(400, 'Retour arrière impossible.', v.errors);
    const version = current.version + 1;
    conn().prepare("INSERT INTO mission_catalog_versions (version, content, source, note, from_version) VALUES (?, ?, 'rollback', ?, ?)")
      .run(version, JSON.stringify({ missions: v.missions, rotation: v.rotation, setBonus: v.setBonus, dayBoost: v.dayBoost, weekly: v.weekly }), _text(note, 300) || `Retour à la version ${old.version}`, old.version);
    conn().prepare('DELETE FROM mission_catalog_draft WHERE id = 1').run();
    _audit('rollback', version, { to: old.version, changes: diff(current, v) });
    return { version, restored: old.version };
  })();
  _invalidate();
  return result;
}

function listAudit(limit = 100) {
  return conn().prepare('SELECT * FROM mission_catalog_audit ORDER BY id DESC LIMIT ?').all(limit)
    .map(a => ({ ...a, details: a.details ? JSON.parse(a.details) : null }));
}

// ── Rotation : tirage reproductible et adaptation au joueur ───────────────────

/** Hash et LCG identiques à public/js/dailyMissions.js (rotation d'origine reproduite à l'identique). */
function _hash(str) {
  let h = 0xdeadbeef;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x9e3779b9);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
const _lcg = (n) => ((n * 1664525 + 1013904223) >>> 0);

function rewardFor(m, target) {
  return { coins: Math.round(target * m.reward.coinsPerUnit), gems: target >= m.reward.gemsFromTarget ? m.reward.gems : 0 };
}

/** Rotation d'origine : 3 missions distinctes, tirage uniforme commun à tous (jeu actuel). */
function _planOrigin(missions, rotation, dateStr) {
  let rng = _hash(dateStr);
  const pool = missions.filter(m => m.active);
  const out = [];
  for (let i = 0; i < rotation.perDay && pool.length; i++) {
    rng = _lcg(rng);
    const m = pool.splice(rng % pool.length, 1)[0];
    rng = _lcg(rng);
    const targets = m.bands[0].targets;
    const target = targets[rng % targets.length];
    out.push({ id: m.id, type: m.type, target, reward: rewardFor(m, target) });
  }
  return out;
}

const _blockTypes = () => {
  try { return blockCatalog.getPublished().types; } catch (_) { return blockCatalog.originTypes(); }
};

/**
 * Quantités attendues pour `blocks` blocs cassés à partir de `depth` (catalogue de blocs publié,
 * Chance du joueur) : coffres minés, gemmes, pièces (base × Sac, hors reliques et boosts).
 */
function expectedPerDay(profile, blocks, types = _blockTypes()) {
  const luck = profile.upgrades?.luck ?? 0;
  const bag = 1 + (profile.upgrades?.bag ?? 0) * 0.3;
  const byId = new Map(types.map(t => [t.id, t]));
  const out = { blocks, meters: blocks, chests: 0, gems: 0, ores: 0, coins: 0 };
  if (!blocks) return out;
  const step = Math.max(1, Math.ceil(blocks / 60));
  for (let b = 0; b < blocks; b += step) {
    const d = profile.depth + b;
    const n = Math.min(step, blocks - b);
    for (const o of blockCatalog.odds(types, d, luck)) {
      const t = byId.get(o.id);
      if (t.category === 'coffre') out.chests += o.p * n;
      if (t.category === 'gemme' && t.gemReward !== false) out.gems += o.p * n;
      if (t.category === 'minerai') out.ores += o.p * n;
      out.coins += o.p * n * Math.ceil(t.reward * (1 + (d - 1) * 0.05)) * bag;
    }
  }
  out.chests = _round(out.chests); out.gems = _round(out.gems); out.ores = _round(out.ores); out.coins = Math.round(out.coins);
  return out;
}

function _remainingUpgrades(profile) {
  // Profil d'un vrai joueur (missionsLive, 19/12) : niveaux RÉELLEMENT achetables, calculés avec le barème publié,
  // les suspensions du panel et les gemmes possédées (sinon « Acheter 1 amélioration » pouvait rester impossible)
  if (Number.isInteger(profile.upgradeRoom) && profile.upgradeRoom >= 0) return profile.upgradeRoom;
  const u = profile.upgrades ?? {};
  return Object.entries(UPGRADE_MAX).reduce((s, [k, max]) => s + Math.max(0, max - (Number(u[k]) || 0)), 0);
}

/** Quantité attendue du compteur d'un type pour une journée de référence (null = non estimable). */
function _expectedCount(type, exp) {
  switch (type) {
    case 'break_blocks': return exp.blocks;
    case 'break_manual': return exp.blocks;
    case 'depth_gain': return exp.meters;
    case 'mine_ores': return exp.ores;
    case 'open_chests': return exp.chests;
    case 'find_gems': return exp.gems;
    case 'earn_coins': return exp.coins;
    default: return null;
  }
}

/**
 * Éligibilité et objectifs possibles d'une mission pour un profil (rotation adaptative).
 * @returns {{ ok: boolean, reason?: string, band?: object, targets?: number[], cap?: number|null }}
 */
function eligibility(m, profile, rotation, exp = null) {
  if (!m.active) return { ok: false, reason: 'archivée' };
  const days = profile.accountDays ?? 0;
  if (days < m.minAccountDays) return { ok: false, reason: `compte de moins de ${m.minAccountDays} jour(s)` };
  if (m.maxAccountDays != null && days > m.maxAccountDays) return { ok: false, reason: `compte de plus de ${m.maxAccountDays} jour(s)` };
  const band = [...m.bands].reverse().find(b => profile.depth >= b.fromDepth);
  if (!band) return { ok: false, reason: `profondeur < ${m.bands[0].fromDepth} m` };
  const def = TYPES[m.type];
  let cap = null;
  if (def.needsUpgrades) {
    cap = _remainingUpgrades(profile);
    if (!cap) return { ok: false, reason: 'toutes les améliorations sont au maximum', band };
  }
  if (def.blockCategory) {
    const any = _blockTypes().some(t => t.active !== false && t.category === def.blockCategory && (def.blockCategory !== 'gemme' || t.gemReward !== false) && profile.depth >= t.minDepth);
    if (!any) return { ok: false, reason: `aucun bloc « ${def.blockCategory} » à ${profile.depth} m`, band };
  }
  if (rotation.dayBlocks > 0) {
    const e = exp ?? expectedPerDay(profile, rotation.dayBlocks);
    const n = _expectedCount(m.type, e);
    if (n != null) cap = cap == null ? Math.floor(n) : Math.min(cap, Math.floor(n));
  }
  const targets = cap == null ? band.targets : band.targets.filter(t => t <= cap);
  if (!targets.length) return { ok: false, reason: `objectif minimal ${band.targets[0]} > atteignable en une journée de référence (${cap})`, band, cap };
  return { ok: true, band, targets, cap };
}

/** Tirage reproductible à partir d'un texte (missions de la semaine, #217). */
const rng = text => _rng(_hash(text));

/** Générateur déterministe (mulberry32) à partir d'une graine. */
function _rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Missions d'un jour. Reproductible : même date + même joueur (si `perPlayer`) + même profil +
 * même historique → mêmes missions.
 * @param {object} catalog  { missions, rotation }
 * @param {object} opts     { date 'YYYY-MM-DD', profile, playerKey, history: [[ids du jour J-1], [J-2]…] }
 */
function planDay(catalog, { date, profile, playerKey = '', history = [] }) {
  const { missions, rotation } = catalog;
  if (rotation.mode === 'origin') return { missions: _planOrigin(missions, rotation, date), excluded: [] };
  if (rotation.graded) return _planGraded(catalog, { date, profile, playerKey, history });
  const rand = _rng(_hash(rotation.perPlayer ? `${date}|${playerKey}` : date));
  const exp = rotation.dayBlocks > 0 ? expectedPerDay(profile, rotation.dayBlocks) : null;
  // Anti-répétition dégressive : tirée hier → × facteur ; il y a k jours → × facteur^((N−k+1)/N)
  const penalty = (id) => history.slice(0, rotation.repeatDays).reduce((f, ids, k) =>
    (ids.includes(id) ? f * rotation.repeatFactor ** ((rotation.repeatDays - k) / rotation.repeatDays) : f), 1);
  const excluded = [];
  let pool = [];
  for (const m of missions) {
    const e = eligibility(m, profile, rotation, exp);
    if (!e.ok) { if (m.active) excluded.push({ id: m.id, reason: e.reason }); continue; }
    pool.push({ m, targets: e.targets, w: m.weight * penalty(m.id) });
  }
  // Facteur 0 : mission exclue seulement s'il reste assez de missions ; sinon poids minimal
  if (pool.filter(p => p.w > 0).length < rotation.perDay) pool = pool.map(p => ({ ...p, w: p.w || p.m.weight * 0.01 }));
  const out = [];
  const perCat = {};
  while (out.length < rotation.perDay) {
    const cand = pool.filter(p => p.w > 0 && (perCat[p.m.category] ?? 0) < rotation.maxPerCategory);
    if (!cand.length) break;
    const total = cand.reduce((s, p) => s + p.w, 0);
    let r = rand() * total;
    let pick = cand[cand.length - 1];
    for (const p of cand) { r -= p.w; if (r <= 0) { pick = p; break; } }
    pool = pool.filter(p => p !== pick);
    perCat[pick.m.category] = (perCat[pick.m.category] ?? 0) + 1;
    const target = pick.targets[Math.floor(rand() * pick.targets.length)];
    out.push({ id: pick.m.id, type: pick.m.type, target, reward: rewardFor(pick.m, target) });
  }
  return { missions: out, excluded };
}

/** P(X ≥ k) pour X ~ Poisson(lambda). */
function _poissonAtLeast(lambda, k) {
  if (k <= 0) return 1;
  let term = Math.exp(-lambda), cdf = term;
  for (let i = 1; i < k; i++) { term *= lambda / i; cdf += term; }
  return Math.max(0, 1 - cdf);
}

/** Arrondi « lisible » vers le bas : 2 chiffres significatifs (1 234 → 1 200 ; 87 → 85 au-delà de 20). */
function _nice(n) {
  if (n < 20) return Math.max(1, Math.floor(n));
  if (n < 100) return Math.floor(n / 5) * 5;
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
}

/**
 * Objectif d'une mission pour un palier (06/12) : null si la mission n'est pas faisable à ce palier.
 *   - blocs / mètres / blocs manuels : part du palier × journée de référence ;
 *   - pièces : 80 % des pièces attendues des blocs (Sac compris ; reliques, boosts et souvenirs NON comptés : prudent) ;
 *   - coffres, gemmes, minerais (aléatoires) : plus grand objectif atteint au moins 3 fois sur 4 (loi de Poisson,
 *     chances réelles du catalogue de blocs publié à la profondeur et à la Chance du joueur) ;
 *   - améliorations : Facile 1, Intermédiaire 2 (jamais plus que les niveaux restants), aucun palier plus haut.
 */
function gradedTarget(type, tier, profile, exp, session = null) {
  const def = TYPES[type];
  if (!def) return null;
  if (type === 'buy_upgrades') {
    const t = UPGRADE_TIER_TARGET[tier];
    return t && _remainingUpgrades(profile) >= t ? t : null;
  }
  let n = null;
  if (type === 'break_blocks' || type === 'depth_gain') n = _nice(exp.blocks);
  else if (type === 'break_manual') n = _nice(exp.blocks * ((profile.upgrades?.autodig ?? 0) > 0 ? MANUAL_SHARE_WITH_AUTODIG : 1));
  else if (type === 'earn_coins') n = exp.coins > 0 ? _nice(exp.coins * 0.8) : null;
  else {
    const lambda = _expectedCount(type, exp);
    if (!(lambda > 0)) return null;
    let k = 0;
    if (session) {
      const lambdaS = _expectedCount(type, session);
      while (k < def.cap && _poissonAtLeast(lambda, k + 1) >= RANDOM_TIER_MEDIAN && _poissonAtLeast(lambdaS, k + 1) >= RANDOM_SESSION_CONFIDENCE) k++;
    } else {
      while (k < def.cap && _poissonAtLeast(lambda, k + 1) >= RANDOM_CONFIDENCE) k++;
    }
    n = k || null;
  }
  return n == null ? null : Math.min(n, def.cap);
}

/**
 * Récompense d'une mission graduée : pièces = part (`rewardShare`) des pièces que rapporte le travail demandé
 * au palier (indexée sur la profondeur, jamais sur le solde ; au moins 10) ; gemmes = barème de la mission.
 * `rewardShare` = 0 : barème par unité de la mission (comportement d'avant).
 */
function gradedReward(m, target, tier, exp, rewardShare) {
  const base = rewardFor(m, target);
  if (!(rewardShare > 0)) return base;
  return { coins: Math.max(10, Math.round(exp.coins * rewardShare)), gems: base.gems };
}
/** Missions qui comptent toutes des blocs cassés (1 bloc = 1 m) : au plus 2 le même jour (diversité). */
const BLOCK_LIKE = new Set(['break_blocks', 'break_manual', 'depth_gain']);
const MAX_BLOCK_LIKE = 2;
/** Nombre minimal de missions graduées visé (débutants compris) quand les paliers en demandent au moins autant. */
const MIN_GRADED = 5;

/**
 * Rotation graduée (06/12) : un emplacement par palier (Facile → Défi) de la tranche de profondeur du
 * joueur ; pour chaque emplacement, tirage pondéré (poids × anti-répétition, plafond par catégorie,
 * missions distinctes) parmi les missions faisables à CE palier ; objectif calculé (gradedTarget).
 */
function _planGraded(catalog, { date, profile, playerKey, history }) {
  const { missions, rotation } = catalog;
  const band = gradedBand(rotation, profile.depth);
  const tiers = band.tiers;
  const refBlocks = band.dayBlocks ?? rotation.dayBlocks;
  const rand = _rng(_hash(rotation.perPlayer ? `${date}|${playerKey}|graded` : `${date}|graded`));
  const penalty = (id) => history.slice(0, rotation.repeatDays).reduce((f, ids, k) =>
    (ids.includes(id) ? f * rotation.repeatFactor ** ((rotation.repeatDays - k) / rotation.repeatDays) : f), 1);
  const expBy = {};
  for (const t of new Set(tiers)) expBy[t] = expectedPerDay(profile, Math.max(1, Math.round(refBlocks * TIERS[t].share)));
  const session = expectedPerDay(profile, refBlocks);   // séance de référence entière (objectifs aléatoires, 07/12)
  const excluded = [];
  const base = [];
  for (const m of missions) {
    if (!m.active) continue;
    const days = profile.accountDays ?? 0;
    let reason = null;
    if (days < m.minAccountDays) reason = `compte de moins de ${m.minAccountDays} jour(s)`;
    else if (m.maxAccountDays != null && days > m.maxAccountDays) reason = `compte de plus de ${m.maxAccountDays} jour(s)`;
    else if (profile.depth < m.bands[0].fromDepth) reason = `profondeur < ${m.bands[0].fromDepth} m`;
    else {
      const def = TYPES[m.type];
      if (def.blockCategory && !_blockTypes().some(t => t.active !== false && t.category === def.blockCategory && (def.blockCategory !== 'gemme' || t.gemReward !== false) && profile.depth >= t.minDepth)) {
        reason = `aucun bloc « ${def.blockCategory} » à ${profile.depth} m`;
      }
    }
    if (reason) { excluded.push({ id: m.id, reason }); continue; }
    base.push({ m, w: m.weight * penalty(m.id) });
  }
  // Les plus difficiles d'abord : le Défi choisit en premier parmi les missions faisables à ce niveau
  const order = tiers.map((t, i) => ({ t, i })).sort((a, b) => TIERS[b.t].rank - TIERS[a.t].rank || a.i - b.i);
  const picked = new Array(tiers.length).fill(null);
  const used = new Set();
  const perCat = {};
  // Trois passes : avec les règles de diversité, puis (emplacements restés vides seulement) sans plafond par
  // catégorie. Une 3e mission « blocs » n'est admise que pour garder au moins MIN_GRADED missions (débutant à
  // 5 m : trop peu de types faisables). Sinon l'emplacement reste vide : 6 missions plutôt qu'un doublon déguisé.
  const minCount = Math.min(MIN_GRADED, tiers.length);
  for (const pass of ['strict', 'any_category', 'extra_block']) for (const { t, i } of order) {
    if (picked[i]) continue;
    if (pass === 'extra_block' && picked.filter(Boolean).length >= minCount) break;
    const blockLike = [...used].filter(id => BLOCK_LIKE.has(base.find(p => p.m.id === id)?.m.type)).length;
    const randomUsed = [...used].filter(id => RANDOM_TYPES.has(base.find(p => p.m.id === id)?.m.type)).length;
    let cand = base.filter(p => !used.has(p.m.id)
        // Tirages aléatoires (07/12) : jamais en Défi, au plus MAX_RANDOM par jour, quelle que soit la passe
        && (!RANDOM_TYPES.has(p.m.type) || (t !== 'challenge' && randomUsed < MAX_RANDOM))
        && (pass !== 'strict' || (perCat[p.m.category] ?? 0) < rotation.maxPerCategory)
        && (!BLOCK_LIKE.has(p.m.type) || blockLike < MAX_BLOCK_LIKE || pass === 'extra_block'))
      .map(p => ({ ...p, target: gradedTarget(p.m.type, t, profile, expBy[t], session) })).filter(p => p.target != null);
    if (!cand.length) continue;
    if (!cand.some(p => p.w > 0)) cand = cand.map(p => ({ ...p, w: p.m.weight * 0.01 }));
    const total = cand.reduce((s2, p) => s2 + p.w, 0);
    let r = rand() * total;
    let pick = cand[cand.length - 1];
    for (const p of cand) { r -= p.w; if (r <= 0) { pick = p; break; } }
    used.add(pick.m.id);
    perCat[pick.m.category] = (perCat[pick.m.category] ?? 0) + 1;
    picked[i] = { id: pick.m.id, type: pick.m.type, target: pick.target, tier: t, reward: gradedReward(pick.m, pick.target, t, expBy[t], rotation.graded.rewardShare) };
  }
  return { missions: picked.filter(Boolean), excluded, tiers };
}

function _addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function _profile(p) {
  const base = PROFILES.find(x => x.id === p?.id) ?? {};
  const depth = Number(p?.depth ?? base.depth);
  if (!_isInt(depth, 1, DEPTH_MAX)) throw new CatalogError(400, `Profil : profondeur entière de 1 à ${DEPTH_MAX}.`);
  const accountDays = Number(p?.accountDays ?? base.accountDays ?? 0);
  if (!_isInt(accountDays, 0, 3650)) throw new CatalogError(400, 'Profil : ancienneté entière de 0 à 3650 jours.');
  const blocksPerDay = Number(p?.blocksPerDay ?? base.blocksPerDay ?? 1000);
  if (!_isInt(blocksPerDay, 0, 20000)) throw new CatalogError(400, 'Profil : blocs par jour, entier de 0 à 20 000.');
  const upgrades = {};
  for (const [k, max] of Object.entries(UPGRADE_MAX)) {
    const v = Number(p?.upgrades?.[k] ?? base.upgrades?.[k] ?? (k === 'pickaxe' ? 1 : 0));
    if (!_isInt(v, 0, max)) throw new CatalogError(400, `Profil : niveau « ${k} » entier de 0 à ${max}.`);
    upgrades[k] = v;
  }
  return { id: String(p?.id ?? base.id ?? 'perso').slice(0, 20), label: _text(p?.label ?? base.label ?? 'Profil', 30), depth, accountDays, blocksPerDay, upgrades };
}

/**
 * Simulateur (aucune écriture) : pour chaque profil, `days` journées successives depuis `start`,
 * avec l'historique anti-répétition, la complétion estimée (activité du profil) et la répartition.
 * `source` : 'published' | 'draft' | 'proposal' (proposition de barème appliquée au brouillon, en mémoire).
 */
function simulate({ source = 'draft', profiles = PROFILES, days = 7, start = null, playerKey = 'joueur-test' } = {}) {
  if (!_isInt(Number(days), 1, 31)) throw new CatalogError(400, 'Simulation : 1 à 31 jours.');
  if (start != null && !DATE_RE.test(String(start))) throw new CatalogError(400, 'Simulation : date de départ AAAA-MM-JJ.');
  if (!Array.isArray(profiles) || !profiles.length || profiles.length > 6) throw new CatalogError(400, 'Simulation : 1 à 6 profils.');
  const cat = _sourceCatalog(source);
  const startDate = start ?? new Date().toISOString().slice(0, 10);
  const key = _text(playerKey, 40) || 'joueur-test';
  const types = _blockTypes();
  return {
    source, version: cat.version, rotation: cat.rotation, start: startDate, days: Number(days),
    profiles: profiles.map(p0 => {
      const profile = _profile(p0);
      const activity = expectedPerDay(profile, profile.blocksPerDay, types);
      const history = [];
      const freq = {};
      const cats = {};
      let distinctSets = new Set();
      let repeats = 0, completed = 0, assigned = 0, coins = 0, gems = 0;
      const bonusBand = setBonusFor(cat.setBonus, profile.depth);
      const bonus = { daysAllDone: 0, coins: 0, gems: 0 };
      // Bonus du jour (06/12) : journées où tout est réussi (estimation) et chance moyenne d'y arriver
      const boost = { daysAllDone: 0, chanceSum: 0 };
      const plan = [];
      for (let i = 0; i < Number(days); i++) {
        const date = _addDays(startDate, i);
        const { missions, excluded } = planDay(cat, { date, profile, playerKey: key, history });
        const prev = new Set(history[0] ?? []);
        const rows = missions.map(x => {
          const m = cat.missions.find(y => y.id === x.id);
          // Blocs à la main : avec l'Auto-Dig, seule une part des blocs de l'activité (MANUAL_SHARE_WITH_AUTODIG, 07/12)
          const expected = x.type === 'buy_upgrades' ? Math.min(_remainingUpgrades(profile), 3)
            : x.type === 'break_manual' && (profile.upgrades?.autodig ?? 0) > 0 ? _round(activity.blocks * MANUAL_SHARE_WITH_AUTODIG) : _expectedCount(x.type, activity);
          const done = expected != null && expected >= x.target;
          // Chance de réussite : loi de Poisson pour les compteurs aléatoires, sinon 0 ou 1
          const random = ['open_chests', 'find_gems', 'mine_ores'].includes(x.type);
          const chance = random && expected != null ? _round(_poissonAtLeast(expected, x.target)) : (done ? 1 : 0);
          freq[x.id] = (freq[x.id] ?? 0) + 1;
          cats[m.category] = (cats[m.category] ?? 0) + 1;
          if (prev.has(x.id)) repeats++;
          assigned++;
          if (done) { completed++; coins += x.reward.coins; gems += x.reward.gems; }
          return { ...x, name: m.names.fr, icon: m.icon, image: m.image, text: _fill(m.descs.fr, x.target), expected: expected == null ? null : _round(expected), done, chance, repeated: prev.has(x.id) };
        });
        distinctSets.add(missions.map(x => `${x.id}:${x.target}`).sort().join(','));
        // Bonus trois missions : toutes les missions du jour réussies (chiffré même s'il est désactivé)
        const allDone = rows.length > 0 && rows.every(x => x.done);
        if (allDone) { bonus.daysAllDone++; bonus.coins += bonusBand?.coins ?? 0; bonus.gems += bonusBand?.gems ?? 0; }
        const allChance = rows.length ? _round(rows.reduce((p, x) => p * x.chance, 1)) : 0;
        if (allDone) boost.daysAllDone++;
        boost.chanceSum += allChance;
        plan.push({ date, missions: rows, excluded, allDone, allChance, setBonus: allDone ? bonusBand : null });
        history.unshift(missions.map(x => x.id));
      }
      return {
        profile, activity, plan,
        stats: { assigned, completed, completionRate: assigned ? _round(completed / assigned) : 0, repeatsFromYesterday: repeats,
          distinctDays: distinctSets.size, frequency: freq, categories: cats, coinsIfCompleted: coins, gemsIfCompleted: gems,
          // Coût du bonus rapporté à l'activité du profil (pièces des blocs, gemmes trouvées) sur la période
          setBonus: { enabled: cat.setBonus?.enabled === true, band: bonusBand, ...bonus,
            coinsVsMining: activity.coins ? _round(bonus.coins / (activity.coins * Number(days))) : null,
            gemsVsMining: activity.gems ? _round(bonus.gems / (activity.gems * Number(days))) : null },
          // Bonus du jour : +X % des pièces des blocs pendant la durée du boost, si le joueur mine dans cette fenêtre.
          // Estimation haute : toute l'activité du lendemain tombe dans la fenêtre (24 h). Jamais de gemme ni de bloc classé.
          dayBoost: { ...(cat.dayBoost ?? ORIGIN_DAY_BOOST), daysAllDone: boost.daysAllDone, avgChanceAllDone: _round(boost.chanceSum / Number(days)),
            coinsPerDayIfActive: cat.dayBoost?.enabled ? Math.round(activity.coins * cat.dayBoost.coinsPct / 100) : 0,
            coinsVsMining: cat.dayBoost?.enabled ? _round(cat.dayBoost.coinsPct / 100 * boost.daysAllDone / Number(days)) : 0 } },
      };
    }),
  };
}

function _fill(desc, n) {
  return String(desc ?? '').replace(/\{t\}/g, String(n)).replace(/\{s\}/g, n > 1 ? 's' : '');
}

function _sourceCatalog(source) {
  const pub = getPublished();
  if (source === 'published') return { version: pub.version, missions: pub.missions, rotation: pub.rotation, setBonus: pub.setBonus, dayBoost: pub.dayBoost };
  const draft = getDraft();
  const base = draft ? { version: `brouillon (base v${draft.basedOn})`, missions: draft.missions, rotation: draft.rotation, setBonus: draft.setBonus, dayBoost: draft.dayBoost }
    : { version: pub.version, missions: pub.missions, rotation: pub.rotation, setBonus: pub.setBonus, dayBoost: pub.dayBoost };
  if (source === 'draft') return base;
  if (source === 'proposal') {
    const missions = JSON.parse(JSON.stringify(base.missions)).map(m => (PROPOSAL.missions[m.id] ? { ...m, ...JSON.parse(JSON.stringify(PROPOSAL.missions[m.id])) } : m));
    for (const nm of PROPOSAL.newMissions) if (!missions.some(m => m.id === nm.id)) missions.push(JSON.parse(JSON.stringify(nm)));
    return { version: `proposition sur ${base.version}`, missions, rotation: JSON.parse(JSON.stringify(PROPOSAL.rotation)),
      setBonus: JSON.parse(JSON.stringify(PROPOSAL.setBonus)), dayBoost: { ...PROPOSAL.dayBoost } };
  }
  throw new CatalogError(400, 'Simulation : source « published », « draft » ou « proposal ».');
}

/**
 * Aperçu d'UNE mission (saisie de la fiche, non enregistrée) à 20, 100, 250 et 500 m : éligibilité,
 * objectifs possibles, récompenses, raison d'exclusion — avec la rotation du brouillon (ou celle
 * fournie) et les profils de référence.
 */
function previewMission(input, { rotation = null } = {}) {
  const m = normalizeMission(input);
  const rot = rotation ? normalizeRotation(rotation) : (getDraft()?.rotation ?? getPublished().rotation);
  const adaptive = rot.mode === 'adaptive' ? rot : { ...PROPOSAL.rotation, mode: 'adaptive' };
  return {
    rotationUsed: adaptive, rotationIsProposal: rot.mode !== 'adaptive',
    rows: PROFILES.map(p0 => {
      const profile = _profile(p0);
      const e = eligibility(m, profile, adaptive);
      const targets = e.ok ? e.targets : [];
      // Rotation graduée (06/12) : objectif et récompense à chaque palier pour ce profil (null = pas à ce palier)
      const tiers = adaptive.graded ? Object.keys(TIERS).map(t => {
        const ref = gradedBand(adaptive, profile.depth)?.dayBlocks ?? adaptive.dayBlocks;
        const exp = expectedPerDay(profile, Math.max(1, Math.round(ref * TIERS[t].share)));
        const reachable = e.band && !(e.reason && /profondeur|aucun bloc|compte|archivée/.test(e.reason));
        const target = reachable ? gradedTarget(m.type, t, profile, exp, expectedPerDay(profile, ref)) : null;
        return { tier: t, label: TIERS[t].label, target, reward: target == null ? null : gradedReward(m, target, t, exp, adaptive.graded.rewardShare) };
      }) : null;
      return { profile: { id: profile.id, label: profile.label, depth: profile.depth, accountDays: profile.accountDays }, ok: e.ok, reason: e.reason ?? null,
        bandFrom: e.band?.fromDepth ?? null, cap: e.cap ?? null, targets, tiers,
        rewards: targets.map(t => ({ target: t, ...rewardFor(m, t), text: _fill(m.descs.fr, t) })) };
    }),
  };
}

/** Vue admin : version en vigueur, brouillon validé et ses écarts, versions, types, profils. */
function buildAdminView() {
  const published = getPublished();
  const draft = getDraft();
  const validation = draft ? validateCatalog(draft.missions, draft.rotation, { setBonus: draft.setBonus, dayBoost: draft.dayBoost, weekly: draft.weekly }) : null;
  const changes = draft ? diff(published, validation) : [];
  const pending = draft && (changes.length || draft.basedOn !== published.version || draft.missions.length !== published.missions.length);
  return {
    live: isLive(),
    published,
    draft: pending ? { ...draft, errors: validation.errors, warnings: validation.warnings, changes } : null,
    publishedIds: [...publishedIds()],
    versions: listVersions(),
    types: TYPES, unavailable: UNAVAILABLE, categories: CATEGORIES, rotationFields: ROTATION_FIELDS, setBonusLimits: SET_BONUS_LIMITS,
    tiers: TIERS, gradedLimits: GRADED_LIMITS, dayBoostLimits: DAY_BOOST_LIMITS,
    proposal: PROPOSAL, profiles: PROFILES, upgradeMax: UPGRADE_MAX,
    week: { types: weeklyCatalog.TYPES, rewardKinds: weeklyCatalog.REWARD_KINDS, items: weeklyCatalog.allowedItems(), limits: weeklyCatalog.LIMITS, caps: weeklyCatalog.WEEK_CAPS, proposal: weeklyCatalog.PROPOSAL },
    langs: LANGS,
    limits: { maxMissions: MAX_MISSIONS, maxBands: MAX_BANDS, maxTargets: MAX_TARGETS },
  };
}

module.exports = {
  CatalogError, TYPES, UNAVAILABLE, CATEGORIES, ROTATION_FIELDS, ORIGIN_ROTATION, ORIGIN_SET_BONUS, SET_BONUS_LIMITS, PROPOSAL, PROFILES, LANGS,
  TIERS, GRADED_LIMITS, DAY_BOOST_LIMITS, ORIGIN_DAY_BOOST, normalizeGraded, normalizeDayBoost, gradedBand, tiersFor, maxPerDay, gradedTarget, setDraftDayBoost, setDraftWeekly, publishWeekly, rng, poissonAtLeast: _poissonAtLeast, MANUAL_SHARE_WITH_AUTODIG,
  init, clientMissions, originMissions, getPublished, getVersion, getDraft, listVersions, publishedIds, isLive,
  normalizeMission, normalizeRotation, normalizeSetBonus, setBonusFor, validateCatalog, diff,
  upsertDraftMission, setDraftRotation, setDraftSetBonus, loadProposalIntoDraft, revertDraftMission, removeDraftMission, discardDraft,
  publishDraft, rollbackTo, listAudit, buildAdminView,
  rewardFor, expectedPerDay, eligibility, planDay, simulate, previewMission,
};
