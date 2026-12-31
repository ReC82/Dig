/**
 * blockDraw.js — symbole tracé directement sur le bloc (#291) : un doigt, un stylet ou la souris, sans fenêtre ni bouton.
 *
 * Le minage ne change pas : ce module n'annule aucun événement et ne retarde aucun coup. Au doigt, le premier contact reste un coup de pioche ; les
 * points suivants n'en sont jamais. À la souris, le « click » qui clôt un vrai tracé n'est pas un coup (`swallowClick`).
 * Un tracé est abandonné en silence dès qu'un second doigt se pose, que le navigateur reprend le geste, que la page perd le focus, que le bloc change
 * ou que le doigt s'éloigne du bloc. Il ne décide de rien d'autre : la règle du sort est dans magic.js, la décision finale au serveur.
 */
const BlockDraw = (() => {
  'use strict';
  const S = typeof SpellGesture !== 'undefined' ? SpellGesture : require('./spellGesture');
  /** Débord accepté autour du bloc (part du côté) ; longueur qui sépare une tape d'un tracé ; taille et durée d'un vrai symbole ; longueur d'un essai manqué à signaler. */
  const MARGIN = 0.3, START = 0.16, MIN_SIZE = 0.36, MIN_MS = 120, MAX_MS = 5000, TRY_LEN = 1.6, MAX_POINTS = 2000;
  const FRAME = 1 + 2 * MARGIN, len = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  /** Points en px depuis le coin du bloc → repère 0–1000 du bloc et de son débord. */
  const toUnit = (p, side) => p.map(q => q.map(v => (v / side + MARGIN) / FRAME * S.SIDE));
  const within = (q, side) => q.every(v => v >= -MARGIN * side && v <= (1 + MARGIN) * side);

  /** Geste terminé → { kind: 'glyph', glyph, points } reconnu, { kind: 'near' } essai manqué à signaler, { kind: 'none' } rien à dire. */
  function judge(pts, side, ms) {
    if (pts.length < 6 || ms < MIN_MS || ms > MAX_MS || !pts.every(q => within(q, side))) return { kind: 'none' };
    const span = i => { const v = pts.map(q => q[i]); return Math.max(...v) - Math.min(...v); };
    if (span(0) < MIN_SIZE * side || span(1) < MIN_SIZE * side) return { kind: 'none' };   // tape qui glisse, trait, défilement
    const points = S.pack(toUnit(pts, side)), glyph = S.identify(points);
    if (glyph) return { kind: 'glyph', glyph, points };
    return { kind: len(pts) >= TRY_LEN * side ? 'near' : 'none' };
  }

  /**
   * @param {HTMLElement} el  le bloc
   * @param {{ on: () => boolean, bind: () => any, same: (bind) => boolean, start?: (bind) => void, trail?: (points|null) => void, done: (glyph, points, bind) => void, near?: () => void }} o
   *   on : la magie peut-elle servir ici ? (sinon rien n'est écouté) ; bind / same : bloc visé, retenu au premier contact ; trail(null) : tracé effacé.
   */
  function attach(el, o) {
    let s = null, swallowAt = -1e9;
    const now = () => performance.now(), MOVE = { passive: true };
    function drop() {
      if (!s) return null;
      const was = s; s = null; if (was.raf) cancelAnimationFrame(was.raf);
      window.removeEventListener('pointermove', move, MOVE); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      document.removeEventListener('pointerdown', other, true); document.removeEventListener('visibilitychange', cancel); window.removeEventListener('blur', cancel); window.removeEventListener('resize', cancel);
      return was;
    }
    function cancel(e) { if (e && e.pointerId !== undefined && s && e.pointerId !== s.id) return; const was = drop(); if (was && was.drawing && o.trail) o.trail(null); }
    const other = e => { if (s && e.pointerId !== s.id) cancel(); };   // second doigt : deux pouces qui minent, ou zoom
    function move(e) {
      if (!s || e.pointerId !== s.id) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { cancel(); return; }
      const more = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const x of more.length ? more : [e]) {
        const q = [x.clientX - s.left, x.clientY - s.top], p = s.pts[s.pts.length - 1];
        s.len += Math.hypot(q[0] - p[0], q[1] - p[1]); s.pts.push(q);
        if (!within(q, s.side) || s.pts.length > MAX_POINTS) { cancel(); return; }
      }
      if (!s.drawing && s.len >= START * s.side && Math.hypot(...s.pts[s.pts.length - 1].map((v, i) => v - s.pts[0][i])) >= START * s.side) { s.drawing = true; if (o.start) o.start(s.bind); }
      if (s.drawing && o.trail && !s.raf) s.raf = requestAnimationFrame(() => { if (s) { s.raf = 0; o.trail(toUnit(s.pts, s.side)); } });
    }
    function up(e) {
      if (!s || e.pointerId !== s.id) return;
      const { drawing, pts, side, bind, t0 } = drop();
      if (!drawing) return;
      const r = judge(pts, side, now() - t0);
      if (r.kind !== 'none' && e.pointerType !== 'touch') swallowAt = now();
      if (r.kind === 'glyph' && o.same(bind)) { o.done(r.glyph, r.points, bind); return; }
      if (o.trail) o.trail(null);
      if (r.kind === 'near' && o.near && o.same(bind)) o.near();
    }
    el.addEventListener('pointerdown', e => {
      swallowAt = -1e9;
      if (s || !e.isPrimary || e.isTrusted === false || (e.pointerType === 'mouse' && e.button !== 0) || !o.on()) return;
      // Centre du bloc : stable même pendant son animation d'arrivée ou de coup
      const r = el.getBoundingClientRect(), side = el.offsetWidth, left = r.left + r.width / 2 - side / 2, top = r.top + r.height / 2 - side / 2;
      s = { id: e.pointerId, side, left, top, pts: [[e.clientX - left, e.clientY - top]], len: 0, drawing: false, raf: 0, t0: now(), bind: o.bind() };
      window.addEventListener('pointermove', move, MOVE); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
      document.addEventListener('pointerdown', other, true); document.addEventListener('visibilitychange', cancel); window.addEventListener('blur', cancel); window.addEventListener('resize', cancel);
    }, MOVE);
    return { cancel: () => cancel(), isDrawing: () => !!(s && s.drawing), swallowClick: () => { const y = now() - swallowAt < 250; swallowAt = -1e9; return y; } };
  }
  return { MARGIN, FRAME, judge, attach };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = BlockDraw;
