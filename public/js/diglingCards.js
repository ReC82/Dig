/**
 * diglingCards.js — « Mes Diglings » : galerie de cartes, recherche, filtres et tri (#252). UNE seule vue, montée par creatures.js dans Collection et
 * dans le village (maison, bulle de la carte). Toucher une carte ouvre la fiche (creatures.js) ; rien n'est décidé ici : états, stamina et butins
 * viennent du serveur. Filtres et tri portent sur TOUS les Diglings reçus, l'affichage se fait par lots.
 */
const DigDiglingCards = (() => {
  'use strict';
  const LOT = 24, RANK = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
  const TXT = {
    fr: { search: 'Nom ou numéro', sort: 'Trier', filters: 'Rechercher, trier, filtrer', free: 'Disponibles', exp: 'En récolte', adv: 'En découverte', loot: 'Butin prêt', found: 'Découverte prête', camp: 'Au camp', fight: 'Au combat', sick: 'Malade', rest: 'Au repos',
      by_recent: 'Récents', by_level: 'Niveau', by_name: 'Nom', by_rarity: 'Rareté', by_stamina: 'Stamina', type: 'Type', rarity: 'Rareté', diet: 'Régime', res: 'Résonance', origin: 'Provenance', any: 'Tous', fav: 'Favoris seulement', fav_add: 'Ajouter aux favoris', fav_del: 'Retirer des favoris',
      none: 'Aucun {DIGLING} ne correspond.', reset: 'Effacer les filtres', count: '{n} sur {t}', more: 'Voir la suite ({n})', claim: 'Récupérer', discover: 'Révéler', claim_all: 'Tout récupérer ({n})', got_all: '{n} retours récupérés', left: 'Encore {n} à récupérer.', lvl_up: '{d} passe niveau {l}',
      stale: 'Hors ligne : dernier état connu.', retry: 'Réessayer', trials: 'Essais', states: 'Filtrer par activité', level: 'Niv. {n}', place_new: 'Nouveau lieu', go_explore: 'Exploration', go_caves: 'Grottes', go_survival: 'Survie', go_seals: 'Sceaux' },
    en: { search: 'Name or number', sort: 'Sort', filters: 'Search, sort, filter', free: 'Available', exp: 'Gathering', adv: 'Discovering', loot: 'Loot ready', found: 'Discovery ready', camp: 'At the camp', fight: 'In a fight', sick: 'Sick', rest: 'Resting',
      by_recent: 'Recent', by_level: 'Level', by_name: 'Name', by_rarity: 'Rarity', by_stamina: 'Stamina', type: 'Type', rarity: 'Rarity', diet: 'Diet', res: 'Resonance', origin: 'Origin', any: 'All', fav: 'Favourites only', fav_add: 'Add to favourites', fav_del: 'Remove from favourites',
      none: 'No {DIGLING} matches.', reset: 'Clear filters', count: '{n} of {t}', more: 'Show more ({n})', claim: 'Collect', discover: 'Reveal', claim_all: 'Collect all ({n})', got_all: '{n} returns collected', left: '{n} more to collect.', lvl_up: '{d} reaches level {l}',
      stale: 'Offline: last known state.', retry: 'Try again', trials: 'Trials', states: 'Filter by activity', level: 'Lv. {n}', place_new: 'New place', go_explore: 'Explore', go_caves: 'Caves', go_survival: 'Survival', go_seals: 'Seals' },
    nl: { search: 'Naam of nummer', sort: 'Sorteren', filters: 'Zoeken, sorteren, filteren', free: 'Beschikbaar', exp: 'Verzamelt', adv: 'Op ontdekking', loot: 'Buit klaar', found: 'Ontdekking klaar', camp: 'In het kamp', fight: 'In gevecht', sick: 'Ziek', rest: 'In rust',
      by_recent: 'Recent', by_level: 'Niveau', by_name: 'Naam', by_rarity: 'Zeldzaamheid', by_stamina: 'Uithouding', type: 'Type', rarity: 'Zeldzaamheid', diet: 'Dieet', res: 'Resonantie', origin: 'Herkomst', any: 'Alle', fav: 'Alleen favorieten', fav_add: 'Aan favorieten toevoegen', fav_del: 'Uit favorieten halen',
      none: 'Geen {DIGLING} gevonden.', reset: 'Filters wissen', count: '{n} van {t}', more: 'Meer tonen ({n})', claim: 'Ophalen', discover: 'Onthullen', claim_all: 'Alles ophalen ({n})', got_all: '{n} keer buit opgehaald', left: 'Nog {n} op te halen.', lvl_up: '{d} bereikt niveau {l}',
      stale: 'Offline: laatst bekende stand.', retry: 'Opnieuw', trials: 'Proeven', states: 'Filteren op activiteit', level: 'Niv. {n}', place_new: 'Nieuwe plek', go_explore: 'Verkennen', go_caves: 'Grotten', go_survival: 'Overleven', go_seals: 'Zegels' },
    es: { search: 'Nombre o número', sort: 'Ordenar', filters: 'Buscar, ordenar, filtrar', free: 'Disponibles', exp: 'Recolectando', adv: 'Descubriendo', loot: 'Botín listo', found: 'Hallazgo listo', camp: 'En el campo', fight: 'En combate', sick: 'Enfermo', rest: 'Descansando',
      by_recent: 'Recientes', by_level: 'Nivel', by_name: 'Nombre', by_rarity: 'Rareza', by_stamina: 'Energía', type: 'Tipo', rarity: 'Rareza', diet: 'Dieta', res: 'Resonancia', origin: 'Procedencia', any: 'Todos', fav: 'Solo favoritos', fav_add: 'Añadir a favoritos', fav_del: 'Quitar de favoritos',
      none: 'Ningún {DIGLING} coincide.', reset: 'Borrar filtros', count: '{n} de {t}', more: 'Ver más ({n})', claim: 'Recoger', discover: 'Revelar', claim_all: 'Recoger todo ({n})', got_all: '{n} regresos recogidos', left: 'Quedan {n} por recoger.', lvl_up: '{d} sube al nivel {l}',
      stale: 'Sin conexión: último estado conocido.', retry: 'Reintentar', trials: 'Pruebas', states: 'Filtrar por actividad', level: 'Niv. {n}', place_new: 'Lugar nuevo', go_explore: 'Explorar', go_caves: 'Cuevas', go_survival: 'Resistir', go_seals: 'Sellos' },
    it: { search: 'Nome o numero', sort: 'Ordina', filters: 'Cerca, ordina, filtra', free: 'Disponibili', exp: 'In raccolta', adv: 'Alla scoperta', loot: 'Bottino pronto', found: 'Scoperta pronta', camp: 'Al campo', fight: 'In combattimento', sick: 'Malato', rest: 'A riposo',
      by_recent: 'Recenti', by_level: 'Livello', by_name: 'Nome', by_rarity: 'Rarità', by_stamina: 'Energia', type: 'Tipo', rarity: 'Rarità', diet: 'Dieta', res: 'Risonanza', origin: 'Provenienza', any: 'Tutti', fav: 'Solo preferiti', fav_add: 'Aggiungi ai preferiti', fav_del: 'Togli dai preferiti',
      none: 'Nessun {DIGLING} corrisponde.', reset: 'Cancella i filtri', count: '{n} su {t}', more: 'Mostra altri ({n})', claim: 'Ritira', discover: 'Rivela', claim_all: 'Ritira tutto ({n})', got_all: '{n} ritorni ritirati', left: 'Ancora {n} da ritirare.', lvl_up: '{d} sale al livello {l}',
      stale: 'Offline: ultimo stato noto.', retry: 'Riprova', trials: 'Prove', states: 'Filtra per attività', level: 'Liv. {n}', place_new: 'Luogo nuovo', go_explore: 'Esplora', go_caves: 'Grotte', go_survival: 'Resisti', go_seals: 'Sigilli' },
  };
  /** Activités : pictogramme et états du serveur réunis. Expédition (panier) et aventure (boussole) ne se confondent jamais. */
  const GROUPS = [['free', '✅', ['ready', 'idle']], ['loot', '🎒', ['back']], ['found', '🗺️', ['found']], ['exp', '🧺', ['away']], ['adv', '🧭', ['adv']], ['camp', '🎯', ['train', 'trained']], ['fight', '⚔️', ['fight']], ['sick', '🤒', ['sick']], ['rest', '💤', ['rest', 'done']]];
  const groupOf = k => (GROUPS.find(g => g[2].includes(k)) || GROUPS[0])[0];
  const SORTS = ['recent', 'level', 'name', 'rarity', 'stamina'];
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  // ── Choix du joueur : gardés d'une ouverture à l'autre ; tri et favoris aussi au prochain lancement, sur cet appareil ──
  const EMPTY = { q: '', state: '', type: '', rarity: '', diet: '', res: '', origin: '', fav: false };
  const _get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
  const _put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* stockage refusé : gardé pour la session */ } };
  const st = { ...EMPTY, sort: 'recent', open: false, shown: LOT, y: 0, last: null };
  let favs = null;
  const favSet = () => favs || (favs = new Set([].concat(_get('dig_digling_favs', [])).filter(x => typeof x === 'string')));
  const isFav = uuid => favSet().has(uuid);
  function toggleFav(uuid) { const s = favSet(); if (!s.delete(uuid)) s.add(uuid); _put('dig_digling_favs', [...s]); return s.has(uuid); }
  { const s = _get('dig_digling_sort', 'recent'); if (SORTS.includes(s)) st.sort = s; }

  /** Critères lisibles d'un Digling ; `h` : accès aux noms et à l'état (creatures.js). */
  const facts = (c, h) => ({ c, name: norm(h.name(c)), species: norm(h.loc(c.species.names)), id: norm(c.publicId || `#${c.serial}`), group: groupOf(h.state(c).k), type: c.species.typeId || '', rarity: c.rarity || c.species.rarity || 'commun',
    diet: c.species.diet ? c.species.diet.detail || c.species.diet.id : '', res: c.resonance && c.resonance !== 'normal' ? c.resonance : '', origin: (c.edition && c.edition.origin) || 'other', fav: isFav(c.uuid),
    level: c.level || 1, stamina: c.exploration ? c.exploration.stamina : c.stamina, at: Date.parse(String(c.hatchedAt || '').replace(' ', 'T')) || 0 });
  const _hit = (x, f, skip) => {
    const q = norm(f.q);
    return (!q || x.name.includes(q) || x.species.includes(q) || x.id.includes(q)) && (!f.fav || x.fav) && (skip === 'state' || !f.state || x.group === f.state)
      && ['type', 'rarity', 'diet', 'res', 'origin'].every(k => !f[k] || x[k] === f[k]);
  };
  const ORDER = { recent: (a, b) => b.at - a.at, level: (a, b) => b.level - a.level, name: (a, b) => a.name.localeCompare(b.name), rarity: (a, b) => RANK.indexOf(b.rarity) - RANK.indexOf(a.rarity), stamina: (a, b) => b.stamina - a.stamina };
  /** Liste filtrée et triée (toute la collection) et nombre par activité, compté avec les autres filtres. */
  function select(list, f, h) {
    const all = list.map(c => facts(c, h)), counts = {};
    for (const x of all) if (_hit(x, f, 'state')) counts[x.group] = (counts[x.group] || 0) + 1;
    const cmp = ORDER[f.sort] || ORDER.recent;
    return { counts, items: all.filter(x => _hit(x, f)).sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id, 'en', { numeric: true })).map(x => x.c) };
  }
  const active = f => Object.keys(EMPTY).some(k => f[k]);
  const inPanel = f => ['q', 'type', 'rarity', 'diet', 'res', 'origin', 'fav'].filter(k => f[k]).length;

  // ── Dessin ──
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };

  /** Plaque d'activité : nature de la sortie, puis temps restant et lieu. Mise à jour chaque seconde par creatures.js. */
  function plate(n, s) {
    n.className = `crm-state dgc-state is-${s.k}`; n.dataset.k = s.k;
    const b = el('b', null, s.label), i = s.icon ? hide(el('span', 'dgc-ico', s.icon)) : null; if (i) b.prepend(i);
    n.replaceChildren(b, ...(s.detail ? [el('small', null, s.detail)] : []));
    return n;
  }
  function card(c, h) {
    const s = h.state(c), sta = c.exploration ? c.exploration.stamina : c.stamina, rar = c.rarity || c.species.rarity || 'commun', ty = h.typeOf(c.species.typeId), no = c.publicId || `#${c.serial}`, resName = h.resName(c.resonance);
    const li = el('li', 'dgc-cell'), b = btn(`crm-row dgc rar-${rar}`, null, () => { st.last = c.uuid; h.pick(c.uuid); }); b.dataset.uuid = c.uuid;
    const top = hide(el('span', 'dgc-top')); top.append(el('span', 'dgc-type', ty ? ty.icon : ''), el('span', 'dgc-pips', '◆'.repeat(RANK.indexOf(rar) + 1 || 1)));
    const art = hide(el('span', 'dgc-art')); art.appendChild(h.mini(c));
    if (isFav(c.uuid)) art.appendChild(el('span', 'dgc-fav', '★'));
    const sub = el('span', 'dgc-sub'); sub.append(el('span', null, no), el('b', null, tr('level', { n: h.num(c.level || 1) })));
    const e = hide(el('span', 'dgc-sta')), bar = el('span', 'cr-bar cr-stamina'), fill = el('span'); fill.style.width = `${Math.round((sta / Math.max(1, c.staminaMax)) * 100)}%`; bar.appendChild(fill); e.append(el('span', null, `⚡${h.num(sta)}`), bar);
    const state = el('span'); state.dataset.uuid = c.uuid; plate(state, s);
    b.append(top, art, el('strong', null, h.name(c)), sub, e, state);
    b.setAttribute('aria-label', [h.name(c), no, tr('level', { n: h.num(c.level || 1) }), ty && h.loc(ty.names), h.rar(rar), resName, s.text, h.staText(sta, c.staminaMax), isFav(c.uuid) && '★'].filter(Boolean).join(' — '));
    li.appendChild(b);
    if (s.k === 'back' || s.k === 'found') { const g = btn('btn btn-primary dgc-claim', tr(s.k === 'found' ? 'discover' : 'claim'), () => { st.last = c.uuid; h.claim(c); }); g.disabled = h.busy(); g.setAttribute('aria-label', `${g.textContent} — ${h.name(c)}, ${no}`); li.appendChild(g); }
    return li;
  }

  /**
   * Galerie complète dans un nouveau conteneur. h : { list, name, loc, num, state, typeOf, mini, rar, resName, staText, busy, pick, claim, claimAll, report, stale, retry }.
   * Recherche et filtres redessinent seulement les résultats : le champ garde le focus et le clavier.
   */
  function gallery(h) {
    const box = el('section', 'dgg'), list = h.list, body = el('div', 'dgg-body'), chips = el('div', 'dgg-chips');
    if (h.stale) { const p = el('p', 'dgg-stale', tr('stale')); p.setAttribute('role', 'status'); p.appendChild(btn('dgg-link', tr('retry'), h.retry)); box.appendChild(p); }
    if (h.report) box.appendChild(h.report);
    const due = list.filter(c => h.state(c).k === 'back').length;
    if (due > 1) { const b = btn('btn btn-primary dgg-all', `🎒 ${tr('claim_all', { n: h.num(due) })}`, h.claimAll); b.disabled = h.busy(); box.appendChild(b); }
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', tr('states'));
    const q = el('input', 'dgg-q'), sort = el('select', 'dgg-sort'), panel = el('div', 'dgg-panel');
    q.type = 'search'; q.value = st.q; q.placeholder = tr('search'); q.setAttribute('aria-label', tr('search')); q.maxLength = 40; q.autocomplete = 'off'; q.enterKeyHint = 'search';
    q.addEventListener('input', () => { st.q = q.value; fresh(); });
    sort.setAttribute('aria-label', tr('sort'));
    for (const k of SORTS) { const o = el('option', null, tr(`by_${k}`)); o.value = k; sort.appendChild(o); }
    sort.value = st.sort; sort.addEventListener('change', () => { st.sort = sort.value; _put('dig_digling_sort', st.sort); fresh(); });
    const more = btn('dgg-more', null, () => { st.open = !st.open; paintBar(); if (st.open) q.focus({ preventScroll: true }); }); more.setAttribute('aria-controls', 'dgg-panel'); panel.id = 'dgg-panel';
    const sortL = el('label', 'dgg-f', tr('sort')); sortL.appendChild(sort); panel.append(q, sortL);   // tout derrière un bouton : les cartes d'abord
    const all = list.map(c => facts(c, h)), sels = {};
    const uniq = (k, label) => [...new Map(all.filter(x => x[k]).map(x => [x[k], label(x.c)])).entries()];
    const opts = { type: uniq('type', c => { const t = h.typeOf(c.species.typeId); return t ? `${t.icon || ''} ${h.loc(t.names)}`.trim() : c.species.typeId; }), rarity: uniq('rarity', c => h.rar(c.rarity || c.species.rarity)).sort((a, b) => RANK.indexOf(a[0]) - RANK.indexOf(b[0])),
      diet: uniq('diet', c => `${c.species.diet.icon || ''} ${h.loc(c.species.diet.names)}`.trim()), res: uniq('res', c => h.resShort(c.resonance)).sort((a, b) => RANK.indexOf(a[0]) - RANK.indexOf(b[0])), origin: uniq('origin', c => h.originName((c.edition && c.edition.origin) || 'other')) };
    for (const [k, vals] of Object.entries(opts)) {
      if (!vals.some(v => v[0] === st[k])) st[k] = '';   // valeur qui n'existe plus (autre compte, autre lot)
      if (vals.length < 2 && k !== 'res' || !vals.length) continue;
      const l = el('label', 'dgg-f', tr(k)), s = sels[k] = el('select');
      for (const [v, t] of [['', tr('any')], ...vals]) { const o = el('option', null, t); o.value = v; s.appendChild(o); }
      s.value = st[k]; s.addEventListener('change', () => { st[k] = s.value; fresh(); }); l.appendChild(s); panel.appendChild(l);
    }
    const favL = el('label', 'dgg-f is-check'), favC = el('input'); favC.type = 'checkbox'; favC.checked = st.fav; favC.addEventListener('change', () => { st.fav = favC.checked; fresh(); }); favL.append(favC, `★ ${tr('fav')}`); panel.appendChild(favL);
    const paintBar = () => { const n = inPanel(st); more.textContent = `🔍${n ? ` ${n}` : ''}`; more.classList.toggle('is-on', !!n); more.setAttribute('aria-label', `${tr('filters')}${n ? ` (${n})` : ''}`); more.setAttribute('aria-expanded', String(st.open)); panel.hidden = !st.open; };
    const reset = () => { Object.assign(st, EMPTY); q.value = ''; favC.checked = false; for (const s of Object.values(sels)) s.value = ''; fresh(); };
    const fresh = () => { st.shown = LOT; paint(); };
    let grid = null, items = [], io = null;
    /** Ajoute les cartes manquantes jusqu'au lot demandé, sans toucher aux précédentes. */
    function lot() {
      const f = document.createDocumentFragment(); for (let i = grid.childElementCount; i < Math.min(st.shown, items.length); i++) f.appendChild(card(items[i], h)); grid.appendChild(f);
      const old = body.querySelector('.dgg-next'); if (old) old.remove(); if (io) io.disconnect();
      const rest = items.length - grid.childElementCount; if (rest <= 0) return;
      const b = btn('btn dgg-next', tr('more', { n: h.num(rest) }), () => { st.shown = grid.childElementCount + LOT; const i = grid.childElementCount; lot(); const c = grid.children[i]; if (c && document.activeElement === document.body) c.firstChild.focus({ preventScroll: true }); });
      body.appendChild(b);
      if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver(es => { if (!b.isConnected) io.disconnect(); else if (es.some(e => e.isIntersecting)) { st.shown = grid.childElementCount + LOT; lot(); } }, { rootMargin: '300px' }); io.observe(b); }
    }
    function paint() {
      const r = select(list, st, h); items = r.items;
      const had = document.activeElement && chips.contains(document.activeElement) ? document.activeElement.dataset.g : null;
      chips.replaceChildren(...GROUPS.filter(([g]) => r.counts[g] || st.state === g).map(([g, ico]) => {
        const on = st.state === g, n = r.counts[g] || 0, name = tr(g), b = btn(`dgg-chip is-${g}${on ? ' is-on' : ''}`, null, () => { st.state = on ? '' : g; fresh(); });
        b.dataset.g = g; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${name} : ${h.num(n)}`); b.title = name;
        b.append(hide(el('span', null, ico)), ...(on ? [el('span', null, name)] : []), el('b', null, h.num(n)), ...(on ? [hide(el('span', null, '✕'))] : [])); return b;
      }), more);
      if (had != null) { const b = [...chips.children].find(x => x.dataset.g === had); if (b) b.focus({ preventScroll: true }); }
      paintBar(); body.replaceChildren();
      const f = active(st);
      if (f) { const p = el('p', 'dgg-count', tr('count', { n: h.num(items.length), t: h.num(list.length) })); p.setAttribute('role', 'status'); p.appendChild(btn('dgg-link', tr('reset'), () => { reset(); q.focus({ preventScroll: true }); })); body.appendChild(p); }
      if (!items.length) { body.appendChild(el('p', 'mon-note muted dgg-none', tr('none'))); return; }
      grid = el('ul', 'crm-list dgg-grid'); body.appendChild(grid); lot();
    }
    box.append(...(list.length > 1 ? [chips, panel] : []), body);
    if (list.length < 2) Object.assign(st, EMPTY);
    paint();
    return box;
  }
  /** Cartes seules, sans recherche ni filtres (bestiaire : exemplaires d'une espèce). */
  function plain(list, h) {
    const box = el('div', 'dgg'), g = el('ul', 'crm-list dgg-grid');
    const add = () => { const n = g.childElementCount; g.append(...list.slice(n, n + LOT).map(c => card(c, h))); more.hidden = g.childElementCount >= list.length; more.textContent = tr('more', { n: h.num(list.length - g.childElementCount) }); };
    const more = btn('btn dgg-next', '', add); add(); box.append(g, more); return box;
  }
  /** Raccourcis d'activité : mêmes entrées (action, point « nouveau ») que les grandes tuiles d'origine, en version courte. */
  function shortcuts(list) {
    const box = el('nav', 'dgg-go');
    for (const x of list) {
      if (!x.node) continue;
      const b = x.node, say = [...b.querySelectorAll('b, small')].map(n => n.textContent.trim()).filter(Boolean).join(' · ') || b.textContent.trim(); b.className = `dgg-to${b.classList.contains('has-news') ? ' has-news' : ''}`;
      b.style.backgroundImage = x.image ? `linear-gradient(180deg, rgba(12, 15, 25, 0.1), rgba(12, 15, 25, 0.88) 72%), url("${x.image}")` : '';
      b.setAttribute('aria-label', `${tr(x.k)} — ${say}`); b.title = say; b.replaceChildren(el('span', null, tr(x.k))); box.appendChild(b);
    }
    return box.childElementCount ? box : null;
  }
  return { gallery, plain, shortcuts, plate, select, groupOf, isFav, toggleFav, tr, state: st, EMPTY, LOT, GROUPS, SORTS, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigDiglingCards;
