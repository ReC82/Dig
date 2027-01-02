'use strict';
/**
 * village.js — « Mon village » : terrain personnel permanent, parcelles, placement et construction (#136, MVP).
 *
 * GO du propriétaire du 17/12/2026 (corps du ticket + commentaires du même jour) :
 *   - aucun terrain gratuit : écran d'acquisition (recette, stock, manquants, progression) puis ACHAT explicite
 *     du terrain ; ensuite la MAISON principale est obligatoire (coût distinct, sur la première parcelle) avant
 *     les extensions et les autres bâtiments. Progression : none → house_required → developing ;
 *   - toutes les recettes (terrain, extensions, bâtiments) acceptent librement matériaux (#132) + pièces + gemmes +
 *     fragments, quantités réglables dans le panel ; manquants affichés ; confirmation ; transaction atomique et
 *     idempotente (clé de requête), contrôle de la main de jeu (#35), journal en ajout seul ;
 *   - placement contrôlé par le serveur (géométrie partagée public/js/villageGrid.js), collisions et limites,
 *     déplacement gratuit avec contrôle de révision (une vue périmée ne déplace rien) ;
 *   - village permanent entre saisons : rien ici n'est lié à une saison ; les pièces dépensées sont celles de la
 *     saison en cours, les matériaux viennent de l'inventaire permanent ;
 *   - catalogue évolutif (maison, entrepôt, atelier, forge, incubateur, ferme, refuge, expéditions, décorations) :
 *     MVP = maison + quelques bâtiments de test SANS effet de jeu ; incubateur (#135) et forge « bientôt » ;
 *     agriculture (commentaire du 17/12 12:35) anticipée par le type `farm` et les colonnes `meta`/`state`/`level` ;
 *   - drapeau indépendant `village` (#131) : OFF = 404 ; privé/pilote = bac à sable (stock de TEST, aucune monnaie
 *     débitée, jamais converti en réel) ; public = réel. Décision du propriétaire du 17/12 11:41 : activé pour tous
 *     les inscrits après tests (appliquée une fois, seulement si le drapeau n'a jamais été touché dans le panel).
 * Aucune image générée, aucune dépense : pictogrammes et formes dessinées côté client.
 */

const crypto    = require('crypto');
const db        = require('./db');
const viewCache = require('./viewCache');
const previews  = require('./previews');
const monuments = require('./monuments');
const Wallet    = require('./wallet');
const Grid      = require('../public/js/villageGrid');
const FR        = require('./forgeRecipes');
const Parcels   = require('./villageParcels');
const MParts    = require('./monumentParts');

const conn = () => db.getDb();
const KEY = 'village';
const INV_KEY = monuments.INV_KEY;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ID_RE = /^[a-z][a-z0-9_]{1,31}$/;
const KINDS = ['house', 'storage', 'workshop', 'forge', 'incubator', 'farm', 'shelter', 'expedition', 'alchemy', 'well', 'crafting', 'sanctuary', 'leather', 'training', 'foundry', 'cistern', 'compost', 'arcane', 'pharmacy', 'sawmill', 'mechanics', 'altar', 'decoration', 'other'];
const STATUSES = ['active', 'soon', 'hidden'];
const LANGS = ['fr', 'en', 'nl', 'es'];
const MAX_COINS = 1_000_000_000, MAX_SMALL = 1_000_000, MAX_MAT_QTY = 10_000_000, MAX_MATS = 12, MAX_FOOT = 8;
const LEVEL_MODES = ['off', 'pilot', 'on'];
const MAX_LEVEL = 30, MAX_RANKS = 224, MAX_WORK_SEC = 90 * 86400, MAX_PILOTS = 20;
/**
 * Effets de niveau autorisés par type de bâtiment (#136, maison évolutive — GO du propriétaire du 18/12/2026).
 * Infrastructure commune (niveaux, travaux, recettes, durées) ; chaque type déclare ici SES effets, rien d'autre.
 * Un type sans entrée peut avoir des niveaux sans effet de jeu. La Forge (+N dégâts) n'est PAS branchée : barème
 * et règles à arbitrer par le propriétaire avant toute activation.
 */
const LEVEL_EFFECTS = {
  // Arbitrage du propriétaire du 19/12 (issuecomment-7867605868) : la maison fixe la COURONNE maximale des extensions
  // (distance de Manhattan à la parcelle d'origine) — niv. 1 = 4 voisines cardinales, niv. 2 = couronne 2. Remplace le
  // plafond 0/2/4/6/8 « extensions maximum ».
  house: { maxRing: { min: 1, max: 14, label: 'couronne maximale' } },
  // Branches de la Forge (#136, GO du 19/12 issuecomment-7867645104) : dégâts AJOUTÉS (cumul au niveau) à un coup manuel
  // sur le matériau de la branche. Additif, jamais multiplié, sans effet sur un coup émoussé (#71/#145).
  forge_track: { damage: { min: 1, max: 20, label: 'dégâts par coup (cumul)' } },
  // Paliers du bâtiment Forge (#180, 25/12) : niveau du BÂTIMENT → raretés de branches ouvertes (1 = commun … 5 =
  // légendaire). Distinct du niveau de chaque branche (0…5, +1 dégât chacun). Interrupteur propre : `forgeTiersMode`.
  forge: { tier: { min: 1, max: 5, label: 'raretés de branches ouvertes (1 commun … 5 légendaire)' } },
  // Sanctuaire de lithomancie (#183) : niveau du bâtiment → raretés de pierres d'affinité ouvertes (server/lithomancy.js).
  sanctuary: { tier: { min: 1, max: 5, label: 'raretés de pierres ouvertes (1 commun … 5 légendaire)' } },
  // Atelier d'artisanat (#182) : niveau du bâtiment → clés ouvertes, dans l'ordre des coffres de la mine (server/chestKeys.js).
  crafting: { tier: { min: 1, max: 3, label: 'clés ouvertes (1 vieille caisse, 2 + coffre en bois, 3 + coffre en fer)' } },
  // Maroquinerie (#256) : niveau du bâtiment → sacoches ouvertes (server/leather.js).
  leather: { tier: { min: 1, max: 3, label: 'sacoches ouvertes (1 simples, 2 + spécialisées, 3 + grandes)' } },
  // Fonderie (#203) : taille du stock de lingots prêts et minutes gagnées par lingot (server/smelting.js, au plus 20 % de la durée de base).
  foundry: { slots: { min: 1, max: 30, label: 'lignes de fonte en parallèle' }, stock: { min: 1, max: 300, label: 'lingots gardés en stock (toutes lignes)' }, savedMin: { min: 0, max: 60, label: 'minutes gagnées par lingot' } },
  // Incubateur (#216) : niveau du bâtiment → œufs couvés en même temps (server/creatures.js). Sans table (événementiel) : un seul.
  incubator: { slots: { min: 1, max: 12, label: 'emplacements d\'œufs' } },
  // Ferme (#227) : points ajoutés à la chance de retrouver la graine à la récolte (server/farm.js), dans la limite du plafond de chaque plante.
  farm: { seedBonus: { min: 0, max: 35, label: 'points de chance de graine à la récolte' } },
  // Puits (#236) : seaux remontés par cycle manuel (server/well.js), figés à la descente. Borné à 5 (GO du propriétaire).
  well: { buckets: { min: 1, max: 5, label: 'seaux par collecte' } },
  // #297 : Diglings entraînés en même temps (server/training.js) et fabrications en même temps (server/sawmill.js).
  training: { slots: { min: 1, max: 30, label: 'Diglings entraînés en même temps' } },
  sawmill: { slots: { min: 1, max: 30, label: 'fabrications en même temps' } },
};

/**
 * Branches de la Forge (#136, GO du propriétaire du 19/12) : une amélioration PERMANENTE de pioche par matériau. Pierre
 * et Charbon d'abord (proposés par le propriétaire). Chaque branche a sa table de niveaux (type `<forge>.<branche>`
 * dans village_levels, éditable dans le panel) ; niveau 0 = aucun bonus ; niveau N = recette payée pour passer de
 * N−1 à N, travaux persistants hors ligne, bonus seulement à la fin des travaux.
 */
const FORGE_TRACKS = [
  { id: 'pierre', material: 'pierre', icon: '🪨' },
  { id: 'charbon', material: 'charbon', icon: '⚫' },
];
const FORGE_SLOTS = 1;   // un seul travail de forge à la fois (indépendant des chantiers de bâtiments)
const TRACK_ICONS = { pierre: '🪨', charbon: '⚫' };

/**
 * Branches de la Forge (#180) : les deux historiques (toujours ouvertes dès le niveau 1) + une branche par matériau
 * PUBLIÉ et actif du catalogue (roches, minerais, gemmes), palier = rareté du catalogue. Sans catalogue lisible :
 * branches historiques seulement (comportement #136 inchangé).
 */
function forgeTracks() {
  let types = [];
  try { types = require('./blockCatalog').getPublished()?.types || []; } catch (_) { types = []; }
  return FR.tracksFromCatalog(types).map(t => ({ ...t, icon: TRACK_ICONS[t.id] || null }));
}

/**
 * Bâtiments RETIRÉS du jeu (#218, demande du propriétaire du 28/12/2026) : jamais proposés ni constructibles, quel que soit le statut au panel.
 * La ligne du catalogue reste (nom et coût des journaux). `champ` = ancienne décoration « Parcelle cultivable », remplacée par les cultures (#171).
 */
const RETIRED = new Set(['champ']);

class VillageError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

/**
 * Barème PROVISOIRE (hypothèses de conception du propriétaire, à arbitrer avec l'audit #129) : pièces + matériaux
 * courants pour l'accès initial, aucune gemme ni aucun fragment au départ. Tout est modifiable dans le panel.
 */
const DEFAULT_SETTINGS = {
  parcelSize: 4, gridParcels: 7, maxParcels: 9, parcelGrowth: 1.5, longPressMs: 1000,
  landRecipe:   { coins: 5000, gems: 0, fragments: 0, materials: { pierre: 40, gres: 25, charbon: 10 } },
  parcelRecipe: { coins: 8000, gems: 0, fragments: 0, materials: { pierre: 40, gres: 20, granite: 15 } },
};

/** #271 : premier terrain et maison de niveau 1 atteignables en une première courte session (mesures : tools/balance/village-start-271-sim.js). */
const START_271 = {
  land:  { coins: 1200, gems: 0, fragments: 0, materials: { pierre: 10, gres: 6, charbon: 2 } },
  house: { coins: 2000, gems: 0, fragments: 0, materials: { pierre: 15, gres: 8, granite: 4 } },
};

const N = (fr, en, nl, es) => ({ fr, en, nl, es });
/** Description de la Forge (#136, 20/12) : remplace le texte d'attente « Bientôt. » (une fois, si inchangé dans le panel). */
const FORGE_DESC = N('Le feu de ta forge renforce ta pioche, matériau par matériau. Améliorations permanentes, travaux même hors ligne.',
  'Your forge fire strengthens your pickaxe, one material at a time. Permanent upgrades, works continue offline.',
  'Het vuur van je smidse versterkt je houweel, materiaal per materiaal. Blijvende verbeteringen, werken gaan offline door.',
  'El fuego de tu forja refuerza tu pico, material a material. Mejoras permanentes, las obras siguen sin conexión.');
/** #211 : bâtiment sans fonction de jeu, dit simplement (plus de « bâtiment de test »). */
const NO_USE_YET = ['Fonction à venir : aucun effet de jeu pour l\'instant.', 'Feature to come: no gameplay effect yet.',
  'Functie volgt later: nog geen effect in het spel.', 'Función por venir: aún sin efecto en el juego.'];
/** Catalogue initial (inséré une fois, jamais réécrit ensuite : le panel fait foi). */
const LEATHER_DESC = { fr: 'Fabrique des sacoches pour tes Diglings : bois, plantes, insectes, cuir, pierre…', en: 'Craft satchels for your Diglings: wood, plants, insects, leather, stone…',
  nl: 'Maak tassen voor je Diglings: hout, planten, insecten, leer, steen…', es: 'Fabrica zurrones para tus Diglings: madera, plantas, insectos, cuero, piedra…' };
