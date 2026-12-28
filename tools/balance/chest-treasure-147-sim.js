#!/usr/bin/env node
'use strict';
/**
 * chest-treasure-147-sim.js — barème de l'amélioration « Trésors » (#147, GO du propriétaire du 28/12/2026).
 * Étude en lecture seule : aucune base n'est ouverte, aucune valeur du jeu n'est modifiée.
 *
 * Un bloc détruit = un mètre : une saison menée à D mètres, c'est D blocs, donc ≈ 9 % × D coffres. Le gain d'un multiplicateur ne
 * dépend que de la profondeur atteinte, pas des clics. Chaque profil descend de 1 m à D avec le vrai tirage des blocs
 * (Blocks.blockOdds, tables des coffres publiées) et achète, dès qu'il le peut, l'amélioration la moins chère (Pioche, Sac, Chance,
 * Auto-Dig en pièces, puis Trésors). Boosts ×2/×3, bonus du jour, souvenirs et gains hors ligne NON comptés : ils n'augmentent
 * que les pièces des blocs, donc la part réelle des coffres est plus faible que celle affichée ici.
 *
 * Lancer : node tools/balance/chest-treasure-147-sim.js [--runs 300]
 */
const os = require('os');
const path = require('path');
process.env.DB_FILE = process.env.DB_FILE || path.join(os.tmpdir(), `dig-chest-treasure-147-${process.pid}.sqlite`);
const sim = require('./economy-sim');
const { PROD_MINED } = require('./rebalance-129-sim');
const G = sim.G;
const treasure = () => G.Balance.TREASURE;   // barème intégré au jeu (public/js/balance.js), version 1 du panel

const AUTODIG_COINS = [800, 3000, 100_000, 300_000, 800_000, 2_000_000];   // barème D #129, tout payé en pièces
const PROFILES = [
  { id: 'casual', label: 'Occasionnel (sans relique)', heart: 0, luckPct: 0 },
  { id: 'assidu', label: 'Assidu (Cœur d\'or 2)', heart: 2, luckPct: 0 },
  { id: 'max',    label: 'Maximum (toutes reliques)', heart: 99, luckPct: 0.1 },
];
const DEPTHS = [50, 100, 200, 400, 600, 1000];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const heartPct = lvl => { const v = G.Relics.DEFS.find(d => d.id === 'golden_heart').bonus.values; return lvl ? v[Math.min(lvl, v.length) - 1] : 0; };
const pick = (list, w, r) => { let x = r * list.reduce((s, e) => s + w(e), 0); for (const e of list) { x -= w(e); if (x <= 0) return e; } return list[list.length - 1]; };

/** Une saison de 1 m à `maxDepth`. `scale` = null : sans Trésors. */
function season(profile, maxDepth, scale, random, odds) {
  const B = G.Balance, coinsMult = 1 + heartPct(profile.heart);
  const s = { coins: 0, pick: 1, luck: 0, bag: 0, auto: 0, tr: 0, blocks: 0, chests: 0, spent: 0, opened: 0, buys: [] };
  for (let d = 1; d <= maxDepth; d++) {
    const type = pick(odds(d, s.luck, profile.luckPct), e => e.p, random()).type;
    if (type.isChest) {
      const row = pick(PROD_MINED[type.rarityKey], e => e.weight, random());
      s.opened++;
      if (row.type === 'coins') {
        const base = row.min + Math.floor(random() * (row.max - row.min + 1));
        const gain = base * (s.tr ? scale.mults[s.tr - 1] : 1);
        s.coins += gain; s.chests += gain;
      }
    } else {
      const v = Math.ceil(Math.ceil(type.reward * (1 + (d - 1) * 0.05)) * (1 + s.bag * 0.3) * coinsMult);
      s.coins += v; s.blocks += v;
    }
    for (;;) {
      const offers = [['pick', B.PICKAXE[s.pick - 1]], ['luck', B.LUCK[s.luck]], ['bag', B.BAG[s.bag]], ['auto', AUTODIG_COINS[s.auto]]];
      if (scale && s.tr < scale.mults.length && d + 1 >= scale.depths[s.tr]) offers.push(['tr', scale.costs[s.tr]]);
      const best = offers.filter(o => o[1] !== undefined && o[1] <= s.coins).sort((a, b) => a[1] - b[1])[0];
      if (!best) break;
      s.coins -= best[1]; s[best[0]]++;
      if (best[0] === 'tr') { s.spent += best[1]; s.buys.push(d + 1); }
    }
  }
  return s;
}

