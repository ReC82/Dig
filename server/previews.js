'use strict';
/**
 * previews.js — Avant-premières privées par compte et bac à sable isolé (#131, GO du propriétaire du 09/12/2026).
 *
 * Un cadre commun pour montrer une fonctionnalité pas encore publique à quelques comptes précis, sur la même
 * instance et la même base que la production (ni deuxième serveur, ni copie de la base).
 *
 * Modes par fonctionnalité (déclarée dans FEATURES, jamais créée depuis le panel) :
 *   - `off`     : personne. Les routes répondent 404, comme pour une fonctionnalité inconnue (aucune énumération).
 *   - `private` : seulement les comptes de la liste « privée » (le compte du propriétaire, résolu par son ID stable).
 *   - `pilot`   : liste privée + liste « pilotes ».
 *   - `test`    : TEST GRATUIT (#139, décision du propriétaire du 26/12/2026) — tous les comptes inscrits, bac à sable par compte
 *                 (`sandbox: true`), aucun débit ni gain réel. Refusé tant que la fonctionnalité ne déclare pas `testReady` (isolation
 *                 vérifiée par ses tests). Une note suffit, pas de « GO ».
 *   - `public`  : BÊTA RÉELLE — tous les comptes inscrits. Exige « GO » + une note (décision écrite du propriétaire).
 * Les modes privé et pilote ne servent plus qu'à la mise au point technique : aucun gameplay jouable n'y reste réservé au propriétaire.
 * Les listes contiennent des ID de compte (users.id). Le panel accepte des pseudos ou des ID ; le serveur les
 * résout et ne stocke que l'ID : renommer un compte ne change pas l'accès.
 *
 * Bac à sable (modes private, pilot et test) : stocks, journal et état expérimentaux, rangés par (fonctionnalité,
 * compte) dans des tables dédiées `preview_sandbox_*`. Le compte 0 désigne l'état PARTAGÉ de la fonctionnalité
 * (ex. progression commune d'un monument en avant-première). Rien ici ne lit ni n'écrit la sauvegarde du joueur,
 * le classement, la monnaie ou un autre joueur : c'est la règle d'isolation, vérifiée par les tests.
 * Réinitialiser = supprimer UNIQUEMENT les lignes `preview_sandbox_*` d'un couple (fonctionnalité, compte),
 * après confirmation (on retape la clé de la fonctionnalité) ; chaque action est journalisée dans
 * `preview_audit` (ajout seul, triggers), avec les compteurs d'avant.
 *
 * Espace disque borné : MAX_ITEMS articles, MAX_EVENTS lignes de journal (les plus anciennes sont élaguées,
 * données de test uniquement) et MAX_STATE_BYTES d'état par (fonctionnalité, compte).
 *
 * Les duels PvP (#126) gardent leur propre drapeau et leur garde « GO » : ils sont seulement AFFICHÉS ici en
 * lecture, rien n'est modifiable depuis cette rubrique.
 */

const db = require('./db');
const viewCache = require('./viewCache');

const conn = () => db.getDb();

const MODES = ['off', 'private', 'pilot', 'test', 'public'];
const SANDBOX_MODES = new Set(['private', 'pilot', 'test']);
const MAX_LIST = 20;
const MAX_ADMIN_SANDBOXES = 50;   // mode test : un bac à sable par joueur, le panel n'en détaille que les derniers actifs
const MAX_ITEMS = 300;
const MAX_EVENTS = 2000;
const MAX_STATE_BYTES = 64 * 1024;
const MAX_QTY = 1_000_000_000;
const SHARED = 0;   // compte « 0 » : état partagé de la fonctionnalité (bac à sable)
const KEY_RE = /^[a-z][a-z0-9_]{1,40}$/;
const ITEM_RE = /^[a-z0-9][a-z0-9_.:-]{0,47}$/;

/**
 * Fonctionnalités en avant-première. `items: 'block'` : les articles du stock sont des identifiants du
 * catalogue de blocs publié (refus des autres). Les textes joueur (FR/EN/NL/ES) vivent côté client.
 * `beta: true` (#139) : une fois publique, l'écran porte la pastille BÊTA (règles encore susceptibles d'évoluer, progression réelle).
 * `testReady: '<preuve>'` (#139) : l'isolation du mode TEST est faite et testée pour TOUT compte (aucun débit, gain, statistique ni
 * immobilisation réels, aucun outil admin nécessaire). Sans elle, le mode `test` est refusé : la fonctionnalité reste « en développement ».
 */
