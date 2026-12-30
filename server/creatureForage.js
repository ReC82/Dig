'use strict';
/**
 * creatureForage.js — Régimes alimentaires par ESPÈCE et butins NATURELS d'expédition (#170, demande du propriétaire du
 * 25/12/2026). Données et calculs purs : aucune table, aucune écriture (le moteur reste creatureExplore.js #158).
 *
 *   - RÉGIME : propre à l'espèce (jamais tiré par individu, jamais déduit du type ni de la rareté) ; 3 régimes principaux et
 *     des spécialisations extensibles (insectivore, piscivore). Descriptif : ni faim, ni nourrissage, ni malus d'absence.
 *   - RESSOURCES NATURELLES : petit catalogue à identifiants STABLES. Le LIEU fixe ce qui s'y trouve, le régime filtre ce que
 *     l'espèce rapporte ; les GRAINES, objets transportés, sont pour TOUS les régimes (#227). Rien de minable ; les ressources exclusives de Niviko (#168) n'en font pas partie.
 *   - DEUX BARÈMES : recette (créature de test, jamais créditée) et PUBLIC (`forage.public`, expéditions de 2 h, inventaire réel).
 *     Le public est prêt mais fermé : seul creatureExplore.openPublicForage(), appelé par la décision conjointe #170/#171/#172,
 *     l'ouvre. D'ici là, aucune de ces ressources n'est au catalogue commun (`monuments.resources()`).
 *   - TABLE PAR LIEU (#253) : la même liste sert à l'affichage et au tirage. Ce qui se mange ou se chasse dépend du régime ; graines et récoltes
 *     non comestibles (`CARRIED`) sont pour tous. Chance de graine PAR LIEU (`seedZones`, sinon `seedChancePct`), jamais par espèce ; `pct` = vraie
 *     chance d'en rapporter au moins un dans la sortie, nombre de trouvailles et poids compris.
 *   - GARANTIE (#227) : au plus `seedGuarantee` retours de suite sans graine, par COMPTE. Règle et graine figées au départ (`pityOf`), série comptée au
 *     retour (`pityStep`), une seule fois ; jamais une graine rare, jamais un second tirage.
 *   - GRAINES : contrat commun avec #171 (cultures) et #188 (aventures) : `seed = { plantId, harvest, zoneId }`.
 */

const adventure = require('./adventureData');   // #188 : lieux découverts en aventure et leurs ressources

const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });
const IMG = id => `/assets/creatures/resources/v1/${id}-128.webp`;
const CONTRACT_VERSION = 1;

/** Régimes : `eats` = familles de ressources que l'espèce rapporte. */
const DIETS = {
  herbivore: { icon: '🌿', eats: ['plant', 'seed'], names: N('Herbivore', 'Herbivore', 'Herbivoor', 'Herbívoro', 'Erbivoro') },
  carnivore: { icon: '🍖', eats: ['game', 'fish', 'insect'], names: N('Carnivore', 'Carnivore', 'Carnivoor', 'Carnívoro', 'Carnivoro') },
  omnivore: { icon: '🍽️', eats: ['plant', 'seed', 'insect', 'fish'], names: N('Omnivore', 'Omnivore', 'Omnivoor', 'Omnívoro', 'Onnivoro') },
};
/** Spécialisations d'un régime principal : elles remplacent ses familles. */
const DIET_DETAILS = {
  insectivore: { of: 'carnivore', icon: '🪲', eats: ['insect'], names: N('Insectivore', 'Insectivore', 'Insecteneter', 'Insectívoro', 'Insettivoro') },
  piscivore: { of: 'carnivore', icon: '🐟', eats: ['fish'], names: N('Piscivore', 'Piscivore', 'Viseter', 'Piscívoro', 'Piscivoro') },
};

/**
 * Associations PROPOSÉES pour les espèces antérieures à #177 (les 8 espèces fossiles ont déjà le leur). Écrites une seule fois
 * (décision), et seulement sur une fiche sans régime : un choix fait dans le panel n'est jamais écrasé.
 */
const SPECIES_DIETS = {
  lithor: { diet: 'omnivore' },
  taupyre: { diet: 'carnivore', dietDetail: 'insectivore' },    // taupe
  opalisse: { diet: 'carnivore', dietDetail: 'insectivore' },   // pangolin
  mousselin: { diet: 'herbivore' },                             // boule de mousse et de trèfles
  givrelutin: { diet: 'omnivore' },                             // Niviko : expéditions ordinaires (#229), jamais celles de son monde
  ambrelin: { diet: 'herbivore' },
};

