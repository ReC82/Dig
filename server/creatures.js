'use strict';
/**
 * creatures.js — Œufs fossilisés, incubateur, incubation interactive et éclosion (#135, premier incrément).
 *
 * GO du propriétaire du 17/12/2026 (commentaires du ticket, 11:48 → 12:41) :
 *   - découverte RARE d'un œuf fossilisé (ambre) via le minage VALIDÉ par le serveur ; édition fondatrice globale limitée
 *     (20 proposé, plafond et probabilité à arbitrer AVANT l'activation réelle du drop → drop réel OFF par défaut et
 *     verrouillé derrière « GO » + note) ; stock global atomique persistant toutes saisons ; numéro unique conservé de
 *     l'œuf à la créature ; aucune duplication ni rétro-attribution (curseur posé au premier passage) ;
 *   - éditions à plusieurs CANAUX d'attribution (minage, classement, événement, VIP, …) : plafond global unique toutes
 *     sources + sous-quotas par canal réglables dans le panel ; les réserves (classement, VIP…) ne sont jamais
 *     accessibles au drop minage ; provenance conservée (saison, ligue, rang… le jour où ces canaux seront branchés).
 *     AUCUNE attribution réelle hors minage n'est codée ici (pas de GO) : seul le modèle est prêt ;
 *   - œuf conservable sans village ; incubateur = bâtiment de Mon village (#136, après terrain + maison), recette
 *     réglable dans le panel du village, empreinte 3×3, capacité 1, réutilisable ;
 *   - incubation INTERACTIVE calculée par le serveur, hors ligne : charbon consommé selon le temps réellement chauffé
 *     (réserve de combustible bornée), caresse au moins toutes les 48 h (sinon ralentissement ou suspension, réglable),
 *     aucune perte d'œuf pour absence (l'œuf attend, il ne meurt jamais), durée proposée 7 jours, tout réglable ;
 *   - éclosion idempotente : tirage serveur dans le pool VALIDÉ de l'espèce (sexe équilibré par espèce, stats avec
 *     petite variance, compétences active/passive, variante), jamais d'appel IA ; historique/provenance ;
 *   - identité prête pour d'éventuels NFT facultatifs (#141) : UUID stable, édition, numéro de série, provenance,
 *     données immuables (espèce, sexe, stats de naissance, compétences) séparées des données dynamiques (niveau, XP,
 *     stamina, surnom) ; aucune blockchain, aucun wallet, aucun mint ;
 *   - recette isolée : drapeau `creatures` (#131) en privé/pilote = bac à sable (œufs SYNTHÉTIQUES donnés par l'admin,
 *     incubateur de test sans bâtiment, charbon du stock de TEST, horloge accélérée réglable) ; ne touche JAMAIS le
 *     quota réel, la sauvegarde, la monnaie ni l'inventaire réel.
 * Reproduction, combats, expéditions, échanges de créatures, VIP et NFT : NON activés (modèle seulement).
 */

const crypto   = require('crypto');
const db       = require('./db');
const viewCache = require('./viewCache');
const diglingAnim = require('./diglingAnim');   // #185
const resonance = require('./resonance');        // #215
const previews = require('./previews');
const monuments = require('./monuments');
const blockProof = require('./blockProof');   // #244 : bloc source d'un œuf, seulement s'il est prouvé

const conn = () => db.getDb();
const KEY = 'creatures';
const FOSSIL = require('./fossilCollection177');
const COMMON224 = require('./commonTypes224');   // #224 : trois paliers de plus (Glace, Air, Foudre)
const diglingNames = require('./diglingNames');   // #243
const HIDDEN = require('./hiddenEggs225');   // #225 : œufs cachés (peu commun, rare, épique)
const PROGRESS = require('./progressEggs206');   // #206 : œufs garantis par paliers de profondeur
const CAVES_184 = require('./wildCaveData');   // #184 : espèces et éditions des grottes
const HOUR = 3_600_000;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ID_RE = /^[a-z][a-z0-9_]{1,31}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LANGS = ['fr', 'en', 'nl', 'es'];
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const CHANNELS = ['mining', 'ranking', 'event', 'vip', 'admin', 'referral', 'starter', 'cave', 'progress', 'hidden'];   // referral : #157 (5 filleuls à 100 m) ; starter : #163 (premier œuf) ; cave : #184 (nid d'une grotte sauvage) ; progress : #206 (palier de profondeur)
const EDITION_STATUSES = ['draft', 'active', 'closed'];
const EDITION_CATEGORIES = ['ordinary', 'event'];   // #168 : 'event' = édition événementielle (incubateur événementiel obligatoire)
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
const STAT_KEYS = ['hp', 'atk', 'def', 'shield', 'speed'];
const BESTIARY_MODES = ['auto', 'shown', 'hidden'];
const { facingOf } = require('./creatureFacing');   // #186 : côté vers lequel regarde l'illustration
const FIRSTDAY = require('./firstDaySpecies286');   // #286 : œuf des missions du premier du mois
const SPIRIT = require('./spiritSpecies292');   // #292 : type Esprit, œuf du Grimoire des voiles
const forage = require('./creatureForage');   // #170 : catalogue des régimes (données pures)
const DIETS = Object.keys(forage.DIETS);   // #177 / #170 : métadonnée descriptive, aucun nourrissage

/**
 * #163 — Types d'espèces (proposition du propriétaire du 24/12 : Roche, Feu, Nature, Eau, Cristal, Terre). Modèle
 * EXTENSIBLE (table `creature_types`, éditable dans le panel) et purement DESCRIPTIF : aucun combat, aucune table
 * d'affinités, aucun effet. Il sert au bestiaire et à la compatibilité configurable des incubateurs.
 */
const DEFAULT_TYPES = [
  { id: 'roche', icon: '🪨', color: '#9aa1ab', sort: 10, names: N('Roche', 'Rock', 'Rots', 'Roca') },
  { id: 'feu', icon: '🔥', color: '#e0612a', sort: 20, names: N('Feu', 'Fire', 'Vuur', 'Fuego') },
  { id: 'nature', icon: '🌿', color: '#5aa64a', sort: 30, names: N('Nature', 'Nature', 'Natuur', 'Naturaleza') },
  { id: 'eau', icon: '💧', color: '#3d8fd6', sort: 40, names: N('Eau', 'Water', 'Water', 'Agua') },
  { id: 'cristal', icon: '💎', color: '#9b7fe0', sort: 50, names: N('Cristal', 'Crystal', 'Kristal', 'Cristal') },
  { id: 'terre', icon: '🟤', color: '#a0703c', sort: 60, names: N('Terre', 'Earth', 'Aarde', 'Tierra') },
  ...FOSSIL.FOSSIL_TYPES_177,   // #177 : Glace, Foudre, Air (gamme initiale de 9 types, table toujours extensible)
  SPIRIT.TYPE_292,   // #292 : Esprit, dixième type, neutre
];
const TYPE_STATUSES = ['active', 'hidden'];
/** Type initial des espèces existantes (posé une seule fois par la décision #163, jamais par-dessus un choix du panel). */
const SPECIES_TYPES_163 = { lithor: 'roche', ambrelin: 'roche', taupyre: 'feu', opalisse: 'cristal', mousselin: 'nature' };
const MAX_BLOCKS_PER_SAVE = 500;

class CreatureError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}


/**
 * Réglages PROVISOIRES (propositions du propriétaire du 17/12, non définitives). Drop réel OFF.
 * fuelPerHour : unités de charbon par heure réellement chauffée ; reserveMax : réserve max (unités) ;
 * careExpired : 'slow' (vitesse × slowPct %) ou 'pause' ; sandboxTimeScale : horloge accélérée du BAC À SABLE seulement.
 */
const DEFAULT_SETTINGS = {
  // audience 'registered' : tous les comptes inscrits (décision du 17/12 16:27 — « pas lody-only ») ; 'preview' : seulement
  // les comptes ouverts par le drapeau `creatures`. epoch : incrémenté à chaque activation (curseurs remis à zéro, aucun rétro-drop).
  // materialId (#153) : matériau naturel ciblé — seul un bloc de ce matériau (nature tirée, jamais transmuté par une rune ni
  // détruit par une bombe) achevé d'un coup manuel peut cacher un œuf ; chancePerMillion devient alors la chance PAR bloc
  // de ce matériau. null = tous les blocs éligibles (comportement #135).
  // materialRarity (#153, GO du 24/12) : rareté du catalogue publié ciblée (ex. 'legendaire') — TOUS les matériaux naturels
  // de cette rareté comptent, en plus de materialId s'il est classé autrement (l'ensemble est l'union des deux).
  // editionIds (#177) : pool fossile — éditions (une par type) tirées par le MÊME jet ; vide = la seule editionId (#153).
  drop: { enabled: false, chancePerMillion: 0, maxPerPlayerPerEdition: 1, editionId: 'fondatrice', editionIds: [], audience: 'registered', epoch: 0, materialId: null, materialRarity: null },
  incubation: { durationHours: 24, fuelItem: 'charbon', fuelPerHour: 1, reserveMax: 24, careIntervalHours: 48, careExpired: 'slow', slowPct: 50, sandboxTimeScale: 24 },
  // #157 — incubateur du village constructible par tous (décision appliquée une fois ; OFF = bouton d'urgence du panel).
  // L'incubation des œufs PUBLICS reste fermée (drapeau `creatures`) jusqu'à la recette + GO du propriétaire.
  building: { enabled: false },
  // #157 — œuf expérimental du propriétaire (recette réelle, temps réel) : durée 2 h proposée (réglable 2–4 h), soin toutes
  // les 30 min et 45 min de chaleur par réserve pleine (4 charbon/h × 3) pour tester pause chaleur ET pause soin en 2 h.
  // careExpired = 'pause' : sans soin ou sans chaleur, l'œuf attend sans rien perdre.
  test: { durationHours: 2, careIntervalMinutes: 30, fuelPerHour: 4, reserveMax: 3, careExpired: 'pause', slowPct: 0 },
  // #157 — récompense de parrainage : 1 œuf de l'Édition des Parrains quand `referees` filleuls DISTINCTS ont atteint
  // `depth` m validés par le serveur (qualification persistante toutes saisons), une seule fois par parrain.
  referral: { enabled: false, referees: 5, depth: 100, minManualBlocks: 50, minAccountAgeHours: 24, editionId: 'parrains' },
  // #163 — premier œuf (source « starter », distincte de Lithor et du parrainage) : UNE fois par compte inscrit, par le minage
  // MANUEL validé (jamais l'Auto-Dig), sans palier de profondeur. Chance PROGRESSIVE par bloc éligible : base + pas × blocs
  // déjà comptés (par million), garantie au plus tard au bloc `guaranteeBlocks`. Comptes existants éligibles SANS attribution
  // automatique : le compteur part de la première sauvegarde après l'activation (epoch). Barème réversible, réglable au panel.
  starter: { enabled: false, editionId: 'premiers_pas', baseChancePerMillion: 3000, stepPerMillion: 300, guaranteeBlocks: 150, epoch: 0 },
  // #163 (GO du propriétaire du 24/12, correction « Diglings ») : nom collectif PROVISOIRE des créatures, centralisé et
  // renommable depuis le panel dans les 4 langues ; identifiants techniques, espèces et données inchangés (aucune migration)
  naming: { singular: { fr: 'Digling', en: 'Digling', nl: 'Digling', es: 'Digling' }, plural: { fr: 'Diglings', en: 'Diglings', nl: 'Diglings', es: 'Diglings' } },
  // #163 — compatibilité des incubateurs (id du catalogue du village → types acceptés ; '*' = universel). L'incubateur actuel
  // reste UNIVERSEL ; des incubateurs spécialisés pourront être ajoutés au catalogue du village plus tard (aucun imposé).
  compat: { incubateur: ['*'] },
  // #168 — cadeau de Noël 2026 : UN œuf de l'édition `editionId` par compte INSCRIT (clé d'émission `<key>:<id>`), déclenché
  // par le serveur sur une activité authentifiée (connexion, reprise, sauvegarde) dans la fenêtre [startsAt, endsAt[ (instants
  // UTC ; défaut = 25/12/2026 00:00 → 01/01/2027 00:00 Europe/Brussels, UTC+1 en hiver). `enabled` = interrupteur d'urgence du
  // panel : OFF n'attribue plus rien et ne retire JAMAIS un œuf déjà donné. Activé une fois par la décision #168.
  holiday: { enabled: false, editionId: 'noel_2026', key: 'holiday2026', startsAt: '2026-12-24T23:00:00.000Z', endsAt: '2026-12-31T23:00:00.000Z' },
  // #286 — œuf des missions du premier du mois (firstDayEgg.js) : premier jour, récurrence le 1er de chaque mois, mois exclus (YYYY-MM)
  firstDay: { enabled: false, firstDate: '2027-01-01', recurring: true, skipMonths: [] },
  // #185 — Diglings animés : 'test' = démonstration visuelle ouverte à tous (GO du 27/12/2026) et Diglings de recette, aucun autre Digling animé ;
  // 'public' = tous les Diglings illustrés (décision qualité du propriétaire, à venir) ; 'off' = images fixes, démonstration retirée
  anim: { mode: 'test' },
  // #206 — œufs de progression garantis (6 paliers de profondeur) : interrupteur d'urgence. Palier = `minDepth` de chaque édition,
  // durée = fiche de l'espèce. OFF n'attribue plus rien, ne retire rien ; rouvert, les paliers déjà atteints sont rattrapés.
  progress: { enabled: false },
  // #225 — œufs cachés (peu commun, rare, épique) : chance par bloc et garantie par rareté
  hidden: HIDDEN.DEFAULT_HIDDEN,
  // #215 — Résonances (cosmétiques) tirées à l'éclosion : parts par million, somme exacte 1 000 000 (95 / 4 / 0,9 / 0,1 %). Activé une fois
  // par la décision #215 ; OFF = toutes les éclosions suivantes sont Normales, les Résonances obtenues restent.
  resonance: { enabled: false, odds: { ...resonance.DEFAULT_ODDS } },
};
const AUDIENCES = ['registered', 'preview'];

/**
 * Talents de Lithor (#153, GO du propriétaire du 19/12 12:34 et 12:36) — DONNÉES PRÉPARÉES, aucun effet avant l'éclosion :
 *  - production : sécrétion d'« ambre lithique », ressource EXCLUSIVE persistante (catalogue générique des ressources #142,
 *    source « creatures ») destinée à de futures recettes (runes, potions) ; aucune recette ni aucun rendement définitif ;
 *    production effective seulement après éclosion ET une interface dédiée (moteur de production : lot créatures #135) ;
 *  - minage : +1 dégât ADDITIF par coup MANUEL sur un seul matériau (Pierre, réglable dans le catalogue), après éclosion ;
 *    jamais multiplié par les autres bonus, coup émoussé de la pioche (#71/#145) respecté ; aucun bonus PvP ni classement.
 * `active: false` tant que le moteur n'est pas branché (aucune créature réelle n'a éclos aujourd'hui).
 */
const LITHOR_TALENTS = {
  production: { id: 'secretion_ambre', active: false, resourceId: 'ambre_lithique',
    names: N('Sécrétion d\'ambre', 'Amber secretion', 'Barnsteenafscheiding', 'Secreción de ámbar'),
    descriptions: N('Une fois éclos, Lithor sécrète lentement par les cristaux de son dos une résine minérale qui durcit en ambre lithique.',
      'Once hatched, Lithor slowly secretes a mineral resin through the crystals on its back, which hardens into lithic amber.',
      'Eenmaal uitgekomen scheidt Lithor via de kristallen op zijn rug langzaam een minerale hars af die uithardt tot lithisch barnsteen.',
      'Una vez nacido, Lithor segrega lentamente por los cristales de su lomo una resina mineral que se endurece en ámbar lítico.'),
    resource: { id: 'ambre_lithique', icon: '🟠', rarity: 'legendaire', color: '#e0a030',
      names: N('Ambre lithique', 'Lithic amber', 'Lithisch barnsteen', 'Ámbar lítico'),
      descriptions: N('Résine minérale sécrétée par Lithor, tiède et lumineuse. Les anciens mineurs s\'en servaient pour graver des runes et préparer des élixirs.',
        'Mineral resin secreted by Lithor, warm and glowing. Ancient miners used it to engrave runes and brew elixirs.',
        'Minerale hars van Lithor, lauw en lichtgevend. Oude mijnwerkers graveerden er runen mee en brouwden er elixirs van.',
        'Resina mineral segregada por Lithor, tibia y luminosa. Los antiguos mineros la usaban para grabar runas y preparar elixires.') } },
  mining: { id: 'affinite_pierre', active: false, materialId: 'pierre', flatDamage: 1, manualOnly: true,
    names: N('Affinité minérale', 'Mineral affinity', 'Minerale affiniteit', 'Afinidad mineral'),
    descriptions: N('Une fois éclos, Lithor t\'aide à fendre la pierre : +1 dégât par coup manuel sur ce matériau.',
      'Once hatched, Lithor helps you split stone: +1 damage per manual hit on this material.',
      'Eenmaal uitgekomen helpt Lithor je steen te splijten: +1 schade per handmatige slag op dit materiaal.',
      'Una vez nacido, Lithor te ayuda a partir la piedra: +1 de daño por golpe manual en este material.') },
};

/**
 * #168 — talent EXCLUSIF de Niviko (descriptif ; le moteur est creatureExplore.js, périmètre « givre ») : expéditions
 * hivernales courtes vers deux destinations, une ressource exclusive rapportée par sortie réussie, quota journalier.
 */
const GIVRELUTIN_TALENTS = {
  exploration: { id: 'expedition_hivernale', active: true, scope: 'givre',
    names: N('Récolte hivernale', 'Winter gathering', 'Winterse verzameltocht', 'Recolección invernal'),
    descriptions: N('Seul Niviko sait trouver la Glace antique et les Éclats d\'étoile de Noël : envoie-le en courte récolte, 2 fois par jour.',
      'Only Niviko can find Ancient ice and Christmas star shards: send it on a short gathering trip, twice a day.',
      'Alleen Niviko vindt Oeroud ijs en Kerstster-scherven: stuur hem op een korte verzameltocht, 2 keer per dag.',
      'Solo Niviko sabe encontrar Hielo antiguo y Esquirlas de estrella de Navidad: envíalo a una recolección corta, 2 veces al día.') },
};

/**
 * Espèces. Lithor (proposition du propriétaire du 17/12 16:27) : espèce de l'Édition fondatrice, catalogue en BROUILLON
 * jusqu'à sa publication explicite (GO + note + visuels validés). Ambrelin (premier incrément) : conservé pour les œufs
 * de TEST déjà donnés en bac à sable, masqué. Consignes visuelles (anglais) : base de l'atelier d'icônes IA.
 */
const DEFAULT_SPECIES = [
  { id: 'lithor', rarity: 'legendaire', icon: '🦎', color: '#c98a2e', status: 'active', typeId: 'roche',
    names: N('Lithor', 'Lithor', 'Lithor', 'Lithor'),
    descriptions: N('Petit quadrupède minéral endormi au cœur de la roche. Des cristaux d\'ambre poussent sur son dos et ses yeux luisent dans le noir.',
      'A small mineral quadruped asleep deep in the rock. Amber crystals grow along its back and its eyes glow in the dark.',
      'Een kleine minerale viervoeter, diep in de rots ingeslapen. Op zijn rug groeien barnsteenkristallen en zijn ogen gloeien in het donker.',
      'Un pequeño cuadrúpedo mineral dormido en el corazón de la roca. Le crecen cristales de ámbar en el lomo y sus ojos brillan en la oscuridad.'),
    briefs: {
      creature: { subject: 'A small original mineral quadruped creature named Lithor, standing on four sturdy stone legs',
        details: 'Stocky rocky body made of grey-brown stone plates, a row of glowing amber crystals growing along its back, bright luminous amber eyes, short tail, friendly and curious look; an original creature, not resembling any existing franchise character.',
        palette: 'Palette: warm grey and brown stone, honey-amber crystals, soft golden glow in the eyes.' },
      egg: { subject: 'A fossilised stone egg of the same creature, standing upright',
        details: 'Oval egg of weathered grey-brown rock with fossil texture, crossed by thin glowing amber cracks, a few tiny amber crystal shards on its surface; same rock and amber materials as the reference creature.',
        palette: 'Palette: warm grey and brown stone, glowing honey-amber cracks.' },
    },
    stats: { hp: 140, atk: 12, def: 16, shield: 10, speed: 8 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [
        { id: 'eclat_ambre', names: N('Éclat d\'ambre', 'Amber shard', 'Barnsteenscherf', 'Esquirla de ámbar'), cost: 20, cooldownS: 30 },
        { id: 'charge_roche', names: N('Charge de roche', 'Rock charge', 'Rotsstoot', 'Carga de roca'), cost: 15, cooldownS: 20 },
      ],
      passive: [
        { id: 'carapace_minerale', names: N('Carapace minérale', 'Mineral shell', 'Minerale schaal', 'Caparazón mineral') },
        { id: 'coeur_ambre', names: N('Cœur d\'ambre', 'Amber heart', 'Barnstenen hart', 'Corazón de ámbar') },
      ],
    },
    variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'doree', weight: 5, names: N('Dorée', 'Golden', 'Goudkleurig', 'Dorada') }],
    incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 48, careExpired: 'slow', slowPct: 50 },
    talents: LITHOR_TALENTS },
  { id: 'ambrelin', rarity: 'legendaire', icon: '🦎', color: '#d98a1f', status: 'hidden', typeId: 'roche',
    names: N('Ambrelin', 'Ambrelin', 'Ambrelin', 'Ambrelín'),
    descriptions: N('Petite créature des temps anciens, endormie dans l\'ambre depuis des millénaires.',
      'A small creature from ancient times, asleep in amber for millennia.',
      'Een klein wezen uit oude tijden, al millennia in barnsteen ingeslapen.',
      'Pequeña criatura de tiempos antiguos, dormida en el ámbar desde hace milenios.'),
    stats: { hp: 120, atk: 14, def: 12, shield: 8, speed: 10 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [
        { id: 'eclat_ambre', names: N('Éclat d\'ambre', 'Amber shard', 'Barnsteenscherf', 'Esquirla de ámbar'), cost: 20, cooldownS: 30 },
        { id: 'griffe_fossile', names: N('Griffe fossile', 'Fossil claw', 'Fossielklauw', 'Garra fósil'), cost: 15, cooldownS: 20 },
      ],
      passive: [
        { id: 'peau_resine', names: N('Peau de résine', 'Resin skin', 'Harshuid', 'Piel de resina') },
        { id: 'memoire_ancienne', names: N('Mémoire ancienne', 'Ancient memory', 'Oud geheugen', 'Memoria antigua') },
      ],
    },
    variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'doree', weight: 5, names: N('Dorée', 'Golden', 'Goudkleurig', 'Dorada') }] },
  // #157 (GO du propriétaire du 21/12/2026, noms et design proposés par Claude) — récompense de parrainage : une petite taupe
  // de braise qui creuse aux côtés des mineurs. Paramètres d'incubation NORMAUX propres à l'espèce : PROPOSITION inactive
  // (l'incubation publique reste fermée jusqu'au GO du propriétaire).
  { id: 'taupyre', rarity: 'epique', icon: '🔥', color: '#e0612a', status: 'active', typeId: 'feu',
    names: N('Taupyre', 'Embermole', 'Gloeimol', 'Topascua'),
    descriptions: N('Petite taupe de braise qui creuse aux côtés des mineurs. Ses griffes rougeoient comme du charbon et sa fourrure sent la fumée tiède.',
      'A small ember mole that digs alongside miners. Its claws glow like coal and its fur smells of warm smoke.',
      'Een kleine gloeimol die naast mijnwerkers graaft. Zijn klauwen gloeien als steenkool en zijn vacht ruikt naar warme rook.',
      'Un pequeño topo de brasas que cava junto a los mineros. Sus garras brillan como el carbón y su pelaje huele a humo tibio.'),
    briefs: {
      creature: { subject: 'A small original ember mole creature named Embermole, sitting upright on its hind legs',
        details: 'Round chubby body with soft charcoal-black fur, a pointed pink-orange snout, tiny dark eyes, two large digging front paws whose claws glow like hot embers, small glowing orange cracks like cooling lava on its back, friendly and brave look; an original creature, not resembling any existing franchise character.',
        palette: 'Palette: charcoal black and dark grey fur, glowing ember orange and warm red claws and cracks, soft pink snout.' },
      egg: { subject: 'A fossilised egg of the same ember mole creature, standing upright',
        details: 'Oval egg of dark charcoal stone with a rough coal texture, crossed by thin glowing ember-orange cracks, a faint warm glow from inside; same charcoal and ember materials as the reference creature.',
        palette: 'Palette: charcoal black and dark grey stone, glowing ember orange cracks.' },
    },
    stats: { hp: 110, atk: 16, def: 10, shield: 6, speed: 14 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [
        { id: 'griffe_braise', names: N('Griffe de braise', 'Ember claw', 'Gloeiende klauw', 'Garra de brasa'), cost: 15, cooldownS: 20 },
        { id: 'tunnel_eclair', names: N('Tunnel éclair', 'Flash tunnel', 'Flitstunnel', 'Túnel relámpago'), cost: 20, cooldownS: 30 },
      ],
      passive: [
        { id: 'fourrure_fumee', names: N('Fourrure fumante', 'Smoky fur', 'Rokerige vacht', 'Pelaje humeante') },
        { id: 'flair_filon', names: N('Flair du filon', 'Vein sense', 'Adergevoel', 'Olfato de veta') },
      ],
    },
    variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'cendree', weight: 5, names: N('Cendrée', 'Ashen', 'Asgrauw', 'Cenicienta') }],
    incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } },
  // #157 — espèce de RECETTE du propriétaire, sans aucune source publique (ni drop, ni boutique, ni parrainage) : un pangolin
  // d'opale aux écailles irisées. Ses œufs sont marqués « test », jamais échangeables, sans effet sur le classement ni bonus.
  { id: 'opalisse', rarity: 'rare', icon: '🦔', color: '#7fc8d8', status: 'active', typeId: 'cristal', bestiary: 'hidden',
    names: N('Opalisse', 'Opaline', 'Opalijn', 'Opalina'),
    descriptions: N('Petit pangolin d\'opale aux écailles irisées, qui se roule en boule au moindre bruit. Créature de recette : elle ne se trouve nulle part en jeu.',
      'A small opal pangolin with iridescent scales that curls into a ball at the slightest noise. Test creature: it cannot be found anywhere in the game.',
      'Een klein opaalschubdier met iriserende schubben dat zich bij het minste geluid oprolt. Testwezen: het is nergens in het spel te vinden.',
      'Un pequeño pangolín de ópalo de escamas irisadas que se enrolla como una bola al menor ruido. Criatura de prueba: no se encuentra en ningún lugar del juego.'),
    briefs: {
      creature: { subject: 'A small original opal pangolin creature named Opaline, standing on four short legs',
        details: 'Compact rounded body covered with overlapping iridescent opal scales shimmering pale blue, mint and pink, a small cream-coloured face with big gentle dark eyes, a short curled tail made of scales, shy and curious look; an original creature, not resembling any existing franchise character.',
        palette: 'Palette: milky white opal with pale blue, mint green and soft pink iridescent reflections, cream face.' },
      egg: { subject: 'A fossilised egg of the same opal pangolin creature, standing upright',
        details: 'Oval egg of pale milky stone covered with small overlapping opal scale patterns, shimmering pale blue, mint and pink reflections, a few thin bright cracks; same opal materials as the reference creature.',
        palette: 'Palette: milky white opal with pale blue, mint green and soft pink iridescent reflections.' },
    },
    stats: { hp: 100, atk: 8, def: 18, shield: 14, speed: 9 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [{ id: 'boule_opale', names: N('Boule d\'opale', 'Opal roll', 'Opaalrol', 'Bola de ópalo'), cost: 15, cooldownS: 25 }],
      passive: [{ id: 'ecailles_irisees', names: N('Écailles irisées', 'Iridescent scales', 'Iriserende schubben', 'Escamas irisadas') }],
    },
    variants: [{ id: 'normal', weight: 1, names: N('Normal', 'Normal', 'Normaal', 'Normal') }],
    incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 12, careExpired: 'pause', slowPct: 0 } },
  // #163 (demande du propriétaire du 24/12, nom et design proposés par Claude) — espèce du PREMIER ŒUF, de type Nature : une
  // petite boule de mousse qui vit entre les racines, juste sous la surface. Commune, accessible à tous une fois par compte.
  { id: 'mousselin', rarity: 'commun', icon: '🌿', color: '#5aa64a', status: 'active', typeId: 'nature',
    names: N('Mousselin', 'Mossykin', 'Mousselin', 'Musgolín'),
    descriptions: N('Petite boule de mousse qui vit entre les racines, juste sous la surface. Des trèfles poussent sur son dos et il ronronne quand on creuse près de lui.',
      'A small ball of moss living among the roots just below the surface. Clovers grow on its back and it purrs when someone digs nearby.',
      'Een klein mosbolletje dat tussen de wortels leeft, net onder de oppervlakte. Op zijn rug groeien klavertjes en hij spint als er vlakbij gegraven wordt.',
      'Una pequeña bola de musgo que vive entre las raíces, justo bajo la superficie. Le crecen tréboles en el lomo y ronronea cuando alguien cava cerca.'),
    briefs: {
      creature: { subject: 'A small original round moss creature named Mossykin, sitting on four tiny stubby legs',
        details: 'Plump round body covered with soft bright green moss like a little cushion, three small clover leaves and one tiny mushroom sprouting on its back, a small light-brown face with big round amber eyes and a tiny smile, two short round ears, gentle and cheerful look; an original creature, not resembling any existing franchise character.',
        palette: 'Palette: fresh moss green and leaf green, warm light-brown face and legs, amber eyes, a touch of cream on the mushroom.' },
      egg: { subject: 'A small egg of the same moss creature, standing upright',
        details: 'Oval egg with a light-brown earthy shell partly covered with soft green moss patches, two tiny clover leaves and a small root curling around its base; same moss and earth materials as the reference creature.',
        palette: 'Palette: light earthy brown shell, fresh moss green patches, small clover leaves.' },
    },
    stats: { hp: 90, atk: 8, def: 10, shield: 8, speed: 12 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [{ id: 'roulade_mousse', names: N('Roulade moussue', 'Moss roll', 'Mosrol', 'Voltereta musgosa'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'racines_amies', names: N('Racines amies', 'Friendly roots', 'Vriendelijke wortels', 'Raíces amigas') }],
    },
    variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'fleurie', weight: 5, names: N('Fleurie', 'Blossoming', 'Bloeiend', 'Florida') }],
    incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 } },
  // #168 (GO du propriétaire du 25/12/2026, nom et design proposés) — Digling EXCLUSIF de Noël 2026, type Cristal : un petit
  // lutin des neiges né dans une géode de givre. Offert en ŒUF (incubation obligatoire) aux inscrits connectés du 25/12 au
  // 31/12/2026 (Bruxelles). Stats équilibrées d'une épique, sans aucun effet de combat ni de classement. Son talent unique
  // (expéditions hivernales courtes) est porté par creatureExplore.js (périmètre « givre » distinct de la recette #158).
  { id: 'givrelutin', rarity: 'epique', icon: '❄️', color: '#d94a4a', status: 'active', typeId: 'cristal',
    names: N('Niviko', 'Niviko', 'Niviko', 'Niviko'),
    descriptions: N('Petit lutin des neiges né dans une géode de givre la nuit de Noël. Ses grelots dorés tintent dès qu\'il flaire un trésor gelé.',
      'A little snow sprite born in a frost geode on Christmas night. Its golden bells jingle as soon as it sniffs out a frozen treasure.',
      'Een klein sneeuwelfje, op kerstnacht geboren in een geode van rijp. Zijn gouden belletjes rinkelen zodra hij een bevroren schat ruikt.',
      'Un pequeño duende de las nieves nacido en una geoda de escarcha la noche de Navidad. Sus cascabeles dorados tintinean en cuanto huele un tesoro helado.'),
    briefs: {
      creature: { subject: 'A small original snow sprite creature named Frostkin, standing on two short legs',
        details: 'Round fluffy snow-white body with tiny sparkling ice crystals in its fur, a small pointed crest of translucent festive red and fir-green ice crystals on top of its head like a little hood, a tiny golden bell on a red ribbon around its neck, big bright icy-blue eyes, rosy cheeks, two small round paws, cheerful and adorable festive look; an original creature, not resembling any existing franchise character.',
        palette: 'Palette: snow white, festive red, fir green, touches of warm gold, pale icy blue crystals.' },
      egg: { subject: 'A decorated Christmas egg of the same snow sprite creature, standing upright',
        details: 'Oval egg with a frosted snow-white shell sparkling with frost, wrapped by a festive red ribbon band with a small fir-green bow, tiny golden star and snowflake motifs painted on the shell, a few translucent icy blue crystals growing on top like frost; same snow, ice and festive materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: frosted snow white shell, festive red ribbon, fir green bow, warm gold stars, pale icy blue frost crystals.' },
    },
    stats: { hp: 100, atk: 10, def: 12, shield: 10, speed: 14 }, variancePct: 10, staminaMax: 100,
    skills: {
      active: [{ id: 'souffle_givre', names: N('Souffle de givre', 'Frost breath', 'Rijpadem', 'Aliento de escarcha'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'flair_hivernal', names: N('Flair hivernal', 'Winter sense', 'Wintergevoel', 'Olfato invernal') }],
    },
    variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'etoilee', weight: 5, names: N('Étoilée', 'Starry', 'Sterrig', 'Estrellada') }],
    // #168 (recette du propriétaire du 25/12/2026 11:53) : 2 h d'incubation RÉELLE cumulée (durée normale, pas un mode test),
    // charbon au tarif commun (1/h, réserve 4 = 2 h + marge, aucun charbon gaspillé), soin initial suffisant (24 h), pause
    // sans perte si froid ou sans soin, éclosion volontaire. Réglable au panel (fiche de l'espèce).
    incubation: { durationHours: 2, fuelPerHour: 1, reserveMax: 4, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 },
    talents: GIVRELUTIN_TALENTS },
  // #177 — 8 espèces fossiles originales (une par type hors Roche) : fiches en BROUILLON jusqu'à la décision #177
  ...FOSSIL.FOSSIL_SPECIES_177,
  // #184 — espèce exclusive de la grotte de recette : fiche en brouillon, aucune autre source
  ...CAVES_184.SPECIES,
  // #206 — 6 espèces communes des paliers de profondeur : fiches en brouillon jusqu'à la décision #206
  ...PROGRESS.PROGRESS_SPECIES_206,
  ...COMMON224.COMMON_SPECIES_224,
  // #225 — espèces peu communes, rares et épiques des « Œufs cachés », par lots : brouillon jusqu'à la décision du lot
  ...HIDDEN.SPECIES_225,
  // #286 — espèce des missions du premier du mois : brouillon jusqu'à la décision #286
  ...FIRSTDAY.SPECIES_286,
  // #292 — espèce de l'incantation du Grimoire des voiles : brouillon jusqu'à la décision #292
  ...SPIRIT.SPECIES_292,
];

/**
 * Édition fondatrice : proposition du propriétaire du 17/12 16:27 (20 = 10 minage / 4 classement / 3 VIP / 3 événement),
 * accessible dès 250 m (décision 16:28, seuil minimal inclus, pas un drop garanti). En brouillon : quotas, probabilité,
 * catalogue et visuels à valider dans le panel avant toute publication réelle.
 */
const EDITION_PROPOSAL = 'proposition du propriétaire 17/12 (#135)';
const DEFAULT_EDITIONS = [
  { id: 'fondatrice', speciesId: 'lithor', cap: 20, status: 'draft', minDepth: 250,
    names: N('Édition fondatrice', 'Founding edition', 'Stichtingseditie', 'Edición fundadora'),
    channels: { mining: 10, ranking: 4, vip: 3, event: 3, admin: 0 } },
  // #157 — Édition des Parrains : uniquement le canal « referral » (1 œuf par parrain, attribution idempotente) ; brouillon
  // jusqu'à la décision d'ouverture (fiche Taupyre publiée avec ses visuels).
  { id: 'parrains', speciesId: 'taupyre', cap: 1000, status: 'draft', minDepth: 0,
    names: N('Édition des Parrains', 'Sponsors\' edition', 'Peteneditie', 'Edición de los Padrinos'),
    channels: { referral: 1000 } },
  // #157 — Édition de recette : aucune source publique (tous quotas à 0, jamais active) ; seuls les œufs expérimentaux du
  // propriétaire (synthétiques, marqués test, numérotation séparée) y sont rattachés.
  { id: 'recette', speciesId: 'opalisse', cap: 0, status: 'closed', minDepth: 0,
    names: N('Recette', 'Test run', 'Testronde', 'Prueba'),
    channels: {} },
  // #163 — Premiers pas : édition OUVERTE (plafond très large, numérotation propre) du premier œuf, canal « starter » seulement ;
  // ne touche ni l'Édition fondatrice (20 Lithor) ni l'Édition des Parrains.
  { id: 'premiers_pas', speciesId: 'mousselin', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
    names: N('Premiers pas', 'First steps', 'Eerste stappen', 'Primeros pasos'),
    channels: { starter: 1_000_000 } },
  // #168 — Édition Noël 2026 : édition OUVERTE (aucune limite de population, numérotation propre), canal « event » seulement ;
  // ne touche aucune autre édition. Jamais redistribuée automatiquement à Noël 2027 (fenêtre et clé propres à 2026).
  // category 'event' (#168, 25/12) : œufs d'ÉDITION ÉVÉNEMENTIELLE → incubateur événementiel obligatoire (voir eggClass).
  { id: 'noel_2026', speciesId: 'givrelutin', cap: 1_000_000, status: 'draft', minDepth: 0, open: true, category: 'event',
    names: N('Édition Noël 2026', 'Christmas 2026 edition', 'Kersteditie 2026', 'Edición Navidad 2026'),
    channels: { event: 1_000_000 } },
  // #177 — 8 éditions fossiles limitées (20 œufs, canal minage, 250 m), brouillon jusqu'à la décision #177
  ...FOSSIL.FOSSIL_EDITIONS_177,
  ...CAVES_184.EDITIONS,
  ...PROGRESS.PROGRESS_EDITIONS_206,
  ...COMMON224.COMMON_EDITIONS_224,
  ...HIDDEN.EDITIONS_225,   // #225 : œufs cachés
  ...FIRSTDAY.EDITIONS_286,   // #286 : missions du premier du mois
  ...SPIRIT.EDITIONS_292,   // #292 : Grimoire des voiles
];