const FEATURES = {
  // #132 : inventaire et monuments séparés (commentaire du propriétaire du 16/12/2026) pour pouvoir les ouvrir,
  // fermer ou garder en avant-première indépendamment. `ownEntry` : une fois publique, la fonctionnalité a sa
  // propre entrée dans le jeu (Collection → 🎒 Inventaire) et ne s'affiche plus dans la fiche « 🧪 Aperçu ».
  inventory: {
    label: 'Inventaire permanent des matériaux',
    ticket: 132,
    items: 'block',
    ownEntry: true,
    description: 'Chaque bloc détruit validé par le serveur ajoute 1 matériau (sans rétro-crédit). Privé/pilote : stock de TEST (bac à sable) ; public : inventaire réel.',
  },
  monuments: {
    label: 'Monuments communautaires (dons volontaires)',
    ticket: 132,
    items: 'block',
    ownEntry: true,
    description: 'Dons volontaires de matériaux aux monuments (rubrique 🎅 Monuments). Exige aussi l\'accès à l\'inventaire. Dons RÉELS seulement si inventaire ET monuments sont publics ; sinon dons de TEST.',
  },
  // #134 : revente volontaire des matériaux contre des pièces, désactivable indépendamment (GO du propriétaire du
  // 16/12/2026). Exige aussi l'accès à l'inventaire. Ventes RÉELLES (pièces créditées) seulement si inventaire ET
  // vente sont publics ; sinon ventes de TEST (stock de test débité, aucune pièce).
  material_sale: {
    label: 'Revente des matériaux contre des pièces',
    ticket: 134,
    items: 'block',
    ownEntry: true,
    description: 'Le joueur vend volontairement des matériaux de son inventaire au jeu (barème 🛒 Matériaux, runes & bombes → 🧱 Matériaux). Exige aussi l\'inventaire. Pièces RÉELLES seulement si inventaire ET vente sont publics ; sinon ventes de TEST sans pièce.',
  },
  // #134 (GO du propriétaire du 17/12/2026) : boutique communautaire des matériaux. Stock commun alimenté UNIQUEMENT
  // par les ventes au jeu ; achat en pièces → inventaire personnel. Exige aussi l'inventaire. Achats RÉELS seulement si
  // inventaire ET boutique sont publics ; sinon achats de TEST (stock commun de test, aucune pièce débitée).
  material_shop: {
    label: 'Boutique communautaire des matériaux (achat en pièces)',
    ticket: 134,
    items: 'block',
    ownEntry: true,
    description: 'Le joueur achète en pièces des matériaux au stock commun, alimenté seulement par les ventes des joueurs (Boutique → 🧱 Matériaux). Prix 🛒 Matériaux, runes & bombes → 🧱 Matériaux. Exige aussi l\'inventaire. Achats RÉELS seulement si inventaire ET boutique sont publics ; sinon achats de TEST.',
  },
  // #93 : échanges de souvenirs mensuels entre joueurs (GO du propriétaire du 17/12/2026). Recette privée à deux comptes
  // AVANT l'ouverture publique (réglage séparé « trades_enabled », admin ✨ Micro-bonus → 🔄 Échanges). Exception à la
  // règle du bac à sable : en private/pilot, les échanges sont RÉELS (moteur #93, vrais doubles), mais seulement entre
  // comptes listés des deux côtés ; chaque échange conclu peut être annulé par l'admin (retour arrière).
  souvenir_trades: {
    label: 'Échanges de souvenirs entre joueurs',
    ticket: 93,
    items: 'none',
    ownEntry: true,
    description: 'Onglet Collection → 🔄 Échanges : doubles des souvenirs mensuels, 1 contre 1. Privé/pilote : échanges RÉELS entre comptes listés seulement (pas de bac à sable) ; public = interrupteur « Échanges ouverts à tous » de la carte 🔄 Échanges (Micro-bonus).',
  },
  // #136 : « Mon village » (GO du propriétaire du 17/12/2026). Exige aussi l'inventaire (matériaux des recettes). Réel
  // seulement si inventaire ET village sont publics ; sinon village de TEST (stock de test, aucune monnaie débitée).
  village: {
    label: 'Mon village — terrain personnel, parcelles et bâtiments',
    ticket: 136,
    items: 'block',
    ownEntry: true,
    description: 'Onglet 🏡 Village : achat du terrain, maison principale obligatoire, extensions et bâtiments (barème 🏡 Village du panel). Exige l\'inventaire. Réel seulement si inventaire ET village sont publics ; sinon village de TEST (stock de test, aucune pièce, gemme ni fragment débité).',
  },
  // #135 : œufs fossilisés, incubateur et éclosion (GO du propriétaire du 17/12/2026, premier incrément). Privé/pilote = bac à
  // sable : œufs SYNTHÉTIQUES donnés par l'admin, incubateur de test, charbon du stock de TEST, horloge accélérée ; aucun quota
  // réel consommé. Public = réel (incubateur du village, charbon de l'inventaire) ; le DROP réel a son propre verrou « GO ».
  creatures: {
    label: 'Œufs fossilisés, incubation et créatures',
    ticket: 135,
    beta: true,
    items: 'block',
    ownEntry: true,
    description: 'Collection → 🎒 Inventaire → 🥚 Objets spéciaux et Collection → 🦎 Diglings. Privé/pilote : œufs de TEST (rubrique 🥚 Créatures du panel), incubateur de test, charbon de test (injecter « charbon »). Public : incubateur à construire dans Mon village, charbon de l\'inventaire réel. Drop réel : interrupteur séparé (GO).',
  },
  // #144 : runes de transmutation (GO du propriétaire du 17/12/2026). Exige aussi l'inventaire. Réel seulement si inventaire ET
  // runes sont publics ; sinon runes de TEST (aucune pièce, matériaux transformés versés dans un stock de TEST).
  runes: {
    label: 'Runes de transmutation (consommables de minage)',
    ticket: 144,
    items: 'block',
    ownEntry: true,
    description: 'Boutique → 🔮 Runes : rune achetée en pièces, activée volontairement, transforme les 10 prochains blocs en matériau choisi, gemmes et légendaires compris (jamais coffres, blocs festifs ni bloc entamé ; PV, pièces et profondeur inchangés). Barème 🛒 Matériaux, runes & bombes → 🔮 Runes. Exige l\'inventaire. Réel seulement si inventaire ET runes sont publics ; sinon TEST sans pièce.',
  },
  // #146 : bombes spécialisées (GO du propriétaire du 17/12/2026). Indépendant de l'inventaire. Réel seulement en public ;
  // privé/pilote = bombes de TEST (achat sans pièce, utilisation simulée : le bloc n'est pas détruit).
  bombs: {
    label: 'Bombes spécialisées (consommables de minage)',
    ticket: 146,
    items: 'none',
    ownEntry: true,
    description: 'Boutique → 💣 Bombes : bombe achetée en pièces, utilisée sur le bloc affiché par un appui maintenu de 2 s : détruit d\'un coup un bloc compatible (matériau crédité une fois, +1 m, aucune pièce, jamais compté manuel). Barème et compatibilités 🛒 Matériaux, runes & bombes → 💣 Bombes. Privé/pilote : TEST sans pièce, bloc non détruit.',
  },
  // #137 (GO du propriétaire du 17/12/2026) : fiches des objets de collection au format « carte à collectionner Dig ».
  // Affichage seul (aucun drop, bonus ni possession modifié). Off = ancienne fiche ; public = tous les inscrits.
  collection_cards: {
    label: 'Fiches de collection au format cartes',
    ticket: 137,
    items: 'none',
    ownEntry: true,
    description: 'Collection : toucher un objet (semaine, souvenir du mois, archives) ouvre une carte à collectionner (cadre de rareté, n°, histoire, effets exacts, exemplaires). Affichage seul. Off = ancienne fiche ; invités : ancienne fiche.',
  },
  // #166 : Rage naturelle (`rage`, publique depuis le GO du propriétaire du 26/12/2026) et potions (`rage_potions`, essai gratuit pour
  // tous le même jour, #139 ; RÉELLES et publiques depuis #228, GO du 28/12/2026) séparées. Exception à la règle du bac à sable (comme souvenir_trades) : en private/pilot, RÉEL pour les comptes listés seulement.
  rage: {
    label: 'Mode Rage naturelle',
    ticket: 166,
    items: 'none',
    ownEntry: true,
    description: 'Écran Dig : jauge de Rage (frappes manuelles à pleine charge), « Activer la rage » (30 s), maintien de 3 s sur le bloc = bloc détruit (coffres compris, récompenses normales, 1 bloc classé). Réglages 🔥 Rage & potions du panel. OFF : ferme aussi les potions. Privé/pilote : RÉEL pour les comptes listés seulement.',
  },
  rage_potions: {
    label: 'Potions de Rage I/II/III',
    ticket: 166,
    items: 'none',
    ownEntry: true,
    description: 'Potions Rage I/II/III fabriquées à l\'Atelier d\'alchimie (#228, recettes 🏡 Mon village → ⚗️ Alchimie) et données aux paliers de 100/250/500 m (rétroactifs, une fois) : même Rage sans vider la jauge, blocs classés, jamais d\'œuf fossile. Exige aussi le mode Rage. TEST : mine d\'essai gratuite pour tous (potions, blocs et durée de test ; aucun débit ni gain), potions réelles fermées et conservées. OFF : potions masquées et inutilisables, stocks conservés. Privé/pilote : RÉEL pour les comptes listés seulement.',
    testReady: 'test/rage-potions-test-166.test.js : base entière comparée avant / après un essai complet, compte standard et lody',
  },
  // #242 : Potion de Force (GO du 29/12/2026), RÉELLE ; suit aussi les drapeaux des potions de Rage (même atelier, même panneau).
  force_potion: {
    label: 'Potion de Force',
    ticket: 242,
    items: 'none',
    ownEntry: true,
    description: 'Potion préparée à l\'Atelier d\'alchimie : dégâts fixes en plus à chaque coup manuel à pleine charge pendant 30 s. Ni Auto-Dig, ni bombe, ni pioche émoussée, jamais pendant une Rage. Réglages : 🏡 Mon village → ⚗️ Alchimie. Exige aussi la Rage et ses potions. OFF : ni préparation ni utilisation, potions et lot en cours conservés.',
  },
  // #242/#219 : préparer, boire et comparer, isolé. `publicLocked` : le réel est `force_potion`.
  force_trial: {
    label: 'Potion de Force (essai rapide)',
    ticket: 242,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#242) : TEST gratuit seulement. La vraie potion a son propre drapeau, force_potion.',
    description: 'Paramètres → Bêta → Essais rapides : préparer une Potion de Force, puis casser le même bloc avant, pendant et après ses 30 s. Recette et bonus du vrai jeu, préparation ÷ 720. TEST : aucun débit, potion, bloc ni gain réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/force-potion-242.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #275 : Potion de Dextérité (GO du 30/12/2026), RÉELLE ; suit aussi les drapeaux des potions de Rage.
  dexterity_potion: {
    label: 'Potion de Dextérité',
    ticket: 275,
    items: 'none',
    ownEntry: true,
    description: 'Potion préparée à l\'Atelier d\'alchimie : pendant 30 s, les coups manuels n\'usent plus la réserve de pioche. Dégâts normaux, aucune recharge, jamais avec une Rage ou une autre potion, refusée réserve vide. Réglages : 🏡 Mon village → ⚗️ Alchimie. Exige aussi la Rage et ses potions. OFF : ni préparation ni utilisation, potions et lot en cours conservés.',
  },
  // #275/#219 : préparer, boire et comparer la réserve, isolé. `publicLocked` : le réel est `dexterity_potion`.
  dexterity_trial: {
    label: 'Potion de Dextérité (essai rapide)',
    ticket: 275,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#275) : TEST gratuit seulement. La vraie potion a son propre drapeau, dexterity_potion.',
    description: 'Paramètres → Bêta → Essais rapides : préparer une Potion de Dextérité, puis comparer la réserve de pioche avant, pendant et après ses 30 s. Recette et durée du vrai jeu, préparation ÷ 720. TEST : aucun débit, potion, bloc ni gain réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/dexterity-potion-275.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #263 (GO « prototype » du propriétaire du 29/12/2026) : comme `rage` à ses débuts, private/pilot = RÉEL pour les seuls comptes listés.
  mining_magic: {
    label: 'Magie du mineur (prototype réel)',
    ticket: 263,
    items: 'none',
    ownEntry: true,
    description: 'Atelier des arcanes, mana et sort Brèche tellurique. ⚠ En privé ou pilote, l\'effet est RÉEL pour les comptes listés (mana, pièces et matériaux dépensés, dégâts au bloc) ; blocs magiques jamais classés, sans œuf. Réglages : 🏡 Mon village → ✨ Magie. OFF : sort et atelier fermés, mana et lot conservés. Ouverture à tous seulement après la recette du propriétaire.',
  },
  magic_trial: {
    label: 'Magie du mineur (essai rapide)',
    ticket: 263,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#263) : TEST gratuit seulement. La vraie magie a son propre drapeau, mining_magic.',
    description: 'Paramètres → Bêta → Essais rapides : apprendre le sort, fabriquer du mana et tracer le Z deux fois sur un bloc prêté. Recette, dégâts et symbole du vrai jeu, attentes ÷ 720. TEST : aucun débit, bloc ni gain réels.',
    testReady: 'test/magic-263.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #169 : Atelier d'alchimie (GO du propriétaire du 25/12/2026). Comme `rage` : en private/pilot, RÉEL pour les comptes listés.
  // OFF = arrêt d'urgence : ni fabrication ni utilisation, bâtiments et stocks de catalyseurs conservés.
  alchemy: {
    label: 'Atelier d\'alchimie et catalyseurs d\'éclosion',
    ticket: 169,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village : bâtiment Atelier d\'alchimie, fabrication de catalyseurs (−10 / −30 / −60 min d\'incubation) et utilisation sur un œuf au chaud et soigné. Exige aussi le village. Recettes 🏡 Mon village → ⚗️ Alchimie. OFF : fabrication et utilisation suspendues, stocks conservés. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #171/#172 : cultures et puits du village, ouverts à tous avec les butins naturels d'expédition (#170) par le GO conjoint du 26/12/2026.
  crops: {
    label: 'Cultures et puits du village (graines, eau, récolte)',
    ticket: 171,
    beta: true,
    items: 'list',
    itemIds: () => require('./crops').ITEM_IDS,
    ownEntry: true,
    description: 'Mon village : construire un puits (#172) et y puiser l\'eau, planter une graine sur une parcelle sans bâtiment, arroser, récolter. Ouvert à tous le 26/12/2026 avec les butins naturels d\'expédition (#170), seule source de graines : tout est réel (inventaire, coût du puits). Privé/pilote : puits non débité, stock de TEST ci-dessous. Réglages 🏡 Mon village → 🌱 Cultures. OFF : cultures, seaux et stocks conservés, parcelles constructibles ; couper aussi les butins naturels (🥚 Diglings → Exploration) si l\'arrêt dure.',
  },
  // #181 : fonte de la Forge (demande du propriétaire du 25/12/2026). Privé/pilote = minerais et lingots de TEST ; public = inventaire réel.
  smelting: {
    label: 'Fonte de la Forge (lingots de fer)',
    ticket: 181,
    beta: true,
    items: 'list',
    itemIds: () => require('./smelting').itemIds(),
    ownEntry: true,
    description: 'Mon village → Forge → 🔥 Fonte : minerai de fer + charbon → lingots de fer, un lot à la fois. Ouverte à tous le 26/12/2026 avec les clés de coffre (GO conjoint #181/#182) : inventaire réel. Privé/pilote : stock de TEST ci-dessous. Les clés demandent des lingots : couper aussi « chest_keys » si l\'arrêt dure. Réglages 🏡 Mon village → Niveaux & forge. OFF : fonte fermée, lots et stocks conservés.',
  },
  // #182 : Atelier d'artisanat et clés de coffre (demande du propriétaire du 25/12/2026). Privé/pilote = stocks de TEST, ouverture simulée.
  chest_keys: {
    label: 'Atelier d\'artisanat et clés des coffres de la mine',
    ticket: 182,
    beta: true,
    items: 'list',
    itemIds: () => require('./chestKeys').itemIds(),
    ownEntry: true,
    description: 'Mon village → Atelier d\'artisanat : lingots + matériaux → une clé par coffre de la mine, bois → planches (extensions du village, #199), un lot à la fois ; le niveau de l\'atelier ouvre les clés ; écran Dig : bouton clé quand le bloc est un coffre. Ouvert à tous le 26/12/2026 avec la fonte (GO conjoint #181/#182) : tout est réel. Privé/pilote : bâtiment et niveaux non débités, stock de TEST ci-dessous (lingots : bac à sable « smelting »), ouverture SIMULÉE. OFF : fermé, clés, lots et ateliers conservés. Réglages 🏡 Mon village → Niveaux & forge.',
  },
  // #213 : Maroquinerie et sacoches (GO du propriétaire du 27/12/2026). Comme `alchemy` : en privé/pilote, RÉEL pour les comptes listés.
  leather: {
    label: 'Maroquinerie et sacoches des Diglings',
    ticket: 213,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Maroquinerie : bois + roseaux → sacoche de récolte, à mettre sur la fiche d\'un Digling (bois garanti en plus à chaque expédition ordinaire, figé au départ ; jamais dans le monde de Niviko). Réglages 🏡 Mon village → Niveaux & forge. OFF : construction, fabrication, port et bonus des NOUVEAUX départs suspendus ; sacoches, pièces en cours et sorties déjà parties conservées, retrait possible. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #214 : niveaux, XP et camp d'entraînement (GO du propriétaire du 27/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  training: {
    label: 'Niveaux des Diglings et camp d\'entraînement',
    ticket: 214,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'XP à la récupération d\'une expédition ordinaire et au camp d\'entraînement du village (pièces + durée) → niveaux → bois en plus à chaque expédition, figé au départ ; Niviko compris depuis #229, jamais un essai gratuit. Réglages 🏡 Mon village → Niveaux & forge. OFF : construction, séances, XP et bonus des NOUVEAUX départs suspendus, aucun Digling retenu ; niveaux, XP, séances et sorties déjà parties conservés. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #183 : Sanctuaire de lithomancie (demande du propriétaire du 25/12/2026). Privé/pilote = stock de TEST, bâtiment et niveaux non débités.
  lithomancy: {
    label: 'Sanctuaire de lithomancie (pierres d\'affinité)',
    ticket: 183,
    beta: true,
    items: 'list',
    itemIds: () => require('./lithomancy').itemIds(),
    ownEntry: true,
    description: 'Mon village → Sanctuaire de lithomancie : quelques unités d\'un matériau + un catalyseur → une pierre d\'affinité, une incantation à la fois ; le niveau du bâtiment ouvre les raretés. Ouvert à tous le 26/12/2026 avec la Forge v3 et ses paliers (GO conjoint #180/#183) : tout est réel. La Forge demande ces pierres : avant un OFF durable, appliquer le barème v1 à la Forge et couper ses paliers. Privé/pilote : bâtiment et niveaux non débités, stock de TEST ci-dessous. Réglages 🏡 Mon village → Niveaux & forge.',
  },
  // #184 : grottes sauvages PvE. BÊTA réelle pour tous (GO du propriétaire du 27/12/2026), après l'essai gratuit du 26/12 (toujours disponible en mode test).
  wild_caves: {
    label: 'Grottes sauvages (combats PvE des Diglings)',
    ticket: 184,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Collection → Diglings : cinq combats au tour par tour, une attente réglable entre deux étapes, puis un œuf exclusif par compte et par grotte ; le recueillir ouvre le niveau suivant. PUBLIC : vrais Diglings, vraie stamina, vrai œuf. TEST, privé et pilote : copie des Diglings du joueur (ou Digling prêté), énergie, parcours et œuf d\'essai, aucun débit ni gain réel. Réinitialiser le bac à sable : parcours et énergie d\'essai effacés. Réglages 🥚 Diglings → 🕳️ Grottes.',
    testReady: 'test/wild-caves-184.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #232 : sceaux de maîtrise, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  seals: {
    label: 'Sceaux de maîtrise (compétences de combat apprises)',
    ticket: 232,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Sceaux trouvés en minant à la main, appris définitivement par un Digling, puis une capacité active au choix avant chaque combat de grotte ; doubles revendables contre des pièces. OFF : plus de trouvaille, d\'apprentissage ni de revente, combats suivants avec le talent natal ; stock, savoir et choix conservés. Barème : 🥚 Diglings → 🕳️ Grottes. Privé/pilote : RÉEL pour les comptes listés.',
  },
  seals_trial: {
    label: 'Sceaux de maîtrise (essai rapide)',
    ticket: 232,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#232) : TEST gratuit seulement. Les vrais sceaux ont leur propre drapeau, seals.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté trouve un sceau, l\'apprend, puis combat avec son talent natal et avec la compétence apprise. Vrai moteur de combat. TEST : aucun débit, gain, créature ni énergie réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/seals-232.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #159 : première Épreuve, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  filons: {
    label: 'Résonance des filons (épreuve de logique)',
    ticket: 159,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Dig → Épreuves : six niveaux permanents et un filon du jour, sans chronomètre ; une partie gratuite par jour, puis en gemmes (#260). Une récompense par niveau et par jour, en ressources ordinaires, versée dans l\'inventaire réel. OFF : l\'épreuve disparaît des Épreuves (et leur bouton, si c\'est la seule) ; réussites et grilles commencées conservées. Barème : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #251 : Les Galeries oubliées, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  galleries: {
    label: 'Les Galeries oubliées (parcours logique)',
    ticket: 251,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Dig → Épreuves : six niveaux permanents et une galerie du jour, sans chronomètre ; une partie gratuite par jour, puis en gemmes (#260) : un chemin à tracer de l\'entrée à la sortie, balises dans l\'ordre, nombre de pas exact. Une récompense par niveau et par jour, en ressources ordinaires, versée dans l\'inventaire réel. OFF : épreuve et salle enfouie « Galerie des balises » absentes ; réussites et chemins commencés conservés. Barème : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  galleries_trial: {
    label: 'Les Galeries oubliées (essai rapide)',
    ticket: 251,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#251) : TEST gratuit seulement. Le vrai jeu a son propre drapeau, galleries.',
    description: 'Paramètres → Bêta → Essais rapides : les deux premières grilles, mêmes règles que le vrai jeu, récompense simulée. TEST : aucun gain, brouillon ni réussite réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/galleries-251.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #245 : Épreuve des profondeurs, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  survival: {
    label: 'Épreuve des profondeurs (Survie par vagues)',
    ticket: 245,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Collection → Diglings, et Dig → Épreuves : un vrai Digling affronte des vagues sans attente, PV conservés, jusqu\'à la défaite ou l\'arrêt. Énergie débitée une fois au départ ; seuils payés une fois par jour (XP, ressources), sceaux des premières victoires une fois par compte. OFF : mode absent, Digling libéré, épreuve en cours, records et gains conservés. Barème : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  survival_trial: {
    label: 'Épreuve des profondeurs (essai rapide)',
    ticket: 245,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#245) : TEST gratuit seulement. Le vrai mode a son propre drapeau, survival.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté affronte des vagues courtes qui durcissent vite, avec un choix, un record et une récompense simulée. Mêmes règles que le vrai mode. TEST : aucun débit, gain, XP, créature ni énergie réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/survival-245.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #246 : Tour des mineurs, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  // #250 : Palmarès par activité, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Honorifique : aucune récompense.
  palmares: {
    label: 'Palmarès par activité',
    ticket: 250,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Trophée du haut → Palmarès : records par activité (matériaux, profondeur, Diglings, épreuves, récoltes, collections), à côté du classement officiel. Aucune récompense, aucun effet sur la saison, les ligues ou les points. OFF : vue absente ; le comptage des matériaux continue. Mesures : 🏆 Classement → Palmarès par activité.',
  },
  tower: {
    label: 'Tour des mineurs (défis de frappes en solo)',
    ticket: 246,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Dig → Épreuves : six étages (un nombre de frappes dans un temps donné) et un défi du jour, sans adversaire ; une partie gratuite par jour, puis en gemmes (#260). Une récompense par étage et par jour, en ressources ordinaires, versée dans l\'inventaire réel. OFF : mode absent des Épreuves ; réussites et records conservés. Barème : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  tower_trial: {
    label: 'Tour des mineurs (essai rapide)',
    ticket: 246,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#246) : TEST gratuit seulement. Le vrai mode a son propre drapeau, tower.',
    description: 'Paramètres → Bêta → Essais rapides : deux étages de 10 s, jugés par les mêmes règles que le vrai mode, avec record et récompense simulée. TEST : aucun débit, gain ni record réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/tower-246.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  plays_trial: {
    label: 'Parties du jour des Épreuves (essai rapide)',
    ticket: 260,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#260) : TEST gratuit seulement. La vraie règle se règle dans 🧩 Épreuves → Parties du jour.',
    description: 'Paramètres → Bêta → Essais rapides : une journée de parties avec des gemmes d\'essai : la première gratuite, les suivantes aux vrais prix, un solde trop court, puis minuit. TEST : aucune gemme, partie ni récompense réelles. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/challenge-plays-260.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #249 : salles enfouies, BÊTA réelle pour tous (GO du propriétaire du 29/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  buried_rooms: {
    label: 'Salles enfouies (portes trouvées en minant)',
    ticket: 249,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Dig : un bloc ordinaire cassé à la main révèle parfois une porte, dégagée en quelques coups sans coût ni gain, qui ouvre une épreuve déjà en ligne. Mêmes règles, progression et récompenses que par la page Épreuves. OFF : plus de porte ni de liste des salles ; portes et salles conservées, Épreuves toujours accessibles. Cadence : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  grimoire: {
    label: 'Grimoire des voiles (page déchirée, incantation, œuf Esprit)',
    ticket: 292,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Collection → Grimoire : cinq morceaux d\'une page à trouver en minant à la main, dans les Épreuves, au retour d\'une Récolte ou d\'une Découverte et en récoltant une culture, avec garantie et voie de secours par le minage ; puis une incantation gratuite qui fait apparaître un œuf Esprit, un seul par compte. OFF : plus de morceau, d\'incantation ni d\'onglet ; morceaux, compteurs et œufs conservés. Barème : 🧩 Épreuves. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #293 : incantation récitée au micro. Simple geste de plus : aucune donnée, ressource ni chance ; les signes tracés restent toujours possibles.
  grimoire_voice: {
    label: 'Grimoire : incantation récitée à voix haute (micro)',
    ticket: 293,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Collection → Grimoire, page assemblée : bouton « Réciter à voix haute » en plus des signes à tracer, dans la vraie quête et dans l\'essai rapide. La reconnaissance est celle du navigateur : sur l\'appareil quand c\'est possible, sinon par le service du navigateur après accord du joueur. DIG! ne reçoit ni son ni texte. OFF : seulement les signes, même œuf, rien de perdu.',
  },
  grimoire_trial: {
    label: 'Grimoire des voiles (essai rapide)',
    ticket: 292,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#292) : TEST gratuit seulement. La vraie quête a son propre drapeau, grimoire.',
    description: 'Paramètres → Bêta → Essais rapides : cinq morceaux prêtés, la page à assembler, l\'incantation. TEST : aucun morceau, œuf ni compteur réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/grimoire-292.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  buried_rooms_trial: {
    label: 'Salles enfouies (essai rapide)',
    ticket: 249,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#249) : TEST gratuit seulement. Les vraies salles ont leur propre drapeau, buried_rooms.',
    description: 'Paramètres → Bêta → Essais rapides : trois blocs, une porte, six coups, puis l\'essai isolé de la Tour des mineurs. TEST : aucun bloc, porte, gain ni compteur réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/rooms-249.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  // #188 : aventures de découverte, BÊTA réelle pour tous (GO du propriétaire du 27/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  adventures: {
    label: 'Aventures de découverte (nouveaux lieux d\'expédition)',
    ticket: 188,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Collection → Diglings, et Maison du village : un vrai Digling part 2 h et découvre un lieu inconnu, où toutes les expéditions ordinaires du compte peuvent ensuite aller. Barème et lieux : 🥚 Diglings → 🧭 Aventures. OFF : plus de nouvelle aventure ni d\'expédition dans les lieux découverts ; découvertes conservées, sorties en cours récupérables. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #188/#219 : le même parcours en moins d'une minute, isolé. `publicLocked` : le réel est `adventures`.
  adventure_trial: {
    label: 'Aventures (essai rapide)',
    ticket: 188,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#188) : TEST gratuit seulement. Les vraies aventures ont leur propre drapeau, adventures.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté découvre un lieu, y part en expédition, puis un catalyseur est fabriqué avec les ressources du lieu. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, lieu, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #203 : vraie Fonderie (GO complet du propriétaire du 28/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  foundry_building: {
    label: 'Fonderie (vrai bâtiment du village)',
    ticket: 203,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Construire → Artisanat : la Fonderie 2×2 reprend la fonte de la Forge (même file, même stock) et s\'améliore (stock de lingots prêts, durée). Offerte une fois à qui a une Forge, sinon prix du catalogue. Tant qu\'elle n\'est pas posée, la fonte reste dans la Forge. OFF : plus de nouvelle pose ; Fonderies posées, niveaux, stocks et lots en cours continuent. Fonte elle-même : drapeau `smelting`. Coûts et niveaux : 🏡 Mon village. Privé/pilote : RÉEL pour les comptes listés.',
  },
  // #227 : Ferme améliorable (GO du propriétaire du 28/12/2026). Comme `leather` : en privé/pilote, RÉEL pour les comptes listés.
  farm: {
    label: 'Ferme du village (graines retrouvées à la récolte)',
    ticket: 227,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Construire → Cultures : la Ferme 2×2 ajoute des points à la chance de retrouver la graine à chaque récolte (+5 par niveau, plafond de chaque plante). Niveaux et coûts : 🏡 Mon village ; chance de base et plafond : réglages des cultures. OFF : plus de construction ni de bonus pour les NOUVELLES plantations ; fermes, niveaux et cultures déjà semées conservés.',
  },
  // #239 : composteur et engrais (GO du propriétaire du 29/12/2026). Comme `farm` : en privé/pilote, RÉEL pour les comptes listés.
  orchard: {
    label: 'Verger du village (arbre et buisson fruitiers permanents)',
    ticket: 241,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → parcelle libre ou champ vide → Préparer un verger ; graines trouvées seulement en minant à la main. Coût, durées, chance et récoltes : 🏡 Mon village → Cultures. OFF : ni graine trouvée, ni action ; arbres, stock et parcelles conservés, jamais recouverts.',
  },
  orchard_trial: {
    label: 'Verger (essai rapide)',
    ticket: 241,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#241) : TEST gratuit seulement. Le vrai verger a son propre drapeau, orchard.',
    description: 'Paramètres → Bêta → Essais rapides : préparer, planter, arroser et récolter deux fois le même arbre en une minute. TEST : aucune parcelle, graine, eau ni fruit réels.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  sawmill: {
    label: 'Scierie, planches et carriole de récolte',
    ticket: 281,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Scierie : les planches s\'y fabriquent (même recette, un seul réglage), avec une carriole durable. Un Digling équipé peut partir en récolte longue. Recettes, durée, énergie et rendement : 🏡 Mon village → Niveaux & forge. OFF : plus de construction, de fabrication ni de départ long ; planches de nouveau à l\'Atelier d\'artisanat ; bâtiments, carrioles, lots et sorties en cours conservés.',
  },
  charcoal: {
    label: 'Four à charbon de la Scierie',
    ticket: 296,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Scierie → Four à charbon : du bois seul donne du charbon, unité par unité, pendant que la Scierie travaille. Bois, durée et taille de lot : 🏡 Mon village → Niveaux & forge. OFF : plus de nouveau lot ; un lot déjà payé se termine et se récupère, le charbon reste.',
  },
  mechanics: {
    label: 'Atelier de mécanique : engrenages, ressorts, axes',
    ticket: 287,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Atelier de mécanique : trois pièces fabriquées avec des lingots, sans usage pour l\'instant (aucune recette n\'en demande). Recettes, durées et taille de lot : 🏡 Mon village → Niveaux & forge. OFF : plus de construction ni de fabrication ; bâtiments, pièces et lots en cours conservés. La fonte de l\'or, de l\'argent et du platine se règle à part, dans la carte Fonte.',
  },
  altars: {
    label: 'Autels des artisans : accélérer une fabrication en pièces',
    ticket: 295,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Autel du bois, puis Scierie pendant une fabrication : moitié du temps ou fin immédiate, contre des pièces. Prix et fabrications ouvertes : 🏡 Mon village → Niveaux & forge. OFF : ni construction ni accélération ; autels posés et fabrications en cours conservés.',
  },
  cart_trial: {
    label: 'Scierie et récolte longue (essai rapide)',
    ticket: 281,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#281) : TEST gratuit seulement. La vraie Scierie a son propre drapeau, sawmill.',
    description: 'Paramètres → Bêta → Essais rapides : fabriquer une carriole, l\'atteler à un Digling prêté, puis comparer une récolte longue à une récolte normale. Recettes et tirages du vrai jeu, durées ÷ 720. TEST : aucun débit, gain, énergie ni XP réels.',
    testReady: 'test/sawmill-281.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  climates: {
    label: 'Climats du jour, maladies des Diglings et Pharmacie',
    ticket: 279,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Un climat par jour (Bruxelles) fragilise un type de Digling : petit risque de rentrer malade d\'une récolte ordinaire ou d\'une découverte. Guérison gratuite automatique, ou remède de la Pharmacie. Calendrier, risque, résistance, durées et recettes : 🐾 Diglings → Climats et Pharmacie. #283 : bienfaits du jour (durées raccourcies). OFF : plus de climat, de risque ni de blocage, malades libérés ; bâtiments, lots et remèdes conservés.',
  },
  climate_trial: {
    label: 'Climats et Pharmacie (essai rapide)',
    ticket: 279,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#279) : TEST gratuit seulement. Les vrais climats ont leur propre drapeau, climates.',
    description: 'Paramètres → Bêta → Essais rapides : climat défavorable imposé, deux Diglings prêtés, retour malade, remède ou guérison naturelle, puis jour suivant. Règles et barèmes du vrai jeu, durées ÷ 720. TEST : aucun Digling, stock ni notification réels.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  compost: {
    label: 'Composteur du village (engrais pour les cultures)',
    ticket: 239,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Construire → Cultures : le composteur 2×1 change des végétaux en engrais (un lot à la fois) ; un engrais réduit une fois le temps restant d\'une culture arrosée. Recettes, durée, effet et limite : 🏡 Mon village → Cultures. OFF : ni construction, ni lot, ni engrais posé ; composteurs, lots, stock et cultures déjà accélérées conservés.',
  },
  compost_trial: {
    label: 'Composteur (essai rapide)',
    ticket: 239,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#239) : TEST gratuit seulement. Le vrai composteur a son propre drapeau, compost.',
    description: 'Paramètres → Bêta → Essais rapides : composter, puis comparer deux champs identiques, avec et sans engrais, jusqu\'à la récolte. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, culture ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  well_trial: {
    label: 'Puits évolutif (essai rapide)',
    ticket: 236,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#236) : TEST gratuit seulement. Le vrai puits suit le drapeau des cultures, crops.',
    description: 'Paramètres → Bêta → Essais rapides : améliorer le puits du niveau 1 au niveau 5 et récolter 1 à 5 seaux par cycle. Barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, seau, bâtiment ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  farm_trial: {
    label: 'Ferme (essai rapide)',
    ticket: 227,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#227) : TEST gratuit seulement. La vraie Ferme a son propre drapeau, farm.',
    description: 'Paramètres → Bêta → Essais rapides : construire la Ferme, l\'améliorer, puis planter et récolter en voyant la chance de graine monter. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, bâtiment ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  friends: {
    label: 'Amis (visites de villages et coups de main)',
    ticket: 247,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Profil → Amis et bulle du village : invitations par pseudo, visite du village d\'un ami en lecture seule, coup de main gratuit qui raccourcit un de ses chantiers. Limites et journaux : 🤝 Amis. OFF : tout disparaît, amis et journal conservés, aucune minute déjà donnée n\'est reprise. Privé/pilote : RÉEL pour les comptes listés.',
  },
  player_xp: {
    label: 'Niveau du joueur et compétences',
    ticket: 160,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Profil → Compétences : XP permanente du joueur (blocs cassés à la main, premières fois), un point par niveau, trois compétences. Barème, remboursement et contrôle : ⛏ Jeu → ⭐ Niveau du joueur. OFF : tout disparaît et plus aucun effet ; XP, niveaux, points et rangs conservés, ce qui est gagné entre-temps est crédité à la réouverture. Privé/pilote : RÉEL pour les comptes listés.',
  },
  brotherhoods: {
    label: 'Confréries (groupes et chantier hebdomadaire)',
    ticket: 248,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Profil → Ma confrérie : groupe de 2 à 6 sur invitation, chantier de la semaine avancé par des actions ordinaires, voie seule équivalente, lots de matériaux ordinaires. Barème et journaux : 🏮 Confréries. OFF : tout disparaît et plus aucun point ; groupes, points et lots dus conservés. Privé/pilote : RÉEL pour les comptes listés.',
  },
  brotherhoods_trial: {
    label: 'Confréries (essai rapide)',
    ticket: 248,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#248) : TEST gratuit seulement. Les vraies confréries ont leur propre drapeau, brotherhoods.',
    description: 'Paramètres → Bêta → Essais rapides : une semaine de chantier en une minute, seul, à 2 ou à 4 avec des membres simulés. Mêmes règles que le vrai jeu. TEST : aucun groupe, point ni matériau réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/brotherhoods-248.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  friends_trial: {
    label: 'Amis (essai rapide)',
    ticket: 247,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#247) : TEST gratuit seulement. Les vrais amis ont leur propre drapeau, friends.',
    description: 'Paramètres → Bêta → Essais rapides : aider le chantier d\'un ami simulé, puis recevoir trois coups de main sur un chantier d\'essai. Mêmes règles que le vrai jeu, durées ÷ 180. TEST : aucun ami, chantier ni quota réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/friends-247.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  chests_trial: {
    label: 'Coffres de la mine (essai rapide)',
    ticket: 274,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#274) : TEST gratuit seulement. Les vrais coffres suivent les tables de Coffres & drops.',
    description: 'Paramètres → Bêta → Essais rapides : ouvrir les trois coffres de la mine, à la main ou avec une clé prêtée, et voir la récompense et le lot de matériaux. Tables du vrai jeu. TEST : aucune pièce, clé, bombe, rune ni matériau réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/chest-materials-274.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  mining_trial: {
    label: 'Minage profond : actuel / proposé (essai rapide)',
    ticket: 266,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#266) : TEST gratuit seulement. La vraie mine garde ses PV : la bascule demande la décision du propriétaire, puis une livraison.',
    description: 'Paramètres → Bêta → Essais rapides : la même suite de blocs à 250, 530 ou 900 m, 40 s avec les PV actuels puis 40 s avec les PV proposés, et une pioche prêtée. Tirage du vrai jeu. TEST : aucun bloc, matériau, œuf, statistique ni classement réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/deep-mining-266.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  stats_trial: {
    label: 'Statistiques par niveau (essai rapide)',
    ticket: 254,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#254) : TEST gratuit seulement. Les vraies statistiques se règlent dans Mon village → Niveaux & forge.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté au niveau choisi, trois combats (adversaire plus lent, plus rapide, même initiative) et deux expéditions comparées. Formules du vrai jeu, expéditions ÷ 100. TEST : aucune stamina, aucun gain ni XP réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/digling-stats-254.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  skills_trial: {
    label: 'Compétences par affinité (essai rapide)',
    ticket: 255,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#255) : TEST gratuit seulement. Les vraies compétences suivent le drapeau seals.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté dont on choisit l\'affinité, trois emplacements (attaque, protection, talent) et un combat court. Effets et moteur du vrai jeu. TEST : aucun sceau, stamina, gain ni XP réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/skills-255.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  bags_trial: {
    label: 'Deux sacoches par Digling (essai rapide)',
    ticket: 256,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#256) : TEST gratuit seulement. Les vraies sacoches ont leur propre drapeau, leather.',
    description: 'Paramètres → Bêta → Essais rapides : fabriquer une sacoche, en choisir deux pour un Digling prêté, partir et comparer le butin avec et sans elles. Barème, charge et tirage du vrai jeu, durées ÷ 720 ; la ressource visée est toujours trouvée. TEST : aucun débit, gain ni XP réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/bags-256.test.js : base entière comparée avant / après un parcours complet, compte standard et lody',
  },
  seeds_trial: {
    label: 'Graine garantie en expédition (essai rapide)',
    ticket: 227,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#227) : TEST gratuit seulement. La vraie garantie se règle avec les butins naturels des Diglings.',
    description: 'Paramètres → Bêta → Essais rapides : un Digling prêté par régime part deux fois en Lisière ; la malchance est préparée, et le dixième retour rapporte la graine garantie. Tirage et règle du vrai jeu, durée ÷ 720. TEST : aucune stamina, aucun gain, aucune série ni XP réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  places_trial: {
    label: 'Expéditions par destination (essai rapide)',
    ticket: 253,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#253) : TEST gratuit seulement. Les vraies expéditions suivent les réglages des Diglings.',
    description: 'Paramètres → Bêta → Essais rapides : deux Diglings prêtés, de régimes différents, et deux lieux ; on compare ce que chacun rapporte. Tables et tirage du vrai jeu, durée ÷ 720. TEST : aucune stamina, aucun gain ni XP réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  parcels_trial: {
    label: 'Extensions simultanées (essai rapide)',
    ticket: 233,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#233) : TEST gratuit seulement. Les vraies extensions suivent le drapeau village.',
    description: 'Paramètres → Bêta → Essais rapides : aménager une, deux puis trois parcelles en même temps selon le niveau de la maison, au prix de leur rang. Règles et barèmes du vrai jeu, durées raccourcies (12 à 30 s) ; le niveau 3 de la maison reprend le coût du dernier niveau ouvert. TEST : aucun débit, gain, parcelle ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #203 : essai accéléré et isolé de la Fonderie, TEST gratuit pour tous. `publicLocked` : le réel est `foundry_building`.
  foundry: {
    label: 'Fonderie (essai accéléré isolé)',
    ticket: 203,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai de la Fonderie (#203) : TEST gratuit seulement. Le vrai bâtiment a son propre drapeau, foundry_building.',
    description: 'Paramètres → Bêta → Essais rapides : poser une Fonderie 2×2 sur une COPIE du terrain, puis fondre des minerais d\'essai avec la recette de la vraie fonte (temps accéléré). TEST : aucun débit, gain ni bâtiment réel ; production unitaire et stock de sortie comme en vrai. Réinitialiser le bac à sable : copie, minerais et lot d\'essai effacés. Recette et accélération : celles de la fonte (🏡 Mon village → Niveaux & forge).',
    testReady: 'test/foundry-trial-203.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #204 : vrai Rendement (GO du 28/12/2026), ouvert à tous par décision au démarrage.
  harvest_yield: {
    label: 'Rendement de la Forge (récolte en dixièmes)',
    ticket: 204,
    beta: true,
    items: 'none',
    ownEntry: true,
    description: 'Mon village → Forge → Rendement : +0,1 à +0,5 pierre, grès ou granite par bloc cassé à la main. Coûts et durées : 🏡 Mon village → Niveaux & forge. OFF : plus de travaux ni de bonus ; niveaux, travaux en cours et dixièmes déjà gagnés conservés.',
  },
  // #204 : essai rapide et isolé du Rendement, TEST gratuit pour tous. `publicLocked` : le réel est `harvest_yield`.
  forge_yield: {
    label: 'Rendement de la Forge (essai de la récolte en dixièmes)',
    ticket: 204,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#204) : TEST gratuit seulement. Le vrai Rendement a son propre drapeau, harvest_yield.',
    description: 'Paramètres → Bêta → Essais rapides : une mini-mine d\'essai où chaque bloc cassé à la main donne de 1,1 à 1,5 unité de pierre, grès ou granite selon le niveau de Rendement. TEST : stock, pièces, niveaux et travaux d\'essai, aucun débit ni gain réel ; la récolte et la Forge réelles ne changent pas. Réinitialiser le bac à sable : tout l\'essai du compte est effacé.',
    testReady: 'test/forge-yield-204.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #180 : essai rapide de la Puissance. La vraie Forge est déjà ouverte à tous : `publicLocked`, l'essai ne devient jamais réel.
  forge_power: {
    label: 'Puissance de la Forge (essai rapide du +1 dégât)',
    ticket: 180,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide de la Forge (#180) : TEST gratuit seulement. La vraie Forge est déjà ouverte à tous.',
    description: 'Paramètres → Bêta → Essais rapides : pierre d\'affinité, chantier du niveau 1 puis bloc à casser avec +1 dégât, en moins d\'une minute. Coûts et bonus du vrai barème, durées ÷ 720 (30 s au plus). TEST : aucun débit, gain ni chantier réel. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/forge-power-180.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #219 : essais rapides des activités à longue attente. Le réel est déjà ouvert à tous : `publicLocked`, un essai ne devient jamais réel.
  satchel_trial: {
    label: 'Sacoche de récolte (essai rapide)',
    ticket: 219,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#219) : TEST gratuit seulement. La vraie Maroquinerie a son propre drapeau, leather.',
    description: 'Paramètres → Bêta → Essais rapides : fabriquer la sacoche, la mettre à un Digling prêté, partir en expédition et revenir avec le bois en plus. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  camp_trial: {
    label: 'Camp d\'entraînement (essai rapide)',
    ticket: 219,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#219) : TEST gratuit seulement. Le vrai camp a son propre drapeau, training.',
    description: 'Paramètres → Bêta → Essais rapides : construire le camp, une séance, un niveau gagné par un Digling prêté, puis une expédition. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #228/#219 : préparer les trois potions en moins d'une minute, isolé. `publicLocked` : le réel est `rage_potions`.
  potion_trial: {
    label: 'Potions de Rage (essai rapide)',
    ticket: 228,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#228) : TEST gratuit seulement. Les vraies potions ont leur propre drapeau, rage_potions.',
    description: 'Paramètres → Bêta → Essais rapides : préparer puis récupérer Rage I, II et III. Recettes et durées du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, potion, bloc ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  // #229/#219 : un Digling événementiel, expéditions ordinaires et monde exclusif. `publicLocked` : le réel n'a pas de drapeau, il suit creatureExplore.
  world_trial: {
    label: 'Digling événementiel et son monde (essai rapide)',
    ticket: 229,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#229) : TEST gratuit seulement. Les vraies sorties de Niviko se règlent dans Créatures (cadeau de Noël, exploration).',
    description: 'Paramètres → Bêta → Essais rapides : expédition ordinaire (XP, niveau), deux sorties spéciales, limite du jour, puis encore une expédition ordinaire. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, XP, créature, quota ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  crops_trial: {
    label: 'Puits et cultures (essai rapide)',
    ticket: 219,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#219) : TEST gratuit seulement. Les vraies cultures ont leur propre drapeau, crops.',
    description: 'Paramètres → Bêta → Essais rapides : planter, tirer un seau, arroser et récolter. Règles et barèmes du vrai jeu, durées ÷ 720 (3 à 30 s). TEST : aucun débit, gain, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  hunt_trial: {
    label: 'Carnivore de Glace (essai rapide)',
    ticket: 224,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#224) : TEST gratuit seulement. Le vrai œuf de Glace se gagne à 150 m (œufs de progression).',
    description: 'Paramètres → Bêta → Essais rapides : couver un œuf de Glace prêté, le faire éclore, puis l\'envoyer chasser en Lisière des bois. Barèmes et tirage du vrai jeu, durées ÷ 720 (3 à 30 s) ; le Digling reste en silhouette. TEST : aucun débit, gain, œuf, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  hidden_trial: {
    label: 'Œufs cachés (essai rapide)',
    ticket: 225,
    items: 'none',
    ownEntry: true,
    publicLocked: 'Essai rapide (#225) : TEST gratuit seulement. Les vrais œufs cachés se trouvent en minant (réglage dans 🥚 Diglings → 🌱 Premier œuf & types).',
    description: 'Paramètres → Bêta → Essais rapides : miner des blocs prêtés par lots de 50 (vraie chance, vraie garantie), couver l\'œuf caché, puis envoyer le Digling chasser en Lisière des bois. Durées ÷ 720 (3 à 30 s) ; le Digling reste en silhouette. TEST : aucun débit, gain, œuf, créature ni notification réels. Réinitialiser le bac à sable : l\'essai du compte est effacé.',
    testReady: 'test/activity-trials-219.test.js : base entière comparée avant / après un parcours complet, compte standard, lody et joueur sans village',
  },
  vip_pass: {
    label: 'Pass VIP facultatif (architecture, aucun avantage branché)',
    ticket: 130,
    items: 'none',
    description: 'Registre des droits VIP temporaires (jours cumulables, sans renouvellement automatique). En privé/pilote : droits de TEST seulement (rubrique 👑 VIP). Aucun paiement, aucun avantage de jeu.',
  },
};

/**
 * Données de bac à sable tenues par une fonctionnalité dans SES tables (ex. dons de test aux monuments, #132) :
 * `count(uid)` les compte, `reset(uid)` les efface (dans la transaction du reset ; uid 0 = état partagé).
 */
const _hooks = new Map();
function registerSandboxHook(key, hook) {
  if (!Object.prototype.hasOwnProperty.call(FEATURES, key) || typeof hook?.count !== 'function' || typeof hook?.reset !== 'function') {
    throw new Error(`registerSandboxHook : fonctionnalité ou hook invalide (${key})`);
  }
  _hooks.set(key, hook);
}

class PreviewError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS preview_features (
      feature_key TEXT PRIMARY KEY,
      mode        TEXT NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'private', 'pilot', 'public')),
      private_ids TEXT NOT NULL DEFAULT '[]',
      pilot_ids   TEXT NOT NULL DEFAULT '[]',
      note        TEXT,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by  TEXT
    );
    CREATE TABLE IF NOT EXISTS preview_sandbox_stock (
      feature_key TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      item        TEXT    NOT NULL,
      qty         INTEGER NOT NULL CHECK (qty >= 0),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (feature_key, user_id, item)
    );
    CREATE TABLE IF NOT EXISTS preview_sandbox_events (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      feature_key TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      kind        TEXT    NOT NULL,
      payload     TEXT,
      idem_key    TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_preview_sandbox_events ON preview_sandbox_events (feature_key, user_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_preview_sandbox_events_idem ON preview_sandbox_events (feature_key, user_id, idem_key)
      WHERE idem_key IS NOT NULL;
    CREATE TABLE IF NOT EXISTS preview_sandbox_state (
      feature_key TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      state       TEXT    NOT NULL,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (feature_key, user_id)
    );
    CREATE TABLE IF NOT EXISTS preview_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      feature_key TEXT NOT NULL,
      action      TEXT NOT NULL,
      user_id     INTEGER,
      details     TEXT,
      actor       TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_preview_audit_no_update BEFORE UPDATE ON preview_audit
      BEGIN SELECT RAISE(ABORT, 'preview_audit est en ajout seul (#131)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_preview_audit_no_delete BEFORE DELETE ON preview_audit
      BEGIN SELECT RAISE(ABORT, 'preview_audit est en ajout seul (#131)'); END;
  `);
  // #139 : mode TEST = ligne `pilot` + `test_open`. La contrainte CHECK de `mode` reste intacte (pas de table recréée) et un retour
  // arrière du code retombe sur les seuls comptes listés, jamais sur une ouverture réelle.
  if (!conn().prepare('PRAGMA table_info(preview_features)').all().some(c => c.name === 'test_open')) {
    conn().exec('ALTER TABLE preview_features ADD COLUMN test_open INTEGER NOT NULL DEFAULT 0');
  }
}

function _audit(key, action, { userId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO preview_audit (feature_key, action, user_id, details, actor) VALUES (?, ?, ?, ?, ?)')
    .run(key, action, userId, details == null ? null : JSON.stringify(details), actor);
}

function _feature(key) {
  const k = String(key ?? '');
  return KEY_RE.test(k) && Object.prototype.hasOwnProperty.call(FEATURES, k) ? k : null;
}
function _mustFeature(key) {
  const k = _feature(key);
  if (!k) throw new PreviewError(404, 'Avant-première inconnue.', 'unknown_feature');
  return k;
}
const _ids = raw => {
  try { const a = JSON.parse(raw ?? '[]'); return Array.isArray(a) ? a.filter(n => Number.isSafeInteger(n) && n > 0).slice(0, MAX_LIST) : []; }
  catch (_) { return []; }
};

// ── Réglages et accès ──────────────────────────────────────────────────────────

const settings = key => viewCache.once(`previews:${key}`, () => _readSettings(key));   // #252
function _readSettings(key) {
  const k = _mustFeature(key);
  const r = conn().prepare('SELECT * FROM preview_features WHERE feature_key = ?').get(k);
  return {
    key: k, mode: r && MODES.includes(r.mode) ? (r.mode === 'pilot' && r.test_open ? 'test' : r.mode) : 'off',
    privateIds: _ids(r?.private_ids), pilotIds: _ids(r?.pilot_ids),
    note: r?.note ?? null, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null,
  };
}

/**
 * Le compte voit-il cette fonctionnalité ? Décision SERVEUR, à appeler par chaque route, notification et
 * annonce de la fonctionnalité. `sandbox: true` = toute écriture va dans le bac à sable, jamais dans le réel.
 */
function access(key, userId, s = null) {
  const k = _feature(key);
  if (!k) return { allowed: false, reason: 'unknown', sandbox: false };
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0) return { allowed: false, reason: 'guest', sandbox: false };
  const st = s ?? settings(k);
  if (st.mode === 'off') return { allowed: false, reason: 'off', sandbox: false };
  if (st.mode === 'public') return { allowed: true, reason: 'public', sandbox: false };
  if (st.mode === 'test') return { allowed: true, reason: 'test', sandbox: true };   // même essai pour tous, propriétaire compris
  if (st.privateIds.includes(uid)) return { allowed: true, reason: 'private', sandbox: true };
  if (st.mode === 'pilot' && st.pilotIds.includes(uid)) return { allowed: true, reason: 'pilot', sandbox: true };
  return { allowed: false, reason: st.mode === 'private' ? 'not_private' : 'not_pilot', sandbox: false };
}
/** Raccourci pour les notifications, annonces et popups : vrai seulement si le compte voit la fonctionnalité. */
const visibleTo = (key, userId) => access(key, userId).allowed;

/**
 * Pastille du joueur (#139) : 'test' (essai gratuit), 'beta' (progression réelle, règles encore susceptibles d'évoluer) ou null
 * (stable, fermé, ou mise au point technique). Ne dépend jamais du compte : propriétaire et inscrits voient le même statut.
 */
function playerMode(key, userId) {
  const a = access(key, userId);
  if (!a.allowed) return null;
  if (a.reason === 'test') return 'test';
  return a.reason === 'public' && FEATURES[_feature(key)].beta ? 'beta' : null;
}

/** Résout une liste de pseudos exacts (casse ignorée) ou d'ID en ID de compte existants ; refuse l'inconnu. */
function _resolve(list, label) {
  if (!Array.isArray(list) || list.length > MAX_LIST) throw new PreviewError(400, `${label} : ${MAX_LIST} comptes au plus.`, 'bad_list');
  const out = [];
  for (const raw of list) {
    let u = null;
    const txt = String(raw && typeof raw === 'object' ? raw.id : raw ?? '').trim();
    if (!txt) continue;
    if (/^#?\d{1,12}$/.test(txt)) u = db.getUserById(Number(txt.replace('#', '')));
    if (!u) u = conn().prepare('SELECT id, username FROM users WHERE lower(username) = lower(?)').get(txt);
    if (!u) throw new PreviewError(400, `${label} : compte introuvable « ${txt.slice(0, 40)} ».`, 'unknown_user');
    if (!out.includes(u.id)) out.push(u.id);
  }
  return out;
}

/**
 * Modifie le mode et/ou les listes (journalisé). Passage en `public` : `go: 'GO'` et une note obligatoires ; en `test` : isolation déclarée et note.
 * Passage en `private`/`pilot` sans aucun compte listé : refusé (la fonctionnalité serait ouverte à personne
 * sans qu'on le voie).
 */
function updateSettings(key, input = {}, { actor = 'admin' } = {}) {
  const k = _mustFeature(key);
  const before = settings(k);
  const next = { mode: before.mode, privateIds: before.privateIds, pilotIds: before.pilotIds };
  const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (input.mode !== undefined) {
    if (!MODES.includes(input.mode)) throw new PreviewError(400, 'Mode : off, private, pilot, test ou public.', 'bad_mode');
    next.mode = input.mode;
  }
  if (input.privateAccounts !== undefined) next.privateIds = _resolve(input.privateAccounts, 'Accès privé');
  if (input.pilotAccounts !== undefined) next.pilotIds = _resolve(input.pilotAccounts, 'Pilotes');
  if (next.mode === 'public' && FEATURES[k].publicLocked) throw new PreviewError(409, FEATURES[k].publicLocked, 'public_locked');
  if (next.mode === 'public' && before.mode !== 'public') {
    if (input.go !== 'GO') throw new PreviewError(400, 'Ouverture à tous : tape « GO » (décision écrite du propriétaire).', 'go_required');
    if (note.length < 3) throw new PreviewError(400, 'Ouverture à tous : note obligatoire (référence de la décision du propriétaire).', 'note_required');
  }
  if (next.mode === 'test' && before.mode !== 'test') {
    if (!FEATURES[k].testReady) throw new PreviewError(409, 'Test gratuit refusé : l\'isolation de cette fonctionnalité n\'est pas encore prête (testReady). Elle reste en développement.', 'test_not_isolated');
    if (note.length < 3) throw new PreviewError(400, 'Test gratuit ouvert à tous : note obligatoire (référence du ticket).', 'note_required');
  }
  if (next.mode === 'private' && !next.privateIds.length) throw new PreviewError(400, 'Mode privé : indique au moins un compte (ex. lody).', 'empty_list');
  if (next.mode === 'pilot' && !next.privateIds.length && !next.pilotIds.length) throw new PreviewError(400, 'Mode pilote : indique au moins un compte.', 'empty_list');
  const changes = {};
  for (const f of ['mode', 'privateIds', 'pilotIds']) if (JSON.stringify(before[f]) !== JSON.stringify(next[f])) changes[f] = { from: before[f], to: next[f] };
  if (!Object.keys(changes).length) return settings(k);
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO preview_features (feature_key, mode, test_open, private_ids, pilot_ids, note, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?)
      ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, test_open = excluded.test_open, private_ids = excluded.private_ids, pilot_ids = excluded.pilot_ids,
        note = excluded.note, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
      .run(k, next.mode === 'test' ? 'pilot' : next.mode, next.mode === 'test' ? 1 : 0, JSON.stringify(next.privateIds), JSON.stringify(next.pilotIds), note || null, actor);
    _audit(k, 'settings', { details: { ...changes, ...(note ? { note } : {}) }, actor });
  });
  return settings(k);
}

// ── Bac à sable ──────────────────────────────────────────────────────────────────

let _blockIdsCache = null, _blockIdsAt = 0;
function _blockTypes() {
  if (!_blockIdsCache || Date.now() - _blockIdsAt > 60_000) {
    const map = new Map();
    try {
      const r = conn().prepare('SELECT types FROM block_catalog_versions ORDER BY version DESC LIMIT 1').get();
      for (const t of JSON.parse(r?.types ?? '[]')) map.set(t.id, { icon: t.icon ?? null, image: t.image ?? null, rarity: t.rarity ?? null, category: t.category ?? null });
    } catch (_) { /* catalogue absent : aucun article accepté */ }
    _blockIdsCache = map; _blockIdsAt = Date.now();
  }
  return _blockIdsCache;
}
function _checkItem(k, item) {
  const it = String(item ?? '').trim();
  if (FEATURES[k].items === 'none') throw new PreviewError(400, 'Cette avant-première n\'a pas de stock de test.', 'no_items');
  if (!ITEM_RE.test(it)) throw new PreviewError(400, 'Article invalide (lettres minuscules, chiffres, _ . : -).', 'bad_item');
  if (FEATURES[k].items === 'block' && !_blockTypes().has(it)) throw new PreviewError(400, `Article inconnu du catalogue de blocs : « ${it} ».`, 'unknown_item');
  if (FEATURES[k].itemIds && !FEATURES[k].itemIds().includes(it)) throw new PreviewError(400, `Article inconnu de cette avant-première : « ${it} ».`, 'unknown_item');
  return it;
}
function _uid(userId, { allowShared = false } = {}) {
  const n = Number(userId);
  if (Number.isSafeInteger(n) && (n > 0 || (allowShared && n === SHARED))) return n;
  throw new PreviewError(400, 'Compte invalide.', 'bad_user');
}
/** Le bac à sable n'existe qu'en private/pilot/test ; en public ou off, aucune écriture de test n'est acceptée. */
function _mustSandbox(k) {
  const s = settings(k);
  if (!SANDBOX_MODES.has(s.mode)) throw new PreviewError(409, 'Bac à sable fermé : la fonctionnalité n\'est ni en privé, ni en pilote, ni en test.', 'not_sandbox');
  return s;
}

function stock(key, userId) {
  const k = _mustFeature(key);
  const cat = FEATURES[k].items === 'block' ? _blockTypes() : null;
  return conn().prepare('SELECT item, qty, updated_at FROM preview_sandbox_stock WHERE feature_key = ? AND user_id = ? AND qty > 0 ORDER BY item')
    .all(k, _uid(userId, { allowShared: true }))
    .map(r => ({ item: r.item, qty: r.qty, updatedAt: r.updated_at, ...(cat?.get(r.item) ?? {}) }));
}

function events(key, userId, limit = 30) {
  const k = _mustFeature(key);
  const n = Math.max(1, Math.min(200, Number(limit) || 30));
  return conn().prepare('SELECT id, kind, payload, created_at FROM preview_sandbox_events WHERE feature_key = ? AND user_id = ? ORDER BY id DESC LIMIT ?')
    .all(k, _uid(userId, { allowShared: true }), n)
    .map(r => ({ id: r.id, kind: r.kind, createdAt: r.created_at, payload: r.payload ? JSON.parse(r.payload) : null }));
}

function getState(key, userId) {
  const k = _mustFeature(key);
  const r = conn().prepare('SELECT state FROM preview_sandbox_state WHERE feature_key = ? AND user_id = ?').get(k, _uid(userId, { allowShared: true }));
  return r ? JSON.parse(r.state) : null;
}
function setState(key, userId, state) {
  const k = _mustFeature(key);
  _mustSandbox(k);
  const json = JSON.stringify(state ?? null);
  if (Buffer.byteLength(json) > MAX_STATE_BYTES) throw new PreviewError(413, 'État de test trop volumineux.', 'state_too_big');
  conn().prepare(`INSERT INTO preview_sandbox_state (feature_key, user_id, state) VALUES (?, ?, ?)
    ON CONFLICT(feature_key, user_id) DO UPDATE SET state = excluded.state, updated_at = datetime('now')`).run(k, _uid(userId, { allowShared: true }), json);
}

function _event(k, uid, kind, payload, idem) {
  conn().prepare('INSERT INTO preview_sandbox_events (feature_key, user_id, kind, payload, idem_key) VALUES (?, ?, ?, ?, ?)')
    .run(k, uid, String(kind).slice(0, 40), payload == null ? null : JSON.stringify(payload), idem);
  // Borne disque : seules les MAX_EVENTS dernières lignes de test sont gardées pour ce couple
  conn().prepare(`DELETE FROM preview_sandbox_events WHERE feature_key = ? AND user_id = ? AND id <= (
      SELECT id FROM preview_sandbox_events WHERE feature_key = ? AND user_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?)`)
    .run(k, uid, k, uid, MAX_EVENTS);
}

/**
 * Ajoute (delta > 0) ou retire (delta < 0) une quantité du stock de test, dans une transaction. Refuse un
 * stock négatif et un dépassement des bornes. `idem` (facultatif) : une même clé n'est appliquée qu'une fois
 * (renvoi après coupure, double clic). Retourne la nouvelle quantité.
 */
function adjustStock(key, userId, item, delta, { kind = 'adjust', idem = null, payload = null } = {}) {
  const k = _mustFeature(key);
  const uid = _uid(userId, { allowShared: true });
  const it = _checkItem(k, item);
  const d = Number(delta);
  if (!Number.isSafeInteger(d) || d === 0 || Math.abs(d) > MAX_QTY) throw new PreviewError(400, `Quantité : entier non nul, ±${MAX_QTY} au plus.`, 'bad_qty');
  const idemKey = idem == null ? null : String(idem).slice(0, 80);
  return db.runTransaction(() => {
    _mustSandbox(k);
    if (idemKey && conn().prepare('SELECT 1 FROM preview_sandbox_events WHERE feature_key = ? AND user_id = ? AND idem_key = ?').get(k, uid, idemKey)) {
      return { qty: conn().prepare('SELECT qty FROM preview_sandbox_stock WHERE feature_key = ? AND user_id = ? AND item = ?').get(k, uid, it)?.qty ?? 0, duplicate: true };
    }
    const cur = conn().prepare('SELECT qty FROM preview_sandbox_stock WHERE feature_key = ? AND user_id = ? AND item = ?').get(k, uid, it)?.qty ?? null;
    const qty = (cur ?? 0) + d;
    if (qty < 0) throw new PreviewError(409, 'Stock de test insuffisant.', 'insufficient');
    if (qty > MAX_QTY) throw new PreviewError(400, 'Stock de test trop grand.', 'bad_qty');
    if (cur == null) {
      const n = conn().prepare('SELECT COUNT(*) AS n FROM preview_sandbox_stock WHERE feature_key = ? AND user_id = ?').get(k, uid).n;
      if (n >= MAX_ITEMS) throw new PreviewError(400, `Stock de test : ${MAX_ITEMS} articles au plus.`, 'too_many_items');
    }
    conn().prepare(`INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES (?, ?, ?, ?)
      ON CONFLICT(feature_key, user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(k, uid, it, qty);
    _event(k, uid, kind, { item: it, delta: d, qty, ...(payload ?? {}) }, idemKey);
    return { qty, duplicate: false };
  });
}

/** Injection de ressources FICTIVES par l'admin, dans le bac à sable d'un compte autorisé (ou l'état partagé 0). */
function inject(key, userId, item, qty, { actor = 'admin', note = '' } = {}) {
  const k = _mustFeature(key);
  const uid = _uid(userId, { allowShared: true });
  const s = _mustSandbox(k);
  // Même décision que pour le joueur : en mode privé, un compte seulement « pilote » n'a pas de bac à sable actif
  if (uid !== SHARED && (!access(k, uid, s).allowed || (s.mode === 'test' && !db.getUserById(uid)))) {
    throw new PreviewError(400, 'Ce compte n\'a pas accès à l\'avant-première dans le mode actuel : rien n\'est injecté.', 'not_listed');
  }
  const text = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return db.runTransaction(() => {
    const r = adjustStock(k, uid, item, qty, { kind: 'admin_inject', payload: text ? { note: text } : null });
    _audit(k, 'inject', { userId: uid, details: { item: String(item), delta: Number(qty), qty: r.qty, ...(text ? { note: text } : {}) }, actor });
    return r;
  });
}

/** Compteurs du bac à sable d'un couple (fonctionnalité, compte) ou de toute la fonctionnalité (userId null). */
function sandboxCounts(key, userId = null) {
  const k = _mustFeature(key);
  const where = userId == null ? 'feature_key = ?' : 'feature_key = ? AND user_id = ?';
  const args = userId == null ? [k] : [k, Number(userId)];
  const one = (t, extra = '') => conn().prepare(`SELECT COUNT(*) AS n${extra} FROM ${t} WHERE ${where}`).get(...args);
  const st = one('preview_sandbox_stock', ', COALESCE(SUM(qty), 0) AS q');
  const ev = one('preview_sandbox_events', ', COALESCE(SUM(length(payload)), 0) AS b');
  const sa = one('preview_sandbox_state', ', COALESCE(SUM(length(state)), 0) AS b');
  const hook = _hooks.get(k);
  const extra = hook ? (userId == null ? hook.count(SHARED) : hook.count(Number(userId))) : 0;
  return { items: st.n, units: st.q, events: ev.n, states: sa.n, extra, approxBytes: ev.b + sa.b + st.n * 64 + ev.n * 48 + extra * 64 };
}

/**
 * Réinitialise le bac à sable d'UN compte (ou de l'état partagé 0) pour UNE fonctionnalité. Confirmation :
 * `confirm` doit être la clé de la fonctionnalité. Ne touche à aucune autre table : sauvegarde, classement,
 * monnaie et autres comptes restent intacts. Journalisé avec les compteurs d'avant.
 */
function resetSandbox(key, userId, { confirm, actor = 'admin' } = {}) {
  const k = _mustFeature(key);
  const uid = _uid(userId, { allowShared: true });
  if (confirm !== k) throw new PreviewError(400, `Confirmation : retape exactement « ${k} ».`, 'confirm_required');
  return db.runTransaction(() => {
    const before = sandboxCounts(k, uid);
    let deleted = 0;
    for (const t of ['preview_sandbox_stock', 'preview_sandbox_events', 'preview_sandbox_state']) {
      deleted += conn().prepare(`DELETE FROM ${t} WHERE feature_key = ? AND user_id = ?`).run(k, uid).changes;
    }
    const hook = _hooks.get(k);
    if (hook) deleted += hook.reset(uid);
    _audit(k, 'reset', { userId: uid, details: { before, deleted }, actor });
    return { reset: true, deleted, before };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Avant-premières visibles par ce compte (liste vide pour tous les autres, invités compris). */
function listFor(userId) {
  const out = [];
  for (const k of Object.keys(FEATURES)) {
    const a = access(k, userId);
    // Fonctionnalité publique avec sa propre entrée de jeu (#132) : pas de bouton « 🧪 Aperçu » pour tout le monde
    if (a.allowed && a.reason === 'public' && FEATURES[k].ownEntry) continue;
    if (a.allowed) out.push({ key: k, ticket: FEATURES[k].ticket, mode: settings(k).mode, sandbox: a.sandbox, reason: a.reason });
  }
  return out;
}

/** Détail joueur d'une fonctionnalité ; 404 identique pour « inconnue », « fermée » et « pas pour toi ». */
function viewFor(key, userId) {
  const k = _feature(key);
  const a = k ? access(k, userId) : { allowed: false };
  if (!a.allowed) throw new PreviewError(404, 'Avant-première indisponible.', 'preview_off');
  return { key: k, ticket: FEATURES[k].ticket, mode: settings(k).mode, sandbox: a.sandbox,
    stock: a.sandbox ? stock(k, userId) : [], events: a.sandbox ? events(k, userId, 20) : [] };
}

function _name(id) { return id === SHARED ? '(partagé)' : db.getUserById(id)?.username ?? `#${id}`; }

function adminView({ pvpSettings = null } = {}) {
  const features = Object.entries(FEATURES).map(([k, f]) => {
    const s = settings(k);
    const active = conn().prepare(`SELECT user_id, MAX(at) AS at FROM (SELECT user_id, updated_at AS at FROM preview_sandbox_stock WHERE feature_key = ?
      UNION ALL SELECT user_id, created_at FROM preview_sandbox_events WHERE feature_key = ? UNION ALL SELECT user_id, updated_at FROM preview_sandbox_state WHERE feature_key = ?)
      GROUP BY user_id ORDER BY at DESC, user_id`).all(k, k, k).map(r => r.user_id);
    const users = active.slice(0, MAX_ADMIN_SANDBOXES);
    for (const id of [...s.privateIds, ...s.pilotIds]) if (!users.includes(id)) users.push(id);
    if (!users.includes(SHARED) && _hooks.get(k)?.count(SHARED)) users.push(SHARED);
    return {
      key: k, label: f.label, ticket: f.ticket, items: f.items ?? null, description: f.description,
      settings: { ...s, privateAccounts: s.privateIds.map(id => ({ id, username: _name(id) })), pilotAccounts: s.pilotIds.map(id => ({ id, username: _name(id) })) },
      sandboxOpen: SANDBOX_MODES.has(s.mode), testReady: !!f.testReady, sandboxesHidden: active.length - Math.min(active.length, MAX_ADMIN_SANDBOXES),
      totals: sandboxCounts(k),
      sandboxes: users.sort((a, b) => a - b).map(id => ({ userId: id, username: _name(id), listed: access(k, id, s).allowed,
        ...sandboxCounts(k, id), stock: stock(k, id).slice(0, 60) })),
    };
  });
  const audit = conn().prepare('SELECT * FROM preview_audit ORDER BY id DESC LIMIT 100').all()
    .map(r => ({ id: r.id, createdAt: r.created_at, feature: r.feature_key, action: r.action, userId: r.user_id,
      username: r.user_id == null ? null : _name(r.user_id), actor: r.actor, details: r.details ? JSON.parse(r.details) : null }));
  let dbBytes = null;
  try { const p = conn().pragma('page_count', { simple: true }), z = conn().pragma('page_size', { simple: true }); dbBytes = p * z; } catch (_) { /* inconnu */ }
  const external = pvpSettings ? [{ key: 'pvp', label: 'Duels PvP', ticket: 126, mode: pvpSettings.mode, pilots: (pvpSettings.pilots ?? []).map(id => _name(id)),
    note: 'Drapeau propre au PvP, avec sa garde « GO » (rubrique ⚔ Duels PvP) : lecture seule ici.' }] : [];
  return { modes: MODES, limits: { maxList: MAX_LIST, maxItems: MAX_ITEMS, maxEvents: MAX_EVENTS, maxStateBytes: MAX_STATE_BYTES },
    features, external, audit, disk: { dbBytes } };
}

function adminSandbox(key, userId) {
  const k = _mustFeature(key);
  const uid = _uid(userId, { allowShared: true });
  return { key: k, userId: uid, username: _name(uid), counts: sandboxCounts(k, uid), stock: stock(k, uid), events: events(k, uid, 100), state: getState(k, uid) };
}

module.exports = {
  MODES, FEATURES, SHARED, PreviewError, init, registerSandboxHook,
  settings, access, visibleTo, playerMode, updateSettings,
  stock, events, getState, setState, adjustStock, inject, sandboxCounts, resetSandbox,
  listFor, viewFor, adminView, adminSandbox,
  _limits: { MAX_ITEMS, MAX_EVENTS, MAX_STATE_BYTES, MAX_LIST },
};