const R = (id, food, rarity, icon, color, names, seed) => ({ id, food, rarity, icon, color, category: food === 'seed' ? 'seed' : 'natural', image: IMG(id), names, ...(seed ? { seed } : {}) });
const RESOURCES = [
  R('baies', 'plant', 'commun', '🫐', '#b3344f', N('Baies des bois', 'Wild berries', 'Bosbessen', 'Bayas silvestres', 'Bacche di bosco')),
  R('herbes', 'plant', 'commun', '🌿', '#6aa84f', N('Herbes sauvages', 'Wild herbs', 'Wilde kruiden', 'Hierbas silvestres', 'Erbe selvatiche')),
  R('roseau', 'plant', 'peu-commun', '🌾', '#8a6a3a', N('Roseaux', 'Reeds', 'Riet', 'Juncos', 'Canne di palude')),
  R('insectes', 'insect', 'commun', '🪲', '#2f8f83', N('Insectes', 'Insects', 'Insecten', 'Insectos', 'Insetti')),
  R('soie', 'insect', 'peu-commun', '🧵', '#d9d2e6', N('Soie sauvage', 'Wild silk', 'Wilde zijde', 'Seda silvestre', 'Seta selvatica')),
  R('poisson', 'fish', 'commun', '🐟', '#5fa8c9', N('Poisson', 'Fish', 'Vis', 'Pescado', 'Pesce')),
  R('viande', 'game', 'commun', '🍖', '#a8523a', N('Viande sauvage', 'Game meat', 'Wild vlees', 'Carne de caza', 'Selvaggina')),
  R('cuir', 'game', 'peu-commun', '🟤', '#9a6236', N('Cuir', 'Leather', 'Leer', 'Cuero', 'Cuoio')),
  // #228 — carnivores généralistes seulement (famille « gibier ») : ingrédients des potions de Rage II et III (ragePotionCraft.js)
  R('croc', 'game', 'peu-commun', '🦷', '#e8dcc0', N('Croc', 'Fang', 'Slagtand', 'Colmillo', 'Zanna')),
  R('corne', 'game', 'rare', '📯', '#a9743a', N('Corne', 'Horn', 'Hoorn', 'Cuerno', 'Corno')),
  R('graine_roncier', 'seed', 'rare', '🌰', '#7b4a86', N('Graine de roncier', 'Bramble seed', 'Braamzaad', 'Semilla de zarza', 'Seme di rovo'), { plantId: 'roncier', harvest: 'baies', zoneId: 'lisiere' }),
  R('graine_roseau', 'seed', 'rare', '🌱', '#5fb8a8', N('Graine de roseau', 'Reed seed', 'Rietzaad', 'Semilla de junco', 'Seme di canna'), { plantId: 'roseau', harvest: 'roseau', zoneId: 'marais_lumineux' }),
  // #171 — cultures : blé et lampiole. `zoneId` = lieu principal de la graine dans le barème PUBLIC (tables de recette inchangées).
  R('graine_ble', 'seed', 'rare', '🌾', '#d9b14a', N('Graine de blé', 'Wheat seed', 'Tarwezaad', 'Semilla de trigo', 'Seme di grano'), { plantId: 'ble', harvest: 'ble', zoneId: 'lisiere' }),
  R('ble', 'plant', 'commun', '🌾', '#e0b83f', N('Blé', 'Wheat', 'Tarwe', 'Trigo', 'Grano')),
  R('graine_lampiole', 'seed', 'rare', '🌱', '#5a4fb0', N('Graine de lampiole', 'Lanternbell seed', 'Lampionbloemzaad', 'Semilla de farolilla', 'Seme di lanternella'), { plantId: 'lampiole', harvest: 'lampiole', zoneId: 'rives_lac' }),
  R('lampiole', 'plant', 'rare', '🏮', '#7a63c9', N('Fleur de lampiole', 'Lanternbell flower', 'Lampionbloem', 'Flor de farolilla', 'Fiore di lanternella')),
  // #240 — plantes propres à DIG! : la graine vient d'un lieu, la récolte seulement d'un champ. Trois ordinaires (engrais, compost.js), trois rares (catalyseurs, alchemy.js).
  R('graine_cendrelle', 'seed', 'rare', '🌱', '#c2532a', N('Graine de cendrelle', 'Emberleaf seed', 'Gloeibladzaad', 'Semilla de brasilla', 'Seme di bracella'), { plantId: 'cendrelle', harvest: 'cendrelle', zoneId: 'lisiere' }),
  R('cendrelle', 'plant', 'commun', '🍂', '#c2532a', N('Feuille de cendrelle', 'Emberleaf', 'Gloeiblad', 'Hoja de brasilla', 'Foglia di bracella')),
  R('graine_radis_ambre', 'seed', 'rare', '🌱', '#e09a2c', N('Graine de radis d\'ambre', 'Amber radish seed', 'Barnsteenradijszaad', 'Semilla de rábano de ámbar', 'Seme di ravanello d\'ambra'), { plantId: 'radis_ambre', harvest: 'radis_ambre', zoneId: 'rives_lac' }),
  R('radis_ambre', 'plant', 'commun', '🧅', '#e09a2c', N('Radis d\'ambre', 'Amber radish', 'Barnsteenradijs', 'Rábano de ámbar', 'Ravanello d\'ambra')),
  R('graine_perle_marais', 'seed', 'rare', '🌱', '#6fc7bd', N('Graine de perle des marais', 'Marsh pearl seed', 'Moerasparelzaad', 'Semilla de perla del pantano', 'Seme di perla di palude'), { plantId: 'perle_marais', harvest: 'perle_marais', zoneId: 'marais_lumineux' }),
  R('perle_marais', 'plant', 'peu-commun', '🫧', '#6fc7bd', N('Perle des marais', 'Marsh pearl', 'Moerasparel', 'Perla del pantano', 'Perla di palude')),
  R('graine_prismefleur', 'seed', 'rare', '🌱', '#d8b6e6', N('Graine de prismefleur', 'Prismbloom seed', 'Prismabloemzaad', 'Semilla de prismaflor', 'Seme di prismafiore'), { plantId: 'prismefleur', harvest: 'prismefleur', zoneId: 'carriere' }),
  R('prismefleur', 'plant', 'rare', '🌸', '#d8b6e6', N('Prismefleur', 'Prismbloom', 'Prismabloem', 'Prismaflor', 'Prismafiore')),
  R('graine_givretille', 'seed', 'rare', '🌱', '#8fb9e0', N('Graine de givretille', 'Frostbell seed', 'Rijpklokjezaad', 'Semilla de escarchina', 'Seme di brinella'), { plantId: 'givretille', harvest: 'givretille', zoneId: 'hautes_terres' }),
  R('givretille', 'plant', 'rare', '🌼', '#8fb9e0', N('Fleur de givretille', 'Frostbell', 'Rijpklokje', 'Flor de escarchina', 'Fiore di brinella')),
  R('graine_sauge_lune', 'seed', 'rare', '🌱', '#a9a6c4', N('Graine de sauge de lune', 'Moon sage seed', 'Maansaliezaad', 'Semilla de salvia lunar', 'Seme di salvia lunare'), { plantId: 'sauge_lune', harvest: 'sauge_lune', zoneId: 'vallon_lucioles' }),
  R('sauge_lune', 'plant', 'rare', '🌿', '#a9a6c4', N('Sauge de lune', 'Moon sage', 'Maansalie', 'Salvia lunar', 'Salvia lunare')),
  // #188 — propres aux lieux découverts en aventure
  ...adventure.RESOURCES.map(r => R(r.id, r.food, r.rarity, r.icon, r.color, r.names, r.seed)),
];
const BY_ID = new Map(RESOURCES.map(r => [r.id, Object.freeze(r)]));
const isNatural = id => BY_ID.has(id);
/** #253 — plantes d'artisanat : elles se ramassent, tous les régimes en rapportent là où il y en a. Plume, cuir, croc et corne restent de la chasse. */
const CARRIED = new Set(['roseau', 'saxifrage']);
/** Graines de cultures longues (24 h, crops.js) : trois fois moins souvent que les autres quand un lieu en propose plusieurs (#253). */
const RARE_SEEDS = new Set(['graine_lampiole', 'graine_racine_doree', 'graine_airelle', 'graine_prismefleur', 'graine_givretille', 'graine_sauge_lune']);
/**
 * #253 — chance de graine de base par lieu : 12,5 % là où pousse une culture ordinaire (GO du propriétaire du 29/12/2026, #227 et #253), 6,25 % là où
 * il n'y a qu'une graine rare. Écrite par la décision `issue253-…` ; un lieu absent suit `seedChancePct`.
 */