const DEFAULT_CATALOG = [
  { id: 'maison', kind: 'house', w: 4, h: 4, maxCount: 1, status: 'active', sort: 10, icon: '🏠', color: '#c0703a',
    names: N('Maison principale', 'Main house', 'Hoofdhuis', 'Casa principal'),
    descriptions: N('Le cœur de ton village. Obligatoire avant tout le reste.', 'The heart of your village. Required before anything else.',
      'Het hart van je dorp. Verplicht vóór al de rest.', 'El corazón de tu aldea. Obligatoria antes que todo lo demás.'),
    recipe: { coins: 8000, gems: 0, fragments: 0, materials: { pierre: 60, granite: 30, minerai_fer: 15 } } },
  { id: 'entrepot', kind: 'storage', w: 3, h: 3, maxCount: 2, status: 'active', sort: 20, icon: '📦', color: '#8a6a3c',
    names: N('Entrepôt', 'Storehouse', 'Opslagplaats', 'Almacén'),
    descriptions: N(...NO_USE_YET),
    recipe: { coins: 4000, gems: 0, fragments: 0, materials: { pierre: 30, gres: 20, minerai_fer: 5 } } },
  { id: 'atelier', kind: 'workshop', w: 3, h: 3, maxCount: 1, status: 'active', sort: 30, icon: '🔨', color: '#6d7a8c',
    names: N('Atelier', 'Workshop', 'Werkplaats', 'Taller'),
    descriptions: N(...NO_USE_YET),
    recipe: { coins: 5000, gems: 0, fragments: 0, materials: { granite: 25, charbon: 10, minerai_fer: 5 } } },
  { id: 'champ', kind: 'farm', w: 2, h: 2, maxCount: 4, status: 'hidden',   // #218 : retiré du jeu (RETIRED)
    sort: 40, icon: '🌱', color: '#6b8e23',
    names: N('Parcelle cultivable', 'Farm plot', 'Akker', 'Parcela de cultivo'),
    descriptions: N('Les cultures arriveront plus tard : pour l\'instant, elle décore ton village.', 'Crops will come later: for now it decorates your village.',
      'Gewassen komen later: voorlopig siert ze je dorp.', 'Los cultivos llegarán más tarde: por ahora decora tu aldea.'),
    recipe: { coins: 1500, gems: 0, fragments: 0, materials: { terre_meuble: 10, argile: 5 } }, meta: { future: 'crops' } },
  { id: 'fontaine', kind: 'decoration', w: 2, h: 2, maxCount: 3, status: 'active', sort: 50, icon: '⛲', color: '#5b8fb9',
    names: N('Fontaine', 'Fountain', 'Fontein', 'Fuente'),
    descriptions: N('Décoration, sans effet de jeu.', 'Decoration, no gameplay effect.', 'Decoratie, zonder spelfunctie.', 'Decoración, sin efecto en el juego.'),
    recipe: { coins: 2000, gems: 0, fragments: 0, materials: { pierre: 20, quartz: 2 } } },
  { id: 'forge', kind: 'forge', w: 3, h: 3, maxCount: 1, status: 'soon', sort: 60, icon: '⚒️', color: '#8b3a3a',
    names: N('Forge', 'Forge', 'Smederij', 'Forja'),
    descriptions: FORGE_DESC,
    recipe: { coins: 10000, gems: 0, fragments: 0, materials: { granite: 40, minerai_fer: 30, charbon: 30 } } },
  { id: 'incubateur', kind: 'incubator', w: 3, h: 3, maxCount: 1, status: 'soon', sort: 70, icon: '🥚', color: '#9b7bb8',
    names: N('Incubateur', 'Incubator', 'Broedmachine', 'Incubadora'),
    descriptions: N('Bientôt.', 'Coming soon.', 'Binnenkort.', 'Próximamente.'),
    recipe: { coins: 12000, gems: 0, fragments: 2, materials: { quartz: 10, obsidienne: 10 } } },
  // #168 (recette du propriétaire du 25/12/2026) : incubateur ÉVÉNEMENTIEL permanent, réutilisable pour tous les futurs
  // cadeaux d'événement. `meta.eggClass = 'event'` : il n'accepte QUE les œufs des éditions de catégorie « event »
  // (server/creatures.js), et l'incubateur ordinaire ne les accepte plus. Emprise compacte 2×2, une place, construction
  // immédiate dès la maison ; barème modeste (pièces + matériaux de surface, ni gemme ni fragment), réglable au panel.
  { id: 'incubateur_evenement', kind: 'incubator', w: 2, h: 2, maxCount: 1, status: 'active', sort: 75, icon: '❄️', color: '#5b9bd5',
    names: N('Incubateur événementiel', 'Event incubator', 'Evenementbroedmachine', 'Incubadora de eventos'),
    descriptions: N('Réservé aux œufs offerts lors des événements (comme l\'œuf de Noël) : garde-le au chaud avec du charbon.',
      'Reserved for eggs given during events (like the Christmas egg): keep it warm with coal.',
      'Alleen voor eieren die je tijdens evenementen krijgt (zoals het kerstei): houd het warm met steenkool.',
      'Reservada a los huevos regalados en los eventos (como el huevo de Navidad): mantenlo caliente con carbón.'),
    recipe: { coins: 3000, gems: 0, fragments: 0, materials: { pierre: 20, charbon: 10 } }, meta: { eggClass: 'event' } },
  // #169 (GO du propriétaire du 25/12/2026) : atelier d'alchimie (catalyseurs d'éclosion, server/alchemy.js). Emprise compacte
  // 2×2, dès la maison ; pièces + matériaux de surface seulement (ni gemme, ni fragment, ni ressource d'événement).
  { id: 'alchimie', kind: 'alchemy', w: 2, h: 2, maxCount: 1, status: 'active', sort: 78, icon: '⚗️', color: '#3f9c86',
    names: N('Atelier d\'alchimie', 'Alchemy workshop', 'Alchemistenwerkplaats', 'Taller de alquimia'),
    descriptions: N('Fabrique des catalyseurs qui réduisent le temps d\'incubation de tes œufs.', 'Craft catalysts that shorten your eggs\' incubation time.',
      'Maak katalysatoren die de broedtijd van je eieren verkorten.', 'Fabrica catalizadores que acortan la incubación de tus huevos.'),
    recipe: { coins: 6000, gems: 0, fragments: 0, materials: { pierre: 30, granite: 15, charbon: 10 } } },
  // #172 (demande du propriétaire du 25/12/2026) : puits manuel (server/well.js), type de RECETTE — invisible hors des comptes listés.
  { id: 'puits', kind: 'well', w: 2, h: 2, maxCount: 1, status: 'active', sort: 45, icon: '🪣', color: '#4f7f96',
    names: N('Puits', 'Well', 'Waterput', 'Pozo'),
    descriptions: N('Descends le seau, attends, puis remonte l\'eau pour arroser tes cultures.', 'Lower the bucket, wait, then pull up water for your crops.',
      'Laat de emmer zakken, wacht en haal water op voor je gewassen.', 'Baja el cubo, espera y sube agua para regar tus cultivos.'),
    recipe: { coins: 5000, gems: 0, fragments: 0, materials: { pierre: 40, argile: 15 } } },
  // #182 (demande du propriétaire du 25/12/2026) : clés des coffres de la mine (server/chestKeys.js) — invisible hors des comptes en recette.
  { id: 'artisanat', kind: 'crafting', w: 2, h: 2, maxCount: 1, status: 'active', sort: 79, icon: '🗝️', color: '#b7832f',
    names: N('Atelier d\'artisanat', 'Craft workshop', 'Ambachtswerkplaats', 'Taller de artesanía'),
    descriptions: N('Fabrique des clés qui ouvrent d\'un coup les coffres de la mine.', 'Craft keys that open the mine\'s chests in one go.',
      'Maak sleutels die de kisten in de mijn in één keer openen.', 'Fabrica llaves que abren de golpe los cofres de la mina.'),
    recipe: { coins: 8000, gems: 0, fragments: 0, materials: { pierre: 30, granite: 20, minerai_fer: 10 } } },
  // #213 (GO du propriétaire du 27/12/2026) : sacoches des Diglings (server/leather.js). Ni planche ni lingot : aucun autre atelier exigé.
  { id: 'maroquinerie', kind: 'leather', w: 2, h: 2, maxCount: 1, status: 'active', sort: 81, icon: '👜', color: '#a5602f',
    names: N('Maroquinerie', 'Leather workshop', 'Leerbewerkerij', 'Marroquinería'),
    descriptions: LEATHER_DESC,
    recipe: { coins: 4000, gems: 0, fragments: 0, materials: { pierre: 20, bois: 6 } } },
  // #214 (GO du propriétaire du 27/12/2026) : niveaux des Diglings (server/training.js). Chantier de quelques minutes réglé dans ce module.
  { id: 'camp_entrainement', kind: 'training', w: 2, h: 2, maxCount: 1, status: 'active', sort: 82, icon: '🎯', color: '#3f8f7a',
    names: N('Camp d\'entraînement', 'Training camp', 'Trainingskamp', 'Campo de entrenamiento'),
    descriptions: N('Entraîne tes Diglings : ils montent de niveau et rapportent plus de bois.', 'Train your Diglings: they level up and bring back more wood.',
      'Train je Diglings: ze stijgen in niveau en brengen meer hout mee.', 'Entrena a tus Diglings: suben de nivel y traen más madera.'),
    recipe: { coins: 5000, gems: 0, fragments: 0, materials: { pierre: 25, bois: 8 } } },
  // #203 (GO du propriétaire du 28/12/2026) : fonte séparée de la Forge (server/foundryBuilding.js). Offerte une fois à qui a une Forge ; aucun lingot
  // demandé, sinon il faudrait déjà une fonte pour en construire une.
  { id: 'fonderie', kind: 'foundry', w: 2, h: 2, maxCount: 1, status: 'active', sort: 61, icon: '🔥', color: '#b5572f',
    names: N('Fonderie', 'Foundry', 'Gieterij', 'Taller de fundición'),
    descriptions: N('Transforme tes minerais en lingots, un par un, même hors ligne.', 'Turns your ore into ingots, one by one, even offline.',
      'Maakt staven van je erts, één voor één, ook offline.', 'Convierte tus minerales en lingotes, uno a uno, incluso sin conexión.'),
    recipe: { coins: 3000, gems: 0, fragments: 0, materials: { pierre: 20, charbon: 10 } } },
  // #227 (GO du propriétaire du 28/12/2026) : graines retrouvées plus souvent (server/farm.js). Ni graine, ni récolte, ni bois demandés : on peut la
  // construire sans avoir encore rien planté.
  { id: 'ferme', kind: 'farm', w: 2, h: 2, maxCount: 1, status: 'active', sort: 46, icon: '🌾', color: '#b8862f',
    names: N('Ferme', 'Farm', 'Boerderij', 'Granja'),
    descriptions: N('Tes récoltes rendent plus souvent leur graine.', 'Your harvests give their seed back more often.',
      'Je oogst geeft vaker het zaad terug.', 'Tus cosechas devuelven la semilla más a menudo.'),
    recipe: { coins: 4000, gems: 0, fragments: 0, materials: { pierre: 25, argile: 10 } } },
  // #238 (GO du propriétaire du 29/12/2026) : citerne, bâtiment seul. Aucun effet : ni stock d'eau, ni production, ni lien avec le puits. Gratuite tant
  // qu'elle ne sert à rien (coût réglable au panel). Identifiant et type propres : un futur stockage (#237, suspendu) s'appliquera aux citernes déjà posées.
  { id: 'citerne', kind: 'cistern', w: 2, h: 2, maxCount: 1, status: 'active', sort: 47, icon: '🛢️', color: '#8a5a34',
    names: N('Citerne', 'Cistern', 'Waterton', 'Cisterna'),
    descriptions: N('Fonction de stockage à venir : aucun effet sur ton eau pour l\'instant.', 'Storage feature to come: no effect on your water yet.',
      'Opslagfunctie volgt later: nog geen effect op je water.', 'Función de almacenamiento por venir: aún sin efecto en tu agua.'),
    recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  // #239 (GO du propriétaire du 29/12/2026) : composteur (server/compost.js), 2×1. Bois d'expédition et matériaux de surface : ni Ferme, ni culture, ni graine.
  { id: 'composteur', kind: 'compost', w: 2, h: 1, maxCount: 1, status: 'active', sort: 48, icon: '🌱', color: '#7a5230',
    names: N('Composteur', 'Compost bin', 'Compostbak', 'Compostera'),
    descriptions: N('Change herbes, baies et paille en engrais : une culture pousse plus vite.', 'Turns herbs, berries and straw into fertiliser: one crop grows faster.',
      'Maakt meststof van kruiden, bessen en stro: één gewas groeit sneller.', 'Convierte hierbas, bayas y paja en abono: un cultivo crece más rápido.'),
    recipe: { coins: 2000, gems: 0, fragments: 0, materials: { bois: 6, pierre: 10, terre_meuble: 5 } } },
  // #263 (GO du propriétaire du 29/12/2026) : magie du mineur (server/magic.js). Invisible tant que le compte n'a pas trouvé le fragment de grimoire.
  { id: 'atelier_arcanes', kind: 'arcane', w: 2, h: 2, maxCount: 1, status: 'active', sort: 49, icon: '✨', color: '#5b4a9a',
    names: N('Atelier des arcanes', 'Arcane workshop', 'Arcanewerkplaats', 'Taller arcano'),
    descriptions: N('Apprends la magie du mineur et fabrique ton mana.', 'Learn miner\'s magic and make your mana.',
      'Leer mijnwerkersmagie en maak je mana.', 'Aprende la magia del minero y fabrica tu maná.'),
    recipe: { coins: 5000, gems: 0, fragments: 0, materials: { pierre: 20, charbon: 10 } } },
  // #279 (GO du propriétaire du 30/12/2026) : remèdes des Diglings malades (server/pharmacy.js). Bois d'expédition et pierre : ouvert à tous dès le premier Digling.
  { id: 'pharmacie', kind: 'pharmacy', w: 2, h: 2, maxCount: 1, status: 'active', sort: 83, icon: '🌿', color: '#3f9c7c',
    names: N('Pharmacie', 'Pharmacy', 'Apotheek', 'Farmacia'),
    descriptions: N('Prépare des remèdes pour soigner plus vite un Digling malade.', 'Prepares remedies to heal a sick Digling faster.',
      'Maakt remedies om een zieke Digling sneller te genezen.', 'Prepara remedios para curar antes a un Digling enfermo.'),
    recipe: { coins: 2500, gems: 0, fragments: 0, materials: { bois: 6, pierre: 15 } } },
  // #281 (GO du propriétaire du 31/12/2026) : planches et carriole de récolte (server/sawmill.js), 2×1. Bois d'expédition et pierre : ni planche, ni lingot, ni niveau de maison.
  { id: 'scierie', kind: 'sawmill', w: 2, h: 1, maxCount: 1, status: 'active', sort: 78, icon: '🪚', color: '#b9803f',
    names: N('Scierie', 'Sawmill', 'Zagerij', 'Aserradero'),
    descriptions: N('Débite des planches et fabrique une carriole pour les récoltes longues.', 'Cuts planks and builds a cart for long gathering trips.',
      'Zaagt planken en bouwt een kar voor lange verzameltochten.', 'Corta tablones y construye una carreta para recolecciones largas.'),
    recipe: { coins: 2000, gems: 0, fragments: 0, materials: { bois: 4, pierre: 15 } } },
  // #287 (GO du propriétaire du 31/12/2026) : engrenages, ressorts et axes (server/mechanics.js), 2×1. Ni lingot, ni planche, ni pièce mécanique : constructible avant d'avoir fondu quoi que ce soit.
  { id: 'mecanique', kind: 'mechanics', w: 2, h: 1, maxCount: 1, status: 'active', sort: 79, icon: '⚙️', color: '#4f7391',
    names: N('Atelier de mécanique', 'Mechanics workshop', 'Mechaniekwerkplaats', 'Taller de mecánica'),
    descriptions: N('Fabrique des engrenages, des ressorts et des axes avec tes lingots.', 'Makes gears, springs and axles from your ingots.',
      'Maakt tandwielen, veren en assen van je staven.', 'Fabrica engranajes, muelles y ejes con tus lingotes.'),
    recipe: { coins: 3000, gems: 0, fragments: 0, materials: { gres: 15, bois: 4, minerai_or: 3 } } },
  // #295 (GO du propriétaire du 01/01/2027) : accélérer la Scierie en pièces (server/altars.js), 1×1. Demande la Scierie ; aucune recette ne demande l'autel. Ni pierre, ni charbon, ni argile.
  { id: 'autel_bois', kind: 'altar', w: 1, h: 1, maxCount: 1, status: 'active', sort: 79, icon: '🪵', color: '#c98a3c',
    names: N('Autel du bois', 'Wood altar', 'Houtaltaar', 'Altar de la madera'),
    descriptions: N('Contre beaucoup de pièces, raccourcit une fabrication de la Scierie.', 'For a lot of coins, shortens a Sawmill craft.',
      'Verkort voor veel munten iets wat de Zagerij maakt.', 'Por muchas monedas, acorta una fabricación del Aserradero.'),
    recipe: { coins: 1_000_000, gems: 0, fragments: 0, materials: { bois: 20, minerai_or: 5 } } },
  // #183 (demande du propriétaire du 25/12/2026) : pierres d'affinité (server/lithomancy.js) — invisible hors des comptes en recette.
  { id: 'sanctuaire', kind: 'sanctuary', w: 2, h: 2, maxCount: 1, status: 'active', sort: 80, icon: '💠', color: '#3f6fa8',
    names: N('Sanctuaire de lithomancie', 'Lithomancy sanctuary', 'Heiligdom van lithomantie', 'Santuario de litomancia'),
    descriptions: N('Le maître des pierres change tes matériaux en pierres d\'affinité.', 'The stone master turns your materials into affinity stones.',
      'De steenmeester verandert je materialen in affiniteitsstenen.', 'El maestro de las piedras convierte tus materiales en piedras de afinidad.'),
    recipe: { coins: 15_000, gems: 0, fragments: 0, materials: { pierre: 40, gres: 20, charbon: 10 } } },
];

/**
 * Niveaux PROPOSÉS du Sanctuaire (#183) : le niveau N ouvre les pierres de la rareté N, comme les paliers de la Forge (#180), pour
 * environ 40 % de leur coût. Matériaux minables seulement, jamais une pierre d'affinité ni une gemme. Actifs d'emblée (LEVELS_ON) :
 * le bâtiment est invisible tant que le drapeau `lithomancy` n'est pas ouvert au compte.
 */
const SANCTUARY_LEVELS = [
  { level: 1, durationSec: 0, effects: { tier: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 3 * 3600, effects: { tier: 2 }, recipe: { coins: 100_000, gems: 0, fragments: 0, materials: { granite: 30, charbon: 15 } } },
  { level: 3, durationSec: 6 * 3600, effects: { tier: 3 }, recipe: { coins: 300_000, gems: 0, fragments: 1, materials: { granite: 30, minerai_fer: 15, minerai_or: 5 } } },
  { level: 4, durationSec: 12 * 3600, effects: { tier: 4 }, recipe: { coins: 800_000, gems: 0, fragments: 1, materials: { minerai_or: 10, quartz: 8 } } },
  { level: 5, durationSec: 86400, effects: { tier: 5 }, recipe: { coins: 2_000_000, gems: 0, fragments: 2, materials: { minerai_or: 15, minerai_argent: 8, obsidienne: 10 } } },
];
/**
 * Niveaux de l'Atelier d'artisanat (#182, GO du propriétaire du 26/12/2026) : le niveau N ouvre la Ne clé. Barème de départ réversible, sous
 * celui du Sanctuaire car une clé n'est qu'un confort : pièces et matériaux minables, ni gemme, ni fragment, ni lingot, ni clé.
 */
const CRAFT_LEVELS = [
  { level: 1, durationSec: 0, effects: { tier: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 3600, effects: { tier: 2 }, recipe: { coins: 40_000, gems: 0, fragments: 0, materials: { granite: 20, minerai_fer: 10 } } },
  { level: 3, durationSec: 3 * 3600, effects: { tier: 3 }, recipe: { coins: 120_000, gems: 0, fragments: 0, materials: { granite: 30, minerai_fer: 15, minerai_or: 5 } } },
];
/**
 * Niveaux de l'Incubateur (#216, GO du propriétaire du 27/12/2026) : 2 emplacements dès la construction, puis un de plus par niveau. Barème
 * réversible, sous celui de l'artisanat au même niveau : pièces et minerais courants, ni pierre, ni gemme, ni fragment.
 */
const INCUBATOR_LEVELS = [
  { level: 1, durationSec: 0, effects: { slots: 2 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 1800, effects: { slots: 3 }, recipe: { coins: 20_000, gems: 0, fragments: 0, materials: { granite: 10, charbon: 15 } } },
  { level: 3, durationSec: 3600, effects: { slots: 4 }, recipe: { coins: 60_000, gems: 0, fragments: 0, materials: { granite: 15, minerai_fer: 8 } } },
  { level: 4, durationSec: 2 * 3600, effects: { slots: 5 }, recipe: { coins: 150_000, gems: 0, fragments: 0, materials: { charbon: 25, minerai_fer: 15 } } },
  { level: 5, durationSec: 4 * 3600, effects: { slots: 6 }, recipe: { coins: 350_000, gems: 0, fragments: 0, materials: { minerai_fer: 20, minerai_or: 5 } } },
];
const H = 3600, _lvRow = ([level, effects, coins, sec, materials]) => ({ level, durationSec: sec, effects, recipe: { coins, gems: 0, fragments: 0, materials } });
/**
 * Niveaux de la Fonderie (#203, puis #297) : une ligne de fonte par niveau ; 15/15/14/13/12 min par lingot, jamais moins ensuite (les lignes suffisent). Stock commun :
 * 5 au niveau 1, puis un lot complet de 10 par ligne. Réversibles au panel : pièces et minerais courants, jamais un lingot (sinon la Fonderie s'attendrait elle-même).
 */
const FOUNDRY_LEVELS = [
  [1, { slots: 1, stock: 5, savedMin: 0 }, 0, 0, {}],
  [2, { slots: 2, stock: 20, savedMin: 0 }, 20_000, H / 2, { granite: 10, charbon: 15 }],
  [3, { slots: 3, stock: 30, savedMin: 1 }, 60_000, H, { granite: 15, minerai_fer: 10 }],
  [4, { slots: 4, stock: 40, savedMin: 2 }, 150_000, 2 * H, { charbon: 25, minerai_fer: 20 }],
  [5, { slots: 5, stock: 50, savedMin: 3 }, 350_000, 4 * H, { minerai_fer: 30, minerai_or: 5 }],
  [6, { slots: 6, stock: 60, savedMin: 3 }, 1_800_000, 6 * H, { gres: 40, minerai_or: 8 }],
  [7, { slots: 7, stock: 70, savedMin: 3 }, 2_600_000, 8 * H, { granite: 15, quartz: 10 }],
  [8, { slots: 8, stock: 80, savedMin: 3 }, 3_600_000, 10 * H, { gres: 50, minerai_argent: 6 }],
  [9, { slots: 9, stock: 90, savedMin: 3 }, 4_800_000, 12 * H, { granite: 20, obsidienne: 10 }],
  [10, { slots: 10, stock: 100, savedMin: 3 }, 6_500_000, 16 * H, { gres: 60, minerai_or: 15, minerai_argent: 8 }],
].map(_lvRow);
/** Stock de la Fonderie avant #297, niveaux 1 à 5 : relevé une fois par FOUNDRY_LINES_DECISION s'il n'a pas été réglé au panel. */
const FOUNDRY_STOCK_203 = [5, 8, 12, 16, 20];
/**
 * Niveaux du Camp d'entraînement et de la Scierie (#297, GO du propriétaire du 02/01/2027) : un emplacement de plus par niveau, ni durée ni XP ni recette changées. Niveau 2
 * au prix de l'Incubateur, puis pièces surtout (#276) et matières qui s'accumulent (#288) : bois, grès, or, quartz. Ni planche ni lingot.
 */
const TRAINING_LEVELS = [
  [1, { slots: 1 }, 0, 0, {}],
  [2, { slots: 2 }, 20_000, H / 2, { bois: 10, gres: 15 }],
  [3, { slots: 3 }, 100_000, H, { bois: 12, gres: 20, quartz: 3 }],
  [4, { slots: 4 }, 400_000, 2 * H, { bois: 15, granite: 10, minerai_or: 4 }],
  [5, { slots: 5 }, 1_000_000, 4 * H, { bois: 18, gres: 30, quartz: 6 }],
  [6, { slots: 6 }, 1_500_000, 6 * H, { bois: 20, granite: 12, minerai_argent: 4 }],
  [7, { slots: 7 }, 2_200_000, 8 * H, { bois: 24, gres: 40, minerai_or: 8 }],
  [8, { slots: 8 }, 3_200_000, 10 * H, { bois: 28, granite: 15, quartz: 10 }],
  [9, { slots: 9 }, 4_400_000, 12 * H, { bois: 32, gres: 50, obsidienne: 8 }],
  [10, { slots: 10 }, 6_000_000, 16 * H, { bois: 36, granite: 20, minerai_or: 10, minerai_argent: 8 }],
].map(_lvRow);
const SAWMILL_LEVELS = [
  [1, { slots: 1 }, 0, 0, {}],
  [2, { slots: 2 }, 20_000, H / 2, { bois: 10, pierre: 20 }],
  [3, { slots: 3 }, 90_000, H, { bois: 16, gres: 20 }],
  [4, { slots: 4 }, 350_000, 2 * H, { bois: 22, gres: 25, minerai_or: 3 }],
  [5, { slots: 5 }, 900_000, 4 * H, { bois: 28, granite: 12, quartz: 5 }],
  [6, { slots: 6 }, 1_400_000, 6 * H, { bois: 34, gres: 35, minerai_or: 6 }],
  [7, { slots: 7 }, 2_000_000, 8 * H, { bois: 40, granite: 15, minerai_argent: 4 }],
  [8, { slots: 8 }, 3_000_000, 10 * H, { bois: 46, gres: 45, quartz: 10 }],
  [9, { slots: 9 }, 4_000_000, 12 * H, { bois: 52, granite: 18, obsidienne: 8 }],
  [10, { slots: 10 }, 5_500_000, 16 * H, { bois: 60, gres: 60, minerai_or: 10, minerai_argent: 6 }],
].map(_lvRow);
/**
 * Niveaux de la Ferme (#227, GO du propriétaire du 28/12/2026) : +5 points de chance par niveau, soit 65 → 85 % pour une plante ordinaire (60 % sans
 * Ferme). Coûts et durées alignés sur l'Incubateur, réversibles au panel : pièces et matériaux courants, ni graine, ni récolte, ni gemme, ni fragment.
 */
const FARM_LEVELS = [
  { level: 1, durationSec: 0, effects: { seedBonus: 5 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 1800, effects: { seedBonus: 10 }, recipe: { coins: 20_000, gems: 0, fragments: 0, materials: { argile: 15, gres: 10 } } },
  { level: 3, durationSec: 3600, effects: { seedBonus: 15 }, recipe: { coins: 60_000, gems: 0, fragments: 0, materials: { gres: 15, granite: 15 } } },
  { level: 4, durationSec: 2 * 3600, effects: { seedBonus: 20 }, recipe: { coins: 150_000, gems: 0, fragments: 0, materials: { granite: 20, minerai_fer: 15 } } },
  { level: 5, durationSec: 4 * 3600, effects: { seedBonus: 25 }, recipe: { coins: 350_000, gems: 0, fragments: 0, materials: { minerai_fer: 20, minerai_or: 5 } } },
];
/** Niveaux de la Maroquinerie (#256, GO du propriétaire du 29/12/2026) : sacoches simples, spécialisées, grandes. Coûts sous l'Incubateur, réversibles au panel. */
const LEATHER_LEVELS = [
  { level: 1, durationSec: 0, effects: { tier: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 1800, effects: { tier: 2 }, recipe: { coins: 8_000, gems: 0, fragments: 0, materials: { pierre: 40, bois: 10 } } },
  { level: 3, durationSec: 3600, effects: { tier: 3 }, recipe: { coins: 15_000, gems: 0, fragments: 0, materials: { granite: 25, gres: 20, bois: 16 } } },
];
/**
 * Niveaux du Puits (#236, GO du propriétaire du 29/12/2026) : un seau de plus par cycle et par niveau, durée du cycle inchangée. Le niveau 2 ne demande que
 * les matériaux de la construction ; planches puis lingots de fer ensuite. Coûts sous la Ferme (l'eau n'est qu'un moyen), réversibles au panel.
 */
const WELL_LEVELS = [
  { level: 1, durationSec: 0, effects: { buckets: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 1800, effects: { buckets: 2 }, recipe: { coins: 8_000, gems: 0, fragments: 0, materials: { pierre: 40, argile: 10 } } },
  { level: 3, durationSec: 3600, effects: { buckets: 3 }, recipe: { coins: 20_000, gems: 0, fragments: 0, materials: { pierre: 60, planche_bois: 4 } } },
  { level: 4, durationSec: 2 * 3600, effects: { buckets: 4 }, recipe: { coins: 50_000, gems: 0, fragments: 0, materials: { pierre: 80, planche_bois: 6, lingot_fer: 2 } } },
  { level: 5, durationSec: 4 * 3600, effects: { buckets: 5 }, recipe: { coins: 100_000, gems: 0, fragments: 0, materials: { pierre: 120, planche_bois: 8, lingot_fer: 4 } } },
];
const LEVELS_ON = ['sanctuaire', 'artisanat', 'incubateur', 'fonderie', 'ferme', 'maroquinerie', 'puits', 'camp_entrainement', 'scierie'];

/**
 * Maison évolutive (#136, GO du propriétaire du 18/12/2026) : le niveau de la maison fixe le nombre MAXIMAL
 * d'extensions (progression 0/2/4/6/8 proposée par le propriétaire). Le niveau ne donne aucune parcelle : chaque
 * extension reste achetée à part. Recettes et durées = PROPOSITION chiffrée sur l'économie réelle du 18/12 (rapport #136, section 12), à arbitrer : la
 * table est insérée une fois, réglable dans le panel, et reste INACTIVE (`levels_mode = 'off'`) tant que le
 * propriétaire ne l'a pas validée. Niveau 1 = construction (recette du catalogue), seuls ses effets comptent.
 */
const HOUSE_RING_LEVELS = [
  { level: 1, durationSec: 0, effects: { maxRing: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 2 * 3600, effects: { maxRing: 2 },
    recipe: { coins: 500_000, gems: 0, fragments: 0, materials: { pierre: 60, granite: 40, minerai_fer: 20 } } },   // GO 21/12
];
/**
 * Maison, niveaux 3 à 10 (#258, GO du propriétaire du 30/12/2026) : chaque niveau ajoute un chantier simultané (#233) et du terrain (Parcels.RANKS_258).
 * Pièces : échelle conseillée par #276, sans croissance exponentielle. Ni gemme ni fragment. 10 n'est pas un maximum : le panel ajoute des lignes (MAX_LEVEL).
 */
const HOUSE_LEVELS_258 = [
  [3, 3, 1_000_000, 4, { gres: 40, planche_bois: 4, lingot_fer: 3 }],
  [4, 3, 1_500_000, 6, { granite: 40, planche_bois: 6, lingot_fer: 4 }],
  [5, 3, 2_500_000, 8, { gres: 60, planche_bois: 8, lingot_fer: 5 }],
  [6, 4, 4_000_000, 12, { granite: 50, planche_bois: 10, lingot_fer: 6, minerai_or: 5 }],
  [7, 4, 6_000_000, 16, { gres: 80, planche_bois: 12, lingot_fer: 7, minerai_or: 8 }],
  [8, 5, 9_000_000, 20, { granite: 60, planche_bois: 14, lingot_fer: 8, quartz: 8 }],
  [9, 5, 12_000_000, 24, { gres: 100, planche_bois: 16, lingot_fer: 10, quartz: 10 }],
  [10, 6, 16_000_000, 30, { granite: 70, planche_bois: 18, lingot_fer: 12, minerai_or: 15 }],
].map(([level, maxRing, coins, hours, materials]) => ({ level, durationSec: hours * 3600, effects: { maxRing }, recipe: { coins, gems: 0, fragments: 0, materials } }));
/**
 * Barème PROPOSÉ de la Forge (#136, 20/12) — inséré INACTIF (mode de la Forge = off), à arbitrer par le propriétaire :
 * pièces (puits de pièces), matériau de la branche + charbon/fer/or, fragments modestes, aucune gemme (après #129).
 * Durées substantielles (4 h → 4 jours). Voir le rapport (simulation des profils).
 */
const _fl = (main, mainQ, extra) => ({ ...{ [main]: mainQ }, ...extra });
const _forgeTable = (main, side) => [
  { level: 1, durationSec: 4 * 3600,  effects: { damage: 1 }, recipe: { coins: 100_000,   gems: 0, fragments: 1, materials: _fl(main, 150,  { [side]: 30,  minerai_fer: 10 }) } },
  { level: 2, durationSec: 12 * 3600, effects: { damage: 2 }, recipe: { coins: 300_000,   gems: 0, fragments: 2, materials: _fl(main, 300,  { [side]: 60,  minerai_fer: 25 }) } },
  { level: 3, durationSec: 86400,     effects: { damage: 3 }, recipe: { coins: 800_000,   gems: 0, fragments: 3, materials: _fl(main, 600,  { [side]: 120, minerai_fer: 50, minerai_or: 10 }) } },
  { level: 4, durationSec: 2 * 86400, effects: { damage: 4 }, recipe: { coins: 2_000_000, gems: 0, fragments: 4, materials: _fl(main, 1000, { [side]: 200, minerai_fer: 100, minerai_or: 30 }) } },
  { level: 5, durationSec: 4 * 86400, effects: { damage: 5 }, recipe: { coins: 5_000_000, gems: 0, fragments: 5, materials: _fl(main, 1500, { [side]: 300, minerai_fer: 150, minerai_or: 60, obsidienne: 20 }) } },
];
const DEFAULT_LEVELS = {
  maison: HOUSE_RING_LEVELS,
  'forge.pierre': _forgeTable('pierre', 'charbon'),
  'forge.charbon': _forgeTable('charbon', 'pierre'),
  // Paliers du bâtiment Forge (#180) : proposition insérée une fois, INACTIVE (`forgeTiersMode = off`), réglable au panel
  forge: FR.BUILDING_TIERS,
  sanctuaire: SANCTUARY_LEVELS,
  artisanat: CRAFT_LEVELS,
  incubateur: INCUBATOR_LEVELS,
  fonderie: FOUNDRY_LEVELS,
  ferme: FARM_LEVELS,
  maroquinerie: LEATHER_LEVELS,
  puits: WELL_LEVELS,
  camp_entrainement: TRAINING_LEVELS,
  scierie: SAWMILL_LEVELS,
};
/**
 * Barème des extensions PROPOSÉ au propriétaire (#136, retour du 20/12/2026 : « ~12 000 pièces beaucoup trop bon
 * marché ») — pièces et fragments par RANG d'extension (1 = première), affichés dans le panel comme suggestion, JAMAIS
 * appliqués tant que le propriétaire n'a pas fixé les valeurs (rapport de simulation d'abord). Réglages vides en
 * production = barème actuel (pièces × croissance, aucun fragment). Voir tools/balance/village-parcels-136-sim.js.
 */
const PROPOSED_PARCEL_COINS = [25_000, 50_000, 100_000, 200_000, 500_000, 800_000, 1_200_000, 2_000_000];   // GO du 27/12 (#199, 2e lot)
const PROPOSED_PARCEL_FRAGMENTS = [0, 0, 0, 1, 1, 1, 2, 2];

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS village_settings (
      id             INTEGER PRIMARY KEY CHECK (id = 1),
      parcel_size    INTEGER NOT NULL,
      grid_parcels   INTEGER NOT NULL,
      max_parcels    INTEGER NOT NULL,
      parcel_growth  REAL    NOT NULL,
      long_press_ms  INTEGER NOT NULL,
      land_recipe    TEXT    NOT NULL,
      parcel_recipe  TEXT    NOT NULL,
      updated_at     TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by     TEXT
    );
    CREATE TABLE IF NOT EXISTS village_catalog (
      id           TEXT    PRIMARY KEY,
      kind         TEXT    NOT NULL,
      w            INTEGER NOT NULL CHECK (w >= 1),
      h            INTEGER NOT NULL CHECK (h >= 1),
      max_count    INTEGER NOT NULL DEFAULT 0,
      status       TEXT    NOT NULL DEFAULT 'active',
      sort         INTEGER NOT NULL DEFAULT 100,
      icon         TEXT,
      color        TEXT,
      image        TEXT,
      names        TEXT    NOT NULL,
      descriptions TEXT,
      recipe       TEXT    NOT NULL,
      meta         TEXT,
      updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by   TEXT
    );
    CREATE TABLE IF NOT EXISTS village_plots (
      scope       TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id     INTEGER NOT NULL,
      rev         INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id)
    );
    CREATE TABLE IF NOT EXISTS village_parcels (
      scope       TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      px          INTEGER NOT NULL,
      py          INTEGER NOT NULL,
      ordinal     INTEGER NOT NULL,
      acquired_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, px, py)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_parcels_ord ON village_parcels (scope, user_id, ordinal);
    CREATE TABLE IF NOT EXISTS village_buildings (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      type       TEXT    NOT NULL,
      x          INTEGER NOT NULL,
      y          INTEGER NOT NULL,
      w          INTEGER NOT NULL,
      h          INTEGER NOT NULL,
      level      INTEGER NOT NULL DEFAULT 1,
      state      TEXT,
      built_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      moved_at   TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_village_buildings_user ON village_buildings (scope, user_id);
    CREATE TABLE IF NOT EXISTS village_ops (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      scope       TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      kind        TEXT    NOT NULL,
      request_id  TEXT    NOT NULL,
      payload     TEXT,
      cost        TEXT,
      result      TEXT,
      rev_after   INTEGER,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_ops_req ON village_ops (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_village_ops_user ON village_ops (scope, user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_village_ops_no_update BEFORE UPDATE ON village_ops
      BEGIN SELECT RAISE(ABORT, 'village_ops est en ajout seul (#136)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_village_ops_real_no_delete BEFORE DELETE ON village_ops
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Journal réel du village en ajout seul (#136) : seul le bac à sable se réinitialise'); END;
    CREATE TABLE IF NOT EXISTS village_audit (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      action     TEXT NOT NULL,
      details    TEXT,
      actor      TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_village_audit_no_update BEFORE UPDATE ON village_audit
      BEGIN SELECT RAISE(ABORT, 'village_audit est en ajout seul (#136)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_village_audit_no_delete BEFORE DELETE ON village_audit
      BEGIN SELECT RAISE(ABORT, 'village_audit est en ajout seul (#136)'); END;
  `);
  _migrateLevels();
  const s = DEFAULT_SETTINGS;
  conn().prepare(`INSERT OR IGNORE INTO village_settings (id, parcel_size, grid_parcels, max_parcels, parcel_growth, long_press_ms, land_recipe, parcel_recipe)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?)`).run(s.parcelSize, s.gridParcels, s.maxParcels, s.parcelGrowth, s.longPressMs, JSON.stringify(s.landRecipe), JSON.stringify(s.parcelRecipe));
  const ins = conn().prepare(`INSERT OR IGNORE INTO village_catalog (id, kind, w, h, max_count, status, sort, icon, color, names, descriptions, recipe, meta, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'catalogue initial #136')`);
  for (const c of DEFAULT_CATALOG) {
    ins.run(c.id, c.kind, c.w, c.h, c.maxCount, c.status, c.sort, c.icon, c.color, JSON.stringify(c.names), JSON.stringify(c.descriptions), JSON.stringify(c.recipe), c.meta ? JSON.stringify(c.meta) : null);
  }
  const insL = conn().prepare(`INSERT OR IGNORE INTO village_levels (type, level, recipe, duration_sec, effects, updated_by)
    VALUES (?, ?, ?, ?, ?, 'barème proposé #136 (inactif)')`);
  for (const [type, rows] of Object.entries(DEFAULT_LEVELS)) {
    if (conn().prepare('SELECT 1 FROM village_levels WHERE type = ? LIMIT 1').get(type)) continue;   // le panel fait foi
    for (const r of rows) insL.run(type, r.level, JSON.stringify(r.recipe), r.durationSec, JSON.stringify(r.effects));
    if (LEVELS_ON.includes(type)) conn().prepare("UPDATE village_catalog SET levels_mode = 'on' WHERE id = ?").run(type);   // une fois, à la création de la table
  }
  _ensureTrackTables();
  previews.registerSandboxHook(KEY, {
    count: uid => _sandboxRows(uid, 'count'),
    reset: uid => _sandboxRows(uid, 'delete'),
  });
}

/** Niveaux et travaux (#136, 18/12) : colonnes et table AJOUTÉES seulement, valeurs par défaut sans effet. */
function _migrateLevels() {
  const c = conn();
  const has = (t, col) => c.prepare(`PRAGMA table_info(${t})`).all().some(r => r.name === col);
  const add = (t, col, def) => { if (!has(t, col)) c.exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${def}`); };
  add('village_buildings', 'work_target', 'INTEGER');
  add('village_buildings', 'work_started_ms', 'INTEGER');
  add('village_buildings', 'work_ends_ms', 'INTEGER');
  add('village_buildings', 'work_request', 'TEXT');
  add('village_buildings', 'build_cut_ms', 'INTEGER NOT NULL DEFAULT 0');   // #247 : temps gagné sur la construction initiale (camp), `built_at` ne change jamais
  add('village_catalog', 'levels_mode', "TEXT NOT NULL DEFAULT 'off'");
  add('village_settings', 'work_slots', 'INTEGER NOT NULL DEFAULT 1');
  add('village_settings', 'levels_pilots', 'TEXT');
  // Vision du propriétaire du 18/12 (12:10) — interfaces anticipées, AUCUNE mécanique : graine serveur par parcelle
  // (future génération stable des points de ressources, sans relance), version du barème par type (les travaux en
  // cours gardent la version payée). Colonnes AJOUTÉES seulement.
  add('village_parcels', 'seed', 'TEXT');
  add('village_catalog', 'levels_version', 'INTEGER NOT NULL DEFAULT 1');
  add('village_buildings', 'work_version', 'INTEGER');
  add('village_settings', 'parcel_fragments', 'TEXT');
  add('village_settings', 'parcel_coins', 'TEXT');   // #136 (20/12) : pièces par rang d'extension, vide = croissance
  add('village_settings', 'forge_tiers_mode', "TEXT NOT NULL DEFAULT 'off'");   // #180 : paliers du bâtiment Forge
  add('village_settings', 'house_cap', 'INTEGER NOT NULL DEFAULT 1');   // #297 : niveau d'un bâtiment ≤ niveau de la maison
  add('village_settings', 'parcel_ranks', 'TEXT');   // #199 : barème par rang (matériaux, durée, maison), vide = ancien barème instantané
  // #199 : aménagement d'une parcelle, payé au lancement, attribué par le serveur à l'échéance. La clé primaire de cette table n'admet qu'UN chantier.
  // #233 : les chantiers suivants vont dans `village_parcel_works_more`. Aucune ligne n'est déplacée : un retour arrière du code relit le premier
  // chantier tel quel, les autres reprennent au redéploiement. On lit toujours la vue `village_parcel_sites` (les deux tables).
  c.exec(`
    CREATE TABLE IF NOT EXISTS village_parcel_works (
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      px         INTEGER NOT NULL,
      py         INTEGER NOT NULL,
      rank       INTEGER NOT NULL,
      started_ms INTEGER NOT NULL,
      ends_ms    INTEGER NOT NULL CHECK (ends_ms > started_ms),
      request_id TEXT    NOT NULL,
      PRIMARY KEY (scope, user_id)
    );
    CREATE TABLE IF NOT EXISTS village_parcel_works_more (
      scope      TEXT    NOT NULL,
      user_id    INTEGER NOT NULL,
      px         INTEGER NOT NULL,
      py         INTEGER NOT NULL,
      rank       INTEGER NOT NULL,
      started_ms INTEGER NOT NULL,
      ends_ms    INTEGER NOT NULL CHECK (ends_ms > started_ms),
      request_id TEXT    NOT NULL,
      PRIMARY KEY (scope, user_id, px, py)
    );
    CREATE VIEW IF NOT EXISTS village_parcel_sites AS
      SELECT scope, user_id, px, py, rank, started_ms, ends_ms, request_id FROM village_parcel_works
      UNION ALL SELECT scope, user_id, px, py, rank, started_ms, ends_ms, request_id FROM village_parcel_works_more;
  `);
  c.exec(`
    CREATE TABLE IF NOT EXISTS village_tracks (
      scope           TEXT    NOT NULL,
      user_id         INTEGER NOT NULL,
      track           TEXT    NOT NULL,
      level           INTEGER NOT NULL DEFAULT 0 CHECK (level >= 0),
      work_target     INTEGER,
      work_started_ms INTEGER,
      work_ends_ms    INTEGER,
      work_request    TEXT,
      work_version    INTEGER,
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id, track)
    );
    CREATE INDEX IF NOT EXISTS idx_village_tracks_work ON village_tracks (work_ends_ms) WHERE work_ends_ms IS NOT NULL;
  `);
  c.exec(`
    CREATE TABLE IF NOT EXISTS village_levels (
      type         TEXT    NOT NULL,
      level        INTEGER NOT NULL CHECK (level >= 1),
      recipe       TEXT    NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      effects      TEXT,
      updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by   TEXT,
      PRIMARY KEY (type, level)
    );
    CREATE INDEX IF NOT EXISTS idx_village_buildings_work ON village_buildings (work_ends_ms) WHERE work_ends_ms IS NOT NULL;
  `);
  // Parcelles acquises avant la graine : une graine tirée UNE fois (seule la nouvelle colonne vide est remplie).
  const fill = c.prepare('UPDATE village_parcels SET seed = ? WHERE rowid = ? AND seed IS NULL');
  for (const r of c.prepare('SELECT rowid FROM village_parcels WHERE seed IS NULL').all()) fill.run(_newSeed(), r.rowid);
}

const _newSeed = () => crypto.randomBytes(16).toString('hex');

/**
 * Tables des NOUVELLES branches (#180) : barème proposé v2 inséré une fois par branche absente (le panel fait foi
 * ensuite). Sans effet tant que les paliers de la Forge sont OFF : ces branches ne sont ni visibles ni achetables.
 * Les branches historiques ne sont jamais touchées ici (leur barème actif reste celui du panel).
 */
function _ensureTrackTables() {
  const f = _forgeType();
  if (!f) return 0;
  const has = conn().prepare('SELECT 1 FROM village_levels WHERE type = ? LIMIT 1');
  const ins = conn().prepare(`INSERT OR IGNORE INTO village_levels (type, level, recipe, duration_sec, effects, updated_by)
    VALUES (?, ?, ?, ?, ?, 'barème proposé #180 v2 (paliers inactifs)')`);
  let n = 0;
  for (const tk of forgeTracks()) {
    if (tk.legacy || has.get(`${f.id}.${tk.id}`)) continue;
    for (const r of FR.v2Table(tk.material, tk.rarity)) ins.run(`${f.id}.${tk.id}`, r.level, JSON.stringify(r.recipe), r.durationSec, JSON.stringify(r.effects));
    n++;
  }
  return n;
}

/**
 * Graine serveur d'une parcelle (#136, vision 18/12) : tirée à l'acquisition, jamais renvoyée au client, jamais
 * retirée. Base de la future génération stable des éléments naturels (arbres, rochers…) d'une parcelle : la même
 * graine + la même version de générateur donnent toujours le même résultat (aucune relance possible). null si absente.
 */
function parcelSeed(scope, userId, px, py) {
  return conn().prepare('SELECT seed FROM village_parcels WHERE scope = ? AND user_id = ? AND px = ? AND py = ?').get(scope, userId, px, py)?.seed ?? null;
}

function _sandboxRows(uid, mode) {
  let n = 0;
  for (const t of ['village_ops', 'village_tracks', 'village_parcel_works', 'village_parcel_works_more', 'village_buildings', 'village_parcels', 'village_plots']) {
    const where = uid === previews.SHARED ? "scope = 'sandbox'" : "scope = 'sandbox' AND user_id = ?";
    const args = uid === previews.SHARED ? [] : [uid];
    n += mode === 'count' ? conn().prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${where}`).get(...args).n
      : conn().prepare(`DELETE FROM ${t} WHERE ${where}`).run(...args).changes;
  }
  // #171/#172 : cultures et seaux d'un village de TEST effacés avec lui (tables créées par crops.js et well.js)
  for (const t of ['village_crops', 'village_fields', 'village_wells']) {
    if (!conn().prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t)) continue;
    const one = uid === previews.SHARED ? '' : ' AND user_id = ?', args = one ? [uid] : [];
    n += mode === 'count' ? conn().prepare(`SELECT COUNT(*) n FROM ${t} WHERE scope = 'sandbox'${one}`).get(...args).n
      : conn().prepare(`DELETE FROM ${t} WHERE scope = 'sandbox'${one}`).run(...args).changes;
  }
  return n;
}

const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
function _audit(action, details, actor) {
  conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, details == null ? null : JSON.stringify(details), actor ?? null);
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue136-village-beta-public-2026-12-17', configKey: 'previews_village',
    note: 'Décision du propriétaire du 17/12/2026 11:41 (#136) : après tests techniques verts, déployer ET activer Mon village pour tous les testeurs inscrits (bêta), barème provisoire réglable',
    apply: d => {
      const s = previews.settings(KEY);
      if (s.updatedAt == null && s.mode === 'off') {
        previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
        return { [KEY]: 'public' };
      }
      return { [KEY]: `inchangé (${s.mode})` };
    } },
  { id: 'issue136-house-rings-2026-12-19', configKey: 'village_levels_maison',
    note: 'Arbitrage du propriétaire du 19/12/2026 (#136, issuecomment-7867605868) : maison niv. 1 = 4 parcelles cardinales de l\'origine, niv. 2 = couronne 2 ; remplace le plafond 0/2/4/6/8 ; niveaux 3+ non imposés',
    apply: d => _migrateHouseRings(d) },
  { id: 'issue136-forge-description-2026-12-20', configKey: 'village_catalog_forge',
    note: 'GO Forge du propriétaire du 19/12 (#136) : texte de présentation de la Forge à la place du « Bientôt. » d\'attente (seulement s\'il n\'a pas été modifié dans le panel)',
    apply: d => {
      const f = _forgeType();
      if (!f || (f.descriptions && f.descriptions.fr) !== 'Bientôt.') return { forge: 'inchangé (texte du panel)' };
      conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(FORGE_DESC), `décision ${d.id}`, f.id);
      return { [f.id]: 'description' };
    } },
  { id: 'issue136-economy-activation-2026-12-21', configKey: 'village_economy',
    note: 'GO explicite du propriétaire du 21/12/2026 (#136, issuecomment-7914389928) : Forge Pierre/Charbon barème recommandé +1 à +5 activée pour tous, maison niv. 2 = 500 000 pièces + 60 pierre/40 granite/20 fer en 2 h, couronnes actives, extensions 50 k/100 k/200 k/400 k/1,25 M/2 M/3 M/5 M puis 5 M, fragments 0/0/1/1/2/3/4/5 puis 5, 13 parcelles au plus ; acquis préservés',
    apply: d => _activateEconomy(d) },
  // #206 : le premier œuf garanti arrive à 50 m, mais l'obsidienne (dès 200 m), le quartz (dès 150 m) et les fragments rendaient l'incubateur
  // inaccessible à ce moment-là. Même recette que l'incubateur événementiel ; seulement si le panel n'a jamais changé celle d'origine.
  { id: 'issue206-incubator-recipe-2026-12-27', configKey: 'village_incubator_recipe',
    note: 'Demande du propriétaire du 27/12/2026 (#206) : première incubation accessible à un joueur de 50 m — incubateur à 3 000 pièces, 20 pierre, 10 charbon (barème réversible au panel)',
    apply: d => {
      const it = catalog().find(c => c.id === 'incubateur'), from = DEFAULT_CATALOG.find(c => c.id === 'incubateur').recipe, to = DEFAULT_CATALOG.find(c => c.id === 'incubateur_evenement').recipe;
      if (!it || JSON.stringify(_normRecipe(it.recipe)) !== JSON.stringify(_normRecipe(from))) return { incubateur: 'inchangé (réglé au panel)' };
      conn().prepare("UPDATE village_catalog SET recipe = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(to), `décision ${d.id}`, it.id);
      return { incubateur: { from, to } };
    } },
  { id: 'issue211-no-use-yet-text-2026-12-27', configKey: 'village_catalog_descriptions',
    note: 'Demande du propriétaire du 27/12/2026 (#211) : Entrepôt et Atelier disent « Fonction à venir » au lieu de « Bâtiment de test » (texte seul, sauf s\'il a été réécrit au panel)',
    apply: d => Object.fromEntries(['entrepot', 'atelier'].map(id => {
      const it = catalog().find(c => c.id === id);
      if (it?.descriptions?.fr !== 'Bâtiment de test, sans effet de jeu pour l\'instant.') return [id, 'inchangé (texte du panel)'];
      conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(N(...NO_USE_YET)), `décision ${d.id}`, id);
      return [id, 'description'];
    })) },
  { id: 'issue256-leather-text-2026-12-30', configKey: 'village_catalog_maroquinerie',
    note: 'GO du propriétaire du 29/12/2026 (#256) : la Maroquinerie ne fabrique plus seulement une sacoche à bois (texte seul, sauf s\'il a été réécrit au panel)',
    apply: d => {
      const it = catalog().find(c => c.id === 'maroquinerie');
      if (it?.descriptions?.fr !== 'Fabrique des sacoches pour rapporter plus de bois d\'expédition.') return { maroquinerie: 'inchangé (texte à jour ou du panel)' };
      conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(LEATHER_DESC), `décision ${d.id}`, it.id);
      return { maroquinerie: 'description' };
    } },
  { id: 'issue218-retire-old-plot-2026-12-28', configKey: 'village_catalog_champ',
    note: 'Demande du propriétaire du 28/12/2026 (#218) : ancienne décoration « Parcelle cultivable » retirée de la construction ; exemplaires posés retirés et remboursés à l\'ouverture du village',
    apply: d => {
      const n = conn().prepare("UPDATE village_catalog SET status = 'hidden', updated_at = datetime('now'), updated_by = ? WHERE id = 'champ' AND status <> 'hidden'").run(`décision ${d.id}`).changes;
      return { champ: n ? 'hidden' : 'inchangé (déjà masqué)', placed: conn().prepare("SELECT COUNT(*) n FROM village_buildings WHERE type = 'champ'").get().n };
    } },
  // #271 : chaque coût n'est remplacé que s'il est encore celui d'origine ; retour arrière = ressaisir l'ancien coût au panel, jamais rejoué ici.
  { id: 'issue271-first-land-house-2026-12-30', configKey: 'village_start_recipes',
    note: 'GO du propriétaire du 29/12/2026 (#271) : premier terrain et maison niveau 1 nettement moins chers, pour tous les nouveaux joueurs ; '
      + 'extensions, maison niveau 2+, autres bâtiments et acquis inchangés, aucun remboursement',
    apply: d => {
      const actor = `décision ${d.id}`, same = (a, b) => JSON.stringify(_normRecipe(a)) === JSON.stringify(_normRecipe(b)), out = {};
      const land = settings().landRecipe, house = catalog().find(c => c.id === 'maison'), from = DEFAULT_CATALOG.find(c => c.id === 'maison').recipe;
      if (same(land, DEFAULT_SETTINGS.landRecipe)) { updateSettings({ landRecipe: START_271.land }, { actor }); out.land = { from: land, to: START_271.land }; }
      else out.land = 'inchangé (réglé au panel)';
      if (house && same(house.recipe, from)) { saveCatalogItem('maison', { recipe: START_271.house }, { actor }); out.maison = { from: house.recipe, to: START_271.house }; }
      else out.maison = 'inchangé (réglé au panel)';
      return out;
    } },
];

/**
 * #199 (demande du propriétaire du 27/12/2026) : barème par rang et travaux d'aménagement. Appliqué une fois, seulement si le panel n'a encore rien
 * réglé ; pièces, fragments, nombre maximum et parcelles acquises inchangés. À part de OWNER_DECISIONS : appliqué APRÈS la fonte et l'artisanat.
 */
const PARCEL_WORKS_DECISION = { id: 'issue199-parcel-works-2026-12-27', configKey: 'village_parcel_ranks',
  note: 'Demande du propriétaire du 27/12/2026 (#199) : extensions avec peu de matériaux bruts, lingots et planches fabriqués, durée d\'aménagement de 15 min à 12 h ; '
    + 'barème de départ réversible ; pièces et fragments de #136 inchangés, aucune parcelle acquise modifiée',
  apply: d => {
    const actor = `décision ${d.id}`, shop = catalog().find(c => c.id === 'artisanat'), old = shop?.descriptions?.fr === KEYS_ONLY_DESC;
    if (old) conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(WORKSHOP_DESC), actor, shop.id);
    const out = { artisanat: old ? 'description' : 'inchangé (texte du panel)' };
    if (settings().parcelRanks.length) return { ...out, parcelRanks: 'inchangé (réglé au panel)' };
    updateSettings({ parcelRanks: Parcels.RANKS_199 }, { actor });
    return { ...out, parcelRanks: Parcels.RANKS_199 };
  } };
const KEYS_ONLY_DESC = 'Fabrique des clés qui ouvrent d\'un coup les coffres de la mine.';
const WORKSHOP_DESC = { fr: 'Fabrique des clés de coffre et des planches pour agrandir ton village.', en: 'Craft chest keys, and planks to grow your village.',
  nl: 'Maak kistsleutels en planken om je dorp te vergroten.', es: 'Fabrica llaves de cofre y tablones para ampliar tu aldea.' };
/** #281 — les planches quittent l'Atelier d'artisanat : son texte ne les cite plus, sauf s'il a été réécrit au panel. Dans la transaction de la décision. */
const KEYS_TEXT = { fr: 'Fabrique des clés qui ouvrent d\'un coup les coffres de la mine.', en: 'Craft keys that open the mine\'s chests in one go.', nl: 'Maak sleutels die de kisten in de mijn in één keer openen.', es: 'Fabrica llaves que abren de golpe los cofres de la mina.' };
function keysOnlyText(actor) {
  const shop = catalog().find(c => c.id === 'artisanat');
  if (shop?.descriptions?.fr !== WORKSHOP_DESC.fr) return 'inchangé (texte du panel)';
  conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(KEYS_TEXT), actor, shop.id);
  return 'description';
}
/** #296 — la Scierie a un four à charbon : son texte le dit, sauf s'il a été réécrit au panel. Dans la transaction de la décision. */
const KILN_TEXT = { fr: 'Fait des planches, du charbon et une carriole pour les récoltes longues.', en: 'Makes planks, coal and a cart for long gathering trips.', nl: 'Maakt planken, steenkool en een kar voor lange verzameltochten.', es: 'Hace tablones, carbón y una carreta para recolecciones largas.' };
function kilnText(actor) {
  const mine = catalog().find(c => c.id === 'scierie');
  if (!mine || mine.descriptions?.fr !== DEFAULT_CATALOG.find(c => c.id === 'scierie').descriptions.fr) return 'inchangé (texte du panel)';
  conn().prepare("UPDATE village_catalog SET descriptions = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(JSON.stringify(KILN_TEXT), actor, mine.id);
  return 'description';
}
/**
 * #199, 2e lot (GO du propriétaire du 27/12/2026) : pièces et fragments des extensions réduits, dernière valeur répétée. Seulement si le barème en
 * place est encore celui du 21/12. Les parcelles acquises et les chantiers payés ne sont ni refacturés ni remboursés.
 */
const PARCEL_COSTS_DECISION = { id: 'issue199-parcel-costs-2026-12-27', configKey: 'village_parcel_costs',
  note: 'GO du propriétaire du 27/12/2026 (#199, arbitrage coût) : extensions à 25 k/50 k/100 k/200 k/500 k/800 k/1,2 M/2 M pièces et 0/0/0/1/1/1/2/2 fragments, '
    + 'dernière valeur répétée ; matériaux, conditions et durées inchangés, aucun remboursement',
  apply: d => {
    const s = settings(), from = { parcelCoins: s.parcelCoins, parcelFragments: s.parcelFragments };
    if (JSON.stringify(from) !== JSON.stringify({ parcelCoins: GO_PARCEL_COINS, parcelFragments: GO_PARCEL_FRAGMENTS })) return { parcelCosts: 'inchangé (réglé au panel)' };
    const to = { parcelCoins: PROPOSED_PARCEL_COINS, parcelFragments: PROPOSED_PARCEL_FRAGMENTS };
    updateSettings(to, { actor: `décision ${d.id}` });
    return { from, to };
  } };
const applyParcelWorks = () => applyOwnerDecisions([PARCEL_WORKS_DECISION, PARCEL_COSTS_DECISION]);

/**
 * #258 : niveaux de maison 3 à 10 et parcelles 14 à 49, AJOUTÉS à la suite des lignes en place (jamais réécrites). Chaque table n'est prolongée que si elle a encore
 * sa longueur d'origine : une table déjà allongée ou vidée au panel est laissée telle quelle. Aucun niveau, terrain, chantier ni stock de joueur modifié.
 */
const HOUSE_LEVELS_DECISION = { id: 'issue258-house-levels-2026-12-30', configKey: 'village_house_levels',
  note: 'GO du propriétaire du 30/12/2026 (#258, P0) : maison jusqu\'au niveau 10 et 49 parcelles aménageables au lieu de 13 ; niveaux, rangs, coûts et durées existants inchangés',
  apply: d => {
    const actor = `décision ${d.id}`, out = {}, s = settings(), house = catalog().find(c => c.kind === 'house'), rows = house ? levels(house.id) : [];
    if (rows.length === 2 && rows[1].effects.maxRing <= HOUSE_LEVELS_258[0].effects.maxRing) {
      saveLevels(house.id, { levels: [...rows, ...HOUSE_LEVELS_258] }, { actor });
      out.house = `niveaux 3 à ${HOUSE_LEVELS_258.at(-1).level}`;
    } else out.house = 'inchangé (réglé au panel)';
    const base = s.parcelRanks.length, coins = s.parcelCoins;
    if (base === 12 && s.maxParcels === 13 && coins.length >= 1 && coins.length <= base) {
      const to = { parcelRanks: [...s.parcelRanks, ...Parcels.RANKS_258], maxParcels: 1 + base + Parcels.RANKS_258.length,
        parcelCoins: [...coins, ...Array(base - coins.length).fill(coins.at(-1)), ...Parcels.COINS_258] };   // la dernière valeur se répétait : écrite en clair
      updateSettings(to, { actor });
      out.parcels = { from: s.maxParcels, to: to.maxParcels };
    } else out.parcels = 'inchangé (réglé au panel)';
    return out;
  } };
const applyHouseLevels = () => applyOwnerDecisions([HOUSE_LEVELS_DECISION]);

/**
 * #297 : la Fonderie en place reçoit ses lignes parallèles et ses niveaux 6 et suivants. Coûts, durées et minutes gagnées des niveaux existants inchangés ; un stock réglé au
 * panel n'est jamais baissé. Table déjà allongée ou raccourcie au panel : lignes seulement. Camp et Scierie n'avaient aucune table : insérée par init().
 */
const FOUNDRY_LINES_DECISION = { id: 'issue297-foundry-lines-2027-01-02', configKey: 'village_levels_fonderie',
  note: 'GO du propriétaire du 02/01/2027 (#297) : Fonderie à une ligne de fonte par niveau, jusqu\'au niveau maximal de la maison ; lots, lingots et niveaux acquis inchangés',
  apply: d => {
    const old = levels('fonderie').map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects })), fresh = l => FOUNDRY_LEVELS.find(x => x.level === l)?.effects;
    if (!old.length) return { fonderie: 'absente' };
    const rows = old.map((x, i) => ({ ...x, effects: { slots: x.level, ...x.effects, stock: x.effects.stock === FOUNDRY_STOCK_203[i] ? fresh(x.level).stock : x.effects.stock } }));
    const more = rows.length === FOUNDRY_STOCK_203.length ? FOUNDRY_LEVELS.slice(rows.length).map(x => ({ ...x, effects: { ...x.effects, stock: Math.max(x.effects.stock, rows.at(-1).effects.stock), savedMin: Math.max(x.effects.savedMin, rows.at(-1).effects.savedMin) } })) : [];
    saveLevels('fonderie', { levels: [...rows, ...more] }, { actor: `décision ${d.id}` });
    return { fonderie: `lignes 1 à ${rows.length + more.length}`, added: more.length };
  } };
const applyFoundryLines = () => applyOwnerDecisions([FOUNDRY_LINES_DECISION]);

/** Barème des extensions validé le 21/12 (#136, GO du propriétaire) : la dernière valeur se répète (rangs 9–12 = 5 M / 5). */
const GO_PARCEL_COINS = [50_000, 100_000, 200_000, 400_000, 1_250_000, 2_000_000, 3_000_000, 5_000_000];
const GO_PARCEL_FRAGMENTS = [0, 0, 1, 1, 2, 3, 4, 5];
const GO_MAX_PARCELS = 13;   // origine + couronnes 1 (4) et 2 (8)

/**
 * Activation du 21/12 (une fois, jamais rejouée après un OFF du panel) : réglages des extensions, maison niv. 2 et
 * couronnes, Forge constructible + branches Pierre/Charbon ouvertes au barème recommandé. Préserve les acquis : aucune
 * parcelle, aucun bâtiment, aucun niveau ni travail de joueur n'est modifié ; seules les tables de réglages changent.
 * Un statut « hidden » de la Forge (masquée volontairement dans le panel) est respecté.
 */
function _activateEconomy(d) {
  const actor = `décision ${d.id}`;
  const out = {};
  updateSettings({ parcelCoins: GO_PARCEL_COINS, parcelFragments: GO_PARCEL_FRAGMENTS, maxParcels: GO_MAX_PARCELS }, { actor });
  out.settings = { parcelCoins: GO_PARCEL_COINS, parcelFragments: GO_PARCEL_FRAGMENTS, maxParcels: GO_MAX_PARCELS };
  const house = catalog().find(c => c.kind === 'house');
  if (house) {
    saveLevels(house.id, { levels: HOUSE_RING_LEVELS, mode: 'on' }, { actor });
    out[house.id] = 'niv. 2 = 500 000 + 60/40/20, 2 h ; couronnes actives';
  }
  const f = _forgeType();
  if (f) {
    if (f.status === 'soon') {
      conn().prepare("UPDATE village_catalog SET status = 'active', updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(actor, f.id);
      _audit('catalog_update', { id: f.id, from: { status: 'soon' }, to: { status: 'active' }, decision: d.id }, actor);
    }
    // Barème recommandé du 20/12 (+1 à +5) ; le mode des branches est celui de la Forge (partagé).
    for (const tk of FORGE_TRACKS) saveLevels(`${f.id}.${tk.id}`, { levels: _forgeTable(tk.material, tk.material === 'pierre' ? 'charbon' : 'pierre') }, { actor });
    saveLevels(`${f.id}.${FORGE_TRACKS[0].id}`, { mode: 'on' }, { actor });
    out[f.id] = `${f.status === 'hidden' ? 'masquée (panel), ' : 'constructible, '}branches ${FORGE_TRACKS.map(t => t.id).join('/')} +1 à +5 ouvertes`;
  }
  return out;
}

/**
 * Remplace UNE fois l'ancienne table « extensions maximum » de la maison par la règle des couronnes (niv. 1 → 1,
 * niv. 2 → 2), en gardant la recette et la durée du niveau 2 déjà réglées. Table de réglages seulement : aucun niveau
 * de joueur n'est modifié (personne n'a pu dépasser le niveau 1 : niveaux inactifs). Rien si le panel a déjà mis
 * une table en couronnes.
 */
function _migrateHouseRings(d) {
  const t = catalog().find(c => c.kind === 'house');
  if (!t) return { house: 'absente' };
  const rows = levels(t.id);
  if (rows.length && rows.every(r => Number.isSafeInteger(r.effects?.maxRing))) return { [t.id]: 'déjà en couronnes' };
  const l2 = rows.find(r => r.level === 2);
  const next = HOUSE_RING_LEVELS.map(r => (r.level === 2 && l2 ? { ...r, recipe: l2.recipe, durationSec: l2.durationSec || r.durationSec } : r));
  conn().prepare('DELETE FROM village_levels WHERE type = ?').run(t.id);
  const ins = conn().prepare('INSERT INTO village_levels (type, level, recipe, duration_sec, effects, updated_by) VALUES (?, ?, ?, ?, ?, ?)');
  for (const r of next) ins.run(t.id, r.level, JSON.stringify(_normRecipe(r.recipe)), r.durationSec, JSON.stringify(r.effects), `décision ${d.id}`);
  conn().prepare('UPDATE village_catalog SET levels_version = levels_version + 1 WHERE id = ?').run(t.id);
  _audit('levels', { type: t.id, from: { levels: rows.map(r => ({ level: r.level, effects: r.effects })) }, to: { levels: next.map(r => ({ level: r.level, effects: r.effects })) }, decision: d.id }, `décision ${d.id}`);
  return { [t.id]: `couronnes 1/2 (mode ${t.levelsMode} inchangé)`, removedLevels: rows.filter(r => r.level > 2).map(r => r.level) };
}

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const done = (typeof d.apply === 'function' ? d.apply : OWNER_DECISIONS[0].apply)(d);   // défaut : ouverture publique du village
        _audit('owner_decision', { id: d.id, done }, `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, d.configKey || 'village', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[village] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[village] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

// ── Réglages et catalogue ──────────────────────────────────────────────────────

function _normRecipe(r) {
  const o = r && typeof r === 'object' ? r : {};
  const mats = {};
  for (const [k, v] of Object.entries(o.materials || {})) if (Number(v) > 0) mats[k] = Number(v);
  return { coins: Number(o.coins) || 0, gems: Number(o.gems) || 0, fragments: Number(o.fragments) || 0, materials: mats };
}

function settings() {
  const r = conn().prepare('SELECT * FROM village_settings WHERE id = 1').get();
  if (!r) return { ...DEFAULT_SETTINGS, workSlots: 1, levelsPilots: [], parcelFragments: [], parcelCoins: [], parcelRanks: [], forgeTiersMode: 'off', houseCap: 1, updatedAt: null, updatedBy: null };
  return { parcelSize: r.parcel_size, gridParcels: r.grid_parcels, maxParcels: r.max_parcels, parcelGrowth: r.parcel_growth, longPressMs: r.long_press_ms,
    landRecipe: _normRecipe(_json(r.land_recipe, {})), parcelRecipe: _normRecipe(_json(r.parcel_recipe, {})),
    workSlots: Number.isSafeInteger(r.work_slots) && r.work_slots > 0 ? r.work_slots : 1,
    levelsPilots: (_json(r.levels_pilots, []) || []).filter(Number.isSafeInteger),
    parcelFragments: _fragList(_json(r.parcel_fragments, [])),
    parcelCoins: _coinList(_json(r.parcel_coins, [])),
    parcelRanks: _json(r.parcel_ranks, []) || [],
    forgeTiersMode: LEVEL_MODES.includes(r.forge_tiers_mode) ? r.forge_tiers_mode : 'off',
    houseCap: r.house_cap === 0 ? 0 : 1,
    updatedAt: r.updated_at, updatedBy: r.updated_by };
}
const _coinList = v => (Array.isArray(v) ? v.filter(n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_COINS).slice(0, MAX_RANKS) : []);
const _fragList = v => (Array.isArray(v) ? v.filter(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000).slice(0, MAX_RANKS) : []);

function _catRow(r) {
  return { id: r.id, kind: r.kind, w: r.w, h: r.h, maxCount: r.max_count, status: r.status, sort: r.sort, icon: r.icon, color: r.color, image: r.image,
    names: _json(r.names, {}), descriptions: _json(r.descriptions, {}), recipe: _normRecipe(_json(r.recipe, {})), meta: _json(r.meta, null),
    levelsMode: LEVEL_MODES.includes(r.levels_mode) ? r.levels_mode : 'off', levelsVersion: Number.isSafeInteger(r.levels_version) ? r.levels_version : 1, updatedAt: r.updated_at, updatedBy: r.updated_by };
}
function catalog({ includeHidden = true } = {}) {
  return conn().prepare('SELECT * FROM village_catalog ORDER BY sort, id').all().map(_catRow).filter(c => includeHidden || c.status !== 'hidden');
}
const _type = id => { const r = conn().prepare('SELECT * FROM village_catalog WHERE id = ?').get(String(id ?? '')); return r ? _catRow(r) : null; };

/** Recette validée pour le panel (refus explicite des valeurs invalides). */
function _checkRecipe(v, label) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new VillageError(400, `${label} : recette invalide.`, 'bad_recipe');
  const intIn = (x, max, name) => {
    const n = x === undefined || x === null || x === '' ? 0 : Number(x);
    if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new VillageError(400, `${label} : ${name} doit être un entier entre 0 et ${max}.`, 'bad_recipe');
    return n;
  };
  const out = { coins: intIn(v.coins, MAX_COINS, 'pièces'), gems: intIn(v.gems, MAX_SMALL, 'gemmes'), fragments: intIn(v.fragments, MAX_SMALL, 'fragments'), materials: {} };
  const mats = v.materials ?? {};
  if (typeof mats !== 'object' || Array.isArray(mats)) throw new VillageError(400, `${label} : matériaux invalides.`, 'bad_recipe');
  const known = monuments.resources();   // minage + sources enregistrées (aucune aujourd'hui) — pas d'enum figée
  for (const [k, q] of Object.entries(mats)) {
    if (!known.has(k)) throw new VillageError(400, `${label} : « ${String(k).slice(0, 40)} » n'est pas une ressource de l'inventaire.`, 'bad_material');
    const n = intIn(q, MAX_MAT_QTY, k);
    if (n > 0) out.materials[k] = n;
  }
  if (Object.keys(out.materials).length > MAX_MATS) throw new VillageError(400, `${label} : ${MAX_MATS} matériaux au plus.`, 'bad_recipe');
  return out;
}

/** Barème par rang (#199). Une ressource fabriquée est toujours admise : si elle devient infabricable, son équivalent brut est demandé. */
function _checkRanks(list) {
  if (!Array.isArray(list) || list.length > MAX_RANKS) throw new VillageError(400, `Extensions : ${MAX_RANKS} rangs au plus.`, 'bad_setting');
  let floor = 1;   // #258 : un rang ne demande jamais une maison plus basse que le précédent, sinon le terrain possible par niveau serait faux
  return list.map((x, i) => {
    const label = `Extension ${i + 1}`, mats = x?.materials;
    if (!mats || typeof mats !== 'object' || Array.isArray(mats)) throw new VillageError(400, `${label} : matériaux invalides.`, 'bad_recipe');
    const raw = {}, crafted = {};
    for (const [k, q] of Object.entries(mats)) (Parcels.CRAFTED.includes(k) ? crafted : raw)[k] = Number(q);
    for (const [k, q] of Object.entries(crafted)) if (!Number.isSafeInteger(q) || q < 0 || q > MAX_MAT_QTY) throw new VillageError(400, `${label} : quantité de ${k} invalide.`, 'bad_recipe');
    const materials = { ..._checkRecipe({ materials: raw }, label).materials, ...Object.fromEntries(Object.entries(crafted).filter(([, q]) => q > 0)) };
    const durationSec = Number(x.durationSec ?? 0), houseLevel = Number(x.houseLevel ?? 1);
    if (!Number.isSafeInteger(durationSec) || durationSec < 0 || durationSec > MAX_WORK_SEC) throw new VillageError(400, `${label} : durée entre 0 et ${MAX_WORK_SEC} s.`, 'bad_setting');
    if (!Number.isSafeInteger(houseLevel) || houseLevel < 1 || houseLevel > MAX_LEVEL) throw new VillageError(400, `${label} : niveau de maison entre 1 et ${MAX_LEVEL}.`, 'bad_setting');
    if (houseLevel < floor) throw new VillageError(400, `${label} : niveau de maison au moins ${floor}, comme l'extension précédente.`, 'bad_setting');
    floor = houseLevel;
    return { materials, durationSec, houseLevel };
  });
}

const _realVillages = () => conn().prepare("SELECT COUNT(*) n FROM village_plots WHERE scope = 'real'").get().n;

/** Comptes pilotes des niveaux : pseudos ou ID → ID stables (refus d'un compte inconnu). */
function _resolvePilots(list) {
  const arr = Array.isArray(list) ? list : String(list ?? '').split(/[,;\s]+/);
  const out = [];
  for (const raw of arr) {
    const v = String(raw ?? '').trim();
    if (!v) continue;
    const u = /^\d+$/.test(v) ? db.getUserById(Number(v)) : db.getUserByUsername(v);
    if (!u) throw new VillageError(400, `Compte pilote inconnu : « ${v.slice(0, 40)} ».`, 'bad_pilot');
    if (!out.includes(u.id)) out.push(u.id);
  }
  if (out.length > MAX_PILOTS) throw new VillageError(400, `${MAX_PILOTS} comptes pilotes au plus.`, 'bad_pilot');
  return out;
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  return db.runTransaction(() => {
    const next = { ...before };
    const int = (k, min, max) => {
      if (input[k] === undefined) return;
      const v = Number(input[k]);
      if (!Number.isSafeInteger(v) || v < min || v > max) throw new VillageError(400, `${k} : entier entre ${min} et ${max}.`, 'bad_setting');
      next[k] = v;
    };
    int('parcelSize', 2, 8); int('gridParcels', 3, 15); int('maxParcels', 1, 225); int('longPressMs', 300, 3000); int('workSlots', 1, 5); int('houseCap', 0, 1);
    if (input.levelsPilots !== undefined) next.levelsPilots = _resolvePilots(input.levelsPilots);
    if (input.forgeTiersMode !== undefined) {
      if (!LEVEL_MODES.includes(input.forgeTiersMode)) throw new VillageError(400, 'Paliers de la Forge : off, pilot ou on.', 'bad_setting');
      next.forgeTiersMode = input.forgeTiersMode;
    }
    if (input.parcelFragments !== undefined) {
      const raw = typeof input.parcelFragments === 'string' ? input.parcelFragments.split(/[\s,;]+/).filter(Boolean).map(Number) : input.parcelFragments;
      if (!Array.isArray(raw) || raw.length > MAX_RANKS || !raw.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000)) {
        throw new VillageError(400, 'Fragments d\'extension : liste d\'entiers de 0 à 1000 (un par extension), ex. « 1, 1, 2 ».', 'bad_setting');
      }
      next.parcelFragments = raw;
    }
    if (input.parcelCoins !== undefined) {
      // Pièces par rang d'extension (« 100000, 200000 » ou « 100 000 ; 1,25 M » refusé : entiers seulement, espaces fines
      // ou insécables tolérées DANS un nombre). La dernière valeur se répète ; vide = pièces × croissance (barème actuel).
      const raw = typeof input.parcelCoins === 'string'
        ? input.parcelCoins.split(/[,;\n]+/).map(x => x.replace(/[\s\u00a0\u202f_.]/g, '')).filter(Boolean).map(Number) : input.parcelCoins;
      if (!Array.isArray(raw) || raw.length > MAX_RANKS || !raw.every(n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_COINS)) {
        throw new VillageError(400, `Pièces par extension : liste d'entiers de 0 à ${MAX_COINS} (un par extension), ex. « 100000, 200000 ».`, 'bad_setting');
      }
      next.parcelCoins = raw;
    }
    if (input.parcelRanks !== undefined) next.parcelRanks = _checkRanks(input.parcelRanks);
    if (input.parcelGrowth !== undefined) {
      const v = Number(input.parcelGrowth);
      if (!Number.isFinite(v) || v < 1 || v > 5) throw new VillageError(400, 'parcelGrowth : entre 1 et 5.', 'bad_setting');
      next.parcelGrowth = Math.round(v * 100) / 100;
    }
    if (next.gridParcels % 2 === 0) throw new VillageError(400, 'gridParcels doit être impair (parcelle de départ au centre).', 'bad_setting');
    if ((next.parcelSize !== before.parcelSize || next.gridParcels !== before.gridParcels) && _realVillages() > 0) {
      throw new VillageError(409, 'Taille des parcelles et de la grille verrouillées : des joueurs possèdent déjà un terrain.', 'geometry_locked');
    }
    if (input.landRecipe !== undefined) next.landRecipe = _checkRecipe(input.landRecipe, 'Terrain initial');
    if (input.parcelRecipe !== undefined) next.parcelRecipe = _checkRecipe(input.parcelRecipe, 'Extension');
    const changes = {};
    for (const k of ['parcelSize', 'gridParcels', 'maxParcels', 'parcelGrowth', 'longPressMs', 'landRecipe', 'parcelRecipe', 'workSlots', 'levelsPilots', 'parcelFragments', 'parcelCoins', 'parcelRanks', 'forgeTiersMode', 'houseCap']) {
      if (JSON.stringify(next[k]) !== JSON.stringify(before[k])) changes[k] = { from: before[k], to: next[k] };
    }
    if (Object.keys(changes).length) {
      conn().prepare(`UPDATE village_settings SET parcel_size = ?, grid_parcels = ?, max_parcels = ?, parcel_growth = ?, long_press_ms = ?, land_recipe = ?,
          parcel_recipe = ?, work_slots = ?, levels_pilots = ?, parcel_fragments = ?, parcel_coins = ?, parcel_ranks = ?, forge_tiers_mode = ?, house_cap = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1`)
        .run(next.parcelSize, next.gridParcels, next.maxParcels, next.parcelGrowth, next.longPressMs, JSON.stringify(next.landRecipe), JSON.stringify(next.parcelRecipe),
          next.workSlots, JSON.stringify(next.levelsPilots), JSON.stringify(next.parcelFragments), JSON.stringify(next.parcelCoins), JSON.stringify(next.parcelRanks), next.forgeTiersMode, next.houseCap, actor);
      _audit('settings', changes, actor);
    }
    return { changed: Object.keys(changes).length > 0, changes };
  });
}

/** Ajoute (bouton « Ajouter ») ou modifie un type de bâtiment. L'empreinte d'un type déjà construit est verrouillée. */
function saveCatalogItem(id, input = {}, { actor = 'admin' } = {}) {
  const key = String(id ?? '');
  if (!ID_RE.test(key)) throw new VillageError(400, 'Identifiant : minuscules, chiffres et _ (2 à 32).', 'bad_id');
  const old = _type(key);
  return db.runTransaction(() => {
    const v = { ...(old ?? { kind: 'other', w: 2, h: 2, maxCount: 0, status: 'hidden', sort: 100, icon: '🏗️', color: '#888888', image: null, names: {}, descriptions: {}, recipe: _normRecipe({}), meta: null }) };
    if (input.kind !== undefined) { if (!KINDS.includes(input.kind)) throw new VillageError(400, 'Type inconnu.', 'bad_kind'); v.kind = input.kind; }
    for (const k of ['w', 'h']) if (input[k] !== undefined) {
      const n = Number(input[k]);
      if (!Number.isSafeInteger(n) || n < 1 || n > MAX_FOOT) throw new VillageError(400, `Empreinte : 1 à ${MAX_FOOT} cases.`, 'bad_footprint');
      v[k] = n;
    }
    if (input.maxCount !== undefined) { const n = Number(input.maxCount); if (!Number.isSafeInteger(n) || n < 0 || n > 99) throw new VillageError(400, 'Nombre maximum : 0 (illimité) à 99.', 'bad_max'); v.maxCount = n; }
    if (input.status !== undefined) { if (!STATUSES.includes(input.status)) throw new VillageError(400, 'Statut inconnu.', 'bad_status'); if (RETIRED.has(key) && input.status !== 'hidden') throw new VillageError(409, 'Bâtiment retiré du jeu : il reste masqué.', 'retired'); v.status = input.status; }
    if (input.sort !== undefined) { const n = Number(input.sort); if (!Number.isSafeInteger(n) || n < 0 || n > 9999) throw new VillageError(400, 'Ordre invalide.', 'bad_sort'); v.sort = n; }
    if (input.icon !== undefined) { const s = String(input.icon ?? '').trim(); if (!s || [...s].length > 4) throw new VillageError(400, 'Pictogramme : 1 à 4 caractères.', 'bad_icon'); v.icon = s; }
    if (input.color !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(String(input.color))) throw new VillageError(400, 'Couleur : #rrggbb.', 'bad_color'); v.color = String(input.color); }
    if (input.image !== undefined) {
      const s = input.image == null ? '' : String(input.image).trim();
      if (s && !/^\/[A-Za-z0-9/_.-]{1,200}\.(png|webp|svg|jpg)$/.test(s)) throw new VillageError(400, 'Image : chemin d\'un fichier existant du jeu (/…png|webp|svg|jpg) ou vide.', 'bad_image');
      v.image = s || null;
    }
    for (const f of ['names', 'descriptions']) if (input[f] !== undefined) {
      const o = input[f] && typeof input[f] === 'object' ? input[f] : {};
      const t = {};
      for (const l of LANGS) { const s = String(o[l] ?? '').trim(); if (s.length > (f === 'names' ? 60 : 280)) throw new VillageError(400, `${f}.${l} trop long.`, 'bad_text'); if (s) t[l] = s; }
      v[f] = t;
    }
    if (!v.names.fr) throw new VillageError(400, 'Nom français obligatoire.', 'bad_text');
    if (input.recipe !== undefined) v.recipe = _checkRecipe(input.recipe, `Recette de ${key}`);
    if (v.kind === 'house') {
      v.maxCount = 1;
      const st = settings();
      if (v.w > st.parcelSize || v.h > st.parcelSize) throw new VillageError(400, `La maison doit tenir dans une parcelle (${st.parcelSize}×${st.parcelSize}).`, 'bad_footprint');
      const other = conn().prepare("SELECT id FROM village_catalog WHERE kind = 'house' AND id != ? AND status != 'hidden'").get(key);
      if (other && v.status !== 'hidden') throw new VillageError(409, `Une seule maison principale active (déjà : ${other.id}).`, 'house_exists');
    }
    if (old && (old.w !== v.w || old.h !== v.h || old.kind !== v.kind)) {
      const used = conn().prepare("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?").get(key).n;
      if (used > 0) throw new VillageError(409, `Empreinte et type verrouillés : ${used} bâtiment(s) déjà construit(s).`, 'footprint_locked');
    }
    conn().prepare(`INSERT INTO village_catalog (id, kind, w, h, max_count, status, sort, icon, color, image, names, descriptions, recipe, meta, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, w = excluded.w, h = excluded.h, max_count = excluded.max_count, status = excluded.status,
        sort = excluded.sort, icon = excluded.icon, color = excluded.color, image = excluded.image, names = excluded.names, descriptions = excluded.descriptions,
        recipe = excluded.recipe, updated_at = datetime('now'), updated_by = excluded.updated_by`)
      .run(key, v.kind, v.w, v.h, v.maxCount, v.status, v.sort, v.icon, v.color, v.image, JSON.stringify(v.names), JSON.stringify(v.descriptions), JSON.stringify(v.recipe),
        v.meta ? JSON.stringify(v.meta) : null, actor);
    _audit(old ? 'catalog_update' : 'catalog_add', { id: key, from: old ? { ...old, updatedAt: undefined } : null, to: { ...v, updatedAt: undefined } }, actor);
    return _type(key);
  });
}

// ── Niveaux et travaux : infrastructure commune à tous les bâtiments (#136, 18/12) ─────────────

let _nowFn = () => Date.now();
const _now = () => _nowFn();
/** Tests : horloge injectable (travaux hors ligne). */
function _setNow(fn) { _nowFn = typeof fn === 'function' ? fn : () => Date.now(); }

/** Table des niveaux d'un type, triée (niveau 1 = construction : seuls ses effets comptent). */
const levels = type => viewCache.once(`village.levels:${type}`, () => _readLevels(type));   // #140
function _readLevels(type) {
  return conn().prepare('SELECT * FROM village_levels WHERE type = ? ORDER BY level').all(String(type ?? ''))
    .map(r => ({ level: r.level, recipe: _normRecipe(_json(r.recipe, {})), durationSec: r.duration_sec, effects: _json(r.effects, {}) || {},
      updatedAt: r.updated_at, updatedBy: r.updated_by }));
}

/** Effets au niveau `lvl` : ligne exacte, sinon la plus haute ligne ≤ lvl (un niveau acquis ne se perd jamais). */
function _effectsAt(rows, lvl) {
  let best = null;
  for (const r of rows) if (r.level <= lvl && (!best || r.level > best.level)) best = r;
  return best ? best.effects : null;
}

/** Effets du niveau acquis d'un type (#216), même améliorations fermées : un niveau payé garde son effet. */
const effectsAt = (type, lvl) => _effectsAt(levels(type), lvl);

/** Les niveaux d'un type sont-ils actifs pour ce compte ? off = personne, pilot = comptes listés, on = tous. */
function _levelsOn(t, userId, st = settings()) {
  if (!t) return false;
  if (t.levelsMode === 'on') return true;
  if (t.levelsMode === 'pilot') return st.levelsPilots.includes(userId);
  return false;
}

/** Paliers du bâtiment Forge (#180) ouverts pour ce compte ? Interrupteur propre, indépendant des branches (#136). */
function _tiersOn(userId, st = settings()) {
  if (st.forgeTiersMode === 'on') return true;
  if (st.forgeTiersMode === 'pilot') return st.levelsPilots.includes(userId);
  return false;
}
/**
 * Niveaux d'un BÂTIMENT actifs : la Forge suit ses paliers (son `levels_mode` est l'interrupteur des branches #136) ; un type en
 * recette (#183) suit aussi l'accès de sa fonctionnalité (fermée : niveau acquis gardé, plus d'amélioration).
 */
function _bLevelsOn(t, userId, st = settings()) {
  if (t && _testKinds.has(t.kind) && _effectiveStatus(t, userId) === 'hidden') return false;
  return t && t.kind === 'forge' ? _tiersOn(userId, st) : _levelsOn(t, userId, st);
}

function _checkEffects(kind, eff, label) {
  const schema = LEVEL_EFFECTS[kind] || {};
  const o = eff && typeof eff === 'object' && !Array.isArray(eff) ? eff : {};
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    const sc = schema[k];
    if (!sc) throw new VillageError(400, `${label} : effet « ${String(k).slice(0, 30)} » non prévu pour ce type.`, 'bad_effect');
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < sc.min || n > sc.max) throw new VillageError(400, `${label} : ${sc.label} entre ${sc.min} et ${sc.max}.`, 'bad_effect');
    out[k] = n;
  }
  for (const k of Object.keys(schema)) if (out[k] === undefined) throw new VillageError(400, `${label} : ${schema[k].label} manquant.`, 'bad_effect');
  return out;
}

/**
 * Panel : table des niveaux d'un type et son mode (off / pilot / on). Niveaux contigus de 1 à N (≤ MAX_LEVEL). Pour la
 * maison, extensions maximum croissantes et ≤ maxParcels − 1. Remplacer la table ne retire JAMAIS un niveau acquis :
 * un joueur au-dessus du dernier niveau défini garde son niveau et les effets de la plus haute ligne.
 */
function saveLevels(type, input = {}, { actor = 'admin' } = {}) {
  const tr = _trackOf(type);
  const t = tr ? tr.forge : _type(type);
  if (!t) throw new VillageError(404, 'Type de bâtiment inconnu.', 'not_found');
  const tableId = tr ? tr.type : t.id;
  const effKind = tr ? 'forge_track' : t.kind;
  // Bâtiment Forge (#180) : son mode est celui des PALIERS (réglage du village), pas celui des branches
  const tiers = !tr && t.kind === 'forge';
  const curMode = tiers ? settings().forgeTiersMode : t.levelsMode;
  const before = { mode: curMode, levels: levels(tableId).map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects })) };
  return db.runTransaction(() => {
    let rows = null;
    if (input.levels !== undefined) {
      if (!Array.isArray(input.levels) || input.levels.length < 1 || input.levels.length > MAX_LEVEL) {
        throw new VillageError(400, `Niveaux : 1 à ${MAX_LEVEL} lignes.`, 'bad_levels');
      }
      rows = input.levels.map((r, i) => {
        const level = Number(r?.level);
        if (level !== i + 1) throw new VillageError(400, 'Niveaux contigus attendus : 1, 2, 3…', 'bad_levels');
        const label = `Niveau ${level}`;
        const durationSec = r.durationSec === undefined || r.durationSec === '' ? 0 : Number(r.durationSec);
        if (!Number.isSafeInteger(durationSec) || durationSec < 0 || durationSec > MAX_WORK_SEC) throw new VillageError(400, `${label} : durée entre 0 et ${MAX_WORK_SEC} s.`, 'bad_levels');
        // Bâtiment : niveau 1 = construction (recette du catalogue). Branche de Forge : niveau 1 = première amélioration payée.
        const recipe = level === 1 && !tr ? _normRecipe({}) : _checkRecipe(r.recipe ?? {}, label);
        if (tr && durationSec < 1) throw new VillageError(400, `${label} : durée d'au moins 1 s (travaux de forge).`, 'bad_levels');
        return { level, recipe, durationSec: level === 1 && !tr ? 0 : durationSec, effects: _checkEffects(effKind, r.effects, label) };
      });
      const keys = Object.keys(LEVEL_EFFECTS[effKind] ?? {});
      for (const key of keys) {
        for (let i = 1; i < rows.length; i++) {
          if (rows[i].effects[key] < rows[i - 1].effects[key]) throw new VillageError(400, `${LEVEL_EFFECTS[effKind][key].label} : croissant d'un niveau à l'autre.`, 'bad_levels');
        }
      }
    }
    let mode = curMode;
    if (input.mode !== undefined) {
      if (!LEVEL_MODES.includes(input.mode)) throw new VillageError(400, 'Mode : off, pilot ou on.', 'bad_mode');
      mode = input.mode;
    }
    const nLevels = rows ? rows.length : before.levels.length;
    if (mode !== 'off' && nLevels < (tr ? 1 : 2)) throw new VillageError(409, 'Au moins 2 niveaux avant d\'activer.', 'bad_levels');
    if (rows) {
      conn().prepare('DELETE FROM village_levels WHERE type = ?').run(tableId);   // table de réglages (pas une donnée joueur)
      const ins = conn().prepare('INSERT INTO village_levels (type, level, recipe, duration_sec, effects, updated_by) VALUES (?, ?, ?, ?, ?, ?)');
      for (const r of rows) ins.run(tableId, r.level, JSON.stringify(r.recipe), r.durationSec, JSON.stringify(r.effects), actor);
      const same = JSON.stringify(rows.map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }))) === JSON.stringify(before.levels);
      if (!same) conn().prepare('UPDATE village_catalog SET levels_version = levels_version + 1 WHERE id = ?').run(t.id);
    }
    if (mode !== curMode && tiers) conn().prepare("UPDATE village_settings SET forge_tiers_mode = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(mode, actor);
    else if (mode !== curMode) conn().prepare("UPDATE village_catalog SET levels_mode = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ?").run(mode, actor, t.id);
    const after = { mode, levels: rows ?? before.levels };
    const changed = JSON.stringify(after) !== JSON.stringify(before);
    if (changed) _audit('levels', { type: tableId, from: before, to: after }, actor);
    return { changed, type: tableId, mode, levels: levels(tableId), levelsVersion: _type(t.id).levelsVersion };
  });
}

/** Type de la Forge dans le catalogue (le premier de genre « forge »), ou null. */
function _forgeType() {
  const r = conn().prepare("SELECT * FROM village_catalog WHERE kind = 'forge' ORDER BY sort, id LIMIT 1").get();
  return r ? _catRow(r) : null;
}
/** « forge.pierre » → { forge, track, type } si c'est une branche connue de la Forge, sinon null. */
function _trackOf(type) {
  const m = /^([a-z][a-z0-9_]{1,31})\.([a-z][a-z0-9_]{1,31})$/.exec(String(type ?? ''));
  if (!m) return null;
  const forge = _type(m[1]);
  const track = forgeTracks().find(x => x.id === m[2]);
  return forge && forge.kind === 'forge' && track ? { forge, track, type: `${forge.id}.${track.id}` } : null;
}
function _tracks(scope, userId) {
  return new Map(conn().prepare('SELECT * FROM village_tracks WHERE scope = ? AND user_id = ?').all(scope, userId).map(r => [r.track, r]));
}

/** Travaux de forge terminés → niveau de branche appliqué (même règle que les bâtiments, idempotent). */
function _settleTracks(scope, userId, now) {
  const due = conn().prepare('SELECT * FROM village_tracks WHERE scope = ? AND user_id = ? AND work_ends_ms IS NOT NULL AND work_ends_ms <= ?').all(scope, userId, now);
  let n = 0;
  for (const w of due) {
    const r = conn().prepare(`UPDATE village_tracks SET level = work_target, work_target = NULL, work_started_ms = NULL, work_ends_ms = NULL, work_request = NULL,
      work_version = NULL, updated_at = datetime('now') WHERE scope = ? AND user_id = ? AND track = ? AND work_ends_ms IS NOT NULL AND work_ends_ms <= ? AND work_target > level`)
      .run(scope, userId, w.track, now);
    if (!r.changes) continue;
    n++;
    const rev = conn().prepare('SELECT rev FROM village_plots WHERE scope = ? AND user_id = ?').get(scope, userId)?.rev ?? 0;
    const payload = { track: w.track, from: w.level, to: w.work_target, endsAt: w.work_ends_ms, levelsVersion: w.work_version ?? null };
    conn().prepare('INSERT OR IGNORE INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)')
      .run(scope, userId, 'forge_done', `done-${w.work_request || w.track}-${w.work_target}`, JSON.stringify(payload), JSON.stringify({ level: w.work_target }), rev);
    if (scope === 'real') db.logUserEvent(userId, 'village_forge_done', payload);
  }
  return n;
}

/** Aménagements terminés (#199, #233) → chaque parcelle attribuée une seule fois : le chantier disparaît dans la même transaction. */
function _settleParcels(scope, userId, now) {
  const c = conn(), due = c.prepare('SELECT * FROM village_parcel_sites WHERE scope = ? AND user_id = ? AND ends_ms <= ? ORDER BY ends_ms, rank').all(scope, userId, now);
  for (const w of due) {
    for (const t of ['village_parcel_works', 'village_parcel_works_more']) c.prepare(`DELETE FROM ${t} WHERE scope = ? AND user_id = ? AND request_id = ?`).run(scope, userId, w.request_id);
    // Déjà possédée : seulement si la même parcelle a été rachetée pendant un retour arrière du code. Tracé au journal, jamais bloquant.
    const own = c.prepare('SELECT ordinal FROM village_parcels WHERE scope = ? AND user_id = ? AND px = ? AND py = ?').get(scope, userId, w.px, w.py);
    const ordinal = own?.ordinal ?? c.prepare('SELECT MAX(ordinal) m FROM village_parcels WHERE scope = ? AND user_id = ?').get(scope, userId).m + 1;
    if (!own) c.prepare('INSERT INTO village_parcels (scope, user_id, px, py, ordinal, seed) VALUES (?, ?, ?, ?, ?, ?)').run(scope, userId, w.px, w.py, ordinal, _newSeed());
    const rev = c.prepare('SELECT rev FROM village_plots WHERE scope = ? AND user_id = ?').get(scope, userId)?.rev ?? 0;
    const payload = { px: w.px, py: w.py, index: w.rank, endsAt: w.ends_ms, ...(own ? { alreadyOwned: true } : {}) };
    c.prepare('INSERT INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)')
      .run(scope, userId, 'parcel_done', `done-${w.request_id}`, JSON.stringify(payload), JSON.stringify({ parcel: { px: w.px, py: w.py, ordinal } }), rev);
    if (scope === 'real') db.logUserEvent(userId, 'village_parcel_done', payload);
  }
  return due.length;
}

/**
 * Travaux terminés → niveau appliqué (hors ligne : l'heure de fin est en base, le serveur conclut à la lecture ou
 * à la prochaine action). Idempotent ; ne change pas la révision (aucun effet sur le placement). Journal : une
 * ligne `upgrade_done` par chantier (clé dérivée de la clé d'origine : jamais deux fois).
 */
const _beforeSettle = [];
/** Module qui doit lire un chantier terminé AVANT qu'il soit appliqué (#203 : la fonte accélère à l'heure exacte du nouveau niveau). */
function registerBeforeSettle(fn) { if (!_beforeSettle.includes(fn)) _beforeSettle.push(fn); }
function _settle(scope, userId) {
  const now = _now();
  for (const fn of _beforeSettle) fn(scope, userId, now);
  const due = conn().prepare('SELECT * FROM village_buildings WHERE scope = ? AND user_id = ? AND work_ends_ms IS NOT NULL AND work_ends_ms <= ?').all(scope, userId, now);
  const dueT = conn().prepare('SELECT 1 FROM village_tracks WHERE scope = ? AND user_id = ? AND work_ends_ms IS NOT NULL AND work_ends_ms <= ? LIMIT 1').get(scope, userId, now);
  const dueP = conn().prepare('SELECT 1 FROM village_parcel_sites WHERE scope = ? AND user_id = ? AND ends_ms <= ? LIMIT 1').get(scope, userId, now);
  if (!due.length && !dueT && !dueP) return 0;
  return db.runTransaction(() => {
    let n = (dueT ? _settleTracks(scope, userId, now) : 0) + (dueP ? _settleParcels(scope, userId, now) : 0);
    for (const b of due) {
      const r = conn().prepare(`UPDATE village_buildings SET level = work_target, work_target = NULL, work_started_ms = NULL, work_ends_ms = NULL, work_request = NULL, work_version = NULL
        WHERE id = ? AND work_ends_ms IS NOT NULL AND work_ends_ms <= ? AND work_target > level`).run(b.id, now);
      if (!r.changes) continue;
      n++;
      const rev = conn().prepare('SELECT rev FROM village_plots WHERE scope = ? AND user_id = ?').get(scope, userId)?.rev ?? 0;
      const payload = { buildingId: b.id, type: b.type, from: b.level, to: b.work_target, endsAt: b.work_ends_ms, levelsVersion: b.work_version ?? null };
      conn().prepare('INSERT OR IGNORE INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)')
        .run(scope, userId, 'upgrade_done', `done-${b.work_request || b.id}-${b.work_target}`, JSON.stringify(payload), JSON.stringify({ level: b.work_target }), rev);
      if (scope === 'real') db.logUserEvent(userId, 'village_upgrade_done', payload);
    }
    return n;
  });
}

/**
 * #297 — niveau de maison qui manque pour porter ce bâtiment au niveau `level` ; null = rien ne manque. Règle commune : niveau demandé ≤ niveau ACHEVÉ de la maison (une
 * maison en travaux garde son niveau actuel). Ne vise que la prochaine amélioration : niveaux acquis et travaux en cours intacts. Hors règle : la maison, un bâtiment de
 * recette, les améliorations par matériau de la Forge, et tout le monde quand les niveaux de la maison sont fermés ou la règle coupée au panel (`houseCap`).
 */
function _houseNeed(state, userId, st, b, level) {
  const house = state.buildings.find(v => v.kind === 'house');
  if (!st.houseCap || !house || b.kind === 'house' || b.test || !_levelsOn(_type(house.type), userId, st)) return null;
  return level > house.level ? level : null;
}
/** Maison : niveau effectif, extensions possédées, plafond (null = pas de plafond : niveaux inactifs). */
function _houseInfo(state, userId, st = settings()) {
  const house = state.buildings.find(b => b.kind === 'house');
  if (!house) return null;
  const t = _type(house.type);
  const on = _levelsOn(t, userId, st);
  const rows = on ? levels(house.type) : [];
  const eff = on ? _effectsAt(rows, house.level) : null;
  // Couronne maximale (règle du 19/12). Ancienne table « extensions maximum » : aucune limite (null) en attendant la
  // décision de migration (appliquée une fois au démarrage).
  const maxRing = eff && Number.isSafeInteger(eff.maxRing) ? eff.maxRing : null;
  const extensions = Math.max(0, state.parcels.length - 1);
  const split = _lands(state, st, maxRing);
  const needFor = ring => { const r = rows.find(x => x.level > house.level && (x.effects.maxRing ?? -1) >= ring); return r ? r.level : null; };
  const locked = split.locked.map(p => ({ px: p.px, py: p.py, ring: p.ring, needLevel: needFor(p.ring) }));
  const minLocked = locked.length ? Math.min(...locked.map(p => p.ring)) : null;
  return { buildingId: house.id, type: house.type, level: house.level, levelsOn: on, maxRing, extensions, open: split.open, locked,
    needLevel: minLocked != null ? needFor(minLocked) : null,
    capReached: split.capReached, works: _siteInfo(state, house.level, rows),
    lands: { owned: state.parcels.length, reserved: state.parcelWorks.length, max: Parcels.capacity(st, { level: on ? house.level : Infinity, maxRing, top: rows.at(-1)?.level }) } };
}
/** Terrain possible à chaque niveau de la maison (#258), pour la fiche, la carte et le panel. */
const _landCaps = (st, rows) => new Map(rows.map(r => [r.level, Parcels.capacity(st, { level: r.level, maxRing: r.effects.maxRing ?? null, top: rows.at(-1).level })]));
/**
 * Aménagements de parcelles en même temps = niveau ACQUIS de la maison (#233, décision du propriétaire du 29/12/2026) : une amélioration en cours ne compte
 * pas encore. Formule unique, sans niveau maximum. Des chantiers lancés avant cette règle peuvent dépasser `max` : ils se terminent, aucun autre ne part.
 * `needLevel` = premier niveau existant qui rouvrirait une place ; null = attendre la fin d'un chantier.
 */
const siteSlots = level => Math.max(1, level);
function _siteInfo(state, level, rows) {
  const active = state.parcelWorks.length, max = siteSlots(level);
  return { active, max, full: active >= max, needLevel: rows.find(r => r.level > level && siteSlots(r.level) > active)?.level ?? null };
}
/** Parcelles voisines : `open` à aménager maintenant, `locked` au-delà de la maison. Une parcelle en travaux (#233) est réservée, mais n'ouvre encore aucune voisine. */
function _lands(state, st, maxRing) {
  const site = new Set(state.parcelWorks.map(w => `${w.px},${w.py}`)), { open, locked } = Grid.splitByRing(state.parcels, st.gridParcels, maxRing);
  const free = open.filter(p => !site.has(`${p.px},${p.py}`));
  // Plafond de la maison : plus rien à ouvrir, même une fois les travaux en cours terminés
  const capReached = maxRing !== null && !free.length && locked.length > 0 && !Grid.splitByRing([...state.parcels, ...state.parcelWorks], st.gridParcels, maxRing).open.length;
  return { open: free, locked, capReached };
}

// ── Accès ────────────────────────────────────────────────────────────────────────

/**
 * Portes par type de bâtiment (#135) : l'incubateur ne se construit pour de vrai que si les créatures sont publiques
 * pour ce compte. Ailleurs il reste affiché « bientôt », quel que soit son statut du panel (sauf « hidden »).
 */
const _kindGates = new Map();
function registerKindGate(kind, fn) {
  if (!KINDS.includes(kind) || typeof fn !== 'function') throw new Error(`registerKindGate : type invalide (${kind})`);
  _kindGates.set(kind, fn);
}
/** Bâtiment OFFERT à ce compte (#203 : Fonderie d'un propriétaire de Forge) : `fn(contexte)` rend la raison, ou null = prix du catalogue. */
const _offers = new Map();
function registerBuildOffer(kind, fn) { _offers.set(kind, fn); }
/** Bâtiment qui en demande un autre déjà posé (#295 : un autel, l'atelier de son métier) : `fn(type)` rend le type demandé, ou null. */
const _needs = new Map();
function registerBuildNeed(kind, fn) { _needs.set(kind, fn); }
const _needOf = (t, state) => { const n = _needs.get(t.kind)?.(t.id); return n && !state.buildings.some(b => b.type === n) ? n : null; };
const FREE_RECIPE = { coins: 0, gems: 0, fragments: 0, materials: {} };
const _offerOf = (t, scope, userId, state) => _offers.get(t.kind)?.({ scope, userId, state, type: t.id }) ?? null;
/** Occupation du sol par une autre fonctionnalité (#171 : cultures) : rectangles de cases interdits aux bâtiments. */
const _occupancy = [];
function registerOccupancy(fn) { if (!_occupancy.includes(fn)) _occupancy.push(fn); }
const _occupied = (scope, userId, st) => _occupancy.flatMap(fn => fn(scope, userId, st));
/**
 * Type de bâtiment en RECETTE (#172 : puits) : « hidden » pour tout compte où `open` est faux (aucun indice), constructible
 * sinon — coût affiché mais jamais débité, bâtiment marqué `state = 'test'` (retiré avec le bac à sable de sa fonctionnalité).
 * `isTest` faux (#182, fonctionnalité devenue publique) : bâtiment ordinaire, payé. `speed` (#183) : diviseur de la durée des
 * améliorations d'un bâtiment de test, elles aussi jamais débitées.
 */
const _testKinds = new Map();
function registerTestKind(kind, open, isTest = () => true, speed = () => 1) { _testKinds.set(kind, { open, isTest, speed }); }
const _isTestKind = kind => _testKinds.has(kind) && _testKinds.get(kind).isTest();
/** Amélioration d'un bâtiment de TEST : gratuite et accélérée. Durée réelle sinon. */
const _freeUpgrade = b => !!b.test && _isTestKind(b.kind);
const _workSec = (b, sec) => (_freeUpgrade(b) && sec > 0 ? Math.max(1, Math.ceil(sec / Math.max(1, _testKinds.get(b.kind).speed()))) : sec);
/** Chantiers qui occupent une place pour ce bâtiment : un chantier de test ne bloque jamais un chantier réel, et inversement. */
const _working = (buildings, b) => buildings.filter(v => v.work && !!v.test === !!b.test).length;
function _effectiveStatus(t, userId) {
  if (RETIRED.has(t.id)) return 'hidden';
  if (_testKinds.has(t.kind)) {
    let open = false;
    try { open = !!_testKinds.get(t.kind).open(userId); } catch (_) { open = false; }
    return open ? t.status : 'hidden';
  }
  const gate = _kindGates.get(t.kind);
  if (!gate || t.status === 'hidden') return t.status;
  let ok = false;
  try { ok = !!gate(userId); } catch (_) { ok = false; }
  return ok ? 'active' : 'soon';
}
/** Disponibilité effective d'un type pour ce compte (#178, lecture seule) : statut, bâtiment en recette, niveaux ouverts à tous. */
function availability(t, userId) {
  const st = settings();
  return { status: _effectiveStatus(t, userId), test: _isTestKind(t.kind), levelsOpen: (t.kind === 'forge' ? st.forgeTiersMode : t.levelsMode) === 'on' };
}
/** Bâtiment constructible pour de vrai par ce compte (statut effectif « active ») — points « nouveau » (#164). */
function buildingActive(typeId, userId) {
  const t = _type(typeId);
  return !!t && _effectiveStatus(t, userId) === 'active';
}

/** Village réel seulement si inventaire ET village sont publics pour ce compte ; sinon bac à sable (stock de TEST). */
function access(userId) {
  const inv = previews.access(INV_KEY, userId);
  const vil = previews.access(KEY, userId);
  if (!inv.allowed || !vil.allowed) return null;
  const sandbox = inv.sandbox || vil.sandbox;
  return { scope: sandbox ? 'sandbox' : 'real', stockKey: sandbox ? (inv.sandbox ? INV_KEY : KEY) : INV_KEY };
}
function _must(userId) {
  const a = access(userId);
  if (!a) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

// ── État d'un village ────────────────────────────────────────────────────────────

function _state(scope, userId) {
  const plot = conn().prepare('SELECT * FROM village_plots WHERE scope = ? AND user_id = ?').get(scope, userId) ?? null;
  const parcels = plot ? conn().prepare('SELECT px, py, ordinal, acquired_at FROM village_parcels WHERE scope = ? AND user_id = ? ORDER BY ordinal').all(scope, userId)
    .map(r => ({ px: r.px, py: r.py, ordinal: r.ordinal, at: r.acquired_at })) : [];
  const buildings = plot ? conn().prepare('SELECT * FROM village_buildings WHERE scope = ? AND user_id = ? ORDER BY id').all(scope, userId)
    .map(r => ({ id: r.id, type: r.type, x: r.x, y: r.y, w: r.w, h: r.h, level: r.level, test: r.state === 'test', builtAt: r.built_at, buildCutMs: r.build_cut_ms || 0, movedAt: r.moved_at,
      work: r.work_ends_ms != null ? { target: r.work_target, startedAt: r.work_started_ms, endsAt: r.work_ends_ms } : null })) : [];
  const kinds = new Map(conn().prepare('SELECT id, kind FROM village_catalog').all().map(r => [r.id, r.kind]));
  for (const b of buildings) b.kind = kinds.get(b.type) ?? (MParts.idOf(b.type) ? 'monument' : 'other');   // #210 : monument mérité, hors catalogue
  const parcelWorks = plot ? conn().prepare('SELECT * FROM village_parcel_sites WHERE scope = ? AND user_id = ? ORDER BY ends_ms, rank').all(scope, userId)
    .map(w => ({ px: w.px, py: w.py, index: w.rank, startedAt: w.started_ms, endsAt: w.ends_ms })) : [];   // #199, #233 : la prochaine fin d'abord
  const hasHouse = buildings.some(b => b.kind === 'house');
  const stage = !plot ? 'none' : hasHouse ? 'developing' : 'house_required';
  return { plot, rev: plot?.rev ?? 0, parcels, parcelWorks, buildings, stage };
}

/** #200 : existe-t-il UN emplacement valable pour ce type (mêmes règles que `build`) ? Une recherche par empreinte, pas par bâtiment. */
function _roomFor(scope, userId, state, st) {
  const taken = _occupied(scope, userId, st), seen = new Map();
  return t => {
    const k = `${t.w}x${t.h}${t.kind === 'house' ? 'h' : ''}`;
    if (!seen.has(k)) seen.set(k, !!Grid.firstFreeSpot(st, state, { w: t.w, h: t.h, kind: t.kind }, taken));
    return seen.get(k);
  };
}

/** #210 : même contrôle de place que `build`, pour le monument personnel. */
const checkSpot = (userId, scope, state, st, cand) => Grid.checkBuild(st, state, cand, _occupied(scope, userId, st));

/** Ressources du joueur : matériaux (inventaire réel ou de TEST) et, en réel, pièces/gemmes/fragments de la sauvegarde. */
function _have(scope, userId, stockKey) {
  const materials = monuments.stockOf(scope, userId, stockKey);
  if (scope !== 'real') return { coins: null, gems: null, fragments: null, materials, sandbox: true };
  const save = db.getUserSave(userId);
  let data = null;
  try { data = save ? JSON.parse(save.data) : null; } catch (_) { data = null; }
  if (!data || typeof data !== 'object') return { coins: 0, gems: 0, fragments: 0, materials, noSave: true };
  return { coins: Wallet.read(data).cents / 100, gems: _int(data.gems), fragments: _int(data.relicFragments), materials };
}
const _int = v => (Number.isSafeInteger(v) && v > 0 ? v : 0);

/** En bac à sable, les monnaies ne sont ni lues ni débitées : seules les lignes de matériaux comptent. */
function _cmp(recipe, have) {
  if (have.sandbox) {
    const r = Grid.compare({ coins: 0, gems: 0, fragments: 0, materials: recipe.materials }, have);
    return { ...r, testCurrencies: { coins: recipe.coins, gems: recipe.gems, fragments: recipe.fragments } };
  }
  return Grid.compare(recipe, have);
}

/** Noms et visuels des ressources fabriquées en circulation (lingot, planche, bois) : hors catalogue des blocs, donc inconnues du client. */
function _craftedInfo() {
  const all = monuments.resources();
  return Object.fromEntries([...Parcels.CRAFTED, 'bois', 'roseau'].filter(id => all.has(id)).map(id => { const r = all.get(id); return [id, { names: r.names, image: r.image }]; }));
}

function nextParcelRecipe(st, count) {
  const n = Math.max(1, count);   // count = nombre d'extensions déjà achetées + 1
  const r = Grid.scaleRecipe(st.parcelRecipe, n, st.parcelGrowth);
  // Pièces par rang (#136, 20/12) : remplacent les pièces × croissance ; matériaux inchangés (toujours × croissance).
  // Prix de la PROCHAINE extension seulement : les parcelles acquises ne sont jamais refacturées.
  const co = st.parcelCoins || [];
  if (co.length) r.coins = co[Math.min(n, co.length) - 1];
  // Fragments modestes par rang d'extension (GO du 19/12, issuecomment-7867645104) : AJOUTÉS à la recette, jamais
  // multipliés par la croissance ; au-delà de la liste, la dernière valeur ; liste vide = aucun (réglage du panel).
  const fr = st.parcelFragments || [];
  if (fr.length) r.fragments += fr[Math.min(n, fr.length) - 1];
  return r;
}

/**
 * Chaîne de fabrication d'une ressource (#199) pour CE compte : null = impossible (atelier ou recette fermés, bois introuvable), sinon l'atelier et
 * les bâtiments encore à construire. Ouverture réelle seulement : un stock de TEST n'entre jamais dans une extension réelle.
 */
function _chain(userId, state, stock) {
  const type = kind => catalog().find(c => c.kind === kind && _effectiveStatus(c, userId) === 'active');
  const works = kind => state.buildings.some(b => b.kind === kind && !b.test);
  return (item, qty) => {
    try {
      const mod = require(item === 'lingot_fer' ? './smelting' : './chestKeys');
      // #203 : la fonte se fait à la Fonderie, ou à la Forge tant que la Fonderie n'est pas posée
      const kind = item !== 'lingot_fer' ? (require('./sawmill').open(userId) ? 'sawmill' : mod.KIND) : works('foundry') || (!works('forge') && type('foundry')) ? 'foundry' : 'forge';
      const x = mod.settings().recipes[item], t = type(kind), built = works(kind), needs = [];
      if (mod.scopeOf(userId, 'real') !== 'real' || !x.enabled || (!built && !t)) return null;
      if (!built) needs.push({ type: t.id, w: t.w, h: t.h });
      if (item !== 'lingot_fer' && (stock.bois ?? 0) < x.materials.bois * Math.max(0, qty - (stock[item] ?? 0))) {   // bois : expédition d'un Digling
        const src = require('./creatures').woodSource(userId);
        if (!src.open) return null;
        if (!src.creature && !state.buildings.some(b => b.type === src.incubator)) {
          const i = catalog().find(c => c.id === src.incubator && _effectiveStatus(c, userId) === 'active');
          if (!i) return null;
          needs.push({ type: i.id, w: i.w, h: i.h });
        }
      }
      return { type: built ? state.buildings.find(b => b.kind === kind && !b.test).type : t.id, built, needs };
    } catch (_) { return null; }   // module fermé ou absent : équivalent brut
  };
}

/**
 * Prochaine extension d'un village (#199) : recette, durée et condition de maison du rang, telles que ce joueur les paiera. null = aucune autre.
 * Sans barème par rang (réglage vide) : ancienne recette × progression, achat immédiat. Rang = parcelles acquises + en travaux (#233) : chaque
 * chantier lancé fait payer le rang suivant, et l'ordre des fins ne change aucun prix.
 */
function _nextParcel(scope, userId, state, st, house, stock, chain = scope === 'real' ? _chain(userId, state, stock) : () => null) {
  const index = state.parcels.length + state.parcelWorks.length;
  if (index >= st.maxParcels) return null;
  const recipe = nextParcelRecipe(st, index), ranks = st.parcelRanks;
  let durationSec = 0, houseLevel = 1, crafted = [], replaced = [];
  if (ranks.length) {
    const r = ranks[index - 1];
    if (!r) return null;
    const x = Parcels.resolve(r.materials, { st, state, stock, chain });
    recipe.materials = x.materials; crafted = x.crafted; replaced = x.replaced; durationSec = r.durationSec;
    // Condition de maison seulement si les niveaux sont ouverts et que ce niveau existe : jamais une exigence impossible
    if (house && house.levelsOn && r.houseLevel > 1) houseLevel = Math.min(r.houseLevel, Math.max(house.level, ...levels(house.type).map(l => l.level)));
  }
  const out = { index, recipe, durationSec, houseLevel, crafted, replaced };
  return { ...out, version: Parcels.version(out) };
}

/**
 * COPIE du terrain réel (#203, essai de la Fonderie) : lecture seule, sans identifiant ni règlement des travaux. null = aucun village avec maison.
 * `taken` : cases prises par les cultures. La parcelle en travaux n'est pas encore acquise, comme pour une vraie construction.
 */
function landCopy(userId) {
  const a = access(userId), st = settings();
  if (!a || a.scope !== 'real') return null;
  const s = _state('real', userId);
  if (s.stage !== 'developing') return null;
  return { parcels: s.parcels.map(p => ({ px: p.px, py: p.py, ordinal: p.ordinal })), taken: _occupied('real', userId, st).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h })),
    buildings: s.buildings.map(b => ({ type: b.type, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h, level: b.level })) };
}

// ── Village vu par un ami, chantiers aidables (#247) ─────────────────────────────

/** Noms publics d'un type de bâtiment ou d'un monument mérité. */
function namesOf(type) {
  const id = MParts.idOf(type);
  return (id != null ? monuments.getMonument(id)?.names : _type(type)?.names) ?? null;
}
const SITE_KEY = { upgrade: b => `u${b.id}-${b.work.target}-${b.work.startedAt}`, parcel: w => `p${w.px}-${w.py}-${w.startedAt}` };
const _realState = userId => { const a = access(userId); if (!a || a.scope !== 'real') return null; const s = _state('real', userId); return s.plot ? s : null; };
/**
 * Chantiers du village réel, lecture seule : amélioration de bâtiment, extension, construction qui dure (camp). Bâtiments de recette exclus, branches de Forge
 * aussi (bonus de dégâts, pas un chantier). `key` désigne CE chantier : un autre lancé au même endroit a une autre clé. null = pas de village réel.
 */
function worksOf(userId) {
  const s = _realState(userId);
  if (!s) return null;
  const out = [];
  for (const b of s.buildings) {
    if (b.test) continue;
    const at = { type: b.type, buildingKind: b.kind, buildingId: b.id };
    if (b.work) out.push({ key: SITE_KEY.upgrade(b), kind: 'upgrade', ...at, level: b.work.target, startedAt: b.work.startedAt, endsAt: b.work.endsAt });
    const site = b.kind === 'training' ? require('./training').siteOf(b) : null;
    if (site) out.push({ key: `c${b.id}-${site.startedAt}`, kind: 'build', ...at, level: b.level, startedAt: site.startedAt, endsAt: site.endsAt });
  }
  for (const w of s.parcelWorks) out.push({ key: SITE_KEY.parcel(w), kind: 'parcel', type: null, px: w.px, py: w.py, level: w.index, startedAt: w.startedAt, endsAt: w.endsAt });
  return out.sort((a, b) => a.endsAt - b.endsAt);
}
/** Carte montrée à un ami : terrain et bâtiments seulement. Rien n'est écrit : un chantier échu apparaît terminé. */
function visitView(userId, now = _now()) {
  const s = _realState(userId), st = settings();
  if (!s) return null;
  const done = s.parcelWorks.filter(w => w.endsAt <= now), art = new Map(MParts.rewards(userId).map(r => [MParts.typeOf(r.monumentId), r]));
  return { parcelSize: st.parcelSize, gridParcels: st.gridParcels, parcels: [...s.parcels, ...done].map(p => ({ px: p.px, py: p.py })), sites: s.parcelWorks.filter(w => w.endsAt > now).map(w => ({ px: w.px, py: w.py })),
    buildings: s.buildings.filter(b => !b.test).map(b => ({ type: b.type, kind: b.kind, names: namesOf(b.type), icon: _type(b.type)?.icon ?? art.get(b.type)?.icon ?? null, image: art.get(b.type)?.image ?? null,
      x: b.x, y: b.y, w: b.w, h: b.h, level: b.work && b.work.endsAt <= now ? b.work.target : b.level, working: !!b.work && b.work.endsAt > now })) };
}
/**
 * Avance l'échéance d'UN chantier en cours de `cutMs`, jamais avant maintenant. Coût, niveau visé et début inchangés. À appeler dans une transaction.
 * @returns {number|null} nouvelle échéance ; null si ce chantier n'est plus en cours.
 */
function shorten(userId, key, cutMs, now = _now()) {
  const w = (worksOf(userId) ?? []).find(x => x.key === key);
  if (!w || w.endsAt <= now || !(cutMs > 0)) return null;
  const end = Math.max(now, w.startedAt + 1, w.endsAt - Math.floor(cutMs)), run = (sql, ...a) => conn().prepare(sql).run(...a).changes;
  let n = 0;
  if (w.kind === 'upgrade') n = run("UPDATE village_buildings SET work_ends_ms = ? WHERE id = ? AND scope = 'real' AND user_id = ? AND work_ends_ms = ?", end, w.buildingId, userId, w.endsAt);
  else if (w.kind === 'build') n = run("UPDATE village_buildings SET build_cut_ms = build_cut_ms + ? WHERE id = ? AND scope = 'real' AND user_id = ?", w.endsAt - end, w.buildingId, userId);
  else for (const t of ['village_parcel_works', 'village_parcel_works_more']) n += run(`UPDATE ${t} SET ends_ms = ? WHERE scope = 'real' AND user_id = ? AND px = ? AND py = ? AND ends_ms = ?`, end, userId, w.px, w.py, w.endsAt);
  if (n !== 1) throw new Error(`chantier ${key} modifié pendant l'aide`);
  return end;
}

/** Vue joueur complète : chantiers finis d'abord, puis lecture seule, réglages et catalogues lus une seule fois (#140, mesure de charge). */
function playerView(userId) {
  const a = _must(userId), st = settings();
  _settle(a.scope, userId);
  return viewCache.during(() => _playerView(userId, a, st));
}
function _playerView(userId, a, st) {
  const s = _state(a.scope, userId);
  const house = _houseInfo(s, userId, st);
  const now = _now();
  const have = _have(a.scope, userId, a.stockKey);
  const counts = {};
  for (const b of s.buildings) counts[b.type] = (counts[b.type] ?? 0) + 1;
  // Type masqué pour ce compte : absent du catalogue, sauf s'il en possède déjà un (nom et visuel conservés, plus constructible)
  const shown = c => { const e = _effectiveStatus(c, userId); return e === 'hidden' && counts[c.id] ? 'soon' : e; };
  const cat = catalog({ includeHidden: false }).filter(c => shown(c) !== 'hidden');
  const next = _nextParcel(a.scope, userId, s, st, house, have.materials);
  const capBlocked = !!(house && house.capReached);
  const typeCache = new Map(cat.map(c => [c.id, c]));
  const working = s.buildings.filter(b => b.work).length;
  const Friends = require('./friends'), saved = a.scope === 'real' ? (() => { try { return Friends.savedMap(userId); } catch (_) { return {}; } })() : {};   // #247 : temps gagné grâce aux amis, par chantier
  const _helped = k => (saved[k] ? { helpedMs: saved[k] } : {});
  const bView = b => {
    const t = typeCache.get(b.type) || _type(b.type);
    const on = _bLevelsOn(t, userId, st);
    const rows = on ? levels(b.type) : [];
    const caps = on && b.kind === 'house' ? _landCaps(st, rows) : null;   // #258
    const nx = on && !b.work ? rows.find(r => r.level === b.level + 1) : null;
    return { ...b, levelsOn: on, maxLevel: on ? Math.max(b.level, rows.length ? rows[rows.length - 1].level : 1) : null,
      effects: on ? _effectsAt(rows, b.level) : null,
      work: b.work ? { ...b.work, remainingSec: Math.max(0, Math.ceil((b.work.endsAt - now) / 1000)), ..._helped(SITE_KEY.upgrade(b)) } : null,
      next: nx ? { level: nx.level, recipe: nx.recipe, check: _cmp(nx.recipe, have), durationSec: _workSec(b, nx.durationSec), effects: nx.effects, version: t.levelsVersion,
        slotsFull: _working(s.buildings, b) >= st.workSlots, needHouse: _houseNeed(s, userId, st, b, nx.level), ...(_freeUpgrade(b) ? { free: true } : {}) } : null,
      table: on ? rows.map(r => ({ level: r.level, effects: r.effects, durationSec: r.durationSec, coins: r.recipe.coins, ...(caps ? { lands: caps.get(r.level) } : {}) })) : null,   // `coins` : prix des niveaux suivants (#276)
      // Niveaux inactifs : l'EFFET du prochain niveau seulement (règle validée), jamais coût ni durée non arbitrés
      // Forge (#180) : paliers fermés = rien d'annoncé sur l'écran (barème non arbitré, ni effet ni coût affichés)
      upcoming: on || (t && t.kind === 'forge') ? null : (u => (u ? { level: u.level, effects: u.effects } : null))(levels(b.type).find(r => r.level === b.level + 1)) };
  };
  const room = _roomFor(a.scope, userId, s, st);
  const recent = conn().prepare('SELECT id, kind, payload, cost, created_at FROM village_ops WHERE scope = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(a.scope, userId).map(r => ({ id: r.id, kind: r.kind, payload: _json(r.payload, null), cost: _json(r.cost, null), at: r.created_at }));
  return {
    scope: a.scope, sandbox: a.scope === 'sandbox', stage: s.stage, rev: s.rev,
    config: { parcelSize: st.parcelSize, gridParcels: st.gridParcels, maxParcels: st.maxParcels, longPressMs: st.longPressMs, firstParcel: Grid.firstParcel(st.gridParcels) },
    now, workSlots: st.workSlots, working,
    parcels: s.parcels, buildings: s.buildings.map(bView), house,
    friends: (() => { try { return a.scope === 'real' ? Friends.summary(userId) : null; } catch (_) { return null; } })(),   // #247 : bulle Amis, null = fermé
    parcelWorks: s.parcelWorks.map(w => ({ ...w, ..._helped(SITE_KEY.parcel(w)) })), parcelWork: s.parcelWorks[0] ?? null,   // `parcelWork` : pages restées ouvertes depuis #199
    retired: _retirable(a.scope, userId, s, st)?.items.length ?? 0,   // #218 : anciennes décorations à retirer (et rembourser) à l'ouverture
    buyable: s.stage === 'developing' && next ? (house ? house.open.map(p => ({ px: p.px, py: p.py, ring: p.ring })) : _lands(s, st, null).open.map(p => ({ px: p.px, py: p.py }))) : [],
    lockedParcels: s.stage === 'developing' && next && house ? house.locked : [],
    forge: _forgeView(a.scope, userId, s, have, st, now),
    yields: (() => { try { return require('./harvestYield').villageView(userId, a.scope); } catch (err) { console.error('[village] rendement', err.message); return null; } })(),   // #204 : null = fermé
    // #139 : pastille BÊTA / TEST de chaque atelier (null = aucune), identique pour tous les comptes
    modes: Object.fromEntries(['alchemy', 'crops', 'smelting', 'chest_keys', 'lithomancy', 'leather', 'training', 'foundry_building', 'farm', 'compost', 'orchard', 'climates', 'sawmill', 'mechanics', 'altars', 'charcoal'].map(k => [k, previews.playerMode(k, userId)])),
    alchemy: (() => { try { return require('./alchemy').villageView(userId, a.scope); } catch (_) { return null; } })(),   // #169
    crops: (() => { try { return require('./crops').villageView(userId, a.scope, s.buildings); } catch (_) { return null; } })(),   // #171 : null hors recette
    orchard: (() => { try { return a.scope === 'real' ? require('./orchard').villageView(userId) : null; } catch (err) { console.error('[village] verger', err.message); return null; } })(),   // #241 : null = fermé
    compost: (() => { try { return a.scope === 'real' ? require('./compost').villageView(userId) : null; } catch (err) { console.error('[village] composteur', err.message); return null; } })(),   // #239 : null = fermé
    magic: (() => { try { return a.scope === 'real' ? require('./magic').villageView(userId) : null; } catch (err) { console.error('[village] magie', err.message); return null; } })(),   // #263 : null = fermé ou fragment pas trouvé
    climate: (() => { try { return a.scope === 'real' ? require('./climate').view(userId, now) : null; } catch (err) { console.error('[village] climat', err.message); return null; } })(),   // #283 : bienfaits du jour, null = fermé
    pharmacy: (() => { try { return a.scope === 'real' ? require('./pharmacy').villageView(userId) : null; } catch (err) { console.error('[village] pharmacie', err.message); return null; } })(),   // #279 : null = fermée
    sawmill: (() => { try { return a.scope === 'real' ? require('./sawmill').villageView(userId) : null; } catch (err) { console.error('[village] scierie', err.message); return null; } })(),   // #281 : null = fermée
    mechanics: (() => { try { return a.scope === 'real' ? require('./mechanics').villageView(userId) : null; } catch (err) { console.error('[village] mécanique', err.message); return null; } })(),   // #287 : null = fermé
    charcoal: (() => { try { return a.scope === 'real' ? require('./charcoal').villageView(userId) : null; } catch (err) { console.error('[village] four à charbon', err.message); return null; } })(),   // #296 : null = fermé et aucun lot
    altars: (() => { try { return a.scope === 'real' ? require('./altars').villageView(userId, s.buildings) : null; } catch (err) { console.error('[village] autels', err.message); return null; } })(),   // #295 : null = fermé
    smelting: (() => { try { return require('./smelting').villageView(userId, a.scope, s.buildings, now); } catch (_) { return null; } })(),   // #181 : null = fonte fermée
    chestKeys: (() => { try { return require('./chestKeys').villageView(userId, a.scope, s.buildings); } catch (_) { return null; } })(),   // #182 : null = clés fermées
    lithomancy: (() => { try { return require('./lithomancy').villageView(userId, a.scope, s.buildings); } catch (_) { return null; } })(),   // #183 : null = sanctuaire fermé
    findable: (() => { try { return a.scope === 'real' ? require('./adventures').findable(userId) : null; } catch (_) { return null; } })(),   // #253 : ressources à aller chercher en expédition, null = Exploration fermée
    leather: (() => { try { return require('./leather').villageView(userId, a.scope === 'real' ? s.buildings : []); } catch (_) { return null; } })(),   // #213 : null = maroquinerie fermée
    training: (() => { try { return a.scope === 'real' ? require('./training').villageView(userId, s.buildings, now) : null; } catch (err) { console.error('[village] camp', err.message); return null; } })(),   // #214 : null = camp fermé
    forgeTrial: (() => { try { return require('./forgeTrial').villageView(userId, a.scope, now); } catch (_) { return null; } })(),   // #180 : null hors recette de la Forge v3
    incubations: a.scope !== 'real' ? [] : (() => { try { return require('./creatures').mapIncubations(userId, now); } catch (_) { return []; } })(),   // #191 : jauges de la carte
    land: s.stage === 'none' ? { recipe: st.landRecipe, check: _cmp(st.landRecipe, have) } : null,
    nextParcel: next ? { ...next, check: _cmp(next.recipe, have),
      blocked: house && house.level < next.houseLevel ? { reason: 'house_level', needLevel: next.houseLevel } : capBlocked ? { reason: 'house_level', maxRing: house.maxRing, needLevel: house.needLevel }
        : next.durationSec > 0 && house?.works.full ? { reason: 'parcel_works_full', ...house.works } : null } : null,
    catalog: cat.map(c => ({ ...c, offer: _offerOf(c, a.scope, userId, s) })).map(c => ({ id: c.id, kind: c.kind, w: c.w, h: c.h, maxCount: c.maxCount, status: shown(c), test: _isTestKind(c.kind), icon: c.icon, color: c.color, image: c.image,
      names: c.names, descriptions: c.descriptions, recipe: c.offer ? FREE_RECIPE : c.recipe, ...(c.offer ? { free: c.offer } : {}), ...(need => (need ? { need } : {}))(_needOf(c, s)), ...(c.kind === 'training' ? { buildSec: require('./training').buildSec() } : {}), built: counts[c.id] ?? 0, check: _cmp(c.offer ? FREE_RECIPE : c.recipe, have),
      ...(shown(c) === 'active' && s.stage !== 'none' && !(c.maxCount > 0 && (counts[c.id] ?? 0) >= c.maxCount) ? { room: room(c) } : {}) })),
    resources: _craftedInfo(),
    monuments: (() => { try { return MParts.summary(userId, { room: a.scope === 'real' && s.stage === 'developing' ? () => room({ w: MParts.FOOT, h: MParts.FOOT, kind: 'monument' }) : null }); } catch (err) { console.error('[village] monuments', err.message); return null; } })(),   // #210 : null = monuments fermés
    have: { coins: have.coins, gems: have.gems, fragments: have.fragments, materials: have.materials, noSave: !!have.noSave },
    recent,
  };
}

// ── Opérations (atomiques, idempotentes) ────────────────────────────────────────

/**
 * Débite une recette DANS la transaction en cours. Tout est vérifié avant le premier débit ; un manque lève
 * `missing` (aucun effet). Réel : matériaux de l'inventaire (journal « village »), pièces au centime (#113), gemmes et
 * fragments dans la sauvegarde (nouvelle révision) ; registre de gemmes (#49) débité aussi s'il est actif.
 * Bac à sable : stock de TEST seulement, aucune monnaie.
 */
function _pay(scope, userId, stockKey, recipe, req) {
  const have = _have(scope, userId, stockKey);
  const cmp = _cmp(recipe, have);
  if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: cmp.lines.filter(l => l.missing > 0) });
  const needsSave = scope === 'real' && (recipe.coins > 0 || recipe.gems > 0 || recipe.fragments > 0);
  let save = null, data = null;
  if (needsSave) {
    save = db.getUserSave(userId);
    if (!save) throw new VillageError(404, 'Sauvegarde introuvable. Joue d\'abord quelques blocs !', 'no_save');
    try { data = JSON.parse(save.data); } catch (_) { data = null; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new VillageError(500, 'Sauvegarde illisible.', 'bad_save');
  }
  for (const [it, q] of Object.entries(recipe.materials)) monuments.adjustStock(scope, userId, it, -q, { kind: 'village', ref: req, key: stockKey });
  const out = {};
  if (needsSave) {
    const w = Wallet.read(data);
    const cost = recipe.coins * 100;
    if (w.cents < cost) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: [{ res: 'coins', need: recipe.coins, have: w.cents / 100, missing: (cost - w.cents) / 100 }] });
    Wallet.write(data, w.cents - cost, w.sub);
    if (recipe.gems > 0) {
      data.gems = _int(data.gems) - recipe.gems;
      const gemLedger = require('./gemLedger');
      let ledgerMode = 'off';
      try { ledgerMode = gemLedger.getMode(); } catch (_) { ledgerMode = 'off'; }
      if (ledgerMode !== 'off') {
        try { gemLedger.spend(userId, recipe.gems, `village:${userId}:${req}`, { reason: 'village', details: { req } }); }
        catch (err) { if (err.code === 'insufficient' || err.code === 'no_account') throw new VillageError(409, 'Gemmes insuffisantes.', 'missing', { missing: [{ res: 'gems', need: recipe.gems, have: 0, missing: recipe.gems }] }); throw err; }
      }
    }
    if (recipe.fragments > 0) data.relicFragments = _int(data.relicFragments) - recipe.fragments;
    if (data.gems < 0 || data.relicFragments < 0) throw new VillageError(409, 'Ressources insuffisantes.', 'missing', { missing: [] });
    out.revision = db.upsertUserSave(userId, JSON.stringify(data)).version;
    out.coinsCents = w.cents - cost; out.gems = _int(data.gems); out.fragments = _int(data.relicFragments);
  }
  return out;
}

