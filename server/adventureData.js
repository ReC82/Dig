'use strict';
/**
 * adventureData.js — Lieux à découvrir en aventure et ressources qu'on n'y trouve que là (#188). Données seulement, aucune dépendance :
 * creatureForage.js en tire ses ressources et ses tables publiques, creatureExplore.js y ajoute les lieux découverts du compte.
 *
 *   - LIEUX : huit destinations ordinaires, identifiants STABLES, inconnues au départ (la Lisière et les Rives du lac sont connues de tous).
 *     Les destinations d'hiver de Niviko (#168) et les grottes (#184) n'en font pas partie. Ajouter un lieu = une entrée ici : il devient
 *     découvrable aussitôt pour tous les comptes, sans migration.
 *   - `carriere` reprend l'identifiant de la Vieille carrière retirée le 25/12 (#158) : la nature l'a reprise.
 *   - RESSOURCES : naturelles, jamais minables, jamais exclusives à Niviko. Graine = { plantId, harvest, zoneId } (#170/#171). Chacune a un usage :
 *     les graines se plantent (crops.js), les autres entrent dans les recettes naturelles de catalyseurs (alchemy.js).
 *   - Croc et corne (#228, potions de Rage) : aussi en Lisière ; la corne est moins rare dans les Hautes terres gelées (4e valeur = rareté du lieu).
 *   - `build` : matériau de construction courant de chaque sortie (#205), même volume que dans les lieux de départ.
 */
const CONTRACT_VERSION = 2;
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const R = (id, food, rarity, icon, color, names, seed) => ({ id, food, rarity, icon, color, names, ...(seed ? { seed } : {}) });

const RESOURCES = [
  R('saxifrage', 'plant', 'peu-commun', '🌸', '#d77fa1', N('Fleur de saxifrage', 'Saxifrage flower', 'Steenbreekbloem', 'Flor de saxífraga', 'Fiore di sassifraga')),
  R('graine_saxifrage', 'seed', 'rare', '🌱', '#a8627c', N('Graine de saxifrage', 'Saxifrage seed', 'Steenbreekzaad', 'Semilla de saxífraga', 'Seme di sassifraga'), { plantId: 'saxifrage', harvest: 'saxifrage', zoneId: 'carriere' }),
  R('plume', 'game', 'peu-commun', '🪶', '#a9c4d6', N('Plume des vents', 'Wind feather', 'Windveer', 'Pluma del viento', 'Piuma del vento')),
  R('algues', 'plant', 'peu-commun', '🌿', '#3fb59b', N('Algues lumineuses', 'Glowing algae', 'Lichtgevende algen', 'Algas luminosas', 'Alghe luminose')),
  R('champignon', 'plant', 'peu-commun', '🍄', '#5b8fd0', N('Champignon des brumes', 'Mist mushroom', 'Nevelpaddenstoel', 'Seta de la bruma', 'Fungo delle nebbie')),
  R('graine_champignon', 'seed', 'rare', '🌱', '#7a88b8', N('Spores des brumes', 'Mist spores', 'Nevelsporen', 'Esporas de la bruma', 'Spore delle nebbie'), { plantId: 'champignon', harvest: 'champignon', zoneId: 'foret_brumes' }),
  R('luciole', 'insect', 'peu-commun', '✨', '#e8c84a', N('Poudre de luciole', 'Firefly dust', 'Vuurvliegpoeder', 'Polvo de luciérnaga', 'Polvere di lucciola')),
  R('pomme', 'plant', 'commun', '🍎', '#c8443a', N('Pomme sauvage', 'Wild apple', 'Wilde appel', 'Manzana silvestre', 'Mela selvatica')),
  R('graine_pommier', 'seed', 'rare', '🌱', '#7a4a2c', N('Pépin de pommier', 'Apple tree pip', 'Appelboompit', 'Pepita de manzano', 'Seme di melo'), { plantId: 'pommier', harvest: 'pomme', zoneId: 'verger_oublie' }),
  R('racine_doree', 'plant', 'peu-commun', '🥕', '#e0a63a', N('Racine dorée', 'Golden root', 'Gouden wortel', 'Raíz dorada', 'Radice dorata')),
  R('graine_racine_doree', 'seed', 'rare', '🌱', '#b98632', N('Graine de racine dorée', 'Golden root seed', 'Goudenwortelzaad', 'Semilla de raíz dorada', 'Seme di radice dorata'), { plantId: 'racine_doree', harvest: 'racine_doree', zoneId: 'ravin_racines' }),
  R('airelle', 'plant', 'peu-commun', '🫐', '#c23b4b', N('Airelles givrées', 'Frosted lingonberries', 'Berijpte rode bosbessen', 'Arándanos rojos escarchados', 'Mirtilli rossi brinati')),
  R('graine_airelle', 'seed', 'rare', '🌱', '#8c3a48', N('Graine d\'airelle', 'Lingonberry seed', 'Rodebosbeszaad', 'Semilla de arándano rojo', 'Seme di mirtillo rosso'), { plantId: 'airelle', harvest: 'airelle', zoneId: 'hautes_terres' }),
];
const ZONES = '/assets/creatures/zones/v1/';
/** `loot` : [ressource, min, max, rareté propre au lieu ?] par trouvaille. Le lieu fixe ce qui s'y trouve, le régime de l'espèce filtre ce qu'elle rapporte (#170). */
const place = (id, img, icon, names, descriptions, loot, build) => ({ id, status: 'active', order: 100, icon, image: `${ZONES}${img}-640.webp`, thumb: `${ZONES}${img}-320.webp`, names, descriptions, rewards: [],
  table: loot.map(([item, min, max, rarity]) => ({ item, min, max, ...(rarity ? { rarity } : {}) })), build: build.map(item => ({ item, min: 1, max: 2 })) });

