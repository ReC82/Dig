'use strict';
/**
 * adventureData.js — Lieux ordinaires et ressources d'essai des aventures de découverte (#188). Données seulement, aucune logique.
 *
 *   - LIEUX : 10 destinations ordinaires, identifiants STABLES. `start: true` = connu de tous dès le départ (les deux lieux déjà ouverts aux
 *     expéditions #158/#170) ; les autres se découvrent en aventure. Les destinations d'hiver de Niviko (#168) et les grottes (#184) n'en
 *     font pas partie. Ajouter un lieu = une entrée ici : il devient découvrable aussitôt, pour tous les comptes, sans migration.
 *   - `carriere` reprend l'identifiant de la Vieille carrière retirée le 25/12 (#158) : plus aucune pierre ni charbon, la nature l'a reprise.
 *   - RESSOURCES : absentes du catalogue commun (`monuments.resources()`), donc ni inventaire réel, ni vente, ni culture. Même contrat de graine
 *     que #170/#171 : `seed = { plantId, harvest, zoneId }`. Rien de minable, rien d'exclusif à Niviko.
 */
const forage  = require('./creatureForage');
const explore = require('./creatureExplore');

const CONTRACT_VERSION = 1;
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const R = (id, food, rarity, icon, names, seed) => Object.freeze({ id, food, rarity, icon, names, image: `/assets/creatures/resources/v1/${id}-128.webp`, ...(seed ? { seed } : {}) });

const RESOURCES = [
  R('saxifrage', 'plant', 'peu-commun', '🌸', N('Fleur de saxifrage', 'Saxifrage flower', 'Steenbreekbloem', 'Flor de saxífraga')),
  R('graine_saxifrage', 'seed', 'rare', '🌱', N('Graine de saxifrage', 'Saxifrage seed', 'Steenbreekzaad', 'Semilla de saxífraga'), { plantId: 'saxifrage', harvest: 'saxifrage', zoneId: 'carriere' }),
  R('plume', 'game', 'peu-commun', '🪶', N('Plume des vents', 'Wind feather', 'Windveer', 'Pluma del viento')),
  R('algues', 'plant', 'peu-commun', '🌿', N('Algues lumineuses', 'Glowing algae', 'Lichtgevende algen', 'Algas luminosas')),
  R('champignon', 'plant', 'peu-commun', '🍄', N('Champignon des brumes', 'Mist mushroom', 'Nevelpaddenstoel', 'Seta de la bruma')),
  R('graine_champignon', 'seed', 'rare', '🌱', N('Spores des brumes', 'Mist spores', 'Nevelsporen', 'Esporas de la bruma'), { plantId: 'champignon', harvest: 'champignon', zoneId: 'foret_brumes' }),
  R('luciole', 'insect', 'peu-commun', '✨', N('Poudre de luciole', 'Firefly dust', 'Vuurvliegpoeder', 'Polvo de luciérnaga')),
  R('pomme', 'plant', 'commun', '🍎', N('Pomme sauvage', 'Wild apple', 'Wilde appel', 'Manzana silvestre')),
  R('graine_pommier', 'seed', 'rare', '🌱', N('Pépin de pommier', 'Apple tree pip', 'Appelboompit', 'Pepita de manzano'), { plantId: 'pommier', harvest: 'pomme', zoneId: 'verger_oublie' }),
  R('racine_doree', 'plant', 'peu-commun', '🥕', N('Racine dorée', 'Golden root', 'Gouden wortel', 'Raíz dorada')),
  R('graine_racine_doree', 'seed', 'rare', '🌱', N('Graine de racine dorée', 'Golden root seed', 'Goudenwortelzaad', 'Semilla de raíz dorada'), { plantId: 'racine_doree', harvest: 'racine_doree', zoneId: 'ravin_racines' }),
  R('airelle', 'plant', 'peu-commun', '🫐', N('Airelles givrées', 'Frosted lingonberries', 'Berijpte rode bosbessen', 'Arándanos rojos escarchados')),
  R('graine_airelle', 'seed', 'rare', '🌱', N('Graine d\'airelle', 'Lingonberry seed', 'Rodebosbeszaad', 'Semilla de arándano rojo'), { plantId: 'airelle', harvest: 'airelle', zoneId: 'hautes_terres' }),
];
const CATALOG = new Map(RESOURCES.map(r => [r.id, r]));
/** Fiche d'une ressource d'expédition (essai #188, naturelle #170, bois #158) ; null si inconnue. */
const resource = id => CATALOG.get(id) ?? forage.resource(id) ?? (id === explore.WOOD.id ? explore.WOOD : null);

const ZONES = '/assets/creatures/zones/v1/';
/** `loot` : [ressource, min, max] par trouvaille. Le lieu fixe ce qui s'y trouve, le régime de l'espèce filtre ce qu'elle rapporte (#170). */
const place = (id, img, icon, names, descriptions, loot, extra = {}) => ({ id, icon, image: `${ZONES}${img}-640.webp`, thumb: `${ZONES}${img}-320.webp`, names, descriptions, rewards: [],
  table: loot.map(([item, min, max]) => ({ item, min, max })), ...extra });
const known = id => forage.DEFAULT_FORAGE.tables[id].map(e => [e.item, e.min, e.max]);
const lisiere = explore.DEFAULT_ZONES.find(z => z.id === 'lisiere'), lac = forage.TEST_ZONES.find(z => z.id === 'rives_lac');

