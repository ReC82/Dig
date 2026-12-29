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
  // #188 — propres aux lieux découverts en aventure
  ...adventure.RESOURCES.map(r => R(r.id, r.food, r.rarity, r.icon, r.color, r.names, r.seed)),
];
const BY_ID = new Map(RESOURCES.map(r => [r.id, Object.freeze(r)]));
const isNatural = id => BY_ID.has(id);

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
  enabled: false, openedAt: null, findsMin: null, finds: 3, seedChancePct: 25,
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
/** Vue joueur du régime d'une espèce (carte après éclosion, bestiaire découvert). */
function dietView(sp) {
  const d = diet(dietKey(sp));
  return d ? { id: d.id, detail: d.detail, icon: d.icon, names: d.names } : null;
}

/** Entrées d'un lieu pour un régime : { finds: compatibles, seeds: toutes celles du lieu }. */
function compatible(cfg, zoneId, key) {
  const d = diet(key);
  const out = { finds: [], seeds: [] };
  for (const e of cfg.tables?.[zoneId] ?? []) {
    const r = BY_ID.get(e.item);
    if (!r || (r.food !== 'seed' && !d?.eats.includes(r.food))) continue;   // #227 : une graine se transporte, elle ne se mange pas
    const x = { item: r.id, min: e.min, max: e.max, rarity: e.rarity ?? r.rarity };
    if (r.food === 'seed') out.seeds.push(x);
    else if (cfg.rarityWeights[x.rarity] > 0) out.finds.push(x);
  }
  return out;
}

/** #205 — nombre de trouvailles tiré entre `findsMin` et `finds` ; sans `findsMin`, toujours `finds`. */
const _findsMin = cfg => Math.min(cfg.finds, cfg.findsMin ?? cfg.finds);

/** Aperçu exact des quantités d'UNE sortie (toutes trouvailles cumulées) pour la fiche ; `pct` = chance de CHAQUE graine (jet unique partagé). */
function preview(cfg, zoneId, key) {
  const c = compatible(cfg, zoneId, key);
  const only = c.finds.length === 1, least = _findsMin(cfg);
  return {
    finds: cfg.finds, findsMin: least,
    items: c.finds.map(x => ({ item: x.item, rarity: x.rarity, min: only ? x.min * least : x.min, max: x.max * cfg.finds })),
    seeds: cfg.seedChancePct > 0 ? c.seeds.map(x => ({ item: x.item, rarity: x.rarity, min: x.min, max: x.max, pct: Math.round(cfg.seedChancePct * 10 / c.seeds.length) / 10 })) : [],
    seedChancePct: c.seeds.length ? cfg.seedChancePct : 0,
  };
}

/** Tirage d'une sortie : `rand(n)` = entier uniforme 0…n-1. Une graine au plus, toujours en plus des trouvailles. */
function roll(cfg, zoneId, key, rand) {
  const c = compatible(cfg, zoneId, key);
  const out = {};
  const add = x => { const q = x.min + rand(x.max - x.min + 1); if (q > 0) out[x.item] = (out[x.item] ?? 0) + q; };
  const total = c.finds.reduce((a, x) => a + cfg.rarityWeights[x.rarity], 0);
  const least = _findsMin(cfg), finds = total > 0 && least < cfg.finds ? least + rand(cfg.finds - least + 1) : cfg.finds;
  if (total > 0) for (let i = 0; i < finds; i++) {
    let n = rand(total);
    add(c.finds.find(x => (n -= cfg.rarityWeights[x.rarity]) < 0));
  }
  if (c.seeds.length && cfg.seedChancePct > 0 && rand(10_000) < Math.round(cfg.seedChancePct * 100)) add(c.seeds[rand(c.seeds.length)]);
  return out;
}

/** Lecture tolérante : entrées inconnues ignorées, lieux absents = valeurs par défaut. */
function normalize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const read = (raw, defs) => Object.fromEntries(Object.entries(defs).map(([z, def]) => [z, (Array.isArray(raw?.[z]) ? raw[z] : def).filter(e => isNatural(e?.item))]));
  const tables = read(d.tables, DEFAULT_FORAGE.tables);
  const pub = { ...DEFAULT_PUBLIC, ...(d.public ?? {}), tables: read(d.public?.tables, DEFAULT_PUBLIC.tables) };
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
  const next = { ...before, rarityWeights: { ...before.rarityWeights }, tables: { ...before.tables }, public: { ...before.public, tables: { ...before.public.tables } } };
  const int = (v, min, max, label) => { const n = Number(v); if (v === null || v === '' || !Number.isSafeInteger(n) || n < min || n > max) fail(`${label} : entier entre ${min} et ${max}.`, 'bad_setting'); return n; };
  const pub = input.public;
  if (pub !== undefined && (!pub || typeof pub !== 'object' || Array.isArray(pub))) fail('Butins naturels publics : réglages invalides.', 'bad_forage');
  // Première ouverture : jamais depuis le panel (les graines doivent servir) ; ensuite, OFF/ON d'urgence libre
  if (pub?.enabled === true && !next.public.openedAt) fail('Butins naturels publics : ouverts seulement avec les cultures et le puits (#171).', 'public_locked');
  for (const [src, dst] of [[input, next], [pub ?? {}, next.public]]) {
    if (src.enabled !== undefined) dst.enabled = src.enabled === true;
    if (src.finds !== undefined) dst.finds = int(src.finds, 1, MAX_FINDS, 'Trouvailles par sortie');
    if (src.seedChancePct !== undefined) {   // #205 : au centième (6,25 %)
      const n = Number(src.seedChancePct);
      if (src.seedChancePct === null || src.seedChancePct === '' || !(n >= 0 && n <= 100) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) fail('Chance de graine (%) : entre 0 et 100, deux décimales au plus.', 'bad_setting');
      dst.seedChancePct = Math.round(n * 100) / 100;
    }
    if (src.tables !== undefined) _checkTables(src.tables, dst.tables, int, fail, src === pub ? DEFAULT_PUBLIC.tables : DEFAULT_FORAGE.tables);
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
  dietKey, diet, dietView, compatible, preview, roll, normalize, check };
