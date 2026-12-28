'use strict';
/**
 * commonTypes224.js — trois derniers types communs (#224, GO du propriétaire du 28/12/2026) : Glace 150 m, Air 300 m, Foudre 600 m.
 *
 * Données seulement, même moteur et mêmes règles que les six paliers #206 (progressEggs206.js), qui ne changent pas : édition ouverte, canal
 * « progress », un œuf par palier et par compte à vie. Sleeto est le premier carnivore GÉNÉRALISTE commun (aucune spécialisation : insectes,
 * poisson, viande sauvage et cuir selon le lieu). Le régime appartient à l'espèce, jamais au type.
 */
const { sp, stepEdition, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N } = require('./progressEggs206');

const COMMON_SPECIES_224 = [
  sp({ id: 'sleeto', name: 'Sleeto', hours: 3, typeId: 'glace', icon: '🐾', color: '#8fd3ea', diet: 'carnivore',
    descriptions: N('Jeune lynx des neiges aux pattes larges comme des raquettes. Il suit une piste sans un bruit et revient toujours avec quelque chose.',
      'A young snow lynx with paws as wide as snowshoes. It follows a trail without a sound and always brings something back.',
      'Een jonge sneeuwlynx met poten zo breed als sneeuwschoenen. Hij volgt een spoor zonder geluid en brengt altijd iets mee terug.',
      'Un joven lince de las nieves con patas anchas como raquetas. Sigue un rastro sin hacer ruido y siempre vuelve con algo.'),
    briefs: {
      creature: { subject: 'A small original snow lynx cub creature named Sleeto, standing on four sturdy legs',
        details: `Compact lynx-like body with dense pale grey-blue fur and faint darker spots, very wide fluffy snowshoe paws, a thick cheek ruff whose tips are frosted with small ice chips, pointed ears with dark tufts, a short bobbed tail, focused icy green eyes, calm hunter look, no weapons, no blood; ${ORIGINAL}`,
        palette: 'Palette: pale grey-blue and frosty white fur, slate grey spots and ear tufts, small translucent ice chips, icy green eyes.' },
      egg: { subject: 'A small egg of the same snow lynx creature, standing upright',
        details: `Oval egg with a pale grey-blue shell with faint slate spots, its base wrapped in a crust of packed snow and small translucent ice chips; ${EGG_ONLY}`,
        palette: 'Palette: pale grey-blue, slate grey spots, frosty white, translucent ice.' },
    },
    stats: { hp: 95, atk: 12, def: 9, shield: 8, speed: 11 },
    skills: { active: [{ id: 'bond_neige', names: N('Bond de neige', 'Snow pounce', 'Sneeuwsprong', 'Salto de nieve'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'pas_feutres', names: N('Pas feutrés', 'Silent steps', 'Stille stappen', 'Pasos sigilosos') }] },
    variants: [VARIANT_NORMAL, { id: 'givree', weight: 5, names: N('Givrée', 'Frosted', 'Berijpt', 'Escarchada') }] }),

  sp({ id: 'wafto', name: 'Wafto', hours: 7, typeId: 'air', icon: '🌬️', color: '#b9d3e6', diet: 'herbivore',
    descriptions: N('Petite gerboise si légère qu\'un courant d\'air la soulève. Sa queue en duvet sème des graines partout où elle atterrit.',
      'A little jerboa so light that a draught can lift it. Its fluffy tail scatters seeds wherever it lands.',
      'Een kleine springmuis, zo licht dat een zuchtje wind hem optilt. Zijn donzige staart strooit zaadjes overal waar hij landt.',
      'Un pequeño jerbo tan ligero que una corriente de aire lo levanta. Su cola de pelusa esparce semillas allí donde aterriza.'),
    briefs: {
      creature: { subject: 'A small original jerboa creature named Wafto, standing upright on two long hind legs',
        details: `Tiny round body with very soft cream-white and pale sky-blue fur, huge thin rounded ears shaped like little sails, long slender hind legs, tiny front paws, a long thin tail ending in a big round dandelion seed puff, big soft brown eyes, light and dreamy look, no wings, no feathers; ${ORIGINAL}`,
        palette: 'Palette: cream white, pale sky blue, soft beige ears, white dandelion fluff.' },
      egg: { subject: 'A small egg of the same jerboa creature, standing upright',
        details: `Oval egg with a smooth matte cream-white shell with pale sky-blue swirls, nestled at its base in a soft ring of white dandelion seed fluff; ${EGG_ONLY}`,
        palette: 'Palette: cream white, pale sky blue swirls, white fluff.' },
    },
    stats: { hp: 85, atk: 9, def: 8, shield: 10, speed: 18 },
    skills: { active: [{ id: 'souffle_graines', names: N('Nuée de graines', 'Seed puff', 'Zaadwolk', 'Nube de semillas'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'corps_leger', names: N('Corps léger', 'Light body', 'Licht lijf', 'Cuerpo ligero') }] },
    variants: [VARIANT_NORMAL, { id: 'brume', weight: 5, names: N('Brume', 'Misty', 'Nevelig', 'Brumosa') }] }),

  sp({ id: 'rumblo', name: 'Rumblo', hours: 10, typeId: 'foudre', icon: '⚡', color: '#e3c545', diet: 'omnivore',
    descriptions: N('Marcassin d\'orage dont les soies se dressent avant chaque éclair. Il fouille le sol en grondant et mange tout ce qu\'il trouve.',
      'A storm piglet whose bristles stand up before every flash. It rummages through the ground, rumbling, and eats whatever it finds.',
      'Een onweersbiggetje waarvan de borstels overeind gaan staan voor elke flits. Hij wroet grommend in de grond en eet alles wat hij vindt.',
      'Un jabato de tormenta cuyas cerdas se erizan antes de cada relámpago. Hurga el suelo gruñendo y come todo lo que encuentra.'),
    briefs: {
      creature: { subject: 'A small original storm boar piglet creature named Rumblo, standing on four short legs',
        details: `Stocky young wild boar body with dark blue-grey fur, pale yellow stripes along its flanks shaped like soft zigzags, a crest of stiff bristles standing up along its back with a few tiny golden sparks at the tips, a round pinkish-grey snout, small floppy ears, short curled tail, cheerful amber eyes, no tusks; ${ORIGINAL}`,
        palette: 'Palette: dark blue-grey fur, pale yellow stripes, small golden sparks, pinkish-grey snout.' },
      egg: { subject: 'A small egg of the same storm boar piglet creature, standing upright',
        details: `Oval egg with a dark blue-grey shell crossed by pale yellow soft zigzag stripes, a few stiff bristles at the top with tiny golden sparks; ${EGG_ONLY}`,
        palette: 'Palette: dark blue-grey, pale yellow stripes, small golden sparks.' },
    },
    stats: { hp: 100, atk: 11, def: 10, shield: 8, speed: 10 },
    skills: { active: [{ id: 'charge_orage', names: N('Charge d\'orage', 'Storm charge', 'Onweersstoot', 'Carga de tormenta'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'soies_statiques', names: N('Soies statiques', 'Static bristles', 'Statische borstels', 'Cerdas estáticas') }] },
    variants: [VARIANT_NORMAL, { id: 'cuivree', weight: 5, names: N('Cuivrée', 'Coppery', 'Koperkleurig', 'Cobriza') }] }),
];

const STEPS_224 = [[150, 'sleeto'], [300, 'wafto'], [600, 'rumblo']];
const COMMON_EDITIONS_224 = STEPS_224.map(stepEdition);

module.exports = { COMMON_SPECIES_224, COMMON_EDITIONS_224, STEPS_224 };
