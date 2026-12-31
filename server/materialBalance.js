'use strict';
/**
 * materialBalance.js — production et besoins en matériaux de base (#288, GO du propriétaire du 31/12/2026).
 *
 *   1. COÛTS (`material_costs_from`, date UTC) : extensions, maison 3 à 10, Puits et Ferme demandent moins des matières qui bloquent tout le monde
 *      (argile, fer des lingots, granite, pierre) et un peu de celles qui s'accumulent (grès, or, quartz, obsidienne, argent). Pièces, fragments, durées,
 *      premier terrain, première maison, Forge et sanctuaire : inchangés. Même mécanique que #276 : une ligne réglée au panel n'est jamais réécrite.
 *   2. RENDEMENT PROFOND (`material_yield_from`, premier jour des saisons concernées ; `material_yield_until` = retour arrière) : un bloc profond demande plus de coups, il rend donc plus de matière.
 *      `DEEP_YIELDS` prolonge le ×2 de #266 ; PV, pièces, tirage, gemmes, œufs et classement ne bougent pas. Change seulement à un début de saison.
 * Mesures : tools/balance/materials-288-sim.js (prévision) et materials-288-watch.js (réel).
 */
const { isDeepStrictEqual } = require('util');
const db = require('./db'), village = require('./village'), Parcels = require('./villageParcels'), Curve = require('./miningCurve');

const COSTS = 'material_costs_from', YIELD = 'material_yield_from', YIELD_END = 'material_yield_until', NEVER = 'jamais', AUDIT = 'material_costs';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const _isDay = v => DAY_RE.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

// ── Coûts ────────────────────────────────────────────────────────────────────────

/** Matériaux des extensions : [premier rang, dernier rang, avant, après]. */
const RANK_STEPS = [
  [1, 1, { pierre: 20, argile: 10 }, { pierre: 20, gres: 8 }],
  [6, 6, { pierre: 30, planche_bois: 3, lingot_fer: 2 }, { pierre: 30, planche_bois: 3, lingot_fer: 1 }],
  [7, 7, { pierre: 35, planche_bois: 4, lingot_fer: 2 }, { pierre: 30, planche_bois: 4, lingot_fer: 1 }],
  [8, 12, { pierre: 40, planche_bois: 5, lingot_fer: 3 }, { pierre: 25, gres: 15, planche_bois: 5, lingot_fer: 1 }],
  [13, 16, { gres: 40, planche_bois: 5, lingot_fer: 3 }, { gres: 35, minerai_or: 3, planche_bois: 5, lingot_fer: 1 }],
  [17, 20, { pierre: 40, planche_bois: 6, lingot_fer: 3 }, { pierre: 35, quartz: 3, planche_bois: 6, lingot_fer: 1 }],
  [21, 24, { gres: 45, planche_bois: 6, lingot_fer: 4 }, { gres: 40, obsidienne: 3, planche_bois: 6, lingot_fer: 2 }],
  [25, 30, { pierre: 45, planche_bois: 7, lingot_fer: 4 }, { pierre: 40, minerai_argent: 3, planche_bois: 7, lingot_fer: 2 }],
  [31, 36, { granite: 30, planche_bois: 7, lingot_fer: 5 }, { granite: 20, gres: 15, planche_bois: 7, lingot_fer: 2 }],
  [37, 40, { gres: 50, planche_bois: 8, lingot_fer: 5 }, { gres: 45, quartz: 4, planche_bois: 8, lingot_fer: 2 }],
  [41, 44, { pierre: 50, planche_bois: 8, lingot_fer: 6 }, { pierre: 45, obsidienne: 4, planche_bois: 8, lingot_fer: 3 }],
  [45, 48, { granite: 35, planche_bois: 9, lingot_fer: 6 }, { granite: 25, minerai_argent: 4, planche_bois: 9, lingot_fer: 3 }],
].flatMap(([a, b, before, after]) => Array.from({ length: b - a + 1 }, (_, i) => ({ rank: a + i, before, after })));

/** Niveaux de bâtiments : [type, niveau, matériaux avant, matériaux après]. */
const LEVEL_STEPS = [
  ['maison', 3, { gres: 40, planche_bois: 4, lingot_fer: 3 }, { gres: 40, planche_bois: 4, lingot_fer: 2 }],
  ['maison', 4, { granite: 40, planche_bois: 6, lingot_fer: 4 }, { granite: 25, gres: 20, planche_bois: 6, lingot_fer: 2 }],
  ['maison', 5, { gres: 60, planche_bois: 8, lingot_fer: 5 }, { gres: 60, planche_bois: 8, lingot_fer: 3 }],
  ['maison', 6, { granite: 50, planche_bois: 10, lingot_fer: 6, minerai_or: 5 }, { granite: 35, planche_bois: 10, lingot_fer: 3, minerai_or: 10 }],
  ['maison', 7, { gres: 80, planche_bois: 12, lingot_fer: 7, minerai_or: 8 }, { gres: 80, planche_bois: 12, lingot_fer: 4, minerai_or: 12 }],
  ['maison', 8, { granite: 60, planche_bois: 14, lingot_fer: 8, quartz: 8 }, { granite: 40, planche_bois: 14, lingot_fer: 4, quartz: 15 }],
  ['maison', 9, { gres: 100, planche_bois: 16, lingot_fer: 10, quartz: 10 }, { gres: 100, planche_bois: 16, lingot_fer: 5, quartz: 18 }],
  ['maison', 10, { granite: 70, planche_bois: 18, lingot_fer: 12, minerai_or: 15 }, { granite: 50, planche_bois: 18, lingot_fer: 6, minerai_or: 25 }],
  ['puits', 2, { pierre: 40, argile: 10 }, { pierre: 30, gres: 10, argile: 3 }],
  ['ferme', 2, { argile: 15, gres: 10 }, { argile: 4, gres: 20 }],
].map(([type, level, before, after]) => ({ type, level, before, after }));

