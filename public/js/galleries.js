/**
 * galleries.js — « Les Galeries oubliées » (#251) : le plateau. Un chemin se trace case par case, de l'entrée à la sortie. Règles : galleryRules.js, les mêmes
 * que le serveur. Niveaux, galerie du jour, enregistrement et victoire : logicGame.js. Le navigateur ne reçoit jamais le chemin gagnant.
 */
const DigGalleries = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const L = typeof DigLogicGame !== 'undefined' ? DigLogicGame : require('./logicGame');
  const R = typeof DigGalleryRules !== 'undefined' ? DigGalleryRules : require('./galleryRules');
  const API = '/api/challenges/galleries', TRY = '/api/quick-trial/galleries', IMG = '/assets/challenges/v1/';
  const TXT = L.texts({
    fr: { title: 'Les Galeries oubliées', line: 'Trouve le seul bon chemin jusqu\'à la sortie. Sans chrono, à ton rythme.', day_open: 'galerie du jour à résoudre', day_done: 'galerie du jour résolue', daily: 'Galerie du jour', win: 'Sortie trouvée !',
      steps: 'Pas', beacons: 'Balises', steps_a: 'Pas : {a} sur {b}', beacons_a: 'Balises activées : {a} sur {b}',
      c1: 'Touche une case claire à côté du mineur pour avancer.', c2: 'Allume la balise 1, puis rejoins la sortie en {n} pas exactement.', c3: 'Balise allumée ! Finis sur la sortie, au {n}e pas.', goal: 'Balises dans l\'ordre, puis la sortie en {n} pas exactement.', goal_b: 'Balises dans l\'ordre, sortie en {n} pas exactement. Une passerelle se traverse tout droit.',
      r1: 'Touche une case voisine du mineur pour avancer, sans diagonale. Touche la case précédente, ou « Annuler », pour reculer.', r2: 'Une case ne se traverse qu\'une fois. Les rochers sont infranchissables.', r3: 'Allume les balises dans l\'ordre : 1, puis 2, puis 3.', r4: 'Arrive à la sortie avec exactement le nombre de pas demandé.', r5: 'Une passerelle se traverse tout droit.', r6: 'Chaque galerie n\'a qu\'un seul bon chemin.',
      no_seen: 'Case déjà traversée. « Annuler » recule d\'un pas.', no_rock: 'Un rocher bloque cette case.', no_ended: 'Tu es sur la sortie. « Annuler » recule d\'un pas.', no_far: 'Avance d\'une case à la fois, sans diagonale.', no_spent: 'Tes {n} pas sont utilisés. Recule pour chercher un autre chemin.', no_bridge: 'Sur une passerelle, continue tout droit.', no_order: 'Allume d\'abord la balise {n}.',
      end_b1: 'Il reste 1 balise à allumer.', end_bn: 'Il reste {n} balises à allumer.', end_s1: 'Il faut encore 1 pas avant la sortie.', end_sn: 'Il faut encore {n} pas avant la sortie.', fix: 'Recule et cherche un autre chemin.', stuck: 'Plus aucun passage ouvert. Recule d\'un pas.',
      h_back: 'Après la case entourée, ton chemin ne peut plus aboutir. Touche-la pour y revenir.', h_beacon: 'Évite la case barrée : une balise deviendrait inaccessible.', h_exit: 'Évite la case barrée : la sortie deviendrait inaccessible.', h_steps: 'Évite la case barrée : le nombre de pas ne tomberait plus juste.', h_dead: 'Évite la case barrée : ce passage finit bloqué plus loin.', h_only: 'Une seule case est possible maintenant, juste à côté du mineur.', h_none: 'Ton chemin est juste.',
      here: 'tu es ici', start: 'entrée', end: 'sortie', rock: 'rocher', bridge: 'passerelle', beacon: 'balise {n}', on: 'allumée', off: 'éteinte', walked: 'déjà traversée', next_a: 'accessible', avoid: 'à éviter',
      e_day_over: 'Cette galerie du jour est passée : une nouvelle t\'attend.', e_not_solved: 'Ce chemin ne remplit pas encore toutes les conditions.', t_open: 'Essayer Les Galeries oubliées', t_title: 'Essai des Galeries oubliées', real: 'Jouer pour de vrai', sim: 'Récompense d\'essai, non ajoutée à ton inventaire' },
    en: { title: 'The Forgotten Galleries', line: 'Find the only right path to the exit. No timer, at your own pace.', day_open: 'today\'s gallery to solve', day_done: 'today\'s gallery solved', daily: 'Gallery of the day', win: 'Exit found!',
      steps: 'Steps', beacons: 'Beacons', steps_a: 'Steps: {a} of {b}', beacons_a: 'Beacons lit: {a} of {b}',
      c1: 'Tap a light square next to the miner to move.', c2: 'Light beacon 1, then reach the exit in exactly {n} steps.', c3: 'Beacon lit! Finish on the exit, on step {n}.', goal: 'Beacons in order, then the exit in exactly {n} steps.', goal_b: 'Beacons in order, exit in exactly {n} steps. Cross a footbridge straight ahead.',
      r1: 'Tap a square next to the miner to move, never diagonally. Tap the previous square, or "Undo", to step back.', r2: 'Each square can be crossed only once. Boulders block the way.', r3: 'Light the beacons in order: 1, then 2, then 3.', r4: 'Reach the exit in exactly the number of steps shown.', r5: 'A footbridge is crossed straight ahead.', r6: 'Each gallery has only one right path.',
      no_seen: 'Square already crossed. "Undo" steps back.', no_rock: 'A boulder blocks this square.', no_ended: 'You are on the exit. "Undo" steps back.', no_far: 'Move one square at a time, never diagonally.', no_spent: 'Your {n} steps are used up. Step back to look for another path.', no_bridge: 'On a footbridge, keep going straight.', no_order: 'Light beacon {n} first.',
      end_b1: '1 beacon is still unlit.', end_bn: '{n} beacons are still unlit.', end_s1: '1 more step is needed before the exit.', end_sn: '{n} more steps are needed before the exit.', fix: 'Step back and look for another path.', stuck: 'No way forward. Take a step back.',
      h_back: 'After the circled square, your path can no longer work. Tap it to go back there.', h_beacon: 'Avoid the crossed square: a beacon would be out of reach.', h_exit: 'Avoid the crossed square: the exit would be out of reach.', h_steps: 'Avoid the crossed square: the number of steps would no longer fit.', h_dead: 'Avoid the crossed square: that way gets blocked further on.', h_only: 'Only one square is possible now, right next to the miner.', h_none: 'Your path is right.',
      here: 'you are here', start: 'entrance', end: 'exit', rock: 'boulder', bridge: 'footbridge', beacon: 'beacon {n}', on: 'lit', off: 'unlit', walked: 'already crossed', next_a: 'reachable', avoid: 'to avoid',
      e_day_over: 'This gallery of the day is over: a new one is waiting.', e_not_solved: 'This path does not meet every condition yet.', t_open: 'Try The Forgotten Galleries', t_title: 'Forgotten Galleries trial', real: 'Play for real', sim: 'Trial reward, not added to your inventory' },
    nl: { title: 'De Vergeten Gangen', line: 'Vind het enige juiste pad naar de uitgang. Zonder klok, op jouw tempo.', day_open: 'gang van de dag op te lossen', day_done: 'gang van de dag opgelost', daily: 'Gang van de dag', win: 'Uitgang gevonden!',
      steps: 'Stappen', beacons: 'Bakens', steps_a: 'Stappen: {a} van {b}', beacons_a: 'Bakens aan: {a} van {b}',
      c1: 'Tik op een licht vakje naast de mijnwerker om te lopen.', c2: 'Steek baken 1 aan en bereik de uitgang in precies {n} stappen.', c3: 'Baken aan! Eindig op de uitgang, bij stap {n}.', goal: 'Bakens op volgorde, dan de uitgang in precies {n} stappen.', goal_b: 'Bakens op volgorde, uitgang in precies {n} stappen. Een brug steek je rechtdoor over.',
      r1: 'Tik op een vakje naast de mijnwerker om te lopen, nooit schuin. Tik op het vorige vakje, of op "Ongedaan", om terug te gaan.', r2: 'Je mag elk vakje maar één keer gebruiken. Rotsblokken versperren de weg.', r3: 'Steek de bakens op volgorde aan: 1, dan 2, dan 3.', r4: 'Bereik de uitgang in precies het gevraagde aantal stappen.', r5: 'Een brug steek je rechtdoor over.', r6: 'Elke gang heeft maar één juist pad.',
      no_seen: 'Vakje al gebruikt. "Ongedaan" zet je een stap terug.', no_rock: 'Een rotsblok verspert dit vakje.', no_ended: 'Je staat op de uitgang. "Ongedaan" zet je een stap terug.', no_far: 'Ga één vakje per keer, nooit schuin.', no_spent: 'Je {n} stappen zijn op. Ga terug en zoek een ander pad.', no_bridge: 'Op een brug ga je rechtdoor.', no_order: 'Steek eerst baken {n} aan.',
      end_b1: 'Er is nog 1 baken uit.', end_bn: 'Er zijn nog {n} bakens uit.', end_s1: 'Er is nog 1 stap nodig vóór de uitgang.', end_sn: 'Er zijn nog {n} stappen nodig vóór de uitgang.', fix: 'Ga terug en zoek een ander pad.', stuck: 'Je kunt niet verder. Ga een stap terug.',
      h_back: 'Na het omcirkelde vakje kan je pad niet meer lukken. Tik erop om daarheen terug te gaan.', h_beacon: 'Vermijd het doorkruiste vakje: een baken wordt dan onbereikbaar.', h_exit: 'Vermijd het doorkruiste vakje: de uitgang wordt dan onbereikbaar.', h_steps: 'Vermijd het doorkruiste vakje: het aantal stappen klopt dan niet meer.', h_dead: 'Vermijd het doorkruiste vakje: die weg loopt verderop vast.', h_only: 'Er is nu maar één vakje mogelijk, vlak naast de mijnwerker.', h_none: 'Je pad klopt.',
      here: 'je bent hier', start: 'ingang', end: 'uitgang', rock: 'rotsblok', bridge: 'brug', beacon: 'baken {n}', on: 'aan', off: 'uit', walked: 'al gebruikt', next_a: 'bereikbaar', avoid: 'te vermijden',
      e_day_over: 'Deze gang van de dag is voorbij: er wacht een nieuwe.', e_not_solved: 'Dit pad voldoet nog niet aan alle voorwaarden.', t_open: 'De Vergeten Gangen proberen', t_title: 'Proef van de Vergeten Gangen', real: 'Echt spelen', sim: 'Proefbeloning, niet toegevoegd aan je inventaris' },
    es: { title: 'Las Galerías olvidadas', line: 'Encuentra el único camino correcto hasta la salida. Sin reloj, a tu ritmo.', day_open: 'galería del día por resolver', day_done: 'galería del día resuelta', daily: 'Galería del día', win: '¡Salida encontrada!',
      steps: 'Pasos', beacons: 'Balizas', steps_a: 'Pasos: {a} de {b}', beacons_a: 'Balizas encendidas: {a} de {b}',
      c1: 'Toca una casilla clara junto al minero para avanzar.', c2: 'Enciende la baliza 1 y llega a la salida en {n} pasos exactos.', c3: '¡Baliza encendida! Termina en la salida, en el paso {n}.', goal: 'Balizas en orden y luego la salida en {n} pasos exactos.', goal_b: 'Balizas en orden, salida en {n} pasos exactos. Una pasarela se cruza en línea recta.',
      r1: 'Toca una casilla junto al minero para avanzar, nunca en diagonal. Toca la casilla anterior, o «Deshacer», para retroceder.', r2: 'Cada casilla se cruza una sola vez. Las rocas cierran el paso.', r3: 'Enciende las balizas en orden: 1, luego 2, luego 3.', r4: 'Llega a la salida con el número exacto de pasos.', r5: 'Una pasarela se cruza en línea recta.', r6: 'Cada galería tiene un solo camino correcto.',
      no_seen: 'Casilla ya cruzada. «Deshacer» retrocede un paso.', no_rock: 'Una roca bloquea esta casilla.', no_ended: 'Estás en la salida. «Deshacer» retrocede un paso.', no_far: 'Avanza una casilla cada vez, nunca en diagonal.', no_spent: 'Ya usaste tus {n} pasos. Retrocede y busca otro camino.', no_bridge: 'En una pasarela, sigue recto.', no_order: 'Enciende antes la baliza {n}.',
      end_b1: 'Falta 1 baliza por encender.', end_bn: 'Faltan {n} balizas por encender.', end_s1: 'Falta 1 paso antes de la salida.', end_sn: 'Faltan {n} pasos antes de la salida.', fix: 'Retrocede y busca otro camino.', stuck: 'No queda ningún paso abierto. Retrocede un paso.',
      h_back: 'Después de la casilla rodeada, tu camino ya no puede funcionar. Tócala para volver allí.', h_beacon: 'Evita la casilla tachada: una baliza quedaría fuera de alcance.', h_exit: 'Evita la casilla tachada: la salida quedaría fuera de alcance.', h_steps: 'Evita la casilla tachada: el número de pasos ya no cuadraría.', h_dead: 'Evita la casilla tachada: ese paso acaba bloqueado más adelante.', h_only: 'Solo hay una casilla posible ahora, justo al lado del minero.', h_none: 'Tu camino es correcto.',
      here: 'estás aquí', start: 'entrada', end: 'salida', rock: 'roca', bridge: 'pasarela', beacon: 'baliza {n}', on: 'encendida', off: 'apagada', walked: 'ya cruzada', next_a: 'accesible', avoid: 'a evitar',
      e_day_over: 'Esta galería del día ya pasó: te espera una nueva.', e_not_solved: 'Este camino aún no cumple todas las condiciones.', t_open: 'Probar Las Galerías olvidadas', t_title: 'Prueba de las Galerías olvidadas', real: 'Jugar de verdad', sim: 'Recompensa de prueba, no añadida a tu inventario' },
    it: { title: 'Le Gallerie dimenticate', line: 'Trova l\'unico percorso giusto fino all\'uscita. Senza cronometro, al tuo ritmo.', day_open: 'galleria del giorno da risolvere', day_done: 'galleria del giorno risolta', daily: 'Galleria del giorno', win: 'Uscita trovata!',
      steps: 'Passi', beacons: 'Fari', steps_a: 'Passi: {a} su {b}', beacons_a: 'Fari accesi: {a} su {b}',
      c1: 'Tocca una casella chiara accanto al minatore per avanzare.', c2: 'Accendi il faro 1, poi raggiungi l\'uscita in {n} passi esatti.', c3: 'Faro acceso! Finisci sull\'uscita, al passo {n}.', goal: 'Fari in ordine, poi l\'uscita in {n} passi esatti.', goal_b: 'Fari in ordine, uscita in {n} passi esatti. Una passerella si attraversa dritto.',
      r1: 'Tocca una casella accanto al minatore per avanzare, mai in diagonale. Tocca la casella precedente, o «Annulla», per tornare indietro.', r2: 'Ogni casella si attraversa una sola volta. I massi chiudono il passaggio.', r3: 'Accendi i fari in ordine: 1, poi 2, poi 3.', r4: 'Arriva all\'uscita con il numero esatto di passi.', r5: 'Una passerella si attraversa dritto.', r6: 'Ogni galleria ha un solo percorso giusto.',
      no_seen: 'Casella già attraversata. «Annulla» torna indietro di un passo.', no_rock: 'Un masso blocca questa casella.', no_ended: 'Sei sull\'uscita. «Annulla» torna indietro di un passo.', no_far: 'Avanza di una casella alla volta, mai in diagonale.', no_spent: 'Hai usato i tuoi {n} passi. Torna indietro e cerca un altro percorso.', no_bridge: 'Su una passerella, vai dritto.', no_order: 'Accendi prima il faro {n}.',
      end_b1: 'Resta 1 faro da accendere.', end_bn: 'Restano {n} fari da accendere.', end_s1: 'Serve ancora 1 passo prima dell\'uscita.', end_sn: 'Servono ancora {n} passi prima dell\'uscita.', fix: 'Torna indietro e cerca un altro percorso.', stuck: 'Nessun passaggio aperto. Torna indietro di un passo.',
      h_back: 'Dopo la casella cerchiata, il tuo percorso non può più riuscire. Toccala per tornarci.', h_beacon: 'Evita la casella barrata: un faro diventerebbe irraggiungibile.', h_exit: 'Evita la casella barrata: l\'uscita diventerebbe irraggiungibile.', h_steps: 'Evita la casella barrata: il numero di passi non tornerebbe più.', h_dead: 'Evita la casella barrata: quel passaggio si blocca più avanti.', h_only: 'Ora è possibile una sola casella, proprio accanto al minatore.', h_none: 'Il tuo percorso è giusto.',
      here: 'sei qui', start: 'entrata', end: 'uscita', rock: 'masso', bridge: 'passerella', beacon: 'faro {n}', on: 'acceso', off: 'spento', walked: 'già attraversata', next_a: 'raggiungibile', avoid: 'da evitare',
      e_day_over: 'Questa galleria del giorno è finita: te ne aspetta una nuova.', e_not_solved: 'Questo percorso non rispetta ancora tutte le condizioni.', t_open: 'Prova Le Gallerie dimenticate', t_title: 'Prova delle Gallerie dimenticate', real: 'Gioca davvero', sim: 'Ricompensa di prova, non aggiunta al tuo inventario' },
  });
  const tr = Q.translator(TXT), path = g => g.cells.map(ch => parseInt(ch, 36)), chars = p => [...R.text(p)];

  /** Un appui : avancer, revenir à la case précédente (ou à celle de l'indice), sinon dire pourquoi. */
  function tap(g, i, cx) {
    if (cx.busy()) return;
    const at = path(g), here = at[at.length - 1]; if (i === here) return;
    const back = i === at[at.length - 2] || (g.hint && g.hint.kind === 'back' && g.hint.cell === i);
    if (back) { g.cells = chars(at.slice(0, at.indexOf(i) + 1)); cx.moved(); return; }
    const no = R.refusal(g.p, at, i);
    if (no) { cx.say(tr(`no_${no}`, { n: no === 'order' ? R.lit(g.p, at) + 1 : g.p.steps })); return; }
    g.cells = chars([...at, i]); cx.moved();
  }
  /** Phrase affichée au-dessus de la grille : ce qui manque à l'arrivée, l'impasse, sinon l'objectif. Le premier niveau s'apprend pas à pas. */
  function coach(g) {
    const s = R.state(g.p, path(g)), n = g.p.steps, many = (k, x) => tr(`${k}${x > 1 ? 'n' : '1'}`, { n: x });
    if (s.solved) return '';
    if (s.atEnd) return [s.beaconsLeft ? many('end_b', s.beaconsLeft) : '', s.stepsLeft ? many('end_s', s.stepsLeft) : '', tr('fix')].filter(Boolean).join(' ');
    if (s.stuck) return s.stepsLeft ? tr('stuck') : tr('no_spent', { n });
    if (g.sheet.slot === 'n1' && !g.sheet.solved) return tr(!s.steps ? 'c1' : s.beaconsLeft ? 'c2' : 'c3', { n });
    return tr(g.p.bridges.length ? 'goal_b' : 'goal', { n });
  }

  const ART = { rock: 'galerie-roche', start: 'galerie-entree', end: 'galerie-sortie', bridge: 'galerie-passerelle', miner: 'galerie-mineur' };
  const kindOf = (p, i) => (p.rocks.includes(i) ? 'rock' : i === p.start ? 'start' : i === p.end ? 'end' : p.bridges.includes(i) ? 'bridge' : p.beacons.includes(i) ? 'beacon' : 'free');
  function board(ui, g, cx) {
    const { p, refs } = g, n = p.size, at = path(g), hud = ui.el('div', `gal-hud${cx.won ? ' is-over' : ''}`);
    for (const [k, art] of [['steps', ART.miner], ['beacons', 'eclat']]) { const x = ui.el('span', 'gal-stat'), im = ui.el('img'); im.alt = ''; im.src = `${IMG}${art}.webp`; x.append(im, ui.el('span', null, tr(k)), ui.el('b')); x.setAttribute('role', 'img'); refs[k] = x; hud.appendChild(x); }
    ui.body.appendChild(hud); refs.note.classList.add('gal-note');
    const b = ui.el('div', `fil-board gal-board is-${n}${cx.won ? ' is-won' : ''}`); b.style.setProperty('--n', n); b.setAttribute('role', 'group'); b.setAttribute('aria-label', tr('title')); refs.cells = [];
    for (let i = 0; i < n * n; i++) {
      const kind = kindOf(p, i), c = ui.btn(`fil-cell gal-cell is-${kind}`, null, () => tap(g, i, cx), i === at[at.length - 1] ? 'main' : `c${i}`), segs = ui.el('span', 'gal-segs');
      c.appendChild(segs);
      if (kind !== 'free') { const im = ui.el('img'); im.alt = ''; im.draggable = false; if (kind !== 'beacon') im.src = `${IMG}${ART[kind]}.webp`; c.appendChild(im); }
      if (kind === 'beacon') c.appendChild(ui.el('b', null, String(p.beacons.indexOf(i) + 1)));
      if (kind === 'rock' || cx.won) c.setAttribute('aria-disabled', 'true');
      c.style.setProperty('--d', `${Math.max(0, at.indexOf(i)) * 55}ms`); refs.cells.push({ c, segs, kind }); b.appendChild(c);
    }
    refs.miner = ui.el('img', 'gal-miner'); refs.miner.alt = ''; refs.miner.src = `${IMG}${ART.miner}.webp`;
    b.addEventListener('keydown', e => {   // flèches : avancer ou revenir ; Retour arrière : annuler
      const now = path(g), here = now[now.length - 1], to = { ArrowRight: here % n < n - 1 ? here + 1 : -1, ArrowLeft: here % n ? here - 1 : -1, ArrowDown: here + n < n * n ? here + n : -1, ArrowUp: here - n, Backspace: now.length > 1 ? now[now.length - 2] : -1 }[e.key];
      if (to === undefined) return; e.preventDefault(); if (to >= 0) tap(g, to, cx);
    });
    ui.body.appendChild(b);
  }
  function paint(g, cx) {
    const { p, refs, hint } = g, n = p.size, at = path(g), here = at[at.length - 1], s = R.state(p, at), next = cx.won ? [] : R.moves(p, at), inBoard = refs.cells.some(x => x.c === document.activeElement);
    const stat = (k, a, b) => { refs[k].querySelector('b').textContent = `${a} / ${b}${a === b ? ' ✓' : ''}`; refs[k].classList.toggle('is-ok', a === b); refs[k].setAttribute('aria-label', tr(`${k}_a`, { a, b })); };
    stat('steps', s.steps, p.steps); stat('beacons', s.beacons, p.beacons.length);
    const side = (a, b) => ({ [-n]: 'n', [n]: 's', 1: 'e', [-1]: 'w' })[b - a];
    refs.cells.forEach(({ c, segs, kind }, i) => {
      const k = at.indexOf(i), on = k >= 0, no = !!hint && hint.kind === 'not' && hint.cell === i, ways = on ? [k ? side(i, at[k - 1]) : null, k < at.length - 1 ? side(i, at[k + 1]) : null].filter(Boolean) : [];
      if (segs.dataset.w !== ways.join('')) { segs.dataset.w = ways.join(''); segs.textContent = ''; for (const w of ways) { const x = document.createElement('i'); x.className = `is-${w}`; segs.appendChild(x); } }
      if (kind === 'beacon') { const im = c.querySelector('img'), src = `${IMG}${on ? 'eclat' : 'dormant'}.webp`; if (im.getAttribute('src') !== src) im.src = src; }
      for (const [cls, v] of [['is-path', on], ['is-lit', on && kind === 'beacon'], ['is-here', i === here], ['is-next', next.includes(i) && !no], ['is-no', no], ['is-hint', !!hint && hint.kind === 'back' && hint.cell === i]]) c.classList.toggle(cls, v);
      c.tabIndex = i === here ? 0 : -1;
      const name = kind === 'beacon' ? `${tr('beacon', { n: p.beacons.indexOf(i) + 1 })} ${tr(on ? 'on' : 'off')}` : kind === 'free' ? '' : tr(kind);
      c.setAttribute('aria-label', [tr('cell', { r: Math.floor(i / n) + 1, c: i % n + 1 }), name, i === here ? tr('here') : on ? tr('walked') : no ? tr('avoid') : next.includes(i) ? tr('next_a') : ''].filter(Boolean).join(', '));
    });
    if (refs.miner.parentNode !== refs.cells[here].c) refs.cells[here].c.appendChild(refs.miner);
    refs.note.classList.toggle('is-warn', !cx.won && (s.atEnd || s.stuck) && !s.solved);
    if (inBoard) refs.cells[here].c.focus({ preventScroll: true });
  }

  const base = { tr, txt: TXT, dayPic: `${IMG}galerie-sortie.webp`, rules: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], board, paint, coach, solved: g => R.state(g.p, path(g)).solved, fresh: g => chars([g.p.start]),
    step: g => (g.cells.length > 1 ? g.cells.slice(0, -1) : null), hint: h => tr(h.kind === 'not' ? `h_${h.why}` : `h_${h.kind}`) };
  const game = L.create({ ...base, id: 'galleries-modal', api: API, title: () => tr('title') });
  const trial = L.create({ ...base, id: 'galleries-trial-modal', api: TRY, title: () => tr('t_title'), trial: true, more: ui => {
    if (ui.data.done) ui.body.appendChild(ui.btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
    if (typeof DigChallenges !== 'undefined' && DigChallenges.has('galleries')) ui.body.appendChild(ui.btn('btn btn-secondary fyd-wide', tr('real'), () => { trial.close(); open(); }, 'real'));
  } });
  const open = done => { if (typeof DigDiscover !== 'undefined') DigDiscover.visit('ch:galleries'); game.open(done); };   // #164
  if (typeof DigChallenges !== 'undefined') DigChallenges.add('galleries', { title: () => tr('title'), line: () => tr('line'), image: `${IMG}galeries.webp`, open, close: () => { game.close(); trial.close(); }, status: m => L.summary(tr, m), mark: b => { b.dataset.discNode = 'ch:galleries'; } });
  return { open, close: game.close, openTrial: () => trial.open(), trialText: () => tr('t_open'), coach, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigGalleries;
