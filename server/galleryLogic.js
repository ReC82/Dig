'use strict';
/**
 * galleryLogic.js — « Les Galeries oubliées » (#251) : solveur, mesure de la réflexion demandée, indice et générateur. Pur calcul, aucune base ni réseau.
 * Les règles du parcours sont celles de l'écran : public/js/galleryRules.js.
 *
 * `count` prouve l'unicité (recherche bornée). `blocked` dit ce qu'un joueur peut voir d'un coup d'œil : une balise ou la sortie coupée du chemin, trop peu ou
 * trop de pas. `look` = nombre de pas à imaginer, au plus, pour écarter une mauvaise direction : une grille n'est retenue que si ce nombre reste petit.
 */
const Rules = require('../public/js/galleryRules');
const { rng, shuffle } = require('./filonLogic');
const { around, moves, state } = Rules;

/** Pas nécessaires pour aller de `from` à `to` sans passer par une case fermée ; -1 = impossible. */
function distance(p, from, to, shut) {
  const seen = new Set([from]); let edge = [from];
  for (let d = 0; edge.length; d++) {
    if (edge.includes(to)) return d;
    edge = edge.flatMap(x => around(p.size, x)).filter(x => (x === to || !shut.has(x)) && !seen.has(x) && seen.add(x));
  }
  return -1;
}
/** Contrainte déjà impossible à tenir depuis ce chemin, visible sans rien imaginer : 'beacon' | 'exit' | 'steps' ; null = rien de visible. */
function blocked(p, path) {
  const st = state(p, path); if (st.solved) return null;
  if (st.atEnd) return st.beaconsLeft ? 'beacon' : 'steps';
  const shut = new Set([...p.rocks, ...path]), goals = [...p.beacons.slice(st.beacons), p.end]; let at = path[path.length - 1], need = 0;
  for (let k = 0; k < goals.length; k++) {
    const later = goals.slice(k + 1), d = distance(p, at, goals[k], new Set([...shut, ...later]));
    if (d < 0) return goals[k] === p.end ? 'exit' : 'beacon';
    need += d; at = goals[k];
  }
  if (need > st.stepsLeft) return 'steps';
  const free = new Set([path[path.length - 1]]); let edge = [...free];
  while (edge.length) edge = edge.flatMap(x => around(p.size, x)).filter(x => !shut.has(x) && !free.has(x) && free.add(x));
  return free.size - 1 < st.stepsLeft ? 'steps' : null;
}

/** Chemins gagnants, arrêtés à `max` ; `nodes` borne le calcul : dépassé → `capped`, la grille est refusée. */
function count(p, max = 2, nodes = 60_000) {
  const n = p.size, man = (a, b) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs(a % n - b % n); let found = 0, first = null, left = nodes;
  const tail = p.beacons.map((_, k) => { const g = [...p.beacons.slice(k), p.end]; return g.slice(1).reduce((s, x, i) => s + man(g[i], x), 0); });   // de la balise k à la sortie
  (function go(path) {
    if (found >= max || left-- <= 0) return;
    const st = state(p, path), at = path[path.length - 1];
    if (st.solved) { found++; first ??= path.slice(); return; }
    const need = st.beaconsLeft ? man(at, p.beacons[st.beacons]) + tail[st.beacons] : man(at, p.end);
    if (st.atEnd || need > st.stepsLeft || (need - st.stepsLeft) % 2) return;
    for (const x of moves(p, path)) { path.push(x); go(path); path.pop(); }
  })([p.start]);
  return { count: found, solution: first, capped: left <= 0 };
}

/** Pas à imaginer pour voir que ce chemin ne mène à rien (0 = déjà visible) ; `max` + 1 si ce n'est pas vu avant. */
function refute(p, path, max) {
  if (state(p, path).solved) return max + 1;
  if (blocked(p, path)) return 0;
  if (!max) return 1;
  let worst = 0;
  for (const x of moves(p, path)) { const d = refute(p, [...path, x], max - 1); if (d >= max) return max + 1; worst = Math.max(worst, d); }
  return worst + 1;
}
/** Réflexion demandée le long du chemin gagnant : `look` = le plus loin à imaginer, `choices` = carrefours où une mauvaise direction n'est pas visible d'emblée. */
function effort(p, solution, max = 6) {
  let look = 0, choices = 0;
  for (let i = 1; i < solution.length; i++) {
    const path = solution.slice(0, i), bad = moves(p, path).filter(x => x !== solution[i]).map(x => refute(p, [...path, x], max));
    look = Math.max(look, ...bad); if (bad.some(d => d > 0)) choices++;
  }
  return { look, choices };
}

/**
 * Indice : jamais la bonne direction, jamais le chemin. { kind: 'back', cell } = le chemin ne peut plus aboutir après cette case ;
 * { kind: 'not', cell, why } = une direction impossible ; { kind: 'only' } = une seule direction permise ; { kind: 'none' } = grille finie.
 */
