/**
 * diglingAnim.js — affichage animé d'un Digling (#185), piloté par les métadonnées du catalogue (aucun cas par espèce).
 *
 * wrap(img, anim) enveloppe l'illustration fixe, qui reste dans la page : la planche ne la recouvre qu'une fois chargée et
 * décodée. Sans métadonnées, planche en erreur, « réduire les animations » ou option coupée : l'illustration fixe.
 * Poses par paliers + respiration en `transform` (compositeur, aucun minuteur) ; pause hors écran et onglet caché.
 */
const DiglingAnim = (() => {
  'use strict';
  const KEY = 'dig_digling_anim';
  const live = new Set();
  let io = null, wired = false;

  const enabled = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (_) { return true; } };
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const active = () => enabled() && !reduced();

  /** Images clés d'une planche : chaque pose est tenue jusqu'à la suivante (jamais de glissement ni de fondu). */
  function keyframes(clip) {
    const total = clip.sequence.reduce((a, s) => a + s[1], 0);
    const pos = i => `translateX(${-(i * 100) / clip.frames}%)`;
    let t = 0;
    const kf = clip.sequence.map(([i, ms]) => { const k = { transform: pos(i), offset: t / total, easing: 'steps(1, end)' }; t += ms; return k; });
    kf.push({ transform: pos(clip.sequence[clip.sequence.length - 1][0]), offset: 1 });
    return { kf, total };
  }

  function _stop(s) {
    s.token++;
    s.anims.forEach(a => a.cancel()); s.anims = [];
    s.root.classList.remove('is-on');
    if (s.view) { s.view.remove(); s.view = null; }
  }
  function _sync(s) {
    const run = s.visible && !document.hidden;
    s.anims.forEach(a => (run ? a.play() : a.pause()));
  }
  async function _start(s) {
    _stop(s);
    if (!active()) return;
    const clip = s.anim.clips[s.clip] || s.anim.clips.idle;
    const token = s.token;
    const pre = new Image(); pre.src = clip.src;
    try { await pre.decode(); } catch (_) { return; }
    if (token !== s.token || !s.root.animate) return;
    const view = document.createElement('span'); view.className = 'dga-view';
    const body = document.createElement('span'); body.className = 'dga-body';
    const strip = document.createElement('span'); strip.className = 'dga-strip';
    strip.style.width = `${clip.frames * 100}%`;
    strip.style.backgroundImage = `url("${clip.src}")`;
    body.appendChild(strip); view.appendChild(body); s.root.appendChild(view); s.view = view;
    const { kf, total } = keyframes(clip);
    const a = strip.animate(kf, { duration: total, iterations: Infinity });
    a.currentTime = Math.random() * total;   // plusieurs Diglings ne clignent pas ensemble
    s.anims.push(a);
    if (clip.breath) s.anims.push(body.animate([{ transform: 'scale(1)' }, { transform: `scale(${1 - clip.breath.scale / 3}, ${1 + clip.breath.scale})` }],
      { duration: clip.breath.ms / 2, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    s.root.classList.add('is-on');
    _sync(s);
  }
  function _each(fn) { live.forEach(s => { if (s.seen && !s.root.isConnected) { if (io) io.unobserve(s.root); _stop(s); live.delete(s); } else fn(s); }); }
  function _wire() {
    if (wired) return; wired = true;
    if (typeof IntersectionObserver === 'function') io = new IntersectionObserver(es => es.forEach(e => {
      const s = e.target._dga; if (!s) return;
      s.visible = e.isIntersecting; s.seen = true;
      if (!s.root.isConnected) _each(() => {}); else _sync(s);
    }));
    document.addEventListener('visibilitychange', () => _each(_sync));
    try { matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => _each(_start)); } catch (_) { /* ancien navigateur */ }
  }

  /** Rend l'élément à insérer : l'image seule si l'espèce n'est pas animée, sinon l'image enveloppée. */
  function wrap(img, anim, { clip = 'idle' } = {}) {
    if (!anim || !anim.clips || !anim.clips.idle) return img;
    _wire();
    const root = document.createElement('span'); root.className = 'dga';
    root.appendChild(img);
    const s = { root, anim, clip, anims: [], view: null, token: 0, visible: true, seen: false };
    root._dga = s; live.add(s);
    if (io) io.observe(root);
    _start(s);
    return root;
  }
  /** Change de boucle (repos / marche) et de sens de déplacement ; `toward` = 'left' | 'right' | null (sens d'origine). */
  function set(root, { clip, toward = null } = {}) {
    const s = root && root._dga; if (!s) return;
    root.classList.toggle('is-flip', !!toward && toward !== s.anim.facing);
    if (clip && clip !== s.clip) { s.clip = clip; _start(s); }
  }
  function setEnabled(on) { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* stockage refusé */ } _each(_start); }

  return { wrap, set, setEnabled, enabled, reduced, active, keyframes };
})();
if (typeof module !== 'undefined') module.exports = DiglingAnim;
