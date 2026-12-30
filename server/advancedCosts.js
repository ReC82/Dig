'use strict';
/**
 * advancedCosts.js — niveaux avancés des bâtiments : plus de pièces, moins de matériaux rares (#276, GO du propriétaire du 30/12/2026).
 *
 *   - PRINCIPE : les pièces s'accumulent quand la pierre et le charbon manquent. Aux niveaux 3 à 5 seulement, le coût glisse des matériaux vers les pièces.
 *     Prix fixe par niveau, identique pour tous. Constructions, niveaux 1 et 2, terrain, maison, extensions, Forge et sanctuaire : inchangés.
 *   - PLAFOND : aucun niveau au-dessus de 1,2 M, car les pièces repartent à zéro chaque semaine (prix impossible = blocage). Mesures : tools/balance/coin-sinks-276-sim.js.
 *   - DATE : réglage `village_costs_from` (Config), le même jour UTC que la saison du 04/01/2027. Avant cette date, ou avec « jamais », les anciens coûts valent.
 *     Changer la date dans le panel applique ou annule le barème, sans toucher aux niveaux, chantiers ni stocks des joueurs.
 *   - PANEL : chaque niveau n'est remplacé que s'il porte encore exactement l'ancien coût (ou le nouveau, au retour arrière). Une fois le passage fait, une
 *     valeur saisie dans le panel n'est plus jamais réécrite. Le dernier passage est lu dans `village_audit` (ajout seul).
 */
const { isDeepStrictEqual } = require('util');
const db      = require('./db');
const village = require('./village');

const FROM = 'village_costs_from', NEVER = 'jamais', AUDIT = 'advanced_costs';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const R = (coins, materials) => ({ coins, gems: 0, fragments: 0, materials });
/** [bâtiment, niveau, coût d'avant, nouveau coût]. */
const STEPS = [
  ['incubateur', 3, R(60_000, { granite: 15, minerai_fer: 8 }), R(120_000, { granite: 10, minerai_fer: 8 })],
  ['incubateur', 4, R(150_000, { charbon: 25, minerai_fer: 15 }), R(450_000, { charbon: 12, minerai_fer: 15 })],
  ['incubateur', 5, R(350_000, { minerai_fer: 20, minerai_or: 5 }), R(1_200_000, { minerai_fer: 20, minerai_or: 5 })],
  ['fonderie', 3, R(60_000, { granite: 15, minerai_fer: 10 }), R(120_000, { granite: 10, minerai_fer: 10 })],
  ['fonderie', 4, R(150_000, { charbon: 25, minerai_fer: 20 }), R(450_000, { charbon: 12, minerai_fer: 15 })],
  ['fonderie', 5, R(350_000, { minerai_fer: 30, minerai_or: 5 }), R(1_200_000, { minerai_fer: 20, minerai_or: 5 })],
  ['ferme', 3, R(60_000, { gres: 15, granite: 15 }), R(120_000, { gres: 15, granite: 10 })],
  ['ferme', 4, R(150_000, { granite: 20, minerai_fer: 15 }), R(450_000, { granite: 12, minerai_fer: 12 })],
  ['ferme', 5, R(350_000, { minerai_fer: 20, minerai_or: 5 }), R(1_200_000, { minerai_fer: 20, minerai_or: 5 })],
  ['puits', 3, R(20_000, { pierre: 60, planche_bois: 4 }), R(60_000, { pierre: 40, planche_bois: 4 })],
  ['puits', 4, R(50_000, { pierre: 80, planche_bois: 6, lingot_fer: 2 }), R(250_000, { pierre: 45, planche_bois: 6, lingot_fer: 2 })],
  ['puits', 5, R(100_000, { pierre: 120, planche_bois: 8, lingot_fer: 4 }), R(800_000, { pierre: 50, planche_bois: 8, lingot_fer: 4 })],
  ['maroquinerie', 3, R(15_000, { granite: 25, gres: 20, bois: 16 }), R(60_000, { granite: 15, gres: 20, bois: 16 })],
  ['artisanat', 3, R(120_000, { granite: 30, minerai_fer: 15, minerai_or: 5 }), R(300_000, { granite: 20, minerai_fer: 15, minerai_or: 5 })],
].map(([type, level, before, after]) => ({ type, level, before, after }));

const _isDay = v => DAY_RE.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
/** Le nouveau barème doit-il valoir à cet instant ? */
function due(now = Date.now(), cfg = db.getAdminConfig()) {
  const day = cfg[FROM] ?? NEVER;
  return _isDay(day) && now >= Date.parse(`${day}T00:00:00Z`);
}
/** Dernier passage enregistré : true = nouveau barème, false = ancien (ou jamais appliqué). */
function applied() {
  const r = db.getDb().prepare('SELECT details FROM village_audit WHERE action = ? ORDER BY id DESC LIMIT 1').get(AUDIT);
  try { return JSON.parse(r.details).active === true; } catch (_) { return false; }
}

/** Fait passer les coûts d'un barème à l'autre quand la date l'exige ; sans effet sinon. Rend le détail du passage, ou null. */
function sync({ now = Date.now() } = {}) {
  const want = due(now);
  if (want === applied()) return null;
  return db.runTransaction(() => {
    const actor = `barème #276 (${want ? 'nouveau' : 'ancien'})`, changed = [], kept = [];
    for (const type of new Set(STEPS.map(s => s.type))) {
      const rows = village.levels(type).map(({ level, recipe, durationSec, effects }) => ({ level, recipe, durationSec, effects }));
      let touched = false;
      for (const s of STEPS.filter(x => x.type === type)) {
        const row = rows.find(r => r.level === s.level), [from, to] = want ? [s.before, s.after] : [s.after, s.before];
        if (row && isDeepStrictEqual(row.recipe, from)) { row.recipe = to; touched = true; changed.push(`${type} ${s.level}`); }
        else kept.push(`${type} ${s.level}`);   // réglé au panel, ou niveau absent
      }
      if (touched) village.saveLevels(type, { levels: rows }, { actor });
    }
    const out = { active: want, changed, kept };
    db.getDb().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(AUDIT, JSON.stringify(out), actor);
    console.log(`[village] Coûts avancés (#276) : ${JSON.stringify(out)}`);
    return out;
  });
}

/** Réglage du panel : AAAA-MM-JJ ou « jamais ». null = clé non concernée. */
function validateConfigValue(key, raw) {
  if (key !== FROM) return null;
  const value = String(raw).trim();
  return value === NEVER || _isDay(value) ? { value } : { error: `${key} : date AAAA-MM-JJ attendue, ou « jamais ».` };
}

module.exports = { FROM, NEVER, STEPS, due, applied, sync, validateConfigValue };
