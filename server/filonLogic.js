'use strict';
/**
 * filonLogic.js — « Résonance des filons » (#159) : règles, solveur, déduction pas à pas et générateur. Pur calcul, aucune base ni réseau.
 *
 * GRILLE { size, givens: [[case, valeur]], rows: [total], cols: [total], links: [[case, case, 'same' | 'two']] } ; case = ligne × taille + colonne.
 * Chaque cristal vaut 0 (dormant), 1 (lueur) ou 2 (éclat). Il faut tenir tous les totaux de lignes et de colonnes, et tous les liens entre voisins :
 * `same` = même intensité, `two` = les deux font 2. Les valeurs peuvent se répéter.
 *
 * `count` prouve l'unicité (recherche bornée). `deduce` ne suppose jamais rien : une grille n'est retenue que si elle va jusqu'au bout sans deviner.
 *   niveau 1 : un lien, ou le total d'une ligne et ce qui reste possible dans ses cases ;
 *   niveau 2 : combiner le total d'une ligne avec les liens qu'elle contient.
 */
const VALUES = [0, 1, 2], ALL = 7;   // domaine d'une case : masque de bits
const bits = m => VALUES.filter(v => m & (1 << v)), single = m => (m === 1 ? 0 : m === 2 ? 1 : m === 4 ? 2 : -1);
const linkOk = (type, a, b) => (type === 'same' ? a === b : a + b === 2);

function linesOf(p) {
  const n = p.size, out = [];
  for (let r = 0; r < n; r++) out.push({ kind: 'row', index: r, sum: p.rows[r], cells: Array.from({ length: n }, (_, c) => r * n + c) });
  for (let c = 0; c < n; c++) out.push({ kind: 'col', index: c, sum: p.cols[c], cells: Array.from({ length: n }, (_, r) => r * n + c) });
  return out;
}

/** Contraintes non tenues par un état complet : [{ kind: 'row' | 'col' | 'link' | 'given', index }]. Vide = grille résolue. */
function errors(p, cells) {
  const out = [];
  for (const [i, v] of p.givens) if (cells[i] !== v) out.push({ kind: 'given', index: i });
  for (const l of linesOf(p)) if (l.cells.reduce((s, i) => s + cells[i], 0) !== l.sum) out.push({ kind: l.kind, index: l.index });
  p.links.forEach(([a, b, t], index) => { if (!linkOk(t, cells[a], cells[b])) out.push({ kind: 'link', index }); });
  return out;
}

/** Nombre de solutions, arrêté à `max` ; `nodes` borne le calcul : dépassé → `capped`, la grille est refusée. */
function count(p, max = 2, nodes = 60_000) {
  const n = p.size, cells = Array(n * n).fill(-1), given = new Map(p.givens), rest = p.rows.slice(), restC = p.cols.slice();
  const back = Array.from({ length: n * n }, () => []);
  for (const [a, b, t] of p.links) back[Math.max(a, b)].push([Math.min(a, b), t]);
  let found = 0, first = null, left = nodes;
  (function go(i) {
    if (found >= max || left-- <= 0) return;
    if (i === n * n) { found++; first ??= cells.slice(); return; }
    const r = Math.floor(i / n), c = i % n, afterR = 2 * (n - 1 - c), afterC = 2 * (n - 1 - r);
    for (const v of given.has(i) ? [given.get(i)] : VALUES) {
      const x = rest[r] - v, y = restC[c] - v;
      if (x < 0 || y < 0 || x > afterR || y > afterC || back[i].some(([j, t]) => !linkOk(t, cells[j], v))) continue;
      cells[i] = v; rest[r] = x; restC[c] = y; go(i + 1); rest[r] = x + v; restC[c] = y + v; cells[i] = -1;
    }
  })(0);
  return { count: found, solution: first, capped: left <= 0 };
}

/** Valeurs encore possibles d'une ligne : total seul, ou total + liens internes (`links`). */
function narrow(line, dom, links) {
  const k = line.cells.length, keep = Array(k).fill(0), pick = Array(k);
  (function go(j, sum) {
    if (sum > line.sum || sum + 2 * (k - j) < line.sum) return;
    if (j === k) { pick.forEach((v, x) => { keep[x] |= 1 << v; }); return; }
    for (const v of bits(dom[line.cells[j]])) {
      if (links.some(([a, b, t]) => b === j && !linkOk(t, pick[a], v))) continue;
      pick[j] = v; go(j + 1, sum + v);
    }
  })(0, 0);
  return keep;
}

/**
 * Déduction sans supposition, depuis les cristaux figés. `steps` : dans l'ordre, chaque case trouvée et la contrainte qui la donne.
 * Le niveau 2 n'est essayé que lorsque le niveau 1 ne donne plus rien ; `level` = plus haut niveau utilisé, `hard` = nombre de recours au niveau 2.
 */