const OWNER_DECISIONS = [
  { id: 'issue135-creatures-private-owner-2026-12-17',
    note: 'GO du propriétaire du 17/12/2026 (#135) : recette isolée avec données synthétiques (bac à sable du compte propriétaire), drop réel OFF jusqu\'à l\'arbitrage plafond/probabilité et la validation des visuels' },
  { id: 'issue153-founding-eggs-open-2026-12-19', kind: 'founding153' },
  // #139 (correction du propriétaire du 20/12/2026 13:06) : plus aucune avant-première visible côté joueur, compte du
  // propriétaire compris. Le ciblage privé résiduel (lody seul, bac à sable « créatures ») est refermé : drapeau → OFF,
  // listes vidées. Le drop RÉEL de l'Édition fondatrice (#153, public « registered », réglé hors drapeau) continue pour
  // tous ; l'incubation (non autorisée) reste inaccessible. Aucune donnée supprimée (bacs à sable conservés, panel).
  { id: 'issue139-creatures-preview-off-2026-12-20', kind: 'previewOff139',
    note: 'Correction du propriétaire du 20/12/2026 (#139) : avant-premières retirées de l\'expérience joueur, compte propriétaire compris ; ciblage privé résiduel refermé, drop réel #153 inchangé, incubation non autorisée' },
  { id: 'issue157-incubator-referral-test-2026-12-21', kind: 'incubator157' },
  { id: 'issue163-starter-egg-types-2026-12-24', kind: 'starter163' },
  { id: 'issue153-legendary-materials-2026-12-24', kind: 'legendary153' },
  // #157 — GO du propriétaire du 24/12/2026 (commentaires 8035051389, 8035413963, 8036540867) après l'éclosion réussie de
  // l'œuf de recette : incubation PUBLIQUE ouverte (drapeau `creatures` → public, tous les inscrits, incubateur du village et
  // charbon de l'inventaire réels), paramètres normaux de chaque espèce. Appliquée une fois, seulement si le drapeau est OFF
  // par décision (jamais après un OFF manuel du panel). Exploration, combats et reproduction publics : NON ouverts.
  { id: 'issue168-holiday-egg-2026-12-25', kind: 'holiday168' },
  { id: 'issue168-niviko-name-2026-12-25', kind: 'niviko168' },
  { id: 'issue168-event-incubator-2h-2026-12-25', kind: 'eventInc168' },
  { id: 'issue177-fossil-pool-2026-12-25', kind: 'fossil177' },
  { id: 'issue206-progress-eggs-2026-12-27', kind: 'progress206',
    note: 'Demande du propriétaire du 27/12/2026 (#206) : six œufs communs garantis à 50, 100, 200, 400, 750 et 1 000 m, une fois par compte, rattrapage des paliers déjà atteints ; bêta réelle pour tous' },
  { id: 'issue224-common-types-2026-12-28', kind: 'progress224',
    note: 'GO du propriétaire du 28/12/2026 (#224) : trois derniers types communs garantis à 150 m (Glace, carnivore généraliste), 300 m (Air) et 600 m (Foudre), une fois par compte, rattrapage des paliers déjà atteints ; bêta réelle pour tous' },
  { id: 'issue225-hidden-eggs-lot1-2026-12-28', kind: 'hidden225', lot: 1,
    note: 'Demande du propriétaire du 28/12/2026 (#225 et complément du 28/12 17:13) : œufs cachés sous les blocs ordinaires, lot 1 — six espèces peu communes et vraie source d\'Opalisse (Cristal, rare) ; une fois par compte et par espèce, tirage fossile inchangé ; bêta réelle pour tous' },
  { id: 'issue225-hidden-eggs-lot2-2026-12-28', kind: 'hidden225', lot: 2,
    note: 'Demande du propriétaire du 28/12/2026 (#225) : œufs cachés, lot 2 — trois espèces peu communes (Glace, Foudre, Cristal) et trois rares (Roche, Nature, Eau) ; mêmes chances et garanties, une fois par compte et par espèce, tirage fossile inchangé ; bêta réelle pour tous' },
  { id: 'issue225-hidden-eggs-lot3-2026-12-29', kind: 'hidden225', lot: 3,
    note: 'Demande du propriétaire du 28/12/2026 (#225) : œufs cachés, lot 3 — cinq espèces rares (Feu, Terre, Glace, Foudre, Air) ; mêmes chances et garanties, une fois par compte et par espèce, tirage fossile inchangé ; bêta réelle pour tous' },
  { id: 'issue225-hidden-eggs-lot4-2026-12-29', kind: 'hidden225', lot: 4,
    note: 'Demande du propriétaire du 28/12/2026 (#225) : œufs cachés, lot 4 — six espèces épiques (Nature, Eau, Terre, Glace, Foudre, Air) ; chance 0,1 % et garantie au 2 000e bloc comme prévu au lot 1, une fois par compte et par espèce, tirage fossile inchangé ; bêta réelle pour tous' },
  { id: 'issue262-hidden-eggs-lot5-2026-12-31', kind: 'hidden225', lot: 5,
    note: 'GO du propriétaire du 29/12/2026 (#262) : œufs cachés, de 24 à 30 — trois épiques permanents (Roche, Feu, Cristal), deux rares (Eau, Air) et un peu commun (Foudre) ; chances et garanties par rareté inchangées, une fois par compte et par espèce, tirage fossile inchangé ; bêta réelle pour tous' },
  { id: 'issue286-first-day-egg-2026-12-31', kind: 'firstDay286',
    note: 'GO du propriétaire du 31/12/2026 (#286) : œuf exclusif pour qui termine toutes ses missions du jour le 01/01/2027 (Bruxelles), puis le 1er de chaque mois dès février, une seule fois par compte ; aucun quota' },
  { id: 'issue292-spirit-egg-2026-12-31', kind: 'spirit292',
    note: 'GO du propriétaire du 31/12/2026 (#292) : type Esprit et son premier Digling, œuf unique par compte obtenu par l\'incantation du Grimoire des voiles ; aucun quota' },
  { id: 'issue157-public-incubation-2026-12-24', kind: 'publicIncubation157',
    note: 'GO du propriétaire du 24/12/2026 (#157, commentaire 8035051389) : éclosion de recette validée, verrou levé — incubation publique des œufs pour tous les inscrits (paramètres normaux par espèce) ; exploration publique non ouverte' },
  { id: 'issue170-species-diets-2026-12-26', kind: 'diets170',
    note: 'Ticket #170 du propriétaire (25/12/2026) : régime propre à chaque espèce — associations proposées pour recette, réglables dans la fiche ; descriptif (ni faim, ni nourrissage, ni bonus)' },
  { id: 'issue216-incubation-24h-2026-12-27', kind: 'durations216',
    note: 'GO du propriétaire du 27/12/2026 (#216) : 24 h d\'incubation au plus (48 h au plus pour un œuf d\'événement défini), œufs en cours raccourcis sans perte ; incubateur ordinaire à plusieurs emplacements' },
  { id: 'issue215-resonances-2026-12-28', kind: 'resonance215',
    note: 'GO du propriétaire du 27/12/2026 (#215) : Résonances cosmétiques à l\'éclosion des œufs trouvés en minant et des œufs de grottes (95 / 4 / 0,9 / 0,1 %), aucune rétroattribution, aucun bonus' },
  { id: 'issue277-gathering-text-2026-12-31', kind: 'gatheringText277',
    note: 'GO du propriétaire du 30/12/2026 (#277) : « expédition » devient « récolte » dans la fiche de Niviko (textes seuls, sauf s\'ils ont été réécrits au panel) ; aucune règle modifiée' },
  { id: 'issue230-retire-owner-test-creature-2026-12-29', kind: 'retireTest230',
    note: 'GO du propriétaire du 28/12/2026 (#230) : retirer de son espace l\'individu d\'essai Opalisse (archivé, jamais supprimé) ; espèce, vrais Diglings, stocks, journaux et essais publics inchangés' },
];
const OWNER_ACCOUNT_ID = 1;   // compte du propriétaire (#131 : lody = ID 1)

/**
 * #153 — ouverture de la découverte de l'Édition fondatrice (GO du propriétaire du 19/12 12:25, compléments 12:34 et 12:36) :
 * 20 œufs disponibles par le minage MANUEL (remplace 10/4/3/3 pour cette édition uniquement, seulement si aucun œuf n'a été
 * attribué), seuil 250 m inclus, max 1 par joueur, matériau ciblé `diamant` (audit 19/12 : gemme légendaire naturelle la plus
 * rare disponible dès 250 m), chance 10 % par diamant éligible, fiche Lithor publiée avec ses deux visuels définitifs
 * (atelier d'icônes, une image par appel, créature puis œuf), talents préparés (inactifs avant éclosion).
 * Appliquée UNE fois au démarrage (admin_config_decisions) ; jamais rejouée après un OFF du panel.
 */
const FOUNDING_153 = {
  id: 'issue153-founding-eggs-open-2026-12-19',
  note: 'GO du propriétaire du 19/12/2026 (#153) : découverte de l\'Édition fondatrice ouverte avant S52 — 20 œufs minage, 1 par joueur, 250 m, diamant, 10 %',
  editionId: 'fondatrice', speciesId: 'lithor', cap: 20, channels: { mining: 20, ranking: 0, vip: 0, event: 0, admin: 0 },
  drop: { materialId: 'diamant', chancePerMillion: 100_000, maxPerPlayerPerEdition: 1, audience: 'registered' },
  visuals: { dir: 'art/creatures/lithor', creature: { target: 'creature:lithor', sha: 'f7b646c48b54d846', file: 'creature-f7b646c48b54d846.webp' },
    egg: { target: 'creature:lithor/oeuf', sha: 'b1210bef9741a00b', file: 'oeuf-b1210bef9741a00b.webp' } },
};

/**
 * #153 — GO prioritaire du propriétaire du 24/12/2026 (commentaire 8034480017) : le déclencheur « diamant seul » de l'œuf
 * fondateur devient TOUS les matériaux de rareté légendaire du catalogue (diamant conservé même s'il était reclassé), 10 %
 * par bloc éligible inchangé ; palier 250 m, quota 20, 1 par joueur, exclusions Auto-Dig/bombes/runes inchangés.
 * Appliquée une fois, seulement si le panel n'a pas changé le matériau depuis #153 (diamant seul, sans rareté).
 */
const LEGENDARY_153 = {
  id: 'issue153-legendary-materials-2026-12-24',
  note: 'GO prioritaire du propriétaire du 24/12/2026 (#153) : œuf fondateur — tous les matériaux légendaires du catalogue + diamant, 10 % par bloc, 250 m, 20 œufs, 1 par joueur',
  from: { materialId: 'diamant', materialRarity: null },
  drop: { materialId: 'diamant', materialRarity: 'legendaire' },
};

/**
 * #157 — GO du propriétaire du 21/12/2026 (ticket + complément 11:24) : incubateur constructible par tous dès la maison
 * niveau 1, récompense de parrainage (1 œuf Taupyre de l'Édition des Parrains pour 5 filleuls distincts à 100 m validés),
 * œuf expérimental Opalisse attribuable une fois via le panel au compte du propriétaire pour la recette. Visuels IA
 * (#154 : une image par appel, créature puis œuf) versionnés dans art/creatures/<espèce>/ et importés dans l'atelier.
 * L'incubation des œufs PUBLICS reste fermée (drapeau `creatures` inchangé) jusqu'à la recette + GO explicite.
 */
const INCUBATOR_157 = {
  id: 'issue157-incubator-referral-test-2026-12-21',
  note: 'GO du propriétaire du 21/12/2026 (#157) : incubateur ouvert à tous, récompense de parrainage 5 filleuls à 100 m, œuf expérimental de recette (compte propriétaire) ; incubation publique fermée',
  species: [
    { speciesId: 'taupyre', visuals: { dir: 'art/creatures/taupyre', creature: { target: 'creature:taupyre', sha: '26d0fcff0b90c3eb', file: 'creature-26d0fcff0b90c3eb.webp' },
      egg: { target: 'creature:taupyre/oeuf', sha: 'eeee14ca68093c80', file: 'oeuf-eeee14ca68093c80.webp' } } },
    { speciesId: 'opalisse', visuals: { dir: 'art/creatures/opalisse', creature: { target: 'creature:opalisse', sha: '80a45d778758774b', file: 'creature-80a45d778758774b.webp' },
      egg: { target: 'creature:opalisse/oeuf', sha: '330cfbe8765fc530', file: 'oeuf-330cfbe8765fc530.webp' } } },
  ],
  referralEdition: 'parrains',
};
/**
 * #163 — demande du propriétaire du 24/12/2026 (ticket #163 : « GO développement/déploiement actif après tests pour
 * découverte ») : premier œuf accessible à tous les inscrits (source starter, une fois par compte), types d'espèces,
 * compatibilité des incubateurs (l'actuel reste universel), bestiaire, numéro public individuel. Visuels du Mousselin (#154 :
 * une image par appel, créature puis œuf) versionnés dans art/creatures/mousselin/. L'incubation PUBLIQUE reste fermée.
 */
const STARTER_163 = {
  id: 'issue163-starter-egg-types-2026-12-24',
  note: 'Demande du propriétaire du 24/12/2026 (#163) : premier œuf accessible à tous (une fois par compte, chance progressive, garantie), types, bestiaire ; incubation publique fermée',
  speciesId: 'mousselin', editionId: 'premiers_pas',
  visuals: { dir: 'art/creatures/mousselin', creature: { target: 'creature:mousselin', sha: '8bdab4a562d29c63', file: 'creature-8bdab4a562d29c63.webp' },
    egg: { target: 'creature:mousselin/oeuf', sha: 'aa153d3bf339de6c', file: 'oeuf-aa153d3bf339de6c.webp' } },
};

/**
 * #168 — GO du propriétaire du 25/12/2026 (ticket #168 + rectificatif 10:03 « il faut l'incubation ») : œuf EXCLUSIF de Noël
 * (Niviko, édition Noël 2026, canal « event ») offert UNE fois à chaque compte inscrit actif du 25/12 00:00 au 01/01/2027
 * 00:00 (Bruxelles) ; incubation obligatoire (incubateur universel #157) ; visuels IA (#154) versionnés dans
 * art/creatures/givrelutin/. Appliquée une fois : fiche publiée et édition activée depuis le brouillon seulement, cadeau
 * activé seulement s'il ne l'a jamais été (un OFF du panel n'est jamais rejoué), puis réconciliation rétroactive prouvée.
 */
const HOLIDAY_168 = {
  id: 'issue168-holiday-egg-2026-12-25',
  note: 'GO du propriétaire du 25/12/2026 (#168) : œuf exclusif Niviko offert une fois par compte inscrit actif du 25/12 au 31/12/2026 (Bruxelles), incubation obligatoire',
  speciesId: 'givrelutin', editionId: 'noel_2026',
  visuals: { dir: 'art/creatures/givrelutin', creature: { target: 'creature:givrelutin', sha: 'edba2ebba5479b83', file: 'creature-edba2ebba5479b83.webp' },
    egg: { target: 'creature:givrelutin/oeuf', sha: '5f6208d3d005ab9b', file: 'oeuf-5f6208d3d005ab9b.webp' } },
};

