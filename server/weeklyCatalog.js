/**
 * server/weeklyCatalog.js — Section « Semaine » du catalogue de missions (#217, GO du propriétaire du 28/12/2026).
 *
 * Fonctions pures : barème, validation, tirage et aperçu. La section `weekly` est versionnée AVEC le catalogue #68
 * (server/missionCatalog.js) : même brouillon, même publication, même retour arrière, même journal. Une version publiée avant
 * #217 n'a pas de section : missions de la semaine désactivées. Attribution et paiement : server/weeklyMissions.js.
 *
 * Une semaine = une saison officielle (bascule du lundi 00:00 UTC). La profondeur repart donc à 1 m au moment du tirage : la
 * TRANCHE se choisit sur la profondeur de référence du joueur (`level`, meilleure profondeur récente), alors que le caractère
 * atteignable se calcule à partir de sa profondeur réelle.
 */
'use strict';

const mc = () => require('./missionCatalog');
const N = (fr, en, nl, es) => ({ fr, en, nl, es });

/** Séances de 30 min supposées dans la semaine : 3 × 60 blocs (référence quotidienne de #68). */
const DEFAULT_REF_BLOCKS = 180;
/** Un jour compte dès ce nombre de blocs manuels validés. */
const ACTIVE_DAY_BLOCKS = 10;
/** Objectif aléatoire : atteint dans au moins 97 % des cas pendant les séances de référence (même seuil que #68). */
const CONFIDENCE = 0.97;
const REPEAT_FACTOR = 0.3;

const TYPES = {
  active_days:  { label: 'Jouer plusieurs jours', unit: 'jours', cap: 7, source: `Jours UTC avec au moins ${ACTIVE_DAY_BLOCKS} blocs manuels validés (#73).` },
  break_manual: { label: 'Casser des blocs à la main', unit: 'blocs', cap: 2000, source: 'Blocs manuels validés par le serveur (#73) ; jamais l\'Auto-Dig.' },
  open_chests:  { label: 'Ouvrir des coffres minés', unit: 'coffres', cap: 50, source: 'Coffres détruits dans la mine, sauvegarde acceptée par le serveur. Les coffres achetés ne comptent pas.' },
  mine_ores:    { label: 'Miner des minerais', unit: 'minerais', cap: 500, source: 'Blocs « minerai » validés par le serveur (#38), Auto-Dig compris.' },
  expeditions:  { label: 'Terminer des expéditions', unit: 'expéditions', cap: 50, needs: 'expeditions', source: 'Expéditions réelles récupérées. Prérequis : un Digling capable de partir.' },
  harvests:     { label: 'Récolter des cultures', unit: 'récoltes', cap: 50, needs: 'seeds', source: 'Récoltes réelles. Prérequis : assez de graines ou de cultures en cours (objectif plafonné).' },
  crafts:       { label: 'Terminer des fabrications', unit: 'fabrications', cap: 50, needs: 'crafts', source: 'Fonte, clés, maroquinerie et alchimie récupérées. Prérequis : une Forge et la fonte ouverte.' },
};
const REWARD_KINDS = {
  material:  { label: 'Ressource', item: true, max: 100 },
  bomb:      { label: 'Bombe', item: true, max: 3 },
  rune:      { label: 'Rune', item: true, max: 2 },
  coins:     { label: 'Pièces', item: false, max: 1_000_000 },
  gems:      { label: 'Gemmes', item: false, max: 2 },
  fragments: { label: 'Fragment de relique', item: false, max: 1 },
};
/** Plafonds par joueur et par semaine, toutes missions et récompense finale comprises. */
const WEEK_CAPS = { gems: 3, fragments: 1 };
const LIMITS = { count: [1, 6], refBlocks: [30, 2000], missions: 20, bands: 6, items: 3 };

const origin = () => ({ enabled: false, count: 5, refBlocks: DEFAULT_REF_BLOCKS, missions: [], completion: [] });

