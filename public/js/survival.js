/**
 * survival.js — Épreuve des profondeurs (#245) : accueil (record, seuils du jour, Digling), combat, entre-vagues, bilan. Un seul écran pour le vrai mode et
 * l'essai gratuit : seule la source change. Tout vient du serveur ; le combat est rejoué par la scène des grottes (DigWildCave.fight).
 * Fermer suspend l'épreuve ; elle reprend exactement au même tour. Entrées : page des Diglings, Épreuves, salles enfouies (DigChallenges.play('survival')).
 */
const DigSurvival = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const P = typeof DigPlays !== 'undefined' ? DigPlays : require('./plays');   // droit d'entrée (#260)
  const API = '/api/challenges/survival', TRY = '/api/quick-trial/survival', IMG = '/assets/creatures/caves/v4/profondeurs.webp', CSS = '/assets/creatures/combat/v1/';
  const TXT = {
    fr: { title: 'Épreuve des profondeurs', tag: 'Survie', line: 'Combien de vagues ton {DIGLING} tiendra-t-il ?', record: 'Record : vague {n}', record0: 'Pas encore de record', ongoing: 'Épreuve en cours', need: 'Fais éclore un {DIGLING} pour entrer.', by: '{d}, niveau {l}',
      today: 'Récompenses du jour', firsts: 'Première fois', wave: 'Vague {n}', paid: 'reçu aujourd\'hui', first_ok: 'reçu', start: 'Commencer', free: 'Essayer gratuitement (1 min)', who: 'Qui entre ?', lvl: 'niv. {n}', loan: 'prêté pour l\'essai',
      tired: 'Repos : {t}', away: 'En expédition : {t}', camp: 'Au camp : {t}', fighting: 'Déjà au combat', swap: 'Changer', help: 'Règles', hist: 'Dernières épreuves', hist_l: 'vague {n}',
      h1: 'Les adversaires arrivent un par un, de plus en plus forts. Un gardien toutes les {b} vagues.', h2: 'Tes PV et la recharge de ton talent ne repartent pas de zéro entre deux vagues. Toutes les {c} vagues, choisis un soin ou un bouclier.', h3: 'L\'énergie est dépensée une seule fois, au départ. Ferme quand tu veux : l\'épreuve t\'attend au même tour.', h4: 'À la fin, défaite ou arrêt, chaque palier atteint est payé une fois par jour. Aucun {DIGLING} n\'est perdu.', h5: 'L\'épreuve s\'arrête à la vague {m}.',
      won: 'Vague {n} gagnée !', coming: 'Ensuite : vague {n}', guard: 'Gardien', d1: 'Facile', d2: 'Équilibré', d3: 'Difficile', d4: 'Redoutable', diff: 'Difficulté : {t}', foe: '{h} PV · coup de {a}', go: 'Vague suivante', pick: 'Choisis une aide', heal: 'Souffler', heal_t: '+{n} PV', shield: 'Se couvrir', shield_t: 'bouclier de {n}, prochaine vague', hp: '{a} / {b} PV',
      stop: 'Terminer l\'épreuve', stop_q: 'Terminer maintenant ?', stop_t: 'Vagues gagnées : {n}. Tes récompenses sont gardées.', stop_t0: 'Aucune vague gagnée : rien à recevoir. L\'énergie n\'est pas rendue.', stop_try: 'L\'essai s\'arrête ici.', yes: 'Terminer', no: 'Continuer',
      over_lost: 'Ton {DIGLING} est à bout de forces', over_left: 'Épreuve terminée', over_capped: 'Tu es allé au bout des profondeurs !', waves: 'Vagues gagnées : {n}', new_rec: 'Nouveau record !', best: 'Record : {n}', xp: '+{n} XP', xp_up: '+{n} XP · niveau {l} !', gains: 'Ajouté à ton inventaire', sim: 'Récompense simulée', seal: 'Sceau gagné', nogain: 'Paliers du jour déjà reçus.', nogain0: 'Premier palier : vague {n}.', again: 'Rejouer', back: 'Retour', real: 'Jouer pour de vrai',
      e_tired: 'Ton {DIGLING} doit se reposer.', e_already_away: 'Ton {DIGLING} est en expédition.', e_in_training: 'Ton {DIGLING} s\'entraîne au camp.', e_in_cave: 'Ton {DIGLING} est déjà au combat.', e_stale: 'Déjà joué : écran mis à jour.', e_cooldown: 'Talent en recharge.', e_preview_off: 'L\'épreuve est fermée pour le moment.', e_run_active: 'Une épreuve est déjà en cours.' },
    en: { title: 'Trial of the Depths', tag: 'Survival', line: 'How many waves can your {DIGLING} hold?', record: 'Record: wave {n}', record0: 'No record yet', ongoing: 'Trial in progress', need: 'Hatch a {DIGLING} to enter.', by: '{d}, level {l}',
      today: 'Today\'s rewards', firsts: 'First time', wave: 'Wave {n}', paid: 'received today', first_ok: 'received', start: 'Start', free: 'Try for free (1 min)', who: 'Who goes in?', lvl: 'lvl {n}', loan: 'on loan for the trial',
      tired: 'Resting: {t}', away: 'On an expedition: {t}', camp: 'At the camp: {t}', fighting: 'Already fighting', swap: 'Change', help: 'Rules', hist: 'Latest runs', hist_l: 'wave {n}',
      h1: 'Opponents come one at a time, stronger and stronger. A guardian every {b} waves.', h2: 'Your health and your talent\'s recharge carry over from one wave to the next. Every {c} waves, choose healing or a shield.', h3: 'Energy is spent only once, at the start. Close whenever you like: the trial waits at the same turn.', h4: 'At the end, whether you lose or stop, each milestone reached pays once a day. No {DIGLING} is ever lost.', h5: 'The trial ends at wave {m}.',
      won: 'Wave {n} won!', coming: 'Next: wave {n}', guard: 'Guardian', d1: 'Easy', d2: 'Balanced', d3: 'Hard', d4: 'Fearsome', diff: 'Difficulty: {t}', foe: '{h} HP · hits for {a}', go: 'Next wave', pick: 'Choose some help', heal: 'Catch breath', heal_t: '+{n} HP', shield: 'Take cover', shield_t: 'shield of {n}, next wave', hp: '{a} / {b} HP',
      stop: 'End the trial', stop_q: 'End it now?', stop_t: 'Waves won: {n}. You keep your rewards.', stop_t0: 'No wave won: nothing to receive. Energy is not refunded.', stop_try: 'The free trial stops here.', yes: 'End', no: 'Keep going',
      over_lost: 'Your {DIGLING} is worn out', over_left: 'Trial over', over_capped: 'You reached the very bottom!', waves: 'Waves won: {n}', new_rec: 'New record!', best: 'Record: {n}', xp: '+{n} XP', xp_up: '+{n} XP · level {l}!', gains: 'Added to your inventory', sim: 'Simulated reward', seal: 'Seal earned', nogain: 'Today\'s milestones already received.', nogain0: 'First milestone: wave {n}.', again: 'Play again', back: 'Back', real: 'Play for real',
      e_tired: 'Your {DIGLING} needs rest.', e_already_away: 'Your {DIGLING} is on an expedition.', e_in_training: 'Your {DIGLING} is training at the camp.', e_in_cave: 'Your {DIGLING} is already fighting.', e_stale: 'Already played: screen updated.', e_cooldown: 'Talent recharging.', e_preview_off: 'The trial is closed for now.', e_run_active: 'A trial is already in progress.' },
    nl: { title: 'Proef van de diepte', tag: 'Overleven', line: 'Hoeveel golven houdt je {DIGLING} vol?', record: 'Record: golf {n}', record0: 'Nog geen record', ongoing: 'Proef bezig', need: 'Broed een {DIGLING} uit om binnen te gaan.', by: '{d}, niveau {l}',
      today: 'Beloningen van vandaag', firsts: 'Eerste keer', wave: 'Golf {n}', paid: 'vandaag ontvangen', first_ok: 'ontvangen', start: 'Beginnen', free: 'Gratis proberen (1 min)', who: 'Wie gaat binnen?', lvl: 'niv. {n}', loan: 'geleend voor de test',
      tired: 'Rust: {t}', away: 'Op expeditie: {t}', camp: 'In het kamp: {t}', fighting: 'Al in gevecht', swap: 'Wijzigen', help: 'Regels', hist: 'Laatste proeven', hist_l: 'golf {n}',
      h1: 'De tegenstanders komen één voor één, steeds sterker. Om de {b} golven een wachter.', h2: 'Je LP en de herlaadtijd van je talent lopen door van golf naar golf. Om de {c} golven kies je herstel of een schild.', h3: 'Energie betaal je maar één keer, bij de start. Sluit wanneer je wilt: de proef wacht op dezelfde beurt.', h4: 'Aan het einde, verloren of gestopt, wordt elke bereikte mijlpaal één keer per dag betaald. Je verliest nooit een {DIGLING}.', h5: 'De proef stopt bij golf {m}.',
      won: 'Golf {n} gewonnen!', coming: 'Hierna: golf {n}', guard: 'Wachter', d1: 'Makkelijk', d2: 'In evenwicht', d3: 'Moeilijk', d4: 'Geducht', diff: 'Moeilijkheid: {t}', foe: '{h} LP · klap van {a}', go: 'Volgende golf', pick: 'Kies een hulpje', heal: 'Uitblazen', heal_t: '+{n} LP', shield: 'Dekking zoeken', shield_t: 'schild van {n}, volgende golf', hp: '{a} / {b} LP',
      stop: 'Proef beëindigen', stop_q: 'Nu stoppen?', stop_t: 'Gewonnen golven: {n}. Je houdt je beloningen.', stop_t0: 'Geen golf gewonnen: niets te ontvangen. Je krijgt de energie niet terug.', stop_try: 'De gratis test stopt hier.', yes: 'Stoppen', no: 'Doorgaan',
      over_lost: 'Je {DIGLING} is uitgeput', over_left: 'Proef afgelopen', over_capped: 'Je hebt de bodem van de diepte bereikt!', waves: 'Gewonnen golven: {n}', new_rec: 'Nieuw record!', best: 'Record: {n}', xp: '+{n} XP', xp_up: '+{n} XP · niveau {l}!', gains: 'Toegevoegd aan je inventaris', sim: 'Gesimuleerde beloning', seal: 'Zegel gewonnen', nogain: 'Mijlpalen van vandaag al ontvangen.', nogain0: 'Eerste mijlpaal: golf {n}.', again: 'Opnieuw', back: 'Terug', real: 'Echt spelen',
      e_tired: 'Je {DIGLING} moet rusten.', e_already_away: 'Je {DIGLING} is op expeditie.', e_in_training: 'Je {DIGLING} traint in het kamp.', e_in_cave: 'Je {DIGLING} is al in gevecht.', e_stale: 'Al gespeeld: scherm bijgewerkt.', e_cooldown: 'Talent laadt op.', e_preview_off: 'De proef is nu gesloten.', e_run_active: 'Er is al een proef bezig.' },
    es: { title: 'Prueba de las profundidades', tag: 'Supervivencia', line: '¿Cuántas oleadas aguantará tu {DIGLING}?', record: 'Récord: oleada {n}', record0: 'Aún sin récord', ongoing: 'Prueba en curso', need: 'Haz nacer un {DIGLING} para entrar.', by: '{d}, nivel {l}',
      today: 'Recompensas de hoy', firsts: 'Primera vez', wave: 'Oleada {n}', paid: 'recibido hoy', first_ok: 'recibido', start: 'Empezar', free: 'Probar gratis (1 min)', who: '¿Quién entra?', lvl: 'niv. {n}', loan: 'prestado para la prueba',
      tired: 'Descanso: {t}', away: 'De expedición: {t}', camp: 'En el campamento: {t}', fighting: 'Ya en combate', swap: 'Cambiar', help: 'Reglas', hist: 'Últimas pruebas', hist_l: 'oleada {n}',
      h1: 'Los rivales llegan de uno en uno, cada vez más fuertes. Un guardián cada {b} oleadas.', h2: 'Tus PV y la recarga de tu talento se mantienen entre oleadas. Cada {c} oleadas, elige una cura o un escudo.', h3: 'La energía se gasta una sola vez, al empezar. Cierra cuando quieras: la prueba te espera en el mismo turno.', h4: 'Al final, pierdas o pares, cada meta alcanzada se paga una vez al día. No se pierde ningún {DIGLING}.', h5: 'La prueba termina en la oleada {m}.',
      won: '¡Oleada {n} superada!', coming: 'Después: oleada {n}', guard: 'Guardián', d1: 'Fácil', d2: 'Equilibrado', d3: 'Difícil', d4: 'Temible', diff: 'Dificultad: {t}', foe: '{h} PV · golpe de {a}', go: 'Siguiente oleada', pick: 'Elige una ayuda', heal: 'Tomar aire', heal_t: '+{n} PV', shield: 'Cubrirse', shield_t: 'escudo de {n}, próxima oleada', hp: '{a} / {b} PV',
      stop: 'Terminar la prueba', stop_q: '¿Terminar ahora?', stop_t: 'Oleadas superadas: {n}. Conservas tus recompensas.', stop_t0: 'Ninguna oleada superada: nada que recibir. La energía no se devuelve.', stop_try: 'La prueba gratuita termina aquí.', yes: 'Terminar', no: 'Seguir',
      over_lost: 'Tu {DIGLING} está agotado', over_left: 'Prueba terminada', over_capped: '¡Has llegado al fondo de las profundidades!', waves: 'Oleadas superadas: {n}', new_rec: '¡Nuevo récord!', best: 'Récord: {n}', xp: '+{n} XP', xp_up: '+{n} XP · ¡nivel {l}!', gains: 'Añadido a tu inventario', sim: 'Recompensa simulada', seal: 'Sello ganado', nogain: 'Metas de hoy ya recibidas.', nogain0: 'Primera meta: oleada {n}.', again: 'Repetir', back: 'Volver', real: 'Jugar de verdad',
      e_tired: 'Tu {DIGLING} necesita descansar.', e_already_away: 'Tu {DIGLING} está de expedición.', e_in_training: 'Tu {DIGLING} entrena en el campamento.', e_in_cave: 'Tu {DIGLING} ya está en combate.', e_stale: 'Ya jugado: pantalla actualizada.', e_cooldown: 'Talento en recarga.', e_preview_off: 'La prueba está cerrada por ahora.', e_run_active: 'Ya hay una prueba en curso.' },
    it: { title: 'Prova delle profondità', tag: 'Sopravvivenza', line: 'Quante ondate reggerà il tuo {DIGLING}?', record: 'Record: ondata {n}', record0: 'Ancora nessun record', ongoing: 'Prova in corso', need: 'Fai schiudere un {DIGLING} per entrare.', by: '{d}, livello {l}',
      today: 'Ricompense di oggi', firsts: 'Prima volta', wave: 'Ondata {n}', paid: 'ricevuto oggi', first_ok: 'ricevuto', start: 'Inizia', free: 'Prova gratis (1 min)', who: 'Chi entra?', lvl: 'liv. {n}', loan: 'in prestito per la prova',
      tired: 'Riposo: {t}', away: 'In spedizione: {t}', camp: 'Al campo: {t}', fighting: 'Già in combattimento', swap: 'Cambia', help: 'Regole', hist: 'Ultime prove', hist_l: 'ondata {n}',
      h1: 'Gli avversari arrivano uno alla volta, sempre più forti. Un guardiano ogni {b} ondate.', h2: 'I PV e la ricarica del talento restano tra un\'ondata e l\'altra. Ogni {c} ondate scegli una cura o uno scudo.', h3: 'L\'energia si spende una sola volta, all\'inizio. Chiudi quando vuoi: la prova ti aspetta allo stesso turno.', h4: 'Alla fine, sconfitta o arresto, ogni traguardo raggiunto è pagato una volta al giorno. Nessun {DIGLING} va perso.', h5: 'La prova finisce all\'ondata {m}.',
      won: 'Ondata {n} vinta!', coming: 'Poi: ondata {n}', guard: 'Guardiano', d1: 'Facile', d2: 'Equilibrato', d3: 'Difficile', d4: 'Temibile', diff: 'Difficoltà: {t}', foe: '{h} PV · colpo da {a}', go: 'Ondata successiva', pick: 'Scegli un aiuto', heal: 'Riprendere fiato', heal_t: '+{n} PV', shield: 'Coprirsi', shield_t: 'scudo di {n}, prossima ondata', hp: '{a} / {b} PV',
      stop: 'Termina la prova', stop_q: 'Terminare ora?', stop_t: 'Ondate vinte: {n}. Tieni le ricompense.', stop_t0: 'Nessuna ondata vinta: niente da ricevere. L\'energia non viene restituita.', stop_try: 'La prova gratuita finisce qui.', yes: 'Termina', no: 'Continua',
      over_lost: 'Il tuo {DIGLING} è esausto', over_left: 'Prova terminata', over_capped: 'Hai raggiunto il fondo delle profondità!', waves: 'Ondate vinte: {n}', new_rec: 'Nuovo record!', best: 'Record: {n}', xp: '+{n} XP', xp_up: '+{n} XP · livello {l}!', gains: 'Aggiunto al tuo inventario', sim: 'Ricompensa simulata', seal: 'Sigillo ottenuto', nogain: 'Traguardi di oggi già ricevuti.', nogain0: 'Primo traguardo: ondata {n}.', again: 'Rigioca', back: 'Indietro', real: 'Gioca davvero',
      e_tired: 'Il tuo {DIGLING} deve riposare.', e_already_away: 'Il tuo {DIGLING} è in spedizione.', e_in_training: 'Il tuo {DIGLING} si allena al campo.', e_in_cave: 'Il tuo {DIGLING} sta già combattendo.', e_stale: 'Già giocato: schermo aggiornato.', e_cooldown: 'Talento in ricarica.', e_preview_off: 'La prova è chiusa per ora.', e_run_active: 'C\'è già una prova in corso.' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const raw = Q.translator(TXT), named = s => { try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling'); } };
  const tr = (k, v) => named(raw(k, { DIGLING: '{DIGLING}', ...v })), loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pic = (x, cls) => { const s = el('span', cls); if (x && x.image) { const i = el('img'); i.alt = ''; i.src = x.image; s.appendChild(i); } else s.textContent = (x && x.icon) || ''; s.setAttribute('aria-hidden', 'true'); return s; };

  /** Une fenêtre par source ; `st` : choix du Digling, épreuve suivie à l'écran, confirmation d'arrêt. */
  function make(id, api, over) {
    const st = { pick: null, live: null, seen: null, ask: false, pay: null, changed: false, done: null };
    const win = Q.create({ id, api, title: () => tr('title'), replay, draw: ui => draw(ui, st, win),
      errorText: code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : P.errorText(code)), back: () => { if (!st.ask && !st.pay) return false; st.ask = false; st.pay = null; win.redraw(); return true; }, ...over });
    win.st = st;
    return win;
  }
  const real = make('survival-modal', API, { read: d => d.view, send: (kind, body) => (kind === 'start' ? P.send(API, body) : _apiFetch('POST', `${API}/${kind}`, body)) }), trial = make('survival-trial-modal', TRY, { read: d => (d.trial === true ? d : d.trial) });   // la lecture rend la vue elle-même, une action la range dans `trial`
  function open(done) {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('cre:survival');   // #164
    Object.assign(real.st, { live: null, seen: null, ask: false, pay: null, changed: false }); real.open(() => { if (done && real.st.changed) done(); });
  }
  function openTrial(done) { Object.assign(trial.st, { live: null, seen: null, ask: false }); trial.open(done); }

  async function act(ui, st, kind, body) { st.changed = true; st.ask = false; await ui.act(kind, body); }
  /** Départ : gratuit, il part aussitôt ; en gemmes, la confirmation d'abord (#260). */
  function launch(ui, st, creatureUuid) {
    const p = ui.data.plays;
    if (P.paying(p)) { st.pay = creatureUuid; ui.redraw(); } else act(ui, st, 'start', { creatureUuid, ...(p ? { quote: p.quote } : {}) });
  }
  function drawPay(ui, st, f) {
    const head = el('div', 'sv-foe'), t = el('div'); t.append(el('b', null, loc(f.names)), el('small', null, `${tr('lvl', { n: f.level })} · ⚡ ${ui.data.staminaCost}`)); head.append(pic(f, 'wc-pick-pic'), t);
    P.ask(ui, ui.data.plays, { head, got: ui.data.tiers.every(x => x.done) && ui.data.firsts.every(x => x.done), yes: p => { st.pay = null; act(ui, st, 'start', { creatureUuid: f.uuid, quote: p.quote }); }, no: () => { st.pay = null; ui.redraw(); } });
  }
  function draw(ui, st, win) {
    const v = ui.data, r = v.run;
    ui.body.classList.toggle('is-battle', !!(r && r.battle)); ui.body.classList.add('sv-box');
    if (r) { st.live = r.uuid; st.seen = null; }
    else if (st.live && v.last && v.last.uuid === st.live) { st.seen = v.last; st.live = null; }   // fin vue par CET écran, même si la réponse s'était perdue
    if (r && st.ask) return drawAsk(ui, st, r);
    const f = !r && st.pay && P.paying(v.plays) && v.fighters.find(x => x.uuid === st.pay && x.state === 'ready');
    if (f) return drawPay(ui, st, f);
    st.pay = null;
    if (r && r.battle) drawFight(ui, st, r); else if (r) drawBetween(ui, st, r); else if (st.seen) drawEnd(ui, st, win); else drawHome(ui, st);
  }

  // ── Accueil ──
  function drawHome(ui, st) {
    const v = ui.data, hero = el('div', 'sv-hero'); hero.style.backgroundImage = `linear-gradient(180deg, rgba(18, 16, 34, 0) 40%, rgba(18, 16, 34, 0.86)), url("${v.arena}")`;
    hero.appendChild(el('b', null, v.best ? tr('record', { n: v.best.waves }) : tr('record0'))); if (v.best && !v.trial) hero.appendChild(el('small', null, tr('by', { d: loc(v.best.names), l: v.best.level }))); ui.body.appendChild(hero);
    ui.body.appendChild(tiers(ui, v));
    if (!v.fighters.length) ui.body.appendChild(el('p', 'wc-note', tr('need')));
    else {
      const sel = v.fighters.find(f => f.uuid === st.pick) || v.fighters.find(f => f.state === 'ready') || v.fighters[0], card = el('section', 'wc-card'), row = el('div', 'wc-team'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('who'));
      for (const f of v.fighters) {
        const b = ui.btn(`wc-pick${f === sel ? ' is-on' : ''}`, null, () => { st.pick = f.uuid; ui.redraw(); }, `pick:${f.uuid}`), t = el('span', 'wc-pick-txt'); b.setAttribute('aria-pressed', String(f === sel));
        t.append(el('b', null, loc(f.names)), el('small', null, f.loan ? tr('loan') : `${tr('lvl', { n: f.level })} · ${f.state === 'ready' ? `⚡ ${f.stamina}` : tr(f.camp ? 'camp' : f.state, { t: ui.dur(f.readyInMs) })}`)); b.append(pic(f, 'wc-pick-pic'), t); row.appendChild(b);
      }
      card.appendChild(row); const sk = skill(ui, st, v, sel); if (sk) card.appendChild(sk);
      const go = ui.btn('btn btn-primary wc-go', v.trial ? tr('start') : `${tr('start')} · ⚡ ${v.staminaCost}${P.tag(v.plays)}`, () => launch(ui, st, sel.uuid), 'main'), day = P.line(ui, v.plays); go.disabled = sel.state !== 'ready' || P.blocked(v.plays); card.appendChild(go); if (day) card.appendChild(day); ui.body.appendChild(card);
    }
    if (v.canTry) ui.body.appendChild(ui.btn('btn btn-secondary fyd-wide', tr('free'), () => { const d = st.done; real.close(); openTrial(d); }, 'try'));
    if (v.firsts.length) {
      const c = el('section', 'wc-card sv-firsts'); c.appendChild(el('h3', 'sl-h', tr('firsts'))); const ul = el('ul');
      for (const f of v.firsts) { const li = el('li', f.done ? 'is-done' : null); li.append(pic(f, 'sv-seal'), el('b', null, tr('wave', { n: f.wave })), el('small', null, f.done ? `✓ ${tr('first_ok')}` : loc(f.names))); ul.appendChild(li); } c.appendChild(ul); ui.body.appendChild(c);
    }
    const d = el('details', 'wc-help'); d.appendChild(el('summary', null, `ⓘ ${tr('help')}`)); for (const k of ['h1', 'h2', ...(v.trial ? [] : ['h3', 'h4', 'h5'])]) d.appendChild(el('p', null, tr(k, { b: v.bossEvery, c: v.choiceEvery, m: v.maxWaves }))); for (const x of P.rules(v.plays)) d.appendChild(el('p', null, x)); ui.body.appendChild(d);
    if (v.history.length) {
      const h = el('details', 'wc-help'); h.appendChild(el('summary', null, tr('hist')));
      for (const x of v.history) h.appendChild(el('p', null, `${new Date(x.at).toLocaleDateString(lang())} · ${loc(x.names)} (${tr('lvl', { n: x.level })}) · ${tr('hist_l', { n: x.waves })}`)); ui.body.appendChild(h);
    }
  }
  /** Seuils du jour : une colonne par palier, coché une fois reçu. */
  function tiers(ui, v) {
    const c = el('section', 'sv-tiers'), ul = el('ul'); c.appendChild(el('h3', 'sl-h', v.trial ? tr('sim') : tr('today')));
    for (const t of v.tiers) {
      const li = el('li', t.done ? 'is-done' : null), gifts = Object.entries(t.items).map(([k, q]) => `${q} ${ui.name(k)}`); li.setAttribute('aria-label', [tr('wave', { n: t.wave }), t.xp ? tr('xp', { n: t.xp }) : '', ...gifts, t.done ? tr('paid') : ''].filter(Boolean).join(', '));
      const box = el('span', 'sv-gifts'); for (const [k, q] of Object.entries(t.items)) { const g = el('span'); g.append(ui.icon(k), el('i', null, String(q))); box.appendChild(g); }
      li.append(el('b', null, t.done ? '✓' : String(t.wave)), el('small', null, t.xp ? tr('xp', { n: t.xp }) : ''), box); ul.appendChild(li);
    }
    c.appendChild(ul); return c;
  }
  /** Talent joué, avec l'accès au choix d'une compétence apprise (#232). */
  function skill(ui, st, v, f) {
    const name = f.ability ? f.ability.names : f.skill, mine = v.seals && v.seals.creatures[f.uuid]; if (!name) return null;
    const p = el('div', 'wc-skill'); if (typeof DigSeals !== 'undefined') p.append(DigSeals.trio(f, f.skill)); else p.append(el('b', null, loc(name)));
    if (mine && typeof DigSeals !== 'undefined' && (mine.learned.length || v.seals.list.some(x => x.qty > 0))) { const b = ui.btn('btn btn-secondary', tr('swap'), () => DigSeals.open({ uuid: f.uuid, done: () => { st.changed = true; real.reload(); } }), 'swap'); b.setAttribute('aria-label', `${tr('swap')} — ${loc(name)}`); p.appendChild(b); }
    return p;
  }

  // ── Combat et entre-vagues ──
  function drawFight(ui, st, r) {
    const c = { ...r.cave, stages: r.cave.stages.map(s => ({ ...s, label: tr('wave', { n: r.wave }) })) };
    const n = DigWildCave.fight.nodes(r.battle, c, action => act(ui, st, 'turn', { runUuid: r.uuid, wave: r.wave, turn: r.battle.turn, action }));
    ui.body.append(n.arena, n.acts, stopper(ui, st));
  }
  const stopper = (ui, st) => ui.btn('sv-stop', tr('stop'), () => { st.ask = true; ui.redraw(); }, 'stop');
  function hpBar(r) { const w = el('div', 'sv-hp'), g = el('div', 'wc-bar is-hp'), f = el('span'); f.style.width = `${100 * r.me.left / r.me.hp}%`; g.appendChild(f); w.append(pic(r.me, 'sv-me'), g, el('small', null, `${tr('hp', { a: r.me.left, b: r.me.hp })}${r.me.shieldLeft ? ` · 🛡 ${r.me.shieldLeft}` : ''}`)); return w; }
  function drawBetween(ui, st, r) {
    const foe = r.foe, h = el('h3', 'sv-won', tr('won', { n: r.cleared })), card = el('section', `wc-card sv-next is-d${r.danger}`), top = el('div', 'sv-foe'), t = el('div'); h.setAttribute('role', 'status');
    t.append(el('small', null, tr('coming', { n: foe.wave })), el('b', null, foe.boss ? `${tr('guard')} · ${loc(foe.names)}` : loc(foe.names)), el('small', null, tr('foe', { h: foe.hp, a: foe.atk })));
    const d = el('span', 'sv-danger'), dots = el('i', null, '◆'.repeat(r.danger) + '◇'.repeat(4 - r.danger)); dots.setAttribute('aria-hidden', 'true'); d.append(dots, el('span', null, tr(`d${r.danger}`))); d.setAttribute('role', 'img'); d.setAttribute('aria-label', tr('diff', { t: tr(`d${r.danger}`) })); t.appendChild(d);
    top.append(pic(foe, `sv-foe-pic${foe.boss ? ' is-boss' : ''}`), t); card.appendChild(top);
    ui.body.append(h, hpBar(r), card); const go = choice => act(ui, st, 'next', { runUuid: r.uuid, wave: r.wave, ...(choice ? { choice } : {}) });
    if (r.phase === 'choice') {
      ui.body.appendChild(el('p', 'sv-pick', tr('pick'))); const row = el('div', 'fyd-row');
      for (const [k, img] of [['heal', '/assets/creatures/seals/v1/second_souffle.webp'], ['shield', `${CSS}guard.webp`]]) { const n = k === 'heal' ? Math.min(r.boons.heal, r.me.hp - r.me.left) : r.boons[k], b = ui.btn('sv-boon', null, () => go(k), k === 'heal' ? 'main' : k); b.append(pic({ image: img }, 'sv-boon-pic'), el('b', null, tr(k)), el('small', null, tr(`${k}_t`, { n }))); row.appendChild(b); }
      ui.body.appendChild(row);
    } else ui.body.appendChild(ui.btn('btn btn-primary wc-go', tr('go'), () => go(null), 'main'));
    ui.body.appendChild(stopper(ui, st));
  }
  function drawAsk(ui, st, r) {
    const c = el('section', 'wc-card sl-ask'), row = el('div', 'fyd-row'); c.append(el('h3', 'sl-h', tr('stop_q')), el('p', null, ui.data.trial ? tr('stop_try') : r.cleared ? tr('stop_t', { n: r.cleared }) : tr('stop_t0')));
    row.append(ui.btn('btn btn-secondary', tr('yes'), () => act(ui, st, 'end', { runUuid: r.uuid, wave: r.wave }), 'yes'), ui.btn('btn btn-primary', tr('no'), () => { st.ask = false; ui.redraw(); }, 'main')); c.appendChild(row); ui.body.classList.remove('is-battle'); ui.body.appendChild(c);
  }

  // ── Bilan ──
  function drawEnd(ui, st, win) {
    const v = ui.data, e = st.seen, c = el('section', `wc-card wc-result ${e.end === 'lost' ? 'is-lost' : 'is-won'} sv-end`), f = v.fighters.find(x => x.uuid === e.creatureUuid) || (v.trial ? v.fighters[0] : null); c.setAttribute('role', 'status');
    if (f) c.appendChild(pic(f, 'wc-result-pic')); c.append(el('strong', null, tr('waves', { n: e.waves })), el('p', null, tr(`over_${e.end}`)), el('span', `sv-rec${e.isRecord ? ' is-new' : ''}`, e.isRecord ? `★ ${tr('new_rec')}` : tr('best', { n: e.record })));
    if (e.gain) c.appendChild(el('span', 'wc-xp', e.gain.level > e.gain.from ? tr('xp_up', { n: e.gain.xp, l: e.gain.level }) : tr('xp', { n: e.gain.xp })));
    if (e.items.length || e.seals.length) {
      const ul = el('ul', 'fil-gains'); for (const x of e.items) { const li = el('li'); li.append(ui.icon(x.item), el('b', null, `+${ui.num(x.qty)}`), el('span', null, ui.name(x.item))); ul.appendChild(li); }
      for (const s of e.seals) { const li = el('li'); li.append(pic(s, 'sv-seal'), el('b', null, loc(s.names))); li.setAttribute('aria-label', `${tr('seal')} — ${loc(s.names)}`); ul.appendChild(li); } c.append(ul, el('p', 'fyd-note', tr(v.trial ? 'sim' : 'gains')));
    } else if (!e.gain) c.appendChild(el('p', 'fyd-note', v.tiers.length && e.waves < v.tiers[0].wave ? tr('nogain0', { n: v.tiers[0].wave }) : tr('nogain')));
    const row = el('div', 'fyd-row'), can = f && f.state === 'ready' && !P.blocked(v.plays);
    row.append(ui.btn(`btn ${can ? 'btn-secondary' : 'btn-primary'}`, tr('back'), () => { st.seen = null; ui.redraw(); }, can ? 'home' : 'main'));
    if (can) row.append(ui.btn('btn btn-primary', v.trial ? tr('again') : `${tr('again')} · ⚡ ${v.staminaCost}${P.tag(v.plays)}`, () => launch(ui, st, f.uuid), 'main')); else row.classList.add('is-one'); c.appendChild(row);
    if (v.trial && real.playable) c.appendChild(ui.btn('btn btn-secondary fyd-wide', tr('real'), () => { win.close(); open(); }, 'real'));
    ui.body.appendChild(c);
  }

  /** Le tour est rejoué dans la scène affichée avant le nouvel état ; les commandes restent inertes pendant ce temps. */
  async function replay(result, ui, alive) {
    const r = ui.data.run; if (!result.events || !r || !r.battle) return;
    const mine = result.events.find(e => e.who === 'me' && e.act !== 'thorns'), did = mine ? mine.act : 'attack';
    for (const x of ui.body.querySelectorAll('.wc-act, .sv-stop')) { x.disabled = true; x.classList.toggle('is-played', x.classList.contains(`is-${did}`)); }
    await DigWildCave.fight.replay(ui.body, r.battle, result.events, did, alive);
  }

  /** Entrée de la page des Diglings ; `s` = résumé du serveur, null si le mode est fermé pour ce compte. */
  function tile(s, done) {
    if (!s) return null;
    real.playable = true; real.st.done = done;
    const b = el('button', `wc-tile sv-tile${s.active ? ' has-news' : ''}`), t = el('span', 'wc-tile-txt'); b.type = 'button'; b.dataset.discNode = 'cre:survival'; b.addEventListener('click', () => open(done));
    b.style.backgroundImage = `linear-gradient(90deg, rgba(20, 17, 38, 0.92) 30%, rgba(20, 17, 38, 0.2)), url("${s.image}")`;
    t.append(el('b', null, tr('tag')), el('small', null, tr('title')), el('small', 'wc-tile-state', status(s))); b.append(t, el('span', 'wc-tile-chev', '›'));
    if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
    return b;
  }
  const status = s => (s.active ? tr('ongoing') : !s.eligible ? tr('need') : s.best ? tr('record', { n: s.best }) : tr('record0'));
  if (typeof DigChallenges !== 'undefined') DigChallenges.add('survival', { title: () => tr('title'), line: () => tr('line'), image: IMG, open, close: () => { real.close(); trial.close(); }, status: s => { real.playable = true; return status(s); } });
  return { open, openTrial, close: real.close, tile, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigSurvival;
