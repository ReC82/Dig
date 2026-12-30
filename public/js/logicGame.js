/**
 * logicGame.js — coquille commune des jeux de réflexion des Épreuves (#159, #251) : liste des niveaux, grille du jour, enregistrement au fil des coups, indice,
 * vérification par le serveur, victoire. Fenêtre et focus : quickTrial.js. Styles : challenges.css (.fil-*).
 *
 * Un jeu fournit ses textes et son plateau ; l'état d'une partie est une liste de caractères (`g.cells`), gardée par le serveur. Le navigateur ne connaît que les
 * indices : quand tout concorde à l'écran, il demande au serveur de vérifier. `TRY` : même écran pour l'essai isolé, sans brouillon ni gain réel.
 */
const DigLogicGame = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const P = typeof DigPlays !== 'undefined' ? DigPlays : require('./plays');   // droit d'entrée (#260)
  const COMMON = {
    fr: { status: '{a} / {b} niveaux', level: 'Niveau {n}', play: 'Jouer', go_on: 'Continuer', again: 'Rejouer', locked: 'Termine le niveau {n}', done: 'Résolu', left: 'Nouvelle grille dans {t}', got: 'Déjà gagné', hint: 'Indice',
      undo: 'Annuler', restart: 'Recommencer', rules: 'Règles', next: 'Niveau suivant', back: 'Retour', win_again: 'Encore réussi ! La récompense avait déjà été versée.', gain: 'Ajouté à ton inventaire', cell: 'Ligne {r}, colonne {c}',
      rune: 'Rune : {s}', stale: 'Grille reprise là où tu l\'avais laissée sur ton autre appareil.', no_net: 'Pas de réseau : réessaie.', net: 'Pas de réseau : ta grille s\'enregistrera au prochain coup.',
      e_locked: 'Termine d\'abord le niveau précédent.', e_preview_off: 'Cette épreuve est fermée pour le moment.' },
    en: { status: '{a} / {b} levels', level: 'Level {n}', play: 'Play', go_on: 'Continue', again: 'Play again', locked: 'Finish level {n}', done: 'Solved', left: 'New grid in {t}', got: 'Already won', hint: 'Hint', undo: 'Undo',
      restart: 'Restart', rules: 'Rules', next: 'Next level', back: 'Back', win_again: 'Solved again! The reward had already been paid.', gain: 'Added to your inventory', cell: 'Row {r}, column {c}', rune: 'Rune: {s}',
      stale: 'Grid resumed where you left it on your other device.', no_net: 'No connection: try again.', net: 'No connection: your grid will be saved on your next move.', e_locked: 'Finish the previous level first.',
      e_preview_off: 'This challenge is closed for now.' },
    nl: { status: '{a} / {b} niveaus', level: 'Niveau {n}', play: 'Spelen', go_on: 'Verder', again: 'Opnieuw spelen', locked: 'Voltooi niveau {n}', done: 'Opgelost', left: 'Nieuw rooster over {t}', got: 'Al gewonnen', hint: 'Tip',
      undo: 'Ongedaan', restart: 'Opnieuw', rules: 'Regels', next: 'Volgend niveau', back: 'Terug', win_again: 'Weer gelukt! De beloning was al gegeven.', gain: 'Toegevoegd aan je inventaris', cell: 'Rij {r}, kolom {c}', rune: 'Rune: {s}',
      stale: 'Rooster hervat waar je op je andere apparaat was gebleven.', no_net: 'Geen verbinding: probeer opnieuw.', net: 'Geen verbinding: je rooster wordt bij je volgende zet bewaard.', e_locked: 'Voltooi eerst het vorige niveau.',
      e_preview_off: 'Deze proef is voorlopig gesloten.' },
    es: { status: '{a} / {b} niveles', level: 'Nivel {n}', play: 'Jugar', go_on: 'Continuar', again: 'Volver a jugar', locked: 'Termina el nivel {n}', done: 'Resuelto', left: 'Nueva cuadrícula en {t}', got: 'Ya ganado', hint: 'Pista',
      undo: 'Deshacer', restart: 'Reiniciar', rules: 'Reglas', next: 'Nivel siguiente', back: 'Volver', win_again: '¡Otra vez resuelto! La recompensa ya se había entregado.', gain: 'Añadido a tu inventario', cell: 'Fila {r}, columna {c}',
      rune: 'Runa: {s}', stale: 'Cuadrícula retomada donde la dejaste en tu otro dispositivo.', no_net: 'Sin conexión: inténtalo de nuevo.', net: 'Sin conexión: tu cuadrícula se guardará en la próxima jugada.',
      e_locked: 'Termina antes el nivel anterior.', e_preview_off: 'Esta prueba está cerrada por ahora.' },
    it: { status: '{a} / {b} livelli', level: 'Livello {n}', play: 'Gioca', go_on: 'Continua', again: 'Rigioca', locked: 'Completa il livello {n}', done: 'Risolto', left: 'Nuova griglia tra {t}', got: 'Già vinto', hint: 'Indizio',
      undo: 'Annulla', restart: 'Ricomincia', rules: 'Regole', next: 'Livello successivo', back: 'Indietro', win_again: 'Risolto di nuovo! La ricompensa era già stata data.', gain: 'Aggiunto al tuo inventario',
      cell: 'Riga {r}, colonna {c}', rune: 'Runa: {s}', stale: 'Griglia ripresa da dove l\'avevi lasciata sull\'altro dispositivo.', no_net: 'Nessuna connessione: riprova.',
      net: 'Nessuna connessione: la griglia sarà salvata alla prossima mossa.', e_locked: 'Completa prima il livello precedente.', e_preview_off: 'Questa prova è chiusa per ora.' },
  };
  /** Textes d'un jeu, complétés par les textes communs. */
  const texts = own => Object.fromEntries(Object.keys(COMMON).map(l => [l, { ...COMMON[l], ...own[l] }]));

  /**
   * @param {{ id, api, title: () => string, tr, txt, dayPic, rules: string[], board: (ui, g, cx) => void, under?: (ui, g, cx) => void, paint: (g, cx) => void,
   *   coach: (g) => string, hint: (h, g) => string, solved: (g) => boolean, fresh: (g) => string[], step?: (g) => string[]|null, trial?: boolean, more?: (ui) => void }} def
   * `fresh` : état remis à zéro ; `step` : un pas en arrière (sans lui, chaque coup est défait dans l'ordre). `cx` : { won, moved(ui), busy(), say(texte) }.
   */
  function create(def) {
    const { api: API, tr, txt: TXT } = def;
    let asked = null;   // grille choisie, en attente de confirmation (#260)
    let slot = null, g = null, won = null, saving = null, timer = null, onDone = null, changed = false;   // g : grille à l'écran { sheet, p, cells, undo, note, hint, refs }
    const post = (kind, body) => _apiFetch('POST', `${API}/${kind}`, body), errorText = code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : P.errorText(code));
    const win = Q.create({ id: def.id, api: API, title: def.title, draw, back, read: d => d.view || (d.levels ? d : d.trial || null), errorText,
      send: async (kind, body) => { const r = await (kind === 'start' ? P.send(API, body) : post(kind, body)); if (kind === 'start' && r && r.ok) { slot = body.slot; asked = null; g = null; won = null; changed = true; } if (kind === 'solve' && r && r.ok) { won = r.data.result || r.data; changed = true; } return r; } });
    function open(done) { asked = null; slot = null; g = null; won = null; changed = false; onDone = done || null; win.open(() => { flush(); slot = null; g = null; if (changed && onDone) onDone(); }); }
    function back() { if (asked) { asked = null; win.redraw(); return true; } if (!slot) return false; flush(); slot = null; g = null; won = null; win.redraw(); return true; }
    const sheetOf = (v, k = slot) => [v.daily, v.eve, ...v.levels].find(s => s && s.slot === k);
    const going = (v, s) => (v.plays ? s.playing : s.started);   // partie en cours sur cette grille
    const cx = { get won() { return won; }, busy: () => !!(won || !g || g.busy), moved, say: text => { if (g) { g.note = text; paint(); } } };

    // ── Enregistrement au fil des coups : un envoi à la fois, le dernier état gagne ──
    function later() { clearTimeout(timer); timer = setTimeout(() => flush(), 700); }
    function flush(mine = g) {
      clearTimeout(timer); timer = null;
      if (def.trial || !mine || !mine.dirty || saving) return saving;
      mine.dirty = false;
      saving = (async () => {
        const s = mine.sheet, sent = mine.cells.join(''); let r = null; s.cells = sent;   // rouvrir la grille pendant l'envoi montre le dernier coup
        try { r = await post('save', { slot: s.slot, cells: sent, rev: s.rev }); } catch (_) { r = null; }
        saving = null;
        if (r && r.ok) { s.rev = r.data.rev; s.cells = r.data.cells; s.started = true; changed = true; }
        else if (r && r.status === 409 && r.data && r.data.code === 'stale') {   // un autre appareil est allé plus loin : on repart de sa grille
          s.rev = r.data.rev; s.cells = r.data.cells; mine.cells = [...r.data.cells]; mine.undo = []; mine.hint = null; mine.dirty = false; mine.note = tr('stale'); if (g === mine) paint();
          return;
        } else if (r && r.data && r.data.code) say(mine, errorText(r.data.code) || r.data.error);
        else { mine.dirty = true; say(mine, tr('net')); return; }
        if (mine.dirty) flush(mine);
      })();
      return saving;
    }
    function say(x, text) { x.note = text; if (g === x && x.refs) x.refs.note.textContent = text || def.coach(x); }

    // ── Écrans ──
    function draw(ui) {
      const v = ui.data, a = asked && sheetOf(v, asked);
      if (a && v.plays && !a.playing) { drawAsk(ui, v, a); return; }
      asked = null;
      if (slot && (won || sheetOf(v))) { drawGrid(ui, sheetOf(v) || g.sheet); return; }
      slot = null; drawList(ui, v);
    }
    function prizes(ui, reward) {
      const ul = ui.el('ul', 'fil-prizes');
      for (const [k, q] of Object.entries(reward)) { const li = ui.el('li'); li.append(ui.icon(k), ui.el('b', null, `×${ui.num(q)}`), ui.el('span', 'sr-only', ui.name(k))); ul.appendChild(li); }
      return ul;
    }
    /** Ouvre une grille : partie en cours reprise aussitôt, sinon la confirmation d'une nouvelle partie. */
    function enter(s, v) { won = null; g = null; if (v.plays && !s.playing) { asked = s.slot; slot = null; } else slot = s.slot; win.redraw(); }
    function drawAsk(ui, v, s) {
      const head = ui.el('div', 'fil-day-top'), t = ui.el('span', 'fil-row-t'); t.append(ui.el('b', null, s.n ? tr('level', { n: s.n }) : tr('daily')), ui.el('small', null, size(s.size))); head.appendChild(t); if (!s.solved) head.appendChild(prizes(ui, s.reward));
      P.ask(ui, v.plays, { head, got: s.solved, resumable: true, yes: p => ui.act('start', { slot: s.slot, quote: p.quote }), no: back });
    }
    const size = n => `${n} × ${n}`;
    function drawList(ui, v) {
      const next = v.levels.find(l => l.unlocked && !l.solved), today = P.line(ui, v.plays); if (today) ui.body.appendChild(today);
      if (v.eve) { const b = ui.btn('fil-row is-open', null, () => enter(v.eve, v), 'eve'), t = ui.el('span', 'fil-row-t'); t.append(ui.el('b', null, tr('daily')), ui.el('small', null, `${v.eve.day.split('-').reverse().slice(0, 2).join('/')} · ${tr('go_on')}`)); b.append(ui.el('span', 'fil-n', '☀'), t, prizes(ui, v.eve.reward), ui.el('span', 'fil-end', '›')); ui.body.appendChild(b); }
      if (v.daily) {
        const d = v.daily, c = ui.el('section', 'wc-card fil-day'), top = ui.el('div', 'fil-day-top'), t = ui.el('span', 'fil-row-t'), pic = ui.el('img');
        pic.alt = ''; pic.src = def.dayPic; t.append(ui.el('b', null, tr('daily')), ui.el('small', null, d.solved ? `✓ ${tr('done')} · ${tr('left', { t: ui.dur(d.leftMs) })}` : size(d.size)));
        top.append(pic, t); if (!d.solved) top.appendChild(prizes(ui, d.reward));
        c.append(top, ui.btn(`btn ${d.solved ? 'btn-secondary' : 'btn-primary'} wc-go`, tr(going(v, d) ? 'go_on' : d.solved ? 'again' : 'play') + (going(v, d) ? '' : P.tag(v.plays)), () => enter(d, v), next ? 'daily' : 'main')); ui.body.appendChild(c);
      }
      const ol = ui.el('ol', 'fil-levels');
      for (const l of v.levels) {
        const li = ui.el('li'), b = ui.btn(`fil-row${l.solved ? ' is-done' : l.unlocked ? ' is-open' : ' is-locked'}`, null, () => enter(l, v), l === next ? 'main' : `l:${l.slot}`), n = ui.el('span', 'fil-n', String(l.n)), t = ui.el('span', 'fil-row-t');
        t.append(ui.el('b', null, tr('level', { n: l.n })), ui.el('small', null, `${size(l.size)}${l.unlocked && going(v, l) && (v.plays || !l.solved) ? ` · ${tr('go_on')}` : l.solved ? ` · ${tr('done')}` : ''}`)); if (!l.unlocked) b.title = tr('locked', { n: l.n - 1 });
        const end = ui.el('span', 'fil-end', l.solved ? '✓' : l.unlocked ? '›' : '🔒'); end.setAttribute('aria-hidden', 'true');
        b.append(n, t); if (!l.solved) b.appendChild(prizes(ui, l.reward)); b.appendChild(end); if (!l.unlocked) b.appendChild(ui.el('span', 'sr-only', tr('locked', { n: l.n - 1 }))); b.disabled = !l.unlocked; li.appendChild(b); ol.appendChild(li);
      }
      ui.body.appendChild(ol); rules(ui, false); if (def.more) def.more(ui);
    }
    function rules(ui, opened) {
      const d = ui.el('details', 'wc-help'), ul = ui.el('ul', 'fil-rules'); d.open = opened; d.append(ui.el('summary', null, `ⓘ ${tr('rules')}`));
      for (const k of def.rules) ul.appendChild(ui.el('li', null, tr(k))); for (const x of P.rules(ui.data.plays)) ul.appendChild(ui.el('li', null, x)); d.appendChild(ul); ui.body.appendChild(d);
    }

    function drawGrid(ui, s) {
      if (!g) g = { sheet: s, p: s.grid, cells: [...s.cells], undo: [], note: null, hint: null, dirty: false };
      if (g.sheet !== s && !won) g.sheet = s;   // vue relue : même grille, nouveau numéro de version
      const refs = g.refs = {}; g.ui = ui;
      const bar = ui.el('div', 'fil-bar'), b = ui.btn('sl-back', `‹ ${tr('back')}`, back, 'back'); b.dataset.navBack = ''; bar.append(b, ui.el('b', null, s.n ? tr('level', { n: s.n }) : tr('daily'))); ui.body.appendChild(bar);
      refs.note = ui.el('p', 'fil-note'); refs.note.setAttribute('role', 'status'); ui.body.appendChild(refs.note);
      def.board(ui, g, cx);
      if (won) drawWin(ui, s); else {
        if (def.under) def.under(ui, g, cx);
        const acts = ui.el('div', 'fil-acts'); refs.undo = ui.btn('btn btn-secondary', tr('undo'), undo, 'undo'); refs.restart = ui.btn('btn btn-secondary', tr('restart'), restart, 'restart');
        acts.append(refs.undo, refs.restart, ui.btn('btn btn-secondary', tr('hint'), ask, 'hint')); ui.body.appendChild(acts); rules(ui, false);
      }
      paint();
    }
    function paint() {
      if (!g || !g.refs) return;
      const refs = g.refs, zero = def.fresh(g).join('') === g.cells.join('');
      if (refs.undo) { refs.undo.disabled = def.step ? !def.step(g) : !g.undo.length; refs.restart.disabled = zero; }
      refs.note.textContent = g.note || (won ? '' : def.coach(g)); refs.note.classList.toggle('is-empty', !refs.note.textContent);
      def.paint(g, cx);
    }
    function moved() {
      g.note = null; g.hint = null; g.dirty = true; paint();
      if (def.solved(g)) finish(g.ui); else later();
    }
    function undo() { if (g.busy) return; const to = def.step ? def.step(g) : g.undo.pop(); if (to) { g.cells = to; moved(); } }
    function restart() { if (g.busy) return; g.undo.push(g.cells.slice()); g.cells = def.fresh(g); moved(); }
    async function ask() {
      const mine = g; let r = null;
      try { r = await post('hint', { slot: mine.sheet.slot, cells: mine.cells.join(''), ...(def.trial ? { requestId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}` } : {}) }); } catch (_) { r = null; }
      if (g !== mine || won) return;
      const h = r && r.ok ? (r.data.result || r.data).hint : null;
      mine.hint = h && h.kind !== 'none' ? h : null;
      mine.note = !h ? ((r && r.data && errorText(r.data.code)) || tr('no_net')) : def.hint(h, mine);
      paint();
    }
    /** Tout concorde : l'envoi en cours se termine, puis le serveur vérifie et verse la récompense une seule fois. */
    async function finish(ui) {
      const mine = g; mine.busy = true; clearTimeout(timer); if (saving) await saving;
      if (g !== mine) return;
      if (!def.solved(mine)) { mine.busy = false; return; }   // grille d'un autre appareil reprise entre-temps
      mine.dirty = false; const r = await ui.act('solve', { slot: mine.sheet.slot, cells: mine.cells.join('') }); mine.busy = false;
      if (!won && g === mine && !(r && r.data && r.data.code)) { mine.dirty = true; mine.note = tr('net'); paint(); }
    }
    function drawWin(ui, s) {
      const c = ui.el('section', 'wc-card fil-win'), h = ui.el('h3', null, won.first ? tr('win') : tr('win_again')); c.appendChild(h); c.setAttribute('role', 'status');
      if (won.reward.length) {
        const ul = ui.el('ul', 'fil-gains'); for (const x of won.reward) { const li = ui.el('li'); li.append(ui.icon(x.item), ui.el('b', null, `+${ui.num(x.qty)}`), ui.el('span', null, x.rune ? tr('rune', { s: ui.name(x.item) }) : ui.name(x.item))); ul.appendChild(li); }
        c.append(ul, ui.el('p', 'fyd-note', tr(def.trial ? 'sim' : 'gain')));
      }
      const v = ui.data, next = s.n ? v.levels.find(l => l.n === s.n + 1 && l.unlocked) : null, row = ui.el('div', `fyd-row${next ? '' : ' is-one'}`);
      row.appendChild(ui.btn(`btn ${next ? 'btn-secondary' : 'btn-primary'}`, tr('back'), back, next ? 'list' : 'win')); if (next) row.appendChild(ui.btn('btn btn-primary', tr('next'), () => enter(next, v), 'win'));
      c.appendChild(row); ui.body.appendChild(c); setTimeout(() => { const b = ui.body && ui.body.querySelector('[data-k="win"]'); if (b) b.focus({ preventScroll: true }); }, 0);
    }

    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    return { open, close: win.close, isOpen: win.isOpen };
  }
  const summary = (tr, m) => `${tr('status', { a: m.done, b: m.total })}${m.daily ? ` · ${tr(m.daily === 'done' ? 'day_done' : 'day_open')}` : ''}`;
  return { create, texts, summary };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigLogicGame;