const SEED_ZONES = { lisiere: 12.5, rives_lac: 12.5, carriere: 12.5, prairie_vent: 12.5, marais_lumineux: 12.5, foret_brumes: 12.5, verger_oublie: 12.5, vallon_lucioles: 6.25, ravin_racines: 6.25, hautes_terres: 6.25 };

/** #240 — graines ajoutées aux lieux par la décision `issue240-…` (jamais dans les tables du code) : chacune dans le lieu de son contrat (`seed.zoneId`). */
const SEEDS_240 = ['graine_cendrelle', 'graine_radis_ambre', 'graine_perle_marais', 'graine_prismefleur', 'graine_givretille', 'graine_sauge_lune'];
const _seedWeight = id => (RARE_SEEDS.has(id) ? 1 : 3);
/**
 * Ajoute des graines aux lieux SANS baisser la chance de celles qui y sont, à aucun niveau : la chance du lieu monte dans la proportion des poids, et compense le
 * partage du bonus de niveau (`maxBonus` points au plus). Un seul jet par sortie, inchangé. Lieu réglé à 0 % : il le reste. Renvoie { tables, seedZones, added } : seulement les lieux modifiés.
 */
function withSeeds(pub, ids, maxBonus = 2.25) {
  const out = { tables: {}, seedZones: {}, added: [] };
  for (const id of ids) {
    const zone = BY_ID.get(id)?.seed?.zoneId, list = out.tables[zone] ?? pub.tables[zone];
    if (!list || list.some(e => e.item === id)) continue;
    const sum = list.filter(e => isSeed(e.item)).reduce((a, e) => a + _seedWeight(e.item), 0), base = out.seedZones[zone] ?? seedBase(pub, zone);
    out.tables[zone] = [...list, { item: id, min: 1, max: 1 }];
    if (sum > 0) { const more = _seedWeight(id) / sum; out.seedZones[zone] = base > 0 ? Math.min(100, Math.ceil((base * (1 + more) + maxBonus * more) * 100 - 1e-6) / 100) : 0; }
    out.added.push(id);
  }
  return out;
}