/** Constructions : [type, matériaux avant, matériaux après]. */
const BUILD_STEPS = [
  ['puits', { pierre: 40, argile: 15 }, { pierre: 30, gres: 10, argile: 4 }],
  ['ferme', { pierre: 25, argile: 10 }, { pierre: 20, gres: 8, argile: 3 }],
].map(([type, before, after]) => ({ type, before, after }));

/** Barème complet des extensions après #288 (simulateur, tests). */
const RANKS_288 = [...Parcels.RANKS_199, ...Parcels.RANKS_258].map((r, i) => ({ ...r, materials: { ...(RANK_STEPS.find(s => s.rank === i + 1)?.after ?? r.materials) } }));

function due(now = Date.now(), cfg = db.getAdminConfig()) {
  const day = cfg[COSTS] ?? NEVER;
  return _isDay(day) && now >= Date.parse(`${day}T00:00:00Z`);
}
/** Dernier passage enregistré : true = nouveau barème, false = ancien (ou jamais appliqué). */
function applied() {
  const r = db.getDb().prepare('SELECT details FROM village_audit WHERE action = ? ORDER BY id DESC LIMIT 1').get(AUDIT);
  try { return JSON.parse(r.details).active === true; } catch (_) { return false; }
}

/** Fait passer les coûts d'un barème à l'autre quand la date l'exige ; sans effet sinon. Chantiers payés, stocks et niveaux des joueurs : jamais touchés. */
function sync({ now = Date.now() } = {}) {
  const want = due(now);
  if (want === applied()) return null;
  return db.runTransaction(() => {
    const actor = `barème #288 (${want ? 'nouveau' : 'ancien'})`, changed = [], kept = [];
    /** Matériaux à écrire, ou null si la ligne a été réglée au panel (ou n'existe pas). */
    const swap = (name, current, s) => {
      const [from, to] = want ? [s.before, s.after] : [s.after, s.before], ok = !!current && isDeepStrictEqual({ ...current }, from);
      (ok ? changed : kept).push(name);
      return ok ? { ...to } : null;
    };
    const ranks = village.settings().parcelRanks.map(r => ({ ...r }));
    for (const s of RANK_STEPS) { const m = swap(`extension ${s.rank}`, ranks[s.rank - 1]?.materials, s); if (m) ranks[s.rank - 1].materials = m; }
    if (changed.length) village.updateSettings({ parcelRanks: ranks }, { actor });
    const catalog = village.catalog();
    for (const type of new Set(LEVEL_STEPS.map(s => s.type))) {
      const rows = catalog.some(c => c.id === type) ? village.levels(type).map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects })) : [];
      let touched = false;
      for (const s of LEVEL_STEPS.filter(x => x.type === type)) {
        const row = rows.find(r => r.level === s.level), m = swap(`${type} ${s.level}`, row?.recipe.materials, s);
        if (m) { row.recipe = { ...row.recipe, materials: m }; touched = true; }
      }
      if (touched) village.saveLevels(type, { levels: rows }, { actor });
    }
    for (const s of BUILD_STEPS) {
      const item = catalog.find(c => c.id === s.type), m = swap(`${s.type} (construction)`, item?.recipe.materials, s);
      if (m) village.saveCatalogItem(s.type, { recipe: { ...item.recipe, materials: m } }, { actor });
    }
    const out = { active: want, changed: changed.length, kept };
    db.getDb().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(AUDIT, JSON.stringify(out), actor);
    console.log(`[village] Coûts en matériaux (#288) : ${JSON.stringify(out)}`);
    return out;
  });
}

// ── Rendement profond ────────────────────────────────────────────────────────────

/** Unités par bloc, par profondeur. Granite et fer, bien plus rares que la pierre et demandés partout, montent plus vite. */
const DEEP_YIELDS = Object.freeze({
  pierre: [[250, 2], [750, 3]], gres: [[250, 2], [750, 3]], charbon: [[250, 2], [750, 3]],
  granite: [[250, 2], [500, 3], [750, 4]], minerai_fer: [[250, 2], [500, 3], [750, 4]],
});
/** Barème d'une saison : `null` = celui de la courbe (#266). `curve` : version de courbe de cette saison (sans elle, aucun rendement profond). */
function yieldsOf(season, cfg = db.getAdminConfig(), curve = 1) {
  const day = String(season?.start_at ?? '').slice(0, 10), from = cfg[YIELD] ?? NEVER, until = cfg[YIELD_END] ?? NEVER;
  return curve && DAY_RE.test(day) && _isDay(from) && day >= from && !(_isDay(until) && day >= until) ? DEEP_YIELDS : null;
}
const unitsOf = (yields, id, depth) => Curve.yieldOf(id, depth, Curve.PROPOSED, yields);

