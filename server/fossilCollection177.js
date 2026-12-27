'use strict';
/**
 * fossilCollection177.js — Collection fossile multi-types (#177, GO du propriétaire du 25/12/2026).
 *
 * Données seulement (aucune logique) : 3 types ajoutés (Glace, Foudre, Air → gamme initiale de 9 types, table
 * extensible), 8 espèces fossiles ORIGINALES (une par type hors Roche, déjà couvert par Lithor) et leurs 8 éditions
 * limitées (20 œufs chacune, canal minage seulement, palier 250 m). Lithor et l'Édition fondatrice restent inchangés ;
 * Taupyre (parrainage), Mousselin (premier œuf), Opalisse (recette) et Niviko (Noël) ne deviennent JAMAIS des drops fossiles.
 *
 * Noms : originaux, prononçables, identiques dans toutes les langues (aucune espèce, nom ni design repris d'un jeu existant).
 * Régime (`diet`) : MÉTADONNÉE propre à l'espèce (coordination #170), sans aucun effet (pas de nourrissage) — équilibre
 * proposé sur la gamme fossile de 9 : 3 herbivores, 3 carnivores, 3 omnivores (Lithor proposé omnivore, non modifié ici).
 * Incubation : paramètres NORMAUX identiques à Lithor (24 h depuis #216, 1 charbon/h, réserve 24, soin 48 h), réglables au panel.
 */

