/**
 * foundryTrial.js — Essai gratuit de la Fonderie (#203). Fenêtre plein écran ouverte depuis le catalogue du village, l'écran Fonte ou l'achat du terrain.
 * Deux vues : `place` (poser la Fonderie sur une copie du terrain) et `smelt` (la Fonte, un seul lot, avant comme après la pose). Tout vient du serveur
 * (GET /api/foundry) ; la géométrie est celle du village (VillageGrid), l'image du fourneau celle de la Fonte (#181). File unitaire comme en vrai : un lingot par intervalle. Aucune règle ici.
 */
const DigFoundry = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Fonderie', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', try: 'Essayer gratuitement', try_it: 'Essai accéléré', resume: 'Reprendre l\'essai', free: 'Essai gratuit, rien n\'est construit', card: 'Un bâtiment rien que pour fondre tes lingots.',
      where: 'Touche la carte pour choisir la place.', loan: 'Terrain prêté pour l\'essai.', full: 'Ton village est plein : une parcelle t\'est prêtée pour l\'essai.', put: 'Poser ici', move: 'Déplacer', later: 'Fondre depuis la Forge', back: 'Choisir la place', cancel: 'Garder la place actuelle',
      bad: 'La Fonderie ne tient pas ici.', map: 'Copie de ton village. Flèches du clavier : déplacer la Fonderie.', up: 'Monter', down: 'Descendre', left: 'Aller à gauche', right: 'Aller à droite', pos: 'Place libre', nopos: 'Place occupée',
      at_forge: 'Fonte depuis la Forge', at_foundry: 'Fonte dans ta Fonderie', kept: 'Ton lot continue ici, sans rien perdre.', stock: 'Inventaire d\'essai : {n}', need: '{n} × {item}', have: '({n} en stock)', gives: '→ {n} × {item}', real: '{t} en vrai', trial: '{t} ici', less: 'Un de moins', more: 'Un de plus', go: 'Fondre ×{n}', busy: 'Prochain lingot : {t}', out: 'Stock prêt : {n} / {m}', batch: 'Lot : {n} / {m} lingots sortis', filled: 'Stock plein : récupère tes lingots pour relancer la fonte.', collect: 'Récupérer ×{n}', lack: 'Plus assez de minerais d\'essai : recommence l\'essai.', paused: 'La fonte est en pause.', reset: 'Recommencer l\'essai',
      help: 'Comment ça marche', h1: 'La recette et la production sont celles d\'une vraie Fonderie de niveau 1 : un lingot à la fois, {n} au plus dans le stock prêt. Ici, le temps passe {s} fois plus vite.', h2: 'Ton vrai village et ta vraie fonte ne changent pas.', h3: 'Il n\'y a qu\'un seul fourneau : poser la Fonderie déplace la fonte, elle ne la double pas.' },
    en: { title: 'Foundry', close: 'Close', loading: 'Loading…', net: 'No connection: try again.', try: 'Try for free', try_it: 'Fast-forward trial', resume: 'Resume the trial', free: 'Free trial, nothing gets built', card: 'A building just for smelting your ingots.',
      where: 'Tap the map to choose a spot.', loan: 'Land on loan for the trial.', full: 'Your village is full: a plot is lent to you for the trial.', put: 'Place here', move: 'Move', later: 'Smelt from the Forge', back: 'Choose a spot', cancel: 'Keep the current spot',
      bad: 'The Foundry doesn\'t fit here.', map: 'Copy of your village. Arrow keys: move the Foundry.', up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', pos: 'Free spot', nopos: 'Spot taken',
      at_forge: 'Smelting from the Forge', at_foundry: 'Smelting in your Foundry', kept: 'Your batch carries on here, nothing is lost.', stock: 'Trial inventory: {n}', need: '{n} × {item}', have: '({n} in stock)', gives: '→ {n} × {item}', real: '{t} for real', trial: '{t} here', less: 'One less', more: 'One more', go: 'Smelt ×{n}', busy: 'Next ingot: {t}', out: 'Ready stock: {n} / {m}', batch: 'Batch: {n} / {m} ingots out', filled: 'Stock full: collect your ingots to restart smelting.', collect: 'Collect ×{n}', lack: 'Not enough trial ore left: restart the trial.', paused: 'Smelting is paused.', reset: 'Restart the trial',
      help: 'How it works', h1: 'The recipe and production are those of a real level 1 Foundry: one ingot at a time, up to {n} in the ready stock. Here, time runs {s} times faster.', h2: 'Your real village and your real smelting don\'t change.', h3: 'There is only one furnace: placing the Foundry moves smelting, it doesn\'t double it.' },
    nl: { title: 'Gieterij', close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', try: 'Gratis uitproberen', try_it: 'Versneld uitproberen', resume: 'Verder uitproberen', free: 'Gratis uitproberen, er wordt niets gebouwd', card: 'Een gebouw alleen om je staven te smelten.',
      where: 'Tik op de kaart om een plek te kiezen.', loan: 'Geleend terrein om uit te proberen.', full: 'Je dorp is vol: je krijgt een perceel te leen om uit te proberen.', put: 'Hier plaatsen', move: 'Verplaatsen', later: 'Smelten vanuit de Smederij', back: 'Plek kiezen', cancel: 'Huidige plek behouden',
      bad: 'De Gieterij past hier niet.', map: 'Kopie van je dorp. Pijltjestoetsen: de Gieterij verplaatsen.', up: 'Omhoog', down: 'Omlaag', left: 'Naar links', right: 'Naar rechts', pos: 'Vrije plek', nopos: 'Bezette plek',
      at_forge: 'Smelten vanuit de Smederij', at_foundry: 'Smelten in je Gieterij', kept: 'Je lading gaat hier verder, er gaat niets verloren.', stock: 'Proefinventaris: {n}', need: '{n} × {item}', have: '({n} op voorraad)', gives: '→ {n} × {item}', real: '{t} in het echt', trial: '{t} hier', less: 'Eén minder', more: 'Eén meer', go: 'Smelt ×{n}', busy: 'Volgende staaf: {t}', out: 'Klaar: {n} / {m}', batch: 'Lading: {n} / {m} staven klaar', filled: 'Voorraad vol: haal je staven op om verder te smelten.', collect: 'Ophalen ×{n}', lack: 'Niet genoeg proeferts meer: begin opnieuw.', paused: 'Het smelten ligt stil.', reset: 'Opnieuw beginnen',
      help: 'Hoe het werkt', h1: 'Recept en productie zijn die van een echte Gieterij van niveau 1: één staaf tegelijk, hoogstens {n} klaar op voorraad. Hier gaat de tijd {s} keer sneller.', h2: 'Je echte dorp en je echte smelten veranderen niet.', h3: 'Er is maar één oven: de Gieterij plaatsen verplaatst het smelten, het wordt niet verdubbeld.' },
    es: { title: 'Taller de fundición', close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', try: 'Probar gratis', try_it: 'Prueba acelerada', resume: 'Seguir con la prueba', free: 'Prueba gratuita, no se construye nada', card: 'Un edificio solo para fundir tus lingotes.',
      where: 'Toca el mapa para elegir el lugar.', loan: 'Terreno prestado para la prueba.', full: 'Tu aldea está llena: te prestamos una parcela para la prueba.', put: 'Colocar aquí', move: 'Mover', later: 'Fundir desde la Forja', back: 'Elegir el lugar', cancel: 'Mantener el lugar actual',
      bad: 'El taller no cabe aquí.', map: 'Copia de tu aldea. Flechas del teclado: mover el taller.', up: 'Subir', down: 'Bajar', left: 'Ir a la izquierda', right: 'Ir a la derecha', pos: 'Lugar libre', nopos: 'Lugar ocupado',
      at_forge: 'Fundir desde la Forja', at_foundry: 'Fundir en tu taller', kept: 'Tu lote sigue aquí, sin perder nada.', stock: 'Inventario de prueba: {n}', need: '{n} × {item}', have: '({n} en reserva)', gives: '→ {n} × {item}', real: '{t} de verdad', trial: '{t} aquí', less: 'Uno menos', more: 'Uno más', go: 'Fundir ×{n}', busy: 'Próximo lingote: {t}', out: 'Listos: {n} / {m}', batch: 'Lote: {n} / {m} lingotes hechos', filled: 'Reserva llena: recoge tus lingotes para seguir fundiendo.', collect: 'Recoger ×{n}', lack: 'No queda mineral de prueba suficiente: reinicia la prueba.', paused: 'La fundición está en pausa.', reset: 'Reiniciar la prueba',
      help: 'Cómo funciona', h1: 'La receta y la producción son las de un taller real de nivel 1: un lingote a la vez y hasta {n} listos en reserva. Aquí el tiempo pasa {s} veces más rápido.', h2: 'Tu aldea y tu fundición reales no cambian.', h3: 'Solo hay un horno: colocar el taller traslada el trabajo, no lo duplica.' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const tr = (k, v = {}) => String((TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; b.addEventListener('click', fn); return b; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const dur = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : m ? `${m} min${x ? ` ${x} s` : ''}` : `${x} s`; };
  const A = () => VillageAssets, G = () => VillageGrid;

  let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, view = 'place', ghost = null, qty = 1, key = null, clock = null, fx = null, note = null;
  /** Durées décomptées depuis la réponse du serveur, sans lire l'heure du téléphone. */
  function take(d) { data = d; seenAt = performance.now(); }
  const left = () => (data.job && data.job.endsAt != null ? Math.max(0, data.job.endsAt - data.now - (performance.now() - seenAt)) : 0);

  async function open(done) {
    if (root) return;
    opener = document.activeElement; onClose = done || null; data = null; msg = null; note = null; fx = null; key = null; ghost = null; qty = 1;
    root = el('div', 'wc-modal fdt-modal'); root.id = 'foundry-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'fdt-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box fdt-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', _wake);
    draw(); await load(true);
  }
  function _wake() { if (!document.hidden && root && data && !busy) load(); }
  async function load(first) {
    let r = null;
    try { r = await _apiFetch('GET', '/api/foundry'); } catch (_) { r = null; }
    if (!root || busy) return;   // une action est partie entre-temps : sa réponse est plus récente
    if (r && r.ok) { take(r.data); msg = null; if (first) view = data.placed || data.job || data.out ? 'smelt' : 'place'; } else msg = tr('net');
    draw();
  }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary, [tabindex="0"]')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    clearInterval(clock); document.removeEventListener('visibilitychange', _wake);
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (onClose) onClose();
  }

  /** Une action à la fois ; sans réponse, la même clé est renvoyée : jamais deux lots. */
  async function act(kind, payload = {}) {
    if (busy || !root) return null;
    const id = `${kind}:${JSON.stringify(payload)}`;
    if (!key || key.id !== id) key = { id, req: reqId() };
    busy = true; msg = null; note = null;
    body.querySelectorAll('button:not(.wc-close)').forEach(b => { b.disabled = true; });
    let r = null;
    try { r = await _apiFetch('POST', `/api/foundry/${kind}`, { ...payload, requestId: key.req }); } catch (_) { r = null; }
    busy = false;
    if (!root) return null;
    if (r && r.data && r.data.foundry) take(r.data.foundry);
    if (r && r.data) key = null;
    if (r && r.ok) return r.data;
    const code = r && r.data && r.data.code;
    msg = !r || !r.data ? tr('net') : ['collision', 'not_owned', 'out_of_world', 'bad_coords', 'crop'].includes(code) ? tr('bad') : code === 'missing' ? tr('lack') : code === 'recipe_off' ? tr('paused') : r.data.error || tr('net');
    draw();
    return null;
  }

  // ── Dessin ──
  function draw() {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    clearInterval(clock); body.textContent = '';
    const head = el('header', 'wc-head'), h = el('h2', null, tr('title')), x = btn('wc-close', '✕', close, 'close');
    h.id = 'fdt-title'; x.setAttribute('aria-label', tr('close')); head.append(h, x); body.appendChild(head);
    const mode = data && DigModeBadge.node(data.mode, lang()); if (mode) body.appendChild(mode);
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status'); body.appendChild(m);
    if (!data) body.appendChild(msg ? btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(true); }) : el('p', 'wc-note', tr('loading')));
    else { if (view === 'place') drawPlace(); else drawSmelt(); drawHelp(); }
    (body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="main"]:not(:disabled)') || x).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  const fits = at => G().checkBuild(data.config, data.land, { ...data.size, kind: 'foundry', ...at }, data.land.taken).ok;

  function drawPlace() {
    const L = data.land, S = data.config.parcelSize, xs = L.parcels.map(p => p.px), ys = L.parcels.map(p => p.py);
    const x0 = Math.min(...xs) * S, y0 = Math.min(...ys) * S, W = (Math.max(...xs) + 1) * S - x0, H = (Math.max(...ys) + 1) * S - y0;
    if (!ghost) ghost = { ...(data.placed || L.suggest || { x: x0, y: y0 }) };
    body.appendChild(el('p', 'fdt-lead', L.lent ? tr('full') : L.loan ? tr('loan') : tr('where')));
    const map = el('div', 'fdt-map'), img = {};
    map.dataset.k = 'map'; map.tabIndex = 0; map.setAttribute('role', 'application'); map.setAttribute('aria-label', tr('map'));
    map.style.aspectRatio = `${W} / ${H}`; map.style.setProperty('--fdt-ratio', String(W / H));
    const put = (n, r) => { n.style.left = `${(r.x - x0) / W * 100}%`; n.style.top = `${(r.y - y0) / H * 100}%`; n.style.width = `${r.w / W * 100}%`; n.style.height = `${r.h / H * 100}%`; map.appendChild(n); return n; };
    for (const p of L.parcels) {
      const n = put(el('span', `fdt-parcel${L.lent && L.lent.px === p.px && L.lent.py === p.py ? ' is-lent' : ''}`), { x: p.px * S, y: p.py * S, w: S, h: S });
      n.style.backgroundImage = `url("${A().terrainUrl('grass', 128)}")`; n.style.setProperty('--fdt-n', String(S));
    }
    for (const c of L.taken) put(el('span', 'fdt-crop', '🌱'), c);
    for (const b of L.buildings) {
      const n = put(el('span', 'fdt-bld'), b), art = A().buildingAsset(b);
      if (art) { const i = el('img'); i.alt = ''; i.src = A().buildingUrl(art.file, 256); n.appendChild(i); } else n.classList.add('is-plain');
    }
    const g = put(el('span', 'fdt-ghost'), { ...ghost, ...data.size }), gi = el('img'); gi.alt = ''; gi.src = A().buildingUrl('foundry-1', 256); g.appendChild(gi);
    const state = el('p', 'fdt-state'), go = btn('btn btn-primary wc-go', tr('put'), async () => {
      const running = !!data.job, first = !data.placed, r = await act('place', { x: ghost.x, y: ghost.y });
      if (r) { ghost = null; view = 'smelt'; fx = 'placed'; note = running && first ? tr('kept') : null; draw(); root.scrollTop = 0; }
    }, 'main');
    state.setAttribute('role', 'status');
    const show = () => { put(g, { ...ghost, ...data.size }); const ok = fits(ghost); g.classList.toggle('is-bad', !ok); go.disabled = !ok; state.classList.toggle('is-bad', !ok); state.textContent = ok ? `✓ ${tr('pos')}` : `✕ ${tr('nopos')}`; };
    const to = (x, y) => { ghost = { x: Math.max(x0, Math.min(x0 + W - data.size.w, x)), y: Math.max(y0, Math.min(y0 + H - data.size.h, y)) }; show(); };
    map.addEventListener('click', e => { const r = map.getBoundingClientRect(); to(Math.round(x0 + (e.clientX - r.left) / r.width * W - data.size.w / 2), Math.round(y0 + (e.clientY - r.top) / r.height * H - data.size.h / 2)); });
    map.addEventListener('keydown', e => { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (d) { e.preventDefault(); to(ghost.x + d[0], ghost.y + d[1]); } });
    body.appendChild(map);
    const pad = el('div', 'fdt-pad');
    for (const [k, t, dx, dy] of [['left', '←', -1, 0], ['up', '↑', 0, -1], ['down', '↓', 0, 1], ['right', '→', 1, 0]]) { const b = btn('btn btn-secondary fdt-step', t, () => to(ghost.x + dx, ghost.y + dy), k); b.setAttribute('aria-label', tr(k)); pad.appendChild(b); }
    body.append(pad, state, go);
    body.appendChild(btn('btn btn-secondary wc-go', data.placed ? tr('cancel') : tr('later'), () => { ghost = null; msg = null; view = 'smelt'; draw(); }, 'other'));
    show();
  }

