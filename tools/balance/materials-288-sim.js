#!/usr/bin/env node
'use strict';
/**
 * materials-288-sim.js — production et besoins en matériaux de base, avant/après #288. Joueurs simulés de #276 (vrais blocs, PV de #266, coffres de #274).
 * Une seule simulation du minage par joueur : le rendement par bloc ne change ni les PV, ni les pièces, ni la profondeur, il est donc appliqué après coup.
 * Hors modèle : récoltes des Diglings, Auto-Dig hors ligne au-delà du profil, runes, ventes, Rendement de Forge. Lingot = 3 fer + 1 charbon ; planches et bois comptés à part.
 *
 *   node tools/balance/materials-288-sim.js [--runs 8] [--seasons 6]        (environ une minute)
 */
process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-materials-288-${process.pid}.sqlite`;
const path = require('path');
const root = (...p) => path.join(__dirname, '..', '..', ...p);
const sim = require('./economy-sim'), { PROFILES, chains } = require('./coin-sinks-276-sim');
const C = require(root('server', 'miningCurve')), V = require(root('server', 'village')), P = require(root('server', 'villageParcels'));
const S = require(root('server', 'materialBalance'));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const RUNS = arg('runs', 8), SEASONS = arg('seasons', 6), B = sim.G.Blocks;
const MATS = ['pierre', 'charbon', 'gres', 'granite', 'minerai_fer', 'argile', 'minerai_or', 'quartz', 'obsidienne', 'minerai_argent'];
const f = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const med = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`);

const pools = new Map();
const poolOf = d => { if (!pools.has(d)) { const p = B._pool(d, 1), t = p.reduce((s, e) => s + e.w, 0); pools.set(d, p.map(e => ({ hpBase: e.type.hpBase, p: e.w / t }))); } return pools.get(d); };
const soft = ({ depth, hpType, hpRed }) => C.hpProposed(poolOf(depth), hpType.hpBase, depth, hpRed, C.PROPOSED);
const CHEST = { commun: [2.93, 1.05], rare: [4.5, 1.8], epique: [6.8, 3.15] };

/** Rendements comparés : (matériau, profondeur) → unités par bloc. */
const BASE = new Set(C.YIELD_IDS), steps = l => (id, d) => (BASE.has(id) ? l.reduce((q, [from, n]) => (d >= from ? n : q), 1) : 1);
const YIELDS = { today: steps([]), jan04: steps([[250, 2]]), new: (id, d) => S.unitsOf(S.DEEP_YIELDS, id, d) };

/** Saisons d'un joueur : blocs par matériau et tranche de 50 m, coffres, pièces, heures. */
function play(profile, isSoft, seed) {
  const rules = { ...sim.currentRules(), fragmentShop: false, ...(isSoft ? { blockHp: soft } : {}) }, logs = [];
  let s = null, log = null;
  const seasons = sim.simulatePlayers({ profile, rules, runs: 1, seasons: SEASONS, seed, options: { onBlock: (t, d, at, hand, st) => {
    if (st !== s) { s = st; log = { blocks: {}, chest: [0, 0] }; logs.push(log); }
    if (t.isChest) { const c = CHEST[t.rarityKey]; if (c) { log.chest[0] += c[0]; log.chest[1] += c[1]; } return; }
    const k = `${B.idOf(t)}@${Math.floor(d / 50) * 50}`; log.blocks[k] = (log.blocks[k] || 0) + 1;
  } } })[0];
  return seasons.map((m, i) => ({ depth: m.maxDepth, coins: m.coinsEarned, free: m.coinsEnd, frags: m.fragsEarned, hours: (m.activeS + m.idleS) / 3600, ...(logs[i] || { blocks: {}, chest: [0, 0] }) }));
}
function matsOf(season, y) {
  const out = { pierre: season.chest[0], charbon: season.chest[1] };
  for (const [k, n] of Object.entries(season.blocks)) { const [id, d] = k.split('@'); out[id] = (out[id] || 0) + n * y(id, Number(d)); }
  return out;
}