const mat = (item, qty) => ({ kind: 'material', item, qty });
const m = (id, icon, names, descs, bands, extra = {}) => ({ id, type: id, active: true, always: false, weight: 10, icon, image: null, names, descs,
  bands: bands.map(([fromDepth, target, ...reward]) => ({ fromDepth, target, reward })), ...extra });
/** Barème de lancement (tools/balance/weekly-missions-217-sim.js). Aucune pièce : bois, pierre, charbon, fer, bombe, rune, 1 gemme, 1 fragment. */
const PROPOSAL = {
  enabled: true, count: 5, refBlocks: DEFAULT_REF_BLOCKS,
  completion: [{ kind: 'fragments', qty: 1 }],
  missions: [
    m('active_days', '📅', N('Fidèle au poste', 'Regular miner', 'Trouwe mijnwerker', 'Minero fiel'),
      N('Miner {t} jours différents', 'Mine on {t} different days', 'Op {t} verschillende dagen mijnen', 'Minar {t} días distintos'),
      [[1, 3, mat('bois', 3)], [100, 3, mat('bois', 4)], [250, 3, mat('bois', 5)]], { always: true }),
    m('break_manual', '✋', N('À la main', 'By hand', 'Met de hand', 'A mano'),
      N('Casser {t} blocs à la main', 'Break {t} blocks by hand', '{t} blokken met de hand breken', 'Romper {t} bloques a mano'),
      [[1, 60, mat('pierre', 15)], [100, 90, mat('pierre', 25)], [250, 100, mat('pierre', 40)]], { always: true }),
    m('open_chests', '📦', N('Chercheur de trésors', 'Treasure hunter', 'Schatzoeker', 'Buscador de tesoros'),
      N('Trouver {t} coffre{s} en minant', 'Find {t} chest{s} while mining', '{t} kisten vinden tijdens het mijnen', 'Encontrar {t} cofre{s} minando'),
      [[1, 4, { kind: 'bomb', item: 'petard_terre', qty: 1 }], [100, 6, { kind: 'bomb', item: 'petard_terre', qty: 2 }], [250, 8, { kind: 'bomb', item: 'bombe_roche', qty: 1 }]]),
    m('mine_ores', '🪙', N('Prospecteur', 'Prospector', 'Goudzoeker', 'Prospector'),
      N('Miner {t} minerais', 'Mine {t} ores', '{t} ertsen mijnen', 'Extraer {t} minerales'),
      [[1, 15, mat('charbon', 6)], [100, 25, mat('charbon', 10)], [250, 30, mat('charbon', 12)]]),
    m('expeditions', '🧭', N('Sur les chemins', 'On the trail', 'Op pad', 'En camino'),
      N('Terminer {t} récolte{s} de ressources', 'Complete {t} gathering trip{s}', '{t} verzameltochten voltooien', 'Completar {t} recolecciones de recursos'),
      [[1, 4, { kind: 'gems', qty: 1 }], [250, 6, { kind: 'gems', qty: 1 }]], { image: '/assets/creatures/zones/v1/lisiere-320.webp' }),
    m('harvests', '🌾', N('Main verte', 'Green thumb', 'Groene vingers', 'Buena mano'),
      N('Récolter {t} culture{s}', 'Harvest {t} crop{s}', '{t} gewassen oogsten', 'Cosechar {t} cultivos'),
      [[1, 2, mat('minerai_fer', 4)], [250, 3, mat('minerai_fer', 8)]], { image: '/assets/village/v1/crop-ble-ripe-256.webp' }),
    m('crafts', '🔨', N('Artisan de la semaine', 'Weekly crafter', 'Ambachtsman van de week', 'Artesano de la semana'),
      N('Terminer {t} fabrication{s} au village', 'Finish {t} craft{s} in the village', '{t} werkstukken in het dorp afmaken', 'Terminar {t} fabricaciones en la aldea'),
      [[1, 2, { kind: 'rune', item: 'charbon', qty: 1 }]], { image: '/assets/village/v1/crafting-1-256.webp' }),
  ],
};

// ── Validation ────────────────────────────────────────────────────────────────

