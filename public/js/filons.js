/**
 * filons.js — « Résonance des filons » (#159) : le plateau. Niveaux, filon du jour, enregistrement et victoire : logicGame.js (commun à #251).
 *
 * Le navigateur connaît les indices, jamais la solution : il montre les totaux et les liens tenus ou non, garde la grille au serveur au fil des coups
 * et lui demande de vérifier quand tout concorde. Une case jamais touchée vaut 0 et n'affiche pas de chiffre : toucher jusqu'à 0 la note comme sûre.
 */
const DigFilons = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const L = typeof DigLogicGame !== 'undefined' ? DigLogicGame : require('./logicGame');
  const API = '/api/challenges/filons', IMG = '/assets/challenges/v1/', STATES = ['dormant', 'lueur', 'eclat'];
  const TXT = L.texts({
    fr: { title: 'Résonance des filons', line: 'Répartis l\'énergie des cristaux. Sans chrono, à ton rythme.', day_open: 'filon du jour à résoudre', day_done: 'filon du jour résolu', daily: 'Filon du jour', win: 'Filon stabilisé !',
      same: 'même énergie', two: 'les deux font 2', r1: 'Touche un cristal pour changer son énergie : 0, 1, 2, puis 0.', r2: 'Au bout de chaque ligne et de chaque colonne : ton total / le total à atteindre.',
      r3: 'Un signe entre deux cristaux les relie.', r4: 'Un cristal sans chiffre compte pour 0. Un cristal avec un clou est fixé.', c1: 'Touche un cristal pour changer son énergie.',
      c2: 'La ligne du milieu doit faire 6 : quelle énergie pour chacun de ses cristaux ?', c3: '« = » : même énergie. « Σ2 » : les deux font 2. Complète les autres lignes.',
      h_row: 'Regarde la ligne {n} : le cristal entouré n\'a qu\'une énergie possible.', h_col: 'Regarde la colonne {n} : le cristal entouré n\'a qu\'une énergie possible.',
      h_link: 'Regarde le lien qui touche le cristal entouré : une seule énergie convient.', h_wrong: 'Le cristal entouré n\'a pas la bonne énergie.', h_none: 'Tout ce que tu as posé est juste.',
      left_same: 'Toutes les sommes sont correctes ! Il reste 1 lien à satisfaire : les deux cristaux reliés par « = » doivent avoir la même énergie.',
      left_two: 'Toutes les sommes sont correctes ! Il reste 1 lien à satisfaire : les deux cristaux reliés par « Σ2 » doivent faire 2 ensemble.',
      left_many: 'Toutes les sommes sont correctes ! Il reste {n} liens à satisfaire, marqués « ! ».', link_todo: 'lien à satisfaire', off: 'pas encore touché', fixed: 'fixé', row_a: 'Ligne {n} : {a} sur {b}',
      col_a: 'Colonne {n} : {a} sur {b}', link_a: 'relié à ligne {r}, colonne {c} : {t}', e_day_over: 'Ce filon du jour est passé : un nouveau t\'attend.', e_not_solved: 'La grille n\'est pas encore stable.' },
    en: { title: 'Vein Resonance', line: 'Share out the energy of the crystals. No timer, at your own pace.', day_open: 'today\'s vein to solve', day_done: 'today\'s vein solved', daily: 'Vein of the day', win: 'Vein stabilised!',
      same: 'same energy', two: 'together make 2', r1: 'Tap a crystal to change its energy: 0, 1, 2, then 0.', r2: 'At the end of each row and column: your total / the total to reach.', r3: 'A sign between two crystals links them.',
      r4: 'A crystal without a number counts as 0. A crystal with a nail is fixed.', c1: 'Tap a crystal to change its energy.', c2: 'The middle row must make 6: which energy for each of its crystals?',
      c3: '"=": same energy. "Σ2": together they make 2. Complete the other rows.', h_row: 'Look at row {n}: the circled crystal has only one possible energy.',
      h_col: 'Look at column {n}: the circled crystal has only one possible energy.', h_link: 'Look at the link touching the circled crystal: only one energy fits.', h_wrong: 'The circled crystal does not have the right energy.',
      h_none: 'Everything you have set is right.', left_same: 'All the totals are right! 1 link is still not met: the two crystals joined by "=" must have the same energy.',
      left_two: 'All the totals are right! 1 link is still not met: the two crystals joined by "Σ2" must make 2 together.', left_many: 'All the totals are right! {n} links are still not met, marked "!".', link_todo: 'link not met yet',
      off: 'not touched yet', fixed: 'fixed', row_a: 'Row {n}: {a} of {b}', col_a: 'Column {n}: {a} of {b}', link_a: 'linked to row {r}, column {c}: {t}', e_day_over: 'This vein of the day is over: a new one is waiting.',
      e_not_solved: 'The grid is not stable yet.' },
    nl: { title: 'Resonantie van de aders', line: 'Verdeel de energie van de kristallen. Zonder klok, op jouw tempo.', day_open: 'ader van de dag op te lossen', day_done: 'ader van de dag opgelost', daily: 'Ader van de dag',
      win: 'Ader gestabiliseerd!', same: 'zelfde energie', two: 'samen 2', r1: 'Tik op een kristal om de energie te veranderen: 0, 1, 2 en weer 0.', r2: 'Aan het einde van elke rij en kolom: jouw totaal / het totaal dat je moet halen.',
      r3: 'Een teken tussen twee kristallen verbindt ze.', r4: 'Een kristal zonder cijfer telt als 0. Een kristal met een spijker staat vast.', c1: 'Tik op een kristal om de energie te veranderen.',
      c2: 'De middelste rij moet 6 zijn: welke energie krijgt elk kristal?', c3: '"=": zelfde energie. "Σ2": samen 2. Vul de andere rijen aan.', h_row: 'Kijk naar rij {n}: het omcirkelde kristal kan maar één energie hebben.',
      h_col: 'Kijk naar kolom {n}: het omcirkelde kristal kan maar één energie hebben.', h_link: 'Kijk naar de verbinding bij het omcirkelde kristal: maar één energie past.', h_wrong: 'Het omcirkelde kristal heeft niet de juiste energie.',
      h_none: 'Alles wat je hebt gezet klopt.', left_same: 'Alle totalen kloppen! Er is nog 1 verbinding over: de twee kristallen met "=" ertussen moeten dezelfde energie hebben.',
      left_two: 'Alle totalen kloppen! Er is nog 1 verbinding over: de twee kristallen met "Σ2" ertussen moeten samen 2 zijn.', left_many: 'Alle totalen kloppen! Er zijn nog {n} verbindingen over, met een "!".',
      link_todo: 'verbinding klopt nog niet', off: 'nog niet aangeraakt', fixed: 'vast', row_a: 'Rij {n}: {a} van {b}', col_a: 'Kolom {n}: {a} van {b}', link_a: 'verbonden met rij {r}, kolom {c}: {t}',
      e_day_over: 'Deze ader van de dag is voorbij: er wacht een nieuwe.', e_not_solved: 'Het rooster is nog niet stabiel.' },
    es: { title: 'Resonancia de las vetas', line: 'Reparte la energía de los cristales. Sin reloj, a tu ritmo.', day_open: 'veta del día por resolver', day_done: 'veta del día resuelta', daily: 'Veta del día', win: '¡Veta estabilizada!',
      same: 'misma energía', two: 'suman 2', r1: 'Toca un cristal para cambiar su energía: 0, 1, 2 y otra vez 0.', r2: 'Al final de cada fila y columna: tu total / el total que hay que alcanzar.',
      r3: 'Un signo entre dos cristales los une.', r4: 'Un cristal sin número cuenta como 0. Un cristal con un clavo está fijo.', c1: 'Toca un cristal para cambiar su energía.',
      c2: 'La fila del medio debe sumar 6: ¿qué energía tiene cada cristal?', c3: '«=»: misma energía. «Σ2»: entre los dos suman 2. Completa las otras filas.', h_row: 'Mira la fila {n}: el cristal rodeado solo tiene una energía posible.',
      h_col: 'Mira la columna {n}: el cristal rodeado solo tiene una energía posible.', h_link: 'Mira la unión que toca el cristal rodeado: solo vale una energía.', h_wrong: 'El cristal rodeado no tiene la energía correcta.',
      h_none: 'Todo lo que has puesto es correcto.', left_same: '¡Todas las sumas son correctas! Queda 1 unión por cumplir: los dos cristales unidos por «=» deben tener la misma energía.',
      left_two: '¡Todas las sumas son correctas! Queda 1 unión por cumplir: los dos cristales unidos por «Σ2» deben sumar 2.', left_many: '¡Todas las sumas son correctas! Quedan {n} uniones por cumplir, marcadas con «!».',
      link_todo: 'unión por cumplir', off: 'sin tocar', fixed: 'fijo', row_a: 'Fila {n}: {a} de {b}', col_a: 'Columna {n}: {a} de {b}', link_a: 'unido a fila {r}, columna {c}: {t}',
      e_day_over: 'Esta veta del día ya pasó: te espera una nueva.', e_not_solved: 'La cuadrícula aún no es estable.' },
    it: { title: 'Risonanza dei filoni', line: 'Distribuisci l\'energia dei cristalli. Senza cronometro, al tuo ritmo.', day_open: 'filone del giorno da risolvere', day_done: 'filone del giorno risolto', daily: 'Filone del giorno',
      win: 'Filone stabilizzato!', same: 'stessa energia', two: 'insieme fanno 2', r1: 'Tocca un cristallo per cambiarne l\'energia: 0, 1, 2 e di nuovo 0.', r2: 'Alla fine di ogni riga e colonna: il tuo totale / il totale da raggiungere.',
      r3: 'Un segno tra due cristalli li collega.', r4: 'Un cristallo senza numero vale 0. Un cristallo con un chiodo è fisso.', c1: 'Tocca un cristallo per cambiarne l\'energia.',
      c2: 'La riga centrale deve fare 6: quale energia per ognuno dei suoi cristalli?', c3: '«=»: stessa energia. «Σ2»: insieme fanno 2. Completa le altre righe.',
      h_row: 'Guarda la riga {n}: il cristallo cerchiato ha una sola energia possibile.', h_col: 'Guarda la colonna {n}: il cristallo cerchiato ha una sola energia possibile.',
      h_link: 'Guarda il legame che tocca il cristallo cerchiato: va bene una sola energia.', h_wrong: 'Il cristallo cerchiato non ha l\'energia giusta.', h_none: 'Tutto quello che hai messo è giusto.',
      left_same: 'Tutte le somme sono giuste! Resta 1 legame da rispettare: i due cristalli uniti da «=» devono avere la stessa energia.',
      left_two: 'Tutte le somme sono giuste! Resta 1 legame da rispettare: i due cristalli uniti da «Σ2» devono fare 2 insieme.', left_many: 'Tutte le somme sono giuste! Restano {n} legami da rispettare, segnati con «!».',
      link_todo: 'legame da rispettare', off: 'non ancora toccato', fixed: 'fisso', row_a: 'Riga {n}: {a} su {b}', col_a: 'Colonna {n}: {a} su {b}', link_a: 'collegato a riga {r}, colonna {c}: {t}',
      e_day_over: 'Questo filone del giorno è finito: te ne aspetta uno nuovo.', e_not_solved: 'La griglia non è ancora stabile.' },
  });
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

  /** Pose ou change une énergie ; un cristal fixé ne bouge pas. */
  function tap(g, i, cx) { if (cx.busy() || g.p.givens.some(x => x[0] === i)) return; g.undo.push(g.cells.slice()); g.cells[i] = nextState(g.cells[i]); cx.moved(); }
  function board(ui, g, cx) {
    const p = g.p, n = p.size, given = new Set(p.givens.map(x => x[0])), refs = Object.assign(g.refs, { cells: [], rows: [], cols: [], links: [] });
    const board = ui.el('div', `fil-board is-${n}${cx.won ? ' is-won' : ''}`); board.style.setProperty('--n', n); board.setAttribute('role', 'group'); board.setAttribute('aria-label', tr('title'));
    for (let i = 0; i < n * n; i++) {
      const c = ui.btn(`fil-cell${given.has(i) ? ' is-given' : ''}`, null, () => tap(g, i, cx), i ? `c${i}` : 'main'), img = ui.el('img'), num = ui.el('b'); img.alt = ''; img.draggable = false; c.append(img, num); c.style.setProperty('--d', `${(i % n + Math.floor(i / n)) * 60}ms`);
      if (given.has(i) || cx.won) c.setAttribute('aria-disabled', 'true');
      c.addEventListener('keydown', e => { const to = { ArrowRight: i % n < n - 1 ? i + 1 : i, ArrowLeft: i % n ? i - 1 : i, ArrowDown: i + n < n * n ? i + n : i, ArrowUp: i >= n ? i - n : i }[e.key]; if (to !== undefined) { e.preventDefault(); refs.cells[to].c.focus(); } });
      refs.cells.push({ c, img, num }); board.appendChild(c);
      if (i % n === n - 1) { const x = ui.el('span', 'fil-sum'); refs.rows.push(x); board.appendChild(x); }
    }
    for (let i = 0; i < n; i++) { const x = ui.el('span', 'fil-sum is-col'); refs.cols.push(x); board.appendChild(x); }
    p.links.forEach(([a, z, t]) => { const x = ui.el('span', `fil-link is-${t} ${z === a + 1 ? 'is-h' : 'is-v'}`, SIGN[t]); x.setAttribute('aria-hidden', 'true'); refs.links.push(x); refs.cells[a].c.appendChild(x); });
    ui.body.appendChild(board);
  }
  function under(ui, g) {
    const { p, refs } = g, key = ui.el('p', 'fil-key'); for (const t of ['same', 'two']) if (p.links.some(l => l[2] === t)) { const k = ui.el('span'); k.append(ui.el('i', `fil-link is-${t}`, SIGN[t]), ` ${tr(t)}`); key.appendChild(k); } ui.body.appendChild(key); refs.key = key;
    refs.left = ui.el('p', 'fil-left'); refs.left.setAttribute('role', 'status'); ui.body.appendChild(refs.left);   // sous la grille : les cristaux ne bougent pas sous le doigt
  }
  /** Le premier niveau s'apprend en jouant : une phrase à la fois, selon ce qui est déjà posé. */
  function coach(g) {
    if (g.sheet.slot !== 'n1' || g.sheet.solved) return '';
    return g.cells.every(x => x === '.' ) ? tr('c1') : !check(g.p, g.cells).rows[1].ok ? tr('c2') : tr('c3');
  }
  function paint(g, cx) {
    const { p, cells, refs, hint } = g, n = p.size, st = check(p, cells), given = new Set(p.givens.map(x => x[0])), left = cx.won ? [] : linksLeft(p, st);
    cells.forEach((ch, i) => {
      const { c, img, num } = refs.cells[i], v = val(ch), at = rc(i, n), src = `${IMG}${STATES[v]}.webp`; if (!img.src.endsWith(src)) img.src = src;
      num.textContent = ch === '.' && !cx.won ? '' : String(v); c.classList.toggle('is-off', ch === '.' && !cx.won); c.classList.toggle('is-hint', !!hint && hint.cell === i);
      const linked = p.links.flatMap(([a, b, t], k) => (a === i || b === i ? [tr('link_a', { ...rc(a === i ? b : a, n), t: tr(t) }) + (left.includes(k) ? ` (${tr('link_todo')})` : '')] : []));
      c.setAttribute('aria-label', [tr('cell', at), ch === '.' ? tr('off') : String(v), given.has(i) ? tr('fixed') : '', ...linked].filter(Boolean).join(', '));
    });
    const total = (x, l, k, i) => { x.textContent = ''; const b = document.createElement('b'); b.textContent = String(l.want); x.append(`${l.sum}/`, b); if (l.ok || l.bad) { const m = document.createElement('i'); m.textContent = l.ok ? '✓' : '!'; x.appendChild(m); }
      x.className = `fil-sum${k === 'col' ? ' is-col' : ''}${l.ok ? ' is-ok' : l.bad ? ' is-bad' : ''}${hint && hint.kind === k && hint.index === i ? ' is-hint' : ''}`; x.setAttribute('role', 'img'); x.setAttribute('aria-label', tr(`${k}_a`, { n: i + 1, a: l.sum, b: l.want })); };
    st.rows.forEach((l, i) => total(refs.rows[i], l, 'row', i)); st.cols.forEach((l, i) => total(refs.cols[i], l, 'col', i));
    st.links.forEach((l, i) => { const x = refs.links[i]; x.classList.toggle('is-ok', l.ok); x.classList.toggle('is-bad', l.bad); x.classList.toggle('is-hint', !!hint && hint.kind === 'link' && hint.index === i); x.classList.toggle('is-left', left.includes(i)); x.textContent = `${SIGN[p.links[i][2]]}${l.bad || left.includes(i) ? '!' : ''}`; });
    if (refs.left) {   // la phrase du premier niveau garde sa place, invisible, pendant le conseil
      refs.left.textContent = !left.length ? '' : left.length > 1 ? tr('left_many', { n: left.length }) : tr(`left_${p.links[left[0]][2]}`);
      refs.key.hidden = left.length === 1; refs.note.classList.toggle('is-quiet', !!left.length && !g.note);
    }
  }

  const game = L.create({ id: 'filons-modal', api: API, title: () => tr('title'), tr, txt: TXT, dayPic: `${IMG}eclat.webp`, rules: ['r1', 'r2', 'r3', 'r4'], board, under, paint, coach,
    solved: g => check(g.p, g.cells).solved, fresh: g => { const given = new Map(g.p.givens); return g.cells.map((_, i) => (given.has(i) ? String(given.get(i)) : '.')); },
    hint: h => (h.kind === 'none' ? tr('h_none') : `${h.wrong ? `${tr('h_wrong')} ` : ''}${tr(`h_${h.kind}`, { n: h.index + 1 })}`) });
  if (typeof DigChallenges !== 'undefined') DigChallenges.add('filons', { title: () => tr('title'), line: () => tr('line'), image: `${IMG}filons.webp`, open: game.open, close: game.close, status: m => L.summary(tr, m) });
  return { open: game.open, close: game.close, check, linksLeft, nextState, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigFilons;