// ── Besoins ──────────────────────────────────────────────────────────────────────
const raw = m => { const o = { ...m }; if (o.lingot_fer) { o.minerai_fer = (o.minerai_fer || 0) + 3 * o.lingot_fer; o.charbon = (o.charbon || 0) + o.lingot_fer; } delete o.lingot_fer; delete o.planche_bois; delete o.bois; return o; };
/** Tous les projets du village, dans l'ordre de chaque chaîne. `fresh` = barème de #288. */
function projects(fresh) {
  const all = chains(true), ranks = fresh ? S.RANKS_288 : [...P.RANKS_199, ...P.RANKS_258], houses = [V.DEFAULT_LEVELS.maison[1], ...V.HOUSE_LEVELS_258];
  if (fresh) for (const s of S.LEVEL_STEPS.filter(x => x.type !== 'maison')) all[s.type][s.level - 1] = { ...all[s.type][s.level - 1], mats: raw(s.after) };
  if (fresh) for (const s of S.BUILD_STEPS) all[s.type][0] = { ...all[s.type][0], mats: raw(s.after) };
  const coins = [...V.PROPOSED_PARCEL_COINS, ...Array(4).fill(V.PROPOSED_PARCEL_COINS.at(-1)), ...P.COINS_258], fr = V.PROPOSED_PARCEL_FRAGMENTS;
  delete all.extensions; delete all.maison;
  for (const c of V.DEFAULT_CATALOG) if (c.recipe && !all[c.id] && !['maison', 'forge', 'sanctuaire'].includes(c.id) && Object.keys(c.recipe.materials || {}).length) all[c.id] = [{ coins: c.recipe.coins, frags: 0, mats: raw(c.recipe.materials) }];
  all.terrain = [];
  for (let lv = 1, i = 0; lv <= 10; lv++) {
    for (; i < ranks.length && ranks[i].houseLevel <= lv; i++) all.terrain.push({ rank: i + 1, coins: coins[i], frags: fr[i] ?? fr.at(-1), mats: raw(ranks[i].materials) });
    if (lv < 10) { const r = houses[lv - 1].recipe; all.terrain.push({ house: lv + 1, coins: r.coins, frags: 0, mats: raw((fresh && S.LEVEL_STEPS.find(x => x.type === 'maison' && x.level === lv + 1)?.after) || r.materials) }); }
  }
  return all;
}
/** Joueur qui développe tout ce qu'il peut, le moins cher d'abord ; rend l'avancement, le surplus et ce qui bloque, saison par saison. */
function build(seasons, y, fresh) {
  const todo = projects(fresh), done = Object.fromEntries(Object.keys(todo).map(k => [k, 0])), stock = {}, out = []; let frags = 0;
  for (const s of seasons) {
    let coins = s.free, forgeH = 168, spent = 0; frags += s.frags * 0.5; const got = matsOf(s, y), use = {};
    for (const [k, q] of Object.entries(got)) stock[k] = (stock[k] || 0) + q;
    const heads = () => Object.entries(todo).filter(([k, l]) => l[done[k]] && (k === 'depart' || done.depart === 2)).map(([k, l]) => [k, l[done[k]]]).sort((a, b) => a[1].coins - b[1].coins);
    const lack = p => [p.coins > coins && 'pièces', p.frags > frags && 'fragments', (p.forgeH || 0) > forgeH && 'temps', ...Object.entries(p.mats).map(([k, q]) => q > (stock[k] || 0) && k)].filter(Boolean);
    for (;;) {
      const go = heads().find(([, p]) => !lack(p).length); if (!go) break;
      const [k, p] = go; done[k]++; coins -= p.coins; spent += p.coins; frags -= p.frags; forgeH -= p.forgeH || 0;
      for (const [m, q] of Object.entries(p.mats)) { stock[m] -= q; use[m] = (use[m] || 0) + q; }
    }
    // Surplus vendable : le stock au-delà du prochain chantier de CHAQUE bâtiment, tous réservés à la fois
    const keep = {}; for (const [k, l] of Object.entries(todo)) for (const p of l.slice(done[k], done[k] + 1)) for (const [m, q] of Object.entries(p.mats)) keep[m] = (keep[m] || 0) + q;
    const why = {}; for (const [, p] of heads()) for (const w of lack(p)) why[w] = (why[w] || 0) + 1;
    out.push({ got, use, stock: { ...stock }, extra: Object.fromEntries(MATS.map(m => [m, Math.max(0, (stock[m] || 0) - (keep[m] || 0))])), coins, spent, why,
      parcels: 1 + todo.terrain.slice(0, done.terrain).filter(p => p.rank).length, house: 1 + todo.terrain.slice(0, done.terrain).filter(p => p.house).length, n: Object.values(done).reduce((a, b) => a + b, 0) });
  }
  return out;
}

