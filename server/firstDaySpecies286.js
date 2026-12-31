'use strict';
/**
 * firstDaySpecies286.js — Digling des missions du premier du mois (#286, GO du propriétaire du 31/12/2026). Données seulement ; la règle
 * d'attribution est dans firstDayEgg.js. Édition OUVERTE (aucun quota), canal « event » mais œuf ORDINAIRE : il se couve dans l'incubateur
 * habituel, tout de suite ou des mois plus tard. L'édition ne porte jamais le nom de l'espèce (elle est visible avant l'éclosion).
 */
const { sp, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N } = require('./progressEggs206');

const EDITION_ID = 'premier_du_mois';

const SPECIES_286 = [
  sp({ id: 'avelyr', name: 'Avelyr', rarity: 'rare', hours: 18, typeId: 'cristal', icon: '🌅', color: '#e3b04b', diet: 'herbivore',
    descriptions: N('Petit sauteur aux longues oreilles serties de cristaux dorés. Il grimpe en haut des galeries pour ne jamais manquer le premier lever de soleil.',
      'A little hopper with long ears set with golden crystals. It climbs to the top of the tunnels so it never misses the first sunrise.',
      'Een kleine springer met lange oren vol gouden kristallen. Hij klimt naar de top van de gangen om nooit de eerste zonsopgang te missen.',
      'Un pequeño saltador de largas orejas engastadas con cristales dorados. Sube a lo alto de las galerías para no perderse nunca el primer amanecer.'),
    briefs: {
      creature: { subject: 'A small original sunrise jerboa creature named Avelyr, standing upright on two long hind legs',
        details: `Compact round jerboa-like body with short soft turquoise fur fading to warm cream on the belly, two very tall upright ears edged with small faceted golden crystals, a collar of tiny golden crystals, small front paws held together, a long thin tail ending in a half-disc fan of faceted golden crystals shaped like a rising sun, large bright amber eyes, curious adventurous look, no floating shards, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: turquoise and teal fur, warm cream belly, translucent golden and pale peach crystals, amber eyes.' },
      egg: { subject: 'A small egg of the same sunrise creature, standing upright',
        details: `Single oval egg with a smooth turquoise shell, a half-disc fan of faceted golden crystals like a rising sun set into its lower front, a few thin golden lines rising from it like rays, warm cream base, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: turquoise, teal, warm cream, translucent gold and pale peach.' },
    },
    stats: { hp: 104, atk: 14, def: 11, shield: 14, speed: 20 },
    skills: { active: [{ id: 'eclat_aurore', names: N('Éclat d\'aurore', 'Dawn flash', 'Ochtendflits', 'Destello del alba'), cost: 14, cooldownS: 20 }],
      passive: [{ id: 'bond_matinal', names: N('Bond matinal', 'Morning leap', 'Ochtendsprong', 'Salto matutino') }] },
    variants: [VARIANT_NORMAL, { id: 'rosee', weight: 5, names: N('Rosée', 'Rosy', 'Rozig', 'Rosada') }] }),
];

const EDITIONS_286 = [
  { id: EDITION_ID, speciesId: 'avelyr', cap: 1_000_000, status: 'draft', minDepth: 0, open: true,
    names: N('Premier du mois', 'First of the month', 'Eerste van de maand', 'Primero de mes'),
    channels: { event: 1_000_000 } },
];

module.exports = { EDITION_ID, SPECIES_286, EDITIONS_286 };
