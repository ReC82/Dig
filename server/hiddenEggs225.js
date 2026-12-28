'use strict';
/**
 * hiddenEggs225.js — « Œufs cachés » (#225, demande du propriétaire du 28/12/2026) : source permanente des espèces peu communes, rares et épiques.
 *
 * Données et calculs purs (aucune table, aucune écriture) ; le tirage est fait par creatures.processHidden.
 *   - Un bloc ORDINAIRE fini à la main (validé par le serveur) peut cacher un œuf. Les blocs du tirage fossile (légendaires, diamant) n'en font
 *     JAMAIS partie : aucun second jet sur le même bloc, collection fossile inchangée. Auto-Dig, bombes, runes, potions et Rage exclus.
 *   - UN jet par bloc pour toutes les raretés ; au plus un œuf par sauvegarde ; une garantie par rareté évite les longues séries sans rien.
 *   - Éditions permanentes et OUVERTES, une fois par compte et par espèce.
 * Lots de 3 à 6 espèces (ticket) : ajouter les fiches à SPECIES_225, les éditions à EDITIONS_225 et un lot à LOTS_225 (décision propre au lot).
 */
const { sp, VARIANT_NORMAL, ORIGINAL, EGG_ONLY, N } = require('./progressEggs206');

const TIERS = ['peu-commun', 'rare', 'epique'];
/** Chance par bloc (par million) et garantie (blocs éligibles sans œuf de cette rareté). Réglable au panel. */
const DEFAULT_HIDDEN = Object.freeze({ enabled: false, epoch: 0,
  'peu-commun': Object.freeze({ chancePerMillion: 10_000, guaranteeBlocks: 200 }),
  rare: Object.freeze({ chancePerMillion: 3_000, guaranteeBlocks: 600 }),
  epique: Object.freeze({ chancePerMillion: 1_000, guaranteeBlocks: 2_000 }) });

const uncommon = o => sp({ rarity: 'peu-commun', hours: 12, ...o });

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

const SPECIES_225 = [...LOT1];

const OPEN_CAP = 1_000_000;
const RANK = { 'peu-commun': 2, rare: 3, epique: 4 };
/** Identifiant STABLE et neutre (type + rang de rareté) : il part vers le navigateur avant l'éclosion, il ne doit pas nommer le Digling. */
const editionId = (typeId, rarity) => `cache_${typeId}_${RANK[rarity]}`;
const CELL = id => SPECIES_225.find(s => s.id === id) ?? { typeId: 'cristal', rarity: 'rare' };   // seule espèce antérieure : Opalisse
const edition = (speciesId, minDepth, names) => ({ id: editionId(CELL(speciesId).typeId, CELL(speciesId).rarity), speciesId, cap: OPEN_CAP, status: 'draft', minDepth, open: true, hidden: true, names, channels: { hidden: OPEN_CAP } });
const HIDDEN_NAMES = N('Œufs cachés', 'Hidden eggs', 'Verborgen eieren', 'Huevos ocultos');
/** Profondeur VALIDÉE de la saison à partir de laquelle chaque œuf peut apparaître (accès progressif). */
const EDITIONS_225 = [['thornik', 100], ['kraggo', 100], ['marsho', 150], ['delvo', 150], ['sootik', 200], ['hushlo', 200], ['opalisse', 250]]
  .map(([id, depth]) => edition(id, depth, HIDDEN_NAMES));

/** Opalisse (complément du propriétaire du 28/12/2026 17:13) : même espèce, même identité, vraie source ; seule la phrase « créature de recette » change. */
const OPALISSE_TEXT = N('Petit pangolin d\'opale aux écailles irisées, qui se roule en boule au moindre bruit.',
  'A small opal pangolin with iridescent scales that curls into a ball at the slightest noise.',
  'Een klein opaalschubdier met iriserende schubben dat zich bij het minste geluid oprolt.',
  'Un pequeño pangolín de ópalo de escamas irisadas que se enrolla como una bola al menor ruido.');

const LOTS_225 = { 1: EDITIONS_225.map(e => e.id) };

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