const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const VARIANT_NORMAL = { id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') };
const INCUBATION = { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 48, careExpired: 'slow', slowPct: 50 };
const ORIGINAL = 'an original creature, not resembling any existing franchise character.';

const FOSSIL_TYPES_177 = [
  { id: 'glace', icon: '🧊', color: '#7fcfe8', sort: 70, names: N('Glace', 'Ice', 'IJs', 'Hielo') },
  { id: 'foudre', icon: '⚡', color: '#e8c234', sort: 80, names: N('Foudre', 'Lightning', 'Bliksem', 'Rayo') },
  { id: 'air', icon: '🌬️', color: '#a9c4dc', sort: 90, names: N('Air', 'Air', 'Lucht', 'Aire') },
];

const sp = (o) => ({ rarity: 'legendaire', status: 'active', incubation: { ...INCUBATION }, variancePct: 10, staminaMax: 100, ...o });

const FOSSIL_SPECIES_177 = [
  sp({ id: 'cendrako', typeId: 'feu', icon: '🦎', color: '#d4552a', diet: 'carnivore', dietDetail: 'insectivore',
    names: N('Cendrako', 'Cendrako', 'Cendrako', 'Cendrako'),
    descriptions: N('Petite salamandre de magma figée dans la cendre depuis des millénaires. Les fissures de sa peau rougeoient quand elle chasse les insectes des galeries.',
      'A small magma salamander frozen in ash for millennia. The cracks in its skin glow red when it hunts tunnel insects.',
      'Een kleine magmasalamander, al millennia in as gestold. De barsten in zijn huid gloeien rood wanneer hij op gang-insecten jaagt.',
      'Una pequeña salamandra de magma petrificada en ceniza durante milenios. Las grietas de su piel brillan en rojo cuando caza insectos de las galerías.'),
    briefs: {
      creature: { subject: 'A small original magma salamander creature named Cendrako, standing on four short legs',
        details: `Slender lizard-like body covered with dark basalt-grey scales, glowing orange-red lava cracks running along its back and tail, a small crest of ember spikes on its head, bright yellow eyes, curious and lively look; ${ORIGINAL}`,
        palette: 'Palette: dark basalt grey and charcoal, glowing lava orange and ember red, touches of warm yellow.' },
      egg: { subject: 'A fossilised volcanic egg of the same magma salamander creature, standing upright',
        details: 'Oval egg of dark porous basalt rock with a fossil texture, crossed by thin glowing lava-orange cracks, a few tiny ember flecks on its surface; same basalt and lava materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: dark basalt grey, glowing lava orange cracks.' },
    },
    stats: { hp: 120, atk: 17, def: 11, shield: 8, speed: 14 },
    skills: { active: [{ id: 'jet_cendre', names: N('Jet de cendre', 'Ash burst', 'Asstoot', 'Chorro de ceniza'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'peau_magma', names: N('Peau de magma', 'Magma skin', 'Magmahuid', 'Piel de magma') }] },
    variants: [VARIANT_NORMAL, { id: 'obsidienne', weight: 5, names: N('Obsidienne', 'Obsidian', 'Obsidiaan', 'Obsidiana') }] }),

  sp({ id: 'fougerol', typeId: 'nature', icon: '🌿', color: '#4f9a3c', diet: 'herbivore',
    names: N('Fougerol', 'Fougerol', 'Fougerol', 'Fougerol'),
    descriptions: N('Petit tatou des forêts primitives, enroulé dans la tourbe fossile. Des crosses de fougère poussent entre les plaques de sa carapace.',
      'A small armadillo from primeval forests, curled up in fossil peat. Fern fronds grow between the plates of its shell.',
      'Een klein gordeldier uit oerbossen, opgerold in fossiel veen. Tussen de platen van zijn schild groeien varenkrullen.',
      'Un pequeño armadillo de los bosques primitivos, enrollado en turba fósil. Entre las placas de su caparazón crecen brotes de helecho.'),
    briefs: {
      creature: { subject: 'A small original fern armadillo creature named Fougerol, standing on four short legs',
        details: `Rounded body protected by a banded shell of mossy olive-brown plates, small curled fern fronds sprouting between the plates, a pointed snout, small round ears, gentle dark eyes, calm and friendly look; ${ORIGINAL}`,
        palette: 'Palette: olive brown and bark brown shell, fresh fern green fronds, warm beige face and belly.' },
      egg: { subject: 'A fossilised egg of the same fern armadillo creature, standing upright',
        details: 'Oval egg of compressed dark peat and brown stone with a fossil fern leaf imprint on its shell, a few tiny green fern sprouts curling out of small cracks; same peat, bark and fern materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: dark peat brown and bark brown, small fresh fern green sprouts.' },
    },
    stats: { hp: 150, atk: 9, def: 18, shield: 12, speed: 7 },
    skills: { active: [{ id: 'roulade_carapace', names: N('Roulade blindée', 'Armored roll', 'Pantserrol', 'Voltereta blindada'), cost: 15, cooldownS: 25 }],
      passive: [{ id: 'seve_ancienne', names: N('Sève ancienne', 'Ancient sap', 'Oud sap', 'Savia antigua') }] },
    variants: [VARIANT_NORMAL, { id: 'automnale', weight: 5, names: N('Automnale', 'Autumnal', 'Herfstig', 'Otoñal') }] }),

  sp({ id: 'nacrelle', typeId: 'eau', icon: '🐚', color: '#3a8fc9', diet: 'carnivore', dietDetail: 'piscivore',
    names: N('Nacrelle', 'Nacrelle', 'Nacrelle', 'Nacrelle'),
    descriptions: N('Petite loutre des lacs souterrains, fossilisée dans une coquille de nacre. Elle plonge dans les nappes obscures pour pêcher des poissons aveugles.',
      'A small otter of underground lakes, fossilised inside a mother-of-pearl shell. It dives into dark pools to catch blind fish.',
      'Een kleine otter van ondergrondse meren, versteend in een parelmoeren schelp. Hij duikt in donkere poelen om blinde vissen te vangen.',
      'Una pequeña nutria de los lagos subterráneos, fosilizada en una concha de nácar. Se zambulle en aguas oscuras para pescar peces ciegos.'),
    briefs: {
      creature: { subject: 'A small original cave otter creature named Nacrelle, sitting upright',
        details: `Sleek otter-like body with deep blue-teal fur, small iridescent mother-of-pearl scales on its back and tail, webbed paws, long whiskers, big shiny dark eyes, playful look; ${ORIGINAL}`,
        palette: 'Palette: deep teal and ocean blue fur, iridescent pearl white and pale pink nacre scales, silver whiskers.' },
      egg: { subject: 'A fossilised egg of the same cave otter creature, standing upright',
        details: 'Oval egg shaped like a smooth river stone of dark blue-grey rock with spiral fossil shell patterns, a few iridescent mother-of-pearl patches and tiny water droplets on its surface; same stone and nacre materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: dark blue-grey stone, iridescent pearl white and teal nacre.' },
    },
    stats: { hp: 115, atk: 14, def: 11, shield: 10, speed: 16 },
    skills: { active: [{ id: 'vague_nacree', names: N('Vague nacrée', 'Pearl wave', 'Parelgolf', 'Ola nacarada'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'nage_abyssale', names: N('Nage des abysses', 'Abyss swim', 'Diepzeezwemmen', 'Nado abisal') }] },
    variants: [VARIANT_NORMAL, { id: 'perlee', weight: 5, names: N('Perlée', 'Pearly', 'Parelachtig', 'Perlada') }] }),

  sp({ id: 'prismalo', typeId: 'cristal', icon: '🦇', color: '#9a78e0', diet: 'omnivore',
    names: N('Prismalo', 'Prismalo', 'Prismalo', 'Prismalo'),
    descriptions: N('Petite chauve-souris des géodes, aux ailes de quartz translucide. Elle grignote des baies de grotte et des cristaux tendres, et décompose la lumière en arcs-en-ciel.',
      'A small geode bat with translucent quartz wings. It nibbles cave berries and soft crystals, and splits light into rainbows.',
      'Een kleine geodevleermuis met doorschijnende kwartsvleugels. Hij knabbelt aan grotbessen en zachte kristallen en breekt licht in regenbogen.',
      'Un pequeño murciélago de las geodas con alas de cuarzo translúcido. Mordisquea bayas de cueva y cristales blandos, y descompone la luz en arcoíris.'),
    briefs: {
      creature: { subject: 'A small original geode bat creature named Prismalo, perched with its wings half open',
        details: `Small furry lavender-grey body, two wings made of translucent faceted quartz crystal panels with violet and pale cyan reflections, big pointed ears, large bright violet eyes, cute and curious look; ${ORIGINAL}`,
        palette: 'Palette: soft lavender grey fur, translucent amethyst violet and pale cyan quartz, small white highlights.' },
      egg: { subject: 'A fossilised geode egg of the same crystal bat creature, standing upright',
        details: 'Oval egg with a rough grey-brown stone shell slightly cracked open on one side, revealing glowing violet amethyst and pale cyan quartz crystals inside; same stone and quartz materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: grey-brown stone shell, glowing amethyst violet and pale cyan crystals.' },
    },
    stats: { hp: 105, atk: 13, def: 12, shield: 14, speed: 15 },
    skills: { active: [{ id: 'eclat_prisme', names: N('Éclat de prisme', 'Prism flash', 'Prismaflits', 'Destello de prisma'), cost: 20, cooldownS: 30 }],
      passive: [{ id: 'echo_cristallin', names: N('Écho cristallin', 'Crystal echo', 'Kristalecho', 'Eco cristalino') }] },
    variants: [VARIANT_NORMAL, { id: 'aurore', weight: 5, names: N('Aurore', 'Dawn', 'Dageraad', 'Aurora') }] }),

  sp({ id: 'glaisor', typeId: 'terre', icon: '🐞', color: '#9c6a36', diet: 'herbivore',
    names: N('Glaisor', 'Glaisor', 'Glaisor', 'Glaisor'),
    descriptions: N('Gros scarabée fouisseur des couches d\'argile, endormi sous la mine depuis des âges. Il se nourrit de racines et façonne des galeries parfaitement rondes.',
      'A big burrowing beetle from the clay layers, asleep under the mine for ages. It feeds on roots and shapes perfectly round tunnels.',
      'Een grote gravende kever uit de kleilagen, al eeuwen onder de mijn in slaap. Hij eet wortels en vormt perfect ronde gangen.',
      'Un gran escarabajo excavador de las capas de arcilla, dormido bajo la mina desde hace eras. Se alimenta de raíces y moldea galerías perfectamente redondas.'),
    briefs: {
      creature: { subject: 'A small original clay beetle creature named Glaisor, standing on six short legs',
        details: `Round sturdy beetle body with a smooth terracotta and ochre clay shell decorated with simple engraved spiral patterns, a short rounded horn, strong digging front legs, small friendly amber eyes; ${ORIGINAL}`,
        palette: 'Palette: terracotta orange-brown, ochre and warm sand, dark brown legs, amber eyes.' },
      egg: { subject: 'A fossilised clay egg of the same beetle creature, standing upright',
        details: 'Oval egg of fired terracotta clay with a cracked earthen texture and engraved spiral patterns, a few small pebbles and dry roots stuck to its base; same clay and earth materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: terracotta orange-brown, ochre and sand, dark brown cracks.' },
    },
    stats: { hp: 155, atk: 11, def: 17, shield: 11, speed: 6 },
    skills: { active: [{ id: 'charge_argile', names: N('Charge d\'argile', 'Clay charge', 'Kleistoot', 'Carga de arcilla'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'cuirasse_terre', names: N('Cuirasse de terre', 'Earth armor', 'Aardpantser', 'Coraza de tierra') }] },
    variants: [VARIANT_NORMAL, { id: 'cuite', weight: 5, names: N('Cuite', 'Fired', 'Gebakken', 'Cocida') }] }),

  sp({ id: 'frimal', typeId: 'glace', icon: '🦊', color: '#7fcfe8', diet: 'carnivore',
    names: N('Frimal', 'Frimal', 'Frimal', 'Frimal'),
    descriptions: N('Petit renard des glaciers enfouis, conservé intact dans un bloc de glace millénaire. Sa queue de givre laisse un sillage de flocons.',
      'A small fox from buried glaciers, preserved intact in a thousand-year-old block of ice. Its frosty tail leaves a trail of snowflakes.',
      'Een kleine vos uit begraven gletsjers, ongeschonden bewaard in een eeuwenoud ijsblok. Zijn rijpstaart laat een spoor van sneeuwvlokken achter.',
      'Un pequeño zorro de los glaciares enterrados, conservado intacto en un bloque de hielo milenario. Su cola de escarcha deja una estela de copos.'),
    briefs: {
      creature: { subject: 'A small original ice fox creature named Frimal, standing on four slender legs',
        details: `Slim fox-like body with thick pale blue-white fur, a large fluffy tail ending in translucent ice crystals, small icicle tufts on its ears, sharp bright cyan eyes, alert and proud look; ${ORIGINAL}`,
        palette: 'Palette: frosty white and pale ice blue fur, translucent glacier cyan crystals, dark grey nose.' },
      egg: { subject: 'A fossilised egg of the same ice fox creature, standing upright',
        details: 'Oval egg trapped inside clear glacier ice, its pale grey stone shell visible through the frosted translucent ice layer, small frost crystals and fine cracks on the surface; same glacier ice and frost materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: translucent glacier cyan ice, pale grey stone, frosty white.' },
    },
    stats: { hp: 110, atk: 16, def: 11, shield: 9, speed: 16 },
    skills: { active: [{ id: 'morsure_givre', names: N('Morsure de givre', 'Frost bite', 'Rijpbeet', 'Mordisco de escarcha'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'fourrure_glaciaire', names: N('Fourrure glaciaire', 'Glacial fur', 'Gletsjervacht', 'Pelaje glacial') }] },
    variants: [VARIANT_NORMAL, { id: 'boreale', weight: 5, names: N('Boréale', 'Boreal', 'Noordelijk', 'Boreal') }] }),

  sp({ id: 'fulgaro', typeId: 'foudre', icon: '⚡', color: '#e8c234', diet: 'omnivore',
    names: N('Fulgaro', 'Fulgaro', 'Fulgaro', 'Fulgaro'),
    descriptions: N('Petit furet des orages anciens, figé dans une fulgurite de sable vitrifié. Sa fourrure crépite d\'étincelles quand il est content.',
      'A small ferret of ancient storms, frozen inside a fulgurite of glassy sand. Its fur crackles with sparks when it is happy.',
      'Een kleine fret van oude onweders, gestold in een fulguriet van verglaasd zand. Zijn vacht knettert van de vonken als hij blij is.',
      'Un pequeño hurón de tormentas antiguas, petrificado en una fulgurita de arena vitrificada. Su pelaje chisporrotea de chispas cuando está contento.'),
    briefs: {
      creature: { subject: 'A small original storm ferret creature named Fulgaro, standing on four short legs',
        details: `Long slender ferret-like body with slate-grey fur and bright yellow zigzag stripes, tiny electric sparks crackling at the tip of its tail and ears, lively bright golden eyes, energetic and mischievous look; ${ORIGINAL}`,
        palette: 'Palette: slate grey and dark blue-grey fur, electric yellow and white-gold sparks, golden eyes.' },
      egg: { subject: 'A fossilised egg of the same storm ferret creature, standing upright',
        details: 'Oval egg of dark glassy fulgurite stone with a vitrified sandy texture, branching bright yellow lightning-shaped cracks across its shell, a few tiny sparks; same stone and lightning materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: dark slate grey glassy stone, glowing electric yellow cracks.' },
    },
    stats: { hp: 100, atk: 16, def: 9, shield: 10, speed: 19 },
    skills: { active: [{ id: 'arc_electrique', names: N('Arc électrique', 'Electric arc', 'Vonkboog', 'Arco eléctrico'), cost: 20, cooldownS: 25 }],
      passive: [{ id: 'charge_statique', names: N('Charge statique', 'Static charge', 'Statische lading', 'Carga estática') }] },
    variants: [VARIANT_NORMAL, { id: 'orageuse', weight: 5, names: N('Orageuse', 'Stormy', 'Stormachtig', 'Tormentosa') }] }),

  sp({ id: 'aerolo', typeId: 'air', icon: '🪶', color: '#a9c4dc', diet: 'herbivore',
    names: N('Aerolo', 'Aerolo', 'Aerolo', 'Aerolo'),
    descriptions: N('Petit planeur à plumes des falaises disparues, pris dans une pierre ponce légère comme l\'air. Il se nourrit de graines portées par le vent.',
      'A small feathered glider from vanished cliffs, caught in a pumice stone as light as air. It feeds on seeds carried by the wind.',
      'Een kleine gevederde zweefvlieger van verdwenen kliffen, gevangen in puimsteen zo licht als lucht. Hij eet zaden die de wind meevoert.',
      'Un pequeño planeador emplumado de acantilados desaparecidos, atrapado en una piedra pómez ligera como el aire. Se alimenta de semillas que trae el viento.'),
    briefs: {
      creature: { subject: 'A small original feathered glider creature named Aerolo, with its gliding membranes spread',
        details: `Small round body with soft sky-blue and white feathers, wide wing-like gliding membranes edged with long pale feathers, a fluffy swirl-shaped tail like a little gust of wind, big gentle grey-blue eyes, light and airy look; ${ORIGINAL}`,
        palette: 'Palette: soft sky blue, cloud white and pale silver grey feathers, touches of misty lilac.' },
      egg: { subject: 'A fossilised egg of the same feathered glider creature, standing upright',
        details: 'Oval egg of light pale grey pumice stone with a porous airy texture, delicate swirling wind-like patterns and a few fossil feather imprints on its shell; same pumice and feather materials as the reference creature, but only the egg is visible.',
        palette: 'Palette: pale grey pumice, cloud white and soft sky blue swirls.' },
    },
    stats: { hp: 95, atk: 11, def: 10, shield: 12, speed: 20 },
    skills: { active: [{ id: 'rafale', names: N('Rafale', 'Gust', 'Windvlaag', 'Ráfaga'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'vol_plane', names: N('Vol plané', 'Glide', 'Zweefvlucht', 'Vuelo planeado') }] },
    variants: [VARIANT_NORMAL, { id: 'nuageuse', weight: 5, names: N('Nuageuse', 'Cloudy', 'Bewolkt', 'Nublada') }] }),
];

const TYPE_NAMES = Object.fromEntries([
  ['feu', N('Feu', 'Fire', 'Vuur', 'Fuego')], ['nature', N('Nature', 'Nature', 'Natuur', 'Naturaleza')], ['eau', N('Eau', 'Water', 'Water', 'Agua')],
  ['cristal', N('Cristal', 'Crystal', 'Kristal', 'Cristal')], ['terre', N('Terre', 'Earth', 'Aarde', 'Tierra')],
  ...FOSSIL_TYPES_177.map(t => [t.id, t.names]),
]);

/** Éditions fossiles (brouillon jusqu'à la décision #177 : visuels définitifs + fiche publiée). Canal minage seulement. */
const FOSSIL_CAP = 20;
const FOSSIL_EDITIONS_177 = FOSSIL_SPECIES_177.map(s => {
  const t = TYPE_NAMES[s.typeId];
  return { id: `fossile_${s.typeId}`, speciesId: s.id, cap: FOSSIL_CAP, status: 'draft', minDepth: 250, fossil: true,
    names: N(`Édition fossile ${t.fr}`, `${t.en} fossil edition`, `Fossieleditie ${t.nl}`, `Edición fósil ${t.es}`),
    channels: { mining: FOSSIL_CAP } };
});

/** Régime proposé pour Lithor (métadonnée, NON écrite sur sa fiche : #170 tranchera). */
const LITHOR_DIET_PROPOSAL = 'omnivore';

module.exports = { FOSSIL_TYPES_177, FOSSIL_SPECIES_177, FOSSIL_EDITIONS_177, FOSSIL_CAP, LITHOR_DIET_PROPOSAL };
