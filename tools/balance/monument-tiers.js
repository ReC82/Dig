#!/usr/bin/env node
/**
 * monument-tiers.js — Calibrage des FUTURS monuments par catégorie de durée (#132, retour du propriétaire du
 * 17/12/2026 12:34 UTC : « 13 pierres données affichent déjà 4,5 % […] futurs monuments calibrer sur production et
 * taux de dons réels, objectif minimum une bonne semaine, catégories plus ambitieuses à étudier (7–14 j,
 * 3–4 semaines, 1–3 mois, exceptionnel plusieurs mois), pièces significatives. Aucun changement de recette active
 * ni barème définitif autorisé. »).
 *
 * Outil d'ÉTUDE uniquement : il ne modifie rien, ni base ni recette. Il propose, pour chaque catégorie, un besoin
 * total en matériaux (et un exemple de recette à 3 matériaux selon le mélange réellement miné) et un objectif en
 * pièces, à partir de mesures faites sur des COPIES de la base :
 *   - débit de la communauté (blocs validés/jour, semaines de saison, cf. monument-sim.js) ;
 *   - blocs validés par joueur actif et par semaine (médiane et maximum) ;
 *   - pièces gagnées par joueur actif sur la fenêtre (différence de stats.totalCoinsEarned entre une copie
 *     ancienne et la copie actuelle) ;
 *   - taux de dons réel observé (matériaux donnés / matériaux collectés depuis l'ouverture de l'inventaire).
 *
 * Hypothèse clé : UN seul monument ouvert à la fois par catégorie (sinon diviser l'apport par le nombre de
 * monuments ouverts). Les résultats sont proportionnels au débit : à recalculer au moment de créer chaque monument.
 *
 * Usage : node tools/balance/monument-tiers.js <copie-actuelle.sqlite> [<copie-ancienne.sqlite>] [--now=ISO]
 * Jamais server/data/dig.sqlite : faire d'abord `sqlite3 … ".backup /tmp/copie.sqlite"`.
 */
'use strict';

const path = require('path');
const sim = require('./monument-sim');

/** Catégories demandées par le propriétaire (durée cible à activité normale, en jours). */
const TIERS = [
  { key: 'semaine', label: '7–14 jours', days: [7, 14] },
  { key: 'mois', label: '3–4 semaines', days: [21, 28] },
  { key: 'saison', label: '1–3 mois', days: [30, 90] },
  { key: 'exceptionnel', label: 'plusieurs mois (4–6)', days: [120, 180] },
];
/** Part de la production donnée (matériaux) et part des pièces gagnées versée (pièces) : hypothèses, à mesurer. */
const MATERIAL_RATES = { prudent: 0.4, central: 0.6, engage: 0.8 };
const COIN_RATES = { prudent: 0.02, central: 0.05, engage: 0.1 };
/** Taille d'un don « typique » pour le contrôle de perception (le don du propriétaire du 17/12). */
const REF_GIFT = 13;

const round = (n, step) => Math.max(step, Math.round(n / step) * step);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

/** Recette exemple : `units` répartis sur des matériaux selon leur part réelle (renormalisée), arrondis à 10. */
function exampleRecipe(units, mix, items) {
  const tot = items.reduce((a, i) => a + (mix[i] ?? 0), 0) || 1;
  return items.map(item => ({ item, qty: round(units * (mix[item] ?? 0) / tot, 10) }));
}

/**
 * Cible par catégorie (fonction pure) : m = { blocksPerDay, coinsPerDay, mix }.
 * Besoin matériaux = jours × débit × part donnée ; objectif pièces = jours × pièces/jour × part versée.
 */
function tierTargets(m, { tiers = TIERS, materialRates = MATERIAL_RATES, coinRates = COIN_RATES, items = ['pierre', 'gres', 'charbon'] } = {}) {
  return tiers.map(t => {
    const units = {}, coins = {};
    for (const [k, r] of Object.entries(materialRates)) units[k] = t.days.map(d => round(d * m.blocksPerDay * r, 10));
    for (const [k, r] of Object.entries(coinRates)) coins[k] = t.days.map(d => round(d * m.coinsPerDay * r, 1000));
    const [lo, hi] = units.central;
    return {
      key: t.key, label: t.label, days: t.days, units, coins,
      example: { min: exampleRecipe(lo, m.mix, items), max: exampleRecipe(hi, m.mix, items) },
      refGiftPercent: [REF_GIFT / lo * 100, REF_GIFT / hi * 100].map(p => Number(p.toFixed(2))),
    };
  });
}

