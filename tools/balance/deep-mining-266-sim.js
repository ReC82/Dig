#!/usr/bin/env node
/**
 * deep-mining-266-sim.js — minage profond : fréquence des légendaires, dispersion des PV et courbes candidates (#266).
 * Vrai tirage du jeu (Blocks.spawn), catalogue publié (poids identiques de la v3 à la v8), moteur de saisons de #49 (economy-sim.js). Aucune base.
 *
 * Lancer : node tools/balance/deep-mining-266-sim.js [--draws 100000] [--runs 40]        (environ une minute)
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-session-266-sim-${process.pid}.sqlite`;
const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));
const C = require(path.join(__dirname, '..', '..', 'server', 'miningCurve'));
const { G } = sim, B = G.Blocks;
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const LEG = new Set(['emeraude', 'diamant', 'fer_meteorique', 'cristal_ancien']), USUAL = new Set([...C.YIELD_IDS, 'terre_meuble', 'argile', 'obsidienne', 'quartz']);
const f = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d }));
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`);
const poolOf = (() => { const m = new Map(); return d => { if (!m.has(d)) { const p = B._pool(d, 1), t = p.reduce((s, e) => s + e.w, 0); m.set(d, p.map(e => ({ hpBase: e.type.hpBase, p: e.w / t, type: e.type }))); } return m.get(d); }; })();

// ── Scénarios ────────────────────────────────────────────────────────────────
const cfg = o => ({ ...C.PROPOSED, ...o });
const viaA = c => ({ c, hp: ({ depth, hpType, hpRed }) => C.hpProposed(poolOf(depth), hpType.hpBase, depth, hpRed, c) });
/** B : plafond de résistance des matériaux usuels (30 de base), calibré pour garder la moyenne à Chance 0. */
const capB = (() => { const m = new Map(); return (d, cap) => { if (!m.has(d)) { const u = poolOf(d).filter(e => USUAL.has(B.idOf(e.type))).reduce((s, e) => s + e.p, 0); const mean = poolOf(d).reduce((s, e) => s + e.p * e.hpBase, 0), cm = poolOf(d).reduce((s, e) => s + e.p * Math.min(cap, e.hpBase), 0); m.set(d, mean / (u * cm + (1 - u) * mean)); } return m.get(d); }; })();
const S = {
  'Actuel': { hp: ({ depth, hpType, hpRed }) => C.hpNow(hpType.hpBase, depth, hpRed) },
  'Pente 0,04 seule': viaA(cfg({ gamma: 1, slope: 0.04 })),
  'Écart resserré seul': viaA(cfg({ slope: 0.12 })),
  'A 0,08': viaA(cfg({ slope: 0.08 })),
  'A 0,06': viaA(cfg({ slope: 0.06 })),
  'A 0,04': viaA(cfg({ slope: 0.04 })),
  'B plafond + 0,06': { hp: ({ depth, hpType, type, hpRed }) => Math.ceil((depth < 100 ? hpType.hpBase : (USUAL.has(B.idOf(type)) ? Math.min(30, hpType.hpBase) : hpType.hpBase) * capB(depth, 30)) * C.scaleOf(depth, cfg({ slope: 0.06 })) * (1 - hpRed)) },
};
// ── Équipements figés ────────────────────────────────────────────────────────
const P = {
  'Casual (pioche 9)': { dmg: 9, auto: 2, red: 0, cps: 4, luck: 4 },
  'Pioche max, 1re saison': { dmg: 15, auto: 6, red: 0, cps: 5.5, luck: 12 },
  'Ancien (23,6 dégâts)': { dmg: 23.58, auto: 8, red: 0.1, cps: 5.5, luck: 12, lens: 0.4 },
  'Reliques max + Forge': { dmg: 31, auto: 20, red: 0.5, cps: 5.5, luck: 12, lens: 1.3 },
  'Auto-Dig seul': { dmg: 0, auto: 8, red: 0.1, cps: 0, luck: 12, lens: 0.4 },
};
const hitsOf = (hp, e) => Math.max(1, Math.ceil(hp / (e.dmg + e.auto / e.cps)));
const secs = (hp, e) => (e.cps ? hitsOf(hp, e) / e.cps : Math.ceil(hp / e.auto)) + 0.35;
/** Espérances exactes (nature × résistance, tirages séparés) à équipement figé. */
function exact(sc, e, depth, luck = e.luck) {
  G.GameState.relicBonuses = { luckPct: e.lens || 0 };
  const odds = B.blockOdds(depth, luck); let s = 0, leg = 0, usual = 0, coins = 0; const dist = [];
  for (const o of odds) {
    const id = B.idOf(o.type); if (LEG.has(id)) leg += o.p; if (C.YIELD_IDS.includes(id)) usual += o.p; coins += o.p * o.type.reward * (1 + (depth - 1) * 0.05);
    for (const h of poolOf(depth)) { const hp = sc.hp({ depth, hpType: h.type, type: o.type, hpRed: e.red }); s += o.p * h.p * secs(hp, e); dist.push([hp, o.p * h.p]); }
  }
  dist.sort((a, b) => a[0] - b[0]);
  const q = x => { let c = 0; for (const [hp, p] of dist) { c += p; if (c >= x - 1e-12) return hp; } return dist[dist.length - 1][0]; };
  const n = 3600 / s; return { mh: n, leg, legH: n * leg, usualH: n * usual, coinsH: n * coins, q, min: dist[0][0], max: dist[dist.length - 1][0] };
}

