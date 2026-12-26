'use strict';
/**
 * forgeRecipes.js — barèmes VERSIONNÉS de la Forge et paliers du bâtiment (#180, demande du propriétaire du 25/12/2026).
 *
 * Données pures (aucune base, aucun effet) partagées par le moteur (server/village.js), le panel et le simulateur
 * (tools/balance/forge-180-sim.js). Rien ici ne change un barème réel : un jeu de recettes ne s'applique aux tables
 * `forge.<branche>` que par l'action explicite du propriétaire dans le panel (journalisée, version de barème +1 ;
 * les travaux déjà payés gardent leur version et se concluent normalement, aucun niveau acquis n'est retiré).
 *
 * Jeux de recettes :
 *   - `v1-136`        : barème actif depuis le 21/12 (#136) — 150 → 1 500 unités du matériau cible par niveau ;
 *   - `v2-direct-180` : PROPOSITION transitoire (#180) — matériau cible très minoritaire, ajusté à la rareté, croissance
 *                       modérée ; pièces / fragments / durées identiques à v1 (aucun rééquilibrage implicite) ;
 *   - `v3-affinite-183` : cible finale (#183, commentaire du 25/12) — le niveau n consomme n pierres d'affinité du
 *                       matériau (15 cumulées pour +5), plus aucun matériau brut cible. Applicable SEULEMENT quand le
 *                       Sanctuaire de lithomancie est public (`requires`) : pas de pierres exigées avant d'être fabricables.
 *
 * Paliers du bâtiment Forge : niveau N du bâtiment = branches des raretés 1…N ouvertes (commun → légendaire, hiérarchie
 * réelle du catalogue `blockCatalog.RARITIES`). Les branches historiques Pierre et Charbon restent ouvertes dès le
 * niveau 1 quelle que soit leur rareté (Charbon est « peu commun ») : aucun droit acquis retiré.
 */

const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
/** Palier de Forge (1…5) d'une rareté du catalogue ; inconnue → 5 (le plus prudent). */
const tierOf = rarity => { const i = RARITIES.indexOf(String(rarity ?? '')); return i < 0 ? 5 : i + 1; };
/** Catégories du catalogue qui donnent une branche : roches, minerais, gemmes (pas la terre de surface ni les coffres). */
const TRACK_CATEGORIES = ['pierre', 'minerai', 'gemme'];
/** Branches historiques (#136, GO du 19/12) : toujours ouvertes dès le niveau 1 du bâtiment. */
const LEGACY_TRACKS = ['pierre', 'charbon'];

const H = 3600, D = 86400;
const COINS = [100_000, 300_000, 800_000, 2_000_000, 5_000_000];
const FRAGS = [1, 2, 3, 4, 5];
const DURS = [4 * H, 12 * H, D, 2 * D, 4 * D];

// ── v1 (#136, actif) ──────────────────────────────────────────────────────────────
const _v1Side = m => (m === 'pierre' ? 'charbon' : 'pierre');
function v1Table(material) {
  const main = [150, 300, 600, 1000, 1500], side = [30, 60, 120, 200, 300], fer = [10, 25, 50, 100, 150], or = [0, 0, 10, 30, 60], obs = [0, 0, 0, 0, 20];
  return COINS.map((coins, i) => {
    const mats = {};
    const add = (k, q) => { if (q > 0) mats[k] = (mats[k] || 0) + q; };
    add(material, main[i]); add(_v1Side(material), side[i]); add('minerai_fer', fer[i]); add('minerai_or', or[i]); add('obsidienne', obs[i]);
    return { level: i + 1, durationSec: DURS[i], effects: { damage: i + 1 }, recipe: { coins, gems: 0, fragments: FRAGS[i], materials: mats } };
  });
}