/** Destination propre aux butins naturels, ajoutée aux zones #158 quand ils sont ouverts (recette, puis public). */
const TEST_ZONES = [
  { id: 'rives_lac', status: 'active', order: 20, icon: '🏞️', image: '/assets/creatures/zones/v1/rives_lac-640.webp', thumb: '/assets/creatures/zones/v1/rives_lac-320.webp',
    names: N('Rives du lac', 'Lake shore', 'Meeroever', 'Orillas del lago', 'Rive del lago'),
    descriptions: N('Une berge tranquille, entre roseaux et eau claire.', 'A quiet bank, between reeds and clear water.', 'Een rustige oever, tussen riet en helder water.',
      'Una orilla tranquila, entre juncos y agua clara.', 'Una riva tranquilla, tra canne e acqua limpida.'),
    rewards: [] },
];

/**
 * Barème de recette (raisonnable, réversible, réglable dans le panel). Chaque sortie fait `finds` trouvailles parmi les
 * ressources du lieu compatibles avec le régime (poids = rareté), puis UN jet de graine : même volume pour tous les régimes.
 */
const MAX_FINDS = 4, MAX_QTY = 5;
const DEFAULT_FORAGE = {
  enabled: false, finds: 2, seedChancePct: 5, simulateDiet: null,
  rarityWeights: { commun: 60, 'peu-commun': 25, rare: 10 },
  tables: {
    lisiere: [{ item: 'baies', min: 1, max: 2 }, { item: 'herbes', min: 1, max: 2 }, { item: 'insectes', min: 1, max: 2 }, { item: 'soie', min: 1, max: 1 },
      { item: 'viande', min: 1, max: 2 }, { item: 'cuir', min: 1, max: 1 }, { item: 'graine_roncier', min: 1, max: 1 }],
    rives_lac: [{ item: 'herbes', min: 1, max: 2 }, { item: 'roseau', min: 1, max: 1 }, { item: 'insectes', min: 1, max: 2 }, { item: 'poisson', min: 1, max: 2 },
      { item: 'graine_roseau', min: 1, max: 1 }],
  },
};
/**
 * Barème PUBLIC (sorties de 2 h, ⚡40) : raisonnable, réversible, réglable dans le panel. 3 trouvailles au lieu de 2, et une graine
 * toutes les 4 sorties en moyenne : à 5 %, une parcelle resterait vide pendant des jours. Chaque culture #171 a une source : roncier
 * en Lisière, lampiole au lac, blé aux deux. La graine de roseau n'y est pas : aucune culture ne l'utilise encore.
 * #205 (27/12/2026) : sorties de 30 min, 1 à 2 trouvailles et 6,25 % de graine, écrits par la décision
 * `issue205-…` de creatureExplore.js (même chance de graine par heure de sortie + repos). Le Mousselin (herbivore, premier œuf garanti à chaque compte) en rend les trois accessibles à tous.
 */