function _bump(scope, userId) {
  conn().prepare("UPDATE village_plots SET rev = rev + 1, updated_at = datetime('now') WHERE scope = ? AND user_id = ?").run(scope, userId);
  return conn().prepare('SELECT rev FROM village_plots WHERE scope = ? AND user_id = ?').get(scope, userId).rev;
}

/**
 * Cadre commun : accès, clé, main de jeu (opérations payantes réelles), doublon (même clé → même résultat, sans
 * second débit), révision attendue (vue périmée → refus), puis `fn` dans la transaction.
 */
function _op(userId, kind, body, { mayWrite = () => true, needsController = true } = {}, fn) {
  const { scope, stockKey } = _must(userId);
  const req = String(body?.requestId ?? '');
  if (!REQ_RE.test(req)) throw new VillageError(400, 'Clé de requête invalide.', 'bad_request_id');
  const expect = body?.expectRev;
  if (expect !== undefined && expect !== null && !Number.isSafeInteger(expect)) throw new VillageError(400, 'Révision invalide.', 'bad_rev');
  return db.runTransaction(() => {
    if (scope === 'real' && needsController && !mayWrite()) throw new VillageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM village_ops WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.kind !== kind) throw new VillageError(409, 'Clé de requête déjà utilisée pour une autre action.', 'request_reused');
      const save = scope === 'real' ? db.getUserSave(userId) : null;
      let wallet = null;
      if (save) { try { const d = JSON.parse(save.data); wallet = { coinsCents: Wallet.read(d).cents, gems: _int(d.gems), fragments: _int(d.relicFragments), revision: save.version }; } catch (_) { wallet = null; } }
      return { duplicate: true, sandbox: scope === 'sandbox', kind, result: _json(dup.result, null), cost: _json(dup.cost, null), rev: dup.rev_after, wallet };
    }
    _settle(scope, userId);
    const s = _state(scope, userId);
    if (expect != null && s.plot && expect !== s.rev) throw new VillageError(409, 'Ton village a changé sur un autre appareil : vue actualisée.', 'stale', { rev: s.rev });
    const { payload, cost, result, paid } = fn({ scope, stockKey, req, state: s, st: settings(), now: _now() });
    const rev = _bump(scope, userId);
    conn().prepare('INSERT INTO village_ops (scope, user_id, kind, request_id, payload, cost, result, rev_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, kind, req, JSON.stringify(payload ?? null), cost ? JSON.stringify(cost) : null, JSON.stringify(result ?? null), rev);
    if (scope === 'real') db.logUserEvent(userId, `village_${kind}`, { ...(payload ?? {}), cost: cost ?? null, rev });
    const wallet = paid && paid.revision ? { coinsCents: paid.coinsCents, gems: paid.gems, fragments: paid.fragments, revision: paid.revision } : null;
    return { duplicate: false, sandbox: scope === 'sandbox', kind, result, cost: cost ?? null, rev, wallet };
  });
}

