/**
 * plays.js — droit d'entrée des Épreuves (#260) : une partie gratuite par jour et par épreuve, puis 1, 2, 4, 8… gemmes. Prix, compteur et débit viennent du serveur
 * (`plays` dans la vue d'une épreuve) ; ici, l'affichage, la confirmation avant toute dépense et l'envoi. Ouvre aussi l'essai isolé (Paramètres → Bêta).
 */
const DigPlays = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { free: 'Gratuit', free1: '1 partie gratuite aujourd\'hui', freen: '{n} parties gratuites aujourd\'hui', next: 'Prochaine partie gratuite dans {t}', full: 'Limite du jour atteinte · retour dans {t}', full_s: 'Demain', have: 'Tu as {n} 💎',
      ask: 'Jouer pour {n} 💎 ?', ask_free: 'Utiliser ta partie gratuite ?', after: 'Il te restera {n} 💎.', lack: 'Il te manque {n} 💎.', midnight: 'Gratuit à nouveau dans {t}.', quit: 'Dès le départ, la partie est comptée, même si tu abandonnes.', keep: 'Tu pourras quitter et reprendre cette grille sans repayer.', got: 'Récompense déjà reçue : rejouer n\'en donne pas d\'autre.', yes: 'Jouer · {p}', no: 'Retour',
      r1: '1 partie gratuite par jour dans cette épreuve, tous niveaux et défi du jour compris. Reprendre une partie commencée est gratuit.', rn: '{n} parties gratuites par jour dans cette épreuve, tous niveaux et défi du jour compris. Reprendre une partie commencée est gratuit.', r_paid: 'Ensuite : {l} 💎. Tout repart à zéro à minuit, heure de Bruxelles.',
      e_no_gems: 'Tu n\'as pas assez de gemmes.', e_price_changed: 'Le prix a changé : vérifie avant de lancer.', e_day_full: 'Limite du jour atteinte : reviens après minuit.', e_no_play: 'Cette partie est terminée.', e_busy: 'Une partie est déjà en cours.', e_stale: 'Déjà fait : écran mis à jour.',
      t_open: 'Essayer les parties gratuites et payantes', t_title: 'Parties du jour : essai', t_day: 'Jour {n}', t_play: 'Une épreuve', t_run: 'Partie {n} en cours', t_run_h: 'Ferme et rouvre cet essai : la partie t\'attend, sans repayer.', t_win: 'Réussir la partie', t_quit: 'Abandonner', t_won: 'Partie réussie !', t_lost: 'Partie abandonnée. Elle reste comptée.', t_first: 'Récompense d\'essai, non versée', t_mid: 'Passer minuit', t_gems: 'Gemmes d\'essai : {n} 💎' },
    en: { free: 'Free', free1: '1 free game today', freen: '{n} free games today', next: 'Next free game in {t}', full: 'Daily limit reached · back in {t}', full_s: 'Tomorrow', have: 'You have {n} 💎',
      ask: 'Play for {n} 💎?', ask_free: 'Use your free game?', after: 'You will have {n} 💎 left.', lack: 'You need {n} more 💎.', midnight: 'Free again in {t}.', quit: 'Once started, the game counts, even if you give up.', keep: 'You can leave this grid and resume it without paying again.', got: 'Reward already received: playing again gives no other.', yes: 'Play · {p}', no: 'Back',
      r1: '1 free game a day in this challenge, all levels and the daily challenge included. Resuming a game is free.', rn: '{n} free games a day in this challenge, all levels and the daily challenge included. Resuming a game is free.', r_paid: 'After that: {l} 💎. Everything resets at midnight, Brussels time.',
      e_no_gems: 'You do not have enough gems.', e_price_changed: 'The price has changed: check before you start.', e_day_full: 'Daily limit reached: come back after midnight.', e_no_play: 'This game is over.', e_busy: 'A game is already in progress.', e_stale: 'Already done: screen updated.',
      t_open: 'Try free and paid games', t_title: 'Daily games: trial', t_day: 'Day {n}', t_play: 'A challenge', t_run: 'Game {n} in progress', t_run_h: 'Close and reopen this trial: the game waits for you, at no extra cost.', t_win: 'Win the game', t_quit: 'Give up', t_won: 'Game won!', t_lost: 'Game given up. It still counts.', t_first: 'Trial reward, not paid', t_mid: 'Skip to midnight', t_gems: 'Trial gems: {n} 💎' },
    nl: { free: 'Gratis', free1: 'Vandaag 1 gratis spel', freen: 'Vandaag {n} gratis spellen', next: 'Volgende gratis spel over {t}', full: 'Daglimiet bereikt · weer over {t}', full_s: 'Morgen', have: 'Je hebt {n} 💎',
      ask: 'Spelen voor {n} 💎?', ask_free: 'Je gratis spel gebruiken?', after: 'Je houdt {n} 💎 over.', lack: 'Je komt {n} 💎 tekort.', midnight: 'Weer gratis over {t}.', quit: 'Eenmaal gestart telt het spel mee, ook als je opgeeft.', keep: 'Je kunt dit rooster verlaten en hervatten zonder opnieuw te betalen.', got: 'Beloning al ontvangen: opnieuw spelen geeft geen andere.', yes: 'Spelen · {p}', no: 'Terug',
      r1: '1 gratis spel per dag in deze proef, alle niveaus en de daguitdaging samen. Een begonnen spel hervatten is gratis.', rn: '{n} gratis spellen per dag in deze proef, alle niveaus en de daguitdaging samen. Een begonnen spel hervatten is gratis.', r_paid: 'Daarna: {l} 💎. Alles begint opnieuw om middernacht, Brusselse tijd.',
      e_no_gems: 'Je hebt niet genoeg edelstenen.', e_price_changed: 'De prijs is veranderd: kijk even na voor je start.', e_day_full: 'Daglimiet bereikt: kom terug na middernacht.', e_no_play: 'Dit spel is afgelopen.', e_busy: 'Er is al een spel bezig.', e_stale: 'Al gedaan: scherm bijgewerkt.',
      t_open: 'Gratis en betaalde spellen proberen', t_title: 'Spellen van de dag: test', t_day: 'Dag {n}', t_play: 'Een proef', t_run: 'Spel {n} bezig', t_run_h: 'Sluit en heropen deze test: het spel wacht op je, zonder opnieuw te betalen.', t_win: 'Het spel winnen', t_quit: 'Opgeven', t_won: 'Spel gewonnen!', t_lost: 'Spel opgegeven. Het blijft meetellen.', t_first: 'Testbeloning, niet uitbetaald', t_mid: 'Naar middernacht', t_gems: 'Testedelstenen: {n} 💎' },
    es: { free: 'Gratis', free1: '1 partida gratis hoy', freen: '{n} partidas gratis hoy', next: 'Próxima partida gratis en {t}', full: 'Límite del día alcanzado · vuelve en {t}', full_s: 'Mañana', have: 'Tienes {n} 💎',
      ask: '¿Jugar por {n} 💎?', ask_free: '¿Usar tu partida gratis?', after: 'Te quedarán {n} 💎.', lack: 'Te faltan {n} 💎.', midnight: 'Gratis de nuevo en {t}.', quit: 'Al empezar, la partida cuenta, aunque abandones.', keep: 'Podrás salir de esta cuadrícula y retomarla sin volver a pagar.', got: 'Recompensa ya recibida: repetir no da otra.', yes: 'Jugar · {p}', no: 'Volver',
      r1: '1 partida gratis al día en esta prueba, con todos los niveles y el reto del día. Retomar una partida empezada es gratis.', rn: '{n} partidas gratis al día en esta prueba, con todos los niveles y el reto del día. Retomar una partida empezada es gratis.', r_paid: 'Después: {l} 💎. Todo vuelve a cero a medianoche, hora de Bruselas.',
      e_no_gems: 'No tienes suficientes gemas.', e_price_changed: 'El precio ha cambiado: revísalo antes de empezar.', e_day_full: 'Límite del día alcanzado: vuelve después de medianoche.', e_no_play: 'Esta partida ha terminado.', e_busy: 'Ya hay una partida en curso.', e_stale: 'Ya hecho: pantalla actualizada.',
      t_open: 'Probar las partidas gratis y de pago', t_title: 'Partidas del día: prueba', t_day: 'Día {n}', t_play: 'Una prueba', t_run: 'Partida {n} en curso', t_run_h: 'Cierra y vuelve a abrir: la partida te espera, sin pagar otra vez.', t_win: 'Ganar la partida', t_quit: 'Abandonar', t_won: '¡Partida ganada!', t_lost: 'Partida abandonada. Sigue contando.', t_first: 'Recompensa de prueba, no se entrega', t_mid: 'Pasar la medianoche', t_gems: 'Gemas de prueba: {n} 💎' },
    it: { free: 'Gratis', free1: '1 partita gratis oggi', freen: '{n} partite gratis oggi', next: 'Prossima partita gratis tra {t}', full: 'Limite del giorno raggiunto · torna tra {t}', full_s: 'Domani', have: 'Hai {n} 💎',
      ask: 'Giocare per {n} 💎?', ask_free: 'Usare la tua partita gratis?', after: 'Ti resteranno {n} 💎.', lack: 'Ti mancano {n} 💎.', midnight: 'Di nuovo gratis tra {t}.', quit: 'Una volta iniziata, la partita conta, anche se abbandoni.', keep: 'Potrai lasciare questa griglia e riprenderla senza pagare di nuovo.', got: 'Ricompensa già ricevuta: rigiocare non ne dà un\'altra.', yes: 'Gioca · {p}', no: 'Indietro',
      r1: '1 partita gratis al giorno in questa prova, con tutti i livelli e la sfida del giorno. Riprendere una partita iniziata è gratis.', rn: '{n} partite gratis al giorno in questa prova, con tutti i livelli e la sfida del giorno. Riprendere una partita iniziata è gratis.', r_paid: 'Poi: {l} 💎. Tutto riparte da zero a mezzanotte, ora di Bruxelles.',
      e_no_gems: 'Non hai abbastanza gemme.', e_price_changed: 'Il prezzo è cambiato: controlla prima di iniziare.', e_day_full: 'Limite del giorno raggiunto: torna dopo mezzanotte.', e_no_play: 'Questa partita è finita.', e_busy: 'C\'è già una partita in corso.', e_stale: 'Già fatto: schermo aggiornato.',
      t_open: 'Prova le partite gratis e a pagamento', t_title: 'Partite del giorno: prova', t_day: 'Giorno {n}', t_play: 'Una prova', t_run: 'Partita {n} in corso', t_run_h: 'Chiudi e riapri: la partita ti aspetta, senza pagare di nuovo.', t_win: 'Vinci la partita', t_quit: 'Abbandona', t_won: 'Partita vinta!', t_lost: 'Partita abbandonata. Resta contata.', t_first: 'Ricompensa di prova, non versata', t_mid: 'Passa la mezzanotte', t_gems: 'Gemme di prova: {n} 💎' },
  };
  const say = Q.translator(TXT), REST_MS = 500, NB = '\u00a0';
  const tr = (k, v) => say(k, v).replace(/ (?=💎)/g, NB), span = (ui, ms) => ui.dur(ms).replace(/ /g, NB);   // un prix ou une durée ne se coupe pas en fin de ligne
  let hooks = { pay: null, gems: () => 0 };
  const init = h => { hooks = { ...hooks, ...h }; };
  const errorText = code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : null);

  /** Prix court : « Gratuit », « 2 💎 », « Demain ». Sans règle d'entrée (essai, règle coupée) : rien. */
  const price = p => (!p ? '' : p.price === null ? tr('full_s') : p.price ? `${p.price}${NB}💎` : tr('free'));
  const tag = p => (p ? ` · ${price(p)}` : '');
  const blocked = p => !!p && p.price === null;
  const paying = p => !!p && p.price > 0;
  const have = ui => (ui.data.trial ? ui.data.stock.gems : hooks.gems());

  /** État du jour : partie gratuite à prendre, sinon le retour de la gratuité et le solde. */
  function line(ui, p) {
    if (!p) return null;
    const d = ui.el('p', `pl-line${p.freeLeft ? ' is-free' : ''}`), t = span(ui, p.leftMs);
    d.appendChild(ui.el('b', null, p.freeLeft ? tr(p.freeLeft > 1 ? 'freen' : 'free1', { n: p.freeLeft }) : tr(blocked(p) ? 'full' : 'next', { t })));
    if (!p.freeLeft && !blocked(p)) d.appendChild(ui.el('span', null, tr('have', { n: ui.num(have(ui)) })));
    return d;
  }
  /** Règle, pour l'aide d'une épreuve : gratuité puis premiers prix. */
  const rules = p => { if (!p) return []; const l = (p.ladder || []).slice(0, 4); return [tr(p.free > 1 ? 'rn' : 'r1', { n: p.free }), ...(l.length ? [tr('r_paid', { l: `${l.join(', ')}${p.ladder.length > 4 ? '…' : ''}` })] : [])]; };

  /**
   * Confirmation avant un départ ; `head` : ce qui va être joué ; `got` : récompense déjà reçue ; `resumable` : partie que l'on peut quitter et reprendre.
   * « Retour » ne coûte rien.
   */
  function ask(ui, p, { head = null, got = false, resumable = false, yes, no }) {
    const c = ui.el('section', 'wc-card pl-ask'), row = ui.el('div', 'fyd-row'), mine = have(ui), short = paying(p) ? Math.max(0, p.price - mine) : 0; c.setAttribute('role', 'group');
    if (head) c.appendChild(head);
    c.appendChild(ui.el('h3', 'sl-h', blocked(p) ? tr('full', { t: span(ui, p.leftMs) }) : paying(p) ? tr('ask', { n: ui.num(p.price) }) : tr('ask_free')));
    if (paying(p)) { const b = ui.el('p', short ? 'pl-lack' : null); b.append(ui.el('b', null, short ? tr('lack', { n: ui.num(short) }) : tr('after', { n: ui.num(mine - p.price) })), ` ${tr('midnight', { t: span(ui, p.leftMs) })}`); c.appendChild(b); }
    if (got) c.appendChild(ui.el('p', 'pl-got', `✓ ${tr('got')}`));
    if (!blocked(p) && !short) c.appendChild(ui.el('p', 'fyd-note', tr(resumable ? 'keep' : 'quit')));
    const go = ui.btn('btn btn-primary', tr('yes', { p: price(p) }), () => yes(p), 'main'), back = ui.btn(`btn ${short || blocked(p) ? 'btn-primary' : 'btn-secondary'}`, tr('no'), no, short || blocked(p) ? 'main' : 'no'); back.dataset.navBack = '';
    if (short || blocked(p)) { row.classList.add('is-one'); row.appendChild(back); } else row.append(back, go);
    c.appendChild(row); ui.body.appendChild(c);
    if (paying(p) && !short) { go.disabled = true; setTimeout(() => { go.disabled = false; }, REST_MS); }   // un double appui n'achète rien
  }

  /** Départ : un devis payant passe par l'achat commun (sauvegarde à jour, main de jeu, solde affiché) ; gratuit, simple appel. */
  function send(api, body) {
    const cost = Number(String(body.quote || '').split(':')[2]);
    return cost > 0 && hooks.pay ? hooks.pay(`${api}/start`, body) : _apiFetch('POST', `${api}/start`, body);
  }

  // ── Essai isolé ──
  let asking = false;
  const trial = Q.create({ id: 'plays-trial-modal', api: '/api/quick-trial/plays', read: d => (d.trial === true ? d : d.trial), title: () => tr('t_title'), errorText, draw, back: () => { if (!asking) return false; asking = false; trial.redraw(); return true; } });
  function draw(ui) {
    const v = ui.data, p = v.plays, el = ui.el, top = el('div', 'pl-top'); top.append(el('b', null, tr('t_day', { n: v.day })), el('span', null, tr('t_gems', { n: ui.num(v.stock.gems) }))); ui.body.appendChild(top);
    if (v.run) {
      asking = false; const c = el('section', 'wc-card pl-ask'), row = el('div', 'fyd-row'); c.append(el('h3', 'sl-h', tr('t_run', { n: v.run.n })), el('p', null, tr('t_run_h')));
      row.append(ui.btn('btn btn-secondary', tr('t_quit'), () => ui.act('finish', { won: false }), 'quit'), ui.btn('btn btn-primary', tr('t_win'), () => ui.act('finish', { won: true }), 'main')); c.appendChild(row); ui.body.appendChild(c); return;
    }
    if (asking && paying(p)) { ask(ui, p, { got: v.won, yes: () => { asking = false; ui.act('start', { quote: p.quote }); }, no: () => { asking = false; ui.redraw(); } }); return; }
    if (v.last) {
      const c = el('section', 'wc-card fil-win'); c.setAttribute('role', 'status'); c.appendChild(el('h3', null, tr(v.last.won ? 't_won' : 't_lost')));
      if (v.last.first) { const ul = el('ul', 'fil-gains'); for (const [k, q] of Object.entries(v.last.reward)) { const li = el('li'); li.append(ui.icon(k), el('b', null, `+${ui.num(q)}`), el('span', null, ui.name(k))); ul.appendChild(li); } c.append(ul, el('p', 'fyd-note', tr('t_first'))); } else if (v.last.won) c.appendChild(el('p', 'pl-got', `✓ ${tr('got')}`));
      ui.body.appendChild(c);
    }
    ui.body.appendChild(line(ui, p));
    const go = ui.btn('btn btn-primary wc-go', `${tr('t_play')}${tag(p)}`, () => { if (paying(p)) { asking = true; ui.redraw(); } else ui.act('start', { quote: p.quote }); }, 'main'); go.disabled = blocked(p); ui.body.appendChild(go);
    if (v.plays.count) ui.body.appendChild(ui.btn('btn btn-secondary fyd-wide', `🌙 ${tr('t_mid')}`, () => ui.act('midnight'), blocked(p) ? 'main' : 'mid'));
    if (v.plays.count || v.day > 1) ui.body.appendChild(ui.btn('sv-stop', ui.tr('reset'), () => ui.act('reset'), 'reset'));
  }
  return { init, price, tag, blocked, paying, line, rules, ask, send, errorText, openTrial: () => { asking = false; trial.open(); }, trialText: () => tr('t_open'), closeTrial: trial.close, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigPlays;
