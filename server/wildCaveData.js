'use strict';
/**
 * wildCaveData.js — Grottes sauvages, une par niveau, avec leur espèce exclusive et son édition (#184). Données seulement, aucune logique.
 *
 * Une grotte = des étapes reliées par `requires` (étapes à gagner d'abord). La première est linéaire ; un embranchement s'écrit avec
 * deux étapes qui exigent la même, sans changer le code. Le nid s'ouvre quand toutes ses étapes requises sont gagnées.
 */
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

/** Espèces exclusives : fiches livrées en BROUILLON, publiées une fois par wildCave.applyRealOpening. Nom identique partout. */
const KARSTO = {
  id: 'karsto', rarity: 'epique', icon: '🦔', color: '#c9b48a', status: 'active', typeId: 'roche', diet: 'carnivore', dietDetail: 'insectivore',
  names: N('Karsto', 'Karsto', 'Karsto', 'Karsto'),
  descriptions: N('Petit hérisson des grottes calcaires, au dos couvert de stalagmites. La colonie se relaie devant le nid et ne laisse passer que ceux qui font leurs preuves.',
    'A small hedgehog of limestone caves, its back covered in stalagmites. The colony takes turns guarding the nest and only lets the worthy through.',
    'Een kleine egel uit kalksteengrotten, met stalagmieten op zijn rug. De kolonie bewaakt om beurten het nest en laat alleen door wie zich bewijst.',
    'Un pequeño erizo de las cuevas calizas, con el lomo cubierto de estalagmitas. La colonia se turna para vigilar el nido y solo deja pasar a quien lo merece.'),
  briefs: {
    creature: { subject: 'A small original limestone hedgehog creature named Karsto, standing on four short legs',
      details: 'Rounded sturdy body, its whole back covered with smooth cream-coloured stalagmite spikes whose tips glow softly teal, warm beige face with a short pointed snout, small round ears, big gentle dark teal eyes, patches of glowing teal cave moss on its flanks, brave and curious look; an original creature, not resembling any existing franchise character.',
      palette: 'Palette: cream and warm beige limestone, soft brown legs and snout, glowing teal tips and moss.' },
    egg: { subject: 'A limestone cave egg of the same stalagmite hedgehog creature, standing upright',
      details: 'Oval egg of layered cream limestone with fine flowing calcite bands, a crown of three tiny stalagmites around its base and thin glowing teal veins; same limestone and glowing moss materials as the reference creature, but only the egg is visible.',
      palette: 'Palette: cream and beige limestone bands, thin glowing teal veins.' },
  },
  stats: { hp: 125, atk: 12, def: 15, shield: 12, speed: 9 }, variancePct: 10, staminaMax: 100,
  skills: { active: [{ id: 'pluie_stalactites', names: N('Pluie de stalactites', 'Stalactite rain', 'Stalactietenregen', 'Lluvia de estalactitas'), cost: 15, cooldownS: 20 }],
    passive: [{ id: 'dos_calcaire', names: N('Dos de calcaire', 'Limestone back', 'Kalkstenen rug', 'Lomo de caliza') }] },
  variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'nacree', weight: 5, names: N('Nacrée', 'Pearly', 'Parelmoer', 'Nacarada') }],
  incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 },
};

