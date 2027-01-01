/**
 * villageAssets.js — Catalogue des visuels du village (#149), PARTAGÉ par le navigateur et les outils (require).
 *
 * Purement visuel : aucune règle de jeu, aucune donnée joueur. La géométrie et les emprises restent celles de
 * villageGrid.js / du catalogue serveur ; une image absente ou en erreur retombe sur le dessin vectoriel existant.
 *
 * - TERRAIN : variantes de sol répétables (bords communs, voir tools/village/process-assets.js). Une tuile de
 *   texture couvre CHUNK × CHUNK cases ; sa variante dépend uniquement des coordonnées du morceau (terrainAt) :
 *   identique pour tous les joueurs et à chaque affichage (pas de tirage aléatoire, pas de « reroll »).
 * - BUILDINGS : visuel par type de bâtiment (`kind` du catalogue serveur, ou `type` précis) et par niveau ; le
 *   niveau le plus proche inférieur ou égal est utilisé (une maison niveau 3 sans image propre garde celle du 1).
 * - NATURE (#173) : arbres et buissons des parcelles indisponibles ; places fixes (woodAt), purement décoratifs.
 *
 * Ajouter un bâtiment ou un niveau = déposer ses WebP dans public/assets/village/v1/ et ajouter une ligne ici
 * (puis augmenter ASSET_VERSION, les fichiers statiques étant mis en cache un an).
 */