/** Achat du premier terrain (une seule parcelle, au centre de la grille). */
function buyLand(userId, body = {}, opts = {}) {
  return _op(userId, 'land', body, opts, ({ scope, stockKey, req, state, st }) => {
    if (state.plot) throw new VillageError(409, 'Tu possèdes déjà ton terrain.', 'already_owned');
    const paid = _pay(scope, userId, stockKey, st.landRecipe, req);
    const f = Grid.firstParcel(st.gridParcels);
    conn().prepare('INSERT INTO village_plots (scope, user_id, rev) VALUES (?, ?, 0)').run(scope, userId);
    conn().prepare('INSERT INTO village_parcels (scope, user_id, px, py, ordinal, seed) VALUES (?, ?, ?, ?, 0, ?)').run(scope, userId, f.px, f.py, _newSeed());
    return { payload: { px: f.px, py: f.py }, cost: st.landRecipe, result: { parcel: f }, paid };
  });
}

/**
 * Extension : une parcelle adjacente, après la maison, dans la limite du nombre de parcelles. #199 : tout est vérifié puis débité au lancement ;
 * la parcelle n'est possédée (donc constructible, cultivable, voisine d'une autre) qu'à la fin des travaux. Ni accélération ni annulation.
 * #233 : autant de chantiers à la fois que le niveau acquis de la maison, chacun avec son rang, son prix et son échéance.
 * `version` = ce que le joueur avait sous les yeux : refus sans débit si le coût, la durée ou la condition a changé.
 */
