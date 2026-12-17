#!/usr/bin/env node
/**
 * monument-sim.js — Calibrage des recettes de monuments sur l'activité RÉELLE (#132).
 *
 * v2 (précision du propriétaire du 16/12/2026 16:53 UTC) : les monuments sont des objectifs communautaires LONGS,
 * au moins une bonne semaine de construction à activité normale chacun, selon la population active et un taux de
 * dons réaliste, sans verrou temporel artificiel (tous ouverts en même temps, rien n'est bloqué par date).
 *
 * Mesures (lecture seule d'une COPIE de la base) :
 *   - débit de la communauté = blocs validés (manuels + Auto-Dig) par jour, par semaine de saison
 *     (`season_rankings`) : semaines closes récentes + semaine en cours au prorata ;
 *   - mélange des matériaux = parts par type des blocs validés de tous les joueurs (`badge_player_stats`
 *     « blocks:<id> »), hors coffres et blocs festifs ;
 *   - taux de dons δ = part de ce qui est miné qui finit réellement dans un monument (hypothèse, 3 niveaux).
 *
 * Simulation jour par jour : chaque jour, l'apport donné d'un matériau = débit × part × δ ; il est réparti à parts
 * égales entre les monuments encore ouverts qui en ont besoin (le reste revient aux autres). Résultat : jour
 * d'achèvement de chaque monument, par scénario (débit bas / central / haut × δ).
 *
 * Usage : node tools/balance/monument-sim.js <copie.sqlite> [--now=2026-12-16T18:40:00Z]
 * Ne jamais viser server/data/dig.sqlite : faire d'abord `sqlite3 … ".backup /tmp/copie.sqlite"`.
 */
'use strict';

const path = require('path');

/** Recettes v2 (16/12/2026), identiques au seed de server/monuments.js (test) : ≈ 10, 13 et 13 jours au scénario central. */
const RECIPES_V2 = {
  'noel-2026-pere-noel-pierre': [{ item: 'pierre', qty: 140 }, { item: 'gres', qty: 120 }, { item: 'charbon', qty: 30 }],
  'noel-2026-pere-noel-fer': [{ item: 'minerai_fer', qty: 70 }, { item: 'granite', qty: 90 }, { item: 'charbon', qty: 40 }],
  'noel-2026-pere-noel-or': [{ item: 'minerai_or', qty: 50 }, { item: 'rubis', qty: 20 }, { item: 'pierre', qty: 70 }],
};
/** Recettes d'origine (seed du 09/12, ~3/6/10 jours sans tenir compte du taux de dons). */
const RECIPES_V1 = {
  'noel-2026-pere-noel-pierre': [{ item: 'pierre', qty: 140 }, { item: 'gres', qty: 30 }, { item: 'charbon', qty: 10 }],
  'noel-2026-pere-noel-fer': [{ item: 'minerai_fer', qty: 70 }, { item: 'granite', qty: 30 }, { item: 'charbon', qty: 30 }],
  'noel-2026-pere-noel-or': [{ item: 'minerai_or', qty: 90 }, { item: 'rubis', qty: 10 }, { item: 'pierre', qty: 60 }],
};
const DONATION_RATES = { prudent: 0.4, central: 0.6, engage: 0.8 };
const EXCLUDE = id => /^coffre|^festif_|caisse/.test(id);

/** Simulation déterministe : renvoie le jour (décimal) d'achèvement de chaque monument, ou null au-delà de maxDays. */
function simulate(recipes, supplyPerDay, { maxDays = 60, step = 0.05 } = {}) {
  const need = Object.fromEntries(Object.entries(recipes).map(([slug, r]) => [slug, Object.fromEntries(r.map(x => [x.item, x.qty]))]));
  const done = {};
  for (let t = step; t <= maxDays + 1e-9; t += step) {
    for (const [item, perDay] of Object.entries(supplyPerDay)) {
      let left = perDay * step;
      for (let guard = 0; left > 1e-9 && guard < 5; guard++) {
        const takers = Object.keys(need).filter(s => !done[s] && (need[s][item] ?? 0) > 1e-9);
        if (!takers.length) break;
        const share = left / takers.length;
        left = 0;
        for (const s of takers) { const g = Math.min(share, need[s][item]); need[s][item] -= g; left += share - g; }
      }
    }
    for (const s of Object.keys(need)) if (!done[s] && Object.values(need[s]).every(v => v <= 1e-9)) done[s] = Number(t.toFixed(1));
    if (Object.keys(done).length === Object.keys(need).length) break;
  }
  return Object.fromEntries(Object.keys(recipes).map(s => [s, done[s] ?? null]));
}

