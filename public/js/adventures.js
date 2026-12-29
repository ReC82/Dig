/**
 * adventures.js — Aventures de découverte (#188), avec les vrais Diglings. Fenêtre plein écran ouverte depuis la page des Diglings, la maison du
 * village ou la fiche d'un Digling : on choisit qui part, puis « à l'aventure » (lieu inconnu) ou « en expédition » (lieu connu, même moteur que
 * la fiche). Tout vient du serveur (GET /api/adventures) ; scène de trajet, butins possibles et rapport : creatures.js. Une découverte s'affiche
 * jusqu'à ce qu'elle soit lue.
 */
const DigAdventures = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Aventures', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', who: 'Qui part ?', count: 'Lieux découverts', away: '🧺 En expédition · {t}', away_adv: '🧭 En aventure · {t}', back: '🎒 Butin prêt', back_adv: '🗺️ Lieu découvert', k_exp: 'Expédition', k_adv: 'Aventure', k_new: 'Nouveau lieu', rest: 'Repos · {t}', camp: 'Au camp · {t}', none: 'Fais éclore un œuf : ton premier {DIGLING} pourra partir à l\'aventure.', adv: 'Partir à l\'aventure', adv_t: 'Découvre un lieu inconnu, garanti.', exp: 'Partir en expédition', go: '{t} · ⚡{c}', wait: 'Repos : {t}', all_discovered: 'Tous les lieux sont découverts.', all_reserved: 'Tes aventures en cours visent déjà les derniers lieux.', w_out: 'En route vers l\'inconnu', w_there: 'Explore les environs', w_home: 'Sur le chemin du retour', e_out: 'En route : {p}', e_there: 'Récolte : {p}', e_home: 'Sur le retour : {p}', left: 'Retour dans {t}', discover: 'Découvrir le lieu', claim: 'Récupérer le butin', got: 'Ajouté à ton inventaire :', mystery: 'Lieu à découvrir', closed: 'Fermé pour le moment', event: 'Ses expéditions partent depuis sa fiche.', found: 'Nouveau lieu découvert !', found_go: 'Voir ses butins', help: 'Règles', h1: 'Une aventure dure {a}, coûte ⚡{c} et révèle un lieu que tu ne connais pas : ni butin, ni XP. Une expédition dure {e} et rapporte les ressources d\'un lieu connu. L\'énergie revient au repos. Tes découvertes sont définitives et valent pour tous tes {DIGLINGS}.', t_found: 'Nouveau lieu découvert !', t_back: 'Un {DIGLING} a trouvé un lieu', t_away: 'Retour dans {t}', t_open: 'Des lieux restent à découvrir', places: '{k}/{n} lieux' },
    en: { title: 'Adventures', close: 'Close', loading: 'Loading…', net: 'No connection: try again.', who: 'Who\'s going?', count: 'Places discovered', away: '🧺 On an expedition · {t}', away_adv: '🧭 On an adventure · {t}', back: '🎒 Loot ready', back_adv: '🗺️ Place discovered', k_exp: 'Expedition', k_adv: 'Adventure', k_new: 'New place', rest: 'Resting · {t}', camp: 'At camp · {t}', none: 'Hatch an egg: your first {DIGLING} can then go on an adventure.', adv: 'Go on an adventure', adv_t: 'Discover an unknown place, guaranteed.', exp: 'Go on an expedition', go: '{t} · ⚡{c}', wait: 'Resting: {t}', all_discovered: 'Every place has been discovered.', all_reserved: 'Your current adventures are already heading for the last places.', w_out: 'Heading into the unknown', w_there: 'Exploring the area', w_home: 'On the way home', e_out: 'On the way: {p}', e_there: 'Gathering: {p}', e_home: 'Coming back: {p}', left: 'Back in {t}', discover: 'Reveal the place', claim: 'Collect the loot', got: 'Added to your inventory:', mystery: 'Place to discover', closed: 'Closed for now', event: 'Its expeditions start from its own page.', found: 'New place discovered!', found_go: 'See its loot', help: 'Rules', h1: 'An adventure lasts {a}, costs ⚡{c} and reveals a place you don\'t know: no loot, no XP. An expedition lasts {e} and brings back resources from a known place. Energy returns at rest. Your discoveries are permanent and count for all your {DIGLINGS}.', t_found: 'New place discovered!', t_back: 'A {DIGLING} has found a place', t_away: 'Back in {t}', t_open: 'There are places left to discover', places: '{k}/{n} places' },
    nl: { title: 'Avonturen', close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', who: 'Wie vertrekt?', count: 'Ontdekte plekken', away: '🧺 Op expeditie · {t}', away_adv: '🧭 Op avontuur · {t}', back: '🎒 Buit klaar', back_adv: '🗺️ Plek ontdekt', k_exp: 'Expeditie', k_adv: 'Avontuur', k_new: 'Nieuwe plek', rest: 'Rust · {t}', camp: 'In het kamp · {t}', none: 'Laat een ei uitkomen: je eerste {DIGLING} kan dan op avontuur.', adv: 'Op avontuur gaan', adv_t: 'Ontdek gegarandeerd een onbekende plek.', exp: 'Op expeditie gaan', go: '{t} · ⚡{c}', wait: 'Rust: {t}', all_discovered: 'Alle plekken zijn ontdekt.', all_reserved: 'Je lopende avonturen gaan al naar de laatste plekken.', w_out: 'Op weg naar het onbekende', w_there: 'Verkent de omgeving', w_home: 'Op weg naar huis', e_out: 'Onderweg: {p}', e_there: 'Verzamelt: {p}', e_home: 'Op de terugweg: {p}', left: 'Terug over {t}', discover: 'Plek onthullen', claim: 'Buit ophalen', got: 'Toegevoegd aan je inventaris:', mystery: 'Nog te ontdekken', closed: 'Voorlopig gesloten', event: 'Zijn expedities starten vanaf zijn eigen fiche.', found: 'Nieuwe plek ontdekt!', found_go: 'Bekijk de buit', help: 'Regels', h1: 'Een avontuur duurt {a}, kost ⚡{c} en onthult een plek die je nog niet kent: geen buit, geen XP. Een expeditie duurt {e} en levert grondstoffen van een bekende plek op. Energie komt terug tijdens rust. Je ontdekkingen zijn blijvend en gelden voor al je {DIGLINGS}.', t_found: 'Nieuwe plek ontdekt!', t_back: 'Een {DIGLING} heeft een plek gevonden', t_away: 'Terug over {t}', t_open: 'Er zijn nog plekken te ontdekken', places: '{k}/{n} plekken' },
    es: { title: 'Aventuras', close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', who: '¿Quién va?', count: 'Lugares descubiertos', away: '🧺 De expedición · {t}', away_adv: '🧭 De aventura · {t}', back: '🎒 Botín listo', back_adv: '🗺️ Lugar descubierto', k_exp: 'Expedición', k_adv: 'Aventura', k_new: 'Lugar nuevo', rest: 'Descanso · {t}', camp: 'En el campo · {t}', none: 'Haz nacer un huevo: tu primer {DIGLING} podrá ir de aventura.', adv: 'Ir de aventura', adv_t: 'Descubre un lugar desconocido, garantizado.', exp: 'Ir de expedición', go: '{t} · ⚡{c}', wait: 'Descanso: {t}', all_discovered: 'Todos los lugares están descubiertos.', all_reserved: 'Tus aventuras en curso ya van a los últimos lugares.', w_out: 'Rumbo a lo desconocido', w_there: 'Explora los alrededores', w_home: 'De camino a casa', e_out: 'En camino: {p}', e_there: 'Recolecta: {p}', e_home: 'De regreso: {p}', left: 'Vuelve en {t}', discover: 'Descubrir el lugar', claim: 'Recoger el botín', got: 'Añadido a tu inventario:', mystery: 'Lugar por descubrir', closed: 'Cerrado por ahora', event: 'Sus expediciones salen desde su ficha.', found: '¡Nuevo lugar descubierto!', found_go: 'Ver su botín', help: 'Reglas', h1: 'Una aventura dura {a}, cuesta ⚡{c} y revela un lugar que no conoces: ni botín ni XP. Una expedición dura {e} y trae recursos de un lugar conocido. La energía vuelve con el descanso. Tus descubrimientos son permanentes y valen para todos tus {DIGLINGS}.', t_found: '¡Nuevo lugar descubierto!', t_back: 'Un {DIGLING} ha encontrado un lugar', t_away: 'Vuelve en {t}', t_open: 'Quedan lugares por descubrir', places: '{k}/{n} lugares' },
  };
  const ERRORS = ['all_discovered', 'all_reserved'];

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

  let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, report = null, who = null, placeId = null, key = null, touched = false, clock = null;
  /** Vue du serveur : les durées sont décomptées depuis cet instant, sans lire l'heure du téléphone. */
  function take(d) { data = d; seenAt = performance.now(); }
  const since = () => performance.now() - seenAt;
  const leftOf = r => Math.max(0, r.leftMs - since());
  const runs = () => data.diglings.map(d => d.run).filter(Boolean);
  const current = () => data.diglings.find(d => d.id === who) || data.diglings.find(d => d.run && leftOf(d.run) <= 0) || data.diglings.find(d => !d.run) || data.diglings[0] || null;
  const place = id => data.places.find(p => p.id === id) || null;

  /** `uuid` : Digling choisi à l'ouverture (fiche). */
  async function open(done, uuid = null) {
    if (root) return;
    opener = document.activeElement; onClose = done || null;
    data = null; msg = null; report = null; key = null; placeId = null; touched = false; who = uuid;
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
    if (r && r.ok) { take(r.data); msg = null; if (typeof DigDiscover !== 'undefined') DigDiscover.visit('cre:adventures'); } else {
      msg = tr('net');
      if (data) { for (const x of runs()) x.leftMs = x.leftMs > 0 ? Math.max(leftOf(x), 5000) : 0; seenAt = performance.now(); }   // retour sans réseau : nouvel essai dans 5 s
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
    busy = true; msg = null; report = null; touched = true;
    body.querySelectorAll('button:not(.wc-close)').forEach(b => { b.disabled = true; });
    let r = null;
    try { r = await _apiFetch('POST', `/api/adventures/${kind}`, payload); } catch (_) { r = null; }
    busy = false;
    if (r && r.data && r.data.adventures) take(r.data.adventures);
    if (r && r.ok) return r.data;
    const code = r && r.data && r.data.code;
    msg = !r || !r.data ? tr('net') : ERRORS.includes(code) ? tr(code) : DigCreatures.errorText(code) || r.data.error || tr('net');
    if (r) key = null;   // refusé : la prochaine demande est nouvelle ; sans réponse, la même clé évite un double départ
    draw();
    return null;
  }
  /** `kind` : depart | expedition | claim. Même clé tant que la même demande n'a pas eu de réponse : rien n'est joué deux fois. */
  async function go(kind, d, zoneId) {
    const id = `${kind}:${d.id}:${zoneId || ''}`;
    if (!key || key.id !== id) key = { id, req: reqId() };
    const r = await act(kind, { creatureUuid: d.id, requestId: key.req, ...(zoneId ? { zoneId } : {}) });
    if (!r) return;
    key = null;
    if (kind === 'claim' && !r.result.adventure) {
      report = r.result;
      try { if (typeof DigMonuments !== 'undefined' && DigMonuments.load) DigMonuments.load(); } catch (_) {}
    }
    draw(); root.scrollTop = 0;
  }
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
  function drawFound(p) {
    const c = el('section', 'adv-found'), im = el('div', 'adv-found-pic'); im.style.backgroundImage = `url("${p.image}")`; im.setAttribute('aria-hidden', 'true');
    const go = btn('btn btn-primary wc-go', tr('found_go'), () => read(p)); go.dataset.k = 'main';
    c.append(el('p', 'adv-found-kicker', tr('found')), im, el('h3', null, loc(p.names)), el('p', 'wc-note', loc(p.descriptions)), go);
    body.appendChild(c);
  }
  function state(d) {
    if (d.run) { const x = d.run.kind === 'adventure' ? '_adv' : ''; return leftOf(d.run) > 0 ? tr(`away${x}`, { t: dur(leftOf(d.run)) }) : tr(`back${x}`); }   // #252 : type donné par le serveur
    const camp = d.campMs - since(), rest = Math.min(d.adventureInMs, d.ordinary ? d.expeditionInMs : Infinity) - since();
    return camp > 0 ? tr('camp', { t: dur(camp) }) : rest > 0 ? tr('rest', { t: dur(rest) }) : `⚡${d.stamina}/${d.staminaMax}`;
  }
  function quick() {
    if (!data.quickTrial || typeof DigActivityTrials === 'undefined') return;
    const b = btn('btn btn-secondary adv-short', DigActivityTrials.tr('try_adventure'), () => DigActivityTrials.open('adventure')); b.dataset.k = 'trial'; body.appendChild(DigQuickTrial.strip(b));
  }
  function drawMain() {
    const d = current(), r = data.rules;
    if (d) {
      who = d.id;
      const team = el('div', 'adv-team'); team.setAttribute('role', 'group'); team.setAttribute('aria-label', tr('who'));
      for (const x of data.diglings) {
        const b = btn(`adv-dig${x.id === d.id ? ' is-on' : ''}`, null, () => { who = x.id; msg = null; report = null; draw(); }), t = el('span', 'adv-dig-txt'), s = el('small', null, state(x));
        b.dataset.k = `dig-${x.id}`; b.setAttribute('aria-pressed', String(x.id === d.id)); s.dataset.state = x.id;
        t.append(el('b', null, loc(x.names)), s); b.append(pic(x, 'adv-dig-pic'), t); team.appendChild(b);
      }
      body.appendChild(team);
      if (report) { const g = el('section', 'wc-card adv-got'); g.append(el('p', 'wc-note', tr('got')), ...DigCreatures.tripReport(report)); g.setAttribute('role', 'status'); body.appendChild(g); }
      quick();   // #219 : avant le départ réel
      if (d.run) drawRun(d, d.run); else drawAdventure(d);
    } else { body.appendChild(el('p', 'wc-card adv-none', tr('none'))); quick(); }
    drawPlaces(d);
    const h = el('details', 'cri-rules'); h.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', 'cri-muted', tr('h1', { a: dur(r.adventureMs), c: r.adventureCost, e: dur(r.expeditionMs) }))); body.appendChild(h);
    clock = setInterval(tick, 1000);
  }
  /** Bouton de départ : durée et énergie, sinon le repos restant. */
  function goButton(cls, d, ms, cost, readyIn, blocked, fn) {
    const rest = Math.max(readyIn, d.campMs) - since(), b = btn(`btn btn-primary wc-go ${cls}`, rest > 0 && !blocked ? tr('wait', { t: dur(rest) }) : tr('go', { t: dur(ms), c: cost }), fn);
    b.disabled = busy || blocked || rest > 0 || d.inCave; if (rest > 0 && !blocked) b.dataset.rest = String(Math.max(readyIn, d.campMs));
    return b;
  }
  function drawAdventure(d) {
    const c = el('section', `adv-hero${data.blocked ? ' is-off' : ''}`), t = el('div', 'adv-hero-txt'), r = data.rules;
    c.style.backgroundImage = `linear-gradient(180deg, rgba(16, 20, 32, 0) 15%, rgba(16, 20, 32, 0.78) 50%, rgba(16, 20, 32, 0.94)), url("${data.unknown.image}")`;
    t.append(el('h3', null, tr('adv')), el('p', null, tr(data.blocked || 'adv_t')));
    if (!data.blocked) { const b = goButton('adv-go', d, r.adventureMs, r.adventureCost, d.adventureInMs, false, () => go('depart', d)); b.dataset.k = 'main'; b.setAttribute('aria-label', `${tr('adv')} · ${b.textContent}`); t.appendChild(b); }
    c.appendChild(t); body.appendChild(c);
  }
  /** Lieu d'une sortie : connu, ou décrit par le serveur (monde exclusif d'un Digling événementiel, #229) ; null = aventure. */
  const _runPlace = run => (run.placeId ? place(run.placeId) || run.place || null : null);
  function drawRun(d, run) {
    const left = leftOf(run), p = _runPlace(run), c = el('section', 'wc-card adv-run');
    c.dataset.run = run.uuid;
    const sc = DigCreatures.scene(p || data.unknown, { variant: d.variant, resonance: d.resonance, species: { image: d.image, icon: d.icon, facing: d.facing } }), row = el('div', 'crx-row'), bar = el('div', 'cr-bar crx-bar');
    row.append(el('span', 'crx-state'), el('span', 'crx-left')); bar.appendChild(el('span')); const adv = run.kind === 'adventure', kind = el('p', `adv-kind is-${adv ? 'adv' : 'exp'}`); kind.append(el('b', null, `${adv ? '🧭' : '🧺'} ${tr(adv ? 'k_adv' : 'k_exp')}`), el('span', null, adv ? tr('k_new') : p ? loc(p.names) : ''));   // #252 : le lieu d'une aventure reste inconnu
    c.append(kind, sc, row, bar);
    if (left <= 0) { const b = btn('btn btn-primary wc-go', tr(run.kind === 'adventure' ? 'discover' : 'claim'), () => go('claim', d)); b.dataset.k = 'main'; c.appendChild(b); }
    body.appendChild(c); stage(c, run);
  }
  function stage(c, run) {
    const left = leftOf(run), f = Math.min(1, 1 - left / Math.max(1, run.durationMs)), ph = DigCreatures.sceneAt(c.querySelector('.crx-scene'), f), p = _runPlace(run);
    c.querySelector('.crx-state').textContent = ph === 'back' ? tr(run.kind === 'adventure' ? 'back_adv' : 'back') : tr(`${p ? 'e' : 'w'}_${{ depart: 'out', explore: 'there', return: 'home' }[ph]}`, { p: p ? loc(p.names) : '' });
    c.querySelector('.crx-left').textContent = left > 0 ? tr('left', { t: dur(left) }) : '';
    c.querySelector('.crx-bar > span').style.width = `${(f * 100).toFixed(2)}%`;
  }
  /** Carte des lieux : connus illustrés, inconnus en « ? » sans aucun indice ; le lieu choisi montre ses butins et son départ. */
  function drawPlaces(d) {
    const box = el('section', 'adv-places'), top = el('div', 'adv-count'), canGo = d && !d.run && d.ordinary, finds = (d && data.finds[d.diet]) || {};
    top.append(el('h3', null, tr('exp')), el('span', null, `${tr('count')} : ${data.known}/${data.total}`)); box.append(top);
    if (d && !d.ordinary) box.appendChild(el('p', 'wc-note', tr('event')));
    const sel = place(placeId) || (canGo ? data.places.find(p => !p.closed) : null);
    if (sel) {
      const f = finds[sel.id], c = el('div', 'wc-card adv-place'), h = el('div', 'adv-place-head'), th = el('span', 'adv-place-pic'), t = el('div'), r = data.rules;
      th.style.backgroundImage = `url("${sel.thumb}")`; th.setAttribute('aria-hidden', 'true');
      t.append(el('b', null, loc(sel.names)), el('small', null, loc(sel.descriptions))); h.append(th, t); c.appendChild(h);
      if (sel.closed) c.appendChild(el('p', 'wc-note', tr('closed'))); else if (f) c.append(...DigCreatures.zoneLoot(f, { forage: { diet: { names: d.dietNames } } }));
      if (canGo) { const b = goButton('adv-exp', d, r.expeditionMs, r.expeditionCost, d.expeditionInMs, sel.closed || !f, () => go('expedition', d, sel.id)); b.dataset.k = 'exp'; b.setAttribute('aria-label', `${tr('exp')} : ${loc(sel.names)} · ${b.textContent}`); c.appendChild(b); }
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
    const due = runs().some(r => r.leftMs > 0 && leftOf(r) <= 0) || [...body.querySelectorAll('[data-rest]')].some(b => Number(b.dataset.rest) - since() <= 0);
    if (due) { clearInterval(clock); load(); return; }
    body.querySelectorAll('[data-state]').forEach(s => { const d = data.diglings.find(x => x.id === s.dataset.state); if (d) s.textContent = state(d); });
    body.querySelectorAll('[data-rest]').forEach(b => { b.textContent = tr('wait', { t: dur(Number(b.dataset.rest) - since()) }); });
    const c = body.querySelector('.adv-run'), run = c && runs().find(r => r.uuid === c.dataset.run); if (run) stage(c, run);
  }

  /** Entrée des pages Diglings et Maison ; `s` = résumé du serveur, null si fermé pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    const b = btn(`adv-tile${s.found || s.back ? ' has-news' : ''}`, null, () => open(done));
    b.dataset.discNode = 'cre:adventures';   // #164
    b.style.backgroundImage = `linear-gradient(90deg, rgba(16, 20, 32, 0.92) 30%, rgba(16, 20, 32, 0.25)), url("${s.image}")`;
    const t = el('span', 'adv-tile-txt'), title = el('b', null, tr('title')), k = s.found ? 't_found' : s.back ? 't_back' : s.away ? 't_away' : s.blocked ? s.blocked : 't_open';
    t.append(title, el('small', null, tr('places', { k: s.known, n: s.total })), el('small', 'adv-tile-state', tr(k, { t: dur(s.nextMs || 0) })));
    b.append(t, el('span', 'adv-tile-chev', '›')); return b;
  }
  /** Raccourci de la fiche d'un Digling. */
  function shortcut(s, uuid, done) { return s ? btn('btn btn-secondary adv-short', `🧭 ${tr('adv')}`, () => open(done, uuid)) : null; }
  return { open, close, tile, shortcut, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigAdventures;
