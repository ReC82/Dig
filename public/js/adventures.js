/**
 * adventures.js — Aventures de découverte (#188), essai gratuit. Fenêtre plein écran ouverte depuis la page des Diglings, la maison du village
 * ou la fiche d'un Digling : on choisit qui part, puis « à l'aventure » (lieu inconnu) ou « en expédition » (lieu connu). Tout vient du serveur
 * (GET /api/adventures) ; la scène de trajet est celle des expéditions (#158/#186). Une découverte s'affiche jusqu'à ce qu'elle soit lue.
 */
const DigAdventures = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Aventures', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', try: 'Essayer les aventures gratuitement', free: 'Essai gratuit, aucun gain réel', who: 'Qui part ?', loan: 'prêté', count: 'Lieux découverts', away: 'Dehors · {t}', back: 'Rentré', rest: 'Repos · {t}', winter: 'Hiver seulement', energy: 'Énergie {a}/{b}',
      adv: 'Partir à l\'aventure', adv_t: 'Découvre un lieu inconnu, garanti.', exp: 'Partir en expédition', exp_t: 'Récolte dans un lieu connu.', go: '{t} · ⚡{c}', wait: 'Repos : {t}', all_discovered: 'Tous les lieux sont découverts.', all_reserved: 'Tes aventures en cours visent déjà les derniers lieux.',
      w_out: 'En route vers l\'inconnu', w_there: 'Explore les environs', w_home: 'Sur le chemin du retour', e_out: 'En route : {p}', e_there: 'Récolte : {p}', e_home: 'Sur le retour : {p}', left: 'Retour dans {t}', claim: 'Récupérer le butin d\'essai', got: 'Rangé dans ton sac d\'essai :', nothing: 'Rien trouvé cette fois.',
      mystery: 'Lieu à découvrir', closed: 'Fermé pour le moment', none: 'Rien pour son régime ici', fresh: 'Nouveau', found: 'Nouveau lieu découvert\u00a0!', found_go: 'Voir ses butins', bag: 'Sac d\'essai',
      help: 'Règles', h1: 'Une aventure dure {a} et révèle un lieu que tu ne connais pas. Une expédition dure {e} et rapporte {n} trouvailles d\'un lieu connu, selon le régime du {DIGLING}. L\'énergie revient au repos ({r} par heure). Tes découvertes valent pour tous tes {DIGLINGS}.',
      t_found: 'Nouveau lieu découvert\u00a0!', t_back: 'Un butin t\'attend', t_away: 'Retour dans {t}', t_open: 'Des lieux restent à découvrir', places: '{k}/{n} lieux', winter_only: 'Niviko ne part qu\'en expédition d\'hiver.', tired: 'Trop fatigué : laisse-le se reposer.', already_away: 'Il est déjà sorti.' },
    en: { title: 'Adventures', close: 'Close', loading: 'Loading…', net: 'No connection: try again.', try: 'Try adventures for free', free: 'Free trial, no real rewards', who: 'Who\'s going?', loan: 'on loan', count: 'Places discovered', away: 'Out · {t}', back: 'Back', rest: 'Resting · {t}', winter: 'Winter only', energy: 'Energy {a}/{b}',
      adv: 'Go on an adventure', adv_t: 'Discover an unknown place, guaranteed.', exp: 'Go on an expedition', exp_t: 'Gather in a place you know.', go: '{t} · ⚡{c}', wait: 'Resting: {t}', all_discovered: 'Every place has been discovered.', all_reserved: 'Your current adventures are already heading for the last places.',
      w_out: 'Heading into the unknown', w_there: 'Exploring the area', w_home: 'On the way home', e_out: 'On the way: {p}', e_there: 'Gathering: {p}', e_home: 'Coming back: {p}', left: 'Back in {t}', claim: 'Collect the trial loot', got: 'Put in your trial bag:', nothing: 'Nothing found this time.',
      mystery: 'Place to discover', closed: 'Closed for now', none: 'Nothing for its diet here', fresh: 'New', found: 'New place discovered!', found_go: 'See its loot', bag: 'Trial bag',
      help: 'Rules', h1: 'An adventure lasts {a} and reveals a place you don\'t know. An expedition lasts {e} and brings back {n} finds from a known place, depending on the {DIGLING}\'s diet. Energy returns at rest ({r} per hour). Your discoveries count for all your {DIGLINGS}.',
      t_found: 'New place discovered!', t_back: 'Loot is waiting for you', t_away: 'Back in {t}', t_open: 'There are places left to discover', places: '{k}/{n} places', winter_only: 'Niviko only goes on winter expeditions.', tired: 'Too tired: let it rest.', already_away: 'It\'s already out.' },
    nl: { title: 'Avonturen', close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', try: 'Avonturen gratis uitproberen', free: 'Gratis uitproberen, geen echte beloningen', who: 'Wie vertrekt?', loan: 'geleend', count: 'Ontdekte plekken', away: 'Weg · {t}', back: 'Terug', rest: 'Rust · {t}', winter: 'Alleen winter', energy: 'Energie {a}/{b}',
      adv: 'Op avontuur gaan', adv_t: 'Ontdek gegarandeerd een onbekende plek.', exp: 'Op expeditie gaan', exp_t: 'Verzamel op een bekende plek.', go: '{t} · ⚡{c}', wait: 'Rust: {t}', all_discovered: 'Alle plekken zijn ontdekt.', all_reserved: 'Je lopende avonturen gaan al naar de laatste plekken.',
      w_out: 'Op weg naar het onbekende', w_there: 'Verkent de omgeving', w_home: 'Op weg naar huis', e_out: 'Onderweg: {p}', e_there: 'Verzamelt: {p}', e_home: 'Op de terugweg: {p}', left: 'Terug over {t}', claim: 'Testbuit ophalen', got: 'In je testzak gestopt:', nothing: 'Deze keer niets gevonden.',
      mystery: 'Nog te ontdekken', closed: 'Voorlopig gesloten', none: 'Hier niets voor zijn dieet', fresh: 'Nieuw', found: 'Nieuwe plek ontdekt!', found_go: 'Bekijk de buit', bag: 'Testzak',
      help: 'Regels', h1: 'Een avontuur duurt {a} en onthult een plek die je nog niet kent. Een expeditie duurt {e} en levert {n} vondsten van een bekende plek op, volgens het dieet van de {DIGLING}. Energie komt terug tijdens rust ({r} per uur). Je ontdekkingen gelden voor al je {DIGLINGS}.',
      t_found: 'Nieuwe plek ontdekt!', t_back: 'Er wacht buit op je', t_away: 'Terug over {t}', t_open: 'Er zijn nog plekken te ontdekken', places: '{k}/{n} plekken', winter_only: 'Niviko gaat alleen op winterexpeditie.', tired: 'Te moe: laat hem rusten.', already_away: 'Hij is al weg.' },
    es: { title: 'Aventuras', close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', try: 'Probar las aventuras gratis', free: 'Prueba gratuita, sin recompensas reales', who: '¿Quién va?', loan: 'prestado', count: 'Lugares descubiertos', away: 'Fuera · {t}', back: 'De vuelta', rest: 'Descanso · {t}', winter: 'Solo invierno', energy: 'Energía {a}/{b}',
      adv: 'Ir de aventura', adv_t: 'Descubre un lugar desconocido, garantizado.', exp: 'Ir de expedición', exp_t: 'Recolecta en un lugar conocido.', go: '{t} · ⚡{c}', wait: 'Descanso: {t}', all_discovered: 'Todos los lugares están descubiertos.', all_reserved: 'Tus aventuras en curso ya van a los últimos lugares.',
      w_out: 'Rumbo a lo desconocido', w_there: 'Explora los alrededores', w_home: 'De camino a casa', e_out: 'En camino: {p}', e_there: 'Recolecta: {p}', e_home: 'De regreso: {p}', left: 'Vuelve en {t}', claim: 'Recoger el botín de prueba', got: 'Guardado en tu bolsa de prueba:', nothing: 'Esta vez no encontró nada.',
      mystery: 'Lugar por descubrir', closed: 'Cerrado por ahora', none: 'Nada para su dieta aquí', fresh: 'Nuevo', found: '¡Nuevo lugar descubierto!', found_go: 'Ver su botín', bag: 'Bolsa de prueba',
      help: 'Reglas', h1: 'Una aventura dura {a} y revela un lugar que no conoces. Una expedición dura {e} y trae {n} hallazgos de un lugar conocido, según la dieta del {DIGLING}. La energía vuelve con el descanso ({r} por hora). Tus descubrimientos valen para todos tus {DIGLINGS}.',
      t_found: '¡Nuevo lugar descubierto!', t_back: 'Te espera un botín', t_away: 'Vuelve en {t}', t_open: 'Quedan lugares por descubrir', places: '{k}/{n} lugares', winter_only: 'Niviko solo va a expediciones de invierno.', tired: 'Demasiado cansado: déjalo descansar.', already_away: 'Ya está fuera.' },
  };
  const ERRORS = ['all_discovered', 'all_reserved', 'winter_only', 'tired', 'already_away'];
  const CODES = { place_closed: 'closed', nothing_here: 'none' };

  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const dur = ms => DigCreatures.dur(ms);
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const pic = (x, cls) => { const s = el('span', cls); s.setAttribute('aria-hidden', 'true'); if (x.image) { const i = el('img'); i.src = x.image; i.alt = ''; i.onerror = () => i.replaceWith(x.icon || ''); s.appendChild(i); } else s.textContent = x.icon || ''; return s; };

  let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, loot = null, who = null, placeId = null, key = null, touched = false, clock = null;
  /** Vue du serveur : les durées sont décomptées depuis cet instant, sans lire l'heure du téléphone. */
  function take(d) { data = d; seenAt = performance.now(); }
  const since = () => performance.now() - seenAt;
  const leftOf = r => Math.max(0, r.leftMs - since());
  const runOf = id => data.runs.find(r => r.diglingId === id) || null;
  const current = () => data.diglings.find(d => d.id === who) || data.diglings.find(d => !d.winter) || data.diglings[0];
  const place = id => data.places.find(p => p.id === id) || null;

  /** `uuid` : vrai Digling dont la copie est choisie à l'ouverture (fiche). */
  async function open(done, uuid = null) {
    if (root) return;
    opener = document.activeElement; onClose = done || null;
    data = null; msg = null; loot = null; key = null; placeId = null; touched = false; who = uuid ? `essai:${uuid}` : null;
    root = el('div', 'wc-modal adv-modal'); root.id = 'adventures-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'adv-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box adv-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', _wake);
    draw();
    await load();
  }
  function _wake() { if (!document.hidden && root && data && !busy) load(); }
  async function load() {
    let r = null;
    try { r = await _apiFetch('GET', '/api/adventures'); } catch (_) { r = null; }
    if (!root || busy) return;   // une action est partie entre-temps : sa réponse est plus récente
    if (r && r.ok) { take(r.data); msg = null; } else {
      msg = tr('net');
      if (data) { for (const x of data.runs) x.leftMs = x.back ? 0 : Math.max(leftOf(x), 5000); seenAt = performance.now(); }   // retour sans réseau : nouvel essai dans 5 s
    }
    draw();
  }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    clearInterval(clock); document.removeEventListener('visibilitychange', _wake);
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (touched && onClose) onClose();
  }

  /** Une action à la fois. Renvoie la réponse, ou null après avoir préparé le message d'erreur. */
  async function act(kind, payload) {
    if (busy || !root) return null;
    busy = true; msg = null; loot = null; touched = true;
    body.querySelectorAll('button:not(.wc-close)').forEach(b => { b.disabled = true; });
    let r = null;
    try { r = await _apiFetch('POST', `/api/adventures/${kind}`, payload); } catch (_) { r = null; }
    busy = false;
    if (r && r.data && r.data.adventures) take(r.data.adventures);
    if (r && r.ok) return r.data;
    const code = r && r.data && r.data.code;
    msg = !r || !r.data ? tr('net') : ERRORS.includes(code) ? tr(code) : CODES[code] ? tr(CODES[code]) : r.data.error || tr('net');
    if (r) key = null;   // refusé : la prochaine demande est nouvelle ; sans réponse, la même clé évite un double départ
    draw();
    return null;
  }
  async function go(kind, pid) {
    const d = current(), id = `${kind}:${d.id}:${pid || ''}`;
    if (!key || key.id !== id) key = { id, req: reqId() };
    const r = await act('depart', { kind, diglingId: d.id, requestId: key.req, ...(pid ? { placeId: pid } : {}) });
    if (r) { key = null; draw(); root.scrollTop = 0; }
  }
  async function claim(run) { const r = await act('claim', { run: run.uuid }); if (r) { loot = r.loot; draw(); } }
  async function read(p) { const r = await act('seen', { placeId: p.id }); if (r) { placeId = p.id; draw(); } }

  // ── Dessin ──
  function draw() {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    body.textContent = ''; clearInterval(clock);
    const head = el('header', 'wc-head'), h = el('h2', null, tr('title')), x = btn('wc-close', '✕', close);
    h.id = 'adv-title'; x.setAttribute('aria-label', tr('close')); x.dataset.k = 'close'; head.append(h, x); body.appendChild(head);
    if (data) { const mb = DigModeBadge.node(data.mode, lang()); if (mb) body.appendChild(mb); }
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status');
    const fresh = data && data.places.find(p => p.isNew);
    if (!data) { body.append(msg ? m : el('p', 'wc-note', tr('loading'))); if (msg) body.appendChild(btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(); })); }
    else if (fresh) { body.appendChild(m); drawFound(fresh); }
    else { body.appendChild(m); drawMain(); }
    (body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="main"]:not(:disabled)') || x).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function chips(list) {
    const ul = el('ul', 'crx-chips');
    for (const e of list) {
      const it = data.items[e.item] || {}, li = el('li', `crx-chip rar-${it.rarity || 'commun'}${it.seed ? ' is-seed' : ''}`);
      li.append(pic(it, 'adv-chip-pic'), el('span', null, `${loc(it.names)} ${e.pct != null ? `${e.pct} %` : e.qty != null ? `×${e.qty}` : e.min === e.max ? e.max : `${e.min}–${e.max}`}`)); ul.appendChild(li);
    }
    return ul;
  }
  const bagChips = o => chips(Object.entries(o).map(([item, qty]) => ({ item, qty })));
  const lootOf = (p, d) => (data.finds[d.diet] || {})[p.id] || { none: true, list: [] };

  function drawFound(p) {
    const c = el('section', 'adv-found'), im = el('div', 'adv-found-pic'); im.style.backgroundImage = `url("${p.image}")`; im.setAttribute('aria-hidden', 'true');
    const go = btn('btn btn-primary wc-go', tr('found_go'), () => read(p)); go.dataset.k = 'main';
    c.append(el('p', 'adv-found-kicker', tr('found')), im, el('h3', null, loc(p.names)), el('p', 'wc-note', loc(p.descriptions)), go);
    body.appendChild(c);
  }
  function state(d) {
    const r = runOf(d.id);
    if (r) return leftOf(r) > 0 ? tr('away', { t: dur(leftOf(r)) }) : tr('back');
    if (d.winter) return tr('winter');
    const rest = d.expeditionInMs - since();
    return rest > 0 ? tr('rest', { t: dur(rest) }) : `⚡${d.stamina}/${d.staminaMax}`;
  }
  function drawMain() {
    const d = current(), run = runOf(d.id);
    who = d.id;
    // Qui part
    const team = el('div', 'adv-team'); team.setAttribute('role', 'group'); team.setAttribute('aria-label', tr('who'));
    for (const x of data.diglings) {
      const b = btn(`adv-dig${x.id === d.id ? ' is-on' : ''}`, null, () => { who = x.id; msg = null; loot = null; draw(); }), t = el('span', 'adv-dig-txt'), s = el('small', null, state(x));
      b.disabled = x.winter; b.dataset.k = `dig-${x.id}`; b.setAttribute('aria-pressed', String(x.id === d.id)); s.dataset.state = x.id;
      t.append(el('b', null, `${loc(x.names)}${x.loan ? ` (${tr('loan')})` : ''}`), s); b.append(pic(x, 'adv-dig-pic'), t); team.appendChild(b);
    }
    body.appendChild(team);
    if (loot) { const g = el('section', 'wc-card adv-got'), has = Object.keys(loot).length; g.append(el('p', 'wc-note', tr(has ? 'got' : 'nothing'))); if (has) g.appendChild(bagChips(loot)); g.setAttribute('role', 'status'); body.appendChild(g); }
    if (run) drawRun(d, run); else drawAdventure(d);
    drawPlaces(d, !run);
    if (Object.keys(data.bag).length) { const s = el('details', 'wc-card adv-bag'); s.append(el('summary', null, `🎒 ${tr('bag')} · ${Object.keys(data.bag).length}`), bagChips(data.bag)); body.appendChild(s); }
    const r = data.rules, h = el('details', 'cri-rules'); h.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', 'cri-muted', tr('h1', { a: dur(r.adventureMs), e: dur(r.expeditionMs), n: r.finds, r: r.regenPerHour }))); body.appendChild(h);
    clock = setInterval(tick, 1000);
  }
  /** Bouton de départ : durée et énergie, sinon le repos restant. */
  function goButton(cls, d, ms, cost, readyIn, blocked, fn) {
    const rest = readyIn - since(), b = btn(`btn btn-primary wc-go ${cls}`, rest > 0 && !blocked ? tr('wait', { t: dur(rest) }) : tr('go', { t: dur(ms), c: cost }), fn);
    b.disabled = busy || blocked || rest > 0; if (rest > 0 && !blocked) b.dataset.rest = String(readyIn);
    return b;
  }
  function drawAdventure(d) {
    const c = el('section', `adv-hero${data.blocked ? ' is-off' : ''}`), t = el('div', 'adv-hero-txt'), r = data.rules;
    c.style.backgroundImage = `linear-gradient(180deg, rgba(16, 20, 32, 0.05) 25%, rgba(16, 20, 32, 0.92)), url("${data.unknown.image}")`;
    t.append(el('h3', null, tr('adv')), el('p', null, tr(data.blocked || 'adv_t')));
    const b = goButton('adv-go', d, r.adventureMs, r.adventureCost, d.adventureInMs, !!data.blocked, () => go('adventure')); b.dataset.k = 'main'; b.setAttribute('aria-label', `${tr('adv')} · ${b.textContent}`);
    t.appendChild(b); c.appendChild(t); body.appendChild(c);
  }
  function drawRun(d, run) {
    const left = leftOf(run), p = run.placeId ? place(run.placeId) : null, c = el('section', 'wc-card adv-run');
    c.dataset.run = run.uuid;
    const sc = DigCreatures.scene(p || data.unknown, { variant: d.variant, resonance: d.resonance, species: { image: d.image, icon: d.icon, facing: d.facing } }), row = el('div', 'crx-row'), bar = el('div', 'cr-bar crx-bar');
    row.append(el('span', 'crx-state'), el('span', 'crx-left')); bar.appendChild(el('span')); c.append(sc, row, bar);
    if (left <= 0 && run.kind === 'expedition') { const b = btn('btn btn-primary wc-go', tr('claim'), () => claim(run)); b.dataset.k = 'main'; c.appendChild(b); }
    body.appendChild(c); stage(c, run, d);
  }
  function stage(c, run) {
    const left = leftOf(run), f = Math.min(1, 1 - left / Math.max(1, run.durationMs)), ph = DigCreatures.sceneAt(c.querySelector('.crx-scene'), f), p = run.placeId ? place(run.placeId) : null;
    c.querySelector('.crx-state').textContent = ph === 'back' ? tr('back') : tr(`${p ? 'e' : 'w'}_${{ depart: 'out', explore: 'there', return: 'home' }[ph]}`, { p: p ? loc(p.names) : '' });
    c.querySelector('.crx-left').textContent = left > 0 ? tr('left', { t: dur(left) }) : '';
    c.querySelector('.crx-bar > span').style.width = `${(f * 100).toFixed(2)}%`;
  }
  /** Carte des lieux : connus illustrés, inconnus en « ? » sans aucun indice ; le lieu choisi montre ses butins et son départ. */
  function drawPlaces(d, canGo) {
    const box = el('section', 'adv-places'), top = el('div', 'adv-count');
    top.append(el('h3', null, tr('exp')), el('span', null, `${tr('count')} : ${data.known}/${data.total}`)); box.append(top);
    const sel = place(placeId) || (canGo ? data.places.find(p => !p.closed && !lootOf(p, d).none) : null);
    if (sel) {
      const f = lootOf(sel, d), c = el('div', 'wc-card adv-place'), h = el('div', 'adv-place-head'), th = el('span', 'adv-place-pic'), t = el('div'), r = data.rules;
      th.style.backgroundImage = `url("${sel.thumb}")`; th.setAttribute('aria-hidden', 'true');
      t.append(el('b', null, loc(sel.names)), el('small', null, loc(sel.descriptions))); h.append(th, t); c.appendChild(h);
      if (sel.closed || f.none) c.appendChild(el('p', 'wc-note', tr(sel.closed ? 'closed' : 'none'))); else c.appendChild(chips(f.list));
      if (canGo) { const b = goButton('adv-exp', d, r.expeditionMs, r.expeditionCost, d.expeditionInMs, sel.closed || f.none, () => go('expedition', sel.id)); b.dataset.k = 'exp'; b.setAttribute('aria-label', `${tr('exp')} : ${loc(sel.names)} · ${b.textContent}`); c.appendChild(b); }
      box.appendChild(c);
    }
    const g = el('div', 'adv-grid');
    for (const p of data.places) {
      const b = btn(`adv-tilep${sel && sel.id === p.id ? ' is-on' : ''}${p.closed ? ' is-closed' : ''}`, null, () => { placeId = p.id; msg = null; draw(); body.querySelector('.adv-places').scrollIntoView({ block: 'nearest' }); });
      b.style.backgroundImage = `linear-gradient(180deg, transparent 40%, rgba(12, 15, 25, 0.9)), url("${p.thumb}")`; b.dataset.k = `place-${p.id}`; b.setAttribute('aria-pressed', String(!!sel && sel.id === p.id));
      b.appendChild(el('span', null, loc(p.names))); g.appendChild(b);
    }
    for (let i = data.known; i < data.total; i++) { const q = el('span', 'adv-tilep is-unknown', '?'); q.setAttribute('role', 'img'); q.setAttribute('aria-label', tr('mystery')); g.appendChild(q); }
    box.appendChild(g); body.appendChild(box);
  }
  function tick() {
    if (!root || busy || !data) return;
    const due = data.runs.some(r => !r.back && leftOf(r) <= 0) || [...body.querySelectorAll('[data-rest]')].some(b => Number(b.dataset.rest) - since() <= 0);
    if (due) { clearInterval(clock); load(); return; }
    body.querySelectorAll('[data-state]').forEach(s => { const d = data.diglings.find(x => x.id === s.dataset.state); if (d) s.textContent = state(d); });
    body.querySelectorAll('[data-rest]').forEach(b => { b.textContent = tr('wait', { t: dur(Number(b.dataset.rest) - since()) }); });
    const c = body.querySelector('.adv-run'), run = c && data.runs.find(r => r.uuid === c.dataset.run); if (run) stage(c, run);
  }

  /** Entrée des pages Diglings et Maison ; `s` = résumé du serveur, null si fermé pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    const b = btn(`adv-tile${s.found || s.back ? ' has-news' : ''}`, null, () => open(done));
    b.style.backgroundImage = `linear-gradient(90deg, rgba(16, 20, 32, 0.92) 30%, rgba(16, 20, 32, 0.25)), url("${s.image}")`;
    const t = el('span', 'adv-tile-txt'), title = el('b', null, tr('title')), k = s.found ? 't_found' : s.back ? 't_back' : s.away ? 't_away' : s.blocked ? s.blocked : 't_open';
    t.append(title, el('small', 'adv-tile-free', tr('free')), el('small', null, tr('places', { k: s.known, n: s.total })), el('small', 'adv-tile-state', tr(k, { t: dur(s.nextMs || 0) })));
    b.append(t, el('span', 'adv-tile-chev', '›')); return b;
  }
  /** Raccourci de la fiche d'un Digling. */
  function shortcut(s, uuid, done) { return s ? btn('btn btn-secondary adv-short', `🧭 ${tr('try')}`, () => open(done, uuid)) : null; }
  return { open, close, tile, shortcut, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigAdventures;