function hint(p, path) {
  const sol = count(p, 1).solution; let k = 0; while (k < path.length && path[k] === sol[k]) k++;
  if (k < path.length) return { kind: 'back', cell: path[k - 1] };
  if (k === sol.length) return { kind: 'none' };
  const bad = moves(p, path).filter(x => x !== sol[k]).map(x => ({ x, d: refute(p, [...path, x], 6) })).sort((a, b) => a.d - b.d || a.x - b.x)[0];
  return bad ? { kind: 'not', cell: bad.x, why: blocked(p, [...path, bad.x]) ?? 'dead' } : { kind: 'only' };
}

/** Difficultés. `free` = cases libres hors du chemin (fausses pistes) au moins. */
const SPECS = {
  initiation: { size: 3, beacons: [1, 2], bridges: 0, steps: [4, 8],   look: [0, 2], choices: [1, 4], free: 1 },
  facile:     { size: 4, beacons: [2, 2], bridges: 0, steps: [7, 11],  look: [0, 2], choices: [2, 5], free: 2 },
  moyen:      { size: 4, beacons: [2, 3], bridges: 0, steps: [9, 13],  look: [2, 3], choices: [3, 8], free: 1 },
  avance:     { size: 5, beacons: [3, 3], bridges: 1, steps: [12, 17], look: [1, 3], choices: [3, 8], free: 3 },
  expert:     { size: 5, beacons: [3, 3], bridges: 2, steps: [14, 20], look: [2, 4], choices: [4, 14], free: 2 },
};
const within = (x, [lo, hi]) => x >= lo && x <= hi;

/** Grille bien formée, un seul chemin gagnant, effort dans les bornes de la difficulté. */
function fits(p, spec) {
  const all = [p.start, p.end, ...p.rocks, ...p.beacons, ...p.bridges];
  if (p.size !== spec.size || new Set(all).size !== all.length || all.some(x => !Number.isInteger(x) || x < 0 || x >= p.size ** 2)) return false;
  if (!within(p.beacons.length, spec.beacons) || p.bridges.length !== spec.bridges || !within(p.steps, spec.steps) || p.size ** 2 - p.rocks.length - p.steps - 1 < spec.free) return false;
  const c = count(p); if (c.capped || c.count !== 1) return false;
  const e = effort(p, c.solution); return within(e.look, spec.look) && within(e.choices, spec.choices);
}

/** Grille originale : un chemin est tracé au hasard, le reste muré, puis les rochers sont retirés tant qu'il reste seul gagnant. null = rien trouvé en `tries`. */
function generate(seed, specName, tries = 3000) {
  const spec = SPECS[specName], n = spec.size, rand = rng(`galeries:${specName}:${seed}`), int = ([lo, hi]) => lo + Math.floor(rand() * (hi - lo + 1));
  const rim = Array.from({ length: n * n }, (_, i) => i).filter(i => i % n === 0 || i % n === n - 1 || i < n || i >= n * n - n);
  for (let t = 0; t < tries; t++) {
    const steps = int(spec.steps), path = [rim[Math.floor(rand() * rim.length)]];
    while (path.length <= steps) { const next = around(n, path[path.length - 1]).filter(x => !path.includes(x)); if (!next.length) break; path.push(next[Math.floor(rand() * next.length)]); }
    const end = path[path.length - 1]; if (path.length <= steps || !rim.includes(end) || Rules.near(n, path[0], end)) continue;
    const straight = path.map((_, i) => i).filter(i => i > 0 && i < steps && path[i + 1] - path[i] === path[i] - path[i - 1]), bridges = shuffle(straight, rand).slice(0, spec.bridges);
    if (bridges.length < spec.bridges || (bridges.length > 1 && Math.abs(bridges[0] - bridges[1]) < 2)) continue;
    const spots = shuffle(path.map((_, i) => i).slice(2, -1).filter(i => !bridges.includes(i)), rand).slice(0, int(spec.beacons)).sort((a, b) => a - b);
    if (spots.some((x, i) => i && x - spots[i - 1] < 2)) continue;
    const p = { size: n, start: path[0], end, rocks: Array.from({ length: n * n }, (_, i) => i).filter(i => !path.includes(i)), beacons: spots.map(i => path[i]), bridges: bridges.map(i => path[i]).sort((a, b) => a - b), steps };
    if (count(p).count !== 1) continue;
    for (const r of shuffle(p.rocks, rand)) { const q = { ...p, rocks: p.rocks.filter(x => x !== r) }, c = count(q); if (!c.capped && c.count === 1) p.rocks = q.rocks; }
    if (fits(p, spec)) return p;
  }
  return null;
}

module.exports = { ...Rules, SPECS, distance, blocked, count, refute, effort, hint, fits, generate };
