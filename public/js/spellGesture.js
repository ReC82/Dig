/**
 * spellGesture.js — reconnaissance du symbole « Z » de la Brèche tellurique (#263). Géométrie locale déterministe, le MÊME fichier dans le
 * navigateur (retour immédiat) et sur le serveur (décision) : aucune API, aucun apprentissage, aucun hasard.
 *
 * Un tracé = liste de points [x, y] entiers de 0 à 1000 (repère de la zone de dessin, carrée). Un Z ou un éclair, grand ou petit, incliné
 * modérément, tracé dans un sens ou dans l'autre, est accepté ; un trait, un rond, un gribouillis ou un geste minuscule est refusé.
 * Solution sans tracé : les 4 sommets touchés dans l'ordre ([1, 2, 3, 4]), au doigt ou au clavier.
 */
const SpellGesture = (() => {
  'use strict';
  const SIDE = 1000, MIN_POINTS = 6, MAX_POINTS = 160, N = 48;
  /** Sommets du modèle, dans l'ordre du tracé. */
  const MODEL = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const STEPS = [1, 2, 3, 4];
  /** Taille minimale ; écart moyen et maximal à trois traits droits, part minimale de chaque trait, sens du premier trait (degrés, 0 = vers la droite). */
  const MIN_SIZE = 200, MAX_MEAN = 0.022, MAX_WORST = 0.075, MIN_PART = 0.17, FIRST = [-40, 75], MAX_CORNER = 100, MAX_SPREAD = 45;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const length = p => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);

  /** `n` points à distance égale le long du tracé. */
  function resample(p, n) {
    const step = length(p) / (n - 1), out = [p[0]]; let at = p[0], need = step;
    for (let i = 1; i < p.length && out.length < n;) {
      const d = dist(at, p[i]);
      if (d >= need && d > 0) { at = [at[0] + (p[i][0] - at[0]) * need / d, at[1] + (p[i][1] - at[1]) * need / d]; out.push(at); need = step; } else { need -= d; at = p[i]; i++; }
    }
    while (out.length < n) out.push(p[p.length - 1]);
    return out;
  }
  const isPoint = q => Array.isArray(q) && q.length === 2 && q.every(v => Number.isInteger(v) && v >= 0 && v <= SIDE);

  /** Tracé → { ok, reason? } ; reason : 'invalid' (données), 'small', 'shape'. */
  function check(points) {
    if (!Array.isArray(points) || points.length < MIN_POINTS || points.length > MAX_POINTS || !points.every(isPoint)) return { ok: false, reason: 'invalid' };
    const xs = points.map(q => q[0]), ys = points.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    if (w < MIN_SIZE || h < MIN_SIZE) return { ok: false, reason: 'small' };
    const p = resample(points, N), total = length(points), f = fit(p, total);
    if (f.mean > MAX_MEAN || f.worst > MAX_WORST) return { ok: false, reason: 'shape', score: f.mean };
    const v = [p[0], p[f.a], p[f.b], p[N - 1]];
    return isZ(v, total) || isZ(v.slice().reverse(), total) ? { ok: true, score: f.mean } : { ok: false, reason: 'shape', score: f.mean };
  }
  /** Écart d'un point à un trait. */
  function off(q, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)) : 0;
    return dist(q, [a[0] + dx * t, a[1] + dy * t]);
  }
  /** Les deux angles qui rapprochent le plus le tracé de trois traits droits. Écarts rapportés à la longueur du tracé. */
  function fit(p, total) {
    const seg = (i, j) => { let s = 0, m = 0; for (let k = i; k <= j; k++) { const d = off(p[k], p[i], p[j]); s += d; if (d > m) m = d; } return [s, m]; };
    let best = { mean: Infinity, worst: Infinity, a: 1, b: 2 };
    for (let a = 5; a < N - 10; a++) {
      const one = seg(0, a); if (one[0] / N / total >= best.mean) continue;
      for (let b = a + 5; b < N - 5; b++) {
        const two = seg(a, b), three = seg(b, N - 1), mean = (one[0] + two[0] + three[0]) / N / total;
        if (mean < best.mean) best = { mean, worst: Math.max(one[1], two[1], three[1]) / total, a, b };
      }
    }
    return best;
  }
  /** Trois traits formant un Z : vers la droite, retour en biais, puis de nouveau vers la droite ; deux angles vifs, de sens opposés. */
  function isZ(v, total) {
    const d = [0, 1, 2].map(i => [v[i + 1][0] - v[i][0], v[i + 1][1] - v[i][1]]), len = d.map(x => Math.hypot(...x));
    if (len.some(l => l < total * MIN_PART)) return false;
    const deg = x => Math.atan2(x[1], x[0]) * 180 / Math.PI, cross = (a, b) => a[0] * b[1] - a[1] * b[0];
    const inner = (a, b, i, j) => 180 - Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (len[i] * len[j])))) * 180 / Math.PI;
    const one = deg(d[0]), spread = Math.abs(((deg(d[2]) - one + 540) % 360) - 180);
    return one >= FIRST[0] && one <= FIRST[1] && spread <= MAX_SPREAD && cross(d[0], d[1]) > 0 && cross(d[1], d[2]) < 0
      && inner(d[0], d[1], 0, 1) <= MAX_CORNER && inner(d[1], d[2], 1, 2) <= MAX_CORNER;
  }
  /** Symboles connus : un nouveau sort ajoute ici son symbole, distinct des autres. */
  const GLYPHS = [{ id: 'z', model: MODEL, check }];
  /** Tracé → symbole reconnu, ou null. */
  const identify = points => (GLYPHS.find(g => g.check(points).ok) || { id: null }).id;
  /** Même décision pour les deux façons de lancer : { points } ou { steps }. */
  function accept(gesture) {
    if (!gesture || typeof gesture !== 'object') return { ok: false, reason: 'invalid' };
    if (gesture.steps !== undefined) return Array.isArray(gesture.steps) && gesture.steps.length === STEPS.length && gesture.steps.every((s, i) => s === STEPS[i]) ? { ok: true } : { ok: false, reason: 'shape' };
    return check(gesture.points);
  }
  const cents = v => Math.round(v * 100) / 100;
  /** Part des PV max retirée par le sort (#300), en % au centième : base au niveau 1 du joueur, puis `stepPct` par niveau, au plus `maxPct`. */
  const share = ({ basePct, stepPct, maxPct }, level = 1) => cents(Math.min(maxPct, basePct + stepPct * (Math.max(1, level) - 1)));
  /** Dégâts du sort au centième : `pct` % des PV MAX du bloc, jamais plus que ses PV restants. */
  const damage = ({ pct, maxHp, hp }) => Math.max(0.01, cents(Math.min(maxHp * pct / 100, hp)));
  /** Points d'écran (repère 0–1000) allégés pour l'envoi. */
  const pack = pts => (pts.length <= MAX_POINTS ? pts : resample(pts, MAX_POINTS)).map(q => q.map(v => Math.max(0, Math.min(SIDE, Math.round(v)))));
  return { SIDE, MODEL, STEPS, MAX_POINTS, GLYPHS, identify, check, accept, pack, share, damage };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SpellGesture;
