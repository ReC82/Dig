'use strict';
/**
 * progressEggs206.js — Œufs de progression garantis (#206, demande du propriétaire du 27/12/2026).
 *
 * Données seulement : 6 espèces COMMUNES (une par type parmi Roche, Nature, Feu, Eau, Terre, Cristal) et leurs 6 éditions, une
 * par palier de profondeur imposé (50, 100, 200, 400, 750, 1 000 m). Édition OUVERTE (aucune limite de population affichée),
 * canal « progress » seulement : jamais un drop, jamais le pool fossile #177.
 *
 * NOMS (consigne durable du propriétaire, 27/12/2026) : inventés, courts, identiques dans toutes les langues, sans accent ni jeu
 * de mots français ; racine anglaise simple si besoin (pebble, tuft, ember, ripple, clay, glint). À suivre pour toute future espèce.
 *
 * Incubation proposée : 2 h → 24 h selon le palier, réglable dans la fiche de l'espèce. La réserve de charbon couvre la durée
 * entière ; jusqu'à 12 h, le soin donné à la pose suffit. Sans chaleur ou sans soin, l'œuf attend sans rien perdre.
 */

const N = (fr, en, nl, es) => ({ fr, en, nl, es });
const same = n => N(n, n, n, n);
const ORIGINAL = 'cute rounded proportions, an original creature, not resembling any existing franchise character.';
const VARIANT_NORMAL = { id: 'normal', weight: 95, names: N('Normal', 'Normal', 'Normaal', 'Normal') };
const incubation = h => ({ durationHours: h, fuelPerHour: 1, reserveMax: Math.max(4, h), careIntervalHours: h > 12 ? 12 : 24, careExpired: 'pause', slowPct: 0 });

const sp = ({ hours, name, ...o }) => ({ rarity: 'commun', status: 'active', variancePct: 10, staminaMax: 100, names: same(name), incubation: incubation(hours), ...o });
const EGG_ONLY = 'same materials as the reference creature, but only the egg is visible.';

