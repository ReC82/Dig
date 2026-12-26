/**
 * wildCave.js — Grottes sauvages PvE des Diglings (#184). Fenêtre plein écran ouverte depuis la page des Diglings (inventaire) ou la
 * maison du village : carte de la grotte, combat au tour par tour, nid. Tout vient du serveur (GET /api/caves) : étapes, limites, dégâts.
 * L'animation rejoue les événements renvoyés ; elle ne décide de rien. Fermer pendant un combat le suspend.
 */
const DigWildCave = (() => {
  'use strict';
  const TXT = {
    fr: { close: 'Fermer', test: 'Recette : créature et œuf de test', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', cave_level: 'Grotte niveau {n}', level: 'Niveau {n}', guardian: 'Gardienne', pct: 'Conquête : {p} %', won: 'Gagnée', locked: 'Verrouillée', open: 'À conquérir',
      fight: 'Combattre', resume: 'Reprendre le combat', tomorrow: 'La colonie se repose. Suite dans {t}.', tired: 'Repos : {t}', away: 'En expédition : {t}', none: 'Il te faut un {DIGLING} éclos pour entrer.', who: 'Qui entre ?',
      attack: 'Attaquer', guard: 'Se protéger', skill: 'Compétence', wait: 'dans {n} t.', turn: 'Tour {n}', leave: 'Quitter le combat', leave_q: 'Quitter ? Cette étape sera à refaire.', yes: 'Quitter', no: 'Rester',
      i_strike: 'va attaquer', i_gather: 'prend son élan', i_smash: 'coup puissant\u00a0!', i_shell: 'se met en boule', shield: 'bouclier {n}',
      r_won: 'Étape gagnée\u00a0!', r_won_t: '«\u00a0{s}\u00a0» est à toi pour de bon.', r_lost: 'Repoussé…', r_lost_t: 'Tes étapes gagnées restent acquises. Lis ses gestes et retente.', map: 'Voir la grotte', retry: 'Retenter',
      nest_open: 'Le nid est à toi', claim: 'Recueillir l\'œuf', claimed: 'Œuf recueilli. Place-le dans un incubateur.', nest: 'Nid',
      help: 'Règles', h1: 'Gagne chaque étape pour atteindre le nid et son œuf : {m} victoire par jour au plus (minuit, heure de Bruxelles).', h2: 'L\'adversaire annonce son geste. Protège-toi du coup puissant, frappe quand il prend son élan. Aucun hasard.',
      h3: 'Un combat coûte {c} d\'énergie. Une défaite ne retire rien et ton {DIGLING} ne risque rien.', tile: 'Grottes sauvages', t_battle: 'Combat en cours', t_ready: 'Une étape t\'attend', t_wait: 'Suite demain', t_egg: 'Un œuf t\'attend', t_done: 'Conquise',
      e_tired: 'Ton {DIGLING} doit se reposer.', e_already_away: 'Ton {DIGLING} est en expédition.', e_daily_limit: 'La colonie se repose : reviens demain.', e_stale_turn: 'Tour déjà joué.', e_rate: 'Doucement : réessaie dans un instant.', err: 'Action impossible pour le moment.' },
    en: { close: 'Close', test: 'Trial: test creature and egg', loading: 'Loading…', net: 'No network: try again.', cave_level: 'Cave level {n}', level: 'Level {n}', guardian: 'Guardian', pct: 'Conquest: {p}%', won: 'Won', locked: 'Locked', open: 'To conquer',
      fight: 'Fight', resume: 'Resume the fight', tomorrow: 'The colony is resting. More in {t}.', tired: 'Resting: {t}', away: 'On an expedition: {t}', none: 'You need a hatched {DIGLING} to enter.', who: 'Who goes in?',
      attack: 'Attack', guard: 'Guard', skill: 'Skill', wait: 'in {n} t.', turn: 'Turn {n}', leave: 'Leave the fight', leave_q: 'Leave? You\'ll have to redo this stage.', yes: 'Leave', no: 'Stay',
      i_strike: 'is about to attack', i_gather: 'is winding up', i_smash: 'powerful blow!', i_shell: 'curls up', shield: 'shield {n}',
      r_won: 'Stage won!', r_won_t: '“{s}” is yours for good.', r_lost: 'Driven back…', r_lost_t: 'The stages you won stay yours. Read its moves and try again.', map: 'See the cave', retry: 'Try again',
      nest_open: 'The nest is yours', claim: 'Collect the egg', claimed: 'Egg collected. Place it in an incubator.', nest: 'Nest',
      help: 'Rules', h1: 'Win every stage to reach the nest and its egg: {m} win per day at most (midnight, Brussels time).', h2: 'Your opponent shows its next move. Guard against the powerful blow, strike while it winds up. No luck involved.',
      h3: 'A fight costs {c} energy. Losing takes nothing away and your {DIGLING} is never at risk.', tile: 'Wild caves', t_battle: 'Fight in progress', t_ready: 'A stage awaits', t_wait: 'More tomorrow', t_egg: 'An egg awaits', t_done: 'Conquered',
      e_tired: 'Your {DIGLING} needs rest.', e_already_away: 'Your {DIGLING} is on an expedition.', e_daily_limit: 'The colony is resting: come back tomorrow.', e_stale_turn: 'Turn already played.', e_rate: 'Easy: try again in a moment.', err: 'Not possible right now.' },
    nl: { close: 'Sluiten', test: 'Proef: testwezen en testei', loading: 'Laden…', net: 'Geen netwerk: probeer opnieuw.', cave_level: 'Grot niveau {n}', level: 'Niveau {n}', guardian: 'Wachter', pct: 'Verovering: {p} %', won: 'Gewonnen', locked: 'Vergrendeld', open: 'Te veroveren',
      fight: 'Vechten', resume: 'Gevecht hervatten', tomorrow: 'De kolonie rust. Verder over {t}.', tired: 'Rust: {t}', away: 'Op expeditie: {t}', none: 'Je hebt een uitgekomen {DIGLING} nodig.', who: 'Wie gaat naar binnen?',
      attack: 'Aanvallen', guard: 'Beschermen', skill: 'Vaardigheid', wait: 'over {n} b.', turn: 'Beurt {n}', leave: 'Gevecht verlaten', leave_q: 'Verlaten? Je moet deze etappe opnieuw doen.', yes: 'Verlaten', no: 'Blijven',
      i_strike: 'gaat aanvallen', i_gather: 'neemt een aanloop', i_smash: 'zware klap!', i_shell: 'rolt zich op', shield: 'schild {n}',
      r_won: 'Etappe gewonnen!', r_won_t: '“{s}” is voorgoed van jou.', r_lost: 'Teruggedreven…', r_lost_t: 'Je gewonnen etappes blijven van jou. Lees zijn bewegingen en probeer opnieuw.', map: 'Grot bekijken', retry: 'Opnieuw',
      nest_open: 'Het nest is van jou', claim: 'Ei meenemen', claimed: 'Ei meegenomen. Leg het in een broedmachine.', nest: 'Nest',
      help: 'Regels', h1: 'Win elke etappe om het nest en zijn ei te bereiken: hooguit {m} overwinning per dag (middernacht, tijd van Brussel).', h2: 'Je tegenstander toont zijn volgende zet. Bescherm je tegen de zware klap, sla toe tijdens zijn aanloop. Geen geluk.',
      h3: 'Een gevecht kost {c} energie. Verliezen kost niets en je {DIGLING} loopt geen gevaar.', tile: 'Wilde grotten', t_battle: 'Gevecht bezig', t_ready: 'Een etappe wacht', t_wait: 'Morgen verder', t_egg: 'Een ei wacht', t_done: 'Veroverd',
      e_tired: 'Je {DIGLING} moet rusten.', e_already_away: 'Je {DIGLING} is op expeditie.', e_daily_limit: 'De kolonie rust: kom morgen terug.', e_stale_turn: 'Beurt al gespeeld.', e_rate: 'Rustig: probeer zo opnieuw.', err: 'Nu niet mogelijk.' },
    es: { close: 'Cerrar', test: 'Prueba: criatura y huevo de prueba', loading: 'Cargando…', net: 'Sin red: inténtalo de nuevo.', cave_level: 'Cueva nivel {n}', level: 'Nivel {n}', guardian: 'Guardiana', pct: 'Conquista: {p} %', won: 'Ganada', locked: 'Bloqueada', open: 'Por conquistar',
      fight: 'Combatir', resume: 'Seguir el combate', tomorrow: 'La colonia descansa. Sigue en {t}.', tired: 'Descanso: {t}', away: 'De expedición: {t}', none: 'Necesitas un {DIGLING} nacido para entrar.', who: '¿Quién entra?',
      attack: 'Atacar', guard: 'Protegerse', skill: 'Habilidad', wait: 'en {n} t.', turn: 'Turno {n}', leave: 'Dejar el combate', leave_q: '¿Dejarlo? Tendrás que repetir esta etapa.', yes: 'Dejarlo', no: 'Seguir',
      i_strike: 'va a atacar', i_gather: 'toma impulso', i_smash: '¡golpe potente!', i_shell: 'se hace una bola', shield: 'escudo {n}',
      r_won: '¡Etapa ganada!', r_won_t: '«{s}» es tuya para siempre.', r_lost: 'Rechazado…', r_lost_t: 'Conservas las etapas ganadas. Lee sus gestos e inténtalo de nuevo.', map: 'Ver la cueva', retry: 'Reintentar',
      nest_open: 'El nido es tuyo', claim: 'Recoger el huevo', claimed: 'Huevo recogido. Ponlo en una incubadora.', nest: 'Nido',
      help: 'Reglas', h1: 'Gana cada etapa para llegar al nido y a su huevo: {m} victoria al día como máximo (medianoche, hora de Bruselas).', h2: 'El rival anuncia su gesto. Protégete del golpe potente y ataca cuando toma impulso. Sin azar.',
      h3: 'Un combate cuesta {c} de energía. Perder no quita nada y tu {DIGLING} no corre peligro.', tile: 'Cuevas salvajes', t_battle: 'Combate en curso', t_ready: 'Te espera una etapa', t_wait: 'Sigue mañana', t_egg: 'Te espera un huevo', t_done: 'Conquistada',
      e_tired: 'Tu {DIGLING} necesita descansar.', e_already_away: 'Tu {DIGLING} está de expedición.', e_daily_limit: 'La colonia descansa: vuelve mañana.', e_stale_turn: 'Turno ya jugado.', e_rate: 'Con calma: inténtalo en un momento.', err: 'No es posible ahora.' },
  };
  /** Place des étapes sur l'illustration (en %), dans l'ordre ; le nid ferme la marche. */
  const SPOTS = { calcaire: { stages: [[9, 84], [30, 67], [47, 79], [63, 60], [79, 67]], nest: [90, 32] } };
  const ICON = {
    attack: 'M14.5 3h6.500v6.500l-9.300 9.300-2-2L17 9.500 14.500 7 7.200 14.300l-2-2zM4 14l6 6-2 1.500-1.800-1.800L3.500 22 2 20.500l2.300-2.700L2.500 16z',
    guard: 'M12 2l8.500 3v6.500c0 5-3.500 8.700-8.500 10.500-5-1.800-8.500-5.500-8.500-10.500V5z',
    skill: 'M12 1.500l2.600 7.200 7.400 2.800-7.400 2.800L12 22l-2.600-7.700L2 11.500l7.400-2.800z',
    gather: 'M12 3a9 9 0 1 1-8.500 6h3.200A6 6 0 1 0 12 6v3.500L6.500 5 12 .5z',
    smash: 'M12 1l2.400 5.300L20 4l-1.800 5.700L23 12l-4.800 2.300L20 20l-5.600-2.300L12 23l-2.400-5.300L4 20l1.800-5.700L1 12l4.800-2.300L4 4l5.600 2.300z',
    shell: 'M12 4c6 0 10 4.500 10 10v3H2v-3C2 8.500 6 4 12 4zM6 14h3l1-5zm5 0h3l-1.500-6zm5 0h3l-3.500-4z',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.500 0h5V7a2.500 2.500 0 0 0-5 0z',
    check: 'M9.500 18.500L3 12l2.200-2.200 4.300 4.300L18.800 5 21 7.200z',
  };
  ICON.strike = ICON.attack;

  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const dur = ms => (typeof DigCreatures !== 'undefined' ? DigCreatures.dur(ms) : `${Math.ceil(ms / 60000)} min`);
  function icon(k) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'wc-ico'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[k]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.appendChild(p); return s;
  }
  const portrait = (x, cls) => { const s = el('span', cls); if (x.image) { const i = el('img'); i.src = x.image; i.alt = ''; s.appendChild(i); } else s.textContent = x.icon || ''; return s; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const wait = ms => new Promise(r => setTimeout(r, calm() ? 0 : ms));

  let root = null, body = null, opener = null, data = null, busy = false, msg = null, result = null, asking = false, pick = null, startKey = null, touched = false, onClose = null;
  const api = (m, p, b) => _apiFetch(m, p, b);
  const cave = () => data.caves[0];

  async function open(done) {
    if (root) return;
    opener = document.activeElement; onClose = done || null;
    data = null; msg = null; result = null; asking = false; touched = false;
    root = el('div', 'wc-modal'); root.id = 'wild-cave-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'wc-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box'); root.appendChild(body); document.body.appendChild(root);
    draw();
    await load();
  }
  async function load() {
    let r = null;
    try { r = await api('GET', '/api/caves'); } catch (_) { r = null; }
    if (!root) return;
    if (r && r.ok) data = r.data; else msg = tr('net');
    draw();
  }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (asking) { asking = false; draw(); } else close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (touched && onClose) onClose();   // stamina et résumé relus par la page des Diglings
  }

  /** Une action à la fois. Renvoie la réponse utile, ou null après avoir affiché l'erreur. */
  async function act(kind, payload) {
    if (busy || !root) return null;
    busy = true; msg = null; touched = true;
    body.querySelectorAll('button').forEach(b => { if (!b.classList.contains('wc-close')) b.disabled = true; });
    let r = null;
    try { r = await api('POST', `/api/caves/${kind}`, payload); } catch (_) { r = null; }
    busy = false;
    if (!root) return null;
    if (r && r.ok) return r.data;
    const code = r && r.data && r.data.code;
    msg = !r ? tr('net') : r.status === 429 ? tr('e_rate') : TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err');
    if (r && r.data && r.data.caves) data = r.data.caves;
    if (r) startKey = null;   // réponse reçue : la prochaine tentative est une nouvelle demande
    draw();
    return null;
  }
  async function fight(stageId, creatureUuid) {
    const k = `${stageId}:${creatureUuid}`;
    if (!startKey || startKey.k !== k) startKey = { k, id: reqId() };   // même clé après une coupure : un seul combat, une seule dépense
    const r = await act('start', { caveId: cave().id, stageId, creatureUuid, requestId: startKey.id });
    if (!r) return;
    startKey = null; result = null; data = r.caves; draw();
  }
  async function play(action) {
    const b = data.battle, r = await act('turn', { battleUuid: b.uuid, turn: b.turn, action });
    if (!r) return;
    busy = true;
    await animate(b, r.events);
    busy = false;
    if (!root) return;
    data = r.caves;
    if (r.outcome) result = { won: r.outcome === 'won', stageId: r.stage, creatureUuid: b.creatureUuid };
    draw();
  }
  async function leave() { const r = await act('leave', { battleUuid: data.battle.uuid }); if (r) { asking = false; data = r.caves; draw(); } }
  async function claim() {
    const r = await act('claim', { caveId: cave().id });
    if (!r) return;
    data = r.caves;
    close();
    if (typeof _creatureDiscoveries === 'function') _creatureDiscoveries();   // même fenêtre de découverte que les autres œufs (#163)
  }

  // ── Dessin ──
  function draw() {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    body.textContent = '';
    const b = data && data.battle, head = el('header', 'wc-head');
    const h = el('h2', null, data ? loc(cave().names) : tr('tile')); h.id = 'wc-title'; head.appendChild(h);
    if (data && data.test) { const t = el('span', 'wc-test', 'TEST'); t.title = tr('test'); head.appendChild(t); }
    const x = btn('wc-close', '✕', close); x.setAttribute('aria-label', tr('close')); x.dataset.k = 'close'; head.appendChild(x);
    body.appendChild(head);
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status');
    if (!data) { body.append(msg ? m : el('p', 'wc-note', tr('loading'))); if (msg) body.appendChild(btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(); })); }
    else if (b) drawBattle(b, m); else if (result) drawResult(); else drawMap(m);
    const f = body.querySelector(`[data-k="${kept || 'main'}"]:not(:disabled)`) || body.querySelector('[data-k="main"]:not(:disabled)') || x;
    f.focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function meter(pct, cls) { const o = el('div', `wc-bar ${cls || ''}`), i = el('span'); i.style.width = `${Math.max(0, Math.min(100, pct))}%`; o.appendChild(i); return o; }

  function drawMap(m) {
    const c = cave(), map = el('div', 'wc-map'), spots = SPOTS[c.id];
    map.style.backgroundImage = `url("${c.images.scene}")`;
    const next = c.stages.find(s => s.state === 'open');
    const list = el('ol', 'wc-spots');
    c.stages.forEach((s, i) => {
      const li = el('li', `wc-spot is-${s.state}${s.guardian ? ' is-boss' : ''}${s === next && c.quota.open ? ' is-next' : ''}`), [px, py] = spots.stages[i];
      li.style.left = `${px}%`; li.style.top = `${py}%`;
      if (s.state === 'open') li.appendChild(portrait(c.colony, 'wc-spot-pic')); else li.appendChild(icon(s.state === 'won' ? 'check' : 'lock'));
      li.appendChild(el('span', 'sr-only', `${loc(s.names)}, ${tr('level', { n: s.level })}, ${tr(s.state)}`));
      list.appendChild(li);
    });
    const n = el('li', `wc-spot wc-spot-nest${c.nest.open && !c.nest.claimed ? ' is-next' : ''}`); n.style.left = `${spots.nest[0]}%`; n.style.top = `${spots.nest[1]}%`; n.appendChild(el('span', 'sr-only', tr('nest'))); list.appendChild(n);
    map.appendChild(list); body.appendChild(map);
    const p = el('div', 'wc-pct'); p.appendChild(el('strong', null, tr('pct', { p: c.pct }))); p.appendChild(el('span', null, tr('cave_level', { n: c.level }))); body.append(p, meter(c.pct, 'is-conquest'), m);
    if (c.nest.open) drawNest(c); else drawStage(c, next);
    const d = el('details', 'wc-help'); d.appendChild(el('summary', null, `ⓘ ${tr('help')}`));
    for (const t of [tr('h1', { m: c.quota.max }), tr('h2'), tr('h3', { c: data.staminaCost })]) d.appendChild(el('p', null, t));
    if (data.test) d.appendChild(el('p', null, tr('test')));
    body.appendChild(d);
  }
  function drawStage(c, s) {
    const card = el('section', 'wc-card'), t = el('div', 'wc-stage');
    t.appendChild(portrait(c.colony, 'wc-foe-pic'));
    const x = el('div'); x.appendChild(el('strong', null, loc(s.names))); x.appendChild(el('span', null, `${s.guardian ? tr('guardian') : loc(c.colony.names)} · ${tr('level', { n: s.level })}`)); t.appendChild(x); card.appendChild(t);
    if (!c.quota.open) { card.appendChild(el('p', 'wc-note', tr('tomorrow', { t: dur(c.quota.resetInMs) }))); body.appendChild(card); return; }
    if (!data.fighters.length) { card.appendChild(el('p', 'wc-note', tr('none'))); body.appendChild(card); return; }
    const sel = data.fighters.find(f => f.uuid === pick) || data.fighters.find(f => f.state === 'ready') || data.fighters[0];
    const row = el('div', 'wc-team'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('who'));
    for (const f of data.fighters) {
      const o = btn(`wc-pick${f === sel ? ' is-on' : ''}`, null, () => { pick = f.uuid; draw(); });
      o.setAttribute('aria-pressed', String(f === sel)); o.dataset.k = `pick:${f.uuid}`;
      o.appendChild(portrait(f, 'wc-pick-pic'));
      const i = el('span', 'wc-pick-txt'); i.appendChild(el('b', null, loc(f.names)));
      i.appendChild(el('small', null, f.state === 'ready' ? `⚡ ${f.stamina} / ${f.staminaMax}` : tr(f.state, { t: dur(f.readyInMs) }))); o.appendChild(i); row.appendChild(o);
    }
    card.appendChild(row);
    const go = btn('btn btn-primary wc-go', `${tr('fight')} · ⚡ ${data.staminaCost}`, () => fight(s.id, sel.uuid)); go.dataset.k = 'main'; go.disabled = sel.state !== 'ready'; card.appendChild(go);
    body.appendChild(card);
  }
  function drawNest(c) {
    const card = el('section', 'wc-card wc-nest'), i = el('img'); i.src = c.images.nest; i.alt = ''; card.appendChild(i);
    if (c.nest.claimed) card.appendChild(el('p', 'wc-note', tr('claimed')));
    else { card.appendChild(el('strong', null, tr('nest_open'))); const b = btn('btn btn-primary wc-go', tr('claim'), claim); b.dataset.k = 'main'; card.appendChild(b); }
    body.appendChild(card);
  }
  function fighter(side, f, name) {
    const w = el('div', `wc-f is-${side}`), info = el('div', 'wc-hp');
    const t = el('div', 'wc-hp-top'); t.append(el('b', null, name), el('span', 'wc-hp-n', `${f.left} / ${f.hp}`)); info.append(t, meter(100 * f.left / f.hp, 'is-hp'));
    const sh = el('span', 'wc-shield', f.shieldLeft > 0 ? tr('shield', { n: f.shieldLeft }) : ''); info.appendChild(sh);
    w.append(info, portrait(f, 'wc-sprite')); return w;
  }
  function drawBattle(b, m) {
    const c = cave(), s = c.stages.find(x => x.id === b.stageId), f = b.forecast, ar = el('div', `wc-arena${s.guardian ? ' is-boss' : ''}`);
    ar.style.backgroundImage = `url("${c.images.arena}")`;
    const foe = fighter('foe', { ...c.colony, ...b.foe }, `${s.guardian ? tr('guardian') : loc(c.colony.names)} · ${tr('level', { n: s.level })}`);
    const say = el('p', `wc-intent is-${f.intent}`); say.append(icon(f.intent), el('span', null, `${tr(`i_${f.intent}`)}${f.incoming ? ` −${f.incoming}` : ''}`)); foe.appendChild(say);
    ar.append(foe, fighter('me', b.me, loc(b.me.names))); body.append(ar, m);
    if (asking) {
      const q = el('div', 'wc-card wc-ask'); q.appendChild(el('p', null, tr('leave_q')));
      const no = btn('btn btn-primary', tr('no'), () => { asking = false; draw(); }); no.dataset.k = 'main';
      q.append(no, btn('btn btn-secondary', tr('yes'), leave)); body.appendChild(q); return;
    }
    const row = el('div', 'wc-acts');
    const add = (k, label, sub) => { const x = btn(`wc-act is-${k}`, null, () => play(k)); x.dataset.k = k === 'attack' ? 'main' : k; x.append(icon(k), el('b', null, label), el('small', null, sub)); row.appendChild(x); return x; };
    add('attack', tr('attack'), `−${f.attack}`);
    add('guard', tr('guard'), f.incoming ? `−${f.incoming} → −${f.guarded}` : '');
    add('skill', b.me.skill ? loc(b.me.skill) : tr('skill'), b.cooldown > 0 ? tr('wait', { n: b.cooldown }) : `−${f.skill}`).disabled = b.cooldown > 0;
    body.appendChild(row);
    const foot = el('div', 'wc-foot'); foot.append(el('span', null, tr('turn', { n: b.turn })), btn('wc-link', tr('leave'), () => { asking = true; draw(); })); body.appendChild(foot);
  }
  function drawResult() {
    const c = cave(), s = c.stages.find(x => x.id === result.stageId), card = el('section', `wc-card wc-result ${result.won ? 'is-won' : 'is-lost'}`);
    const f = data.fighters.find(x => x.uuid === result.creatureUuid);
    card.appendChild(portrait(result.won && f ? f : c.colony, 'wc-result-pic'));
    card.appendChild(el('strong', null, tr(result.won ? 'r_won' : 'r_lost')));
    card.appendChild(el('p', null, result.won ? tr('r_won_t', { s: loc(s.names) }) : tr('r_lost_t')));
    if (result.won) { card.appendChild(el('span', 'wc-result-pct', tr('pct', { p: c.pct }))); card.appendChild(meter(c.pct, 'is-conquest')); }
    if (result.won && !c.nest.open && !c.quota.open) card.appendChild(el('p', 'wc-note', tr('tomorrow', { t: dur(c.quota.resetInMs) })));
    const back = btn(`btn ${result.won ? 'btn-primary' : 'btn-secondary'}`, tr('map'), () => { result = null; draw(); });
    if (!result.won && f && f.state === 'ready') { const g = btn('btn btn-primary', `${tr('retry')} · ⚡ ${data.staminaCost}`, () => fight(s.id, f.uuid)); g.dataset.k = 'main'; card.appendChild(g); } else back.dataset.k = 'main';
    card.appendChild(back); body.appendChild(card);
  }

  /** Rejoue un tour : élan, impact, jauge. Mouvement réduit : jauges à jour aussitôt, sans déplacement. */
  async function animate(b, events) {
    const side = { me: body.querySelector('.wc-f.is-me'), foe: body.querySelector('.wc-f.is-foe') };
    if (!side.me) return;
    const intent = side.foe.querySelector('.wc-intent'); if (intent) intent.style.visibility = 'hidden';
    for (const e of events) {
      const from = side[e.who], to = side[e.who === 'me' ? 'foe' : 'me'];
      from.dataset.act = e.act;
      if (e.damage === undefined) { await wait(420); continue; }
      await wait(230);
      if (!root) return;
      const max = e.who === 'me' ? b.foe.hp : b.me.hp;
      to.querySelector('.is-hp > span').style.width = `${100 * e.left / max}%`;
      to.querySelector('.wc-hp-n').textContent = `${e.left} / ${max}`;
      if (e.absorbed) to.querySelector('.wc-shield').textContent = '';
      const n = el('span', `wc-dmg${e.act === 'smash' || e.act === 'skill' ? ' is-big' : ''}`, `−${e.damage}`); n.setAttribute('aria-hidden', 'true'); to.appendChild(n);
      to.classList.add('is-hit');
      await wait(430);
      if (!root) return;
      n.remove(); to.classList.remove('is-hit'); if (e.act !== 'guard') delete from.dataset.act;
      if (e.left <= 0) { to.classList.add('is-down'); await wait(420); }
    }
  }

  /** Entrée de la page des Diglings ; `s` = résumé du serveur, null si les grottes sont fermées pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    const b = btn(`wc-tile${s.egg || s.battle ? ' has-news' : ''}`, null, () => open(done));
    b.style.backgroundImage = `linear-gradient(90deg, rgba(16, 20, 32, 0.92) 30%, rgba(16, 20, 32, 0.25)), url("${s.image}")`;
    const t = el('span', 'wc-tile-txt'); t.append(el('b', null, tr('tile')), el('small', null, `${loc(s.names)} · ${s.pct} %`), el('small', 'wc-tile-state', tr(s.egg ? 't_egg' : s.done ? 't_done' : s.battle ? 't_battle' : s.ready ? 't_ready' : 't_wait')));
    b.append(t, el('span', 'wc-tile-chev', '›')); return b;
  }
  return { open, close, tile, _txt: TXT, _spots: SPOTS };
})();
if (typeof module !== 'undefined') module.exports = DigWildCave;