if (require.main === module) {
  const need = fresh => { const t = {}; for (const l of Object.values(projects(fresh))) for (const p of l) for (const [m, q] of Object.entries(p.mats)) t[m] = (t[m] || 0) + q; return t; };
  const [n0, n1] = [need(false), need(true)];
  console.log(`# Matériaux (#288) : ${RUNS} joueurs par case, ${SEASONS} saisons, médianes\n\n## 1. Besoins de tout le village (équivalent brut)`);
  table(['Matériau', 'Avant', 'Après'], MATS.map(m => [m, f(n0[m] || 0), f(n1[m] || 0)]));
  const data = {}; for (const [n, p] of Object.entries(PROFILES)) data[n] = { hard: Array.from({ length: RUNS }, (_, r) => play(p, false, 2880 + r)), soft: Array.from({ length: RUNS }, (_, r) => play(p, true, 2880 + r)) };
  const SC = [['Aujourd\'hui', 'hard', 'today', false], ['04/01', 'soft', 'jan04', false], ['04/01 + coûts #288', 'soft', 'jan04', true], ['#288 complet', 'soft', 'new', true]];
  console.log('\n## 2. Matériaux gagnés par saison : aujourd\'hui → 04/01 → #288 complet');
  table(['Joueur', 'Saison', 'Profondeur', ...MATS.slice(0, 5), 'Pierre par heure'], Object.entries(data).flatMap(([n, d]) => [0, 1, SEASONS - 1].map(i => [n, i + 1, `${f(med(d.hard.map(s => s[i].depth)))} → ${f(med(d.soft.map(s => s[i].depth)))}`,
    ...[...MATS.slice(0, 5), null].map(m => [SC[0], SC[1], SC[3]].map(([, k, y]) => f(med(d[k].map(s => { const g = matsOf(s[i], YIELDS[y]); return m ? g[m] || 0 : g.pierre / s[i].hours; })))).join(' → '))])));
  console.log('\n## 3. Développement du village et surplus');
  table(['Joueur', 'Barème', ...[1, 2, 3, SEASONS].map(i => `Parcelles / maison, s${i}`), 'Chantiers, s3', `Surplus pierre s3 / s${SEASONS}`, 'Surplus charbon', 'Surplus grès', 'Surplus granite', 'Surplus fer', `Pièces dépensées en ${SEASONS} s. (M)`, 'Bloqué par, s3'], Object.entries(data).flatMap(([n, d]) => SC.map(([label, k, y, fresh]) => {
    const r = d[k].map(s => build(s, YIELDS[y], fresh)), at = (i, g) => med(r.map(x => g(x[i]))), why = {};
    for (const x of r) for (const w of Object.keys(x[2].why)) why[w] = (why[w] || 0) + 1;
    return [n, label, ...[0, 1, 2, SEASONS - 1].map(i => `${at(i, x => x.parcels)} / ${at(i, x => x.house)}`), at(2, x => x.n), ...['pierre', 'charbon', 'gres', 'granite', 'minerai_fer'].map(m => `${f(at(2, x => x.extra[m]))} / ${f(at(SEASONS - 1, x => x.extra[m]))}`),
      f(med(r.map(x => x.reduce((a, z) => a + z.spent, 0))) / 1e6, 1), Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w, c]) => `${w} ${Math.round(100 * c / RUNS)} %`).join(', ')];
  })));
}
module.exports = { play, matsOf, build, projects, raw, YIELDS };