function measure(file, nowMs) {
  const Database = require('better-sqlite3');
  const d = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const weeks = d.prepare(`SELECT s.id, s.name, s.start_at, s.end_at, s.status,
        COUNT(CASE WHEN r.manual_blocks + r.auto_blocks > 0 THEN 1 END) players, COALESCE(SUM(r.manual_blocks + r.auto_blocks), 0) blocks
        FROM seasons s LEFT JOIN season_rankings r ON r.season_id = s.id GROUP BY s.id ORDER BY s.id DESC LIMIT 3`).all()
      .map(w => {
        const start = Date.parse(w.start_at.replace(' ', 'T') + 'Z');
        const end = Date.parse(w.end_at.replace(' ', 'T') + 'Z') + 1000;
        const days = Math.max(0.5, (Math.min(end, nowMs) - start) / 86400e3);
        return { season: w.name, status: w.status, players: w.players, blocks: w.blocks, days: Number(days.toFixed(2)), blocksPerDay: Number((w.blocks / days).toFixed(1)) };
      });
    const per = {};
    for (const r of d.prepare("SELECT substr(stat, 8) id, SUM(value) n FROM badge_player_stats WHERE stat LIKE 'blocks:%' GROUP BY stat").all()) {
      if (!EXCLUDE(r.id)) per[r.id] = r.n;
    }
    const total = Object.values(per).reduce((a, b) => a + b, 0) || 1;
    const mix = Object.fromEntries(Object.entries(per).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Number((v / total).toFixed(4))]));
    return { weeks, mix, mixBlocks: total };
  } finally { d.close(); }
}

function scenarios(m) {
  const rates = m.weeks.map(w => w.blocksPerDay).sort((a, b) => a - b);
  const closed = m.weeks.filter(w => w.status !== 'active').map(w => w.blocksPerDay);
  const central = closed.length ? closed.reduce((a, b) => a + b, 0) / closed.length : rates[Math.floor(rates.length / 2)];
  return { bas: rates[0], central: Number(central.toFixed(1)), haut: rates[rates.length - 1] };
}

function run(file, { nowMs = Date.now() } = {}) {
  const m = measure(file, nowMs);
  const B = scenarios(m);
  const out = { measured: m, blocksPerDay: B, donationRates: DONATION_RATES, results: {} };
  for (const [label, recipes] of [['v1', RECIPES_V1], ['v2', RECIPES_V2]]) {
    out.results[label] = {};
    for (const [bk, b] of Object.entries(B)) {
      for (const [dk, delta] of Object.entries(DONATION_RATES)) {
        const supply = Object.fromEntries(Object.entries(m.mix).map(([k, p]) => [k, b * p * delta]));
        out.results[label][`${bk}/${dk}`] = simulate(recipes, supply);
      }
    }
  }
  return out;
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file || path.resolve(file).includes(path.join('server', 'data'))) {
    console.error('Usage : node tools/balance/monument-sim.js <copie.sqlite> [--now=ISO] (copie hors server/data)');
    process.exit(1);
  }
  const nowArg = process.argv.find(a => a.startsWith('--now='));
  console.log(JSON.stringify(run(file, { nowMs: nowArg ? Date.parse(nowArg.slice(6)) : Date.now() }), null, 2));
}
module.exports = { RECIPES_V1, RECIPES_V2, DONATION_RATES, simulate, measure, scenarios, run };
