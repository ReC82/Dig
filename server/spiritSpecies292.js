'use strict';
/**
 * spiritSpecies292.js — type Esprit et son premier Digling (#292, GO du propriétaire du 31/12/2026). Données seulement ; la quête est dans grimoire.js.
 *
 * TYPE ESPRIT, dixième type : NEUTRE partout où une règle dépend du type. Combats : aucune affinité (typeMultiplier vaut 1). Climats (#279/#283) : jamais le type
 * fragile, donc jamais malade, mais aucun jour de récolte ou de découverte à lui non plus ; seuls les effets « tous les types » le concernent. Sceaux : les
 * universels. Vitesse d'expédition : moyenne des neuf autres. Les quotas, chances et cases des neuf types ne changent pas.
 * L'édition ne porte jamais le nom de l'espèce (elle est visible avant l'éclosion). Ordinaire : incubateur habituel, tout de suite ou des mois plus tard.
 */
const { sp, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N } = require('./progressEggs206');

const EDITION_ID = 'grimoire_voiles';
const TYPE_292 = { id: 'esprit', icon: '👻', color: '#b9a7f2', sort: 100, names: { ...N('Esprit', 'Spirit', 'Geest', 'Espíritu'), it: 'Spirito' } };

const SPECIES_292 = [
  sp({ id: 'evanyth', name: 'Evanyth', rarity: 'epique', hours: 24, typeId: 'esprit', icon: '👻', color: '#b9a7f2', diet: 'omnivore',
    descriptions: N('Petite genette à moitié transparente, curieuse de tout. Elle feuillette les vieux livres du bout de la patte et disparaît dès qu\'on tourne la page.',
      'A small half-transparent genet, curious about everything. It leafs through old books with the tip of its paw and vanishes as soon as you turn the page.',
      'Een kleine, half doorzichtige genetkat die overal nieuwsgierig naar is. Ze bladert met haar pootje in oude boeken en verdwijnt zodra je de bladzijde omslaat.',
      'Una pequeña gineta medio transparente que siente curiosidad por todo. Hojea libros viejos con la punta de la pata y desaparece en cuanto pasas la página.'),
    briefs: {
      creature: { subject: 'A small original veil spirit genet creature named Evanyth, sitting upright with its head tilted in curiosity',
        details: `Slender genet-like body with soft pearl-lavender fur that becomes gently translucent towards its paws and tail, rows of small glowing pale teal rounded markings along its flanks, two long flowing ribbon-like veils growing from behind its big rounded ears and draping over its back, a very long tail that unrolls into a soft semi-transparent veil, large friendly luminous teal eyes, tiny dark nose, gentle and curious look, not scary, no skull, no floating particles, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: pearl lavender and pale violet fur, translucent lilac veils, luminous pale teal markings and eyes, warm cream face.' },
      egg: { subject: 'A small egg of the same veil spirit creature, standing upright',
        details: `Single oval egg with a smooth pearl-lavender shell, wrapped in flowing translucent lilac veil-like bands that swirl around it, soft luminous pale teal scrolls glowing in its shell, warm cream base, no floating particles, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: pearl lavender, translucent lilac, luminous pale teal, warm cream.' },
    },
    stats: { hp: 108, atk: 15, def: 12, shield: 16, speed: 17 },
    skills: { active: [{ id: 'murmure_voile', names: N('Murmure du voile', 'Veil whisper', 'Fluistering van de sluier', 'Susurro del velo'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'pas_feutre', names: N('Pas de brume', 'Mist step', 'Nevelpas', 'Paso de bruma') }] },
    variants: [VARIANT_NORMAL, { id: 'opaline', weight: 5, names: N('Opaline', 'Opaline', 'Opaal', 'Opalina') }] }),
];

const EDITIONS_292 = [
  { id: EDITION_ID, speciesId: 'evanyth', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
    names: N('Grimoire des voiles', 'Grimoire of Veils', 'Grimoire van de Sluiers', 'Grimorio de los Velos'), channels: { event: 1_000_000 } },
];

module.exports = { EDITION_ID, TYPE_292, SPECIES_292, EDITIONS_292 };
