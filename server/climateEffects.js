'use strict';
/**
 * climateEffects.js — bienfaits (et rares gênes) du climat du jour (#283, GO du propriétaire du 31/12/2026). Complète climate.js, sans toucher aux maladies.
 *
 *   - UN SEUL LEVIER : la DURÉE d'une activité lancée ce jour-là. Jamais le butin, une chance, une graine, l'XP, l'énergie, un coût ni une récompense ; rien sur le minage,
 *     le classement, les combats, les épreuves, l'incubation, le camp, les ateliers, ni les lieux d'événement.
 *   - ACTIVITÉS : `harvest` (récolte ordinaire, courte ou longue) et `discovery` (découverte), par type de Digling ; `plants` (pousse d'une culture ou d'un verger, puis
 *     chaque lot de fruits), par famille de plantes ; `well` (remontée du puits). `all` = tous les types ou toutes les familles.
 *   - FIGÉ AU LANCEMENT : l'échéance ou la durée inscrite ne bouge plus, ni à minuit, ni au panel. Rien n'est rétroactif : un départ d'hier garde sa durée.
 *   - CUMUL : effets d'un même climat additionnés puis bornés à ± `LIMITS.pct` ; appliqués UNE fois, après la vitesse et la charge (diglingStats.tripMs). Une sortie ne
 *     descend jamais sous `TRIP_FLOOR` de sa durée de base. L'engrais (#239) garde sa règle : un pourcentage du temps RESTANT.
 *   - ARRÊT : `boons` (bienfaits) et `banes` (gênes) au panel, indépendants du risque de maladie ; drapeau `climates` OFF = plus rien.
 */
const viewCache = require('./viewCache');

const climate = () => require('./climate');   // climate.js lit les réglages d'ici
const N = (fr, en, nl, es, it) => ({ fr, en, nl, es, it });

/** Familles de plantes : cultures (#171, #188, #240) et verger (#241). Une plante absente d'ici ne profite que des effets « toutes ». */
const FAMILIES = [
  { id: 'soleil', icon: '☀️', names: N('Plantes de soleil', 'Sun plants', 'Zonneplanten', 'Plantas de sol', 'Piante del sole'), plants: ['ble', 'pommier', 'lampiole', 'racine_doree', 'radis_ambre', 'cendrelle', 'eclatier'] },
  { id: 'brume', icon: '💧', names: N('Plantes de brume', 'Mist plants', 'Nevelplanten', 'Plantas de bruma', 'Piante della nebbia'), plants: ['roncier', 'champignon', 'roseau', 'perle_marais', 'nebelis'] },
  { id: 'givre', icon: '❄️', names: N('Plantes de givre', 'Frost plants', 'Rijpplanten', 'Plantas de escarcha', 'Piante del gelo'), plants: ['saxifrage', 'airelle', 'givretille', 'sauge_lune', 'prismefleur'] },
];
const FAMILY_IDS = FAMILIES.map(f => f.id), FAMILY_OF = new Map(FAMILIES.flatMap(f => f.plants.map(p => [p, f.id])));
const ACTIVITIES = ['harvest', 'discovery', 'plants', 'well'], ALL = 'all';

const E = (on, to, pct) => ({ on, to, pct });
/** Barème de départ (tools/balance/climate-283-sim.js) : `pct` = variation de la durée, négative = plus court. Chaque type a son jour de récolte, jamais celui où il est fragile. */
const DEFAULTS = {
  boons: true, banes: true,
  effects: {
    fournaise:    [E('harvest', 'feu', -15), E('discovery', 'air', -15), E('plants', 'soleil', -15)],
    gel:          [E('harvest', 'glace', -15), E('discovery', 'glace', -15), E('plants', 'givre', -15), E('well', ALL, 20)],
    cendres:      [E('harvest', 'air', -15), E('discovery', 'feu', -15), E('plants', ALL, -10)],
    secheresse:   [E('harvest', 'terre', -15), E('discovery', 'roche', -15), E('plants', 'soleil', -10)],
    maree:        [E('harvest', 'eau', -15), E('well', ALL, -20)],
    brumes:       [E('harvest', 'nature', -15), E('discovery', 'eau', -15), E('plants', 'brume', -15)],
    calme:        [E('harvest', 'foudre', -15), E('discovery', ALL, -10)],
    brouillard:   [E('harvest', 'cristal', -15), E('discovery', 'nature', -15), E('plants', 'brume', -10)],
    fremissement: [E('harvest', 'roche', -15), E('discovery', 'terre', -15), E('well', ALL, -10)],
  },
};
const LIMITS = { pct: 20, perClimate: 6 }, TRIP_FLOOR = 0.7;

// ── Réglages (stockés avec ceux des climats) ─────────────────────────────────────

/** Contrôle un tableau d'effets venu du panel. `fail` lève l'erreur de climate.js. */
function checkEffects(list, label, types, fail) {
  if (!Array.isArray(list) || list.length > LIMITS.perClimate) fail(`${label} : ${LIMITS.perClimate} effets au plus.`);
  const seen = new Set(), out = list.map(e => {
    if (!e || !ACTIVITIES.includes(e.on)) fail(`${label} : activité inconnue.`);
    const to = e.on === 'well' ? ALL : e.to, ok = to === ALL || (e.on === 'plants' ? FAMILY_IDS : types).includes(to);
    if (!ok) fail(`${label} : ${e.on === 'plants' ? 'famille de plantes' : 'type'} inconnu pour cette activité.`);
    if (!Number.isInteger(e.pct) || !e.pct || Math.abs(e.pct) > LIMITS.pct) fail(`${label} : durée entre −${LIMITS.pct} et +${LIMITS.pct} %, entière et non nulle.`);
    if (seen.has(`${e.on}:${to}`)) fail(`${label} : une seule ligne par activité et par cible.`);
    seen.add(`${e.on}:${to}`); return E(e.on, to, e.pct);
  });
  if (!out.some(e => e.pct < 0)) fail(`${label} : au moins un bienfait par climat.`);
  return out;
}