const _int = (v, [lo, hi], label) => {
  const n = Number(v);
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isInteger(n) || n < lo || n > hi) throw new (mc().CatalogError)(400, `Semaine, ${label} : entier de ${lo} à ${hi}.`);
  return n;
};
const _txt = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Récompense attribuable : aucun œuf, aucune ressource inconnue, spéciale ou d'événement. */
function normalizeReward(list, label) {
  const { CatalogError } = mc();
  if (!Array.isArray(list) || list.length > LIMITS.items) throw new CatalogError(400, `Semaine, ${label} : ${LIMITS.items} récompenses au plus.`);
  const out = list.map(r => {
    const k = REWARD_KINDS[r?.kind];
    if (!k) throw new CatalogError(400, `Semaine, ${label} : récompense inconnue (${Object.keys(REWARD_KINDS).join(', ')}).`);
    const qty = _int(r.qty, [1, k.max], `${label}, ${k.label}`);
    if (!k.item) return { kind: r.kind, qty };
    const item = String(r.item ?? '');
    if (!allowedItems()[r.kind].includes(item)) throw new CatalogError(400, `Semaine, ${label} : ${k.label} « ${item.slice(0, 40)} » non autorisée.`);
    return { kind: r.kind, item, qty };
  });
  if (new Set(out.map(r => `${r.kind}:${r.item ?? ''}`)).size !== out.length) throw new CatalogError(400, `Semaine, ${label} : récompense en double.`);
  return out;
}

/** Objets courants seulement : le bois et les blocs communs à rares ; deux premières bombes ; runes de ces mêmes blocs communs ou peu communs. */
function allowedItems() {
  let types = [];
  try { types = require('./blockCatalog').getPublished().types; } catch (_) { types = require('./blockCatalog').originTypes(); }
  const usual = types.filter(t => ['terre', 'pierre', 'minerai'].includes(t.category) && t.active !== false);
  return { material: ['bois', ...usual.filter(t => ['commun', 'peu-commun', 'rare'].includes(t.rarity)).map(t => t.id)],
    bomb: ['petard_terre', 'bombe_roche'], rune: usual.filter(t => ['commun', 'peu-commun'].includes(t.rarity)).map(t => t.id) };
}

