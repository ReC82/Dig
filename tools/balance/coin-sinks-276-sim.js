#!/usr/bin/env node
/**
 * coin-sinks-276-sim.js — pièces gagnées, pièces inutilisées et temps d'accès aux niveaux avancés, avant/après #276.
 * Moteur de saisons de #49 (vrais blocs, vrais coûts), courbe et ×2 de #266, lots de coffres de #274. Aucune base de données.
 *
 * Chaque saison : le joueur paie d'abord ses améliorations de saison, puis les projets du village avec les pièces restantes (perdues au reset) et ses
 * matériaux (gardés). Ordre : le moins cher d'abord, dans l'ordre des niveaux. Une branche de Forge à la fois (168 h de forge par saison).
 * Hors modèle : ventes, runes, bombes, recharges de pioche, bois, planches, lingots, grottes, gemmes de l'Auto-Dig payées en pièces, saut de jours.
 *
 * Lancer : node tools/balance/coin-sinks-276-sim.js [--runs 12] [--seasons 6]        (environ une minute)
 */
'use strict';
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-coin-sinks-276-${process.pid}.sqlite`;
const path = require('path');
const root = (...p) => path.join(__dirname, '..', '..', ...p);
const sim = require(path.join(__dirname, 'economy-sim.js'));
const C = require(root('server', 'miningCurve')), V = require(root('server', 'village')), FR = require(root('server', 'forgeRecipes'));
const { STEPS } = require(root('server', 'advancedCosts'));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const RUNS = arg('runs', 12), SEASONS = arg('seasons', 6), B = sim.G.Blocks;
const f = (x, d = 0) => (x == null ? '—' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`);
const med = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };

const pools = new Map();
const poolOf = d => { if (!pools.has(d)) { const p = B._pool(d, 1), t = p.reduce((s, e) => s + e.w, 0); pools.set(d, p.map(e => ({ hpBase: e.type.hpBase, p: e.w / t }))); } return pools.get(d); };
const soft = ({ depth, hpType, hpRed }) => C.hpProposed(poolOf(depth), hpType.hpBase, depth, hpRed, C.PROPOSED);
const CHEST = { commun: [2.93, 1.05], rare: [4.5, 1.8], epique: [6.8, 3.15] };   // pierre, charbon par coffre (moyennes publiées #274)

const PROFILES = {
  'Nouveau (20 min, 4 j/7)': { ...sim.PROFILES.debutant },
  'Occasionnel (30 min/j)': { label: 'o', activeMin: 30, cps: 4, idleMin: 0, idleCheckMin: 10, sessions: 2, days: [0, 1, 2, 3, 4, 5, 6], ad: false, chests: 'none' },
  'Régulier (1 h/j, sans pub)': { ...sim.PROFILES.regulier, ad: false },
  'Régulier (1 h/j, bonus pub)': { ...sim.PROFILES.regulier },
};
/** Saisons d'un joueur : pièces gagnées et restantes, matériaux et profondeur. `now` = règles d'avant (sans #266 ni #274). */
function play(profile, now, seed) {
  const rules = { ...sim.currentRules(), fragmentShop: false, ...(now ? {} : { blockHp: soft }) }, mats = [];
  let s = null, bag = null;
  const seasons = sim.simulatePlayers({ profile, rules, runs: 1, seasons: SEASONS, seed, options: { onBlock: (t, d, at, hand, st) => {
    if (st !== s) { s = st; bag = {}; mats.push(bag); }
    if (t.isChest) { const c = now ? null : CHEST[t.rarityKey]; if (c) { bag.pierre = (bag.pierre || 0) + c[0]; bag.charbon = (bag.charbon || 0) + c[1]; } return; }
    const id = B.idOf(t); bag[id] = (bag[id] || 0) + (now ? 1 : C.yieldOf(id, d));
  } } })[0];
  return seasons.map((m, i) => ({ ...m, mats: mats[i] ?? {}, hours: (m.activeS + m.idleS) / 3600 }));
}