function buyParcel(userId, body = {}, opts = {}) {
  const px = Number(body.px), py = Number(body.py);
  if (!Number.isSafeInteger(px) || !Number.isSafeInteger(py)) throw new VillageError(400, 'Parcelle invalide.', 'bad_parcel');
  return _op(userId, 'parcel', body, opts, ({ scope, stockKey, req, state, st, now }) => {
    if (!state.plot) throw new VillageError(409, 'Achète d\'abord ton terrain.', 'no_land');
    if (state.stage !== 'developing') throw new VillageError(409, 'Construis d\'abord ta maison principale.', 'house_required');
    const house = _houseInfo(state, userId, st);
    _checkParcel(state, st, house, px, py);
    const next = _nextParcel(scope, userId, state, st, house, monuments.stockOf(scope, userId, stockKey));
    _checkRank(next, house);
    _checkSites(next, house);
    const { index, recipe, durationSec } = next;   // 1 = première extension
    if (body.version !== undefined && body.version !== next.version) throw new VillageError(409, 'Le coût vient de changer : vérifie-le avant de confirmer.', 'recipe_changed');
    const paid = _pay(scope, userId, stockKey, recipe, req);
    if (durationSec <= 0) {
      conn().prepare('INSERT INTO village_parcels (scope, user_id, px, py, ordinal, seed) VALUES (?, ?, ?, ?, ?, ?)').run(scope, userId, px, py, index, _newSeed());
      return { payload: { px, py, index }, cost: recipe, result: { parcel: { px, py, ordinal: index } }, paid };
    }
    const endsAt = now + durationSec * 1000;
    const table = conn().prepare('SELECT 1 FROM village_parcel_works WHERE scope = ? AND user_id = ?').get(scope, userId) ? 'village_parcel_works_more' : 'village_parcel_works';   // #233
    conn().prepare(`INSERT INTO ${table} (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(scope, userId, px, py, index, now, endsAt, req);
    return { payload: { px, py, index, durationSec, endsAt, ...(next.replaced.length ? { replaced: next.replaced } : {}) }, cost: recipe, result: { work: { px, py, index, startedAt: now, endsAt } }, paid };
  });
}

/** Position d'une extension : libre, voisine du terrain possédé, permise par la maison ; possédées + en travaux dans la limite du village. */
function _checkParcel(state, st, house, px, py) {
  const work = state.parcelWorks.find(w => w.px === px && w.py === py);
  if (work) throw new VillageError(409, 'Cette parcelle est déjà en travaux.', 'parcel_busy', { endsAt: work.endsAt });
  if (state.parcels.length + state.parcelWorks.length >= st.maxParcels) throw new VillageError(409, 'Nombre maximum de parcelles atteint.', 'max_parcels');
  if (!Grid.isAdjacent(state.parcels, px, py, st.gridParcels)) throw new VillageError(409, 'Cette parcelle n\'est pas à côté de ton terrain.', 'not_adjacent');
  const lock = house && house.locked.find(p => p.px === px && p.py === py);
  if (lock) {
    throw new VillageError(409, lock.needLevel ? `Maison niveau ${lock.needLevel} nécessaire pour cette parcelle.` : 'Ta maison ne permet pas encore d\'acheter cette parcelle.',
      'house_level', { ring: lock.ring, maxRing: house.maxRing, needLevel: lock.needLevel });
  }
}
function _checkRank(next, house) {
  if (!next) throw new VillageError(409, 'Nombre maximum de parcelles atteint.', 'max_parcels');
  if (house && house.level < next.houseLevel) throw new VillageError(409, `Maison niveau ${next.houseLevel} nécessaire pour cette parcelle.`, 'house_level', { needLevel: next.houseLevel });
}
/** Place de travaux libre (#233), contrôlée dans la transaction du lancement. Achat immédiat (ancien barème) : aucun chantier, aucune place. */
function _checkSites(next, house) {
  if (!house || !(next.durationSec > 0) || !house.works.full) return;
  const { active, max, needLevel } = house.works;
  throw new VillageError(409, `Tous les emplacements de travaux sont occupés (${active}/${max}).`, 'parcel_works_full', { active, max, needLevel });
}
/**
 * Règles des extensions pour l'essai rapide (#233), sans compte ni écriture : ateliers supposés construits, maison au niveau `houseLevel`.
 * `state` = { parcels: [{ px, py, ordinal }], parcelWorks, houseLevel }.
 */
const parcelRules = {
  house(state, st) {
    const type = catalog().find(c => c.kind === 'house')?.id, rows = levels(type), level = state.houseLevel, maxRing = _effectsAt(rows, level)?.maxRing ?? null;
    return { type, level, levelsOn: rows.length > 0, maxRing, ..._lands(state, st, maxRing), works: _siteInfo(state, level, rows) };
  },
  next: (state, st, house, stock) => _nextParcel('trial', null, { ...state, buildings: [] }, st, house, stock, () => ({ type: null, built: true, needs: [] })),
  check(state, st, house, next, px, py) { _checkParcel(state, st, house, px, py); _checkRank(next, house); _checkSites(next, house); },
};

/** Construction d'un bâtiment du catalogue à la position (x, y), contrôlée ici (collisions, terrain, maison). */
function build(userId, body = {}, opts = {}) {
  const type = String(body.type ?? '');
  const x = Number(body.x), y = Number(body.y);
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) throw new VillageError(400, 'Position invalide.', 'bad_coords');
  return _op(userId, 'build', body, opts, ({ scope, stockKey, req, state, st }) => {
    if (!state.plot) throw new VillageError(409, 'Achète d\'abord ton terrain.', 'no_land');
    const t = _type(type);
    if (!t || _effectiveStatus(t, userId) !== 'active') throw new VillageError(409, 'Ce bâtiment n\'est pas disponible.', 'unavailable');
    if (t.kind === 'house') {
      if (state.stage !== 'house_required') throw new VillageError(409, 'Ta maison principale est déjà construite.', 'house_exists');
    } else if (state.stage !== 'developing') throw new VillageError(409, 'Construis d\'abord ta maison principale.', 'house_required');
    const built = state.buildings.filter(b => b.type === t.id).length;
    if (t.maxCount > 0 && built >= t.maxCount) throw new VillageError(409, 'Nombre maximum atteint pour ce bâtiment.', 'max_count');
    const need = _needOf(t, state);
    if (need) throw new VillageError(409, `Construis d'abord : ${_type(need)?.names.fr ?? need}.`, 'building_required', { need });
    const chk = Grid.checkBuild(st, state, { x, y, w: t.w, h: t.h, kind: t.kind }, _occupied(scope, userId, st));
    if (!chk.ok) throw new VillageError(409, 'Emplacement impossible.', chk.reason);
    const test = _isTestKind(t.kind);   // #172 : recette → rien n'est débité, le coût prévu reste au journal
    const offer = test ? null : _offerOf(t, scope, userId, state);
    if (body.free === true && !offer) throw new VillageError(409, 'Ce bâtiment n\'est plus offert : vérifie son coût.', 'recipe_changed');
    const paid = test || offer ? null : _pay(scope, userId, stockKey, t.recipe, req);
    const id = Number(conn().prepare('INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(scope, userId, t.id, x, y, t.w, t.h, test ? 'test' : null).lastInsertRowid);
    return { payload: { type: t.id, x, y, ...(test ? { test: true, unpaid: t.recipe } : {}), ...(offer ? { free: offer } : {}) }, cost: test || offer ? null : t.recipe, result: { building: { id, type: t.id, kind: t.kind, x, y, w: t.w, h: t.h, level: 1 } }, paid };
  });
}

/**
 * Amélioration d'un bâtiment au niveau suivant (infrastructure commune) : niveaux actifs pour ce type et ce compte,
 * aucun chantier en cours sur ce bâtiment, place libre parmi les chantiers simultanés (`workSlots`), recette payée
 * dans la même transaction. Durée 0 → niveau immédiat ; sinon chantier persistant (fin en base, conclu par le
 * serveur même hors ligne). Aucune accélération payante, aucune annulation (rien à rembourser).
 */
function upgrade(userId, body = {}, opts = {}) {
  const bid = Number(body.buildingId);
  if (!Number.isSafeInteger(bid)) throw new VillageError(400, 'Bâtiment invalide.', 'bad_building');
  return _op(userId, 'upgrade', body, opts, ({ scope, stockKey, req, state, st, now }) => {
    const b = state.buildings.find(v => v.id === bid);
    if (!b) throw new VillageError(404, 'Bâtiment introuvable.', 'not_found');
    const t = _type(b.type);
    if (!_bLevelsOn(t, userId, st)) throw new VillageError(409, 'Les améliorations de ce bâtiment ne sont pas encore ouvertes.', 'levels_off');
    if (b.work) throw new VillageError(409, 'Des travaux sont déjà en cours sur ce bâtiment.', 'busy', { endsAt: b.work.endsAt });
    const free = _freeUpgrade(b);
    if (b.test && !free) throw new VillageError(409, 'Ce bâtiment de recette ne s\'améliore plus.', 'levels_off');   // fonctionnalité devenue publique
    if (_working(state.buildings, b) >= st.workSlots) throw new VillageError(409, 'Un autre chantier est en cours : attends qu\'il se termine.', 'works_full', { slots: st.workSlots });
    const nx = levels(b.type).find(r => r.level === b.level + 1);
    if (!nx) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    const need = _houseNeed(state, userId, st, b, nx.level);
    if (need) throw new VillageError(409, `Améliore d'abord ta maison au niveau ${need}.`, 'house_first', { needLevel: need });   // #297
    // #276 : barème changé depuis l'affichage → refus sans débit (absent sur une ancienne page : comportement d'avant)
    if (body.version !== undefined && body.version !== t.levelsVersion) throw new VillageError(409, 'Le coût vient de changer : vérifie-le avant de confirmer.', 'recipe_changed');
    const paid = free ? null : _pay(scope, userId, stockKey, nx.recipe, req), cost = free ? null : nx.recipe, durationSec = _workSec(b, nx.durationSec);
    const payload = { buildingId: b.id, type: b.type, from: b.level, to: nx.level, durationSec, levelsVersion: t.levelsVersion, ...(free ? { test: true, unpaid: nx.recipe } : {}) };
    if (durationSec <= 0) {
      const r = conn().prepare('UPDATE village_buildings SET level = ? WHERE id = ? AND scope = ? AND user_id = ? AND level = ? AND work_ends_ms IS NULL')
        .run(nx.level, b.id, scope, userId, b.level);
      if (!r.changes) throw new VillageError(409, 'Ton village a changé : vue actualisée.', 'stale');
      return { payload, cost, result: { building: { ...b, level: nx.level }, work: null }, paid };
    }
    const endsAt = now + durationSec * 1000;
    const r = conn().prepare(`UPDATE village_buildings SET work_target = ?, work_started_ms = ?, work_ends_ms = ?, work_request = ?, work_version = ?
      WHERE id = ? AND scope = ? AND user_id = ? AND level = ? AND work_ends_ms IS NULL`).run(nx.level, now, endsAt, req, t.levelsVersion, b.id, scope, userId, b.level);
    if (!r.changes) throw new VillageError(409, 'Ton village a changé : vue actualisée.', 'stale');
    const work = { target: nx.level, startedAt: now, endsAt };
    return { payload: { ...payload, endsAt }, cost, result: { building: { ...b, work }, work }, paid };
  });
}

/** Déplacement gratuit d'un bâtiment (position serveur inchangée tant que le joueur n'a pas confirmé). */
function move(userId, body = {}, opts = {}) {
  const bid = Number(body.buildingId), x = Number(body.x), y = Number(body.y);
  if (!Number.isSafeInteger(bid) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) throw new VillageError(400, 'Position invalide.', 'bad_coords');
  return _op(userId, 'move', body, { ...opts, needsController: false }, ({ scope, state, st }) => {
    const b = state.buildings.find(v => v.id === bid);
    if (!b) throw new VillageError(404, 'Bâtiment introuvable.', 'not_found');
    if (b.x === x && b.y === y) throw new VillageError(409, 'Le bâtiment est déjà à cet endroit.', 'same_place');
    const chk = Grid.checkBuild(st, state, { x, y, w: b.w, h: b.h, kind: b.kind, ignoreId: b.id }, _occupied(scope, userId, st));
    if (!chk.ok) throw new VillageError(409, 'Emplacement impossible.', chk.reason);
    conn().prepare("UPDATE village_buildings SET x = ?, y = ?, moved_at = datetime('now') WHERE id = ? AND scope = ? AND user_id = ?").run(x, y, bid, scope, userId);
    return { payload: { buildingId: bid, from: { x: b.x, y: b.y }, x, y }, cost: null, result: { building: { ...b, x, y } } };
  });
}

// ── Bâtiments retirés du jeu (#218) ──────────────────────────────────────────────

/**
 * Exemplaires retirables et ce qu'ils ont coûté : montant du journal de construction ; journal absent → tarif d'origine ; journal sans coût (offert ou
 * essai) → rien. Un exemplaire qui n'est pas une simple décoration (chantier, niveau, état) ou qui touche une culture est laissé en place.
 */
function _retirable(scope, userId, state, st) {
  if (!state.buildings.some(b => RETIRED.has(b.type))) return null;
  const crops = _occupied(scope, userId, st);
  const plain = new Set(conn().prepare('SELECT id FROM village_buildings WHERE scope = ? AND user_id = ? AND level = 1 AND state IS NULL AND work_ends_ms IS NULL').all(scope, userId).map(r => r.id));
  const list = state.buildings.filter(b => RETIRED.has(b.type) && plain.has(b.id) && !crops.some(c => Grid.overlaps(b, c)));
  if (!list.length) return null;
  const paid = new Map(conn().prepare("SELECT result, cost FROM village_ops WHERE scope = ? AND user_id = ? AND kind = 'build'").all(scope, userId)
    .map(r => [_json(r.result, null)?.building?.id, _json(r.cost, null)]));
  const refund = { coins: 0, gems: 0, fragments: 0, materials: {} };
  const items = list.map(b => {
    const traced = paid.has(b.id), cost = _normRecipe(traced ? paid.get(b.id) ?? {} : DEFAULT_CATALOG.find(c => c.id === b.type).recipe);
    for (const k of ['coins', 'gems', 'fragments']) refund[k] += cost[k];
    for (const [it, q] of Object.entries(cost.materials)) refund.materials[it] = (refund.materials[it] ?? 0) + q;
    return { id: b.id, type: b.type, x: b.x, y: b.y, traced };
  });
  return { items, refund };
}

/**
 * Retire les exemplaires posés et rend leur coût, dans UNE transaction. Demandé par le jeu à l'ouverture du village (sauvegarde envoyée d'abord, main de
 * jeu) et non au démarrage du serveur : créditer la sauvegarde d'une partie ouverte lui ferait perdre ses derniers gains. Le journal porte un coût négatif.
 */
function retireOld(userId, body = {}, opts = {}) {
  return _op(userId, 'retire', body, opts, ({ scope, stockKey, req, state, st }) => {
    const r = _retirable(scope, userId, state, st);
    if (!r) throw new VillageError(409, 'Rien à retirer.', 'nothing');
    const { refund, items } = r;
    for (const b of items) conn().prepare('DELETE FROM village_buildings WHERE id = ? AND scope = ? AND user_id = ?').run(b.id, scope, userId);
    for (const [it, q] of Object.entries(refund.materials)) monuments.adjustStock(scope, userId, it, q, { kind: 'village_refund', ref: `${req}:${it}`, key: stockKey });
    let paid = null;
    if (scope === 'real' && (refund.coins || refund.gems || refund.fragments)) {
      const save = db.getUserSave(userId), data = _json(save?.data, null);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new VillageError(409, 'Sauvegarde introuvable.', 'no_save');
      const coinsCents = Wallet.credit(data, refund.coins);
      data.gems = _int(data.gems) + refund.gems; data.relicFragments = _int(data.relicFragments) + refund.fragments;
      if (refund.gems && require('./gemLedger').getMode() !== 'off') require('./gemLedger').credit(userId, refund.gems, `village-refund:${userId}:${req}`, { reason: 'village_refund', details: { req } });
      paid = { coinsCents, gems: data.gems, fragments: data.relicFragments, revision: db.upsertUserSave(userId, JSON.stringify(data)).version };
    }
    const neg = n => (n ? -n : 0);
    const cost = { coins: neg(refund.coins), gems: neg(refund.gems), fragments: neg(refund.fragments), materials: Object.fromEntries(Object.entries(refund.materials).map(([k, q]) => [k, -q])) };
    return { payload: { items }, cost, result: { removed: items.length, refund }, paid };
  });
}

// ── Forge : améliorations permanentes de pioche par matériau (#136, GO du 19/12) ──────────────────────────

/**
 * Vue de la Forge pour le joueur : branches, niveau, bonus acquis, prochain niveau (recette, durée, bonus), travaux.
 * null si aucun type « forge » au catalogue. `open` = améliorations ouvertes à ce compte (mode de la Forge).
 */
function _forgeView(scope, userId, state, have, st, now) {
  const f = _forgeType();
  if (!f) return null;
  const on = _levelsOn(f, userId, st);
  const built = state.buildings.find(b => b.kind === 'forge') || null;
  const mine = _tracks(scope, userId);
  const busy = [...mine.values()].filter(r => r.work_ends_ms != null).length;
  const tier = _forgeTierInfo(f, built, userId, st);
  const tracks = [];
  for (const tk of forgeTracks()) {
    const row = mine.get(tk.id);
    const level = row?.level ?? 0;
    const owned = level > 0 || (row && row.work_ends_ms != null);
    // Paliers fermés : branches historiques + branches déjà acquises seulement (comportement #136, rien ne disparaît)
    if (!tier.on && !tk.legacy && !owned) continue;
    const unlocked = _trackUnlocked(tk, tier, owned);
    const rows = levels(`${f.id}.${tk.id}`);
    const cur = level > 0 ? _effectsAt(rows, level) : null;
    const nx = rows.find(r => r.level === level + 1) || null;
    const work = row && row.work_ends_ms != null ? { target: row.work_target, startedAt: row.work_started_ms, endsAt: row.work_ends_ms,
      remainingSec: Math.max(0, Math.ceil((row.work_ends_ms - now) / 1000)) } : null;
    tracks.push({ id: tk.id, material: tk.material, icon: tk.icon, rarity: tk.rarity, tier: tk.tier, legacy: !!tk.legacy, level, damage: cur?.damage ?? 0,
      maxLevel: rows.length ? rows[rows.length - 1].level : 0, work,
      locked: unlocked ? null : { needLevel: _levelForTier(tier.rows, tk.tier) },
      next: on && unlocked && nx && !work ? { level: nx.level, recipe: nx.recipe, check: _cmp(nx.recipe, have), durationSec: nx.durationSec, damage: nx.effects.damage ?? 0 } : null,
      table: rows.map(r => ({ level: r.level, damage: r.effects.damage ?? 0, durationSec: r.durationSec })) });
  }
  return { type: f.id, open: on, built: built ? { id: built.id } : null, slots: FORGE_SLOTS, busy, manualOnly: true,
    tiers: tier.on ? { level: built ? built.level : 0, tier: tier.tier, maxTier: FR.RARITIES.length, rarities: FR.RARITIES,
      table: tier.rows.map(r => ({ level: r.level, tier: r.effects.tier ?? null })) } : null,
    tracks };
}

/**
 * Palier de rareté ouvert par le bâtiment Forge (#180) : niveau du bâtiment → effet `tier` de sa table (la plus haute
 * ligne ≤ niveau : un niveau acquis ne se perd jamais). Paliers fermés → `on: false` (branches historiques seulement).
 */
function _forgeTierInfo(f, built, userId, st) {
  if (!_tiersOn(userId, st)) return { on: false, tier: 1, rows: [] };
  const rows = levels(f.id);
  const eff = built ? _effectsAt(rows, built.level) : null;
  return { on: true, tier: built ? Math.max(1, Number(eff?.tier) || 1) : 0, rows };
}
/** Branche ouverte : historique (dès la Forge construite), déjà acquise, ou rareté ≤ palier du bâtiment. */
function _trackUnlocked(tk, tier, owned) {
  if (owned || tk.legacy) return true;
  return tier.on && tier.tier >= tk.tier;
}
/** Porte d'un matériau de la Forge pour ce village, la même que pour la Puissance (#204) : { built, unlocked, needLevel }. */
function forgeGate(userId, state, trackId) {
  const f = _forgeType(), built = state.buildings.find(b => b.kind === 'forge') || null, tk = forgeTracks().find(t => t.id === trackId);
  if (!f || !built || !tk) return { built: !!(f && built), unlocked: false, needLevel: null };
  const tier = _forgeTierInfo(f, built, userId, settings()), owned = (_tracks('real', userId).get(trackId)?.level ?? 0) > 0;
  return { built: true, unlocked: _trackUnlocked(tk, tier, owned), needLevel: _levelForTier(tier.on ? tier.rows : levels(f.id), tk.tier) };
}
/** Premier niveau du bâtiment qui ouvre ce palier (null si aucune ligne ne l'ouvre). */
function _levelForTier(rows, t) {
  const r = (rows || []).find(x => Number(x.effects?.tier) >= t);
  return r ? r.level : null;
}

/**
 * Amélioration d'une branche de la Forge : Forge construite, améliorations ouvertes pour ce compte, aucun autre
 * travail de forge en cours, recette payée dans la même transaction, travaux persistants (fin en base, conclue même
 * hors ligne). Le bonus n'existe qu'à la FIN des travaux. Aucune accélération, aucune annulation. #180 : une branche
 * non historique exige les paliers ouverts et le niveau de bâtiment de sa rareté (refus SANS débit).
 */
function forgeUpgrade(userId, body = {}, opts = {}) {
  const trackId = String(body.track ?? '');
  const tk = forgeTracks().find(t => t.id === trackId);
  if (!tk) throw new VillageError(400, 'Branche de forge inconnue.', 'bad_track');
  return _op(userId, 'forge', body, opts, ({ scope, stockKey, req, state, st, now }) => {
    const f = _forgeType();
    if (!f || !_levelsOn(f, userId, st)) throw new VillageError(409, 'Les améliorations de la Forge ne sont pas encore ouvertes.', 'levels_off');
    const built = state.buildings.find(b => b.kind === 'forge');
    if (!built) throw new VillageError(409, 'Construis d\'abord ta Forge.', 'forge_required');
    const mine = _tracks(scope, userId);
    const cur = mine.get(trackId);
    const tier = _forgeTierInfo(f, built, userId, st);
    if (!_trackUnlocked(tk, tier, (cur?.level ?? 0) > 0)) {
      if (!tier.on) throw new VillageError(400, 'Branche de forge inconnue.', 'bad_track');   // invisible : même réponse qu'inconnue
      const needLevel = _levelForTier(tier.rows, tk.tier);
      throw new VillageError(409, needLevel ? `Forge niveau ${needLevel} nécessaire pour cette branche.` : 'Cette branche n\'est pas encore ouverte.', 'forge_tier',
        { needLevel, tier: tk.tier });
    }
    if ([...mine.values()].filter(r => r.work_ends_ms != null).length >= FORGE_SLOTS) {
      throw new VillageError(409, 'La Forge travaille déjà : attends la fin du travail en cours.', 'forge_busy');
    }
    const level = cur?.level ?? 0;
    const nx = levels(`${f.id}.${trackId}`).find(r => r.level === level + 1);
    if (!nx) throw new VillageError(409, 'Niveau maximum atteint.', 'max_level');
    const paid = _pay(scope, userId, stockKey, nx.recipe, req);
    const endsAt = now + Math.max(1, nx.durationSec) * 1000;
    conn().prepare('INSERT OR IGNORE INTO village_tracks (scope, user_id, track, level) VALUES (?, ?, ?, 0)').run(scope, userId, trackId);
    const r = conn().prepare(`UPDATE village_tracks SET work_target = ?, work_started_ms = ?, work_ends_ms = ?, work_request = ?, work_version = ?, updated_at = datetime('now')
      WHERE scope = ? AND user_id = ? AND track = ? AND level = ? AND work_ends_ms IS NULL`).run(nx.level, now, endsAt, req, f.levelsVersion, scope, userId, trackId, level);
    if (!r.changes) throw new VillageError(409, 'Ton village a changé : vue actualisée.', 'stale');
    const work = { target: nx.level, startedAt: now, endsAt };
    return { payload: { track: trackId, from: level, to: nx.level, durationSec: nx.durationSec, damage: nx.effects.damage, levelsVersion: f.levelsVersion, endsAt },
      cost: nx.recipe, result: { track: trackId, work }, paid };
  });
}

/** Niveaux de forge RÉELS d'un compte, travaux terminés conclus (lecture seule si rien n'est dû). */
function _realTrackLevels(userId) {
  try { _settle('real', userId); } catch (_) { /* lecture seule en cas d'échec */ }
  return conn().prepare("SELECT track, level FROM village_tracks WHERE scope = 'real' AND user_id = ? AND level > 0").all(userId);
}

/** Ligne du barème EN VIGUEUR d'une branche ; null si ce niveau n'existe pas. */
function trackLevel(trackId, level) {
  const f = _forgeType();
  return (f && levels(`${f.id}.${trackId}`).find(r => r.level === level)) || null;
}
/** Bonus produit par une branche à ce niveau ; null si aucun. Seule fabrique : vrais bonus et essai rapide (#180, forgePower.js). */
function trackBonus(trackId, level, tracks = forgeTracks()) {
  const f = _forgeType(), tk = tracks.find(t => t.id === trackId);
  const eff = f && tk && level > 0 ? _effectsAt(levels(`${f.id}.${tk.id}`), level) : null;
  return eff && eff.damage > 0 ? { kind: 'damage_flat', value: eff.damage, target: { type: 'block', id: tk.material }, schedule: {}, source: { forge: tk.id, level } } : null;
}

/**
 * Bonus de Forge appliqués par le jeu (format MicroBonus `damage_flat`, cible = bloc du matériau, source { forge }) :
 * seulement le village RÉEL (jamais le bac à sable), et seulement si la Forge est ouverte à ce compte (un OFF du panel
 * coupe l'effet immédiatement). Coups manuels seulement, sans effet sur un coup émoussé (règles MicroBonus).
 */
function forgeBonuses(userId) {
  if (!userId) return [];
  try {
    const f = _forgeType();
    if (!f || !_levelsOn(f, userId)) return [];
    const all = forgeTracks();
    return _realTrackLevels(userId).map(r => trackBonus(r.track, r.level, all)).filter(Boolean);
  } catch (_) { return []; }
}

/**
 * Borne haute des contrôles serveur (budget de dégâts antibot) : le plus fort bonus de forge POSSÉDÉ (un coup ne
 * touche qu'un matériau), mode ON ou OFF — même règle que #81/#100/#119.
 */
function forgeOwnedMax(userId) {
  if (!userId) return 0;
  try {
    const f = _forgeType();
    if (!f) return 0;
    let max = 0;
    for (const r of _realTrackLevels(userId)) {
      const eff = _effectsAt(levels(`${f.id}.${r.track}`), r.level);
      if (eff && eff.damage > max) max = eff.damage;
    }
    return max;
  } catch (_) { return 0; }
}

// ── Barèmes versionnés de la Forge (#180) ────────────────────────────────────────

/**
 * Comparaison des jeux de recettes (panel, rapport) : pour chaque branche, la table ACTIVE et chaque jeu proposé, plus
 * le jeu reconnu (`matches`) si la table active lui est identique. Lecture seule.
 */
const _setReady = x => x.applicable && (!x.requires || require('./lithomancy').isPublic());
function forgeRecipeSets() {
  const f = _forgeType();
  if (!f) return null;
  const norm = rows => JSON.stringify(rows.map(r => ({ level: r.level, recipe: _normRecipe(r.recipe), durationSec: r.durationSec, effects: r.effects })));
  const sets = Object.entries(FR.SETS).map(([id, x]) => ({ id, label: x.label, applicable: _setReady(x) }));
  const tracks = forgeTracks().map(tk => {
    const active = levels(`${f.id}.${tk.id}`).map(r => ({ level: r.level, recipe: r.recipe, durationSec: r.durationSec, effects: r.effects }));
    const bySet = {};
    let matches = null;
    for (const [id, x] of Object.entries(FR.SETS)) {
      bySet[id] = x.table(tk.material, tk.rarity);
      if (!matches && active.length && norm(active) === norm(bySet[id])) matches = id;
    }
    return { id: tk.id, material: tk.material, rarity: tk.rarity, tier: tk.tier, legacy: !!tk.legacy, active, matches, sets: bySet, merged: FR.v2Merged(tk.material) };
  });
  return { sets, tracks, stone: Object.fromEntries(forgeTracks().map(tk => [tk.id, FR.v3Stone(tk.material, tk.rarity)])) };
}

/**
 * Applique un jeu de recettes aux tables de branches (action EXPLICITE du propriétaire dans le panel, après validation) :
 * toutes les branches, ou celles listées. Tables de réglages seulement (version de barème +1, journal) : niveaux acquis,
 * stocks et travaux en cours (payés à l'ancienne version) intacts ; rien n'est refacturé ni remboursé. Le mode des
 * branches et des paliers n'est PAS modifié. `v3` refusé tant que le Sanctuaire (#183) n'est pas ouvert à tous.
 */
function applyForgeRecipeSet(setId, { tracks = null, actor = 'admin' } = {}) {
  const set = FR.SETS[String(setId ?? '')];
  if (!set) throw new VillageError(400, 'Jeu de recettes inconnu.', 'bad_set');
  if (!_setReady(set)) throw new VillageError(409, 'Ce jeu de recettes exige des pierres d\'affinité : ouvre d\'abord le Sanctuaire à tous (🧪 Avant-premières → lithomancy).', 'set_unavailable');
  const f = _forgeType();
  if (!f) throw new VillageError(404, 'Forge absente du catalogue.', 'not_found');
  const all = forgeTracks();
  const ids = Array.isArray(tracks) && tracks.length ? tracks.map(String) : all.map(t => t.id);
  const unknown = ids.filter(id => !all.some(t => t.id === id));
  if (unknown.length) throw new VillageError(400, `Branche(s) inconnue(s) : ${unknown.slice(0, 5).join(', ')}.`, 'bad_track');
  return db.runTransaction(() => {
    const out = [];
    for (const tk of all.filter(t => ids.includes(t.id))) {
      const r = saveLevels(`${f.id}.${tk.id}`, { levels: set.table(tk.material, tk.rarity) }, { actor });
      if (r.changed) out.push(tk.id);
    }
    _audit('forge_recipe_set', { set: setId, tracks: out }, actor);
    return { set: setId, changed: out, levelsVersion: _type(f.id).levelsVersion };
  });
}

// ── Administration ──────────────────────────────────────────────────────────────

function stats() {
  const c = conn();
  const villages = c.prepare("SELECT user_id FROM village_plots WHERE scope = 'real'").all();
  let withHouse = 0;
  const houseIds = new Set(c.prepare("SELECT DISTINCT b.user_id FROM village_buildings b JOIN village_catalog k ON k.id = b.type WHERE b.scope = 'real' AND k.kind = 'house'").all().map(r => r.user_id));
  for (const v of villages) if (houseIds.has(v.user_id)) withHouse++;
  return {
    villages: villages.length, withHouse, houseRequired: villages.length - withHouse,
    parcels: c.prepare("SELECT COUNT(*) n FROM village_parcels WHERE scope = 'real'").get().n,
    buildings: c.prepare("SELECT type, COUNT(*) n FROM village_buildings WHERE scope = 'real' GROUP BY type ORDER BY n DESC").all(),
    ops: c.prepare("SELECT kind, COUNT(*) n FROM village_ops WHERE scope = 'real' GROUP BY kind").all(),
    levels: c.prepare("SELECT type, level, COUNT(*) n FROM village_buildings WHERE scope = 'real' GROUP BY type, level ORDER BY type, level").all(),
    works: c.prepare("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND work_ends_ms IS NOT NULL").get().n,
    parcelWorks: c.prepare("SELECT COUNT(*) n FROM village_parcel_sites WHERE scope = 'real'").get().n,
    forge: c.prepare("SELECT track, level, COUNT(*) n, SUM(work_ends_ms IS NOT NULL) working FROM village_tracks WHERE scope = 'real' GROUP BY track, level ORDER BY track, level").all(),
  };
}

function adminView() {
  const recent = conn().prepare('SELECT id, scope, user_id, kind, payload, cost, created_at FROM village_ops ORDER BY id DESC LIMIT 40').all()
    .map(r => ({ id: r.id, scope: r.scope, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, kind: r.kind, payload: _json(r.payload, null), cost: _json(r.cost, null), at: r.created_at }));
  _ensureTrackTables();   // matériau publié depuis le démarrage : sa table proposée (inactive) existe aussi
  const audit = conn().prepare('SELECT * FROM village_audit ORDER BY id DESC LIMIT 40').all()
    .map(r => ({ id: r.id, createdAt: r.created_at, action: r.action, actor: r.actor, details: _json(r.details, null) }));
  return { feature: previews.settings(KEY).mode, inventory: previews.settings(INV_KEY).mode, settings: settings(), catalog: catalog(), kinds: KINDS, statuses: STATUSES,
    geometryLocked: _realVillages() > 0, stats: stats(), recent, audit,
    // #162 : état EFFECTIF en jeu pour un compte inscrit ordinaire (lecture seule) ; un type à porte (#135 : incubateur)
    // ne suit pas le statut du catalogue mais la porte (ex. « Incubateur constructible par tous » dans 🥚 Créatures).
    catalogEffective: Object.fromEntries(catalog().map(c => [c.id, { gated: _kindGates.has(c.kind), ...(_isTestKind(c.kind) ? { test: true } : {}), status: _effectiveStatus(c, 0) }])),
    levelModes: LEVEL_MODES, levelEffects: LEVEL_EFFECTS,
    levelsPilots: settings().levelsPilots.map(id => ({ id, username: db.getUserById(id)?.username ?? `#${id}` })),
    levelTables: [
      ...catalog().map(c => ({ type: c.id, kind: c.kind, mode: c.kind === 'forge' ? settings().forgeTiersMode : c.levelsMode, tiers: c.kind === 'forge', levels: levels(c.id),
        ...(c.kind === 'house' ? { lands: [..._landCaps(settings(), levels(c.id))] } : {}) }))
        .filter(x => x.levels.length || x.kind === 'house'),
      ...(f => (f ? forgeTracks().map(tk => ({ type: `${f.id}.${tk.id}`, kind: 'forge_track', track: tk.id, material: tk.material, rarity: tk.rarity, tier: tk.tier, legacy: !!tk.legacy,
        mode: f.levelsMode, sharedModeWith: f.id, levels: levels(`${f.id}.${tk.id}`) })) : []))(_forgeType()),
    ],
    forgeTracks: forgeTracks(), forgeTiersMode: settings().forgeTiersMode, forgeRecipeSets: forgeRecipeSets(), proposedParcelFragments: PROPOSED_PARCEL_FRAGMENTS, proposedParcelCoins: PROPOSED_PARCEL_COINS, proposedParcelRanks: [...Parcels.RANKS_199, ...Parcels.RANKS_258], parcelSubstitutes: Parcels.SUBSTITUTES,
    materials: [...monuments.resources().values()].map(m => ({ id: m.id, name: m.names?.fr ?? m.id, rarity: m.rarity, minDepth: m.minDepth, source: m.source })) };
}

module.exports = {
  effectsAt, KEY, KINDS, STATUSES, LEVEL_MODES, LEVEL_EFFECTS, DEFAULT_SETTINGS, DEFAULT_CATALOG, DEFAULT_LEVELS, OWNER_DECISIONS, VillageError,
  FORGE_TRACKS, FORGE_SLOTS, PROPOSED_PARCEL_FRAGMENTS, PROPOSED_PARCEL_COINS, HOUSE_LEVELS_258, nextParcelRecipe, forgeTracks, forgeRecipeSets, applyForgeRecipeSet,
  init, applyOwnerDecisions, applyParcelWorks, applyHouseLevels, HOUSE_LEVELS_DECISION, applyFoundryLines, FOUNDRY_LINES_DECISION, PARCEL_WORKS_DECISION, PARCEL_COSTS_DECISION, START_271, registerKindGate, registerBuildOffer, registerBuildNeed, registerBeforeSettle, registerTestKind, registerOccupancy, settings, catalog, updateSettings, saveCatalogItem, access, playerView, landCopy, namesOf, worksOf, visitView, shorten,
  availability, buildingActive, buyLand, buyParcel, parcelRules, build, move, retireOld, RETIRED, upgrade, forgeUpgrade, trackLevel, trackBonus, forgeBonuses, forgeOwnedMax, levels, saveLevels, stats, adminView, parcelSeed, _setNow,
  keysOnlyText, kilnText, operate: _op, forgeGate, checkSpot, pay: _pay, checkRecipe: _checkRecipe,   // #169 : opérations des ateliers (même transaction, même journal)
};