// ── Prime de rareté à la vente ───────────────────────────────────────────────────

const DEMAND_PCT = 'material_demand_pct', DEMAND_STOCK = 'material_demand_stock', MAX_PCT = 200, MAX_STOCK = 100_000;
const _int = (v, max) => { const n = Number(v); return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : 0; };
const demand = (cfg = db.getAdminConfig()) => ({ pct: _int(cfg[DEMAND_PCT] ?? 0, MAX_PCT), stock: _int(cfg[DEMAND_STOCK] ?? 0, MAX_STOCK) });

/**
 * Prix de vente au jeu, prime comprise : matériau → { unitCents, wanted }. Sous `stock` unités dans le stock commun, la vente paie `pct` % de plus.
 * Une prime ne crée jamais de boucle rentable : le prix reste sous le prix d'achat, sous le prix d'une rune divisé par tout ce qu'elle fait récolter
 * (blocs × meilleur rendement), et sous celui de la bombe compatible la moins chère. Plafond quotidien de ventes inchangé (#134).
 */
function offers(table, pool, { buy, runes, bombs, blocksPerRune, dailyCap = null }) {
  const d = demand(), out = {};
  for (const [id, p] of Object.entries(table)) {
    out[id] = { unitCents: p.unitCents, wanted: false };
    if (!d.pct || !p.enabled || (pool[id] ?? 0) >= d.stock) continue;
    const units = unitsOf(DEEP_YIELDS, id, Infinity), under = (cents, n) => Math.ceil(cents / n) - 1, caps = [Math.round(p.unitCents * (1 + d.pct / 100))];
    if (dailyCap != null) caps.push(dailyCap);   // au-delà, une seule unité dépasserait le plafond du jour : invendable
    if (buy[id]) caps.push(buy[id].buyCents - 1);
    if (runes[id]?.enabled) caps.push(under(runes[id].priceCents, blocksPerRune * units));
    for (const b of bombs) if (b.enabled && b.compat.includes(id)) caps.push(under(b.priceCents, units));
    let cents = Math.min(...caps);
    if (Math.floor(cents / 100) * 100 > p.unitCents) cents = Math.floor(cents / 100) * 100;   // prix en pièces entières quand c'est possible
    if (cents > p.unitCents) out[id] = { unitCents: cents, wanted: true };
  }
  return out;
}

/** Première activation (une fois ; un réglage du panel l'emporte toujours). */
const DEMAND_DECISION = { id: 'issue288-demand-bonus-2026-12-31', values: { [DEMAND_PCT]: '80', [DEMAND_STOCK]: '50' } };
function applyDemandDecision(d = DEMAND_DECISION) {
  const c = db.getDb();
  return db.runTransaction(() => {
    if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
    const cfg = db.getAdminConfig(), free = Object.keys(d.values).every(k => cfg[k] === undefined);
    if (free) for (const [k, v] of Object.entries(d.values)) db.setAdminConfig(k, v);
    c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, DEMAND_PCT, null, JSON.stringify(d.values), free ? 'applied' : 'skipped');
    console.log(`[vente] Décision ${d.id} : prime de rareté ${free ? JSON.stringify(d.values) : 'inchangée (réglée au panel)'}`);
    return free;
  });
}

/** Réglages du panel. null = clé non concernée. */
function validateConfigValue(key, raw) {
  const value = String(raw).trim();
  if (key === DEMAND_PCT || key === DEMAND_STOCK) {
    const max = key === DEMAND_PCT ? MAX_PCT : MAX_STOCK;
    return /^\d{1,6}$/.test(value) && Number(value) <= max ? { value: String(Number(value)) } : { error: `${key} : entier de 0 à ${max}.` };
  }
  if (![COSTS, YIELD, YIELD_END].includes(key)) return null;
  if (value !== NEVER && !_isDay(value)) return { error: `${key} : date AAAA-MM-JJ attendue, ou « jamais ».` };
  if (key !== COSTS) {
    const cfg = db.getAdminConfig(), season = db.getActiveSeason();
    if (season && yieldsOf(season, cfg) !== yieldsOf(season, { ...cfg, [key]: value })) return { error: `${key} : ce réglage changerait la saison en cours. Choisis une date après son début (${String(season.start_at).slice(0, 10)}).` };
  }
  return { value };
}

module.exports = { COSTS, YIELD, YIELD_END, DEMAND_PCT, DEMAND_STOCK, demand, offers, applyDemandDecision, NEVER, RANK_STEPS, LEVEL_STEPS, BUILD_STEPS, RANKS_288, DEEP_YIELDS, due, applied, sync, yieldsOf, unitsOf, validateConfigValue };