// ── Projets du village ───────────────────────────────────────────────────────────
const SKIP = new Set(['planche_bois', 'lingot_fer', 'bois']);   // ressources fabriquées ou d'expédition : hors modèle
const clean = r => ({ coins: r.coins, frags: r.fragments || 0, mats: Object.fromEntries(Object.entries(r.materials).filter(([k]) => !SKIP.has(k))) });
const cat = id => V.DEFAULT_CATALOG.find(c => c.id === id).recipe;
const levelsOf = (id, fresh) => V.DEFAULT_LEVELS[id].slice(1).map(r => clean((fresh && STEPS.find(s => s.type === id && s.level === r.level)?.after) || r.recipe));
const ADV = ['incubateur', 'fonderie', 'ferme', 'puits', 'maroquinerie', 'artisanat'];
/** Chaînes de projets : dans une chaîne, l'ordre est imposé. */
function chains(fresh) {
  const out = { depart: [V.START_271.land, V.START_271.house].map(clean) };
  for (const id of ADV) out[id] = [clean(cat(id)), ...levelsOf(id, fresh)];
  out.extensions = V.PROPOSED_PARCEL_COINS.map((coins, i) => ({ coins, frags: [0, 0, 0, 1, 1, 1, 2, 2][i], mats: { pierre: [20, 25, 20, 20, 25, 30, 35, 40][i] } }));
  out.maison = levelsOf('maison', fresh); out.sanctuaire = [clean(cat('sanctuaire')), ...levelsOf('sanctuaire', fresh)]; out.forge = [clean(cat('forge')), ...FR.BUILDING_TIERS.slice(1).map(r => clean(r.recipe))];
  for (const [m, rar] of [['pierre', 'commun'], ['charbon', 'commun'], ['granite', 'peu-commun']]) out[`+dégâts ${m}`] = FR.v3Table(m).map(l => {
    const mats = {}; for (const [k, q] of Object.entries(l.recipe.materials)) { const st = k.startsWith('affinite_') ? FR.v3Stone(m, rar).materials : { [k]: 1 }; for (const [x, n] of Object.entries(st)) mats[x] = (mats[x] || 0) + n * q; }
    return { coins: l.recipe.coins, frags: l.recipe.fragments, mats, forgeH: l.durationSec / 3600 };
  });
  return out;
}
function build(seasons, fresh) {
  const todo = chains(fresh), stock = {}, done = Object.fromEntries(Object.keys(todo).map(k => [k, []])), res = []; let frags = 0;
  seasons.forEach((m, i) => {
    let coins = m.coinsEnd, forgeH = 168, spent = 0; frags += m.fragsEarned * 0.5;   // l'autre moitié va aux reliques
    for (const [k, q] of Object.entries(m.mats)) stock[k] = (stock[k] || 0) + q;
    let why = {};
    for (;;) {
      const heads = Object.entries(todo).filter(([k, l]) => l[done[k].length] && (k === 'depart' || done.depart.length === 2)).map(([k, l]) => [k, l[done[k].length]]).sort((a, b) => a[1].coins - b[1].coins);
      const lack = p => [p.coins > coins && 'pièces', p.frags > frags && 'fragments', (p.forgeH || 0) > forgeH && 'temps de forge', ...Object.entries(p.mats).map(([k, q]) => q > (stock[k] || 0) && k)].filter(Boolean);
      const go = heads.find(([, p]) => !lack(p).length);
      if (!go) { why = {}; for (const [, p] of heads) for (const x of lack(p)) why[x] = (why[x] || 0) + 1; break; }
      const [k, p] = go; coins -= p.coins; spent += p.coins; frags -= p.frags; forgeH -= p.forgeH || 0; for (const [x, q] of Object.entries(p.mats)) stock[x] -= q; done[k].push(i + 1);
    }
    res.push({ spent, left: coins, why });
  });
  const adv = ADV.map(k => done[k][todo[k].length - 1] ?? Infinity);
  return { res, house: done.depart[1] ?? null, allAdv: Math.max(...adv), advDone: ADV.reduce((n, k) => n + Math.max(0, done[k].length - 1), 0), forge: Object.keys(todo).filter(k => k.startsWith('+')).reduce((n, k) => n + done[k].length, 0) };
}