// ── Calcul ───────────────────────────────────────────────────────────────────────

const _live = (id, s) => (s.effects[id] ?? []).filter(e => (e.pct < 0 ? s.boons : s.banes));
/** Variation (%) d'une activité sous un climat : effets de la cible et de « tous », bornés. */
function pctOf(id, on, to, s) {
  const n = _live(id, s).reduce((a, e) => (e.on === on && (e.to === ALL || e.to === to) ? a + e.pct : a), 0);
  return Math.max(-LIMITS.pct, Math.min(LIMITS.pct, n));
}
/** Durée (ms, à la seconde) sous un effet ; `floorMs` = plancher, jamais plus long que la durée sans climat. */
const scale = (ms, pct, floorMs = 0) => (pct ? Math.max(Math.min(ms, Math.ceil(floorMs / 1000) * 1000), Math.max(1, Math.round(ms * (100 + pct) / 100_000)) * 1000) : ms);

/** Climat de l'instant pour ce compte : { id, s }, ou null (climats fermés). Lu une fois par requête. */
const _now = (userId, nowMs) => { const c = climate(); if (!c.open(userId)) return null; const s = c.settings(), day = c.dayOf(nowMs); return { id: viewCache.once(`climate.fx.${day.key}`, () => c.climateOn(day.n, s).id), s }; };
/**
 * Durée d'une activité LANCÉE maintenant : { ms, plainMs, pct, id }. `plainMs` = sans climat ; `pct` 0 = aucun effet. `to` : type du Digling ou plante.
 */
function timed(userId, on, to, ms, nowMs = Date.now(), floorMs = 0) {
  const c = _now(userId, nowMs), pct = c ? pctOf(c.id, on, on === 'plants' ? FAMILY_OF.get(to) : to, c.s) : 0;
  return { ms: scale(ms, pct, floorMs), plainMs: ms, pct, id: c?.id ?? null };
}
/** Sortie d'un Digling : `ms` tient déjà compte de sa vitesse et de sa charge, `baseMs` = durée du barème. */
const trip = (userId, on, type, ms, baseMs, nowMs) => timed(userId, on, type, ms, nowMs, baseMs * TRIP_FLOOR);
/** À inscrire avec l'activité (paramètres ou journal) ; {} = aucun effet. */
const stamp = t => (t.pct ? { weather: { id: t.id, pct: t.pct, plainMs: t.plainMs } } : {});
/** Le joueur a vu les durées d'un autre jour ou d'un autre réglage (`seen` = `climate.key` de sa vue) : à relire avant de lancer. Absent = client ancien, accepté. */
function stale(userId, seen, nowMs = Date.now()) { if (seen == null || seen === '') return false; const k = keyOf(userId, nowMs); return k !== null && String(seen) !== k; }
const keyOf = (userId, nowMs = Date.now()) => { const c = _now(userId, nowMs); return c && `${c.id}.${c.s.version}`; };
const STALE = ['Le climat vient de changer : vérifie la durée avant de lancer. Rien n\'a été débité.', 'climate_changed'];

// ── Vues ─────────────────────────────────────────────────────────────────────────

const familyOf = plant => { const f = FAMILIES.find(x => x.id === FAMILY_OF.get(plant)); return f ? { id: f.id, icon: f.icon, names: f.names } : null; };
/** Effets d'un climat pour l'affichage : bienfaits d'abord. `typeView` : nom et icône d'un type. */
function listOf(id, s, typeView) {
  return [..._live(id, s)].sort((a, b) => a.pct - b.pct || ACTIVITIES.indexOf(a.on) - ACTIVITIES.indexOf(b.on)).map(e => {
    const f = e.on === 'plants' && FAMILIES.find(x => x.id === e.to), to = e.to === ALL ? null : f ? { id: f.id, icon: f.icon, names: f.names } : typeView(e.to);
    return { on: e.on, pct: e.pct, to };
  });
}
/** Panel : listes de choix et durées de référence de l'aperçu. */
function adminView(s) {
  const x = require('./creatureExplore').settings(), c = require('./crops').settings(), min = v => v * 60_000;
  let advMin = 120; try { advMin = require('./adventures').settings().adventureMinutes; } catch (_) { /* découvertes non démarrées : aperçu sur la durée de départ */ }
  return { activities: ACTIVITIES, families: FAMILIES.map(f => ({ id: f.id, name: f.names.fr, plants: f.plants })), limits: LIMITS, floor: TRIP_FLOOR,
    samples: { harvest: min(x.normal.durationMinutes), discovery: min(advMin), plants: min(c.plants.ble.minutes), well: min(c.well.minutes) }, boons: s.boons, banes: s.banes };
}

module.exports = { ACTIVITIES, FAMILIES, ALL, DEFAULTS, LIMITS, TRIP_FLOOR, STALE, checkEffects, pctOf, scale, timed, trip, stamp, stale, keyOf, familyOf, listOf, adminView };