const PROGRESS_SPECIES_206 = [
  sp({ id: 'pebbo', name: 'Pebbo', hours: 2, typeId: 'roche', icon: '🪨', color: '#9aa1ab', diet: 'omnivore',
    descriptions: N('Petite boule de galets gris qui trottine derrière les mineurs. Quand il s\'endort, on le confond avec un caillou.',
      'A little ball of grey pebbles that trots along behind miners. When it falls asleep, it looks just like a stone.',
      'Een bolletje van grijze kiezels dat achter de mijnwerkers aan trippelt. Als hij slaapt, lijkt hij net een steen.',
      'Una bolita de guijarros grises que trota detrás de los mineros. Cuando se duerme, parece una piedra más.'),
    briefs: {
      creature: { subject: 'A small original pebble creature named Pebbo, standing on four short stubby legs',
        details: `Round body made of smooth overlapping grey river pebbles stacked like soft armour, a gentle rounded light-grey muzzle, big friendly dark eyes, two tiny round pebble ears, calm and trusting look; ${ORIGINAL}`,
        palette: 'Palette: light grey, slate grey and warm beige pebbles, cream muzzle, dark brown eyes.' },
      egg: { subject: 'A small egg of the same pebble creature, standing upright',
        details: `Oval egg whose shell is made of smooth rounded grey pebbles fitted together like cobblestones, a few beige pebbles among them; ${EGG_ONLY}`,
        palette: 'Palette: light grey, slate grey and warm beige.' },
    },
    stats: { hp: 100, atk: 8, def: 13, shield: 8, speed: 8 },
    skills: { active: [{ id: 'jet_galets', names: N('Jet de galets', 'Pebble toss', 'Kiezelworp', 'Lanzaguijarros'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'peau_galets', names: N('Peau de galets', 'Pebble skin', 'Kiezelhuid', 'Piel de guijarros') }] },
    variants: [VARIANT_NORMAL, { id: 'mouchetee', weight: 5, names: N('Mouchetée', 'Speckled', 'Gespikkeld', 'Moteada') }] }),

  sp({ id: 'tuftik', name: 'Tuftik', hours: 4, typeId: 'nature', icon: '🌱', color: '#6fb04e', diet: 'herbivore',
    descriptions: N('Une touffe de feuilles pousse sur sa tête et change de forme selon l\'humidité des galeries. Il adore se rouler dans l\'herbe fraîche.',
      'A tuft of leaves grows on its head and changes shape with the damp of the tunnels. It loves rolling in fresh grass.',
      'Op zijn kop groeit een pluk bladeren die van vorm verandert met de vochtigheid in de gangen. Hij rolt dolgraag door vers gras.',
      'Le crece un penacho de hojas en la cabeza que cambia de forma con la humedad de las galerías. Le encanta revolcarse en la hierba fresca.'),
    briefs: {
      creature: { subject: 'A small original leafy rodent creature named Tuftik, sitting upright on its hind legs',
        details: `Slim chipmunk-like body covered with short olive-green moss fur, a tall plume of fresh green leaves growing on top of its head, a bushy tail made of layered leaves, cream belly, small brown paws held together, bright hazel eyes, lively and cheerful look; ${ORIGINAL}`,
        palette: 'Palette: olive green moss, fresh leaf green, cream belly, bark brown paws.' },
      egg: { subject: 'A small egg of the same leafy creature, standing upright',
        details: `Oval egg wrapped in large overlapping fresh green leaves like a bud, a small tuft of leaves sprouting at the top, a cream shell showing between the leaves; ${EGG_ONLY}`,
        palette: 'Palette: fresh leaf green, olive green, cream shell.' },
    },
    stats: { hp: 90, atk: 9, def: 9, shield: 8, speed: 14 },
    skills: { active: [{ id: 'volee_feuilles', names: N('Volée de feuilles', 'Leaf flurry', 'Bladervlaag', 'Ráfaga de hojas'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'houppe_vive', names: N('Houppe vive', 'Lively tuft', 'Levendige pluk', 'Penacho vivaz') }] },
    variants: [VARIANT_NORMAL, { id: 'doree', weight: 5, names: N('Dorée', 'Golden', 'Goudkleurig', 'Dorada') }] }),

  sp({ id: 'embrik', name: 'Embrik', hours: 6, typeId: 'feu', icon: '🔥', color: '#e0703a', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Lézard trapu aux écailles de braise, tiède comme une tasse de thé. Les insectes attirés par sa lueur font son dîner.',
      'A stocky lizard with ember scales, as warm as a cup of tea. Insects drawn to its glow become its dinner.',
      'Een gedrongen hagedis met schubben van gloeiende kool, zo lauw als een kop thee. Insecten die op zijn gloed afkomen, zijn zijn avondeten.',
      'Un lagarto rechoncho con escamas de brasa, tibio como una taza de té. Los insectos atraídos por su brillo son su cena.'),
    briefs: {
      creature: { subject: 'A small original chubby ember lizard creature named Embrik, standing on four short legs',
        details: `Plump stocky gecko-like body with large rounded terracotta-red scales, soft warm orange glow between the scales like gentle embers, pale cream-yellow belly, short thick curled tail, wide smiling mouth, big amber eyes, warm and harmless look, no flames; ${ORIGINAL}`,
        palette: 'Palette: terracotta red and brick orange scales, soft warm amber glow, cream yellow belly.' },
      egg: { subject: 'A small egg of the same ember lizard creature, standing upright',
        details: `Oval egg covered with large rounded terracotta-red scales, a soft warm amber glow between the scales, cream-yellow base; ${EGG_ONLY}`,
        palette: 'Palette: terracotta red, brick orange, soft amber glow, cream yellow.' },
    },
    stats: { hp: 95, atk: 12, def: 9, shield: 7, speed: 11 },
    skills: { active: [{ id: 'souffle_tiede', names: N('Souffle tiède', 'Warm breath', 'Warme adem', 'Aliento tibio'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'ecailles_braise', names: N('Écailles de braise', 'Ember scales', 'Gloeischubben', 'Escamas de brasa') }] },
    variants: [VARIANT_NORMAL, { id: 'cendree', weight: 5, names: N('Cendrée', 'Ashen', 'Asgrauw', 'Cenicienta') }] }),

  sp({ id: 'ripplo', name: 'Ripplo', hours: 8, typeId: 'eau', icon: '💧', color: '#4aa3d8', diet: 'carnivore', dietDetail: 'piscivore',
    descriptions: N('Amphibien des sources souterraines. À chaque pas, des ronds apparaissent sur sa peau comme sur l\'eau d\'un étang.',
      'An amphibian from underground springs. With every step, rings spread across its skin like ripples on a pond.',
      'Een amfibie uit ondergrondse bronnen. Bij elke stap verschijnen er kringen op zijn huid, als op het water van een vijver.',
      'Un anfibio de los manantiales subterráneos. A cada paso aparecen ondas en su piel, como en el agua de un estanque.'),
    briefs: {
      creature: { subject: 'A small original amphibian creature named Ripplo, standing on four short webbed legs',
        details: `Smooth rounded newt-like body in clear sky blue with fine white droplet and ripple ring patterns, small translucent aqua fins along its back and tail, a wide gentle face without any gills or horns, big dark blue eyes, playful look; ${ORIGINAL}`,
        palette: 'Palette: sky blue and aqua skin, white droplet patterns, translucent turquoise fins, pale belly.' },
      egg: { subject: 'A small egg of the same amphibian creature, standing upright',
        details: `Oval egg with a smooth glossy sky-blue shell decorated with fine white ripple rings and droplet patterns, two small translucent aqua fins at its sides; ${EGG_ONLY}`,
        palette: 'Palette: sky blue, aqua, white patterns, translucent turquoise.' },
    },
    stats: { hp: 95, atk: 9, def: 9, shield: 10, speed: 13 },
    skills: { active: [{ id: 'onde_claire', names: N('Onde claire', 'Clear ripple', 'Heldere golf', 'Onda clara'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'peau_perlante', names: N('Peau perlante', 'Beading skin', 'Parelende huid', 'Piel perlada') }] },
    variants: [VARIANT_NORMAL, { id: 'turquoise', weight: 5, names: N('Turquoise', 'Turquoise', 'Turkoois', 'Turquesa') }] }),

  sp({ id: 'clayto', name: 'Clayto', hours: 12, typeId: 'terre', icon: '🟤', color: '#b8743f', diet: 'herbivore',
    descriptions: N('Fouisseur couleur argile aux pattes dures comme la terre cuite. Il lisse les parois de son terrier avec le ventre.',
      'A clay-coloured burrower with paws as hard as fired pottery. It smooths the walls of its burrow with its belly.',
      'Een kleikleurige graver met poten zo hard als gebakken aardewerk. Met zijn buik strijkt hij de wanden van zijn hol glad.',
      'Un excavador color arcilla con patas duras como la terracota. Alisa las paredes de su madriguera con la barriga.'),
    briefs: {
      creature: { subject: 'A small original clay burrowing creature named Clayto, standing on four sturdy legs',
        details: `Low barrel-shaped wombat-like body with smooth ochre clay skin and faint finger-smoothed grooves, four big rounded paws of darker fired terracotta with blunt digging claws, short round ears, broad brown nose, small kind eyes, patient and sturdy look; ${ORIGINAL}`,
        palette: 'Palette: ochre and warm tan clay, dark terracotta paws, brown nose, cream chin.' },
      egg: { subject: 'A small egg of the same clay creature, standing upright',
        details: `Oval egg like a handmade clay pot, smooth ochre surface with horizontal finger-smoothed grooves, a darker fired terracotta band around its base; ${EGG_ONLY}`,
        palette: 'Palette: ochre and warm tan clay, dark terracotta base.' },
    },
    stats: { hp: 110, atk: 9, def: 13, shield: 8, speed: 7 },
    skills: { active: [{ id: 'patte_cuite', names: N('Patte de terre cuite', 'Terracotta paw', 'Terracottapoot', 'Zarpa de terracota'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'terrier_lisse', names: N('Terrier lisse', 'Smooth burrow', 'Glad hol', 'Madriguera lisa') }] },
    variants: [VARIANT_NORMAL, { id: 'emaillee', weight: 5, names: N('Émaillée', 'Glazed', 'Geglazuurd', 'Esmaltada') }] }),

  sp({ id: 'glinto', name: 'Glinto', hours: 24, typeId: 'cristal', icon: '💎', color: '#b9b4ee', diet: 'omnivore',
    descriptions: N('Ses écailles de cristal pâle laissent passer la lumière des lampes. Les mineurs perdus suivent son scintillement pour remonter.',
      'Its pale crystal scales let lamplight shine through. Lost miners follow its glimmer to find their way back up.',
      'Door zijn bleke kristalschubben schijnt het licht van de lampen. Verdwaalde mijnwerkers volgen zijn glinstering naar boven.',
      'Sus escamas de cristal pálido dejan pasar la luz de las lámparas. Los mineros perdidos siguen su destello para volver a subir.'),
    briefs: {
      creature: { subject: 'A small original crystal-scaled creature named Glinto, standing on four slender legs',
        details: `Small compact fawn-like body with pale lavender-white skin, back and sides covered with small translucent pale crystal scales catching the light, a short tail ending in one clear crystal, long soft ears, large bright silver-violet eyes, shy and graceful look, no horns; ${ORIGINAL}`,
        palette: 'Palette: pale lavender, icy white and faint pink translucent crystal, silver-violet eyes.' },
      egg: { subject: 'A small egg of the same crystal-scaled creature, standing upright',
        details: `Oval egg covered with small overlapping translucent pale crystal scales, soft light passing through the shell; ${EGG_ONLY}`,
        palette: 'Palette: pale lavender, icy white and faint pink translucent crystal.' },
    },
    stats: { hp: 90, atk: 10, def: 10, shield: 12, speed: 11 },
    skills: { active: [{ id: 'eclat_pale', names: N('Éclat pâle', 'Pale gleam', 'Bleke glans', 'Destello pálido'), cost: 10, cooldownS: 15 }],
      passive: [{ id: 'ecailles_claires', names: N('Écailles claires', 'Clear scales', 'Heldere schubben', 'Escamas claras') }] },
    variants: [VARIANT_NORMAL, { id: 'rosee', weight: 5, names: N('Rosée', 'Rosy', 'Rozig', 'Rosada') }] }),
];

/** Paliers imposés par le propriétaire (m, inclus). `id` = identifiant STABLE de l'édition, clé d'unicité par compte. */
const STEPS = [[50, 'pebbo'], [100, 'tuftik'], [200, 'embrik'], [400, 'ripplo'], [750, 'clayto'], [1000, 'glinto']];
const OPEN_CAP = 1_000_000;
const stepEdition = ([depth, speciesId]) => ({ id: `palier_${depth}`, speciesId, cap: OPEN_CAP, status: 'draft', minDepth: depth, open: true, progress: true,
  names: N(`Progression · ${depth} m`, `Progress · ${depth} m`, `Voortgang · ${depth} m`, `Progresión · ${depth} m`), channels: { progress: OPEN_CAP } });
const PROGRESS_EDITIONS_206 = STEPS.map(stepEdition);

// Outils partagés avec les paliers ajoutés ensuite (#224 : commonTypes224.js)
module.exports = { PROGRESS_SPECIES_206, PROGRESS_EDITIONS_206, STEPS, sp, stepEdition, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N };
