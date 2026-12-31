'use strict';
/**
 * Banc d'essai du tracé direct (#291) : gestes simulés à la taille du bloc (138 à 172 px), tremblement, angles arrondis, crochets de pose et de
 * levée, inclinaison, 60 à 120 points/s. Déterministe (graine fixe). Mesure le reconnaisseur réel, pas de vrais doigts : la calibration finale se fait en jouant.
 *   node tools/magic/gesture-bench-291.js [nombre par famille]
 */
const D = require('../../public/js/blockDraw');
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const Z = [[0, 0], [1, 0], [0, 1], [1, 1]];
const circle = Array.from({ length: 25 }, (_, i) => [0.5 + 0.5 * Math.cos(i / 24 * 6.283), 0.5 + 0.5 * Math.sin(i / 24 * 6.283)]);
/** good : famille qui doit être reconnue ; r : arrondi des angles (part du trait) ; j : tremblement en px ; s : taille en part du bloc. */
const FAMILIES = {
  'Z soigné': { good: true, v: Z, j: 1, r: 0.05, s: [0.55, 0.9] }, 'Z rapide': { good: true, v: Z, j: 2, r: 0.14, s: [0.5, 1], hook: 6, ms: [220, 420] },
  'Z tremblé': { good: true, v: Z, j: 3, r: 0.1, s: [0.55, 1], hook: 5 }, 'Z à l\'envers': { good: true, v: Z.slice().reverse(), j: 2, r: 0.1, s: [0.55, 0.9] },
  'éclair': { good: true, v: [[0.15, 0], [0.9, 0.22], [0.1, 0.75], [0.95, 1]], j: 2, r: 0.08, s: [0.6, 0.95] },
  'trait': { v: [[0, 0.5], [1, 0.5]], j: 2, s: [0.5, 1] }, 'diagonale': { v: [[0, 0], [1, 1]], j: 2, s: [0.5, 1] }, 'défilement': { v: [[0.5, 1], [0.55, 0]], j: 2, s: [0.6, 1.2] }, 'V': { v: [[0, 0], [0.5, 1], [1, 0]], j: 2, s: [0.5, 1] },
  'aller-retour': { v: [[0, 0.45], [1, 0.5], [0, 0.55], [1, 0.6]], j: 3, s: [0.6, 1] }, 'N': { v: [[0, 1], [0, 0], [1, 1], [1, 0]], j: 2, r: 0.08, s: [0.5, 0.9] }, 'S (Z miroir)': { v: [[1, 0], [0, 0], [1, 1], [0, 1]], j: 2, r: 0.08, s: [0.5, 0.9] },
  'carré': { v: [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], j: 2, s: [0.5, 0.9] }, 'rond': { v: circle, j: 2, s: [0.5, 0.9] }, 'gribouillis': { v: null, j: 3, s: [0.5, 1] },
  'petit Z': { v: Z, j: 1, r: 0.05, s: [0.15, 0.3] }, 'tape qui glisse': { v: [[0, 0], [1, 0.4]], j: 1, s: [0.03, 0.12], ms: [40, 120] },
};
function draw(f, R, side) {
  const k = (f.s[0] + R() * (f.s[1] - f.s[0])) * side, v = f.v || Array.from({ length: 7 }, () => [R(), R()]), rot = (R() - 0.5) * 0.35, ar = 0.8 + R() * 0.4, ms = f.ms || [350, 1100], T = ms[0] + R() * (ms[1] - ms[0]), dt = R() < 0.5 ? 16.7 : 8.3;
  let p = v.map(([x, y]) => { const a = (x - 0.5) * k * ar, b = (y - 0.5) * k; return [a * Math.cos(rot) - b * Math.sin(rot), a * Math.sin(rot) + b * Math.cos(rot)]; });
  if (f.r) { const out = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], q = f.r * (0.5 + R()), m = (u, w, t) => [u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t], s = m(b, a, q), e = m(b, c, q); for (let t = 0; t <= 1; t += 0.25) out.push(m(m(s, b, t), m(b, e, t), t)); } out.push(p[p.length - 1]); p = out; }
  if (f.hook) p = [[p[0][0] + (R() - 0.5) * f.hook * 2, p[0][1] + (R() - 0.5) * f.hook * 2], ...p, [p[p.length - 1][0] + (R() - 0.5) * f.hook * 2, p[p.length - 1][1] + (R() - 0.5) * f.hook * 2]];
  const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = L[L.length - 1], pts = [], cx = side / 2 + (R() - 0.5) * 10, cy = side / 2 + (R() - 0.5) * 10; let i = 1, wx = 0, wy = 0;
  for (let t = 0; t <= T; t += dt) { const d = total * t / T; while (i < p.length - 1 && L[i] < d) i++; const u = Math.min(1, (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1])); wx = wx * 0.7 + (R() - 0.5) * f.j; wy = wy * 0.7 + (R() - 0.5) * f.j; pts.push([cx + p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u + wx, cy + p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u + wy]); }
  return { pts, ms: T };
}
function bench(n = 400) {
  const out = {};
  for (const [name, f] of Object.entries(FAMILIES)) {
    const R = rng(291 + name.length * 97 + name.charCodeAt(0)), tally = { good: !!f.good, glyph: 0, near: 0, none: 0 };
    for (let i = 0; i < n; i++) { const side = [138, 152, 160, 172][i % 4], g = draw(f, R, side); tally[D.judge(g.pts, side, g.ms).kind]++; }
    out[name] = tally;
  }
  return out;
}
module.exports = { bench, draw, FAMILIES, rng };
if (require.main === module) {
  const n = Number(process.argv[2]) || 1000, t0 = process.hrtime.bigint(), r = bench(n);
  for (const [k, v] of Object.entries(r)) console.log(`${v.good ? 'à reconnaître' : 'à refuser    '} ${k.padEnd(16)} reconnu ${(v.glyph / n * 100).toFixed(1).padStart(5)} %  « non reconnu » ${(v.near / n * 100).toFixed(1).padStart(5)} %  ignoré ${(v.none / n * 100).toFixed(1).padStart(5)} %`);
  console.log(`temps moyen par geste (simulation comprise) : ${(Number(process.hrtime.bigint() - t0) / 1e6 / n / Object.keys(r).length).toFixed(3)} ms`);
}
