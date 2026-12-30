/**
 * tower.js — Tour des mineurs (#246) : choix d'un étage, arène de frappes, résultat. Un seul écran pour le vrai mode et l'essai gratuit : seule la source
 * change. Départ, règles, score et récompense viennent du serveur ; pendant l'essai, aucun appel réseau.
 *
 * Même arène que les duels (pvp.js) : une frappe = un appui réel (doigt, souris, touche non répétée), deux appuis à moins de `minIntervalMs` = un seul,
 * horloge monotone. Le temps court même écran fermé ; le journal de frappes est gardé sur l'appareil jusqu'à la réponse du serveur, puis renvoyé à
 * l'identique après une coupure. La frappe qui atteint l'objectif arrête la partie et l'envoie ; le record est le meilleur temps.
 */
const DigTower = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const P = typeof DigPlays !== 'undefined' ? DigPlays : require('./plays');   // droit d'entrée (#260)
  const API = '/api/challenges/tower', TRY = '/api/quick-trial/tower', IMG = '/assets/challenges/v1/', RUNS = 'dig_tower_runs', KEEP_MS = 3 * 3_600_000, GUARD_MS = 800;
  const FLOORS = ['terre_meuble', 'argile', 'pierre', 'charbon', 'minerai_fer', 'diamant'];   // matériau de chaque étage, du pied au sommet
  const TXT = {
    fr: { title: 'Tour des mineurs', line: 'Frappe assez vite pour monter d\'étage. Sans adversaire.', status: '{a} étages sur {b}', day_open: 'défi du jour à faire', day_done: 'défi du jour réussi', climbed: '{a} / {b} étages', master: 'Maître de la Tour', trial: 'Essai de la Tour',
      floor: 'Étage {n}', daily: 'Défi du jour', goal: '{n} frappes en {s} s', goal_s: '{n} frappes · {s} s', start: 'Commencer', got: 'Récompense reçue', locked: 'Réussis l\'étage {n}', best: 'Record : {n}', near: 'Meilleur essai : {n}', last: 'Dernier : {n}', free: 'Essayer gratuitement (1 min)', real: 'Jouer pour de vrai', ends: 'Encore {t}',
      help: 'Règles', h1: 'Frappe la cible du doigt, à la souris ou avec la barre d\'espace. Chaque frappe compte pour un point, quelle que soit ta pioche.', h2: 'La partie s\'arrête à la dernière frappe de l\'objectif : l\'étage est gagné. Ton record est ton meilleur temps.', h3: 'La récompense tombe une fois par étage, et une fois par jour pour le défi du jour.', h4: 'Le temps continue si tu quittes l\'écran. Aucun effet sur ta mine, tes duels ni ton classement.',
      ready: 'Prépare-toi', tap: 'Frappe !', left: '{n} encore', reached: 'Objectif atteint !', time: 'Temps', hits: 'Frappes', quit: 'Abandonner', sending: 'Envoi du résultat…', e_wait: 'Pas de réseau : ton résultat est gardé et partira dès son retour.', target: 'Cible à frapper',
      win: 'Étage {n} réussi !', win_day: 'Défi du jour réussi !', win_all: 'Tu as conquis la Tour !', score: '{n} frappes', reach: 'Objectif atteint en {t} s', lose: 'Il manquait {n} frappes', lose1: 'Il manquait 1 frappe', bad: 'Essai non validé', bad_t: 'Ces frappes n\'ont pas pu être validées.', rec: 'Nouveau record', gain: 'Ajouté à ton inventaire', sim: 'Récompense d\'essai, non versée', next: 'Étage suivant', again: 'Rejouer', back: 'Retour', rune: 'Rune : {s}',
      other: 'Un essai est déjà en cours, peut-être sur un autre appareil.', e_busy: 'Un essai est déjà en cours.', e_too_late: 'Le résultat est arrivé trop tard pour être compté.', e_not_found: 'Cet essai n\'existe plus.', e_already_submitted: 'Cet essai est déjà terminé.', e_day_over: 'Ce défi du jour est passé : voici le nouveau.', e_antibot: 'Une vérification t\'attend dans la mine : termine-la, puis reviens.', e_too_early: 'Envoi du résultat…', e_stale: 'Cet essai est déjà terminé.' },
    en: { title: 'Miners\' Tower', line: 'Hit fast enough to climb each floor. No opponent.', status: '{a} floors out of {b}', day_open: 'daily challenge to do', day_done: 'daily challenge done', climbed: '{a} / {b} floors', master: 'Master of the Tower', trial: 'Tower trial',
      floor: 'Floor {n}', daily: 'Daily challenge', goal: '{n} hits in {s} s', goal_s: '{n} hits · {s} s', start: 'Start', got: 'Reward received', locked: 'Clear floor {n}', best: 'Best: {n}', near: 'Best try: {n}', last: 'Last: {n}', free: 'Try for free (1 min)', real: 'Play for real', ends: '{t} left',
      help: 'Rules', h1: 'Hit the target with your finger, the mouse or the space bar. Every hit is worth one point, whatever your pickaxe.', h2: 'The game stops on the last hit of the goal: the floor is won. Your record is your best time.', h3: 'The reward comes once per floor, and once a day for the daily challenge.', h4: 'Time keeps running if you leave the screen. No effect on your mine, duels or ranking.',
      ready: 'Get ready', tap: 'Hit!', left: '{n} to go', reached: 'Goal reached!', time: 'Time', hits: 'Hits', quit: 'Give up', sending: 'Sending the result…', e_wait: 'No connection: your result is saved and will be sent once you are back online.', target: 'Target to hit',
      win: 'Floor {n} cleared!', win_day: 'Daily challenge done!', win_all: 'You conquered the Tower!', score: '{n} hits', reach: 'Goal reached in {t} s', lose: '{n} hits short', lose1: '1 hit short', bad: 'Attempt not validated', bad_t: 'These hits could not be validated.', rec: 'New record', gain: 'Added to your inventory', sim: 'Trial reward, not paid', next: 'Next floor', again: 'Play again', back: 'Back', rune: 'Rune: {s}',
      other: 'An attempt is already running, maybe on another device.', e_busy: 'An attempt is already running.', e_too_late: 'The result arrived too late to count.', e_not_found: 'This attempt no longer exists.', e_already_submitted: 'This attempt is already over.', e_day_over: 'That daily challenge is over: here is the new one.', e_antibot: 'A check is waiting in the mine: complete it, then come back.', e_too_early: 'Sending the result…', e_stale: 'This attempt is already over.' },
    nl: { title: 'Mijnwerkerstoren', line: 'Sla snel genoeg om te klimmen. Zonder tegenstander.', status: '{a} van {b} etages', day_open: 'daguitdaging te doen', day_done: 'daguitdaging gehaald', climbed: '{a} / {b} etages', master: 'Meester van de Toren', trial: 'Proef van de Toren',
      floor: 'Etage {n}', daily: 'Daguitdaging', goal: '{n} slagen in {s} s', goal_s: '{n} slagen · {s} s', start: 'Beginnen', got: 'Beloning ontvangen', locked: 'Haal etage {n}', best: 'Record: {n}', near: 'Beste poging: {n}', last: 'Laatste: {n}', free: 'Gratis proberen (1 min)', real: 'Echt spelen', ends: 'Nog {t}',
      help: 'Regels', h1: 'Sla op het doel met je vinger, de muis of de spatiebalk. Elke slag telt voor één punt, welk houweel je ook hebt.', h2: 'Het spel stopt bij de laatste slag van het doel: de etage is gehaald. Je record is je beste tijd.', h3: 'De beloning krijg je één keer per etage, en één keer per dag voor de daguitdaging.', h4: 'De tijd loopt door als je het scherm verlaat. Geen effect op je mijn, duels of klassement.',
      ready: 'Maak je klaar', tap: 'Slaan!', left: 'Nog {n}', reached: 'Doel bereikt!', time: 'Tijd', hits: 'Slagen', quit: 'Opgeven', sending: 'Resultaat verzenden…', e_wait: 'Geen verbinding: je resultaat is bewaard en wordt verzonden zodra je weer online bent.', target: 'Doel om op te slaan',
      win: 'Etage {n} gehaald!', win_day: 'Daguitdaging gehaald!', win_all: 'Je hebt de Toren veroverd!', score: '{n} slagen', reach: 'Doel bereikt in {t} s', lose: '{n} slagen te weinig', lose1: '1 slag te weinig', bad: 'Poging niet goedgekeurd', bad_t: 'Deze slagen konden niet worden goedgekeurd.', rec: 'Nieuw record', gain: 'Toegevoegd aan je inventaris', sim: 'Proefbeloning, niet uitbetaald', next: 'Volgende etage', again: 'Opnieuw', back: 'Terug', rune: 'Rune: {s}',
      other: 'Er loopt al een poging, misschien op een ander toestel.', e_busy: 'Er loopt al een poging.', e_too_late: 'Het resultaat kwam te laat om mee te tellen.', e_not_found: 'Deze poging bestaat niet meer.', e_already_submitted: 'Deze poging is al voorbij.', e_day_over: 'Die daguitdaging is voorbij: hier is de nieuwe.', e_antibot: 'Er wacht een controle in de mijn: rond die af en kom terug.', e_too_early: 'Resultaat verzenden…', e_stale: 'Deze poging is al voorbij.' },
    es: { title: 'Torre de los mineros', line: 'Golpea lo bastante rápido para subir de piso. Sin rival.', status: '{a} pisos de {b}', day_open: 'reto del día pendiente', day_done: 'reto del día superado', climbed: '{a} / {b} pisos', master: 'Maestro de la Torre', trial: 'Prueba de la Torre',
      floor: 'Piso {n}', daily: 'Reto del día', goal: '{n} golpes en {s} s', goal_s: '{n} golpes · {s} s', start: 'Empezar', got: 'Recompensa recibida', locked: 'Supera el piso {n}', best: 'Récord: {n}', near: 'Mejor intento: {n}', last: 'Último: {n}', free: 'Probar gratis (1 min)', real: 'Jugar de verdad', ends: 'Quedan {t}',
      help: 'Reglas', h1: 'Golpea la diana con el dedo, el ratón o la barra espaciadora. Cada golpe vale un punto, sea cual sea tu pico.', h2: 'La partida se para en el último golpe del objetivo: piso ganado. Tu récord es tu mejor tiempo.', h3: 'La recompensa llega una vez por piso, y una vez al día en el reto del día.', h4: 'El tiempo sigue si sales de la pantalla. No afecta a tu mina, tus duelos ni tu clasificación.',
      ready: 'Prepárate', tap: '¡Golpea!', left: 'Faltan {n}', reached: '¡Objetivo alcanzado!', time: 'Tiempo', hits: 'Golpes', quit: 'Abandonar', sending: 'Enviando el resultado…', e_wait: 'Sin conexión: tu resultado está guardado y se enviará cuando vuelva la red.', target: 'Diana para golpear',
      win: '¡Piso {n} superado!', win_day: '¡Reto del día superado!', win_all: '¡Has conquistado la Torre!', score: '{n} golpes', reach: 'Objetivo alcanzado en {t} s', lose: 'Faltaron {n} golpes', lose1: 'Faltó 1 golpe', bad: 'Intento no validado', bad_t: 'Estos golpes no se han podido validar.', rec: 'Nuevo récord', gain: 'Añadido a tu inventario', sim: 'Recompensa de prueba, no se entrega', next: 'Piso siguiente', again: 'Repetir', back: 'Volver', rune: 'Runa: {s}',
      other: 'Ya hay un intento en curso, quizá en otro dispositivo.', e_busy: 'Ya hay un intento en curso.', e_too_late: 'El resultado llegó demasiado tarde para contar.', e_not_found: 'Este intento ya no existe.', e_already_submitted: 'Este intento ya ha terminado.', e_day_over: 'Ese reto del día ya pasó: aquí está el nuevo.', e_antibot: 'Te espera una verificación en la mina: complétala y vuelve.', e_too_early: 'Enviando el resultado…', e_stale: 'Este intento ya ha terminado.' },
    it: { title: 'Torre dei minatori', line: 'Colpisci abbastanza in fretta per salire. Senza avversario.', status: '{a} piani su {b}', day_open: 'sfida del giorno da fare', day_done: 'sfida del giorno superata', climbed: '{a} / {b} piani', master: 'Maestro della Torre', trial: 'Prova della Torre',
      floor: 'Piano {n}', daily: 'Sfida del giorno', goal: '{n} colpi in {s} s', goal_s: '{n} colpi · {s} s', start: 'Inizia', got: 'Ricompensa ricevuta', locked: 'Supera il piano {n}', best: 'Record: {n}', near: 'Miglior tentativo: {n}', last: 'Ultimo: {n}', free: 'Prova gratis (1 min)', real: 'Gioca davvero', ends: 'Ancora {t}',
      help: 'Regole', h1: 'Colpisci il bersaglio con il dito, il mouse o la barra spaziatrice. Ogni colpo vale un punto, qualunque sia il tuo piccone.', h2: 'La partita si ferma all\'ultimo colpo dell\'obiettivo: piano vinto. Il tuo record è il tuo miglior tempo.', h3: 'La ricompensa arriva una volta per piano, e una volta al giorno per la sfida del giorno.', h4: 'Il tempo continua se lasci lo schermo. Nessun effetto sulla tua miniera, sui duelli o sulla classifica.',
      ready: 'Preparati', tap: 'Colpisci!', left: 'Ancora {n}', reached: 'Obiettivo raggiunto!', time: 'Tempo', hits: 'Colpi', quit: 'Abbandona', sending: 'Invio del risultato…', e_wait: 'Nessuna rete: il risultato è salvato e partirà appena torna.', target: 'Bersaglio da colpire',
      win: 'Piano {n} superato!', win_day: 'Sfida del giorno superata!', win_all: 'Hai conquistato la Torre!', score: '{n} colpi', reach: 'Obiettivo raggiunto in {t} s', lose: 'Mancavano {n} colpi', lose1: 'Mancava 1 colpo', bad: 'Tentativo non convalidato', bad_t: 'Questi colpi non sono stati convalidati.', rec: 'Nuovo record', gain: 'Aggiunto al tuo inventario', sim: 'Ricompensa di prova, non versata', next: 'Piano successivo', again: 'Rigioca', back: 'Indietro', rune: 'Runa: {s}',
      other: 'Un tentativo è già in corso, forse su un altro dispositivo.', e_busy: 'Un tentativo è già in corso.', e_too_late: 'Il risultato è arrivato troppo tardi per contare.', e_not_found: 'Questo tentativo non esiste più.', e_already_submitted: 'Questo tentativo è già finito.', e_day_over: 'Quella sfida del giorno è passata: ecco la nuova.', e_antibot: 'Una verifica ti aspetta in miniera: completala, poi torna.', e_too_early: 'Invio del risultato…', e_stale: 'Questo tentativo è già finito.' },
  };
  const tr = Q.translator(TXT), lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const secs = ms => { const n = Math.round(ms / 100) / 10; try { return n.toLocaleString(lang(), { minimumFractionDigits: 1 }); } catch (_) { return n.toFixed(1); } };
  /** Refus définitifs : l'essai gardé sur l'appareil ne sert plus. Tout le reste (réseau, serveur occupé, vérification) se retente. */
  const FINAL = ['too_late', 'not_found', 'already_submitted', 'preview_off', 'no_session', 'stale'];

  // ── Règles d'une frappe, identiques au serveur ──
  /** Ajoute la frappe à l'instant `t` (ms depuis le départ) si elle compte ; rend vrai si elle est comptée. */
  function hit(taps, t, { target, seconds, minIntervalMs }) {
    if (taps.length >= target || t < 0 || t > seconds * 1000 || (taps.length && t - taps[taps.length - 1] < minIntervalMs)) return false;
    taps.push(t); return true;
  }

  // ── Journal gardé sur l'appareil ──
  const runs = () => { try { const x = JSON.parse(localStorage.getItem(RUNS) || '{}'); return x && typeof x === 'object' ? x : {}; } catch (_) { return {}; } };
  function keep(id, rec) {
    const all = runs(); if (rec) all[id] = rec; else delete all[id];
    for (const [k, r] of Object.entries(all)) if (!r || !(Date.now() - r.t0 < KEEP_MS)) delete all[k];
    try { localStorage.setItem(RUNS, JSON.stringify(all)); } catch (_) { /* stockage plein : l'essai continue en mémoire */ }
  }
  let uid = null;

  /** Une fenêtre par source ; `st` : étage choisi, essai en cours, résultat affiché. */
  function make(id, api, isTrial, over) {
    const st = { pick: null, play: null, seen: null, seenAt: 0, ask: null, ui: null, n: null, raf: 0, end: 0, again: 0, saved: 0, trial: isTrial, api, win: null };
    const win = Q.create({ id, api, title: () => tr(isTrial ? 'trial' : 'title'), draw: ui => draw(ui, st), errorText: code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : P.errorText(code)),
      back: () => { if (!st.ask) return false; st.ask = null; win.redraw(); return true; },
      taken: v => { if (!st.play && !isTrial && v.active) { const r = runs()[v.active.id]; if (r && r.uid === uid) resume(st, r); } },
      replay: result => settle(st, result),
      // Résultat sans réponse : il repart seul, inutile de demander au joueur de réessayer
      send: async (kind, body) => { let r = null; try { r = await (kind === 'start' && !isTrial ? P.send(api, body) : _apiFetch('POST', `${api}/${kind}`, body)); } catch (_) { r = null; } return kind === 'submit' && !(r && r.data) ? { ok: false, data: { code: 'wait' } } : r; }, ...over });
    win.st = st; st.win = win; return win;
  }
  const real = make('tower-modal', API, false, { read: d => d.view }), trial = make('tower-trial-modal', TRY, true, { read: d => (d.trial === true ? d : d.trial) });   // la lecture rend la vue elle-même, une action la range dans `trial`

  function open(done) {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('ch:tower');   // #164
    real.st.seen = null; real.st.ask = null; real.open(done);
  }
  function openTrial(done) { Object.assign(trial.st, { pick: null, seen: null }); stop(trial.st); trial.open(() => { stop(trial.st); if (done) done(); }); }

  // ── Essai : temps, frappes, envoi ──
  /** `elapsed` : temps déjà écoulé depuis la première seconde de jeu ; négatif pendant le compte à rebours. */
  function begin(st, a, elapsed, taps = []) {
    clearTimers(st);
    st.seen = null; st.play = { a, taps, at0: performance.now() - elapsed, phase: 'play', input: null, tries: 0, max: elapsed };
    save(st, true); arm(st);
  }
  function resume(st, r) {
    begin(st, r.a, Math.max(Date.now() - r.t0, r.max), r.taps); st.play.input = r.input;
    if (now(st.play) >= r.a.seconds * 1000 || r.done || r.taps.length >= r.a.target) finish(st);
  }
  /** Temps écoulé, jamais en recul : un rechargement ou une horloge modifiée ne rend pas de temps. */
  const now = p => (p.max = Math.max(p.max, performance.now() - p.at0));
  const span = p => p.a.seconds * 1000;
  function clearTimers(st) { cancelAnimationFrame(st.raf); clearTimeout(st.end); clearTimeout(st.again); }
  function stop(st) { clearTimers(st); if (st.play && !st.trial) keep(st.play.a.id, null); st.play = null; }
  function save(st, force) {
    const p = st.play; if (!p || st.trial || (!force && performance.now() - st.saved < 400)) return;
    st.saved = performance.now(); const e = now(p);
    keep(p.a.id, { uid, a: p.a, taps: p.taps, t0: Date.now() - e, max: e, input: p.input, done: p.phase !== 'play' });
  }
  function arm(st) {
    const p = st.play, loop = () => { if (st.play !== p || p.phase !== 'play') return; if (now(p) >= span(p)) { finish(st); return; } paint(st); save(st); st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
    st.end = setTimeout(() => { if (st.play === p && p.phase === 'play') finish(st); }, Math.max(0, span(p) - now(p)) + 60);   // arrière-plan : pas d'image, mais une fin
  }
  function finish(st) {
    const p = st.play; if (!p || p.phase !== 'play') return;
    clearTimers(st); p.phase = 'send'; save(st, true); paint(st); send(st);
  }
  /** Envoi répété jusqu'à la réponse, fenêtre ouverte ou non ; le serveur ne compte l'essai qu'une fois. */
  async function send(st) {
    const p = st.play; if (!p || p.phase !== 'send' || p.sending) return;
    p.sending = true; clearTimeout(st.again); let r = null; const body = { id: p.a.id, taps: p.taps, input: p.input };
    if (st.win.isOpen() && st.ui) r = await st.ui.act('submit', body);
    else { try { r = await _apiFetch('POST', `${st.api}/submit`, body); } catch (_) { r = null; } if (r && r.ok) settle(st, r.data.result); }
    p.sending = false; if (st.play !== p) return;
    const code = r && r.data && r.data.code;
    if (FINAL.includes(code)) { stop(st); if (st.win.isOpen()) st.win.redraw(); return; }
    p.tries += 1; st.again = setTimeout(() => send(st), code === 'too_early' ? 1500 : Math.min(30_000, 2000 * 2 ** Math.min(p.tries, 4)));
  }
  /** Réponse du serveur, avant l'affichage du nouvel état. */
  function settle(st, result) {
    if (!result) return;
    if (result.started) begin(st, result.started, (result.started.agoMs || 0) - result.started.countdownMs);
    if (result.ended) { stop(st); st.seen = result.ended; st.seenAt = performance.now(); if (result.ended.status === 'won') st.pick = null; }
  }
  function onHit(st, e) {
    const p = st.play; if (!p || p.phase !== 'play' || !e.isTrusted || (e.type === 'pointerdown' && e.button)) return;
    e.preventDefault(); e.stopPropagation();
    if (!hit(p.taps, Math.round(now(p)), p.a)) return;
    p.input = e.type === 'keydown' ? 'key' : e.pointerType === 'mouse' ? 'mouse' : 'touch'; save(st);
    const b = st.n && st.n.hit; if (b) { b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); }
    if (p.taps.length >= p.a.target) finish(st); else paint(st);
  }

  /** Départ d'un étage : gratuit, il part aussitôt ; en gemmes, la confirmation d'abord (#260). */
  function launch(ui, st, slot) {
    const p = ui.data.plays;
    if (P.paying(p)) { st.ask = slot; ui.redraw(); } else ui.act('start', { slot, ...(p ? { quote: p.quote } : {}) });
  }

  // ── Dessin ──
  function draw(ui, st) {
    st.ui = ui; st.n = null;
    const x = st.ask && !st.play && !ui.data.active && floorOf(ui.data, st.ask);
    if (x && P.paying(ui.data.plays)) {
      const head = ui.el('p', 'tw-name', `${nameOf(ui.data, x)} · ${tr('goal', { n: x.target, s: x.seconds })}`);
      P.ask(ui, ui.data.plays, { head, got: x.cleared, yes: p => { st.ask = null; ui.act('start', { slot: x.slot, quote: p.quote }); }, no: () => { st.ask = null; ui.redraw(); } }); return;
    }
    st.ask = null;
    if (st.play) drawArena(ui, st); else if (st.seen) drawEnd(ui, st); else drawHome(ui, st);
  }
  const floorOf = (v, slot) => (v.daily && v.daily.slot === slot ? v.daily : v.stages.find(s => s.slot === slot)) || null;
  const nameOf = (v, s) => (s.n ? tr('floor', { n: s.n }) : tr('daily'));
  const pic = (ui, s) => { const i = ui.icon(FLOORS[(s.n || s.stage || 1) - 1] || FLOORS[0]); i.classList.add('tw-mat'); return i; };
  function prizes(ui, reward) {
    const ul = ui.el('ul', 'fil-prizes'); for (const [k, q] of Object.entries(reward)) { const li = ui.el('li'); li.title = ui.name(k); li.setAttribute('aria-label', `${q} ${ui.name(k)}`); li.append(ui.icon(k), ui.el('b', null, String(q))); ul.appendChild(li); } return ul;
  }
  /** Record : meilleur temps ; étage jamais réussi : meilleure approche. */
  const record = (r, target) => (r.ms != null ? tr('best', { n: `${secs(r.ms)} s` }) : tr('near', { n: `${r.score} / ${target}` }));
  /** Dernier essai : son temps ou ses frappes ; rien pour une réussite d'avant le chronométrage. */
  const last = (r, target) => (r.lastMs != null ? `${secs(r.lastMs)} s` : r.last < target ? `${r.last} / ${target}` : '');

  function drawHome(ui, st) {
    const v = ui.data, el = ui.el, hero = el('section', 'sv-hero tw-hero'), all = v.done === v.total, playable = x => x && !x.locked && x.unlocked !== false;
    hero.style.backgroundImage = `linear-gradient(90deg, rgba(20, 17, 38, 0.9) 25%, rgba(20, 17, 38, 0.1)), url("${IMG}tour.webp")`;
    if (all && !v.trial) { const m = el('img', 'tw-master'); m.alt = ''; m.src = `${IMG}tour-maitre.webp`; hero.append(m, el('b', null, tr('master'))); }
    hero.append(el(all && !v.trial ? 'small' : 'b', null, tr('climbed', { a: v.done, b: v.total }))); ui.body.appendChild(hero);
    if (v.active) {
      const c = el('section', 'wc-card'); c.append(el('p', null, tr('other')), ui.progress(t => tr('ends', { t }), { startedAt: v.active.startedMs, endsAt: v.now + v.active.leftMs }), ui.btn('btn btn-secondary', tr('quit'), () => ui.act('quit', { id: v.active.id }), 'main')); ui.body.appendChild(c); return;
    }
    let s = st.pick && floorOf(v, st.pick); if (!playable(s)) s = v.stages.find(x => x.unlocked && !x.cleared) || (playable(v.daily) && !v.daily.cleared ? v.daily : v.stages[v.stages.length - 1]);
    const c = el('section', 'wc-card tw-pick'), top = el('div', 'tw-pick-top'), t = el('div', 'fil-row-t'); t.append(el('b', null, nameOf(v, s)), el('span', null, tr('goal', { n: s.target, s: s.seconds })));
    if (s.record) t.appendChild(el('small', null, record(s.record, s.target))); top.append(pic(ui, s), t, s.cleared ? el('small', 'tw-got', `✓ ${tr('got')}`) : prizes(ui, s.reward));
    const go = ui.btn('btn btn-primary wc-go', `${tr('start')}${P.tag(v.plays)}`, () => launch(ui, st, s.slot), 'main'), day = P.line(ui, v.plays); go.disabled = P.blocked(v.plays);
    c.append(top, go, ...(day ? [day] : [])); ui.body.appendChild(c);
    // La Tour, du sommet au pied ; le défi du jour au-dessus
    const list = el('ol', 'fil-levels tw-tower');
    const row = x => {
      const li = el('li'), can = playable(x), b = ui.btn(`fil-row${x.cleared ? ' is-done' : can ? ' is-open' : ' is-locked'}`, null, () => { st.pick = x.slot; ui.redraw(); const g = ui.body && ui.body.querySelector('.wc-go'); if (g) { g.scrollIntoView({ block: 'nearest' }); g.focus({ preventScroll: true }); } }, `s:${x.slot}`), tx = el('span', 'fil-row-t'), n = el('span', 'fil-n', x.n ? String(x.n) : '☀'); n.setAttribute('aria-hidden', 'true');
      b.disabled = !can; b.setAttribute('aria-pressed', String(x.slot === s.slot)); tx.append(el('b', null, nameOf(v, x)), el('small', null, can ? tr('goal_s', { n: x.target, s: x.seconds }) : tr('locked', { n: x.n ? x.n - 1 : 2 })));
      if (can && x.record) { const l = last(x.record, x.target); tx.appendChild(el('small', 'tw-rec', record(x.record, x.target) + (l && ` · ${tr('last', { n: l })}`))); }
      b.append(n, pic(ui, x), tx); if (x.reward && !x.cleared) b.appendChild(prizes(ui, x.reward)); b.appendChild(el('span', 'fil-end', x.cleared ? '✓' : can ? '' : '🔒')); li.appendChild(b); return li;
    };
    if (v.daily) list.appendChild(row(v.daily.locked ? { locked: true, stage: 2 } : v.daily));
    for (const x of [...v.stages].reverse()) list.appendChild(row(x));
    ui.body.appendChild(list);
    const d = el('details', 'wc-help'); d.appendChild(el('summary', null, `ⓘ ${tr('help')}`)); for (const k of ['h1', 'h2', ...(v.trial ? [] : ['h3', 'h4'])]) d.appendChild(el('p', null, tr(k))); for (const x of P.rules(v.plays)) d.appendChild(el('p', null, x)); ui.body.appendChild(d);
    ui.body.appendChild(v.trial ? ui.btn('btn btn-secondary fyd-wide', tr('real'), () => { trial.close(); open(); }, 'real') : ui.btn('btn btn-secondary fyd-wide', tr('free'), () => { real.close(); openTrial(); }, 'try'));
  }

  function drawArena(ui, st) {
    const p = st.play, el = ui.el, s = floorOf(ui.data, p.a.slot), w = el('section', 'tw-arena'), bar = el('div', 'tw-top'), n = {};
    const cell = (k, label) => { const x = el('div'); n[k] = el('b', null, ''); x.append(el('small', null, tr(label)), n[k]); bar.appendChild(x); }; cell('time', 'time'); cell('score', 'hits');
    n.hit = ui.btn('tw-hit', null, e => e.preventDefault(), 'main'); n.hit.setAttribute('aria-label', tr('target'));
    n.hit.addEventListener('pointerdown', e => onHit(st, e)); n.hit.addEventListener('contextmenu', e => e.preventDefault());
    n.hit.addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) onHit(st, e); });
    const img = el('img'); img.alt = ''; img.draggable = false; img.src = `${IMG}tour-cible.webp`; n.count = el('span', 'tw-count'); n.count.setAttribute('aria-hidden', 'true'); n.hit.append(img, n.count);
    n.msg = el('p', 'tw-msg'); n.msg.setAttribute('role', 'status'); n.out = ui.btn('btn btn-secondary tw-out', tr('quit'), () => leave(ui, st), 'out');
    w.append(el('p', 'tw-name', `${s ? nameOf(ui.data, s) : ''} · ${tr('goal', { n: p.a.target, s: p.a.seconds })}`), bar, n.hit, n.msg, n.out); ui.body.appendChild(w); st.n = n; paint(st);
  }
  function leave(ui, st) { const id = st.play.a.id; stop(st); ui.act('quit', { id }); }
  const put = (e, k, x) => { if (e[k] !== x) e[k] = x; };
  function paint(st) {
    const p = st.play, n = st.n; if (!p || !n || !n.hit.isConnected) return;
    const t = now(p), live = p.phase === 'play', wait = live && t < 0, won = p.taps.length >= p.a.target, got = Math.min(p.taps.length, p.a.target), at = won ? p.taps[got - 1] : live ? Math.max(0, t) : span(p);   // objectif atteint : chrono figé
    put(n.time, 'textContent', `${Math.max(0, Math.ceil((span(p) - at) / 1000))} s`); put(n.score, 'textContent', `${got} / ${p.a.target}`);
    n.hit.style.setProperty('--p', `${Math.min(100, got / p.a.target * 100)}%`); n.hit.classList.toggle('is-won', won); n.hit.classList.toggle('is-wait', wait || !live);
    n.hit.setAttribute('aria-disabled', String(wait || !live)); put(n.count, 'textContent', wait ? String(Math.ceil(-t / 1000)) : '');
    put(n.msg, 'textContent', won ? tr('reached') : !live ? tr('sending') : wait ? tr('ready') : tr('tap'));   // stable pendant la frappe : rien à relire à chaque coup
    n.out.style.visibility = live ? '' : 'hidden'; put(n.out, 'disabled', !live);
  }

  function drawEnd(ui, st) {
    const v = ui.data, e = st.seen, el = ui.el, won = e.status === 'won', bad = e.status === 'invalid', s = floorOf(v, e.slot), c = el('section', `wc-card fil-win tw-end${won ? ' is-won' : ''}`), top = v.done === v.total && e.slot === `e${v.total}` && !v.trial; c.setAttribute('role', 'status');
    const img = el('img', 'tw-end-pic'); img.alt = ''; img.src = `${IMG}${top && e.first ? 'tour-maitre' : 'tour-cible'}.webp`; c.appendChild(img);
    c.appendChild(el('h3', null, bad ? tr('bad') : won ? (top && e.first ? tr('win_all') : e.slot[0] === 'j' ? tr('win_day') : tr('win', { n: e.slot.slice(1) })) : e.target - e.score === 1 ? tr('lose1') : tr('lose', { n: e.target - e.score })));
    if (bad) c.appendChild(el('p', null, tr('bad_t')));
    else { c.appendChild(el('strong', null, tr('score', { n: `${e.score} / ${e.target}` }))); if (won) c.appendChild(el('span', null, tr('reach', { t: secs(e.reachedMs) }))); c.appendChild(el('span', `sv-rec${e.isRecord ? ' is-new' : ''}`, e.isRecord ? `★ ${tr('rec')}` : record(e.record, e.target))); }
    if (e.reward.length) {
      const ul = el('ul', 'fil-gains'); for (const x of e.reward) { const li = el('li'); li.append(ui.icon(x.item), el('b', null, `+${ui.num(x.qty)}`), el('span', null, x.rune ? tr('rune', { s: ui.name(x.item) }) : ui.name(x.item))); ul.appendChild(li); } c.append(ul, el('p', 'fyd-note', tr(v.trial ? 'sim' : 'gain')));
    }
    const next = won && e.slot[0] === 'e' ? v.stages.find(x => x.n === Number(e.slot.slice(1)) + 1) : null, row = el('div', 'fyd-row'), home = pick => { st.seen = null; st.pick = pick; ui.redraw(); };
    const again = ui.btn(`btn ${next ? 'btn-secondary' : 'btn-primary'}`, `${tr('again')}${P.tag(v.plays)}`, () => launch(ui, st, e.slot), next ? 'again' : 'main'); again.hidden = !s || P.blocked(v.plays);
    row.append(...(next ? [again, ui.btn('btn btn-primary', tr('next'), () => home(next.slot), 'main')] : [ui.btn('btn btn-secondary', tr('back'), () => home(null), 'home'), again])); if (again.hidden) row.classList.add('is-one'); c.appendChild(row);
    if (next) c.appendChild(ui.btn('sv-stop', tr('back'), () => home(null), 'home'));
    ui.body.appendChild(c);
    // Le doigt frappe encore quand le temps s'arrête : les boutons attendent un instant
    const rest = GUARD_MS - (performance.now() - st.seenAt), bs = [...c.querySelectorAll('button')];
    if (rest > 0) { bs.forEach(b => { b.disabled = true; }); setTimeout(() => { bs.forEach(b => { b.disabled = false; }); const m = c.isConnected && c.querySelector('[data-k="main"]'); if (m) m.focus({ preventScroll: true }); }, rest); }
  }

  // ── Compte, arrière-plan, retour du réseau ──
  /** Reprend un essai resté sur cet appareil : encore en cours, l'arène se rouvre ; terminé, il part au serveur. */
  function onAccount(a) {
    if (a && a.id === uid && real.st.play) return;   // même compte relu en pleine partie : rien à reprendre
    clearTimers(real.st); real.st.play = null; real.st.seen = null; uid = a ? a.id : null; if (!uid) return;
    const mine = Object.values(runs()).filter(r => r && r.uid === uid && r.a && Array.isArray(r.taps) && Date.now() - r.t0 < KEEP_MS).sort((x, y) => y.t0 - x.t0)[0]; if (!mine) return;
    resume(real.st, mine); if (real.st.play && real.st.play.phase === 'play' && !real.isOpen()) real.open();
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(real.st, true); });
    window.addEventListener('pagehide', () => save(real.st, true));
    window.addEventListener('online', () => { for (const w of [real, trial]) if (w.st.play && !w.st.play.sending) send(w.st); });
  }
  if (typeof DigChallenges !== 'undefined') DigChallenges.add('tower', { title: () => tr('title'), line: () => tr('line'), image: `${IMG}tour.webp`, open, onAccount, close: () => { real.close(); trial.close(); }, mark: b => { b.dataset.discNode = 'ch:tower'; },
    status: m => `${tr('status', { a: m.done, b: m.total })}${m.daily ? ` · ${tr(m.daily === 'done' ? 'day_done' : 'day_open')}` : ''}` });
  return { open, openTrial, close: real.close, hit, _txt: TXT, FINAL, FLOORS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigTower;
