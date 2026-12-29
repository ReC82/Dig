/**
 * filons.js — « Résonance des filons » (#159) : liste des niveaux, filon du jour et grille. Fenêtre et focus : quickTrial.js.
 *
 * Le navigateur connaît les indices, jamais la solution : il montre les totaux et les liens tenus ou non, garde la grille au serveur au fil des coups
 * et lui demande de vérifier quand tout concorde. Une case jamais touchée vaut 0 et n'affiche pas de chiffre : toucher jusqu'à 0 la note comme sûre.
 */
const DigFilons = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const API = '/api/challenges/filons', IMG = '/assets/challenges/v1/', STATES = ['dormant', 'lueur', 'eclat'];
  const TXT = {
    fr: { title: 'Résonance des filons', line: 'Répartis l\'énergie des cristaux. Sans chrono, à ton rythme.', status: '{a} / {b} niveaux', day_open: 'filon du jour à résoudre', day_done: 'filon du jour résolu',
      daily: 'Filon du jour', level: 'Niveau {n}', play: 'Jouer', go_on: 'Continuer', again: 'Rejouer', locked: 'Termine le niveau {n}', done: 'Résolu', left: 'Nouvelle grille dans {t}', got: 'Déjà gagné',
      hint: 'Indice', undo: 'Annuler', restart: 'Recommencer', rules: 'Règles', next: 'Niveau suivant', back: 'Retour', win: 'Filon stabilisé !', win_again: 'Encore réussi ! La récompense avait déjà été versée.', gain: 'Ajouté à ton inventaire',
      same: 'même énergie', two: 'les deux font 2', r1: 'Touche un cristal pour changer son énergie : 0, 1, 2, puis 0.', r2: 'Au bout de chaque ligne et de chaque colonne : ton total / le total à atteindre.', r3: 'Un signe entre deux cristaux les relie.', r4: 'Un cristal sans chiffre compte pour 0. Un cristal avec un clou est fixé.',
      c1: 'Touche un cristal pour changer son énergie.', c2: 'La ligne du milieu doit faire 6 : quelle énergie pour chacun de ses cristaux ?', c3: '« = » : même énergie. « Σ2 » : les deux font 2. Complète les autres lignes.',
      h_row: 'Regarde la ligne {n} : le cristal entouré n\'a qu\'une énergie possible.', h_col: 'Regarde la colonne {n} : le cristal entouré n\'a qu\'une énergie possible.', h_link: 'Regarde le lien qui touche le cristal entouré : une seule énergie convient.', h_wrong: 'Le cristal entouré n\'a pas la bonne énergie.', h_none: 'Tout ce que tu as posé est juste.',
      left_same: 'Toutes les sommes sont correctes ! Il reste 1 lien à satisfaire : les deux cristaux reliés par « = » doivent avoir la même énergie.',
      left_two: 'Toutes les sommes sont correctes ! Il reste 1 lien à satisfaire : les deux cristaux reliés par « Σ2 » doivent faire 2 ensemble.',
      left_many: 'Toutes les sommes sont correctes ! Il reste {n} liens à satisfaire, marqués « ! ».', link_todo: 'lien à satisfaire',
      cell: 'Ligne {r}, colonne {c}', off: 'pas encore touché', fixed: 'fixé', row_a: 'Ligne {n} : {a} sur {b}', col_a: 'Colonne {n} : {a} sur {b}', link_a: 'relié à ligne {r}, colonne {c} : {t}', rune: 'Rune : {s}',
      stale: 'Grille reprise là où tu l\'avais laissée sur ton autre appareil.', no_net: 'Pas de réseau : réessaie.', net: 'Pas de réseau : ta grille s\'enregistrera au prochain coup.', e_day_over: 'Ce filon du jour est passé : un nouveau t\'attend.', e_not_solved: 'La grille n\'est pas encore stable.', e_locked: 'Termine d\'abord le niveau précédent.', e_preview_off: 'Cette épreuve est fermée pour le moment.' },
    en: { title: 'Vein Resonance', line: 'Share out the energy of the crystals. No timer, at your own pace.', status: '{a} / {b} levels', day_open: 'today\'s vein to solve', day_done: 'today\'s vein solved',
      daily: 'Vein of the day', level: 'Level {n}', play: 'Play', go_on: 'Continue', again: 'Play again', locked: 'Finish level {n}', done: 'Solved', left: 'New grid in {t}', got: 'Already won',
      hint: 'Hint', undo: 'Undo', restart: 'Restart', rules: 'Rules', next: 'Next level', back: 'Back', win: 'Vein stabilised!', win_again: 'Solved again! The reward had already been paid.', gain: 'Added to your inventory',
      same: 'same energy', two: 'together make 2', r1: 'Tap a crystal to change its energy: 0, 1, 2, then 0.', r2: 'At the end of each row and column: your total / the total to reach.', r3: 'A sign between two crystals links them.', r4: 'A crystal without a number counts as 0. A crystal with a nail is fixed.',
      c1: 'Tap a crystal to change its energy.', c2: 'The middle row must make 6: which energy for each of its crystals?', c3: '"=": same energy. "Σ2": together they make 2. Complete the other rows.',
      h_row: 'Look at row {n}: the circled crystal has only one possible energy.', h_col: 'Look at column {n}: the circled crystal has only one possible energy.', h_link: 'Look at the link touching the circled crystal: only one energy fits.', h_wrong: 'The circled crystal does not have the right energy.', h_none: 'Everything you have set is right.',
      left_same: 'All the totals are right! 1 link is still not met: the two crystals joined by "=" must have the same energy.',
      left_two: 'All the totals are right! 1 link is still not met: the two crystals joined by "Σ2" must make 2 together.',
      left_many: 'All the totals are right! {n} links are still not met, marked "!".', link_todo: 'link not met yet',
      cell: 'Row {r}, column {c}', off: 'not touched yet', fixed: 'fixed', row_a: 'Row {n}: {a} of {b}', col_a: 'Column {n}: {a} of {b}', link_a: 'linked to row {r}, column {c}: {t}', rune: 'Rune: {s}',
      stale: 'Grid resumed where you left it on your other device.', no_net: 'No connection: try again.', net: 'No connection: your grid will be saved on your next move.', e_day_over: 'This vein of the day is over: a new one is waiting.', e_not_solved: 'The grid is not stable yet.', e_locked: 'Finish the previous level first.', e_preview_off: 'This challenge is closed for now.' },
    nl: { title: 'Resonantie van de aders', line: 'Verdeel de energie van de kristallen. Zonder klok, op jouw tempo.', status: '{a} / {b} niveaus', day_open: 'ader van de dag op te lossen', day_done: 'ader van de dag opgelost',
      daily: 'Ader van de dag', level: 'Niveau {n}', play: 'Spelen', go_on: 'Verder', again: 'Opnieuw spelen', locked: 'Voltooi niveau {n}', done: 'Opgelost', left: 'Nieuw rooster over {t}', got: 'Al gewonnen',
      hint: 'Tip', undo: 'Ongedaan', restart: 'Opnieuw', rules: 'Regels', next: 'Volgend niveau', back: 'Terug', win: 'Ader gestabiliseerd!', win_again: 'Weer gelukt! De beloning was al gegeven.', gain: 'Toegevoegd aan je inventaris',
      same: 'zelfde energie', two: 'samen 2', r1: 'Tik op een kristal om de energie te veranderen: 0, 1, 2 en weer 0.', r2: 'Aan het einde van elke rij en kolom: jouw totaal / het totaal dat je moet halen.', r3: 'Een teken tussen twee kristallen verbindt ze.', r4: 'Een kristal zonder cijfer telt als 0. Een kristal met een spijker staat vast.',
      c1: 'Tik op een kristal om de energie te veranderen.', c2: 'De middelste rij moet 6 zijn: welke energie krijgt elk kristal?', c3: '"=": zelfde energie. "Σ2": samen 2. Vul de andere rijen aan.',
      h_row: 'Kijk naar rij {n}: het omcirkelde kristal kan maar één energie hebben.', h_col: 'Kijk naar kolom {n}: het omcirkelde kristal kan maar één energie hebben.', h_link: 'Kijk naar de verbinding bij het omcirkelde kristal: maar één energie past.', h_wrong: 'Het omcirkelde kristal heeft niet de juiste energie.', h_none: 'Alles wat je hebt gezet klopt.',
      left_same: 'Alle totalen kloppen! Er is nog 1 verbinding over: de twee kristallen met "=" ertussen moeten dezelfde energie hebben.',
      left_two: 'Alle totalen kloppen! Er is nog 1 verbinding over: de twee kristallen met "Σ2" ertussen moeten samen 2 zijn.',
      left_many: 'Alle totalen kloppen! Er zijn nog {n} verbindingen over, met een "!".', link_todo: 'verbinding klopt nog niet',
      cell: 'Rij {r}, kolom {c}', off: 'nog niet aangeraakt', fixed: 'vast', row_a: 'Rij {n}: {a} van {b}', col_a: 'Kolom {n}: {a} van {b}', link_a: 'verbonden met rij {r}, kolom {c}: {t}', rune: 'Rune: {s}',
      stale: 'Rooster hervat waar je op je andere apparaat was gebleven.', no_net: 'Geen verbinding: probeer opnieuw.', net: 'Geen verbinding: je rooster wordt bij je volgende zet bewaard.', e_day_over: 'Deze ader van de dag is voorbij: er wacht een nieuwe.', e_not_solved: 'Het rooster is nog niet stabiel.', e_locked: 'Voltooi eerst het vorige niveau.', e_preview_off: 'Deze proef is voorlopig gesloten.' },
    es: { title: 'Resonancia de las vetas', line: 'Reparte la energía de los cristales. Sin reloj, a tu ritmo.', status: '{a} / {b} niveles', day_open: 'veta del día por resolver', day_done: 'veta del día resuelta',
      daily: 'Veta del día', level: 'Nivel {n}', play: 'Jugar', go_on: 'Continuar', again: 'Volver a jugar', locked: 'Termina el nivel {n}', done: 'Resuelto', left: 'Nueva cuadrícula en {t}', got: 'Ya ganado',
      hint: 'Pista', undo: 'Deshacer', restart: 'Reiniciar', rules: 'Reglas', next: 'Nivel siguiente', back: 'Volver', win: '¡Veta estabilizada!', win_again: '¡Otra vez resuelto! La recompensa ya se había entregado.', gain: 'Añadido a tu inventario',
      same: 'misma energía', two: 'suman 2', r1: 'Toca un cristal para cambiar su energía: 0, 1, 2 y otra vez 0.', r2: 'Al final de cada fila y columna: tu total / el total que hay que alcanzar.', r3: 'Un signo entre dos cristales los une.', r4: 'Un cristal sin número cuenta como 0. Un cristal con un clavo está fijo.',
      c1: 'Toca un cristal para cambiar su energía.', c2: 'La fila del medio debe sumar 6: ¿qué energía tiene cada cristal?', c3: '«=»: misma energía. «Σ2»: entre los dos suman 2. Completa las otras filas.',
      h_row: 'Mira la fila {n}: el cristal rodeado solo tiene una energía posible.', h_col: 'Mira la columna {n}: el cristal rodeado solo tiene una energía posible.', h_link: 'Mira la unión que toca el cristal rodeado: solo vale una energía.', h_wrong: 'El cristal rodeado no tiene la energía correcta.', h_none: 'Todo lo que has puesto es correcto.',
      left_same: '¡Todas las sumas son correctas! Queda 1 unión por cumplir: los dos cristales unidos por «=» deben tener la misma energía.',
      left_two: '¡Todas las sumas son correctas! Queda 1 unión por cumplir: los dos cristales unidos por «Σ2» deben sumar 2.',
      left_many: '¡Todas las sumas son correctas! Quedan {n} uniones por cumplir, marcadas con «!».', link_todo: 'unión por cumplir',
      cell: 'Fila {r}, columna {c}', off: 'sin tocar', fixed: 'fijo', row_a: 'Fila {n}: {a} de {b}', col_a: 'Columna {n}: {a} de {b}', link_a: 'unido a fila {r}, columna {c}: {t}', rune: 'Runa: {s}',
      stale: 'Cuadrícula retomada donde la dejaste en tu otro dispositivo.', no_net: 'Sin conexión: inténtalo de nuevo.', net: 'Sin conexión: tu cuadrícula se guardará en la próxima jugada.', e_day_over: 'Esta veta del día ya pasó: te espera una nueva.', e_not_solved: 'La cuadrícula aún no es estable.', e_locked: 'Termina antes el nivel anterior.', e_preview_off: 'Esta prueba está cerrada por ahora.' },
    it: { title: 'Risonanza dei filoni', line: 'Distribuisci l\'energia dei cristalli. Senza cronometro, al tuo ritmo.', status: '{a} / {b} livelli', day_open: 'filone del giorno da risolvere', day_done: 'filone del giorno risolto',
      daily: 'Filone del giorno', level: 'Livello {n}', play: 'Gioca', go_on: 'Continua', again: 'Rigioca', locked: 'Completa il livello {n}', done: 'Risolto', left: 'Nuova griglia tra {t}', got: 'Già vinto',
      hint: 'Indizio', undo: 'Annulla', restart: 'Ricomincia', rules: 'Regole', next: 'Livello successivo', back: 'Indietro', win: 'Filone stabilizzato!', win_again: 'Risolto di nuovo! La ricompensa era già stata data.', gain: 'Aggiunto al tuo inventario',
      same: 'stessa energia', two: 'insieme fanno 2', r1: 'Tocca un cristallo per cambiarne l\'energia: 0, 1, 2 e di nuovo 0.', r2: 'Alla fine di ogni riga e colonna: il tuo totale / il totale da raggiungere.', r3: 'Un segno tra due cristalli li collega.', r4: 'Un cristallo senza numero vale 0. Un cristallo con un chiodo è fisso.',
      c1: 'Tocca un cristallo per cambiarne l\'energia.', c2: 'La riga centrale deve fare 6: quale energia per ognuno dei suoi cristalli?', c3: '«=»: stessa energia. «Σ2»: insieme fanno 2. Completa le altre righe.',
      h_row: 'Guarda la riga {n}: il cristallo cerchiato ha una sola energia possibile.', h_col: 'Guarda la colonna {n}: il cristallo cerchiato ha una sola energia possibile.', h_link: 'Guarda il legame che tocca il cristallo cerchiato: va bene una sola energia.', h_wrong: 'Il cristallo cerchiato non ha l\'energia giusta.', h_none: 'Tutto quello che hai messo è giusto.',
      left_same: 'Tutte le somme sono giuste! Resta 1 legame da rispettare: i due cristalli uniti da «=» devono avere la stessa energia.',
      left_two: 'Tutte le somme sono giuste! Resta 1 legame da rispettare: i due cristalli uniti da «Σ2» devono fare 2 insieme.',
      left_many: 'Tutte le somme sono giuste! Restano {n} legami da rispettare, segnati con «!».', link_todo: 'legame da rispettare',
      cell: 'Riga {r}, colonna {c}', off: 'non ancora toccato', fixed: 'fisso', row_a: 'Riga {n}: {a} su {b}', col_a: 'Colonna {n}: {a} su {b}', link_a: 'collegato a riga {r}, colonna {c}: {t}', rune: 'Runa: {s}',
      stale: 'Griglia ripresa da dove l\'avevi lasciata sull\'altro dispositivo.', no_net: 'Nessuna connessione: riprova.', net: 'Nessuna connessione: la griglia sarà salvata alla prossima mossa.', e_day_over: 'Questo filone del giorno è finito: te ne aspetta uno nuovo.', e_not_solved: 'La griglia non è ancora stabile.', e_locked: 'Completa prima il livello precedente.', e_preview_off: 'Questa prova è chiusa per ora.' },
  };
  const tr = Q.translator(TXT), SIGN = { same: '=', two: 'Σ2' };
  const val = ch => (ch === '.' ? 0 : Number(ch)), rc = (i, n) => ({ r: Math.floor(i / n) + 1, c: i % n + 1 });

  /** Lignes et liens d'un état : total actuel, tenu ou impossible. `sure` : plus aucune case en attente. */
  function check(p, cells) {
    const n = p.size, seq = f => Array.from({ length: n }, (_, k) => f(k)), touched = i => cells[i] !== '.';
    const line = (ids, want) => { const sum = ids.reduce((s, i) => s + val(cells[i]), 0); return { sum, want, ok: sum === want, bad: sum > want || (sum !== want && ids.every(touched)) }; };
    const rows = seq(r => line(seq(c => r * n + c), p.rows[r])), cols = seq(c => line(seq(r => r * n + c), p.cols[c]));
    const links = p.links.map(([a, b, t]) => { const x = val(cells[a]), y = val(cells[b]), ok = t === 'same' ? x === y : x + y === 2, both = touched(a) && touched(b); return { ok: ok && both, holds: ok, bad: !ok && both }; });
    return { rows, cols, links, solved: rows.every(l => l.ok) && cols.every(l => l.ok) && links.every(l => l.holds) };
  }
  /** Tous les totaux sont bons mais pas les liens : la grille paraît finie. Rend les liens qui restent, sinon une liste vide. */
  function linksLeft(p, st) { return [...st.rows, ...st.cols].every(l => l.ok) ? p.links.map((l, i) => i).filter(i => !st.links[i].holds) : []; }
  const nextState = ch => (ch === '.' || ch === '0' ? '1' : ch === '1' ? '2' : '0');

  let slot = null, g = null, won = null, saving = null, timer = null, onDone = null, changed = false;   // g : grille à l'écran { p, cells, undo, note, hint, refs }
  const win = Q.create({ id: 'filons-modal', api: API, title: () => tr('title'), draw, back, read: d => d.view || (d.levels ? d : null),
    errorText: code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : null),
    send: async (kind, body) => { const r = await _apiFetch('POST', `${API}/${kind}`, body); if (kind === 'solve' && r && r.ok) { won = r.data; changed = true; } return r; } });
  function open(done) { slot = null; g = null; won = null; changed = false; onDone = done || null; win.open(() => { flush(); slot = null; g = null; if (changed && onDone) onDone(); }); }
  function back() { if (!slot) return false; flush(); slot = null; g = null; won = null; win.redraw(); return true; }
  const sheetOf = v => (v.daily && v.daily.slot === slot ? v.daily : v.levels.find(l => l.slot === slot));

  // ── Enregistrement au fil des coups : un envoi à la fois, le dernier état gagne ──
  function later() { clearTimeout(timer); timer = setTimeout(() => flush(), 700); }
  function flush(mine = g) {
    clearTimeout(timer); timer = null;
    if (!mine || !mine.dirty || saving) return saving;
    mine.dirty = false;
    saving = (async () => {
      const s = mine.sheet, sent = mine.cells.join(''); let r = null; s.cells = sent;   // rouvrir la grille pendant l'envoi montre le dernier coup
      try { r = await _apiFetch('POST', `${API}/save`, { slot: s.slot, cells: sent, rev: s.rev }); } catch (_) { r = null; }
      saving = null;
      if (r && r.ok) { s.rev = r.data.rev; s.cells = r.data.cells; s.started = true; changed = true; }
      else if (r && r.status === 409 && r.data && r.data.code === 'stale') {   // un autre appareil est allé plus loin : on repart de sa grille
        s.rev = r.data.rev; s.cells = r.data.cells; mine.cells = [...r.data.cells]; mine.undo = []; mine.dirty = false; say(mine, tr('stale')); if (g === mine) paint();
        return;
      } else if (r && r.data && r.data.code) say(mine, (TXT.fr[`e_${r.data.code}`] && tr(`e_${r.data.code}`)) || r.data.error);
      else { mine.dirty = true; say(mine, tr('net')); return; }
      if (mine.dirty) flush(mine);
    })();
    return saving;
  }
  function say(x, text) { x.note = text; if (g === x && x.refs) x.refs.note.textContent = text || coach(); }

  // ── Écrans ──
  function draw(ui) {
    const v = ui.data;
    if (slot && (won || sheetOf(v))) { drawGrid(ui, sheetOf(v) || g.sheet); return; }
    slot = null; drawList(ui, v);
  }
  function prizes(ui, reward) {
    const ul = ui.el('ul', 'fil-prizes');
    for (const [k, q] of Object.entries(reward)) { const li = ui.el('li'); li.append(ui.icon(k), ui.el('b', null, `×${ui.num(q)}`), ui.el('span', 'sr-only', ui.name(k))); ul.appendChild(li); }
    return ul;
  }
  function enter(s) { slot = s.slot; won = null; g = null; win.redraw(); }
  const size = n => `${n} × ${n}`;
  function drawList(ui, v) {
    const next = v.levels.find(l => l.unlocked && !l.solved);
    if (v.daily) {
      const d = v.daily, c = ui.el('section', 'wc-card fil-day'), top = ui.el('div', 'fil-day-top'), t = ui.el('span', 'fil-row-t'), pic = ui.el('img');
      pic.alt = ''; pic.src = `${IMG}eclat.webp`; t.append(ui.el('b', null, tr('daily')), ui.el('small', null, d.solved ? `✓ ${tr('done')} · ${tr('left', { t: ui.dur(d.leftMs) })}` : size(d.size)));
      top.append(pic, t); if (!d.solved) top.appendChild(prizes(ui, d.reward));
      c.append(top, ui.btn(`btn ${d.solved ? 'btn-secondary' : 'btn-primary'} wc-go`, tr(d.solved ? 'again' : d.started ? 'go_on' : 'play'), () => enter(d), next ? 'daily' : 'main')); ui.body.appendChild(c);
    }
    const ol = ui.el('ol', 'fil-levels');
    for (const l of v.levels) {
      const li = ui.el('li'), b = ui.btn(`fil-row${l.solved ? ' is-done' : l.unlocked ? ' is-open' : ' is-locked'}`, null, () => enter(l), l === next ? 'main' : `l:${l.slot}`), n = ui.el('span', 'fil-n', String(l.n)), t = ui.el('span', 'fil-row-t');
      t.append(ui.el('b', null, tr('level', { n: l.n })), ui.el('small', null, `${size(l.size)}${l.solved ? ` · ${tr('done')}` : l.started ? ` · ${tr('go_on')}` : ''}`)); if (!l.unlocked) b.title = tr('locked', { n: l.n - 1 });
      const end = ui.el('span', 'fil-end', l.solved ? '✓' : l.unlocked ? '›' : '🔒'); end.setAttribute('aria-hidden', 'true');
      b.append(n, t); if (!l.solved) b.appendChild(prizes(ui, l.reward)); b.appendChild(end); if (!l.unlocked) b.appendChild(ui.el('span', 'sr-only', tr('locked', { n: l.n - 1 }))); b.disabled = !l.unlocked; li.appendChild(b); ol.appendChild(li);
    }
    ui.body.appendChild(ol); rules(ui, false);
  }
  function rules(ui, opened) {
    const d = ui.el('details', 'wc-help'), ul = ui.el('ul', 'fil-rules'); d.open = opened; d.append(ui.el('summary', null, `ⓘ ${tr('rules')}`));
    for (const k of ['r1', 'r2', 'r3', 'r4']) ul.appendChild(ui.el('li', null, tr(k))); d.appendChild(ul); ui.body.appendChild(d);
  }

  function drawGrid(ui, s) {
    if (!g) g = { sheet: s, p: s.grid, cells: [...s.cells], undo: [], note: null, hint: null, dirty: false };
    if (g.sheet !== s && !won) g.sheet = s;   // vue relue : même grille, nouveau numéro de version
    const p = g.p, n = p.size, given = new Set(p.givens.map(x => x[0])), refs = g.refs = { cells: [], rows: [], cols: [], links: [] };
    const bar = ui.el('div', 'fil-bar'), b = ui.btn('sl-back', `‹ ${tr('back')}`, back, 'back'); b.dataset.navBack = ''; bar.append(b, ui.el('b', null, s.n ? tr('level', { n: s.n }) : tr('daily'))); ui.body.appendChild(bar);
    refs.note = ui.el('p', 'fil-note'); refs.note.setAttribute('role', 'status'); ui.body.appendChild(refs.note);
    const board = ui.el('div', `fil-board is-${n}${won ? ' is-won' : ''}`); board.style.setProperty('--n', n); board.setAttribute('role', 'group'); board.setAttribute('aria-label', tr('title'));
    for (let i = 0; i < n * n; i++) {
      const c = ui.btn(`fil-cell${given.has(i) ? ' is-given' : ''}`, null, () => tap(ui, i), i ? `c${i}` : 'main'), img = ui.el('img'), num = ui.el('b'); img.alt = ''; img.draggable = false; c.append(img, num); c.style.setProperty('--d', `${(i % n + Math.floor(i / n)) * 60}ms`);
      if (given.has(i) || won) c.setAttribute('aria-disabled', 'true');
      c.addEventListener('keydown', e => { const to = { ArrowRight: i % n < n - 1 ? i + 1 : i, ArrowLeft: i % n ? i - 1 : i, ArrowDown: i + n < n * n ? i + n : i, ArrowUp: i >= n ? i - n : i }[e.key]; if (to !== undefined) { e.preventDefault(); refs.cells[to].c.focus(); } });
      refs.cells.push({ c, img, num }); board.appendChild(c);
      if (i % n === n - 1) { const x = ui.el('span', 'fil-sum'); refs.rows.push(x); board.appendChild(x); }
    }
    for (let i = 0; i < n; i++) { const x = ui.el('span', 'fil-sum is-col'); refs.cols.push(x); board.appendChild(x); }
    p.links.forEach(([a, z, t]) => { const x = ui.el('span', `fil-link is-${t} ${z === a + 1 ? 'is-h' : 'is-v'}`, SIGN[t]); x.setAttribute('aria-hidden', 'true'); refs.links.push(x); refs.cells[a].c.appendChild(x); });
    ui.body.appendChild(board);
    if (won) drawWin(ui, s); else {
      const key = ui.el('p', 'fil-key'); for (const t of ['same', 'two']) if (p.links.some(l => l[2] === t)) { const k = ui.el('span'); k.append(ui.el('i', `fil-link is-${t}`, SIGN[t]), ` ${tr(t)}`); key.appendChild(k); } ui.body.appendChild(key); refs.key = key;
      refs.left = ui.el('p', 'fil-left'); refs.left.setAttribute('role', 'status'); ui.body.appendChild(refs.left);   // sous la grille : les cristaux ne bougent pas sous le doigt
      const acts = ui.el('div', 'fil-acts'); refs.undo = ui.btn('btn btn-secondary', tr('undo'), undo, 'undo'); refs.restart = ui.btn('btn btn-secondary', tr('restart'), restart, 'restart');
      acts.append(refs.undo, refs.restart, ui.btn('btn btn-secondary', tr('hint'), ask, 'hint')); ui.body.appendChild(acts); rules(ui, false);
    }
    paint();
  }
  /** Le premier niveau s'apprend en jouant : une phrase à la fois, selon ce qui est déjà posé. */
  function coach() {
    if (won || !g || g.sheet.slot !== 'n1' || g.sheet.solved) return '';
    return g.cells.every(x => x === '.' ) ? tr('c1') : !check(g.p, g.cells).rows[1].ok ? tr('c2') : tr('c3');
  }
  function paint() {
    if (!g || !g.refs) return;
    const { p, cells, refs, hint } = g, n = p.size, st = check(p, cells), given = new Set(p.givens.map(x => x[0])), left = won ? [] : linksLeft(p, st);
    cells.forEach((ch, i) => {
      const { c, img, num } = refs.cells[i], v = val(ch), at = rc(i, n), src = `${IMG}${STATES[v]}.webp`; if (!img.src.endsWith(src)) img.src = src;
      num.textContent = ch === '.' && !won ? '' : String(v); c.classList.toggle('is-off', ch === '.' && !won); c.classList.toggle('is-hint', !!hint && hint.cell === i);
      const linked = p.links.flatMap(([a, b, t], k) => (a === i || b === i ? [tr('link_a', { ...rc(a === i ? b : a, n), t: tr(t) }) + (left.includes(k) ? ` (${tr('link_todo')})` : '')] : []));
      c.setAttribute('aria-label', [tr('cell', at), ch === '.' ? tr('off') : String(v), given.has(i) ? tr('fixed') : '', ...linked].filter(Boolean).join(', '));
    });
    const total = (x, l, k, i) => { x.textContent = ''; const b = document.createElement('b'); b.textContent = String(l.want); x.append(`${l.sum}/`, b); if (l.ok || l.bad) { const m = document.createElement('i'); m.textContent = l.ok ? '✓' : '!'; x.appendChild(m); }
      x.className = `fil-sum${k === 'col' ? ' is-col' : ''}${l.ok ? ' is-ok' : l.bad ? ' is-bad' : ''}${hint && hint.kind === k && hint.index === i ? ' is-hint' : ''}`; x.setAttribute('role', 'img'); x.setAttribute('aria-label', tr(`${k}_a`, { n: i + 1, a: l.sum, b: l.want })); };
    st.rows.forEach((l, i) => total(refs.rows[i], l, 'row', i)); st.cols.forEach((l, i) => total(refs.cols[i], l, 'col', i));
    st.links.forEach((l, i) => { const x = refs.links[i]; x.classList.toggle('is-ok', l.ok); x.classList.toggle('is-bad', l.bad); x.classList.toggle('is-hint', !!hint && hint.kind === 'link' && hint.index === i); x.classList.toggle('is-left', left.includes(i)); x.textContent = `${SIGN[p.links[i][2]]}${l.bad || left.includes(i) ? '!' : ''}`; });
    if (refs.undo) { refs.undo.disabled = !g.undo.length; refs.restart.disabled = cells.every((ch, i) => ch === '.' || given.has(i)); }
    refs.note.textContent = g.note || coach(); refs.note.classList.toggle('is-empty', !refs.note.textContent);
    if (refs.left) {   // la phrase du premier niveau garde sa place, invisible, pendant le conseil
      refs.left.textContent = !left.length ? '' : left.length > 1 ? tr('left_many', { n: left.length }) : tr(`left_${p.links[left[0]][2]}`);
      refs.key.hidden = left.length === 1; refs.note.classList.toggle('is-quiet', !!left.length && !g.note);
    }
  }
  function moved(ui) {
    g.note = null; g.hint = null; g.dirty = true; paint();
    if (check(g.p, g.cells).solved) finish(ui); else later();
  }
  function tap(ui, i) { if (won || g.busy || g.p.givens.some(x => x[0] === i)) return; g.undo.push(g.cells.slice()); g.cells[i] = nextState(g.cells[i]); g.ui = ui; moved(ui); }
  function undo() { if (!g.undo.length || g.busy) return; g.cells = g.undo.pop(); moved(g.ui); }
  function restart() { if (g.busy) return; const given = new Set(g.p.givens.map(x => x[0])); g.undo.push(g.cells.slice()); g.cells = g.cells.map((ch, i) => (given.has(i) ? ch : '.')); moved(g.ui); }
  async function ask() {
    const mine = g; let r = null;
    try { r = await _apiFetch('POST', `${API}/hint`, { slot: mine.sheet.slot, cells: mine.cells.join('') }); } catch (_) { r = null; }
    if (g !== mine || won) return;
    const h = r && r.ok ? r.data.hint : null;
    mine.hint = h && h.kind !== 'none' ? h : null;
    mine.note = !h ? (r && r.data && TXT.fr[`e_${r.data.code}`] ? tr(`e_${r.data.code}`) : tr('no_net')) : h.kind === 'none' ? tr('h_none') : h.wrong ? `${tr('h_wrong')} ${tr(`h_${h.kind}`, { n: h.index + 1 })}` : tr(`h_${h.kind}`, { n: h.index + 1 });
    paint();
  }
  /** Tout concorde : l'envoi en cours se termine, puis le serveur vérifie et verse la récompense une seule fois. */
  async function finish(ui) {
    const mine = g; mine.busy = true; clearTimeout(timer); if (saving) await saving;
    if (g !== mine) return;
    if (!check(mine.p, mine.cells).solved) { mine.busy = false; return; }   // grille d'un autre appareil reprise entre-temps
    mine.dirty = false; const r = await ui.act('solve', { slot: mine.sheet.slot, cells: mine.cells.join('') }); mine.busy = false;
    if (!won && g === mine && !(r && r.data && r.data.code)) { mine.dirty = true; mine.note = tr('net'); paint(); }
  }
  function drawWin(ui, s) {
    const c = ui.el('section', 'wc-card fil-win'), h = ui.el('h3', null, won.first ? tr('win') : tr('win_again')); c.appendChild(h); c.setAttribute('role', 'status');
    if (won.reward.length) {
      const ul = ui.el('ul', 'fil-gains'); for (const x of won.reward) { const li = ui.el('li'); li.append(ui.icon(x.item), ui.el('b', null, `+${ui.num(x.qty)}`), ui.el('span', null, x.rune ? tr('rune', { s: ui.name(x.item) }) : ui.name(x.item))); ul.appendChild(li); }
      c.append(ul, ui.el('p', 'fyd-note', tr('gain')));
    }
    const v = ui.data, next = s.n ? v.levels.find(l => l.n === s.n + 1 && l.unlocked) : null, row = ui.el('div', `fyd-row${next ? '' : ' is-one'}`);
    row.appendChild(ui.btn(`btn ${next ? 'btn-secondary' : 'btn-primary'}`, tr('back'), back, next ? 'list' : 'win')); if (next) row.appendChild(ui.btn('btn btn-primary', tr('next'), () => enter(next), 'win'));
    c.appendChild(row); ui.body.appendChild(c); setTimeout(() => { const b = ui.body && ui.body.querySelector('[data-k="win"]'); if (b) b.focus({ preventScroll: true }); }, 0);
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  if (typeof DigChallenges !== 'undefined') DigChallenges.add('filons', { title: () => tr('title'), line: () => tr('line'), image: `${IMG}filons.webp`, open, close: win.close,
    status: m => `${tr('status', { a: m.done, b: m.total })}${m.daily ? ` · ${tr(m.daily === 'done' ? 'day_done' : 'day_open')}` : ''}` });
  return { open, close: win.close, check, linksLeft, nextState, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigFilons;