/** Nom et image d'un minerai : ceux du reste du jeu (catalogue des blocs, icônes illustrées). */
  const block = id => { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } };
  const matName = id => { const b = block(id); return b ? Blocks.displayName(b) : id; };
  function icon(id) { const b = block(id), s = el('span', 'fdt-ico'); s.setAttribute('aria-hidden', 'true'); try { IconLibrary.render(s, b); } catch (_) { s.textContent = (b && b.icon) || ''; } return s; }
  function drawSmelt() {
    const j = data.job, n = data.out, it = data.recipes.find(r => j && r.id === j.recipe) || data.recipes[0], name = loc(it.names), gain = fx && fx.gain, on = j && !j.paused;
    const where = el('div', 'fdt-where'); where.appendChild(el('b', null, tr(data.placed ? 'at_foundry' : 'at_forge')));
    where.appendChild(btn('btn btn-secondary fdt-small', tr(data.placed ? 'move' : 'back'), () => { ghost = null; msg = null; note = null; view = 'place'; draw(); }, 'spot'));
    body.appendChild(where);
    if (note) { const k = el('p', 'fdt-kept', note); k.setAttribute('role', 'status'); body.appendChild(k); }
    const scene = el('div', `vil-smelt fdt-scene${n ? ' is-ready' : ''}${on ? ' is-melting' : ''}${fx === 'light' ? ' fx-light' : fx === 'placed' ? ' fx-placed' : ''}`), pic = el('img', 'vil-smelt-pic');
    pic.alt = ''; pic.src = A().buildingUrl(on ? 'furnace-on' : 'furnace-off', 768); scene.appendChild(pic);
    if (n || gain) { const o = el('div', `vil-smelt-out${gain ? ' fx-gain' : ''}`), i = el('img'); i.src = it.image; i.alt = ''; o.append(i, el('b', null, gain ? `+${gain}` : `×${n}`)); scene.appendChild(o); }
    fx = null; body.appendChild(scene);
    const info = el('div', 'vil-smelt-info'), label = el('b', n ? 'vil-smelt-ready' : null, tr('out', { n, m: data.cap })); label.setAttribute('role', 'status');
    info.append(label, el('span', 'vil-muted', tr('stock', { n: data.stock[it.id] }))); body.appendChild(info);
    if (n) body.appendChild(btn('btn btn-primary wc-go', tr('collect', { n }), async () => { const r = await act('collect'); if (r) { fx = { gain: r.result.qty }; draw(); } }, 'main'));
    if (j) drawBusy(j);
    else if (it.enabled) drawForm(it, name);
    else body.appendChild(el('p', 'wc-note', tr('paused')));
  }
  function drawBusy(j) {
    if (j.paused) { const p = el('p', 'vil-smelt-full', tr('filled')); p.setAttribute('role', 'status'); body.appendChild(p); }
    else {
      const p = el('p', 'fdt-busy'), bar = el('span', 'fdt-bar'), fill = el('span'), txt = el('span'); let ended = false;
      bar.appendChild(fill); p.append(txt, bar); body.appendChild(p);
      const upd = () => { const l = left(); txt.textContent = tr('busy', { t: dur(l) }); fill.style.width = `${Math.min(100, 100 - l / Math.max(1, j.unitMs) * 100)}%`; if (l <= 0 && !ended) { ended = true; clearInterval(clock); setTimeout(() => { if (root && !busy) load(); }, 300); } };
      clock = setInterval(upd, 500); upd();
    }
    body.appendChild(el('p', 'vil-muted', tr('batch', { n: j.made, m: j.qty })));
  }
  function drawForm(it, name) {
    const can = Math.min(data.maxQty, ...Object.entries(it.materials).map(([m, q]) => Math.floor((data.stock[m] || 0) / q)));
    qty = Math.max(1, Math.min(Math.max(1, can), qty));
    const list = el('ul', 'fdt-cost');
    for (const [m, q] of Object.entries(it.materials)) { const li = el('li', (data.stock[m] || 0) < q * qty ? 'is-lack' : null), t = el('span'); t.append(el('b', null, tr('need', { n: q * qty, item: matName(m) })), ` ${tr('have', { n: data.stock[m] || 0 })}`); li.append(icon(m), t); list.appendChild(li); }
    body.appendChild(list);
    body.appendChild(el('p', 'vil-smelt-gives', `${tr('gives', { n: qty, item: name })} · ⏱ ${tr('real', { t: dur(it.minutes * 60000 * qty) })}, ${tr('trial', { t: dur(it.unitMs * qty) })}`));
    if (can < 1) { body.append(el('p', 'wc-note', tr('lack')), btn('btn btn-primary wc-go', tr('reset'), restart, 'main')); return; }
    const row = el('div', 'fdt-row'), step = (t, n, aria, k) => { const b = btn('btn btn-secondary fdt-step', t, () => { qty = n; draw(); }, k); b.setAttribute('aria-label', tr(aria)); b.disabled = n < 1 || n > can; return b; };
    row.append(step('−', qty - 1, 'less', 'less'), step('+', qty + 1, 'more', 'more'), btn('btn btn-primary', tr('go', { n: qty }), async () => { const r = await act('start', { recipe: it.id, qty, version: data.version }); if (r) { fx = 'light'; qty = 1; draw(); } }, data.out ? 'go' : 'main'));
    body.appendChild(row);
  }
  async function restart() { const r = await act('reset'); if (r) { ghost = null; qty = 1; view = 'place'; draw(); root.scrollTop = 0; } }
  function drawHelp() {
    const d = el('details', 'fdt-help'); d.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', null, tr('h1', { s: data.speed, n: data.cap })), el('p', null, tr('h2')), el('p', null, tr('h3')));
    if (view === 'smelt') d.appendChild(btn('btn btn-secondary fdt-small', tr('reset'), restart, 'reset'));
    body.appendChild(d);
  }
  return { open, close, tr, isOpen: () => !!root, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigFoundry;