// ── v2 (#180, proposition directe réduite) ───────────────────────────────────────
/** Matériau cible par niveau selon le palier de rareté (jamais le même chiffre pour les légendaires). */
const V2_TARGET = {
  1: [10, 15, 25, 40, 60],   // commun : 150 cumulées pour +5 (= l'ancien niveau 1 seul)
  2: [8, 12, 20, 30, 45],    // peu commun
  3: [5, 8, 12, 18, 25],     // rare
  4: [3, 5, 8, 12, 16],      // épique
  5: [2, 3, 4, 6, 8],        // légendaire
};
/** Combustible (charbon), métal (minerai de fer) et métal précieux (or, niveaux 3+) : croissance modérée. */
const V2_FUEL = [10, 15, 25, 35, 50];
const V2_METAL = [5, 8, 12, 18, 25];
const V2_PRECIOUS = [0, 0, 2, 4, 6];
/** Rôles « métier » de la recette : si la cible est déjà ce matériau, UNE seule ligne (le maximum des deux rôles). */
const ROLE_MATERIAL = { fuel: 'charbon', metal: 'minerai_fer', precious: 'minerai_or' };

function v2Table(material, rarity) {
  const target = V2_TARGET[tierOf(rarity)];
  return COINS.map((coins, i) => {
    const mats = {};
    const put = (k, q) => { if (q > 0) mats[k] = Math.max(mats[k] || 0, q); };   // fusion explicite : jamais additionné
    put(material, target[i]);
    put(ROLE_MATERIAL.fuel, V2_FUEL[i]);
    put(ROLE_MATERIAL.metal, V2_METAL[i]);
    put(ROLE_MATERIAL.precious, V2_PRECIOUS[i]);
    return { level: i + 1, durationSec: DURS[i], effects: { damage: i + 1 }, recipe: { coins, gems: 0, fragments: FRAGS[i], materials: mats } };
  });
}
/** Lignes fusionnées d'une branche v2 (rapport / panel : « charbon = cible + combustible »). */
function v2Merged(material) {
  return Object.entries(ROLE_MATERIAL).filter(([, m]) => m === material).map(([role]) => role);
}

// ── v3 (#183, cible finale) ──────────────────────────────────────────────────────
/**
 * Catalyseur PROPRE à chaque pierre d'affinité (#183, proposition) : jamais plus rare que la cible, jamais une gemme, minable
 * au plus tard à la profondeur de la cible (Pierre : charbon dès 8 m). Quantité cible et durée : V3_STONE, par rareté.
 */
const STONE_CATALYST = {
  pierre: { charbon: 2 }, gres: { pierre: 3 },
  charbon: { pierre: 3 }, minerai_fer: { charbon: 2 }, granite: { minerai_fer: 1 }, quartz: { gres: 3 }, obsidienne: { charbon: 3 },
  minerai_or: { charbon: 3 }, minerai_argent: { quartz: 1 }, minerai_platine: { obsidienne: 2 },
  rubis: { charbon: 4 }, saphir: { minerai_argent: 1 }, amethyste: { quartz: 3 },
  emeraude: { granite: 4 }, diamant: { charbon: 6 }, fer_meteorique: { minerai_fer: 3 }, cristal_ancien: { quartz: 3 },
};
/** Par rareté : matériau cible par pierre, durée, et catalyseur de repli pour un matériau publié plus tard. */
const V3_STONE = {
  1: { target: 5, catalyst: { charbon: 2 }, durationSec: 30 * 60 },
  2: { target: 4, catalyst: { charbon: 2 }, durationSec: 45 * 60 },
  3: { target: 3, catalyst: { charbon: 3 }, durationSec: H },
  4: { target: 2, catalyst: { quartz: 1, charbon: 2 }, durationSec: 1.5 * H },
  5: { target: 1, catalyst: { quartz: 2 }, durationSec: 2 * H },
};
const V3_FUEL = [8, 12, 20, 28, 40];
const V3_METAL = [4, 6, 10, 14, 20];
const V3_FRAGS = [1, 1, 2, 3, 4];
const V3_DURS = [4 * H, 10 * H, 20 * H, 40 * H, 80 * H];
/** Identifiant de la pierre d'affinité d'un matériau (#183) ; jamais minable ni achetable. */
const affinityId = material => `affinite_${material}`;

function v3Stone(material, rarity) {
  const s = V3_STONE[tierOf(rarity)];
  const mats = { [material]: s.target };
  for (const [k, q] of Object.entries(STONE_CATALYST[material] ?? s.catalyst)) {
    // cible déjà catalyseur : une seule ligne, la cible compte (pas de double coût)
    if (k === material) continue;
    mats[k] = q;
  }
  return { output: affinityId(material), materials: mats, durationSec: s.durationSec };
}
function v3Table(material) {
  return COINS.map((coins, i) => {
    const mats = { [affinityId(material)]: i + 1 };
    const put = (k, q) => { if (q > 0 && k !== material) mats[k] = Math.max(mats[k] || 0, q); };
    put(ROLE_MATERIAL.fuel, V3_FUEL[i]);
    put(ROLE_MATERIAL.metal, V3_METAL[i]);
    return { level: i + 1, durationSec: V3_DURS[i], effects: { damage: i + 1 }, recipe: { coins, gems: 0, fragments: V3_FRAGS[i], materials: mats } };
  });
}