if (require.main === module) {
  const sum = (fresh, key) => STEPS.reduce((n, s) => n + (key ? (fresh ? s.after : s.before).materials[key] || 0 : (fresh ? s.after : s.before).coins), 0);
  console.log(`# Débouchés en pièces (#276) : ${RUNS} joueurs par case, ${SEASONS} saisons, médianes\n\nLes ${STEPS.length} niveaux modifiés, total : ${f(sum(false))} → ${f(sum(true))} pièces ; pierre ${sum(false, 'pierre')} → ${sum(true, 'pierre')} ; charbon ${sum(false, 'charbon')} → ${sum(true, 'charbon')} ; granite ${sum(false, 'granite')} → ${sum(true, 'granite')} ; fer ${sum(false, 'minerai_fer')} → ${sum(true, 'minerai_fer')}.`);
  const data = Object.fromEntries(Object.entries(PROFILES).map(([n, p]) => [n, [true, false].map(now => Array.from({ length: RUNS }, (_, r) => play(p, now, 2760 + r)))]));
  const at = [0, SEASONS - 1];
  console.log('\n## 1. Pièces et matériaux par saison (avant #266/#274 → après)');
  table(['Joueur', 'Saison', 'Profondeur', 'Gagnées (k)', 'Par heure (k)', 'Libres après améliorations (k)', 'Pierre', 'Charbon', 'Pierre par heure'], Object.entries(data).flatMap(([n, d]) => at.map(i => [n, i + 1, ...[m => m.maxDepth, m => m.coinsEarned / 1000, m => m.coinsEarned / 1000 / m.hours, m => m.coinsEnd / 1000, m => m.mats.pierre || 0, m => m.mats.charbon || 0, m => (m.mats.pierre || 0) / m.hours].map(g => d.map(l => f(med(l.map(s => g(s[i]))))).join(' → '))])));
  console.log('\n## 2. Village, avec les gains d\'après #266/#274 (anciens coûts → nouveaux)');
  table(['Joueur', 'Maison (saison)', 'Niveaux 2–5 finis, fin saison 1', `Niveaux 2–5 finis, fin saison ${SEASONS} (sur 20)`, 'Tout au maximum (saison)', `+dégâts de Forge, saison ${SEASONS} (sur 15)`, `Dépensées au village, ${SEASONS} saisons (M)`, `Inutilisées, ${SEASONS} saisons (M)`], Object.entries(data).map(([n, d]) => {
    const two = [false, true].map(fr => d[1].map(s => build(s, fr))), first = [false, true].map(fr => d[1].map(s => build(s.slice(0, 1), fr)));
    const p = (g, dec = 0) => two.map(l => { const x = med(l.map(g)); return Number.isFinite(x) ? f(x, dec) : '—'; }).join(' → ');
    return [n, p(r => r.house ?? Infinity), first.map(l => f(med(l.map(r => r.advDone)))).join(' → '), p(r => r.advDone), p(r => r.allAdv), p(r => r.forge), p(r => r.res.reduce((a, x) => a + x.spent, 0) / 1e6, 1), p(r => r.res.reduce((a, x) => a + x.left, 0) / 1e6, 1)];
  }));
  console.log('\n## 3. Ce qui bloque les projets encore à faire (nouveaux coûts, part des joueurs simulés touchés)');
  table(['Joueur', 'Fin saison 1', `Fin saison ${SEASONS}`], Object.entries(data).map(([n, d]) => [n, ...at.map(i => { const c = {}; for (const s of d[1]) for (const k of Object.keys(build(s, true).res[i].why)) c[k] = (c[k] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${f(100 * x / RUNS)} %`).join(', ') || 'rien'; })]));
}
module.exports = { chains, build, play, PROFILES };
