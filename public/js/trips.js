/**
 * trips.js — fiche de retour des {DIGLINGS} et historique de leurs sorties (#259).
 *
 *   - FICHE DE RETOUR : une seule fenêtre pour tous les retours. Rentrés → « Récolter » (rien n'est versé avant) ; récoltés → ce qui a été réellement reçu, avec sa
 *     provenance. Elle s'ouvre seule à un moment calme (`canOpen`, main.js) ; sinon une pastille « Butin prêt » attend. « Plus tard » n'est redemandé que pour un
 *     nouveau retour. Fermer = lu, sur tous les appareils ; le crédit n'en dépend pas.
 *   - HISTORIQUE : fenêtre (depuis Exploration et la fiche de retour) ou bloc de la fiche d'un {DIGLING}. Même liste, mêmes données (GET /api/trips).
 * Tout vient du serveur : quantités versées, bonus figés au départ. Rien n'est recalculé ni deviné ici.
 */
const DigTrips = (() => {
  'use strict';
  const TXT = {
    fr: { back_1: 'Retour de récolte', back_adv: 'Retour de découverte', back_n: '{n} {DIGLINGS} sont rentrés', ready: 'Butin prêt', ready_n: 'Butin prêt ({n})', unread: 'Butin reçu', wait: 'Butin à récupérer', wait_adv: 'Un lieu à découvrir', collect: 'Récupérer', collect_n: 'Récupérer ({n})', later: 'Plus tard', more_ready: '+ {n} autres', ok: 'OK', hist: 'Historique', hist_t: 'Historique des sorties', close: 'Fermer', got: 'Reçu et rangé dans ton inventaire', all: 'En tout', found: 'Lieu découvert', nothing: 'Aucune ressource cette fois', base: '{n} trouvé(s)', p_bag: '+{n} {b}', p_level: '+{n} niveau {l}', p_level0: '+{n} niveau', p_sure: '+{n} graine garantie', idle: '{b} : sans effet cette fois', no_detail: 'Détail des bonus indisponible pour cette sortie.', xp: '+{n} XP', up: 'Niveau {l} atteint !', only: 'Exclusif',
      f_who: '{DIGLING}', f_zone: 'Lieu', f_item: 'Ressource', f_days: 'Période', a_who: 'Tous les {DIGLINGS}', a_zone: 'Tous les lieux', a_item: 'Tout le butin', a_days: 'Depuis le début', d_1: 'Dernières 24 h', d_7: '7 derniers jours', d_30: '30 derniers jours', seeds: 'Toutes les graines', count_1: '1 sortie', count: '{n} sorties', since: 'depuis le {d}', none: 'Aucune sortie récupérée pour l\'instant.', none_f: 'Aucune sortie ne correspond.', reset: 'Tout afficher', more: 'Voir plus', err: 'Historique indisponible pour le moment.', retry: 'Réessayer', loading: 'Chargement…', dur: 'Durée', lvl: 'Niveau au départ', bags: 'Sacoches portées', net: 'Pas de réseau. Réessaie : rien ne sera compté deux fois.', k_adventure: 'Découverte', k_special: 'Sortie spéciale', k_long: 'Récolte longue', p_cart: '+{n} carriole', cart: 'Carriole', t_xp: 'XP', t_loot: 'Butins' },
    en: { back_1: 'Back from gathering', back_adv: 'Back from discovery', back_n: '{n} {DIGLINGS} are back', ready: 'Loot ready', ready_n: 'Loot ready ({n})', unread: 'Loot received', wait: 'Loot to collect', wait_adv: 'A place to discover', collect: 'Collect', collect_n: 'Collect ({n})', later: 'Later', more_ready: '+ {n} more', ok: 'OK', hist: 'History', hist_t: 'Trip history', close: 'Close', got: 'Received and stored in your inventory', all: 'In total', found: 'Place discovered', nothing: 'No resource this time', base: '{n} found', p_bag: '+{n} {b}', p_level: '+{n} level {l}', p_level0: '+{n} level', p_sure: '+{n} guaranteed seed', idle: '{b}: no effect this time', no_detail: 'Bonus details are not available for this trip.', xp: '+{n} XP', up: 'Level {l} reached!', only: 'Exclusive',
      f_who: '{DIGLING}', f_zone: 'Place', f_item: 'Resource', f_days: 'Period', a_who: 'All {DIGLINGS}', a_zone: 'All places', a_item: 'All loot', a_days: 'From the start', d_1: 'Last 24 h', d_7: 'Last 7 days', d_30: 'Last 30 days', seeds: 'All seeds', count_1: '1 trip', count: '{n} trips', since: 'since {d}', none: 'No trip collected yet.', none_f: 'No trip matches.', reset: 'Show all', more: 'Show more', err: 'History is not available right now.', retry: 'Try again', loading: 'Loading…', dur: 'Duration', lvl: 'Level at departure', bags: 'Satchels worn', net: 'No network. Try again: nothing will be counted twice.', k_adventure: 'Discovery', k_special: 'Special trip', k_long: 'Long gathering', p_cart: '+{n} cart', cart: 'Cart', t_xp: 'XP', t_loot: 'Loot' },
    nl: { back_1: 'Terug van het verzamelen', back_adv: 'Terug van ontdekking', back_n: '{n} {DIGLINGS} zijn terug', ready: 'Buit klaar', ready_n: 'Buit klaar ({n})', unread: 'Buit ontvangen', wait: 'Buit om op te halen', wait_adv: 'Een plek om te ontdekken', collect: 'Ophalen', collect_n: 'Ophalen ({n})', later: 'Later', more_ready: '+ {n} andere', ok: 'OK', hist: 'Logboek', hist_t: 'Logboek van de tochten', close: 'Sluiten', got: 'Ontvangen en opgeborgen in je inventaris', all: 'In totaal', found: 'Plek ontdekt', nothing: 'Deze keer geen grondstof', base: '{n} gevonden', p_bag: '+{n} {b}', p_level: '+{n} niveau {l}', p_level0: '+{n} niveau', p_sure: '+{n} gegarandeerd zaadje', idle: '{b}: geen effect deze keer', no_detail: 'Details van de bonussen zijn niet beschikbaar voor deze tocht.', xp: '+{n} XP', up: 'Niveau {l} bereikt!', only: 'Exclusief',
      f_who: '{DIGLING}', f_zone: 'Plek', f_item: 'Grondstof', f_days: 'Periode', a_who: 'Alle {DIGLINGS}', a_zone: 'Alle plekken', a_item: 'Alle buit', a_days: 'Vanaf het begin', d_1: 'Laatste 24 u', d_7: 'Laatste 7 dagen', d_30: 'Laatste 30 dagen', seeds: 'Alle zaden', count_1: '1 tocht', count: '{n} tochten', since: 'sinds {d}', none: 'Nog geen tocht opgehaald.', none_f: 'Geen enkele tocht past hierbij.', reset: 'Alles tonen', more: 'Meer tonen', err: 'Het logboek is nu niet beschikbaar.', retry: 'Opnieuw proberen', loading: 'Laden…', dur: 'Duur', lvl: 'Niveau bij vertrek', bags: 'Gedragen tassen', net: 'Geen netwerk. Probeer opnieuw: niets wordt dubbel geteld.', k_adventure: 'Ontdekking', k_special: 'Speciale tocht', k_long: 'Lange tocht', p_cart: '+{n} kar', cart: 'Kar', t_xp: 'XP', t_loot: 'Buit' },
    es: { back_1: 'De vuelta de la recolección', back_adv: 'De vuelta del descubrimiento', back_n: 'Han vuelto {n} {DIGLINGS}', ready: 'Botín listo', ready_n: 'Botín listo ({n})', unread: 'Botín recibido', wait: 'Botín por recoger', wait_adv: 'Un lugar por descubrir', collect: 'Recoger', collect_n: 'Recoger ({n})', later: 'Más tarde', more_ready: '+ {n} más', ok: 'OK', hist: 'Historial', hist_t: 'Historial de salidas', close: 'Cerrar', got: 'Recibido y guardado en tu inventario', all: 'En total', found: 'Lugar descubierto', nothing: 'Ningún recurso esta vez', base: '{n} encontrado(s)', p_bag: '+{n} {b}', p_level: '+{n} nivel {l}', p_level0: '+{n} nivel', p_sure: '+{n} semilla garantizada', idle: '{b}: sin efecto esta vez', no_detail: 'El detalle de las bonificaciones no está disponible para esta salida.', xp: '+{n} XP', up: '¡Nivel {l} alcanzado!', only: 'Exclusivo',
      f_who: '{DIGLING}', f_zone: 'Lugar', f_item: 'Recurso', f_days: 'Periodo', a_who: 'Todos los {DIGLINGS}', a_zone: 'Todos los lugares', a_item: 'Todo el botín', a_days: 'Desde el principio', d_1: 'Últimas 24 h', d_7: 'Últimos 7 días', d_30: 'Últimos 30 días', seeds: 'Todas las semillas', count_1: '1 salida', count: '{n} salidas', since: 'desde el {d}', none: 'Todavía no has recogido ninguna salida.', none_f: 'Ninguna salida coincide.', reset: 'Mostrar todo', more: 'Ver más', err: 'El historial no está disponible ahora.', retry: 'Reintentar', loading: 'Cargando…', dur: 'Duración', lvl: 'Nivel al salir', bags: 'Bolsas puestas', net: 'Sin red. Inténtalo de nuevo: nada se contará dos veces.', k_adventure: 'Descubrimiento', k_special: 'Salida especial', k_long: 'Recolección larga', p_cart: '+{n} carreta', cart: 'Carreta', t_xp: 'XP', t_loot: 'Botines' },
    it: { back_1: 'Ritorno dalla raccolta', back_adv: 'Ritorno dalla scoperta', back_n: '{n} {DIGLINGS} sono tornati', ready: 'Bottino pronto', ready_n: 'Bottino pronto ({n})', unread: 'Bottino ricevuto', wait: 'Bottino da ritirare', wait_adv: 'Un luogo da scoprire', collect: 'Ritira', collect_n: 'Ritira ({n})', later: 'Più tardi', more_ready: '+ altri {n}', ok: 'OK', hist: 'Cronologia', hist_t: 'Cronologia delle uscite', close: 'Chiudi', got: 'Ricevuto e riposto nel tuo inventario', all: 'In totale', found: 'Luogo scoperto', nothing: 'Nessuna risorsa questa volta', base: '{n} trovato/i', p_bag: '+{n} {b}', p_level: '+{n} livello {l}', p_level0: '+{n} livello', p_sure: '+{n} seme garantito', idle: '{b}: nessun effetto questa volta', no_detail: 'Il dettaglio dei bonus non è disponibile per questa uscita.', xp: '+{n} XP', up: 'Livello {l} raggiunto!', only: 'Esclusivo',
      f_who: '{DIGLING}', f_zone: 'Luogo', f_item: 'Risorsa', f_days: 'Periodo', a_who: 'Tutti i {DIGLINGS}', a_zone: 'Tutti i luoghi', a_item: 'Tutto il bottino', a_days: 'Dall\'inizio', d_1: 'Ultime 24 h', d_7: 'Ultimi 7 giorni', d_30: 'Ultimi 30 giorni', seeds: 'Tutti i semi', count_1: '1 uscita', count: '{n} uscite', since: 'dal {d}', none: 'Nessuna uscita ritirata per ora.', none_f: 'Nessuna uscita corrisponde.', reset: 'Mostra tutto', more: 'Mostra altro', err: 'La cronologia non è disponibile al momento.', retry: 'Riprova', loading: 'Caricamento…', dur: 'Durata', lvl: 'Livello alla partenza', bags: 'Borse indossate', net: 'Nessuna rete. Riprova: nulla verrà contato due volte.', k_adventure: 'Scoperta', k_special: 'Uscita speciale', k_long: 'Raccolta lunga', p_cart: '+{n} carretto', cart: 'Carretto', t_xp: 'XP', t_loot: 'Bottini' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const num = n => Number(n || 0).toLocaleString(lang());
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); if (k) b.dataset.k = k; return b; };
  const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };
  const date = (ms, o) => new Date(ms).toLocaleString(lang(), o), when = ms => date(ms, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), day = ms => new Date(ms).toLocaleDateString(lang(), { day: 'numeric', month: 'long' });
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const pic = (x, cls, lazy = true) => { const s = hide(el('span', cls)); if (x && x.image) { const i = el('img'); i.src = x.image; i.alt = ''; if (lazy) i.loading = 'lazy'; i.onerror = () => i.replaceWith(x.icon || '•'); s.appendChild(i); } else s.textContent = (x && x.icon) || '•'; return s; };
  const _block = id => { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } };
  const iname = (id, v) => { const t = _block(id); return (t && Blocks.displayName(t)) || loc((v.items[id] || {}).names) || id; };
  function iicon(id, v) {
    const it = v.items[id] || {}, t = !it.image && _block(id); if (!t) return pic(it, 'trp-ico');
    const s = hide(el('span', 'trp-ico')); try { if (typeof IconLibrary !== 'undefined') { IconLibrary.render(s, t); return s; } } catch (_) { /* glyphe */ }
    s.textContent = t.icon || '•'; return s;
  }
  const who = (id, v) => loc((v.diglings[id] || {}).names) || tr('f_who');
  const face = (id, v, cls, lazy) => { const d = v.diglings[id] || {}, p = pic(d, cls, lazy); return typeof DigCreatures !== 'undefined' && DigCreatures.resonate ? DigCreatures.resonate(p, d.resonance) : p; };

  // ── Butin d'une sortie : quantités versées, puis leur provenance ──
  const _part = (p, v) => (p.k === 'cart' ? `🛒 ${tr('p_cart', { n: num(p.qty) })}` : p.k === 'bag' ? tr('p_bag', { n: num(p.qty), b: loc((v.bags[p.id] || {}).names).toLowerCase() }) : p.k === 'sure' ? tr('p_sure', { n: num(p.qty) }) : p.level ? tr('p_level', { n: num(p.qty), l: num(p.level) }) : tr('p_level0', { n: num(p.qty) }));
  function lootList(t, v, fresh) {
    const ul = el('ul', `trp-loot${fresh ? ' is-new' : ''}`);
    for (const l of t.loot) {
      const li = el('li', `trp-item rar-${(v.items[l.item] || {}).rarity || 'commun'}`), txt = el('span', 'trp-item-txt'); txt.appendChild(el('b', null, iname(l.item, v)));
      if (l.only) txt.appendChild(el('small', 'trp-only', `❄️ ${tr('only')}`));
      if (l.parts && l.parts.length) txt.appendChild(el('small', 'trp-parts', [...(l.base > 0 ? [tr('base', { n: num(l.base) })] : []), ...l.parts.map(p => _part(p, v))].join(' · ')));
      li.append(iicon(l.item, v), txt, el('b', 'trp-qty', `×${num(l.qty)}`)); ul.appendChild(li);
    }
    return ul;
  }
  function details(t, v, fresh) {
    if (t.kind === 'adventure') { const p = el('p', 'trp-found'); p.append(hide(el('span', null, '🧭 ')), el('span', null, `${tr('found')} : `), el('b', null, loc(t.place.names))); return [p, ...sickNote(t, fresh)]; }
    const out = [t.loot.length ? lootList(t, v, fresh) : el('p', 'wc-note', tr('nothing'))];
    for (const id of t.idle || []) out.push(el('p', 'trp-line', tr('idle', { b: loc((v.bags[id] || {}).names) })));
    if (!t.detail) out.push(el('p', 'trp-line', tr('no_detail')));
    if (t.xp) { const p = el('p', `trp-xp${t.levelUp ? ' is-up' : ''}`); p.appendChild(el('b', null, tr('xp', { n: num(t.xp) }))); if (t.levelUp) p.appendChild(el('span', null, tr('up', { l: num(t.levelUp) }))); out.push(p); }
    out.push(...sickNote(t, fresh)); return out;
  }
  /** #279 — rentré malade ; soignable directement depuis la fiche de retour. */
  const sickNote = (t, fresh) => (t.sick && typeof DigClimate !== 'undefined' ? [DigClimate.tripNote(t.sick, t.creature, fresh ? { done: async () => { try { deps.onCollected(); } catch (_) { /* écrans fermés */ } await refresh(); if (win) draw(); }, leave: () => { if (win) win.close(); leaveAll(); } } : null)] : []);
  /** Vers le village : ferme les fenêtres ouvertes dessous (Exploration). */
  const leaveAll = () => { try { if (typeof DigAdventures !== 'undefined') DigAdventures.close(); } catch (_) { /* déjà fermée */ } };
  const chips = (totals, v) => { const ul = el('ul', 'trp-sum'); for (const x of totals) { const li = el('li'); li.append(iicon(x.item, v), el('span', 'trp-sum-n', iname(x.item, v)), el('b', null, `×${num(x.qty)}`)); ul.appendChild(li); } return ul; };

  // ── Fenêtre commune (Échap, Retour du téléphone, focus gardé dedans) ──
  function modal(id, onClose) {
    const root = el('div', 'wc-modal trp-modal'), box = el('div', 'wc-box trp-box'), opener = document.activeElement; root.id = id; root.tabIndex = -1;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', `${id}-t`); root.dataset.backDepth = '1'; root.appendChild(box);
    const close = () => { if (!root.isConnected) return; root.remove(); if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync(); const under = opener && opener !== document.body && document.contains(opener) ? opener : [...document.querySelectorAll('.wc-modal')].pop(); if (under) { if (under !== opener && !under.hasAttribute('tabindex')) under.tabIndex = -1; under.focus({ preventScroll: true }); } onClose(); };   // bouton redessiné entre-temps : la fenêtre du dessous reprend Échap et Tab
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...root.querySelectorAll('button:not(:disabled), summary, select')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1]; if (!a) return;
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    const head = title => { const h = el('header', 'wc-head'), t = el('h2', null, title), x = btn('wc-close', '✕', close, 'close'); t.id = `${id}-t`; x.setAttribute('aria-label', tr('close')); h.append(t, x); return h; };
    document.body.appendChild(root); if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    return { root, box, close, head };
  }

  // ── Fiche de retour ──
  let deps = { api: null, canOpen: () => false, chipOn: () => false, onCollected: () => {} }, state = null, win = null, busy = false, later = new Set(), wake = 0, loop = 0, key = null, seq = 0;
  const LATER = 'dig_trips_later';
  const _fresh = () => !!state && (state.trips.length > 0 || state.ready.some(r => !later.has(r.uuid)));
  async function _get(url) { let r = null; try { r = await deps.api('GET', url); } catch (_) { r = null; } return r; }
  /** Relit les retours. Après un départ, un retour attendu, au réveil de la page : une seule petite lecture, jamais une boucle. */
  async function refresh() {
    if (!deps.api) return null;
    const mine = ++seq, r = await _get('/api/trips/recap'); if (mine !== seq) return null;
    if (r && r.ok && r.data && Array.isArray(r.data.trips)) _take(r.data);
    else if (r && (r.status === 401 || r.status === 404)) reset();
    else { clearTimeout(wake); wake = setTimeout(refresh, 60_000); return null; }
    return state;
  }
  function _take(d) {
    state = d; clearTimeout(wake);
    if (d.nextMs != null) wake = setTimeout(refresh, Math.min(d.nextMs + 1200, 2_000_000_000));
    _watch(); chip();
  }
  function reset() { seq++; state = null; clearTimeout(wake); clearTimeout(loop); loop = 0; if (win) { win.quiet = true; win.close(); } chip(); }
  /** Tant qu'un retour n'a pas été montré : ouverture au premier moment calme, après une relecture (un autre appareil a pu s'en charger). */
  function _watch() {
    clearTimeout(loop); loop = 0; if (!_fresh() || win) return;
    loop = setTimeout(async () => { loop = 0; chip(); if (!_fresh() || win) return; if (deps.canOpen()) { await refresh(); if (_fresh() && !win && deps.canOpen()) open(); } if (!win) _watch(); }, 1500);
  }
  function chip() {
    let c = document.getElementById('trips-chip'); const n = state ? state.readyCount : 0, on = !!state && (n > 0 || state.trips.length > 0) && !win && deps.chipOn();
    if (!on) { if (c) c.hidden = true; return; }
    if (!c) { c = btn('', null, () => open(), null); c.id = 'trips-chip'; c.append(hide(el('span', null, '🎒')), el('span', 'trp-chip-l')); document.body.appendChild(c); }
    const label = n > 1 ? tr('ready_n', { n: num(n) }) : tr(n ? 'ready' : 'unread'), l = c.querySelector('.trp-chip-l'); if (l.textContent !== label) l.textContent = label;
    c.hidden = false;
  }
  /** Ouvre la fiche : ce qui reste à récolter d'abord, sinon ce qui a été reçu. `received` : montre seulement le reçu (récolte faite depuis un autre écran). */
  function open(received = false) {
    if (win || !state || !(state.trips.length || state.ready.length)) return false;
    const ask = !received && state.ready.length > 0;
    win = modal('trips-recap', _closed); win.stage = ask ? 'ready' : 'got'; win.shown = [];
    chip(); draw(); return true;
  }
  function _closed() {
    const w = win; win = null; if (w.quiet) return;
    if (w.stage === 'ready') { later = new Set(state ? state.ready.map(r => r.uuid) : []); try { localStorage.setItem(LATER, JSON.stringify([...later])); } catch (_) { /* gardé pour la session */ } }
    else if (w.shown.length) { const ids = w.shown; if (state) state.trips = state.trips.filter(t => !ids.includes(t.uuid)); deps.api('POST', '/api/trips/seen', { trips: ids }).catch(() => null).then(refresh); }
    chip(); _watch();
  }
  function draw(msg) {
    const { box, root } = win, v = state, ready = win.stage === 'ready', n = ready ? v.readyCount : v.trips.length; box.textContent = '';
    box.appendChild(win.head(n > 1 ? tr('back_n', { n: num(n) }) : tr((ready ? v.ready : v.trips)[0]?.kind === 'adventure' ? 'back_adv' : 'back_1')));
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status'); box.appendChild(m);
    const foot = el('div', 'trp-foot');
    if (ready) {
      const ul = el('ul', `trp-back${n === 1 ? ' is-one' : ''}`);
      for (const r of v.ready) { const li = el('li'), t = el('span', 'trp-txt'); if (r.place && r.place.thumb) li.style.backgroundImage = `linear-gradient(90deg, rgba(20, 24, 38, 0.94) 30%, rgba(20, 24, 38, 0.62)), url("${r.place.thumb}")`; t.append(el('b', null, who(r.creature, v)), el('span', null, r.place ? `${loc(r.place.names)}${r.kind === 'long' ? ` · ${tr('k_long')}` : ''}` : tr('k_adventure')), el('small', null, `🎒 ${tr(r.kind === 'adventure' ? 'wait_adv' : 'wait')}`)); li.append(face(r.creature, v, 'trp-face', false), t); ul.appendChild(li); }
      box.appendChild(ul); if (v.readyCount > v.ready.length) box.appendChild(el('p', 'wc-note', tr('more_ready', { n: num(v.readyCount - v.ready.length) })));
      const go = btn('btn btn-primary wc-go', n > 1 ? tr('collect_n', { n: num(n) }) : tr('collect'), collect, 'main'); go.disabled = busy; foot.append(go, btn('btn btn-secondary wc-go', tr('later'), win.close, 'later'));
    } else {
      win.shown = v.trips.map(t => t.uuid);
      const sum = new Map(); for (const t of v.trips) for (const l of t.loot || []) sum.set(l.item, (sum.get(l.item) || 0) + l.qty);
      if (sum.size) box.appendChild(el('p', 'trp-ok', `✓ ${tr('got')}`));
      if (n > 1 && sum.size) { const s = el('section', 'wc-card trp-all'); s.append(el('h3', null, tr('all')), chips([...sum].map(([item, qty]) => ({ item, qty })).sort((a, b) => b.qty - a.qty), v)); box.appendChild(s); }
      for (const t of v.trips) {
        const s = el('section', `wc-card trp-one${n === 1 ? ' is-solo' : ''}`), h = el('div', 'trp-scene'), tx = el('span', 'trp-txt'), im = n === 1 ? t.place.image || t.place.thumb : t.place.thumb; if (im) h.style.backgroundImage = `linear-gradient(180deg, rgba(20, 24, 38, 0.1), rgba(20, 24, 38, 0.86)), url("${im}")`;
        tx.append(el('h3', null, who(t.creature, v)), el('span', null, loc(t.place.names))); h.append(face(t.creature, v, 'trp-face', false), tx); s.append(h, ...details(t, v, true)); box.appendChild(s);
      }
      foot.append(btn('btn btn-primary wc-go', tr('ok'), win.close, 'main'), btn('trp-link', `🕘 ${tr('hist')}`, () => { win.close(); history(); }, 'hist'));
    }
    box.appendChild(foot); root.scrollTop = 0; (box.querySelector('[data-k="main"]:not(:disabled)') || box.querySelector('[data-k="close"]')).focus({ preventScroll: true });
  }
  async function collect() {
    if (busy || !win) return; busy = true; key = key || reqId(); draw();
    let r = null; try { r = await deps.api('POST', '/api/trips/collect', { requestId: key }); } catch (_) { r = null; }
    busy = false; if (r) key = null;
    const ok = r && r.ok && r.data && Array.isArray(r.data.trips); if (ok) { seq++; _take(r.data); try { deps.onCollected(); } catch (_) { /* écrans fermés */ } }
    if (!win) return;
    if (ok && state.trips.length) { win.stage = 'got'; draw(); } else if (ok) { win.quiet = true; win.close(); chip(); } else draw(tr('net'));
  }
  /** Butin récolté depuis une autre page (fiche, galerie, Exploration) : la même fiche de retour. Faux si elle n'a pas pu être lue. */
  async function show() { if (win) return false; const s = await refresh(); return !!s && s.trips.length > 0 && open(true); }

  // ── Historique ──
  const _lists = new Map();   // {DIGLING} (ou '' : tous) → liste ; garde filtres et pages quand la fiche est redessinée
  function list(creature = '') {
    let s = _lists.get(creature);
    if (!s) { s = { creature, node: el('div', 'trp-hist'), f: { creature: '', zone: '', item: '', days: '' }, rows: [], meta: null, names: { items: {}, diglings: {}, bags: {} }, next: null, busy: false, err: false, seq: 0 }; _lists.set(creature, s); }
    load(s); return s.node;
  }
  async function load(s, more = false) {
    const q = new URLSearchParams(), mine = ++s.seq, f = { ...s.f, ...(s.creature ? { creature: s.creature } : {}) };
    for (const [k, x] of Object.entries(f)) if (x) q.set(k, x);
    if (more && s.next) q.set('before', s.next);
    s.busy = true; s.err = false; paint(s);
    const r = await _get(`/api/trips${String(q) ? `?${q}` : ''}`); if (mine !== s.seq) return;
    s.busy = false; s.err = !(r && r.ok && r.data && Array.isArray(r.data.trips));
    if (!s.err) { const d = r.data; for (const k of ['items', 'diglings', 'bags']) Object.assign(s.names[k], d[k]); s.next = d.next; if (more) s.rows.push(...d.trips); else { s.meta = d; s.rows = d.trips; } }
    paint(s);
  }
  function _select(s, k, all, opts) {
    const l = el('label', 'trp-f'), x = el('select', 'dst-sel'); l.append(el('span', null, tr(`f_${k === 'creature' ? 'who' : k}`)), x); x.dataset.k = `f-${k}`;
    for (const [v, t] of [['', all], ...opts]) { const o = el('option', null, t); o.value = v; x.appendChild(o); }
    x.value = s.f[k]; x.addEventListener('change', () => { s.f[k] = x.value; load(s); }); return l;
  }
  const _az = a => a.sort((x, y) => x[1].localeCompare(y[1], lang()));
  function paint(s) {
    const n = s.node, m = s.meta, v = s.names, had = n.contains(document.activeElement) ? document.activeElement.dataset.k || '' : null, opened = new Set([...n.querySelectorAll('details[open]')].map(d => d.dataset.uuid)), out = [], filtered = Object.values(s.f).some(Boolean);
    n.setAttribute('aria-busy', String(s.busy));
    if (m && (m.since || filtered)) {
      const bar = el('div', 'trp-bar'), F = m.filters;
      if (!s.creature && F.creatures.length > 1) bar.appendChild(_select(s, 'creature', tr('a_who'), _az(F.creatures.map(id => [id, who(id, v)]))));
      if (F.zones.length > 1) bar.appendChild(_select(s, 'zone', tr('a_zone'), F.zones.map(z => [z.id, loc(z.names)])));
      if (F.items.length > 1) bar.appendChild(_select(s, 'item', tr('a_item'), [...(F.seeds ? [['seeds', tr('seeds')]] : []), ..._az(F.items.map(i => [i, iname(i, v)]))]));
      bar.appendChild(_select(s, 'days', tr('a_days'), F.days.map(d => [String(d), tr(`d_${d}`)]))); out.push(bar);
      const c = el('p', 'trp-count'); c.append(el('b', null, m.count === 1 ? tr('count_1') : tr('count', { n: num(m.count) })), el('span', null, m.since && !s.f.days ? ` ${tr('since', { d: day(m.since) })}` : '')); out.push(c);
      if (m.totals.length) out.push(chips(m.totals, v));
    }
    if (s.rows.length) { const g = el('div', 'trp-rows'); for (const t of s.rows) g.appendChild(row(t, v, !!s.creature, opened.has(t.uuid))); out.push(g); }
    else if (s.busy) out.push(el('p', 'wc-note', tr('loading')));
    else if (!s.err) { out.push(el('p', 'wc-note', tr(filtered ? 'none_f' : 'none'))); if (filtered) out.push(btn('btn btn-secondary wc-go', tr('reset'), () => { s.f = { creature: '', zone: '', item: '', days: '' }; load(s); }, 'reset')); }
    if (s.err) out.push(el('p', 'wc-note', tr('err')), btn('btn btn-secondary wc-go', tr('retry'), () => load(s), 'retry'));
    else if (s.next) { const b = btn('btn btn-secondary wc-go', tr('more'), () => load(s, true), 'more'); b.disabled = s.busy; out.push(b); }
    n.replaceChildren(...out);
    if (had === null) return;   // le focus n'était pas dans la liste
    const back = (had && n.querySelector(`[data-k="${had}"]:not(:disabled)`)) || n.closest('.trp-modal'); if (back) back.focus({ preventScroll: true });   // bouton disparu : Échap et Tab restent dans la fenêtre
  }
  function row(t, v, one, isOpen) {
    const d = el('details', `trp-row is-${t.kind}`), s = el('summary'), tx = el('span', 'trp-txt'), got = el('span', 'trp-got'), inside = el('div', 'trp-more'), facts = el('dl', 'trp-facts'), fact = (a, b) => facts.append(el('dt', null, a), el('dd', null, b)); d.dataset.uuid = t.uuid; d.open = isOpen;
    const place = `${loc(t.place.names)}${t.kind === 'harvest' ? '' : ` · ${tr(`k_${t.kind}`)}`}`;
    tx.append(el('b', null, one ? place : who(t.creature, v)), ...(one ? [] : [el('span', null, place)]), el('small', null, when(t.at)));
    if (t.kind === 'adventure') got.append(el('span', 'trp-mini', `🧭 ${tr('found')}`)); else for (const l of t.loot) { const g = el('span', 'trp-mini'); g.append(iicon(l.item, v), el('b', null, `×${num(l.qty)}`)); g.setAttribute('role', 'img'); g.setAttribute('aria-label', `${iname(l.item, v)} ×${num(l.qty)}`); got.appendChild(g); }
    s.append(one ? pic({ image: t.place.thumb, icon: t.place.icon }, 'trp-pic is-place') : face(t.creature, v, 'trp-pic'), tx, got);
    if (typeof DigCreatures !== 'undefined') fact(tr('dur'), typeof DigStats !== 'undefined' ? DigStats.exact(t.durationMs) : DigCreatures.dur(t.durationMs));
    if (t.weather && typeof DigClimate !== 'undefined') fact(DigClimate.say('title'), `${loc(t.weather.names)} · ${DigClimate.shift(t.weather.pct)}`);   // #283
    if (t.level) fact(tr('lvl'), num(t.level)); if (t.cart) fact(tr('cart'), loc((v.bags[t.cart] || {}).names)); if (t.bags) fact(tr('bags'), t.bags.map(b => loc((v.bags[b] || {}).names)).join(', '));
    inside.append(...details(t, v, false), facts); d.append(s, inside); return d;
  }
  /** Fenêtre d'historique de tout le compte, ou d'un {DIGLING}. */
  function history(creature = '') {
    if (document.getElementById('trips-history')) return;
    const w = modal('trips-history', () => {}); w.box.append(w.head(tr('hist_t')), list(creature)); w.box.querySelector('[data-k="close"]').focus({ preventScroll: true });
  }

  /** Entrée « Historique » des autres écrans. */
  const historyButton = () => btn('trp-link', `🕘 ${tr('hist')}`, () => history(), 'history');

  function init(d) {
    deps = { ...deps, ...d }; try { later = new Set(JSON.parse(localStorage.getItem(LATER)) || []); } catch (_) { later = new Set(); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state) refresh(); });
  }
  return { init, refresh, reset, open, show, history, historyButton, list, chip, tr, isOpen: () => !!win, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigTrips;