const PLACES = [
  place('carriere', 'carriere_verte', '🌸', N('Vieille carrière', 'Old quarry', 'Oude groeve', 'Vieja cantera'),
    N('Plus personne n\'y taille la pierre : la mousse et les fleurs ont tout repris.', 'Nobody cuts stone here any more: moss and flowers took it all back.',
      'Niemand hakt hier nog steen: mos en bloemen hebben alles teruggenomen.', 'Ya nadie talla piedra aquí: el musgo y las flores lo han recuperado todo.'),
    [['saxifrage', 1, 2], ['herbes', 1, 2], ['insectes', 1, 2], ['viande', 1, 1], ['graine_saxifrage', 1, 1]], ['gres', 'granite']),
  place('prairie_vent', 'prairie_vent', '🌾', N('Prairie des vents', 'Windy meadow', 'Winderige weide', 'Pradera de los vientos'),
    N('Des herbes hautes à perte de vue, couchées par le vent.', 'Tall grass as far as you can see, bent by the wind.', 'Hoog gras zover je kijkt, gebogen door de wind.', 'Hierbas altas hasta el horizonte, dobladas por el viento.'),
    [['herbes', 1, 2], ['plume', 1, 2], ['insectes', 1, 2], ['viande', 1, 2], ['graine_ble', 1, 1]], ['argile', 'gres']),
  place('marais_lumineux', 'marais_lumineux', '💧', N('Marais lumineux', 'Glowing marsh', 'Lichtend moeras', 'Pantano luminoso'),
    N('L\'eau y brille au crépuscule, éclairée par ses algues.', 'Its water glows at dusk, lit by the algae below.', 'Het water licht op in de schemering, door de algen eronder.', 'El agua brilla al anochecer, iluminada por sus algas.'),
    [['algues', 1, 2], ['roseau', 1, 1], ['poisson', 1, 2], ['insectes', 1, 2], ['graine_roseau', 1, 1]], ['argile', 'pierre']),
  place('foret_brumes', 'foret_brumes', '🌫️', N('Forêt des brumes', 'Misty forest', 'Nevelwoud', 'Bosque de las brumas'),
    N('De très vieux arbres, et des champignons bleus qui poussent dans le brouillard.', 'Very old trees, and blue mushrooms growing in the fog.', 'Heel oude bomen, en blauwe paddenstoelen die in de mist groeien.', 'Árboles muy viejos y setas azules que crecen en la niebla.'),
    [['champignon', 1, 2], ['soie', 1, 1], ['viande', 1, 2], ['cuir', 1, 1], ['croc', 1, 1], ['graine_champignon', 1, 1]], ['pierre', 'granite']),
  place('vallon_lucioles', 'vallon_lucioles', '✨', N('Vallon des lucioles', 'Firefly dell', 'Vuurvliegendal', 'Valle de las luciérnagas'),
    N('La nuit, des milliers de lueurs dansent au-dessus de l\'herbe.', 'At night, thousands of lights dance above the grass.', '\'s Nachts dansen duizenden lichtjes boven het gras.', 'De noche, miles de luces bailan sobre la hierba.'),
    [['luciole', 1, 2], ['herbes', 1, 2], ['soie', 1, 1], ['graine_lampiole', 1, 1]], ['pierre', 'gres']),
  place('verger_oublie', 'verger_oublie', '🍎', N('Verger oublié', 'Forgotten orchard', 'Vergeten boomgaard', 'Huerto olvidado'),
    N('Plus personne ne ramasse ses pommes, mais les arbres en donnent toujours.', 'Nobody picks its apples now, yet the trees keep giving.', 'Niemand plukt er nog appels, maar de bomen blijven dragen.', 'Ya nadie recoge sus manzanas, pero los árboles siguen dando.'),
    [['pomme', 1, 2], ['baies', 1, 2], ['insectes', 1, 2], ['viande', 1, 1], ['graine_pommier', 1, 1]], ['argile', 'pierre']),
  place('ravin_racines', 'ravin_racines', '🪢', N('Ravin des racines', 'Root ravine', 'Wortelravijn', 'Barranco de las raíces'),
    N('Des racines géantes y forment des ponts au-dessus du vide.', 'Giant roots form bridges across the drop.', 'Reusachtige wortels vormen bruggen over de diepte.', 'Raíces gigantes forman puentes sobre el vacío.'),
    [['racine_doree', 1, 2], ['insectes', 1, 2], ['cuir', 1, 1], ['graine_racine_doree', 1, 1]], ['granite', 'argile']),
  place('hautes_terres', 'hautes_terres', '🏔️', N('Hautes terres gelées', 'Frozen highlands', 'Bevroren hoogland', 'Tierras altas heladas'),
    N('Un plateau glacé où des baies rouges tiennent tête au gel.', 'An icy plateau where red berries stand up to the frost.', 'Een ijzige hoogvlakte waar rode bessen de vorst trotseren.', 'Una meseta helada donde las bayas rojas desafían la escarcha.'),
    [['airelle', 1, 2], ['viande', 1, 2], ['cuir', 1, 1], ['plume', 1, 1], ['corne', 1, 1, 'peu-commun'], ['graine_airelle', 1, 1]], ['granite', 'gres']),
];

/** Aventure en cours : destination encore inconnue. */
const UNKNOWN = { image: `${ZONES}inconnu-640.webp`, thumb: `${ZONES}inconnu-320.webp` };
const byId = id => PLACES.find(p => p.id === id) ?? null;

module.exports = { CONTRACT_VERSION, RESOURCES, PLACES, UNKNOWN, byId };
