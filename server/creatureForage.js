'use strict';
/**
 * creatureForage.js — Régimes alimentaires par ESPÈCE et butins NATURELS d'expédition (#170, demande du propriétaire du
 * 25/12/2026). Données et calculs purs : aucune table, aucune écriture (le moteur reste creatureExplore.js #158).
 *
 *   - RÉGIME : propre à l'espèce (jamais tiré par individu, jamais déduit du type ni de la rareté) ; 3 régimes principaux et
 *     des spécialisations extensibles (insectivore, piscivore). Descriptif : ni faim, ni nourrissage, ni malus d'absence.
 *   - RESSOURCES NATURELLES : petit catalogue à identifiants STABLES. Le LIEU fixe ce qui s'y trouve, le régime filtre ce que
 *     l'espèce rapporte. Rien de minable ; les ressources exclusives de Niviko (#168) n'en font pas partie.
 *   - RECETTE SEULEMENT : volontairement NON enregistrées dans le catalogue commun (`monuments.resources()`). Elles ne peuvent
 *     donc entrer ni dans l'inventaire réel, ni dans une vente, un échange, un coût du village ou une zone publique. Les
 *     mettre en circulation est une décision du propriétaire après sa recette.
 *   - GRAINES : contrat commun avec #171 (cultures) et #188 (aventures) : `seed = { plantId, harvest, zoneId }`.
 */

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
  givrelutin: { diet: 'omnivore' },                             // Niviko : descriptif, ses expéditions (#168) ne changent pas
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
  R('graine_roncier', 'seed', 'rare', '🌰', '#7b4a86', N('Graine de roncier', 'Bramble seed', 'Braamzaad', 'Semilla de zarza', 'Seme di rovo'), { plantId: 'roncier', harvest: 'baies', zoneId: 'lisiere' }),
  R('graine_roseau', 'seed', 'rare', '🌱', '#5fb8a8', N('Graine de roseau', 'Reed seed', 'Rietzaad', 'Semilla de junco', 'Seme di canna'), { plantId: 'roseau', harvest: 'roseau', zoneId: 'rives_lac' }),
  // #171 — cultures : blé et lampiole. `zoneId: null` = aucun lieu ne donne encore cette graine (à placer avec #188) ; elles ne
  // figurent dans aucune table de butin.
  R('graine_ble', 'seed', 'rare', '🌾', '#d9b14a', N('Graine de blé', 'Wheat seed', 'Tarwezaad', 'Semilla de trigo', 'Seme di grano'), { plantId: 'ble', harvest: 'ble', zoneId: null }),
  R('ble', 'plant', 'commun', '🌾', '#e0b83f', N('Blé', 'Wheat', 'Tarwe', 'Trigo', 'Grano')),
  R('graine_lampiole', 'seed', 'rare', '🌱', '#5a4fb0', N('Graine de lampiole', 'Lanternbell seed', 'Lampionbloemzaad', 'Semilla de farolilla', 'Seme di lanternella'), { plantId: 'lampiole', harvest: 'lampiole', zoneId: null }),
  R('lampiole', 'plant', 'rare', '🏮', '#7a63c9', N('Fleur de lampiole', 'Lanternbell flower', 'Lampionbloem', 'Flor de farolilla', 'Fiore di lanternella')),
];
const BY_ID = new Map(RESOURCES.map(r => [r.id, Object.freeze(r)]));
const isNatural = id => BY_ID.has(id);

/** Destination de RECETTE (Opalisse seulement), ajoutée aux zones #158 quand les butins naturels de recette sont ouverts. */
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

/** Entrées d'un lieu compatibles avec un régime : { finds: […], seeds: […] }. */
function compatible(cfg, zoneId, key) {
  const d = diet(key);
  const out = { finds: [], seeds: [] };
  if (!d) return out;
  for (const e of cfg.tables?.[zoneId] ?? []) {
    const r = BY_ID.get(e.item);
    if (!r || !d.eats.includes(r.food)) continue;
    const x = { item: r.id, min: e.min, max: e.max, rarity: e.rarity ?? r.rarity };
    if (r.food === 'seed') out.seeds.push(x);
    else if (cfg.rarityWeights[x.rarity] > 0) out.finds.push(x);
  }
  return out;
}