const PLACES = [
  place('lisiere', 'lisiere', lisiere.icon, lisiere.names, lisiere.descriptions, known('lisiere'), { start: true, rewards: lisiere.rewards }),
  place('rives_lac', 'rives_lac', lac.icon, lac.names, lac.descriptions, known('rives_lac'), { start: true }),
  place('carriere', 'carriere_verte', '🌸', N('Vieille carrière', 'Old quarry', 'Oude groeve', 'Vieja cantera'),
    N('Plus personne n\'y taille la pierre : la mousse et les fleurs ont tout repris.', 'Nobody cuts stone here any more: moss and flowers took it all back.',
      'Niemand hakt hier nog steen: mos en bloemen hebben alles teruggenomen.', 'Ya nadie talla piedra aquí: el musgo y las flores lo han recuperado todo.'),
    [['saxifrage', 1, 2], ['herbes', 1, 2], ['insectes', 1, 2], ['viande', 1, 1], ['graine_saxifrage', 1, 1]]),
  place('prairie_vent', 'prairie_vent', '🌾', N('Prairie des vents', 'Windy meadow', 'Winderige weide', 'Pradera de los vientos'),
    N('Des herbes hautes à perte de vue, couchées par le vent.', 'Tall grass as far as you can see, bent by the wind.', 'Hoog gras zover je kijkt, gebogen door de wind.', 'Hierbas altas hasta el horizonte, dobladas por el viento.'),
    [['herbes', 1, 2], ['plume', 1, 2], ['insectes', 1, 2], ['viande', 1, 2], ['graine_ble', 1, 1]]),
  place('marais_lumineux', 'marais_lumineux', '💧', N('Marais lumineux', 'Glowing marsh', 'Lichtend moeras', 'Pantano luminoso'),
    N('L\'eau y brille au crépuscule, éclairée par ses algues.', 'Its water glows at dusk, lit by the algae below.', 'Het water licht op in de schemering, door de algen eronder.', 'El agua brilla al anochecer, iluminada por sus algas.'),
    [['algues', 1, 2], ['roseau', 1, 1], ['poisson', 1, 2], ['insectes', 1, 2], ['graine_roseau', 1, 1]]),
  place('foret_brumes', 'foret_brumes', '🌫️', N('Forêt des brumes', 'Misty forest', 'Nevelwoud', 'Bosque de las brumas'),
    N('De très vieux arbres, et des champignons bleus qui poussent dans le brouillard.', 'Very old trees, and blue mushrooms growing in the fog.', 'Heel oude bomen, en blauwe paddenstoelen die in de mist groeien.', 'Árboles muy viejos y setas azules que crecen en la niebla.'),
    [['champignon', 1, 2], ['soie', 1, 1], ['viande', 1, 2], ['cuir', 1, 1], ['graine_champignon', 1, 1]]),
  place('vallon_lucioles', 'vallon_lucioles', '✨', N('Vallon des lucioles', 'Firefly dell', 'Vuurvliegendal', 'Valle de las luciérnagas'),
    N('La nuit, des milliers de lueurs dansent au-dessus de l\'herbe.', 'At night, thousands of lights dance above the grass.', '\'s Nachts dansen duizenden lichtjes boven het gras.', 'De noche, miles de luces bailan sobre la hierba.'),
    [['luciole', 1, 2], ['herbes', 1, 2], ['soie', 1, 1], ['graine_lampiole', 1, 1]]),
  place('verger_oublie', 'verger_oublie', '🍎', N('Verger oublié', 'Forgotten orchard', 'Vergeten boomgaard', 'Huerto olvidado'),
    N('Plus personne ne ramasse ses pommes, mais les arbres en donnent toujours.', 'Nobody picks its apples now, yet the trees keep giving.', 'Niemand plukt er nog appels, maar de bomen blijven dragen.', 'Ya nadie recoge sus manzanas, pero los árboles siguen dando.'),
    [['pomme', 1, 2], ['baies', 1, 2], ['insectes', 1, 2], ['viande', 1, 1], ['graine_pommier', 1, 1]]),
  place('ravin_racines', 'ravin_racines', '🪢', N('Ravin des racines', 'Root ravine', 'Wortelravijn', 'Barranco de las raíces'),
    N('Des racines géantes y forment des ponts au-dessus du vide.', 'Giant roots form bridges across the drop.', 'Reusachtige wortels vormen bruggen over de diepte.', 'Raíces gigantes forman puentes sobre el vacío.'),
    [['racine_doree', 1, 2], ['insectes', 1, 2], ['cuir', 1, 1], ['graine_racine_doree', 1, 1]]),
  place('hautes_terres', 'hautes_terres', '🏔️', N('Hautes terres gelées', 'Frozen highlands', 'Bevroren hoogland', 'Tierras altas heladas'),
    N('Un plateau glacé où des baies rouges tiennent tête au gel.', 'An icy plateau where red berries stand up to the frost.', 'Een ijzige hoogvlakte waar rode bessen de vorst trotseren.', 'Una meseta helada donde las bayas rojas desafían la escarcha.'),
    [['airelle', 1, 2], ['viande', 1, 2], ['cuir', 1, 1], ['plume', 1, 1], ['graine_airelle', 1, 1]]),
];

/** Aventure en cours : destination encore inconnue. */
const UNKNOWN = { image: `${ZONES}inconnu-640.webp`, thumb: `${ZONES}inconnu-320.webp` };
/** Digling prêté à qui n'en a pas encore (même choix que les grottes #184). */
const LOAN = { speciesId: 'mousselin', staminaMax: 100 };

module.exports = { CONTRACT_VERSION, RESOURCES, CATALOG, PLACES, UNKNOWN, LOAN, resource };
