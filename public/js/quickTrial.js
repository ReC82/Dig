/**
 * quickTrial.js — fenêtre commune des essais rapides (#219, premier usage #180) : plein écran, phrase « Essai gratuit », une action à la fois,
 * clé de requête rejouée si le réseau coupe, compte à rebours, Échap / Retour, focus. L'essai fournit ses textes et son dessin (`draw`) ; l'état
 * vient du serveur (GET <api>, POST <api>/<action> → `trial`). Styles : wild-cave.css (.wc-*) et forge-yield.css (.fyd-*).
 */
const DigQuickTrial = (() => {
  'use strict';
  const TXT = {
    fr: { close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', retry: 'Réessayer', reset: 'Recommencer l\'essai', times: 'En vrai : {real} · Ici : {here}', stone: 'Pierre d\'affinité', apart: 'La vraie durée ne change pas.' },
    en: { close: 'Close', loading: 'Loading…', net: 'No connection: try again.', retry: 'Try again', reset: 'Restart the trial', times: 'For real: {real} · Here: {here}', stone: 'Affinity stone', apart: 'The real duration stays the same.' },
    nl: { close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', retry: 'Opnieuw proberen', reset: 'Opnieuw beginnen', times: 'In het echt: {real} · Hier: {here}', stone: 'Affiniteitssteen', apart: 'De echte duur blijft gelijk.' },
    es: { close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', retry: 'Reintentar', reset: 'Reiniciar la prueba', times: 'De verdad: {real} · Aquí: {here}', stone: 'Piedra de afinidad', apart: 'La duración real no cambia.' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const translator = T => (k, v = {}) => String((T[lang()] || T.en)[k] ?? T.fr[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const tr = translator(TXT);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; b.addEventListener('click', fn); return b; };
  /** Encart d'accès, placé AVANT le lancement de la vraie activité longue (#219, retour du 29/12) : bouton(s) d'essai et rappel que rien n'est accéléré. */
  const strip = (...btns) => { const d = el('div', 'fyd-try'); d.append(...btns, el('small', null, tr('apart'))); return d; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const num = n => { try { return n.toLocaleString(lang()); } catch (_) { return String(n); } };
  const dur = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : m ? `${m} min` : `${s} s`; };

  // Noms et images du reste du jeu
  const block = id => { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } };
  const matName = id => { if (id.startsWith('affinite_')) return tr('stone'); const b = block(id); return b ? Blocks.displayName(b) : id; };
  function icon(id) {
    const s = el('span', 'fyd-ico'); s.setAttribute('aria-hidden', 'true');
    if (id.startsWith('affinite_')) { const i = el('img'); i.alt = ''; i.src = VillageAssets.buildingUrl(`affinity-${id.slice(9)}`, 256); s.appendChild(i); return s; }
    if (id === 'coins' || id === 'gems' || id === 'fragments') { s.textContent = { coins: '🪙', gems: '💎', fragments: '🔮' }[id]; return s; }
    const b = block(id); try { IconLibrary.render(s, b); } catch (_) { s.textContent = (b && b.icon) || ''; }
    return s;
  }

  /** @param {{ id, api, title: () => string, draw: (ui) => void, taken?: (now, before) => void, replay?: (result, ui, alive) => Promise,
   *   read?: (body) => vue|null, send?: (kind, body) => Promise, errorText?: (code) => string|null, back?: () => boolean }} def
   * `read` / `send` / `errorText` (#232) : même fenêtre pour un écran réel dont l'API répond autrement ; `back` : un niveau de retour interne, false = fermer.
   * `replay` (#232) : rejoue à l'écran le résultat d'une action avant l'affichage du nouvel état ; aucune autre action pendant ce temps. */
  function create({ id, api, title, draw, taken, replay, read = d => d.trial, send = null, errorText = null, back = null }) {
    let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, key = null, clocks = [], shown = false;
    function take(d) { const was = data; data = d; seenAt = performance.now(); if (taken) taken(d, was); }
    const left = (job = data && data.job) => (job ? Math.max(0, job.endsAt - data.now - (performance.now() - seenAt)) : 0);
    const halt = () => { clocks.forEach(clearInterval); clocks = []; };
    async function open(done) {
      if (root) return;
      opener = document.activeElement; onClose = done || null; data = null; msg = null; key = null; shown = false;
      root = el('div', 'wc-modal fyd-modal'); root.id = id;
      root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', `${id}-title`);
      root.addEventListener('keydown', keys);
      body = el('div', 'wc-box fyd-box'); root.appendChild(body); document.body.appendChild(root);
      document.addEventListener('visibilitychange', wake);
      render(); await load();
    }
    function wake() { if (!document.hidden && root && data && !busy) load(); }
    async function load() {
      let r = null;
      try { r = await _apiFetch('GET', api); } catch (_) { r = null; }
      if (!root || busy) return;   // une action est partie entre-temps : sa réponse est plus récente
      if (r && r.ok) { take(read(r.data) || r.data); msg = null; } else msg = tr('net');
      render();
    }
    function keys(e) {
      if (e.key === 'Escape') { e.preventDefault(); if (!(back && back())) close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...root.querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
      if (!a) return;
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
    function close() {
      if (!root) return;
      halt(); document.removeEventListener('visibilitychange', wake);
      root.remove(); root = null; body = null;
      if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
      if (opener && document.contains(opener)) opener.focus();
      if (onClose) onClose();
    }
    /** Une action à la fois ; sans réponse, la même clé est renvoyée : rien n'est joué deux fois. */
    async function act(kind, extra = {}) {
      if (busy || !root) return;
      const what = `${kind} ${JSON.stringify(extra)}`; if (!key || key.what !== what) key = { what, req: reqId() };
      busy = true; msg = null;
      let r = null;
      const sent = { ...extra, requestId: key.req };
      try { r = await (send ? send(kind, sent) : _apiFetch('POST', `${api}/${kind}`, sent)); } catch (_) { r = null; }
      const mine = root;
      if (replay && mine && r && r.ok && r.data.result) { try { await replay(r.data.result, ui, () => root === mine); } catch (_) { /* rendu interrompu : l'état du serveur suit */ } }
      busy = false;
      if (!root || root !== mine) return;
      const now = r && r.data && read(r.data); if (now) take(now);
      if (r && r.data) key = null;
      if (!r || !r.ok) msg = (r && r.data && ((errorText && errorText(r.data.code)) || r.data.error)) || tr('net');
      render();
      return r;
    }
    function render() {
      if (!root) return;
      const kept = shown && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;   // premier affichage : l'action, pas ✕
      shown = !!data;
      halt(); body.textContent = '';
      const head = el('header', 'wc-head'), h = el('h2', null, title()), x = btn('wc-close', '✕', close, 'close');
      h.id = `${id}-title`; x.setAttribute('aria-label', tr('close')); head.append(h, x); body.appendChild(head);
      const mode = data && DigModeBadge.node(data.mode, lang()); if (mode) body.appendChild(mode);
      const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status'); body.appendChild(m);
      if (data) draw(ui);
      else body.appendChild(msg ? btn('btn btn-primary wc-go', tr('retry'), () => { msg = null; render(); load(); }, 'main') : el('p', 'wc-note', tr('loading')));
      (body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="main"]:not(:disabled)') || x).focus({ preventScroll: true });
      if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    }
    /** Objets décrits par l'essai (`items` : noms, image) ; les blocs viennent du catalogue du jeu. */
    const pick = names => (names && (names[lang()] || names.en || names.fr)) || '';
    const nameOf = k => { const it = data && data.items && data.items[k]; return it ? pick(it.names) : matName(k); };
    function iconOf(k) {
      const it = data && data.items && data.items[k];
      if (!it) return icon(k);
      const s = el('span', 'fyd-ico'); s.setAttribute('aria-hidden', 'true');
      if (it.image) { const i = el('img'); i.alt = ''; i.src = it.image; s.appendChild(i); } else s.textContent = it.icon || '';
      return s;
    }
    /** Coûts illustrés : payés avec le stock d'essai. */
    function cost(recipe) {
      const list = el('ul', 'fyd-cost'), add = (k, q, have, label) => { const li = el('li', have < q ? 'is-lack' : null); li.append(iconOf(k)); if (label) li.append(el('span', null, label)); li.append(el('b', null, num(q))); list.appendChild(li); };
      for (const k of ['coins', 'gems', 'fragments']) if (recipe[k] > 0) add(k, recipe[k], data.stock[k]);
      for (const [k, q] of Object.entries(recipe.materials)) add(k, q, data.stock.materials[k] ?? 0, ui.name(k));
      return list;
    }
    /** Travail en cours : texte, barre, et relecture du serveur à l'échéance. Plusieurs à la fois (#233) : un appel par travail. */
    function progress(label, job = data.job) {
      const p = el('p', 'fyd-busy'), txt = el('span'), bar = el('span', 'fyd-bar'), fill = el('span'), total = Math.max(1, job.endsAt - job.startedAt);
      bar.appendChild(fill); p.append(txt, bar);
      const show = l => { txt.textContent = label(dur(l)); fill.style.width = `${Math.min(100, 100 - l / total * 100)}%`; };
      const clock = setInterval(() => { const l = left(job); show(l); if (l <= 0 && !busy) { clearInterval(clock); load(); } }, 500);
      clocks.push(clock); show(left(job));
      return p;
    }
    const ui = { get data() { return data; }, get body() { return body; }, left, act, cost, progress, name: nameOf, pick, el, btn, icon: iconOf, num, dur, tr, redraw: () => render() };
    return { open, close, redraw: render, reload: load, isOpen: () => !!root };
  }
  return { create, translator, strip, el, btn, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigQuickTrial;
