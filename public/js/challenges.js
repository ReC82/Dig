/**
 * challenges.js — page « Épreuves » (#159) : les mini-jeux ouverts à ce compte, et rien d'autre. Une entrée compacte sous le bloc de l'écran Dig.
 *
 * Chaque épreuve s'inscrit une fois : DigChallenges.add(id, { title, line, image, status(mode), open(done), close?, onAccount?, mark? }). Toute autre entrée du jeu (salles
 * enfouies #249) appelle `DigChallenges.play(id)` : même écran, même progression. La liste vient du serveur (GET /api/challenges).
 */
const DigChallenges = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Épreuves', open: 'Ouvrir les épreuves', none: 'Aucune épreuve disponible pour le moment.' },
    en: { title: 'Challenges', open: 'Open the challenges', none: 'No challenge available right now.' },
    nl: { title: 'Proeven', open: 'Open de proeven', none: 'Er is nu geen proef beschikbaar.' },
    es: { title: 'Pruebas', open: 'Abrir las pruebas', none: 'No hay ninguna prueba disponible ahora.' },
    it: { title: 'Prove', open: 'Apri le prove', none: 'Nessuna prova disponibile al momento.' },
  };
  const tr = Q.translator(TXT), games = new Map();
  let api = null, account = null, modes = [], seq = 0;

  const add = (id, game) => { games.set(id, game); };
  const ready = list => (Array.isArray(list) ? list.filter(m => games.has(m.id)) : []);
  const win = Q.create({ id: 'challenges-modal', api: '/api/challenges', title: () => tr('title'), draw });
  function draw(ui) {
    const list = ready(ui.data.modes);
    if (typeof DigRooms !== 'undefined') { DigRooms.take(ui.data.rooms); DigRooms.section(ui, refresh); }   // #249 : portes à dégager, salles découvertes
    if (!list.length) { ui.body.appendChild(ui.el('p', 'wc-note', tr('none'))); return; }
    list.forEach((m, i) => {
      const g = games.get(m.id), b = ui.btn('ch-card', null, () => g.open(refresh), i ? `m:${m.id}` : 'main'), t = ui.el('span', 'ch-txt'), pic = ui.el('img', 'ch-pic');
      if (g.mark) g.mark(b);   // point « nouveau » (#164)
      pic.alt = ''; pic.src = g.image;
      t.append(ui.el('b', null, g.title()), ui.el('span', null, g.line()), ui.el('small', null, g.status(m)));
      if (m.plays && typeof DigPlays !== 'undefined') t.appendChild(ui.el('small', `pl-chip${m.plays.freeLeft ? ' is-free' : ''}`, `🎟 ${DigPlays.price(m.plays)}`));   // #260 : prochaine partie
      b.append(pic, t); ui.body.appendChild(b);
    });
    if (typeof DigDiscover !== 'undefined') DigDiscover.render();
  }
  const refresh = () => { if (win.isOpen()) { win.close(); open(); } };   // résumé relu au retour d'une épreuve
  function open() {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('dig:challenges');   // #164
    win.open(() => { const b = button(); if (b && !b.hidden) b.focus({ preventScroll: true }); });
  }
  /** Liste relue ailleurs (Quotidien, #267) : même registre, même bouton. */
  function take(list) { seq++; modes = ready(list); render(); }
  /** Ouvre directement une épreuve disponible ; false si elle ne l'est pas pour ce compte. */
  function play(id, done) { if (!modes.some(m => m.id === id)) return false; games.get(id).open(done); return true; }

  /** Épreuve ouverte à ce compte (#246 : raccourci depuis les duels). */
  const has = id => modes.some(m => m.id === id);

  /** Titre, phrase et image d'une épreuve (#249 : salle qui y mène). */
  const game = id => games.get(id) || null;

  const button = () => (typeof document === 'undefined' ? null : document.getElementById('btn-challenges'));
  function render() {
    const b = button(); if (!b) return;
    b.hidden = !modes.length;
    b.querySelector('.ch-entry-l').textContent = tr('title'); b.setAttribute('aria-label', tr('open')); b.title = tr('open');
    if (modes.length && typeof DigDiscover !== 'undefined') DigDiscover.render();
  }
  async function load() {
    const mine = ++seq; let r = null;
    if (account && api) { try { r = await api('GET', '/api/challenges'); } catch (_) { r = null; } }
    if (mine !== seq) return;
    modes = r && r.ok ? ready(r.data.modes) : []; render();
    if (r && r.ok && typeof DigRooms !== 'undefined') DigRooms.take(r.data.rooms);   // #249
  }
  function onAccount(a) { account = a; if (!a) { modes = []; win.close(); for (const g of games.values()) if (g.close) g.close(); } for (const g of games.values()) if (g.onAccount) g.onAccount(a); render(); load(); }
  function init(d) {
    api = d.api; const b = button(); if (b) b.addEventListener('click', e => { e.stopPropagation(); open(); });
    if (typeof I18n !== 'undefined' && I18n.onLangChange) I18n.onLangChange(render);
  }
  return { init, onAccount, add, open, play, take, has, game, close: win.close, isOpen: win.isOpen, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigChallenges;