const DEFAULT_PUBLIC = {
  enabled: false, openedAt: null, findsMin: null, finds: 3, seedChancePct: 25, seedZones: {}, seedGuarantee: 0,
  tables: {
    lisiere: [...DEFAULT_FORAGE.tables.lisiere, { item: 'graine_ble', min: 1, max: 1 }, { item: 'croc', min: 1, max: 1 }, { item: 'corne', min: 1, max: 1 }],
    rives_lac: [...DEFAULT_FORAGE.tables.rives_lac.filter(e => e.item !== 'graine_roseau'), { item: 'graine_lampiole', min: 1, max: 1 }, { item: 'graine_ble', min: 1, max: 1 }],
    ...Object.fromEntries(adventure.PLACES.map(p => [p.id, p.table])),   // #188 : seulement pour qui les a découverts (creatureExplore._zonesOf)
  },
};
DEFAULT_FORAGE.public = DEFAULT_PUBLIC;
const RARITIES = Object.keys(DEFAULT_FORAGE.rarityWeights);

/** Clé d'un régime : 'herbivore' ou 'carnivore/insectivore'. */
const dietKey = sp => (sp?.diet ? `${sp.diet}${sp.dietDetail ? `/${sp.dietDetail}` : ''}` : null);
const DIET_KEYS = [...Object.keys(DIETS), ...Object.entries(DIET_DETAILS).map(([k, d]) => `${d.of}/${k}`)];
/** Régime résolu et localisé ({ key, id, detail, icon, names, eats }) ; null si inconnu. */
function diet(key) {
  const [id, detail] = String(key ?? '').split('/');
  const base = Object.hasOwn(DIETS, id) ? DIETS[id] : null;
  if (!base) return null;
  const spec = detail && Object.hasOwn(DIET_DETAILS, detail) && DIET_DETAILS[detail].of === id ? DIET_DETAILS[detail] : null;
  const d = spec ?? base;
  return { key: spec ? `${id}/${detail}` : id, id, detail: spec ? detail : null, icon: d.icon, names: d.names, eats: d.eats };
}
/** Régimes et spécialisations, pour dire qui rapporte une ressource (#253). */
const dietList = () => DIET_KEYS.map(k => { const d = diet(k); return { key: k, icon: d.icon, names: d.names }; });
/** Vue joueur du régime d'une espèce (carte après éclosion, bestiaire découvert). */
function dietView(sp) {
  const d = diet(dietKey(sp));
  return d ? { id: d.id, detail: d.detail, icon: d.icon, names: d.names } : null;
}

/**
 * Entrées d'un lieu pour un régime : { finds: compatibles, seeds: toutes celles du lieu, blank }. `blank` = poids d'une trouvaille vide, seulement quand
 * rien du lieu ne convient à son régime : une récolte ouverte à tous garde alors une chance ordinaire au lieu de devenir certaine (#253).
 */
function compatible(cfg, zoneId, key) {
  const d = diet(key);
  const out = { finds: [], seeds: [], blank: 0 };
  let own = false;
  for (const e of cfg.tables?.[zoneId] ?? []) {
    const r = BY_ID.get(e.item), eats = !!r && !!d?.eats.includes(r.food);
    if (!r || (r.food !== 'seed' && !eats && !CARRIED.has(r.id))) continue;   // #227 : une graine se transporte, elle ne se mange pas
    const x = { item: r.id, min: e.min, max: e.max, rarity: e.rarity ?? r.rarity };
    if (r.food === 'seed') out.seeds.push({ ...x, weight: _seedWeight(r.id) });
    else if (cfg.rarityWeights[x.rarity] > 0) { out.finds.push(x); own ||= eats; }
  }
  if (new Set(out.seeds.map(x => x.weight)).size === 1) for (const x of out.seeds) x.weight = 1;
  if (out.finds.length && !own) out.blank = cfg.rarityWeights.commun || 1;
  return out;
}
/** Chance de graine d'une sortie dans un lieu (%) : base du lieu, plus les points du niveau (`seedBonus`, #227). 0 = pas de jet. */
const seedBase = (cfg, zoneId) => cfg.seedZones?.[zoneId] ?? cfg.seedChancePct;
const seedPct = (cfg, zoneId) => { const b = seedBase(cfg, zoneId); return b > 0 ? Math.min(100, _r2(b + (cfg.seedBonus ?? 0))) : 0; };
const _r2 = n => Math.round(n * 100) / 100;