function normalize(input) {
  const { CatalogError, LANGS } = mc();
  if (input == null) return origin();
  if (typeof input !== 'object' || Array.isArray(input)) throw new CatalogError(400, 'Semaine : réglages invalides.');
  const raw = Array.isArray(input.missions) ? input.missions : [];
  if (raw.length > LIMITS.missions) throw new CatalogError(400, `Semaine : ${LIMITS.missions} modèles au plus.`);
  const seen = new Set();
  const missions = raw.map(x => {
    const id = String(x?.id ?? '').trim(), where = `« ${id.slice(0, 40)} »`, def = TYPES[x?.type];
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(id) || seen.has(id)) throw new CatalogError(400, `Semaine : identifiant ${where} invalide ou en double.`);
    seen.add(id);
    if (!def) throw new CatalogError(400, `Semaine, ${where} : type inconnu.`);
    if (!Array.isArray(x.bands) || !x.bands.length || x.bands.length > LIMITS.bands) throw new CatalogError(400, `Semaine, ${where} : 1 à ${LIMITS.bands} tranches.`);
    const bands = x.bands.map(b => {
      const reward = normalizeReward(b?.reward, where);
      if (!reward.length) throw new CatalogError(400, `Semaine, ${where} : récompense obligatoire pour chaque tranche.`);
      return { fromDepth: _int(b.fromDepth, [1, 100_000], `${where} profondeur`), target: _int(b.target, [1, def.cap], `${where} objectif`), reward };
    }).sort((a, b) => a.fromDepth - b.fromDepth);
    if (bands.some((b, i) => i && b.fromDepth === bands[i - 1].fromDepth)) throw new CatalogError(400, `Semaine, ${where} : deux tranches à la même profondeur.`);
    const names = {}, descs = {};
    for (const l of LANGS) { names[l] = _txt(x.names?.[l], 40); descs[l] = _txt(x.descs?.[l], 120); }
    if (!names.fr || !descs.fr.includes('{t}')) throw new CatalogError(400, `Semaine, ${where} : nom français et texte français avec {t} obligatoires.`);
    const image = x.image ? String(x.image) : null;
    if (image && !/^\/(media\/icons\/[a-f0-9]{16}|assets\/[a-z0-9_-]+(\/[a-z0-9_-]+)*)\.webp$/.test(image)) throw new CatalogError(400, `Semaine, ${where} : image de l'atelier d'icônes ou du jeu uniquement.`);
    return { id, type: x.type, active: x.active !== false, always: x.always === true, weight: _int(x.weight ?? 10, [1, 100], `${where} poids`), icon: _txt(x.icon, 8) || '🎯', image, names, descs, bands };
  });
  const out = { enabled: input.enabled === true, count: _int(input.count ?? 5, LIMITS.count, 'nombre de missions'), refBlocks: _int(input.refBlocks ?? DEFAULT_REF_BLOCKS, LIMITS.refBlocks, 'blocs de référence'),
    missions, completion: normalizeReward(input.completion ?? [], 'récompense finale') };
  if (out.enabled && !missions.some(x => x.active)) throw new CatalogError(400, 'Semaine activée sans aucune mission active.');
  if (out.missions.filter(x => x.active && x.always).length > out.count) throw new CatalogError(400, 'Semaine : plus de missions « toujours présentes » que de missions par semaine.');
  // Plafonds : pire tirage possible (les `count` missions les plus généreuses) + récompense finale
  for (const [kind, cap] of Object.entries(WEEK_CAPS)) {
    const of = list => list.filter(r => r.kind === kind).reduce((s, r) => s + r.qty, 0);
    const worst = missions.filter(x => x.active).map(x => Math.max(...x.bands.map(b => of(b.reward)))).sort((a, b) => b - a).slice(0, out.count).reduce((s, v) => s + v, 0) + of(out.completion);
    if (worst > cap) throw new CatalogError(400, `Semaine : jusqu'à ${worst} ${REWARD_KINDS[kind].label.toLowerCase()} par joueur, plafond ${cap}.`);
  }
  return out;
}

// ── Tirage ────────────────────────────────────────────────────────────────────

/** Plus grand objectif atteignable pour ce profil pendant les séances de référence ; null = mission indisponible. */
function reachable(type, profile, refBlocks, daysLeft = 7) {
  const f = profile.facilities ?? {};
  if (type === 'active_days') return daysLeft;
  if (type === 'break_manual') return Math.floor(refBlocks * ((profile.upgrades?.autodig ?? 0) > 0 ? mc().MANUAL_SHARE_WITH_AUTODIG : 1));
  if (type === 'open_chests' || type === 'mine_ores') {
    const exp = mc().expectedPerDay(profile, refBlocks), lambda = type === 'open_chests' ? exp.chests : exp.ores;
    let k = 0;
    while (k < TYPES[type].cap && mc().poissonAtLeast(lambda, k + 1) >= CONFIDENCE) k++;
    return k || null;
  }
  if (type === 'harvests') return f.seeds > 0 ? f.seeds : null;
  return f[TYPES[type].needs] ? TYPES[type].cap : null;
}

/**
 * Missions d'une semaine. Reproductible : même semaine + même joueur + même profil + même historique → mêmes missions.
 * @param {object} o { week, playerKey, profile: { depth, level, upgrades, facilities }, previous: [ids], ratio: 0–1, daysLeft, usable: reward → bool }
 */