function deduce(p) {
  const dom = Array(p.size ** 2).fill(ALL), steps = []; let level = 1, hard = 0;
  for (const [i, v] of p.givens) dom[i] = 1 << v;
  const lines = linesOf(p).map(l => ({ ...l, links: p.links.filter(([a, b]) => l.cells.includes(a) && l.cells.includes(b)).map(([a, b, t]) => { const x = l.cells.indexOf(a), y = l.cells.indexOf(b); return [Math.min(x, y), Math.max(x, y), t]; }) }));
  const set = (i, m, why) => { const next = dom[i] & m; if (next === dom[i]) return false; dom[i] = next; if (single(next) >= 0) steps.push({ cell: i, value: single(next), ...why }); return true; };
  const line = (l, links) => narrow(l, dom, links).map((m, j) => set(l.cells[j], m, { kind: l.kind, index: l.index })).some(Boolean);
  const link = ([a, b, t], index) => {
    const via = (from, to) => bits(dom[from]).filter(x => bits(dom[to]).some(y => linkOk(t, x, y))).reduce((m, v) => m | (1 << v), 0);
    const x = set(a, via(a, b), { kind: 'link', index }), y = set(b, via(b, a), { kind: 'link', index });
    return x || y;
  };
  for (;;) {
    if (dom.some(m => !m)) return { solved: false, broken: true, steps, level, hard };
    if (p.links.map(link).some(Boolean)) continue;
    if (lines.some(l => line(l, []))) continue;
    if (lines.some(l => l.links.length && line(l, l.links))) { level = 2; hard++; continue; }
    break;
  }
  return { solved: dom.every(m => single(m) >= 0), broken: false, steps, level, hard };
}

/** Suite pseudo-aléatoire déterministe (mulberry32) : même graine, même grille, sur toute machine. */
function rng(seed) {
  let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (a, rand) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

/** Difficultés : `level` = déduction demandée ; `minHard` = recours au niveau 2 ; indices au plus. */
const SPECS = {
  initiation: { size: 3, level: 1, minHard: 0, maxGivens: 2, maxLinks: 3 },
  facile:     { size: 4, level: 1, minHard: 0, maxGivens: 4, maxLinks: 6 },
  moyen:      { size: 4, level: 2, minHard: 1, maxGivens: 3, maxLinks: 7 },
  avance:     { size: 5, level: 1, minHard: 0, maxGivens: 6, maxLinks: 9 },
  expert:     { size: 5, level: 2, minHard: 2, maxGivens: 5, maxLinks: 10 },
};

/** Grille acceptée pour une difficulté : une seule solution, prouvée, et atteinte par la seule logique. */
function fits(p, spec) {
  const d = deduce(p), c = count(p);
  return d.solved && d.level === spec.level && d.hard >= spec.minHard && !c.capped && c.count === 1 && p.givens.length <= spec.maxGivens && p.links.length <= spec.maxLinks && p.links.some(l => l[2] === 'same') && p.links.some(l => l[2] === 'two');
}

/**
 * Grille originale : une solution équilibrée est tirée, tous les indices sont posés, puis retirés un à un tant que la logique suffit.
 * `tries` borne le calcul ; null = aucune grille retenue (l'appelant prend une grille de secours).
 */
function generate(seed, specName, tries = 60) {
  const spec = SPECS[specName], n = spec.size, rand = rng(`${specName}:${seed}`);
  for (let t = 0; t < tries; t++) {
    const sol = Array.from({ length: n * n }, () => Math.floor(rand() * 3)), num = v => sol.filter(x => x === v).length;
    if (VALUES.some(v => num(v) < Math.floor(n * n / 5) || num(v) > Math.ceil(n * n / 2))) continue;
    const sum = i => i.reduce((s, x) => s + sol[x], 0), rows = [], cols = [], pairs = [];
    for (let i = 0; i < n; i++) { rows.push(sum(Array.from({ length: n }, (_, c) => i * n + c))); cols.push(sum(Array.from({ length: n }, (_, r) => r * n + i))); }
    for (let i = 0; i < n * n; i++) for (const j of [i % n < n - 1 ? i + 1 : -1, i + n < n * n ? i + n : -1]) {
      if (j < 0) continue;
      const types = ['same', 'two'].filter(x => linkOk(x, sol[i], sol[j]));
      if (types.length) pairs.push([i, j, types[Math.floor(rand() * types.length)]]);
    }
    const p = { size: n, givens: shuffle(sol.map((v, i) => [i, v]), rand).slice(0, spec.maxGivens + 2), rows, cols, links: shuffle(pairs, rand).slice(0, spec.maxLinks + 2) };
    const ok = q => { const d = deduce(q); return d.solved && d.level <= spec.level; };
    if (!ok(p)) continue;
    for (const g of p.givens.slice()) { const q = { ...p, givens: p.givens.filter(x => x !== g) }; if (ok(q)) p.givens = q.givens; }
    for (const l of p.links.slice()) { const q = { ...p, links: p.links.filter(x => x !== l) }; if (q.links.length >= n - 1 && ok(q)) p.links = q.links; }
    p.givens.sort((a, b) => a[0] - b[0]); p.links.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (fits(p, spec)) return p;
  }
  return null;
}

module.exports = { rng, shuffle, SPECS, linkOk, linesOf, errors, count, deduce, generate, fits };