/** Aperçu exact des quantités d'UNE sortie (toutes trouvailles cumulées) pour la fiche. */
function preview(cfg, zoneId, key) {
  const c = compatible(cfg, zoneId, key);
  const only = c.finds.length === 1;
  return {
    finds: cfg.finds,
    items: c.finds.map(x => ({ item: x.item, rarity: x.rarity, min: only ? x.min * cfg.finds : x.min, max: x.max * cfg.finds })),
    seeds: cfg.seedChancePct > 0 ? c.seeds.map(x => ({ item: x.item, rarity: x.rarity, min: x.min, max: x.max })) : [],
    seedChancePct: c.seeds.length ? cfg.seedChancePct : 0,
  };
}

/** Tirage d'une sortie : `rand(n)` = entier uniforme 0…n-1. Une graine au plus, toujours en plus des trouvailles. */
function roll(cfg, zoneId, key, rand) {
  const c = compatible(cfg, zoneId, key);
  const out = {};
  const add = x => { const q = x.min + rand(x.max - x.min + 1); if (q > 0) out[x.item] = (out[x.item] ?? 0) + q; };
  const total = c.finds.reduce((a, x) => a + cfg.rarityWeights[x.rarity], 0);
  if (total > 0) for (let i = 0; i < cfg.finds; i++) {
    let n = rand(total);
    add(c.finds.find(x => (n -= cfg.rarityWeights[x.rarity]) < 0));
  }
  if (c.seeds.length && cfg.seedChancePct > 0 && rand(100) < cfg.seedChancePct) add(c.seeds[rand(c.seeds.length)]);
  return out;
}

/** Lecture tolérante : entrées inconnues ignorées, lieux absents = valeurs par défaut. */
function normalize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const tables = {};
  for (const [z, def] of Object.entries(DEFAULT_FORAGE.tables)) tables[z] = (Array.isArray(d.tables?.[z]) ? d.tables[z] : def).filter(e => isNatural(e?.item));
  return { ...DEFAULT_FORAGE, ...d, simulateDiet: diet(d.simulateDiet)?.key ?? null, rarityWeights: { ...DEFAULT_FORAGE.rarityWeights, ...(d.rarityWeights ?? {}) }, tables };
}

/** Contrôle d'une saisie du panel ; `fail(message, code)` doit lever l'erreur du module appelant. */
function check(input, before, fail) {
  const next = { ...before, rarityWeights: { ...before.rarityWeights }, tables: { ...before.tables } };
  const int = (v, min, max, label) => { const n = Number(v); if (v === null || v === '' || !Number.isSafeInteger(n) || n < min || n > max) fail(`${label} : entier entre ${min} et ${max}.`, 'bad_setting'); return n; };
  if (input.enabled !== undefined) next.enabled = input.enabled === true;
  if (input.finds !== undefined) next.finds = int(input.finds, 1, MAX_FINDS, 'Trouvailles par sortie');
  if (input.seedChancePct !== undefined) next.seedChancePct = int(input.seedChancePct, 0, 100, 'Chance de graine (%)');
  if (input.simulateDiet !== undefined) {
    if (input.simulateDiet && !DIET_KEYS.includes(input.simulateDiet)) fail(`Régime simulé : ${DIET_KEYS.join(', ')} (ou vide).`, 'bad_diet');
    next.simulateDiet = input.simulateDiet || null;
  }
  if (input.rarityWeights !== undefined) {
    for (const k of RARITIES) if (input.rarityWeights?.[k] !== undefined) next.rarityWeights[k] = int(input.rarityWeights[k], 0, 1000, `Poids ${k}`);
    if (!RARITIES.some(k => next.rarityWeights[k] > 0)) fail('Poids de rareté : au moins un poids > 0.', 'bad_setting');
  }
  if (input.tables !== undefined) {
    if (!input.tables || typeof input.tables !== 'object' || Array.isArray(input.tables)) fail('Butins naturels : objet { lieu: [entrées] }.', 'bad_forage');
    for (const [z, list] of Object.entries(input.tables)) {
      if (!Object.hasOwn(DEFAULT_FORAGE.tables, z)) fail(`Butins naturels : lieu inconnu (${z}).`, 'bad_forage');
      if (!Array.isArray(list) || list.length > RESOURCES.length) fail(`Butins naturels ${z} : liste de ${RESOURCES.length} entrées au plus.`, 'bad_forage');
      const seen = new Set();
      next.tables[z] = list.map(e => {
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
  return next;
}

module.exports = { CONTRACT_VERSION, DIETS, DIET_DETAILS, DIET_KEYS, SPECIES_DIETS, RESOURCES, TEST_ZONES, DEFAULT_FORAGE, isNatural, resource: id => BY_ID.get(id) ?? null,
  dietKey, diet, dietView, compatible, preview, roll, normalize, check };