function plan(weekly, { week, playerKey = '', profile, previous = [], ratio = 1, daysLeft = 7, usable = () => true }) {
  const level = profile.level ?? profile.depth, excluded = [], pool = [];
  for (const t of weekly.missions) {
    if (!t.active) continue;
    const band = [...t.bands].reverse().find(b => level >= b.fromDepth);
    if (!band) { excluded.push({ id: t.id, reason: `avant ${t.bands[0].fromDepth} m` }); continue; }
    const max = reachable(t.type, profile, Math.max(1, Math.round(weekly.refBlocks * ratio)), daysLeft);
    if (!max) { excluded.push({ id: t.id, reason: 'prérequis absent ou objectif hors de portée' }); continue; }
    if (!band.reward.every(usable)) { excluded.push({ id: t.id, reason: 'récompense inutilisable pour ce joueur' }); continue; }
    const wanted = t.type === 'active_days' ? band.target : Math.max(1, Math.ceil(band.target * ratio));
    pool.push({ t, w: t.weight * (previous.includes(t.id) ? REPEAT_FACTOR : 1), mission: { id: t.id, type: t.type, target: Math.min(wanted, max), reward: band.reward } });
  }
  const picked = pool.filter(p => p.t.always), rand = mc().rng(`week|${week}|${playerKey}`);
  let rest = pool.filter(p => !p.t.always);
  while (picked.length < weekly.count && rest.length) {
    let r = rand() * rest.reduce((s, p) => s + p.w, 0);
    const pick = rest.find(p => (r -= p.w) <= 0) ?? rest[rest.length - 1];
    picked.push(pick);
    rest = rest.filter(p => p !== pick);
  }
  const order = new Map(weekly.missions.map((t, i) => [t.id, i]));
  return { missions: picked.sort((a, b) => order.get(a.t.id) - order.get(b.t.id)).map((p, slot) => ({ slot, ...p.mission })), excluded };
}

/** Profils d'aperçu du ticket : 20, 100, 250 et 800 m de référence (départ de la semaine à 1 m), avec ou sans village. */
const PROFILES = [
  { id: 'd20', label: 'Débutant', level: 20, upgrades: { luck: 0, bag: 1, autodig: 0 }, facilities: {} },
  { id: 'd100', label: 'Régulier', level: 100, upgrades: { luck: 4, bag: 5, autodig: 2 }, facilities: { expeditions: true } },
  { id: 'd250', label: 'Avancé', level: 250, upgrades: { luck: 12, bag: 12, autodig: 5 }, facilities: { expeditions: true, seeds: 3, crafts: true } },
  { id: 'd800', label: 'Très avancé', level: 800, upgrades: { luck: 12, bag: 12, autodig: 6 }, facilities: { expeditions: true, seeds: 6, crafts: true } },
];
/** Aperçu sans écriture : `weeks` tirages successifs par profil. */
function simulate(weekly, { weeks = 4, ratio = 1 } = {}) {
  const w = normalize(weekly), n = _int(weeks, [1, 12], 'semaines simulées');
  return { weekly: w, weeks: n, profiles: PROFILES.map(p => {
    let previous = [];
    const plans = [];
    for (let i = 1; i <= n; i++) {
      const r = plan(w, { week: `sim${i}`, playerKey: p.id, profile: { depth: 1, ...p }, previous, ratio });
      previous = r.missions.map(x => x.id);
      plans.push({ week: i, missions: r.missions.map(x => ({ ...x, name: w.missions.find(t => t.id === x.id).names.fr })), excluded: r.excluded });
    }
    return { id: p.id, label: p.label, level: p.level, plans };
  }) };
}

/** #277 — textes des catalogues déjà publiés (versions figées) écrits avec l'ancien nom de l'activité : affichés avec le nouveau. Un texte réécrit au panel est gardé. */
const OLD_DESCS = { fr: 'Terminer {t} expédition{s}', en: 'Complete {t} expedition{s}', nl: '{t} expedities voltooien', es: 'Completar {t} expediciones' };
function currentDescs(descs = {}) {
  const now = PROPOSAL.missions.find(m => m.id === 'expeditions').descs;
  return Object.fromEntries(Object.entries(descs).map(([l, t]) => [l, OLD_DESCS[l] === t ? now[l] : t]));
}

module.exports = { currentDescs, TYPES, REWARD_KINDS, WEEK_CAPS, LIMITS, PROPOSAL, PROFILES, ACTIVE_DAY_BLOCKS, origin, normalize, allowedItems, reachable, plan, simulate };