// ── Paliers du bâtiment Forge (#180, proposition) ────────────────────────────────
/** Niveau 1 = construction (recette du catalogue) ; niveau N → branches de rareté ≤ N. Matériaux déjà minables. */
const BUILDING_TIERS = [
  { level: 1, durationSec: 0, effects: { tier: 1 }, recipe: { coins: 0, gems: 0, fragments: 0, materials: {} } },
  { level: 2, durationSec: 6 * H, effects: { tier: 2 }, recipe: { coins: 250_000, gems: 0, fragments: 1, materials: { granite: 40, minerai_fer: 20, charbon: 20 } } },
  { level: 3, durationSec: 12 * H, effects: { tier: 3 }, recipe: { coins: 750_000, gems: 0, fragments: 2, materials: { granite: 60, minerai_fer: 30, minerai_or: 10 } } },
  { level: 4, durationSec: D, effects: { tier: 4 }, recipe: { coins: 2_000_000, gems: 0, fragments: 3, materials: { minerai_fer: 40, minerai_or: 20, quartz: 10 } } },
  { level: 5, durationSec: 2 * D, effects: { tier: 5 }, recipe: { coins: 5_000_000, gems: 0, fragments: 4, materials: { minerai_or: 30, minerai_argent: 15, obsidienne: 20 } } },
];

/** Jeux applicables depuis le panel (`requires` : drapeau qui doit être PUBLIC, contrôlé par server/village.js). */
const SETS = {
  'v1-136': { label: 'v1 (#136, actif depuis le 21/12)', applicable: true, table: (m) => v1Table(m) },
  'v2-direct-180': { label: 'v2 directe réduite (#180, proposition)', applicable: true, table: (m, r) => v2Table(m, r) },
  'v3-affinite-183': { label: 'v3 pierres d\'affinité (#183, cible finale — Sanctuaire public requis)', applicable: true, requires: 'lithomancy', table: (m) => v3Table(m) },
};

/** Branches dérivées du catalogue PUBLIÉ : actives, roches/minerais/gemmes, hors festifs ; historiques d'abord. */
function tracksFromCatalog(types = []) {
  const out = [];
  const seen = new Set();
  const byId = new Map((types || []).map(t => [t && t.id, t]));
  for (const id of LEGACY_TRACKS) {
    const t = byId.get(id);
    // palier affiché = rareté réelle (Charbon « peu commun » = 2) ; ouverte dès le niveau 1 car historique (`legacy`)
    out.push({ id, material: id, rarity: t ? t.rarity : 'commun', tier: tierOf(t ? t.rarity : 'commun'), legacy: true, minDepth: t ? (t.minDepth ?? 0) : 0 });
    seen.add(id);
  }
  const rest = [];
  for (const t of types || []) {
    if (!t || seen.has(t.id) || t.active === false || t.festive || String(t.id).startsWith('festif_')) continue;
    if (!TRACK_CATEGORIES.includes(t.category)) continue;
    if (!/^[a-z][a-z0-9_]{1,31}$/.test(String(t.id))) continue;
    seen.add(t.id);
    rest.push({ id: t.id, material: t.id, rarity: t.rarity, tier: tierOf(t.rarity), legacy: false, minDepth: t.minDepth ?? 0 });
  }
  rest.sort((a, b) => a.tier - b.tier || a.minDepth - b.minDepth || a.id.localeCompare(b.id));
  return [...out, ...rest];
}

module.exports = {
  RARITIES, TRACK_CATEGORIES, LEGACY_TRACKS, ROLE_MATERIAL, V2_TARGET, V3_STONE, STONE_CATALYST, BUILDING_TIERS, SETS,
  tierOf, tracksFromCatalog, v1Table, v2Table, v2Merged, v3Table, v3Stone, affinityId,
};
