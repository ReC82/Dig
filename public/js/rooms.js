/**
 * rooms.js — salles enfouies (#249) : repère discret sous le bloc, porte à dégager, salle découverte. La salle n'est qu'une entrée : « Entrer » lance
 * l'épreuve habituelle (DigChallenges.play), avec sa progression et ses récompenses. L'état vient du serveur (GET /api/challenges → rooms, /api/rooms) ;
 * un coup s'affiche aussitôt, puis part au serveur, seul juge du compte. Rien ici ne touche au bloc en cours ni à la partie sauvegardée.
 */
const DigRooms = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const IMG = '/assets/challenges/v1/', TAP_MS = 80, MAX_BATCH = 3;
  const TXT = {
    fr: { title: 'Salle enfouie', offline: 'Pas de réseau : réessaie.', found: 'Une salle enfouie !', clear: 'Dégager l\'entrée', later: 'Continuer à miner', at: 'À {d} m de profondeur', tap: 'Touche la porte pour la dégager.', left_1: 'Encore 1 coup', left_n: 'Encore {n} coups', opened: 'L\'entrée est dégagée', enter: 'Entrer', back: 'Retour à la mine',
      free: 'Aucun coût. Ta mine t\'attend.', rooms: 'Salles découvertes', wait: 'Entrée à dégager', digling: 'Une autre salle s\'ouvrira quand tu auras un {DIGLING} prêt à combattre.', closed: 'Cette salle est fermée pour le moment.', net: 'Pas de réseau : tes coups partiront dès son retour.', log: 'Une salle enfouie à {d} m', door: 'Porte enfouie', door_s: 'Porte',
      n_veins: 'Sanctuaire des filons', n_echoes: 'Galerie des échos', n_beacons: 'Galerie des balises', n_depths: 'Arène des profondeurs', g_veins: 'Une récompense par niveau réussi, une fois.', g_echoes: 'Une récompense par étage réussi, une fois.', g_beacons: 'Une récompense par niveau réussi, une fois.', g_depths: 'Des récompenses par palier, une fois par jour.',
      t_open: 'Essayer les salles enfouies', t_title: 'Essai des salles enfouies', t_mine: 'Casse {n} blocs', t_block: 'Bloc {a} sur {b}', t_same: 'Ton bloc suivant n\'a pas changé.', t_end: 'En vrai, la salle reste ouverte dans Épreuves : tu y reviens quand tu veux.', t_off: 'L\'essai de cette épreuve est fermé pour le moment.' },
    en: { title: 'Buried room', offline: 'No connection: try again.', found: 'A buried room!', clear: 'Clear the entrance', later: 'Keep mining', at: '{d} m down', tap: 'Tap the door to clear it.', left_1: '1 more hit', left_n: '{n} more hits', opened: 'The entrance is clear', enter: 'Enter', back: 'Back to the mine',
      free: 'No cost. Your mine is waiting.', rooms: 'Rooms discovered', wait: 'Entrance to clear', digling: 'Another room will open once you have a {DIGLING} ready to fight.', closed: 'This room is closed for now.', net: 'No connection: your hits will be sent when it returns.', log: 'A buried room at {d} m', door: 'Buried door', door_s: 'Door',
      n_veins: 'Sanctuary of Veins', n_echoes: 'Gallery of Echoes', n_beacons: 'Gallery of Beacons', n_depths: 'Arena of the Depths', g_veins: 'One reward per level cleared, once.', g_echoes: 'One reward per floor cleared, once.', g_beacons: 'One reward per level cleared, once.', g_depths: 'Rewards at each milestone, once a day.',
      t_open: 'Try the buried rooms', t_title: 'Buried rooms trial', t_mine: 'Break {n} blocks', t_block: 'Block {a} of {b}', t_same: 'Your next block has not changed.', t_end: 'In the real game the room stays open in Challenges: come back whenever you like.', t_off: 'The trial of this challenge is closed for now.' },
    nl: { title: 'Begraven zaal', offline: 'Geen verbinding: probeer opnieuw.', found: 'Een begraven zaal!', clear: 'Ingang vrijmaken', later: 'Verder graven', at: '{d} m diep', tap: 'Tik op de deur om ze vrij te maken.', left_1: 'Nog 1 slag', left_n: 'Nog {n} slagen', opened: 'De ingang is vrij', enter: 'Naar binnen', back: 'Terug naar de mijn',
      free: 'Kost niets. Je mijn wacht op je.', rooms: 'Ontdekte zalen', wait: 'Ingang vrij te maken', digling: 'Er gaat nog een zaal open zodra je een {DIGLING} hebt die kan vechten.', closed: 'Deze zaal is nu gesloten.', net: 'Geen verbinding: je slagen worden straks verstuurd.', log: 'Een begraven zaal op {d} m', door: 'Begraven deur', door_s: 'Deur',
      n_veins: 'Heiligdom van de aders', n_echoes: 'Galerij van de echo\'s', n_beacons: 'Galerij van de bakens', n_depths: 'Arena van de diepte', g_veins: 'Eén beloning per gehaald niveau, één keer.', g_echoes: 'Eén beloning per gehaalde etage, één keer.', g_beacons: 'Eén beloning per gehaald niveau, één keer.', g_depths: 'Beloningen per mijlpaal, één keer per dag.',
      t_open: 'Begraven zalen proberen', t_title: 'Proef van de begraven zalen', t_mine: 'Hak {n} blokken', t_block: 'Blok {a} van {b}', t_same: 'Je volgende blok is niet veranderd.', t_end: 'In het echte spel blijft de zaal open in Proeven: kom terug wanneer je wilt.', t_off: 'De probeerversie van deze proef is nu gesloten.' },
    es: { title: 'Sala enterrada', offline: 'Sin conexión: inténtalo de nuevo.', found: '¡Una sala enterrada!', clear: 'Despejar la entrada', later: 'Seguir picando', at: 'A {d} m de profundidad', tap: 'Toca la puerta para despejarla.', left_1: 'Falta 1 golpe', left_n: 'Faltan {n} golpes', opened: 'La entrada está despejada', enter: 'Entrar', back: 'Volver a la mina',
      free: 'No cuesta nada. Tu mina te espera.', rooms: 'Salas descubiertas', wait: 'Entrada por despejar', digling: 'Otra sala se abrirá cuando tengas un {DIGLING} listo para combatir.', closed: 'Esta sala está cerrada por ahora.', net: 'Sin conexión: tus golpes se enviarán cuando vuelva.', log: 'Una sala enterrada a {d} m', door: 'Puerta enterrada', door_s: 'Puerta',
      n_veins: 'Santuario de las vetas', n_echoes: 'Galería de los ecos', n_beacons: 'Galería de las balizas', n_depths: 'Arena de las profundidades', g_veins: 'Una recompensa por nivel superado, una vez.', g_echoes: 'Una recompensa por piso superado, una vez.', g_beacons: 'Una recompensa por nivel superado, una vez.', g_depths: 'Recompensas por etapa, una vez al día.',
      t_open: 'Probar las salas enterradas', t_title: 'Prueba de las salas enterradas', t_mine: 'Rompe {n} bloques', t_block: 'Bloque {a} de {b}', t_same: 'Tu siguiente bloque no ha cambiado.', t_end: 'En el juego real la sala sigue abierta en Pruebas: vuelve cuando quieras.', t_off: 'La versión de prueba de este reto está cerrada por ahora.' },
    it: { title: 'Sala sepolta', offline: 'Nessuna rete: riprova.', found: 'Una sala sepolta!', clear: 'Libera l\'ingresso', later: 'Continua a scavare', at: 'A {d} m di profondità', tap: 'Tocca la porta per liberarla.', left_1: 'Ancora 1 colpo', left_n: 'Ancora {n} colpi', opened: 'L\'ingresso è libero', enter: 'Entra', back: 'Torna alla miniera',
      free: 'Nessun costo. La tua miniera ti aspetta.', rooms: 'Sale scoperte', wait: 'Ingresso da liberare', digling: 'Un\'altra sala si aprirà quando avrai un {DIGLING} pronto a combattere.', closed: 'Questa sala è chiusa per ora.', net: 'Nessuna rete: i tuoi colpi partiranno al suo ritorno.', log: 'Una sala sepolta a {d} m', door: 'Porta sepolta', door_s: 'Porta',
      n_veins: 'Santuario dei filoni', n_echoes: 'Galleria degli echi', n_beacons: 'Galleria dei fari', n_depths: 'Arena delle profondità', g_veins: 'Una ricompensa per livello superato, una volta.', g_echoes: 'Una ricompensa per piano superato, una volta.', g_beacons: 'Una ricompensa per livello superato, una volta.', g_depths: 'Ricompense a ogni traguardo, una volta al giorno.',
      t_open: 'Prova le sale sepolte', t_title: 'Prova delle sale sepolte', t_mine: 'Rompi {n} blocchi', t_block: 'Blocco {a} di {b}', t_same: 'Il tuo prossimo blocco non è cambiato.', t_end: 'Nel gioco vero la sala resta aperta in Prove: torna quando vuoi.', t_off: 'La versione di prova di questa sfida è chiusa per ora.' },
  };
  const raw = Q.translator(TXT);
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const named = s => { try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLING\}/g, 'Digling'); } };   // nom réglé dans le panel
  const tr = (k, v) => named(raw(k, { DIGLING: '{DIGLING}', ...v }));
  /** Image de la porte selon les coups déjà donnés. */
  const doorImg = d => `${IMG}porte-${d.hits >= d.need ? 3 : d.hits * 2 >= d.need ? 2 : 1}.webp`;
  const leftText = d => { const n = d.need - d.hits; return n === 1 ? tr('left_1') : tr('left_n', { n }); };

  let api = null, quiet = () => false, log = () => {}, state = null, timer = 0, now = null, after = null, told = null;   // now : porte ou salle montrée à l'écran

  // ── Dégager : un coup affiché tout de suite, envoyé dans l'ordre, jamais compté deux fois ──
  function digger(send, done, step = () => {}) {
    let door = null, acked = 0, last = -1e9, busy = false, wait = 0, paint = () => {};
    const set = d => { clearTimeout(wait); door = d ? { ...d } : null; acked = d ? d.hits : 0; };
    async function pump() {
      if (busy || !door || acked >= door.hits) return;
      busy = true; const mine = door, from = acked, to = Math.min(door.hits, from + MAX_BATCH); let r = null;
      try { r = await send({ id: mine.id, from, to }); } catch (_) { r = null; }
      busy = false; if (door !== mine) return;
      const code = r && r.data && r.data.code;
      if (r && r.ok) { acked = to; if (acked >= door.need) { done(r.data); return; } step(r.data); pump(); return; }
      if (r && r.data && code !== 'too_fast' && r.status !== 429 && r.status < 500) { done(r.data, true); return; }   // refus : l'état du serveur fait foi
      if (!r || !r.data) paint(tr('net'));
      wait = setTimeout(pump, code === 'too_fast' ? 250 : 2500);
    }
    function tap() {
      const t = performance.now(); if (!door || door.hits >= door.need || t - last < TAP_MS) return false;
      last = t; door.hits += 1; paint(); pump(); return true;
    }
    return { set, tap, get door() { return door; }, onPaint: fn => { paint = fn; }, stop: () => { paint = () => {}; } };
  }

  /** Porte à toucher, coups restants, retour. */
  function doorScene(ui, dg, leave, intro) {
    const d = dg.door, b = ui.btn('rm-door', null, () => { if (dg.tap()) { b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); } }, 'main'), im = ui.el('img'), pips = ui.el('span', 'rm-pips'), left = ui.el('p', 'rm-left'), note = ui.el('p', 'wc-note', intro);
    im.alt = ''; im.draggable = false; b.append(im); left.setAttribute('aria-live', 'polite'); pips.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < d.need; i++) pips.appendChild(ui.el('i'));
    const paint = msg => {
      const src = doorImg(d); if (im.getAttribute('src') !== src) im.src = src;
      left.textContent = d.hits >= d.need ? tr('opened') : leftText(d); b.setAttribute('aria-label', `${tr('clear')}. ${left.textContent}`);
      [...pips.children].forEach((x, i) => x.classList.toggle('is-on', i < d.hits));
      if (msg) note.textContent = msg;
    };
    for (const n of [2, 3]) { const p = new Image(); p.src = `${IMG}porte-${n}.webp`; }
    dg.onPaint(paint); paint();
    ui.body.append(note, b, left, pips, ui.btn('btn btn-secondary fyd-wide', tr('later'), leave, 'later'));
  }
  /** Porte ouverte : quelle salle, quelle épreuve, quel gain, puis « Entrer ». */
  function roomScene(ui, card, go, leave, more) {
    const g = typeof DigChallenges !== 'undefined' ? DigChallenges.game(card.mode) : null, im = ui.el('img', 'rm-open'), box = ui.el('div', 'rm-room'), t = ui.el('div', 'rm-room-t');
    im.alt = ''; im.src = `${IMG}porte-3.webp`;
    if (g) { const p = ui.el('img', 'rm-room-pic'); p.alt = ''; p.src = g.image; box.append(p); }
    t.append(ui.el('b', null, tr(`n_${card.room}`)));
    if (g) t.append(ui.el('span', null, `${g.title()}. ${g.line()}`));
    t.append(ui.el('small', null, tr(`g_${card.room}`))); box.append(t);
    ui.body.append(ui.el('p', 'rm-left', tr('opened')), im, box);
    if (more) ui.body.append(ui.el('p', 'wc-note', more));
    ui.body.append(ui.btn('btn btn-primary wc-go', tr('enter'), go, 'main'), ui.btn('btn btn-secondary fyd-wide', tr('back'), leave, 'later'));
  }

  // ── Vraies portes ──
  const dg = digger(body => api('POST', '/api/rooms/dig', body), (d, refused) => {
    take(d.view); const id = now && now.id;
    if (!refused && d.result) now = d.result.door; else now = state && state.doors.find(x => x.id === id) || null;
    dg.set(now && now.room ? null : now);
    if (!win.isOpen()) return;
    if (now) win.redraw(); else win.close();
  }, d => take(d.view));
  const win = Q.create({ id: 'rooms-modal', api: '/api/rooms', title: () => tr('title'), read: d => d.view, taken: take, draw(ui) {
    if (now && now.room) { roomScene(ui, now, () => enter(now, after), () => win.close()); return; }
    const fresh = now && state && state.doors.find(d => d.id === now.id);
    if (!fresh) { ui.body.append(ui.el('p', 'wc-note', tr('closed')), ui.btn('btn btn-secondary fyd-wide', tr('back'), () => win.close(), 'main')); return; }
    if (!dg.door || dg.door.id !== fresh.id || dg.door.hits < fresh.hits) dg.set(fresh);
    doorScene(ui, dg, () => win.close(), `${tr('at', { d: ui.num(fresh.depth) })}. ${tr('free')}`);
  } });
  function openDoor(id, done) {
    const d = state && state.doors.find(x => x.id === id); if (!d) return;
    now = d; after = done || null; dg.set(d); if (d.isNew) markSeen(d);
    win.open(() => { dg.stop(); render(); if (done) done(); });
  }
  /** Entre dans une salle connue : visite notée, puis l'épreuve habituelle. */
  async function enter(card, done) {
    let r = null; try { r = await api('POST', '/api/rooms/enter', { room: card.room }); } catch (_) { r = null; }
    if (r && r.data && r.data.view) take(r.data.view);
    const ok = !!(r && r.ok), was = win.isOpen();
    if (ok && was) win.close();
    if (!(ok && DigChallenges.play(card.mode, done)) && typeof DigToasts !== 'undefined') DigToasts.show({ icon: '🚪', text: r && r.data ? tr('closed') : tr('offline'), type: 'info' });
  }
  function markSeen(d) { d.isNew = false; render(); if (api) api('POST', '/api/rooms/seen', { id: d.id }).catch(() => {}); }

  // ── Repère sur l'écran Dig ──
  const short = () => { try { return matchMedia('(max-height: 780px) and (max-width: 480px)').matches; } catch (_) { return false; } };
  const toast = text => { if (typeof DigToasts !== 'undefined') DigToasts.show({ icon: '🚪', text, type: 'success' }); };
  const spot = () => (typeof document === 'undefined' ? null : document.getElementById('room-spot'));
  function render() {
    const s = spot(); if (!s) return;
    clearTimeout(timer);
    const doors = state ? state.doors : [], fresh = doors.find(d => d.isNew);
    if (fresh && quiet()) { timer = setTimeout(render, 1000); return; }   // Rage : le repère attend, la découverte est déjà enregistrée
    s.textContent = ''; s.hidden = !doors.length; s.classList.toggle('is-new', !!fresh);
    if (!doors.length) return;
    const d = fresh || doors[0], b = Q.btn('rm-spot-go', null, e => { e.stopPropagation(); openDoor(d.id); }), im = Q.el('img'), t = Q.el('span', 'rm-spot-t');
    im.alt = ''; im.src = `${IMG}porte-${fresh ? 1 : d.hits * 2 >= d.need ? 2 : 1}.webp`;
    if (fresh) t.append(Q.el('b', null, tr('found')), Q.el('small', null, tr('clear')), Q.el('i', null, tr('door_s'))); else t.append(Q.el('b', null, leftText(d)), Q.el('i', null, tr('door_s')));
    b.append(im, t); b.setAttribute('aria-label', fresh ? `${tr('found')} ${tr('clear')}` : `${tr('door')}. ${leftText(d)}`); s.appendChild(b);
    if (fresh && told !== d.id) { told = d.id; if (short()) toast(tr('found')); }   // téléphone court : icône seule, donc une annonce brève
    if (fresh) { const x = Q.btn('rm-spot-x', '✕', e => { e.stopPropagation(); markSeen(d); }); x.setAttribute('aria-label', tr('later')); x.title = tr('later'); s.appendChild(x); }
  }
  /** État reçu du serveur (page Épreuves, action, sauvegarde). null = fermé. */
  function take(v) { if (v === undefined) return; state = v && Array.isArray(v.doors) ? v : null; render(); }
  /** Porte trouvée à cette sauvegarde : ligne du Journal, puis repère à l'écran (aucune fenêtre). */
  function onFind(f) {
    log('🚪', tr('log', { d: f.depth }), `door:${f.id}`);
    if (api) api('GET', '/api/rooms').then(r => { if (r && r.ok) take(r.data.view); }).catch(() => {});
  }

  /** Haut de la page Épreuves : portes à dégager, salles déjà découvertes. */
  function section(ui, refresh) {
    if (!state) return;
    for (const d of state.doors) {
      const b = ui.btn('rm-row', null, () => openDoor(d.id, refresh), `door:${d.id}`), im = ui.el('img'), t = ui.el('span');
      im.alt = ''; im.src = doorImg(d); t.append(ui.el('b', null, tr('wait')), ui.el('small', null, `${tr('at', { d: ui.num(d.depth) })} · ${leftText(d)}`)); b.append(im, t); ui.body.appendChild(b);
    }
    if (state.rooms.length) {
      const h = ui.el('h3', 'rm-h', tr('rooms')), l = ui.el('div', 'rm-list');
      for (const r of state.rooms) { const g = DigChallenges.game(r.mode), b = ui.btn('rm-tile', null, () => enter(r, refresh), `room:${r.room}`), im = ui.el('img'); im.alt = ''; im.src = g ? g.image : `${IMG}porte-3.webp`; b.append(im, ui.el('b', null, tr(`n_${r.room}`))); l.appendChild(b); }
      ui.body.append(h, l);
    }
    if (state.needDigling) ui.body.appendChild(ui.el('p', 'wc-note', tr('digling')));
  }

  // ── Essai rapide isolé (Paramètres → Bêta) ──
  const TRY = '/api/quick-trial/rooms';
  const tdg = digger(body => _apiFetch('POST', `${TRY}/dig`, { ...body, requestId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}` }), () => { tdg.set(null); trial.reload(); });
  const trial = Q.create({ id: 'rooms-trial-modal', api: TRY, title: () => tr('t_title'), read: d => (d.trial === true ? d : d.trial), draw(ui) {
    const v = ui.data, reset = () => ui.body.appendChild(ui.btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => { tdg.set(null); ui.act('reset'); }, 'reset'));
    const stone = n => { const s = ui.icon(['pierre', 'charbon', 'gres'][n % 3]); s.classList.add('rm-block'); return s; };
    if (!v.door) {
      const b = ui.btn('rm-mine', null, () => ui.act('mine'), 'main'); b.append(stone(v.blocks)); b.setAttribute('aria-label', tr('t_mine', { n: v.of - v.blocks }));
      ui.body.append(ui.el('p', 'wc-note', tr('t_mine', { n: v.of })), b, ui.el('p', 'rm-left', tr('t_block', { a: v.blocks + 1, b: v.of }))); return;
    }
    if (!v.door.room) { if (!tdg.door || tdg.door.hits < v.door.hits) tdg.set(v.door); doorScene(ui, tdg, () => trial.close(), `${tr('found')} ${tr('t_same')}`); return; }
    const go = async () => { const r = await ui.act('enter'); if (!r || !r.ok) return; if (v.game && typeof DigTower !== 'undefined') DigTower.openTrial(() => { if (trial.isOpen()) trial.reload(); }); };
    roomScene(ui, v.door, go, () => trial.close(), !v.game ? tr('t_off') : v.visited ? tr('t_end') : null);
    if (v.visited) reset();
  } });

  function onAccount(a) { if (!a) { state = null; now = null; dg.set(null); win.close(); trial.close(); render(); } }
  function init(d) {
    api = d.api; if (d.quiet) quiet = d.quiet; if (d.log) log = d.log;
    if (typeof I18n !== 'undefined' && I18n.onLangChange) I18n.onLangChange(render);
  }
  return { init, onAccount, onFind, take, section, openDoor, enter, render, trialText: () => tr('t_open'), openTrial: () => { tdg.set(null); trial.open(() => tdg.stop()); }, _txt: TXT, _test: { doorImg, digger } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigRooms;