/** #205 — nombre de trouvailles tiré entre `findsMin` et `finds` ; sans `findsMin`, toujours `finds`. */
const _findsMin = cfg => Math.min(cfg.finds, cfg.findsMin ?? cfg.finds);

/** Vraie chance (%) d'en rapporter au moins un : `share` = part d'une trouvaille, sur chaque nombre de trouvailles possible ; une quantité tirée à 0 ne compte pas. */
function _atLeastOne(share, x, cfg) {
  const hit = share * (x.min > 0 ? 1 : x.max / (x.max + 1)), least = _findsMin(cfg);
  let miss = 0;
  for (let k = least; k <= cfg.finds; k++) miss += (1 - hit) ** k;
  return _r2(100 * (1 - miss / (cfg.finds - least + 1)));
}
/** Aperçu exact d'UNE sortie (toutes trouvailles cumulées) ; `pct` = vraie chance d'en rapporter ; graines : chance de CHACUNE (jet unique partagé). */
function preview(cfg, zoneId, key) {
  const c = compatible(cfg, zoneId, key), least = _findsMin(cfg), chance = seedPct(cfg, zoneId);
  const only = c.finds.length === 1 && !c.blank, total = c.blank + c.finds.reduce((a, x) => a + cfg.rarityWeights[x.rarity], 0), seeds = c.seeds.reduce((a, x) => a + x.weight, 0);
  return {
    finds: cfg.finds, findsMin: least,
    items: c.finds.map(x => ({ item: x.item, rarity: x.rarity, min: only ? x.min * least : x.min, max: x.max * cfg.finds, pct: _atLeastOne(cfg.rarityWeights[x.rarity] / total, x, cfg) })),
    seeds: chance > 0 ? c.seeds.map(x => ({ item: x.item, rarity: x.rarity, min: x.min, max: x.max, pct: _r2(chance * x.weight / seeds) })) : [],
    seedChancePct: c.seeds.length ? chance : 0,
    ...(cfg.seedBonus > 0 && chance > 0 && c.seeds.length ? { seedBonus: cfg.seedBonus } : {}),
  };
}
/**
 * #253 — un lieu vu sans choisir de Digling : chaque trouvaille avec les régimes qui la rapportent (null = tous) et l'intervalle de leurs vraies chances ;
 * graines à la chance de base du lieu. Calculé avec `preview`, donc avec les règles du tirage.
 */
function place(cfg, zoneId) {
  const per = DIET_KEYS.map(k => [k, preview(cfg, zoneId, k)]), base = preview({ ...cfg, seedBonus: 0 }, zoneId, null), items = [];
  for (const e of cfg.tables?.[zoneId] ?? []) {
    const by = per.map(([k, p]) => [k, p.items.find(x => x.item === e.item)]).filter(x => x[1]);
    if (!by.length) continue;
    const pct = by.map(x => x[1].pct);
    items.push({ item: e.item, rarity: by[0][1].rarity, food: BY_ID.get(e.item).food, min: e.min, max: e.max * cfg.finds, diets: by.length === DIET_KEYS.length ? null : by.map(x => x[0]), pctMin: Math.min(...pct), pctMax: Math.max(...pct) });
  }
  return { finds: cfg.finds, findsMin: _findsMin(cfg), items, seeds: base.seeds, seedChancePct: base.seedChancePct, seedCounts: pityCounts(base) };   // #227 : un retour d'ici compte-t-il pour la garantie ?
}

/** Tirage d'une sortie : `rand(n)` = entier uniforme 0…n-1. Une graine au plus, toujours en plus des trouvailles. */
function roll(cfg, zoneId, key, rand) {
  const c = compatible(cfg, zoneId, key), chance = seedPct(cfg, zoneId);
  const out = {};
  const add = x => { const q = x.min + rand(x.max - x.min + 1); if (q > 0) out[x.item] = (out[x.item] ?? 0) + q; };
  const pick = (list, weight, total) => { let n = rand(total); return list.find(x => (n -= weight(x)) < 0); };   // undefined = trouvaille vide
  const w = x => cfg.rarityWeights[x.rarity], total = c.blank + c.finds.reduce((a, x) => a + w(x), 0);
  const least = _findsMin(cfg), finds = total > 0 && least < cfg.finds ? least + rand(cfg.finds - least + 1) : cfg.finds;
  if (total > 0) for (let i = 0; i < finds; i++) { const x = pick(c.finds, w, total); if (x) add(x); }
  if (c.seeds.length && chance > 0 && rand(10_000) < Math.round(chance * 100)) add(pick(c.seeds, x => x.weight, c.seeds.reduce((a, x) => a + x.weight, 0)));
  return out;
}

