'use strict';
/**
 * hiddenEggs225.js — « Œufs cachés » (#225, demande du propriétaire du 28/12/2026) : source permanente des espèces peu communes, rares et épiques.
 *
 * Données et calculs purs (aucune table, aucune écriture) ; le tirage est fait par creatures.processHidden.
 *   - Un bloc ORDINAIRE fini à la main (validé par le serveur) peut cacher un œuf. Les blocs du tirage fossile (légendaires, diamant) n'en font
 *     JAMAIS partie : aucun second jet sur le même bloc, collection fossile inchangée. Auto-Dig, bombes, runes, potions et Rage exclus.
 *   - UN jet par bloc pour toutes les raretés ; au plus un œuf par sauvegarde ; une garantie par rareté évite les longues séries sans rien.
 *   - Éditions permanentes et OUVERTES, une fois par compte et par espèce.
 * Lots de 3 à 6 espèces (ticket) : ajouter un tableau LOTn à SPECIES_225, ses profondeurs à DEPTHS et une décision `hidden225` (server/creatures.js).
 */
const { sp, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N } = require('./progressEggs206');

const TIERS = ['peu-commun', 'rare', 'epique'];
/** Chance par bloc (par million) et garantie (blocs éligibles sans œuf de cette rareté). Réglable au panel. */
const DEFAULT_HIDDEN = Object.freeze({ enabled: false, epoch: 0,
  'peu-commun': Object.freeze({ chancePerMillion: 10_000, guaranteeBlocks: 200 }),
  rare: Object.freeze({ chancePerMillion: 3_000, guaranteeBlocks: 600 }),
  epique: Object.freeze({ chancePerMillion: 1_000, guaranteeBlocks: 2_000 }) });

const uncommon = o => sp({ rarity: 'peu-commun', hours: 12, ...o });
const rare = o => sp({ rarity: 'rare', hours: 18, ...o });
const epic = o => sp({ rarity: 'epique', hours: 24, ...o });