/** Niveau 2 : cloporte de basalte (GO du propriétaire du 27/12/2026). Nom inventé, sans collision trouvée le 28/12. */
const HEXLO = {
  id: 'hexlo', rarity: 'epique', icon: '🐞', color: '#e08a3c', status: 'active', typeId: 'feu', diet: 'herbivore',
  names: N('Hexlo', 'Hexlo', 'Hexlo', 'Hexlo'),
  descriptions: N('Petit cloporte cuirassé de plaques de basalte à six côtés. Il dort contre les roches encore tièdes et se roule en boule dès qu\'on approche du nid.',
    'A small woodlouse armoured with six-sided basalt plates. It sleeps against rocks that are still warm and rolls into a ball when anyone nears the nest.',
    'Een kleine pissebed met een pantser van zeshoekige basaltplaten. Hij slaapt tegen nog lauwe rotsen en rolt zich op zodra iemand het nest nadert.',
    'Una pequeña cochinilla acorazada con placas de basalto de seis lados. Duerme contra las rocas aún tibias y se hace una bola en cuanto alguien se acerca al nido.'),
  briefs: {
    creature: { subject: 'A small original armoured roly-poly woodlouse creature named Hexlo, standing low on several short stubby legs, its head turned to the left',
      details: 'Plump domed body covered with overlapping rows of smooth dark basalt plates, each plate a clear hexagon, thin warm amber light glowing in the seams between the plates, a soft round cream-tan face with big friendly amber-brown eyes, two short curved antennae with small glowing amber tips, tiny rounded tan legs, brave and gentle look; an original creature, not resembling any existing franchise character.',
      palette: 'Palette: charcoal and slate grey basalt plates, warm amber glowing seams, cream-tan face and legs.' },
    egg: { subject: 'A basalt cave egg of the same armoured hexagon-plated creature, standing upright',
      details: 'Oval egg whose shell is made of fitted dark basalt hexagons, thin warm amber light glowing in the seams, a low ring of tiny hexagonal basalt columns around its base; same basalt and amber materials as the reference creature, but only the egg is visible.',
      palette: 'Palette: charcoal and slate grey basalt, warm amber glowing seams.' },
  },
  stats: { hp: 115, atk: 14, def: 16, shield: 14, speed: 8 }, variancePct: 10, staminaMax: 100,
  skills: { active: [{ id: 'roulade_basalte', names: N('Roulade de basalte', 'Basalt roll', 'Basaltrol', 'Rodada de basalto'), cost: 15, cooldownS: 20 }],
    passive: [{ id: 'plaques_tiedes', names: N('Plaques tièdes', 'Warm plates', 'Lauwe platen', 'Placas tibias') }] },
  variants: [{ id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') }, { id: 'cuivree', weight: 5, names: N('Cuivrée', 'Coppery', 'Koperkleurig', 'Cobriza') }],
  incubation: { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 },
};

/** Éditions des grottes : canal « cave » seulement, sans limite de population (un œuf par compte et par grotte). */
const EDITION = { id: 'cavernicole', speciesId: 'karsto', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
  names: N('Édition cavernicole', 'Cave edition', 'Grotteneditie', 'Edición cavernícola'), channels: { cave: 1_000_000 } };
const EDITION_2 = { id: 'basaltique', speciesId: 'hexlo', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
  names: N('Édition basaltique', 'Basalt edition', 'Basalteditie', 'Edición basáltica'), channels: { cave: 1_000_000 } };
const SPECIES = [KARSTO, HEXLO], EDITIONS = [EDITION, EDITION_2];

const stage = (id, requires, level, names, foe) => ({ id, requires, level, names, ...foe });
const CAVES = [{
  id: 'calcaire', editionId: 'cavernicole', speciesId: 'karsto', level: 1,
  names: N('Grotte des Karstos', 'Karsto cave', 'Karstogrot', 'Cueva de los Karstos'),
  images: { scene: '/assets/creatures/caves/v2/calcaire.webp', arena: '/assets/creatures/caves/v2/arene-sol.webp', nest: '/assets/creatures/caves/v2/nid.webp' },
  stages: [
    stage('entree', [], 1, N('Entrée', 'Entrance', 'Ingang', 'Entrada'), { hp: 52, atk: 8, def: 8, shield: 0, speed: 8, pattern: ['strike', 'gather', 'smash'] }),
    stage('galerie', ['entree'], 2, N('Galerie basse', 'Low tunnel', 'Lage gang', 'Galería baja'), { hp: 62, atk: 9, def: 9, shield: 4, speed: 8, pattern: ['strike', 'strike', 'gather', 'smash'] }),
    stage('salle', ['galerie'], 3, N('Salle des piliers', 'Hall of pillars', 'Zuilenzaal', 'Sala de los pilares'), { hp: 66, atk: 10, def: 10, shield: 6, speed: 9, pattern: ['strike', 'shell', 'gather', 'smash'] }),
    stage('veilleur', ['salle'], 4, N('Pont des veilleurs', 'Watchers\' bridge', 'Brug der wachters', 'Puente de los vigías'), { hp: 70, atk: 11, def: 11, shield: 8, speed: 10, pattern: ['gather', 'smash', 'strike', 'shell'] }),
    stage('gardienne', ['veilleur'], 5, N('Gardienne du nid', 'Nest guardian', 'Nestwachter', 'Guardiana del nido'), { guardian: true, hp: 80, atk: 11, def: 12, shield: 10, speed: 10, pattern: ['strike', 'gather', 'smash', 'shell', 'strike'] }),
  ],
}, {
  id: 'basalte', editionId: 'basaltique', speciesId: 'hexlo', level: 2,
  names: N('Grotte des Hexlos', 'Hexlo cave', 'Hexlogrot', 'Cueva de los Hexlos'),
  images: { scene: '/assets/creatures/caves/v3/basalte.webp', arena: '/assets/creatures/caves/v3/basalte-arene.webp', nest: '/assets/creatures/caves/v3/basalte-nid.webp' },
  stages: [
    stage('faille', [], 1, N('Faille tiède', 'Warm rift', 'Lauwe kloof', 'Grieta tibia'), { hp: 62, atk: 10, def: 10, shield: 6, speed: 8, pattern: ['shell', 'strike', 'gather', 'smash'] }),
    stage('colonnes', ['faille'], 2, N('Forêt de colonnes', 'Forest of columns', 'Zuilenwoud', 'Bosque de columnas'), { hp: 68, atk: 10, def: 11, shield: 8, speed: 9, pattern: ['strike', 'gather', 'smash', 'shell'] }),
    stage('escalier', ['colonnes'], 3, N('Escalier des géants', 'Giants\' stairs', 'Reuzentrap', 'Escalera de los gigantes'), { hp: 72, atk: 11, def: 11, shield: 8, speed: 10, pattern: ['gather', 'smash', 'shell', 'strike'] }),
    stage('fournaise', ['escalier'], 4, N('Vieille fournaise', 'Old furnace', 'Oude oven', 'Viejo horno'), { hp: 76, atk: 11, def: 12, shield: 10, speed: 10, pattern: ['strike', 'gather', 'smash', 'gather', 'smash'] }),
    stage('doyenne', ['fournaise'], 5, N('Doyenne du nid', 'Nest elder', 'Nestoudste', 'Decana del nido'), { guardian: true, hp: 86, atk: 12, def: 12, shield: 12, speed: 11, pattern: ['shell', 'gather', 'smash', 'strike', 'gather', 'smash'] }),
  ],
}];

/**
 * NIVEAUX de grotte (arbitrage du propriétaire du 26/12/2026) : un niveau = un parcours complet, à ne pas confondre avec une étape.
 * `waitMinutes` : attente entre deux étapes gagnées, réglable dans le panel. Un niveau dont aucune entrée de CAVES ne porte le numéro est
 * « à venir ». Ajouter un niveau = une entrée de CAVES (id, étapes, espèce et édition propres) + ses repères dans public/js/wildCave.js.
 */
const LEVELS = [{ level: 1, waitMinutes: 60 }, { level: 2, waitMinutes: 120 }, { level: 3, waitMinutes: 240 }, { level: 4, waitMinutes: 480 }];

/** Essai gratuit : Digling prêté à qui n'en a pas encore, énergie propre à l'essai (15 rendus en 15 minutes). */
const TRIAL = { loanSpeciesId: 'mousselin', staminaMax: 100, staminaPerHour: 60 };

/** Visuels définitifs (API image, 26/12/2026) ; `PROVISIONAL` : dessins vectoriels de la première recette, encore cités par les bases à mettre à jour. */
const VISUALS = { creature: '/assets/creatures/caves/v2/karsto.webp', egg: '/assets/creatures/caves/v2/karsto-oeuf.webp' };
const PROVISIONAL = { creature: '/assets/creatures/caves/v1/karsto.webp', egg: '/assets/creatures/caves/v1/karsto-oeuf.webp' };

/** Poses de combat (#198), liées à l'illustration dont elles sont tirées (nom du fichier) : autre image appliquée dans l'atelier = pas de pose. */
const KARSTO_POSES = { shell: '/assets/creatures/caves/v2/karsto-boule.webp' };
const HEXLO_POSES = { shell: '/assets/creatures/caves/v3/hexlo-boule.webp' };
const POSES = { karsto: KARSTO_POSES, b686e74ab6f91349: KARSTO_POSES, f9885e7d30144dfd: HEXLO_POSES };
const posesOf = image => { const m = /([^/]+)\.webp$/.exec(String(image ?? '')); return (m && Object.hasOwn(POSES, m[1]) && POSES[m[1]]) || null; };

module.exports = { SPECIES, EDITIONS, HEXLO, posesOf, LEVELS, TRIAL, VISUALS, PROVISIONAL, KARSTO, EDITION, CAVES };