const VillageAssets = (() => {
  'use strict';

  const ASSET_VERSION = '295-altar-wood-1';
  const BASE = 'assets/village/v1/';
  const CHUNK = 2;                       // cases couvertes par une tuile de texture (2 × 2)
  const TERRAIN_SIZES = [512, 128];      // zoom fort / vue d'ensemble
  const BUILDING_SIZES = [768, 256];
  const NATURE_SIZES = [256, 96];        // arbres, buissons (petits à l'écran)

  /** Ordre = ordre des seuils de tirage ; `weight` relatif. La première variante est le fond commun. */
  const TERRAIN = [
    { id: 'grass', weight: 56 },
    { id: 'flowers', weight: 20 },
    { id: 'pebbles', weight: 14 },
    { id: 'dirt', weight: 10 },
  ];
  const _TOTAL = TERRAIN.reduce((s, t) => s + t.weight, 0);

  /** Visuels de bâtiments : clé = kind (ou type) → { niveau: { file, fit } }. fit 'bottom' = posé en bas de l'emprise. */
  const BUILDINGS = {
    house: { 1: { file: 'house-1', fit: 'bottom' } },
    forge: { 1: { file: 'forge-1', fit: 'bottom' } },   // #136 : emprise 3×3
    incubator: { 1: { file: 'incubator-1', fit: 'bottom' } },   // #157 : emprise 3×3
    incubateur_evenement: { 1: { file: 'incubator-event-1', fit: 'bottom' } },   // #168 : type précis (prioritaire sur le kind), emprise 2×2
    alchemy: { 1: { file: 'alchemy-1', fit: 'bottom' } },   // #169 : emprise 2×2
    well: { 1: { file: 'well-1', fit: 'bottom' } },   // #172 : emprise 2×2
    sanctuary: { 1: { file: 'sanctuary-1', fit: 'bottom' } },   // #183 : emprise 2×2
    foundry: { 1: { file: 'foundry-1', fit: 'bottom' } },   // #203 : emprise 2×2
    crafting: { 1: { file: 'crafting-1', fit: 'bottom' } },   // #182 : emprise 2×2
    leather: { 1: { file: 'leather-1', fit: 'bottom' } },   // #213 : emprise 2×2
    training: { 1: { file: 'training-1', fit: 'bottom' } },   // #214 : emprise 2×2
    cistern: { 1: { file: 'cistern-1', fit: 'bottom' } },   // #238 : emprise 2×2
    compost: { 1: { file: 'compost-1', fit: 'wide' } },   // #239 : emprise 2×1, largeur de l'image = largeur de l'emprise
    arcane: { 1: { file: 'arcane-1', fit: 'bottom' } },   // #263 : emprise 2×2
    sawmill: { 1: { file: 'sawmill-1', fit: 'bottom' } },   // #281 : emprise 2×1
    mechanics: { 1: { file: 'mechanics-1', fit: 'bottom' } },   // #287 : emprise 2×1
    autel_bois: { 1: { file: 'altar-wood-1', fit: 'bottom' } },   // #295 : emprise 1×1 (type précis : un visuel par métier)
    pharmacy: { 1: { file: 'pharmacy-1', fit: 'bottom' } },   // #279 : emprise 2×2
    ferme: { 1: { file: 'farm-1', fit: 'bottom' } },   // #227 : emprise 2×2 (type précis : l'ancien `champ` partage le kind)
  };
  /** Écran du puits (#172) : fond du conduit et seau suspendu (vide / plein, même cadre). */
  const WELL_FILES = ['well-shaft', 'well-bucket-empty', 'well-bucket-full'];

  /** Fonte de la Forge (#181) : fourneau éteint / allumé (même cadre) et lingot de fer. */
  const SMELT_FILES = ['furnace-off', 'furnace-on', 'ingot-iron'];

  /** Clés des coffres de la mine (#182) : une par rareté. */
  const KEY_FILES = ['key-commun', 'key-rare', 'key-epique'];

  /** Sanctuaire de lithomancie (#183) : maître des pierres au repos / en incantation (même cadre), une pierre d'affinité par matériau. */
  const RITUAL_FILES = ['ritual-off', 'ritual-on'];
  const AFFINITY = ['pierre', 'gres', 'charbon', 'minerai_fer', 'granite', 'quartz', 'obsidienne', 'minerai_or', 'minerai_argent', 'minerai_platine',
    'rubis', 'saphir', 'amethyste', 'emeraude', 'diamant', 'fer_meteorique', 'cristal_ancien'];
  const AFFINITY_FILES = AFFINITY.map(m => `affinity-${m}`);

  /** Cultures (#171) : même carré de terre à tous les stades (cadre identique), `sown` commun à toutes les plantes. */
  const CROPS = ['ble', 'roncier', 'lampiole', 'saxifrage', 'champignon', 'pommier', 'racine_doree', 'airelle', 'roseau',   // #188 : six dernières, graines des lieux découverts en aventure
    'cendrelle', 'radis_ambre', 'perle_marais', 'prismefleur', 'givretille', 'sauge_lune'];   // #240
  const CROP_FILES = ['crop-sown', ...CROPS.flatMap(p => [`crop-${p}-grow`, `crop-${p}-ripe`])];
  const FIELD_FILE = 'crop-empty';   // #235 : champ vide, tiré de crop-sown (tools/village/derive-empty-field.js)
  function cropFile(plant, stage) { return stage === 'sown' ? 'crop-sown' : CROPS.includes(plant) ? `crop-${plant}-${stage}` : null; }

  /** Verger (#241) : terrain préparé, puis chaque espèce jeune, adulte et chargée de fruits ; même cadre pour toutes les images. */
  const ORCHARD = ['nebelis', 'eclatier'];
  const ORCHARD_TALL = ['eclatier'];   // feuillage plus large que la parcelle
  const ORCHARD_FILES = ['orchard-ready', ...ORCHARD.flatMap(p => ['grow', 'adult', 'ripe'].map(s => `orchard-${p}-${s}`))];
  function orchardFile(plant, stage) { return !plant ? 'orchard-ready' : ORCHARD.includes(plant) ? `orchard-${plant}-${stage}` : null; }

  /** Éléments naturels (#173) : `w` = largeur affichée en cases, `weight` = fréquence dans un bois. */
  const NATURE = {
    tree: { file: 'nature-tree', w: 1.55, weight: 5 },
    pine: { file: 'nature-pine', w: 1.55, weight: 4 },
    bush: { file: 'nature-bush', w: 1.05, weight: 2 },
  };
  const _WOOD = Object.entries(NATURE).flatMap(([k, n]) => Array(n.weight).fill(k));

  /** Hachage entier stable de deux coordonnées (indépendant du navigateur). */
  function hash2(x, y) {
    let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ 0x5bd1e995) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  /** Variante de sol du morceau (cx, cy) — coordonnées en morceaux de CHUNK cases. */
  function terrainAt(cx, cy) {
    let r = hash2(cx, cy) % _TOTAL;
    for (const t of TERRAIN) { if (r < t.weight) return t.id; r -= t.weight; }
    return TERRAIN[0].id;
  }

  /**
   * Bois d'une parcelle indisponible (#173) : arbres `{ kind, x, y, w }` en cases, relatifs à la parcelle, (x, y) = pied de l'arbre,
   * triés du fond vers l'avant. Ne dépend que des coordonnées : même bois pour tous et à chaque affichage.
   * Les arbres restent dans leur parcelle : une parcelle voisine (libre, achetable) n'est jamais masquée.
   */
  function woodAt(px, py, size) {
    const n = Math.max(1, Math.round(size * 0.75)), step = size / n, out = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const h = hash2(px * 31 + i + 7, py * 37 + j + 11), kind = _WOOD[h % _WOOD.length];
      const w = NATURE[kind].w * (0.88 + ((h >>> 8) % 100) / 100 * 0.24);
      const jx = (((h >>> 14) % 100) / 100 - 0.5) * step * 0.55, jy = (((h >>> 21) % 100) / 100 - 0.5) * step * 0.45;
      out.push({ kind, w, x: Math.max(w / 2, Math.min(size - w / 2, (i + 0.5) * step + jx)), y: Math.max(w, Math.min(size, (j + 0.92) * step + jy)) });
    }
    return out.sort((a, b) => a.y - b.y);
  }

  function terrainUrl(id, size) { return `${BASE}terrain-${id}-${size}.webp?v=${ASSET_VERSION}`; }

  /** Visuel d'un bâtiment, ou null (→ dessin vectoriel). `b` = { type, kind, level }. */
  function buildingAsset(b) {
    const set = (b && (BUILDINGS[b.type] || BUILDINGS[b.kind])) || null;
    if (!set) return null;
    const lvl = Math.max(1, Number(b.level) || 1);
    const levels = Object.keys(set).map(Number).filter(l => l <= lvl).sort((a, c) => c - a);
    if (!levels.length) return null;
    return { ...set[levels[0]], level: levels[0] };
  }
  function buildingUrl(file, size) { return `${BASE}${file}-${size}.webp?v=${ASSET_VERSION}`; }

  // ── Chargement paresseux côté navigateur (sans effet sous Node) ─────────────────────────────────
  const _imgs = new Map();
  let _onReady = null;
  /** Image prête ou null (lance le chargement au premier appel ; `onReady` redessine quand elle arrive). */
  function image(url) {
    if (typeof Image === 'undefined') return null;
    let e = _imgs.get(url);
    if (!e) {
      e = { img: new Image(), ok: false, failed: false };
      e.img.decoding = 'async';
      e.img.onload = () => { e.ok = true; if (_onReady) _onReady(); };
      e.img.onerror = () => { e.failed = true; };
      e.img.src = url;
      _imgs.set(url, e);
    }
    return e.ok ? e.img : null;
  }
  function onReady(fn) { _onReady = fn; }
  /** Taille de texture adaptée à la taille affichée (pixels physiques). */
  function pickSize(sizes, devicePx) { for (let i = sizes.length - 1; i >= 0; i--) if (sizes[i] >= devicePx) return sizes[i]; return sizes[0]; }

  return { ASSET_VERSION, BASE, CHUNK, TERRAIN, TERRAIN_SIZES, BUILDING_SIZES, BUILDINGS, NATURE, NATURE_SIZES, woodAt, WELL_FILES, SMELT_FILES, KEY_FILES, RITUAL_FILES, AFFINITY, AFFINITY_FILES, CROPS, CROP_FILES, FIELD_FILE, cropFile, ORCHARD, ORCHARD_TALL, ORCHARD_FILES, orchardFile,
    hash2, terrainAt, terrainUrl, buildingAsset, buildingUrl, image, onReady, pickSize };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VillageAssets;