/**
 * #227 — garantie anti-série noire. `pityOf` : contrat figé au départ d'une sortie ordinaire, { max, item }, null si la garantie est coupée ou si le lieu n'offre
 * aucune graine ordinaire. Tiré APRÈS tout le butin : il ne change aucun tirage. Même répartition que le jet du lieu, graines rares exclues.
 */
function pityOf(cfg, zoneId, rand) {
  if (!(cfg.seedGuarantee > 0) || !(seedPct(cfg, zoneId) > 0)) return null;
  const l = compatible(cfg, zoneId, null).seeds.filter(x => !RARE_SEEDS.has(x.item));
  return l.length ? { max: cfg.seedGuarantee, item: l[l.length > 1 ? rand(l.length) : 0].item } : null;
}
const isSeed = id => BY_ID.get(id)?.food === 'seed';
/** Sortie qui compte dans la série : son lieu offrait une graine ordinaire (table figée au départ, anciennes sorties comprises). */
const pityCounts = f => !!f && f.seedChancePct > 0 && (f.seeds ?? []).some(x => isSeed(x.item) && !RARE_SEEDS.has(x.item));
/**
 * Un retour : { streak, gift }. Une graine trouvée, même rare, remet la série à zéro ; sinon la sortie qui atteint `max` rapporte SA graine figée.
 * Une sortie partie sans contrat (avant #227) avance la série sans jamais recevoir la garantie.
 */
function pityStep(streak, f, loot) {
  if (!pityCounts(f)) return { streak, gift: null };
  if (Object.keys(loot).some(id => isSeed(id) && loot[id] > 0)) return { streak: 0, gift: null };
  return f.pity && streak + 1 >= f.pity.max ? { streak: 0, gift: f.pity.item } : { streak: streak + 1, gift: null };
}

/** Lecture tolérante : entrées inconnues ignorées, lieux absents = valeurs par défaut. */
function normalize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const read = (raw, defs) => Object.fromEntries(Object.entries(defs).map(([z, def]) => [z, (Array.isArray(raw?.[z]) ? raw[z] : def).filter(e => isNatural(e?.item))]));
  const tables = read(d.tables, DEFAULT_FORAGE.tables);
  const pub = { ...DEFAULT_PUBLIC, ...(d.public ?? {}), tables: read(d.public?.tables, DEFAULT_PUBLIC.tables), seedZones: { ...(d.public?.seedZones ?? {}) } };
  return { ...DEFAULT_FORAGE, ...d, public: pub, simulateDiet: diet(d.simulateDiet)?.key ?? null, rarityWeights: { ...DEFAULT_FORAGE.rarityWeights, ...(d.rarityWeights ?? {}) }, tables };
}

/** Barème public sous la forme attendue par compatible/preview/roll (poids de rareté communs aux deux barèmes). */
const publicCfg = cfg => ({ ...cfg.public, rarityWeights: cfg.rarityWeights });

function _checkTables(input, out, int, fail, zones) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Butins naturels : objet { lieu: [entrées] }.', 'bad_forage');
  for (const [z, list] of Object.entries(input)) {
    if (!Object.hasOwn(zones, z)) fail(`Butins naturels : lieu inconnu (${z}).`, 'bad_forage');
    if (!Array.isArray(list) || list.length > RESOURCES.length) fail(`Butins naturels ${z} : liste de ${RESOURCES.length} entrées au plus.`, 'bad_forage');
    const seen = new Set();
    out[z] = list.map(e => {
      const r = BY_ID.get(String(e?.item ?? ''));
      if (!r || seen.has(r.id)) fail(`Butins naturels ${z} : ressource inconnue ou en double (${e?.item}). Rien de minable, rien d'exclusif à Niviko.`, 'bad_material');
      seen.add(r.id);
      const min = int(e.min, 0, MAX_QTY, `${z}/${r.id} min`), max = int(e.max, 1, r.food === 'seed' ? 1 : MAX_QTY, `${z}/${r.id} max`);
      if (min > max) fail(`${z}/${r.id} : min ≤ max.`, 'bad_forage');
      if (e.rarity !== undefined && !RARITIES.includes(e.rarity)) fail(`${z}/${r.id} : rareté ${RARITIES.join(', ')}.`, 'bad_rarity');
      return { item: r.id, min, max, ...(e.rarity ? { rarity: e.rarity } : {}) };
    });
  }
}