const DEPTHS = [100, 250, 350, 500, 530, 700, 900, 1200, 2000], old = P['Ancien (23,6 dégâts)'];
console.log(`## 1. Légendaires par bloc tiré (${f(arg('draws', 100000))} tirages de Blocks.spawn par case, ± IC 95 % ; entre parenthèses, valeur exacte)`);
table(['Profondeur', 'Chance 0', 'Chance 6', 'Chance 12', 'Chance 12 + Lentille 2', 'Chance 12 + Lentille 5'], DEPTHS.map(d => [`${d} m`, ...[[0, 0], [6, 0], [12, 0], [12, 0.4], [12, 1.3]].map(([luck, lens]) => {
  G.GameState.relicBonuses = { luckPct: lens }; G.GameState.upgrades.luck = luck; G.GameState.blockSeed = 266; G.GameState.blockSeq = 0;
  const n = arg('draws', 100000); let k = 0; for (let i = 0; i < n; i++) if (LEG.has(B.idOf(B.spawn(d).type))) k++;
  const p = k / n; return `${f(100 * p, 2)} ± ${f(196 * Math.sqrt(p * (1 - p) / n), 2)} % (${f(100 * exact(S.Actuel, { ...old, lens }, d, luck).leg, 2)})`;
})]));

console.log('\n## 2. PV d\'un bloc, identiques pour TOUS les matériaux (tirage séparé), sans relique ; coups de l\'ancien joueur');
for (const n of ['Actuel', 'A 0,06']) { console.log(`\n**${n}**`); table(['Profondeur', 'Min', 'P10', 'Médiane', 'P90', 'P99', 'Max', 'Coups médiane / P90 / max'], [20, 100, ...DEPTHS.slice(1)].map(d => { const x = exact(S[n], { ...old, red: 0 }, d), y = exact(S[n], old, d); return [`${d} m`, f(x.min), f(x.q(0.1)), f(x.q(0.5)), f(x.q(0.9)), f(x.q(0.99)), f(x.max), [y.q(0.5), y.q(0.9), y.max].map(h => f(hitsOf(h, old))).join(' / ')]; })); }

console.log('\n## 3. Mètres par heure active à équipement figé');
for (const [pn, e] of Object.entries(P)) { console.log(`\n**${pn}**`); table(['Scénario', ...DEPTHS.map(d => `${d} m`)], Object.entries(S).map(([n, sc]) => [n, ...DEPTHS.map(d => f(exact(sc, e, d).mh))])); }

console.log('\n## 4. Neutralité de la Chance : m/h à Chance 12 par rapport à Chance 0 (ancien joueur)');
table(['Scénario', ...DEPTHS.map(d => `${d} m`)], Object.entries(S).map(([n, sc]) => [n, ...DEPTHS.map(d => { const r = exact(sc, old, d, 12).mh / exact(sc, old, d, 0).mh - 1; return `${r >= 0 ? '+' : ''}${f(100 * r, 1)} %`; })]));

console.log('\n## 5. Par heure active, ancien joueur : légendaires · pièces de base (k) · matériaux de base (sans rendement → avec ×2 dès 250 m)');
table(['Scénario', ...[250, 500, 700, 900].map(d => `${d} m`)], ['Actuel', 'Écart resserré seul', 'A 0,08', 'A 0,06', 'A 0,04'].map(n => [n, ...[250, 500, 700, 900].map(d => { const x = exact(S[n], old, d); return `${f(x.legH, 1)} · ${f(x.coinsH / 1000, 0)} · ${f(x.usualH)} → ${f(x.usualH * C.yieldOf('pierre', d))}`; })]));

const runs = arg('runs', 40);
console.log(`\n## 6. Saison complète de 7 jours (${runs} joueurs par case, médiane P10–P90) : profondeur · pièces gagnées (M) · gemmes`);
const med = (l, g) => { const d = sim.describe(l.map(g)); return d; };
const LONG = { casual: { label: 'Casual (30 min/j)', activeMin: 30, cps: 5, idleMin: 0, idleCheckMin: 10, sessions: 3, days: [0, 1, 2, 3, 4, 5, 6], ad: false, chests: 'none' }, regulier: { ...sim.PROFILES.regulier }, assidu: { ...sim.PROFILES.assidu, chests: 'none' }, auto: { ...sim.PROFILES.auto } };
for (const [id, profile] of Object.entries(LONG)) for (const seasons of id === 'regulier' || id === 'casual' ? [1, 6] : [1]) {
  console.log(`\n**${profile.label} — ${seasons === 1 ? 'première saison' : `${seasons}e saison (reliques gardées)`}**`);
  let ref = null;
  table(['Scénario', 'Profondeur', 'Écart', 'Pièces (M)', 'Gemmes', 'Légendaires'], ['Actuel', 'Écart resserré seul', 'A 0,08', 'A 0,06', 'A 0,04'].map(n => {
    const rules = { ...sim.currentRules(), fragmentShop: false, blockHp: S[n].hp }, legs = [];
    const l = Array.from({ length: runs }, (_, r) => { let k = 0, s = 0; const res = sim.simulatePlayers({ profile, rules, runs: 1, seasons, seed: 2660 + r, options: { onBlock: (t, d, at, hand, st) => { if (st !== s) { s = st; k = 0; } if (LEG.has(B.idOf(t))) k++; } } })[0]; legs.push(k); return res[seasons - 1]; });
    const d = med(l, m => m.maxDepth); ref ??= d.p50;
    return [n, `${f(d.p50)} (${f(d.p10)}–${f(d.p90)})`, `${d.p50 >= ref ? '+' : ''}${f(100 * (d.p50 / ref - 1))} %`, f(med(l, m => m.coinsEarned).p50 / 1e6, 1), f(med(l, m => m.gemsEarned).p50), f(sim.describe(legs).p50)];
  }));
}