/** Compte autorisé à recevoir l'œuf expérimental (#157 : « compte lody, vérifier identité ») : ID ET pseudo vérifiés. */
const TEST_ACCOUNT = { id: OWNER_ACCOUNT_ID, username: 'lody' };
const TEST_EDITION = 'recette';

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  require('./firstDayEgg').init();   // #286
  conn().exec(`
    CREATE TABLE IF NOT EXISTS creature_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS creature_species (
      id           TEXT PRIMARY KEY,
      status       TEXT NOT NULL DEFAULT 'active',
      rarity       TEXT NOT NULL,
      icon         TEXT,
      color        TEXT,
      image        TEXT,
      names        TEXT NOT NULL,
      descriptions TEXT,
      def          TEXT NOT NULL,
      updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by   TEXT
    );
    CREATE TABLE IF NOT EXISTS creature_editions (
      id         TEXT PRIMARY KEY,
      species_id TEXT NOT NULL,
      cap        INTEGER NOT NULL CHECK (cap >= 0),
      status     TEXT NOT NULL DEFAULT 'draft',
      names      TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS creature_edition_channels (
      edition_id TEXT    NOT NULL,
      channel    TEXT    NOT NULL,
      quota      INTEGER NOT NULL CHECK (quota >= 0),
      issued     INTEGER NOT NULL DEFAULT 0 CHECK (issued >= 0 AND issued <= quota),
      PRIMARY KEY (edition_id, channel)
    );
    CREATE TABLE IF NOT EXISTS creature_eggs (
      uuid          TEXT PRIMARY KEY,
      scope         TEXT    NOT NULL CHECK (scope IN ('real', 'sandbox')),
      synthetic     INTEGER NOT NULL DEFAULT 0,
      edition_id    TEXT    NOT NULL,
      species_id    TEXT    NOT NULL,
      serial        INTEGER NOT NULL,
      channel       TEXT    NOT NULL,
      owner_id      INTEGER NOT NULL,
      original_owner_id INTEGER NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'incubating', 'hatched')),
      mint_key      TEXT,
      provenance    TEXT,
      found_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      hatched_at    TEXT,
      creature_uuid TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_eggs_serial ON creature_eggs (scope, synthetic, edition_id, serial);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_eggs_mint ON creature_eggs (scope, mint_key) WHERE mint_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_creature_eggs_owner ON creature_eggs (scope, owner_id);
    CREATE TABLE IF NOT EXISTS creature_incubations (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      scope         TEXT    NOT NULL,
      user_id       INTEGER NOT NULL,
      egg_uuid      TEXT    NOT NULL,
      building_id   INTEGER NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done')),
      started_ms    INTEGER NOT NULL,
      last_tick_ms  INTEGER NOT NULL,
      last_care_ms  INTEGER NOT NULL,
      progress_ms   INTEGER NOT NULL DEFAULT 0,
      fuel_milli    INTEGER NOT NULL DEFAULT 0 CHECK (fuel_milli >= 0),
      fuel_loaded   INTEGER NOT NULL DEFAULT 0,
      cares         INTEGER NOT NULL DEFAULT 0,
      params        TEXT    NOT NULL,
      finished_ms   INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_inc_egg ON creature_incubations (egg_uuid);
    CREATE TABLE IF NOT EXISTS creature_incubator_heat (
      scope       TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      building_id INTEGER NOT NULL,
      fuel_milli  INTEGER NOT NULL DEFAULT 0 CHECK (fuel_milli >= 0),
      PRIMARY KEY (scope, user_id, building_id)
    );
    CREATE TABLE IF NOT EXISTS creatures (
      uuid          TEXT PRIMARY KEY,
      scope         TEXT    NOT NULL,
      synthetic     INTEGER NOT NULL DEFAULT 0,
      egg_uuid      TEXT    NOT NULL UNIQUE,
      edition_id    TEXT    NOT NULL,
      species_id    TEXT    NOT NULL,
      serial        INTEGER NOT NULL,
      owner_id      INTEGER NOT NULL,
      original_owner_id INTEGER NOT NULL,
      sex           TEXT    NOT NULL CHECK (sex IN ('m', 'f')),
      rarity        TEXT    NOT NULL,
      variant       TEXT    NOT NULL,
      birth_stats   TEXT    NOT NULL,
      skills        TEXT    NOT NULL,
      level         INTEGER NOT NULL DEFAULT 1,
      xp            INTEGER NOT NULL DEFAULT 0,
      stamina       INTEGER NOT NULL,
      stamina_max   INTEGER NOT NULL,
      nickname      TEXT,
      hatched_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_creatures_owner ON creatures (scope, owner_id);
    CREATE TRIGGER IF NOT EXISTS trg_creatures_immutable BEFORE UPDATE OF uuid, egg_uuid, edition_id, species_id, serial, original_owner_id, sex, rarity, variant, birth_stats, skills, hatched_at ON creatures
      BEGIN SELECT RAISE(ABORT, 'Identité d''une créature immuable (#135)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creatures_real_no_delete BEFORE DELETE ON creatures WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Créature réelle : jamais supprimée (#135)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_eggs_real_no_delete BEFORE DELETE ON creature_eggs WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Œuf réel : jamais supprimé (#135)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_eggs_immutable BEFORE UPDATE OF uuid, scope, synthetic, edition_id, species_id, serial, channel, original_owner_id, mint_key, provenance, found_at ON creature_eggs
      BEGIN SELECT RAISE(ABORT, 'Identité d''un œuf immuable (#135)'); END;
    CREATE TABLE IF NOT EXISTS creature_ops (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      kind       TEXT    NOT NULL,
      request_id TEXT    NOT NULL,
      egg_uuid   TEXT,
      payload    TEXT,
      result     TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_ops_req ON creature_ops (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_creature_ops_egg ON creature_ops (egg_uuid, id);
    CREATE TRIGGER IF NOT EXISTS trg_creature_ops_no_update BEFORE UPDATE ON creature_ops
      BEGIN SELECT RAISE(ABORT, 'creature_ops est en ajout seul (#135)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_ops_real_no_delete BEFORE DELETE ON creature_ops WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel des créatures en ajout seul (#135)'); END;
    CREATE TABLE IF NOT EXISTS creature_cursors (
      user_id     INTEGER PRIMARY KEY,
      last_manual INTEGER NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS creature_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_creature_audit_no_update BEFORE UPDATE ON creature_audit
      BEGIN SELECT RAISE(ABORT, 'creature_audit est en ajout seul (#135)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_audit_no_delete BEFORE DELETE ON creature_audit
      BEGIN SELECT RAISE(ABORT, 'creature_audit est en ajout seul (#135)'); END;
  `);
  // Ajouts du 17/12 (décisions 16:27 → 17:17) : colonnes ajoutées seulement (idempotent, aucune donnée réécrite)
  const addCol = (t, col, ddl) => {
    if (!conn().prepare(`PRAGMA table_info(${t})`).all().some(c => c.name === col)) conn().exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${ddl}`);
  };
  addCol('creature_editions', 'category', 'TEXT');                         // #168 : 'event' = œufs d'édition événementielle (sinon ordinaire)
  addCol('creature_species', 'egg_image', 'TEXT');                         // visuel de l'œuf (brouillon)
  addCol('creature_species', 'briefs', 'TEXT');                            // consignes visuelles créature / œuf (atelier IA)
  addCol('creature_species', 'catalog_status', "TEXT NOT NULL DEFAULT 'draft'");   // draft | published
  addCol('creature_species', 'published', 'TEXT');                         // fiche publiée (instantané figé à la publication)
  addCol('creature_species', 'published_at', 'TEXT');
  addCol('creature_species', 'published_by', 'TEXT');
  addCol('creature_editions', 'min_depth', 'INTEGER NOT NULL DEFAULT 0');  // palier de profondeur validée (m, inclus)
  addCol('creature_cursors', 'last_hand', 'INTEGER');                      // blocs finis d'un coup MANUEL (compteur de saison)
  addCol('creature_cursors', 'last_depth', 'INTEGER');                     // profondeur validée de la saison au dernier passage
  addCol('creature_cursors', 'season_id', 'INTEGER');
  addCol('creature_cursors', 'epoch', 'INTEGER');                          // activation du drop à laquelle le curseur appartient
  addCol('creature_cursors', 'last_types', 'TEXT');                        // #244 : relevé par type au dernier passage (étiquette du bloc source, jamais un tirage)
  addCol('creature_eggs', 'seen_at', 'TEXT');                              // fenêtre de découverte vue par le joueur
  // #153 (19/12) : matériau ciblé — curseurs par matériau (coups finaux manuels du client, blocs validés du serveur)
  addCol('creature_cursors', 'mat_id', 'TEXT');
  addCol('creature_cursors', 'last_mat_hand', 'INTEGER');
  addCol('creature_cursors', 'last_mat_valid', 'INTEGER');
  addCol('creature_cursors', 'last_rage_id', 'INTEGER');                   // #177 : dernière destruction de Rage examinée
  // #157 (21/12) : œuf/créature expérimental du propriétaire (marqué test) et retrait SANS suppression (recette répétable)
  addCol('creature_eggs', 'test', 'INTEGER NOT NULL DEFAULT 0');
  addCol('creature_eggs', 'retired_at', 'TEXT');
  addCol('creature_eggs', 'retired_by', 'TEXT');
  addCol('creatures', 'test', 'INTEGER NOT NULL DEFAULT 0');
  addCol('creatures', 'retired_at', 'TEXT');
  addCol('creature_incubations', 'retired_at', 'TEXT');
  addCol('creature_incubations', 'ready_read_at', 'TEXT');                  // #191 : avis « prêt à éclore » lu dans la cloche
  _migrateSlots(addCol);                                                    // #216 : plusieurs emplacements par incubateur
  // #163 (24/12) : types d'espèces (descriptifs), numéro public individuel des créatures (#0001…), premier œuf
  addCol('creature_species', 'type_id', 'TEXT');
  addCol('creatures', 'public_no', 'INTEGER');
  addCol('creatures', 'resonance', 'TEXT');                                 // #215 : NULL = éclos avant #215 (Normal), jamais réécrit
  conn().exec(`CREATE TRIGGER IF NOT EXISTS trg_creatures_resonance_immutable BEFORE UPDATE OF resonance ON creatures
    BEGIN SELECT RAISE(ABORT, 'Résonance d''un Digling immuable (#215)'); END;`);
  conn().exec(`
    CREATE TABLE IF NOT EXISTS creature_types (
      id         TEXT PRIMARY KEY,
      status     TEXT NOT NULL DEFAULT 'active',
      icon       TEXT,
      color      TEXT,
      sort       INTEGER NOT NULL DEFAULT 100,
      names      TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creatures_public_no ON creatures (public_no) WHERE public_no IS NOT NULL;
    CREATE TABLE IF NOT EXISTS creature_public_counter (
      id   INTEGER PRIMARY KEY CHECK (id = 1),
      last INTEGER NOT NULL DEFAULT 0 CHECK (last >= 0)
    );
    CREATE TRIGGER IF NOT EXISTS trg_creature_public_counter_up BEFORE UPDATE ON creature_public_counter WHEN new.last < old.last
      BEGIN SELECT RAISE(ABORT, 'Numéro public jamais réutilisé (#163)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creatures_public_no_immutable BEFORE UPDATE OF public_no ON creatures WHEN old.public_no IS NOT NULL
      BEGIN SELECT RAISE(ABORT, 'Numéro public d''une créature immuable (#163)'); END;
    CREATE TABLE IF NOT EXISTS creature_depth_records (
      user_id    INTEGER PRIMARY KEY,
      depth      INTEGER NOT NULL CHECK (depth >= 0),
      season_id  INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TRIGGER IF NOT EXISTS trg_creature_depth_records_up BEFORE UPDATE ON creature_depth_records WHEN new.depth < old.depth
      BEGIN SELECT RAISE(ABORT, 'Record de profondeur jamais abaissé (#206)'); END;
    -- #225 : curseur du tirage des œufs cachés (pity = blocs éligibles depuis le dernier œuf de chaque rareté)
    CREATE TABLE IF NOT EXISTS creature_hidden_cursors (
      user_id       INTEGER PRIMARY KEY,
      epoch         INTEGER NOT NULL,
      last_manual   INTEGER NOT NULL,
      last_ordinary INTEGER,
      last_fossil   INTEGER,
      last_depth    INTEGER NOT NULL DEFAULT 0,
      season_id     INTEGER,
      pity          TEXT NOT NULL DEFAULT '{}',
      blocks        INTEGER NOT NULL DEFAULT 0,
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS creature_starter_cursors (
      user_id     INTEGER PRIMARY KEY,
      epoch       INTEGER NOT NULL,
      last_manual INTEGER NOT NULL,
      last_hand   INTEGER,
      season_id   INTEGER,
      blocks      INTEGER NOT NULL DEFAULT 0 CHECK (blocks >= 0),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  if (!conn().prepare('PRAGMA table_info(creature_hidden_cursors)').all().some(c => c.name === 'last_types')) conn().exec('ALTER TABLE creature_hidden_cursors ADD COLUMN last_types TEXT');   // #244
  conn().prepare('INSERT OR IGNORE INTO creature_public_counter (id, last) VALUES (1, 0)').run();
  const insT = conn().prepare("INSERT OR IGNORE INTO creature_types (id, icon, color, sort, names, updated_by) VALUES (?, ?, ?, ?, ?, 'types initiaux #163')");
  for (const t of DEFAULT_TYPES) insT.run(t.id, t.icon, t.color, t.sort, JSON.stringify(t.names));
  _backfillPublicNumbers();
  conn().prepare('INSERT OR IGNORE INTO creature_settings (id, data, updated_by) VALUES (1, ?, ?)').run(JSON.stringify(DEFAULT_SETTINGS), 'réglages initiaux #135');
  const insS = conn().prepare(`INSERT OR IGNORE INTO creature_species (id, status, rarity, icon, color, names, descriptions, def, briefs, type_id, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'espèce initiale #135')`);
  for (const s of DEFAULT_SPECIES) {
    insS.run(s.id, s.status, s.rarity, s.icon, s.color, JSON.stringify(s.names), JSON.stringify(s.descriptions), JSON.stringify(_speciesDef(s)), s.briefs ? JSON.stringify(s.briefs) : null, s.typeId ?? null);
  }
  const insE = conn().prepare(`INSERT OR IGNORE INTO creature_editions (id, species_id, cap, status, names, min_depth, category, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const insC = conn().prepare('INSERT OR IGNORE INTO creature_edition_channels (edition_id, channel, quota) VALUES (?, ?, ?)');
  for (const e of DEFAULT_EDITIONS) {
    insE.run(e.id, e.speciesId, e.cap, e.status, JSON.stringify(e.names), e.minDepth ?? 0, e.category ?? null, EDITION_PROPOSAL);
    for (const ch of CHANNELS) insC.run(e.id, ch, e.channels[ch] ?? 0);
  }
  _applyEditionProposal();
  try { monuments.registerResourceSource('creatures', talentResources); } catch (_) { /* déjà enregistrée */ }
  previews.registerSandboxHook(KEY, { count: uid => _sandboxRows(uid, 'count'), reset: uid => _sandboxRows(uid, 'delete') });
  // #157 : l'incubateur se construit pour de vrai dès que le bâtiment est ouvert à tous (réglage `building.enabled`, décision
  // du 21/12) — l'incubation des œufs publics, elle, reste fermée tant que le drapeau `creatures` n'est pas public.
  try { require('./village').registerKindGate('incubator', uid => settings().building.enabled === true || realAccess(uid)); } catch (_) { /* village absent (bases de test partielles) */ }
  // Texte de l'incubateur du village : « Bientôt. » remplacé une fois, seulement s'il n'a jamais été modifié dans le panel
  try {
    conn().prepare(`UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = 'texte incubateur #135'
      WHERE id = 'incubateur' AND updated_by = 'catalogue initial #136'`).run(JSON.stringify(INCUBATOR_TEXT));
  } catch (_) { /* table du village absente */ }
}

/** Texte du catalogue avant #216 (un seul œuf) : remplacé une fois, seulement s'il n'a pas été réécrit au panel. */
const INCUBATOR_TEXT_135 = 'Accueille un œuf fossilisé : garde-le au chaud avec du charbon et caresse-le au moins tous les 2 jours jusqu\'à l\'éclosion.';
const INCUBATOR_TEXT = N('Couve plusieurs œufs à la fois : garde-les au chaud avec du charbon et caresse-les jusqu\'à l\'éclosion.',
  'Incubates several eggs at once: keep them warm with coal and pet them until they hatch.',
  'Broedt meerdere eieren tegelijk uit: houd ze warm met steenkool en aai ze tot ze uitkomen.',
  'Incuba varios huevos a la vez: mantenlos calientes con carbón y acarícialos hasta que eclosionen.');

/**
 * #216 — un emplacement par œuf : colonne ajoutée (0 pour les cycles existants), index unique élargi à l'emplacement SOUS LE MÊME
 * NOM (le code précédent, en cas de retour arrière, le trouve déjà là et démarre même si deux œufs partagent un bâtiment).
 */
function _migrateSlots(addCol) {
  addCol('creature_incubations', 'slot', 'INTEGER NOT NULL DEFAULT 0');
  const c = conn(), idx = c.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_creature_inc_slot'").get();
  if (idx && /slot\)/.test(idx.sql)) return;
  db.runTransaction(() => {
    c.exec('DROP INDEX IF EXISTS idx_creature_inc_slot');
    c.exec("CREATE UNIQUE INDEX idx_creature_inc_slot ON creature_incubations (scope, user_id, building_id, slot) WHERE status = 'active'");
  });
}

/**
 * Édition fondatrice déjà créée par le premier incrément (15/4/1/0, Ambrelin, sans palier) : remplacée UNE fois par la
 * proposition du propriétaire du 17/12 (Lithor, 10/4/3 VIP/3 événement, 250 m) — seulement si elle n'a jamais été
 * modifiée dans le panel et qu'aucun œuf réel n'a été émis. Ambrelin, jamais modifié, est masqué (œufs de TEST conservés).
 */
function _applyEditionProposal() {
  const def = DEFAULT_EDITIONS.find(e => e.id === 'fondatrice');
  db.runTransaction(() => {
    const r = conn().prepare(`UPDATE creature_editions SET species_id = ?, cap = ?, min_depth = ?, updated_at = datetime('now'), updated_by = ?
      WHERE id = 'fondatrice' AND updated_by = 'édition initiale #135'
        AND NOT EXISTS (SELECT 1 FROM creature_edition_channels WHERE edition_id = 'fondatrice' AND issued > 0)`)
      .run(def.speciesId, def.cap, def.minDepth, EDITION_PROPOSAL);
    if (r.changes !== 1) return;
    for (const ch of CHANNELS) conn().prepare('UPDATE creature_edition_channels SET quota = ? WHERE edition_id = ? AND channel = ?').run(def.channels[ch] ?? 0, 'fondatrice', ch);
    conn().prepare("UPDATE creature_species SET status = 'hidden', updated_at = datetime('now') WHERE id = 'ambrelin' AND status = 'active' AND updated_by = 'espèce initiale #135'").run();
    _audit('edition_update', { id: 'fondatrice', to: { speciesId: def.speciesId, cap: def.cap, minDepth: def.minDepth, quotas: def.channels }, reason: 'proposition du propriétaire du 17/12 16:27–16:28' }, EDITION_PROPOSAL);
  });
}

function _sandboxRows(uid, mode) {
  let n = 0;
  const tables = [['creature_ops', 'user_id'], ['creature_incubations', 'user_id'], ['creature_incubator_heat', 'user_id'], ['creatures', 'owner_id'], ['creature_eggs', 'owner_id']];
  for (const [t, col] of tables) {
    const where = uid === previews.SHARED ? "scope = 'sandbox'" : `scope = 'sandbox' AND ${col} = ?`;
    const args = uid === previews.SHARED ? [] : [uid];
    n += mode === 'count' ? conn().prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${where}`).get(...args).n
      : conn().prepare(`DELETE FROM ${t} WHERE ${where}`).run(...args).changes;
  }
  return n;
}

const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
function _audit(action, details, actor) {
  conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, details == null ? null : JSON.stringify(details), actor ?? null);
}

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    if (d.kind === 'incubator157') {
      try { const r = applyIncubator157(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'starter163') {
      try { const r = applyStarter163(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'resonance215') {
      try { const r = applyResonance215(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'gatheringText277') {
      try { const r = applyGatheringText277(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'retireTest230') {
      try { const r = applyRetireTest230(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'holiday168') {
      try { const r = applyHoliday168(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'niviko168') {
      try { const r = applyNiviko168(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'eventInc168') {
      try { const r = applyEventIncubator168(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'fossil177') {
      try { const r = applyFossil177(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'progress206' || d.kind === 'progress224') {
      try { const r = applyProgress206(d, d.kind === 'progress224' ? { species: COMMON224.COMMON_SPECIES_224, editions: COMMON224.COMMON_EDITIONS_224 } : {}); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'firstDay286') {
      try { const r = applyFirstDay286(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'spirit292') {
      try { const r = applySpirit292(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'hidden225') {
      try { const r = applyHidden225(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'durations216') {
      try { const r = applyDurations216(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'diets170') {
      try { const r = applyDiets170(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'legendary153') {
      try { const r = applyLegendary153(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    if (d.kind === 'founding153') {
      try { const r = applyFoundingOpening(d); if (r) { console.log(`[creatures] Décision ${d.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); } }
      catch (err) { console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message }); }
      continue;
    }
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY);
        let done;
        if (d.kind === 'publicIncubation157') {
          // OFF posé par une DÉCISION (jamais par un admin dans le panel) → public ; tout autre état est laissé tel quel
          const byDecision = s.updatedAt == null || String(s.updatedBy ?? '').startsWith('décision ');
          if (s.mode === 'off' && byDecision) {
            previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
            done = { [KEY]: 'off → public' };
          } else done = { [KEY]: `inchangé (${s.mode}${byDecision ? '' : ', réglé dans le panel'})` };
        } else if (d.kind === 'previewOff139') {
          // Seulement si un ciblage privé/pilote subsiste ; un mode public ou OFF (choix du panel) n'est jamais touché
          if (s.mode === 'private' || s.mode === 'pilot') {
            previews.updateSettings(KEY, { mode: 'off', privateAccounts: [], pilotAccounts: [], note: d.note }, { actor: `décision ${d.id}` });
            done = { [KEY]: `${s.mode} → off`, privateIds: [], pilotIds: [] };
          } else done = { [KEY]: `inchangé (${s.mode})` };
        } else if (s.updatedAt == null && s.mode === 'off' && db.getUserById(OWNER_ACCOUNT_ID)) {
          previews.updateSettings(KEY, { mode: 'private', privateAccounts: [OWNER_ACCOUNT_ID], note: d.note }, { actor: `décision ${d.id}` });
          done = { [KEY]: 'private', privateIds: [OWNER_ACCOUNT_ID] };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        _audit('owner_decision', { id: d.id, done }, `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_creatures', JSON.stringify({ mode: s.mode, privateIds: s.privateIds, pilotIds: s.pilotIds }), JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[creatures] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[creatures] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/**
 * Visuels définitifs de Lithor (#153) : importés dans l'atelier d'icônes (ajout seul : asset, appel facturé, événements
 * « generated / validated / applied ») depuis les fichiers versionnés, puis appliqués à la fiche si elle n'a pas déjà son image.
 * Rend { creature, egg } (URL de la fiche, ou null si le fichier ou l'atelier manque).
 */
function _importFoundingVisuals(cfg = FOUNDING_153) {
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..');
  let prov = null;
  try { prov = JSON.parse(fs.readFileSync(path.join(root, cfg.visuals.dir, 'provenance.json'), 'utf8')); } catch (_) { prov = null; }
  const out = {};
  for (const which of ['creature', 'egg']) {
    const v = cfg.visuals[which];
    let bytes = null;
    try { bytes = fs.readFileSync(path.join(root, cfg.visuals.dir, v.file)); } catch (_) { bytes = null; }
    if (!bytes || crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16) !== v.sha) { out[which] = null; continue; }
    try {
      const meta = prov?.assets?.[which]?.meta ?? { kind: 'creature', ticket: 153 };
      const ins = conn().prepare('INSERT OR IGNORE INTO icon_studio_assets (sha, target, source, mime, bytes, meta) VALUES (?, ?, ?, ?, ?, ?)')
        .run(v.sha, v.target, 'ai', 'image/webp', bytes, JSON.stringify({ ...meta, importedBy: cfg.id }));
      if (ins.changes === 1) {
        const call = (prov?.calls ?? []).find(x => x.target === v.target);
        if (call) {
          conn().prepare('INSERT INTO icon_studio_calls (target, model, ok, error, cost_usd, cost_basis, duration_ms, usage) VALUES (?, ?, 1, NULL, ?, ?, ?, ?)')
            .run(v.target, call.model ?? null, Number(call.cost_usd) || 0, call.cost_basis ?? null, call.duration_ms ?? null, call.usage ? JSON.stringify(call.usage) : null);
        }
        const ev = conn().prepare('INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES (?, ?, ?, ?)');
        ev.run(v.target, 'generated', v.sha, JSON.stringify({ costUsd: call?.cost_usd ?? null, decision: cfg.id }));
        ev.run(v.target, 'validated', v.sha, JSON.stringify({ decision: cfg.id }));
      }
    } catch (_) { out[which] = null; continue; }   // atelier absent (base de test partielle) : visuels provisoires
    const url = `/media/icons/${v.sha}.webp`;
    const sp = _species(cfg.speciesId);
    if (!(which === 'egg' ? sp?.eggImage : sp?.image)) {
      setSpeciesImage(cfg.speciesId, which, url, { actor: `décision ${cfg.id}` });
      conn().prepare('INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES (?, ?, ?, ?)').run(v.target, 'applied', v.sha, JSON.stringify({ before: null, after: url, decision: cfg.id }));
    }
    const now = _species(cfg.speciesId);
    out[which] = which === 'egg' ? now.eggImage : now.image;
  }
  return out;
}

/**
 * Applique UNE fois l'ouverture #153 (voir FOUNDING_153). Chaque étape respecte l'existant : quotas remplacés seulement si
 * aucun œuf réel de l'édition n'existe ; talents ajoutés seulement s'ils manquent ; fiche publiée seulement si elle est encore
 * en brouillon ; édition activée seulement depuis le brouillon ; drop activé seulement s'il n'a jamais été activé (epoch 0) —
 * un OFF du panel n'est jamais rejoué.
 */
/**
 * #177 — GO du propriétaire du 25/12/2026 (ticket #177 + compléments 15:23 / 15:26) : collection fossile multi-types.
 * Pour chaque espèce fossile dont les DEUX visuels définitifs (créature puis œuf, API image #154) sont versionnés dans
 * art/creatures/<espèce>/ (provenance.json) : import dans l'atelier, fiche publiée (jamais avec un visuel provisoire),
 * édition activée depuis le brouillon. Pool du drop = Édition fondatrice + éditions fossiles prêtes, posé seulement si le
 * panel n'a jamais choisi de pool. N'ACTIVE PAS le drop (un OFF du panel reste OFF) ; taux, matériaux, palier, quotas
 * existants et Lithor inchangés. Une espèce non prête reste en brouillon, hors du tirage.
 */
const FOSSIL_177 = {
  id: 'issue177-fossil-pool-2026-12-25',
  note: 'GO du propriétaire du 25/12/2026 (#177) : collection fossile multi-types — 1 espèce par type, éditions de 20 œufs, 1 par joueur, jet unique 10 % par bloc légendaire éligible dès 250 m',
};
function _fossilVisuals(speciesId) {
  const fs = require('fs'), path = require('path');
  const dir = `art/creatures/${speciesId}`;
  let prov = null;
  try { prov = JSON.parse(fs.readFileSync(path.join(__dirname, '..', dir, 'provenance.json'), 'utf8')); } catch (_) { return null; }
  const a = prov?.assets;
  if (!a?.creature?.sha || !a?.egg?.sha) return null;
  return { dir, creature: { target: a.creature.target, sha: a.creature.sha, file: a.creature.file }, egg: { target: a.egg.target, sha: a.egg.sha, file: a.egg.file } };
}
function applyFossil177(d = { id: FOSSIL_177.id }, cfg = FOSSIL_177, { species: list = FOSSIL.FOSSIL_SPECIES_177, editions: eds = FOSSIL.FOSSIL_EDITIONS_177 } = {}) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const before = settings().drop;
    const done = { species: {}, editions: {} };
    const ready = [];
    for (const def of list) {
      const ed = eds.find(e => e.speciesId === def.id);
      if (!_species(def.id) || !ed || !_edition(ed.id)) { done.species[def.id] = 'absente'; continue; }
      const vis = _fossilVisuals(def.id);
      const imported = vis ? _importFoundingVisuals({ id: d.id, speciesId: def.id, visuals: vis }) : null;
      let sp = _species(def.id);
      if (sp.catalogStatus !== 'published') {
        if (!sp.image || !sp.eggImage) { done.species[def.id] = 'brouillon (visuels définitifs manquants)'; continue; }
        publishSpecies(sp.id, { go: 'GO', note: cfg.note }, { actor });
        done.species[def.id] = 'publiée (visuels définitifs)';
      } else done.species[def.id] = 'déjà publiée';
      sp = _species(def.id);
      if (imported) done.species[def.id] += ` ${imported.creature ? '✓' : '✗'}/${imported.egg ? '✓' : '✗'}`;
      const e = _edition(ed.id);
      if (e.status === 'draft') { saveEdition(e.id, { status: 'active', go: 'GO', note: cfg.note }, { actor }); done.editions[e.id] = 'active'; }
      else done.editions[e.id] = `inchangée (${e.status})`;
      if (_edition(ed.id).status === 'active') ready.push(ed.id);
    }
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"drop.editionIds\"%' LIMIT 1").get();
    if (!touched && !(Array.isArray(before.editionIds) && before.editionIds.length)) {
      const pool = [...new Set([before.editionId, ...ready])];
      updateSettings({ drop: { editionIds: pool }, note: cfg.note }, { actor });
      done.pool = pool;
    } else done.pool = `inchangé (${(before.editionIds ?? []).join(', ') || 'réglé dans le panel'})`;
    done.drop = `inchangé (enabled=${before.enabled}, ${before.chancePerMillion} / million, palier par édition)`;
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_fossil177', JSON.stringify({ editionIds: before.editionIds ?? [] }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * #206 — ouvre les œufs de progression, UNE fois : pour chaque palier dont les DEUX visuels sont versionnés, fiche publiée et
 * édition active ; un palier sans visuel reste en brouillon (rien n'est attribué, donc rien n'est consommé : rattrapage quand il
 * ouvre). Un réglage `progress` déjà fait au panel est respecté.
 */
function applyProgress206(d, { species: list = PROGRESS.PROGRESS_SPECIES_206, editions: eds = PROGRESS.PROGRESS_EDITIONS_206 } = {}) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, note = d.note || 'Demande du propriétaire du 27/12/2026 (#206)';
    const before = settings().progress, done = { steps: {} };
    for (const ed of eds) {
      const def = list.find(x => x.id === ed.speciesId), vis = _fossilVisuals(ed.speciesId);
      if (vis) _importFoundingVisuals({ id: d.id, speciesId: def.id, visuals: vis });
      let sp = _species(def.id);
      if (sp.catalogStatus !== 'published') {
        if (!sp.image || !sp.eggImage) { done.steps[ed.id] = 'brouillon (visuels manquants)'; continue; }
        sp = publishSpecies(sp.id, { go: 'GO', note }, { actor });
      }
      if (_edition(ed.id).status === 'draft') saveEdition(ed.id, { status: 'active', go: 'GO', note }, { actor });
      done.steps[ed.id] = `${def.id} : ${_edition(ed.id).status}`;
    }
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"progress.%' LIMIT 1").get();
    if (!touched && !before.enabled) updateSettings({ progress: { enabled: true }, note }, { actor });
    done.enabled = settings().progress.enabled;
    _audit('owner_decision', { id: d.id, note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, `creatures_${d.kind}`, JSON.stringify({ progress: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * #184 — publie les espèces des grottes et active leurs éditions (canal « cave »), dans la transaction de l'appelant. Visuels versionnés rangés dans
 * l'atelier (le bestiaire en tire la silhouette) ; une image choisie au panel est gardée. Renvoie l'état de chaque édition : rien n'ouvre si l'une manque.
 */
function publishCaves184({ id, note }) {
  const actor = `décision ${id}`, V = CAVES_184, out = {};
  for (const cave of V.CAVES) {
    const vis = _fossilVisuals(cave.speciesId);
    let sp = _species(cave.speciesId);
    if (sp.catalogStatus !== 'published') {
      if (vis) {
        const local = [V.VISUALS, V.PROVISIONAL];
        for (const [col, k] of [['image', 'creature'], ['egg_image', 'egg']]) conn().prepare(`UPDATE creature_species SET ${col} = NULL WHERE id = ? AND ${col} IN (?, ?)`).run(sp.id, ...local.map(v => v[k]));
        _importFoundingVisuals({ id, speciesId: sp.id, visuals: vis });
      }
      sp = _species(sp.id);
      if (!sp.image || !sp.eggImage) throw new CreatureError(409, `${sp.id} : visuels manquants.`, 'visuals_missing');
      publishSpecies(sp.id, { go: 'GO', note }, { actor });
    }
    if (_edition(cave.editionId).status === 'draft') saveEdition(cave.editionId, { status: 'active', go: 'GO', note }, { actor });
    out[cave.editionId] = _edition(cave.editionId).status;
  }
  return out;
}

/**
 * #225 — ouvre UN lot d'œufs cachés, une fois : fiche publiée (deux visuels versionnés exigés) puis édition active ; un lot incomplet n'ouvre pas
 * (retenté au prochain démarrage). Opalisse garde son identité : seuls son texte « créature de recette » et sa visibilité au bestiaire changent, et
 * seulement s'ils n'ont pas été modifiés au panel. Son édition de recette et ses exemplaires d'essai ne sont pas touchés.
 */
function applyHidden225(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, before = settings().hidden, done = { lot: d.lot, editions: {} };
    for (const eid of HIDDEN.LOTS_225[d.lot]) {
      const ed = HIDDEN.EDITIONS_225.find(e => e.id === eid);
      const vis = _fossilVisuals(ed.speciesId);
      if (vis) _importFoundingVisuals({ id: d.id, speciesId: ed.speciesId, visuals: vis });
      let sp = _species(ed.speciesId);
      let republish = false;
      if (sp.id === 'opalisse') {
        const def = DEFAULT_SPECIES.find(x => x.id === 'opalisse'), patch = {};
        if (sp.bestiary === 'hidden') patch.bestiary = 'auto';
        if (sp.descriptions?.fr === def.descriptions.fr) patch.descriptions = HIDDEN.OPALISSE_TEXT;
        if (Object.keys(patch).length) { sp = saveSpecies(sp.id, patch, { actor }) ?? _species(sp.id); republish = true; }
      }
      sp = _species(ed.speciesId);
      if (sp.catalogStatus !== 'published' || republish) publishSpecies(sp.id, { go: 'GO', note: d.note }, { actor });
      if (_edition(eid).status === 'draft') saveEdition(eid, { status: 'active', go: 'GO', note: d.note }, { actor });
      done.editions[eid] = _edition(eid).status;
    }
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"hidden.%' LIMIT 1").get();
    if (!touched && !before.enabled) updateSettings({ hidden: { enabled: true }, note: d.note }, { actor });
    done.enabled = settings().hidden.enabled;
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_hidden225', JSON.stringify({ hidden: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** #286 — ouvre l'œuf du premier du mois, UNE fois : fiche publiée (deux visuels versionnés exigés), édition active, réglage activé sauf s'il a déjà été touché au panel. */
function applyFirstDay286(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, before = settings().firstDay, ed = FIRSTDAY.EDITIONS_286[0], done = {};
    const vis = _fossilVisuals(ed.speciesId);
    if (vis) _importFoundingVisuals({ id: d.id, speciesId: ed.speciesId, visuals: vis });
    if (_species(ed.speciesId).catalogStatus !== 'published') publishSpecies(ed.speciesId, { go: 'GO', note: d.note }, { actor });
    if (_edition(ed.id).status === 'draft') saveEdition(ed.id, { status: 'active', go: 'GO', note: d.note }, { actor });
    done.edition = _edition(ed.id).status;
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"firstDay.%' LIMIT 1").get();
    if (!touched && !before.enabled) updateSettings({ firstDay: { enabled: true }, note: d.note }, { actor });
    done.firstDay = settings().firstDay;
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_firstDay286', JSON.stringify({ firstDay: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** #292 — publie l'espèce Esprit (deux visuels versionnés exigés) et active son édition, UNE fois. La quête a son propre drapeau (grimoire.js). */
function applySpirit292(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, ed = SPIRIT.EDITIONS_292[0], before = _edition(ed.id).status, vis = _fossilVisuals(ed.speciesId);
    if (vis) _importFoundingVisuals({ id: d.id, speciesId: ed.speciesId, visuals: vis });
    if (_species(ed.speciesId).catalogStatus !== 'published') publishSpecies(ed.speciesId, { go: 'GO', note: d.note }, { actor });
    if (before === 'draft') saveEdition(ed.id, { status: 'active', go: 'GO', note: d.note }, { actor });
    const done = { edition: _edition(ed.id).status };
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'creatures_spirit292', JSON.stringify({ edition: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** #215 — ouvre les Résonances, UNE fois ; un réglage déjà fait au panel est respecté. */
function applyResonance215(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, before = settings().resonance;
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"resonance.%' LIMIT 1").get();
    if (!touched && !before.enabled) updateSettings({ resonance: { enabled: true }, note: d.note }, { actor });
    const done = { resonance: settings().resonance };
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_resonance215', JSON.stringify({ resonance: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * #230 — retire UNE fois de la vue du compte du propriétaire (ID et pseudo vérifiés) son individu d'essai de l'édition `recette` : même archivage que
 * la remise à zéro du panel (`retired_at`, rien n'est supprimé, aucun butin d'essai converti). Un essai réattribué ensuite au panel n'est plus touché.
 */
function applyRetireTest230(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, acc = _testAccount(), t = acc ? _testRows(acc.id) : { eggs: [], creatures: [] };
    const uuids = [...new Set([...t.eggs.filter(x => !x.retiredAt).map(x => x.uuid), ...t.creatures.filter(x => !x.retiredAt).map(x => x.eggUuid)])];
    const done = retireTestEggs(uuids, { actor, ref: 'retire230' });
    if (uuids.length) _opLog('real', acc.id, 'test_reset', d.id, uuids[0], done);
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_retire_test230', JSON.stringify({ active: uuids }), JSON.stringify(done), uuids.length ? 'applied' : 'skipped');
    return { id: d.id, done };
  });
}

/** #170 — régime d'une espèce ({ diet, dietDetail }) pour le moteur d'expédition ; null si l'espèce est inconnue. */
function speciesDiet(id) { const sp = _species(id); return sp ? { diet: sp.diet, dietDetail: sp.dietDetail } : null; }

/** #170 — régimes proposés, écrits UNE fois sur les fiches qui n'en ont pas (un choix du panel n'est jamais écrasé). */
function applyDiets170(d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, done = {};
    for (const [id, x] of Object.entries(forage.SPECIES_DIETS)) {
      const sp = _species(id);
      if (!sp) { done[id] = 'absente'; continue; }
      if (sp.diet) { done[id] = `inchangé (${forage.dietKey(sp)})`; continue; }
      saveSpecies(id, { diet: x.diet, dietDetail: x.dietDetail ?? null }, { actor });
      done[id] = forage.dietKey(x);
    }
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creature_species_diets', null, JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** Décision LEGENDARY_153 : n'active rien (un OFF du panel reste OFF), ne change que la règle de matériau si elle est encore celle de #153. */
function applyLegendary153(d = { id: LEGENDARY_153.id }, cfg = LEGENDARY_153) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const before = settings().drop;
    let done;
    if ((before.materialId ?? null) === cfg.from.materialId && (before.materialRarity ?? null) === cfg.from.materialRarity) {
      updateSettings({ drop: { ...cfg.drop }, note: cfg.note }, { actor });
      done = { drop: { from: cfg.from, to: cfg.drop, materials: dropMaterials(settings().drop) } };
    } else done = { drop: `inchangé (matériau ${before.materialId ?? '—'}, rareté ${before.materialRarity ?? '—'} choisis au panel)` };
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_founding_drop', JSON.stringify({ materialId: before.materialId ?? null, materialRarity: before.materialRarity ?? null }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

function applyFoundingOpening(d = { id: FOUNDING_153.id }, cfg = FOUNDING_153) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const opt = { actor };
    const done = {};
    const before = settings().drop;
    const realEggs = c.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND edition_id = ?").get(cfg.editionId).n;
    let e = _edition(cfg.editionId);
    if (!e) throw new Error(`édition ${cfg.editionId} absente`);
    // 1. Quotas : 20 minage — seulement si aucune attribution réelle n'existe (vérifiée ici, dans la transaction)
    if (realEggs === 0 && e.issued === 0) { saveEdition(cfg.editionId, { cap: cfg.cap, channels: cfg.channels, note: cfg.note }, opt); done.quotas = cfg.channels; }
    else done.quotas = `inchangés (${Math.max(realEggs, e.issued)} œuf(s) réel(s) déjà attribué(s))`;
    // 2. Talents de Lithor (données préparées, inactives avant éclosion) si la fiche n'en a pas
    let sp = _species(cfg.speciesId);
    if (!sp) throw new Error(`espèce ${cfg.speciesId} absente`);
    if (!sp.talents) {
      c.prepare(`UPDATE creature_species SET def = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?`).run(JSON.stringify(_speciesDef({ ...sp, talents: LITHOR_TALENTS })), actor, sp.id);
      _audit('species_update', { id: sp.id, talents: LITHOR_TALENTS, reason: 'talents préparés #153 (inactifs avant éclosion)' }, actor);
      done.talents = 'préparés (inactifs)';
    }
    // 3. Visuels définitifs + publication de la fiche
    done.visuals = _importFoundingVisuals(cfg);
    sp = _species(cfg.speciesId);
    if (sp.catalogStatus !== 'published') {
      const provisional = !sp.image || !sp.eggImage;
      publishSpecies(sp.id, { go: 'GO', note: cfg.note, provisionalVisuals: provisional }, opt);
      done.species = provisional ? 'publiée (visuels provisoires)' : 'publiée (visuels définitifs)';
    } else done.species = 'déjà publiée';
    // 4. Édition active (depuis le brouillon seulement)
    e = _edition(cfg.editionId);
    if (e.status === 'draft') { saveEdition(cfg.editionId, { status: 'active', go: 'GO', note: cfg.note }, opt); done.edition = 'active'; }
    else done.edition = `inchangée (${e.status})`;
    // 5. Drop réel : seulement s'il n'a jamais été activé (un OFF du panel n'est jamais rejoué)
    if (!before.enabled && !(Number(before.epoch) > 0) && _edition(cfg.editionId).status === 'active') {
      updateSettings({ drop: { ...cfg.drop, editionId: cfg.editionId, enabled: true }, go: 'GO', note: cfg.note }, opt);
      done.drop = { enabled: true, ...cfg.drop };
    } else done.drop = `inchangé (enabled=${before.enabled}, epoch=${before.epoch})`;
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_founding_drop', JSON.stringify({ drop: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * Applique UNE fois la décision #157. Chaque étape respecte l'existant : visuels importés seulement si la fiche n'en a pas,
 * fiches publiées seulement depuis le brouillon, édition des Parrains activée seulement depuis le brouillon, réglages
 * `building.enabled` / `referral.enabled` posés une seule fois (un OFF ultérieur du panel n'est jamais rejoué).
 * Le drapeau `creatures` (incubation publique) n'est PAS touché.
 */
function applyIncubator157(d = { id: INCUBATOR_157.id }, cfg = INCUBATOR_157) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const before = settings();
    const done = { species: {} };
    for (const sc of cfg.species) {
      const sp0 = _species(sc.speciesId);
      if (!sp0) throw new Error(`espèce ${sc.speciesId} absente`);
      const vis = _importFoundingVisuals({ id: d.id, speciesId: sc.speciesId, visuals: sc.visuals });
      const sp = _species(sc.speciesId);
      if (sp.catalogStatus !== 'published') {
        const provisional = !sp.image || !sp.eggImage;
        publishSpecies(sp.id, { go: 'GO', note: cfg.note, provisionalVisuals: provisional }, { actor });
        done.species[sp.id] = { visuals: vis, published: provisional ? 'visuels provisoires' : 'visuels définitifs' };
      } else done.species[sp.id] = { visuals: vis, published: 'déjà publiée' };
    }
    // Paramètres NORMAUX par espèce (proposition inactive) : ajoutés à Lithor s'ils manquent (métadonnée, aucun effet)
    const li = _species('lithor');
    const liDef = DEFAULT_SPECIES.find(x => x.id === 'lithor');
    if (li && !li.incubation && liDef?.incubation) {
      c.prepare(`UPDATE creature_species SET def = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 'lithor'`).run(JSON.stringify(_speciesDef({ ...li, incubation: liDef.incubation })), actor);
      done.lithorIncubation = 'paramètres normaux proposés (inactifs)';
    }
    const e = _edition(cfg.referralEdition);
    if (e?.status === 'draft' && _species(e.speciesId)?.catalogStatus === 'published') {
      saveEdition(e.id, { status: 'active', go: 'GO', note: cfg.note }, { actor });
      done.referralEdition = 'active';
    } else done.referralEdition = `inchangée (${e?.status ?? 'absente'})`;
    const patch = {};
    if (!before.building.enabled) patch.building = { enabled: true };
    if (!before.referral.enabled && _edition(cfg.referralEdition)?.status === 'active') patch.referral = { enabled: true, editionId: cfg.referralEdition };
    if (Object.keys(patch).length) updateSettings({ ...patch, note: cfg.note }, { actor });
    done.settings = patch;
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_incubator157', JSON.stringify({ building: before.building, referral: before.referral }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * Applique UNE fois la décision #163 (voir STARTER_163). Respecte l'existant : type posé seulement sur une espèce qui n'en a
 * pas, visuels importés seulement si la fiche n'en a pas, fiche publiée seulement depuis le brouillon, édition activée
 * seulement depuis le brouillon, premier œuf activé seulement s'il ne l'a jamais été (epoch 0 : un OFF du panel n'est jamais
 * rejoué). Le drapeau `creatures` (incubation publique), Lithor et le parrainage ne sont PAS touchés.
 */
function applyStarter163(d = { id: STARTER_163.id }, cfg = STARTER_163) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const before = settings();
    const done = { types: {} };
    for (const [sid, tid] of Object.entries(SPECIES_TYPES_163)) {
      const r = c.prepare(`UPDATE creature_species SET type_id = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND type_id IS NULL`).run(tid, actor, sid);
      if (r.changes) done.types[sid] = tid;
    }
    if (!_species(cfg.speciesId)) throw new CreatureError(500, `espèce ${cfg.speciesId} absente`, 'bad_species');
    done.visuals = cfg.visuals.creature.file ? _importFoundingVisuals({ id: d.id, speciesId: cfg.speciesId, visuals: cfg.visuals }) : null;
    const sp = _species(cfg.speciesId);
    if (sp.catalogStatus !== 'published') {
      const provisional = !sp.image || !sp.eggImage;
      publishSpecies(sp.id, { go: 'GO', note: cfg.note, provisionalVisuals: provisional }, { actor });
      done.species = provisional ? 'publiée (visuels provisoires)' : 'publiée (visuels définitifs)';
    } else done.species = 'déjà publiée';
    const e = _edition(cfg.editionId);
    if (e?.status === 'draft') { saveEdition(e.id, { status: 'active', go: 'GO', note: cfg.note }, { actor }); done.edition = 'active'; }
    else done.edition = `inchangée (${e?.status ?? 'absente'})`;
    if (!before.starter.enabled && !(Number(before.starter.epoch) > 0) && _edition(cfg.editionId)?.status === 'active') {
      updateSettings({ starter: { enabled: true, editionId: cfg.editionId }, note: cfg.note }, { actor });
      done.starter = { enabled: true, ...Object.fromEntries(['baseChancePerMillion', 'stepPerMillion', 'guaranteeBlocks'].map(k => [k, settings().starter[k]])) };
    } else done.starter = `inchangé (enabled=${before.starter.enabled}, epoch=${before.starter.epoch})`;
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_starter163', JSON.stringify({ starter: before.starter }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** Applique UNE fois la décision #168 (voir HOLIDAY_168) ; la réconciliation rétroactive suit (hors transaction de la décision). */
function applyHoliday168(d = { id: HOLIDAY_168.id }, cfg = HOLIDAY_168) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const before = settings();
    const done = {};
    if (!_species(cfg.speciesId)) throw new CreatureError(500, `espèce ${cfg.speciesId} absente`, 'bad_species');
    done.visuals = cfg.visuals.creature.file ? _importFoundingVisuals({ id: d.id, speciesId: cfg.speciesId, visuals: cfg.visuals }) : null;
    const sp = _species(cfg.speciesId);
    if (sp.catalogStatus !== 'published') {
      const provisional = !sp.image || !sp.eggImage;
      publishSpecies(sp.id, { go: 'GO', note: cfg.note, provisionalVisuals: provisional }, { actor });
      done.species = provisional ? 'publiée (visuels provisoires)' : 'publiée (visuels définitifs)';
    } else done.species = 'déjà publiée';
    const e = _edition(cfg.editionId);
    if (e?.status === 'draft') { saveEdition(e.id, { status: 'active', go: 'GO', note: cfg.note }, { actor }); done.edition = 'active'; }
    else done.edition = `inchangée (${e?.status ?? 'absente'})`;
    const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'settings' AND details LIKE '%\"holiday.%' LIMIT 1").get();
    if (!before.holiday.enabled && !touched && _edition(cfg.editionId)?.status === 'active') {
      updateSettings({ holiday: { enabled: true, editionId: cfg.editionId }, note: cfg.note }, { actor });
      done.holiday = { enabled: true, startsAt: settings().holiday.startsAt, endsAt: settings().holiday.endsAt };
    } else done.holiday = `inchangé (enabled=${before.holiday.enabled}${touched ? ', réglé dans le panel' : ''})`;
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_holiday168', JSON.stringify({ holiday: before.holiday }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * #168 — précision du propriétaire du 25/12/2026 (10:04) : le nom propre du Digling de Noël est « Niviko », identique dans
 * toutes les langues (nom de travail Givrelutin abandonné). Identifiants techniques inchangés (givrelutin, noel_2026, fichiers).
 * Appliquée UNE fois : ne remplace que les textes encore égaux à l'ancien nom (un nom ou un texte modifié au panel est conservé).
 */
const NIVIKO_168 = {
  id: 'issue168-niviko-name-2026-12-25', speciesId: 'givrelutin',
  note: 'Précision du propriétaire du 25/12/2026 (#168) : nom public « Niviko » dans toutes les langues, sans traduction ; identifiants inchangés',
  oldNames: N('Givrelutin', 'Frostkin', 'Givrelutin', 'Escarchín'), name: 'Niviko',
  texts: [['Seul le Givrelutin sait', 'Seul Niviko sait'], ['Only Frostkin can', 'Only Niviko can'],
    ['Alleen Givrelutin vindt', 'Alleen Niviko vindt'], ['Solo Escarchín sabe', 'Solo Niviko sabe']],
};
/** #277 — anciens textes du talent de Niviko → nouveaux, dans la fiche et son instantané publié. Un texte réécrit au panel ne correspond plus : il est gardé. */
const GATHERING_277 = [['"Expédition hivernale"', '"Récolte hivernale"'], ['"Winter expedition"', '"Winter gathering"'], ['"Winterexpeditie"', '"Winterse verzameltocht"'], ['"Expedición invernal"', '"Recolección invernal"'],
  ['envoie-le en courte expédition, 2 fois par jour.', 'envoie-le en courte récolte, 2 fois par jour.'], ['send it on a short expedition, twice a day.', 'send it on a short gathering trip, twice a day.'],
  ['stuur hem op een korte expeditie, 2 keer per dag.', 'stuur hem op een korte verzameltocht, 2 keer per dag.'], ['envíalo de expedición corta, 2 veces al día.', 'envíalo a una recolección corta, 2 veces al día.']];
function applyGatheringText277(d) {
  const c = conn();
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, row = c.prepare("SELECT def, published FROM creature_species WHERE id = 'givrelutin'").get();
    const swap = t => (typeof t === 'string' ? GATHERING_277.reduce((s, [a, b]) => s.split(a).join(b), t) : t);
    const def = row && swap(row.def), pub = row && swap(row.published), done = { fiche: row && def !== row.def ? 'renommée' : 'inchangée', publiee: row && pub !== row.published ? 'renommée' : 'inchangée' };
    if (row && (def !== row.def || pub !== row.published)) c.prepare("UPDATE creature_species SET def = ?, published = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 'givrelutin'").run(def, pub, actor);
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'creatures_gathering_text', null, JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}
function _renameNiviko(names, cfg) {
  if (!names || typeof names !== 'object') return { names, changed: false };
  const out = { ...names }; let changed = false;
  for (const [l, old] of Object.entries(cfg.oldNames)) if (out[l] === old) { out[l] = cfg.name; changed = true; }
  return { names: out, changed };
}
function applyNiviko168(d = { id: NIVIKO_168.id }, cfg = NIVIKO_168) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const row = c.prepare('SELECT names, def, published FROM creature_species WHERE id = ?').get(cfg.speciesId);
    const done = {};
    if (row) {
      const swap = t => { if (typeof t !== 'string') return t; for (const [a, b] of cfg.texts) t = t.split(a).join(b); return t; };
      const n = _renameNiviko(_json(row.names, null), cfg);
      const def = swap(row.def);
      let pub = row.published;
      const p = _json(row.published, null);
      if (p && typeof p === 'object') { const pn = _renameNiviko(p.names, cfg); if (pn.changed) p.names = pn.names; pub = swap(JSON.stringify(p)); }
      const names = n.changed ? JSON.stringify(n.names) : row.names;
      const cur = _json(row.names, {}) || {};
      done.names = n.changed ? cfg.name : (Object.keys(cfg.oldNames).every(l => cur[l] === cfg.name) ? 'déjà Niviko' : 'inchangé (nom modifié au panel)');
      done.talentText = def !== row.def ? 'renommé' : 'inchangé';
      done.published = pub !== row.published ? 'renommée' : 'inchangée';
      if (names !== row.names || def !== row.def || pub !== row.published) {
        c.prepare("UPDATE creature_species SET names = ?, def = ?, published = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?")
          .run(names, def, pub, actor, cfg.speciesId);
      }
    } else done.species = 'absente (créée avec le nom Niviko au prochain amorçage)';
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_species_name', JSON.stringify(row ? { names: _json(row.names, null) } : null), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/**
 * #168 — recette du propriétaire du 25/12/2026 11:53 (commentaire 8065232743, « GO de développement/déploiement actif après
 * tests ») : œuf de Niviko incubé en 2 h réelles cumulées (au lieu de 48 h) et incubateur ÉVÉNEMENTIEL obligatoire pour les
 * œufs d'édition événementielle. Appliquée UNE fois au démarrage, jamais rejouée :
 *  - édition Noël 2026 → catégorie « event » (seulement si jamais réglée au panel) ;
 *  - fiche de l'espèce : paramètres d'incubation 2 h (seulement s'ils sont encore ceux d'origine, 48 h) ;
 *  - incubations de Noël DÉJÀ commencées : temps requis ramené à 2 h, progression (chaleur + soin) conservée telle quelle,
 *    charbon chargé conservé, bâtiment inchangé (exception de transition : le cycle se termine dans l'incubateur ordinaire),
 *    aucune éclosion automatique (≥ 2 h → simplement prêt à éclore), aucun autre cycle touché.
 */
const EVENT_INC_168 = {
  id: 'issue168-event-incubator-2h-2026-12-25', editionId: 'noel_2026', speciesId: 'givrelutin', durationMs: 2 * HOUR,
  oldIncubation: { durationHours: 48 },
  note: 'Recette du propriétaire du 25/12/2026 (#168, commentaire 8065232743) : œuf de Noël incubé en 2 h, incubateur événementiel obligatoire pour les œufs d\'événement, cycles commencés conservés',
};
function applyEventIncubator168(d = { id: EVENT_INC_168.id }, cfg = EVENT_INC_168) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`;
    const done = {};
    const ed = c.prepare('SELECT category FROM creature_editions WHERE id = ?').get(cfg.editionId);
    if (!ed) done.edition = 'absente';
    else if (ed.category == null) {
      c.prepare("UPDATE creature_editions SET category = 'event', updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(actor, cfg.editionId);
      done.edition = 'event';
    } else done.edition = `inchangée (${ed.category})`;
    const sp = _species(cfg.speciesId);
    const want = DEFAULT_SPECIES.find(x => x.id === cfg.speciesId)?.incubation ?? null;
    const before = sp?.incubation ?? null;
    if (!sp || !want) done.species = 'absente';
    else if (!before || before.durationHours === cfg.oldIncubation.durationHours) {
      c.prepare(`UPDATE creature_species SET def = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?`)
        .run(JSON.stringify(_speciesDef({ ...sp, incubation: { ...want } })), actor, cfg.speciesId);
      done.species = { durationHours: want.durationHours, reserveMax: want.reserveMax };
    } else done.species = before.durationHours === want.durationHours ? `déjà ${want.durationHours} h` : `inchangée (${before.durationHours} h réglées au panel)`;
    const rows = c.prepare(`SELECT i.id, i.params, i.progress_ms FROM creature_incubations i JOIN creature_eggs e ON e.uuid = i.egg_uuid
      WHERE i.status = 'active' AND i.scope = 'real' AND e.edition_id = ?`).all(cfg.editionId);
    const upd = c.prepare('UPDATE creature_incubations SET params = ? WHERE id = ?');
    done.cycles = { found: rows.length, shortened: 0, readyNow: 0 };
    for (const r of rows) {
      const p = _json(r.params, null);
      if (!p || !(p.durationMs > cfg.durationMs)) continue;
      upd.run(JSON.stringify({ ...p, durationMs: cfg.durationMs, migratedFrom: { durationMs: p.durationMs, by: d.id } }), r.id);
      done.cycles.shortened++;
      if (r.progress_ms >= cfg.durationMs) done.cycles.readyNow++;
    }
    _audit('owner_decision', { id: d.id, note: cfg.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_event_incubator168', JSON.stringify({ category: ed?.category ?? null, incubation: before }), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

/** #216 — durée maximale d'une incubation, en heures : normale, et exceptionnelle (cas d'événement explicitement défini dans la fiche). */
const MAX_HOURS = { ordinary: 24, event: 48 };
/**
 * #216 — durées raisonnables, appliquées UNE fois : réglages communs et fiches au-dessus du plafond ramenés à 24 h (aucune durée déjà
 * inférieure n'est touchée), réserve par œuf limitée au besoin d'une incubation. Cycles réels EN COURS : seul le temps requis baisse ;
 * progression (catalyseurs compris), charbon, caresse et début inchangés. Au-delà de la nouvelle durée : prêt, jamais éclos d'office.
 */
function applyDurations216(d = OWNER_DECISIONS.find(x => x.kind === 'durations216')) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  const shorter = (x, h) => ({ ...x, durationHours: h, reserveMax: Math.min(x.reserveMax, Math.max(1, Math.ceil(h * x.fuelPerHour))) });
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const actor = `décision ${d.id}`, old = { species: {} }, done = { species: [], cycles: { shortened: 0, readyNow: 0 } };
    const s = settings().incubation;
    if (s.durationHours > MAX_HOURS.ordinary) {
      old.common = s.durationHours;
      updateSettings({ incubation: shorter(s, MAX_HOURS.ordinary) }, { actor });
      done.common = MAX_HOURS.ordinary;
    }
    const eventOnly = new Set(c.prepare("SELECT species_id FROM creature_editions GROUP BY species_id HAVING SUM(COALESCE(category, '') != 'event') = 0").all().map(r => r.species_id));
    for (const sp of species()) {
      const max = eventOnly.has(sp.id) ? MAX_HOURS.event : MAX_HOURS.ordinary;
      if (!(sp.incubation?.durationHours > max)) continue;
      old.species[sp.id] = sp.incubation;
      c.prepare("UPDATE creature_species SET def = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?")
        .run(JSON.stringify(_speciesDef({ ...sp, incubation: shorter(sp.incubation, max) })), actor, sp.id);
      done.species.push(sp.id);
    }
    const now = Date.now(), upd = c.prepare('UPDATE creature_incubations SET params = ? WHERE id = ?');
    for (const r of c.prepare("SELECT * FROM creature_incubations WHERE status = 'active' AND scope = 'real'").all()) {
      const inc = _incRow(r), p = inc.params, max = MAX_HOURS[eggClass(_egg(inc.eggUuid))] * HOUR;
      if (!(p.durationMs > max)) continue;
      const params = { ...p, durationMs: max, migratedFrom: { durationMs: p.durationMs, by: d.id } };
      upd.run(JSON.stringify(params), inc.id);
      done.cycles.shortened++;
      if (advance(inc, params, now).ready) done.cycles.readyNow++;
    }
    try {
      done.text = c.prepare(`UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 'incubateur' AND json_extract(descriptions, '$.fr') = ?`)
        .run(JSON.stringify(INCUBATOR_TEXT), actor, INCUBATOR_TEXT_135).changes === 1;
    } catch (_) { done.text = false; }   // village absent (bases de test partielles)
    _audit('owner_decision', { id: d.id, note: d.note, done }, actor);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
      .run(d.id, 'creatures_incubation_durations', JSON.stringify(old), JSON.stringify(done), 'applied');
    return { id: d.id, done };
  });
}

// ── Réglages, espèces, éditions ─────────────────────────────────────────────────

const NAMING_LANGS = ['fr', 'en', 'nl', 'es'];
const NAMING_RE = /^[\p{L}][\p{L}\p{M} '’-]{0,22}[\p{L}\p{M}]$/u;
/** Nom collectif (#163) : valeur enregistrée par langue, repli sur le défaut (jamais vide). */
function _naming(n) {
  const out = { singular: {}, plural: {} };
  for (const g of ['singular', 'plural']) for (const l of NAMING_LANGS) {
    const v = n && n[g] && typeof n[g][l] === 'string' ? n[g][l] : null;
    out[g][l] = v && NAMING_RE.test(v) ? v : DEFAULT_SETTINGS.naming[g][l];
  }
  return out;
}

const settings = () => viewCache.once('creatures.settings', _readSettings);   // #252
function _readSettings() {
  const r = conn().prepare('SELECT * FROM creature_settings WHERE id = 1').get();
  const d = _json(r?.data, {});
  return {
    drop: { ...DEFAULT_SETTINGS.drop, ...(d.drop ?? {}) },
    incubation: { ...DEFAULT_SETTINGS.incubation, ...(d.incubation ?? {}) },
    building: { ...DEFAULT_SETTINGS.building, ...(d.building ?? {}) },
    test: { ...DEFAULT_SETTINGS.test, ...(d.test ?? {}) },
    referral: { ...DEFAULT_SETTINGS.referral, ...(d.referral ?? {}) },
    starter: { ...DEFAULT_SETTINGS.starter, ...(d.starter ?? {}) },
    compat: { ...DEFAULT_SETTINGS.compat, ...(d.compat && typeof d.compat === 'object' ? d.compat : {}) },
    naming: _naming(d.naming),
    holiday: { ...DEFAULT_SETTINGS.holiday, ...(d.holiday && typeof d.holiday === 'object' ? d.holiday : {}) },
    firstDay: { ...DEFAULT_SETTINGS.firstDay, ...(d.firstDay && typeof d.firstDay === 'object' ? d.firstDay : {}) },
    anim: { mode: diglingAnim.MODES.includes(d.anim?.mode) ? d.anim.mode : DEFAULT_SETTINGS.anim.mode },
    progress: { enabled: d.progress?.enabled === true },
    hidden: HIDDEN.normalize(d.hidden),
    resonance: resonance.normalize(d.resonance),
    updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null,
  };
}

/**
 * Réglages du panel. Activer le drop RÉEL exige « GO » + une note (décision écrite du propriétaire sur plafond et
 * probabilité), une édition `active` avec un quota minage, et une probabilité > 0.
 */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const next = { drop: { ...before.drop }, incubation: { ...before.incubation }, building: { ...before.building }, test: { ...before.test }, referral: { ...before.referral },
    starter: { ...before.starter }, compat: { ...before.compat }, naming: _naming(before.naming), holiday: { ...before.holiday }, firstDay: { ...before.firstDay }, anim: { ...before.anim }, progress: { ...before.progress }, hidden: HIDDEN.normalize(before.hidden), resonance: { ...before.resonance } };
  const num = (obj, k, src, min, max, { int = true } = {}) => {
    if (src?.[k] === undefined) return;
    const v = Number(src[k]);
    if (!Number.isFinite(v) || v < min || v > max || (int && !Number.isSafeInteger(v))) throw new CreatureError(400, `${k} : ${int ? 'entier' : 'nombre'} entre ${min} et ${max}.`, 'bad_setting');
    obj[k] = v;
  };
  const inc = input.incubation, drp = input.drop;
  if (inc !== undefined) {
    if (!inc || typeof inc !== 'object') throw new CreatureError(400, 'Incubation : réglages invalides.', 'bad_setting');
    num(next.incubation, 'durationHours', inc, 1, MAX_HOURS.ordinary);
    num(next.incubation, 'fuelPerHour', inc, 0, 100, { int: false });
    num(next.incubation, 'reserveMax', inc, 1, 100_000);
    num(next.incubation, 'careIntervalHours', inc, 1, 24 * 30);
    num(next.incubation, 'slowPct', inc, 0, 100);
    num(next.incubation, 'sandboxTimeScale', inc, 1, 10_000);
    if (inc.careExpired !== undefined) {
      if (!['slow', 'pause'].includes(inc.careExpired)) throw new CreatureError(400, 'careExpired : slow ou pause.', 'bad_setting');
      next.incubation.careExpired = inc.careExpired;
    }
    if (inc.fuelItem !== undefined) {
      if (!monuments.materials().has(String(inc.fuelItem))) throw new CreatureError(400, 'Combustible : un matériau de l\'inventaire.', 'bad_material');
      next.incubation.fuelItem = String(inc.fuelItem);
    }
  }
  // #157 — bâtiment, œuf expérimental et récompense de parrainage
  const grp = (v, label) => { if (v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v))) throw new CreatureError(400, `${label} : réglages invalides.`, 'bad_setting'); return v; };
  const bld = grp(input.building, 'Incubateur'), tst = grp(input.test, 'Œuf expérimental'), ref = grp(input.referral, 'Parrainage');
  if (bld?.enabled !== undefined) next.building.enabled = bld.enabled === true;
  if (tst) {
    // Durée de recette 2 à 4 h (demande du propriétaire) ; soin et chaleur raccourcis pour tester les deux pauses
    num(next.test, 'durationHours', tst, 2, 4, { int: false });
    num(next.test, 'careIntervalMinutes', tst, 5, 240);
    num(next.test, 'fuelPerHour', tst, 0.5, 60, { int: false });
    num(next.test, 'reserveMax', tst, 1, 100);
    if (tst.careExpired !== undefined) {
      if (!['slow', 'pause'].includes(tst.careExpired)) throw new CreatureError(400, 'careExpired : slow ou pause.', 'bad_setting');
      next.test.careExpired = tst.careExpired;
    }
    num(next.test, 'slowPct', tst, 0, 100);
  }
  if (ref) {
    num(next.referral, 'referees', ref, 1, 50);
    num(next.referral, 'depth', ref, 1, 100_000);
    num(next.referral, 'minManualBlocks', ref, 0, 100_000);
    num(next.referral, 'minAccountAgeHours', ref, 0, 24 * 30);
    if (ref.editionId !== undefined) {
      const e = _edition(ref.editionId);
      if (!e) throw new CreatureError(400, 'Édition inconnue.', 'bad_edition');
      next.referral.editionId = e.id;
    }
    if (ref.enabled !== undefined) next.referral.enabled = ref.enabled === true;
  }
  // #163 — premier œuf : barème réversible (base + pas par bloc, garantie), édition ; réactivation = nouveau point de départ
  const stt = grp(input.starter, 'Premier œuf');
  if (stt) {
    num(next.starter, 'baseChancePerMillion', stt, 0, 1_000_000);
    num(next.starter, 'stepPerMillion', stt, 0, 1_000_000);
    num(next.starter, 'guaranteeBlocks', stt, 1, 100_000);
    if (stt.editionId !== undefined) {
      const e = _edition(stt.editionId);
      if (!e) throw new CreatureError(400, 'Édition inconnue.', 'bad_edition');
      next.starter.editionId = e.id;
    }
    if (stt.enabled !== undefined) next.starter.enabled = stt.enabled === true;
    if (next.starter.enabled && !before.starter.enabled) {
      const e = _edition(next.starter.editionId);
      if (!e || e.status !== 'active') throw new CreatureError(409, 'Premier œuf : l\'édition doit être « active ».', 'edition_not_active');
      if (!(e.channels.starter?.quota > 0)) throw new CreatureError(409, 'Premier œuf : quota « starter » nul dans cette édition.', 'no_quota');
      next.starter.epoch = (Number(before.starter.epoch) || 0) + 1;   // compteurs repartent de zéro : aucune attribution rétroactive
    }
  }
  const prg = grp(input.progress, 'Œufs de progression');   // #206
  if (prg?.enabled !== undefined) next.progress.enabled = prg.enabled === true;
  const hid = grp(input.hidden, 'Œufs cachés');   // #225
  if (hid) {
    for (const t of HIDDEN.TIERS) if (hid[t] !== undefined) {
      const g = grp(hid[t], `Œufs cachés (${t})`);
      num(next.hidden[t], 'chancePerMillion', g, 0, 1_000_000);
      num(next.hidden[t], 'guaranteeBlocks', g, 1, 1_000_000);
    }
    if (HIDDEN.TIERS.reduce((a, t) => a + next.hidden[t].chancePerMillion, 0) > 1_000_000) throw new CreatureError(400, 'Œufs cachés : 100 % au plus pour les trois raretés réunies.', 'bad_setting');
    if (hid.enabled !== undefined) next.hidden.enabled = hid.enabled === true;
    if (next.hidden.enabled && !before.hidden.enabled) next.hidden.epoch = before.hidden.epoch + 1;   // nouveau point de départ : aucun rétro-tirage
  }
  const rez = grp(input.resonance, 'Résonances');   // #215 : `odds` en pourcentages, les quatre niveaux ensemble
  if (rez?.enabled !== undefined) next.resonance.enabled = rez.enabled === true;
  if (rez?.odds !== undefined) {
    const odds = resonance.oddsFromPct(rez.odds);
    if (!odds) throw new CreatureError(400, 'Résonances : quatre pourcentages positifs (4 décimales au plus) dont la somme fait exactement 100.', 'bad_odds');
    next.resonance.odds = odds;
  }
  // #163 — compatibilité des incubateurs : { <id du catalogue du village> : ['*'] | [types] }
  if (input.compat !== undefined) {
    if (!input.compat || typeof input.compat !== 'object' || Array.isArray(input.compat)) throw new CreatureError(400, 'Compatibilité : réglages invalides.', 'bad_setting');
    const kinds = new Set(_incubatorKinds().map(k => k.id));
    for (const [cid, list] of Object.entries(input.compat)) {
      if (!kinds.has(cid)) throw new CreatureError(400, `Incubateur inconnu du catalogue du village : ${String(cid).slice(0, 32)}.`, 'bad_incubator');
      if (!Array.isArray(list) || !list.length || list.length > 50) throw new CreatureError(400, 'Compatibilité : liste de types (ou « * » pour tous).', 'bad_setting');
      const out = [...new Set(list.map(String))];
      if (!out.includes('*')) for (const t of out) if (!_type(t)) throw new CreatureError(400, `Type inconnu : ${t.slice(0, 32)}.`, 'bad_type');
      next.compat[cid] = out.includes('*') ? ['*'] : out;
    }
  }
  if (drp !== undefined) {
    if (!drp || typeof drp !== 'object') throw new CreatureError(400, 'Drop : réglages invalides.', 'bad_setting');
    num(next.drop, 'chancePerMillion', drp, 0, 1_000_000);
    num(next.drop, 'maxPerPlayerPerEdition', drp, 0, 100);
    if (drp.editionId !== undefined) {
      if (!_edition(drp.editionId)) throw new CreatureError(400, 'Édition inconnue.', 'bad_edition');
      next.drop.editionId = String(drp.editionId);
    }
    // #177 — pool fossile : éditions tirées par le même jet (vide = la seule editionId). Ordre conservé, doublons retirés.
    if (drp.editionIds !== undefined) {
      const list = drp.editionIds == null ? [] : drp.editionIds;
      if (!Array.isArray(list) || list.length > 30) throw new CreatureError(400, 'Pool fossile : liste de 30 éditions au plus.', 'bad_setting');
      const ids = [...new Set(list.map(x => String(x ?? '').trim()).filter(Boolean))];
      for (const id of ids) if (!_edition(id)) throw new CreatureError(400, `Pool fossile : édition inconnue (${id.slice(0, 32)}).`, 'bad_edition');
      for (const id of ids) {
        const ch = _edition(id).channels;
        if (!(ch.mining?.quota > 0)) throw new CreatureError(400, `Pool fossile : « ${id.slice(0, 32)} » n'a pas de quota minage.`, 'no_quota');
      }
      next.drop.editionIds = ids;
    }
    if (drp.audience !== undefined) {
      if (!AUDIENCES.includes(drp.audience)) throw new CreatureError(400, 'Public du drop : registered ou preview.', 'bad_setting');
      next.drop.audience = drp.audience;
    }
    if (drp.materialId !== undefined) {
      const m = drp.materialId == null || drp.materialId === '' ? null : String(drp.materialId);
      if (m !== null && !monuments.materials().has(m)) throw new CreatureError(400, 'Matériau ciblé : un matériau naturel publié du catalogue (ou vide = tous).', 'bad_material');
      next.drop.materialId = m;
    }
    if (drp.materialRarity !== undefined) {
      const r = drp.materialRarity == null || drp.materialRarity === '' ? null : String(drp.materialRarity);
      if (r !== null && !RARITIES.includes(r)) throw new CreatureError(400, `Rareté ciblée : ${RARITIES.join(', ')} (ou vide).`, 'bad_rarity');
      next.drop.materialRarity = r;
    }
    if (drp.enabled !== undefined) next.drop.enabled = drp.enabled === true;
  }
  // #168 — cadeau de Noël : interrupteur d'urgence, fenêtre (instants ISO), édition (canal « event » obligatoire). La clé
  // d'émission n'est pas réglable : une fenêtre déplacée ne redonne jamais un second œuf au même compte.
  const hol = grp(input.holiday, 'Cadeau de Noël');
  if (hol) {
    for (const k of ['startsAt', 'endsAt']) {
      if (hol[k] === undefined) continue;
      const ms = Date.parse(String(hol[k]));
      if (!Number.isFinite(ms)) throw new CreatureError(400, `Cadeau de Noël : ${k} doit être une date ISO.`, 'bad_setting');
      next.holiday[k] = new Date(ms).toISOString();
    }
    if (!(Date.parse(next.holiday.endsAt) > Date.parse(next.holiday.startsAt))) throw new CreatureError(400, 'Cadeau de Noël : la fin doit suivre le début.', 'bad_setting');
    if (Date.parse(next.holiday.endsAt) - Date.parse(next.holiday.startsAt) > 31 * 24 * HOUR) throw new CreatureError(400, 'Cadeau de Noël : fenêtre de 31 jours au plus.', 'bad_setting');
    if (hol.editionId !== undefined) {
      const e = _edition(hol.editionId);
      if (!e) throw new CreatureError(400, 'Édition inconnue.', 'bad_edition');
      next.holiday.editionId = e.id;
    }
    if (hol.enabled !== undefined) next.holiday.enabled = hol.enabled === true;
    if (next.holiday.enabled && !before.holiday.enabled) {
      const e = _edition(next.holiday.editionId);
      if (!e || e.status !== 'active') throw new CreatureError(409, 'Cadeau de Noël : l\'édition doit être « active ».', 'edition_not_active');
      if (!(e.channels.event?.quota > 0)) throw new CreatureError(409, 'Cadeau de Noël : quota « event » nul dans cette édition.', 'no_quota');
    }
  }
  const fd = grp(input.firstDay, 'Premier du mois');   // #286
  if (fd) {
    const day = v => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
    if (fd.firstDate !== undefined) {
      if (!day(String(fd.firstDate))) throw new CreatureError(400, 'Premier du mois : première date au format AAAA-MM-JJ.', 'bad_setting');
      next.firstDay.firstDate = String(fd.firstDate);
    }
    if (fd.skipMonths !== undefined) {
      const list = Array.isArray(fd.skipMonths) ? fd.skipMonths.map(String) : null;
      if (!list || list.length > 60 || list.some(m => !/^\d{4}-(0[1-9]|1[0-2])$/.test(m))) throw new CreatureError(400, 'Premier du mois : mois exclus au format AAAA-MM.', 'bad_setting');
      next.firstDay.skipMonths = [...new Set(list)].sort();
    }
    if (fd.recurring !== undefined) next.firstDay.recurring = fd.recurring === true;
    if (fd.enabled !== undefined) next.firstDay.enabled = fd.enabled === true;
    if (next.firstDay.enabled && !before.firstDay.enabled && _edition(FIRSTDAY.EDITION_ID)?.status !== 'active') throw new CreatureError(409, 'Premier du mois : l\'édition doit être « active ».', 'edition_not_active');
  }
  if (input.naming !== undefined) {   // #163 : nom collectif des créatures (Digling / Diglings), 4 langues
    const nm = input.naming;
    if (!nm || typeof nm !== 'object') throw new CreatureError(400, 'Nom collectif : réglages invalides.', 'bad_setting');
    for (const g of ['singular', 'plural']) {
      if (nm[g] === undefined) continue;
      if (!nm[g] || typeof nm[g] !== 'object') throw new CreatureError(400, 'Nom collectif : réglages invalides.', 'bad_setting');
      for (const l of NAMING_LANGS) {
        if (nm[g][l] === undefined) continue;
        const v = String(nm[g][l] ?? '').replace(/\s+/g, ' ').trim();
        if (!NAMING_RE.test(v)) throw new CreatureError(400, `Nom collectif (${g === 'singular' ? 'singulier' : 'pluriel'} ${l.toUpperCase()}) : 2 à 24 lettres (espaces, tirets et apostrophes admis).`, 'bad_naming');
        next.naming[g] = { ...next.naming[g], [l]: v };
      }
    }
  }
  const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (input.anim !== undefined) {   // #185 : ouverture à tous = décision du propriétaire après le prototype
    const mode = input.anim?.mode;
    if (!diglingAnim.MODES.includes(mode)) throw new CreatureError(400, 'Animations : off, test ou public.', 'bad_setting');
    if (mode === 'public' && before.anim.mode !== 'public') {
      if (input.go !== 'GO') throw new CreatureError(400, 'Animations pour tous : tape « GO » (décision du propriétaire après le prototype).', 'go_required');
      if (note.length < 3) throw new CreatureError(400, 'Animations pour tous : note obligatoire (référence de la décision).', 'note_required');
    }
    next.anim.mode = mode;
  }
  if (next.drop.enabled && !before.drop.enabled) {
    if (input.go !== 'GO') throw new CreatureError(400, 'Drop réel : tape « GO » (décision écrite du propriétaire sur plafond et probabilité).', 'go_required');
    if (note.length < 3) throw new CreatureError(400, 'Drop réel : note obligatoire (référence de la décision du propriétaire).', 'note_required');
    const e = _edition(next.drop.editionId);
    if (!e || e.status !== 'active') throw new CreatureError(409, 'Drop réel : l\'édition doit être « active ».', 'edition_not_active');
    if (!(e.channels.mining?.quota > 0)) throw new CreatureError(409, 'Drop réel : quota minage nul.', 'no_quota');
    if (!(next.drop.chancePerMillion > 0)) throw new CreatureError(409, 'Drop réel : probabilité nulle.', 'no_chance');
    const sp = _species(e.speciesId);
    if (!sp || sp.catalogStatus !== 'published') throw new CreatureError(409, 'Drop réel : publie d\'abord la fiche de l\'espèce (catalogue et visuels validés).', 'species_not_published');
    next.drop.epoch = (Number(before.drop.epoch) || 0) + 1;   // nouvelle activation : curseurs repartent de zéro (aucun rétro-drop)
  }
  const changes = {};
  for (const g of ['drop', 'incubation', 'building', 'test', 'referral', 'starter', 'compat', 'naming', 'holiday', 'firstDay', 'anim', 'progress', 'hidden', 'resonance']) for (const k of Object.keys(next[g])) {
    if (JSON.stringify(next[g][k]) !== JSON.stringify(before[g][k])) changes[`${g}.${k}`] = { from: before[g][k], to: next[g][k] };
  }
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare("UPDATE creature_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(next), actor);
      _audit('settings', { ...changes, ...(note ? { note } : {}) }, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

function _speciesDef(s) {
  return { stats: s.stats, variancePct: s.variancePct, staminaMax: s.staminaMax, skills: s.skills, variants: s.variants, ...(s.talents ? { talents: s.talents } : {}),
    ...(s.incubation ? { incubation: s.incubation } : {}), ...(s.bestiary && s.bestiary !== 'auto' ? { bestiary: s.bestiary } : {}),
    // #177 : régime alimentaire propre à l'espèce (métadonnée #170, aucun effet)
    ...(DIETS.includes(s.diet) ? { diet: s.diet, ...(s.dietDetail ? { dietDetail: String(s.dietDetail).slice(0, 24) } : {}) } : {}) };
}
function _speciesRow(r) {
  const d = _json(r.def, {});
  return { id: r.id, status: r.status, rarity: r.rarity, icon: r.icon, color: r.color, image: r.image, eggImage: r.egg_image ?? null,
    names: _json(r.names, {}), descriptions: _json(r.descriptions, {}), briefs: _json(r.briefs, {}),
    stats: d.stats ?? {}, variancePct: d.variancePct ?? 0, staminaMax: d.staminaMax ?? 100, skills: d.skills ?? { active: [], passive: [] }, variants: d.variants ?? [], talents: d.talents ?? null, incubation: d.incubation ?? null,
    diet: DIETS.includes(d.diet) ? d.diet : null, dietDetail: DIETS.includes(d.diet) ? (d.dietDetail ?? null) : null,
    typeId: r.type_id ?? null, bestiary: BESTIARY_MODES.includes(d.bestiary) ? d.bestiary : 'auto',
    catalogStatus: r.catalog_status === 'published' ? 'published' : 'draft', published: _json(r.published, null), publishedAt: r.published_at ?? null, publishedBy: r.published_by ?? null,
    updatedAt: r.updated_at, updatedBy: r.updated_by };
}
/** Champs de la fiche montrés aux joueurs : figés à la publication (le brouillon peut évoluer sans rien changer en jeu). */
const PUBLIC_FIELDS = ['names', 'descriptions', 'rarity', 'icon', 'color', 'image', 'eggImage', 'talents'];
const _publicSnapshot = sp => Object.fromEntries(PUBLIC_FIELDS.map(k => [k, sp[k] ?? null]));
function species() { return viewCache.once('creatures.species', () => conn().prepare('SELECT * FROM creature_species ORDER BY id').all().map(_speciesRow)); }
const _species = id => viewCache.once(`creatures.species:${id}`, () => _readSpecies(id));
const _readSpecies = id => { const r = conn().prepare('SELECT * FROM creature_species WHERE id = ?').get(String(id ?? '')); return r ? _speciesRow(r) : null; };

// ── #163 : types d'espèces (descriptifs, extensibles) ───────────────────────────
const _typeRow = r => ({ id: r.id, status: r.status === 'hidden' ? 'hidden' : 'active', icon: r.icon ?? null, color: r.color ?? null, sort: r.sort, names: _json(r.names, {}),
  updatedAt: r.updated_at, updatedBy: r.updated_by });
function types() { return viewCache.once('creatures.types', () => conn().prepare('SELECT * FROM creature_types ORDER BY sort, id').all().map(_typeRow)); }
function _type(id) { const r = conn().prepare('SELECT * FROM creature_types WHERE id = ?').get(String(id ?? '')); return r ? _typeRow(r) : null; }
/** Ajoute ou modifie un type (panel). Jamais supprimé : « hidden » le retire des listes sans toucher les espèces. */
function saveType(id, input = {}, { actor = 'admin' } = {}) {
  const key = String(id ?? '');
  if (!ID_RE.test(key)) throw new CreatureError(400, 'Identifiant : minuscules, chiffres et _ (2 à 32).', 'bad_id');
  const old = _type(key);
  const v = old ? { ...old } : { status: 'active', icon: '❔', color: '#888888', sort: 100, names: {} };
  if (input.status !== undefined) { if (!TYPE_STATUSES.includes(input.status)) throw new CreatureError(400, 'Statut : active ou hidden.', 'bad_status'); v.status = input.status; }
  if (input.icon !== undefined) { const t = String(input.icon ?? '').trim(); if (!t || [...t].length > 4) throw new CreatureError(400, 'Pictogramme : 1 à 4 caractères.', 'bad_icon'); v.icon = t; }
  if (input.color !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(String(input.color))) throw new CreatureError(400, 'Couleur : #rrggbb.', 'bad_color'); v.color = String(input.color); }
  if (input.sort !== undefined) { const n = Number(input.sort); if (!Number.isSafeInteger(n) || n < 0 || n > 10_000) throw new CreatureError(400, 'Ordre : entier 0–10000.', 'bad_sort'); v.sort = n; }
  if (input.names !== undefined) v.names = _texts(input.names, 30, 'Nom du type', { required: true });
  if (!v.names.fr) throw new CreatureError(400, 'Nom français obligatoire.', 'bad_text');
  return db.runTransaction(() => {
    conn().prepare(`INSERT INTO creature_types (id, status, icon, color, sort, names, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, icon = excluded.icon, color = excluded.color, sort = excluded.sort, names = excluded.names,
        updated_at = datetime('now'), updated_by = excluded.updated_by`).run(key, v.status, v.icon, v.color, v.sort, JSON.stringify(v.names), actor);
    _audit(old ? 'type_update' : 'type_add', { id: key, from: old ? { ...old, updatedAt: undefined } : null, to: { ...v, updatedAt: undefined } }, actor);
    return _type(key);
  });
}

/** Incubateurs du catalogue du village (kind « incubator ») : base de la compatibilité configurable. */
function _incubatorKinds() {
  try { return conn().prepare("SELECT id, names, status FROM village_catalog WHERE kind = 'incubator' ORDER BY sort, id").all().map(r => ({ id: r.id, names: _json(r.names, {}), status: r.status })); }
  catch (_) { return []; }
}
/** Types acceptés par un incubateur du catalogue : réglage du panel, sinon UNIVERSEL (l'incubateur actuel, et tout futur sans réglage). */
function incubatorAccepts(catalogId, typeId, compat = settings().compat) {
  const list = Array.isArray(compat?.[catalogId]) ? compat[catalogId] : ['*'];
  return list.includes('*') || (typeId != null && list.includes(typeId));
}

/**
 * #168 — classe d'un œuf : 'event' si son ÉDITION est de catégorie « event » (modèle serveur, jamais un texte ni un type
 * élémentaire), sinon 'ordinary'. Classe d'un incubateur : `meta.eggClass` de son entrée du catalogue du village ('event'
 * pour l'incubateur événementiel), sinon 'ordinary'. Règle de placement : classes IDENTIQUES (en plus de la compatibilité
 * de type #163). L'incubateur de TEST du bac à sable reste universel. Une incubation déjà en cours n'est jamais déplacée.
 */
function eggClass(egg) {
  const r = egg?.editionId ? conn().prepare('SELECT category FROM creature_editions WHERE id = ?').get(String(egg.editionId)) : null;
  return r?.category === 'event' ? 'event' : 'ordinary';
}
const _incClass = meta => (_json(meta, null)?.eggClass === 'event' ? 'event' : 'ordinary');
/** Identifiant du catalogue de l'incubateur d'une classe (lien « construire » côté joueur), ou null. */
function incubatorTypeFor(cls) {
  try {
    return conn().prepare("SELECT id, meta FROM village_catalog WHERE kind = 'incubator' AND status != 'hidden' ORDER BY sort, id").all()
      .find(r => _incClass(r.meta) === cls)?.id ?? null;
  } catch (_) { return null; }
}

/**
 * #199 — ce compte peut-il se procurer du bois ? Seule source réelle : l'expédition d'un Digling éclos (hors recette). Expéditions ordinaires en pause : Niviko en rapporte encore de son monde.
 * `open` = expéditions publiques avec une destination qui en rapporte ; `creature` = il a déjà de quoi partir ; sinon `incubator` = bâtiment requis.
 */
function woodSource(userId) {
  const s = require('./creatureExplore').settings();
  const everywhere = !!s.harvest.activeAt;
  const open = s.normal.enabled && s.zones.some(z => z.status === 'active' && (everywhere || z.rewards.some(r => r.item === 'bois')));
  if (!open && everywhere && s.givre.enabled && conn().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL AND NOT test AND species_id = ? LIMIT 1").get(userId, s.givre.speciesId)) {
    return { open: true, creature: true, incubator: incubatorTypeFor('ordinary') };
  }
  const creature = !!conn().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL AND NOT test LIMIT 1").get(userId);
  return { open, creature, incubator: incubatorTypeFor('ordinary') };
}

// ── #163 : numéro public individuel (#0001, #0002…) ─────────────────────────────
/** Format public : « #0001 » (4 chiffres au moins, puis plus si besoin). */
const publicId = n => (Number.isSafeInteger(n) && n > 0 ? `#${String(n).padStart(4, '0')}` : null);
/** Créature RÉELLE publique (ni synthétique, ni de recette) : seule à recevoir un numéro de la série publique. */
const _publicSeries = c => c.scope === 'real' && !c.synthetic && !c.test;
/** Numéro suivant, attribué DANS la transaction de l'éclosion (compteur monotone : jamais réutilisé, même après un retrait). */
function _nextPublicNo() {
  conn().prepare('UPDATE creature_public_counter SET last = last + 1 WHERE id = 1').run();
  return conn().prepare('SELECT last FROM creature_public_counter WHERE id = 1').get().last;
}
/** Migration sûre et idempotente : numérote, dans l'ordre d'éclosion, les créatures publiques existantes sans numéro. */
function _backfillPublicNumbers() {
  db.runTransaction(() => {
    const rows = conn().prepare("SELECT uuid FROM creatures WHERE scope = 'real' AND synthetic = 0 AND test = 0 AND public_no IS NULL ORDER BY hatched_at, rowid").all();
    for (const r of rows) conn().prepare('UPDATE creatures SET public_no = ? WHERE uuid = ? AND public_no IS NULL').run(_nextPublicNo(), r.uuid);
    if (rows.length) _audit('public_numbers_backfill', { count: rows.length }, 'migration #163');
  });
}

function _texts(o, max, label, { required = false } = {}) {
  const src = o && typeof o === 'object' ? o : {};
  const t = {};
  for (const l of LANGS) { const s = String(src[l] ?? '').trim(); if (s.length > max) throw new CreatureError(400, `${label}.${l} trop long.`, 'bad_text'); if (s) t[l] = s; }
  if (required && !t.fr) throw new CreatureError(400, `${label} : français obligatoire.`, 'bad_text');
  return t;
}

/**
 * Talents (#153) : production (ressource exclusive) et bonus de minage ciblé. Seuls les champs réglables du catalogue sont
 * acceptés ; le bonus de minage reste ADDITIF (+0 à +5 par coup, un seul matériau naturel publié) et manuel ; `active`
 * ne peut pas être forcé à true depuis le panel tant que le moteur n'est pas branché (lot créatures #135).
 */
function _checkTalents(input, old) {
  if (input === null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw new CreatureError(400, 'Talents : objet attendu.', 'bad_talents');
  const out = old ? structuredClone(old) : {};
  if (input.mining !== undefined) {
    const m = input.mining;
    if (m === null) delete out.mining;
    else {
      if (typeof m !== 'object') throw new CreatureError(400, 'Talent de minage invalide.', 'bad_talents');
      const t = { ...(out.mining ?? { id: 'affinite', names: {}, descriptions: {} }) };
      if (m.materialId !== undefined) {
        if (!monuments.materials().has(String(m.materialId))) throw new CreatureError(400, 'Talent de minage : matériau naturel publié du catalogue.', 'bad_material');
        t.materialId = String(m.materialId);
      }
      if (m.flatDamage !== undefined) {
        const n = Number(m.flatDamage);
        if (!Number.isSafeInteger(n) || n < 0 || n > 5) throw new CreatureError(400, 'Talent de minage : dégât additif entier 0–5.', 'bad_talents');
        t.flatDamage = n;
      }
      if (m.names !== undefined) t.names = _texts(m.names, 40, 'Talent de minage', { required: true });
      if (m.descriptions !== undefined) t.descriptions = _texts(m.descriptions, 280, 'Talent de minage');
      t.manualOnly = true; t.active = false;
      if (!t.materialId) throw new CreatureError(400, 'Talent de minage : matériau obligatoire.', 'bad_material');
      out.mining = t;
    }
  }
  if (input.production !== undefined) {
    const p = input.production;
    if (p === null) delete out.production;
    else {
      if (typeof p !== 'object' || !out.production) throw new CreatureError(400, 'Talent de production : seuls les textes sont réglables.', 'bad_talents');
      const t = { ...out.production };
      if (p.names !== undefined) t.names = _texts(p.names, 40, 'Talent de production', { required: true });
      if (p.descriptions !== undefined) t.descriptions = _texts(p.descriptions, 280, 'Talent de production');
      t.active = false;
      out.production = t;
    }
  }
  return Object.keys(out).length ? out : null;
}

/** Bonus de minage d'une espèce pour un bloc (pur, prêt pour le moteur #135) : +flatDamage additif, coup manuel, matériau ciblé. */
function miningTalentBonus(talents, { blockId, manual = true, hatched = false } = {}) {
  const m = talents?.mining;
  if (!m || !hatched || !manual || !m.materialId || blockId !== m.materialId) return 0;
  return Math.max(0, Math.min(5, Math.floor(Number(m.flatDamage) || 0)));
}

/** Ressources exclusives des créatures (source « creatures » du catalogue générique #142) : fiches PUBLIÉES seulement. */
function talentResources() {
  const out = [];
  for (const sp of species()) {
    const r = sp.catalogStatus === 'published' ? sp.published?.talents?.production?.resource : null;
    if (r?.id) out.push({ id: r.id, names: r.names, category: 'creature', rarity: r.rarity ?? null, icon: r.icon ?? null, color: r.color ?? null });
  }
  return out;
}

/** #243 — avis sur le nom d'une espèce (nouvelle ou non), comparé à TOUT le catalogue, masquées et brouillons compris. Admin seulement. */
function nameReview(id, names) {
  const r = diglingNames.review(names, species(), { id: String(id ?? '') });
  return { ...r, messages: diglingNames.messages(r) };
}

/** Pool validé d'une espèce (stats, compétences, variantes) : contrôlé ici, jamais généré par IA. */
function saveSpecies(id, input = {}, { actor = 'admin' } = {}) {
  const key = String(id ?? '');
  if (!ID_RE.test(key)) throw new CreatureError(400, 'Identifiant : minuscules, chiffres et _ (2 à 32).', 'bad_id');
  const old = _species(key);
  const v = old ? { ...old } : { status: 'active', rarity: 'rare', icon: '🥚', color: '#d98a1f', image: null, names: {}, descriptions: {}, stats: { hp: 100, atk: 10, def: 10, shield: 5, speed: 10 }, variancePct: 10, staminaMax: 100, skills: { active: [], passive: [] }, variants: [{ id: 'normal', weight: 1, names: { fr: 'Normal' } }] };
  if (input.status !== undefined) { if (!['active', 'hidden'].includes(input.status)) throw new CreatureError(400, 'Statut : active ou hidden.', 'bad_status'); v.status = input.status; }
  if (input.rarity !== undefined) { if (!RARITIES.includes(input.rarity)) throw new CreatureError(400, 'Rareté inconnue.', 'bad_rarity'); v.rarity = input.rarity; }
  if (input.icon !== undefined) { const s = String(input.icon ?? '').trim(); if (!s || [...s].length > 4) throw new CreatureError(400, 'Pictogramme : 1 à 4 caractères.', 'bad_icon'); v.icon = s; }
  if (input.color !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(String(input.color))) throw new CreatureError(400, 'Couleur : #rrggbb.', 'bad_color'); v.color = String(input.color); }
  if (input.names !== undefined) v.names = _texts(input.names, 40, 'Nom', { required: true });
  if (input.descriptions !== undefined) v.descriptions = _texts(input.descriptions, 280, 'Description');
  if (!v.names.fr) throw new CreatureError(400, 'Nom français obligatoire.', 'bad_text');
  if (!old || LANGS.some(l => (v.names[l] ?? '') !== (old.names[l] ?? ''))) {   // #243 : un nom NOUVEAU n'est jamais celui d'une autre espèce ; noms en place non contrôlés
    const taken = nameReview(key, v.names).exact.filter(x => !old || !Object.values(old.names).includes(x.proposed));
    if (taken.length) throw new CreatureError(409, `Nom « ${taken[0].proposed} » déjà pris par ${taken[0].name} (${taken[0].id}) : choisis un autre nom.`, 'name_taken');
  }
  if (input.stats !== undefined) {
    const s = {};
    for (const k of STAT_KEYS) { const n = Number(input.stats?.[k]); if (!Number.isSafeInteger(n) || n < 0 || n > 100_000) throw new CreatureError(400, `Stat ${k} : entier 0–100000.`, 'bad_stats'); s[k] = n; }
    v.stats = s;
  }
  if (input.variancePct !== undefined) { const n = Number(input.variancePct); if (!Number.isSafeInteger(n) || n < 0 || n > 50) throw new CreatureError(400, 'Variance : 0 à 50 %.', 'bad_stats'); v.variancePct = n; }
  if (input.diet !== undefined) {   // #177 / #170 : régime (métadonnée, aucun effet) ; vide = non défini
    const d = input.diet == null || input.diet === '' ? null : String(input.diet);
    if (d !== null && !DIETS.includes(d)) throw new CreatureError(400, `Régime : ${DIETS.join(', ')} (ou vide).`, 'bad_diet');
    if (d !== v.diet) v.dietDetail = null;   // une spécialisation ne survit pas à un changement de régime
    v.diet = d;
  }
  if (input.dietDetail !== undefined) {   // #170 : spécialisation, propre au régime principal
    const x = input.dietDetail == null || input.dietDetail === '' ? null : String(input.dietDetail);
    if (x !== null && !(Object.hasOwn(forage.DIET_DETAILS, x) && forage.DIET_DETAILS[x].of === v.diet)) throw new CreatureError(400, `Spécialisation : ${Object.entries(forage.DIET_DETAILS).map(([k, y]) => `${k} (${y.of})`).join(', ')} (ou vide).`, 'bad_diet');
    v.dietDetail = x;
  }
  if (input.staminaMax !== undefined) { const n = Number(input.staminaMax); if (!Number.isSafeInteger(n) || n < 1 || n > 100_000) throw new CreatureError(400, 'Stamina max : 1 à 100000.', 'bad_stats'); v.staminaMax = n; }
  if (input.skills !== undefined) {
    const sk = { active: [], passive: [] };
    for (const kind of ['active', 'passive']) {
      const list = input.skills?.[kind] ?? [];
      if (!Array.isArray(list) || list.length > 20) throw new CreatureError(400, `Compétences ${kind} : liste de 20 au plus.`, 'bad_skills');
      for (const x of list) {
        if (!ID_RE.test(String(x?.id ?? ''))) throw new CreatureError(400, 'Compétence : identifiant invalide.', 'bad_skills');
        const o = { id: x.id, names: _texts(x.names, 40, `Compétence ${x.id}`, { required: true }) };
        if (kind === 'active') {
          for (const f of ['cost', 'cooldownS']) { const n = Number(x[f] ?? 0); if (!Number.isSafeInteger(n) || n < 0 || n > 100_000) throw new CreatureError(400, `Compétence ${x.id} : ${f} invalide.`, 'bad_skills'); o[f] = n; }
        }
        sk[kind].push(o);
      }
    }
    v.skills = sk;
  }
  if (input.briefs !== undefined) {
    const b = {};
    for (const which of ['creature', 'egg']) {
      const x = input.briefs?.[which];
      if (x == null) continue;
      const o = {};
      for (const [f, max] of [['subject', 300], ['details', 600], ['palette', 300]]) {
        const t = String(x[f] ?? '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s{2,}/g, ' ').trim();
        if (t.length > max) throw new CreatureError(400, `Consigne ${which}.${f} trop longue.`, 'bad_text');
        if (t) o[f] = t;
      }
      if (Object.keys(o).length) b[which] = o;
    }
    v.briefs = b;
  }
  if (input.variants !== undefined) {
    const list = input.variants;
    if (!Array.isArray(list) || !list.length || list.length > 20) throw new CreatureError(400, 'Variantes : 1 à 20.', 'bad_variants');
    v.variants = list.map(x => {
      if (!ID_RE.test(String(x?.id ?? ''))) throw new CreatureError(400, 'Variante : identifiant invalide.', 'bad_variants');
      const w = Number(x.weight); if (!Number.isSafeInteger(w) || w < 0 || w > 1_000_000) throw new CreatureError(400, `Variante ${x.id} : poids invalide.`, 'bad_variants');
      return { id: x.id, weight: w, names: _texts(x.names, 40, `Variante ${x.id}`, { required: true }) };
    });
    if (!v.variants.some(x => x.weight > 0)) throw new CreatureError(400, 'Variantes : au moins un poids > 0.', 'bad_variants');
  }
  if (input.talents !== undefined) v.talents = _checkTalents(input.talents, old?.talents ?? null);
  // #157 — paramètres d'incubation NORMAUX de l'espèce (réglables dans le JSON de la fiche ; null = réglages communs).
  // Appliqués aux œufs placés APRÈS l'enregistrement (une incubation en cours garde ses paramètres figés).
  if (input.incubation !== undefined) v.incubation = _checkIncubation(input.incubation);
  // #163 — type (descriptif, aucun effet) et visibilité dans le bestiaire (auto : espèce publiée avec une source publique active)
  if (input.typeId !== undefined) {
    const t = input.typeId == null || input.typeId === '' ? null : String(input.typeId);
    if (t !== null && !_type(t)) throw new CreatureError(400, 'Type inconnu.', 'bad_type');
    v.typeId = t;
  }
  if (input.bestiary !== undefined) {
    if (!BESTIARY_MODES.includes(input.bestiary)) throw new CreatureError(400, 'Bestiaire : auto, shown ou hidden.', 'bad_bestiary');
    v.bestiary = input.bestiary;
  }
  return db.runTransaction(() => {
    conn().prepare(`INSERT INTO creature_species (id, status, rarity, icon, color, image, names, descriptions, def, briefs, type_id, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, rarity = excluded.rarity, icon = excluded.icon, color = excluded.color, names = excluded.names,
        descriptions = excluded.descriptions, def = excluded.def, briefs = excluded.briefs, type_id = excluded.type_id, updated_at = datetime('now'), updated_by = excluded.updated_by`)
      .run(key, v.status, v.rarity, v.icon, v.color, v.image ?? null, JSON.stringify(v.names), JSON.stringify(v.descriptions), JSON.stringify(_speciesDef(v)),
        v.briefs && Object.keys(v.briefs).length ? JSON.stringify(v.briefs) : null, v.typeId ?? null, actor);
    _audit(old ? 'species_update' : 'species_add', { id: key, from: old ? { ...old, updatedAt: undefined } : null, to: { ...v, updatedAt: undefined } }, actor);
    return _species(key);
  });
}

/**
 * Visuel de la fiche (brouillon) appliqué depuis l'atelier d'icônes (cible `creature:<espèce>` ou `creature:<espèce>/oeuf`).
 * Rien n'est visible en jeu avant la publication de la fiche ; après publication, le visuel publié ne change qu'à une
 * nouvelle publication.
 */
function setSpeciesImage(id, which, url, { actor = 'admin' } = {}) {
  const sp = _species(id);
  if (!sp) throw new CreatureError(404, 'Espèce inconnue.', 'bad_species');
  if (!['creature', 'egg'].includes(which)) throw new CreatureError(400, 'Visuel : creature ou egg.', 'bad_visual');
  if (url != null && !/^\/media\/icons\/[a-f0-9]{16}\.webp$/.test(String(url))) throw new CreatureError(400, 'Image invalide.', 'bad_visual');
  const col = which === 'egg' ? 'egg_image' : 'image';
  db.runTransaction(() => {
    conn().prepare(`UPDATE creature_species SET ${col} = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?`).run(url ?? null, actor, sp.id);
    _audit('species_visual', { id: sp.id, which, from: which === 'egg' ? sp.eggImage : sp.image, to: url ?? null }, actor);
  });
  return _species(sp.id);
}

/**
 * Publication EXPLICITE de la fiche (décision du 17/12 16:27 : « brouillon puis publication explicite », « aucun drop
 * avant validation propriétaire du catalogue/visuels ») : « GO » + note, nom FR, et deux visuels (créature + œuf) appliqués
 * depuis l'atelier — ou la case « visuels provisoires validés » cochée par le propriétaire. La fiche publiée est figée.
 */
function publishSpecies(id, { go, note, provisionalVisuals = false } = {}, { actor = 'admin' } = {}) {
  const sp = _species(id);
  if (!sp) throw new CreatureError(404, 'Espèce inconnue.', 'bad_species');
  const n = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (go !== 'GO') throw new CreatureError(400, 'Publication : tape « GO » (validation du propriétaire).', 'go_required');
  if (n.length < 3) throw new CreatureError(400, 'Publication : note obligatoire (référence de la décision).', 'note_required');
  if (!sp.names.fr) throw new CreatureError(400, 'Nom français obligatoire.', 'bad_text');
  if (sp.status !== 'active') throw new CreatureError(409, 'Espèce masquée : rien à publier.', 'species_hidden');
  const missing = [!sp.image && 'créature', !sp.eggImage && 'œuf'].filter(Boolean);
  if (missing.length && provisionalVisuals !== true) {
    throw new CreatureError(409, `Visuel manquant (${missing.join(', ')}) : applique une image validée depuis l'atelier, ou coche « visuels provisoires validés ».`, 'visuals_missing', { missing });
  }
  const snap = _publicSnapshot(sp);
  db.runTransaction(() => {
    conn().prepare(`UPDATE creature_species SET catalog_status = 'published', published = ?, published_at = datetime('now'), published_by = ? WHERE id = ?`)
      .run(JSON.stringify(snap), actor, sp.id);
    _audit('species_publish', { id: sp.id, note: n, provisionalVisuals: missing.length ? true : false, published: snap, before: sp.published }, actor);
  });
  return _species(sp.id);
}

const _edition = id => viewCache.once(`creatures.edition:${id}`, () => _readEdition(id));
/**
 * Éditions d'un tirage ou des paliers, dans l'ordre demandé (null si inconnue) : deux lectures en tout au lieu de quatre par édition, à chaque sauvegarde (#140).
 * Sans noms ni `hatched` ni `creatures`, inutiles ici. Dans une vue, les éditions complètes déjà lues servent.
 */
function _editionsLean(ids) {
  if (viewCache.active()) return ids.map(id => _edition(id));
  const rows = new Map(conn().prepare('SELECT * FROM creature_editions').all().map(r => [r.id, r])), chans = new Map();
  for (const c of conn().prepare('SELECT edition_id, channel, quota, issued FROM creature_edition_channels').all()) chans.set(c.edition_id, [...(chans.get(c.edition_id) ?? []), c]);
  return ids.map(id => _editionOf(rows.get(String(id ?? '')), chans.get(String(id ?? '')) ?? [], true));
}
/** Ce qu'un tirage doit savoir de chaque espèce : Map id → { status, rarity, typeId, catalogStatus }, sans ouvrir les fiches (#140). */
const _speciesLean = () => new Map(conn().prepare('SELECT id, status, rarity, type_id, catalog_status FROM creature_species').all()
  .map(r => [r.id, { status: r.status, rarity: r.rarity, typeId: r.type_id ?? null, catalogStatus: r.catalog_status === 'published' ? 'published' : 'draft' }]));
function _readEdition(id) {
  const r = conn().prepare('SELECT * FROM creature_editions WHERE id = ?').get(String(id ?? ''));
  return _editionOf(r, r ? conn().prepare('SELECT channel, quota, issued FROM creature_edition_channels WHERE edition_id = ?').all(r.id) : []);
}
function _editionOf(r, rows, lean = false) {
  if (!r) return null;
  const channels = {};
  for (const c of rows) channels[c.channel] = { quota: c.quota, issued: c.issued };
  for (const ch of CHANNELS) channels[ch] = channels[ch] ?? { quota: 0, issued: 0 };
  const issued = Object.values(channels).reduce((a, c) => a + c.issued, 0);
  const q = sql => conn().prepare(sql).get(r.id).n;
  return { id: r.id, speciesId: r.species_id, cap: r.cap, status: r.status, minDepth: r.min_depth ?? 0, category: EDITION_CATEGORIES.includes(r.category) ? r.category : 'ordinary',
    ...(lean ? {} : { names: _json(r.names, {}) }), channels, issued,
    remaining: Math.max(0, r.cap - issued),
    ...(lean ? {} : { hatched: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND edition_id = ? AND status = 'hatched'"),
    creatures: q("SELECT COUNT(*) n FROM creatures WHERE scope = 'real' AND synthetic = 0 AND edition_id = ?") }),
    createdAt: r.created_at, updatedAt: r.updated_at, updatedBy: r.updated_by };
}
function editions() { return conn().prepare('SELECT id FROM creature_editions ORDER BY created_at, id').all().map(r => _edition(r.id)); }

/**
 * Édition : plafond global unique + sous-quotas par canal. Somme des quotas ≤ plafond ; jamais sous ce qui est déjà
 * émis (aucune rétro-suppression) ; espèce verrouillée dès le premier œuf réel.
 */
function saveEdition(id, input = {}, { actor = 'admin' } = {}) {
  const key = String(id ?? '');
  if (!ID_RE.test(key)) throw new CreatureError(400, 'Identifiant : minuscules, chiffres et _ (2 à 32).', 'bad_id');
  return db.runTransaction(() => {
    const old = _edition(key);
    const v = old ? { speciesId: old.speciesId, cap: old.cap, status: old.status, minDepth: old.minDepth, category: old.category, names: old.names, quotas: Object.fromEntries(CHANNELS.map(c => [c, old.channels[c].quota])) }
      : { speciesId: null, cap: 0, status: 'draft', minDepth: 0, category: 'ordinary', names: {}, quotas: Object.fromEntries(CHANNELS.map(c => [c, 0])) };
    // #168 — catégorie de l'édition : 'event' (œufs d'événement → incubateur événementiel obligatoire) ou 'ordinary'.
    // Ne touche que les PROCHAINS placements : une incubation en cours termine son cycle dans son bâtiment actuel.
    if (input.category !== undefined) {
      if (!EDITION_CATEGORIES.includes(input.category)) throw new CreatureError(400, 'Catégorie : ordinary ou event.', 'bad_category');
      v.category = input.category;
    }
    if (input.speciesId !== undefined) {
      if (!_species(input.speciesId)) throw new CreatureError(400, 'Espèce inconnue.', 'bad_species');
      if (old && old.speciesId !== input.speciesId && old.issued > 0) throw new CreatureError(409, 'Espèce verrouillée : des œufs de cette édition existent déjà.', 'species_locked');
      v.speciesId = String(input.speciesId);
    }
    if (!v.speciesId) throw new CreatureError(400, 'Espèce obligatoire.', 'bad_species');
    if (input.cap !== undefined) { const n = Number(input.cap); if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000) throw new CreatureError(400, 'Plafond : entier 0–1000000.', 'bad_cap'); v.cap = n; }
    if (input.status !== undefined) { if (!EDITION_STATUSES.includes(input.status)) throw new CreatureError(400, 'Statut : draft, active ou closed.', 'bad_status'); v.status = input.status; }
    // Palier de profondeur VALIDÉE par le serveur (m, inclus) : indépendant de la rareté et de la probabilité (décision 16:28)
    if (input.minDepth !== undefined) { const n = Number(input.minDepth); if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000) throw new CreatureError(400, 'Profondeur minimale : entier 0–1000000.', 'bad_depth'); v.minDepth = n; }
    // Publication explicite de l'édition (brouillon → active) : « GO » + note, fiche de l'espèce publiée
    const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (v.status === 'active' && old?.status !== 'active') {
      if (input.go !== 'GO') throw new CreatureError(400, 'Publication de l\'édition : tape « GO » (quotas et palier validés par le propriétaire).', 'go_required');
      if (note.length < 3) throw new CreatureError(400, 'Publication de l\'édition : note obligatoire.', 'note_required');
    }
    if (input.names !== undefined) v.names = _texts(input.names, 60, 'Nom', { required: true });
    if (!v.names.fr) throw new CreatureError(400, 'Nom français obligatoire.', 'bad_text');
    if (input.channels !== undefined) {
      for (const [ch, q] of Object.entries(input.channels ?? {})) {
        if (!CHANNELS.includes(ch)) throw new CreatureError(400, `Canal inconnu : ${String(ch).slice(0, 20)}.`, 'bad_channel');
        const n = Number(q); if (!Number.isSafeInteger(n) || n < 0) throw new CreatureError(400, `Quota ${ch} invalide.`, 'bad_quota');
        if (old && n < old.channels[ch].issued) throw new CreatureError(409, `Quota ${ch} : déjà ${old.channels[ch].issued} œuf(s) émis.`, 'below_issued');
        v.quotas[ch] = n;
      }
    }
    if (old && v.cap < old.issued) throw new CreatureError(409, `Plafond : déjà ${old.issued} œuf(s) émis.`, 'below_issued');
    // #184 : l'espèce d'une grotte ne vient que de son nid, et ce canal ne donne qu'elle
    const caveOnly = CAVES_184.CAVES.some(c => c.speciesId === v.speciesId);
    if (Object.entries(v.quotas).some(([ch, n]) => n > 0 && (ch === 'cave') !== caveOnly)) throw new CreatureError(400, 'Canal « cave » : réservé aux espèces des grottes, qui n\'ont aucun autre canal.', 'cave_exclusive');
    const sum = Object.values(v.quotas).reduce((a, b) => a + b, 0);
    if (sum > v.cap) throw new CreatureError(400, `Somme des quotas (${sum}) supérieure au plafond (${v.cap}).`, 'quota_over_cap');
    if (v.status === 'active' && old?.status !== 'active' && _species(v.speciesId)?.catalogStatus !== 'published') {
      throw new CreatureError(409, 'Publication de l\'édition : publie d\'abord la fiche de l\'espèce (catalogue et visuels).', 'species_not_published');
    }
    conn().prepare(`INSERT INTO creature_editions (id, species_id, cap, status, names, min_depth, category, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET species_id = excluded.species_id, cap = excluded.cap, status = excluded.status, names = excluded.names,
        min_depth = excluded.min_depth, category = excluded.category, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(key, v.speciesId, v.cap, v.status, JSON.stringify(v.names), v.minDepth, v.category, actor);
    for (const ch of CHANNELS) {
      conn().prepare(`INSERT INTO creature_edition_channels (edition_id, channel, quota) VALUES (?, ?, ?)
        ON CONFLICT(edition_id, channel) DO UPDATE SET quota = excluded.quota`).run(key, ch, v.quotas[ch]);
    }
    _audit(old ? 'edition_update' : 'edition_add', { id: key, from: old ? { cap: old.cap, status: old.status, speciesId: old.speciesId, minDepth: old.minDepth, category: old.category, quotas: Object.fromEntries(CHANNELS.map(c => [c, old.channels[c].quota])) } : null, to: v, ...(note ? { note } : {}) }, actor);
    return _edition(key);
  });
}

// ── Accès ────────────────────────────────────────────────────────────────────────

function access(userId) {
  const a = previews.access(KEY, userId);
  if (!a.allowed) return null;
  return { scope: a.sandbox ? 'sandbox' : 'real' };
}
/** Accès RÉEL (public) : seul cas où l'incubateur du village se construit pour de vrai. */
function realAccess(userId) { const a = access(userId); return !!a && a.scope === 'real'; }
function _must(userId) {
  const a = access(userId);
  if (!a) throw new CreatureError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

// ── Émission atomique d'un œuf ─────────────────────────────────────────────────

/**
 * Émet UN œuf d'une édition par un canal, DANS une transaction. Réel : quota du canal ET plafond global vérifiés
 * par des mises à jour conditionnelles (aucun dépassement possible, même en concurrence) ; `mintKey` rend
 * l'attribution idempotente (ex. « ranking:saison:12:rang:1 »). Synthétique (bac à sable) : numérotation séparée,
 * aucun compteur réel touché. Renvoie l'œuf, ou null si le stock du canal est épuisé.
 */
function mintEgg({ scope, userId, editionId, channel, provenance = null, mintKey = null, synthetic = false, test = false }) {
  if (!CHANNELS.includes(channel)) throw new CreatureError(400, 'Canal inconnu.', 'bad_channel');
  return db.runTransaction(() => {
    const e = _edition(editionId);
    if (!e) throw new CreatureError(404, 'Édition inconnue.', 'bad_edition');
    if (mintKey) {
      const dup = conn().prepare('SELECT uuid FROM creature_eggs WHERE scope = ? AND mint_key = ?').get(scope, mintKey);
      if (dup) return { ..._egg(dup.uuid), duplicate: true };
    }
    // 2 = compte de recette (#270) : œuf jouable normalement, numéroté à part, sans entamer l'édition ni la série publique
    const synth = scope === 'sandbox' || synthetic ? 1 : require('./qaAccount').isQa(userId) ? 2 : 0;
    let minted = 0;
    if (synth !== 1 && e.status !== 'active') return null;
    if (!synth) {
      const r = conn().prepare('UPDATE creature_edition_channels SET issued = issued + 1 WHERE edition_id = ? AND channel = ? AND issued < quota').run(e.id, channel);
      if (r.changes !== 1) return null;
      const tot = conn().prepare('SELECT COALESCE(SUM(issued), 0) n FROM creature_edition_channels WHERE edition_id = ?').get(e.id).n;
      if (tot > e.cap) throw new CreatureError(409, 'Plafond global de l\'édition atteint.', 'cap_reached');   // annule toute la transaction
      minted = tot;
    }
    // Jamais un numéro déjà donné, même si l'œuf qui le portait a été effacé par une remise à zéro (#270)
    const serial = Math.max(minted, conn().prepare('SELECT COALESCE(MAX(serial), 0) + 1 n FROM creature_eggs WHERE scope = ? AND synthetic = ? AND edition_id = ?').get(scope, synth, e.id).n);
    if (!synth && serial > e.cap) throw new CreatureError(409, 'Plafond global de l\'édition atteint.', 'cap_reached');
    const uuid = crypto.randomUUID();
    conn().prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, mint_key, provenance, test)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(uuid, scope, synth, e.id, e.speciesId, serial, channel, userId, userId, mintKey, provenance ? JSON.stringify(provenance) : null, test ? 1 : 0);
    _opLog(scope, userId, 'found', `mint-${uuid}`, uuid, { editionId: e.id, serial, channel, synthetic: synth === 1, ...(synth === 2 ? { qa: true } : {}), ...(test ? { test: true } : {}), provenance });
    return _egg(uuid);
  });
}

// ── Canal d'œufs réservé VIP (#130, complément du propriétaire du 17/12) — PRÊT, OFF ─────────────────

/**
 * Attribue au plus `eggPerEdition` œuf(s) d'une édition par le canal « vip », réservé aux VIP actifs.
 * AUCUNE route ne l'appelle : rien n'est distribué tant que le propriétaire n'a pas donné un GO spécifique
 * (réglage `eggChannelEnabled` du Pass VIP, verrou GO + note + avant-première vip_pass publique).
 *  - éligibilité relue CÔTÉ SERVEUR (registre VIP au moment `now`), jamais un indicateur client ;
 *  - sous-quota « vip » DANS le plafond global de l'édition (mintEgg : mises à jour conditionnelles) ; une édition
 *    « 100 % VIP » = tous ses quotas sur ce canal ;
 *  - une seule transaction : éligibilité + compte par joueur + émission (deux appels simultanés → un seul œuf) ;
 *  - provenance tracée (canal, attribution VIP qui a ouvert le droit, fin du VIP, date) ;
 *  - un droit VIP de TEST ne donne jamais d'œuf réel ; un accès bac à sable aux œufs ne donne qu'un œuf synthétique ;
 *  - la possession est CONSERVÉE après l'expiration du VIP (proposition 17/12) : rien ne reprend l'œuf.
 *  - la limite par joueur et par édition du drop (tous canaux) s'applique aussi : jamais un œuf de plus que le gratuit ;
 * @returns {{ egg: object|null, reason: string|null }}  reason : 'already_claimed' | 'player_limit' | 'sold_out' | null
 */
function claimVipEgg(userId, editionId, { now = new Date() } = {}) {
  const vip = require('./vip');
  const uid = Number(userId);
  return db.runTransaction(() => {
    const s = vip.getSettings();
    if (!s.eggChannelEnabled) throw new CreatureError(409, 'Canal d\'œufs VIP fermé.', 'vip_channel_off');
    const a = access(uid);
    if (!a) throw new CreatureError(404, 'Fonctionnalité indisponible.', 'preview_off');
    const el = vip.eligibility(uid, now);
    if (!el.eligible) throw new CreatureError(403, 'Réservé aux comptes VIP actifs.', el.reason === 'preview_off' ? 'vip_preview_off' : 'not_vip');
    // Un droit VIP de TEST ne donne jamais un œuf réel ; un accès bac à sable aux œufs ne donne qu'un œuf synthétique.
    if (a.scope === 'real' && el.sandbox) throw new CreatureError(409, 'Droit VIP de test : aucun œuf réel.', 'vip_test_only');
    const scope = a.scope;
    const e = _edition(editionId);
    if (!e) throw new CreatureError(404, 'Édition inconnue.', 'bad_edition');
    if (!(e.channels.vip?.quota > 0)) throw new CreatureError(409, 'Cette édition n\'a pas de quota VIP.', 'no_vip_quota');
    const synth = scope === 'sandbox' ? 1 : 0;
    const have = conn().prepare(`SELECT COUNT(*) n FROM creature_eggs WHERE scope = ? AND synthetic = ? AND edition_id = ? AND channel = 'vip' AND original_owner_id = ?`)
      .get(scope, synth, e.id, uid).n;
    if (have >= s.eggPerEdition) return { egg: null, reason: 'already_claimed' };
    // Anti pay-to-win : la limite par joueur et par édition du drop (tous canaux confondus) s'applique aussi au VIP —
    // le canal VIP réserve un accès, il ne donne pas un œuf de PLUS que le gratuit.
    const lim = settings().drop.maxPerPlayerPerEdition;
    if (scope === 'real' && lim > 0) {
      const mine = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic <> 1 AND edition_id = ? AND original_owner_id = ?").get(e.id, uid).n;
      if (mine >= lim) return { egg: null, reason: 'player_limit' };
    }
    const egg = mintEgg({ scope, userId: uid, editionId: e.id, channel: 'vip', mintKey: `vip:${e.id}:${uid}:${have + 1}`,
      provenance: { channel: 'vip', vipGrantId: el.grantId, vipUntil: el.until, vipTest: !!el.sandbox, at: now.toISOString() } });
    return egg ? { egg, reason: null } : { egg: null, reason: 'sold_out' };
  });
}

function _opLog(scope, userId, kind, requestId, eggUuid, payload, result = null) {
  conn().prepare('INSERT INTO creature_ops (scope, user_id, kind, request_id, egg_uuid, payload, result) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(scope, userId, kind, requestId, eggUuid, payload == null ? null : JSON.stringify(payload), result == null ? null : JSON.stringify(result));
  if (scope === 'real') { try { db.logUserEvent(userId, `creature_${kind}`, { egg: eggUuid, ...(payload ?? {}) }); } catch (_) { /* journal joueur facultatif */ } }
}

function _egg(uuid) {
  const r = conn().prepare('SELECT * FROM creature_eggs WHERE uuid = ?').get(uuid);
  if (!r) return null;
  return { uuid: r.uuid, scope: r.scope, synthetic: r.synthetic === 1, qa: r.synthetic === 2, editionId: r.edition_id, speciesId: r.species_id, serial: r.serial, channel: r.channel,
    ownerId: r.owner_id, originalOwnerId: r.original_owner_id, status: r.status, provenance: _json(r.provenance, null), foundAt: r.found_at,
    hatchedAt: r.hatched_at, creatureUuid: r.creature_uuid, seenAt: r.seen_at ?? null, test: !!r.test, retiredAt: r.retired_at ?? null };
}

// ── Drop par le minage validé ──────────────────────────────────────────────────

/** Blocs manuels validés par le serveur (même source que les blocs festifs #103 et le classement #73). */
function _manualValidated(userId) {
  return Math.max(0, conn().prepare('SELECT COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) AS n FROM season_rankings WHERE user_id = ?').get(userId).n);
}
/**
 * #280 — des blocs manuels déclarés attendent-ils encore la décision de l'anti-autoclic ? Sous 3 s il ne juge pas et laisse sa référence en
 * place (seasons.processAntiCheat, « pending »). Blocs refusés, réduits ou consommés par un défi : référence avancée, donc jugés → faux.
 */
function _manualUndecided(userId, seasonId, seasonStats) {
  const t = db.getClickTracking(userId), declared = _count(seasonStats?.manualBlocks);
  return !!t && declared != null && t.season_id === seasonId && declared > t.last_blocks;
}
function _antibotHold(userId, nowMs) {
  try { return require('./festive').antibotHold(userId, nowMs); } catch (_) { return null; }
}

/** Compteur client → entier ≥ 0 ; absent ou invalide → null (ancien client : aucun bloc éligible, jamais d'attribution). */
const _count = v => { const n = Math.floor(Number(v)); return v != null && Number.isFinite(n) && n >= 0 ? Math.min(n, Number.MAX_SAFE_INTEGER) : null; };
function _activeSeason() {
  try { return conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id ?? null; } catch (_) { return null; }
}
/** Profondeur VALIDÉE par le serveur pour la saison (profondeur retenue du classement, #9/#25/#77 ; remise à zéro à chaque saison). */
function _validatedDepth(userId, seasonId) {
  if (seasonId == null) return 0;
  return conn().prepare('SELECT max_depth FROM season_rankings WHERE season_id = ? AND user_id = ?').get(seasonId, userId)?.max_depth ?? 0;
}

/**
 * Blocs ÉLIGIBLES au tirage d'un œuf depuis le dernier passage (règle du 17/12 17:12 : « aucun œuf via Auto-Dig, connecté ou
 * hors ligne ; découverte exclusivement par action manuelle éligible validée serveur ») :
 *   min( blocs manuels VALIDÉS par le serveur (anti-autoclic, CPS, anti-bot : jamais un bloc 100 % Auto-Dig),
 *        blocs finis par un COUP MANUEL (cas mixte : un bloc touché à la main mais achevé par l'Auto-Dig — compté
 *        manuel au classement sous la règle any_hit #118 — ne donne JAMAIS d'œuf),
 *        blocs détruits à une profondeur validée ≥ palier de l'édition (seuil inclus : le bloc n° 250 compte, pas le 249) ).
 * Les blocs détruits entre deux sauvegardes sont ceux des profondeurs [avant, après[ (la profondeur suit le bloc en cours).
 */
function eligibleBlocks({ manualDelta, handDelta, depthBefore, depthNow, minDepth }) {
  const depthSpan = Math.max(0, depthNow - Math.max(minDepth, depthBefore));
  return Math.max(0, Math.min(manualDelta, handDelta, depthSpan));
}

function _registered(userId) { try { return !!db.getUserById(userId); } catch (_) { return false; } }
/** Public du drop réel : tous les inscrits (défaut, décision 16:27) ou seulement les comptes ouverts par le drapeau. */
function dropAudience(userId, s = settings().drop) {
  return s.audience === 'preview' ? realAccess(userId) : _registered(userId);
}
function _ownsReal(userId) {
  return !!conn().prepare("SELECT 1 FROM creature_eggs WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL LIMIT 1").get(userId)
    || !!conn().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND retired_at IS NULL LIMIT 1").get(userId);
}
/**
 * Accès à la vue joueur : avant-première (bac à sable ou public, incubation comprise), ou découverte seule (drop réel
 * publié pour ce compte, ou œuf réel déjà possédé) — sans incubateur requis (décision 16:27).
 */
function viewAccess(userId) {
  const a = access(userId);
  if (a) return { scope: a.scope, incubation: true };
  const s = settings().drop;
  if ((s.enabled && dropAudience(userId, s)) || _ownsReal(userId)) return { scope: 'real', incubation: false };
  if ((settings().starter.enabled || settings().progress.enabled || settings().hidden.enabled) && _registered(userId)) return { scope: 'real', incubation: false };   // #163 : premier œuf + bestiaire
  return null;
}

/**
 * Après chaque sauvegarde acceptée (classement synchronisé) : tirage serveur sur les NOUVEAUX blocs éligibles
 * (eligibleBlocks). Rien tant que le drop réel n'est pas publié (GO) ; curseur posé au premier passage de chaque
 * activation (aucune rétro-attribution, y compris pour un joueur déjà au-delà du palier). Renvoie l'œuf trouvé ou null.
 */
/** Blocs d'un matériau VALIDÉS par le serveur (badges #38 : écart borné par les mètres retenus, type publié et profondeur atteinte). */
function _validatedOf(userId, materialId) {
  try { return Math.max(0, conn().prepare('SELECT value FROM badge_player_stats WHERE user_id = ? AND stat = ?').get(userId, `blocks:${materialId}`)?.value ?? 0); }
  catch (_) { return 0; }
}
/**
 * Matériaux ciblés par le drop (#153) : union du matériau explicite et de tous les matériaux naturels publiés de la rareté
 * ciblée (24/12 : légendaires). Tableau trié, ou null = aucun ciblage (tous les blocs éligibles, comportement #135).
 */
function dropMaterials(s = settings().drop) {
  if (!s.materialId && !s.materialRarity) return null;
  const set = new Set();
  if (s.materialId) set.add(String(s.materialId));
  if (s.materialRarity) for (const m of monuments.materials().values()) if (m.rarity === s.materialRarity) set.add(m.id);
  return [...set].sort();
}
/** Somme des compteurs client (handFinalByType) des matériaux ciblés ; null si la table manque (ancien client). */
function _handOfSet(seasonStats, ids) {
  let sum = 0;
  for (const id of ids) { const v = _handOf(seasonStats, id); if (v == null) return null; sum += v; }
  return sum;
}
const _validatedOfSet = (userId, ids) => ids.reduce((a, id) => a + _validatedOf(userId, id), 0);

/**
 * Compteur client par matériau (blocs NATURELS finis d'un coup manuel, ni rune ni bombe) → entier ≥ 0, ou null.
 * Table présente mais matériau absent = 0 (aucun bloc de ce matériau fini à la main cette saison) : sans cela le curseur
 * restait à null et le PREMIER diamant fini à la main n'était jamais compté (#153, constat du 20/12). Table absente
 * (ancien client) ou valeur invalide → null (rien n'est compté, prudence).
 */
function _handOf(seasonStats, materialId) {
  const m = seasonStats?.handFinalByType;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const v = m[materialId];
  return v === undefined ? 0 : _count(v);
}

/**
 * Blocs ÉLIGIBLES d'un matériau ciblé (#153) : parmi les blocs éligibles (eligibleBlocks : manuels validés, finis à la main,
 * au-delà du palier), seulement ceux du matériau — bornés à la fois par le compteur du client (blocs NATURELS de ce matériau
 * finis d'un coup manuel : un bloc transmuté par une rune ou détruit par une bombe n'y entre jamais) et par les blocs de ce
 * matériau validés par le serveur (badges #38). Le plus petit des trois l'emporte.
 */
function eligibleMaterialBlocks({ eligible, matHandDelta, matValidDelta }) {
  return Math.max(0, Math.min(eligible, matHandDelta, matValidDelta));
}

/**
 * #177 — Pool fossile : éditions tirées par le MÊME jet de minage (une par type). `drop.editionIds` vide = la seule
 * `drop.editionId` (comportement #153). L'Édition fondatrice reste la première (identifiants, stock et historique conservés).
 */
function dropPool(s = settings().drop) {
  const ids = Array.isArray(s.editionIds) && s.editionIds.length ? s.editionIds : [s.editionId];
  return [...new Set(ids.map(String))];
}
/** Éditions du pool « ouvertes » (indépendamment du joueur) : active, fiche publiée, quota minage > 0. */
function _poolOpen(s = settings().drop) {
  const out = [], all = _speciesLean();
  for (const e of _editionsLean(dropPool(s))) {
    if (!e || e.status !== 'active' || !(e.channels.mining?.quota > 0)) continue;
    const sp = all.get(e.speciesId);
    if (!sp || sp.catalogStatus !== 'published') continue;   // jamais une espèce non publiée au tirage
    out.push({ ...e, typeId: sp.typeId ?? null });
  }
  return out;
}
/** Œufs réels (non synthétiques) d'une édition déjà obtenus par ce joueur (tous canaux). */
function _ownedOfEdition(userId, editionId) {
  return conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic <> 1 AND edition_id = ? AND original_owner_id = ?").get(editionId, userId).n;
}
/**
 * Éditions ACCESSIBLES à ce joueur pour un bloc à `depth` m : ouvertes, stock minage restant, plafond global non atteint,
 * palier ≤ profondeur du bloc, limite par joueur non atteinte. Relu à chaque bloc (dans la transaction).
 */
function _poolAvailable(userId, s, depth) {
  return _poolOpen(s).filter(e => e.channels.mining.issued < e.channels.mining.quota && e.issued < e.cap && depth >= e.minDepth
    && !(s.maxPerPlayerPerEdition > 0 && _ownedOfEdition(userId, e.id) >= s.maxPerPlayerPerEdition));
}

/**
 * #177 (décision du propriétaire du 25/12 15:26) — destructions de la Rage NATURELLE validées par le serveur depuis le curseur :
 * jauge (jamais potion), portion commune classée (ranked = 1 : ni extension VIP, ni potion), bloc naturel (ni rune ni festif ;
 * bombe impossible : index unique), mètre ET bloc manuel déjà crédités par l'anti-triche (applied_ms, rank_applied_ms).
 * `barred` : blocs du matériau détruits par une Rage NON éligible (potion — classée depuis le 26/12 —, extension VIP, rune) : un client
 * qui les déclarerait « finis à la main » n'obtient aucun jet (processSave les retire du matériau validé).
 * Renvoie { rows: blocs éligibles [{ depth, blockId }], barred, last: nouveau curseur } ; une ligne pas encore créditée arrête le curseur
 * (reprise à la sauvegarde suivante, jamais perdue ni comptée deux fois).
 */
function _rageEligible(userId, { since, seasonId, mats, minDepth, depthNow }) {
  let rows = [];
  try {
    rows = conn().prepare('SELECT id, source, ranked, block_id, depth, season_id, natural, applied_ms, rank_applied_ms FROM rage_breaks WHERE user_id = ? AND id > ? ORDER BY id LIMIT 500')
      .all(userId, since);
  } catch (_) { return { rows: [], barred: 0, last: since }; }   // table de la Rage absente (bases de test partielles)
  const out = [];
  let last = since, published = null, barred = 0;
  const blockTypes = () => published ?? (published = require('./blockCatalog').readPublished().types);
  for (const r of rows) {
    // Profondeur retenue pas encore au-delà du bloc (sauvegarde bornée par l'anti-triche) : en attente aussi (#166)
    // Rage non éligible : attendre seulement que son bloc soit dans une sauvegarde (même envoi que le matériau validé)
    const gauge = r.source === 'gauge' && r.ranked === 1;
    const pending = r.season_id === seasonId && (r.applied_ms == null || (gauge && (r.rank_applied_ms == null || !(r.depth < depthNow))));
    if (pending) break;
    last = r.id;
    if (r.season_id !== seasonId) continue;
    if (!gauge || r.natural !== 1) { if (mats && mats.includes(r.block_id)) barred++; continue; }
    if (!(r.depth >= minDepth)) continue;
    if (mats && !mats.includes(r.block_id)) continue;
    // Bloc déclaré par la sauvegarde du client : type publié et possible à cette profondeur, comme pour les badges (#166)
    const type = blockTypes().find(x => x.id === r.block_id);
    if (!type || type.minDepth > r.depth) continue;
    out.push({ depth: r.depth, blockId: r.block_id });
  }
  return { rows: out, barred, last };
}
function _maxRageId(userId) {
  try { return conn().prepare('SELECT COALESCE(MAX(id), 0) n FROM rage_breaks WHERE user_id = ?').get(userId).n; } catch (_) { return 0; }
}

/**
 * Après chaque sauvegarde acceptée (classement synchronisé) : tirage serveur sur les NOUVEAUX blocs éligibles
 * (eligibleBlocks ; avec un matériau ciblé #153 : eligibleMaterialBlocks ; + destructions de Rage naturelle #177). Rien tant
 * que le drop réel n'est pas publié (GO) ; curseur posé au premier passage de chaque activation (aucune rétro-attribution).
 * #177 : UN SEUL jet par bloc éligible (chancePerMillion, 10 %) pour TOUT le pool ; en cas de succès, type tiré
 * UNIFORMÉMENT parmi les éditions accessibles au joueur (stock restant, pas encore détenue) — une édition épuisée ou déjà
 * détenue est simplement exclue, sans nouveau jet ; aucune édition accessible = aucun jet. Quota, plafond et limite par joueur
 * relus DANS la transaction (atomique, concurrence sûre). Renvoie le premier œuf trouvé (et `count`) ou null.
 * #280 : exactement un jet par bloc, quel que soit le rythme des sauvegardes (curseur retenu tant que le bloc manuel n'est pas jugé).
 */
function processSave(userId, { seasonStats = null, nowMs = Date.now(), rand = Math.random } = {}) {
  const s = settings().drop;
  if (!s.enabled || !(s.chancePerMillion > 0) || !dropAudience(userId, s)) return null;
  const open0 = _poolOpen(s);
  if (!open0.length) return null;
  return db.runTransaction(() => {
    const season = _activeSeason();
    const manual = _manualValidated(userId);
    const hand = _count(seasonStats?.handFinalBlocks);
    const depth = _validatedDepth(userId, season);
    // Ensemble ciblé (#153 du 24/12 : légendaires + diamant) : compteurs SOMMÉS sur l'ensemble ; mat_id = clé de l'ensemble
    // (un ensemble modifié — catalogue ou panel — repart d'un nouveau point de départ, sans rétro-drop)
    const mats = dropMaterials(s);
    const mat = mats ? mats.join(',') : null;
    const matHand = mats ? _handOfSet(seasonStats, mats) : null;
    const matValid = mats ? _validatedOfSet(userId, mats) : null;
    const cur = conn().prepare('SELECT * FROM creature_cursors WHERE user_id = ?').get(userId);
    const fresh = !cur || cur.epoch !== s.epoch || (mat && cur.mat_id !== mat);
    const minDepth = Math.min(...open0.map(e => e.minDepth));
    // #280 : bloc manuel pas encore jugé par l'anti-autoclic (sauvegardes à moins de 3 s) → TOUT le curseur attend sa décision, sinon le
    // légendaire est « déjà vu » quand son bloc manuel est enfin validé et son jet est perdu. Rien au-delà du palier, ou vérification
    // anti-bot en cours : rien à garder, le curseur avance comme avant (ces blocs restent exclus).
    if (!fresh && depth > minDepth && _manualUndecided(userId, season, seasonStats) && !_antibotHold(userId, nowMs)) return null;
    // Rage naturelle (#177) : curseur propre ; premier passage (ou ancienne ligne sans curseur) = point de départ, aucun rétro-drop
    const rage = fresh || cur.last_rage_id == null ? { rows: [], barred: 0, last: _maxRageId(userId) }
      : _rageEligible(userId, { since: cur.last_rage_id, seasonId: season, mats, minDepth, depthNow: depth });
    const snap = blockProof.snapshot(userId, seasonStats);                   // #244 : étiquette du bloc source
    conn().prepare(`INSERT INTO creature_cursors (user_id, last_manual, last_hand, last_depth, season_id, epoch, mat_id, last_mat_hand, last_mat_valid, last_rage_id, last_types) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, last_hand = excluded.last_hand, last_depth = excluded.last_depth,
        season_id = excluded.season_id, epoch = excluded.epoch, mat_id = excluded.mat_id, last_mat_hand = excluded.last_mat_hand,
        last_mat_valid = excluded.last_mat_valid, last_rage_id = excluded.last_rage_id, last_types = excluded.last_types, updated_at = datetime('now')`).run(userId, manual, hand, depth, season, s.epoch, mat, matHand, matValid, rage.last, snap && JSON.stringify(snap));
    if (fresh) return null;                                                // premier passage de cette activation / matériau changé : aucun rétro-drop
    const sameSeason = cur.season_id === season;
    const manualDelta = manual - cur.last_manual;
    if (manualDelta <= 0 || manualDelta > MAX_BLOCKS_PER_SAVE) return null;
    // Compteur de coups finaux manuels (saison) : nouvelle saison → compté depuis 0 ; recul (autre appareil) → rien
    const seasonDelta = (now, last) => now == null ? 0 : sameSeason ? (last != null && now >= last ? now - last : 0) : now;
    const handDelta = seasonDelta(hand, cur.last_hand);
    const depthBefore = sameSeason ? (cur.last_depth ?? depth) : 0;
    let n = eligibleBlocks({ manualDelta, handDelta, depthBefore, depthNow: depth, minDepth });
    let matValidDelta = Infinity;
    if (mat) {
      // Blocs validés du matériau : compteur de toutes saisons (badges) ; recul impossible → 0
      matValidDelta = cur.last_mat_valid != null && matValid >= cur.last_mat_valid ? matValid - cur.last_mat_valid : 0;
      n = eligibleMaterialBlocks({ eligible: n, matHandDelta: seasonDelta(matHand, cur.last_mat_hand), matValidDelta });
    }
    // + Rage naturelle : chaque destruction est un bloc distinct (jamais compté fini à la main), déjà prouvé ligne par ligne par
    // le serveur (bloc, mètre et bloc manuel crédités). #166 : elle n'est PAS bornée par matValidDelta — quand l'anti-autoclic
    // reporte sa décision (sauvegardes à moins de 3 s), le matériau est compté une sauvegarde AVANT le bloc manuel et le jet
    // était perdu. Les blocs finis à la main, eux, ne prennent que le reste : un bloc ne compte jamais deux fois.
    const rageN = rage.rows.length;
    n = Math.min(n, Math.max(0, matValidDelta - rageN - rage.barred));
    const total = Math.max(0, Math.min(n + rageN, manualDelta));
    if (total <= 0) return null;
    if (_antibotHold(userId, nowMs)) return null;
    const blockDepth = Math.max(minDepth, depth - 1);   // bloc le plus profond de l'envoi (palier par édition)
    const p = s.chancePerMillion / 1_000_000;
    const found = [];
    // #244 : bloc source d'un œuf trouvé à la main ; une Rage non éligible (matériau inconnu) dans la fenêtre empêche de conclure
    const handProof = () => blockProof.prove({ prev: rage.barred ? null : cur.last_types, now: snap, keep: id => !mats || mats.includes(id), sameSeason, depthBefore, depthNow: depth, reportedDepth: seasonStats?.maxDepth,
      spent: rage.rows.reduce((a, r) => ({ ...a, [r.blockId]: (a[r.blockId] ?? 0) + 1 }), {}) });
    for (let i = 0; i < total; i++) {
      const avail = _poolAvailable(userId, s, blockDepth);
      if (!avail.length) break;                                           // plus aucune édition accessible : aucun jet
      if (rand() >= p) continue;                                          // UN seul jet par bloc pour tout le pool
      const e = avail[Math.min(avail.length - 1, Math.floor(rand() * avail.length))];   // type uniforme parmi les accessibles
      const viaRage = i >= n;
      const egg = mintEgg({ scope: 'real', userId, editionId: e.id, channel: 'mining',
        provenance: { source: viaRage ? 'rage' : 'mining', manualBlocks: manual, eligibleBlocks: total, depth, minDepth: e.minDepth, seasonId: season,
          typeId: e.typeId, pool: avail.map(x => x.id), ...(viaRage ? { rageBlock: rage.rows[i - n] } : {}), ...(viaRage ? blockProof.fromRow(rage.rows[i - n]) : handProof()),
          ...(mats ? { materialId: mats.length === 1 ? mats[0] : mat, materials: mats } : {}), at: new Date(nowMs).toISOString() } });
      if (egg) found.push({ uuid: egg.uuid, editionId: egg.editionId, serial: egg.serial, cap: e.cap, typeId: e.typeId, from: foundView(egg) });
    }
    return found.length ? { ...found[0], count: found.length } : null;
  });
}

/**
 * #179 (GO du propriétaire du 25/12) — LECTURE SEULE, aucune règle de tirage modifiée : un bloc de matériau `blockId` à
 * `depth` m, s'il était fini À LA MAIN, pourrait-il donner un œuf fossile à ce joueur ? Sert seulement au texte de
 * l'avertissement avant une bombe (« le minage manuel aurait 10 % de chance »), jamais à un tirage : la bombe reste exclue
 * (index unique, compteur handFinalByType). Conditions : drop publié pour ce compte, chance > 0, matériau ciblé, bloc
 * NATUREL (`natural` : ni rune ni bloc festif), au moins une édition accessible à cette profondeur (stock, plafond, limite
 * par joueur), aucune vérification anti-bot. Renvoie { chancePct } ou null (ne jamais promettre un tirage impossible).
 */
function eggHintForBlock(userId, { blockId, depth, natural, nowMs = Date.now() } = {}) {
  try {
    const s = settings().drop;
    if (!natural || !s.enabled || !(s.chancePerMillion > 0) || !dropAudience(userId, s)) return null;
    const mats = dropMaterials(s);
    if (mats && !mats.includes(String(blockId))) return null;
    if (!Number.isSafeInteger(depth) || !_poolAvailable(userId, s, depth).length) return null;
    if (_antibotHold(userId, nowMs)) return null;
    return { chancePct: Math.round(s.chancePerMillion / 100) / 100 };
  } catch (_) { return null; }
}

// ── #163 : premier œuf (source « starter ») ─────────────────────────────────────

const _starterKey = userId => `starter:${userId}`;
function _starterEgg(userId) {
  const r = conn().prepare("SELECT uuid FROM creature_eggs WHERE scope = 'real' AND mint_key = ?").get(_starterKey(userId));
  return r ? _egg(r.uuid) : null;
}
/** Chance (0–1) du bloc éligible n° k (1 = premier bloc compté) : base + pas × (k − 1), garantie au bloc `guaranteeBlocks`. */
function starterChance(k, s = settings().starter) {
  if (k >= s.guaranteeBlocks) return 1;
  return Math.min(1, Math.max(0, (s.baseChancePerMillion + s.stepPerMillion * (k - 1)) / 1_000_000));
}
/** Probabilité d'au moins un œuf sur les blocs (from, to] (calcul exact, bloc par bloc ; to − from ≤ MAX_BLOCKS_PER_SAVE). */
function starterWindowChance(from, to, s = settings().starter) {
  let miss = 1;
  for (let k = from + 1; k <= to; k++) { const p = starterChance(k, s); if (p >= 1) return 1; miss *= 1 - p; }
  return 1 - miss;
}

/**
 * Après chaque sauvegarde acceptée : premier œuf, UNE fois par compte inscrit (clé d'émission `starter:<id>`, index unique).
 * Blocs éligibles = min(blocs manuels VALIDÉS par le serveur, blocs finis d'un coup manuel) — jamais l'Auto-Dig, même en bloc
 * mixte ; aucun palier de profondeur. Compteur posé à la première sauvegarde de chaque activation (comptes existants
 * éligibles, AUCUNE attribution automatique). Chance progressive, garantie au plus tard au bloc `guaranteeBlocks`.
 * Ne consomme aucun quota de Lithor ni du parrainage (édition et canal propres). Renvoie l'œuf trouvé ou null.
 */
function processStarter(userId, { seasonStats = null, nowMs = Date.now(), rand = Math.random } = {}) {
  const s = settings().starter;
  if (!s.enabled || !_registered(userId)) return null;
  const e0 = _edition(s.editionId);
  if (!e0 || e0.status !== 'active') return null;
  return db.runTransaction(() => {
    if (_starterEgg(userId)) return null;                                    // déjà reçu : plus rien à compter
    const season = _activeSeason();
    const manual = _manualValidated(userId);
    const hand = _count(seasonStats?.handFinalBlocks);
    const cur = conn().prepare('SELECT * FROM creature_starter_cursors WHERE user_id = ?').get(userId);
    const fresh = !cur || cur.epoch !== s.epoch;
    const write = blocks => conn().prepare(`INSERT INTO creature_starter_cursors (user_id, epoch, last_manual, last_hand, season_id, blocks) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET epoch = excluded.epoch, last_manual = excluded.last_manual, last_hand = excluded.last_hand, season_id = excluded.season_id,
        blocks = excluded.blocks, updated_at = datetime('now')`).run(userId, s.epoch, manual, hand ?? (fresh ? null : cur.last_hand), season, blocks);   // compteur absent : dernier connu conservé
    if (fresh) { write(0); return null; }                                    // premier passage de cette activation : aucun rétro-crédit
    const k = cur.blocks;
    const manualDelta = manual - cur.last_manual;
    const sameSeason = cur.season_id === season;
    const handDelta = hand == null ? 0 : sameSeason ? (cur.last_hand != null && hand >= cur.last_hand ? hand - cur.last_hand : 0) : hand;
    const n = manualDelta > 0 && manualDelta <= MAX_BLOCKS_PER_SAVE ? Math.max(0, Math.min(manualDelta, handDelta)) : 0;
    if (n <= 0 || _antibotHold(userId, nowMs)) { write(k); return null; }  // rien de compté (retenue anti-bot : blocs ignorés)
    const to = k + n;
    write(to);
    if (rand() >= starterWindowChance(k, to, s)) return null;
    const egg = mintEgg({ scope: 'real', userId, editionId: e0.id, channel: 'starter', mintKey: _starterKey(userId),
      provenance: { source: 'starter', blocks: to, guarantee: s.guaranteeBlocks, manualBlocks: manual, seasonId: season, at: new Date(nowMs).toISOString() } });
    if (!egg || egg.duplicate) return null;                                  // stock du canal épuisé (réessayé plus tard) ou déjà émis
    return { uuid: egg.uuid, editionId: egg.editionId, serial: egg.serial, cap: null, starter: true, from: foundView(egg) };
  });
}

/** Progression publique du premier œuf (joueur) : blocs comptés et garantie — jamais la probabilité du bloc en cours. */
function starterProgress(userId) {
  const s = settings().starter;
  const egg = _starterEgg(userId);
  if (!s.enabled && !egg) return null;
  const cur = conn().prepare('SELECT blocks, epoch FROM creature_starter_cursors WHERE user_id = ?').get(userId);
  // Visuel PUBLIÉ de l'œuf de l'édition (carte du premier œuf) : jamais l'espèce ni son image avant l'éclosion
  let eggImage = null;
  try { const e0 = _edition(s.editionId); eggImage = e0 ? _speciesPublic(_species(e0.speciesId), 'real')?.eggImage ?? null : null; } catch (_) { eggImage = null; }
  return { live: !!s.enabled, found: !!egg, blocks: cur && cur.epoch === s.epoch ? Math.min(cur.blocks, s.guaranteeBlocks) : 0, guarantee: s.guaranteeBlocks, eggImage };
}

// ── #206 : œufs de progression (garantis par palier de profondeur) ─────────────────

const PROGRESS_IDS = [...PROGRESS.PROGRESS_EDITIONS_206, ...COMMON224.COMMON_EDITIONS_224].sort((a, b) => a.minDepth - b.minDepth).map(e => e.id);
const _progressKey = (editionId, userId) => `progress:${editionId}:${userId}`;
/** Éditions OUVERTES, du palier le moins profond au plus profond. */
function _progressEditions() { return _editionsLean(PROGRESS_IDS).filter(e => e?.status === 'active').sort((a, b) => a.minDepth - b.minDepth); }
function _progressOwned(userId) {
  return new Set(conn().prepare("SELECT edition_id FROM creature_eggs WHERE scope = 'real' AND channel = 'progress' AND original_owner_id = ?").all(userId).map(r => r.edition_id));
}
/**
 * Record de profondeur VALIDÉE d'un compte, toutes saisons : maximum de `season_rankings.max_depth` (profondeur retenue par le
 * serveur, jamais celle déclarée par le client, `reported_max_depth`), gardé dans une table à part qui ne baisse jamais.
 */
function depthRecord(userId) {
  const best = conn().prepare('SELECT max_depth depth, season_id FROM season_rankings WHERE user_id = ? ORDER BY max_depth DESC, season_id LIMIT 1').get(userId);
  const kept = conn().prepare('SELECT depth FROM creature_depth_records WHERE user_id = ?').get(userId)?.depth ?? 0;
  if (!best || best.depth <= kept) return kept;
  conn().prepare(`INSERT INTO creature_depth_records (user_id, depth, season_id) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET depth = excluded.depth, season_id = excluded.season_id, updated_at = datetime('now')`).run(userId, best.depth, best.season_id);
  return best.depth;
}

/**
 * Attribue à un compte INSCRIT chaque palier atteint et pas encore reçu : 100 %, quel que soit le bloc. Idempotent et atomique
 * (clé d'émission `progress:<édition>:<compte>`, index unique) : F5, second appareil, nouvelle saison ou retour en arrière ne
 * redonnent rien. Appelé après une sauvegarde validée et à la connexion (rattrapage). Vérification anti-bot en attente : reporté.
 * @returns {Array<{ uuid, editionId, serial, depth }>} œufs attribués à cet appel
 */
function processProgress(userId, { nowMs = Date.now(), trigger = 'save' } = {}) {
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0 || !settings().progress.enabled || !_registered(uid)) return [];
  return db.runTransaction(() => {
    const record = depthRecord(uid), owned = _progressOwned(uid);
    const due = _progressEditions().filter(e => e.minDepth <= record && !owned.has(e.id));
    if (!due.length || _antibotHold(uid, nowMs)) return [];
    const out = [];
    for (const e of due) {
      const egg = mintEgg({ scope: 'real', userId: uid, editionId: e.id, channel: 'progress', mintKey: _progressKey(e.id, uid),
        provenance: { source: 'progress', step: e.minDepth, record, trigger, seasonId: _activeSeason(), at: new Date(nowMs).toISOString() } });
      if (egg && !egg.duplicate) out.push({ uuid: egg.uuid, editionId: e.id, serial: egg.serial, depth: e.minDepth });
    }
    return out;
  });
}

/** Prochain palier à atteindre (écran de minage) ; invité (`userId` null) : le premier palier. null = fermé ou tout est reçu. */
function progressGoal(userId = null) {
  if (!settings().progress.enabled) return null;
  const owned = userId ? _progressOwned(userId) : new Set();
  const e = _progressEditions().find(x => !owned.has(x.id));
  return e ? { depth: e.minDepth, eggImage: _speciesPublic(_species(e.speciesId), 'real')?.eggImage ?? null, first: !userId || !_ownsReal(userId), guest: !userId } : null;
}

/** Paliers vus par le joueur : atteint ou non, type et œuf ; jamais le nom du Digling (mystère jusqu'à l'éclosion). */
function progressView(userId) {
  if (!settings().progress.enabled) return null;
  const owned = _progressOwned(userId), tmap = new Map(types().map(t => [t.id, t]));
  const steps = _progressEditions().map(e => {
    const sp = _species(e.speciesId), t = tmap.get(sp?.typeId);
    return { editionId: e.id, depth: e.minDepth, owned: owned.has(e.id), eggImage: _speciesPublic(sp, 'real')?.eggImage ?? null, type: t ? { id: t.id, icon: t.icon, color: t.color, names: t.names } : null };
  });
  return steps.length ? { steps, owned: steps.filter(x => x.owned).length } : null;
}

// ── #225 : œufs cachés (peu commun, rare, épique) ────────────────────────────────

const HIDDEN_IDS = HIDDEN.EDITIONS_225.map(e => e.id);
const _hiddenKey = (editionId, userId) => `hidden:${editionId}:${userId}`;
/** Éditions ouvertes, espèce publiée et rareté du tirage : [{ ...édition, rarity }]. */
function _hiddenEditions() {
  const all = _speciesLean();
  return _editionsLean(HIDDEN_IDS).filter(e => e?.status === 'active' && e.channels.hidden.quota > 0)
    .map(e => ({ ...e, sp: all.get(e.speciesId) })).filter(e => e.sp?.catalogStatus === 'published' && e.sp.status === 'active' && HIDDEN.TIERS.includes(e.sp.rarity))
    .map(({ sp, ...e }) => ({ ...e, rarity: sp.rarity, typeId: sp.typeId ?? null }));
}
function _hiddenOwned(userId) {
  return new Set(conn().prepare("SELECT edition_id FROM creature_eggs WHERE scope = 'real' AND channel = 'hidden' AND original_owner_id = ?").all(userId).map(r => r.edition_id));
}
/** Compteurs client (blocs NATURELS finis à la main) : { ordinary, fossil } ; null si la table manque (ancien client). */
function _handSplit(seasonStats, fossilIds) {
  const m = seasonStats?.handFinalByType;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const skip = new Set(fossilIds);
  let ordinary = 0, fossil = 0;
  for (const [id, v] of Object.entries(m)) { const n = _count(v) ?? 0; if (skip.has(id)) fossil += n; else ordinary += n; }
  return { ordinary, fossil };
}

/** Faux si le tirage fossile vise TOUS les blocs : aucun bloc n'est alors « ordinaire ». */
const ordinaryOpen = () => !settings().drop.enabled || !!dropMaterials();
/**
 * Blocs ordinaires (non fossiles) finis à la main et validés depuis le curseur `cur` ({ last_manual, last_ordinary, last_fossil, last_depth, season_id }
 * ou absent). Preuve commune aux œufs cachés (#225) et aux sceaux (#232), chacun avec son curseur : les deux tirages ne se prennent rien.
 * `blocks` : la plus petite des trois bornes ; `pending` : bloc manuel pas encore validé, le curseur doit attendre.
 */
function ordinaryProgress(userId, seasonStats, cur, minDepth) {
  const drop = settings().drop, fossilIds = dropMaterials({ materialId: drop.materialId || 'diamant', materialRarity: drop.materialRarity || 'legendaire' });
  const season = _activeSeason(), manual = _manualValidated(userId), depth = _validatedDepth(userId, season), hand = _handSplit(seasonStats, fossilIds);
  const now = { season, manual, depth, ordinary: hand?.ordinary ?? null, fossil: hand?.fossil ?? null };
  if (!cur) return { ...now, blocks: 0, pending: false };
  const same = cur.season_id === season, manualDelta = manual - cur.last_manual;
  if (same && manualDelta === 0) return { ...now, blocks: 0, pending: true };
  const delta = (v, last) => v == null ? 0 : same ? (last != null && v >= last ? v - last : 0) : v;
  const blocks = manualDelta > 0 && manualDelta <= MAX_BLOCKS_PER_SAVE
    ? eligibleBlocks({ manualDelta: manualDelta - delta(now.fossil, cur.last_fossil), handDelta: delta(now.ordinary, cur.last_ordinary), depthBefore: same ? cur.last_depth : 0, depthNow: depth, minDepth }) : 0;
  return { ...now, blocks, pending: false };
}

/** #244 — bloc ordinaire source d'une trouvaille (œuf caché, graine #241) : `cur` porte `last_types`, `p` vient d'ordinaryProgress, `snap` de blockProof. */
function ordinaryProof(seasonStats, cur, p, snap) {
  const drop = settings().drop, fossil = new Set(dropMaterials({ materialId: drop.materialId || 'diamant', materialRarity: drop.materialRarity || 'legendaire' }));
  const same = !!cur && cur.season_id === p.season;
  return blockProof.prove({ prev: cur?.last_types ?? null, now: snap, keep: id => !fossil.has(id), sameSeason: same, depthBefore: same ? cur.last_depth : 0, depthNow: p.depth, reportedDepth: seasonStats?.maxDepth });
}
/** #244 — provenance publique d'un œuf : source, bloc et profondeur prouvés, type et rareté déjà montrés avant l'éclosion ; jamais l'espèce. */
function foundView(egg) {
  const v = blockProof.view(egg);
  if (!['hidden', 'fossil', 'progress'].includes(v.kind)) return v;
  const sp = _species(egg.speciesId), t = types().find(x => x.id === sp?.typeId);
  return { ...v, ...(v.kind === 'fossil' ? {} : { rarity: sp?.rarity ?? null }), type: t ? { icon: t.icon, names: t.names } : null };
}

/**
 * Après une sauvegarde acceptée : tirage des œufs cachés sur les NOUVEAUX blocs ordinaires finis à la main. Bornes (la plus petite gagne) :
 * blocs manuels VALIDÉS par le serveur moins les blocs fossiles déclarés (un bloc ne sert jamais aux deux tirages), blocs naturels ordinaires finis à
 * la main, profondeurs validées au-delà du premier palier. Curseur propre : premier passage = point de départ, aucun rétro-tirage. Si le bloc manuel
 * n'est pas encore validé, le curseur attend la sauvegarde suivante. Vérification anti-bot en cours : blocs ignorés.
 * L'appelant ne l'appelle pas quand un autre œuf vient d'être trouvé : ces blocs seront tirés à la sauvegarde suivante.
 */
function processHidden(userId, { seasonStats = null, nowMs = Date.now(), rand = Math.random } = {}) {
  const s = settings().hidden;
  if (!s.enabled || !_registered(userId)) return null;
  const all = _hiddenEditions();
  if (!all.length) return null;
  return db.runTransaction(() => {
    const owned = _hiddenOwned(userId), todo = all.filter(e => !owned.has(e.id));
    if (!todo.length) return null;
    if (!ordinaryOpen()) return null;                                        // tirage fossile réglé sur TOUS les blocs : jamais deux jets sur le même bloc
    const cur = conn().prepare('SELECT * FROM creature_hidden_cursors WHERE user_id = ?').get(userId);
    const minDepth = Math.min(...todo.map(e => e.minDepth)), p = ordinaryProgress(userId, seasonStats, cur, minDepth), { depth, season } = p;
    const fresh = !cur || cur.epoch !== s.epoch;
    const pity = fresh && !cur ? {} : _json(cur.pity, {});
    const snap = p.pending && !fresh ? null : blockProof.snapshot(userId, seasonStats);   // #244 : étiquette du bloc source
    const write = (py, blocks) => conn().prepare(`INSERT INTO creature_hidden_cursors (user_id, epoch, last_manual, last_ordinary, last_fossil, last_depth, season_id, pity, blocks, last_types) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET epoch = excluded.epoch, last_manual = excluded.last_manual, last_ordinary = excluded.last_ordinary, last_fossil = excluded.last_fossil,
        last_depth = excluded.last_depth, season_id = excluded.season_id, pity = excluded.pity, blocks = creature_hidden_cursors.blocks + excluded.blocks,
        last_types = excluded.last_types, updated_at = datetime('now')`)
      .run(userId, s.epoch, p.manual, p.ordinary, p.fossil, depth, season, JSON.stringify(py), blocks, snap && JSON.stringify(snap));
    if (fresh) { write(pity, 0); return null; }
    if (p.pending) return null;                                              // bloc manuel pas encore validé : reporté
    const n = p.blocks;
    if (n <= 0 || _antibotHold(userId, nowMs)) { write(pity, 0); return null; }
    const blockDepth = Math.max(minDepth, depth - 1);
    const pools = Object.fromEntries(HIDDEN.TIERS.map(t => [t, todo.filter(e => e.rarity === t && e.minDepth <= blockDepth)]));
    const r = HIDDEN.roll(s, pools, pity, n, rand);
    write(r.pity, r.at ?? n);
    if (!r.edition) return null;
    const egg = mintEgg({ scope: 'real', userId, editionId: r.edition.id, channel: 'hidden', mintKey: _hiddenKey(r.edition.id, userId),
      provenance: { source: 'hidden', rarity: r.tier, depth, minDepth: r.edition.minDepth, blocks: n, pool: pools[r.tier].map(e => e.id), seasonId: season, ...ordinaryProof(seasonStats, cur, p, snap), at: new Date(nowMs).toISOString() } });
    return egg && !egg.duplicate ? { uuid: egg.uuid, editionId: egg.editionId, serial: egg.serial, cap: null, hidden: true, rarity: r.tier, typeId: r.edition.typeId, from: foundView(egg) } : null;
  });
}

/** Vue du joueur : œufs à trouver par rareté et type, règles publiques ; jamais le nom du Digling. */
function hiddenView(userId) {
  const s = settings().hidden, all = s.enabled ? _hiddenEditions() : [];
  if (!all.length) return null;
  const owned = _hiddenOwned(userId), tmap = new Map(types().map(t => [t.id, t]));
  const list = all.map(e => { const t = tmap.get(e.typeId); return { editionId: e.id, rarity: e.rarity, minDepth: e.minDepth, owned: owned.has(e.id), type: t ? { id: t.id, icon: t.icon, color: t.color, names: t.names } : null }; })
    .sort((a, b) => HIDDEN.TIERS.indexOf(a.rarity) - HIDDEN.TIERS.indexOf(b.rarity) || a.minDepth - b.minDepth);
  return { list, owned: list.filter(x => x.owned).length, minDepth: Math.min(...list.map(x => x.minDepth)),
    odds: HIDDEN.TIERS.filter(t => list.some(x => x.rarity === t)).map(t => ({ rarity: t, chancePct: s[t].chancePerMillion / 10_000, guarantee: s[t].guaranteeBlocks })) };
}

/**
 * #225 — couverture type × rareté du catalogue réel, pour le panel : une case par combinaison, espèces avec régime, source et disponibilité.
 * `state` : live (obtenable) · event (événement ou parrainage) · sold_out · published (sans source ouverte) · draft (en préparation).
 * Une case n'est couverte que par une espèce publiée ; un exemplaire d'essai ne compte jamais.
 */
function coverage() {
  const st = settings(), eds = editions(), tps = types().filter(t => t.status === 'active');
  const rows = species().filter(sp => sp.status === 'active').map(sp => {
    const src = _publicSources(sp.id, st), kinds = [...new Set(src.map(x => x.kind))];
    const open = src.filter(x => !(x.kind === 'mining' && x.remaining <= 0) && !(x.kind === 'holiday' && !x.live));
    const special = kinds.length > 0 && kinds.every(k => ['holiday', 'referral', 'first_day'].includes(k));
    const state = sp.catalogStatus !== 'published' ? 'draft' : !src.length ? 'published' : !open.length ? (special ? 'event_past' : 'sold_out') : special ? 'event' : 'live';
    return { id: sp.id, name: sp.names?.fr ?? sp.id, typeId: sp.typeId ?? null, rarity: sp.rarity, diet: forage.dietKey(sp), kinds, state,
      minDepth: Math.min(...eds.filter(e => e.speciesId === sp.id && e.status === 'active').map(e => e.minDepth), Infinity) };
  }).map(x => ({ ...x, minDepth: Number.isFinite(x.minDepth) ? x.minDepth : null }));
  const cells = tps.flatMap(t => RARITIES.map(rarity => { const list = rows.filter(x => x.typeId === t.id && x.rarity === rarity); return { typeId: t.id, rarity, species: list, covered: list.some(x => x.state !== 'draft') }; }));
  return { types: tps.map(t => ({ id: t.id, icon: t.icon, name: t.names?.fr ?? t.id })), rarities: RARITIES, cells, covered: cells.filter(x => x.covered).length, total: cells.length };
}

/** Famille de provenance d'une édition (filtre de la page Diglings) : 'progress' | 'fossil' | 'cave' | 'event' | 'other'. */
function originOf(e) {
  if (!e) return 'other';
  if (PROGRESS_IDS.includes(e.id)) return 'progress';
  if (e.channels.hidden.quota > 0) return 'hidden';   // #225
  if (e.id === SPIRIT.EDITION_ID) return 'other';   // #292 : quête permanente, pas un événement
  if (e.category === 'event' || e.id === FIRSTDAY.EDITION_ID) return 'event';   // #286 : œuf d'événement, incubateur ordinaire
  if (e.channels.cave.quota > 0) return 'cave';   // #184
  return e.channels.mining.quota > 0 ? 'fossil' : 'other';
}

// ── #168 : cadeau de Noël 2026 (œuf exclusif, une fois par compte inscrit) ─────────

const _holidayKey = (userId, s = settings().holiday) => `${s.key}:${userId}`;
/** Instant dans la fenêtre [startsAt, endsAt[ (instants UTC ; Bruxelles 25/12 00:00 → 01/01 00:00 par défaut). */
function holidayInWindow(nowMs, s = settings().holiday) {
  return nowMs >= Date.parse(s.startsAt) && nowMs < Date.parse(s.endsAt);
}
const _holidayDone = new Set();   // comptes déjà servis (cache mémoire : évite une lecture par requête ; la base fait foi)
function _holidayEgg(userId, s = settings().holiday) {
  const r = conn().prepare("SELECT uuid FROM creature_eggs WHERE scope = 'real' AND mint_key = ?").get(_holidayKey(userId, s));
  return r ? _egg(r.uuid) : null;
}

/**
 * Attribue l'œuf de Noël à un compte INSCRIT sur une activité authentifiée (connexion, reprise de session, sauvegarde) pendant
 * la fenêtre. Atomique et idempotent : clé d'émission `<key>:<id>` (index unique, même transaction que le compteur du canal) —
 * plusieurs appareils, actualisations ou redémarrages ne donnent jamais un second œuf. Aucun invité (pas de compte), aucun
 * prérequis (maison, profondeur, incubateur). `trigger` et `evidence` sont journalisés dans la provenance.
 * @returns {{ uuid, editionId, serial, holiday: true }|null}
 */
function processHoliday(userId, { nowMs = Date.now(), trigger = 'activity', evidence = null } = {}) {
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0 || _holidayDone.has(uid)) return null;
  const s = settings().holiday;
  if (!s.enabled) return null;
  const evMs = evidence?.at ? Date.parse(evidence.at) : nowMs;   // rétroactif : l'activité prouvée doit être DANS la fenêtre
  if (!holidayInWindow(evMs, s)) return null;
  if (!_registered(uid)) return null;
  const e0 = _edition(s.editionId);
  if (!e0 || e0.status !== 'active') return null;
  if (_holidayEgg(uid, s)) { _holidayDone.add(uid); return null; }
  const egg = mintEgg({ scope: 'real', userId: uid, editionId: e0.id, channel: 'event', mintKey: _holidayKey(uid, s),
    provenance: { source: 'holiday', key: s.key, trigger, ...(evidence ? { evidence } : {}), window: { startsAt: s.startsAt, endsAt: s.endsAt }, at: new Date(nowMs).toISOString() } });
  if (!egg) return null;                                   // édition fermée ou quota épuisé (jamais attendu : édition ouverte)
  _holidayDone.add(uid);
  if (egg.duplicate) return null;
  try { _audit('holiday_egg', { userId: uid, uuid: egg.uuid, serial: egg.serial, trigger, ...(evidence ? { evidence } : {}) }, 'cadeau #168'); } catch (_) { /* journal facultatif */ }
  return { uuid: egg.uuid, editionId: egg.editionId, serial: egg.serial, cap: null, holiday: true };
}

/**
 * Réconciliation RÉTROACTIVE (#168 : « récompenser aussi les joueurs déjà connectés depuis le 25 avant la mise en production si
 * une trace serveur fiable prouve leur activité pendant la fenêtre »). Traces retenues, toutes écrites par le serveur pour une
 * session authentifiée : dernière sauvegarde cloud (`user_saves.saved_at`), journal du joueur (`user_events`), récompense de
 * connexion quotidienne (`daily_login_claims`, jour de Bruxelles). Aucune trace = aucun œuf (jamais « tous les comptes »).
 * Idempotente (même clé d'émission) ; appelée au démarrage. Rend { checked, granted, already, evidence }.
 */
function reconcileHoliday({ nowMs = Date.now() } = {}) {
  const s = settings().holiday;
  const out = { checked: 0, granted: 0, already: 0, skipped: 0 };
  if (!s.enabled) return { ...out, reason: 'off' };
  const from = new Date(Date.parse(s.startsAt)).toISOString().replace('T', ' ').slice(0, 19);
  const toMs = Math.min(nowMs, Date.parse(s.endsAt));
  const to = new Date(toMs).toISOString().replace('T', ' ').slice(0, 19);
  const ev = new Map();
  const add = (uid, at, src) => { if (uid != null && at && !ev.has(uid)) ev.set(uid, { source: src, at }); };
  const iso = t => `${String(t).replace(' ', 'T')}${/Z$|[+-]\d\d:\d\d$/.test(String(t)) ? '' : 'Z'}`;
  const q = (sql, src, ...a) => { try { for (const r of conn().prepare(sql).all(...a)) add(r.uid, iso(r.at), src); } catch (_) { /* table absente */ } };
  q('SELECT user_id uid, saved_at at FROM user_saves WHERE saved_at >= ? AND saved_at < ?', 'user_saves.saved_at', from, to);
  q('SELECT user_id uid, MIN(created_at) at FROM user_events WHERE created_at >= ? AND created_at < ? GROUP BY user_id', 'user_events', from, to);
  // Jour de connexion (Bruxelles) : midi du jour réclamé, borné à la fenêtre (jour entier compris dans [25/12, 31/12])
  try {
    const d0 = _brusselsDay(Date.parse(s.startsAt)), d1 = _brusselsDay(Math.max(Date.parse(s.startsAt), toMs - 1));
    for (const r of conn().prepare('SELECT user_id uid, MIN(claim_date) day FROM daily_login_claims WHERE claim_date >= ? AND claim_date <= ? GROUP BY user_id').all(d0, d1)) {
      add(r.uid, new Date(Math.min(Math.max(Date.parse(`${r.day}T11:00:00Z`), Date.parse(s.startsAt)), toMs - 1)).toISOString(), 'daily_login_claims');
    }
  } catch (_) { /* table absente */ }
  for (const [uid, evidence] of ev) {
    out.checked++;
    if (_holidayEgg(uid, s)) { out.already++; continue; }
    const r = processHoliday(uid, { nowMs, trigger: 'retro', evidence });
    if (r) out.granted++; else out.skipped++;
  }
  if (out.granted) _audit('holiday_reconcile', out, 'cadeau #168');
  return out;
}
function _brusselsDay(ms) {
  return require('./dateFormat')('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

/** Vue publique du cadeau (joueur) : fenêtre, état et œuf reçu — jamais l'espèce avant l'éclosion. */
function holidayView(userId, { nowMs = Date.now() } = {}) {
  const s = settings().holiday;
  const egg = _holidayEgg(userId, s);
  if (!s.enabled && !egg) return null;
  return { live: !!s.enabled && holidayInWindow(nowMs, s), startsAt: s.startsAt, endsAt: s.endsAt, received: !!egg, eggUuid: egg?.uuid ?? null };
}

/** Bilan du cadeau pour le panel. */
function holidayStats() {
  const s = settings().holiday;
  const q = (sql, ...a) => { try { return conn().prepare(sql).get(...a).n; } catch (_) { return 0; } };
  return {
    settings: s, live: !!s.enabled && holidayInWindow(Date.now(), s),
    eggs: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND mint_key LIKE ?", `${s.key}:%`),
    retro: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND mint_key LIKE ? AND provenance LIKE '%\"trigger\":\"retro\"%'", `${s.key}:%`),
    incubating: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND mint_key LIKE ? AND status = 'incubating'", `${s.key}:%`),
    hatched: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND mint_key LIKE ? AND status = 'hatched'", `${s.key}:%`),
    registered: q('SELECT COUNT(*) n FROM users'),
  };
}

// ── Incubation (calcul pur, hors ligne) ────────────────────────────────────────

/** Paramètres figés au démarrage d'une incubation (un réglage changé ensuite ne modifie pas un œuf en cours). */
function _params(scope, s = settings().incubation, egg = null) {
  if (egg?.test) {
    // #157 — œuf expérimental du propriétaire : réglages de RECETTE (temps réel, jamais accéléré), figés au démarrage
    const t = settings().test;
    return { durationMs: Math.round(t.durationHours * HOUR), fuelPerHour: t.fuelPerHour, reserveMax: t.reserveMax, careMs: Math.round(t.careIntervalMinutes * 60_000),
      careExpired: t.careExpired, slowPct: t.slowPct, fuelItem: s.fuelItem, timeScale: 1, test: true };
  }
  // #157 (GO d'ouverture publique du 24/12) : œuf RÉEL → paramètres NORMAUX propres à l'espèce (fiche du panel) s'ils existent,
  // sinon réglages communs. Le bac à sable (horloge accélérée, tests admin) garde les réglages communs. Combustible commun.
  // Figés au placement (aucun effet rétroactif sur une incubation en cours).
  const r = scope === 'real' ? speciesIncubation(egg?.speciesId, s) : s;
  return { durationMs: Math.round(r.durationHours * HOUR), fuelPerHour: r.fuelPerHour, reserveMax: r.reserveMax, careMs: Math.round(r.careIntervalHours * HOUR),
    careExpired: r.careExpired, slowPct: r.slowPct, fuelItem: s.fuelItem, timeScale: scope === 'sandbox' ? s.sandboxTimeScale : 1 };
}
function _checkIncubation(x) {
  if (x === null) return null;
  if (typeof x !== 'object' || Array.isArray(x)) throw new CreatureError(400, 'Incubation : objet ou null.', 'bad_incubation');
  const num = (k, min, max) => { const n = Number(x[k]); if (!Number.isFinite(n) || n < min || n > max) throw new CreatureError(400, `Incubation.${k} : ${min} à ${max}.`, 'bad_incubation'); return n; };
  if (!['pause', 'slow'].includes(x.careExpired)) throw new CreatureError(400, 'Incubation.careExpired : pause ou slow.', 'bad_incubation');
  return { durationHours: num('durationHours', 0.5, MAX_HOURS.event), fuelPerHour: num('fuelPerHour', 0.01, 1000), reserveMax: num('reserveMax', 1, 100_000),
    careIntervalHours: num('careIntervalHours', 0.1, 2000), careExpired: x.careExpired, slowPct: num('slowPct', 0, 100) };
}
/** Réglages d'incubation normaux d'une espèce : fiche de l'espèce (champs valides) par-dessus les réglages communs. */
function speciesIncubation(speciesId, s = settings().incubation) {
  const own = speciesId ? (_species(speciesId)?.incubation ?? null) : null;
  const out = { durationHours: s.durationHours, fuelPerHour: s.fuelPerHour, reserveMax: s.reserveMax, careIntervalHours: s.careIntervalHours, careExpired: s.careExpired, slowPct: s.slowPct };
  if (own && typeof own === 'object') {
    for (const k of ['durationHours', 'fuelPerHour', 'reserveMax', 'careIntervalHours', 'slowPct']) if (Number.isFinite(own[k]) && own[k] >= 0) out[k] = own[k];
    if (own.careExpired === 'pause' || own.careExpired === 'slow') out.careExpired = own.careExpired;
  }
  if (!(out.durationHours > 0)) out.durationHours = s.durationHours;
  if (!(out.fuelPerHour > 0)) out.fuelPerHour = s.fuelPerHour;
  if (!(out.reserveMax >= 1)) out.reserveMax = s.reserveMax;
  if (!(out.careIntervalHours > 0)) out.careIntervalHours = s.careIntervalHours;
  out.slowPct = Math.max(0, Math.min(100, out.slowPct));
  return out;
}

/**
 * Moteur commun (#216) : fait vivre ENSEMBLE les œufs d'un incubateur, de `t` à `end` (temps réel), sur une seule réserve de chaleur.
 * Chaque œuf avance à vitesse 1 tant que sa caresse est récente, puis au ralenti (`slow`) ou pas du tout ; seuls les œufs qui avancent
 * consomment, chacun à son débit. Réserve vide, soin manquant : l'œuf attend, il n'est jamais perdu. Modifie `eggs[].prog`.
 */
function _simulate(eggs, pool, t, end, { care = true } = {}) {
  let emptyAt = null;
  while (t < end) {
    let next = end, burn = 0;
    const run = [];
    for (const e of eggs) {
      if (e.prog >= e.dur) continue;
      if (e.from > t) { next = Math.min(next, e.from); continue; }
      const fresh = !care || t < e.careEnd;
      if (care && fresh) next = Math.min(next, e.careEnd);
      const v = (fresh ? 1 : e.slow) * e.k;
      if (v <= 0 || (e.rate > 0 && pool <= 0)) continue;
      run.push([e, v]); burn += e.rate;
      next = Math.min(next, t + (e.dur - e.prog) / v);
    }
    if (burn > 0) next = Math.min(next, t + pool / burn);
    if (!run.length && next === end) break;
    const dt = next - t;
    for (const [e, v] of run) e.prog = t + (e.dur - e.prog) / v <= next ? e.dur : e.prog + dt * v;
    if (burn > 0) pool = t + pool / burn <= next ? 0 : pool - dt * burn;
    if (pool <= 0 && emptyAt === null && eggs.some(e => e.rate > 0 && e.prog < e.dur)) emptyAt = next;
    t = next;
  }
  return { pool, emptyAt };
}
/** Débit de charbon d'un œuf, en millièmes d'unité par ms RÉELLE. */
const _rate = p => ((p.fuelPerHour * 1000) / HOUR) * (p.timeScale || 1);
const _slow = p => (p.careExpired === 'pause' ? 0 : Math.max(0, Math.min(100, p.slowPct)) / 100);
const _careEnd = i => i.lastCareMs + i.params.careMs / (i.params.timeScale || 1);

/**
 * Avance tous les œufs d'un incubateur jusqu'à `nowMs` (temps réel ; temps « de jeu » = temps réel × timeScale). Chaleur commune =
 * reste du bâtiment + parts enregistrées avec chaque œuf. Rend l'état de chaque œuf (même ordre), la réserve et la jauge du bâtiment.
 */
function advanceTogether(incs, idleMilli, nowMs) {
  const end = Math.max(nowMs, ...incs.map(i => i.lastTickMs));
  const eggs = incs.map(i => ({ prog: i.progressMs, dur: i.params.durationMs, from: Math.max(i.lastTickMs, 0), careEnd: _careEnd(i), slow: _slow(i.params), k: i.params.timeScale || 1, rate: _rate(i.params) }));
  const sim = _simulate(eggs, idleMilli + incs.reduce((a, i) => a + i.fuelMilli, 0), Math.min(end, ...eggs.map(e => e.from)), end);
  const pool = Math.max(0, Math.round(sim.pool * 1000) / 1000);   // fraction gardée : agir souvent ne grignote pas le charbon
  const states = eggs.map(e => {
    // Réserve remplie au plus juste : moins d'une seconde de chaleur manquante (arrondis) ne laisse pas l'œuf froid à 99,99 %
    const progressMs = pool <= 0 && e.rate > 0 && e.dur - e.prog < 1000 ? e.dur : Math.min(e.dur, Math.round(e.prog)), ready = progressMs >= e.dur, careExpired = end >= e.careEnd;
    const speed = ready ? 0 : careExpired ? e.slow : 1;
    return { progressMs, fuelMilli: pool, lastTickMs: end, ready, careExpired, speed, heating: !ready && speed > 0 && (e.rate === 0 || pool > 0) };
  });
  const open = eggs.filter((e, i) => !states[i].ready), used = open.length ? open : eggs;
  const sum = f => incs.reduce((a, inc, i) => (used.includes(eggs[i]) ? a + f(inc, i) : a), 0);
  const burn = sum((_, i) => eggs[i].rate);
  let msLeft = null;
  if (burn > 0) {   // autonomie si tous les œufs restent caressés ; un œuf qui finit cesse de consommer
    const ahead = open.map(e => ({ ...e, prog: e.prog, from: 0 }));
    const f = _simulate(ahead, pool, 0, Infinity, { care: false });
    const finish = Math.max(0, ...open.map(e => (e.dur - e.prog) / e.k));
    msLeft = pool > 0 ? Math.floor(f.emptyAt ?? finish + f.pool / burn) : 0;
  }
  const need = Math.ceil(open.reduce((a, e) => a + ((e.dur - e.prog) / e.k) * e.rate, 0) / 1000 - pool / 1000 - 2e-4);
  return { states, fuelMilli: pool, heat: { fuel: Math.round(pool) / 1000, max: sum(i => i.params.reserveMax), perHour: open.length ? Math.round((burn * HOUR) / 10) / 100 : 0, msLeft, need: Math.max(0, need), active: open.length } };
}
/** Un œuf seul dans son incubateur (calcul pur). */
function advance(st, p, nowMs) { return advanceTogether([{ ...st, params: p }], 0, nowMs).states[0]; }

function _incRow(r) {
  return { id: r.id, scope: r.scope, userId: r.user_id, eggUuid: r.egg_uuid, buildingId: r.building_id, slot: r.slot ?? 0, status: r.status, startedMs: r.started_ms, lastTickMs: r.last_tick_ms,
    lastCareMs: r.last_care_ms, progressMs: r.progress_ms, fuelMilli: r.fuel_milli, fuelLoaded: r.fuel_loaded, cares: r.cares, params: _json(r.params, {}), finishedMs: r.finished_ms };
}

/** Vue d'une incubation (rien n'est écrit) : `st` = son état avancé, `heat` = chaleur COMMUNE de son incubateur (#216). */
function _incView(inc, st, heat) {
  const p = inc.params, k = p.timeScale || 1;
  const left = Math.max(0, p.durationMs - st.progressMs);
  // Estimation en temps réel si l'œuf reste au chaud et caressé (pleine vitesse)
  const etaMs = st.ready ? 0 : Math.ceil(left / k);
  return {
    id: inc.id, eggUuid: inc.eggUuid, buildingId: inc.buildingId, slot: inc.slot, status: inc.status, ready: st.ready,
    progress: p.durationMs ? st.progressMs / p.durationMs : 1, progressMs: st.progressMs, durationMs: p.durationMs,
    fuel: heat.fuel, fuelMax: heat.max, fuelItem: p.fuelItem, fuelPerHour: p.fuelPerHour, fuelRealMsLeft: heat.msLeft,
    heating: st.heating, cold: !st.ready && p.fuelPerHour > 0 && heat.fuel <= 0, speed: st.speed, careExpired: st.careExpired,
    lastCareAt: new Date(inc.lastCareMs).toISOString(), careDueAt: new Date(_careEnd(inc)).toISOString(), careMode: p.careExpired, slowPct: p.slowPct,
    startedAt: new Date(inc.startedMs).toISOString(), etaMs, timeScale: k, cares: inc.cares, fuelLoaded: inc.fuelLoaded, careMs: p.careMs,
  };
}

/** Incubateur `buildingId` à l'instant `nowMs` (#216) : œufs en cours avec leur état et leur vue, chaleur commune. Lecture seule. */
function _chamber(scope, userId, buildingId, nowMs) {
  const incs = conn().prepare("SELECT * FROM creature_incubations WHERE scope = ? AND user_id = ? AND building_id = ? AND status = 'active' ORDER BY slot, id").all(scope, userId, buildingId).map(_incRow);
  const idle = conn().prepare('SELECT fuel_milli FROM creature_incubator_heat WHERE scope = ? AND user_id = ? AND building_id = ?').get(scope, userId, buildingId)?.fuel_milli ?? 0;
  const r = advanceTogether(incs, idle, nowMs);
  return { scope, userId, buildingId, idle, heat: r.heat, fuelMilli: r.fuelMilli, eggs: incs.map((inc, i) => ({ inc, st: r.states[i], view: _incView(inc, r.states[i], r.heat) })) };
}
/** Tous les incubateurs occupés d'un compte : Map buildingId → chambre. */
function _chambers(scope, userId, nowMs) {
  return new Map(conn().prepare("SELECT DISTINCT building_id b FROM creature_incubations WHERE scope = ? AND user_id = ? AND status = 'active'").all(scope, userId)
    .map(r => [r.b, _chamber(scope, userId, r.b, nowMs)]));
}
/** Parts de la réserve par œuf : partagée entre les œufs qui couvent encore (sinon entre tous) ; somme exacte. */
function _shares(eggs, milli) {
  const to = eggs.some(e => !e.st.ready) ? eggs.filter(e => !e.st.ready) : eggs, base = to.length ? Math.floor(milli / to.length) : 0;
  return new Map(to.map((e, i) => [e.inc.id, base + (i === 0 ? milli - base * to.length : 0)]));
}
/**
 * Enregistre une chambre avancée : progression de chaque œuf, chaleur répartie entre eux (l'ancien code la lit telle quelle en cas de
 * retour arrière). Sans œuf, la chaleur restante attend dans le bâtiment, sans se consumer.
 */
function _saveChamber(ch, milli = ch.fuelMilli) {
  const parts = _shares(ch.eggs, milli), up = conn().prepare('UPDATE creature_incubations SET progress_ms = ?, fuel_milli = ?, last_tick_ms = ? WHERE id = ?');
  for (const { inc, st } of ch.eggs) up.run(st.progressMs, parts.get(inc.id) ?? 0, st.lastTickMs, inc.id);
  const idle = ch.eggs.length ? 0 : milli;
  if (idle !== ch.idle) conn().prepare(`INSERT INTO creature_incubator_heat (scope, user_id, building_id, fuel_milli) VALUES (?, ?, ?, ?)
    ON CONFLICT(scope, user_id, building_id) DO UPDATE SET fuel_milli = excluded.fuel_milli`).run(ch.scope, ch.userId, ch.buildingId, idle);
}

// ── #191 : carte du village et avis « prêt à éclore » (lecture seule, rien n'est avancé en base) ─────────────

/** Incubations RÉELLES en cours dans un bâtiment du village, tant que l'incubation est ouverte à ce compte (ou œuf de recette). */
function _placedIncs(userId, nowMs) {
  const open = access(userId)?.scope === 'real';
  const rows = conn().prepare(`SELECT i.*, e.test AS e_test, b.type AS b_type, b.level AS b_level, k.names AS b_names FROM creature_incubations i
      JOIN creature_eggs e ON e.uuid = i.egg_uuid AND e.status = 'incubating' AND e.retired_at IS NULL
      JOIN village_buildings b ON b.id = i.building_id AND b.scope = 'real' AND b.user_id = i.user_id
      LEFT JOIN village_catalog k ON k.id = b.type
     WHERE i.scope = 'real' AND i.user_id = ? AND i.status = 'active' AND i.retired_at IS NULL AND (? OR e.test = 1) ORDER BY i.id`)
    .all(userId, open ? 1 : 0);
  const chambers = rows.length ? _chambers('real', userId, nowMs) : null;
  return rows.map(r => ({ row: r, ...chambers.get(r.building_id).eggs.find(e => e.inc.id === r.id) }));
}
/** État compact par incubateur pour la carte : le client ne fait que l'extrapoler (VillageGrid.incState). */
function mapIncubations(userId, nowMs = Date.now()) {
  return _placedIncs(userId, nowMs).map(({ view: v }) => ({ id: v.id, buildingId: v.buildingId, ready: v.ready, progressMs: v.progressMs, durationMs: v.durationMs,
    speed: v.speed, timeScale: v.timeScale, heatMs: v.fuelRealMsLeft, careMs: Math.max(0, Date.parse(v.careDueAt) - nowMs) }));
}
/**
 * Avis personnels de la cloche : UN par cycle (identifiant = incubation), déduit de l'état réel à chaque lecture — fin hors
 * ligne et autre appareil compris, jamais pour un cycle éclos. `nextMs` : délai réel avant la prochaine fin prévue
 * (chaleur et soin suffisants), pour une seule relecture au bon moment.
 */
function readyNotices(userId, nowMs = Date.now()) {
  const items = [];
  let nextMs = null;
  for (const { row, inc, view: v } of _placedIncs(userId, nowMs)) {
    if (v.ready) {
      items.push({ id: inc.id, kind: 'egg_ready', buildingId: inc.buildingId, building: { type: row.b_type, level: row.b_level, names: _json(row.b_names, {}) }, read: !!row.ready_read_at });
    } else if (v.heating && v.speed > 0) {
      const eta = Math.ceil((v.durationMs - v.progressMs) / (v.timeScale * v.speed));
      if (_chamber('real', userId, inc.buildingId, nowMs + eta + 1000).eggs.some(e => e.inc.id === inc.id && e.st.ready)) nextMs = nextMs == null ? eta : Math.min(nextMs, eta);
    }
  }
  return { items, nextMs };
}
/** #209 — état réel de chaque œuf placé, pour les notifications du téléphone (lecture seule, œufs de recette exclus). `stopped` : l'œuf n'avance plus du tout. */
function incubationStates(userId, nowMs = Date.now()) {
  return _placedIncs(userId, nowMs).filter(p => !p.row.e_test).map(({ row, st, view: v }) => {
    const stopped = !v.ready && !st.heating;
    return { id: v.id, buildingId: v.buildingId, building: _json(row.b_names, {}), ready: v.ready, stopped, heat: stopped && v.cold, care: stopped && v.careExpired && v.speed === 0 };
  });
}
/** Avis lus (panneau ouvert) : seulement ceux du compte, seulement une fois l'œuf réellement prêt. */
function markReadyRead(userId, ids, nowMs = Date.now()) {
  const want = new Set((Array.isArray(ids) ? ids : []).slice(0, 50).map(Number).filter(Number.isInteger));
  if (!want.size) return 0;
  const upd = conn().prepare("UPDATE creature_incubations SET ready_read_at = datetime('now') WHERE id = ? AND user_id = ? AND ready_read_at IS NULL");
  let n = 0;
  for (const it of readyNotices(userId, nowMs).items) if (want.has(it.id)) n += upd.run(it.id, userId).changes;
  return n;
}

// ── Opérations joueur (atomiques, idempotentes) ────────────────────────────────

function _incubators(scope, userId) {
  if (scope === 'sandbox') return [{ id: 0, test: true, level: 1, capacity: 2 }];
  try {
    // Amélioration terminée mais pas encore constatée par le village : l'emplacement gagné compte déjà
    return conn().prepare(`SELECT b.id, b.type, k.meta, CASE WHEN b.work_ends_ms <= ? THEN b.work_target ELSE b.level END AS lvl FROM village_buildings b JOIN village_catalog k ON k.id = b.type
      WHERE b.scope = 'real' AND b.user_id = ? AND k.kind = 'incubator' ORDER BY b.id`).all(Date.now(), userId).map(r => ({ id: r.id, type: r.type, eggClass: _incClass(r.meta), test: false, level: r.lvl, capacity: incubatorSlots(r.type, r.lvl) }));
  } catch (_) { return []; }
}

/** Emplacements d'un incubateur (#216) : effet `slots` de son niveau dans la table du village ; sans table (événementiel) : un seul. */
function incubatorSlots(type, level) { return require('./village').effectsAt(type, level)?.slots ?? 1; }

function _fuelStock(scope, userId, item) {
  return scope === 'sandbox' ? (previews.stock(KEY, userId).find(r => r.item === item)?.qty ?? 0) : (monuments.stockOf('real', userId)[item] ?? 0);
}

/**
 * Portée d'une action sur un œuf (#157) : l'avant-première (drapeau `creatures`) donne sa portée ; sinon, seul l'œuf
 * EXPÉRIMENTAL réel du joueur (attribué par le panel au compte du propriétaire) peut être incubé. Un œuf public réel sans
 * incubation ouverte → `incubation_closed` (409, message clair) ; aucun accès du tout → 404 identique.
 */
function _scopeFor(userId, eggUuid) {
  const a = access(userId);
  if (a) return a.scope;
  const r = conn().prepare("SELECT test, retired_at FROM creature_eggs WHERE uuid = ? AND owner_id = ? AND scope = 'real'").get(eggUuid, userId);
  if (r && r.test && !r.retired_at) return 'real';
  if (r) throw new CreatureError(409, 'L\'incubation des œufs fossilisés ouvre bientôt : garde ton œuf précieusement.', 'incubation_closed');
  throw new CreatureError(404, 'Fonctionnalité indisponible.', 'preview_off');
}

function _op(userId, kind, body, fn) {
  const req = String(body?.requestId ?? '');
  if (!REQ_RE.test(req)) throw new CreatureError(400, 'Clé de requête invalide.', 'bad_request_id');
  const eggUuid = String(body?.eggUuid ?? '');
  if (!UUID_RE.test(eggUuid)) throw new CreatureError(400, 'Œuf invalide.', 'bad_egg');
  const scope = _scopeFor(userId, eggUuid);
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT * FROM creature_ops WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.kind !== kind || dup.egg_uuid !== eggUuid) throw new CreatureError(409, 'Clé de requête déjà utilisée pour une autre action.', 'request_reused');
      return { duplicate: true, sandbox: scope === 'sandbox', kind, result: _json(dup.result, null) };
    }
    const egg = _egg(eggUuid);
    if (!egg || egg.scope !== scope || egg.ownerId !== userId || egg.retiredAt) throw new CreatureError(404, 'Œuf introuvable.', 'not_found');
    const nowMs = Date.now();
    const { payload, result } = fn({ scope, egg, req, nowMs });
    _opLog(scope, userId, kind, req, eggUuid, payload, result);
    return { duplicate: false, sandbox: scope === 'sandbox', kind, result };
  });
}

function _activeInc(eggUuid) {
  const r = conn().prepare("SELECT * FROM creature_incubations WHERE egg_uuid = ? AND status = 'active'").get(eggUuid);
  return r ? _incRow(r) : null;
}
/** Œuf en incubation, dans sa chambre avancée jusqu'à maintenant : { ch, inc, st }. */
function _mustInc(eggUuid, nowMs, message = 'Cet œuf n\'est pas en incubation.') {
  const own = _activeInc(eggUuid);
  if (!own) throw new CreatureError(409, message, 'bad_state');
  const ch = _chamber(own.scope, own.userId, own.buildingId, nowMs);
  return { ch, ...ch.eggs.find(e => e.inc.id === own.id) };
}

/** Place un œuf (conservé) dans un emplacement libre d'un incubateur du joueur. Le bac à sable fournit un incubateur de TEST (id 0). */
function incubate(userId, body = {}) {
  return _op(userId, 'incubate', body, ({ scope, egg, nowMs }) => {
    if (egg.status !== 'stored') throw new CreatureError(409, egg.status === 'hatched' ? 'Cet œuf a déjà éclos.' : 'Cet œuf est déjà en incubation.', 'bad_state');
    const incs = _incubators(scope, userId);
    // #168 — œuf d'événement : incubateur événementiel obligatoire (et réciproquement) ; refus SANS rien consommer ni modifier
    const cls = eggClass(egg);
    const classOk = i => i.test || i.eggClass === cls;
    const wrongClass = () => new CreatureError(409, cls === 'event'
      ? 'Cet œuf d\'événement se couve uniquement dans l\'Incubateur événementiel : construis-le dans ton village.'
      : 'L\'Incubateur événementiel est réservé aux œufs d\'événement : place cet œuf dans ton incubateur.',
    cls === 'event' ? 'event_incubator_required' : 'ordinary_incubator_required', { eggClass: cls, buildType: incubatorTypeFor(cls) });
    if (!incs.length) {
      if (cls === 'event') throw wrongClass();
      throw new CreatureError(409, 'Construis d\'abord un incubateur dans ton village.', 'no_incubator');
    }
    const chambers = new Map(incs.map(i => [i.id, _chamber(scope, userId, i.id, nowMs)]));
    const full = i => chambers.get(i.id).eggs.length >= i.capacity;
    // #163 — compatibilité configurable (type de l'espèce ↔ incubateur du catalogue) ; incubateur de TEST et actuel : universels
    const typeId = _species(egg.speciesId)?.typeId ?? null;
    const compat = settings().compat;
    const fits = i => i.test || (classOk(i) && incubatorAccepts(i.type, typeId, compat));
    let target;
    if (body.incubatorId !== undefined && body.incubatorId !== null) {
      target = incs.find(i => i.id === Number(body.incubatorId));
      if (!target) throw new CreatureError(404, 'Incubateur introuvable.', 'no_incubator');
      if (!classOk(target)) throw wrongClass();
      if (full(target)) throw new CreatureError(409, 'Tous les emplacements de cet incubateur sont occupés.', 'incubator_busy');
      if (!fits(target)) throw new CreatureError(409, 'Cet incubateur n\'accepte pas ce type d\'œuf.', 'incubator_incompatible');
    } else {
      if (!incs.some(classOk)) throw wrongClass();
      if (!incs.some(fits)) throw new CreatureError(409, 'Aucun de tes incubateurs n\'accepte ce type d\'œuf.', 'incubator_incompatible');
      target = incs.find(i => fits(i) && !full(i));
      if (!target) throw new CreatureError(409, 'Tous les emplacements de ton incubateur sont occupés.', 'incubator_busy');
    }
    const p = _params(scope, settings().incubation, egg);
    // #184 : œuf de recette d'une grotte — réserve pleine offerte, le vrai charbon du joueur n'est pas touché
    const gift = egg.test && egg.channel === 'cave' ? p.reserveMax * 1000 : 0;
    // Consommation des œufs déjà présents arrêtée à cet instant, AVANT l'arrivée du nouveau ; puis chaleur commune répartie avec lui
    const ch = chambers.get(target.id), taken = new Set(ch.eggs.map(e => e.inc.slot));
    let slot = 0; while (taken.has(slot)) slot++;
    _saveChamber(ch);
    const id = Number(conn().prepare(`INSERT INTO creature_incubations (scope, user_id, egg_uuid, building_id, slot, started_ms, last_tick_ms, last_care_ms, fuel_milli, params)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, egg.uuid, target.id, slot, nowMs, nowMs, nowMs, gift, JSON.stringify(p)).lastInsertRowid);
    _saveChamber(_chamber(scope, userId, target.id, nowMs));
    conn().prepare("UPDATE creature_eggs SET status = 'incubating' WHERE uuid = ? AND status = 'stored'").run(egg.uuid);
    return { payload: { incubatorId: target.id, slot, params: p }, result: { incubationId: id, incubatorId: target.id, slot } };
  });
}

/** Ajoute du charbon (inventaire réel, ou stock de TEST) à la chaleur COMMUNE de l'incubateur de cet œuf, dans la limite des réserves de ses œufs. */
function fuel(userId, body = {}) {
  const qty = Number(body.qty);
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100_000) throw new CreatureError(400, 'Quantité invalide.', 'bad_qty');
  return _op(userId, 'fuel', body, ({ scope, egg, req, nowMs }) => {
    const { ch, inc, st } = _mustInc(egg.uuid, nowMs);
    if (st.ready) throw new CreatureError(409, 'L\'œuf est prêt à éclore : plus besoin de charbon.', 'ready');
    const room = Math.max(0, ch.heat.max * 1000 - ch.fuelMilli);
    if (qty * 1000 > room) throw new CreatureError(409, 'Réserve de charbon trop pleine pour cette quantité.', 'reserve_full', { room: Math.floor(room / 1000) });
    const item = inc.params.fuelItem;
    if (_fuelStock(scope, userId, item) < qty) throw new CreatureError(409, 'Pas assez de charbon dans ton inventaire.', 'missing', { have: _fuelStock(scope, userId, item), need: qty });
    if (scope === 'sandbox') previews.adjustStock(KEY, userId, item, -qty, { kind: 'incubator_fuel', idem: `fuel:${req}` });
    else monuments.adjustStock('real', userId, item, -qty, { kind: 'incubator', ref: req });
    const milli = ch.fuelMilli + qty * 1000;
    _saveChamber(ch, milli);
    conn().prepare('UPDATE creature_incubations SET fuel_loaded = fuel_loaded + ? WHERE id = ?').run(qty, inc.id);
    return { payload: { item, qty, progressMs: st.progressMs }, result: { fuel: milli / 1000 } };
  });
}

/**
 * Caresse (soin horodaté) : relance la vitesse normale ; la progression jusqu'ici est d'abord calculée et figée.
 * `all: true` (#216) : tous les œufs encore en incubation dans le même incubateur, en une seule action.
 */
function care(userId, body = {}) {
  return _op(userId, 'care', body, ({ egg, nowMs }) => {
    const { ch, inc, st } = _mustInc(egg.uuid, nowMs);
    const who = body.all === true ? ch.eggs.filter(e => !e.st.ready) : [{ inc }];
    if (!who.length) throw new CreatureError(409, 'Tous ces œufs sont déjà prêts à éclore.', 'ready');
    _saveChamber(ch);
    const up = conn().prepare('UPDATE creature_incubations SET last_care_ms = ?, cares = cares + 1 WHERE id = ?');
    for (const e of who) up.run(nowMs, e.inc.id);
    return { payload: { progressMs: st.progressMs, wasExpired: st.careExpired, ...(body.all === true ? { eggs: who.map(e => e.inc.eggUuid) } : {}) }, result: { lastCareAt: new Date(nowMs).toISOString(), cared: who.length } };
  });
}

/**
 * #169 — Catalyseur d'éclosion : retire UNE fois `minutes` de temps restant (jamais un multiplicateur). Seulement sur un œuf
 * en cours d'incubation, au chaud ET soigné ; ni charbon, ni caresse, ni stamina ajoutés. Borné au temps restant : si une
 * partie serait perdue, refus `catalyst_waste` sans rien consommer tant que le joueur n'a pas accepté (`acceptLoss`).
 * À l'échéance : « prêt à éclore », l'éclosion reste volontaire. L'œuf de recette (#157) garde son temps réel.
 */
function catalyst(userId, body = {}) {
  const A = require('./alchemy');
  if (!A.open(userId)) throw new CreatureError(404, 'Fonctionnalité indisponible.', 'catalyst_off');
  return _op(userId, 'catalyst', body, ({ scope, egg, req, nowMs }) => {
    const it = A.item(body.item);
    if (!it) throw new CreatureError(400, 'Catalyseur inconnu.', 'bad_item');
    if (egg.test) throw new CreatureError(409, 'L\'œuf de recette garde son temps réel : aucun catalyseur.', 'catalyst_test');
    const { ch, inc, st } = _mustInc(egg.uuid, nowMs), p = inc.params;
    if (st.ready) throw new CreatureError(409, 'L\'œuf est déjà prêt à éclore.', 'ready');
    if (st.careExpired) throw new CreatureError(409, 'Caresse d\'abord ton œuf.', 'catalyst_care');
    if (!st.heating) throw new CreatureError(409, 'Remets d\'abord ton œuf au chaud.', 'catalyst_cold');
    if ((A.stockOf(scope, userId)[it.id] ?? 0) < 1) throw new CreatureError(409, 'Tu n\'as pas ce catalyseur.', 'no_catalyst');
    if (body.minutes !== undefined && body.minutes !== it.minutes) throw new CreatureError(409, 'L\'effet de ce catalyseur vient de changer : vérifie-le.', 'recipe_changed');
    const k = p.timeScale || 1, left = p.durationMs - st.progressMs, full = it.minutes * 60_000 * k;
    const gain = Math.min(left, full);
    const beforeMs = Math.ceil(left / k), lostMs = Math.floor((full - gain) / k);
    if (lostMs > 0 && body.acceptLoss !== true) {
      throw new CreatureError(409, 'Une partie de ce catalyseur serait perdue.', 'catalyst_waste', { item: it.id, leftMs: beforeMs, lostMs });
    }
    const afterMs = Math.ceil((left - gain) / k);
    const details = { eggUuid: egg.uuid, incubationId: inc.id, minutes: it.minutes, beforeMs, afterMs, lostMs };
    const owned = A.adjust(scope, userId, it.id, -1, { kind: 'use', ref: `use:${req}`, details });
    st.progressMs += gain; st.ready = st.progressMs >= p.durationMs;
    _saveChamber(ch);
    return { payload: { item: it.id, ...details }, result: { item: it.id, owned, beforeMs, afterMs, lostMs, ready: gain >= left } };
  });
}

function _pickWeighted(list, rand) {
  const tot = list.reduce((a, x) => a + Math.max(0, x.weight ?? 1), 0);
  let r = rand() * tot;
  for (const x of list) { r -= Math.max(0, x.weight ?? 1); if (r < 0) return x; }
  return list[list.length - 1];
}

/** Tirage serveur à l'éclosion dans le pool validé de l'espèce ; sexe équilibré par espèce (petites populations comprises). */
function _draw(scope, synthetic, sp, rand) {
  const counts = { m: 0, f: 0 };
  for (const r of conn().prepare('SELECT sex, COUNT(*) n FROM creatures WHERE scope = ? AND synthetic = ? AND species_id = ? GROUP BY sex').all(scope, synthetic, sp.id)) counts[r.sex] = r.n;
  const sex = counts.m < counts.f ? 'm' : counts.f < counts.m ? 'f' : (rand() < 0.5 ? 'm' : 'f');
  const stats = {};
  for (const k of STAT_KEYS) {
    const base = Number(sp.stats[k] ?? 0), vp = (sp.variancePct ?? 0) / 100;
    stats[k] = Math.max(0, Math.round(base * (1 + (rand() * 2 - 1) * vp)));
  }
  const pick = list => (list && list.length ? list[Math.min(list.length - 1, Math.floor(rand() * list.length))] : null);
  const a = pick(sp.skills.active), ps = pick(sp.skills.passive);
  const variant = sp.variants.length ? _pickWeighted(sp.variants, rand).id : 'normal';
  return { sex, stats, skills: { active: a ? [a.id] : [], passive: ps ? [ps.id] : [] }, variant };
}

/** Éclosion idempotente : une seule créature par œuf (contrainte unique), même numéro, même édition. `roll` (#215) : tirage injecté par les tests. */
function hatch(userId, body = {}, { rand = Math.random, roll } = {}) {
  return _op(userId, 'hatch', body, ({ scope, egg, nowMs }) => {
    if (egg.status === 'hatched') throw new CreatureError(409, 'Cet œuf a déjà éclos.', 'already_hatched', { creatureUuid: egg.creatureUuid });
    const { ch, inc, st } = _mustInc(egg.uuid, nowMs, 'Place d\'abord l\'œuf dans un incubateur.');
    if (!st.ready) throw new CreatureError(409, 'L\'œuf n\'est pas encore prêt.', 'not_ready', { progress: st.progressMs / inc.params.durationMs });
    const sp = _species(egg.speciesId);
    if (!sp) throw new CreatureError(500, 'Espèce introuvable.', 'bad_species');
    const synth = egg.qa ? 2 : egg.synthetic ? 1 : 0;
    const d = _draw(scope, synth, sp, rand);
    const rez = resonance.draw(egg, _edition(egg.editionId), settings().resonance, roll);   // #215 : même transaction, donc jamais retiré
    const uuid = crypto.randomUUID();
    // #163 — numéro public individuel : série PUBLIQUE seulement (jamais pour un œuf synthétique ou de recette), même transaction
    const publicNo = _publicSeries({ scope, synthetic: synth, test: egg.test }) ? _nextPublicNo() : null;
    conn().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, public_no, resonance)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(uuid, scope, synth, egg.uuid, egg.editionId, egg.speciesId, egg.serial, userId, egg.originalOwnerId,
      d.sex, sp.rarity, d.variant, JSON.stringify(d.stats), JSON.stringify(d.skills), sp.staminaMax, sp.staminaMax, egg.test ? 1 : 0, publicNo, rez.level);
    const done = conn().prepare("UPDATE creature_eggs SET status = 'hatched', hatched_at = datetime('now'), creature_uuid = ? WHERE uuid = ? AND status = 'incubating'").run(uuid, egg.uuid);
    if (done.changes !== 1) throw new CreatureError(409, 'Cet œuf a déjà éclos.', 'already_hatched');
    conn().prepare("UPDATE creature_incubations SET status = 'done', progress_ms = ?, fuel_milli = ?, last_tick_ms = ?, finished_ms = ? WHERE id = ?")
      .run(st.progressMs, 0, st.lastTickMs, nowMs, inc.id);
    // Chaleur restante : pour les autres œufs, ou gardée par le bâtiment pour le prochain (#216)
    _saveChamber({ ...ch, eggs: ch.eggs.filter(e => e.inc.id !== inc.id) });
    return { payload: { incubationId: inc.id, fuelLeft: ch.fuelMilli / 1000, resonance: rez }, result: { creature: _creature(uuid) } };
  });
}

function _creature(uuid) {
  const r = conn().prepare('SELECT * FROM creatures WHERE uuid = ?').get(uuid);
  if (!r) return null;
  return { uuid: r.uuid, synthetic: r.synthetic === 1, eggUuid: r.egg_uuid, editionId: r.edition_id, speciesId: r.species_id, serial: r.serial, sex: r.sex, rarity: r.rarity,
    variant: r.variant, stats: _json(r.birth_stats, {}), skills: _json(r.skills, { active: [], passive: [] }), level: r.level, xp: r.xp, stamina: r.stamina,
    staminaMax: r.stamina_max, nickname: r.nickname, hatchedAt: r.hatched_at, originalOwnerId: r.original_owner_id, test: !!r.test, retiredAt: r.retired_at ?? null,
    publicNo: r.public_no ?? null, publicId: publicId(r.public_no), resonance: r.resonance ?? 'normal' };
}

// ── Vue joueur ──────────────────────────────────────────────────────────────────

/** Fiche montrée au joueur : brouillon en bac à sable (recette), fiche PUBLIÉE (figée) pour les œufs et créatures réels. */
function _speciesPublic(sp, scope) {
  if (!sp) return null;
  const pub = scope === 'real' ? sp.published : null;
  const f = pub ?? (scope === 'real' ? { names: sp.names, descriptions: sp.descriptions, rarity: sp.rarity, icon: sp.icon, color: sp.color, image: null, eggImage: null } : _publicSnapshot(sp));
  return { id: sp.id, names: f.names ?? {}, descriptions: f.descriptions ?? {}, rarity: f.rarity, icon: f.icon || '🦎', color: f.color, image: f.image ?? null, facing: facingOf(f.image), eggImage: f.eggImage ?? null,
    talents: f.talents ?? null, typeId: sp.typeId ?? null, diet: forage.dietView(sp) };   // #170 : régime de l'espèce
}

/** Édition « ouverte » (#163, Premiers pas) : pas de plafond affiché au joueur (numéro seul). */
const _openEdition = id => !!DEFAULT_EDITIONS.find(e => e.id === id && e.open) || id === settings().starter.editionId;

// ── #163 : bestiaire du joueur ──────────────────────────────────────────────────

/**
 * Matériaux ciblés, vue publique (#153) : `materials` [{ id, names, icon }] (ordre du catalogue : profondeur puis id),
 * `materialRarity` ; materialId/materialNames/materialIcon gardés pour un ancien client (premier matériau).
 */
function _materialsView(drop) {
  const ids = dropMaterials(drop);
  if (!ids) return { materialId: null, materialNames: null, materialIcon: null, materials: null, materialRarity: null };
  const cat = monuments.materials();
  const list = ids.map(id => { const m = cat.get(id); return { id, names: m?.names ?? null, icon: m?.icon ?? null, minDepth: m?.minDepth ?? 0 }; })
    .sort((a, b) => a.minDepth - b.minDepth || a.id.localeCompare(b.id)).map(({ id, names, icon }) => ({ id, names, icon }));
  const first = (drop.materialId && list.find(m => m.id === drop.materialId)) || list[0];
  return { materialId: first?.id ?? null, materialNames: first?.names ?? null, materialIcon: first?.icon ?? null, materials: list, materialRarity: drop.materialRarity ?? null };
}

const _silKey = url => crypto.createHash('sha256').update(`dig-silhouette-v1:${url}`).digest('hex').slice(0, 16);
/**
 * Sources PUBLIQUES actives d'une espèce (jamais une probabilité ni une réserve non ouverte) : minage (#153), parrainage
 * (#157), premier œuf (#163). Une espèce sans source active n'a pas de ligne (« source à venir » côté client).
 */
function _publicSources(spId, st = settings()) {
  const out = [];
  const eds = editions().filter(e => e.speciesId === spId && e.status === 'active');
  for (const e of eds) {
    if (st.drop.enabled && st.drop.audience === 'registered' && dropPool(st.drop).includes(e.id) && e.channels.mining.quota > 0) {   // #177 : pool
      const mv = _materialsView(st.drop);
      out.push({ kind: 'mining', minDepth: e.minDepth, ...mv,
        remaining: Math.max(0, e.channels.mining.quota - e.channels.mining.issued), cap: e.cap, perPlayer: st.drop.maxPerPlayerPerEdition, editionNames: e.names,
        chancePct: st.drop.chancePerMillion / 10_000, poolSize: dropPool(st.drop).length });
    }
    if (st.referral.enabled && st.referral.editionId === e.id && e.channels.referral.quota > 0) {
      out.push({ kind: 'referral', referees: st.referral.referees, depth: st.referral.depth, editionNames: e.names });
    }
    if (st.starter.enabled && st.starter.editionId === e.id && e.channels.starter.quota > 0) {
      out.push({ kind: 'starter', guarantee: st.starter.guaranteeBlocks, editionNames: e.names });
    }
    if (st.progress.enabled && PROGRESS_IDS.includes(e.id)) out.push({ kind: 'progress', depth: e.minDepth, editionNames: e.names });   // #206
    if (st.hidden.enabled && HIDDEN_IDS.includes(e.id) && e.channels.hidden.quota > 0) out.push({ kind: 'hidden', minDepth: e.minDepth, editionNames: e.names });   // #225
    // #184 : nid d'une grotte (niveau seulement : le nom de la grotte dirait celui de l'espèce)
    const cave = e.channels.cave.quota > 0 && CAVES_184.CAVES.find(x => x.editionId === e.id);
    if (cave && previews.settings('wild_caves').mode === 'public') out.push({ kind: 'cave', level: cave.level, editionNames: e.names });
    const first = e.id === FIRSTDAY.EDITION_ID && require('./firstDayEgg').publicSource();   // #286 : rien avant le premier jour
    if (first) out.push({ ...first, editionNames: e.names });
    const rite = require('./grimoire').publicSource(e.id);   // #292
    if (rite) out.push({ ...rite, editionNames: e.names });
    // #168 — source DATÉE : affichée pendant la fenêtre (live) et après (période passée), jamais une probabilité
    if (st.holiday.editionId === e.id && e.channels.event.quota > 0 && (st.holiday.enabled || e.channels.event.issued > 0)) {
      const now = Date.now();
      out.push({ kind: 'holiday', startsAt: st.holiday.startsAt, endsAt: st.holiday.endsAt, live: !!st.holiday.enabled && now >= Date.parse(st.holiday.startsAt) && now < Date.parse(st.holiday.endsAt),
        editionNames: e.names });
    }
  }
  return out;
}

/**
 * Bestiaire : espèces PUBLIÉES et visibles (réglage « auto » = au moins une source publique active, ou déjà possédée par le
 * joueur ; « shown » / « hidden » forcés au panel ; espèces de recette jamais listées). Non découverte (aucune créature éclose
 * par le joueur) : silhouette mystère, nom et description cachés, type, rareté et sources visibles. Collection personnelle :
 * créatures publiques du joueur (numéro public), œufs détenus. Aucune donnée d'un autre joueur.
 */
function bestiary(userId) {
  const st = settings();
  const tps = types();
  const tmap = new Map(tps.map(t => [t.id, t]));
  const mineC = conn().prepare("SELECT uuid FROM creatures WHERE scope = 'real' AND owner_id = ? AND synthetic <> 1 AND test = 0 AND retired_at IS NULL ORDER BY public_no, hatched_at").all(userId).map(r => _creature(r.uuid));
  const everC = new Set(conn().prepare("SELECT DISTINCT species_id FROM creatures WHERE scope = 'real' AND synthetic <> 1 AND test = 0 AND (owner_id = ? OR original_owner_id = ?)").all(userId, userId).map(r => r.species_id));
  const eggsHeld = new Map(conn().prepare("SELECT species_id, COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND owner_id = ? AND test = 0 AND status != 'hatched' AND retired_at IS NULL GROUP BY species_id").all(userId).map(r => [r.species_id, r.n]));
  const RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));
  const origin = new Map(editions().sort((a, b) => (a.status === 'active') - (b.status === 'active')).map(e => [e.speciesId, originOf(e)]));   // #206 : filtre par provenance ; l'édition ouverte prime (#225 : Opalisse)
  const list = [];
  for (const sp of species()) {
    if (sp.status !== 'active' || sp.catalogStatus !== 'published' || sp.bestiary === 'hidden') continue;
    const sources = _publicSources(sp.id, st);
    const discovered = everC.has(sp.id);
    // « auto » : source publique active, ou espèce déjà possédée (une espèce de recette, sans source ni œuf public, n'apparaît pas)
    if (sp.bestiary === 'auto' && !sources.length && !discovered && !eggsHeld.has(sp.id)) continue;
    const pub = _speciesPublic(sp, 'real');
    const t = sp.typeId ? tmap.get(sp.typeId) : null;
    const base = { key: discovered ? sp.id : `x${_silKey(sp.id).slice(0, 10)}`, discovered, rarity: pub.rarity, color: pub.color,
      type: t ? { id: t.id, icon: t.icon, color: t.color, names: t.names } : null, sources, origin: origin.get(sp.id) ?? 'other', eggsHeld: eggsHeld.get(sp.id) ?? 0 };
    if (discovered) {
      list.push({ ...base, id: sp.id, names: pub.names, descriptions: pub.descriptions, icon: pub.icon, image: pub.image, eggImage: pub.eggImage, diet: pub.diet, anim: diglingAnim.forCreature(pub, { mode: st.anim.mode }),
        mine: mineC.filter(c => c.speciesId === sp.id).map(c => ({ uuid: c.uuid, publicId: c.publicId, sex: c.sex, variant: c.variant, level: c.level })) });
    } else {
      list.push({ ...base, silhouette: silhouetteUrl(pub.image) });
    }
  }
  list.sort((a, b) => ((a.type ? tmap.get(a.type.id)?.sort : 9999) - (b.type ? tmap.get(b.type.id)?.sort : 9999)) || (RANK[a.rarity] ?? 0) - (RANK[b.rarity] ?? 0) || String(a.key).localeCompare(String(b.key)));
  return { types: tps.filter(t => t.status === 'active').map(t => ({ id: t.id, icon: t.icon, color: t.color, names: t.names })), species: list,
    discovered: list.filter(x => x.discovered).length, total: list.length, creatures: mineC.length };
}

/** #229 — ce compte a-t-il déjà fait éclore cette espèce (hors recette) ? Sinon, ni son nom ni son image ne lui sont montrés. */
const hasHatched = (userId, speciesId) => !!conn().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND species_id = ? AND NOT test LIMIT 1").get(userId, speciesId);
const silhouetteUrl = image => (image ? `/media/creatures/silhouette/${_silKey(image)}.webp` : null);
const _silCache = new Map();
/** Silhouette mystère (image de l'espèce publiée, noircie, alpha conservé) : clé opaque, jamais l'image d'origine. */
async function silhouette(key) {
  if (!/^[0-9a-f]{16}$/.test(String(key))) return null;
  if (_silCache.has(key)) return _silCache.get(key);
  const sp = species().find(x => x.catalogStatus === 'published' && x.published?.image && _silKey(x.published.image) === key);
  const m = sp && /^\/media\/icons\/([a-f0-9]{16})\.webp$/.exec(sp.published.image);
  let img = null;
  try { img = m ? require('./iconStudio').getImage(m[1]) : null; } catch (_) { img = null; }
  if (!img) return null;
  const sharp = require('sharp');
  const { data, info } = await sharp(img.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { data[i] = 52; data[i + 1] = 60; data[i + 2] = 80; }
  const bytes = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 80 }).toBuffer();
  if (_silCache.size > 64) _silCache.clear();
  _silCache.set(key, bytes);
  return bytes;
}

function _rulesView(p) {
  return { durationHours: p.durationMs / HOUR, fuelItem: p.fuelItem, fuelPerHour: p.fuelPerHour, reserveMax: p.reserveMax, careIntervalHours: p.careMs / HOUR,
    careExpired: p.careExpired, slowPct: p.slowPct, timeScale: p.timeScale || 1 };
}
const playerView = (userId, o) => viewCache.during(() => _playerView(userId, o));   // #252 : catalogues lus une fois par vue
function _playerView(userId, { nowMs = Date.now() } = {}) {
  const va = viewAccess(userId);
  if (!va) throw new CreatureError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const { scope } = va;
  const s = settings().incubation;
  const drop = settings().drop;
  // Œufs RÉELS toujours listés (découverte sans incubateur) ; en bac à sable, ils s'ajoutent aux œufs de TEST
  const eggs = conn().prepare(`SELECT uuid FROM creature_eggs WHERE owner_id = ? AND status != 'hatched' AND (scope = ? OR scope = 'real') AND retired_at IS NULL
    ORDER BY scope = 'real' DESC, found_at, serial`).all(userId, scope).map(r => _egg(r.uuid));
  // #157 — un œuf expérimental réel ouvre l'incubation pour CET œuf seulement (recette du propriétaire)
  const hasTest = eggs.some(e => e.test && e.scope === 'real');
  const incScopes = hasTest && scope !== 'real' ? [scope, 'real'] : [scope];
  const chambers = new Map(incScopes.flatMap(sc => [..._chambers(sc, userId, nowMs)]));
  const incs = new Map([...chambers.values()].flatMap(ch => ch.eggs.map(e => [e.inc.eggUuid, e.view])));
  const eds = new Map();
  const spMap = new Map(species().map(x => [x.id, x]));
  // #177 : éditions du pool fossile → type de l'œuf (jamais l'espèce avant l'éclosion) pour le texte de découverte
  const poolIds = new Set(dropPool(drop));
  const typeOf = new Map(types().map(t => [t.id, { id: t.id, icon: t.icon, color: t.color, names: t.names }]));
  const ed = id => { if (!eds.has(id)) { const e = _edition(id); const isProg = !!e && PROGRESS_IDS.includes(e.id), isHid = !!e && (HIDDEN_IDS.includes(e.id) || e.id === SPIRIT.EDITION_ID); const t = e && (isProg || isHid || poolIds.has(e.id)) ? typeOf.get(spMap.get(e.speciesId)?.typeId) ?? null : null;
    eds.set(id, e ? { id: e.id, names: e.names, cap: _openEdition(e.id) ? null : e.cap, origin: originOf(e), ...(t ? { ...(isProg || isHid ? { rarity: spMap.get(e.speciesId).rarity, depth: e.minDepth } : { fossil: true }), type: t } : {}) } : { id, names: {}, cap: null }); } return eds.get(id); };
  // #184 : œuf ou créature de recette d'une espèce encore en brouillon → visuels du brouillon
  const spView = (id, sc = scope, test = false) => _speciesPublic(spMap.get(id), test && !spMap.get(id)?.published ? 'sandbox' : sc) ?? { id, names: {}, rarity: null, icon: '❔' };
  const animMode = settings().anim.mode;   // #185
  const animated = (sp, test) => ({ ...sp, anim: diglingAnim.forCreature(sp, { mode: animMode, test: !!test }) });
  const crs = conn().prepare(`SELECT uuid, scope FROM creatures WHERE owner_id = ? AND (scope = ? OR scope = 'real') AND retired_at IS NULL ORDER BY hatched_at DESC, serial`).all(userId, scope)
    .map(r => ({ ..._creature(r.uuid), scope: r.scope }));
  const skillNames = {}, variantNames = {};
  for (const x of spMap.values()) {
    for (const k of ['active', 'passive']) for (const sk of x.skills[k] ?? []) skillNames[`${x.id}:${sk.id}`] = { kind: k, names: sk.names, cost: sk.cost, cooldownS: sk.cooldownS };
    for (const v of x.variants ?? []) variantNames[`${x.id}:${v.id}`] = v.names;
  }
  // #216 : `used` / `capacity` emplacements, `busy` = complet, `heat` = chaleur commune du bâtiment
  const incubators = va.incubation || hasTest ? _incubators(va.incubation ? scope : 'real', userId).map(i => {
    const ch = chambers.get(i.id) ?? _chamber(i.test ? 'sandbox' : 'real', userId, i.id, nowMs);
    return { ...i, used: ch.eggs.length, busy: ch.eggs.length >= i.capacity, heat: ch.heat };
  }) : [];
  const ts = settings().test;
  // #168 — incubateurs compatibles avec CHAQUE œuf (classe événement/ordinaire + type #163) : boutons et liens du client
  const compat = settings().compat;
  const _fitIds = e => {
    const cls = eggClass(e), typeId = spMap.get(e.speciesId)?.typeId ?? null;
    return incubators.filter(i => i.test || (i.eggClass === cls && incubatorAccepts(i.type, typeId, compat))).map(i => i.id);
  };
  const history = conn().prepare('SELECT kind, egg_uuid, payload, result, created_at FROM creature_ops WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 15').all(scope, userId)
    .map(r => ({ kind: r.kind, eggUuid: r.egg_uuid, at: r.created_at, payload: _json(r.payload, null) }));
  return {
    scope, sandbox: scope === 'sandbox', nowMs, incubation: va.incubation,
    // #157 : bâtiment ouvert à tous, incubation publique fermée (état expliqué au joueur)
    building: settings().building.enabled === true, publicIncubation: va.incubation && scope === 'real',
    discovery: (() => {
      const de = _edition(drop.editionId);
      const mv = _materialsView(drop);
      // Règle publique de la chasse (#153) : palier, matériau ciblé, œufs restants du minage, limite par joueur.
      // #177 (GO du 25/12 : « expliquer taux global, seuil, règles, types possibles/épuisés ») : UN jet par bloc éligible pour
      // tout le pool (chancePct), puis type au hasard parmi les éditions encore accessibles ; par type : stock restant, œuf
      // déjà obtenu — jamais le nom ni l'image du Digling avant éclosion (silhouettes du bestiaire).
      const tmap = new Map(types().map(t => [t.id, t]));
      const open = drop.enabled ? _poolOpen(drop) : [];
      const pool = open.map(e => {
        const t = e.typeId ? tmap.get(e.typeId) : null;
        const remaining = Math.max(0, Math.min(e.channels.mining.quota - e.channels.mining.issued, e.cap - e.issued));
        const owned = drop.maxPerPlayerPerEdition > 0 && _ownedOfEdition(userId, e.id) >= drop.maxPerPlayerPerEdition;
        return { editionId: e.id, names: e.names, cap: e.cap, remaining, minDepth: e.minDepth, state: owned ? 'owned' : remaining > 0 ? 'open' : 'sold_out',
          type: t ? { id: t.id, icon: t.icon, color: t.color, names: t.names } : null };
      });
      const live = !!(drop.enabled && dropAudience(userId, drop) && (open.length > 0 || de?.status === 'active'));
      return { live, minDepth: open.length ? Math.min(...open.map(e => e.minDepth)) : (de?.minDepth ?? 0),
        ...mv,
        edition: de ? { names: de.names, cap: de.cap, remaining: Math.max(0, (de.channels.mining?.quota ?? 0) - (de.channels.mining?.issued ?? 0)) } : null,
        perPlayer: drop.maxPerPlayerPerEdition, chancePct: drop.chancePerMillion / 10_000, pool,
        poolRemaining: pool.reduce((a, x) => a + x.remaining, 0), poolCap: pool.reduce((a, x) => a + x.cap, 0),
        poolOpenForMe: pool.filter(x => x.state === 'open').length,
        rage: (() => { try { return !!require('./rage').access(userId); } catch (_) { return false; } })() };   // #177 : Rage naturelle mentionnée si ouverte au compte
    })(),
    rules: { durationHours: s.durationHours, fuelItem: s.fuelItem, fuelPerHour: s.fuelPerHour, reserveMax: s.reserveMax, careIntervalHours: s.careIntervalHours,
      careExpired: s.careExpired, slowPct: s.slowPct, timeScale: scope === 'sandbox' ? s.sandboxTimeScale : 1 },
    testRules: hasTest ? { durationHours: ts.durationHours, fuelItem: s.fuelItem, fuelPerHour: ts.fuelPerHour, reserveMax: ts.reserveMax,
      careIntervalHours: ts.careIntervalMinutes / 60, careExpired: ts.careExpired, slowPct: ts.slowPct, timeScale: 1 } : null,
    fuelStock: _fuelStock(scope, userId, s.fuelItem),
    catalysts: (() => { try { return require('./alchemy').eggView(userId, scope); } catch (_) { return null; } })(),   // #169
    incubators,
    // #168 — bâtiment à construire selon la classe de l'œuf (lien « Construire » vers le catalogue du village)
    incubatorTypes: { event: incubatorTypeFor('event'), ordinary: incubatorTypeFor('ordinary') },
    eggs: eggs.map(e => ({ uuid: e.uuid, serial: e.serial, synthetic: e.synthetic, real: e.scope === 'real', status: e.status, foundAt: e.foundAt, channel: e.channel, edition: ed(e.editionId),
      species: e.status === 'stored' || e.status === 'incubating' ? { id: null, icon: '🥚', hidden: true } : spView(e.speciesId, e.scope, e.test),
      eggImage: spView(e.speciesId, e.scope, e.test).eggImage ?? null, seen: e.scope !== 'real' || !!e.seenAt,
      firstDay: e.provenance?.source === 'first_day',   // #286
      ritual: e.provenance?.source === 'ritual',   // #292
      holiday: e.channel === 'event' && e.provenance?.source === 'holiday',   // #168 : œuf de Noël (fenêtre festive, libellé dédié)
      test: !!e.test, canIncubate: (va.incubation && e.scope === scope) || (e.test && e.scope === 'real'), incubation: incs.get(e.uuid) ?? null,
      from: foundView(e),   // #244
      eggClass: eggClass(e), fits: e.status === 'stored' ? _fitIds(e) : [],   // #168 : œuf d'événement → incubateur événementiel
      // #157 — règles NORMALES de CET œuf (espèce ; recette = réglages de test), pour l'aide ⓘ et la durée affichée
      rules: _rulesView(_params(e.scope, s, e)) })),
    creatures: crs.map(c => ({ ...c, from: c.eggUuid ? foundView(_egg(c.eggUuid)) : null, edition: ed(c.editionId), species: animated(spView(c.speciesId, c.scope, c.test), c.test),
      skills: { active: c.skills.active.map(id => ({ id, ...(skillNames[`${c.speciesId}:${id}`] ?? { names: { fr: id } }) })),
        passive: c.skills.passive.map(id => ({ id, ...(skillNames[`${c.speciesId}:${id}`] ?? { names: { fr: id } }) })) },
      variantNames: variantNames[`${c.speciesId}:${c.variant}`] ?? { fr: c.variant },
      // #158 — exploration (null tant qu'elle ne concerne pas cette créature : recette fermée, ou créature publique)
      exploration: _exploreState(c, userId, nowMs),
      training: (() => { try { return c.scope === 'real' ? require('./training').creatureView(c.uuid) : null; } catch (_) { return null; } })(),   // #214 : null = ne progresse pas
      ..._growth(c, spView(c.speciesId, c.scope, c.test).typeId),   // #254 : statistiques du niveau, prochains gains, vitesse d'expédition
      noXp: (() => { try { return require('./training').neverGains(c.uuid); } catch (_) { return false; } })(),   // #222 : dit « ne gagne pas d'XP »
      health: c.scope === 'real' ? _climate(k => k.health(c.uuid, nowMs)) : null,   // #279 : résistance, risque du jour, maladie ; null = climats fermés
      cart: c.scope === 'real' ? _cart(l => l.slotOf(c.uuid)) : null,   // #281
      gear: _gear(l => l.slotOf(c.uuid)) })),   // #213 : null = pas d'emplacement (recette, bac à sable)
    camp: crs.length ? (() => { try { return require('./training').publicPrograms(); } catch (_) { return null; } })() : null,   // #252 : séances ouvertes (durée, prix, XP), affichées sur la fiche
    climate: scope === 'real' && crs.length ? _climate(k => k.view(userId, nowMs)) : null,   // #279
    carts: crs.length ? _cart(l => l.creaturesView(userId)) : null,   // #281 : carrioles et récolte longue ; null = Scierie fermée et rien de possédé
    gear: crs.length ? _gear(l => l.creaturesView(userId)) : null,   // #213 : sacoches du joueur ; null = maroquinerie fermée et rien de possédé
    seedNews: scope === 'real' ? (() => { try { return require('./orchard').discoveries(userId); } catch (_) { return []; } })() : [],   // #241 : graines de verger dont la fenêtre n'a pas été fermée (démarrage, autre appareil)
    seals: scope === 'real' ? (() => { try { return require('./seals').playerView(userId); } catch (_) { return null; } })() : null,   // #232 : sceaux et compétences apprises ; null = fermés
    badge: previews.playerMode(KEY, userId),   // #139 : pastille BÊTA / TEST
    caves: (() => { try { return require('./wildCave').summary(userId); } catch (_) { return null; } })(),   // #184 : null = grottes fermées pour ce compte
    survival: (() => { try { return require('./survival').tileSummary(userId); } catch (_) { return null; } })(),   // #245 : null = Épreuve des profondeurs fermée pour ce compte
    adventures: (() => { try { return require('./adventures').summary(userId); } catch (_) { return null; } })(),   // #188 : null = aventures fermées pour ce compte
    exploreItems: crs.length ? _exploreItems({ natural: crs.some(c => c.test) }) : null,
    history,
    // #163 — premier œuf (progression publique, garantie) et bestiaire
    starter: starterProgress(userId),
    progress: progressView(userId),   // #206 : paliers de profondeur
    hidden: hiddenView(userId),   // #225 : œufs cachés ; null = fermés
    resonance: _resonanceRule(userId),   // #215 : règle publique ; null = tirage fermé
    holiday: holidayView(userId, { nowMs }),   // #168 : cadeau de Noël (fenêtre, reçu)
    bestiary: bestiary(userId),
    types: types().filter(t => t.status === 'active').map(t => ({ id: t.id, icon: t.icon, color: t.color, names: t.names })),
    naming: settings().naming,   // #163 : nom collectif (Digling / Diglings) appliqué par public/js/naming.js
  };
}

/**
 * #185 — démonstration des Diglings animés, la même pour tous les inscrits : l'illustration publiée et ses boucles, sans créature,
 * sans identifiant ni écriture en base (rien n'est possédé, dépensé ou gagné). null = désactivée ou animation indisponible.
 */
function animDemo() {
  const mode = settings().anim.mode;
  if (mode === 'off') return null;
  const sp = _speciesPublic(species().find(x => x.id === diglingAnim.DEMO_SPECIES), 'real');
  const anim = diglingAnim.forCreature(sp, { mode, test: true });
  if (!anim) return null;
  const zone = require('./creatureExplore').DEFAULT_ZONES.find(z => z.id === 'lisiere');
  return { species: { names: sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing, anim }, zone: { image: zone?.image ?? null } };
}

/** #215 — chances publiques et œufs concernés (grottes citées seulement si elles donnent de vrais œufs à ce compte). */
function _resonanceRule(userId) {
  const s = settings().resonance;
  if (!s.enabled) return null;
  let caves = false;
  try { caves = require('./wildCave').scopeOf(userId) === 'real'; } catch (_) { /* grottes absentes */ }
  return { odds: resonance.oddsToPct(s.odds), caves };
}

function _exploreState(c, userId, nowMs) {
  if (c.scope !== 'real') return null;
  try { return require('./creatureExplore').creatureState(c, userId, { nowMs }); } catch (_) { return null; }
}
function _climate(fn) { try { return fn(require('./climate')); } catch (err) { console.error('[creatures] climat', err.message); return null; } }
function _cart(fn) { try { return fn(require('./sawmill')); } catch (_) { return null; } }
function _gear(fn) { try { return fn(require('./leather')); } catch (_) { return null; } }
function _exploreItems(o) { try { return require('./creatureExplore').itemInfo(o); } catch (_) { return null; } }

/** Fenêtre de découverte d'un œuf réel vue par le joueur (présentée au chargement suivant tant qu'elle ne l'est pas). */
function markSeen(userId, body = {}) {
  // #206 : fenêtre groupée → `eggUuids` (plusieurs œufs vus d'un coup)
  const list = Array.isArray(body?.eggUuids) ? body.eggUuids.map(String) : [String(body?.eggUuid ?? '')];
  if (!list.length || list.length > 20 || !list.every(u => UUID_RE.test(u))) throw new CreatureError(400, 'Œuf invalide.', 'bad_egg');
  const up = conn().prepare("UPDATE creature_eggs SET seen_at = datetime('now') WHERE uuid = ? AND owner_id = ? AND scope = 'real' AND seen_at IS NULL");
  const n = db.runTransaction(() => list.reduce((a, u) => a + up.run(u, userId).changes, 0));
  return { seen: true, changed: n > 0 };
}

// ── Administration ──────────────────────────────────────────────────────────────

/** Œuf SYNTHÉTIQUE pour la recette (bac à sable d'un compte listé) : aucun quota réel consommé. Option : charbon de TEST. */
function grantTestEgg({ user, editionId, fuel: testFuel = 0 } = {}, { actor = 'admin' } = {}) {
  const txt = String(user ?? '').trim();
  let u = null;
  if (/^#?\d{1,12}$/.test(txt)) u = db.getUserById(Number(txt.replace('#', '')));
  if (!u) u = conn().prepare('SELECT id, username FROM users WHERE lower(username) = lower(?)').get(txt);
  if (!u) throw new CreatureError(400, 'Compte introuvable.', 'unknown_user');
  const a = access(u.id);
  if (!a || a.scope !== 'sandbox') throw new CreatureError(409, 'Ce compte n\'a pas de bac à sable « créatures » (mode privé/pilote et compte listé) : rien n\'est donné.', 'not_sandbox');
  const eid = String(editionId ?? settings().drop.editionId);
  if (!_edition(eid)) throw new CreatureError(400, 'Édition inconnue.', 'bad_edition');
  const f = Number(testFuel ?? 0);
  if (!Number.isSafeInteger(f) || f < 0 || f > 100_000) throw new CreatureError(400, 'Charbon de test : 0 à 100000.', 'bad_qty');
  return db.runTransaction(() => {
    const egg = mintEgg({ scope: 'sandbox', userId: u.id, editionId: eid, channel: 'admin', synthetic: true, provenance: { source: 'admin_test', actor } });
    if (f > 0) previews.inject(KEY, u.id, settings().incubation.fuelItem, f, { actor, note: 'charbon de test (#135)' });
    _audit('test_egg', { userId: u.id, editionId: eid, uuid: egg.uuid, serial: egg.serial, fuel: f }, actor);
    return { egg, user: { id: u.id, username: u.username } };
  });
}

// ── #157 : œuf expérimental du propriétaire (recette réelle, répétable) ─────────────

/** Compte de recette vérifié (ID ET pseudo) ; null si le compte n'existe pas ou a changé de pseudo. */
function _testAccount() {
  const u = db.getUserById(TEST_ACCOUNT.id);
  return u && String(u.username).toLowerCase() === TEST_ACCOUNT.username ? { id: u.id, username: u.username } : null;
}
function _testRows(uid) {
  const eggs = conn().prepare("SELECT uuid FROM creature_eggs WHERE scope = 'real' AND test = 1 AND edition_id = ? AND owner_id = ? ORDER BY serial").all(TEST_EDITION, uid).map(r => _egg(r.uuid));
  const crs = conn().prepare("SELECT uuid FROM creatures WHERE scope = 'real' AND test = 1 AND edition_id = ? AND owner_id = ? ORDER BY serial").all(TEST_EDITION, uid).map(r => _creature(r.uuid));
  return { eggs, creatures: crs, active: eggs.find(e => !e.retiredAt) ?? null, activeCreature: crs.find(x => !x.retiredAt) ?? null };
}

/**
 * Attribue l'œuf EXPÉRIMENTAL (espèce de recette, édition `recette`, aucune source publique) au seul compte du propriétaire.
 * Réel (vrai incubateur du village, vrai charbon de l'inventaire, temps réel) mais marqué test : synthétique (numérotation
 * séparée, aucun quota ni plafond d'édition consommé — Lithor intact), sans effet sur le classement ni bonus, non échangeable.
 * Source désactivée après attribution : un second œuf n'est possible qu'après une remise à zéro ciblée ET une confirmation
 * explicite (« REATTRIBUER »). Double clic : même numéro d'essai → même œuf (clé d'émission idempotente).
 */
function grantOwnerTestEgg({ username, confirm, attempt } = {}, { actor = 'admin' } = {}) {
  const acc = _testAccount();
  if (!acc) throw new CreatureError(409, `Compte de recette introuvable (ID ${TEST_ACCOUNT.id}, pseudo « ${TEST_ACCOUNT.username} ») : rien n'est attribué.`, 'test_account');
  if (String(username ?? '').trim().toLowerCase() !== acc.username.toLowerCase()) {
    throw new CreatureError(400, `Identité : tape le pseudo du compte de recette (« ${acc.username} », ID ${acc.id}).`, 'identity');
  }
  if (!_edition(TEST_EDITION)) throw new CreatureError(500, 'Édition de recette absente.', 'bad_edition');
  return db.runTransaction(() => {
    const t = _testRows(acc.id);
    const n = t.eggs.length + 1;
    // Double clic / renvoi : le même essai (numéro attendu par le panel) rend l'œuf déjà attribué, sans en créer un autre
    if (attempt !== undefined && attempt !== null && Number(attempt) === t.eggs.length - 1 && t.active) return { egg: t.active, user: acc, duplicate: true };
    if (t.active || t.activeCreature) throw new CreatureError(409, 'Un œuf ou une créature de recette est déjà en jeu : remets d\'abord le cycle de recette à zéro.', 'test_active');
    const want = n === 1 ? 'GO' : 'REATTRIBUER';
    if (confirm !== want) throw new CreatureError(400, n === 1 ? 'Attribution : tape « GO ».' : 'Réattribution : tape « REATTRIBUER » (confirmation explicite).', 'confirm_required');
    const egg = mintEgg({ scope: 'real', userId: acc.id, editionId: TEST_EDITION, channel: 'admin', synthetic: true, test: true, mintKey: `test157:${acc.id}:${n}`,
      provenance: { source: 'admin_test_157', test: true, attempt: n, actor } });
    _audit('owner_test_egg', { userId: acc.id, uuid: egg.uuid, serial: egg.serial, attempt: n, params: settings().test }, actor);
    return { egg, user: acc, duplicate: false };
  });
}

/**
 * Remise à zéro CIBLÉE du cycle de recette (« RESET ») : l'œuf / la créature EXPÉRIMENTAUX du compte de recette sont retirés
 * de la vue (horodatage `retired_at`, jamais supprimés), l'incubation en cours est close (l'incubateur est libéré) et le
 * charbon encore en réserve (non brûlé) est rendu à l'inventaire. Rien d'autre n'est touché (Lithor, autres œufs, stocks).
 */
function resetOwnerTest({ confirm } = {}, { actor = 'admin' } = {}) {
  if (confirm !== 'RESET') throw new CreatureError(400, 'Remise à zéro : tape « RESET ».', 'confirm_required');
  const acc = _testAccount();
  if (!acc) throw new CreatureError(409, 'Compte de recette introuvable.', 'test_account');
  return db.runTransaction(() => {
    const t = _testRows(acc.id);
    const uuids = [...new Set([...t.eggs.filter(x => !x.retiredAt).map(x => x.uuid), ...t.creatures.filter(x => !x.retiredAt).map(x => x.eggUuid)])];
    const out = retireTestEggs(uuids, { actor, ref: 'reset157' });
    _opLog('real', acc.id, 'test_reset', `reset157-${Date.now()}`, out.eggs[0] ?? null, out);
    _audit('owner_test_reset', { userId: acc.id, ...out }, actor);
    return { ...out, user: acc };
  });
}

/**
 * Retire de la vue des œufs de RECETTE et leurs créatures (jamais supprimés), DANS une transaction : incubation close, charbon mis par le
 * joueur et non brûlé rendu (jamais plus que ce qu'il a mis), exploration ou combat en cours annulé.
 */
function retireTestEggs(uuids, { actor = 'admin', ref } = {}) {
  const nowMs = Date.now(), out = { eggs: [], creatures: [], refundedFuel: 0 };
  for (const uuid of uuids) {
    const e = _egg(uuid);
    if (!e?.test) continue;
    if (!e.retiredAt) {
      if (_activeInc(uuid)) {
        // Sa part de la chaleur commune part avec lui (entière en charbon rendu, au plus ce qu'il a reçu) ; les autres gardent la leur
        const { ch, inc, st } = _mustInc(uuid, nowMs), share = _shares(ch.eggs, ch.fuelMilli).get(inc.id) ?? 0;
        const back = Math.min(Math.floor(share / 1000), inc.fuelLoaded);
        conn().prepare("UPDATE creature_incubations SET status = 'done', progress_ms = ?, fuel_milli = ?, last_tick_ms = ?, finished_ms = ?, retired_at = datetime('now') WHERE id = ?")
          .run(st.progressMs, share - back * 1000, st.lastTickMs, nowMs, inc.id);
        _saveChamber({ ...ch, eggs: ch.eggs.filter(e => e.inc.id !== inc.id) }, ch.fuelMilli - share);
        if (back > 0) { monuments.adjustStock('real', e.ownerId, inc.params.fuelItem, back, { kind: 'incubator', ref: `${ref}:${uuid}` }); out.refundedFuel += back; }
      }
      conn().prepare("UPDATE creature_eggs SET retired_at = datetime('now'), retired_by = ? WHERE uuid = ? AND test = 1 AND retired_at IS NULL").run(actor, uuid);
      out.eggs.push(uuid);
    }
    const c = e.creatureUuid ? _creature(e.creatureUuid) : null;
    if (c && !c.retiredAt) {
      conn().prepare("UPDATE creatures SET retired_at = datetime('now') WHERE uuid = ? AND test = 1 AND retired_at IS NULL").run(c.uuid);
      // #158 : une exploration en cours de la créature retirée est annulée sans butin (rien n'est supprimé)
      try { out.explorations = (out.explorations ?? 0) + require('./creatureExplore').retireForCreature(c.uuid, actor); } catch (_) { /* module absent */ }
      out.creatures.push(c.uuid);
    }
  }
  return out;
}

/** Fiche d'espèce pour les grottes (#184) : publiée, ou brouillon en recette ; compétences comprises. */
/** #254 — statistiques effectives d'un Digling pour sa fiche : celles du combat. `growth` null = progression coupée. */
function _growth(c, typeId) {
  const S = require('./diglingStats'), sp = { id: c.speciesId, typeId, stats: _species(c.speciesId)?.stats ?? {} }, t = require('./training'), x = { birth: c.stats, level: c.level, sp };
  return { stats: S.effective(x), growth: S.growthView({ ...x, maxLevel: t.settings().curve.maxLevel, grows: c.scope === 'real' && !t.neverGains(c.uuid) }) };
}

function speciesView(id, draft = false) {
  const sp = _species(id);
  return { ..._speciesPublic(sp, draft && !sp.published ? 'sandbox' : 'real'), skills: sp.skills, stats: sp.stats };
}

/** État de la recette pour le panel : compte vérifié, œuf/créature en jeu, incubation à l'instant, historique des essais. */
function ownerTestView({ nowMs = Date.now() } = {}) {
  const acc = _testAccount();
  const st = settings();
  if (!acc) return { account: null, expected: TEST_ACCOUNT, params: st.test };
  const t = _testRows(acc.id);
  const inc = t.active && _activeInc(t.active.uuid) ? _mustInc(t.active.uuid, nowMs).view : null;
  const hasIncubator = _incubators('real', acc.id).length > 0;
  const log = conn().prepare(`SELECT kind, egg_uuid, payload, created_at FROM creature_ops WHERE scope = 'real' AND user_id = ? AND (kind = 'test_reset' OR egg_uuid IN
      (SELECT uuid FROM creature_eggs WHERE test = 1 AND edition_id = ? AND owner_id = ?)) ORDER BY id DESC LIMIT 30`).all(acc.id, TEST_EDITION, acc.id)
    .map(r => ({ kind: r.kind, eggUuid: r.egg_uuid, at: r.created_at, payload: _json(r.payload, null) }));
  return { account: acc, params: st.test, hasIncubator, attempts: t.eggs.length, nextConfirm: t.eggs.length ? 'REATTRIBUER' : 'GO',
    active: t.active ? { uuid: t.active.uuid, serial: t.active.serial, status: t.active.status, foundAt: t.active.foundAt } : null,
    incubation: inc, creature: t.activeCreature ? { uuid: t.activeCreature.uuid, sex: t.activeCreature.sex, variant: t.activeCreature.variant, hatchedAt: t.activeCreature.hatchedAt } : null,
    retired: { eggs: t.eggs.filter(e => e.retiredAt).length, creatures: t.creatures.filter(x => x.retiredAt).length }, log };
}

function stats() {
  const c = conn();
  const q = (sql, ...a) => c.prepare(sql).get(...a).n;
  return {
    realEggs: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0"),
    realIncubating: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND status = 'incubating'"),
    realCreatures: q("SELECT COUNT(*) n FROM creatures WHERE scope = 'real' AND synthetic = 0"),
    sandboxEggs: q("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'sandbox'"),
    sandboxCreatures: q("SELECT COUNT(*) n FROM creatures WHERE scope = 'sandbox'"),
    sexes: c.prepare("SELECT species_id, sex, COUNT(*) n FROM creatures WHERE scope = 'real' AND synthetic = 0 GROUP BY species_id, sex").all(),
  };
}

/** #215 — Diglings réels par Résonance (`legacy` : éclos avant #215) et chances en pourcentages. */
function _resonanceStats() {
  const n = Object.fromEntries(conn().prepare("SELECT COALESCE(resonance, 'legacy') k, COUNT(*) n FROM creatures WHERE scope = 'real' AND synthetic = 0 AND test = 0 GROUP BY 1").all().map(r => [r.k, r.n]));
  return { levels: resonance.LEVELS, counts: n, pct: resonance.oddsToPct(settings().resonance.odds) };
}

function adminView() {
  const name = id => db.getUserById(id)?.username ?? `#${id}`;
  const recent = conn().prepare('SELECT id, scope, user_id, kind, egg_uuid, payload, created_at FROM creature_ops ORDER BY id DESC LIMIT 40').all()
    .map(r => ({ id: r.id, scope: r.scope, username: name(r.user_id), kind: r.kind, eggUuid: r.egg_uuid, payload: _json(r.payload, null), at: r.created_at }));
  const audit = conn().prepare('SELECT * FROM creature_audit ORDER BY id DESC LIMIT 30').all()
    .map(r => ({ id: r.id, createdAt: r.created_at, action: r.action, actor: r.actor, details: _json(r.details, null) }));
  const pv = previews.settings(KEY);
  // Visuels (#135, décision 16:27) : générés UNIQUEMENT dans l'atelier d'icônes, une image par clic du propriétaire
  let studio = null;
  const visuals = {};
  try {
    const ic = require('./iconStudio');
    const st = ic.status();
    studio = { configured: !!st.configured, perImageUsd: st.perImageUsd ?? null, capEnabled: !!st.capEnabled, capUsd: st.capUsd ?? null, remainingUsd: st.remainingUsd ?? null };
    for (const sp of species()) {
      for (const [which, key] of [['creature', `creature:${sp.id}`], ['egg', `creature:${sp.id}/oeuf`]]) {
        const c = conn().prepare('SELECT COALESCE(SUM(cost_usd), 0) s, COUNT(*) n FROM icon_studio_calls WHERE target = ?').get(key);
        const a = conn().prepare('SELECT COUNT(*) n FROM icon_studio_assets WHERE target = ?').get(key).n;
        const v = conn().prepare("SELECT created_at FROM icon_studio_events WHERE target = ? AND action = 'validated' ORDER BY id DESC LIMIT 1").get(key);
        (visuals[sp.id] ??= {})[which] = { key, proposals: a, calls: c.n, spentUsd: +Number(c.s).toFixed(4), validatedAt: v?.created_at ?? null };
      }
    }
  } catch (_) { /* atelier absent (tests isolés) */ }
  let referralEggs = null;
  try { referralEggs = require('./referralEgg').adminSummary(); } catch (_) { referralEggs = null; }
  let exploration = null;
  try { exploration = require('./creatureExplore').adminView(); } catch (_) { exploration = null; }
  const starterStats = conn().prepare(`SELECT COUNT(*) players, COALESCE(SUM(blocks), 0) blocks FROM creature_starter_cursors WHERE epoch = ?`).get(settings().starter.epoch);
  starterStats.eggs = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND channel = 'starter'").get().n;
  starterStats.publicCounter = conn().prepare('SELECT last FROM creature_public_counter WHERE id = 1').get()?.last ?? 0;
  const progressStats = PROGRESS_IDS.map(_edition).filter(Boolean).map(e => ({ id: e.id, depth: e.minDepth, status: e.status, species: _species(e.speciesId)?.names?.fr ?? e.speciesId,
    hours: speciesIncubation(e.speciesId).durationHours, eggs: e.channels.progress.issued,
    hatched: conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND edition_id = ? AND status = 'hatched'").get(e.id).n }));
  const hs = settings().hidden, hiddenStats = { editions: HIDDEN_IDS.map(_edition).filter(Boolean).map(e => ({ id: e.id, depth: e.minDepth, status: e.status, speciesId: e.speciesId, eggs: e.channels.hidden.issued })),
    ...conn().prepare('SELECT COUNT(*) players, COALESCE(SUM(blocks), 0) blocks FROM creature_hidden_cursors WHERE epoch = ?').get(hs.epoch) };
  return { feature: pv.mode, progressStats, hiddenStats, coverage: coverage(), privateIds: pv.privateIds, pilotIds: pv.pilotIds, settings: settings(), editions: editions(), species: species(),
    types: types(), incubatorKinds: _incubatorKinds(), starterStats, resonanceStats: _resonanceStats(), bestiaryModes: BESTIARY_MODES,
    ownerTest: ownerTestView(), referralEggs, exploration, holiday: holidayStats(), firstDay: require('./firstDayEgg').stats(),
    channels: CHANNELS, rarities: RARITIES, audiences: AUDIENCES, dropMaterials: dropMaterials(), stats: stats(), recent, audit, studio, visuals,
    dropPool: dropPool(), dropPoolOpen: _poolOpen().map(e => ({ id: e.id, typeId: e.typeId, issued: e.channels.mining.issued, quota: e.channels.mining.quota })), diets: DIETS,
    materials: [...monuments.materials().values()].map(m => ({ id: m.id, name: m.names?.fr ?? m.id })) };
}

module.exports = {
  animDemo,
  woodSource,
  eggHintForBlock,
  eligibleMaterialBlocks, miningTalentBonus, talentResources, applyFoundingOpening, FOUNDING_153, LEGENDARY_153, applyLegendary153, dropMaterials,
  KEY, CHANNELS, DEFAULT_SETTINGS, DEFAULT_SPECIES, DEFAULT_EDITIONS, OWNER_DECISIONS, CreatureError,
  init, applyOwnerDecisions, settings, updateSettings, species, nameReview, saveSpecies, setSpeciesImage, publishSpecies, editions, saveEdition, access, realAccess,
  viewAccess, dropAudience, eligibleBlocks, markSeen, AUDIENCES,
  mintEgg, claimVipEgg, processSave, advance, incubate, fuel, care, catalyst, hatch, playerView, grantTestEgg, stats, adminView,
  INCUBATOR_157, TEST_ACCOUNT, TEST_EDITION, applyIncubator157, grantOwnerTestEgg, resetOwnerTest, ownerTestView,
  // #163
  STARTER_163, DEFAULT_TYPES, applyStarter163, processStarter, starterChance, starterWindowChance, starterProgress, types, saveType, incubatorAccepts,
  bestiary, hasHatched, silhouette, silhouetteUrl, publicId,
  // #157 — ouverture publique (24/12)
  speciesIncubation,
  // #168 — incubateur événementiel + 2 h (recette du 25/12)
  EVENT_INC_168, applyEventIncubator168, eggClass, incubatorTypeFor,
  // #168 — cadeau de Noël 2026
  applyFirstDay286, applySpirit292, HOLIDAY_168, GIVRELUTIN_TALENTS, applyHoliday168, NIVIKO_168, applyNiviko168, processHoliday, reconcileHoliday, holidayInWindow, holidayView, holidayStats,
  _resetHolidayCache: () => _holidayDone.clear(),
  // #177 — collection fossile multi-types (pool à jet unique)
  FOSSIL_177, applyFossil177, publishCaves184, dropPool, DIETS,
  // #170 — régimes par espèce
  speciesDiet, applyDiets170,
  // #184 — grottes sauvages
  creature: _creature, speciesView, retireTestEggs,
  // #191 — jauge de la carte du village et avis « prêt à éclore »
  mapIncubations, readyNotices, incubationStates, markReadyRead,
  advanceTogether, applyDurations216, MAX_HOURS, incubatorSlots,   // #216
  // #206 — œufs de progression
  applyProgress206, processProgress, progressGoal, progressView, depthRecord, originOf,
  // #225 — œufs cachés et couverture du bestiaire
  applyHidden225, processHidden, hiddenView, coverage,
  ordinaryOpen, ordinaryProgress, ordinaryProof, foundView, antibotHold: _antibotHold,   // #232 : même preuve de blocs pour les sceaux
  // #178 — galerie du propriétaire (lecture seule)
  publicSources: _publicSources,
};