const LOT1 = [
  uncommon({ id: 'kraggo', name: 'Kraggo', typeId: 'roche', icon: '🐐', color: '#8d9099', diet: 'herbivore',
    descriptions: N('Jeune bouquetin aux cornes d\'ardoise. Il grimpe les parois les plus raides pour brouter la mousse que personne d\'autre n\'atteint.',
      'A young ibex with slate horns. It climbs the steepest walls to graze on moss nobody else can reach.',
      'Een jonge steenbok met hoorns van leisteen. Hij beklimt de steilste wanden om mos te grazen waar niemand anders bij kan.',
      'Un joven íbice con cuernos de pizarra. Trepa por las paredes más empinadas para comer el musgo que nadie más alcanza.'),
    briefs: {
      creature: { subject: 'A small original mountain ibex kid creature named Kraggo, standing on four sturdy legs',
        details: `Compact goat-like body with short dusty grey-beige fur, two thick backward-curved horns made of layered dark slate, small slabs of slate growing along its shoulders, a cream muzzle with a tiny beard, split hooves of polished dark stone, confident amber eyes; ${ORIGINAL}`,
        palette: 'Palette: dusty grey-beige fur, dark blue-grey slate horns and plates, cream muzzle, amber eyes.' },
      egg: { subject: 'A small egg of the same slate ibex creature, standing upright',
        details: `Oval egg with a dusty grey-beige shell partly covered by overlapping thin dark slate slabs, two small curved slate ridges on its sides; ${EGG_ONLY}`,
        palette: 'Palette: dusty grey-beige, dark blue-grey slate, cream.' },
    },
    stats: { hp: 110, atk: 11, def: 14, shield: 8, speed: 10 },
    skills: { active: [{ id: 'coup_ardoise', names: N('Coup d\'ardoise', 'Slate butt', 'Leistoot', 'Topetazo de pizarra'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'pied_sur', names: N('Pied sûr', 'Sure-footed', 'Vaste tred', 'Paso firme') }] },
    variants: [VARIANT_NORMAL, { id: 'marbree', weight: 5, names: N('Marbrée', 'Marbled', 'Gemarmerd', 'Jaspeada') }] }),

  uncommon({ id: 'thornik', name: 'Thornik', typeId: 'nature', icon: '🦔', color: '#7d9b45', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Hérisson dont les piquants sont de vraies épines de ronce. Au printemps, de minuscules fleurs s\'ouvrent sur son dos et attirent son repas.',
      'A hedgehog whose spines are real bramble thorns. In spring, tiny flowers open on its back and attract its meal.',
      'Een egel met stekels van echte braamdoorns. In de lente gaan er piepkleine bloemen open op zijn rug, en die lokken zijn maaltijd.',
      'Un erizo cuyas púas son auténticas espinas de zarza. En primavera se abren diminutas flores en su lomo y atraen su comida.'),
    briefs: {
      creature: { subject: 'A small original bramble hedgehog creature named Thornik, standing on four short legs',
        details: `Rounded hedgehog-like body, its back covered with short woody green-brown bramble thorns, a few small leaves and three tiny pale pink bramble blossoms among them, soft tan face and belly, long curious pointed snout with a dark nose, small round ears, bright black eyes; ${ORIGINAL}`,
        palette: 'Palette: moss green and bark brown thorns, soft tan face, pale pink blossoms, dark nose.' },
      egg: { subject: 'A small egg of the same bramble hedgehog creature, standing upright',
        details: `Oval egg with a soft tan shell wrapped in woven bramble stems with short thorns, a few small green leaves and one tiny pale pink blossom; ${EGG_ONLY}`,
        palette: 'Palette: soft tan, moss green, bark brown, pale pink.' },
    },
    stats: { hp: 100, atk: 12, def: 15, shield: 10, speed: 9 },
    skills: { active: [{ id: 'roulade_ronce', names: N('Roulade de ronces', 'Bramble roll', 'Braamrol', 'Voltereta de zarzas'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'dos_epineux', names: N('Dos épineux', 'Thorny back', 'Doornige rug', 'Lomo espinoso') }] },
    variants: [VARIANT_NORMAL, { id: 'fleurie', weight: 5, names: N('Fleurie', 'Blooming', 'Bloeiend', 'Florida') }] }),

  uncommon({ id: 'marsho', name: 'Marsho', typeId: 'eau', icon: '🌊', color: '#4f9fa8', diet: 'herbivore',
    descriptions: N('Gros rongeur paisible des mares souterraines. Il passe la journée dans l\'eau jusqu\'au menton, un nénuphar posé sur la tête.',
      'A big peaceful rodent from underground pools. It spends the day chin-deep in water with a lily pad on its head.',
      'Een groot, vredig knaagdier uit ondergrondse poelen. Het ligt de hele dag tot zijn kin in het water, met een lelieblad op zijn kop.',
      'Un gran roedor apacible de las charcas subterráneas. Pasa el día con el agua hasta la barbilla y un nenúfar en la cabeza.'),
    briefs: {
      creature: { subject: 'A small original marsh capybara creature named Marsho, standing on four short webbed feet',
        details: `Barrel-shaped capybara-like body with sleek wet teal-brown fur, soft blue wave-shaped markings along its flanks, a blunt square cream muzzle, small round ears, half-closed peaceful eyes, a single round green lily pad resting on top of its head, webbed blue-grey feet; ${ORIGINAL}`,
        palette: 'Palette: teal-brown fur, soft blue wave markings, cream muzzle, fresh green lily pad.' },
      egg: { subject: 'A small egg of the same marsh capybara creature, standing upright',
        details: `Single oval egg with a sleek teal-brown shell circled by soft blue wave-shaped bands, one small round green lily leaf pattern on its front, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: teal-brown, soft blue, fresh green.' },
    },
    stats: { hp: 120, atk: 9, def: 12, shield: 12, speed: 7 },
    skills: { active: [{ id: 'grande_eclaboussure', names: N('Grande éclaboussure', 'Big splash', 'Grote plons', 'Gran chapuzón'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'calme_plat', names: N('Calme plat', 'Still waters', 'Stille wateren', 'Aguas tranquilas') }] },
    variants: [VARIANT_NORMAL, { id: 'nacree', weight: 5, names: N('Nacrée', 'Pearly', 'Parelmoer', 'Nacarada') }] }),

  uncommon({ id: 'delvo', name: 'Delvo', typeId: 'terre', icon: '🦡', color: '#9a6a43', diet: 'carnivore',
    descriptions: N('Blaireau trapu aux griffes de cuivre. Il suit les odeurs sous la terre, creuse droit devant et rentre rarement les pattes vides.',
      'A stocky badger with copper claws. It follows scents underground, digs straight ahead and rarely comes home empty-pawed.',
      'Een gedrongen das met koperen klauwen. Hij volgt geuren onder de grond, graaft rechtdoor en komt zelden met lege poten thuis.',
      'Un tejón rechoncho con garras de cobre. Sigue los olores bajo tierra, excava en línea recta y rara vez vuelve con las patas vacías.'),
    briefs: {
      creature: { subject: 'A small original earth badger creature named Delvo, standing on four strong short legs',
        details: `Stocky low badger-like body with thick dark brown earthy fur, a broad ochre stripe running from its nose along its back, fur texture suggesting dry cracked earth on its shoulders, big front paws with blunt polished copper-coloured digging claws, small ears, determined hazel eyes, no weapons, no blood, no ground, no dust, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: dark earthy brown fur, ochre stripe, cream cheeks, copper claws.' },
      egg: { subject: 'A small egg of the same earth badger creature, standing upright',
        details: `Oval egg with a dark earthy brown shell crossed by one broad vertical ochre stripe, its base with a dry cracked earth texture and a few copper-coloured specks, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: dark earthy brown, ochre, copper specks.' },
    },
    stats: { hp: 115, atk: 14, def: 13, shield: 7, speed: 9 },
    skills: { active: [{ id: 'griffe_cuivre', names: N('Griffe de cuivre', 'Copper claw', 'Koperklauw', 'Garra de cobre'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'nez_terreux', names: N('Nez terreux', 'Earthy nose', 'Aardse neus', 'Hocico terroso') }] },
    variants: [VARIANT_NORMAL, { id: 'rousse', weight: 5, names: N('Rousse', 'Russet', 'Roestbruin', 'Rojiza') }] }),

  uncommon({ id: 'sootik', name: 'Sootik', typeId: 'feu', icon: '🦝', color: '#c4562f', diet: 'omnivore',
    descriptions: N('Raton couvert de suie qui dort dans les vieux fourneaux. Le bout de sa queue rougeoie quand il a faim, c\'est-à-dire souvent.',
      'A soot-covered raccoon that sleeps in old furnaces. The tip of its tail glows when it is hungry, which is often.',
      'Een wasbeertje vol roet dat in oude ovens slaapt. Het puntje van zijn staart gloeit als hij honger heeft, en dat is vaak.',
      'Un mapache cubierto de hollín que duerme en hornos viejos. La punta de su cola brilla cuando tiene hambre, o sea, a menudo.'),
    briefs: {
      creature: { subject: 'A small original soot raccoon creature named Sootik, sitting upright on its hind legs',
        details: `Plump raccoon-like body with soft charcoal-black fur, warm rust-orange mask around its eyes, bushy ringed tail alternating charcoal and rust-orange with a gently glowing ember tip, small nimble rust-coloured hands held together, mischievous golden eyes, no flames; ${ORIGINAL}`,
        palette: 'Palette: charcoal black, rust orange, soft ember glow, golden eyes.' },
      egg: { subject: 'A small egg of the same soot raccoon creature, standing upright',
        details: `Oval egg with a matte charcoal shell circled by two rust-orange rings, a soft warm ember glow showing through a few thin cracks at the top; ${EGG_ONLY}`,
        palette: 'Palette: charcoal black, rust orange, soft ember glow.' },
    },
    stats: { hp: 100, atk: 13, def: 10, shield: 9, speed: 14 },
    skills: { active: [{ id: 'nuage_suie', names: N('Nuage de suie', 'Soot cloud', 'Roetwolk', 'Nube de hollín'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'mains_agiles', names: N('Mains agiles', 'Nimble hands', 'Vlugge handen', 'Manos ágiles') }] },
    variants: [VARIANT_NORMAL, { id: 'ardente', weight: 5, names: N('Ardente', 'Glowing', 'Gloeiend', 'Ardiente') }] }),

  uncommon({ id: 'hushlo', name: 'Hushlo', typeId: 'air', icon: '🦉', color: '#a9b8cf', diet: 'carnivore',
    descriptions: N('Petite chouette dont le vol ne fait aucun bruit. On sait qu\'elle est passée quand la flamme des lampes penche un peu.',
      'A little owl whose flight makes no sound at all. You know it went by when the lamp flames lean a little.',
      'Een uiltje dat vliegt zonder enig geluid. Je weet dat het voorbijkwam als de lampvlammen een beetje overhellen.',
      'Un pequeño búho cuyo vuelo no hace ningún ruido. Se sabe que ha pasado cuando la llama de las lámparas se inclina un poco.'),
    briefs: {
      creature: { subject: 'A small original wind owl creature named Hushlo, standing upright on two feathered feet',
        details: `Round fluffy owl-like body with pale silver-grey and soft lavender feathers, wide heart-shaped white face, large calm deep-blue eyes, small folded wings whose feather tips curl like wisps of wind, tiny beak, feathered feet with small blunt talons, quiet and attentive look, no weapons, no blood; ${ORIGINAL}`,
        palette: 'Palette: pale silver grey, soft lavender, white face, deep blue eyes.' },
      egg: { subject: 'A small egg of the same wind owl creature, standing upright',
        details: `Oval egg with a pale silver-grey shell decorated with soft lavender curling wind patterns, resting in a small ring of fluffy white and lavender feathers at its base; ${EGG_ONLY}`,
        palette: 'Palette: pale silver grey, soft lavender, white.' },
    },
    stats: { hp: 95, atk: 14, def: 9, shield: 10, speed: 18 },
    skills: { active: [{ id: 'pique_muet', names: N('Piqué muet', 'Silent dive', 'Stille duik', 'Picado silencioso'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'plumes_feutrees', names: N('Plumes feutrées', 'Hushed feathers', 'Fluisterveren', 'Plumas mullidas') }] },
    variants: [VARIANT_NORMAL, { id: 'lunaire', weight: 5, names: N('Lunaire', 'Moonlit', 'Maanlicht', 'Lunar') }] }),
];

const LOT2 = [
  uncommon({ id: 'flurro', name: 'Flurro', typeId: 'glace', icon: '🐂', color: '#9cc3dc', diet: 'herbivore',
    descriptions: N('Jeune bœuf musqué à la laine si longue qu\'elle balaie la neige. Quand le froid mord, les autres Diglings viennent se serrer contre lui.',
      'A young musk ox with wool so long it sweeps the snow. When the cold bites, the other Diglings huddle up against it.',
      'Een jonge muskusos met wol zo lang dat ze de sneeuw veegt. Als de kou bijt, kruipen de andere Diglings dicht tegen hem aan.',
      'Un joven buey almizclero de lana tan larga que barre la nieve. Cuando el frío aprieta, los demás Diglings se acurrucan contra él.'),
    briefs: {
      creature: { subject: 'A small original arctic musk ox calf creature named Flurro, standing on four short sturdy legs',
        details: `Bulky low body covered in very long shaggy pale ice-blue and white wool hanging almost to its hooves, two smooth downward-curving horns of clear blue ice, a few snowflakes caught in its wool, soft dark blue-grey muzzle, gentle dark eyes under a fluffy fringe, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: pale ice blue and white wool, clear blue ice horns, dark blue-grey muzzle.' },
      egg: { subject: 'A small egg of the same arctic musk ox creature, standing upright',
        details: `Single oval egg wrapped in shaggy pale ice-blue and white wool on its lower half, smooth frosted white shell above with two small curved clear ice ridges, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: pale ice blue, frosted white, clear blue ice.' },
    },
    stats: { hp: 120, atk: 10, def: 14, shield: 10, speed: 7 },
    skills: { active: [{ id: 'charge_poudreuse', names: N('Charge poudreuse', 'Powder charge', 'Poedersneeuwstoot', 'Carga de nieve'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'laine_epaisse', names: N('Laine épaisse', 'Thick wool', 'Dikke wol', 'Lana espesa') }] },
    variants: [VARIANT_NORMAL, { id: 'argentee', weight: 5, names: N('Argentée', 'Silvery', 'Zilverkleurig', 'Plateada') }] }),

  uncommon({ id: 'zinglo', name: 'Zinglo', typeId: 'foudre', icon: '🐒', color: '#e0b43a', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Petit tarsier aux yeux immenses. Il enroule sa queue de cuivre autour des câbles et bondit sur les insectes dans un crépitement.',
      'A little tarsier with enormous eyes. It coils its copper tail around cables and leaps at insects with a crackle.',
      'Een klein spookdiertje met reusachtige ogen. Het krult zijn koperen staart om kabels en springt knetterend op insecten af.',
      'Un pequeño tarsero de ojos inmensos. Enrolla su cola de cobre en los cables y salta sobre los insectos con un chisporroteo.'),
    briefs: {
      creature: { subject: 'A small original lightning tarsier creature named Zinglo, crouching upright on its strong hind legs',
        details: `Tiny round-headed tarsier-like body with fluffy dark slate-violet fur standing slightly on end from static, enormous round glowing amber-yellow eyes, large thin rounded ears, long slender fingers with round pads, a long thin tail made of shiny coiled copper wire ending in a small yellow tuft, thin bright yellow zigzag markings on its flanks, no floating sparks, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: dark slate violet fur, bright yellow zigzag markings, amber eyes, shiny copper tail.' },
      egg: { subject: 'A small egg of the same lightning tarsier creature, standing upright',
        details: `Single oval egg with a dark slate-violet shell crossed by bright yellow zigzag lines, its base wrapped by several turns of shiny coiled copper wire, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: dark slate violet, bright yellow, shiny copper.' },
    },
    stats: { hp: 95, atk: 15, def: 9, shield: 9, speed: 19 },
    skills: { active: [{ id: 'bond_crepitant', names: N('Bond crépitant', 'Crackling leap', 'Knettersprong', 'Salto chispeante'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'queue_bobine', names: N('Queue bobine', 'Coil tail', 'Spoelstaart', 'Cola de bobina') }] },
    variants: [VARIANT_NORMAL, { id: 'survoltee', weight: 5, names: N('Survoltée', 'Supercharged', 'Overladen', 'Sobrecargada') }] }),

  uncommon({ id: 'beryllo', name: 'Beryllo', typeId: 'cristal', icon: '🦀', color: '#59b8a0', diet: 'omnivore',
    descriptions: N('Bernard-l\'ermite installé dans une géode creuse. Il en change quand il grandit et laisse l\'ancienne, bien rangée, à un plus petit.',
      'A hermit crab living in a hollow geode. When it grows it finds a new one and leaves the old one, neatly tidied, for someone smaller.',
      'Een heremietkreeft die in een holle geode woont. Als hij groeit, zoekt hij een nieuwe en laat hij de oude netjes achter voor een kleinere.',
      'Un cangrejo ermitaño que vive en una geoda hueca. Cuando crece, busca otra y deja la vieja, bien ordenada, para uno más pequeño.'),
    briefs: {
      creature: { subject: 'A small original crystal hermit crab creature named Beryllo, standing on its small jointed legs',
        details: `Friendly hermit-crab-like creature with a smooth warm coral-cream body, two rounded claws of different sizes, short stalks with big friendly dark eyes, carrying on its back a large round broken-open geode with a rough grey outer crust and an inside full of sparkling sea-green beryl crystals, no beach, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: sea-green beryl crystals, rough warm grey crust, coral-cream body.' },
      egg: { subject: 'A small egg of the same crystal hermit crab creature, standing upright',
        details: `Single oval egg with a rough warm grey geode crust split by one curved opening on its front showing sparkling sea-green beryl crystals inside, a thin coral-cream band at its base, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: sea green, warm grey, coral cream.' },
    },
    stats: { hp: 100, atk: 10, def: 17, shield: 15, speed: 7 },
    skills: { active: [{ id: 'pince_beryl', names: N('Pince de béryl', 'Beryl pinch', 'Berilknijp', 'Pinza de berilo'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'abri_geode', names: N('Abri géode', 'Geode shelter', 'Geodeschuilplaats', 'Refugio de geoda') }] },
    variants: [VARIANT_NORMAL, { id: 'rosee', weight: 5, names: N('Rosée', 'Rosy', 'Rozig', 'Rosada') }] }),

  rare({ id: 'ruggo', name: 'Ruggo', typeId: 'roche', icon: '🦁', color: '#a08468', diet: 'carnivore',
    descriptions: N('Lionceau des cavernes à la crinière de grès. Il s\'entraîne à rugir dans les galeries, et l\'écho lui donne toujours raison.',
      'A cave lion cub with a sandstone mane. It practises roaring in the tunnels, and the echo always agrees.',
      'Een holenleeuwtje met manen van zandsteen. Hij oefent zijn gebrul in de gangen, en de echo geeft hem altijd gelijk.',
      'Un cachorro de león de las cavernas con melena de arenisca. Practica su rugido en las galerías, y el eco siempre le da la razón.'),
    briefs: {
      creature: { subject: 'A small original cave lion cub creature named Ruggo, standing proudly on four strong paws',
        details: `Sturdy lion-cub-like body with short warm sand-coloured fur, a mane made of layered angular sandstone slabs in ochre and grey-brown arranged like petals around its face, small stone plates on its shoulders, a tail ending in a rounded stone, cream muzzle, proud golden eyes, mouth closed, no weapons, no blood, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: warm sand fur, ochre and grey-brown sandstone, cream muzzle, golden eyes.' },
      egg: { subject: 'A small egg of the same cave lion creature, standing upright',
        details: `Single oval egg with a warm sand-coloured shell, a collar of layered angular ochre and grey-brown sandstone slabs around its middle like a mane, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: warm sand, ochre, grey-brown.' },
    },
    stats: { hp: 120, atk: 16, def: 14, shield: 8, speed: 12 },
    skills: { active: [{ id: 'rugissement_gres', names: N('Rugissement de grès', 'Sandstone roar', 'Zandsteenbrul', 'Rugido de arenisca'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'criniere_pierre', names: N('Crinière de pierre', 'Stone mane', 'Stenen manen', 'Melena de piedra') }] },
    variants: [VARIANT_NORMAL, { id: 'doree', weight: 5, names: N('Dorée', 'Golden', 'Goudkleurig', 'Dorada') }] }),

  rare({ id: 'maplo', name: 'Maplo', typeId: 'nature', icon: '🍁', color: '#c65a34', diet: 'herbivore',
    descriptions: N('Petit panda roux dont la queue est un bouquet de feuilles d\'érable. Elles rougissent quand on lui fait un compliment.',
      'A little red panda whose tail is a bouquet of maple leaves. They turn red whenever someone pays it a compliment.',
      'Een kleine rode panda met een staart als een boeket esdoornbladeren. Ze kleuren rood zodra iemand hem een compliment geeft.',
      'Un pequeño panda rojo cuya cola es un ramo de hojas de arce. Se ponen rojas cuando alguien le hace un cumplido.'),
    briefs: {
      creature: { subject: 'A small original maple red panda creature named Maplo, standing on four short legs',
        details: `Plump red-panda-like body with soft russet fur and dark brown legs, cream face markings, pointed ears each edged with a small green leaf, a very large bushy tail made entirely of overlapping maple leaves going from fresh green at the base to orange and deep red at the tip, shy friendly dark eyes, no loose leaves, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: russet fur, dark brown legs, cream face, green, orange and red maple leaves.' },
      egg: { subject: 'A small egg of the same maple red panda creature, standing upright',
        details: `Single oval egg with a soft russet shell covered on its lower half by overlapping maple leaves going from fresh green to orange and deep red, a cream marking near the top, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: russet, cream, fresh green, orange, deep red.' },
    },
    stats: { hp: 115, atk: 12, def: 13, shield: 15, speed: 13 },
    skills: { active: [{ id: 'tourbillon_erable', names: N('Tourbillon d\'érable', 'Maple whirl', 'Esdoornwervel', 'Torbellino de arce'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'quatre_saisons', names: N('Quatre saisons', 'Four seasons', 'Vier seizoenen', 'Cuatro estaciones') }] },
    variants: [VARIANT_NORMAL, { id: 'automnale', weight: 5, names: N('Automnale', 'Autumnal', 'Herfstig', 'Otoñal') }] }),

  rare({ id: 'plungo', name: 'Plungo', typeId: 'eau', icon: '🐟', color: '#2f86c4', diet: 'carnivore', dietDetail: 'piscivore',
    descriptions: N('Martin-pêcheur des lacs souterrains. Il plonge sans une éclaboussure et ressort toujours avec un poisson, parfois deux.',
      'A kingfisher from the underground lakes. It dives without a splash and always comes back up with a fish, sometimes two.',
      'Een ijsvogel van de ondergrondse meren. Hij duikt zonder een spat en komt altijd boven met een vis, soms twee.',
      'Un martín pescador de los lagos subterráneos. Se zambulle sin salpicar y siempre sale con un pez, a veces con dos.'),
    briefs: {
      creature: { subject: 'A small original water kingfisher creature named Plungo, standing upright on two short feet',
        details: `Compact kingfisher-like bird with a big head, a long straight pointed slate-blue beak, glossy sapphire and turquoise feathers, warm orange belly, a crest shaped like three smooth translucent water drops, short wings folded with wave-shaped feather tips, small orange feet, bright focused dark eyes, no fish, no water splash, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: sapphire blue, turquoise, warm orange belly, slate-blue beak, translucent aqua crest.' },
      egg: { subject: 'A small egg of the same water kingfisher creature, standing upright',
        details: `Single oval egg with a glossy sapphire shell with turquoise wave-shaped feather patterns, a warm orange patch on its lower front and three small smooth aqua water-drop shapes at its top, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: sapphire blue, turquoise, warm orange, aqua.' },
    },
    stats: { hp: 100, atk: 17, def: 10, shield: 12, speed: 21 },
    skills: { active: [{ id: 'plongeon_eclair', names: N('Plongeon éclair', 'Lightning dive', 'Bliksemduik', 'Zambullida relámpago'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'plumes_etanches', names: N('Plumes étanches', 'Waterproof feathers', 'Waterdichte veren', 'Plumas impermeables') }] },
    variants: [VARIANT_NORMAL, { id: 'azuree', weight: 5, names: N('Azurée', 'Azure', 'Azuurblauw', 'Azulada') }] }),
];

const LOT3 = [
  rare({ id: 'kindlo', name: 'Kindlo', typeId: 'feu', icon: '🐪', color: '#d9742f', diet: 'herbivore',
    descriptions: N('Jeune dromadaire dont la bosse garde la chaleur d\'un feu de camp. Les soirs froids, tout le monde veut s\'asseoir à côté de lui.',
      'A young camel whose hump holds the warmth of a campfire. On cold evenings, everyone wants to sit next to it.',
      'Een jonge dromedaris met een bult die de warmte van een kampvuur vasthoudt. Op koude avonden wil iedereen naast hem zitten.',
      'Un joven dromedario cuya joroba guarda el calor de una hoguera. En las noches frías, todos quieren sentarse a su lado.'),
    briefs: {
      creature: { subject: 'A small original ember camel calf creature named Kindlo, standing on four sturdy legs',
        details: `Plump young one-humped camel body with short warm terracotta fur, a single rounded hump made of dark cracked volcanic rock glowing soft orange through its cracks like banked coals, a fluffy charcoal tuft on its head and tail tip, long dark eyelashes, gentle amber eyes, wide charcoal feet, no flames, no smoke, no saddle, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: terracotta fur, dark volcanic rock, soft orange glow, charcoal tufts, amber eyes.' },
      egg: { subject: 'A small egg of the same ember camel creature, standing upright',
        details: `Single oval egg with a smooth warm terracotta shell, its rounded top covered by a cap of dark cracked volcanic rock glowing soft orange through the cracks, no flames, no smoke, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: terracotta, dark volcanic rock, soft orange glow.' },
    },
    stats: { hp: 125, atk: 13, def: 13, shield: 11, speed: 10 },
    skills: { active: [{ id: 'crachat_tison', names: N('Crachat de tison', 'Ember spit', 'Gloeispuug', 'Escupitajo de ascua'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'bosse_foyer', names: N('Bosse foyer', 'Hearth hump', 'Haardbult', 'Joroba hogar') }] },
    variants: [VARIANT_NORMAL, { id: 'cuivree', weight: 5, names: N('Cuivrée', 'Coppery', 'Koperkleurig', 'Cobriza') }] }),

  rare({ id: 'dustik', name: 'Dustik', typeId: 'terre', icon: '🐽', color: '#b08a5b', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Oryctérope aux longues oreilles, toujours couvert de poussière. Il écoute les insectes marcher sous la terre et sait exactement où creuser.',
      'A long-eared aardvark, always covered in dust. It listens to insects walking underground and knows exactly where to dig.',
      'Een aardvarken met lange oren, altijd onder het stof. Het hoort insecten onder de grond lopen en weet precies waar het moet graven.',
      'Un cerdo hormiguero de orejas largas, siempre cubierto de polvo. Oye a los insectos caminar bajo tierra y sabe exactamente dónde excavar.'),
    briefs: {
      creature: { subject: 'A small original earth aardvark creature named Dustik, standing on four short strong legs',
        details: `Rounded aardvark-like body with smooth sandy-brown skin, very long upright soft ears, a long gentle tubular snout, back and flanks marked with curved bands of layered earth in ochre, rust and dark brown like soil strata, large blunt clay-coloured digging claws, thick tapering tail, curious dark eyes, no dust cloud, no ground, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: sandy brown, ochre, rust, dark brown soil bands, clay claws.' },
      egg: { subject: 'A small egg of the same earth aardvark creature, standing upright',
        details: `Single oval egg with a matte shell made of curved horizontal bands of layered earth in sandy brown, ochre, rust and dark brown like soil strata, three small smooth clay-coloured claw shapes near its base, no dust cloud, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: sandy brown, ochre, rust, dark brown, clay.' },
    },
    stats: { hp: 115, atk: 14, def: 16, shield: 9, speed: 11 },
    skills: { active: [{ id: 'fouille_express', names: N('Fouille express', 'Express dig', 'Snelgraaf', 'Excavación exprés'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'oreilles_sol', names: N('Oreilles du sol', 'Ground ears', 'Grondoren', 'Oídos del suelo') }] },
    variants: [VARIANT_NORMAL, { id: 'ocree', weight: 5, names: N('Ocrée', 'Ochre', 'Okerkleurig', 'Ocre') }] }),

  rare({ id: 'berglo', name: 'Berglo', typeId: 'glace', icon: '🐻', color: '#a9d4ea', diet: 'carnivore',
    descriptions: N('Ourson polaire au dos couvert de glace bleue. Il se laisse glisser sur le ventre dans les galeries gelées et oublie parfois de freiner.',
      'A polar bear cub with blue ice on its back. It slides on its belly down frozen tunnels and sometimes forgets to brake.',
      'Een ijsbeertje met blauw ijs op zijn rug. Het glijdt op zijn buik door bevroren gangen en vergeet soms te remmen.',
      'Un osezno polar con hielo azul en el lomo. Se desliza sobre la barriga por las galerías heladas y a veces se olvida de frenar.'),
    briefs: {
      creature: { subject: 'A small original iceberg polar bear cub creature named Berglo, standing on four big soft paws',
        details: `Chubby polar-bear-cub-like body with thick creamy-white fur softly shaded pale blue, a ridge of smooth faceted translucent blue ice blocks along its back like a tiny iceberg, small round ears with blue insides, dark blue nose, playful dark eyes, big paws with short blunt claws, mouth closed, no weapons, no blood, no snow on the ground, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: creamy white fur, pale blue shading, translucent deep blue ice, dark blue nose.' },
      egg: { subject: 'A small egg of the same iceberg polar bear creature, standing upright',
        details: `Single oval egg with thick creamy-white fur around its lower half and a smooth faceted translucent blue ice shell on its upper half like a tiny iceberg, no snow on the ground, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: creamy white, pale blue, translucent deep blue ice.' },
    },
    stats: { hp: 130, atk: 16, def: 13, shield: 10, speed: 9 },
    skills: { active: [{ id: 'glissade_iceberg', names: N('Glissade d\'iceberg', 'Iceberg slide', 'IJsbergglijder', 'Deslizamiento de iceberg'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'dos_banquise', names: N('Dos de banquise', 'Pack ice back', 'Pakijsrug', 'Lomo de banquisa') }] },
    variants: [VARIANT_NORMAL, { id: 'boreale', weight: 5, names: N('Boréale', 'Boreal', 'Boreaal', 'Boreal') }] }),

  rare({ id: 'boltaro', name: 'Boltaro', typeId: 'foudre', icon: '🐆', color: '#f0c02f', diet: 'carnivore',
    descriptions: N('Jeune guépard aux taches en forme d\'éclair. Il court si vite que le bruit de ses pas arrive après lui, comme le tonnerre.',
      'A cheetah cub with lightning-shaped spots. It runs so fast that the sound of its steps arrives after it does, like thunder.',
      'Een jonge cheeta met vlekken in de vorm van bliksem. Hij rent zo snel dat het geluid van zijn stappen pas na hem komt, zoals de donder.',
      'Un cachorro de guepardo con manchas en forma de rayo. Corre tan rápido que el ruido de sus pasos llega después que él, como el trueno.'),
    briefs: {
      creature: { subject: 'A small original lightning cheetah cub creature named Boltaro, standing alert on four slender legs',
        details: `Slim cheetah-cub-like body with short bright golden-yellow fur, deep indigo markings shaped like small lightning bolts instead of round spots, a fluffy silvery-indigo mane running from head to mid-back, two indigo tear lines under its eyes, long tail with indigo rings and a pale electric-blue tip, bright electric-blue eyes, mouth closed, no floating sparks, no weapons, no blood, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: golden yellow fur, deep indigo bolt markings, silvery indigo mane, electric blue eyes and tail tip.' },
      egg: { subject: 'A small egg of the same lightning cheetah creature, standing upright',
        details: `Single oval egg with a smooth golden-yellow shell covered with deep indigo markings shaped like small lightning bolts, a pale electric-blue band near its top, no floating sparks, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: golden yellow, deep indigo, electric blue.' },
    },
    stats: { hp: 100, atk: 18, def: 9, shield: 9, speed: 26 },
    skills: { active: [{ id: 'sprint_tonnerre', names: N('Sprint du tonnerre', 'Thunder sprint', 'Dondersprint', 'Carrera del trueno'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'taches_eclair', names: N('Taches éclair', 'Bolt spots', 'Bliksemvlekken', 'Manchas de rayo') }] },
    variants: [VARIANT_NORMAL, { id: 'indigo', weight: 5, names: N('Indigo', 'Indigo', 'Indigo', 'Índigo') }] }),

  rare({ id: 'swirlo', name: 'Swirlo', typeId: 'air', icon: '🕊️', color: '#8fc7d6', diet: 'omnivore',
    descriptions: N('Jeune grue à la huppe en spirale. Quand elle danse sur une patte, de petits tourbillons se lèvent et rangent la poussière en rond.',
      'A young crane with a spiral crest. When it dances on one leg, little whirlwinds rise and sweep the dust into circles.',
      'Een jonge kraanvogel met een spiraalvormige kuif. Als hij op één poot danst, ontstaan er wervelwindjes die het stof in cirkels vegen.',
      'Una joven grulla de cresta en espiral. Cuando baila sobre una pata, se levantan pequeños remolinos que ordenan el polvo en círculos.'),
    briefs: {
      creature: { subject: 'A small original wind crane chick creature named Swirlo, standing upright on two legs',
        details: `Round fluffy young crane-like body with white and pale teal feathers, a graceful short curved neck, a crest of three long feathers curling into neat spirals, folded wings with feather tips curling into spirals and edged in deep teal, a coral-pink patch on its forehead, short straight pale beak, sturdy medium-length coral legs, cheerful dark eyes, no wind lines, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: white, pale teal, deep teal edges, coral pink accents.' },
      egg: { subject: 'A small egg of the same wind crane creature, standing upright',
        details: `Single oval egg with a smooth white and pale teal shell decorated with deep teal spiral patterns, a round coral-pink patch near its top, two small curled teal feathers resting against its base, no wind lines, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: white, pale teal, deep teal, coral pink.' },
    },
    stats: { hp: 105, atk: 13, def: 11, shield: 15, speed: 20 },
    skills: { active: [{ id: 'danse_tourbillon', names: N('Danse tourbillon', 'Whirlwind dance', 'Wervelwinddans', 'Danza del remolino'), cost: 13, cooldownS: 19 }],
      passive: [{ id: 'huppe_spirale', names: N('Huppe spirale', 'Spiral crest', 'Spiraalkuif', 'Cresta espiral') }] },
    variants: [VARIANT_NORMAL, { id: 'nuageuse', weight: 5, names: N('Nuageuse', 'Cloudy', 'Wolkig', 'Nublada') }] }),
];

const LOT4 = [
  epic({ id: 'mossaro', name: 'Mossaro', typeId: 'nature', icon: '🐺', color: '#5f8f45', diet: 'carnivore',
    descriptions: N('Jeune loup des sous-bois au manteau de mousse. Il se couche sans bouger au milieu des racines, et même les oiseaux s\'y posent sans le voir.',
      'A young forest wolf with a coat of moss. It lies still among the roots, and even birds land on it without noticing.',
      'Een jonge boswolf met een vacht van mos. Hij ligt roerloos tussen de wortels, en zelfs vogels landen op hem zonder iets te merken.',
      'Un joven lobo del bosque con un manto de musgo. Se tumba inmóvil entre las raíces y hasta los pájaros se posan en él sin darse cuenta.'),
    briefs: {
      creature: { subject: 'A small original moss wolf cub creature named Mossaro, standing proudly on four sturdy legs',
        details: `Fluffy wolf-cub-like body with warm bark-brown fur, a thick rich green moss mantle covering its shoulders and back, small curled fern fronds and three tiny white flowers growing in the mantle, two short smooth wooden branch-like horns behind its ears, bushy tail with a mossy tip, bright golden-green eyes, mouth closed, no falling leaves, no weapons, no blood, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: bark brown fur, rich moss green, fern green, tiny white flowers, golden green eyes.' },
      egg: { subject: 'A small egg of the same moss wolf cub creature, standing upright',
        details: `Single oval egg with a smooth bark-brown wooden shell, its upper half covered by a thick rich green moss cap with two small curled fern fronds and three tiny white flowers, no falling leaves, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: bark brown, rich moss green, fern green, white.' },
    },
    stats: { hp: 110, atk: 18, def: 13, shield: 12, speed: 15 },
    skills: { active: [{ id: 'bond_sous_bois', names: N('Bond du sous-bois', 'Undergrowth leap', 'Struikgewassprong', 'Salto del sotobosque'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'manteau_mousse', names: N('Manteau de mousse', 'Moss mantle', 'Mosmantel', 'Manto de musgo') }] },
    variants: [VARIANT_NORMAL, { id: 'argent_lichen', weight: 5, names: N('Lichen argenté', 'Silver lichen', 'Zilveren korstmos', 'Liquen plateado') }] }),

  epic({ id: 'tidalo', name: 'Tidalo', typeId: 'eau', icon: '🐢', color: '#2f9fb0', diet: 'omnivore',
    descriptions: N('Jeune tortue marine qui porte un petit récif sur le dos. Quand elle ferme les yeux, on entend la mer dans sa carapace.',
      'A young sea turtle carrying a little reef on its back. When it closes its eyes, you can hear the sea inside its shell.',
      'Een jonge zeeschildpad met een klein rif op haar rug. Als ze haar ogen sluit, hoor je de zee in haar schild.',
      'Una joven tortuga marina que lleva un pequeño arrecife en el lomo. Cuando cierra los ojos, se oye el mar dentro de su caparazón.'),
    briefs: {
      creature: { subject: 'A small original reef sea turtle creature named Tidalo, standing on four sturdy flippers',
        details: `Rounded sea-turtle-like body with smooth teal skin and pale cream speckles, a domed deep-blue shell with glossy wave-shaped plates edged in pearly cream, a compact miniature reef of rounded coral-pink and golden coral branches growing on top of the shell, gentle large dark eyes, calm smile, no water, no bubbles, no fish, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: teal skin, deep blue shell, pearly cream edges, coral pink and golden coral.' },
      egg: { subject: 'A small egg of the same reef sea turtle creature, standing upright',
        details: `Single oval egg with a glossy deep-blue shell covered with wave-shaped plates edged in pearly cream, a small crown of rounded coral-pink and golden coral branches on its top, no water, no bubbles, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: deep blue, teal, pearly cream, coral pink, gold.' },
    },
    stats: { hp: 122, atk: 12, def: 16, shield: 13, speed: 7 },
    skills: { active: [{ id: 'vague_recif', names: N('Vague du récif', 'Reef wave', 'Rifgolf', 'Ola del arrecife'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'carapace_corail', names: N('Carapace de corail', 'Coral shell', 'Koraalschild', 'Caparazón de coral') }] },
    variants: [VARIANT_NORMAL, { id: 'lagon', weight: 5, names: N('Lagon', 'Lagoon', 'Lagune', 'Laguna') }] }),

  epic({ id: 'loambo', name: 'Loambo', typeId: 'terre', icon: '🦝', color: '#b5653a', diet: 'omnivore',
    descriptions: N('Coati à la longue queue annelée de terre cuite. Il fouille le sol du bout du nez et range ses trouvailles dans de petits pots qu\'il façonne lui-même.',
      'A coati with a long tail ringed in terracotta. It noses through the soil and keeps its finds in little pots it shapes itself.',
      'Een neusbeer met een lange staart vol ringen van terracotta. Hij snuffelt in de grond en bewaart zijn vondsten in potjes die hij zelf kleit.',
      'Un coatí de larga cola con anillos de terracota. Hurga en el suelo con el hocico y guarda sus hallazgos en vasijas que él mismo moldea.'),
    briefs: {
      creature: { subject: 'A small original terracotta coati creature named Loambo, standing on four sturdy legs with its long tail raised',
        details: `Rounded coati-like body with soft reddish-brown fur, a long flexible cream snout with a dark nose, small round ears, smooth terracotta clay plates with engraved golden spiral patterns on its shoulders and back, a tall upright tail made of alternating terracotta and dark brown rings, dark clay-coloured paws, clever warm brown eyes, no pots, no dust, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: reddish brown fur, terracotta clay, golden engraved lines, dark brown rings, cream snout.' },
      egg: { subject: 'A small egg of the same terracotta coati creature, standing upright',
        details: `Single oval egg with a smooth terracotta clay shell engraved with golden spiral patterns, two dark brown horizontal rings around it, no dust, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: terracotta, dark brown, gold, cream.' },
    },
    stats: { hp: 118, atk: 14, def: 16, shield: 10, speed: 11 },
    skills: { active: [{ id: 'pluie_argile', names: N('Pluie d\'argile', 'Clay shower', 'Kleiregen', 'Lluvia de arcilla'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'plaques_terracotta', names: N('Plaques de terre cuite', 'Terracotta plates', 'Terracottaplaten', 'Placas de terracota') }] },
    variants: [VARIANT_NORMAL, { id: 'emaillee', weight: 5, names: N('Émaillée', 'Glazed', 'Geglazuurd', 'Esmaltada') }] }),

  epic({ id: 'tuskino', name: 'Tuskino', typeId: 'glace', icon: '🦭', color: '#8fc4e6', diet: 'carnivore', dietDetail: 'piscivore',
    descriptions: N('Jeune morse aux défenses de glace claire. Il les plante dans la banquise pour faire la sieste sans glisser jusqu\'à l\'eau.',
      'A young walrus with tusks of clear ice. It sticks them into the pack ice so it can nap without sliding into the water.',
      'Een jonge walrus met slagtanden van helder ijs. Hij prikt ze in het pakijs om een dutje te doen zonder in het water te glijden.',
      'Una joven morsa con colmillos de hielo transparente. Los clava en la banquisa para dormir la siesta sin resbalar hasta el agua.'),
    briefs: {
      creature: { subject: 'A small original ice walrus pup creature named Tuskino, resting upright on its two front flippers',
        details: `Chubby walrus-pup-like body with smooth slate-blue skin and a paler belly, two short rounded translucent ice-blue tusks, a fluffy white whisker moustache, a crest of smooth faceted ice crystals running from its head down its back, frosted white pattern on its flippers, big kind dark eyes, no snow on the ground, no water, no fish, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: slate blue skin, pale belly, translucent ice blue tusks and crystals, frosted white.' },
      egg: { subject: 'A small egg of the same ice walrus pup creature, standing upright',
        details: `Single oval egg with a smooth slate-blue shell covered with frosted white patterns, a crown of smooth faceted translucent ice-blue crystals on its top, no snow on the ground, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: slate blue, frosted white, translucent ice blue.' },
    },
    stats: { hp: 125, atk: 14, def: 14, shield: 11, speed: 7 },
    skills: { active: [{ id: 'defense_givre', names: N('Défenses de givre', 'Frost tusks', 'Rijptanden', 'Colmillos de escarcha'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'graisse_polaire', names: N('Graisse polaire', 'Polar blubber', 'Poolspek', 'Grasa polar') }] },
    variants: [VARIANT_NORMAL, { id: 'aurore', weight: 5, names: N('Aurore', 'Aurora', 'Poollicht', 'Aurora') }] }),

  epic({ id: 'joltelo', name: 'Joltelo', typeId: 'foudre', icon: '🦌', color: '#d9b23c', diet: 'herbivore',
    descriptions: N('Jeune cerf aux bois en forme d\'éclair. Les soirs d\'orage, il grimpe sur la plus haute butte et ses bois brillent jusqu\'au matin.',
      'A young stag with lightning-shaped antlers. On stormy evenings it climbs the highest hill, and its antlers glow until morning.',
      'Een jong hert met een gewei in de vorm van bliksem. Op onweersavonden klimt het op de hoogste heuvel en gloeit zijn gewei tot de ochtend.',
      'Un joven ciervo con astas en forma de rayo. En las noches de tormenta sube a la colina más alta y sus astas brillan hasta la mañana.'),
    briefs: {
      creature: { subject: 'A small original storm stag fawn creature named Joltelo, standing alert on four slender legs',
        details: `Young deer-like body with short deep storm-indigo fur, zigzag golden-yellow antlers shaped like two small lightning bolts made of polished amber, a fluffy pale silver-grey ruff on its chest like a storm cloud, small golden zigzag marks along its flanks, golden hooves, short fluffy silver tail, bright amber eyes, no floating sparks, no lightning in the air, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: deep storm indigo fur, golden amber antlers, silver grey ruff, golden hooves.' },
      egg: { subject: 'A small egg of the same storm stag fawn creature, standing upright',
        details: `Single oval egg with a smooth deep storm-indigo shell crossed by bold golden zigzag bands, a soft fluffy silver-grey ruff around its base, no floating sparks, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: deep indigo, golden amber, silver grey.' },
    },
    stats: { hp: 104, atk: 16, def: 11, shield: 12, speed: 24 },
    skills: { active: [{ id: 'ruade_orage', names: N('Ruade d\'orage', 'Storm kick', 'Onweerstrap', 'Coz de tormenta'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'bois_paratonnerre', names: N('Bois paratonnerre', 'Lightning-rod antlers', 'Bliksemafleidergewei', 'Astas pararrayos') }] },
    variants: [VARIANT_NORMAL, { id: 'ambree', weight: 5, names: N('Ambrée', 'Amber', 'Amberkleurig', 'Ambarina') }] }),

  epic({ id: 'nimbato', name: 'Nimbato', typeId: 'air', icon: '☁️', color: '#a8c3dd', diet: 'carnivore', dietDetail: 'piscivore',
    descriptions: N('Jeune pélican qui garde un petit nuage dans son bec. Quand il éternue, il pleut quelques gouttes juste au-dessus de lui.',
      'A young pelican that keeps a little cloud in its beak. When it sneezes, a few drops of rain fall right above it.',
      'Een jonge pelikaan die een wolkje in zijn snavel bewaart. Als hij niest, vallen er vlak boven hem een paar druppels regen.',
      'Un joven pelícano que guarda una nubecita en el pico. Cuando estornuda, caen unas gotas de lluvia justo encima de él.'),
    briefs: {
      creature: { subject: 'A small original cloud pelican chick creature named Nimbato, standing upright on two short sturdy legs',
        details: `Round plump young pelican-like body with fluffy cloud-shaped white and pale blue-grey feathers, a large soft golden-peach beak with a rounded pouch, mouth closed, folded wings with feather tips shading into deep sky blue, a puffy crest like a small white cumulus on its head, a thin silver band pattern around its neck, orange webbed feet, cheerful dark eyes, no floating clouds, no rain, no wind lines, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: cloud white, pale blue grey, deep sky blue tips, golden peach beak, orange feet.' },
      egg: { subject: 'A small egg of the same cloud pelican chick creature, standing upright',
        details: `Single oval egg with a smooth pale blue-grey shell shading into deep sky blue at its base, raised puffy white cumulus-shaped patterns on its upper half, a thin golden-peach band around its middle, no floating clouds, no rain, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: cloud white, pale blue grey, deep sky blue, golden peach.' },
    },
    stats: { hp: 110, atk: 14, def: 12, shield: 14, speed: 17 },
    skills: { active: [{ id: 'averse_surprise', names: N('Averse surprise', 'Surprise shower', 'Verrassingsbui', 'Chaparrón sorpresa'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'bec_nuage', names: N('Bec à nuage', 'Cloud beak', 'Wolkensnavel', 'Pico de nube') }] },
    variants: [VARIANT_NORMAL, { id: 'crepuscule', weight: 5, names: N('Crépuscule', 'Twilight', 'Schemering', 'Crepúsculo') }] }),
];

/** Lot 5 (#262, GO du propriétaire du 29/12/2026) : épiques permanents Roche, Feu, Cristal, puis deux rares et un peu commun en SECONDE espèce de leur case. */
const LOT5 = [
  epic({ id: 'gorvund', name: 'Gorvund', typeId: 'roche', icon: '🦍', color: '#7c8088', diet: 'herbivore',
    descriptions: N('Jeune gorille aux épaules de basalte. Il empile des cailloux pendant des heures, puis s\'assoit à côté pour admirer sa tour.',
      'A young gorilla with basalt shoulders. It stacks pebbles for hours, then sits down beside its tower to admire it.',
      'Een jonge gorilla met schouders van basalt. Hij stapelt urenlang stenen en gaat er dan naast zitten om zijn toren te bewonderen.',
      'Un joven gorila con hombros de basalto. Apila piedras durante horas y luego se sienta al lado a admirar su torre.'),
    briefs: {
      creature: { subject: 'A small original basalt gorilla cub creature named Gorvund, leaning forward on its two large front fists',
        details: `Sturdy young gorilla-like body with short dark slate-grey fur, broad shoulders and forearms covered with smooth hexagonal dark basalt columns, small patches of soft yellow-green lichen on the basalt, warm grey face with a gentle calm smile, mouth closed, small round ears, honey-coloured eyes, no weapons, no loose stones, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: dark slate grey fur, blue-black basalt, warm grey face, yellow-green lichen, honey eyes.' },
      egg: { subject: 'A small egg of the same basalt gorilla cub creature, standing upright',
        details: `Single oval egg with a dark slate-grey shell, its lower half wrapped in smooth hexagonal blue-black basalt columns, small patches of soft yellow-green lichen, no loose stones, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: dark slate grey, blue-black basalt, yellow-green lichen.' },
    },
    stats: { hp: 130, atk: 13, def: 15, shield: 7, speed: 6 },
    skills: { active: [{ id: 'poing_basalte', names: N('Poing de basalte', 'Basalt fist', 'Basaltvuist', 'Puño de basalto'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'epaules_solides', names: N('Épaules solides', 'Solid shoulders', 'Stevige schouders', 'Hombros firmes') }] },
    variants: [VARIANT_NORMAL, { id: 'lichen_dore', weight: 5, names: N('Lichen doré', 'Golden lichen', 'Gouden korstmos', 'Liquen dorado') }] }),

  epic({ id: 'varkesh', name: 'Varkesh', typeId: 'feu', icon: '🦎', color: '#d1492b', diet: 'carnivore',
    descriptions: N('Jeune varan aux écailles de lave refroidie. Il suit une piste sans se presser : la chaleur de ses pas sèche l\'herbe derrière lui.',
      'A young monitor lizard with scales of cooled lava. It follows a trail without hurrying, and the heat of its steps dries the grass behind it.',
      'Een jonge varaan met schubben van gestolde lava. Hij volgt rustig een spoor, en de warmte van zijn stappen droogt het gras achter hem.',
      'Un joven varano con escamas de lava enfriada. Sigue un rastro sin prisa, y el calor de sus pasos seca la hierba tras él.'),
    briefs: {
      creature: { subject: 'A small original lava monitor lizard creature named Varkesh, standing on four strong bent legs with a long thick curved tail',
        details: `Long low monitor-lizard-like body with large matte charcoal scales like cooled lava plates, softly glowing orange-red seams between the plates on its back and tail, smooth cream-orange throat and belly, long rounded snout, mouth closed, short blunt dark claws, two small swept-back obsidian crests above its focused golden eyes, no flames, no smoke, no blood, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: matte charcoal scales, glowing orange-red seams, cream-orange belly, golden eyes.' },
      egg: { subject: 'A small egg of the same lava monitor lizard creature, standing upright',
        details: `Single oval egg with a shell of large matte charcoal scales like cooled lava plates, softly glowing orange-red seams between them, a smooth cream-orange band around its middle, no flames, no smoke, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: matte charcoal, glowing orange-red, cream orange.' },
    },
    stats: { hp: 114, atk: 19, def: 13, shield: 9, speed: 14 },
    skills: { active: [{ id: 'queue_magma', names: N('Queue de magma', 'Magma tail', 'Magmastaart', 'Cola de magma'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'traqueur_patient', names: N('Traqueur patient', 'Patient tracker', 'Geduldige speurder', 'Rastreador paciente') }] },
    variants: [VARIANT_NORMAL, { id: 'obsidienne', weight: 5, names: N('Obsidienne', 'Obsidian', 'Obsidiaan', 'Obsidiana') }] }),

  epic({ id: 'shimrel', name: 'Shimrel', typeId: 'cristal', icon: '🔮', color: '#b07be0', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Jeune caméléon dont la crête est un éventail de cristaux. Il ne se cache pas en changeant de couleur : il renvoie simplement celle des autres.',
      'A young chameleon whose crest is a fan of crystals. It does not hide by changing colour, it simply reflects everyone else\'s.',
      'Een jonge kameleon met een kam als een waaier van kristallen. Hij verstopt zich niet door van kleur te veranderen, hij weerkaatst gewoon die van anderen.',
      'Un joven camaleón cuya cresta es un abanico de cristales. No se esconde cambiando de color: simplemente refleja el de los demás.'),
    briefs: {
      creature: { subject: 'A small original crystal chameleon creature named Shimrel, standing on four short gripping legs with its tail rolled in a neat spiral',
        details: `Compact chameleon-like body with smooth lilac and violet skin, a tall fan-shaped crest of faceted translucent amethyst and rose crystals running from its head along its back, small faceted crystal studs on its cheeks, large round turret eyes with turquoise irises, mouth closed, tightly spiralled tail with alternating violet and turquoise bands, no branch, no floating shards, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: lilac and violet skin, translucent amethyst and rose crystals, turquoise accents.' },
      egg: { subject: 'A small egg of the same crystal chameleon creature, standing upright',
        details: `Single oval egg with a smooth lilac shell, a fan of faceted translucent amethyst and rose crystals set into its upper half, one turquoise spiral pattern on its front, no floating shards, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: lilac, amethyst, rose, turquoise.' },
    },
    stats: { hp: 106, atk: 15, def: 14, shield: 20, speed: 13 },
    skills: { active: [{ id: 'reflet_trompeur', names: N('Reflet trompeur', 'Deceptive gleam', 'Bedrieglijke glans', 'Reflejo engañoso'), cost: 15, cooldownS: 20 }],
      passive: [{ id: 'eventail_cristal', names: N('Éventail de cristal', 'Crystal fan', 'Kristalwaaier', 'Abanico de cristal') }] },
    variants: [VARIANT_NORMAL, { id: 'prisme_rose', weight: 5, names: N('Prisme rose', 'Rose prism', 'Roze prisma', 'Prisma rosa') }] }),

  rare({ id: 'lagorn', name: 'Lagorn', typeId: 'eau', cell: 2, icon: '🐊', color: '#2f8f83', diet: 'carnivore',
    descriptions: N('Jeune crocodile des lacs profonds. On croit voir une pierre moussue à la surface, jusqu\'à ce que la pierre cligne des yeux.',
      'A young crocodile from the deep lakes. You think you see a mossy stone on the surface, until the stone blinks.',
      'Een jonge krokodil uit de diepe meren. Je denkt een bemoste steen aan het oppervlak te zien, tot de steen met zijn ogen knippert.',
      'Un joven cocodrilo de los lagos profundos. Crees ver una piedra musgosa en la superficie, hasta que la piedra parpadea.'),
    briefs: {
      creature: { subject: 'A small original lake crocodile hatchling creature named Lagorn, standing on four short sturdy legs',
        details: `Chubby young crocodile-like body with smooth deep teal scales, two rows of rounded translucent aqua ridges shaped like small waves along its back and tail, pale sand-yellow belly, broad rounded snout with a friendly closed mouth, no visible teeth, webbed feet, raised bright yellow-green eyes, no weapons, no blood, no water splash, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: deep teal scales, translucent aqua ridges, pale sand belly, yellow-green eyes.' },
      egg: { subject: 'A small egg of the same lake crocodile hatchling creature, standing upright',
        details: `Single oval egg with a smooth deep teal scaled shell, two curved rows of rounded translucent aqua wave-shaped ridges, a pale sand-yellow base, no water splash, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: deep teal, translucent aqua, pale sand.' },
    },
    stats: { hp: 124, atk: 17, def: 15, shield: 7, speed: 8 },
    skills: { active: [{ id: 'remous_profond', names: N('Remous profond', 'Deep swirl', 'Diepe draaikolk', 'Remolino profundo'), cost: 14, cooldownS: 20 }],
      passive: [{ id: 'fausse_pierre', names: N('Fausse pierre', 'False stone', 'Valse steen', 'Piedra falsa') }] },
    variants: [VARIANT_NORMAL, { id: 'emeraude', weight: 5, names: N('Émeraude', 'Emerald', 'Smaragd', 'Esmeralda') }] }),

  rare({ id: 'driftan', name: 'Driftan', typeId: 'air', cell: 2, icon: '🍃', color: '#c9b7dd', diet: 'carnivore', dietDetail: 'insectivore',
    descriptions: N('Petit phalanger volant qui plane d\'une galerie à l\'autre. Il dort suspendu dans les courants d\'air et se réveille toujours ailleurs.',
      'A little sugar glider that sails from one gallery to the next. It sleeps on the draughts and always wakes up somewhere else.',
      'Een kleine suikereekhoorn die van de ene gang naar de andere zweeft. Hij slaapt op de tocht en wordt altijd ergens anders wakker.',
      'Un pequeño petauro que planea de una galería a otra. Duerme en las corrientes de aire y siempre despierta en otro sitio.'),
    briefs: {
      creature: { subject: 'A small original sugar glider creature named Driftan, standing upright on its hind legs with both arms spread wide to show its gliding membranes',
        details: `Slim small mammal body with soft pearl-grey fur, wide thin gliding membranes between its arms and legs patterned with pale lavender and sky-blue swirls like flowing wind, one dark plum stripe from its nose to its back, cream belly, long fluffy tail curling at the tip, large round dark eyes, rounded pink-grey ears, mouth closed, no leaves, no wind lines, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: pearl grey fur, pale lavender and sky-blue membranes, plum stripe, cream belly.' },
      egg: { subject: 'A small egg of the same sugar glider creature, standing upright',
        details: `Single oval egg with a soft pearl-grey shell, pale lavender and sky-blue swirls like flowing wind across it, one dark plum vertical stripe, a small fluffy cream fur ring at its base, no leaves, no wind lines, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: pearl grey, pale lavender, sky blue, plum, cream.' },
    },
    stats: { hp: 98, atk: 15, def: 10, shield: 13, speed: 23 },
    skills: { active: [{ id: 'plane_eclair', names: N('Plané rapide', 'Swift glide', 'Snelle zweefvlucht', 'Planeo veloz'), cost: 14, cooldownS: 20 }],
      passive: [{ id: 'voile_souple', names: N('Voile souple', 'Supple sail', 'Soepel zeil', 'Vela flexible') }] },
    variants: [VARIANT_NORMAL, { id: 'aurore', weight: 5, names: N('Aurore', 'Dawn', 'Dageraad', 'Aurora') }] }),

  uncommon({ id: 'ampidu', name: 'Ampidu', typeId: 'foudre', cell: 2, icon: '🦆', color: '#e2a93b', diet: 'carnivore', dietDetail: 'piscivore',
    descriptions: N('Ornithorynque au bec de cuivre. Les yeux fermés, il sent le plus petit frisson électrique et ne rate jamais un poisson.',
      'A platypus with a copper bill. With its eyes closed it senses the tiniest electric shiver and never misses a fish.',
      'Een vogelbekdier met een koperen snavel. Met gesloten ogen voelt het de kleinste elektrische trilling en mist het nooit een vis.',
      'Un ornitorrinco con pico de cobre. Con los ojos cerrados siente el más mínimo temblor eléctrico y nunca se le escapa un pez.'),
    briefs: {
      creature: { subject: 'A small original electric platypus creature named Ampidu, standing on four short webbed feet',
        details: `Plump low platypus-like body with dense chocolate-brown fur, a wide smooth polished copper-coloured bill, small golden-yellow zigzag marks along its flanks, a broad flat tail with a grid of golden-yellow lines, webbed copper-coloured feet, small cheerful dark eyes, no sparks, no lightning in the air, nothing around it, fully empty transparent background; ${ORIGINAL}`,
        palette: 'Palette: chocolate brown fur, polished copper bill and feet, golden yellow zigzag marks.' },
      egg: { subject: 'A small egg of the same electric platypus creature, standing upright',
        details: `Single oval egg with a chocolate-brown shell, a wide polished copper band around its middle, small golden-yellow zigzag marks above and below it, no sparks, nothing around it, fully empty transparent background; ${EGG_ONLY}`,
        palette: 'Palette: chocolate brown, polished copper, golden yellow.' },
    },
    stats: { hp: 108, atk: 12, def: 12, shield: 11, speed: 12 },
    skills: { active: [{ id: 'bec_electrique', names: N('Bec électrique', 'Electric bill', 'Elektrische snavel', 'Pico eléctrico'), cost: 12, cooldownS: 18 }],
      passive: [{ id: 'sixieme_sens', names: N('Sixième sens', 'Sixth sense', 'Zesde zintuig', 'Sexto sentido') }] },
    variants: [VARIANT_NORMAL, { id: 'cuivree', weight: 5, names: N('Cuivrée', 'Coppery', 'Koperkleurig', 'Cobriza') }] }),
];

const SPECIES_225 = [...LOT1, ...LOT2, ...LOT3, ...LOT4, ...LOT5];

const OPEN_CAP = 1_000_000;
const RANK = { 'peu-commun': 2, rare: 3, epique: 4 };
/** Identifiant STABLE et neutre (type + rang de rareté) : il part vers le navigateur avant l'éclosion, il ne doit pas nommer le Digling. */
const editionId = ({ typeId, rarity, cell = 1 }) => `cache_${typeId}_${RANK[rarity]}${cell > 1 ? `_${cell}` : ''}`;   // `cell` (#262) : 2e espèce de la même case type × rareté
const CELL = id => SPECIES_225.find(s => s.id === id) ?? { typeId: 'cristal', rarity: 'rare' };   // seule espèce antérieure : Opalisse
const edition = (speciesId, minDepth, names) => ({ id: editionId(CELL(speciesId)), speciesId, cap: OPEN_CAP, status: 'draft', minDepth, open: true, hidden: true, names, channels: { hidden: OPEN_CAP } });
const HIDDEN_NAMES = N('Œufs cachés', 'Hidden eggs', 'Verborgen eieren', 'Huevos ocultos');
/** Profondeur VALIDÉE de la saison à partir de laquelle chaque œuf peut apparaître (accès progressif). */
const DEPTHS = {
  1: [['thornik', 100], ['kraggo', 100], ['marsho', 150], ['delvo', 150], ['sootik', 200], ['hushlo', 200], ['opalisse', 250]],
  2: [['flurro', 150], ['zinglo', 200], ['beryllo', 250], ['ruggo', 250], ['maplo', 300], ['plungo', 300]],
  3: [['dustik', 250], ['kindlo', 300], ['swirlo', 300], ['berglo', 350], ['boltaro', 400]],
  4: [['mossaro', 350], ['loambo', 400], ['tidalo', 400], ['tuskino', 450], ['nimbato', 500], ['joltelo', 600]],
  5: [['ampidu', 200], ['lagorn', 300], ['driftan', 350], ['shimrel', 400], ['gorvund', 450], ['varkesh', 550]],   // #262
};
const lotEditions = lot => DEPTHS[lot].map(([id, depth]) => edition(id, depth, HIDDEN_NAMES));
const EDITIONS_225 = Object.keys(DEPTHS).flatMap(lotEditions);

/** Opalisse (complément du propriétaire du 28/12/2026 17:13) : même espèce, même identité, vraie source ; seule la phrase « créature de recette » change. */
const OPALISSE_TEXT = N('Petit pangolin d\'opale aux écailles irisées, qui se roule en boule au moindre bruit.',
  'A small opal pangolin with iridescent scales that curls into a ball at the slightest noise.',
  'Een klein opaalschubdier met iriserende schubben dat zich bij het minste geluid oprolt.',
  'Un pequeño pangolín de ópalo de escamas irisadas que se enrolla como una bola al menor ruido.');

const LOTS_225 = Object.fromEntries(Object.keys(DEPTHS).map(lot => [lot, lotEditions(lot).map(e => e.id)]));

/**
 * Tirage de `blocks` blocs : `pools` = { rareté: [éditions accessibles] }, `pity` = blocs éligibles depuis le dernier œuf de chaque rareté.
 * Un seul jet par bloc, la rareté la plus haute d'abord ; au plus UN œuf. Une rareté sans édition accessible n'avance pas sa garantie.
 * @returns {{ tier: string|null, edition: any, pity: object, at: number|null }}  `at` = rang du bloc gagnant (1 = premier)
 */
function roll(cfg, pools, pity, blocks, rand = Math.random) {
  const next = Object.fromEntries(TIERS.map(t => [t, Math.max(0, Number(pity?.[t]) || 0)]));
  const open = [...TIERS].reverse().filter(t => pools[t]?.length);
  for (let i = 1; i <= blocks && open.length; i++) {
    const u = rand();
    let sum = 0, won = null;
    for (const t of open) {
      next[t]++;
      sum += next[t] >= cfg[t].guaranteeBlocks ? 1 : cfg[t].chancePerMillion / 1_000_000;
      if (!won && u < sum) won = t;
    }
    if (!won) continue;
    next[won] = 0;
    const list = pools[won];
    return { tier: won, edition: list[Math.min(list.length - 1, Math.floor(rand() * list.length))], pity: next, at: i };
  }
  return { tier: null, edition: null, pity: next, at: null };
}

/** Lecture tolérante des réglages enregistrés. */
function normalize(raw) {
  const out = { enabled: raw?.enabled === true, epoch: Number(raw?.epoch) || 0 };
  for (const t of TIERS) out[t] = { ...DEFAULT_HIDDEN[t], ...(raw?.[t] ?? {}) };
  return out;
}

module.exports = { TIERS, DEFAULT_HIDDEN, SPECIES_225, EDITIONS_225, LOTS_225, OPALISSE_TEXT, HIDDEN_NAMES, roll, normalize };