/** Contrôle d'une saisie du panel ; `fail(message, code)` doit lever l'erreur du module appelant. */
function check(input, before, fail) {
  const next = { ...before, rarityWeights: { ...before.rarityWeights }, tables: { ...before.tables }, public: { ...before.public, tables: { ...before.public.tables }, seedZones: { ...before.public.seedZones } } };
  const int = (v, min, max, label) => { const n = Number(v); if (v === null || v === '' || !Number.isSafeInteger(n) || n < min || n > max) fail(`${label} : entier entre ${min} et ${max}.`, 'bad_setting'); return n; };
  const pub = input.public;
  if (pub !== undefined && (!pub || typeof pub !== 'object' || Array.isArray(pub))) fail('Butins naturels publics : réglages invalides.', 'bad_forage');
  // Première ouverture : jamais depuis le panel (les graines doivent servir) ; ensuite, OFF/ON d'urgence libre
  if (pub?.enabled === true && !next.public.openedAt) fail('Butins naturels publics : ouverts seulement avec les cultures et le puits (#171).', 'public_locked');
  const rate = (v, label) => {   // #205 : au centième (6,25 %)
    const n = Number(v);
    if (v === null || v === '' || !(n >= 0 && n <= 100) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) fail(`${label} : entre 0 et 100, deux décimales au plus.`, 'bad_setting');
    return _r2(n);
  };
  for (const [src, dst] of [[input, next], [pub ?? {}, next.public]]) {
    if (src.enabled !== undefined) dst.enabled = src.enabled === true;
    if (src.finds !== undefined) dst.finds = int(src.finds, 1, MAX_FINDS, 'Trouvailles par sortie');
    if (src.seedChancePct !== undefined) dst.seedChancePct = rate(src.seedChancePct, 'Chance de graine (%)');
    if (src.tables !== undefined) _checkTables(src.tables, dst.tables, int, fail, src === pub ? DEFAULT_PUBLIC.tables : DEFAULT_FORAGE.tables);
  }
  if (pub?.seedZones !== undefined) {   // #253 : chance par lieu ; null = retour au taux commun
    if (!pub.seedZones || typeof pub.seedZones !== 'object' || Array.isArray(pub.seedZones)) fail('Chance de graine par lieu : objet { lieu: % }.', 'bad_forage');
    for (const [z, v] of Object.entries(pub.seedZones)) {
      if (!Object.hasOwn(DEFAULT_PUBLIC.tables, z)) fail(`Chance de graine par lieu : lieu inconnu (${z}).`, 'bad_forage');
      if (v === null) delete next.public.seedZones[z]; else next.public.seedZones[z] = rate(v, `Chance de graine, ${z} (%)`);
    }
  }
  if (pub?.seedGuarantee !== undefined) {   // #227 : 0 = coupée ; les sorties parties gardent leur règle
    next.public.seedGuarantee = int(pub.seedGuarantee, 0, 50, 'Graine garantie (retours)');
    if (next.public.seedGuarantee === 1) fail('Graine garantie : 0 (coupée) ou entre 2 et 50 retours.', 'bad_setting');
  }
  if (pub?.findsMin !== undefined) next.public.findsMin = pub.findsMin === null ? null : int(pub.findsMin, 1, next.public.finds, 'Trouvailles minimum par sortie');
  else if (next.public.findsMin > next.public.finds) next.public.findsMin = next.public.finds;
  if (input.simulateDiet !== undefined) {
    if (input.simulateDiet && !DIET_KEYS.includes(input.simulateDiet)) fail(`Régime simulé : ${DIET_KEYS.join(', ')} (ou vide).`, 'bad_diet');
    next.simulateDiet = input.simulateDiet || null;
  }
  if (input.rarityWeights !== undefined) {
    for (const k of RARITIES) if (input.rarityWeights?.[k] !== undefined) next.rarityWeights[k] = int(input.rarityWeights[k], 0, 1000, `Poids ${k}`);
    if (!RARITIES.some(k => next.rarityWeights[k] > 0)) fail('Poids de rareté : au moins un poids > 0.', 'bad_setting');
  }
  return next;
}

module.exports = { publicCfg, DEFAULT_PUBLIC, CONTRACT_VERSION, DIETS, DIET_DETAILS, DIET_KEYS, SPECIES_DIETS, RESOURCES, TEST_ZONES, DEFAULT_FORAGE, isNatural, resource: id => BY_ID.get(id) ?? null,
  dietKey, diet, dietView, dietList, CARRIED, RARE_SEEDS, SEED_ZONES, SEEDS_240, withSeeds, seedPct, compatible, preview, place, roll, isSeed, pityOf, pityCounts, pityStep, normalize, check };
