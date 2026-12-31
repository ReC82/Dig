/**
 * dailyHub.js — Quotidien : onglet « Épreuves » et rappel du village dans l'onglet Jour (#267).
 *
 * Affichage seulement. Les épreuves sont celles du registre commun : « Jouer » appelle DigChallenges.play(id), donc le même écran, la même partie, le même droit
 * d'entrée et les mêmes récompenses que depuis Dig ou une salle enfouie. Le rappel du village mène aux écrans existants ; rien ne se récolte d'ici.
 * État : GET /api/daily/hub (server/dailyHub.js). Rien n'est estimé dans le navigateur.
 */
const DigDailyHub = (() => {
  'use strict';
  const TXT = {
    fr: { tab: 'Épreuves', loading: 'Chargement…', offline: 'Connexion impossible pour le moment.', retry: 'Réessayer', guest: 'Avec un compte, tu peux jouer aux épreuves et garder tes records.', join: 'Créer un compte',
      solo: 'Sans {DIGLING}', team: 'Avec un {DIGLING}', min: '{a} à {b} min', sec: '{n} s', play: 'Jouer', play_p: 'Jouer · {p}', resume: 'Reprendre', going: 'Partie en cours', free: 'Gratuit aujourd\'hui', tomorrow: 'Limite du jour atteinte · retour dans {t}', next_free: 'Gratuit à nouveau dans {t}',
      prize: 'À gagner', wave: 'Vague {n}', xp: '{n} XP', all_won: 'Tout est gagné pour le moment', see: 'Voir', free_n: '{n} parties gratuites aujourd\'hui', free_1: '1 partie gratuite aujourd\'hui',
      discover: 'Découvrir les {DIGLINGS}', mine: 'Voir mes {DIGLINGS}', egg_go: 'Voir mon œuf', inc_go: 'Aller à l\'incubateur', collect: 'Voir le retour',
      n_goal: 'Il te faut un {DIGLING}. Un œuf t\'attend à {d} m de profondeur, à faire éclore dans ton village.', n_none: 'Il te faut un {DIGLING} : trouve un œuf, puis fais-le éclore dans ton village.', n_egg: 'Tu as déjà un œuf : fais-le éclore dans l\'incubateur de ton village.', n_run: 'Ton premier {DIGLING} grandit dans l\'incubateur.', n_ready: 'Ton œuf est prêt à éclore !',
      t_away: 'Ton {DIGLING} est en sortie · retour dans {t}', t_back: 'Ton {DIGLING} est rentré : récupère son butin pour jouer.', t_camp: 'Ton {DIGLING} s\'entraîne encore {t}', t_sick: 'Ton {DIGLING} est malade encore {t}', t_tired: 'Ton {DIGLING} se repose encore {t}', t_fighting: 'Ton {DIGLING} est déjà en combat',
      v_title: 'Au village', v_trips: 'Retour de sortie', v_place: 'Lieu découvert', v_egg: 'Œuf prêt', v_crop: 'Récolte prête', v_craft: 'Fabrication prête', v_training: 'Entraînement fini' },
    en: { tab: 'Challenges', loading: 'Loading…', offline: 'Can’t connect right now.', retry: 'Try again', guest: 'With an account, you can play the challenges and keep your records.', join: 'Create an account',
      solo: 'No {DIGLING} needed', team: 'With a {DIGLING}', min: '{a} to {b} min', sec: '{n} s', play: 'Play', play_p: 'Play · {p}', resume: 'Resume', going: 'Game in progress', free: 'Free today', tomorrow: 'Daily limit reached · back in {t}', next_free: 'Free again in {t}',
      prize: 'To win', wave: 'Wave {n}', xp: '{n} XP', all_won: 'Everything won for now', see: 'View', free_n: '{n} free games today', free_1: '1 free game today',
      discover: 'Discover the {DIGLINGS}', mine: 'See my {DIGLINGS}', egg_go: 'See my egg', inc_go: 'Go to the incubator', collect: 'See the return',
      n_goal: 'You need a {DIGLING}. An egg awaits you {d} m deep, to hatch in your village.', n_none: 'You need a {DIGLING}: find an egg, then hatch it in your village.', n_egg: 'You already have an egg: hatch it in your village incubator.', n_run: 'Your first {DIGLING} is growing in the incubator.', n_ready: 'Your egg is ready to hatch!',
      t_away: 'Your {DIGLING} is out · back in {t}', t_back: 'Your {DIGLING} is back: collect its loot to play.', t_camp: 'Your {DIGLING} is training for {t} more', t_sick: 'Your {DIGLING} is sick for {t} more', t_tired: 'Your {DIGLING} is resting for {t} more', t_fighting: 'Your {DIGLING} is already in a fight',
      v_title: 'In the village', v_trips: 'Back from a trip', v_place: 'Place discovered', v_egg: 'Egg ready', v_crop: 'Harvest ready', v_craft: 'Crafting ready', v_training: 'Training done' },
    nl: { tab: 'Proeven', loading: 'Laden…', offline: 'Geen verbinding op dit moment.', retry: 'Opnieuw', guest: 'Met een account speel je de proeven en bewaar je je records.', join: 'Account aanmaken',
      solo: 'Zonder {DIGLING}', team: 'Met een {DIGLING}', min: '{a} tot {b} min', sec: '{n} s', play: 'Spelen', play_p: 'Spelen · {p}', resume: 'Hervatten', going: 'Spel bezig', free: 'Vandaag gratis', tomorrow: 'Daglimiet bereikt · weer over {t}', next_free: 'Weer gratis over {t}',
      prize: 'Te winnen', wave: 'Golf {n}', xp: '{n} XP', all_won: 'Alles gewonnen voorlopig', see: 'Bekijken', free_n: 'Vandaag {n} gratis spellen', free_1: 'Vandaag 1 gratis spel',
      discover: 'Ontdek de {DIGLINGS}', mine: 'Mijn {DIGLINGS} bekijken', egg_go: 'Mijn ei bekijken', inc_go: 'Naar de broedmachine', collect: 'Terugkeer bekijken',
      n_goal: 'Je hebt een {DIGLING} nodig. Op {d} m diepte wacht een ei, dat je in je dorp laat uitkomen.', n_none: 'Je hebt een {DIGLING} nodig: vind een ei en laat het uitkomen in je dorp.', n_egg: 'Je hebt al een ei: laat het uitkomen in de broedmachine van je dorp.', n_run: 'Je eerste {DIGLING} groeit in de broedmachine.', n_ready: 'Je ei is klaar om uit te komen!',
      t_away: 'Je {DIGLING} is op pad · terug over {t}', t_back: 'Je {DIGLING} is terug: haal de buit op om te spelen.', t_camp: 'Je {DIGLING} traint nog {t}', t_sick: 'Je {DIGLING} is nog {t} ziek', t_tired: 'Je {DIGLING} rust nog {t}', t_fighting: 'Je {DIGLING} is al aan het vechten',
      v_title: 'In het dorp', v_trips: 'Terug van tocht', v_place: 'Plek ontdekt', v_egg: 'Ei klaar', v_crop: 'Oogst klaar', v_craft: 'Maakwerk klaar', v_training: 'Training klaar' },
    es: { tab: 'Pruebas', loading: 'Cargando…', offline: 'Sin conexión por ahora.', retry: 'Reintentar', guest: 'Con una cuenta puedes jugar a las pruebas y guardar tus récords.', join: 'Crear una cuenta',
      solo: 'Sin {DIGLING}', team: 'Con un {DIGLING}', min: 'De {a} a {b} min', sec: '{n} s', play: 'Jugar', play_p: 'Jugar · {p}', resume: 'Retomar', going: 'Partida en curso', free: 'Gratis hoy', tomorrow: 'Límite del día alcanzado · vuelve en {t}', next_free: 'Gratis de nuevo en {t}',
      prize: 'Para ganar', wave: 'Oleada {n}', xp: '{n} XP', all_won: 'Todo ganado por ahora', see: 'Ver', free_n: '{n} partidas gratis hoy', free_1: '1 partida gratis hoy',
      discover: 'Descubrir los {DIGLINGS}', mine: 'Ver mis {DIGLINGS}', egg_go: 'Ver mi huevo', inc_go: 'Ir a la incubadora', collect: 'Ver el regreso',
      n_goal: 'Necesitas un {DIGLING}. Un huevo te espera a {d} m de profundidad, para incubarlo en tu pueblo.', n_none: 'Necesitas un {DIGLING}: encuentra un huevo y haz que nazca en tu pueblo.', n_egg: 'Ya tienes un huevo: incúbalo en la incubadora de tu pueblo.', n_run: 'Tu primer {DIGLING} crece en la incubadora.', n_ready: '¡Tu huevo está listo para eclosionar!',
      t_away: 'Tu {DIGLING} está fuera · vuelve en {t}', t_back: 'Tu {DIGLING} ha vuelto: recoge su botín para jugar.', t_camp: 'Tu {DIGLING} entrena {t} más', t_sick: 'Tu {DIGLING} está enfermo {t} más', t_tired: 'Tu {DIGLING} descansa {t} más', t_fighting: 'Tu {DIGLING} ya está en combate',
      v_title: 'En el pueblo', v_trips: 'Regreso de salida', v_place: 'Lugar descubierto', v_egg: 'Huevo listo', v_crop: 'Cosecha lista', v_craft: 'Fabricación lista', v_training: 'Entreno terminado' },
    it: { tab: 'Prove', loading: 'Caricamento…', offline: 'Connessione non riuscita.', retry: 'Riprova', guest: 'Con un account puoi giocare alle prove e conservare i tuoi record.', join: 'Crea un account',
      solo: 'Senza {DIGLING}', team: 'Con un {DIGLING}', min: 'Da {a} a {b} min', sec: '{n} s', play: 'Gioca', play_p: 'Gioca · {p}', resume: 'Riprendi', going: 'Partita in corso', free: 'Gratis oggi', tomorrow: 'Limite del giorno raggiunto · torna tra {t}', next_free: 'Di nuovo gratis tra {t}',
      prize: 'In palio', wave: 'Ondata {n}', xp: '{n} XP', all_won: 'Tutto vinto per ora', see: 'Vedi', free_n: '{n} partite gratis oggi', free_1: '1 partita gratis oggi',
      discover: 'Scopri i {DIGLINGS}', mine: 'Vedi i miei {DIGLINGS}', egg_go: 'Vedi il mio uovo', inc_go: 'Vai all\'incubatrice', collect: 'Vedi il ritorno',
      n_goal: 'Ti serve un {DIGLING}. Un uovo ti aspetta a {d} m di profondità, da far schiudere nel tuo villaggio.', n_none: 'Ti serve un {DIGLING}: trova un uovo e fallo schiudere nel tuo villaggio.', n_egg: 'Hai già un uovo: fallo schiudere nell\'incubatrice del villaggio.', n_run: 'Il tuo primo {DIGLING} cresce nell\'incubatrice.', n_ready: 'Il tuo uovo è pronto a schiudersi!',
      t_away: 'Il tuo {DIGLING} è fuori · torna tra {t}', t_back: 'Il tuo {DIGLING} è tornato: raccogli il bottino per giocare.', t_camp: 'Il tuo {DIGLING} si allena ancora {t}', t_sick: 'Il tuo {DIGLING} è malato ancora {t}', t_tired: 'Il tuo {DIGLING} riposa ancora {t}', t_fighting: 'Il tuo {DIGLING} sta già combattendo',
      v_title: 'Al villaggio', v_trips: 'Ritorno da un\'uscita', v_place: 'Luogo scoperto', v_egg: 'Uovo pronto', v_crop: 'Raccolto pronto', v_craft: 'Creazione pronta', v_training: 'Allenamento finito' },
  };
  const ICONS = { trips: '🎒', place: '🗺️', egg: '🥚', crop: '🌾', craft: '🔨', training: '🎯' }, STALE_MS = 30_000, NB = '\u00a0';
  // api, account(), active() → Quotidien affiché, changed(), go(lien), register(), num(n), dur(ms)
  let _h = null, _view = null, _at = 0, _seq = 0, _failed = false, _timer = null;

  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const named = s => { try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling'); } };
  const tr = (k, v = {}) => named((TXT[lang()] || TXT.fr)[k] ?? TXT.fr[k]).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; b.addEventListener('click', fn); return b; };
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const span = ms => _h.dur(ms).replace(/ /g, NB);

  // ── Données ─────────────────────────────────────────────────────────────────────

  /** Au plus une lecture toutes les 30 s, sauf `force` (retour d'une épreuve, échéance passée). */
  async function load(force = false) {
    if (!_h) return;
    if (!_h.account()) { _view = null; return; }
    if (!force && Date.now() - _at < STALE_MS) return;
    const mine = ++_seq; let r = null; _at = Date.now();
    try { r = await _h.api('GET', '/api/daily/hub'); } catch (_) { r = null; }
    if (mine !== _seq) return;
    _failed = !(r && r.ok);
    if (!_failed) { _view = r.data; if (typeof DigChallenges !== 'undefined') DigChallenges.take(_view.modes); _arm(); }
    _h.changed();
  }
  /** Minuit à Bruxelles, Digling reposé ou rentré : une relecture à l'échéance si l'écran est ouvert, sinon à la prochaine ouverture. */
  function _arm() {
    clearTimeout(_timer);
    const due = _view.modes.flatMap(m => [m.plays && m.plays.leftMs, m.card && m.card.team && m.card.team.readyInMs]).concat(_view.climate ? _view.climate.changesInMs : []).filter(x => x > 0);
    if (due.length) _timer = setTimeout(() => { _at = 0; if (_h.active()) load(true); }, Math.min(...due) + 1500);
  }
  function onAccount() { _seq++; clearTimeout(_timer); _view = null; _at = 0; _failed = false; }

  const _list = () => (_view ? _view.modes.filter(m => typeof DigChallenges !== 'undefined' && DigChallenges.game(m.id)) : []);
  /** Onglet affiché : invité (découverte), chargement, ou au moins une épreuve ouverte à ce compte. */
  const visible = () => !_h || !_h.account() || !_view || _list().length > 0;
  /** Situation d'une épreuve, dans l'ordre où elle décide du bouton. */
  function stateOf(m) {
    const c = m.card, p = m.plays;
    if (c && c.resume) return 'resume';
    if (c && c.team && c.team.state === 'none') return 'need';
    if (p && p.price === null) return 'full';
    if (c && c.team && c.team.state !== 'ready') return 'busy';
    return 'ready';
  }
  /** Parties gratuites réellement jouables maintenant. */
  const freeGames = () => _list().filter(m => m.plays && m.plays.freeLeft && ['ready', 'resume'].includes(stateOf(m))).reduce((n, m) => n + m.plays.freeLeft, 0);
  const count = () => { const n = _h && _h.account() ? freeGames() : 0; return n ? `🎟${NB}${n}` : ''; };
  const countLabel = () => { const n = freeGames(); return n ? tr(n > 1 ? 'free_n' : 'free_1', { n: _h.num(n) }) : ''; };

  // ── Onglet Épreuves ─────────────────────────────────────────────────────────────

  const _play = id => { if (!DigChallenges.play(id, () => load(true))) load(true); };
  function _note(text, label, fn) {
    const b = el('div', 'wk-note'); b.appendChild(el('p', null, text)); if (label) b.appendChild(btn('wk-btn', label, fn)); return b;
  }
  function _icon(it) {
    const s = el('span', 'dh-ico'); s.setAttribute('aria-hidden', 'true');
    if (it.image) { const i = el('img'); i.alt = ''; i.src = it.image; s.appendChild(i); return s; }
    let b = null; try { b = Blocks.byId(it.id); } catch (_) { b = null; }
    if (!it.icon && b) { try { IconLibrary.render(s, b); } catch (_) { s.textContent = b.icon || ''; } } else s.textContent = it.icon || '';
    return s;
  }
  function _nameOf(it) { if (it.names) return loc(it.names); try { return Blocks.displayName(Blocks.byId(it.id)); } catch (_) { return it.id; } }
  function _prize(p) {
    if (!p) return el('span', 'dh-won', `✓ ${tr('all_won')}`);
    const box = el('span', 'dh-prize'), said = [...(p.xp ? [tr('xp', { n: p.xp })] : []), ...p.items.map(i => `${_nameOf(i)} ×${_h.num(i.qty)}`)];
    box.setAttribute('role', 'img'); box.setAttribute('aria-label', `${tr('prize')} : ${p.wave ? `${tr('wave', { n: p.wave })}, ` : ''}${said.join(', ')}`); box.title = said.join(' · ');
    if (p.wave) box.appendChild(el('small', null, tr('wave', { n: p.wave })));
    if (p.xp) box.appendChild(el('b', null, tr('xp', { n: p.xp })));
    for (const i of p.items) { const x = el('span', 'dh-it'); x.append(_icon(i), el('b', null, `×${_h.num(i.qty)}`)); box.appendChild(x); }
    return box;
  }
  /** Sans Digling : une phrase et la vraie voie, selon ce que le compte a déjà. */
  function _starter() {
    const s = _view.starter || {}, inc = s.incubation, V = typeof DigVillage !== 'undefined' && DigVillage.isAllowed() ? DigVillage : null;
    if (inc) return { text: tr(inc.ready ? 'n_ready' : 'n_run'), label: tr('egg_go'), run: () => (V ? V.goToBuilding(inc.buildingId) : _h.go('creatures')) };
    if (s.eggs && V) return { text: tr('n_egg'), label: tr('inc_go'), run: () => V.goTo('incubateur') };
    return { text: s.goal ? tr('n_goal', { d: _h.num(s.goal.depth) }) : tr('n_none'), label: tr('discover'), run: () => _h.go('creatures') };
  }
  function _card(m) {
    const g = DigChallenges.game(m.id), c = m.card, st = stateOf(m), p = m.plays, box = el('article', `dh-card is-${st}`), top = el('div', 'dh-top'), pic = el('img', 'dh-pic'), t = el('div', 'dh-txt'), foot = el('div', 'dh-foot');
    box.dataset.mode = m.id; pic.alt = ''; pic.src = g.image; pic.loading = 'lazy'; const h = el('h3', null, g.title()); h.id = `dh-${m.id}`; box.setAttribute('aria-labelledby', h.id);
    const tags = el('p', 'dh-tags'); if (c) tags.append(el('span', c.digling ? 'is-team' : 'is-solo', tr(c.digling ? 'team' : 'solo')), el('span', null, `⏱${NB}${c.seconds ? tr('sec', { n: c.seconds }) : tr('min', { a: c.minutes[0], b: c.minutes[1] })}`));
    let line = '', act = { label: tr('play'), run: () => _play(m.id), main: true };
    if (st === 'resume') { line = tr('going'); act.label = tr('resume'); }
    else if (st === 'need') { const s = _starter(); line = s.text; act = { label: s.label, run: s.run }; }
    else if (st === 'full') { line = tr('tomorrow', { t: span(p.leftMs) }); act = { label: tr('see'), run: act.run }; }
    else if (st === 'busy') { const k = c.team.state; line = tr(`t_${k}`, { t: span(c.team.readyInMs) }); act = k === 'back' && typeof DigTrips !== 'undefined' ? { label: tr('collect'), run: _trips, main: true } : { label: tr('mine'), run: () => _h.go('creatures') }; }
    else if (p) { line = p.price ? tr('next_free', { t: span(p.leftMs) }) : tr('free'); if (p.price) act.label = tr('play_p', { p: DigPlays.price(p) }); }
    t.append(h, tags, el('p', `dh-state is-${st}`, line || g.status(m))); top.append(pic, t);
    const go = btn(`wk-btn dh-go${act.main ? '' : ' is-second'}`, act.label, act.run, `dh:${m.id}`); go.setAttribute('aria-label', `${act.label} — ${g.title()}`);
    if (st !== 'need') foot.appendChild(_prize(c && c.prize)); foot.appendChild(go); box.append(top, foot);
    if (g.mark) g.mark(box);   // point « nouveau » de cette épreuve (#164)
    return box;
  }
  function render(host) {
    if (!host || !_h) return;
    const kept = host.contains(document.activeElement) ? document.activeElement.dataset.k : null; host.textContent = '';
    if (!_h.account()) { host.appendChild(_note(tr('guest'), tr('join'), _h.register)); return; }
    if (!_view) { host.appendChild(_failed ? _note(tr('offline'), tr('retry'), () => { _failed = false; render(host); load(true); }) : _note(tr('loading'))); return; }
    const order = { resume: 0, ready: 1, busy: 2, need: 3, full: 4 };
    for (const m of _list().map((x, i) => ({ x, i, o: order[stateOf(x)] })).sort((a, b) => a.o - b.o || a.i - b.i)) host.appendChild(_card(m.x));
    if (kept) { const b = host.querySelector(`[data-k="${kept}"]`); if (b) b.focus({ preventScroll: true }); }
  }

  // ── Rappel du village (onglet Jour) ─────────────────────────────────────────────

  async function _trips() { if (!DigTrips.open()) { await DigTrips.refresh(); DigTrips.open(); } }
  const GO = {
    trips: _trips, place: () => { if (typeof DigAdventures !== 'undefined') DigAdventures.open(() => load(true)); }, crop: () => DigVillage.goToCrops(),
    egg: x => DigVillage.goToBuilding(x.buildingId), craft: x => DigVillage.goToBuilding(x.buildingId), training: x => DigVillage.goToBuilding(x.buildingId),
  };
  const _todo = () => (_view && _h.account() ? _view.village.filter(x => GO[x.kind]) : []);
  const showsTrips = () => _todo().some(x => x.kind === 'trips');
  function renderVillage(host) {
    if (!host || !_h) return;
    const list = _todo(); host.textContent = ''; host.hidden = !list.length;
    if (!list.length) return;
    const h = el('h3', 'dh-vt', `🏡 ${tr('v_title')}`), ul = el('ul', 'dh-todo'); h.id = 'dh-vt'; host.setAttribute('aria-labelledby', h.id);
    for (const x of list) {
      const li = el('li'), b = btn('dh-chip', null, () => GO[x.kind](x), `v:${x.kind}`), i = el('span', null, ICONS[x.kind]); i.setAttribute('aria-hidden', 'true');
      b.append(i, el('span', 'dh-chip-l', tr(`v_${x.kind}`))); if (x.n > 1) b.appendChild(el('b', null, _h.num(x.n))); li.appendChild(b); ul.appendChild(li);
    }
    host.append(h, ul);
  }

  /** Climat du jour (#279) : une ligne au-dessus des missions ; rien sans Digling. */
  function renderClimate(host) {
    if (!host || !_h) return;
    const c = _view && _h.account() && typeof DigClimate !== 'undefined' ? DigClimate.bar(_view.climate) : null; host.replaceChildren(...(c ? [c] : [])); host.hidden = !c;
  }

  return { init: h => { _h = h; }, onAccount, load, stale: () => { _at = 0; }, render, renderVillage, renderClimate, visible, count, countLabel, showsTrips, stateOf, tr, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigDailyHub;