/** Contrôle du constat du propriétaire : part affichée par un don sur une recette (même formule que _progress). */
function giftPercent(recipe, qty) {
  const need = recipe.reduce((a, x) => a + x.qty, 0);
  return need ? Math.floor((Math.min(qty, need) / need) * 1000) / 10 : 0;
}

function measurePlayers(file, prevFile, nowMs) {
  const Database = require('better-sqlite3');
  const d = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const perPlayerWeek = d.prepare(`SELECT s.name, s.status, r.user_id, r.manual_blocks + r.auto_blocks b FROM season_rankings r
        JOIN seasons s ON s.id = r.season_id WHERE s.status = 'closed' AND r.manual_blocks + r.auto_blocks > 0
        AND s.id IN (SELECT id FROM seasons WHERE status = 'closed' ORDER BY id DESC LIMIT 2)`).all().map(r => r.b);
    const coinsNow = new Map(d.prepare("SELECT user_id, json_extract(data, '$.stats.totalCoinsEarned') c FROM user_saves").all().map(r => [r.user_id, r.c ?? 0]));
    let gifted = null;
    try {
      const mined = d.prepare("SELECT COALESCE(SUM(delta), 0) n FROM inventory_ledger WHERE kind IN ('mined', 'autodig_offline')").get().n;
      const given = d.prepare("SELECT COALESCE(SUM(qty), 0) n, COUNT(DISTINCT user_id) p FROM monument_contributions WHERE scope = 'real'").get();
      const collectors = d.prepare("SELECT COUNT(*) n FROM inventory_cursors WHERE scope = 'real'").get().n;
      gifted = { mined, given: given.n, donors: given.p, collectors, rate: mined ? Number((given.n / mined).toFixed(2)) : null };
    } catch (_) { /* base sans inventaire */ }
    let coins = null;
    if (prevFile) {
      const p = new Database(prevFile, { readonly: true, fileMustExist: true });
      try {
        const prevAt = p.prepare('SELECT MAX(saved_at) t FROM user_saves').get().t;
        const days = Math.max(0.5, (nowMs - Date.parse(prevAt.replace(' ', 'T') + 'Z')) / 86400e3);
        const gains = [];
        for (const r of p.prepare("SELECT user_id, json_extract(data, '$.stats.totalCoinsEarned') c FROM user_saves").all()) {
          const g = (coinsNow.get(r.user_id) ?? 0) - (r.c ?? 0);
          if (g > 0) gains.push(g);
        }
        const total = gains.reduce((a, b) => a + b, 0);
        coins = { days: Number(days.toFixed(2)), activePlayers: gains.length, total, perDay: Math.round(total / days),
          perPlayerWeek: { median: Math.round(median(gains) / days * 7), max: Math.round(Math.max(0, ...gains) / days * 7) } };
      } finally { p.close(); }
    }
    return { blocksPerPlayerWeek: { median: median(perPlayerWeek), max: Math.max(0, ...perPlayerWeek), samples: perPlayerWeek.length }, coins, gifted };
  } finally { d.close(); }
}

function run(file, prevFile, { nowMs = Date.now() } = {}) {
  const base = sim.measure(file, nowMs);
  const B = sim.scenarios ? sim.scenarios(base) : null;
  const blocksPerDay = B ? B.central : base.weeks[0].blocksPerDay;
  const players = measurePlayers(file, prevFile, nowMs);
  const m = { blocksPerDay, coinsPerDay: players.coins?.perDay ?? 0, mix: base.mix };
  const active = Object.fromEntries(Object.entries(sim.RECIPES_V2).map(([slug, r]) => [slug, { need: r.reduce((a, x) => a + x.qty, 0), giftOf13: giftPercent(r, REF_GIFT) }]));
  return { measured: { weeks: base.weeks, blocksPerDay, ...players, mix: base.mix }, activeRecipes: active, tiers: tierTargets(m) };
}

if (require.main === module) {
  const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const bad = f => path.resolve(f).includes(path.join('server', 'data'));
  if (!files[0] || files.some(bad)) {
    console.error('Usage : node tools/balance/monument-tiers.js <copie.sqlite> [<copie-ancienne.sqlite>] [--now=ISO] (copies hors server/data)');
    process.exit(1);
  }
  const nowArg = process.argv.find(a => a.startsWith('--now='));
  console.log(JSON.stringify(run(files[0], files[1], { nowMs: nowArg ? Date.parse(nowArg.slice(6)) : Date.now() }), null, 2));
}
module.exports = { TIERS, MATERIAL_RATES, COIN_RATES, REF_GIFT, tierTargets, giftPercent, exampleRecipe, run };
