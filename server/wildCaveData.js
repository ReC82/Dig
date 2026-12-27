'use strict';
/**
 * wildCaveData.js — Grotte de recette, espèce et édition proposées (#184). Données seulement, aucune logique.
 *
 * Une grotte = des étapes reliées par `requires` (étapes à gagner d'abord). La première est linéaire ; un embranchement s'écrit avec
 * deux étapes qui exigent la même, sans changer le code. Le nid s'ouvre quand toutes ses étapes requises sont gagnées.
 */
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

/** Espèce exclusive proposée : fiche en BROUILLON (ni bestiaire public, ni drop, ni achat). Nom identique partout. */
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
  incubation: { durationHours: 96, fuelPerHour: 1, reserveMax: 48, careIntervalHours: 24, careExpired: 'pause', slowPct: 0 },
};

/** Édition cavernicole : canal « cave » seulement, brouillon. Les œufs de recette sont synthétiques (aucun quota consommé). */
const EDITION = { id: 'cavernicole', speciesId: 'karsto', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
  names: N('Édition cavernicole', 'Cave edition', 'Grotteneditie', 'Edición cavernícola'), channels: { cave: 1_000_000 } };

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
const POSES = { karsto: KARSTO_POSES, b686e74ab6f91349: KARSTO_POSES };
const posesOf = image => { const m = /([^/]+)\.webp$/.exec(String(image ?? '')); return (m && Object.hasOwn(POSES, m[1]) && POSES[m[1]]) || null; };

module.exports = { posesOf, LEVELS, TRIAL, VISUALS, PROVISIONAL, KARSTO, EDITION, CAVES };