function compare(profile, depth, { scale = treasure(), runs = 300, seed = 147 } = {}) {
  const cache = new Map();
  const odds = (d, luck, luckPct) => {
    const k = d * 100 + luck;
    if (!cache.has(k)) { G.GameState.relicBonuses = { luckPct }; cache.set(k, G.Blocks.blockOdds(d, luck)); }
    return cache.get(k);
  };
  const acc = { base: 0, with: 0, spent: 0, chests: 0, plain: 0, opened: 0, level: 0 };
  for (let i = 0; i < runs; i++) {
    const a = season(profile, depth, null, rng(seed + i), odds);
    const b = season(profile, depth, scale, rng(seed + i), odds);
    acc.base += a.blocks + a.chests; acc.plain += a.chests;
    // Pièces des blocs à profil comparable (mêmes achats ordinaires) : seul l'écart des coffres est attribué à Trésors
    acc.with += b.chests - a.chests; acc.spent += b.spent; acc.chests += b.chests; acc.opened += b.opened; acc.level += b.tr;
  }
  for (const k of Object.keys(acc)) acc[k] /= runs;
  return { ...acc, gross: acc.with / acc.base, net: (acc.with - acc.spent) / acc.base };
}

/** Pièces attendues par bloc à cette profondeur : blocs ordinaires, coffres au tirage de base. */
function perBlock(depth, { luck = 12, bag = 12, heart = 0 } = {}) {
  G.GameState.relicBonuses = { luckPct: 0 };
  let blocks = 0, chests = 0, pChest = 0;
  for (const { type, p } of G.Blocks.blockOdds(depth, luck)) {
    if (!type.isChest) { blocks += p * type.reward * (1 + (depth - 1) * 0.05) * (1 + bag * 0.3) * (1 + heartPct(heart)); continue; }
    const t = PROD_MINED[type.rarityKey], total = t.reduce((s, r) => s + r.weight, 0);
    pChest += p;
    chests += p * t.reduce((s, r) => s + (r.type === 'coins' ? r.weight * (r.min + r.max) / 2 : 0), 0) / total;
  }
  return { blocks, chests, pChest };
}

module.exports = { PROFILES, DEPTHS, compare, perBlock, season };

if (require.main === module) {
  const i = process.argv.indexOf('--runs');
  const runs = i >= 0 ? Number(process.argv[i + 1]) : 300;
  const T = treasure(), n = v => Math.round(v).toLocaleString('fr-FR'), pc = v => `${(v * 100).toFixed(1).replace('.', ',')} %`;
  console.log('## Barème et retour sur achat\n\n| Niveau | Multiplicateur | Dès | Coût | Gain/bloc du palier | Rentabilisé en (blocs ≈ coffres) | Part des coffres au palier |\n|---|---|---|---|---|---|---|');
  T.mults.forEach((m, k) => {
    const d = T.depths[k], lv = Math.min(12, Math.round(d / 16)), b = perBlock(d, { luck: lv, bag: lv }), step = b.chests * (m - (k ? T.mults[k - 1] : 1));
    console.log(`| ${k + 1} | ×${m} | ${d} m | ${n(T.costs[k])} | ${n(step)} | ${n(T.costs[k] / step)} ≈ ${n(T.costs[k] / step * b.pChest)} | ${pc(b.chests * m / b.blocks)} |`);
  });
  for (const p of PROFILES) {
    console.log(`\n## ${p.label}\n\n| Saison menée à | Pièces sans Trésors | Coffres ouverts | Pièces des coffres : avant → après | Coût des niveaux | Gain brut | Gain net du coût | Niveau atteint |\n|---|---|---|---|---|---|---|---|`);
    for (const d of DEPTHS) { const r = compare(p, d, { runs }); console.log(`| ${d} m | ${n(r.base)} | ${n(r.opened)} | ${n(r.plain)} → ${n(r.chests)} | ${n(r.spent)} | +${pc(r.gross)} | ${pc(r.net)} | ${r.level.toFixed(1).replace('.', ',')} |`); }
  }
  try { require('fs').rmSync(process.env.DB_FILE, { force: true }); } catch (_) { /* rien à supprimer */ }
}
