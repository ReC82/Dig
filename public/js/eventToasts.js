/**
 * eventToasts.js — Zone dédiée aux événements importants du minage (#106).
 *
 * Avant : chaque message (« 🔍 Objet trouvé », « +1 fragment »…) était un texte flottant au même
 * endroit, 2,4 s, et se perdait sous les rafales de « −19 ». Ici :
 *  - une zone fixe en haut de l'écran (sur la ligne des compteurs), jamais sur le bloc ni sur les
 *    boutons, qui ne capte aucun clic (pointer-events: none) ;
 *  - au plus MAX_VISIBLE messages à la fois, le plus récent en tête : pas de pile infinie ;
 *    chaque message reste au moins MIN_MS avant d'être remplacé : les suivants attendent dans une
 *    courte file (MAX_QUEUE, au-delà le plus ancien en attente est abandonné — il reste dans le
 *    Journal, NotifLog, comme tous les autres) ;
 *  - chaque message reste SHOW_MS (5 s) ; un message identique encore affiché est regroupé (×2, ×3)
 *    et sa durée repart, au lieu d'empiler des copies ;
 *  - annoncé aux lecteurs d'écran (aria-live polite), fondu simple si prefers-reduced-motion.
 * Aucun stockage ici : l'historique est tenu par NotifLog.
 */
(function (root) {
  const SHOW_MS     = 5000;
  const MIN_MS      = 4000;
  const OUT_MS      = 300;
  const MAX_VISIBLE = 2;
  const MAX_QUEUE   = 6;
  const _queue      = [];
  let _pumpTimer    = null;

  const now = () => Date.now();
  const TYPES       = ['info', 'success', 'warning', 'error'];

  function _box(doc) {
    let box = doc.getElementById('event-toasts');
    if (!box) {
      box = doc.createElement('div');
      box.id = 'event-toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      doc.body.appendChild(box);
    }
    return box;
  }

  function _arm(el) {
    clearTimeout(el._digOut);
    clearTimeout(el._digRm);
    el.classList.remove('evt-out');
    el._digOut = setTimeout(() => {
      el.classList.add('evt-out');
      el._digRm = setTimeout(() => { el.remove(); _pump(); }, OUT_MS);
    }, SHOW_MS);
  }

  const _live = box => [...box.children].filter(el => !el.classList.contains('evt-out'));

  function _bump(el) {
    const n = (Number(el.dataset.n) || 1) + 1;
    el.dataset.n = String(n);
    const c = el.querySelector('.evt-count');
    c.textContent = `×${n}`;
    c.hidden = false;
  }

  /** Affiche les messages en attente dès qu'une place se libère (ou qu'un message a eu ses MIN_MS). */
  function _pump() {
    const doc = root.document;
    if (!doc || !doc.body) return;
    clearTimeout(_pumpTimer);
    _pumpTimer = null;
    const box = _box(doc);
    while (_queue.length) {
      const live = _live(box);
      if (live.length >= MAX_VISIBLE) {
        const oldest = live[live.length - 1];
        const wait = Number(oldest.dataset.at) + MIN_MS - now();
        if (wait > 0) { _pumpTimer = setTimeout(_pump, wait); return; }
        clearTimeout(oldest._digOut);
        clearTimeout(oldest._digRm);
        oldest.remove();
      }
      _render(doc, box, _queue.shift());
    }
  }

  /**
   * @param {{ icon?: string, text: string, type?: string }} m
   */
  function show(m) {
    const doc = root.document;
    const text = String(m?.text ?? '').trim();
    if (!doc || !doc.body || !text) return;
    const icon = String(m.icon ?? '');
    const type = TYPES.includes(m.type) ? m.type : 'success';
    const box = _box(doc);
    const msg = `${icon}\u0001${text}`;
    const same = _live(box).find(el => el.dataset.msg === msg);
    if (same) { _bump(same); box.prepend(same); _arm(same); return; }
    const queued = _queue.find(q => q.msg === msg);
    if (queued) { queued.n += 1; return; }
    _queue.push({ msg, icon, text, type, n: 1 });
    while (_queue.length > MAX_QUEUE) _queue.shift();
    _pump();
  }

  function _render(doc, box, q) {
    const { msg, icon, text, type } = q;
    const el = doc.createElement('div');
    el.className = `evt-toast evt-${type}`;
    el.dataset.msg = msg;
    el.dataset.n = '1';
    el.dataset.at = String(now());
    const ic = doc.createElement('span');
    ic.className = 'evt-icon';
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = icon;
    const tx = doc.createElement('span');
    tx.className = 'evt-text';
    tx.textContent = text;
    const ct = doc.createElement('span');
    ct.className = 'evt-count';
    ct.hidden = true;
    el.append(ic, tx, ct);
    for (let i = 1; i < q.n; i++) _bump(el);
    box.prepend(el);
    _arm(el);
  }

  const DigToasts = { SHOW_MS, MIN_MS, MAX_VISIBLE, MAX_QUEUE, show };
  if (typeof module !== 'undefined' && module.exports) module.exports = DigToasts;
  else root.DigToasts = DigToasts;
})(typeof window !== 'undefined' ? window : this);
