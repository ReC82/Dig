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

const SPECIES_225 = [...LOT1, ...LOT2];

const OPEN_CAP = 1_000_000;
const RANK = { 'peu-commun': 2, rare: 3, epique: 4 };
/** Identifiant STABLE et neutre (type + rang de rareté) : il part vers le navigateur avant l'éclosion, il ne doit pas nommer le Digling. */
const editionId = (typeId, rarity) => `cache_${typeId}_${RANK[rarity]}`;
const CELL = id => SPECIES_225.find(s => s.id === id) ?? { typeId: 'cristal', rarity: 'rare' };   // seule espèce antérieure : Opalisse
const edition = (speciesId, minDepth, names) => ({ id: editionId(CELL(speciesId).typeId, CELL(speciesId).rarity), speciesId, cap: OPEN_CAP, status: 'draft', minDepth, open: true, hidden: true, names, channels: { hidden: OPEN_CAP } });
const HIDDEN_NAMES = N('Œufs cachés', 'Hidden eggs', 'Verborgen eieren', 'Huevos ocultos');
/** Profondeur VALIDÉE de la saison à partir de laquelle chaque œuf peut apparaître (accès progressif). */
const DEPTHS = {
  1: [['thornik', 100], ['kraggo', 100], ['marsho', 150], ['delvo', 150], ['sootik', 200], ['hushlo', 200], ['opalisse', 250]],
  2: [['flurro', 150], ['zinglo', 200], ['beryllo', 250], ['ruggo', 250], ['maplo', 300], ['plungo', 300]],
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
